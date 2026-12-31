import { Component, Inject, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormControl, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import {
  FeesService,
  StudentFeeOverrideContext,
  StudentFeeOverrideHeadRow,
  StudentDiscountInvoiceOption,
  SaveStudentFeeOverridesRequest
} from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface StudentFeeOverridesDialogData {
  studentId: string;
  studentName?: string;
}

@Component({
  selector: 'app-student-fee-overrides-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatNativeDateModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="override-dialog">
      <!-- Light Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-wrap">
            <mat-icon>tune</mat-icon>
          </div>
          <div class="header-titles">
            <h2 mat-dialog-title class="main-title">Student Custom Fee Rates (Override Matrix)</h2>
            <p class="subtitle">
              Set custom fee amounts for <strong>{{ context?.studentName || data.studentName || 'Student' }}</strong> • Other students stay on standard Class Fee Matrix • Safe for Auto-Pilot &amp; Catch-Up
            </p>
          </div>
        </div>
        <button
          type="button"
          class="close-btn"
          (click)="close()"
          [disabled]="saving"
          matTooltip="Close"
          mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <mat-dialog-content class="dialog-content">
        @if (loading) {
          <div class="single-loader-wrap">
            <mat-spinner diameter="40"></mat-spinner>
            <span>Loading student fee matrix &amp; active overrides...</span>
          </div>
        } @else if (context) {
          <!-- Unified Student Context + Validity Ribbon -->
          <form [formGroup]="metaForm" class="unified-top-panel">
            <div class="top-summary-row">
              <div class="st-name-line">
                <strong class="st-name">{{ context.studentName }}</strong>
                @if (context.rollNumber) {
                  <span class="st-roll">Roll #{{ context.rollNumber }}</span>
                }
                @if (context.className) {
                  <span class="meta-chip">{{ context.className }}@if (context.sectionName) { ({{ context.sectionName }}) }</span>
                }
                @if (context.batchName) {
                  <span class="meta-chip batch">{{ context.batchName }}</span>
                }
                <span class="safe-inline-tag" matTooltip="28th Auto-Pilot, Monthly Billing & Catch-Up automatically use these custom rates for this student only.">
                  <mat-icon>verified_user</mat-icon>
                  Auto-Pilot Safe
                </span>
              </div>
              <div class="banner-summary-pills">
                <span class="mini-kpi">Custom: <strong>{{ activeOverrideCount }}</strong></span>
                <span class="mini-kpi highlight">Session: <strong>{{ context.currentSessionLabel }}</strong></span>
              </div>
            </div>

            <div class="validity-inline-row">
              <span class="strip-label">Validity:</span>
              <div class="validity-chips">
                <button
                  type="button"
                  class="v-chip"
                  [class.active]="metaForm.value.validityMode === 'sessionEnd'"
                  (click)="setValidityMode('sessionEnd')">
                  <mat-icon>school</mat-icon>
                  <span>Till Session End ({{ toDisplayIstDate(context.currentSessionEnd) }})</span>
                </button>
                <button
                  type="button"
                  class="v-chip"
                  [class.active]="metaForm.value.validityMode === 'ongoing'"
                  (click)="setValidityMode('ongoing')">
                  <mat-icon>all_inclusive</mat-icon>
                  <span>Ongoing</span>
                </button>
                <button
                  type="button"
                  class="v-chip"
                  [class.active]="metaForm.value.validityMode === 'custom'"
                  (click)="setValidityMode('custom')">
                  <mat-icon>date_range</mat-icon>
                  <span>Custom Range</span>
                </button>
              </div>
            </div>

            @if (metaForm.value.validityMode === 'custom') {
              <div class="custom-dates-row">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date-field">
                  <mat-label>Starts From</mat-label>
                  <input matInput [matDatepicker]="fromPicker" formControlName="applicableFromDate" />
                  <mat-datepicker-toggle matSuffix [for]="fromPicker"></mat-datepicker-toggle>
                  <mat-datepicker #fromPicker></mat-datepicker>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date-field">
                  <mat-label>Valid Until Date</mat-label>
                  <input matInput [matDatepicker]="toPicker" formControlName="applicableToDate" />
                  <mat-datepicker-toggle matSuffix [for]="toPicker"></mat-datepicker-toggle>
                  <mat-datepicker #toPicker></mat-datepicker>
                </mat-form-field>
              </div>
            }
          </form>

          <!-- Heads Matrix vs Custom Rate Table (Full Focus) -->
          <div class="heads-card">
            <div class="card-head" [formGroup]="metaForm">
              <div class="head-title-group">
                <span>Fee Heads Rate Table ({{ filteredHeads.length }} / {{ context.heads.length }})</span>
                <div class="filter-tabs">
                  <button
                    type="button"
                    class="f-tab"
                    [class.active]="metaForm.value.headFilterMode === 'all'"
                    (click)="setHeadFilterMode('all')">
                    All ({{ context.heads.length }})
                  </button>
                  <button
                    type="button"
                    class="f-tab"
                    [class.active]="metaForm.value.headFilterMode === 'matrixOnly'"
                    (click)="setHeadFilterMode('matrixOnly')">
                    Matrix / Facility &amp; Active ({{ matrixOrActiveCount }})
                  </button>
                </div>
              </div>

              <div class="head-right-tools">
                <div class="inline-search-box">
                  <mat-icon>search</mat-icon>
                  <input
                    type="text"
                    formControlName="searchTerm"
                    placeholder="Search head (Tuition, Exam...)" />
                  @if (metaForm.value.searchTerm) {
                    <button
                      type="button"
                      class="clear-search-btn"
                      (click)="metaForm.patchValue({ searchTerm: '' })"
                      matTooltip="Clear search">
                      <mat-icon>close</mat-icon>
                    </button>
                  }
                </div>
                <button
                  type="button"
                  class="mini-link-btn danger"
                  (click)="clearAllOverrides()"
                  [disabled]="saving || activeOverrideCount === 0">
                  Reset All
                </button>
              </div>
            </div>

            <div class="table-responsive">
              <table class="override-table">
                <thead>
                  <tr>
                    <th style="min-width: 260px;">Fee Head &amp; Schedule</th>
                    <th style="min-width: 135px; text-align: right;">Base / Matrix Rate</th>
                    <th style="min-width: 180px;">Student Custom Rate (₹)</th>
                    <th style="min-width: 130px; text-align: right;">Difference</th>
                    <th style="width: 52px; text-align: center;">Reset</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of filteredHeads; track row.feeHeadId) {
                    @if (getControlForHead(row.feeHeadId); as ctrl) {
                      <tr [class.custom-active]="getNumericRate(ctrl.value) > 0" [class.in-matrix]="row.matrixAmount > 0 && getNumericRate(ctrl.value) === 0">
                        <td>
                          <div class="head-info-inline">
                            <strong>{{ row.headName }}</strong>
                            <div class="head-tags">
                              <span class="code-pill">{{ row.headCode }}</span>
                              <span class="freq-pill">{{ row.frequency }}</span>
                              @if (getNumericRate(ctrl.value) > 0) {
                                <span class="active-pill">Custom Active</span>
                              } @else if (row.matrixAmount > 0) {
                                <span class="matrix-pill">{{ isFacilityHead(row.headCode) ? 'Student Facility' : 'In Matrix' }}</span>
                              }
                            </div>
                          </div>
                        </td>
                        <td class="num-col">
                          @if (row.matrixAmount > 0) {
                            <span class="matrix-amt">₹{{ row.matrixAmount | number:'1.2-2' }}</span>
                          } @else {
                            <span class="not-set">Not in Matrix</span>
                          }
                        </td>
                        <td>
                          <div
                            class="rate-input-box"
                            [class.has-val]="getNumericRate(ctrl.value) > 0"
                            [class.has-err]="isInvalidRateInput(ctrl.value)">
                            <span class="rupee-pfx">₹</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              class="rate-input"
                              [formControl]="ctrl"
                              [placeholder]="row.matrixAmount > 0 ? ('Matrix: ' + row.matrixAmount) : 'Leave blank'" />
                          </div>
                          @if (isInvalidRateInput(ctrl.value)) {
                            <div class="rate-err-msg">Min ₹1 required (or clear to use Matrix)</div>
                          }
                        </td>
                        <td class="num-col">
                          @if (getNumericRate(ctrl.value) > 0) {
                            @let diff = getNumericRate(ctrl.value) - row.matrixAmount;
                            <span class="diff-badge" [class.up]="diff > 0" [class.down]="diff < 0" [class.same]="diff === 0">
                              {{ diff > 0 ? '+₹' + (diff | number:'1.0-2') : (diff < 0 ? '−₹' + ((-diff) | number:'1.0-2') : 'Same as Matrix') }}
                            </span>
                          } @else {
                            <span class="muted-dash">Uses Matrix</span>
                          }
                        </td>
                        <td style="text-align: center;">
                          @if (getNumericRate(ctrl.value) > 0) {
                            <button
                              type="button"
                              class="clear-row-btn"
                              (click)="clearSingleHead(row.feeHeadId)"
                              [disabled]="saving"
                              matTooltip="Clear custom rate & use Class Matrix"
                              mat-icon-button>
                              <mat-icon>restart_alt</mat-icon>
                            </button>
                          } @else {
                            <span class="muted-dash">—</span>
                          }
                        </td>
                      </tr>
                    }
                  }
                  @if (filteredHeads.length === 0) {
                    <tr>
                      <td colspan="5" class="empty-cell">No Fee Heads match your search or filter.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- Optional Unpaid Invoices Sync (Compact Horizontal Bar) -->
          @if (context.unpaidInvoices.length > 0 && activeOverrideCount > 0) {
            <div class="unpaid-sync-card">
              <div class="sync-left">
                <mat-checkbox [formControl]="syncUnpaidControl" color="primary">
                  <strong>Sync Unpaid Bills ({{ selectedUnpaidInvoiceIds.size }}/{{ context.unpaidInvoices.length }})</strong>
                </mat-checkbox>
                <span class="sync-note" matTooltip="Only ₹0 Paid bills can be synced — Paid & Partial receipts remain 100% protected.">₹0 Paid Only</span>
              </div>
              @if (syncUnpaidControl.value) {
                <div class="unpaid-chips-wrap">
                  @for (inv of context.unpaidInvoices; track inv.invoiceId) {
                    <div
                      class="unpaid-inv-pill"
                      [class.selected]="selectedUnpaidInvoiceIds.has(inv.invoiceId)"
                      (click)="toggleUnpaidInvoice(inv.invoiceId)">
                      <mat-icon>{{ selectedUnpaidInvoiceIds.has(inv.invoiceId) ? 'check_box' : 'check_box_outline_blank' }}</mat-icon>
                      <span>{{ inv.invoiceNumber }} • {{ formatIstMonth(inv.dueDate) }} (₹{{ inv.totalAmount | number:'1.0-0' }})</span>
                      @if (isUpcomingFutureInvoice(inv)) {
                        <span class="future-tag">Upcoming</span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
        }
      </mat-dialog-content>

      <div class="dialog-actions" [formGroup]="metaForm">
        <div class="footer-remarks-wrap">
          <mat-icon>edit_note</mat-icon>
          <input
            type="text"
            class="footer-remarks-input"
            formControlName="remarks"
            maxlength="300"
            placeholder="Reason / Remarks (Optional) e.g. Mid-session revised rate" />
        </div>
        <div class="footer-btns">
          <button
            type="button"
            class="cancel-btn"
            (click)="close()"
            [disabled]="saving"
            matButton="filled">
            Cancel
          </button>
          <button
            type="button"
            color="primary"
            class="action-btn submit-pill"
            (click)="submit()"
            [disabled]="loading || saving || !context || (!hasAnyChangeFromInitial && activeOverrideCount === 0)"
            matButton="filled">
            @if (saving) {
              <mat-spinner diameter="18" class="btn-spinner"></mat-spinner>
            } @else {
              <mat-icon>save</mat-icon>
            }
            <span>
              {{ saving ? 'Saving Custom Rates...' : (activeOverrideCount > 0 ? ('Save ' + activeOverrideCount + ' Custom Rate(s)') : 'Save / Clear Overrides') }}
            </span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .override-dialog {
      display: flex;
      flex-direction: column;
      height: min(92vh, 840px);
      max-height: 92vh;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 11px 18px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-shrink: 0;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .header-icon-wrap {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }

    .header-titles {
      min-width: 0;
      .main-title {
        margin: 0;
        padding: 0;
        font-size: 16.5px;
        line-height: 1.25;
        font-weight: 700;
        color: #1e3a8a;
      }
      .subtitle {
        margin: 1px 0 0;
        font-size: 12px;
        color: #3b82f6;
        strong { color: #1e40af; }
      }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      width: 34px !important;
      height: 34px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      &:hover { color: #1e293b; }
    }

    .dialog-content {
      padding: 10px 18px !important;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }

    .single-loader-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 48px 16px;
      color: #475569;
      font-size: 13.5px;
      font-weight: 500;
    }

    .unified-top-panel {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 9px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      flex-shrink: 0;
    }

    .top-summary-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .st-name-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      .st-name { font-size: 14px; color: #0f172a; }
      .st-roll { font-size: 11.5px; color: #64748b; font-weight: 600; }
      .meta-chip {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
        background: #e0f2fe;
        color: #0369a1;
        &.batch { background: #ede9fe; color: #6d28d9; }
      }
      .safe-inline-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 700;
        color: #065f46;
        background: #d1fae5;
        padding: 2px 8px;
        border-radius: 999px;
        cursor: help;
        mat-icon { font-size: 14px; width: 14px; height: 14px; color: #059669; }
      }
    }

    .banner-summary-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .mini-kpi {
      font-size: 11.5px;
      color: #475569;
      padding: 2px 9px;
      border-radius: 999px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      strong { color: #0f172a; }
      &.highlight { background: #eff6ff; border-color: #93c5fd; color: #1e40af; strong { color: #1d4ed8; } }
    }

    .validity-inline-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
    }

    .strip-label {
      font-size: 11px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .validity-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .v-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 11px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
      &.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
      }
    }

    .custom-dates-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      padding-top: 4px;
      .date-field { flex: 1; min-width: 190px; }
    }

    .heads-card {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      overflow: hidden;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      flex: 1 1 310px;
      min-height: 290px;
    }

    .card-head {
      padding: 7px 12px;
      background: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12.5px;
      font-weight: 700;
      color: #0f172a;
      flex-shrink: 0;
    }

    .head-title-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }

    .filter-tabs {
      display: inline-flex;
      background: #e2e8f0;
      padding: 2px;
      border-radius: 999px;
      gap: 2px;
    }

    .f-tab {
      border: none;
      background: transparent;
      color: #475569;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 999px;
      cursor: pointer;
      &.active {
        background: #ffffff;
        color: #1d4ed8;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
      }
    }

    .head-right-tools {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .inline-search-box {
      display: flex;
      align-items: center;
      gap: 5px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 3px 10px;
      min-width: 220px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #64748b; }
      input {
        border: none;
        outline: none;
        background: transparent;
        font-size: 12px;
        color: #0f172a;
        width: 100%;
      }
      .clear-search-btn {
        border: none;
        background: transparent;
        padding: 0;
        cursor: pointer;
        color: #64748b;
        display: inline-flex;
        align-items: center;
        mat-icon { font-size: 14px; width: 14px; height: 14px; }
      }
    }

    .mini-link-btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      border-radius: 999px;
      padding: 4px 11px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      &.danger { color: #b91c1c; border-color: #fecaca; background: #fef2f2; }
      &:disabled { opacity: 0.45; cursor: not-allowed; }
    }

    .table-responsive {
      flex: 1;
      min-height: 0;
      overflow: auto;
      -webkit-overflow-scrolling: touch;
    }

    .override-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
      th {
        position: sticky;
        top: 0;
        z-index: 2;
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        text-align: left;
        padding: 7px 12px;
        border-bottom: 1px solid #e2e8f0;
        white-space: nowrap;
      }
      td {
        padding: 5px 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }
      tr.in-matrix {
        background: #fcfdff;
      }
      tr.custom-active {
        background: #eff6ff;
      }
      tbody tr:hover {
        background: #f8fafc;
      }
      tbody tr.custom-active:hover {
        background: #dbeafe;
      }
    }

    .head-info-inline {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      strong { color: #0f172a; font-size: 12.5px; }
      .head-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        .code-pill, .freq-pill, .active-pill, .matrix-pill {
          font-size: 10px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
        }
        .code-pill { background: #e2e8f0; color: #334155; }
        .freq-pill { background: #f1f5f9; color: #475569; }
        .matrix-pill { background: #dcfce7; color: #166534; }
        .active-pill { background: #2563eb; color: #ffffff; }
      }
    }

    .num-col { text-align: right; white-space: nowrap; }
    .matrix-amt { font-weight: 700; color: #0f172a; }
    .not-set { font-size: 11px; color: #94a3b8; font-style: italic; }
    .muted-dash { font-size: 11px; color: #94a3b8; }

    .rate-input-box {
      display: flex;
      align-items: center;
      gap: 4px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      padding: 3px 8px;
      &.has-val {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.12);
      }
      &.has-err {
        border-color: #dc2626;
        background: #fef2f2;
        box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.14);
      }
      .rupee-pfx { font-weight: 700; color: #475569; font-size: 12px; }
      .rate-input {
        width: 100%;
        border: none;
        outline: none;
        font-size: 12.5px;
        font-weight: 700;
        color: #0f172a;
        background: transparent;
      }
    }

    .rate-err-msg {
      margin-top: 3px;
      font-size: 10.5px;
      font-weight: 700;
      color: #dc2626;
      line-height: 1.2;
    }

    .diff-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      &.up { background: #fef3c7; color: #b45309; }
      &.down { background: #dcfce7; color: #15803d; }
      &.same { background: #e2e8f0; color: #475569; }
    }

    .clear-row-btn {
      width: 28px !important;
      height: 28px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      color: #dc2626;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    .empty-cell {
      text-align: center;
      padding: 24px 12px !important;
      color: #64748b;
    }

    .unpaid-sync-card {
      padding: 6px 12px;
      border-radius: 9px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
    }

    .sync-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      .sync-note {
        font-size: 10.5px;
        font-weight: 700;
        color: #166534;
        background: #dcfce7;
        padding: 2px 7px;
        border-radius: 999px;
        cursor: help;
      }
    }

    .unpaid-chips-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .unpaid-inv-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      font-size: 11.5px;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #64748b; }
      &.selected {
        border-color: #16a34a;
        background: #ecfdf5;
        color: #14532d;
        mat-icon { color: #16a34a; }
      }
      .future-tag {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 999px;
        background: #dbeafe;
        color: #1d4ed8;
      }
    }

    .dialog-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 18px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      flex-shrink: 0;
    }

    .footer-remarks-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
      min-width: 220px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 5px 12px;
      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #64748b; flex-shrink: 0; }
      .footer-remarks-input {
        border: none;
        outline: none;
        background: transparent;
        font-size: 12px;
        color: #0f172a;
        width: 100%;
      }
    }

    .footer-btns {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .cancel-btn {
      border-radius: 999px !important;
      background: #e2e8f0 !important;
      color: #334155 !important;
    }

    .submit-pill {
      border-radius: 999px !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 0 20px !important;
      font-weight: 600 !important;
    }

    @media (max-width: 720px) {
      .override-dialog {
        height: auto;
      }
      .inline-search-box {
        width: 100%;
      }
      .dialog-header, .dialog-content, .dialog-actions {
        padding-left: 12px !important;
        padding-right: 12px !important;
      }
    }
  `]
})
export class StudentFeeOverridesDialogComponent implements OnInit {
  loading = true;
  saving = false;
  context: StudentFeeOverrideContext | null = null;

  metaForm: FormGroup;
  syncUnpaidControl = new FormControl<boolean>(true, { nonNullable: true });
  rateControls = new Map<string, FormControl<number | null>>();
  selectedUnpaidInvoiceIds = new Set<string>();
  initialRatesSnapshot = new Map<string, number | null>();

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<StudentFeeOverridesDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: StudentFeeOverridesDialogData
  ) {
    const todayIst = this.toPickerDate(new Date());
    this.metaForm = this.fb.group({
      validityMode: ['sessionEnd', Validators.required],
      applicableFromDate: [todayIst],
      applicableToDate: [null],
      headFilterMode: ['all'],
      searchTerm: [''],
      remarks: ['']
    });
  }

  ngOnInit(): void {
    this.loadContext();
  }

  private toIstDateString(val?: string | Date | null): string {
    if (!val) return '';
    if (val instanceof Date) {
      if (isNaN(val.getTime())) return '';
      return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
    }
    const iso = /^\d{4}-\d{2}-\d{2}/.exec(String(val));
    if (iso && !String(val).includes('T')) return iso[0];
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  }

  private toPickerDate(val?: string | Date | null): Date | null {
    const str = this.toIstDateString(val);
    if (!str) return null;
    const parts = str.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  toDisplayIstDate(val?: string | Date | null): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
  }

  formatIstMonth(val?: string | Date | null): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
  }

  isUpcomingFutureInvoice(inv: StudentDiscountInvoiceOption): boolean {
    if (!inv?.dueDate) return false;
    const dueMonth = this.toIstDateString(inv.dueDate).slice(0, 7);
    const curMonth = this.toIstDateString(new Date()).slice(0, 7);
    return dueMonth > curMonth;
  }

  private loadContext(): void {
    this.loading = true;
    this.feesService.getStudentFeeOverrides(this.data.studentId).subscribe({
      next: ctx => {
        this.context = ctx;
        this.rateControls.clear();
        this.initialRatesSnapshot.clear();
        this.selectedUnpaidInvoiceIds.clear();

        let existingValidityMode: 'sessionEnd' | 'ongoing' | 'custom' = ctx.currentSessionEnd ? 'sessionEnd' : 'ongoing';
        let existingFrom: Date | null = this.toPickerDate(new Date());
        let existingTo: Date | null = null;
        let existingRemarks = '';

        const sessionEndStr = this.toIstDateString(ctx.currentSessionEnd);

        for (const h of ctx.heads) {
          const val = (h.customAmount && h.customAmount > 0) ? h.customAmount : null;
          this.rateControls.set(h.feeHeadId, new FormControl<number | null>(val, [Validators.min(1)]));
          this.initialRatesSnapshot.set(h.feeHeadId, val);

          if (val && h.overrideId) {
            const toStr = this.toIstDateString(h.applicableTo);
            existingFrom = this.toPickerDate(h.applicableFrom) || existingFrom;
            if (!toStr) {
              existingValidityMode = 'ongoing';
            } else if (sessionEndStr && toStr === sessionEndStr) {
              existingValidityMode = 'sessionEnd';
            } else {
              existingValidityMode = 'custom';
              existingTo = this.toPickerDate(toStr);
            }
            if (!existingRemarks && h.remarks) existingRemarks = h.remarks;
          }
        }

        this.metaForm.patchValue({
          validityMode: existingValidityMode,
          applicableFromDate: existingFrom,
          applicableToDate: existingTo,
          remarks: existingRemarks
        }, { emitEvent: false });

        for (const inv of ctx.unpaidInvoices || []) {
          this.selectedUnpaidInvoiceIds.add(inv.invoiceId);
        }

        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Unable to Load Custom Rates',
          err?.error?.message || 'Could not load student fee matrix and overrides.',
          'danger'
        );
        this.dialogRef.close();
      }
    });
  }

  getControlForHead(feeHeadId: string): FormControl<number | null> | undefined {
    return this.rateControls.get(feeHeadId);
  }

  getNumericRate(val: any): number {
    const n = Number(val);
    return !isNaN(n) && n >= 1 ? Math.round(n * 100) / 100 : 0;
  }

  isInvalidRateInput(val: any): boolean {
    if (val === null || val === undefined || String(val).trim() === '') return false;
    const n = Number(val);
    return isNaN(n) || n < 1;
  }

  isFacilityHead(headCode?: string | null): boolean {
    const c = (headCode || '').trim().toUpperCase();
    return c === 'TRANS' || c === 'HOSTEL' || c === 'MESS' || c === 'LIB';
  }

  get filteredHeads(): StudentFeeOverrideHeadRow[] {
    if (!this.context) return [];
    const q = (this.metaForm.value.searchTerm || '').toString().trim().toLowerCase();
    const filterMode = this.metaForm.value.headFilterMode === 'matrixOnly' ? 'matrixOnly' : 'all';

    let rows = this.context.heads.filter(h => {
      if (q) {
        const matchesQuery =
          (h.headName || '').toLowerCase().includes(q) ||
          (h.headCode || '').toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }
      if (filterMode === 'matrixOnly') {
        const hasInitial = (this.initialRatesSnapshot.get(h.feeHeadId) ?? 0) > 0;
        const hasLive = this.getNumericRate(this.rateControls.get(h.feeHeadId)?.value) > 0;
        return h.matrixAmount > 0 || hasInitial || hasLive;
      }
      return true;
    });

    // Keep Class Matrix & pre-existing custom overrides cleanly grouped at the top without jumping while typing
    return [...rows].sort((a, b) => {
      const aInit = (this.initialRatesSnapshot.get(a.feeHeadId) ?? 0) > 0 ? 0 : 1;
      const bInit = (this.initialRatesSnapshot.get(b.feeHeadId) ?? 0) > 0 ? 0 : 1;
      if (aInit !== bInit) return aInit - bInit;
      const aMat = a.matrixAmount > 0 ? 0 : 1;
      const bMat = b.matrixAmount > 0 ? 0 : 1;
      if (aMat !== bMat) return aMat - bMat;
      return (a.headName || '').localeCompare(b.headName || '');
    });
  }

  get matrixOrActiveCount(): number {
    if (!this.context) return 0;
    return this.context.heads.filter(h =>
      h.matrixAmount > 0 ||
      (this.initialRatesSnapshot.get(h.feeHeadId) ?? 0) > 0 ||
      this.getNumericRate(this.rateControls.get(h.feeHeadId)?.value) > 0
    ).length;
  }

  setHeadFilterMode(mode: 'all' | 'matrixOnly'): void {
    this.metaForm.patchValue({ headFilterMode: mode });
  }

  get activeOverrideCount(): number {
    let count = 0;
    this.rateControls.forEach(ctrl => {
      if (this.getNumericRate(ctrl.value) > 0) count++;
    });
    return count;
  }

  get hasAnyChangeFromInitial(): boolean {
    for (const [id, ctrl] of this.rateControls.entries()) {
      const cur = this.getNumericRate(ctrl.value) || null;
      const init = this.initialRatesSnapshot.get(id) ?? null;
      if (cur !== init) return true;
    }
    return false;
  }

  setValidityMode(mode: 'sessionEnd' | 'ongoing' | 'custom'): void {
    this.metaForm.patchValue({
      validityMode: mode,
      applicableToDate: mode === 'custom'
        ? (this.toPickerDate(this.metaForm.value.applicableToDate) || this.toPickerDate(this.context?.currentSessionEnd))
        : null
    });
  }

  clearSingleHead(feeHeadId: string): void {
    this.rateControls.get(feeHeadId)?.setValue(null);
  }

  clearAllOverrides(): void {
    this.rateControls.forEach(ctrl => ctrl.setValue(null));
  }

  toggleUnpaidInvoice(invoiceId: string): void {
    if (this.selectedUnpaidInvoiceIds.has(invoiceId)) this.selectedUnpaidInvoiceIds.delete(invoiceId);
    else this.selectedUnpaidInvoiceIds.add(invoiceId);
  }

  submit(): void {
    if (!this.context || this.saving) return;

    const invalidHeadNames: string[] = [];
    const overrides: { feeHeadId: string; customAmount: number }[] = [];
    for (const h of this.context.heads) {
      const ctrl = this.rateControls.get(h.feeHeadId);
      if (!ctrl) continue;
      if (this.isInvalidRateInput(ctrl.value)) {
        invalidHeadNames.push(h.headName);
        continue;
      }
      const amt = this.getNumericRate(ctrl.value);
      if (amt > 0) overrides.push({ feeHeadId: h.feeHeadId, customAmount: amt });
    }

    if (invalidHeadNames.length > 0) {
      this.confirmDialog.alert(
        'Invalid Custom Fee Amount',
        `Please enter ₹1 or more (or leave blank to use standard Matrix) for:\n• ${invalidHeadNames.join('\n• ')}`,
        'warning'
      );
      return;
    }

    const fv = this.metaForm.value;
    const vMode = fv.validityMode as 'sessionEnd' | 'ongoing' | 'custom';
    let applicableFrom: string | null = null;
    let applicableTo: string | null = null;

    if (vMode === 'sessionEnd' && this.context.currentSessionEnd) {
      applicableTo = this.toIstDateString(this.context.currentSessionEnd);
    } else if (vMode === 'custom') {
      applicableFrom = this.toIstDateString(fv.applicableFromDate) || null;
      applicableTo = this.toIstDateString(fv.applicableToDate) || null;
      if (!applicableTo) {
        this.confirmDialog.alert('Valid Until Date Required', 'Please pick a Valid Until Date for custom range.', 'warning');
        return;
      }
      if (applicableFrom && applicableTo < applicableFrom) {
        this.confirmDialog.alert(
          'Invalid Date Range',
          '"Valid Until Date" cannot be earlier than "Starts From" date. Please choose a valid date range.',
          'warning'
        );
        return;
      }
    }

    const dto: SaveStudentFeeOverridesRequest = {
      studentId: this.context.studentId,
      overrides,
      applicableFrom,
      applicableTo,
      approvedBy: this.authService.currentUser()?.fullName || 'Administration',
      remarks: fv.remarks ? fv.remarks.toString().trim() : null,
      syncToUnpaidInvoices: !!this.syncUnpaidControl.value && this.selectedUnpaidInvoiceIds.size > 0,
      unpaidInvoiceIds: !!this.syncUnpaidControl.value ? Array.from(this.selectedUnpaidInvoiceIds) : null
    };

    this.saving = true;
    this.cdr.markForCheck();

    this.feesService.saveStudentFeeOverrides(dto).subscribe({
      next: res => {
        this.saving = false;
        this.confirmDialog.alert(
          'Custom Fee Rates Saved',
          res.message + (res.messageHi ? `\n\n${res.messageHi}` : ''),
          'success'
        );
        this.dialogRef.close({ updated: true, result: res });
      },
      error: err => {
        this.saving = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Save Failed',
          err?.error?.message || 'Could not save student custom fee rates.',
          'danger'
        );
      }
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
