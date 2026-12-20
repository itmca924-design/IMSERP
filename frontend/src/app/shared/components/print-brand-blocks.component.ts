import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { buildOrnamentBrandContext, OrnamentPrintBrandContext } from '../../core/utils/ornaments-print.util';

@Component({
  selector: 'app-print-brand-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="pb-header">
      <div class="pb-brand-row">
        @if (brand.logoUrl) {
          <img [src]="brand.logoUrl" [alt]="brand.instituteName" class="pb-logo" />
        } @else {
          <div class="pb-crest">{{ brand.initials }}</div>
        }
        <div class="pb-title-col">
          <h2>{{ brand.instituteName }}</h2>
          @if (brand.branchAddress) {
            <div class="pb-addr">{{ brand.branchAddress }}</div>
          }
          @if (reportTitle) {
            <h3>{{ reportTitle }}</h3>
          }
          @if (subtitle) {
            <p class="pb-sub">{{ subtitle }}</p>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .pb-header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .pb-brand-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .pb-logo {
      width: 52px;
      height: 52px;
      object-fit: contain;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      flex-shrink: 0;
    }
    .pb-crest {
      width: 52px;
      height: 52px;
      border-radius: 10px;
      background: #1e3a8a;
      color: #ffffff;
      font-weight: 800;
      font-size: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .pb-title-col {
      flex: 1;
      text-align: center;
      padding-right: 52px;
      h2 { margin: 0; font-size: 19px; font-weight: 800; color: #0f172a; }
      h3 { margin: 3px 0 0; font-size: 14px; font-weight: 700; color: #1e3a8a; }
      .pb-addr { font-size: 11px; color: #475569; margin-top: 2px; }
      .pb-sub { margin: 3px 0 0; font-size: 11.5px; color: #334155; }
    }
  `]
})
export class PrintBrandHeaderComponent {
  private authService = inject(AuthService);

  @Input() reportTitle = '';
  @Input() subtitle = '';
  @Input() branchId: string | null | undefined = null;

  get brand(): OrnamentPrintBrandContext {
    return buildOrnamentBrandContext(this.authService, this.branchId);
  }
}

@Component({
  selector: 'app-print-brand-footer',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="pb-signatures">
      <div class="pb-sig-box">
        <div class="pb-sig-spacer"></div>
        <div class="pb-sig-line"></div>
        <span>{{ leftLabel }}</span>
      </div>
      <div class="pb-sig-box">
        @if (brand.officialSealUrl) {
          <img [src]="brand.officialSealUrl" alt="Official Seal" class="pb-seal-img" />
        } @else {
          <div class="pb-sig-spacer"></div>
        }
        <div class="pb-sig-line"></div>
        <span>{{ centerLabel }}</span>
      </div>
      <div class="pb-sig-box">
        @if (brand.digitalSignatureUrl) {
          <img [src]="brand.digitalSignatureUrl" alt="Authorized Signature" class="pb-sign-img" />
        } @else {
          <div class="pb-sig-spacer"></div>
        }
        <div class="pb-sig-line"></div>
        <span>{{ rightLabel || brand.signatoryName }}</span>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .pb-signatures {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-top: 36px;
      padding-top: 10px;
    }
    .pb-sig-box {
      flex: 1;
      max-width: 220px;
      text-align: center;
      span {
        font-size: 11.5px;
        font-weight: 700;
        color: #1e293b;
      }
    }
    .pb-sig-spacer { height: 42px; }
    .pb-seal-img {
      height: 54px;
      width: 54px;
      object-fit: contain;
      display: block;
      margin: 0 auto 4px;
    }
    .pb-sign-img {
      height: 38px;
      max-width: 160px;
      object-fit: contain;
      display: block;
      margin: 0 auto 4px;
    }
    .pb-sig-line {
      border-bottom: 1px solid #0f172a;
      margin-bottom: 6px;
    }
  `]
})
export class PrintBrandFooterComponent {
  private authService = inject(AuthService);

  @Input() leftLabel = 'Prepared By';
  @Input() centerLabel = 'Official Seal / Stamp';
  @Input() rightLabel = 'Authorized Signatory';

  get brand(): OrnamentPrintBrandContext {
    return buildOrnamentBrandContext(this.authService);
  }
}
