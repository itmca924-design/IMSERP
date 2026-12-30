import { Component, Inject, OnInit, OnDestroy, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { environment } from '../../../environments/environment';
import {
  SchoolService,
  ConsolidatedStudentResultDto,
  ConsolidatedSubjectDetailDto,
  ExamSettingDto,
  SendAnnualResultWhatsAppDto,
  SchoolExamDto
} from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { CoachingService } from '../../core/services/coaching.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';

export interface SchoolReportCardDialogData {
  mode: 'single' | 'bulk' | 'certificate' | 'admit_card' | 'result_card' | 'bseb_marksheet';
  className: string;
  academicYear: string;
  examType: string;
  student?: ConsolidatedStudentResultDto;
  allStudents?: ConsolidatedStudentResultDto[];
  settings?: ExamSettingDto;
  subjects: string[];
  exams?: SchoolExamDto[];
  initialView?: 'bseb_marksheet' | 'marksheet' | 'admit_card' | 'result_card' | 'certificate';
  isStudentPortal?: boolean;
}

export interface ExamRoutineItem {
  slNo: number;
  subject: string;
  dateStr: string;
  dayStr: string;
  timeStr: string;
  durationStr: string;
  maxMarks: number;
  roomNo: string;
}

@Component({
  selector: 'app-school-report-card-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule,
    MatChipsModule,
    MatDividerModule,
    MatProgressBarModule
  ],
  templateUrl: './school-report-card-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./school-report-card-dialog.component.scss']
})
export class SchoolReportCardDialogComponent implements OnInit, OnDestroy {
  private readonly secureRoute = inject(SecureRouteStateService);
  currentView: 'bseb_marksheet' | 'marksheet' | 'admit_card' | 'result_card' | 'certificate' = 'bseb_marksheet';
  isBulkMode = false;
  activeStudent: ConsolidatedStudentResultDto | null = null;
  studentsToRender: ConsolidatedStudentResultDto[] = [];
  
  instituteName = 'School of Excellence';
  branchAddress = '';
  todayDate = '';
  sendingWhatsApp = false;
  logoImgFailed = false;
  suspendedExcludedFromBulkCount = 0;
  feeBlockedExcludedFromBulkCount = 0;
  heldStudentsForBulk: ConsolidatedStudentResultDto[] = [];
  certExcludedFromBulkCount = 0;
  showHeldBulkStudents = false;
  heldSearchControl = new FormControl('', { nonNullable: true });

  get filteredHeldStudentsForBulk(): ConsolidatedStudentResultDto[] {
    const q = (this.heldSearchControl.value || '').trim().toLowerCase();
    if (!q) return this.heldStudentsForBulk;
    return this.heldStudentsForBulk.filter(s =>
      (s.studentName || '').toLowerCase().includes(q) ||
      (s.rollNumber || '').toLowerCase().includes(q) ||
      (s.admissionNumber || '').toLowerCase().includes(q)
    );
  }
  private coachingService = inject(CoachingService);
  private router = inject(Router);

  get isStrictFeeMode(): boolean {
    return (this.data.settings?.admitCardFeePolicy || 'StrictBlock') === 'StrictBlock';
  }

  get isProvisionalFeeMode(): boolean {
    return (this.data.settings?.admitCardFeePolicy || 'StrictBlock') === 'ProvisionalWithNotice';
  }

  // Auto-synced Hall & Seating lookup + User Manual Override controls
  seatLookupMap = new Map<string, { roomName: string; seatNumber: string; examStartTime?: string; examEndTime?: string }>();
  syncedSeatCount = 0;
  manualHallControl = new FormControl('');
  manualTimingControl = new FormControl('');

  get instituteLogo(): string | null {
    return this.authService.getInstituteLogoUrl();
  }

  get officialSealUrl(): string | null {
    const fromSettings = this.data.settings?.officialSealUrl;
    if (fromSettings) return this.authService.resolveLogoUrl(fromSettings);
    return this.authService.getOfficialSealUrl();
  }

  get principalSignatureUrl(): string | null {
    const fromSettings = this.data.settings?.principalSignatureUrl;
    if (fromSettings) return this.authService.resolveLogoUrl(fromSettings);
    return this.authService.getDigitalSignatureUrl();
  }

  getPhotoUrl(photo?: string | null): string {
    return this.authService.resolveLogoUrl(photo) || '';
  }

  onLogoImgError(): void {
    this.logoImgFailed = true;
  }

  constructor(
    public dialogRef: MatDialogRef<SchoolReportCardDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SchoolReportCardDialogData,
    private schoolService: SchoolService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    const user = this.authService.currentUser();
    if (user?.instituteName) {
      this.instituteName = user.instituteName;
    }
    if (user?.branchName) {
      this.branchAddress = user.branchName;
    }

    const today = new Date();
    this.todayDate = today.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    if (this.data.mode === 'bulk') {
      this.isBulkMode = true;
      this.currentView = this.data.initialView || 'bseb_marksheet';
      this.refreshBulkStudents();
    } else {
      this.isBulkMode = false;
      if (this.data.initialView) {
        this.currentView = this.data.initialView;
      } else if (this.data.mode === 'bseb_marksheet') {
        this.currentView = 'bseb_marksheet';
      } else if (this.data.mode === 'admit_card') {
        this.currentView = 'admit_card';
      } else if (this.data.mode === 'result_card') {
        this.currentView = 'result_card';
      } else if (this.data.mode === 'certificate') {
        this.currentView = 'certificate';
      } else {
        this.currentView = 'bseb_marksheet';
      }
      this.activeStudent = this.data.student || null;
      this.refreshBulkStudents();
    }

    this.loadSyncedExamSeating();
  }

  setView(view: 'bseb_marksheet' | 'marksheet' | 'admit_card' | 'result_card' | 'certificate'): void {
    this.currentView = view;
    this.showHeldBulkStudents = false;
    this.heldSearchControl.setValue('');
    this.refreshBulkStudents();
  }

  get isPromotionStageExam(): boolean {
    const t = (this.data.examType || '').trim();
    return !t || /annual|final|pass\s*out/i.test(t);
  }

  get displayExamTerm(): string {
    const raw = (this.data.examType || '').trim();
    if (!raw) return 'Annual Examination';
    const cleaned = raw
      .replace(/^(school|coaching)?\s*(examination|exam|monthly|term)?\s*fee\s*[-–—:]*\s*/i, '')
      .replace(/\s*fee\s*$/i, '')
      .trim();
    return cleaned || raw;
  }

  isCertificateEligible(st: ConsolidatedStudentResultDto | null | undefined): boolean {
    if (!st || st.isSuspended) return false;
    if (st.resultStatus === 'Promoted' || st.resultStatus === 'Graduated' || st.resultStatus === 'Double Promoted') {
      return true;
    }
    if (!this.isPromotionStageExam) return false;
    if (Number(st.totalMax || 0) <= 0) return false;
    return st.resultStatus === 'Passed' || st.resultStatus === 'Passed with Grace';
  }

  refreshBulkStudents(): void {
    if (!this.isBulkMode) {
      this.suspendedExcludedFromBulkCount = 0;
      this.feeBlockedExcludedFromBulkCount = 0;
      this.certExcludedFromBulkCount = 0;
      this.heldStudentsForBulk = [];
      this.studentsToRender = this.activeStudent ? [this.activeStudent] : [];
      return;
    }

    const all = this.data.allStudents || [];
    if (this.currentView === 'admit_card') {
      this.certExcludedFromBulkCount = 0;
      this.suspendedExcludedFromBulkCount = all.filter(s => s.isSuspended).length;
      if (this.isStrictFeeMode) {
        this.feeBlockedExcludedFromBulkCount = all.filter(s => !s.isSuspended && s.isFeeCleared === false).length;
        this.studentsToRender = all.filter(s => !s.isSuspended && s.isFeeCleared !== false);
        this.heldStudentsForBulk = all.filter(s => s.isSuspended || s.isFeeCleared === false);
      } else {
        this.feeBlockedExcludedFromBulkCount = 0;
        this.studentsToRender = all.filter(s => !s.isSuspended);
        this.heldStudentsForBulk = all.filter(s => s.isSuspended);
      }
    } else if (this.currentView === 'certificate') {
      this.suspendedExcludedFromBulkCount = 0;
      this.feeBlockedExcludedFromBulkCount = 0;
      this.heldStudentsForBulk = [];
      this.studentsToRender = all.filter(s => this.isCertificateEligible(s));
      this.certExcludedFromBulkCount = Math.max(0, all.length - this.studentsToRender.length);
    } else {
      this.certExcludedFromBulkCount = 0;
      this.feeBlockedExcludedFromBulkCount = 0;
      this.suspendedExcludedFromBulkCount = all.filter(s => s.isSuspended).length;
      this.heldStudentsForBulk = all.filter(s => s.isSuspended);
      this.studentsToRender = all.filter(s => !s.isSuspended);
    }

    this.activeStudent = this.studentsToRender[0] || null;
    if ((this.currentView === 'admit_card' || this.currentView === 'marksheet' || this.currentView === 'bseb_marksheet' || this.currentView === 'result_card') && this.studentsToRender.length === 0 && this.heldStudentsForBulk.length > 0) {
      this.showHeldBulkStudents = true;
    }
  }

  private loadSyncedExamSeating(): void {
    const testIds = (this.data.exams || []).map(e => e.id).filter(Boolean);
    if (testIds.length === 0) return;

    this.http.post<any>(`${environment.apiUrl}/coaching-ai-exam/seating/by-tests`, { testIds }).subscribe({
      next: res => {
        this.seatLookupMap.clear();
        const list = res?.seats || [];
        for (const s of list) {
          this.seatLookupMap.set(`${s.testId}_${s.studentId}`, {
            roomName: s.roomName,
            seatNumber: s.seatNumber,
            examStartTime: s.examStartTime,
            examEndTime: s.examEndTime
          });
        }
        this.syncedSeatCount = list.length;
      },
      error: () => {}
    });
  }

  resetManualOverrides(): void {
    this.manualHallControl.setValue('');
    this.manualTimingControl.setValue('');
  }

  private formatTime12h(hhmm?: string): string {
    if (!hhmm) return '';
    const parts = hhmm.trim().split(':');
    if (parts.length < 2) return hhmm;
    let h = parseInt(parts[0], 10);
    const m = parts[1].substring(0, 2);
    if (isNaN(h)) return hhmm;
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  }

  private computeDurationLabel(rangeOrStart?: string, endTime?: string): string {
    const parseTimeToken = (tok: string): number | null => {
      const m = tok.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
      if (!m) return null;
      let h = parseInt(m[1], 10);
      const min = parseInt(m[2], 10);
      const ampm = m[3]?.toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      return h * 60 + min;
    };

    let startMin: number | null = null;
    let endMin: number | null = null;

    if (rangeOrStart && endTime) {
      startMin = parseTimeToken(rangeOrStart);
      endMin = parseTimeToken(endTime);
    } else if (rangeOrStart && rangeOrStart.includes('-')) {
      const parts = rangeOrStart.split('-');
      if (parts.length >= 2) {
        startMin = parseTimeToken(parts[0]);
        endMin = parseTimeToken(parts[1]);
      }
    }

    if (startMin !== null && endMin !== null) {
      let diff = endMin - startMin;
      if (diff <= 0) diff += 12 * 60;
      if (diff > 0 && diff <= 720) {
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        if (hrs > 0 && mins > 0) return `${hrs} ${hrs === 1 ? 'Hr' : 'Hrs'} ${mins} Mins`;
        if (hrs > 0) return `${hrs} ${hrs === 1 ? 'Hr' : 'Hrs'}`;
        return `${mins} Mins`;
      }
    }
    return '3 Hrs';
  }

  getViewTitle(): string {
    const count = this.studentsToRender.length;
    switch (this.currentView) {
      case 'bseb_marksheet':
        return this.isBulkMode ? `Bulk Board Style Marksheets (${count} Students)` : 'Board Style Marksheet (बोर्ड प्रारूप अंक विवरण)';
      case 'admit_card':
        return this.isBulkMode ? `Bulk Class Admit Cards (${count} Students)` : 'Examination Admit Card (प्रवेश पत्र / हॉल टिकट)';
      case 'result_card':
        return this.isBulkMode ? `Bulk Student Result Cards (${count} Students)` : 'Student Result Summary Card (परीक्षाफल पत्रक)';
      case 'certificate':
        return this.isBulkMode ? `Bulk Promotion Certificates (${count} Students)` : 'Annual Pass & Promotion Certificate';
      default:
        return this.isBulkMode ? `Bulk Progress Report Cards (${count} Students)` : 'Annual Progress Report & Marksheet';
    }
  }

  openFeeCounter(st: ConsolidatedStudentResultDto): void {
    this.dialogRef.close();
    this.secureRoute.navigate(['/fees'], {
      studentId: st.studentId,
      studentName: st.studentName
    });
  }

  grantUndertakingOverride(st: ConsolidatedStudentResultDto): void {
    this.confirmDialog.bilingualConfirm({
      titleEn: 'Grant Principal Fee Undertaking?',
      titleHi: 'क्या शुल्क अंडरटेकिंग अनुमति (Override) देनी है?',
      messageEn: `${st.studentName} has ₹${Number(st.outstandingDue ?? 0).toFixed(2)} pending fee dues. Granting Principal Undertaking unlocks Admit Card printing for 3 days ONLY — pending dues stay active in the Fee Ledger and auto-hold again after 3 days if unpaid.`,
      messageHi: `${st.studentName} का ₹${Number(st.outstandingDue ?? 0).toFixed(2)} शुल्क बकाया है। प्रधानाचार्य अंडरटेकिंग देने पर केवल 3 दिनों के लिए अस्थायी प्रवेश पत्र प्रिंट की अनुमति मिलेगी — बकाया राशि शुल्क खाते में पहले की तरह दिखती रहेगी और 3 दिन में जमा न होने पर पुनः लॉक हो जाएगी।`,
      confirmTextEn: 'Allow for 3 Days',
      confirmTextHi: '3 दिन की अनुमति दें',
      cancelTextEn: 'Cancel',
      cancelTextHi: 'रद्द करें',
      type: 'warning'
    }).subscribe(ok => {
      if (!ok) return;
      this.coachingService.grantExamFeeOverride(st.studentId, {
        remarks: `Principal Undertaking for ${this.data.examType || 'School Exam'}`
      }).subscribe({
        next: (res) => {
          st.isFeeCleared = true;
          st.hasFeeOverride = true;
          st.feeOverrideUntilDate = res?.feeOverrideUntilDate || null;
          st.feeOverrideRemarks = res?.feeOverrideRemarks || 'Principal Undertaking';
          this.refreshBulkStudents();
          this.confirmDialog.bilingualAlert({
            titleEn: 'Undertaking Approved',
            titleHi: 'अंडरटेकिंग अनुमति स्वीकृत',
            messageEn: res?.message || `Admit Card unlocked for ${st.studentName} for 3 days.`,
            messageHi: `${st.studentName} के लिए 3 दिनों की अस्थायी प्रवेश पत्र अनुमति सक्रिय हो गई है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.confirmDialog.bilingualAlert({
            titleEn: 'Approval Failed',
            titleHi: 'अनुमति असफल रही',
            messageEn: err?.error?.message || 'Unable to grant undertaking override.',
            messageHi: err?.error?.message || 'अंडरटेकिंग अनुमति देने में त्रुटि आई।',
            type: 'danger'
          });
        }
      });
    });
  }

  printDocument(): void {
    if (this.currentView === 'admit_card') {
      if (this.isBulkMode) {
        this.refreshBulkStudents();
      }
      if (!this.isBulkMode && this.activeStudent?.isSuspended) {
        this.confirmDialog.bilingualAlert({
          titleEn: 'Admit Card Held (Student Suspended)',
          titleHi: 'प्रवेश पत्र रोका गया (अस्थायी निलंबन)',
          messageEn: `${this.activeStudent.studentName} is currently under Temporary Suspension (${this.activeStudent.suspensionReason || 'Hold'}). Exam access and admit card printing are held until the student is resumed.`,
          messageHi: `${this.activeStudent.studentName} अभी अस्थायी निलंबन (${this.activeStudent.suspensionReason || 'होल्ड'}) में हैं। छात्र को सक्रिय (Resume) किए बिना प्रवेश पत्र प्रिंट नहीं किया जा सकता।`,
          type: 'warning'
        });
        return;
      }
      if (!this.isBulkMode && this.isStrictFeeMode && this.activeStudent && this.activeStudent.isFeeCleared === false) {
        const dueAmt = Number(this.activeStudent.outstandingDue ?? 0).toFixed(2);
        this.confirmDialog.bilingualAlert({
          titleEn: 'Admit Card Blocked — Pending Fee Dues',
          titleHi: 'प्रवेश पत्र रोका गया — बकाया शुल्क लंबित',
          messageEn: `${this.activeStudent.studentName} has ₹${dueAmt} pending fee dues. Under Strict Fee Clearance policy, please collect pending dues or grant Principal Undertaking Override before printing Admit Card.`,
          messageHi: `${this.activeStudent.studentName} पर ₹${dueAmt} शुल्क बकाया है। सख्त शुल्क नीति (Strict Block) के अनुसार प्रवेश पत्र प्रिंट करने से पहले बकाया शुल्क जमा कराएं या प्रधानाचार्य अंडरटेकिंग दें।`,
          type: 'warning'
        });
        return;
      }
      if (this.isBulkMode && this.studentsToRender.length === 0) {
        this.confirmDialog.bilingualAlert({
          titleEn: 'No Eligible Admit Cards',
          titleHi: 'कोई योग्य प्रवेश पत्र उपलब्ध नहीं',
          messageEn: 'All students in this class are currently under Temporary Suspension or have Pending Fee Dues under Strict policy.',
          messageHi: 'इस कक्षा के सभी छात्र अभी निलंबित हैं या सख्त शुल्क नीति के तहत बकाया शुल्क के कारण उनका प्रवेश पत्र रुका हुआ है।',
          type: 'warning'
        });
        return;
      }
    }

    if (this.currentView === 'bseb_marksheet' || this.currentView === 'marksheet' || this.currentView === 'result_card') {
      if (!this.isBulkMode && this.activeStudent?.isSuspended) {
        this.confirmDialog.bilingualAlert({
          titleEn: 'Result & Marksheet Held (Student Suspended)',
          titleHi: 'अंक-तालिका एवं परिणाम रोका गया (अस्थायी निलंबन)',
          messageEn: `${this.activeStudent.studentName} is currently under Temporary Suspension (${this.activeStudent.suspensionReason || 'Hold'}). Marksheets and result cards are held until the student is resumed.`,
          messageHi: `${this.activeStudent.studentName} अभी अस्थायी निलंबन (${this.activeStudent.suspensionReason || 'होल्ड'}) में हैं। छात्र को सक्रिय (Resume) किए बिना अंक-तालिका या परीक्षाफल प्रिंट नहीं किया जा सकता।`,
          type: 'warning'
        });
        return;
      }
      if (this.isBulkMode && this.studentsToRender.length === 0) {
        this.confirmDialog.bilingualAlert({
          titleEn: 'No Eligible Marksheets',
          titleHi: 'कोई योग्य अंक-तालिका उपलब्ध नहीं',
          messageEn: 'All students in this selection are currently under Temporary Suspension.',
          messageHi: 'इस चयन के सभी छात्र अभी अस्थायी निलंबन में हैं।',
          type: 'warning'
        });
        return;
      }
    }

    if (this.currentView === 'certificate') {
      if (this.isBulkMode) {
        this.refreshBulkStudents();
        if (this.studentsToRender.length === 0) {
          this.confirmDialog.bilingualAlert({
            titleEn: 'No Eligible Promotion Certificates',
            titleHi: 'कोई योग्य पदोन्नति प्रमाण पत्र उपलब्ध नहीं',
            messageEn: !this.isPromotionStageExam
              ? `Promotion Certificates are only issued after Annual / Final Exam qualification (not available for "${this.data.examType}").`
              : 'No students have passed this examination yet (Failed / Pending / Suspended students are excluded).',
            messageHi: !this.isPromotionStageExam
              ? `पदोन्नति प्रमाण पत्र केवल वार्षिक / अंतिम परीक्षा उत्तीर्ण करने के बाद जारी होते हैं ("${this.data.examType}" के लिए उपलब्ध नहीं)।`
              : 'अभी कोई छात्र इस परीक्षा में उत्तीर्ण नहीं हुआ है (अनुत्तीर्ण / लंबित / निलंबित छात्र स्वतः बाहर रखे गए हैं)।',
            type: 'warning'
          });
          return;
        }
      } else if (this.activeStudent && !this.isCertificateEligible(this.activeStudent)) {
        this.confirmDialog.bilingualAlert({
          titleEn: 'Promotion Certificate Not Eligible',
          titleHi: 'पदोन्नति प्रमाण पत्र अयोग्य',
          messageEn: !this.isPromotionStageExam
            ? `Cannot print Annual Promotion Certificate for mid-term exam "${this.data.examType}".`
            : `${this.activeStudent.studentName} has status "${this.activeStudent.resultStatus}" (${this.activeStudent.totalObtained}/${this.activeStudent.totalMax}). Only Passed / Promoted students can receive a Promotion Certificate.`,
          messageHi: !this.isPromotionStageExam
            ? `"${this.data.examType}" मध्य-सत्र परीक्षा के लिए वार्षिक पदोन्नति प्रमाण पत्र जारी नहीं किया जा सकता।`
            : `${this.activeStudent.studentName} की स्थिति "${this.activeStudent.resultStatus}" (${this.activeStudent.totalObtained}/${this.activeStudent.totalMax}) है। केवल उत्तीर्ण / पदोन्नत छात्र ही प्रमाण पत्र प्राप्त कर सकते हैं।`,
          type: 'warning'
        });
        return;
      }
    }

    document.body.classList.add('printing-report-card');
    const cleanup = () => {
      document.body.classList.remove('printing-report-card');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 2000);
    }, 50);
  }

  ngOnDestroy(): void {
    document.body.classList.remove('printing-report-card');
  }

  // ─── Dynamic School Rubber Seal Helpers ───
  getSealTopText(): string {
    const name = (this.instituteName || 'School of Excellence').toUpperCase().trim();
    if (name.length > 36) {
      return name.slice(0, 34) + '..';
    }
    return name;
  }

  getSealTopFontSize(): string {
    const len = (this.instituteName || '').trim().length;
    if (len > 28) return '5.4px';
    if (len > 22) return '6.2px';
    return '7.2px';
  }

  getSealBottomText(): string {
    const loc = (this.branchAddress || 'Main Campus').toUpperCase().trim();
    return `★ ${loc.slice(0, 18)} ★`;
  }

  // ─── Multi-Tenant Board Style Helpers ───
  getInstitutePrefix(): string {
    if (!this.instituteName) return 'IMS';
    const clean = this.instituteName.replace(/[^a-zA-Z0-9\s]/g, '').trim();
    const words = clean.split(/\s+/).filter(w => w.length > 0);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0] + (words[2] ? words[2][0] : '')).toUpperCase();
    }
    return clean.slice(0, 3).toUpperCase() || 'IMS';
  }

  getWatermarkText(): string {
    if (!this.instituteName) return 'EXAM';
    return this.instituteName.length > 14 ? this.getInstitutePrefix() : this.instituteName.toUpperCase();
  }

  getBranchCity(): string {
    if (this.branchAddress) {
      const parts = this.branchAddress.split(',');
      if (parts.length > 1) {
        return parts[parts.length - 2].trim().toUpperCase().slice(0, 10);
      }
      return parts[0].trim().toUpperCase().slice(0, 10);
    }
    return 'CAMPUS';
  }

  getExamNameHindi(): string {
    const t = (this.data.examType || '').toLowerCase();
    if (t.includes('annual') || t.includes('final')) return 'वार्षिक परीक्षा';
    if (t.includes('half')) return 'अर्धवार्षिक परीक्षा';
    if (t.includes('unit')) return 'इकाई परीक्षा';
    if (t.includes('term')) return 'सत्र परीक्षा';
    return 'वार्षिक माध्यमिक परीक्षा';
  }

  getRollCode(): string {
    if (this.data.settings?.schoolAffiliationNumber) {
      const digits = this.data.settings.schoolAffiliationNumber.replace(/\D/g, '');
      if (digits.length >= 5) return digits.slice(0, 5);
    }
    return '11025';
  }

  getRegNo(st: ConsolidatedStudentResultDto): string {
    const yr = this.data.academicYear ? this.data.academicYear.slice(-2) : '26';
    const roll = st.rollNumber ? st.rollNumber.toString().padStart(4, '0') : '0001';
    return `R-${this.getRollCode()}-${roll}-${yr}`;
  }

  getSerialNumber(st: ConsolidatedStudentResultDto, index: number): string {
    const num = (index + 1).toString().padStart(6, '0');
    return `${this.getInstitutePrefix()}/MS/${num}`;
  }

  getSubjectCode(subject: string, idx: number): string {
    const s = subject.toLowerCase();
    if (s.includes('hindi')) return '101';
    if (s.includes('sanskrit') || s.includes('urdu') || s.includes('maithili')) return '102';
    if (s.includes('math')) return '103';
    if (s.includes('science') || s.includes('vigyan')) return '104';
    if (s.includes('social') || s.includes('samajik')) return '105';
    if (s.includes('english')) return '106';
    return (101 + idx).toString();
  }

  isPracticalSubject(subject: string): boolean {
    const s = subject.toLowerCase();
    return s.includes('science') || s.includes('vigyan') || s.includes('computer') || s.includes('art') || s.includes('music');
  }

  getSubjectTheoryMax(sub: ConsolidatedSubjectDetailDto): number {
    if (this.isPracticalSubject(sub.subject)) {
      return Math.round(sub.maxMarks * 0.8);
    }
    return sub.maxMarks;
  }

  getSubjectPracticalMax(sub: ConsolidatedSubjectDetailDto): string {
    if (this.isPracticalSubject(sub.subject)) {
      return (sub.maxMarks - Math.round(sub.maxMarks * 0.8)).toString();
    }
    return '-';
  }

  getSubjectTheoryPass(sub: ConsolidatedSubjectDetailDto): number {
    if (this.isPracticalSubject(sub.subject)) {
      return Math.round(sub.passingMarks * 0.8);
    }
    return sub.passingMarks;
  }

  getSubjectPracticalPass(sub: ConsolidatedSubjectDetailDto): string {
    if (this.isPracticalSubject(sub.subject)) {
      return Math.max(1, sub.passingMarks - Math.round(sub.passingMarks * 0.8)).toString();
    }
    return '-';
  }

  getSubjectTheoryObt(sub: ConsolidatedSubjectDetailDto): string {
    if (sub.isAbsent || sub.marksObtained === null || sub.marksObtained === undefined) {
      return '-';
    }
    if (this.isPracticalSubject(sub.subject)) {
      const thMax = Math.round(sub.maxMarks * 0.8);
      const th = Math.min(thMax, Math.round(sub.marksObtained * 0.8));
      return th.toString();
    }
    return sub.marksObtained.toString();
  }

  getSubjectPracticalObt(sub: ConsolidatedSubjectDetailDto): string {
    if (sub.isAbsent || sub.marksObtained === null || sub.marksObtained === undefined) {
      return '-';
    }
    if (this.isPracticalSubject(sub.subject)) {
      const thMax = Math.round(sub.maxMarks * 0.8);
      const th = Math.min(thMax, Math.round(sub.marksObtained * 0.8));
      const pr = Math.max(0, sub.marksObtained - th);
      return pr.toString();
    }
    return '-';
  }

  getSubjectRemark(sub: ConsolidatedSubjectDetailDto): string {
    if (sub.isAbsent) return 'ABS';
    if (!sub.isPassed) return 'FAIL';
    if (sub.marksObtained !== null && sub.maxMarks > 0) {
      const pct = (sub.marksObtained / sub.maxMarks) * 100;
      if (pct >= 75) return 'D';
    }
    return 'P';
  }

  getBsebDivision(st: ConsolidatedStudentResultDto): { en: string; hi: string; class: string } {
    if (st.resultStatus === 'Failed' || st.failedSubjectCount > 0 || st.overallPercentage < 33) {
      if (st.resultStatus === 'Compartment' || st.failedSubjectCount === 1) {
        return { en: 'COMPARTMENT', hi: 'कम्पार्टमेंट', class: 'div-comp' };
      }
      return { en: 'FAIL', hi: 'अनुत्तीर्ण', class: 'div-fail' };
    }
    if (st.overallPercentage >= 60) {
      return { en: 'FIRST DIVISION', hi: 'प्रथम श्रेणी', class: 'div-first' };
    }
    if (st.overallPercentage >= 45) {
      return { en: 'SECOND DIVISION', hi: 'द्वितीय श्रेणी', class: 'div-second' };
    }
    return { en: 'THIRD DIVISION', hi: 'तृतीय श्रेणी', class: 'div-third' };
  }

  // ─── Admit Card Helpers ───
  getExamRoutine(st: ConsolidatedStudentResultDto): ExamRoutineItem[] {
    const list: ExamRoutineItem[] = [];
    const exams = this.data.exams || [];
    const subjects = st.subjectDetails?.length > 0
      ? st.subjectDetails.map(s => s.subject)
      : (this.data.subjects?.length > 0 ? this.data.subjects : exams.map(e => e.subject));

    const manualHall = (this.manualHallControl.value || '').trim();
    const manualTiming = (this.manualTimingControl.value || '').trim();

    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() + ((1 + 7 - baseDate.getDay()) % 7 || 7));

    subjects.forEach((sub, i) => {
      const matchedExam = exams.find(e => e.subject.toLowerCase() === sub.toLowerCase());
      let dateStr = '';
      let dayStr = '';

      if (matchedExam && matchedExam.testDate) {
        const d = new Date(matchedExam.testDate);
        dateStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        dayStr = d.toLocaleDateString('en-GB', { weekday: 'long' });
      } else {
        const d = new Date(baseDate);
        d.setDate(baseDate.getDate() + (i * 2));
        dateStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        dayStr = d.toLocaleDateString('en-GB', { weekday: 'long' });
      }

      const maxMarks = matchedExam?.maxMarks || (st.subjectDetails?.find(s => s.subject === sub)?.maxMarks) || 100;
      const syncedSeat = matchedExam ? this.seatLookupMap.get(`${matchedExam.id}_${st.studentId}`) : undefined;

      const resolvedRoom = manualHall
        ? manualHall
        : (syncedSeat ? `${syncedSeat.roomName} (Seat: ${syncedSeat.seatNumber})` : 'As Allotted');

      const resolvedTime = manualTiming
        ? manualTiming
        : (syncedSeat?.examStartTime && syncedSeat?.examEndTime
            ? `${this.formatTime12h(syncedSeat.examStartTime)} - ${this.formatTime12h(syncedSeat.examEndTime)}`
            : '09:30 AM - 12:30 PM');

      const durationStr = manualTiming
        ? this.computeDurationLabel(manualTiming)
        : (syncedSeat?.examStartTime && syncedSeat?.examEndTime
            ? this.computeDurationLabel(syncedSeat.examStartTime, syncedSeat.examEndTime)
            : '3 Hrs');

      list.push({
        slNo: i + 1,
        subject: sub,
        dateStr,
        dayStr,
        timeStr: resolvedTime,
        durationStr,
        maxMarks,
        roomNo: resolvedRoom
      });
    });

    return list;
  }

  sendWhatsApp(): void {
    if (!this.activeStudent) return;

    const phone = this.activeStudent.parentWhatsAppPhone;
    if (!phone) {
      this.confirmDialog.alert(
        'WhatsApp Number Missing',
        `Parent's WhatsApp contact number is not recorded for ${this.activeStudent.studentName}. Please update student profile.`,
        'warning'
      );
      return;
    }

    this.sendingWhatsApp = true;
    const payload: SendAnnualResultWhatsAppDto = {
      studentId: this.activeStudent.studentId,
      studentName: this.activeStudent.studentName,
      recipientPhone: phone,
      examTitle: `${this.data.className} ${this.data.examType || 'Annual Examination'}`,
      academicYear: this.data.academicYear,
      totalObtained: this.activeStudent.totalObtained,
      totalMax: this.activeStudent.totalMax,
      percentage: this.activeStudent.overallPercentage,
      grade: this.activeStudent.grade,
      resultStatus: this.activeStudent.resultStatus,
      rank: this.activeStudent.rank > 0 ? this.activeStudent.rank : undefined
    };

    this.schoolService.sendAnnualResultWhatsApp(payload).subscribe({
      next: (res) => {
        this.sendingWhatsApp = false;
        this.confirmDialog.alert('WhatsApp Sent! 📱', res.message || 'Result summary successfully sent to parent.', 'success');
      },
      error: () => {
        this.sendingWhatsApp = false;
        const msg = encodeURIComponent(
          `*${this.instituteName} - ANNUAL EXAM RESULT (${this.data.academicYear})*\n\n` +
          `Dear Parent, performance report for *${this.activeStudent?.studentName}* (Roll: ${this.activeStudent?.rollNumber}, Class: ${this.data.className}):\n` +
          `• Total Marks: *${this.activeStudent?.totalObtained} / ${this.activeStudent?.totalMax}* (${this.activeStudent?.overallPercentage}%)\n` +
          `• Division: *${this.getBsebDivision(this.activeStudent!).en}* (${this.activeStudent?.resultStatus})\n` +
          `• Overall Grade: *${this.activeStudent?.grade}* | Class Rank: *#${this.activeStudent?.rank || '1'}*\n\n` +
          `Congratulations on completing the examination!`
        );
        window.open(`https://wa.me/${phone.replace(/[^0-9]/g, '')}?text=${msg}`, '_blank');
      }
    });
  }
}
