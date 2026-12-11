import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-quick-add-teacher-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="dialog-header">
      <div class="dialog-title">
        <div class="dialog-icon"><mat-icon>person_add</mat-icon></div>
        <div>
          <h2>Add Subject Teacher</h2>
          <p>Create a teaching staff profile and assign it immediately.</p>
        </div>
      </div>
      <button type="button" mat-icon-button (click)="close()" aria-label="Close">
        <mat-icon>close</mat-icon>
      </button>
    </div>

    <form [formGroup]="form" (ngSubmit)="save()">
      <div class="dialog-content">
        <div class="smart-banner">
          <mat-icon>auto_awesome</mat-icon>
          <div>
            <strong>Smart teacher setup</strong>
            <span>Teaching code, phone validation and duplicate protection are active.</span>
          </div>
        </div>

        @if (errorMessage) {
          <div class="error-banner">
            <mat-icon>error_outline</mat-icon>
            <span>{{ errorMessage }}</span>
          </div>
        }

        <div class="form-grid">
          <mat-form-field appearance="outline">
            <mat-label>Employee Code *</mat-label>
            <input matInput formControlName="employeeCode" readonly>
            @if (codeLoading) {
              <mat-spinner matSuffix diameter="16"></mat-spinner>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Full Name *</mat-label>
            <input matInput formControlName="fullName" autocomplete="name">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Department</mat-label>
            <input matInput formControlName="department">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Designation</mat-label>
            <input matInput formControlName="designation">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Phone Number *</mat-label>
            <input matInput formControlName="phoneNumber" maxlength="12" autocomplete="tel">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>WhatsApp Number</mat-label>
            <input matInput formControlName="whatsAppPhone" maxlength="12">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Email</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="email">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Gender *</mat-label>
            <mat-select formControlName="gender">
              <mat-option value="Male">Male</mat-option>
              <mat-option value="Female">Female</mat-option>
              <mat-option value="Other">Other</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Qualification</mat-label>
            <input matInput formControlName="qualification">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Specialization</mat-label>
            <input matInput formControlName="specialization">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Joining Date *</mat-label>
            <input matInput type="date" formControlName="joiningDate">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Experience (Years)</mat-label>
            <input matInput type="number" min="0" formControlName="experienceYears">
          </mat-form-field>
        </div>
      </div>

      <div class="dialog-actions">
        <button type="button" matButton="filled" class="cancel-btn" (click)="close()">Cancel</button>
        <button type="submit" matButton="filled" class="save-btn" [disabled]="form.invalid || saving || codeLoading">
          @if (saving) {
            <mat-spinner diameter="18"></mat-spinner>
          } @else {
            <mat-icon>person_add</mat-icon>
          }
          {{ saving ? 'Adding...' : 'Add Teacher' }}
        </button>
      </div>
    </form>
  `,
  styles: [`
    :host { display: block; }
    .dialog-header {
      display:flex; align-items:center; justify-content:space-between; gap:16px;
      padding:16px 20px; background:linear-gradient(135deg,#eff6ff 0%,#dbeafe 100%);
      border-bottom:1px solid #bfdbfe;
    }
    .dialog-title { display:flex; align-items:center; gap:12px; min-width:0; }
    .dialog-icon {
      width:42px; height:42px; display:grid; place-items:center; flex-shrink:0;
      border-radius:10px; background:#2563eb; color:#fff;
      box-shadow:0 4px 6px -1px rgba(37,99,235,.25);
    }
    .dialog-title h2 { margin:0; color:#1e3a8a; font-size:1.15rem; font-weight:700; }
    .dialog-title p { margin:3px 0 0; color:#3b82f6; font-size:.78rem; }
    .dialog-header button { color:#64748b; }
    form { display:flex; flex-direction:column; max-height:calc(100dvh - 120px); }
    .dialog-content { padding:18px 20px; overflow-y:auto; }
    .smart-banner, .error-banner {
      display:flex; align-items:flex-start; gap:9px; padding:10px 12px;
      border-radius:10px; margin-bottom:14px;
    }
    .smart-banner { background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; }
    .smart-banner mat-icon { color:#2563eb; }
    .smart-banner div { display:flex; flex-direction:column; }
    .smart-banner strong { font-size:.82rem; }
    .smart-banner span { color:#64748b; font-size:.74rem; margin-top:2px; }
    .error-banner { background:#fff1f2; border:1px solid #fecdd3; color:#be123c; }
    .error-banner mat-icon { font-size:19px; width:19px; height:19px; }
    .form-grid {
      display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px 14px;
    }
    mat-form-field { width:100%; }
    .dialog-actions {
      display:flex; justify-content:flex-end; gap:10px; flex-shrink:0;
      padding:14px 20px; border-top:1px solid #e2e8f0; background:#fff;
    }
    .cancel-btn { background:#f1f5f9 !important; color:#475569 !important; }
    .save-btn {
      background:#2563eb !important; color:#fff !important;
      display:inline-flex; align-items:center; gap:6px;
    }
    @media (max-width:640px) {
      .dialog-header { padding:14px 16px; }
      .dialog-title p { display:none; }
      form { max-height:calc(100dvh - 72px); }
      .dialog-content { padding:14px 16px; }
      .form-grid { grid-template-columns:1fr; gap:8px; }
      .dialog-actions { padding:12px 16px; }
      .dialog-actions button { flex:1; }
    }
  `]
})
export class QuickAddTeacherDialogComponent implements OnInit {
  form: FormGroup;
  codeLoading = false;
  saving = false;
  errorMessage = '';

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private dialogRef: MatDialogRef<QuickAddTeacherDialogComponent>
  ) {
    const today = new Date().toISOString().split('T')[0];
    this.form = this.fb.group({
      staffType: ['Teaching'],
      employeeCode: ['', Validators.required],
      fullName: ['', Validators.required],
      department: [''],
      designation: [''],
      employmentType: ['Permanent'],
      gender: ['Male', Validators.required],
      qualification: [''],
      specialization: [''],
      experienceYears: [0, Validators.min(0)],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^[0-9]{10,12}$/)]],
      whatsAppPhone: ['', Validators.pattern(/^[0-9]{10,12}$/)],
      email: ['', Validators.email],
      joiningDate: [today, Validators.required]
    });
  }

  ngOnInit(): void {
    this.generateEmployeeCode();
  }

  generateEmployeeCode(): void {
    this.codeLoading = true;
    this.http.get<{ code: string }>(
      `${environment.apiUrl}/teachers/next-employee-code?staffType=Teaching`
    ).subscribe({
      next: result => {
        this.form.patchValue({ employeeCode: result.code });
        this.codeLoading = false;
      },
      error: error => {
        this.codeLoading = false;
        this.errorMessage = error?.error?.message || 'Employee code could not be generated.';
      }
    });
  }

  save(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    this.errorMessage = '';

    const value = this.form.getRawValue();
    this.http.post<any>(`${environment.apiUrl}/teachers`, value).subscribe({
      next: teacher => {
        this.saving = false;
        this.dialogRef.close(teacher);
      },
      error: error => {
        this.saving = false;
        this.errorMessage = error?.error?.message || 'Teacher could not be added.';
      }
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
