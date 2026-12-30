import { Component, Inject, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormControl, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  FeesService,
  FeeInvoicePagedItem,
  FeeInvoiceItem,
  FeeHead,
  ClassFeeStructureItem
} from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface AddExtraFeeItemDialogData {
  invoice: FeeInvoicePagedItem;
}

@Component({
  selector: 'app-add-extra-fee-item-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="extra-fee-dialog">
      <!-- Light Blue Gradient Header (ERP Standard) -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-wrap">
            <mat-icon>post_add</mat-icon>
          </div>
          <div class="header-titles">
            <h2 mat-dialog-title class="main-title">Add Extra Fee / Charge (+₹)</h2>
            <p class="subtitle">
              Add an additional charge onto <strong>{{ data.invoice.invoiceNumber }}</strong> without reversing existing payments
            </p>
          </div>
        </div>
        <button
          type="button"
          class="close-btn"
          (click)="close()"
          [disabled]="saving"
          matTooltip="Close"
          mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <mat-dialog-content class="dialog-content">
        @if (loading) {
          <div class="single-loader-wrap">
            <mat-spinner diameter="40"></mat-spinner>
            <span>Loading fee heads &amp; invoice details...</span>
          </div>
        } @else {
          <!-- Student & Invoice Context Banner -->
          <div class="student-banner">
            <div class="banner-info">
              <div class="st-name-line">
                <strong class="st-name">{{ data.invoice.studentName }}</strong>
                @if (data.invoice.rollNumber) {
                  <span class="st-roll">Roll #{{ data.invoice.rollNumber }}</span>
                }
                @if (data.invoice.className) {
                  <span class="meta-chip">{{ data.invoice.className }}@if (data.invoice.sectionName) { ({{ data.invoice.sectionName }}) }</span>
                }
                @if (data.invoice.batchName) {
                  <span class="meta-chip batch">{{ data.invoice.batchName }}</span>
                }
              </div>
              <div class="inv-title-line">
                <mat-icon class="mini-ic">calendar_month</mat-icon>
                <span>{{ data.invoice.title }}</span>
                <span class="status-pill" [class.paid]="currentStatus === 'Paid'" [class.partial]="currentStatus === 'Partial'">
                  {{ currentStatus }}
                </span>
              </div>
            </div>
            <div class="banner-stats">
              <div class="stat-pill">
                <span class="lbl">Current Total</span>
                <strong>₹{{ currentTotal | number:'1.2-2' }}</strong>
              </div>
              <div class="stat-pill protected">
                <span class="lbl">Already Paid (Safe)</span>
                <strong>₹{{ currentPaid | number:'1.2-2' }}</strong>
              </div>
              <div class="stat-pill due">
                <span class="lbl">Current Due</span>
                <strong>₹{{ currentDue | number:'1.2-2' }}</strong>
              </div>
            </div>
          </div>

          <!-- Protection Assurance Note -->
          <div class="safety-banner">
            <mat-icon class="safety-ic">verified_user</mat-icon>
            <span>
              Previously collected receipts (<strong>₹{{ currentPaid | number:'1.2-2' }}</strong>) and Day Book entries stay
              <strong>100% untouched</strong>. Adding an extra fee only updates the remaining collectable balance on this invoice.
            </span>
          </div>

          <!-- Main 2-Column Workspace (Left: Add New Charge + Preview | Right: Existing / Editable Heads) -->
          <div class="two-col-workspace">
            <div class="left-col">
              <!-- Reactive Form Section -->
              <form [formGroup]="addFeeForm" class="add-fee-form">
            <div class="mode-switch-row">
              <button
                type="button"
                class="mode-chip-btn"
                [class.active]="addFeeForm.value.entryMode === 'catalog'"
                (click)="setEntryMode('catalog')">
                <mat-icon>category</mat-icon>
                <span>Select from Fee Heads Master</span>
              </button>
              <button
                type="button"
                class="mode-chip-btn"
                [class.active]="addFeeForm.value.entryMode === 'custom'"
                (click)="setEntryMode('custom')">
                <mat-icon>edit_note</mat-icon>
                <span>Custom Charge / Fine</span>
              </button>
            </div>

            <div class="form-grid">
              @if (addFeeForm.value.entryMode === 'catalog') {
                <mat-form-field appearance="outline" class="grid-full">
                  <mat-label>Choose Fee Head (Master)</mat-label>
                  <mat-select formControlName="feeHeadId">
                    @if (matrixFeeHeads.length > 0) {
                      <mat-optgroup label="Assigned Class / Batch Matrix Heads">
                        @for (h of matrixFeeHeads; track h.id) {
                          <mat-option [value]="h.id">
                            {{ h.name }} ({{ h.code }}) — Matrix: ₹{{ getSuggestedRate(h.id) | number:'1.0-0' }}
                            @if (getExistingHeadAmount(h) !== null) {
                              <span> • Already in Bill (₹{{ getExistingHeadAmount(h) | number:'1.0-0' }})</span>
                            }
                          </mat-option>
                        }
                      </mat-optgroup>
                    }
                    @if (otherFeeHeads.length > 0) {
                      <mat-optgroup [label]="matrixFeeHeads.length > 0 ? 'Other Active Fee Heads' : 'Active Fee Heads Master'">
                        @for (h of otherFeeHeads; track h.id) {
                          <mat-option [value]="h.id">
                            {{ h.name }} ({{ h.code }})
                            @if (getExistingHeadAmount(h) !== null) {
                              <span> — Already in Bill (₹{{ getExistingHeadAmount(h) | number:'1.0-0' }})</span>
                            }
                          </mat-option>
                        }
                      </mat-optgroup>
                    }
                  </mat-select>
                  @if (feeHeads.length === 0) {
                    <mat-hint>No active master heads found — switch to Custom Charge.</mat-hint>
                  }
                </mat-form-field>
              } @else {
                <mat-form-field appearance="outline" class="grid-head">
                  <mat-label>Fee Head / Charge Label</mat-label>
                  <input
                    matInput
                    formControlName="headName"
                    maxlength="120"
                    placeholder="e.g. Late Fine, ID Card Fee, Additional Charge" />
                  @if (addFeeForm.get('headName')?.invalid && addFeeForm.get('headName')?.touched) {
                    <mat-error>Please enter a fee head name</mat-error>
                  }
                </mat-form-field>
              }

              <mat-form-field appearance="outline" [class.grid-amt]="addFeeForm.value.entryMode === 'custom'" [class.grid-full]="addFeeForm.value.entryMode === 'catalog'">
                <mat-label>Additional Amount (₹)</mat-label>
                <span matTextPrefix>₹&nbsp;</span>
                <input
                  matInput
                  type="number"
                  formControlName="amount"
                  min="1"
                  step="1"
                  placeholder="50" />
                @if (addFeeForm.get('amount')?.invalid && addFeeForm.get('amount')?.touched) {
                  <mat-error>Enter an amount greater than ₹0</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline" class="grid-full">
                <mat-label>Reason / Remarks (Optional)</mat-label>
                <input
                  matInput
                  formControlName="reasonNote"
                  maxlength="200"
                  placeholder="e.g. Additional fee adjustment requested by office" />
              </mat-form-field>
            </div>
          </form>

          <!-- Live Calculation Preview -->
          <div class="calc-preview-card">
            <div class="calc-title">
              <mat-icon>calculate</mat-icon>
              <span>Live Invoice Calculation Preview</span>
            </div>
            <div class="calc-grid">
              <div class="calc-cell">
                <span class="c-lbl">Previous Total</span>
                <span class="c-val">₹{{ currentTotal | number:'1.2-2' }}</span>
              </div>
              <div class="calc-cell plus">
                <span class="c-lbl">Additional Charge</span>
                <span class="c-val">+ ₹{{ previewAddAmount | number:'1.2-2' }}</span>
              </div>
              <div class="calc-cell">
                <span class="c-lbl">New Invoice Total</span>
                <span class="c-val bold">₹{{ previewNewTotal | number:'1.2-2' }}</span>
              </div>
              <div class="calc-cell">
                <span class="c-lbl">Already Paid (Protected)</span>
                <span class="c-val safe">− ₹{{ currentPaid | number:'1.2-2' }}</span>
              </div>
              <div class="calc-cell net-due">
                <span class="c-lbl">New Balance Due ({{ previewNewStatus }})</span>
                <span class="c-val highlight">₹{{ previewNewDue | number:'1.2-2' }}</span>
              </div>
            </div>
          </div>
            </div><!-- /left-col -->

            <!-- Right Column: Existing Invoice Heads (Protected Paid Heads vs Unpaid Editable/Removable Items) -->
            <div class="right-col">
              <div class="existing-heads-section">
            <div class="sec-head">
              <span>Current Fee Heads on {{ data.invoice.invoiceNumber }} ({{ currentItems.length }})</span>
              <small>Paid items are locked; unpaid items can be edited or removed safely.</small>
            </div>
            <div class="heads-list">
              @for (it of currentItems; track it.id || $index) {
                <div class="head-row" [class.neg-row]="it.amount < 0" [class.editing-row]="editingItemId === it.id">
                  <div class="head-left">
                    <span class="head-name">{{ it.headName }}</span>
                    @if (it.description && it.description !== 'LateFeeFine' && it.description !== 'InventoryKit' && !it.description.startsWith('School:') && !it.description.startsWith('Coaching:')) {
                      <span class="head-desc">{{ it.description }}</span>
                    }
                  </div>
                  <div class="head-right">
                    @if (editingItemId === it.id) {
                      <div class="inline-edit-wrap">
                        <span class="inline-rupee">₹</span>
                        <input
                          type="number"
                          class="inline-amt-input"
                          [formControl]="editAmountControl"
                          min="1"
                          step="1"
                          (keydown.enter)="saveEditedItemAmount(it)"
                          (keydown.escape)="cancelInlineEdit()" />
                        <button
                          type="button"
                          class="save-item-btn"
                          (click)="saveEditedItemAmount(it)"
                          [disabled]="saving || editAmountControl.invalid"
                          matTooltip="Save updated amount"
                          mat-icon-button>
                          <mat-icon>check</mat-icon>
                        </button>
                        <button
                          type="button"
                          class="cancel-item-btn"
                          (click)="cancelInlineEdit()"
                          [disabled]="saving"
                          matTooltip="Cancel edit"
                          mat-icon-button>
                          <mat-icon>close</mat-icon>
                        </button>
                      </div>
                    } @else {
                      <strong class="head-amt" [class.neg]="it.amount < 0">
                        {{ it.amount < 0 ? '− ₹' + ((-it.amount) | number:'1.2-2') : '₹' + (it.amount | number:'1.2-2') }}
                      </strong>
                      @if (it.amount > 0 && getEffectivePaidAmount(it) > 0) {
                        <span class="lock-chip paid">Paid: ₹{{ getEffectivePaidAmount(it) | number:'1.0-0' }}</span>
                      } @else if (it.amount < 0) {
                        <span class="lock-chip disc">Concession</span>
                      } @else {
                        @if (canEditUnpaidItem(it)) {
                          <button
                            type="button"
                            class="edit-item-btn"
                            (click)="startInlineEdit(it)"
                            [disabled]="saving"
                            matTooltip="Edit unpaid amount"
                            mat-icon-button>
                            <mat-icon>edit</mat-icon>
                          </button>
                        }
                        @if (canDeleteUnpaidItem(it)) {
                          <button
                            type="button"
                            class="del-item-btn"
                            (click)="removeUnpaidItem(it)"
                            [disabled]="saving"
                            matTooltip="Remove this unpaid extra fee item"
                            mat-icon-button>
                            <mat-icon>delete_outline</mat-icon>
                          </button>
                        } @else if (!canEditUnpaidItem(it)) {
                          <span class="lock-chip unpaid">Pending</span>
                        }
                      }
                    }
                  </div>
                </div>
              }
            </div>
              </div>
            </div><!-- /right-col -->
          </div><!-- /two-col-workspace -->
        }
      </mat-dialog-content>

      <div class="dialog-actions">
        <button
          type="button"
          class="cancel-btn"
          (click)="close()"
          [disabled]="saving"
          matButton="filled">
          Close
        </button>
        <button
          type="button"
          color="primary"
          class="action-btn submit-pill"
          (click)="submit()"
          [disabled]="loading || saving || addFeeForm.invalid || previewAddAmount <= 0"
          matButton="filled">
          @if (saving) {
            <mat-spinner diameter="18" class="btn-spinner"></mat-spinner>
          } @else {
            <mat-icon>add_circle</mat-icon>
          }
          <span>
            {{ saving ? 'Adding Charge...' : ('Add ₹' + (previewAddAmount | number:'1.0-2') + ' to Invoice') }}
          </span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .extra-fee-dialog {
      display: flex;
      flex-direction: column;
      max-height: 90vh;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 22px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }

    .header-icon-wrap {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }

    .header-titles {
      min-width: 0;
      .main-title {
        margin: 0;
        padding: 0;
        font-size: 18px;
        line-height: 1.25;
        font-weight: 700;
        color: #1e3a8a;
      }
      .subtitle {
        margin: 2px 0 0;
        font-size: 12.5px;
        color: #3b82f6;
        strong { color: #1e40af; }
      }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      width: 36px !important;
      height: 36px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      --mdc-icon-button-state-layer-size: 36px;
      --mat-icon-button-state-layer-size: 36px;
      mat-icon {
        display: inline-flex !important;
        align-items: center;
        justify-content: center;
        margin: 0 !important;
      }
      &:hover { color: #1e293b; }
    }

    .dialog-content {
      padding: 14px 20px !important;
      display: flex;
      flex-direction: column;
      gap: 10px;
      overflow-y: auto;
    }

    .single-loader-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 40px 16px;
      color: #475569;
      font-size: 13.5px;
      font-weight: 500;
    }

    .student-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
    }

    .banner-info {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .st-name-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      .st-name { font-size: 15px; color: #0f172a; }
      .st-roll { font-size: 12px; color: #64748b; font-weight: 600; }
      .meta-chip {
        font-size: 11.5px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
        background: #e0f2fe;
        color: #0369a1;
        &.batch { background: #ede9fe; color: #6d28d9; }
      }
    }

    .inv-title-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      color: #334155;
      font-weight: 600;
      .mini-ic { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
      .status-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: #fef3c7;
        color: #b45309;
        &.paid { background: #dcfce7; color: #15803d; }
        &.partial { background: #dbeafe; color: #1d4ed8; }
      }
    }

    .banner-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .stat-pill {
      display: flex;
      flex-direction: column;
      padding: 6px 10px;
      border-radius: 9px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      min-width: 96px;
      .lbl { font-size: 10.5px; color: #64748b; font-weight: 600; }
      strong { font-size: 13.5px; color: #0f172a; }
      &.protected { background: #f0fdf4; border-color: #bbf7d0; strong { color: #15803d; } }
      &.due { background: #fffbeb; border-color: #fde68a; strong { color: #b45309; } }
    }

    .safety-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 10px;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      font-size: 12px;
      line-height: 1.4;
      .safety-ic { color: #059669; font-size: 18px; width: 18px; height: 18px; flex-shrink: 0; }
    }

    .two-col-workspace {
      display: grid;
      grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
      gap: 16px;
      align-items: start;
    }

    .left-col, .right-col {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .add-fee-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .mode-switch-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .mode-chip-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
      mat-icon { font-size: 17px; width: 17px; height: 17px; }
      &.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
      }
    }

    .form-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
      gap: 10px 12px;
    }

    .grid-full { grid-column: 1 / -1; }

    .calc-preview-card {
      padding: 12px 14px;
      border-radius: 12px;
      background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
      border: 1px solid #bfdbfe;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .calc-title {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 13px;
      font-weight: 700;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .calc-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
      gap: 8px;
    }

    .calc-cell {
      padding: 8px 10px;
      border-radius: 9px;
      background: #ffffff;
      border: 1px solid #dbeafe;
      display: flex;
      flex-direction: column;
      gap: 2px;
      .c-lbl { font-size: 11px; color: #64748b; font-weight: 600; }
      .c-val { font-size: 13.5px; color: #0f172a; font-weight: 600; }
      .c-val.bold { font-weight: 700; }
      .c-val.safe { color: #15803d; }
      &.plus .c-val { color: #2563eb; font-weight: 700; }
      &.net-due {
        background: #eff6ff;
        border-color: #93c5fd;
        .c-val.highlight { color: #1d4ed8; font-weight: 800; font-size: 14.5px; }
      }
    }

    .existing-heads-section {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
    }

    .sec-head {
      padding: 9px 12px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 700;
      color: #1e293b;
      small { font-weight: 500; color: #64748b; font-size: 11.5px; }
    }

    .heads-list {
      max-height: 360px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }

    .head-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 12px;
      border-bottom: 1px solid #f1f5f9;
      font-size: 12.5px;
      &:last-child { border-bottom: none; }
    }

    .head-left {
      display: flex;
      flex-direction: column;
      min-width: 0;
      .head-name { font-weight: 600; color: #1e293b; }
      .head-desc { font-size: 11px; color: #64748b; }
    }

    .head-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
      .head-amt { font-weight: 700; color: #0f172a; &.neg { color: #059669; } }
    }

    .lock-chip {
      font-size: 10.5px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      &.paid { background: #dcfce7; color: #15803d; }
      &.disc { background: #f3e8ff; color: #7e22ce; }
      &.unpaid { background: #fef3c7; color: #b45309; }
    }

    .del-item-btn, .edit-item-btn, .save-item-btn, .cancel-item-btn {
      width: 32px !important;
      height: 32px !important;
      min-width: 32px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      --mdc-icon-button-state-layer-size: 32px;
      --mat-icon-button-state-layer-size: 32px;
      mat-icon {
        font-size: 18px !important;
        width: 18px !important;
        height: 18px !important;
        line-height: 18px !important;
        margin: 0 !important;
        display: inline-flex !important;
        align-items: center;
        justify-content: center;
      }
    }
    ::ng-deep .extra-fee-dialog .head-right .mat-mdc-icon-button .mat-mdc-button-touch-target {
      width: 32px !important;
      height: 32px !important;
    }
    .del-item-btn { color: #dc2626; }
    .edit-item-btn { color: #2563eb; }
    .save-item-btn { color: #059669; }
    .cancel-item-btn { color: #64748b; }

    .head-row.editing-row {
      background: #eff6ff;
    }

    .inline-edit-wrap {
      display: flex;
      align-items: center;
      gap: 4px;
      background: #ffffff;
      border: 1px solid #93c5fd;
      border-radius: 8px;
      padding: 2px 4px 2px 8px;
      .inline-rupee { font-weight: 700; color: #1e3a8a; font-size: 13px; }
      .inline-amt-input {
        width: 78px;
        border: none;
        outline: none;
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        background: transparent;
      }
    }

    .dialog-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding: 12px 22px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }

    .cancel-btn {
      border-radius: 999px !important;
      background: #e2e8f0 !important;
      color: #334155 !important;
    }

    .submit-pill {
      border-radius: 999px !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 0 20px !important;
      font-weight: 600 !important;
    }

    .btn-spinner {
      display: inline-block;
    }

    @media (max-width: 860px) {
      .two-col-workspace {
        grid-template-columns: minmax(0, 1fr);
      }
      .heads-list {
        max-height: 240px;
      }
    }

    @media (max-width: 640px) {
      .form-grid {
        grid-template-columns: minmax(0, 1fr);
      }
      .dialog-header, .dialog-content, .dialog-actions {
        padding-left: 14px !important;
        padding-right: 14px !important;
      }
    }
  `]
})
export class AddExtraFeeItemDialogComponent implements OnInit {
  loading = true;
  saving = false;
  hasChanges = false;

  feeHeads: FeeHead[] = [];
  structureRatesByHeadId = new Map<string, number>();

  currentTotal = 0;
  currentPaid = 0;
  currentDue = 0;
  currentStatus = 'Paid';
  currentItems: FeeInvoiceItem[] = [];
  effectivePaidMap = new Map<FeeInvoiceItem, number>();
  editingItemId: string | null = null;
  editAmountControl = new FormControl<number | null>(null, [Validators.required, Validators.min(1)]);

  addFeeForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<AddExtraFeeItemDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AddExtraFeeItemDialogData
  ) {
    const inv = data.invoice;
    this.currentTotal = Math.round((inv.totalAmount || 0) * 100) / 100;
    this.currentPaid = Math.round((inv.paidAmount || 0) * 100) / 100;
    this.currentDue = Math.max(0, Math.round((this.currentTotal - this.currentPaid) * 100) / 100);
    this.currentStatus = inv.status || 'Paid';
    this.currentItems = (inv.items || []).map(it => ({ ...it }));
    this.recomputeEffectivePaidMap();

    this.addFeeForm = this.fb.group({
      entryMode: ['catalog'],
      feeHeadId: [null],
      headName: ['', [Validators.required, Validators.maxLength(120)]],
      amount: [null, [Validators.required, Validators.min(1)]],
      reasonNote: ['', [Validators.maxLength(200)]]
    });
  }

  ngOnInit(): void {
    this.addFeeForm.get('feeHeadId')?.valueChanges.subscribe((headId: string | null) => {
      if (this.addFeeForm.value.entryMode !== 'catalog' || !headId) return;
      const matched = this.feeHeads.find(h => h.id === headId);
      if (matched) {
        const dup = this.findDuplicateItem(matched.id, matched.name);
        if (dup) {
          this.addFeeForm.patchValue({ feeHeadId: null, headName: '' }, { emitEvent: false });
          this.confirmDialog.alert(
            'Duplicate Fee Head Not Allowed',
            `"${dup.headName}" (₹${dup.amount.toFixed(2)}) already exists on invoice ${this.data.invoice.invoiceNumber}.\n\nPlease choose another fee head, or remove the unpaid item from the list below first.`,
            'warning'
          );
          this.cdr.markForCheck();
          return;
        }
        const rate = this.getSuggestedRate(matched.id);
        this.addFeeForm.patchValue({
          headName: matched.name,
          amount: rate > 0 ? rate : this.addFeeForm.value.amount
        }, { emitEvent: false });
      }
    });

    this.loadMasterHeads();
  }

  private loadMasterHeads(): void {
    this.loading = true;
    forkJoin({
      heads: this.feesService.getFeeHeads(true).pipe(catchError(() => of([] as FeeHead[]))),
      structures: this.feesService.getClassFeeStructures().pipe(catchError(() => of([] as ClassFeeStructureItem[])))
    }).subscribe({
      next: ({ heads, structures }) => {
        const hasSchool = this.authService.hasSchoolModule();
        const hasCoaching = this.authService.hasCoachingModule();
        const isSchoolOnlyStudent = !!this.data.invoice.isSchoolStudent && !this.data.invoice.isCoachingStudent;
        const isCoachingOnlyStudent = !this.data.invoice.isSchoolStudent && !!this.data.invoice.isCoachingStudent;
        const allowCoaching = hasCoaching && !isSchoolOnlyStudent;
        const allowSchool = hasSchool && !isCoachingOnlyStudent;

        this.feeHeads = (heads || [])
          .filter(h => {
            const scope = (h.applicableTo || 'Both').trim().toLowerCase();
            const code = (h.code || '').trim().toUpperCase();
            const isCoachHead = scope === 'coaching' || code === 'COACH' || code === 'COACHING' || code.startsWith('COACH_');
            const isSchoolHead = scope === 'school' || code.startsWith('SCH_');
            if (!allowCoaching && isCoachHead) return false;
            if (!allowSchool && isSchoolHead) return false;
            return true;
          })
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

        const targetClassName = (this.data.invoice.className || '').trim().toLowerCase();
        const targetBatchName = (this.data.invoice.batchName || '').trim().toLowerCase();
        this.structureRatesByHeadId.clear();

        for (const st of structures || []) {
          if (!st.isActive || st.amount <= 0) continue;
          const stClass = (st.className || '').trim().toLowerCase();
          const stBatch = (st.batchName || '').trim().toLowerCase();
          const classMatches = targetClassName && stClass && stClass === targetClassName;
          const batchMatches = targetBatchName && stBatch && stBatch === targetBatchName;
          if (classMatches || batchMatches) {
            if (!this.structureRatesByHeadId.has(st.feeHeadId)) {
              this.structureRatesByHeadId.set(st.feeHeadId, st.amount);
            }
          }
        }

        if (this.feeHeads.length === 0) {
          this.addFeeForm.patchValue({ entryMode: 'custom' });
        }

        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.addFeeForm.patchValue({ entryMode: 'custom' });
        this.cdr.markForCheck();
      }
    });
  }

  setEntryMode(mode: 'catalog' | 'custom'): void {
    if (this.addFeeForm.value.entryMode === mode) return;
    if (mode === 'custom') {
      this.addFeeForm.patchValue({
        entryMode: 'custom',
        feeHeadId: null,
        headName: ''
      });
    } else {
      const firstAvailable = this.feeHeads.find(h => !this.findDuplicateItem(h.id, h.name)) || null;
      const suggested = firstAvailable ? this.getSuggestedRate(firstAvailable.id) : 0;
      this.addFeeForm.patchValue({
        entryMode: 'catalog',
        feeHeadId: firstAvailable ? firstAvailable.id : null,
        headName: firstAvailable ? firstAvailable.name : '',
        amount: suggested > 0 ? suggested : this.addFeeForm.value.amount
      }, { emitEvent: false });
    }
  }

  findDuplicateItem(feeHeadId?: string | null, headName?: string | null): FeeInvoiceItem | undefined {
    const cleanName = (headName || '').trim().toLowerCase();
    return this.currentItems.find(it =>
      it.amount > 0 && (
        (!!feeHeadId && it.feeHeadId === feeHeadId) ||
        (!!cleanName && (it.headName || '').trim().toLowerCase() === cleanName)
      )
    );
  }

  getExistingHeadAmount(h: FeeHead): number | null {
    const dup = this.findDuplicateItem(h.id, h.name);
    return dup ? dup.amount : null;
  }

  getSuggestedRate(feeHeadId: string): number {
    return this.structureRatesByHeadId.get(feeHeadId) || 0;
  }

  get matrixFeeHeads(): FeeHead[] {
    return this.feeHeads.filter(h => this.getSuggestedRate(h.id) > 0);
  }

  get otherFeeHeads(): FeeHead[] {
    return this.feeHeads.filter(h => this.getSuggestedRate(h.id) <= 0);
  }

  get previewAddAmount(): number {
    const raw = Number(this.addFeeForm?.value?.amount);
    if (isNaN(raw) || raw <= 0) return 0;
    return Math.round(raw * 100) / 100;
  }

  get previewNewTotal(): number {
    return Math.round((this.currentTotal + this.previewAddAmount) * 100) / 100;
  }

  get previewNewDue(): number {
    return Math.max(0, Math.round((this.previewNewTotal - this.currentPaid) * 100) / 100);
  }

  get previewNewStatus(): string {
    if (this.previewNewDue <= 0 && this.previewNewTotal > 0) return 'Paid';
    if (this.currentPaid > 0) return 'Partial';
    return 'Pending';
  }

  private recomputeEffectivePaidMap(): void {
    this.effectivePaidMap.clear();
    const posItems = this.currentItems.filter(it => it.amount > 0);
    for (const it of posItems) {
      this.effectivePaidMap.set(it, Math.max(0, Math.round((it.paidAmount || 0) * 100) / 100));
    }
    if (this.currentPaid > 0 && posItems.length > 0) {
      const trackedSum = posItems.reduce((s, it) => s + (this.effectivePaidMap.get(it) || 0), 0);
      let unallocated = Math.round((this.currentPaid - trackedSum) * 100) / 100;
      if (unallocated > 0.01) {
        for (const it of posItems) {
          if (unallocated <= 0) break;
          const already = this.effectivePaidMap.get(it) || 0;
          const cap = Math.max(0, Math.round((it.amount - already) * 100) / 100);
          if (cap <= 0) continue;
          const alloc = Math.round(Math.min(unallocated, cap) * 100) / 100;
          this.effectivePaidMap.set(it, Math.round((already + alloc) * 100) / 100);
          unallocated = Math.round((unallocated - alloc) * 100) / 100;
        }
      }
    }
  }

  getEffectivePaidAmount(it: FeeInvoiceItem): number {
    return this.effectivePaidMap.get(it) ?? Math.max(0, it.paidAmount || 0);
  }

  canEditUnpaidItem(it: FeeInvoiceItem): boolean {
    return !!it.id && it.amount > 0 && this.getEffectivePaidAmount(it) <= 0;
  }

  canDeleteUnpaidItem(it: FeeInvoiceItem): boolean {
    if (!it.id || it.amount <= 0 || this.getEffectivePaidAmount(it) > 0) return false;
    if (this.currentItems.filter(x => x.amount > 0).length <= 1) return false;
    return Math.round((this.currentTotal - it.amount) * 100) / 100 >= this.currentPaid;
  }

  startInlineEdit(it: FeeInvoiceItem): void {
    if (!this.canEditUnpaidItem(it) || !it.id) return;
    this.editingItemId = it.id;
    this.editAmountControl.reset(it.amount);
  }

  cancelInlineEdit(): void {
    this.editingItemId = null;
    this.editAmountControl.reset(null);
  }

  private applyMutationResponse(res: any): void {
    if (typeof res?.invoiceTotal === 'number') this.currentTotal = res.invoiceTotal;
    if (typeof res?.paidAmount === 'number') this.currentPaid = res.paidAmount;
    if (typeof res?.dueAmount === 'number') this.currentDue = res.dueAmount;
    if (res?.status) this.currentStatus = res.status;
    if (Array.isArray(res?.items)) this.currentItems = res.items;
    this.recomputeEffectivePaidMap();
  }

  saveEditedItemAmount(it: FeeInvoiceItem): void {
    if (!it.id || !this.canEditUnpaidItem(it) || this.saving) return;
    this.editAmountControl.markAsTouched();
    const raw = Number(this.editAmountControl.value);
    const newAmt = isNaN(raw) ? 0 : Math.round(raw * 100) / 100;
    if (newAmt <= 0) {
      this.confirmDialog.alert('Invalid Amount', 'Fee amount must be greater than ₹0.', 'warning');
      return;
    }

    const candidateTotal = Math.round((this.currentTotal - it.amount + newAmt) * 100) / 100;
    if (candidateTotal < this.currentPaid) {
      this.confirmDialog.alert(
        'Cannot Lower Below Paid Amount',
        `Updating "${it.headName}" to ₹${newAmt.toFixed(2)} would reduce the invoice total to ₹${candidateTotal.toFixed(2)}, which is less than already collected ₹${this.currentPaid.toFixed(2)}.`,
        'warning'
      );
      return;
    }

    if (Math.abs(newAmt - it.amount) < 0.01) {
      this.cancelInlineEdit();
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    this.feesService.updateInvoiceItemAmount(this.data.invoice.id, it.id, newAmt).subscribe({
      next: res => {
        this.saving = false;
        this.hasChanges = true;
        this.editingItemId = null;
        this.applyMutationResponse(res);
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Fee Amount Updated',
          res?.message || `Updated "${it.headName}" to ₹${newAmt.toFixed(2)}. New balance due: ₹${this.currentDue.toFixed(2)}.`,
          'success'
        );
      },
      error: err => {
        this.saving = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Update Failed',
          err?.error?.message || 'Could not update fee item amount.',
          'danger'
        );
      }
    });
  }

  submit(): void {
    this.addFeeForm.markAllAsTouched();
    if (this.addFeeForm.invalid || this.previewAddAmount <= 0 || this.saving) return;

    const fv = this.addFeeForm.value;
    const headName = (fv.headName || '').toString().trim();
    if (!headName) return;

    const feeHeadId: string | undefined = fv.entryMode === 'catalog' && fv.feeHeadId ? fv.feeHeadId : undefined;
    const dup = this.findDuplicateItem(feeHeadId, headName);
    if (dup) {
      this.confirmDialog.alert(
        'Duplicate Fee Head Not Allowed',
        `"${dup.headName}" (₹${dup.amount.toFixed(2)}) is already present on invoice ${this.data.invoice.invoiceNumber}.\n\nDuplicate fee heads cannot be added to the same invoice.`,
        'warning'
      );
      return;
    }

    const payload = {
      feeHeadId,
      headName,
      amount: this.previewAddAmount,
      description: fv.reasonNote ? fv.reasonNote.toString().trim() : undefined
    };

    this.saving = true;
    this.cdr.markForCheck();

    this.feesService.addInvoiceItem(this.data.invoice.id, payload).subscribe({
      next: res => {
        this.saving = false;
        this.hasChanges = true;
        this.applyMutationResponse(res);

        this.confirmDialog.alert(
          'Extra Charge Added',
          res?.message || `Added ${headName} (₹${payload.amount.toFixed(2)}) successfully. New balance due: ₹${this.currentDue.toFixed(2)}.`,
          'success'
        );
        this.dialogRef.close({ updated: true, result: res });
      },
      error: err => {
        this.saving = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Could Not Add Charge',
          err?.error?.message || 'Failed to add extra fee item to invoice.',
          'danger'
        );
      }
    });
  }

  removeUnpaidItem(it: FeeInvoiceItem): void {
    if (!it.id || !this.canDeleteUnpaidItem(it) || this.saving) return;
    this.confirmDialog.confirm(
      'Remove Unpaid Fee Item',
      `Remove "${it.headName}" (₹${it.amount.toFixed(2)}) from ${this.data.invoice.invoiceNumber}? Existing paid receipts remain untouched.`,
      'Yes, Remove',
      'Cancel',
      'warning'
    ).subscribe(ok => {
      if (!ok || !it.id) return;
      this.saving = true;
      this.cdr.markForCheck();
      this.feesService.deleteInvoiceItem(this.data.invoice.id, it.id).subscribe({
        next: res => {
          this.saving = false;
          this.hasChanges = true;
          this.editingItemId = null;
          this.applyMutationResponse(res);
          this.cdr.markForCheck();
        },
        error: err => {
          this.saving = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert(
            'Remove Failed',
            err?.error?.message || 'Could not remove fee item.',
            'danger'
          );
        }
      });
    });
  }

  close(): void {
    this.dialogRef.close(this.hasChanges ? { updated: true } : undefined);
  }
}
