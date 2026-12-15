import { Component, Inject, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup, FormControl, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule, MatDialog } from '@angular/material/dialog';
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
  BiometricDeviceDto,
  BiometricDeviceModelDto,
  SaveBiometricDeviceDto
} from '../../core/services/biometric-devices.service';
import { BranchService, Branch } from '../../core/services/branch.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { BiometricModelsDialogComponent } from '../attendance/biometric-models-dialog.component';

export interface TenantBiometricTerminalsDialogData {
  tenantId: string;
  tenantName: string;
  tenantCode: string;
  maxBiometricDevicesLimit?: number;
  allowCustomerBiometricDeviceManage?: boolean;
}

@Component({
  selector: 'app-tenant-biometric-terminals-dialog',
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
            <mat-icon>fingerprint</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Provision Biometric Terminals — {{ data.tenantName }}</h2>
            <p>
              Code: <strong>{{ data.tenantCode }}</strong> ·
              Terminals: <strong>{{ devices.length }} / {{ data.maxBiometricDevicesLimit || 1 }}</strong> ·
              Customer Setup: <strong>{{ data.allowCustomerBiometricDeviceManage ? 'Unlocked' : 'Platform Controlled' }}</strong>
            </p>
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
        <form [formGroup]="deviceForm" class="terminal-form-card" (ngSubmit)="saveDevice()">
          <div class="form-head">
            <h3>{{ editingId ? 'Edit Customer Terminal' : 'Register Biometric Terminal for Institute' }}</h3>
            <div class="head-tools">
              <button type="button" mat-stroked-button (click)="openModelCatalog()">
                <mat-icon>devices</mat-icon>
                <span>Manage Models Catalog</span>
              </button>
              @if (editingId) {
                <button type="button" mat-stroked-button (click)="resetForm()">Cancel Edit</button>
              }
            </div>
          </div>

          <div class="form-grid">
            <mat-form-field appearance="outline">
              <mat-label>Select Platform Model *</mat-label>
              <mat-select formControlName="modelPreset" (selectionChange)="onModelPresetSelected($event.value)">
                @for (m of models; track m.id) {
                  <mat-option [value]="m.id">{{ m.displayName }}</mat-option>
                }
                <mat-option value="__CUSTOM__">Custom Brand / Model</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Assign Campus / Branch</mat-label>
              <mat-select formControlName="branchId">
                <mat-option [value]="null">All / Institute Level</mat-option>
                @for (b of tenantBranches; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }} ({{ b.code }})</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Terminal Display Name *</mat-label>
              <input matInput formControlName="name" placeholder="e.g. Main Gate Terminal">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Brand</mat-label>
              <input matInput formControlName="brand" placeholder="Device manufacturer">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Model Code</mat-label>
              <input matInput formControlName="model" placeholder="Exact device model">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Serial Number</mat-label>
              <input matInput formControlName="serialNumber" placeholder="Device serial number">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>LAN / Wi-Fi IP Address</mat-label>
              <input matInput formControlName="ipAddress" placeholder="e.g. 192.168.1.100">
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Port (80 HTTP / 443 HTTPS)</mat-label>
              <input matInput type="number" min="1" max="65535" formControlName="port">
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

            <div class="toggle-cell">
              <mat-slide-toggle color="primary" formControlName="isActive">Terminal Active</mat-slide-toggle>
            </div>
          </div>

          <div class="form-actions">
            <button type="submit" color="primary" matButton="filled" [disabled]="deviceForm.invalid || saving">
              <mat-icon>{{ editingId ? 'save' : 'add_circle' }}</mat-icon>
              <span>{{ saving ? 'Saving...' : (editingId ? 'Update Terminal' : 'Register Terminal') }}</span>
            </button>
          </div>
        </form>

        <div class="terminals-list">
          @for (d of devices; track d.id) {
            <div class="terminal-card">
              <div class="tc-top">
                <div>
                  <strong>{{ d.name }}</strong>
                  <div class="tc-sub">{{ d.brand || 'Biometric' }} {{ d.model || '' }} @if (d.branchName) { <span>· {{ d.branchName }}</span> }</div>
                </div>
                <span class="status-pill" [class.online]="d.status === 'Online'">{{ d.status }}</span>
              </div>
              <div class="tc-meta">
                <span>Serial: <strong>{{ d.serialNumber || 'Not set' }}</strong></span>
                <span>Endpoint: <strong>{{ d.ipAddress || 'No IP' }}:{{ d.port }}</strong></span>
              </div>
              <div class="tc-actions">
                <button type="button" color="primary" matButton="filled" (click)="downloadBridge(d)" [disabled]="downloadingId === d.id">
                  <mat-icon>download</mat-icon>
                  <span>{{ downloadingId === d.id ? 'Preparing ZIP...' : 'Download Sync Bridge' }}</span>
                </button>
                <button type="button" mat-stroked-button (click)="testConnection(d)">
                  <mat-icon>sync</mat-icon>
                  <span>Test</span>
                </button>
                <button type="button" mat-icon-button color="primary" (click)="editDevice(d)" matTooltip="Edit terminal">
                  <mat-icon>edit</mat-icon>
                </button>
                <button type="button" mat-icon-button color="warn" (click)="deleteDevice(d)" matTooltip="Delete terminal">
                  <mat-icon>delete_outline</mat-icon>
                </button>
              </div>
            </div>
          }
          @if (!devices.length && !loading) {
            <div class="empty-box">No biometric terminals provisioned for this institute yet. Register one above.</div>
          }
        </div>
      </div>

      <div class="dialog-footer">
        <button type="button" mat-stroked-button (click)="close()">Done</button>
      </div>
    </div>
  `,
  styles: [`
    .dialog-shell { display: flex; flex-direction: column; max-height: 90vh; }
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
    .header-titles h2 { margin: 0; font-size: 1.1rem; font-weight: 700; color: #1e3a8a; }
    .header-titles p { margin: 2px 0 0; font-size: 0.82rem; color: #3b82f6; }
    .header-titles p strong { color: #1e40af; }
    .close-btn { color: #64748b; }
    .close-btn:hover { color: #1e293b; }
    .dialog-body { padding: 18px 22px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }
    .terminal-form-card {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;
      display: flex; flex-direction: column; gap: 12px;
    }
    .form-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .form-head h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: #1e293b; }
    .head-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 12px; align-items: center; }
    .toggle-cell { display: flex; align-items: center; padding: 4px 0; }
    .form-actions { display: flex; justify-content: flex-end; }
    .terminals-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; }
    .terminal-card {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .tc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .tc-top strong { color: #0f172a; font-size: 0.95rem; }
    .tc-sub { font-size: 0.78rem; color: #64748b; margin-top: 2px; }
    .status-pill {
      padding: 3px 9px; border-radius: 999px; font-size: 0.74rem; font-weight: 700;
      background: #fef3c7; color: #92400e; white-space: nowrap;
    }
    .status-pill.online { background: #dcfce7; color: #15803d; }
    .tc-meta { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 0.8rem; color: #475569; background: #f8fafc; padding: 8px 10px; border-radius: 6px; }
    .tc-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .empty-box { text-align: center; padding: 24px; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; grid-column: 1 / -1; }
    .dialog-footer { display: flex; justify-content: flex-end; padding: 12px 22px; border-top: 1px solid #e2e8f0; background: #ffffff; }
    @media (max-width: 640px) {
      .dialog-header, .dialog-body, .dialog-footer { padding: 12px 14px; }
      .terminals-list { grid-template-columns: 1fr; }
    }
  `]
})
export class TenantBiometricTerminalsDialogComponent implements OnInit {
  devices: BiometricDeviceDto[] = [];
  models: BiometricDeviceModelDto[] = [];
  tenantBranches: Branch[] = [];
  loading = false;
  saving = false;
  downloadingId = '';
  editingId = '';

  deviceForm = new FormGroup({
    modelPreset: new FormControl<string>('__CUSTOM__', { nonNullable: true }),
    branchId: new FormControl<string | null>(null),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    brand: new FormControl('', { nonNullable: true }),
    model: new FormControl('', { nonNullable: true }),
    serialNumber: new FormControl('', { nonNullable: true }),
    ipAddress: new FormControl('', { nonNullable: true }),
    port: new FormControl(80, { nonNullable: true }),
    connectionMode: new FormControl('ISAPI / HTTP Push', { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true })
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: TenantBiometricTerminalsDialogData,
    private dialogRef: MatDialogRef<TenantBiometricTerminalsDialogComponent>,
    private biometricService: BiometricDevicesService,
    private branchService: BranchService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.loading = true;
    this.cdr.markForCheck();

    this.biometricService.getModels(false).subscribe({
      next: list => {
        this.models = list || [];
        if (!this.editingId && this.models.length > 0 && !this.deviceForm.controls.model.value) {
          const def = this.models.find(m => m.isDefault) || this.models[0];
          this.applyModel(def);
        }
        this.cdr.markForCheck();
      },
      error: () => {}
    });

    this.branchService.getBranches().subscribe({
      next: branches => {
        this.tenantBranches = (branches || []).filter(b => b.tenantId === this.data.tenantId);
        if (!this.editingId && this.tenantBranches.length > 0 && !this.deviceForm.controls.branchId.value) {
          const main = this.tenantBranches.find(b => b.isMainBranch) || this.tenantBranches[0];
          this.deviceForm.patchValue({ branchId: main.id });
        }
        this.cdr.markForCheck();
      },
      error: () => {}
    });

    this.biometricService.getDevices(this.data.tenantId).subscribe({
      next: list => {
        this.devices = list || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  onModelPresetSelected(selectedId: string): void {
    if (!selectedId || selectedId === '__CUSTOM__') {
      if (selectedId === '__CUSTOM__') {
        this.deviceForm.patchValue({ model: '' });
      }
      return;
    }
    const found = this.models.find(m => m.id === selectedId);
    if (found) this.applyModel(found);
  }

  private applyModel(model: BiometricDeviceModelDto): void {
    const currentName = (this.deviceForm.controls.name.value || '').trim();
    const isAutoName = !currentName || currentName.endsWith('Terminal');
    this.deviceForm.patchValue({
      modelPreset: model.id,
      brand: model.brand,
      model: model.modelCode,
      port: model.defaultPort || 80,
      connectionMode: model.connectionMode || 'ISAPI / HTTP Push',
      name: isAutoName ? `${model.brand} ${model.modelCode} Terminal` : currentName
    });
  }

  openModelCatalog(): void {
    const ref = this.dialog.open(BiometricModelsDialogComponent, {
      width: '880px',
      maxWidth: '96vw'
    });
    ref.afterClosed().subscribe(changed => {
      if (changed) {
        this.biometricService.getModels(false).subscribe(list => {
          this.models = list || [];
          this.cdr.markForCheck();
        });
      }
    });
  }

  editDevice(d: BiometricDeviceDto): void {
    this.editingId = d.id;
    const matched = this.models.find(m => m.modelCode.toLowerCase() === (d.model || '').trim().toLowerCase());
    this.deviceForm.patchValue({
      modelPreset: matched ? matched.id : '__CUSTOM__',
      branchId: d.branchId ?? null,
      name: d.name || '',
      brand: d.brand || '',
      model: d.model || '',
      serialNumber: d.serialNumber || '',
      ipAddress: d.ipAddress || '',
      port: d.port || 80,
      connectionMode: d.connectionMode || 'ISAPI / HTTP Push',
      isActive: d.isActive !== false
    });
  }

  resetForm(): void {
    this.editingId = '';
    const def = this.models.find(m => m.isDefault) || this.models[0];
    const main = this.tenantBranches.find(b => b.isMainBranch) || this.tenantBranches[0];
    this.deviceForm.reset({
      modelPreset: def ? def.id : '__CUSTOM__',
      branchId: main ? main.id : null,
      name: def ? `${def.brand} ${def.modelCode} Terminal` : '',
      brand: def ? def.brand : '',
      model: def ? def.modelCode : '',
      serialNumber: '',
      ipAddress: '',
      port: def ? def.defaultPort : 80,
      connectionMode: def ? def.connectionMode : 'ISAPI / HTTP Push',
      isActive: true
    });
  }

  saveDevice(): void {
    if (this.deviceForm.invalid) return;
    this.saving = true;
    const raw = this.deviceForm.getRawValue();
    const dto: SaveBiometricDeviceDto = {
      name: raw.name.trim(),
      brand: raw.brand?.trim() || null,
      model: raw.model?.trim() || null,
      serialNumber: raw.serialNumber?.trim() || null,
      ipAddress: raw.ipAddress?.trim() || null,
      port: Number(raw.port) || 80,
      connectionMode: raw.connectionMode || 'ISAPI / HTTP Push',
      isActive: raw.isActive !== false,
      tenantId: this.data.tenantId,
      branchId: raw.branchId || null
    };

    const req$ = this.editingId
      ? this.biometricService.updateDevice(this.editingId, dto)
      : this.biometricService.createDevice(dto);

    req$.subscribe({
      next: () => {
        this.saving = false;
        this.resetForm();
        this.loadAll();
        this.confirmDialog.alert('Terminal Saved', 'Biometric terminal provisioned for institute successfully.', 'success');
      },
      error: err => {
        this.saving = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save terminal.', 'danger');
      }
    });
  }

  deleteDevice(d: BiometricDeviceDto): void {
    this.confirmDialog.confirm(
      'Delete Terminal',
      `Remove biometric terminal "${d.name}" from ${this.data.tenantName}?`,
      'Delete',
      'Cancel'
    ).subscribe(ok => {
      if (!ok) return;
      this.biometricService.deleteDevice(d.id).subscribe({
        next: () => this.loadAll(),
        error: err => this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Could not delete terminal.', 'danger')
      });
    });
  }

  testConnection(d: BiometricDeviceDto): void {
    this.biometricService.testConnection(d.id).subscribe({
      next: () => this.loadAll(),
      error: err => this.confirmDialog.alert('Test Failed', err?.error?.message || 'Could not test terminal.', 'danger')
    });
  }

  downloadBridge(d: BiometricDeviceDto): void {
    this.downloadingId = d.id;
    this.biometricService.downloadBridgePackage(d.id).subscribe({
      next: resp => {
        this.downloadingId = '';
        const blob = resp.body;
        if (!blob) return;
        const safeSerial = (d.serialNumber || d.name || 'Device').replace(/[^A-Za-z0-9_-]/g, '');
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `IMSERP-Biometric-Bridge-${safeSerial}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.cdr.markForCheck();
      },
      error: err => {
        this.downloadingId = '';
        this.cdr.markForCheck();
        this.confirmDialog.alert('Download Failed', err?.error?.message || 'Could not download bridge package.', 'danger');
      }
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
