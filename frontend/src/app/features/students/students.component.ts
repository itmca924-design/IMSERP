import { Component, OnInit, OnDestroy, ViewChild, ElementRef, HostListener, ChangeDetectionStrategy, ChangeDetectorRef, Inject, Optional } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, FormsModule, AbstractControl, ValidationErrors, FormControl } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSortModule, MatSort, Sort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatExpansionModule, MatExpansionPanel } from '@angular/material/expansion';
import { CoachingService } from '../../core/services/coaching.service';
import {
  FeesService,
  AdmissionOfferApproach,
  AdmissionOfferDurationScope,
  AdmissionOfferFeeHeadRate,
  AdmissionOfferSelectionPayload,
  EligibleAdmissionOffer
} from '../../core/services/fees.service';
import { BatchDto } from '../../core/services/batches.service';
import { SchoolService, SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { HostelService, HostelDto, HostelBedDto } from '../../core/services/hostel.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LibraryService, LibraryMembershipPlanDto } from '../../core/services/library.service';
import { TransportService, TransportRouteDto, TransportRouteStopDto } from '../../core/services/transport.service';
import { StudentLeavingDialogComponent } from './student-leaving-dialog.component';
import { StudentSuspendDialogComponent } from './student-suspend-dialog.component';
import { StudentReadmissionDialogComponent } from './student-readmission-dialog.component';
import { ManageLibraryPlansDialogComponent } from '../library/manage-library-plans-dialog.component';
import { FeeCollectionDialogComponent } from '../fees/fee-collection-dialog.component';
import { GenerateInvoicesDialogComponent } from '../fees/generate-invoices-dialog.component';
import { StudentLedgerDialogComponent } from '../fees/student-ledger-dialog.component';
import { StudentFeeOverridesDialogComponent } from '../fees/student-fee-overrides-dialog.component';
import { printStudentLedgerStatement } from '../fees/student-ledger-print.util';
import { StudentIdCardDialogComponent } from './student-id-card-dialog.component';
import { StudentBonafideDialogComponent } from './student-bonafide-dialog.component';
import { StudentAdmissionFormDialogComponent } from './student-admission-form-dialog.component';
import { StudentProfile360DialogComponent } from './student-profile-360-dialog.component';
import { StudentRollSequencerDialogComponent } from './student-roll-sequencer-dialog.component';
import { StudentPortalLoginDialogComponent } from './student-portal-login-dialog.component';
import { StudentTransitGpsDialogComponent } from './student-transit-gps-dialog.component';
import { QuickAddTransportStopDialogComponent } from './quick-add-transport-stop-dialog.component';
import { QuickAddTransportRouteDialogComponent } from './quick-add-transport-route-dialog.component';
import { QuickClassSectionCrudDialogComponent, QuickClassSectionCrudDialogResult } from './quick-class-section-crud-dialog.component';
import { BulkTransportMappingDialogComponent } from './bulk-transport-mapping-dialog.component';
import { BulkDojUpdateDialogComponent } from './bulk-doj-update-dialog.component';
import { AuthService } from '../../core/services/auth.service';
import { InventoryService } from '../inventory/inventory.service';
import { UppercaseAutocorrectDirective } from '../../shared/directives/uppercase-autocorrect.directive';
import { SmartAddressComponent } from '../../shared/components/smart-address/smart-address.component';
import { InventoryItem } from '../inventory/inventory.models';
import { AiAdmissionAssistantService, AiParsedAdmissionData } from '../../core/services/ai-admission-assistant.service';
import { CustomFieldsService, CustomFieldDefinitionDto } from '../../core/services/custom-fields.service';
import { ManageCustomFieldsDialogComponent } from './manage-custom-fields-dialog.component';
import { StudentBulkImportDialogComponent } from './student-bulk-import-dialog.component';
import { StudentDirectoryReportDialogComponent } from './student-directory-report-dialog.component';
import { AadhaarQrScannerDialogComponent } from './aadhaar-qr-scanner-dialog.component';
import { ParsedAadhaarData } from '../../shared/utils/aadhaar-qr-parser.util';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { environment } from '../../../environments/environment';

const API_BASE = environment.apiBaseUrl;

export interface StudentAdmissionDialogData {
  studentId: string;
}

export class DateRangeInstantErrorMatcher implements ErrorStateMatcher {
  isErrorState(control: FormControl | null, form: any | null): boolean {
    const isControlInvalid = !!(control && control.invalid && (control.dirty || control.touched || control.value));
    const isCrossConflict = !!(control?.hasError('dojBeforeDob') || (form && form.hasError && form.hasError('dojBeforeDob')));
    return isControlInvalid || isCrossConflict;
  }
}

@Component({
  selector: 'app-students',
  standalone: true,
  imports: [
    CommonModule,
    IstDatetimeDirective,
    ResizableTableDirective,
    RouterModule,
    ReactiveFormsModule,
    FormsModule,
    MatCardModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatCheckboxModule,
    MatDialogModule,
    MatMenuModule,
    MatDividerModule,
    MatExpansionModule,
    UppercaseAutocorrectDirective,
    SmartAddressComponent
  ],
  template: `
    <div class="students-wrapper" [class.admission-dialog-mode]="isAdmissionDialogMode">
      @if (isAdmissionDialogMode) {
        <div class="admission-dialog-header">
          <div class="admission-dialog-heading">
            <div class="admission-dialog-icon"><mat-icon>manage_accounts</mat-icon></div>
            <div>
              <h2>Edit Student Admission Record</h2>
              <p>Update the complete admission and enrollment form.</p>
            </div>
          </div>
          <button mat-icon-button type="button" class="admission-dialog-close" (click)="closeAdmissionDialog()" [disabled]="saving" aria-label="Close">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      }
      @if (!isAdmissionDialogMode) {
      <div class="header-actions">
        <div>
          <h2>Student Directory &amp; Admissions</h2>
          @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
            <p>Unified admissions for School &amp; Coaching. School students can seamlessly enroll into evening coaching batches.</p>
          }
          @if (authService.hasSchoolModule() && !authService.hasCoachingModule()) {
            <p>Comprehensive school student admissions, academic class assignments, and student directory.</p>
          }
          @if (!authService.hasSchoolModule() && authService.hasCoachingModule()) {
            <p>Manage student admissions, batch enrollments, and coaching tuition records.</p>
          }
        </div>
        <div class="header-btns">
          <a matButton="filled" routerLink="/students/retention" class="retention-link-btn" matTooltip="AI Early Warning &amp; Dropout Prevention Desk" style="background: linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%); color: #fff; font-weight: 600; border-radius: 8px; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; padding: 0 14px; height: 38px;">
            <mat-icon style="font-size: 20px; width: 20px; height: 20px;">psychology</mat-icon>
            <span>Dropout AI Agent</span>
          </a>

          @if (authService.hasSchoolModule() && !authService.isTeacher()) {
            <a matButton="filled" routerLink="/students/promotion" class="promotion-link-btn">
              <mat-icon>trending_up</mat-icon>
              <span>Promote Students</span>
            </a>
          }
    
          <!-- Quick Operations Dropdown -->
          <button [matMenuTriggerFor]="quickActionsMenu" class="more-actions-btn" matTooltip="Student Leaves, Gate Passes, Classes &amp; Roll Sequencer" matButton="filled">
            <mat-icon style="color:#0284c7;">tune</mat-icon>
            <span>More Actions</span>
            <mat-icon style="font-size:18px; width:18px; height:18px; margin-left:2px;">arrow_drop_down</mat-icon>
          </button>
          <mat-menu #quickActionsMenu="matMenu" class="student-quick-menu">
            <a mat-menu-item routerLink="/students/retention">
              <mat-icon style="color:#4f46e5;">psychology</mat-icon>
              <span>AI Dropout &amp; Retention Agent</span>
            </a>
            <a mat-menu-item routerLink="/students/leaves">
              <mat-icon style="color:#d97706;">event_busy</mat-icon>
              <span>Student Leaves</span>
            </a>
            <a mat-menu-item routerLink="/students/gate-pass">
              <mat-icon style="color:#0284c7;">meeting_room</mat-icon>
              <span>Gate Passes</span>
            </a>
            @if (authService.hasSchoolModule() && !authService.isTeacher()) {
              <mat-divider></mat-divider>
            }
            @if (authService.hasSchoolModule() && !authService.isTeacher()) {
              <a mat-menu-item routerLink="/school/classes">
                <mat-icon style="color:#2563eb;">domain</mat-icon>
                <span>Classes &amp; Sections</span>
              </a>
            }
            @if (authService.hasSchoolModule() && !authService.isTeacher()) {
              <button mat-menu-item (click)="openRollSequencer()">
                <mat-icon style="color:#7c3aed;">format_list_numbered</mat-icon>
                <span>Roll No. Sequencer</span>
              </button>
            }
            <button mat-menu-item (click)="openClassWiseDirectoryReportDialog()">
              <mat-icon style="color:#1d4ed8;">print</mat-icon>
              <span>Class-Wise Print Report</span>
            </button>
            @if (authService.hasTransportModule() && !authService.isTeacher()) {
              <button mat-menu-item (click)="openBulkTransportMappingDialog()">
                <mat-icon style="color:#ea580c;">directions_bus</mat-icon>
                <span>Bulk Class-Wise Transport Map</span>
              </button>
            }
            @if (!authService.isTeacher()) {
              <button mat-menu-item (click)="openBulkDojUpdateDialog()">
                <mat-icon style="color:#2563eb;">event_note</mat-icon>
                <span>Bulk Class-Wise DOJ &amp; SR Sync</span>
              </button>
              <mat-divider></mat-divider>
              <button mat-menu-item (click)="openBulkImportDialog()">
                <mat-icon style="color:#059669;">upload_file</mat-icon>
                <span>Bulk Import Excel / CSV</span>
              </button>
              <button mat-menu-item (click)="syncSiblingsByPhone()">
                <mat-icon style="color:#0d9488;">family_restroom</mat-icon>
                <span>Auto-Link Siblings by Phone</span>
              </button>
              <button mat-menu-item (click)="exportStudentsToExcel()">
                <mat-icon style="color:#0284c7;">download</mat-icon>
                <span>Export Directory to Excel (.xlsx)</span>
              </button>
              <button mat-menu-item (click)="openManageCustomFields()">
                <mat-icon style="color:#0f766e;">tune</mat-icon>
                <span>Manage Custom Fields</span>
              </button>
            }
          </mat-menu>

          @if (!authService.isTeacher() && !showForm) {
            <button type="button" color="primary" class="action-btn" (click)="openBulkDojUpdateDialog()" matButton="filled" matTooltip="Update Admission Dates (DOJ) &amp; auto-sync SR Number years for an entire class in one grid">
              <mat-icon>event_note</mat-icon>
              <span>Bulk Update DOJ</span>
            </button>
            @if (authService.hasTransportModule()) {
              <button type="button" color="primary" class="action-btn" (click)="openBulkTransportMappingDialog()" matButton="filled" matTooltip="Assign Bus Route, Stop & Custom Monthly Fare to a full Class in one screen">
                <mat-icon>directions_bus</mat-icon>
                <span>Bulk Transport Map</span>
              </button>
            }
            <button type="button" (click)="openBulkImportDialog()" matButton="filled" style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); color: #fff; font-weight: 600; border-radius: 8px; display: inline-flex; align-items: center; gap: 6px; padding: 0 14px; height: 38px;" matTooltip="Bulk Import Students from Excel (.xlsx / .csv) with Auto Custom Fields &amp; Duplicate Check">
              <mat-icon style="font-size: 19px; width: 19px; height: 19px;">upload_file</mat-icon>
              <span>Bulk Import Excel</span>
            </button>
            <button type="button" (click)="exportStudentsToExcel()" [disabled]="loading" matButton="filled" style="background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%); color: #fff; font-weight: 600; border-radius: 8px; display: inline-flex; align-items: center; gap: 6px; padding: 0 14px; height: 38px;" matTooltip="Download full filtered Student Directory (including Custom Fields) as Excel (.xlsx)">
              <mat-icon style="font-size: 19px; width: 19px; height: 19px;">download</mat-icon>
              <span>Export Excel</span>
            </button>
          }
    
          @if (!authService.isTeacher()) {
            <button color="primary" class="add-btn app-button-update" (click)="toggleForm()" matButton="filled">
              <mat-icon>{{ showForm ? 'close' : 'person_add' }}</mat-icon>
              <span>{{ showForm ? 'Cancel' : (isEditMode ? 'Edit Student' : 'New Admission') }}</span>
            </button>
          }
        </div>
      </div>
      }
    
      <!-- Add/Edit Student Form Card -->
      @if (isAdmissionDialogMode && loading) {
        <div class="admission-dialog-loading">
          <mat-spinner diameter="32"></mat-spinner>
          <span>Loading complete student admission record...</span>
        </div>
      }
      @if (showForm && (!isAdmissionDialogMode || !loading)) {
        <mat-card class="form-card mat-elevation-z2">
          <mat-card-content>
            <div class="form-title-bar full-span">
              <div class="form-title">
                <mat-icon color="primary">{{ isEditMode ? 'edit' : 'person_add' }}</mat-icon>
                <span>{{ isEditMode ? 'Edit Student Record' : 'New Student Admission &amp; Enrollment' }}</span>
              </div>
              @if (!isEditMode) {
                <button type="button" class="ai-copilot-toggle-btn" (click)="toggleAiCopilot()" [class.active-btn]="isAiCopilotOpen">
                  <mat-icon class="ai-sparkle-anim">auto_awesome</mat-icon>
                  <span>{{ isAiCopilotOpen ? 'Hide AI Assistant' : '✨ Agentic AI Copilot (बोलकर फॉर्म भरें)' }}</span>
                  <span class="free-badge">100% FREE</span>
                </button>
              }
            </div>

            <!-- Agentic AI Smart Admission Copilot Deck -->
            @if (!isEditMode && isAiCopilotOpen) {
              <div class="ai-copilot-container full-span">
                <div class="ai-copilot-card">
                  <!-- Copilot Header -->
                  <div class="ai-copilot-header">
                    <div class="ai-copilot-title-group">
                      <div class="ai-avatar-icon">
                        <mat-icon>psychology</mat-icon>
                      </div>
                      <div class="ai-title-text">
                        <div class="ai-main-title-row">
                          <h4>Agentic AI Smart Admission Copilot</h4>
                          <span class="ai-pill-active">⚡ Instant Voice &amp; Text</span>
                        </div>
                        <p>Mic दबाकर बोलें या नीचे टेक्स्ट पेस्ट करें — AI अपने आप फॉर्म भर देगा।</p>
                      </div>
                    </div>
                    <div class="ai-header-controls">
                      <button type="button" class="ai-engine-tag-btn" (click)="openGeminiKeyModal()" matTooltip="Google Gemini 2.0 Flash Free Key (Optional)">
                        <mat-icon>vpn_key</mat-icon>
                        <span>{{ hasGeminiKey ? 'Gemini 2.0 Flash (Active)' : 'Free Built-in AI (Active)' }}</span>
                      </button>
                      <button type="button" class="ai-minimize-btn" (click)="toggleAiCopilot()" matTooltip="Hide Copilot">
                        <mat-icon>close</mat-icon>
                      </button>
                    </div>
                  </div>

                  <!-- Listening Visualizer -->
                  @if (isAiListening) {
                    <div class="ai-mic-listening-banner">
                      <div class="wave-visualizer">
                        <span class="wave-bar w1"></span>
                        <span class="wave-bar w2"></span>
                        <span class="wave-bar w3"></span>
                        <span class="wave-bar w4"></span>
                        <span class="wave-bar w5"></span>
                      </div>
                      <div class="listening-status-text">
                        <strong>🔴 AI सुन रहा है... (Listening in {{ aiSpeechLang === 'hi-IN' ? 'हिन्दी / Hinglish' : 'English' }})</strong>
                        <span>बोलिए: "{{ authService.hasCoachingModule() ? 'Student Name, Class, Father Name, Mobile Number, DOB, Address, Stream या Batch...' : 'Student Name, Class, Section, Father Name, Mobile Number, DOB, Address...' }}"</span>
                      </div>
                      <button type="button" class="stop-speech-action-btn" (click)="toggleAiSpeech()">
                        <mat-icon>mic_off</mat-icon> Stop
                      </button>
                    </div>
                  }

                  <!-- Input Textarea & Action Bar -->
                  <div class="ai-prompt-box">
                    <textarea
                      class="ai-prompt-textarea"
                      rows="3"
                      [(ngModel)]="aiInputText"
                      [ngModelOptions]="{standalone: true}"
                      (input)="onAiInputTextInput()"
                      [placeholder]="authService.hasCoachingModule() ? 'यहाँ बोलें या टाइप/पेस्ट करें... (उदा: Student Name, Class, Father Name, Mobile Number, DOB, Address, Stream या Coaching Batch...)' : 'यहाँ बोलें या टाइप/पेस्ट करें... (उदा: Student Name, Class, Section, Father Name, Mobile Number, DOB, Address...)'"></textarea>

                    <div class="ai-prompt-toolbar">
                      <div class="toolbar-left">
                        <button
                          type="button"
                          class="ai-speech-mic-btn"
                          [class.recording]="isAiListening"
                          (click)="toggleAiSpeech()">
                          <mat-icon>{{ isAiListening ? 'mic_off' : 'mic' }}</mat-icon>
                          <span>{{ isAiListening ? 'Stop Mic' : '🎙️ Mic से बोलें (Voice)' }}</span>
                        </button>
                        <button
                          type="button"
                          class="ai-lang-switch-btn"
                          (click)="toggleAiSpeechLang()"
                          [matTooltip]="'Current language: ' + (aiSpeechLang === 'hi-IN' ? 'Hindi / Hinglish' : 'English')">
                          <mat-icon>language</mat-icon>
                          <span>{{ aiSpeechLang === 'hi-IN' ? 'हिन्दी / Hinglish' : 'English' }}</span>
                        </button>
                      </div>
                      <div class="toolbar-right">
                        @if (aiInputText) {
                          <button type="button" class="ai-reset-btn" (click)="clearAiInput()">
                            <mat-icon>clear</mat-icon> Clear
                          </button>
                        }
                        <button
                          type="button"
                          class="ai-autofill-btn"
                          [disabled]="!aiInputText.trim() || aiIsProcessing"
                          (click)="parseAndAutoFillForm()">
                          <mat-icon [class.spin-anim]="aiIsProcessing">{{ aiIsProcessing ? 'sync' : 'auto_fix_high' }}</mat-icon>
                          <span>{{ aiIsProcessing ? 'AI Processing...' : '✨ Auto-Fill Form (फॉर्म भरें)' }}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- Parsed Feedback Summary Banner -->
                  @if (aiParsedResult) {
                    <div class="ai-success-feedback-box">
                      <div class="feedback-top-row">
                        <div class="feedback-icon">
                          <mat-icon>verified</mat-icon>
                        </div>
                        <div>
                          <strong>AI ने सफलतापूर्वक {{ aiParsedResult.summaryList.length }} फ़ील्ड्स भर दिए हैं!</strong>
                          <p>नीचे फॉर्म में वैल्यूज चेक कर लें और अंत में <strong>"Confirm Admission"</strong> दबाएं।</p>
                        </div>
                      </div>
                      <div class="feedback-tags-row">
                        @for (item of aiParsedResult.summaryList; track item) {
                          <span class="ai-extracted-tag">{{ item }}</span>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <form [formGroup]="studentForm" (ngSubmit)="onSubmitStudent()" class="form-grid">
              <!-- Profile Photo Upload (full-width, centered) -->
              <div class="photo-upload-area full-span">
                <div class="photo-preview-wrap">
                  <div class="photo-circle" (click)="triggerFileInput()">
                    @if (photoPreview) {
                      <img [src]="photoPreview" alt="Preview" class="photo-img" />
                    }
                    @if (!photoPreview) {
                      <div class="photo-placeholder">
                        <mat-icon class="photo-placeholder-icon">add_a_photo</mat-icon>
                        <span>Upload Photo</span>
                      </div>
                    }
                  </div>
                  <div class="photo-actions">
                    <button type="button" color="primary" (click)="triggerFileInput()" matButton="filled">
                      <mat-icon>upload</mat-icon> {{ photoPreview ? 'Change Photo' : 'Upload Photo' }}
                    </button>
                    @if (photoPreview) {
                      <button type="button" color="warn" (click)="removePhoto()" matTooltip="Remove photo" mat-icon-button>
                        <mat-icon>delete</mat-icon>
                      </button>
                    }
                  </div>
                </div>
                <input #fileInput type="file" accept="image/*" style="display:none" (change)="onFileSelected($event)" />
              </div>
              <!-- Enrollment Streams Selector Box -->
              <div class="stream-selector-box full-span">
                <div class="stream-selector-title">
                  <mat-icon color="primary">hub</mat-icon>
                  <span>Select Enrollment Stream(s)</span>
                </div>
                <div class="stream-checkboxes">
                  @if (authService.hasSchoolModule()) {
                    <mat-checkbox formControlName="isSchoolStudent" (change)="onStreamCheckChanged()" color="primary">
                      <span class="chk-label">🏫 <strong>School Enrollment</strong> (Class, Section, Admission No)</span>
                    </mat-checkbox>
                  }
                  @if (authService.hasCoachingModule()) {
                    <mat-checkbox formControlName="isCoachingStudent" (change)="onStreamCheckChanged()" color="primary">
                      <span class="chk-label">🎯 <strong>Coaching Enrollment</strong> (Batch, Monthly Tuition Fee)</span>
                    </mat-checkbox>
                  }
                  @if (authService.hasHostelModule()) {
                    <mat-checkbox formControlName="isHostelStudent" (change)="onHostelCheckChanged()" color="accent">
                      <span class="chk-label">🏨 <strong>Hostel Resident (Optional)</strong> (Room &amp; Bed Allotment)</span>
                    </mat-checkbox>
                  }
                  @if (authService.hasLibraryModule()) {
                    <mat-checkbox formControlName="isLibraryMember" (change)="onLibraryCheckChanged()" color="primary">
                      <span class="chk-label">📚 <strong>Library Membership (Optional)</strong> (Books &amp; Reading Shifts)</span>
                    </mat-checkbox>
                  }
                  @if (authService.hasTransportModule()) {
                    <mat-checkbox formControlName="isTransportStudent" (change)="onTransportCheckChanged()" color="primary">
                      <span class="chk-label">🚌 <strong>Transport Facility (Optional)</strong> (Route &amp; Stop Assignment)</span>
                    </mat-checkbox>
                  }
                </div>
                @if (!studentForm.value.isSchoolStudent && !studentForm.value.isCoachingStudent && (authService.hasSchoolModule() || authService.hasCoachingModule())) {
                  <div class="stream-hint-warn">
                    <mat-icon>warning_amber</mat-icon>
                    <span>Please select at least one stream ({{ authService.hasSchoolModule() && authService.hasCoachingModule() ? 'School, Coaching, or both' : (authService.hasSchoolModule() ? 'School' : 'Coaching') }}).</span>
                  </div>
                }
              </div>
              <mat-accordion class="admission-sections" [multi]="true">
              <!-- School Section Details (if School is checked) -->
              @if (studentForm.value.isSchoolStudent) {
                <mat-expansion-panel #schoolAdmissionPanel [expanded]="true" class="enrollment-panel full-span school-panel">
                  <mat-expansion-panel-header>
                    <mat-panel-title>
                      <mat-icon>domain</mat-icon>
                      <span>School Academic Assignment</span>
                    </mat-panel-title>
                    <mat-panel-description>Class, section &amp; admission details</mat-panel-description>
                  </mat-expansion-panel-header>
                  <div class="enrollment-panel-fields">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Admission / SR Number (दाखिला / Reg No)</mat-label>
                  <input matInput formControlName="admissionNumber" placeholder="e.g. 1042 or ADM-2026-0001" style="color:#1e40af;font-weight:600;" />
                  <button type="button" mat-icon-button matSuffix (click)="generateAdmissionNumber(true)" matTooltip="Auto-suggest next institutional admission number">
                    <mat-icon style="font-size: 20px; color: #2563eb;">autorenew</mat-icon>
                  </button>
                  <mat-hint>Enter manual register/reg no. or auto-suggest</mat-hint>
                  @if (studentForm.get('admissionNumber')?.hasError('duplicateAdm')) {
                    <mat-error>{{ admDuplicateError }}</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Admission / Joining Date</mat-label>
                  <input matInput type="date" formControlName="joiningDate" [min]="minDoj" [max]="maxDoj" [errorStateMatcher]="dateErrorMatcher" />
                  <mat-icon matSuffix>event</mat-icon>
                  <mat-hint>Format: DD-MM-YYYY • Allowed range: 01-01-2010 to {{ maxDojFormatted }}</mat-hint>
                  @if (studentForm.get('joiningDate')?.hasError('required')) {
                    <mat-error>Admission date is required</mat-error>
                  }
                  @if (studentForm.get('joiningDate')?.hasError('futureDate')) {
                    <mat-error>Admission date cannot be more than 1 year in advance (Max: {{ maxDojFormatted }})</mat-error>
                  }
                  @if (studentForm.get('joiningDate')?.hasError('invalidRange')) {
                    <mat-error>Date must be between 01-01-2010 and {{ maxDojFormatted }}</mat-error>
                  }
                  @if (studentForm.hasError('dojBeforeDob') || studentForm.get('joiningDate')?.hasError('dojBeforeDob')) {
                    <mat-error>Admission date must be strictly after Date of Birth</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>School Class</mat-label>
                  <mat-select formControlName="classId" placeholder="Select School Class" (selectionChange)="onClassSelectionChange($event.value)" panelClass="batch-filter-panel">
                    <mat-option [value]="''">-- Select School Class --</mat-option>
                    @for (c of schoolClasses; track c) {
                      <mat-option [value]="c.id">
                        {{ c.name }}
                      </mat-option>
                    }
                  </mat-select>
                  <button
                    type="button"
                    mat-icon-button
                    matSuffix
                    class="inline-quick-crud-btn"
                    (click)="$event.stopPropagation(); openQuickClassSectionCrud('class')"
                    matTooltip="Quick Add / Manage School Classes & Sections">
                    <mat-icon>add_circle</mat-icon>
                  </button>
                  @if (studentForm.get('classId')?.hasError('required')) {
                    <mat-error>School Class is required</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Class Section</mat-label>
                  <mat-select formControlName="sectionId" placeholder="Select Section" panelClass="batch-filter-panel">
                    <mat-option [value]="''">-- Select Section --</mat-option>
                    @for (s of formSections; track s) {
                      <mat-option [value]="s.id">
                        Section {{ s.name }} (Cap: {{ s.maxCapacity }}{{ s.roomNumber ? ' • Room ' + s.roomNumber : '' }})
                      </mat-option>
                    }
                  </mat-select>
                  <button
                    type="button"
                    mat-icon-button
                    matSuffix
                    class="inline-quick-crud-btn"
                    (click)="$event.stopPropagation(); openQuickClassSectionCrud('section')"
                    matTooltip="Quick Add / Manage Sections">
                    <mat-icon>add_circle</mat-icon>
                  </button>
                  @if (formSections.length === 0 && studentForm.value.classId) {
                    <mat-hint>No sections configured for this class</mat-hint>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>School Roll Number (क्रमांक)</mat-label>
                  <input matInput formControlName="schoolRollNumber" placeholder="e.g. 1, 2, 3..." style="color:#1e40af;font-weight:600;" />
                  <button type="button" mat-icon-button matSuffix (click)="generateSchoolRollNumber(true)" matTooltip="Auto-generate next roll number for class">
                    <mat-icon style="font-size: 20px; color: #2563eb;">autorenew</mat-icon>
                  </button>
                  <mat-hint>Auto-generated or custom class roll number</mat-hint>
                </mat-form-field>
                  </div>
                </mat-expansion-panel>
              }
              <!-- Coaching Section Details (if Coaching is checked) -->
              @if (studentForm.value.isCoachingStudent) {
                <mat-expansion-panel #coachingAdmissionPanel [expanded]="true" class="enrollment-panel full-span coaching-panel">
                  <mat-expansion-panel-header>
                    <mat-panel-title>
                      <mat-icon>school</mat-icon>
                      <span>Coaching Batch &amp; Fee Assignment</span>
                    </mat-panel-title>
                    <mat-panel-description>Academic class, batch &amp; fee details</mat-panel-description>
                  </mat-expansion-panel-header>
                  <div class="enrollment-panel-fields">
                @if (!studentForm.value.isSchoolStudent) {
                  <mat-form-field appearance="outline">
                    <mat-label>Coaching / Joining Date</mat-label>
                    <input matInput type="date" formControlName="joiningDate" [min]="minDoj" [max]="maxDoj" [errorStateMatcher]="dateErrorMatcher" />
                    <mat-icon matSuffix>event</mat-icon>
                    <mat-hint>Format: DD-MM-YYYY • Allowed range: 01-01-2010 to {{ maxDojFormatted }}</mat-hint>
                    @if (studentForm.get('joiningDate')?.hasError('required')) {
                      <mat-error>Coaching / Joining date is required</mat-error>
                    }
                    @if (studentForm.get('joiningDate')?.hasError('futureDate')) {
                      <mat-error>Coaching / Joining date cannot be more than 1 year in advance (Max: {{ maxDojFormatted }})</mat-error>
                    }
                    @if (studentForm.get('joiningDate')?.hasError('invalidRange')) {
                      <mat-error>Date must be between 01-01-2010 and {{ maxDojFormatted }}</mat-error>
                    }
                    @if (studentForm.hasError('dojBeforeDob') || studentForm.get('joiningDate')?.hasError('dojBeforeDob')) {
                      <mat-error>Coaching / Joining date must be strictly after Date of Birth</mat-error>
                    }
                  </mat-form-field>
                }
                <!-- Dedicated Coaching Entry / Joining Date for School Students who also enroll in Coaching -->
                @if (studentForm.value.isSchoolStudent) {
                  <mat-form-field appearance="outline">
                    <mat-label>Coaching Entry Date (Optional)</mat-label>
                    <input matInput type="date" formControlName="coachingJoiningDate" [min]="minDoj" [max]="maxDoj" />
                    <mat-icon matSuffix>event</mat-icon>
                    <mat-hint class="single-line-hint" title="Coaching start date (defaults to School admission date if blank)">Format: DD-MM-YYYY • Defaults to School admission date</mat-hint>
                  </mat-form-field>
                }
                <!-- Academic Class Selection for Coaching Student (if not a School Student) -->
                @if (!studentForm.value.isSchoolStudent) {
                  <mat-form-field appearance="outline">
                    <mat-label>Academic Class (कक्षा)</mat-label>
                    <mat-select formControlName="classId" placeholder="Select Academic Class" (selectionChange)="onClassSelectionChange($event.value)" panelClass="batch-filter-panel">
                      <mat-option [value]="''">-- Select Academic Class --</mat-option>
                      @for (c of schoolClasses; track c) {
                        <mat-option [value]="c.id">
                          {{ c.name }}
                        </mat-option>
                      }
                    </mat-select>
                    <button
                      type="button"
                      mat-icon-button
                      matSuffix
                      class="inline-quick-crud-btn"
                      (click)="$event.stopPropagation(); openQuickClassSectionCrud('class')"
                      matTooltip="Quick Add / Manage Academic Classes">
                      <mat-icon>add_circle</mat-icon>
                    </button>
                    @if (studentForm.get('classId')?.hasError('required')) {
                      <mat-error>Academic Class is required</mat-error>
                    }
                  </mat-form-field>
                }
                <mat-form-field appearance="outline">
                  <mat-label>Coaching Batch</mat-label>
                  <mat-select formControlName="batchId" placeholder="Select Coaching Batch" panelClass="batch-filter-panel">
                    <mat-option [value]="''">-- Select Coaching Batch --</mat-option>
                    @for (b of formBatches; track b) {
                      <mat-option [value]="b.id">
                        {{ b.name }}
                      </mat-option>
                    }
                  </mat-select>
                  @if (studentForm.get('batchId')?.hasError('required')) {
                    <mat-error>Batch selection is required for coaching</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Coaching Roll Number</mat-label>
                  <input matInput formControlName="rollNumber" [readonly]="true" placeholder="Select batch first..." style="cursor: default;" />
                  @if (!rollNumberLoading) {
                    <mat-icon matSuffix matTooltip="Auto-generated based on batch">lock</mat-icon>
                  }
                  @if (rollNumberLoading) {
                    <mat-progress-bar mode="indeterminate" style="position:absolute;bottom:0;left:0;right:0;"></mat-progress-bar>
                  }
                  @if (!isEditMode) {
                    <mat-hint>Auto-generated when batch is selected</mat-hint>
                  }
                  @if (studentForm.get('rollNumber')?.hasError('required')) {
                    <mat-error>Roll number is required</mat-error>
                  }
                </mat-form-field>
                <div class="batch-class-badge-container">
                  <div class="batch-class-badge-box" [class.has-class]="getSelectedBatchClassName()">
                    <div class="batch-class-hdr">
                      <mat-icon class="class-icon">school</mat-icon>
                      <span class="hdr-text">Batch Target Class</span>
                    </div>
                    <div class="batch-class-val">
                      @if (getSelectedBatchClassName()) {
                        <span class="batch-class-badge">
                          <mat-icon class="badge-dot-icon">verified</mat-icon>
                          {{ getSelectedBatchClassName() }}
                        </span>
                      }
                      @if (!getSelectedBatchClassName() && studentForm.value.batchId) {
                        <span class="batch-class-general">
                          <mat-icon class="badge-dot-icon">all_inclusive</mat-icon>
                          General / All Classes
                        </span>
                      }
                      @if (!studentForm.value.batchId) {
                        <span class="batch-class-hint">
                          Select batch to view target class
                        </span>
                      }
                    </div>
                  </div>
                </div>
                  </div>
                </mat-expansion-panel>
              }
              <!-- Hostel Residential Details (if Hostel is checked) -->
              @if (studentForm.value.isHostelStudent) {
                <mat-expansion-panel #hostelAdmissionPanel [expanded]="true" class="enrollment-panel full-span hostel-panel">
                  <mat-expansion-panel-header>
                    <mat-panel-title>
                      <mat-icon>apartment</mat-icon>
                      <span>Hostel Residential &amp; Bed Assignment</span>
                    </mat-panel-title>
                    <mat-panel-description>Optional facility</mat-panel-description>
                  </mat-expansion-panel-header>
                  <div class="enrollment-panel-fields">
                <mat-form-field appearance="outline">
                  <mat-label>Hostel Building / Block</mat-label>
                  <mat-select formControlName="hostelId" (selectionChange)="onHostelBuildingChange($event.value)" panelClass="batch-filter-panel">
                    @for (h of hostelsList; track h) {
                      <mat-option [value]="h.id">
                        {{ h.name }} ({{ h.hostelType }}) - {{ h.availableBeds }} beds vacant
                      </mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Select Available Bed</mat-label>
                  <mat-select formControlName="hostelBedId" (selectionChange)="onBedSelectionChange($event.value)" panelClass="batch-filter-panel">
                    @for (b of availableBedsList; track b) {
                      <mat-option [value]="b.id">
                        Room {{ b.roomNumber }} - Bed {{ b.bedCode }} (₹{{ b.monthlyRent | number }}/mo)
                      </mat-option>
                    }
                  </mat-select>
                  @if (selectedBedRent) {
                    <mat-hint>Monthly Bed Rent: ₹{{ selectedBedRent | number }}</mat-hint>
                  }
                </mat-form-field>
                  </div>
                </mat-expansion-panel>
              }
              <!-- Transport Facility Details (if Transport is checked) -->
              @if (studentForm.value.isTransportStudent) {
                <mat-expansion-panel #transportAdmissionPanel [expanded]="true" class="enrollment-panel full-span transport-panel">
                  <mat-expansion-panel-header>
                    <mat-panel-title>
                      <mat-icon>directions_bus</mat-icon>
                      <span>Transport Route &amp; Stop Assignment</span>
                    </mat-panel-title>
                    <mat-panel-description>Optional facility</mat-panel-description>
                  </mat-expansion-panel-header>
                  <div class="enrollment-panel-fields">
                <mat-form-field appearance="outline">
                  <mat-label>Transport Route</mat-label>
                  <mat-select formControlName="transportRouteId" (selectionChange)="onTransportRouteChange($event.value)" panelClass="batch-filter-panel">
                    <mat-option [value]="''">-- Select Route --</mat-option>
                    @for (r of transportRoutes; track r) {
                      <mat-option [value]="r.id">
                        {{ r.routeCode }} — {{ r.routeName }}{{ r.startPoint ? ' (' + r.startPoint : '' }}{{ r.endPoint ? ' → ' + r.endPoint + ')' : (r.startPoint ? ')' : '') }}
                      </mat-option>
                    }
                  </mat-select>
                  <button
                    mat-icon-button
                    matSuffix
                    type="button"
                    color="primary"
                    (click)="openQuickAddRouteDialog(); $event.stopPropagation()"
                    matTooltip="Quick Add New Transport Route"
                    aria-label="Quick add new transport route">
                    <mat-icon>add</mat-icon>
                  </button>
                  <mat-hint>Select the bus route for this student</mat-hint>
                  <mat-error>Transport Route is required when Transport Facility is enabled.</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Pickup / Drop Stop</mat-label>
                  <mat-select
                    formControlName="transportRouteStopId"
                    (selectionChange)="onTransportStopChange($event.value)"
                    (openedChange)="onTransportStopDropdownToggle($event, stopSearchInput)"
                    panelClass="batch-filter-panel transport-stop-select-panel">
                    <div class="select-search-box" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                      <div class="select-search-field">
                        <mat-icon class="select-search-icon">search</mat-icon>
                        <input
                          #stopSearchInput
                          type="text"
                          class="select-search-input"
                          [formControl]="transportStopSearchControl"
                          placeholder="Search stop name, fare (₹), pickup time..."
                          autocomplete="off"
                          (keydown)="$event.stopPropagation()" />
                        @if (transportStopSearchControl.value) {
                          <button
                            type="button"
                            class="select-search-clear"
                            (click)="transportStopSearchControl.setValue(''); stopSearchInput.focus(); $event.stopPropagation()"
                            aria-label="Clear stop search">
                            <mat-icon>close</mat-icon>
                          </button>
                        }
                      </div>
                      <span class="select-search-count">{{ matchingTransportStopsCount }}/{{ transportStops.length }}</span>
                    </div>
                    <mat-option [value]="''">-- Select Stop --</mat-option>
                    @for (s of transportStops; track s.id) {
                      <mat-option [value]="s.id" [style.display]="isTransportStopMatch(s) ? '' : 'none'">
                        {{ s.stopName }} (₹{{ s.monthlyFare | number }}/mo{{ s.pickupTime ? ' • Pickup: ' + s.pickupTime : '' }}{{ s.dropTime ? ' • Drop: ' + s.dropTime : '' }})
                      </mat-option>
                    }
                    @if (transportStops.length > 0 && matchingTransportStopsCount === 0) {
                      <div class="select-search-empty">No matching stops found</div>
                    }
                  </mat-select>
                  <button
                    mat-icon-button
                    matSuffix
                    type="button"
                    color="primary"
                    [disabled]="!studentForm.value.transportRouteId"
                    (click)="openQuickAddStopDialog(); $event.stopPropagation()"
                    matTooltip="Quick Add New Stop to Selected Route">
                    <mat-icon>add_location_alt</mat-icon>
                  </button>
                  @if (selectedTransportFare) {
                    <mat-hint>Monthly Transport Fare: ₹{{ selectedTransportFare | number }}</mat-hint>
                  } @else {
                    <mat-hint>Select stop or click + icon to quick-add a new stop</mat-hint>
                  }
                  <mat-error>Pickup / Drop Stop is required when Transport Facility is enabled.</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Pickup / Drop Type</mat-label>
                  <mat-select formControlName="transportPickupDropType" (selectionChange)="onTransportPickupDropTypeChange()">
                    <mat-option value="Both">Both Pickup &amp; Drop</mat-option>
                    <mat-option value="PickupOnly">Pickup Only</mat-option>
                    <mat-option value="DropOnly">Drop Only</mat-option>
                  </mat-select>
                  <mat-hint>Select whether student needs pickup, drop, or both</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Monthly Transport Fare (₹)</mat-label>
                  <input matInput type="number" formControlName="monthlyTransportFare" min="0" />
                  <mat-hint>Auto-filled from stop; adjust if custom fare applies</mat-hint>
                </mat-form-field>
                  </div>
                </mat-expansion-panel>
              }
              <!-- Library Membership Details (if Library is checked) -->
              @if (studentForm.value.isLibraryMember) {
                <mat-expansion-panel #libraryAdmissionPanel [expanded]="true" class="enrollment-panel full-span library-panel">
                  <mat-expansion-panel-header>
                    <mat-panel-title>
                      <mat-icon>local_library</mat-icon>
                      <span>Library Facility &amp; Reading Room Details</span>
                    </mat-panel-title>
                    <mat-panel-description>Optional facility</mat-panel-description>
                  </mat-expansion-panel-header>
                  <div class="enrollment-panel-fields">
                <mat-form-field appearance="outline">
                  <mat-label>Membership Type / Shift</mat-label>
                  <mat-select formControlName="libraryMembershipType" (selectionChange)="onLibraryPlanSelectionChange($event.value)" panelClass="batch-filter-panel">
                    @for (plan of libraryPlans; track plan) {
                      <mat-option [value]="plan.planName">
                        {{ plan.planName }} {{ plan.monthlyFee > 0 ? '(₹' + (plan.monthlyFee | number) + '/mo)' : '(Free / ₹0)' }}
                      </mat-option>
                    }
                  </mat-select>
                  <button matSuffix type="button" (click)="openManagePlansModal(); $event.stopPropagation()" matTooltip="Configure Shifts & Pricing" mat-icon-button>
                    <mat-icon color="primary" style="font-size: 20px; width: 20px; height: 20px;">settings</mat-icon>
                  </button>
                  <button matSuffix type="button" (click)="loadLibraryPlans(); $event.stopPropagation()" matTooltip="Refresh Shifts List" mat-icon-button>
                    <mat-icon style="font-size: 18px; width: 18px; height: 18px; color: #64748b;">refresh</mat-icon>
                  </button>
                  <mat-hint>Select lending or coaching self-study shift</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Library Card / Barcode No.</mat-label>
                  <input matInput formControlName="libraryCardNumber" [appUppercaseAutocorrect]="'code'" placeholder="e.g. LIB-2026-1045" />
                  <button matSuffix type="button" (click)="autoGenerateLibraryCard()" matTooltip="Auto-generate Library Card Number" mat-icon-button>
                    <mat-icon color="primary">autorenew</mat-icon>
                  </button>
                  <mat-hint>Library card or barcode identifier</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Max Book Borrow Limit</mat-label>
                  <input matInput type="number" formControlName="maxLibraryBooks" min="1" max="10" />
                  <mat-hint>Max books student can hold at a time (Default: 2)</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Monthly Library Fee (₹)</mat-label>
                  <input matInput type="number" formControlName="monthlyLibraryFee" min="0" />
                  <mat-hint>Keep ₹0 for free lending, or set monthly reading fee</mat-hint>
                </mat-form-field>
                  </div>
                </mat-expansion-panel>
              }
              <!-- Personal Information Section -->
              <mat-expansion-panel #personalAdmissionPanel [expanded]="true" class="enrollment-panel full-span personal-panel">
                <mat-expansion-panel-header>
                  <mat-panel-title>
                    <mat-icon>person</mat-icon>
                    <span>Student Personal &amp; Family Information</span>
                  </mat-panel-title>
                  <mat-panel-description>Identity, contact &amp; family details</mat-panel-description>
                </mat-expansion-panel-header>
                <div class="enrollment-panel-fields">
              <div class="aadhaar-qr-banner full-span">
                <div class="aadhaar-qr-banner-left">
                  <div class="aadhaar-qr-icon">
                    <mat-icon>qr_code_scanner</mat-icon>
                  </div>
                  <div>
                    <strong>Instant Aadhaar QR Auto-Fill (100% Free)</strong>
                    <span>Scan Aadhaar Card QR or upload Aadhaar photo to auto-populate Name, DOB, Gender, Father Name &amp; Complete Address.</span>
                  </div>
                </div>
                <button mat-flat-button color="primary" type="button" (click)="openAadhaarQrScanner()">
                  <mat-icon>qr_code_2</mat-icon>
                  Scan / Upload Aadhaar QR
                </button>
              </div>
              <mat-form-field appearance="outline">
                <mat-label>Student Full Name</mat-label>
                <input matInput formControlName="studentName" [appUppercaseAutocorrect]="'title-name'" placeholder="e.g. Rahul Sharma" />
                @if (studentForm.get('studentName')?.hasError('required')) {
                  <mat-error>Student name is required</mat-error>
                }
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Gender</mat-label>
                <mat-select formControlName="gender">
                  <mat-option value="Male">Male</mat-option>
                  <mat-option value="Female">Female</mat-option>
                  <mat-option value="Other">Other</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Date of Birth</mat-label>
                <input matInput type="date" formControlName="dateOfBirth"
                  [min]="minDob"
                  [max]="maxDob"
                  [errorStateMatcher]="dateErrorMatcher" />
                  @if (getNepAgeAdvisory(); as advisory) {
                    <mat-hint>
                      <span class="age-pill-inline" [ngClass]="'age-pill-' + advisory.type" [matTooltip]="advisory.message">
                        @if (advisory.type === 'success') {
                          <mat-icon>check_circle</mat-icon>
                        }
                        @if (advisory.type === 'warning') {
                          <mat-icon>warning</mat-icon>
                        }
                        @if (advisory.type === 'info') {
                          <mat-icon>info</mat-icon>
                        }
                        <span>{{ advisory.badge }}</span>
                      </span>
                      <span style="margin-left: 6px; font-weight: 500; color: #64748b;">(Format: DD-MM-YYYY)</span>
                    </mat-hint>
                  }
                  @if (!getNepAgeAdvisory()) {
                    <mat-hint>Format: DD-MM-YYYY • Allowed: 01-01-1950 to Today</mat-hint>
                  }
                  @if (studentForm.get('dateOfBirth')?.hasError('futureDate')) {
                    <mat-error>Date of birth cannot be in the future (Max: Today)</mat-error>
                  }
                  @if (studentForm.get('dateOfBirth')?.hasError('tooOld')) {
                    <mat-error>Please enter a valid date of birth (1950 to Today)</mat-error>
                  }
                  @if (studentForm.hasError('dojBeforeDob') || studentForm.get('dateOfBirth')?.hasError('dojBeforeDob')) {
                    <mat-error>Date of birth must be before Admission date</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Blood Group</mat-label>
                  <mat-select formControlName="bloodGroup">
                    <mat-option value="">Not Specified</mat-option>
                    <mat-option value="A+">A+</mat-option>
                    <mat-option value="A-">A-</mat-option>
                    <mat-option value="B+">B+</mat-option>
                    <mat-option value="B-">B-</mat-option>
                    <mat-option value="O+">O+</mat-option>
                    <mat-option value="O-">O-</mat-option>
                    <mat-option value="AB+">AB+</mat-option>
                    <mat-option value="AB-">AB-</mat-option>
                  </mat-select>
                  <mat-hint>Optional medical record</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Father / Guardian Name</mat-label>
                  <input matInput formControlName="parentName" [appUppercaseAutocorrect]="'title-name'" placeholder="e.g. Suresh Sharma" />
                  @if (studentForm.get('parentName')?.hasError('required')) {
                    <mat-error>Father/Guardian name is required</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Mother Name (Optional)</mat-label>
                  <input matInput formControlName="motherName" [appUppercaseAutocorrect]="'title-name'" placeholder="e.g. Sunita Sharma" />
                </mat-form-field>
                <div class="phone-address-row full-span">
                  <div class="phone-field-wrap">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-width-field" [class.sibling-field-active]="!!siblingInfo">
                      <mat-label>Parent WhatsApp Number</mat-label>
                      <span matPrefix class="phone-prefix">+91&nbsp;</span>
                      <input
                        matInput
                        type="tel"
                        formControlName="parentWhatsAppPhone"
                        [appUppercaseAutocorrect]="'phone'"
                        placeholder="98765 43210"
                        maxlength="11"
                        (input)="onPhoneInput($event)"
                        />
                        @if (!phoneCheckLoading && !siblingInfo) {
                          <mat-icon matSuffix color="primary">chat</mat-icon>
                        }
                        @if (!phoneCheckLoading && siblingInfo) {
                          <mat-icon matSuffix class="sibling-suffix-icon" [class.warning]="!isParentNameMatching" [matTooltip]="isParentNameMatching ? 'Family / Sibling Linked' : 'Different Parent Name'">{{ isParentNameMatching ? 'family_restroom' : 'warning_amber' }}</mat-icon>
                        }
                        @if (phoneCheckLoading) {
                          <mat-spinner matSuffix diameter="18" style="margin-right:6px"></mat-spinner>
                        }
                        <mat-hint>Optional WhatsApp contact number</mat-hint>
                        @if (studentForm.get('parentWhatsAppPhone')?.hasError('duplicate')) {
                          <mat-error>
                            {{ phoneDuplicateError }}
                          </mat-error>
                        }
                        @if (studentForm.get('parentWhatsAppPhone')?.hasError('invalidPhone') && !studentForm.get('parentWhatsAppPhone')?.hasError('duplicate')) {
                          <mat-error>
                            Please enter a valid 10-digit mobile number (e.g. 98765 43210)
                          </mat-error>
                        }
                      </mat-form-field>
                      <!-- Smart Sibling / Parent Validation Info Card -->
                      @if (siblingInfo) {
                        <div class="sibling-detected-box" [class.warning]="!isParentNameMatching">
                          <div class="sibling-header">
                            <div class="sibling-badge-icon" [class.warning]="!isParentNameMatching">
                              <mat-icon>{{ isParentNameMatching ? 'family_restroom' : 'warning_amber' }}</mat-icon>
                            </div>
                            <div class="sibling-details">
                              <div class="sibling-title-row">
                                <span class="sibling-title" [class.warning-title]="!isParentNameMatching">
                                  {{ isParentNameMatching ? 'Sibling / Family Member Detected' : 'Notice: Different Parent Name Detected' }}
                                </span>
                                <span class="sibling-status-pill" [class.warning-pill]="!isParentNameMatching">
                                  {{ isParentNameMatching ? 'Sibling Verified ✓' : 'Verify Parent / Number ⚠️' }}
                                </span>
                              </div>
                              <p class="sibling-desc">
                                Mobile number is registered to student <strong>{{ siblingInfo.studentName }}</strong>
                                @if (siblingInfo.parentName) {
                                  <span> with Parent: <strong>{{ siblingInfo.parentName }}</strong></span>
                                  }.
                                  @if (!isParentNameMatching && currentEnteredParentName) {
                                    <span>
                                      (You entered Parent: <strong>"{{ currentEnteredParentName }}"</strong>)
                                    </span>
                                  }
                                </p>
                                <!-- Quick Action if Parent Name differs -->
                                @if (!isParentNameMatching && siblingInfo.parentName) {
                                  <div class="sibling-action-row">
                                    <button type="button" class="btn-copy-parent" (click)="useLinkedParentName()" matButton="filled">
                                      <mat-icon>how_to_reg</mat-icon> Set Parent as "{{ siblingInfo.parentName }}"
                                    </button>
                                    <span class="differ-note">If {{ currentEnteredParentName }} is a guardian/relative or shared phone, you can still save.</span>
                                  </div>
                                }
                                <!-- Quick Action if Address differs or can be copied -->
                                @if (siblingInfo.address && studentForm.get('address')?.value !== siblingInfo.address) {
                                  <div class="sibling-action-row">
                                    <button type="button" class="btn-copy-parent" (click)="useLinkedAddress()" matButton="filled">
                                      <mat-icon>home</mat-icon> Set Address from Sibling
                                    </button>
                                  </div>
                                }
                                <div class="sibling-tags">
                                  @if (siblingInfo.branchName) {
                                    <span class="sibling-tag branch">
                                      <mat-icon>domain</mat-icon>
                                      <span>Branch: {{ siblingInfo.branchName }}</span>
                                    </span>
                                  }
                                  @if (siblingInfo.className) {
                                    <span class="sibling-tag class">
                                      <mat-icon>class</mat-icon>
                                      <span>Class: {{ siblingInfo.className }}{{ siblingInfo.sectionName ? ' - ' + siblingInfo.sectionName : '' }}</span>
                                    </span>
                                  }
                                  @if (authService.hasCoachingModule() && siblingInfo.batchName) {
                                    <span class="sibling-tag batch">
                                      <mat-icon>school</mat-icon>
                                      <span>Batch: {{ siblingInfo.batchName }}</span>
                                    </span>
                                  }
                                  @if (siblingInfo.address) {
                                    <span class="sibling-tag address" [matTooltip]="siblingInfo.address">
                                      <mat-icon>home</mat-icon>
                                      <span>Address: {{ siblingInfo.address }}</span>
                                    </span>
                                  }
                                  @if (siblingInfo.allSiblings && siblingInfo.allSiblings.length > 1) {
                                    <span class="sibling-tag class">
                                      <mat-icon>groups</mat-icon>
                                      <span>All Family Siblings ({{ siblingInfo.allSiblings.length }}): {{ siblingInfo.allSiblingNames }}</span>
                                    </span>
                                  }
                                </div>
                                <!-- Sibling Link & Family Concession (saved with admission) -->
                                @if (siblingInfo.studentId) {
                                  <div class="sibling-link-panel">
                                    <mat-checkbox formControlName="linkSibling" color="primary">
                                      <span class="link-chk-label">
                                        {{ siblingInfo.isAlreadyLinked ? 'Linked as sibling with' : 'Link as sibling with' }}
                                        <strong>{{ siblingInfo.studentName }}</strong> &amp; apply family concession
                                      </span>
                                    </mat-checkbox>
                                    @if (studentForm.value.linkSibling) {
                                      <div class="sibling-link-grid">
                                        <mat-form-field appearance="outline">
                                          <mat-label>{{ siblingInfo.studentName }} is</mat-label>
                                          <mat-select formControlName="siblingRelationship">
                                            @for (r of siblingRelationshipOptions; track r) {
                                              <mat-option [value]="r">{{ r }}</mat-option>
                                            }
                                          </mat-select>
                                        </mat-form-field>
                                        <mat-form-field appearance="outline">
                                          <mat-label>Sibling Concession (%)</mat-label>
                                          <input matInput type="number" formControlName="siblingDiscountPercent" min="0" max="100" />
                                          <span matSuffix class="pct-suffix">%</span>
                                          @if (siblingInfo.existingFamilyDiscountPercent && !siblingInfo.isAlreadyLinked) {
                                            <mat-hint>
                                              Family's existing concession: {{ siblingInfo.existingFamilyDiscountPercent }}%
                                            </mat-hint>
                                          }
                                          @if (studentForm.get('siblingDiscountPercent')?.invalid) {
                                            <mat-error>Enter 0 – 100</mat-error>
                                          }
                                        </mat-form-field>
                                        <mat-form-field appearance="outline" class="sibling-notes-field">
                                          <mat-label>Approval Notes (Optional)</mat-label>
                                          <input matInput formControlName="siblingDiscountNotes" [appUppercaseAutocorrect]="'english-text'" />
                                        </mat-form-field>
                                      </div>
                                    }
                                    @if (studentForm.value.linkSibling && (studentForm.value.siblingDiscountPercent || 0) > 0) {
                                      <div class="sibling-discount-preview">
                                        <mat-icon>local_offer</mat-icon>
                                        <span>
                                          <strong>{{ studentForm.value.siblingDiscountPercent }}%</strong> will be auto-deducted from this student's recurring
                                          {{ studentForm.value.isSchoolStudent && studentForm.value.isCoachingStudent ? 'School + Coaching' : (studentForm.value.isCoachingStudent ? 'Coaching batch' : 'School') }}
                                          academic fees in every generated invoice@if (siblingCoachingDiscountPreview; as p) {
                                          (Coaching batch: ₹{{ p.base | number }}/mo → <strong>−₹{{ p.discount | number:'1.0-2' }}</strong>)
                                          }.
                                        </span>
                                      </div>
                                    }
                                  </div>
                                }
                              </div>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                    <app-smart-address [group]="studentForm" class="full-span"></app-smart-address>
                </div>
                    <!-- Government Compliance & Student Identifiers (UDISE+ / NEP 2020) -->
                    </mat-expansion-panel>
                    <mat-expansion-panel #complianceAdmissionPanel [expanded]="true" class="enrollment-panel full-span compliance-panel">
                      <mat-expansion-panel-header>
                        <mat-panel-title>
                          <mat-icon>verified_user</mat-icon>
                          <span>Government Compliance &amp; Student Identifiers</span>
                        </mat-panel-title>
                        <mat-panel-description>UDISE+ / NEP identifiers</mat-panel-description>
                      </mat-expansion-panel-header>
                      <div class="enrollment-panel-fields">
                    <mat-form-field appearance="outline">
                      <mat-label>Social Category / Quota</mat-label>
                      <mat-select formControlName="category">
                        <mat-option value="General">General</mat-option>
                        <mat-option value="OBC">OBC (Other Backward Class)</mat-option>
                        <mat-option value="SC">SC (Scheduled Caste)</mat-option>
                        <mat-option value="ST">ST (Scheduled Tribe)</mat-option>
                        <mat-option value="EWS">EWS / RTE (25% Quota)</mat-option>
                      </mat-select>
                      <mat-hint>RTE / Govt scholarship &amp; fee category</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>UDISE+ PEN Number</mat-label>
                      <input matInput formControlName="penNumber" [appUppercaseAutocorrect]="'code'" placeholder="e.g. 11-digit Central PEN" maxlength="20" />
                      <mat-icon matSuffix color="primary">badge</mat-icon>
                      <mat-hint>Central Govt UDISE+ Student ID</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>APAAR ID</mat-label>
                      <input matInput formControlName="apaarId" [appUppercaseAutocorrect]="'code'" placeholder="e.g. 12-digit APAAR ID" maxlength="20" />
                      <mat-icon matSuffix color="primary">fingerprint</mat-icon>
                      <mat-hint>Ministry of Education APAAR ID</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Student Aadhaar Number</mat-label>
                      <input matInput formControlName="aadhaarNumber" [appUppercaseAutocorrect]="'aadhaar'" placeholder="XXXX-XXXX-XXXX" maxlength="16" />
                      <button mat-icon-button matSuffix type="button" color="primary" (click)="openAadhaarQrScanner()" matTooltip="Scan Aadhaar QR to auto-fill Name, DOB & Address">
                        <mat-icon>qr_code_scanner</mat-icon>
                      </button>
                      <mat-hint>Click QR icon to scan Aadhaar &amp; auto-fill address</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Religion</mat-label>
                      <mat-select formControlName="religion">
                        <mat-option value="">Not Specified</mat-option>
                        <mat-option value="Hindu">Hindu</mat-option>
                        <mat-option value="Muslim">Muslim</mat-option>
                        <mat-option value="Christian">Christian</mat-option>
                        <mat-option value="Sikh">Sikh</mat-option>
                        <mat-option value="Jain">Jain</mat-option>
                        <mat-option value="Buddhist">Buddhist</mat-option>
                        <mat-option value="Other">Other</mat-option>
                      </mat-select>
                    </mat-form-field>
                    <!-- Previous School & Emergency Contacts -->
                      </div>
                    </mat-expansion-panel>
                    <mat-expansion-panel #historyAdmissionPanel [expanded]="true" class="enrollment-panel full-span history-panel">
                      <mat-expansion-panel-header>
                        <mat-panel-title>
                          <mat-icon>history_edu</mat-icon>
                          <span>Previous Academic History &amp; Emergency Contact</span>
                        </mat-panel-title>
                        <mat-panel-description>Transfer &amp; emergency details</mat-panel-description>
                      </mat-expansion-panel-header>
                      <div class="enrollment-panel-fields">
                    <mat-form-field appearance="outline">
                      <mat-label>Previous School Name</mat-label>
                      <input matInput formControlName="previousSchoolName" [appUppercaseAutocorrect]="'english-text'" placeholder="e.g. St. Xavier High School" />
                      <mat-icon matSuffix style="color:#64748b">school</mat-icon>
                      <mat-hint>If transfer or migrated student</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Previous Board / Affiliation</mat-label>
                      <mat-select formControlName="previousBoard">
                        <mat-option value="">None / Fresh Admission</mat-option>
                        <mat-option value="CBSE">CBSE</mat-option>
                        <mat-option value="ICSE">ICSE / ISC</mat-option>
                        <mat-option value="State Board">State Board</mat-option>
                        <mat-option value="IB / Cambridge">IB / Cambridge</mat-option>
                        <mat-option value="Other">Other</mat-option>
                      </mat-select>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Emergency Contact Person</mat-label>
                      <input matInput formControlName="emergencyContactName" [appUppercaseAutocorrect]="'title-name'" placeholder="e.g. Uncle, Grandparent, Doctor" />
                      <mat-icon matSuffix style="color:#64748b">contact_emergency</mat-icon>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Emergency Contact Phone</mat-label>
                      <input matInput type="tel" formControlName="emergencyContactPhone" placeholder="10-digit mobile number" maxlength="15" />
                      <mat-icon matSuffix style="color:#64748b">phone</mat-icon>
                    </mat-form-field>
                      </div>
                    </mat-expansion-panel>

                    <!-- Dynamic Multi-Tenant Custom Fields Panel -->
                    <mat-expansion-panel #customFieldsPanel [expanded]="customFieldDefinitions.length > 0" class="enrollment-panel full-span custom-fields-panel">
                      <mat-expansion-panel-header>
                        <mat-panel-title>
                          <mat-icon style="color:#0f766e;">tune</mat-icon>
                          <span>Additional / Custom Institute Fields</span>
                          @if (customFieldDefinitions.length > 0) {
                            <span style="margin-left:8px;font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;background:#ccfbf1;color:#0f766e;">{{ customFieldDefinitions.length }}</span>
                          }
                        </mat-panel-title>
                        <mat-panel-description>Dynamic institute-specific columns (e.g. Permanent Address, Height)</mat-panel-description>
                      </mat-expansion-panel-header>
                      <div style="display:flex;justify-content:flex-end;margin-bottom:10px;">
                        <button type="button" mat-stroked-button color="primary" (click)="openManageCustomFields()" style="height:32px;font-size:12px;">
                          <mat-icon style="font-size:16px;width:16px;height:16px;margin-right:4px;">add_circle_outline</mat-icon>
                          <span>Add / Manage Custom Fields</span>
                        </button>
                      </div>
                      @if (customFieldDefinitions.length === 0) {
                        <div style="padding:10px 12px;border-radius:8px;background:#f8fafc;border:1px dashed #cbd5e1;font-size:12.5px;color:#64748b;">
                          No custom fields configured for this institute yet. Click <strong>Add / Manage Custom Fields</strong> above to add fields like <em>Permanent Address</em>, <em>Height</em>, <em>House</em>, etc.
                        </div>
                      } @else {
                        <div class="enrollment-panel-fields" [formGroup]="customFieldsForm">
                          @for (cf of customFieldDefinitions; track cf.id) {
                            @if (cf.dataType === 'Textarea') {
                              <mat-form-field appearance="outline" class="full-span">
                                <mat-label>{{ cf.fieldLabel }}@if (cf.isRequired) { * }</mat-label>
                                <textarea matInput rows="2" [formControlName]="cf.fieldKey" [appUppercaseAutocorrect]="'english-text'" [placeholder]="cf.placeholder || ('Enter ' + cf.fieldLabel)"></textarea>
                                @if (customFieldsForm.get(cf.fieldKey)?.hasError('required')) {
                                  <mat-error>{{ cf.fieldLabel }} is required</mat-error>
                                }
                              </mat-form-field>
                            } @else if (cf.dataType === 'Dropdown') {
                              <mat-form-field appearance="outline">
                                <mat-label>{{ cf.fieldLabel }}@if (cf.isRequired) { * }</mat-label>
                                <mat-select [formControlName]="cf.fieldKey">
                                  <mat-option value="">-- Select {{ cf.fieldLabel }} --</mat-option>
                                  @for (opt of cf.dropdownOptions; track opt) {
                                    <mat-option [value]="opt">{{ opt }}</mat-option>
                                  }
                                </mat-select>
                                @if (customFieldsForm.get(cf.fieldKey)?.hasError('required')) {
                                  <mat-error>{{ cf.fieldLabel }} is required</mat-error>
                                }
                              </mat-form-field>
                            } @else if (cf.dataType === 'Checkbox') {
                              <div style="display:flex;align-items:center;padding:8px 4px;">
                                <mat-checkbox [formControlName]="cf.fieldKey" color="primary">
                                  {{ cf.fieldLabel }}@if (cf.isRequired) { * }
                                </mat-checkbox>
                              </div>
                            } @else if (cf.dataType === 'Number') {
                              <mat-form-field appearance="outline">
                                <mat-label>{{ cf.fieldLabel }}@if (cf.isRequired) { * }</mat-label>
                                <input matInput type="number" [formControlName]="cf.fieldKey" [placeholder]="cf.placeholder || ('Enter ' + cf.fieldLabel)" />
                                @if (customFieldsForm.get(cf.fieldKey)?.hasError('required')) {
                                  <mat-error>{{ cf.fieldLabel }} is required</mat-error>
                                }
                              </mat-form-field>
                            } @else if (cf.dataType === 'Date') {
                              <mat-form-field appearance="outline">
                                <mat-label>{{ cf.fieldLabel }}@if (cf.isRequired) { * }</mat-label>
                                <input matInput type="date" [formControlName]="cf.fieldKey" />
                                @if (customFieldsForm.get(cf.fieldKey)?.hasError('required')) {
                                  <mat-error>{{ cf.fieldLabel }} is required</mat-error>
                                }
                              </mat-form-field>
                            } @else {
                              <mat-form-field appearance="outline">
                                <mat-label>{{ cf.fieldLabel }}@if (cf.isRequired) { * }</mat-label>
                                <input matInput type="text" [formControlName]="cf.fieldKey" [appUppercaseAutocorrect]="'english-text'" [placeholder]="cf.placeholder || ('Enter ' + cf.fieldLabel)" />
                                @if (customFieldsForm.get(cf.fieldKey)?.hasError('required')) {
                                  <mat-error>{{ cf.fieldLabel }} is required</mat-error>
                                }
                              </mat-form-field>
                            }
                          }
                        </div>
                      }
                    </mat-expansion-panel>
                    </mat-accordion>
                    <!-- Live Form Validation Summary Banner -->
                    @if (getFormValidationErrorsList().length > 0 && (studentForm.dirty || studentForm.touched)) {
                      <div class="form-validation-notice full-span">
                        <div class="notice-header">
                          <mat-icon>warning</mat-icon>
                          <span>Please address the following required details to save:</span>
                        </div>
                        <ul class="notice-list">
                          @for (err of getFormValidationErrorsList(); track err) {
                            <li>{{ err }}</li>
                          }
                        </ul>
                      </div>
                    }
                    @if (!isEditMode) {
                      <div class="instant-invoice-card full-span">
                        <div class="instant-invoice-header">
                          <mat-checkbox formControlName="autoGenerateInvoiceOnAdmission" color="primary" class="instant-invoice-toggle">
                            <span class="instant-invoice-title">
                              Auto-Generate Fee Invoice Immediately on Admission
                            </span>
                          </mat-checkbox>
                          <span class="instant-invoice-badge" [class.active]="studentForm.get('autoGenerateInvoiceOnAdmission')?.value">
                            {{ studentForm.get('autoGenerateInvoiceOnAdmission')?.value ? 'Instant Counter Billing ON' : 'Manual Later' }}
                          </span>
                        </div>

                        @if (studentForm.get('autoGenerateInvoiceOnAdmission')?.value) {
                          <div class="instant-invoice-controls">
                            <mat-form-field appearance="outline" class="instant-field">
                              <mat-label>Billing Coverage</mat-label>
                              <mat-select formControlName="admissionInvoiceCoverage">
                                <mat-option value="JoiningMonth">
                                  Joining Month Only ({{ admissionJoiningMonthLabel }})
                                </mat-option>
                                @if (isBackdatedAdmissionDoj) {
                                  <mat-option value="CatchUpFromDoj">
                                    Backdated Catch-Up ({{ admissionJoiningMonthLabel }} → {{ currentIstMonthLabel }})
                                  </mat-option>
                                }
                              </mat-select>
                            </mat-form-field>

                            @if (studentForm.get('admissionInvoiceCoverage')?.value !== 'CatchUpFromDoj' || !isBackdatedAdmissionDoj) {
                              <mat-form-field appearance="outline" class="instant-field">
                                <mat-label>Billing Cycle</mat-label>
                                <mat-select formControlName="admissionBillingCycle">
                                  <mat-option [value]="1">Monthly (1 Month)</mat-option>
                                  <mat-option [value]="3">Quarterly (3 Months)</mat-option>
                                  <mat-option [value]="6">Half-Yearly (6 Months)</mat-option>
                                  <mat-option [value]="12">Yearly (12 Months)</mat-option>
                                </mat-select>
                              </mat-form-field>
                            }

                            <div class="instant-cutoff-wrap">
                              <mat-checkbox formControlName="admissionApplyStrictCutoff" color="primary">
                                Enforce Monthly Admission Cutoff Rollover Policy
                              </mat-checkbox>
                              <span class="instant-hint">
                                {{ studentForm.get('admissionApplyStrictCutoff')?.value
                                  ? 'Joining after tenant cutoff day rolls billing to next month.'
                                  : 'Counter Ready: Bills joining month immediately regardless of day of month.' }}
                                @if (studentForm.get('isIssueAdmissionKit')?.value && studentForm.get('kitPaymentStatus')?.value === 'AddedToFeeBill' && admissionKitRows.length > 0) {
                                  • Bundled Admission Kit (₹{{ totalKitPayable | number:'1.0-0' }}) will be auto-included.
                                }
                              </span>
                            </div>
                          </div>
                        }
                      </div>
                    }

                    <!-- Dynamic Admission Offer & Early Bird Discount (Full Freedom across all 3 Approaches) -->
                    @if (!isEditMode) {
                      <div class="admission-offer-section full-span">
                        <div class="ao-header">
                          <div class="ao-title-wrap">
                            <mat-icon class="ao-icon">celebration</mat-icon>
                            <div>
                              <strong>Admission Offer / Early Bird Discount (Optional)</strong>
                              <span class="ao-sub">
                                Choose any active Master Scheme or configure any of the 3 approaches directly — Master Fee Matrix stays untouched
                              </span>
                            </div>
                          </div>
                          @if (admissionOfferEligibleCampaigns.length > 0) {
                            <span class="ao-match-badge">
                              {{ admissionOfferEligibleCampaigns.length }} Active Scheme(s) Eligible
                            </span>
                          }
                        </div>

                        <!-- Mode Selector Pills -->
                        <div class="ao-mode-pills">
                          <button type="button" class="ao-pill"
                            [class.active]="studentForm.get('offerSelectionMode')?.value === 'None'"
                            (click)="setOfferSelectionMode('None')">
                            <mat-icon>block</mat-icon>
                            <span>No Offer (Normal ₹Master Fee)</span>
                          </button>

                          @if (admissionOfferEligibleCampaigns.length > 0) {
                            <button type="button" class="ao-pill campaign"
                              [class.active]="studentForm.get('offerSelectionMode')?.value === 'Campaign'"
                              (click)="setOfferSelectionMode('Campaign')">
                              <mat-icon>campaign</mat-icon>
                              <span>Apply Master Scheme ({{ admissionOfferEligibleCampaigns.length }})</span>
                            </button>
                          }

                          <button type="button" class="ao-pill custom"
                            [class.active]="studentForm.get('offerSelectionMode')?.value === 'CustomDesk'"
                            (click)="setOfferSelectionMode('CustomDesk')">
                            <mat-icon>tune</mat-icon>
                            <span>Custom Offer (Pick 1 of 3 Approaches)</span>
                          </button>
                        </div>

                        <!-- Active Master Campaigns List -->
                        @if (studentForm.get('offerSelectionMode')?.value === 'Campaign') {
                          <div class="ao-campaign-grid">
                            @for (camp of admissionOfferEligibleCampaigns; track camp.campaignId) {
                              <button type="button" class="ao-camp-card"
                                [class.selected]="studentForm.get('offerCampaignId')?.value === camp.campaignId"
                                (click)="selectAdmissionCampaign(camp)">
                                <div class="ao-camp-top">
                                  <strong>{{ camp.title }}</strong>
                                  <span class="ao-camp-tag">{{ getOfferApproachTitle(camp.approachType) }}</span>
                                </div>
                                <div class="ao-camp-rules">
                                  @for (r of camp.matchedRules; track r.slabId || r.slabName) {
                                    <span>
                                      &bull; {{ r.slabName }}:
                                      <strong>{{ r.discountMode === 'Percentage' ? r.discountValue + '% Off' : '₹' + r.discountValue + ' Off' }}</strong>
                                      on {{ r.feeHeadName }}
                                      @if (r.durationScope === 'FirstNMonths') {
                                        (First {{ r.freeMonthsCount }} Mo)
                                      }
                                    </span>
                                  }
                                </div>
                                <div class="ao-camp-foot">
                                  <span class="ao-savings">Est. 1st Bill Save: ₹{{ camp.totalEstimatedFirstBillSavings | number:'1.0-0' }}</span>
                                  @if (camp.remainingSeats !== null && camp.remainingSeats !== undefined) {
                                    <span class="ao-seats">{{ camp.remainingSeats }} Seat(s) Left</span>
                                  }
                                </div>
                              </button>
                            }
                          </div>
                        }

                        <!-- Custom On-Spot Offer (Full Freedom across 3 Approaches) -->
                        @if (studentForm.get('offerSelectionMode')?.value === 'CustomDesk') {
                          <div class="ao-custom-box">
                            <div class="ao-approach-tabs">
                              <button type="button" class="ao-app-tab"
                                [class.active]="studentForm.get('offerCustomApproach')?.value === 'DateRangeWaiver'"
                                (click)="setCustomOfferApproach('DateRangeWaiver')">
                                <mat-icon>event_available</mat-icon>
                                <div>
                                  <strong>1. Date-Range Waiver / Free Head</strong>
                                  <span>Admission Fee / Selected Head Free in date range</span>
                                </div>
                              </button>

                              <button type="button" class="ao-app-tab"
                                [class.active]="studentForm.get('offerCustomApproach')?.value === 'PhaseWiseSlabs'"
                                (click)="setCustomOfferApproach('PhaseWiseSlabs')">
                                <mat-icon>stacked_line_chart</mat-icon>
                                <div>
                                  <strong>2. Phase-Wise Slabs</strong>
                                  <span>Jan 100% ➔ Feb 50% ➔ Mar 25% (DOJ auto-matches)</span>
                                </div>
                              </button>

                              <button type="button" class="ao-app-tab"
                                [class.active]="studentForm.get('offerCustomApproach')?.value === 'FirstNMonthsFree'"
                                (click)="setCustomOfferApproach('FirstNMonthsFree')">
                                <mat-icon>free_cancellation</mat-icon>
                                <div>
                                  <strong>3. First N Months Free</strong>
                                  <span>First 1–3 Months Free, then normal ₹Master</span>
                                </div>
                              </button>
                            </div>

                            @if (studentForm.get('offerCustomApproach')?.value !== 'PhaseWiseSlabs') {
                              <div class="ao-custom-grid">
                                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                  <mat-label>Offer / Concession Title</mat-label>
                                  <input matInput formControlName="offerCustomTitle" placeholder="e.g. Early Bird Offer" />
                                </mat-form-field>

                                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                  <mat-label>Target Fee Head</mat-label>
                                  <mat-select formControlName="offerCustomFeeHeadId">
                                    <mat-option [value]="null">All Academic Heads</mat-option>
                                    @for (fh of admissionOfferAvailableHeads; track fh.feeHeadId) {
                                      <mat-option [value]="fh.feeHeadId">
                                        {{ fh.name }} ({{ fh.frequency }}@if (fh.matrixAmount > 0) { &bull; ₹{{ fh.matrixAmount | number:'1.0-0' }} })
                                      </mat-option>
                                    }
                                  </mat-select>
                                </mat-form-field>

                                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                  <mat-label>Discount Type</mat-label>
                                  <mat-select formControlName="offerCustomDiscountMode">
                                    <mat-option value="Percentage">Percentage (% Off)</mat-option>
                                    <mat-option value="FixedAmount">Fixed Amount (₹ Off)</mat-option>
                                  </mat-select>
                                </mat-form-field>

                                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                  <mat-label>{{ studentForm.get('offerCustomDiscountMode')?.value === 'FixedAmount' ? 'Discount Amount (₹)' : 'Discount (%)' }}</mat-label>
                                  <input matInput type="number" min="1" [max]="studentForm.get('offerCustomDiscountMode')?.value === 'FixedAmount' ? 999999 : 100" formControlName="offerCustomDiscountValue" />
                                </mat-form-field>

                                @if (studentForm.get('offerCustomApproach')?.value === 'FirstNMonthsFree') {
                                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                    <mat-label>Free / Discounted Months (N)</mat-label>
                                    <input matInput type="number" min="1" max="24" formControlName="offerCustomFreeMonthsCount" />
                                  </mat-form-field>
                                } @else {
                                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                    <mat-label>Offer Valid From (DOJ Window)</mat-label>
                                    <input matInput type="date" formControlName="offerCustomFromDate" />
                                  </mat-form-field>
                                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                    <mat-label>Offer Valid To (DOJ Window)</mat-label>
                                    <input matInput type="date" formControlName="offerCustomToDate" />
                                  </mat-form-field>
                                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                    <mat-label>Billing Duration</mat-label>
                                    <mat-select formControlName="offerCustomDurationScope">
                                      <mat-option value="AdmissionMonthOnly">Admission Month Only (One-Time)</mat-option>
                                      <mat-option value="TillSessionEnd">Till Session End (31 Mar)</mat-option>
                                      <mat-option value="Ongoing">Ongoing</mat-option>
                                    </mat-select>
                                  </mat-form-field>
                                }
                              </div>
                            } @else {
                              <div class="ao-custom-grid" style="margin-bottom: 10px;">
                                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                  <mat-label>Phase Campaign Title</mat-label>
                                  <input matInput formControlName="offerCustomTitle" placeholder="e.g. Admission Countdown Phases" />
                                </mat-form-field>
                                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                                  <mat-label>Target Fee Head</mat-label>
                                  <mat-select formControlName="offerCustomFeeHeadId">
                                    <mat-option [value]="null">All Academic Heads</mat-option>
                                    @for (fh of admissionOfferAvailableHeads; track fh.feeHeadId) {
                                      <mat-option [value]="fh.feeHeadId">
                                        {{ fh.name }} ({{ fh.frequency }}@if (fh.matrixAmount > 0) { &bull; ₹{{ fh.matrixAmount | number:'1.0-0' }} })
                                      </mat-option>
                                    }
                                  </mat-select>
                                </mat-form-field>
                                <div style="display: flex; align-items: center;">
                                  <button type="button" class="ao-pill" (click)="addCustomOfferSlabRow()">
                                    <mat-icon>add</mat-icon> Add Phase Slab
                                  </button>
                                </div>
                              </div>

                              <div class="ao-slabs-table">
                                @for (sl of customOfferSlabs; track $index; let idx = $index) {
                                  <div class="ao-slab-row" [class.matched-doj]="isCustomSlabMatchedByDoj(sl)">
                                    <div class="ao-slab-badge">
                                      <span>{{ isCustomSlabMatchedByDoj(sl) ? '✓ Matches DOJ' : 'Slab #' + (idx + 1) }}</span>
                                    </div>
                                    <input class="ao-inline-inp" [value]="sl.slabName" (input)="updateCustomSlab(idx, 'slabName', $any($event.target).value)" placeholder="Phase Name" />
                                    <input type="date" class="ao-inline-inp" [value]="sl.fromDate" (change)="updateCustomSlab(idx, 'fromDate', $any($event.target).value)" />
                                    <input type="date" class="ao-inline-inp" [value]="sl.toDate" (change)="updateCustomSlab(idx, 'toDate', $any($event.target).value)" />
                                    <select class="ao-inline-inp" [value]="sl.discountMode" (change)="updateCustomSlab(idx, 'discountMode', $any($event.target).value)">
                                      <option value="Percentage">% Off</option>
                                      <option value="FixedAmount">₹ Off</option>
                                    </select>
                                    <input type="number" min="1" class="ao-inline-inp small" [value]="sl.discountValue" (input)="updateCustomSlab(idx, 'discountValue', +$any($event.target).value)" />
                                    @if (customOfferSlabs.length > 1) {
                                      <button type="button" mat-icon-button color="warn" (click)="removeCustomOfferSlabRow(idx)">
                                        <mat-icon>delete_outline</mat-icon>
                                      </button>
                                    }
                                  </div>
                                }
                              </div>
                            }
                          </div>
                        }

                        <!-- Live Fee Impact Preview -->
                        @if (admissionOfferLivePreview; as prev) {
                          <div class="ao-preview-strip">
                            <mat-icon>verified</mat-icon>
                            <div class="ao-prev-text">
                              <strong>{{ prev.headline }}</strong>
                              <span>{{ prev.detail }}</span>
                            </div>
                            <span class="ao-prev-save">-₹{{ prev.estimatedSave | number:'1.0-0' }} Est. 1st Bill Off</span>
                          </div>
                        }
                      </div>
                    }
                    <div #studentFormActionsFooter class="form-actions full-span">
                      <button type="button" (click)="toggleForm()" [disabled]="saving" matButton="filled" class="app-button-cancel">Cancel</button>
                      <button color="primary" type="submit" [disabled]="saving || phoneCheckLoading" matButton="filled" [class.app-button-update]="isEditMode" [class.app-button-save]="!(isEditMode)">
                        <span>{{ isEditMode ? 'Update Student Record' : 'Confirm Admission' }}</span>
                      </button>
                    </div>
                  </form>
                </mat-card-content>
              </mat-card>
            }
    
            <!-- Students Directory View -->
            @if (!showForm) {
              <div class="directory-container">
                <!-- Stream Switcher Tabs -->
                <div class="stream-switcher-bar">
                  <button type="button" class="stream-tab all-tab" [class.active]="selectedStreamFilter === 'all' && selectedStatusFilter !== 'suspended'" (click)="setStreamFilter('all')">
                    <mat-icon>groups</mat-icon>
                    <span>All Enrolled</span>
                    <span class="tab-count">{{ allEnrolledCount }}</span>
                  </button>
                  @if (authService.hasSchoolModule()) {
                    <button type="button" class="stream-tab school-tab" [class.active]="selectedStreamFilter === 'school' && selectedStatusFilter !== 'suspended'" (click)="setStreamFilter('school')">
                      <mat-icon>menu_book</mat-icon>
                      <span>School Students</span>
                      <span class="tab-count">{{ schoolStudentsCount }}</span>
                    </button>
                  }
                  @if (authService.hasCoachingModule()) {
                    <button type="button" class="stream-tab coaching-tab" [class.active]="selectedStreamFilter === 'coaching' && selectedStatusFilter !== 'suspended'" (click)="setStreamFilter('coaching')">
                      <mat-icon>school</mat-icon>
                      <span>Coaching Batches</span>
                      <span class="tab-count">{{ coachingBatchesCount }}</span>
                    </button>
                  }
                  <button type="button"
                    class="stream-tab siblings-tab"
                    [class.active]="selectedStreamFilter === 'siblings' && selectedStatusFilter !== 'suspended'"
                    (click)="setStreamFilter('siblings')"
                    [matTooltip]="siblingCount + ' sibling student(s) across ' + siblingFamilyCount + ' families — Click to view all siblings side by side'">
                    <mat-icon>family_restroom</mat-icon>
                    <span>Siblings</span>
                    <span class="tab-count">{{ siblingCount }}</span>
                  </button>
                  <button type="button"
                    class="stream-tab suspended-tab"
                    [class.active]="selectedStatusFilter === 'suspended'"
                    (click)="toggleSuspendedFilter()"
                    matTooltip="View temporarily suspended students with reason & pending fee summary">
                    <mat-icon>pause_circle</mat-icon>
                    <span>Suspended</span>
                    <span class="tab-count">{{ suspendedCount }}</span>
                  </button>
                  @if (authService.hasHostelModule()) {
                    <button type="button" class="stream-tab hostel-tab" [class.active]="selectedStreamFilter === 'hostel' && selectedStatusFilter !== 'suspended'" (click)="setStreamFilter('hostel')">
                      <mat-icon>apartment</mat-icon>
                      <span>Hostel Residents</span>
                      <span class="tab-count">{{ hostelResidentsCount }}</span>
                    </button>
                  }
                  @if (authService.hasLibraryModule()) {
                    <button type="button" class="stream-tab library-tab" [class.active]="selectedStreamFilter === 'library' && selectedStatusFilter !== 'suspended'" (click)="setStreamFilter('library')">
                      <mat-icon>local_library</mat-icon>
                      <span>Library Members</span>
                      <span class="tab-count">{{ libraryMembersCount }}</span>
                    </button>
                  }
                  @if (authService.hasHostelModule()) {
                    <button type="button" class="stream-tab dayscholar-tab" [class.active]="selectedStreamFilter === 'dayscholar' && selectedStatusFilter !== 'suspended'" (click)="setStreamFilter('dayscholar')">
                      <mat-icon>directions_walk</mat-icon>
                      <span>Day Scholars</span>
                      <span class="tab-count">{{ dayScholarsCount }}</span>
                    </button>
                  }
                </div>
                <mat-card class="table-card mat-elevation-z2">
                  <!-- Filter Toolbar -->
                  <div class="filter-toolbar">
                    <mat-form-field appearance="outline" class="search-field">
                      <mat-label>Search Students...</mat-label>
                      <input
                        matInput
                        [(ngModel)]="searchTerm"
                        (keyup.enter)="onSearch()"
                        (input)="onSearchInput()"
                        placeholder="Search by Roll No, Name, Phone, SR No, Lib Card..."
                        />
                        @if (searchTerm) {
                          <button matSuffix (click)="clearSearch()" aria-label="Clear Search" matTooltip="Clear search & refresh" mat-icon-button>
                            <mat-icon>close</mat-icon>
                          </button>
                        } @else {
                          <button matSuffix (click)="onSearch()" aria-label="Search" mat-icon-button>
                            <mat-icon>search</mat-icon>
                          </button>
                        }
                      </mat-form-field>
                      <!-- Academic Class Filter (Available for School, Coaching, All) -->
                      <mat-form-field appearance="outline" class="filter-select">
                        <mat-label>{{ selectedStreamFilter === 'coaching' ? 'Filter by Academic Class' : 'Filter by School Class' }}</mat-label>
                        <mat-select [(ngModel)]="selectedClassFilter" (selectionChange)="onClassFilterChange()" panelClass="batch-filter-panel">
                          <mat-option value="">All Academic Classes</mat-option>
                          @for (c of schoolClasses; track c) {
                            <mat-option [value]="c.id">
                              {{ c.name }}
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <!-- Coaching Batch Filter -->
                      @if (authService.hasCoachingModule() && selectedStreamFilter !== 'school') {
                        <mat-form-field appearance="outline" class="filter-select">
                          <mat-label>Filter by Coaching Batch</mat-label>
                          <mat-select [(ngModel)]="selectedBatchFilter" (selectionChange)="onFilterChange()" panelClass="batch-filter-panel">
                            <mat-option value="">All Academic Batches</mat-option>
                            @for (b of filteredBatchesForFilter; track b) {
                              <mat-option [value]="b.id">
                                {{ b.name }}{{ b.className ? ' [' + b.className + ']' : '' }}
                              </mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      }
                      <!-- Section Filter -->
                      @if (authService.hasSchoolModule() && selectedClassFilter && selectedStreamFilter !== 'coaching') {
                        <mat-form-field appearance="outline" class="filter-select section-select">
                          <mat-label>Filter by Section</mat-label>
                          <mat-select [(ngModel)]="selectedSectionFilter" (selectionChange)="onFilterChange()" panelClass="batch-filter-panel">
                            <mat-option value="">All Sections</mat-option>
                            @for (s of filterSections; track s) {
                              <mat-option [value]="s.id">
                                Section {{ s.name }}
                              </mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      }
                      <!-- Admission Year (DOJ) Dynamic Filter -->
                      <mat-form-field appearance="outline" class="filter-select year-select" [formGroup]="directoryFilterForm">
                        <mat-label>Admission Year</mat-label>
                        <mat-select formControlName="admissionYear" panelClass="batch-filter-panel">
                          <mat-option [value]="null">All Years ({{ allEnrolledCount }})</mat-option>
                          @for (yr of admissionYearOptions; track yr.year) {
                            <mat-option [value]="yr.year">
                              {{ yr.year }} ({{ yr.count }} {{ yr.count === 1 ? 'Student' : 'Students' }})
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <!-- Enrollment Status Filter -->
                      <mat-form-field appearance="outline" class="filter-select status-select">
                        <mat-label>Status</mat-label>
                        <mat-select [(ngModel)]="selectedStatusFilter" (selectionChange)="onFilterChange()" panelClass="batch-filter-panel">
                          <mat-option value="all">All Records</mat-option>
                          <mat-option value="active">Active Enrolled</mat-option>
                          <mat-option value="suspended">Suspended (Temporarily Held)</mat-option>
                          <mat-option value="left">Left / TC Issued</mat-option>
                        </mat-select>
                      </mat-form-field>
                    </div>
                    @if (loading) {
                      <mat-progress-bar mode="indeterminate" class="grid-loader"></mat-progress-bar>
                    }
                    <mat-card-content class="table-container">
                      <table mat-table appResizableTable [dataSource]="students" matSort (matSortChange)="onSortChange($event)" class="full-width">
                        <!-- Photo Column -->
                        <ng-container matColumnDef="photo">
                          <th mat-header-cell *matHeaderCellDef class="photo-cell">Photo</th>
                          <td mat-cell *matCellDef="let s" class="photo-cell">
                            <div class="avatar-wrap">
                              @if (s.profilePhoto) {
                                <img [src]="getPhotoUrl(s.profilePhoto)" alt="{{ s.studentName }}" class="avatar-img" />
                              }
                              @if (!s.profilePhoto) {
                                <div class="avatar-initials">{{ getInitials(s.studentName) }}</div>
                              }
                            </div>
                          </td>
                        </ng-container>
                        <!-- Roll Number / Identifiers -->
                        <ng-container matColumnDef="rollNumber">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="rollNumber">Identifiers</th>
                          <td mat-cell *matCellDef="let s">
                            <div class="id-stack">
                              @if (s.joiningDate) {
                                <div class="school-adm-date-pill doj-pill" matTooltip="Date of Admission / Joining">
                                  <span class="lbl">DOJ</span>
                                  <strong>{{ s.joiningDate | date:'dd MMM yyyy':'Asia/Kolkata' }}</strong>
                                </div>
                              }
                              @if (s.createdAt) {
                                <div class="school-adm-date-pill added-date-pill" matTooltip="Added in Software (IST)">
                                  <span class="lbl">Added</span>
                                  <strong [appIstDatetime]="s.createdAt" format="datetime"></strong>
                                </div>
                              }
                              @if (s.parentWhatsAppPhone) {
                                <div class="school-adm-date-pill mobile-pill" matTooltip="Parent Mobile / WhatsApp Number" style="background: #eff6ff; border-color: #bfdbfe; color: #1e40af;">
                                  <span class="lbl">MOB</span>
                                  <strong>{{ s.parentWhatsAppPhone }}</strong>
                                </div>
                              }
                              @if (s.isCoachingStudent && s.coachingJoiningDate && s.isSchoolStudent) {
                                <div class="school-adm-date-pill coaching-date-pill" matTooltip="Coaching Entry Date">
                                  <span class="lbl">Coach DOJ:</span> <strong>{{ s.coachingJoiningDate | date:'dd MMM yyyy':'Asia/Kolkata' }}</strong>
                                </div>
                              }
                              @if (s.isLibraryMember && s.libraryCardNumber) {
                                <div class="lib-card-pill">
                                  <span class="lbl">Lib:</span> <strong>{{ s.libraryCardNumber }}</strong>
                                </div>
                              }
                              @if (!s.joiningDate && !(s.isCoachingStudent && s.coachingJoiningDate && s.isSchoolStudent) && !(s.isLibraryMember && s.libraryCardNumber)) {
                                <span class="text-muted">-</span>
                              }
                            </div>
                          </td>
                        </ng-container>
                        <!-- Student Name -->
                        <ng-container matColumnDef="studentName">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName">Student Name</th>
                          <td mat-cell *matCellDef="let s">
                            <div class="name-cell-wrap">
                              <div class="name-row-header">
                                <span
                                  class="student-name-text student-name-clickable"
                                  (click)="openEditStudentPopup(s)"
                                  matTooltip="Click to edit student admission details">
                                  {{ s.studentName }}
                                </span>
                                <button
                                  type="button"
                                  class="student-fees-jump-btn"
                                  (click)="openInFeeCollection(s); $event.stopPropagation()"
                                  matTooltip="Open {{ s.studentName }}'s invoices in Fee Collection">
                                  <mat-icon>receipt_long</mat-icon>
                                  <span>Fees</span>
                                </button>
                                @if (s.isActive === false && isStudentPassedOut(s)) {
                                  <span class="slc-badge-pill" matTooltip="Terminal Pass-Out Alumnus - SLC: {{ s.tcNumber || 'Issued' }}">
                                    <mat-icon class="tc-icon-mini">school</mat-icon>
                                    <span>{{ s.tcNumber || 'SLC' }}</span>
                                  </span>
                                }
                                @if (s.isActive === false && !isStudentPassedOut(s)) {
                                  <span class="tc-badge-pill" matTooltip="Left School - TC: {{ s.tcNumber || 'Issued' }}">
                                    <mat-icon class="tc-icon-mini">assignment_turned_in</mat-icon>
                                    <span>{{ s.tcNumber || 'Left' }}</span>
                                  </span>
                                }
                                @if (s.isActive !== false && s.isSuspended) {
                                  <span class="suspended-badge-pill"
                                    (click)="openSuspendDialog(s); $event.stopPropagation()"
                                    [matTooltip]="'Temporarily Suspended (' + (s.suspensionReason || 'Hold') + ')' + (s.suspendedFromDate ? ' since ' + (s.suspendedFromDate | date:'dd MMM yyyy':'Asia/Kolkata') : '') + (s.suspensionRemarks ? ' · ' + s.suspensionRemarks : '')">
                                    <mat-icon class="tc-icon-mini">pause_circle</mat-icon>
                                    <span>SUSPENDED · {{ s.suspensionReason || 'Hold' }}</span>
                                  </span>
                                }
                              </div>
                              @if (s.gender || s.dateOfBirth) {
                                <div class="student-meta-sub">
                                  <span>{{ s.gender }}</span>
                                  @if (s.gender && s.dateOfBirth) {
                                    <span>&bull;</span>
                                  }
                                  @if (s.dateOfBirth) {
                                    <span>{{ s.dateOfBirth | date:'dd MMM yyyy' }}</span>
                                  }
                                  @if (s.bloodGroup) {
                                    <span class="bg-badge">{{ s.bloodGroup }}</span>
                                  }
                                </div>
                              }
                              @if (s.admissionNumber || s.admissionNo || s.rollNumber || s.coachingRollNumber) {
                                <div class="student-adm-sub">
                                  <span>Adm: {{ s.admissionNumber || s.admissionNo || s.rollNumber || s.coachingRollNumber }}</span>
                                </div>
                              }
                              @if (s.siblings && s.siblings.length > 0) {
                                <div class="sibling-dir-row">
                                  <button type="button"
                                    class="sibling-dir-pill"
                                    (click)="filterByFamilySiblings(s); $event.stopPropagation()"
                                    [matTooltip]="getSiblingTooltip(s)">
                                    <span>👨‍👩‍👧‍👦</span>
                                    @if (s.siblings.length === 1) {
                                      <span>Sibling: <strong>{{ s.siblings[0].studentName }}</strong>@if (s.siblings[0].className) { ({{ s.siblings[0].className }}{{ s.siblings[0].sectionName ? '-' + s.siblings[0].sectionName : '' }}) }</span>
                                    } @else {
                                      <span><strong>{{ s.siblings.length }} Siblings:</strong> {{ s.siblings[0].studentName }} +{{ s.siblings.length - 1 }}</span>
                                    }
                                  </button>
                                </div>
                              }
                              @if (getVisibleCustomFieldEntries(s).length > 0) {
                                <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">
                                  @for (cfEntry of getVisibleCustomFieldEntries(s); track cfEntry.key) {
                                    <span style="display:inline-flex;align-items:center;gap:3px;font-size:10.5px;padding:1.5px 6px;border-radius:4px;background:#f0fdfa;border:1px solid #99f6e4;color:#115e59;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" [matTooltip]="cfEntry.label + ': ' + cfEntry.value">
                                      <strong>{{ cfEntry.label }}:</strong> {{ cfEntry.value }}
                                    </span>
                                  }
                                </div>
                              }
                            </div>
                          </td>
                        </ng-container>
                        <!-- Stream / Enrollment Badges -->
                        <ng-container matColumnDef="enrollment">
                          <th mat-header-cell *matHeaderCellDef>Stream</th>
                          <td mat-cell *matCellDef="let s">
                            <div class="stream-badge-stack">
                              @if (s.isSchoolStudent && s.isCoachingStudent) {
                                <span class="badge-pill dual">
                                  <mat-icon>verified</mat-icon> School + Coaching
                                </span>
                              }
                              @if (s.isSchoolStudent && !s.isCoachingStudent) {
                                <span class="badge-pill school">
                                  <mat-icon>domain</mat-icon> School Only
                                </span>
                              }
                              @if (!s.isSchoolStudent && s.isCoachingStudent) {
                                <span class="badge-pill coaching">
                                  <mat-icon>school</mat-icon> Coaching Only
                                </span>
                              }
                              @if (s.isHostelStudent) {
                                <span class="badge-pill hostel">
                                  <mat-icon>apartment</mat-icon> Hosteler
                                </span>
                              }
                              @if (!s.isHostelStudent) {
                                <span class="badge-pill dayscholar">
                                  <mat-icon>directions_walk</mat-icon> Day Scholar
                                </span>
                              }
                              @if (s.isLibraryMember) {
                                <span class="badge-pill library">
                                  <mat-icon>local_library</mat-icon> Library Member
                                </span>
                              }
                              @if (s.isTransportStudent) {
                                <span class="badge-pill transport">
                                  <mat-icon>directions_bus</mat-icon> Transport
                                </span>
                              }
                            </div>
                          </td>
                        </ng-container>
                        <!-- Academic Allocation: Class & Batch & Transit -->
                        <ng-container matColumnDef="batchOrClass">
                          <th mat-header-cell *matHeaderCellDef>Academic &amp; Transit</th>
                          <td mat-cell *matCellDef="let s">
                            <div class="academic-stack">
                              @if (s.isSchoolStudent) {
                                <div class="school-alloc-chip" (click)="openTransitGpsDialog(s)" matTooltip="Click to open Academic &amp; Transit 360">
                                  <mat-icon class="icon-school">school</mat-icon>
                                  <span class="alloc-title"><strong>{{ s.className || 'Class' }}</strong> - {{ s.sectionName || 'A' }}</span>
                                </div>
                              }
                              @if (s.isCoachingStudent && authService.hasCoachingModule()) {
                                <div class="coaching-alloc-chip" (click)="openTransitGpsDialog(s)" matTooltip="Coaching Batch details">
                                  <mat-icon class="icon-coaching">groups</mat-icon>
                                  <span class="alloc-title">{{ s.batchName || 'Coaching Batch' }}</span>
                                </div>
                              }
                              @if (s.isTransportStudent) {
                                <button type="button" class="transit-chip-btn" (click)="openTransitGpsDialog(s)" matTooltip="Click to view Live GPS Transit &amp; Vehicle Radar">
                                  <span class="live-pulse-dot"></span>
                                  <mat-icon class="icon-bus">directions_bus</mat-icon>
                                  <span class="stop-name">{{ s.transportStopName || s.transportRouteName || 'Bus Transit' }}</span>
                                  @if (s.monthlyTransportFare && s.monthlyTransportFare > 0) {
                                    <span class="transit-fare-tag">₹{{ s.monthlyTransportFare | number:'1.0-0' }}</span>
                                  }
                                </button>
                              }
                              @if (s.isHostelStudent) {
                                <div class="hostel-alloc-chip" (click)="openTransitGpsDialog(s)" matTooltip="Hostel Room &amp; Bed">
                                  <mat-icon class="icon-hostel">hotel</mat-icon>
                                  <span>Rm {{ s.roomNumber || 'N/A' }}</span>
                                </div>
                              }
                            </div>
                          </td>
                        </ng-container>
                        <!-- Parent Info -->
                        <ng-container matColumnDef="parentName">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="parentName">Guardian</th>
                          <td mat-cell *matCellDef="let s">
                            <div class="parent-cell-wrap">
                              <span class="father-name">{{ s.parentName }}</span>
                              @if (s.motherName) {
                                <small class="mother-name">M: {{ s.motherName }}</small>
                              }
                            </div>
                          </td>
                        </ng-container>
                        <!-- WhatsApp Phone -->
                        <ng-container matColumnDef="parentWhatsAppPhone">
                          <th mat-header-cell *matHeaderCellDef>WhatsApp Phone</th>
                          <td mat-cell *matCellDef="let s">
                            @if (s.parentWhatsAppPhone) {
                              <span class="wa-phone">
                                <mat-icon class="wa-icon">chat</mat-icon>
                                {{ formatDisplayPhone(s.parentWhatsAppPhone) }}
                              </span>
                            }
                            @if (!s.parentWhatsAppPhone) {
                              <span class="text-muted">-</span>
                            }
                          </td>
                        </ng-container>
                        <!-- Actions Column (Sticky Right) -->
                        <ng-container matColumnDef="actions" stickyEnd>
                          <th mat-header-cell *matHeaderCellDef class="text-right actions-th"><mat-icon class="actions-header-icon" matTooltip="Actions">settings</mat-icon></th>
                          <td mat-cell *matCellDef="let s" class="text-right actions-td">
                            <div class="action-buttons">
                              <!-- Primary 1: Student 360° Profile & KYC Dossier -->
                              <button
                                class="btn-profile-360"
                                (click)="openStudent360(s)"
                                matTooltip="Student 360° Dossier &amp; KYC Vault" mat-icon-button>
                                <mat-icon>account_circle</mat-icon>
                              </button>
                              <!-- Primary 2: More Actions Dropdown Menu (⋮) -->
                              <button [matMenuTriggerFor]="studentActionMenu" matTooltip="More Actions" mat-icon-button>
                                <mat-icon>more_vert</mat-icon>
                              </button>
                              <mat-menu #studentActionMenu="matMenu" xPosition="before" class="student-actions-dropdown">
                                <!-- Edit Student Record -->
                                <button
                                  mat-menu-item
                                  (click)="editStudent(s)">
                                  <mat-icon style="color: #2563eb;">edit</mat-icon>
                                  <span>Edit Student Details</span>
                                </button>
                                <!-- Print Official Admission Form (All Streams) -->
                                <button
                                  mat-menu-item
                                  (click)="openAdmissionFormDialog(s)">
                                  <mat-icon style="color: #1d4ed8;">assignment_ind</mat-icon>
                                  <span>Print Admission Form</span>
                                </button>
                                <!-- Open in Fee Collection (Pre-filtered for this exact student) -->
                                <button
                                  mat-menu-item
                                  (click)="openInFeeCollection(s)">
                                  <mat-icon style="color: #0f766e;">receipt_long</mat-icon>
                                  <span>Open in Fee Collection</span>
                                </button>
                                <!-- Student Ledger & Passbook (Visible when student has at least 1 invoice created) -->
                                @if (s.hasFeeInvoices) {
                                  <button
                                    mat-menu-item
                                    (click)="openStudentLedgerForStudent(s)">
                                    <mat-icon style="color: #be123c;">menu_book</mat-icon>
                                    <span>Student Ledger &amp; Passbook</span>
                                  </button>
                                  <button
                                    mat-menu-item
                                    (click)="printStudentLedgerForStudent(s)">
                                    <mat-icon style="color: #1e40af;">print</mat-icon>
                                    <span>Student Ledger Print</span>
                                  </button>
                                }
                                <!-- Collect Fee (Only visible when student has pending dues) -->
                                @if ((s.pendingFeeDues ?? 0) > 0 && s.isActive !== false) {
                                  <button
                                    mat-menu-item
                                    (click)="openCollectFeeForStudent(s)">
                                    <mat-icon style="color: #16a34a;">payments</mat-icon>
                                    <span>Collect Fee (₹{{ s.pendingFeeDues | number:'1.0-0' }})</span>
                                  </button>
                                }
                                <!-- Generate Fee Invoice (Active students) -->
                                @if (s.isActive !== false) {
                                  <button
                                    mat-menu-item
                                    (click)="openStudentFeeOverridesForStudent(s)">
                                    <mat-icon style="color: #1d4ed8;">tune</mat-icon>
                                    <span>Set Custom Fee Rates (₹ Override)</span>
                                  </button>
                                  <button
                                    mat-menu-item
                                    (click)="openGenerateInvoiceForStudent(s)">
                                    <mat-icon style="color: #7c3aed;">receipt_long</mat-icon>
                                    <span>Generate Fee Invoice</span>
                                  </button>
                                }
                                <!-- 1-Click Coaching Enrollment Button for School Students -->
                                @if (authService.hasCoachingModule() && s.isSchoolStudent && !s.isCoachingStudent && s.isActive !== false) {
                                  <button
                                    mat-menu-item
                                    (click)="openEnrollCoachingModal(s)">
                                    <mat-icon style="color: #7c3aed;">add_task</mat-icon>
                                    <span>Enroll in Coaching Batch</span>
                                  </button>
                                }
                                <!-- School Student: Print ID Card -->
                                @if (s.isSchoolStudent && s.isActive !== false) {
                                  <button
                                    mat-menu-item
                                    (click)="openIdCardDialog(s)">
                                    <mat-icon style="color: #0284c7;">badge</mat-icon>
                                    <span>Print Student ID Card</span>
                                  </button>
                                }
                                <!-- School Student: Bonafide / Character Certificate -->
                                @if (s.isSchoolStudent) {
                                  <button
                                    mat-menu-item
                                    (click)="openBonafideDialog(s)">
                                    <mat-icon style="color: #b45309;">workspace_premium</mat-icon>
                                    <span>Bonafide Certificate</span>
                                  </button>
                                }
                                <!-- School Student: Academic Marksheet & Report Card -->
                                @if (s.isSchoolStudent && s.classId) {
                                  <button
                                    mat-menu-item
                                    type="button"
                                    (click)="openStudentExams(s.classId)">
                                    <mat-icon style="color: #2563eb;">analytics</mat-icon>
                                    <span>Exams &amp; Marksheets</span>
                                  </button>
                                }
                                <!-- Student & Parent Portal Logins Action Button -->
                                <button
                                  mat-menu-item
                                  (click)="openPortalLogins(s)">
                                  <mat-icon style="color: #4f46e5;">vpn_key</mat-icon>
                                  <span>Portal Logins (Access Keys)</span>
                                </button>
                                <!-- Active Student: Mark Attendance -->
                                @if (s.isActive !== false) {
                                  <button
                                    mat-menu-item
                                    type="button"
                                    (click)="openStudentAttendance(s.id)">
                                    <mat-icon style="color: #059669;">event_available</mat-icon>
                                    <span>View / Mark Attendance</span>
                                  </button>
                                }
                                <mat-divider></mat-divider>
                                <!-- Active Student: Temporary Suspend / Manage / Resume -->
                                @if (s.isActive !== false && !s.isSuspended) {
                                  <button
                                    mat-menu-item
                                    (click)="openSuspendDialog(s)">
                                    <mat-icon style="color: #d97706;">pause_circle</mat-icon>
                                    <span>Suspend Student (Temporary)</span>
                                  </button>
                                }
                                @if (s.isActive !== false && s.isSuspended) {
                                  <button
                                    mat-menu-item
                                    (click)="resumeSuspendedStudent(s)">
                                    <mat-icon style="color: #16a34a;">play_circle</mat-icon>
                                    <span>Resume / Un-suspend Student</span>
                                  </button>
                                  <button
                                    mat-menu-item
                                    (click)="openSuspendDialog(s)">
                                    <mat-icon style="color: #d97706;">edit_calendar</mat-icon>
                                    <span>Manage Suspension Details</span>
                                  </button>
                                }
                                <!-- Active Student: Mark Left / Issue TC Button -->
                                @if (s.isActive !== false) {
                                  <button
                                    mat-menu-item
                                    (click)="openStudentLeavingModal(s)">
                                    <mat-icon style="color: #ea580c;">exit_to_app</mat-icon>
                                    <span>Student Leaving / Issue TC</span>
                                  </button>
                                }
                                <!-- Left Student: View/Print Certificate (SLC / TC) -->
                                @if (s.isActive === false) {
                                  <button
                                    mat-menu-item
                                    (click)="openStudentLeavingModal(s, true)">
                                    <mat-icon style="color: #0284c7;">{{ isStudentPassedOut(s) ? 'workspace_premium' : 'description' }}</mat-icon>
                                    <span>{{ isStudentPassedOut(s) ? 'Print SLC Certificate' : 'Print Transfer Certificate (TC)' }}</span>
                                  </button>
                                }
                                <!-- Re-Admit Button: ONLY for mid-session left students -->
                                @if (s.isActive === false && !isStudentPassedOut(s)) {
                                  <button
                                    mat-menu-item
                                    (click)="openReAdmitModal(s)">
                                    <mat-icon style="color: #16a34a;">replay</mat-icon>
                                    <span>Re-Admit Student</span>
                                  </button>
                                }
                                <mat-divider></mat-divider>
                                <!-- Delete Student -->
                                <button
                                  mat-menu-item
                                  (click)="deleteStudent(s)">
                                  <mat-icon style="color: #dc2626;">delete</mat-icon>
                                  <span style="color: #dc2626;">Delete Student</span>
                                </button>
                              </mat-menu>
                            </div>
                          </td>
                        </ng-container>
                        <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
                        <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
                        <tr class="mat-row" *matNoDataRow>
                          <td class="mat-cell empty-cell" [attr.colspan]="displayedColumns.length">
                            @if (!loading) {
                              <div class="empty-state">
                                <mat-icon class="empty-icon">people</mat-icon>
                                <p>No student records found matching your filter criteria.</p>
                              </div>
                            }
                          </td>
                        </tr>
                      </table>
                    </mat-card-content>
                    <mat-paginator
                      [length]="totalCount"
                      [pageSize]="pageSize"
                      [pageSizeOptions]="[10, 25, 50, 100, 200, 300, 500, 1000]"
                      [pageIndex]="pageIndex"
                      (page)="onPageChange($event)"
                      showFirstLastButtons>
                    </mat-paginator>
                  </mat-card>
                </div>
              }
    
              <!-- 1-Click Coaching Enrollment Modal for School Students -->
              @if (enrollCoachingModalOpen) {
                <div class="enroll-modal-backdrop" (click)="closeEnrollCoachingModal()">
                  <div class="enroll-modal-card mat-elevation-z8" (click)="$event.stopPropagation()">
                    <div class="ecc-header">
                      <div class="ecc-header-left">
                        <div class="ecc-icon-wrap">
                          <mat-icon>school</mat-icon>
                        </div>
                        <div class="ecc-title">
                          <h3>Enroll School Student into Coaching</h3>
                          <p>Instantly enroll <strong>{{ enrollingStudent?.studentName }}</strong> into an evening coaching batch.</p>
                        </div>
                      </div>
                      <button class="close-btn" (click)="closeEnrollCoachingModal()" mat-icon-button><mat-icon>close</mat-icon></button>
                    </div>
                    <div class="ecc-body">
                      <div class="student-pill-banner">
                        <div class="spb-name">{{ enrollingStudent?.studentName }}</div>
                        <div class="spb-meta">
                          <span>🏫 Class: <strong>{{ enrollingStudent?.className }} - {{ enrollingStudent?.sectionName }}</strong></span>
                          <span>SR No: <strong>{{ enrollingStudent?.admissionNumber || 'N/A' }}</strong></span>
                          <span>Parent: <strong>{{ enrollingStudent?.parentName }}</strong></span>
                        </div>
                      </div>
                      <div class="ecc-form">
                        <mat-form-field appearance="outline" class="full-width">
                          <mat-label>Academic Class (Filter Batches)</mat-label>
                          <mat-select [(ngModel)]="enrollingFilterClassId" (selectionChange)="onEnrollingFilterClassChange()" panelClass="batch-filter-panel">
                            <mat-option value="">-- All Classes --</mat-option>
                            @for (c of schoolClasses; track c) {
                              <mat-option [value]="c.id">{{ c.name }}</mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                        <mat-form-field appearance="outline" class="full-width">
                          <mat-label>Select Coaching Batch *</mat-label>
                          <mat-select [(ngModel)]="enrollingBatchId" (selectionChange)="onEnrollingBatchChange($event.value)">
                            @for (b of enrolledFilteredBatches; track b) {
                              <mat-option [value]="b.id">
                                {{ b.name }}
                              </mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                        <mat-form-field appearance="outline" class="full-width">
                          <mat-label>Batch-wise Coaching Roll Number</mat-label>
                          <input matInput [(ngModel)]="enrollingCoachingRollNumber" placeholder="Auto-generating..." readonly />
                          @if (!enrollingRollNumberLoading) {
                            <mat-icon matSuffix style="color: #64748b; font-size: 20px; width: 20px; height: 20px;">lock</mat-icon>
                          }
                          @if (enrollingRollNumberLoading) {
                            <mat-spinner matSuffix diameter="18"></mat-spinner>
                          }
                          <mat-hint>Auto-generated batch roll sequence for this coaching batch.</mat-hint>
                        </mat-form-field>
                        <mat-form-field appearance="outline" class="full-width">
                          <mat-label>Custom Monthly Fee (₹) [Optional]</mat-label>
                          <input matInput type="number" [(ngModel)]="enrollingCustomFee" placeholder="Leave blank to use standard fee" />
                          <mat-hint>Overrides default monthly fee for this school student.</mat-hint>
                        </mat-form-field>
                        <mat-form-field appearance="outline" class="full-width">
                          <mat-label>Coaching Entry Date (Optional)</mat-label>
                          <input matInput type="date" [(ngModel)]="enrollingCoachingJoiningDate" [min]="minDoj" [max]="maxDoj" />
                          <mat-icon matSuffix>event</mat-icon>
                          <mat-hint>Format: DD-MM-YYYY (defaults to today if left blank)</mat-hint>
                        </mat-form-field>
                      </div>
                    </div>
                    <div class="ecc-actions">
                      <button type="button" (click)="closeEnrollCoachingModal()" [disabled]="enrollingLoading" matButton="filled" class="app-button-cancel">Cancel</button>
                      <button color="primary" (click)="confirmEnrollCoaching()" [disabled]="!enrollingBatchId || enrollingLoading" matButton="filled">
                        @if (enrollingLoading) {
                          <mat-spinner diameter="18" style="display:inline-block; margin-right:6px;"></mat-spinner>
                        }
                        <span>Confirm &amp; Enroll into Coaching</span>
                      </button>
                    </div>
                  </div>
                </div>
              }

              <!-- Floating Animated Quick Scroll Up / Down Dock -->
              @if (!showForm && !isAdmissionDialogMode) {
                <div class="scroll-fab-dock" aria-label="Quick page scroll controls">
                  <button
                    type="button"
                    class="scroll-fab-btn up-btn"
                    [class.active-dir]="canScrollUp"
                    (click)="scrollToTop()"
                    matTooltip="Scroll Up to Top">
                    <mat-icon>keyboard_double_arrow_up</mat-icon>
                  </button>
                  <span class="scroll-fab-divider"></span>
                  <button
                    type="button"
                    class="scroll-fab-btn down-btn"
                    [class.active-dir]="canScrollDown"
                    (click)="scrollPageToBottom()"
                    matTooltip="Scroll Down to Bottom">
                    <mat-icon>keyboard_double_arrow_down</mat-icon>
                  </button>
                </div>
              }
            </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .inline-quick-crud-btn {
      width: 32px !important;
      height: 32px !important;
      padding: 0 !important;
      margin-right: 2px;
      color: #2563eb !important;
      background: #eff6ff !important;
      border-radius: 50% !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.18s ease, box-shadow 0.18s ease;

      mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
        line-height: 20px;
      }

      &:hover {
        background: #2563eb !important;
        color: #ffffff !important;
        transform: scale(1.1);
        box-shadow: 0 4px 10px rgba(37, 99, 235, 0.3);
      }
    }

    .single-line-hint,
    mat-hint {
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      display: block !important;
      max-width: 100% !important;
      font-size: 0.74rem !important;
      line-height: 1.2 !important;
    }
    .students-wrapper {
      display: flex;
      flex-direction: column;
      gap: 16px;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }
    .students-wrapper.admission-dialog-mode {
      height: 100%;
      max-height: 92vh;
      min-height: 0;
      gap: 0;
      overflow: hidden;
      background: #ffffff;
    }
    .admission-dialog-header {
      display: flex;
      flex: 0 0 auto;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .admission-dialog-heading {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      h2 {
        margin: 0;
        color: #1e3a8a;
        font-size: 1.05rem;
        font-weight: 700;
      }
      p {
        margin: 3px 0 0;
        color: #3b82f6;
        font-size: 0.8rem;
      }
    }
    .admission-dialog-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      flex: 0 0 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .admission-dialog-close {
      flex: 0 0 auto;
      color: #64748b;
      &:hover {
        color: #1e293b;
      }
    }
    .admission-dialog-loading {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: center;
      gap: 12px;
      min-height: 220px;
      color: #475569;
    }
    .admission-dialog-mode .form-card {
      height: 0;
      flex: 1 1 0;
      min-height: 0;
      margin: 0;
      overflow-y: auto;
      border-radius: 0;
      box-shadow: none !important;
    }
    .header-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      h2 { margin: 0; font-size: 1.5rem; color: #1976d2; font-weight: 700; }
      p { margin: 4px 0 0 0; color: #64748b; font-size: 0.9rem; }
    }
    .header-btns {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;

      a, button {
        white-space: nowrap !important;
        flex-shrink: 0;

        span {
          white-space: nowrap !important;
        }

        ::ng-deep .mdc-button__label {
          white-space: nowrap !important;
          display: inline-flex;
          align-items: center;
        }
      }
    }
    .more-actions-btn {
      color: #334155 !important;
      border-color: #cbd5e1 !important;
      background: #f8fafc;
      font-weight: 600;
      height: 38px;
      line-height: 38px;
      border-radius: 8px;
      white-space: nowrap !important;
      mat-icon { font-size: 18px; width: 18px; height: 18px; margin-right: 4px; }
      &:hover { background: #f1f5f9; border-color: #94a3b8 !important; }
    }
    .promotion-link-btn {
      color: #059669 !important;
      border-color: #a7f3d0 !important;
      background: #ecfdf5;
      font-weight: 600;
      height: 38px;
      line-height: 38px;
      border-radius: 8px;
      white-space: nowrap !important;
      mat-icon { font-size: 18px; width: 18px; height: 18px; margin-right: 4px; }
      &:hover { background: #d1fae5; }
    }
    .add-btn {
      height: 38px;
      line-height: 38px;
      border-radius: 8px;
      font-weight: 600;
      white-space: nowrap !important;
      mat-icon { font-size: 18px; width: 18px; height: 18px; margin-right: 4px; }
    }
    .classes-link-btn {
      color: #2563eb !important;
      border-color: #93c5fd !important;
      mat-icon { font-size: 18px; width: 18px; height: 18px; margin-right: 4px; }
    }

    /* Stream Switcher Tabs */
    .stream-switcher-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 4px;
      overflow-x: auto;
      overflow-y: hidden;
      flex-wrap: nowrap;
      padding: 6px 4px 8px 4px; /* Generous padding-top & bottom prevents any border or shadow clipping */
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
      max-width: 100%;

      &::-webkit-scrollbar {
        height: 4px;
      }
      &::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 4px;
      }
    }
    .stream-tab {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 8px;
      padding: 7px 18px;
      border: 2px solid #e2e8f0;
      background: #ffffff !important;
      border-radius: 24px;
      font-size: 0.88rem;
      font-weight: 600;
      color: #475569;
      cursor: pointer;
      user-select: none;
      white-space: nowrap;
      box-sizing: border-box;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);

      mat-icon {
        font-size: 19px !important;
        width: 19px !important;
        height: 19px !important;
        line-height: 19px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        flex-shrink: 0 !important;
        transition: transform 0.2s ease;
      }

      /* Distinct Material Colors for each button icon (Always Visible in both normal & active states) */
      &.all-tab mat-icon { color: #2563eb !important; }
      &.school-tab mat-icon { color: #059669 !important; }
      &.coaching-tab mat-icon { color: #7c3aed !important; }
      &.hostel-tab mat-icon { color: #c026d3 !important; }
      &.library-tab mat-icon { color: #0d9488 !important; }
      &.dayscholar-tab mat-icon { color: #ea580c !important; }
      &.siblings-tab mat-icon { color: #db2777 !important; }
      &.suspended-tab mat-icon { color: #d97706 !important; }

      .tab-count {
        background: #f1f5f9;
        color: #475569;
        font-size: 0.75rem;
        padding: 2px 8px;
        border-radius: 12px;
        font-weight: 700;
        border: 1px solid #e2e8f0;
        line-height: 1.3;
      }

      &:hover {
        background: #f8fafc !important;
        border-color: #cbd5e1;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);
      }

      /* Active States - Prominent, high-contrast, theme-matched */
      &.active {
        font-weight: 700 !important;

        mat-icon {
          transform: scale(1.1);
        }
      }

      &.all-tab.active {
        background: #eff6ff !important;
        border-color: #2563eb !important;
        color: #1d4ed8 !important;
        box-shadow: 0 3px 10px rgba(37, 99, 235, 0.2) !important;
        .tab-count {
          background: #2563eb !important;
          color: #ffffff !important;
          border-color: #2563eb !important;
        }
      }

      &.school-tab.active {
        background: #ecfdf5 !important;
        border-color: #059669 !important;
        color: #065f46 !important;
        box-shadow: 0 3px 10px rgba(5, 150, 105, 0.2) !important;
      }

      &.coaching-tab.active {
        background: #f5f3ff !important;
        border-color: #7c3aed !important;
        color: #5b21b6 !important;
        box-shadow: 0 3px 10px rgba(124, 58, 237, 0.2) !important;
      }

      &.hostel-tab.active {
        background: #fdf4ff !important;
        border-color: #c026d3 !important;
        color: #86198f !important;
        box-shadow: 0 3px 10px rgba(192, 38, 211, 0.2) !important;
      }

      &.library-tab.active {
        background: #f0fdfa !important;
        border-color: #0d9488 !important;
        color: #115e59 !important;
        box-shadow: 0 3px 10px rgba(13, 148, 136, 0.2) !important;
      }

      &.dayscholar-tab.active {
        background: #fff7ed !important;
        border-color: #ea580c !important;
        color: #9a3412 !important;
        box-shadow: 0 3px 10px rgba(234, 88, 12, 0.2) !important;
      }

      &.siblings-tab.active {
        background: #fdf2f8 !important;
        border-color: #db2777 !important;
        color: #9d174d !important;
        box-shadow: 0 3px 10px rgba(219, 39, 119, 0.2) !important;
        .tab-count {
          background: #db2777 !important;
          color: #ffffff !important;
          border-color: #db2777 !important;
        }
      }

      &.suspended-tab.active {
        background: #fffbeb !important;
        border-color: #d97706 !important;
        color: #92400e !important;
        box-shadow: 0 3px 10px rgba(217, 119, 6, 0.2) !important;
        .tab-count {
          background: #d97706 !important;
          color: #ffffff !important;
          border-color: #d97706 !important;
        }
      }
    }

    @media (max-width: 600px) {
      .stream-switcher-bar {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        overflow: visible;
        padding-bottom: 0;
      }

      .stream-tab {
        width: 100%;
        min-width: 0;
        min-height: 42px;
        box-sizing: border-box;
        justify-content: flex-start;
        gap: 5px;
        padding: 7px 9px;
        font-size: 0.74rem;
        text-align: left;

        mat-icon {
          flex: 0 0 16px;
          font-size: 16px;
          width: 16px;
          height: 16px;
        }

        > span:not(.tab-count) {
          min-width: 0;
          line-height: 1.2;
        }

        .tab-count {
          flex-shrink: 0;
          margin-left: auto;
          font-size: 0.68rem;
          padding: 2px 5px;
        }
      }
    }

    /* Form Styles */
    .form-card {
      border-radius: 10px;
    }
    .form-title-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;

      @media (max-width: 640px) {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;

        .ai-copilot-toggle-btn {
          width: 100%;
          justify-content: center;
          padding: 8px 12px;
        }
      }
    }
    .form-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 1.15rem;
      font-weight: 700;
      color: #1e293b;
    }
    .ai-copilot-toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-radius: 9999px;
      color: #1e40af;
      font-size: 0.825rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 1px 3px rgba(37, 99, 235, 0.1);
      &:hover {
        background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
        transform: translateY(-1px);
        box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.2);
      }
      &.active-btn {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        color: #ffffff;
        border-color: #1d4ed8;
      }
    }
    .ai-sparkle-anim {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #2563eb;
    }
    .ai-copilot-toggle-btn.active-btn .ai-sparkle-anim {
      color: #ffd700;
    }
    .free-badge {
      background: #10b981;
      color: #ffffff;
      padding: 2px 7px;
      border-radius: 9999px;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.03em;
    }

    /* AI Copilot Card */
    .ai-copilot-container {
      margin-bottom: 20px;
    }
    .ai-copilot-card {
      background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
      border: 1px solid #bfdbfe;
      border-radius: 14px;
      padding: 16px;
      box-shadow: 0 4px 14px rgba(37, 99, 235, 0.08);
      position: relative;
    }
    .ai-copilot-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }
    .ai-copilot-title-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .ai-avatar-icon {
      width: 42px;
      height: 42px;
      border-radius: 12px;
      background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 8px rgba(37, 99, 235, 0.25);
      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }
    .ai-main-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      h4 {
        margin: 0;
        font-size: 1.05rem;
        font-weight: 700;
        color: #1e3a8a;
      }
    }
    .ai-pill-active {
      background: #eff6ff;
      border: 1px solid #93c5fd;
      color: #1d4ed8;
      font-size: 0.72rem;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 9999px;
    }
    .ai-title-text p {
      margin: 2px 0 0;
      font-size: 0.825rem;
      color: #64748b;
    }
    .ai-header-controls {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .ai-engine-tag-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 9999px;
      color: #475569;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
      &:hover {
        background: #e2e8f0;
      }
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .ai-minimize-btn {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #64748b;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      &:hover { background: #f8fafc; color: #1e293b; }
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    /* Listening wave */
    .ai-mic-listening-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
      border: 1px solid #fecaca;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
      gap: 12px;
      flex-wrap: wrap;
    }
    .wave-visualizer {
      display: flex;
      align-items: center;
      gap: 3px;
      height: 22px;
    }
    .wave-bar {
      width: 4px;
      height: 100%;
      background: #ef4444;
      border-radius: 2px;
      animation: micWave 1s ease-in-out infinite alternate;
    }
    .w1 { animation-delay: 0.1s; height: 60%; }
    .w2 { animation-delay: 0.3s; height: 100%; }
    .w3 { animation-delay: 0.2s; height: 80%; }
    .w4 { animation-delay: 0.4s; height: 95%; }
    .w5 { animation-delay: 0.15s; height: 70%; }
    @keyframes micWave {
      0% { transform: scaleY(0.3); }
      100% { transform: scaleY(1); }
    }
    .listening-status-text {
      flex: 1;
      min-width: 200px;
      font-size: 0.825rem;
      color: #991b1b;
      display: flex;
      flex-direction: column;
      gap: 2px;
      span { color: #b91c1c; font-size: 0.775rem; }
    }
    .stop-speech-action-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 12px;
      background: #ef4444;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    /* Prompt Box */
    .ai-prompt-box {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      overflow: hidden;
      margin-bottom: 12px;
      transition: border-color 0.2s ease;
      &:focus-within {
        border-color: #2563eb;
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
      }
    }
    .ai-prompt-textarea {
      width: 100%;
      box-sizing: border-box;
      border: none;
      outline: none;
      padding: 12px 14px;
      font-family: inherit;
      font-size: 0.875rem;
      color: #1e293b;
      resize: vertical;
      min-height: 70px;
      &::placeholder {
        color: #94a3b8;
        font-style: italic;
      }
    }
    .ai-prompt-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px 12px;
      background: #f8fafc;
      border-top: 1px solid #f1f5f9;
    }
    .toolbar-left, .toolbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ai-speech-mic-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      color: #1e293b;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      &:hover {
        background: #eff6ff;
        border-color: #93c5fd;
      }
      &.recording {
        background: #ef4444;
        color: #ffffff;
        border-color: #dc2626;
        mat-icon { color: #ffffff; }
      }
    }
    .ai-lang-switch-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      color: #475569;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #64748b; }
      &:hover { background: #e2e8f0; }
    }
    .ai-reset-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 6px 10px;
      background: transparent;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      color: #64748b;
      font-size: 0.78rem;
      cursor: pointer;
      &:hover { background: #f1f5f9; color: #334155; }
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
    }
    .ai-autofill-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 18px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #ffffff;
      border: none;
      border-radius: 8px;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 2px 4px rgba(37, 99, 235, 0.25);
      transition: all 0.2s ease;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &:hover:not(:disabled) {
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.35);
      }
      &:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
    }
    .spin-anim {
      animation: spin 1s linear infinite;
    }
    @keyframes spin {
      100% { transform: rotate(360deg); }
    }

    /* Success Feedback Card */
    .ai-success-feedback-box {
      background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%);
      border: 1px solid #86efac;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .feedback-top-row {
      display: flex;
      align-items: center;
      gap: 10px;
      strong { color: #166534; font-size: 0.875rem; }
      p { margin: 2px 0 0; color: #15803d; font-size: 0.775rem; }
    }
    .feedback-icon {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: #16a34a;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      mat-icon { font-size: 20px; width: 20px; height: 20px; }
    }
    .feedback-tags-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ai-extracted-tag {
      background: #ffffff;
      border: 1px solid #bbf7d0;
      color: #14532d;
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 0.75rem;
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
    }
    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 14px;
      align-items: start;
    }
    .full-span { grid-column: span 2; }
    .admission-sections {
      display: block;
      grid-column: span 2;
      min-width: 0;
      width: 100%;
    }
    .aadhaar-qr-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 10px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      margin-bottom: 4px;
    }
    .aadhaar-qr-banner-left {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1 1 260px;

      strong { display: block; font-size: 0.9rem; color: #1e3a8a; font-weight: 700; }
      span { display: block; font-size: 0.78rem; color: #3b82f6; margin-top: 2px; }
    }
    .aadhaar-qr-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .enrollment-panel {
      width: 100%;
      box-sizing: border-box;
      margin-bottom: 8px;
      border: 1px solid #dbeafe;
      border-radius: 10px !important;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);

      &:last-child {
        margin-bottom: 0;
      }

      mat-panel-title {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      mat-panel-title mat-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        flex: 0 0 32px;
        border-radius: 9px;
        background: #eff6ff;
        color: #2563eb;
        font-size: 19px;
        transition: transform 180ms ease, background-color 180ms ease, color 180ms ease;
      }

      &:hover mat-panel-title mat-icon {
        transform: translateY(-1px) scale(1.04);
        background: #dbeafe;
        color: #1d4ed8;
      }
    }
    .enrollment-panel-fields {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px 12px;
      align-items: start;
      padding-top: 12px;
    }

    /* Stream Selector Box inside Form */
    .stream-selector-box {
      background: #f8fafc;
      border: 1.5px dashed #cbd5e1;
      border-radius: 10px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .stream-selector-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
        font-size: 0.95rem;
        color: #1e293b;
      }
      .stream-checkboxes {
        display: flex;
        gap: 24px;
        flex-wrap: wrap;

        .chk-label {
          font-size: 0.9rem;
          color: #334155;
        }
      }
      .stream-hint-warn {
        display: flex;
        align-items: center;
        gap: 6px;
        color: #dc2626;
        font-size: 0.82rem;
        font-weight: 600;
        mat-icon { font-size: 16px; width: 16px; height: 16px; }
      }
      .stream-hint-kit-info {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 8px;
        color: #1e40af;
        font-size: 0.8rem;
        font-weight: 500;
        margin-top: 4px;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; flex-shrink: 0; }
        strong { font-weight: 700; color: #1e3a8a; }
        u { text-decoration-color: #3b82f6; }
      }
    }

    .kit-guidance-card {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 16px;
      background: linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%);
      border: 1px solid #bbf7d0;
      border-left: 4px solid #16a34a;
      border-radius: 8px;
      margin-top: 6px;
      margin-bottom: 6px;

      .guidance-icon-box {
        background: #16a34a;
        color: #ffffff;
        border-radius: 8px;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }

      .guidance-content {
        flex: 1;
        .guidance-title {
          font-size: 0.88rem;
          font-weight: 700;
          color: #14532d;
          margin-bottom: 3px;
        }
        .guidance-desc {
          margin: 0;
          font-size: 0.8rem;
          color: #166534;
          line-height: 1.45;
          strong { color: #0f172a; font-weight: 700; }
        }
      }
    }

    .section-divider-box {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 0.88rem;
      margin-top: 6px;

      mat-icon { font-size: 18px; width: 18px; height: 18px; }

      &.school-sect {
        background: #f0fdf4;
        color: #15803d;
        border-left: 4px solid #16a34a;
      }
      &.coaching-sect {
        background: #faf5ff;
        color: #7c3aed;
        border-left: 4px solid #9333ea;
      }
      &.info-sect {
        background: #f1f5f9;
        color: #334155;
        border-left: 4px solid #64748b;
      }
      &.hostel-sect {
        background: #fdf4ff;
        color: #86198f;
        border-left: 4px solid #c026d3;
      }
      &.library-sect {
        background: #f0fdfa;
        color: #0f766e;
        border-left: 4px solid #14b8a6;
      }
      &.transport-sect {
        background: #fff7ed;
        color: #c2410c;
        border-left: 4px solid #f97316;
      }
      &.compliance-sect {
        background: #eff6ff;
        color: #1e40af;
        border-left: 4px solid #2563eb;
      }
      &.history-sect {
        background: #fdf2f8;
        color: #9d174d;
        border-left: 4px solid #db2777;
      }
      &.kit-sect {
        background: #eef2ff;
        color: #3730a3;
        border-left: 4px solid #6366f1;
      }
    }

    .batch-class-badge-container {
      display: flex;
      flex-direction: column;
      justify-content: center;
      height: 56px;
      margin-bottom: 22px;
    }
    .batch-class-badge-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 14px;
      background: #f8fafc;
      border: 1.5px dashed #cbd5e1;
      border-radius: 8px;
      min-height: 48px;
      box-sizing: border-box;
      transition: all 0.2s ease;

      &.has-class {
        background: #f0fdf4;
        border: 1.5px solid #86efac;
      }
    }
    .batch-class-hdr {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: #64748b;
      font-size: 0.82rem;
      font-weight: 600;
      white-space: nowrap;

      .class-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #7c3aed;
      }
    }
    .batch-class-val {
      display: inline-flex;
      align-items: center;
    }
    .batch-class-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      background: #dcfce7;
      color: #15803d;
      font-weight: 700;
      font-size: 0.82rem;
      border-radius: 20px;
      border: 1px solid #bbf7d0;

      .badge-dot-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #16a34a;
      }
    }
    .batch-class-general {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      background: #eff6ff;
      color: #1e40af;
      font-weight: 600;
      font-size: 0.8rem;
      border-radius: 20px;
      border: 1px solid #bfdbfe;

      .badge-dot-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #2563eb;
      }
    }
    .batch-class-hint {
      color: #94a3b8;
      font-size: 0.8rem;
      font-style: italic;
    }
    .batch-class-tag {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      background: #ede9fe;
      color: #6d28d9;
      font-weight: 700;
      font-size: 0.72rem;
      border-radius: 12px;
      border: 1px solid #ddd6fe;
      margin-left: 6px;
      vertical-align: middle;
    }

    .admission-kit-panel {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 16px 20px;
      margin-top: 6px;
      margin-bottom: 16px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);

      .kit-panel-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 16px;

        .kit-header-left {
          display: flex;
          align-items: center;
          gap: 12px;

          .kit-header-icon {
            color: #2563eb;
            font-size: 26px;
            width: 26px;
            height: 26px;
          }

          .panel-title {
            font-weight: 700;
            color: #0f172a;
            font-size: 0.98rem;
          }

          .panel-subtitle {
            font-size: 0.8rem;
            color: #64748b;
            margin: 2px 0 0;
          }
        }

        .add-item-controls {
          display: flex;
          align-items: center;
          gap: 10px;

          .item-picker-field {
            width: 320px;
          }
        }
      }

      .kit-items-table {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        overflow: hidden;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);

        table.kit-table {
          width: 100%;
          border-collapse: collapse;
          white-space: nowrap;

          thead {
            background: #f8fafc;
            border-bottom: 2px solid #cbd5e1;

            th {
              padding: 11px 16px;
              font-size: 0.78rem;
              font-weight: 700;
              color: #475569;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              text-align: left;
              border-bottom: 1px solid #cbd5e1;

              &.text-center { text-align: center; }
              &.text-right { text-align: right; }
            }
          }

          tbody {
            tr {
              border-bottom: 1px solid #f1f5f9;
              transition: background-color 0.15s ease;

              &:hover {
                background: #f8fafc;
              }

              &.existing-row {
                background: #fcfdff;
              }

              td {
                padding: 12px 16px;
                font-size: 0.88rem;
                color: #1e293b;
                vertical-align: middle;
                border-bottom: 1px solid #f1f5f9;

                &.text-center { text-align: center; }
                &.text-right { text-align: right; }

                .item-name-cell {
                  display: flex;
                  align-items: center;
                  gap: 8px;

                  .item-main-title {
                    font-weight: 600;
                    color: #0f172a;
                    font-size: 0.9rem;
                  }

                  .code-pill {
                    font-family: monospace;
                    font-size: 0.76rem;
                    font-weight: 700;
                    background: #eff6ff;
                    color: #1e40af;
                    padding: 2px 7px;
                    border-radius: 4px;
                    border: 1px solid #bfdbfe;
                  }
                }

                .qty-badge {
                  display: inline-block;
                  font-weight: 700;
                  color: #0f172a;
                  font-size: 0.92rem;
                }

                .price-val {
                  color: #475569;
                  font-weight: 600;
                  font-size: 0.88rem;
                }

                .row-total-val {
                  font-weight: 700;
                  color: #1e40af;
                  font-size: 0.92rem;
                }

                .badge-issued-item {
                  display: inline-flex;
                  align-items: center;
                  gap: 4px;
                  font-size: 0.75rem;
                  font-weight: 700;
                  background: #ecfdf5;
                  color: #047857;
                  padding: 3px 10px;
                  border-radius: 12px;
                  border: 1px solid #a7f3d0;

                  .badge-mini-icon {
                    font-size: 14px;
                    width: 14px;
                    height: 14px;
                    line-height: 14px;
                  }
                }

                .badge-new-item {
                  display: inline-flex;
                  align-items: center;
                  gap: 4px;
                  font-size: 0.75rem;
                  font-weight: 700;
                  background: #eff6ff;
                  color: #1d4ed8;
                  padding: 3px 10px;
                  border-radius: 12px;
                  border: 1px solid #bfdbfe;

                  .badge-mini-icon {
                    font-size: 14px;
                    width: 14px;
                    height: 14px;
                    line-height: 14px;
                  }
                }

                .check-icon-wrap {
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                }

                .check-icon-dimmed {
                  font-size: 20px;
                  width: 20px;
                  height: 20px;
                  color: #10b981;
                  vertical-align: middle;
                }
              }
            }
          }

          tfoot {
            background: #f8fafc;
            border-top: 2px solid #cbd5e1;

            tr {
              td {
                padding: 12px 16px;
                vertical-align: middle;

                &.total-label {
                  text-align: right;
                  font-weight: 700;
                  color: #334155;
                  font-size: 0.84rem;
                  text-transform: uppercase;
                  letter-spacing: 0.03em;
                }

                &.total-val {
                  text-align: right;
                  font-weight: 800;
                  color: #1e40af;
                  font-size: 1.08rem;
                }
              }
            }
          }
        }
      }
    }

    .kit-qty-input, .kit-price-input {
      width: 80px;
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 0.88rem;
      font-weight: 600;
      outline: none;
      text-align: right;
      &:focus {
        border-color: #3b82f6;
        box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.15);
      }
    }

    .empty-kit-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      background: #f1f5f9;
      border-radius: 8px;
      color: #475569;
      font-size: 0.85rem;
    }

    .existing-kit-alert-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 12px;
      .kit-alert-left {
        display: flex;
        align-items: center;
        gap: 12px;
        .kit-alert-icon { color: #2563eb; font-size: 24px; width: 24px; height: 24px; }
        .kit-alert-title { color: #1e3a8a; font-size: 0.95rem; font-weight: 700; }
        .kit-alert-meta {
          font-size: 0.82rem;
          color: #3b82f6;
          margin-top: 2px;
          .meta-sep { margin: 0 6px; color: #94a3b8; }
          .badge-status-kit { color: #1e40af; font-weight: 700; }
        }
      }
    }

    /* Live Auto-Age & NEP Advisory Inline Badge */
    .age-pill-inline {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      font-weight: 600;
      line-height: 1.2;
      cursor: help;

      mat-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        line-height: 13px;
      }

      &.age-pill-success {
        color: #15803d;
      }
      &.age-pill-warning {
        color: #b45309;
      }
      &.age-pill-info {
        color: #1d4ed8;
      }
    }
    .age-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 12px;
      font-size: 0.76rem;
      font-weight: 700;
      letter-spacing: 0.01em;

      mat-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }

      &.age-pill-success {
        background: #ecfdf5;
        color: #065f46;
        border: 1px solid #a7f3d0;
      }
      &.age-pill-warning {
        background: #fffbeb;
        color: #92400e;
        border: 1px solid #fde68a;
      }
      &.age-pill-info {
        background: #eff6ff;
        color: #1e40af;
        border: 1px solid #bfdbfe;
      }
    }
    .nep-advisory-note {
      font-size: 0.74rem;
      color: #b45309;
      font-weight: 500;
      line-height: 1.25;
    }

    .form-validation-notice {
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-left: 4px solid #ef4444;
      border-radius: 8px;
      padding: 12px 16px;
      margin-top: 10px;
      margin-bottom: 6px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .notice-header {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        color: #991b1b;
        font-size: 0.9rem;

        mat-icon {
          color: #ef4444;
          font-size: 20px;
          width: 20px;
          height: 20px;
        }
      }

      .notice-list {
        margin: 0;
        padding-left: 24px;
        font-size: 0.85rem;
        color: #b91c1c;

        li {
          margin-bottom: 4px;
          line-height: 1.4;
        }
      }
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 8px;
    }

    .instant-invoice-card {
      background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%);
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 6px;
      min-width: 0;
    }
    .instant-invoice-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .instant-invoice-title {
      font-weight: 700;
      color: #1e3a8a;
      font-size: 0.92rem;
    }
    .instant-invoice-badge {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 999px;
      background: #e2e8f0;
      color: #475569;
      flex-shrink: 0;
    }
    .instant-invoice-badge.active {
      background: #dcfce7;
      color: #15803d;
      border: 1px solid #86efac;
    }
    .instant-invoice-controls {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px;
      align-items: center;
    }
    .instant-field {
      width: 100%;
      margin-bottom: -14px;
    }
    .instant-cutoff-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .instant-hint {
      font-size: 0.74rem;
      color: #3b82f6;
      line-height: 1.35;
      padding-left: 28px;
    }

    /* Dynamic Admission Offer Card */
    .admission-offer-section {
      border: 1.5px solid #c4b5fd;
      border-radius: 12px;
      padding: 14px 16px;
      background: linear-gradient(135deg, #faf5ff 0%, #f5f3ff 100%);
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 6px;
    }
    .ao-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }
    .ao-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      strong { display: block; font-size: 0.94rem; color: #4c1d95; }
      .ao-sub { display: block; font-size: 0.75rem; color: #6d28d9; }
    }
    .ao-icon {
      width: 36px;
      height: 36px;
      font-size: 20px;
      border-radius: 9px;
      background: #7c3aed;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ao-match-badge {
      padding: 4px 11px;
      border-radius: 999px;
      background: #dcfce7;
      border: 1px solid #86efac;
      color: #166534;
      font-size: 0.74rem;
      font-weight: 700;
    }
    .ao-mode-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .ao-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.16s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &.active { background: #1e293b; border-color: #1e293b; color: #ffffff; }
      &.campaign.active { background: #7c3aed; border-color: #7c3aed; color: #ffffff; }
      &.custom.active { background: #2563eb; border-color: #2563eb; color: #ffffff; }
    }
    .ao-campaign-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 10px;
    }
    .ao-camp-card {
      text-align: left;
      padding: 12px;
      border-radius: 10px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 6px;
      &.selected {
        border-color: #7c3aed;
        background: #f5f3ff;
        box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.18);
      }
      .ao-camp-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        strong { font-size: 0.88rem; color: #1e293b; }
        .ao-camp-tag {
          font-size: 0.68rem;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 999px;
          background: #ede9fe;
          color: #5b21b6;
          white-space: nowrap;
        }
      }
      .ao-camp-rules {
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 0.76rem;
        color: #475569;
      }
      .ao-camp-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 0.74rem;
        .ao-savings { font-weight: 800; color: #15803d; }
        .ao-seats { font-weight: 700; color: #b45309; }
      }
    }
    .ao-custom-box {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ao-approach-tabs {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .ao-app-tab {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      text-align: left;
      padding: 9px 11px;
      border-radius: 8px;
      border: 1.5px solid #e2e8f0;
      background: #f8fafc;
      cursor: pointer;
      mat-icon { color: #2563eb; font-size: 18px; width: 18px; height: 18px; margin-top: 2px; }
      strong { display: block; font-size: 0.78rem; color: #0f172a; }
      span { display: block; font-size: 0.7rem; color: #64748b; }
      &.active {
        border-color: #2563eb;
        background: #eff6ff;
      }
    }
    .ao-custom-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
      gap: 10px;
      mat-form-field { width: 100%; min-width: 0; }
    }
    .ao-slabs-table {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ao-slab-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      &.matched-doj {
        border-color: #16a34a;
        background: #f0fdf4;
      }
    }
    .ao-slab-badge span {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      background: #e2e8f0;
      color: #334155;
    }
    .ao-slab-row.matched-doj .ao-slab-badge span {
      background: #16a34a;
      color: #ffffff;
    }
    .ao-inline-inp {
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 0.8rem;
      background: #ffffff;
      color: #0f172a;
      &.small { width: 78px; }
    }
    .ao-preview-strip {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      padding: 10px 12px;
      border-radius: 8px;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      mat-icon { color: #059669; }
      .ao-prev-text {
        flex: 1;
        min-width: 200px;
        strong { display: block; font-size: 0.82rem; }
        span { display: block; font-size: 0.75rem; color: #047857; }
      }
      .ao-prev-save {
        padding: 4px 10px;
        border-radius: 999px;
        background: #059669;
        color: #ffffff;
        font-size: 0.78rem;
        font-weight: 700;
      }
    }
    @media (max-width: 780px) {
      .ao-approach-tabs { grid-template-columns: minmax(0, 1fr); }
    }

    /* Photo Upload */
    .photo-upload-area {
      display: flex;
      justify-content: center;
      padding: 4px 0;
    }
    .photo-preview-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    .photo-circle {
      width: 90px;
      height: 90px;
      border-radius: 50%;
      border: 2px dashed #2563eb;
      overflow: hidden;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #eff6ff;
      &:hover { border-color: #1d4ed8; }
    }
    .photo-img { width: 100%; height: 100%; object-fit: cover; }
    .photo-placeholder {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      color: #2563eb;
      font-size: 0.72rem;
      font-weight: 600;
    }
    .photo-placeholder-icon { font-size: 26px; width: 26px; height: 26px; }
    .photo-actions { display: flex; align-items: center; gap: 6px; }

    /* Directory Table */
    .directory-container {
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }
    .table-card {
      border-radius: 10px;
      overflow: hidden;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
    }
    .filter-toolbar {
      padding: 16px 16px 4px 16px;
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;

      .search-field {
        flex: 1 1 240px;
        min-width: 180px;
      }
      .filter-select {
        flex: 1 1 180px;
        min-width: 140px;
      }
      .section-select {
        flex: 1 1 140px;
        min-width: 120px;
      }
      .status-select {
        flex: 1 1 140px;
        min-width: 120px;
        max-width: 160px;
      }
      .year-select {
        flex: 1 1 165px;
        min-width: 150px;
        max-width: 220px;
      }
    }
    .table-container {
      padding: 0;
      width: 100%;
      max-width: 100%;
      overflow-x: auto !important;
      -webkit-overflow-scrolling: touch;
      display: block;

      &::-webkit-scrollbar {
        height: 6px;
      }
      &::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 4px;
      }
      &::-webkit-scrollbar-track {
        background: #f1f5f9;
      }
    }
    .full-width {
      width: 100%;
      min-width: 1060px;

      tr.mat-mdc-row {
        height: auto !important;
        transition: background-color 0.16s ease-in-out, box-shadow 0.16s ease-in-out;
        position: relative;
        cursor: default;

        &:nth-child(even) {
          background-color: #fbfcfe;
        }

        &:hover {
          background: #eff6ff !important;
          box-shadow: inset 4px 0 0 0 #2563eb, 0 3px 12px -2px rgba(37, 99, 235, 0.12) !important;

          td.mat-mdc-cell {
            background-color: #eff6ff !important;
          }

          .student-name-text {
            color: #1e3a8a;
          }

          .avatar-wrap {
            box-shadow: 0 0 0 2px #3b82f6 !important;
            transform: scale(1.06);
            transition: transform 0.16s ease, box-shadow 0.16s ease;
          }

          .school-adm-date-pill {
            border-color: #93c5fd !important;
            background: #ffffff !important;
          }
        }
      }

      td.mat-mdc-cell {
        padding-top: 6px !important;
        padding-bottom: 6px !important;
        vertical-align: middle;
      }

      th.mat-mdc-header-cell {
        padding-top: 8px !important;
        padding-bottom: 8px !important;
        font-weight: 700;
        white-space: nowrap !important;

        ::ng-deep .mat-sort-header-container {
          white-space: nowrap !important;
          flex-wrap: nowrap !important;
        }

        ::ng-deep .mat-sort-header-content {
          white-space: nowrap !important;
        }
      }

      .mat-column-studentName {
        white-space: nowrap !important;
        min-width: 140px;
      }

      .mat-column-whatsappPhone {
        white-space: nowrap !important;
      }

      .mat-column-batchOrClass {
        white-space: nowrap !important;
        min-width: 175px;
      }

      .mat-column-parentName {
        white-space: nowrap !important;
        min-width: 140px;
      }

      th.actions-th {
        text-align: right;
        padding-right: 18px !important;

        .actions-header-icon {
          font-size: 18px !important;
          width: 18px !important;
          height: 18px !important;
          line-height: 18px !important;
          color: #64748b;
          vertical-align: middle;
          display: inline-flex !important;
          align-items: center;
          justify-content: center;
        }
      }
    }
    .photo-cell {
      width: 54px;
      min-width: 54px;
      padding-right: 6px !important;
      white-space: nowrap !important;
    }
    .avatar-wrap {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      overflow: hidden;
      background: #e2e8f0;
    }
    .avatar-img { width: 100%; height: 100%; object-fit: cover; }
    .avatar-initials {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #2563eb;
      color: #fff;
      font-weight: 700;
      font-size: 0.8rem;
    }

    /* Identifiers Column */
    .id-stack {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 175px;
      padding: 4px 0;

      .coaching-roll-pill {
        font-size: 0.82rem;
        color: #1e293b;
        .lbl { font-size: 0.72rem; color: #64748b; }
      }
      .school-adm-pill {
        font-size: 0.8rem;
        color: #0369a1;
        background: #f0f9ff;
        padding: 1px 6px;
        border-radius: 4px;
        width: fit-content;
        .lbl { font-size: 0.7rem; color: #0284c7; }
      }
      .school-roll-pill {
        font-size: 0.75rem;
        color: #64748b;
        .lbl { font-size: 0.7rem; color: #94a3b8; }
      }
      .school-adm-date-pill {
        font-size: 0.73rem;
        color: #475569;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
        width: fit-content;
        padding: 2px 8px;
        border-radius: 6px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        line-height: 1.35;
        .lbl {
          font-size: 0.66rem;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          color: #64748b;
          font-weight: 700;
        }
        strong { font-weight: 600; color: #0f172a; }

        &.coaching-date-pill {
          background: #fff7ed;
          border-color: #fed7aa;
          color: #c2410c;
          .lbl { color: #ea580c; font-weight: 700; }
          strong { color: #9a3412; }
        }
        &.added-date-pill {
          background: #f0fdfa;
          border-color: #99f6e4;
          color: #0f766e;
          font-size: 0.71rem;
          .lbl { color: #0d9488; font-weight: 700; }
          strong { color: #115e59; font-weight: 600; }
        }
      }
      .lib-card-pill {
        font-size: 0.78rem;
        color: #0f766e;
        background: #f0fdfa;
        padding: 1px 6px;
        border-radius: 4px;
        width: fit-content;
        border: 1px solid #ccfbf1;
        .lbl { font-size: 0.7rem; color: #0d9488; }
      }
    }

    /* Student Name Column */
    .sibling-dir-row {
      margin-top: 4px;
    }
    .sibling-dir-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      line-height: 1.25;
      padding: 2px 8px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      cursor: pointer;
      max-width: 240px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .sibling-dir-pill:hover {
      background: #dbeafe;
      border-color: #93c5fd;
    }
    .name-cell-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      .student-name-text { font-weight: 600; color: #0f172a; font-size: 0.92rem; }
      .student-name-clickable {
        cursor: pointer;
        transition: color 0.15s ease;
        &:hover { color: #2563eb; text-decoration: underline; }
      }
      .student-fees-jump-btn {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        margin-left: 6px;
        padding: 1px 7px;
        border-radius: 999px;
        border: 1px solid #99f6e4;
        background: #f0fdfa;
        color: #0f766e;
        font-size: 0.7rem;
        font-weight: 700;
        cursor: pointer;
        line-height: 1.4;
        transition: all 0.15s ease;
        mat-icon {
          font-size: 13px;
          width: 13px;
          height: 13px;
        }
        &:hover {
          background: #0f766e;
          color: #ffffff;
          border-color: #0f766e;
        }
      }
      .transit-fare-tag {
        margin-left: 4px;
        padding: 1px 6px;
        border-radius: 999px;
        background: #ffedd5;
        color: #9a3412;
        border: 1px solid #fdba74;
        font-size: 0.7rem;
        font-weight: 700;
        flex-shrink: 0;
        line-height: 1.3;
      }
      ::ng-deep .transport-stop-select-panel {
        padding-top: 0 !important;
        .select-search-box {
          position: sticky;
          top: 0;
          z-index: 10;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 10px;
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;
        }
        .select-search-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          color: #64748b;
          flex-shrink: 0;
        }
        .select-search-input {
          flex: 1;
          min-width: 0;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 0.85rem;
          color: #0f172a;
          background: #ffffff;
          outline: none;
          &:focus {
            border-color: #2563eb;
            box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
          }
        }
        .select-search-clear {
          border: none;
          background: transparent;
          color: #64748b;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 2px;
          border-radius: 50%;
          &:hover { color: #0f172a; background: #e2e8f0; }
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }
        .select-search-empty {
          padding: 12px 16px;
          font-size: 0.82rem;
          color: #64748b;
          text-align: center;
        }
      }
      .student-meta-sub {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.75rem;
        color: #64748b;
        .bg-badge {
          background: #fee2e2;
          color: #b91c1c;
          padding: 0 5px;
          border-radius: 4px;
          font-weight: 700;
          font-size: 0.68rem;
        }
      }
      .student-adm-sub {
        font-size: 0.75rem;
        color: #64748b;
        white-space: nowrap;
      }
    }

    /* Stream Badges */
    .stream-badge-stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .badge-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      vertical-align: middle;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 12px;
      font-size: 0.74rem;
      font-weight: 700;
      line-height: normal;
      width: fit-content;
      white-space: nowrap;

      mat-icon {
        font-size: 14px !important;
        width: 14px !important;
        height: 14px !important;
        line-height: 14px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        vertical-align: middle !important;
        overflow: visible !important;
        flex-shrink: 0 !important;
      }

      &.dual {
        background: #fdf4ff;
        color: #a21caf;
        border: 1px solid #f0abfc;
      }
      &.school {
        background: #f0fdf4;
        color: #15803d;
        border: 1px solid #bbf7d0;
      }
      &.coaching {
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
      }
      &.hostel {
        background: #faf5ff;
        color: #7e22ce;
        border: 1px solid #d8b4fe;
      }
      &.dayscholar {
        background: #f8fafc;
        color: #475569;
        border: 1px solid #cbd5e1;
      }
      &.library {
        background: #f0fdfa;
        color: #0f766e;
        border: 1px solid #99f6e4;
      }
      &.transport {
        background: #fff7ed;
        color: #c2410c;
        border: 1px solid #fed7aa;
      }
    }

    /* Academic & Transit Allocations */
    .academic-stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.82rem;

      .school-alloc-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: #047857;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        padding: 2px 7px;
        border-radius: 6px;
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        transition: all 0.15s ease;
        width: fit-content;

        &:hover {
          background: #dcfce7;
          border-color: #86efac;
          transform: translateY(-1px);
          box-shadow: 0 2px 5px rgba(16, 185, 129, 0.15);
        }

        .icon-school {
          font-size: 14px;
          width: 14px;
          height: 14px;
          color: #10b981;
        }
      }

      .transit-chip-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #c2410c;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
        padding: 3px 9px;
        border-radius: 14px;
        background: #fff7ed;
        border: 1px solid #fed7aa;
        outline: none;
        transition: all 0.15s ease;
        width: fit-content;

        &:hover {
          background: #ffedd5;
          border-color: #fdba74;
          transform: translateY(-1px);
          box-shadow: 0 2px 6px rgba(249, 115, 22, 0.22);
        }

        .icon-bus {
          font-size: 14px;
          width: 14px;
          height: 14px;
          color: #ea580c;
        }

        .stop-name {
          max-width: 160px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .live-pulse-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
          animation: radarPulse 1.8s infinite;
        }
      }

      .coaching-alloc-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #4338ca;
        font-size: 0.76rem;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
        background: #eef2ff;
        border: 1px solid #e0e7ff;
        width: fit-content;

        &:hover {
          background: #e0e7ff;
        }

        .icon-coaching {
          font-size: 14px;
          width: 14px;
          height: 14px;
          color: #6366f1;
        }
      }

      .hostel-alloc-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #7e22ce;
        font-size: 0.74rem;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 6px;
        background: #faf5ff;
        border: 1px solid #f3e8ff;
        width: fit-content;
        cursor: pointer;

        .icon-hostel {
          font-size: 13px;
          width: 13px;
          height: 13px;
          color: #a855f7;
        }
      }
    }

    /* Parent Info */
    .parent-cell-wrap {
      display: flex;
      flex-direction: column;
      font-size: 0.85rem;
      color: #1e293b;
      .mother-name { font-size: 0.72rem; color: #64748b; }
    }

    .mat-column-parentWhatsAppPhone {
      white-space: nowrap !important;
      min-width: 145px;
    }

    .wa-phone {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: #16a34a;
      font-weight: 600;
      font-size: 0.83rem;
      white-space: nowrap !important;
      letter-spacing: 0.2px;
      .wa-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: #16a34a;
        flex-shrink: 0;
        vertical-align: middle;
      }
    }

    .mat-column-actions {
      width: 140px !important;
      min-width: 140px !important;
      padding: 0 34px 0 8px !important;
      box-sizing: border-box !important;
      text-align: right;
      white-space: nowrap;
      position: sticky !important;
      right: 0 !important;
      border-left: 1px solid #e2e8f0 !important;
      box-shadow: -6px 0 10px -6px rgba(15, 23, 42, 0.14);
    }

    @keyframes scrollNudgeUp {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-2.5px); }
    }

    @keyframes scrollNudgeDown {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(2.5px); }
    }

    .scroll-fab-dock {
      position: fixed;
      right: 6px;
      bottom: 56px;
      z-index: 90;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(8px);
      border: 1.5px solid #bfdbfe;
      box-shadow: 0 8px 24px -4px rgba(30, 64, 175, 0.22), 0 2px 6px rgba(15, 23, 42, 0.08);
      transition: bottom 0.25s ease, transform 0.2s ease, box-shadow 0.2s ease;

      .scroll-fab-divider {
        width: 20px;
        height: 1px;
        background: #dbeafe;
      }

      .scroll-fab-btn {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        border: none;
        background: #eff6ff;
        color: #1d4ed8;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        &:not(.active-dir) {
          background: #f8fafc;
          color: #94a3b8;
        }

        &.up-btn.active-dir mat-icon {
          animation: scrollNudgeUp 1.8s ease-in-out infinite;
        }

        &.down-btn.active-dir mat-icon {
          animation: scrollNudgeDown 1.8s ease-in-out infinite;
        }

        &:hover {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff;
          transform: scale(1.08);
          box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);

          mat-icon {
            animation: none;
          }
        }
      }

      @media (max-width: 768px) {
        right: 4px;
        bottom: 60px;
        padding: 3px;
        .scroll-fab-btn {
          width: 30px;
          height: 30px;
          mat-icon { font-size: 19px; width: 19px; height: 19px; }
        }
      }
    }

    th.mat-column-actions {
      z-index: 20 !important;
      background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%) !important;
    }

    td.mat-column-actions {
      z-index: 5 !important;
      background: #ffffff !important;
    }

    tr.mat-mdc-row:hover td.mat-column-actions {
      background: #f8fafc !important;
    }

    .action-buttons {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 2px;
    }

    .btn-quick-coaching {
      height: 30px !important;
      line-height: 28px !important;
      font-size: 0.75rem !important;
      padding: 0 10px !important;
      color: #7c3aed !important;
      border-color: #c4b5fd !important;
      background: #faf5ff !important;
      font-weight: 600 !important;

      mat-icon { font-size: 16px; width: 16px; height: 16px; margin-right: 3px; }
      &:hover { background: #f3e8ff !important; }
    }

    .btn-tc-action {
      color: #ea580c !important;
      &:hover { background: #fff7ed !important; }
    }
    .btn-tc-print {
      color: #0284c7 !important;
      &:hover { background: #f0f9ff !important; }
    }
    .btn-tc-readmit {
      color: #16a34a !important;
      &:hover { background: #f0fdf4 !important; }
    }
    .btn-profile-360 {
      color: #2563eb !important;
      &:hover { background: #eff6ff !important; }
    }
    .student-name-clickable {
      cursor: pointer;
      color: #1e40af;
      transition: color 0.15s ease;
      &:hover {
        color: #2563eb;
        text-decoration: underline;
      }
    }

    .name-row-header {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .tc-badge-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 10px;
      background: #fee2e2;
      color: #b91c1c;
      border: 1px solid #fca5a5;

      .tc-icon-mini {
        font-size: 12px;
        width: 12px;
        height: 12px;
        line-height: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
      }
    }

    .slc-badge-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 10px;
      background: #ede9fe;
      color: #6d28d9;
      border: 1px solid #ddd6fe;

      .tc-icon-mini {
        font-size: 12px;
        width: 12px;
        height: 12px;
        line-height: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
      }
    }

    .suspended-badge-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 10px;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #f59e0b;
      cursor: pointer;

      &:hover { background: #fde68a; }

      .tc-icon-mini {
        font-size: 12px;
        width: 12px;
        height: 12px;
        line-height: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
      }
    }

    .status-select {
      max-width: 160px;
    }

    .empty-cell { text-align: center; padding: 36px 0; }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      color: #94a3b8;
      .empty-icon { font-size: 42px; width: 42px; height: 42px; }
      p { margin-top: 8px; font-size: 0.9rem; }
    }

    /* ── Sibling notification card inside form ── */
    .sibling-detected-box {
      margin-top: 6px;
      padding: 10px 14px;
      border-radius: 8px;
      background: #f0fdf4;
      border: 1px solid #86efac;
      &.warning { background: #fffbeb; border-color: #fde68a; }

      .sibling-header { display: flex; gap: 10px; align-items: flex-start; }
      .sibling-badge-icon {
        color: #16a34a;
        &.warning { color: #d97706; }
      }
      .sibling-details {
        flex: 1;
        .sibling-title-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          font-weight: 700;
          font-size: 0.85rem;
          color: #15803d;
          .warning-title { color: #b45309; }
          .sibling-status-pill {
            font-size: 0.72rem;
            padding: 2px 8px;
            border-radius: 12px;
            background: #dcfce7;
            color: #15803d;
            &.warning-pill { background: #fef3c7; color: #b45309; }
          }
        }
        .sibling-desc { margin: 4px 0; font-size: 0.8rem; color: #334155; }
        .sibling-action-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 4px;
          .btn-copy-parent { font-size: 0.75rem; height: 28px; line-height: 26px; }
          .differ-note { font-size: 0.72rem; color: #64748b; }
        }
        .sibling-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 6px;
          .sibling-tag {
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 0.72rem;
            padding: 2px 6px;
            border-radius: 4px;
            display: inline-flex;
            align-items: center;
            gap: 3px;
            mat-icon { font-size: 13px; width: 13px; height: 13px; }
            &.branch { background: #e0f2fe; color: #0284c7; }
            &.batch { background: #f3e8ff; color: #7e22ce; }
            &.class { background: #eff6ff; color: #1d4ed8; }
            &.address { background: #ecfdf5; color: #059669; }
          }
        }

        .sibling-link-panel {
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px dashed #bbf7d0;
          .link-chk-label { font-size: 0.8rem; color: #14532d; white-space: normal; }
          .sibling-link-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
            gap: 10px;
            margin-top: 8px;
            mat-form-field { width: 100%; }
            .sibling-notes-field { grid-column: 1 / -1; width: 100%; }
          }
          .pct-suffix { font-weight: 700; color: #64748b; margin-right: 8px; }
          .sibling-discount-preview {
            display: flex;
            align-items: flex-start;
            gap: 6px;
            margin-top: 4px;
            padding: 8px 10px;
            border-radius: 6px;
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            font-size: 0.76rem;
            color: #1e3a8a;
            mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; flex-shrink: 0; }
          }
        }
      }
    }

    /* ── Phone + Address two-column row ── */
    .phone-address-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      align-items: start;
    }
    .phone-field-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .full-width-field { width: 100%; }
    .address-field { width: 100%; }

    /* ── Quick Coaching Enrollment Modal ── */
    .enroll-modal-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(15, 23, 42, 0.6);
      backdrop-filter: blur(4px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .enroll-modal-card {
      background: #ffffff;
      border-radius: 14px;
      width: 100%;
      max-width: 640px;
      overflow: hidden;
      animation: modalPop 0.2s ease-out;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);

      .ecc-header {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        padding: 18px 24px;
        border-bottom: 1px solid #bfdbfe;
        display: flex;
        justify-content: space-between;
        align-items: center;

        .ecc-header-left {
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .ecc-icon-wrap {
          width: 44px;
          height: 44px;
          border-radius: 10px;
          background: #2563eb;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
          mat-icon { font-size: 24px; width: 24px; height: 24px; }
        }

        .ecc-title {
          h3 { margin: 0; font-size: 1.18rem; color: #1e3a8a; font-weight: 700; line-height: 1.3; }
          p { margin: 3px 0 0 0; color: #3b82f6; font-size: 0.82rem; strong { color: #1e40af; } }
        }

        .close-btn {
          color: #64748b;
          &:hover { color: #1e293b; }
        }
      }

      .ecc-body {
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;

        .student-pill-banner {
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          border-radius: 8px;
          padding: 12px 16px;
          .spb-name { font-size: 1.05rem; font-weight: 700; color: #1e40af; }
          .spb-meta {
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            font-size: 0.82rem;
            color: #1e3a8a;
            margin-top: 4px;
          }
        }

        .ecc-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
      }

      .ecc-actions {
        padding: 12px 20px;
        background: #f8fafc;
        border-top: 1px solid #e2e8f0;
        display: flex;
        justify-content: flex-end;
        gap: 10px;
      }
    }

    @keyframes modalPop {
      from { transform: scale(0.94); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }

    /* Responsive Media Queries */
    @media (max-width: 1150px) {
      .header-actions {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
      .header-btns {
        width: 100%;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;

        a, button {
          white-space: nowrap !important;
          flex-shrink: 0;

          span {
            white-space: nowrap !important;
          }
        }
      }
    }

    @media (max-width: 768px) {
      .header-actions {
        h2 { font-size: 1.25rem; }
        p { font-size: 0.82rem; }
      }

      .header-btns {
        gap: 8px;
        width: 100%;

        a, button {
          font-size: 0.8rem !important;
          padding: 0 10px !important;
          height: 34px !important;
          line-height: 34px !important;
          white-space: nowrap !important;

          span {
            white-space: nowrap !important;
          }

          mat-icon {
            font-size: 16px !important;
            width: 16px !important;
            height: 16px !important;
            margin-right: 3px !important;
          }
        }

        .promotion-link-btn,
        .more-actions-btn {
          flex: 1 1 auto;
          min-width: 0;
          justify-content: center;
          white-space: nowrap !important;
        }

        .add-btn {
          flex: 1 1 100%;
          justify-content: center;
          height: 36px !important;
          line-height: 36px !important;
          white-space: nowrap !important;
        }
      }

      .form-grid {
        grid-template-columns: 1fr !important;
      }
      .enrollment-panel-fields {
        grid-template-columns: minmax(0, 1fr);
      }
      .admission-sections {
        grid-column: span 1 !important;
      }
      .full-span {
        grid-column: span 1 !important;
      }
      .phone-address-row {
        grid-template-columns: 1fr !important;
        gap: 4px;
      }
      .phone-field-wrap,
      .address-field {
        min-width: 0;
        width: 100%;
      }

      .filter-toolbar {
        padding: 12px 12px 2px 12px;
        gap: 8px;

        .search-field,
        .filter-select,
        .section-select,
        .status-select {
          flex: 1 1 100% !important;
          min-width: 100% !important;
          max-width: 100% !important;
        }
      }
    }

    @media (max-width: 520px) {
      .header-btns {
        gap: 6px;

        a, button {
          font-size: 0.74rem !important;
          padding: 0 6px !important;
          white-space: nowrap !important;

          span {
            white-space: nowrap !important;
          }
        }

        .promotion-link-btn,
        .more-actions-btn {
          flex: 1 1 calc(50% - 4px);
          justify-content: center;
          white-space: nowrap !important;
        }

        .add-btn {
          flex: 1 1 100%;
          justify-content: center;
          white-space: nowrap !important;
        }
      }
    }

    /* ── Form Field & Suffix Icon Resiliency Across All Breakpoints ── */
    ::ng-deep .mat-mdc-form-field {
      width: 100%;

      .mat-mdc-floating-label {
        font-size: 0.88rem !important;
        white-space: nowrap !important;
      }

      .mat-mdc-form-field-icon-suffix {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding-right: 6px !important;
        padding-left: 2px !important;
        box-sizing: border-box !important;
        flex-shrink: 0 !important;

        mat-icon {
          font-size: 20px !important;
          width: 20px !important;
          height: 20px !important;
          line-height: 20px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          flex-shrink: 0 !important;
          vertical-align: middle !important;
        }

        .sibling-suffix-icon {
          font-size: 20px !important;
          width: 20px !important;
          height: 20px !important;
          line-height: 20px !important;
        }

        .mat-mdc-progress-spinner {
          display: inline-block !important;
          vertical-align: middle !important;
        }
      }

      .mat-mdc-form-field-icon-prefix {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding-right: 4px !important;
        flex-shrink: 0 !important;
      }
    }

    .phone-prefix {
      color: #475569;
      font-weight: 600;
      font-size: 0.88rem;
      user-select: none;
      display: inline-flex;
      align-items: center;
      padding-right: 2px;
    }

    @media (max-width: 600px) {
      ::ng-deep .mat-mdc-form-field {
        .mat-mdc-floating-label {
          font-size: 0.82rem !important;
        }
        input.mat-mdc-input-element {
          font-size: 0.88rem !important;
        }
      }
    }
  `]
})
export class StudentsComponent implements OnInit, OnDestroy {
  displayedColumns = ['photo', 'rollNumber', 'studentName', 'enrollment', 'batchOrClass', 'parentName', 'parentWhatsAppPhone', 'actions'];
  students: any[] = [];
  batches: any[] = [];
  schoolClasses: SchoolClassDto[] = [];
  formSections: SchoolSectionDto[] = [];
  filterSections: SchoolSectionDto[] = [];

  showForm = false;
  isEditMode = false;
  selectedStudent: any = null;
  saving = false;
  loading = false;
  rollNumberLoading = false;
  phoneCheckLoading = false;
  phoneDuplicateError = '';
  admCheckLoading = false;
  admDuplicateError = '';
  siblingInfo: {
    studentId?: string | null;
    studentName: string | null;
    parentName: string | null;
    motherName?: string | null;
    address?: string | null;
    gender?: string | null;
    admissionNumber?: string | null;
    isActive?: boolean;
    isSuspended?: boolean;
    className?: string | null;
    sectionName?: string | null;
    batchName: string | null;
    branchName: string | null;
    existingFamilyDiscountPercent?: number;
    isAlreadyLinked?: boolean;
    allSiblingNames?: string;
    allSiblings?: Array<{
      studentId: string;
      studentName: string;
      gender?: string | null;
      admissionNumber?: string | null;
      schoolRollNumber?: string | null;
      isActive?: boolean;
      isSuspended?: boolean;
      className?: string | null;
      sectionName?: string | null;
      batchName?: string | null;
      branchName?: string | null;
    }>;
  } | null = null;
  private lastPhoneCheckResult: any = null;
  private lastAutoStopAddressToken = '';

  /** Mirrors StudentSibling.Relationship domain values (backend) */
  readonly siblingRelationshipOptions = ['Brother', 'Sister', 'Twin', 'Cousin'];

  /** Live coaching-fee preview of the sibling concession using the selected batch's configured fee */
  get siblingCoachingDiscountPreview(): { base: number; discount: number } | null {
    const v = this.studentForm?.value;
    if (!this.authService.hasCoachingModule() || !v?.linkSibling || !v.isCoachingStudent || !v.batchId) return null;
    const pct = Number(v.siblingDiscountPercent) || 0;
    const batch = this.batches.find(b => b.id === v.batchId);
    const base = Number(batch?.standardMonthlyFee) || 0;
    if (pct <= 0 || base <= 0) return null;
    return { base, discount: Math.round(base * pct) / 100 };
  }

  get currentIstDateParts(): { year: number; month: number; day: number } {
    const istIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
    const [y, m, d] = istIso.split('-').map(Number);
    return { year: y, month: m, day: d };
  }

  get admissionEffectiveDojParts(): { year: number; month: number; day: number } {
    const raw = (!this.studentForm?.get('isSchoolStudent')?.value && this.studentForm?.get('isCoachingStudent')?.value)
      ? (this.studentForm?.get('coachingJoiningDate')?.value || this.studentForm?.get('joiningDate')?.value)
      : this.studentForm?.get('joiningDate')?.value;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
      const [y, m, d] = raw.substring(0, 10).split('-').map(Number);
      if (y >= 2010 && m >= 1 && m <= 12) return { year: y, month: m, day: d || 1 };
    }
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      const iso = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(raw);
      const [y, m, d] = iso.split('-').map(Number);
      return { year: y, month: m, day: d };
    }
    return this.currentIstDateParts;
  }

  get isBackdatedAdmissionDoj(): boolean {
    const doj = this.admissionEffectiveDojParts;
    const cur = this.currentIstDateParts;
    return doj.year < cur.year || (doj.year === cur.year && doj.month < cur.month);
  }

  get admissionJoiningMonthLabel(): string {
    const { year, month } = this.admissionEffectiveDojParts;
    return new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata'
    }).format(new Date(Date.UTC(year, month - 1, 15)));
  }

  get currentIstMonthLabel(): string {
    const { year, month } = this.currentIstDateParts;
    return new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata'
    }).format(new Date(Date.UTC(year, month - 1, 15)));
  }

  totalCount = 0;
  allEnrolledCount = 0;
  schoolStudentsCount = 0;
  coachingBatchesCount = 0;
  siblingCount = 0;
  siblingFamilyCount = 0;
  suspendedCount = 0;
  hostelResidentsCount = 0;
  libraryMembersCount = 0;
  dayScholarsCount = 0;
  admissionYearOptions: Array<{ year: number; count: number }> = [];
  directoryFilterForm: FormGroup = new FormGroup({
    admissionYear: new FormControl<number | null>(null)
  });
  private directoryFilterSub?: Subscription;
  pageSize = 10;
  pageIndex = 0;
  searchTerm = '';
  sortBy = 'createdAt';
  sortDescending = true;

  selectedStreamFilter = 'all'; // 'all', 'school', 'coaching', 'hostel', 'dayscholar'
  selectedStatusFilter = 'active'; // 'all', 'active', 'left'
  selectedBatchFilter = '';
  selectedClassFilter = '';
  selectedSectionFilter = '';

  /** Hostel Support */
  hostelsList: HostelDto[] = [];
  availableBedsList: HostelBedDto[] = [];
  selectedBedRent: number | null = null;

  /** Library Membership Support */
  libraryPlans: LibraryMembershipPlanDto[] = [];

  /** Transport Module Support */
  transportRoutes: TransportRouteDto[] = [];
  transportStops: TransportRouteStopDto[] = [];
  transportStopSearchControl = new FormControl('');
  selectedTransportFare: number | null = null;

  onTransportStopDropdownToggle(opened: boolean, inputEl?: HTMLInputElement): void {
    if (opened) {
      setTimeout(() => inputEl?.focus(), 60);
    } else {
      this.transportStopSearchControl.setValue('', { emitEvent: false });
    }
  }

  private normalizeStopSearchText(val: string): string {
    return (val || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/ph/g, 'f')
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/aa/g, 'a')
      .replace(/sh/g, 's')
      .replace(/w/g, 'v')
      .replace(/\s+/g, ' ')
      .trim();
  }

  isTransportStopMatch(stop: TransportRouteStopDto): boolean {
    const rawQuery = (this.transportStopSearchControl.value || '').trim().toLowerCase();
    if (!rawQuery) return true;
    const rawHaystack = `${stop.stopName || ''} ${stop.monthlyFare ?? ''} ${stop.pickupTime || ''} ${stop.dropTime || ''}`.toLowerCase();
    const normHaystack = this.normalizeStopSearchText(rawHaystack);
    const tokens = rawQuery.split(/\s+/).filter(Boolean);
    return tokens.every(tok => {
      if (rawHaystack.includes(tok)) return true;
      const normTok = this.normalizeStopSearchText(tok);
      return !!normTok && normHaystack.includes(normTok);
    });
  }

  get matchingTransportStopsCount(): number {
    return this.transportStops.filter(s => this.isTransportStopMatch(s)).length;
  }

  /** Inventory Admission Kit Support */
  availableInventoryItems: InventoryItem[] = [];
  selectedKitItemId: string = '';
  admissionKitRows: {
    itemId: string;
    itemName: string;
    itemCode: string;
    quantity: number;
    unitPrice: number;
    maxStock: number;
    isExistingIssue?: boolean;
    outwardId?: string;
    issueNumber?: string;
  }[] = [];
  totalKitPayable = 0;
  studentExistingKitOutward: any = null;
  loadingKitDetails = false;

  /** 1-Click Coaching Enrollment Dialog */
  enrollCoachingModalOpen = false;
  enrollingStudent: any = null;
  enrollingFilterClassId = '';
  enrollingBatchId = '';
  enrollingCoachingRollNumber = '';
  enrollingRollNumberLoading = false;
  enrollingCustomFee: number | null = null;
  enrollingCoachingJoiningDate = '';
  enrollingLoading = false;

  /** Photo handling */
  photoPreview: string | null = null;
  private selectedPhotoData: string | null = null;

  /** Date Range Bounds for DOB and DOJ */
  minDob = '1950-01-01';
  maxDob: string = '';
  minDoj = '2010-01-01';
  maxDoj: string = '';
  dateErrorMatcher = new DateRangeInstantErrorMatcher();

  get maxDojFormatted(): string {
    if (!this.maxDoj) return '';
    const parts = this.maxDoj.split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return this.maxDoj;
  }

  studentForm: FormGroup;
  customFieldsForm: FormGroup = new FormGroup({});
  customFieldDefinitions: CustomFieldDefinitionDto[] = [];
  private batchIdSub?: Subscription;
  private phoneSub?: Subscription;
  private admNumberSub?: Subscription;
  private studentNameSub?: Subscription;

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild('fileInput') fileInput: any;
  @ViewChild('schoolAdmissionPanel') schoolAdmissionPanel?: MatExpansionPanel;
  @ViewChild('coachingAdmissionPanel') coachingAdmissionPanel?: MatExpansionPanel;
  @ViewChild('hostelAdmissionPanel') hostelAdmissionPanel?: MatExpansionPanel;
  @ViewChild('transportAdmissionPanel') transportAdmissionPanel?: MatExpansionPanel;
  @ViewChild('libraryAdmissionPanel') libraryAdmissionPanel?: MatExpansionPanel;
  @ViewChild('personalAdmissionPanel') personalAdmissionPanel?: MatExpansionPanel;
  @ViewChild('complianceAdmissionPanel') complianceAdmissionPanel?: MatExpansionPanel;
  @ViewChild('historyAdmissionPanel') historyAdmissionPanel?: MatExpansionPanel;
  @ViewChild('studentFormActionsFooter') studentFormActionsFooter?: ElementRef<HTMLElement>;

  /**
   * Auto cursor focus on mouse enter for all editable textboxes and textareas
   */
  @HostListener('mouseover', ['$event'])
  onMouseOver(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target) return;

    const isEligibleInput = (el: HTMLElement | null): el is HTMLInputElement | HTMLTextAreaElement => {
      if (!el) return false;
      if (el.tagName === 'TEXTAREA') {
        const ta = el as HTMLTextAreaElement;
        return !ta.readOnly && !ta.disabled;
      }
      if (el.tagName === 'INPUT') {
        const inp = el as HTMLInputElement;
        const validTypes = ['text', 'number', 'tel', 'email', 'date', 'search', 'password', ''];
        return validTypes.includes(inp.type) && !inp.readOnly && !inp.disabled;
      }
      return false;
    };

    if (isEligibleInput(target)) {
      if (document.activeElement !== target) {
        target.focus();
      }
      return;
    }

    const formField = target.closest('.mat-mdc-form-field, .mat-form-field');
    if (formField) {
      const input = formField.querySelector('input, textarea') as HTMLElement;
      if (isEligibleInput(input) && document.activeElement !== input) {
        input.focus();
      }
    }
  }

  /**
   * Smoothly scrolls page up to top after save or major actions
   */
  canScrollUp = false;
  canScrollDown = true;
  private boundScrollHandler = () => this.updateScrollIndicators();
  private attachedScrollEl: Element | null = null;

  private attachScrollListener(): void {
    this.attachedScrollEl = document.querySelector('main.main-content');
    this.attachedScrollEl?.addEventListener('scroll', this.boundScrollHandler, { passive: true });
    window.addEventListener('scroll', this.boundScrollHandler, { passive: true });
    setTimeout(() => this.updateScrollIndicators(), 150);
  }

  private detachScrollListener(): void {
    this.attachedScrollEl?.removeEventListener('scroll', this.boundScrollHandler);
    window.removeEventListener('scroll', this.boundScrollHandler);
  }

  private updateScrollIndicators(): void {
    const mainContent = (this.attachedScrollEl || document.querySelector('main.main-content')) as HTMLElement | null;
    const elTop = mainContent ? mainContent.scrollTop : window.scrollY;
    const elMax = mainContent
      ? Math.max(0, mainContent.scrollHeight - mainContent.clientHeight)
      : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const nextUp = elTop > 80;
    const nextDown = elMax > 80 && elTop < (elMax - 40);
    if (nextUp !== this.canScrollUp || nextDown !== this.canScrollDown) {
      this.canScrollUp = nextUp;
      this.canScrollDown = nextDown;
      this.cdr.markForCheck();
    }
  }

  scrollPageToBottom(): void {
    const mainContent = (document.querySelector('main.main-content') || document.querySelector('.main-content') || document.querySelector('mat-sidenav-content')) as HTMLElement | null;
    if (mainContent) {
      mainContent.scrollTo({ top: mainContent.scrollHeight, behavior: 'smooth' });
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  }

  scrollToTop(): void {
    setTimeout(() => {
      const mainContent = document.querySelector('.main-content') || document.querySelector('mat-sidenav-content');
      if (mainContent) {
        mainContent.scrollTo({ top: 0, behavior: 'smooth' });
      }
      const pageTop = document.querySelector('.students-wrapper') || document.querySelector('.page-container');
      if (pageTop) {
        pageTop.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 60);
  }

  // Agentic AI Smart Admission Copilot Properties
  isAiCopilotOpen = false;
  isAiListening = false;
  aiInputText = '';
  aiIsProcessing = false;
  aiParsedResult: AiParsedAdmissionData | null = null;
  aiSpeechLang = 'hi-IN';
  private aiSpeechSub?: Subscription;
  private offerWatchSub?: Subscription;

  // Dynamic Admission Offer & Early Bird State
  admissionOfferAvailableHeads: AdmissionOfferFeeHeadRate[] = [];
  admissionOfferEligibleCampaigns: EligibleAdmissionOffer[] = [];
  customOfferSlabs: Array<{
    slabName: string;
    fromDate: string;
    toDate: string;
    discountMode: 'Percentage' | 'FixedAmount';
    discountValue: number;
  }> = [];

  get hasGeminiKey(): boolean {
    return !!this.aiAdmissionService.getSavedGeminiKey();
  }

  get isAdmissionDialogMode(): boolean {
    return !!this.admissionDialogData?.studentId;
  }

  constructor(
    private coachingService: CoachingService,
    private feesService: FeesService,
    private schoolService: SchoolService,
    private hostelService: HostelService,
    private libraryService: LibraryService,
    private transportService: TransportService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private fb: FormBuilder,
    private router: Router,
    public authService: AuthService,
    private secureRoute: SecureRouteStateService,
    private inventoryService: InventoryService,
    private aiAdmissionService: AiAdmissionAssistantService,
    private customFieldsService: CustomFieldsService,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    @Optional() @Inject(MAT_DIALOG_DATA) public admissionDialogData: StudentAdmissionDialogData | null,
    @Optional() private admissionDialogRef: MatDialogRef<StudentsComponent, boolean> | null
  ) {
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    // Default: Both School and Coaching enrollment are CHECKED by default
    const initSchool = hasSchool;
    const initCoaching = hasCoaching;

    const today = new Date();
    this.maxDob = this.formatDateForInput(today);
    const nextYear = new Date();
    nextYear.setFullYear(today.getFullYear() + 1);
    this.maxDoj = this.formatDateForInput(nextYear);

    this.studentForm = this.fb.group({
      isSchoolStudent: [initSchool],
      isCoachingStudent: [initCoaching],
      isHostelStudent: [false],
      hostelId: [''],
      hostelBedId: [''],
      isLibraryMember: [false],
      libraryCardNumber: [''],
      libraryMembershipType: ['Standard Book Lending'],
      maxLibraryBooks: [2],
      monthlyLibraryFee: [0],
      isTransportStudent: [false],
      transportRouteId: [''],
      transportRouteStopId: [''],
      transportPickupDropType: ['Both'],
      monthlyTransportFare: [0],
      isIssueAdmissionKit: [false],
      kitPaymentStatus: ['AddedToFeeBill'],
      kitPaymentMode: ['Cash'],
      classId: [initSchool ? '' : ''],
      sectionId: [''],
      admissionNumber: [''],
      joiningDate: [
        this.formatDateForInput(new Date()),
        [
          Validators.required,
          (c: AbstractControl): ValidationErrors | null => {
            if (!c.value) return null;
            const d = new Date(c.value);
            if (isNaN(d.getTime())) return { invalidRange: true };
            if (d < new Date('2010-01-01')) return { invalidRange: true };
            const maxD = new Date();
            maxD.setFullYear(maxD.getFullYear() + 1);
            if (d > maxD) return { futureDate: true };
            return null;
          }
        ]
      ],
      schoolRollNumber: [''],
      coachingJoiningDate: [''],
      batchId: ['', initCoaching ? [Validators.required] : []],
      rollNumber: ['', initCoaching ? [Validators.required] : []],
      studentName: ['', Validators.required],
      gender: ['Male'],
      dateOfBirth: [
        '',
        [
          (c: AbstractControl): ValidationErrors | null => {
            if (!c.value) return null;
            const d = new Date(c.value);
            if (isNaN(d.getTime())) return { invalidRange: true };
            const todayDate = new Date();
            if (d > todayDate) return { futureDate: true };
            if (d < new Date('1950-01-01')) return { tooOld: true };
            return null;
          }
        ]
      ],
      motherName: [''],
      bloodGroup: [''],
      parentName: ['', Validators.required],
      parentWhatsAppPhone: [''],
      address: [''],
      country: ['INDIA'],
      state: [''],
      district: [''],
      block: [''],
      cityOrVillage: [''],
      pinCode: [''],
      houseStreet: [''],
      linkSibling: [false],
      siblingRelationship: [''],
      siblingDiscountPercent: [0, [Validators.min(0), Validators.max(100)]],
      siblingDiscountNotes: [''],
      aadhaarNumber: [''],
      penNumber: [''],
      apaarId: [''],
      category: ['General'],
      religion: [''],
      emergencyContactName: [''],
      emergencyContactPhone: [''],
      previousSchoolName: [''],
      previousBoard: [''],
      coachingRollNumber: [''],
      autoGenerateInvoiceOnAdmission: [true],
      admissionInvoiceCoverage: ['JoiningMonth'],
      admissionBillingCycle: [1],
      admissionApplyStrictCutoff: [false],
      offerSelectionMode: ['None'],
      offerCampaignId: [null],
      offerCustomApproach: ['DateRangeWaiver'],
      offerCustomTitle: ['Early Bird Admission Offer'],
      offerCustomFeeHeadId: [null],
      offerCustomDiscountMode: ['Percentage'],
      offerCustomDiscountValue: [100],
      offerCustomDurationScope: ['AdmissionMonthOnly'],
      offerCustomFreeMonthsCount: [2],
      offerCustomFromDate: [this.formatDateForInput(new Date())],
      offerCustomToDate: [this.formatDateForInput(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0))]
    }, {
      validators: [
        (group: AbstractControl): ValidationErrors | null => {
          const dobCtrl = group.get('dateOfBirth');
          const dojCtrl = group.get('joiningDate');
          const dobVal = dobCtrl?.value;
          const dojVal = dojCtrl?.value;
          if (dobVal && dojVal) {
            const dob = new Date(dobVal);
            const doj = new Date(dojVal);
            if (!isNaN(dob.getTime()) && !isNaN(doj.getTime()) && doj <= dob) {
              if (dobCtrl && !dobCtrl.hasError('dojBeforeDob')) {
                dobCtrl.setErrors({ ...(dobCtrl.errors || {}), dojBeforeDob: true });
              }
              if (dojCtrl && !dojCtrl.hasError('dojBeforeDob')) {
                dojCtrl.setErrors({ ...(dojCtrl.errors || {}), dojBeforeDob: true });
              }
              return { dojBeforeDob: true };
            }
          }
          if (dobCtrl?.hasError('dojBeforeDob')) {
            const errors = { ...dobCtrl.errors };
            delete errors['dojBeforeDob'];
            dobCtrl.setErrors(Object.keys(errors).length ? errors : null);
          }
          if (dojCtrl?.hasError('dojBeforeDob')) {
            const errors = { ...dojCtrl.errors };
            delete errors['dojBeforeDob'];
            dojCtrl.setErrors(Object.keys(errors).length ? errors : null);
          }
          return null;
        }
      ]
    });

    this.studentForm.get('joiningDate')?.valueChanges.subscribe((val) => {
      this.studentForm.updateValueAndValidity({ emitEvent: false });
      if (!this.isEditMode && this.showForm && this.studentForm.get('isSchoolStudent')?.value && val) {
        const currentAdm = String(this.studentForm.get('admissionNumber')?.value || '').trim();
        if (!currentAdm || /^(ADM-\d{4}-\d+|[A-Z]{2,8}[-/_]?\d{5,14})$/i.test(currentAdm)) {
          this.generateAdmissionNumber(true);
        }
      }
    });
    this.studentForm.get('dateOfBirth')?.valueChanges.subscribe(() => {
      this.studentForm.updateValueAndValidity({ emitEvent: false });
    });
    this.studentForm.get('isTransportStudent')?.valueChanges.subscribe((enabled) => {
      this.syncTransportValidators(!!enabled);
    });

    this.directoryFilterSub = this.directoryFilterForm.get('admissionYear')?.valueChanges.subscribe(() => {
      this.pageIndex = 0;
      this.loadStudents();
    });
  }

  ngOnInit(): void {
    if (this.authService.isStudentOrParent()) {
      this.router.navigate(['/students/my-profile']);
      return;
    }

    this.loadCustomFields();

    if (this.authService.hasCoachingModule()) {
      this.coachingService.getBatches().subscribe(b => this.batches = b || []);
    }
    if (this.authService.hasSchoolModule()) {
      this.schoolService.getClasses(false).subscribe(c => {
        this.schoolClasses = c || [];
        if (this.isEditMode && this.selectedStudent?.classId) {
          this.formSections = this.schoolClasses.find(cls => cls.id === this.selectedStudent.classId)?.sections || [];
        }
      });
    }
    if (this.authService.hasHostelModule()) {
      this.hostelService.getHostels().subscribe(h => this.hostelsList = h || []);
    }
    if (this.authService.hasLibraryModule()) {
      this.loadLibraryPlans();
    }
    if (this.authService.hasTransportModule()) {
      this.transportService.getRoutes(true).subscribe(r => {
        this.transportRoutes = r || [];
        this.cdr.markForCheck();
      });
    }

    if (!this.authService.hasCoachingModule() && this.authService.hasSchoolModule()) {
      this.selectedStreamFilter = 'school';
    }

    const admissionStudentId = this.admissionDialogData?.studentId;
    if (admissionStudentId) {
      this.showForm = true;
      this.isEditMode = true;
      this.loadStudentAdmissionRecord(admissionStudentId);
    } else {
      try {
        const savedRaw = sessionStorage.getItem('imserp_students_return_state');
        if (savedRaw) {
          const saved = JSON.parse(savedRaw);
          if (saved.searchTerm !== undefined) this.searchTerm = saved.searchTerm;
          if (saved.selectedClassFilter !== undefined) this.selectedClassFilter = saved.selectedClassFilter;
          if (saved.selectedSectionFilter !== undefined) this.selectedSectionFilter = saved.selectedSectionFilter;
          if (saved.selectedBatchFilter !== undefined) this.selectedBatchFilter = saved.selectedBatchFilter;
          if (saved.selectedStatusFilter !== undefined) this.selectedStatusFilter = saved.selectedStatusFilter;
          if (saved.selectedStreamFilter !== undefined) this.selectedStreamFilter = saved.selectedStreamFilter;
          if (typeof saved.pageIndex === 'number') this.pageIndex = saved.pageIndex;
          if (typeof saved.pageSize === 'number') this.pageSize = saved.pageSize;
          if (saved.sortBy) this.sortBy = saved.sortBy;
          if (typeof saved.sortDescending === 'boolean') this.sortDescending = saved.sortDescending;
          sessionStorage.removeItem('imserp_students_return_state');
        }
      } catch { /* ignore storage errors */ }
      this.loadStudents();
    }
    if (!this.isAdmissionDialogMode) {
      this.attachScrollListener();
    }
    this.setupBatchIdWatcher();
    this.setupAdmissionOfferWatcher();
  }

  private setupAdmissionOfferWatcher(): void {
    this.offerWatchSub?.unsubscribe();
    const fields = ['joiningDate', 'classId', 'batchId', 'isSchoolStudent', 'isCoachingStudent'];
    const merged$ = new Subscription();
    let timer: any = null;
    const scheduleFetch = () => {
      if (this.isEditMode || !this.showForm) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => this.refreshEligibleAdmissionOffers(), 220);
    };
    fields.forEach(name => {
      const ctrl = this.studentForm.get(name);
      if (ctrl) merged$.add(ctrl.valueChanges.subscribe(() => scheduleFetch()));
    });
    this.offerWatchSub = merged$;
  }

  refreshEligibleAdmissionOffers(): void {
    if (this.isEditMode) return;
    const v = this.studentForm.value;
    this.feesService.getEligibleAdmissionOffers({
      joiningDate: v.joiningDate || this.formatDateForInput(new Date()),
      branchId: this.authService.selectedBranchId() || null,
      classId: v.classId || null,
      batchId: v.batchId || null,
      isSchoolStudent: !!v.isSchoolStudent,
      isCoachingStudent: !!v.isCoachingStudent
    }).subscribe({
      next: (res) => {
        this.admissionOfferAvailableHeads = res?.availableFeeHeads || [];
        this.admissionOfferEligibleCampaigns = res?.eligibleCampaigns || [];

        const curMode = this.studentForm.get('offerSelectionMode')?.value;
        const curCampId = this.studentForm.get('offerCampaignId')?.value;
        if (curMode === 'Campaign') {
          const stillValid = this.admissionOfferEligibleCampaigns.find(c => c.campaignId === curCampId);
          if (!stillValid) {
            if (this.admissionOfferEligibleCampaigns.length > 0) {
              this.studentForm.patchValue({ offerCampaignId: this.admissionOfferEligibleCampaigns[0].campaignId }, { emitEvent: false });
            } else {
              this.studentForm.patchValue({ offerSelectionMode: 'None', offerCampaignId: null }, { emitEvent: false });
            }
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  setOfferSelectionMode(mode: 'None' | 'Campaign' | 'CustomDesk'): void {
    this.studentForm.patchValue({ offerSelectionMode: mode });
    if (mode === 'Campaign' && !this.studentForm.get('offerCampaignId')?.value && this.admissionOfferEligibleCampaigns.length > 0) {
      this.studentForm.patchValue({ offerCampaignId: this.admissionOfferEligibleCampaigns[0].campaignId });
    }
    if (mode === 'CustomDesk') {
      if (!this.studentForm.get('offerCustomFeeHeadId')?.value && this.admissionOfferAvailableHeads.length > 0) {
        this.autoPickHeadForCustomApproach(this.studentForm.get('offerCustomApproach')?.value || 'DateRangeWaiver');
      }
      if (this.customOfferSlabs.length === 0) {
        this.initDefaultCustomSlabs();
      }
    }
  }

  selectAdmissionCampaign(camp: EligibleAdmissionOffer): void {
    this.studentForm.patchValue({
      offerSelectionMode: 'Campaign',
      offerCampaignId: camp.campaignId || null
    });
  }

  setCustomOfferApproach(approach: AdmissionOfferApproach): void {
    this.studentForm.patchValue({ offerCustomApproach: approach });
    if (approach === 'FirstNMonthsFree') {
      this.studentForm.patchValue({
        offerCustomTitle: 'Admission First Months Fee Free',
        offerCustomDurationScope: 'FirstNMonths',
        offerCustomFreeMonthsCount: Math.max(1, Number(this.studentForm.get('offerCustomFreeMonthsCount')?.value || 2))
      });
    } else if (approach === 'PhaseWiseSlabs') {
      this.studentForm.patchValue({ offerCustomTitle: 'Admission Countdown Phase Offer' });
      if (this.customOfferSlabs.length === 0) this.initDefaultCustomSlabs();
    } else {
      this.studentForm.patchValue({
        offerCustomTitle: 'Early Bird Admission Offer',
        offerCustomDurationScope: 'AdmissionMonthOnly'
      });
    }
    this.autoPickHeadForCustomApproach(approach);
  }

  private autoPickHeadForCustomApproach(approach: AdmissionOfferApproach): void {
    const heads = this.admissionOfferAvailableHeads;
    if (!heads || heads.length === 0) return;
    const match = approach === 'FirstNMonthsFree'
      ? (heads.find(h => /tuition/i.test(h.name) && h.matrixAmount > 0) || heads.find(h => h.frequency === 'Monthly' && h.matrixAmount > 0) || heads[0])
      : (heads.find(h => (/admission/i.test(h.name) || h.frequency === 'OneTime') && h.matrixAmount > 0) || heads.find(h => h.matrixAmount > 0) || heads[0]);
    if (match) {
      this.studentForm.patchValue({ offerCustomFeeHeadId: match.feeHeadId });
    }
  }

  private initDefaultCustomSlabs(): void {
    const dojStr = this.studentForm.get('joiningDate')?.value || this.formatDateForInput(new Date());
    const d0 = new Date(`${dojStr}T00:00:00`);
    const y = d0.getFullYear();
    const m = d0.getMonth();
    const p1Start = this.formatDateForInput(new Date(y, m, 1));
    const p1End = this.formatDateForInput(new Date(y, m + 1, 0));
    const p2Start = this.formatDateForInput(new Date(y, m + 1, 1));
    const p2End = this.formatDateForInput(new Date(y, m + 2, 0));
    const p3Start = this.formatDateForInput(new Date(y, m + 2, 1));
    const p3End = this.formatDateForInput(new Date(y, m + 3, 0));
    this.customOfferSlabs = [
      { slabName: 'Phase 1 (Early Bird)', fromDate: p1Start, toDate: p1End, discountMode: 'Percentage', discountValue: 100 },
      { slabName: 'Phase 2 (Standard)', fromDate: p2Start, toDate: p2End, discountMode: 'Percentage', discountValue: 50 },
      { slabName: 'Phase 3 (Final)', fromDate: p3Start, toDate: p3End, discountMode: 'Percentage', discountValue: 25 }
    ];
  }

  addCustomOfferSlabRow(): void {
    const dojStr = this.studentForm.get('joiningDate')?.value || this.formatDateForInput(new Date());
    const d = new Date(`${dojStr}T00:00:00`);
    this.customOfferSlabs.push({
      slabName: `Phase ${this.customOfferSlabs.length + 1}`,
      fromDate: this.formatDateForInput(new Date(d.getFullYear(), d.getMonth(), 1)),
      toDate: this.formatDateForInput(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
      discountMode: 'Percentage',
      discountValue: 50
    });
  }

  removeCustomOfferSlabRow(idx: number): void {
    if (this.customOfferSlabs.length <= 1) return;
    this.customOfferSlabs.splice(idx, 1);
  }

  updateCustomSlab(idx: number, field: string, value: any): void {
    if (!this.customOfferSlabs[idx]) return;
    (this.customOfferSlabs[idx] as any)[field] = value;
  }

  isCustomSlabMatchedByDoj(sl: { fromDate: string; toDate: string }): boolean {
    const dojStr = this.studentForm.get('joiningDate')?.value;
    if (!dojStr || !sl.fromDate || !sl.toDate) return false;
    return dojStr >= sl.fromDate && dojStr <= sl.toDate;
  }

  getOfferApproachTitle(approach: string): string {
    switch (approach) {
      case 'PhaseWiseSlabs': return 'Phase-Wise Slabs';
      case 'FirstNMonthsFree': return 'First N Months Free';
      default: return 'Date-Range Waiver';
    }
  }

  get admissionOfferLivePreview(): { headline: string; detail: string; estimatedSave: number } | null {
    if (this.isEditMode) return null;
    const mode = this.studentForm.get('offerSelectionMode')?.value;
    if (!mode || mode === 'None') return null;

    if (mode === 'Campaign') {
      const cid = this.studentForm.get('offerCampaignId')?.value;
      const camp = this.admissionOfferEligibleCampaigns.find(c => c.campaignId === cid);
      if (!camp) return null;
      const ruleTxt = camp.matchedRules.map(r => `${r.feeHeadName}: ${r.discountMode === 'Percentage' ? r.discountValue + '%' : '₹' + r.discountValue}`).join(' | ');
      return {
        headline: `Active Campaign: ${camp.title}`,
        detail: `${ruleTxt} — Rest of session follows normal ₹Master automatically.`,
        estimatedSave: camp.totalEstimatedFirstBillSavings
      };
    }

    const v = this.studentForm.value;
    const approach = (v.offerCustomApproach || 'DateRangeWaiver') as AdmissionOfferApproach;
    const headId = v.offerCustomFeeHeadId;
    const headObj = this.admissionOfferAvailableHeads.find(h => h.feeHeadId === headId);
    const headName = headObj?.name || 'All Academic Heads';
    const baseAmt = headObj
      ? headObj.matrixAmount
      : this.admissionOfferAvailableHeads.filter(h => h.frequency === 'Monthly' || h.frequency === 'OneTime').reduce((s, h) => s + h.matrixAmount, 0);

    if (approach === 'PhaseWiseSlabs') {
      const matched = this.customOfferSlabs.find(s => this.isCustomSlabMatchedByDoj(s));
      if (!matched) {
        return {
          headline: `Phase-Wise Offer: No Slab Matches DOJ (${v.joiningDate || 'N/A'})`,
          detail: 'Adjust one of the phase date windows to include the student Admission Date.',
          estimatedSave: 0
        };
      }
      const save = matched.discountMode === 'Percentage'
        ? Math.round(baseAmt * (Math.min(100, Number(matched.discountValue || 0)) / 100))
        : Math.min(Number(matched.discountValue || 0), baseAmt > 0 ? baseAmt : Number(matched.discountValue || 0));
      return {
        headline: `${matched.slabName} Auto-Selected for DOJ ${v.joiningDate}`,
        detail: `${matched.discountMode === 'Percentage' ? matched.discountValue + '% Off' : '₹' + matched.discountValue + ' Off'} on ${headName} • Next months follow normal ₹Master.`,
        estimatedSave: save
      };
    }

    const dMode = v.offerCustomDiscountMode === 'FixedAmount' ? 'FixedAmount' : 'Percentage';
    const dVal = Number(v.offerCustomDiscountValue || 0);
    const save = dMode === 'Percentage'
      ? Math.round(baseAmt * (Math.min(100, dVal) / 100))
      : Math.min(dVal, baseAmt > 0 ? baseAmt : dVal);

    if (approach === 'FirstNMonthsFree') {
      const months = Math.max(1, Number(v.offerCustomFreeMonthsCount || 1));
      return {
        headline: `First ${months} Month(s) Offer on ${headName}`,
        detail: `${dMode === 'Percentage' ? dVal + '% Off' : '₹' + dVal + ' Off'} for ${months} month(s) from admission month; Month ${months + 1} onwards auto-shifts to normal ₹Master.`,
        estimatedSave: save
      };
    }

    return {
      headline: `Date-Range Waiver on ${headName}`,
      detail: `${dMode === 'Percentage' ? dVal + '% Off' : '₹' + dVal + ' Off'} (${v.offerCustomDurationScope || 'AdmissionMonthOnly'}) • Master Fee Matrix stays untouched.`,
      estimatedSave: save
    };
  }

  private resetCustomOfferDefaults(): void {
    const today = new Date();
    const mStart = this.formatDateForInput(new Date(today.getFullYear(), today.getMonth(), 1));
    const mEnd = this.formatDateForInput(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    this.studentForm.patchValue({
      offerSelectionMode: 'None',
      offerCampaignId: null,
      offerCustomApproach: 'DateRangeWaiver',
      offerCustomTitle: 'Early Bird Admission Offer',
      offerCustomFeeHeadId: null,
      offerCustomDiscountMode: 'Percentage',
      offerCustomDiscountValue: 100,
      offerCustomDurationScope: 'AdmissionMonthOnly',
      offerCustomFreeMonthsCount: 2,
      offerCustomFromDate: mStart,
      offerCustomToDate: mEnd
    }, { emitEvent: false });
    this.initDefaultCustomSlabs();
  }

  private buildAdmissionOfferPayload(): AdmissionOfferSelectionPayload | null {
    const v = this.studentForm.value;
    const selMode = v.offerSelectionMode || 'None';
    if (selMode === 'None') return null;

    if (selMode === 'Campaign') {
      if (!v.offerCampaignId) return null;
      return {
        selectionType: 'Campaign',
        campaignId: v.offerCampaignId
      };
    }

    const approach = (v.offerCustomApproach || 'DateRangeWaiver') as AdmissionOfferApproach;
    if (approach === 'PhaseWiseSlabs') {
      return {
        selectionType: 'CustomDesk',
        approachType: 'PhaseWiseSlabs',
        customTitle: v.offerCustomTitle || 'Admission Phase Offer',
        customSlabs: this.customOfferSlabs.map(sl => ({
          slabName: sl.slabName,
          fromDate: `${sl.fromDate}T00:00:00`,
          toDate: `${sl.toDate}T00:00:00`,
          feeHeadId: v.offerCustomFeeHeadId || null,
          discountMode: sl.discountMode,
          discountValue: Number(sl.discountValue || 0),
          durationScope: 'AdmissionMonthOnly',
          freeMonthsCount: 1
        }))
      };
    }

    return {
      selectionType: 'CustomDesk',
      approachType: approach,
      customTitle: v.offerCustomTitle || (approach === 'FirstNMonthsFree' ? 'First N Months Free' : 'Early Bird Offer'),
      feeHeadId: v.offerCustomFeeHeadId || null,
      discountMode: v.offerCustomDiscountMode === 'FixedAmount' ? 'FixedAmount' : 'Percentage',
      discountValue: Number(v.offerCustomDiscountValue || 0),
      offerFromDate: v.offerCustomFromDate ? `${v.offerCustomFromDate}T00:00:00` : null,
      offerToDate: v.offerCustomToDate ? `${v.offerCustomToDate}T00:00:00` : null,
      freeMonthsCount: Number(v.offerCustomFreeMonthsCount || 1),
      durationScope: (approach === 'FirstNMonthsFree' ? 'FirstNMonths' : (v.offerCustomDurationScope || 'AdmissionMonthOnly')) as AdmissionOfferDurationScope
    };
  }

  loadLibraryPlans(): void {
    this.libraryService.getMembershipPlans().subscribe({
      next: (plans) => {
        this.libraryPlans = plans || [];
      },
      error: (err) => console.error('Error loading library membership plans:', err)
    });
  }

  openManagePlansModal(): void {
    const dialogRef = this.dialog.open(ManageLibraryPlansDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      disableClose: false,
      panelClass: 'custom-dialog-container'
    });

    dialogRef.afterClosed().subscribe(() => {
      this.loadLibraryPlans();
    });
  }

  loadCustomFields(): void {
    this.customFieldsService.getCustomFields('Student', false).subscribe({
      next: (defs) => {
        this.customFieldDefinitions = defs || [];
        this.rebuildCustomFieldsForm(this.customFieldsForm?.value || {});
        if (this.isEditMode && this.selectedStudent?.customFieldsJson) {
          this.patchCustomFieldsFromJson(this.selectedStudent.customFieldsJson);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.customFieldDefinitions = [];
        this.cdr.markForCheck();
      }
    });
  }

  private rebuildCustomFieldsForm(existingValues: Record<string, any> = {}): void {
    const group: Record<string, FormControl> = {};
    for (const cf of this.customFieldDefinitions) {
      const defaultVal = cf.dataType === 'Checkbox'
        ? Boolean(existingValues[cf.fieldKey])
        : (existingValues[cf.fieldKey] ?? '');
      const validators = cf.isRequired
        ? (cf.dataType === 'Checkbox' ? [Validators.requiredTrue] : [Validators.required])
        : [];
      group[cf.fieldKey] = new FormControl(defaultVal, validators);
    }
    this.customFieldsForm = this.fb.group(group);
  }

  private patchCustomFieldsFromJson(json?: string | null): void {
    const parsed = this.customFieldsService.parseCustomFieldsJson(json);
    this.rebuildCustomFieldsForm(parsed);
    this.cdr.markForCheck();
  }

  private resetCustomFieldsForm(): void {
    this.rebuildCustomFieldsForm({});
    this.cdr.markForCheck();
  }

  exportStudentsToExcel(): void {
    this.loading = true;
    this.cdr.markForCheck();

    let params = new HttpParams();
    if (this.searchTerm?.trim()) params = params.set('search', this.searchTerm.trim());
    if (this.selectedStreamFilter && this.selectedStreamFilter !== 'all') params = params.set('stream', this.selectedStreamFilter);
    if (this.selectedClassFilter) params = params.set('classId', this.selectedClassFilter);
    if (this.selectedSectionFilter) params = params.set('sectionId', this.selectedSectionFilter);
    if (this.selectedBatchFilter) params = params.set('batchId', this.selectedBatchFilter);
    if (this.selectedStatusFilter && this.selectedStatusFilter !== 'all') params = params.set('status', this.selectedStatusFilter);
    const admYear = this.directoryFilterForm.get('admissionYear')?.value;
    if (admYear) params = params.set('admissionYear', String(admYear));

    this.http.get(`${environment.apiUrl}/students/bulk-import/export-excel`, {
      params,
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        this.loading = false;
        this.cdr.markForCheck();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        const dateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        a.href = url;
        a.download = `Students_Directory_${dateStr}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Export Failed', err?.error?.message || 'Could not export Student Directory to Excel.', 'danger');
      }
    });
  }

  syncSiblingsByPhone(): void {
    this.confirmDialog.confirm(
      'Auto-Link Siblings by Parent Mobile',
      'This will automatically link all active students sharing the same valid 10-digit parent mobile number as siblings (with 0% fee concession by default). You can still edit any student later to set a custom family concession %.',
      'Sync Siblings'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.loading = true;
      this.cdr.markForCheck();

      this.http.post<{ siblingsLinkedCount: number; siblingFamiliesCount: number; message: string }>(
        `${environment.apiUrl}/students/bulk-import/sync-siblings-by-phone`,
        {}
      ).subscribe({
        next: (res) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert(
            'Sibling Auto-Link Complete',
            res?.message || `Linked ${res?.siblingsLinkedCount || 0} sibling pair(s).`,
            'success'
          );
          if ((res?.siblingsLinkedCount || 0) > 0) {
            this.loadStudents();
          }
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert(
            'Sibling Sync Failed',
            err?.error?.message || 'Could not auto-link siblings right now.',
            'danger'
          );
        }
      });
    });
  }

  openClassWiseDirectoryReportDialog(): void {
    this.dialog.open(StudentDirectoryReportDialogComponent, {
      width: '1080px',
      maxWidth: '96vw',
      panelClass: 'custom-dialog-container',
      autoFocus: false,
      data: {
        classes: this.schoolClasses,
        batches: this.batches,
        initialClassId: this.selectedClassFilter || '',
        initialSectionId: this.selectedSectionFilter || '',
        initialStream: this.selectedStreamFilter || 'all',
        initialStatus: this.selectedStatusFilter || 'active',
        initialSearch: this.searchTerm || ''
      }
    });
  }

  openBulkTransportMappingDialog(): void {
    const dialogRef = this.dialog.open(BulkTransportMappingDialogComponent, {
      width: '1380px',
      maxWidth: '98vw',
      maxHeight: '94vh',
      panelClass: 'custom-dialog-container',
      autoFocus: false,
      data: {
        classes: this.schoolClasses,
        initialClassId: this.selectedClassFilter || '',
        initialSectionId: this.selectedSectionFilter || ''
      }
    });

    dialogRef.afterClosed().subscribe((hasChanges) => {
      if (hasChanges) {
        this.loadStudents();
      }
    });
  }

  openBulkDojUpdateDialog(): void {
    const dialogRef = this.dialog.open(BulkDojUpdateDialogComponent, {
      width: '1380px',
      maxWidth: '98vw',
      maxHeight: '94vh',
      panelClass: 'custom-dialog-container',
      autoFocus: false,
      data: {
        classes: this.schoolClasses,
        batches: this.batches,
        initialClassId: this.selectedClassFilter || '',
        initialSectionId: this.selectedSectionFilter || '',
        initialBatchId: this.selectedBatchFilter || ''
      }
    });

    dialogRef.afterClosed().subscribe((hasChanges) => {
      if (hasChanges) {
        this.loadStudents();
      }
    });
  }

  openBulkImportDialog(): void {
    const ref = this.dialog.open(StudentBulkImportDialogComponent, {
      width: '1040px',
      maxWidth: '96vw',
      panelClass: 'custom-dialog-container',
      disableClose: true
    });
    ref.afterClosed().subscribe((imported) => {
      if (imported) {
        this.loadCustomFields();
        if (this.authService.hasSchoolModule()) {
          this.schoolService.getClasses(false).subscribe(c => {
            this.schoolClasses = c || [];
            this.cdr.markForCheck();
          });
        }
        this.loadStudents();
      }
    });
  }

  openManageCustomFields(): void {
    const ref = this.dialog.open(ManageCustomFieldsDialogComponent, {
      width: '780px',
      maxWidth: '96vw',
      panelClass: 'custom-dialog-container',
      data: { entityType: 'Student' }
    });
    ref.afterClosed().subscribe((changed) => {
      if (changed) {
        const currentValues = this.customFieldsForm?.value || {};
        this.customFieldsService.getCustomFields('Student', false).subscribe({
          next: (defs) => {
            this.customFieldDefinitions = defs || [];
            this.rebuildCustomFieldsForm(currentValues);
            this.cdr.markForCheck();
          }
        });
      }
    });
  }

  getVisibleCustomFieldEntries(student: any): Array<{ key: string; label: string; value: string }> {
    const out: Array<{ key: string; label: string; value: string }> = [];
    const parsed = student?.customFieldsJson
      ? this.customFieldsService.parseCustomFieldsJson(student.customFieldsJson)
      : {};
    let hasPermanentAddressBadge = false;

    for (const cf of this.customFieldDefinitions) {
      if (!cf.showInTable) continue;
      const val = parsed[cf.fieldKey];
      const isPermAddr = cf.fieldLabel?.toLowerCase().includes('permanent address') || cf.fieldKey?.toLowerCase() === 'permanent_address';
      if (isPermAddr) {
        const resolved = (student?.address && String(student.address).trim()) || (val !== undefined && val !== null ? String(val).trim() : '');
        if (resolved) {
          out.push({ key: cf.fieldKey, label: cf.fieldLabel, value: resolved });
          hasPermanentAddressBadge = true;
        }
        continue;
      }
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        out.push({
          key: cf.fieldKey,
          label: cf.fieldLabel,
          value: typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val)
        });
      }
    }

    if (!hasPermanentAddressBadge && student?.address && String(student.address).trim() !== '') {
      out.push({
        key: '__permanent_address',
        label: 'Permanent Address',
        value: String(student.address).trim()
      });
    }
    return out;
  }

  ngOnDestroy(): void {
    this.batchIdSub?.unsubscribe();
    this.phoneSub?.unsubscribe();
    this.admNumberSub?.unsubscribe();
    this.studentNameSub?.unsubscribe();
    this.directoryFilterSub?.unsubscribe();
    this.aiSpeechSub?.unsubscribe();
    this.offerWatchSub?.unsubscribe();
    this.aiAdmissionService.stopListening();
    this.detachScrollListener();
  }

  // --- Agentic AI Smart Admission Copilot Methods ---
  toggleAiCopilot(): void {
    this.isAiCopilotOpen = !this.isAiCopilotOpen;
    if (!this.isAiCopilotOpen) {
      this.aiInputText = '';
      this.aiParsedResult = null;
      this.aiAdmissionService.stopListening();
      this.isAiListening = false;
    }
  }

  onAiInputTextInput(): void {
    if (!this.aiInputText?.trim() && this.isAiListening) {
      this.aiAdmissionService.restartListening(this.aiSpeechLang);
    }
  }

  toggleAiSpeechLang(): void {
    this.aiSpeechLang = this.aiSpeechLang === 'hi-IN' ? 'en-IN' : 'hi-IN';
    if (this.isAiListening) {
      this.aiAdmissionService.restartWithLanguage(this.aiSpeechLang);
    }
  }

  toggleAiSpeech(): void {
    if (!this.aiAdmissionService.isSpeechSupported()) {
      this.confirmDialog.alert(
        'Speech Recognition Unavailable',
        'Aapka browser native Speech Recognition support nahi karta. Behtar anubhav ke liye Google Chrome ya Microsoft Edge browser use karein, ya neeche prompt box me text type/paste karein.',
        'warning'
      );
      return;
    }

    if (this.isAiListening) {
      this.aiAdmissionService.stopListening();
      this.isAiListening = false;
    } else {
      this.isAiListening = true;
      this.aiAdmissionService.startListening(this.aiSpeechLang);
      if (!this.aiSpeechSub) {
        this.aiSpeechSub = this.aiAdmissionService.getSpeechTranscript().subscribe(transcript => {
          this.aiInputText = transcript;
          this.cdr.markForCheck();
        });
        this.aiAdmissionService.getSpeechStatus().subscribe(status => {
          if (status === 'started') {
            this.isAiListening = true;
          } else if (status === 'stopped' || status === 'error') {
            this.isAiListening = false;
          }
          this.cdr.markForCheck();
        });
      }
    }
  }

  clearAiInput(): void {
    this.aiInputText = '';
    this.aiParsedResult = null;
    if (this.isAiListening) {
      this.toggleAiSpeech();
    }
  }

  async parseAndAutoFillForm(): Promise<void> {
    if (!this.aiInputText?.trim()) return;

    this.aiIsProcessing = true;
    try {
      const parsed = await this.aiAdmissionService.parseAdmissionInput(
        this.aiInputText,
        this.schoolClasses,
        this.formSections,
        this.batches
      );

      this.aiParsedResult = parsed;

      // 1. Streams (strictly gated by licensed modules)
      const hasSchool = this.authService.hasSchoolModule();
      const hasCoaching = this.authService.hasCoachingModule();
      const schoolOpt = hasSchool ? (parsed.isSchoolStudent ?? this.studentForm.value.isSchoolStudent) : false;
      const coachingOpt = hasCoaching ? (parsed.isCoachingStudent ?? this.studentForm.value.isCoachingStudent) : false;

      this.studentForm.patchValue({
        isSchoolStudent: schoolOpt,
        isCoachingStudent: coachingOpt,
        isHostelStudent: parsed.isHostelStudent ?? false,
        isLibraryMember: parsed.isLibraryMember ?? false,
        isTransportStudent: parsed.isTransportStudent ?? false
      });
      this.onStreamCheckChanged();

      // 2. Class & Section
      if (parsed.classId) {
        this.studentForm.get('classId')?.setValue(parsed.classId);
        this.onClassSelectionChange(parsed.classId);

        // If specific section matched
        if (parsed.sectionId) {
          this.studentForm.get('sectionId')?.setValue(parsed.sectionId);
        } else if (parsed.sectionName && this.formSections.length > 0) {
          const matchedSec = this.formSections.find(s => ((s.name || (s as any).sectionName) || '').toUpperCase() === parsed.sectionName?.toUpperCase());
          if (matchedSec) {
            this.studentForm.get('sectionId')?.setValue(matchedSec.id);
          }
        }
      }

      // 3. Coaching Batch & Fee
      if (coachingOpt && parsed.batchId) {
        this.studentForm.get('batchId')?.setValue(parsed.batchId);
        if (parsed.customMonthlyFee) {
          this.studentForm.get('monthlyTuitionFee')?.setValue(parsed.customMonthlyFee);
        }
      } else if (!coachingOpt) {
        this.studentForm.get('batchId')?.setValue('');
        this.studentForm.get('batchId')?.clearValidators();
        this.studentForm.get('batchId')?.updateValueAndValidity();
        this.studentForm.get('rollNumber')?.setValue('');
        this.studentForm.get('rollNumber')?.clearValidators();
        this.studentForm.get('rollNumber')?.updateValueAndValidity();
      }

      // 4. Personal Information
      const patchData: any = {};
      if (parsed.studentName) patchData.studentName = parsed.studentName;
      if (parsed.parentName) patchData.parentName = parsed.parentName;
      if (parsed.motherName) patchData.motherName = parsed.motherName;
      if (parsed.parentWhatsAppPhone) {
        let phoneDigits = parsed.parentWhatsAppPhone.replace(/\D/g, '');
        if (phoneDigits.length === 12 && phoneDigits.startsWith('91')) phoneDigits = phoneDigits.substring(2);
        if (phoneDigits.length > 10) phoneDigits = phoneDigits.substring(0, 10);
        let formattedPhone = phoneDigits;
        if (phoneDigits.length > 5) {
          formattedPhone = `${phoneDigits.substring(0, 5)} ${phoneDigits.substring(5)}`;
        }
        patchData.parentWhatsAppPhone = formattedPhone;
        this.validatePhoneNumber(phoneDigits);
      }
      if (parsed.gender) patchData.gender = parsed.gender;
      if (parsed.dateOfBirth) patchData.dateOfBirth = parsed.dateOfBirth;
      if (parsed.address) patchData.address = parsed.address;
      if (parsed.category) patchData.category = parsed.category;
      if (parsed.bloodGroup) patchData.bloodGroup = parsed.bloodGroup;
      if (parsed.aadhaarNumber) patchData.aadhaarNumber = parsed.aadhaarNumber;
      if (coachingOpt && !schoolOpt) {
        const coachDate = parsed.coachingJoiningDate || parsed.joiningDate;
        if (coachDate) {
          patchData.joiningDate = coachDate;
          this.studentForm.get('joiningDate')?.setValue(coachDate);
        }
      } else {
        if (parsed.joiningDate) {
          patchData.joiningDate = parsed.joiningDate;
          this.studentForm.get('joiningDate')?.setValue(parsed.joiningDate);
        }
        if (coachingOpt && parsed.coachingJoiningDate) {
          patchData.coachingJoiningDate = parsed.coachingJoiningDate;
          this.studentForm.get('coachingJoiningDate')?.setValue(parsed.coachingJoiningDate);
        } else if (!coachingOpt) {
          patchData.coachingJoiningDate = '';
          this.studentForm.get('coachingJoiningDate')?.setValue('');
        }
      }

      this.studentForm.patchValue(patchData);

      // 5. Expand ALL panels so user sees all fields open
      setTimeout(() => {
        this.schoolAdmissionPanel?.open();
        if (this.authService.hasCoachingModule()) {
          this.coachingAdmissionPanel?.open();
        }
        this.hostelAdmissionPanel?.open();
        this.transportAdmissionPanel?.open();
        this.libraryAdmissionPanel?.open();
        this.personalAdmissionPanel?.open();
        this.complianceAdmissionPanel?.open();
        this.historyAdmissionPanel?.open();
      }, 100);

    } catch (err: any) {
      console.error('AI Parse error:', err);
      this.confirmDialog.alert('AI Processing Error', 'Form fill karte waqt koi samasya aayi: ' + (err?.message || err), 'danger');
    } finally {
      this.aiIsProcessing = false;
      if (this.isAiListening) {
        this.toggleAiSpeech();
      }
    }
  }

  openGeminiKeyModal(): void {
    const currentKey = this.aiAdmissionService.getSavedGeminiKey();
    const promptMsg = currentKey
      ? `Aapki Google Gemini API Key pehle se saved hai.\nNayi key daalni hai toh yahan paste karein, ya hatane ke liye blank chhod kar OK dabayein:`
      : `Google Gemini 2.0 Flash 100% FREE API Key paste karein (Optional):\n(Aap ise https://aistudio.google.com/app/apikey se muft le sakte hain).\nAgar nahi hai toh Cancel karein, inbuilt AI bina kisi key ke free chalega!`;

    const input = window.prompt(promptMsg, currentKey);
    if (input !== null) {
      this.aiAdmissionService.saveGeminiKey(input.trim());
      if (input.trim()) {
        this.confirmDialog.alert('Gemini Flash Active', 'Aapki Google Gemini 2.0 Flash API Key successfully save ho gayi hai! Ab AI aur bhi smart tareeqe se form bharega.', 'info');
      } else {
        this.confirmDialog.alert('Key Removed', 'Gemini Key hata di gayi hai. Inbuilt free AI engine active hai.', 'info');
      }
    }
  }

  onStreamCheckChanged(): void {
    const isSchool = this.studentForm.get('isSchoolStudent')?.value;
    const isCoaching = this.studentForm.get('isCoachingStudent')?.value;
    const batchCtrl = this.studentForm.get('batchId');
    const rollCtrl = this.studentForm.get('rollNumber');
    const classCtrl = this.studentForm.get('classId');

    if (isCoaching) {
      batchCtrl?.setValidators([Validators.required]);
      rollCtrl?.setValidators([Validators.required]);
      if (isSchool && !this.studentForm.get('coachingJoiningDate')?.value) {
        this.studentForm.patchValue({ coachingJoiningDate: this.formatDateForInput(new Date()) });
      }
    } else {
      batchCtrl?.clearValidators();
      rollCtrl?.clearValidators();
      batchCtrl?.setValue('');
      rollCtrl?.setValue('');
      this.studentForm.patchValue({ coachingJoiningDate: '' });
    }
    batchCtrl?.updateValueAndValidity();
    rollCtrl?.updateValueAndValidity();

    if (isSchool || isCoaching) {
      classCtrl?.setValidators([Validators.required]);
    } else {
      classCtrl?.clearValidators();
      classCtrl?.setValue('');
    }
    if (!isSchool) {
      this.studentForm.get('sectionId')?.setValue('');
      this.studentForm.get('admissionNumber')?.setValue('', { emitEvent: false });
      this.studentForm.get('schoolRollNumber')?.setValue('', { emitEvent: false });
      this.formSections = [];
    }
    classCtrl?.updateValueAndValidity();
  }

  onClassSelectionChange(classId: string): void {
    const selected = this.schoolClasses.find(c => (c.id || '').toLowerCase() === (classId || '').toLowerCase());
    this.formSections = selected?.sections || [];
    const firstSection = this.formSections.length > 0 ? this.formSections[0] : null;
    if (this.studentForm.value.isSchoolStudent) {
      this.studentForm.get('sectionId')?.setValue(firstSection ? firstSection.id : '');
    }

    if (this.studentForm.value.isCoachingStudent) {
      const currentBatchId = this.studentForm.get('batchId')?.value;
      if (currentBatchId) {
        const currentBatch = this.batches.find(b => b.id === currentBatchId);
        const className = (selected?.name || '').toLowerCase();
        const matchesCurrent = currentBatch && this.batchMatchesClass(currentBatch, classId, className);
        if (!matchesCurrent) {
          const firstMatching = this.batches.find(b => this.batchMatchesClass(b, classId, className));
          if (firstMatching) {
            this.studentForm.get('batchId')?.setValue(firstMatching.id);
          } else {
            this.studentForm.get('batchId')?.setValue('');
            this.studentForm.get('rollNumber')?.setValue('');
          }
        }
      }
    }

    if (!this.isEditMode && classId && this.studentForm.value.isSchoolStudent) {
      // Auto-generate Admission/SR Number if not manually filled
      if (!this.studentForm.get('admissionNumber')?.value) {
        this.generateAdmissionNumber();
      }
      // Auto-generate School Roll Number if not manually filled
      if (!this.studentForm.get('schoolRollNumber')?.value) {
        this.generateSchoolRollNumber();
      }
    }
  }

  generateAdmissionNumber(force: boolean = false): void {
    if (!this.isEditMode || force) {
      const dojVal = this.studentForm.get('joiningDate')?.value;
      let year: number | undefined;
      let joiningDateStr: string | undefined;
      if (dojVal) {
        const d = new Date(dojVal);
        if (!isNaN(d.getTime())) {
          year = d.getFullYear();
          joiningDateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
      }
      this.coachingService.getNextAdmissionNumber(year, joiningDateStr).subscribe({
        next: (res) => this.studentForm.get('admissionNumber')?.setValue(res.admissionNumber),
        error: () => { }
      });
    }
  }

  generateSchoolRollNumber(force: boolean = false): void {
    const classId = this.studentForm.get('classId')?.value;
    if (classId && (!this.isEditMode || force)) {
      this.coachingService.getNextSchoolRollNumber(classId).subscribe({
        next: (res) => this.studentForm.get('schoolRollNumber')?.setValue(res.schoolRollNumber),
        error: () => { }
      });
    }
  }

  autoGenerateSchoolRollNumber(classId: string): void {
    this.generateSchoolRollNumber();
  }

  onHostelCheckChanged(): void {
    const isHostel = this.studentForm.get('isHostelStudent')?.value;
    if (isHostel) {
      if (this.hostelsList.length === 0) {
        this.hostelService.getHostels().subscribe(h => {
          this.hostelsList = h || [];
          if (this.hostelsList.length > 0) {
            this.studentForm.patchValue({ hostelId: this.hostelsList[0].id });
            this.onHostelBuildingChange(this.hostelsList[0].id);
          }
        });
      } else if (!this.studentForm.get('hostelId')?.value && this.hostelsList.length > 0) {
        this.studentForm.patchValue({ hostelId: this.hostelsList[0].id });
        this.onHostelBuildingChange(this.hostelsList[0].id);
      }
    } else {
      this.studentForm.patchValue({ hostelId: '', hostelBedId: '' });
      this.availableBedsList = [];
      this.selectedBedRent = null;
    }
  }

  onHostelBuildingChange(hostelId: string): void {
    if (!hostelId) {
      this.availableBedsList = [];
      this.selectedBedRent = null;
      return;
    }
    this.hostelService.getAvailableBeds(hostelId).subscribe(beds => {
      this.availableBedsList = beds || [];
      if (this.availableBedsList.length > 0) {
        this.studentForm.patchValue({ hostelBedId: this.availableBedsList[0].id });
        this.selectedBedRent = this.availableBedsList[0].monthlyRent;
      } else {
        this.studentForm.patchValue({ hostelBedId: '' });
        this.selectedBedRent = null;
      }
    });
  }

  onBedSelectionChange(bedId: string): void {
    const bed = this.availableBedsList.find(b => b.id === bedId);
    this.selectedBedRent = bed ? bed.monthlyRent : null;
  }

  onLibraryCheckChanged(): void {
    const isLib = this.studentForm.get('isLibraryMember')?.value;
    if (isLib) {
      if (!this.studentForm.get('libraryCardNumber')?.value) {
        this.autoGenerateLibraryCard();
      }
      const currentType = this.studentForm.get('libraryMembershipType')?.value;
      if (this.libraryPlans && this.libraryPlans.length > 0) {
        let matched = this.libraryPlans.find(p => p.planName === currentType);
        if (!matched) {
          matched = this.libraryPlans[0];
        }
        this.studentForm.patchValue({
          libraryMembershipType: matched.planName,
          maxLibraryBooks: matched.maxBooks || 2,
          monthlyLibraryFee: matched.monthlyFee ?? 0
        });
      } else {
        if (!this.studentForm.get('maxLibraryBooks')?.value) {
          this.studentForm.patchValue({ maxLibraryBooks: 2 });
        }
        if (!this.studentForm.get('libraryMembershipType')?.value) {
          this.studentForm.patchValue({ libraryMembershipType: 'Standard Book Lending' });
        }
        if (this.studentForm.get('monthlyLibraryFee')?.value === null || this.studentForm.get('monthlyLibraryFee')?.value === undefined) {
          this.studentForm.patchValue({ monthlyLibraryFee: 0 });
        }
      }
    }
  }

  onLibraryPlanSelectionChange(selectedPlanName: string): void {
    const plan = this.libraryPlans.find(p => p.planName === selectedPlanName);
    if (plan) {
      this.studentForm.patchValue({
        monthlyLibraryFee: plan.monthlyFee,
        maxLibraryBooks: plan.maxBooks || 2
      });
    }
  }

  autoGenerateLibraryCard(): void {
    const year = new Date().getFullYear();
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.studentForm.patchValue({ libraryCardNumber: `LIB-${year}-${rand}` });
  }

  // ── Transport Module Helpers ─────────────────────────────
  private syncTransportValidators(enabled: boolean): void {
    const routeCtrl = this.studentForm?.get('transportRouteId');
    const stopCtrl = this.studentForm?.get('transportRouteStopId');
    if (!routeCtrl || !stopCtrl) return;
    if (enabled) {
      routeCtrl.setValidators([Validators.required]);
      stopCtrl.setValidators([Validators.required]);
    } else {
      routeCtrl.clearValidators();
      stopCtrl.clearValidators();
    }
    routeCtrl.updateValueAndValidity({ emitEvent: false });
    stopCtrl.updateValueAndValidity({ emitEvent: false });
  }

  private applyStopLocationToFormattedAddress(stop?: TransportRouteStopDto | null): void {
    const addrCtrl = this.studentForm?.get('address');
    if (!addrCtrl) return;
    let currentAddr = (addrCtrl.value || '').toString().trim().toUpperCase();

    if (this.lastAutoStopAddressToken) {
      const prev = this.lastAutoStopAddressToken.toUpperCase();
      if (currentAddr === prev) {
        currentAddr = '';
      } else if (currentAddr.startsWith(prev + ', ')) {
        currentAddr = currentAddr.slice(prev.length + 2).trim();
      }
      this.lastAutoStopAddressToken = '';
    }

    if (!stop) {
      if (addrCtrl.value !== currentAddr) {
        addrCtrl.setValue(currentAddr);
        addrCtrl.markAsDirty();
      }
      return;
    }

    const stopLocation = [stop.stopName, stop.landmark]
      .map(x => (x || '').trim())
      .filter(Boolean)
      .join(', ')
      .toUpperCase();
    if (!stopLocation) return;

    const nextAddr = currentAddr
      ? (currentAddr.includes(stopLocation) ? currentAddr : `${stopLocation}, ${currentAddr}`)
      : stopLocation;

    addrCtrl.setValue(nextAddr);
    addrCtrl.markAsDirty();
    this.lastAutoStopAddressToken = stopLocation;
  }

  onTransportCheckChanged(): void {
    const isTransport = !!this.studentForm.get('isTransportStudent')?.value;
    this.syncTransportValidators(isTransport);
    if (isTransport) {
      if (this.transportRoutes.length === 0) {
        this.transportService.getRoutes(true).subscribe(r => {
          this.transportRoutes = r || [];
          // Auto-select first route if only one
          if (this.transportRoutes.length === 1) {
            const firstRoute = this.transportRoutes[0];
            this.studentForm.patchValue({ transportRouteId: firstRoute.id });
            this.onTransportRouteChange(firstRoute.id);
          }
        });
      }
    } else {
      this.transportStops = [];
      this.selectedTransportFare = null;
      this.applyStopLocationToFormattedAddress(null);
      this.studentForm.patchValue({
        transportRouteId: '',
        transportRouteStopId: '',
        transportPickupDropType: 'Both',
        monthlyTransportFare: 0
      });
    }
  }

  onTransportRouteChange(routeId: string): void {
    if (!routeId) {
      this.transportStops = [];
      this.selectedTransportFare = null;
      this.applyStopLocationToFormattedAddress(null);
      this.studentForm.patchValue({ transportRouteStopId: '', monthlyTransportFare: 0 });
      return;
    }
    // Use stops from the already-loaded route (if includeStops=true was used)
    const route = this.transportRoutes.find(r => r.id === routeId);
    if (route?.stops && route.stops.length > 0) {
      this.transportStops = route.stops.filter(s => s.isActive);
      this.applyStopLocationToFormattedAddress(null);
      this.studentForm.patchValue({ transportRouteStopId: '' });
      this.selectedTransportFare = null;
    } else {
      // Fallback: load stops from API
      this.transportService.getStops(routeId).subscribe(stops => {
        this.transportStops = (stops || []).filter(s => s.isActive);
        this.applyStopLocationToFormattedAddress(null);
        this.studentForm.patchValue({ transportRouteStopId: '' });
        this.selectedTransportFare = null;
      });
    }
  }

  private scrollToFormActions(): void {
    setTimeout(() => {
      this.studentFormActionsFooter?.nativeElement?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 150);
  }

  onTransportStopChange(stopId: string): void {
    const stop = this.transportStops.find(s => (s.id || '').toLowerCase() === (stopId || '').toLowerCase());
    if (stop) {
      const fare = Number(stop.monthlyFare ?? 0);
      this.selectedTransportFare = fare;
      this.studentForm.patchValue({ monthlyTransportFare: fare });
      this.applyStopLocationToFormattedAddress(stop);
      this.cdr.markForCheck();
      this.scrollToFormActions();
    } else {
      this.selectedTransportFare = null;
      this.applyStopLocationToFormattedAddress(null);
      this.studentForm.patchValue({ monthlyTransportFare: 0 });
      this.cdr.markForCheck();
    }
  }

  onTransportPickupDropTypeChange(): void {
    const currentFare = Number(this.studentForm.value.monthlyTransportFare || 0);
    const stopId = this.studentForm.value.transportRouteStopId;
    if (currentFare <= 0 && stopId) {
      const stop = this.transportStops.find(s => (s.id || '').toLowerCase() === (stopId || '').toLowerCase());
      if (stop) {
        const fare = Number(stop.monthlyFare ?? 0);
        this.selectedTransportFare = fare;
        this.studentForm.patchValue({ monthlyTransportFare: fare });
        this.cdr.markForCheck();
      }
    }
    this.scrollToFormActions();
  }

  openQuickAddStopDialog(): void {
    const routeId = this.studentForm.value.transportRouteId;
    if (!routeId) {
      this.confirmDialog.alert('Select Route First', 'Please select a Transport Route before adding a new stop.');
      return;
    }

    const route = this.transportRoutes.find(r => r.id === routeId);
    const routeLabel = route ? `${route.routeCode} — ${route.routeName}` : 'Selected Route';
    const nextOrder = (this.transportStops?.length || 0) + 1;

    const dialogRef = this.dialog.open(QuickAddTransportStopDialogComponent, {
      width: '520px',
      maxWidth: '95vw',
      data: { routeId, routeLabel, nextOrder }
    });

    dialogRef.afterClosed().subscribe((createdStop: TransportRouteStopDto | undefined) => {
      if (!createdStop) return;
      this.transportStops = [...this.transportStops, createdStop];
      if (route) {
        route.stops = [...(route.stops || []), createdStop];
      }
      this.selectedTransportFare = createdStop.monthlyFare;
      this.studentForm.patchValue({
        transportRouteStopId: createdStop.id,
        monthlyTransportFare: createdStop.monthlyFare
      });
      this.applyStopLocationToFormattedAddress(createdStop);
      this.cdr.markForCheck();
      this.scrollToFormActions();
    });
  }

  openQuickClassSectionCrud(initialTab: 'class' | 'section'): void {
    const currentClassId = this.studentForm.get('classId')?.value || '';
    const currentSectionId = this.studentForm.get('sectionId')?.value || '';

    const dialogRef = this.dialog.open(QuickClassSectionCrudDialogComponent, {
      width: '780px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'animated-master-crud-panel',
      autoFocus: false,
      data: {
        initialTab,
        selectedClassId: currentClassId,
        selectedSectionId: currentSectionId
      }
    });

    dialogRef.afterClosed().subscribe((result: QuickClassSectionCrudDialogResult | undefined) => {
      if (!result) return;
      if (Array.isArray(result.updatedClasses)) {
        this.schoolClasses = result.updatedClasses;
      }
      const nextClassId = result.selectedClassId || currentClassId;
      if (nextClassId) {
        this.studentForm.get('classId')?.setValue(nextClassId);
        this.onClassSelectionChange(nextClassId);
        if (result.selectedSectionId && this.formSections.some(s => s.id === result.selectedSectionId)) {
          this.studentForm.get('sectionId')?.setValue(result.selectedSectionId);
        }
      } else {
        this.studentForm.patchValue({ classId: '', sectionId: '' });
        this.formSections = [];
      }
      this.cdr.markForCheck();
    });
  }

  openQuickAddRouteDialog(): void {
    const dialogRef = this.dialog.open(QuickAddTransportRouteDialogComponent, {
      width: '620px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      autoFocus: false
    });

    dialogRef.afterClosed().subscribe((createdRoute: TransportRouteDto | undefined) => {
      if (!createdRoute) return;
      this.transportRoutes = [createdRoute, ...this.transportRoutes.filter(r => r.id !== createdRoute.id)];
      this.transportStops = [];
      this.selectedTransportFare = null;
      this.studentForm.patchValue({
        transportRouteId: createdRoute.id,
        transportRouteStopId: '',
        monthlyTransportFare: 0
      });
      this.cdr.markForCheck();
    });
  }

  // ── Inventory Admission Kit Helpers ──────────────────────
  onKitCheckChanged(): void {
    const isKit = this.studentForm.get('isIssueAdmissionKit')?.value;
    if (isKit && this.availableInventoryItems.length === 0) {
      this.loadInventoryItems();
    }
  }

  loadInventoryItems(): void {
    const branchId = this.authService.selectedBranchId() || undefined;
    this.inventoryService.getItems({ activeOnly: true, branchId }).subscribe({
      next: (items) => {
        this.availableInventoryItems = items || [];
      },
      error: () => {}
    });
  }

  addSelectedKitItem(): void {
    if (!this.selectedKitItemId) return;
    const item = this.availableInventoryItems.find(i => i.id === this.selectedKitItemId);
    if (!item) return;

    const existing = this.admissionKitRows.find(r => r.itemId === item.id);
    if (existing) {
      if (existing.quantity < item.currentStock) {
        existing.quantity += 1;
      }
    } else {
      this.admissionKitRows.push({
        itemId: item.id,
        itemName: item.itemName,
        itemCode: item.itemCode,
        quantity: 1,
        unitPrice: item.sellingPrice || 0,
        maxStock: item.currentStock
      });
    }
    this.selectedKitItemId = '';
    this.recalculateKitTotal();
  }

  removeKitItem(idx: number): void {
    this.admissionKitRows.splice(idx, 1);
    this.recalculateKitTotal();
  }

  recalculateKitTotal(): void {
    this.totalKitPayable = this.admissionKitRows.reduce((sum, r) => sum + (r.quantity * r.unitPrice), 0);
  }

  // ── Sibling & Parent Smart Match Helpers ─────────────────

  get isParentNameMatching(): boolean {
    if (!this.siblingInfo || !this.siblingInfo.parentName) return true;
    const currentParent = (this.studentForm?.get('parentName')?.value || '').trim().toLowerCase();
    const linkedParent = (this.siblingInfo.parentName || '').trim().toLowerCase();
    if (!currentParent) return true;
    return currentParent === linkedParent;
  }

  get currentEnteredParentName(): string {
    return (this.studentForm?.get('parentName')?.value || '').trim();
  }

  useLinkedParentName(): void {
    if (this.siblingInfo?.parentName) {
      const parentCtrl = this.studentForm?.get('parentName');
      if (parentCtrl) {
        parentCtrl.setValue(this.siblingInfo.parentName);
        parentCtrl.markAsDirty();
      }
    }
  }

  useLinkedAddress(): void {
    if (this.siblingInfo?.address) {
      const addrCtrl = this.studentForm?.get('address');
      if (addrCtrl) {
        addrCtrl.setValue(this.siblingInfo.address);
        addrCtrl.markAsDirty();
      }
    }
  }

  /** Pre-fills sibling link controls from the phone-check response (all values come from the DB). */
  private applySiblingLinkDefaults(res: {
    studentId?: string | null;
    gender?: string | null;
    isAlreadyLinked?: boolean;
    existingFamilyDiscountPercent?: number;
    linkedDiscountPercent?: number | null;
    linkedRelationship?: string | null;
    linkedNotes?: string | null;
  }): void {
    if (!res.studentId) {
      this.resetSiblingLinkControls();
      return;
    }
    const g = (res.gender || '').toLowerCase();
    const derivedRel = g.startsWith('f') ? 'Sister' : g.startsWith('m') ? 'Brother' : this.siblingRelationshipOptions[0];
    const shouldLink = this.isEditMode ? !!res.isAlreadyLinked : true;
    const discount = res.isAlreadyLinked
      ? (res.linkedDiscountPercent ?? 0)
      : (this.isEditMode ? 0 : (res.existingFamilyDiscountPercent ?? 0));

    this.studentForm.patchValue({
      linkSibling: shouldLink,
      siblingRelationship: res.linkedRelationship || derivedRel,
      siblingDiscountPercent: discount,
      siblingDiscountNotes: res.linkedNotes || ''
    }, { emitEvent: false });
  }

  private resetSiblingLinkControls(): void {
    this.studentForm?.patchValue({
      linkSibling: false,
      siblingRelationship: '',
      siblingDiscountPercent: 0,
      siblingDiscountNotes: ''
    }, { emitEvent: false });
  }

  private formatExistingStudentLocation(info: {
    className?: string | null;
    sectionName?: string | null;
    batchName?: string | null;
    branchName?: string | null;
    admissionNumber?: string | null;
    isActive?: boolean;
    isSuspended?: boolean;
  }, includeAdm: boolean): { locText: string; statusTag: string } {
    const parts: string[] = [];
    if (this.authService.hasSchoolModule() && info.className) {
      parts.push(info.sectionName ? `${info.className} - ${info.sectionName}` : info.className);
    }
    if (this.authService.hasCoachingModule() && info.batchName) {
      parts.push(`Batch: ${info.batchName}`);
    }
    if (info.branchName) {
      parts.push(info.branchName);
    }
    if (includeAdm && info.admissionNumber) {
      parts.push(`Adm: ${info.admissionNumber}`);
    }
    const locText = parts.length > 0 ? parts.join(' • ') : 'this institute';
    const statusTag = info.isSuspended ? ' [Suspended]' : (info.isActive === false ? ' [Left / Inactive]' : '');
    return { locText, statusTag };
  }

  private buildDuplicateStudentError(info: {
    studentName?: string | null;
    className?: string | null;
    sectionName?: string | null;
    batchName?: string | null;
    branchName?: string | null;
    admissionNumber?: string | null;
    isActive?: boolean;
    isSuspended?: boolean;
  }): string {
    const { locText, statusTag } = this.formatExistingStudentLocation(info, true);
    return `Duplicate Entry: "${info.studentName}" is already registered in ${locText}${statusTag}. Enter a different student name to add as a Sibling.`;
  }

  private applyPhoneCheckResponse(res: any, control: AbstractControl, currentName: string): void {
    const matches: any[] = res?.allSiblings || [];
    const cleanName = (currentName || '').trim().toLowerCase();
    const matchedSame = cleanName
      ? matches.find((m: any) => (m.studentName || '').trim().toLowerCase() === cleanName)
      : null;

    if (res?.isFound) {
      if (matchedSame || (!matches.length && res.isDuplicate)) {
        const dupSource = matchedSame || res;
        this.phoneDuplicateError = this.buildDuplicateStudentError(dupSource);
        this.siblingInfo = null;
        this.resetSiblingLinkControls();
        control.setErrors({ ...control.errors, duplicate: true });
        control.markAsTouched();
      } else {
        this.phoneDuplicateError = '';
        const primary = res.studentId ? res : (matches[0] || res);
        this.siblingInfo = {
          studentId: primary.studentId,
          studentName: primary.studentName,
          parentName: res.parentName,
          motherName: res.motherName,
          address: res.address,
          gender: primary.gender,
          admissionNumber: primary.admissionNumber,
          isActive: primary.isActive,
          isSuspended: primary.isSuspended,
          className: primary.className,
          sectionName: primary.sectionName,
          batchName: primary.batchName,
          branchName: primary.branchName,
          existingFamilyDiscountPercent: res.existingFamilyDiscountPercent,
          isAlreadyLinked: res.isAlreadyLinked,
          allSiblings: matches,
          allSiblingNames: matches.map((s: any) => s.studentName).join(', ')
        };
        this.applySiblingLinkDefaults(res);
        const parentCtrl = this.studentForm.get('parentName');
        if (parentCtrl && !parentCtrl.value && res.parentName) {
          parentCtrl.setValue(res.parentName);
          parentCtrl.markAsDirty();
        }
        const motherCtrl = this.studentForm.get('motherName');
        if (motherCtrl && !motherCtrl.value && res.motherName) {
          motherCtrl.setValue(res.motherName);
          motherCtrl.markAsDirty();
        }
        const addressCtrl = this.studentForm.get('address');
        if (addressCtrl && (!addressCtrl.value || !addressCtrl.value.trim()) && res.address) {
          addressCtrl.setValue(res.address);
          addressCtrl.markAsDirty();
        }
        if (control.hasError('duplicate')) {
          const errors = { ...control.errors };
          delete errors['duplicate'];
          control.setErrors(Object.keys(errors).length ? errors : null);
        }
      }
    } else {
      this.phoneDuplicateError = '';
      this.siblingInfo = null;
      this.resetSiblingLinkControls();
      if (control.hasError('duplicate')) {
        const errors = { ...control.errors };
        delete errors['duplicate'];
        control.setErrors(Object.keys(errors).length ? errors : null);
      }
    }
  }

  private performPhoneSiblingCheck(rawDigits: string): void {
    const control = this.studentForm?.get('parentWhatsAppPhone');
    if (!control || rawDigits.length !== 10 || !/^[6-9]\d{9}$/.test(rawDigits)) return;

    this.phoneCheckLoading = true;
    const excludeId = this.isEditMode && this.selectedStudent ? this.selectedStudent.id : undefined;
    const currentStudentName = (this.studentForm.get('studentName')?.value || '').trim();

    this.coachingService.checkPhoneDuplicate(rawDigits, excludeId, currentStudentName).subscribe({
      next: (res) => {
        this.phoneCheckLoading = false;
        this.lastPhoneCheckResult = res;
        this.applyPhoneCheckResponse(res, control, currentStudentName);
      },
      error: () => {
        this.phoneCheckLoading = false;
      }
    });
  }

  // ── Photo helpers ────────────────────────────────────────

  triggerFileInput(): void {
    this.fileInput?.nativeElement?.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = () => {
      this.photoPreview = reader.result as string;
      this.selectedPhotoData = reader.result as string;
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  removePhoto(): void {
    this.photoPreview = null;
    this.selectedPhotoData = null;
  }

  getPhotoUrl(path: string): string {
    if (!path) return '';
    if (path.startsWith('http') || path.startsWith('data:')) return path;
    return `${API_BASE}${path}`;
  }

  getInitials(name: string): string {
    if (!name) return '?';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  getSelectedBatch(): any {
    const batchId = this.studentForm?.get('batchId')?.value;
    if (!batchId) return null;
    return this.batches.find(b => b.id === batchId) || null;
  }

  getSelectedBatchClassName(): string {
    const b = this.getSelectedBatch();
    if (!b) return '';
    const rangeMatch = b.name.match(/class\s*(\d+)(?:st|nd|rd|th)?\s*(?:to|-)\s*(?:class\s*)?(\d+)(?:st|nd|rd|th)?/i);
    if (rangeMatch) {
      return `Class ${rangeMatch[1]} to ${rangeMatch[2]} (Composite)`;
    }
    return b?.className || '';
  }

  getBatchClassName(batchId: string): string {
    if (!batchId) return '';
    const b = this.batches.find(x => x.id === batchId);
    return b?.className || '';
  }

  getBatchClassId(batchId: string): string {
    if (!batchId) return '';
    const b = this.batches.find(x => x.id === batchId);
    return b?.classId || '';
  }

  batchMatchesClass(b: any, selectedClassId: string, className: string): boolean {
    if (!selectedClassId) return true;

    // 1. If batch is a composite/range batch (e.g. "Class 6th To Class 10th"), check range
    const rangeMatch = b.name.match(/class\s*(\d+)(?:st|nd|rd|th)?\s*(?:to|-)\s*(?:class\s*)?(\d+)(?:st|nd|rd|th)?/i);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      const classNumMatch = className.match(/(\d+)/);
      if (classNumMatch) {
        const num = parseInt(classNumMatch[1], 10);
        return num >= Math.min(start, end) && num <= Math.max(start, end);
      }
      return false;
    }

    // 2. Single Class Batch: exact match by classId or class name
    if (b.classId && (b.classId || '').toLowerCase() === selectedClassId.toLowerCase()) return true;
    if (b.classId && className && b.name.toLowerCase().includes(className)) return true;

    // 3. General Multi-Class batch without class restriction
    if (!b.classId) return true;

    return false;
  }

  get formBatches(): BatchDto[] {
    const selectedClassId = this.studentForm?.get('classId')?.value;
    if (!selectedClassId) return this.batches;
    const selectedClass = this.schoolClasses.find(c => (c.id || '').toLowerCase() === selectedClassId.toLowerCase());
    const className = (selectedClass?.name || '').toLowerCase();

    // Sort batches so matching batches appear first at the top, followed by all other campus batches!
    const matches: BatchDto[] = [];
    const others: BatchDto[] = [];

    for (const b of this.batches) {
      if (this.batchMatchesClass(b, selectedClassId, className)) {
        matches.push(b);
      } else {
        others.push(b);
      }
    }

    return [...matches, ...others];
  }

  get filteredBatchesForFilter(): BatchDto[] {
    if (!this.selectedClassFilter) return this.batches;
    return this.batches.filter(b => (b.classId || '').toLowerCase() === this.selectedClassFilter.toLowerCase());
  }

  // ── Watchers ─────────────────────────────────────────────

  private setupBatchIdWatcher(): void {
    this.batchIdSub = this.studentForm.get('batchId')!.valueChanges.subscribe((batchId: string) => {
      // Do NOT auto-override student's Academic Class when a batch is selected.
      // A coaching batch (e.g. Class 1st to 5th) can have students from any class in that range.
      // The user chooses the student's actual Academic Class independently.

      if (!this.isEditMode && batchId && this.studentForm.value.isCoachingStudent) {
        this.rollNumberLoading = true;
        this.studentForm.get('rollNumber')!.setValue('', { emitEvent: false });
        this.coachingService.getNextRollNumber(batchId).subscribe({
          next: (res: any) => {
            this.studentForm.get('rollNumber')!.setValue(res.rollNumber, { emitEvent: false });
            this.rollNumberLoading = false;
          },
          error: () => {
            this.rollNumberLoading = false;
          }
        });
      } else if (!batchId) {
        this.studentForm.get('rollNumber')!.setValue('', { emitEvent: false });
      }

      // If user switches batch in coaching mode, auto-align Academic Class if not school student
      if (batchId && !this.studentForm.value.isSchoolStudent) {
        const batch = this.batches.find(b => b.id === batchId);
        if (batch?.classId) {
          if ((this.studentForm.get('classId')?.value || '').toLowerCase() !== batch.classId.toLowerCase()) {
            this.studentForm.patchValue({ classId: batch.classId });
          }
        } else if (batch) {
          const rangeMatch = batch.name.match(/class\s*(\d+)(?:st|nd|rd|th)?\s*(?:to|-)\s*(?:class\s*)?(\d+)(?:st|nd|rd|th)?/i);
          if (rangeMatch) {
            const start = parseInt(rangeMatch[1], 10);
            const end = parseInt(rangeMatch[2], 10);
            const currentClassId = this.studentForm.get('classId')?.value;
            const currentClass = this.schoolClasses.find(c => c.id === currentClassId);
            const currentClassNumMatch = (currentClass?.name || '').match(/(\d+)/);
            const currentNum = currentClassNumMatch ? parseInt(currentClassNumMatch[1], 10) : null;
            const isInside = currentNum != null && currentNum >= Math.min(start, end) && currentNum <= Math.max(start, end);
            if (!isInside) {
              const targetClass = this.schoolClasses.find(c => c.name.toLowerCase().includes(`${start}`));
              if (targetClass) {
                this.studentForm.patchValue({ classId: targetClass.id });
              }
            }
          }
        }
      }
    });

    // Phone duplicate & sibling watcher
    this.phoneSub = this.studentForm.get('parentWhatsAppPhone')!.valueChanges.pipe(
      debounceTime(400),
      distinctUntilChanged()
    ).subscribe((phone: string) => {
      const control = this.studentForm.get('parentWhatsAppPhone');
      if (!control) return;

      const rawDigits = (phone || '').replace(/\D/g, '');
      if (!rawDigits) {
        this.phoneDuplicateError = '';
        this.siblingInfo = null;
        this.lastPhoneCheckResult = null;
        this.resetSiblingLinkControls();
        if (control.hasError('duplicate')) {
          const errors = { ...control.errors };
          delete errors['duplicate'];
          control.setErrors(Object.keys(errors).length ? errors : null);
        }
        return;
      }

      if (rawDigits.length === 10 && /^[6-9]\d{9}$/.test(rawDigits)) {
        this.performPhoneSiblingCheck(rawDigits);
      } else {
        this.lastPhoneCheckResult = null;
      }
    });

    this.studentNameSub = this.studentForm.get('studentName')!.valueChanges.pipe(
      debounceTime(300)
    ).subscribe((name: string) => {
      const control = this.studentForm.get('parentWhatsAppPhone');
      if (!control) return;
      if (this.lastPhoneCheckResult?.isFound) {
        this.applyPhoneCheckResponse(this.lastPhoneCheckResult, control, name || '');
      }
    });

    this.admNumberSub = this.studentForm.get('admissionNumber')!.valueChanges.pipe(
      debounceTime(350),
      distinctUntilChanged()
    ).subscribe((val: string) => {
      this.performAdmissionNumberCheck(val || '');
    });
  }

  private performAdmissionNumberCheck(rawVal: string): void {
    const control = this.studentForm?.get('admissionNumber');
    if (!control) return;
    const clean = rawVal.trim();

    if (!clean) {
      this.admDuplicateError = '';
      if (control.hasError('duplicateAdm')) {
        const errors = { ...control.errors };
        delete errors['duplicateAdm'];
        control.setErrors(Object.keys(errors).length ? errors : null);
      }
      return;
    }

    this.admCheckLoading = true;
    const excludeId = this.isEditMode && this.selectedStudent ? this.selectedStudent.id : undefined;
    this.coachingService.checkAdmissionNumberDuplicate(clean, excludeId).subscribe({
      next: (res) => {
        this.admCheckLoading = false;
        if (res?.isDuplicate) {
          const { locText, statusTag } = this.formatExistingStudentLocation(res, false);
          this.admDuplicateError = `Duplicate SR / Adm No: "${res.admissionNumber || clean}" is already assigned to "${res.studentName}" (${locText}${statusTag}).`;
          control.setErrors({ ...control.errors, duplicateAdm: true });
          control.markAsTouched();
        } else {
          this.admDuplicateError = '';
          if (control.hasError('duplicateAdm')) {
            const errors = { ...control.errors };
            delete errors['duplicateAdm'];
            control.setErrors(Object.keys(errors).length ? errors : null);
          }
        }
      },
      error: () => {
        this.admCheckLoading = false;
      }
    });
  }

  onPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    let rawDigits = input.value.replace(/\D/g, '');

    if (rawDigits.length === 12 && rawDigits.startsWith('91')) {
      rawDigits = rawDigits.substring(2);
    }
    if (rawDigits.length > 10) {
      rawDigits = rawDigits.substring(0, 10);
    }

    let formatted = rawDigits;
    if (rawDigits.length > 5) {
      formatted = `${rawDigits.substring(0, 5)} ${rawDigits.substring(5)}`;
    }

    input.value = formatted;
    this.studentForm.get('parentWhatsAppPhone')?.setValue(formatted, { emitEvent: true });
    this.validatePhoneNumber(rawDigits);
  }

  validatePhoneNumber(rawDigits: string): void {
    const control = this.studentForm.get('parentWhatsAppPhone');
    if (!control) return;

    if (!rawDigits) {
      this.phoneDuplicateError = '';
      if (control.hasError('invalidPhone') || control.hasError('duplicate')) {
        const errors = { ...control.errors };
        delete errors['invalidPhone'];
        delete errors['duplicate'];
        control.setErrors(Object.keys(errors).length ? errors : null);
      }
      return;
    }

    const isValid = /^[6-9]\d{9}$/.test(rawDigits);
    if (!isValid) {
      control.setErrors({ ...control.errors, invalidPhone: true });
    } else {
      if (control.hasError('invalidPhone')) {
        const errors = { ...control.errors };
        delete errors['invalidPhone'];
        control.setErrors(Object.keys(errors).length ? errors : null);
      }
    }
  }

  // ── Stream & Filter Controls ─────────────────────────────

  setStreamFilter(stream: string): void {
    this.selectedStreamFilter = stream;
    if (this.selectedStatusFilter === 'suspended') {
      this.selectedStatusFilter = 'active';
    }
    this.pageIndex = 0;
    this.loadStudents();
  }

  toggleSuspendedFilter(): void {
    this.selectedStatusFilter = this.selectedStatusFilter === 'suspended' ? 'active' : 'suspended';
    this.selectedStreamFilter = 'all';
    this.pageIndex = 0;
    this.loadStudents();
  }

  onFilterChange(): void {
    this.pageIndex = 0;
    this.loadStudents();
  }

  onClassFilterChange(): void {
    const cls = this.schoolClasses.find(c => (c.id || '').toLowerCase() === this.selectedClassFilter.toLowerCase());
    this.filterSections = cls?.sections || [];
    this.selectedSectionFilter = '';
    if (this.selectedBatchFilter) {
      const stillValid = this.filteredBatchesForFilter.some(b => (b.id || '').toLowerCase() === this.selectedBatchFilter.toLowerCase());
      if (!stillValid) {
        this.selectedBatchFilter = '';
      }
    }
    this.pageIndex = 0;
    this.loadStudents();
  }

  private searchDebounceTimer: any;

  onSearch(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.pageIndex = 0;
    this.loadStudents();
  }

  clearSearch(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    if (this.searchTerm) {
      this.searchTerm = '';
      this.pageIndex = 0;
      this.loadStudents();
    }
  }

  getSiblingTooltip(s: any): string {
    const list = (s?.siblings || []).map((sib: any) =>
      `${sib.studentName}${sib.className ? ' (' + sib.className + (sib.sectionName ? '-' + sib.sectionName : '') + ')' : ''}`
    ).join(', ');
    return `Siblings: ${list} — Click to show all family siblings together`;
  }

  filterByFamilySiblings(s: any): void {
    const rawPhone = (s?.parentWhatsAppPhone || s?.siblings?.[0]?.parentPhone || '').replace(/\D/g, '');
    const phone10 = rawPhone.length === 12 && rawPhone.startsWith('91') ? rawPhone.slice(2) : rawPhone;
    const query = phone10.length >= 10 ? phone10 : (s?.siblings?.[0]?.studentName || s?.studentName || '');
    if (!query) return;
    this.searchTerm = query;
    this.selectedClassFilter = '';
    this.selectedSectionFilter = '';
    this.pageIndex = 0;
    this.loadStudents();
  }

  onSearchInput(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    if (!this.searchTerm || !this.searchTerm.trim()) {
      this.pageIndex = 0;
      this.loadStudents();
      return;
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.pageIndex = 0;
      this.loadStudents();
    }, 300);
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadStudents();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'rollNumber';
    this.sortDescending = sort.direction === 'desc';
    this.pageIndex = 0;
    this.loadStudents();
  }

  // ── Load Students ────────────────────────────────────────

  openInFeeCollection(s: { id: string; studentName?: string }): void {
    try {
      sessionStorage.setItem('imserp_students_return_state', JSON.stringify({
        searchTerm: this.searchTerm,
        selectedClassFilter: this.selectedClassFilter,
        selectedSectionFilter: this.selectedSectionFilter,
        selectedBatchFilter: this.selectedBatchFilter,
        selectedStatusFilter: this.selectedStatusFilter,
        selectedStreamFilter: this.selectedStreamFilter,
        pageIndex: this.pageIndex,
        pageSize: this.pageSize,
        sortBy: this.sortBy,
        sortDescending: this.sortDescending
      }));
    } catch { /* ignore storage errors */ }
    this.secureRoute.navigate(['/fees'], {
      studentId: s.id,
      studentName: s.studentName || '',
      from: 'students'
    });
  }

  openEditStudentPopup(s: { id: string }): void {
    const dialogRef = this.dialog.open(StudentsComponent, {
      width: '1200px',
      maxWidth: '98vw',
      height: '90vh',
      minHeight: '90vh',
      maxHeight: '95vh',
      panelClass: 'student-admission-edit-dialog',
      data: { studentId: s.id }
    });
    dialogRef.afterClosed().subscribe((updated) => {
      if (updated) {
        this.loadStudents();
      }
    });
  }

  loadStudents(): void {
    this.loading = true;
    const selectedAdmissionYear = this.directoryFilterForm.get('admissionYear')?.value;
    this.coachingService.getStudentsPaged(
      this.pageIndex + 1,
      this.pageSize,
      this.searchTerm,
      this.sortBy,
      this.sortDescending,
      this.selectedBatchFilter,
      this.selectedStreamFilter === 'all' ? undefined : this.selectedStreamFilter,
      this.selectedClassFilter || undefined,
      this.selectedSectionFilter || undefined,
      this.selectedStatusFilter === 'all' ? undefined : this.selectedStatusFilter,
      selectedAdmissionYear
    ).subscribe({
      next: (res) => {
        this.students = res.items || [];
        this.totalCount = res.totalCount || 0;
        if (Array.isArray(res.admissionYearCounts)) {
          this.admissionYearOptions = res.admissionYearCounts;
        }
        if (typeof res.siblingCount === 'number') {
          this.siblingCount = res.siblingCount;
        }
        if (typeof res.siblingFamilyCount === 'number') {
          this.siblingFamilyCount = res.siblingFamilyCount;
        }
        if (typeof res.unfilteredTotalCount === 'number') {
          this.allEnrolledCount = res.unfilteredTotalCount;
        }
        if (typeof res.suspendedCount === 'number') {
          this.suspendedCount = res.suspendedCount;
        }
        if (typeof res.schoolStudentsCount === 'number') {
          this.schoolStudentsCount = res.schoolStudentsCount;
        }
        if (typeof res.coachingBatchesCount === 'number') {
          this.coachingBatchesCount = res.coachingBatchesCount;
        }
        if (typeof res.hostelResidentsCount === 'number') {
          this.hostelResidentsCount = res.hostelResidentsCount;
        }
        if (typeof res.libraryMembersCount === 'number') {
          this.libraryMembersCount = res.libraryMembersCount;
        }
        if (typeof res.dayScholarsCount === 'number') {
          this.dayScholarsCount = res.dayScholarsCount;
        }
        this.loading = false;
        setTimeout(() => this.updateScrollIndicators(), 150);
      },
      error: (err) => {
        this.loading = false;
        console.error('Error loading paged students:', err);
      }
    });
  }

  private loadStudentAdmissionRecord(studentId: string): void {
    this.loading = true;
    this.coachingService.getStudentAdmissionRecord(
      studentId,
      this.authService.selectedBranchId() || undefined
    ).subscribe({
      next: (students) => {
        const student = (students || []).find(item =>
          String(item.id || '').toLowerCase() === studentId.toLowerCase()
        );
        this.loading = false;

        if (!student) {
          this.confirmDialog.alert(
            'Student Record Not Found',
            'The selected student admission record is not available in the active branch.',
            'danger'
          ).subscribe(() => this.admissionDialogRef?.close(false));
          return;
        }

        this.editStudent(student);
      },
      error: (error) => {
        this.loading = false;
        const message = error?.error?.message || error?.message || 'Unable to load the student admission record.';
        this.confirmDialog.alert('Unable to Load Student', message, 'danger')
          .subscribe(() => this.admissionDialogRef?.close(false));
      }
    });
  }

  closeAdmissionDialog(): void {
    if (!this.saving) {
      this.admissionDialogRef?.close(false);
    }
  }

  // ── Student Temporary Suspension & Resume Workflow ─────────

  openSuspendDialog(student: any): void {
    const dialogRef = this.dialog.open(StudentSuspendDialogComponent, {
      width: '720px',
      maxWidth: '95vw',
      disableClose: false,
      data: { student }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.loadStudents();
      }
    });
  }

  resumeSuspendedStudent(student: any): void {
    this.confirmDialog.confirm(
      'Resume Suspended Student?',
      `Lift temporary suspension for "${student.studentName}" and restore Active status (Attendance, Live Classes & Portal access)?`,
      'primary'
    ).subscribe((confirmed) => {
      if (!confirmed) return;
      this.loading = true;
      this.coachingService.resumeStudent(student.id, { remarks: 'Resumed from Students Master' }).subscribe({
        next: (res) => {
          this.loading = false;
          this.confirmDialog.alert('Student Resumed', res?.message || 'Student restored to Active enrollment.', 'success');
          this.loadStudents();
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert('Resume Failed', err?.error?.message || 'Unable to resume student.', 'danger');
        }
      });
    });
  }

  // ── Student Leaving / TC Workflow ─────────────────────────

  openStudentLeavingModal(student: any, isViewOnly: boolean = false): void {
    const dialogRef = this.dialog.open(StudentLeavingDialogComponent, {
      width: '820px',
      maxWidth: '95vw',
      disableClose: false,
      data: { student, isViewOnly }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.loadStudents();
      } else if (res?.openReAdmit && res?.student) {
        this.openReAdmitModal(res.student);
      }
    });
  }

  isStudentPassedOut(student: any): boolean {
    const reason = student?.leavingReason;
    return !!(reason && (reason.includes('Passed Out') || reason.includes('Completed')));
  }

  openReAdmitModal(student: any): void {
    if (this.isStudentPassedOut(student)) {
      this.confirmDialog.alert(
        'Re-Admission Not Permitted',
        'This student has passed out / graduated from the terminal class. They cannot be re-admitted to the same class. Please register a fresh admission for the higher class or stream.',
        'info'
      );
      return;
    }

    const dialogRef = this.dialog.open(StudentReadmissionDialogComponent, {
      width: '660px',
      maxWidth: '95vw',
      disableClose: false,
      data: { student }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.reAdmitted) {
        this.loadStudents();
      }
    });
  }

  // ── Student ID Card Studio ─────────────────────────────────

  openIdCardDialog(student: any): void {
    this.dialog.open(StudentIdCardDialogComponent, {
      width: '1100px',
      maxWidth: '97vw',
      maxHeight: '92vh',
      panelClass: 'idcard-modal-container',
      disableClose: false,
      data: {
        studentId: student.id,
        studentName: student.studentName,
        classId: student.classId,
        sectionId: student.sectionId,
        className: student.className,
        schoolClasses: this.schoolClasses
      }
    });
  }

  // ── Bonafide / Character Certificate Generator ─────────────

  openAdmissionFormDialog(student: any): void {
    if (!student?.id) return;
    this.dialog.open(StudentAdmissionFormDialogComponent, {
      width: '900px',
      maxWidth: '97vw',
      maxHeight: '94vh',
      panelClass: 'admission-form-modal-container',
      disableClose: false,
      data: { studentId: student.id, student }
    });
  }

  openStudentExams(classId: string): void {
    this.secureRoute.navigate(['/school/exams'], { classId, tab: 'results' });
  }

  openStudentAttendance(studentId: string): void {
    this.secureRoute.navigate(['/students/attendance'], { studentId });
  }

  openBonafideDialog(student: any): void {
    this.dialog.open(StudentBonafideDialogComponent, {
      width: '840px',
      maxWidth: '97vw',
      maxHeight: '92vh',
      panelClass: 'cert-modal-container',
      disableClose: false,
      data: { student }
    });
  }

  openCollectFeeForStudent(student: any): void {
    const due = Number(student?.pendingFeeDues || 0);
    if (due <= 0) return;
    const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
      data: {
        studentId: student.id,
        studentName: student.studentName,
        rollNumber: student.schoolRollNumber || student.coachingRollNumber || student.rollNumber,
        className: student.className,
        sectionName: student.sectionName,
        batchName: student.batchName,
        parentWhatsAppPhone: student.parentWhatsAppPhone,
        totalOutstandingDue: due,
        initialAmount: due,
        tillCurrentMonth: true
      }
    });

    dialogRef.afterClosed().subscribe((collected) => {
      if (collected) {
        this.loadStudents();
      }
    });
  }

  openStudentLedgerForStudent(student: any): void {
    if (!student?.id) return;
    const dialogRef = this.dialog.open(StudentLedgerDialogComponent, {
      width: '1240px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'ledger-dialog-panel',
      data: {
        studentId: student.id,
        tillCurrentMonth: true
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.refreshed) {
        this.loadStudents();
      }
    });
  }

  printStudentLedgerForStudent(student: any): void {
    if (!student?.id) return;
    this.feesService.getStudentLedger(student.id, { tillCurrentMonth: true }).subscribe({
      next: (ledger) => {
        const periodLabel = ledger?.effectiveCutoffLabel
          ? `Due Till ${ledger.effectiveCutoffLabel}`
          : undefined;
        printStudentLedgerStatement(ledger, this.authService, { periodLabel });
      },
      error: (err) => {
        this.confirmDialog.alert('Print Failed', err?.error?.message || 'Unable to load student ledger statement.', 'danger');
      }
    });
  }

  openStudentFeeOverridesForStudent(student: any): void {
    if (!student?.id) return;
    const dialogRef = this.dialog.open(StudentFeeOverridesDialogComponent, {
      width: '1040px',
      maxWidth: '96vw',
      data: {
        studentId: student.id,
        studentName: student.studentName
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.loadStudents();
      }
    });
  }

  openGenerateInvoiceForStudent(student: any): void {
    const now = new Date();
    const dialogRef = this.dialog.open(GenerateInvoicesDialogComponent, {
      width: '820px',
      maxWidth: '96vw',
      panelClass: 'responsive-invoice-dialog',
      data: {
        batches: this.batches,
        classes: this.schoolClasses,
        defaultBatchId: student.batchId || '',
        defaultClassId: student.classId || '',
        targetStudentId: student.id,
        targetStudentName: student.studentName,
        targetRollNumber: student.schoolRollNumber || student.coachingRollNumber || student.rollNumber,
        targetJoiningDate: student.joiningDate,
        targetCoachingJoiningDate: student.coachingJoiningDate,
        isSchoolStudent: student.isSchoolStudent,
        isCoachingStudent: student.isCoachingStudent,
        defaultMonth: now.getMonth() + 1,
        defaultYear: now.getFullYear()
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.confirmDialog.alert(
          'Invoice Generated',
          result.message || `Invoice generated for ${student.studentName}.`,
          'success'
        );
        this.loadStudents();
      }
    });
  }

  // ── Universal Roll Number Re-Sequencer Dialog (School & Coaching) ───────────────────
  openRollSequencer(): void {
    const dialogRef = this.dialog.open(StudentRollSequencerDialogComponent, {
      width: '940px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'cert-modal-container',
      disableClose: false,
      data: {
        schoolClasses: this.schoolClasses,
        selectedClassId: this.selectedClassFilter,
        selectedSectionId: this.selectedSectionFilter,
        initialScope: 'school',
        allowedScopes: ['school']
      }
    });

    dialogRef.afterClosed().subscribe((changed) => {
      if (changed) {
        this.loadStudents();
      }
    });
  }

  // ── Student Academic & Live Transit 360 Dialog ──────────────
  openTransitGpsDialog(student: any): void {
    this.dialog.open(StudentTransitGpsDialogComponent, {
      width: '680px',
      maxWidth: '96vw',
      panelClass: 'responsive-transit-gps-dialog',
      disableClose: false,
      data: { student }
    });
  }

  // ── Student 360° Dossier & KYC Vault ───────────────────────
  openStudent360(student: any): void {
    this.dialog.open(StudentProfile360DialogComponent, {
      width: '1040px',
      maxWidth: '97vw',
      maxHeight: '94vh',
      panelClass: 'student-360-modal-container',
      disableClose: false,
      data: {
        studentId: student.id,
        studentName: student.studentName,
        studentData: student
      }
    });
  }

  // ── Student & Parent Portal Logins Dialog ──────────────────
  openPortalLogins(student: any): void {
    const dialogRef = this.dialog.open(StudentPortalLoginDialogComponent, {
      width: '820px',
      maxWidth: '96vw',
      panelClass: 'portal-login-modal-container',
      disableClose: false,
      data: {
        studentId: student.id,
        studentName: student.studentName,
        admissionNumber: student.admissionNumber,
        rollNumber: student.rollNumber,
        profilePhoto: student.profilePhoto
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        student.hasStudentAccount = res.hasStudentAccount;
        student.hasParentAccount = res.hasParentAccount;
      }
    });
  }

  // ── Add / Edit Form Actions ──────────────────────────────

  toggleForm(): void {
    if (this.isAdmissionDialogMode) {
      this.closeAdmissionDialog();
      return;
    }

    this.showForm = !this.showForm;
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const initSchool = hasSchool;
    const initCoaching = hasCoaching;

    if (!this.showForm) {
      this.isEditMode = false;
      this.selectedStudent = null;
      this.rollNumberLoading = false;
      this.phoneDuplicateError = '';
      this.admDuplicateError = '';
      this.admCheckLoading = false;
      this.siblingInfo = null;
      this.lastPhoneCheckResult = null;
      this.phoneCheckLoading = false;
      this.photoPreview = null;
      this.selectedPhotoData = null;
      this.formSections = [];
      this.admissionKitRows = [];
      this.selectedKitItemId = '';
      this.totalKitPayable = 0;
      this.transportRoutes = [];
      this.transportStops = [];
      this.selectedTransportFare = null;
      if (this.authService.hasTransportModule()) {
        this.transportService.getRoutes(true).subscribe(r => this.transportRoutes = r || []);
      }
      this.studentForm.reset({
        isSchoolStudent: initSchool,
        isCoachingStudent: initCoaching,
        joiningDate: this.formatDateForInput(new Date()),
        coachingJoiningDate: '',
        isHostelStudent: false,
        isLibraryMember: false,
        libraryCardNumber: '',
        libraryMembershipType: 'Standard Book Lending',
        maxLibraryBooks: 2,
        monthlyLibraryFee: 0,
        isTransportStudent: false,
        transportRouteId: '',
        transportRouteStopId: '',
        transportPickupDropType: 'Both',
        monthlyTransportFare: 0,
        isIssueAdmissionKit: false,
        kitPaymentStatus: 'AddedToFeeBill',
        kitPaymentMode: 'Cash',
        gender: 'Male',
        autoGenerateInvoiceOnAdmission: true,
        admissionInvoiceCoverage: 'JoiningMonth',
        admissionBillingCycle: 1,
        admissionApplyStrictCutoff: false
      });
      this.resetCustomOfferDefaults();
      this.refreshEligibleAdmissionOffers();
      this.resetCustomFieldsForm();
      this.lastAutoStopAddressToken = '';
      this.syncTransportValidators(false);
      this.onStreamCheckChanged();
      this.loadStudents();
    } else if (!this.isEditMode) {
      if (this.authService.hasSchoolModule()) {
        this.schoolService.getClasses(false).subscribe(c => this.schoolClasses = c || []);
      }
      if (this.authService.hasCoachingModule()) {
        this.coachingService.getBatches().subscribe(b => this.batches = b || []);
      }
      this.studentForm.patchValue({
        isSchoolStudent: initSchool,
        isCoachingStudent: initCoaching,
        autoGenerateInvoiceOnAdmission: true,
        admissionInvoiceCoverage: 'JoiningMonth',
        admissionBillingCycle: 1,
        admissionApplyStrictCutoff: false
      });
      this.resetCustomOfferDefaults();
      this.refreshEligibleAdmissionOffers();
      if (initSchool) {
        this.generateAdmissionNumber();
      }
      this.onStreamCheckChanged();
      setTimeout(() => {
        this.schoolAdmissionPanel?.open();
        if (this.authService.hasCoachingModule()) {
          this.coachingAdmissionPanel?.open();
        }
        this.hostelAdmissionPanel?.open();
        this.transportAdmissionPanel?.open();
        this.libraryAdmissionPanel?.open();
        this.personalAdmissionPanel?.open();
        this.complianceAdmissionPanel?.open();
        this.historyAdmissionPanel?.open();
      }, 100);
    }
  }

  editStudent(student: any): void {
    this.selectedStudent = student;
    this.isEditMode = true;
    this.showForm = true;
    setTimeout(() => {
      this.schoolAdmissionPanel?.open();
      if (this.authService.hasCoachingModule()) {
        this.coachingAdmissionPanel?.open();
      }
      this.hostelAdmissionPanel?.open();
      this.transportAdmissionPanel?.open();
      this.libraryAdmissionPanel?.open();
      this.personalAdmissionPanel?.open();
      this.complianceAdmissionPanel?.open();
      this.historyAdmissionPanel?.open();
    }, 100);
    this.siblingInfo = null;
    this.lastPhoneCheckResult = null;
    this.phoneDuplicateError = '';
    this.admDuplicateError = '';
    this.photoPreview = student.profilePhoto ? this.getPhotoUrl(student.profilePhoto) : null;
    this.selectedPhotoData = null;
    this.admissionKitRows = [];
    this.selectedKitItemId = '';
    this.totalKitPayable = 0;
    this.studentExistingKitOutward = null;

    if (this.authService.hasInventoryModule()) {
      this.loadInventoryItems();
      if (student?.id) {
        this.loadingKitDetails = true;
        this.inventoryService.getOutwards({ studentId: student.id }).subscribe({
          next: (outwards) => {
            this.loadingKitDetails = false;
            const activeOutwards = (outwards || []).filter(o => o.paymentStatus !== 'Cancelled');
            if (activeOutwards.length > 0) {
              this.studentExistingKitOutward = activeOutwards[0];
              this.studentForm.patchValue({
                isIssueAdmissionKit: true,
                kitPaymentStatus: activeOutwards[0].paymentStatus,
                kitPaymentMode: activeOutwards[0].paymentMode || 'Cash'
              });
              this.admissionKitRows = [];
              for (const out of activeOutwards) {
                for (const it of out.items) {
                  this.admissionKitRows.push({
                    itemId: it.itemId,
                    itemName: it.itemName,
                    itemCode: it.itemCode,
                    quantity: it.quantity,
                    unitPrice: it.unitPrice,
                    maxStock: 9999,
                    isExistingIssue: true,
                    outwardId: out.id,
                    issueNumber: out.issueNumber
                  });
                }
              }
              this.recalculateKitTotal();
            } else {
              this.studentForm.patchValue({ isIssueAdmissionKit: false });
            }
          },
          error: () => {
            this.loadingKitDetails = false;
          }
        });
      }
    }

    let formattedPhone = student.parentWhatsAppPhone || '';
    const raw = formattedPhone.replace(/\D/g, '');
    const cleanDigits = (raw.length === 12 && raw.startsWith('91')) ? raw.substring(2) : raw;
    if (cleanDigits.length === 10) {
      formattedPhone = `${cleanDigits.substring(0, 5)} ${cleanDigits.substring(5)}`;
    }

    if (student.classId) {
      const cls = this.schoolClasses.find(c => c.id === student.classId);
      this.formSections = cls?.sections || [];
    } else {
      this.formSections = [];
    }

    this.studentForm.patchValue({
      isSchoolStudent: !!student.isSchoolStudent,
      isCoachingStudent: student.isCoachingStudent !== false,
      isHostelStudent: !!student.isHostelStudent,
      hostelId: student.hostelId || '',
      hostelBedId: student.hostelBedId || '',
      isLibraryMember: !!student.isLibraryMember,
      libraryCardNumber: student.libraryCardNumber || '',
      libraryMembershipType: student.libraryMembershipType || 'Standard Book Lending',
      maxLibraryBooks: student.maxLibraryBooks ?? 2,
      monthlyLibraryFee: student.monthlyLibraryFee ?? 0,
      isTransportStudent: !!student.isTransportStudent,
      transportRouteId: student.transportRouteId || '',
      transportRouteStopId: student.transportRouteStopId || '',
      transportPickupDropType: student.transportPickupDropType || 'Both',
      monthlyTransportFare: student.monthlyTransportFare ?? 0,
      classId: student.classId || (student.batchId ? this.getBatchClassId(student.batchId) : '') || '',
      sectionId: student.sectionId || '',
      admissionNumber: student.admissionNumber || '',
      joiningDate: this.formatDateForInput((student.isCoachingStudent && !student.isSchoolStudent) ? (student.coachingJoiningDate || student.joiningDate || new Date()) : (student.joiningDate || new Date())),
      coachingJoiningDate: this.formatDateForInput(student.coachingJoiningDate || student.joiningDate),
      schoolRollNumber: student.schoolRollNumber || '',
      batchId: student.batchId || '',
      rollNumber: student.coachingRollNumber || student.rollNumber || '',
      studentName: student.studentName,
      gender: student.gender || 'Male',
      dateOfBirth: this.formatDateForInput(student.dateOfBirth),
      motherName: student.motherName || '',
      bloodGroup: student.bloodGroup || '',
      parentName: student.parentName,
      parentWhatsAppPhone: formattedPhone,
      address: student.address || '',
      country: student.country || 'INDIA',
      state: student.state || '',
      district: student.district || '',
      block: student.block || '',
      cityOrVillage: student.cityOrVillage || '',
      pinCode: student.pinCode || '',
      houseStreet: student.houseStreet || '',
      aadhaarNumber: student.aadhaarNumber || '',
      penNumber: student.penNumber || '',
      apaarId: student.apaarId || '',
      category: student.category || 'General',
      religion: student.religion || '',
      emergencyContactName: student.emergencyContactName || '',
      emergencyContactPhone: student.emergencyContactPhone || '',
      previousSchoolName: student.previousSchoolName || '',
      previousBoard: student.previousBoard || ''
    });

    this.patchCustomFieldsFromJson(student.customFieldsJson);

    // If legacy address is empty but Permanent Address custom field has a value, bind it to Complete Formatted Address
    if (!student.address || !String(student.address).trim()) {
      const permCf = this.customFieldDefinitions.find(
        cf => cf.fieldLabel?.toLowerCase().includes('permanent address') || cf.fieldKey?.toLowerCase() === 'permanent_address'
      );
      const permVal = permCf ? this.customFieldsForm.get(permCf.fieldKey)?.value : null;
      if (permVal && String(permVal).trim()) {
        this.studentForm.patchValue({ address: String(permVal).trim() }, { emitEvent: false });
      }
    }

    this.onStreamCheckChanged();

    // Immediately check sibling / family linkage when opening Edit Student
    if (cleanDigits.length === 10 && /^[6-9]\d{9}$/.test(cleanDigits)) {
      this.performPhoneSiblingCheck(cleanDigits);
    }

    if (student.isHostelStudent) {
      const bindHostelAndBeds = () => {
        let targetHostelId = student.hostelId;
        if (!targetHostelId && student.hostelName && this.hostelsList.length > 0) {
          const matched = this.hostelsList.find(h => h.name?.toLowerCase().trim() === student.hostelName?.toLowerCase().trim());
          if (matched) targetHostelId = matched.id;
        }
        if (!targetHostelId && this.hostelsList.length > 0) {
          targetHostelId = this.hostelsList[0].id;
        }

        this.studentForm.patchValue({
          hostelId: targetHostelId || '',
          hostelBedId: student.hostelBedId || ''
        });

        if (targetHostelId) {
          this.hostelService.getAvailableBeds(targetHostelId, student.hostelBedId).subscribe(beds => {
            this.availableBedsList = beds || [];
            if (student.hostelBedId && !this.availableBedsList.some(b => b.id === student.hostelBedId)) {
              this.availableBedsList.unshift({
                id: student.hostelBedId,
                roomId: '',
                roomNumber: student.roomNumber || '',
                hostelId: targetHostelId,
                hostelName: student.hostelName || '',
                bedCode: student.bedCode || '',
                status: 'Occupied',
                monthlyRent: 0
              } as any);
            }
            this.studentForm.patchValue({
              hostelId: targetHostelId,
              hostelBedId: student.hostelBedId || ''
            });
            const currentBed = this.availableBedsList.find(b => b.id === student.hostelBedId);
            this.selectedBedRent = currentBed ? currentBed.monthlyRent : null;
          });
        }
      };

      if (this.hostelsList.length === 0) {
        this.hostelService.getHostels().subscribe(h => {
          this.hostelsList = h || [];
          bindHostelAndBeds();
        });
      } else {
        bindHostelAndBeds();
      }
    } else {
      this.studentForm.patchValue({ hostelId: '', hostelBedId: '' });
      this.availableBedsList = [];
      this.selectedBedRent = null;
    }

    // Transport: auto-populate route, stop & fare when editing
    this.lastAutoStopAddressToken = '';
    this.syncTransportValidators(!!student.isTransportStudent);
    if (student.isTransportStudent) {
      const bindRouteAndStops = () => {
        const norm = (v: any) => (v || '').toString().trim().toLowerCase();
        let matchedRoute = student.transportRouteId
          ? this.transportRoutes.find(r => norm(r.id) === norm(student.transportRouteId))
          : undefined;
        if (!matchedRoute && student.transportRouteName) {
          matchedRoute = this.transportRoutes.find(r => norm(r.routeName) === norm(student.transportRouteName));
        }
        if (!matchedRoute && this.transportRoutes.length === 1) {
          matchedRoute = this.transportRoutes[0];
        }

        const targetRouteId = matchedRoute?.id || student.transportRouteId || '';
        const resolveStops = (rawStops: TransportRouteStopDto[]) => {
          const activeStops = (rawStops || []).filter(s => s.isActive !== false);
          this.transportStops = [...activeStops];

          let matchedStop = student.transportRouteStopId
            ? this.transportStops.find(s => norm(s.id) === norm(student.transportRouteStopId))
            : undefined;
          if (!matchedStop && student.transportStopName) {
            matchedStop = this.transportStops.find(s => norm(s.stopName) === norm(student.transportStopName));
          }
          if (!matchedStop && student.transportRouteStopId) {
            const archivedStop = (rawStops || []).find(s => norm(s.id) === norm(student.transportRouteStopId));
            if (archivedStop) {
              this.transportStops = [archivedStop, ...this.transportStops];
              matchedStop = archivedStop;
            }
          }

          const targetStopId = matchedStop?.id || student.transportRouteStopId || '';
          const fare = matchedStop ? Number(matchedStop.monthlyFare ?? 0) : Number(student.monthlyTransportFare ?? 0);
          this.selectedTransportFare = fare > 0 ? fare : null;
          this.studentForm.patchValue({
            transportRouteId: targetRouteId,
            transportRouteStopId: targetStopId,
            transportPickupDropType: student.transportPickupDropType || 'Both',
            monthlyTransportFare: fare
          }, { emitEvent: false });
          this.syncTransportValidators(true);
          this.cdr.markForCheck();
        };

        if (targetRouteId) {
          this.studentForm.patchValue({ transportRouteId: targetRouteId }, { emitEvent: false });
        }

        if (matchedRoute?.stops && matchedRoute.stops.length > 0) {
          resolveStops(matchedRoute.stops);
        } else if (targetRouteId) {
          this.transportService.getStops(targetRouteId).subscribe(stops => resolveStops(stops || []));
        } else {
          this.transportStops = [];
          this.selectedTransportFare = student.monthlyTransportFare ?? null;
          this.cdr.markForCheck();
        }
      };

      if (this.transportRoutes.length === 0) {
        this.transportService.getRoutes(true).subscribe(r => {
          this.transportRoutes = r || [];
          bindRouteAndStops();
        });
      } else {
        bindRouteAndStops();
      }
    } else {
      this.transportStops = [];
      this.selectedTransportFare = null;
      this.cdr.markForCheck();
    }
  }

  isDuplicateRoll(schoolRoll?: string | null, admNo?: string | null): boolean {
    if (!schoolRoll) return true;
    const cleanRoll = String(schoolRoll).replace(/[^a-zA-Z0-9]/g, '').toLowerCase().trim();
    if (!cleanRoll) return true;
    if (cleanRoll.startsWith('adm')) return true;
    if (!admNo) return false;
    const cleanAdm = String(admNo).replace(/[^a-zA-Z0-9]/g, '').toLowerCase().trim();
    return cleanRoll === cleanAdm || cleanRoll.includes(cleanAdm) || cleanAdm.includes(cleanRoll);
  }

  private formatDateForInput(dateVal: any): string {
    if (!dateVal) return '';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    } catch {
      return '';
    }
  }

  private toIsoDate(dateVal: any): string | null {
    if (!dateVal) return null;
    const s = String(dateVal).trim();
    const ymdMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymdMatch) {
      return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T00:00:00.000Z`;
    }
    const dmyMatch = s.match(/^(\d{2})-(\d{2})-(\d{4})/);
    if (dmyMatch) {
      return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}T00:00:00.000Z`;
    }
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return null;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}T00:00:00.000Z`;
    } catch {
      return null;
    }
  }

  formatDisplayPhone(phone: string | null | undefined): string {
    if (!phone) return '-';
    const clean = phone.replace(/\s+/g, '');
    const digits = clean.replace(/\D/g, '');
    if (digits.length === 10) {
      return `+91\u00A0${digits.substring(0, 5)}\u00A0${digits.substring(5)}`;
    } else if (digits.length === 12 && digits.startsWith('91')) {
      const main = digits.substring(2);
      return `+91\u00A0${main.substring(0, 5)}\u00A0${main.substring(5)}`;
    }
    return phone.startsWith('+') ? phone : '+91\u00A0' + phone;
  }

  getCalculatedAge(): { years: number; months: number; displayText: string } | null {
    const dobVal = this.studentForm.get('dateOfBirth')?.value;
    if (!dobVal) return null;
    const birthDate = new Date(dobVal);
    if (isNaN(birthDate.getTime())) return null;

    const today = new Date();
    let years = today.getFullYear() - birthDate.getFullYear();
    let months = today.getMonth() - birthDate.getMonth();
    if (today.getDate() < birthDate.getDate()) {
      months--;
    }
    if (months < 0) {
      years--;
      months += 12;
    }
    if (years < 0) return null;

    let displayText = '';
    if (years === 0) {
      displayText = `${months} Month${months !== 1 ? 's' : ''}`;
    } else if (months === 0) {
      displayText = `${years} Yr${years !== 1 ? 's' : ''}`;
    } else {
      displayText = `${years} Yrs ${months} Mos`;
    }

    return { years, months, displayText };
  }

  getNepAgeAdvisory(): { type: 'success' | 'warning' | 'info'; message: string; badge: string } | null {
    const age = this.getCalculatedAge();
    if (!age) return null;

    const classId = this.studentForm.get('classId')?.value;
    const isSchool = this.studentForm.get('isSchoolStudent')?.value;
    if (!isSchool || !classId) {
      return {
        type: 'info',
        badge: `Age: ${age.displayText}`,
        message: `Calculated age: ${age.displayText}`
      };
    }

    const selectedClass = this.schoolClasses.find(c => c.id === classId);
    if (!selectedClass) {
      return {
        type: 'info',
        badge: `Age: ${age.displayText}`,
        message: `Calculated age: ${age.displayText}`
      };
    }

    const name = (selectedClass.name || '').toLowerCase();
    let minAge = 0;
    let maxTypicalAge = 0;

    if (name.includes('nursery') || name.includes('pre-kg') || name.includes('play')) {
      minAge = 3; maxTypicalAge = 4;
    } else if (name.includes('lkg') || name.includes('kg-1') || name.includes('kg 1') || name.includes('lower kg')) {
      minAge = 4; maxTypicalAge = 5;
    } else if (name.includes('ukg') || name.includes('kg-2') || name.includes('kg 2') || name.includes('upper kg') || name.includes('prep')) {
      minAge = 5; maxTypicalAge = 6;
    } else if (name.includes('10') || (name.includes('x') && !name.includes('xi') && !name.includes('xii'))) {
      minAge = 15; maxTypicalAge = 16;
    } else if (name.includes('11') || name.includes('xi')) {
      minAge = 16; maxTypicalAge = 17;
    } else if (name.includes('12') || name.includes('xii')) {
      minAge = 17; maxTypicalAge = 18;
    } else {
      const match = name.match(/\b([1-9])\b/);
      if (match) {
        const gradeNum = parseInt(match[1], 10);
        minAge = 5 + gradeNum;
        maxTypicalAge = minAge + 1;
      }
    }

    if (minAge > 0) {
      if (age.years < minAge) {
        return {
          type: 'warning',
          badge: `Age: ${age.displayText} • NEP Advisory ⚠️`,
          message: `NEP 2020 guideline recommends min ${minAge} yrs for ${selectedClass.name} (Student is ${age.displayText}). Non-blocking: Allowed with school discretion.`
        };
      } else if (age.years > maxTypicalAge + 1) {
        return {
          type: 'info',
          badge: `Age: ${age.displayText} • Verified ✓`,
          message: `Student age is ${age.displayText} (Typical age for ${selectedClass.name} is ${minAge}-${maxTypicalAge} yrs).`
        };
      } else {
        return {
          type: 'success',
          badge: `Age: ${age.displayText} • NEP Compliant ✓`,
          message: `Compliant with NEP 2020 age criteria for ${selectedClass.name} (Min ${minAge} yrs).`
        };
      }
    }

    return {
      type: 'info',
      badge: `Age: ${age.displayText}`,
      message: `Calculated age: ${age.displayText}`
    };
  }

  getFormValidationErrorsList(): string[] {
    const errors: string[] = [];
    const f = this.studentForm;
    if (!f) return errors;

    const dateLabel = f.value.isSchoolStudent ? 'Admission Date' : 'Coaching / Joining Date';
    if (f.hasError('dojBeforeDob') || f.get('joiningDate')?.hasError('dojBeforeDob') || f.get('dateOfBirth')?.hasError('dojBeforeDob')) {
      const doj = f.get('joiningDate')?.value || '';
      const dob = f.get('dateOfBirth')?.value || '';
      errors.push(`Date Range Conflict: ${dateLabel} (${doj}) must be strictly after Date of Birth (${dob}).`);
    }

    const doj = f.get('joiningDate');
    const fullDateLabel = f.value.isSchoolStudent ? 'Admission / Joining Date' : 'Coaching / Joining Date';
    if (doj?.hasError('required')) errors.push(`${fullDateLabel} is required.`);
    if (doj?.hasError('futureDate')) errors.push(`${fullDateLabel} cannot be more than 1 year in advance (Max: ${this.maxDoj}).`);
    if (doj?.hasError('invalidRange')) errors.push(`${fullDateLabel} must be on or after 01/01/2010 (up to ${this.maxDoj}).`);

    const dob = f.get('dateOfBirth');
    if (dob?.hasError('futureDate')) errors.push('Date of Birth cannot be in the future (Max: Today).');
    if (dob?.hasError('tooOld')) errors.push('Date of Birth must be on or after 01/01/1950.');

    if (f.get('studentName')?.hasError('required')) errors.push('Student Full Name is required.');
    if (f.value.isSchoolStudent && f.get('classId')?.hasError('required')) errors.push('School Class selection is required.');
    if (f.value.isCoachingStudent && f.get('batchId')?.hasError('required')) errors.push('Coaching Batch selection is required.');
    if (f.value.isTransportStudent && f.get('transportRouteId')?.hasError('required')) errors.push('Transport Route selection is required.');
    if (f.value.isTransportStudent && f.get('transportRouteStopId')?.hasError('required')) errors.push('Pickup / Drop Stop selection is required.');
    if (f.get('parentName')?.hasError('required')) errors.push('Father / Guardian Name is required.');

    if (!f.value.isSchoolStudent && !f.value.isCoachingStudent) {
      const allowed = this.authService.hasSchoolModule() && this.authService.hasCoachingModule()
        ? 'School or Coaching'
        : (this.authService.hasSchoolModule() ? 'School' : 'Coaching');
      errors.push(`Please select at least one stream (${allowed}).`);
    }

    if (this.phoneDuplicateError) {
      errors.push(this.phoneDuplicateError);
    }
    if (this.admDuplicateError) {
      errors.push(this.admDuplicateError);
    }

    return errors;
  }

  highlightInvalidFields(): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const expandedPanel = document.querySelector('.admission-sections .mat-expansion-panel.mat-expanded');
      const firstInvalid = expandedPanel?.querySelector(
        '.mat-mdc-form-field.mat-form-field-invalid, .mat-form-field.mat-form-field-invalid, input.ng-invalid, mat-select.ng-invalid'
      ) as HTMLElement | null;
      if (firstInvalid) {
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const input = firstInvalid.matches('input, select, mat-select')
          ? firstInvalid
          : firstInvalid.querySelector('input, select, mat-select') as HTMLElement | null;
        input?.focus();
      }
    }, 300);
  }

  private expandPanelForValidation(): void {
    const invalid = (controlName: string): boolean => !!this.studentForm.get(controlName)?.invalid;
    const dateConflict = this.studentForm.hasError('dojBeforeDob')
      || this.studentForm.get('joiningDate')?.hasError('dojBeforeDob')
      || this.studentForm.get('dateOfBirth')?.hasError('dojBeforeDob');

    const panel = invalid('studentName') || invalid('parentName') || invalid('dateOfBirth') || this.phoneDuplicateError
      ? this.personalAdmissionPanel
      : (this.studentForm.value.isSchoolStudent && (invalid('classId') || invalid('admissionNumber') || !!this.admDuplicateError || invalid('joiningDate') || dateConflict))
        ? this.schoolAdmissionPanel
        : (this.studentForm.value.isCoachingStudent && (invalid('batchId') || invalid('rollNumber') || (!this.studentForm.value.isSchoolStudent && (invalid('classId') || invalid('joiningDate'))) || dateConflict))
          ? this.coachingAdmissionPanel
          : (this.studentForm.value.isHostelStudent && (invalid('hostelId') || invalid('hostelBedId')))
            ? this.hostelAdmissionPanel
            : (this.studentForm.value.isTransportStudent && (invalid('transportRouteId') || invalid('transportRouteStopId')))
              ? this.transportAdmissionPanel
              : (this.studentForm.value.isLibraryMember && invalid('libraryMembershipType'))
                ? this.libraryAdmissionPanel
                : invalid('category') || invalid('penNumber') || invalid('apaarId') || invalid('aadhaarNumber')
                  ? this.complianceAdmissionPanel
                  : invalid('previousSchoolName') || invalid('previousBoard') || invalid('emergencyContactName') || invalid('emergencyContactPhone')
                    ? this.historyAdmissionPanel
                    : undefined;

    panel?.open();
  }

  onSubmitStudent(): void {
    if (this.studentForm.hasError('dojBeforeDob') || this.studentForm.get('joiningDate')?.hasError('dojBeforeDob') || this.studentForm.get('dateOfBirth')?.hasError('dojBeforeDob')) {
      const doj = this.studentForm.get('joiningDate')?.value;
      const dob = this.studentForm.get('dateOfBirth')?.value;
      const dateLabel = this.studentForm.value.isSchoolStudent ? 'Admission / Joining Date' : 'Coaching / Joining Date';
      this.confirmDialog.alert(
        'Date Range Conflict',
        `<div><strong>${dateLabel} (${doj || 'not set'}) must be strictly after Date of Birth (${dob || 'not set'}).</strong></div><ul><li>Please adjust the Date of Birth to be before the ${dateLabel}.</li></ul>`,
        'warning'
      ).subscribe(() => this.highlightInvalidFields());
      this.expandPanelForValidation();
      return;
    }

    if (this.studentForm.invalid || this.customFieldsForm.invalid) {
      this.studentForm.markAllAsTouched();
      this.customFieldsForm.markAllAsTouched();
      this.expandPanelForValidation();
      const errorList = this.getFormValidationErrorsList();
      for (const cf of this.customFieldDefinitions) {
        if (this.customFieldsForm.get(cf.fieldKey)?.invalid) {
          errorList.push(`${cf.fieldLabel} (Custom Field) is required`);
        }
      }
      const bulletListHtml = errorList.map(err => `<li>${err}</li>`).join('');
      const message = errorList.length > 0
        ? `<div><strong>Please resolve the following required fields / validation errors:</strong></div><ul>${bulletListHtml}</ul>`
        : 'Please check the highlighted fields and date validations.';
      this.confirmDialog.alert('Form Validation Required', message, 'warning')
        .subscribe(() => this.highlightInvalidFields());
      return;
    }
    const formVal = this.studentForm.value;

    if (!formVal.isSchoolStudent && !formVal.isCoachingStudent) {
      const allowed = this.authService.hasSchoolModule() && this.authService.hasCoachingModule()
        ? 'School or Coaching'
        : (this.authService.hasSchoolModule() ? 'School' : 'Coaching');
      this.confirmDialog.alert('Stream Required', `Please select at least one enrollment stream (${allowed}).`, 'warning');
      return;
    }

    if (formVal.isIssueAdmissionKit) {
      // Auto-add selected item if user selected one from dropdown but didn't click '+ Add to Kit'
      if (this.selectedKitItemId && this.admissionKitRows.length === 0) {
        this.addSelectedKitItem();
      }
      if (this.admissionKitRows.length === 0) {
        this.confirmDialog.alert(
          'Admission Kit Required',
          'You selected Admission Kit Issuance, but no items have been added to the kit.\n\nPlease select an item from inventory and click "+ Add to Kit", or uncheck Admission Kit Issuance.',
          'warning'
        );
        return;
      }
    }

    const executeSubmit = () => {
    this.saving = true;
    let cleanPhone = formVal.parentWhatsAppPhone ? formVal.parentWhatsAppPhone.replace(/\s+/g, '') : '';
    if (cleanPhone) {
      const rawDigits = cleanPhone.replace(/\D/g, '');
      if (rawDigits.length === 10) {
        cleanPhone = '+91' + rawDigits;
      } else if (rawDigits.length === 12 && rawDigits.startsWith('91')) {
        cleanPhone = '+' + rawDigits;
      }
    }
    const hasSchoolSub = this.authService.hasSchoolModule();
    const hasCoachingSub = this.authService.hasCoachingModule();
    const payload = {
      ...formVal,
      isSchoolStudent: hasSchoolSub && (!!formVal.isSchoolStudent || !hasCoachingSub),
      isCoachingStudent: hasCoachingSub && !!formVal.isCoachingStudent,
      branchId: (this.isEditMode && this.selectedStudent?.branchId) ? this.selectedStudent.branchId : (this.authService.selectedBranchId() || null),
      isHostelStudent: !!formVal.isHostelStudent,
      hostelBedId: formVal.isHostelStudent && formVal.hostelBedId ? formVal.hostelBedId : null,
      isLibraryMember: !!formVal.isLibraryMember,
      libraryCardNumber: formVal.isLibraryMember ? (formVal.libraryCardNumber || null) : null,
      libraryMembershipType: formVal.isLibraryMember ? (formVal.libraryMembershipType || 'Standard Book Lending') : null,
      maxLibraryBooks: formVal.isLibraryMember ? (formVal.maxLibraryBooks || 2) : 2,
      monthlyLibraryFee: formVal.isLibraryMember ? (formVal.monthlyLibraryFee || 0) : 0,
      isTransportStudent: !!formVal.isTransportStudent,
      transportRouteId: formVal.isTransportStudent && formVal.transportRouteId ? formVal.transportRouteId : null,
      transportRouteStopId: formVal.isTransportStudent && formVal.transportRouteStopId ? formVal.transportRouteStopId : null,
      transportPickupDropType: formVal.isTransportStudent ? (formVal.transportPickupDropType || 'Both') : null,
      monthlyTransportFare: formVal.isTransportStudent ? (formVal.monthlyTransportFare || 0) : 0,
      isIssueAdmissionKit: !!formVal.isIssueAdmissionKit,
      kitPaymentStatus: formVal.isIssueAdmissionKit ? formVal.kitPaymentStatus : null,
      kitPaymentMode: formVal.isIssueAdmissionKit ? formVal.kitPaymentMode : null,
      admissionKitItems: (formVal.isIssueAdmissionKit && this.admissionKitRows.some(r => !r.isExistingIssue))
        ? this.admissionKitRows.filter(r => !r.isExistingIssue).map(r => ({
            itemId: r.itemId,
            quantity: r.quantity,
            unitPrice: r.unitPrice
          }))
        : null,
      batchId: formVal.isCoachingStudent && formVal.batchId ? formVal.batchId : null,
      rollNumber: formVal.isCoachingStudent ? formVal.rollNumber : (formVal.schoolRollNumber || formVal.admissionNumber || 'SCH'),
      schoolRollNumber: formVal.schoolRollNumber ? formVal.schoolRollNumber.trim() : null,
      coachingRollNumber: formVal.coachingRollNumber ? formVal.coachingRollNumber.trim() : null,
      admissionNumber: formVal.admissionNumber ? formVal.admissionNumber.trim() : null,
      classId: (formVal.isSchoolStudent && formVal.classId) ? formVal.classId : (formVal.classId || this.getSelectedBatch()?.classId || null),
      sectionId: formVal.isSchoolStudent && formVal.sectionId ? formVal.sectionId : null,
      dateOfBirth: this.toIsoDate(formVal.dateOfBirth),
      motherName: formVal.motherName ? formVal.motherName.trim() : null,
      bloodGroup: formVal.bloodGroup ? formVal.bloodGroup.trim() : null,
      address: formVal.address ? formVal.address.trim() : null,
      country: formVal.country ? formVal.country.trim() : null,
      state: formVal.state ? formVal.state.trim() : null,
      district: formVal.district ? formVal.district.trim() : null,
      block: formVal.block ? formVal.block.trim() : null,
      cityOrVillage: formVal.cityOrVillage ? formVal.cityOrVillage.trim() : null,
      pinCode: formVal.pinCode ? formVal.pinCode.trim() : null,
      houseStreet: formVal.houseStreet ? formVal.houseStreet.trim() : null,
      joiningDate: this.toIsoDate(formVal.joiningDate) || new Date().toISOString(),
      coachingJoiningDate: formVal.isCoachingStudent
        ? (this.toIsoDate(formVal.isSchoolStudent ? (formVal.coachingJoiningDate || formVal.joiningDate) : formVal.joiningDate) || new Date().toISOString())
        : null,
      parentWhatsAppPhone: cleanPhone,
      aadhaarNumber: formVal.aadhaarNumber ? formVal.aadhaarNumber.trim() : null,
      penNumber: formVal.penNumber ? formVal.penNumber.trim() : null,
      apaarId: formVal.apaarId ? formVal.apaarId.trim() : null,
      category: formVal.category || 'General',
      religion: formVal.religion || null,
      emergencyContactName: formVal.emergencyContactName ? formVal.emergencyContactName.trim() : null,
      emergencyContactPhone: formVal.emergencyContactPhone ? formVal.emergencyContactPhone.trim() : null,
      previousSchoolName: formVal.previousSchoolName ? formVal.previousSchoolName.trim() : null,
      previousBoard: formVal.previousBoard || null,
      customFieldsJson: (() => {
        const cfVal = { ...(this.customFieldsForm.value || {}) };
        if (formVal.address && String(formVal.address).trim()) {
          const permCf = this.customFieldDefinitions.find(
            cf => cf.fieldLabel?.toLowerCase().includes('permanent address') || cf.fieldKey?.toLowerCase() === 'permanent_address'
          );
          if (permCf) {
            cfVal[permCf.fieldKey] = String(formVal.address).trim();
          }
        }
        return this.customFieldsService.serializeCustomFields(cfVal);
      })(),
      linkedSiblingStudentId: (formVal.linkSibling && this.siblingInfo?.studentId) ? this.siblingInfo.studentId : null,
      siblingRelationship: (formVal.linkSibling && this.siblingInfo?.studentId) ? (formVal.siblingRelationship || null) : null,
      siblingDiscountPercent: (formVal.linkSibling && this.siblingInfo?.studentId) ? (Number(formVal.siblingDiscountPercent) || 0) : null,
      siblingDiscountNotes: (formVal.linkSibling && this.siblingInfo?.studentId) ? (formVal.siblingDiscountNotes?.trim() || null) : null,
      admissionOffer: this.isEditMode ? null : this.buildAdmissionOfferPayload(),
      profilePhoto: this.selectedPhotoData
        ?? (this.isEditMode && this.selectedStudent?.profilePhoto ? this.selectedStudent.profilePhoto : null)
    };

    const parseErrorMsg = (err: any, fallback: string): string => {
      if (err?.error?.message) return err.error.message;
      if (err?.error?.errors && typeof err.error.errors === 'object') {
        const msgs: string[] = [];
        for (const key of Object.keys(err.error.errors)) {
          const val = err.error.errors[key];
          if (Array.isArray(val)) msgs.push(...val);
          else if (typeof val === 'string') msgs.push(val);
        }
        if (msgs.length > 0) return msgs.join('\n');
      }
      if (err?.error?.title) return err.error.title;
      if (err?.message) return err.message;
      return fallback;
    };

    if (this.isEditMode && this.selectedStudent) {
      this.coachingService.updateStudent(this.selectedStudent.id, payload).subscribe({
        next: () => {
          if (this.isAdmissionDialogMode) {
            this.saving = false;
            this.admissionDialogRef?.close(true);
            return;
          }

          this.saving = false;
          this.showForm = false;
          this.isEditMode = false;
          this.selectedStudent = null;
          this.photoPreview = null;
          this.selectedPhotoData = null;
          this.studentForm.reset();
          this.loadStudents();
          this.scrollToTop();
          this.confirmDialog.alert('Student Updated', 'Student record updated successfully!', 'success');
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Update Failed', parseErrorMsg(err, 'Failed to update student.'), 'danger');
        }
      });
    } else {
      const autoInvoiceEnabled = !!formVal.autoGenerateInvoiceOnAdmission;
      const invoiceCoverage = formVal.admissionInvoiceCoverage === 'CatchUpFromDoj' ? 'CatchUpFromDoj' : 'JoiningMonth';
      const billingCycle = Number(formVal.admissionBillingCycle) || 1;
      const applyStrictCutoff = !!formVal.admissionApplyStrictCutoff;
      const isBackdated = this.isBackdatedAdmissionDoj;
      const dojParts = this.admissionEffectiveDojParts;
      const curParts = this.currentIstDateParts;
      const admittedName = formVal.studentName?.trim() || 'Student';

      const finishCreateReset = () => {
        this.saving = false;
        this.showForm = false;
        this.photoPreview = null;
        this.selectedPhotoData = null;
        this.admissionKitRows = [];
        this.selectedKitItemId = '';
        this.totalKitPayable = 0;
        const initSch = this.authService.hasSchoolModule();
        const initCoach = this.authService.hasCoachingModule();
        this.studentForm.reset({
          isSchoolStudent: initSch,
          isCoachingStudent: initCoach,
          joiningDate: this.formatDateForInput(new Date()),
          coachingJoiningDate: '',
          isHostelStudent: false,
          isLibraryMember: false,
          libraryCardNumber: '',
          libraryMembershipType: 'Standard Book Lending',
          maxLibraryBooks: 2,
          monthlyLibraryFee: 0,
          isTransportStudent: false,
          transportRouteId: '',
          transportRouteStopId: '',
          transportPickupDropType: 'Both',
          monthlyTransportFare: 0,
          isIssueAdmissionKit: false,
          kitPaymentStatus: 'AddedToFeeBill',
          kitPaymentMode: 'Cash',
          gender: 'Male',
          autoGenerateInvoiceOnAdmission: true,
          admissionInvoiceCoverage: 'JoiningMonth',
          admissionBillingCycle: 1,
          admissionApplyStrictCutoff: false
        });
        this.resetCustomOfferDefaults();
        this.resetCustomFieldsForm();
        this.lastAutoStopAddressToken = '';
        this.syncTransportValidators(false);
        this.loadStudents();
        this.scrollToTop();
      };

      const navigateToCollectFee = (studentId: string, studentName: string) => {
        this.secureRoute.navigate(['/fees'], {
          studentId,
          studentName,
          from: 'students',
          printAdmissionAfterCollect: '1'
        });
      };

      this.coachingService.createStudent(payload).subscribe({
        next: (createdStudent: any) => {
          const createdId: string | undefined = createdStudent?.id;
          if (!autoInvoiceEnabled || !createdId) {
            finishCreateReset();
            this.confirmDialog.confirm(
              'Admission Confirmed',
              `${admittedName} has been registered and enrolled successfully!\n\nYou can print the Official Admission Confirmation Form right now for the parent/student.`,
              'Print Admission Form',
              'Done',
              'success'
            ).subscribe((printNow) => {
              if (printNow && createdStudent?.id) {
                this.openAdmissionFormDialog(createdStudent);
              }
            });
            return;
          }

          const resolvedBranchId = createdStudent?.branchId || this.authService.selectedBranchId() || null;
          const resolvedClassId = createdStudent?.isSchoolStudent ? (createdStudent?.classId || null) : null;
          const resolvedBatchId = createdStudent?.isCoachingStudent ? (createdStudent?.batchId || null) : null;
          const resolvedName = createdStudent?.studentName || admittedName;

          const billRequest$ = (invoiceCoverage === 'CatchUpFromDoj' && isBackdated)
            ? this.feesService.executeCatchUpInvoices({
                toYear: curParts.year,
                toMonth: curParts.month,
                catchUpMode: 'Monthly',
                scopeMode: 'all',
                classId: createdStudent?.classId || null,
                batchId: (!createdStudent?.classId && createdStudent?.batchId) ? createdStudent.batchId : null,
                branchId: resolvedBranchId,
                studentId: createdId,
                bypassAdmissionCutoff: !applyStrictCutoff,
                dueDate: null
              })
            : this.feesService.generateMonthlyInvoices({
                year: dojParts.year,
                month: dojParts.month,
                studentId: createdId,
                classId: resolvedClassId,
                batchId: resolvedBatchId,
                branchId: resolvedBranchId,
                billingCycle,
                dueDate: `${dojParts.year}-${String(dojParts.month).padStart(2, '0')}-10`,
                bypassAdmissionCutoff: !applyStrictCutoff
              });

          billRequest$.subscribe({
            next: (invRes: { generatedCount: number; skippedCount: number; message: string }) => {
              finishCreateReset();
              if ((invRes?.generatedCount || 0) > 0) {
                this.confirmDialog.confirm(
                  'Admission & Fee Invoice Ready',
                  `${resolvedName} registered & enrolled successfully!\n\n${invRes.message}\n\nClick "Collect Fee Now" to receive counter payment (Admission Form will open for print right after payment).`,
                  'Collect Fee Now',
                  'Done',
                  'success'
                ).subscribe((goToFees) => {
                  if (goToFees) {
                    navigateToCollectFee(createdId, resolvedName);
                  }
                });
              } else {
                this.confirmDialog.confirm(
                  'Admission Confirmed (Invoice Skipped)',
                  `${resolvedName} has been admitted successfully!\n\nAutomatic invoice was skipped:\n${invRes?.message || 'Check monthly cutoff policy or Fee Matrix configuration.'}\n\nYou can still print the Official Admission Form now or generate the invoice anytime from Fee Management.`,
                  'Print Admission Form',
                  'Done',
                  'warning'
                ).subscribe((printNow) => {
                  if (printNow) {
                    this.openAdmissionFormDialog(createdStudent);
                  }
                });
              }
            },
            error: (invErr: unknown) => {
              finishCreateReset();
              this.confirmDialog.confirm(
                'Admission Confirmed (Invoice Pending)',
                `${resolvedName} has been admitted successfully!\n\nAutomatic invoice could not be generated:\n${parseErrorMsg(invErr, 'Please verify Fee Structure Matrix and generate manually.')}\n\nNote: Student admission record is completely saved. Would you like to print the Admission Form?`,
                'Print Admission Form',
                'Done',
                'warning'
              ).subscribe((printNow) => {
                if (printNow) {
                  this.openAdmissionFormDialog(createdStudent);
                }
              });
            }
          });
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Admission Failed', parseErrorMsg(err, 'Failed to enroll student.'), 'danger');
        }
      });
    }
    }; // end executeSubmit

    const scrollToBillingCheckbox = () => {
      if (typeof document === 'undefined') return;
      setTimeout(() => {
        const el = document.querySelector('.instant-invoice-card') as HTMLElement | null;
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    };

    if (!this.isEditMode && (!formVal.autoGenerateInvoiceOnAdmission || !formVal.admissionApplyStrictCutoff)) {
      const joiningMonthText = this.admissionJoiningMonthLabel;
      const dojParts = this.admissionEffectiveDojParts;
      const formattedDoj = `${String(dojParts.day).padStart(2, '0')}-${String(dojParts.month).padStart(2, '0')}-${dojParts.year}`;

      if (!formVal.autoGenerateInvoiceOnAdmission) {
        this.confirmDialog.bilingualConfirm({
          titleEn: 'Fee Invoice Auto-Generation is Unchecked',
          titleHi: 'तुरंत शुल्क चालान (Auto-Invoice) अनचेक है',
          messageEn: `<div><strong>You have not checked "Auto-Generate Fee Invoice Immediately on Admission".</strong></div><ul><li>If you continue now, the student admission will be saved <strong>without generating a joining fee invoice</strong>.</li><li>If you meant to create the fee invoice right now, click <strong>"Go Back &amp; Check Box"</strong>.</li></ul>`,
          messageHi: `<div><strong>आपने "Auto-Generate Fee Invoice Immediately on Admission" चेकबॉक्स चेक नहीं किया है।</strong></div><ul><li>अभी आगे बढ़ने पर छात्र का प्रवेश सेव हो जाएगा, लेकिन <strong>कोई शुल्क चालान (Invoice) तुरंत नहीं बनेगा</strong>।</li><li>यदि आप प्रवेश के साथ ही तुरंत बिल बनाना चाहते हैं, तो कृपया <strong>"वापस जाकर चेक करें"</strong> बटन दबाएँ।</li></ul>`,
          confirmTextEn: 'Save Without Invoice',
          confirmTextHi: 'बिना बिल के सेव करें',
          cancelTextEn: 'Go Back & Check Box',
          cancelTextHi: 'वापस जाकर चेक करें',
          type: 'warning'
        }).subscribe((confirmed) => {
          if (confirmed) executeSubmit();
          else scrollToBillingCheckbox();
        });
        return;
      }

      if (!formVal.admissionApplyStrictCutoff) {
        this.confirmDialog.bilingualConfirm({
          titleEn: 'Cutoff Rollover Policy Checkbox is Unchecked',
          titleHi: 'कटऑफ रोलओवर नियम (Cutoff Rollover) अनचेक है',
          messageEn: `<div><strong>"Enforce Monthly Admission Cutoff Rollover Policy" is currently unchecked.</strong></div><ul><li>Because it is unchecked, the fee invoice for <strong>${joiningMonthText}</strong> (Admission Date: <strong>${formattedDoj}</strong>) will be billed <strong>immediately</strong> regardless of the day of month.</li><li>If this admission is after your institute cutoff day and billing should roll over to the <strong>next month</strong>, click <strong>"Go Back &amp; Check Box"</strong> first.</li></ul>`,
          messageHi: `<div><strong>आपने "Enforce Monthly Admission Cutoff Rollover Policy" चेकबॉक्स चेक नहीं किया है।</strong></div><ul><li>यह अनचेक होने के कारण, प्रवेश तिथि (<strong>${formattedDoj}</strong>) के आधार पर जुड़ने वाले माह (<strong>${joiningMonthText}</strong>) का शुल्क चालान <strong>अभी तुरंत</strong> कट जाएगा।</li><li>यदि प्रवेश महीने की कटऑफ तारीख के बाद का है और आप चाहते हैं कि बिल <strong>अगले महीने</strong> से बने, तो पहले <strong>"वापस जाकर चेक करें"</strong> दबाकर बॉक्स टिक करें।</li></ul>`,
          confirmTextEn: 'Proceed & Bill Now',
          confirmTextHi: 'हाँ, अभी बिल सहित सेव करें',
          cancelTextEn: 'Go Back & Check Box',
          cancelTextHi: 'वापस जाकर चेक करें',
          type: 'warning'
        }).subscribe((confirmed) => {
          if (confirmed) executeSubmit();
          else scrollToBillingCheckbox();
        });
        return;
      }
    }

    executeSubmit();
  }

  deleteStudent(student: any): void {
    this.confirmDialog.danger(
      'Delete / Revoke Student Admission',
      `Are you sure you want to delete / archive student "${student.studentName}"?\n\n• Hostel beds and transport bus seats will be immediately freed up for other students.\n• Historical fee receipts, vouchers, and audit trails will remain safely preserved for financial compliance.`,
      'Delete & Revoke Admission'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.loading = true;
        this.coachingService.deleteStudent(student.id).subscribe({
          next: () => {
            this.loadStudents();
            this.confirmDialog.alert('Admission Revoked', `Student "${student.studentName}" has been removed from active roster. Allocated hostel beds and transport seats have been released.`, 'success');
          },
          error: (err) => {
            this.loading = false;
            this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Failed to delete student.', 'danger');
          }
        });
      }
    });
  }

  // ── 1-Click Coaching Enrollment for School Students ──────

  get enrolledFilteredBatches(): BatchDto[] {
    if (!this.enrollingFilterClassId) return this.batches;
    const selectedClass = this.schoolClasses.find(c => (c.id || '').toLowerCase() === this.enrollingFilterClassId.toLowerCase());
    const className = (selectedClass?.name || '').toLowerCase();
    const filtered = this.batches.filter(b => {
      // 1. If batch is a composite/range batch (e.g. "Class 1st To Class 5th"), strictly check range
      const rangeMatch = b.name.match(/class\s*(\d+)(?:st|nd|rd|th)?\s*(?:to|-)\s*(?:class\s*)?(\d+)(?:st|nd|rd|th)?/i);
      if (rangeMatch) {
        const start = parseInt(rangeMatch[1], 10);
        const end = parseInt(rangeMatch[2], 10);
        const classNumMatch = className.match(/(\d+)/);
        if (classNumMatch) {
          const num = parseInt(classNumMatch[1], 10);
          return num >= Math.min(start, end) && num <= Math.max(start, end);
        }
        return false;
      }

      // 2. Single Class Batch: exact match by classId or class name
      if (b.classId && (b.classId || '').toLowerCase() === this.enrollingFilterClassId.toLowerCase()) return true;
      if (b.classId && className && b.name.toLowerCase().includes(className)) return true;

      // 3. General Multi-Class batch without class restriction
      if (!b.classId) return true;

      return false;
    });
    return filtered.length > 0 ? filtered : this.batches;
  }

  onEnrollingFilterClassChange(): void {
    const list = this.enrolledFilteredBatches;
    if (list.length > 0) {
      this.enrollingBatchId = list[0].id;
      this.fetchEnrollingCoachingRoll(this.enrollingBatchId);
    } else {
      this.enrollingBatchId = '';
      this.enrollingCoachingRollNumber = '';
    }
  }

  openEnrollCoachingModal(student: any): void {
    this.enrollingStudent = student;
    this.enrollingFilterClassId = student.classId || '';
    const initialBatches = this.enrolledFilteredBatches;
    this.enrollingBatchId = initialBatches.length > 0 ? initialBatches[0].id : (this.batches.length > 0 ? this.batches[0].id : '');
    this.enrollingCustomFee = null;
    this.enrollingCoachingJoiningDate = this.formatDateForInput(new Date());
    this.enrollingCoachingRollNumber = '';
    this.enrollCoachingModalOpen = true;
    if (this.enrollingBatchId) {
      this.fetchEnrollingCoachingRoll(this.enrollingBatchId);
    }
  }

  onEnrollingBatchChange(batchId: string): void {
    this.enrollingBatchId = batchId;
    if (batchId) {
      this.fetchEnrollingCoachingRoll(batchId);
    } else {
      this.enrollingCoachingRollNumber = '';
    }
  }

  fetchEnrollingCoachingRoll(batchId: string): void {
    this.enrollingRollNumberLoading = true;
    this.coachingService.getNextRollNumber(batchId).subscribe({
      next: (res) => {
        this.enrollingRollNumberLoading = false;
        this.enrollingCoachingRollNumber = res.rollNumber;
      },
      error: () => {
        this.enrollingRollNumberLoading = false;
      }
    });
  }

  closeEnrollCoachingModal(): void {
    this.enrollCoachingModalOpen = false;
    this.enrollingStudent = null;
    this.enrollingBatchId = '';
    this.enrollingCoachingRollNumber = '';
    this.enrollingCoachingJoiningDate = '';
    this.enrollingCustomFee = null;
  }

  confirmEnrollCoaching(): void {
    if (!this.enrollingStudent || !this.enrollingBatchId) return;

    const studentName = this.enrollingStudent.studentName;
    const batch = this.batches.find(b => b.id === this.enrollingBatchId);
    const batchName = batch ? batch.name : 'Selected Batch';
    const rollText = this.enrollingCoachingRollNumber
      ? `Coaching Roll: ${this.enrollingCoachingRollNumber}`
      : 'Auto-generated Batch Roll';
    const feeText = (this.enrollingCustomFee != null && this.enrollingCustomFee > 0)
      ? `Custom Fee: ₹${this.enrollingCustomFee}/month`
      : `Standard Fee: ₹${batch?.standardMonthlyFee || 0}/month`;

    this.confirmDialog.confirm(
      'Confirm Coaching Enrollment',
      `Are you sure you want to enroll student "${studentName}" into coaching batch "${batchName}"?\n• ${rollText}\n• ${feeText}`,
      'Confirm & Enroll',
      'Cancel',
      'info'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.enrollingLoading = true;
      this.schoolService.enrollSchoolStudentInCoaching({
        studentId: this.enrollingStudent.id,
        batchId: this.enrollingBatchId,
        coachingRollNumber: this.enrollingCoachingRollNumber || undefined,
        customMonthlyFee: this.enrollingCustomFee || undefined,
        coachingJoiningDate: this.enrollingCoachingJoiningDate || undefined
      }).subscribe({
        next: (res: any) => {
          this.enrollingLoading = false;
          this.closeEnrollCoachingModal();
          this.scrollToTop();
          this.confirmDialog.alert(
            'Enrolled into Coaching!',
            `Student "${studentName}" has been successfully enrolled into ${res.batchName} with Coaching Roll Number: ${res.coachingRollNumber}. Initial monthly fee invoice created.`,
            'success'
          );
          this.loadStudents();
        },
        error: (err: any) => {
          this.enrollingLoading = false;
          this.confirmDialog.alert('Enrollment Failed', err?.error?.message || 'Failed to enroll student into coaching batch.', 'danger');
        }
      });
    });
  }

  openAadhaarQrScanner(): void {
    const ref = this.dialog.open(AadhaarQrScannerDialogComponent, {
      width: '620px',
      maxWidth: '95vw',
      panelClass: 'clean-dialog-panel'
    });

    ref.afterClosed().subscribe((data: ParsedAadhaarData | null) => {
      if (!data) return;

      const patch: Record<string, any> = {};
      if (data.studentName) patch['studentName'] = data.studentName.toUpperCase();
      if (data.gender) patch['gender'] = data.gender;
      if (data.dateOfBirth) patch['dateOfBirth'] = data.dateOfBirth;
      if (data.parentName) patch['parentName'] = data.parentName.toUpperCase();
      if (data.aadhaarNumber) patch['aadhaarNumber'] = data.aadhaarNumber;
      if (data.country) patch['country'] = data.country.toUpperCase();
      if (data.state) patch['state'] = data.state.toUpperCase();
      if (data.district) patch['district'] = data.district.toUpperCase();
      if (data.block) patch['block'] = data.block.toUpperCase();
      if (data.cityOrVillage) patch['cityOrVillage'] = data.cityOrVillage.toUpperCase();
      if (data.pinCode) patch['pinCode'] = data.pinCode;
      if (data.houseStreet) patch['houseStreet'] = data.houseStreet.toUpperCase();
      if (data.fullAddress) patch['address'] = data.fullAddress.toUpperCase();

      this.studentForm.patchValue(patch);
      this.studentForm.markAsDirty();
      this.cdr.markForCheck();

      const filledCount = Object.keys(patch).length;
      const last4Note = !data.aadhaarNumber && data.aadhaarLast4
        ? ` (Secure QR masked Aadhaar ends in ${data.aadhaarLast4} — please enter full 12-digit Aadhaar if required.)`
        : '';

      this.confirmDialog.alert(
        'Aadhaar Details Auto-Filled',
        `Successfully populated ${filledCount} field(s) including address from Aadhaar QR! Please review and save.${last4Note}`,
        'success'
      );
    });
  }
}
