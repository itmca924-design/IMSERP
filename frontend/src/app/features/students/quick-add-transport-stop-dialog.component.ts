import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TransportService, TransportRouteStopDto } from '../../core/services/transport.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface QuickAddStopDialogData {
  routeId: string;
  routeLabel: string;
  nextOrder: number;
}

@Component({
  selector: 'app-quick-add-transport-stop-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="stop-dialog">
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon">
            <mat-icon>add_location_alt</mat-icon>
          </div>
          <div class="header-text">
            <h2 class="dialog-title">Quick Add Transport Stop</h2>
            <p class="dialog-subtitle">Route: <strong>{{ data.routeLabel }}</strong></p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="dialogRef.close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="dialog-body">
          <div class="form-grid">
            <mat-form-field appearance="outline" class="full-span" subscriptSizing="dynamic">
              <mat-label>Stop / Village Name *</mat-label>
              <mat-icon matPrefix>place</mat-icon>
              <input matInput formControlName="stopName" placeholder="e.g. Giddha Chowk, Pokhraira" autofocus />
              @if (form.get('stopName')?.hasError('required') && form.get('stopName')?.touched) {
                <mat-error>Stop name is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Monthly Fare (₹) *</mat-label>
              <mat-icon matPrefix>currency_rupee</mat-icon>
              <input matInput type="number" formControlName="monthlyFare" min="0" placeholder="e.g. 550" />
              @if (form.get('monthlyFare')?.hasError('required') && form.get('monthlyFare')?.touched) {
                <mat-error>Monthly fare is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Stop Order</mat-label>
              <mat-icon matPrefix>format_list_numbered</mat-icon>
              <input matInput type="number" formControlName="stopOrder" min="1" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Pickup Time (Optional)</mat-label>
              <mat-icon matPrefix>schedule</mat-icon>
              <input matInput type="time" formControlName="pickupTime" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Drop Time (Optional)</mat-label>
              <mat-icon matPrefix>schedule</mat-icon>
              <input matInput type="time" formControlName="dropTime" />
            </mat-form-field>

            <mat-form-field appearance="outline" class="full-span" subscriptSizing="dynamic">
              <mat-label>Landmark (Optional)</mat-label>
              <mat-icon matPrefix>flag</mat-icon>
              <input matInput formControlName="landmark" placeholder="e.g. Near Shiv Mandir / Main Road" />
            </mat-form-field>
          </div>
        </div>

        <div class="dialog-actions">
          <button mat-stroked-button type="button" (click)="dialogRef.close()" [disabled]="saving">Cancel</button>
          <button mat-flat-button color="primary" type="submit" [disabled]="saving || form.invalid">
            <span class="button-content">
              @if (saving) {
                <mat-spinner diameter="18"></mat-spinner>
                <span>Saving...</span>
              } @else {
                <mat-icon>check_circle</mat-icon>
                <span>Add &amp; Select Stop</span>
              }
            </span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .stop-dialog {
      display: flex;
      flex-direction: column;
      background: #ffffff;
    }
    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 18px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .header-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .dialog-title {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }
    .dialog-subtitle {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
      strong {
        color: #1e40af;
      }
    }
    .close-btn {
      color: #64748b;
      &:hover {
        color: #1e293b;
      }
    }
    .dialog-body {
      padding: 18px;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .full-span {
      grid-column: span 2;
    }
    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding: 12px 18px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .button-content {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    @media (max-width: 600px) {
      .form-grid {
        grid-template-columns: 1fr;
      }
      .full-span {
        grid-column: span 1;
      }
    }
  `]
})
export class QuickAddTransportStopDialogComponent {
  form: FormGroup;
  saving = false;

  constructor(
    private fb: FormBuilder,
    private transportService: TransportService,
    private confirmDialog: ConfirmDialogService,
    public dialogRef: MatDialogRef<QuickAddTransportStopDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: QuickAddStopDialogData
  ) {
    this.form = this.fb.group({
      stopName: ['', [Validators.required]],
      monthlyFare: [500, [Validators.required, Validators.min(0)]],
      stopOrder: [data.nextOrder || 1, [Validators.min(1)]],
      pickupTime: [''],
      dropTime: [''],
      landmark: ['']
    });
  }

  private toDisplay12h(time24?: string | null): string | undefined {
    const raw = (time24 || '').trim();
    if (!raw) return undefined;
    if (/(AM|PM)$/i.test(raw)) return raw.toUpperCase();
    const match = raw.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return raw;
    let hh = parseInt(match[1], 10);
    const mm = match[2];
    const period = hh >= 12 ? 'PM' : 'AM';
    hh = hh % 12;
    if (hh === 0) hh = 12;
    return `${hh.toString().padStart(2, '0')}:${mm} ${period}`;
  }

  save(): void {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.value;
    this.saving = true;
    this.transportService.createStop(this.data.routeId, {
      stopName: String(v.stopName || '').trim(),
      monthlyFare: Number(v.monthlyFare) || 0,
      stopOrder: Number(v.stopOrder) || 1,
      pickupTime: this.toDisplay12h(v.pickupTime),
      dropTime: this.toDisplay12h(v.dropTime),
      landmark: v.landmark ? String(v.landmark).trim() : undefined
    }).subscribe({
      next: (created: TransportRouteStopDto) => {
        this.saving = false;
        this.dialogRef.close(created);
      },
      error: (err) => {
        this.saving = false;
        this.confirmDialog.alert(
          'Could Not Add Stop',
          err?.error?.message || 'Failed to add stop to the selected route. Please try again.'
        );
      }
    });
  }
}
