import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup, FormControl, Validators } from '@angular/forms';
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  BiometricDevicesService,
  BiometricDeviceModelDto,
  SaveBiometricDeviceModelDto
} from '../../core/services/biometric-devices.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

@Component({
  selector: 'app-biometric-models-dialog',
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
    MatSlideToggleModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="dialog-shell">
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>devices</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Platform Biometric Device Models Catalog</h2>
            <p>Manage supported biometric brands &amp; models globally without code changes (<strong>{{ models.length }}</strong> registered)</p>
          </div>
        </div>
        <button mat-icon-button class="close-btn" (click)="close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <div class="dialog-body">
        <form [formGroup]="modelForm" class="model-form-card" (ngSubmit)="saveModel()">
          <div class="form-head">
            <h3>{{ editingId ? 'Edit Biometric Model' : 'Add New Biometric Model to Platform Catalog' }}</h3>
            @if (editingId) {
              <button type="button" mat-stroked-button (click)="resetForm()">Cancel Edit</button>
            }
          </div>

          <div class="form-grid">
            <mat-form-field appearance="outline">
              <mat-label>Brand *</mat-label>
              <input matInput formControlName="brand" placeholder="e.g. Hikvision, eSSL, ZKTeco">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Model Code *</mat-label>
              <input matInput formControlName="modelCode" placeholder="e.g. DS-K1T320EFWX">
            </mat-form-field>

            <mat-form-field appearance="outline" class="span-2">
              <mat-label>Display Label *</mat-label>
              <input matInput formControlName="displayName" placeholder="e.g. Hikvision DS-K1T320EFWX (Face + Fingerprint + RFID)">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Supported Modes</mat-label>
              <input matInput formControlName="supportedModes" placeholder="Face,Fingerprint,RFID,Wi-Fi">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Default Port</mat-label>
              <input matInput type="number" min="1" max="65535" formControlName="defaultPort">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Connection Mode</mat-label>
              <mat-select formControlName="connectionMode">
                <mat-option value="ISAPI / HTTP Push">ISAPI / HTTP Push</mat-option>
                <mat-option value="ISAPI / HTTPS Push">ISAPI / HTTPS Push</mat-option>
                <mat-option value="LAN Bridge Polling">LAN Bridge Polling</mat-option>
                <mat-option value="ADMS / Cloud Push">ADMS / Cloud Push</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Protocol Adapter</mat-label>
              <mat-select formControlName="protocolKey">
                <mat-option value="hikvision">Hikvision ISAPI</mat-option>
                <mat-option value="generic">Generic Push Adapter</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Display Order</mat-label>
              <input matInput type="number" min="1" formControlName="displayOrder">
            </mat-form-field>

            <div class="toggles-cell">
              <mat-slide-toggle color="primary" formControlName="isDefault">Default Model</mat-slide-toggle>
              <mat-slide-toggle color="primary" formControlName="isActive">Active</mat-slide-toggle>
            </div>
          </div>

          <div class="form-actions">
            <button type="submit" color="primary" matButton="filled" [disabled]="modelForm.invalid || saving">
              <mat-icon>{{ editingId ? 'save' : 'add' }}</mat-icon>
              <span>{{ saving ? 'Saving...' : (editingId ? 'Update Model' : 'Add Model to Catalog') }}</span>
            </button>
          </div>
        </form>

        <div class="table-responsive">
          <table class="models-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Model Code</th>
                <th>Display Label</th>
                <th>Port / Mode</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (m of models; track m.id) {
                <tr [class.inactive-row]="!m.isActive">
                  <td><strong>{{ m.brand }}</strong></td>
                  <td><span class="code-badge">{{ m.modelCode }}</span></td>
                  <td>
                    <div>{{ m.displayName }}</div>
                    @if (m.supportedModes) {
                      <small class="modes-sub">{{ m.supportedModes }}</small>
                    }
                  </td>
                  <td>
                    <div>Port {{ m.defaultPort }}</div>
                    <small class="modes-sub">{{ m.connectionMode }}</small>
                  </td>
                  <td>
                    @if (m.isDefault) {
                      <span class="pill default-pill">Default</span>
                    }
                    <span class="pill" [class.active-pill]="m.isActive" [class.inactive-pill]="!m.isActive">
                      {{ m.isActive ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                  <td class="actions-cell">
                    <button type="button" mat-icon-button color="primary" (click)="startEdit(m)" matTooltip="Edit model">
                      <mat-icon>edit</mat-icon>
                    </button>
                    <button type="button" mat-icon-button color="warn" (click)="removeModel(m)" matTooltip="Remove model">
                      <mat-icon>delete_outline</mat-icon>
                    </button>
                  </td>
                </tr>
              }
              @if (!models.length && !loading) {
                <tr>
                  <td colspan="6" class="empty-cell">No biometric device models configured yet.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="dialog-footer">
        <button type="button" mat-stroked-button (click)="close()">Close</button>
      </div>
    </div>
  `,
  styles: [`
    .dialog-shell { display: flex; flex-direction: column; max-height: 90vh; width: 100%; }
    .dialog-header {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 16px 22px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .header-left { display: flex; align-items: center; gap: 14px; }
    .header-icon-box {
      width: 42px; height: 42px; display: flex; align-items: center; justify-content: center;
      background: #2563eb; color: #ffffff; border-radius: 10px;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25); flex-shrink: 0;
    }
    .header-titles h2 { margin: 0; font-size: 1.12rem; font-weight: 700; color: #1e3a8a; }
    .header-titles p { margin: 2px 0 0; font-size: 0.82rem; color: #3b82f6; }
    .header-titles p strong { color: #1e40af; }
    .close-btn { color: #64748b; }
    .close-btn:hover { color: #1e293b; }
    .dialog-body { padding: 18px 22px; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; gap: 16px; }
    .model-form-card {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;
      display: flex; flex-direction: column; gap: 12px;
    }
    .form-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .form-head h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: #1e293b; }
    .form-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 12px; align-items: center; }
    .span-2 { grid-column: span 2; }
    .toggles-cell { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 4px 0; grid-column: span 2; }
    .form-actions { display: flex; justify-content: flex-end; }
    .table-responsive {
      width: 100%; box-sizing: border-box; flex-shrink: 0;
      overflow-x: hidden; border: 1px solid #e2e8f0; border-radius: 8px;
    }
    .models-table { width: 100%; max-width: 100%; min-width: 0 !important; border-collapse: collapse; }
    .models-table th {
      background: #f1f5f9; color: #334155; font-size: 0.78rem; font-weight: 700;
      text-transform: uppercase; padding: 10px 12px; text-align: left; border-bottom: 1px solid #cbd5e1; white-space: nowrap;
    }
    .models-table td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; font-size: 0.85rem; vertical-align: middle; }
    .inactive-row { opacity: 0.6; background: #fafafa; }
    .code-badge { display: inline-block; white-space: nowrap; background: #eff6ff; color: #1d4ed8; font-family: monospace; font-weight: 700; padding: 3px 8px; border-radius: 6px; font-size: 0.8rem; }
    .modes-sub { display: block; color: #64748b; font-size: 0.75rem; margin-top: 2px; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; margin-right: 4px; }
    .default-pill { background: #dbeafe; color: #1e40af; }
    .active-pill { background: #dcfce7; color: #15803d; }
    .inactive-pill { background: #fee2e2; color: #b91c1c; }
    .actions-cell { white-space: nowrap; }
    .empty-cell { text-align: center; color: #64748b; padding: 20px; }
    .dialog-footer { display: flex; justify-content: flex-end; padding: 12px 22px; border-top: 1px solid #e2e8f0; background: #ffffff; }
    @media (max-width: 900px) {
      .form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 768px) {
      .table-responsive { overflow-x: auto; -webkit-overflow-scrolling: touch; }
      .models-table { min-width: 680px !important; }
    }
    @media (max-width: 640px) {
      .form-grid { grid-template-columns: 1fr; }
      .span-2, .toggles-cell { grid-column: span 1; }
      .dialog-header, .dialog-body, .dialog-footer { padding: 12px 14px; }
    }
  `]
})
export class BiometricModelsDialogComponent implements OnInit {
  models: BiometricDeviceModelDto[] = [];
  loading = false;
  saving = false;
  editingId = '';
  changed = false;

  modelForm = new FormGroup({
    brand: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    modelCode: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    displayName: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    supportedModes: new FormControl('Face,Fingerprint,RFID', { nonNullable: true }),
    defaultPort: new FormControl(80, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    connectionMode: new FormControl('ISAPI / HTTP Push', { nonNullable: true }),
    protocolKey: new FormControl('hikvision', { nonNullable: true }),
    displayOrder: new FormControl(1, { nonNullable: true }),
    isDefault: new FormControl(false, { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true })
  });

  constructor(
    private dialogRef: MatDialogRef<BiometricModelsDialogComponent>,
    private biometricService: BiometricDevicesService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadModels();
  }

  loadModels(): void {
    this.loading = true;
    this.cdr.markForCheck();
    this.biometricService.getModels(true).subscribe({
      next: list => {
        this.models = list || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  startEdit(m: BiometricDeviceModelDto): void {
    this.editingId = m.id;
    this.modelForm.patchValue({
      brand: m.brand,
      modelCode: m.modelCode,
      displayName: m.displayName,
      supportedModes: m.supportedModes || '',
      defaultPort: m.defaultPort || 80,
      connectionMode: m.connectionMode || 'ISAPI / HTTP Push',
      protocolKey: m.protocolKey || 'hikvision',
      displayOrder: m.displayOrder || 1,
      isDefault: m.isDefault,
      isActive: m.isActive
    });
  }

  resetForm(): void {
    this.editingId = '';
    this.modelForm.reset({
      brand: '',
      modelCode: '',
      displayName: '',
      supportedModes: 'Face,Fingerprint,RFID',
      defaultPort: 80,
      connectionMode: 'ISAPI / HTTP Push',
      protocolKey: 'hikvision',
      displayOrder: (this.models.length || 0) + 1,
      isDefault: false,
      isActive: true
    });
  }

  saveModel(): void {
    if (this.modelForm.invalid) return;
    this.saving = true;
    const raw = this.modelForm.getRawValue();
    const dto: SaveBiometricDeviceModelDto = {
      brand: raw.brand.trim(),
      modelCode: raw.modelCode.trim(),
      displayName: raw.displayName.trim(),
      supportedModes: raw.supportedModes?.trim() || null,
      defaultPort: Number(raw.defaultPort) || 80,
      connectionMode: raw.connectionMode || 'ISAPI / HTTP Push',
      protocolKey: raw.protocolKey || 'hikvision',
      isDefault: !!raw.isDefault,
      isActive: raw.isActive !== false,
      displayOrder: Number(raw.displayOrder) || 1
    };

    const req$ = this.editingId
      ? this.biometricService.updateModel(this.editingId, dto)
      : this.biometricService.createModel(dto);

    req$.subscribe({
      next: () => {
        this.saving = false;
        this.changed = true;
        this.resetForm();
        this.loadModels();
        this.confirmDialog.alert('Catalog Updated', 'Biometric device model saved successfully.', 'success');
      },
      error: err => {
        this.saving = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save device model.', 'danger');
      }
    });
  }

  removeModel(m: BiometricDeviceModelDto): void {
    this.confirmDialog.confirm(
      'Delete Device Model',
      `Remove "${m.brand} ${m.modelCode}" from the Platform Biometric Model Catalog?`,
      'Delete',
      'Cancel'
    ).subscribe(confirmed => {
      if (!confirmed) return;
      this.biometricService.deleteModel(m.id).subscribe({
        next: () => {
          this.changed = true;
          this.loadModels();
        },
        error: err => {
          this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Could not delete model.', 'danger');
        }
      });
    });
  }

  close(): void {
    this.dialogRef.close(this.changed);
  }
}
