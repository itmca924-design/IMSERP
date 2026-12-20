import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  BulkOrnamentStockAdjustmentLineDto,
  OrnamentItemDto,
  OrnamentsService
} from '../../core/services/ornaments.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface OrnamentsStockTallyDialogData {
  branchId?: string | null;
}

@Component({
  selector: 'app-ornaments-stock-tally-dialog',
  standalone: true,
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
    MatProgressSpinnerModule
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="tally-dialog">
      <!-- Strict Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>fact_check</mat-icon>
          </div>
          <div>
            <h2 class="dialog-title">Counter Physical Stock Tally &amp; Audit</h2>
            <p class="dialog-subtitle">
              Compare showroom physical tray count &amp; net weight against vault system stock &bull; Variances post atomically as ADJ entries
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close(false)" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="dialog-body" [formGroup]="tallyForm">
        <div class="filter-strip">
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
            <mat-label>Search ornament, SKU or vault tray...</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="search" placeholder="Search..." />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="metal-field">
            <mat-label>Metal Type</mat-label>
            <mat-select formControlName="metalType">
              <mat-option value="All">All Metals</mat-option>
              <mat-option value="Gold">Gold</mat-option>
              <mat-option value="Silver">Silver</mat-option>
              <mat-option value="Platinum">Platinum</mat-option>
              <mat-option value="Diamond">Diamond</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="metal-field">
            <mat-label>Rack / Tray Filter</mat-label>
            <mat-select formControlName="locationVault">
              <mat-option value="All">All Racks / Trays</mat-option>
              @for (rk of rackFilterOptions; track rk) {
                <mat-option [value]="rk">{{ rk }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-checkbox formControlName="changedOnly" color="primary">
            Show Variances Only ({{ changedRowsCount }})
          </mat-checkbox>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="notes-field">
            <mat-label>Audit Batch Note / Counter Reference</mat-label>
            <input matInput formControlName="batchNotes" placeholder="e.g. Night Counter Closing Audit" />
          </mat-form-field>
        </div>

        @if (loading) {
          <div class="single-loader-box">
            <mat-spinner diameter="32"></mat-spinner>
            <span>Loading vault ornaments for physical verification...</span>
          </div>
        } @else {
          <div class="table-responsive tally-table-wrap" formArrayName="rows">
            <table class="tally-table">
              <thead>
                <tr>
                  <th>Ornament &amp; Tray</th>
                  <th>Metal / Purity</th>
                  <th>System Stock</th>
                  <th style="width: 110px;">Physical Qty</th>
                  <th style="width: 130px;">Physical Gross (g)</th>
                  <th style="width: 130px;">Physical Net (g)</th>
                  <th>Variance (Qty / Net Wt)</th>
                  <th style="min-width: 150px;">Line Remark</th>
                </tr>
              </thead>
              <tbody>
                @for (ctrl of filteredRowControls; track ctrl.get('ornamentItemId')?.value) {
                  <tr [formGroup]="ctrl" [class.has-diff]="hasRowVariance(ctrl)">
                    <td>
                      <strong>{{ ctrl.get('itemName')?.value }}</strong>
                      <div class="sub">
                        {{ ctrl.get('itemCode')?.value }}
                        @if (ctrl.get('locationVault')?.value) { &bull; {{ ctrl.get('locationVault')?.value }} }
                      </div>
                    </td>
                    <td><span class="purity-pill">{{ ctrl.get('metalType')?.value }} {{ ctrl.get('purity')?.value }}</span></td>
                    <td>
                      <strong>{{ ctrl.get('sysQty')?.value }} {{ ctrl.get('unit')?.value }}</strong>
                      <div class="sub">{{ ctrl.get('sysNetWt')?.value | number:'1.3-3' }} g Net (G: {{ ctrl.get('sysGrossWt')?.value | number:'1.3-3' }}g)</div>
                    </td>
                    <td>
                      <input type="number" min="0" step="1" formControlName="physQty" class="cell-input" />
                    </td>
                    <td>
                      <input type="number" min="0" step="0.001" formControlName="physGrossWt" class="cell-input" />
                    </td>
                    <td>
                      <input type="number" min="0" step="0.001" formControlName="physNetWt" class="cell-input" />
                    </td>
                    <td>
                      @if (!hasRowVariance(ctrl)) {
                        <span class="var-pill ok">Matched</span>
                      } @else {
                        <span class="var-pill" [class.surplus]="getNetDiff(ctrl) > 0 || getQtyDiff(ctrl) > 0" [class.shortage]="getNetDiff(ctrl) < 0 || getQtyDiff(ctrl) < 0">
                          {{ getQtyDiff(ctrl) >= 0 ? '+' + getQtyDiff(ctrl) : getQtyDiff(ctrl) }} pcs &bull;
                          {{ getNetDiff(ctrl) >= 0 ? '+' + (getNetDiff(ctrl) | number:'1.3-3') : (getNetDiff(ctrl) | number:'1.3-3') }} g
                        </span>
                      }
                    </td>
                    <td>
                      <input type="text" formControlName="notes" class="cell-input" placeholder="Optional note..." />
                    </td>
                  </tr>
                }
                @if (filteredRowControls.length === 0) {
                  <tr><td colspan="8" class="empty-cell">No ornaments match your tally filter.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      <div class="dialog-footer">
        <div class="footer-stats">
          <span class="stat-badge">Total Items: {{ rowControls.length }}</span>
          <span class="stat-badge" [class.warn]="changedRowsCount > 0">
            Variances Detected: {{ changedRowsCount }}
          </span>
        </div>
        <div class="footer-actions">
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="resetAllToSystem()" [disabled]="saving || loading">
            <mat-icon>restart_alt</mat-icon><span>Reset to System</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="applyAudit()" [disabled]="saving || loading || changedRowsCount === 0">
            <mat-icon>verified</mat-icon><span>{{ saving ? 'Applying...' : ('Apply ' + changedRowsCount + ' Adjustment(s)') }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .tally-dialog { display: flex; flex-direction: column; max-height: 90vh; background: #fff; }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 18px;
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
    }
    .header-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .header-icon-box {
      width: 40px; height: 40px; border-radius: 10px;
      background: #2563eb; color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .dialog-title { margin: 0; font-size: 1.06rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .close-btn { color: #64748b !important; &:hover { color: #1e293b !important; } }
    .dialog-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; overflow: hidden; flex: 1; }
    .filter-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .search-field { flex: 1; min-width: 210px; }
    .metal-field { min-width: 140px; }
    .notes-field { flex: 1; min-width: 220px; }
    .single-loader-box { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 36px; color: #1e3a8a; font-weight: 600; }
    .tally-table-wrap { flex: 1; overflow: auto; border: 1px solid #e2e8f0; border-radius: 10px; max-height: 52vh; }
    .tally-table {
      width: 100%; min-width: 920px; border-collapse: collapse;
      th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.8rem; white-space: nowrap; }
      th { position: sticky; top: 0; z-index: 2; background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr.has-diff { background: #fffbeb; }
      tbody tr:hover { background: #eff6ff; }
    }
    .sub { font-size: 0.72rem; color: #64748b; }
    .purity-pill { padding: 2px 8px; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 0.72rem; font-weight: 700; }
    .cell-input {
      width: 100%; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 6px;
      font-size: 0.8rem; box-sizing: border-box; background: #fff;
      &:focus { outline: none; border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.12); }
    }
    .var-pill {
      display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 0.74rem; font-weight: 700;
      &.ok { background: #f1f5f9; color: #64748b; }
      &.surplus { background: #dcfce7; color: #166534; }
      &.shortage { background: #fee2e2; color: #991b1b; }
    }
    .empty-cell { padding: 24px; text-align: center; color: #64748b; }
    .dialog-footer {
      padding: 12px 18px; border-top: 1px solid #e2e8f0; background: #f8fafc;
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
    }
    .footer-stats, .footer-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .stat-badge {
      padding: 4px 10px; border-radius: 999px; background: #eff6ff; border: 1px solid #bfdbfe;
      color: #1e3a8a; font-size: 0.76rem; font-weight: 700;
      &.warn { background: #fef3c7; border-color: #fcd34d; color: #92400e; }
    }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; }
  `]
})
export class OrnamentsStockTallyDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private confirmDialog = inject(ConfirmDialogService);
  private cdr = inject(ChangeDetectorRef);
  private dialogRef = inject(MatDialogRef<OrnamentsStockTallyDialogComponent>);
  readonly data = inject<OrnamentsStockTallyDialogData>(MAT_DIALOG_DATA);

  loading = true;
  saving = false;
  tallyForm: FormGroup;

  constructor() {
    this.tallyForm = this.fb.group({
      search: [''],
      metalType: ['All'],
      locationVault: ['All'],
      changedOnly: [false],
      batchNotes: ['Counter Physical Stock Tally Audit'],
      rows: this.fb.array([])
    });
  }

  get rackFilterOptions(): string[] {
    const set = new Set<string>();
    for (const c of this.rowControls) {
      const lv = (c.get('locationVault')?.value || '').trim();
      if (lv) set.add(lv);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  get rowsArray(): FormArray {
    return this.tallyForm.get('rows') as FormArray;
  }

  get rowControls(): FormGroup[] {
    return this.rowsArray.controls as FormGroup[];
  }

  get filteredRowControls(): FormGroup[] {
    const q = (this.tallyForm.get('search')?.value || '').trim().toLowerCase();
    const metal = this.tallyForm.get('metalType')?.value || 'All';
    const vault = this.tallyForm.get('locationVault')?.value || 'All';
    const changedOnly = !!this.tallyForm.get('changedOnly')?.value;
    return this.rowControls.filter(c => {
      if (metal !== 'All' && c.get('metalType')?.value !== metal) return false;
      if (vault !== 'All' && (c.get('locationVault')?.value || '').trim() !== vault) return false;
      if (changedOnly && !this.hasRowVariance(c)) return false;
      if (q) {
        const hay = `${c.get('itemName')?.value || ''} ${c.get('itemCode')?.value || ''} ${c.get('locationVault')?.value || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  get changedRowsCount(): number {
    return this.rowControls.filter(c => this.hasRowVariance(c)).length;
  }

  ngOnInit(): void {
    this.ornService.getItems({ branchId: this.data?.branchId || null }).subscribe({
      next: (list: OrnamentItemDto[]) => {
        this.rowsArray.clear();
        for (const it of list || []) {
          this.rowsArray.push(this.fb.group({
            ornamentItemId: [it.id],
            itemName: [it.itemName],
            itemCode: [it.itemCode],
            locationVault: [it.locationVault || ''],
            metalType: [it.metalType],
            purity: [it.purity],
            unit: [it.unit],
            sysQty: [it.currentQty],
            sysGrossWt: [Number(it.currentGrossWeight || 0)],
            sysNetWt: [Number(it.currentNetWeight || 0)],
            physQty: [it.currentQty],
            physGrossWt: [Number(Number(it.currentGrossWeight || 0).toFixed(3))],
            physNetWt: [Number(Number(it.currentNetWeight || 0).toFixed(3))],
            notes: ['']
          }));
        }
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.confirmDialog.alert('Error', 'Unable to load vault ornaments for counter tally.', 'danger');
        this.cdr.markForCheck();
      }
    });
  }

  getQtyDiff(c: FormGroup): number {
    return Math.round(Number(c.get('physQty')?.value ?? 0)) - Number(c.get('sysQty')?.value ?? 0);
  }

  getGrossDiff(c: FormGroup): number {
    return Number((Number(c.get('physGrossWt')?.value ?? 0) - Number(c.get('sysGrossWt')?.value ?? 0)).toFixed(3));
  }

  getNetDiff(c: FormGroup): number {
    return Number((Number(c.get('physNetWt')?.value ?? 0) - Number(c.get('sysNetWt')?.value ?? 0)).toFixed(3));
  }

  hasRowVariance(c: FormGroup): boolean {
    return this.getQtyDiff(c) !== 0 || Math.abs(this.getGrossDiff(c)) > 0.0005 || Math.abs(this.getNetDiff(c)) > 0.0005;
  }

  resetAllToSystem(): void {
    for (const c of this.rowControls) {
      c.patchValue({
        physQty: c.get('sysQty')?.value,
        physGrossWt: Number(Number(c.get('sysGrossWt')?.value || 0).toFixed(3)),
        physNetWt: Number(Number(c.get('sysNetWt')?.value || 0).toFixed(3)),
        notes: ''
      });
    }
  }

  applyAudit(): void {
    const entries: BulkOrnamentStockAdjustmentLineDto[] = [];
    for (const c of this.rowControls) {
      if (!this.hasRowVariance(c)) continue;
      entries.push({
        ornamentItemId: c.get('ornamentItemId')?.value,
        qtyChange: this.getQtyDiff(c),
        grossWeightChange: this.getGrossDiff(c),
        netWeightChange: this.getNetDiff(c),
        stoneWeightChange: 0,
        notes: (c.get('notes')?.value || '').trim() || null
      });
    }
    if (entries.length === 0) return;

    this.saving = true;
    this.ornService.bulkAdjustStock({
      entries,
      batchNotes: (this.tallyForm.get('batchNotes')?.value || '').trim() || 'Counter Physical Stock Tally Audit',
      branchId: this.data?.branchId || null
    }).subscribe({
      next: res => {
        this.saving = false;
        this.confirmDialog.alert('Tally Applied', res?.message || 'Physical tally adjustments posted cleanly.', 'success');
        this.dialogRef.close(true);
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Tally Failed', err?.error?.message || 'Unable to apply physical stock adjustments.', 'danger');
        this.cdr.markForCheck();
      }
    });
  }

  close(updated: boolean): void {
    this.dialogRef.close(updated);
  }
}
