import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ChequePaymentItem, FeesService } from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

@Component({
  selector: 'app-cheque-clearance-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="chq-shell">
      <div class="dialog-header">
        <div class="header-icon-box">
          <mat-icon>account_balance</mat-icon>
        </div>
        <div class="header-titles">
          <h2 class="main-title">Cheque / DD Clearance &amp; Bounce Tracker</h2>
          <p class="subtitle">
            Track deposited cheques; bouncing automatically restores student invoice dues &amp; reverses Day Book entry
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
        <form [formGroup]="filterForm" class="filter-bar">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Cheque Status</mat-label>
            <mat-select formControlName="status" (selectionChange)="loadCheques()">
              <mat-option value="all">All Cheques</mat-option>
              <mat-option value="Pending">Pending Clearance</mat-option>
              <mat-option value="Deposited">Deposited in Bank</mat-option>
              <mat-option value="Cleared">Cleared</mat-option>
              <mat-option value="Bounced">Bounced (Reversed)</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="bounce-charge-field">
            <mat-label>Bounce Charge (₹)</mat-label>
            <input matInput type="number" min="0" formControlName="defaultBounceCharge" placeholder="Optional" />
          </mat-form-field>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="loadCheques()">
            <mat-icon>refresh</mat-icon> Refresh
          </button>
        </form>

        <div class="table-responsive">
          @if (cheques.length > 0) {
            <table class="chq-table">
              <thead>
                <tr>
                  <th>Receipt &amp; Date (IST)</th>
                  <th>Student &amp; Class</th>
                  <th>Cheque No &amp; Bank</th>
                  <th>Amount (₹)</th>
                  <th>Status</th>
                  <th style="text-align: right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (chq of cheques; track chq.paymentId) {
                  <tr>
                    <td>
                      <strong>{{ chq.receiptNumber }}</strong>
                      <div class="sub"><span [appIstDatetime]="chq.paymentDate" format="date"></span> &bull; {{ chq.invoiceNumber }}</div>
                    </td>
                    <td>
                      <strong>{{ chq.studentName }}</strong>
                      <div class="sub">{{ chq.classOrBatchName }}</div>
                    </td>
                    <td>
                      <strong>#{{ chq.chequeNumber || 'N/A' }}</strong>
                      <div class="sub">{{ chq.chequeBankName || 'Bank not specified' }}</div>
                    </td>
                    <td><strong>₹{{ chq.amountPaid | number:'1.2-2' }}</strong></td>
                    <td>
                      <span class="st-pill" [attr.data-st]="chq.chequeStatus">{{ chq.chequeStatus }}</span>
                    </td>
                    <td style="text-align: right; white-space: nowrap;">
                      @if (!chq.isReversed && chq.chequeStatus !== 'Cleared') {
                        <button type="button" class="mini-btn blue" (click)="updateStatus(chq, 'Cleared')" matTooltip="Mark Cheque Cleared">Cleared</button>
                        @if (chq.chequeStatus === 'Pending') {
                          <button type="button" class="mini-btn amber" (click)="updateStatus(chq, 'Deposited')" matTooltip="Mark Deposited">Deposited</button>
                        }
                        <button type="button" class="mini-btn red" (click)="markBounced(chq)" matTooltip="Mark Bounced & Restore Due">Bounce</button>
                      } @else if (chq.chequeStatus === 'Cleared') {
                        <span class="sub">Cleared</span>
                      } @else {
                        <span class="sub" style="color:#b91c1c;">Reversed</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <div class="empty-msg">No cheque payments found under this filter.</div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .chq-shell { display: flex; flex-direction: column; max-height: 90vh; width: 100%; background: #ffffff; overflow: hidden; }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 12px 18px; display: flex; align-items: center; gap: 12px; flex-shrink: 0;
    }
    .header-icon-box {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); flex-shrink: 0;
    }
    .header-titles {
      flex: 1; min-width: 0;
      .main-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
      .subtitle { margin: 2px 0 0; font-size: 0.76rem; color: #3b82f6; }
    }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }
    .dialog-body { padding: 14px 18px; overflow-y: auto; max-height: calc(90vh - 75px); display: flex; flex-direction: column; gap: 12px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; mat-form-field { min-width: 210px; } .bounce-charge-field { min-width: 220px; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; }
    .table-responsive { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; }
    .chq-table { width: 100%; border-collapse: collapse; font-size: 0.82rem;
      th { background: #f8fafc; padding: 8px 10px; text-align: left; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
      td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; }
      .sub { font-size: 0.72rem; color: #64748b; }
    }
    .st-pill {
      padding: 2px 8px; border-radius: 999px; font-size: 0.73rem; font-weight: 700; background: #fffbeb; color: #b45309;
      &[data-st="Deposited"] { background: #eff6ff; color: #1d4ed8; }
      &[data-st="Cleared"] { background: #dcfce7; color: #166534; }
      &[data-st="Bounced"] { background: #fee2e2; color: #b91c1c; }
    }
    .mini-btn {
      border: none; border-radius: 999px; padding: 4px 10px; font-size: 0.74rem; font-weight: 700; cursor: pointer; margin-left: 4px;
      &.blue { background: #16a34a; color: #fff; }
      &.amber { background: #2563eb; color: #fff; }
      &.red { background: #dc2626; color: #fff; }
    }
    .empty-msg { text-align: center; padding: 28px; color: #64748b; }
  `]
})
export class ChequeClearanceDialogComponent implements OnInit {
  filterForm: FormGroup;
  cheques: ChequePaymentItem[] = [];
  loading = false;
  changed = false;

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialogRef: MatDialogRef<ChequeClearanceDialogComponent>
  ) {
    this.filterForm = this.fb.group({
      status: ['all'],
      defaultBounceCharge: [250]
    });
  }

  ngOnInit(): void {
    this.loadCheques();
  }

  loadCheques(): void {
    this.loading = true;
    this.feesService.getChequePayments(this.filterForm.value.status, this.authService.selectedBranchId() || null).subscribe({
      next: res => { this.cheques = res || []; this.loading = false; },
      error: err => {
        this.loading = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not load cheque records.', 'danger');
      }
    });
  }

  updateStatus(chq: ChequePaymentItem, status: 'Deposited' | 'Cleared'): void {
    this.feesService.updateChequeStatus(chq.paymentId, { status }).subscribe({
      next: res => {
        this.changed = true;
        this.confirmDialog.alert('Updated', res.message, 'success');
        this.loadCheques();
      },
      error: err => this.confirmDialog.alert('Failed', err?.error?.message || 'Could not update cheque status.', 'danger')
    });
  }

  markBounced(chq: ChequePaymentItem): void {
    const fine = Math.max(0, Number(this.filterForm.value.defaultBounceCharge || 0));
    this.confirmDialog.confirm(
      'Mark Cheque Bounced?',
      `Mark Cheque #${chq.chequeNumber || 'N/A'} (₹${chq.amountPaid}) as Bounced? This reverses payment on ${chq.invoiceNumber}${fine > 0 ? ` and adds a ₹${fine} Cheque Bounce Charge` : ''}.`,
      'Yes, Mark Bounced',
      'Cancel',
      'danger'
    ).subscribe(ok => {
      if (!ok) return;
      this.feesService.updateChequeStatus(chq.paymentId, {
        status: 'Bounced',
        bounceChargeAmount: fine > 0 ? fine : null,
        remarks: 'Cheque dishonoured by bank'
      }).subscribe({
        next: res => {
          this.changed = true;
          this.confirmDialog.alert('Cheque Bounced & Invoice Restored', res.message, 'warning');
          this.loadCheques();
        },
        error: err => this.confirmDialog.alert('Failed', err?.error?.message || 'Could not process cheque bounce.', 'danger')
      });
    });
  }

  close(): void { this.dialogRef.close(this.changed); }
}
