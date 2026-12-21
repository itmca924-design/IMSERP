import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { BiometricDeviceDto, BiometricDevicesService } from '../../core/services/biometric-devices.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface BiometricBackfillDialogData {
  device: BiometricDeviceDto;
}

@Component({
  selector: 'app-biometric-backfill-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule
  ],
  template: `
    <div class="bfd-dialog">
      <div class="bfd-header">
        <div class="bfd-header-left">
          <div class="bfd-icon-box">
            <mat-icon>history</mat-icon>
          </div>
          <div>
            <h2 class="bfd-title">Historical Date-Range Punch Sync</h2>
            <p class="bfd-subtitle">
              Pull missed attendance punches for <strong>{{ data.device.name }}</strong>
              @if (data.device.serialNumber) { · Serial: <strong>{{ data.device.serialNumber }}</strong> }
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="bfd-close-btn" (click)="close()" [disabled]="submitting" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <form [formGroup]="form" (ngSubmit)="submit()" class="bfd-body">
        <div class="bfd-info-banner">
          <mat-icon>verified_user</mat-icon>
          <span>
            Duplicate punches already marked as <strong>Processed</strong> are skipped automatically by the server, while old unmapped or offline punches are safely recovered without affecting daily 5-second sync.
          </span>
        </div>

        <div class="bfd-presets">
          <span class="bfd-preset-label">Quick Range:</span>
          <button type="button" class="bfd-preset-pill" (click)="applyPreset('thisMonth')">This Month</button>
          <button type="button" class="bfd-preset-pill" (click)="applyPreset('lastMonth')">Last Month</button>
          <button type="button" class="bfd-preset-pill" (click)="applyPreset('last2Months')">Last 2 Months</button>
          <button type="button" class="bfd-preset-pill" (click)="applyPreset('last3Months')">Last 3 Months</button>
          <button type="button" class="bfd-preset-pill" (click)="applyPreset('last30Days')">Last 30 Days</button>
        </div>

        <div class="bfd-date-grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>From Date (IST)</mat-label>
            <input matInput type="date" formControlName="fromDate" [max]="istToday" />
            <mat-icon matIconPrefix>event</mat-icon>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>To Date (IST)</mat-label>
            <input matInput type="date" formControlName="toDate" [max]="istToday" />
            <mat-icon matIconPrefix>event_available</mat-icon>
          </mat-form-field>
        </div>

        @if (rangeValidationError) {
          <div class="bfd-error-box">
            <mat-icon>error_outline</mat-icon>
            <span>{{ rangeValidationError }}</span>
          </div>
        } @else if (selectedDaysCount > 0) {
          <div class="bfd-summary-chip">
            <mat-icon>date_range</mat-icon>
            <span>Selected window: <strong>{{ selectedDaysCount }} day(s)</strong> (up to 185 days allowed per batch)</span>
          </div>
        }

        <div class="bfd-note">
          <mat-icon>laptop_windows</mat-icon>
          <span>
            After queueing, your running <strong>Windows Biometric Sync Bridge</strong> on the local PC picks up this date range automatically on its next 15-second heartbeat.
          </span>
        </div>

        <div class="bfd-actions">
          <button type="button" mat-stroked-button class="bfd-cancel-btn" (click)="close()" [disabled]="submitting">
            Cancel
          </button>
          <button type="submit" color="primary" matButton="filled" class="bfd-submit-btn"
            [disabled]="submitting || form.invalid || !!rangeValidationError">
            <mat-icon>{{ submitting ? 'hourglass_empty' : 'cloud_sync' }}</mat-icon>
            <span>{{ submitting ? 'Queueing Sync...' : 'Start Past Date Sync' }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .bfd-dialog {
      display: flex;
      flex-direction: column;
      background: #ffffff;
    }
    .bfd-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 18px 22px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .bfd-header-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .bfd-icon-box {
      width: 44px;
      height: 44px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #2563eb;
      color: #ffffff;
      border-radius: 10px;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .bfd-title {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }
    .bfd-subtitle {
      margin: 2px 0 0;
      font-size: 0.82rem;
      color: #3b82f6;
      line-height: 1.35;
    }
    .bfd-subtitle strong {
      color: #1e40af;
    }
    .bfd-close-btn {
      color: #64748b;
      flex-shrink: 0;
    }
    .bfd-close-btn:hover {
      color: #1e293b;
    }
    .bfd-body {
      padding: 20px 22px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .bfd-info-banner {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      border-radius: 8px;
      color: #0369a1;
      font-size: 0.81rem;
      line-height: 1.45;
    }
    .bfd-info-banner mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #0284c7;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .bfd-presets {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .bfd-preset-label {
      font-size: 0.78rem;
      font-weight: 700;
      color: #475569;
      margin-right: 2px;
    }
    .bfd-preset-pill {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 0.76rem;
      font-weight: 700;
      padding: 5px 11px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .bfd-preset-pill:hover {
      border-color: #2563eb;
      background: #eff6ff;
      color: #1d4ed8;
    }
    .bfd-date-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .bfd-error-box {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 9px 12px;
      border-radius: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 0.82rem;
      font-weight: 600;
    }
    .bfd-summary-chip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 8px;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      font-size: 0.81rem;
    }
    .bfd-summary-chip mat-icon, .bfd-error-box mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      flex-shrink: 0;
    }
    .bfd-note {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      color: #475569;
      font-size: 0.79rem;
      line-height: 1.45;
    }
    .bfd-note mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #2563eb;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .bfd-actions {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      padding-top: 4px;
    }
    .bfd-cancel-btn {
      border-radius: 999px !important;
      height: 40px !important;
      padding: 0 18px !important;
    }
    .bfd-submit-btn {
      border-radius: 999px !important;
      font-weight: 700 !important;
      height: 40px !important;
      padding: 0 20px !important;
    }
    @media (max-width: 600px) {
      .bfd-date-grid {
        grid-template-columns: 1fr;
      }
      .bfd-actions {
        flex-direction: column-reverse;
        align-items: stretch;
      }
      .bfd-cancel-btn, .bfd-submit-btn {
        width: 100%;
      }
    }
  `]
})
export class BiometricBackfillDialogComponent {
  readonly istToday = this.computeIstTodayStr();
  submitting = false;

  form = new FormGroup({
    fromDate: new FormControl<string>(this.firstDayOfCurrentMonthStr(), {
      nonNullable: true,
      validators: [Validators.required]
    }),
    toDate: new FormControl<string>(this.istToday, {
      nonNullable: true,
      validators: [Validators.required]
    })
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: BiometricBackfillDialogData,
    private dialogRef: MatDialogRef<BiometricBackfillDialogComponent>,
    private biometricService: BiometricDevicesService,
    private confirmDialog: ConfirmDialogService
  ) {}

  private computeIstDate(baseUtc = new Date()): Date {
    const istParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(baseUtc);
    const [y, m, d] = istParts.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  private formatYmd(dt: Date): string {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private computeIstTodayStr(): string {
    return this.formatYmd(this.computeIstDate());
  }

  private firstDayOfCurrentMonthStr(): string {
    const t = this.computeIstDate();
    return this.formatYmd(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)));
  }

  applyPreset(preset: 'thisMonth' | 'lastMonth' | 'last2Months' | 'last3Months' | 'last30Days'): void {
    const today = this.computeIstDate();
    const y = today.getUTCFullYear();
    const m = today.getUTCMonth();

    let from: Date;
    let to: Date = today;

    if (preset === 'thisMonth') {
      from = new Date(Date.UTC(y, m, 1));
    } else if (preset === 'lastMonth') {
      from = new Date(Date.UTC(y, m - 1, 1));
      to = new Date(Date.UTC(y, m, 0));
    } else if (preset === 'last2Months') {
      from = new Date(Date.UTC(y, m - 2, 1));
    } else if (preset === 'last3Months') {
      from = new Date(Date.UTC(y, m - 3, 1));
    } else {
      from = new Date(Date.UTC(y, m, today.getUTCDate() - 29));
    }

    this.form.patchValue({
      fromDate: this.formatYmd(from),
      toDate: this.formatYmd(to)
    });
  }

  get selectedDaysCount(): number {
    const f = this.form.controls.fromDate.value;
    const t = this.form.controls.toDate.value;
    if (!f || !t) return 0;
    const ms = Date.parse(`${t}T00:00:00Z`) - Date.parse(`${f}T00:00:00Z`);
    if (Number.isNaN(ms) || ms < 0) return 0;
    return Math.floor(ms / 86400000) + 1;
  }

  get rangeValidationError(): string | null {
    const f = this.form.controls.fromDate.value;
    const t = this.form.controls.toDate.value;
    if (!f || !t) return 'Please select both From Date and To Date.';
    if (f > t) return 'From Date cannot be later than To Date.';
    if (t > this.istToday) return 'To Date cannot be in the future.';
    if (this.selectedDaysCount > 185) {
      return `Selected range spans ${this.selectedDaysCount} days. Please limit each batch to 185 days (~6 months).`;
    }
    return null;
  }

  close(): void {
    this.dialogRef.close();
  }

  submit(): void {
    if (this.submitting || this.form.invalid || this.rangeValidationError) return;
    this.submitting = true;
    const fromDate = this.form.controls.fromDate.value;
    const toDate = this.form.controls.toDate.value;

    this.biometricService.requestBackfillSync(this.data.device.id, { fromDate, toDate }).subscribe({
      next: updatedDevice => {
        this.submitting = false;
        this.dialogRef.close(updatedDevice);
      },
      error: err => {
        this.submitting = false;
        this.confirmDialog.alert(
          'Backfill Request Failed',
          err?.error?.message || 'Could not queue historical date-range sync.',
          'danger'
        );
      }
    });
  }
}
