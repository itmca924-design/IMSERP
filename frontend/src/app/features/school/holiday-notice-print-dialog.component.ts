import { Component, Inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { getWeeklyOffShortLabel } from '../../shared/utils/weekly-off.util';

export interface SyncedHolidayItem {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  holidayType: string;
  description?: string | null;
  isActive: boolean;
}

export interface HolidayNoticePrintDialogData {
  holidays: SyncedHolidayItem[];
  availableYears: number[];
  initialYear: number;
  studentWeeklyOffPattern?: string | null;
  teacherWeeklyOffPattern?: string | null;
}

@Component({
  selector: 'app-holiday-notice-print-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatCheckboxModule,
    MatTooltipModule
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="holiday-print-wrap">
      <!-- Strict AGENTS.md Light-Blue Gradient Header -->
      <div class="modal-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>event_note</mat-icon>
          </div>
          <div class="header-titles">
            <h2 class="modal-title">Official Holiday Calendar Notice (Notice Board Print)</h2>
            <p class="modal-subtitle">
              <strong>{{ instituteName || 'Academic Institution' }}</strong>
              <span> &bull; Synced from Holiday Master &bull; Ready for A4 Notice Board Printout</span>
            </p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="dialogRef.close()" matTooltip="Close" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Dynamic Controls Strip (Reactive Forms) -->
      <form [formGroup]="filterForm" class="print-controls-bar">
        <mat-form-field appearance="outline" class="ctrl-field" subscriptSizing="dynamic">
          <mat-label>Calendar Year</mat-label>
          <mat-select formControlName="year">
            @for (yr of data.availableYears; track yr) {
              <mat-option [value]="yr">{{ yr }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="ctrl-field type-field" subscriptSizing="dynamic">
          <mat-label>Holiday Category</mat-label>
          <mat-select formControlName="holidayType">
            <mat-option value="ALL">All Categories ({{ totalCountForYear }})</mat-option>
            @for (t of availableTypes; track t) {
              <mat-option [value]="t">{{ t }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="ctrl-field lang-field" subscriptSizing="dynamic">
          <mat-label>Notice Format</mat-label>
          <mat-select formControlName="languageMode">
            <mat-option value="bi">Bilingual (English + हिंदी)</mat-option>
            <mat-option value="en">English Formal</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-checkbox formControlName="includeWeeklyOff" color="primary" class="weekly-chk">
          Show Weekly Off Policy
        </mat-checkbox>

        <div class="ctrl-actions">
          <button type="button" color="primary" matButton="filled" class="action-btn secondary-pill"
            (click)="publishAsNotice()" [disabled]="filteredHolidays.length === 0"
            matTooltip="Create a digital Circular / WhatsApp broadcast from this list">
            <mat-icon>campaign</mat-icon>
            <span>Publish Circular</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn"
            (click)="printSheet()" [disabled]="filteredHolidays.length === 0">
            <mat-icon>print</mat-icon>
            <span>Print Notice (A4)</span>
          </button>
        </div>
      </form>

      <!-- Printable A4 Preview Sheet -->
      <div class="preview-scroll-area">
        <div class="a4-notice-sheet" id="printable-holiday-notice">
          <!-- Letterhead Header -->
          <div class="sheet-letterhead">
            <div class="crest-wrap">
              @if (instituteLogo) {
                <img [src]="instituteLogo" class="crest-img" alt="Institute Logo" />
              } @else {
                <div class="crest-monogram">{{ instituteInitials }}</div>
              }
            </div>
            <div class="inst-meta">
              <h1 class="inst-title">{{ instituteName }}</h1>
              @if (campusScopeTag) {
                <p class="inst-scope">{{ campusScopeTag }}</p>
              }
              @if (branchAddress) {
                <p class="inst-addr">{{ branchAddress }}</p>
              }
              @if (contactInfo) {
                <p class="inst-contact">{{ contactInfo }}</p>
              }
            </div>
          </div>

          <div class="letterhead-rule"></div>

          <!-- Reference & Date -->
          <div class="ref-meta-row">
            <span>Ref No: <strong>HOL-CAL-{{ selectedYear }}</strong></span>
            <span>Issued On: <strong>{{ issuedDateLabel }}</strong></span>
          </div>

          <!-- Notice Heading -->
          <div class="notice-heading-banner">
            <span class="heading-pill">
              {{ isBilingual ? 'OFFICIAL HOLIDAY SCHEDULE / आधिकारिक अवकाश तालिका — ' + selectedYear : 'OFFICIAL HOLIDAY CALENDAR NOTICE — YEAR ' + selectedYear }}
            </span>
          </div>

          <p class="intro-para">
            @if (isBilingual) {
              All Students, Parents, Teaching Faculty, and Staff Members are hereby informed that the institution will observe the following scheduled Holidays during the calendar year <strong>{{ selectedYear }}</strong>.
              <br />
              <span class="hi-sub">सभी छात्र-छात्राओं, अभिभावकों एवं शिक्षकगणों को सूचित किया जाता है कि वर्ष <strong>{{ selectedYear }}</strong> में निम्नलिखित तिथियों को विद्यालय / संस्थान में अवकाश रहेगा।</span>
            } @else {
              All Students, Parents, Teaching Faculty, and Staff Members are hereby notified of the official declared Holidays for the calendar year <strong>{{ selectedYear }}</strong> as approved by the institution administration.
            }
          </p>

          <!-- Holiday Schedule Table -->
          @if (filteredHolidays.length > 0) {
            <table class="holiday-board-table">
              <thead>
                <tr>
                  <th style="width: 44px; text-align: center;">S.No</th>
                  <th style="width: 195px;">Date &amp; Day</th>
                  <th>Holiday / Occasion</th>
                  <th style="width: 118px;">Category</th>
                  <th style="width: 72px; text-align: center;">Days</th>
                </tr>
              </thead>
              <tbody>
                @for (h of filteredHolidays; track h.id; let idx = $index) {
                  <tr>
                    <td style="text-align: center; font-weight: 700;">{{ idx + 1 }}</td>
                    <td class="date-cell">
                      <strong>{{ formatDateRange(h) }}</strong>
                      <span class="day-chip">{{ formatDayRange(h) }}</span>
                    </td>
                    <td>
                      <div class="hol-title">{{ h.title }}</div>
                      @if (h.description) {
                        <div class="hol-desc">{{ h.description }}</div>
                      }
                    </td>
                    <td>
                      <span class="cat-badge">{{ h.holidayType || 'Holiday' }}</span>
                    </td>
                    <td style="text-align: center; font-weight: 700;">{{ getDurationDays(h) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <div class="sheet-empty-box">
              No active holidays declared in Holiday Master for {{ selectedYear }}.
            </div>
          }

          <!-- Dynamic Weekly Off Notice Note -->
          @if (filterForm.get('includeWeeklyOff')?.value) {
            <div class="weekly-off-note-box">
              <div class="note-icon"><mat-icon>event_repeat</mat-icon></div>
              <div class="note-body">
                <strong>Weekly Off Schedule (साप्ताहिक अवकाश नियम):</strong>
                <span>{{ weeklyOffSummaryText }}</span>
              </div>
            </div>
          }

          <!-- Footer Seal & Authorized Signatory -->
          <div class="sheet-footer">
            <div class="footer-note">
              <span>Displayed on Campus Notice Board</span>
              <span class="generated-ts">Generated: {{ issuedTimestampLabel }}</span>
            </div>

            <div class="signatory-cluster">
              @if (officialSealUrl) {
                <div class="seal-box">
                  <img [src]="officialSealUrl" class="seal-img" alt="Official Seal" />
                </div>
              }
              <div class="sig-box">
                @if (digitalSignatureUrl) {
                  <img [src]="digitalSignatureUrl" class="sig-img" alt="Authorized Signature" />
                } @else {
                  <div class="sig-spacer"></div>
                }
                <div class="sig-line"></div>
                <div class="sig-name">{{ signatoryName }}</div>
                <div class="sig-role">{{ signatoryTitle }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .holiday-print-wrap {
      display: flex;
      flex-direction: column;
      max-height: 90vh;
      background: #ffffff;
      border-radius: 14px;
      overflow: hidden;
    }

    /* Strict AGENTS.md Light-Blue Gradient Header */
    .modal-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-shrink: 0;
    }
    .header-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .header-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .header-titles { min-width: 0; }
    .modal-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
    .modal-subtitle { margin: 3px 0 0; font-size: 0.78rem; color: #3b82f6; line-height: 1.3; }
    .modal-subtitle strong { color: #1e40af; }
    .close-btn { color: #64748b; flex-shrink: 0; }
    .close-btn:hover { color: #1e293b; }

    /* Controls Bar */
    .print-controls-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 22px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      flex-shrink: 0;
    }
    .ctrl-field { width: 125px; }
    .type-field { width: 185px; }
    .lang-field { width: 185px; }
    .weekly-chk { font-size: 0.8rem; font-weight: 600; color: #334155; }
    .ctrl-actions {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      padding: 0 18px !important;
      height: 38px !important;
    }
    .secondary-pill {
      --mdc-filled-button-container-color: #0f766e !important;
    }

    /* Scrollable A4 Preview Stage */
    .preview-scroll-area {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 20px;
      background: #e2e8f0;
      display: flex;
      justify-content: center;
      scrollbar-width: thin;
      scrollbar-color: #94a3b8 transparent;
    }
    .a4-notice-sheet {
      width: 100%;
      max-width: 760px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 28px 34px;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12);
      color: #0f172a;
      box-sizing: border-box;
      height: fit-content;
    }

    .sheet-letterhead {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 12px;
    }
    .crest-wrap { flex-shrink: 0; }
    .crest-img {
      width: 68px;
      height: 68px;
      object-fit: contain;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      padding: 3px;
      background: #ffffff;
    }
    .crest-monogram {
      width: 64px;
      height: 64px;
      border-radius: 12px;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
      color: #ffffff;
      font-size: 22px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      letter-spacing: 1px;
    }
    .inst-meta { flex: 1; text-align: center; min-width: 0; }
    .inst-title { margin: 0; font-size: 22px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; letter-spacing: 0.4px; }
    .inst-scope { margin: 3px 0 0; font-size: 11.5px; font-weight: 700; color: #2563eb; text-transform: uppercase; letter-spacing: 0.6px; }
    .inst-addr { margin: 3px 0 0; font-size: 12px; color: #475569; }
    .inst-contact { margin: 2px 0 0; font-size: 11.5px; color: #64748b; }

    .letterhead-rule {
      height: 3px;
      background: linear-gradient(90deg, #1e3a8a, #2563eb, #1e3a8a);
      border-radius: 2px;
      margin-bottom: 12px;
    }

    .ref-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12.5px;
      color: #334155;
      margin-bottom: 14px;
    }
    .notice-heading-banner { text-align: center; margin-bottom: 12px; }
    .heading-pill {
      display: inline-block;
      background: #eff6ff;
      border: 1.5px solid #2563eb;
      color: #1e3a8a;
      font-size: 13.5px;
      font-weight: 800;
      padding: 6px 20px;
      border-radius: 6px;
      letter-spacing: 0.4px;
    }

    .intro-para {
      font-size: 13px;
      line-height: 1.55;
      color: #1e293b;
      margin: 0 0 14px;
      text-align: justify;
    }
    .hi-sub { display: inline-block; margin-top: 4px; color: #334155; font-weight: 500; }

    .holiday-board-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      font-size: 12.5px;
    }
    .holiday-board-table th {
      background: #1e3a8a;
      color: #ffffff;
      font-weight: 700;
      padding: 8px 10px;
      text-align: left;
      border: 1px solid #1e3a8a;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .holiday-board-table td {
      padding: 8px 10px;
      border: 1px solid #cbd5e1;
      vertical-align: middle;
    }
    .holiday-board-table tbody tr:nth-child(even) { background: #f8fafc; }
    .date-cell strong { display: block; color: #0f172a; font-size: 12.5px; }
    .day-chip {
      display: inline-block;
      margin-top: 2px;
      font-size: 10.5px;
      font-weight: 700;
      color: #1d4ed8;
      background: #eff6ff;
      padding: 1px 6px;
      border-radius: 4px;
    }
    .hol-title { font-weight: 700; color: #0f172a; font-size: 13px; }
    .hol-desc { font-size: 11px; color: #64748b; margin-top: 2px; }
    .cat-badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      color: #9a3412;
      background: #ffedd5;
      border: 1px solid #fed7aa;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .sheet-empty-box {
      padding: 24px;
      text-align: center;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      color: #64748b;
      margin-bottom: 14px;
    }

    .weekly-off-note-box {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #fefce8;
      border: 1px solid #fde047;
      border-left: 4px solid #ca8a04;
      border-radius: 6px;
      padding: 9px 12px;
      margin-bottom: 18px;
      font-size: 12px;
      color: #713f12;
    }
    .note-icon mat-icon { font-size: 18px; width: 18px; height: 18px; color: #ca8a04; }
    .note-body { display: flex; flex-direction: column; gap: 2px; }

    .sheet-footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      padding-top: 12px;
      border-top: 1px dashed #cbd5e1;
    }
    .footer-note {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 10.5px;
      color: #64748b;
    }
    .signatory-cluster {
      display: flex;
      align-items: flex-end;
      gap: 16px;
    }
    .seal-img { width: 74px; height: 74px; object-fit: contain; opacity: 0.9; }
    .sig-box { text-align: center; min-width: 150px; }
    .sig-img { max-height: 44px; max-width: 140px; object-fit: contain; margin-bottom: 2px; }
    .sig-spacer { height: 34px; }
    .sig-line { border-top: 1.5px solid #334155; margin-bottom: 4px; }
    .sig-name { font-size: 12px; font-weight: 800; color: #0f172a; }
    .sig-role { font-size: 10px; font-weight: 700; color: #475569; letter-spacing: 0.4px; }

    @media (max-width: 768px) {
      .print-controls-bar { padding: 12px 14px; }
      .ctrl-field, .type-field, .lang-field { width: 100%; }
      .ctrl-actions { width: 100%; margin-left: 0; }
      .preview-scroll-area { padding: 10px; }
      .a4-notice-sheet { padding: 16px; }
      .sheet-letterhead { flex-direction: column; text-align: center; }
    }
  `]
})
export class HolidayNoticePrintDialogComponent implements OnInit {
  filterForm: FormGroup;
  instituteName = '';
  branchAddress = '';
  contactInfo = '';
  instituteLogo: string | null = null;
  officialSealUrl: string | null = null;
  digitalSignatureUrl: string | null = null;
  signatoryName = '';
  signatoryTitle = '';
  hasSchoolModule = true;
  hasCoachingModule = false;

  constructor(
    public dialogRef: MatDialogRef<HolidayNoticePrintDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: HolidayNoticePrintDialogData,
    private fb: FormBuilder,
    private authService: AuthService,
    private tenantService: TenantService
  ) {
    this.filterForm = this.fb.group({
      year: [data.initialYear || new Date().getFullYear()],
      holidayType: ['ALL'],
      languageMode: ['bi'],
      includeWeeklyOff: [true]
    });
    this.initTenantIdentity();
  }

  ngOnInit(): void {
    this.tenantService.getCurrentTenant().subscribe({
      next: t => {
        if (!t) return;
        if (t.name) this.instituteName = t.name;
        if (t.profilePhoto) this.instituteLogo = this.authService.resolveLogoUrl(t.profilePhoto);
        if (t.officialSeal) this.officialSealUrl = this.authService.resolveLogoUrl(t.officialSeal);
        if (t.digitalSignature) this.digitalSignatureUrl = this.authService.resolveLogoUrl(t.digitalSignature);
        if (t.hasSchoolModule !== undefined) this.hasSchoolModule = t.hasSchoolModule;
        if (t.hasCoachingModule !== undefined) this.hasCoachingModule = t.hasCoachingModule;
        if (!this.branchAddress) {
          const parts = [t.address, t.city, t.state ? (t.pincode ? `${t.state} - ${t.pincode}` : t.state) : t.pincode].filter(Boolean);
          if (parts.length > 0) this.branchAddress = parts.join(', ');
        }
        const contacts = [t.contactPhone, t.email].filter(Boolean);
        if (contacts.length > 0) this.contactInfo = contacts.join(' • ');
      },
      error: () => {}
    });
  }

  private initTenantIdentity(): void {
    this.instituteName = this.authService.getInstituteName() || this.authService.currentUser()?.instituteName || '';
    this.instituteLogo = this.authService.getInstituteLogoUrl();
    this.officialSealUrl = this.authService.getOfficialSealUrl();
    this.digitalSignatureUrl = this.authService.getDigitalSignatureUrl();
    this.hasSchoolModule = this.authService.hasSchoolModule();
    this.hasCoachingModule = this.authService.hasCoachingModule();

    const user = this.authService.currentUser();
    this.signatoryName = user?.fullName || 'Authorized Signatory';
    const role = (user?.role || '').toLowerCase();
    if (role.includes('principal')) {
      this.signatoryTitle = 'PRINCIPAL';
    } else if (role.includes('admin') || role.includes('owner') || role.includes('superadmin')) {
      this.signatoryTitle = 'DIRECTOR & ADMINISTRATOR';
    } else if (role.includes('teacher') || role.includes('faculty')) {
      this.signatoryTitle = 'ACADEMIC INCHARGE';
    } else {
      this.signatoryTitle = 'AUTHORIZED SIGNATORY';
    }

    const activeBranchId = this.authService.selectedBranchId() || user?.branchId;
    const branch = user?.branches?.find(b => b.id === activeBranchId);
    if (branch) {
      const parts = [branch.address, branch.city, branch.state ? (branch.pincode ? `${branch.state} - ${branch.pincode}` : branch.state) : branch.pincode].filter(Boolean);
      if (parts.length > 0) {
        this.branchAddress = parts.join(', ');
      } else if (branch.name) {
        this.branchAddress = branch.name;
      }
    }
  }

  get instituteInitials(): string {
    const words = (this.instituteName || 'IN').trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return (words[0] || 'IN').slice(0, 2).toUpperCase();
  }

  get campusScopeTag(): string {
    if (this.hasSchoolModule && this.hasCoachingModule) return 'School & Coaching Integrated Campus';
    if (this.hasCoachingModule && !this.hasSchoolModule) return 'Coaching & Academic Center';
    if (this.hasSchoolModule && !this.hasCoachingModule) return 'Academic School Campus';
    return '';
  }

  get selectedYear(): number {
    return Number(this.filterForm.get('year')?.value) || new Date().getFullYear();
  }

  get isBilingual(): boolean {
    return this.filterForm.get('languageMode')?.value === 'bi';
  }

  get holidaysForYear(): SyncedHolidayItem[] {
    const yr = this.selectedYear;
    return (this.data.holidays || [])
      .filter(h => {
        const sYr = new Date(h.startDate).getFullYear();
        const eYr = new Date(h.endDate).getFullYear();
        return sYr === yr || eYr === yr;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }

  get totalCountForYear(): number {
    return this.holidaysForYear.length;
  }

  get availableTypes(): string[] {
    const set = new Set<string>();
    for (const h of this.holidaysForYear) {
      if (h.holidayType?.trim()) set.add(h.holidayType.trim());
    }
    return Array.from(set).sort();
  }

  get filteredHolidays(): SyncedHolidayItem[] {
    const type = this.filterForm.get('holidayType')?.value || 'ALL';
    if (type === 'ALL') return this.holidaysForYear;
    return this.holidaysForYear.filter(h => (h.holidayType || '').trim() === type);
  }

  get weeklyOffSummaryText(): string {
    const stuLabel = getWeeklyOffShortLabel(this.data.studentWeeklyOffPattern);
    const facLabel = getWeeklyOffShortLabel(this.data.teacherWeeklyOffPattern);
    if (!this.data.teacherWeeklyOffPattern || this.data.studentWeeklyOffPattern === this.data.teacherWeeklyOffPattern) {
      return `Classes & Campus Schedule — ${stuLabel}`;
    }
    return `Students: ${stuLabel} | Faculty & Staff: ${facLabel}`;
  }

  get issuedDateLabel(): string {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
  }

  get issuedTimestampLabel(): string {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date()) + ' IST';
  }

  formatDateRange(h: SyncedHolidayItem): string {
    const s = h.startDate.slice(0, 10);
    const e = h.endDate.slice(0, 10);
    const fmt = (iso: string) => new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${iso}T00:00:00`));
    return s === e ? fmt(s) : `${fmt(s)} – ${fmt(e)}`;
  }

  formatDayRange(h: SyncedHolidayItem): string {
    const s = h.startDate.slice(0, 10);
    const e = h.endDate.slice(0, 10);
    const fmtDay = (iso: string) => new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long'
    }).format(new Date(`${iso}T00:00:00`));
    return s === e ? fmtDay(s) : `${fmtDay(s)} to ${fmtDay(e)}`;
  }

  getDurationDays(h: SyncedHolidayItem): number {
    const s = new Date(`${h.startDate.slice(0, 10)}T00:00:00`).getTime();
    const e = new Date(`${h.endDate.slice(0, 10)}T00:00:00`).getTime();
    return Math.max(1, Math.round((e - s) / 86400000) + 1);
  }

  publishAsNotice(): void {
    this.dialogRef.close({
      createCircular: true,
      year: this.selectedYear,
      holidays: this.filteredHolidays,
      weeklyOffText: this.weeklyOffSummaryText
    });
  }

  printSheet(): void {
    const el = document.getElementById('printable-holiday-notice');
    if (!el) return;
    const win = window.open('', '_blank', 'width=900,height=980');
    if (!win) return;

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Official Holiday Calendar Notice ${this.selectedYear} - ${this.instituteName}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm 12mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { margin: 0; padding: 0; background: #fff; font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; }
            .a4-notice-sheet { width: 100%; max-width: 760px; margin: 0 auto; padding: 4px; }
            .sheet-letterhead { display: flex; align-items: center; gap: 16px; margin-bottom: 10px; }
            .crest-img { width: 68px; height: 68px; object-fit: contain; border-radius: 10px; border: 1px solid #e2e8f0; padding: 3px; }
            .crest-monogram { width: 64px; height: 64px; border-radius: 12px; background: #1e3a8a; color: #fff; font-size: 22px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
            .inst-meta { flex: 1; text-align: center; }
            .inst-title { margin: 0; font-size: 22px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; }
            .inst-scope { margin: 3px 0 0; font-size: 11px; font-weight: 700; color: #2563eb; text-transform: uppercase; }
            .inst-addr { margin: 3px 0 0; font-size: 12px; color: #475569; }
            .inst-contact { margin: 2px 0 0; font-size: 11px; color: #64748b; }
            .letterhead-rule { height: 3px; background: linear-gradient(90deg, #1e3a8a, #2563eb, #1e3a8a); margin-bottom: 12px; }
            .ref-meta-row { display: flex; justify-content: space-between; font-size: 12px; color: #334155; margin-bottom: 12px; }
            .notice-heading-banner { text-align: center; margin-bottom: 12px; }
            .heading-pill { display: inline-block; background: #eff6ff; border: 1.5px solid #2563eb; color: #1e3a8a; font-size: 13px; font-weight: 800; padding: 6px 18px; border-radius: 6px; }
            .intro-para { font-size: 12.5px; line-height: 1.55; margin: 0 0 12px; text-align: justify; }
            .hi-sub { display: inline-block; margin-top: 3px; color: #334155; }
            .holiday-board-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; }
            .holiday-board-table th { background: #1e3a8a; color: #fff; font-weight: 700; padding: 7px 9px; text-align: left; border: 1px solid #1e3a8a; font-size: 11px; text-transform: uppercase; }
            .holiday-board-table td { padding: 7px 9px; border: 1px solid #cbd5e1; vertical-align: middle; }
            .holiday-board-table tr { break-inside: avoid; page-break-inside: avoid; }
            .holiday-board-table tbody tr:nth-child(even) { background: #f8fafc; }
            .date-cell strong { display: block; font-size: 12px; }
            .day-chip { display: inline-block; margin-top: 2px; font-size: 10px; font-weight: 700; color: #1d4ed8; background: #eff6ff; padding: 1px 6px; border-radius: 4px; }
            .hol-title { font-weight: 700; font-size: 12.5px; }
            .hol-desc { font-size: 10.5px; color: #64748b; margin-top: 2px; }
            .cat-badge { font-size: 10.5px; font-weight: 700; color: #9a3412; background: #ffedd5; border: 1px solid #fed7aa; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
            .weekly-off-note-box { display: flex; align-items: center; gap: 8px; background: #fefce8; border: 1px solid #fde047; border-left: 4px solid #ca8a04; border-radius: 6px; padding: 8px 12px; margin-bottom: 16px; font-size: 11.5px; color: #713f12; break-inside: avoid; }
            .note-icon { display: none; }
            .note-body { display: flex; flex-direction: column; gap: 2px; }
            .sheet-footer { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; padding-top: 12px; border-top: 1px dashed #cbd5e1; break-inside: avoid; }
            .footer-note { display: flex; flex-direction: column; gap: 2px; font-size: 10px; color: #64748b; }
            .signatory-cluster { display: flex; align-items: flex-end; gap: 16px; }
            .seal-img { width: 72px; height: 72px; object-fit: contain; }
            .sig-box { text-align: center; min-width: 145px; }
            .sig-img { max-height: 42px; max-width: 135px; object-fit: contain; margin-bottom: 2px; }
            .sig-spacer { height: 32px; }
            .sig-line { border-top: 1.5px solid #334155; margin-bottom: 4px; }
            .sig-name { font-size: 12px; font-weight: 800; color: #0f172a; }
            .sig-role { font-size: 10px; font-weight: 700; color: #475569; }
          </style>
        </head>
        <body>
          ${el.outerHTML}
          <script>
            (function() {
              var imgs = Array.prototype.slice.call(document.images || []);
              var pending = imgs.filter(function(i) { return !i.complete; }).length;
              var done = false;
              function go() {
                if (done) return;
                done = true;
                setTimeout(function() { window.print(); window.close(); }, 250);
              }
              if (pending === 0) {
                window.addEventListener('load', go);
                setTimeout(go, 400);
              } else {
                imgs.forEach(function(img) {
                  if (!img.complete) {
                    img.addEventListener('load', function() { if (--pending <= 0) go(); });
                    img.addEventListener('error', function() { if (--pending <= 0) go(); });
                  }
                });
                setTimeout(go, 2500);
              }
            })();
          </script>
        </body>
      </html>
    `);
    win.document.close();
  }
}
