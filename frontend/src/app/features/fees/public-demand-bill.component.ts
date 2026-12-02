import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FeesService } from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import * as QRCode from '../../shared/utils/qr-code';

@Component({
  selector: 'app-public-demand-bill',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="public-bill-page">
      @if (loading) {
        <div class="state-container">
          <mat-spinner diameter="44"></mat-spinner>
          <p class="state-text">Loading Official Demand Bill...</p>
        </div>
      }

      @if (!loading && error) {
        <div class="state-container error-state">
          <mat-icon class="err-icon">error_outline</mat-icon>
          <h2>Demand Bill Not Found</h2>
          <p>{{ error }}</p>
        </div>
      }

      @if (!loading && bill) {
        <div class="bill-wrapper">
          <header class="public-actions-bar no-print">
            <div class="bar-left">
              <div class="verified-chip">
                <mat-icon class="verified-icon">verified</mat-icon>
                <span>Official Fee Demand Bill</span>
              </div>
              <span class="period-pill">{{ bill.periodLabel }}</span>
              @if (bill.isCombinedFamily) {
                <span class="family-pill">👨‍👩‍👧‍👦 Combined Siblings Bill</span>
              }
            </div>
            <div class="bar-actions">
              <button mat-flat-button color="primary" (click)="printBill()">
                <mat-icon>print</mat-icon>
                <span>Print / Save PDF</span>
              </button>
            </div>
          </header>

          <article class="bill-card">
            <div class="bill-header">
              <div class="inst-left">
                @if (logoUrl) {
                  <img [src]="logoUrl" alt="Institute Logo" class="inst-logo">
                }
                <div>
                  <h1 class="inst-name">{{ bill.instituteName }}</h1>
                  @if (bill.branchName) {
                    <div class="inst-meta">Campus: {{ bill.branchName }}</div>
                  }
                  @if (bill.instituteAddress) {
                    <div class="inst-meta">{{ bill.instituteAddress }}</div>
                  }
                  @if (bill.institutePhone) {
                    <div class="inst-meta">Contact: {{ bill.institutePhone }}</div>
                  }
                </div>
              </div>
              <div class="bill-badge-box">
                <div class="badge-title">DEMAND BILL</div>
                <div class="badge-sub">माँग पर्ची • {{ bill.periodLabel }}</div>
                <div class="badge-time">
                  Generated (IST): <span [appIstDatetime]="bill.generatedAtIst" format="shortDatetime"></span>
                </div>
              </div>
            </div>

            <div class="parent-summary-bar">
              <div><strong>Parent / Guardian:</strong> {{ bill.parentName || 'Parent' }}</div>
              @if (bill.parentPhone) {
                <div><strong>WhatsApp:</strong> {{ bill.parentPhone }}</div>
              }
              <div class="grand-due-chip">
                Total Net Due: ₹{{ bill.grandTotalDue | number:'1.0-0' }}
              </div>
            </div>

            @for (st of bill.students; track st.studentId) {
              <section class="student-section">
                <div class="student-banner">
                  <div class="st-title">
                    <span class="st-name">{{ st.studentName }}</span>
                    <span class="st-meta">Adm: {{ st.admissionNumber || 'N/A' }}</span>
                    @if (st.rollNumber) {
                      <span class="st-meta">Roll: {{ st.rollNumber }}</span>
                    }
                    <span class="st-meta">Class: {{ st.className }}{{ st.sectionName ? '-' + st.sectionName : '' }}</span>
                  </div>
                  <div class="st-due">Student Due: ₹{{ st.totalBalanceDue | number:'1.0-0' }}</div>
                </div>

                <div class="table-responsive">
                  <table class="bill-table">
                    <thead>
                      <tr>
                        <th>Fee Period / Particulars</th>
                        <th class="num">Billed</th>
                        <th class="num">Paid</th>
                        <th class="num">Net Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (inv of st.invoices; track inv.invoiceId) {
                        <tr class="inv-row">
                          <td>
                            <div class="inv-title">
                              <strong>{{ inv.periodLabel }}</strong>
                              @if (inv.isArrear) {
                                <span class="arrear-tag">Arrear</span>
                              }
                            </div>
                            @if (inv.items?.length) {
                              <div class="head-list">
                                @for (li of inv.items; track $index) {
                                  <span class="head-chip">{{ li.headName }}: ₹{{ li.amount | number:'1.0-0' }}</span>
                                }
                              </div>
                            }
                          </td>
                          <td class="num">₹{{ inv.totalAmount | number:'1.0-0' }}</td>
                          <td class="num paid">₹{{ inv.paidAmount | number:'1.0-0' }}</td>
                          <td class="num due">₹{{ inv.balanceDue | number:'1.0-0' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </section>
            }

            <div class="bill-footer">
              <div class="footer-note">
                <div><strong>TOTAL PAYABLE BALANCE:</strong> <span class="big-due">₹{{ bill.grandTotalDue | number:'1.2-2' }}</span></div>
                <p class="note-sub">Please pay before the due date via school fee counter or UPI QR.</p>
              </div>
              @if (qrDataUrl) {
                <div class="qr-box">
                  <img [src]="qrDataUrl" alt="UPI QR" class="qr-img">
                  <span>Scan UPI to Pay ₹{{ bill.grandTotalDue | number:'1.0-0' }}</span>
                </div>
              }
            </div>
          </article>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .public-bill-page { min-height: 100vh; background: #f1f5f9; padding: 20px 12px 40px; }
    .state-container { max-width: 480px; margin: 80px auto; background: #fff; border-radius: 14px; padding: 36px 24px; text-align: center; box-shadow: 0 4px 20px rgba(15,23,42,0.08); display: flex; flex-direction: column; align-items: center; gap: 12px; }
    .err-icon { font-size: 48px; width: 48px; height: 48px; color: #dc2626; }
    .bill-wrapper { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .public-actions-bar { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
    .bar-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .verified-chip { display: inline-flex; align-items: center; gap: 5px; background: #2563eb; color: #fff; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .verified-icon { font-size: 16px; width: 16px; height: 16px; }
    .period-pill { background: #fff; color: #1e3a8a; border: 1px solid #bfdbfe; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .family-pill { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .bill-card { background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; box-shadow: 0 4px 16px rgba(15,23,42,0.06); display: flex; flex-direction: column; gap: 16px; }
    .bill-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 14px; border-bottom: 2px solid #e2e8f0; padding-bottom: 14px; }
    .inst-left { display: flex; align-items: center; gap: 12px; }
    .inst-logo { width: 56px; height: 56px; border-radius: 10px; object-fit: cover; border: 1px solid #e2e8f0; }
    .inst-name { margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; }
    .inst-meta { font-size: 12px; color: #475569; margin-top: 2px; }
    .bill-badge-box { text-align: right; }
    .badge-title { display: inline-block; background: #dc2626; color: #fff; font-weight: 800; font-size: 13px; padding: 4px 12px; border-radius: 6px; letter-spacing: 0.5px; }
    .badge-sub { font-size: 12px; font-weight: 600; color: #1e3a8a; margin-top: 4px; }
    .badge-time { font-size: 11px; color: #64748b; margin-top: 2px; }
    .parent-summary-bar { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 13px; color: #1e293b; }
    .grand-due-chip { background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; padding: 4px 12px; border-radius: 999px; font-weight: 800; font-size: 14px; }
    .student-section { border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
    .student-banner { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    .st-title { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .st-name { font-size: 15px; font-weight: 800; color: #1e3a8a; }
    .st-meta { font-size: 12px; color: #3b82f6; background: #fff; padding: 2px 8px; border-radius: 999px; border: 1px solid #bfdbfe; font-weight: 600; }
    .st-due { font-size: 13px; font-weight: 800; color: #b91c1c; }
    .table-responsive { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .bill-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .bill-table th { background: #f8fafc; color: #475569; font-weight: 700; text-align: left; padding: 8px 12px; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .bill-table th.num, .bill-table td.num { text-align: right; white-space: nowrap; }
    .bill-table td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
    .bill-table td.paid { color: #15803d; font-weight: 600; }
    .bill-table td.due { color: #dc2626; font-weight: 700; }
    .inv-title { display: flex; align-items: center; gap: 6px; }
    .arrear-tag { background: #fef3c7; color: #b45309; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px; border: 1px solid #fde68a; }
    .head-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .head-chip { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 1px 6px; font-size: 11px; color: #475569; }
    .bill-footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; border-top: 2px solid #e2e8f0; padding-top: 14px; }
    .big-due { font-size: 20px; font-weight: 900; color: #dc2626; margin-left: 6px; }
    .note-sub { margin: 4px 0 0; font-size: 12px; color: #64748b; }
    .qr-box { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; color: #1e3a8a; }
    .qr-img { width: 96px; height: 96px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 4px; background: #fff; }
    @media print {
      .no-print { display: none !important; }
      .public-bill-page { background: #fff; padding: 0; }
      .bill-card { box-shadow: none; border: none; padding: 0; }
    }
  `]
})
export class PublicDemandBillComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private feesService = inject(FeesService);
  private authService = inject(AuthService);

  loading = true;
  error = '';
  bill: any = null;
  logoUrl = '';
  qrDataUrl = '';

  ngOnInit(): void {
    const studentId = this.route.snapshot.paramMap.get('studentId');
    if (!studentId) {
      this.loading = false;
      this.error = 'Invalid demand bill link.';
      return;
    }

    const qp = this.route.snapshot.queryParamMap;
    this.feesService.getPublicDemandBill(studentId, {
      cycleType: qp.get('cycle') || 'Monthly',
      year: qp.get('year') ? Number(qp.get('year')) : null,
      month: qp.get('month') ? Number(qp.get('month')) : null,
      quarter: qp.get('quarter') ? Number(qp.get('quarter')) : null,
      halfYear: qp.get('halfYear') ? Number(qp.get('halfYear')) : null,
      includeArrears: qp.get('includeArrears') !== 'false',
      family: qp.get('family') !== '0'
    }).subscribe({
      next: async (res) => {
        this.bill = res;
        this.logoUrl = this.authService.resolveLogoUrl(res?.instituteLogoUrl) || '';
        if (res?.upiId && res?.grandTotalDue > 0) {
          const upiUri = `upi://pay?pa=${res.upiId}&pn=${encodeURIComponent(res.instituteName || 'School')}&am=${Number(res.grandTotalDue).toFixed(2)}&cu=INR&tn=${encodeURIComponent('Fee Demand Bill')}`;
          try {
            this.qrDataUrl = await QRCode.toDataURL(upiUri, { width: 220, margin: 1 });
          } catch {}
        }
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || 'Unable to load Demand Bill.';
      }
    });
  }

  printBill(): void {
    window.print();
  }
}
