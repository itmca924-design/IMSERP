import { AuthService } from '../services/auth.service';
import { OrnamentUpiSettingsDto } from '../services/ornaments.service';
import * as QRCode from '../../shared/utils/qr-code';

export interface OrnamentPrintBrandContext {
  instituteName: string;
  initials: string;
  logoUrl: string | null;
  officialSealUrl: string | null;
  digitalSignatureUrl: string | null;
  signatoryName: string;
  branchAddress: string;
}

function toAbsoluteUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (typeof window !== 'undefined' && trimmed.startsWith('/')) {
    return `${window.location.origin}${trimmed}`;
  }
  return trimmed;
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOrnamentBrandContext(authService: AuthService, branchId?: string | null): OrnamentPrintBrandContext {
  const user = authService.currentUser();
  const instituteName = authService.getInstituteName();
  const words = instituteName.trim().split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? `${words[0][0]}${words[1][0]}`.toUpperCase()
    : instituteName.slice(0, 2).toUpperCase();

  const targetBranchId = branchId || authService.selectedBranchId() || user?.branchId;
  const branch = targetBranchId && user?.branches
    ? user.branches.find(b => b.id === targetBranchId)
    : user?.branches?.[0];

  const branchAddress = branch
    ? [branch.name, branch.address, branch.city, branch.state, branch.pincode].filter(Boolean).join(', ')
    : '';

  return {
    instituteName,
    initials: initials || 'ER',
    logoUrl: toAbsoluteUrl(authService.getInstituteLogoUrl()),
    officialSealUrl: toAbsoluteUrl(authService.getOfficialSealUrl()),
    digitalSignatureUrl: toAbsoluteUrl(authService.getDigitalSignatureUrl()),
    signatoryName: user?.fullName || 'Authorized Signatory',
    branchAddress
  };
}

export function renderBrandLogoHtml(ctx: OrnamentPrintBrandContext): string {
  if (ctx.logoUrl) {
    return `<img src="${escapeHtml(ctx.logoUrl)}" alt="${escapeHtml(ctx.instituteName)}" class="brand-logo" />`;
  }
  return `<div class="brand-crest">${escapeHtml(ctx.initials)}</div>`;
}

export function renderSignatoryFooterHtml(ctx: OrnamentPrintBrandContext): string {
  const sealHtml = ctx.officialSealUrl
    ? `<img src="${escapeHtml(ctx.officialSealUrl)}" alt="Official Seal" class="seal-img" />`
    : '';
  const sigHtml = ctx.digitalSignatureUrl
    ? `<img src="${escapeHtml(ctx.digitalSignatureUrl)}" alt="Authorized Signature" class="sig-img" />`
    : '';

  return `
    <div class="print-signatory-footer">
      <div class="signatory-note">
        <div>Computer-generated statement &bull; All dates shown in IST (Asia/Kolkata).</div>
      </div>
      <div class="signatory-right">
        ${sealHtml}
        <div class="sig-block">
          ${sigHtml}
          <div class="sig-line"><strong>${escapeHtml(ctx.signatoryName)}</strong></div>
          <div class="sig-sub">For ${escapeHtml(ctx.instituteName)}</div>
        </div>
      </div>
    </div>
  `;
}

export function buildNpciUpiUri(params: {
  upiId: string;
  merchantName: string;
  merchantCode?: string | null;
  amount?: number;
  note?: string;
  referenceNo?: string;
}): string {
  const pa = encodeURIComponent(params.upiId.trim());
  const pn = encodeURIComponent((params.merchantName || 'Merchant').trim());
  const cleanNote = (params.note || 'Jewellery Payment').replace(/[^a-zA-Z0-9 .\-_/]/g, ' ').trim().slice(0, 60);
  const cleanRef = (params.referenceNo || '').replace(/[^a-zA-Z0-9\-_]/g, '').slice(0, 35);
  let uri = `upi://pay?pa=${pa}&pn=${pn}&cu=INR`;
  if (params.amount && params.amount > 0) {
    uri += `&am=${Number(params.amount).toFixed(2)}`;
  }
  if (cleanNote) uri += `&tn=${encodeURIComponent(cleanNote)}`;
  if (cleanRef) uri += `&tr=${encodeURIComponent(cleanRef)}`;
  if (params.merchantCode && params.merchantCode.trim() && params.merchantCode.trim() !== '8211') {
    uri += `&mc=${encodeURIComponent(params.merchantCode.trim())}`;
  }
  return uri;
}

export async function generateNpciQrDataUrl(params: {
  upiId?: string | null;
  merchantName: string;
  merchantCode?: string | null;
  amount?: number;
  note?: string;
  referenceNo?: string;
}): Promise<string | null> {
  if (!params.upiId || !params.upiId.trim()) return null;
  const uri = buildNpciUpiUri({
    upiId: params.upiId,
    merchantName: params.merchantName,
    merchantCode: params.merchantCode,
    amount: params.amount,
    note: params.note,
    referenceNo: params.referenceNo
  });
  return QRCode.toDataURL(uri, {
    width: 320,
    margin: 4,
    errorCorrectionLevel: 'M'
  });
}

export function renderNpciPaymentPrintHtml(
  upi: OrnamentUpiSettingsDto | null,
  qrDataUrl: string | null,
  amount: number,
  headingLabel: string
): string {
  if (!upi || !upi.upiId || upi.upiQrEnabled === false || !qrDataUrl) return '';

  const amountBadge = amount > 0
    ? `<div class="npci-amt">Payable via UPI: <strong>₹ ${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>`
    : `<div class="npci-amt">Scan to Pay (Open Amount UPI QR)</div>`;

  return `
    <div class="npci-payment-strip">
      <div class="npci-qr-wrap">
        <img src="${qrDataUrl}" alt="NPCI UPI QR" class="npci-qr-img" />
        <div class="npci-apps">GPay &bull; PhonePe &bull; Paytm &bull; BHIM</div>
      </div>
      <div class="npci-details">
        <div class="npci-title">${escapeHtml(headingLabel)}</div>
        <div class="npci-id">NPCI UPI ID: <strong>${escapeHtml(upi.upiId)}</strong></div>
        ${amountBadge}
      </div>
    </div>
  `;
}

export const ORNAMENTS_PRINT_BASE_CSS = `
  body { font-family: Arial, sans-serif; color: #0f172a; padding: 20px; margin: 0; }
  .sheet-head, .head {
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 14px; gap: 12px;
  }
  .brand-wrap { display: flex; align-items: center; gap: 12px; }
  .brand-logo { height: 48px; width: 48px; object-fit: contain; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; }
  .brand-crest {
    height: 48px; width: 48px; border-radius: 10px; background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
    color: #fff; font-weight: 800; font-size: 16px; display: flex; align-items: center; justify-content: center;
    letter-spacing: 0.04em; flex-shrink: 0;
  }
  .org-name, .head h1 { margin: 0; font-size: 20px; color: #1e3a8a; }
  .org-addr, .doc-date, .meta-sub, small { margin: 2px 0 0; font-size: 11px; color: #475569; }
  .doc-badge-box { text-align: right; }
  .doc-badge {
    display: inline-block; font-size: 11px; font-weight: bold; color: #1e3a8a;
    background: #eff6ff; padding: 3px 10px; border: 1px solid #bfdbfe; border-radius: 999px;
  }
  .party-meta-bar, .meta {
    display: flex; justify-content: space-between; padding: 10px 12px;
    border: 1px solid #cbd5e1; border-radius: 8px; margin-bottom: 12px; background: #f8fafc; gap: 12px;
  }
  .meta-lbl { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: bold; }
  .net-box { text-align: right; }
  .net-box span { display: block; font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; }
  .net-box strong { display: block; font-size: 14px; color: #1e3a8a; }
  .arrears-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
  .arrear-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
  .arrear-card span { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: bold; }
  .arrear-card strong { display: block; font-size: 13.5px; margin: 3px 0 2px; color: #0f172a; }
  .arrear-card small { display: block; font-size: 10px; color: #64748b; }
  .arrear-card.total { background: #eff6ff; border-color: #93c5fd; }
  .sec-title { font-size: 12px; font-weight: bold; color: #1e3a8a; margin: 12px 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #eff6ff; color: #1e3a8a; }
  .num { text-align: right; }
  .green { color: #059669; }
  .red { color: #dc2626; }
  .blue { color: #2563eb; }
  .narration-box { padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 11px; margin-bottom: 10px; }
  .print-signatory-footer {
    display: flex; justify-content: space-between; align-items: flex-end; gap: 16px;
    margin-top: 18px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #475569;
  }
  .signatory-right { display: flex; align-items: flex-end; gap: 14px; }
  .seal-img { height: 54px; width: 54px; object-fit: contain; opacity: 0.9; }
  .sig-block { text-align: right; min-width: 150px; }
  .sig-img { height: 36px; object-fit: contain; display: block; margin-left: auto; margin-bottom: 4px; }
  .sig-line { border-top: 1px solid #64748b; padding-top: 4px; color: #0f172a; }
  .sig-sub { font-size: 10px; color: #64748b; }
  .npci-payment-strip {
    display: flex; align-items: center; gap: 14px; padding: 10px 12px;
    border: 1px solid #bfdbfe; border-radius: 10px; background: #eff6ff; margin-top: 10px;
  }
  .npci-qr-wrap { text-align: center; flex-shrink: 0; }
  .npci-qr-img { width: 98px; height: 98px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; padding: 3px; display: block; }
  .npci-apps { font-size: 9px; font-weight: 700; color: #1e3a8a; margin-top: 3px; }
  .npci-details { font-size: 11px; color: #1e293b; line-height: 1.45; }
  .npci-title { font-size: 12px; font-weight: 800; color: #1e3a8a; margin-bottom: 2px; }
  .npci-id { font-size: 11.5px; color: #0f172a; }
  .npci-amt { font-size: 11.5px; color: #059669; margin: 2px 0 4px; }
  .npci-bank { font-size: 10.5px; color: #334155; border-top: 1px dashed #93c5fd; padding-top: 4px; margin-top: 4px; }
  @media print { body { padding: 10px; } }
`;

export function openBrandedPrintWindow(title: string, bodyHtml: string, extraCss = ''): void {
  const win = window.open('', '_blank', 'width=980,height=740');
  if (!win) return;

  win.document.write(`
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <style>${ORNAMENTS_PRINT_BASE_CSS}${extraCss}</style>
      </head>
      <body>
        ${bodyHtml}
        <script>
          window.onload = function() {
            var imgs = Array.prototype.slice.call(document.images || []);
            if (imgs.length === 0) { window.print(); return; }
            var done = 0;
            var printed = false;
            var trigger = function() {
              if (!printed) { printed = true; window.print(); }
            };
            imgs.forEach(function(img) {
              if (img.complete) {
                done++;
                if (done >= imgs.length) trigger();
              } else {
                img.addEventListener('load', function() { done++; if (done >= imgs.length) trigger(); });
                img.addEventListener('error', function() { done++; if (done >= imgs.length) trigger(); });
              }
            });
            setTimeout(trigger, 1400);
          };
        </script>
      </body>
    </html>
  `);
  win.document.close();
}

export function openReturnNotePrintWindow(
  brand: OrnamentPrintBrandContext,
  params: {
    docTitle: string;
    docNumber: string;
    dateUtc: string;
    partyLabel: string;
    partyName: string;
    settlementLabel: string;
    reason?: string | null;
    refBillLabel?: string | null;
    refBillNo?: string | null;
    subTotal: number;
    gstAmount: number;
    grandTotal: number;
    items: any[];
  }
): void {
  const logoHtml = renderBrandLogoHtml(brand);
  const footerHtml = renderSignatoryFooterHtml(brand);
  const istDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(new Date(params.dateUtc));

  const rowsHtml = (params.items || []).map((i: any, idx: number) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${escapeHtml(i.itemName)}</strong><br><small>${escapeHtml(i.purity || '')}</small></td>
      <td style="text-align:center;">${i.qty}</td>
      <td style="text-align:right;">${Number(i.grossWeight || 0).toFixed(3)}</td>
      <td style="text-align:right;">${Number(i.netWeight || 0).toFixed(3)}</td>
      <td style="text-align:right;">₹ ${Number(i.ratePerGram || 0).toFixed(2)}</td>
      <td style="text-align:right;">₹ ${Number(i.makingCharges || 0).toFixed(2)}</td>
      <td style="text-align:right;">₹ ${Number(i.gstAmount || 0).toFixed(2)}</td>
      <td style="text-align:right;"><strong>₹ ${Number(i.lineTotal || 0).toFixed(2)}</strong></td>
    </tr>`).join('');

  const bodyHtml = `
    <div class="head">
      <div class="brand-wrap">
        ${logoHtml}
        <div><h1>${escapeHtml(brand.instituteName)}</h1>${brand.branchAddress ? `<div class="org-addr">${escapeHtml(brand.branchAddress)}</div>` : ''}</div>
      </div>
      <div style="text-align:right;">
        <span class="doc-badge">${escapeHtml(params.docTitle)}</span>
        <div class="doc-date">No: <strong>${escapeHtml(params.docNumber)}</strong> &bull; ${istDate}</div>
      </div>
    </div>
    <div class="meta">
      <div><strong>${escapeHtml(params.partyLabel)}:</strong> ${escapeHtml(params.partyName)}${params.refBillNo ? `<br><strong>${escapeHtml(params.refBillLabel || 'Original Bill')}:</strong> ${escapeHtml(params.refBillNo)}` : ''}<br><strong>Reason:</strong> ${escapeHtml(params.reason || '-')}</div>
      <div style="text-align:right;"><strong>Settlement:</strong> ${escapeHtml(params.settlementLabel)}<br><strong>Status:</strong> Confirmed</div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Ornament &amp; Purity</th><th>Qty</th><th>Gross (g)</th><th>Net (g)</th><th>Rate/g</th><th>Making</th><th>GST</th><th>Total</th></tr></thead>
      <tbody>${rowsHtml || '<tr><td colspan="9">No line items recorded.</td></tr>'}</tbody>
    </table>
    <div style="margin-top: 14px; display: flex; justify-content: flex-end;">
      <div style="width: 300px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 12.5px; background: #f8fafc;">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>Taxable SubTotal</span><span>₹ ${Number(params.subTotal).toFixed(2)}</span></div>
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>Total GST</span><span>₹ ${Number(params.gstAmount).toFixed(2)}</span></div>
        <div style="display:flex;justify-content:space-between;border-top:2px solid #1e3a8a;padding-top:8px;font-size:15px;font-weight:bold;color:#1e3a8a;"><span>Net Note Value</span><span>₹ ${Number(params.grandTotal).toFixed(2)}</span></div>
      </div>
    </div>
    ${footerHtml}
  `;

  openBrandedPrintWindow(params.docNumber, bodyHtml);
}
