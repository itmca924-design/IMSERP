import { AuthService } from '../../core/services/auth.service';
import { StudentLedger, StudentLedgerInvoiceItem, StudentLedgerPaymentItem } from '../../core/services/fees.service';

export interface PrintStudentLedgerOptions {
  branchName?: string | null;
  periodLabel?: string | null;
}

function escapeHtml(val?: string | number | null): string {
  if (val === undefined || val === null) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMoney(n?: number | null): string {
  const num = Number(n || 0);
  return '&#8377;' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtIstDate(iso?: string | null, withTime = false): string {
  if (!iso) return '—';
  let normalized = iso;
  if (!iso.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(iso) && iso.includes('T')) {
    normalized = iso + 'Z';
  }
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: true } : {})
  }).format(d);
}

function resolveModeLabel(mode: number | string | undefined): string {
  const map: Record<string, string> = {
    '1': 'Cash',
    '2': 'UPI',
    '3': 'Bank Transfer',
    '4': 'Cheque',
    '5': 'Card',
    '6': 'Advance Adjustment'
  };
  const key = String(mode ?? '');
  return map[key] || key || 'Cash';
}

function getTenantInitials(name: string): string {
  const words = (name || 'ERP').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'ER';
}

function resolveBranchAddress(authService: AuthService, branchName?: string | null): string {
  const user: any = authService.currentUser();
  const branches: any[] = user?.branches || [];
  const activeBranchId = authService.selectedBranchId() || user?.branchId;
  const match =
    branches.find(b => activeBranchId && b.id?.toLowerCase() === activeBranchId.toLowerCase()) ||
    branches.find(b => branchName && b.name?.toLowerCase() === branchName.toLowerCase()) ||
    branches[0];
  return (match?.address || user?.instituteAddress || user?.address || '').toString().trim();
}

export function printStudentLedgerStatement(
  ledger: StudentLedger,
  authService: AuthService,
  options?: PrintStudentLedgerOptions
): void {
  if (!ledger || typeof document === 'undefined') return;

  const instituteName = authService.getInstituteName();
  const branchName = (options?.branchName || ledger.branchName || authService.getCurrentBranchName() || 'Main Branch').trim();
  const branchAddress = resolveBranchAddress(authService, branchName);
  const logoUrl = authService.getInstituteLogoUrl();
  const sealUrl = authService.getOfficialSealUrl();
  const signatureUrl = authService.getDigitalSignatureUrl();
  const generatedIst = fmtIstDate(new Date().toISOString(), true);
  const initials = getTenantInitials(instituteName);
  const currentUser: any = authService.currentUser();
  const signatoryName = (currentUser?.fullName || 'Accounts Desk').trim();

  const sortedInvoices: StudentLedgerInvoiceItem[] = [...(ledger.invoices || [])].sort((a, b) => {
    const da = new Date(a.dueDate || 0).getTime();
    const db = new Date(b.dueDate || 0).getTime();
    return da - db;
  });

  const activeInvoices = sortedInvoices.filter(i => (i.status || '').trim().toLowerCase() !== 'cancelled');
  const totalBilled = activeInvoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
  const totalPaid = activeInvoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
  const totalDue = Math.max(0, activeInvoices.reduce((s, i) => s + Number(i.dueAmount || 0), 0));

  const paymentsMap = new Map<string, StudentLedgerPaymentItem[]>();
  for (const p of (ledger.payments || [])) {
    if (p.invoiceNumber) {
      const arr = paymentsMap.get(p.invoiceNumber) || [];
      arr.push(p);
      paymentsMap.set(p.invoiceNumber, arr);
    }
  }

  const classDisplay = [
    ledger.className ? ledger.className : '',
    ledger.sectionName ? `(${ledger.sectionName})` : ''
  ].filter(Boolean).join(' ') || ledger.batchName || 'N/A';

  const invoiceRowsHtml = activeInvoices.length > 0
    ? activeInvoices.map((inv, idx) => {
        const items = inv.items || [];
        const headsHtml = items.length > 0
          ? items.map(it => `
              <div class="head-chip">
                <span class="h-name">${escapeHtml(it.headName)}</span>
                <span class="h-amt">${fmtMoney(it.amount)}</span>
              </div>`).join('')
          : `<div class="head-chip"><span class="h-name">${escapeHtml(inv.title || 'Standard Fee')}</span><span class="h-amt">${fmtMoney(inv.totalAmount)}</span></div>`;

        const linkedPmts = paymentsMap.get(inv.invoiceNumber) || [];
        const paidRefHtml = linkedPmts.length > 0
          ? `<div class="paid-refs">${linkedPmts.map(p => `${escapeHtml(p.receiptNumber)} (${fmtIstDate(p.paymentDate)})`).join('<br/>')}</div>`
          : (Number(inv.advanceAdjustedAmount || 0) > 0
              ? `<div class="paid-refs">Advance Adj: ${fmtMoney(inv.advanceAdjustedAmount)}</div>`
              : '');

        const st = (inv.status || '').trim();
        const isPaid = st === 'Paid' || Number(inv.dueAmount || 0) <= 0;
        const isPartial = !isPaid && Number(inv.paidAmount || 0) > 0;

        const statusBadge = isPaid
          ? '<span class="st-pill st-paid">PAID &#10003;</span>'
          : isPartial
            ? '<span class="st-pill st-partial">PARTIAL PAID</span>'
            : '<span class="st-pill st-due">UNPAID / DUE</span>';

        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td>
              <div class="period-title">${escapeHtml(inv.title || inv.invoiceNumber)}</div>
              <div class="inv-meta">Inv: <strong>${escapeHtml(inv.invoiceNumber)}</strong> &bull; Due: ${fmtIstDate(inv.dueDate)}</div>
            </td>
            <td>
              <div class="heads-wrap">${headsHtml}</div>
            </td>
            <td class="num-col">${fmtMoney(inv.totalAmount)}</td>
            <td class="num-col paid-col">
              <div>${fmtMoney(inv.paidAmount)}</div>
              ${paidRefHtml}
            </td>
            <td class="num-col due-col">${fmtMoney(inv.dueAmount)}</td>
            <td class="text-center">${statusBadge}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="7" class="empty-msg">No active fee invoices found in this statement.</td></tr>`;

  const paymentsList = [...(ledger.payments || [])].sort((a, b) => {
    return new Date(b.paymentDate || 0).getTime() - new Date(a.paymentDate || 0).getTime();
  });

  const paymentRowsHtml = paymentsList.length > 0
    ? paymentsList.map((p, idx) => `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td><strong>${escapeHtml(p.receiptNumber)}</strong></td>
          <td>${fmtIstDate(p.paymentDate, true)}</td>
          <td>
            <div>${escapeHtml(p.invoiceTitle || p.invoiceNumber || 'Advance Deposit')}</div>
            ${p.invoiceNumber ? `<div class="inv-meta">${escapeHtml(p.invoiceNumber)}</div>` : ''}
          </td>
          <td>${escapeHtml(resolveModeLabel(p.mode))}${p.transactionRef ? ` <span class="inv-meta">(${escapeHtml(p.transactionRef)})</span>` : ''}</td>
          <td>${escapeHtml(p.remarks || '—')}</td>
          <td class="num-col paid-col"><strong>${fmtMoney(p.amountPaid)}</strong></td>
        </tr>`).join('')
    : `<tr><td colspan="7" class="empty-msg">No verified fee payment receipts recorded yet.</td></tr>`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Student Fee Ledger - ${escapeHtml(ledger.studentName)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .sheet { width: 100%; max-width: 190mm; margin: 0 auto; }
    .letterhead {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      padding: 12px 16px;
      border-radius: 10px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1.5px solid #93c5fd;
      margin-bottom: 12px;
    }
    .lh-left { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
    .crest-box {
      width: 54px; height: 54px; border-radius: 10px; background: #ffffff;
      border: 1.5px solid #bfdbfe; display: flex; align-items: center; justify-content: center;
      overflow: hidden; flex-shrink: 0;
    }
    .crest-box img { width: 100%; height: 100%; object-fit: contain; padding: 3px; }
    .crest-initials { font-size: 18px; font-weight: 800; color: #1e3a8a; }
    .inst-name { font-size: 17px; font-weight: 800; color: #1e3a8a; line-height: 1.2; margin: 0; }
    .inst-meta { font-size: 11px; color: #1e40af; margin-top: 3px; font-weight: 600; }
    .inst-addr { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .lh-right { text-align: right; flex-shrink: 0; }
    .doc-badge {
      display: inline-block; background: #1e3a8a; color: #ffffff;
      padding: 5px 10px; border-radius: 6px; font-size: 10.5px; font-weight: 800; letter-spacing: 0.4px;
    }
    .gen-date { font-size: 10px; color: #334155; margin-top: 5px; }

    .student-box {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px 14px;
      padding: 10px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      margin-bottom: 12px;
      font-size: 11.5px;
    }
    .sb-item { display: flex; flex-direction: column; gap: 2px; }
    .sb-lbl { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.3px; }
    .sb-val { font-weight: 700; color: #0f172a; }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(${Number(ledger.advanceBalance || 0) > 0 ? 4 : 3}, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; background: #ffffff;
    }
    .kpi-lbl { font-size: 9.5px; text-transform: uppercase; font-weight: 700; color: #64748b; }
    .kpi-val { font-size: 15px; font-weight: 800; margin-top: 3px; color: #0f172a; }
    .kpi-paid .kpi-val { color: #15803d; }
    .kpi-due { background: ${totalDue > 0 ? '#fef2f2' : '#f0fdf4'}; border-color: ${totalDue > 0 ? '#fecaca' : '#bbf7d0'}; }
    .kpi-due .kpi-val { color: ${totalDue > 0 ? '#b91c1c' : '#15803d'}; }
    .kpi-adv { background: #eff6ff; border-color: #bfdbfe; }
    .kpi-adv .kpi-val { color: #1d4ed8; }

    .sec-heading {
      font-size: 12px; font-weight: 800; color: #1e3a8a; text-transform: uppercase;
      letter-spacing: 0.4px; margin: 12px 0 6px; padding-bottom: 4px; border-bottom: 1.5px solid #dbeafe;
    }

    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 12px; }
    th {
      background: #eff6ff; color: #1e3a8a; font-weight: 700; font-size: 10px;
      text-transform: uppercase; padding: 7px 6px; border: 1px solid #bfdbfe; text-align: left;
    }
    td { padding: 7px 6px; border: 1px solid #e2e8f0; vertical-align: top; }
    tfoot td { background: #f8fafc; font-weight: 800; border-top: 2px solid #93c5fd; font-size: 11.5px; }
    .text-center { text-align: center; }
    .num-col { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 700; }
    .paid-col { color: #15803d; }
    .due-col { color: #b91c1c; }
    .row-cancelled { opacity: 0.55; text-decoration: line-through; background: #f8fafc; }

    .period-title { font-weight: 700; color: #0f172a; font-size: 11.2px; }
    .inv-meta { font-size: 9.5px; color: #64748b; margin-top: 2px; }
    .paid-refs { font-size: 9px; color: #166534; font-weight: 600; margin-top: 2px; }
    .heads-wrap { display: flex; flex-direction: column; gap: 3px; }
    .head-chip {
      display: flex; justify-content: space-between; gap: 8px;
      padding: 2px 6px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 10px;
    }
    .h-name { color: #334155; }
    .h-amt { font-weight: 700; color: #0f172a; white-space: nowrap; }

    .st-pill {
      display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 9.5px; font-weight: 800; white-space: nowrap;
    }
    .st-paid { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
    .st-partial { background: #dbeafe; color: #1e40af; border: 1px solid #93c5fd; }
    .st-due { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    .st-cancelled { background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; }
    .empty-msg { text-align: center; color: #64748b; padding: 12px; font-style: italic; }

    .footer-sign-row {
      display: flex; justify-content: space-between; align-items: flex-end; margin-top: 20px; padding-top: 10px;
      border-top: 1px dashed #cbd5e1; page-break-inside: avoid;
    }
    .parent-note { font-size: 10px; color: #475569; max-width: 62%; line-height: 1.4; }
    .auth-sign-box { text-align: center; min-width: 170px; position: relative; }
    .auth-images { display: flex; align-items: flex-end; justify-content: center; gap: 10px; min-height: 52px; margin-bottom: 4px; }
    .seal-img { height: 50px; width: auto; object-fit: contain; opacity: 0.9; }
    .sign-img { height: 40px; width: auto; object-fit: contain; }
    .sign-line { border-top: 1.5px solid #334155; padding-top: 3px; font-size: 10.5px; font-weight: 700; color: #0f172a; }
    .sign-sub { font-size: 9.5px; color: #64748b; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="letterhead">
      <div class="lh-left">
        <div class="crest-box">
          ${logoUrl
            ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" />`
            : `<span class="crest-initials">${escapeHtml(initials)}</span>`}
        </div>
        <div>
          <h1 class="inst-name">${escapeHtml(instituteName)}</h1>
          <div class="inst-meta">Campus: ${escapeHtml(branchName)}${options?.periodLabel ? ` &bull; ${escapeHtml(options.periodLabel)}` : ''}</div>
          ${branchAddress ? `<div class="inst-addr">${escapeHtml(branchAddress)}</div>` : ''}
        </div>
      </div>
      <div class="lh-right">
        <div class="doc-badge">STUDENT FEE LEDGER STATEMENT</div>
        <div class="gen-date">Printed (IST): ${escapeHtml(generatedIst)}</div>
      </div>
    </div>

    <div class="student-box">
      <div class="sb-item">
        <span class="sb-lbl">Student Name</span>
        <span class="sb-val">${escapeHtml(ledger.studentName)}</span>
      </div>
      <div class="sb-item">
        <span class="sb-lbl">Class / Batch &amp; Roll No</span>
        <span class="sb-val">${escapeHtml(classDisplay)} &bull; Roll: ${escapeHtml(ledger.rollNumber || '-')}</span>
      </div>
      <div class="sb-item">
        <span class="sb-lbl">Guardian / Father Name</span>
        <span class="sb-val">${escapeHtml(ledger.parentName || '—')}</span>
      </div>
      <div class="sb-item">
        <span class="sb-lbl">Parent Mobile / WhatsApp</span>
        <span class="sb-val">${escapeHtml(ledger.parentWhatsAppPhone || '—')}</span>
      </div>
      <div class="sb-item">
        <span class="sb-lbl">Total Active Invoices</span>
        <span class="sb-val">${activeInvoices.length} Month(s)</span>
      </div>
      <div class="sb-item">
        <span class="sb-lbl">Overall Account Status</span>
        <span class="sb-val" style="color:${totalDue > 0 ? '#b91c1c' : '#15803d'}">
          ${totalDue > 0 ? `Dues Pending (${fmtMoney(totalDue)})` : 'All Clear (Nil Dues)'}
        </span>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-lbl">Total Fee Billed</div>
        <div class="kpi-val">${fmtMoney(totalBilled)}</div>
      </div>
      <div class="kpi-card kpi-paid">
        <div class="kpi-lbl">Total Paid (Received)</div>
        <div class="kpi-val">${fmtMoney(totalPaid)}</div>
      </div>
      <div class="kpi-card kpi-due">
        <div class="kpi-lbl">Net Balance Due</div>
        <div class="kpi-val">${fmtMoney(totalDue)}</div>
      </div>
      ${Number(ledger.advanceBalance || 0) > 0 ? `
        <div class="kpi-card kpi-adv">
          <div class="kpi-lbl">Advance Balance</div>
          <div class="kpi-val">${fmtMoney(ledger.advanceBalance)}</div>
        </div>` : ''}
    </div>

    <div class="sec-heading">1. Month-Wise Fee Charges, Heads &amp; Payment Status</div>
    <table>
      <thead>
        <tr>
          <th style="width:28px" class="text-center">#</th>
          <th style="width:24%">Month / Billing Period</th>
          <th style="width:32%">Fee Heads Applied</th>
          <th style="width:11%;text-align:right">Billed</th>
          <th style="width:13%;text-align:right">Paid</th>
          <th style="width:10%;text-align:right">Due</th>
          <th style="width:10%" class="text-center">Status</th>
        </tr>
      </thead>
      <tbody>
        ${invoiceRowsHtml || `<tr><td colspan="7" class="empty-msg">No fee invoices found for this period.</td></tr>`}
      </tbody>
      ${activeInvoices.length > 0 ? `
        <tfoot>
          <tr>
            <td colspan="3" style="text-align:right">GRAND TOTAL (${activeInvoices.length} Active Invoice${activeInvoices.length === 1 ? '' : 's'}):</td>
            <td class="num-col">${fmtMoney(totalBilled)}</td>
            <td class="num-col paid-col">${fmtMoney(totalPaid)}</td>
            <td class="num-col due-col">${fmtMoney(totalDue)}</td>
            <td class="text-center">${totalDue > 0 ? 'DUE' : 'CLEAR'}</td>
          </tr>
        </tfoot>` : ''}
    </table>

    <div class="sec-heading">2. Verified Fee Payment Receipts History</div>
    <table>
      <thead>
        <tr>
          <th style="width:28px" class="text-center">#</th>
          <th style="width:16%">Receipt No</th>
          <th style="width:18%">Payment Date (IST)</th>
          <th style="width:22%">Month / Invoice</th>
          <th style="width:14%">Mode / Ref</th>
          <th>Remarks</th>
          <th style="width:12%;text-align:right">Paid (&#8377;)</th>
        </tr>
      </thead>
      <tbody>
        ${paymentRowsHtml}
      </tbody>
    </table>

    <div class="footer-sign-row">
      <div class="parent-note">
        <strong>Parent / Guardian Note:</strong> Please verify month-wise applied fee heads, paid receipts, and pending balance above. Contact the Accounts Office with your Receipt Number in case of any discrepancy.
      </div>
      <div class="auth-sign-box">
        ${(sealUrl || signatureUrl) ? `
          <div class="auth-images">
            ${sealUrl ? `<img src="${escapeHtml(sealUrl)}" class="seal-img" alt="Official Seal" />` : ''}
            ${signatureUrl ? `<img src="${escapeHtml(signatureUrl)}" class="sign-img" alt="Authorized Signature" />` : ''}
          </div>` : ''}
        <div class="sign-line">${escapeHtml(signatoryName)}</div>
        <div class="sign-sub">Authorized Signatory / Accounts Desk</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    const win = iframe.contentWindow;
    if (!win) {
      iframe.remove();
      return;
    }
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      setTimeout(() => iframe.remove(), 400);
    };
    win.addEventListener('afterprint', cleanup);
    win.focus();
    win.print();
    setTimeout(cleanup, 3000);
  };

  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 120);
  } else {
    let remaining = imgs.length;
    let printed = false;
    const doneOne = () => {
      remaining--;
      if (remaining <= 0 && !printed) {
        printed = true;
        setTimeout(triggerPrint, 120);
      }
    };
    imgs.forEach(img => {
      if (img.complete) {
        doneOne();
      } else {
        img.addEventListener('load', doneOne, { once: true });
        img.addEventListener('error', doneOne, { once: true });
      }
    });
    setTimeout(() => {
      if (!printed) {
        printed = true;
        triggerPrint();
      }
    }, 1500);
  }
}
