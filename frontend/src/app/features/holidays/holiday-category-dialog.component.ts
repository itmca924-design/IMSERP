import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { API_BASE } from '../teachers/teacher.models';

export interface HolidayCategoryDto {
  id: string;
  name: string;
  isActive: boolean;
  usageCount: number;
  createdAt?: string;
}

export interface HolidayCategoryDialogData {
  rowIndex?: number | null;
  currentValue?: string | null;
}

export interface HolidayCategoryDialogResult {
  changed: boolean;
  selectedName?: string | null;
  renamedMap?: Record<string, string>;
}

@Component({
  selector: 'app-holiday-category-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="cat-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>category</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Manage Holiday Categories</h2>
            <p class="subtitle">
              Create, edit, or delete dynamic holiday categories for your institute
              @if (data?.rowIndex !== null && data?.rowIndex !== undefined) {
                <span> · Row <strong>#{{ data.rowIndex + 1 }}</strong></span>
              }
            </p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="close()" matTooltip="Close" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Loader Rule -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="dialog-loader"></mat-progress-bar>
      }

      <div class="dialog-body">
        <!-- Create / Update Reactive Form -->
        <form [formGroup]="categoryForm" (ngSubmit)="saveCategory()" class="cat-form-card">
          <div class="cat-form-row">
            <mat-form-field appearance="outline" class="name-field">
              <mat-label>{{ editingId ? 'Rename Category *' : 'New Category Name *' }}</mat-label>
              <input
                matInput
                formControlName="name"
                placeholder="e.g. National Holiday, Winter Vacation, Festival"
                (input)="validateDuplicateName()" />
              @if (categoryForm.get('name')?.hasError('required') && categoryForm.get('name')?.touched) {
                <mat-error>Category name is required</mat-error>
              }
              @if (categoryForm.get('name')?.hasError('duplicate')) {
                <mat-error>{{ categoryForm.get('name')?.getError('duplicateMessage') }}</mat-error>
              }
            </mat-form-field>

            @if (editingId) {
              <mat-slide-toggle formControlName="isActive" color="primary" class="active-toggle">
                Active
              </mat-slide-toggle>
            }

            <div class="form-btns">
              @if (editingId) {
                <button type="button" class="action-btn cancel-btn" (click)="cancelEdit()" [disabled]="loading" matButton="filled">
                  Cancel
                </button>
              }
              <button
                type="submit"
                color="primary"
                class="action-btn"
                [disabled]="loading"
                matButton="filled">
                <mat-icon>{{ editingId ? 'save' : 'add' }}</mat-icon>
                <span>{{ editingId ? 'Update' : 'Add Category' }}</span>
              </button>
            </div>
          </div>
        </form>

        <!-- Categories CRUD List -->
        <div class="cat-list-section">
          <div class="cat-list-header">
            <span>Saved Categories ({{ categories.length }})</span>
            <small>Dynamic per-institute database list</small>
          </div>

          @if (categories.length === 0 && !loading) {
            <div class="empty-cat-state">
              <mat-icon>style</mat-icon>
              <strong>No Categories Created Yet</strong>
              <p>Type a category name above (such as National Holiday, Festival, Summer Break, Exam Leave) and click Add Category.</p>
            </div>
          }

          @if (categories.length > 0) {
            <div class="cat-list">
              @for (cat of categories; track cat.id) {
                <div class="cat-item" [class.selected]="isCurrentlySelected(cat)" [class.editing]="editingId === cat.id">
                  <div class="cat-info">
                    <div class="cat-name-row">
                      <strong>{{ cat.name }}</strong>
                      <span class="status-pill" [class.active]="cat.isActive" [class.inactive]="!cat.isActive">
                        {{ cat.isActive ? 'Active' : 'Inactive' }}
                      </span>
                      <span class="usage-pill">{{ cat.usageCount }} holiday{{ cat.usageCount === 1 ? '' : 's' }}</span>
                    </div>
                  </div>
                  <div class="cat-actions">
                    @if (data?.rowIndex !== null && data?.rowIndex !== undefined && cat.isActive) {
                      <button
                        type="button"
                        color="primary"
                        class="action-btn select-btn"
                        (click)="selectCategory(cat)"
                        matTooltip="Use this category"
                        matButton="filled">
                        <mat-icon>check</mat-icon>
                        <span>Select</span>
                      </button>
                    }
                    <button
                      type="button"
                      color="primary"
                      matTooltip="Edit Category"
                      (click)="startEdit(cat)"
                      [disabled]="loading"
                      mat-icon-button>
                      <mat-icon>edit</mat-icon>
                    </button>
                    <button
                      type="button"
                      color="warn"
                      matTooltip="Delete Category"
                      (click)="deleteCategory(cat)"
                      [disabled]="loading"
                      mat-icon-button>
                      <mat-icon>delete_outline</mat-icon>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>

      <div class="dialog-footer">
        <button type="button" class="action-btn done-btn" (click)="close()" matButton="filled">
          Done
        </button>
      </div>
    </div>
  `,
  styles: [`
    .cat-dialog-shell {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      max-height: 88vh;
    }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .header-icon-box {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .header-titles {
      min-width: 0;
      h2 {
        margin: 0;
        color: #1e3a8a;
        font-size: 1.05rem;
        font-weight: 700;
      }
      .subtitle {
        margin: 2px 0 0;
        color: #3b82f6;
        font-size: 0.78rem;
        strong { color: #1e40af; }
      }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }

    .dialog-loader {
      height: 3px;
    }

    .dialog-body {
      padding: 16px 18px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .cat-form-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px 6px;
    }

    .cat-form-row {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }

    .name-field {
      flex: 1 1 260px;
      min-width: 0;
    }

    .active-toggle {
      margin-top: 14px;
    }

    .form-btns {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
      flex-wrap: wrap;
    }

    .action-btn {
      font-weight: 600;
      border-radius: 999px !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .cancel-btn {
      background: #e2e8f0 !important;
      color: #334155 !important;
    }

    .done-btn {
      background: #eff6ff !important;
      color: #1d4ed8 !important;
      border: 1px solid #bfdbfe !important;
    }

    .cat-list-section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .cat-list-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      span { font-size: 0.85rem; font-weight: 700; color: #0f172a; }
      small { font-size: 0.74rem; color: #64748b; }
    }

    .empty-cat-state {
      border: 1px dashed #cbd5e1;
      border-radius: 12px;
      padding: 26px 16px;
      text-align: center;
      color: #64748b;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      mat-icon { font-size: 36px; width: 36px; height: 36px; color: #94a3b8; }
      strong { color: #1e293b; font-size: 0.92rem; }
      p { margin: 0; font-size: 0.8rem; max-width: 360px; }
    }

    .cat-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .cat-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 10px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      background: #ffffff;
      transition: border-color 0.2s ease, background 0.2s ease;

      &.selected {
        border-color: #93c5fd;
        background: #eff6ff;
      }

      &.editing {
        border-color: #2563eb;
        background: #f8faff;
      }
    }

    .cat-info {
      min-width: 0;
      flex: 1 1 200px;
    }

    .cat-name-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      strong { font-size: 0.9rem; color: #0f172a; }
    }

    .status-pill {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      &.active { background: #dcfce7; color: #15803d; }
      &.inactive { background: #f1f5f9; color: #64748b; }
    }

    .usage-pill {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 600;
      background: #f1f5f9;
      color: #475569;
    }

    .cat-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .select-btn {
      height: 32px;
      padding: 0 12px !important;
      font-size: 0.78rem;
    }

    .dialog-footer {
      display: flex;
      justify-content: flex-end;
      padding: 12px 18px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }

    @media (max-width: 600px) {
      .cat-form-row {
        flex-direction: column;
        align-items: stretch;
      }
      .form-btns {
        margin-top: 0;
        width: 100%;
        .action-btn { flex: 1; justify-content: center; }
      }
      .dialog-footer .action-btn {
        width: 100%;
        justify-content: center;
      }
    }
  `]
})
export class HolidayCategoryDialogComponent implements OnInit {
  private api = API_BASE;
  categories: HolidayCategoryDto[] = [];
  loading = false;
  editingId: string | null = null;
  editingOriginalName: string | null = null;
  selectedName: string | null = null;
  changed = false;
  renamedMap: Record<string, string> = {};

  categoryForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<HolidayCategoryDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: HolidayCategoryDialogData
  ) {
    this.selectedName = data?.currentValue ?? null;
    this.categoryForm = this.fb.group({
      name: new FormControl<string>('', [(c) => String(c?.value ?? '').trim() ? null : { required: true }, Validators.maxLength(120)]),
      isActive: new FormControl<boolean>(true)
    });
  }

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading = true;
    this.cdr.markForCheck();

    this.http.get<HolidayCategoryDto[]>(`${this.api}/holidays/categories`).subscribe({
      next: (res) => {
        this.categories = res || [];
        this.loading = false;
        this.validateDuplicateName();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not load holiday categories.', 'danger');
      }
    });
  }

  private normalizeName(raw: string | null | undefined): string {
    return String(raw || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  validateDuplicateName(): void {
    const ctrl: AbstractControl | null = this.categoryForm.get('name');
    if (!ctrl) return;

    const norm = this.normalizeName(ctrl.value);
    const errors = { ...(ctrl.errors || {}) };

    if (!norm) {
      delete errors['duplicate'];
      delete errors['duplicateMessage'];
      ctrl.setErrors(Object.keys(errors).length ? errors : null);
      return;
    }

    const dup = this.categories.find(c => c.id !== this.editingId && this.normalizeName(c.name) === norm);
    if (dup) {
      errors['duplicate'] = true;
      errors['duplicateMessage'] = `Duplicate category "${dup.name}" already exists`;
      ctrl.setErrors(errors);
    } else if (errors['duplicate'] || errors['duplicateMessage']) {
      delete errors['duplicate'];
      delete errors['duplicateMessage'];
      ctrl.setErrors(Object.keys(errors).length ? errors : null);
    }
  }

  isCurrentlySelected(cat: HolidayCategoryDto): boolean {
    if (!this.selectedName) return false;
    return this.normalizeName(cat.name) === this.normalizeName(this.selectedName);
  }

  startEdit(cat: HolidayCategoryDto): void {
    this.editingId = cat.id;
    this.editingOriginalName = cat.name;
    this.categoryForm.patchValue({
      name: cat.name,
      isActive: cat.isActive
    });
    this.validateDuplicateName();
    this.cdr.markForCheck();
  }

  cancelEdit(): void {
    this.editingId = null;
    this.editingOriginalName = null;
    this.categoryForm.reset({ name: '', isActive: true });
    this.cdr.markForCheck();
  }

  private extractApiError(err: any, fallback: string): string {
    const body = err?.error;
    if (!body) return err?.message || fallback;
    if (typeof body === 'string' && body.trim()) return body.trim();
    if (body.message) return body.message;
    if (body.errors && typeof body.errors === 'object') {
      const msgs = Object.values(body.errors)
        .flat()
        .filter((m): m is string => typeof m === 'string' && !!m.trim());
      if (msgs.length > 0) return msgs.join(' | ');
    }
    if (body.title) return body.title;
    return fallback;
  }

  saveCategory(): void {
    this.validateDuplicateName();
    this.categoryForm.markAllAsTouched();
    if (this.categoryForm.invalid) return;

    const name = String(this.categoryForm.get('name')?.value || '').trim().replace(/\s+/g, ' ');
    const isActive = !!this.categoryForm.get('isActive')?.value;
    const payload = { name, isActive };

    this.loading = true;
    this.cdr.markForCheck();

    if (this.editingId) {
      const targetId = this.editingId;
      const prevName = this.editingOriginalName;
      this.http.put<HolidayCategoryDto>(`${this.api}/holidays/categories/${targetId}`, payload).subscribe({
        next: (updated) => {
          this.changed = true;
          if (prevName && updated?.name && prevName !== updated.name) {
            this.renamedMap[prevName] = updated.name;
            if (this.selectedName && this.normalizeName(this.selectedName) === this.normalizeName(prevName)) {
              this.selectedName = updated.name;
            }
          }
          this.cancelEdit();
          this.loadCategories();
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Update Failed', this.extractApiError(err, 'Could not update category.'), 'danger');
        }
      });
    } else {
      this.http.post<HolidayCategoryDto>(`${this.api}/holidays/categories`, payload).subscribe({
        next: (created) => {
          this.changed = true;
          this.categoryForm.reset({ name: '', isActive: true });
          // If opened directly from a holiday row +, auto-select newly added category cleanly
          if (this.data?.rowIndex !== null && this.data?.rowIndex !== undefined && created?.name) {
            this.selectedName = created.name;
          }
          this.loadCategories();
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Save Failed', this.extractApiError(err, 'Could not create category.'), 'danger');
        }
      });
    }
  }

  selectCategory(cat: HolidayCategoryDto): void {
    this.selectedName = cat.name;
    this.dialogRef.close({
      changed: this.changed,
      selectedName: cat.name,
      renamedMap: this.renamedMap
    } as HolidayCategoryDialogResult);
  }

  deleteCategory(cat: HolidayCategoryDto): void {
    this.confirmDialog
      .danger(
        'Delete Category',
        `Are you sure you want to delete category "${cat.name}"?`,
        'Delete'
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.loading = true;
        this.cdr.markForCheck();

        this.http.delete(`${this.api}/holidays/categories/${cat.id}`).subscribe({
          next: () => {
            this.changed = true;
            if (this.editingId === cat.id) {
              this.cancelEdit();
            }
            if (this.selectedName && this.normalizeName(this.selectedName) === this.normalizeName(cat.name)) {
              this.selectedName = null;
            }
            this.loadCategories();
          },
          error: (err) => {
            this.loading = false;
            this.cdr.markForCheck();
            this.confirmDialog.alert('Cannot Delete', err?.error?.message || 'Failed to delete category.', 'danger');
          }
        });
      });
  }

  close(): void {
    this.dialogRef.close({
      changed: this.changed,
      selectedName: this.selectedName,
      renamedMap: this.renamedMap
    } as HolidayCategoryDialogResult);
  }
}
