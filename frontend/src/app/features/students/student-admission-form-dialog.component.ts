import { Component, Inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { CoachingService, Student360Data } from '../../core/services/coaching.service';
import { TenantDto, TenantService } from '../../core/services/tenant.service';
import { CustomFieldDefinitionDto, CustomFieldsService } from '../../core/services/custom-fields.service';

export interface AdmissionFormDialogData {
  studentId: string;
  student?: any;
  preloaded360?: Student360Data | null;
}

@Component({
  selector: 'app-student-admission-form-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    MatSlideToggleModule,
    MatButtonToggleModule
  ],
  changeDetection: ChangeDetectionStrategy.Default,
  template: `
    <div class="adm-dialog-wrap">
      <!-- Light-Blue Gradient Header (AGENTS.md Standard) -->
      <div class="modal-header no-print">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>assignment_ind</mat-icon>
          </div>
          <div class="header-titles">
            <h2 class="modal-title">Admission Record &amp; Enrollment Form (प्रवेश पत्र)</h2>
            <p class="modal-subtitle">
              <strong>{{ student?.studentName || data.student?.studentName || 'Student' }}</strong>
              @if (classOrBatchSubtitle) {
                <span> &bull; {{ classOrBatchSubtitle }}</span>
              }
              @if (student?.admissionNumber) {
                <span> &bull; Adm No: {{ student?.admissionNumber }}</span>
              }
            </p>
          </div>
        </div>
        <button type="button" (click)="dialogRef.close()" class="close-btn" matTooltip="Close" mat-icon-button aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Loader -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" color="primary" class="no-print"></mat-progress-bar>
      }

      <!-- Print Options Toolbar -->
      <form [formGroup]="printOptionsForm" class="adm-toolbar no-print">
        <div class="toolbar-toggles">
          <mat-button-toggle-group formControlName="language" class="lang-toggle">
            <mat-button-toggle value="BILINGUAL">Bilingual (EN/HI)</mat-button-toggle>
            <mat-button-toggle value="EN">English</mat-button-toggle>
          </mat-button-toggle-group>

          <mat-slide-toggle formControlName="includeFeeSummary" color="primary">
            <span class="toggle-text">Admission Fee Record</span>
          </mat-slide-toggle>

          <mat-slide-toggle formControlName="includeDocuments" color="primary">
            <span class="toggle-text">KYC Docs</span>
          </mat-slide-toggle>
        </div>

        <button type="button" class="print-btn" (click)="printForm()" [disabled]="loading || !student" matButton="filled">
          <mat-icon>print</mat-icon>
          <span>Print Admission Form (A4)</span>
        </button>
      </form>

      <!-- Printable A4 Preview Area -->
      <div class="adm-preview-area">
        @if (student) {
          <div id="admission-form-print" class="adm-sheet print-area">
            <!-- 1. Dynamic Institute Letterhead -->
            <div class="adm-letterhead">
              <div class="lh-left">
                @if (logoUrl && !logoFailed) {
                  <img [src]="logoUrl" alt="Institute Logo" class="lh-logo" (error)="logoFailed = true" />
                } @else {
                  <div class="lh-logo-fallback">
                    <mat-icon>school</mat-icon>
                  </div>
                }
              </div>
              <div class="lh-center">
                <h1 class="inst-name">{{ instituteName }}</h1>
                <div class="inst-scope-line">{{ scopeTagLine }}</div>
                @if (branchDisplayLine) {
                  <div class="inst-meta-line">{{ branchDisplayLine }}</div>
                }
                @if (contactDisplayLine) {
                  <div class="inst-meta-line">{{ contactDisplayLine }}</div>
                }
                @if (tenant?.affiliationNumber) {
                  <div class="inst-affil-badge">Affiliation / Reg. No.: {{ tenant?.affiliationNumber }}</div>
                }
              </div>
              <div class="lh-right">
                <div class="doc-badge">ADMISSION FORM</div>
                @if (student.isActive !== false) {
                  <div class="doc-confirmed-pill">&#10003; ADMISSION CONFIRMED</div>
                }
                <div class="doc-meta-item"><span>Session:</span> <strong>{{ academicSessionLabel }}</strong></div>
                <div class="doc-meta-item"><span>Adm. No.:</span> <strong>{{ student.admissionNumber || student.rollNumber || 'N/A' }}</strong></div>
                <div class="doc-meta-item"><span>Printed:</span> <strong>{{ printedDateIst }}</strong></div>
              </div>
            </div>

            <!-- 2. Form Title Strip -->
            <div class="adm-title-strip">
              <span class="title-en">OFFICIAL STUDENT ADMISSION &amp; ENROLLMENT RECORD</span>
              @if (isBilingual) {
                <span class="title-hi">आधिकारिक छात्र प्रवेश एवं नामांकन प्रपत्र</span>
              }
            </div>

            <!-- 3. Student Top Summary + Photo Frame -->
            <div class="adm-hero-grid">
              <div class="hero-fields">
                <div class="kv-grid">
                  <div class="kv-item">
                    <span class="kv-lbl">{{ isBilingual ? 'Student Name / छात्र का नाम' : 'Student Full Name' }}</span>
                    <strong class="kv-val name-highlight">{{ student.studentName }}</strong>
                  </div>
                  <div class="kv-item">
                    <span class="kv-lbl">{{ isBilingual ? 'Admission / SR No. / प्रवेश संख्या' : 'Admission / SR No.' }}</span>
                    <strong class="kv-val">{{ student.admissionNumber || '—' }}</strong>
                  </div>
                  <div class="kv-item">
                    <span class="kv-lbl">{{ isBilingual ? 'Date of Admission / प्रवेश तिथि' : 'Admission Date (IST)' }}</span>
                    <strong class="kv-val">{{ student.joiningDate ? (student.joiningDate | date:'dd MMM yyyy':'Asia/Kolkata') : '—' }}</strong>
                  </div>
                  <div class="kv-item">
                    <span class="kv-lbl">{{ isBilingual ? 'Enrollment Stream / संकाय' : 'Enrollment Stream' }}</span>
                    <strong class="kv-val">{{ streamSummary }}</strong>
                  </div>
                  @if (student.isSchoolStudent) {
                    <div class="kv-item">
                      <span class="kv-lbl">{{ isBilingual ? 'Class & Section / कक्षा व वर्ग' : 'Academic Class & Section' }}</span>
                      <strong class="kv-val">
                        {{ student.className || '—' }}{{ student.sectionName ? ' (Sec: ' + student.sectionName + ')' : '' }}
                      </strong>
                    </div>
                  }
                  @if (student.isSchoolStudent) {
                    <div class="kv-item">
                      <span class="kv-lbl">{{ isBilingual ? 'School Roll No. / क्रमांक' : 'School Roll Number' }}</span>
                      <strong class="kv-val">{{ student.schoolRollNumber || student.rollNumber || '—' }}</strong>
                    </div>
                  }
                  @if (student.isCoachingStudent && student.batchName) {
                    <div class="kv-item">
                      <span class="kv-lbl">{{ isBilingual ? 'Coaching Batch / कोचिंग बैच' : 'Coaching Batch' }}</span>
                      <strong class="kv-val">{{ student.batchName }}{{ student.batchSubject ? ' (' + student.batchSubject + ')' : '' }}</strong>
                    </div>
                  }
                  @if (student.isCoachingStudent) {
                    <div class="kv-item">
                      <span class="kv-lbl">Coaching Roll No.</span>
                      <strong class="kv-val">{{ student.coachingRollNumber || student.rollNumber || '—' }}</strong>
                    </div>
                  }
                  <div class="kv-item">
                    <span class="kv-lbl">Status / Branch</span>
                    <strong class="kv-val">
                      {{ student.isActive !== false ? 'Active Enrolled' : 'Inactive / Left' }}
                      @if (effectiveBranchName) {
                        <span> &bull; {{ effectiveBranchName }}</span>
                      }
                    </strong>
                  </div>
                </div>
              </div>

              <div class="hero-photo-col">
                <div class="photo-box">
                  @if (studentPhotoUrl && !studentPhotoFailed) {
                    <img [src]="studentPhotoUrl" alt="Student Photo" class="student-photo" (error)="studentPhotoFailed = true" />
                  } @else {
                    <div class="photo-placeholder">
                      <mat-icon>person</mat-icon>
                      <span>PASSPORT PHOTO</span>
                    </div>
                  }
                </div>
                <div class="status-pill-print" [class.inactive]="student.isActive === false">
                  {{ student.isActive !== false ? '✓ CONFIRMED' : 'INACTIVE' }}
                </div>
              </div>
            </div>

            <!-- 4. Personal & Statutory Details -->
            <div class="adm-section">
              <div class="sec-hdr">
                <span>A. Student Personal &amp; Statutory Details</span>
                @if (isBilingual) { <span class="sec-hi">(व्यक्तिगत एवं वैधानिक विवरण)</span> }
              </div>
              <table class="info-table">
                <tbody>
                  <tr>
                    <td class="lbl">Date of Birth {{ isBilingual ? '/ जन्म तिथि' : '' }}</td>
                    <td class="val">{{ student.dateOfBirth ? (student.dateOfBirth | date:'dd MMM yyyy':'Asia/Kolkata') : '—' }}{{ student.age ? ' (' + student.age + ' yrs)' : '' }}</td>
                    <td class="lbl">Gender {{ isBilingual ? '/ लिंग' : '' }}</td>
                    <td class="val">{{ student.gender || '—' }}</td>
                  </tr>
                  <tr>
                    <td class="lbl">Blood Group {{ isBilingual ? '/ रक्त समूह' : '' }}</td>
                    <td class="val">{{ student.bloodGroup || '—' }}</td>
                    <td class="lbl">Category / Religion {{ isBilingual ? '/ वर्ग व धर्म' : '' }}</td>
                    <td class="val">{{ student.category || '—' }}{{ student.religion ? ' / ' + student.religion : '' }}</td>
                  </tr>
                  <tr>
                    <td class="lbl">Aadhaar Number {{ isBilingual ? '/ आधार सं.' : '' }}</td>
                    <td class="val">{{ student.aadhaarNumber || '—' }}</td>
                    <td class="lbl">PEN / APAAR ID</td>
                    <td class="val">
                      {{ student.penNumber || '—' }}
                      @if (student.apaarId) { <span> / {{ student.apaarId }}</span> }
                    </td>
                  </tr>
                  @if (student.previousSchoolName || student.previousBoard) {
                    <tr>
                      <td class="lbl">Previous School {{ isBilingual ? '/ पिछला विद्यालय' : '' }}</td>
                      <td class="val">{{ student.previousSchoolName || '—' }}</td>
                      <td class="lbl">Previous Board</td>
                      <td class="val">{{ student.previousBoard || '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- 5. Parent / Guardian & Contact Details -->
            <div class="adm-section">
              <div class="sec-hdr">
                <span>B. Parent / Guardian &amp; Residential Address</span>
                @if (isBilingual) { <span class="sec-hi">(अभिभावक एवं स्थायी पता)</span> }
              </div>
              <table class="info-table">
                <tbody>
                  <tr>
                    <td class="lbl">Father's / Guardian Name {{ isBilingual ? '/ पिता का नाम' : '' }}</td>
                    <td class="val">{{ student.parentName || '—' }}</td>
                    <td class="lbl">Mother's Name {{ isBilingual ? '/ माता का नाम' : '' }}</td>
                    <td class="val">{{ student.motherName || '—' }}</td>
                  </tr>
                  <tr>
                    <td class="lbl">WhatsApp / Primary Mobile {{ isBilingual ? '/ मोबाइल' : '' }}</td>
                    <td class="val"><strong>{{ student.parentWhatsAppPhone || '—' }}</strong></td>
                    <td class="lbl">Emergency Contact {{ isBilingual ? '/ आपातकालीन नं.' : '' }}</td>
                    <td class="val">
                      {{ student.emergencyContactName || '—' }}{{ student.emergencyContactPhone ? ' (' + student.emergencyContactPhone + ')' : '' }}
                    </td>
                  </tr>
                  <tr>
                    <td class="lbl">Permanent Address {{ isBilingual ? '/ स्थायी पता' : '' }}</td>
                    <td class="val" colspan="3">{{ student.address || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- 6. Facilities & Siblings (Only if present) -->
            @if (hasFacilitiesOrSiblings) {
              <div class="adm-section">
                <div class="sec-hdr">
                  <span>C. Campus Facilities &amp; Family Links</span>
                  @if (isBilingual) { <span class="sec-hi">(परिवहन, छात्रावास एवं सहोदर विवरण)</span> }
                </div>
                <table class="info-table">
                  <tbody>
                    @if (data360?.facilities?.hasTransport) {
                      <tr>
                        <td class="lbl">Transport Route</td>
                        <td class="val">{{ data360?.facilities?.routeName || 'Assigned' }}{{ data360?.facilities?.vehicleNumber ? ' (' + data360?.facilities?.vehicleNumber + ')' : '' }}</td>
                        <td class="lbl">Stop &amp; Monthly Fee</td>
                        <td class="val">
                          {{ data360?.facilities?.stopName || '—' }}
                          @if (data360?.facilities?.transportMonthlyFee) {
                            <span> &bull; ₹{{ data360?.facilities?.transportMonthlyFee | number:'1.0-0' }}/mo</span>
                          }
                        </td>
                      </tr>
                    }
                    @if (data360?.facilities?.hasHostel) {
                      <tr>
                        <td class="lbl">Hostel Allocation</td>
                        <td class="val">{{ data360?.facilities?.hostelName || 'Assigned' }} (Room {{ data360?.facilities?.roomNumber || '—' }}, Bed {{ data360?.facilities?.bedCode || '—' }})</td>
                        <td class="lbl">Hostel Monthly Rent</td>
                        <td class="val">{{ data360?.facilities?.monthlyBedRent ? ('₹' + (data360?.facilities?.monthlyBedRent | number:'1.0-0') + '/mo') : '—' }}</td>
                      </tr>
                    }
                    @if (student.isLibraryMember) {
                      <tr>
                        <td class="lbl">Library Membership</td>
                        <td class="val" colspan="3">Enrolled Library Member</td>
                      </tr>
                    }
                    @if (data360?.siblings && data360!.siblings.length > 0) {
                      <tr>
                        <td class="lbl">Enrolled Siblings</td>
                        <td class="val" colspan="3">
                          @for (sib of data360!.siblings; track sib.studentId; let isLast = $last) {
                            <span><strong>{{ sib.studentName }}</strong> ({{ sib.className || 'Student' }}{{ sib.sectionName ? '-' + sib.sectionName : '' }}, Roll: {{ sib.rollNumber }}){{ isLast ? '' : ', ' }}</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            <!-- 7. Custom Admission Fields (If configured for tenant) -->
            @if (resolvedCustomFields.length > 0) {
              <div class="adm-section">
                <div class="sec-hdr">
                  <span>D. Additional Institute Details</span>
                  @if (isBilingual) { <span class="sec-hi">(अतिरिक्त विवरण)</span> }
                </div>
                <table class="info-table">
                  <tbody>
                    @for (pair of customFieldPairs; track $index) {
                      <tr>
                        <td class="lbl">{{ pair[0].label }}</td>
                        <td class="val" [attr.colspan]="pair.length === 1 ? 3 : 1">{{ pair[0].value }}</td>
                        @if (pair.length > 1) {
                          <td class="lbl">{{ pair[1].label }}</td>
                          <td class="val">{{ pair[1].value }}</td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            <!-- 8. KYC Documents Checklist (Optional Toggle) -->
            @if (printOptionsForm.get('includeDocuments')?.value) {
              <div class="adm-section">
                <div class="sec-hdr">
                  <span>Submitted KYC &amp; Admission Documents</span>
                  @if (isBilingual) { <span class="sec-hi">(जमा किए गए दस्तावेज़)</span> }
                </div>
                @if (data360?.documents && data360!.documents.length > 0) {
                  <div class="docs-chips-wrap">
                    @for (doc of data360!.documents; track doc.id) {
                      <span class="doc-chip">
                        ✓ {{ doc.documentType || doc.title }}
                        @if (doc.createdAt) {
                          <small>({{ doc.createdAt | date:'dd MMM yyyy':'Asia/Kolkata' }})</small>
                        }
                      </span>
                    }
                  </div>
                } @else {
                  <div class="empty-note-box">No digital KYC documents uploaded yet (verify physical copies at office counter).</div>
                }
              </div>
            }

            <!-- 9. Initial Admission-Time Fee Record (Immutable Enrollment Snapshot) -->
            @if (printOptionsForm.get('includeFeeSummary')?.value && data360?.feeSummary) {
              <div class="adm-section">
                <div class="sec-hdr sec-hdr-split">
                  <div class="sec-hdr-title">
                    <span>Initial Admission Fee Record (At Enrollment)</span>
                    @if (isBilingual) { <span class="sec-hi">(प्रवेश समय का शुल्क विवरण)</span> }
                  </div>
                  @if (initialAdmissionInvoice; as admInvHdr) {
                    <span class="adm-inv-pill">{{ admInvHdr.invoiceNumber }} &bull; {{ admInvHdr.title }}</span>
                  }
                </div>
                @if (initialAdmissionInvoice; as admInv) {
                  <div class="fee-snapshot-grid">
                    <div class="fee-box">
                      <span>{{ isBilingual ? 'Admission Bill Total / प्रवेश शुल्क' : 'Admission Bill Total' }}</span>
                      <strong>₹{{ admInv.totalAmount | number:'1.2-2' }}</strong>
                    </div>
                    <div class="fee-box paid">
                      <span>{{ isBilingual ? 'Paid at Admission / जमा राशि' : 'Paid at Admission' }}</span>
                      <strong>₹{{ admInv.paidAmount | number:'1.2-2' }}</strong>
                    </div>
                    <div class="fee-box due">
                      <span>{{ isBilingual ? 'Admission Bill Balance / शेष' : 'Admission Bill Balance' }}</span>
                      <strong>₹{{ admInv.balanceAmount | number:'1.2-2' }}</strong>
                    </div>
                  </div>
                  @if (admInv.items && admInv.items.length > 0) {
                    <div class="adm-fee-heads-bar">
                      <span class="heads-lbl">{{ isBilingual ? 'Heads / मद:' : 'Breakup:' }}</span>
                      @for (item of admInv.items; track item.headName + '-' + $index) {
                        <span class="adm-head-chip">{{ item.headName }}: <strong>₹{{ item.amount | number:'1.0-2' }}</strong></span>
                      }
                    </div>
                  }
                  <div class="adm-fee-immutable-note">
                    Recorded on {{ formatIstDatetime(admInv.createdAt) }} &bull; Fixed initial enrollment bill record (subsequent monthly bills do not change admission totals).
                  </div>
                } @else {
                  <div class="empty-note-box">
                    &#10003; Admission Confirmed — No fee invoice was generated at enrollment yet (₹0.00 billed at admission).
                    @if (isBilingual) {
                      <span> (प्रवेश के समय कोई शुल्क चालान जारी नहीं किया गया।)</span>
                    }
                  </div>
                }
              </div>
            }

            <!-- 10. Parent Declaration & Authority Signatures -->
            <div class="adm-declaration">
              <div class="decl-title">
                Parent / Guardian Declaration
                @if (isBilingual) { <span>(अभिभावक घोषणा पत्र)</span> }
              </div>
              <p class="decl-text">
                I hereby declare that all information provided above in respect of my ward <strong>{{ student.studentName }}</strong> is true and accurate to the best of my knowledge. I agree to abide by the academic rules, attendance discipline, and fee regulations of <strong>{{ instituteName }}</strong>.
              </p>
              @if (isBilingual) {
                <p class="decl-text hi">
                  मैं प्रमाणित करता/करती हूँ कि मेरे पाल्य <strong>{{ student.studentName }}</strong> से संबंधित उपरोक्त समस्त जानकारी पूर्णतः सत्य है। मैं <strong>{{ instituteName }}</strong> के सभी अनुशासन एवं शुल्क नियमों का पालन करूँगा/करूँगी।
                </p>
              }
            </div>

            <div class="adm-signatures">
              <div class="sig-col">
                <div class="sig-space"></div>
                <div class="sig-line"></div>
                <div class="sig-title">Parent / Guardian Signature</div>
                <div class="sig-sub">Date: _______________</div>
              </div>

              <div class="sig-col center-seal">
                <div class="seal-box" [class.has-seal]="!!(officialSealUrl && !sealFailed)">
                  @if (officialSealUrl && !sealFailed) {
                    <img [src]="officialSealUrl" alt="Official Seal" class="seal-img" (error)="sealFailed = true" />
                  } @else {
                    <span>OFFICIAL<br>SEAL</span>
                  }
                </div>
              </div>

              <div class="sig-col right-auth">
                <div class="sig-space">
                  @if (digitalSignatureUrl && !signatureFailed) {
                    <img [src]="digitalSignatureUrl" alt="Authorized Signature" class="dig-sig-img" (error)="signatureFailed = true" />
                  }
                </div>
                <div class="sig-line"></div>
                <div class="sig-title">{{ authorityName }}</div>
                <div class="sig-sub">{{ authorityDesignation }}</div>
              </div>
            </div>

            <div class="adm-footer">
              <span>{{ instituteName }}@if (effectiveBranchName) { &bull; {{ effectiveBranchName }} } &bull; Official Computerized Admission Record &bull; Printed {{ printedTimestampIst }}</span>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .adm-dialog-wrap {
      display: flex;
      flex-direction: column;
      max-height: 92vh;
      width: 100%;
      background: #f8fafc;
      overflow: hidden;
    }

    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-shrink: 0;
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
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }

    .header-titles {
      min-width: 0;
    }

    .modal-title {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .modal-subtitle {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .modal-subtitle strong {
      color: #1e40af;
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
    }

    .close-btn:hover {
      color: #1e293b;
    }

    .adm-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding: 10px 20px;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    .toolbar-toggles {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;
    }

    .toggle-text {
      font-size: 0.8rem;
      font-weight: 600;
      color: #334155;
    }

    .print-btn {
      background: #1d4ed8 !important;
      color: #ffffff !important;
      font-weight: 600;
    }

    .adm-preview-area {
      flex: 1;
      overflow-y: auto;
      padding: 16px 20px 28px;
      background: #e2e8f0;
      display: flex;
      justify-content: center;
    }

    .adm-sheet {
      width: 100%;
      max-width: 820px;
      background: #ffffff;
      border: 2px solid #1e3a8a;
      border-top: 5px solid #1e3a8a;
      border-radius: 4px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
      padding: 16px 20px 14px;
      box-sizing: border-box;
      color: #0f172a;
      font-family: 'Segoe UI', Roboto, Arial, sans-serif;
      height: fit-content;
    }

    .adm-letterhead {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding-bottom: 10px;
      border-bottom: 2px solid #1e3a8a;
    }

    .lh-left {
      flex-shrink: 0;
    }

    .lh-logo {
      width: 68px;
      height: 68px;
      object-fit: contain;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      padding: 3px;
      background: #ffffff;
    }

    .lh-logo-fallback {
      width: 64px;
      height: 64px;
      border-radius: 10px;
      background: #eff6ff;
      color: #1e3a8a;
      border: 1px solid #bfdbfe;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .lh-logo-fallback mat-icon {
      font-size: 32px;
      width: 32px;
      height: 32px;
    }

    .lh-center {
      flex: 1;
      text-align: center;
      min-width: 0;
    }

    .inst-name {
      margin: 0;
      font-size: 19px;
      font-weight: 800;
      color: #1e3a8a;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      line-height: 1.2;
    }

    .inst-scope-line {
      font-size: 10px;
      font-weight: 700;
      color: #2563eb;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-top: 2px;
    }

    .inst-meta-line {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
      line-height: 1.3;
    }

    .inst-affil-badge {
      display: inline-block;
      margin-top: 4px;
      font-size: 10px;
      font-weight: 700;
      color: #1e40af;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 1px 8px;
      border-radius: 999px;
    }

    .lh-right {
      text-align: right;
      flex-shrink: 0;
      font-size: 10.5px;
      color: #334155;
      line-height: 1.45;
    }

    .doc-badge {
      display: inline-block;
      background: #1e3a8a;
      color: #ffffff;
      font-size: 10px;
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 4px;
      letter-spacing: 0.7px;
      margin-bottom: 4px;
    }

    .doc-confirmed-pill {
      display: block;
      width: fit-content;
      margin-left: auto;
      margin-bottom: 4px;
      background: #dcfce7;
      color: #166534;
      border: 1px solid #86efac;
      font-size: 9px;
      font-weight: 800;
      padding: 1.5px 7px;
      border-radius: 999px;
      letter-spacing: 0.4px;
    }

    .doc-meta-item span {
      color: #64748b;
    }

    .adm-title-strip {
      margin: 10px 0 12px;
      padding: 6px 12px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
    }

    .title-en {
      font-size: 12px;
      font-weight: 800;
      color: #1e3a8a;
      letter-spacing: 0.5px;
    }

    .title-hi {
      font-size: 11.5px;
      font-weight: 700;
      color: #1d4ed8;
    }

    .adm-hero-grid {
      display: flex;
      gap: 14px;
      align-items: stretch;
      margin-bottom: 12px;
    }

    .hero-fields {
      flex: 1;
      min-width: 0;
    }

    .kv-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 7px 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
    }

    .kv-item {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .kv-lbl {
      font-size: 9.5px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }

    .kv-val {
      font-size: 12px;
      color: #0f172a;
      word-break: break-word;
      margin-top: 1px;
    }

    .name-highlight {
      color: #1e3a8a;
      font-size: 13px;
    }

    .hero-photo-col {
      width: 116px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 5px;
    }

    .photo-box {
      width: 106px;
      height: 120px;
      border: 1.5px solid #94a3b8;
      border-radius: 6px;
      overflow: hidden;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .student-photo {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .photo-placeholder {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      color: #94a3b8;
      font-size: 9px;
      font-weight: 700;
      text-align: center;
    }

    .photo-placeholder mat-icon {
      font-size: 38px;
      width: 38px;
      height: 38px;
    }

    .status-pill-print {
      font-size: 9px;
      font-weight: 800;
      padding: 2px 9px;
      border-radius: 999px;
      background: #dcfce7;
      color: #166534;
      border: 1px solid #86efac;
      letter-spacing: 0.4px;
      white-space: nowrap;
      text-align: center;
    }

    .status-pill-print.inactive {
      background: #fee2e2;
      color: #991b1b;
      border-color: #fca5a5;
    }

    .adm-section {
      margin-bottom: 9px;
    }

    .sec-hdr {
      background: linear-gradient(135deg, #eff6ff 0%, #f1f5f9 100%);
      border: 1px solid #cbd5e1;
      border-bottom: none;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 800;
      color: #1e3a8a;
      display: flex;
      align-items: center;
      gap: 6px;
      border-top-left-radius: 5px;
      border-top-right-radius: 5px;
    }

    .sec-hdr-split {
      justify-content: space-between;
      flex-wrap: wrap;
    }

    .sec-hdr-title {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .adm-inv-pill {
      font-size: 9.5px;
      font-weight: 700;
      color: #1d4ed8;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 999px;
      padding: 1px 8px;
    }

    .sec-hi {
      font-weight: 600;
      color: #475569;
      font-size: 10.5px;
    }

    .info-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }

    .info-table td {
      border: 1px solid #cbd5e1;
      padding: 5px 9px;
      vertical-align: top;
    }

    .info-table td.lbl {
      width: 21%;
      background: #f8fafc;
      color: #475569;
      font-weight: 600;
      font-size: 10.5px;
    }

    .info-table td.val {
      width: 29%;
      color: #0f172a;
      font-weight: 500;
    }

    .docs-chips-wrap {
      border: 1px solid #cbd5e1;
      padding: 7px 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      background: #ffffff;
    }

    .doc-chip {
      font-size: 10.5px;
      font-weight: 600;
      background: #f0fdf4;
      color: #166534;
      border: 1px solid #bbf7d0;
      border-radius: 999px;
      padding: 2px 9px;
    }

    .empty-note-box {
      border: 1px solid #cbd5e1;
      padding: 7px 10px;
      font-size: 11px;
      color: #64748b;
      font-style: italic;
    }

    .fee-snapshot-grid {
      border: 1px solid #cbd5e1;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      background: #ffffff;
    }

    .fee-box {
      padding: 7px 10px;
      border-right: 1px solid #cbd5e1;
      border-top: 2px solid #2563eb;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .fee-box.paid {
      border-top-color: #16a34a;
      background: #f0fdf4;
    }

    .fee-box.due {
      border-top-color: #dc2626;
      background: #fef2f2;
    }

    .fee-box:last-child {
      border-right: none;
    }

    .fee-box span {
      font-size: 10px;
      font-weight: 600;
      color: #64748b;
    }

    .fee-box strong {
      font-size: 13px;
      color: #0f172a;
    }

    .fee-box.paid strong {
      color: #15803d;
    }

    .fee-box.due strong {
      color: #b91c1c;
    }

    .adm-fee-heads-bar {
      border: 1px solid #cbd5e1;
      border-top: none;
      background: #f8fafc;
      padding: 5px 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }

    .heads-lbl {
      font-size: 10px;
      font-weight: 700;
      color: #475569;
      margin-right: 2px;
    }

    .adm-head-chip {
      font-size: 10px;
      color: #1e293b;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 1.5px 7px;
    }

    .adm-head-chip strong {
      color: #1e3a8a;
    }

    .adm-fee-immutable-note {
      border: 1px solid #cbd5e1;
      border-top: none;
      background: #f1f5f9;
      padding: 3px 10px;
      font-size: 9.5px;
      color: #475569;
      font-style: italic;
    }

    .adm-declaration {
      margin-top: 8px;
      padding: 8px 10px;
      border: 1px dashed #94a3b8;
      border-radius: 6px;
      background: #f8fafc;
    }

    .decl-title {
      font-size: 11px;
      font-weight: 800;
      color: #1e3a8a;
      margin-bottom: 3px;
    }

    .decl-text {
      margin: 0;
      font-size: 10.5px;
      color: #334155;
      line-height: 1.45;
    }

    .decl-text.hi {
      margin-top: 3px;
      color: #475569;
    }

    .adm-signatures {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      margin-top: 14px;
      padding-top: 6px;
    }

    .sig-col {
      width: 210px;
      text-align: center;
    }

    .sig-col.center-seal {
      width: 110px;
      display: flex;
      justify-content: center;
    }

    .sig-space {
      height: 40px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      margin-bottom: 4px;
    }

    .sig-line {
      border-bottom: 1px solid #334155;
      margin-bottom: 4px;
    }

    .sig-title {
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
    }

    .sig-sub {
      font-size: 10px;
      color: #64748b;
    }

    .seal-box {
      width: 74px;
      height: 74px;
      border: 1.5px dashed #94a3b8;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      font-size: 9px;
      font-weight: 700;
      color: #94a3b8;
      overflow: hidden;
    }

    .seal-box.has-seal {
      border-color: transparent;
    }

    .seal-img {
      max-width: 70px;
      max-height: 70px;
      object-fit: contain;
      mix-blend-mode: multiply;
    }

    .dig-sig-img {
      max-height: 38px;
      max-width: 135px;
      object-fit: contain;
      mix-blend-mode: multiply;
    }

    .adm-footer {
      margin-top: 12px;
      background: #1e3a8a;
      color: #ffffff;
      text-align: center;
      padding: 6px 10px;
      font-size: 9.5px;
      border-radius: 4px;
    }

    /* Mobile screen only — never apply to print A4 viewport */
    @media screen and (max-width: 768px) {
      .adm-preview-area {
        padding: 10px;
      }

      .adm-sheet {
        padding: 12px;
      }

      .adm-letterhead {
        flex-direction: column;
        text-align: center;
      }

      .lh-right {
        text-align: center;
      }

      .doc-confirmed-pill {
        margin-left: auto;
        margin-right: auto;
      }

      .adm-hero-grid {
        flex-direction: column-reverse;
        align-items: center;
      }

      .kv-grid {
        grid-template-columns: repeat(2, 1fr);
        width: 100%;
      }

      .info-table td.lbl,
      .info-table td.val {
        display: block;
        width: 100%;
      }

      .fee-snapshot-grid {
        grid-template-columns: 1fr;
      }

      .fee-box {
        border-right: none;
        border-bottom: 1px solid #cbd5e1;
      }

      .fee-box:last-child {
        border-bottom: none;
      }

      .adm-signatures {
        flex-wrap: wrap;
        justify-content: center;
      }
    }

    @media screen and (max-width: 520px) {
      .kv-grid {
        grid-template-columns: 1fr;
      }
    }

    /* Compact Single-Page A4 Print Layout */
    @media print {
      .adm-sheet {
        border: 1.5px solid #1e3a8a !important;
        border-top: 4px solid #1e3a8a !important;
        padding: 10px 14px !important;
        box-shadow: none !important;
      }

      .adm-letterhead {
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        text-align: left !important;
        gap: 10px !important;
        padding-bottom: 7px !important;
      }

      .lh-logo {
        width: 56px !important;
        height: 56px !important;
      }

      .lh-logo-fallback {
        width: 54px !important;
        height: 54px !important;
      }

      .inst-name {
        font-size: 16px !important;
      }

      .inst-meta-line {
        font-size: 9.5px !important;
      }

      .lh-right {
        text-align: right !important;
        font-size: 9.5px !important;
      }

      .adm-title-strip {
        margin: 6px 0 8px !important;
        padding: 4px 10px !important;
      }

      .title-en {
        font-size: 10.5px !important;
      }

      .title-hi {
        font-size: 10px !important;
      }

      .adm-hero-grid {
        display: flex !important;
        flex-direction: row !important;
        align-items: stretch !important;
        gap: 10px !important;
        margin-bottom: 7px !important;
      }

      .kv-grid {
        grid-template-columns: repeat(3, 1fr) !important;
        gap: 4px 8px !important;
        padding: 6px 10px !important;
      }

      .kv-lbl {
        font-size: 8.5px !important;
      }

      .kv-val {
        font-size: 10.5px !important;
      }

      .hero-photo-col {
        width: 100px !important;
      }

      .photo-box {
        width: 92px !important;
        height: 102px !important;
      }

      .adm-section {
        margin-bottom: 6px !important;
        break-inside: avoid;
      }

      .sec-hdr {
        padding: 3px 8px !important;
        font-size: 10px !important;
      }

      .info-table {
        font-size: 10px !important;
      }

      .info-table td {
        display: table-cell !important;
        padding: 3px 7px !important;
      }

      .info-table td.lbl {
        width: 21% !important;
        font-size: 9.2px !important;
      }

      .info-table td.val {
        width: 29% !important;
        font-size: 10px !important;
      }

      .docs-chips-wrap {
        padding: 4px 8px !important;
        gap: 4px !important;
      }

      .doc-chip {
        font-size: 9.2px !important;
        padding: 1.5px 7px !important;
      }

      .fee-snapshot-grid {
        display: grid !important;
        grid-template-columns: repeat(3, 1fr) !important;
      }

      .fee-box {
        border-right: 1px solid #cbd5e1 !important;
        border-bottom: none !important;
        padding: 5px 8px !important;
      }

      .fee-box:last-child {
        border-right: none !important;
      }

      .fee-box span {
        font-size: 9px !important;
      }

      .fee-box strong {
        font-size: 11.5px !important;
      }

      .adm-fee-heads-bar {
        padding: 4px 8px !important;
      }

      .adm-head-chip {
        font-size: 9.2px !important;
        padding: 1px 6px !important;
      }

      .adm-fee-immutable-note {
        padding: 2px 8px !important;
        font-size: 8.5px !important;
      }

      .adm-declaration {
        margin-top: 6px !important;
        padding: 5px 8px !important;
        break-inside: avoid;
      }

      .decl-title {
        font-size: 10px !important;
        margin-bottom: 2px !important;
      }

      .decl-text {
        font-size: 9.2px !important;
        line-height: 1.35 !important;
      }

      .adm-signatures {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: nowrap !important;
        justify-content: space-between !important;
        margin-top: 8px !important;
        padding-top: 2px !important;
        break-inside: avoid;
      }

      .sig-space {
        height: 30px !important;
      }

      .seal-box {
        width: 58px !important;
        height: 58px !important;
        font-size: 8px !important;
      }

      .seal-img {
        max-width: 54px !important;
        max-height: 54px !important;
      }

      .dig-sig-img {
        max-height: 28px !important;
      }

      .adm-footer {
        margin-top: 6px !important;
        padding: 4px 8px !important;
        font-size: 8.5px !important;
      }
    }
  `]
})
export class StudentAdmissionFormDialogComponent implements OnInit {
  data360: Student360Data | null = null;
  tenant: TenantDto | null = null;
  customDefinitions: CustomFieldDefinitionDto[] = [];
  loading = false;
  logoFailed = false;
  studentPhotoFailed = false;
  sealFailed = false;
  signatureFailed = false;

  printOptionsForm!: FormGroup;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<StudentAdmissionFormDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AdmissionFormDialogData,
    private coachingService: CoachingService,
    private tenantService: TenantService,
    private customFieldsService: CustomFieldsService,
    public authService: AuthService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.printOptionsForm = this.fb.group({
      language: ['BILINGUAL'],
      includeFeeSummary: [true],
      includeDocuments: [true]
    });

    this.loadData();
  }

  private loadData(): void {
    this.loading = true;
    const studentId = this.data.studentId || this.data.student?.id;
    const profile$ = this.data.preloaded360
      ? of(this.data.preloaded360)
      : (studentId ? this.coachingService.getStudentProfile360(studentId).pipe(catchError(() => of(null))) : of(null));

    const tenant$ = this.tenantService.getCurrentTenant(true).pipe(catchError(() => of(null)));
    const defs$ = this.customFieldsService.getCustomFields('Student', false).pipe(catchError(() => of([])));

    forkJoin({ profile: profile$, tenant: tenant$, defs: defs$ }).subscribe({
      next: ({ profile, tenant, defs }) => {
        this.data360 = profile;
        this.tenant = tenant;
        this.customDefinitions = defs || [];
        this.logoFailed = false;
        this.studentPhotoFailed = false;
        this.sealFailed = false;
        this.signatureFailed = false;
        if (tenant) {
          this.authService.updateTenantProfile(
            tenant.profilePhoto,
            tenant.name,
            tenant.code,
            tenant.officialSeal,
            tenant.digitalSignature,
            tenant.officialSealsJson,
            tenant.digitalSignaturesJson
          );
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  get student(): any {
    return this.data360?.student || this.data.student || null;
  }

  get isBilingual(): boolean {
    return this.printOptionsForm?.get('language')?.value === 'BILINGUAL';
  }

  get instituteName(): string {
    return this.tenant?.name || this.authService.getInstituteName() || 'Educational Institute';
  }

  get scopeTagLine(): string {
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const hasTransport = this.authService.isModuleLicensed('transport');
    const parts: string[] = [];
    if (hasSchool && hasCoaching) parts.push('School & Coaching Division');
    else if (hasSchool) parts.push('Academic School Division');
    else if (hasCoaching) parts.push('Coaching & Competitive Division');
    if (hasTransport) parts.push('Transport');
    return parts.join(' • ') || 'Student Enrollment Portal';
  }

  get effectiveBranchName(): string {
    if (this.student?.branchName) return this.student.branchName;
    const branch = this.activeBranch;
    return branch?.name || this.authService.getCurrentBranchName() || '';
  }

  private get activeBranch(): any {
    const user = this.authService.currentUser();
    const selectedId = this.authService.selectedBranchId() || user?.branchId;
    if (selectedId && user?.branches) {
      return user.branches.find(b => b.id === selectedId) || null;
    }
    return user?.branches?.[0] || null;
  }

  get branchDisplayLine(): string {
    const branch = this.activeBranch;
    const addrParts: string[] = [];
    if (branch?.address) addrParts.push(branch.address);
    else if (this.tenant?.address) {
      const tParts = [this.tenant.address, this.tenant.city, this.tenant.state, this.tenant.pincode].filter(Boolean);
      if (tParts.length > 0) addrParts.push(tParts.join(', '));
    }
    if (this.effectiveBranchName && addrParts.length > 0) {
      return `${this.effectiveBranchName} — ${addrParts.join(', ')}`;
    }
    return addrParts[0] || '';
  }

  get contactDisplayLine(): string {
    const parts: string[] = [];
    const phone = this.activeBranch?.contactPhone || this.tenant?.contactPhone;
    const email = this.activeBranch?.email || this.tenant?.email;
    const web = this.tenant?.website;
    if (phone) parts.push(`Ph: ${phone}`);
    if (email) parts.push(`Email: ${email}`);
    if (web) parts.push(web);
    return parts.join(' | ');
  }

  get classOrBatchSubtitle(): string {
    const s = this.student;
    if (!s) return '';
    if (s.className) return `${s.className}${s.sectionName ? ' (' + s.sectionName + ')' : ''}`;
    if (s.batchName) return s.batchName;
    return '';
  }

  get streamSummary(): string {
    const s = this.student;
    if (!s) return '—';
    const tags: string[] = [];
    if (s.isSchoolStudent) tags.push('School');
    if (s.isCoachingStudent) tags.push('Coaching');
    tags.push(s.isHostelStudent ? 'Hosteller' : 'Day Scholar');
    if (s.isTransportStudent) tags.push('Transport');
    return tags.join(' • ');
  }

  get academicSessionLabel(): string {
    const raw = this.student?.joiningDate;
    const d = raw ? new Date(raw) : new Date();
    const yr = isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
    const mo = isNaN(d.getTime()) ? new Date().getMonth() + 1 : d.getMonth() + 1;
    const startYear = mo >= 4 ? yr : yr - 1;
    return `${startYear}-${startYear + 1}`;
  }

  get printedDateIst(): string {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(new Date());
  }

  get initialAdmissionInvoice() {
    return this.data360?.feeSummary?.initialAdmissionInvoice || null;
  }

  formatIstDatetime(raw?: string | null): string {
    if (!raw) return '—';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(d);
  }

  get printedTimestampIst(): string {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date());
  }

  get logoUrl(): string | null {
    return this.authService.resolveLogoUrl(this.tenant?.profilePhoto) || this.authService.getInstituteLogoUrl();
  }

  get studentPhotoUrl(): string | null {
    const raw = this.data360?.student?.profilePhoto || this.data.student?.profilePhoto || this.student?.photoUrl || null;
    return this.authService.resolveLogoUrl(raw);
  }

  get officialSealUrl(): string | null {
    const direct = this.authService.resolveLogoUrl(this.tenant?.officialSeal);
    if (direct) return direct;
    const fromVault = this.resolveDefaultAssetFromJson(this.tenant?.officialSealsJson);
    if (fromVault) return fromVault;
    return this.authService.getOfficialSealUrl();
  }

  get digitalSignatureUrl(): string | null {
    const direct = this.authService.resolveLogoUrl(this.tenant?.digitalSignature);
    if (direct) return direct;
    const fromVault = this.resolveDefaultAssetFromJson(this.tenant?.digitalSignaturesJson);
    if (fromVault) return fromVault;
    return this.authService.getDigitalSignatureUrl();
  }

  private resolveDefaultAssetFromJson(rawJson?: string | null): string | null {
    if (!rawJson) return null;
    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed) || parsed.length === 0) return null;
      const def = parsed.find((x: any) => !!(x?.isDefault ?? x?.IsDefault)) || parsed[0];
      return this.authService.resolveLogoUrl(def?.url || def?.Url || null);
    } catch {
      return null;
    }
  }

  get authorityName(): string {
    return this.authService.currentUser()?.fullName || 'Principal / Authorized Signatory';
  }

  get authorityDesignation(): string {
    const role = (this.authService.currentUser()?.role || '').trim();
    if (!role || role === 'InstituteAdmin') return 'Principal / Center Director';
    return `${role} • Authorized Signatory`;
  }

  get hasFacilitiesOrSiblings(): boolean {
    const f = this.data360?.facilities;
    const s = this.student;
    const hasSibs = !!(this.data360?.siblings && this.data360.siblings.length > 0);
    return !!(f?.hasTransport || f?.hasHostel || s?.isLibraryMember || hasSibs);
  }

  get resolvedCustomFields(): Array<{ label: string; value: string }> {
    const rawJson = this.data.student?.customFieldValuesJson || this.student?.customFieldValuesJson;
    if (!rawJson) return [];
    try {
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (!parsed || typeof parsed !== 'object') return [];

      const out: Array<{ label: string; value: string }> = [];
      for (const [key, val] of Object.entries(parsed)) {
        if (val === null || val === undefined || String(val).trim() === '') continue;
        const def = this.customDefinitions.find(d => d.fieldKey === key);
        const label = def?.fieldLabel || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        out.push({ label, value: String(val) });
      }
      return out;
    } catch {
      return [];
    }
  }

  get customFieldPairs(): Array<Array<{ label: string; value: string }>> {
    const list = this.resolvedCustomFields;
    const pairs: Array<Array<{ label: string; value: string }>> = [];
    for (let i = 0; i < list.length; i += 2) {
      pairs.push(list.slice(i, i + 2));
    }
    return pairs;
  }

  resolveMediaUrl(path?: string | null): string {
    return this.authService.resolveLogoUrl(path) || '';
  }

  printForm(): void {
    const root = document.getElementById('admission-form-print');
    const imgs = root ? Array.from(root.querySelectorAll('img')) : [];
    const pending = imgs.filter(img => !img.complete);

    const triggerPrint = () => {
      document.body.classList.add('printing-admission-form');
      const cleanup = () => {
        document.body.classList.remove('printing-admission-form');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
      setTimeout(cleanup, 2500);
    };

    if (pending.length === 0) {
      triggerPrint();
      return;
    }

    let settled = false;
    let remaining = pending.length;
    const done = () => {
      if (settled) return;
      settled = true;
      triggerPrint();
    };
    const onImgSettle = () => {
      remaining--;
      if (remaining <= 0) done();
    };
    for (const img of pending) {
      img.addEventListener('load', onImgSettle, { once: true });
      img.addEventListener('error', onImgSettle, { once: true });
    }
    setTimeout(done, 1500);
  }
}
