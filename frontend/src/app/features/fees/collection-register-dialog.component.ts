import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatTabsModule } from '@angular/material/tabs';
import { CollectionRegisterResponse, FeesService, YearlyCollectionResponse } from '../../core/services/fees.service';
import { SchoolClassDto } from '../../core/services/school.service';
import { BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { GoogleCalendarSyncDialogComponent } from './google-calendar-sync-dialog.component';

export interface CollectionRegisterDialogData {
  schoolClasses: SchoolClassDto[];
  batches: BatchDto[];
}

@Component({
  selector: 'app-collection-register-dialog',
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
    MatProgressBarModule,
    MatTooltipModule,
    MatTabsModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="reg-shell">
      <div class="dialog-header">
        <div class="header-icon-box">
          <mat-icon>analytics</mat-icon>
        </div>
        <div class="header-titles">
          <h2 class="main-title">Receipt &amp; Fee-Head Collection Register</h2>
          <p class="subtitle">
            Complete Cash / UPI / Bank / Cheque settlement register with Fee Head summary &bull;
            <strong>{{ authService.getInstituteName() }}</strong>
          </p>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <div class="dialog-body">
        <mat-tab-group animationDuration="150ms" (selectedIndexChange)="onTabChanged($event)">
          <mat-tab label="Receipt-Wise &amp; Fee-Head Register">
            <div class="tab-pad">
        <form [formGroup]="filterForm" (ngSubmit)="loadRegister()" class="filters-grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>From Date (IST)</mat-label>
            <input matInput type="date" formControlName="fromDate" />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>To Date (IST)</mat-label>
            <input matInput type="date" formControlName="toDate" />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Payment Mode</mat-label>
            <mat-select formControlName="paymentMode">
              <mat-option [value]="null">All Modes</mat-option>
              <mat-option [value]="0">Cash Only</mat-option>
              <mat-option [value]="1">UPI Only</mat-option>
              <mat-option [value]="2">Bank Transfer Only</mat-option>
              <mat-option [value]="3">Cheque Only</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Class Filter</mat-label>
            <mat-select formControlName="classId" (selectionChange)="onClassChanged()">
              <mat-option [value]="null">All Classes</mat-option>
              @for (c of data.schoolClasses; track c.id) {
                <mat-option [value]="c.id">{{ c.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          @if (authService.hasCoachingModule()) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Coaching Batch (Class-Filtered)</mat-label>
              <mat-select formControlName="batchId">
                <mat-option [value]="null">All Batches</mat-option>
                @for (b of filteredBatches; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          <div class="filter-btns">
            <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="loading">
              <mat-icon>search</mat-icon> Load Register
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="!register || register.rows.length === 0" (click)="exportCsv()">
              <mat-icon>download</mat-icon> Export Excel (CSV)
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="!register || register.rows.length === 0" (click)="printRegister()">
              <mat-icon>print</mat-icon> Print Register
            </button>
          </div>
        </form>

        @if (register) {
          <div class="kpi-grid">
            <div class="kpi-box primary">
              <span>Total Collected ({{ register.totalReceipts }} Receipts)</span>
              <strong>₹{{ register.totalCollected | number:'1.0-0' }}</strong>
            </div>
            <div class="kpi-box green">
              <span>Cash Collected</span>
              <strong>₹{{ register.cashTotal | number:'1.0-0' }}</strong>
            </div>
            <div class="kpi-box blue">
              <span>UPI / QR</span>
              <strong>₹{{ register.upiTotal | number:'1.0-0' }}</strong>
            </div>
            <div class="kpi-box purple">
              <span>Bank / Cheque</span>
              <strong>₹{{ (register.bankTotal + register.chequeTotal) | number:'1.0-0' }}</strong>
            </div>
          </div>

          @if (register.headTotals.length > 0) {
            <div class="heads-chip-strip">
              <span class="hcs-lbl">Fee-Head Totals:</span>
              @for (ht of register.headTotals; track ht.headName) {
                <span class="head-total-pill">
                  {{ ht.headName }}: <strong>₹{{ ht.totalCollected | number:'1.0-0' }}</strong> ({{ ht.receiptCount }})
                </span>
              }
            </div>
          }

          <div class="table-responsive">
            @if (register.rows.length > 0) {
              <table class="reg-table">
                <thead>
                  <tr>
                    <th class="col-rec">Receipt &amp; Date (IST)</th>
                    <th class="col-stu">Student</th>
                    <th class="col-cls">Class / Batch</th>
                    <th class="col-mode">Mode &amp; Ref</th>
                    <th class="col-heads">Heads Breakdown</th>
                    <th class="col-tot" style="text-align: right;">Total (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of register.rows; track row.receiptNumber) {
                    <tr>
                      <td class="col-rec">
                        <strong class="rec-no">{{ row.receiptNumber }}</strong>
                        <div class="sub"><span [appIstDatetime]="row.paymentDate" format="shortDatetime"></span></div>
                      </td>
                      <td class="col-stu">
                        <strong>{{ row.studentName }}</strong>
                        <div class="sub">Roll: {{ row.rollNumber || 'N/A' }}</div>
                      </td>
                      <td class="col-cls">{{ row.classOrBatchName || 'N/A' }}</td>
                      <td class="col-mode">
                        <span class="mode-tag">{{ row.modeDisplay }}</span>
                        @if (row.transactionRef) {
                          <div class="sub ref-txt">Ref: {{ row.transactionRef }}</div>
                        }
                      </td>
                      <td class="col-heads"><div class="heads-txt">{{ row.headSummary }}</div></td>
                      <td class="col-tot" style="text-align: right;"><strong>₹{{ row.totalAmount | number:'1.2-2' }}</strong></td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else {
              <div class="empty-msg">No fee receipts found for the selected date range &amp; filters.</div>
            }
          </div>
        }
            </div>
          </mat-tab>

          <mat-tab label="Yearly 12-Month &amp; Google Calendar">
            <div class="tab-pad">
              <form [formGroup]="yearlyForm" class="yearly-filters">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Year</mat-label>
                  <mat-select formControlName="year" (selectionChange)="loadYearly()">
                    @for (yr of yearlyYears; track yr) {
                      <mat-option [value]="yr">{{ yr }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Period Mode</mat-label>
                  <mat-select formControlName="periodType" (selectionChange)="loadYearly()">
                    <mat-option value="Calendar">Calendar Year (Jan – Dec)</mat-option>
                    <mat-option value="Financial">Financial Year (Apr – Mar)</mat-option>
                  </mat-select>
                </mat-form-field>
                <div class="yearly-btns">
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openGoogleSyncSetup()">
                    <mat-icon>event_available</mat-icon> Google Calendar Setup
                  </button>
                  <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="!yearlyReport" (click)="downloadYearlyIcs()">
                    <mat-icon>calendar_add_on</mat-icon> Export .ics
                  </button>
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openFullYearlyPage()">
                    <mat-icon>open_in_new</mat-icon> Open Full Calendar Page
                  </button>
                </div>
              </form>

              @if (yearlyReport) {
                <div class="kpi-grid">
                  <div class="kpi-box primary">
                    <span>Net Annual Collection ({{ yearlyReport.periodLabel }})</span>
                    <strong>₹{{ yearlyReport.totalNetCollection | number:'1.0-0' }}</strong>
                  </div>
                  <div class="kpi-box green">
                    <span>Cash Counter</span>
                    <strong>₹{{ yearlyReport.totalCash | number:'1.0-0' }}</strong>
                  </div>
                  <div class="kpi-box blue">
                    <span>UPI / Bank / Cheque</span>
                    <strong>₹{{ (yearlyReport.totalUpi + yearlyReport.totalBank + yearlyReport.totalCheque) | number:'1.0-0' }}</strong>
                  </div>
                  <div class="kpi-box purple">
                    <span>Refunds Deducted</span>
                    <strong>-₹{{ yearlyReport.totalRefunds | number:'1.0-0' }}</strong>
                  </div>
                </div>

                <div class="table-responsive" style="margin-top: 10px;">
                  <table class="reg-table">
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th style="text-align:right">Receipts</th>
                        <th style="text-align:right">Cash (₹)</th>
                        <th style="text-align:right">UPI / Bank (₹)</th>
                        <th style="text-align:right">Refunds (₹)</th>
                        <th style="text-align:right">Net Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of yearlyReport.months; track m.monthKey) {
                        <tr>
                          <td><strong>{{ m.monthLabel }}</strong></td>
                          <td style="text-align:right">{{ m.receiptsCount }}</td>
                          <td style="text-align:right">₹{{ m.cashTotal | number:'1.0-0' }}</td>
                          <td style="text-align:right">₹{{ (m.upiTotal + m.bankTotal + m.chequeTotal) | number:'1.0-0' }}</td>
                          <td style="text-align:right;color:#b91c1c">-₹{{ m.refundsTotal | number:'1.0-0' }}</td>
                          <td style="text-align:right;color:#047857"><strong>₹{{ m.netCollection | number:'1.2-2' }}</strong></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          </mat-tab>
        </mat-tab-group>
      </div>
    </div>
  `,
  styles: [`
    .reg-shell, .reg-shell * { box-sizing: border-box; }
    .reg-shell { display: flex; flex-direction: column; max-height: 92vh; width: 100%; max-width: 100%; background: #ffffff; overflow: hidden; }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 12px 18px;
      display: flex; align-items: center; gap: 12px; flex-shrink: 0;
    }
    .header-icon-box {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); flex-shrink: 0;
    }
    .header-titles {
      flex: 1; min-width: 0;
      .main-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
      .subtitle { margin: 2px 0 0; font-size: 0.76rem; color: #3b82f6; strong { color: #1e40af; } }
    }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }
    .dialog-body { padding: 14px 18px; overflow-y: auto; overflow-x: hidden; max-height: calc(92vh - 75px); width: 100%; max-width: 100%; display: flex; flex-direction: column; gap: 14px; }
    :host ::ng-deep .mat-mdc-tab-group,
    :host ::ng-deep .mat-mdc-tab-body-wrapper,
    :host ::ng-deep .mat-mdc-tab-body,
    :host ::ng-deep .mat-mdc-tab-body-content { max-width: 100% !important; overflow-x: hidden !important; }
    .filters-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; align-items: start; mat-form-field { width: 100%; min-width: 0; } }
    .filter-btns { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .kpi-box {
      padding: 10px 14px; border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc; min-width: 0;
      span { display: block; font-size: 0.72rem; color: #64748b; font-weight: 700; }
      strong { font-size: 1.15rem; color: #0f172a; font-weight: 800; }
      &.primary { background: #eff6ff; border-color: #bfdbfe; strong { color: #1e3a8a; } }
      &.green { background: #ecfdf5; border-color: #a7f3d0; strong { color: #047857; } }
      &.blue { background: #f0f9ff; border-color: #bae6fd; strong { color: #0369a1; } }
      &.purple { background: #f5f3ff; border-color: #ddd6fe; strong { color: #5b21b6; } }
    }
    .heads-chip-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; }
    .hcs-lbl { font-size: 0.76rem; font-weight: 700; color: #334155; }
    .head-total-pill { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 2px 10px; font-size: 0.75rem; color: #334155; }
    .table-responsive { width: 100%; max-width: 100%; overflow-x: hidden; border: 1px solid #e2e8f0; border-radius: 8px; }
    .reg-table { width: 100%; max-width: 100%; border-collapse: collapse; font-size: 0.81rem; table-layout: fixed;
      th { background: #f8fafc; padding: 9px 10px; text-align: left; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; white-space: normal; line-height: 1.25; }
      td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: top; color: #0f172a; overflow-wrap: break-word; word-break: break-word; }
      .col-rec { width: 20%; }
      .col-stu { width: 17%; }
      .col-cls { width: 11%; }
      .col-mode { width: 13%; }
      .col-heads { width: 27%; }
      .col-tot { width: 12%; white-space: nowrap; }
      .rec-no { font-size: 0.78rem; }
      .sub { font-size: 0.72rem; color: #64748b; }
      .ref-txt { overflow-wrap: anywhere; }
      .mode-tag { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #eff6ff; color: #1d4ed8; font-weight: 700; font-size: 0.74rem; }
      .heads-txt { font-size: 0.76rem; color: #334155; white-space: normal; line-height: 1.38; }
    }
    .empty-msg { text-align: center; padding: 28px; color: #64748b; }
    @media (max-width: 820px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .table-responsive { overflow-x: auto; -webkit-overflow-scrolling: touch; }
      .reg-table { table-layout: auto; min-width: 680px; }
    }
    .tab-pad { padding-top: 14px; width: 100%; max-width: 100%; min-width: 0; overflow-x: hidden; display: flex; flex-direction: column; gap: 12px; }
    .yearly-filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; mat-form-field { min-width: 170px; flex: 0 1 auto; } }
    .yearly-btns { display: flex; flex-wrap: wrap; gap: 8px; }
  `]
})
export class CollectionRegisterDialogComponent implements OnInit {
  filterForm: FormGroup;
  yearlyForm: FormGroup;
  yearlyYears: number[] = [];
  register: CollectionRegisterResponse | null = null;
  yearlyReport: YearlyCollectionResponse | null = null;
  loading = false;

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private router: Router,
    private dialogRef: MatDialogRef<CollectionRegisterDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: CollectionRegisterDialogData
  ) {
    const now = new Date();
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
    const curYr = Number(todayIst.slice(0, 4)) || 2027;
    this.yearlyYears = [curYr - 2, curYr - 1, curYr, curYr + 1];
    const monthStart = `${todayIst.substring(0, 7)}-01`;
    this.filterForm = this.fb.group({
      fromDate: [monthStart],
      toDate: [todayIst],
      paymentMode: [null],
      classId: [null],
      batchId: [null]
    });
    this.yearlyForm = this.fb.group({
      year: [curYr],
      periodType: ['Calendar']
    });
  }

  onTabChanged(idx: number): void {
    if (idx === 1 && !this.yearlyReport) {
      this.loadYearly();
    }
  }

  loadYearly(): void {
    const v = this.yearlyForm.value;
    this.loading = true;
    this.feesService.getYearlyCollectionSummary({
      year: v.year,
      periodType: v.periodType,
      branchId: this.authService.selectedBranchId() || null
    }).subscribe({
      next: res => { this.yearlyReport = res; this.loading = false; },
      error: () => { this.loading = false; }
    });
  }

  openGoogleSyncSetup(): void {
    this.dialog.open(GoogleCalendarSyncDialogComponent, {
      width: 'min(640px, 95vw)',
      maxWidth: '95vw',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog'
    });
  }

  downloadYearlyIcs(): void {
    const v = this.yearlyForm.value;
    this.feesService.downloadYearlyCollectionIcs({
      year: v.year,
      periodType: v.periodType,
      branchId: this.authService.selectedBranchId() || null
    }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `IMSERP-Collection-${v.year}.ics`;
        a.click();
        URL.revokeObjectURL(url);
      }
    });
  }

  openFullYearlyPage(): void {
    this.dialogRef.close();
    this.router.navigate(['/fees/yearly-collection']);
  }

  get filteredBatches(): BatchDto[] {
    const cid = this.filterForm.value.classId;
    if (!cid) return this.data.batches || [];
    return (this.data.batches || []).filter(b => b.classId === cid);
  }

  ngOnInit(): void {
    this.loadRegister();
  }

  onClassChanged(): void {
    const cid = this.filterForm.value.classId;
    const bid = this.filterForm.value.batchId;
    if (bid && cid && !this.filteredBatches.some(b => b.id === bid)) {
      this.filterForm.patchValue({ batchId: null });
    }
  }

  loadRegister(): void {
    const v = this.filterForm.value;
    this.loading = true;
    this.feesService.getCollectionRegister({
      fromDate: v.fromDate,
      toDate: v.toDate,
      branchId: this.authService.selectedBranchId() || null,
      classId: v.classId,
      batchId: v.batchId,
      paymentMode: v.paymentMode
    }).subscribe({
      next: res => { this.register = res; this.loading = false; },
      error: err => {
        this.loading = false;
        this.confirmDialog.alert('Load Failed', err?.error?.message || 'Could not load collection register.', 'danger');
      }
    });
  }

  exportCsv(): void {
    if (!this.register) return;
    const esc = (s: any) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const headers = ['Receipt No', 'Date (IST)', 'Student', 'Roll No', 'Class / Batch', 'Mode', 'Txn Ref', 'Cash', 'UPI', 'Bank', 'Cheque', 'Library Fine', 'Advance', 'Total', 'Heads'];
    const lines = [headers.map(esc).join(',')];
    for (const r of this.register.rows) {
      const istDt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(r.paymentDate));
      lines.push([
        r.receiptNumber, istDt, r.studentName, r.rollNumber || '', r.classOrBatchName || '',
        r.modeDisplay, r.transactionRef || '', r.cashAmount, r.upiAmount, r.bankAmount, r.chequeAmount,
        r.libraryFineAmount, r.advanceAmount, r.totalAmount, r.headSummary
      ].map(esc).join(','));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Fee_Collection_Register_${this.register.fromDateIst}_to_${this.register.toDateIst}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  printRegister(): void {
    if (!this.register) return;
    const inst = this.authService.getInstituteName() || 'Institute';
    const branch = this.authService.getCurrentBranchName() || 'Main Campus';
    const rowsHtml = this.register.rows.map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${r.receiptNumber}</strong><br><small>${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }).format(new Date(r.paymentDate))}</small></td>
        <td>${r.studentName} (${r.rollNumber || 'N/A'})</td>
        <td>${r.classOrBatchName || ''}</td>
        <td>${r.modeDisplay}${r.transactionRef ? '<br><small>' + r.transactionRef + '</small>' : ''}</td>
        <td><small>${r.headSummary}</small></td>
        <td style="text-align:right"><strong>₹${r.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
      </tr>`).join('');

    const w = window.open('', '_blank', 'width=980,height=720');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Collection Register</title>
      <style>body{font-family:Arial,sans-serif;padding:18px;color:#0f172a}h2{margin:0}p{margin:4px 0 12px;color:#475569;font-size:13px}
      .sum{display:flex;gap:16px;margin-bottom:12px;font-size:13px}table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#eff6ff}</style></head><body>
      <h2>${inst} — Fee Collection Register</h2>
      <p>${branch} | Period: ${this.register.fromDateIst} to ${this.register.toDateIst} | Total Receipts: ${this.register.totalReceipts}</p>
      <div class="sum">
        <span><strong>Total Collected:</strong> ₹${this.register.totalCollected.toLocaleString('en-IN')}</span>
        <span><strong>Cash:</strong> ₹${this.register.cashTotal.toLocaleString('en-IN')}</span>
        <span><strong>UPI:</strong> ₹${this.register.upiTotal.toLocaleString('en-IN')}</span>
        <span><strong>Bank:</strong> ₹${this.register.bankTotal.toLocaleString('en-IN')}</span>
        <span><strong>Cheque:</strong> ₹${this.register.chequeTotal.toLocaleString('en-IN')}</span>
      </div>
      <table><thead><tr><th>#</th><th>Receipt & Date</th><th>Student</th><th>Class</th><th>Mode & Ref</th><th>Heads</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  }

  close(): void { this.dialogRef.close(); }
}
