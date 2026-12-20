import { Component, Input, OnChanges, SimpleChanges, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { OrnamentUpiSettingsDto } from '../../core/services/ornaments.service';
import { generateNpciQrDataUrl } from '../../core/utils/ornaments-print.util';

@Component({
  selector: 'app-ornaments-upi-qr-box',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    @if (hasUpi && qrDataUrl) {
      <div class="npci-payment-strip" [class.compact]="compact">
        <div class="npci-qr-wrap">
          <img [src]="qrDataUrl" alt="NPCI UPI QR" class="npci-qr-img" />
          <div class="npci-apps">GPay &bull; PhonePe &bull; Paytm &bull; BHIM</div>
        </div>
        <div class="npci-details">
          <div class="npci-title">
            <svg class="qr-ico" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M3 11h8V3H3v8zm2-6h4v4H5V5zm8-2v8h8V3h-8zm6 6h-4V5h4v4zM3 21h8v-8H3v8zm2-6h4v4H5v-4zm13 2h-2v2h2v2h-2v-2h-2v2h-2v-4h4v-2h2v4zm0-4h2v2h-2v-2zm2 4h1v2h-1v-2zm-4-4h2v2h-2v-2z"/>
            </svg>
            <span>{{ heading }}</span>
          </div>
          @if (upiSettings?.upiId) {
            <div class="npci-id">NPCI UPI ID: <strong>{{ upiSettings?.upiId }}</strong></div>
          }
          @if (amount > 0) {
            <div class="npci-amt">Payable via UPI: <strong>&#8377; {{ amount | number:'1.2-2' }}</strong></div>
          } @else {
            <div class="npci-amt">Scan to Pay via NPCI Bharat UPI (Open Amount)</div>
          }
        </div>
      </div>
    } @else if (showMissingHint && upiSettings && !hasUpi) {
      <div class="npci-missing-hint">
        <mat-icon>info</mat-icon>
        <span>UPI ID not configured yet in <strong>Institute Profile &rarr; Dynamic UPI Gateway</strong>.</span>
      </div>
    }
  `,
  styles: [`
    .npci-payment-strip {
      display: flex; align-items: center; gap: 14px; padding: 12px 14px;
      border: 1px solid #bfdbfe; border-radius: 12px; background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%);
      flex-wrap: wrap;
    }
    .npci-payment-strip.compact { padding: 10px 12px; gap: 12px; }
    .npci-qr-wrap { text-align: center; flex-shrink: 0; }
    .npci-qr-img {
      width: 104px; height: 104px; border: 1px solid #cbd5e1; border-radius: 8px;
      background: #ffffff; padding: 4px; display: block;
    }
    .compact .npci-qr-img { width: 92px; height: 92px; }
    .npci-apps { font-size: 0.66rem; font-weight: 700; color: #1e3a8a; margin-top: 4px; }
    .npci-details { flex: 1; min-width: 210px; font-size: 0.8rem; color: #1e293b; line-height: 1.45; }
    .npci-title {
      display: flex; align-items: center; gap: 6px;
      font-size: 0.86rem; font-weight: 800; color: #1e3a8a; margin-bottom: 3px;
    }
    .qr-ico { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    .npci-id { font-size: 0.8rem; color: #0f172a; }
    .npci-amt { font-size: 0.82rem; color: #059669; font-weight: 600; margin: 2px 0 4px; }
    .npci-bank { font-size: 0.75rem; color: #334155; border-top: 1px dashed #93c5fd; padding-top: 5px; margin-top: 5px; }
    .npci-missing-hint {
      display: flex; align-items: center; gap: 8px; padding: 10px 12px;
      border-radius: 10px; background: #fffbeb; border: 1px solid #fde68a;
      color: #92400e; font-size: 0.78rem;
    }
  `]
})
export class OrnamentsUpiQrBoxComponent implements OnChanges {
  private cdr = inject(ChangeDetectorRef);

  @Input() upiSettings: OrnamentUpiSettingsDto | null = null;
  @Input() amount = 0;
  @Input() note = '';
  @Input() referenceNo = '';
  @Input() heading = 'Scan & Pay via NPCI Bharat UPI';
  @Input() compact = false;
  @Input() showMissingHint = false;

  qrDataUrl: string | null = null;
  private renderToken = 0;

  get hasUpi(): boolean {
    return !!(this.upiSettings?.upiId && this.upiSettings.upiQrEnabled !== false);
  }

  ngOnChanges(_: SimpleChanges): void {
    void this.refreshQr();
  }

  private async refreshQr(): Promise<void> {
    const token = ++this.renderToken;
    if (!this.hasUpi || !this.upiSettings?.upiId) {
      this.qrDataUrl = null;
      this.cdr.markForCheck();
      return;
    }
    const url = await generateNpciQrDataUrl({
      upiId: this.upiSettings.upiId,
      merchantName: this.upiSettings.merchantName,
      merchantCode: this.upiSettings.merchantCode,
      amount: this.amount > 0 ? this.amount : 0,
      note: this.note,
      referenceNo: this.referenceNo
    });
    if (token === this.renderToken) {
      this.qrDataUrl = url;
      this.cdr.markForCheck();
    }
  }
}
