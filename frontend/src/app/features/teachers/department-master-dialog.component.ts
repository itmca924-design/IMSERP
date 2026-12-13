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
import { API_BASE, StaffDepartmentDto } from './teacher.models';
import { BranchDto, BranchService } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface DepartmentMasterDialogData {
  currentDepartment?: string | null;
}

export interface DepartmentMasterDialogResult {
  changed: boolean;
  selectedDepartmentName?: string;
}

@Component({
  selector: 'app-department-master-dialog',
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
          <mat-icon>apartment</mat-icon>
        </div>
        <div class="header-titles">
          <h2 mat-dialog-title class="main-title">Department Master</h2>
          <p class="subtitle">Create, edit, or remove staff departments dynamically for your campus.</p>
        </div>
        <button type="button" class="close-btn" (click)="closeDialog()" [disabled]="loading" mat-icon-button aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading) {
        <mat-progress-bar mode="indeterminate" color="primary"></mat-progress-bar>
      }

      <mat-dialog-content class="dialog-content">
        <!-- Create / Edit Reactive Form -->
        <form [formGroup]="deptForm" (ngSubmit)="saveDepartment()" class="crud-card">
          <div class="crud-card-title">
            <mat-icon>{{ editingDeptId ? 'edit_note' : 'add_business' }}</mat-icon>
            <span>{{ editingDeptId ? 'Edit Department Details' : 'Add New Department' }}</span>
          </div>

          <div class="form-row">
            <mat-form-field appearance="outline" class="field-name" subscriptSizing="dynamic">
              <mat-label>Department Name *</mat-label>
              <input matInput formControlName="name" placeholder="Enter department name" />
              <mat-icon matSuffix color="primary">apartment</mat-icon>
              @if (deptForm.get('name')?.hasError('required') && deptForm.get('name')?.touched) {
                <mat-error>Department name is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" class="field-code" subscriptSizing="dynamic">
              <mat-label>Short Code</mat-label>
              <input matInput formControlName="code" placeholder="Optional code" />
              <mat-icon matSuffix>tag</mat-icon>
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
              <mat-label>Description / Notes</mat-label>
              <input matInput formControlName="description" placeholder="Optional responsibilities or wing info" />
            </mat-form-field>

            <div class="toggle-wrap">
              <mat-slide-toggle formControlName="isActive" color="primary">Active</mat-slide-toggle>
            </div>

            <div class="form-actions">
              @if (editingDeptId) {
                <button type="button" mat-stroked-button (click)="resetForm()" [disabled]="loading">
                  Cancel Edit
                </button>
              }
              <button type="submit" mat-flat-button color="primary" [disabled]="deptForm.invalid || loading" class="btn-save">
                <mat-icon>{{ editingDeptId ? 'save' : 'add' }}</mat-icon>
                <span>{{ editingDeptId ? 'Update' : 'Add Department' }}</span>
              </button>
            </div>
          </div>
        </form>

        <!-- Search & Summary Bar -->
        <div class="toolbar-row">
          <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
            <mat-label>Search departments</mat-label>
            <input matInput [formControl]="searchControl" placeholder="Filter by name, code, or branch..." />
            <mat-icon matPrefix>search</mat-icon>
            @if (searchControl.value) {
              <button type="button" mat-icon-button matSuffix (click)="searchControl.setValue('')" aria-label="Clear search">
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>

          <div class="count-pill">
            <mat-icon>layers</mat-icon>
            <span>{{ filteredDepartments.length }} Department{{ filteredDepartments.length === 1 ? '' : 's' }}</span>
          </div>
        </div>

        <!-- Department List Table -->
        <div class="table-responsive">
          @if (filteredDepartments.length === 0 && !loading) {
            <div class="empty-state">
              <mat-icon>domain_disabled</mat-icon>
              <div class="empty-title">No Departments Configured Yet</div>
              <div class="empty-sub">Use the form above to add your institute departments. They will appear in the dropdown automatically.</div>
            </div>
          } @else {
            <table class="dept-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Campus</th>
                  <th>Staff</th>
                  <th>Status</th>
                  <th class="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (d of filteredDepartments; track d.id) {
                  <tr [class.inactive-row]="!d.isActive" [class.editing-row]="editingDeptId === d.id">
                    <td>
                      <div class="dept-name-cell">
                        <strong>{{ d.name }}</strong>
                        @if (d.code) {
                          <span class="code-tag">{{ d.code }}</span>
                        }
                      </div>
                      @if (d.description) {
                        <div class="dept-desc">{{ d.description }}</div>
                      }
                    </td>
                    <td class="nowrap">
                      <span class="branch-tag">{{ d.branchName || 'All Campuses' }}</span>
                    </td>
                    <td class="nowrap">
                      <span class="staff-pill">{{ d.staffCount }}</span>
                    </td>
                    <td class="nowrap">
                      <span class="status-pill" [class.active]="d.isActive" [class.inactive]="!d.isActive">
                        {{ d.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="actions-col nowrap">
                      <button type="button" mat-icon-button color="primary" matTooltip="Select this department"
                              [disabled]="!d.isActive || loading" (click)="selectDepartment(d)">
                        <mat-icon>check_circle_outline</mat-icon>
                      </button>
                      <button type="button" mat-icon-button color="accent" matTooltip="Edit department"
                              [disabled]="loading" (click)="startEdit(d)">
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button type="button" mat-icon-button [color]="d.isActive ? 'warn' : 'primary'"
                              [matTooltip]="d.isActive ? 'Deactivate' : 'Activate'"
                              [disabled]="loading" (click)="toggleStatus(d)">
                        <mat-icon>{{ d.isActive ? 'visibility_off' : 'visibility' }}</mat-icon>
                      </button>
                      <button type="button" mat-icon-button color="warn" matTooltip="Delete department"
                              [disabled]="loading" (click)="deleteDepartment(d)">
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
        <button type="button" mat-flat-button color="primary" (click)="closeDialog()">Done</button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      box-sizing: border-box;
    }

    .dialog-wrapper {
      display: flex;
      flex-direction: column;
      width: 100%;
      max-height: 90vh;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-shrink: 0;
    }

    .header-icon-wrap {
      width: 40px;
      height: 40px;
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
      flex: 1 1 auto;
      min-width: 0;
    }

    .main-title {
      margin: 0 !important;
      padding: 0 !important;
      font-size: 1.12rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .subtitle {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
      line-height: 1.3;
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
    }

    .close-btn:hover {
      color: #1e293b;
    }

    .dialog-content {
      padding: 16px 20px !important;
      display: flex;
      flex-direction: column;
      gap: 14px;
      overflow-y: auto;
    }

    .crud-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .crud-card-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.85rem;
      font-weight: 700;
      color: #1e3a8a;
    }

    .crud-card-title mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #2563eb;
    }

    .form-row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 10px;
    }

    .field-name {
      flex: 2 1 210px;
      min-width: 180px;
    }

    .field-code {
      flex: 1 1 110px;
      min-width: 110px;
    }

    .field-branch {
      flex: 1.3 1 160px;
      min-width: 150px;
    }

    .field-desc {
      flex: 2 1 240px;
      min-width: 180px;
    }

    .form-row-secondary {
      align-items: center;
    }

    .toggle-wrap {
      padding: 0 4px;
      flex-shrink: 0;
    }

    .form-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-left: auto;
      flex-wrap: wrap;
    }

    .btn-save {
      height: 40px;
      font-weight: 600;
    }

    .toolbar-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    .search-field {
      flex: 1 1 260px;
    }

    .count-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-size: 0.78rem;
      font-weight: 700;
      white-space: nowrap;
    }

    .count-pill mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }

    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      background: #ffffff;
    }

    .dept-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 540px;
      font-size: 0.84rem;
    }

    .dept-table th {
      text-align: left;
      padding: 10px 12px;
      background: #f1f5f9;
      color: #475569;
      font-weight: 700;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid #e2e8f0;
      white-space: nowrap;
    }

    .dept-table td {
      padding: 10px 12px;
      border-bottom: 1px solid #f1f5f9;
      color: #0f172a;
      vertical-align: middle;
    }

    .dept-table tbody tr:last-child td {
      border-bottom: none;
    }

    .dept-table tbody tr:hover {
      background: #f8fafc;
    }

    .editing-row {
      background: #eff6ff !important;
    }

    .inactive-row {
      opacity: 0.65;
    }

    .nowrap {
      white-space: nowrap;
    }

    .dept-name-cell {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .code-tag {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 6px;
      background: #e0e7ff;
      color: #3730a3;
    }

    .dept-desc {
      font-size: 0.75rem;
      color: #64748b;
      margin-top: 2px;
    }

    .branch-tag {
      font-size: 0.75rem;
      color: #334155;
      background: #f1f5f9;
      padding: 3px 8px;
      border-radius: 6px;
    }

    .staff-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 26px;
      padding: 2px 8px;
      border-radius: 999px;
      background: #e2e8f0;
      color: #0f172a;
      font-weight: 700;
      font-size: 0.76rem;
    }

    .status-pill {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
    }

    .status-pill.active {
      background: #dcfce7;
      color: #166534;
    }

    .status-pill.inactive {
      background: #fee2e2;
      color: #991b1b;
    }

    .actions-col {
      text-align: right;
    }

    .empty-state {
      padding: 28px 16px;
      text-align: center;
      color: #64748b;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    .empty-state mat-icon {
      font-size: 36px;
      width: 36px;
      height: 36px;
      color: #94a3b8;
    }

    .empty-title {
      font-weight: 700;
      color: #334155;
      font-size: 0.92rem;
    }

    .empty-sub {
      font-size: 0.8rem;
      max-width: 380px;
    }

    .dialog-actions {
      padding: 10px 20px 14px;
      border-top: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    @media (max-width: 640px) {
      .dialog-header {
        padding: 12px 14px;
      }

      .dialog-content {
        padding: 12px 14px !important;
      }

      .field-name,
      .field-code,
      .field-branch,
      .field-desc,
      .search-field {
        flex: 1 1 100%;
        min-width: 100%;
      }

      .form-actions {
        width: 100%;
        justify-content: flex-end;
      }
    }
  `]
})
export class DepartmentMasterDialogComponent implements OnInit, OnDestroy {
  deptForm!: FormGroup;
  searchControl = new FormControl('');
  departments: StaffDepartmentDto[] = [];
  filteredDepartments: StaffDepartmentDto[] = [];
  branches: BranchDto[] = [];
  editingDeptId: string | null = null;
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
    private dialogRef: MatDialogRef<DepartmentMasterDialogComponent, DepartmentMasterDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data?: DepartmentMasterDialogData
  ) {}

  ngOnInit(): void {
    const activeBranch = this.authService.selectedBranchId() || null;
    this.deptForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(120)]],
      code: ['', [Validators.maxLength(40)]],
      description: ['', [Validators.maxLength(300)]],
      branchId: [activeBranch],
      isActive: [true]
    });

    this.subs.add(
      this.searchControl.valueChanges.subscribe(() => this.applyFilter())
    );

    this.branchService.getBranches().subscribe({
      next: (list) => {
        this.branches = list || [];
        this.cdr.markForCheck();
      },
      error: () => {}
    });

    this.loadDepartments();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  loadDepartments(): void {
    this.loading = true;
    let params = new HttpParams().set('includeInactive', 'true');
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<StaffDepartmentDto[]>(`${API_BASE}/teachers/departments`, { params }).subscribe({
      next: (list) => {
        this.departments = list || [];
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Load Failed', err?.error?.message || 'Unable to load departments.', 'danger');
      }
    });
  }

  applyFilter(): void {
    const q = (this.searchControl.value || '').trim().toLowerCase();
    if (!q) {
      this.filteredDepartments = [...this.departments];
      return;
    }
    this.filteredDepartments = this.departments.filter(d =>
      d.name.toLowerCase().includes(q) ||
      (d.code && d.code.toLowerCase().includes(q)) ||
      (d.branchName && d.branchName.toLowerCase().includes(q)) ||
      (d.description && d.description.toLowerCase().includes(q))
    );
  }

  saveDepartment(): void {
    if (this.deptForm.invalid) {
      this.deptForm.markAllAsTouched();
      return;
    }

    const raw = this.deptForm.value;
    const payload = {
      name: (raw.name || '').trim(),
      code: raw.code?.trim() || null,
      description: raw.description?.trim() || null,
      branchId: raw.branchId || null,
      isActive: raw.isActive !== false
    };

    this.loading = true;
    const request$ = this.editingDeptId
      ? this.http.put<StaffDepartmentDto>(`${API_BASE}/teachers/departments/${this.editingDeptId}`, payload)
      : this.http.post<StaffDepartmentDto>(`${API_BASE}/teachers/departments`, payload);

    request$.subscribe({
      next: () => {
        this.hasChanges = true;
        this.resetForm();
        this.loadDepartments();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Failed to save department.', 'danger');
      }
    });
  }

  startEdit(dept: StaffDepartmentDto): void {
    this.editingDeptId = dept.id;
    this.deptForm.patchValue({
      name: dept.name,
      code: dept.code || '',
      description: dept.description || '',
      branchId: dept.branchId || null,
      isActive: dept.isActive
    });
  }

  resetForm(): void {
    this.editingDeptId = null;
    this.deptForm.reset({
      name: '',
      code: '',
      description: '',
      branchId: this.authService.selectedBranchId() || null,
      isActive: true
    });
  }

  toggleStatus(dept: StaffDepartmentDto): void {
    this.loading = true;
    const payload = {
      name: dept.name,
      code: dept.code || null,
      description: dept.description || null,
      branchId: dept.branchId || null,
      isActive: !dept.isActive
    };

    this.http.put<StaffDepartmentDto>(`${API_BASE}/teachers/departments/${dept.id}`, payload).subscribe({
      next: () => {
        this.hasChanges = true;
        this.loadDepartments();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Update Failed', err?.error?.message || 'Unable to change status.', 'danger');
      }
    });
  }

  deleteDepartment(dept: StaffDepartmentDto): void {
    this.confirmDialog.danger(
      'Delete Department',
      `Are you sure you want to delete "${dept.name}"?`,
      'Delete'
    ).subscribe((confirmed) => {
      if (!confirmed) return;
      this.loading = true;
      this.http.delete<{ message: string }>(`${API_BASE}/teachers/departments/${dept.id}`).subscribe({
        next: () => {
          this.hasChanges = true;
          if (this.editingDeptId === dept.id) this.resetForm();
          this.loadDepartments();
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Delete Blocked', err?.error?.message || 'Cannot delete this department.', 'warning');
        }
      });
    });
  }

  selectDepartment(dept: StaffDepartmentDto): void {
    this.dialogRef.close({
      changed: this.hasChanges,
      selectedDepartmentName: dept.name
    });
  }

  closeDialog(): void {
    this.dialogRef.close({ changed: this.hasChanges });
  }
}
