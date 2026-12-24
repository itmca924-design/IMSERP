import { Component, OnInit, OnDestroy, ViewChild, ElementRef, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatPaginator, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSort, MatSortModule, Sort } from '@angular/material/sort';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { API_BASE, HolidayDto } from '../teachers/teacher.models';
import {
  HolidayCategoryDialogComponent,
  HolidayCategoryDialogResult,
  HolidayCategoryDto
} from './holiday-category-dialog.component';

@Component({
  selector: 'app-holidays',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatChipsModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatSlideToggleModule,
    MatCheckboxModule,
    MatDialogModule
  ],
  template: `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title"><mat-icon>event</mat-icon> Holiday Master &amp; Academic Calendar</h1>
          <p class="page-subtitle">Configure institutional holidays, national festivals, and recess days mapped directly to faculty attendance and student schedules.</p>
        </div>
        <div class="header-actions">
          <button
            type="button"
            color="primary"
            class="action-btn secondary-action-btn"
            (click)="openBulkEditExisting()"
            [disabled]="loading"
            matButton="filled">
            <mat-icon>edit_note</mat-icon>
            <span>Bulk Edit {{ selectedYear > 0 ? selectedYear : 'Holidays' }}</span>
          </button>
          <button
            type="button"
            color="primary"
            class="action-btn"
            (click)="openAddForm()"
            [disabled]="loading"
            matButton="filled">
            <mat-icon>playlist_add</mat-icon>
            <span>Add Holidays (Multi-Row)</span>
          </button>
        </div>
      </div>

      <!-- Summary KPI Badges -->
      <div class="kpi-grid">
        <div class="kpi-card total">
          <div class="kpi-icon"><mat-icon>calendar_month</mat-icon></div>
          <div class="kpi-data">
            <span class="val">{{ summary.totalDeclared }}</span>
            <small>Total Declared</small>
          </div>
        </div>

        <div class="kpi-card national">
          <div class="kpi-icon"><mat-icon>flag</mat-icon></div>
          <div class="kpi-data">
            <span class="val">{{ summary.nationalHolidays }}</span>
            <small>National Holidays</small>
          </div>
        </div>

        <div class="kpi-card festival">
          <div class="kpi-icon"><mat-icon>celebration</mat-icon></div>
          <div class="kpi-data">
            <span class="val">{{ summary.festivals }}</span>
            <small>Festivals</small>
          </div>
        </div>

        <div class="kpi-card academic">
          <div class="kpi-icon"><mat-icon>school</mat-icon></div>
          <div class="kpi-data">
            <span class="val">{{ summary.academicRecess }}</span>
            <small>Academic / Recess</small>
          </div>
        </div>
      </div>

      <!-- Dynamic FormArray Multi-Row Add / Edit Card -->
      @if (showForm) {
        <mat-card #holidayFormCard class="form-drawer-card mat-elevation-z2">
          <div class="form-header">
            <div class="form-header-left">
              <div class="form-header-icon">
                <mat-icon>{{ formMode === 'bulk-edit' ? 'edit_calendar' : (formMode === 'single-edit' ? 'edit_note' : 'playlist_add') }}</mat-icon>
              </div>
              <div class="form-header-title">
                <div class="title-row">
                  <strong>
                    @if (formMode === 'bulk-edit') {
                      Bulk Edit Holidays ({{ selectedYear > 0 ? selectedYear : 'All Years' }})
                    } @else if (formMode === 'single-edit') {
                      Edit Holiday Record
                    } @else {
                      Multi-Row Holiday Builder
                    }
                  </strong>
                  <span class="row-count-badge">{{ holidayRowsArray.length }} Row(s)</span>
                  @if (deletedRowIds.length > 0) {
                    <span class="delete-count-badge">{{ deletedRowIds.length }} Queued Delete</span>
                  }
                </div>
                <p>Add, edit, or remove multiple holiday rows in one batch with real-time duplicate holiday name validation.</p>
              </div>
            </div>
            <button type="button" class="form-close-btn" (click)="closeForm()" matTooltip="Close" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <div class="bulk-toolbar">
            <div class="bulk-toolbar-left">
              <button type="button" color="primary" class="action-btn" (click)="addHolidayRow()" matButton="filled">
                <mat-icon>add</mat-icon>
                <span>Add Row</span>
              </button>
              @if (duplicateRowsCount === 0 && holidayRowsArray.length > 0) {
                <span class="dup-status-pill valid">
                  <mat-icon>verified</mat-icon>
                  <span>No duplicate holiday names</span>
                </span>
              }
              @if (duplicateRowsCount > 0) {
                <span class="dup-status-pill invalid">
                  <mat-icon>warning</mat-icon>
                  <span>{{ duplicateRowsCount }} duplicate holiday name(s) detected</span>
                </span>
              }
            </div>
          </div>

          <form [formGroup]="bulkForm" (ngSubmit)="saveAllHolidays()" class="bulk-form-body">
            <div formArrayName="rows" class="bulk-rows-list">
              @for (rowGroup of holidayRowsArray.controls; track rowGroup; let i = $index) {
                <div [formGroupName]="i" class="bulk-row-card" [class.has-duplicate]="hasDuplicateError(i)">
                  <div class="bulk-row-top">
                    <div class="row-ident">
                      <span class="row-index">#{{ i + 1 }}</span>
                      <span class="row-origin-badge" [class.existing]="!!rowGroup.get('id')?.value">
                        {{ rowGroup.get('id')?.value ? 'Existing Record' : 'New Entry' }}
                      </span>
                    </div>
                    <div class="row-controls">
                      <mat-slide-toggle formControlName="isActive" color="primary">
                        Active
                      </mat-slide-toggle>
                      <button
                        type="button"
                        color="warn"
                        matTooltip="Remove row"
                        (click)="removeHolidayRow(i)"
                        [disabled]="holidayRowsArray.length === 1 && deletedRowIds.length === 0 && !rowGroup.get('id')?.value"
                        mat-icon-button>
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>

                  <div class="bulk-row-grid">
                    <mat-form-field appearance="outline" class="field-title">
                      <mat-label>Holiday Title *</mat-label>
                      <input
                        matInput
                        formControlName="title"
                        placeholder="e.g. Republic Day, Holi, Diwali Break"
                        (input)="onRowTitleOrDateChanged(i)" />
                      @if (rowGroup.get('title')?.hasError('required') && rowGroup.get('title')?.touched) {
                        <mat-error>Holiday title is required</mat-error>
                      }
                      @if (rowGroup.get('title')?.hasError('duplicateTitle')) {
                        <mat-error>{{ rowGroup.get('title')?.getError('duplicateMessage') }}</mat-error>
                      }
                    </mat-form-field>

                    <mat-form-field appearance="outline" class="field-type">
                      <mat-label>Category *</mat-label>
                      <mat-select formControlName="holidayType" placeholder="Select or + add">
                        @if (getCategoriesForRow(rowGroup).length === 0) {
                          <mat-option disabled>No categories — click + to add</mat-option>
                        }
                        @for (cat of getCategoriesForRow(rowGroup); track cat.id) {
                          <mat-option [value]="cat.name">{{ cat.name }}</mat-option>
                        }
                      </mat-select>
                      <button
                        type="button"
                        matSuffix
                        mat-icon-button
                        color="primary"
                        class="quick-add-cat-btn"
                        matTooltip="Add / Manage Holiday Categories"
                        (click)="$event.stopPropagation(); openCategoriesDialog(i)">
                        <mat-icon>add_circle</mat-icon>
                      </button>
                      @if (rowGroup.get('holidayType')?.hasError('required') && rowGroup.get('holidayType')?.touched) {
                        <mat-error>Category is required</mat-error>
                      }
                    </mat-form-field>

                    <mat-form-field appearance="outline" class="field-date">
                      <mat-label>Start Date *</mat-label>
                      <input
                        matInput
                        type="date"
                        formControlName="startDate"
                        (change)="onRowStartDateChanged(i)" />
                      @if (rowGroup.get('startDate')?.hasError('required') && rowGroup.get('startDate')?.touched) {
                        <mat-error>Start date required</mat-error>
                      }
                    </mat-form-field>

                    <mat-form-field appearance="outline" class="field-date">
                      <mat-label>End Date *</mat-label>
                      <input
                        matInput
                        type="date"
                        formControlName="endDate"
                        (change)="onRowEndDateChanged(i)" />
                      @if (rowGroup.get('endDate')?.hasError('required') && rowGroup.get('endDate')?.touched) {
                        <mat-error>End date required</mat-error>
                      }
                      @if (rowGroup.get('endDate')?.hasError('endBeforeStart')) {
                        <mat-error>End date must be on or after start date</mat-error>
                      }
                    </mat-form-field>

                    <mat-form-field appearance="outline" class="field-desc">
                      <mat-label>Description / Notice (Optional)</mat-label>
                      <input
                        matInput
                        formControlName="description"
                        placeholder="e.g. Institute and library remain closed." />
                    </mat-form-field>
                  </div>
                </div>
              }
            </div>

            <div class="form-footer">
              <button type="button" color="primary" class="action-btn secondary-action-btn" (click)="addHolidayRow()" matButton="filled">
                <mat-icon>add</mat-icon>
                <span>Add Another Row</span>
              </button>
              <div class="btn-group">
                <button type="button" (click)="closeForm()" matButton="filled" class="action-btn app-button-cancel">
                  Cancel
                </button>
                <button
                  type="submit"
                  color="primary"
                  [disabled]="loading"
                  matButton="filled"
                  class="action-btn app-button-save">
                  <mat-icon>save</mat-icon>
                  <span>Save All ({{ holidayRowsArray.length + deletedRowIds.length }})</span>
                </button>
              </div>
            </div>
          </form>
        </mat-card>
      }

      <!-- Main Directory Card -->
      <mat-card class="table-card mat-elevation-z1">
        <!-- Filter Toolbar (Pure Reactive Forms) -->
        <form [formGroup]="filterForm" class="filter-toolbar">
          <div class="filter-group">
            <mat-form-field appearance="outline" class="filter-select year-filter">
              <mat-label>Academic Year</mat-label>
              <mat-select formControlName="year">
                <mat-option [value]="0">All Years</mat-option>
                @for (yr of availableYears; track yr) {
                  <mat-option [value]="yr">{{ yr }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="filter-select month-filter">
              <mat-label>Month</mat-label>
              <mat-select formControlName="month">
                <mat-option [value]="0">All Months</mat-option>
                @for (m of months; track m; let i = $index) {
                  <mat-option [value]="i + 1">{{ m }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="filter-select category-filter">
              <mat-label>Category Filter</mat-label>
              <mat-select formControlName="category">
                <mat-option value="">All Categories</mat-option>
                @for (cat of categories; track cat.id) {
                  <mat-option [value]="cat.name">{{ cat.name }}</mat-option>
                }
              </mat-select>
              <button
                type="button"
                matSuffix
                mat-icon-button
                color="primary"
                class="quick-add-cat-btn"
                matTooltip="Manage Holiday Categories"
                (click)="$event.stopPropagation(); openCategoriesDialog(null)">
                <mat-icon>add_circle</mat-icon>
              </button>
            </mat-form-field>
          </div>

          <div class="toolbar-right-group">
            @if (selectedHolidayIds.size > 0) {
              <button
                type="button"
                color="warn"
                class="action-btn bulk-delete-btn"
                (click)="deleteSelectedHolidays()"
                [disabled]="loading"
                matButton="filled">
                <mat-icon>delete_sweep</mat-icon>
                <span>Delete Selected ({{ selectedHolidayIds.size }})</span>
              </button>
            }

            <div class="search-wrap">
              <mat-form-field appearance="outline" class="search-input">
                <mat-label>Search holidays...</mat-label>
                <input
                  matInput
                  formControlName="searchKeyword"
                  (keyup.enter)="onSearch()"
                  placeholder="Search by title or description" />
                @if (filterForm.get('searchKeyword')?.value) {
                  <button type="button" matSuffix (click)="clearSearch()" mat-icon-button>
                    <mat-icon>close</mat-icon>
                  </button>
                }
                <button type="button" matSuffix (click)="onSearch()" matTooltip="Search" mat-icon-button>
                  <mat-icon>search</mat-icon>
                </button>
              </mat-form-field>
            </div>
          </div>
        </form>

        <!-- Single Operation Loader -->
        @if (loading) {
          <mat-progress-bar mode="indeterminate" class="grid-loader"></mat-progress-bar>
        }

        <!-- Table View with Server-Side Sorting & Bulk Select -->
        @if (holidays.length > 0) {
          <div class="table-responsive">
            <table class="holiday-table" matSort (matSortChange)="onSortChange($event)">
              <thead>
                <tr>
                  <th class="checkbox-col">
                    <mat-checkbox
                      color="primary"
                      [checked]="isAllPageSelected()"
                      [indeterminate]="isSomePageSelected()"
                      (change)="toggleSelectAllOnPage($event.checked)">
                    </mat-checkbox>
                  </th>
                  <th mat-sort-header="startDate">Date &amp; Schedule</th>
                  <th mat-sort-header="title">Holiday Title</th>
                  <th mat-sort-header="category">Category</th>
                  <th mat-sort-header="duration">Duration</th>
                  <th mat-sort-header="description">Description / Notes</th>
                  <th mat-sort-header="status">Status</th>
                  <th class="actions-header">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (item of holidays; track item.id) {
                  <tr [class.selected-row]="selectedHolidayIds.has(item.id)">
                    <td class="checkbox-col">
                      <mat-checkbox
                        color="primary"
                        [checked]="selectedHolidayIds.has(item.id)"
                        (change)="toggleRowSelection(item.id, $event.checked)">
                      </mat-checkbox>
                    </td>
                    <td class="date-cell">
                      <div class="date-box">
                        <span class="day-num">{{ formatDayNum(item.startDate) }}</span>
                        <div class="date-meta">
                          <span class="month-yr">{{ formatMonthYear(item.startDate) }}</span>
                          <span class="day-name">{{ formatDayName(item.startDate) }}</span>
                        </div>
                      </div>
                      @if (item.startDate.split('T')[0] !== item.endDate.split('T')[0]) {
                        <div class="range-hint">
                          to {{ formatShortDate(item.endDate) }}
                        </div>
                      }
                    </td>
                    <td class="title-cell">
                      <strong>{{ item.title }}</strong>
                    </td>
                    <td>
                      <span class="type-badge" [ngClass]="getCategoryBadgeClass(item.holidayType)">
                        {{ item.holidayType }}
                      </span>
                    </td>
                    <td>
                      <span class="duration-badge">{{ calculateDuration(item.startDate, item.endDate) }}</span>
                    </td>
                    <td class="desc-cell">
                      {{ item.description || '—' }}
                    </td>
                    <td>
                      <span class="status-pill" [class.active]="item.isActive" [class.inactive]="!item.isActive">
                        {{ item.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="actions-cell">
                      <button type="button" color="primary" matTooltip="Edit Holiday" (click)="editHoliday(item)" mat-icon-button>
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button type="button" color="warn" matTooltip="Delete Holiday" (click)="deleteHoliday(item)" mat-icon-button>
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <!-- Server-side Pagination -->
        @if (totalCount > 0) {
          <mat-paginator
            [length]="totalCount"
            [pageSize]="pageSize"
            [pageIndex]="pageIndex"
            [pageSizeOptions]="[5, 10, 25, 50]"
            (page)="onPageChange($event)"
            showFirstLastButtons
            class="holiday-paginator">
          </mat-paginator>
        }

        @if (holidays.length === 0 && !loading) {
          <div class="empty-state">
            <mat-icon>event_busy</mat-icon>
            <h3>No Holidays Found</h3>
            <p>No holiday records matched your filter criteria. Click "Add Holidays (Multi-Row)" to declare holidays or reset your filters.</p>
          </div>
        }
      </mat-card>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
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

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }

    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      margin: 0;
      color: #1976d2;
      display: flex;
      align-items: center;
      gap: 8px;
      mat-icon { font-size: 1.6rem; width: 1.6rem; height: 1.6rem; }
    }

    .page-subtitle {
      color: #64748b;
      margin: 4px 0 0;
      font-size: 0.9rem;
      max-width: 800px;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .action-btn {
      font-weight: 600;
      border-radius: 999px !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .secondary-action-btn {
      background: #eff6ff !important;
      color: #1d4ed8 !important;
      border: 1px solid #bfdbfe !important;
      box-shadow: none !important;
    }

    /* KPI Summary Cards */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }

    .kpi-card {
      background: #ffffff;
      border-radius: 12px;
      padding: 16px;
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
      border: 1px solid #e2e8f0;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 14px rgba(0, 0, 0, 0.06);
      }
    }

    .kpi-icon {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }

    .kpi-data {
      min-width: 0;
      .val { display: block; font-size: 1.5rem; font-weight: 800; line-height: 1.1; color: #0f172a; }
      small { font-size: 0.76rem; font-weight: 600; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
    }

    .kpi-card.total .kpi-icon { background: #eff6ff; color: #2563eb; }
    .kpi-card.national .kpi-icon { background: #fef2f2; color: #dc2626; }
    .kpi-card.festival .kpi-icon { background: #faf5ff; color: #9333ea; }
    .kpi-card.academic .kpi-icon { background: #f0fdf4; color: #16a34a; }

    /* Dynamic FormArray Builder Card (Light-Blue Gradient Header Standard) */
    .form-drawer-card {
      scroll-margin-top: 20px;
      border-radius: 14px;
      border: 1px solid #bfdbfe;
      background: #ffffff;
      overflow: hidden;
      padding: 0;
      animation: holidayFormReveal 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }

    @keyframes holidayFormReveal {
      0% { opacity: 0; transform: translateY(-10px); }
      100% { opacity: 1; transform: translateY(0); }
    }

    .form-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .form-header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .form-header-icon {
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

    .form-header-title {
      min-width: 0;
      .title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      strong {
        font-size: 1.05rem;
        color: #1e3a8a;
        font-weight: 700;
      }
      p {
        margin: 2px 0 0;
        font-size: 0.82rem;
        color: #3b82f6;
      }
    }

    .row-count-badge {
      background: #ffffff;
      color: #1e40af;
      border: 1px solid #93c5fd;
      border-radius: 999px;
      padding: 2px 10px;
      font-size: 0.74rem;
      font-weight: 700;
    }

    .delete-count-badge {
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      border-radius: 999px;
      padding: 2px 10px;
      font-size: 0.74rem;
      font-weight: 700;
    }

    .form-close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }

    .bulk-toolbar {
      padding: 12px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    .bulk-toolbar-left {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .dup-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: 999px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }

      &.valid {
        background: #ecfdf5;
        color: #065f46;
        border: 1px solid #a7f3d0;
      }

      &.invalid {
        background: #fef2f2;
        color: #b91c1c;
        border: 1px solid #fecaca;
      }
    }

    .bulk-form-body {
      padding: 16px 20px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .bulk-rows-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .bulk-row-card {
      background: #fbfdff;
      border: 1px solid #dbeafe;
      border-radius: 12px;
      padding: 12px 14px 4px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: border-color 0.2s ease, background 0.2s ease;

      &.has-duplicate {
        background: #fff5f5;
        border-color: #fca5a5;
      }
    }

    .bulk-row-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding-bottom: 4px;
      border-bottom: 1px dashed #e2e8f0;
    }

    .row-ident {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .row-index {
      background: #2563eb;
      color: #ffffff;
      font-weight: 700;
      font-size: 0.74rem;
      padding: 2px 9px;
      border-radius: 999px;
    }

    .row-origin-badge {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;

      &.existing {
        background: #eff6ff;
        color: #1d4ed8;
        border-color: #bfdbfe;
      }
    }

    .row-controls {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .bulk-row-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.8fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.8fr);
      gap: 10px;

      mat-form-field {
        width: 100%;
        min-width: 0;
      }
    }

    .form-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      border-top: 1px solid #e2e8f0;
      padding-top: 14px;
    }

    .btn-group {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    /* Main Table Card */
    .table-card {
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      overflow: hidden;
      padding: 0;
      background: #ffffff;
    }

    .filter-toolbar {
      padding: 14px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;
    }

    .filter-group {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }

    .toolbar-right-group {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .filter-select {
      margin-bottom: -1.25em;
      &.year-filter { width: 160px; min-width: 150px; }
      &.month-filter { width: 155px; min-width: 145px; }
      &.category-filter { width: 200px; min-width: 185px; }

      ::ng-deep .mat-mdc-select-value-text,
      ::ng-deep .mat-mdc-floating-label {
        white-space: nowrap !important;
      }
    }

    .search-wrap { margin-bottom: -1.25em; }
    .search-input { width: 260px; min-width: 220px; }
    .grid-loader { height: 4px; }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .holiday-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
      min-width: 780px;
    }

    .holiday-table th,
    .holiday-table td {
      padding: 14px 16px;
      border-bottom: 1px solid #f1f5f9;
      text-align: left;
    }

    .holiday-table th {
      background: #f8fafc;
      font-weight: 700;
      color: #64748b;
      font-size: 0.78rem;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      white-space: nowrap;
      user-select: none;
    }

    .holiday-table tr:hover td { background: #fbfcfd; }
    .holiday-table tr.selected-row td { background: #eff6ff; }

    .checkbox-col { width: 44px; text-align: center !important; }

    .date-box { display: flex; align-items: center; gap: 10px; }
    .day-num {
      font-size: 1.3rem;
      font-weight: 800;
      color: #1e293b;
      background: #f1f5f9;
      width: 40px;
      height: 40px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .date-meta {
      display: flex;
      flex-direction: column;
      .month-yr { font-weight: 700; font-size: 0.85rem; color: #0f172a; white-space: nowrap; }
      .day-name { font-size: 0.72rem; color: #64748b; font-weight: 600; }
    }

    .range-hint { font-size: 0.74rem; color: #2563eb; font-weight: 600; margin-top: 3px; white-space: nowrap; }
    .title-cell strong { font-size: 0.94rem; color: #0f172a; }

    .type-badge {
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      white-space: nowrap;
      &.national { background: #fee2e2; color: #b91c1c; }
      &.festival { background: #f3e8ff; color: #7e22ce; }
      &.academic { background: #dbeafe; color: #1d4ed8; }
      &.institutional { background: #dcfce7; color: #15803d; }
      &.custom { background: #e0f2fe; color: #0369a1; }
    }

    .quick-add-cat-btn {
      width: 32px !important;
      height: 32px !important;
      min-width: 32px !important;
      padding: 0 !important;
      margin: 0 4px 0 2px !important;
      border-radius: 50% !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-shrink: 0 !important;

      ::ng-deep .mat-mdc-button-touch-target {
        width: 32px !important;
        height: 32px !important;
      }

      ::ng-deep .mat-mdc-button-persistent-ripple,
      ::ng-deep .mat-ripple {
        border-radius: 50% !important;
      }

      mat-icon {
        font-size: 20px !important;
        width: 20px !important;
        height: 20px !important;
        line-height: 20px !important;
        margin: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
      }
    }

    ::ng-deep .field-type .mat-mdc-form-field-icon-suffix,
    ::ng-deep .category-filter .mat-mdc-form-field-icon-suffix {
      display: inline-flex !important;
      align-items: center !important;
      align-self: center !important;
      padding: 0 2px 0 0 !important;
    }

    .duration-badge {
      background: #f1f5f9;
      color: #334155;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      white-space: nowrap;
    }

    .desc-cell { color: #64748b; max-width: 260px; font-size: 0.82rem; }

    .status-pill {
      padding: 3px 8px;
      border-radius: 12px;
      font-size: 0.72rem;
      font-weight: 700;
      &.active { background: #dcfce7; color: #15803d; }
      &.inactive { background: #f1f5f9; color: #64748b; }
    }

    .actions-header { text-align: right; }
    .actions-cell { text-align: right; white-space: nowrap; }

    .holiday-paginator { border-top: 1px solid #e2e8f0; background: #ffffff; }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 50px 20px;
      color: #64748b;
      mat-icon { font-size: 52px; width: 52px; height: 52px; color: #cbd5e1; margin-bottom: 12px; }
      h3 { margin: 0 0 6px; font-size: 1.1rem; color: #1e293b; }
      p { margin: 0; font-size: 0.88rem; max-width: 450px; }
    }

    @media (max-width: 1180px) {
      .bulk-row-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        .field-title { grid-column: 1 / -1; }
        .field-desc { grid-column: 1 / -1; }
      }
    }

    @media (max-width: 1024px) {
      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .filter-toolbar {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
      .filter-group {
        display: flex;
        gap: 10px;
        width: 100%;
        .filter-select {
          flex: 1;
          min-width: 130px;
        }
      }
      .toolbar-right-group {
        width: 100%;
        justify-content: space-between;
      }
      .search-wrap {
        flex: 1;
        .search-input { width: 100%; }
      }
    }

    @media (max-width: 640px) {
      .page-header {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
        .header-actions {
          flex-direction: column;
          align-items: stretch;
          .action-btn { width: 100%; justify-content: center; }
        }
      }
      .page-title { font-size: 1.25rem !important; }
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px !important; }
      .kpi-card { padding: 10px 12px !important; gap: 10px !important; border-radius: 10px !important; }
      .kpi-icon {
        width: 36px !important;
        height: 36px !important;
        min-width: 36px !important;
        border-radius: 8px !important;
        mat-icon { font-size: 20px !important; width: 20px !important; height: 20px !important; }
      }
      .kpi-data {
        .val { font-size: 1.22rem !important; }
        small { font-size: 0.68rem !important; }
      }
      .bulk-row-grid {
        grid-template-columns: minmax(0, 1fr);
      }
      .form-footer {
        flex-direction: column;
        align-items: stretch;
        .btn-group { width: 100%; }
        .action-btn { flex: 1; justify-content: center; }
      }
      .filter-toolbar { padding: 12px !important; gap: 10px !important; }
      .filter-group {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 8px !important;
        width: 100% !important;
        .filter-select {
          width: 100% !important;
          min-width: 0 !important;
          margin-bottom: 0 !important;
          &.category-filter { grid-column: span 2 !important; }
        }
      }
      .toolbar-right-group {
        flex-direction: column;
        align-items: stretch;
      }
      .search-wrap {
        width: 100% !important;
        margin-bottom: 0 !important;
        .search-input { width: 100% !important; min-width: 0 !important; }
      }
    }
  `]
})
export class HolidaysComponent implements OnInit, OnDestroy {
  private api = API_BASE;
  private subs = new Subscription();

  holidays: HolidayDto[] = [];
  allTenantHolidays: HolidayDto[] = [];
  categories: HolidayCategoryDto[] = [];
  selectedHolidayIds = new Set<string>();
  deletedRowIds: string[] = [];

  loading = false;
  showForm = false;
  formMode: 'multi-add' | 'bulk-edit' | 'single-edit' = 'multi-add';
  duplicateRowsCount = 0;

  // Pagination & Sorting State
  totalCount = 0;
  pageSize = 10;
  pageIndex = 0;
  sortBy = 'startDate';
  sortDescending = false;

  // Reactive Filter Form
  filterForm: FormGroup;
  // Dynamic Reactive FormArray Builder
  bulkForm: FormGroup;

  summary = {
    totalDeclared: 0,
    nationalHolidays: 0,
    festivals: 0,
    academicRecess: 0
  };

  availableYears = [2024, 2025, 2026, 2027, 2028];
  months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild('holidayFormCard', { read: ElementRef }) holidayFormCard?: ElementRef<HTMLElement>;

  constructor(
    private fb: FormBuilder,
    private hostEl: ElementRef<HTMLElement>,
    private http: HttpClient,
    private dialog: MatDialog,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef
  ) {
    const currentYear = new Date().getFullYear();
    if (!this.availableYears.includes(currentYear)) {
      this.availableYears = [...this.availableYears, currentYear].sort((a, b) => a - b);
    }

    this.filterForm = this.fb.group({
      year: new FormControl<number>(currentYear),
      month: new FormControl<number>(0),
      category: new FormControl<string>(''),
      searchKeyword: new FormControl<string>('')
    });

    this.bulkForm = this.fb.group({
      rows: this.fb.array([])
    });
  }

  get holidayRowsArray(): FormArray<FormGroup> {
    return this.bulkForm.get('rows') as FormArray<FormGroup>;
  }

  get selectedYear(): number {
    return Number(this.filterForm.get('year')?.value ?? 0);
  }

  get selectedMonth(): number {
    return Number(this.filterForm.get('month')?.value ?? 0);
  }

  get selectedType(): string {
    return String(this.filterForm.get('category')?.value ?? '');
  }

  get searchKeyword(): string {
    return String(this.filterForm.get('searchKeyword')?.value ?? '');
  }

  ngOnInit(): void {
    this.setupFilterSubscriptions();
    this.loadCategories();
    this.loadHolidays();
    this.loadSummary();
    this.refreshAllTenantHolidays();
  }

  loadCategories(callback?: () => void): void {
    this.http.get<HolidayCategoryDto[]>(`${this.api}/holidays/categories`).subscribe({
      next: (list) => {
        this.categories = list || [];
        if (callback) callback();
        this.cdr.markForCheck();
      },
      error: () => {
        if (callback) callback();
      }
    });
  }

  get activeCategories(): HolidayCategoryDto[] {
    return this.categories.filter(c => c.isActive);
  }

  getCategoriesForRow(rowGroup: AbstractControl): HolidayCategoryDto[] {
    const active = this.activeCategories;
    const currentVal = String(rowGroup.get('holidayType')?.value || '').trim();
    if (!currentVal) return active;

    const alreadyPresent = active.some(c => c.name.toLowerCase() === currentVal.toLowerCase());
    if (alreadyPresent) return active;

    const matched = this.categories.find(c => c.name.toLowerCase() === currentVal.toLowerCase());
    if (matched) return [...active, matched];

    return [
      ...active,
      { id: `legacy-${currentVal}`, name: currentVal, isActive: true, usageCount: 0 }
    ];
  }

  openCategoriesDialog(rowIndex: number | null): void {
    const rowGroup = rowIndex !== null ? this.holidayRowsArray.at(rowIndex) : null;
    const currentVal = rowGroup ? String(rowGroup.get('holidayType')?.value || '') : this.selectedType;

    const ref = this.dialog.open(HolidayCategoryDialogComponent, {
      width: '560px',
      maxWidth: '95vw',
      panelClass: 'custom-dialog-container',
      autoFocus: false,
      data: {
        rowIndex,
        currentValue: currentVal || null
      }
    });

    ref.afterClosed().subscribe((result?: HolidayCategoryDialogResult) => {
      if (!result) return;

      if (result.renamedMap && Object.keys(result.renamedMap).length > 0) {
        this.holidayRowsArray.controls.forEach(ctrl => {
          const val = String(ctrl.get('holidayType')?.value || '').trim();
          const renamed = result.renamedMap?.[val];
          if (renamed) {
            ctrl.patchValue({ holidayType: renamed }, { emitEvent: false });
          }
        });

        if (this.selectedType && result.renamedMap[this.selectedType]) {
          this.filterForm.patchValue({ category: result.renamedMap[this.selectedType] }, { emitEvent: false });
        }
      }

      if (rowGroup && result.selectedName) {
        rowGroup.patchValue({ holidayType: result.selectedName });
        rowGroup.get('holidayType')?.markAsDirty();
      }

      if (result.changed) {
        this.loadCategories();
        this.loadHolidays();
        this.loadSummary();
        this.refreshAllTenantHolidays();
      } else {
        this.cdr.markForCheck();
      }
    });
  }

  getCategoryBadgeClass(categoryName: string | null | undefined): string {
    const v = String(categoryName || '').toLowerCase();
    if (v.includes('national')) return 'national';
    if (v.includes('festival')) return 'festival';
    if (v.includes('academic') || v.includes('recess') || v.includes('vacation')) return 'academic';
    if (v.includes('institutional')) return 'institutional';
    return 'custom';
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  private setupFilterSubscriptions(): void {
    const yearSub = this.filterForm.get('year')!.valueChanges.subscribe(() => this.onFilterChange());
    const monthSub = this.filterForm.get('month')!.valueChanges.subscribe(() => this.onFilterChange());
    const catSub = this.filterForm.get('category')!.valueChanges.subscribe(() => this.onFilterChange());
    const searchSub = this.filterForm.get('searchKeyword')!.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe(() => {
        this.pageIndex = 0;
        this.loadHolidays();
      });

    this.subs.add(yearSub);
    this.subs.add(monthSub);
    this.subs.add(catSub);
    this.subs.add(searchSub);
  }

  loadHolidays(): void {
    this.loading = true;
    this.cdr.markForCheck();

    const params: any = {
      pageNumber: this.pageIndex + 1,
      pageSize: this.pageSize,
      sortBy: this.sortBy,
      sortDescending: this.sortDescending
    };

    if (this.selectedYear > 0) params.year = this.selectedYear;
    if (this.selectedMonth > 0) params.month = this.selectedMonth;
    if (this.selectedType) params.category = this.selectedType;
    if (this.searchKeyword.trim()) params.searchTerm = this.searchKeyword.trim();

    this.http.get<any>(`${this.api}/holidays/paged`, { params }).subscribe({
      next: (res) => {
        this.holidays = res.items || [];
        this.totalCount = res.totalCount || 0;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.holidays = [];
        this.totalCount = 0;
        this.cdr.markForCheck();
      }
    });
  }

  loadSummary(): void {
    const params: any = {};
    if (this.selectedYear > 0) params.year = this.selectedYear;
    if (this.selectedMonth > 0) params.month = this.selectedMonth;

    this.http.get<any>(`${this.api}/holidays/summary`, { params }).subscribe({
      next: (res) => {
        if (res) {
          this.summary = {
            totalDeclared: res.totalDeclared ?? res.TotalDeclared ?? 0,
            nationalHolidays: res.nationalHolidays ?? res.NationalHolidays ?? 0,
            festivals: res.festivals ?? res.Festivals ?? 0,
            academicRecess: res.academicRecess ?? res.AcademicRecess ?? 0
          };
          this.cdr.markForCheck();
        }
      },
      error: () => {
        // Summary stays gracefully at 0 on error
      }
    });
  }

  private refreshAllTenantHolidays(callback?: () => void): void {
    this.http.get<HolidayDto[]>(`${this.api}/holidays`, {
      params: { year: '0', activeOnly: 'false' }
    }).subscribe({
      next: (list) => {
        this.allTenantHolidays = list || [];
        if (this.showForm) {
          this.validateAllDuplicateTitles();
        }
        if (callback) callback();
        this.cdr.markForCheck();
      },
      error: () => {
        if (callback) callback();
      }
    });
  }

  onSortChange(sort: Sort): void {
    if (!sort.active || sort.direction === '') {
      this.sortBy = 'startDate';
      this.sortDescending = false;
    } else {
      this.sortBy = sort.active;
      this.sortDescending = sort.direction === 'desc';
    }
    this.pageIndex = 0;
    this.loadHolidays();
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadHolidays();
  }

  onFilterChange(): void {
    this.pageIndex = 0;
    this.selectedHolidayIds.clear();
    this.loadHolidays();
    this.loadSummary();
  }

  onSearch(): void {
    this.pageIndex = 0;
    this.loadHolidays();
  }

  clearSearch(): void {
    this.filterForm.patchValue({ searchKeyword: '' }, { emitEvent: true });
  }

  // ── Dynamic FormArray Multi-Row CRUD ───────────────────────────────

  private getDefaultRowDateStr(): string {
    const today = new Date();
    const yr = this.selectedYear > 0 ? this.selectedYear : today.getFullYear();
    const mo = String(this.selectedMonth > 0 ? this.selectedMonth : today.getMonth() + 1).padStart(2, '0');
    const dy = String(today.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${dy}`;
  }

  private nonBlankRequired(ctrl: AbstractControl) {
    const val = String(ctrl?.value ?? '').trim();
    return val.length > 0 ? null : { required: true };
  }

  private extractApiError(err: any, fallback: string): string {
    const body = err?.error;
    if (!body) return err?.message || fallback;
    if (typeof body === 'string' && body.trim()) return body.trim();
    if (body.message) return body.message;
    if (body.errors && typeof body.errors === 'object') {
      const msgs = Object.values(body.errors)
        .flat()
        .filter((m): m is string => typeof m === 'string' && !!m.trim());
      if (msgs.length > 0) return msgs.join(' | ');
    }
    if (body.title) return body.title;
    return fallback;
  }

  private createHolidayRowGroup(seed?: Partial<HolidayDto>): FormGroup {
    const defaultDate = this.getDefaultRowDateStr();
    const start = seed?.startDate ? String(seed.startDate).split('T')[0] : defaultDate;
    const end = seed?.endDate ? String(seed.endDate).split('T')[0] : start;
    const lastCategory = this.holidayRowsArray.length > 0
      ? String(this.holidayRowsArray.at(this.holidayRowsArray.length - 1).get('holidayType')?.value || '').trim()
      : '';
    const defaultCategory = seed?.holidayType ?? (lastCategory || this.activeCategories[0]?.name || '');

    return this.fb.group({
      id: new FormControl<string | null>(seed?.id ?? null),
      title: new FormControl<string>(seed?.title ?? '', [
        (c) => this.nonBlankRequired(c),
        Validators.maxLength(120)
      ]),
      holidayType: new FormControl<string>(defaultCategory, [(c) => this.nonBlankRequired(c)]),
      startDate: new FormControl<string>(start, [Validators.required]),
      endDate: new FormControl<string>(end, [Validators.required]),
      description: new FormControl<string>(seed?.description ?? ''),
      isActive: new FormControl<boolean>(seed?.isActive ?? true)
    });
  }

  openAddForm(): void {
    this.formMode = 'multi-add';
    this.deletedRowIds = [];
    this.holidayRowsArray.clear();
    this.holidayRowsArray.push(this.createHolidayRowGroup());
    this.showForm = true;
    this.validateAllDuplicateTitles();
    this.refreshAllTenantHolidays();
    this.scrollToTopAnimated();
    this.cdr.markForCheck();
  }

  openBulkEditExisting(): void {
    this.loading = true;
    this.cdr.markForCheck();

    this.refreshAllTenantHolidays(() => {
      this.loading = false;
      const targetYear = this.selectedYear;
      const matching = this.allTenantHolidays.filter(h => {
        if (targetYear > 0) {
          const sy = this.extractYear(h.startDate);
          const ey = this.extractYear(h.endDate);
          if (sy !== targetYear && ey !== targetYear) return false;
        }
        return true;
      });

      this.formMode = 'bulk-edit';
      this.deletedRowIds = [];
      this.holidayRowsArray.clear();

      if (matching.length > 0) {
        for (const h of matching) {
          this.holidayRowsArray.push(this.createHolidayRowGroup(h));
        }
      } else {
        this.holidayRowsArray.push(this.createHolidayRowGroup());
      }

      this.showForm = true;
      this.validateAllDuplicateTitles();
      this.scrollToTopAnimated();
      this.cdr.markForCheck();
    });
  }

  editHoliday(item: HolidayDto): void {
    this.formMode = 'single-edit';
    this.deletedRowIds = [];
    this.holidayRowsArray.clear();
    this.holidayRowsArray.push(this.createHolidayRowGroup(item));
    this.showForm = true;
    this.validateAllDuplicateTitles();
    this.refreshAllTenantHolidays();
    this.scrollToTopAnimated();
    this.cdr.markForCheck();
  }

  addHolidayRow(): void {
    this.holidayRowsArray.push(this.createHolidayRowGroup());
    this.validateAllDuplicateTitles();
    this.cdr.markForCheck();
  }

  removeHolidayRow(index: number): void {
    const rowGroup = this.holidayRowsArray.at(index);
    const existingId = rowGroup?.get('id')?.value as string | null;
    if (existingId && !this.deletedRowIds.includes(existingId)) {
      this.deletedRowIds.push(existingId);
    }
    this.holidayRowsArray.removeAt(index);

    if (this.holidayRowsArray.length === 0 && this.deletedRowIds.length === 0) {
      this.holidayRowsArray.push(this.createHolidayRowGroup());
    }

    this.validateAllDuplicateTitles();
    this.cdr.markForCheck();
  }

  closeForm(): void {
    this.showForm = false;
    this.deletedRowIds = [];
    this.duplicateRowsCount = 0;
    this.holidayRowsArray.clear();
    this.cdr.markForCheck();
  }

  onRowStartDateChanged(index: number): void {
    const rowGroup = this.holidayRowsArray.at(index);
    if (!rowGroup) return;
    const start = String(rowGroup.get('startDate')?.value || '');
    const end = String(rowGroup.get('endDate')?.value || '');
    if (start && (!end || end < start)) {
      rowGroup.patchValue({ endDate: start }, { emitEvent: false });
    }
    this.validateRowDates(rowGroup);
    this.validateAllDuplicateTitles();
    this.cdr.markForCheck();
  }

  onRowEndDateChanged(index: number): void {
    const rowGroup = this.holidayRowsArray.at(index);
    if (!rowGroup) return;
    this.validateRowDates(rowGroup);
    this.validateAllDuplicateTitles();
    this.cdr.markForCheck();
  }

  onRowTitleOrDateChanged(_index: number): void {
    this.validateAllDuplicateTitles();
    this.cdr.markForCheck();
  }

  hasDuplicateError(index: number): boolean {
    const ctrl = this.holidayRowsArray.at(index)?.get('title');
    return !!(ctrl && ctrl.hasError('duplicateTitle'));
  }

  private normalizeTitle(raw: string | null | undefined): string {
    return String(raw || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  private extractYear(dateStr: string | null | undefined): number {
    const clean = String(dateStr || '').split('T')[0];
    const parts = clean.split('-');
    const yr = Number(parts[0]);
    return Number.isFinite(yr) && yr > 1900 ? yr : new Date().getFullYear();
  }

  private validateRowDates(rowGroup: AbstractControl): void {
    const startCtrl = rowGroup.get('startDate');
    const endCtrl = rowGroup.get('endDate');
    if (!startCtrl || !endCtrl) return;

    const start = String(startCtrl.value || '');
    const end = String(endCtrl.value || '');
    const currentErrors = { ...(endCtrl.errors || {}) };

    if (start && end && end < start) {
      currentErrors['endBeforeStart'] = true;
      endCtrl.setErrors(currentErrors);
    } else if (currentErrors['endBeforeStart']) {
      delete currentErrors['endBeforeStart'];
      endCtrl.setErrors(Object.keys(currentErrors).length ? currentErrors : null);
    }
  }

  private setTitleDuplicateError(ctrl: AbstractControl, message: string | null): void {
    const existing = { ...(ctrl.errors || {}) };
    if (message) {
      existing['duplicateTitle'] = true;
      existing['duplicateMessage'] = message;
      ctrl.setErrors(existing);
    } else if (existing['duplicateTitle'] || existing['duplicateMessage']) {
      delete existing['duplicateTitle'];
      delete existing['duplicateMessage'];
      ctrl.setErrors(Object.keys(existing).length ? existing : null);
    }
  }

  private validateAllDuplicateTitles(): void {
    const controls = this.holidayRowsArray.controls;
    const editingIds = new Set<string>(
      controls
        .map(g => g.get('id')?.value as string | null)
        .filter((id): id is string => !!id)
    );
    const deletedSet = new Set<string>(this.deletedRowIds);

    const seenInBatch = new Map<string, number>();
    let dupCount = 0;

    for (let i = 0; i < controls.length; i++) {
      const group = controls[i];
      const titleCtrl = group.get('title');
      if (!titleCtrl) continue;

      this.validateRowDates(group);
      const normTitle = this.normalizeTitle(titleCtrl.value);
      if (!normTitle) {
        this.setTitleDuplicateError(titleCtrl, null);
        continue;
      }

      const startYear = this.extractYear(group.get('startDate')?.value);
      const endYear = this.extractYear(group.get('endDate')?.value);
      const batchKey = `${normTitle}|${startYear}`;

      let dupMsg: string | null = null;
      if (seenInBatch.has(batchKey)) {
        const firstIdx = seenInBatch.get(batchKey)! + 1;
        dupMsg = `Duplicate holiday name (matches Row #${firstIdx} in ${startYear})`;
      } else {
        seenInBatch.set(batchKey, i);
        const dbMatch = this.allTenantHolidays.find(h => {
          if (editingIds.has(h.id) || deletedSet.has(h.id)) return false;
          if (this.normalizeTitle(h.title) !== normTitle) return false;
          const hStartYr = this.extractYear(h.startDate);
          const hEndYr = this.extractYear(h.endDate);
          return hStartYr === startYear || hEndYr === startYear || hStartYr === endYear || hEndYr === endYear;
        });

        if (dbMatch) {
          dupMsg = `Holiday "${String(titleCtrl.value).trim()}" already exists in ${this.extractYear(dbMatch.startDate)}`;
        }
      }

      this.setTitleDuplicateError(titleCtrl, dupMsg);
      if (dupMsg) dupCount++;
    }

    this.duplicateRowsCount = dupCount;
  }

  saveAllHolidays(): void {
    this.validateAllDuplicateTitles();
    this.bulkForm.markAllAsTouched();
    this.cdr.markForCheck();

    if (this.holidayRowsArray.length === 0 && this.deletedRowIds.length === 0) {
      this.confirmDialog.alert('No Rows to Save', 'Add at least one holiday row before saving.', 'warning');
      return;
    }

    if (this.duplicateRowsCount > 0) {
      const dupMessages: string[] = [];
      this.holidayRowsArray.controls.forEach((ctrl, idx) => {
        const msg = ctrl.get('title')?.getError('duplicateMessage');
        if (msg) dupMessages.push(`Row #${idx + 1}: ${msg}`);
      });
      this.confirmDialog.alert(
        'Duplicate Holiday Name Found',
        dupMessages.join(' | '),
        'warning'
      );
      return;
    }

    if (this.bulkForm.invalid) {
      this.confirmDialog.alert(
        'Incomplete Holiday Details',
        'Please ensure every holiday row has a valid Title, Category, Start Date, and End Date (on or after Start Date).',
        'warning'
      );
      return;
    }

    const payload = {
      items: this.holidayRowsArray.controls.map(g => ({
        id: g.get('id')?.value || null,
        title: String(g.get('title')?.value || '').trim(),
        startDate: g.get('startDate')?.value,
        endDate: g.get('endDate')?.value,
        holidayType: String(g.get('holidayType')?.value || '').trim(),
        description: String(g.get('description')?.value || '').trim() || null,
        isActive: !!g.get('isActive')?.value
      })),
      deletedIds: this.deletedRowIds
    };

    this.loading = true;
    this.cdr.markForCheck();

    this.http.post<any>(`${this.api}/holidays/bulk-save`, payload).subscribe({
      next: (res) => {
        this.loading = false;
        this.selectedHolidayIds.clear();
        this.closeForm();
        this.loadHolidays();
        this.loadSummary();
        this.refreshAllTenantHolidays();
        window.dispatchEvent(new CustomEvent('imserp-holidays-updated'));
        this.confirmDialog.alert(
          'Holidays Saved',
          res?.message || 'Holiday calendar updated successfully.',
          'success'
        );
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Save Failed',
          this.extractApiError(err, 'Failed to save holiday rows.'),
          'danger'
        );
      }
    });
  }

  // ── Table Selection & Delete CRUD ──────────────────────────────────

  isAllPageSelected(): boolean {
    return this.holidays.length > 0 && this.holidays.every(h => this.selectedHolidayIds.has(h.id));
  }

  isSomePageSelected(): boolean {
    const selectedOnPage = this.holidays.filter(h => this.selectedHolidayIds.has(h.id)).length;
    return selectedOnPage > 0 && selectedOnPage < this.holidays.length;
  }

  toggleSelectAllOnPage(checked: boolean): void {
    for (const h of this.holidays) {
      if (checked) {
        this.selectedHolidayIds.add(h.id);
      } else {
        this.selectedHolidayIds.delete(h.id);
      }
    }
    this.cdr.markForCheck();
  }

  toggleRowSelection(id: string, checked: boolean): void {
    if (checked) {
      this.selectedHolidayIds.add(id);
    } else {
      this.selectedHolidayIds.delete(id);
    }
    this.cdr.markForCheck();
  }

  deleteSelectedHolidays(): void {
    const ids = Array.from(this.selectedHolidayIds);
    if (ids.length === 0) return;

    this.confirmDialog
      .danger(
        'Delete Selected Holidays',
        `Are you sure you want to delete ${ids.length} selected holiday(s)? This will update faculty attendance and calendar counters.`,
        'Delete Selected'
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.loading = true;
        this.cdr.markForCheck();

        this.http.post<any>(`${this.api}/holidays/bulk-delete`, { ids }).subscribe({
          next: (res) => {
            this.selectedHolidayIds.clear();
            this.loadHolidays();
            this.loadSummary();
            this.refreshAllTenantHolidays();
            window.dispatchEvent(new CustomEvent('imserp-holidays-updated'));
            this.confirmDialog.alert('Deleted', res?.message || 'Selected holidays deleted.', 'success');
          },
          error: (err) => {
            this.loading = false;
            this.cdr.markForCheck();
            this.confirmDialog.alert('Error', this.extractApiError(err, 'Unable to delete selected holidays.'), 'danger');
          }
        });
      });
  }

  deleteHoliday(item: HolidayDto): void {
    this.confirmDialog
      .danger(
        'Delete Holiday',
        `Are you sure you want to delete "${item.title}"? This will affect monthly faculty attendance and holiday counters.`,
        'Delete'
      )
      .subscribe((confirmed) => {
        if (confirmed) {
          this.loading = true;
          this.cdr.markForCheck();
          this.http.delete(`${this.api}/holidays/${item.id}`).subscribe({
            next: () => {
              this.selectedHolidayIds.delete(item.id);
              this.loadHolidays();
              this.loadSummary();
              this.refreshAllTenantHolidays();
              window.dispatchEvent(new CustomEvent('imserp-holidays-updated'));
              this.confirmDialog.alert('Deleted', 'Holiday removed from calendar.', 'success');
            },
            error: () => {
              this.loading = false;
              this.cdr.markForCheck();
              this.confirmDialog.alert('Error', 'Unable to delete holiday.', 'danger');
            }
          });
        }
      });
  }

  private scrollToTopAnimated(): void {
    setTimeout(() => {
      const formEl = this.holidayFormCard?.nativeElement;
      const scrollContainer =
        (this.hostEl.nativeElement.closest('mat-sidenav-content') as HTMLElement | null) ||
        (this.hostEl.nativeElement.closest('.main-content') as HTMLElement | null) ||
        (document.querySelector('mat-sidenav-content') as HTMLElement | null) ||
        (document.querySelector('.main-content') as HTMLElement | null);

      if (scrollContainer && scrollContainer.scrollTop > 0) {
        scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (formEl && typeof formEl.scrollIntoView === 'function') {
        formEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 30);
  }

  // ── Timezone-Safe Calendar Date Formatting ─────────────────────────

  private parseCalendarDate(dateStr: string): Date {
    const raw = String(dateStr || '').split('T')[0];
    const [y, m, d] = raw.split('-').map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d, 12, 0, 0);
    }
    return new Date(dateStr);
  }

  formatDayNum(dateStr: string): string {
    const d = this.parseCalendarDate(dateStr);
    return String(d.getDate()).padStart(2, '0');
  }

  formatMonthYear(dateStr: string): string {
    const d = this.parseCalendarDate(dateStr);
    return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', year: 'numeric' });
  }

  formatDayName(dateStr: string): string {
    const d = this.parseCalendarDate(dateStr);
    return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  }

  formatShortDate(dateStr: string): string {
    const d = this.parseCalendarDate(dateStr);
    return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
  }

  calculateDuration(startStr: string, endStr: string): string {
    const s = this.parseCalendarDate(startStr);
    const e = this.parseCalendarDate(endStr);
    const diffTime = Math.abs(e.getTime() - s.getTime());
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays === 1 ? '1 Day' : `${diffDays} Days`;
  }
}
