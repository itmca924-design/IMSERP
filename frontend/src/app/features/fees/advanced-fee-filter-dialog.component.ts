import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { SchoolClassDto } from '../../core/services/school.service';
import { BatchDto } from '../../core/services/batches.service';

export interface AdvancedFeeFilterResult {
  searchTerm: string;
  rollNumber: string;
  billingCycle: string;
  month: number | null;
  year: number | null;
  status: string;
  classId: string;
  sectionId: string;
  batchId: string;
  dueFrom?: string | null;
  dueTo?: string | null;
  tillCurrentMonth?: boolean;
}

export interface AdvancedFeeFilterDialogData {
  current: AdvancedFeeFilterResult;
  hasSchoolModule: boolean;
  hasCoachingModule: boolean;
  schoolClasses: SchoolClassDto[];
  batches: BatchDto[];
}

@Component({
  selector: 'app-advanced-fee-filter-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatDatepickerModule,
    MatNativeDateModule
  ],
  template: `
    <div class="adv-filter-dialog">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>manage_search</mat-icon>
          </div>
          <div class="header-text">
            <h2 class="main-title">Advanced Invoice Filter &amp; Search</h2>
            <p class="subtitle">Filter by Roll No, Name, Class + Section, Billing Cycle, Month or Year • Press <strong>Enter</strong> to apply</p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="onCancel()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <form [formGroup]="filterForm" (ngSubmit)="onApply()">
        <mat-dialog-content class="dialog-body">
          <div class="filter-grid">
            <!-- Student Name / Mobile / Invoice No -->
            <mat-form-field appearance="outline" class="span-2-desktop">
              <mat-label>Student Name, Guardian, Mobile or Invoice No</mat-label>
              <mat-icon matPrefix>person_search</mat-icon>
              <input matInput formControlName="searchTerm" placeholder="e.g. Jyotsna, 9170..., INV-202611H..." />
            </mat-form-field>

            <!-- Dedicated Roll Number -->
            <mat-form-field appearance="outline">
              <mat-label>Roll Number</mat-label>
              <mat-icon matPrefix>badge</mat-icon>
              <input matInput formControlName="rollNumber" placeholder="e.g. 12, CH2026-041" />
            </mat-form-field>

            <!-- Billing Cycle -->
            <mat-form-field appearance="outline">
              <mat-label>Billing Cycle</mat-label>
              <mat-icon matPrefix>autorenew</mat-icon>
              <mat-select formControlName="billingCycle">
                <mat-option value="">All Billing Cycles</mat-option>
                <mat-option value="monthly">Monthly (1 Month)</mat-option>
                <mat-option value="quarterly">Quarterly (3 Months)</mat-option>
                <mat-option value="halfyearly">Half-Yearly (6 Months)</mat-option>
                <mat-option value="yearly">Yearly (12 Months)</mat-option>
              </mat-select>
            </mat-form-field>

            <!-- Month -->
            <mat-form-field appearance="outline">
              <mat-label>Billing Month</mat-label>
              <mat-icon matPrefix>calendar_month</mat-icon>
              <mat-select formControlName="month">
                <mat-option [value]="null">All Months</mat-option>
                @for (m of months; track m.value) {
                  <mat-option [value]="m.value">{{ m.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- Year -->
            <mat-form-field appearance="outline">
              <mat-label>Year</mat-label>
              <mat-icon matPrefix>event</mat-icon>
              <mat-select formControlName="year">
                <mat-option [value]="null">All Years</mat-option>
                @for (y of years; track y) {
                  <mat-option [value]="y">{{ y }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- School Class + Section Cascade -->
            @if (data.hasSchoolModule) {
              <mat-form-field appearance="outline">
                <mat-label>Academic Class</mat-label>
                <mat-icon matPrefix>school</mat-icon>
                <mat-select formControlName="classId" (selectionChange)="onClassChange($event.value)">
                  <mat-option value="">All Classes</mat-option>
                  @for (c of data.schoolClasses; track c.id) {
                    <mat-option [value]="c.id">{{ c.name }}{{ c.code ? ' (' + c.code + ')' : '' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Section</mat-label>
                <mat-icon matPrefix>meeting_room</mat-icon>
                <mat-select formControlName="sectionId">
                  <mat-option value="">All Sections</mat-option>
                  @for (sec of availableSections; track sec.id) {
                    <mat-option [value]="sec.id">Section {{ sec.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Coaching Batch (Strictly Hidden if Tenant Has No Coaching Module) -->
            @if (data.hasCoachingModule) {
              <mat-form-field appearance="outline">
                <mat-label>Coaching Batch</mat-label>
                <mat-icon matPrefix>groups</mat-icon>
                <mat-select formControlName="batchId">
                  <mat-option value="">All Coaching Batches</mat-option>
                  @for (b of filteredBatches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}{{ b.className ? ' [' + b.className + ']' : '' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Invoice Status -->
            <mat-form-field appearance="outline">
              <mat-label>Invoice Status</mat-label>
              <mat-icon matPrefix>fact_check</mat-icon>
              <mat-select formControlName="status">
                <mat-option value="">All Statuses</mat-option>
                <mat-option value="Pending">Pending</mat-option>
                <mat-option value="Partial">Partial Dues</mat-option>
                <mat-option value="Overdue">Overdue Dues</mat-option>
                <mat-option value="Paid">Fully Paid</mat-option>
                <mat-option value="Cancelled">Cancelled</mat-option>
              </mat-select>
            </mat-form-field>

            <!-- Billing Period Date Range (From - To) -->
            <mat-form-field appearance="outline">
              <mat-label>Due From Date</mat-label>
              <input matInput [matDatepicker]="advFromPicker" formControlName="dueFromDate" placeholder="DD/MM/YYYY" (click)="advFromPicker.open()" />
              <mat-datepicker-toggle matIconSuffix [for]="advFromPicker"></mat-datepicker-toggle>
              <mat-datepicker #advFromPicker></mat-datepicker>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Due To Date</mat-label>
              <input matInput [matDatepicker]="advToPicker" formControlName="dueToDate" placeholder="DD/MM/YYYY" (click)="advToPicker.open()" />
              <mat-datepicker-toggle matIconSuffix [for]="advToPicker"></mat-datepicker-toggle>
              <mat-datepicker #advToPicker></mat-datepicker>
            </mat-form-field>
          </div>
        </mat-dialog-content>

        <mat-dialog-actions align="end" class="dialog-footer">
          <button type="button" mat-stroked-button (click)="onReset()" class="reset-btn">
            <mat-icon>filter_alt_off</mat-icon>
            <span>Reset All</span>
          </button>
          <span class="spacer"></span>
          <button type="button" mat-button (click)="onCancel()">Cancel</button>
          <button type="submit" mat-flat-button color="primary" class="apply-btn">
            <mat-icon>search</mat-icon>
            <span>Apply &amp; Search</span>
          </button>
        </mat-dialog-actions>
      </form>
    </div>
  `,
  styles: [`
    .adv-filter-dialog {
      display: flex;
      flex-direction: column;
      width: 100%;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;

      .header-left {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .header-icon-box {
        width: 42px;
        height: 42px;
        border-radius: 10px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      }

      .main-title {
        margin: 0;
        font-size: 1.08rem;
        font-weight: 700;
        color: #1e3a8a;
        line-height: 1.25;
      }

      .subtitle {
        margin: 2px 0 0;
        font-size: 0.78rem;
        color: #3b82f6;

        strong {
          color: #1e40af;
        }
      }

      .close-btn {
        color: #64748b;
        &:hover { color: #1e293b; }
      }
    }

    .dialog-body {
      padding: 18px 20px 8px !important;
      max-height: 70vh;
      overflow-y: auto;
    }

    .filter-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;

      .span-2-desktop {
        grid-column: span 2;
      }

      @media (max-width: 820px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        .span-2-desktop { grid-column: span 2; }
      }

      @media (max-width: 560px) {
        grid-template-columns: 1fr;
        .span-2-desktop { grid-column: span 1; }
      }
    }

    .dialog-footer {
      padding: 12px 20px !important;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;

      .spacer {
        flex: 1 1 auto;
      }

      .apply-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
      }

      .reset-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
    }
  `]
})
export class AdvancedFeeFilterDialogComponent implements OnInit {
  filterForm!: FormGroup;
  availableSections: Array<{ id: string; name: string }> = [];
  filteredBatches: BatchDto[] = [];

  readonly months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];

  readonly years: number[] = [];

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<AdvancedFeeFilterDialogComponent, AdvancedFeeFilterResult | null>,
    @Inject(MAT_DIALOG_DATA) public data: AdvancedFeeFilterDialogData
  ) {
    const curYear = new Date().getFullYear();
    for (let y = curYear - 2; y <= curYear + 2; y++) {
      this.years.push(y);
    }
  }

  private toPickerDate(iso?: string | null): Date | null {
    if (!iso) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  }

  private toIstIsoDate(d?: Date | null): string | null {
    if (!d || isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  ngOnInit(): void {
    const cur = this.data.current;
    this.filterForm = this.fb.group({
      searchTerm: [cur.searchTerm || ''],
      rollNumber: [cur.rollNumber || ''],
      billingCycle: [cur.billingCycle || ''],
      month: [cur.month ?? null],
      year: [cur.year ?? null],
      status: [cur.status || ''],
      classId: [cur.classId || ''],
      sectionId: [cur.sectionId || ''],
      batchId: [cur.batchId || ''],
      dueFromDate: [this.toPickerDate(cur.dueFrom)],
      dueToDate: [this.toPickerDate(cur.dueTo)]
    });

    this.syncCascadeLists(cur.classId || '');
  }

  onClassChange(classId: string): void {
    this.filterForm.patchValue({ sectionId: '' });
    if (this.data.hasCoachingModule) {
      const currentBatchId = this.filterForm.get('batchId')?.value;
      if (currentBatchId && classId) {
        const b = this.data.batches.find(x => x.id === currentBatchId);
        if (b && b.classId !== classId) {
          this.filterForm.patchValue({ batchId: '' });
        }
      }
    }
    this.syncCascadeLists(classId);
  }

  private syncCascadeLists(classId: string): void {
    if (classId) {
      const cls = this.data.schoolClasses.find(c => c.id === classId);
      this.availableSections = (cls?.sections || []).map((s: any) => ({ id: s.id, name: s.name }));
      this.filteredBatches = this.data.batches.filter(b => b.classId === classId);
    } else {
      this.availableSections = [];
      this.filteredBatches = [...this.data.batches];
    }
  }

  onReset(): void {
    this.filterForm.reset({
      searchTerm: '',
      rollNumber: '',
      billingCycle: '',
      month: null,
      year: null,
      status: '',
      classId: '',
      sectionId: '',
      batchId: '',
      dueFromDate: null,
      dueToDate: null
    });
    this.syncCascadeLists('');
  }

  onApply(): void {
    const v = this.filterForm.getRawValue();
    const dueFrom = this.toIstIsoDate(v.dueFromDate);
    const dueTo = this.toIstIsoDate(v.dueToDate);
    const hasExplicitRangeOrMonth = !!(dueFrom || dueTo || v.month || v.year);
    this.dialogRef.close({
      searchTerm: (v.searchTerm || '').trim(),
      rollNumber: (v.rollNumber || '').trim(),
      billingCycle: v.billingCycle || '',
      month: v.month ? Number(v.month) : null,
      year: v.year ? Number(v.year) : null,
      status: v.status || '',
      classId: v.classId || '',
      sectionId: v.sectionId || '',
      batchId: this.data.hasCoachingModule ? (v.batchId || '') : '',
      dueFrom,
      dueTo,
      tillCurrentMonth: hasExplicitRangeOrMonth ? false : (this.data.current.tillCurrentMonth ?? true)
    });
  }

  onCancel(): void {
    this.dialogRef.close(null);
  }
}
