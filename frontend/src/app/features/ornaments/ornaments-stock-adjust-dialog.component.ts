import { Component, Inject, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { OrnamentsService, OrnamentStockAnalyticsItemDto } from '../../core/services/ornaments.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface OrnamentsStockAdjustDialogData {
  item: OrnamentStockAnalyticsItemDto;
  branchId?: string | null;
}

@Component({
  selector: 'app-ornaments-stock-adjust-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonToggleModule
  ],
  template: `
    <div class="adjust-dialog">
      <!-- Strict Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon"><mat-icon>tune</mat-icon></div>
          <div>
            <h2>Physical Vault Audit &amp; Stock Adjustment</h2>
            <p class="header-subtitle">
              <strong>{{ data.item.itemName }}</strong> &bull; {{ data.item.itemCode }} &bull; {{ data.item.metalType }} {{ data.item.purity }}
            </p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <mat-dialog-content class="dialog-body" [formGroup]="form">
        <div class="current-strip">
          <div class="stat-pill">
            <span>Current Vault Qty</span>
            <strong>{{ data.item.currentQty }} {{ data.item.unit }}</strong>
          </div>
          <div class="stat-pill">
            <span>Gross Weight</span>
            <strong>{{ data.item.currentGrossWeight | number:'1.3-3' }} g</strong>
          </div>
          <div class="stat-pill">
            <span>Stone Weight</span>
            <strong>{{ data.item.currentStoneWeight | number:'1.3-3' }} g</strong>
          </div>
          <div class="stat-pill">
            <span>Net Weight</span>
            <strong>{{ data.item.currentNetWeight | number:'1.3-3' }} g</strong>
          </div>
        </div>

        <div class="mode-row">
          <span class="mode-lbl">Adjustment Entry Mode:</span>
          <mat-button-toggle-group formControlName="entryMode" (change)="onModeChange()">
            <mat-button-toggle value="PHYSICAL">Set Actual Physical Count</mat-button-toggle>
            <mat-button-toggle value="DELTA">Enter (+/-) Difference</mat-button-toggle>
          </mat-button-toggle-group>
        </div>

        <div class="form-grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ isPhysical ? 'Actual Physical Qty' : 'Qty Delta (+/-)' }}</mat-label>
            <input matInput type="number" step="1" formControlName="qtyInput" />
            <mat-hint>Current: {{ data.item.currentQty }} {{ data.item.unit }}</mat-hint>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ isPhysical ? 'Actual Gross Wt (g)' : 'Gross Wt Delta (+/- g)' }}</mat-label>
            <input matInput type="number" step="0.001" formControlName="grossInput" (input)="syncNetFromGrossStone()" />
            <mat-hint>Current: {{ data.item.currentGrossWeight | number:'1.3-3' }} g</mat-hint>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ isPhysical ? 'Actual Stone Wt (g)' : 'Stone Wt Delta (+/- g)' }}</mat-label>
            <input matInput type="number" step="0.001" formControlName="stoneInput" (input)="syncNetFromGrossStone()" />
            <mat-hint>Current: {{ data.item.currentStoneWeight | number:'1.3-3' }} g</mat-hint>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ isPhysical ? 'Actual Net Wt (g)' : 'Net Wt Delta (+/- g)' }}</mat-label>
            <input matInput type="number" step="0.001" formControlName="netInput" />
            <mat-hint>Auto: Gross - Stone</mat-hint>
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-width">
          <mat-label>Audit / Adjustment Reason **</mat-label>
          <input matInput formControlName="notes" placeholder="e.g., Physical recount match, weight calibration, damaged stone removal..." />
          @if (form.get('notes')?.invalid && form.get('notes')?.touched) {
            <mat-error>Please enter a clear reason for audit trail (min 3 characters).</mat-error>
          }
        </mat-form-field>

        <div class="preview-box" [class.invalid]="!isValidResult">
          <div class="pv-title">Resulting Closing Vault Balance &amp; Movement Trail Entry</div>
          <div class="pv-grid">
            <div>
              <span>Delta Logged:</span>
              <strong>
                {{ deltaQty >= 0 ? '+' + deltaQty : deltaQty }} {{ data.item.unit }} &bull;
                {{ deltaNet >= 0 ? '+' + (deltaNet | number:'1.3-3') : (deltaNet | number:'1.3-3') }} g Net
              </strong>
            </div>
            <div>
              <span>New Balance:</span>
              <strong>
                {{ newQty }} {{ data.item.unit }} &bull; Gross {{ newGross | number:'1.3-3' }} g &bull; Net {{ newNet | number:'1.3-3' }} g
              </strong>
            </div>
          </div>
          @if (!isValidResult) {
            <div class="pv-warn">Resulting Qty and Weights cannot be negative, and at least one non-zero adjustment is required.</div>
          }
        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end" class="dialog-actions">
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="close()">
          <mat-icon>close</mat-icon><span>Cancel</span>
        </button>
        <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="saving || !isValidResult || form.invalid" (click)="submit()">
          <mat-icon>check_circle</mat-icon><span>{{ saving ? 'Saving Audit...' : 'Save Stock Adjustment' }}</span>
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .adjust-dialog { display: flex; flex-direction: column; width: 100%; overflow: hidden; }
    .dialog-header {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .header-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .header-icon {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
    }
    h2 { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
    .header-subtitle { margin: 2px 0 0; font-size: 0.82rem; color: #3b82f6; strong { color: #1e40af; } }
    .close-btn { color: #64748b !important; &:hover { color: #1e293b !important; } }
    .dialog-body { padding: 18px 20px !important; display: flex; flex-direction: column; gap: 14px; }
    .current-strip {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px;
      @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .stat-pill {
      padding: 8px 12px; border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc;
      span { display: block; font-size: 0.72rem; color: #64748b; text-transform: uppercase; font-weight: 700; }
      strong { display: block; font-size: 0.94rem; color: #0f172a; margin-top: 2px; }
    }
    .mode-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .mode-lbl { font-size: 0.82rem; font-weight: 700; color: #1e3a8a; }
    .form-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
      @media (max-width: 600px) { grid-template-columns: minmax(0, 1fr); }
    }
    .full-width { width: 100%; }
    .preview-box {
      padding: 12px 14px; border-radius: 10px; border: 1px solid #bfdbfe; background: #eff6ff; color: #1e3a8a;
      &.invalid { border-color: #fecaca; background: #fef2f2; color: #991b1b; }
    }
    .pv-title { font-size: 0.78rem; font-weight: 800; text-transform: uppercase; margin-bottom: 6px; }
    .pv-grid {
      display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 0.85rem;
      span { margin-right: 6px; }
    }
    .pv-warn { margin-top: 6px; font-size: 0.78rem; font-weight: 600; color: #b91c1c; }
    .dialog-actions { padding: 12px 20px 16px !important; border-top: 1px solid #e2e8f0; gap: 10px; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; }
  `]
})
export class OrnamentsStockAdjustDialogComponent {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialogRef = inject(MatDialogRef<OrnamentsStockAdjustDialogComponent>);

  saving = false;
  form: FormGroup;

  constructor(@Inject(MAT_DIALOG_DATA) public data: OrnamentsStockAdjustDialogData) {
    this.form = this.fb.group({
      entryMode: ['PHYSICAL'],
      qtyInput: [data.item.currentQty, [Validators.required]],
      grossInput: [Number(data.item.currentGrossWeight.toFixed(3)), [Validators.required]],
      stoneInput: [Number(data.item.currentStoneWeight.toFixed(3)), [Validators.required]],
      netInput: [Number(data.item.currentNetWeight.toFixed(3)), [Validators.required]],
      notes: ['', [Validators.required, Validators.minLength(3)]]
    });
  }

  get isPhysical(): boolean {
    return this.form.get('entryMode')?.value === 'PHYSICAL';
  }

  onModeChange(): void {
    if (this.isPhysical) {
      this.form.patchValue({
        qtyInput: this.data.item.currentQty,
        grossInput: Number(this.data.item.currentGrossWeight.toFixed(3)),
        stoneInput: Number(this.data.item.currentStoneWeight.toFixed(3)),
        netInput: Number(this.data.item.currentNetWeight.toFixed(3))
      });
    } else {
      this.form.patchValue({
        qtyInput: 0,
        grossInput: 0,
        stoneInput: 0,
        netInput: 0
      });
    }
  }

  syncNetFromGrossStone(): void {
    const gross = Number(this.form.get('grossInput')?.value || 0);
    const stone = Number(this.form.get('stoneInput')?.value || 0);
    if (this.isPhysical) {
      this.form.patchValue({ netInput: Number(Math.max(0, gross - stone).toFixed(3)) }, { emitEvent: false });
    } else {
      this.form.patchValue({ netInput: Number((gross - stone).toFixed(3)) }, { emitEvent: false });
    }
  }

  get deltaQty(): number {
    const val = Math.trunc(Number(this.form.get('qtyInput')?.value || 0));
    return this.isPhysical ? val - this.data.item.currentQty : val;
  }

  get deltaGross(): number {
    const val = Number(this.form.get('grossInput')?.value || 0);
    return Number((this.isPhysical ? val - this.data.item.currentGrossWeight : val).toFixed(3));
  }

  get deltaStone(): number {
    const val = Number(this.form.get('stoneInput')?.value || 0);
    return Number((this.isPhysical ? val - this.data.item.currentStoneWeight : val).toFixed(3));
  }

  get deltaNet(): number {
    const val = Number(this.form.get('netInput')?.value || 0);
    return Number((this.isPhysical ? val - this.data.item.currentNetWeight : val).toFixed(3));
  }

  get newQty(): number { return this.data.item.currentQty + this.deltaQty; }
  get newGross(): number { return Number((this.data.item.currentGrossWeight + this.deltaGross).toFixed(3)); }
  get newStone(): number { return Number((this.data.item.currentStoneWeight + this.deltaStone).toFixed(3)); }
  get newNet(): number { return Number((this.data.item.currentNetWeight + this.deltaNet).toFixed(3)); }

  get isValidResult(): boolean {
    const hasDelta = this.deltaQty !== 0 || Math.abs(this.deltaGross) >= 0.001 || Math.abs(this.deltaStone) >= 0.001 || Math.abs(this.deltaNet) >= 0.001;
    return hasDelta && this.newQty >= 0 && this.newGross >= -0.0005 && this.newStone >= -0.0005 && this.newNet >= -0.0005;
  }

  close(): void {
    this.dialogRef.close(false);
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.isValidResult) return;

    this.saving = true;
    this.ornService.adjustStock({
      ornamentItemId: this.data.item.id,
      qtyChange: this.deltaQty,
      grossWeightChange: this.deltaGross,
      stoneWeightChange: this.deltaStone,
      netWeightChange: this.deltaNet,
      notes: (this.form.get('notes')?.value || '').trim(),
      branchId: this.data.branchId || this.data.item.branchId || null
    }).subscribe({
      next: res => {
        this.saving = false;
        this.confirmDialog.alert('Stock Adjusted', res?.message || 'Vault stock adjusted successfully.', 'success')
          .subscribe(() => this.dialogRef.close(true));
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Adjustment Error', err?.error?.message || 'Failed to save stock adjustment.', 'danger');
      }
    });
  }
}
