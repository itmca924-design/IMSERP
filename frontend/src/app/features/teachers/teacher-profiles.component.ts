import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { HttpClient, HttpBackend, HttpParams } from '@angular/common/http';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDividerModule } from '@angular/material/divider';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { API_BASE, StaffClassificationDto, StaffDepartmentDto, StaffDesignationDto, TeacherDto, TeacherLeaveBalancesSummaryDto } from './teacher.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { TeacherIdCardDialogComponent } from './teacher-id-card-dialog.component';
import { TeacherDocumentsDialogComponent } from './teacher-documents-dialog.component';
import { DepartmentMasterDialogComponent, DepartmentMasterDialogResult } from './department-master-dialog.component';
import { StaffClassificationMasterDialogComponent, StaffClassificationMasterDialogResult } from './staff-classification-master-dialog.component';
import { StaffDesignationMasterDialogComponent, StaffDesignationMasterDialogResult } from './staff-designation-master-dialog.component';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { AuthService } from '../../core/services/auth.service';
import { LocationService, PostOfficeItem } from '../../core/services/location.service';
import { MapAddressPickerDialogComponent, MapPickedAddress } from '../../shared/components/smart-address/map-address-picker-dialog.component';
import { UppercaseAutocorrectDirective } from '../../shared/directives/uppercase-autocorrect.directive';
import { environment } from '../../../environments/environment';

const RBI_BANK_RULES: Record<string, { name: string; lengths: number[]; short: string }> = {
  SBIN: { name: 'State Bank of India (SBI)', lengths: [11, 17], short: 'SBI' },
  HDFC: { name: 'HDFC Bank', lengths: [14], short: 'HDFC' },
  ICIC: { name: 'ICICI Bank', lengths: [12], short: 'ICICI' },
  PUNB: { name: 'Punjab National Bank (PNB)', lengths: [16], short: 'PNB' },
  BARB: { name: 'Bank of Baroda', lengths: [14], short: 'BOB' },
  UTIB: { name: 'Axis Bank', lengths: [15], short: 'Axis' },
  CNRB: { name: 'Canara Bank', lengths: [13, 12, 16], short: 'Canara' },
  UBIN: { name: 'Union Bank of India', lengths: [15], short: 'Union Bank' },
  KKBK: { name: 'Kotak Mahindra Bank', lengths: [10, 14], short: 'Kotak' },
  INDB: { name: 'IndusInd Bank', lengths: [12], short: 'IndusInd' },
  BKID: { name: 'Bank of India', lengths: [15], short: 'BOI' },
  IDIB: { name: 'Indian Bank', lengths: [9, 10, 11, 12, 17], short: 'Indian Bank' },
  CBIN: { name: 'Central Bank of India', lengths: [10], short: 'CBI' },
  IBKL: { name: 'IDBI Bank', lengths: [12, 13, 14, 16], short: 'IDBI' },
  YESB: { name: 'Yes Bank', lengths: [15], short: 'Yes Bank' },
  FDRL: { name: 'Federal Bank', lengths: [14], short: 'Federal' },
  IOBA: { name: 'Indian Overseas Bank', lengths: [15], short: 'IOB' },
  MAHB: { name: 'Bank of Maharashtra', lengths: [11], short: 'BOM' },
  UCBA: { name: 'UCO Bank', lengths: [14], short: 'UCO' },
  PSIB: { name: 'Punjab & Sind Bank', lengths: [14], short: 'PSB' },
  AIRP: { name: 'Airtel Payments Bank', lengths: [10], short: 'Airtel PB' },
  PYTM: { name: 'Paytm Payments Bank', lengths: [12], short: 'Paytm PB' },
  IPOS: { name: 'India Post Payments Bank', lengths: [12], short: 'IPPB' },
  DBSS: { name: 'DBS Bank India', lengths: [12, 14], short: 'DBS' },
  IDFB: { name: 'IDFC FIRST Bank', lengths: [11], short: 'IDFC' },
  SIBL: { name: 'South Indian Bank', lengths: [16], short: 'SIB' },
  KARB: { name: 'Karnataka Bank', lengths: [16], short: 'Karnataka Bank' },
  KVBL: { name: 'Karur Vysya Bank', lengths: [16], short: 'KVB' }
};

@Component({
  selector: 'app-teacher-profiles',
  standalone: true,
  imports: [
    CommonModule, FormsModule, ReactiveFormsModule, RouterModule,
    MatCardModule, MatButtonModule, MatIconModule, MatInputModule,
    MatFormFieldModule, MatSelectModule, MatAutocompleteModule, MatProgressBarModule,
    MatProgressSpinnerModule, MatTooltipModule, MatDividerModule, MatDialogModule,
    UppercaseAutocorrectDirective
  ],
  template: `
<div class="page-container">
  <div class="page-header">
    <div class="header-titles">
      <h1 class="page-title"><mat-icon>groups</mat-icon> Staff &amp; Faculty Profiles</h1>
      <p class="page-subtitle">Manage complete faculty and administrative staff directory — add, update, and monitor credentials.</p>
    </div>
    <div class="header-actions-row">
      <a matButton="filled" [routerLink]="['/teachers/copilot']" style="background: linear-gradient(135deg, #2563eb 0%, #7c3aed 100%); color: #fff; font-weight: 600; text-decoration: none; border-radius: 8px;">
        <mat-icon style="color: #fff;">auto_awesome</mat-icon> AI Copilot Studio
      </a>
      @if (!showForm && canManageStaff && teachers.length > 0) {
        <button color="primary" (click)="openBulkIdCards()" matButton="filled">
          <mat-icon>badge</mat-icon> Staff ID Cards
        </button>
      }
      @if (!showForm && canManageStaff && teachers.length > 0) {
        <a matButton="filled" color="warn" [routerLink]="['/teachers/fnf']">
          <mat-icon>exit_to_app</mat-icon> Exit &amp; FNF
        </a>
      }
      @if (!showForm && canCreateStaff) {
        <button color="primary" (click)="openAddForm()" matButton="filled">
          <mat-icon>person_add</mat-icon> Add Staff / Teacher
        </button>
      }
    </div>
  </div>

  @if (loading) {
    <mat-progress-bar mode="indeterminate"></mat-progress-bar>
  }

  <!-- ── ADD / EDIT FORM ── -->
  @if (showForm) {
    <mat-card class="form-card mat-elevation-z3">
      <div class="form-header">
        <h2><mat-icon color="primary">{{editingId ? 'edit' : 'person_add'}}</mat-icon>
        {{editingId ? 'Edit Staff / Faculty Details' : 'Add New Staff / Faculty Member'}}
      </h2>
      <button (click)="cancelForm()" mat-icon-button><mat-icon>close</mat-icon></button>
    </div>
    <form [formGroup]="teacherForm" (ngSubmit)="saveTeacher()">
      <div class="form-grid">
        <!-- ── SECTION 1: ROLE, CLASSIFICATION & EMPLOYMENT ── -->
        <div class="form-section-title">
          <mat-icon>badge</mat-icon>
          <span>Staff Classification &amp; Employment Details (पद, श्रेणी एवं रोजगार विवरण)</span>
        </div>
        <!-- Classification (dynamically populated from Staff Classification Master DB) -->
        <mat-form-field appearance="outline">
          <mat-label>Staff Classification *</mat-label>
          <mat-select formControlName="classificationId" (selectionChange)="onClassificationChange($event.value)" placeholder="Select classification">
            @for (cls of classificationList; track cls.id) {
              <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
            }
          </mat-select>
          <button type="button" mat-icon-button matSuffix
                  (mousedown)="$event.stopPropagation()"
                  (click)="openClassificationMasterDialog($event)"
                  matTooltip="Manage Staff Classifications (Add / Edit / Delete)"
                  aria-label="Manage Staff Classifications"
                  style="color:#2563eb;">
            <mat-icon style="font-size:20px;">add_circle</mat-icon>
          </button>
          <mat-hint>Select from list or click + to manage</mat-hint>
        </mat-form-field>
        <!-- Employee Code – Auto Generated (Approach 1: Category Specific) -->
        <mat-form-field appearance="outline">
          <mat-label>Employee Code *</mat-label>
          <input matInput formControlName="employeeCode" [readonly]="editingId || !allowManualCode" [class.readonly-field]="editingId || !allowManualCode">
          @if (!editingId && !codeLoading) {
            <button matSuffix type="button"
              (click)="toggleCustomCode()"
              [matTooltip]="allowManualCode ? 'Reset to category auto-code' : 'Click to enter custom code'" mat-icon-button>
              <mat-icon style="font-size:18px;color:#2563eb">{{allowManualCode ? 'autorenew' : 'edit'}}</mat-icon>
            </button>
          }
          @if (editingId) {
            <mat-icon matSuffix matTooltip="Employee code cannot be changed after creation" style="color:#64748b;font-size:16px">lock</mat-icon>
          }
          @if (codeLoading) {
            <mat-spinner matSuffix diameter="16"></mat-spinner>
          }
          @if (!editingId && !allowManualCode) {
            <mat-hint>Auto-generated series</mat-hint>
          }
          @if (!editingId && allowManualCode) {
            <mat-hint style="color:#2563eb;font-weight:600">Custom code mode</mat-hint>
          }
          @if (editingId) {
            <mat-hint>Locked: permanent employee ID</mat-hint>
          }
        </mat-form-field>
        <!-- Full Name -->
        <mat-form-field appearance="outline">
          <mat-label>Full Name *</mat-label>
          <input matInput formControlName="fullName" [appUppercaseAutocorrect]="'title-name'" placeholder="e.g. Ramesh Kumar Sharma">
        </mat-form-field>
        <!-- Department (dynamically populated from Department Master DB) -->
        <mat-form-field appearance="outline">
          <mat-label>Department *</mat-label>
          <input matInput formControlName="department" [appUppercaseAutocorrect]="'english-text'" [matAutocomplete]="deptAuto" placeholder="Select or enter department">
          <button type="button" mat-icon-button matSuffix
                  (mousedown)="$event.stopPropagation()"
                  (click)="openDepartmentMasterDialog($event)"
                  matTooltip="Manage Departments (Add / Edit / Delete)"
                  aria-label="Manage Departments"
                  style="color:#2563eb;">
            <mat-icon style="font-size:20px;">add_circle</mat-icon>
          </button>
          <mat-autocomplete #deptAuto="matAutocomplete">
            @for (d of filteredDepartments; track d) {
              <mat-option [value]="d">{{ d }}</mat-option>
            }
          </mat-autocomplete>
          <mat-hint>Select from list or click + to manage</mat-hint>
        </mat-form-field>
        <!-- Designation (dynamically populated from Designation Master DB) -->
        <mat-form-field appearance="outline">
          <mat-label>Designation *</mat-label>
          <mat-select formControlName="designation" placeholder="Select designation">
            @for (des of designationOptions; track des) {
              <mat-option [value]="des">{{ des }}</mat-option>
            }
          </mat-select>
          <button type="button" mat-icon-button matSuffix
                  (mousedown)="$event.stopPropagation()"
                  (click)="openDesignationMasterDialog($event)"
                  matTooltip="Manage Designations (Add / Edit / Delete)"
                  aria-label="Manage Designations"
                  style="color:#2563eb;">
            <mat-icon style="font-size:20px;">add_circle</mat-icon>
          </button>
          <mat-hint>Select from list or click + to manage</mat-hint>
        </mat-form-field>
        <!-- Employment Type -->
        <mat-form-field appearance="outline">
          <mat-label>Employment Type</mat-label>
          <mat-select formControlName="employmentType">
            <mat-option value="Permanent">Permanent (Regular)</mat-option>
            <mat-option value="Probation">On Probation</mat-option>
            <mat-option value="Contractual">Contractual</mat-option>
            <mat-option value="Visiting">Visiting / Guest Faculty</mat-option>
            <mat-option value="Part-Time">Part-Time</mat-option>
          </mat-select>
        </mat-form-field>
        <!-- Joining Date with range validation -->
        <mat-form-field appearance="outline">
          <mat-label>Joining Date *</mat-label>
          <input matInput type="date" formControlName="joiningDate" [min]="minDoj" [max]="maxDoj" (change)="validateDateRanges()">
          <mat-hint>Official date of joining</mat-hint>
          @if (teacherForm.get('joiningDate')?.hasError('beforeAdult')) {
            <mat-error>Cannot be before 18th birthday</mat-error>
          }
          @if (teacherForm.get('joiningDate')?.hasError('futureTooFar')) {
            <mat-error>Cannot exceed 90 days in future</mat-error>
          }
        </mat-form-field>
        <!-- Biometric User ID -->
        <mat-form-field appearance="outline">
          <mat-label>Biometric Machine Punch ID</mat-label>
          <input matInput formControlName="biometricUserId" [readonly]="true" [class.readonly-field]="true" placeholder="Managed in Biometric Devices">
          <mat-icon matSuffix matTooltip="Biometric punch ID is configured in Biometric Devices and cannot be changed here" style="color:#64748b;font-size:16px">lock</mat-icon>
          <mat-hint>Locked: permanent biometric ID</mat-hint>
        </mat-form-field>
        <!-- ── SECTION 2: PERSONAL & CONTACT DETAILS ── -->
        <div class="form-section-title">
          <mat-icon>person</mat-icon>
          <span>Personal, Contact &amp; Qualification Details (व्यक्तिगत एवं संपर्क विवरण)</span>
        </div>
        <mat-form-field appearance="outline">
          <mat-label>Father's / Spouse's Name</mat-label>
          <input matInput formControlName="fatherName" [appUppercaseAutocorrect]="'title-name'">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Gender *</mat-label>
          <mat-select formControlName="gender">
            <mat-option value="Male">Male</mat-option>
            <mat-option value="Female">Female</mat-option>
            <mat-option value="Other">Other</mat-option>
          </mat-select>
        </mat-form-field>
        <!-- Date of Birth with range validation -->
        <mat-form-field appearance="outline">
          <mat-label>Date of Birth</mat-label>
          <input matInput type="date" formControlName="dateOfBirth" [min]="minDob" [max]="maxDob" (change)="validateDateRanges()">
          <mat-hint>Min age 18 years</mat-hint>
          @if (teacherForm.get('dateOfBirth')?.hasError('underage')) {
            <mat-error>Staff must be at least 18 years old</mat-error>
          }
          @if (teacherForm.get('dateOfBirth')?.hasError('tooOld')) {
            <mat-error>Please enter a valid DOB</mat-error>
          }
        </mat-form-field>
        <!-- Blood Group -->
        <mat-form-field appearance="outline">
          <mat-label>Blood Group</mat-label>
          <mat-select formControlName="bloodGroup">
            <mat-option value="">-- Not Specified --</mat-option>
            <mat-option value="A+">A+</mat-option>
            <mat-option value="A-">A-</mat-option>
            <mat-option value="B+">B+</mat-option>
            <mat-option value="B-">B-</mat-option>
            <mat-option value="O+">O+</mat-option>
            <mat-option value="O-">O-</mat-option>
            <mat-option value="AB+">AB+</mat-option>
            <mat-option value="AB-">AB-</mat-option>
          </mat-select>
          <mat-hint>For Staff ID Card</mat-hint>
        </mat-form-field>
        <!-- Phone with inline duplicate check -->
        <div class="field-with-hint">
          <mat-form-field appearance="outline" style="width:100%">
            <mat-label>Primary Phone Number *</mat-label>
            <input matInput formControlName="phoneNumber" maxlength="12" (blur)="checkDuplicate('phone')">
            @if (phoneDupChecking) {
              <mat-icon matSuffix style="font-size:16px">hourglass_empty</mat-icon>
            }
            @if (!phoneDupChecking && phoneDuplicate) {
              <mat-icon matSuffix color="warn" style="font-size:16px">warning</mat-icon>
            }
            @if (!phoneDupChecking && !phoneDuplicate && teacherForm.get('phoneNumber')?.value) {
              <mat-icon matSuffix
              style="font-size:16px;color:#2e7d32">check_circle</mat-icon>
            }
            <mat-hint>10-digit mobile number</mat-hint>
          </mat-form-field>
          @if (phoneDuplicate) {
            <div class="dup-warning">
              <mat-icon>warning</mat-icon>Phone number already taken!
            </div>
          }
        </div>
        <!-- WhatsApp with inline duplicate check & copy button -->
        <div class="field-with-hint">
          <mat-form-field appearance="outline" style="width:100%">
            <mat-label>WhatsApp Number</mat-label>
            <input matInput formControlName="whatsAppPhone" maxlength="12" (blur)="checkDuplicate('whatsApp')">
            <div matSuffix class="suffix-group">
              <button type="button" (click)="copyPhoneToWhatsApp()" matTooltip="Same as Phone Number" class="copy-suffix-btn" mat-icon-button>
                <mat-icon>content_copy</mat-icon>
              </button>
              @if (whatsAppDupChecking) {
                <mat-icon class="status-suffix-icon">hourglass_empty</mat-icon>
              }
              @if (!whatsAppDupChecking && whatsAppDuplicate) {
                <mat-icon color="warn" class="status-suffix-icon">warning</mat-icon>
              }
              @if (!whatsAppDupChecking && !whatsAppDuplicate && teacherForm.get('whatsAppPhone')?.value) {
                <mat-icon
                class="status-suffix-icon check-icon">check_circle</mat-icon>
              }
            </div>
            <mat-hint>WhatsApp payslip &amp; updates</mat-hint>
          </mat-form-field>
          @if (whatsAppDuplicate) {
            <div class="dup-warning">
              <mat-icon>warning</mat-icon> WhatsApp Number already taken!
            </div>
          }
        </div>
        <!-- Email with inline duplicate check -->
        <div class="field-with-hint">
          <mat-form-field appearance="outline" style="width:100%">
            <mat-label>Email Address</mat-label>
            <input matInput type="email" formControlName="email" [appUppercaseAutocorrect]="'email'" (blur)="checkDuplicate('email')">
            @if (emailDupChecking) {
              <mat-icon matSuffix style="font-size:16px">hourglass_empty</mat-icon>
            }
            @if (!emailDupChecking && emailDuplicate) {
              <mat-icon matSuffix color="warn" style="font-size:16px">warning</mat-icon>
            }
            @if (!emailDupChecking && !emailDuplicate && teacherForm.get('email')?.value) {
              <mat-icon matSuffix
              style="font-size:16px;color:#2e7d32">check_circle</mat-icon>
            }
            <mat-hint>Official or personal email</mat-hint>
          </mat-form-field>
          @if (emailDuplicate) {
            <div class="dup-warning">
              <mat-icon>warning</mat-icon> Yeh Email ID pehle se registered hai!
            </div>
          }
        </div>
        <mat-form-field appearance="outline">
          <mat-label>Emergency Contact Person</mat-label>
          <input matInput formControlName="emergencyContactName" [appUppercaseAutocorrect]="'title-name'" placeholder="e.g. Suman Sharma (Spouse)">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Emergency Contact Phone</mat-label>
          <input matInput formControlName="emergencyContactPhone" maxlength="12" placeholder="e.g. 9811223344">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Qualification</mat-label>
          <input matInput formControlName="qualification" [appUppercaseAutocorrect]="'english-text'" placeholder="e.g. M.Sc, B.Ed, M.Tech, MBA, Graduate">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Subject Specialization</mat-label>
          <input matInput formControlName="specialization" [appUppercaseAutocorrect]="'english-text'" placeholder="Physics, Mathematics, Accounts...">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Total Experience (Years)</mat-label>
          <input matInput type="number" formControlName="experienceYears" min="0">
        </mat-form-field>
        <div class="address-picker-field-wrap full-width">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Residential Address</mat-label>
            <input matInput formControlName="address" [appUppercaseAutocorrect]="'english-text'" placeholder="Enter address or 6-digit PIN code (or pick on Google Map)">
            <button
              matSuffix
              type="button"
              class="map-pin-inline-btn"
              (click)="openAddressMapPicker($event)"
              matTooltip="Open interactive Google Map & PIN Code Address Picker">
              <mat-icon>add_location_alt</mat-icon>
              <span>Map / PIN</span>
            </button>
            <mat-hint>Type a 6-digit PIN code for quick village fill, or click <strong>Map / PIN</strong> to pick on map</mat-hint>
          </mat-form-field>

          @if (pinQuickVillages.length > 0 && activeQuickPin) {
            <div class="pin-quick-bar">
              <div class="pq-head">
                <div class="pq-title-left">
                  <mat-icon>local_post_office</mat-icon>
                  <span>PIN <strong>{{ activeQuickPin }}</strong> ({{ pinQuickMeta }}) — Click village/area to auto-fill:</span>
                </div>
                <button type="button" class="pq-clear-btn" (click)="clearPinQuickBar()" aria-label="Hide PIN suggestions">
                  <mat-icon>close</mat-icon>
                </button>
              </div>
              <div class="pq-chips">
                @for (po of pinQuickVillages; track po.name) {
                  <button type="button" class="pq-chip" (click)="applyQuickPinVillage(po)">
                    <mat-icon>location_on</mat-icon>
                    <span>{{ po.name }}</span>
                  </button>
                }
              </div>
            </div>
          }
        </div>
        <!-- ── SECTION 3: BANK DETAILS & TAX / PAYROLL IDENTIFIERS ── -->
        <div class="form-section-title">
          <mat-icon>account_balance</mat-icon>
          <span>Bank &amp; Statutory Details (बैंक खाता व वेतन विवरण — For Salary &amp; Payroll)</span>
        </div>
        <!-- Bank Name with smooth Material autocomplete -->
        <mat-form-field appearance="outline">
          <mat-label>Bank Name</mat-label>
          <input matInput formControlName="bankName" [appUppercaseAutocorrect]="'english-text'" [matAutocomplete]="bankAuto" placeholder="e.g. State Bank of India, HDFC Bank">
          <mat-icon matSuffix style="color:#64748b;font-size:18px;width:18px;height:18px;margin-right:8px;">account_balance</mat-icon>
          <mat-autocomplete #bankAuto="matAutocomplete">
            @for (b of filteredBanks; track b) {
              <mat-option [value]="b">{{ b }}</mat-option>
            }
          </mat-autocomplete>
          <mat-hint>Select, type, or auto-fill via IFSC</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Bank Account Number</mat-label>
          <input matInput formControlName="bankAccountNumber" inputmode="numeric" maxlength="18" (input)="onBankAccountInput($event)" placeholder="e.g. 302918239401">
          @if (isBankAccountValidFormat) {
            <mat-icon matSuffix style="color:#16a34a;font-size:18px;width:18px;height:18px;margin-right:8px;" matTooltip="Valid account number format">check_circle</mat-icon>
          } @else if (teacherForm.get('bankAccountNumber')?.invalid && (teacherForm.get('bankAccountNumber')?.dirty || teacherForm.get('bankAccountNumber')?.touched)) {
            <mat-icon matSuffix style="color:#dc2626;font-size:18px;width:18px;height:18px;margin-right:8px;">error</mat-icon>
          }
          <mat-hint [style.color]="bankAccountHintColor">{{ bankAccountStatusHint }}</mat-hint>
          @if (teacherForm.get('bankAccountNumber')?.hasError('invalidAccountLength')) {
            <mat-error>Must be 9–18 numeric digits</mat-error>
          }
          @if (teacherForm.get('bankAccountNumber')?.hasError('dummyAccount')) {
            <mat-error>Invalid repeating or sequential number</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Bank IFSC Code</mat-label>
          <input matInput formControlName="bankIfscCode" [appUppercaseAutocorrect]="'code'" placeholder="e.g. SBIN0001234" maxlength="11">
          @if (ifscChecking) {
            <mat-spinner matSuffix diameter="16" style="margin-right:8px;"></mat-spinner>
          } @else if (ifscVerified) {
            <mat-icon matSuffix style="color:#16a34a;font-size:18px;width:18px;height:18px;margin-right:8px;" matTooltip="Verified in RBI IFSC directory">verified</mat-icon>
          }
          <mat-hint [style.color]="ifscVerified ? '#15803d' : ''">{{ ifscBranchInfo || '11-character IFSC (auto-fills bank)' }}</mat-hint>
          @if (teacherForm.get('bankIfscCode')?.hasError('pattern')) {
            <mat-error>Invalid IFSC format (e.g. SBIN0001234)</mat-error>
          }
          @if (teacherForm.get('bankIfscCode')?.hasError('ifscNotFound')) {
            <mat-error>IFSC code not found in RBI directory</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Bank Account Holder Name</mat-label>
          <input matInput formControlName="bankAccountHolder" [appUppercaseAutocorrect]="'title-name'" (input)="onBankHolderManualInput()" placeholder="Name as per bank passbook">
          @if (teacherForm.get('fullName')?.value?.trim() && teacherForm.get('bankAccountHolder')?.value?.trim() !== teacherForm.get('fullName')?.value?.trim()) {
            <button type="button" mat-icon-button matSuffix
                    (mousedown)="$event.stopPropagation()"
                    (click)="syncHolderFromStaffName($event)"
                    matTooltip="Copy Staff Full Name"
                    aria-label="Copy Staff Full Name"
                    style="color:#2563eb;">
              <mat-icon style="font-size:18px;">person_add</mat-icon>
            </button>
          }
          <mat-hint>{{ holderAutoFilled ? 'Auto-filled from Staff Name (verify with passbook)' : 'Name as per bank passbook' }}</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>UPI ID (Salary QR)</mat-label>
          <input matInput formControlName="upiId" placeholder="e.g. name@ybl, name@okicici, 9876543210@sbi">
          <mat-icon matSuffix style="color:#2563eb;font-size:18px;width:18px;height:18px;margin-right:8px;">qr_code_2</mat-icon>
          <mat-hint>Optional: Enables instant 0₹ scan &amp; pay salary QR</mat-hint>
          @if (teacherForm.get('upiId')?.hasError('pattern')) {
            <mat-error>Invalid UPI ID format (e.g. name&#64;bank)</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>PAN Card Number</mat-label>
          <input matInput formControlName="panNumber" [appUppercaseAutocorrect]="'code'" placeholder="e.g. ABCDE1234F" maxlength="10">
          <mat-hint>Required for TDS tax deduction</mat-hint>
          @if (teacherForm.get('panNumber')?.hasError('pattern')) {
            <mat-error>Invalid PAN format (e.g. ABCDE1234F)</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Aadhaar Card Number</mat-label>
          <input matInput formControlName="aadhaarNumber" placeholder="e.g. 123456789012" maxlength="12">
          <mat-hint>12-digit Aadhaar UID</mat-hint>
          @if (teacherForm.get('aadhaarNumber')?.hasError('pattern')) {
            <mat-error>Must be 12 numeric digits</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>PF / UAN Number</mat-label>
          <input matInput formControlName="uanNumber" placeholder="e.g. 100928374650">
          <mat-hint>Required for PF deduction</mat-hint>
        </mat-form-field>
        <!-- Profile Photo Row: URL or File Upload (Clean & Responsive) -->
        <div class="photo-upload-row full-width">
          <div class="photo-preview-box">
            @if (teacherForm.get('photoUrl')?.value && !previewImgError) {
              <img
                [src]="getPhotoUrl($safeNavigationMigration(teacherForm.get('photoUrl')?.value))"
                class="form-avatar-preview"
                (error)="previewImgError = true"
                (load)="previewImgError = false"
                alt="Preview">
            }
            @if (!teacherForm.get('photoUrl')?.value || previewImgError) {
              <div class="form-avatar-placeholder">
                <mat-icon>person</mat-icon>
              </div>
            }
          </div>
          <div class="photo-field-wrapper">
            <mat-form-field appearance="outline" style="width:100%">
              <mat-label>Profile Photo (URL or File)</mat-label>
              <input matInput formControlName="photoUrl" placeholder="Paste image link or choose image file below" (input)="previewImgError = false">
              <mat-icon matPrefix style="color:#64748b;margin-right:6px">photo_camera</mat-icon>
              @if (teacherForm.get('photoUrl')?.value) {
                <button matSuffix type="button" (click)="teacherForm.patchValue({photoUrl: ''})" mat-icon-button>
                  <mat-icon style="font-size:16px">clear</mat-icon>
                </button>
              }
            </mat-form-field>
            <div class="photo-btn-group">
              <input #formFileInput type="file" accept="image/*" (change)="onFileSelected($event)" style="display:none">
              <button type="button" color="primary" class="upload-pic-btn" (click)="formFileInput.click()" matButton="filled">
                <mat-icon>cloud_upload</mat-icon> Upload Photo
              </button>
              <span class="upload-note">Supports JPG, PNG, WebP (Max 2MB)</span>
            </div>
          </div>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" (click)="cancelForm()" matButton="filled" class="app-button-cancel">Cancel</button>
        <button color="primary" type="submit" [disabled]="teacherForm.invalid || saving || hasDuplicates" matButton="filled" [class.app-button-update]="editingId" [class.app-button-save]="!(editingId)">
          @if (saving) {
            <mat-spinner diameter="18" style="display:inline-block;margin-right:6px"></mat-spinner>
          }
          @if (!saving) {
            <mat-icon>save</mat-icon>
          }
          {{saving ? 'Saving...' : (editingId ? 'Update Staff Member' : 'Add Staff Member')}}
        </button>
      </div>
    </form>
  </mat-card>
}

<!-- ── SEARCH & FILTER ── -->
@if (!showForm) {
  <mat-card class="filter-card mat-elevation-z1">
    <div class="filter-heading">
      <div class="filter-title"><mat-icon>filter_list</mat-icon><strong>Staff &amp; Faculty Directory</strong></div>
      <span class="total-count">{{totalCount}} members</span>
    </div>
    <div class="filter-controls">
      <mat-form-field appearance="outline" class="search-field">
        <mat-label>Search staff / faculty members...</mat-label>
        <mat-icon matPrefix>search</mat-icon>
        <input matInput [(ngModel)]="searchTerm" (ngModelChange)="onSearch()" placeholder="Name, code, designation, department...">
        @if (searchTerm) {
          <button matSuffix (click)="searchTerm=''; loadTeachers()" mat-icon-button>
            <mat-icon>clear</mat-icon>
          </button>
        }
      </mat-form-field>
      <mat-form-field appearance="outline" class="staff-filter-field">
        <mat-label>Staff Type</mat-label>
        <mat-select [(ngModel)]="filterStaffType" (ngModelChange)="loadTeachers()">
          <mat-option value="All">All Staff &amp; Faculty</mat-option>
          <mat-option value="Teaching">Teaching Faculty</mat-option>
          <mat-option value="NonTeaching">Non-Teaching Staff</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" class="status-field">
        <mat-label>Status</mat-label>
        <mat-select [(ngModel)]="filterActive" (ngModelChange)="loadTeachers()">
          <mat-option [value]="null">All Status</mat-option>
          <mat-option [value]="true">Active Only</mat-option>
          <mat-option [value]="false">Inactive Only</mat-option>
        </mat-select>
      </mat-form-field>
    </div>
  </mat-card>
}

<!-- ── SELECTED TEACHER PROFILE VIEW ── -->
@if (selectedTeacher && !showForm) {
  <div class="profile-view">
    <mat-card class="profile-card mat-elevation-z3">
      <div class="profile-top">
        <div class="avatar-circle-wrapper">
          <div class="avatar-circle" (click)="selectedTeacher.photoUrl && openPhotoPreview(selectedTeacher.photoUrl, selectedTeacher.fullName)" [style.cursor]="selectedTeacher.photoUrl ? 'pointer' : 'default'" [matTooltip]="selectedTeacher.photoUrl ? 'Click to view full photo' : ''">
            @if (selectedTeacher.photoUrl && !imgLoadErrors[selectedTeacher.id]) {
              <img
                [src]="getPhotoUrl(selectedTeacher.photoUrl)"
                [alt]="selectedTeacher.fullName"
                class="avatar-img"
                (error)="imgLoadErrors[selectedTeacher.id] = true">
            }
            @if (!selectedTeacher.photoUrl || imgLoadErrors[selectedTeacher.id]) {
              <span>
                {{getInitials(selectedTeacher.fullName)}}
              </span>
            }
          </div>
          @if (canEditStaff && selectedTeacher.isActive) {
            <button mat-mini-fab color="primary" class="avatar-quick-upload-btn" (click)="quickAvatarInput.click()" matTooltip="Upload / Update Profile Photo">
              <mat-icon style="font-size:16px;width:16px;height:16px;line-height:16px;">camera_alt</mat-icon>
            </button>
          }
          <input #quickAvatarInput type="file" accept="image/*" (change)="onQuickAvatarSelected($event, selectedTeacher)" style="display:none">
        </div>
        <div class="profile-info">
          <div class="profile-title-row">
            <h2>{{selectedTeacher.fullName}}</h2>
            <div class="badges-row">
              <span class="emp-badge">{{selectedTeacher.employeeCode}}</span>
              <span class="staff-type-pill" [class.non-teach]="!isTeachingStaff(selectedTeacher)">
                <mat-icon>{{ isTeachingStaff(selectedTeacher) ? 'school' : 'badge' }}</mat-icon>
                {{ isTeachingStaff(selectedTeacher) ? 'Faculty' : 'Non-Teaching' }}
              </span>
              <span class="status-chip" [class.active]="selectedTeacher.isActive" [class.inactive]="!selectedTeacher.isActive">
                {{selectedTeacher.isActive ? 'Active' : 'Inactive'}}
              </span>
            </div>
          </div>
          <div class="profile-meta-row">
            @if (isTeachingStaff(selectedTeacher)) {
              <span class="spec-text">
                {{selectedTeacher.specialization || 'Teaching Faculty'}}
              </span>
            }
            @if (!isTeachingStaff(selectedTeacher)) {
              <span class="spec-text non-teach-text">
                <strong>{{selectedTeacher.designation || 'Staff Member'}}</strong>
                @if (selectedTeacher.department) {
                  <span> &bull; {{selectedTeacher.department}}</span>
                }
              </span>
            }
            @if (selectedTeacher.qualification) {
              <span class="qual-badge">&bull; {{selectedTeacher.qualification}}</span>
            }
          </div>
        </div>
        <button (click)="selectedTeacher = null" class="close-profile" matTooltip="Close Profile Card" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>
      <!-- Relieved / Offboarded Faculty Notice Banner -->
      @if (!selectedTeacher.isActive) {
        <div class="relieved-banner">
          <div class="banner-left">
            <div class="lock-icon-box"><mat-icon>verified_user</mat-icon></div>
            <div class="banner-content">
              <span class="banner-title">Staff Member Offboarded &amp; Relieved</span>
              <span class="banner-sub">Full &amp; Final Settlement (FNF) has been finalized. ERP portal login, monthly payroll, and operational allocations are deactivated.</span>
            </div>
          </div>
          <button type="button" matButton="filled" color="primary" class="banner-btn" (click)="openTeacherSubPage('/teachers/fnf', { viewSettlementTeacherId: selectedTeacher.id })">
            <mat-icon>receipt_long</mat-icon> View FNF Statement &amp; Certificate
          </button>
        </div>
      }
      <mat-divider></mat-divider>
      <div class="profile-details-grid">
        <div class="detail-block">
          <span class="block-title"><mat-icon>contact_phone</mat-icon> Contact &amp; Personal</span>
          <div class="detail-row"><mat-icon>phone</mat-icon><span><strong>Phone:</strong> {{selectedTeacher.phoneNumber}}</span></div>
          @if (selectedTeacher.whatsAppPhone) {
            <div class="detail-row"><mat-icon style="color:#25d366">chat</mat-icon><span><strong>WhatsApp:</strong> {{selectedTeacher.whatsAppPhone}}</span></div>
          }
          @if (selectedTeacher.email) {
            <div class="detail-row"><mat-icon>email</mat-icon><span><strong>Email:</strong> {{selectedTeacher.email}}</span></div>
          }
          @if (selectedTeacher.bloodGroup) {
            <div class="detail-row"><mat-icon style="color:#dc2626">water_drop</mat-icon><span><strong>Blood Group:</strong> {{selectedTeacher.bloodGroup}}</span></div>
          }
          @if (selectedTeacher.emergencyContactPhone) {
            <div class="detail-row"><mat-icon>emergency</mat-icon><span><strong>Emergency:</strong> {{selectedTeacher.emergencyContactName}} ({{selectedTeacher.emergencyContactPhone}})</span></div>
          }
          @if (selectedTeacher.address) {
            <div class="detail-row"><mat-icon>location_on</mat-icon><span><strong>Address:</strong> {{selectedTeacher.address}}</span></div>
          }
        </div>
        <div class="detail-block">
          <span class="block-title"><mat-icon>work</mat-icon> Employment &amp; Biometrics</span>
          <div class="detail-row"><mat-icon>badge</mat-icon><span><strong>Employment:</strong> {{selectedTeacher.employmentType || 'Permanent'}}</span></div>
          <div class="detail-row"><mat-icon>calendar_today</mat-icon><span><strong>Joined:</strong> {{selectedTeacher.joiningDate | date:'dd MMM yyyy'}}</span></div>
          <div class="detail-row"><mat-icon>history_edu</mat-icon><span><strong>Experience:</strong> {{selectedTeacher.experienceYears}} years</span></div>
          @if (selectedTeacher.dateOfBirth) {
            <div class="detail-row"><mat-icon>cake</mat-icon><span><strong>DOB:</strong> {{selectedTeacher.dateOfBirth | date:'dd MMM yyyy'}}</span></div>
          }
          @if (selectedTeacher.biometricUserId) {
            <div class="detail-row"><mat-icon>fingerprint</mat-icon><span><strong>Biometric ID:</strong> {{selectedTeacher.biometricUserId}}</span></div>
          }
          @if (isTeachingStaff(selectedTeacher) && selectedTeacher.classTeacherOf) {
            <div class="detail-row"><mat-icon style="color:#d97706">stars</mat-icon><span><strong>Class Teacher:</strong> {{selectedTeacher.classTeacherOf}}</span></div>
          }
          @if (isTeachingStaff(selectedTeacher) && selectedTeacher.assignedClasses && selectedTeacher.assignedClasses.length > 0) {
            <div class="detail-row"><mat-icon style="color:#2563eb">school</mat-icon><span><strong>Assigned Classes:</strong> {{selectedTeacher.assignedClasses.join(', ')}}</span></div>
          }
        </div>
        <!-- Bank & Statutory (Payroll) - Dynamically restricted to Admin/HR or Self -->
        @if (canViewFinancials(selectedTeacher)) {
          <div class="detail-block">
            <span class="block-title"><mat-icon>account_balance</mat-icon> Bank &amp; Statutory (Payroll)</span>
            @if (selectedTeacher.bankName) {
              <div class="detail-row"><mat-icon>account_balance</mat-icon><span><strong>Bank:</strong> {{selectedTeacher.bankName}}</span></div>
            }
            @if (selectedTeacher.bankAccountNumber) {
              <div class="detail-row"><mat-icon>credit_card</mat-icon><span><strong>A/C No:</strong> {{selectedTeacher.bankAccountNumber}}</span></div>
            }
            @if (selectedTeacher.bankIfscCode) {
              <div class="detail-row"><mat-icon>tag</mat-icon><span><strong>IFSC:</strong> {{selectedTeacher.bankIfscCode}}</span></div>
            }
            @if (selectedTeacher.upiId) {
              <div class="detail-row"><mat-icon style="color:#2563eb">qr_code_2</mat-icon><span><strong>UPI ID:</strong> {{selectedTeacher.upiId}}</span></div>
            }
            @if (selectedTeacher.panNumber) {
              <div class="detail-row"><mat-icon>receipt</mat-icon><span><strong>PAN:</strong> {{selectedTeacher.panNumber}}</span></div>
            }
            @if (selectedTeacher.aadhaarNumber) {
              <div class="detail-row"><mat-icon>verified</mat-icon><span><strong>Aadhaar:</strong> {{selectedTeacher.aadhaarNumber}}</span></div>
            }
            @if (selectedTeacher.uanNumber) {
              <div class="detail-row"><mat-icon>savings</mat-icon><span><strong>UAN / PF:</strong> {{selectedTeacher.uanNumber}}</span></div>
            }
            @if (!selectedTeacher.bankAccountNumber && !selectedTeacher.panNumber && !selectedTeacher.upiId) {
              <div class="detail-row no-bank">
                <mat-icon style="color:#94a3b8">info</mat-icon>
                <span style="color:#64748b;font-style:italic">Bank &amp; PAN not configured yet. Click Edit to update.</span>
              </div>
            }
          </div>
        }
        <!-- Privacy Shield for Colleagues (Dynamic) -->
        @if (!canViewFinancials(selectedTeacher)) {
          <div class="detail-block private-block">
            <span class="block-title"><mat-icon>security</mat-icon> Statutory &amp; Payroll Details</span>
            <div class="private-notice">
              <mat-icon>lock</mat-icon>
              <div class="notice-text">
                <strong>Confidential Employee Records</strong>
                <p>Bank accounts, PAN, and payroll statements are private to the staff member &amp; Admin.</p>
              </div>
            </div>
          </div>
        }
      </div>
      <mat-divider></mat-divider>
      <!-- Live Leave Quota Balances Strip -->
      @if (selectedTeacherLeaveBalances && selectedTeacher.isActive) {
        <div class="leave-quota-deck">
          <div class="leave-quota-header">
            <div class="leave-header-left">
              <mat-icon class="leave-deck-icon">account_balance_wallet</mat-icon>
              <div class="leave-header-titles">
                <span class="leave-main-title">Live Leave Balance (उपलब्ध अवकाश कोटा)</span>
                <span class="leave-sub-title">Session entitlement &amp; monthly auto-accrual ledger</span>
              </div>
            </div>
            <a (click)="$event.preventDefault(); openTeacherSubPage('/teachers/leaves', { teacherId: selectedTeacher.id })" href="javascript:void(0)" class="apply-leave-link">
              <mat-icon>event_available</mat-icon> Apply / Manage Leave
            </a>
          </div>
          <div class="leave-chips-grid">
            @for (b of selectedTeacherLeaveBalances.balances; track b) {
              <div class="leave-balance-chip" [class.unpaid]="b.leaveType === 'UnpaidLeave'">
                <div class="chip-label-row">
                  <span class="chip-type-name">
                    {{ b.leaveType === 'CasualLeave' ? 'Casual (CL)' : (b.leaveType === 'SickLeave' ? 'Sick (SL)' : (b.leaveType === 'EarnedLeave' ? 'Earned (EL)' : 'LWP (Unpaid)')) }}
                  </span>
                  <span class="chip-days-badge" [class.zero]="b.availableBalance <= 0 && b.leaveType !== 'UnpaidLeave'">
                    {{ b.leaveType === 'UnpaidLeave' ? 'Unlimited' : (b.availableBalance + ' Left') }}
                  </span>
                </div>
                @if (b.leaveType !== 'UnpaidLeave') {
                  <div class="chip-meta-row">
                    <span>Used: <strong>{{ b.usedDays }}</strong></span>
                    <span>Accrued: <strong>{{ b.accruedToDate }}</strong></span>
                    <span>Quota: <strong>{{ b.allocatedDays }}</strong></span>
                  </div>
                } @else {
                  <div class="chip-meta-row">
                    <span>Loss of Pay on absence</span>
                  </div>
                }
              </div>
            }
          </div>
        </div>
        <mat-divider></mat-divider>
      }
      <!-- Quick Navigation to Sub-Pages -->
      <div class="quick-nav">
        <p class="quick-nav-title">{{ isSelf(selectedTeacher) ? 'My Self-Service Actions →' : 'Directly Jaao →' }}</p>
        <div class="quick-nav-grid">
          @if (isTeachingStaff(selectedTeacher) && (canManageStaff || isSelf(selectedTeacher))) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/assignments', { teacherId: selectedTeacher.id })">
              <mat-icon>class</mat-icon> {{ isSelf(selectedTeacher) ? 'My Teaching Schedule' : 'Batch Assignments' }}
            </button>
          }
          <!-- Attendance: Self or Admin/HR can view logs -->
          @if (canManageStaff || isSelf(selectedTeacher)) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/attendance', { teacherId: selectedTeacher.id })">
              <mat-icon>event_available</mat-icon> {{ isSelf(selectedTeacher) ? 'My Attendance' : 'Attendance' }}
            </button>
          }
          <!-- Salary Structure: Admin/HR only -->
          @if (canManageStaff) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/salary', { teacherId: selectedTeacher.id })">
              <mat-icon>account_balance_wallet</mat-icon> Salary Structure
            </button>
          }
          <!-- Salary Payments: Admin/HR or Self only -->
          @if (canViewFinancials(selectedTeacher)) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/payments', { teacherId: selectedTeacher.id })">
              <mat-icon>payments</mat-icon> {{ isSelf(selectedTeacher) ? 'My Salary Slips' : 'Salary Payments' }}
            </button>
          }
          <!-- Advances: Admin/HR or Self only -->
          @if (canViewFinancials(selectedTeacher)) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/advances', { teacherId: selectedTeacher.id })">
              <mat-icon>currency_rupee</mat-icon> {{ isSelf(selectedTeacher) ? 'My Advances' : 'Advances' }}
            </button>
          }
          <!-- Leaves: Self or Admin/HR only -->
          @if (canManageStaff || isSelf(selectedTeacher)) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/leaves', { teacherId: selectedTeacher.id })">
              <mat-icon>beach_access</mat-icon> {{ isSelf(selectedTeacher) ? 'My Leaves' : 'Leave Management' }}
            </button>
          }
          <!-- Proxy & Substitution: Academic coordination -->
          @if (isTeachingStaff(selectedTeacher)) {
            <a matButton="filled" [routerLink]="['/teachers/substitution']">
              <mat-icon>swap_horiz</mat-icon> Proxy &amp; Substitution
            </a>
          }
          <!-- Lesson Diary: Academic planning -->
          @if (isTeachingStaff(selectedTeacher)) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/lesson-plans', { teacherId: selectedTeacher.id })">
              <mat-icon>menu_book</mat-icon> Lesson Diary
            </button>
          }
          <!-- Transport Pass: shown if transport module is on -->
          @if (authService.hasTransportModule() && (canManageStaff || isSelf(selectedTeacher))) {
            <a matButton="filled" [routerLink]="['/transport']" style="color: #2563eb; border-color: #93c5fd;">
              <mat-icon style="color: #2563eb;">directions_bus</mat-icon> Transport Pass
            </a>
          }
          <!-- Staff Quarters: Admin/HR only -->
          @if (canManageStaff && authService.hasHostelModule()) {
            <a matButton="filled" [routerLink]="['/hostel']" style="color: #4f46e5; border-color: #c7d2fe;">
              <mat-icon style="color: #4f46e5;">apartment</mat-icon> Staff Quarters
            </a>
          }
          <!-- Library Account: shown if library module is on -->
          @if (authService.hasLibraryModule() && (canManageStaff || isSelf(selectedTeacher))) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/library/circulation', { teacherId: selectedTeacher.id })" style="color: #059669; border-color: #a7f3d0;">
              <mat-icon style="color: #059669;">local_library</mat-icon> Library Account
            </button>
          }
          <!-- Promotion & Appraisals: Admin/HR only -->
          @if (canManageStaff) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/promotions', { teacherId: selectedTeacher.id })" style="color: #7c3aed; border-color: #ddd6fe;">
              <mat-icon style="color: #7c3aed;">military_tech</mat-icon> Promotion &amp; Appraisal
            </button>
          }
          <!-- Exit/FNF: Admin/HR only -->
          @if (canManageStaff && selectedTeacher.isActive) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/fnf', { teacherId: selectedTeacher.id })" style="color: #dc2626; border-color: #fca5a5;">
              <mat-icon style="color: #dc2626;">exit_to_app</mat-icon> Exit / FNF
            </button>
          }
          <!-- Relieved/Inactive Teacher: View Settled FNF Statement -->
          @if (canManageStaff && !selectedTeacher.isActive) {
            <button type="button" matButton="filled" (click)="openTeacherSubPage('/teachers/fnf', { viewSettlementTeacherId: selectedTeacher.id })" style="color: #1e40af; border-color: #93c5fd; background: #eff6ff;">
              <mat-icon style="color: #2563eb;">receipt_long</mat-icon> FNF Statement
            </button>
          }
        </div>
      </div>
      <mat-divider></mat-divider>
      <div class="profile-actions">
        <div class="account-actions-group">
          <!-- Active Badge: shown when login IS created -->
          @if (selectedTeacher.hasLoginAccount) {
            <div class="user-account-badge">
              <mat-icon>verified_user</mat-icon>
              <span>ERP Login {{ selectedTeacher.isActive ? 'Active' : 'Locked' }}: <strong>&#64;{{selectedTeacher.username}}</strong></span>
            </div>
          }
          <!-- Create Login Button: Staff Manager with Create permission only when login is NOT created yet -->
          @if (canCreateStaff && selectedTeacher.isActive && !selectedTeacher.hasLoginAccount) {
            <button color="accent" (click)="openCreateAccountDialog(selectedTeacher)" matButton="filled">
              <mat-icon>person_add_alt</mat-icon> Create ERP Login
            </button>
          }
        </div>
        <!-- Staff ID Card: Admin/HR can print all; Teacher prints own only -->
        @if (selectedTeacher.isActive && canViewDocs(selectedTeacher)) {
          <button color="primary" (click)="openSingleIdCard(selectedTeacher)" matButton="filled">
            <mat-icon>badge</mat-icon> {{ isSelf(selectedTeacher) ? 'My Staff ID Card' : 'Staff ID Card' }}
          </button>
        }
        <!-- KYC & Docs: Admin/HR can view all; Teacher views own only -->
        @if (selectedTeacher.isActive && canViewDocs(selectedTeacher)) {
          <button color="accent" (click)="openDocumentsModal(selectedTeacher)" matButton="filled">
            <mat-icon>folder_shared</mat-icon> {{ isSelf(selectedTeacher) ? 'My KYC & Docs' : 'KYC & Docs' }}
          </button>
        }
        <!-- Exit / FNF Settlement: Admin/HR only -->
        @if (canManageStaff && selectedTeacher.isActive) {
          <button type="button" matButton="filled" color="warn" (click)="openTeacherSubPage('/teachers/fnf', { teacherId: selectedTeacher.id })">
            <mat-icon>exit_to_app</mat-icon> Exit / FNF Settlement
          </button>
        }
        <!-- Offboarded / Relieved Teacher: View FNF Statement & Certificate -->
        @if (canManageStaff && !selectedTeacher.isActive) {
          <button type="button" matButton="filled" style="color: #1e40af; border-color: #93c5fd; background: #eff6ff;" (click)="openTeacherSubPage('/teachers/fnf', { viewSettlementTeacherId: selectedTeacher.id })">
            <mat-icon style="color: #2563eb;">receipt_long</mat-icon> View FNF Statement
          </button>
        }
        <!-- Edit Profile: Dynamic Create/Edit permission driven -->
        @if (canEditStaff && selectedTeacher.isActive) {
          <button color="primary" (click)="editTeacher(selectedTeacher)" matButton="filled" class="app-button-update">
            <mat-icon>edit</mat-icon> Edit Profile
          </button>
        }
        <!-- Remove: Dynamic Delete permission (or Admin role).
             Strict Business Rule:
             Active working staff MUST be offboarded via 'Exit / FNF Settlement'.
             'Remove' is ONLY shown for:
             1. Already Relieved / Inactive staff (!selectedTeacher.isActive)
             2. Fresh/dummy accidental entries with 0 assignments and no login/biometrics
        -->
        @if (canDeleteStaff && canShowRemoveButton(selectedTeacher)) {
          <button color="warn" (click)="deleteTeacher(selectedTeacher.id)" matButton="filled" class="app-button-delete">
            <mat-icon>delete</mat-icon> Remove
          </button>
        }
      </div>
    </mat-card>
  </div>
}

<!-- ── TEACHER GRID ── -->
@if (!showForm) {
  <div class="teachers-grid">
    @for (t of teachers; track t) {
      <mat-card class="teacher-card mat-elevation-z2"
        [class.selected-card]="selectedTeacher?.id === t.id"
        (click)="selectTeacher(t)">
        <div class="card-top-strip">
          <span class="emp-code">{{t.employeeCode}}</span>
          <span class="staff-mini-pill" [class.non-teach]="!isTeachingStaff(t)">
            {{ isTeachingStaff(t) ? 'Faculty' : (t.designation || 'Staff') }}
          </span>
          @if (t.hasLoginAccount) {
            <span class="login-badge-chip" [matTooltip]="'ERP Login Active (@' + (t.username || '') + ')'">
              <mat-icon>vpn_key</mat-icon>
            </span>
          }
          @if (!t.hasLoginAccount && canCreateStaff && t.isActive) {
            <button class="card-create-login-btn"
              (click)="$event.stopPropagation(); openCreateAccountDialog(t)"
              matTooltip="Create ERP Login account for this staff member" matButton="filled">
              <mat-icon>person_add_alt</mat-icon> + Login
            </button>
          }
          <span class="active-dot" [class.active]="t.isActive" [class.inactive]="!t.isActive"></span>
        </div>
        <div class="card-body">
          <div class="card-profile-row">
            <div class="card-avatar-circle" [class.has-photo]="!!t.photoUrl && !imgLoadErrors[t.id]">
              @if (t.photoUrl && !imgLoadErrors[t.id]) {
                <img
                  [src]="getPhotoUrl(t.photoUrl)"
                  [alt]="t.fullName"
                  class="card-photo-img"
                  (click)="$event.stopPropagation(); openPhotoPreview(t.photoUrl, t.fullName)"
                  (error)="imgLoadErrors[t.id] = true"
                  matTooltip="Click to view full photo">
                <button class="card-photo-zoom-btn"
                  (click)="$event.stopPropagation(); openPhotoPreview(t.photoUrl, t.fullName)"
                  matTooltip="View Full Photo" mat-icon-button>
                  <mat-icon>zoom_in</mat-icon>
                </button>
              }
              @if (!t.photoUrl || imgLoadErrors[t.id]) {
                <div class="card-initials-badge">
                  {{getInitials(t.fullName)}}
                </div>
              }
            </div>
            <div class="card-profile-info">
              <h4 [matTooltip]="t.fullName">{{t.fullName}}</h4>
              @if (isTeachingStaff(t)) {
                <p class="spec">{{t.specialization || 'Teaching Faculty'}}</p>
              }
              @if (!isTeachingStaff(t)) {
                <p class="spec non-teach-spec">{{t.designation || 'Staff'}} @if (t.department) {
                  <span>({{t.department}})</span>
                }</p>
              }
              @if (t.qualification) {
                <p class="qual" [matTooltip]="t.qualification">{{t.qualification}}</p>
              }
            </div>
          </div>
          <div class="card-details-stack">
          <!-- Class Teacher Pill (if assigned) -->
          @if (isTeachingStaff(t) && t.classTeacherOf) {
            <div class="card-class-teacher-pill" [matTooltip]="'Designated Class Teacher: ' + t.classTeacherOf">
              <mat-icon>stars</mat-icon>
              <span>Class Teacher: <strong>{{t.classTeacherOf}}</strong></span>
            </div>
          }
          <!-- Assigned Classes / Batches Pills -->
          @if (isTeachingStaff(t) && t.assignedClasses && t.assignedClasses.length > 0) {
            <div class="card-classes-row" [matTooltip]="'All assigned classes/batches: ' + t.assignedClasses.join(', ')">
              <span class="classes-label"><mat-icon>school</mat-icon> Classes:</span>
              @for (c of t.assignedClasses.slice(0, 2); track c) {
                <span class="class-pill">{{c}}</span>
              }
              @if (t.assignedClasses.length > 2) {
                <span class="class-pill-more">+{{t.assignedClasses.length - 2}} more</span>
              }
            </div>
          }
          <!-- No class assigned placeholder (for teaching faculty only) -->
          @if (isTeachingStaff(t) && (!t.assignedClasses || t.assignedClasses.length === 0) && !t.classTeacherOf) {
            <div class="card-classes-row no-class">
              <span class="no-class-text"><mat-icon>info_outline</mat-icon> No class assigned</span>
            </div>
          }
          <div class="card-meta">
            @if (isTeachingStaff(t)) {
              <span><mat-icon>class</mat-icon>{{t.assignedBatchCount}} Batches</span>
            }
            @if (!isTeachingStaff(t)) {
              <span><mat-icon>apartment</mat-icon>{{t.department || 'Staff'}}</span>
            }
            <span><mat-icon>work_history</mat-icon>{{t.experienceYears}}y exp</span>
          </div>
          <div class="card-phone"><mat-icon>phone</mat-icon>{{t.phoneNumber}}</div>
          </div>
          <!-- Quick Action Buttons -->
          <div class="card-footer-actions">
            @if (canEditStaff && t.isActive) {
              <button class="card-action-btn edit-btn app-button-update" (click)="$event.stopPropagation(); editTeacher(t)" matTooltip="Edit details at top" matButton="filled">
                <mat-icon>edit</mat-icon> Edit
              </button>
            }
            <button class="card-action-btn view-btn" (click)="$event.stopPropagation(); viewTeacherProfile(t)" matTooltip="View Full Profile &amp; Records" matButton="filled">
              <mat-icon>visibility</mat-icon> Profile
            </button>
          </div>
        </div>
      </mat-card>
    }
    @if (teachers.length === 0 && !loading) {
      <div class="empty-state">
        <mat-icon>person_off</mat-icon>
        <p>No staff or faculty records found. Click "Add Staff / Teacher" above to get started.</p>
      </div>
    }
  </div>
}

<!-- Pagination -->
@if (totalCount > pageSize && !showForm) {
  <div class="pagination">
    <button [disabled]="pageNumber === 1" (click)="changePage(-1)" mat-icon-button>
      <mat-icon>chevron_left</mat-icon>
    </button>
    <span>Page {{pageNumber}} of {{totalPages}}</span>
    <button [disabled]="pageNumber>= totalPages" (click)="changePage(1)" mat-icon-button>
      <mat-icon>chevron_right</mat-icon>
    </button>
  </div>
}

<!-- Create Teacher Login Modal -->
@if (showAccountModal) {
  <div class="account-drawer-overlay">
    <mat-card class="account-drawer-card mat-elevation-z4">
      <div class="account-drawer-header">
        <div class="hdr-icon">
          @if (accountPhoto || accountTeacher?.photoUrl) {
            <img [src]="getPhotoUrl(accountPhoto || accountTeacher?.photoUrl)" [alt]="$safeNavigationMigration(accountTeacher?.fullName)" class="hdr-avatar-img" />
          }
          @if (!(accountPhoto || accountTeacher?.photoUrl)) {
            <mat-icon>lock_person</mat-icon>
          }
        </div>
        <div class="hdr-text">
          <h3>Create Staff ERP Login</h3>
          <p>Set up portal login credentials for <strong>{{accountTeacher?.fullName}}</strong></p>
        </div>
        <button (click)="closeAccountModal()" mat-icon-button><mat-icon>close</mat-icon></button>
      </div>
      <div class="account-drawer-body">
        <!-- Photo Upload Row -->
        <div class="photo-upload-row">
          <div class="avatar-preview-box">
            @if (accountPhoto || accountTeacher?.photoUrl) {
              <img [src]="getPhotoUrl(accountPhoto || accountTeacher?.photoUrl)" class="avatar-preview-img" alt="Staff Photo" />
            }
            @if (!(accountPhoto || accountTeacher?.photoUrl)) {
              <mat-icon class="avatar-fallback-icon">account_circle</mat-icon>
            }
          </div>
          <div class="photo-meta-group">
            <div class="photo-title">Staff Profile Photo</div>
            <div class="photo-hint">PNG, JPG or WEBP up to 2MB</div>
            <div class="photo-buttons">
              <input type="file" #accountPhotoInput (change)="onAccountPhotoSelected($event)" accept="image/png,image/jpeg,image/webp" style="display: none;" />
              <button type="button" class="upload-btn" (click)="accountPhotoInput.click()" matButton="filled">
                <mat-icon>photo_camera</mat-icon>
                <span>{{ (accountPhoto || accountTeacher?.photoUrl) ? 'Change Photo' : 'Upload Photo' }}</span>
              </button>
              @if (accountPhoto || accountTeacher?.photoUrl) {
                <button color="warn" type="button" class="remove-btn app-button-delete" (click)="removeAccountPhoto()" matButton="filled">
                  <mat-icon>delete_outline</mat-icon>
                  <span>Remove</span>
                </button>
              }
            </div>
          </div>
        </div>
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Assign Portal Role *</mat-label>
          <mat-select [(ngModel)]="accountFormData.roleId">
            @for (r of systemRoles; track r) {
              <mat-option [value]="r.id">{{r.name}}</mat-option>
            }
          </mat-select>
          <mat-hint>Determines page permissions &amp; accessible ERP modules</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline" class="full-width" style="margin-top: 10px;">
          <mat-label>Login Username *</mat-label>
          <input matInput [(ngModel)]="accountFormData.username" placeholder="e.g. rahul.sharma" />
          <mat-hint>Staff member will use this to sign into IMSERP</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline" class="full-width" style="margin-top: 10px;">
          <mat-label>Initial Password *</mat-label>
          <input matInput type="text" [(ngModel)]="accountFormData.password" placeholder="e.g. Staff@123" />
          <mat-hint>User can change this after logging in</mat-hint>
        </mat-form-field>
      </div>
      <div class="account-drawer-footer">
        <button (click)="closeAccountModal()" matButton="filled" class="app-button-cancel">Cancel</button>
        <button color="primary" [disabled]="!accountFormData.username || !accountFormData.password || accountSaving" (click)="saveAccount()" matButton="filled">
          <mat-icon>{{ accountSaving ? 'hourglass_empty' : 'check_circle' }}</mat-icon>
          {{ accountSaving ? 'Creating...' : 'Create Account' }}
        </button>
      </div>
    </mat-card>
  </div>
}

<!-- Full Photo Preview Lightbox Dialog -->
@if (previewPhotoUrl) {
  <div class="photo-lightbox-backdrop" (click)="previewPhotoUrl = null">
    <div class="photo-lightbox-modal" (click)="$event.stopPropagation()">
      <div class="lightbox-header">
        <div class="lightbox-title-box">
          <mat-icon>account_circle</mat-icon>
          <span>{{previewPhotoTitle || 'Profile Photo'}}</span>
        </div>
        <button (click)="previewPhotoUrl = null" class="lightbox-close-btn" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>
      <div class="lightbox-body">
        <img [src]="getPhotoUrl(previewPhotoUrl)" [alt]="previewPhotoTitle" class="lightbox-full-img">
      </div>
    </div>
  </div>
}
</div>
`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-container { display:flex; flex-direction:column; gap:20px; }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: nowrap;
    }
    .header-titles {
      flex: 1;
      min-width: 0;
    }
    .header-actions-row {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
      white-space: nowrap;
      flex-wrap: nowrap;
    }
    .page-title { font-size:1.5rem; font-weight:700; margin:0; color:#1976d2; display:flex; align-items:center; gap:8px;
      mat-icon { font-size:1.5rem; width:1.5rem; height:1.5rem; } }
    .page-subtitle { color:#666; margin:4px 0 0; font-size:.9rem; }
    .form-card { padding:24px; border-radius:12px; }
    .form-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;
      h2 { display:flex; align-items:center; gap:8px; font-size:1.1rem; font-weight:700; margin:0; } }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      column-gap: 16px;
      row-gap: 14px;
    }
    .form-grid mat-form-field {
      width: 100%;
    }
    .form-grid mat-form-field .mat-mdc-form-field-subscript-wrapper {
      padding: 0 4px;
      margin-top: 2px;
      min-height: 18px;
    }
    .form-grid mat-hint {
      font-size: 0.72rem;
      color: #64748b;
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .full-width { grid-column: 1 / -1; }
    .form-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 16px; }
    .filter-card { padding: 14px 18px 8px; border-radius: 10px; display: flex; flex-direction: column; gap: 6px; }
    .filter-heading { display: flex; align-items: center; justify-content: space-between; min-height: 24px; }
    .filter-title { display: flex; align-items: center; gap: 7px; color: #1e3a8a; font-size: .9rem; }
    .filter-title mat-icon { font-size: 19px; width: 19px; height: 19px; color: #2563eb; }
    .total-count { color: #64748b; font-size: .78rem; font-weight: 600; margin-left: auto; }
    .filter-controls { display: grid; grid-template-columns: minmax(240px, 1fr) 200px 160px; gap: 14px; align-items: center; }
    .search-field, .staff-filter-field, .status-field { width: 100%; }
    /* Profile View */
    .profile-view { margin-bottom: 24px; }
    .profile-card {
      padding: 24px;
      border-radius: 14px;
      border: 1px solid #bfdbfe;
      background: #ffffff;
      box-shadow: 0 4px 16px -2px rgba(37, 99, 235, 0.08) !important;
    }
    .profile-top {
      display: flex;
      align-items: center;
      gap: 20px;
      position: relative;
    }
    .avatar-circle-wrapper {
      position: relative;
      display: inline-block;
      flex-shrink: 0;
    }
    .avatar-circle {
      width: 80px;
      height: 80px;
      border-radius: 50%;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #3b82f6 100%);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.8rem;
      font-weight: 700;
      overflow: hidden;
      border: 3px solid #dbeafe;
      box-shadow: 0 4px 14px rgba(37, 99, 235, 0.25);
    }
    .avatar-quick-upload-btn {
      position: absolute; bottom: -2px; right: -2px; width: 28px !important; height: 28px !important;
      background: #2563eb !important; color: #ffffff !important; border-radius: 50%;
      border: 2px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.25);
      display: flex; align-items: center; justify-content: center;
      mat-icon { font-size: 15px; width: 15px; height: 15px; line-height: 15px; }
      &:hover { background: #1d4ed8 !important; }
    }
    .avatar-img {
      width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block;
    }
    .photo-upload-row {
      display: flex;
      align-items: center;
      gap: 16px;
      margin: 8px 0 14px;
      padding: 14px 18px;
      background: #f8fafc;
      border: 1.5px dashed #bfdbfe;
      border-radius: 12px;
      transition: border-color 0.2s ease;
      &:hover { border-color: #3b82f6; }
    }
    .photo-preview-box {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      overflow: hidden;
      border: 2px solid #93c5fd;
      background: #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 2px 8px rgba(37,99,235,0.15);
    }
    .form-avatar-preview { width: 100%; height: 100%; object-fit: cover; }
    .form-avatar-placeholder { color: #94a3b8; display: flex; align-items: center; justify-content: center; mat-icon { font-size: 32px; width: 32px; height: 32px; } }
    .photo-field-wrapper {
      flex: 1;
      min-width: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .photo-btn-group {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .upload-pic-btn {
      font-size: 0.82rem;
      height: 34px;
      line-height: 34px;
      padding: 0 14px;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .upload-note {
      font-size: 0.74rem;
      color: #64748b;
    }
    .profile-info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .profile-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      h2 {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        color: #0f172a;
      }
    }
    .badges-row {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .profile-meta-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .qual-badge {
      font-size: 0.85rem;
      color: #64748b;
      font-weight: 500;
    }
    .emp-badge { background:#eff6ff; color:#1e40af; border:1px solid #bfdbfe; padding:3px 10px; border-radius:12px; font-size:.78rem; font-weight:700; }
    .status-chip { padding:3px 10px; border-radius:12px; font-size:.75rem; font-weight:600;
      &.active{background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;} &.inactive{background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;} }
    .staff-type-pill {
      display: inline-flex; align-items: center; gap: 4px;
      background: #eff6ff; color: #1d4ed8; padding: 3px 10px; border-radius: 12px;
      border: 1px solid #bfdbfe;
      font-size: .75rem; font-weight: 600;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
      &.non-teach { background: #faf5ff; color: #7e22ce; border-color: #e9d5ff; }
    }
    .staff-mini-pill {
      font-size: .7rem; font-weight: 600; color: #0284c7; background: #f0f9ff;
      padding: 1px 6px; border-radius: 6px; border: 1px solid #bae6fd;
      &.non-teach { color: #6d28d9; background: #f5f3ff; border-color: #ddd6fe; }
    }
    .non-teach-text { color: #4338ca !important; }
    .non-teach-spec { color: #6d28d9 !important; font-weight: 600; }
    .spec-text { color:#1e40af; font-weight:600; font-size:.9rem; margin:0; }
    .qual-text { color:#64748b; font-size:.82rem; margin:0; }
    .close-profile {
      margin-left: auto;
      align-self: flex-start;
      color: #64748b;
      background: #f8fafc;
      border-radius: 8px;
      width: 36px;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s ease;
      &:hover {
        background: #fee2e2;
        color: #ef4444;
      }
    }
    .relieved-banner {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-left: 4px solid #2563eb;
      border-radius: 10px;
      padding: 12px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin: 16px 0 10px;
      flex-wrap: wrap;
    }
    .banner-left { display: flex; align-items: center; gap: 12px; }
    .lock-icon-box {
      background: #2563eb; color: #ffffff; border-radius: 8px;
      width: 38px; height: 38px; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
      flex-shrink: 0;
      mat-icon { font-size: 20px; width: 20px; height: 20px; }
    }
    .banner-content { display: flex; flex-direction: column; gap: 2px; }
    .banner-title { color: #1e3a8a; font-weight: 700; font-size: 0.92rem; }
    .banner-sub { color: #3b82f6; font-size: 0.8rem; }
    .banner-btn { white-space: nowrap; }
    .form-section-title {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 0.95rem;
      font-weight: 700;
      color: #1e40af;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      padding: 9px 14px;
      border-radius: 8px;
      margin: 14px 0 6px;
      mat-icon { font-size: 20px; width: 20px; height: 20px; color: #2563eb; }
    }
    .profile-details-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
      padding: 16px 0;
    }
    .detail-block {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      &.private-block {
        background: #f8fafc;
        border: 1px dashed #cbd5e1;
      }
    }
    .private-notice {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 6px;
      color: #64748b;
      mat-icon { font-size: 24px; width: 24px; height: 24px; color: #94a3b8; flex-shrink: 0; }
      .notice-text {
        strong { display: block; color: #334155; font-size: 0.84rem; margin-bottom: 2px; }
        p { margin: 0; font-size: 0.77rem; color: #64748b; line-height: 1.35; }
      }
    }
    .block-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.85rem;
      font-weight: 700;
      color: #1e40af;
      border-bottom: 1px dashed #cbd5e1;
      padding-bottom: 6px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
    }
    .detail-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.83rem;
      color: #334155;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; flex-shrink: 0; }
    }
    /* Live Leave Quota Deck on Profile Card */
    .leave-quota-deck {
      padding: 14px 16px;
      margin: 14px 0 8px;
      background: linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%);
      border: 1px solid #bbf7d0;
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .leave-quota-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .leave-header-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .leave-deck-icon {
      color: #059669;
      font-size: 22px;
      width: 22px;
      height: 22px;
    }
    .leave-header-titles {
      display: flex;
      flex-direction: column;
    }
    .leave-main-title {
      font-size: 0.9rem;
      font-weight: 700;
      color: #065f46;
    }
    .leave-sub-title {
      font-size: 0.75rem;
      color: #047857;
    }
    .apply-leave-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #0284c7;
      text-decoration: none;
      padding: 4px 12px;
      border-radius: 6px;
      background: #ffffff;
      border: 1px solid #bae6fd;
      transition: all 0.2s;
      box-shadow: 0 1px 2px rgba(0,0,0,0.04);
      &:hover {
        background: #f0f9ff;
        color: #0369a1;
        border-color: #7dd3fc;
      }
      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
    }
    .leave-chips-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px;
    }
    .leave-balance-chip {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.03);
      &.unpaid {
        background: #f8fafc;
        border-style: dashed;
        border-color: #cbd5e1;
      }
    }
    .chip-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .chip-type-name {
      font-size: 0.82rem;
      font-weight: 600;
      color: #1e293b;
    }
    .chip-days-badge {
      font-size: 0.78rem;
      font-weight: 700;
      color: #059669;
      background: #ecfdf5;
      padding: 2px 8px;
      border-radius: 12px;
      border: 1px solid #a7f3d0;
      &.zero {
        color: #dc2626;
        background: #fef2f2;
        border-color: #fecaca;
      }
    }
    .chip-meta-row {
      font-size: 0.72rem;
      color: #64748b;
      display: flex;
      gap: 8px;
      strong {
        color: #334155;
      }
    }

    .quick-nav { padding:16px 0; }
    .quick-nav-title { font-size:.8rem; font-weight:700; color:#64748b; margin:0 0 12px; text-transform:uppercase; letter-spacing:.5px; }
    .quick-nav-grid { display:flex; flex-wrap:wrap; gap:8px;
      a { display:flex; align-items:center; gap:6px; font-size:.82rem;
        mat-icon{font-size:16px;width:16px;height:16px;} } }
    .profile-actions { display:flex; align-items:center; gap:12px; margin-top:16px; flex-wrap:wrap; }
    .account-actions-group { display:flex; align-items:center; gap:8px; margin-right:auto; }
    .user-account-badge {
      display:inline-flex; align-items:center; gap:6px; background:#eff6ff; color:#1d4ed8;
      border:1px solid #bfdbfe; border-radius:8px; padding:6px 12px; font-size:0.84rem;
      mat-icon { font-size:18px; width:18px; height:18px; color:#2563eb; }
    }
    .login-badge-chip {
      display:inline-flex; align-items:center; justify-content:center;
      color:#2563eb; background:#eff6ff; border-radius:4px; padding:1px 4px;
      mat-icon { font-size:14px; width:14px; height:14px; line-height:14px; }
    }

    /* Modal Styling - AGENTS.md light-blue gradient header rule */
    .account-drawer-overlay {
      position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
      background: rgba(15, 23, 42, 0.4); backdrop-filter: blur(2px);
      z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 20px;
    }
    .account-drawer-card {
      width: 100%; max-width: 480px; border-radius: 12px; overflow: hidden; padding: 0 !important;
      background: #ffffff; border: 1px solid #bfdbfe; box-shadow: 0 12px 24px -4px rgba(37,99,235,0.15);
    }
    .account-drawer-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe; padding: 16px 20px;
      display: flex; align-items: center; gap: 12px;
      .hdr-icon {
        background: #2563eb; color: #ffffff; border-radius: 10px;
        box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
        width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;
        overflow: hidden; flex-shrink: 0;
        mat-icon { font-size: 22px; width: 22px; height: 22px; }
        .hdr-avatar-img { width: 100%; height: 100%; object-fit: cover; display: block; }
      }
      .hdr-text {
        flex: 1;
        h3 { color: #1e3a8a; font-weight: 700; margin: 0; font-size: 1.05rem; }
        p { color: #3b82f6; margin: 2px 0 0; font-size: 0.8rem; }
      }
    }
    .account-drawer-body { 
      padding: 20px 24px; 
      display: flex; 
      flex-direction: column; 
      gap: 12px; 

      .photo-upload-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 14px;
        background: #f8fafc;
        border: 1px dashed #cbd5e1;
        border-radius: 10px;
        margin-bottom: 2px;

        .avatar-preview-box {
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          border: 2px solid #3b82f6;
          box-shadow: 0 2px 6px rgba(59, 130, 246, 0.25);
          flex-shrink: 0;

          .avatar-preview-img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
          }
          .avatar-fallback-icon {
            font-size: 38px;
            width: 38px;
            height: 38px;
            color: #94a3b8;
          }
        }

        .photo-meta-group {
          display: flex;
          flex-direction: column;
          gap: 3px;
          flex: 1;

          .photo-title {
            font-size: 0.82rem;
            font-weight: 700;
            color: #1e293b;
          }
          .photo-hint {
            font-size: 0.72rem;
            color: #64748b;
          }
          .photo-buttons {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-top: 4px;

            .upload-btn {
              height: 28px;
              font-size: 0.74rem;
              padding: 0 10px;
              display: inline-flex;
              align-items: center;
              gap: 4px;
              border-color: #93c5fd;
              color: #1d4ed8;
              mat-icon { font-size: 15px; width: 15px; height: 15px; }
            }
            .remove-btn {
              height: 28px;
              font-size: 0.74rem;
              padding: 0 6px;
              color: #ef4444;
              mat-icon { font-size: 15px; width: 15px; height: 15px; }
            }
          }
        }
      }
    }
    .account-drawer-footer {
      padding: 12px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0;
      display: flex; justify-content: flex-end; gap: 10px;
    }
    /* Teacher Grid */
    .teachers-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:16px; align-items:stretch; }
    .teacher-card {
      border-radius: 14px;
      cursor: pointer;
      transition: all .2s ease;
      padding: 0;
      overflow: hidden;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      height: 100%;
      &:hover {
        transform: translateY(-3px);
        box-shadow: 0 10px 25px -5px rgba(37, 99, 235, 0.15) !important;
        border-color: #bfdbfe;
      }
      &.selected-card {
        border: 2px solid #2563eb;
        box-shadow: 0 8px 20px -3px rgba(37, 99, 235, 0.2) !important;
      }
    }
    .card-top-strip {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 8px 14px;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .card-profile-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
      min-width: 0;
    }
    .card-avatar-circle {
      width: 68px;
      height: 68px;
      border-radius: 50%;
      background: #eff6ff;
      border: 2.5px solid #ffffff;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.18);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: visible;
      position: relative;
      flex-shrink: 0;
      &.has-photo {
        background: #f8fafc;
      }
    }
    .card-photo-img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      object-position: center 20%;
      display: block;
      transition: transform 0.25s ease;
    }
    .teacher-card:hover .card-photo-img {
      transform: scale(1.06);
    }
    .card-initials-badge {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #3b82f6 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.35rem;
      font-weight: 700;
      color: #ffffff;
    }
    .card-photo-zoom-btn {
      position: absolute; bottom: -2px; right: -2px; width: 22px !important; height: 22px !important;
      padding: 0 !important;
      background: #2563eb !important; color: #ffffff !important; border: 2px solid #ffffff !important; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; opacity: 0;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
      transition: opacity 0.2s ease, transform 0.2s ease;
      mat-icon { font-size: 12px !important; width: 12px !important; height: 12px !important; line-height: 12px !important; }
      &:hover { background: #1d4ed8 !important; transform: scale(1.08); }
    }
    .teacher-card:hover .card-photo-zoom-btn {
      opacity: 1;
    }
    .card-profile-info {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      h4 {
        font-size: 1rem;
        font-weight: 700;
        margin: 0;
        color: #1e293b;
        line-height: 1.25;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .spec { font-size: .78rem; color: #1976d2; font-weight: 600; margin: 0; line-height: 1.3; }
      .qual { font-size: .73rem; color: #64748b; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    }
    .card-details-stack {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      margin-bottom: 10px;
    }
    .photo-lightbox-backdrop {
      position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
      background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(3px);
      z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .photo-lightbox-modal {
      background: #ffffff; border-radius: 12px; overflow: hidden; max-width: 480px; width: 100%;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.25); border: 1px solid #bfdbfe;
    }
    .lightbox-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe; padding: 12px 18px;
      display: flex; align-items: center; justify-content: space-between;
      .lightbox-title-box {
        display: flex; align-items: center; gap: 8px; color: #1e3a8a; font-weight: 700; font-size: 0.95rem;
        mat-icon { color: #2563eb; font-size: 20px; width: 20px; height: 20px; }
      }
      .lightbox-close-btn { color: #64748b; &:hover { color: #1e293b; } }
    }
    .lightbox-body {
      padding: 16px; display: flex; align-items: center; justify-content: center; background: #0f172a;
      .lightbox-full-img { max-width: 100%; max-height: 70vh; object-fit: contain; border-radius: 6px; }
    }
    .card-body { padding:14px; display:flex; flex-direction:column; flex:1 1 auto; min-width:0; }
    .emp-code { font-size:.76rem; font-weight:700; color:#1e40af; background:#ffffff; border:1px solid #bfdbfe; padding:2px 8px; border-radius:8px; }
    .active-dot { width:10px; height:10px; border-radius:50%; margin-left:auto; &.active{background:#4caf50;} &.inactive{background:#f44336;} }
    .card-create-login-btn {
      height: 22px !important;
      line-height: 22px !important;
      padding: 0 8px !important;
      font-size: 0.72rem !important;
      font-weight: 600 !important;
      color: #0284c7 !important;
      background: #f0f9ff !important;
      border: 1px dashed #7dd3fc !important;
      border-radius: 6px !important;
      display: inline-flex !important;
      align-items: center !important;
      gap: 3px !important;
      cursor: pointer;
      transition: all 0.2s ease !important;
      mat-icon { font-size: 13px !important; width: 13px !important; height: 13px !important; line-height: 13px !important; }
      &:hover {
        background: #0284c7 !important;
        color: #ffffff !important;
        border-style: solid !important;
        border-color: #0284c7 !important;
      }
    }
    h4 { font-size:1rem; font-weight:700; margin:0 0 2px; color:#1e293b; }
    .spec { font-size:.8rem; color:#1976d2; font-weight:600; margin:0 0 2px; }
    .qual { font-size:.75rem; color:#64748b; margin:0 0 8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

    /* Class Teacher & Assigned Classes styling */
    .card-class-teacher-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: linear-gradient(135deg, #fef3c7 0%, #fef9c3 100%);
      color: #92400e;
      border: 1px solid #fde68a;
      border-radius: 6px;
      padding: 3px 8px;
      font-size: 0.75rem;
      font-weight: 600;
      margin-bottom: 7px;
      width: 100%;
      box-sizing: border-box;
      box-shadow: 0 1px 2px rgba(217, 119, 6, 0.08);
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #d97706; }
      strong { color: #78350f; font-weight: 700; }
    }
    .card-classes-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      font-size: 0.75rem;
      margin-bottom: 8px;
      .classes-label {
        display: inline-flex; align-items: center; gap: 3px; color: #475569; font-weight: 600; font-size: 0.73rem;
        mat-icon { font-size: 14px; width: 14px; height: 14px; color: #2563eb; }
      }
      .class-pill {
        background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;
        border-radius: 4px; padding: 1px 6px; font-weight: 600; font-size: 0.73rem;
      }
      .class-pill-more {
        background: #f1f5f9; color: #64748b; border: 1px solid #e2e8f0;
        border-radius: 4px; padding: 1px 5px; font-size: 0.7rem; font-weight: 600;
      }
      &.no-class {
        .no-class-text {
          display: inline-flex; align-items: center; gap: 4px; color: #94a3b8; font-style: italic; font-size: 0.73rem;
          mat-icon { font-size: 13px; width: 13px; height: 13px; color: #cbd5e1; }
        }
      }
    }

    .card-meta { display:flex; gap:12px; font-size:.78rem; color:#64748b; margin-bottom:6px;
      span{display:flex;align-items:center;gap:3px;} mat-icon{font-size:14px;width:14px;height:14px;} }
    .card-phone { font-size:.8rem; color:#475569; display:flex; align-items:center; gap:4px;
      mat-icon{font-size:14px;width:14px;height:14px;color:#94a3b8;} }
    .card-footer-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: auto;
      padding-top: 10px;
      border-top: 1px dashed #e2e8f0;

      .card-action-btn {
        flex: 1;
        height: 28px !important;
        line-height: 28px !important;
        padding: 0 8px !important;
        font-size: 0.74rem !important;
        font-weight: 600 !important;
        border-radius: 6px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 4px !important;

        mat-icon {
          font-size: 14px !important;
          width: 14px !important;
          height: 14px !important;
          line-height: 14px !important;
        }

        &.edit-btn {
          color: #2563eb !important;
          background: #eff6ff !important;
          border: 1px solid #bfdbfe !important;
          &:hover {
            background: #2563eb !important;
            color: #ffffff !important;
            border-color: #2563eb !important;
          }
        }

        &.view-btn {
          color: #475569 !important;
          background: #f8fafc !important;
          border: 1px solid #e2e8f0 !important;
          &:hover {
            background: #e2e8f0 !important;
            color: #1e293b !important;
          }
        }
      }
    }
    .empty-state { grid-column:1/-1; display:flex; flex-direction:column; align-items:center; padding:60px; color:#94a3b8;
      mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px;} }
    .pagination { display:flex; justify-content:center; align-items:center; gap:16px; margin-top:8px;
      span{font-size:.9rem;color:#64748b;} }
    .readonly-field { background:#f8fafc; cursor:not-allowed; color:#64748b; }
    .field-with-hint { display:flex; flex-direction:column; gap:2px; }
    .dup-warning { display:flex; align-items:center; gap:4px; font-size:.78rem; color:#c62828;
      font-weight:600; padding:2px 4px;
      mat-icon{font-size:14px;width:14px;height:14px;} }

    /* =========================================================
       RESPONSIVE DESIGN BREAKPOINTS ACROSS ALL MODES & DEVICES
       ========================================================= */
    @media (max-width: 1200px) {
      .form-grid { grid-template-columns: repeat(3, 1fr) !important; }
    }
    @media (max-width: 900px) {
      .page-header {
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 12px;
      }
      .header-actions-row {
        width: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;

        button, a {
          width: 100%;
          height: 38px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 0.82rem;
          padding: 0 10px;
          white-space: nowrap;
          box-sizing: border-box;
          border-radius: 8px;
        }

        button:last-child {
          grid-column: span 2;
          height: 40px;
          font-weight: 700;
        }
      }
      .filter-controls {
        grid-template-columns: 1fr 1fr !important;
        gap: 10px;
        .search-field { grid-column: 1 / -1; }
      }
      .form-grid { grid-template-columns: repeat(2, 1fr) !important; }
      .profile-top {
        gap: 16px;
      }
    }
    @media (max-width: 640px) {
      .form-card { padding: 16px !important; }
      .filter-card { padding: 12px !important; }
      .filter-controls {
        grid-template-columns: 1fr !important;
        gap: 6px;
        .search-field { grid-column: 1; }
      }
      .form-grid {
        grid-template-columns: 1fr !important;
        row-gap: 12px;
      }
      .form-actions {
        flex-direction: column-reverse;
        gap: 8px;
        button { width: 100%; }
      }
      .photo-upload-row {
        flex-direction: column !important;
        align-items: stretch !important;
        padding: 14px !important;
        gap: 12px;
      }
      .photo-preview-box {
        margin: 0 auto;
        width: 72px;
        height: 72px;
      }
      .photo-btn-group {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
        .upload-pic-btn {
          width: 100%;
          justify-content: center;
        }
        .upload-note {
          text-align: center;
          display: block;
        }
      }
      .profile-card { padding: 16px !important; }
      .profile-top {
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 14px;
      }
      .profile-title-row, .badges-row, .profile-meta-row {
        justify-content: center;
      }
      .profile-actions {
        flex-direction: column;
        align-items: stretch;
        button, a { width: 100%; justify-content: center; }
        .account-actions-group { width: 100%; }
      }
      .close-profile {
        position: absolute;
        top: 0;
        right: 0;
      }
      .teachers-grid {
        grid-template-columns: 1fr !important;
      }
      .relieved-banner {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
        .banner-btn { width: 100%; }
      }
      .account-drawer-card {
        max-width: 100% !important;
        margin: 10px;
      }
      .account-drawer-footer {
        flex-direction: column-reverse;
        button { width: 100%; }
      }
    }

    /* =========================================================
       SMOOTH DROPDOWN PANEL ANIMATIONS (SELECT & AUTOCOMPLETE)
       ========================================================= */
    ::ng-deep .mat-mdc-autocomplete-panel,
    ::ng-deep .mat-mdc-select-panel {
      border-radius: 12px !important;
      box-shadow: 0 16px 36px -4px rgba(37, 99, 235, 0.2), 0 4px 12px -2px rgba(15, 23, 42, 0.08) !important;
      border: 1px solid #bfdbfe !important;
      background: #ffffff !important;
      padding: 6px !important;
      animation: smoothPanelSlide 0.22s cubic-bezier(0.16, 1, 0.3, 1) !important;
      transform-origin: top center !important;
    }

    @keyframes smoothPanelSlide {
      0% {
        opacity: 0;
        transform: translateY(-8px) scale(0.97);
      }
      100% {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    ::ng-deep .mat-mdc-option {
      border-radius: 8px !important;
      margin-bottom: 2px !important;
      font-size: 0.86rem !important;
      min-height: 40px !important;
      transition: background 0.15s ease, color 0.15s ease !important;
      &:hover {
        background: #eff6ff !important;
        color: #1d4ed8 !important;
      }
      &.mdc-list-item--selected:not(.mdc-list-item--disabled) {
        background: #dbeafe !important;
        color: #1e40af !important;
        font-weight: 600 !important;
      }
    }

    ::ng-deep .mat-mdc-form-field-icon-suffix {
      display: inline-flex !important;
      align-items: center !important;
      flex-direction: row !important;
      flex-wrap: nowrap !important;
      white-space: nowrap !important;
    }

    .suffix-group {
      display: inline-flex !important;
      align-items: center !important;
      flex-direction: row !important;
      flex-wrap: nowrap !important;
      white-space: nowrap !important;
      gap: 2px !important;
      padding-right: 2px;
    }

    .copy-suffix-btn {
      width: 28px !important;
      height: 28px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-shrink: 0 !important;
      mat-icon {
        font-size: 16px !important;
        width: 16px !important;
        height: 16px !important;
        line-height: 16px !important;
        color: #2563eb !important;
      }
    }

    .status-suffix-icon {
      font-size: 16px !important;
      width: 16px !important;
      height: 16px !important;
      line-height: 16px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-shrink: 0 !important;
      &.check-icon {
        color: #2e7d32 !important;
      }
    }

    .address-picker-field-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .map-pin-inline-btn {
      display: inline-flex !important;
      align-items: center !important;
      gap: 4px !important;
      height: 30px;
      padding: 0 10px !important;
      margin-right: 4px;
      border-radius: 8px;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 0.76rem;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.16s ease;

      mat-icon {
        font-size: 16px !important;
        width: 16px !important;
        height: 16px !important;
        line-height: 16px !important;
      }

      &:hover {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
      }
    }

    .pin-quick-bar {
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      border-radius: 10px;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 7px;

      .pq-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;

        .pq-title-left {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.76rem;
          color: #0369a1;
          mat-icon { font-size: 16px; width: 16px; height: 16px; color: #0284c7; flex-shrink: 0; }
        }

        .pq-clear-btn {
          width: 24px;
          height: 24px;
          border: none;
          border-radius: 50%;
          background: transparent;
          color: #64748b;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          mat-icon { font-size: 15px; width: 15px; height: 15px; }
          &:hover { background: #e0f2fe; color: #0f172a; }
        }
      }

      .pq-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;

        .pq-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid #93c5fd;
          background: #ffffff;
          color: #1e40af;
          font-size: 0.74rem;
          font-weight: 600;
          font-family: inherit;
          cursor: pointer;
          transition: all 0.14s ease;

          mat-icon { font-size: 14px; width: 14px; height: 14px; color: #2563eb; }
          &:hover {
            background: #2563eb;
            border-color: #2563eb;
            color: #ffffff;
            mat-icon { color: #ffffff; }
          }
        }
      }
    }
  `]
})
export class TeacherProfilesComponent implements OnInit, OnDestroy {
  private readonly secureRoute = inject(SecureRouteStateService);
  private api = API_BASE;

  openTeacherSubPage(routePath: string, payload: Record<string, unknown>): void {
    this.secureRoute.navigate([routePath], payload);
  }
  teachers: TeacherDto[] = [];
  selectedTeacher: TeacherDto | null = null;
  selectedTeacherLeaveBalances: TeacherLeaveBalancesSummaryDto | null = null;
  loadingLeaveBalances = false;
  loading = false; saving = false; codeLoading = false;
  allowManualCode = false;
  searchTerm = ''; filterActive: boolean | null = null;
  filterStaffType: 'All' | 'Teaching' | 'NonTeaching' = 'All';
  pageNumber = 1; pageSize = 12; totalCount = 0;
  showForm = false; editingId: string | null = null;
  teacherForm!: FormGroup;
  imgLoadErrors: { [id: string]: boolean } = {};
  previewImgError = false;
  previewPhotoUrl: string | null = null;
  previewPhotoTitle = '';

  // Suggestions for Autocomplete
  bankList: string[] = [
    'State Bank of India (SBI)', 'HDFC Bank', 'ICICI Bank', 'Punjab National Bank (PNB)',
    'Bank of Baroda', 'Axis Bank', 'Canara Bank', 'Union Bank of India',
    'Kotak Mahindra Bank', 'IndusInd Bank', 'Bank of India', 'Indian Bank',
    'Central Bank of India', 'IDBI Bank', 'Yes Bank', 'Federal Bank'
  ];
  classificationList: StaffClassificationDto[] = [];
  departmentList: string[] = [];
  designationList: string[] = [];

  get filteredBanks(): string[] {
    const q = (this.teacherForm?.get('bankName')?.value || '').toLowerCase().trim();
    if (!q) return this.bankList;
    return this.bankList.filter(b => b.toLowerCase().includes(q));
  }
  get filteredDepartments(): string[] {
    const q = (this.teacherForm?.get('department')?.value || '').toLowerCase().trim();
    if (!q) return this.departmentList;
    return this.departmentList.filter(d => d.toLowerCase().includes(q));
  }
  get designationOptions(): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    const current = (this.teacherForm?.get('designation')?.value || '').trim();
    for (const d of this.designationList) {
      const val = (d || '').trim();
      const key = val.toLowerCase();
      if (val && !seen.has(key)) {
        seen.add(key);
        out.push(val);
      }
    }
    if (current && !seen.has(current.toLowerCase())) {
      out.unshift(current);
    }
    return out;
  }

  // Duplicate check state
  phoneDuplicate = false; phoneDupChecking = false;
  whatsAppDuplicate = false; whatsAppDupChecking = false;
  emailDuplicate = false; emailDupChecking = false;
  systemRoles: any[] = [];

  // Address PIN / Map picker helper state
  pinQuickVillages: PostOfficeItem[] = [];
  activeQuickPin = '';
  pinQuickMeta = '';
  private skipNextPinLookupPin = '';
  private addressPinSub?: Subscription;

  // Smart Bank / IFSC validation state
  ifscChecking = false;
  ifscVerified = false;
  ifscBranchInfo = '';
  holderAutoFilled = false;
  holderManuallyEdited = false;
  private skipNextIfscLookup = '';
  private bankIfscSub?: Subscription;
  private bankAccSub?: Subscription;
  private rawHttp!: HttpClient;

  get totalPages() { return Math.ceil(this.totalCount / this.pageSize); }
  get hasDuplicates() { return this.phoneDuplicate || this.whatsAppDuplicate || this.emailDuplicate; }

  // Date Range Validation Getters
  get maxDob(): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().split('T')[0];
  }

  get minDob(): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 75);
    return d.toISOString().split('T')[0];
  }

  get maxDoj(): string {
    const d = new Date();
    d.setDate(d.getDate() + 90);
    return d.toISOString().split('T')[0];
  }

  get minDoj(): string {
    const dobVal = this.teacherForm?.get('dateOfBirth')?.value;
    if (dobVal) {
      const d = new Date(dobVal);
      d.setFullYear(d.getFullYear() + 18);
      return d.toISOString().split('T')[0];
    }
    return '1990-01-01';
  }

  constructor(
    private http: HttpClient,
    private httpBackend: HttpBackend,
    private fb: FormBuilder,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    public authService: AuthService,
    private locationService: LocationService,
    private route: ActivatedRoute
  ) {
    this.rawHttp = new HttpClient(this.httpBackend);
  }

  /** True when the logged-in user is only a Teacher (self-service mode) */
  get isTeacherRole(): boolean { return this.authService.isTeacher(); }

  /** True when user holds staff directory management authority (Admin/HR or dynamic DB RolePermissions) */
  get canManageStaff(): boolean { return this.authService.canManageStaff(); }
  get canCreateStaff(): boolean { return this.canManageStaff && this.authService.hasRoutePermission('/teachers', 'create'); }
  get canEditStaff(): boolean { return this.canManageStaff && this.authService.hasRoutePermission('/teachers', 'edit'); }
  get canDeleteStaff(): boolean { return this.authService.hasRoutePermission('/teachers', 'delete'); }

  isTeachingStaff(t: TeacherDto | null): boolean {
    if (!t) return false;
    return t.staffType !== 'NonTeaching' && t.staffType !== 2;
  }

  /** Dynamically checks if the selected teacher profile is the currently logged-in user */
  isSelf(t: TeacherDto | null): boolean {
    if (!t) return false;
    const user = this.authService.currentUser();
    if (!user) return false;
    if (t.userId && user.userId && t.userId.toLowerCase() === user.userId.toLowerCase()) return true;
    if (t.username && user.username && t.username.toLowerCase() === user.username.toLowerCase()) return true;
    if (user.fullName && t.fullName && user.fullName.trim().toLowerCase() === t.fullName.trim().toLowerCase()) return true;
    return false;
  }

  /** Dynamic permission: Financial & statutory data is only visible to Admin, HR, or the user themself */
  canViewFinancials(t: TeacherDto | null): boolean {
    if (!t) return false;
    if (this.canManageStaff) return true;
    return this.isSelf(t);
  }

  /** Dynamic permission: KYC Documents & ID Cards are only accessible to Admin, HR, or the user themself */
  canViewDocs(t: TeacherDto | null): boolean {
    if (!t) return false;
    if (this.canManageStaff) return true;
    return this.isSelf(t);
  }

  ngOnInit() {
    this.initForm();
    this.setupAddressPinListener();
    this.setupBankListeners();
    this.loadTeachers();
    this.loadRoles();
    this.loadClassifications();
    this.loadDepartments();
    this.loadDesignations();
    this.route.queryParams.subscribe(params => {
      const decoded = this.secureRoute.readParams<{ teacherId?: string }>(params, this.route, ['teacherId']);
      const tid = decoded?.teacherId;
      if (tid && this.teachers.length > 0) {
        const found = this.teachers.find(t => t.id === tid);
        if (found) {
          this.viewTeacherProfile(found);
        }
      }
    });
  }

  ngOnDestroy() {
    this.addressPinSub?.unsubscribe();
    this.bankIfscSub?.unsubscribe();
    this.bankAccSub?.unsubscribe();
  }

  private bankAccountValidator(ctrl: AbstractControl): ValidationErrors | null {
    const raw = (ctrl.value || '').toString().trim();
    if (!raw) return null;
    if (!/^[0-9]{9,18}$/.test(raw)) {
      return { invalidAccountLength: true };
    }
    if (/^(\d)\1+$/.test(raw) || '01234567890123456789'.includes(raw) || '98765432109876543210'.includes(raw)) {
      return { dummyAccount: true };
    }
    return null;
  }

  private getActiveBankRule(): { name: string; lengths: number[]; short: string } | null {
    const ifsc = (this.teacherForm?.get('bankIfscCode')?.value || '').toString().trim().toUpperCase();
    if (ifsc.length >= 4 && RBI_BANK_RULES[ifsc.slice(0, 4)]) {
      return RBI_BANK_RULES[ifsc.slice(0, 4)];
    }
    const bName = (this.teacherForm?.get('bankName')?.value || '').toString().trim().toLowerCase();
    if (!bName) return null;
    for (const key of Object.keys(RBI_BANK_RULES)) {
      const rule = RBI_BANK_RULES[key];
      if (bName.includes(rule.short.toLowerCase()) || rule.name.toLowerCase().includes(bName)) {
        return rule;
      }
    }
    return null;
  }

  get isBankAccountValidFormat(): boolean {
    const ctrl = this.teacherForm?.get('bankAccountNumber');
    const val = (ctrl?.value || '').toString().trim();
    return !!val && !!ctrl?.valid;
  }

  get bankAccountHintColor(): string {
    if (!this.isBankAccountValidFormat) return '';
    const rule = this.getActiveBankRule();
    const len = (this.teacherForm?.get('bankAccountNumber')?.value || '').toString().trim().length;
    if (rule && !rule.lengths.includes(len)) return '#b45309';
    return '#15803d';
  }

  get bankAccountStatusHint(): string {
    const val = (this.teacherForm?.get('bankAccountNumber')?.value || '').toString().trim();
    if (!val) return 'Account for salary credit (9–18 digits)';
    if (!this.isBankAccountValidFormat) return 'Enter 9–18 numeric digits';
    const rule = this.getActiveBankRule();
    if (rule) {
      if (rule.lengths.includes(val.length)) {
        return `✓ Valid ${val.length}-digit ${rule.short} account format`;
      }
      return `✓ Format valid (note: ${rule.short} usually uses ${rule.lengths.join(' or ')} digits)`;
    }
    return `✓ Valid ${val.length}-digit bank account format`;
  }

  onBankAccountInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = (input.value || '').replace(/\D/g, '').slice(0, 18);
    if (digits !== input.value) {
      input.value = digits;
      this.teacherForm.get('bankAccountNumber')?.setValue(digits);
    }
  }

  onBankHolderManualInput(): void {
    this.holderManuallyEdited = true;
    this.holderAutoFilled = false;
  }

  syncHolderFromStaffName(event?: Event): void {
    event?.stopPropagation();
    const staffName = (this.teacherForm?.get('fullName')?.value || '').toString().trim();
    if (!staffName) return;
    this.teacherForm.patchValue({ bankAccountHolder: staffName });
    this.holderAutoFilled = true;
    this.holderManuallyEdited = false;
  }

  private setupBankListeners(): void {
    const accCtrl = this.teacherForm?.get('bankAccountNumber');
    const ifscCtrl = this.teacherForm?.get('bankIfscCode');

    if (accCtrl) {
      this.bankAccSub = accCtrl.valueChanges
        .pipe(debounceTime(180), distinctUntilChanged())
        .subscribe((val: string) => {
          const digits = (val || '').toString().trim();
          const holderCtrl = this.teacherForm?.get('bankAccountHolder');
          const staffName = (this.teacherForm?.get('fullName')?.value || '').toString().trim();
          if (digits.length >= 9 && !this.holderManuallyEdited && holderCtrl && !(holderCtrl.value || '').toString().trim() && staffName) {
            holderCtrl.setValue(staffName, { emitEvent: false });
            this.holderAutoFilled = true;
          }
        });
    }

    if (ifscCtrl) {
      this.bankIfscSub = ifscCtrl.valueChanges
        .pipe(debounceTime(280), distinctUntilChanged())
        .subscribe((val: string) => {
          const clean = (val || '').toString().trim().toUpperCase();
          if (clean !== val) {
            ifscCtrl.setValue(clean, { emitEvent: false });
          }

          if (ifscCtrl.hasError('ifscNotFound')) {
            const errs = { ...(ifscCtrl.errors || {}) };
            delete errs['ifscNotFound'];
            ifscCtrl.setErrors(Object.keys(errs).length > 0 ? errs : null);
          }

          this.ifscVerified = false;
          this.ifscChecking = false;

          if (!clean) {
            this.ifscBranchInfo = '';
            return;
          }

          if (clean.length >= 4 && RBI_BANK_RULES[clean.slice(0, 4)]) {
            const rule = RBI_BANK_RULES[clean.slice(0, 4)];
            const curBank = (this.teacherForm.get('bankName')?.value || '').toString().trim();
            if (!curBank) {
              this.teacherForm.patchValue({ bankName: rule.name }, { emitEvent: false });
            }
          }

          if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(clean)) {
            this.ifscBranchInfo = clean.length < 11 ? `${11 - clean.length} more character(s) needed` : '';
            return;
          }

          if (this.skipNextIfscLookup === clean) {
            this.skipNextIfscLookup = '';
            return;
          }

          this.ifscChecking = true;
          this.rawHttp.get<any>(`https://ifsc.razorpay.com/${clean}`).subscribe({
            next: (res) => {
              this.ifscChecking = false;
              const apiBank = (res?.BANK || '').toString().trim();
              if (apiBank) {
                const matchedPreset = this.bankList.find(b =>
                  b.toLowerCase().includes(apiBank.toLowerCase()) ||
                  apiBank.toLowerCase().includes(b.replace(/\s*\(.*?\)\s*/g, '').toLowerCase())
                );
                this.teacherForm.patchValue({ bankName: matchedPreset || apiBank }, { emitEvent: false });
              }
              const parts = [apiBank, res?.BRANCH, res?.CITY].filter(Boolean);
              this.ifscBranchInfo = parts.length > 0 ? `✓ ${parts.join(' • ')}` : '✓ Valid RBI IFSC';
              this.ifscVerified = true;
            },
            error: (err) => {
              this.ifscChecking = false;
              if (err?.status === 404) {
                ifscCtrl.setErrors({ ...(ifscCtrl.errors || {}), ifscNotFound: true });
                this.ifscBranchInfo = '';
                this.ifscVerified = false;
              } else {
                const rule = RBI_BANK_RULES[clean.slice(0, 4)];
                this.ifscBranchInfo = rule ? `✓ Format verified (${rule.name})` : '✓ Valid 11-char IFSC format';
                this.ifscVerified = true;
              }
            }
          });
        });
    }
  }

  private setupAddressPinListener(): void {
    const addrCtrl = this.teacherForm?.get('address');
    if (!addrCtrl) return;
    this.addressPinSub = addrCtrl.valueChanges
      .pipe(debounceTime(380), distinctUntilChanged())
      .subscribe((val: string) => {
        const raw = (val || '').trim();
        const match = raw.match(/\b(\d{6})\b/);
        if (!match) {
          this.clearPinQuickBar();
          return;
        }
        const pin = match[1];
        if (this.skipNextPinLookupPin && this.skipNextPinLookupPin === pin) {
          this.skipNextPinLookupPin = '';
          return;
        }
        if (pin === this.activeQuickPin && this.pinQuickVillages.length > 0) return;

        this.locationService.lookupPinCode(pin).subscribe({
          next: (res) => {
            if (res?.found && (res.postOffices?.length || 0) > 0) {
              this.activeQuickPin = pin;
              this.pinQuickVillages = res.postOffices;
              this.pinQuickMeta = [res.block, res.district, res.state].filter(Boolean).join(', ');
            } else {
              this.clearPinQuickBar();
            }
          },
          error: () => this.clearPinQuickBar()
        });
      });
  }

  clearPinQuickBar(): void {
    this.pinQuickVillages = [];
    this.activeQuickPin = '';
    this.pinQuickMeta = '';
  }

  applyQuickPinVillage(po: PostOfficeItem): void {
    const pin = po.pinCode || this.activeQuickPin;
    const rawParts = [
      po.name,
      po.block && po.block.toLowerCase() !== 'na' && po.block.toLowerCase() !== (po.name || '').toLowerCase() ? po.block : '',
      po.district && po.district.toLowerCase() !== (po.name || '').toLowerCase() ? po.district : '',
      po.state,
      pin ? `PIN - ${pin}` : ''
    ];
    const seen = new Set<string>();
    const cleanParts: string[] = [];
    for (const part of rawParts) {
      const p = (part || '').trim();
      if (!p) continue;
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        cleanParts.push(p);
      }
    }
    this.skipNextPinLookupPin = pin;
    this.teacherForm.patchValue({ address: cleanParts.join(', ') });
    this.clearPinQuickBar();
  }

  openAddressMapPicker(event?: Event): void {
    event?.stopPropagation();
    const curVal = (this.teacherForm?.get('address')?.value || '').trim();
    const pinMatch = curVal.match(/\b(\d{6})\b/);
    const initialPinCode = pinMatch ? pinMatch[1] : undefined;
    const initialQuery = !initialPinCode && curVal ? curVal : undefined;

    const ref = this.dialog.open(MapAddressPickerDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      autoFocus: false,
      panelClass: 'map-address-picker-panel',
      data: { initialPinCode, initialQuery }
    });

    ref.afterClosed().subscribe((res: MapPickedAddress | null) => {
      if (!res) return;
      const addr = (res.fullAddress || '').trim();
      if (!addr) return;
      if (res.pinCode) {
        this.skipNextPinLookupPin = res.pinCode;
      }
      this.teacherForm.patchValue({ address: addr });
      this.clearPinQuickBar();
    });
  }

  loadRoles() {
    this.http.get<any[]>(`${this.api}/roles`).subscribe({
      next: r => this.systemRoles = r || [],
      error: () => this.systemRoles = []
    });
  }

  loadClassifications(selectIdAfterLoad?: string) {
    let params = new HttpParams();
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<StaffClassificationDto[]>(`${this.api}/teachers/classifications`, { params }).subscribe({
      next: (list) => {
        this.classificationList = (list || []).filter(c => c.isActive);
        if (!this.teacherForm) return;

        if (selectIdAfterLoad) {
          this.patchClassificationSelection(selectIdAfterLoad);
          return;
        }

        const currentClsId = this.teacherForm.get('classificationId')?.value;
        if (!currentClsId && this.classificationList.length > 0) {
          const desiredType = this.editingId && this.selectedTeacher && (this.selectedTeacher.staffType === 'NonTeaching' || this.selectedTeacher.staffType === 2)
            ? 'NonTeaching'
            : 'Teaching';
          const fallback = this.classificationList.find(c => c.baseStaffType === desiredType) || this.classificationList[0];
          if (fallback) {
            this.patchClassificationSelection(fallback.id, !this.editingId && this.showForm && !this.allowManualCode);
          }
        }
      },
      error: () => {
        this.classificationList = [];
      }
    });
  }

  private patchClassificationSelection(clsId: string, refreshEmpCode: boolean = false) {
    const cls = this.classificationList.find(c => c.id === clsId);
    if (!cls || !this.teacherForm) return;
    const baseTypeNum = cls.baseStaffType === 'NonTeaching' ? 2 : 1;
    this.teacherForm.patchValue({
      classificationId: cls.id,
      staffType: baseTypeNum
    });
    if (refreshEmpCode && !this.editingId && !this.allowManualCode) {
      this.generateEmployeeCode(baseTypeNum, cls.id);
    }
  }

  loadDesignations() {
    let params = new HttpParams();
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<StaffDesignationDto[]>(`${this.api}/teachers/designations`, { params }).subscribe({
      next: (list) => {
        const seen = new Set<string>();
        const unique: string[] = [];
        for (const d of (list || []).filter(x => x.isActive)) {
          const name = (d.name || '').trim();
          const key = name.toLowerCase();
          if (name && !seen.has(key)) {
            seen.add(key);
            unique.push(name);
          }
        }
        this.designationList = unique;
      },
      error: () => {
        this.designationList = [];
      }
    });
  }

  openClassificationMasterDialog(event?: Event) {
    event?.stopPropagation();
    const currentClsId = this.teacherForm?.get('classificationId')?.value;
    const dialogRef = this.dialog.open(StaffClassificationMasterDialogComponent, {
      width: '960px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'responsive-dialog-panel',
      data: { currentClassificationId: currentClsId }
    });

    dialogRef.afterClosed().subscribe((res?: StaffClassificationMasterDialogResult) => {
      if (res?.changed || res?.selectedClassificationId) {
        this.loadClassifications(res?.selectedClassificationId);
        if (this.showForm) this.loadTeachers();
      }
    });
  }

  openDesignationMasterDialog(event?: Event) {
    event?.stopPropagation();
    const currentDesig = this.teacherForm?.get('designation')?.value;
    const dialogRef = this.dialog.open(StaffDesignationMasterDialogComponent, {
      width: '960px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'responsive-dialog-panel',
      data: { currentDesignation: currentDesig }
    });

    dialogRef.afterClosed().subscribe((res?: StaffDesignationMasterDialogResult) => {
      if (res?.changed || res?.selectedDesignationName) {
        this.loadDesignations();
        if (this.showForm) this.loadTeachers();
      }
      if (res?.selectedDesignationName && this.teacherForm) {
        this.teacherForm.patchValue({ designation: res.selectedDesignationName });
        this.teacherForm.get('designation')?.markAsDirty();
      }
    });
  }

  loadDepartments() {
    let params = new HttpParams();
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<StaffDepartmentDto[]>(`${this.api}/teachers/departments`, { params }).subscribe({
      next: (list) => {
        this.departmentList = (list || [])
          .filter(d => d.isActive)
          .map(d => d.name.trim())
          .filter(Boolean);
      },
      error: () => {
        this.departmentList = [];
      }
    });
  }

  openDepartmentMasterDialog(event?: Event) {
    event?.stopPropagation();
    const currentDept = this.teacherForm?.get('department')?.value;
    const dialogRef = this.dialog.open(DepartmentMasterDialogComponent, {
      width: '960px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'responsive-dialog-panel',
      data: { currentDepartment: currentDept }
    });

    dialogRef.afterClosed().subscribe((res?: DepartmentMasterDialogResult) => {
      if (res?.changed || res?.selectedDepartmentName) {
        this.loadDepartments();
        if (this.showForm) this.loadTeachers();
      }
      if (res?.selectedDepartmentName && this.teacherForm) {
        this.teacherForm.patchValue({ department: res.selectedDepartmentName });
        this.teacherForm.get('department')?.markAsDirty();
      }
    });
  }

  initForm() {
    const today = new Date().toISOString().split('T')[0];
    this.teacherForm = this.fb.group({
      staffType: [1, Validators.required],
      classificationId: ['', Validators.required],
      employeeCode: [{ value: '', disabled: false }, Validators.required],
      fullName: ['', Validators.required],
      department: [''],
      designation: [''],
      employmentType: ['Permanent'],
      fatherName: [''],
      gender: ['Male', Validators.required],
      dateOfBirth: [''],
      bloodGroup: [''],
      qualification: [''],
      specialization: [''],
      experienceYears: [0, [Validators.min(0)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^[0-9]{10,12}$/)]],
      whatsAppPhone: ['', [Validators.pattern(/^[0-9]{10,12}$/)]],
      email: ['', [Validators.email]],
      emergencyContactName: [''],
      emergencyContactPhone: ['', [Validators.pattern(/^[0-9]{10,12}$/)]],
      address: [''],
      photoUrl: [''],
      joiningDate: [today, Validators.required],
      biometricUserId: [''],
      // Bank & Payroll Details
      bankName: [''],
      bankAccountNumber: ['', [(c: AbstractControl) => this.bankAccountValidator(c)]],
      bankIfscCode: ['', [Validators.pattern(/^[A-Z]{4}0[A-Z0-9]{6}$/i)]],
      bankAccountHolder: [''],
      upiId: ['', [Validators.pattern(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/)]],
      panNumber: ['', [Validators.pattern(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i)]],
      aadhaarNumber: ['', [Validators.pattern(/^[0-9]{12}$/)]],
      uanNumber: ['']
    });
  }

  validateDateRanges(): boolean {
    const dobVal = this.teacherForm.get('dateOfBirth')?.value;
    const dojVal = this.teacherForm.get('joiningDate')?.value;

    let isValid = true;

    // Validate DOB (must be at least 18 years old)
    if (dobVal) {
      const dob = new Date(dobVal);
      const today = new Date();
      let age = today.getFullYear() - dob.getFullYear();
      const m = today.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
      }

      if (age < 18) {
        this.teacherForm.get('dateOfBirth')?.setErrors({ underage: true });
        isValid = false;
      } else if (age > 80) {
        this.teacherForm.get('dateOfBirth')?.setErrors({ tooOld: true });
        isValid = false;
      } else {
        if (this.teacherForm.get('dateOfBirth')?.hasError('underage') || this.teacherForm.get('dateOfBirth')?.hasError('tooOld')) {
          this.teacherForm.get('dateOfBirth')?.setErrors(null);
        }
      }
    }

    // Validate DOJ (cannot be before 18th birthday)
    if (dojVal) {
      const doj = new Date(dojVal);
      if (dobVal) {
        const dob = new Date(dobVal);
        dob.setFullYear(dob.getFullYear() + 18);
        if (doj < dob) {
          this.teacherForm.get('joiningDate')?.setErrors({ beforeAdult: true });
          isValid = false;
        }
      }
      const maxFuture = new Date();
      maxFuture.setDate(maxFuture.getDate() + 90);
      if (doj > maxFuture) {
        this.teacherForm.get('joiningDate')?.setErrors({ futureTooFar: true });
        isValid = false;
      }
    }

    return isValid;
  }

  copyPhoneToWhatsApp() {
    const ph = this.teacherForm.get('phoneNumber')?.value;
    if (ph) {
      this.teacherForm.patchValue({ whatsAppPhone: ph });
      this.checkDuplicate('whatsApp');
    }
  }

  getInitials(name: string): string {
    if (!name) return 'ST';
    const clean = name.replace(/[()[\]{}_-]/g, ' ').replace(/[^a-zA-Z0-9\s]/g, '').trim();
    const parts = clean.split(/\s+/).filter(p => p.length > 0);
    if (parts.length === 0) return 'ST';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  getPhotoUrl(url?: string): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
      return url;
    }
    return `${environment.apiBaseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  openPhotoPreview(url: string, title: string) {
    this.previewPhotoUrl = url;
    this.previewPhotoTitle = title;
  }

  onFileSelected(event: any) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.confirmDialog.alert('Image Size', 'Image file size must be less than 2MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.previewImgError = false;
      this.teacherForm.patchValue({ photoUrl: e.target.result });
    };
    reader.readAsDataURL(file);
  }

  onQuickAvatarSelected(event: any, teacher: TeacherDto) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.confirmDialog.alert('Image Size', 'Image file size must be less than 2MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e: any) => {
      const base64 = e.target.result;
      const payload: any = {
        employeeCode: teacher.employeeCode,
        fullName: teacher.fullName,
        fatherName: teacher.fatherName,
        gender: teacher.gender || 'Male',
        dateOfBirth: teacher.dateOfBirth,
        qualification: teacher.qualification,
        specialization: teacher.specialization,
        experienceYears: teacher.experienceYears,
        phoneNumber: teacher.phoneNumber,
        whatsAppPhone: teacher.whatsAppPhone,
        email: teacher.email,
        address: teacher.address,
        photoUrl: base64,
        joiningDate: teacher.joiningDate,
        isActive: teacher.isActive,
        branchId: teacher.branchId,
        staffType: (teacher.staffType === 'NonTeaching' || teacher.staffType === 2) ? 'NonTeaching' : 'Teaching',
        department: teacher.department,
        designation: teacher.designation,
        bankName: teacher.bankName,
        bankAccountNumber: teacher.bankAccountNumber,
        bankIfscCode: teacher.bankIfscCode,
        bankAccountHolder: teacher.bankAccountHolder,
        upiId: teacher.upiId,
        panNumber: teacher.panNumber,
        aadhaarNumber: teacher.aadhaarNumber,
        uanNumber: teacher.uanNumber,
        employmentType: teacher.employmentType,
        bloodGroup: teacher.bloodGroup,
        emergencyContactName: teacher.emergencyContactName,
        emergencyContactPhone: teacher.emergencyContactPhone,
        biometricUserId: teacher.biometricUserId
      };
      this.http.put<TeacherDto>(`${this.api}/teachers/${teacher.id}`, payload).subscribe({
        next: (updated) => {
          teacher.photoUrl = updated.photoUrl;
          delete this.imgLoadErrors[teacher.id];
          const idx = this.teachers.findIndex(t => t.id === teacher.id);
          if (idx !== -1) {
            this.teachers[idx].photoUrl = updated.photoUrl;
          }
          this.confirmDialog.alert('Profile Photo', 'Profile photo updated successfully!', 'success');
        },
        error: () => {
          this.confirmDialog.alert('Upload Failed', 'Failed to update profile photo.', 'danger');
        }
      });
    };
    reader.readAsDataURL(file);
  }

  loadTeachers() {
    this.loading = true;
    let params = new HttpParams()
      .set('pageNumber', this.pageNumber).set('pageSize', this.pageSize)
      .set('searchTerm', this.searchTerm).set('sortBy', 'fullName');
    if (this.filterActive !== null) params = params.set('isActive', this.filterActive);
    if (this.filterStaffType && this.filterStaffType !== 'All') {
      params = params.set('staffType', this.filterStaffType);
    }
    this.http.get<any>(`${this.api}/teachers/paged`, { params }).subscribe({
      next: r => { 
        this.teachers = r.items; 
        this.totalCount = r.totalCount; 
        this.loading = false;
        if (this.selectedTeacher) {
          const updated = this.teachers.find(t => t.id === this.selectedTeacher!.id);
          if (updated) {
            this.selectedTeacher = updated;
            this.loadTeacherLeaveBalances(updated.id);
          }
        } else {
          const decoded = this.secureRoute.readParamMap<{ teacherId?: string }>(this.route.snapshot.queryParamMap, this.route, ['teacherId']);
          const tid = decoded?.teacherId;
          if (tid) {
            const found = this.teachers.find(t => t.id === tid);
            if (found) {
              this.viewTeacherProfile(found);
            }
          }
        }
      },
      error: () => this.loading = false
    });
  }

  onSearch() { this.pageNumber = 1; this.loadTeachers(); }
  changePage(dir: number) { this.pageNumber += dir; this.loadTeachers(); }

  scrollToTop(): void {
    setTimeout(() => {
      // 1. Scroll the outer .main-content scroll container
      const mainContent = document.querySelector('.main-content');
      if (mainContent) {
        mainContent.scrollTo({ top: 0, behavior: 'smooth' });
      }
      // 2. Scroll into view target form / profile card
      const targetElement = document.querySelector('.form-card') ||
                           document.querySelector('.profile-view') ||
                           document.querySelector('.page-container');
      if (targetElement) {
        targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      // 3. Fallback window scroll
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 60);
  }

  selectTeacher(t: TeacherDto) {
    if (this.canEditStaff && t.isActive) {
      this.editTeacher(t);
    } else {
      this.viewTeacherProfile(t);
    }
  }

  viewTeacherProfile(t: TeacherDto) {
    this.showForm = false;
    this.editingId = null;
    this.selectedTeacher = this.selectedTeacher?.id === t.id ? null : t;
    if (this.selectedTeacher) {
      this.scrollToTop();
      this.loadTeacherLeaveBalances(this.selectedTeacher.id);
    } else {
      this.selectedTeacherLeaveBalances = null;
    }
  }

  loadTeacherLeaveBalances(teacherId: string) {
    this.loadingLeaveBalances = true;
    this.selectedTeacherLeaveBalances = null;
    this.http.get<TeacherLeaveBalancesSummaryDto>(`${this.api}/teachers/${teacherId}/leave-balances`).subscribe({
      next: res => {
        this.selectedTeacherLeaveBalances = res;
        this.loadingLeaveBalances = false;
      },
      error: () => {
        this.selectedTeacherLeaveBalances = null;
        this.loadingLeaveBalances = false;
      }
    });
  }

  onClassificationChange(clsId: string) {
    const cls = this.classificationList.find(c => c.id === clsId);
    const typeNum = cls?.baseStaffType === 'NonTeaching' ? 2 : 1;
    this.teacherForm.patchValue({ staffType: typeNum });
    if (!this.editingId && !this.allowManualCode) {
      this.generateEmployeeCode(typeNum, clsId);
    }
  }

  onStaffTypeChange(type: number) {
    if (!this.editingId && !this.allowManualCode) {
      this.generateEmployeeCode(type, this.teacherForm.get('classificationId')?.value);
    }
  }

  toggleCustomCode() {
    if (this.editingId) return;
    this.allowManualCode = !this.allowManualCode;
    if (!this.allowManualCode) {
      const type = this.teacherForm.get('staffType')?.value || 1;
      const clsId = this.teacherForm.get('classificationId')?.value;
      this.generateEmployeeCode(type, clsId);
    }
  }

  generateEmployeeCode(typeVal: number, classificationId?: string) {
    if (this.editingId) return;
    this.codeLoading = true;
    let params = new HttpParams().set('staffType', String(typeVal));
    if (classificationId) {
      params = params.set('classificationId', classificationId);
    }
    this.http.get<{ code: string }>(`${this.api}/teachers/next-employee-code`, { params }).subscribe({
      next: r => { this.teacherForm.patchValue({ employeeCode: r.code }); this.codeLoading = false; },
      error: () => {
        this.codeLoading = false;
        this.confirmDialog.alert('Employee Code', 'Auto code generation failed. Please enter code manually.', 'warning');
      }
    });
  }

  openAddForm() {
    this.editingId = null; this.showForm = true; this.selectedTeacher = null;
    this.phoneDuplicate = false; this.whatsAppDuplicate = false; this.emailDuplicate = false;
    this.previewImgError = false;
    this.allowManualCode = false;
    this.clearPinQuickBar();
    this.ifscChecking = false;
    this.ifscVerified = false;
    this.ifscBranchInfo = '';
    this.holderAutoFilled = false;
    this.holderManuallyEdited = false;
    this.skipNextIfscLookup = '';
    const defaultCls = this.classificationList.find(c => c.baseStaffType === 'Teaching') || this.classificationList[0];
    const defaultTypeNum = defaultCls?.baseStaffType === 'NonTeaching' ? 2 : 1;
    this.teacherForm.reset({
      staffType: defaultTypeNum,
      classificationId: defaultCls?.id || '',
      gender: 'Male',
      employmentType: 'Permanent',
      experienceYears: 0,
      photoUrl: '',
      joiningDate: new Date().toISOString().split('T')[0]
    });
    this.generateEmployeeCode(defaultTypeNum, defaultCls?.id);
    if (this.classificationList.length === 0) this.loadClassifications();
    if (this.designationList.length === 0) this.loadDesignations();
    this.scrollToTop();
  }

  editTeacher(t: TeacherDto) {
    this.editingId = t.id; this.showForm = true; this.selectedTeacher = t;
    this.phoneDuplicate = false; this.whatsAppDuplicate = false; this.emailDuplicate = false;
    this.previewImgError = false;
    this.allowManualCode = false;
    const existingPin = (t.address || '').match(/\b(\d{6})\b/)?.[1];
    if (existingPin) this.skipNextPinLookupPin = existingPin;
    this.clearPinQuickBar();
    this.ifscChecking = false;
    this.ifscVerified = false;
    this.ifscBranchInfo = '';
    this.holderAutoFilled = false;
    this.holderManuallyEdited = !!(t.bankAccountHolder && t.bankAccountHolder.trim());
    this.skipNextIfscLookup = (t.bankIfscCode || '').trim().toUpperCase();
    const desiredType = (t.staffType === 'NonTeaching' || t.staffType === 2) ? 'NonTeaching' : 'Teaching';
    const resolvedClsId = t.classificationId ||
      this.classificationList.find(c => c.baseStaffType === desiredType)?.id ||
      this.classificationList[0]?.id ||
      '';
    this.teacherForm.patchValue({
      ...t,
      staffType: desiredType === 'NonTeaching' ? 2 : 1,
      classificationId: resolvedClsId,
      department: t.department || '',
      designation: t.designation || '',
      employmentType: t.employmentType || 'Permanent',
      bloodGroup: t.bloodGroup || '',
      emergencyContactName: t.emergencyContactName || '',
      emergencyContactPhone: t.emergencyContactPhone || '',
      biometricUserId: t.biometricUserId || '',
      bankName: t.bankName || '',
      bankAccountNumber: t.bankAccountNumber || '',
      bankIfscCode: t.bankIfscCode || '',
      bankAccountHolder: t.bankAccountHolder || '',
      upiId: t.upiId || '',
      panNumber: t.panNumber || '',
      aadhaarNumber: t.aadhaarNumber || '',
      uanNumber: t.uanNumber || '',
      photoUrl: t.photoUrl || '',
      joiningDate: t.joiningDate?.split('T')[0],
      dateOfBirth: t.dateOfBirth?.split('T')[0]
    });
    this.scrollToTop();
  }

  cancelForm() {
    this.showForm = false;
    this.editingId = null;
    this.phoneDuplicate = false;
    this.whatsAppDuplicate = false;
    this.emailDuplicate = false;
    this.previewImgError = false;
    this.clearPinQuickBar();
  }

  /** Called on blur of phone, whatsApp, or email fields */
  checkDuplicate(field: 'phone' | 'whatsApp' | 'email') {
    const phone = this.teacherForm.get('phoneNumber')?.value?.trim();
    const whatsApp = this.teacherForm.get('whatsAppPhone')?.value?.trim();
    const email = this.teacherForm.get('email')?.value?.trim();

    if (field === 'phone' && !phone) { this.phoneDuplicate = false; return; }
    if (field === 'whatsApp' && !whatsApp) { this.whatsAppDuplicate = false; return; }
    if (field === 'email' && !email) { this.emailDuplicate = false; return; }

    if (field === 'phone') this.phoneDupChecking = true;
    if (field === 'whatsApp') this.whatsAppDupChecking = true;
    if (field === 'email') this.emailDupChecking = true;

    let params = new HttpParams();
    if (field === 'phone' && phone) params = params.set('phone', phone);
    if (field === 'whatsApp' && whatsApp) params = params.set('whatsApp', whatsApp);
    if (field === 'email' && email) params = params.set('email', email);
    if (this.editingId) params = params.set('excludeId', this.editingId);

    this.http.get<{ phoneExists: boolean; emailExists: boolean; whatsAppExists?: boolean }>(
      `${this.api}/teachers/check-duplicate`, { params }
    ).subscribe({
      next: r => {
        if (field === 'phone') { this.phoneDuplicate = !!r.phoneExists; this.phoneDupChecking = false; }
        if (field === 'whatsApp') { this.whatsAppDuplicate = !!r.whatsAppExists; this.whatsAppDupChecking = false; }
        if (field === 'email') { this.emailDuplicate = !!r.emailExists; this.emailDupChecking = false; }
      },
      error: () => {
        this.phoneDupChecking = false;
        this.whatsAppDupChecking = false;
        this.emailDupChecking = false;
      }
    });
  }

  saveTeacher() {
    if (!this.validateDateRanges()) {
      this.confirmDialog.alert('Date Range Invalid', 'Please check Date of Birth (must be 18+ years) and Joining Date.', 'warning');
      return;
    }

    if (this.teacherForm.invalid || this.hasDuplicates) {
      if (this.hasDuplicates) {
        this.confirmDialog.alert('Duplicate Information', 'Phone, WhatsApp, or Email address is already registered with another staff member.', 'warning');
      }
      return;
    }

    this.saving = true;
    const val = { ...this.teacherForm.getRawValue() }; // includes readonly employeeCode
    const selectedCls = this.classificationList.find(c => c.id === val.classificationId);
    val.classificationId = selectedCls?.id || val.classificationId || null;
    val.staffType = selectedCls?.baseStaffType || (val.staffType == 1 ? 'Teaching' : 'NonTeaching');
    if (val.bankIfscCode) val.bankIfscCode = val.bankIfscCode.trim().toUpperCase();
    if (val.upiId) val.upiId = val.upiId.trim().toLowerCase();
    if (val.panNumber) val.panNumber = val.panNumber.trim().toUpperCase();

    const req = this.editingId
      ? this.http.put<TeacherDto>(`${this.api}/teachers/${this.editingId}`, val)
      : this.http.post<TeacherDto>(`${this.api}/teachers`, val);

    req.subscribe({
      next: () => {
        this.saving = false;
        this.cancelForm();
        this.loadTeachers();
        this.confirmDialog.alert('Success', 'Staff / Faculty profile saved successfully!', 'success');
      },
      error: e => {
        this.saving = false;
        this.confirmDialog.alert('Error', e?.error?.message || 'Error saving profile.', 'danger');
      }
    });
  }

  // ── Account Modal Properties ──
  showAccountModal = false;
  accountSaving = false;
  accountTeacher: TeacherDto | null = null;
  accountPhoto: string | null = null;
  accountFormData: { username: string; password: string; roleId?: string; profilePhoto?: string } = { username: '', password: '', roleId: '', profilePhoto: '' };

  openCreateAccountDialog(t: TeacherDto) {
    this.accountTeacher = t;
    this.accountPhoto = t.photoUrl || null;
    const cleanPrefix = t.fullName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanEmp = t.employeeCode.toLowerCase().replace(/[^a-z0-9]/g, '');

    // Pick suitable default role
    let defaultRoleId = '';
    const isNonTeaching = t.staffType === 'NonTeaching' || t.staffType === 2;
    if (this.systemRoles.length > 0) {
      if (isNonTeaching) {
        const deptOrDesig = `${t.department || ''} ${t.designation || ''}`.toLowerCase();
        let matched = this.systemRoles.find(r => r.name.toLowerCase().includes('accountant') && deptOrDesig.includes('account'));
        if (!matched) matched = this.systemRoles.find(r => r.name.toLowerCase().includes('hr') && deptOrDesig.includes('hr'));
        if (!matched) matched = this.systemRoles.find(r => r.name.toLowerCase().includes('admin') && deptOrDesig.includes('admin'));
        if (!matched) matched = this.systemRoles.find(r => r.name.toLowerCase().includes('staff') || r.name.toLowerCase().includes('manager'));
        defaultRoleId = (matched || this.systemRoles[0]).id;
      } else {
        const teacherRole = this.systemRoles.find(r => r.name.toLowerCase().includes('teacher') || r.name.toLowerCase().includes('faculty'));
        defaultRoleId = (teacherRole || this.systemRoles[0]).id;
      }
    }

    this.accountFormData = {
      username: `${cleanPrefix}.${cleanEmp}`,
      password: `Staff@${new Date().getFullYear()}`,
      roleId: defaultRoleId,
      profilePhoto: t.photoUrl || ''
    };
    this.showAccountModal = true;
  }

  onAccountPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];
    if (file.size > 2 * 1024 * 1024) {
      this.confirmDialog.alert('File Too Large', 'Please select an image smaller than 2MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      this.accountPhoto = base64;
      this.accountFormData.profilePhoto = base64;
    };
    reader.readAsDataURL(file);
  }

  removeAccountPhoto(): void {
    this.accountPhoto = null;
    this.accountFormData.profilePhoto = '';
  }

  closeAccountModal() {
    this.showAccountModal = false;
    this.accountTeacher = null;
    this.accountPhoto = null;
  }

  saveAccount() {
    if (!this.accountTeacher || !this.accountFormData.username || !this.accountFormData.password) return;
    this.accountSaving = true;

    this.http.post<any>(`${this.api}/teachers/${this.accountTeacher.id}/create-user`, this.accountFormData).subscribe({
      next: (res) => {
        this.accountSaving = false;
        const newPhoto = res?.photoUrl || this.accountPhoto;
        if (this.accountTeacher) {
          this.accountTeacher.hasLoginAccount = true;
          this.accountTeacher.username = this.accountFormData.username;
          if (newPhoto) this.accountTeacher.photoUrl = newPhoto;
        }
        if (this.selectedTeacher && this.selectedTeacher.id === this.accountTeacher?.id) {
          this.selectedTeacher.hasLoginAccount = true;
          this.selectedTeacher.username = this.accountFormData.username;
          if (newPhoto) this.selectedTeacher.photoUrl = newPhoto;
        }
        this.closeAccountModal();
        this.loadTeachers();
        this.confirmDialog.alert('Account Created', `Login account created successfully for @${this.accountFormData.username}!`, 'success');
      },
      error: (err) => {
        this.accountSaving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to create user account.', 'danger');
      }
    });
  }

  openBulkIdCards() {
    this.dialog.open(TeacherIdCardDialogComponent, {
      width: '900px',
      maxWidth: '95vw',
      data: {}
    });
  }

  openSingleIdCard(teacher: TeacherDto) {
    this.dialog.open(TeacherIdCardDialogComponent, {
      width: '600px',
      maxWidth: '95vw',
      data: { teacherId: teacher.id, teacherName: teacher.fullName }
    });
  }

  openDocumentsModal(teacher: TeacherDto) {
    this.dialog.open(TeacherDocumentsDialogComponent, {
      width: '750px',
      maxWidth: '95vw',
      data: { teacherId: teacher.id, teacherName: teacher.fullName, employeeCode: teacher.employeeCode }
    });
  }

  canShowRemoveButton(teacher: TeacherDto | null): boolean {
    if (!teacher || !this.canDeleteStaff) return false;
    // 1. Relieved / Inactive staff can be archived/removed
    if (!teacher.isActive) return true;

    // 2. Active staff with login, biometrics, batches, or library loans MUST be offboarded via FNF
    if (teacher.hasLoginAccount || (teacher.assignedBatchCount && teacher.assignedBatchCount > 0) || teacher.biometricUserId || (teacher.activeLibraryLoans && teacher.activeLibraryLoans > 0)) {
      return false;
    }

    // 3. Fresh unconfigured dummy entries without credentials or assignments can be directly removed
    return true;
  }

  deleteTeacher(id: string) {
    if (this.selectedTeacher?.isActive && ((this.selectedTeacher.assignedBatchCount ?? 0) > 0 || (this.selectedTeacher.activeLibraryLoans ?? 0) > 0)) {
      this.confirmDialog.alert(
        'Exit / FNF Settlement Required',
        `Cannot directly remove active faculty member "${this.selectedTeacher.fullName}".\n\nThis staff member has active batch assignments or issued library books. Institutional staff offboarding must be processed through "Exit / FNF Settlement" to complete departmental clearances, recover advances, and issue official relieving documents.`,
        'warning'
      );
      return;
    }

    const staffName = this.selectedTeacher?.fullName || 'this teacher profile';
    this.confirmDialog.danger(
      'Remove Staff Member',
      `Are you sure you want to remove "${staffName}"?\n\n⚠️ Note: Active staff with service history (Attendance, Payroll, or Advances) must be offboarded via 'Exit / FNF Settlement'. Direct removal is only permitted for fresh dummy/accidental entries.`
    ).subscribe(confirmed => {
      if (!confirmed) return;
      this.http.delete(`${this.api}/teachers/${id}`).subscribe({
        next: () => {
          this.selectedTeacher = null;
          this.loadTeachers();
          this.confirmDialog.alert('Staff Profile Removed', `Staff member profile for ${staffName} has been removed successfully.`, 'info');
        },
        error: e => {
          const msg = e?.error?.message || 'Failed to remove teacher.';
          this.confirmDialog.alert('Removal Blocked', msg, 'warning');
        }
      });
    });
  }
}
