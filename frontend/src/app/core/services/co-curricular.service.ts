import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CoCurricularSummaryDto {
  totalHouses: number;
  activeActivities: number;
  totalEnrollments: number;
  linkedEventsCount: number;
  overallAttendancePct: number;
  coScholasticAssessmentsCount: number;
}

export interface SchoolHouseDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  name: string;
  colorHex: string;
  motto?: string | null;
  coordinatorTeacherId?: string | null;
  coordinatorName?: string | null;
  bonusPoints: number;
  earnedActivityPoints: number;
  totalPoints: number;
  memberCount: number;
  isActive: boolean;
  createdAt: string;
  divisionScope?: string;
}

export interface SaveSchoolHouseDto {
  name: string;
  colorHex: string;
  motto?: string | null;
  coordinatorTeacherId?: string | null;
  coordinatorName?: string | null;
  bonusPoints: number;
  branchId?: string | null;
  isActive: boolean;
  divisionScope?: string;
}

export interface HouseStudentRowDto {
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  isSchoolStudent: boolean;
  isCoachingStudent: boolean;
  houseId?: string | null;
  houseName?: string | null;
  houseColorHex?: string | null;
  profilePhoto?: string | null;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
}

export interface CoCurricularActivityDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  title: string;
  category: string;
  activityType: string;
  schoolEventId?: string | null;
  schoolEventTitle?: string | null;
  coachTeacherId?: string | null;
  coachName?: string | null;
  scheduleText?: string | null;
  venue?: string | null;
  maxCapacity?: number | null;
  academicSession?: string | null;
  description?: string | null;
  participantCount: number;
  sessionDatesCount: number;
  isActive: boolean;
  createdAt: string;
  divisionScope?: string;
}

export interface SaveCoCurricularActivityDto {
  title: string;
  category: string;
  activityType: string;
  schoolEventId?: string | null;
  coachTeacherId?: string | null;
  coachName?: string | null;
  scheduleText?: string | null;
  venue?: string | null;
  maxCapacity?: number | null;
  academicSession?: string | null;
  description?: string | null;
  branchId?: string | null;
  isActive: boolean;
  divisionScope?: string;
}

export interface ActivityParticipantDto {
  enrollmentId: string;
  activityId: string;
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  houseName?: string | null;
  houseColorHex?: string | null;
  roleTitle: string;
  status: string;
  performanceGrade?: string | null;
  housePointsEarned: number;
  remarks?: string | null;
  enrolledAt: string;
  presentSessions: number;
  totalSessions: number;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
}

export interface ActivityAttendanceRowDto {
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  houseName?: string | null;
  houseColorHex?: string | null;
  roleTitle: string;
  status: 'Present' | 'Late' | 'HalfDay' | 'Absent' | 'Leave' | 'Excused';
  remarks?: string | null;
  presentSessions: number;
  totalSessions: number;
  attendanceSource?: string | null;
  checkInTime?: string | null;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
}

export interface CoScholasticGradeCellDto {
  areaName: string;
  grade: string;
  remarks?: string | null;
}

export interface StudentCoScholasticRowDto {
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  houseName?: string | null;
  houseColorHex?: string | null;
  grades: CoScholasticGradeCellDto[];
}

export interface CoScholasticMatrixDto {
  classId: string;
  className: string;
  academicYear: string;
  examType: string;
  areas: string[];
  students: StudentCoScholasticRowDto[];
}

export interface CoScholasticExamOptionDto {
  examType: string;
  applicableMonth?: number | null;
  monthLabel?: string | null;
  source?: string | null;
}

export interface PagedCoCurricularResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
}

@Injectable({
  providedIn: 'root'
})
export class CoCurricularService {
  private readonly baseUrl = `${environment.apiUrl}/co-curricular`;

  constructor(private http: HttpClient) {}

  getSummary(branchId?: string | null, divisionScope = 'School'): Observable<CoCurricularSummaryDto> {
    let params = new HttpParams().set('divisionScope', divisionScope);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<CoCurricularSummaryDto>(`${this.baseUrl}/summary`, { params });
  }

  getEventOptions(branchId?: string | null, divisionScope = 'School'): Observable<Array<{ id: string; title: string; category: string; startDate: string; venue?: string }>> {
    let params = new HttpParams().set('divisionScope', divisionScope);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<any[]>(`${this.baseUrl}/event-options`, { params });
  }

  getHouses(branchId?: string | null, divisionScope = 'School'): Observable<SchoolHouseDto[]> {
    let params = new HttpParams().set('divisionScope', divisionScope);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<SchoolHouseDto[]>(`${this.baseUrl}/houses`, { params });
  }

  createHouse(dto: SaveSchoolHouseDto): Observable<SchoolHouseDto> {
    return this.http.post<SchoolHouseDto>(`${this.baseUrl}/houses`, dto);
  }

  updateHouse(id: string, dto: SaveSchoolHouseDto): Observable<any> {
    return this.http.put(`${this.baseUrl}/houses/${id}`, dto);
  }

  deleteHouse(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/houses/${id}`);
  }

  getHouseStudents(filters: {
    branchId?: string | null;
    divisionScope?: string;
    classId?: string | null;
    sectionId?: string | null;
    batchId?: string | null;
    houseId?: string | null;
    houseStatus?: string;
    searchTerm?: string | null;
    sortBy?: string;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
  }): Observable<PagedCoCurricularResult<HouseStudentRowDto>> {
    let params = new HttpParams();
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.divisionScope) params = params.set('divisionScope', filters.divisionScope);
    if (filters.classId) params = params.set('classId', filters.classId);
    if (filters.sectionId) params = params.set('sectionId', filters.sectionId);
    if (filters.batchId) params = params.set('batchId', filters.batchId);
    if (filters.houseId) params = params.set('houseId', filters.houseId);
    if (filters.houseStatus) params = params.set('houseStatus', filters.houseStatus);
    if (filters.searchTerm) params = params.set('searchTerm', filters.searchTerm);
    if (filters.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    if (filters.pageNumber) params = params.set('pageNumber', String(filters.pageNumber));
    if (filters.pageSize) params = params.set('pageSize', String(filters.pageSize));
    return this.http.get<PagedCoCurricularResult<HouseStudentRowDto>>(`${this.baseUrl}/house-students`, { params });
  }

  assignStudentsToHouse(studentIds: string[], houseId: string | null, divisionScope = 'School'): Observable<any> {
    const params = new HttpParams().set('divisionScope', divisionScope);
    return this.http.post(`${this.baseUrl}/house-students/assign`, { studentIds, houseId }, { params });
  }

  getActivities(filters: {
    branchId?: string | null;
    divisionScope?: string;
    category?: string | null;
    searchTerm?: string | null;
  }): Observable<CoCurricularActivityDto[]> {
    let params = new HttpParams();
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.divisionScope) params = params.set('divisionScope', filters.divisionScope);
    if (filters.category && filters.category !== 'All') params = params.set('category', filters.category);
    if (filters.searchTerm) params = params.set('searchTerm', filters.searchTerm);
    return this.http.get<CoCurricularActivityDto[]>(`${this.baseUrl}/activities`, { params });
  }

  createActivity(dto: SaveCoCurricularActivityDto): Observable<CoCurricularActivityDto> {
    return this.http.post<CoCurricularActivityDto>(`${this.baseUrl}/activities`, dto);
  }

  updateActivity(id: string, dto: SaveCoCurricularActivityDto): Observable<any> {
    return this.http.put(`${this.baseUrl}/activities/${id}`, dto);
  }

  deleteActivity(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/activities/${id}`);
  }

  getParticipants(activityId: string, filters?: {
    searchTerm?: string | null;
    roleFilter?: string | null;
    statusFilter?: string | null;
    sortBy?: string;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
  }): Observable<PagedCoCurricularResult<ActivityParticipantDto>> {
    let params = new HttpParams();
    if (filters?.searchTerm) params = params.set('searchTerm', filters.searchTerm);
    if (filters?.roleFilter) params = params.set('roleFilter', filters.roleFilter);
    if (filters?.statusFilter) params = params.set('statusFilter', filters.statusFilter);
    if (filters?.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters?.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    if (filters?.pageNumber) params = params.set('pageNumber', String(filters.pageNumber));
    if (filters?.pageSize) params = params.set('pageSize', String(filters.pageSize));
    return this.http.get<PagedCoCurricularResult<ActivityParticipantDto>>(`${this.baseUrl}/activities/${activityId}/participants`, { params });
  }

  getEligibleStudents(activityId: string, filters: {
    divisionScope?: string;
    classId?: string | null;
    sectionId?: string | null;
    batchId?: string | null;
    searchTerm?: string | null;
    sortBy?: string;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
  }): Observable<PagedCoCurricularResult<HouseStudentRowDto>> {
    let params = new HttpParams();
    if (filters.divisionScope) params = params.set('divisionScope', filters.divisionScope);
    if (filters.classId) params = params.set('classId', filters.classId);
    if (filters.sectionId) params = params.set('sectionId', filters.sectionId);
    if (filters.batchId) params = params.set('batchId', filters.batchId);
    if (filters.searchTerm) params = params.set('searchTerm', filters.searchTerm);
    if (filters.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    if (filters.pageNumber) params = params.set('pageNumber', String(filters.pageNumber));
    if (filters.pageSize) params = params.set('pageSize', String(filters.pageSize));
    return this.http.get<PagedCoCurricularResult<HouseStudentRowDto>>(`${this.baseUrl}/activities/${activityId}/eligible-students`, { params });
  }

  enrollStudents(activityId: string, studentIds: string[], roleTitle: string = 'Participant'): Observable<any> {
    return this.http.post(`${this.baseUrl}/activities/${activityId}/participants`, { studentIds, roleTitle });
  }

  updateParticipant(activityId: string, enrollmentId: string, dto: {
    roleTitle: string;
    status: string;
    performanceGrade?: string | null;
    housePointsEarned: number;
    remarks?: string | null;
  }): Observable<any> {
    return this.http.put(`${this.baseUrl}/activities/${activityId}/participants/${enrollmentId}`, dto);
  }

  removeParticipant(activityId: string, enrollmentId: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/activities/${activityId}/participants/${enrollmentId}`);
  }

  getActivityAttendance(activityId: string, dateStr: string, filters?: {
    searchTerm?: string | null;
    sortBy?: string;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
  }): Observable<PagedCoCurricularResult<ActivityAttendanceRowDto>> {
    let params = new HttpParams().set('date', dateStr);
    if (filters?.searchTerm) params = params.set('searchTerm', filters.searchTerm);
    if (filters?.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters?.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    if (filters?.pageNumber) params = params.set('pageNumber', String(filters.pageNumber));
    if (filters?.pageSize) params = params.set('pageSize', String(filters.pageSize));
    return this.http.get<PagedCoCurricularResult<ActivityAttendanceRowDto>>(`${this.baseUrl}/activities/${activityId}/attendance`, { params });
  }

  saveActivityAttendance(activityId: string, sessionDate: string, items: Array<{ studentId: string; status: string; remarks?: string | null }>): Observable<any> {
    return this.http.post(`${this.baseUrl}/activities/${activityId}/attendance`, { sessionDate, items });
  }

  getActivityCategories(branchId?: string | null, divisionScope = 'School'): Observable<string[]> {
    let params = new HttpParams().set('divisionScope', divisionScope);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<string[]>(`${this.baseUrl}/activity-categories`, { params });
  }

  createActivityCategory(name: string, branchId?: string | null, divisionScope = 'School'): Observable<{ name: string }> {
    const params = new HttpParams().set('divisionScope', divisionScope);
    return this.http.post<{ name: string }>(`${this.baseUrl}/activity-categories`, {
      name,
      branchId: branchId || null,
      isActive: true
    }, { params });
  }

  getCoScholasticExamOptions(classId?: string | null, academicYear?: string | null, branchId?: string | null): Observable<CoScholasticExamOptionDto[]> {
    let params = new HttpParams();
    if (classId) params = params.set('classId', classId);
    if (academicYear) params = params.set('academicYear', academicYear);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<CoScholasticExamOptionDto[]>(`${this.baseUrl}/co-scholastic/exam-options`, { params });
  }

  getCoScholasticMatrix(classId: string, academicYear: string, examType: string, sectionId?: string | null, branchId?: string | null): Observable<CoScholasticMatrixDto> {
    let params = new HttpParams()
      .set('classId', classId)
      .set('academicYear', academicYear)
      .set('examType', examType);
    if (sectionId) params = params.set('sectionId', sectionId);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<CoScholasticMatrixDto>(`${this.baseUrl}/co-scholastic/matrix`, { params });
  }

  saveCoScholasticMatrix(payload: {
    classId: string;
    sectionId?: string | null;
    academicYear: string;
    examType: string;
    items: Array<{ studentId: string; areaName: string; grade: string; remarks?: string | null }>;
  }): Observable<any> {
    return this.http.post(`${this.baseUrl}/co-scholastic/matrix`, payload);
  }

  getStudentOverview(studentId: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/student/${studentId}/overview`);
  }
}
