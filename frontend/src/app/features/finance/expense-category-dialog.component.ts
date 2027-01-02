import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { BranchDto, BranchService } from '../../core/services/branch.service';
import { ExpenseCategoryDto, FinanceService } from '../../core/services/finance.service';

export interface ExpenseCategoryDialogData {
  defaultBranchId?: string | null;
}

@Component({
  selector: 'app-expense-category-dialog',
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
    MatProgressBarModule
  ],
  template: `
    <div class="cat-shell" [class.is-saving]="saving">
      <div class="modal-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>create_new_folder</mat-icon>
          </div>
          <div>
            <h2 class="modal-title">Add Expense Category</h2>
            <p class="modal-subtitle">
              Create operating expense head &bull; <strong>{{ authService.getInstituteName() }}</strong>
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" [disabled]="saving" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (saving) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <form [formGroup]="form" (ngSubmit)="saveCategory()" autocomplete="off">
        <div class="modal-body">
          <div class="form-stack">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Category Name *</mat-label>
              <input matInput formControlName="name" (input)="onNameInput()" placeholder="e.g. Electricity & Power, Stationery, Diesel" required />
              <mat-icon matPrefix>category</mat-icon>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Category Code *</mat-label>
              <input matInput formControlName="code" (input)="codeManuallyEdited = true" placeholder="e.g. ELEC, FUEL, STAT" maxlength="20" required />
              <mat-icon matPrefix>qr_code</mat-icon>
            </mat-form-field>

            @if (branches.length > 0) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Campus / Branch Scope</mat-label>
                <mat-select formControlName="branchId">
                  <mat-option [value]="null">All Campuses / Shared Category</mat-option>
                  @for (b of branches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}</mat-option>
                  }
                </mat-select>
                <mat-icon matPrefix>apartment</mat-icon>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Description (Optional)</mat-label>
              <textarea matInput formControlName="description" rows="2" placeholder="What expenses belong to this category..."></textarea>
            </mat-form-field>
          </div>

          @if (errorMessage) {
            <div class="alert-error">
              <mat-icon>error_outline</mat-icon>
              <span>{{ errorMessage }}</span>
            </div>
          }
        </div>

        <div class="modal-footer">
          <button type="button" matButton="filled" class="app-button-cancel" [disabled]="saving" (click)="close()">
            Cancel
          </button>
          <button type="submit" color="primary" matButton="filled" class="app-button-save" [disabled]="saving || form.invalid">
            <mat-icon>add_circle</mat-icon>
            <span>{{ saving ? 'Creating...' : 'Save Category' }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .cat-shell {
      width: 100%;
      max-width: 500px;
      background: #ffffff;
      box-sizing: border-box;
      &.is-saving { cursor: wait; }
    }
    .modal-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 13px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .header-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .header-icon-box {
      width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #ffffff; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .modal-title { margin: 0; font-size: 1.05rem; font-weight: 700; color: #1e3a8a; }
    .modal-subtitle { margin: 2px 0 0; font-size: 0.76rem; color: #3b82f6; strong { color: #1e40af; } }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }
    .modal-body { padding: 18px; max-height: 70vh; overflow-y: auto; }
    .form-stack { display: flex; flex-direction: column; gap: 12px; mat-form-field { width: 100%; min-width: 0; } }
    .alert-error {
      display: flex; align-items: center; gap: 8px; padding: 9px 12px; margin-top: 12px;
      background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; border-radius: 8px; font-size: 13px;
    }
    .modal-footer {
      padding: 12px 18px; border-top: 1px solid #e2e8f0; background: #f8fafc;
      display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap;
    }
  `]
})
export class ExpenseCategoryDialogComponent implements OnInit {
  form: FormGroup;
  branches: BranchDto[] = [];
  saving = false;
  errorMessage = '';
  codeManuallyEdited = false;

  constructor(
    private fb: FormBuilder,
    private financeService: FinanceService,
    private branchService: BranchService,
    public authService: AuthService,
    private dialogRef: MatDialogRef<ExpenseCategoryDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ExpenseCategoryDialogData
  ) {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(120)]],
      code: ['', [Validators.required, Validators.maxLength(20)]],
      branchId: [this.data?.defaultBranchId ?? this.authService.selectedBranchId() ?? null],
      description: ['']
    });
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({
      next: b => (this.branches = b || []),
      error: () => {}
    });
  }

  onNameInput(): void {
    if (this.codeManuallyEdited) return;
    const raw = String(this.form.get('name')?.value || '').trim().toUpperCase();
    const compact = raw
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map(w => w.slice(0, 4))
      .join('-');
    this.form.patchValue({ code: compact.slice(0, 20) }, { emitEvent: false });
  }

  saveCategory(): void {
    if (this.saving || this.form.invalid) return;
    const v = this.form.getRawValue();
    const name = String(v.name || '').trim();
    const code = String(v.code || '').trim().toUpperCase();
    if (!name || !code) return;

    this.saving = true;
    this.errorMessage = '';
    this.dialogRef.disableClose = true;
    this.form.disable({ emitEvent: false });

    this.financeService.createExpenseCategory({
      name,
      code,
      branchId: v.branchId || null,
      description: v.description ? String(v.description).trim() : undefined
    }).pipe(finalize(() => {
      this.saving = false;
      this.dialogRef.disableClose = false;
      this.form.enable({ emitEvent: false });
    })).subscribe({
      next: (created: ExpenseCategoryDto) => this.dialogRef.close(created),
      error: err => {
        this.errorMessage = err?.error?.message || 'Could not create expense category.';
      }
    });
  }

  close(): void {
    if (this.saving) return;
    this.dialogRef.close();
  }
}
