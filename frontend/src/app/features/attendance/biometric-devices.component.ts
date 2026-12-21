import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule, ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize, timeout } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { AuthService } from '../../core/services/auth.service';
import { AttendanceSettingsDto } from '../teachers/teacher.models';
import {
  BiometricDevicesService,
  BiometricDeviceDto,
  BiometricDeviceModelDto,
  BiometricDevicePermissionsDto
} from '../../core/services/biometric-devices.service';
import { BiometricModelsDialogComponent } from './biometric-models-dialog.component';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';

type Device = BiometricDeviceDto;
interface EventLog {
  id: string; deviceId?: string; personType: string; biometricUserId: string;
  eventTime: string; deviceEventId?: string; status: string; errorMessage?: string;
  attendanceId?: string; receivedAt: string;
}
interface MappingPerson {
  id: string;
  personType: string;
  name: string;
  code: string;
  biometricUserId?: string;
  batchName?: string;
  className?: string;
  sectionName?: string;
  stream?: string;
  suggestedBiometricId?: string;
  isThumbEnrolled?: boolean;
  lastBiometricPunchAt?: string;
  staffRoleLabel?: string;
  isPendingUserAccount?: boolean;
  parentName?: string;
  mobileNumber?: string;
}

interface BiometricMappingPagedResult {
  items: MappingPerson[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  coachingCount: number;
  schoolCount: number;
  teacherCount: number;
  hybridCount?: number;
  allStudentCount?: number;
  pendingUserCount?: number;
}

@Component({
  selector: 'app-biometric-devices',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressBarModule,
    MatChipsModule,
    MatTooltipModule,
    MatPaginatorModule,
    MatSortModule,
    MatDialogModule,
    LocalDatetimePipe
],
  template: `
<div class="page-container">
  <div class="page-header">
    <div>
      <h1><mat-icon>fingerprint</mat-icon> Biometric, Face &amp; RFID Attendance Integration</h1>
      <p>Seamless real-time synchronization with {{ registeredModelsSummary }} attendance terminals.</p>
    </div>
    <div class="header-actions">
      @if (devicePermissions?.canManageModels) {
        <button color="primary" class="btn-header-action" (click)="openModelCatalog()" matButton="filled">
          <mat-icon>devices</mat-icon> <span>Model Catalog</span>
        </button>
      }
      @if (devicePermissions?.canCreateDevice) {
        <button color="primary" class="btn-header-action" (click)="toggleDeviceForm()" matButton="filled">
          <mat-icon>{{ showForm ? 'close' : 'add_circle' }}</mat-icon>
          <span>{{ showForm ? 'Close Form' : 'Add Biometric Terminal' }}</span>
        </button>
      }
    </div>
  </div>

  @if (loading && !activeBackfillDevice) {
    <mat-progress-bar mode="indeterminate"></mat-progress-bar>
  }

  <!-- Full-Page Faded Lock Overlay during Historical Date-Range Sync (prevents stray clicks & uses single progress indicator) -->
  @if (activeBackfillDevice; as bfDevice) {
    <div class="backfill-page-backdrop" role="dialog" aria-modal="true" aria-label="Historical Biometric Sync in Progress">
      <div class="backfill-lock-card">
        <div class="blc-header">
          <div class="blc-header-left">
            <div class="blc-icon-box">
              <mat-icon>cloud_sync</mat-icon>
            </div>
            <div>
              <h2 class="blc-title">Historical Biometric Sync In Progress</h2>
              <p class="blc-subtitle">
                <strong>{{ bfDevice.name }}</strong> · {{ bfDevice.backfillFromDate }} → {{ bfDevice.backfillToDate }}
              </p>
            </div>
          </div>
        </div>

        <div class="blc-body">
          <mat-progress-bar mode="indeterminate"></mat-progress-bar>

          <div class="blc-status-row">
            <mat-icon>{{ bfDevice.backfillStatus === 'InProgress' ? 'sync' : 'schedule' }}</mat-icon>
            <div>
              @if (bfDevice.backfillStatus === 'Queued') {
                <strong>Waiting for School PC Windows Bridge (~5 seconds)...</strong>
                <small>Once the latest <code>IMSERP.BiometricBridge.exe</code> sends its heartbeat, punches sync automatically in fast batches.</small>
              } @else {
                <strong>
                  Syncing Past Punches from Terminal...
                  @if ((bfDevice.backfillSyncedCount ?? 0) > 0) {
                    ({{ bfDevice.backfillSyncedCount }} event(s) pushed so far)
                  }
                </strong>
                <small>Please wait — the page is locked to prevent conflicting edits until sync completes.</small>
              }
            </div>
          </div>

          <div class="blc-footer">
            <span class="blc-hint">Need to pause or update School PC Bridge first?</span>
            <button type="button" color="warn" matButton="filled" class="blc-cancel-btn"
              (click)="cancelBackfill(bfDevice)" [disabled]="cancellingBackfillId === bfDevice.id">
              <mat-icon>close</mat-icon>
              <span>{{ cancellingBackfillId === bfDevice.id ? 'Cancelling...' : 'Cancel & Unlock Page' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  }

  <!-- Multi-Modal Biometric Live Sync Banner -->
  <mat-card class="hikvision-banner">
    <div class="banner-top">
      <div class="badge-title">
        <span class="status-indicator"></span>
        <mat-icon class="verified-icon">verified_user</mat-icon>
        <div>
          <h3>{{ registeredModelsSummary }} Live Sync Active</h3>
          <p>Real-time Face Recognition, Biometric Fingerprint &amp; RFID Card punches are automatically synced via the 1-Click Local Sync Bridge in Indian Standard Time (IST).</p>
        </div>
      </div>
      <span class="protocol-chip">Multi-Model ISAPI Ready</span>
    </div>

    <div class="guidelines-grid">
      <div class="guide-item">
        <mat-icon>network_check</mat-icon>
        <div>
          <strong>1. Network Setup</strong>
          <small>Assign a static LAN IP to the device using the terminal's UI or manufacturer discovery tool.</small>
        </div>
      </div>
      <div class="guide-item">
        <mat-icon>download_for_offline</mat-icon>
        <div>
          <strong>2. 1-Click Local Sync Bridge</strong>
          <small>Download the pre-configured IMSERP Biometric Bridge from your registered device card below and run it on any PC connected to the same Wi-Fi/LAN.</small>
        </div>
      </div>
      <div class="guide-item">
        <mat-icon>badge</mat-icon>
        <div>
          <strong>3. Person Enrollment</strong>
          <small>Register student/staff with User ID (or Roll No/Adm No), then enroll Face, Fingerprint, or tap RFID card.</small>
        </div>
      </div>
      <div class="guide-item">
        <mat-icon>schedule</mat-icon>
        <div>
          <strong>4. Auto In &amp; Out (IST)</strong>
          <small>1st punch of the day = Check-In, 2nd punch = Check-Out. Auto synced to attendance table.</small>
        </div>
      </div>
    </div>
  </mat-card>

  <mat-card class="mapping-card">
    <div class="section-heading">
      <div>
        <h2>Biometric &amp; RFID User Mapping</h2>
        <p>
          @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
            Select Coaching Student, School Student, or Teacher to map terminal IDs and RFID cards.
          } @else if (authService.hasCoachingModule()) {
            Select Coaching Student or Teacher to map terminal IDs and RFID cards.
          } @else {
            Select School Student or Teacher to map terminal IDs and RFID cards.
          }
        </p>
      </div>
      <button (click)="loadPagedMappings()" matButton="filled"><mat-icon>refresh</mat-icon> Refresh People</button>
    </div>

    <!-- Dynamic Subscription-Aware KPI Category Cards -->
    <div class="category-tabs-container">
      <div class="category-pills">
        <button type="button" class="pill-btn" [class.active]="activeCategory === 'AllStudents'" (click)="setCategory('AllStudents')">
          <mat-icon class="pill-icon">groups</mat-icon>
          <div class="pill-info">
            <span class="pill-title">All Students</span>
            <small class="pill-sub">{{ authService.hasSchoolModule() && authService.hasCoachingModule() ? 'School + Coaching Total' : (authService.hasCoachingModule() ? 'Coaching Students Total' : 'School Students Total') }}</small>
          </div>
          <span class="count-badge">{{ allStudentCount }}</span>
        </button>

        @if (authService.hasSchoolModule()) {
          <button type="button" class="pill-btn" [class.active]="activeCategory === 'School'" (click)="setCategory('School')">
            <mat-icon class="pill-icon">domain</mat-icon>
            <div class="pill-info">
              <span class="pill-title">School Only</span>
              <small class="pill-sub">Class &amp; Section Division</small>
            </div>
            <span class="count-badge">{{ schoolCount }}</span>
          </button>
        }

        @if (authService.hasCoachingModule()) {
          <button type="button" class="pill-btn" [class.active]="activeCategory === 'Coaching'" (click)="setCategory('Coaching')">
            <mat-icon class="pill-icon">school</mat-icon>
            <div class="pill-info">
              <span class="pill-title">Coaching Only</span>
              <small class="pill-sub">Batch-wise Enrollment</small>
            </div>
            <span class="count-badge">{{ coachingCount }}</span>
          </button>
        }

        @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
          <button type="button" class="pill-btn" [class.active]="activeCategory === 'Hybrid'" (click)="setCategory('Hybrid')">
            <mat-icon class="pill-icon">verified</mat-icon>
            <div class="pill-info">
              <span class="pill-title">School + Coaching</span>
              <small class="pill-sub">Dual Enrolled (Hybrid)</small>
            </div>
            <span class="count-badge">{{ hybridCount }}</span>
          </button>
        }

        <button type="button" class="pill-btn" [class.active]="activeCategory === 'Teacher'" (click)="setCategory('Teacher')">
          <mat-icon class="pill-icon">badge</mat-icon>
          <div class="pill-info">
            <span class="pill-title">Teachers &amp; Staff</span>
            <small class="pill-sub">Faculty, Admin &amp; ERP Users</small>
          </div>
          <span class="count-badge">{{ teacherCount }}</span>
        </button>
      </div>
    </div>

    <!-- Clean Filter Bar (Academic Class ➔ Section / Coaching Batch Cascade) -->
    <div class="filter-deck">
      <!-- Academic Class Filter (Shown for All Student Tabs: All Students, School Only, Coaching Only, School + Coaching) -->
      @if (activeCategory !== 'Teacher') {
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Academic Class</mat-label>
          <mat-select [(ngModel)]="mapping.className" (selectionChange)="onClassChange()">
            <mat-option value="">All Classes ({{ activeCategoryTotalCount }})</mat-option>
            @for (cls of classNames; track cls) {
              <mat-option [value]="cls">{{ cls }} ({{ getClassStudentCount(cls) }})</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      @if (activeCategory === 'School') {
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Section</mat-label>
          <mat-select [(ngModel)]="mapping.sectionName" (selectionChange)="onFilterChange()">
            <mat-option value="">{{ mapping.className ? 'All Sections in ' + mapping.className : 'All Sections' }} ({{ filteredClassPoolCount }})</mat-option>
            @for (sec of sectionNames; track sec) {
              <mat-option [value]="sec">Section {{ sec }} ({{ getSectionStudentCount(sec) }})</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      <!-- Coaching Batch Filter (Cascades dynamically from selected Academic Class; Coaching module only) -->
      @if (authService.hasCoachingModule() && (activeCategory === 'Coaching' || activeCategory === 'Hybrid' || activeCategory === 'AllStudents')) {
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Coaching Batch</mat-label>
          <mat-select [(ngModel)]="mapping.batchName" (selectionChange)="onFilterChange()">
            <mat-option value="">{{ mapping.className ? 'All Batches in ' + mapping.className : 'All Coaching Batches' }} ({{ filteredBatchPoolCount }})</mat-option>
            @for (batch of batchNames; track batch) {
              <mat-option [value]="batch">{{ batch }} ({{ getBatchStudentCount(batch) }})</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }

      @if (!showManualEdit) {
        <button color="primary" class="toggle-edit-btn" (click)="toggleManualEdit()" matButton="filled">
          <mat-icon>edit_note</mat-icon> Custom / RFID Card Entry
        </button>
      }
    </div>

    <!-- Collapsible Single Mapping Box (Visible ONLY when user clicks Edit or Custom) -->
    @if (showManualEdit) {
      <div class="manual-edit-panel">
        <div class="edit-panel-header">
          <div class="panel-title-wrap">
            <mat-icon class="panel-icon">edit</mat-icon>
            <div>
              <h4>{{ selectedPersonName ? 'Assign Biometric ID: ' + selectedPersonName : 'Manual Biometric / RFID Card Entry' }}</h4>
              <small>Type numeric ID or scan/tap 125kHz RFID card. Save button activates when ID is typed.</small>
            </div>
          </div>
          <button (click)="closeManualEdit()" matTooltip="Close editor" mat-icon-button>
            <mat-icon>close</mat-icon>
          </button>
        </div>
        <div class="edit-panel-body">
          <!-- Person Selector (if not already picked via table edit) -->
          @if (!selectedPersonName) {
            <mat-form-field appearance="outline" class="edit-field">
              <mat-label>Select Person</mat-label>
              <mat-select [(ngModel)]="mapping.personId" (selectionChange)="onPersonSelected()">
                @for (person of filteredPeople; track person) {
                  <mat-option [value]="person.id">
                    {{ person.name }} ({{ person.code }}{{ getAffiliationLabel(person) }})
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          <!-- Biometric User ID / RFID Card Input (Green Box) -->
          <mat-form-field appearance="outline" class="edit-field" [class.field-has-value]="mapping.biometricUserId.trim()">
            <mat-label>Biometric User ID / RFID Card No</mat-label>
            <input matInput [(ngModel)]="mapping.biometricUserId" placeholder="e.g. 101 or Card 0001234567">
            @if (mapping.biometricUserId.trim()) {
              <mat-icon matSuffix class="input-suffix-icon">check_circle</mat-icon>
            }
            <mat-hint>Enter ID to activate the Save Mapping button</mat-hint>
          </mat-form-field>
          <!-- Save Button (Red Mark): ONLY VISIBLE & ACTIVE WHEN TEXT IS IN THE GREEN BOX! -->
          <div class="edit-actions">
            @if (mapping.personId && mapping.biometricUserId.trim()) {
              <button color="primary" class="save-mapping-btn app-button-save"
                (click)="saveMapping()" matButton="filled">
                <mat-icon>save</mat-icon> Save Mapping
              </button>
            }
            <button (click)="closeManualEdit()" matButton="filled" class="app-button-cancel">
              Cancel
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Enrollment Directory Toolbar -->
    <div class="directory-toolbar">
      <div class="toolbar-info">
        <h3>
          <mat-icon class="dir-icon">contacts</mat-icon>
          {{ categoryTitle }} Enrollment Directory ({{ totalRecords }})
        </h3>
        <p [matTooltip]="'Pre-calculated unique biometric device IDs for ' + registeredModelsSummary + ' enrollment (Face / Finger / RFID).'" matTooltipPosition="below">
          Pre-calculated unique biometric device IDs for <strong>{{ registeredModelsSummary }}</strong> enrollment (Face, Fingerprint &amp; RFID card).
        </p>
      </div>
      <div class="toolbar-actions">
        @if (activeCategory === 'Teacher') {
          <button color="primary" class="toolbar-action-btn btn-enroll-admin" (click)="enrollAdminAsStaff()" [disabled]="enrollingAdmin" matTooltip="Enroll the logged-in Administrator as Staff to track biometric attendance" matButton="filled">
            <mat-icon>{{ isAdminEnrolled ? 'verified_user' : 'person_add' }}</mat-icon>
            <span>{{ isAdminEnrolled ? 'Admin Enrolled ✓' : '+ Enroll Admin as Staff' }}</span>
          </button>
          @if (serverPendingUserCount > 0) {
            <button color="primary" class="toolbar-action-btn btn-enroll-users" (click)="enrollAllUsersAsStaff()" [disabled]="enrollingUsers" matTooltip="Enroll all unlinked ERP Users (Admin, Accountant, Staff, etc.) and assign Biometric Device IDs" matButton="filled">
              <mat-icon>{{ enrollingUsers ? 'hourglass_top' : 'group_add' }}</mat-icon>
              <span>{{ enrollingUsers ? 'Enrolling...' : '+ Enroll ERP Users (' + serverPendingUserCount + ')' }}</span>
            </button>
          }
        }
        <button color="accent" class="toolbar-action-btn btn-auto-gen" (click)="autoGenerateIds(false)" [disabled]="autoGenerating" matTooltip="Auto-generate and save unique device IDs in database for all unmapped people in this category" matButton="filled">
          <mat-icon>{{ autoGenerating ? 'hourglass_top' : 'auto_fix_high' }}</mat-icon>
          <span>{{ autoGenerating ? 'Generating...' : '⚡ Auto-Generate All IDs' }}</span>
        </button>
        <button color="primary" class="toolbar-action-btn btn-print-sheet" (click)="printEnrollmentSheet()" matTooltip="Print physical checklist to carry to the biometric machine" matButton="filled">
          <mat-icon>print</mat-icon>
          <span>Print Enrollment Sheet</span>
        </button>
      </div>
    </div>

    @if (pagedPeople.length) {
      <div class="mobile-scroll-hint">
        <mat-icon>swipe</mat-icon> Scroll table horizontally to view all columns
      </div>
    }

    <!-- Single Loader Rule: Only ONE prominent loader during server fetch -->
    @if (isMappingsLoading) {
      <mat-progress-bar mode="indeterminate" class="table-loader-bar"></mat-progress-bar>
    }

    <!-- Responsive Enrollment Table with Server Sorting & Column Inline Filtering -->
    <div class="table-responsive">
      <table class="enroll-table" matSort (matSortChange)="onSortChange($event)">
        <thead>
          <!-- Row 1: Header Titles with Material Sort -->
          <tr class="header-main-row">
            <th class="col-sno">#</th>
            <th class="col-name" mat-sort-header="name">Name</th>
            <th class="col-code" mat-sort-header="code">
              {{ activeCategory === 'Teacher' ? 'Emp Code' : (activeCategory === 'Coaching' ? 'Coaching Roll' : 'Roll / Adm No') }}
            </th>
            <th class="col-group" mat-sort-header="group">
              {{ activeCategory === 'Teacher' ? 'Staff' : 'Stream & Class / Batch' }}
            </th>
            <th class="col-device-id" mat-sort-header="biometricId">Biometric Device ID</th>
            <th class="col-thumb">Thumb [✓]</th>
            <th class="col-action">Action</th>
          </tr>

          <!-- Row 2: Sub-Header Column Inline Filter Row -->
          <tr class="header-filter-row" [formGroup]="filterForm">
            <th class="col-sno filter-cell">
              <mat-icon class="sub-filter-icon" matTooltip="Server-Side Filters Active">filter_alt</mat-icon>
            </th>
            <th class="col-name filter-cell">
              <div class="filter-input-wrap">
                <mat-icon class="field-icon">search</mat-icon>
                <input type="text" formControlName="searchName" placeholder="Name / parent / mobile..." class="sub-filter-input">
                @if (filterForm.get('searchName')?.value) {
                  <button type="button" class="clear-cell-btn" (click)="clearFilterField('searchName')">✕</button>
                }
              </div>
            </th>
            <th class="col-code filter-cell">
              <div class="filter-input-wrap">
                <mat-icon class="field-icon">tag</mat-icon>
                <input type="text" formControlName="searchCode" placeholder="Search code..." class="sub-filter-input">
                @if (filterForm.get('searchCode')?.value) {
                  <button type="button" class="clear-cell-btn" (click)="clearFilterField('searchCode')">✕</button>
                }
              </div>
            </th>
            <th class="col-group filter-cell">
              <div class="filter-input-wrap">
                <mat-icon class="field-icon">domain</mat-icon>
                <input type="text" formControlName="searchGroup" placeholder="Filter batch/class..." class="sub-filter-input">
                @if (filterForm.get('searchGroup')?.value) {
                  <button type="button" class="clear-cell-btn" (click)="clearFilterField('searchGroup')">✕</button>
                }
              </div>
            </th>
            <th class="col-device-id filter-cell">
              <div class="filter-select-wrap">
                <select formControlName="mappingStatus" class="sub-filter-select">
                  <option value="all">All Status</option>
                  <option value="mapped">Mapped (Green)</option>
                  <option value="unmapped">Unmapped (Yellow)</option>
                  <option value="enrolled">Thumb Enrolled [✓]</option>
                  <option value="pending_thumb">Thumb Pending [ ]</option>
                </select>
              </div>
            </th>
            <th class="col-thumb filter-cell">
              <span class="thumb-summary-pill" matTooltip="Thumb enrolled count on current page">
                ✓ {{ enrolledInPageCount }}/{{ pagedPeople.length }}
              </span>
            </th>
            <th class="col-action filter-cell">
              <button type="button" class="btn-reset-filters" (click)="resetFilters()" matTooltip="Reset all filters">
                <mat-icon>restart_alt</mat-icon>
                <span>Reset</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (p of pagedPeople; track p.id; let i = $index) {
            <tr [class.unmapped-row]="!p.biometricUserId">
              <td class="col-sno">{{ (pageIndex * pageSize) + i + 1 }}</td>
              <td class="col-name">
                <strong [matTooltip]="p.name">{{ p.name }}</strong>
                @if (p.parentName || p.mobileNumber || ((p.personType === 'Teacher' || p.personType === 'User') && p.staffRoleLabel)) {
                  <div class="person-contact-meta">
                    @if (p.parentName) {
                      <span class="meta-parent" [matTooltip]="'Parent: ' + p.parentName">
                        <mat-icon>person_outline</mat-icon>{{ p.parentName }}
                      </span>
                    }
                    @if (p.mobileNumber) {
                      <span class="meta-mobile" [matTooltip]="'Mobile: ' + p.mobileNumber">
                        <mat-icon>call</mat-icon>{{ p.mobileNumber }}
                      </span>
                    }
                    @if ((p.personType === 'Teacher' || p.personType === 'User') && p.staffRoleLabel) {
                      <span class="meta-role" [matTooltip]="'Designation / Role: ' + p.staffRoleLabel">
                        <mat-icon>badge</mat-icon>{{ p.staffRoleLabel }}
                      </span>
                    }
                  </div>
                }
              </td>
              <td class="col-code"><span class="badge-code">{{ p.code || '—' }}</span></td>
              <td class="col-group">
                <div class="group-badge-container">
                  @if (p.isPendingUserAccount || p.personType === 'User') {
                    <span class="group-badge erp-user" matTooltip="ERP User account — click Apply or Enroll ERP Users to link Staff profile & assign Device ID">
                      👤 {{ p.staffRoleLabel || 'ERP User' }} • Pending Link
                    </span>
                  } @else if (p.personType === 'Teacher') {
                    @if (p.staffRoleLabel && p.staffRoleLabel !== 'Faculty' && p.staffRoleLabel !== 'Teacher') {
                      <span class="group-badge staff-admin">🪪 {{ p.staffRoleLabel }}</span>
                    } @else {
                      <span class="group-badge teacher">👨‍🏫 {{ p.staffRoleLabel || 'Teacher' }}</span>
                    }
                  } @else {
                    <div class="badge-primary-row">
                      @if (p.stream === 'Both') {
                        <span class="stream-pill dual-pill" matTooltip="Enrolled in both School & Coaching">✅ School + Coaching</span>
                      } @else if (p.stream === 'School') {
                        <span class="stream-pill school-pill" matTooltip="Enrolled in School Division Only">🏫 School Only</span>
                      } @else {
                        <span class="stream-pill coaching-pill" matTooltip="Enrolled in Coaching Division Only">🎓 Coaching Only</span>
                      }
                      @if (p.className) {
                        <span class="group-badge school secondary-badge" [matTooltip]="p.className + ((p.stream === 'School' || p.stream === 'Both') && p.sectionName ? ' - ' + p.sectionName : '')">🏫 {{ p.className }}{{ (p.stream === 'School' || p.stream === 'Both') && p.sectionName ? ' - ' + p.sectionName : '' }}</span>
                      }
                    </div>
                    @if (p.batchName) {
                      <div class="badge-secondary-row">
                        <span class="group-badge batch secondary-badge" [matTooltip]="p.batchName">📚 {{ p.batchName }}</span>
                      </div>
                    }
                  }
                </div>
              </td>
              <td class="col-device-id">
                @if (p.biometricUserId) {
                  <span class="bio-tag mapped" matTooltip="Mapped in Database">
                    <mat-icon>fingerprint</mat-icon> {{ p.biometricUserId }}
                  </span>
                }
                @if (!p.biometricUserId && p.suggestedBiometricId) {
                  <span class="bio-tag suggested" matTooltip="Auto-generated suggested ID">
                    <mat-icon>lightbulb</mat-icon> Suggested: <strong>{{ p.suggestedBiometricId }}</strong>
                  </span>
                }
                @if (!p.biometricUserId && !p.suggestedBiometricId) {
                  <span class="bio-tag unmapped">
                    <mat-icon>warning</mat-icon> Unmapped
                  </span>
                }
              </td>
              <td class="col-thumb">
                <button
                  type="button"
                  class="thumb-check-btn"
                  [class.enrolled]="p.isThumbEnrolled"
                  (click)="toggleThumbEnrollment(p)"
                  [matTooltip]="getThumbTooltip(p)">
                  @if (p.isThumbEnrolled) {
                    <span class="thumb-box checked">[ ✓ ]</span>
                    <span class="thumb-text">Enrolled</span>
                  } @else {
                    <span class="thumb-box">[ &nbsp; ]</span>
                    <span class="thumb-text">Mark ✓</span>
                  }
                </button>
              </td>
              <td class="col-action">
                @if (!p.biometricUserId && p.suggestedBiometricId) {
                  <button color="accent" class="btn-xs" (click)="quickAssignSuggested(p)" matTooltip="Assign this ID in DB now" matButton="filled">
                    <mat-icon>check_circle</mat-icon> Apply {{ p.suggestedBiometricId }}
                  </button>
                }
                <button type="button" class="btn-icon-xs" (click)="selectPersonForEdit(p)" matTooltip="Select for Edit">
                  <mat-icon>edit</mat-icon>
                </button>
              </td>
            </tr>
          }
          @if (!pagedPeople.length && !isMappingsLoading) {
            <tr>
              <td colspan="7" class="empty-cell">
                <div class="empty-state-wrap">
                  <mat-icon>search_off</mat-icon>
                  <span>No {{ activeCategory.toLowerCase() }} found matching current filters.</span>
                  <button class="btn-clear-empty" (click)="resetFilters()">Clear Filters</button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </table>

      <!-- Server-Side Material Paginator -->
      <mat-paginator
        [length]="totalRecords"
        [pageSize]="pageSize"
        [pageIndex]="pageIndex"
        [pageSizeOptions]="[10, 25, 50, 100, 150, 200, 300, 500]"
        (page)="onPageChange($event)"
        showFirstLastButtons
        class="enroll-paginator">
      </mat-paginator>
    </div>
  </mat-card>

  @if (showForm && (devicePermissions?.canCreateDevice || (editingId && devicePermissions?.canEditDevice))) {
    <mat-card class="form-card" [formGroup]="deviceForm">
      <div class="form-card-header">
        <h2>{{ editingId ? 'Edit Device Configuration' : 'Register Biometric / Face / RFID Terminal' }}</h2>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" style="min-width: 280px;">
          <mat-label>Select Platform Model (Dynamic Catalog)</mat-label>
          <mat-select formControlName="modelPreset" (selectionChange)="onModelPresetSelected($event.value)">
            @for (preset of deviceModels; track preset.id) {
              <mat-option [value]="preset.id">{{ preset.displayName }}</mat-option>
            }
            <mat-option value="__CUSTOM__">Other / Custom Terminal Model</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="form-grid">
        <mat-form-field appearance="outline">
          <mat-label>Device Name *</mat-label>
          <input matInput formControlName="name" placeholder="e.g. Main Gate Terminal">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Brand</mat-label>
          <input matInput formControlName="brand" placeholder="Manufacturer brand">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Model (Any Model Name)</mat-label>
          <input matInput formControlName="model" placeholder="Device model code">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Serial Number (from device label)</mat-label>
          <input matInput formControlName="serialNumber" placeholder="Device Serial Number">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>LAN / Wi-Fi IP Address</mat-label>
          <input matInput formControlName="ipAddress" placeholder="192.168.1.100">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Device Port (80 HTTP / 443 HTTPS)</mat-label>
          <input matInput type="number" formControlName="port">
        </mat-form-field>
      </div>
      <div class="actions">
        <button type="button" (click)="cancelForm()" matButton="filled" class="app-button-cancel">Cancel</button>
        <button type="button" color="primary" (click)="saveDevice()" [disabled]="deviceForm.invalid" matButton="filled" class="app-button-save">Save Device</button>
      </div>
    </mat-card>
  }

  <!-- Unified Biometric Bridge Sync Mode & Recovery Policy (Mutual Exclusion Toggle - 100% UI Dynamic) -->
  <mat-card class="bridge-policy-card">
    <div class="bpc-header">
      <div class="bpc-title-wrap">
        <div class="bpc-icon-box">
          <mat-icon>{{ syncModeControl.value === 'lookback' ? 'history' : 'date_range' }}</mat-icon>
        </div>
        <div>
          <h3>Bridge Offline Recovery &amp; Historical Punch Sync</h3>
          <p>
            @if (syncModeControl.value === 'lookback') {
              Auto-sync mode: When Bridge restarts, it automatically pulls missed punches from the last
              <strong>{{ lookbackForm.get('biometricLookbackDays')?.value || 2 }} day(s)</strong> via live Heartbeat.
            } @else {
              Date-range mode: Pull a specific past date range (up to 185 days, e.g. Nov–Dec) in one batch without changing daily polling.
            }
          </p>
        </div>
      </div>

      <div class="bpc-mode-toggle" role="tablist" aria-label="Biometric Recovery Sync Mode">
        <button type="button" class="bpc-mode-btn"
          [class.active]="syncModeControl.value === 'lookback'"
          (click)="setSyncMode('lookback')">
          <mat-icon>autorenew</mat-icon>
          <span>Auto Lookback (1–30 Days)</span>
        </button>
        <button type="button" class="bpc-mode-btn"
          [class.active]="syncModeControl.value === 'dateRange'"
          (click)="setSyncMode('dateRange')">
          <mat-icon>date_range</mat-icon>
          <span>Custom Date Range</span>
        </button>
      </div>
    </div>

    @if (syncModeControl.value === 'lookback') {
      <div class="bpc-presets-row">
        <span class="bpc-preset-label">Quick Window:</span>
        @for (d of [2, 7, 14, 30]; track d) {
          <button type="button" class="bpc-preset-pill"
            [class.active]="lookbackForm.get('biometricLookbackDays')?.value === d"
            (click)="setLookbackPreset(d)">
            {{ d }} Days
          </button>
        }
      </div>

      <form [formGroup]="lookbackForm" (ngSubmit)="saveLookbackPolicy()" class="bpc-form-row">
        <mat-form-field appearance="outline" class="bpc-days-field" subscriptSizing="dynamic">
          <mat-label>Sync Lookback Window (Days)</mat-label>
          <input matInput type="number" min="1" max="30" formControlName="biometricLookbackDays" />
          <mat-icon matIconPrefix>date_range</mat-icon>
        </mat-form-field>

        <div class="bpc-note">
          <mat-icon>sync</mat-icon>
          <span>Applies to both <strong>already running Windows Bridges</strong> (auto-synced via next Heartbeat) and <strong>new Bridge ZIP downloads</strong>.</span>
        </div>

        <button type="submit" color="primary" matButton="filled" class="bpc-save-btn"
          [disabled]="savingLookbackPolicy || lookbackForm.invalid">
          <mat-icon>{{ savingLookbackPolicy ? 'hourglass_empty' : 'save' }}</mat-icon>
          <span>{{ savingLookbackPolicy ? 'Saving...' : 'Save Sync Window' }}</span>
        </button>
      </form>
    } @else {
      <div class="bpc-presets-row">
        <span class="bpc-preset-label">Quick Range:</span>
        <button type="button" class="bpc-preset-pill" (click)="applyBackfillPreset('thisMonth')">This Month</button>
        <button type="button" class="bpc-preset-pill" (click)="applyBackfillPreset('lastMonth')">Last Month</button>
        <button type="button" class="bpc-preset-pill" (click)="applyBackfillPreset('last2Months')">Last 2 Months</button>
        <button type="button" class="bpc-preset-pill" (click)="applyBackfillPreset('last3Months')">Last 3 Months</button>
        <button type="button" class="bpc-preset-pill" (click)="applyBackfillPreset('last30Days')">Last 30 Days</button>
      </div>

      <form [formGroup]="backfillForm" (ngSubmit)="submitBackfillSync()" class="bpc-range-row">
        @if (devices.length > 1) {
          <mat-form-field appearance="outline" class="bpc-device-field" subscriptSizing="dynamic">
            <mat-label>Biometric Terminal</mat-label>
            <mat-select formControlName="deviceId">
              @for (d of devices; track d.id) {
                <mat-option [value]="d.id">{{ d.name }} ({{ d.serialNumber || d.ipAddress }})</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }

        <mat-form-field appearance="outline" class="bpc-date-field" subscriptSizing="dynamic">
          <mat-label>From Date (IST)</mat-label>
          <input matInput type="date" formControlName="fromDate" [max]="istToday" />
          <mat-icon matIconPrefix>event</mat-icon>
        </mat-form-field>

        <mat-form-field appearance="outline" class="bpc-date-field" subscriptSizing="dynamic">
          <mat-label>To Date (IST)</mat-label>
          <input matInput type="date" formControlName="toDate" [max]="istToday" />
          <mat-icon matIconPrefix>event_available</mat-icon>
        </mat-form-field>

        <div class="bpc-note">
          <mat-icon>verified_user</mat-icon>
          <span>
            @if (backfillRangeError) {
              <strong class="bpc-err-text">{{ backfillRangeError }}</strong>
            } @else {
              Selected: <strong>{{ backfillDaysCount }} day(s)</strong> · Already processed punches are auto-skipped cleanly.
            }
          </span>
        </div>

        <button type="submit" color="primary" matButton="filled" class="bpc-save-btn"
          [disabled]="submittingBackfill || backfillForm.invalid || !!backfillRangeError || !devices.length || isSelectedDeviceBackfillBusy">
          <mat-icon>{{ submittingBackfill ? 'hourglass_empty' : 'cloud_sync' }}</mat-icon>
          <span>
            {{ isSelectedDeviceBackfillBusy ? 'Sync Running...'
               : (submittingBackfill ? 'Queueing...' : 'Start Past Date Sync') }}
          </span>
        </button>
      </form>
    }
  </mat-card>

  <div class="device-grid">
    @for (device of devices; track device) {
      <mat-card class="device-card">
        <div class="device-heading">
          <mat-icon class="dev-icon">devices</mat-icon>
          <div>
            <strong>{{device.name}}</strong>
            <small>{{device.brand || 'Biometric'}} {{device.model || 'Terminal'}}@if (device.branchName) { · {{device.branchName}} }</small>
          </div>
          <span class="status" [class.ready]="device.status === 'Online'">{{device.status}}</span>
        </div>
        <div class="device-meta">
          <span>Serial: <strong>{{device.serialNumber || 'Not set'}}</strong></span>
          <span>IP: <strong>{{device.ipAddress || 'No IP'}}:{{device.port}}</strong></span>
        </div>
        @if (device.lastError) {
          <small class="error">{{device.lastError}}</small>
        }
        @if (device.backfillStatus) {
          <div class="backfill-status-strip"
               [class.queued]="device.backfillStatus === 'Queued'"
               [class.progress]="device.backfillStatus === 'InProgress'"
               [class.completed]="device.backfillStatus === 'Completed'"
               [class.failed]="device.backfillStatus === 'Failed'">
            <mat-icon>
              {{ device.backfillStatus === 'Completed' ? 'task_alt'
                 : (device.backfillStatus === 'Failed' ? 'error_outline'
                 : (device.backfillStatus === 'InProgress' ? 'sync' : 'schedule')) }}
            </mat-icon>
            <div class="bfs-text">
              @if (device.backfillStatus === 'Queued') {
                <span><strong>Past Sync Queued:</strong> {{ device.backfillFromDate }} → {{ device.backfillToDate }} · Waiting for Bridge heartbeat (requires updated Bridge EXE on PC)</span>
              } @else if (device.backfillStatus === 'InProgress') {
                <span><strong>Syncing Past Punches:</strong> {{ device.backfillFromDate }} → {{ device.backfillToDate }} · Running on local PC...</span>
              } @else if (device.backfillStatus === 'Completed') {
                <span>
                  <strong>Last Range Sync:</strong> {{ device.backfillFromDate }} → {{ device.backfillToDate }}
                  · <strong>{{ device.backfillSyncedCount ?? 0 }}</strong> punch(es) pulled
                  @if (device.backfillCompletedAt) { · {{ device.backfillCompletedAt | localDatetime:'shortDatetime' }} }
                </span>
              } @else {
                <span><strong>Range Sync Failed ({{ device.backfillFromDate }} → {{ device.backfillToDate }}):</strong> {{ device.backfillError || 'Bridge reported an error.' }}</span>
              }
            </div>
            @if (device.backfillStatus === 'Queued' || device.backfillStatus === 'InProgress') {
              <button type="button" class="bfs-cancel-btn" (click)="cancelBackfill(device)"
                [disabled]="cancellingBackfillId === device.id" matTooltip="Cancel / reset this past date sync job">
                <mat-icon>close</mat-icon> Cancel
              </button>
            }
          </div>
        }
        <div class="actions">
          <button color="primary" (click)="downloadBridge(device)" [disabled]="downloadingBridgeId === device.id" matButton="filled" matTooltip="Download pre-configured Windows Sync Bridge ZIP for this device">
            <mat-icon>download</mat-icon> {{ downloadingBridgeId === device.id ? 'Preparing ZIP...' : 'Download Sync Bridge' }}
          </button>
          <button (click)="testConnection(device)" matButton="outlined" matTooltip="Direct TCP Socket Test (for local/public IP)">
            <mat-icon>sync</mat-icon> Test
          </button>
          @if (devicePermissions?.canEditDevice) {
            <button (click)="editDevice(device)" matTooltip="Edit device" mat-icon-button>
              <mat-icon>edit</mat-icon>
            </button>
          }
          @if (devicePermissions?.canDeleteDevice) {
            <button (click)="deleteDevice(device)" color="warn" matTooltip="Remove device" mat-icon-button>
              <mat-icon>delete_outline</mat-icon>
            </button>
          }
          @if (devicePermissions && !devicePermissions.canEditDevice) {
            <span class="platform-managed-pill" matTooltip="Hardware configuration is managed securely by Platform Administrator">
              <mat-icon>lock</mat-icon> Platform Managed
            </span>
          }
        </div>
      </mat-card>
    }
    @if (!devices.length) {
      <mat-card class="empty-device-card">
        <div class="empty-device-main">
          <div class="empty-device-icon-box">
            <mat-icon>devices_other</mat-icon>
          </div>
          <div class="empty-device-text">
            <h3>No Biometric Terminals Registered Yet</h3>
            <p>
              {{ devicePermissions?.canCreateDevice
                ? 'Register any Face, Fingerprint, or RFID biometric terminal to monitor live status, IP configuration, and auto-sync.'
                : 'Biometric terminal provisioning is managed by your Platform Administrator. Please contact platform support to register a terminal for this campus.' }}
            </p>
          </div>
        </div>
        @if (devicePermissions?.canCreateDevice) {
          <button color="primary" class="btn-empty-add-device" (click)="prefillDefaultTerminal(); showForm = true" matButton="filled">
            <mat-icon>settings_suggest</mat-icon>
            <span>Add Biometric Terminal</span>
          </button>
        }
      </mat-card>
    }
  </div>

  <mat-card class="simulation-card" [formGroup]="simulationForm">
    <div class="section-heading">
      <div>
        <h2>Test Punch Simulation</h2>
        <p>Instantly test fingerprint or RFID punches to verify live Check-In &amp; Check-Out behavior in IST.</p>
      </div>
      <button type="button" (click)="loadEvents()" [disabled]="eventsLoading" matButton="filled">
        <mat-icon>{{eventsLoading ? 'sync' : 'refresh'}}</mat-icon> {{eventsLoading ? 'Refreshing...' : 'Refresh Events'}}
      </button>
    </div>
    <div class="form-grid">
      <mat-form-field appearance="outline">
        <mat-label>Person Type</mat-label>
        <mat-select formControlName="personType">
          @if (authService.hasCoachingModule()) {
            <mat-option value="Coaching Student">📚 Coaching Student</mat-option>
          }
          @if (authService.hasSchoolModule()) {
            <mat-option value="School Student">🏫 School Student</mat-option>
          }
          <mat-option value="Teacher">👨‍🏫 Teacher / Staff</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Biometric User ID / RFID Card No</mat-label>
        <input matInput formControlName="biometricUserId" placeholder="Mapped ID / Roll No / Card No">
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Device Event ID</mat-label>
        <input matInput formControlName="eventId" placeholder="Optional unique event ID">
      </mat-form-field>
      <mat-form-field appearance="outline" class="device-full-width">
        <mat-label>Device</mat-label>
        <mat-select formControlName="deviceId">
          <mat-option [value]="''">Multi-Modal ISAPI Push Adapter (Default)</mat-option>
          @for (device of devices; track device.id) {
            <mat-option [value]="device.id">{{device.name}}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
    <div class="actions">
      <button type="button" color="primary" (click)="simulatePunch()" [disabled]="!simulationForm.controls.biometricUserId.value || simulating" matButton="filled">
        <mat-icon>fingerprint</mat-icon> Trigger Live Punch
      </button>
      @if (message) {
        <span class="message">{{message}}</span>
      }
    </div>
  </mat-card>

  <mat-card class="events-card">
    <div class="section-heading">
      <div>
        <h2>Recent Biometric &amp; RFID Events <small>(IST - Asia/Kolkata)</small></h2>
        <p>Live stream of attendance punches (Auto-polling every 5 seconds).</p>
      </div>
      <div class="events-actions">
        <button (click)="toggleLiveSync()" [class.live-active]="isLiveSync" matTooltip="Toggle 5-second automatic polling" matButton="filled">
          <mat-icon>{{ isLiveSync ? 'sync' : 'sync_disabled' }}</mat-icon>
          {{ isLiveSync ? 'Live Sync Active (5s)' : 'Live Sync Paused' }}
        </button>
        <button (click)="loadEvents()" [disabled]="eventsLoading" matButton="filled">
          <mat-icon>{{eventsLoading ? 'sync' : 'refresh'}}</mat-icon> Refresh
        </button>
      </div>
    </div>
    @for (event of events; track event.id) {
      <div class="event-row">
        <span class="event-icon"><mat-icon>fingerprint</mat-icon></span>
        <div>
          <strong>{{event.personType}} / {{event.biometricUserId}}</strong>
          <small>{{event.eventTime | localDatetime:'datetime'}} · {{event.deviceEventId || 'No event ID'}}</small>
          @if (event.errorMessage) {
            <small class="event-error">{{event.errorMessage}}</small>
          }
        </div>
        <span class="event-status" [class.processed]="event.status === 'Processed'" [class.failed]="event.status === 'Failed'">{{event.status}}</span>
        @if (event.status === 'Failed') {
          <button (click)="retryEvent(event)" matTooltip="Retry failed event" mat-icon-button>
            <mat-icon>replay</mat-icon>
          </button>
        }
      </div>
    }
    @if (!events.length && !eventsLoading) {
      <p class="empty-text">No biometric events received yet.</p>
    }
    @if (eventsTotalCount > 0 || events.length > 0) {
      <mat-paginator
        [length]="eventsTotalCount"
        [pageSize]="eventsPageSize"
        [pageIndex]="eventsPageIndex"
        [pageSizeOptions]="[10, 25, 50, 100, 150, 200, 500, 1000]"
        (page)="onEventsPageChange($event)"
        showFirstLastButtons
        class="enroll-paginator events-paginator">
      </mat-paginator>
    }
  </mat-card>
</div>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
:host {
  display: block;
  width: 100%;
}
.backfill-page-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.backfill-lock-card {
  width: 100%;
  max-width: 540px;
  background: #ffffff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.35);
  border: 1px solid #bfdbfe;
}
.blc-header {
  padding: 18px 22px;
  background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
  border-bottom: 1px solid #bfdbfe;
}
.blc-header-left {
  display: flex;
  align-items: center;
  gap: 14px;
}
.blc-icon-box {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #2563eb;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
  flex-shrink: 0;
}
.blc-title {
  margin: 0;
  font-size: 1.06rem;
  font-weight: 700;
  color: #1e3a8a;
}
.blc-subtitle {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: #3b82f6;
}
.blc-subtitle strong {
  color: #1e40af;
}
.blc-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.blc-status-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}
.blc-status-row mat-icon {
  color: #2563eb;
  margin-top: 2px;
  flex-shrink: 0;
}
.blc-status-row strong {
  display: block;
  font-size: 0.9rem;
  color: #0f172a;
}
.blc-status-row small {
  display: block;
  margin-top: 3px;
  font-size: 0.78rem;
  color: #475569;
  line-height: 1.45;
}
.blc-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.blc-hint {
  font-size: 0.78rem;
  color: #64748b;
}
.blc-cancel-btn {
  border-radius: 999px !important;
  font-weight: 700 !important;
  height: 38px !important;
  padding: 0 16px !important;
}
.page-container {
  padding: 0 0 40px;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.page-header h1 {
  margin: 0;
  color: #1e3a8a;
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  display: flex;
  align-items: center;
  gap: 10px;
  line-height: 1.3;

  mat-icon {
    font-size: 24px;
    width: 24px;
    height: 24px;
    color: #2563eb;
    flex-shrink: 0;
  }
}
.page-header p, .section-heading p {
  margin: 3px 0 0;
  color: #64748b;
  font-size: 0.84rem;
  line-height: 1.4;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap;
  flex-shrink: 0;

  .btn-header-action,
  button {
    white-space: nowrap !important;
    display: inline-flex !important;
    align-items: center !important;
    gap: 6px !important;
    padding: 0 16px !important;
    height: 40px !important;
    min-height: 40px !important;
    line-height: 40px !important;
    font-size: 0.85rem !important;
    font-weight: 600 !important;
    border-radius: 8px !important;
    flex-shrink: 0 !important;

    .mdc-button__label {
      display: inline-flex !important;
      align-items: center !important;
      gap: 6px !important;
      white-space: nowrap !important;
      word-break: keep-all !important;
    }

    mat-icon {
      font-size: 18px !important;
      width: 18px !important;
      height: 18px !important;
      line-height: 18px !important;
      margin-right: 2px !important;
    }
  }
}
.hikvision-banner {
  background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 40%, #e0f2fe 100%);
  border: 1px solid #86efac;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
}
.banner-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 14px;
}
.badge-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.status-indicator {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #16a34a;
  box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.2);
  display: inline-block;
}
.verified-icon {
  color: #16a34a;
  font-size: 28px;
  width: 28px;
  height: 28px;
}
.badge-title h3 {
  margin: 0;
  color: #14532d;
  font-size: 1.15rem;
  font-weight: 700;
}
.badge-title p {
  margin: 2px 0 0;
  color: #166534;
  font-size: 0.88rem;
}
.protocol-chip {
  background: #15803d;
  color: #ffffff;
  padding: 4px 12px;
  border-radius: 20px;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.5px;
}
.webhook-container {
  background: #ffffff;
  border: 1px solid #bbf7d0;
  border-radius: 8px;
  padding: 12px 16px;
  margin-bottom: 16px;
}
.webhook-label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #1e3a8a;
  font-size: 0.82rem;
  font-weight: 600;
  margin-bottom: 6px;
}
.webhook-label mat-icon {
  font-size: 18px;
  width: 18px;
  height: 18px;
}
.webhook-code-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.webhook-code-row code {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 8px 12px;
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 0.95rem;
  color: #0f172a;
  flex: 1;
  word-break: break-all;
}
.guidelines-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
.guide-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: rgba(255, 255, 255, 0.7);
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(134, 239, 172, 0.4);
}
.guide-item mat-icon {
  color: #2563eb;
  font-size: 22px;
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 22px;
  margin-top: 2px;
}
.guide-item > div {
  min-width: 0;
}
.guide-item strong {
  display: block;
  font-size: 0.85rem;
  color: #1e293b;
}
.guide-item small {
  display: block;
  font-size: 0.76rem;
  color: #475569;
  line-height: 1.3;
}
.form-card, .mapping-card, .simulation-card, .events-card {
  padding: 22px;
  border-radius: 12px;
}
.form-card-header, .section-heading, .device-heading, .actions {
  display: flex;
  align-items: center;
}
.form-card-header, .section-heading {
  justify-content: space-between;
  margin-bottom: 16px;
}
.form-card-header h2, .section-heading h2, .events-card h2 {
  margin: 0;
  color: #1e3a8a;
  font-size: 1.15rem;
  font-weight: 700;
}
.category-tabs-container {
  margin-bottom: 20px;
}
.category-pills {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
}
@media (max-width: 1400px) {
  .category-pills {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .category-pills {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.pill-btn {
  display: flex !important;
  align-items: center !important;
  gap: 10px !important;
  padding: 12px 14px !important;
  background: #ffffff !important;
  border: 2px solid #e2e8f0 !important;
  border-radius: 12px !important;
  cursor: pointer !important;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
  text-align: left !important;
  position: relative !important;
  width: 100% !important;
  box-sizing: border-box !important;
  height: auto !important;
  min-height: 68px !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05) !important;
}
.stream-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;

  &.school-pill {
    background: #ecfdf5;
    color: #047857;
    border: 1px solid #a7f3d0;
  }

  &.coaching-pill {
    background: #eff6ff;
    color: #1d4ed8;
    border: 1px solid #bfdbfe;
  }

  &.dual-pill {
    background: #faf5ff;
    color: #7e22ce;
    border: 1px solid #e9d5ff;
  }
}
.pill-btn:hover {
  background: #f8fafc !important;
  border-color: #93c5fd !important;
  transform: translateY(-2px);
  box-shadow: 0 6px 16px -2px rgba(0, 0, 0, 0.08) !important;
}
.pill-btn.active {
  background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%) !important;
  border-color: #2563eb !important;
  box-shadow: 0 4px 14px -2px rgba(37, 99, 235, 0.25) !important;
}
.pill-icon {
  font-size: 30px !important;
  width: 30px !important;
  height: 30px !important;
  color: #64748b !important;
  flex-shrink: 0 !important;
}
.pill-btn.active .pill-icon {
  color: #2563eb !important;
}
.pill-info {
  display: flex !important;
  flex-direction: column !important;
  flex: 1 !important;
  min-width: 0 !important;
  gap: 3px !important;
}
.pill-title {
  font-size: 0.98rem !important;
  font-weight: 700 !important;
  color: #0f172a !important;
  line-height: 1.3 !important;
  white-space: normal !important;
  word-break: break-word !important;
}
.pill-btn.active .pill-title {
  color: #1e40af !important;
}
.pill-sub {
  font-size: 0.78rem !important;
  color: #64748b !important;
  line-height: 1.25 !important;
  white-space: normal !important;
  word-break: break-word !important;
}
.pill-btn.active .pill-sub {
  color: #2563eb !important;
}
.count-badge {
  background: #f1f5f9 !important;
  color: #475569 !important;
  padding: 4px 10px !important;
  border-radius: 20px !important;
  font-size: 0.8rem !important;
  font-weight: 700 !important;
  border: 1px solid #cbd5e1 !important;
  flex-shrink: 0 !important;
  margin-left: auto !important;
}
.pill-btn.active .count-badge {
  background: #2563eb !important;
  color: #ffffff !important;
  border-color: #2563eb !important;
  box-shadow: 0 2px 4px rgba(37, 99, 235, 0.3) !important;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.device-full-width {
  grid-column: 1 / -1;
  width: 100%;
}
.filter-deck {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.filter-field {
  min-width: 240px;
  flex: 1;
}
.toggle-edit-btn {
  height: 48px;
  border-radius: 8px;
  margin-bottom: 22px;
}
.manual-edit-panel {
  background: #f8fafc;
  border: 1.5px solid #bfdbfe;
  border-radius: 12px;
  padding: 16px 20px;
  margin: 12px 0 20px;
  animation: panelSlideIn 0.25s ease-in-out;
}
@keyframes panelSlideIn {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: translateY(0); }
}
.edit-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 10px;
}
.panel-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}
.panel-icon {
  color: #2563eb;
  font-size: 22px;
  width: 22px;
  height: 22px;
}
.panel-title-wrap h4 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #1e3a8a;
}
.panel-title-wrap small {
  color: #64748b;
  font-size: 0.8rem;
}
.edit-panel-body {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
  align-items: start;
}
.field-has-value input {
  font-weight: 700;
  color: #15803d;
}
.input-suffix-icon {
  color: #16a34a;
  font-size: 20px;
}
.edit-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 56px;
}
.save-mapping-btn {
  background: #2563eb !important;
  color: #ffffff !important;
  font-weight: 600;
}
.directory-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid #e2e8f0;
  flex-wrap: nowrap;
}
.toolbar-info {
  flex: 1;
  min-width: 0;
}
.toolbar-info h3 {
  margin: 0;
  color: #1e3a8a;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.05rem;
  font-weight: 700;
}
.dir-icon {
  color: #2563eb;
  font-size: 20px;
  width: 20px;
  height: 20px;
}
.toolbar-info p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 0.85rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: help;
}
.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
.toolbar-action-btn {
  white-space: nowrap !important;
  height: 38px !important;
  min-height: 38px !important;
  line-height: 38px !important;
  padding: 0 12px !important;
  border-radius: 8px !important;
  font-size: 0.82rem !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0 !important;

  .mdc-button__label {
    display: inline-flex !important;
    align-items: center !important;
    gap: 5px !important;
    white-space: nowrap !important;
  }

  mat-icon {
    font-size: 17px !important;
    width: 17px !important;
    height: 17px !important;
    line-height: 17px !important;
    margin-right: 2px !important;
  }
}
.mobile-scroll-hint {
  display: none;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: #64748b;
  margin-top: 12px;
  margin-bottom: -4px;
}
.mobile-scroll-hint mat-icon {
  font-size: 16px;
  width: 16px;
  height: 16px;
  color: #3b82f6;
}
.table-responsive {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  margin-top: 14px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  box-sizing: border-box;
  display: block;
}
.table-loader-bar {
  margin-bottom: -4px;
  height: 4px;
  border-radius: 4px 4px 0 0;
  z-index: 5;
  position: relative;
}
.enroll-table {
  width: 100%;
  min-width: 680px;
  border-collapse: collapse;
  white-space: nowrap;
}
.enroll-table th {
  background: #f8fafc;
  color: #475569;
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 12px 14px;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
}
.header-main-row th {
  background: #f1f5f9;
  color: #1e3a8a;
  user-select: none;
}
.header-filter-row th {
  background: #f8fafc;
  padding: 8px 10px;
  border-bottom: 2px solid #cbd5e1;
  vertical-align: middle;
}
.sub-filter-icon {
  font-size: 18px;
  width: 18px;
  height: 18px;
  color: #2563eb;
  margin: 0 auto;
  display: block;
}
.filter-input-wrap {
  display: flex;
  align-items: center;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 2px 8px;
  gap: 6px;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: all 0.2s ease;
}
.filter-input-wrap:focus-within {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
}
.filter-input-wrap .field-icon {
  font-size: 15px;
  width: 15px;
  height: 15px;
  color: #94a3b8;
  flex-shrink: 0;
}
.sub-filter-input {
  border: none;
  outline: none;
  width: 100%;
  font-size: 0.8rem;
  color: #0f172a;
  padding: 4px 0;
  background: transparent;
  min-width: 90px;
}
.clear-cell-btn {
  background: none;
  border: none;
  font-size: 12px;
  color: #94a3b8;
  cursor: pointer;
  padding: 0 4px;
  line-height: 1;
}
.clear-cell-btn:hover {
  color: #dc2626;
}
.filter-select-wrap {
  width: 100%;
}
.sub-filter-select {
  width: 100%;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 0.8rem;
  background: #ffffff;
  color: #0f172a;
  outline: none;
  cursor: pointer;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: all 0.2s ease;
}
.sub-filter-select:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
}
.btn-reset-filters {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #475569;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}
.btn-reset-filters mat-icon {
  font-size: 14px;
  width: 14px;
  height: 14px;
}
.btn-reset-filters:hover {
  background: #fee2e2;
  border-color: #fca5a5;
  color: #b91c1c;
}
.enroll-paginator {
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  border-radius: 0 0 8px 8px;
}
.empty-state-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px;
  color: #64748b;
}
.empty-state-wrap mat-icon {
  font-size: 36px;
  width: 36px;
  height: 36px;
  color: #94a3b8;
}
.btn-clear-empty {
  margin-top: 4px;
  background: #2563eb;
  color: #ffffff;
  border: none;
  padding: 6px 14px;
  border-radius: 6px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.btn-clear-empty:hover {
  background: #1d4ed8;
}
.enroll-table td {
  padding: 11px 14px;
  border-bottom: 1px solid #f1f5f9;
  font-size: 0.88rem;
  color: #1e293b;
}
.enroll-table tbody tr:hover {
  background: #f8fafc;
}
.enroll-table tbody tr.unmapped-row {
  background: #fffdf7;
}
.col-sno {
  width: 44px;
  min-width: 36px;
  color: #94a3b8;
  text-align: center;
}
.col-name {
  min-width: 170px;
  max-width: 240px;
}
.col-name strong {
  display: block;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.person-contact-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 3px;
}
.person-contact-meta .meta-parent,
.person-contact-meta .meta-mobile,
.person-contact-meta .meta-role {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.74rem;
  line-height: 1.25;
  color: #475569;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.person-contact-meta .meta-mobile {
  color: #1d4ed8;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.person-contact-meta .meta-role {
  color: #0f766e;
  font-weight: 600;
}
.person-contact-meta mat-icon {
  font-size: 13px;
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  opacity: 0.85;
}
.badge-code {
  background: #f1f5f9;
  color: #334155;
  padding: 3px 8px;
  border-radius: 6px;
  font-family: monospace;
  font-size: 0.82rem;
  font-weight: 600;
}
.col-code {
  width: 95px;
  min-width: 80px;
  white-space: nowrap;
}
.col-group {
  min-width: 210px;
  max-width: 320px;
  overflow: hidden;
}
.group-badge-container {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 3px;
  max-width: 100%;
  overflow: hidden;
}
.badge-primary-row,
.badge-secondary-row {
  display: flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  width: 100%;
  overflow: hidden;
}
.hybrid-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
  color: #b45309;
  border: 1px solid #fcd34d;
  border-radius: 10px;
  padding: 1px 7px;
  font-size: 0.71rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.25;
  box-shadow: 0 1px 2px rgba(245, 158, 11, 0.12);
  white-space: nowrap;
  flex-shrink: 0;
}
.group-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.25;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
  transition: all 0.15s ease;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex-shrink: 1;
}
.group-badge.secondary-badge {
  font-size: 0.74rem;
  padding: 2px 7px;
  border-radius: 5px;
  opacity: 0.9;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group-badge.school {
  background: #f0fdf4;
  color: #15803d;
  border: 1px solid #bbf7d0;
}
.group-badge.batch {
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #bfdbfe;
}
.group-badge.teacher {
  background: #faf5ff;
  color: #7e22ce;
  border: 1px solid #e9d5ff;
}
.group-badge.staff-admin {
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #bfdbfe;
}
.group-badge.erp-user {
  background: #fffbeb;
  color: #b45309;
  border: 1px solid #fde68a;
}
.btn-enroll-users {
  background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%) !important;
  color: #ffffff !important;
}
.col-device-id {
  width: 140px;
  min-width: 125px;
  white-space: nowrap;
}
.bio-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
}
.bio-tag mat-icon {
  font-size: 15px;
  width: 15px;
  height: 15px;
}
.bio-tag.mapped {
  background: #dcfce7;
  color: #15803d;
  border: 1px solid #86efac;
}
.bio-tag.suggested {
  background: #fef9c3;
  color: #854d0e;
  border: 1px solid #fde047;
}
.bio-tag.unmapped {
  background: #fee2e2;
  color: #b91c1c;
  border: 1px solid #fca5a5;
}
.col-thumb {
  width: 120px;
  min-width: 110px;
  white-space: nowrap;
  text-align: center;
}
.thumb-summary-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 8px;
  border-radius: 6px;
  background: #f0fdf4;
  color: #15803d;
  border: 1px solid #bbf7d0;
  font-size: 0.74rem;
  font-weight: 700;
}
.thumb-check-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px dashed #cbd5e1;
  background: #f8fafc;
  color: #64748b;
  transition: all 0.15s ease;
  white-space: nowrap;

  .thumb-box {
    font-family: monospace;
    font-weight: 800;
    font-size: 0.82rem;
  }

  &:hover {
    background: #eff6ff;
    border-color: #93c5fd;
    color: #1d4ed8;
  }

  &.enrolled {
    border: 1px solid #86efac;
    background: #dcfce7;
    color: #15803d;

    .thumb-box.checked {
      color: #15803d;
    }

    &:hover {
      background: #bbf7d0;
      border-color: #4ade80;
    }
  }
}
.btn-xs {
  font-size: 0.78rem;
  line-height: 28px;
  padding: 0 10px;
}
.btn-xs mat-icon {
  font-size: 16px;
  width: 16px;
  height: 16px;
  margin-right: 4px;
}
.btn-icon-xs {
  width: 30px !important;
  height: 30px !important;
  min-width: 30px !important;
  max-width: 30px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 50% !important;
  aspect-ratio: 1 / 1 !important;
  box-sizing: border-box !important;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #475569;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  outline: none;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);

  mat-icon {
    font-size: 16px !important;
    width: 16px !important;
    height: 16px !important;
    line-height: 16px !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    margin: 0 !important;
    padding: 0 !important;
    color: #475569;
    transition: color 0.15s ease;
  }

  &:hover {
    background: #eff6ff;
    border-color: #93c5fd;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.18), 0 0 8px rgba(37, 99, 235, 0.28) !important;
    transform: scale(1.08);

    mat-icon {
      color: #2563eb;
    }
  }

  &:active {
    transform: scale(0.94);
  }
}
.empty-cell {
  text-align: center;
  padding: 30px;
  color: #64748b;
  font-style: italic;
}
.col-action {
  text-align: right;
  white-space: nowrap;
  width: 110px;
  min-width: 95px;
}
.header-main-row th.col-action {
  text-align: right;
}
.header-filter-row th.col-action {
  text-align: right;
}
.col-span-2 {
  grid-column: 1 / -1;
}
.actions {
  justify-content: flex-end;
  gap: 10px;
  margin-top: 10px;
}
/* Biometric Bridge Offline Lookback Policy Card */
.bridge-policy-card {
  margin-bottom: 18px;
  padding: 16px 20px;
  border-radius: 12px;
  border: 1px solid #bfdbfe;
  background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.06);
}
.bpc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.bpc-title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1 1 360px;
}
.bpc-icon-box {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #2563eb;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.bpc-title-wrap h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
  color: #1e3a8a;
}
.bpc-title-wrap p {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: #475569;
  line-height: 1.4;
}
.bpc-presets {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.bpc-mode-toggle {
  display: inline-flex;
  align-items: center;
  padding: 4px;
  background: #e2e8f0;
  border-radius: 999px;
  gap: 4px;
  flex-wrap: wrap;
}
.bpc-mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: transparent;
  color: #475569;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 7px 14px;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.16s ease;
  white-space: nowrap;
}
.bpc-mode-btn mat-icon {
  font-size: 16px;
  width: 16px;
  height: 16px;
}
.bpc-mode-btn.active {
  background: #2563eb;
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
}
.bpc-presets-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.bpc-preset-label {
  font-size: 0.78rem;
  font-weight: 700;
  color: #475569;
  margin-right: 4px;
}
.bpc-range-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.bpc-device-field {
  width: 220px;
  flex-shrink: 0;
}
.bpc-date-field {
  width: 175px;
  flex-shrink: 0;
}
.bpc-err-text {
  color: #b91c1c;
}
.bfs-text {
  flex: 1 1 auto;
  min-width: 0;
}
.bfs-cancel-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid #fca5a5;
  background: #ffffff;
  color: #b91c1c;
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
}
.bfs-cancel-btn mat-icon {
  font-size: 14px;
  width: 14px;
  height: 14px;
}
.bfs-cancel-btn:hover {
  background: #fee2e2;
}
.bpc-preset-pill {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 5px 12px;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.bpc-preset-pill:hover {
  border-color: #2563eb;
  color: #1d4ed8;
}
.bpc-preset-pill.active {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
}
.bpc-form-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.bpc-days-field {
  width: 210px;
  flex-shrink: 0;
}
.bpc-note {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 240px;
  font-size: 0.78rem;
  color: #1e40af;
  background: #ffffff;
  border: 1px solid #dbeafe;
  padding: 8px 12px;
  border-radius: 8px;
}
.bpc-note mat-icon {
  font-size: 16px;
  width: 16px;
  height: 16px;
  color: #2563eb;
  flex-shrink: 0;
}
.bpc-save-btn {
  border-radius: 999px !important;
  font-weight: 700 !important;
  height: 40px !important;
  padding: 0 20px !important;
  flex-shrink: 0;
}

.device-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.device-card {
  padding: 20px;
  border-radius: 12px;
}
.device-heading {
  gap: 10px;
}
.dev-icon {
  color: #2563eb;
  font-size: 26px;
  width: 26px;
  height: 26px;
}
.device-heading div {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.device-heading small, .device-meta, .event-row small {
  color: #64748b;
  font-size: 0.8rem;
}
.status, .event-status {
  padding: 4px 10px;
  border-radius: 12px;
  background: #fff7ed;
  color: #c2410c;
  font-size: 0.75rem;
  font-weight: 600;
}
.status.ready, .event-status.processed {
  background: #dcfce7;
  color: #15803d;
}
.platform-managed-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #eff6ff;
  color: #1e40af;
  border: 1px solid #bfdbfe;
  font-size: 0.75rem;
  font-weight: 600;
  margin-left: auto;
}
.platform-managed-pill mat-icon {
  font-size: 14px;
  width: 14px;
  height: 14px;
}
.event-status.failed {
  background: #fee2e2;
  color: #b91c1c;
}
.device-meta {
  display: flex;
  justify-content: space-between;
  margin: 16px 0 8px;
  padding: 8px 12px;
  background: #f8fafc;
  border-radius: 6px;
}
.backfill-status-strip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 8px 0 4px;
  padding: 8px 11px;
  border-radius: 8px;
  font-size: 0.78rem;
  line-height: 1.4;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
}
.backfill-status-strip mat-icon {
  font-size: 17px;
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  margin-top: 1px;
}
.backfill-status-strip.queued {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}
.backfill-status-strip.progress {
  background: #eff6ff;
  border-color: #bfdbfe;
  color: #1e40af;
}
.backfill-status-strip.completed {
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #065f46;
}
.backfill-status-strip.failed {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}
.device-meta strong {
  color: #0f172a;
}
.error, .event-error {
  display: block;
  color: #b91c1c;
  margin-bottom: 10px;
  font-size: 0.82rem;
}
.empty-device-card {
  grid-column: 1 / -1;
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 20px;
  padding: 20px 24px !important;
  border-radius: 14px !important;
  background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%) !important;
  border: 1px dashed #93c5fd !important;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03) !important;
}
.empty-device-main {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
  min-width: 0;
}
.empty-device-icon-box {
  width: 48px;
  height: 48px;
  min-width: 48px;
  border-radius: 12px;
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 10px rgba(37, 99, 235, 0.22);

  mat-icon {
    font-size: 24px;
    width: 24px;
    height: 24px;
    color: #ffffff;
  }
}
.empty-device-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;

  h3 {
    margin: 0;
    font-size: 0.98rem;
    font-weight: 700;
    color: #1e293b;
    line-height: 1.3;
  }

  p {
    margin: 0;
    font-size: 0.84rem;
    color: #64748b;
    line-height: 1.4;
  }
}
.btn-empty-add-device {
  flex-shrink: 0;
  height: 38px !important;
  padding: 0 18px !important;
  border-radius: 999px !important;
  font-size: 0.83rem !important;
  font-weight: 700 !important;
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%) !important;
  color: #ffffff !important;
  box-shadow: 0 4px 10px rgba(37, 99, 235, 0.22) !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  white-space: nowrap;

  mat-icon {
    font-size: 18px !important;
    width: 18px !important;
    height: 18px !important;
    margin: 0 !important;
  }
}
@media (max-width: 768px) {
  .empty-device-card {
    flex-direction: column !important;
    align-items: stretch !important;
    padding: 16px !important;
  }
  .btn-empty-add-device {
    width: 100%;
    justify-content: center !important;
  }
}
.event-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid #e2e8f0;
}
.event-row div {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.event-icon {
  color: #2563eb;
}
.empty-text {
  color: #64748b;
}
.events-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.live-active {
  background: #dcfce7 !important;
  color: #15803d !important;
  border-color: #86efac !important;
  font-weight: 600 !important;
}
@media (max-width: 1440px) {
  .enroll-table th {
    padding: 8px 8px;
    font-size: 0.73rem;
  }
  .enroll-table td {
    padding: 7px 8px;
    font-size: 0.8rem;
  }
  .col-sno {
    width: 32px;
    min-width: 28px;
  }
  .col-name {
    min-width: 145px;
    max-width: 195px;
  }
  .col-code {
    width: 78px;
    min-width: 68px;
  }
  .col-group {
    min-width: 190px;
    max-width: 280px;
  }
  .group-badge {
    font-size: 0.72rem;
    padding: 2px 6px;
  }
  .hybrid-badge {
    font-size: 0.66rem;
    padding: 1px 5px;
  }
  .col-device-id {
    width: 120px;
    min-width: 110px;
  }
  .bio-tag {
    font-size: 0.74rem;
    padding: 2px 6px;
  }
  .bio-tag mat-icon {
    font-size: 13px;
    width: 13px;
    height: 13px;
  }
  .sub-filter-input {
    min-width: 45px;
    font-size: 0.73rem;
    padding: 2px 0;
  }
  .sub-filter-select {
    font-size: 0.73rem;
    padding: 2px 4px;
  }
  .btn-reset-filters {
    padding: 3px 6px;
    font-size: 0.7rem;
  }
  .col-action {
    width: 95px;
    min-width: 85px;
  }
  .btn-xs {
    font-size: 0.7rem;
    line-height: 22px;
    padding: 0 6px;
  }
  .btn-xs mat-icon {
    font-size: 13px;
    width: 13px;
    height: 13px;
  }
  .btn-icon-xs {
    width: 26px !important;
    height: 26px !important;
    min-width: 26px !important;
    max-width: 26px !important;

    mat-icon {
      font-size: 14px !important;
      width: 14px !important;
      height: 14px !important;
      line-height: 14px !important;
    }
  }
}

@media (max-width: 1024px) {
  .guidelines-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 768px) {
  .form-grid, .mapping-card > .form-grid, .device-grid, .guidelines-grid, .category-pills {
    grid-template-columns: 1fr;
  }
  .page-header {
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
  }
  .page-header h1 {
    font-size: 1.18rem;
    line-height: 1.35;
    flex-wrap: wrap;
  }
  .header-actions {
    flex-direction: column;
    width: 100%;
    gap: 8px;
  }
  .header-actions button {
    width: 100%;
    min-height: 42px;
    justify-content: center;
  }
  .banner-top {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  .badge-title {
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 10px;
  }
  .badge-title h3 {
    font-size: 1.05rem;
    line-height: 1.35;
  }
  .protocol-chip {
    align-self: flex-start;
    font-size: 0.75rem;
    padding: 4px 10px;
    white-space: nowrap;
  }
  .webhook-code-row {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .webhook-code-row code {
    font-size: 0.85rem;
    padding: 10px;
    word-break: break-all;
  }
  .webhook-code-row button {
    width: 100%;
    min-height: 40px;
    justify-content: center;
  }
  .section-heading {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    margin-bottom: 14px;
  }
  .section-heading > div {
    width: 100%;
  }
  .section-heading h2 {
    font-size: 1.05rem;
    line-height: 1.35;
  }
  .section-heading > button {
    width: 100%;
    min-height: 40px;
    justify-content: center;
  }
  .events-actions {
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    gap: 8px;
  }
  .events-actions button {
    width: 100%;
    min-height: 40px;
    justify-content: center;
  }
  .filter-deck {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    margin-bottom: 12px;
  }
  .filter-field {
    width: 100%;
    min-width: 100%;
  }
  .toggle-edit-btn {
    width: 100%;
    margin-bottom: 4px;
    height: 44px;
    justify-content: center;
  }
  .manual-edit-panel {
    padding: 12px 14px;
    margin: 10px 0 16px;
  }
  .edit-panel-header {
    align-items: flex-start;
    gap: 10px;
  }
  .panel-title-wrap {
    flex: 1;
    align-items: flex-start;
  }
  .edit-panel-body {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .edit-actions {
    flex-direction: column;
    height: auto;
    width: 100%;
    gap: 8px;
    margin-top: 4px;
  }
  .edit-actions button {
    width: 100%;
    min-height: 42px;
    justify-content: center;
  }
  .directory-toolbar {
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
    margin-top: 18px;
    padding-top: 16px;
  }
  .toolbar-info h3 {
    font-size: 1rem;
    line-height: 1.35;
  }
  .toolbar-actions {
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    gap: 8px;
  }
  .category-pills {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .pill-btn {
    padding: 12px 14px !important;
    min-height: 62px !important;
    gap: 12px !important;
  }
  .pill-icon {
    font-size: 26px !important;
    width: 26px !important;
    height: 26px !important;
  }
  .pill-title {
    font-size: 0.92rem !important;
  }
  .pill-sub {
    font-size: 0.74rem !important;
  }
  .toolbar-actions button,
  .toolbar-action-btn {
    width: 100%;
    min-height: 42px;
    height: auto;
    padding: 8px 16px;
    justify-content: center;
    white-space: normal;
  }
  .mobile-scroll-hint {
    display: flex;
  }
  .device-heading {
    flex-wrap: wrap;
    gap: 8px;
  }
  .device-meta {
    flex-direction: column;
    gap: 6px;
  }
  .device-card .actions,
  .simulation-card .actions {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    margin-top: 12px;
  }
  .device-card .actions button,
  .simulation-card .actions button {
    width: 100%;
    min-height: 42px;
    justify-content: center;
  }
  .form-card-header {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .form-card-header button {
    width: 100%;
    min-height: 40px;
    justify-content: center;
  }
  .actions {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
  .actions button {
    width: 100%;
    min-height: 42px;
    justify-content: center;
  }
}
.events-paginator {
  margin-top: 12px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
}
@media (max-width: 640px) {
  .form-card, .mapping-card, .simulation-card, .events-card, .hikvision-banner {
    padding: 14px 12px;
    border-radius: 10px;
  }
  .backfill-page-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.backfill-lock-card {
  width: 100%;
  max-width: 540px;
  background: #ffffff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.35);
  border: 1px solid #bfdbfe;
}
.blc-header {
  padding: 18px 22px;
  background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
  border-bottom: 1px solid #bfdbfe;
}
.blc-header-left {
  display: flex;
  align-items: center;
  gap: 14px;
}
.blc-icon-box {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #2563eb;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
  flex-shrink: 0;
}
.blc-title {
  margin: 0;
  font-size: 1.06rem;
  font-weight: 700;
  color: #1e3a8a;
}
.blc-subtitle {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: #3b82f6;
}
.blc-subtitle strong {
  color: #1e40af;
}
.blc-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.blc-status-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}
.blc-status-row mat-icon {
  color: #2563eb;
  margin-top: 2px;
  flex-shrink: 0;
}
.blc-status-row strong {
  display: block;
  font-size: 0.9rem;
  color: #0f172a;
}
.blc-status-row small {
  display: block;
  margin-top: 3px;
  font-size: 0.78rem;
  color: #475569;
  line-height: 1.45;
}
.blc-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.blc-hint {
  font-size: 0.78rem;
  color: #64748b;
}
.blc-cancel-btn {
  border-radius: 999px !important;
  font-weight: 700 !important;
  height: 38px !important;
  padding: 0 16px !important;
}
.page-container {
    gap: 14px;
  }
  .event-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }
  .event-status {
    align-self: flex-start;
  }
}
`]
})
export class BiometricDevicesComponent implements OnInit, OnDestroy {
  private api = environment.apiUrl;
  webhookUrl = '';
  devices: Device[] = [];
  events: EventLog[] = [];
  eventsTotalCount = 0;
  eventsPageSize = 10;
  eventsPageIndex = 0;
  people: MappingPerson[] = [];

  // Server-Side Paged Directory State
  pagedPeople: MappingPerson[] = [];
  totalRecords = 0;
  pageSize = 10;
  pageIndex = 0;
  sortBy = 'name';
  sortDir: 'asc' | 'desc' = 'asc';
  isMappingsLoading = false;
  serverCoachingCount = 0;
  serverSchoolCount = 0;
  serverTeacherCount = 0;
  serverHybridCount = 0;
  serverAllStudentCount = 0;
  serverPendingUserCount = 0;

  filterForm = new FormGroup({
    searchName: new FormControl('', { nonNullable: true }),
    searchCode: new FormControl('', { nonNullable: true }),
    searchGroup: new FormControl('', { nonNullable: true }),
    mappingStatus: new FormControl('all', { nonNullable: true })
  });

  private filterSubscription?: Subscription;

  loading = false;
  savingLookbackPolicy = false;
  submittingBackfill = false;
  cancellingBackfillId = '';
  readonly istToday = this.computeIstTodayStr();
  syncModeControl = new FormControl<'lookback' | 'dateRange'>('lookback', { nonNullable: true });
  private cachedAttendanceSettings: AttendanceSettingsDto | null = null;
  lookbackForm = new FormGroup({
    biometricLookbackDays: new FormControl<number>(2, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1), Validators.max(30)]
    })
  });
  backfillForm = new FormGroup({
    deviceId: new FormControl<string>('', { nonNullable: true }),
    fromDate: new FormControl<string>(this.firstDayOfCurrentMonthStr(), {
      nonNullable: true,
      validators: [Validators.required]
    }),
    toDate: new FormControl<string>(this.computeIstTodayStr(), {
      nonNullable: true,
      validators: [Validators.required]
    })
  });
  eventsLoading = false;
  private eventsRequestInFlight = false;
  private eventsSub?: Subscription;
  simulating = false;
  isLiveSync = true;
  deviceModels: BiometricDeviceModelDto[] = [];
  devicePermissions: BiometricDevicePermissionsDto | null = null;

  deviceForm = new FormGroup({
    modelPreset: new FormControl<string>('__CUSTOM__'),
    name: new FormControl<string>('', { nonNullable: true }),
    brand: new FormControl<string>('', { nonNullable: true }),
    model: new FormControl<string>('', { nonNullable: true }),
    serialNumber: new FormControl<string>('', { nonNullable: true }),
    ipAddress: new FormControl<string>('', { nonNullable: true }),
    port: new FormControl<number>(80, { nonNullable: true }),
    connectionMode: new FormControl<string>('ISAPI / HTTP Push', { nonNullable: true }),
    isActive: new FormControl<boolean>(true, { nonNullable: true })
  });

  get registeredModelsSummary(): string {
    const models = (this.devices || [])
      .map(d => [d.brand, d.model].filter(Boolean).join(' ').trim())
      .filter(Boolean);
    const unique = Array.from(new Set(models));
    return unique.length > 0
      ? unique.join(' • ')
      : 'Multi-Modal Biometric (Face • Fingerprint • RFID)';
  }

  private liveSyncTimer?: any;
  private backfillPollTimer?: any;
  private trackingBackfillDeviceId: string | null = null;
  showForm = false;
  editingId = '';
  message = '';
  simulationForm = new FormGroup({
    personType: new FormControl<string>('School Student', { nonNullable: true }),
    biometricUserId: new FormControl<string>('', { nonNullable: true }),
    eventId: new FormControl<string>(`SIM-${Date.now()}`, { nonNullable: true }),
    deviceId: new FormControl<string>('', { nonNullable: true })
  });
  mapping = {
    personType: 'Student',
    stream: 'All',
    className: '',
    sectionName: '',
    batchName: '',
    personId: '',
    biometricUserId: ''
  };

  constructor(
    private http: HttpClient,
    private confirmDialog: ConfirmDialogService,
    public authService: AuthService,
    private biometricService: BiometricDevicesService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    const defaultPersonType = this.authService.hasSchoolModule()
      ? 'School Student'
      : (this.authService.hasCoachingModule() ? 'Coaching Student' : 'Teacher');
    this.simulationForm.patchValue({ personType: defaultPersonType });
    this.initWebhookUrl();
    this.loadDevicePermissionsAndCatalog();
    this.loadAttendanceLookbackPolicy();
    this.loadDevices();
    this.loadEvents();
    this.loadMappings();
    this.loadPagedMappings();
    this.startLiveSync();

    this.filterSubscription = this.filterForm.valueChanges
      .pipe(
        debounceTime(350),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b))
      )
      .subscribe(() => {
        this.pageIndex = 0;
        this.loadPagedMappings();
      });
  }

  loadAttendanceLookbackPolicy(): void {
    this.http.get<AttendanceSettingsDto>(`${this.api}/attendance/settings`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: res => {
        this.cachedAttendanceSettings = res;
        this.lookbackForm.patchValue({
          biometricLookbackDays: res?.biometricLookbackDays ?? 2
        }, { emitEvent: false });
      },
      error: () => {}
    });
  }

  setLookbackPreset(days: number): void {
    this.lookbackForm.patchValue({ biometricLookbackDays: days });
  }

  saveLookbackPolicy(): void {
    if (this.lookbackForm.invalid || this.savingLookbackPolicy) return;
    const rawDays = Number(this.lookbackForm.get('biometricLookbackDays')?.value || 2);
    const days = Math.min(30, Math.max(1, Math.round(rawDays)));
    this.savingLookbackPolicy = true;

    const base: AttendanceSettingsDto = this.cachedAttendanceSettings || {
      studentMode: 'Both',
      teacherMode: 'Both',
      hostelMode: 'Both'
    };
    const payload: AttendanceSettingsDto = {
      ...base,
      biometricLookbackDays: days
    };

    this.http.put<AttendanceSettingsDto>(`${this.api}/attendance/settings`, payload).subscribe({
      next: updated => {
        this.cachedAttendanceSettings = updated;
        this.lookbackForm.patchValue({ biometricLookbackDays: updated?.biometricLookbackDays ?? days }, { emitEvent: false });
        this.savingLookbackPolicy = false;
        this.confirmDialog.alert(
          'Biometric Sync Policy Saved',
          `Offline Lookback Window set to ${updated?.biometricLookbackDays ?? days} day(s).\n\nAny running Biometric Sync Bridge will pick up this setting automatically on its next heartbeat and sync missed punches from the last ${updated?.biometricLookbackDays ?? days} day(s).`,
          'success'
        );
      },
      error: err => {
        this.savingLookbackPolicy = false;
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save Biometric Lookback policy.', 'danger');
      }
    });
  }

  private initWebhookUrl(): void {
    let rawWebhook = (typeof window !== 'undefined' && (window as any).__env?.BIOMETRIC_WEBHOOK_URL)
      || environment.biometricWebhookUrl
      || `${environment.apiUrl}/attendance/biometric/hikvision`;

    if (typeof window !== 'undefined') {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (!isLocal) {
        // In Production on live domain/VPS, automatically resolve to current live website origin
        if (rawWebhook.includes('localhost') || rawWebhook.includes('127.0.0.1')) {
          this.webhookUrl = `${window.location.origin}/api/attendance/biometric/hikvision`;
        } else {
          this.webhookUrl = rawWebhook;
        }
      } else {
        // In local development
        const host = window.location.hostname || 'localhost';
        this.webhookUrl = rawWebhook.replace('localhost', host);
      }
    } else {
      this.webhookUrl = rawWebhook;
    }
  }

  get activeBackfillDevice(): Device | null {
    return (this.devices || []).find(
      d => d.backfillStatus === 'Queued' || d.backfillStatus === 'InProgress'
    ) || null;
  }

  ngOnDestroy(): void {
    this.filterSubscription?.unsubscribe();
    this.eventsSub?.unsubscribe();
    if (this.liveSyncTimer) {
      clearInterval(this.liveSyncTimer);
    }
    if (this.backfillPollTimer) {
      clearInterval(this.backfillPollTimer);
    }
  }

  toggleLiveSync(): void {
    this.isLiveSync = !this.isLiveSync;
    if (this.isLiveSync) {
      this.loadEvents(true);
      this.startLiveSync();
    } else if (this.liveSyncTimer) {
      clearInterval(this.liveSyncTimer);
    }
  }

  startLiveSync(): void {
    if (this.liveSyncTimer) {
      clearInterval(this.liveSyncTimer);
    }
    // Polls every 5 seconds for real-time punch discovery (skips if tab hidden or previous poll still in flight)
    this.liveSyncTimer = setInterval(() => {
      if (this.isLiveSync && !this.eventsRequestInFlight && (typeof document === 'undefined' || !document.hidden)) {
        this.loadEvents(true);
      }
    }, 5000);
  }

  private startBackfillMonitor(deviceId: string): void {
    this.trackingBackfillDeviceId = deviceId;
    if (this.backfillPollTimer) {
      clearInterval(this.backfillPollTimer);
    }
    this.backfillPollTimer = setInterval(() => {
      this.refreshDevicesSilent();
    }, 2000);
  }

  refreshDevicesSilent(): void {
    this.http.get<Device[]>(`${this.api}/biometric-devices`, { headers: { 'X-Skip-Loader': 'true' } }).subscribe({
      next: data => {
        this.devices = data || [];
        this.ensureBackfillDeviceSelected();

        if (this.trackingBackfillDeviceId) {
          const tracked = this.devices.find(d => d.id === this.trackingBackfillDeviceId);
          if (tracked && tracked.backfillStatus !== 'Queued' && tracked.backfillStatus !== 'InProgress') {
            this.trackingBackfillDeviceId = null;
            if (this.backfillPollTimer) {
              clearInterval(this.backfillPollTimer);
              this.backfillPollTimer = undefined;
            }
            this.loadEvents(true);
            if (tracked.backfillStatus === 'Completed') {
              this.confirmDialog.alert(
                'Historical Sync Completed',
                `Synced ${tracked.backfillSyncedCount ?? 0} punch(es) for ${tracked.name} (${tracked.backfillFromDate} to ${tracked.backfillToDate}).`,
                'success'
              );
            } else if (tracked.backfillStatus === 'Failed') {
              this.confirmDialog.alert(
                'Historical Sync Failed',
                tracked.backfillError || 'Biometric Bridge reported an error during date-range sync.',
                'danger'
              );
            }
          }
        } else if (!this.activeBackfillDevice && this.backfillPollTimer) {
          clearInterval(this.backfillPollTimer);
          this.backfillPollTimer = undefined;
        }
      },
      error: () => {}
    });
  }

  setSyncMode(mode: 'lookback' | 'dateRange'): void {
    this.syncModeControl.setValue(mode);
    if (mode === 'dateRange') {
      this.ensureBackfillDeviceSelected();
    }
  }

  private ensureBackfillDeviceSelected(): void {
    const currentId = this.backfillForm.controls.deviceId.value;
    if (this.devices.length && (!currentId || !this.devices.some(d => d.id === currentId))) {
      this.backfillForm.patchValue({ deviceId: this.devices[0].id }, { emitEvent: false });
    }
  }

  private computeIstDate(baseUtc = new Date()): Date {
    const istParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(baseUtc);
    const [y, m, d] = istParts.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  private formatYmd(dt: Date): string {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private computeIstTodayStr(): string {
    return this.formatYmd(this.computeIstDate());
  }

  private firstDayOfCurrentMonthStr(): string {
    const t = this.computeIstDate();
    return this.formatYmd(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)));
  }

  applyBackfillPreset(preset: 'thisMonth' | 'lastMonth' | 'last2Months' | 'last3Months' | 'last30Days'): void {
    const today = this.computeIstDate();
    const y = today.getUTCFullYear();
    const m = today.getUTCMonth();

    let from: Date;
    let to: Date = today;

    if (preset === 'thisMonth') {
      from = new Date(Date.UTC(y, m, 1));
    } else if (preset === 'lastMonth') {
      from = new Date(Date.UTC(y, m - 1, 1));
      to = new Date(Date.UTC(y, m, 0));
    } else if (preset === 'last2Months') {
      from = new Date(Date.UTC(y, m - 2, 1));
    } else if (preset === 'last3Months') {
      from = new Date(Date.UTC(y, m - 3, 1));
    } else {
      from = new Date(Date.UTC(y, m, today.getUTCDate() - 29));
    }

    this.backfillForm.patchValue({
      fromDate: this.formatYmd(from),
      toDate: this.formatYmd(to)
    });
  }

  get backfillDaysCount(): number {
    const f = this.backfillForm.controls.fromDate.value;
    const t = this.backfillForm.controls.toDate.value;
    if (!f || !t) return 0;
    const ms = Date.parse(`${t}T00:00:00Z`) - Date.parse(`${f}T00:00:00Z`);
    if (Number.isNaN(ms) || ms < 0) return 0;
    return Math.floor(ms / 86400000) + 1;
  }

  get backfillRangeError(): string | null {
    const f = this.backfillForm.controls.fromDate.value;
    const t = this.backfillForm.controls.toDate.value;
    if (!f || !t) return 'Please select both From Date and To Date.';
    if (f > t) return 'From Date cannot be later than To Date.';
    if (t > this.istToday) return 'To Date cannot be in the future.';
    if (this.backfillDaysCount > 185) {
      return `Selected range spans ${this.backfillDaysCount} days (max 185 days per batch).`;
    }
    return null;
  }

  get isSelectedDeviceBackfillBusy(): boolean {
    const targetId = this.backfillForm.controls.deviceId.value || this.devices[0]?.id;
    const dev = this.devices.find(d => d.id === targetId);
    return dev?.backfillStatus === 'Queued' || dev?.backfillStatus === 'InProgress';
  }

  submitBackfillSync(): void {
    if (this.submittingBackfill || this.backfillForm.invalid || this.backfillRangeError) return;
    const targetId = this.backfillForm.controls.deviceId.value || this.devices[0]?.id;
    if (!targetId) return;

    this.submittingBackfill = true;
    const fromDate = this.backfillForm.controls.fromDate.value;
    const toDate = this.backfillForm.controls.toDate.value;

    this.biometricService.requestBackfillSync(targetId, { fromDate, toDate }).subscribe({
      next: updated => {
        this.submittingBackfill = false;
        this.devices = this.devices.map(d => d.id === updated.id ? updated : d);
        this.startBackfillMonitor(updated.id);
      },
      error: err => {
        this.submittingBackfill = false;
        this.confirmDialog.alert(
          'Backfill Request Failed',
          err?.error?.message || 'Could not queue historical date-range sync.',
          'danger'
        );
      }
    });
  }

  cancelBackfill(device: Device): void {
    if (this.cancellingBackfillId) return;
    this.cancellingBackfillId = device.id;
    this.trackingBackfillDeviceId = null;
    if (this.backfillPollTimer) {
      clearInterval(this.backfillPollTimer);
      this.backfillPollTimer = undefined;
    }
    this.biometricService.cancelBackfillSync(device.id).subscribe({
      next: updated => {
        this.cancellingBackfillId = '';
        this.devices = this.devices.map(d => d.id === updated.id ? updated : d);
      },
      error: err => {
        this.cancellingBackfillId = '';
        this.confirmDialog.alert(
          'Cancel Failed',
          err?.error?.message || 'Could not reset historical sync status.',
          'danger'
        );
      }
    });
  }

  copyWebhookUrl(): void {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(this.webhookUrl).then(() => {
        this.confirmDialog.alert('URL Copied', 'Hikvision Webhook URL copied to clipboard.', 'success');
      });
    } else {
      this.confirmDialog.alert('Webhook URL', this.webhookUrl, 'info');
    }
  }

  loadDevicePermissionsAndCatalog(): void {
    this.biometricService.getPermissions().subscribe({
      next: perms => {
        this.devicePermissions = perms;
      },
      error: () => {
        const isSuper = this.authService.isSuperAdmin();
        this.devicePermissions = {
          isSuperAdmin: isSuper,
          allowCustomerBiometricDeviceManage: false,
          maxBiometricDevicesLimit: 1,
          currentDevicesCount: this.devices.length,
          canCreateDevice: isSuper,
          canEditDevice: isSuper,
          canDeleteDevice: isSuper,
          canManageModels: isSuper
        };
      }
    });

    this.biometricService.getModels(false).subscribe({
      next: models => {
        this.deviceModels = models || [];
      },
      error: () => {}
    });
  }

  openModelCatalog(): void {
    const ref = this.dialog.open(BiometricModelsDialogComponent, {
      width: '1080px',
      maxWidth: '96vw',
      panelClass: 'biometric-models-dialog-panel'
    });
    ref.afterClosed().subscribe(changed => {
      if (changed) {
        this.loadDevicePermissionsAndCatalog();
      }
    });
  }

  toggleDeviceForm(): void {
    if (this.showForm) {
      this.cancelForm();
      return;
    }
    this.prefillDefaultTerminal();
    this.showForm = true;
  }

  prefillDefaultTerminal(): void {
    const defaultPreset = this.deviceModels.find(m => m.isDefault) || this.deviceModels[0];
    this.editingId = '';
    this.deviceForm.patchValue({
      modelPreset: defaultPreset ? defaultPreset.id : '__CUSTOM__',
      name: defaultPreset ? `${defaultPreset.brand} ${defaultPreset.modelCode} Terminal` : '',
      brand: defaultPreset ? defaultPreset.brand : '',
      model: defaultPreset ? defaultPreset.modelCode : '',
      serialNumber: '',
      ipAddress: '',
      port: defaultPreset ? (defaultPreset.defaultPort || 80) : 80,
      connectionMode: defaultPreset ? (defaultPreset.connectionMode || 'ISAPI / HTTP Push') : 'ISAPI / HTTP Push',
      isActive: true
    });
  }

  onModelPresetSelected(selectedId: string): void {
    if (!selectedId || selectedId === '__CUSTOM__') {
      if (selectedId === '__CUSTOM__') {
        this.deviceForm.patchValue({ model: '' });
      }
      return;
    }
    const preset = this.deviceModels.find(p => p.id === selectedId);
    if (!preset) return;
    const currentName = (this.deviceForm.controls.name.value || '').trim();
    const isAutoName = !currentName || currentName.endsWith('Terminal');
    this.deviceForm.patchValue({
      brand: preset.brand,
      model: preset.modelCode,
      port: preset.defaultPort || 80,
      connectionMode: preset.connectionMode || 'ISAPI / HTTP Push',
      name: isAutoName ? `${preset.brand} ${preset.modelCode} Terminal` : currentName
    });
  }

  loadDevices(): void {
    this.loading = true;
    this.http.get<Device[]>(`${this.api}/biometric-devices`, { headers: { 'X-Skip-Loader': 'true' } }).subscribe({
      next: data => {
        this.devices = data || [];
        this.ensureBackfillDeviceSelected();
        const activeDev = this.activeBackfillDevice;
        if (activeDev) {
          this.syncModeControl.setValue('dateRange', { emitEvent: false });
          this.startBackfillMonitor(activeDev.id);
        }
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        if (err?.status === 403 || err?.status === 401) {
          this.isLiveSync = false;
          if (this.liveSyncTimer) clearInterval(this.liveSyncTimer);
        }
      }
    });
  }

  loadEvents(silent = false): void {
    if (silent && this.eventsRequestInFlight) {
      return;
    }
    if (!silent) {
      this.eventsSub?.unsubscribe();
      this.eventsLoading = true;
    }
    this.eventsRequestInFlight = true;
    const params = new HttpParams()
      .set('pageNumber', String(this.eventsPageIndex + 1))
      .set('pageSize', String(this.eventsPageSize));
    this.eventsSub = this.http.get<{ items: EventLog[]; totalCount: number; pageNumber: number; pageSize: number; totalPages: number }>(
      `${this.api}/biometric-devices/events/paged`,
      {
        headers: { 'X-Skip-Loader': 'true' },
        params
      }
    ).pipe(
      timeout(15000),
      finalize(() => {
        this.eventsRequestInFlight = false;
        if (!silent) this.eventsLoading = false;
      })
    ).subscribe({
      next: res => {
        this.events = res?.items || [];
        this.eventsTotalCount = res?.totalCount ?? this.events.length;
        this.eventsPageIndex = Math.max(0, (res?.pageNumber ?? 1) - 1);
      },
      error: err => {
        if (err?.status === 403 || err?.status === 401) {
          this.isLiveSync = false;
          if (this.liveSyncTimer) clearInterval(this.liveSyncTimer);
          return;
        }
        if (!silent) {
          const message = err?.error?.message || 'Could not refresh biometric events.';
          this.message = message;
          this.confirmDialog.alert('Refresh Events Failed', message, 'danger');
        }
      }
    });
  }

  onEventsPageChange(event: PageEvent): void {
    if (event.pageSize !== this.eventsPageSize) {
      this.eventsPageSize = event.pageSize;
      this.eventsPageIndex = 0;
    } else {
      this.eventsPageIndex = event.pageIndex;
    }
    this.loadEvents();
  }

  activeCategory: 'AllStudents' | 'School' | 'Coaching' | 'Hybrid' | 'Teacher' = 'AllStudents';

  get allStudentCount(): number {
    return this.serverAllStudentCount || this.people.filter(p => p.personType === 'Student').length;
  }
  get coachingCount(): number {
    return this.serverCoachingCount || this.people.filter(p => p.personType === 'Student' && p.stream === 'Coaching').length;
  }
  get schoolCount(): number {
    return this.serverSchoolCount || this.people.filter(p => p.personType === 'Student' && p.stream === 'School').length;
  }
  get hybridCount(): number {
    return this.serverHybridCount || this.people.filter(p => p.personType === 'Student' && p.stream === 'Both').length;
  }
  get teacherCount(): number {
    return this.serverTeacherCount || this.people.filter(p => p.personType === 'Teacher' || p.personType === 'User').length;
  }

  get categoryTitle(): string {
    switch (this.activeCategory) {
      case 'AllStudents': return 'All Students';
      case 'School': return 'School Only';
      case 'Coaching': return 'Coaching Only';
      case 'Hybrid': return 'School + Coaching';
      case 'Teacher': return 'Teachers, Admin & Staff';
    }
  }

  private getServerCategoryParam(): string {
    switch (this.activeCategory) {
      case 'AllStudents': return 'all_students';
      case 'School': return 'school';
      case 'Coaching': return 'coaching';
      case 'Hybrid': return 'hybrid';
      case 'Teacher': return 'teacher';
    }
  }

  setCategory(cat: 'AllStudents' | 'School' | 'Coaching' | 'Hybrid' | 'Teacher'): void {
    this.activeCategory = cat;
    this.mapping.personType = cat === 'Teacher' ? 'Teacher' : 'Student';
    this.mapping.stream = cat;
    this.mapping.className = '';
    this.mapping.sectionName = '';
    this.mapping.batchName = '';
    this.mapping.personId = '';
    this.mapping.biometricUserId = '';
    this.filterForm.reset({
      searchName: '',
      searchCode: '',
      searchGroup: '',
      mappingStatus: 'all'
    }, { emitEvent: false });
    this.pageIndex = 0;
    this.loadPagedMappings();
  }

  loadPagedMappings(): void {
    this.isMappingsLoading = true;
    const cat = this.getServerCategoryParam();
    const { searchName, searchCode, searchGroup, mappingStatus } = this.filterForm.value;

    let params = new HttpParams()
      .set('category', cat)
      .set('sortBy', this.sortBy)
      .set('sortDir', this.sortDir)
      .set('page', (this.pageIndex + 1).toString())
      .set('pageSize', this.pageSize.toString());

    if (this.mapping.className?.trim()) params = params.set('className', this.mapping.className.trim());
    if (this.mapping.sectionName?.trim()) params = params.set('sectionName', this.mapping.sectionName.trim());
    if (this.mapping.batchName?.trim()) params = params.set('batchName', this.mapping.batchName.trim());

    if (searchName?.trim()) params = params.set('searchName', searchName.trim());
    if (searchCode?.trim()) params = params.set('searchCode', searchCode.trim());
    if (searchGroup?.trim()) params = params.set('searchGroup', searchGroup.trim());
    if (mappingStatus && mappingStatus !== 'all') params = params.set('mappingStatus', mappingStatus);

    this.http.get<BiometricMappingPagedResult>(`${this.api}/attendance/mappings/paged`, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: res => {
        this.pagedPeople = res.items || [];
        this.totalRecords = res.totalCount || 0;
        if (typeof res.pageNumber === 'number' && res.pageNumber >= 1) {
          this.pageIndex = res.pageNumber - 1;
        }
        this.serverCoachingCount = res.coachingCount ?? 0;
        this.serverSchoolCount = res.schoolCount ?? 0;
        this.serverTeacherCount = res.teacherCount ?? 0;
        this.serverHybridCount = res.hybridCount ?? 0;
        this.serverAllStudentCount = res.allStudentCount ?? ((res.coachingCount ?? 0) + (res.schoolCount ?? 0) + (res.hybridCount ?? 0));
        this.serverPendingUserCount = res.pendingUserCount ?? 0;
        this.isMappingsLoading = false;
      },
      error: err => {
        this.isMappingsLoading = false;
        if (err?.status === 403 || err?.status === 401) {
          return;
        }
        if (this.people.length) {
          this.pagedPeople = this.filteredPeople.slice(this.pageIndex * this.pageSize, (this.pageIndex + 1) * this.pageSize);
          this.totalRecords = this.filteredPeople.length;
        } else {
          this.confirmDialog.alert('Mapping Load Failed', err?.error?.message || 'Could not load biometric mappings.', 'danger');
        }
      }
    });
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'name';
    this.sortDir = (sort.direction as 'asc' | 'desc') || 'asc';
    this.pageIndex = 0;
    this.loadPagedMappings();
  }

  onPageChange(event: PageEvent): void {
    if (event.pageSize !== this.pageSize) {
      this.pageSize = event.pageSize;
      this.pageIndex = 0;
    } else {
      this.pageIndex = event.pageIndex;
    }
    this.loadPagedMappings();
  }

  clearFilterField(field: 'searchName' | 'searchCode' | 'searchGroup'): void {
    this.filterForm.get(field)?.setValue('');
  }

  resetFilters(): void {
    this.mapping.className = '';
    this.mapping.sectionName = '';
    this.mapping.batchName = '';
    this.filterForm.reset({
      searchName: '',
      searchCode: '',
      searchGroup: '',
      mappingStatus: 'all'
    });
    this.sortBy = 'name';
    this.sortDir = 'asc';
    this.pageIndex = 0;
    this.loadPagedMappings();
  }

  isHybrid(p: MappingPerson): boolean {
    return p.stream === 'Both';
  }

  private get categoryStudentPool(): MappingPerson[] {
    return this.people.filter(person => {
      if (person.personType !== 'Student') return false;
      if (this.activeCategory === 'Coaching') return person.stream === 'Coaching';
      if (this.activeCategory === 'School') return person.stream === 'School';
      if (this.activeCategory === 'Hybrid') return person.stream === 'Both';
      return true;
    });
  }

  get activeCategoryTotalCount(): number {
    switch (this.activeCategory) {
      case 'School': return this.schoolCount;
      case 'Coaching': return this.coachingCount;
      case 'Hybrid': return this.hybridCount;
      case 'Teacher': return this.teacherCount;
      default: return this.allStudentCount;
    }
  }

  get filteredClassPoolCount(): number {
    const pool = this.categoryStudentPool.filter(p => !this.mapping.className || p.className === this.mapping.className);
    return pool.length || (this.mapping.className ? this.totalRecords : this.activeCategoryTotalCount);
  }

  get filteredBatchPoolCount(): number {
    const pool = this.categoryStudentPool.filter(p =>
      (!this.mapping.className || p.className === this.mapping.className) &&
      (this.activeCategory === 'AllStudents' ? true : !!p.batchName)
    );
    return pool.length || (this.mapping.className ? this.totalRecords : this.activeCategoryTotalCount);
  }

  getClassStudentCount(cls: string): number {
    return this.categoryStudentPool.filter(p => p.className === cls).length;
  }

  getSectionStudentCount(sec: string): number {
    return this.categoryStudentPool.filter(p =>
      (!this.mapping.className || p.className === this.mapping.className) &&
      p.sectionName === sec
    ).length;
  }

  getBatchStudentCount(batch: string): number {
    return this.categoryStudentPool.filter(p =>
      (!this.mapping.className || p.className === this.mapping.className) &&
      p.batchName === batch
    ).length;
  }

  get classNames(): string[] {
    return Array.from(
      new Set(
        this.categoryStudentPool
          .filter(person => person.className)
          .map(person => person.className!)
      )
    ).sort();
  }

  get sectionNames(): string[] {
    return Array.from(
      new Set(
        this.categoryStudentPool
          .filter(person => (!this.mapping.className || person.className === this.mapping.className) && person.sectionName)
          .map(person => person.sectionName!)
      )
    ).sort();
  }

  get batchNames(): string[] {
    return Array.from(
      new Set(
        this.categoryStudentPool
          .filter(person => (!this.mapping.className || person.className === this.mapping.className) && person.batchName)
          .map(person => person.batchName!)
      )
    ).sort();
  }

  get filteredPeople(): MappingPerson[] {
    return this.people.filter(person => {
      if (this.activeCategory === 'Teacher') {
        return person.personType === 'Teacher' || person.personType === 'User';
      }

      if (person.personType !== 'Student') return false;

      if (this.activeCategory === 'Coaching') {
        if (person.stream !== 'Coaching') return false;
      } else if (this.activeCategory === 'School') {
        if (person.stream !== 'School') return false;
      } else if (this.activeCategory === 'Hybrid') {
        if (person.stream !== 'Both') return false;
      }

      if (this.mapping.className && person.className !== this.mapping.className) return false;
      if (this.mapping.sectionName && person.sectionName !== this.mapping.sectionName) return false;
      if (this.mapping.batchName && person.batchName !== this.mapping.batchName) return false;

      return true;
    });
  }

  getAffiliationLabel(person: MappingPerson): string {
    if (person.personType === 'Teacher' || person.personType === 'User') {
      return person.staffRoleLabel ? ` · ${person.staffRoleLabel}` : '';
    }
    const parts: string[] = [];
    if (person.className) {
      parts.push(`Class: ${person.className}${person.sectionName ? ' - ' + person.sectionName : ''}`);
    }
    if (person.batchName) {
      parts.push(`Batch: ${person.batchName}`);
    }
    return parts.length ? ' · ' + parts.join(' | ') : '';
  }

  onMappingTypeChanged(): void {
    this.mapping.stream = 'All';
    this.mapping.className = '';
    this.mapping.sectionName = '';
    this.mapping.batchName = '';
    this.mapping.personId = '';
    this.mapping.biometricUserId = '';
  }

  onClassChange(): void {
    this.mapping.sectionName = '';
    this.mapping.batchName = '';
    this.onFilterChange();
  }

  onFilterChange(): void {
    this.pageIndex = 0;
    this.loadPagedMappings();
  }

  showManualEdit = false;
  selectedPersonName = '';

  toggleManualEdit(): void {
    this.showManualEdit = !this.showManualEdit;
    if (!this.showManualEdit) {
      this.closeManualEdit();
    }
  }

  closeManualEdit(): void {
    this.showManualEdit = false;
    this.mapping.personId = '';
    this.mapping.biometricUserId = '';
    this.selectedPersonName = '';
  }

  selectPersonForEdit(p: MappingPerson): void {
    this.mapping.personId = p.id;
    this.mapping.biometricUserId = p.biometricUserId || p.suggestedBiometricId || '';
    this.selectedPersonName = `${p.name} (${p.code}${this.getAffiliationLabel(p)})`;
    this.showManualEdit = true;
    if (this.activeCategory === 'Coaching' && p.batchName) {
      this.mapping.batchName = p.batchName;
    }
    if (this.activeCategory === 'School') {
      if (p.className) this.mapping.className = p.className;
      if (p.sectionName) this.mapping.sectionName = p.sectionName;
    }
  }

  onPersonSelected(): void {
    const person = this.pagedPeople.find(p => p.id === this.mapping.personId) || this.people.find(p => p.id === this.mapping.personId);
    if (person) {
      this.mapping.biometricUserId = person.biometricUserId || person.suggestedBiometricId || '';
      this.selectedPersonName = `${person.name} (${person.code}${this.getAffiliationLabel(person)})`;
    }
  }

  loadMappings(): void {
    this.http.get<MappingPerson[]>(`${this.api}/attendance/mappings`, { headers: { 'X-Skip-Loader': 'true' } }).subscribe({
      next: data => this.people = data || [],
      error: err => {
        if (err?.status === 403 || err?.status === 401) return;
        this.confirmDialog.alert('Mapping Load Failed', err?.error?.message || 'Could not load students and teachers.', 'danger');
      }
    });
  }

  saveMapping(): void {
    const person = this.pagedPeople.find(x => x.id === this.mapping.personId) || this.people.find(x => x.id === this.mapping.personId);
    if (!person) return;
    const newId = this.mapping.biometricUserId.trim();
    if (!newId) return;
    this.http.put(`${this.api}/attendance/mappings/${person.personType.toLowerCase()}/${person.id}`, { biometricUserId: newId }).subscribe({
      next: () => {
        person.biometricUserId = newId;
        this.confirmDialog.alert('Mapping Saved', `${person.personType} "${person.name}" biometric mapping updated (${newId}).`, 'success');
        this.closeManualEdit();
        this.loadPagedMappings();
      },
      error: err => {
        if (err?.status === 403 || err?.status === 401) return;
        this.confirmDialog.alert('Mapping Failed', err?.error?.message || 'Could not save biometric mapping.', 'danger');
      }
    });
  }

  quickAssignSuggested(person: MappingPerson): void {
    if (!person.suggestedBiometricId) return;
    const newId = person.suggestedBiometricId.trim();
    this.http.put(`${this.api}/attendance/mappings/${person.personType.toLowerCase()}/${person.id}`, { biometricUserId: newId }).subscribe({
      next: () => {
        person.biometricUserId = newId;
        this.confirmDialog.alert('Device ID Assigned', `Assigned unique biometric ID ${newId} to ${person.name}.`, 'success');
        this.loadPagedMappings();
      },
      error: err => {
        if (err?.status === 403 || err?.status === 401) return;
        this.confirmDialog.alert('Assignment Failed', err?.error?.message || 'Could not assign biometric ID.', 'danger');
      }
    });
  }

  get isAdminEnrolled(): boolean {
    const user = this.authService.currentUser();
    const currentName = user?.fullName?.trim().toLowerCase();
    if (!currentName) return false;
    return this.pagedPeople.some(p => p.personType === 'Teacher' && (p.name?.trim().toLowerCase() === currentName || (p.code && p.code.startsWith('ADM-'))))
      || this.people.some(p => p.personType === 'Teacher' && (p.name?.trim().toLowerCase() === currentName || (p.code && p.code.startsWith('ADM-'))));
  }

  enrollingAdmin = false;
  enrollingUsers = false;

  enrollAllUsersAsStaff(): void {
    if (this.enrollingUsers) return;
    this.confirmDialog.confirm(
      'Enroll All ERP Users for Biometric Attendance',
      `This will enroll all ${this.serverPendingUserCount} unlinked ERP Staff / Admin user account(s) into the Staff biometric directory and assign unique Device IDs (9001+). Proceed?`
    ).subscribe(ok => {
      if (!ok) return;
      this.enrollingUsers = true;
      this.http.post<any>(`${this.api}/attendance/mappings/enroll-users`, {}).subscribe({
        next: res => {
          this.enrollingUsers = false;
          this.confirmDialog.alert('ERP Users Enrolled', res?.message || 'All ERP users enrolled with Biometric Device IDs.', 'success');
          this.loadMappings();
          this.loadPagedMappings();
        },
        error: err => {
          this.enrollingUsers = false;
          if (err?.status === 403 || err?.status === 401) return;
          this.confirmDialog.alert('Enrollment Failed', err?.error?.message || 'Could not enroll ERP users.', 'danger');
        }
      });
    });
  }

  enrollAdminAsStaff(): void {
    if (this.isAdminEnrolled) {
      this.confirmDialog.alert('Administrator Already Enrolled', 'Your administrator profile is already enrolled in the Staff directory with a Biometric Device ID.', 'info');
      return;
    }

    this.confirmDialog.confirm(
      'Enroll Administrator as Staff',
      'This will create an official Staff profile for your Administrator account (Principal / Management) and assign a unique Biometric Device ID for machine punches. Proceed?'
    ).subscribe(ok => {
      if (!ok) return;
      this.enrollingAdmin = true;
      this.http.post<any>(`${this.api}/attendance/mappings/enroll-admin`, {}).subscribe({
        next: res => {
          this.enrollingAdmin = false;
          this.confirmDialog.alert('Enrollment Successful', res?.message || 'Administrator successfully enrolled with Biometric Device ID.', 'success');
          this.loadMappings();
          this.loadPagedMappings();
        },
        error: err => {
          if (err?.status === 403 || err?.status === 401) {
            this.enrollingAdmin = false;
            return;
          }
          // If enroll-admin endpoint returned 404/405 (e.g. backend process not restarted yet), fallback via live Teachers API
          this.fallbackEnrollViaTeachers(err);
        }
      });
    });
  }

  private fallbackEnrollViaTeachers(primaryErr?: any): void {
    const user = this.authService.currentUser();
    const usedIds = new Set(this.people.map(p => p.biometricUserId?.trim()).filter(Boolean));
    let candidate = 9001;
    while (usedIds.has(candidate.toString())) {
      candidate++;
    }
    const bioId = candidate.toString();
    const teacherCount = this.people.filter(p => p.personType === 'Teacher').length;
    const empCode = `ADM-${String(teacherCount + 1).padStart(3, '0')}`;

    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
    const email = user?.username?.includes('@') ? user.username : undefined;

    const payload: any = {
      employeeCode: empCode,
      fullName: user?.fullName || 'Administrator',
      gender: 'Male',
      phoneNumber: phone,
      email: email,
      designation: 'Principal / Administrator',
      department: 'Administration & Management',
      staffType: 'NonTeaching',
      joiningDate: new Date().toISOString(),
      isActive: true,
      biometricUserId: bioId
    };

    this.http.post<any>(`${this.api}/teachers`, payload).subscribe({
      next: () => {
        this.enrollingAdmin = false;
        this.confirmDialog.alert(
          'Enrollment Successful',
          `Administrator "${payload.fullName}" successfully enrolled as Staff (Principal / Management) with Biometric Device ID ${bioId}.`,
          'success'
        );
        this.loadMappings();
        this.loadPagedMappings();
      },
      error: err2 => {
        this.enrollingAdmin = false;
        const msg = err2?.error?.message || primaryErr?.error?.message || 'Could not enroll administrator as staff.';
        this.confirmDialog.alert('Enrollment Failed', msg, 'danger');
      }
    });
  }

  autoGenerating = false;

  autoGenerateIds(overwrite = false): void {
    this.autoGenerating = true;
    const category = this.getServerCategoryParam();
    this.http.post<{ message: string; updatedCount: number }>(`${this.api}/attendance/mappings/auto-generate`, { category, overwriteExisting: overwrite }).subscribe({
      next: res => {
        this.autoGenerating = false;
        this.loadMappings();
        this.loadPagedMappings();
        this.confirmDialog.alert('Auto-Generation Complete', res.message || 'Biometric device IDs auto-generated.', 'success');
      },
      error: err => {
        this.autoGenerating = false;
        if (err?.status === 403 || err?.status === 401) return;
        this.confirmDialog.alert('Generation Failed', err?.error?.message || 'Could not auto-generate biometric IDs.', 'danger');
      }
    });
  }

  get enrolledInPageCount(): number {
    return this.pagedPeople.filter(p => p.isThumbEnrolled).length;
  }

  getThumbTooltip(p: MappingPerson): string {
    if (p.isThumbEnrolled) {
      if (p.lastBiometricPunchAt) {
        const raw = p.lastBiometricPunchAt.endsWith('Z') ? p.lastBiometricPunchAt : `${p.lastBiometricPunchAt}Z`;
        const dt = new Date(raw);
        if (!isNaN(dt.getTime())) {
          const istStr = dt.toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          });
          return `Thumb Enrolled ✓ (Verified: ${istStr} IST) · Click to unmark`;
        }
      }
      return 'Thumb Enrolled ✓ on Biometric Machine · Click to unmark';
    }
    return 'Click to mark Thumb [✓] as enrolled on Biometric Machine';
  }

  toggleThumbEnrollment(p: MappingPerson): void {
    const bioId = (p.biometricUserId || p.suggestedBiometricId || '').trim();
    if (!bioId) {
      this.confirmDialog.alert('Biometric ID Required', `Please assign a Biometric Device ID for "${p.name}" first.`, 'warning');
      return;
    }

    const nextState = !p.isThumbEnrolled;
    this.http.post<{ enrolled: boolean; biometricUserId: string; lastBiometricPunchAt?: string }>(
      `${this.api}/attendance/mappings/${p.personType.toLowerCase()}/${p.id}/toggle-thumb`,
      { enrolled: nextState, biometricUserId: bioId }
    ).subscribe({
      next: res => {
        p.isThumbEnrolled = res.enrolled;
        if (res.biometricUserId) {
          p.biometricUserId = res.biometricUserId;
        }
        p.lastBiometricPunchAt = res.lastBiometricPunchAt || undefined;

        const match = this.people.find(x => x.id === p.id);
        if (match) {
          match.isThumbEnrolled = p.isThumbEnrolled;
          match.biometricUserId = p.biometricUserId;
          match.lastBiometricPunchAt = p.lastBiometricPunchAt;
        }
      },
      error: err => {
        this.confirmDialog.alert('Update Failed', err?.error?.message || 'Could not update thumb enrollment status.', 'danger');
      }
    });
  }

  printEnrollmentSheet(): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.confirmDialog.alert('Popup Blocked', 'Please allow popups for this site to print the Enrollment Sheet.', 'warning');
      return;
    }

    printWindow.document.open();
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head><title>Preparing Enrollment Checklist...</title></head>
      <body style="font-family:'Segoe UI',Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#1e3a8a;">
        <div style="text-align:center;">
          <h3 style="margin:0 0 6px 0;">Preparing Complete Enrollment Checklist...</h3>
          <p style="margin:0;font-size:13px;color:#475569;">Loading all Students, Teachers &amp; Staff records...</p>
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();

    this.http.get<MappingPerson[]>(`${this.api}/attendance/mappings`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: data => {
        this.people = data || [];
        this.renderConsolidatedEnrollmentSheet(printWindow, this.people);
      },
      error: () => {
        const fallbackList = this.people.length ? this.people : (this.pagedPeople.length ? this.pagedPeople : this.filteredPeople);
        if (!fallbackList.length) {
          printWindow.close();
          this.confirmDialog.alert('Print Notice', 'No persons available to print right now.', 'warning');
          return;
        }
        this.renderConsolidatedEnrollmentSheet(printWindow, fallbackList);
      }
    });
  }

  private renderConsolidatedEnrollmentSheet(printWindow: Window, allRecords: MappingPerson[]): void {
    const statusFilter = (this.filterForm.get('mappingStatus')?.value || 'all').toLowerCase();
    const searchName = (this.filterForm.get('searchName')?.value || '').trim().toLowerCase();
    const searchCode = (this.filterForm.get('searchCode')?.value || '').trim().toLowerCase();
    const searchGroup = (this.filterForm.get('searchGroup')?.value || '').trim().toLowerCase();

    const matchesStatus = (p: MappingPerson): boolean => {
      if (statusFilter === 'mapped') return !!p.biometricUserId;
      if (statusFilter === 'unmapped') return !p.biometricUserId;
      if (statusFilter === 'enrolled') return !!p.isThumbEnrolled;
      if (statusFilter === 'pending_thumb') return !p.isThumbEnrolled;
      return true;
    };

    const matchesSearch = (p: MappingPerson): boolean => {
      if (searchName) {
        const hay = `${p.name || ''} ${p.parentName || ''} ${p.mobileNumber || ''}`.toLowerCase();
        if (!hay.includes(searchName)) return false;
      }
      if (searchCode) {
        const codeHay = `${p.code || ''} ${p.biometricUserId || ''} ${p.suggestedBiometricId || ''}`.toLowerCase();
        if (!codeHay.includes(searchCode)) return false;
      }
      if (searchGroup) {
        const grpHay = `${p.className || ''} ${p.sectionName || ''} ${p.batchName || ''} ${p.staffRoleLabel || ''}`.toLowerCase();
        if (!grpHay.includes(searchGroup)) return false;
      }
      return true;
    };

    const selectedClass = this.mapping.className?.trim();
    const selectedSection = this.mapping.sectionName?.trim();
    const selectedBatch = this.mapping.batchName?.trim();

    const studentsList = this.activeCategory === 'Teacher'
      ? []
      : allRecords.filter(p => {
          if (p.personType !== 'Student') return false;
          if (this.activeCategory === 'School' && p.stream !== 'School') return false;
          if (this.activeCategory === 'Coaching' && p.stream !== 'Coaching') return false;
          if (this.activeCategory === 'Hybrid' && p.stream !== 'Both') return false;
          if (selectedClass && p.className?.trim() !== selectedClass) return false;
          if (selectedSection && p.sectionName?.trim() !== selectedSection) return false;
          if (selectedBatch && p.batchName?.trim() !== selectedBatch) return false;
          return matchesStatus(p) && matchesSearch(p);
        });

    const includeStaff = this.activeCategory === 'Teacher' || (!selectedClass && !selectedSection && !selectedBatch && !searchGroup);
    const staffList = includeStaff
      ? allRecords.filter(p => (p.personType === 'Teacher' || p.personType === 'User') && matchesStatus(p) && matchesSearch(p))
      : [];

    const combinedList = [...studentsList, ...staffList];
    if (!combinedList.length) {
      printWindow.close();
      this.confirmDialog.alert('Print Notice', 'No persons to print in current filter.', 'warning');
      return;
    }

    const esc = (val?: string | null): string => (val || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const getClassOrderRank = (label: string): number => {
      const lower = label.toLowerCase();
      if (lower.includes('play') || /\bpg\b/.test(lower)) return -40;
      if (lower.includes('nursery') || /\bnur\b/.test(lower)) return -30;
      if (lower.includes('lkg') || lower.includes('l.k.g') || lower.includes('lower kg')) return -20;
      if (lower.includes('ukg') || lower.includes('u.k.g') || lower.includes('upper kg')) return -10;
      if (lower.includes('prep')) return -5;
      const numMatch = lower.match(/\b(\d{1,2})\b/);
      if (numMatch) return parseInt(numMatch[1], 10);
      return 1000;
    };

    const getStudentGroupLabel = (p: MappingPerson): string => {
      if (this.activeCategory === 'Coaching' && p.batchName) {
        return p.className ? `${p.className} · ${p.batchName}` : p.batchName;
      }
      if (p.className) {
        return p.sectionName ? `${p.className} - ${p.sectionName}` : p.className;
      }
      return p.batchName || 'Unassigned Class';
    };

    const sortPeopleByRollAndName = (a: MappingPerson, b: MappingPerson): number => {
      const rollA = parseInt((a.code || '').trim(), 10);
      const rollB = parseInt((b.code || '').trim(), 10);
      const numA = !isNaN(rollA) && /^\d+$/.test((a.code || '').trim());
      const numB = !isNaN(rollB) && /^\d+$/.test((b.code || '').trim());
      if (numA && numB && rollA !== rollB) return rollA - rollB;
      return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
    };

    const classGroupMap = new Map<string, MappingPerson[]>();
    for (const s of studentsList) {
      const key = getStudentGroupLabel(s);
      const arr = classGroupMap.get(key) || [];
      arr.push(s);
      classGroupMap.set(key, arr);
    }

    const sortedClassGroups = Array.from(classGroupMap.entries())
      .sort(([labelA], [labelB]) => {
        const rankDiff = getClassOrderRank(labelA) - getClassOrderRank(labelB);
        if (rankDiff !== 0) return rankDiff;
        return labelA.localeCompare(labelB, undefined, { numeric: true, sensitivity: 'base' });
      })
      .map(([label, items]) => ({
        title: label,
        badge: 'CLASS / SECTION',
        isStaff: false,
        items: [...items].sort(sortPeopleByRollAndName)
      }));

    if (staffList.length) {
      sortedClassGroups.push({
        title: 'Teachers, Admin & Staff',
        badge: 'FACULTY & STAFF',
        isStaff: true,
        items: [...staffList].sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }))
      });
    }

    const user = this.authService.currentUser();
    const activeBranchId = this.authService.selectedBranchId() || user?.branchId;
    const branchObj = user?.branches?.find(b => b.id === activeBranchId);
    const branchName = esc(branchObj?.name || user?.branchName || '');
    const branchAddrParts = branchObj
      ? [branchObj.address, branchObj.city, branchObj.state ? (branchObj.pincode ? `${branchObj.state} - ${branchObj.pincode}` : branchObj.state) : branchObj.pincode].filter(Boolean)
      : [];
    const branchAddress = esc(branchAddrParts.join(', '));
    const instituteName = esc(this.authService.getInstituteName() || 'Institution');
    const logoUrl = this.authService.getInstituteLogoUrl();
    const modelsSummary = esc(this.registeredModelsSummary);
    const dateStr = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
    const enrolledCount = combinedList.filter(x => x.isThumbEnrolled).length;
    const pendingCount = combinedList.length - enrolledCount;
    const summaryLabel = `${sortedClassGroups.length} Group(s) · Students (${studentsList.length})${staffList.length ? ' + Staff (' + staffList.length + ')' : ''}`;
    const docTitle = `Classwise Biometric & RFID Enrollment Checklist — Total (${combinedList.length})`;

    const buildRows = (items: MappingPerson[]): string => items.map((p, index) => {
      const codeOrRoll = esc(p.code) || '—';
      const affiliation = p.batchName
        ? `Batch: ${esc(p.batchName)}`
        : (p.className
          ? `${esc(p.className)}${p.sectionName ? ' - ' + esc(p.sectionName) : ''}`
          : (esc(p.staffRoleLabel) || 'Teacher'));
      const deviceId = esc(p.biometricUserId || p.suggestedBiometricId) || '—';
      const statusBadge = p.biometricUserId
        ? '<span style="color:#15803d; font-weight:bold;">[MAPPED]</span>'
        : '<span style="color:#b45309;">[SUGGESTED]</span>';
      const thumbCell = p.isThumbEnrolled
        ? '<td style="text-align:center; padding: 6px 5px; border: 1px solid #cbd5e1; font-size: 13px; font-weight: 800; color: #15803d; background: #f0fdf4;">[ &#10003; ]</td>'
        : '<td style="text-align:center; padding: 6px 5px; border: 1px solid #cbd5e1; font-size: 14px; color: #475569;">[ &nbsp; ]</td>';

      const subMetaParts = p.personType === 'Student'
        ? [p.parentName ? `C/O: ${esc(p.parentName)}` : '', esc(p.mobileNumber)]
        : [esc(p.staffRoleLabel), esc(p.mobileNumber)];
      const subMetaLine = subMetaParts.filter(Boolean).join(' · ');

      return `
        <tr>
          <td style="text-align:center; padding: 6px 5px; border: 1px solid #cbd5e1;">${index + 1}</td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">
            <div style="font-weight: 600;">${esc(p.name)}</div>
            ${subMetaLine ? `<div style="font-size: 9.5px; color: #475569; margin-top: 2px;">${subMetaLine}</div>` : ''}
          </td>
          <td style="text-align:center; padding: 6px 5px; border: 1px solid #cbd5e1;">${codeOrRoll}</td>
          <td style="padding: 6px 6px; border: 1px solid #cbd5e1;">${affiliation}</td>
          <td style="text-align:center; padding: 6px 6px; border: 1px solid #cbd5e1; font-size: 13px; font-weight: bold; color: #1e3a8a;">
            ${deviceId} <small style="font-size: 9.5px; font-weight: normal; margin-left: 3px;">${statusBadge}</small>
          </td>
          ${thumbCell}
          <td style="padding: 6px 6px; border: 1px solid #cbd5e1; color: #94a3b8;">____________________</td>
        </tr>
      `;
    }).join('');

    const buildLetterhead = (groupTitle?: string): string => `
      <div class="sheet-letterhead">
        <div class="lh-left">
          ${logoUrl ? `<img src="${esc(logoUrl)}" class="lh-logo" alt="Logo" />` : ''}
          <div class="lh-text">
            <h2>${instituteName}</h2>
            ${(branchName || branchAddress) ? `<p class="lh-branch">${branchName}${branchName && branchAddress ? ' · ' : ''}${branchAddress}</p>` : ''}
            <p class="lh-doc">BIOMETRIC &amp; RFID ENROLLMENT CHECKLIST${groupTitle ? ' · <strong>' + esc(groupTitle) + '</strong>' : ' · <strong>CLASSWISE DIRECTORY</strong>'}</p>
          </div>
        </div>
        <div class="lh-right">
          <div>Date: <strong>${dateStr} (IST)</strong></div>
          <div>Device: <strong>${modelsSummary}</strong></div>
        </div>
      </div>
    `;

    const sectionsHtml = sortedClassGroups.map((grp, idx) => {
      const grpEnrolled = grp.items.filter(x => x.isThumbEnrolled).length;
      const grpPending = grp.items.length - grpEnrolled;
      const codeColLabel = grp.isStaff ? 'Emp Code' : 'Roll / Adm No';

      return `
        <section class="class-section-block ${idx > 0 ? 'subsequent-block' : ''}">
          <div class="block-letterhead">${buildLetterhead(grp.title)}</div>
          <div class="class-banner ${grp.isStaff ? 'staff-banner' : ''}">
            <div class="cb-left">
              <span class="cb-tag">${grp.badge}</span>
              <span class="cb-title">${esc(grp.title)}</span>
            </div>
            <div class="cb-stats">
              <span>Total: <strong>${grp.items.length}</strong></span>
              <span class="cb-sep">|</span>
              <span style="color:#15803d;">Enrolled [&#10003;]: <strong>${grpEnrolled}</strong></span>
              <span class="cb-sep">|</span>
              <span style="color:#b45309;">Pending [ ]: <strong>${grpPending}</strong></span>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px;">#</th>
                <th>Full Name</th>
                <th style="width: 82px;">${codeColLabel}</th>
                <th style="width: 135px;">Class / Batch / Role</th>
                <th style="width: 130px;">Biometric Device ID</th>
                <th style="width: 60px;">Thumb [&#10003;]</th>
                <th style="width: 135px;">RFID Card Number</th>
              </tr>
            </thead>
            <tbody>
              ${buildRows(grp.items)}
            </tbody>
          </table>
          <div class="class-footer">
            <span><strong>${esc(grp.title)}</strong> — Total: <strong>${grp.items.length}</strong> · Enrolled: <strong style="color:#15803d;">${grpEnrolled}</strong> · Pending: <strong>${grpPending}</strong></span>
            <span>Verified By (Class Teacher / Operator Sign): ________________________</span>
          </div>
        </section>
      `;
    }).join('');

    const printHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${esc(docTitle)}</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0; background: #f1f5f9; color: #0f172a; font-size: 11px; }
          .no-print-toolbar {
            position: sticky; top: 0; z-index: 100;
            display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
            padding: 10px 24px;
            background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
            border-bottom: 1px solid #bfdbfe;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
          }
          .toolbar-left { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
          .toolbar-badge {
            background: #2563eb; color: #ffffff; font-weight: 700; font-size: 12px;
            padding: 5px 12px; border-radius: 8px; box-shadow: 0 2px 5px rgba(37, 99, 235, 0.25);
          }
          .toolbar-meta { font-size: 12px; color: #1e3a8a; font-weight: 600; }
          .toolbar-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
          .toggle-page-label {
            display: inline-flex; align-items: center; gap: 6px;
            background: #ffffff; border: 1px solid #bfdbfe; color: #1e3a8a;
            padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer;
          }
          .btn-print-now {
            background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
            color: #ffffff; border: none; padding: 8px 18px; border-radius: 999px;
            font-size: 12.5px; font-weight: 700; cursor: pointer;
            box-shadow: 0 4px 10px rgba(37, 99, 235, 0.28);
            display: inline-flex; align-items: center; gap: 6px;
          }
          .btn-print-now:hover { background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%); }
          .btn-close-tab {
            background: #ffffff; color: #475569; border: 1px solid #cbd5e1;
            padding: 7px 14px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer;
          }
          .btn-close-tab:hover { background: #f8fafc; color: #0f172a; }
          .sheet-container {
            max-width: 1100px; margin: 18px auto; background: #ffffff;
            padding: 20px 24px; border-radius: 12px; border: 1px solid #e2e8f0;
            box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
          }
          .instructions {
            background: #f1f5f9; padding: 6px 10px; border-radius: 4px;
            margin-bottom: 12px; font-size: 10.5px; border-left: 3px solid #2563eb;
          }
          .class-section-block { margin-bottom: 16px; }
          .block-letterhead { display: none; }
          body.page-per-class .top-letterhead { display: none; }
          body.page-per-class .block-letterhead { display: block; }
          body.page-per-class .class-section-block.subsequent-block {
            page-break-before: always;
            break-before: page;
            padding-top: 4px;
          }
          .sheet-letterhead {
            display: flex; align-items: center; justify-content: space-between; gap: 14px;
            border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 10px;
          }
          .lh-left { display: flex; align-items: center; gap: 10px; }
          .lh-logo { width: 42px; height: 42px; object-fit: contain; border-radius: 6px; border: 1px solid #e2e8f0; padding: 2px; }
          .lh-text h2 { margin: 0 0 2px 0; color: #1e3a8a; font-size: 15px; text-transform: uppercase; letter-spacing: 0.02em; }
          .lh-branch { margin: 0 0 2px 0; color: #475569; font-size: 10.5px; }
          .lh-doc { margin: 0; color: #1e40af; font-size: 11px; }
          .lh-right { text-align: right; font-size: 10px; color: #475569; line-height: 1.5; white-space: nowrap; }
          .class-banner {
            display: flex; align-items: center; justify-content: space-between; gap: 10px;
            background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
            border: 1px solid #bfdbfe; border-radius: 6px 6px 0 0; padding: 6px 12px;
            page-break-after: avoid; break-after: avoid;
          }
          .class-banner.staff-banner {
            background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
            border-color: #a7f3d0;
          }
          .cb-left { display: flex; align-items: center; gap: 8px; }
          .cb-tag {
            background: #2563eb; color: #ffffff; font-size: 9.5px; font-weight: 700;
            padding: 2px 7px; border-radius: 4px; letter-spacing: 0.04em;
          }
          .staff-banner .cb-tag { background: #059669; }
          .cb-title { font-size: 13px; font-weight: 800; color: #1e3a8a; }
          .staff-banner .cb-title { color: #065f46; }
          .cb-stats { font-size: 11px; color: #334155; display: flex; align-items: center; gap: 6px; }
          .cb-sep { color: #94a3b8; }
          table { width: 100%; border-collapse: collapse; margin-top: 0; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; break-inside: avoid; }
          th { background: #e2e8f0; color: #1e293b; font-weight: 700; padding: 6px 5px; border: 1px solid #cbd5e1; font-size: 10.5px; }
          tr:nth-child(even) { background-color: #f8fafc; }
          .class-footer {
            margin-top: 8px; padding-top: 6px; border-top: 1px dashed #cbd5e1;
            display: flex; justify-content: space-between; align-items: center;
            font-size: 10px; color: #475569; page-break-inside: avoid; break-inside: avoid;
          }
          .grand-footer {
            margin-top: 14px; padding: 8px 12px; background: #f8fafc;
            border: 1px solid #e2e8f0; border-radius: 6px;
            display: flex; justify-content: space-between; font-size: 10.5px; color: #334155;
          }
          @media print {
            .no-print-toolbar { display: none !important; }
            body { background: #ffffff !important; padding: 0 !important; }
            .sheet-container { max-width: 100% !important; margin: 0 !important; padding: 0 !important; border: none !important; box-shadow: none !important; }
            .class-section-block { margin-bottom: 16px; }
          }
        </style>
      </head>
      <body>
        <div class="no-print-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-badge">${instituteName} · ${esc(summaryLabel)}</span>
            <span class="toolbar-meta">Thumb Enrolled [&#10003;]: <strong style="color:#15803d;">${enrolledCount}</strong> &nbsp;|&nbsp; Pending [ ]: <strong>${pendingCount}</strong></span>
          </div>
          <div class="toolbar-actions">
            <label class="toggle-page-label">
              <input type="checkbox" onchange="document.body.classList.toggle('page-per-class', this.checked)" />
              1 Class Per Page
            </label>
            <button type="button" class="btn-print-now" onclick="window.print()">&#128424; Print Checklist / Save PDF</button>
            <button type="button" class="btn-close-tab" onclick="window.close()">&#10005; Close</button>
          </div>
        </div>
        <div class="sheet-container">
          <div class="top-letterhead">${buildLetterhead()}</div>
          <div class="instructions">
            <strong>Enrollment Checklist Instructions:</strong>
            1. Go to Biometric Machine &gt; Add User &gt; Enter <strong>Biometric Device ID</strong>.
            2. Enroll Student / Staff Face, Fingerprint or tap RFID card.
            3. Tick [&#10003;] for biometric enrolled or note the 10-digit RFID Card Number.
          </div>
          ${sectionsHtml}
          <div class="grand-footer">
            <span>Grand Total: <strong>${combinedList.length}</strong> (${studentsList.length} Students across ${classGroupMap.size} Classes${staffList.length ? ' + ' + staffList.length + ' Staff' : ''})</span>
            <span>Thumb Enrolled [&#10003;]: <strong style="color:#15803d;">${enrolledCount}</strong> · Pending [ ]: <strong>${pendingCount}</strong></span>
          </div>
        </div>
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 250); }
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(printHtml);
    printWindow.document.close();
  }

  retryEvent(event: EventLog): void {
    this.http.post(`${this.api}/attendance/biometric-events/${event.id}/retry`, {}).subscribe({
      next: response => {
        this.confirmDialog.alert('Event Retried', (response as any)?.message || 'Biometric event processed.', 'success');
        this.loadEvents();
      },
      error: err => this.confirmDialog.alert('Retry Failed', err?.error?.message || 'Could not retry biometric event.', 'danger')
    });
  }

  saveDevice(): void {
    const raw = this.deviceForm.getRawValue();
    if (!raw.name?.trim()) {
      this.confirmDialog.alert('Device Name Required', 'Please enter a Device Name before saving.', 'warning');
      return;
    }
    const payload = {
      name: raw.name.trim(),
      brand: raw.brand?.trim() || '',
      model: raw.model?.trim() || '',
      serialNumber: raw.serialNumber?.trim() || '',
      ipAddress: raw.ipAddress?.trim() || '',
      port: Number(raw.port) || 80,
      connectionMode: raw.connectionMode || 'ISAPI / HTTP Push',
      isActive: raw.isActive !== false
    };
    const request = this.editingId ? this.biometricService.updateDevice(this.editingId, payload) : this.biometricService.createDevice(payload);
    request.subscribe({
      next: () => {
        this.cancelForm();
        this.loadDevices();
        this.loadDevicePermissionsAndCatalog();
        this.confirmDialog.alert('Device Saved', 'Biometric device configuration saved successfully.', 'success');
      },
      error: err => {
        const message = err?.error?.message || 'Could not save device.';
        this.message = message;
        this.confirmDialog.alert('Device Save Failed', message, 'danger');
      }
    });
  }

  deleteDevice(device: Device): void {
    this.confirmDialog.confirm(
      'Delete Biometric Terminal',
      `Remove "${device.name}" from registered devices?`,
      'Delete',
      'Cancel'
    ).subscribe(confirmed => {
      if (!confirmed) return;
      this.biometricService.deleteDevice(device.id).subscribe({
        next: () => {
          this.loadDevices();
          this.loadDevicePermissionsAndCatalog();
        },
        error: err => this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Could not remove device.', 'danger')
      });
    });
  }

  editDevice(device: Device): void {
    this.editingId = device.id;
    const matchedPreset = this.deviceModels.find(p => p.modelCode.toLowerCase() === (device.model || '').trim().toLowerCase());
    this.deviceForm.patchValue({
      modelPreset: matchedPreset ? matchedPreset.id : '__CUSTOM__',
      name: device.name || '',
      brand: device.brand || '',
      model: device.model || '',
      serialNumber: device.serialNumber || '',
      ipAddress: device.ipAddress || '',
      port: device.port || 80,
      connectionMode: device.connectionMode || 'ISAPI / HTTP Push',
      isActive: device.isActive !== false
    });
    this.showForm = true;
  }

  cancelForm(): void {
    this.showForm = false;
    this.editingId = '';
    const defaultPreset = this.deviceModels.find(m => m.isDefault) || this.deviceModels[0];
    this.deviceForm.reset({
      modelPreset: defaultPreset ? defaultPreset.id : '__CUSTOM__',
      name: '',
      brand: defaultPreset ? defaultPreset.brand : '',
      model: defaultPreset ? defaultPreset.modelCode : '',
      serialNumber: '',
      ipAddress: '',
      port: defaultPreset ? (defaultPreset.defaultPort || 80) : 80,
      connectionMode: defaultPreset ? (defaultPreset.connectionMode || 'ISAPI / HTTP Push') : 'ISAPI / HTTP Push',
      isActive: true
    });
  }

  downloadingBridgeId = '';

  downloadBridge(device: Device): void {
    this.downloadingBridgeId = device.id;
    this.http.get(`${this.api}/biometric-devices/${device.id}/bridge-package`, {
      responseType: 'blob',
      observe: 'response'
    }).subscribe({
      next: resp => {
        this.downloadingBridgeId = '';
        const blob = resp.body;
        if (!blob) return;
        const safeSerial = (device.serialNumber || device.name || 'Device').replace(/[^A-Za-z0-9_-]/g, '');
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `IMSERP-Biometric-Bridge-${safeSerial}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.confirmDialog.alert(
          'Biometric Sync Bridge Downloaded',
          `ZIP package downloaded for "${device.name}".\n\n1. Extract the ZIP on your school PC (same Wi-Fi/LAN as the biometric terminal).\n2. Double-click IMSERP.BiometricBridge.exe and enter your terminal Admin Password once.\n3. Live attendance punches will start syncing automatically every 5 seconds!`,
          'success'
        );
      },
      error: async err => {
        this.downloadingBridgeId = '';
        if (err?.status === 403 || err?.status === 401) return;
        let message = 'Could not download Biometric Sync Bridge package.';
        if (err?.error instanceof Blob) {
          try {
            const text = await err.error.text();
            const parsed = JSON.parse(text);
            if (parsed?.message) message = parsed.message;
          } catch {}
        } else if (err?.error?.message) {
          message = err.error.message;
        }
        this.confirmDialog.alert('Download Failed', message, 'danger');
      }
    });
  }

  testConnection(device: Device): void {
    this.http.post<Device>(`${this.api}/biometric-devices/${device.id}/test-connection`, {}).subscribe({
      next: updated => {
        Object.assign(device, updated);
        this.confirmDialog.alert('Connection Test', updated.status === 'AdapterRequired' ? 'Device saved, but the vendor SDK/API adapter is still required.' : `Device status: ${updated.status}`, updated.status === 'Online' ? 'success' : 'warning');
      },
      error: err => {
        if (err?.status === 403 || err?.status === 401) return;
        const message = err?.error?.message || 'Connection test failed.';
        this.message = message;
        this.confirmDialog.alert('Connection Test Failed', message, 'danger');
      }
    });
  }

  simulatePunch(): void {
    this.simulating = true;
    const raw = this.simulationForm.getRawValue();
    const resolvedPersonType = raw.personType === 'Teacher' ? 'Teacher' : 'Student';
    this.http.post<any>(`${this.api}/attendance/biometric-events`, {
      personType: resolvedPersonType,
      biometricUserId: raw.biometricUserId.trim(),
      eventTime: new Date().toISOString(),
      deviceId: raw.deviceId || null,
      eventId: raw.eventId?.trim() || `SIM-${Date.now()}`,
      isCheckOut: false
    }).subscribe({
      next: response => {
        this.message = response?.message || 'Punch captured.';
        this.simulating = false;
        this.simulationForm.patchValue({ eventId: `SIM-${Date.now()}` });
        this.eventsPageIndex = 0;
        this.loadEvents();
        this.loadPagedMappings();
        this.loadMappings();
        this.confirmDialog.alert('Biometric Punch Captured', response?.message || 'Attendance was created successfully.', 'success');
      },
      error: err => {
        const message = err?.error?.message || 'Punch failed.';
        this.message = message;
        this.simulating = false;
        if (err?.status === 403 || err?.status === 401) return;
        this.loadEvents();
        this.confirmDialog.alert('Biometric Punch Failed', message, 'danger');
      }
    });
  }
}
