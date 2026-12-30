import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

const API_BASE = environment.apiUrl;

export interface SchoolClassDto {
  id: string;
  tenantId: string;
  name: string;
  code?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  branchId?: string;
  sectionCount: number;
  studentCount: number;
  sections?: SchoolSectionDto[];
  academicScope?: string; // 'Both' | 'School' | 'Coaching'
}

export interface CreateSchoolClassDto {
  name: string;
  code?: string;
  displayOrder?: number;
  branchId?: string;
  academicScope?: string;
}

export interface UpdateSchoolClassDto {
  name: string;
  code?: string;
  displayOrder: number;
  isActive: boolean;
  academicScope?: string;
}

export interface SchoolSectionDto {
  id: string;
  tenantId: string;
  classId: string;
  className?: string;
  name: string;
  maxCapacity: number;
  roomId?: string;
  roomNumber?: string;
  isActive: boolean;
  createdAt: string;
  branchId?: string;
  studentCount: number;
  classTeacherId?: string;
  classTeacherName?: string;
  classTeacherEmployeeCode?: string;
  classTeacherPhone?: string;
}

export interface ClassTeacherMatrixItemDto {
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  maxCapacity: number;
  studentCount: number;
  classTeacherId?: string;
  classTeacherName?: string;
  classTeacherEmployeeCode?: string;
  classTeacherPhone?: string;
  isActive: boolean;
  assignedSubjects?: string[];
  totalPeriodsCount?: number;
}

export interface SectionPeriodRoutineDto {
  id: string;
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  teacherEmployeeCode: string;
  teacherPhone?: string;
  subject: string;
  daysOfWeek?: string;
  timeSlot?: string;
  isClassTeacher: boolean;
  assignedAt: string;
}

export interface CreateSectionPeriodRequestDto {
  teacherId: string;
  subject: string;
  daysOfWeek?: string;
  timeSlot?: string;
  allowClashOverride?: boolean;
  replaceExistingAssignmentId?: string;
}

export interface CreateSchoolSectionDto {
  classId: string;
  name: string;
  maxCapacity?: number;
  roomId?: string;
  branchId?: string;
  classTeacherId?: string;
}

export interface UpdateSchoolSectionDto {
  name: string;
  maxCapacity: number;
  roomId?: string;
  isActive: boolean;
  classTeacherId?: string;
}

export interface EnrollSchoolStudentInCoachingDto {
  studentId: string;
  batchId: string;
  coachingRollNumber?: string;
  customMonthlyFee?: number;
  coachingJoiningDate?: string;
}

export interface UnifiedStatsDto {
  totalSchoolStudents: number;
  totalCoachingStudents: number;
  dualEnrolledStudents: number;
  totalClasses: number;
  totalBatches: number;
}

export interface PromotionCandidateDto {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  currentRollNumber: string;
  schoolRollNumber?: string;
  coachingRollNumber?: string;
  currentClassId: string;
  currentClassName: string;
  currentSectionId?: string;
  currentSectionName?: string;
  parentName?: string;
  parentWhatsAppPhone?: string;
  gender?: string;
  profilePhoto?: string;
  pendingDues: number;
  attendancePercentage: number;
  isCoachingStudent: boolean;
  coachingBatchId?: string;
  coachingBatchName?: string;
  examMarksObtained?: number;
  examMaxMarks?: number;
  examPercentage?: number;
  examResultStatus?: 'Passed' | 'Failed' | 'Absent' | 'No Exam Record' | 'Pending Evaluation' | 'Passed with Grace' | 'Compartment';
  examGrade?: string;
  suggestedStatus?: 'Promoted' | 'Detained' | 'Passed with Grace' | 'Compartment Hold' | 'Hold (Suspended)' | 'Already Promoted';
  isSuspended?: boolean;
  suspensionReason?: string | null;
  alreadyPromotedInSession?: boolean;
  previousPromotedTo?: string | null;
  failedSubjectCount?: number | null;
  hasUnlockedMarks?: boolean;
}

export interface PromotionCandidatesPagedResultDto {
  totalCount: number;
  totalClassCount: number;
  evaluableCount: number;
  pendingEvaluationCount: number;
  suspendedHoldCount: number;
  alreadyPromotedCount: number;
  passedCount: number;
  failedCount: number;
  compartmentCount: number;
  hasUnlockedMarks: boolean;
  page: number;
  pageSize: number;
  items: PromotionCandidateDto[];
}

export interface ClassExamDto {
  id: string;
  title: string;
  subject: string;
  examType: string;
  academicYear?: string;
  maxMarks: number;
  passingMarks: number;
  testDate: string;
  evaluatedCount: number;
}

export interface StudentPromotionItemDto {
  studentId: string;
  resultStatus: 'Promoted' | 'Detained' | 'Passed with Grace' | 'Double Promoted' | 'Migrated' | 'Compartment Hold' | 'Graduated' | string;
  newRollNumber?: string;
  remarks?: string;
  examPercentage?: number;
  examTotalMarks?: string;
  examGrade?: string;
  examResultStatus?: string;
}

export interface ExecutePromotionRequestDto {
  fromClassId?: string;
  fromSectionId?: string;
  fromAcademicYear?: string;
  toClassId?: string;
  toSectionId?: string;
  toAcademicYear?: string;
  promotions: StudentPromotionItemDto[];
  scope?: 'School' | 'Coaching';
  fromBatchId?: string;
  toBatchId?: string;
  graduateMode?: boolean;
}

export interface PromotionExecutionResultDto {
  totalProcessed: number;
  promotedCount: number;
  detainedCount: number;
  message: string;
  promotedStudentIds: string[];
}

export interface StudentPromotionHistoryDto {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  fromClassId?: string;
  fromClassName?: string;
  fromSectionId?: string;
  fromSectionName?: string;
  fromRollNumber?: string;
  fromAcademicYear: string;
  toClassId?: string;
  toClassName?: string;
  toSectionId?: string;
  toSectionName?: string;
  toRollNumber?: string;
  toAcademicYear: string;
  resultStatus: string;
  promotionDate: string;
  promotedBy?: string;
  remarks?: string;
  examPercentage?: number;
  examTotalMarks?: string;
  examGrade?: string;
  scope?: string;
  fromBatchId?: string;
  fromBatchName?: string;
  toBatchId?: string;
  toBatchName?: string;
}

// ─── School Examination & Marks Entry Interfaces ───────────

export interface SchoolExamDto {
  id: string;
  title: string;
  subject: string;
  examType: string;
  academicYear: string;
  classId: string;
  className: string;
  sectionId?: string;
  sectionName?: string;
  maxMarks: number;
  passingMarks: number;
  testDate: string;
  totalStudents: number;
  evaluatedStudents: number;
  evaluatorTeacherId?: string;
  evaluatorTeacherName?: string;
  evaluatorPhone?: string;
  evaluationStatus?: 'Scheduled' | 'CopiesUnderEvaluation' | 'EvaluationCompleted' | 'MarksEntered' | 'MarksLocked' | string;
  evaluationDueDate?: string;
  totalCopiesIssued?: number;
  copiesSubmittedDate?: string;
  isMarksLocked?: boolean;
  marksLockedAt?: string;
  marksLockedBy?: string;
  evaluationRemarks?: string;
  isExamConducted?: boolean;
  examConductedAt?: string;
  examConductedByUserId?: string;
}

export interface UpdateExamEvaluationWorkflowDto {
  examId: string;
  evaluatorTeacherId?: string;
  evaluationStatus: string;
  evaluationDueDate?: string;
  totalCopiesIssued?: number;
  copiesSubmittedDate?: string;
  evaluationRemarks?: string;
}

export interface LockExamMarksDto {
  examId: string;
  lockState: boolean;
  reason?: string;
}

export interface BlankAwardSheetItemDto {
  studentId: string;
  rollNumber: string;
  schoolRollNumber: string;
  admissionNumber: string;
  studentName: string;
  gender?: string;
  sectionName?: string;
}

export interface BlankAwardSheetDto {
  examId: string;
  examTitle: string;
  subject: string;
  examType: string;
  academicYear: string;
  className: string;
  sectionName?: string;
  maxMarks: number;
  passingMarks: number;
  examDate: string;
  evaluatorTeacherName?: string;
  totalCopiesIssued?: number;
  evaluationDueDate?: string;
  students: BlankAwardSheetItemDto[];
}

export interface CreateSchoolExamItemDto {
  subject: string;
  title: string;
  testDate: string;
  maxMarks: number;
  passingMarks: number;
}

export interface CreateBulkSchoolExamsDto {
  classId: string;
  sectionId?: string;
  academicYear: string;
  examType: string;
  exams: CreateSchoolExamItemDto[];
}

export interface SchoolExamMarksItemDto {
  studentId: string;
  studentName: string;
  rollNumber?: string;
  schoolRollNumber?: string;
  admissionNumber: string;
  gender?: string;
  marksObtained: number;
  isAbsent: boolean;
  remarks?: string;
  percentage: number;
  isPassed: boolean;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  outstandingDue?: number;
  isFeeCleared?: boolean;
  hasFeeOverride?: boolean;
  feeOverrideUntilDate?: string | null;
  feeOverrideRemarks?: string | null;
}

export interface SaveSchoolExamMarkItemDto {
  studentId: string;
  marksObtained: number;
  isAbsent: boolean;
  remarks?: string;
}

export interface SaveSchoolExamMarksDto {
  examId: string;
  marksList: SaveSchoolExamMarkItemDto[];
}

export interface ClassExamSubjectHeaderDto {
  examId: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
}

export interface ClassStudentMarksCellDto {
  examId: string;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks?: string;
}

export interface ClassStudentMultiSubjectRowDto {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber?: string;
  subjectMarks: ClassStudentMarksCellDto[];
}

export interface ClassMultiSubjectMatrixDto {
  classId: string;
  className: string;
  academicYear: string;
  examType: string;
  subjects: ClassExamSubjectHeaderDto[];
  students: ClassStudentMultiSubjectRowDto[];
}

export interface ClassSaveCellMarkDto {
  examId: string;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks?: string;
}

export interface ClassSaveStudentRowDto {
  studentId: string;
  subjectMarks: ClassSaveCellMarkDto[];
}

export interface SaveClassMultiSubjectMarksDto {
  classId: string;
  academicYear: string;
  examType: string;
  rows: ClassSaveStudentRowDto[];
}

export interface ExamSettingDto {
  id: string;
  passingPercentage: number;
  maxCompartmentSubjects: number;
  allowGraceMarks: boolean;
  maxGraceMarks: number;
  schoolAffiliationNumber?: string;
  principalSignTitle?: string;
  classTeacherSignTitle?: string;
  resultDeclarationNote?: string;
  activeAcademicYear?: string;
  nextAcademicYear?: string;
  availableAcademicYears?: string;
  availableExamTypes?: string;
  evaluationDueDays?: number;
  officialSealUrl?: string | null;
  principalSignatureUrl?: string | null;
  admitCardFeePolicy?: string;
  admitCardMaxAllowedDue?: number;
  includeFutureInvoicesInAdmitCardDue?: boolean;
  monthlyTestWeightPercent?: number;
  monthlyAttendanceWeightPercent?: number;
  monthlyHomeworkWeightPercent?: number;
  monthlyBehaviourWeightPercent?: number;
  monthlyZeroDataPolicy?: string;
  gradeScaleJson?: string | null;
}

export interface UpdateExamSettingDto {
  passingPercentage: number;
  maxCompartmentSubjects: number;
  allowGraceMarks: boolean;
  maxGraceMarks: number;
  schoolAffiliationNumber?: string;
  principalSignTitle?: string;
  classTeacherSignTitle?: string;
  resultDeclarationNote?: string;
  activeAcademicYear?: string;
  nextAcademicYear?: string;
  availableAcademicYears?: string;
  availableExamTypes?: string;
  evaluationDueDays?: number;
  officialSealUrl?: string | null;
  principalSignatureUrl?: string | null;
  admitCardFeePolicy?: string;
  admitCardMaxAllowedDue?: number;
  includeFutureInvoicesInAdmitCardDue?: boolean;
  monthlyTestWeightPercent?: number;
  monthlyAttendanceWeightPercent?: number;
  monthlyHomeworkWeightPercent?: number;
  monthlyBehaviourWeightPercent?: number;
  monthlyZeroDataPolicy?: string;
  gradeScaleJson?: string | null;
}

export interface AcademicConfigDto {
  activeAcademicYear: string;
  nextAcademicYear: string;
  availableAcademicYears: string[];
  availableExamTypes: string[];
  evaluationDueDays: number;
  passingPercentage: number;
}

export interface ConsolidatedSubjectDetailDto {
  subject: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  grade: string;
  isPassed: boolean;
}

export interface ConsolidatedStudentResultDto {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber: string;
  subjectMarks: { [subject: string]: number | null };
  totalObtained: number;
  totalMax: number;
  overallPercentage: number;
  grade: string;
  resultStatus: string; // "Passed", "Compartment", "Failed", "Passed with Grace", "Absent"
  rank: number;
  failedSubjectCount: number;
  promotionVerdict: string;
  attendancePercentage: number;
  presentDays: number;
  totalAttendanceDays: number;
  fatherName?: string;
  motherName?: string;
  dateOfBirth?: string;
  gender?: string;
  parentWhatsAppPhone?: string;
  sectionName?: string;
  subjectDetails: ConsolidatedSubjectDetailDto[];
  classTeacherName?: string;
  photoUrl?: string | null;
  houseName?: string | null;
  houseColorHex?: string | null;
  coScholasticGrades?: Array<{ areaName: string; grade: string; remarks?: string | null }> | null;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  outstandingDue?: number;
  isFeeCleared?: boolean;
  hasFeeOverride?: boolean;
  feeOverrideUntilDate?: string | null;
  feeOverrideRemarks?: string | null;
}

export interface ConsolidatedClassResultDto {
  classId: string;
  className: string;
  academicYear: string;
  examType: string;
  subjects: string[];
  passingPercentage: number;
  totalStudents: number;
  passedCount: number;
  compartmentCount: number;
  failedCount: number;
  settings: ExamSettingDto;
  students: ConsolidatedStudentResultDto[];
  page?: number;
  pageSize?: number;
  totalFilteredCount?: number;
  clearedCount?: number;
  feeHeldCount?: number;
  suspendedCount?: number;
}

export interface SendAnnualResultWhatsAppDto {
  studentId: string;
  studentName: string;
  recipientPhone: string;
  examTitle: string;
  academicYear: string;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  grade: string;
  resultStatus: string;
  rank?: number;
}

export interface SchoolAttendanceStudentRowDto {
  studentId: string;
  studentName: string;
  schoolRollNumber?: string | null;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  profilePhoto?: string | null;
  parentWhatsAppPhone?: string | null;
  status: string;
  remarks?: string | null;
  attendanceId?: string | null;
  capturedAt?: string | null;
  captureSource?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
}

export interface BulkSchoolAttendanceDto {
  classId: string;
  sectionId?: string | null;
  attendanceDate: string;
  sendWhatsAppAlerts: boolean;
  items: Array<{
    studentId: string;
    status: string;
    remarks?: string | null;
    checkInTime?: string | null;
    checkOutTime?: string | null;
  }>;
}

export interface MonthlyBulkAttendanceDto {
  classId: string;
  sectionId?: string | null;
  year: number;
  month: number;
  mode: 'FillMissingOnly' | 'Overwrite';
  status: string;
  remarks?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  excludeSundays?: boolean;
  excludeHolidays?: boolean;
}

export interface MonthlyAttendancePreviewDayDto {
  dayNumber: number;
  dateStr: string;
  dayOfWeek: string;
  isSunday: boolean;
  isHoliday: boolean;
  holidayName?: string | null;
  isFuture: boolean;
  isPastOrToday: boolean;
  isWorkingDay: boolean;
  existingCount: number;
}

export interface MonthlyAttendancePreviewDto {
  year: number;
  month: number;
  monthName: string;
  totalDaysInMonth: number;
  sundaysCount: number;
  holidaysCount: number;
  workingDaysCount: number;
  futureDaysCount: number;
  totalStudents: number;
  expectedRecords: number;
  existingRecordsCount: number;
  days: MonthlyAttendancePreviewDayDto[];
}

@Injectable({
  providedIn: 'root'
})
export class SchoolService {
  private apiUrl = `${API_BASE}/school`;

  constructor(private http: HttpClient) {}

  getClasses(activeOnly: boolean = false, scope?: string, branchId?: string | null): Observable<SchoolClassDto[]> {
    const params: any = { activeOnly };
    if (scope) params.scope = scope;
    if (branchId) params.branchId = branchId;
    return this.http.get<SchoolClassDto[]>(`${this.apiUrl}/classes`, { params });
  }

  getClassById(id: string): Observable<SchoolClassDto> {
    return this.http.get<SchoolClassDto>(`${this.apiUrl}/classes/${id}`);
  }

  createClass(dto: CreateSchoolClassDto): Observable<SchoolClassDto> {
    return this.http.post<SchoolClassDto>(`${this.apiUrl}/classes`, dto);
  }

  updateClass(id: string, dto: UpdateSchoolClassDto): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/classes/${id}`, dto);
  }

  deleteClass(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/classes/${id}`);
  }

  getSections(classId?: string): Observable<SchoolSectionDto[]> {
    const params: any = {};
    if (classId) params.classId = classId;
    return this.http.get<SchoolSectionDto[]>(`${this.apiUrl}/sections`, { params });
  }

  createSection(dto: CreateSchoolSectionDto): Observable<SchoolSectionDto> {
    return this.http.post<SchoolSectionDto>(`${this.apiUrl}/sections`, dto);
  }

  updateSection(id: string, dto: UpdateSchoolSectionDto): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/sections/${id}`, dto);
  }

  deleteSection(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/sections/${id}`);
  }

  getClassTeachersMatrix(): Observable<ClassTeacherMatrixItemDto[]> {
    return this.http.get<ClassTeacherMatrixItemDto[]>(`${this.apiUrl}/class-teachers-matrix`, {
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  quickAssignClassTeacher(sectionId: string, classTeacherId: string | null, forceReassign: boolean = false): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/sections/${sectionId}/class-teacher`, {
      classTeacherId,
      forceReassign
    });
  }

  searchSchoolStudents(query: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/students/search`, {
      params: { query }
    });
  }

  enrollInCoaching(dto: EnrollSchoolStudentInCoachingDto): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/students/enroll-coaching`, dto);
  }

  enrollSchoolStudentInCoaching(dto: EnrollSchoolStudentInCoachingDto): Observable<any> {
    return this.enrollInCoaching(dto);
  }

  getUnifiedStats(): Observable<UnifiedStatsDto> {
    return this.http.get<UnifiedStatsDto>(`${this.apiUrl}/stats`);
  }

  // ─── Student Promotion & Class Upgrade ───────────────────

  getClassExams(classId?: string, academicYear?: string, batchId?: string): Observable<ClassExamDto[]> {
    const params: any = {};
    if (classId) params.classId = classId;
    if (batchId) params.batchId = batchId;
    if (academicYear) params.academicYear = academicYear;
    return this.http.get<ClassExamDto[]>(`${this.apiUrl}/promotions/class-exams`, { params });
  }

  getPromotionCandidates(
    fromClassId?: string,
    fromSectionId?: string,
    academicYear?: string,
    examId?: string,
    passingPercentage?: number,
    fromBatchId?: string,
    scope: 'School' | 'Coaching' = 'School',
    examType?: string,
    targetAcademicYear?: string,
    branchId?: string | null,
    gridParams?: {
      page?: number;
      pageSize?: number;
      search?: string | null;
      examResultFilter?: string | null;
      eligibilityFilter?: string | null;
      sortBy?: string | null;
      sortDir?: 'asc' | 'desc' | string | null;
    }
  ): Observable<PromotionCandidatesPagedResultDto> {
    const params: any = { scope };
    if (fromClassId) params.fromClassId = fromClassId;
    if (fromSectionId) params.fromSectionId = fromSectionId;
    if (fromBatchId) params.fromBatchId = fromBatchId;
    if (academicYear) params.academicYear = academicYear;
    if (examId) params.examId = examId;
    if (examType) params.examType = examType;
    if (targetAcademicYear) params.targetAcademicYear = targetAcademicYear;
    if (branchId) params.branchId = branchId;
    if (passingPercentage !== undefined && passingPercentage !== null) params.passingPercentage = passingPercentage;
    if (gridParams) {
      if (gridParams.page) params.page = gridParams.page;
      if (gridParams.pageSize) params.pageSize = gridParams.pageSize;
      if (gridParams.search) params.search = gridParams.search;
      if (gridParams.examResultFilter) params.examResultFilter = gridParams.examResultFilter;
      if (gridParams.eligibilityFilter) params.eligibilityFilter = gridParams.eligibilityFilter;
      if (gridParams.sortBy) params.sortBy = gridParams.sortBy;
      if (gridParams.sortDir) params.sortDir = gridParams.sortDir;
    }
    return this.http.get<PromotionCandidatesPagedResultDto>(`${this.apiUrl}/promotions/candidates`, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  executePromotion(dto: ExecutePromotionRequestDto): Observable<PromotionExecutionResultDto> {
    return this.http.post<PromotionExecutionResultDto>(`${this.apiUrl}/promotions/execute`, dto);
  }

  getPromotionHistory(
    classId?: string,
    academicYear?: string,
    page = 1,
    pageSize = 20,
    batchId?: string,
    scope?: string
  ): Observable<{ totalCount: number; page: number; pageSize: number; items: StudentPromotionHistoryDto[] }> {
    const params: any = { page, pageSize };
    if (classId) params.classId = classId;
    if (batchId) params.batchId = batchId;
    if (scope) params.scope = scope;
    if (academicYear) params.academicYear = academicYear;
    return this.http.get<{ totalCount: number; page: number; pageSize: number; items: StudentPromotionHistoryDto[] }>(`${this.apiUrl}/promotions/history`, { params });
  }

  revertPromotion(historyIds: string[]): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/promotions/revert`, historyIds);
  }

  // ─── School Examinations & Marks Entry ───────────────────

  getSchoolExams(params: {
    classId?: string;
    sectionId?: string;
    academicYear?: string;
    examType?: string;
    searchTerm?: string;
    page?: number;
    pageSize?: number;
  }): Observable<{ totalCount: number; page: number; pageSize: number; items: SchoolExamDto[] }> {
    const httpParams: any = {};
    if (params.classId) httpParams.classId = params.classId;
    if (params.sectionId) httpParams.sectionId = params.sectionId;
    if (params.academicYear) httpParams.academicYear = params.academicYear;
    if (params.examType) httpParams.examType = params.examType;
    if (params.searchTerm) httpParams.searchTerm = params.searchTerm;
    httpParams.page = params.page || 1;
    httpParams.pageSize = params.pageSize || 20;

    return this.http.get<{ totalCount: number; page: number; pageSize: number; items: SchoolExamDto[] }>(
      `${this.apiUrl}/exams`,
      { params: httpParams, headers: { 'X-Skip-Loader': 'true' } }
    );
  }

  createBulkSchoolExams(dto: CreateBulkSchoolExamsDto): Observable<SchoolExamDto[]> {
    return this.http.post<SchoolExamDto[]>(`${this.apiUrl}/exams/bulk`, dto);
  }

  getSchoolExamMarks(examId: string): Observable<SchoolExamMarksItemDto[]> {
    return this.http.get<SchoolExamMarksItemDto[]>(`${this.apiUrl}/exams/${examId}/marks`);
  }

  saveSchoolExamMarks(dto: SaveSchoolExamMarksDto): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/exams/bulk-marks`, dto);
  }

  getClassMultiSubjectMarks(
    classId: string,
    academicYear: string,
    examType: string,
    sectionId?: string
  ): Observable<ClassMultiSubjectMatrixDto> {
    const params: any = { classId, academicYear, examType };
    if (sectionId) params.sectionId = sectionId;
    return this.http.get<ClassMultiSubjectMatrixDto>(`${this.apiUrl}/exams/class-multi-marks`, { params });
  }

  saveClassMultiSubjectMarks(dto: SaveClassMultiSubjectMarksDto): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/exams/class-multi-marks`, dto);
  }

  getExamSettings(): Observable<ExamSettingDto> {
    return this.http.get<ExamSettingDto>(`${this.apiUrl}/exam-settings`);
  }

  updateExamSettings(dto: UpdateExamSettingDto): Observable<ExamSettingDto> {
    return this.http.put<ExamSettingDto>(`${this.apiUrl}/exam-settings`, dto);
  }

  getAcademicConfig(): Observable<AcademicConfigDto> {
    return this.http.get<AcademicConfigDto>(`${this.apiUrl}/academic-config`);
  }

  sendAnnualResultWhatsApp(dto: SendAnnualResultWhatsAppDto): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/exams/whatsapp-result`, dto);
  }

  getConsolidatedResults(
    classId: string,
    academicYear: string,
    examType?: string,
    sectionId?: string,
    passingPercentage?: number,
    maxCompartmentSubjects?: number,
    allowGraceMarks?: boolean,
    maxGraceMarks?: number,
    options?: {
      branchId?: string | null;
      page?: number;
      pageSize?: number;
      sortBy?: string | null;
      sortDir?: 'asc' | 'desc';
      search?: string | null;
      resultFilter?: string | null;
      feeFilter?: string | null;
    }
  ): Observable<ConsolidatedClassResultDto> {
    const params: any = { classId, academicYear };
    if (examType) params.examType = examType;
    if (sectionId) params.sectionId = sectionId;
    if (passingPercentage !== undefined && passingPercentage !== null) params.passingPercentage = passingPercentage;
    if (maxCompartmentSubjects !== undefined && maxCompartmentSubjects !== null) params.maxCompartmentSubjects = maxCompartmentSubjects;
    if (allowGraceMarks !== undefined && allowGraceMarks !== null) params.allowGraceMarks = allowGraceMarks;
    if (maxGraceMarks !== undefined && maxGraceMarks !== null) params.maxGraceMarks = maxGraceMarks;
    if (options?.branchId) params.branchId = options.branchId;
    if (options?.page && options.page > 0) params.page = options.page;
    if (options?.pageSize !== undefined && options.pageSize >= 0) params.pageSize = options.pageSize;
    if (options?.sortBy) params.sortBy = options.sortBy;
    if (options?.sortDir) params.sortDir = options.sortDir;
    if (options?.search) params.search = options.search;
    if (options?.resultFilter) params.resultFilter = options.resultFilter;
    if (options?.feeFilter) params.feeFilter = options.feeFilter;

    return this.http.get<ConsolidatedClassResultDto>(`${this.apiUrl}/exams/consolidated-results`, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  deleteSchoolExam(examId: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/exams/${examId}`);
  }

  updateExamEvaluationWorkflow(dto: UpdateExamEvaluationWorkflowDto): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/exams/evaluation-workflow`, dto);
  }

  lockExamMarks(dto: LockExamMarksDto): Observable<{ message: string; isLocked: boolean }> {
    return this.http.post<{ message: string; isLocked: boolean }>(`${this.apiUrl}/exams/lock-marks`, dto);
  }

  getBlankAwardSheet(examId: string): Observable<BlankAwardSheetDto> {
    return this.http.get<BlankAwardSheetDto>(`${this.apiUrl}/exams/${examId}/award-sheet`);
  }

  getMyExams(academicYear?: string, examType?: string, category?: string): Observable<StudentMyExamsDto> {
    let params = new HttpParams();
    if (academicYear) params = params.set('academicYear', academicYear);
    if (examType && examType !== 'All') params = params.set('examType', examType);
    if (category && category !== 'all') params = params.set('category', category);
    return this.http.get<StudentMyExamsDto>(`${this.apiUrl}/my-exams`, { params });
  }

  getTeachers(activeOnly: boolean = true, staffType?: string): Observable<any[]> {
    let params: any = { activeOnly };
    if (staffType) params.staffType = staffType;
    return this.http.get<any[]>(`${API_BASE}/teachers`, { params });
  }

  getSchoolAttendance(classId: string, sectionId?: string, date?: string): Observable<SchoolAttendanceStudentRowDto[]> {
    const params: any = { classId };
    if (sectionId) params.sectionId = sectionId;
    if (date) params.date = date;
    return this.http.get<SchoolAttendanceStudentRowDto[]>(`${API_BASE}/students/school/attendance`, { params });
  }

  saveBulkSchoolAttendance(payload: BulkSchoolAttendanceDto): Observable<any> {
    return this.http.post<any>(`${API_BASE}/students/school/attendance/bulk`, payload);
  }

  getMonthlyAttendancePreview(classId: string, sectionId?: string | null, year?: number, month?: number): Observable<MonthlyAttendancePreviewDto> {
    let params: any = { classId };
    if (sectionId) params.sectionId = sectionId;
    if (year) params.year = year;
    if (month) params.month = month;
    return this.http.get<MonthlyAttendancePreviewDto>(`${API_BASE}/students/school/attendance/monthly-preview`, { params });
  }

  saveMonthlyBulkAttendance(payload: MonthlyBulkAttendanceDto): Observable<any> {
    return this.http.post<any>(`${API_BASE}/students/school/attendance/monthly-bulk`, payload);
  }

  getSectionRoutine(sectionId: string): Observable<SectionPeriodRoutineDto[]> {
    return this.http.get<SectionPeriodRoutineDto[]>(`${this.apiUrl}/sections/${sectionId}/routine`);
  }

  getAllSectionRoutines(): Observable<SectionPeriodRoutineDto[]> {
    return this.http.get<SectionPeriodRoutineDto[]>(`${this.apiUrl}/routines/all`);
  }

  addSectionPeriod(sectionId: string, dto: CreateSectionPeriodRequestDto): Observable<SectionPeriodRoutineDto> {
    return this.http.post<SectionPeriodRoutineDto>(`${this.apiUrl}/sections/${sectionId}/routine`, dto);
  }

  updateSectionPeriod(assignmentId: string, dto: CreateSectionPeriodRequestDto): Observable<SectionPeriodRoutineDto> {
    return this.http.put<SectionPeriodRoutineDto>(`${this.apiUrl}/sections/routine/${assignmentId}`, dto);
  }

  removeSectionPeriod(assignmentId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/sections/routine/${assignmentId}`);
  }

  // ─── School Period Slots & Timetable Timings ───────────────────
  getPeriodSlots(branchId?: string | null, activeOnly: boolean = true): Observable<SchoolPeriodSlotDto[]> {
    const params: any = { activeOnly };
    if (branchId) params.branchId = branchId;
    return this.http.get<SchoolPeriodSlotDto[]>(`${this.apiUrl}/period-slots`, { params });
  }

  bulkSavePeriodSlots(payload: BulkSaveSchoolPeriodSlotsDto): Observable<SchoolPeriodSlotDto[]> {
    return this.http.post<SchoolPeriodSlotDto[]>(`${this.apiUrl}/period-slots/bulk`, payload);
  }

  generatePeriodSlotsPreview(req: GeneratePeriodSlotsRequestDto): Observable<CreateSchoolPeriodSlotDto[]> {
    return this.http.post<CreateSchoolPeriodSlotDto[]>(`${this.apiUrl}/period-slots/generate-preview`, req);
  }

  deletePeriodSlot(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/period-slots/${id}`);
  }

  getSmartBellSettings(branchId?: string | null): Observable<SmartBellSettingDto> {
    const params: any = {};
    if (branchId) params.branchId = branchId;
    return this.http.get<SmartBellSettingDto>(`${this.apiUrl}/smart-bell-settings`, { params });
  }

  saveSmartBellSettings(dto: Partial<SmartBellSettingDto>): Observable<SmartBellSettingDto> {
    return this.http.post<SmartBellSettingDto>(`${this.apiUrl}/smart-bell-settings`, dto);
  }

  getActivityTypes(branchId?: string | null): Observable<SchoolActivityTypeDto[]> {
    const params: any = {};
    if (branchId) params.branchId = branchId;
    return this.http.get<SchoolActivityTypeDto[]>(`${this.apiUrl}/activity-types`, { params });
  }

  createActivityType(dto: CreateSchoolActivityTypeDto): Observable<SchoolActivityTypeDto> {
    return this.http.post<SchoolActivityTypeDto>(`${this.apiUrl}/activity-types`, dto);
  }

  deleteActivityType(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/activity-types/${id}`);
  }
}

export interface SchoolActivityTypeDto {
  id: string;
  branchId?: string | null;
  name: string;
  displayNameHi?: string;
  icon?: string;
  colorHex?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface CreateSchoolActivityTypeDto {
  branchId?: string | null;
  name: string;
  displayNameHi?: string;
  icon?: string;
  colorHex?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface SchoolPeriodSlotDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  name: string;
  startTime: string;
  endTime: string;
  timeSlot: string;
  isBreak: boolean;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  slotType?: string;
}

export interface SmartBellSettingDto {
  id?: string;
  tenantId?: string;
  branchId?: string | null;
  isEnabled: boolean;
  preBellWarningMinutes: number;
  voiceAnnouncementEnabled: boolean;
  voiceLanguage: string;
  bellType: string;
  bellDurationSeconds: number;
  lunchBellDurationSeconds: number;
  dismissalBellDurationSeconds: number;
  volume: number;
  broadcastMode: string;
  silentOnHolidays: boolean;
  warningTemplateHi: string;
  warningTemplateEn: string;
  periodOverTemplateHi: string;
  periodOverTemplateEn: string;
  isAssemblyEnabled?: boolean;
  assemblyStartTime?: string;
  assemblyDurationMinutes?: number;
  assemblyWarningLeadMinutes?: number;
  assemblyDaysOfWeek?: string;
  assemblyWarningTemplateHi?: string;
  assemblyWarningTemplateEn?: string;
  assemblyDismissalTemplateHi?: string;
  assemblyDismissalTemplateEn?: string;
  emergencySirenEnabled?: boolean;
  isPhysicalRelayEnabled?: boolean;
  physicalRelayWebhookUrl?: string | null;
  physicalRelayPulseSeconds?: number;
  divisionScope?: string;
  updatedAt?: string;
}

export interface CreateSchoolPeriodSlotDto {
  branchId?: string | null;
  name: string;
  startTime: string;
  endTime: string;
  timeSlot?: string;
  isBreak: boolean;
  displayOrder: number;
  isActive?: boolean;
  slotType?: string;
}

export interface BulkSaveSchoolPeriodSlotsDto {
  branchId?: string | null;
  slots: CreateSchoolPeriodSlotDto[];
}

export interface GeneratePeriodSlotsRequestDto {
  branchId?: string | null;
  schoolStartTime: string;
  periodDurationMinutes: number;
  totalPeriods: number;
  breakAfterPeriod?: number;
  breakDurationMinutes?: number;
  activityAfterPeriod?: number;
  activityDurationMinutes?: number;
  activityName?: string;
  activityType?: string;
}

export interface StudentMyExamItemDto {
  id: string;
  title: string;
  subject: string;
  examType: string;
  academicYear: string;
  testDate: string;
  maxMarks: number;
  passingMarks: number;
  evaluationStatus: string;
  isMarksLocked: boolean;
  marksObtained: number | null;
  isAbsent: boolean;
  percentage: number | null;
  grade: string | null;
  isPassed: boolean | null;
  remarks: string | null;
  rank: number | null;
  daysRemaining: number;
  evaluatorTeacherName?: string | null;
  category?: string;
  batchName?: string | null;
  className?: string | null;
}

export interface StudentExamPerformanceSummaryDto {
  totalExams: number;
  evaluatedExams: number;
  upcomingExams: number;
  totalMaxMarks: number;
  totalMarksObtained: number;
  overallPercentage: number;
  overallGrade: string;
  passedExamsCount: number;
  failedExamsCount: number;
  resultStatus: string;
}

export interface StudentMyInfoSummaryDto {
  studentId: string;
  studentName: string;
  rollNumber: string;
  schoolRollNumber?: string | null;
  coachingRollNumber?: string | null;
  admissionNumber?: string | null;
  classId?: string | null;
  className: string;
  sectionId?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  batchSubject?: string | null;
  branchName?: string | null;
  academicYear?: string | null;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  profilePhoto?: string | null;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  outstandingDue?: number;
  isFeeCleared?: boolean;
  hasFeeOverride?: boolean;
  feeOverrideUntilDate?: string | null;
  feeOverrideRemarks?: string | null;
  admitCardFeePolicy?: string;
  admitCardMaxAllowedDue?: number;
}

export interface StudentMyExamsDto {
  student: StudentMyInfoSummaryDto;
  summary: StudentExamPerformanceSummaryDto;
  exams: StudentMyExamItemDto[];
  availableSessions: string[];
  availableExamTypes: string[];
  consolidatedResult?: ConsolidatedStudentResultDto | null;
}

