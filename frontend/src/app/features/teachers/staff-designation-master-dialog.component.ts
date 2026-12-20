import { Component, Inject, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Subscription } from 'rxjs';
import { API_BASE, StaffDesignationDto } from './teacher.models';
import { BranchDto, BranchService } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface StaffDesignationMasterDialogData {
  currentDesignation?: string | null;
}

export interface StaffDesignationMasterDialogResult {
  changed: boolean;
  selectedDesignationName?: string;
}

@Component({
  selector: 'app-staff-designation-master-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatTooltipModule,
    MatProgressBarModule
  ],
  changeDetection: ChangeDetectionStrategy.Default,
  template: `
    <div class="dialog-wrapper">
      <div class="dialog-header">
        <div class="header-icon-wrap">
          <mat-icon>work_outline</mat-icon>
        </div>
        <div class="header-titles">
          <h2 mat-dialog-title class="main-title">Designation Master</h2>
          <p class="subtitle">Create, edit, or remove official staff designations dynamically for your campus.</p>
        </div>
        <button type="button" class="close-btn" (click)="closeDialog()" [disabled]="loading" mat-icon-button aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading) {
        <mat-progress-bar mode="indeterminate" color="primary"></mat-progress-bar>
      }

      <mat-dialog-content class="dialog-content">
        <form [formGroup]="desigForm" (ngSubmit)="saveDesignation()" class="crud-card">
          <div class="crud-card-title">
            <mat-icon>{{ editingId ? 'edit_note' : 'add_circle' }}</mat-icon>
            <span>{{ editingId ? 'Edit Designation Details' : 'Add New Designation' }}</span>
          </div>

          <div class="form-row form-row-primary">
            <mat-form-field appearance="outline" class="field-name" subscriptSizing="dynamic">
              <mat-label>Designation Title *</mat-label>
              <input matInput formControlName="name" placeholder="e.g. PGT Mathematics, PRT, Principal" />
              @if (desigForm.get('name')?.hasError('required') && desigForm.get('name')?.touched) {
                <mat-error>Designation name is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" class="field-code" subscriptSizing="dynamic">
              <mat-label>Short Code</mat-label>
              <input matInput formControlName="code" placeholder="Optional code" maxlength="20" />
            </mat-form-field>

            <mat-form-field appearance="outline" class="field-branch" subscriptSizing="dynamic">
              <mat-label>Campus Scope</mat-label>
              <mat-select formControlName="branchId">
                <mat-option [value]="null">All Campuses (Shared)</mat-option>
                @for (b of branches; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>

          <div class="form-row form-row-secondary">
            <mat-form-field appearance="outline" class="field-desc" subscriptSizing="dynamic">
              <mat-label>Description / Responsibilities</mat-label>
              <input matInput formControlName="description" placeholder="Optional role description or pay grade note" />
            </mat-form-field>

            <div class="toggle-wrap">
              <mat-slide-toggle formControlName="isActive" color="primary">Active</mat-slide-toggle>
            </div>

            <div class="form-actions">
              @if (editingId) {
                <button type="button" color="primary" matButton="filled" class="action-btn cancel-edit-btn" (click)="resetForm()" [disabled]="loading">
                  Cancel Edit
                </button>
              }
              <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="desigForm.invalid || loading">
                <mat-icon>{{ editingId ? 'save' : 'add' }}</mat-icon>
                <span>{{ editingId ? 'Update' : 'Add Designation' }}</span>
              </button>
            </div>
          </div>
        </form>

        <div class="toolbar-row">
          <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
            <mat-label>Search designations</mat-label>
            <input matInput [formControl]="searchControl" placeholder="Filter by title, code, or campus..." />
            <mat-icon matPrefix>search</mat-icon>
            @if (searchControl.value) {
              <button type="button" mat-icon-button matSuffix (click)="searchControl.setValue('')" aria-label="Clear search">
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>

          <div class="count-pill">
            <mat-icon>layers</mat-icon>
            <span>{{ filteredList.length }} Designation{{ filteredList.length === 1 ? '' : 's' }}</span>
          </div>
        </div>

        <div class="table-responsive">
          @if (filteredList.length === 0 && !loading) {
            <div class="empty-state">
              <mat-icon>work_off</mat-icon>
              <div class="empty-title">No Designations Configured Yet</div>
              <div class="empty-sub">Use the form above to add official designations. They will populate the Designation dropdown dynamically.</div>
            </div>
          } @else {
            <table class="master-table">
              <thead>
                <tr>
                  <th>Designation</th>
                  <th>Campus</th>
                  <th>Staff</th>
                  <th>Status</th>
                  <th class="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (item of filteredList; track item.id) {
                  <tr [class.inactive-row]="!item.isActive" [class.editing-row]="editingId === item.id">
                    <td>
                      <div class="name-cell">
                        <strong>{{ item.name }}</strong>
                        @if (item.code) {
                          <span class="code-tag">{{ item.code }}</span>
                        }
                      </div>
                      @if (item.description) {
                        <div class="item-desc">{{ item.description }}</div>
                      }
                    </td>
                    <td class="nowrap">
                      <span class="branch-tag">{{ item.branchName || 'All Campuses' }}</span>
                    </td>
                    <td class="nowrap">
                      <span class="staff-pill">{{ item.staffCount }}</span>
                    </td>
                    <td class="nowrap">
                      <span class="status-pill" [class.active]="item.isActive" [class.inactive]="!item.isActive">
                        {{ item.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="actions-col nowrap">
                      <button type="button" mat-icon-button color="primary" matTooltip="Select this designation"
                              [disabled]="!item.isActive || loading" (click)="selectItem(item)">
                        <mat-icon>check_circle_outline</mat-icon>
                      </button>
                      <button type="button" mat-icon-button color="accent" matTooltip="Edit designation"
                              [disabled]="loading" (click)="startEdit(item)">
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button type="button" mat-icon-button [color]="item.isActive ? 'warn' : 'primary'"
                              [matTooltip]="item.isActive ? 'Deactivate' : 'Activate'"
                              [disabled]="loading" (click)="toggleStatus(item)">
                        <mat-icon>{{ item.isActive ? 'visibility_off' : 'visibility' }}</mat-icon>
                      </button>
                      <button type="button" mat-icon-button color="warn" matTooltip="Delete designation"
                              [disabled]="loading" (click)="deleteItem(item)">
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end" class="dialog-actions">
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="closeDialog()">Done</button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; box-sizing: border-box; }
    .dialog-wrapper { display: flex; flex-direction: column; width: 100%; max-height: 90vh; }
    .dialog-header {
      display: flex; align-items: center; gap: 12px; padding: 16px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe; flex-shrink: 0;
    }
    .header-icon-wrap {
      width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .header-titles { flex: 1 1 auto; min-width: 0; }
    .main-title { margin: 0 !important; padding: 0 !important; font-size: 1.12rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
    .subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; line-height: 1.3; }
    .close-btn { color: #64748b; flex-shrink: 0; &:hover { color: #1e293b; } }
    .dialog-content { padding: 16px 20px !important; display: flex; flex-direction: column; gap: 14px; overflow-y: auto; }
    .crud-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
    .crud-card-title { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; font-weight: 700; color: #1e3a8a; mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; } }
    .form-row { display: grid; gap: 12px; align-items: center; width: 100%; }
    .form-row-primary {
      grid-template-columns: minmax(240px, 2fr) minmax(140px, 1fr) minmax(190px, 1.3fr);
      @media (max-width: 780px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 540px) { grid-template-columns: minmax(0, 1fr); }
    }
    .form-row-secondary {
      grid-template-columns: minmax(220px, 1fr) auto auto;
      @media (max-width: 720px) { grid-template-columns: minmax(0, 1fr); }
    }
    .field-name, .field-code, .field-branch, .field-desc { width: 100%; min-width: 0; }
    .toggle-wrap { padding: 0 4px; flex-shrink: 0; }
    .form-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; }
    .cancel-edit-btn { background: #64748b !important; color: #fff !important; }
    .toolbar-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
    .search-field { flex: 1 1 260px; }
    .count-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; font-size: 0.78rem; font-weight: 700; white-space: nowrap; mat-icon { font-size: 16px; width: 16px; height: 16px; } }
    .table-responsive { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; }
    .master-table { width: 100%; border-collapse: collapse; min-width: 640px; font-size: 0.84rem; }
    .master-table th { text-align: left; padding: 10px 12px; background: #f1f5f9; color: #475569; font-weight: 700; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .master-table td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; color: #0f172a; vertical-align: middle; }
    .master-table tbody tr:last-child td { border-bottom: none; }
    .master-table tbody tr:hover { background: #f8fafc; }
    .editing-row { background: #eff6ff !important; }
    .inactive-row { opacity: 0.65; }
    .nowrap { white-space: nowrap; }
    .name-cell { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .code-tag { font-size: 0.7rem; font-weight: 700; padding: 2px 7px; border-radius: 6px; background: #e0e7ff; color: #3730a3; }
    .item-desc { font-size: 0.75rem; color: #64748b; margin-top: 2px; }
    .branch-tag { font-size: 0.75rem; color: #334155; background: #f1f5f9; padding: 3px 8px; border-radius: 6px; }
    .staff-pill { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; padding: 2px 8px; border-radius: 999px; background: #e2e8f0; color: #0f172a; font-weight: 700; font-size: 0.76rem; }
    .status-pill { font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; &.active { background: #dcfce7; color: #166534; } &.inactive { background: #fee2e2; color: #991b1b; } }
    .actions-col { text-align: right; }
    .empty-state { padding: 28px 16px; text-align: center; color: #64748b; display: flex; flex-direction: column; align-items: center; gap: 6px; mat-icon { font-size: 36px; width: 36px; height: 36px; color: #94a3b8; } }
    .empty-title { font-weight: 700; color: #334155; font-size: 0.92rem; }
    .empty-sub { font-size: 0.8rem; max-width: 380px; }
    .dialog-actions { padding: 10px 20px 14px; border-top: 1px solid #e2e8f0; flex-shrink: 0; }
    @media (max-width: 640px) {
      .dialog-header { padding: 12px 14px; }
      .dialog-content { padding: 12px 14px !important; }
      .field-name, .field-code, .field-branch, .field-desc, .search-field { flex: 1 1 100%; min-width: 100%; }
      .form-actions { width: 100%; justify-content: flex-end; }
    }
  `]
})
export class StaffDesignationMasterDialogComponent implements OnInit, OnDestroy {
  desigForm!: FormGroup;
  searchControl = new FormControl('');
  list: StaffDesignationDto[] = [];
  filteredList: StaffDesignationDto[] = [];
  branches: BranchDto[] = [];
  editingId: string | null = null;
  loading = false;
  hasChanges = false;
  private subs = new Subscription();

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private branchService: BranchService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    private dialogRef: MatDialogRef<StaffDesignationMasterDialogComponent, StaffDesignationMasterDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data?: StaffDesignationMasterDialogData
  ) {}

  ngOnInit(): void {
    const activeBranchId = this.authService.selectedBranchId();
    this.desigForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(120)]],
      code: ['', [Validators.maxLength(40)]],
      branchId: [activeBranchId || null],
      description: ['', [Validators.maxLength(300)]],
      isActive: [true]
    });

    this.subs.add(
      this.searchControl.valueChanges.subscribe(() => this.applyFilter())
    );

    this.loadBranches();
    this.loadList();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  loadBranches(): void {
    this.branchService.getBranches().subscribe({
      next: (list) => {
        this.branches = (list || []).filter(b => b.isActive);
        this.cdr.markForCheck();
      },
      error: () => {
        this.branches = [];
      }
    });
  }

  loadList(): void {
    this.loading = true;
    let params = new HttpParams().set('includeInactive', 'true');
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<StaffDesignationDto[]>(`${API_BASE}/teachers/designations`, { params }).subscribe({
      next: (res) => {
        this.list = res || [];
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Load Error', err?.error?.message || 'Failed to load designations.', 'danger');
      }
    });
  }

  applyFilter(): void {
    const q = (this.searchControl.value || '').trim().toLowerCase();
    if (!q) {
      this.filteredList = [...this.list];
    } else {
      this.filteredList = this.list.filter(item =>
        item.name.toLowerCase().includes(q) ||
        (item.code || '').toLowerCase().includes(q) ||
        (item.branchName || 'all campuses').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    }
    this.cdr.markForCheck();
  }

  startEdit(item: StaffDesignationDto): void {
    this.editingId = item.id;
    this.desigForm.patchValue({
      name: item.name,
      code: item.code || '',
      branchId: item.branchId || null,
      description: item.description || '',
      isActive: item.isActive
    });
  }

  resetForm(): void {
    this.editingId = null;
    const activeBranchId = this.authService.selectedBranchId();
    this.desigForm.reset({
      name: '',
      code: '',
      branchId: activeBranchId || null,
      description: '',
      isActive: true
    });
  }

  saveDesignation(): void {
    if (this.desigForm.invalid) {
      this.desigForm.markAllAsTouched();
      return;
    }

    const v = this.desigForm.value;
    const payload = {
      name: (v.name || '').trim(),
      code: (v.code || '').trim() || null,
      description: (v.description || '').trim() || null,
      branchId: v.branchId || null,
      isActive: !!v.isActive
    };

    this.loading = true;
    const req = this.editingId
      ? this.http.put<StaffDesignationDto>(`${API_BASE}/teachers/designations/${this.editingId}`, payload)
      : this.http.post<StaffDesignationDto>(`${API_BASE}/teachers/designations`, payload);

    req.subscribe({
      next: () => {
        this.hasChanges = true;
        const wasEdit = !!this.editingId;
        this.resetForm();
        this.loadList();
        this.confirmDialog.alert(
          wasEdit ? 'Designation Updated' : 'Designation Added',
          `Designation '${payload.name}' has been ${wasEdit ? 'updated' : 'added'} successfully.`,
          'success'
        );
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save designation.', 'danger');
      }
    });
  }

  toggleStatus(item: StaffDesignationDto): void {
    const payload = {
      name: item.name,
      code: item.code || null,
      description: item.description || null,
      branchId: item.branchId || null,
      isActive: !item.isActive
    };
    this.loading = true;
    this.http.put<StaffDesignationDto>(`${API_BASE}/teachers/designations/${item.id}`, payload).subscribe({
      next: () => {
        this.hasChanges = true;
        this.loadList();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Status Update Failed', err?.error?.message || 'Could not update designation status.', 'danger');
      }
    });
  }

  deleteItem(item: StaffDesignationDto): void {
    this.confirmDialog.danger(
      'Delete Designation',
      `Are you sure you want to delete "${item.name}"? This action cannot be undone.`
    ).subscribe(confirmed => {
      if (!confirmed) return;
      this.loading = true;
      this.http.delete<any>(`${API_BASE}/teachers/designations/${item.id}`).subscribe({
        next: () => {
          this.hasChanges = true;
          if (this.editingId === item.id) this.resetForm();
          this.loadList();
          this.confirmDialog.alert('Deleted', `Designation '${item.name}' deleted successfully.`, 'info');
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Delete Blocked', err?.error?.message || 'Failed to delete designation.', 'warning');
        }
      });
    });
  }

  selectItem(item: StaffDesignationDto): void {
    this.dialogRef.close({
      changed: this.hasChanges,
      selectedDesignationName: item.name
    });
  }

  closeDialog(): void {
    this.dialogRef.close({ changed: this.hasChanges });
  }
}
