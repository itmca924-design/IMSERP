import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

export interface OnlineClassSessionDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  title: string;
  subjectName: string;
  topic?: string | null;
  academicScope: string;
  classId?: string | null;
  className?: string | null;
  sectionId?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  teacherId?: string | null;
  teacherName: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  roomCode: string;
  providerType: string;
  meetingUrl?: string | null;
  recordingUrl?: string | null;
  status: string;
  allowStudentMic: boolean;
  allowStudentCamera: boolean;
  allowStudentChat: boolean;
  autoMarkAttendance: boolean;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
  joinedCount: number;
  currentUserJoined: boolean;
  attachmentCount?: number;
}

export interface CreateOnlineClassSessionDto {
  title: string;
  subjectName: string;
  topic?: string | null;
  academicScope: string;
  classId?: string | null;
  sectionId?: string | null;
  batchId?: string | null;
  teacherId?: string | null;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  providerType: 'BuiltInVideoRoom' | 'ExternalLink';
  meetingUrl?: string | null;
  allowStudentMic: boolean;
  allowStudentCamera: boolean;
  allowStudentChat: boolean;
  autoMarkAttendance: boolean;
  startImmediately: boolean;
}

export interface OnlineClassTimetableSlotDto {
  assignmentId: string;
  subjectName: string;
  academicScope: string;
  classId?: string | null;
  className?: string | null;
  sectionId?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  teacherId: string;
  teacherName: string;
  timeSlot: string;
  startTime: string;
  endTime: string;
  existingSessionId?: string | null;
  existingSessionStatus?: string | null;
}

export interface OnlineClassAttendanceDto {
  id: string;
  sessionId: string;
  studentId?: string | null;
  studentCode?: string | null;
  userId: string;
  participantName: string;
  participantRole: string;
  joinedAt: string;
  leftAt?: string | null;
  durationMinutes: number;
  joinCount: number;
  isAutoMarkedPresent: boolean;
}

export interface OnlineClassAttendanceReportDto {
  sessionId: string;
  title: string;
  subjectName: string;
  totalEligibleStudents: number;
  joinedStudentsCount: number;
  participants: OnlineClassAttendanceDto[];
  absentStudents: {
    studentId: string;
    studentName: string;
    rollNumber?: string | null;
    admissionNumber?: string | null;
  }[];
}

export interface OnlineRoomParticipant {
  connectionId: string;
  sessionId: string;
  userId: string;
  fullName: string;
  userRole: string;
  isHost: boolean;
  handRaised: boolean;
  canSpeak: boolean;
  isMicOn: boolean;
  isCamOn: boolean;
  isScreenSharing: boolean;
  joinedAtUtc: string;
}

export interface OnlineRoomChatMsg {
  id: string;
  sessionId: string;
  senderConnectionId: string;
  senderName: string;
  senderRole: string;
  isHost: boolean;
  message: string;
  attachmentUrl?: string | null;
  attachmentFileName?: string | null;
  fileSizeBytes?: number | null;
  messageType?: string | null;
  sentAtUtc: string;
}

export interface OnlineClassAttachmentItemDto {
  id: string;
  sessionId: string;
  sessionTitle: string;
  subjectName: string;
  academicScope: string;
  audienceLabel: string;
  scheduledDate: string;
  senderName: string;
  senderRole: string;
  attachmentUrl: string;
  attachmentFileName: string;
  fileSizeBytes: number;
  messageType: string;
  message: string;
  sentAtUtc: string;
}

export interface OnlineClassAttachmentsPagedResultDto {
  items: OnlineClassAttachmentItemDto[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalBytes: number;
}

@Injectable({
  providedIn: 'root'
})
export class OnlineClassesService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/online-classes`;
  private hubConnection: HubConnection | null = null;

  getSessions(filters?: {
    date?: string | null;
    academicScope?: string | null;
    classId?: string | null;
    sectionId?: string | null;
    batchId?: string | null;
    status?: string | null;
    branchId?: string | null;
    mineOnly?: boolean;
  }): Observable<OnlineClassSessionDto[]> {
    let params = new HttpParams();
    if (filters?.date) params = params.set('date', filters.date);
    if (filters?.academicScope && filters.academicScope !== 'All') params = params.set('academicScope', filters.academicScope);
    if (filters?.classId) params = params.set('classId', filters.classId);
    if (filters?.sectionId) params = params.set('sectionId', filters.sectionId);
    if (filters?.batchId) params = params.set('batchId', filters.batchId);
    if (filters?.status && filters.status !== 'All') params = params.set('status', filters.status);
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    if (filters?.mineOnly) params = params.set('mineOnly', 'true');
    return this.http.get<OnlineClassSessionDto[]>(this.apiUrl, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  getTimetableSlots(date?: string | null): Observable<OnlineClassTimetableSlotDto[]> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    return this.http.get<OnlineClassTimetableSlotDto[]>(`${this.apiUrl}/timetable-slots`, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  createSession(dto: CreateOnlineClassSessionDto): Observable<OnlineClassSessionDto> {
    return this.http.post<OnlineClassSessionDto>(this.apiUrl, dto);
  }

  goLiveFromSlot(dto: {
    assignmentId: string;
    scheduledDate?: string | null;
    topic?: string | null;
    providerType?: 'BuiltInVideoRoom' | 'ExternalLink';
    meetingUrl?: string | null;
    allowStudentMic?: boolean;
    allowStudentChat?: boolean;
    autoMarkAttendance?: boolean;
  }): Observable<OnlineClassSessionDto> {
    return this.http.post<OnlineClassSessionDto>(`${this.apiUrl}/go-live-from-slot`, dto);
  }

  startSession(id: string): Observable<OnlineClassSessionDto> {
    return this.http.post<OnlineClassSessionDto>(`${this.apiUrl}/${id}/start`, {});
  }

  endSession(id: string, recordingUrl?: string | null): Observable<OnlineClassSessionDto> {
    return this.http.post<OnlineClassSessionDto>(`${this.apiUrl}/${id}/end`, { recordingUrl: recordingUrl || null });
  }

  joinSession(id: string): Observable<OnlineClassAttendanceDto> {
    return this.http.post<OnlineClassAttendanceDto>(`${this.apiUrl}/${id}/join`, {}, {
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  leaveSession(id: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/${id}/leave`, {}, {
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  getAttendanceReport(id: string): Observable<OnlineClassAttendanceReportDto> {
    return this.http.get<OnlineClassAttendanceReportDto>(`${this.apiUrl}/${id}/attendance`);
  }

  deleteSession(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  uploadChatAttachment(file: File): Observable<{
    url: string;
    fileName: string;
    fileSizeBytes: number;
    messageType: string;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{
      url: string;
      fileName: string;
      fileSizeBytes: number;
      messageType: string;
    }>(`${this.apiUrl}/upload-attachment`, formData, {
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  getSessionMessages(sessionId: string): Observable<OnlineRoomChatMsg[]> {
    return this.http.get<OnlineRoomChatMsg[]>(`${this.apiUrl}/${sessionId}/messages`);
  }

  getAttachments(filters?: {
    academicScope?: string | null;
    messageType?: string | null;
    date?: string | null;
    branchId?: string | null;
    search?: string | null;
    fileFilter?: string | null;
    classFilter?: string | null;
    senderFilter?: string | null;
    sortBy?: string | null;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
  }): Observable<OnlineClassAttachmentsPagedResultDto> {
    let params = new HttpParams();
    if (filters?.academicScope && filters.academicScope !== 'All') params = params.set('academicScope', filters.academicScope);
    if (filters?.messageType && filters.messageType !== 'All') params = params.set('messageType', filters.messageType);
    if (filters?.date) params = params.set('date', filters.date);
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    if (filters?.search) params = params.set('search', filters.search);
    if (filters?.fileFilter) params = params.set('fileFilter', filters.fileFilter);
    if (filters?.classFilter) params = params.set('classFilter', filters.classFilter);
    if (filters?.senderFilter) params = params.set('senderFilter', filters.senderFilter);
    if (filters?.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters?.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    if (filters?.pageNumber) params = params.set('pageNumber', String(filters.pageNumber));
    if (filters?.pageSize) params = params.set('pageSize', String(filters.pageSize));
    return this.http.get<OnlineClassAttachmentsPagedResultDto>(`${this.apiUrl}/attachments`, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  deleteAttachment(messageId: string): Observable<{ deletedCount: number; freedBytes: number; message: string }> {
    return this.http.delete<{ deletedCount: number; freedBytes: number; message: string }>(`${this.apiUrl}/attachments/${messageId}`);
  }

  bulkDeleteAttachments(ids: string[]): Observable<{ deletedCount: number; freedBytes: number; message: string }> {
    return this.http.post<{ deletedCount: number; freedBytes: number; message: string }>(`${this.apiUrl}/attachments/bulk-delete`, { ids });
  }

  async ensureHubConnected(): Promise<HubConnection> {
    if (this.hubConnection && this.hubConnection.state === 'Connected') {
      return this.hubConnection;
    }
    if (this.hubConnection) {
      try { await this.hubConnection.stop(); } catch {}
      this.hubConnection = null;
    }
    const token = this.authService.getToken() || '';
    const hubUrl = `${environment.apiBaseUrl}/hubs/online-class`;
    this.hubConnection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => this.authService.getToken() || token
      })
      .withAutomaticReconnect([0, 1500, 3000, 5000, 10000, 20000])
      .configureLogging(LogLevel.None)
      .build();

    await this.hubConnection.start();
    return this.hubConnection;
  }

  getHub(): HubConnection | null {
    return this.hubConnection;
  }

  async disconnectHub(): Promise<void> {
    if (this.hubConnection) {
      try { await this.hubConnection.stop(); } catch {}
      this.hubConnection = null;
    }
  }
}
