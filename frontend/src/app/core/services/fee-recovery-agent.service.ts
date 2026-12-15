import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface FeeRecoveryPlanItemDto {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber?: string;
  rollNumber?: string;
  className?: string;
  sectionName?: string;
  batchName?: string;
  parentName?: string;
  parentPhone?: string;
  profilePhoto?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  dueDate?: string | Date;
  totalOverdueAmount: number;
  daysOverdue: number;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Critical';
  status: 'Proposed' | 'Dispatched' | 'PromiseMade' | 'PromiseKept' | 'PromiseBroken' | 'Resolved';
  recommendedChannel: string;
  recommendedTone: string;
  generatedMessage: string;
  aiRationale?: string;
  followUpCount: number;
  lastFollowUpAt?: string;
  nextFollowUpScheduledAt?: string;
  activePromiseDate?: string;
  activePromiseAmount?: number;
  activePromiseContact?: string;
  createdAt: string;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  divisionTag?: string;
}

export interface FeeRecoverySummaryKpiDto {
  totalOverdueAmount: number;
  totalDefaultersCount: number;
  criticalCount: number;
  highRiskCount: number;
  moderateCount: number;
  lowRiskCount: number;
  activePromisesCount: number;
  activePromisesAmount: number;
  recoveredCount: number;
  totalRecoveredAmount: number;
  lastAnalysisRunAt?: string;
}

export interface FeePromiseItemDto {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber?: string;
  className?: string;
  batchName?: string;
  promisedAmount: number;
  promisedDate: string;
  contactPerson: string;
  contactPhone: string;
  notes?: string;
  isKept: boolean;
  isBroken: boolean;
  settledAt?: string;
  settledAmount?: number;
  recordedByName: string;
  createdAt: string;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  divisionTag?: string;
}

export interface PreviewVoiceRequest {
  parentName?: string;
  studentName?: string;
  className?: string;
  dueAmount: number;
  monthName?: string;
  dueDay?: number;
  instituteName?: string;
  voiceGender?: string;
}

export interface PreviewVoiceResult {
  hindiScript: string;
  audioBase64: string;
  contentType: string;
  byteLength: number;
}

export interface FeeDueAutomationStatus {
  feeDueRemindersEnabled: boolean;
  feeDueVoiceNoteEnabled: boolean;
  feeDueVoiceGender: string;
  feeDueReminderDayOfMonth: number;
  feeDueDaysPrior: number;
  hasMetaCloudApiConfigured: boolean;
  whatsAppPhoneNumberId?: string;
  lastFeeReminderDate?: string;
}

export interface UpdateFeeDueAutomationSettings {
  feeDueRemindersEnabled: boolean;
  feeDueVoiceNoteEnabled: boolean;
  feeDueVoiceGender: string;
  feeDueReminderDayOfMonth: number;
  feeDueDaysPrior?: number;
  whatsAppCloudApiToken?: string;
  whatsAppPhoneNumberId?: string;
  whatsAppBusinessAccountId?: string;
}

export interface SendDuesTestWhatsAppRequest {
  recipientPhone: string;
  studentName?: string;
  parentName?: string;
  className?: string;
  dueAmount: number;
  voiceGender?: string;
}

export interface RunAnalysisRequest {
  branchId?: string | null;
  classId?: string | null;
  batchId?: string | null;
  minDaysOverdue?: number;
  academicScope?: string;
}

export interface RecordPromiseRequest {
  studentId: string;
  recoveryPlanId?: string | null;
  invoiceId?: string | null;
  promisedAmount: number;
  promisedDate: string;
  contactPerson: string;
  contactPhone: string;
  notes?: string;
}

@Injectable({
  providedIn: 'root'
})
export class FeeRecoveryAgentService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/finance/fee-recovery-agent`;

  getSummary(branchId?: string | null, academicScope: string = 'All'): Observable<FeeRecoverySummaryKpiDto> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    if (academicScope) params = params.set('academicScope', academicScope);
    return this.http.get<FeeRecoverySummaryKpiDto>(`${this.baseUrl}/summary`, { params });
  }

  getPlans(
    branchId?: string | null,
    classId?: string | null,
    batchId?: string | null,
    riskLevel?: string | null,
    status?: string | null,
    academicScope: string = 'All',
    search?: string | null,
    sortBy: string = 'overdue',
    sortDirection: string = 'desc',
    pageNumber: number = 1,
    pageSize: number = 10
  ): Observable<PagedResult<FeeRecoveryPlanItemDto>> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    if (classId) params = params.set('classId', classId);
    if (batchId) params = params.set('batchId', batchId);
    if (riskLevel) params = params.set('riskLevel', riskLevel);
    if (status) params = params.set('status', status);
    if (academicScope) params = params.set('academicScope', academicScope);
    if (search) params = params.set('search', search);
    if (sortBy) params = params.set('sortBy', sortBy);
    if (sortDirection) params = params.set('sortDirection', sortDirection);
    params = params.set('pageNumber', pageNumber.toString());
    params = params.set('pageSize', pageSize.toString());

    return this.http.get<PagedResult<FeeRecoveryPlanItemDto>>(`${this.baseUrl}/plans`, { params });
  }

  runAnalysis(req: RunAnalysisRequest): Observable<PagedResult<FeeRecoveryPlanItemDto>> {
    return this.http.post<PagedResult<FeeRecoveryPlanItemDto>>(`${this.baseUrl}/run-analysis`, req);
  }

  dispatchNudge(planId: string, customMessage?: string, overrideChannel?: string): Observable<boolean> {
    return this.http.post<boolean>(`${this.baseUrl}/dispatch-nudge`, {
      planId,
      customMessage,
      overrideChannel
    });
  }

  batchDispatchNudges(planIds: string[]): Observable<number> {
    return this.http.post<number>(`${this.baseUrl}/batch-dispatch-nudges`, { planIds });
  }

  recordPromise(req: RecordPromiseRequest): Observable<FeePromiseItemDto> {
    return this.http.post<FeePromiseItemDto>(`${this.baseUrl}/record-promise`, req);
  }

  getPromises(branchId?: string | null, pendingOnly: boolean = false, academicScope: string = 'All'): Observable<FeePromiseItemDto[]> {
    let params = new HttpParams().set('pendingOnly', pendingOnly.toString());
    if (branchId) params = params.set('branchId', branchId);
    if (academicScope) params = params.set('academicScope', academicScope);
    return this.http.get<FeePromiseItemDto[]>(`${this.baseUrl}/promises`, { params });
  }

  updatePromiseStatus(promiseId: string, isKept: boolean, isBroken: boolean, settledAmount?: number, notes?: string): Observable<boolean> {
    return this.http.put<boolean>(`${this.baseUrl}/promises/${promiseId}`, {
      isKept,
      isBroken,
      settledAmount,
      notes
    });
  }

  getAutomationStatus(): Observable<FeeDueAutomationStatus> {
    return this.http.get<FeeDueAutomationStatus>(`${this.baseUrl}/automation-status`);
  }

  updateAutomationSettings(dto: UpdateFeeDueAutomationSettings): Observable<FeeDueAutomationStatus> {
    return this.http.put<FeeDueAutomationStatus>(`${this.baseUrl}/automation-settings`, dto);
  }

  previewVoice(req: PreviewVoiceRequest): Observable<PreviewVoiceResult> {
    return this.http.post<PreviewVoiceResult>(`${this.baseUrl}/preview-voice`, req);
  }

  sendTestWhatsApp(req: SendDuesTestWhatsAppRequest): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.baseUrl}/send-test-whatsapp`, req);
  }

  triggerAutomatedReminders(daysPrior?: number): Observable<any> {
    let params: HttpParams | undefined;
    if (daysPrior) {
      params = new HttpParams().set('daysPrior', daysPrior.toString());
    }
    return this.http.post<any>(`${this.baseUrl}/trigger-automated-reminders`, {}, { params });
  }

  getStudentVoiceScript(planId: string, family: boolean = false): Observable<{
    script: string;
    parentName: string;
    studentName: string;
    className: string;
    dueAmount: number;
    previousDue: number;
    currentMonthDue: number;
    dueDate: string;
  }> {
    return this.http.get<{
      script: string;
      parentName: string;
      studentName: string;
      className: string;
      dueAmount: number;
      previousDue: number;
      currentMonthDue: number;
      dueDate: string;
    }>(`${this.baseUrl}/voice-script/${planId}${family ? '?family=true' : ''}`);
  }

  getStudentVoiceUrl(planId: string, gender: string = 'Female'): string {
    return `${this.baseUrl}/student-voice/${planId}?gender=${encodeURIComponent(gender)}`;
  }

  getStudentVoiceListenUrl(planId: string, gender: string = 'Female'): string {
    const base = environment.apiUrl.startsWith('http')
      ? environment.apiUrl
      : `${window.location.origin}${environment.apiUrl.startsWith('/') ? '' : '/'}${environment.apiUrl}`;
    return `${base}/finance/fee-recovery-agent/listen/${planId}?gender=${encodeURIComponent(gender)}`;
  }
}

