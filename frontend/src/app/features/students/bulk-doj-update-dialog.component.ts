import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { BatchDto } from '../../core/services/batches.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';

export interface BulkDojDialogData {
  classes?: SchoolClassDto[];
  batches?: BatchDto[];
  initialClassId?: string;
  initialSectionId?: string;
  initialBatchId?: string;
}

export interface BulkDojSibling {
  studentId: string;
  studentName: string;
  className?: string | null;
  sectionName?: string | null;
  rollNumber?: string | null;
  joiningDate: string;
  admissionNumber?: string | null;
}

export interface BulkDojRosterItem {
  studentId: string;
  rollNumber: string;
  admissionNumber?: string | null;
  studentName: string;
  parentName: string;
  parentWhatsAppPhone: string;
  classId?: string | null;
  className?: string | null;
  sectionId?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  joiningDate: string;
  activeInvoicesCount: number;
  earliestInvoiceDate?: string | null;
  siblings?: BulkDojSibling[];
}

export interface AdmissionYearCountItem {
  year: number;
  count: number;
}

@Component({
  selector: 'app-bulk-doj-update-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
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
    MatSlideToggleModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="bulk-doj-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>event_note</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Class-Wise Bulk DOJ &amp; SR Year Sync</h2>
            <p class="subtitle">
              Audit &amp; update student Admission Dates (DOJ) across classes with live Day {{ cutoffDay }} billing impact &amp; auto SR Number year sync.
            </p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="dialogRef.close(hasSavedChanges)" matTooltip="Close" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Progress Loader -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="dialog-loader"></mat-progress-bar>
      }

      <div class="dialog-body">
        <!-- Reactive Filter & Bulk Apply Deck -->
        <form [formGroup]="filterForm" class="controls-card">
          <div class="filters-grid" [class.has-coaching]="authService.hasCoachingModule()">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Academic Class</mat-label>
              <mat-select formControlName="classId">
                <mat-option value="">All Classes</mat-option>
                @for (c of classes; track c.id) {
                  <mat-option [value]="c.id">{{ c.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Section</mat-label>
              <mat-select formControlName="sectionId">
                <mat-option value="">All Sections</mat-option>
                @for (sec of availableSections; track sec.id) {
                  <mat-option [value]="sec.id">{{ sec.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            @if (authService.hasCoachingModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Coaching Batch</mat-label>
                <mat-select formControlName="batchId">
                  <mat-option value="">All Batches</mat-option>
                  @for (b of filteredBatches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}{{ b.className ? ' [' + b.className + ']' : '' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
              <mat-label>Search Student, Parent, Mobile, SR No...</mat-label>
              <input matInput formControlName="searchTerm" placeholder="Name, Father, Phone, Roll, SR..." />
              @if (filterForm.value.searchTerm) {
                <button type="button" matSuffix mat-icon-button (click)="filterForm.patchValue({ searchTerm: '' })" matTooltip="Clear">
                  <mat-icon>close</mat-icon>
                </button>
              } @else {
                <mat-icon matSuffix>search</mat-icon>
              }
            </mat-form-field>
          </div>

          <!-- Bulk Apply Date + SR Auto-Sync Bar -->
          <div class="bulk-apply-strip">
            <div class="bulk-date-picker-group">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="bulk-date-input">
                <mat-label>Quick Apply Date to Checked</mat-label>
                <input matInput type="date" formControlName="bulkApplyDate" [min]="'1990-01-01'" [max]="'2050-12-31'" />
              </mat-form-field>
              <button
                type="button"
                color="primary"
                class="action-btn"
                matButton="filled"
                [disabled]="!filterForm.value.bulkApplyDate || selectedCount === 0"
                (click)="applyBulkDateToSelected()">
                <mat-icon>date_range</mat-icon>
                <span>Apply to Checked ({{ selectedCount }})</span>
              </button>
            </div>

            <div class="sync-toggles-group">
              <mat-slide-toggle formControlName="autoSyncSrYear" color="primary" matTooltip="Automatically update the year inside Admission / SR Number when DOJ year changes (e.g. RNMS2021001 ➔ RNMS2025001)">
                <span class="toggle-lbl">Auto-Sync SR Number Year ({{ instPrefix }})</span>
              </mat-slide-toggle>
              <mat-slide-toggle formControlName="showModifiedOnly" color="primary">
                <span class="toggle-lbl">Modified Only ({{ modifiedCount }})</span>
              </mat-slide-toggle>
            </div>
          </div>

          <!-- Dynamic Admission Year Filter Pills -->
          <div class="view-mode-bar">
            <div class="view-pills">
              <button
                type="button"
                class="view-pill all-pill"
                [class.active]="filterForm.value.admissionYear === null"
                (click)="setAdmissionYearFilter(null)">
                <span>All Years</span>
                <span class="vp-count">{{ totalLoadedCount }}</span>
              </button>
              @for (yc of admissionYearCounts; track yc.year) {
                <button
                  type="button"
                  class="view-pill year-pill"
                  [class.anomaly]="isUnusualYear(yc.year)"
                  [class.active]="filterForm.value.admissionYear === yc.year"
                  (click)="setAdmissionYearFilter(yc.year)">
                  @if (isUnusualYear(yc.year)) {
                    <mat-icon class="vp-warn-ic">warning_amber</mat-icon>
                  }
                  <span>{{ yc.year }} DOJ</span>
                  <span class="vp-count">{{ yc.count }}</span>
                </button>
              }
            </div>
          </div>
        </form>

        <!-- Editable Student Grid -->
        <div class="table-responsive">
          @if (!loading && visibleRowGroups.length === 0) {
            <div class="empty-state">
              <mat-icon>event_busy</mat-icon>
              <h3>No Matching Students</h3>
              <p>Try clearing your search text, switching Admission Year pills, or picking another Academic Class.</p>
            </div>
          } @else if (visibleRowGroups.length > 0) {
            <table class="doj-grid-table">
              <thead>
                <tr>
                  <th class="col-check">
                    <mat-checkbox
                      color="primary"
                      [checked]="areAllVisibleSelected"
                      [indeterminate]="isSomeVisibleSelected"
                      (change)="toggleSelectAllVisible($event.checked)"
                      matTooltip="Select / Unselect all visible rows">
                    </mat-checkbox>
                  </th>
                  <th class="col-roll">Roll / Class &amp; SR No</th>
                  <th class="col-student">Student, Parent &amp; Mobile</th>
                  <th class="col-cur-doj">Current DOJ</th>
                  <th class="col-new-doj">New Admission Date (DOJ)</th>
                  <th class="col-sr-edit">Synced SR / Adm No</th>
                  <th class="col-status">Billing Impact &amp; Status</th>
                </tr>
              </thead>
              <tbody>
                @for (row of visibleRowGroups; track row.get('studentId')?.value) {
                  <tr
                    [formGroup]="row"
                    [class.row-selected]="row.get('selected')?.value"
                    [class.row-modified]="row.get('isModified')?.value"
                    [class.row-highlighted]="isSearchMatch(row)">
                    <td class="col-check">
                      <mat-checkbox
                        color="primary"
                        formControlName="selected"
                        (change)="onRowCheckChange(row, $event.checked)">
                      </mat-checkbox>
                    </td>

                    <td class="col-roll">
                      <div class="roll-main">
                        <strong>#{{ row.get('rollNumber')?.value || 'N/A' }}</strong>
                        <span class="cls-tag">{{ row.get('className')?.value }}{{ row.get('sectionName')?.value ? '-' + row.get('sectionName')?.value : '' }}</span>
                      </div>
                      <div class="sr-orig-pill" matTooltip="Current Saved Admission / SR Number">
                        {{ row.get('originalAdmissionNumber')?.value || 'No SR No' }}
                      </div>
                    </td>

                    <td class="col-student">
                      <div class="stu-name">{{ row.get('studentName')?.value }}</div>
                      <div class="stu-meta">
                        <mat-icon class="meta-ic">person_outline</mat-icon>
                        <span>{{ row.get('parentName')?.value || 'Guardian N/A' }}</span>
                        @if (row.get('parentWhatsAppPhone')?.value) {
                          <span class="meta-phone">
                            <mat-icon class="meta-ic">call</mat-icon>
                            {{ row.get('parentWhatsAppPhone')?.value }}
                          </span>
                        }
                      </div>
                      @if ((row.get('siblings')?.value?.length || 0) > 0) {
                        <div class="row-sib-wrap">
                          @for (sb of row.get('siblings')?.value; track sb.studentId) {
                            <span
                              class="row-sib-pill"
                              [matTooltip]="'Sibling: ' + sb.studentName + ' • DOJ: ' + formatDisplayDate(sb.joiningDate) + (sb.admissionNumber ? ' • ' + sb.admissionNumber : '')">
                              <mat-icon>family_restroom</mat-icon>
                              <span>{{ sb.studentName }} ({{ sb.className || 'Stu' }}) • {{ formatDisplayDate(sb.joiningDate) }}</span>
                            </span>
                          }
                        </div>
                      }
                    </td>

                    <td class="col-cur-doj">
                      <span
                        class="cur-doj-pill"
                        [class.unusual]="isUnusualYear(extractYearFromYmd(row.get('originalJoiningDateYmd')?.value))">
                        {{ formatDisplayDate(row.get('originalJoiningDateYmd')?.value) }}
                      </span>
                    </td>

                    <td class="col-new-doj">
                      <div class="date-edit-wrap">
                        <input
                          type="date"
                          class="row-date-input"
                          formControlName="newJoiningDateYmd"
                          [min]="'1990-01-01'"
                          [max]="'2050-12-31'"
                          (change)="onRowDateChanged(row)" />
                      </div>
                      @if (getCutoffImpactLabel(row); as impact) {
                        <div class="cutoff-impact-tag" [class.rollover]="impact.isRollover">
                          {{ impact.label }}
                        </div>
                      }
                    </td>

                    <td class="col-sr-edit">
                      <div class="sr-input-wrap">
                        <input
                          type="text"
                          class="row-sr-input"
                          formControlName="newAdmissionNumber"
                          placeholder="Auto / Custom SR"
                          (input)="onRowSrManualChanged(row)" />
                      </div>
                      @if (isSrChanged(row)) {
                        <div class="sr-sync-badge">
                          <mat-icon>sync</mat-icon>
                          <span>{{ row.get('originalAdmissionNumber')?.value || 'New' }} &rarr; {{ row.get('newAdmissionNumber')?.value }}</span>
                        </div>
                      }
                    </td>

                    <td class="col-status">
                      @if (row.get('isModified')?.value) {
                        <span class="status-badge modified">MODIFIED</span>
                      } @else {
                        <span class="status-badge unchanged">UNCHANGED</span>
                      }
                      @if ((row.get('activeInvoicesCount')?.value || 0) > 0) {
                        <div
                          class="inv-warn-pill"
                          [class.conflict]="hasInvoiceDateConflict(row)"
                          [matTooltip]="hasInvoiceDateConflict(row) ? 'Warning: New DOJ is AFTER an existing invoice date!' : 'Active invoices already exist'">
                          <mat-icon>receipt</mat-icon>
                          <span>{{ row.get('activeInvoicesCount')?.value }} Inv</span>
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </div>
      </div>

      <!-- Footer Summary & Save -->
      <div class="dialog-footer">
        <div class="footer-pills">
          <span class="fpill primary">Checked to Update: <strong>{{ selectedCount }}</strong></span>
          <span class="fpill info">Modified Rows: <strong>{{ modifiedCount }}</strong></span>
          <span class="fpill warn">SR Year Synced: <strong>{{ srSyncedPreviewCount }}</strong></span>
        </div>
        <div class="footer-actions">
          <button type="button" class="app-button-cancel" matButton="filled" (click)="dialogRef.close(hasSavedChanges)" [disabled]="saving">Close</button>
          <button
            type="button"
            color="primary"
            class="action-btn"
            matButton="filled"
            [disabled]="saving || selectedCount === 0"
            (click)="saveSelected()">
            <mat-icon>{{ saving ? 'sync' : 'save' }}</mat-icon>
            <span>{{ saving ? 'Saving...' : ('Save Selected DOJs (' + selectedCount + ')') }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }

    .bulk-doj-shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      max-height: 92vh;
      overflow: hidden;
      background: #ffffff;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 18px 24px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-shrink: 0;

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
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
        mat-icon { font-size: 24px; width: 24px; height: 24px; }
      }

      .header-titles {
        min-width: 0;
        h2 {
          margin: 0;
          font-size: 1.15rem;
          font-weight: 700;
          color: #1e3a8a;
        }
        .subtitle {
          margin: 2px 0 0;
          font-size: 0.81rem;
          color: #3b82f6;
        }
      }

      .close-btn {
        color: #64748b;
        flex-shrink: 0;
        &:hover { color: #1e293b; }
      }
    }

    .dialog-loader {
      flex-shrink: 0;
    }

    .dialog-body {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 22px;
      min-height: 0;
      overflow: hidden;
    }

    .controls-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex-shrink: 0;
    }

    .filters-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1.6fr;
      gap: 10px;

      &.has-coaching {
        grid-template-columns: 1fr 1fr 1fr 1.4fr;
      }

      @media (max-width: 900px) {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }

      @media (max-width: 560px) {
        grid-template-columns: minmax(0, 1fr) !important;
      }
    }

    .bulk-apply-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
    }

    .bulk-date-picker-group {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;

      .bulk-date-input {
        width: 210px;
      }
    }

    .sync-toggles-group {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;

      .toggle-lbl {
        font-size: 0.78rem;
        font-weight: 600;
        color: #1e293b;
      }
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
    }

    .view-mode-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
    }

    .view-pills {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }

    .view-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 30px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;

      .vp-count {
        background: #f1f5f9;
        color: #1e293b;
        padding: 1px 7px;
        border-radius: 999px;
        font-size: 0.7rem;
        font-weight: 800;
      }

      .vp-warn-ic {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #d97706;
      }

      &.anomaly {
        border-color: #fcd34d;
        background: #fffbeb;
        color: #92400e;
        .vp-count { background: #fef3c7; color: #92400e; }
      }

      &.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
        .vp-count { background: #ffffff; color: #1e40af; }
        .vp-warn-ic { color: #ffffff; }
      }
    }

    .table-responsive {
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #ffffff;
    }

    .doj-grid-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.82rem;

      thead th {
        position: sticky;
        top: 0;
        z-index: 5;
        background: #1e3a8a;
        color: #ffffff;
        font-size: 0.73rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 10px 12px;
        text-align: left;
        white-space: nowrap;
      }

      tbody td {
        padding: 9px 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: top;
      }

      tbody tr {
        transition: background 0.12s ease;
        &:hover { background: #f8fafc; }
        &.row-selected { background: #eff6ff; }
        &.row-modified { background: #fefce8; }
        &.row-highlighted { box-shadow: inset 3px 0 0 #eab308; }
      }

      .col-check { width: 42px; text-align: center; }
      .col-roll { min-width: 135px; }
      .col-student { min-width: 230px; }
      .col-cur-doj { min-width: 118px; white-space: nowrap; }
      .col-new-doj { min-width: 170px; }
      .col-sr-edit { min-width: 165px; }
      .col-status { min-width: 115px; }
    }

    .roll-main {
      display: flex;
      align-items: center;
      gap: 6px;
      .cls-tag {
        font-size: 0.72rem;
        font-weight: 600;
        color: #475569;
        background: #f1f5f9;
        padding: 1px 6px;
        border-radius: 6px;
      }
    }

    .sr-orig-pill {
      margin-top: 3px;
      font-family: monospace;
      font-size: 0.74rem;
      font-weight: 600;
      color: #334155;
    }

    .stu-name {
      font-weight: 700;
      color: #0f172a;
      font-size: 0.86rem;
    }

    .stu-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 2px;
      font-size: 0.75rem;
      color: #475569;

      .meta-ic {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #64748b;
      }

      .meta-phone {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        color: #0369a1;
        font-weight: 600;
      }
    }

    .row-sib-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 4px;
    }

    .row-sib-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      background: #fdf2f8;
      border: 1px solid #fbcfe8;
      color: #9d174d;
      font-size: 0.69rem;
      font-weight: 600;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .cur-doj-pill {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 8px;
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      font-size: 0.77rem;

      &.unusual {
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #fcd34d;
      }
    }

    .row-date-input,
    .row-sr-input {
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #0f172a;
      background: #ffffff;
      outline: none;
      transition: border-color 0.15s ease;

      &:focus {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
      }
    }

    .row-sr-input {
      font-family: monospace;
      text-transform: uppercase;
    }

    .cutoff-impact-tag {
      margin-top: 4px;
      font-size: 0.69rem;
      font-weight: 700;
      color: #047857;
      &.rollover { color: #d97706; }
    }

    .sr-sync-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
      padding: 2px 7px;
      border-radius: 6px;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 0.69rem;
      font-weight: 700;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .status-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.69rem;
      font-weight: 800;

      &.modified {
        background: #fef3c7;
        color: #b45309;
        border: 1px solid #fcd34d;
      }
      &.unchanged {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
      }
    }

    .inv-warn-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      margin-top: 4px;
      padding: 2px 7px;
      border-radius: 6px;
      background: #eff6ff;
      color: #1e40af;
      font-size: 0.69rem;
      font-weight: 700;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }

      &.conflict {
        background: #fef2f2;
        color: #b91c1c;
        border: 1px solid #fecaca;
      }
    }

    .empty-state {
      padding: 48px 20px;
      text-align: center;
      color: #64748b;
      mat-icon { font-size: 42px; width: 42px; height: 42px; color: #94a3b8; }
      h3 { margin: 8px 0 4px; color: #1e293b; }
      p { margin: 0; font-size: 0.84rem; }
    }

    .dialog-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 22px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      flex-shrink: 0;
    }

    .footer-pills {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .fpill {
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.76rem;
      background: #e2e8f0;
      color: #334155;
      &.primary { background: #dbeafe; color: #1e3a8a; }
      &.info { background: #ecfdf5; color: #065f46; }
      &.warn { background: #fef3c7; color: #92400e; }
    }

    .footer-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }
  `]
})
export class BulkDojUpdateDialogComponent implements OnInit, OnDestroy {
  filterForm: FormGroup;
  gridForm: FormGroup;

  classes: SchoolClassDto[] = [];
  batches: BatchDto[] = [];
  availableSections: SchoolSectionDto[] = [];
  admissionYearCounts: AdmissionYearCountItem[] = [];

  totalLoadedCount = 0;
  instPrefix = 'SR';
  cutoffDay = 20;
  loading = false;
  saving = false;
  hasSavedChanges = false;

  private checkedStudentIds = new Set<string>();
  private subs: Subscription[] = [];
  private loadSub?: Subscription;
  private readonly istYearNow = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date()));

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    public dialogRef: MatDialogRef<BulkDojUpdateDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: BulkDojDialogData
  ) {
    this.classes = data?.classes || [];
    this.batches = data?.batches || [];
    const initialClassId = data?.initialClassId || (this.classes[0]?.id || '');

    this.filterForm = this.fb.group({
      classId: new FormControl<string>(initialClassId),
      sectionId: new FormControl<string>(data?.initialSectionId || ''),
      batchId: new FormControl<string>(data?.initialBatchId || ''),
      admissionYear: new FormControl<number | null>(null),
      searchTerm: new FormControl<string>(''),
      bulkApplyDate: new FormControl<string>(''),
      autoSyncSrYear: new FormControl<boolean>(true),
      showModifiedOnly: new FormControl<boolean>(false)
    });

    this.gridForm = this.fb.group({
      rows: this.fb.array([])
    });

    this.syncSections(initialClassId);
  }

  get filteredBatches(): BatchDto[] {
    if (!this.authService.hasCoachingModule()) return [];
    const cid = this.filterForm?.value?.classId;
    if (!cid) return this.batches;
    return (this.batches || []).filter(b => b.classId === cid || !b.classId);
  }

  get rowsArray(): FormArray {
    return this.gridForm.get('rows') as FormArray;
  }

  get rowGroups(): FormGroup[] {
    return this.rowsArray.controls as FormGroup[];
  }

  get visibleRowGroups(): FormGroup[] {
    return this.rowGroups.filter(g => this.isRowVisible(g));
  }

  get selectedCount(): number {
    return this.rowGroups.filter(g => !!g.value.selected).length;
  }

  get modifiedCount(): number {
    return this.rowGroups.filter(g => !!g.value.isModified).length;
  }

  get srSyncedPreviewCount(): number {
    return this.rowGroups.filter(g => !!g.value.selected && this.isSrChanged(g)).length;
  }

  get areAllVisibleSelected(): boolean {
    const visible = this.visibleRowGroups;
    return visible.length > 0 && visible.every(g => !!g.value.selected);
  }

  get isSomeVisibleSelected(): boolean {
    const visible = this.visibleRowGroups;
    const sel = visible.filter(g => !!g.value.selected).length;
    return sel > 0 && sel < visible.length;
  }

  ngOnInit(): void {
    this.subs.push(
      this.filterForm.get('classId')!.valueChanges.subscribe((cid: string | null) => {
        this.syncSections(cid || '');
        this.filterForm.patchValue({ sectionId: '', batchId: '', admissionYear: null }, { emitEvent: false });
        this.loadRoster();
      }),
      this.filterForm.get('sectionId')!.valueChanges.subscribe(() => {
        this.loadRoster();
      }),
      this.filterForm.get('batchId')!.valueChanges.subscribe(() => {
        this.loadRoster();
      }),
      this.filterForm.get('admissionYear')!.valueChanges.subscribe(() => {
        this.loadRoster();
      }),
      this.filterForm.get('searchTerm')!.valueChanges.pipe(
        debounceTime(180),
        distinctUntilChanged()
      ).subscribe(() => {
        this.cdr.markForCheck();
      }),
      this.filterForm.get('autoSyncSrYear')!.valueChanges.subscribe((enabled: boolean | null) => {
        for (const rg of this.rowGroups) {
          this.recomputeRowDerivedState(rg, !!enabled);
        }
        this.cdr.markForCheck();
      })
    );

    this.loadRoster();
  }

  ngOnDestroy(): void {
    this.loadSub?.unsubscribe();
    this.subs.forEach(s => s.unsubscribe());
  }

  private syncSections(classId: string): void {
    if (!classId) {
      this.availableSections = [];
      return;
    }
    const cls = this.classes.find(c => c.id === classId);
    this.availableSections = cls?.sections || [];
  }

  private toIstYmd(dateStr?: string | null): string {
    if (!dateStr) return '';
    let s = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if ((s.includes('T') || s.includes(' ')) && !/[zZ]|[+-]\d{2}(?::?\d{2})?$/.test(s)) {
      s = s.replace(' ', 'T') + 'Z';
    }
    const d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
  }

  extractYearFromYmd(ymd?: string | null): number {
    if (!ymd || ymd.length < 4) return 0;
    return Number(ymd.substring(0, 4)) || 0;
  }

  isUnusualYear(year: number): boolean {
    if (!year) return true;
    return year < this.istYearNow - 1 || year > this.istYearNow + 1;
  }

  formatDisplayDate(dateOrYmd?: string | null): string {
    if (!dateOrYmd) return 'N/A';
    const ymd = this.toIstYmd(dateOrYmd);
    if (!ymd) return 'N/A';
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
    return dt.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
  }

  loadRoster(): void {
    this.loadSub?.unsubscribe();
    this.loading = true;
    this.cdr.markForCheck();

    let params = new HttpParams();
    const v = this.filterForm.getRawValue();
    if (v.classId) params = params.set('classId', v.classId);
    if (v.sectionId) params = params.set('sectionId', v.sectionId);
    if (this.authService.hasCoachingModule() && v.batchId) params = params.set('batchId', v.batchId);
    if (v.admissionYear !== null && v.admissionYear !== undefined) params = params.set('admissionYear', String(v.admissionYear));
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.loadSub = this.http.get<any>(`${environment.apiUrl}/students/bulk-doj-roster`, { params }).subscribe({
      next: (res) => {
        this.loading = false;
        this.totalLoadedCount = res?.totalCount || 0;
        this.instPrefix = res?.instPrefix || 'SR';
        this.cutoffDay = res?.cutoffDay || 20;
        this.admissionYearCounts = res?.admissionYearCounts || [];

        const arr = this.fb.array<FormGroup>([]);
        const items: BulkDojRosterItem[] = res?.items || [];
        for (const item of items) {
          const origYmd = this.toIstYmd(item.joiningDate);
          const isChecked = this.checkedStudentIds.has(item.studentId);
          arr.push(this.fb.group({
            studentId: new FormControl<string>(item.studentId),
            selected: new FormControl<boolean>(isChecked),
            rollNumber: new FormControl<string>(item.rollNumber || ''),
            className: new FormControl<string>(item.className || ''),
            sectionName: new FormControl<string>(item.sectionName || ''),
            studentName: new FormControl<string>(item.studentName || ''),
            parentName: new FormControl<string>(item.parentName || ''),
            parentWhatsAppPhone: new FormControl<string>(item.parentWhatsAppPhone || ''),
            originalJoiningDateYmd: new FormControl<string>(origYmd),
            newJoiningDateYmd: new FormControl<string>(origYmd),
            originalAdmissionNumber: new FormControl<string>(item.admissionNumber || ''),
            newAdmissionNumber: new FormControl<string>(item.admissionNumber || ''),
            srManuallyEdited: new FormControl<boolean>(false),
            isModified: new FormControl<boolean>(false),
            activeInvoicesCount: new FormControl<number>(item.activeInvoicesCount || 0),
            earliestInvoiceYmd: new FormControl<string>(this.toIstYmd(item.earliestInvoiceDate)),
            siblings: new FormControl<BulkDojSibling[]>(item.siblings || [])
          }));
        }
        this.gridForm.setControl('rows', arr);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Load Error', err?.error?.message || 'Failed to load student DOJ roster.', 'danger');
      }
    });
  }

  setAdmissionYearFilter(year: number | null): void {
    this.filterForm.patchValue({ admissionYear: year });
  }

  isRowVisible(row: FormGroup): boolean {
    const v = row.value;
    if (this.filterForm.value.showModifiedOnly && !v.isModified) return false;
    const q = String(this.filterForm.value.searchTerm || '').trim().toLowerCase();
    if (!q) return true;
    const hay = `${v.studentName || ''} ${v.parentName || ''} ${v.parentWhatsAppPhone || ''} ${v.rollNumber || ''} ${v.originalAdmissionNumber || ''} ${v.newAdmissionNumber || ''} ${v.className || ''} ${v.sectionName || ''}`.toLowerCase();
    return hay.includes(q);
  }

  isSearchMatch(row: FormGroup): boolean {
    const q = String(this.filterForm.value.searchTerm || '').trim();
    return q.length > 0 && this.isRowVisible(row);
  }

  toggleSelectAllVisible(checked: boolean): void {
    for (const rg of this.visibleRowGroups) {
      rg.patchValue({ selected: checked }, { emitEvent: false });
      const id = rg.get('studentId')?.value;
      if (id) {
        if (checked) this.checkedStudentIds.add(id);
        else this.checkedStudentIds.delete(id);
      }
    }
    this.cdr.markForCheck();
  }

  onRowCheckChange(row: FormGroup, checked: boolean): void {
    const id = row.get('studentId')?.value;
    if (id) {
      if (checked) this.checkedStudentIds.add(id);
      else this.checkedStudentIds.delete(id);
    }
    this.cdr.markForCheck();
  }

  private computeSyncedSr(oldSr: string, oldYear: number, newYear: number): string {
    if (!newYear || oldYear === newYear) return oldSr;
    const m = oldSr.match(/^([A-Za-z]+[-/_]?)(?:19|20)\d{2}([-/_]?)(\d{1,6})$/i);
    if (m) {
      return `${m[1].toUpperCase()}${newYear}${m[2]}${m[3]}`;
    }
    if (!oldSr) {
      return `${this.instPrefix}${newYear}001`;
    }
    return `${this.instPrefix}${newYear}...`;
  }

  private recomputeRowDerivedState(row: FormGroup, autoSyncSr: boolean): void {
    const origYmd: string = row.get('originalJoiningDateYmd')?.value || '';
    const newYmd: string = row.get('newJoiningDateYmd')?.value || '';
    const origSr: string = row.get('originalAdmissionNumber')?.value || '';
    const manualSr: boolean = !!row.get('srManuallyEdited')?.value;

    const oldYear = this.extractYearFromYmd(origYmd);
    const newYear = this.extractYearFromYmd(newYmd);

    if (!manualSr) {
      const nextSr = autoSyncSr ? this.computeSyncedSr(origSr, oldYear, newYear) : origSr;
      row.get('newAdmissionNumber')?.setValue(nextSr, { emitEvent: false });
    }

    const curNewSr = String(row.get('newAdmissionNumber')?.value || '').trim();
    const modified = (origYmd !== newYmd) || (origSr.trim().toUpperCase() !== curNewSr.toUpperCase());
    row.get('isModified')?.setValue(modified, { emitEvent: false });
  }

  onRowDateChanged(row: FormGroup): void {
    const autoSync = !!this.filterForm.value.autoSyncSrYear;
    this.recomputeRowDerivedState(row, autoSync);
    if (row.get('isModified')?.value) {
      row.get('selected')?.setValue(true, { emitEvent: false });
      const id = row.get('studentId')?.value;
      if (id) this.checkedStudentIds.add(id);
    }
    this.cdr.markForCheck();
  }

  onRowSrManualChanged(row: FormGroup): void {
    row.get('srManuallyEdited')?.setValue(true, { emitEvent: false });
    const origYmd: string = row.get('originalJoiningDateYmd')?.value || '';
    const newYmd: string = row.get('newJoiningDateYmd')?.value || '';
    const origSr: string = row.get('originalAdmissionNumber')?.value || '';
    const curSr = String(row.get('newAdmissionNumber')?.value || '').trim();
    const modified = (origYmd !== newYmd) || (origSr.trim().toUpperCase() !== curSr.toUpperCase());
    row.get('isModified')?.setValue(modified, { emitEvent: false });
    if (modified) {
      row.get('selected')?.setValue(true, { emitEvent: false });
      const id = row.get('studentId')?.value;
      if (id) this.checkedStudentIds.add(id);
    }
    this.cdr.markForCheck();
  }

  applyBulkDateToSelected(): void {
    const ymd = String(this.filterForm.value.bulkApplyDate || '').trim();
    if (!ymd) return;
    const autoSync = !!this.filterForm.value.autoSyncSrYear;
    let count = 0;

    for (const rg of this.rowGroups) {
      if (rg.value.selected) {
        rg.get('newJoiningDateYmd')?.setValue(ymd, { emitEvent: false });
        rg.get('srManuallyEdited')?.setValue(false, { emitEvent: false });
        this.recomputeRowDerivedState(rg, autoSync);
        count++;
      }
    }
    this.cdr.markForCheck();
    if (count > 0) {
      this.confirmDialog.alert(
        'Date Applied to Checked Rows',
        `Applied ${this.formatDisplayDate(ymd)} to ${count} selected student(s). Review the preview and click "Save Selected DOJs" to commit.`,
        'info'
      );
    }
  }

  isSrChanged(row: FormGroup): boolean {
    const a = String(row.get('originalAdmissionNumber')?.value || '').trim().toUpperCase();
    const b = String(row.get('newAdmissionNumber')?.value || '').trim().toUpperCase();
    return !!b && a !== b;
  }

  getCutoffImpactLabel(row: FormGroup): { label: string; isRollover: boolean } | null {
    const ymd = String(row.get('newJoiningDateYmd')?.value || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const curLabel = dt.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
    if (d > this.cutoffDay) {
      const next = new Date(y, m, 1);
      const nextLbl = next.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
      return { label: `> Day ${this.cutoffDay} Cutoff ➔ Bills from ${nextLbl}`, isRollover: true };
    }
    return { label: `<= Day ${this.cutoffDay} ➔ Same Month (${curLabel})`, isRollover: false };
  }

  hasInvoiceDateConflict(row: FormGroup): boolean {
    const count = Number(row.get('activeInvoicesCount')?.value || 0);
    if (count <= 0) return false;
    const newYmd = String(row.get('newJoiningDateYmd')?.value || '');
    const invYmd = String(row.get('earliestInvoiceYmd')?.value || '');
    if (!newYmd || !invYmd) return false;
    return newYmd > invYmd;
  }

  saveSelected(): void {
    if (this.saving) return;
    const selectedRows = this.rowGroups.filter(rg => !!rg.value.selected);
    if (selectedRows.length === 0) return;

    const autoSyncSrYear = !!this.filterForm.value.autoSyncSrYear;
    const conflictCount = selectedRows.filter(r => this.hasInvoiceDateConflict(r)).length;
    const payloadItems = selectedRows.map(rg => {
      const manualSr = !!rg.get('srManuallyEdited')?.value;
      const newSrVal = String(rg.get('newAdmissionNumber')?.value || '').trim();
      return {
        studentId: rg.get('studentId')?.value,
        newJoiningDate: rg.get('newJoiningDateYmd')?.value,
        newAdmissionNumber: (manualSr && newSrVal && !newSrVal.endsWith('...')) ? newSrVal : null
      };
    });

    const warnLine = conflictCount > 0
      ? `\n\n⚠️ Note: ${conflictCount} student(s) have active invoices older than the new DOJ.`
      : '';

    this.confirmDialog.confirm(
      `Confirm Bulk DOJ Update (${payloadItems.length} Students)`,
      `Save updated Admission Dates (DOJ)${autoSyncSrYear ? ' and auto-sync SR/Admission Number years' : ''} for ${payloadItems.length} checked student(s)?${warnLine}`,
      `Yes, Save (${payloadItems.length})`,
      'Cancel',
      'info'
    ).subscribe(confirmed => {
      if (!confirmed) return;

      this.saving = true;
      this.cdr.markForCheck();

      this.http.post<any>(`${environment.apiUrl}/students/bulk-update-doj`, {
        items: payloadItems,
        autoSyncSrYear
      }).subscribe({
        next: (res) => {
          this.saving = false;
          this.hasSavedChanges = true;
          this.checkedStudentIds.clear();
          this.loadRoster();
          this.confirmDialog.alert(
            'DOJ & SR Year Updated',
            res?.message || `Updated DOJ for ${payloadItems.length} student(s).`,
            'success'
          );
        },
        error: (err) => {
          this.saving = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Update Failed', err?.error?.message || 'Failed to update student DOJs.', 'danger');
        }
      });
    });
  }
}
