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
  sentAtUtc: string;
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
    return this.http.get<OnlineClassSessionDto[]>(this.apiUrl, { params });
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
