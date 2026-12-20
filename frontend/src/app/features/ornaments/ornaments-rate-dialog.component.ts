import { Component, Inject, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  OrnamentMarketReferenceQuoteDto,
  OrnamentMarketReferenceResponseDto,
  OrnamentMetalRateDto,
  OrnamentsService
} from '../../core/services/ornaments.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';

export interface OrnamentsRateDialogData {
  branchId: string | null;
  existing?: OrnamentMetalRateDto | null;
}

@Component({
  selector: 'app-ornaments-rate-dialog',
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
    MatProgressSpinnerModule,
    LocalDatetimePipe
  ],
  template: `
    <div class="rate-dialog">
      <div class="dialog-header">
        <div class="dialog-header-left">
          <div class="dialog-icon-box"><mat-icon>trending_up</mat-icon></div>
          <div>
            <h2 class="dialog-title">Update Showroom Live Metal Rate</h2>
            <p class="dialog-subtitle">
              Type rate in any unit (1g, 10g, or 1Kg) &mdash; remaining units auto-calculate instantly
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="dialog-close-btn" (click)="close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <form [formGroup]="rateForm" (ngSubmit)="save()">
        <mat-dialog-content class="dialog-body">
          <!-- Row 1: Metal & Purity -->
          <div class="form-grid-2">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Metal Type</mat-label>
              <mat-select formControlName="metalType" (selectionChange)="onMetalChange($event.value)">
                <mat-option value="Gold">Gold</mat-option>
                <mat-option value="Silver">Silver</mat-option>
                <mat-option value="Platinum">Platinum</mat-option>
                <mat-option value="Diamond">Diamond / Gemstone</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Purity</mat-label>
              <mat-select formControlName="purity">
                <mat-option value="24K (999)">24K (999)</mat-option>
                <mat-option value="22K (916)">22K (916)</mat-option>
                <mat-option value="18K (750)">18K (750)</mat-option>
                <mat-option value="14K (585)">14K (585)</mat-option>
                <mat-option value="999 Fine Silver">999 Fine Silver</mat-option>
                <mat-option value="925 Sterling">925 Sterling</mat-option>
                <mat-option value="950 Platinum">950 Platinum</mat-option>
              </mat-select>
            </mat-form-field>
          </div>

          <!-- Row 2: 3 Live-Synchronized Weight Units -->
          <div class="calc-card">
            <div class="calc-head">
              <span class="calc-badge">Auto Weight Rate Calculator</span>
              <span class="calc-hint">Enter in any box &bull; Billing saves Per 1 Gram rate</span>
            </div>
            <div class="form-grid-3">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Rate Per 1 Gram (&#8377;)</mat-label>
                <input
                  matInput
                  type="number"
                  step="0.01"
                  formControlName="ratePerGram"
                  placeholder="e.g. 10048"
                  (input)="syncFrom('1g')" />
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Rate Per 10 Grams / 1 Tola (&#8377;)</mat-label>
                <input
                  matInput
                  type="number"
                  step="0.01"
                  formControlName="ratePer10Gram"
                  placeholder="e.g. 100480"
                  (input)="syncFrom('10g')" />
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Rate Per 1 Kg / 1000g (&#8377;)</mat-label>
                <input
                  matInput
                  type="number"
                  step="0.01"
                  formControlName="ratePerKg"
                  placeholder="e.g. 127620"
                  (input)="syncFrom('1kg')" />
              </mat-form-field>
            </div>
          </div>

          <!-- Safety Guard if an unexpectedly huge per-gram Gold/Silver value is present -->
          @if (isLikely10gEnteredAsPerGram) {
            <div class="guard-alert">
              <mat-icon>warning_amber</mat-icon>
              <div class="guard-copy">
                <strong>Unit Check:</strong>
                <span>
                  &#8377; {{ currentPerGram | number:'1.0-0' }}/g equals
                  <strong>&#8377; {{ (currentPerGram * 10) | number:'1.0-0' }} per 10g</strong>!
                  Did you mean <strong>&#8377; {{ currentPerGram | number:'1.0-0' }} for 10 Grams</strong>
                  (&#8377; {{ (currentPerGram / 10) | number:'1.2-2' }}/g)?
                </span>
              </div>
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="shiftPerGramToPer10g()">
                Fix to Per 10g
              </button>
            </div>
          }

          <!-- Optional International Spot Market Reference Section -->
          <div class="market-box">
            <div class="market-head">
              <div class="market-head-copy">
                <strong>Live Spot Market Reference (Optional)</strong>
                @if (marketRef() && marketRef()!.available) {
                  <span class="market-meta-inline">
                    &bull; {{ marketRef()!.source }} &bull; {{ marketRef()!.fetchedAtUtc | localDatetime:'shortDatetime' }}
                  </span>
                } @else {
                  <span class="market-meta-inline">&bull; Compare spot INR rates before setting local Sarafa rate</span>
                }
              </div>
              <button
                type="button"
                color="primary"
                matButton="filled"
                class="action-btn compact-btn"
                (click)="fetchMarketReference(true)"
                [disabled]="fetchingMarket()">
                <mat-icon>public</mat-icon>
                <span>{{ fetchingMarket() ? 'Fetching...' : (marketRef() ? 'Refresh Spot' : 'Check Spot Reference') }}</span>
              </button>
            </div>

            @if (fetchingMarket()) {
              <div class="market-loading">
                <mat-spinner diameter="20"></mat-spinner>
                <span>Fetching live international Gold &amp; Silver reference rates...</span>
              </div>
            } @else if (marketRef()) {
              @if (marketRef()!.available && marketRef()!.quotes.length > 0) {
                <div class="quotes-grid">
                  @for (q of marketRef()!.quotes; track q.purity) {
                    <div class="quote-chip" (click)="applyReferenceQuote(q)">
                      <div class="quote-top">
                        <strong>{{ q.metalType }} {{ q.purity }}</strong>
                        <span class="apply-pill">Use</span>
                      </div>
                      <div class="quote-val">&#8377; {{ q.ratePerGram | number:'1.2-2' }}/g</div>
                      <div class="quote-sub">
                        10g: &#8377; {{ q.ratePer10Gram | number:'1.2-2' }}
                        @if (q.metalType === 'Silver') {
                          &bull; Kg: &#8377; {{ q.ratePerKg | number:'1.0-0' }}
                        }
                      </div>
                    </div>
                  }
                </div>
                <p class="market-disclaimer">{{ marketRef()!.disclaimer }}</p>
              } @else {
                <p class="market-disclaimer">{{ marketRef()!.disclaimer }}</p>
              }
            }
          </div>
        </mat-dialog-content>

        <mat-dialog-actions class="dialog-footer">
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="close()">Cancel</button>
          <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving() || rateForm.invalid">
            <mat-icon>check_circle</mat-icon>
            <span>{{ saving() ? 'Publishing...' : 'Publish Showroom Rate' }}</span>
          </button>
        </mat-dialog-actions>
      </form>
    </div>
  `,
  styles: [`
    .rate-dialog {
      display: flex;
      flex-direction: column;
      max-height: 92vh;
    }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .dialog-header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .dialog-icon-box {
      width: 38px;
      height: 38px;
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
      line-height: 1.2;
    }
    .dialog-subtitle {
      margin: 2px 0 0;
      font-size: 0.77rem;
      color: #3b82f6;
    }
    .dialog-close-btn {
      color: #64748b !important;
      &:hover { color: #1e293b !important; }
    }
    .dialog-body {
      padding: 14px 18px !important;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #f8fafc;
      max-height: calc(90vh - 132px) !important;
      overflow-y: auto;
    }
    .form-grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      @media (max-width: 600px) {
        grid-template-columns: 1fr;
      }
    }
    .calc-card {
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      padding: 10px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.06);
    }
    .calc-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .calc-badge {
      font-size: 0.74rem;
      font-weight: 700;
      color: #1e40af;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 999px;
      padding: 2px 10px;
    }
    .calc-hint {
      font-size: 0.74rem;
      color: #64748b;
    }
    .form-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      @media (max-width: 720px) {
        grid-template-columns: 1fr;
      }
    }
    .guard-alert {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 12px;
      padding: 8px 12px;
      color: #92400e;
      mat-icon { color: #d97706; flex-shrink: 0; }
      .guard-copy {
        flex: 1;
        min-width: 220px;
        font-size: 0.8rem;
        line-height: 1.3;
      }
    }
    .market-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .market-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .market-head-copy {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      strong { font-size: 0.84rem; color: #0f172a; }
      .market-meta-inline { font-size: 0.74rem; color: #64748b; }
    }
    .compact-btn {
      height: 34px !important;
      font-size: 0.78rem !important;
      padding: 0 12px !important;
    }
    .market-loading {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 0.8rem;
      color: #475569;
      padding: 4px 0;
    }
    .quotes-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      @media (max-width: 720px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 380px) { grid-template-columns: 1fr; }
    }
    .quote-chip {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 7px 9px;
      cursor: pointer;
      background: #f8fafc;
      transition: border-color 0.15s ease, background 0.15s ease;
      &:hover {
        border-color: #2563eb;
        background: #eff6ff;
      }
    }
    .quote-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 4px;
      strong { font-size: 0.73rem; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    .apply-pill {
      font-size: 0.66rem;
      font-weight: 700;
      color: #1d4ed8;
      background: #dbeafe;
      padding: 1px 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .quote-val {
      font-size: 0.9rem;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }
    .quote-sub {
      font-size: 0.7rem;
      color: #64748b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .market-disclaimer {
      margin: 0;
      font-size: 0.72rem;
      color: #64748b;
    }
    .dialog-footer {
      padding: 10px 18px !important;
      border-top: 1px solid #e2e8f0;
      background: #ffffff;
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;
    }
    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  `]
})
export class OrnamentsRateDialogComponent {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialogRef = inject(MatDialogRef<OrnamentsRateDialogComponent>);

  saving = signal(false);
  fetchingMarket = signal(false);
  marketRef = signal<OrnamentMarketReferenceResponseDto | null>(null);

  rateForm: FormGroup;

  constructor(@Inject(MAT_DIALOG_DATA) public data: OrnamentsRateDialogData) {
    const existing = data?.existing;
    const metalType = existing?.metalType || 'Gold';
    const purity = existing?.purity || '22K (916)';
    const perGram = existing?.ratePerGram && existing.ratePerGram > 0 ? existing.ratePerGram : null;

    this.rateForm = this.fb.group({
      metalType: [metalType, Validators.required],
      purity: [purity, Validators.required],
      ratePerGram: [perGram, [Validators.required, Validators.min(0.01)]],
      ratePer10Gram: [perGram !== null ? this.round2(perGram * 10) : null, [Validators.required, Validators.min(0.1)]],
      ratePerKg: [perGram !== null ? this.round2(perGram * 1000) : null, [Validators.required, Validators.min(1)]]
    });
  }

  private round2(val: number): number {
    return Math.round(val * 100) / 100;
  }

  get currentPerGram(): number {
    return Number(this.rateForm.get('ratePerGram')?.value || 0);
  }

  get isLikely10gEnteredAsPerGram(): boolean {
    const metal = this.rateForm.get('metalType')?.value;
    return (metal === 'Gold' || metal === 'Silver') && this.currentPerGram > 30000;
  }

  syncFrom(source: '1g' | '10g' | '1kg'): void {
    const raw1g = this.rateForm.get('ratePerGram')?.value;
    const raw10g = this.rateForm.get('ratePer10Gram')?.value;
    const raw1kg = this.rateForm.get('ratePerKg')?.value;

    const raw = source === '1g' ? Number(raw1g) : source === '10g' ? Number(raw10g) : Number(raw1kg);
    if (!Number.isFinite(raw) || raw <= 0) {
      if (source !== '1g') this.rateForm.get('ratePerGram')?.setValue(null, { emitEvent: false });
      if (source !== '10g') this.rateForm.get('ratePer10Gram')?.setValue(null, { emitEvent: false });
      if (source !== '1kg') this.rateForm.get('ratePerKg')?.setValue(null, { emitEvent: false });
      return;
    }

    const perGram = source === '1g'
      ? this.round2(raw)
      : source === '10g'
        ? this.round2(raw / 10)
        : this.round2(raw / 1000);

    const per10g = source === '10g' ? this.round2(raw) : this.round2(perGram * 10);
    const perKg = source === '1kg' ? this.round2(raw) : this.round2(perGram * 1000);

    if (source !== '1g') this.rateForm.get('ratePerGram')?.setValue(perGram, { emitEvent: false });
    if (source !== '10g') this.rateForm.get('ratePer10Gram')?.setValue(per10g, { emitEvent: false });
    if (source !== '1kg') this.rateForm.get('ratePerKg')?.setValue(perKg, { emitEvent: false });
  }

  onMetalChange(metal: string): void {
    const defaultPurity = metal === 'Silver' ? '999 Fine Silver' : metal === 'Platinum' ? '950 Platinum' : '22K (916)';
    this.rateForm.patchValue({ purity: defaultPurity });
  }

  shiftPerGramToPer10g(): void {
    const mistaken10gValue = this.currentPerGram;
    if (mistaken10gValue <= 0) return;
    this.rateForm.patchValue({ ratePer10Gram: mistaken10gValue });
    this.syncFrom('10g');
  }

  fetchMarketReference(force = false): void {
    this.fetchingMarket.set(true);
    this.ornService.getMarketReference(force).subscribe({
      next: (res) => {
        this.marketRef.set(res);
        this.fetchingMarket.set(false);
      },
      error: () => {
        this.fetchingMarket.set(false);
        this.marketRef.set({
          available: false,
          source: 'Unavailable',
          disclaimer: 'Unable to fetch international spot rates right now. Enter showroom rate manually.',
          fetchedAtUtc: new Date().toISOString(),
          quotes: []
        });
      }
    });
  }

  applyReferenceQuote(q: OrnamentMarketReferenceQuoteDto): void {
    this.rateForm.patchValue({
      metalType: q.metalType,
      purity: q.purity,
      ratePerGram: this.round2(q.ratePerGram),
      ratePer10Gram: this.round2(q.ratePer10Gram),
      ratePerKg: this.round2(q.ratePerKg)
    });
  }

  save(): void {
    const perGram = this.currentPerGram;
    if (this.rateForm.invalid || perGram <= 0) {
      this.confirmDialog.alert('Validation', 'Please select Metal Type, Purity, and enter a valid rate.', 'warning');
      return;
    }

    this.saving.set(true);
    const v = this.rateForm.getRawValue();

    this.ornService.saveRate({
      metalType: v.metalType,
      purity: v.purity,
      ratePerGram: this.round2(perGram),
      branchId: this.data?.branchId || null
    }).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialogRef.close(saved);
      },
      error: (err) => {
        this.saving.set(false);
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to update metal rate.', 'danger');
      }
    });
  }

  close(): void {
    this.dialogRef.close(null);
  }
}
