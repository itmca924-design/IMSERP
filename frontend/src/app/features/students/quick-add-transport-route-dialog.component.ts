import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  TransportService,
  TransportRouteDto
} from '../../core/services/transport.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

@Component({
  selector: 'app-quick-add-transport-route-dialog',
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
    <div class="route-dialog">
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon"><mat-icon>add_road</mat-icon></div>
          <div>
            <h2>Quick Add Transport Route</h2>
            <p>Create and select a route for this student.</p>
          </div>
        </div>
        <button mat-icon-button type="button" (click)="dialogRef.close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="dialog-body">
          <div class="form-grid">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Route Code *</mat-label>
              <input matInput formControlName="routeCode" placeholder="e.g. R-01">
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Route Name *</mat-label>
              <input matInput formControlName="routeName" placeholder="e.g. City Center">
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Origin Point</mat-label>
              <input matInput formControlName="startPoint">
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Destination Point</mat-label>
              <input matInput formControlName="endPoint" placeholder="Campus">
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Morning Departure</mat-label>
              <input matInput formControlName="morningDepartureTime" placeholder="07:00 AM">
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Evening Departure</mat-label>
              <input matInput formControlName="eveningDepartureTime" placeholder="03:30 PM">
            </mat-form-field>
            <mat-form-field appearance="outline" class="full-span" subscriptSizing="dynamic">
              <mat-label>Route Description</mat-label>
              <input matInput formControlName="description">
            </mat-form-field>
          </div>
        </div>
        <div class="dialog-actions">
          <button mat-stroked-button type="button" (click)="dialogRef.close()" [disabled]="saving">Cancel</button>
          <button mat-flat-button color="primary" type="submit" [disabled]="saving || form.invalid">
            @if (saving) {
              <mat-spinner diameter="18"></mat-spinner>
              <span>Saving...</span>
            } @else {
              <ng-container>
                <mat-icon>check_circle</mat-icon>
                <span>Add &amp; Select Route</span>
              </ng-container>
            }
          </button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .route-dialog { display:flex; flex-direction:column; background:#fff; }
    .dialog-header {
      display:flex; align-items:center; justify-content:space-between;
      padding:14px 18px; background:linear-gradient(135deg,#eff6ff 0%,#dbeafe 100%);
      border-bottom:1px solid #bfdbfe;
    }
    .header-left { display:flex; align-items:center; gap:12px; min-width:0; }
    .header-icon {
      width:40px; height:40px; border-radius:10px; background:#2563eb; color:#fff;
      display:grid; place-items:center; flex-shrink:0;
      box-shadow:0 4px 6px -1px rgba(37,99,235,.25);
    }
    h2 { margin:0; color:#1e3a8a; font-size:1.05rem; font-weight:700; }
    p { margin:2px 0 0; color:#3b82f6; font-size:.78rem; }
    .dialog-header button { color:#64748b; }
    .dialog-body { padding:18px; }
    .form-grid {
      display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px;
    }
    .full-span { grid-column:span 2; }
    mat-form-field { width:100%; }
    .dialog-actions {
      display:flex; justify-content:flex-end; gap:10px; padding:12px 18px;
      border-top:1px solid #e2e8f0; background:#f8fafc;
    }
    .dialog-actions button {
      display:inline-flex; align-items:center; gap:6px;
    }
    @media (max-width:600px) {
      .form-grid { grid-template-columns:1fr; }
      .full-span { grid-column:span 1; }
      .dialog-actions button { flex:1; }
    }
  `]
})
export class QuickAddTransportRouteDialogComponent {
  form: FormGroup;
  saving = false;

  constructor(
    private fb: FormBuilder,
    private transportService: TransportService,
    private confirmDialog: ConfirmDialogService,
    public dialogRef: MatDialogRef<QuickAddTransportRouteDialogComponent>
  ) {
    this.form = this.fb.group({
      routeCode: ['', Validators.required],
      routeName: ['', Validators.required],
      startPoint: [''],
      endPoint: ['Campus'],
      morningDepartureTime: ['07:00 AM'],
      eveningDepartureTime: ['03:30 PM'],
      description: ['']
    });
  }

  save(): void {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    this.transportService.createRoute(this.form.value).subscribe({
      next: (created: TransportRouteDto) => {
        this.saving = false;
        this.dialogRef.close(created);
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert(
          'Could Not Add Route',
          err?.error?.message || 'Failed to create transport route.'
        );
      }
    });
  }
}
