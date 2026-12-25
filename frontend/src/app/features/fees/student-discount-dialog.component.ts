import { Component, Inject, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  FeesService,
  StudentDiscountContext,
  StudentDiscountHeadOption,
  StudentDiscountInvoiceOption,
  ApplyStudentDiscountRequest
} from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

export interface StudentDiscountDialogData {
  studentId: string;
  studentName?: string;
  invoiceId?: string;
}

@Component({
  selector: 'app-student-discount-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatProgressBarModule,
    MatTooltipModule,
    IstDatetimeDirective
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="discount-dialog-shell">
      <!-- Standard Light-Blue Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>redeem</mat-icon>
          </div>
          <div>
            <h2 mat-dialog-title class="dialog-title">Apply Student Discount / Concession</h2>
            <p class="dialog-subtitle">
              Reduce fee for <strong>{{ context?.studentName || data.studentName || 'Student' }}</strong>
              @if (context?.rollNumber) {
                <span> &bull; Roll: <strong>{{ context?.rollNumber }}</strong></span>
              }
              @if (context?.className) {
                <span> &bull; {{ context?.className }}{{ context?.sectionName ? ' (' + context?.sectionName + ')' : '' }}</span>
              }
              @if (context?.batchName) {
                <span> &bull; {{ context?.batchName }}</span>
              }
              &mdash; Master Fee Heads stay unchanged for other students
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()" [disabled]="saving" aria-label="Close dialog">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Global Loader -->
      @if (loading || saving) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <mat-dialog-content class="dialog-body">
        @if (!loading && context) {
          <!-- Existing Concessions Warning (Prevents Double Discounting) -->
          @if (context.activeConcessions.length > 0) {
            <div class="active-rules-banner">
              <mat-icon>verified</mat-icon>
              <div class="arb-text">
                <strong>Existing Active Concession(s) on Student:</strong>
                @for (ac of context.activeConcessions; track ac.id; let last = $last) {
                  <span>
                    {{ ac.title }} ({{ ac.discountMode === 'Percentage' ? ac.discountValue + '%' : '₹' + ac.discountValue }}
                    {{ ac.feeHeadName ? 'on ' + ac.feeHeadName : 'on Recurring Tuition' }})@if (!last) {, }
                  </span>
                }
              </div>
            </div>
          }

          <form [formGroup]="discountForm" class="discount-form-grid">
            <!-- 1. Fee Head Selection -->
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Target Fee Head</mat-label>
              <mat-select formControlName="headKey">
                <mat-option value="ALL_RECURRING">All Applicable Recurring Heads on Invoice</mat-option>
                @for (h of context.availableFeeHeads; track getHeadOptionKey(h)) {
                  <mat-option [value]="getHeadOptionKey(h)">
                    {{ h.headName }}
                    @if (h.currentAmount > 0) {
                      (Current: ₹{{ h.currentAmount | number:'1.0-0' }}/mo)
                    }
                  </mat-option>
                }
              </mat-select>
              <mat-hint>Does NOT alter Fee Heads Master for other students</mat-hint>
            </mat-form-field>

            <!-- 2. Concession Category -->
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Concession Category</mat-label>
              <mat-select formControlName="concessionType">
                <mat-option value="SpecialManagement">Management Fee Concession</mat-option>
                <mat-option value="MeritScholarship">Merit Scholarship</mat-option>
                <mat-option value="StaffWard">Staff Ward / Teacher Child</mat-option>
                <mat-option value="EWS_RTE">EWS / Financial Relief</mat-option>
                <mat-option value="SiblingDiscount">Sibling Discount</mat-option>
                <mat-option value="SportsQuota">Sports / Cultural Quota</mat-option>
              </mat-select>
            </mat-form-field>

            <!-- 3. Entry Mode Selector -->
            <div class="full-span entry-mode-strip">
              <span class="em-label">How do you want to set discount?</span>
              <div class="em-pills">
                <button
                  type="button"
                  class="em-pill"
                  [class.active]="entryMode === 'TargetPayable'"
                  [disabled]="currentHeadBaseAmount <= 0"
                  (click)="switchEntryMode('TargetPayable')"
                  [matTooltip]="currentHeadBaseAmount <= 0 ? 'Select a fee head with an active amount first' : 'Enter the final amount the student should pay (e.g. 300 instead of 400)'">
                  <mat-icon>price_check</mat-icon>
                  <span>Set New Payable Fee (₹)</span>
                </button>
                <button
                  type="button"
                  class="em-pill"
                  [class.active]="entryMode === 'FixedDiscount'"
                  (click)="switchEntryMode('FixedDiscount')">
                  <mat-icon>currency_rupee</mat-icon>
                  <span>Enter Flat Discount (₹ Off)</span>
                </button>
                <button
                  type="button"
                  class="em-pill"
                  [class.active]="entryMode === 'PercentDiscount'"
                  (click)="switchEntryMode('PercentDiscount')">
                  <mat-icon>percent</mat-icon>
                  <span>Enter Percentage (% Off)</span>
                </button>
              </div>
            </div>

            <!-- 4. Amount Inputs -->
            @if (entryMode === 'TargetPayable') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>New Student Fee Amount (₹)</mat-label>
                <input matInput type="number" min="0" [max]="currentHeadBaseAmount" formControlName="targetPayableAmount" placeholder="e.g. 300" />
                <span matPrefix style="padding-left: 6px; font-weight: 700; color: #64748b;">₹&nbsp;</span>
                <mat-hint>Current: ₹{{ currentHeadBaseAmount | number:'1.0-0' }} &rarr; Discount: ₹{{ computedDiscountValue | number:'1.0-2' }}/mo</mat-hint>
              </mat-form-field>
            } @else if (entryMode === 'FixedDiscount') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Flat Discount Per Month (₹)</mat-label>
                <input matInput type="number" min="1" formControlName="fixedDiscountAmount" placeholder="e.g. 100" />
                <span matPrefix style="padding-left: 6px; font-weight: 700; color: #64748b;">₹&nbsp;</span>
                @if (currentHeadBaseAmount > 0) {
                  <mat-hint>New payable on ₹{{ currentHeadBaseAmount | number:'1.0-0' }}: ₹{{ MathMax(0, currentHeadBaseAmount - computedDiscountValue) | number:'1.0-2' }}/mo</mat-hint>
                }
              </mat-form-field>
            } @else {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Discount Percentage (%)</mat-label>
                <input matInput type="number" min="1" max="100" formControlName="percentDiscountValue" placeholder="e.g. 25" />
                <span matSuffix style="padding-right: 8px; font-weight: 700; color: #64748b;">%</span>
                @if (currentHeadBaseAmount > 0) {
                  <mat-hint>₹{{ MathRound(currentHeadBaseAmount * (computedDiscountValue / 100)) | number:'1.0-0' }} off per month on ₹{{ currentHeadBaseAmount | number:'1.0-0' }}</mat-hint>
                }
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Concession Label / Policy Title</mat-label>
              <input matInput formControlName="title" placeholder="e.g. Tuition Fee Concession" />
            </mat-form-field>

            <!-- 5. Scope Cards -->
            <div class="full-span scope-cards-wrap">
              <span class="em-label">Where should this discount apply?</span>
              <div class="scope-cards-grid">
                <button
                  type="button"
                  class="scope-card"
                  [class.active]="discountForm.value.applicationScope === 'PendingAndFuture'"
                  (click)="setScope('PendingAndFuture')">
                  <div class="sc-top">
                    <mat-icon>all_inclusive</mat-icon>
                    <strong>Pending + All Future Months</strong>
                    <span class="rec-tag">Recommended</span>
                  </div>
                  <p>Updates selected existing pending invoices NOW &amp; auto-applies on upcoming monthly / Catch-Up / Auto-Pilot bills.</p>
                </button>

                <button
                  type="button"
                  class="scope-card"
                  [class.active]="discountForm.value.applicationScope === 'SelectedPendingInvoices'"
                  [disabled]="context.pendingInvoices.length === 0"
                  (click)="setScope('SelectedPendingInvoices')">
                  <div class="sc-top">
                    <mat-icon>receipt_long</mat-icon>
                    <strong>Selected Pending Bills Only</strong>
                  </div>
                  <p>One-time discount on checked pending invoices below. Upcoming months remain normal ₹{{ currentHeadBaseAmount > 0 ? (currentHeadBaseAmount | number:'1.0-0') : 'Master' }}.</p>
                </button>

                <button
                  type="button"
                  class="scope-card"
                  [class.active]="discountForm.value.applicationScope === 'FutureOnly'"
                  (click)="setScope('FutureOnly')">
                  <div class="sc-top">
                    <mat-icon>event_upcoming</mat-icon>
                    <strong>Future Months Only</strong>
                  </div>
                  <p>Leaves already-generated bills untouched; saves permanent discount rule starting from upcoming billing cycles.</p>
                </button>
              </div>
            </div>

            <!-- 6. Approved By & Remarks -->
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Approved By</mat-label>
              <input matInput formControlName="approvedBy" placeholder="e.g. Principal / Director" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Remarks / Justification (Optional)</mat-label>
              <input matInput formControlName="remarks" placeholder="e.g. Approved by Management — tuition ₹300/month" />
            </mat-form-field>
          </form>

          <!-- 7. Pending Invoices Interactive Checklist & Live Preview -->
          @if (discountForm.value.applicationScope !== 'FutureOnly') {
            <div class="invoices-preview-section">
              <div class="ips-header">
                <div class="ips-title">
                  <mat-icon>fact_check</mat-icon>
                  <span>Select Existing Pending Invoices to Adjust ({{ selectedInvoiceIds.size }} / {{ context.pendingInvoices.length }})</span>
                </div>
                <div class="ips-actions">
                  <button type="button" class="mini-link-btn" (click)="selectAllInvoices(true)">Select All</button>
                  <button type="button" class="mini-link-btn" (click)="selectAllInvoices(false)">Clear</button>
                </div>
              </div>

              @if (context.pendingInvoices.length > 0) {
                <div class="table-responsive">
                  <table class="inv-preview-table">
                    <thead>
                      <tr>
                        <th style="width: 42px;">Pick</th>
                        <th>Invoice &amp; Period</th>
                        <th>Fee Heads Breakdown</th>
                        <th>Current Due</th>
                        <th>Discount Now</th>
                        <th>New Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (inv of context.pendingInvoices; track inv.invoiceId) {
                        @let preview = getInvoicePreview(inv);
                        <tr [class.row-selected]="isInvoiceSelected(inv.invoiceId)" [class.row-ineligible]="!preview.eligible">
                          <td>
                            <mat-checkbox
                              color="primary"
                              [checked]="isInvoiceSelected(inv.invoiceId)"
                              [disabled]="!preview.eligible"
                              (change)="toggleInvoice(inv.invoiceId, $event.checked)">
                            </mat-checkbox>
                          </td>
                          <td>
                            <div class="inv-no-txt">{{ inv.invoiceNumber }}</div>
                            <div class="inv-title-txt">{{ inv.title }}</div>
                            <div class="inv-date-txt">Due: <span [appIstDatetime]="inv.dueDate" format="date"></span></div>
                          </td>
                          <td>
                            <div class="head-chips-wrap">
                              @for (it of inv.items; track it.id) {
                                <span class="hc-pill" [class.neg]="it.amount < 0" [class.target-match]="isTargetItem(it)">
                                  {{ it.headName }}: ₹{{ it.amount | number:'1.0-0' }}
                                </span>
                              }
                            </div>
                          </td>
                          <td class="num-col">₹{{ inv.dueAmount | number:'1.2-2' }}</td>
                          <td class="num-col disc-col">
                            @if (isInvoiceSelected(inv.invoiceId) && preview.discountAmount > 0) {
                              -₹{{ preview.discountAmount | number:'1.2-2' }}
                            } @else if (!preview.eligible) {
                              <span class="muted-tag">{{ preview.skipReason }}</span>
                            } @else {
                              ₹0.00
                            }
                          </td>
                          <td class="num-col net-col">
                            @if (isInvoiceSelected(inv.invoiceId) && preview.discountAmount > 0) {
                              <strong>₹{{ preview.newDue | number:'1.2-2' }}</strong>
                            } @else {
                              ₹{{ inv.dueAmount | number:'1.2-2' }}
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>

                <div class="preview-summary-bar">
                  <div class="ps-item">
                    <span>Selected Bills Total Before:</span>
                    <strong>₹{{ totalPreviewBefore | number:'1.2-2' }}</strong>
                  </div>
                  <div class="ps-item green">
                    <span>Total Discount Applied:</span>
                    <strong>-₹{{ totalPreviewDiscount | number:'1.2-2' }}</strong>
                  </div>
                  <div class="ps-item blue">
                    <span>New Net Payable Balance:</span>
                    <strong>₹{{ totalPreviewAfter | number:'1.2-2' }}</strong>
                  </div>
                </div>
              } @else {
                <div class="empty-pending-note">
                  <mat-icon>info</mat-icon>
                  <span>No pending unpaid invoices found for this student. Choose "Future Months Only" to save a permanent rule.</span>
                </div>
              }
            </div>
          }
        }
      </mat-dialog-content>

      <div class="dialog-footer">
        <button type="button" matButton="filled" class="app-button-cancel" (click)="close()" [disabled]="saving">
          Cancel
        </button>
        <button
          type="button"
          color="primary"
          matButton="filled"
          class="action-btn"
          [disabled]="!canSubmit || saving || loading"
          (click)="submit()">
          <mat-icon>check_circle</mat-icon>
          <span>{{ submitButtonLabel }}</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .discount-dialog-shell {
      display: flex;
      flex-direction: column;
      max-height: 92vh;
      width: 100%;
      overflow: hidden;
    }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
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
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .dialog-title {
      margin: 0 !important;
      padding: 0 !important;
      font-size: 1.15rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .dialog-subtitle {
      margin: 3px 0 0;
      font-size: 0.8rem;
      color: #3b82f6;
      line-height: 1.35;
      strong { color: #1e40af; }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }

    .dialog-body {
      padding: 14px 20px !important;
      display: flex;
      flex-direction: column;
      gap: 12px;
      flex: 1 1 auto;
      min-height: 0;
      max-height: none !important;
      overflow-y: auto;
      > * { flex-shrink: 0; }
    }

    .active-rules-banner {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      font-size: 0.82rem;
      mat-icon { color: #d97706; flex-shrink: 0; }
    }

    .discount-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px 12px;
      align-items: start;
      width: 100%;
      > mat-form-field { width: 100%; min-width: 0; }
    }

    .full-span {
      grid-column: 1 / -1;
      width: 100%;
    }

    .em-label {
      display: block;
      font-size: 0.78rem;
      font-weight: 700;
      color: #475569;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .entry-mode-strip {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
    }

    .em-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .em-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
      mat-icon { font-size: 17px; width: 17px; height: 17px; }
      &:hover:not(:disabled):not(.active) { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
      &.active {
        background: #2563eb;
        border-color: #1d4ed8;
        color: #ffffff;
        box-shadow: 0 3px 8px -2px rgba(37, 99, 235, 0.35);
      }
      &:disabled { opacity: 0.48; cursor: not-allowed; }
    }

    .scope-cards-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .scope-card {
      text-align: left;
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      flex-direction: column;
      gap: 6px;
      &:hover:not(:disabled):not(.active) { border-color: #93c5fd; background: #f8fafc; }
      &.active {
        border-color: #2563eb;
        background: #eff6ff;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.14);
      }
      &:disabled { opacity: 0.5; cursor: not-allowed; }

      .sc-top {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        color: #1e3a8a;
        font-size: 0.84rem;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      }
      .rec-tag {
        font-size: 0.66rem;
        font-weight: 700;
        background: #dcfce7;
        color: #166534;
        padding: 2px 7px;
        border-radius: 999px;
      }
      p {
        margin: 0;
        font-size: 0.75rem;
        color: #475569;
        line-height: 1.35;
      }
    }

    .invoices-preview-section {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      flex-shrink: 0;
    }

    .ips-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding: 10px 14px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .ips-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 0.88rem;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .ips-actions {
      display: flex;
      gap: 10px;
    }

    .mini-link-btn {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 0.75rem;
      font-weight: 600;
      color: #1d4ed8;
      cursor: pointer;
      &:hover { background: #eff6ff; }
    }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .inv-preview-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 640px;
      th {
        text-align: left;
        padding: 9px 12px;
        font-size: 0.73rem;
        font-weight: 700;
        color: #475569;
        background: #f1f5f9;
        border-bottom: 1px solid #cbd5e1;
        white-space: nowrap;
      }
      td {
        padding: 10px 12px;
        border-bottom: 1px solid #e2e8f0;
        vertical-align: top;
        font-size: 0.82rem;
      }
      tr.row-selected { background: #f0fdf4; }
      tr.row-ineligible { opacity: 0.55; background: #f8fafc; }
    }

    .inv-no-txt { font-weight: 700; color: #1e3a8a; font-size: 0.8rem; }
    .inv-title-txt { font-size: 0.77rem; color: #334155; }
    .inv-date-txt { font-size: 0.72rem; color: #64748b; margin-top: 2px; }

    .head-chips-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .hc-pill {
      font-size: 0.71rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #e2e8f0;
      &.target-match { background: #dbeafe; border-color: #93c5fd; color: #1e3a8a; font-weight: 700; }
      &.neg { background: #dcfce7; border-color: #86efac; color: #166534; }
    }

    .num-col { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .disc-col { color: #059669; font-weight: 700; }
    .net-col { color: #1e3a8a; }
    .muted-tag { font-size: 0.72rem; color: #64748b; font-weight: 500; }

    .preview-summary-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      background: #eff6ff;
      border-top: 1px solid #bfdbfe;
      font-size: 0.85rem;
      .ps-item { display: flex; align-items: center; gap: 8px; color: #334155; }
      .ps-item.green strong { color: #047857; font-size: 0.96rem; }
      .ps-item.blue strong { color: #1e3a8a; font-size: 0.98rem; }
    }

    .empty-pending-note {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 14px;
      color: #475569;
      font-size: 0.83rem;
      mat-icon { color: #3b82f6; }
    }

    .dialog-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding: 12px 20px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    @media (max-width: 780px) {
      .discount-form-grid { grid-template-columns: minmax(0, 1fr); }
      .scope-cards-grid { grid-template-columns: minmax(0, 1fr); }
    }
  `]
})
export class StudentDiscountDialogComponent implements OnInit {
  loading = true;
  saving = false;
  context: StudentDiscountContext | null = null;
  entryMode: 'TargetPayable' | 'FixedDiscount' | 'PercentDiscount' = 'TargetPayable';
  selectedInvoiceIds = new Set<string>();
  discountForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<StudentDiscountDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: StudentDiscountDialogData
  ) {
    const approver = this.authService.currentUser()?.fullName || 'Administration';
    this.discountForm = this.fb.group({
      headKey: ['ALL_RECURRING', Validators.required],
      concessionType: ['SpecialManagement', Validators.required],
      targetPayableAmount: [null],
      fixedDiscountAmount: [null],
      percentDiscountValue: [null],
      title: ['Tuition Fee Concession', Validators.required],
      applicationScope: ['PendingAndFuture', Validators.required],
      approvedBy: [approver],
      remarks: ['']
    });
  }

  ngOnInit(): void {
    this.feesService.getStudentDiscountContext(this.data.studentId).subscribe({
      next: ctx => {
        this.context = ctx;
        // Default select Tuition Fee head if present on student's bills so 400 -> 300 flow is 1-step
        const tuitionOpt = ctx.availableFeeHeads.find(h => /tuition/i.test(h.headName) && h.currentAmount > 0)
          || ctx.availableFeeHeads.find(h => h.currentAmount > 0);
        if (tuitionOpt) {
          this.discountForm.patchValue({
            headKey: this.getHeadOptionKey(tuitionOpt),
            title: `${tuitionOpt.headName} Concession`
          }, { emitEvent: false });
          this.entryMode = 'TargetPayable';
        } else {
          this.entryMode = 'FixedDiscount';
        }

        // Pre-check pending invoices (if user has pending bills; if none, default to FutureOnly)
        if (ctx.pendingInvoices.length > 0) {
          for (const inv of ctx.pendingInvoices) {
            this.selectedInvoiceIds.add(inv.invoiceId);
          }
        } else {
          this.discountForm.patchValue({ applicationScope: 'FutureOnly' }, { emitEvent: false });
        }

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: err => {
        this.loading = false;
        this.cdr.detectChanges();
        this.confirmDialog.alert(
          'Unable to Load Discount Details',
          err?.error?.message || 'Could not load student invoices and fee heads.',
          'danger'
        );
        this.dialogRef.close();
      }
    });
  }

  getHeadOptionKey(h: StudentDiscountHeadOption): string {
    return h.feeHeadId ? `ID:${h.feeHeadId}` : `NAME:${h.headName}`;
  }

  get selectedHeadOption(): StudentDiscountHeadOption | null {
    const key = this.discountForm?.value?.headKey as string;
    if (!key || key === 'ALL_RECURRING' || !this.context) return null;
    return this.context.availableFeeHeads.find(h => this.getHeadOptionKey(h) === key) || null;
  }

  get currentHeadBaseAmount(): number {
    return this.selectedHeadOption?.currentAmount || 0;
  }

  get computedDiscountMode(): 'FixedAmount' | 'Percentage' {
    return this.entryMode === 'PercentDiscount' ? 'Percentage' : 'FixedAmount';
  }

  get computedDiscountValue(): number {
    const fv = this.discountForm.value;
    if (this.entryMode === 'TargetPayable') {
      const target = Number(fv.targetPayableAmount);
      if (isNaN(target) || fv.targetPayableAmount === null || fv.targetPayableAmount === '') return 0;
      return Math.max(0, Math.round((this.currentHeadBaseAmount - target) * 100) / 100);
    }
    if (this.entryMode === 'FixedDiscount') {
      const fixed = Number(fv.fixedDiscountAmount);
      return isNaN(fixed) || fixed < 0 ? 0 : Math.round(fixed * 100) / 100;
    }
    const pct = Number(fv.percentDiscountValue);
    return isNaN(pct) || pct < 0 ? 0 : Math.min(100, Math.round(pct * 100) / 100);
  }

  MathMax(a: number, b: number): number { return Math.max(a, b); }
  MathRound(v: number): number { return Math.round(v * 100) / 100; }

  switchEntryMode(mode: 'TargetPayable' | 'FixedDiscount' | 'PercentDiscount'): void {
    this.entryMode = mode;
    if (mode === 'TargetPayable' && this.currentHeadBaseAmount <= 0) {
      this.entryMode = 'FixedDiscount';
    }
  }

  setScope(scope: 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly'): void {
    this.discountForm.patchValue({ applicationScope: scope });
  }

  isTargetItem(it: { feeHeadId?: string | null; headName: string; amount: number; description?: string | null }): boolean {
    if (it.amount <= 0 || it.description === 'InventoryKit' || it.description === 'LateFeeFine') return false;
    const sel = this.selectedHeadOption;
    if (!sel) return true;
    if (sel.feeHeadId && it.feeHeadId) return sel.feeHeadId === it.feeHeadId;
    return it.headName.trim().toLowerCase() === sel.headName.trim().toLowerCase();
  }

  getInvoicePreview(inv: StudentDiscountInvoiceOption): { eligible: boolean; discountAmount: number; newDue: number; skipReason: string } {
    const sel = this.selectedHeadOption;
    const posTargets = inv.items.filter(it => this.isTargetItem(it));
    if (posTargets.length === 0) {
      return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: 'Head not in bill' };
    }

    const alreadyDiscOnTarget = inv.items
      .filter(it => it.amount < 0 && (!sel || (sel.feeHeadId ? it.feeHeadId === sel.feeHeadId : it.headName.toLowerCase().includes(sel.headName.toLowerCase()))))
      .reduce((s, it) => s + Math.abs(it.amount), 0);

    const targetRemaining = Math.max(0, posTargets.reduce((s, it) => s + it.amount, 0) - alreadyDiscOnTarget);
    if (targetRemaining <= 0) {
      return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: 'Already waived' };
    }

    const val = this.computedDiscountValue;
    if (val <= 0) {
      return { eligible: true, discountAmount: 0, newDue: inv.dueAmount, skipReason: '' };
    }

    const months = Math.max(1, inv.monthsCovered || 1);
    const raw = this.computedDiscountMode === 'Percentage'
      ? Math.round(targetRemaining * (val / 100) * 100) / 100
      : Math.min(targetRemaining, Math.round(val * months * 100) / 100);

    const finalDisc = Math.round(Math.min(raw, inv.dueAmount) * 100) / 100;
    return {
      eligible: true,
      discountAmount: finalDisc,
      newDue: Math.max(0, Math.round((inv.dueAmount - finalDisc) * 100) / 100),
      skipReason: ''
    };
  }

  isInvoiceSelected(invoiceId: string): boolean {
    return this.selectedInvoiceIds.has(invoiceId);
  }

  toggleInvoice(invoiceId: string, checked: boolean): void {
    if (checked) this.selectedInvoiceIds.add(invoiceId);
    else this.selectedInvoiceIds.delete(invoiceId);
  }

  selectAllInvoices(select: boolean): void {
    this.selectedInvoiceIds.clear();
    if (select && this.context) {
      for (const inv of this.context.pendingInvoices) {
        if (this.getInvoicePreview(inv).eligible) {
          this.selectedInvoiceIds.add(inv.invoiceId);
        }
      }
    }
  }

  get selectedEligibleInvoices(): StudentDiscountInvoiceOption[] {
    if (!this.context) return [];
    return this.context.pendingInvoices.filter(inv =>
      this.selectedInvoiceIds.has(inv.invoiceId) && this.getInvoicePreview(inv).eligible
    );
  }

  get totalPreviewBefore(): number {
    return this.selectedEligibleInvoices.reduce((s, inv) => s + inv.dueAmount, 0);
  }

  get totalPreviewDiscount(): number {
    return this.selectedEligibleInvoices.reduce((s, inv) => s + this.getInvoicePreview(inv).discountAmount, 0);
  }

  get totalPreviewAfter(): number {
    return Math.max(0, Math.round((this.totalPreviewBefore - this.totalPreviewDiscount) * 100) / 100);
  }

  get canSubmit(): boolean {
    if (!this.context || this.discountForm.invalid || this.computedDiscountValue <= 0) return false;
    const scope = this.discountForm.value.applicationScope;
    if (scope !== 'FutureOnly' && this.selectedEligibleInvoices.length === 0) return false;
    return true;
  }

  get submitButtonLabel(): string {
    if (this.saving) return 'Applying Discount...';
    const scope = this.discountForm.value.applicationScope;
    if (scope === 'FutureOnly') return 'Save Future Concession Rule';
    if (scope === 'SelectedPendingInvoices') return `Apply -₹${this.totalPreviewDiscount.toLocaleString('en-IN')} to Selected Bills`;
    return `Apply Now & Save Future Rule`;
  }

  submit(): void {
    if (!this.canSubmit || !this.context) return;

    const fv = this.discountForm.value;
    const sel = this.selectedHeadOption;
    const scope = fv.applicationScope as 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly';
    const selectedIds = scope === 'FutureOnly' ? [] : this.selectedEligibleInvoices.map(x => x.invoiceId);

    const payload: ApplyStudentDiscountRequest = {
      studentId: this.context.studentId,
      feeHeadId: sel?.feeHeadId || null,
      targetHeadName: sel?.headName || null,
      concessionType: fv.concessionType || 'SpecialManagement',
      title: (fv.title || 'Student Fee Concession').trim(),
      discountMode: this.computedDiscountMode,
      discountValue: this.computedDiscountValue,
      applicationScope: scope,
      invoiceIds: selectedIds,
      approvedBy: fv.approvedBy?.trim() || null,
      remarks: fv.remarks?.trim() || null
    };

    this.saving = true;
    this.feesService.applyStudentDiscount(payload).subscribe({
      next: res => {
        this.saving = false;
        this.confirmDialog.alert(
          'Discount Applied Successfully',
          res.message + (res.messageHi ? `\n\n${res.messageHi}` : ''),
          'info'
        );
        this.dialogRef.close({ updated: true, result: res });
      },
      error: err => {
        this.saving = false;
        this.cdr.detectChanges();
        this.confirmDialog.alert(
          'Failed to Apply Discount',
          err?.error?.message || 'Could not apply discount to student invoices.',
          'danger'
        );
      }
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
