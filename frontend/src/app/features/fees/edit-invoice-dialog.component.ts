import { Component, Inject, OnInit, ViewChild, ElementRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, FormControl, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule, MatSelect } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { forkJoin, Observable } from 'rxjs';
import { FeesService, FeeInvoicePagedItem, FeeHead, ClassFeeStructureItem, StudentDiscountInvoiceOption } from '../../core/services/fees.service';
import { CoachingService } from '../../core/services/coaching.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface EditInvoiceDialogData {
  invoice: FeeInvoicePagedItem;
  standardMonthlyFee?: number;
  dueFrom?: string;
  dueTo?: string;
  tillCurrentMonth?: boolean;
}

interface EditableInvoiceItem {
  id?: string;
  feeHeadId?: string;
  headName: string;
  amount: number;
  paidAmount: number;
  isNew?: boolean;
  targetMonthKey?: string;
}

interface InvoiceMonthSlot {
  year: number;
  month: number;
  label: string;
  key: string;
}

interface InvoiceStudentScope {
  id: string;
  classId?: string | null;
  batchId?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
}

interface MonthlyBreakdownRow {
  monthLabel: string;
  monthKey: string;
  heads: Array<{ name: string; amount: number; itemIndex: number; paidAmount: number }>;
  monthTotal: number;
}

@Component({
  selector: 'app-edit-invoice-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatExpansionModule,
    MatCheckboxModule
  ],
  template: `
    <div class="edit-dialog-wrapper">
      <!-- Header -->
      <div class="dialog-header">
        <div class="header-icon-wrap">
          <mat-icon>edit_note</mat-icon>
        </div>
        <div class="header-titles">
          <h2 mat-dialog-title class="main-title">Manage Invoice Fee Heads</h2>
          <p class="subtitle">Add, adjust, or remove line items on {{ data.invoice.invoiceNumber }}</p>
        </div>
        <button type="button" class="close-btn" (click)="onClose()" [disabled]="saving" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>
    
      <mat-dialog-content class="dialog-content">
        <!-- Student Info Header -->
        <div class="student-banner">
          <div class="banner-left">
            <div class="st-name-row">
              <strong class="st-name">{{ data.invoice.studentName }}</strong>
              <span class="st-roll">({{ data.invoice.rollNumber }})</span>
            </div>
            <div class="st-meta-row">
              @if (data.invoice.className) {
                <span class="badge-tag school">
                  🏫 {{ data.invoice.className }}@if (data.invoice.sectionName) {
                  <span> ({{ data.invoice.sectionName }})</span>
                }
              </span>
            }
            @if (data.invoice.className && data.invoice.batchName) {
              <span class="badge-sep">•</span>
            }
            @if (data.invoice.batchName) {
              <span class="badge-tag batch">
                🎯 {{ data.invoice.batchName }}
              </span>
            }
            @if (invoicePeriodLabel) {
              <span class="badge-tag period">
                📅 {{ invoicePeriodLabel }}
              </span>
            }
          </div>
        </div>
        <div class="banner-right">
          <span class="due-label">Total Fee Amount:</span>
          <strong class="total-due-val">₹{{ totalComputedAmount | number:'1.2-2' }}</strong>
        </div>
      </div>
    
      <!-- Current Line Items -->
      <div class="section-title-row">
        <div class="title-with-icon">
          <mat-icon class="section-icon">format_list_bulleted</mat-icon>
          <span class="section-title">Invoice Fee Heads ({{ items.length }})</span>
        </div>
        <div class="section-right-actions">
          @if (data.invoice.paidAmount > 0) {
            <span class="paid-badge">
              Already Paid: ₹{{ data.invoice.paidAmount | number:'1.2-2' }}
            </span>
          }
          <button
            type="button"
            mat-stroked-button
            color="primary"
            class="calc-header-btn"
            (click)="toggleCalculator(null)"
            matTooltip="Open Smart Fee Calculator">
            <mat-icon>calculate</mat-icon>
            <span>{{ showCalculator ? 'Hide Calculator' : 'Calculator' }}</span>
          </button>
        </div>
      </div>
    
      <div class="items-table-card">
        @if (items.length > 0) {
          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 40px;">#</th>
                <th>Fee Head Particulars</th>
                <th class="text-right" style="width: 140px;">Amount (₹)</th>
                <th class="text-center" style="width: 98px;">Action</th>
              </tr>
            </thead>
            <tbody>
              @for (it of items; track it; let idx = $index) {
                <tr [class.is-new-row]="it.isNew" [class.calc-active-row]="showCalculator && calcTargetIndex === idx">
                  <td class="idx-col">{{ idx + 1 }}</td>
                  <td>
                    <div class="head-particulars-wrap">
                      <div class="head-particulars">
                        <strong>{{ it.headName }}</strong>
                        @if (it.paidAmount > 0) {
                          <span class="mini-paid-tag">Paid: ₹{{ it.paidAmount | number:'1.2-2' }}</span>
                        }
                        @if (it.isNew) {
                          <span class="mini-new-tag">New</span>
                        }
                      </div>
                      @if (getItemPeriodSubtext(it)) {
                        <div class="head-period-sub">
                          <mat-icon class="period-mini-ic">calendar_month</mat-icon>
                          <span>{{ getItemPeriodSubtext(it) }}</span>
                        </div>
                      }
                    </div>
                  </td>
                  <td class="text-right">
                    <input
                      type="number"
                      class="item-amount-input"
                      [(ngModel)]="it.amount"
                      (ngModelChange)="onAmountChange()"
                      [disabled]="it.paidAmount > 0 || saving"
                      min="1"
                      />
                  </td>
                  <td class="text-center action-col">
                    <div class="row-actions-flex">
                      <button
                        type="button"
                        class="calc-row-btn"
                        (click)="openCalculatorForRow(idx)"
                        matTooltip="Calculate amount for this row"
                        mat-icon-button>
                        <mat-icon>calculate</mat-icon>
                      </button>
                      <button
                        type="button"
                        class="delete-item-btn"
                        [disabled]="it.paidAmount > 0 || saving"
                        (click)="removeItem(idx)"
                        [matTooltip]="it.paidAmount > 0 ? 'Cannot remove already paid item' : 'Remove this fee head'"
                        mat-icon-button>
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="items-total-row">
                <td colspan="2" class="items-total-label">Total</td>
                <td class="items-total-value">₹{{ totalComputedAmount | number:'1.2-2' }}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        }
    
        @if (items.length === 0) {
          <div class="no-items-state">
            <mat-icon>receipt</mat-icon>
            <p>No fee heads on this invoice. Add at least one head below.</p>
          </div>
        }
      </div>

      <!-- Smart Inline Fee Calculator -->
      @if (showCalculator) {
        <div class="smart-calc-card">
          <div class="sc-header">
            <div class="sc-title-wrap">
              <mat-icon>calculate</mat-icon>
              <span>
                @if (calcTargetIndex !== null && items[calcTargetIndex]) {
                  Smart Calculator • <strong>{{ items[calcTargetIndex].headName }}</strong>
                } @else {
                  Smart Fee Calculator
                }
              </span>
            </div>
            <button type="button" mat-icon-button class="sc-close-btn" (click)="showCalculator = false" matTooltip="Close Calculator">
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <div class="sc-body">
            <div class="sc-display-col">
              <mat-form-field appearance="outline" class="sc-expr-field">
                <mat-label>Expression (e.g. 150 * 3 + 50, 450 - 10%)</mat-label>
                <input
                  matInput
                  [formControl]="calcDisplayControl"
                  (keydown.enter)="$event.preventDefault(); evaluateCalcExpression()"
                  placeholder="Type math expression..." />
              </mat-form-field>

              <div class="sc-result-bar">
                <span class="sc-res-lbl">Calculated Result:</span>
                <strong class="sc-res-val">
                  {{ calcLiveResult !== null ? ('₹' + (calcLiveResult | number:'1.2-2')) : '—' }}
                </strong>
              </div>

              @if (calcTargetIndex !== null && items[calcTargetIndex]) {
                <div class="sc-apply-row">
                  <button
                    type="button"
                    mat-flat-button
                    color="primary"
                    class="sc-apply-btn"
                    [disabled]="calcLiveResult === null || calcLiveResult <= 0 || items[calcTargetIndex].paidAmount > 0 || saving"
                    (click)="applyCalcToTargetRow()">
                    <mat-icon>check_circle</mat-icon>
                    <span>Apply {{ calcLiveResult !== null && calcLiveResult > 0 ? ('₹' + (calcLiveResult | number:'1.0-2')) : '' }} to {{ items[calcTargetIndex].headName }}</span>
                  </button>
                </div>
              }
            </div>

            <div class="sc-keypad">
              @for (key of calcKeys; track key) {
                <button
                  type="button"
                  mat-stroked-button
                  class="sc-key-btn"
                  [class.sc-op-btn]="isCalcOperator(key)"
                  [class.sc-eq-btn]="key === '='"
                  [class.sc-clr-btn]="key === 'C'"
                  (click)="onCalcKeyPress(key)">
                  {{ key }}
                </button>
              }
            </div>
          </div>
        </div>
      }

      <!-- Month-by-Month Breakdown (Quarterly / Half-Yearly / Yearly) -->
      @if (invoiceMonthsCount > 1) {
        <div class="month-breakdown-card">
          <div class="mb-header" (click)="showMonthBreakdown = !showMonthBreakdown">
            <div class="mb-title-wrap">
              <mat-icon class="mb-ic">calendar_view_month</mat-icon>
              <div>
                <span class="mb-title">Month-Wise Fee Breakdown ({{ invoiceMonthsCount }} Months)</span>
                <span class="mb-sub">Exact monthly distribution across {{ invoicePeriodLabel }}</span>
              </div>
            </div>
            <button type="button" mat-icon-button class="mb-toggle-btn" [attr.aria-label]="showMonthBreakdown ? 'Collapse breakdown' : 'Expand breakdown'">
              <mat-icon>{{ showMonthBreakdown ? 'expand_less' : 'expand_more' }}</mat-icon>
            </button>
          </div>

          @if (showMonthBreakdown) {
            @if (matrixHeadsLoading) {
              <div class="matrix-sync-note">
                <mat-spinner diameter="18"></mat-spinner>
                <span>Checking the fee matrix for scheduled heads...</span>
              </div>
            }
            <mat-accordion class="invoice-month-accordion" multi>
              @for (row of monthlyBreakdownRows; track row.monthKey; let first = $first) {
                <mat-expansion-panel [expanded]="first">
                  <mat-expansion-panel-header>
                    <mat-panel-title>
                      <mat-icon class="invoice-month-icon">event</mat-icon>
                      <strong>{{ row.monthLabel }}</strong>
                    </mat-panel-title>
                    <mat-panel-description>
                      {{ row.heads.length }} fee heads
                      <strong>₹{{ row.monthTotal | number:'1.2-2' }}</strong>
                    </mat-panel-description>
                  </mat-expansion-panel-header>

                  @if (row.heads.length > 0) {
                    <div class="invoice-month-heads">
                      @for (head of row.heads; track head.itemIndex) {
                        <div class="invoice-month-head">
                          <div class="invoice-month-head-name">{{ head.name }}</div>
                          <div class="invoice-month-head-controls">
                            @if (isEditingMonthItem(row.monthKey, head.itemIndex)) {
                              <mat-form-field appearance="outline" class="month-edit-amount">
                                <span matPrefix>₹&nbsp;</span>
                                <input matInput type="number" min="0.01" step="0.01" [formControl]="monthEditAmountControl" (keydown.enter)="saveMonthItemEdit(row.monthKey, head.itemIndex)" />
                              </mat-form-field>
                              <button
                                type="button"
                                mat-icon-button
                                class="invoice-month-save-edit"
                                [disabled]="monthEditAmountControl.invalid || saving"
                                aria-label="Save fee head amount"
                                matTooltip="Save amount"
                                (click)="saveMonthItemEdit(row.monthKey, head.itemIndex)">
                                <mat-icon>check</mat-icon>
                              </button>
                              <button
                                type="button"
                                mat-icon-button
                                class="invoice-month-cancel-edit"
                                [disabled]="saving"
                                aria-label="Cancel fee head edit"
                                matTooltip="Cancel edit"
                                (click)="cancelMonthItemEdit()">
                                <mat-icon>close</mat-icon>
                              </button>
                            } @else {
                              <strong class="invoice-month-head-amount">₹{{ head.amount | number:'1.2-2' }}</strong>
                              <button
                                type="button"
                                mat-icon-button
                                class="invoice-month-edit"
                                [disabled]="head.paidAmount > 0 || saving || hasActiveMonthItemEdit"
                                [matTooltip]="head.paidAmount > 0 ? 'Cannot edit an item with recorded payment' : 'Edit amount'"
                                [attr.aria-label]="'Edit ' + head.name + ' amount for ' + row.monthLabel"
                                (click)="startMonthItemEdit(row.monthKey, head.itemIndex, head.amount, head.paidAmount)">
                                <mat-icon>edit</mat-icon>
                              </button>
                            }
                          </div>
                          <button
                            type="button"
                            mat-icon-button
                            class="invoice-month-remove"
                            [disabled]="head.paidAmount > 0 || saving || hasActiveMonthItemEdit"
                            [matTooltip]="head.paidAmount > 0 ? 'Cannot remove an item with recorded payment' : 'Remove this fee head from ' + row.monthLabel"
                            [attr.aria-label]="'Remove ' + head.name + ' from ' + row.monthLabel"
                            (click)="removeItemFromMonth(row.monthKey, head.itemIndex)">
                            <mat-icon>delete_outline</mat-icon>
                          </button>
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="invoice-month-empty">
                      <mat-icon>info</mat-icon>
                      <span>No fee heads are scheduled for this month.</span>
                    </div>
                  }

                  <button
                    type="button"
                    mat-stroked-button
                    color="primary"
                    class="invoice-month-add"
                    [disabled]="saving"
                    (click)="prepareAddForMonth(row.monthKey)">
                    <mat-icon>add</mat-icon>
                    <span>Add fee head to {{ row.monthLabel }}</span>
                  </button>
                </mat-expansion-panel>
              }
            </mat-accordion>
            <div class="mb-grand-total">
              <span>Grand Total ({{ invoiceMonthsCount }} Months)</span>
              <strong>₹{{ monthlyBreakdownTotal | number:'1.2-2' }}</strong>
            </div>
          }
        </div>
      }
    
      <!-- Add New Fee Head Form -->
      <div class="add-head-section" #addHeadSection>
        <div class="section-title-row">
          <div class="title-with-icon">
            <mat-icon class="section-icon add-icon">add_circle</mat-icon>
            <span class="section-title">Add New Fee Head</span>
          </div>
          <button
            type="button"
            mat-stroked-button
            color="primary"
            class="quick-toggle-btn"
            [disabled]="saving || creatingHead"
            (click)="showQuickCreateHead ? cancelQuickCreateHead() : openQuickCreateHead(feeHeadSearchText)">
            <mat-icon>{{ showQuickCreateHead ? 'close' : 'playlist_add' }}</mat-icon>
            <span>{{ showQuickCreateHead ? 'Close Quick Create' : 'Create New Fee Head' }}</span>
          </button>
        </div>

        @if (!showQuickCreateHead) {
        <form [formGroup]="addForm" (ngSubmit)="onAddHead()" class="add-head-form">
          <mat-form-field appearance="outline" class="head-select-field">
            <mat-label>Select Fee Head</mat-label>
            <mat-select
              #feeHeadSelect="matSelect"
              formControlName="feeHeadId"
              panelClass="wide-fee-head-select-panel"
              (openedChange)="onFeeHeadDropdownOpened($event)"
              (selectionChange)="onFeeHeadSelected($event.value)"
              >
              <!-- Display trigger for selected fee head -->
              <mat-select-trigger>
                @if (getSelectedFeeHeadName()) {
                  <span class="selected-head-trigger-text">
                    {{ getSelectedFeeHeadName() }}
                  </span>
                }
              </mat-select-trigger>
    
              <!-- Search Input Option (Sticky Header) -->
              <mat-option disabled class="select-search-option">
                <div class="select-search-wrap" (click)="$event.stopPropagation()" (mousedown)="$event.stopPropagation()">
                  <mat-icon class="search-box-icon">search</mat-icon>
                  <input
                    #feeHeadSearchInput
                    type="text"
                    class="select-search-input"
                    placeholder="Search fee heads by name, code, category..."
                    [value]="feeHeadSearchText"
                    (input)="filterFeeHeads($event)"
                    (click)="$event.stopPropagation()"
                    (mousedown)="$event.stopPropagation()"
                    (keydown)="$event.stopPropagation()"
                    (keyup)="$event.stopPropagation()"
                    />
                  @if (feeHeadSearchText) {
                    <button
                      type="button"
                      class="clear-search-btn"
                      (click)="clearFeeHeadSearch($event)"
                      (mousedown)="$event.stopPropagation()"
                      matTooltip="Clear search" mat-icon-button>
                      <mat-icon>close</mat-icon>
                    </button>
                  }
                </div>
              </mat-option>
    
              <!-- Filtered Fee Heads -->
              @for (fh of filteredFeeHeads; track fh) {
                <mat-option [value]="fh.id">
                  <div class="fh-option-row">
                    <div class="fh-left-col">
                      <div class="fh-name-block">
                        <div class="fh-title-line">
                          <strong class="fh-main-name">{{ fh.name }}</strong>
                          @if (fh.code) {
                            <span class="fh-code-chip">{{ fh.code }}</span>
                          }
                        </div>
                        <small class="fh-month-sub">📅 {{ getFeeHeadScheduleLabel(fh) }}</small>
                      </div>
                    </div>
                    <div class="fh-chips">
                      <span class="fh-cat-chip">{{ fh.category }}</span>
                      <span class="fh-freq-chip">{{ fh.frequency }}</span>
                    </div>
                  </div>
                </mat-option>
              }
    
              <!-- No Results State + Instant Quick-Create Option -->
              @if (filteredFeeHeads.length === 0) {
                <mat-option disabled class="no-heads-option">
                  <div class="no-heads-wrap">
                    <mat-icon>search_off</mat-icon>
                    <span>No fee head matching "{{ feeHeadSearchText }}"</span>
                  </div>
                </mat-option>
                @if (feeHeadSearchText.trim()) {
                  <mat-option [value]="'__QUICK_CREATE__'" class="quick-create-select-option">
                    <div class="quick-create-option-row">
                      <mat-icon>add_circle</mat-icon>
                      <span>Create &amp; Add <strong>"{{ feeHeadSearchText.trim() }}"</strong> as New Fee Head</span>
                    </div>
                  </mat-option>
                }
              }
            </mat-select>
            <mat-icon matSuffix color="primary">tune</mat-icon>
          </mat-form-field>
    
          @if (isCustomHead) {
            <mat-form-field appearance="outline" class="head-name-field">
              <mat-label>Particulars Name</mat-label>
              <input matInput formControlName="customName" placeholder="e.g. Coaching Fee" />
            </mat-form-field>
          }
    
          <mat-form-field appearance="outline" class="amount-field">
            <mat-label>Amount (₹)</mat-label>
            <input matInput type="number" formControlName="amount" min="1" />
            <span matPrefix class="currency-prefix">₹&nbsp;</span>
          </mat-form-field>

          @if (invoiceMonthsCount > 1) {
            <mat-form-field appearance="outline" class="month-target-field">
              <mat-label>For Month</mat-label>
              <mat-select formControlName="targetMonthKey">
                <mat-option value="">Auto / All Months</mat-option>
                @for (m of invoiceMonthsList; track m.key) {
                  <mat-option [value]="m.key">{{ m.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
    
          <button
            color="accent"
            type="submit"
            class="add-btn"
            [disabled]="addForm.invalid || saving" matButton="filled">
            <mat-icon>add</mat-icon>
            <span>Add Head</span>
          </button>
        </form>
        }

        @if (showQuickCreateHead) {
          <form [formGroup]="quickCreateForm" (ngSubmit)="onQuickCreateAndAdd()" class="quick-create-card">
            <div class="quick-create-banner">
              <mat-icon>bolt</mat-icon>
              <span>Create a new Fee Head in Master &amp; add it directly to this invoice grid</span>
            </div>

            <div class="quick-create-grid">
              <mat-form-field appearance="outline" class="qc-name-field">
                <mat-label>Fee Head Name</mat-label>
                <input matInput formControlName="name" placeholder="e.g. Paint, Lab, Uniform" />
              </mat-form-field>

              <mat-form-field appearance="outline" class="qc-amount-field">
                <mat-label>Amount (₹)</mat-label>
                <input matInput type="number" formControlName="amount" min="1" />
                <span matPrefix class="currency-prefix">₹&nbsp;</span>
              </mat-form-field>

              <mat-form-field appearance="outline" class="qc-select-field">
                <mat-label>Category</mat-label>
                <mat-select formControlName="category">
                  <mat-option value="Academic">Academic</mat-option>
                  <mat-option value="Miscellaneous">Miscellaneous</mat-option>
                  <mat-option value="Lab">Lab / Activity</mat-option>
                  <mat-option value="Transport">Transport</mat-option>
                  <mat-option value="Exam">Examination</mat-option>
                  <mat-option value="Hostel">Hostel</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" class="qc-select-field">
                <mat-label>Frequency</mat-label>
                <mat-select formControlName="frequency">
                  <mat-option value="AdHoc">Ad-Hoc (One-time / Custom)</mat-option>
                  <mat-option value="Monthly">Monthly</mat-option>
                  <mat-option value="TermWise">Term-Wise</mat-option>
                  <mat-option value="OneTime">One-Time (Admission)</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" class="qc-select-field">
                <mat-label>Applicable To</mat-label>
                <mat-select formControlName="applicableTo">
                  <mat-option value="Both">Both (School &amp; Coaching)</mat-option>
                  <mat-option value="School">School Only</mat-option>
                  <mat-option value="Coaching">Coaching Only</mat-option>
                </mat-select>
              </mat-form-field>

              @if (invoiceMonthsCount > 1) {
                <mat-form-field appearance="outline" class="qc-select-field">
                  <mat-label>For Month</mat-label>
                  <mat-select formControlName="targetMonthKey">
                    <mat-option value="">Auto / All Months</mat-option>
                    @for (m of invoiceMonthsList; track m.key) {
                      <mat-option [value]="m.key">{{ m.label }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              }
            </div>

            <div class="quick-create-actions">
              <button
                type="button"
                mat-button
                [disabled]="creatingHead"
                (click)="cancelQuickCreateHead()">
                Cancel
              </button>
              <button
                type="submit"
                mat-flat-button
                color="primary"
                class="qc-submit-btn"
                [disabled]="quickCreateForm.invalid || creatingHead">
                @if (creatingHead) {
                  <mat-spinner diameter="16"></mat-spinner>
                } @else {
                  <mat-icon>add_task</mat-icon>
                }
                <span>{{ creatingHead ? 'Creating...' : 'Create & Add to Grid' }}</span>
              </button>
            </div>
          </form>
        }
      </div>

      <!-- Dynamic Multi-Month Sync Panel (Zero Hardcoding) -->
      @if (editableSiblingInvoices.length > 1) {
        <div class="multi-month-sync-card" [formGroup]="multiMonthForm">
          <div class="mms-header">
            <div class="title-with-icon">
              <mat-icon class="section-icon" style="color: #0f766e;">date_range</mat-icon>
              <div>
                <span class="section-title">Apply Changes to Other Unpaid Months?</span>
                <div class="mms-sub">{{ editableSiblingInvoices.length }} unpaid editable bills (₹0 paid) found for this student</div>
              </div>
            </div>
            <div class="mms-scope-pills">
              <button
                type="button"
                class="mms-pill"
                [class.active]="multiMonthForm.value.applyScope === 'Single'"
                (click)="setMultiScope('Single')">
                This Month Only
              </button>
              <button
                type="button"
                class="mms-pill multi"
                [class.active]="multiMonthForm.value.applyScope === 'Multiple'"
                (click)="setMultiScope('Multiple')">
                Multiple Unpaid Months ({{ selectedMultiInvoiceIds.size }})
              </button>
            </div>
          </div>

          @if (multiMonthForm.value.applyScope === 'Multiple') {
            <div class="mms-body">
              <div class="mms-strategy-row">
                <span class="mms-lbl">How to update other months:</span>
                <div class="mms-strategy-pills">
                  <button
                    type="button"
                    class="mms-strat-btn"
                    [class.active]="multiMonthForm.value.syncMode === 'SyncChangesOnly'"
                    (click)="multiMonthForm.patchValue({ syncMode: 'SyncChangesOnly' })"
                    matTooltip="Updates only the fee heads you edited, added, or deleted above — keeps Admission/other unique heads intact on other months">
                    <mat-icon>sync_alt</mat-icon>
                    <span>Sync Edited/Added/Removed Heads Only (Safe)</span>
                  </button>
                  <button
                    type="button"
                    class="mms-strat-btn"
                    [class.active]="multiMonthForm.value.syncMode === 'ReplaceAll'"
                    (click)="multiMonthForm.patchValue({ syncMode: 'ReplaceAll' })"
                    matTooltip="Copies this exact fee head list to every selected unpaid month">
                    <mat-icon>content_copy</mat-icon>
                    <span>Copy Exact List to Selected Months</span>
                  </button>
                </div>
              </div>

              @if (multiMonthForm.value.syncMode === 'SyncChangesOnly') {
                <div class="mms-add-missing-row">
                  <mat-checkbox formControlName="addMissingToOtherMonths" color="primary">
                    Also <strong>add edited head</strong> to selected months if missing (already-added new heads always apply to selected months)
                  </mat-checkbox>
                </div>
              }

              <div class="mms-range-row">
                <span class="mms-lbl">Month Range:</span>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="mms-sel-field">
                  <mat-label>From Month</mat-label>
                  <mat-select formControlName="rangeFromId" (selectionChange)="onMultiRangeChange()">
                    @for (m of editableSiblingInvoices; track m.invoiceId) {
                      <mat-option [value]="m.invoiceId">{{ getEditableMonthOptionLabel(m) }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <span class="mms-arrow">&rarr;</span>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="mms-sel-field">
                  <mat-label>To Month</mat-label>
                  <mat-select formControlName="rangeToId" (selectionChange)="onMultiRangeChange()">
                    @for (m of editableSiblingInvoices; track m.invoiceId) {
                      <mat-option [value]="m.invoiceId">{{ getEditableMonthOptionLabel(m) }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <div class="mms-quick-btns">
                  <button type="button" class="mms-mini-btn" (click)="selectAllEditableMonths(true)">All ({{ editableSiblingInvoices.length }})</button>
                  <button type="button" class="mms-mini-btn" (click)="selectThisAndFollowingMonths()">This &amp; Onward</button>
                  <button type="button" class="mms-mini-btn" (click)="selectAllEditableMonths(false)">Current Only</button>
                </div>
              </div>

              <div class="mms-chips-grid">
                @for (m of editableSiblingInvoices; track m.invoiceId) {
                  @let isCur = m.invoiceId === data.invoice.id;
                  @let isSel = isEditableMonthSelected(m.invoiceId);
                  <button
                    type="button"
                    class="mms-month-chip"
                    [class.selected]="isSel"
                    [class.current]="isCur"
                    (click)="toggleEditableMonth(m.invoiceId)"
                    [matTooltip]="isCur ? 'Current opened invoice (always included)' : (m.title + ' • ₹' + m.totalAmount)">
                    <mat-icon>{{ isSel ? 'check_box' : 'check_box_outline_blank' }}</mat-icon>
                    <span class="mmc-lbl">{{ getEditableMonthShortLabel(m) }}</span>
                    <span class="mmc-amt">₹{{ m.totalAmount | number:'1.0-0' }}</span>
                    @if (isCur) {
                      <span class="mmc-cur-tag">Current</span>
                    }
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }
    </mat-dialog-content>
    
    <!-- Actions -->
    <mat-dialog-actions align="end" class="dialog-actions">
      <button type="button" (click)="onClose()" [disabled]="saving" matButton="filled" class="app-button-cancel">Cancel</button>
      <button
        color="primary"
        type="button"
        (click)="onSaveChanges()"
        [disabled]="items.length === 0 || saving || matrixHeadsLoading || hasActiveMonthItemEdit"
        class="save-btn" matButton="filled" [class.app-button-update]="!(saving)">
        @if (saving) {
          <mat-spinner diameter="18" class="btn-spinner"></mat-spinner>
        }
        @if (!saving) {
          <mat-icon>check_circle</mat-icon>
        }
        <span>{{ saving ? 'Saving Changes...' : saveButtonLabel }}</span>
      </button>
    </mat-dialog-actions>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .edit-dialog-wrapper {
      padding: 0;
      box-sizing: border-box;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 24px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;

      .header-icon-wrap {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
        margin-right: 12px;

        mat-icon { font-size: 24px; width: 24px; height: 24px; }
      }

      .header-titles {
        flex: 1;
        .main-title {
          margin: 0;
          font-size: 1.18rem;
          font-weight: 700;
          color: #1e3a8a;
          line-height: 1.3;
        }
        .subtitle {
          margin: 3px 0 0;
          font-size: 0.79rem;
          color: #3b82f6;
        }
      }

      .close-btn { color: #64748b; }
      .close-btn:hover { color: #1e293b; }
    }

    .dialog-content {
      padding: 16px 24px;
      max-height: 75vh;
      overflow-y: auto;
    }

    .student-banner {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;

      .banner-left {
        display: flex;
        flex-direction: column;
        gap: 3px;

        .st-name-row {
          display: flex;
          align-items: center;
          gap: 6px;

          .st-name {
            font-size: 1rem;
            color: #0f172a;
          }
          .st-roll {
            font-size: 0.82rem;
            color: #64748b;
          }
        }

        .st-meta-row {
          display: flex;
          align-items: center;
          gap: 6px;

          .badge-tag {
            font-size: 0.76rem;
            padding: 1px 7px;
            border-radius: 4px;
            font-weight: 600;

            &.school {
              background: #e0f2fe;
              color: #0369a1;
              border: 1px solid #bae6fd;
            }

            &.batch {
              background: #ede9fe;
              color: #6d28d9;
              border: 1px solid #ddd6fe;
            }

            &.period {
              background: #eff6ff;
              color: #1d4ed8;
              border: 1px solid #bfdbfe;
            }
          }

          .badge-sep {
            color: #cbd5e1;
            font-weight: bold;
          }
        }
      }

      .banner-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;

        .due-label {
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #64748b;
          font-weight: 600;
        }

        .total-due-val {
          font-size: 1.25rem;
          font-weight: 800;
          color: #059669;
        }
      }
    }

    .section-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;

      .title-with-icon {
        display: flex;
        align-items: center;
        gap: 6px;

        .section-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          color: #7c3aed;

          &.add-icon { color: #059669; }
        }

        .section-title {
          font-size: 0.9rem;
          font-weight: 700;
          color: #1e293b;
        }
      }

      .paid-badge {
        font-size: 0.76rem;
        background: #dcfce7;
        color: #15803d;
        padding: 2px 8px;
        border-radius: 4px;
        font-weight: 600;
        border: 1px solid #bbf7d0;
      }
    }

    .items-table-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
      margin-bottom: 18px;

      .items-table {
        width: 100%;
        border-collapse: collapse;

        thead {
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;

          th {
            padding: 8px 12px;
            font-size: 0.75rem;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
        }

        tbody {
          tr {
            border-bottom: 1px solid #f1f5f9;
            transition: background 0.1s ease;

            &:last-child { border-bottom: none; }
            &:hover { background: #faf5ff; }
            &.is-new-row { background: #f0fdf4; }

            td {
              padding: 8px 12px;
              font-size: 0.85rem;
              color: #1e293b;
            }

            .idx-col {
              color: #94a3b8;
              font-weight: 600;
            }

            .head-particulars-wrap {
              display: flex;
              flex-direction: column;
              gap: 2px;
            }

            .head-particulars {
              display: flex;
              align-items: center;
              flex-wrap: wrap;
              gap: 8px;

              .mini-paid-tag {
                font-size: 0.7rem;
                background: #e0e7ff;
                color: #3730a3;
                padding: 1px 5px;
                border-radius: 3px;
              }

              .mini-new-tag {
                font-size: 0.7rem;
                background: #dcfce7;
                color: #166534;
                padding: 1px 5px;
                border-radius: 3px;
                font-weight: 700;
              }
            }

            .head-period-sub {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              font-size: 0.71rem;
              font-weight: 500;
              color: #64748b;
              line-height: 1.2;

              .period-mini-ic {
                font-size: 12px;
                width: 12px;
                height: 12px;
                color: #3b82f6;
              }
            }

            .item-amount-input {
              width: 100px;
              padding: 4px 8px;
              border: 1px solid #cbd5e1;
              border-radius: 4px;
              text-align: right;
              font-weight: 700;
              font-size: 0.9rem;
              color: #0f172a;

              &:focus {
                outline: none;
                border-color: #7c3aed;
                box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.15);
              }
            }

            .action-col {
              text-align: center;
              vertical-align: middle;
            }

            .delete-item-btn {
              color: #ef4444 !important;
              width: 34px !important;
              height: 34px !important;
              min-width: 34px !important;
              min-height: 34px !important;
              padding: 0 !important;
              display: inline-flex !important;
              align-items: center !important;
              justify-content: center !important;
              border-radius: 50% !important;
              margin: 0 auto !important;
              vertical-align: middle;
              transition: all 0.15s ease-in-out;

              mat-icon {
                font-size: 20px !important;
                width: 20px !important;
                height: 20px !important;
                line-height: 20px !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                margin: 0 !important;
                color: #ef4444;
              }

              &:disabled {
                color: #cbd5e1 !important;
                cursor: not-allowed;
                mat-icon { color: #cbd5e1 !important; }
              }

              &:not(:disabled):hover {
                background: #fee2e2 !important;
                color: #dc2626 !important;
                box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.15) !important;
                mat-icon { color: #dc2626 !important; }
              }
            }
          }
        }

        tfoot {
          border-top: 2px solid #ef4444;

          .items-total-row {
            background: #ffffff;

            td {
              padding: 10px 12px;
              font-size: 0.88rem;
            }

            .items-total-label {
              text-align: right;
              color: #1e293b;
              font-weight: 700;
            }

            .items-total-value {
              text-align: right;
              color: #15803d;
              font-weight: 800;
              white-space: nowrap;
            }
          }
        }
      }

      .no-items-state {
        padding: 24px;
        text-align: center;
        color: #94a3b8;
        mat-icon { font-size: 36px; width: 36px; height: 36px; margin-bottom: 4px; }
        p { margin: 0; font-size: 0.85rem; }
      }
    }

    .add-head-section {
      background: #faf5ff;
      border: 1px dashed #c4b5fd;
      border-radius: 8px;
      padding: 14px 16px 8px;

      .add-head-form {
        display: flex;
        gap: 14px;
        align-items: flex-start;
        flex-wrap: wrap;

        .head-select-field {
          flex: 3;
          min-width: 380px;
        }

        .head-name-field {
          flex: 2;
          min-width: 180px;
        }

        .amount-field {
          width: 140px;
          min-width: 130px;
        }

        .currency-prefix {
          font-weight: 700;
          color: #64748b;
        }

        .add-btn {
          height: 52px;
          margin-top: 4px;
          font-weight: 700;
          padding: 0 20px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
      }
    }

    ::ng-deep .cdk-overlay-pane:has(.wide-fee-head-select-panel) {
      width: auto !important;
      min-width: min(680px, 94vw) !important;
      max-width: 94vw !important;
    }

    ::ng-deep .wide-fee-head-select-panel {
      width: 100% !important;
      min-width: min(680px, 94vw) !important;
      max-width: 94vw !important;
      max-height: 420px !important;

      .mat-mdc-option {
        padding: 8px 16px !important;
        min-height: 44px !important;

        .mdc-list-item__primary-text {
          width: 100% !important;
        }
      }

      .select-search-option {
        position: sticky !important;
        top: 0 !important;
        z-index: 99 !important;
        background: #ffffff !important;
        border-bottom: 1px solid #e2e8f0;
        padding: 6px 12px !important;
        height: auto !important;
        min-height: 50px !important;
        cursor: default !important;
        opacity: 1 !important;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);

        .mdc-list-item__primary-text {
          width: 100% !important;
        }

        &:hover, &:focus {
          background: #ffffff !important;
        }
      }

      .select-search-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        background: #f8fafc;
        border: 1.5px solid #cbd5e1;
        border-radius: 8px;
        padding: 4px 10px;
        box-sizing: border-box;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;

        &:focus-within {
          border-color: #7c3aed;
          background: #ffffff;
          box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.15);
        }

        .search-box-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          color: #7c3aed;
          flex-shrink: 0;
        }

        .select-search-input {
          flex: 1 1 auto;
          border: none;
          background: transparent;
          font-size: 0.88rem;
          outline: none;
          color: #0f172a;
          width: 100%;
          pointer-events: auto !important;
          cursor: text !important;
          padding: 3px 0;

          &::placeholder {
            color: #94a3b8;
          }
        }

        .clear-search-btn {
          width: 22px;
          height: 22px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;

          mat-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
            color: #94a3b8;

            &:hover {
              color: #ef4444;
            }
          }
        }
      }

      .no-heads-option {
        pointer-events: none;
        opacity: 0.85 !important;
        min-height: 48px !important;

        .no-heads-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #94a3b8;
          font-size: 0.86rem;
          font-style: italic;

          mat-icon {
            font-size: 18px;
            width: 18px;
            height: 18px;
            color: #cbd5e1;
          }
        }
      }
    }

    .selected-head-trigger-text {
      font-weight: 600;
      color: #0f172a;
    }

    .fh-option-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      gap: 14px;

      .fh-left-col {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }

      .fh-name-block {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }

      .fh-title-line {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .fh-month-sub {
        font-size: 0.72rem;
        font-weight: 500;
        color: #64748b;
        line-height: 1.2;
      }

      .fh-main-name {
        font-weight: 600;
        color: #0f172a;
        font-size: 0.9rem;
        white-space: nowrap;
      }

      @media (max-width: 640px) {
        flex-wrap: wrap;
        gap: 6px;
        .fh-main-name {
          white-space: normal;
          line-height: 1.3;
        }
      }

      .fh-code-chip {
        font-size: 0.7rem;
        font-weight: 700;
        color: #7c3aed;
        background: #f5f3ff;
        border: 1px solid #ddd6fe;
        padding: 1px 6px;
        border-radius: 4px;
        flex-shrink: 0;
      }

      .fh-chips {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;

        .fh-cat-chip {
          font-size: 0.72rem;
          background: #eff6ff;
          color: #2563eb;
          padding: 1px 7px;
          border-radius: 4px;
          border: 1px solid #bfdbfe;
        }

        .fh-freq-chip {
          font-size: 0.72rem;
          background: #f1f5f9;
          color: #475569;
          padding: 1px 7px;
          border-radius: 4px;
        }
      }
    }

    .quick-toggle-btn {
      font-size: 0.78rem;
      font-weight: 600;
      height: 32px;
      line-height: 32px;
      padding: 0 10px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .quick-create-card {
      background: #f0f9ff;
      border: 1.5px dashed #38bdf8;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;

      .quick-create-banner {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem;
        font-weight: 600;
        color: #0369a1;

        mat-icon {
          font-size: 17px;
          width: 17px;
          height: 17px;
          color: #0284c7;
        }
      }

      .quick-create-grid {
        display: grid;
        grid-template-columns: minmax(160px, 2fr) minmax(110px, 1fr) repeat(3, minmax(125px, 1fr));
        gap: 10px;

        @media (max-width: 900px) {
          grid-template-columns: repeat(2, 1fr);
        }

        @media (max-width: 560px) {
          grid-template-columns: 1fr;
        }
      }

      .quick-create-actions {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 8px;

        .qc-submit-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-weight: 600;
        }
      }
    }

    ::ng-deep .wide-fee-head-select-panel .quick-create-select-option {
      background: #eff6ff !important;
      border-top: 1px solid #bfdbfe;
      min-height: 44px !important;

      .quick-create-option-row {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #1d4ed8;
        font-size: 0.86rem;
        font-weight: 500;

        mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
          color: #2563eb;
        }

        strong {
          color: #1e3a8a;
        }
      }
    }

    .month-breakdown-card {
      margin-bottom: 16px;
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      background: #f8fafc;
      overflow: hidden;

      .mb-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-bottom: 1px solid #bfdbfe;
        cursor: pointer;

        .mb-title-wrap {
          display: flex;
          align-items: center;
          gap: 8px;

          .mb-ic {
            color: #2563eb;
            font-size: 20px;
            width: 20px;
            height: 20px;
          }

          .mb-title {
            display: block;
            font-size: 0.88rem;
            font-weight: 700;
            color: #1e3a8a;
          }

          .mb-sub {
            display: block;
            font-size: 0.74rem;
            color: #3b82f6;
          }
        }

        .mb-toggle-btn {
          color: #1e3a8a;
        }
      }

      .invoice-month-accordion {
        display: block;
        padding: 8px;

        ::ng-deep .mat-expansion-panel {
          margin-bottom: 8px;
          border: 1px solid #bfdbfe;
          border-radius: 8px;
          box-shadow: none;
        }

        ::ng-deep .mat-expansion-panel-header {
          min-height: 52px;
          background: #eff6ff;
        }

        ::ng-deep .mat-expansion-panel-header.mat-expanded {
          border-bottom: 1px solid #dbeafe;
        }

        mat-panel-title {
          align-items: center;
          gap: 8px;
          color: #1e3a8a;
        }

        mat-panel-description {
          justify-content: flex-end;
          gap: 12px;
          color: #475569;

          strong {
            min-width: 88px;
            color: #059669;
            text-align: right;
            white-space: nowrap;
          }
        }
      }

      .invoice-month-icon {
        color: #2563eb;
      }

      .invoice-month-heads {
        display: grid;
        gap: 8px;
        padding: 4px 0 12px;
      }

      .invoice-month-head {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border: 1px solid #e2e8f0;
        border-radius: 7px;
        background: #ffffff;
      }

      .invoice-month-head-name {
        min-width: 0;
        color: #334155;
        overflow-wrap: anywhere;
      }

      .invoice-month-head-amount {
        color: #059669;
        white-space: nowrap;
      }

      .invoice-month-head-controls {
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .invoice-month-remove {
        color: #dc2626;
      }

      .invoice-month-edit {
        color: #2563eb;
      }

      .invoice-month-save-edit {
        color: #059669;
      }

      .invoice-month-cancel-edit {
        color: #64748b;
      }

      .month-edit-amount {
        width: 120px;
        margin: 0;
      }

      .invoice-month-empty {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 0 14px;
        color: #64748b;
        font-size: 0.82rem;
      }

      .invoice-month-empty mat-icon {
        color: #2563eb;
      }

      .invoice-month-add {
        margin: 0 0 4px;
      }

      .matrix-sync-note {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        color: #1e40af;
        font-size: 0.85rem;
      }

      .mb-grand-total {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 14px;
        border-top: 1px solid #dbeafe;
        color: #334155;
        font-weight: 700;

        strong {
          color: #059669;
          white-space: nowrap;
        }
      }
    }

    .month-target-field {
      min-width: 145px;
      flex: 0 1 165px;

      @media (max-width: 640px) {
        width: 100%;
        flex: 1 1 100%;
      }
    }

    .section-right-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .calc-header-btn {
      height: 30px;
      line-height: 30px;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 0 10px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .row-actions-flex {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      vertical-align: middle;
    }

    .calc-row-btn {
      color: #2563eb !important;
      width: 34px !important;
      height: 34px !important;
      min-width: 34px !important;
      min-height: 34px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      border-radius: 50% !important;
      margin: 0 !important;
      vertical-align: middle;
      transition: all 0.15s ease-in-out;

      mat-icon {
        font-size: 20px !important;
        width: 20px !important;
        height: 20px !important;
      }

      &:hover {
        background: #eff6ff;
      }
    }

    .calc-active-row {
      background: #eff6ff !important;
    }

    .smart-calc-card {
      margin-bottom: 16px;
      border: 1.5px solid #93c5fd;
      border-radius: 10px;
      background: #ffffff;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.08);
      overflow: hidden;

      .sc-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 14px;
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-bottom: 1px solid #bfdbfe;

        .sc-title-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #1e3a8a;
          font-size: 0.86rem;
          font-weight: 600;

          mat-icon {
            font-size: 19px;
            width: 19px;
            height: 19px;
            color: #2563eb;
          }
        }

        .sc-close-btn {
          width: 32px !important;
          height: 32px !important;
          min-width: 32px !important;
          min-height: 32px !important;
          padding: 0 !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          border-radius: 50% !important;
          color: #64748b;

          mat-icon {
            font-size: 18px !important;
            width: 18px !important;
            height: 18px !important;
            line-height: 18px !important;
          }
        }
      }

      .sc-body {
        padding: 12px 14px;
        display: grid;
        grid-template-columns: 1fr 220px;
        gap: 14px;
        align-items: start;

        @media (max-width: 680px) {
          grid-template-columns: 1fr;
        }
      }

      .sc-display-col {
        display: flex;
        flex-direction: column;
        gap: 8px;

        .sc-expr-field {
          width: 100%;
        }

        .sc-result-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 12px;
          border-radius: 8px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;

          .sc-res-lbl {
            font-size: 0.8rem;
            color: #475569;
            font-weight: 600;
          }

          .sc-res-val {
            font-size: 1.1rem;
            font-weight: 800;
            color: #059669;
          }
        }

        .sc-apply-btn {
          width: 100%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-weight: 600;
        }
      }

      .sc-keypad {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;

        .sc-key-btn {
          min-width: 0;
          height: 36px;
          padding: 0;
          font-weight: 700;
          font-size: 0.9rem;
          border-radius: 6px;
        }

        .sc-op-btn {
          background: #eff6ff;
          color: #1d4ed8;
          border-color: #bfdbfe;
        }

        .sc-eq-btn {
          background: #2563eb;
          color: #ffffff;
          border-color: #2563eb;
        }

        .sc-clr-btn {
          background: #fef2f2;
          color: #dc2626;
          border-color: #fecaca;
        }
      }
    }

    .dialog-actions {
      padding: 12px 24px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;

      .save-btn {
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }

    .multi-month-sync-card {
      margin-top: 14px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;

      .mms-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        .mms-sub { font-size: 0.75rem; color: #64748b; }
      }

      .mms-scope-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .mms-pill {
        padding: 6px 12px;
        border-radius: 999px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        &.active { background: #2563eb; border-color: #2563eb; color: #ffffff; }
        &.multi.active { background: #0f766e; border-color: #0f766e; color: #ffffff; }
      }

      .mms-body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-top: 10px;
        border-top: 1px dashed #cbd5e1;
      }

      .mms-lbl {
        font-size: 0.74rem;
        font-weight: 700;
        color: #475569;
        text-transform: uppercase;
        white-space: nowrap;
      }

      .mms-strategy-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }

      .mms-strategy-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .mms-strat-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        mat-icon { font-size: 16px; width: 16px; height: 16px; }
        &.active { background: #0f766e; border-color: #0f766e; color: #ffffff; }
      }

      .mms-add-missing-row {
        font-size: 0.78rem;
        color: #334155;
      }

      .mms-range-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        .mms-sel-field { flex: 1 1 155px; min-width: 140px; }
        .mms-arrow { font-weight: 700; color: #64748b; }
        .mms-quick-btns { display: flex; flex-wrap: wrap; gap: 5px; }
        .mms-mini-btn {
          border: 1px solid #cbd5e1;
          background: #ffffff;
          color: #1e40af;
          border-radius: 6px;
          padding: 4px 9px;
          font-size: 0.73rem;
          font-weight: 700;
          cursor: pointer;
          &:hover { background: #eff6ff; border-color: #93c5fd; }
        }
      }

      .mms-chips-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .mms-month-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        font-size: 0.76rem;
        font-weight: 600;
        cursor: pointer;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #64748b; }
        .mmc-amt { font-weight: 700; color: #0f172a; }
        .mmc-cur-tag {
          font-size: 0.65rem;
          padding: 1px 5px;
          border-radius: 999px;
          background: #dbeafe;
          color: #1e40af;
          font-weight: 700;
        }
        &.selected {
          background: #f0fdfa;
          border-color: #0d9488;
          color: #0f766e;
          mat-icon { color: #0d9488; }
        }
      }
    }
  `]
})
export class EditInvoiceDialogComponent implements OnInit {
  @ViewChild('feeHeadSearchInput') feeHeadSearchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('feeHeadSelect') feeHeadSelect?: MatSelect;
  @ViewChild('addHeadSection') addHeadSection?: ElementRef<HTMLElement>;

  items: EditableInvoiceItem[] = [];
  initialItemsSnapshot: EditableInvoiceItem[] = [];
  editableSiblingInvoices: StudentDiscountInvoiceOption[] = [];
  selectedMultiInvoiceIds = new Set<string>();
  multiMonthForm: FormGroup;
  availableFeeHeads: FeeHead[] = [];
  filteredFeeHeads: FeeHead[] = [];
  feeHeadSearchText = '';
  private lastSearchTextBeforeClose = '';

  addForm: FormGroup;
  quickCreateForm: FormGroup;
  isCustomHead = false;
  showQuickCreateHead = false;
  creatingHead = false;
  saving = false;
  matrixHeadsLoading = false;
  invoicePeriodLabel = '';
  invoiceMonthsCount = 1;
  invoiceMonthsList: InvoiceMonthSlot[] = [];
  showMonthBreakdown = true;
  showCalculator = false;
  calcTargetIndex: number | null = null;
  monthEditAmountControl = new FormControl<number | null>(null, [
    Validators.required,
    Validators.min(0.01)
  ]);
  private editingMonthItem: { monthKey: string; itemIndex: number } | null = null;
  calcDisplayControl = new FormControl<string>('', { nonNullable: true });
  readonly calcKeys = [
    '7', '8', '9', '÷',
    '4', '5', '6', '×',
    '1', '2', '3', '-',
    '0', '.', '%', '+',
    'C', '⌫', '(', ')',
    '='
  ];

  get calcLiveResult(): number | null {
    return this.safeEvaluateArithmetic(this.calcDisplayControl.value);
  }

  get hasActiveMonthItemEdit(): boolean {
    return this.editingMonthItem !== null;
  }

  toggleCalculator(rowIndex: number | null = null): void {
    if (this.showCalculator && this.calcTargetIndex === rowIndex) {
      this.showCalculator = false;
      return;
    }
    this.calcTargetIndex = rowIndex;
    if (rowIndex !== null && this.items[rowIndex]) {
      this.calcDisplayControl.setValue(String(this.items[rowIndex].amount || 0));
    } else if (!this.calcDisplayControl.value) {
      this.calcDisplayControl.setValue('');
    }
    this.showCalculator = true;
  }

  openCalculatorForRow(rowIndex: number): void {
    this.calcTargetIndex = rowIndex;
    const item = this.items[rowIndex];
    this.calcDisplayControl.setValue(item ? String(item.amount || 0) : '');
    this.showCalculator = true;
  }

  isCalcOperator(key: string): boolean {
    return ['÷', '×', '-', '+', '%', '(', ')'].includes(key);
  }

  onCalcKeyPress(key: string): void {
    const cur = this.calcDisplayControl.value || '';
    if (key === 'C') {
      this.calcDisplayControl.setValue('');
      return;
    }
    if (key === '⌫') {
      this.calcDisplayControl.setValue(cur.slice(0, -1));
      return;
    }
    if (key === '=') {
      this.evaluateCalcExpression();
      return;
    }
    const mapped = key === '×' ? '*' : (key === '÷' ? '/' : key);
    this.calcDisplayControl.setValue(cur + mapped);
  }

  evaluateCalcExpression(): void {
    const res = this.safeEvaluateArithmetic(this.calcDisplayControl.value);
    if (res !== null) {
      this.calcDisplayControl.setValue(String(res));
    }
  }

  applyCalcToTargetRow(): void {
    if (this.calcTargetIndex === null) return;
    const item = this.items[this.calcTargetIndex];
    const res = this.calcLiveResult;
    if (!item || item.paidAmount > 0 || res === null || res <= 0) return;
    item.amount = Math.round(res * 100) / 100;
    this.onAmountChange();
    this.showCalculator = false;
  }

  /**
   * Evaluates basic arithmetic (+, -, *, /, %, parentheses) safely without eval().
   */
  private safeEvaluateArithmetic(rawExpr: string): number | null {
    const cleaned = (rawExpr || '')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/,/g, '')
      .replace(/\s+/g, '');
    if (!cleaned || !/^[0-9+\-*/.%()]+$/.test(cleaned)) return null;

    // Handle percentage shorthand like 450-10% or 450+10% -> 450-(450*10/100)
    const normalized = cleaned.replace(/(\d+(?:\.\d+)?)([+\-])(\d+(?:\.\d+)?)%/g, '($1$2($1*$3/100))')
      .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');

    try {
      const tokens = normalized.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
      if (!tokens || tokens.join('') !== normalized) return null;

      let pos = 0;
      const parseExpr = (): number => {
        let val = parseTerm();
        while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
          const op = tokens[pos++];
          const right = parseTerm();
          val = op === '+' ? val + right : val - right;
        }
        return val;
      };
      const parseTerm = (): number => {
        let val = parseFactor();
        while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
          const op = tokens[pos++];
          const right = parseFactor();
          if (op === '/' && right === 0) throw new Error('Division by zero');
          val = op === '*' ? val * right : val / right;
        }
        return val;
      };
      const parseFactor = (): number => {
        const tok = tokens[pos];
        if (tok === '+' || tok === '-') {
          pos++;
          const inner = parseFactor();
          return tok === '-' ? -inner : inner;
        }
        if (tok === '(') {
          pos++;
          const val = parseExpr();
          if (tokens[pos] !== ')') throw new Error('Unmatched (');
          pos++;
          return val;
        }
        pos++;
        const num = Number(tok);
        if (!Number.isFinite(num)) throw new Error('NaN');
        return num;
      };

      const result = parseExpr();
      if (pos !== tokens.length || !Number.isFinite(result)) return null;
      return Math.round(result * 100) / 100;
    } catch {
      return null;
    }
  }

  get totalComputedAmount(): number {
    return this.items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
  }

  get monthlyBreakdownRows(): MonthlyBreakdownRow[] {
    if (this.invoiceMonthsCount <= 1 || this.invoiceMonthsList.length === 0) {
      return [];
    }

    const rowMap = new Map<string, MonthlyBreakdownRow>();
    for (const slot of this.invoiceMonthsList) {
      rowMap.set(slot.key, {
        monthLabel: slot.label,
        monthKey: slot.key,
        heads: [],
        monthTotal: 0
      });
    }

    const slots = this.invoiceMonthsList;
    const addHeadToMonth = (slot: InvoiceMonthSlot, item: EditableInvoiceItem, itemIndex: number, amount: number): void => {
      const row = rowMap.get(slot.key);
      if (!row) return;
      row.heads.push({
        name: item.headName,
        amount,
        itemIndex,
        paidAmount: item.paidAmount
      });
      row.monthTotal = Math.round((row.monthTotal + amount) * 100) / 100;
    };

    for (const [itemIndex, it] of this.items.entries()) {
      const amount = Number(it.amount) || 0;
      if (amount <= 0) continue;

      // 1. Explicit user-selected month on this item
      if (it.targetMonthKey) {
        const slot = slots.find(month => month.key === it.targetMonthKey);
        if (slot) addHeadToMonth(slot, it, itemIndex, amount);
        continue;
      }

      const matchedHead = this.availableFeeHeads.find(h =>
        (it.feeHeadId && h.id === it.feeHeadId) ||
        (h.name && it.headName && h.name.trim().toLowerCase() === it.headName.trim().toLowerCase())
      );
      const isTransport = (it.headName || '').trim().toLowerCase().startsWith('transport');
      const freq = matchedHead?.frequency;

      // 2. Monthly recurring heads (Tuition, Transport, Coaching, Hostel, etc.) -> split across all months
      if (isTransport || freq === 'Monthly' || (!freq && slots.length > 1 && Math.abs(amount % slots.length) < 0.01)) {
        const basePerMonth = Math.floor((amount / slots.length) * 100) / 100;
        let distributed = 0;
        slots.forEach((slot, idx) => {
          const share = idx === slots.length - 1
            ? Math.round((amount - distributed) * 100) / 100
            : basePerMonth;
          distributed += share;
          addHeadToMonth(slot, it, itemIndex, share);
        });
        continue;
      }

      // 3. Scheduled TermWise / Annual heads -> match ApplicableMonths inside this invoice's window
      const appMonths = matchedHead?.applicableMonths || [];
      const matchingSlots = appMonths.length > 0
        ? slots.filter(s => appMonths.includes(s.month))
        : [];

      if (matchingSlots.length > 0) {
        const baseShare = Math.floor((amount / matchingSlots.length) * 100) / 100;
        let distributed = 0;
        matchingSlots.forEach((slot, idx) => {
          const share = idx === matchingSlots.length - 1
            ? Math.round((amount - distributed) * 100) / 100
            : baseShare;
          distributed += share;
          addHeadToMonth(slot, it, itemIndex, share);
        });
        continue;
      }

      // 4. Fallback (OneTime / AdHoc / Unmapped) -> first month of the invoice window
      addHeadToMonth(slots[0], it, itemIndex, amount);
    }

    return Array.from(rowMap.values());
  }

  get monthlyBreakdownTotal(): number {
    return Math.round(
      this.monthlyBreakdownRows.reduce((sum, r) => sum + r.monthTotal, 0) * 100
    ) / 100;
  }

  prepareAddForMonth(monthKey: string): void {
    this.showQuickCreateHead = false;
    this.addForm.patchValue({
      feeHeadId: '',
      customName: '',
      amount: 1000,
      targetMonthKey: monthKey
    });
    this.addHeadSection?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  removeItemFromMonth(monthKey: string, itemIndex: number): void {
    const item = this.items[itemIndex];
    if (!item || item.paidAmount > 0 || this.saving || this.hasActiveMonthItemEdit) return;

    const allocations = this.monthlyBreakdownRows
      .flatMap(row => row.heads
        .filter(head => head.itemIndex === itemIndex)
        .map(head => ({ monthKey: row.monthKey, amount: head.amount })));
    if (!allocations.some(allocation => allocation.monthKey === monthKey)) return;

    if (item.targetMonthKey) {
      this.items.splice(itemIndex, 1);
      return;
    }

    const remainingAllocations = allocations.filter(allocation => allocation.monthKey !== monthKey);
    this.items.splice(itemIndex, 1, ...remainingAllocations.map(allocation => ({
      ...item,
      id: undefined,
      amount: allocation.amount,
      paidAmount: 0,
      isNew: true,
      targetMonthKey: allocation.monthKey
    })));
  }

  isEditingMonthItem(monthKey: string, itemIndex: number): boolean {
    return this.editingMonthItem?.monthKey === monthKey &&
      this.editingMonthItem.itemIndex === itemIndex;
  }

  startMonthItemEdit(monthKey: string, itemIndex: number, amount: number, paidAmount: number): void {
    if (paidAmount > 0 || this.saving || this.hasActiveMonthItemEdit) return;
    this.editingMonthItem = { monthKey, itemIndex };
    this.monthEditAmountControl.setValue(amount);
    this.monthEditAmountControl.markAsPristine();
    this.monthEditAmountControl.markAsUntouched();
  }

  saveMonthItemEdit(monthKey: string, itemIndex: number): void {
    const item = this.items[itemIndex];
    const editedAmount = Number(this.monthEditAmountControl.value);
    if (!item || item.paidAmount > 0 || this.saving ||
        !this.isEditingMonthItem(monthKey, itemIndex) ||
        this.monthEditAmountControl.invalid || !Number.isFinite(editedAmount)) {
      return;
    }

    const amount = Math.round(editedAmount * 100) / 100;
    if (item.targetMonthKey) {
      item.amount = amount;
      this.cancelMonthItemEdit();
      return;
    }

    const allocations = this.monthlyBreakdownRows
      .flatMap(row => row.heads
        .filter(head => head.itemIndex === itemIndex)
        .map(head => ({
          monthKey: row.monthKey,
          amount: row.monthKey === monthKey ? amount : head.amount
        })));
    if (!allocations.some(allocation => allocation.monthKey === monthKey)) return;

    this.items.splice(itemIndex, 1, ...allocations.map(allocation => ({
      ...item,
      id: undefined,
      amount: allocation.amount,
      paidAmount: 0,
      isNew: true,
      targetMonthKey: allocation.monthKey
    })));
    this.cancelMonthItemEdit();
  }

  cancelMonthItemEdit(): void {
    this.editingMonthItem = null;
    this.monthEditAmountControl.reset(null);
  }

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private coachingService: CoachingService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialogRef: MatDialogRef<EditInvoiceDialogComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: EditInvoiceDialogData
  ) {
    this.addForm = this.fb.group({
      feeHeadId: ['', [Validators.required]],
      customName: [''],
      amount: [1000, [Validators.required, Validators.min(1)]],
      targetMonthKey: ['']
    });

    const defaultScope = this.authService.hasSchoolModule() && !this.authService.hasCoachingModule()
      ? 'School'
      : (!this.authService.hasSchoolModule() && this.authService.hasCoachingModule() ? 'Coaching' : 'Both');

    this.quickCreateForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      amount: [1000, [Validators.required, Validators.min(1)]],
      category: ['Miscellaneous', [Validators.required]],
      frequency: ['AdHoc', [Validators.required]],
      applicableTo: [defaultScope, [Validators.required]],
      targetMonthKey: ['']
    });

    this.multiMonthForm = this.fb.group({
      applyScope: ['Single'],
      syncMode: ['SyncChangesOnly'],
      addMissingToOtherMonths: [false],
      rangeFromId: [''],
      rangeToId: ['']
    });
  }

  ngOnInit(): void {
    this.computeInvoicePeriodLabel();

    // Populate existing items from invoice
    if (this.data.invoice.items && this.data.invoice.items.length > 0) {
      this.items = this.data.invoice.items.map(it => ({
        id: it.id,
        feeHeadId: it.feeHeadId,
        headName: it.headName,
        amount: it.amount,
        paidAmount: it.paidAmount || 0,
        isNew: false,
        targetMonthKey: it.targetMonthKey || undefined
      }));
    } else {
      // Fallback row if invoice had no child items
      this.items = [{
        feeHeadId: undefined,
        headName: this.data.invoice.title || 'Tuition Fee',
        amount: this.data.invoice.totalAmount,
        paidAmount: this.data.invoice.paidAmount || 0,
        isNew: false
      }];
    }

    this.initialItemsSnapshot = this.items.map(it => ({ ...it }));
    this.selectedMultiInvoiceIds.add(this.data.invoice.id);

    this.feesService.getStudentDiscountContext(this.data.invoice.studentId, {
      dueFrom: this.data?.dueFrom,
      dueTo: this.data?.dueTo,
      tillCurrentMonth: this.data?.tillCurrentMonth
    }).subscribe({
      next: (ctx) => {
        const editable = (ctx?.pendingInvoices || []).filter(inv => (inv.paidAmount || 0) <= 0);
        this.editableSiblingInvoices = editable;
        if (editable.length > 0) {
          const curIdx = editable.findIndex(x => x.invoiceId === this.data.invoice.id);
          this.multiMonthForm.patchValue({
            rangeFromId: curIdx >= 0 ? editable[curIdx].invoiceId : editable[0].invoiceId,
            rangeToId: editable[editable.length - 1].invoiceId
          }, { emitEvent: false });
        }
      },
      error: () => {}
    });

    // Load available active fee heads for dropdown (filtered by tenant's licensed modules)
    this.feesService.getFeeHeads(true).subscribe({
      next: (heads) => {
        const hasSchool = this.authService.hasSchoolModule();
        const hasCoaching = this.authService.hasCoachingModule();
        this.availableFeeHeads = (heads || []).filter(h => {
          const scope = (h.applicableTo || 'Both').toLowerCase();
          if (scope === 'coaching' && !hasCoaching) return false;
          if (scope === 'school' && !hasSchool) return false;
          return true;
        });
        this.filteredFeeHeads = [...this.availableFeeHeads];
        this.loadScheduledMatrixFeeHeads();
      },
      error: (err) => console.error('Failed to load fee heads', err)
    });
  }

  private loadScheduledMatrixFeeHeads(): void {
    if (this.invoiceMonthsCount <= 1 || this.invoiceMonthsList.length === 0) return;

    this.matrixHeadsLoading = true;
    this.coachingService.getStudentAdmissionRecord(
      this.data.invoice.studentId,
      this.authService.selectedBranchId() || undefined
    ).subscribe({
      next: (students) => {
        const student = (students || []).find(
          (record: InvoiceStudentScope) => record.id === this.data.invoice.studentId
        );
        if (!student) {
          this.matrixHeadsLoading = false;
          this.confirmDialog.alert(
            'Fee Matrix Not Loaded',
            'Could not find this student to check the class or batch fee matrix.',
            'danger'
          );
          return;
        }

        const requests: Observable<ClassFeeStructureItem[]>[] = [];
        if (student.isSchoolStudent && student.classId) {
          requests.push(this.feesService.getClassFeeStructures(student.classId));
        }
        if (student.isCoachingStudent) {
          if (student.batchId) {
            requests.push(this.feesService.getClassFeeStructures(undefined, student.batchId));
          } else if (!student.isSchoolStudent && student.classId) {
            requests.push(this.feesService.getClassFeeStructures(student.classId));
          }
        }

        if (requests.length === 0) {
          this.matrixHeadsLoading = false;
          return;
        }

        forkJoin(requests).subscribe({
          next: (structureGroups) => {
            this.addScheduledMatrixHeads(structureGroups.flat());
            this.matrixHeadsLoading = false;
          },
          error: (err) => {
            this.matrixHeadsLoading = false;
            console.error('Failed to load scheduled fee matrix entries', err);
            this.confirmDialog.alert(
              'Fee Matrix Not Loaded',
              err.error?.message || err.message || 'Could not load scheduled fee heads from the fee matrix.',
              'danger'
            );
          }
        });
      },
      error: (err) => {
        this.matrixHeadsLoading = false;
        console.error('Failed to load student scope for scheduled fee heads', err);
        this.confirmDialog.alert(
          'Fee Matrix Not Loaded',
          err.error?.message || err.message || 'Could not load the student class or batch for fee matrix lookup.',
          'danger'
        );
      }
    });
  }

  private addScheduledMatrixHeads(structures: ClassFeeStructureItem[]): void {
    const scheduledStructures = structures.filter(structure => {
      const frequency = (structure.frequency || '').toLowerCase();
      return structure.isActive &&
        structure.amount > 0 &&
        structure.applicableMonth != null &&
        this.availableFeeHeads.some(head => head.id === structure.feeHeadId) &&
        (frequency === 'annual' || frequency === 'termwise');
    });

    for (const structure of scheduledStructures) {
      const slot = this.invoiceMonthsList.find(month => month.month === structure.applicableMonth);
      if (!slot || this.hasFeeHeadInMonth(structure.feeHeadId, structure.feeHeadName, slot.key)) continue;

      this.items.push({
        feeHeadId: structure.feeHeadId,
        headName: structure.feeHeadName,
        amount: structure.amount,
        paidAmount: 0,
        isNew: true,
        targetMonthKey: slot.key
      });
    }
  }

  private hasFeeHeadInMonth(feeHeadId: string, headName: string, monthKey: string): boolean {
    const normalizedName = headName.trim().toLowerCase();
    return this.monthlyBreakdownRows.some(row =>
      row.monthKey === monthKey &&
      row.heads.some(head => {
        const item = this.items[head.itemIndex];
        return item?.feeHeadId === feeHeadId ||
          item?.headName.trim().toLowerCase() === normalizedName;
      })
    );
  }

  onFeeHeadDropdownOpened(isOpen: boolean): void {
    if (isOpen) {
      setTimeout(() => {
        if (this.feeHeadSearchInput?.nativeElement) {
          this.feeHeadSearchInput.nativeElement.focus();
        }
      }, 120);
    } else {
      this.lastSearchTextBeforeClose = this.feeHeadSearchText;
      this.feeHeadSearchText = '';
      this.filteredFeeHeads = [...this.availableFeeHeads];
    }
  }

  filterFeeHeads(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.feeHeadSearchText = input ? input.value : '';
    this.applyFeeHeadFilter();
  }

  clearFeeHeadSearch(event: Event): void {
    event.stopPropagation();
    this.feeHeadSearchText = '';
    this.applyFeeHeadFilter();
    setTimeout(() => {
      this.feeHeadSearchInput?.nativeElement?.focus();
    }, 50);
  }

  applyFeeHeadFilter(): void {
    const q = (this.feeHeadSearchText || '').trim().toLowerCase();
    if (!q) {
      this.filteredFeeHeads = [...this.availableFeeHeads];
      return;
    }
    this.filteredFeeHeads = this.availableFeeHeads.filter(h => {
      const nameMatch = h.name && h.name.toLowerCase().includes(q);
      const codeMatch = h.code && h.code.toLowerCase().includes(q);
      const catMatch = h.category && h.category.toLowerCase().includes(q);
      const freqMatch = h.frequency && h.frequency.toLowerCase().includes(q);
      const descMatch = h.description && h.description.toLowerCase().includes(q);
      const monthMatch = this.getFeeHeadScheduleLabel(h).toLowerCase().includes(q);
      return Boolean(nameMatch || codeMatch || catMatch || freqMatch || descMatch || monthMatch);
    });
  }

  getFeeHeadScheduleLabel(fh: FeeHead): string {
    const months = fh.applicableMonths;
    if (months && months.length > 0) {
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const labels = months.filter(m => m >= 1 && m <= 12).map(m => names[m - 1]);
      if (labels.length > 0) {
        return `Applies in: ${labels.join(', ')}`;
      }
    }
    const freq = (fh.frequency || '').toLowerCase();
    if (freq === 'monthly') return 'Applies: Every Month';
    if (freq === 'onetime') return 'Applies: One-Time (Admission)';
    if (freq === 'adhoc') return 'Applies: Ad-Hoc (As Needed)';
    return 'Applies: As per Fee Matrix';
  }

  getSelectedFeeHeadName(): string {
    const id = this.addForm?.get('feeHeadId')?.value;
    if (!id) return '';
    const head = this.availableFeeHeads.find(h => h.id === id);
    return head ? head.name : '';
  }

  onFeeHeadSelected(feeHeadId: string): void {
    if (feeHeadId === '__QUICK_CREATE__') {
      const prefill = (this.lastSearchTextBeforeClose || this.feeHeadSearchText || '').trim();
      this.addForm.get('feeHeadId')?.setValue('');
      this.openQuickCreateHead(prefill);
      return;
    }

    const selected = this.availableFeeHeads.find(h => h.id === feeHeadId);
    if (selected) {
      // If selected head is Coaching Fee and student has a batch with standardMonthlyFee, suggest it
      if (selected.code === 'COACH' && this.data.standardMonthlyFee) {
        this.addForm.get('amount')?.setValue(this.data.standardMonthlyFee);
      } else if (selected.code === 'COACH') {
        this.addForm.get('amount')?.setValue(1200);
      }
    }
  }

  openQuickCreateHead(prefillName = ''): void {
    const cleanName = (prefillName || '').trim();
    const currentAmount = Number(this.addForm.get('amount')?.value) || 1000;
    const defaultScope = this.authService.hasSchoolModule() && !this.authService.hasCoachingModule()
      ? 'School'
      : (!this.authService.hasSchoolModule() && this.authService.hasCoachingModule() ? 'Coaching' : 'Both');

    this.quickCreateForm.patchValue({
      name: cleanName,
      amount: currentAmount > 0 ? currentAmount : 1000,
      category: 'Miscellaneous',
      frequency: 'AdHoc',
      applicableTo: defaultScope,
      targetMonthKey: this.addForm.get('targetMonthKey')?.value || ''
    });
    this.showQuickCreateHead = true;
    this.feeHeadSelect?.close();
  }

  cancelQuickCreateHead(): void {
    this.showQuickCreateHead = false;
  }

  private generateFeeHeadCode(name: string): string {
    const base = name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 14) || 'HEAD';

    const existingCodes = new Set(
      this.availableFeeHeads.map(h => (h.code || '').toUpperCase())
    );
    if (!existingCodes.has(base)) return base;

    let counter = 1;
    while (existingCodes.has(`${base}_${counter}`)) {
      counter++;
    }
    return `${base}_${counter}`;
  }

  onQuickCreateAndAdd(): void {
    if (this.quickCreateForm.invalid || this.creatingHead) return;

    const val = this.quickCreateForm.value;
    const cleanName = (val.name || '').trim();
    const amount = Number(val.amount);
    if (!cleanName || amount <= 0) return;

    // If a head with the exact same name already exists, reuse it directly
    const existing = this.availableFeeHeads.find(
      h => h.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      this.items.push({
        feeHeadId: existing.id,
        headName: existing.name,
        amount,
        paidAmount: 0,
        isNew: true,
        targetMonthKey: val.targetMonthKey || undefined
      });
      this.showQuickCreateHead = false;
      this.feeHeadSearchText = '';
      this.filteredFeeHeads = [...this.availableFeeHeads];
      return;
    }

    this.creatingHead = true;
    this.feesService.saveFeeHead({
      name: cleanName,
      code: this.generateFeeHeadCode(cleanName),
      category: val.category || 'Miscellaneous',
      frequency: val.frequency || 'AdHoc',
      applicableTo: val.applicableTo || 'Both',
      isActive: true,
      isDefault: false,
      sortOrder: this.availableFeeHeads.length + 1
    }).subscribe({
      next: (createdHead) => {
        this.creatingHead = false;
        this.availableFeeHeads = [...this.availableFeeHeads, createdHead];
        this.filteredFeeHeads = [...this.availableFeeHeads];
        this.items.push({
          feeHeadId: createdHead.id,
          headName: createdHead.name,
          amount,
          paidAmount: 0,
          isNew: true,
          targetMonthKey: val.targetMonthKey || undefined
        });
        this.showQuickCreateHead = false;
        this.feeHeadSearchText = '';
        this.addForm.reset({
          feeHeadId: '',
          customName: '',
          amount: 1000,
          targetMonthKey: val.targetMonthKey || ''
        });
      },
      error: (err) => {
        this.creatingHead = false;
        console.error('Failed to quick-create fee head', err);
        this.confirmDialog.alert(
          'Create Failed',
          err.error?.message || err.message || 'Could not create fee head. Please try again.',
          'danger'
        );
      }
    });
  }

  onAmountChange(): void {
    // Triggers recalculation via getter
  }

  removeItem(index: number): void {
    const it = this.items[index];
    if (it.paidAmount > 0) return;
    this.items.splice(index, 1);
  }

  onAddHead(): void {
    if (this.addForm.invalid) return;
    const val = this.addForm.value;
    const selectedHead = this.availableFeeHeads.find(h => h.id === val.feeHeadId);
    const headName = selectedHead ? selectedHead.name : val.customName;
    const amount = Number(val.amount);

    if (!headName || amount <= 0) return;

    const targetMonthKey = val.targetMonthKey || '';
    this.items.push({
      feeHeadId: val.feeHeadId || undefined,
      headName: headName,
      amount: amount,
      paidAmount: 0,
      isNew: true,
      targetMonthKey: targetMonthKey || undefined
    });

    // Reset add form
    this.addForm.reset({
      feeHeadId: '',
      customName: '',
      amount: 1000,
      targetMonthKey
    });
    this.feeHeadSearchText = '';
    this.filteredFeeHeads = [...this.availableFeeHeads];
  }

  get saveButtonLabel(): string {
    if (this.multiMonthForm?.value?.applyScope === 'Multiple' && this.selectedMultiInvoiceIds.size > 1) {
      return `Save & Update ${this.selectedMultiInvoiceIds.size} Month(s)`;
    }
    return 'Save & Update Invoice';
  }

  getEditableMonthShortLabel(inv: StudentDiscountInvoiceOption): string {
    const dt = new Date(inv.dueDate);
    if (!isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(dt);
    }
    return inv.title || inv.invoiceNumber;
  }

  getEditableMonthOptionLabel(inv: StudentDiscountInvoiceOption): string {
    return `${this.getEditableMonthShortLabel(inv)} (${inv.invoiceNumber})`;
  }

  setMultiScope(scope: 'Single' | 'Multiple'): void {
    this.multiMonthForm.patchValue({ applyScope: scope });
    if (scope === 'Multiple' && this.selectedMultiInvoiceIds.size <= 1) {
      this.onMultiRangeChange();
    }
  }

  isEditableMonthSelected(invId: string): boolean {
    return this.selectedMultiInvoiceIds.has(invId);
  }

  toggleEditableMonth(invId: string): void {
    if (invId === this.data.invoice.id) return;
    if (this.selectedMultiInvoiceIds.has(invId)) this.selectedMultiInvoiceIds.delete(invId);
    else this.selectedMultiInvoiceIds.add(invId);
  }

  selectAllEditableMonths(includeAll: boolean): void {
    this.selectedMultiInvoiceIds.clear();
    this.selectedMultiInvoiceIds.add(this.data.invoice.id);
    if (includeAll) {
      if (this.editableSiblingInvoices.length > 0) {
        this.multiMonthForm.patchValue({
          rangeFromId: this.editableSiblingInvoices[0].invoiceId,
          rangeToId: this.editableSiblingInvoices[this.editableSiblingInvoices.length - 1].invoiceId
        }, { emitEvent: false });
      }
      for (const inv of this.editableSiblingInvoices) {
        this.selectedMultiInvoiceIds.add(inv.invoiceId);
      }
    }
  }

  selectThisAndFollowingMonths(): void {
    const list = this.editableSiblingInvoices;
    if (list.length === 0) return;
    const curIdx = Math.max(0, list.findIndex(x => x.invoiceId === this.data.invoice.id));
    this.multiMonthForm.patchValue({
      rangeFromId: list[curIdx].invoiceId,
      rangeToId: list[list.length - 1].invoiceId
    }, { emitEvent: false });
    this.onMultiRangeChange();
  }

  onMultiRangeChange(): void {
    const list = this.editableSiblingInvoices;
    if (list.length === 0) return;
    const fId = this.multiMonthForm.value.rangeFromId;
    const tId = this.multiMonthForm.value.rangeToId;
    const i1 = Math.max(0, list.findIndex(x => x.invoiceId === fId));
    const i2 = list.findIndex(x => x.invoiceId === tId);
    const endIdx = i2 >= 0 ? i2 : list.length - 1;
    const lo = Math.min(i1, endIdx);
    const hi = Math.max(i1, endIdx);

    this.selectedMultiInvoiceIds.clear();
    this.selectedMultiInvoiceIds.add(this.data.invoice.id);
    for (let idx = lo; idx <= hi; idx++) {
      this.selectedMultiInvoiceIds.add(list[idx].invoiceId);
    }
  }

  private computeChangeOps(): { opType: 'Upsert' | 'Remove'; feeHeadId?: string; headName: string; amount: number; targetMonthKey?: string }[] {
    const ops: { opType: 'Upsert' | 'Remove'; feeHeadId?: string; headName: string; amount: number; targetMonthKey?: string }[] = [];
    const normKey = (it: { feeHeadId?: string; headName: string }) =>
      it.feeHeadId ? `ID:${it.feeHeadId}` : `NAME:${(it.headName || '').trim().toLowerCase()}`;

    const initialMap = new Map<string, EditableInvoiceItem>();
    for (const orig of this.initialItemsSnapshot) {
      if ((orig.amount || 0) <= 0) continue;
      initialMap.set(normKey(orig), orig);
    }

    const currentMap = new Map<string, EditableInvoiceItem>();
    for (const cur of this.items) {
      if ((cur.amount || 0) <= 0) continue;
      currentMap.set(normKey(cur), cur);
    }

    for (const [k, cur] of currentMap.entries()) {
      const prev = initialMap.get(k);
      if (!prev || Math.abs(Number(cur.amount) - Number(prev.amount)) > 0.001) {
        ops.push({
          opType: 'Upsert',
          feeHeadId: cur.feeHeadId,
          headName: cur.headName,
          amount: Number(cur.amount),
          targetMonthKey: cur.targetMonthKey
        });
      }
    }

    for (const [k, orig] of initialMap.entries()) {
      if (!currentMap.has(k)) {
        ops.push({
          opType: 'Remove',
          feeHeadId: orig.feeHeadId,
          headName: orig.headName,
          amount: 0,
          targetMonthKey: orig.targetMonthKey
        });
      }
    }

    return ops;
  }

  onSaveChanges(): void {
    if (this.items.length === 0 || this.saving) return;

    const mv = this.multiMonthForm.value;
    const isMulti = mv.applyScope === 'Multiple' && this.selectedMultiInvoiceIds.size > 1;
    const syncMode = (mv.syncMode as 'SyncChangesOnly' | 'ReplaceAll') || 'SyncChangesOnly';
    const changeOps = isMulti && syncMode === 'SyncChangesOnly' ? this.computeChangeOps() : undefined;

    if (isMulti && syncMode === 'SyncChangesOnly' && (!changeOps || changeOps.length === 0)) {
      this.confirmDialog.alert(
        'No Fee Head Changes Detected',
        'Please edit an amount, add a new fee head, or remove a head above before syncing across multiple months (or switch to "Copy Exact List to Selected Months").',
        'warning'
      );
      return;
    }

    // If any brand-new head was added, auto-enable addMissingToOtherMonths when syncing changed heads
    const hasAddedNewHead = (changeOps || []).some(op =>
      op.opType === 'Upsert' && !this.initialItemsSnapshot.some(orig =>
        (op.feeHeadId && orig.feeHeadId === op.feeHeadId) ||
        orig.headName.trim().toLowerCase() === op.headName.trim().toLowerCase()
      )
    );

    this.saving = true;
    const payload = this.items.map(it => ({
      feeHeadId: it.feeHeadId,
      headName: it.headName,
      amount: Number(it.amount),
      targetMonthKey: it.targetMonthKey
    }));

    this.feesService.updateInvoiceItems(
      this.data.invoice.id,
      payload,
      isMulti
        ? {
            targetInvoiceIds: Array.from(this.selectedMultiInvoiceIds),
            syncMode,
            addMissingToOtherMonths: !!mv.addMissingToOtherMonths || hasAddedNewHead,
            changeOps
          }
        : undefined
    ).subscribe({
      next: (res) => {
        this.saving = false;
        this.confirmDialog.alert(
          'Invoice Updated',
          res.message || `Invoice ${this.data.invoice.invoiceNumber} fee heads updated successfully.`,
          'success'
        );
        this.dialogRef.close(true);
      },
      error: (err) => {
        this.saving = false;
        console.error('Failed to update invoice items', err);
        this.confirmDialog.alert(
          'Update Failed',
          err.error?.message || err.message || 'Failed to update invoice items.',
          'danger'
        );
      }
    });
  }

  private computeInvoicePeriodLabel(): void {
    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const invNo = (this.data.invoice?.invoiceNumber || '').trim();
    const match = invNo.match(/INV-(\d{4})(\d{2})([QHY])?-/i);

    if (match) {
      const startYear = parseInt(match[1], 10);
      const startMonth = parseInt(match[2], 10); // 1..12
      const cycleCode = (match[3] || '').toUpperCase();
      const monthsCount = cycleCode === 'Y' ? 12 : (cycleCode === 'H' ? 6 : (cycleCode === 'Q' ? 3 : 1));
      this.invoiceMonthsCount = monthsCount;

      if (startMonth >= 1 && startMonth <= 12) {
        this.invoiceMonthsList = [];
        for (let offset = 0; offset < monthsCount; offset++) {
          const totalIdx = (startYear * 12 + (startMonth - 1)) + offset;
          const y = Math.floor(totalIdx / 12);
          const mIdx = totalIdx % 12;
          const mNum = mIdx + 1;
          this.invoiceMonthsList.push({
            year: y,
            month: mNum,
            label: `${shortMonths[mIdx]} ${y}`,
            key: `${y}-${String(mNum).padStart(2, '0')}`
          });
        }

        if (monthsCount === 1) {
          this.invoicePeriodLabel = `${shortMonths[startMonth - 1]} ${startYear}`;
          return;
        }
        const endSlot = this.invoiceMonthsList[this.invoiceMonthsList.length - 1];
        this.invoicePeriodLabel = `${shortMonths[startMonth - 1]} ${startYear} – ${endSlot.label} (${monthsCount} Months)`;
        return;
      }
    }

    if (this.data.invoice?.title) {
      this.invoicePeriodLabel = this.data.invoice.title;
      return;
    }

    if (this.data.invoice?.dueDate) {
      const d = new Date(this.data.invoice.dueDate);
      if (!isNaN(d.getTime())) {
        this.invoicePeriodLabel = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', year: 'numeric' });
      }
    }
  }

  getItemPeriodSubtext(it: EditableInvoiceItem): string {
    if (it.targetMonthKey) {
      const slot = this.invoiceMonthsList.find(m => m.key === it.targetMonthKey);
      if (slot) return `Applied Month: ${slot.label}`;
    }
    const basePeriod = this.invoicePeriodLabel;
    if (!basePeriod) return '';
    const matchedHead = this.availableFeeHeads.find(h =>
      (it.feeHeadId && h.id === it.feeHeadId) ||
      (h.name && it.headName && h.name.trim().toLowerCase() === it.headName.trim().toLowerCase())
    );
    const freq = matchedHead?.frequency;
    if (freq && freq !== 'Monthly') {
      return `${basePeriod} • ${freq}`;
    }
    if (freq === 'Monthly' && this.invoiceMonthsCount > 1 && it.amount > 0) {
      const perMonth = Math.round((it.amount / this.invoiceMonthsCount) * 100) / 100;
      return `${basePeriod} (₹${perMonth.toLocaleString('en-IN')}/mo)`;
    }
    return basePeriod;
  }

  onClose(): void {
    this.dialogRef.close(false);
  }
}
