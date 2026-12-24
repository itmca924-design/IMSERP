import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Inject,
  OnDestroy,
  OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import { SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { BatchDto } from '../../core/services/batches.service';
import { TransportService, TransportRouteDto } from '../../core/services/transport.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { environment } from '../../../environments/environment';

export interface DirectoryReportDialogData {
  classes?: SchoolClassDto[];
  batches?: BatchDto[];
  initialClassId?: string;
  initialSectionId?: string;
  initialStream?: string;
  initialStatus?: string;
  initialSearch?: string;
}

export interface ClassWiseReportStudentItem {
  id: string;
  studentName: string;
  parentName: string;
  parentWhatsAppPhone: string;
  gender: string;
  admissionNumber?: string | null;
  rollNumber: string;
  classId?: string | null;
  className: string;
  classDisplayOrder: number;
  sectionName: string;
  batchName: string;
  branchName?: string | null;
  isSchoolStudent: boolean;
  isCoachingStudent: boolean;
  isHostelStudent: boolean;
  isActive: boolean;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedFromDate?: string | null;
  suspendedUntilDate?: string | null;
  isTransportAllowed: boolean;
  routeCode?: string | null;
  routeName?: string | null;
  stopName?: string | null;
  vehicleNumber?: string | null;
  pickupDropType?: string | null;
  monthlyTransportFare?: number | null;
}

export interface ClassWiseReportGroup {
  className: string;
  displayOrder: number;
  students: ClassWiseReportStudentItem[];
  transportAllowedCount: number;
  nonTransportCount: number;
}

@Component({
  selector: 'app-student-directory-report-dialog',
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
    <div class="report-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>print</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Class-Wise Student &amp; Transport A4 Print Report</h2>
            <p class="subtitle">Filter students by class, section, division, or transport allowance and print compact zero-waste A4 sheets.</p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="dialogRef.close()" matTooltip="Close" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Loader Rule -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="dialog-loader"></mat-progress-bar>
      }

      <div class="dialog-body">
        <!-- Reactive Filter Deck -->
        <form [formGroup]="filterForm" class="filters-deck">
          <div class="filters-grid">
            @if (authService.hasSchoolModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Academic Classes (Multi-Select)</mat-label>
                <mat-select formControlName="classIds" multiple placeholder="All Classes">
                  <mat-select-trigger>{{ selectedClassesTriggerLabel }}</mat-select-trigger>
                  <div class="multi-select-actions" (click)="$event.stopPropagation()">
                    <button type="button" class="ms-btn" (click)="selectAllClasses()">Select All ({{ classes.length }})</button>
                    <button type="button" class="ms-btn clear" (click)="clearAllClasses()">Clear (All)</button>
                  </div>
                  @for (c of classes; track c.id) {
                    <mat-option [value]="c.id">{{ c.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Section</mat-label>
                <mat-select formControlName="sectionId">
                  <mat-option value="">All Sections</mat-option>
                  @for (s of availableSections; track s.id) {
                    <mat-option [value]="s.id">{{ formatSectionLabel(s.name) }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Transport Status</mat-label>
              <mat-select formControlName="transportFilter">
                <mat-option value="all">All (Allowed + Self)</mat-option>
                <mat-option value="allowed">Transport Allowed Only</mat-option>
                <mat-option value="notAllowed">Self / No Transport Only</mat-option>
              </mat-select>
            </mat-form-field>

            @if (authService.hasTransportModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Bus / Van Route</mat-label>
                <mat-select formControlName="routeId">
                  <mat-option value="">All Routes</mat-option>
                  @for (r of routes; track r.id) {
                    <mat-option [value]="r.id">{{ r.routeCode }} — {{ r.routeName }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Division / Group</mat-label>
              <mat-select formControlName="stream">
                <mat-option value="all">All Divisions</mat-option>
                @if (authService.hasSchoolModule()) {
                  <mat-option value="school">School Students</mat-option>
                }
                @if (authService.hasCoachingModule()) {
                  <mat-option value="coaching">Coaching Students</mat-option>
                }
                @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
                  <mat-option value="dual">Dual (School + Coaching)</mat-option>
                }
                @if (authService.hasHostelModule()) {
                  <mat-option value="hostel">Hostel Residents</mat-option>
                }
                <mat-option value="siblings">Siblings Only</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Enrollment Status</mat-label>
              <mat-select formControlName="status">
                <mat-option value="active">Active Enrolled</mat-option>
                <mat-option value="suspended">Suspended Only</mat-option>
                <mat-option value="left">Left / Inactive</mat-option>
                <mat-option value="all">All Records</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="search-col" subscriptSizing="dynamic">
              <mat-label>Search Name, Roll, Adm No, Stop...</mat-label>
              <input matInput formControlName="searchTerm" placeholder="Type to filter..." />
              @if (filterForm.get('searchTerm')?.value) {
                <button type="button" matSuffix mat-icon-button (click)="filterForm.patchValue({ searchTerm: '' })">
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>
          </div>

          <!-- A4 Print Configuration Row -->
          <div class="print-options-bar">
            <mat-form-field appearance="outline" class="orient-field" subscriptSizing="dynamic">
              <mat-label>Sort Order</mat-label>
              <mat-select formControlName="sortBy">
                <mat-option value="name">Alphabetical (A → Z)</mat-option>
                <mat-option value="roll">Roll Number (1 → N)</mat-option>
                <mat-option value="stop">Bus Stop Wise (A → Z)</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="orient-field" subscriptSizing="dynamic">
              <mat-label>A4 Paper Orientation</mat-label>
              <mat-select formControlName="orientation">
                <mat-option value="portrait">A4 Portrait (Compact)</mat-option>
                <mat-option value="landscape">A4 Landscape (Wide)</mat-option>
              </mat-select>
            </mat-form-field>

            <div class="toggle-group">
              <mat-slide-toggle formControlName="pageBreakPerClass" color="primary">
                Separate Page per Class
              </mat-slide-toggle>
              <mat-checkbox formControlName="uppercaseNames" color="primary">
                CAPS Names
              </mat-checkbox>
              <mat-checkbox formControlName="includeParentMobile" color="primary">
                Guardian &amp; Mobile
              </mat-checkbox>
              <mat-checkbox formControlName="includeAdmNo" color="primary">
                Adm / SR No.
              </mat-checkbox>
              <mat-checkbox formControlName="includeSignatory" color="primary">
                End Seal &amp; Signatory
              </mat-checkbox>
            </div>

            <button type="button" color="primary" class="action-btn reset-btn" (click)="resetFilters()" matButton="filled">
              <mat-icon>restart_alt</mat-icon>
              <span>Reset</span>
            </button>
          </div>
        </form>

        <!-- Summary Strip -->
        <div class="summary-strip">
          <div class="sum-pill total">
            <mat-icon>groups</mat-icon>
            <span>Students: <strong>{{ totalStudents }}</strong></span>
          </div>
          <div class="sum-pill classes">
            <mat-icon>class</mat-icon>
            <span>Classes: <strong>{{ groupedClasses.length }}</strong></span>
          </div>
          <div class="sum-pill transport-yes">
            <mat-icon>directions_bus</mat-icon>
            <span>Transport Allowed: <strong>{{ transportAllowedCount }}</strong></span>
          </div>
          <div class="sum-pill transport-no">
            <mat-icon>directions_walk</mat-icon>
            <span>Self / No Transport: <strong>{{ nonTransportCount }}</strong></span>
          </div>
          <div class="sum-pill sheets">
            <mat-icon>description</mat-icon>
            <span>Est. A4 Sheets: <strong>~{{ estimatedSheets }}</strong></span>
          </div>
        </div>

        <!-- Live Grouped Class-Wise Preview -->
        <div class="preview-scroll">
          @if (!loading && groupedClasses.length === 0) {
            <div class="empty-preview">
              <mat-icon>search_off</mat-icon>
              <strong>No Matching Students Found</strong>
              <p>Try clearing filters or changing Transport / Class selection above.</p>
            </div>
          }

          @for (grp of groupedClasses; track grp.className) {
            <div class="class-preview-card">
              <div class="class-preview-head">
                <div class="cp-title">
                  <mat-icon>school</mat-icon>
                  <strong>{{ grp.className }}</strong>
                </div>
                <div class="cp-badges">
                  <span class="cp-chip total">Total: {{ grp.students.length }}</span>
                  <span class="cp-chip bus">Transport Allowed: {{ grp.transportAllowedCount }}</span>
                  <span class="cp-chip self">Self: {{ grp.nonTransportCount }}</span>
                </div>
              </div>

              <div class="table-responsive">
                <table class="preview-table">
                  <thead>
                    <tr>
                      <th style="width:38px;">#</th>
                      <th style="width:68px;">Roll</th>
                      <th>Student Name</th>
                      <th style="width:64px;">Sec</th>
                      @if (filterForm.value.includeAdmNo) {
                        <th style="width:120px;">Adm / SR No.</th>
                      }
                      @if (filterForm.value.includeParentMobile) {
                        <th>Guardian &amp; Mobile</th>
                      }
                      <th>Transport Status &amp; Route / Stop</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (st of grp.students; track st.id; let idx = $index) {
                      <tr>
                        <td>{{ idx + 1 }}</td>
                        <td><strong>{{ st.rollNumber || '—' }}</strong></td>
                        <td>
                          <span class="st-name" [style.text-transform]="filterForm.value.uppercaseNames ? 'uppercase' : 'none'">{{ st.studentName }}</span>
                          @if (!st.isActive) {
                            <span class="inactive-tag">Left</span>
                          }
                          @if (st.isActive && st.isSuspended) {
                            <span class="suspended-tag">SUSPENDED{{ st.suspensionReason ? ' · ' + st.suspensionReason : '' }}</span>
                          }
                        </td>
                        <td>{{ st.sectionName || '—' }}</td>
                        @if (filterForm.value.includeAdmNo) {
                          <td>{{ st.admissionNumber || '—' }}</td>
                        }
                        @if (filterForm.value.includeParentMobile) {
                          <td>
                            <span [style.text-transform]="filterForm.value.uppercaseNames ? 'uppercase' : 'none'">{{ st.parentName || '—' }}</span>
                            @if (st.parentWhatsAppPhone) {
                              <small class="mob-sub"> · {{ st.parentWhatsAppPhone }}</small>
                            }
                          </td>
                        }
                        <td>
                          @if (st.isTransportAllowed) {
                            <span class="trans-allowed-pill">
                              ALLOWED
                              @if (st.routeCode || st.routeName) {
                                · {{ st.routeCode ? st.routeCode + (st.routeName ? ' (' + st.routeName + ')' : '') : st.routeName }}
                              }
                              @if (st.stopName) {
                                · {{ st.stopName }}
                              }
                              @if (st.monthlyTransportFare && st.monthlyTransportFare > 0) {
                                · ₹{{ st.monthlyTransportFare | number:'1.0-0' }}/mo
                              }
                            </span>
                          } @else {
                            <span class="trans-self-pill">Not Opted (Self)</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Footer Print Action Bar -->
      <div class="dialog-footer">
        <div class="footer-hint">
          <mat-icon>eco</mat-icon>
          <span>
            {{ filterForm.value.pageBreakPerClass ? 'Each class starts on a new A4 page' : 'Paper-saver mode: classes flow continuously on A4 without empty gaps' }}
          </span>
        </div>
        <div class="footer-btns">
          <button type="button" class="action-btn cancel-btn" (click)="dialogRef.close()" matButton="filled">
            Close
          </button>
          <button
            type="button"
            color="primary"
            class="action-btn print-btn"
            [disabled]="loading || totalStudents === 0"
            (click)="printA4Report()"
            matButton="filled">
            <mat-icon>print</mat-icon>
            <span>Print Complete A4 Report ({{ totalStudents }})</span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .report-dialog-shell {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      height: 88vh;
      max-height: 92vh;
    }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .header-icon-box {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .header-titles {
      min-width: 0;
      h2 {
        margin: 0;
        color: #1e3a8a;
        font-size: 1.06rem;
        font-weight: 700;
      }
      .subtitle {
        margin: 2px 0 0;
        color: #3b82f6;
        font-size: 0.78rem;
      }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }

    .dialog-loader {
      height: 3px;
      flex-shrink: 0;
    }

    .dialog-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 14px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .filters-deck {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    ::ng-deep .multi-select-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-bottom: 1px solid #e2e8f0;
      background: #f8fafc;
      position: sticky;
      top: 0;
      z-index: 2;

      .ms-btn {
        border: 1px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        font-size: 0.74rem;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
        &:hover { background: #dbeafe; }
        &.clear {
          border-color: #cbd5e1;
          background: #ffffff;
          color: #475569;
          &:hover { background: #f1f5f9; }
        }
      }
    }

    .filters-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      mat-form-field { width: 100%; min-width: 0; }
      .search-col { grid-column: span 2; }
    }

    .print-options-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;

      .orient-field { width: 205px; min-width: 180px; }
      .toggle-group {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 14px;
        flex: 1;
      }
    }

    .action-btn {
      font-weight: 600;
      border-radius: 999px !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .reset-btn {
      background: #eff6ff !important;
      color: #1d4ed8 !important;
      border: 1px solid #bfdbfe !important;
    }

    .cancel-btn {
      background: #e2e8f0 !important;
      color: #334155 !important;
    }

    .summary-strip {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .sum-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #334155;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }

      &.total mat-icon { color: #2563eb; }
      &.classes mat-icon { color: #7c3aed; }
      &.transport-yes {
        background: #ecfdf5;
        border-color: #a7f3d0;
        color: #065f46;
        mat-icon { color: #059669; }
      }
      &.transport-no {
        background: #fff7ed;
        border-color: #fed7aa;
        color: #9a3412;
        mat-icon { color: #ea580c; }
      }
      &.sheets {
        background: #eff6ff;
        border-color: #bfdbfe;
        color: #1e40af;
        mat-icon { color: #2563eb; }
      }
    }

    .preview-scroll {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .empty-preview {
      border: 1px dashed #cbd5e1;
      border-radius: 12px;
      padding: 36px 16px;
      text-align: center;
      color: #64748b;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      mat-icon { font-size: 42px; width: 42px; height: 42px; color: #94a3b8; }
      strong { color: #1e293b; font-size: 0.98rem; }
      p { margin: 0; font-size: 0.82rem; }
    }

    .class-preview-card {
      border: 1px solid #dbeafe;
      border-radius: 12px;
      overflow: hidden;
      background: #ffffff;
    }

    .class-preview-head {
      background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%);
      border-bottom: 1px solid #dbeafe;
      padding: 9px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;

      .cp-title {
        display: flex;
        align-items: center;
        gap: 8px;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
        strong { font-size: 0.95rem; color: #1e3a8a; }
      }

      .cp-badges {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }

      .cp-chip {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 9px;
        border-radius: 999px;
        &.total { background: #dbeafe; color: #1e40af; }
        &.bus { background: #dcfce7; color: #15803d; }
        &.self { background: #f1f5f9; color: #475569; }
      }
    }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .preview-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.8rem;
      min-width: 680px;

      th {
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        text-align: left;
        padding: 7px 10px;
        border-bottom: 1px solid #e2e8f0;
        font-size: 0.74rem;
        text-transform: uppercase;
        white-space: nowrap;
      }

      td {
        padding: 7px 10px;
        border-bottom: 1px solid #f1f5f9;
        color: #0f172a;
        vertical-align: middle;
      }

      tr:nth-child(even) td { background: #fcfdff; }
    }

    .st-name { font-weight: 600; }
    .inactive-tag {
      margin-left: 6px;
      font-size: 0.68rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: #fee2e2;
      color: #b91c1c;
    }
    .suspended-tag {
      margin-left: 6px;
      font-size: 0.68rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #f59e0b;
    }
    .mob-sub { color: #64748b; font-weight: 500; }

    .trans-allowed-pill {
      display: inline-block;
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 0.74rem;
      font-weight: 700;
    }

    .trans-self-pill {
      display: inline-block;
      color: #64748b;
      font-size: 0.75rem;
      font-weight: 500;
    }

    .dialog-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 12px 20px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      flex-shrink: 0;
    }

    .footer-hint {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.76rem;
      color: #047857;
      font-weight: 600;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    .footer-btns {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    @media (max-width: 960px) {
      .filters-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 600px) {
      .filters-grid {
        grid-template-columns: minmax(0, 1fr);
        .search-col { grid-column: span 1; }
      }
      .print-options-bar {
        flex-direction: column;
        align-items: stretch;
        .orient-field { width: 100%; }
      }
      .dialog-footer {
        flex-direction: column;
        align-items: stretch;
      }
      .footer-btns {
        width: 100%;
        .action-btn { flex: 1; justify-content: center; }
      }
    }
  `]
})
export class StudentDirectoryReportDialogComponent implements OnInit, OnDestroy {
  private subs = new Subscription();

  classes: SchoolClassDto[] = [];
  availableSections: SchoolSectionDto[] = [];
  routes: TransportRouteDto[] = [];

  allItems: ClassWiseReportStudentItem[] = [];
  groupedClasses: ClassWiseReportGroup[] = [];

  totalStudents = 0;
  transportAllowedCount = 0;
  nonTransportCount = 0;
  loading = false;

  filterForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    public authService: AuthService,
    private transportService: TransportService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<StudentDirectoryReportDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: DirectoryReportDialogData
  ) {
    this.classes = data?.classes || [];

    this.filterForm = this.fb.group({
      classIds: new FormControl<string[]>(data?.initialClassId ? [data.initialClassId] : []),
      sectionId: new FormControl<string>(data?.initialSectionId || ''),
      transportFilter: new FormControl<string>('all'),
      routeId: new FormControl<string>(''),
      stream: new FormControl<string>(data?.initialStream || 'all'),
      status: new FormControl<string>(data?.initialStatus || 'active'),
      searchTerm: new FormControl<string>(data?.initialSearch || ''),
      sortBy: new FormControl<'name' | 'roll' | 'stop'>('name'),
      orientation: new FormControl<'portrait' | 'landscape'>('portrait'),
      pageBreakPerClass: new FormControl<boolean>(false),
      uppercaseNames: new FormControl<boolean>(true),
      includeParentMobile: new FormControl<boolean>(true),
      includeAdmNo: new FormControl<boolean>(true),
      includeSignatory: new FormControl<boolean>(false)
    });

    this.syncAvailableSections(data?.initialClassId ? [data.initialClassId] : []);
  }

  ngOnInit(): void {
    if (this.authService.hasTransportModule()) {
      this.transportService.getRoutes().subscribe({
        next: (routes) => {
          this.routes = (routes || []).filter(r => r.isActive);
          this.cdr.markForCheck();
        },
        error: () => {}
      });
    }

    const classSub = this.filterForm.get('classIds')!.valueChanges.subscribe((cids: string[] | null) => {
      const selected = cids || [];
      this.syncAvailableSections(selected);
      if (selected.length !== 1) {
        this.filterForm.patchValue({ sectionId: '' }, { emitEvent: false });
      }
      this.loadReportData();
    });

    const immediateControls = ['sectionId', 'transportFilter', 'routeId', 'stream', 'status'];
    for (const ctrlName of immediateControls) {
      this.subs.add(
        this.filterForm.get(ctrlName)!.valueChanges.subscribe(() => this.loadReportData())
      );
    }

    const searchSub = this.filterForm.get('searchTerm')!.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadReportData());

    const sortSub = this.filterForm.get('sortBy')!.valueChanges.subscribe(() => {
      this.buildClassGroups();
      this.cdr.markForCheck();
    });

    const layoutControls = ['orientation', 'pageBreakPerClass', 'uppercaseNames', 'includeParentMobile', 'includeAdmNo', 'includeSignatory'];
    for (const ctrlName of layoutControls) {
      this.subs.add(
        this.filterForm.get(ctrlName)!.valueChanges.subscribe(() => this.cdr.markForCheck())
      );
    }

    this.subs.add(sortSub);
    this.subs.add(classSub);
    this.subs.add(searchSub);
    this.loadReportData();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  get estimatedSheets(): number {
    if (this.totalStudents === 0) return 0;
    const isLandscape = this.filterForm.value.orientation === 'landscape';
    const rowsPerPage = isLandscape ? 32 : 48;
    if (this.filterForm.value.pageBreakPerClass) {
      return this.groupedClasses.reduce((sum, g) => sum + Math.max(1, Math.ceil((g.students.length + 2) / rowsPerPage)), 0);
    }
    const effectiveRows = this.totalStudents + this.groupedClasses.length * 1.4;
    return Math.max(1, Math.ceil(effectiveRows / rowsPerPage));
  }

  get selectedClassesTriggerLabel(): string {
    const ids: string[] = this.filterForm.value.classIds || [];
    if (ids.length === 0 || ids.length === this.classes.length) {
      return ids.length === this.classes.length && this.classes.length > 0 ? `All Classes (${this.classes.length})` : 'All Classes';
    }
    const names = ids
      .map(id => this.classes.find(c => (c.id || '').toLowerCase() === (id || '').toLowerCase())?.name)
      .filter((n): n is string => !!n);
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} (+${names.length - 2})`;
  }

  selectAllClasses(): void {
    this.filterForm.patchValue({ classIds: this.classes.map(c => c.id) });
  }

  clearAllClasses(): void {
    this.filterForm.patchValue({ classIds: [] });
  }

  private syncAvailableSections(classIds: string[]): void {
    if (!classIds || classIds.length !== 1) {
      this.availableSections = [];
      return;
    }
    const cls = this.classes.find(c => (c.id || '').toLowerCase() === (classIds[0] || '').toLowerCase());
    this.availableSections = cls?.sections || [];
  }

  formatSectionLabel(name: string): string {
    const clean = (name || '').trim();
    if (!clean) return '—';
    return /^section\s+/i.test(clean) ? clean : `Section ${clean}`;
  }

  loadReportData(): void {
    const v = this.filterForm.getRawValue();
    let params = new HttpParams();

    const selectedClassIds: string[] = v.classIds || [];
    for (const cid of selectedClassIds) {
      if (cid) params = params.append('classIds', cid);
    }
    if (v.sectionId && selectedClassIds.length === 1) params = params.set('sectionId', v.sectionId);
    if (v.stream && v.stream !== 'all') params = params.set('stream', v.stream);
    if (v.transportFilter && v.transportFilter !== 'all') params = params.set('transportFilter', v.transportFilter);
    if (v.routeId) params = params.set('routeId', v.routeId);
    if (v.status) params = params.set('status', v.status);
    if (v.searchTerm && String(v.searchTerm).trim()) {
      params = params.set('searchTerm', String(v.searchTerm).trim());
    }

    this.loading = true;
    this.cdr.markForCheck();

    this.http.get<any>(`${environment.apiUrl}/students/class-wise-report`, { params }).subscribe({
      next: (res) => {
        this.loading = false;
        this.allItems = res?.items || [];
        this.totalStudents = res?.totalStudents ?? this.allItems.length;
        this.transportAllowedCount = res?.transportAllowedCount ?? this.allItems.filter(x => x.isTransportAllowed).length;
        this.nonTransportCount = res?.nonTransportCount ?? (this.totalStudents - this.transportAllowedCount);
        this.buildClassGroups();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.allItems = [];
        this.groupedClasses = [];
        this.totalStudents = 0;
        this.transportAllowedCount = 0;
        this.nonTransportCount = 0;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Report Load Failed', err?.error?.message || 'Unable to load student report data.', 'danger');
      }
    });
  }

  private parseRollNum(roll?: string | null): number {
    if (!roll) return Number.MAX_SAFE_INTEGER;
    const digits = String(roll).replace(/\D/g, '');
    return digits ? parseInt(digits, 10) : Number.MAX_SAFE_INTEGER;
  }

  private buildClassGroups(): void {
    const map = new Map<string, ClassWiseReportGroup>();
    for (const item of this.allItems) {
      const clsName = item.className || 'Unassigned Class';
      let grp = map.get(clsName);
      if (!grp) {
        grp = {
          className: clsName,
          displayOrder: item.classDisplayOrder ?? 9999,
          students: [],
          transportAllowedCount: 0,
          nonTransportCount: 0
        };
        map.set(clsName, grp);
      }
      grp.students.push(item);
      if (item.isTransportAllowed) {
        grp.transportAllowedCount++;
      } else {
        grp.nonTransportCount++;
      }
    }

    const sortMode = this.filterForm.value.sortBy || 'name';
    const groups = Array.from(map.values());
    for (const grp of groups) {
      grp.students.sort((a, b) => {
        if (sortMode === 'stop') {
          if (a.isTransportAllowed !== b.isTransportAllowed) {
            return a.isTransportAllowed ? -1 : 1;
          }
          const stopCmp = (a.stopName || '').trim().localeCompare((b.stopName || '').trim(), 'en', { sensitivity: 'base' });
          if (stopCmp !== 0) return stopCmp;
          return (a.studentName || '').trim().localeCompare((b.studentName || '').trim(), 'en', { sensitivity: 'base' });
        }

        if (sortMode === 'roll') {
          const secCmp = (a.sectionName || '').localeCompare((b.sectionName || ''), 'en', { sensitivity: 'base' });
          if (secCmp !== 0) return secCmp;
          const ra = this.parseRollNum(a.rollNumber);
          const rb = this.parseRollNum(b.rollNumber);
          if (ra !== rb) return ra - rb;
          return (a.studentName || '').trim().localeCompare((b.studentName || '').trim(), 'en', { sensitivity: 'base' });
        }

        // Default: Alphabetical A -> Z by Student Name
        const nameCmp = (a.studentName || '').trim().localeCompare((b.studentName || '').trim(), 'en', { sensitivity: 'base' });
        if (nameCmp !== 0) return nameCmp;
        return this.parseRollNum(a.rollNumber) - this.parseRollNum(b.rollNumber);
      });
    }

    this.groupedClasses = groups;
  }

  resetFilters(): void {
    this.availableSections = [];
    this.filterForm.patchValue({
      classIds: [],
      sectionId: '',
      transportFilter: 'all',
      routeId: '',
      stream: 'all',
      status: 'active',
      searchTerm: ''
    });
  }

  private esc(val: any): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private resolveBranchAddress(): string {
    const user = this.authService.currentUser();
    const activeBranchId = this.authService.selectedBranchId() || user?.branchId;
    const branches = user?.branches || [];
    const matched = activeBranchId
      ? branches.find(b => b.id?.toLowerCase() === activeBranchId.toLowerCase())
      : branches[0];
    return (matched?.address || (user as any)?.instituteAddress || '').trim();
  }

  private getInitials(name: string): string {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'ERP';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  private formatCompactSection(name: string): string {
    const clean = (name || '').trim();
    if (!clean) return '—';
    return clean.replace(/^section\s+/i, '');
  }

  private getColCount(showAdmNo: boolean, showGuardian: boolean): number {
    return 5 + (showAdmNo ? 1 : 0) + (showGuardian ? 2 : 0);
  }

  private renderStudentRowsHtml(students: ClassWiseReportStudentItem[], showAdmNo: boolean, showGuardian: boolean, capsNames: boolean): string {
    return students.map((st, idx) => {
      const fmtName = (txt?: string | null) => {
        const clean = String(txt ?? '').trim();
        if (!clean) return '—';
        return capsNames ? clean.toUpperCase() : clean;
      };
      const admCol = showAdmNo ? `<td class="mono">${this.esc(st.admissionNumber || '—')}</td>` : '';
      const guardianCol = showGuardian
        ? `<td class="guard-cell">${this.esc(fmtName(st.parentName))}</td><td class="mono mob-cell">${this.esc(st.parentWhatsAppPhone || '—')}</td>`
        : '';

      let transportCell = `<span class="t-self">Self</span>`;
      if (st.isTransportAllowed) {
        const details: string[] = [];
        if (st.routeCode || st.routeName) {
          details.push(st.routeCode ? `${st.routeCode}${st.routeName ? ' - ' + st.routeName : ''}` : (st.routeName || ''));
        }
        if (st.stopName) details.push(st.stopName);
        if (st.pickupDropType && st.pickupDropType !== 'Both') details.push(st.pickupDropType);
        if (st.monthlyTransportFare && st.monthlyTransportFare > 0) details.push(`₹${Math.round(st.monthlyTransportFare)}`);
        transportCell = `<span class="t-allowed">YES</span>${details.length > 0 ? ` <span class="t-meta">${this.esc(details.join(' · '))}</span>` : ''}`;
      }

      const inactiveTag = !st.isActive
        ? ` <span class="left-tag">(Left)</span>`
        : (st.isSuspended ? ` <span class="susp-tag">[SUSPENDED${st.suspensionReason ? ': ' + this.esc(st.suspensionReason) : ''}]</span>` : '');

      return `
        <tr class="student-row">
          <td class="num">${idx + 1}</td>
          <td class="num"><strong>${this.esc(st.rollNumber || '—')}</strong></td>
          <td class="name-cell"><strong>${this.esc(fmtName(st.studentName))}</strong>${inactiveTag}</td>
          <td class="sec">${this.esc(this.formatCompactSection(st.sectionName))}</td>
          ${admCol}
          ${guardianCol}
          <td class="trans-cell">${transportCell}</td>
        </tr>
      `;
    }).join('');
  }

  private buildTableHeadHtml(showAdmNo: boolean, showGuardian: boolean): string {
    const admW = showAdmNo ? (showGuardian ? '12.5%' : '17%') : '0%';
    const guardW = showGuardian ? '18%' : '0%';
    const mobW = showGuardian ? '11.5%' : '0%';
    const nameW = showAdmNo && showGuardian ? '19.5%' : (showAdmNo ? '28%' : (showGuardian ? '24%' : '36%'));
    const transW = showAdmNo && showGuardian ? '26%' : (showAdmNo ? '42%' : (showGuardian ? '34%' : '50%'));

    return `
      <thead>
        <tr>
          <th style="width:3.8%">#</th>
          <th style="width:4.7%">Roll</th>
          <th style="width:${nameW}">Student Name</th>
          <th style="width:4%">Sec</th>
          ${showAdmNo ? `<th style="width:${admW}">Adm / SR No.</th>` : ''}
          ${showGuardian ? `<th style="width:${guardW}">Father / Guardian</th><th style="width:${mobW}">Mobile</th>` : ''}
          <th style="width:${transW}">Transport / Route &amp; Stop</th>
        </tr>
      </thead>
    `;
  }

  printA4Report(): void {
    if (this.totalStudents === 0) return;

    const v = this.filterForm.getRawValue();
    const isLandscape = v.orientation === 'landscape';
    const pageBreakPerClass = !!v.pageBreakPerClass;
    const showGuardian = !!v.includeParentMobile;
    const showAdmNo = !!v.includeAdmNo;
    const showSignatory = !!v.includeSignatory;
    const capsNames = !!v.uppercaseNames;

    const user = this.authService.currentUser();
    const instituteName = this.authService.getInstituteName() || user?.instituteName || '';
    const branchName = this.authService.getCurrentBranchName();
    const branchAddress = this.resolveBranchAddress();
    const logoUrl = this.authService.getInstituteLogoUrl();
    const sealUrl = showSignatory ? this.authService.getOfficialSealUrl() : '';
    const sigUrl = showSignatory ? this.authService.getDigitalSignatureUrl() : '';
    const signatoryName = user?.fullName || '';
    const printedAtIst = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    // Dynamic filter summary text
    const activeFilterTags: string[] = [];
    const selectedClassIds: string[] = v.classIds || [];
    if (selectedClassIds.length > 0 && selectedClassIds.length < this.classes.length) {
      const names = selectedClassIds
        .map(id => this.classes.find(c => (c.id || '').toLowerCase() === (id || '').toLowerCase())?.name)
        .filter((n): n is string => !!n);
      if (names.length > 0) {
        activeFilterTags.push(`Classes: ${names.join(', ')}`);
      }
    } else {
      activeFilterTags.push('All Classes');
    }
    if (v.sectionId) {
      const sec = this.availableSections.find(s => s.id === v.sectionId);
      if (sec) activeFilterTags.push(`Section: ${sec.name}`);
    }
    if (v.transportFilter === 'allowed') activeFilterTags.push('Transport: Allowed Only');
    else if (v.transportFilter === 'notAllowed') activeFilterTags.push('Transport: Self Only');
    else activeFilterTags.push('Transport: All');

    if (v.routeId) {
      const rt = this.routes.find(r => r.id === v.routeId);
      if (rt) activeFilterTags.push(`Route: ${rt.routeCode} (${rt.routeName})`);
    }
    if (v.stream && v.stream !== 'all') activeFilterTags.push(`Division: ${String(v.stream).toUpperCase()}`);
    if (v.status && v.status !== 'active') activeFilterTags.push(`Status: ${String(v.status).toUpperCase()}`);
    if (v.sortBy === 'roll') activeFilterTags.push('Order: Roll No.');
    else if (v.sortBy === 'stop') activeFilterTags.push('Order: Bus Stop');
    else activeFilterTags.push('Order: A–Z');
    if (v.searchTerm && String(v.searchTerm).trim()) activeFilterTags.push(`Search: "${String(v.searchTerm).trim()}"`);

    const logoBlock = logoUrl
      ? `<img src="${this.esc(logoUrl)}" alt="Logo" class="crest-img" />`
      : `<div class="crest-monogram">${this.esc(this.getInitials(instituteName))}</div>`;

    const colCount = this.getColCount(showAdmNo, showGuardian);
    const theadHtml = this.buildTableHeadHtml(showAdmNo, showGuardian);

    const reportBodyHtml = pageBreakPerClass
      ? this.groupedClasses.map((grp, grpIdx) => `
          <section class="class-block${grpIdx > 0 ? ' class-page-break' : ''}">
            <table class="roster-table">
              ${theadHtml}
              <tbody>
                <tr class="class-group-row">
                  <td colspan="${colCount}">
                    <div class="cg-inner">
                      <span class="cg-name">${grpIdx + 1}. Class: ${this.esc(grp.className)}</span>
                      <span class="cg-stats">
                        <span>Total: <strong>${grp.students.length}</strong></span>
                        <span class="st-yes">Transport Allowed: <strong>${grp.transportAllowedCount}</strong></span>
                        <span class="st-no">Self: <strong>${grp.nonTransportCount}</strong></span>
                      </span>
                    </div>
                  </td>
                </tr>
                ${this.renderStudentRowsHtml(grp.students, showAdmNo, showGuardian, capsNames)}
              </tbody>
            </table>
          </section>
        `).join('')
      : `
        <table class="roster-table">
          ${theadHtml}
          <tbody>
            ${this.groupedClasses.map((grp, grpIdx) => `
              <tr class="class-group-row">
                <td colspan="${colCount}">
                  <div class="cg-inner">
                    <span class="cg-name">${grpIdx + 1}. Class: ${this.esc(grp.className)}</span>
                    <span class="cg-stats">
                      <span>Total: <strong>${grp.students.length}</strong></span>
                      <span class="st-yes">Transport Allowed: <strong>${grp.transportAllowedCount}</strong></span>
                      <span class="st-no">Self: <strong>${grp.nonTransportCount}</strong></span>
                    </span>
                  </div>
                </td>
              </tr>
              ${this.renderStudentRowsHtml(grp.students, showAdmNo, showGuardian, capsNames)}
            `).join('')}
          </tbody>
        </table>
      `;

    const signatoryFooterHtml = showSignatory
      ? `
        <div class="sheet-footer">
          <div class="footer-note">
            <span>Generated by IMSERP · Printed ${this.esc(printedAtIst)} (IST)</span>
            <span>Class-Wise Student &amp; Transport Directory</span>
          </div>
          <div class="signatory-cluster">
            ${sealUrl ? `<img src="${this.esc(sealUrl)}" alt="Seal" class="seal-img" />` : ''}
            <div class="sig-box">
              ${sigUrl ? `<img src="${this.esc(sigUrl)}" alt="Signature" class="sig-img" />` : `<div class="sig-spacer"></div>`}
              <div class="sig-line"></div>
              <div class="sig-name">${this.esc(signatoryName)}</div>
              <div class="sig-role">Authorized Signatory</div>
            </div>
          </div>
        </div>
      `
      : `
        <div class="compact-footer">
          <span>Printed on ${this.esc(printedAtIst)} (IST)${signatoryName ? ` by ${this.esc(signatoryName)}` : ''}</span>
          <span>Total: ${this.totalStudents} Students · Transport Allowed: ${this.transportAllowedCount} · Self: ${this.nonTransportCount}</span>
        </div>
      `;

    const win = window.open('', '_blank', 'width=1024,height=780');
    if (!win) {
      this.confirmDialog.alert('Pop-up Blocked', 'Please allow pop-ups in your browser to open the A4 Print Preview window.', 'warning');
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Class-Wise Student &amp; Transport Directory - ${this.esc(instituteName)}</title>
          <style>
            @page {
              size: A4 ${isLandscape ? 'landscape' : 'portrait'};
              margin: 5mm 6mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              font-family: 'Segoe UI', Roboto, Arial, sans-serif;
              color: #0f172a;
              font-size: 7.5pt;
              line-height: 1.15;
            }
            .a4-report {
              width: 100%;
              margin: 0 auto;
            }
            .sheet-letterhead {
              display: flex;
              align-items: center;
              gap: 10px;
              padding-bottom: 4px;
              border-bottom: 1.5px solid #1e3a8a;
              margin-bottom: 4px;
            }
            .crest-img {
              width: 38px;
              height: 38px;
              object-fit: contain;
              border-radius: 5px;
              border: 1px solid #cbd5e1;
              padding: 1px;
              flex-shrink: 0;
            }
            .crest-monogram {
              width: 38px;
              height: 38px;
              border-radius: 6px;
              background: #1e3a8a;
              color: #ffffff;
              font-size: 13px;
              font-weight: 800;
              display: flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;
            }
            .inst-meta {
              flex: 1;
              min-width: 0;
            }
            .inst-title {
              margin: 0;
              font-size: 12pt;
              font-weight: 800;
              color: #1e3a8a;
              text-transform: uppercase;
              letter-spacing: 0.2px;
            }
            .inst-sub {
              margin: 1px 0 0;
              font-size: 7.2pt;
              color: #475569;
            }
            .report-badge-box {
              text-align: right;
              flex-shrink: 0;
            }
            .report-title {
              font-size: 8.8pt;
              font-weight: 800;
              color: #0f172a;
              text-transform: uppercase;
            }
            .report-meta {
              font-size: 7pt;
              color: #475569;
              margin-top: 1px;
            }
            .kpi-summary-bar {
              display: flex;
              justify-content: space-between;
              align-items: center;
              flex-wrap: wrap;
              gap: 6px;
              background: #f8fafc;
              border: 1px solid #cbd5e1;
              border-radius: 3px;
              padding: 2.5px 6px;
              margin-bottom: 5px;
              font-size: 7.2pt;
            }
            .filter-pills {
              color: #334155;
              font-weight: 600;
            }
            .kpi-nums {
              display: flex;
              gap: 8px;
              font-weight: 600;
            }
            .kpi-nums .yes { color: #065f46; }
            .kpi-nums .no { color: #64748b; }

            .class-block {
              margin-bottom: 4px;
            }
            .class-page-break {
              break-before: page;
              page-break-before: always;
            }

            .roster-table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
              font-size: 7.2pt;
            }
            .roster-table thead {
              display: table-header-group;
            }
            .roster-table th {
              background: #1e3a8a;
              color: #ffffff;
              font-weight: 700;
              text-align: left;
              padding: 2.5px 4px;
              border: 1px solid #1e3a8a;
              font-size: 6.8pt;
              text-transform: uppercase;
              white-space: nowrap;
            }
            .roster-table td {
              padding: 2px 3.5px;
              border: 1px solid #cbd5e1;
              vertical-align: middle;
              overflow: hidden;
              word-break: break-word;
            }
            .roster-table tr.student-row {
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .roster-table tbody tr.student-row:nth-child(even) {
              background: #f8fafc;
            }
            tr.class-group-row {
              break-inside: avoid;
              page-break-inside: avoid;
              break-after: avoid;
              page-break-after: avoid;
            }
            tr.class-group-row td {
              background: #dbeafe !important;
              border: 1px solid #93c5fd;
              padding: 2.5px 6px;
            }
            .cg-inner {
              display: flex;
              justify-content: space-between;
              align-items: center;
              width: 100%;
            }
            .cg-name {
              font-size: 8pt;
              font-weight: 800;
              color: #1e3a8a;
            }
            .cg-stats {
              display: flex;
              gap: 10px;
              font-size: 7.2pt;
              color: #1e293b;
            }
            .cg-stats .st-yes { color: #065f46; }
            .cg-stats .st-no { color: #475569; }

            td.num { text-align: center; white-space: nowrap; }
            td.sec { text-align: center; white-space: nowrap; }
            td.mono { font-family: Consolas, monospace; font-size: 6.9pt; white-space: nowrap; }
            td.mob-cell { text-align: center; }
            .left-tag { color: #b91c1c; font-weight: 700; font-size: 6.6pt; }
            .susp-tag { color: #b45309; font-weight: 800; font-size: 6.4pt; }

            .t-allowed {
              display: inline-block;
              background: #dcfce7;
              color: #14532d;
              border: 1px solid #86efac;
              border-radius: 2px;
              padding: 0 3px;
              font-size: 6.4pt;
              font-weight: 800;
            }
            .t-meta {
              color: #065f46;
              font-weight: 600;
              font-size: 6.9pt;
            }
            .t-self {
              color: #64748b;
              font-size: 6.9pt;
            }

            .compact-footer {
              margin-top: 6px;
              padding-top: 4px;
              border-top: 1px dashed #cbd5e1;
              display: flex;
              justify-content: space-between;
              font-size: 7pt;
              color: #475569;
              break-inside: avoid;
            }

            .sheet-footer {
              margin-top: 10px;
              padding-top: 8px;
              border-top: 1px dashed #cbd5e1;
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              gap: 16px;
              break-inside: avoid;
            }
            .footer-note {
              display: flex;
              flex-direction: column;
              gap: 2px;
              font-size: 7pt;
              color: #64748b;
            }
            .signatory-cluster {
              display: flex;
              align-items: flex-end;
              gap: 14px;
            }
            .seal-img {
              width: 52px;
              height: 52px;
              object-fit: contain;
            }
            .sig-box {
              text-align: center;
              min-width: 120px;
            }
            .sig-img {
              max-height: 32px;
              max-width: 110px;
              object-fit: contain;
              margin-bottom: 2px;
            }
            .sig-spacer { height: 22px; }
            .sig-line { border-top: 1px solid #334155; margin-bottom: 2px; }
            .sig-name { font-size: 8pt; font-weight: 800; color: #0f172a; }
            .sig-role { font-size: 7pt; font-weight: 700; color: #475569; }
          </style>
        </head>
        <body>
          <div class="a4-report">
            <header class="sheet-letterhead">
              ${logoBlock}
              <div class="inst-meta">
                <h1 class="inst-title">${this.esc(instituteName)}</h1>
                ${(branchName || branchAddress) ? `<p class="inst-sub">${this.esc([branchName, branchAddress].filter(Boolean).join(' · '))}</p>` : ''}
              </div>
              <div class="report-badge-box">
                <div class="report-title">Class-Wise Student &amp; Transport List</div>
                <div class="report-meta">Printed: ${this.esc(printedAtIst)} (IST)</div>
              </div>
            </header>

            <div class="kpi-summary-bar">
              <div class="filter-pills">Scope: ${this.esc(activeFilterTags.join(' | '))}</div>
              <div class="kpi-nums">
                <span>Classes: ${this.groupedClasses.length}</span>
                <span>Students: ${this.totalStudents}</span>
                <span class="yes">Transport Allowed: ${this.transportAllowedCount}</span>
                <span class="no">Self: ${this.nonTransportCount}</span>
              </div>
            </div>

            ${reportBodyHtml}
            ${signatoryFooterHtml}
          </div>
          <script>
            (function() {
              var imgs = Array.prototype.slice.call(document.images || []);
              var pending = imgs.filter(function(i) { return !i.complete; }).length;
              var done = false;
              function go() {
                if (done) return;
                done = true;
                setTimeout(function() { window.print(); window.close(); }, 250);
              }
              if (pending === 0) {
                window.addEventListener('load', go);
                setTimeout(go, 400);
              } else {
                imgs.forEach(function(img) {
                  if (!img.complete) {
                    img.addEventListener('load', function() { if (--pending <= 0) go(); });
                    img.addEventListener('error', function() { if (--pending <= 0) go(); });
                  }
                });
                setTimeout(go, 2500);
              }
            })();
          </script>
        </body>
      </html>
    `);
    win.document.close();
  }
}
