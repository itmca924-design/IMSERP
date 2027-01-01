import { Component, Inject, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule, MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import {
  FeesService,
  StudentDiscountContext,
  StudentDiscountHeadOption,
  StudentDiscountInvoiceOption,
  ApplyStudentDiscountRequest,
  StudentFeeConcession
} from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

export interface StudentDiscountDialogData {
  studentId: string;
  studentName?: string;
  invoiceId?: string;
  initialFeeHeadId?: string | null;
  initialHeadName?: string | null;
  initialMode?: 'RemoveHeads' | 'CustomDiscount';
  dueFrom?: string;
  dueTo?: string;
  tillCurrentMonth?: boolean;
}

@Component({
  selector: 'app-student-discount-dialog',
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
    MatCheckboxModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatDatepickerModule,
    MatNativeDateModule,
    IstDatetimeDirective
  ],
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'en-IN' }
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="discount-dialog-shell">
      <!-- Standard Light-Blue Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>redeem</mat-icon>
          </div>
          <div>
            <h2 mat-dialog-title class="dialog-title">Apply Student Discount / Concession</h2>
            <p class="dialog-subtitle">
              Reduce fee for <strong>{{ context?.studentName || data.studentName || 'Student' }}</strong>
              @if (context?.rollNumber) {
                <span> &bull; Roll: <strong>{{ context?.rollNumber }}</strong></span>
              }
              @if (context?.className) {
                <span> &bull; {{ context?.className }}{{ context?.sectionName ? ' (' + context?.sectionName + ')' : '' }}</span>
              }
              @if (context?.batchName) {
                <span> &bull; {{ context?.batchName }}</span>
              }
              &mdash; Master Fee Heads stay unchanged for other students
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()" [disabled]="saving" aria-label="Close dialog">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Global Loader -->
      @if (loading || saving) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <mat-dialog-content class="dialog-body">
        @if (!loading && context) {
          <!-- Existing Concessions Interactive Control Panel -->
          @if (context.activeConcessions.length > 0) {
            <div class="active-rules-panel">
              <div class="arp-head">
                <mat-icon>tune</mat-icon>
                <strong>Existing Future Discount Rules on {{ context.studentName }} ({{ context.activeConcessions.length }}) — Control / Restrict Anytime</strong>
              </div>
              <div class="arp-list">
                @for (ac of context.activeConcessions; track ac.id) {
                  <div class="arp-item" [class.paused]="ac.status === 'Suspended'">
                    <div class="arp-main">
                      <div class="arp-info">
                        <div class="arp-title-row">
                          <strong>{{ ac.title }}</strong>
                          <span class="arp-val-chip">
                            {{ ac.discountMode === 'Percentage' ? ac.discountValue + '% Off' : '₹' + ac.discountValue + ' Off/mo' }}
                          </span>
                          <span class="arp-head-chip">
                            {{ ac.feeHeadName || 'All Recurring Tuition Heads' }}
                          </span>
                          <span class="arp-status-chip" [class.paused]="ac.status === 'Suspended'">
                            {{ ac.status === 'Active' ? 'Active (Auto-Applies Future)' : 'Paused (Future Stopped)' }}
                          </span>
                        </div>
                        <div class="arp-meta">
                          <span>From: {{ ac.applicableFrom | date:'dd MMM yyyy':'Asia/Kolkata' }}</span>
                          <span>&bull;</span>
                          @if (ac.applicableTo) {
                            <span class="limit-txt">Valid Until: <strong>{{ ac.applicableTo | date:'dd MMM yyyy':'Asia/Kolkata' }}</strong> (Auto-stops after)</span>
                          } @else {
                            <span class="ongoing-txt">Ongoing (Jan, Feb, Mar... continuous)</span>
                          }
                        </div>
                      </div>
                      <div class="arp-actions">
                        <button
                          type="button"
                          class="arp-btn"
                          [class.warn]="ac.status === 'Active'"
                          [class.resume]="ac.status === 'Suspended'"
                          [disabled]="saving"
                          (click)="toggleExistingRuleStatus(ac)">
                          <mat-icon>{{ ac.status === 'Active' ? 'pause_circle_outline' : 'play_circle_outline' }}</mat-icon>
                          <span>{{ ac.status === 'Active' ? 'Pause Future' : 'Resume Future' }}</span>
                        </button>
                        <button
                          type="button"
                          class="arp-btn"
                          [disabled]="saving"
                          (click)="startEditRuleValidity(ac)">
                          <mat-icon>edit_calendar</mat-icon>
                          <span>{{ editingRuleId === ac.id ? 'Close' : 'Restrict / Edit Date' }}</span>
                        </button>
                        <button
                          type="button"
                          class="arp-btn danger"
                          [disabled]="saving"
                          (click)="deleteExistingRule(ac)">
                          <mat-icon>delete_outline</mat-icon>
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    @if (editingRuleId === ac.id) {
                      <form [formGroup]="ruleEditForm" (ngSubmit)="saveExistingRuleValidity(ac)" class="arp-edit-row">
                        <mat-form-field appearance="outline" subscriptSizing="dynamic">
                          <mat-label>Future Duration Control</mat-label>
                          <mat-select formControlName="validityMode">
                            <mat-option value="ongoing">Ongoing (No End Date)</mat-option>
                            @if (context.currentSessionEnd) {
                              <mat-option value="sessionEnd">Till Session End ({{ context.currentSessionLabel }}: {{ context.currentSessionEnd | date:'dd MMM yyyy':'Asia/Kolkata' }})</mat-option>
                            }
                            <mat-option value="custom">Restrict Until Custom Date</mat-option>
                          </mat-select>
                        </mat-form-field>

                        @if (ruleEditForm.value.validityMode === 'custom') {
                          <mat-form-field appearance="outline" subscriptSizing="dynamic">
                            <mat-label>Valid Until Date</mat-label>
                            <input matInput [matDatepicker]="editRuleToPicker" formControlName="applicableToDate" placeholder="DD/MM/YYYY" (click)="editRuleToPicker.open()" />
                            <mat-datepicker-toggle matIconSuffix [for]="editRuleToPicker"></mat-datepicker-toggle>
                            <mat-datepicker #editRuleToPicker></mat-datepicker>
                          </mat-form-field>
                        }

                        <button type="submit" color="primary" matButton="filled" [disabled]="saving || (ruleEditForm.value.validityMode === 'custom' && !ruleEditForm.value.applicableToDate)">
                          <mat-icon>save</mat-icon>
                          <span>Save Restriction</span>
                        </button>
                      </form>
                    }
                  </div>
                }
              </div>
            </div>
          }

          <form [formGroup]="discountForm" class="discount-form-grid">
            <!-- 0. Action Mode Switcher (Zero-Confusion Full Head Waiver/Removal vs Partial Discount) -->
            <div class="full-span action-mode-bar">
              <button
                type="button"
                class="am-pill remove-tab"
                [class.active]="actionMode === 'RemoveHeads'"
                (click)="switchActionMode('RemoveHeads')">
                <mat-icon>playlist_remove</mat-icon>
                <span>Waive / Remove Fee Heads (Multi-Head)</span>
              </button>
              <button
                type="button"
                class="am-pill"
                [class.active]="actionMode === 'CustomDiscount'"
                (click)="switchActionMode('CustomDiscount')">
                <mat-icon>tune</mat-icon>
                <span>Custom Discount (₹ Off / % Off / Fixed Fee)</span>
              </button>
            </div>

            @if (actionMode === 'RemoveHeads') {
              <!-- Multi-Head Checkbox Selector (100% Dynamic Active-First Structured Grid) -->
              <div class="full-span multi-head-box">
                <div class="em-header-row">
                  <div class="mh-title-stack">
                    <span class="em-label" style="margin-bottom: 0;">
                      Select Fee Heads to Waive / Remove ({{ selectedHeadKeys.size }} Selected
                      @if (selectedHeadsMonthlyTotal > 0) {
                        &bull; ₹{{ selectedHeadsMonthlyTotal | number:'1.0-0' }}/mo
                      })
                    </span>
                    @if (activeBilledFeeHeads.length > 0) {
                      <span class="mh-sub-hint">Showing {{ activeBilledFeeHeads.length }} active head(s) billed to this student</span>
                    }
                  </div>
                  <div class="ips-actions">
                    @if (activeBilledFeeHeads.length > 0) {
                      <button type="button" class="mini-link-btn" (click)="selectAllMultiHeads(true)">Select Active ({{ activeBilledFeeHeads.length }})</button>
                    }
                    <button type="button" class="mini-link-btn" (click)="selectAllMultiHeads(false)">Clear</button>
                  </div>
                </div>

                @if (activeBilledFeeHeads.length > 0) {
                  <div class="mh-chips-grid">
                    @for (h of activeBilledFeeHeads; track getHeadOptionKey(h)) {
                      @let k = getHeadOptionKey(h);
                      @let hasActive = isActiveRuleHead(h);
                      @let rateVal = h.currentAmount > 0 ? h.currentAmount : (h.matrixAmount || 0);
                      <button
                        type="button"
                        class="mh-chip"
                        [class.selected]="isMultiHeadSelected(k)"
                        (click)="toggleMultiHead(h)">
                        <span class="mh-left">
                          <mat-icon>{{ isMultiHeadSelected(k) ? 'check_box' : 'check_box_outline_blank' }}</mat-icon>
                          <span class="mh-name">{{ h.headName }}</span>
                          @if (hasActive) {
                            <span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:8px;background:#dcfce7;color:#15803d;font-size:10px;font-weight:700;">Active Rule</span>
                          }
                        </span>
                        @if (rateVal > 0) {
                          <span class="mh-rate">₹{{ rateVal | number:'1.0-0' }}/mo</span>
                        } @else {
                          <span class="mh-rate">Future Rule</span>
                        }
                      </button>
                    }
                  </div>
                }

                @if (unusedMasterFeeHeads.length > 0) {
                  <div class="mh-other-section">
                    <div class="mh-other-toggle-row">
                      <button type="button" class="mh-other-toggle-btn" (click)="toggleOtherMasterHeads()">
                        <mat-icon>{{ (showOtherMasterHeads || activeBilledFeeHeads.length === 0) ? 'expand_less' : 'add_circle_outline' }}</mat-icon>
                        <span>
                          {{ (showOtherMasterHeads || activeBilledFeeHeads.length === 0)
                            ? 'Hide Unused Master Heads (' + unusedMasterFeeHeads.length + ')'
                            : 'Show ' + unusedMasterFeeHeads.length + ' Other Master Fee Heads (Future Rule)' }}
                        </span>
                      </button>
                    </div>

                    @if (showOtherMasterHeads || activeBilledFeeHeads.length === 0) {
                      <div class="mh-search-wrap">
                        <mat-icon>search</mat-icon>
                        <input
                          type="text"
                          class="mh-search-input"
                          formControlName="headSearchTerm"
                          placeholder="Search other fee heads (e.g. Transport, Hostel, Exam...)" />
                        @if (discountForm.value.headSearchTerm) {
                          <button type="button" class="mh-search-clear" (click)="discountForm.patchValue({ headSearchTerm: '' })" aria-label="Clear search">
                            <mat-icon>close</mat-icon>
                          </button>
                        }
                      </div>
                      <div class="mh-chips-grid mh-other-grid">
                        @for (h of filteredUnusedMasterFeeHeads; track getHeadOptionKey(h)) {
                          @let k = getHeadOptionKey(h);
                          <button
                            type="button"
                            class="mh-chip mh-chip-muted"
                            [class.selected]="isMultiHeadSelected(k)"
                            (click)="toggleMultiHead(h)">
                            <span class="mh-left">
                              <mat-icon>{{ isMultiHeadSelected(k) ? 'check_box' : 'check_box_outline_blank' }}</mat-icon>
                              <span class="mh-name">{{ h.headName }}</span>
                            </span>
                            <span class="mh-rate mh-rate-future">Master</span>
                          </button>
                        }
                      </div>
                    }
                  </div>
                }

                @if (selectedHeadKeys.size === 0) {
                  <div class="mh-helper-hint">
                    <mat-icon>touch_app</mat-icon>
                    <span>Click any fee head(s) above (e.g. Tuition Fee, Transport Fee, Exam Fee) — Fee Heads Master stays untouched for other students.</span>
                  </div>
                }
              </div>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Concession Category</mat-label>
                <mat-select formControlName="concessionType">
                  <mat-option value="EWS_RTE">EWS / Financial Relief</mat-option>
                  <mat-option value="SpecialManagement">Management Fee Waiver</mat-option>
                  <mat-option value="MeritScholarship">Merit Scholarship</mat-option>
                  <mat-option value="StaffWard">Staff Ward / Teacher Child</mat-option>
                  <mat-option value="SiblingDiscount">Sibling Discount</mat-option>
                  <mat-option value="SportsQuota">Sports / Cultural Quota</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Waiver Label / Policy Title</mat-label>
                <input matInput formControlName="title" placeholder="e.g. Financial Relief Fee Waiver" />
              </mat-form-field>
            } @else {
              <!-- 1. Single Fee Head Selection for Partial / Custom Discount -->
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Target Fee Head</mat-label>
                <mat-select formControlName="headKey">
                  <mat-option value="ALL_RECURRING">All Applicable Recurring Heads on Invoice</mat-option>
                  @for (h of context.availableFeeHeads; track getHeadOptionKey(h)) {
                    <mat-option [value]="getHeadOptionKey(h)">
                      {{ h.headName }}
                      @if (h.currentAmount > 0) {
                        (Current: ₹{{ h.currentAmount | number:'1.0-0' }}/mo)
                      }
                    </mat-option>
                  }
                </mat-select>
                <mat-hint>Does NOT alter Fee Heads Master for other students</mat-hint>
              </mat-form-field>

              <!-- 2. Concession Category -->
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Concession Category</mat-label>
                <mat-select formControlName="concessionType">
                  <mat-option value="SpecialManagement">Management Fee Concession</mat-option>
                  <mat-option value="MeritScholarship">Merit Scholarship</mat-option>
                  <mat-option value="StaffWard">Staff Ward / Teacher Child</mat-option>
                  <mat-option value="EWS_RTE">EWS / Financial Relief</mat-option>
                  <mat-option value="SiblingDiscount">Sibling Discount</mat-option>
                  <mat-option value="SportsQuota">Sports / Cultural Quota</mat-option>
                </mat-select>
              </mat-form-field>

              <!-- 3. Entry Mode Selector -->
              <div class="full-span entry-mode-strip">
                <div class="em-header-row">
                  <span class="em-label" style="margin-bottom: 0;">How do you want to set discount?</span>
                  <button
                    type="button"
                    class="freeship-preset-btn"
                    (click)="switchActionMode('RemoveHeads')"
                    matTooltip="Switch to Multi-Head 100% Removal mode (no % input needed)">
                    <mat-icon>playlist_remove</mat-icon>
                    <span>Switch to Multi-Head Removal Mode</span>
                  </button>
                </div>
                <div class="em-pills" style="margin-top: 8px;">
                <button
                  type="button"
                  class="em-pill"
                  [class.active]="entryMode === 'TargetPayable'"
                  [disabled]="currentHeadBaseAmount <= 0"
                  (click)="switchEntryMode('TargetPayable')"
                  [matTooltip]="currentHeadBaseAmount <= 0 ? 'Select a fee head with an active amount first' : 'Enter the final amount the student should pay (e.g. 300 instead of 400)'">
                  <mat-icon>price_check</mat-icon>
                  <span>Set New Payable Fee (₹)</span>
                </button>
                <button
                  type="button"
                  class="em-pill"
                  [class.active]="entryMode === 'FixedDiscount'"
                  (click)="switchEntryMode('FixedDiscount')">
                  <mat-icon>currency_rupee</mat-icon>
                  <span>Enter Flat Discount (₹ Off)</span>
                </button>
                <button
                  type="button"
                  class="em-pill"
                  [class.active]="entryMode === 'PercentDiscount'"
                  (click)="switchEntryMode('PercentDiscount')">
                  <mat-icon>percent</mat-icon>
                  <span>Enter Percentage (% Off)</span>
                </button>
              </div>
            </div>

            <!-- 4. Amount Inputs -->
              @if (entryMode === 'TargetPayable') {
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>New Student Fee Amount (₹)</mat-label>
                  <input matInput type="number" min="0" [max]="currentHeadBaseAmount" formControlName="targetPayableAmount" placeholder="e.g. 300" />
                  <span matPrefix style="padding-left: 6px; font-weight: 700; color: #64748b;">₹&nbsp;</span>
                  <mat-hint>Current: ₹{{ currentHeadBaseAmount | number:'1.0-0' }} &rarr; Discount: ₹{{ computedDiscountValue | number:'1.0-2' }}/mo</mat-hint>
                </mat-form-field>
              } @else if (entryMode === 'FixedDiscount') {
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Flat Discount Per Month (₹)</mat-label>
                  <input matInput type="number" min="1" formControlName="fixedDiscountAmount" placeholder="e.g. 100" />
                  <span matPrefix style="padding-left: 6px; font-weight: 700; color: #64748b;">₹&nbsp;</span>
                  @if (currentHeadBaseAmount > 0) {
                    <mat-hint>New payable on ₹{{ currentHeadBaseAmount | number:'1.0-0' }}: ₹{{ MathMax(0, currentHeadBaseAmount - computedDiscountValue) | number:'1.0-2' }}/mo</mat-hint>
                  }
                </mat-form-field>
              } @else {
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Discount Percentage (%)</mat-label>
                  <input matInput type="number" min="1" max="100" formControlName="percentDiscountValue" placeholder="e.g. 25" />
                  <span matSuffix style="padding-right: 8px; font-weight: 700; color: #64748b;">%</span>
                  @if (currentHeadBaseAmount > 0) {
                    <mat-hint>₹{{ MathRound(currentHeadBaseAmount * (computedDiscountValue / 100)) | number:'1.0-0' }} off per month on ₹{{ currentHeadBaseAmount | number:'1.0-0' }}</mat-hint>
                  }
                </mat-form-field>
              }

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Concession Label / Policy Title</mat-label>
                <input matInput formControlName="title" placeholder="e.g. Tuition Fee Concession" />
              </mat-form-field>

              @if (matchedExistingRule) {
                <div class="full-span prefill-info-chip">
                  <mat-icon>history</mat-icon>
                  <span>
                    Loaded previous discount: <strong>{{ matchedExistingRule.title }}</strong>
                    ({{ matchedExistingRule.discountMode === 'Percentage' ? matchedExistingRule.discountValue + '% Off' : '₹' + matchedExistingRule.discountValue + ' Off/mo' }}
                    &bull; {{ matchedExistingRule.status === 'Active' ? 'Active' : 'Paused' }})
                    &mdash; Edit amount above to update existing rule, or change fee head for another head.
                  </span>
                </div>
              }
            }

            <!-- 5. Scope Cards -->
            <div class="full-span scope-cards-wrap">
              <div class="scope-header-row">
                <span class="em-label">{{ isScopeHindi ? 'यह छूट / माफ़ी कहाँ लागू हो?' : 'Where should this discount apply?' }}</span>
                <div class="scope-lang-toggle" role="group" aria-label="Scope language toggle">
                  <button type="button" class="slt-btn" [class.active]="!isScopeHindi" (click)="setScopeLang('EN')">ENG</button>
                  <button type="button" class="slt-btn" [class.active]="isScopeHindi" (click)="setScopeLang('HI')">हिंदी</button>
                </div>
              </div>
              <div class="scope-cards-grid">
                <button
                  type="button"
                  class="scope-card"
                  [class.active]="discountForm.value.applicationScope === 'PendingAndFuture'"
                  (click)="setScope('PendingAndFuture')">
                  <div class="sc-top">
                    <mat-icon>all_inclusive</mat-icon>
                    <strong>{{ isScopeHindi ? 'बकाया + आने वाले सभी महीने' : 'Pending + All Future Months' }}</strong>
                    <span class="rec-tag">{{ isScopeHindi ? 'सुझावित' : 'Recommended' }}</span>
                  </div>
                  <p>{{ isScopeHindi
                    ? 'नीचे चुने हुए पुराने बकाया बिलों को अभी अपडेट करेगा और आने वाले हर महीने / Catch-Up / Auto-Pilot बिलों पर अपने आप लागू होगा।'
                    : 'Updates selected existing pending invoices NOW & auto-applies on upcoming monthly / Catch-Up / Auto-Pilot bills.' }}</p>
                </button>

                <button
                  type="button"
                  class="scope-card"
                  [class.active]="discountForm.value.applicationScope === 'SelectedPendingInvoices'"
                  [disabled]="context.pendingInvoices.length === 0"
                  (click)="setScope('SelectedPendingInvoices')">
                  <div class="sc-top">
                    <mat-icon>receipt_long</mat-icon>
                    <strong>{{ isScopeHindi ? 'केवल चुने हुए बकाया बिल' : 'Selected Pending Bills Only' }}</strong>
                  </div>
                  <p>{{ isScopeHindi
                    ? ('नीचे टिक किए गए बकाया बिलों पर ही एक बार लागू होगा। आने वाले महीनों में सामान्य ₹' + (currentHeadBaseAmount > 0 ? (currentHeadBaseAmount | number:'1.0-0') : 'Master') + ' शुल्क लगेगा।')
                    : ('One-time discount on checked pending invoices below. Upcoming months remain normal ₹' + (currentHeadBaseAmount > 0 ? (currentHeadBaseAmount | number:'1.0-0') : 'Master') + '.') }}</p>
                </button>

                <button
                  type="button"
                  class="scope-card"
                  [class.active]="discountForm.value.applicationScope === 'FutureOnly'"
                  (click)="setScope('FutureOnly')">
                  <div class="sc-top">
                    <mat-icon>event_upcoming</mat-icon>
                    <strong>{{ isScopeHindi ? 'केवल आने वाले महीने' : 'Future Months Only' }}</strong>
                  </div>
                  <p>{{ isScopeHindi
                    ? 'पहले से बने हुए बिलों में कोई बदलाव नहीं होगा; केवल आने वाले महीनों (Auto-Pilot / नए बिल) से यह नियम लागू होगा।'
                    : 'Leaves already-generated bills untouched; saves permanent discount rule starting from upcoming billing cycles.' }}</p>
                </button>
              </div>
            </div>

            <!-- 5b. Dynamic Future Validity Control (Applies to PendingAndFuture & FutureOnly) -->
            @if (discountForm.value.applicationScope !== 'SelectedPendingInvoices') {
              <div class="full-span validity-control-box">
                <span class="em-label">Future Billing Validity &amp; Restriction Control</span>
                <div class="em-pills">
                  <button
                    type="button"
                    class="em-pill"
                    [class.active]="discountForm.value.validityMode === 'ongoing'"
                    (click)="setValidityMode('ongoing')">
                    <mat-icon>all_inclusive</mat-icon>
                    <span>Ongoing (Jan, Feb, Mar... Auto)</span>
                  </button>
                  @if (context.currentSessionEnd) {
                    <button
                      type="button"
                      class="em-pill"
                      [class.active]="discountForm.value.validityMode === 'sessionEnd'"
                      (click)="setValidityMode('sessionEnd')">
                      <mat-icon>school</mat-icon>
                      <span>Till Session End ({{ context.currentSessionLabel }}: {{ context.currentSessionEnd | date:'dd MMM yyyy':'Asia/Kolkata' }})</span>
                    </button>
                  }
                  <button
                    type="button"
                    class="em-pill"
                    [class.active]="discountForm.value.validityMode === 'custom'"
                    (click)="setValidityMode('custom')">
                    <mat-icon>event_busy</mat-icon>
                    <span>Restrict Until Custom Date</span>
                  </button>
                </div>

                @if (discountForm.value.validityMode === 'custom') {
                  <div class="custom-validity-dates">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Rule Starts From</mat-label>
                      <input matInput [matDatepicker]="fromRulePicker" formControlName="applicableFromDate" placeholder="DD/MM/YYYY" (click)="fromRulePicker.open()" />
                      <mat-datepicker-toggle matIconSuffix [for]="fromRulePicker"></mat-datepicker-toggle>
                      <mat-datepicker #fromRulePicker></mat-datepicker>
                      <mat-hint>Discount active starting from this date</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Restrict / Stop After Date</mat-label>
                      <input matInput [matDatepicker]="toRulePicker" formControlName="applicableToDate" placeholder="DD/MM/YYYY" (click)="toRulePicker.open()" />
                      <mat-datepicker-toggle matIconSuffix [for]="toRulePicker"></mat-datepicker-toggle>
                      <mat-datepicker #toRulePicker></mat-datepicker>
                      <mat-hint>Invoices after this date bill normal fee automatically</mat-hint>
                    </mat-form-field>
                  </div>
                }

                <div class="validity-note">
                  <mat-icon>info_outline</mat-icon>
                  @if (discountForm.value.validityMode === 'ongoing') {
                    <span>Upcoming months (Jan, Feb, Mar...) will automatically receive this concession until you Pause, Restrict Date, or Remove the rule above.</span>
                  } @else if (discountForm.value.validityMode === 'sessionEnd') {
                    <span>Applies automatically through <strong>{{ context.currentSessionEnd | date:'dd MMM yyyy':'Asia/Kolkata' }}</strong> ({{ context.currentSessionLabel }}); new session bills will revert to normal fee.</span>
                  } @else {
                    <span>Applies only through <strong>{{ discountForm.value.applicableToDate ? (discountForm.value.applicableToDate | date:'dd MMM yyyy':'Asia/Kolkata') : 'selected end date' }}</strong>; bills after that automatically revert to normal fee.</span>
                  }
                </div>
              </div>
            }

            <!-- 6. Approved By & Remarks -->
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Approved By</mat-label>
              <input matInput formControlName="approvedBy" placeholder="e.g. Principal / Director" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Remarks / Justification (Optional)</mat-label>
              <input matInput formControlName="remarks" placeholder="e.g. Approved by Management — tuition ₹300/month" />
            </mat-form-field>

            @if (discountForm.value.applicationScope !== 'FutureOnly' && context.pendingInvoices.length > 0 && (actionMode === 'RemoveHeads' || isFullWaiverMode)) {
              <div class="full-span pending-mode-box">
                <span class="em-label">How should checked pending bills handle selected fee head(s)?</span>
                <div class="em-pills">
                  <button
                    type="button"
                    class="em-pill remove-mode-pill"
                    [class.active]="discountForm.value.pendingBillMode === 'RemoveHead'"
                    (click)="setPendingBillMode('RemoveHead')">
                    <mat-icon>playlist_remove</mat-icon>
                    <span>Remove Selected Head(s) Completely</span>
                  </button>
                  <button
                    type="button"
                    class="em-pill"
                    [class.active]="discountForm.value.pendingBillMode === 'ConcessionItem'"
                    (click)="setPendingBillMode('ConcessionItem')">
                    <mat-icon>receipt</mat-icon>
                    <span>Keep Head &amp; Show Concession (-₹)</span>
                  </button>
                </div>
                <div class="validity-note">
                  <mat-icon>info_outline</mat-icon>
                  @if (discountForm.value.pendingBillMode === 'RemoveHead') {
                    <span>Checked Fee Head(s) will be cleanly <strong>deleted</strong> from checked unpaid months, keeping other Fee Heads (e.g. Exam, Transport) &amp; Fee Heads Master intact!</span>
                  } @else {
                    <span>Adds a visible <strong>-₹ Concession</strong> line on each checked unpaid bill for transparent Fee Card &amp; audit trail.</span>
                  }
                </div>
              </div>
            }
          </form>

          <!-- 7. Pending Invoices Interactive Checklist & Flexible Month Range Selector -->
          @if (discountForm.value.applicationScope !== 'FutureOnly') {
            <div class="invoices-preview-section">
              <div class="ips-header">
                <div class="ips-title">
                  <mat-icon>fact_check</mat-icon>
                  <span>Select Months / Invoices to Adjust ({{ selectedEligibleInvoices.length }} / {{ context.pendingInvoices.length }})</span>
                </div>
                <div class="ips-actions">
                  <button type="button" class="mini-link-btn" (click)="selectAllInvoices(true)">All ({{ context.pendingInvoices.length }})</button>
                  @if (context.pendingInvoices.length >= 2) {
                    <button type="button" class="mini-link-btn" (click)="selectLatestMonthOnly()">Latest 1</button>
                  }
                  <button type="button" class="mini-link-btn" (click)="selectAllInvoices(false)">Clear</button>
                </div>
              </div>

              @if (context.pendingInvoices.length > 1) {
                <form [formGroup]="discountForm" class="month-range-picker-bar">
                  <span class="mrp-label">Quick Month Range:</span>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="mrp-select">
                    <mat-label>From Month</mat-label>
                    <mat-select formControlName="rangeFromId" (selectionChange)="onMonthRangeChange()">
                      @for (mInv of context.pendingInvoices; track mInv.invoiceId) {
                        <mat-option [value]="mInv.invoiceId">{{ getInvoiceMonthLabel(mInv) }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <span class="mrp-arrow">&rarr;</span>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="mrp-select">
                    <mat-label>To Month</mat-label>
                    <mat-select formControlName="rangeToId" (selectionChange)="onMonthRangeChange()">
                      @for (mInv of context.pendingInvoices; track mInv.invoiceId) {
                        <mat-option [value]="mInv.invoiceId">{{ getInvoiceMonthLabel(mInv) }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </form>
              }

              @if (context.pendingInvoices.length > 0) {
                <div class="table-responsive">
                  <table class="inv-preview-table">
                    <thead>
                      <tr>
                        <th style="width: 46px;">
                          <mat-checkbox
                            color="primary"
                            [checked]="isAllEligibleSelected"
                            [indeterminate]="isSomeEligibleSelected"
                            [disabled]="eligiblePendingInvoices.length === 0"
                            (change)="selectAllInvoices($event.checked)"
                            matTooltip="Select / Deselect All Eligible Invoices"
                            aria-label="Select all invoices">
                          </mat-checkbox>
                        </th>
                        <th>Invoice &amp; Period</th>
                        <th>Fee Heads Breakdown</th>
                        <th>Current Due</th>
                        <th>Discount Now</th>
                        <th>New Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (inv of context.pendingInvoices; track inv.invoiceId) {
                        @let preview = getInvoicePreview(inv);
                        <tr [class.row-selected]="isInvoiceSelected(inv.invoiceId)" [class.row-ineligible]="!preview.eligible">
                          <td>
                            <mat-checkbox
                              color="primary"
                              [checked]="isInvoiceSelected(inv.invoiceId)"
                              [disabled]="!preview.eligible"
                              (change)="toggleInvoice(inv.invoiceId, $event.checked)">
                            </mat-checkbox>
                          </td>
                          <td>
                            <div class="inv-no-txt">
                              {{ inv.invoiceNumber }}
                              @if (isUpcomingFutureInvoice(inv)) {
                                <span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:8px;background:#e0f2fe;color:#0369a1;font-size:10px;font-weight:700;">Upcoming / Future</span>
                              }
                            </div>
                            <div class="inv-title-txt">{{ inv.title }}</div>
                            <div class="inv-date-txt">Due: <span [appIstDatetime]="inv.dueDate" format="date"></span></div>
                          </td>
                          <td>
                            <div class="head-chips-wrap">
                              @for (it of inv.items; track it.id) {
                                <span class="hc-pill" [class.neg]="it.amount < 0" [class.target-match]="isTargetItem(it)">
                                  {{ it.headName }}: ₹{{ it.amount | number:'1.0-0' }}
                                </span>
                              }
                            </div>
                          </td>
                          <td class="num-col">₹{{ inv.dueAmount | number:'1.2-2' }}</td>
                          <td class="num-col disc-col">
                            @if (isInvoiceSelected(inv.invoiceId) && preview.discountAmount > 0) {
                              -₹{{ preview.discountAmount | number:'1.2-2' }}
                              @if (preview.willRemoveHead) {
                                <div class="remove-head-tag">Remove Head</div>
                              }
                            } @else if (!preview.eligible) {
                              <span class="muted-tag">{{ preview.skipReason }}</span>
                            } @else {
                              ₹0.00
                            }
                          </td>
                          <td class="num-col net-col">
                            @if (isInvoiceSelected(inv.invoiceId) && preview.discountAmount > 0) {
                              <strong>₹{{ preview.newDue | number:'1.2-2' }}</strong>
                            } @else {
                              ₹{{ inv.dueAmount | number:'1.2-2' }}
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>

                <div class="preview-summary-bar">
                  <div class="ps-item">
                    <span>Selected Bills Total Before:</span>
                    <strong>₹{{ totalPreviewBefore | number:'1.2-2' }}</strong>
                  </div>
                  <div class="ps-item green">
                    <span>Total Discount Applied:</span>
                    <strong>-₹{{ totalPreviewDiscount | number:'1.2-2' }}</strong>
                  </div>
                  <div class="ps-item blue">
                    <span>New Net Payable Balance:</span>
                    <strong>₹{{ totalPreviewAfter | number:'1.2-2' }}</strong>
                  </div>
                </div>
              } @else {
                <div class="empty-pending-note">
                  <mat-icon>info</mat-icon>
                  <span>No pending unpaid invoices found for this student. Choose "Future Months Only" to save a permanent rule.</span>
                </div>
              }
            </div>
          }
        }
      </mat-dialog-content>

      <div class="dialog-footer">
        <button type="button" matButton="filled" class="app-button-cancel" (click)="close()" [disabled]="saving">
          Cancel
        </button>
        <button
          type="button"
          color="primary"
          matButton="filled"
          class="action-btn"
          [disabled]="!canSubmit || saving || loading"
          (click)="submit()">
          <mat-icon>check_circle</mat-icon>
          <span>{{ submitButtonLabel }}</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .discount-dialog-shell {
      display: flex;
      flex-direction: column;
      max-height: 92vh;
      width: 100%;
      overflow: hidden;
    }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-shrink: 0;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }

    .header-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .dialog-title {
      margin: 0 !important;
      padding: 0 !important;
      font-size: 1.15rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .dialog-subtitle {
      margin: 3px 0 0;
      font-size: 0.8rem;
      color: #3b82f6;
      line-height: 1.35;
      strong { color: #1e40af; }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }

    .dialog-body {
      padding: 14px 20px !important;
      display: flex;
      flex-direction: column;
      gap: 12px;
      flex: 1 1 auto;
      min-height: 0;
      max-height: none !important;
      overflow-y: auto;
      > * { flex-shrink: 0; }
    }

    .active-rules-panel {
      border-radius: 10px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex-shrink: 0;
    }

    .arp-head {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #92400e;
      font-size: 0.83rem;
      mat-icon { color: #d97706; font-size: 18px; width: 18px; height: 18px; }
    }

    .arp-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .arp-item {
      background: #ffffff;
      border: 1px solid #fde68a;
      border-radius: 8px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      &.paused { border-color: #cbd5e1; background: #f8fafc; }
    }

    .arp-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    .arp-info { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .arp-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 0.82rem;
      color: #0f172a;
    }
    .arp-val-chip {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: #dcfce7;
      color: #166534;
    }
    .arp-head-chip {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 6px;
      background: #eff6ff;
      color: #1e40af;
    }
    .arp-status-chip {
      font-size: 0.71rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1d4ed8;
      &.paused { background: #fef3c7; color: #b45309; }
    }
    .arp-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 0.74rem;
      color: #475569;
      .limit-txt { color: #b45309; }
      .ongoing-txt { color: #047857; font-weight: 600; }
    }

    .arp-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }

    .arp-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #1e3a8a;
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
      &:hover:not(:disabled) { background: #eff6ff; border-color: #93c5fd; }
      &.warn { color: #b45309; border-color: #fcd34d; &:hover:not(:disabled) { background: #fffbeb; } }
      &.resume { color: #047857; border-color: #6ee7b7; &:hover:not(:disabled) { background: #ecfdf5; } }
      &.danger { color: #b91c1c; border-color: #fca5a5; &:hover:not(:disabled) { background: #fef2f2; } }
      &:disabled { opacity: 0.5; cursor: not-allowed; }
    }

    .arp-edit-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 10px;
      align-items: center;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
      > mat-form-field { width: 100%; min-width: 0; }
    }

    .validity-control-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .custom-validity-dates {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      align-items: start;
      > mat-form-field { width: 100%; min-width: 0; }
    }

    .validity-note {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 0.77rem;
      color: #1e40af;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; flex-shrink: 0; }
    }

    .prefill-info-chip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 8px;
      background: #ecfdf5;
      border: 1px solid #86efac;
      color: #065f46;
      font-size: 0.78rem;
      line-height: 1.35;
      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #059669; flex-shrink: 0; }
    }

    .discount-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px 12px;
      align-items: start;
      width: 100%;
      > mat-form-field { width: 100%; min-width: 0; }
    }

    .full-span {
      grid-column: 1 / -1;
      width: 100%;
    }

    .em-label {
      display: block;
      font-size: 0.78rem;
      font-weight: 700;
      color: #475569;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .entry-mode-strip {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
    }

    .action-mode-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 6px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
    }

    .am-pill {
      flex: 1 1 220px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 9px 14px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: #475569;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.16s ease;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &:hover:not(.active) { background: rgba(255, 255, 255, 0.7); color: #1e293b; }
      &.active {
        background: #2563eb;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
      }
      &.remove-tab.active {
        background: #0f766e;
        box-shadow: 0 2px 6px rgba(15, 118, 110, 0.28);
      }
    }

    .multi-head-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }

    .mh-title-stack {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .mh-sub-hint {
      font-size: 0.74rem;
      color: #0369a1;
      font-weight: 500;
    }

    .mh-chips-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 8px;
      min-width: 0;
    }

    .mh-chip {
      width: 100%;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 11px;
      border-radius: 9px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #1e293b;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
      transition: all 0.15s ease;
      .mh-left {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        flex: 1;
      }
      .mh-name {
        line-height: 1.25;
        word-break: break-word;
      }
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #64748b; flex-shrink: 0; }
      .mh-rate {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .mh-rate-future {
        background: #f1f5f9;
        color: #64748b;
        border-color: #cbd5e1;
      }
      &.mh-chip-muted {
        background: #fcfdff;
        color: #475569;
      }
      &:hover:not(.selected) { border-color: #0d9488; background: #f0fdfa; }
      &.selected {
        background: #0f766e;
        border-color: #0f766e;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(15, 118, 110, 0.22);
        mat-icon { color: #ffffff; }
        .mh-rate { background: rgba(255, 255, 255, 0.2); color: #ffffff; border-color: transparent; }
      }
    }

    .mh-other-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 4px;
      border-top: 1px dashed #cbd5e1;
    }

    .mh-other-toggle-row {
      display: flex;
      align-items: center;
      justify-content: flex-start;
    }

    .mh-other-toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #475569;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
      &:hover { background: #eff6ff; border-color: #93c5fd; color: #1e40af; }
    }

    .mh-search-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 5px 10px;
      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #64748b; flex-shrink: 0; }
      .mh-search-input {
        flex: 1;
        border: none;
        outline: none;
        font-size: 0.8rem;
        color: #0f172a;
        background: transparent;
        min-width: 0;
      }
      .mh-search-clear {
        border: none;
        background: transparent;
        cursor: pointer;
        padding: 0;
        display: flex;
        align-items: center;
        color: #64748b;
      }
    }

    .mh-other-grid {
      max-height: 190px;
      overflow-y: auto;
      padding-right: 2px;
    }

    .mh-helper-hint {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      color: #0369a1;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 7px 10px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; flex-shrink: 0; }
    }

    .month-range-picker-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding: 10px 14px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      .mrp-label { font-size: 0.76rem; font-weight: 700; color: #475569; text-transform: uppercase; white-space: nowrap; }
      .mrp-arrow { font-weight: 700; color: #64748b; }
      .mrp-select { flex: 1 1 180px; min-width: 150px; }
    }

    .em-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }

    .freeship-preset-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1.5px solid #16a34a;
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      color: #15803d;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.16s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover {
        background: #16a34a;
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(22, 163, 74, 0.25);
      }
    }

    .pending-mode-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 11px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .em-pill.remove-mode-pill.active {
      background: #0f766e !important;
      border-color: #0f766e !important;
      color: #ffffff !important;
    }

    .remove-head-tag {
      margin-top: 2px;
      display: inline-block;
      font-size: 0.66rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: #ccfbf1;
      color: #0f766e;
      border: 1px solid #5eead4;
    }

    .em-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .em-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
      mat-icon { font-size: 17px; width: 17px; height: 17px; }
      &:hover:not(:disabled):not(.active) { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
      &.active {
        background: #2563eb;
        border-color: #1d4ed8;
        color: #ffffff;
        box-shadow: 0 3px 8px -2px rgba(37, 99, 235, 0.35);
      }
      &:disabled { opacity: 0.48; cursor: not-allowed; }
    }

    .scope-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 6px;
    }

    .scope-lang-toggle {
      display: inline-flex;
      align-items: center;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 2px;
      gap: 2px;
    }

    .slt-btn {
      border: none;
      background: transparent;
      color: #475569;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
      &:hover:not(.active) { color: #1e3a8a; }
      &.active {
        background: #2563eb;
        color: #ffffff;
        box-shadow: 0 1px 3px rgba(37, 99, 235, 0.35);
      }
    }

    .scope-cards-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .scope-card {
      text-align: left;
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      flex-direction: column;
      gap: 6px;
      &:hover:not(:disabled):not(.active) { border-color: #93c5fd; background: #f8fafc; }
      &.active {
        border-color: #2563eb;
        background: #eff6ff;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.14);
      }
      &:disabled { opacity: 0.5; cursor: not-allowed; }

      .sc-top {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        color: #1e3a8a;
        font-size: 0.84rem;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      }
      .rec-tag {
        font-size: 0.66rem;
        font-weight: 700;
        background: #dcfce7;
        color: #166534;
        padding: 2px 7px;
        border-radius: 999px;
      }
      p {
        margin: 0;
        font-size: 0.75rem;
        color: #475569;
        line-height: 1.35;
      }
    }

    .invoices-preview-section {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      flex-shrink: 0;
    }

    .ips-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding: 10px 14px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .ips-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 0.88rem;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .ips-actions {
      display: flex;
      gap: 10px;
    }

    .mini-link-btn {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 0.75rem;
      font-weight: 600;
      color: #1d4ed8;
      cursor: pointer;
      &:hover { background: #eff6ff; }
    }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .inv-preview-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 640px;
      th {
        text-align: left;
        padding: 9px 12px;
        font-size: 0.73rem;
        font-weight: 700;
        color: #475569;
        background: #f1f5f9;
        border-bottom: 1px solid #cbd5e1;
        white-space: nowrap;
      }
      td {
        padding: 10px 12px;
        border-bottom: 1px solid #e2e8f0;
        vertical-align: top;
        font-size: 0.82rem;
      }
      tr.row-selected { background: #f0fdf4; }
      tr.row-ineligible { opacity: 0.55; background: #f8fafc; }
    }

    .inv-no-txt { font-weight: 700; color: #1e3a8a; font-size: 0.8rem; }
    .inv-title-txt { font-size: 0.77rem; color: #334155; }
    .inv-date-txt { font-size: 0.72rem; color: #64748b; margin-top: 2px; }

    .head-chips-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .hc-pill {
      font-size: 0.71rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #e2e8f0;
      &.target-match { background: #dbeafe; border-color: #93c5fd; color: #1e3a8a; font-weight: 700; }
      &.neg { background: #dcfce7; border-color: #86efac; color: #166534; }
    }

    .num-col { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .disc-col { color: #059669; font-weight: 700; }
    .net-col { color: #1e3a8a; }
    .muted-tag { font-size: 0.72rem; color: #64748b; font-weight: 500; }

    .preview-summary-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      background: #eff6ff;
      border-top: 1px solid #bfdbfe;
      font-size: 0.85rem;
      .ps-item { display: flex; align-items: center; gap: 8px; color: #334155; }
      .ps-item.green strong { color: #047857; font-size: 0.96rem; }
      .ps-item.blue strong { color: #1e3a8a; font-size: 0.98rem; }
    }

    .empty-pending-note {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 14px;
      color: #475569;
      font-size: 0.83rem;
      mat-icon { color: #3b82f6; }
    }

    .dialog-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding: 12px 20px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    @media (max-width: 780px) {
      .discount-form-grid { grid-template-columns: minmax(0, 1fr); }
      .scope-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 6px;
    }

    .scope-lang-toggle {
      display: inline-flex;
      align-items: center;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 2px;
      gap: 2px;
    }

    .slt-btn {
      border: none;
      background: transparent;
      color: #475569;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
      &:hover:not(.active) { color: #1e3a8a; }
      &.active {
        background: #2563eb;
        color: #ffffff;
        box-shadow: 0 1px 3px rgba(37, 99, 235, 0.35);
      }
    }

    .scope-cards-grid { grid-template-columns: minmax(0, 1fr); }
      .custom-validity-dates { grid-template-columns: minmax(0, 1fr); }
    }
  `]
})
export class StudentDiscountDialogComponent implements OnInit {
  loading = true;
  saving = false;
  hasRuleChanged = false;
  editingRuleId: string | null = null;
  matchedExistingRule: StudentFeeConcession | null = null;
  context: StudentDiscountContext | null = null;
  actionMode: 'RemoveHeads' | 'CustomDiscount' = 'CustomDiscount';
  entryMode: 'TargetPayable' | 'FixedDiscount' | 'PercentDiscount' = 'TargetPayable';
  selectedHeadKeys = new Set<string>();
  selectedInvoiceIds = new Set<string>();
  showOtherMasterHeads = false;
  discountForm: FormGroup;
  ruleEditForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<StudentDiscountDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: StudentDiscountDialogData
  ) {
    const approver = this.authService.currentUser()?.fullName || 'Administration';
    const todayIstStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const todayDate = this.toPickerDate(todayIstStr);
    this.discountForm = this.fb.group({
      headKey: ['ALL_RECURRING', Validators.required],
      concessionType: ['SpecialManagement', Validators.required],
      targetPayableAmount: [null],
      fixedDiscountAmount: [null],
      percentDiscountValue: [null],
      title: ['Tuition Fee Concession', Validators.required],
      applicationScope: ['PendingAndFuture', Validators.required],
      scopeLang: ['EN'],
      pendingBillMode: ['ConcessionItem'],
      validityMode: ['sessionEnd', Validators.required],
      applicableFromDate: [todayDate],
      applicableToDate: [null],
      approvedBy: [approver],
      remarks: [''],
      headSearchTerm: [''],
      rangeFromId: [''],
      rangeToId: ['']
    });
    this.ruleEditForm = this.fb.group({
      validityMode: ['ongoing', Validators.required],
      applicableToDate: [null]
    });
  }

  private toIstDateString(val?: string | Date | null): string {
    if (!val) return '';
    if (val instanceof Date) {
      if (isNaN(val.getTime())) return '';
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    const isoDatePrefix = /^\d{4}-\d{2}-\d{2}/.exec(String(val));
    if (isoDatePrefix && !String(val).includes('T')) {
      return isoDatePrefix[0];
    }
    const parsed = new Date(val);
    if (isNaN(parsed.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(parsed);
  }

  private toPickerDate(val?: string | Date | null): Date | null {
    const str = this.toIstDateString(val);
    if (!str) return null;
    const parts = str.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  ngOnInit(): void {
    this.discountForm.get('headKey')?.valueChanges.subscribe(() => {
      this.applyPrePopulationForSelectedHead();
    });
    this.reloadContext(true);
  }

  private findMatchingRuleForHead(head: StudentDiscountHeadOption | null): StudentFeeConcession | null {
    if (!this.context?.activeConcessions?.length) return null;
    const sorted = [...this.context.activeConcessions].sort((a, b) =>
      (a.status === 'Active' ? 0 : 1) - (b.status === 'Active' ? 0 : 1)
    );
    if (!head) {
      return sorted.find(c => !c.feeHeadId) || null;
    }
    return sorted.find(c =>
      (head.feeHeadId && c.feeHeadId === head.feeHeadId) ||
      (!c.feeHeadId && !head.feeHeadId) ||
      (c.feeHeadName && c.feeHeadName.trim().toLowerCase() === head.headName.trim().toLowerCase())
    ) || null;
  }

  private applyPrePopulationForSelectedHead(): void {
    if (!this.context) return;
    const sel = this.selectedHeadOption;
    const base = this.currentHeadBaseAmount;
    const rule = this.findMatchingRuleForHead(sel);
    this.matchedExistingRule = rule;

    if (rule) {
      const flatVal = rule.discountMode === 'Percentage'
        ? (base > 0 ? Math.round((base * (rule.discountValue / 100)) * 100) / 100 : null)
        : rule.discountValue;
      const pctVal = rule.discountMode === 'Percentage'
        ? rule.discountValue
        : (base > 0 ? Math.round(((rule.discountValue / base) * 100) * 100) / 100 : null);
      const payableVal = (base > 0 && flatVal !== null)
        ? Math.max(0, Math.round((base - flatVal) * 100) / 100)
        : null;

      if (rule.discountMode === 'Percentage') {
        this.entryMode = 'PercentDiscount';
      } else {
        this.entryMode = 'FixedDiscount';
      }

      const sessionEndStr = this.toIstDateString(this.context.currentSessionEnd);
      const curFromStr = this.toIstDateString(rule.applicableFrom);
      const curToStr = this.toIstDateString(rule.applicableTo);
      const vMode: 'ongoing' | 'sessionEnd' | 'custom' = !curToStr
        ? 'ongoing'
        : (sessionEndStr && curToStr === sessionEndStr ? 'sessionEnd' : 'custom');

      this.discountForm.patchValue({
        concessionType: rule.concessionType || 'SpecialManagement',
        title: rule.title || (sel ? `${sel.headName} Concession` : 'Student Fee Concession'),
        targetPayableAmount: payableVal,
        fixedDiscountAmount: flatVal,
        percentDiscountValue: pctVal,
        validityMode: vMode,
        applicableFromDate: this.toPickerDate(curFromStr) || this.toPickerDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())),
        applicableToDate: curToStr ? this.toPickerDate(curToStr) : null,
        approvedBy: rule.approvedBy || this.discountForm.value.approvedBy,
        remarks: rule.remarks || ''
      }, { emitEvent: false });
    } else {
      if (this.entryMode === 'TargetPayable' && base <= 0) {
        this.entryMode = 'FixedDiscount';
      }
      this.discountForm.patchValue({
        title: sel ? `${sel.headName} Concession` : 'Student Fee Concession',
        targetPayableAmount: null,
        fixedDiscountAmount: null,
        percentDiscountValue: null,
        validityMode: this.context.currentSessionEnd ? 'sessionEnd' : 'ongoing',
        applicableToDate: null,
        remarks: ''
      }, { emitEvent: false });
    }

    this.selectedInvoiceIds.clear();
    for (const inv of this.context.pendingInvoices) {
      if (this.getInvoicePreview(inv).eligible) {
        this.selectedInvoiceIds.add(inv.invoiceId);
      }
    }
  }

  private reloadContext(initialLoad: boolean = false): void {
    if (initialLoad) this.loading = true;
    // Always fetch ALL unpaid pending invoices (never hide pre-generated upcoming Auto-Pilot bills like Jan/next-month behind counter cutoff)
    this.feesService.getStudentDiscountContext(this.data.studentId).subscribe({
      next: ctx => {
        this.context = ctx;
        if (initialLoad) {
          this.actionMode = this.data.initialMode
            || ((this.data.initialFeeHeadId || this.data.initialHeadName) ? 'RemoveHeads' : 'CustomDiscount');

          const initId = this.data.initialFeeHeadId;
          const initName = this.data.initialHeadName?.trim().toLowerCase();
          const initialOpt = initId
            ? ctx.availableFeeHeads.find(h => h.feeHeadId === initId)
            : (initName ? ctx.availableFeeHeads.find(h => h.headName.trim().toLowerCase() === initName) : null);

          this.populateMultiHeadFromContext(initialOpt);

          // Prefer explicitly requested head from Breakdown, then active rule head, then Tuition Fee head
          const ruleHeadId = ctx.activeConcessions?.[0]?.feeHeadId;
          const matchedRuleOpt = ruleHeadId
            ? ctx.availableFeeHeads.find(h => h.feeHeadId === ruleHeadId && h.currentAmount > 0) || ctx.availableFeeHeads.find(h => h.feeHeadId === ruleHeadId)
            : null;
          const tuitionOpt = initialOpt
            || matchedRuleOpt
            || ctx.availableFeeHeads.find(h => /tuition/i.test(h.headName) && h.currentAmount > 0)
            || ctx.availableFeeHeads.find(h => h.currentAmount > 0);
          if (tuitionOpt && this.actionMode !== 'RemoveHeads') {
            this.discountForm.patchValue({
              headKey: this.getHeadOptionKey(tuitionOpt),
              title: `${tuitionOpt.headName} Concession`
            }, { emitEvent: false });
          }

          if (ctx.pendingInvoices.length === 0) {
            this.discountForm.patchValue({ applicationScope: 'FutureOnly' }, { emitEvent: false });
          } else {
            this.discountForm.patchValue({
              rangeFromId: ctx.pendingInvoices[0].invoiceId,
              rangeToId: ctx.pendingInvoices[ctx.pendingInvoices.length - 1].invoiceId
            }, { emitEvent: false });
          }

          if (this.actionMode === 'RemoveHeads') {
            this.applyMultiHeadDefaults(initialOpt);
          }
        }

        if (this.actionMode === 'CustomDiscount') {
          this.applyPrePopulationForSelectedHead();
        } else {
          this.selectAllInvoices(true);
        }

        this.loading = false;
        this.saving = false;
        this.cdr.detectChanges();
      },
      error: err => {
        this.loading = false;
        this.saving = false;
        this.cdr.detectChanges();
        this.confirmDialog.alert(
          'Unable to Load Discount Details',
          err?.error?.message || 'Could not load student invoices and fee heads.',
          'danger'
        );
        if (initialLoad) this.dialogRef.close();
      }
    });
  }

  setValidityMode(mode: 'ongoing' | 'sessionEnd' | 'custom'): void {
    this.discountForm.patchValue({
      validityMode: mode,
      applicableToDate: mode === 'custom'
        ? (this.toPickerDate(this.discountForm.value.applicableToDate) || this.toPickerDate(this.context?.currentSessionEnd))
        : null
    });
  }

  toggleExistingRuleStatus(ac: StudentFeeConcession): void {
    const newStatus = ac.status === 'Active' ? 'Suspended' : 'Active';
    const verb = newStatus === 'Suspended' ? 'Pause (Restrict Future Bills)' : 'Resume (Allow Future Bills)';
    this.confirmDialog.confirm(
      verb,
      newStatus === 'Suspended'
        ? `Pausing "${ac.title}" stops this discount on upcoming invoices (next bills will charge full fee). Existing bills remain untouched. Continue?`
        : `Resuming "${ac.title}" re-enables automatic discount on upcoming invoices. Continue?`,
      newStatus === 'Suspended' ? 'Yes, Pause Future' : 'Yes, Resume',
      'Cancel',
      newStatus === 'Suspended' ? 'warning' : 'success'
    ).subscribe(ok => {
      if (!ok) return;
      this.saving = true;
      this.feesService.updateConcessionStatus(ac.id, { status: newStatus }).subscribe({
        next: () => {
          this.hasRuleChanged = true;
          this.reloadContext(false);
        },
        error: err => {
          this.saving = false;
          this.cdr.detectChanges();
          this.confirmDialog.alert('Update Failed', err?.error?.message || 'Could not update concession status.', 'danger');
        }
      });
    });
  }

  startEditRuleValidity(ac: StudentFeeConcession): void {
    if (this.editingRuleId === ac.id) {
      this.editingRuleId = null;
      return;
    }
    this.editingRuleId = ac.id;
    const sessionEndStr = this.toIstDateString(this.context?.currentSessionEnd);
    const curToStr = this.toIstDateString(ac.applicableTo);
    const mode = !curToStr ? 'ongoing' : (sessionEndStr && curToStr === sessionEndStr ? 'sessionEnd' : 'custom');
    this.ruleEditForm.reset({
      validityMode: mode,
      applicableToDate: this.toPickerDate(curToStr || sessionEndStr || this.toIstDateString(new Date()))
    });
  }

  saveExistingRuleValidity(ac: StudentFeeConcession): void {
    const vMode = this.ruleEditForm.value.validityMode as 'ongoing' | 'sessionEnd' | 'custom';
    const clearTo = vMode === 'ongoing';
    const endDateStr = vMode === 'sessionEnd'
      ? this.toIstDateString(this.context?.currentSessionEnd)
      : (vMode === 'custom' ? (this.toIstDateString(this.ruleEditForm.value.applicableToDate) || null) : null);

    if (!clearTo && !endDateStr) return;

    this.saving = true;
    this.feesService.updateConcession(ac.id, {
      clearApplicableTo: clearTo,
      applicableTo: endDateStr
    }).subscribe({
      next: () => {
        this.editingRuleId = null;
        this.hasRuleChanged = true;
        this.reloadContext(false);
      },
      error: err => {
        this.saving = false;
        this.cdr.detectChanges();
        this.confirmDialog.alert('Failed to Update Limit', err?.error?.message || 'Could not update rule restriction.', 'danger');
      }
    });
  }

  deleteExistingRule(ac: StudentFeeConcession): void {
    this.confirmDialog.confirm(
      'Remove Concession Rule',
      `Remove "${ac.title}" from ${this.context?.studentName}? Existing bills stay as-is, and upcoming bills will charge full fee.`,
      'Yes, Remove Rule',
      'Cancel',
      'danger'
    ).subscribe(ok => {
      if (!ok) return;
      this.saving = true;
      this.feesService.deleteConcession(ac.id).subscribe({
        next: () => {
          this.hasRuleChanged = true;
          this.reloadContext(false);
        },
        error: err => {
          this.saving = false;
          this.cdr.detectChanges();
          this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Could not delete concession rule.', 'danger');
        }
      });
    });
  }

  getHeadOptionKey(h: StudentDiscountHeadOption): string {
    return h.feeHeadId ? `ID:${h.feeHeadId}` : `NAME:${h.headName}`;
  }

  get selectedHeadOption(): StudentDiscountHeadOption | null {
    const key = this.discountForm?.value?.headKey as string;
    if (!key || key === 'ALL_RECURRING' || !this.context) return null;
    return this.context.availableFeeHeads.find(h => this.getHeadOptionKey(h) === key) || null;
  }

  get currentHeadBaseAmount(): number {
    return this.selectedHeadOption?.currentAmount || 0;
  }

  get computedDiscountMode(): 'FixedAmount' | 'Percentage' {
    return this.entryMode === 'PercentDiscount' ? 'Percentage' : 'FixedAmount';
  }

  get computedDiscountValue(): number {
    const fv = this.discountForm.value;
    if (this.entryMode === 'TargetPayable') {
      const target = Number(fv.targetPayableAmount);
      if (isNaN(target) || fv.targetPayableAmount === null || fv.targetPayableAmount === '') return 0;
      return Math.max(0, Math.round((this.currentHeadBaseAmount - target) * 100) / 100);
    }
    if (this.entryMode === 'FixedDiscount') {
      const fixed = Number(fv.fixedDiscountAmount);
      return isNaN(fixed) || fixed < 0 ? 0 : Math.round(fixed * 100) / 100;
    }
    const pct = Number(fv.percentDiscountValue);
    return isNaN(pct) || pct < 0 ? 0 : Math.min(100, Math.round(pct * 100) / 100);
  }

  MathMax(a: number, b: number): number { return Math.max(a, b); }
  MathRound(v: number): number { return Math.round(v * 100) / 100; }

  switchEntryMode(mode: 'TargetPayable' | 'FixedDiscount' | 'PercentDiscount'): void {
    const base = this.currentHeadBaseAmount;
    const prevMode = this.entryMode;
    if (prevMode === mode) return;

    // Sync active numeric discount value cleanly into the newly selected mode
    const curVal = this.computedDiscountValue;
    const prevFlat = prevMode === 'PercentDiscount'
      ? (base > 0 ? Math.round((base * (curVal / 100)) * 100) / 100 : 0)
      : curVal;

    this.entryMode = (mode === 'TargetPayable' && base <= 0) ? 'FixedDiscount' : mode;

    if (prevFlat > 0) {
      if (this.entryMode === 'FixedDiscount') {
        this.discountForm.patchValue({ fixedDiscountAmount: prevFlat }, { emitEvent: false });
      } else if (this.entryMode === 'TargetPayable' && base > 0) {
        this.discountForm.patchValue({ targetPayableAmount: Math.max(0, Math.round((base - prevFlat) * 100) / 100) }, { emitEvent: false });
      } else if (this.entryMode === 'PercentDiscount' && base > 0) {
        this.discountForm.patchValue({ percentDiscountValue: Math.min(100, Math.round((prevFlat / base) * 10000) / 100) }, { emitEvent: false });
      }
    }
  }

  get isScopeHindi(): boolean {
    return this.discountForm?.get('scopeLang')?.value === 'HI';
  }

  setScopeLang(lang: 'EN' | 'HI'): void {
    this.discountForm.patchValue({ scopeLang: lang });
  }

  setScope(scope: 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly'): void {
    this.discountForm.patchValue({ applicationScope: scope });
  }

  switchActionMode(mode: 'RemoveHeads' | 'CustomDiscount'): void {
    this.actionMode = mode;
    if (mode === 'RemoveHeads') {
      if (this.selectedHeadKeys.size === 0) {
        this.populateMultiHeadFromContext(null);
      }
      this.applyMultiHeadDefaults(null);
      this.selectAllInvoices(true);
    } else {
      this.discountForm.patchValue({ pendingBillMode: 'ConcessionItem' }, { emitEvent: false });
      this.applyPrePopulationForSelectedHead();
    }
  }

  private populateMultiHeadFromContext(initialOpt?: StudentDiscountHeadOption | null): void {
    this.selectedHeadKeys.clear();
    if (!this.context) return;

    if (initialOpt) {
      this.selectedHeadKeys.add(this.getHeadOptionKey(initialOpt));
      return;
    }

    const activeRules = (this.context.activeConcessions || []).filter(ac => ac.status === 'Active' && ac.feeHeadId);
    const preferredRules = activeRules.filter(ac => ac.discountMode === 'Percentage' && ac.discountValue >= 100);
    const rulesToApply = preferredRules.length > 0 ? preferredRules : activeRules;

    for (const rule of rulesToApply) {
      const opt = this.context.availableFeeHeads.find(h => h.feeHeadId === rule.feeHeadId);
      if (opt) {
        this.selectedHeadKeys.add(this.getHeadOptionKey(opt));
      }
    }
  }

  private applyMultiHeadDefaults(initialOpt?: StudentDiscountHeadOption | null): void {
    if (!this.context) return;
    const activeRules = (this.context.activeConcessions || []).filter(ac => ac.status === 'Active');
    const primaryRule = this.selectedMultiHeads.length > 0
      ? activeRules.find(ac => this.selectedMultiHeads.some(h => h.feeHeadId && h.feeHeadId === ac.feeHeadId))
      : activeRules[0];

    let title = 'Fee Heads Waiver';
    if (initialOpt) {
      title = `${initialOpt.headName} Waiver`;
    } else if (this.selectedMultiHeads.length === 1) {
      title = primaryRule?.title || `${this.selectedMultiHeads[0].headName} Waiver`;
    } else if (this.selectedMultiHeads.length > 1) {
      title = 'Multi-Head Fee Waiver';
    }

    const sessionEndStr = this.toIstDateString(this.context.currentSessionEnd);
    const ruleToStr = this.toIstDateString(primaryRule?.applicableTo);
    const vMode: 'ongoing' | 'sessionEnd' | 'custom' = !primaryRule
      ? (sessionEndStr ? 'sessionEnd' : 'ongoing')
      : (!ruleToStr ? 'ongoing' : (sessionEndStr && ruleToStr === sessionEndStr ? 'sessionEnd' : 'custom'));

    const scope: 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly' =
      this.context.pendingInvoices.length === 0
        ? 'FutureOnly'
        : (primaryRule ? 'PendingAndFuture' : 'SelectedPendingInvoices');

    this.discountForm.patchValue({
      pendingBillMode: 'RemoveHead',
      concessionType: primaryRule?.concessionType || 'EWS_RTE',
      applicationScope: scope,
      validityMode: vMode,
      applicableToDate: vMode === 'custom' ? this.toPickerDate(ruleToStr) : null,
      title
    }, { emitEvent: false });
  }

  isActiveRuleHead(h: StudentDiscountHeadOption): boolean {
    if (h.hasActiveRule) return true;
    if (!h.feeHeadId || !this.context?.activeConcessions) return false;
    return this.context.activeConcessions.some(ac => ac.status === 'Active' && ac.feeHeadId === h.feeHeadId);
  }

  isMultiHeadSelected(key: string): boolean {
    return this.selectedHeadKeys.has(key);
  }

  toggleMultiHead(h: StudentDiscountHeadOption): void {
    const key = this.getHeadOptionKey(h);
    if (this.selectedHeadKeys.has(key)) this.selectedHeadKeys.delete(key);
    else this.selectedHeadKeys.add(key);

    if (this.selectedMultiHeads.length === 1) {
      this.discountForm.patchValue({ title: `${this.selectedMultiHeads[0].headName} Waiver` }, { emitEvent: false });
    } else if (this.selectedMultiHeads.length > 1) {
      this.discountForm.patchValue({ title: 'Multi-Head Fee Waiver' }, { emitEvent: false });
    }
    this.onMonthRangeChange();
  }

  selectAllMultiHeads(select: boolean): void {
    this.selectedHeadKeys.clear();
    if (select && this.context) {
      for (const h of this.context.availableFeeHeads) {
        if (h.currentAmount > 0) this.selectedHeadKeys.add(this.getHeadOptionKey(h));
      }
    }
    this.onMonthRangeChange();
  }

  get selectedMultiHeads(): StudentDiscountHeadOption[] {
    if (!this.context) return [];
    return this.context.availableFeeHeads.filter(h => this.selectedHeadKeys.has(this.getHeadOptionKey(h)));
  }

  get activeBilledFeeHeads(): StudentDiscountHeadOption[] {
    if (!this.context) return [];
    return this.context.availableFeeHeads.filter(h => h.currentAmount > 0 || this.isActiveRuleHead(h));
  }

  get unusedMasterFeeHeads(): StudentDiscountHeadOption[] {
    if (!this.context) return [];
    return this.context.availableFeeHeads.filter(h => h.currentAmount <= 0 && !this.isActiveRuleHead(h));
  }

  get filteredUnusedMasterFeeHeads(): StudentDiscountHeadOption[] {
    const q = (this.discountForm?.value?.headSearchTerm || '').toString().trim().toLowerCase();
    const list = this.unusedMasterFeeHeads;
    if (!q) return list;
    return list.filter(h =>
      (h.headName || '').toLowerCase().includes(q) ||
      (h.code || '').toLowerCase().includes(q)
    );
  }

  get selectedHeadsMonthlyTotal(): number {
    return this.selectedMultiHeads.reduce((sum, h) => sum + ((h.currentAmount > 0 ? h.currentAmount : h.matrixAmount) || 0), 0);
  }

  toggleOtherMasterHeads(): void {
    this.showOtherMasterHeads = !this.showOtherMasterHeads;
    if (!this.showOtherMasterHeads) {
      this.discountForm.patchValue({ headSearchTerm: '' }, { emitEvent: false });
    }
  }

  isUpcomingFutureInvoice(inv: StudentDiscountInvoiceOption): boolean {
    if (!inv?.dueDate) return false;
    const d = new Date(inv.dueDate);
    if (isNaN(d.getTime())) return false;
    const dueMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d).slice(0, 7);
    const curMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7);
    return dueMonth > curMonth;
  }

  getInvoiceMonthLabel(inv: StudentDiscountInvoiceOption): string {
    const dt = new Date(inv.dueDate);
    const mLabel = !isNaN(dt.getTime())
      ? new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(dt)
      : '';
    return mLabel ? `${mLabel} (${inv.invoiceNumber})` : (inv.title || inv.invoiceNumber);
  }

  onMonthRangeChange(): void {
    if (!this.context || this.context.pendingInvoices.length === 0) return;
    const fromId = this.discountForm.value.rangeFromId;
    const toId = this.discountForm.value.rangeToId;
    const list = this.context.pendingInvoices;
    const i1 = Math.max(0, list.findIndex(x => x.invoiceId === fromId));
    const i2 = list.findIndex(x => x.invoiceId === toId);
    const endIdx = i2 >= 0 ? i2 : list.length - 1;
    const lo = Math.min(i1, endIdx);
    const hi = Math.max(i1, endIdx);

    this.selectedInvoiceIds.clear();
    for (let idx = lo; idx <= hi; idx++) {
      const inv = list[idx];
      if (this.getInvoicePreview(inv).eligible) {
        this.selectedInvoiceIds.add(inv.invoiceId);
      }
    }
  }

  selectLatestMonthOnly(): void {
    if (!this.context || this.context.pendingInvoices.length === 0) return;
    const lastInv = this.context.pendingInvoices[this.context.pendingInvoices.length - 1];
    this.discountForm.patchValue({
      rangeFromId: lastInv.invoiceId,
      rangeToId: lastInv.invoiceId
    }, { emitEvent: false });
    this.onMonthRangeChange();
  }

  setPendingBillMode(mode: 'ConcessionItem' | 'RemoveHead'): void {
    if (mode === 'RemoveHead' && this.actionMode !== 'RemoveHeads' && !this.isFullWaiverMode) return;
    this.discountForm.patchValue({ pendingBillMode: mode });
  }

  get isFullWaiverMode(): boolean {
    if (this.actionMode === 'RemoveHeads') return this.selectedHeadKeys.size > 0;
    const sel = this.selectedHeadOption;
    if (!sel) return false;
    const val = this.computedDiscountValue;
    if (this.computedDiscountMode === 'Percentage') return val >= 100;
    return this.currentHeadBaseAmount > 0 && val >= this.currentHeadBaseAmount;
  }

  isTargetItem(it: { feeHeadId?: string | null; headName: string; amount: number; description?: string | null }): boolean {
    if (it.amount <= 0 || it.description === 'InventoryKit' || it.description === 'LateFeeFine') return false;
    if (this.actionMode === 'RemoveHeads') {
      const heads = this.selectedMultiHeads;
      if (heads.length === 0) return false;
      return heads.some(h =>
        (h.feeHeadId && it.feeHeadId) ? h.feeHeadId === it.feeHeadId : it.headName.trim().toLowerCase() === h.headName.trim().toLowerCase()
      );
    }
    const sel = this.selectedHeadOption;
    if (!sel) return true;
    if (sel.feeHeadId && it.feeHeadId) return sel.feeHeadId === it.feeHeadId;
    return it.headName.trim().toLowerCase() === sel.headName.trim().toLowerCase();
  }

  getInvoicePreview(inv: StudentDiscountInvoiceOption): { eligible: boolean; discountAmount: number; newDue: number; skipReason: string; willRemoveHead?: boolean } {
    if (this.actionMode === 'RemoveHeads') {
      const heads = this.selectedMultiHeads;
      if (heads.length === 0) {
        return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: 'Select head(s)' };
      }
      let totalRem = 0;
      for (const h of heads) {
        const posForH = inv.items
          .filter(it => it.amount > 0 && it.description !== 'InventoryKit' && it.description !== 'LateFeeFine' && ((h.feeHeadId && it.feeHeadId) ? h.feeHeadId === it.feeHeadId : it.headName.trim().toLowerCase() === h.headName.trim().toLowerCase()))
          .reduce((s, it) => s + it.amount, 0);
        if (posForH <= 0) continue;
        const negForH = inv.items
          .filter(it => it.amount < 0 && (h.feeHeadId ? it.feeHeadId === h.feeHeadId : it.headName.toLowerCase().includes(h.headName.toLowerCase())))
          .reduce((s, it) => s + Math.abs(it.amount), 0);
        totalRem += Math.max(0, posForH - negForH);
      }
      if (totalRem <= 0) {
        return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: 'Selected head not in bill' };
      }
      const finalDisc = Math.round(Math.min(totalRem, inv.dueAmount) * 100) / 100;
      return {
        eligible: true,
        discountAmount: finalDisc,
        newDue: Math.max(0, Math.round((inv.dueAmount - finalDisc) * 100) / 100),
        skipReason: '',
        willRemoveHead: this.discountForm?.value?.pendingBillMode === 'RemoveHead'
      };
    }

    const sel = this.selectedHeadOption;
    const posTargets = inv.items.filter(it => this.isTargetItem(it));
    if (posTargets.length === 0) {
      return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: 'Head not in bill' };
    }

    const alreadyDiscOnTarget = inv.items
      .filter(it => it.amount < 0 && (!sel || (sel.feeHeadId ? it.feeHeadId === sel.feeHeadId : it.headName.toLowerCase().includes(sel.headName.toLowerCase()))))
      .reduce((s, it) => s + Math.abs(it.amount), 0);

    const targetGross = posTargets.reduce((s, it) => s + it.amount, 0);
    const targetRemaining = Math.max(0, targetGross - alreadyDiscOnTarget);
    if (targetRemaining <= 0) {
      return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: 'Already waived' };
    }

    const val = this.computedDiscountValue;
    if (val <= 0) {
      if (alreadyDiscOnTarget > 0) {
        return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: `Already applied (-₹${alreadyDiscOnTarget})` };
      }
      return { eligible: true, discountAmount: 0, newDue: inv.dueAmount, skipReason: '' };
    }

    const months = Math.max(1, inv.monthsCovered || 1);
    const desiredTotal = this.computedDiscountMode === 'Percentage'
      ? Math.round(targetGross * (val / 100) * 100) / 100
      : Math.min(targetGross, Math.round(val * months * 100) / 100);

    const additionalNeeded = Math.max(0, Math.round((desiredTotal - alreadyDiscOnTarget) * 100) / 100);
    if (alreadyDiscOnTarget > 0 && additionalNeeded <= 0) {
      return { eligible: false, discountAmount: 0, newDue: inv.dueAmount, skipReason: `Already applied (-₹${alreadyDiscOnTarget})` };
    }

    const finalDisc = Math.round(Math.min(additionalNeeded, targetRemaining, inv.dueAmount) * 100) / 100;
    const willRemoveHead = this.discountForm?.value?.pendingBillMode === 'RemoveHead'
      && this.isFullWaiverMode
      && desiredTotal >= targetGross
      && finalDisc >= targetRemaining;
    return {
      eligible: true,
      discountAmount: finalDisc,
      newDue: Math.max(0, Math.round((inv.dueAmount - finalDisc) * 100) / 100),
      skipReason: '',
      willRemoveHead
    };
  }

  isInvoiceSelected(invoiceId: string): boolean {
    return this.selectedInvoiceIds.has(invoiceId);
  }

  toggleInvoice(invoiceId: string, checked: boolean): void {
    if (checked) this.selectedInvoiceIds.add(invoiceId);
    else this.selectedInvoiceIds.delete(invoiceId);
  }

  get eligiblePendingInvoices(): StudentDiscountInvoiceOption[] {
    if (!this.context) return [];
    return this.context.pendingInvoices.filter(inv => this.getInvoicePreview(inv).eligible);
  }

  get isAllEligibleSelected(): boolean {
    const eligible = this.eligiblePendingInvoices;
    return eligible.length > 0 && eligible.every(inv => this.selectedInvoiceIds.has(inv.invoiceId));
  }

  get isSomeEligibleSelected(): boolean {
    const eligible = this.eligiblePendingInvoices;
    const count = eligible.filter(inv => this.selectedInvoiceIds.has(inv.invoiceId)).length;
    return count > 0 && count < eligible.length;
  }

  selectAllInvoices(select: boolean): void {
    this.selectedInvoiceIds.clear();
    if (select && this.context && this.context.pendingInvoices.length > 0) {
      this.discountForm.patchValue({
        rangeFromId: this.context.pendingInvoices[0].invoiceId,
        rangeToId: this.context.pendingInvoices[this.context.pendingInvoices.length - 1].invoiceId
      }, { emitEvent: false });
      for (const inv of this.context.pendingInvoices) {
        if (this.getInvoicePreview(inv).eligible) {
          this.selectedInvoiceIds.add(inv.invoiceId);
        }
      }
    }
  }

  get selectedEligibleInvoices(): StudentDiscountInvoiceOption[] {
    if (!this.context) return [];
    return this.context.pendingInvoices.filter(inv =>
      this.selectedInvoiceIds.has(inv.invoiceId) && this.getInvoicePreview(inv).eligible
    );
  }

  get totalPreviewBefore(): number {
    return this.selectedEligibleInvoices.reduce((s, inv) => s + inv.dueAmount, 0);
  }

  get totalPreviewDiscount(): number {
    return this.selectedEligibleInvoices.reduce((s, inv) => s + this.getInvoicePreview(inv).discountAmount, 0);
  }

  get totalPreviewAfter(): number {
    return Math.max(0, Math.round((this.totalPreviewBefore - this.totalPreviewDiscount) * 100) / 100);
  }

  get canSubmit(): boolean {
    if (!this.context || this.discountForm.invalid) return false;
    if (this.actionMode === 'RemoveHeads') {
      if (this.selectedHeadKeys.size === 0) return false;
    } else if (this.computedDiscountValue <= 0) {
      return false;
    }
    const scope = this.discountForm.value.applicationScope;
    if (scope === 'SelectedPendingInvoices' && this.selectedEligibleInvoices.length === 0) return false;
    if (scope !== 'SelectedPendingInvoices' && this.discountForm.value.validityMode === 'custom' && !this.discountForm.value.applicableToDate) return false;
    return true;
  }

  get submitButtonLabel(): string {
    if (this.saving) return this.actionMode === 'RemoveHeads' ? 'Processing Waiver...' : 'Applying Discount...';
    const scope = this.discountForm.value.applicationScope;
    if (this.actionMode === 'RemoveHeads') {
      const actionVerb = this.discountForm.value.pendingBillMode === 'RemoveHead' ? 'Remove Heads' : 'Waive (-₹)';
      if (scope === 'FutureOnly') return `Save Waiver Rule (${this.selectedHeadKeys.size} Head(s))`;
      if (scope === 'SelectedPendingInvoices') {
        return `${actionVerb} on ${this.selectedEligibleInvoices.length} Month(s) (-₹${this.totalPreviewDiscount.toLocaleString('en-IN')})`;
      }
      return `${actionVerb} (${this.selectedEligibleInvoices.length} Mos) & Save Future`;
    }
    if (this.matchedExistingRule && scope !== 'SelectedPendingInvoices') {
      return this.selectedEligibleInvoices.length > 0
        ? `Update Rule & Apply (-₹${this.totalPreviewDiscount.toLocaleString('en-IN')})`
        : 'Update Existing Rule';
    }
    if (scope === 'FutureOnly') return 'Save Future Concession Rule';
    if (scope === 'SelectedPendingInvoices') return `Apply -₹${this.totalPreviewDiscount.toLocaleString('en-IN')} to Selected Bills`;
    return this.selectedEligibleInvoices.length > 0
      ? `Apply Now & Save Future Rule`
      : `Save Future Rule`;
  }

  submit(): void {
    if (!this.canSubmit || !this.context) return;

    const fv = this.discountForm.value;
    const isMultiRemove = this.actionMode === 'RemoveHeads';
    const sel = this.selectedHeadOption;
    const multiHeads = this.selectedMultiHeads;
    const scope = fv.applicationScope as 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly';
    const selectedIds = scope === 'FutureOnly' ? [] : this.selectedEligibleInvoices.map(x => x.invoiceId);

    let resolvedApplicableFrom: string | null = null;
    let resolvedApplicableTo: string | null = null;
    if (scope !== 'SelectedPendingInvoices') {
      const vMode = fv.validityMode as 'ongoing' | 'sessionEnd' | 'custom';
      if (vMode === 'sessionEnd' && this.context.currentSessionEnd) {
        resolvedApplicableTo = this.toIstDateString(this.context.currentSessionEnd);
      } else if (vMode === 'custom') {
        resolvedApplicableFrom = this.toIstDateString(fv.applicableFromDate) || null;
        resolvedApplicableTo = this.toIstDateString(fv.applicableToDate) || null;
      }
    }

    const payload: ApplyStudentDiscountRequest = {
      studentId: this.context.studentId,
      feeHeadId: isMultiRemove ? (multiHeads[0]?.feeHeadId || null) : (sel?.feeHeadId || null),
      targetHeadName: isMultiRemove ? (multiHeads[0]?.headName || null) : (sel?.headName || null),
      concessionType: fv.concessionType || (isMultiRemove ? 'EWS_RTE' : 'SpecialManagement'),
      title: (fv.title || (isMultiRemove ? 'Fee Heads Waiver' : 'Student Fee Concession')).trim(),
      discountMode: isMultiRemove ? 'Percentage' : this.computedDiscountMode,
      discountValue: isMultiRemove ? 100 : this.computedDiscountValue,
      applicationScope: scope,
      invoiceIds: selectedIds,
      applicableFrom: resolvedApplicableFrom,
      applicableTo: resolvedApplicableTo,
      approvedBy: fv.approvedBy?.trim() || null,
      remarks: fv.remarks?.trim() || null,
      replaceExistingConcessionId: (!isMultiRemove && scope !== 'SelectedPendingInvoices' && this.matchedExistingRule) ? this.matchedExistingRule.id : null,
      pendingBillMode: (fv.pendingBillMode === 'RemoveHead' && (isMultiRemove || this.isFullWaiverMode)) ? 'RemoveHead' : 'ConcessionItem',
      targetHeads: isMultiRemove
        ? multiHeads.map(h => ({ feeHeadId: h.feeHeadId || null, targetHeadName: h.headName }))
        : null
    };

    this.saving = true;
    this.feesService.applyStudentDiscount(payload).subscribe({
      next: res => {
        this.saving = false;
        this.confirmDialog.alert(
          'Discount Applied Successfully',
          res.message + (res.messageHi ? `\n\n${res.messageHi}` : ''),
          'info'
        );
        this.dialogRef.close({ updated: true, result: res });
      },
      error: err => {
        this.saving = false;
        this.cdr.detectChanges();
        this.confirmDialog.alert(
          'Failed to Apply Discount',
          err?.error?.message || 'Could not apply discount to student invoices.',
          'danger'
        );
      }
    });
  }

  close(): void {
    this.dialogRef.close(this.hasRuleChanged ? { updated: true } : undefined);
  }
}
