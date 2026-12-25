import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { API_BASE, AttendanceSettingsDto } from '../teachers/teacher.models';
import { AuthService } from '../../core/services/auth.service';
import { MenuService, MenuItem } from '../../core/services/menu.service';
import { SchoolService, SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { BatchDto } from '../../core/services/batches.service';
import { AttendanceReportPrintDialogComponent, ReportPrintRow } from './attendance-report-print-dialog.component';
import { isWeeklyOffDate } from '../../shared/utils/weekly-off.util';

interface ReportRow {
  personId: string;
  personName: string;
  code: string;
  groupName: string;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  halfDays: number;
  holidayDays: number;
  totalWorkingDays: number;
  attendancePercentage: number;
  schoolClass?: string | null;
  coachingBatch?: string | null;
  schoolRoll?: string | null;
  coachingRoll?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  elapsedWorkingDays?: number;
  joiningDate?: string | null;
  photoUrl?: string | null;
  profilePhoto?: string | null;
  unmarkedDays?: number;
  biometricUserId?: string | null;
}

interface AttendanceReport {
  reportType: string;
  month: number;
  year: number;
  totalPeople: number;
  totalPresentDays: number;
  totalAbsentDays: number;
  totalLateDays: number;
  totalHalfDays: number;
  totalHolidayDays: number;
  totalWorkingDaysInMonth?: number;
  elapsedWorkingDaysInMonth?: number;
  rows: ReportRow[];
  isDualEnrolled?: boolean;
  defaultStream?: string | null;
  totalCount?: number;
  totalUnmarkedDays?: number;
}

interface DailyDayItem {
  day: number;
  dayOfWeek: string;
  isSunday: boolean;
  status: string;
  label: string;
  statusText?: string;
  remarks?: string;
  holidayTitle?: string;
  checkInTime?: string;
  checkOutTime?: string;
  workDuration?: string;
  captureSource?: string;
}

type SortColumn = 'personName' | 'code' | 'presentDays' | 'absentDays' | 'lateDays' | 'halfDays' | 'totalWorkingDays' | 'attendancePercentage' | '';
type SortDir = 'asc' | 'desc';

@Component({
  selector: 'app-attendance-reports',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTooltipModule
  ],
  templateUrl: './attendance-reports.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./attendance-reports.component.css']
})
export class AttendanceReportsComponent implements OnInit, OnDestroy {
  private api = API_BASE;
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  reportType: 'student' | 'teacher' = 'student';
  hasStudentAttendancePermission = true;
  hasStaffAttendancePermission = true;
  permissionsLoaded = false;
  selectedMonth = new Date().getMonth() + 1;
  selectedYear = new Date().getFullYear();
  selectedBatchId = '';
  searchQuery = '';
  months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  years = [2024, 2025, 2026, 2027];
  batches: BatchDto[] = [];
  schoolClasses: SchoolClassDto[] = [];
  studentFilterMode: 'all' | 'school' | 'coaching' = 'school';
  selectedClassId = '';
  selectedSectionId = '';
  selectedCoachingClassId = '';
  classSections: SchoolSectionDto[] = [];
  report: AttendanceReport | null = null;
  loading = false;
  studentStreamMode: 'all' | 'school' | 'coaching' = 'all';
  streamInitialized = false;

  sortColumn: SortColumn = '';
  sortDir: SortDir = 'asc';

  pageIndex = 0;
  pageSize = 25;
  totalCount = 0;

  expandedPersonIds = new Set<string>();
  collapsingPersonIds = new Set<string>();
  expandAll = false;
  dailyMatrixCache: { [personId: string]: DailyDayItem[] } = {};
  dailyCalendarCache: { [personId: string]: (DailyDayItem | null)[][] } = {};
  streakCache: { [personId: string]: { current: number; max: number; label: string } } = {};
  weeklyPatternCache: { [personId: string]: Array<{ name: string; present: number; total: number; pct: number }> } = {};
  loadingDaily = new Set<string>();
  holidays: any[] = [];

  skeletonRows = Array(8).fill(0);
  skeletonDays = Array(31).fill(0);
  weekDayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  selectedDayMap: { [personId: string]: DailyDayItem | null } = {};
  statusFilterMap: { [personId: string]: string | null } = {};
  pendingExpandedPersonId: string | null = null;

  // === Circular Ring ===
  readonly circumference = +(2 * Math.PI * 21).toFixed(3); // r=21

  getDashOffset(pct: number): number {
    return this.circumference - (Math.min(100, Math.max(0, pct)) / 100) * this.circumference;
  }

  isToday(day: number): boolean {
    const now = new Date();
    return now.getFullYear() === Number(this.selectedYear) &&
           now.getMonth() + 1 === Number(this.selectedMonth) &&
           now.getDate() === day;
  }

  // === Calendar Grid (Cached to prevent change-detection loops) ===
  getDailyMatrixCalendar(row: ReportRow): (DailyDayItem | null)[][] {
    if (this.dailyCalendarCache[row.personId]) {
      return this.dailyCalendarCache[row.personId];
    }
    const days = this.getDailyMatrix(row);
    const firstDayOfWeek = new Date(this.selectedYear, this.selectedMonth - 1, 1).getDay();
    const weeks: (DailyDayItem | null)[][] = [];
    let week: (DailyDayItem | null)[] = Array(firstDayOfWeek).fill(null);
    for (const day of days) {
      week.push(day);
      if (week.length === 7) { weeks.push(week); week = []; }
    }
    if (week.length > 0) {
      while (week.length < 7) week.push(null);
      weeks.push(week);
    }
    this.dailyCalendarCache[row.personId] = weeks;
    return weeks;
  }


  getStatusBadgeName(status: string): string {
    switch (status) {
      case 'P': return 'Present';
      case 'A': return 'Absent';
      case 'L': return 'Leave';
      case 'LT': return 'Late';
      case 'HD': return 'Half Day';
      case 'H': return 'Holiday';
      case 'OFF': return 'Weekly Off';
      default: return 'Unmarked';
    }
  }

  // === Row Warning Class ===
  getAttendanceRowClass(pct: number): string {
    if (pct < 50) return 'row-danger';
    if (pct < 75) return 'row-warning';
    return '';
  }

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private schoolService: SchoolService,
    private dialog: MatDialog,
    private menuService: MenuService
  ) {
    if (this.authService.isAccountant()) {
      this.reportType = 'teacher';
      this.hasStudentAttendancePermission = false;
      this.hasStaffAttendancePermission = true;
    }
  }

  logoFailed = false;

  get logoUrl(): string | null { return this.authService.getInstituteLogoUrl(); }
  get instituteName(): string { return this.authService.getInstituteName(); }
  get isStudentOrParent(): boolean { return this.authService.isStudentOrParent(); }
  get isTeacher(): boolean { return this.authService.isTeacher(); }
  get canManageStaff(): boolean { return this.authService.canManageStaff(); }
  get isTeacherSelfMode(): boolean { return this.isTeacher && !this.canManageStaff; }

  teacherClassSection: {
    isClassTeacher: boolean;
    classId?: string;
    className?: string;
    sectionId?: string;
    sectionName?: string;
    assignedClasses?: Array<{ classId: string; className: string; sectionId?: string; sectionName?: string }>;
    assignedBatches?: Array<{ batchId: string; batchName: string }>;
  } | null = null;

  get isDualStudent(): boolean {
    if (!this.isStudentOrParent) return false;
    if (this.report?.isDualEnrolled) return true;
    const r = this.report?.rows?.[0];
    return !!(r && r.isSchoolStudent && r.isCoachingStudent);
  }

  get totalPages(): number { return Math.ceil(this.clientTotalCount / this.pageSize); }
  get pageStart(): number { return this.clientTotalCount === 0 ? 0 : this.pageIndex * this.pageSize + 1; }
  get pageEnd(): number { return Math.min((this.pageIndex + 1) * this.pageSize, this.clientTotalCount); }

  get pageNumbers(): number[] {
    const total = this.totalPages;
    const current = this.pageIndex + 1;
    const pages: number[] = [];
    for (let p = Math.max(1, current - 2); p <= Math.min(total, current + 2); p++) pages.push(p);
    return pages;
  }

  private _cachedReportRef: AttendanceReport | null = null;
  private _cachedSearch = '';
  private _cachedSortCol: SortColumn = '';
  private _cachedSortDir: SortDir = 'asc';
  private _cachedFilteredRows: ReportRow[] = [];
  private _cachedOverallRateRef: AttendanceReport | null = null;
  private _cachedOverallRate = 0;

  /** Client-side: search filter + sort applied on current page data (memoized for zero CD lag) */
  get filteredAndSortedRows(): ReportRow[] {
    if (!this.report?.rows) return [];
    if (
      this._cachedReportRef === this.report &&
      this._cachedSearch === this.searchQuery &&
      this._cachedSortCol === this.sortColumn &&
      this._cachedSortDir === this.sortDir
    ) {
      return this._cachedFilteredRows;
    }

    let rows = this.report.rows;
    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      rows = rows.filter(r =>
        (r.personName && r.personName.toLowerCase().includes(q)) ||
        (r.code && r.code.toLowerCase().includes(q)) ||
        (r.groupName && r.groupName.toLowerCase().includes(q))
      );
    }
    if (this.sortColumn) {
      const col = this.sortColumn;
      const dir = this.sortDir === 'asc' ? 1 : -1;
      rows = [...rows].sort((a, b) => {
        const av = (a as any)[col] ?? '';
        const bv = (b as any)[col] ?? '';
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    }

    this._cachedReportRef = this.report;
    this._cachedSearch = this.searchQuery;
    this._cachedSortCol = this.sortColumn;
    this._cachedSortDir = this.sortDir;
    this._cachedFilteredRows = rows;
    return rows;
  }

  /** Paginated slice of filteredAndSortedRows */
  get sortedRows(): ReportRow[] {
    const all = this.filteredAndSortedRows;
    if (this.isStudentOrParent || (this.isTeacherSelfMode && this.reportType === 'teacher')) return all;
    const start = this.pageIndex * this.pageSize;
    return all.slice(start, start + this.pageSize);
  }

  get clientTotalCount(): number {
    return this.filteredAndSortedRows.length;
  }

  ngOnInit(): void {
    if (this.isStudentOrParent) {
      this.reportType = 'student';
      this.hasStudentAttendancePermission = true;
      this.hasStaffAttendancePermission = false;
      this.permissionsLoaded = true;
      this.loadHolidays();
      this.loadReport();
      return;
    }

    if (this.authService.isAdmin()) {
      this.hasStudentAttendancePermission = true;
      this.hasStaffAttendancePermission = true;
      this.permissionsLoaded = true;
      this.initAfterPermissions();
      return;
    }

    // Dynamically resolve permissions from Role Permissions Matrix
    this.menuService.getMyMenu().subscribe({
      next: (menu) => {
        this.hasStudentAttendancePermission = this.menuService.hasRouteAccess('/students/attendance', menu);
        this.hasStaffAttendancePermission = this.menuService.hasRouteAccess('/teachers/attendance', menu);
        this.permissionsLoaded = true;

        if (!this.hasStudentAttendancePermission && this.hasStaffAttendancePermission) {
          this.reportType = 'teacher';
        } else if (this.hasStudentAttendancePermission && !this.hasStaffAttendancePermission) {
          this.reportType = 'student';
        }
        this.initAfterPermissions();
      },
      error: () => {
        if (this.authService.isAccountant()) {
          this.hasStudentAttendancePermission = false;
          this.hasStaffAttendancePermission = true;
          this.reportType = 'teacher';
        }
        this.permissionsLoaded = true;
        this.initAfterPermissions();
      }
    });
  }

  private initAfterPermissions(): void {
    this.loadAttendanceSettings();
    this.loadHolidays();
    if (this.isTeacherSelfMode) {
      // loadTeacherClassSection -> loadSchoolClasses triggers loadReport once after class auto-selection
      this.loadTeacherClassSection();
    } else {
      this.loadBatches();
      this.loadSchoolClasses();
      this.loadReport();
    }
  }

  attendanceSettings: AttendanceSettingsDto | null = null;

  loadAttendanceSettings(): void {
    this.http.get<AttendanceSettingsDto>(`${this.api}/attendance/settings`).subscribe({
      next: s => {
        this.attendanceSettings = s || null;
        this.resetDailyCaches();
      },
      error: () => { this.attendanceSettings = null; }
    });
  }

  getActiveWeeklyOffPattern(): string {
    if (this.reportType === 'teacher') {
      return this.attendanceSettings?.teacherWeeklyOffPattern || 'SundayOnly';
    }
    if (this.studentFilterMode === 'coaching' || this.studentStreamMode === 'coaching') {
      return this.attendanceSettings?.coachingWeeklyOffPattern || 'SundayOnly';
    }
    return this.attendanceSettings?.studentWeeklyOffPattern || 'SundayOnly';
  }

  loadTeacherClassSection(): void {
    this.http.get<any>(`${this.api}/teachers/my-class-section`).subscribe({
      next: info => {
        this.teacherClassSection = info;
        this.loadBatches();
        this.loadSchoolClasses();
      },
      error: () => {
        this.teacherClassSection = { isClassTeacher: false };
        this.loadBatches();
        this.loadSchoolClasses();
      }
    });
  }

  loadHolidays(): void {
    this.http.get<any[]>(`${this.api}/holidays?activeOnly=true`).subscribe({
      next: h => {
        this.holidays = h || [];
        this.resetDailyCaches();
      },
      error: () => { this.holidays = []; }
    });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onSearchChange(_val: string): void { this.pageIndex = 0; } // client-side filter via sortedRows getter
  clearSearch(): void { this.searchQuery = ''; this.pageIndex = 0; }

  setSortColumn(col: SortColumn): void {
    if (this.sortColumn === col) { this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc'; }
    else { this.sortColumn = col; this.sortDir = 'asc'; }
  }

  getSortIcon(col: SortColumn): string {
    if (this.sortColumn !== col) return '⇅';
    return this.sortDir === 'asc' ? '↑' : '↓';
  }

  goToPage(page: number): void {
    if (page < 0 || page >= this.totalPages) return;
    this.pageIndex = page;
    // No API call needed — data already loaded, just slice changes
    this.expandedPersonIds.clear(); this.collapsingPersonIds.clear(); this.expandAll = false;
  }

  onPageSizeChange(): void { this.pageIndex = 0; this.loadReport(); }

  setStudentStream(stream: 'all' | 'school' | 'coaching'): void {
    if (this.studentStreamMode === stream) return;
    this.studentStreamMode = stream;
    this.resetDailyCaches();
    this.loadingDaily.clear();
    this.loadReport();
  }

  loadBatches(): void {
    this.http.get<BatchDto[]>(`${this.api}/batches`).subscribe({
      next: b => {
        let list = b || [];
        if (this.isTeacherSelfMode && this.teacherClassSection) {
          const assigned = this.teacherClassSection.assignedBatches || [];
          if (assigned.length > 0) {
            const batchIds = new Set(assigned.map(a => a.batchId.toLowerCase()));
            list = list.filter(bt => batchIds.has(bt.id.toLowerCase()));
          }
        }
        this.batches = list;
      },
      error: () => this.batches = []
    });
  }

  loadSchoolClasses(): void {
    this.schoolService.getClasses(true).subscribe({
      next: c => {
        let list = c || [];
        if (this.isTeacherSelfMode && this.teacherClassSection) {
          const assigned = this.teacherClassSection.assignedClasses || [];
          if (assigned.length > 0) {
            const assignedClassIds = new Set(assigned.map(a => a.classId.toLowerCase()));
            list = list.filter(cl => assignedClassIds.has(cl.id.toLowerCase()));
            list = list.map(cl => {
              const secIds = new Set(
                assigned
                  .filter(a => a.classId.toLowerCase() === cl.id.toLowerCase() && a.sectionId)
                  .map(a => a.sectionId!.toLowerCase())
              );
              if (secIds.size > 0 && cl.sections) {
                return { ...cl, sections: cl.sections.filter(s => secIds.has(s.id.toLowerCase())) };
              }
              return cl;
            });
          }
        }
        this.schoolClasses = list;

        // Auto-select if teacher has assigned class
        if (this.isTeacherSelfMode && this.schoolClasses.length > 0) {
          this.studentFilterMode = 'school';
          if (this.teacherClassSection?.classId && this.schoolClasses.some(x => x.id === this.teacherClassSection?.classId)) {
            this.selectedClassId = this.teacherClassSection.classId;
            const found = this.schoolClasses.find(x => x.id === this.selectedClassId);
            this.classSections = found?.sections || [];
            if (this.teacherClassSection?.sectionId) {
              this.selectedSectionId = this.teacherClassSection.sectionId;
            }
          } else {
            this.selectedClassId = this.schoolClasses[0].id;
            this.classSections = this.schoolClasses[0].sections || [];
          }
          this.loadReport();
        } else if (this.isTeacherSelfMode) {
          this.loadReport();
        }
      },
      error: () => {
        this.schoolClasses = [];
        if (this.isTeacherSelfMode) this.loadReport();
      }
    });
  }

  setScopeMode(mode: 'all' | 'school' | 'coaching'): void {
    if (this.studentFilterMode === mode) return;
    this.studentFilterMode = mode;
    this.selectedClassId = '';
    this.selectedSectionId = '';
    this.classSections = [];
    this.selectedCoachingClassId = '';
    this.selectedBatchId = '';
    this.pageIndex = 0;
    this.loadReport();
  }

  onFilterModeChanged(): void {
    this.selectedClassId = ''; this.selectedSectionId = ''; this.classSections = [];
    this.selectedCoachingClassId = '';
    this.selectedBatchId = ''; this.pageIndex = 0; this.loadReport();
  }

  onClassFilterChanged(): void {
    const found = this.schoolClasses.find(c => c.id === this.selectedClassId);
    this.classSections = found?.sections || []; this.selectedSectionId = ''; this.pageIndex = 0; this.loadReport();
  }

  get filteredCoachingBatches(): BatchDto[] {
    if (!this.selectedCoachingClassId) return this.batches;
    return this.batches.filter(b => (b.classId || '').toLowerCase() === this.selectedCoachingClassId.toLowerCase());
  }

  onCoachingClassFilterChanged(): void {
    if (this.selectedBatchId) {
      const stillValid = this.filteredCoachingBatches.some(b => b.id.toLowerCase() === this.selectedBatchId.toLowerCase());
      if (!stillValid) {
        this.selectedBatchId = '';
      }
    }
    this.pageIndex = 0;
    this.loadReport();
  }

  changeReportType(type: 'student' | 'teacher'): void {
    if (this.isStudentOrParent) return;
    if (type === 'student' && !this.hasStudentAttendancePermission) return;
    if (type === 'teacher' && !this.hasStaffAttendancePermission) return;
    this.reportType = type;
    if (type === 'teacher') { this.selectedBatchId = ''; this.selectedCoachingClassId = ''; this.selectedClassId = ''; this.selectedSectionId = ''; }
    this.searchQuery = ''; this.pageIndex = 0; this.sortColumn = '';
    this.expandedPersonIds.clear(); this.collapsingPersonIds.clear(); this.expandAll = false;
    this.resetDailyCaches();
    this.loadReport();
  }

  loadReport(): void {
    this.loading = true;
    const keepId = this.pendingExpandedPersonId;
    this.expandedPersonIds.clear(); this.collapsingPersonIds.clear(); this.expandAll = false;
    this.resetDailyCaches();
    this.loadingDaily.clear();
    if (keepId) {
      this.expandedPersonIds.add(keepId);
    }
    if (this.isStudentOrParent) this.reportType = 'student';

    const endpoint = this.reportType === 'student'
      ? `${this.api}/students/attendance/report`
      : `${this.api}/teachers/attendance/report`;

    const params: Record<string, string | number> = {
      month: this.selectedMonth, year: this.selectedYear,
      pageIndex: this.pageIndex, pageSize: this.isStudentOrParent ? 9999 : this.pageSize
    };
    if (this.searchQuery.trim()) params['search'] = this.searchQuery.trim();
    if (this.reportType === 'student') {
      if (this.isStudentOrParent) { params['stream'] = this.studentStreamMode; }
      else {
        if (this.studentFilterMode === 'school') {
          params['stream'] = 'school';
          if (this.selectedClassId) params['classId'] = this.selectedClassId;
          if (this.selectedSectionId) params['sectionId'] = this.selectedSectionId;
        } else if (this.studentFilterMode === 'coaching') {
          params['stream'] = 'coaching';
          if (this.selectedCoachingClassId) params['classId'] = this.selectedCoachingClassId;
          if (this.selectedBatchId) params['batchId'] = this.selectedBatchId;
        }
      }
    }

    this.http.get<AttendanceReport>(endpoint, { params }).subscribe({
      next: report => {
        this.report = report;
        this.totalCount = report.totalCount ?? report.totalPeople ?? report.rows?.length ?? 0;
        this.loading = false;
        if (keepId) {
          this.pendingExpandedPersonId = null;
          this.loadDailyAttendanceIfNeeded(keepId);
        } else if (this.isStudentOrParent && report?.rows?.length > 0) {
          const firstRow = report.rows[0];
          if (!this.streamInitialized) {
            this.streamInitialized = true;
            if (report.defaultStream) { this.studentStreamMode = report.defaultStream as any; }
            else if (firstRow.isSchoolStudent && firstRow.isCoachingStudent) { this.studentStreamMode = 'all'; }
            else if (!firstRow.isSchoolStudent && firstRow.isCoachingStudent) { this.studentStreamMode = 'coaching'; }
          }
          this.expandedPersonIds.add(firstRow.personId);
          this.loadDailyAttendanceIfNeeded(firstRow.personId);
        }
      },
      error: () => { this.report = null; this.totalCount = 0; this.loading = false; this.pendingExpandedPersonId = null; }
    });
  }

  get overallAttendanceRate(): number {
    if (!this.report || this.report.rows.length === 0) return 0;
    if (this._cachedOverallRateRef === this.report) return this._cachedOverallRate;
    const activeRows = this.report.rows.filter(r => (r.presentDays + r.absentDays + r.lateDays + r.halfDays) > 0);
    this._cachedOverallRate = activeRows.length === 0
      ? 0
      : Math.round(activeRows.reduce((a, r) => a + (r.attendancePercentage || 0), 0) / activeRows.length);
    this._cachedOverallRateRef = this.report;
    return this._cachedOverallRate;
  }

  get totalWorkingDaysInMonth(): number {
    if (this.report?.totalWorkingDaysInMonth) return this.report.totalWorkingDaysInMonth;
    if (this.report?.rows?.length) return this.report.rows[0].totalWorkingDays;
    const dm = this.getDaysInMonth(); let s = 0;
    const pattern = this.getActiveWeeklyOffPattern();
    for (let d = 1; d <= dm; d++) {
      if (isWeeklyOffDate(new Date(this.selectedYear, this.selectedMonth - 1, d), pattern)) s++;
    }
    return Math.max(0, dm - s);
  }

  get elapsedWorkingDaysInMonth(): number {
    if (this.report?.elapsedWorkingDaysInMonth) return this.report.elapsedWorkingDaysInMonth;
    if (this.report?.rows?.length && this.report.rows[0].elapsedWorkingDays) return this.report.rows[0].elapsedWorkingDays;
    return this.totalWorkingDaysInMonth;
  }

  getDaysInMonth(): number { return new Date(this.selectedYear, this.selectedMonth, 0).getDate(); }

  getEvaluatedDays(row: ReportRow): number {
    return (row.presentDays||0)+(row.absentDays||0)+(row.lateDays||0)+(row.halfDays||0)+this.getLeaveDays(row);
  }
  getLeaveDays(row: ReportRow): number {
    const m = this.dailyMatrixCache[row.personId]; return m ? m.filter(d => d.status === 'L').length : 0;
  }
  getUnmarkedDays(row: ReportRow): number { return Math.max(0, (row.totalWorkingDays||25) - this.getEvaluatedDays(row)); }

  getInitials(name?: string): string {
    if (!name) return 'ST';
    const p = name.trim().split(/\s+/);
    return p.length >= 2 ? (p[0][0]+p[1][0]).toUpperCase() : (name).slice(0,2).toUpperCase();
  }

  getPhotoUrl(path?: string | null): string {
    if (!path) return '';
    if (path.startsWith('http') || path.startsWith('data:')) return path;
    const base = (this.api || '').endsWith('/') ? this.api.slice(0, -1) : this.api;
    const cleanPath = path.startsWith('/') ? path : '/' + path;
    return `${base}${cleanPath}`;
  }

  resetDailyCaches(): void {
    this.dailyMatrixCache = {};
    this.dailyCalendarCache = {};
    this.streakCache = {};
    this.weeklyPatternCache = {};
    this.selectedDayMap = {};
    this.statusFilterMap = {};
  }

  // === Smart Interactive Calendar Methods ===
  selectDay(personId: string, day: DailyDayItem | null): void {
    if (!day) {
      this.selectedDayMap[personId] = null;
      return;
    }
    if (this.selectedDayMap[personId]?.day === day.day) {
      this.selectedDayMap[personId] = null;
    } else {
      this.selectedDayMap[personId] = day;
    }
  }

  isDaySelected(personId: string, dayNum: number): boolean {
    return this.selectedDayMap[personId]?.day === dayNum;
  }

  toggleStatusFilter(personId: string, status: string): void {
    if (this.statusFilterMap[personId] === status) {
      this.statusFilterMap[personId] = null;
    } else {
      this.statusFilterMap[personId] = status;
    }
  }

  isDayHighlighted(personId: string, d: DailyDayItem | null): boolean {
    const f = this.statusFilterMap[personId];
    if (!f || !d) return false;
    if (f === 'P') return d.status === 'P' || d.status === 'LT';
    if (f === 'OFF') return d.isSunday || d.status === 'OFF';
    return d.status === f;
  }

  isDayDimmed(personId: string, d: DailyDayItem | null): boolean {
    const f = this.statusFilterMap[personId];
    if (!f || !d) return false;
    return !this.isDayHighlighted(personId, d);
  }

  getSelectedOrLastActivity(row: ReportRow): DailyDayItem | null {
    if (this.selectedDayMap[row.personId]) {
      return this.selectedDayMap[row.personId];
    }
    return this.getLastPunchInfo(row);
  }

  navigateMonth(delta: number, personIdToKeepExpanded?: string): void {
    let m = Number(this.selectedMonth) + delta;
    let y = Number(this.selectedYear);
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    this.selectedMonth = m;
    this.selectedYear = y;
    if (personIdToKeepExpanded) {
      this.pendingExpandedPersonId = personIdToKeepExpanded;
    }
    this.loadReport();
  }

  isCurrentSelectedMonth(): boolean {
    const now = new Date();
    return Number(this.selectedMonth) === now.getMonth() + 1 && Number(this.selectedYear) === now.getFullYear();
  }

  goToCurrentMonth(personIdToKeepExpanded?: string): void {
    const now = new Date();
    this.selectedMonth = now.getMonth() + 1;
    this.selectedYear = now.getFullYear();
    if (personIdToKeepExpanded) {
      this.pendingExpandedPersonId = personIdToKeepExpanded;
    }
    this.loadReport();
  }

  getPctColor(pct: number): string {
    if (pct >= 85) return '#059669'; if (pct >= 75) return '#16a34a'; if (pct >= 50) return '#d97706'; return '#e11d48';
  }

  // === Google-Style Attendance Intelligence Helpers ===
  getStreak(row: ReportRow): { current: number; max: number; label: string } {
    if (this.streakCache[row.personId]) return this.streakCache[row.personId];
    const days = this.getDailyMatrix(row);
    if (!days || days.length === 0) return { current: 0, max: 0, label: 'No Data' };

    let max = 0;
    let running = 0;
    for (const d of days) {
      if (d.status === 'P' || d.status === 'LT') {
        running++;
        if (running > max) max = running;
      } else if (d.status === 'A' || d.status === 'HD') {
        running = 0;
      }
    }

    let tailStreak = 0;
    const evaluated = days.filter(d => d.status !== '-' && !d.isSunday && d.status !== 'H');
    for (let i = evaluated.length - 1; i >= 0; i--) {
      const s = evaluated[i].status;
      if (s === 'P' || s === 'LT') {
        tailStreak++;
      } else if (s === 'A' || s === 'HD') {
        break;
      }
    }

    let label = 'Active Streak';
    if ((row.absentDays || 0) === 0 && (row.presentDays || 0) > 0) {
      label = 'Perfect Streak';
    } else if (tailStreak >= 10) {
      label = 'Super Regular';
    } else if (tailStreak >= 5) {
      label = 'Solid Run';
    }

    const res = { current: tailStreak, max: Math.max(max, tailStreak), label };
    this.streakCache[row.personId] = res;
    return res;
  }

  getPunctualityRate(row: ReportRow): number {
    const present = row.presentDays || 0;
    if (present === 0) return 100;
    const late = row.lateDays || 0;
    const onTime = Math.max(0, present - late);
    return Math.round((onTime / present) * 100);
  }

  parseTimeToMinutes(timeStr?: string | null): number | null {
    if (!timeStr) return null;
    const parts = timeStr.trim().split(':');
    if (parts.length < 2) return null;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  getDiffMinutes(inTime?: string | null, outTime?: string | null): number | null {
    const inM = this.parseTimeToMinutes(inTime);
    const outM = this.parseTimeToMinutes(outTime);
    if (inM === null || outM === null) return null;
    const diff = outM - inM;
    return diff >= 0 ? diff : null;
  }

  calculateDuration(inTime?: string | null, outTime?: string | null): string {
    const diff = this.getDiffMinutes(inTime, outTime);
    if (diff === null) return '';
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hours === 0) return `${mins}m`;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }

  formatDisplayTime(timeStr?: string | null): string {
    if (!timeStr) return '';
    const parts = timeStr.trim().split(':');
    if (parts.length < 2) return timeStr;
    let h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return timeStr;
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    h = h ? h : 12;
    const mStr = m < 10 ? '0' + m : m;
    return `${h}:${mStr} ${ampm}`;
  }

  getLastPunchInfo(row: ReportRow): DailyDayItem | null {
    const days = this.getDailyMatrix(row);
    if (!days || days.length === 0) return null;
    for (let i = days.length - 1; i >= 0; i--) {
      const d = days[i];
      if (d.checkInTime || d.checkOutTime || d.status === 'P' || d.status === 'LT') {
        return d;
      }
    }
    return null;
  }

  getWeeklyPattern(row: ReportRow): Array<{ name: string; present: number; total: number; pct: number }> {
    if (this.weeklyPatternCache[row.personId]) return this.weeklyPatternCache[row.personId];
    const days = this.getDailyMatrix(row);
    const pattern = this.getActiveWeeklyOffPattern();
    const dayIndexMap: Array<{ dowIdx: number; name: string }> = [
      { dowIdx: 1, name: 'Mon' },
      { dowIdx: 2, name: 'Tue' },
      { dowIdx: 3, name: 'Wed' },
      { dowIdx: 4, name: 'Thu' },
      { dowIdx: 5, name: 'Fri' },
      { dowIdx: 6, name: 'Sat' },
      { dowIdx: 0, name: 'Sun' }
    ];
    const fixedOffCheck = (idx: number) => {
      // Sample date aligned to specific DayOfWeek (Sun=2026-12-06 .. Sat=2026-12-12)
      if (pattern === 'SaturdaySunday') return idx === 0 || idx === 6;
      if (pattern === 'SundayFriday') return idx === 0 || idx === 5;
      if (pattern === 'SundayOnly' || pattern === 'SecondFourthSaturday') return idx === 0;
      if (pattern === 'MondayOnly') return idx === 1;
      if (pattern === 'TuesdayOnly') return idx === 2;
      if (pattern === 'WednesdayOnly') return idx === 3;
      if (pattern === 'ThursdayOnly') return idx === 4;
      if (pattern === 'FridayOnly') return idx === 5;
      if (pattern === 'SaturdayOnly') return idx === 6;
      if (pattern === 'NoWeeklyOff') return false;
      return idx === 0;
    };
    const dayNames = dayIndexMap.filter(x => !fixedOffCheck(x.dowIdx)).map(x => x.name);
    const map: { [k: string]: { present: number; total: number } } = {};
    for (const name of dayNames) map[name] = { present: 0, total: 0 };

    for (const d of days) {
      if (map[d.dayOfWeek]) {
        if (d.status !== '-' && d.status !== 'OFF') {
          map[d.dayOfWeek].total++;
          if (d.status === 'P' || d.status === 'LT') {
            map[d.dayOfWeek].present++;
          }
        }
      }
    }

    const res = dayNames.map(name => {
      const item = map[name];
      const pct = item.total > 0 ? Math.round((item.present / item.total) * 100) : 0;
      return { name, present: item.present, total: item.total, pct };
    });
    this.weeklyPatternCache[row.personId] = res;
    return res;
  }

  getDisciplineBadge(row: ReportRow): { text: string; subtext: string; icon: string; theme: string } {
    const pct = row.attendancePercentage || 0;
    if (pct >= 95) {
      return { text: 'Outstanding Attendance', subtext: 'Exemplary Regularity', icon: 'workspace_premium', theme: 'badge-elite' };
    }
    if (pct >= 85) {
      return { text: 'Consistent & On Track', subtext: 'High Regularity', icon: 'verified', theme: 'badge-good' };
    }
    if (pct >= 75) {
      return { text: 'Satisfactory', subtext: 'Meets Criteria', icon: 'check_circle', theme: 'badge-warn' };
    }
    return { text: 'Attention Required', subtext: 'Below 75% Requirement', icon: 'warning', theme: 'badge-low' };
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'P': return 'check_circle';
      case 'A': return 'cancel';
      case 'L': return 'event_busy';
      case 'LT': return 'schedule';
      case 'HD': return 'timelapse';
      case 'H': return 'celebration';
      case 'OFF': return 'weekend';
      default: return 'remove';
    }
  }

  isExpanded(personId: string): boolean { return this.expandedPersonIds.has(personId); }
  isCollapsing(personId: string): boolean { return this.collapsingPersonIds.has(personId); }

  toggleCalendar(personId: string): void {
    if (this.expandedPersonIds.has(personId)) {
      this.expandedPersonIds.delete(personId);
      this.collapsingPersonIds.add(personId);
      setTimeout(() => this.collapsingPersonIds.delete(personId), 220);
    } else {
      const prev = [...this.expandedPersonIds];
      this.expandedPersonIds.clear();
      prev.forEach(pid => { this.collapsingPersonIds.add(pid); setTimeout(() => this.collapsingPersonIds.delete(pid), 220); });
      this.expandAll = false;
      this.expandedPersonIds.add(personId);
      this.loadDailyAttendanceIfNeeded(personId);
    }
  }

  toggleExpandAll(): void {
    this.expandAll = !this.expandAll;
    if (this.expandAll) {
      this.collapsingPersonIds.clear();
      (this.report?.rows||[]).forEach(r => { this.expandedPersonIds.add(r.personId); this.loadDailyAttendanceIfNeeded(r.personId); });
    } else {
      const open = [...this.expandedPersonIds]; this.expandedPersonIds.clear();
      open.forEach(pid => { this.collapsingPersonIds.add(pid); setTimeout(() => this.collapsingPersonIds.delete(pid), 220); });
    }
  }

  loadDailyAttendanceIfNeeded(personId: string): void {
    if (this.dailyMatrixCache[personId] || this.loadingDaily.has(personId)) return;
    this.loadingDaily.add(personId);
    let sq = '';
    if (this.reportType === 'student') {
      if (this.isStudentOrParent) sq = `&stream=${this.studentStreamMode}`;
      else if (this.studentFilterMode === 'school') sq = '&stream=school';
      else if (this.studentFilterMode === 'coaching') sq = '&stream=coaching';
    }
    const ep = this.reportType === 'student'
      ? `${this.api}/students/${personId}/attendance?month=${this.selectedMonth}&year=${this.selectedYear}${sq}`
      : `${this.api}/teachers/${personId}/attendance?month=${this.selectedMonth}&year=${this.selectedYear}`;
    this.http.get<any[]>(ep).subscribe({
      next: r => { this.loadingDaily.delete(personId); this.buildDailyMapFromRecords(personId, r||[]); },
      error: () => { this.loadingDaily.delete(personId); this.buildDailyMapFromRecords(personId, []); }
    });
  }

  buildDailyMapFromRecords(personId: string, records: any[]): void {
    const totalDays = this.getDaysInMonth();
    const daysArr: DailyDayItem[] = [];
    const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const pattern = this.getActiveWeeklyOffPattern();
    for (let d = 1; d <= totalDays; d++) {
      const dateObj = new Date(this.selectedYear, this.selectedMonth - 1, d);
      const dayOfWeek = weekdays[dateObj.getDay()];
      const isOffDay = isWeeklyOffDate(dateObj, pattern);

      // Check Holiday
      const ymd = `${this.selectedYear}-${String(this.selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const matchedHoliday = this.holidays.find(h => {
        const start = (h.startDate || '').split('T')[0];
        const end = (h.endDate || h.startDate || '').split('T')[0];
        return ymd >= start && ymd <= end;
      });
      const hTitle = matchedHoliday ? (matchedHoliday.title || matchedHoliday.name) : undefined;

      // Always resolve actual attendance/biometric record first so punches on working Sundays or even Off days never vanish
      const rec = records.find(r => {
        let rY: number, rM: number, rD: number;
        if (typeof r.attendanceDate === 'string' && r.attendanceDate.length >= 10) {
          const p = r.attendanceDate.substring(0, 10).split('-');
          rY = +p[0]; rM = +p[1]; rD = +p[2];
        } else {
          const dt = new Date(r.attendanceDate);
          rY = dt.getFullYear(); rM = dt.getMonth() + 1; rD = dt.getDate();
        }
        return rD === d && rM === Number(this.selectedMonth) && rY === Number(this.selectedYear);
      });

      if (rec) {
        let code = 'P';
        const st = (rec.status || '').toLowerCase();
        if (st.includes('absent')) code = 'A';
        else if (st.includes('leave')) code = 'L';
        else if (st.includes('late')) code = 'LT';
        else if (st.includes('half')) code = 'HD';
        else if (st.includes('holiday') || st.includes('off')) code = 'H';

        let statusText = rec.status || 'Present';
        const leaveRemarks = rec.remarks || '';
        if (code === 'L') {
          statusText = leaveRemarks ? `Leave: ${leaveRemarks}` : 'Sanctioned Leave';
        }
        const checkIn = rec.checkInTime || rec.CheckInTime || undefined;
        const checkOut = rec.checkOutTime || rec.CheckOutTime || undefined;
        const duration = this.calculateDuration(checkIn, checkOut);

        const sl = rec.captureSource === 'ManualBulk'
          ? (this.reportType === 'teacher' ? 'Manual' : (this.authService.hasCoachingModule() ? 'Coaching' : 'Manual'))
          : (rec.captureSource?.startsWith('ManualSchool') ? 'School' : (rec.captureSource || ''));
        const sourceStr = sl ? ` • ${sl}` : '';
        const inTimeStr = checkIn ? ` • In: ${this.formatDisplayTime(checkIn)}` : '';
        const outTimeStr = checkOut ? ` • Out: ${this.formatDisplayTime(checkOut)}` : '';
        const durStr = duration ? ` (${duration})` : '';

        let fullLabel = `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): ${statusText}${sourceStr}${inTimeStr}${outTimeStr}${durStr}`;
        if (isOffDay && code !== 'H') {
          fullLabel += ' [Weekly Off Punch]';
        }
        if (hTitle && code !== 'H') {
          fullLabel += ` [Holiday: ${hTitle}]`;
        }

        daysArr.push({
          day: d,
          dayOfWeek,
          isSunday: isOffDay,
          status: code,
          label: fullLabel,
          statusText: statusText,
          remarks: leaveRemarks || undefined,
          holidayTitle: hTitle,
          checkInTime: checkIn,
          checkOutTime: checkOut,
          workDuration: duration || undefined,
          captureSource: sl || undefined
        });
      } else if (isOffDay) {
        const lbl = hTitle
          ? `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): Weekly Off • Holiday: ${hTitle}`
          : `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): Weekly Off`;
        daysArr.push({
          day: d,
          dayOfWeek,
          isSunday: true,
          status: 'OFF',
          label: lbl,
          statusText: hTitle ? `Weekly Off (${hTitle})` : 'Weekly Off',
          holidayTitle: hTitle
        });
      } else if (matchedHoliday) {
        daysArr.push({
          day: d,
          dayOfWeek,
          isSunday: false,
          status: 'H',
          label: `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): Holiday - ${hTitle}`,
          statusText: `Holiday: ${hTitle}`,
          holidayTitle: hTitle
        });
      } else {
        const ymd = `${this.selectedYear}-${String(this.selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const isPast = ymd < todayStr;
        const isToday = ymd === todayStr;

        const row = this.report?.rows?.find(r => r.personId === personId);
        const isPrior = !!(row?.joiningDate && ymd < row.joiningDate.split('T')[0]);

        if (isPrior) {
          daysArr.push({
            day: d,
            dayOfWeek,
            isSunday: false,
            status: '-',
            label: `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): Prior to Joining (Joined ${row!.joiningDate!.split('T')[0]}) — N/A`,
            statusText: 'Prior to Joining'
          });
        } else if (isPast) {
          daysArr.push({
            day: d,
            dayOfWeek,
            isSunday: false,
            status: '-',
            label: `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): Not Marked / No Session Held`,
            statusText: 'Not Marked'
          });
        } else {
          daysArr.push({
            day: d,
            dayOfWeek,
            isSunday: false,
            status: '-',
            label: `${d} ${this.months[this.selectedMonth - 1]} (${dayOfWeek}): ${isToday ? 'Today (Unmarked)' : 'Upcoming / Future Date'}`,
            statusText: isToday ? 'Not Marked Yet' : 'Upcoming'
          });
        }
      }
    }
    this.dailyMatrixCache[personId] = daysArr;
    delete this.dailyCalendarCache[personId];
    delete this.streakCache[personId];
    delete this.weeklyPatternCache[personId];
  }

  getDailyMatrix(row: ReportRow): DailyDayItem[] {
    if (this.dailyMatrixCache[row.personId]) return this.dailyMatrixCache[row.personId];
    this.loadDailyAttendanceIfNeeded(row.personId);
    const wd = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const pattern = this.getActiveWeeklyOffPattern();
    return Array.from({length: this.getDaysInMonth()}, (_, i) => {
      const d = i+1; const dt = new Date(this.selectedYear, this.selectedMonth-1, d);
      const dow = wd[dt.getDay()]; const off = isWeeklyOffDate(dt, pattern);
      const ymd = `${this.selectedYear}-${String(this.selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const matchedH = this.holidays.find(h => {
        const start = (h.startDate || '').split('T')[0];
        const end = (h.endDate || h.startDate || '').split('T')[0];
        return ymd >= start && ymd <= end;
      });
      const hTitle = matchedH ? (matchedH.title || matchedH.name) : undefined;
      const isH = !off && !!matchedH;
      const isPast = ymd < todayStr;
      const isToday = ymd === todayStr;

      const isPrior = !!(row.joiningDate && ymd < row.joiningDate.split('T')[0]);
      const cellStatus = off ? 'OFF' : (isH ? 'H' : (isPrior ? '-' : '-'));
      const cellText = off ? 'Weekly Off' : (isH ? `Holiday: ${hTitle}` : (isPrior ? 'Prior to Joining' : (isPast ? 'Not Marked / No Session' : (isToday ? 'Not Marked Yet' : 'Upcoming'))));

      return {
        day: d,
        dayOfWeek: dow,
        isSunday: off,
        status: cellStatus,
        label: off
          ? (hTitle ? `${d} ${this.months[this.selectedMonth-1]} (${dow}): Weekly Off • ${hTitle}` : `${d} ${this.months[this.selectedMonth-1]} (${dow}): Weekly Off`)
          : (isH ? `${d} ${this.months[this.selectedMonth-1]} (${dow}): Holiday - ${hTitle}` : `${d} ${this.months[this.selectedMonth-1]} (${dow}): ${cellText}`),
        statusText: cellText,
        holidayTitle: hTitle
      };
    });
  }

  getSelectedBatchName(): string {
    if (!this.selectedBatchId) return 'All Batches';
    return this.batches.find(b => b.id === this.selectedBatchId)?.name || 'All Batches';
  }

  getSelectedFilterSubTitle(): string {
    if (this.studentFilterMode === 'school') {
      const cls = this.schoolClasses.find(c => c.id === this.selectedClassId);
      const sec = this.classSections.find(s => s.id === this.selectedSectionId);
      if (cls && sec) return `School Class: ${cls.name} (Section ${sec.name})`;
      if (cls) return `School Class: ${cls.name}`;
      return 'All School Classes';
    }
    if (this.studentFilterMode === 'coaching') {
      const ccls = this.schoolClasses.find(c => c.id === this.selectedCoachingClassId);
      const bname = this.getSelectedBatchName();
      if (ccls && this.selectedBatchId) return `Coaching Class: ${ccls.name} • Batch: ${bname}`;
      if (ccls) return `Coaching Class: ${ccls.name} (All Batches)`;
      return `Coaching Batch: ${bname}`;
    }
    return 'All Students (School & Coaching)';
  }

  exportCsv(): void {
    if (!this.report || this.sortedRows.length === 0) return;
    const tl = this.reportType === 'student' ? 'Student' : 'Faculty';
    const cl = this.reportType === 'student' ? 'Roll Number' : 'Code';
    const gl = this.reportType === 'student' ? 'Batch / Class' : 'Department';
    let csv = `"${tl} Attendance Report - ${this.months[this.selectedMonth-1]} ${this.selectedYear}"\n`;
    if (this.reportType === 'student') csv += `"${this.getSelectedFilterSubTitle()}"\n`;
    csv += `\n"Name","${cl}","${gl}","Present Days","Absent Days","Late Days","Half Days","Off Days","Total Working Days","Attendance %"\n`;
    for (const r of this.sortedRows) {
      csv += `"${r.personName||''}","${r.code||''}","${r.groupName||''}",${r.presentDays||0},${r.absentDays||0},${r.lateDays||0},${r.halfDays||0},${r.holidayDays||0},${r.totalWorkingDays||0},"${r.attendancePercentage||0}%"\n`;
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `${this.reportType}_attendance_report_${this.selectedYear}_${this.selectedMonth}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  printReport(): void {
    const rowsToPrint = this.filteredAndSortedRows.length > 0 ? this.filteredAndSortedRows : (this.report?.rows || []);
    const printRows: ReportPrintRow[] = rowsToPrint.map(r => ({
      personId: r.personId,
      personName: r.personName,
      code: r.code,
      groupName: r.groupName,
      presentDays: r.presentDays || 0,
      absentDays: r.absentDays || 0,
      lateDays: r.lateDays || 0,
      halfDays: r.halfDays || 0,
      holidayDays: r.holidayDays || 0,
      totalWorkingDays: r.totalWorkingDays || this.totalWorkingDaysInMonth,
      attendancePercentage: r.attendancePercentage || 0,
      schoolClass: r.schoolClass || (r.groupName?.includes('Class') ? r.groupName : null),
      coachingBatch: r.coachingBatch || (r.groupName?.includes('Batch') ? r.groupName : null),
      schoolRoll: r.schoolRoll || r.code,
      coachingRoll: r.coachingRoll || r.code
    }));

    this.dialog.open(AttendanceReportPrintDialogComponent, {
      width: '1260px',
      maxWidth: '96vw',
      maxHeight: '94vh',
      autoFocus: false,
      panelClass: 'attendance-report-print-dialog-panel',
      data: {
        reportType: this.reportType,
        month: this.selectedMonth,
        year: this.selectedYear,
        monthName: this.months[this.selectedMonth - 1],
        scopeText: this.reportType === 'student' ? this.getSelectedFilterSubTitle() : 'Faculty & Staff Roster',
        totalCount: printRows.length,
        rows: printRows,
        totalWorkingDays: this.totalWorkingDaysInMonth,
        elapsedWorkingDays: this.elapsedWorkingDaysInMonth
      }
    });
  }
}
