import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Inject,
  OnDestroy,
  OnInit,
  Optional
} from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import {
  EventsService,
  ExecutiveCalendarItem,
  ExecutiveCalendarResponse
} from '../../core/services/events.service';

interface FullCalCell {
  day: number | null;
  dateStr: string | null;
  isSunday: boolean;
  isToday: boolean;
  items: ExecutiveCalendarItem[];
  visibleItems: ExecutiveCalendarItem[];
  overflowCount: number;
  hasHoliday: boolean;
  collectionAmt: number;
}

export interface ExecutiveCalendarDialogData {
  branchId?: string | null;
  campusLabel?: string;
}

export type CalendarFilterCategory = 'all' | 'Holiday' | 'Event' | 'Academic' | 'Birthday' | 'Collection' | 'GoogleCalendar';

@Component({
  selector: 'app-executive-calendar-popover',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatTooltipModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ecp-fullscreen-shell">
      <!-- Strictly compliant Light-Blue Gradient Header (AGENTS.md) -->
      <div class="ecp-header">
        <div class="ecp-title-wrap">
          <div class="ecp-icon-box">
            <mat-icon>calendar_month</mat-icon>
          </div>
          <div class="ecp-title-meta">
            <h2>{{ authService.getInstituteName() }} &bull; Executive Google Calendar</h2>
            <p>
              @if (campusLabel) { <strong>{{ campusLabel }}</strong> &bull; }
              <span class="ist-clock">{{ istLiveClock }}</span> &bull;
              Holidays, Events, PTM, Exams, Birthdays &amp; Live Google Calendar Sync
            </p>
          </div>
        </div>

        <div class="ecp-header-controls">
          <div class="month-nav-group">
            <button type="button" class="nav-arrow-btn" [disabled]="loading" matTooltip="Previous Month" (click)="shiftMonth(-1)">
              <mat-icon>chevron_left</mat-icon>
            </button>
            <span class="month-badge">{{ monthTitle }}</span>
            <button type="button" class="nav-arrow-btn" [disabled]="loading" matTooltip="Next Month" (click)="shiftMonth(1)">
              <mat-icon>chevron_right</mat-icon>
            </button>
            <button type="button" class="mini-pill-btn" [disabled]="loading" (click)="jumpToToday()">Today</button>
          </div>

          @if (data?.isGoogleCalendarConnected) {
            <span class="gcal-status ok" matTooltip="2-Way Google Calendar OAuth Connected">
              <mat-icon>cloud_done</mat-icon> GCal Connected
            </span>
          } @else {
            <a class="gcal-status setup" routerLink="/fees/yearly-collection" (click)="closeDialog()">
              <mat-icon>add_to_queue</mat-icon> Connect GCal
            </a>
          }

          <button type="button" color="primary" matButton="filled" class="action-btn hdr-btn" [disabled]="loading || syncing" (click)="syncMonthToGoogle()">
            <mat-icon>cloud_sync</mat-icon>
            <span>Sync Month to GCal</span>
          </button>

          <button type="button" mat-icon-button class="close-btn" matTooltip="Close Full Calendar (Esc)" (click)="closeDialog()">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <!-- Interactive Filter & Quick Actions Toolbar -->
      <div class="ecp-toolbar">
        <div class="ecp-filter-chips">
          <button type="button" class="f-chip" [class.active]="activeFilter === 'all'" (click)="setFilter('all')">
            All ({{ filteredCount('all') }})
          </button>
          <button type="button" class="f-chip" [class.active]="activeFilter === 'Holiday'" (click)="setFilter('Holiday')">
            <i class="dot hol"></i> Holidays ({{ data?.holidayCount || 0 }})
          </button>
          <button type="button" class="f-chip" [class.active]="activeFilter === 'Event'" (click)="setFilter('Event')">
            <i class="dot evt"></i> Events ({{ data?.eventCount || 0 }})
          </button>
          <button type="button" class="f-chip" [class.active]="activeFilter === 'Academic'" (click)="setFilter('Academic')">
            <i class="dot acad"></i> PTM &amp; Exams ({{ data?.examPtmCount || 0 }})
          </button>
          <button type="button" class="f-chip" [class.active]="activeFilter === 'Birthday'" (click)="setFilter('Birthday')">
            <i class="dot bday"></i> Birthdays ({{ data?.birthdayCount || 0 }})
          </button>
          @if ((data?.monthCollectionTotal || 0) > 0) {
            <button type="button" class="f-chip" [class.active]="activeFilter === 'Collection'" (click)="setFilter('Collection')">
              <i class="dot col"></i> Fee: ₹{{ data?.monthCollectionTotal | number:'1.0-0' }}
            </button>
          }
          @if ((data?.googleEventCount || 0) > 0) {
            <button type="button" class="f-chip" [class.active]="activeFilter === 'GoogleCalendar'" (click)="setFilter('GoogleCalendar')">
              <i class="dot gcal"></i> GCal Live ({{ data?.googleEventCount || 0 }})
            </button>
          }
        </div>

        <div class="ecp-toolbar-actions">
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="toggleQuickHolidayForm()">
            <mat-icon>{{ showQuickHolidayForm ? 'close' : 'event_busy' }}</mat-icon>
            <span>{{ showQuickHolidayForm ? 'Close Holiday Form' : '+ Quick Holiday' }}</span>
          </button>
          <a color="primary" matButton="filled" class="action-btn" routerLink="/holidays" (click)="closeDialog()">
            <mat-icon>celebration</mat-icon>
            <span>Full Holiday Manager</span>
          </a>
        </div>
      </div>

      <!-- Full-Screen Two-Column Workspace with Single Prominent Loader Overlay -->
      <div class="ecp-stage">
        <div class="ecp-workspace">
        <!-- Left 7-Column Google Calendar Grid -->
        <div class="ecp-calendar-pane">
          <div class="ecp-weekdays">
            <div class="sun">SUNDAY</div>
            <div>MONDAY</div>
            <div>TUESDAY</div>
            <div>WEDNESDAY</div>
            <div>THURSDAY</div>
            <div>FRIDAY</div>
            <div>SATURDAY</div>
          </div>

          <div class="ecp-grid" [style.--week-rows]="weekRowsCount">
            @for (cell of cells; track $index) {
              <div
                class="ecp-cell"
                [class.empty]="!cell.day"
                [class.sun]="cell.isSunday && !!cell.day"
                [class.holiday]="cell.hasHoliday"
                [class.today]="cell.isToday"
                [class.selected]="!!cell.dateStr && cell.dateStr === selectedDateStr"
                (click)="cell.dateStr && selectDate(cell.dateStr)">
                @if (cell.day) {
                  <div class="cell-head">
                    <span class="cell-day-num" [class.today-badge]="cell.isToday">{{ cell.day }}</span>
                    @if (cell.collectionAmt > 0) {
                      <span class="cell-fee-pill">₹{{ compactAmt(cell.collectionAmt) }}</span>
                    }
                  </div>

                  <div class="cell-events">
                    @for (ev of cell.visibleItems; track $index) {
                      <div
                        class="cell-ev-bar"
                        [attr.data-type]="ev.type"
                        [matTooltip]="ev.title + (ev.subtitle ? ' • ' + ev.subtitle : '')">
                        <span class="cev-dot" [style.background]="ev.badgeColor || '#2563eb'"></span>
                        <span class="cev-txt">{{ ev.title }}</span>
                      </div>
                    }
                    @if (cell.overflowCount > 0) {
                      <div class="cell-more-pill">+{{ cell.overflowCount }} more</div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <!-- Right Inspector: Selected Day Agenda + Quick Declare Holiday -->
        <aside class="ecp-inspector">
          <div class="insp-date-card">
            <div class="insp-date-main">
              <div class="insp-day-big">{{ selectedDayNumber }}</div>
              <div>
                <h3>{{ selectedDateDisplay }}</h3>
                <span class="day-status-pill" [class.hol]="selectedHasHoliday" [class.sun]="selectedIsSunday && !selectedHasHoliday">
                  {{ selectedHasHoliday ? '🔴 Declared Holiday' : (selectedIsSunday ? '🟠 Sunday Weekly Off' : '🟢 Campus Working Day') }}
                </span>
              </div>
            </div>
            <button type="button" color="primary" matButton="filled" class="action-btn gcal-add-btn" (click)="openDayInGoogleCalendar()">
              <mat-icon>open_in_new</mat-icon>
              <span>Add Event in Google</span>
            </button>
          </div>

          @if (showQuickHolidayForm) {
            <form [formGroup]="holidayForm" (ngSubmit)="saveQuickHoliday()" class="quick-hol-box" autocomplete="off">
              <div class="qhb-title">Declare Instant Holiday (Live on Calendar)</div>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Holiday Title *</mat-label>
                <input matInput formControlName="title" placeholder="e.g. Republic Day, Makar Sankranti" />
              </mat-form-field>
              <div class="qhb-row">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Category</mat-label>
                  <mat-select formControlName="holidayType">
                    <mat-option value="National Holiday">National Holiday</mat-option>
                    <mat-option value="Festival Holiday">Festival Holiday</mat-option>
                    <mat-option value="Academic Recess">Academic Recess</mat-option>
                    <mat-option value="Institutional Holiday">Institutional Holiday</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>End Date</mat-label>
                  <input matInput type="date" formControlName="endDate" />
                </mat-form-field>
              </div>
              <button type="submit" color="primary" matButton="filled" class="action-btn qhb-save" [disabled]="savingHoliday || holidayForm.invalid">
                <mat-icon>check_circle</mat-icon>
                <span>{{ savingHoliday ? 'Saving...' : 'Declare Holiday' }}</span>
              </button>
            </form>
          }

          <div class="insp-section-title">
            <span>Day Agenda &amp; Activities ({{ selectedDayItems.length }})</span>
          </div>

          <div class="agenda-list">
            @if (selectedDayItems.length > 0) {
              @for (it of selectedDayItems; track $index) {
                <div class="ag-card">
                  <div class="ag-bar" [style.background]="it.badgeColor || '#2563eb'"></div>
                  <div class="ag-content">
                    <div class="ag-row1">
                      <strong>{{ it.title }}</strong>
                      <span class="ag-type-tag">{{ it.type }}</span>
                    </div>
                    @if (it.subtitle) {
                      <div class="ag-sub">{{ it.subtitle }}</div>
                    }
                    <div class="ag-meta">
                      @if (it.timeLabel) {
                        <span><mat-icon>schedule</mat-icon> {{ it.timeLabel }}</span>
                      }
                      @if (it.venueOrRef) {
                        <span><mat-icon>location_on</mat-icon> {{ it.venueOrRef }}</span>
                      }
                    </div>
                    @if (it.description) {
                      <div class="ag-desc">{{ it.description }}</div>
                    }
                    @if (it.type === 'Birthday') {
                      <button type="button" class="wa-wish-mini" (click)="sendWhatsAppWish(it)">
                        <mat-icon>chat</mat-icon> Wish on WhatsApp
                      </button>
                    }
                  </div>
                </div>
              }
            } @else {
              <div class="ag-empty">
                <mat-icon>event_available</mat-icon>
                <p>No holidays, events, or exams scheduled on {{ selectedDateDisplay }}.</p>
              </div>
            }
          </div>
        </aside>
        </div>

        @if (loading || syncing || savingHoliday) {
          <div class="ecp-loader-overlay" role="status" aria-live="polite">
            <div class="ecp-loader-card">
              <mat-spinner diameter="42"></mat-spinner>
              <div class="ecp-loader-text">
                <strong>{{ loaderTitle }}</strong>
                <span>{{ loaderSubtitle }}</span>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    @keyframes ecpFadeIn {
      from { opacity: 0; transform: scale(0.975); }
      to { opacity: 1; transform: scale(1); }
    }

    .ecp-fullscreen-shell {
      width: 100%;
      height: 100%;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: ecpFadeIn 220ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .ecp-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 12px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .ecp-title-wrap { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .ecp-icon-box {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .ecp-title-meta {
      min-width: 0;
      h2 { margin: 0; font-size: 1.08rem; font-weight: 800; color: #1e3a8a; }
      p { margin: 2px 0 0; font-size: 0.76rem; color: #3b82f6; strong { color: #1e40af; } }
    }
    .ist-clock { font-weight: 800; color: #0f172a; }

    .ecp-header-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .month-nav-group {
      display: inline-flex; align-items: center; gap: 4px; background: #ffffff; border: 1px solid #bfdbfe;
      border-radius: 999px; padding: 3px 8px 3px 5px;
    }
    .nav-arrow-btn {
      width: 28px; height: 28px; border-radius: 50%; border: none; background: #eff6ff; color: #1e3a8a;
      display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &:hover { background: #dbeafe; }
    }
    .month-badge { font-size: 0.85rem; font-weight: 800; color: #1e3a8a; min-width: 112px; text-align: center; }
    .mini-pill-btn {
      border: 1px solid #93c5fd; background: #eff6ff; color: #1e40af; border-radius: 999px;
      padding: 4px 10px; font-size: 0.72rem; font-weight: 700; cursor: pointer;
      &:hover { background: #dbeafe; }
    }
    .gcal-status {
      display: inline-flex; align-items: center; gap: 4px; padding: 5px 11px; border-radius: 999px;
      font-size: 0.73rem; font-weight: 700; text-decoration: none;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
      &.ok { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
      &.setup { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
    }
    .hdr-btn { height: 34px !important; }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }

    .ecp-toolbar {
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
      padding: 8px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; flex-shrink: 0;
    }
    .ecp-filter-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .ecp-toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .f-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px; border-radius: 999px;
      border: 1px solid #cbd5e1; background: #ffffff; color: #334155; font-size: 0.74rem; font-weight: 700; cursor: pointer;
      transition: all 140ms ease;
      &:hover { background: #f1f5f9; }
      &.active { background: #1e3a8a; border-color: #1e3a8a; color: #ffffff; .dot { border: 1px solid #ffffff; } }
    }
    .dot {
      width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0;
      &.hol { background: #ef4444; }
      &.evt { background: #7c3aed; }
      &.acad { background: #2563eb; }
      &.bday { background: #f59e0b; }
      &.col { background: #059669; }
      &.gcal { background: #0d9488; }
    }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; font-size: 0.76rem !important; height: 34px !important; }

    .ecp-stage {
      position: relative;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    @keyframes ecpLoaderFade {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .ecp-loader-overlay {
      position: absolute;
      inset: 0;
      z-index: 40;
      background: rgba(248, 250, 252, 0.76);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      pointer-events: all;
      animation: ecpLoaderFade 160ms ease-out;
    }
    .ecp-loader-card {
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 16px;
      padding: 22px 28px;
      box-shadow: 0 18px 40px -10px rgba(30, 58, 138, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      text-align: center;
      max-width: 360px;
    }
    .ecp-loader-text {
      display: flex;
      flex-direction: column;
      gap: 4px;
      strong { font-size: 0.94rem; font-weight: 800; color: #1e3a8a; }
      span { font-size: 0.76rem; color: #64748b; }
    }

    .ecp-workspace {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    .ecp-calendar-pane {
      display: flex; flex-direction: column; padding: 10px 14px; min-width: 0; min-height: 0; overflow: hidden;
      border-right: 1px solid #e2e8f0;
    }
    .ecp-weekdays {
      display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; padding-bottom: 6px;
      text-align: center; font-size: 0.72rem; font-weight: 800; color: #64748b; letter-spacing: 0.04em; flex-shrink: 0;
      .sun { color: #dc2626; }
    }
    .ecp-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      grid-template-rows: repeat(var(--week-rows, 5), minmax(0, 1fr));
      gap: 6px;
      flex: 1;
      min-height: 0;
    }
    .ecp-cell {
      border: 1px solid #e2e8f0; border-radius: 10px; padding: 6px; background: #ffffff;
      display: flex; flex-direction: column; gap: 4px; cursor: pointer; min-width: 0; min-height: 0; overflow: hidden;
      transition: border-color 140ms ease, box-shadow 140ms ease, background 140ms ease;
      &:hover:not(.empty) { border-color: #60a5fa; box-shadow: 0 3px 10px rgba(37, 99, 235, 0.12); }
      &.empty { background: #f8fafc; border-color: #f1f5f9; cursor: default; }
      &.sun { background: #fffafb; .cell-day-num { color: #dc2626; } }
      &.holiday { background: #fef2f2; border-color: #fecaca; .cell-day-num { color: #b91c1c; } }
      &.today { box-shadow: inset 0 0 0 2px #2563eb; }
      &.selected { background: #eff6ff; border-color: #2563eb; }
    }
    .cell-head { display: flex; align-items: center; justify-content: space-between; gap: 4px; flex-shrink: 0; }
    .cell-day-num {
      font-size: 0.82rem; font-weight: 800; color: #0f172a; width: 24px; height: 24px;
      display: inline-flex; align-items: center; justify-content: center; border-radius: 50%;
      &.today-badge { background: #2563eb; color: #ffffff !important; }
    }
    .cell-fee-pill {
      font-size: 0.66rem; font-weight: 800; background: #dcfce7; color: #166534;
      padding: 1px 6px; border-radius: 999px; white-space: nowrap;
    }
    .cell-events { display: flex; flex-direction: column; gap: 2px; overflow: hidden; min-height: 0; }
    .cell-ev-bar {
      display: flex; align-items: center; gap: 5px; padding: 2px 5px; border-radius: 5px; font-size: 0.67rem; line-height: 1.25;
      font-weight: 600; color: #0f172a; background: #f1f5f9; white-space: nowrap; overflow: hidden;
      &[data-type="Holiday"] { background: #fee2e2; color: #991b1b; font-weight: 700; }
      &[data-type="Event"] { background: #f3e8ff; color: #6b21a8; }
      &[data-type="Exam"], &[data-type="PTM"] { background: #dbeafe; color: #1e40af; }
      &[data-type="Birthday"] { background: #fef3c7; color: #92400e; }
      &[data-type="Collection"] { background: #dcfce7; color: #166534; }
      &[data-type="GoogleCalendar"] { background: #ccfbf1; color: #115e59; }
    }
    .cev-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
    .cev-txt { overflow: hidden; text-overflow: ellipsis; }
    .cell-more-pill { font-size: 0.66rem; font-weight: 700; color: #2563eb; padding-left: 4px; }

    .ecp-inspector {
      background: #f8fafc; padding: 14px; display: flex; flex-direction: column; gap: 12px;
      min-width: 0; min-height: 0; overflow-y: auto;
    }
    .insp-date-card {
      background: #ffffff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .insp-date-main {
      display: flex; align-items: center; gap: 12px;
      h3 { margin: 0 0 4px; font-size: 0.94rem; font-weight: 800; color: #1e3a8a; }
    }
    .insp-day-big {
      width: 44px; height: 44px; border-radius: 12px; background: #eff6ff; border: 1px solid #bfdbfe;
      color: #1e3a8a; font-size: 1.25rem; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .day-status-pill {
      display: inline-block; font-size: 0.7rem; font-weight: 700; padding: 2px 9px; border-radius: 999px;
      background: #dcfce7; color: #166534;
      &.hol { background: #fee2e2; color: #b91c1c; }
      &.sun { background: #ffedd5; color: #9a3412; }
    }
    .gcal-add-btn { align-self: flex-start; }

    .quick-hol-box {
      background: #ffffff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 9px;
      mat-form-field { width: 100%; min-width: 0; }
    }
    .qhb-title { font-size: 0.76rem; font-weight: 800; color: #1e40af; }
    .qhb-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .qhb-save { align-self: flex-end; }

    .insp-section-title { font-size: 0.78rem; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.04em; }
    .agenda-list { display: flex; flex-direction: column; gap: 8px; flex: 1; }
    .ag-card {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; display: flex; overflow: hidden;
    }
    .ag-bar { width: 4px; flex-shrink: 0; }
    .ag-content { padding: 9px 11px; flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .ag-row1 { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; strong { font-size: 0.84rem; color: #0f172a; } }
    .ag-type-tag { font-size: 0.66rem; font-weight: 700; background: #eff6ff; color: #1d4ed8; padding: 1px 8px; border-radius: 999px; flex-shrink: 0; }
    .ag-sub { font-size: 0.74rem; color: #475569; font-weight: 600; }
    .ag-meta {
      display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.71rem; color: #64748b;
      span { display: inline-flex; align-items: center; gap: 3px; }
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: #3b82f6; }
    }
    .ag-desc { font-size: 0.73rem; color: #475569; line-height: 1.4; }
    .wa-wish-mini {
      align-self: flex-start; margin-top: 4px; border: 1px solid #86efac; background: #ecfdf5; color: #166534;
      border-radius: 999px; padding: 3px 10px; font-size: 0.71rem; font-weight: 700; cursor: pointer;
      display: inline-flex; align-items: center; gap: 4px;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
      &:hover { background: #dcfce7; }
    }
    .ag-empty {
      text-align: center; padding: 28px 14px; color: #64748b; background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 10px;
      mat-icon { font-size: 32px; width: 32px; height: 32px; color: #94a3b8; }
      p { margin: 6px 0 0; font-size: 0.78rem; }
    }

    @media (max-width: 1024px) {
      .ecp-workspace { grid-template-columns: minmax(0, 1fr); overflow-y: auto; }
      .ecp-calendar-pane { border-right: 0; border-bottom: 1px solid #e2e8f0; min-height: 430px; overflow: visible; }
      .ecp-inspector { overflow: visible; }
    }
    @media (max-width: 640px) {
      .ecp-grid, .ecp-weekdays { min-width: 560px; }
      .ecp-calendar-pane { overflow-x: auto; }
      .qhb-row { grid-template-columns: minmax(0, 1fr); }
    }
  `]
})
export class ExecutiveCalendarPopoverComponent implements OnInit, OnDestroy {
  loading = false;
  syncing = false;
  savingHoliday = false;
  showQuickHolidayForm = false;

  currentYear = 2027;
  currentMonth = 1;
  selectedDateStr = '';
  activeFilter: CalendarFilterCategory = 'all';
  istLiveClock = '';
  weekRowsCount = 5;

  branchId: string | null = null;
  campusLabel = '';

  data: ExecutiveCalendarResponse | null = null;
  cells: FullCalCell[] = [];
  holidayForm: FormGroup;

  private clockTimer: any = null;
  private cache = new Map<string, ExecutiveCalendarResponse>();

  constructor(
    private fb: FormBuilder,
    private eventsService: EventsService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    @Optional() private dialogRef?: MatDialogRef<ExecutiveCalendarPopoverComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) dialogData?: ExecutiveCalendarDialogData
  ) {
    this.branchId = dialogData?.branchId ?? this.authService.selectedBranchId() ?? null;
    this.campusLabel = dialogData?.campusLabel ?? '';

    const todayIst = this.getTodayIst();
    const [yr, mo] = todayIst.split('-').map(Number);
    this.currentYear = yr || 2027;
    this.currentMonth = mo || 1;
    this.selectedDateStr = todayIst;

    this.holidayForm = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(120)]],
      holidayType: ['Festival Holiday', Validators.required],
      endDate: [todayIst, Validators.required]
    });
  }

  ngOnInit(): void {
    this.updateIstClock();
    this.clockTimer = setInterval(() => {
      this.updateIstClock();
      this.cdr.markForCheck();
    }, 1000);
    this.loadMonth(false);
  }

  ngOnDestroy(): void {
    clearInterval(this.clockTimer);
  }

  closeDialog(): void {
    this.dialogRef?.close();
  }

  get loaderTitle(): string {
    if (this.syncing) return `Syncing ${this.monthTitle} to Google Calendar...`;
    if (this.savingHoliday) return 'Declaring Holiday on Campus Calendar...';
    return `Loading ${this.monthTitle} Calendar...`;
  }

  get loaderSubtitle(): string {
    if (this.syncing) return 'Pushing Holidays, Events & PTMs securely to Google Calendar';
    if (this.savingHoliday) return 'Updating calendar schedule & multi-tenant records';
    return 'Fetching Holidays, Events, PTM, Exams, Birthdays & Live Google Events';
  }

  get monthTitle(): string {
    return new Date(Date.UTC(this.currentYear, this.currentMonth - 1, 1))
      .toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  get selectedDayNumber(): string {
    return this.selectedDateStr ? this.selectedDateStr.slice(8, 10) : '--';
  }

  get selectedDateDisplay(): string {
    if (!this.selectedDateStr) return '';
    const [y, m, d] = this.selectedDateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
      weekday: 'long', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'
    });
  }

  get selectedIsSunday(): boolean {
    if (!this.selectedDateStr) return false;
    const [y, m, d] = this.selectedDateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
  }

  get selectedHasHoliday(): boolean {
    return !!this.data?.items.some(i => i.date === this.selectedDateStr && i.type === 'Holiday');
  }

  get selectedDayItems(): ExecutiveCalendarItem[] {
    const list = (this.data?.items || []).filter(i => i.date === this.selectedDateStr);
    if (this.activeFilter === 'all') return list;
    return list.filter(i => this.matchesFilter(i));
  }

  filteredCount(cat: CalendarFilterCategory): number {
    if (cat === 'all') return this.data?.items.length || 0;
    return (this.data?.items || []).filter(i => this.matchesFilter(i, cat)).length;
  }

  private matchesFilter(item: ExecutiveCalendarItem, filter = this.activeFilter): boolean {
    if (filter === 'all') return true;
    if (filter === 'Academic') return item.type === 'Exam' || item.type === 'PTM';
    return item.type === filter;
  }

  setFilter(f: CalendarFilterCategory): void {
    this.activeFilter = f;
    this.buildGrid();
    this.cdr.markForCheck();
  }

  shiftMonth(delta: number): void {
    const dt = new Date(Date.UTC(this.currentYear, this.currentMonth - 1 + delta, 1));
    this.currentYear = dt.getUTCFullYear();
    this.currentMonth = dt.getUTCMonth() + 1;
    const todayIst = this.getTodayIst();
    const targetPrefix = `${this.currentYear}-${String(this.currentMonth).padStart(2, '0')}`;
    this.selectedDateStr = todayIst.startsWith(targetPrefix) ? todayIst : `${targetPrefix}-01`;
    this.holidayForm.patchValue({ endDate: this.selectedDateStr });
    this.loadMonth(false);
  }

  jumpToToday(): void {
    const todayIst = this.getTodayIst();
    const [y, m] = todayIst.split('-').map(Number);
    this.currentYear = y;
    this.currentMonth = m;
    this.selectedDateStr = todayIst;
    this.holidayForm.patchValue({ endDate: todayIst });
    this.loadMonth(false);
  }

  selectDate(dateStr: string): void {
    this.selectedDateStr = dateStr;
    this.holidayForm.patchValue({ endDate: dateStr });
    this.cdr.markForCheck();
  }

  toggleQuickHolidayForm(): void {
    this.showQuickHolidayForm = !this.showQuickHolidayForm;
    if (this.showQuickHolidayForm) {
      this.holidayForm.patchValue({ title: '', holidayType: 'Festival Holiday', endDate: this.selectedDateStr });
    }
    this.cdr.markForCheck();
  }

  saveQuickHoliday(): void {
    if (this.savingHoliday || this.holidayForm.invalid || !this.selectedDateStr) return;
    const v = this.holidayForm.getRawValue();
    const title = String(v.title || '').trim();
    if (!title) return;
    const startDate = this.selectedDateStr;
    const endDate = String(v.endDate || startDate) >= startDate ? String(v.endDate) : startDate;

    this.savingHoliday = true;
    this.cdr.markForCheck();
    this.eventsService.quickCreateHoliday({
      title,
      startDate,
      endDate,
      holidayType: v.holidayType || 'Festival Holiday'
    }).pipe(finalize(() => {
      this.savingHoliday = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: () => {
        this.showQuickHolidayForm = false;
        this.cache.clear();
        this.loadMonth(true);
      },
      error: err => {
        this.confirmDialog.alert('Could Not Declare Holiday', err?.error?.message || 'Permission required or duplicate holiday exists.', 'warning');
      }
    });
  }

  syncMonthToGoogle(): void {
    if (this.syncing) return;
    this.syncing = true;
    this.cdr.markForCheck();
    this.eventsService.syncExecutiveCalendarToGoogle(this.currentYear, this.currentMonth, this.branchId)
      .pipe(finalize(() => {
        this.syncing = false;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: res => {
          this.confirmDialog.alert('Google Calendar Sync', res.message, res.success ? 'success' : 'warning');
        },
        error: err => {
          this.confirmDialog.alert('Sync Setup Needed', err?.error?.message || 'Could not sync calendar to Google Calendar.', 'warning');
        }
      });
  }

  openDayInGoogleCalendar(): void {
    const dt = this.selectedDateStr || this.getTodayIst();
    const [y, m, d] = dt.split('-').map(Number);
    const startStr = dt.replace(/-/g, '');
    const nextDt = new Date(Date.UTC(y, m - 1, d + 1));
    const endStr = `${nextDt.getUTCFullYear()}${String(nextDt.getUTCMonth() + 1).padStart(2, '0')}${String(nextDt.getUTCDate()).padStart(2, '0')}`;
    const inst = this.authService.getInstituteName() || 'Institute';
    const dayLines = this.selectedDayItems.map(i => `• [${i.type}] ${i.title}`).join('\n') || 'Campus Schedule Note';
    const url =
      `https://calendar.google.com/calendar/r/eventedit` +
      `?text=${encodeURIComponent(`${inst} - Schedule (${dt})`)}` +
      `&dates=${startStr}/${endStr}` +
      `&details=${encodeURIComponent(dayLines)}` +
      `&ctz=Asia%2FKolkata`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  sendWhatsAppWish(it: ExecutiveCalendarItem): void {
    const inst = this.authService.getInstituteName() || 'School';
    const name = it.title.replace('🎂 ', '').trim();
    const msg = `*HAPPY BIRTHDAY!* 🎂🎉\nDear *${name}*,\n\nWarmest wishes from everyone at *${inst}*! ✨`;
    this.authService.openManualWhatsApp(it.whatsAppPhone, msg);
  }

  compactAmt(v: number): string {
    if (v >= 100000) return (v / 100000).toFixed(1) + 'L';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k';
    return String(Math.round(v));
  }

  private loadMonth(forceRefresh: boolean): void {
    const key = `${this.currentYear}-${this.currentMonth}_${this.branchId || 'all'}`;
    if (!forceRefresh && this.cache.has(key)) {
      this.data = this.cache.get(key)!;
      this.loading = false;
      this.buildGrid();
      this.cdr.markForCheck();
      return;
    }

    this.loading = true;
    this.cdr.markForCheck();
    this.eventsService.getExecutiveCalendar(this.currentYear, this.currentMonth, this.branchId)
      .pipe(finalize(() => {
        this.loading = false;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: res => {
          this.cache.set(key, res);
          this.data = res;
          this.buildGrid();
        },
        error: () => {
          this.data = null;
          this.buildGrid();
        }
      });
  }

  private buildGrid(): void {
    const yr = this.currentYear;
    const mo = this.currentMonth;
    const firstWeekday = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const todayIst = this.data?.todayIst || this.getTodayIst();
    this.weekRowsCount = Math.ceil((firstWeekday + daysInMonth) / 7);

    const byDate = new Map<string, ExecutiveCalendarItem[]>();
    for (const item of (this.data?.items || [])) {
      if (!this.matchesFilter(item)) continue;
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date)!.push(item);
    }

    const cells: FullCalCell[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({
        day: null, dateStr: null, isSunday: false, isToday: false,
        items: [], visibleItems: [], overflowCount: 0, hasHoliday: false, collectionAmt: 0
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const wd = new Date(Date.UTC(yr, mo - 1, day)).getUTCDay();
      const dayItems = byDate.get(dateStr) || [];
      const hol = dayItems.find(i => i.type === 'Holiday');
      const colAmt = dayItems.filter(i => i.type === 'Collection').reduce((a, b) => a + (b.amount || 0), 0);
      const gridItems = this.activeFilter === 'Collection'
        ? dayItems
        : dayItems.filter(i => i.type !== 'Collection');
      const maxBars = gridItems.length > 3 ? 2 : 3;
      const visibleItems = gridItems.slice(0, maxBars);
      cells.push({
        day,
        dateStr,
        isSunday: wd === 0,
        isToday: dateStr === todayIst,
        items: dayItems,
        visibleItems,
        overflowCount: Math.max(0, gridItems.length - visibleItems.length),
        hasHoliday: !!hol,
        collectionAmt: colAmt
      });
    }
    this.cells = cells;
  }

  private updateIstClock(): void {
    this.istLiveClock = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(new Date()) + ' IST';
  }

  private getTodayIst(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }
}
