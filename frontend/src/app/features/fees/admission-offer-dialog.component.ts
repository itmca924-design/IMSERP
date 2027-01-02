import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  AdmissionOfferApproach,
  AdmissionOfferCampaign,
  AdmissionOfferDurationScope,
  CreateAdmissionOfferCampaignDto,
  FeeHead,
  FeesService
} from '../../core/services/fees.service';
import { SchoolClassDto } from '../../core/services/school.service';
import { BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface AdmissionOfferDialogData {
  campaign?: AdmissionOfferCampaign | null;
  feeHeads: FeeHead[];
  schoolClasses: SchoolClassDto[];
  batches: BatchDto[];
  branchId?: string | null;
}

@Component({
  selector: 'app-admission-offer-dialog',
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
    MatTooltipModule
  ],
  template: `
    <div class="offer-dialog-shell">
      <!-- Strict Light Blue Gradient Header per AGENTS.md rule -->
      <div class="dialog-header">
        <div class="header-icon-box">
          <mat-icon>{{ isEdit ? 'edit_calendar' : 'celebration' }}</mat-icon>
        </div>
        <div class="header-titles">
          <h2 class="main-title">{{ isEdit ? 'Edit Admission Offer Scheme' : 'Create Admission Offer / Early Bird Scheme' }}</h2>
          <p class="subtitle">
            Configure Date-Range Free Admission, Phase-Wise Countdown Slabs, or First N Months Fee Free &bull;
            <strong>Class Master Matrix Stays Untouched</strong>
          </p>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()" [disabled]="saving" aria-label="Close dialog">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <form [formGroup]="offerForm" (ngSubmit)="submit()" class="dialog-form">
        <div class="dialog-body">
          <!-- Step 1: Approach Picker -->
          <div class="section-label">1. CHOOSE OFFER APPROACH (HOW DISCOUNT WORKS ON ADMISSION)</div>
          <div class="approach-cards-grid">
            <button type="button" class="approach-card"
              [class.selected]="approachType === 'DateRangeWaiver'"
              (click)="setApproach('DateRangeWaiver')">
              <div class="ac-top">
                <mat-icon>event_available</mat-icon>
                <span class="ac-badge">Approach 1</span>
              </div>
              <strong>Date-Range Free / Waiver</strong>
              <span>e.g. "01 Jan – 31 Jan Admission Fee 100% Free or ₹ Off on selected Head(s)."</span>
            </button>

            <button type="button" class="approach-card"
              [class.selected]="approachType === 'PhaseWiseSlabs'"
              (click)="setApproach('PhaseWiseSlabs')">
              <div class="ac-top">
                <mat-icon>stacked_line_chart</mat-icon>
                <span class="ac-badge">Approach 2</span>
              </div>
              <strong>Phase-Wise Slabs (Countdown)</strong>
              <span>e.g. "Phase 1 (Jan): 100% Off ➔ Phase 2 (Feb): 50% Off ➔ Phase 3 (Mar): 25% Off."</span>
            </button>

            <button type="button" class="approach-card"
              [class.selected]="approachType === 'FirstNMonthsFree'"
              (click)="setApproach('FirstNMonthsFree')">
              <div class="ac-top">
                <mat-icon>free_cancellation</mat-icon>
                <span class="ac-badge">Approach 3</span>
              </div>
              <strong>First N Months Fee Free</strong>
              <span>e.g. "First 1–3 Months Tuition Fee Free from Admission Month, then auto ₹Master."</span>
            </button>
          </div>

          <!-- Step 2: Campaign Identity & Validity -->
          <div class="section-label" style="margin-top: 16px;">2. SCHEME DETAILS, VALIDITY WINDOW &amp; TARGETING</div>
          <div class="form-grid">
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="span-2">
              <mat-label>Offer / Scheme Name</mat-label>
              <input matInput formControlName="title" placeholder="e.g. New Year Early Bird Offer 2027" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Promo / Tag Code (Optional)</mat-label>
              <input matInput formControlName="promoCode" placeholder="e.g. EARLYBIRD27" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Offer Start Date</mat-label>
              <input matInput type="date" formControlName="offerStartDate" (change)="syncOuterDatesToFirstLastSlab()" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Offer End Date</mat-label>
              <input matInput type="date" formControlName="offerEndDate" (change)="syncOuterDatesToFirstLastSlab()" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Max Seats / Cap (Optional)</mat-label>
              <input matInput type="number" min="1" formControlName="maxSeatsLimit" placeholder="Blank = Unlimited" />
            </mat-form-field>

            @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Division Scope</mat-label>
                <mat-select formControlName="scopeMode" (selectionChange)="onScopeChange()">
                  <mat-option value="all">Hybrid (School + Coaching)</mat-option>
                  <mat-option value="school">School Division Only</mat-option>
                  <mat-option value="coaching">Coaching Division Only</mat-option>
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Target Classes (Blank = All)</mat-label>
              <mat-select formControlName="targetClassIds" multiple (selectionChange)="onClassSelectionChange()">
                @for (cls of data.schoolClasses; track cls.id) {
                  <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            @if (authService.hasCoachingModule() && offerForm.value.scopeMode !== 'school') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Target Coaching Batches (Class-Filtered)</mat-label>
                <mat-select formControlName="targetBatchIds" multiple>
                  @for (b of filteredBatches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="span-full">
              <mat-label>Description / Terms shown at Admission Desk (Optional)</mat-label>
              <input matInput formControlName="description" placeholder="e.g. Zero Admission Fee for early admissions before 31st Jan" />
            </mat-form-field>
          </div>

          <div class="checkbox-row">
            <mat-checkbox color="primary" formControlName="stackableWithSibling">
              Allow combining (stacking) this offer with Sibling Discount if sibling is linked
            </mat-checkbox>
          </div>

          <!-- Step 3: Dynamic Slabs / Fee Head Rules -->
          <div class="slabs-header-row">
            <div class="section-label" style="margin: 0;">
              @if (approachType === 'PhaseWiseSlabs') {
                3. PHASE-WISE DATE SLABS &amp; FEE HEAD RULES ({{ slabsArray.length }})
              } @else if (approachType === 'FirstNMonthsFree') {
                3. FIRST N MONTHS FREE HEAD RULES ({{ slabsArray.length }})
              } @else {
                3. TARGETED FEE HEAD RULES ({{ slabsArray.length }})
              }
            </div>
            <div class="slabs-header-btns">
              @if (approachType === 'PhaseWiseSlabs') {
                <button type="button" class="mini-pill-btn" (click)="presetThreePhases()" matTooltip="Create 3 ready countdown phases (100% -> 50% -> 25%)">
                  <mat-icon>auto_fix_high</mat-icon> Auto 3 Phases
                </button>
              }
              <button type="button" class="mini-pill-btn primary" (click)="addSlabRow()">
                <mat-icon>add</mat-icon> Add {{ approachType === 'PhaseWiseSlabs' ? 'Phase Slab' : 'Head Rule' }}
              </button>
            </div>
          </div>

          <div formArrayName="slabs" class="slabs-list">
            @for (slabGrp of slabsArray.controls; track slabGrp; let idx = $index) {
              <div [formGroupName]="idx" class="slab-card">
                <div class="slab-card-top">
                  <span class="slab-index">#{{ idx + 1 }}</span>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="slab-name-field">
                    <mat-label>{{ approachType === 'PhaseWiseSlabs' ? 'Phase / Slab Name' : 'Rule Label' }}</mat-label>
                    <input matInput formControlName="slabName" placeholder="e.g. Phase 1 Early Bird" />
                  </mat-form-field>

                  @if (slabsArray.length > 1) {
                    <button type="button" mat-icon-button color="warn" (click)="removeSlabRow(idx)" matTooltip="Remove rule">
                      <mat-icon>delete_outline</mat-icon>
                    </button>
                  }
                </div>

                <div class="slab-fields-grid">
                  @if (approachType === 'PhaseWiseSlabs') {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Slab From Date</mat-label>
                      <input matInput type="date" formControlName="slabFromDate" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Slab To Date</mat-label>
                      <input matInput type="date" formControlName="slabToDate" />
                    </mat-form-field>
                  }

                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Target Fee Head</mat-label>
                    <mat-select formControlName="feeHeadId">
                      <mat-option [value]="null">All Academic Heads</mat-option>
                      @for (fh of selectableFeeHeads; track fh.id) {
                        <mat-option [value]="fh.id">{{ fh.name }} ({{ fh.frequency }})</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Discount Type</mat-label>
                    <mat-select formControlName="discountMode">
                      <mat-option value="Percentage">Percentage (% Off)</mat-option>
                      <mat-option value="FixedAmount">Fixed Amount (₹ Off)</mat-option>
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>{{ slabGrp.value.discountMode === 'FixedAmount' ? 'Amount Off (₹)' : 'Discount (%)' }}</mat-label>
                    <input matInput type="number" min="1" [max]="slabGrp.value.discountMode === 'FixedAmount' ? 999999 : 100" formControlName="discountValue" />
                  </mat-form-field>

                  @if (approachType === 'FirstNMonthsFree') {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" matTooltip="Normal ₹Master fee rate automatically resumes after N months">
                      <mat-label>Free / Discounted Months (N)</mat-label>
                      <input matInput type="number" min="1" max="24" formControlName="freeMonthsCount" />
                    </mat-form-field>
                  } @else {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Applies For</mat-label>
                      <mat-select formControlName="durationScope">
                        <mat-option value="AdmissionMonthOnly">Admission Month Only (One-Time)</mat-option>
                        <mat-option value="FirstNMonths">First N Months</mat-option>
                        <mat-option value="TillSessionEnd">Till Session End (31 Mar)</mat-option>
                        <mat-option value="Ongoing">Ongoing</mat-option>
                      </mat-select>
                    </mat-form-field>

                    @if (slabGrp.value.durationScope === 'FirstNMonths') {
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Months Count (N)</mat-label>
                        <input matInput type="number" min="1" max="24" formControlName="freeMonthsCount" />
                      </mat-form-field>
                    }
                  }
                </div>
                @if (approachType === 'FirstNMonthsFree') {
                  <div class="n-months-note">
                    <mat-icon>info_outline</mat-icon>
                    <span>Discount / free waiver runs for <strong>{{ slabGrp.value.freeMonthsCount || 1 }} month(s)</strong> starting from Admission Month; normal Class Matrix (<strong>₹Master</strong>) auto-applies afterwards.</span>
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <div class="dialog-footer">
          <button type="button" matButton="filled" class="app-button-cancel" (click)="close()" [disabled]="saving">Cancel</button>
          <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving">
            <mat-icon>save</mat-icon>
            <span>{{ saving ? 'Saving...' : (isEdit ? 'Update Offer Scheme' : 'Save Admission Offer Scheme') }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .offer-dialog-shell {
      display: flex;
      flex-direction: column;
      max-height: 92vh;
      width: 100%;
      background: #ffffff;
      overflow: hidden;
    }

    /* Strict Light Blue Gradient Header per AGENTS.md rule */
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 12px 18px;
      display: flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
    }

    .header-icon-box {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }

    .header-titles {
      flex: 1;
      min-width: 0;
      .main-title {
        margin: 0;
        font-size: 1.06rem;
        font-weight: 700;
        color: #1e3a8a;
        line-height: 1.25;
      }
      .subtitle {
        margin: 2px 0 0;
        font-size: 0.76rem;
        color: #3b82f6;
        strong { color: #1e40af; }
      }
    }

    .close-btn {
      color: #64748b;
      &:hover { color: #1e293b; }
    }

    .dialog-form {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }

    .dialog-body {
      padding: 14px 18px;
      overflow-y: auto;
      max-height: calc(92vh - 128px);
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .section-label {
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      color: #475569;
      text-transform: uppercase;
    }

    .approach-cards-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .approach-card {
      text-align: left;
      padding: 9px 12px;
      border-radius: 10px;
      border: 1.5px solid #cbd5e1;
      background: #f8fafc;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: all 0.16s ease;

      .ac-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: #2563eb;
        .ac-badge {
          font-size: 0.68rem;
          font-weight: 800;
          background: #dbeafe;
          color: #1e40af;
          padding: 2px 8px;
          border-radius: 999px;
        }
      }
      strong { font-size: 0.88rem; color: #0f172a; }
      > span { font-size: 0.75rem; color: #64748b; line-height: 1.35; }

      &:hover { border-color: #93c5fd; background: #eff6ff; }
      &.selected {
        border-color: #2563eb;
        background: #eff6ff;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.18);
      }
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      align-items: start;
      .span-2 { grid-column: span 2; }
      .span-full { grid-column: 1 / -1; }
      mat-form-field { width: 100%; min-width: 0; }
    }

    .checkbox-row {
      margin: 2px 0 6px;
    }

    .slabs-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 6px;
    }

    .slabs-header-btns {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .mini-pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { border-color: #2563eb; color: #1d4ed8; }
      &.primary { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; }
    }

    .slabs-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .slab-card {
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .slab-card-top {
      display: flex;
      align-items: center;
      gap: 10px;
      .slab-index {
        font-size: 0.78rem;
        font-weight: 800;
        background: #2563eb;
        color: #ffffff;
        padding: 4px 10px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .slab-name-field { flex: 1; min-width: 0; }
    }

    .slab-fields-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 10px;
      align-items: start;
      mat-form-field { width: 100%; min-width: 0; height: auto; }
    }

    .n-months-note {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.76rem;
      color: #1e40af;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 7px;
      padding: 6px 10px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; flex-shrink: 0; }
    }

    .dialog-footer {
      padding: 12px 20px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-shrink: 0;
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
    }

    @media (max-width: 780px) {
      .approach-cards-grid { grid-template-columns: minmax(0, 1fr); }
      .form-grid {
        grid-template-columns: minmax(0, 1fr);
        .span-2 { grid-column: span 1; }
      }
    }
  `]
})
export class AdmissionOfferDialogComponent implements OnInit {
  offerForm: FormGroup;
  saving = false;
  isEdit = false;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<AdmissionOfferDialogComponent>,
    private feesService: FeesService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    @Inject(MAT_DIALOG_DATA) public data: AdmissionOfferDialogData
  ) {
    const todayStr = this.toYmd(new Date());
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const nextMonthStr = this.toYmd(nextMonth);

    const camp = data.campaign || null;
    this.isEdit = !!camp;

    const defaultScope: 'all' | 'school' | 'coaching' = camp
      ? camp.scopeMode
      : (authService.hasSchoolModule() && !authService.hasCoachingModule() ? 'school' : 'all');

    this.offerForm = this.fb.group({
      approachType: [camp?.approachType || 'DateRangeWaiver', Validators.required],
      title: [camp?.title || '', [Validators.required, Validators.maxLength(180)]],
      promoCode: [camp?.promoCode || ''],
      description: [camp?.description || ''],
      offerStartDate: [camp ? this.toYmd(camp.offerStartDate) : todayStr, Validators.required],
      offerEndDate: [camp ? this.toYmd(camp.offerEndDate) : nextMonthStr, Validators.required],
      maxSeatsLimit: [camp?.maxSeatsLimit || null],
      scopeMode: [defaultScope],
      targetClassIds: [camp?.targetClassIds || []],
      targetBatchIds: [camp?.targetBatchIds || []],
      eligibleAdmissionType: [camp?.eligibleAdmissionType || 'NewAdmissionOnly'],
      stackableWithSibling: [camp?.stackableWithSibling ?? false],
      slabs: this.fb.array([])
    });

    if (camp && camp.slabs && camp.slabs.length > 0) {
      camp.slabs.forEach(s => {
        this.slabsArray.push(this.buildSlabGroup({
          slabName: s.slabName,
          slabFromDate: this.toYmd(s.slabFromDate),
          slabToDate: this.toYmd(s.slabToDate),
          feeHeadId: s.feeHeadId || null,
          discountMode: s.discountMode,
          discountValue: s.discountValue,
          durationScope: s.durationScope,
          freeMonthsCount: s.freeMonthsCount
        }));
      });
    } else {
      const admHead = this.findDefaultHeadForApproach('DateRangeWaiver');
      this.slabsArray.push(this.buildSlabGroup({
        slabName: 'Early Bird Waiver',
        slabFromDate: todayStr,
        slabToDate: nextMonthStr,
        feeHeadId: admHead?.id || null,
        discountMode: 'Percentage',
        discountValue: 100,
        durationScope: 'AdmissionMonthOnly',
        freeMonthsCount: 1
      }));
    }
  }

  ngOnInit(): void {}

  get approachType(): AdmissionOfferApproach {
    return (this.offerForm.value.approachType || 'DateRangeWaiver') as AdmissionOfferApproach;
  }

  get slabsArray(): FormArray {
    return this.offerForm.get('slabs') as FormArray;
  }

  get selectableFeeHeads(): FeeHead[] {
    return (this.data.feeHeads || []).filter(h =>
      h.isActive !== false && h.category !== 'Transport' && h.category !== 'Hostel' && h.category !== 'Library'
    );
  }

  get filteredBatches(): BatchDto[] {
    const classIds: string[] = this.offerForm.value.targetClassIds || [];
    if (classIds.length === 0) return this.data.batches || [];
    return (this.data.batches || []).filter(b => b.classId && classIds.includes(b.classId));
  }

  onScopeChange(): void {
    if (this.offerForm.value.scopeMode === 'school') {
      this.offerForm.patchValue({ targetBatchIds: [] });
    }
  }

  onClassSelectionChange(): void {
    const validIds = new Set(this.filteredBatches.map(b => b.id));
    const current: string[] = this.offerForm.value.targetBatchIds || [];
    const pruned = current.filter(id => validIds.has(id));
    if (pruned.length !== current.length) {
      this.offerForm.patchValue({ targetBatchIds: pruned });
    }
  }

  setApproach(approach: AdmissionOfferApproach): void {
    if (this.approachType === approach) return;
    this.offerForm.patchValue({ approachType: approach });

    if (approach === 'FirstNMonthsFree') {
      const tuiHead = this.findDefaultHeadForApproach('FirstNMonthsFree');
      this.slabsArray.controls.forEach(c => {
        c.patchValue({
          durationScope: 'FirstNMonths',
          freeMonthsCount: Math.max(1, Number(c.value.freeMonthsCount || 2)),
          feeHeadId: c.value.feeHeadId || tuiHead?.id || null
        });
      });
    } else if (approach === 'PhaseWiseSlabs' && this.slabsArray.length === 1) {
      this.presetThreePhases();
    } else if (approach === 'DateRangeWaiver') {
      const admHead = this.findDefaultHeadForApproach('DateRangeWaiver');
      this.slabsArray.controls.forEach(c => {
        c.patchValue({
          durationScope: 'AdmissionMonthOnly',
          feeHeadId: c.value.feeHeadId || admHead?.id || null
        });
      });
    }
  }

  syncOuterDatesToFirstLastSlab(): void {
    if (this.approachType === 'PhaseWiseSlabs') return;
    const from = this.offerForm.value.offerStartDate;
    const to = this.offerForm.value.offerEndDate;
    this.slabsArray.controls.forEach(c => {
      c.patchValue({ slabFromDate: from, slabToDate: to });
    });
  }

  addSlabRow(): void {
    const from = this.offerForm.value.offerStartDate;
    const to = this.offerForm.value.offerEndDate;
    const head = this.findDefaultHeadForApproach(this.approachType);
    const n = this.slabsArray.length + 1;
    this.slabsArray.push(this.buildSlabGroup({
      slabName: this.approachType === 'PhaseWiseSlabs' ? `Phase ${n}` : `Rule ${n}`,
      slabFromDate: from,
      slabToDate: to,
      feeHeadId: head?.id || null,
      discountMode: 'Percentage',
      discountValue: 100,
      durationScope: this.approachType === 'FirstNMonthsFree' ? 'FirstNMonths' : 'AdmissionMonthOnly',
      freeMonthsCount: this.approachType === 'FirstNMonthsFree' ? 2 : 1
    }));
  }

  removeSlabRow(idx: number): void {
    if (this.slabsArray.length <= 1) return;
    this.slabsArray.removeAt(idx);
  }

  presetThreePhases(): void {
    const startStr = this.offerForm.value.offerStartDate || this.toYmd(new Date());
    const start = new Date(`${startStr}T00:00:00`);
    const p1End = this.addDays(start, 29);
    const p2Start = this.addDays(p1End, 1);
    const p2End = this.addDays(p2Start, 27);
    const p3Start = this.addDays(p2End, 1);
    const p3End = this.addDays(p3Start, 29);

    const head = this.findDefaultHeadForApproach('PhaseWiseSlabs');
    this.offerForm.patchValue({
      offerStartDate: this.toYmd(start),
      offerEndDate: this.toYmd(p3End)
    });

    this.slabsArray.clear();
    const presets = [
      { name: 'Phase 1 (Early Bird)', from: this.toYmd(start), to: this.toYmd(p1End), val: 100 },
      { name: 'Phase 2 (Standard)', from: this.toYmd(p2Start), to: this.toYmd(p2End), val: 50 },
      { name: 'Phase 3 (Last Chance)', from: this.toYmd(p3Start), to: this.toYmd(p3End), val: 25 }
    ];
    presets.forEach(p => {
      this.slabsArray.push(this.buildSlabGroup({
        slabName: p.name,
        slabFromDate: p.from,
        slabToDate: p.to,
        feeHeadId: head?.id || null,
        discountMode: 'Percentage',
        discountValue: p.val,
        durationScope: 'AdmissionMonthOnly',
        freeMonthsCount: 1
      }));
    });
  }

  submit(): void {
    if (this.offerForm.invalid) {
      this.offerForm.markAllAsTouched();
      this.confirmDialog.alert('Missing Information', 'Please enter Offer / Scheme Name and valid dates.');
      return;
    }

    const v = this.offerForm.value;
    if (v.offerEndDate < v.offerStartDate) {
      this.confirmDialog.alert('Invalid Date Range', 'Offer End Date cannot be earlier than Offer Start Date.');
      return;
    }

    const slabs = (v.slabs || []).map((s: any, idx: number) => ({
      slabOrder: idx + 1,
      slabName: String(s.slabName || `Rule ${idx + 1}`).trim(),
      slabFromDate: `${v.approachType === 'PhaseWiseSlabs' ? s.slabFromDate : v.offerStartDate}T00:00:00`,
      slabToDate: `${v.approachType === 'PhaseWiseSlabs' ? s.slabToDate : v.offerEndDate}T00:00:00`,
      feeHeadId: s.feeHeadId || null,
      discountMode: s.discountMode === 'FixedAmount' ? 'FixedAmount' : 'Percentage',
      discountValue: Number(s.discountValue || 0),
      durationScope: (v.approachType === 'FirstNMonthsFree' ? 'FirstNMonths' : (s.durationScope || 'AdmissionMonthOnly')) as AdmissionOfferDurationScope,
      freeMonthsCount: Number(s.freeMonthsCount || 1)
    }));

    const dto: CreateAdmissionOfferCampaignDto = {
      title: String(v.title).trim(),
      promoCode: v.promoCode ? String(v.promoCode).trim().toUpperCase() : null,
      description: v.description ? String(v.description).trim() : null,
      approachType: v.approachType,
      scopeMode: v.scopeMode || 'all',
      targetClassIds: v.targetClassIds || [],
      targetBatchIds: v.targetBatchIds || [],
      eligibleAdmissionType: v.eligibleAdmissionType || 'NewAdmissionOnly',
      offerStartDate: `${v.offerStartDate}T00:00:00`,
      offerEndDate: `${v.offerEndDate}T00:00:00`,
      maxSeatsLimit: v.maxSeatsLimit && Number(v.maxSeatsLimit) > 0 ? Number(v.maxSeatsLimit) : null,
      stackableWithSibling: !!v.stackableWithSibling,
      branchId: this.data.branchId || this.authService.selectedBranchId() || null,
      slabs
    };

    this.saving = true;
    const req$ = this.isEdit && this.data.campaign
      ? this.feesService.updateAdmissionOffer(this.data.campaign.id, dto)
      : this.feesService.createAdmissionOffer(dto);

    req$.subscribe({
      next: (saved) => {
        this.saving = false;
        this.dialogRef.close(saved);
      },
      error: (err) => {
        this.saving = false;
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save admission offer scheme.');
      }
    });
  }

  close(): void {
    this.dialogRef.close(null);
  }

  private buildSlabGroup(init: {
    slabName: string;
    slabFromDate: string;
    slabToDate: string;
    feeHeadId: string | null;
    discountMode: 'Percentage' | 'FixedAmount';
    discountValue: number;
    durationScope: AdmissionOfferDurationScope;
    freeMonthsCount: number;
  }): FormGroup {
    return this.fb.group({
      slabName: [init.slabName, Validators.required],
      slabFromDate: [init.slabFromDate, Validators.required],
      slabToDate: [init.slabToDate, Validators.required],
      feeHeadId: [init.feeHeadId],
      discountMode: [init.discountMode, Validators.required],
      discountValue: [init.discountValue, [Validators.required, Validators.min(1)]],
      durationScope: [init.durationScope, Validators.required],
      freeMonthsCount: [init.freeMonthsCount || 1, [Validators.min(1), Validators.max(24)]]
    });
  }

  private findDefaultHeadForApproach(approach: AdmissionOfferApproach): FeeHead | undefined {
    const heads = this.selectableFeeHeads;
    if (approach === 'FirstNMonthsFree') {
      return heads.find(h => h.name.toLowerCase().includes('tuition')) || heads.find(h => h.frequency === 'Monthly') || heads[0];
    }
    return heads.find(h => h.name.toLowerCase().includes('admission') || h.frequency === 'OneTime') || heads[0];
  }

  private addDays(base: Date, days: number): Date {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    return d;
  }

  private toYmd(d: string | Date): string {
    if (!d) return '';
    if (typeof d === 'string') {
      const m = d.match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
    }
    const dt = new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
