import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface StudentAdmitCardItemDto {
  studentId: string;
  studentName: string;
  rollNumber: string;
  batchName: string;
  parentName: string;
  parentWhatsAppPhone: string;
  photoUrl?: string;
  outstandingDue: number;
  isFeeCleared: boolean;
  examRollNumber: string;
  centerName: string;
  reportingTime: string;
  examDuration: string;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  hasFeeOverride?: boolean;
  feeOverrideUntilDate?: string | null;
  feeOverrideRemarks?: string | null;
}

export interface ExamAdmitCardDto {
  testId: string;
  examTitle: string;
  subject: string;
  examDate: string;
  maxMarks: number;
  batchName: string;
  branchName: string;
  students: StudentAdmitCardItemDto[];
  admitCardFeePolicy?: 'StrictBlock' | 'ProvisionalWithNotice' | 'AllowAll' | string;
  admitCardMaxAllowedDue?: number;
  includeFutureInvoicesInAdmitCardDue?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class CoachingService {
  private readonly BASE_URL = environment.apiUrl;

  constructor(private http: HttpClient) {}

  getDashboardSummary(): Observable<any> {
    return this.http.get(`${this.BASE_URL}/dashboard/summary`);
  }

  getStudentDashboardSummary(): Observable<StudentDashboardSummary> {
    return this.http.get<StudentDashboardSummary>(`${this.BASE_URL}/dashboard/student-summary`);
  }

  getTeacherDashboardSummary(): Observable<TeacherDashboardSummary> {
    return this.http.get<TeacherDashboardSummary>(`${this.BASE_URL}/dashboard/teacher-summary`);
  }

  getStudents(batchId?: string, classId?: string, sectionId?: string, branchId?: string): Observable<any[]> {
    let params: any = {};
    if (batchId) params.batchId = batchId;
    if (classId) params.classId = classId;
    if (sectionId) params.sectionId = sectionId;
    if (branchId) params.branchId = branchId;
    return this.http.get<any[]>(`${this.BASE_URL}/students`, { params });
  }

  getStudentAdmissionRecord(studentId: string, branchId?: string): Observable<any[]> {
    const params: any = { studentId };
    if (branchId) params.branchId = branchId;
    return this.http.get<any[]>(`${this.BASE_URL}/students`, { params });
  }

  getStudentsPaged(
    pageNumber: number = 1,
    pageSize: number = 10,
    searchTerm: string = '',
    sortBy: string = 'rollNumber',
    sortDescending: boolean = false,
    batchId?: string,
    stream?: string,
    classId?: string,
    sectionId?: string,
    status?: string,
    admissionYear?: number | null
  ): Observable<any> {
    let params: any = {
      pageNumber: pageNumber.toString(),
      pageSize: pageSize.toString(),
      sortBy,
      sortDescending: sortDescending.toString()
    };

    if (searchTerm) params.searchTerm = searchTerm;
    if (batchId) params.batchId = batchId;
    if (stream) params.stream = stream;
    if (classId) params.classId = classId;
    if (sectionId) params.sectionId = sectionId;
    if (status) params.status = status;
    if (admissionYear) params.admissionYear = admissionYear.toString();

    return this.http.get<any>(`${this.BASE_URL}/students/paged`, { params });
  }

  getStudentClearanceStatus(id: string): Observable<any> {
    return this.http.get<any>(`${this.BASE_URL}/students/${id}/clearance-status`);
  }

  markStudentLeft(id: string, payload: {
    leavingDate: string;
    leavingReason: string;
    remarks?: string;
    vacateHostelBed: boolean;
    customTCNumber?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/${id}/mark-left`, payload);
  }

  reAdmitStudent(id: string, payload?: {
    reAdmissionDate?: string;
    remarks?: string;
    classId?: string;
    sectionId?: string;
    batchId?: string;
    newRollNumber?: string;
    reAdmissionFee?: number;
    resetTC?: boolean;
  }): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/${id}/re-admit`, payload || {
      reAdmissionDate: new Date().toISOString(),
      remarks: 'Student re-admitted by admin'
    });
  }

  suspendStudent(id: string, payload: {
    suspendedFromDate: string;
    suspendedUntilDate?: string | null;
    suspensionReason: string;
    suspensionRemarks?: string;
    pauseFeesDuringSuspension?: boolean;
  }): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/${id}/suspend`, payload);
  }

  resumeStudent(id: string, payload?: { remarks?: string }): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/${id}/resume`, payload || {});
  }

  grantExamFeeOverride(id: string, payload?: { untilDate?: string | null; remarks?: string }): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/${id}/exam-fee-override`, payload || {});
  }

  revokeExamFeeOverride(id: string): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/${id}/revoke-exam-fee-override`, {});
  }

  getNextRollNumber(batchId: string): Observable<{ rollNumber: string }> {
    return this.http.get<{ rollNumber: string }>(`${this.BASE_URL}/students/next-roll-number`, {
      params: { batchId }
    });
  }

  getNextAdmissionNumber(year?: number, joiningDate?: string): Observable<{ admissionNumber: string }> {
    const params: string[] = [];
    if (year && year >= 2000 && year <= 2100) params.push(`year=${year}`);
    if (joiningDate) params.push(`joiningDate=${encodeURIComponent(joiningDate)}`);
    const query = params.length > 0 ? `?${params.join('&')}` : '';
    return this.http.get<{ admissionNumber: string }>(`${this.BASE_URL}/students/next-admission-number${query}`);
  }

  getNextSchoolRollNumber(classId: string): Observable<{ schoolRollNumber: string }> {
    return this.http.get<{ schoolRollNumber: string }>(`${this.BASE_URL}/students/next-school-roll-number`, {
      params: { classId }
    });
  }

  checkPhoneDuplicate(phone: string, excludeStudentId?: string, currentStudentName?: string): Observable<{
    isFound: boolean;
    isDuplicate: boolean;
    isSibling: boolean;
    studentId?: string | null;
    studentName: string | null;
    parentName: string | null;
    motherName?: string | null;
    address?: string | null;
    gender?: string | null;
    isSchoolStudent?: boolean;
    isCoachingStudent?: boolean;
    admissionNumber?: string | null;
    schoolRollNumber?: string | null;
    isActive?: boolean;
    isSuspended?: boolean;
    className?: string | null;
    sectionName?: string | null;
    batchName: string | null;
    branchName: string | null;
    existingFamilyDiscountPercent?: number;
    isAlreadyLinked?: boolean;
    linkedDiscountPercent?: number | null;
    linkedRelationship?: string | null;
    linkedNotes?: string | null;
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
  }> {
    const params: any = { phone };
    if (excludeStudentId) params.excludeStudentId = excludeStudentId;
    if (currentStudentName) params.currentStudentName = currentStudentName;
    return this.http.get<any>(
      `${this.BASE_URL}/students/check-phone`, { params }
    );
  }

  checkAdmissionNumberDuplicate(admissionNumber: string, excludeStudentId?: string): Observable<{
    isDuplicate: boolean;
    studentId?: string;
    studentName?: string | null;
    admissionNumber?: string | null;
    isActive?: boolean;
    isSuspended?: boolean;
    className?: string | null;
    sectionName?: string | null;
    batchName?: string | null;
    branchName?: string | null;
  }> {
    const params: any = { admissionNumber };
    if (excludeStudentId) params.excludeStudentId = excludeStudentId;
    return this.http.get<any>(`${this.BASE_URL}/students/check-admission-number`, { params });
  }

  deleteStudent(id: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/students/${id}`);
  }

  createStudent(student: any): Observable<any> {
    return this.http.post(`${this.BASE_URL}/students`, student);
  }

  updateStudent(id: string, student: any): Observable<any> {
    return this.http.put(`${this.BASE_URL}/students/${id}`, student);
  }

  getBatches(): Observable<any[]> {
    return this.http.get<any[]>(`${this.BASE_URL}/batches`);
  }

  updateBatchTimingsBulk(items: Array<{ batchId: string; shift?: string | null; startTime?: string | null; endTime?: string | null }>): Observable<any> {
    return this.http.put(`${this.BASE_URL}/batches/timings/bulk`, items);
  }

  getBatchAttendance(batchId: string, date?: string): Observable<any[]> {
    const params: any = {};
    if (date) params.date = date;
    return this.http.get<any[]>(`${this.BASE_URL}/students/batch/${batchId}/attendance`, { params });
  }

  saveBulkBatchAttendance(batchId: string, payload: {
    batchId: string;
    attendanceDate: string;
    sendWhatsAppAlerts: boolean;
    items: Array<{
      studentId: string;
      status: string;
      remarks?: string | null;
      checkInTime?: string | null;
      checkOutTime?: string | null;
    }>;
  }): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/students/batch/${batchId}/attendance/bulk`, payload);
  }

  createBatch(batch: any): Observable<any> {
    return this.http.post(`${this.BASE_URL}/batches`, batch);
  }

  getFeeInvoices(status?: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.BASE_URL}/fees/invoices`, { params: status ? { status } : {} });
  }

  collectFee(payload: any): Observable<any> {
    return this.http.post(`${this.BASE_URL}/fees/collect`, payload);
  }

  sendWhatsAppReminder(invoiceId: string): Observable<any> {
    return this.http.post(`${this.BASE_URL}/fees/send-reminder/${invoiceId}`, {});
  }

  getUrgentFeeReminders(
    pageIndex: number = 0,
    pageSize: number = 10,
    search: string = '',
    scope: string = 'All',
    classId: string = '',
    sortField: string = '',
    sortOrder: string = 'desc',
    options?: {
      sectionId?: string;
      batchId?: string;
      suspendedFilter?: 'active' | 'include' | 'only';
      fetchAll?: boolean;
    }
  ): Observable<any> {
    const params: any = {
      pageIndex,
      pageSize,
      search: search || '',
      scope: scope || 'All',
      sortField: sortField || '',
      sortOrder: sortOrder || 'desc'
    };
    if (classId) params.classId = classId;
    if (options?.sectionId) params.sectionId = options.sectionId;
    if (options?.batchId) params.batchId = options.batchId;
    if (options?.suspendedFilter) params.suspendedFilter = options.suspendedFilter;
    if (options?.fetchAll) params.fetchAll = 'true';
    return this.http.get<any>(`${this.BASE_URL}/dashboard/urgent-fee-reminders`, { params });
  }

  bulkSendFeeReminders(payload: {
    studentIds: string[];
    voiceGender?: 'Female' | 'Male';
    includeVoiceNote?: boolean;
  }): Observable<{
    requestedCount: number;
    sentCount: number;
    skippedAlreadySentCount: number;
    skippedInvalidPhoneCount: number;
    failedCount: number;
    wabaConfigured: boolean;
    message: string;
    sentStudentIds: string[];
  }> {
    return this.http.post<any>(`${this.BASE_URL}/dashboard/bulk-send-fee-reminders`, payload);
  }

  logReminderDispatched(payload: {
    studentId: string;
    studentName?: string;
    recipientPhone?: string;
    reminderType?: string;
    invoiceId?: string;
  }): Observable<any> {
    return this.http.post(`${this.BASE_URL}/dashboard/log-reminder-dispatched`, payload);
  }

  getTests(batchId?: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.BASE_URL}/tests`, { params: batchId ? { batchId } : {} });
  }

  getTestsPaged(
    pageNumber: number = 1,
    pageSize: number = 10,
    searchTerm: string = '',
    batchId: string = '',
    sortBy: string = 'testDate',
    sortDescending: boolean = true,
    classId: string = '',
    sectionId: string = '',
    category: string = '',
    batchScope: string = ''
  ): Observable<any> {
    let params: any = {
      pageNumber: pageNumber.toString(),
      pageSize: pageSize.toString(),
      sortBy,
      sortDescending: sortDescending.toString()
    };
    if (searchTerm) params.searchTerm = searchTerm;
    if (batchId) params.batchId = batchId;
    if (classId) params.classId = classId;
    if (sectionId) params.sectionId = sectionId;
    if (category && category !== 'all') params.category = category;
    if (batchScope && batchScope !== 'all') params.batchScope = batchScope;
    return this.http.get<any>(`${this.BASE_URL}/tests/paged`, { params });
  }

  createTest(test: any): Observable<any> {
    return this.http.post(`${this.BASE_URL}/tests`, test);
  }

  createBulkTests(tests: any[]): Observable<any[]> {
    return this.http.post<any[]>(`${this.BASE_URL}/tests/bulk`, tests);
  }

  getTestReportCard(testId: string): Observable<any> {
    return this.http.get(`${this.BASE_URL}/tests/${testId}/report`);
  }

  getTestMarks(testId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.BASE_URL}/tests/${testId}/marks`);
  }

  getTestAdmitCards(testId: string): Observable<ExamAdmitCardDto> {
    return this.http.get<ExamAdmitCardDto>(`${this.BASE_URL}/tests/${testId}/admit-cards`);
  }

  deleteTest(testId: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/tests/${testId}`);
  }

  saveBulkMarks(payload: any): Observable<any> {
    return this.http.post(`${this.BASE_URL}/tests/bulk-marks`, payload);
  }

  updateTestEvaluationWorkflow(testId: string, payload: any): Observable<any> {
    return this.http.put(`${this.BASE_URL}/tests/${testId}/evaluation-workflow`, payload);
  }

  submitTestForApproval(testId: string): Observable<any> {
    return this.http.put(`${this.BASE_URL}/tests/${testId}/submit-for-approval`, {});
  }

  approveAndLockTestMarks(testId: string, remarks?: string): Observable<any> {
    return this.http.put(`${this.BASE_URL}/tests/${testId}/approve-and-lock`, { remarks });
  }

  getMyTeacherProfile(): Observable<any> {
    return this.http.get<any>(`${this.BASE_URL}/teachers/my-class-section`);
  }

  unlockTestMarks(testId: string, reason: string): Observable<any> {
    return this.http.put(`${this.BASE_URL}/tests/${testId}/unlock-marks`, { reason });
  }

  rejectTestMarksForRevision(testId: string, reason: string): Observable<any> {
    return this.http.put(`${this.BASE_URL}/tests/${testId}/reject-revision`, { reason });
  }

  getTestAwardSheet(testId: string): Observable<any> {
    return this.http.get(`${this.BASE_URL}/tests/${testId}/award-sheet`);
  }

  getWhatsAppLogs(): Observable<any[]> {
    return this.http.get<any[]>(`${this.BASE_URL}/whatsapp/logs`);
  }

  getWhatsAppLogsPaged(
    pageNumber: number = 1,
    pageSize: number = 10,
    searchTerm: string = '',
    messageType: string = '',
    sortBy: string = 'sentAt',
    sortDescending: boolean = true,
    filters?: {
      fromDate?: string;
      toDate?: string;
      classId?: string;
      status?: string;
      branchId?: string | null;
    }
  ): Observable<any> {
    let params: any = {
      pageNumber: pageNumber.toString(),
      pageSize: pageSize.toString(),
      sortBy,
      sortDescending: sortDescending.toString()
    };
    if (searchTerm) params.searchTerm = searchTerm;
    if (messageType) params.messageType = messageType;
    if (filters?.fromDate) params.fromDate = filters.fromDate;
    if (filters?.toDate) params.toDate = filters.toDate;
    if (filters?.classId) params.classId = filters.classId;
    if (filters?.status) params.status = filters.status;
    if (filters?.branchId) params.branchId = filters.branchId;

    return this.http.get<any>(`${this.BASE_URL}/whatsapp/paged`, { params });
  }

  getWhatsAppMobileIssues(filters?: {
    classId?: string;
    branchId?: string | null;
    onlyWithDues?: boolean;
  }): Observable<any> {
    const params: any = {};
    if (filters?.classId) params.classId = filters.classId;
    if (filters?.branchId) params.branchId = filters.branchId;
    if (filters?.onlyWithDues) params.onlyWithDues = 'true';
    return this.http.get<any>(`${this.BASE_URL}/whatsapp/mobile-issues`, { params });
  }

  subscribeWhatsAppWabaWebhook(): Observable<any> {
    return this.http.post<any>(`${this.BASE_URL}/whatsapp/subscribe-waba`, {});
  }

  // ── Student 360 Profile & Documents ─────────────────────────────────────────
  getStudentProfile360(studentId: string): Observable<Student360Data> {
    return this.http.get<Student360Data>(`${this.BASE_URL}/students/${studentId}/profile-360`);
  }

  getMyStudentProfile360(): Observable<Student360Data> {
    return this.http.get<Student360Data>(`${this.BASE_URL}/students/my-profile-360`);
  }

  getStudentDocuments(studentId: string): Observable<StudentDocumentItem[]> {
    return this.http.get<StudentDocumentItem[]>(`${this.BASE_URL}/students/${studentId}/documents`);
  }

  addStudentDocument(studentId: string, payload: CreateStudentDocumentPayload): Observable<StudentDocumentItem> {
    return this.http.post<StudentDocumentItem>(`${this.BASE_URL}/students/${studentId}/documents`, payload);
  }

  deleteStudentDocument(studentId: string, docId: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/students/${studentId}/documents/${docId}`);
  }

  // ── 5 Attractive Student Features: Achievements, Discipline, PTM, Health ────
  addStudentAchievement(studentId: string, payload: CreateStudentAchievementDto): Observable<StudentAchievementDto> {
    return this.http.post<StudentAchievementDto>(`${this.BASE_URL}/students/${studentId}/achievements`, payload);
  }

  deleteStudentAchievement(studentId: string, achId: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/students/${studentId}/achievements/${achId}`);
  }

  addStudentDiscipline(studentId: string, payload: CreateStudentDisciplinaryDto): Observable<StudentDisciplinaryDto> {
    return this.http.post<StudentDisciplinaryDto>(`${this.BASE_URL}/students/${studentId}/discipline`, payload);
  }

  deleteStudentDiscipline(studentId: string, recId: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/students/${studentId}/discipline/${recId}`);
  }

  addStudentPtm(studentId: string, payload: CreateStudentPtmDto): Observable<StudentPtmDto> {
    return this.http.post<StudentPtmDto>(`${this.BASE_URL}/students/${studentId}/ptm`, payload);
  }

  deleteStudentPtm(studentId: string, ptmId: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/students/${studentId}/ptm/${ptmId}`);
  }

  saveStudentHealth(studentId: string, payload: SaveStudentHealthDto): Observable<StudentHealthDto> {
    return this.http.post<StudentHealthDto>(`${this.BASE_URL}/students/${studentId}/health`, payload);
  }

  // ── Sibling / Family Mapping ──────────────────────────────
  getStudentSiblings(studentId: string): Observable<StudentSiblingDto[]> {
    return this.http.get<StudentSiblingDto[]>(`${this.BASE_URL}/students/${studentId}/siblings`);
  }

  addStudentSibling(studentId: string, payload: AddStudentSiblingDto): Observable<StudentSiblingDto> {
    return this.http.post<StudentSiblingDto>(`${this.BASE_URL}/students/${studentId}/siblings`, payload);
  }

  deleteStudentSibling(linkId: string): Observable<any> {
    return this.http.delete(`${this.BASE_URL}/students/siblings/${linkId}`);
  }

  searchStudentsForSibling(query: string, excludeStudentId?: string): Observable<SiblingCandidateSearchDto[]> {
    let params: any = { query };
    if (excludeStudentId) params.excludeStudentId = excludeStudentId;
    return this.http.get<SiblingCandidateSearchDto[]>(`${this.BASE_URL}/students/search-for-sibling`, { params });
  }

  // ── Class Roll Number Re-Sequencer ─────────────────────────
  resequenceRollNumbers(payload: ResequenceRollNumbersRequestDto): Observable<ResequenceRollNumbersResultDto> {
    return this.http.post<ResequenceRollNumbersResultDto>(`${this.BASE_URL}/students/resequence-roll-numbers`, payload);
  }

  // ── Class Timetable & Routine ──────────────────────────────
  getMyTimetable(dayOfWeek?: string): Observable<StudentWeeklyTimetableDto> {
    const params: any = {};
    if (dayOfWeek) params.dayOfWeek = dayOfWeek;
    return this.http.get<StudentWeeklyTimetableDto>(`${this.BASE_URL}/students/my-timetable`, { params });
  }

  getStudentTimetable(studentId: string, dayOfWeek?: string): Observable<StudentWeeklyTimetableDto> {
    const params: any = {};
    if (dayOfWeek) params.dayOfWeek = dayOfWeek;
    return this.http.get<StudentWeeklyTimetableDto>(`${this.BASE_URL}/students/${studentId}/timetable`, { params });
  }

  // ── Portal Access & Credentials (Student & Parent) ───────
  getStudentPortalLogins(studentId: string): Observable<StudentPortalLoginInfoDto> {
    return this.http.get<StudentPortalLoginInfoDto>(`${this.BASE_URL}/students/${studentId}/portal-logins`);
  }

  createStudentPortalLogin(studentId: string, payload: CreateStudentPortalLoginRequestDto): Observable<StudentPortalLoginResultDto> {
    return this.http.post<StudentPortalLoginResultDto>(`${this.BASE_URL}/students/${studentId}/create-portal-login`, payload);
  }

  // ── Teachers & Faculty ─────────────────────────────────────
  getTeachers(staffType: string = 'Teaching'): Observable<any[]> {
    let params: any = {};
    if (staffType) params.staffType = staffType;
    return this.http.get<any[]>(`${this.BASE_URL}/teachers`, { params });
  }
}

// ── Portal Access DTO Interfaces ──────────────────────────────────────────
export interface StudentPortalLoginInfoDto {
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  classOrBatch?: string | null;
  parentName: string;
  parentPhone: string;
  profilePhoto?: string | null;
  hasStudentAccount: boolean;
  studentUsername?: string | null;
  defaultStudentUsername: string;
  defaultStudentPassword: string;
  hasParentAccount: boolean;
  parentUsername?: string | null;
  defaultParentUsername: string;
  defaultParentPassword: string;
  isParentLinkedToSiblings: boolean;
  siblingNames: string[];
}

export interface CreateStudentPortalLoginRequestDto {
  accountType: 'Student' | 'Parent' | 'Both';
  studentUsername?: string;
  studentPassword?: string;
  parentUsername?: string;
  parentPassword?: string;
  resetExistingPassword?: boolean;
  studentProfilePhoto?: string;
}

export interface StudentPortalLoginResultDto {
  success: boolean;
  message: string;
  loginInfo: StudentPortalLoginInfoDto;
}

// ── Sibling & Roll Number Interfaces ───────────────────────────────────────

export interface StudentSiblingDto {
  id: string;
  studentId: string;
  siblingStudentId: string;
  siblingName: string;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  schoolRollNumber?: string | null;
  rollNumber?: string | null;
  gender?: string | null;
  profilePhoto?: string | null;
  relationship: string;
  discountPercent: number;
  parentName?: string | null;
  parentPhone?: string | null;
  outstandingDues: number;
  notes?: string | null;
  createdAt: string;
}

export interface AddStudentSiblingDto {
  siblingStudentId: string;
  relationship: string;
  discountPercent: number;
  notes?: string | null;
}

export interface SiblingCandidateSearchDto {
  id: string;
  studentName: string;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  rollNumber?: string | null;
  schoolRollNumber?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  gender?: string | null;
  profilePhoto?: string | null;
  batchName?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
}

export interface ResequenceRollNumbersRequestDto {
  classId?: string | null;
  sectionId?: string | null;
  sortRule: string; // 'alphabetical' | 'gender_alphabetical' | 'admission_date' | 'admission_no' | 'current_roll'
  startFrom: number;
  prefix?: string;
  isDryRun: boolean;
  targetScope?: 'school' | 'coaching' | 'admission';
  batchId?: string | null;
  numberPadding?: number;
  fillBlanksOnly?: boolean;
}

export interface StudentRollNumberPreviewItemDto {
  studentId: string;
  studentName: string;
  admissionNumber?: string | null;
  gender?: string | null;
  currentRollNumber?: string | null;
  newRollNumber: string;
  status?: string | null; // 'Updated' | 'Unchanged' | 'New Assigned'
}

export interface ResequenceRollNumbersResultDto {
  totalStudents: number;
  updatedCount: number;
  isDryRun: boolean;
  sortRule: string;
  students: StudentRollNumberPreviewItemDto[];
}

// ── Interfaces for Student 360 & Documents ───────────────────────────────────

export interface StudentDetail360 {
  id: string;
  studentName: string;
  rollNumber: string;
  schoolRollNumber?: string | null;
  coachingRollNumber?: string | null;
  admissionNumber?: string | null;
  isSchoolStudent: boolean;
  isCoachingStudent: boolean;
  isHostelStudent: boolean;
  isLibraryMember: boolean;
  isTransportStudent: boolean;
  classId?: string | null;
  className?: string | null;
  sectionId?: string | null;
  sectionName?: string | null;
  classTeacherName?: string | null;
  classTeacherPhone?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  batchSubject?: string | null;
  parentName: string;
  parentWhatsAppPhone: string;
  motherName?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  age?: number | null;
  bloodGroup?: string | null;
  address?: string | null;
  profilePhoto?: string | null;
  isActive: boolean;
  joiningDate: string;
  coachingJoiningDate?: string | null;
  aadhaarNumber?: string | null;
  penNumber?: string | null;
  apaarId?: string | null;
  category?: string | null;
  religion?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  previousSchoolName?: string | null;
  previousBoard?: string | null;
  branchName?: string | null;
}

export interface StudentSibling360 {
  studentId: string;
  studentName: string;
  rollNumber: string;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  profilePhoto?: string | null;
  isActive: boolean;
}

export interface StudentFeeInvoiceItem360 {
  invoiceId: string;
  invoiceNumber: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: string;
  dueDate: string;
  createdAt: string;
}

export interface StudentAdmissionFeeHead360 {
  headName: string;
  amount: number;
}

export interface StudentAdmissionInvoiceSnapshot360 {
  invoiceId: string;
  invoiceNumber: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: string;
  dueDate: string;
  createdAt: string;
  items: StudentAdmissionFeeHead360[];
}

export interface StudentFeeSummary360 {
  totalInvoiced: number;
  totalPaid: number;
  totalPending: number;
  totalInvoicesCount: number;
  unpaidInvoicesCount: number;
  recentInvoices: StudentFeeInvoiceItem360[];
  initialAdmissionInvoice?: StudentAdmissionInvoiceSnapshot360 | null;
}

export interface StudentRecentAttendanceItem360 {
  date: string;
  status: string;
  remarks?: string | null;
  captureSource?: string | null;
}

export interface StudentAttendance360 {
  totalRecordedDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  halfDays: number;
  leaveDays: number;
  attendancePercentage: number;
  recentLogs: StudentRecentAttendanceItem360[];
}

export interface StudentExamMark360 {
  testId: string;
  testName: string;
  subjectName: string;
  testDate: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  status: string;
  remarks?: string | null;
}

export interface StudentIssuedBook360 {
  circulationId: string;
  bookTitle: string;
  accessionNumber?: string | null;
  issueDate: string;
  dueDate: string;
  isOverdue: boolean;
  fineAmount: number;
  fineStatus: string;
}

export interface StudentLibrary360 {
  isMember: boolean;
  libraryCardNumber?: string | null;
  membershipPlan?: string | null;
  maxBooksAllowed: number;
  monthlyFee: number;
  currentlyIssuedCount: number;
  issuedBooks: StudentIssuedBook360[];
}

export interface StudentFacility360 {
  hasHostel: boolean;
  hostelName?: string | null;
  roomNumber?: string | null;
  bedCode?: string | null;
  monthlyBedRent?: number | null;
  hasTransport: boolean;
  routeName?: string | null;
  stopName?: string | null;
  vehicleNumber?: string | null;
  transportMonthlyFee?: number | null;
}

export interface StudentLeave360 {
  leaveId: string;
  reason: string;
  fromDate: string;
  toDate: string;
  totalDays: number;
  status: string;
  appliedAt: string;
}

export interface StudentGatePass360 {
  passId: string;
  passNumber: string;
  reason: string;
  outTime: string;
  inTime?: string | null;
  status: string;
  guardianName?: string | null;
}

export interface StudentDocumentItem {
  id: string;
  studentId: string;
  studentName: string;
  documentType: string;
  title: string;
  documentNumber?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  verificationStatus: string;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface CreateStudentDocumentPayload {
  documentType: string;
  title: string;
  documentNumber?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileBase64?: string | null;
  remarks?: string | null;
}

export interface StudentAchievementDto {
  id: string;
  studentId: string;
  title: string;
  category: string; // Academic, Sports, Cultural, Leadership, Olympiad, Other
  level?: string | null;
  awardLevel?: string | null;
  position?: string | null;
  awardedDate?: string;
  awardDate?: string;
  issuedBy?: string | null;
  awardedBy?: string | null;
  certificateNumber?: string | null;
  remarks?: string | null;
  description?: string | null;
  badgeIcon?: string | null;
  createdAt: string;
}

export interface CreateStudentAchievementDto {
  title: string;
  category: string;
  level?: string | null;
  position?: string | null;
  awardedDate: string;
  issuedBy?: string | null;
  certificateNumber?: string | null;
  remarks?: string | null;
  badgeIcon?: string | null;
}

export interface StudentDisciplinaryDto {
  id: string;
  studentId: string;
  incidentDate: string;
  incidentType: string; // PositiveCommendation, MinorInfraction, ModerateMisconduct, SevereViolation
  severity: string; // Low, Medium, High, Critical, Commendation
  title: string;
  description: string;
  actionTaken?: string | null;
  reportedByName?: string | null;
  reportedBy?: string | null;
  parentNotified: boolean;
  parentNotifiedAt?: string | null;
  status?: string;
  isResolved?: boolean;
  createdAt: string;
}

export interface CreateStudentDisciplinaryDto {
  incidentDate: string;
  incidentType: string;
  severity: string;
  title: string;
  description: string;
  actionTaken?: string | null;
  reportedByName?: string | null;
  parentNotified: boolean;
  status: string;
}

export interface StudentPtmDto {
  id: string;
  studentId: string;
  meetingDate?: string;
  ptmDate?: string;
  attendedByParentName?: string;
  parentAttended?: string;
  teacherName?: string | null;
  discussionSummary?: string | null;
  teacherRemarks?: string | null;
  parentFeedback?: string | null;
  childStrengths?: string | null;
  areasOfImprovement?: string | null;
  actionPoints?: string | null;
  satisfactionRating?: string;
  followUpRequired?: boolean;
  createdAt: string;
}

export interface CreateStudentPtmDto {
  meetingDate: string;
  attendedByParentName: string;
  teacherName?: string | null;
  discussionSummary?: string | null;
  teacherRemarks?: string | null;
  parentFeedback?: string | null;
  actionPoints?: string | null;
  satisfactionRating: string;
}

export interface StudentHealthDto {
  id: string;
  studentId: string;
  heightCm?: number | null;
  weightKg?: number | null;
  bmi?: number | null;
  bmiCategory?: string | null;
  bloodGroup?: string | null;
  visionLeft?: string | null;
  visionRight?: string | null;
  knownAllergies?: string | null;
  chronicConditions?: string | null;
  regularMedications?: string | null;
  emergencyDoctorName?: string | null;
  emergencyDoctorPhone?: string | null;
  lastCheckupDate?: string | null;
  doctorNotes?: string | null;
  doctorRemarks?: string | null;
  updatedAt?: string;
}

export interface SaveStudentHealthDto {
  heightCm?: number | null;
  weightKg?: number | null;
  bloodGroup?: string | null;
  visionLeft?: string | null;
  visionRight?: string | null;
  knownAllergies?: string | null;
  chronicConditions?: string | null;
  regularMedications?: string | null;
  emergencyDoctorName?: string | null;
  emergencyDoctorPhone?: string | null;
  lastCheckupDate?: string | null;
  doctorNotes?: string | null;
}

export interface StudentAcademicAlert360Dto {
  hasAttendanceWarning?: boolean;
  attendanceAlertMessage?: string | null;
  hasExamWarning?: boolean;
  examAlertMessage?: string | null;
  isStarPerformer: boolean;
  performanceBadgeText?: string;
  strongSubjects: string[];
  weakSubjects: string[];
  hasAttendanceRisk?: boolean;
  hasAcademicRisk?: boolean;
  alertMessage?: string;
}

export interface Student360Data {
  student: StudentDetail360;
  siblings: StudentSibling360[];
  feeSummary: StudentFeeSummary360;
  attendanceSummary: StudentAttendance360;
  examMarks: StudentExamMark360[];
  library: StudentLibrary360;
  facilities: StudentFacility360;
  leaves: StudentLeave360[];
  gatePasses: StudentGatePass360[];
  documents: StudentDocumentItem[];
  achievements?: StudentAchievementDto[];
  disciplinaryRecords?: StudentDisciplinaryDto[];
  ptmRecords?: StudentPtmDto[];
  healthRecord?: StudentHealthDto | null;
  healthProfile?: StudentHealthDto | null;
  performanceAlert?: StudentAcademicAlert360Dto | null;
  inventoryKits?: StudentInventoryKit360[];
}

export interface StudentInventoryKit360 {
  outwardId: string;
  issueNumber: string;
  issueDate: string;
  itemsSummary: string;
  totalQuantity: number;
  totalAmount: number;
  paymentStatus: string;
  remarks?: string;
}

export interface StudentUpcomingTest {
  id: string;
  title: string;
  subject: string;
  testDate: string;
  maxMarks: number;
  batchOrClass: string;
}

export interface StudentHomeworkItem {
  id: string;
  subject: string;
  title: string;
  description: string;
  assignedDate: string;
  dueDate: string;
  teacherName: string;
}

export interface StudentIssuedBook {
  id: string;
  bookTitle: string;
  accessionNumber: string;
  issueDate: string;
  dueDate: string;
  isOverdue: boolean;
}

export interface StudentTodayRoutine {
  periodName: string;
  subject: string;
  teacherName: string;
  timeSlot: string;
  roomNumber?: string;
}

export interface DashboardNoticeItem {
  id: string;
  title: string;
  content: string;
  category: string;
  publishedDate: string;
  priority: string;
}

export interface StudentDashboardSummary {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string;
  className?: string;
  sectionName?: string;
  batchName?: string;
  branchName?: string;
  profilePhoto?: string;
  isStarPerformer: boolean;
  performanceBadge: string;
  totalAttendanceDays: number;
  presentDays: number;
  absentDays: number;
  attendancePercentage: number;
  attendanceStatusTag: string;
  totalFeeBilled: number;
  totalFeePaid: number;
  totalFeeDue: number;
  nextDueDate?: string;
  lastReceiptNumber?: string;
  lastPaymentAmount?: number;
  lastPaymentDate?: string;
  upcomingTestsCount: number;
  upcomingTests: StudentUpcomingTest[];
  latestTestPercentage?: number;
  latestTestSubject?: string;
  pendingHomeworkCount: number;
  recentHomework: StudentHomeworkItem[];
  issuedBooksCount: number;
  overdueBooksCount: number;
  issuedBooks: StudentIssuedBook[];
  totalAccoladesCount: number;
  recentAccolades: string[];
  todayRoutine: StudentTodayRoutine[];
  recentNotices: DashboardNoticeItem[];
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedFromDate?: string | null;
  suspendedUntilDate?: string | null;
  suspensionRemarks?: string | null;
}

export interface TeacherTodayLecture {
  periodName: string;
  classOrBatch: string;
  subject: string;
  roomNumber?: string;
  timeSlot: string;
}

export interface TeacherPendingTest {
  testId: string;
  title: string;
  subject: string;
  batchOrClass: string;
  testDate: string;
}

export interface TeacherDashboardSummary {
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  designation: string;
  department?: string;
  branchName?: string;
  profilePhoto?: string;
  todayLecturesCount: number;
  todaySchedule: TeacherTodayLecture[];
  assignedBatchesCount: number;
  assignedBatchNames: string[];
  hasPunchedInToday: boolean;
  todayPunchTime?: string;
  pendingAttendanceCount: number;
  pendingMarksEntryTestsCount: number;
  pendingTests: TeacherPendingTest[];
  homeworkGivenThisWeekCount: number;
  casualLeaveBalance: number;
  medicalLeaveBalance: number;
  recentNotices: DashboardNoticeItem[];
}

// ── Student Live Timetable & Routine DTOs ─────────────────────────────────────
export interface StudentTimetableSlotDto {
  assignmentId: string;
  periodNumber: number;
  subject: string;
  timeSlot: string;
  startTime?: string;
  endTime?: string;
  teacherId?: string;
  teacherName: string;
  teacherPhone?: string;
  teacherPhoto?: string;
  isClassTeacher: boolean;
  roomNumber: string;
  daysOfWeek: string;
  stream: string;
  isLiveNow: boolean;
  isUpcoming: boolean;
  isCompleted: boolean;
  isSubstituted: boolean;
  substituteTeacherName?: string;
  substituteReason?: string;
  substituteTopic?: string;
}

export interface StudentFacultyContactDto {
  teacherId: string;
  teacherName: string;
  subject: string;
  phone?: string;
  email?: string;
  photoUrl?: string;
  isClassTeacher: boolean;
  roomNumber?: string;
}

export interface StudentWeeklyTimetableDto {
  studentId: string;
  studentName: string;
  rollNumber: string;
  className?: string;
  sectionName?: string;
  batchName?: string;
  branchName?: string;
  classTeacherName?: string;
  classTeacherPhone?: string;
  todayDayOfWeek: string;
  currentLiveTimeIst: string;
  todayPeriods: StudentTimetableSlotDto[];
  weeklySchedule: { [dayOfWeek: string]: StudentTimetableSlotDto[] };
  facultyContacts: StudentFacultyContactDto[];
}

