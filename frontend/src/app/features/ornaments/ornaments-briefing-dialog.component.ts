import { Component, Inject, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../core/services/auth.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { OrnamentDashboardDto, OrnamentsService } from '../../core/services/ornaments.service';

export interface OrnamentsBriefingDialogData {
  summary: OrnamentDashboardDto | null;
  branchId: string | null;
  branchLabel: string;
}

@Component({
  selector: 'app-ornaments-briefing-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule
  ],
  template: `
    <div class="briefing-dialog">
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon">
            <mat-icon>campaign</mat-icon>
          </div>
          <div>
            <h2>Showroom Dues &amp; Live Briefing</h2>
            <p class="header-subtitle">
              <strong>{{ instituteName }}</strong> • {{ data.branchLabel }}
            </p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <mat-dialog-content class="dialog-body">
        @if (loading()) {
          <div class="loading-box">
            <mat-spinner diameter="36"></mat-spinner>
            <span>Refreshing live showroom dues &amp; bullion rates...</span>
          </div>
        } @else {
          <!-- Live KPI Strip -->
          <div class="kpi-grid">
            <div class="kpi-card sales">
              <span class="kpi-label">Today's Sales</span>
              <strong class="kpi-value">{{ formatCurrency(summary()?.todaySalesAmount) }}</strong>
              <span class="kpi-sub">14D: {{ formatCurrency(summary()?.periodSalesAmount) }}</span>
            </div>
            <div class="kpi-card purchase">
              <span class="kpi-label">Today's Purchase</span>
              <strong class="kpi-value">{{ formatCurrency(summary()?.todayPurchaseAmount) }}</strong>
              <span class="kpi-sub">14D: {{ formatCurrency(summary()?.periodPurchaseAmount) }}</span>
            </div>
            <div class="kpi-card receivable">
              <span class="kpi-label">Customer Receivable</span>
              <strong class="kpi-value">{{ formatCurrency(summary()?.totalCustomerReceivable) }} Dr</strong>
              <span class="kpi-sub">{{ dueCustomers().length }} active due parties</span>
            </div>
            <div class="kpi-card payable">
              <span class="kpi-label">Supplier &amp; Vault</span>
              <strong class="kpi-value">{{ formatCurrency(summary()?.totalSupplierPayable) }} Cr</strong>
              <span class="kpi-sub">{{ summary()?.lowStockItemsCount || 0 }} low stock alerts</span>
            </div>
          </div>

          <!-- Live Metal Rates -->
          <div class="section-box">
            <div class="section-head">
              <div class="section-title">
                <mat-icon>diamond</mat-icon>
                <span>Live Bullion Board Rates (per gram)</span>
              </div>
            </div>
            @if ((summary()?.liveMetalRates || []).length > 0) {
              <div class="rates-row">
                @for (rate of (summary()?.liveMetalRates || []); track rate.id) {
                  <div class="rate-chip">
                    <span class="rate-metal">{{ rate.metalType }} {{ rate.purity }}</span>
                    <strong>{{ formatCurrency(rate.ratePerGram) }}/g</strong>
                  </div>
                }
              </div>
            } @else {
              <p class="empty-note">No active metal rates configured yet.</p>
            }
          </div>

          <!-- Top Customer Dues -->
          <div class="section-box">
            <div class="section-head">
              <div class="section-title">
                <mat-icon>account_balance_wallet</mat-icon>
                <span>Pending Customer Dues ({{ dueCustomers().length }})</span>
              </div>
              <span class="total-badge" *ngIf="dueCustomers().length > 0">
                Total: {{ formatCurrency(summary()?.totalCustomerReceivable) }}
              </span>
            </div>

            @if (dueCustomers().length > 0) {
              <div class="dues-list">
                @for (c of dueCustomers(); track c.id) {
                  <div class="due-row" (click)="openPartyLedger(c.id)">
                    <div class="due-party">
                      <strong>{{ c.fullName }}</strong>
                      <span>{{ c.mobile }}{{ c.branchName ? ' • ' + c.branchName : '' }}</span>
                    </div>
                    <div class="due-right">
                      <span class="due-amount">{{ formatCurrency(c.currentBalance) }} Dr</span>
                      <mat-icon>chevron_right</mat-icon>
                    </div>
                  </div>
                }
              </div>
            } @else {
              <p class="empty-note">No pending customer dues in the selected showroom scope.</p>
            }
          </div>
        }
      </mat-dialog-content>

      <mat-dialog-actions class="dialog-actions">
        <button
          matButton="filled"
          color="primary"
          class="action-btn"
          type="button"
          (click)="toggleVoiceAnnouncement()"
          [disabled]="loading()">
          <mat-icon>{{ isSpeaking() ? 'stop_circle' : 'volume_up' }}</mat-icon>
          <span>{{ isSpeaking() ? 'Stop Voice' : 'Announce Dues' }}</span>
        </button>
        <button
          matButton="filled"
          color="primary"
          class="action-btn"
          type="button"
          (click)="refresh()"
          [disabled]="loading()">
          <mat-icon>refresh</mat-icon>
          <span>Refresh Live</span>
        </button>
        <button
          matButton="filled"
          color="primary"
          class="action-btn"
          type="button"
          (click)="openLedger()">
          <mat-icon>menu_book</mat-icon>
          <span>Open Customer Ledger</span>
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .briefing-dialog {
      display: flex;
      flex-direction: column;
      max-height: 90vh;
    }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .header-icon {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .dialog-header h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }
    .header-subtitle {
      margin: 2px 0 0;
      font-size: 12.5px;
      color: #3b82f6;
    }
    .header-subtitle strong {
      color: #1e40af;
    }
    .close-btn {
      color: #64748b;
    }
    .close-btn:hover {
      color: #1e293b;
    }
    .dialog-body {
      padding: 20px !important;
      display: flex;
      flex-direction: column;
      gap: 16px;
      background: #f8fafc;
    }
    .loading-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 40px 16px;
      color: #475569;
      font-weight: 500;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .kpi-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .kpi-card.receivable { border-left: 4px solid #dc2626; }
    .kpi-card.sales { border-left: 4px solid #16a34a; }
    .kpi-card.purchase { border-left: 4px solid #2563eb; }
    .kpi-card.payable { border-left: 4px solid #d97706; }
    .kpi-label {
      font-size: 11.5px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .kpi-value {
      font-size: 17px;
      font-weight: 800;
      color: #0f172a;
    }
    .kpi-sub {
      font-size: 11.5px;
      color: #64748b;
    }
    .section-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
    }
    .section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }
    .section-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 14px;
      color: #1e293b;
    }
    .section-title mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #2563eb;
    }
    .total-badge {
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 12px;
      font-weight: 700;
    }
    .rates-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .rate-chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 12.5px;
      color: #1e3a8a;
    }
    .rate-metal {
      font-weight: 600;
      color: #3b82f6;
    }
    .dues-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 240px;
      overflow-y: auto;
    }
    .due-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .due-row:hover {
      background: #eff6ff;
      border-color: #93c5fd;
    }
    .due-party {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .due-party strong {
      font-size: 13.5px;
      color: #0f172a;
    }
    .due-party span {
      font-size: 12px;
      color: #64748b;
    }
    .due-right {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .due-amount {
      font-weight: 800;
      font-size: 13.5px;
      color: #dc2626;
      white-space: nowrap;
    }
    .empty-note {
      margin: 0;
      font-size: 13px;
      color: #64748b;
    }
    .dialog-actions {
      padding: 12px 20px !important;
      border-top: 1px solid #e2e8f0;
      background: #ffffff;
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 10px;
    }
    .action-btn {
      border-radius: 999px !important;
      font-weight: 600;
      padding: 0 18px;
      height: 38px;
    }
    @media (max-width: 768px) {
      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 480px) {
      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .kpi-card {
        padding: 10px;
      }
      .dialog-actions {
        justify-content: stretch;
      }
      .action-btn {
        width: 100%;
      }
    }
    @media (max-width: 340px) {
      .kpi-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `]
})
export class OrnamentsBriefingDialogComponent implements OnDestroy {
  private authService = inject(AuthService);
  private ornamentsService = inject(OrnamentsService);
  private router = inject(Router);
  private secureRoute = inject(SecureRouteStateService);
  private dialogRef = inject(MatDialogRef<OrnamentsBriefingDialogComponent>);

  summary = signal<OrnamentDashboardDto | null>(null);
  loading = signal<boolean>(false);
  isSpeaking = signal<boolean>(false);

  constructor(@Inject(MAT_DIALOG_DATA) public data: OrnamentsBriefingDialogData) {
    this.summary.set(data.summary);
    if (!data.summary) {
      this.refresh();
    }
  }

  get instituteName(): string {
    return this.authService.getInstituteName();
  }

  dueCustomers() {
    return (this.summary()?.topCustomerReceivables || []).filter(c => Number(c.currentBalance || 0) > 0);
  }

  formatCurrency(val?: number | null): string {
    const num = Number(val || 0);
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  refresh(): void {
    this.loading.set(true);
    this.ornamentsService.getDashboardSummary({
      branchId: this.data.branchId,
      days: 14
    }).subscribe({
      next: (res) => {
        this.summary.set(res);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      }
    });
  }

  toggleVoiceAnnouncement(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (this.isSpeaking()) {
      window.speechSynthesis.cancel();
      this.isSpeaking.set(false);
      return;
    }

    const s = this.summary();
    if (!s) return;

    const dueList = this.dueCustomers().slice(0, 5);
    const dueSpeech = dueList.length > 0
      ? `Top pending customer dues: ${dueList.map(c => `${c.fullName}, rupees ${Math.round(c.currentBalance)}`).join('; ')}.`
      : 'There are currently no pending customer dues.';

    const message = `${this.instituteName}, ${this.data.branchLabel} briefing. Today's sales rupees ${Math.round(s.todaySalesAmount || 0)}. Total customer receivable rupees ${Math.round(s.totalCustomerReceivable || 0)}. ${dueSpeech}`;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.96;
    utterance.onend = () => this.isSpeaking.set(false);
    utterance.onerror = () => this.isSpeaking.set(false);
    this.isSpeaking.set(true);
    window.speechSynthesis.speak(utterance);
  }

  openPartyLedger(partyId: string): void {
    this.close();
    this.secureRoute.navigate(['/ornaments/ledger'], { partyId });
  }

  openLedger(): void {
    this.close();
    this.router.navigate(['/ornaments/ledger']);
  }

  close(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.dialogRef.close();
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}
