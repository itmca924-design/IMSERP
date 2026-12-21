import { Component, Inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { SchoolService, SectionPeriodRoutineDto, CreateSectionPeriodRequestDto } from '../../core/services/school.service';
import { SubjectsService, ClassSubjectDto } from '../../core/services/subjects.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { BatchesService } from '../../core/services/batches.service';
import { TeacherDto, API_BASE } from '../teachers/teacher.models';
import { getWorkingSchedulePresets, getWorkingShortDays, WorkingSchedulePresets } from '../../shared/utils/weekly-off.util';

export interface SectionRoutineDialogData {
  sectionId?: string;
  sectionName?: string;
  batchId?: string;
  batchName?: string;
  classId?: string;
  className?: string;
  classTeacherId?: string | null;
  classTeacherName?: string | null;
  classTeacherPhone?: string | null;
  branchId?: string | null;
  teachers: TeacherDto[];
  mentorTeacherId?: string | null;
  mentorTeacherName?: string | null;
  batchSubjects?: string | null;
  weeklyOffPattern?: string | null;
}

@Component({
  selector: 'app-section-routine-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="dialog-container">
      <!-- Strict Light Blue Header matching Rule -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>calendar_view_week</mat-icon>
          </div>
          <div>
            <h2 class="dialog-title">
              {{ data.batchId ? 'Coaching Batch Routine & Lecture Schedule' : 'Class Routine & Subject Allocation' }}
            </h2>
            <p class="dialog-subtitle">
              Weekly schedule & period faculty for <strong>{{ data.batchId ? data.batchName : (data.className + ' - ' + data.sectionName) }}</strong>
            </p>
          </div>
        </div>
        <div class="header-actions">
          <button class="print-btn" (click)="printRoutine()" [disabled]="routine.length === 0" matTooltip="Print Section Routine" mat-icon-button>
            <mat-icon>print</mat-icon>
          </button>
          <button class="close-btn" (click)="onClose()" matTooltip="Close" mat-icon-button>
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>
    
      <div class="dialog-body">
        <!-- Section Info & Incharge Banner -->
        <div class="section-meta-banner">
          <div class="meta-item">
            <div class="meta-icon-badge">
              <mat-icon>{{ isCoachingMode ? 'groups' : 'account_balance' }}</mat-icon>
            </div>
            <div>
              <span class="meta-label">{{ isCoachingMode ? (isCoachingSingleClass ? 'Single Class Coaching Batch' : 'Combined Coaching Batch') : 'Class & Section' }}</span>
              <div class="meta-title-row">
                <strong class="meta-val">{{ isCoachingMode ? data.batchName : (data.className + ' • ' + data.sectionName) }}</strong>
                @if (isCoachingSingleClass) {
                  <span class="meta-type-tag single">🏫 Single Class ({{ data.className }})</span>
                }
                @if (isCoachingCombined) {
                  <span class="meta-type-tag combined">🔗 Multi-Class Combined</span>
                }
              </div>
            </div>
          </div>
    
          <div class="meta-item ct-box" [class.has-ct]="isCoachingMode ? data.mentorTeacherId : data.classTeacherId">
            <div class="meta-icon-badge ct-badge">
              <mat-icon>{{ (isCoachingMode ? data.mentorTeacherId : data.classTeacherId) ? 'verified_user' : 'person_off' }}</mat-icon>
            </div>
            <div>
              <span class="meta-label">{{ isCoachingMode ? 'Batch Mentor (प्रभारी)' : 'Class Teacher (कक्षा अध्यापक)' }}</span>
              <strong class="meta-val">{{ (isCoachingMode ? data.mentorTeacherName : data.classTeacherName) || 'No Incharge Assigned' }}</strong>
            </div>
          </div>
    
          @if (!isCoachingMode && data.classTeacherId && !isClassTeacherAssignedToPeriod) {
            <div class="meta-action">
              <button type="button" class="quick-ct-btn" (click)="quickPickClassTeacher()" matTooltip="Quickly pre-fill form to assign Class Teacher to a subject" matButton="filled">
                <mat-icon>star</mat-icon> Assign {{ classTeacherFirstName }}
              </button>
            </div>
          }
          @if (isCoachingMode && data.mentorTeacherId && selectedTeacherId !== data.mentorTeacherId) {
            <div class="meta-action">
              <button type="button" class="quick-ct-btn" (click)="quickPickMentorTeacher()" matTooltip="Quickly pre-fill form to assign Batch Mentor to this subject" matButton="filled">
                <mat-icon>star</mat-icon> Assign {{ mentorTeacherFirstName }}
              </button>
            </div>
          }
        </div>
    
        <!-- Clash Alert Notice -->
        @if (clashWarning) {
          <div class="clash-alert">
            <mat-icon class="clash-icon">warning_amber</mat-icon>
            <div class="clash-text">
              <strong>Faculty Schedule Clash Detected!</strong>
              <p>{{ clashWarning }}</p>
              <div class="clash-actions">
                <button color="primary" class="btn-pick-free" (click)="pickFirstAvailableTeacher()" matButton="filled">
                  <mat-icon>auto_awesome</mat-icon> Pick Free Teacher (खाली शिक्षक चुनें)
                </button>
                <button color="warn" class="btn-override" (click)="submitPeriod(true)" matButton="filled">
                  <mat-icon>priority_high</mat-icon> Schedule Anyway (Override Clash)
                </button>
                <button (click)="clashWarning = null" matButton="filled" class="app-button-cancel">Cancel</button>
              </div>
            </div>
          </div>
        }
    
        <!-- Routine Periods Table -->
        <div class="routine-section">
          <div class="section-title-row">
            <div class="title-with-badge">
              <h3 class="section-heading"><mat-icon>schedule</mat-icon> Scheduled Periods ({{ routine.length }})</h3>
              @if (routine.length > 0) {
                <span class="coverage-pill">{{ uniqueSubjects.length }} Subjects Configured</span>
              }
            </div>
            <button type="button" class="add-period-toggle" (click)="toggleAddForm()" matButton="filled">
              <mat-icon>{{ showAddForm ? 'remove' : 'add' }}</mat-icon>
              {{ showAddForm ? 'Hide Form' : 'Add Subject Period' }}
            </button>
          </div>
    
          <!-- Add/Assign Period Form Drawer -->
          @if (showAddForm) {
            <div class="add-period-card">
              <div class="form-title-row">
                <h4 class="form-title">
                  <mat-icon>{{ editingPeriodId ? 'edit_calendar' : 'add_task' }}</mat-icon>
                  {{ editingPeriodId ? 'Edit Period / Change Faculty' : 'Add Period / Subject Slot' }}
                </h4>
                @if (!editingPeriodId) {
                  <button type="button" class="auto-fill-btn" (click)="autoFillNextSlot()" matTooltip="Auto-pick next unassigned subject, empty period, and available teacher" matButton="filled">
                    <mat-icon>auto_awesome</mat-icon> Auto-Fill Next Slot (खाली स्लॉट भरें)
                  </button>
                }
              </div>
              <!-- Activity Slot Notification -->
              @if (isCurrentSelectedSlotActivity) {
                <div class="activity-slot-alert">
                  <div class="act-alert-icon">
                    <mat-icon>celebration</mat-icon>
                  </div>
                  <div class="act-alert-content">
                    <strong>Activity / Co-Curricular Period: {{ currentSelectedSlotObj?.name }}</strong>
                    <p>
                      यह एक सह-शैक्षणिक गतिविधि (Activity Slot) है। विषय अपने-आप <strong>{{ currentSelectedSlotObj?.name }}</strong> सेट हो गया है। इसके लिए आप नीचे एक्टिविटी शिक्षक चुन सकते हैं। आपके 6 मुख्य विषय सुरक्षित हैं।
                    </p>
                  </div>
                </div>
              }
              <!-- Quick Subject Suggestions -->
              <div class="form-group" [class.dimmed-by-activity]="isCurrentSelectedSlotActivity">
                <div class="subject-header-row">
                  <label class="field-label">
                    Subject (विषय) *
                    @if (isCurrentSelectedSlotActivity) {
                      <span class="act-auto-pill">
                        <mat-icon>auto_awesome</mat-icon> Auto-Mapped Activity
                      </span>
                    }
                  </label>
                  @if (!isCoachingMode && classSubjects.length > 0 && !isCurrentSelectedSlotActivity) {
                    <span class="curr-pill">
                      <mat-icon>verified</mat-icon> {{ classSubjects.length }} Curriculum Subjects
                    </span>
                  }
                  @if (isCoachingMode && displaySubjects.length > 0) {
                    <span class="curr-pill coaching-subj-badge">
                      <mat-icon>groups</mat-icon> {{ displaySubjects.length }} Batch Subjects
                    </span>
                  }
                </div>
                <!-- 🎯 Coaching Schedule Scope Toggle: Single Subject vs All Subjects Combined -->
                @if (isCoachingMode) {
                  <div class="coaching-scope-toggle-bar">
                    <span class="scope-toggle-label">Schedule Mode (शेड्यूल प्रकार):</span>
                    <div class="scope-toggle-pills">
                      <button type="button" class="scope-pill-btn"
                        [class.active]="coachingRoutineMode === 'single'"
                        (click)="setCoachingRoutineMode('single')" matButton="filled">
                        <mat-icon>school</mat-icon>
                        <span>Single Subject Period (एकल विषय - अलग स्लॉट)</span>
                        @if (displaySubjects.length > 0) {
                          <span class="mini-count-badge">{{ displaySubjects.length }} Subjects</span>
                        }
                      </button>
                      <button type="button" class="scope-pill-btn"
                        [class.active]="coachingRoutineMode === 'combined'"
                        (click)="setCoachingRoutineMode('combined')" matButton="filled">
                        <mat-icon>layers</mat-icon>
                        <span>All Subjects Combined (सभी विषय - 2hr ट्यूशन)</span>
                      </button>
                    </div>
                  </div>
                }
                <!-- 🌟 1-Click ALL SUBJECTS for Combined / 2hr Tuition Batches -->
                @if (isCoachingMode && coachingRoutineMode === 'combined' && displaySubjects.length > 0) {
                  <div class="coaching-all-subjects-bar">
                    <button type="button" class="btn-all-subjects"
                      [class.active]="isAllSubjectsSelected"
                      (click)="toggleAllSubjects()" matButton="filled">
                      <mat-icon>auto_awesome</mat-icon>
                      <div class="btn-all-text">
                        <span class="all-title">🌟 All Batch Subjects (सभी विषय - Complete 2hr Tuition)</span>
                        <span class="all-sub">1-Click: Covers all assigned subjects together in this single 2hr daily session</span>
                      </div>
                      <span class="all-badge">{{ displaySubjects.length }} Subjects (सभी विषय)</span>
                    </button>
                  </div>
                }
                <!-- Single Subject Mode Helper Note -->
                @if (isCoachingMode && coachingRoutineMode === 'single') {
                  <div class="single-mode-helper">
                    <mat-icon>info</mat-icon>
                    <span>विषय चुनें और उसका शिक्षक, दिन (MWF / TTS / Daily) और समय स्लॉट अलग से सेट करें:</span>
                  </div>
                }
                @if (!isCurrentSelectedSlotActivity) {
                  <div class="subject-chips">
                    @for (s of displaySubjects; track trackBySubject($index, s)) {
                      <button type="button"
                        class="subj-chip"
                        [class.curriculum-chip]="s.isCurriculum"
                        [class.already-configured]="isSubjectAssigned(s.name)"
                        [class.active]="isSubjectPillActive(s.name)"
                        (click)="pickSubject(s)"
                        [matTooltip]="isSubjectAssigned(s.name) ? 'Already scheduled in this batch' : (s.teacherId ? 'Auto-selects assigned subject teacher if available' : '')" matButton="filled">
                        @if (isSubjectAssigned(s.name) && (coachingRoutineMode === 'single' || !isAllSubjectsSelected)) {
                          <span class="check-icon">✓ </span>
                        }
                        @if (isAllSubjectsSelected && coachingRoutineMode === 'combined') {
                          <span class="check-icon">✓ </span>
                        }
                        @if (!isSubjectAssigned(s.name) && s.isCurriculum && (coachingRoutineMode === 'single' || !isAllSubjectsSelected)) {
                          <span class="star-icon">⭐ </span>
                          }{{ s.name }}
                          @if (isSubjectAssigned(s.name) && (coachingRoutineMode === 'single' || !isAllSubjectsSelected)) {
                            <span class="badge-done">Configured</span>
                          }
                          @if (isAllSubjectsSelected && coachingRoutineMode === 'combined') {
                            <span class="badge-done">All Included</span>
                          }
                          @if (!isSubjectAssigned(s.name) && (coachingRoutineMode === 'single' || !isAllSubjectsSelected)) {
                            <span class="badge-pending">Unassigned</span>
                          }
                        </button>
                      }
                    </div>
                  }
                  <input type="text" [(ngModel)]="newSubject" [readonly]="isCurrentSelectedSlotActivity" placeholder="Or enter subject name (e.g. All Subjects, Science & Maths)..." class="custom-input" [class.activity-locked-input]="isCurrentSelectedSlotActivity" />
                </div>
                <!-- Faculty Selection -->
                <div class="form-group">
                  <div class="fac-label-row">
                    <label class="field-label">Faculty Member (शिक्षक) *</label>
                    @if (selectedTeacherClash) {
                      <span class="fac-availability-tag clash">
                        <mat-icon>error</mat-icon> Busy in other class!
                      </span>
                    }
                    @if (!selectedTeacherClash && selectedTeacherId) {
                      <span class="fac-availability-tag free">
                        <mat-icon>check_circle</mat-icon> Available at this slot
                      </span>
                    }
                  </div>
                  <select [(ngModel)]="selectedTeacherId" class="custom-select" [class.input-clash]="selectedTeacherClash">
                    <option value="">-- Choose Teacher --</option>
                    @if (availableTeachers.length > 0) {
                      <optgroup [label]="'🟢 Available Faculty (उपलब्ध शिक्षक - कोई Clash नहीं) (' + availableTeachers.length + ' Free)'">
                        @if (isCoachingMode && mentorTeacherObj && !isTeacherClashed(mentorTeacherObj.id)) {
                          <option [value]="mentorTeacherObj.id" style="font-weight: 700; color: #1e3a8a;">
                            ⭐ {{ mentorTeacherObj.fullName }} ({{ mentorTeacherObj.employeeCode }}) — Batch Mentor [Available]
                          </option>
                        }
                        @if (!isCoachingMode && classTeacherObj && !isTeacherClashed(classTeacherObj.id)) {
                          <option [value]="classTeacherObj.id" style="font-weight: 700; color: #1e3a8a;">
                            ⭐ {{ classTeacherObj.fullName }} ({{ classTeacherObj.employeeCode }}) — Class Teacher [Available]
                          </option>
                        }
                        @for (t of availableNonCtTeachers; track trackByTeacherId($index, t)) {
                          <option [value]="t.id">
                            🟢 {{ t.fullName }} ({{ t.employeeCode }}) {{ t.specialization ? '• ' + t.specialization : '' }}
                          </option>
                        }
                      </optgroup>
                    }
                    @if (busyTeachers.length > 0) {
                      <optgroup [label]="'🔴 Busy Faculty (व्यस्त शिक्षक - दूसरी क्लास में शेड्यूल) (' + busyTeachers.length + ' Busy)'">
                        @if (isCoachingMode && mentorTeacherObj && isTeacherClashed(mentorTeacherObj.id)) {
                          <option [value]="mentorTeacherObj.id" style="color: #991b1b;">
                            ⚠️ {{ mentorTeacherObj.fullName }} ({{ mentorTeacherObj.employeeCode }}) — Busy in {{ getTeacherClash(mentorTeacherObj.id) }}
                          </option>
                        }
                        @if (!isCoachingMode && classTeacherObj && isTeacherClashed(classTeacherObj.id)) {
                          <option [value]="classTeacherObj.id" style="color: #991b1b;">
                            ⚠️ {{ classTeacherObj.fullName }} ({{ classTeacherObj.employeeCode }}) — Busy in {{ getTeacherClash(classTeacherObj.id) }}
                          </option>
                        }
                        @for (t of busyNonCtTeachers; track trackByTeacherId($index, t)) {
                          <option [value]="t.id" style="color: #991b1b;">
                            ⚠️ {{ t.fullName }} ({{ t.employeeCode }}) — Busy in {{ getTeacherClash(t.id) }}
                          </option>
                        }
                      </optgroup>
                    }
                  </select>
                  <!-- Inline teacher clash helper box -->
                  @if (selectedTeacherClash) {
                    <div class="teacher-inline-clash-box">
                      <div class="clash-inline-text">
                        <mat-icon>warning</mat-icon>
                        <span><strong>{{ selectedTeacherObj?.fullName }}</strong> is busy: {{ selectedTeacherClash }}</span>
                      </div>
                      <button type="button" class="btn-quick-fix-teacher" (click)="pickFirstAvailableTeacher()" matButton="filled">
                        <mat-icon>auto_fix_high</mat-icon> Pick Available Teacher
                      </button>
                    </div>
                  }
                </div>
                <!-- Days Selection -->
                <div class="form-group days-selection-card">
                  <div class="days-label-row">
                    <div class="days-title-left">
                      <mat-icon class="days-hdr-ic">calendar_month</mat-icon>
                      <label class="field-label m-0">Scheduled Days (क्लास के दिन) *</label>
                      <span class="days-selected-badge" [class.has-days]="selectedDays.length > 0">
                        {{ selectedDays.length }} Day(s) Selected
                      </span>
                    </div>
                    <div class="quick-days-btns">
                      <button type="button" class="q-day-btn" [class.active]="isPresetActive('all')" (click)="setAllDays()">
                        <mat-icon class="q-mini-ic">done_all</mat-icon> {{ schedulePresets.allLabel }}
                      </button>
                      <button type="button" class="q-day-btn" [class.active]="isPresetActive('weekdays')" (click)="setWeekdays()">
                        {{ schedulePresets.fiveDayLabel }}
                      </button>
                      <button type="button" class="q-day-btn" [class.active]="isPresetActive('mwf')" (click)="setAltDays()">
                        {{ schedulePresets.oddLabel }}
                      </button>
                      <button type="button" class="q-day-btn" [class.active]="isPresetActive('tts')" (click)="setTtsDays()">
                        {{ schedulePresets.evenLabel }}
                      </button>
                    </div>
                  </div>
                  <div class="days-pills">
                    @for (day of weekDaysList; track day) {
                      <button type="button"
                        class="day-pill"
                        [class.selected]="isDaySelected(day)"
                        (click)="toggleDay(day)">
                        <span class="day-check-bullet">
                          <mat-icon>{{ isDaySelected(day) ? 'check' : 'add' }}</mat-icon>
                        </span>
                        <span class="day-text">{{ day }}</span>
                        <span class="day-micro-state">{{ isDaySelected(day) ? 'Active' : 'Off' }}</span>
                      </button>
                    }
                  </div>
                </div>

                <!-- Period / Timing -->
                <div class="form-group">
                  <label class="field-label">Period / Timing Slot *</label>
                  <!-- COACHING MODE: Flexible Duration, Quick Shifts & Custom Times -->
                  @if (isCoachingMode) {
                    <div class="coaching-timing-card">
                      <!-- 1. Quick Duration Selector -->
                      <div class="coaching-duration-row">
                        <span class="c-label"><mat-icon>timelapse</mat-icon> Class Duration:</span>
                        <div class="c-dur-pills">
                          @for (opt of coachingDurationOptions; track opt) {
                            <button type="button"
                              class="c-dur-btn"
                              [class.active]="coachingSelectedDuration === opt.minutes"
                              (click)="applyCoachingDuration(opt.minutes)">
                              @if (coachingSelectedDuration === opt.minutes) {
                                <mat-icon class="btn-chk-ic">check</mat-icon>
                              }
                              {{ opt.label }}
                            </button>
                          }
                        </div>
                        @if (coachingCalculatedDurationText) {
                          <span class="live-dur-badge">
                            <mat-icon class="badge-mini-ic">timer</mat-icon> Duration: <strong>{{ coachingCalculatedDurationText }}</strong>
                          </span>
                        }
                      </div>

                      <!-- 2. Coaching Shift Preset Pills -->
                      <div class="coaching-presets-row">
                        <span class="c-label"><mat-icon>access_time</mat-icon> Quick Shifts (त्वरित समय स्लॉट):</span>
                        <div class="c-presets-wrap">
                          @for (sp of coachingShiftPresets; track sp) {
                            <button type="button"
                              class="c-preset-pill"
                              [class.active]="isShiftPresetActive(sp)"
                              (click)="applyCoachingPreset(sp)">
                              <div class="preset-pill-top">
                                <span>{{ sp.label }}</span>
                                @if (isShiftPresetActive(sp)) {
                                  <mat-icon class="pill-check-icon">check_circle</mat-icon>
                                }
                              </div>
                              <small class="preset-dur-sub">({{ sp.duration }})</small>
                            </button>
                          }
                        </div>
                      </div>

                      <!-- 3. Dynamic Interactive Start & End Time Native Inputs -->
                      <div class="coaching-native-time-row">
                        <div class="c-time-field">
                          <label><mat-icon class="time-lbl-ic">login</mat-icon> Lecture Start Time (कक्षा शुरू)</label>
                          <input type="time" [(ngModel)]="coachingStartTime" (change)="onCoachingTimeChange()" class="c-native-input" />
                        </div>
                        <span class="c-to-sep">TO</span>
                        <div class="c-time-field">
                          <label><mat-icon class="time-lbl-ic">logout</mat-icon> Lecture End Time (कक्षा समाप्ति)</label>
                          <input type="time" [(ngModel)]="coachingEndTime" (change)="onCoachingTimeChange()" class="c-native-input" />
                        </div>
                      </div>

                      <!-- 4. Active Slot Live Banner -->
                      <div class="active-time-banner">
                        <div class="at-left">
                          <mat-icon class="at-ic">alarm_on</mat-icon>
                          <div class="at-info">
                            <span class="at-lbl">Currently Selected Time Slot (निर्धारित समय):</span>
                            <span class="at-slot-val">{{ selectedTimeSlot || 'Not Selected' }}</span>
                          </div>
                        </div>
                        <div class="at-right">
                          <span class="at-chip dur">
                            <mat-icon>timelapse</mat-icon> {{ coachingCalculatedDurationText || '2 hrs' }}
                          </span>
                          <span class="at-chip days">
                            <mat-icon>calendar_today</mat-icon> {{ selectedDays.length > 0 ? selectedDays.join(', ') : 'No days chosen' }}
                          </span>
                        </div>
                      </div>
                    </div>
                  }
                  <!-- SCHOOL MODE: 100% UNTOUCHED (Period 1, Period 2, Bell Schedule) -->
                  @if (!isCoachingMode) {
                    <div class="school-timing-card">
                      <div class="period-chips">
                        @for (p of presetPeriods; track p) {
                          <button type="button"
                            class="p-chip"
                            [class.is-activity-chip]="isActivitySlot(p)"
                            [class.active]="selectedTimeSlot === p.slot"
                            [class.period-taken]="isPeriodAssigned(p.slot)"
                            (click)="onSelectPeriodSlot(p.slot)" matButton="filled">
                            <div class="p-top-row">
                              <span class="p-name">
                                @if (isActivitySlot(p)) {
                                  <mat-icon class="chip-act-icon">celebration</mat-icon>
                                }
                                {{ p.name }}
                              </span>
                              @if (isActivitySlot(p)) {
                                <span class="p-tag-pill act-tag">Activity</span>
                              }
                              @if (!isActivitySlot(p) && getPeriodSubjectName(p.slot)) {
                                <span class="p-tag-pill">✓ {{ getPeriodSubjectName(p.slot) }}</span>
                              }
                              @if (!isActivitySlot(p) && !getPeriodSubjectName(p.slot)) {
                                <span class="p-tag-pill free-tag">🟢 Free</span>
                              }
                            </div>
                            <span class="p-time">{{ p.slot }}</span>
                          </button>
                        }
                      </div>
                    </div>
                  }
                  <input type="text" [(ngModel)]="selectedTimeSlot" placeholder="Or type custom slot (e.g. 05:00 PM - 07:00 PM)..." class="custom-input slot-display-input" />
                </div>
                <!-- Action Buttons -->
                <div class="form-actions">
                  <button (click)="resetForm()" [disabled]="saving" matButton="filled" class="app-button-cancel">Cancel</button>
                  <button color="primary" class="save-slot-btn" (click)="submitPeriod(false)" [disabled]="saving" matButton="filled" [class.app-button-update]="editingPeriodId" [class.app-button-save]="!(editingPeriodId)">
                    <mat-icon>{{ saving ? 'hourglass_empty' : (editingPeriodId ? 'check_circle' : 'save') }}</mat-icon>
                    {{ editingPeriodId ? 'Update Period Slot' : 'Save Period Slot' }}
                  </button>
                </div>
              </div>
            }
    
            <!-- Existing Periods Table -->
            @if (routine.length > 0) {
              <div class="routine-table-container">
                <table class="routine-table">
                  <thead>
                    <tr>
                      <th>Period / Time</th>
                      <th>Subject</th>
                      <th>Assigned Faculty</th>
                      <th>Days</th>
                      <th style="text-align: right;">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of routine; track p.id; let idx = $index) {
                      <tr [class.is-ct-row]="p.isClassTeacher">
                        <td class="col-slot">
                          <div class="slot-pill">
                            <span class="period-seq-chip">P{{ idx + 1 }}</span>
                            <mat-icon>alarm</mat-icon>
                            <span>{{ p.timeSlot || 'Timing Unspecified' }}</span>
                          </div>
                        </td>
                        <td class="col-subject">
                          <span class="subject-tag" [class.activity-tag]="isSubjectActivity(p.subject)" [class.all-subjects-tag]="isSubjectAllSubjects(p.subject)">
                            @if (isSubjectActivity(p.subject)) {
                              <mat-icon class="table-act-icon">celebration</mat-icon>
                            }
                            @if (isSubjectAllSubjects(p.subject)) {
                              <mat-icon class="table-act-icon">auto_awesome</mat-icon>
                            }
                            {{ p.subject }}
                          </span>
                        </td>
                        <td class="col-teacher">
                          <div class="teacher-cell">
                            <div class="t-avatar" [class.ct-avatar]="p.isClassTeacher">
                              {{ p.teacherName.charAt(0) | uppercase }}
                            </div>
                            <div class="t-info">
                              <strong class="t-name">{{ p.teacherName }}</strong>
                              <div class="t-sub">
                                <span class="t-code">{{ p.teacherEmployeeCode }}</span>
                                @if (p.isClassTeacher) {
                                  <span class="ct-badge-pill">Class Teacher</span>
                                }
                              </div>
                            </div>
                          </div>
                        </td>
                        <td class="col-days">
                          <div class="days-badges">
                            @for (d of getDaysArray(p.daysOfWeek); track d) {
                              <span class="day-chip">{{ d }}</span>
                            }
                          </div>
                        </td>
                        <td class="col-action">
                          <div class="action-btn-group">
                            <button (click)="editPeriod(p)" matTooltip="Edit Period / Change Faculty" class="edit-btn" mat-icon-button>
                              <mat-icon>edit</mat-icon>
                            </button>
                            <button color="warn" (click)="deletePeriod(p)" matTooltip="Remove Period" class="del-btn" mat-icon-button>
                              <mat-icon>delete_outline</mat-icon>
                            </button>
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
    
            <!-- Empty State -->
            @if (routine.length === 0 && !showAddForm) {
              <div class="empty-routine">
                <div class="empty-icon">
                  <mat-icon>event_busy</mat-icon>
                </div>
                <h4>No periods scheduled yet</h4>
                <p>Configure weekly timetable for <strong>{{ data.className }} - {{ data.sectionName }}</strong> by adding subjects and assigned faculty members.</p>
                <button color="primary" class="start-btn" (click)="showAddForm = true; autoFillNextSlot()" matButton="filled">
                  <mat-icon>auto_awesome</mat-icon> Setup Class Routine (खाली स्लॉट भरें)
                </button>
              </div>
            }
          </div>
        </div>
    
        <!-- Dialog Footer -->
        <div class="dialog-footer">
          <span class="footer-note">
            <mat-icon>info</mat-icon> Changes take effect immediately across faculty timetable and lesson diaries.
          </span>
          <button color="primary" (click)="onClose()" matButton="filled">
            Done
          </button>
        </div>
      </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .dialog-container {
      width: 100%;
      max-width: 1180px;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      max-height: 90vh;
    }

    /* Strict Light Blue Gradient Header matching Rule */
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .header-icon-box {
      width: 44px;
      height: 44px;
      background: #2563eb;
      color: #ffffff;
      border-radius: 10px;
      box-shadow: 0 0 12px 2px rgba(37, 99, 235, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }

    .dialog-title {
      margin: 0;
      font-size: 1.22rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .dialog-subtitle {
      margin: 3px 0 0;
      font-size: 0.85rem;
      color: #3b82f6;
      strong { color: #1e40af; }
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .close-btn, .print-btn {
      width: 36px !important;
      height: 36px !important;
      min-width: 36px !important;
      padding: 0 !important;
      border-radius: 50% !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      outline: none !important;
      border: none !important;
      position: relative !important;
      cursor: pointer;

      .mat-mdc-button-persistent-ripple,
      .mat-mdc-focus-indicator {
        border-radius: 50% !important;
        inset: 0 !important;
        width: 36px !important;
        height: 36px !important;
      }
      .mat-mdc-button-persistent-ripple::before {
        display: none !important;
      }
      .mat-mdc-button-touch-target {
        display: none !important;
      }

      mat-icon {
        font-size: 20px !important;
        width: 20px !important;
        height: 20px !important;
        line-height: 20px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        padding: 0 !important;
      }
    }

    .close-btn {
      color: #64748b;
      &:hover { color: #1e293b; background: rgba(0, 0, 0, 0.06) !important; }
    }

    .print-btn {
      color: #1e40af;
      &:hover { color: #1d4ed8; background: #dbeafe !important; }
    }

    .dialog-body {
      padding: 18px 22px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Top Section Info Banner */
    .section-meta-banner {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 16px;
      display: flex;
      align-items: center;
      gap: 20px;
      flex-wrap: wrap;
    }

    .meta-item {
      display: flex;
      align-items: center;
      gap: 10px;

      .meta-icon-badge {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        background: #e2e8f0;
        color: #475569;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }

      .meta-label {
        font-size: 0.72rem;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        display: block;
      }

      .meta-val {
        font-size: 0.92rem;
        color: #0f172a;
      }

      &.ct-box.has-ct {
        .ct-badge {
          background: #eff6ff;
          color: #2563eb;
        }
        .meta-val {
          color: #1e40af;
        }
      }
    }

    .meta-action {
      margin-left: auto;
    }

    .quick-ct-btn {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1d4ed8;
      font-size: 0.78rem;
      font-weight: 700;
      padding: 5px 12px;
      border-radius: 6px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s;

      mat-icon { font-size: 14px; width: 14px; height: 14px; color: #f59e0b; }
      &:hover { background: #dbeafe; border-color: #93c5fd; }
    }

    /* Clash Warning */
    .clash-alert {
      background: #fef2f2;
      border: 1.5px solid #fecaca;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      gap: 12px;
      align-items: flex-start;

      .clash-icon { color: #dc2626; font-size: 22px; width: 22px; height: 22px; }
      .clash-text {
        font-size: 0.85rem;
        color: #991b1b;
        strong { display: block; margin-bottom: 2px; }
        p { margin: 0 0 8px; }
      }
      .clash-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .btn-override { font-weight: 700; font-size: 0.78rem; }
    }

    /* Routine Section */
    .routine-section {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .section-title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    .title-with-badge {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .section-heading {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 6px;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .coverage-pill {
      font-size: 0.72rem;
      background: #f1f5f9;
      color: #475569;
      padding: 2px 8px;
      border-radius: 12px;
      font-weight: 600;
    }

    .add-period-toggle {
      background: #2563eb;
      color: #ffffff;
      border: none;
      font-size: 0.8rem;
      font-weight: 700;
      padding: 6px 14px;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      transition: background 0.15s;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { background: #1d4ed8; }
    }

    /* Add Period Drawer Card */
    .add-period-card {
      background: #ffffff;
      border: 2px solid #93c5fd;
      border-radius: 12px;
      padding: 16px;
      box-shadow: 0 8px 20px -4px rgba(37,99,235,0.12);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .form-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    .auto-fill-btn {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #93c5fd;
      color: #1d4ed8;
      font-size: 0.78rem;
      font-weight: 700;
      padding: 5px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: all 0.15s;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }
      &:hover { background: #dbeafe; border-color: #60a5fa; transform: translateY(-1px); }
    }

    .fac-label-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.76rem;
    }

    .fac-availability-tag {
      font-size: 0.74rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
      &.clash { color: #dc2626; }
      &.free { color: #16a34a; }
    }

    .input-clash {
      border-color: #f87171 !important;
      background: #fff5f5 !important;
    }

    .teacher-inline-clash-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 8px;
      padding: 8px 12px;
      margin-top: 4px;
      font-size: 0.8rem;
      color: #991b1b;
      gap: 8px;
      flex-wrap: wrap;

      .clash-inline-text {
        display: flex;
        align-items: center;
        gap: 6px;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #dc2626; flex-shrink: 0; }
      }

      .btn-quick-fix-teacher {
        background: #2563eb;
        color: #fff;
        border: none;
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 0.76rem;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        mat-icon { font-size: 14px; width: 14px; height: 14px; color: #fff; }
        &:hover { background: #1d4ed8; }
      }
    }

    .btn-pick-free {
      font-weight: 700;
      font-size: 0.78rem;
      background: #2563eb !important;
      color: #fff !important;
    }

    .form-title {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 700;
      color: #1e3a8a;
      display: flex;
      align-items: center;
      gap: 6px;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-label {
      font-size: 0.78rem;
      font-weight: 700;
      color: #334155;
    }

    .subject-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 4px;

      .curr-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 12px;
        mat-icon { font-size: 14px; width: 14px; height: 14px; color: #2563eb; }
      }
    }

    .subject-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 4px;
    }

    .subj-chip {
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      color: #334155;
      font-size: 0.76rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 14px;
      cursor: pointer;
      transition: all 0.15s;
      &:hover { background: #e2e8f0; }

      &.curriculum-chip {
        background: #eff6ff;
        border-color: #bfdbfe;
        color: #1e40af;
        font-weight: 700;
        &:hover { background: #dbeafe; }
      }

      &.active {
        background: #2563eb !important;
        color: #ffffff !important;
        border-color: #2563eb !important;
      }
    }

    .custom-input, .custom-select {
      width: 100%;
      box-sizing: border-box;
      padding: 8px 12px;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.88rem;
      color: #0f172a;
      outline: none;
      transition: border-color 0.15s;
      &:focus { border-color: #2563eb; }
    }

    .days-selection-card {
      background: #ffffff;
      border: 1.5px solid #bfdbfe;
      border-radius: 12px;
      padding: 14px 18px;
      margin-bottom: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
    }

    .days-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }

    .days-title-left {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .days-hdr-ic {
      color: #2563eb;
      font-size: 20px;
      width: 20px;
      height: 20px;
    }

    .days-selected-badge {
      background: #eff6ff;
      color: #1e40af;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 0.74rem;
      font-weight: 700;
      &.has-days {
        background: #ecfdf5;
        color: #065f46;
        border-color: #a7f3d0;
      }
    }

    .quick-days-btns {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .q-day-btn {
      background: #f8fafc;
      border: 1.5px solid #cbd5e1;
      color: #334155;
      font-size: 0.74rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 6px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s ease;
      &:hover {
        background: #e2e8f0;
        border-color: #94a3b8;
      }
      &.active {
        background: #1e40af !important;
        color: #ffffff !important;
        border-color: #1e40af !important;
        font-weight: 700 !important;
        box-shadow: 0 2px 4px rgba(30, 64, 175, 0.25);
      }
    }

    .q-mini-ic {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .days-pills {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 10px;
      width: 100%;
      @media (max-width: 640px) {
        grid-template-columns: repeat(3, 1fr);
      }
    }

    .day-pill {
      background: #f8fafc;
      border: 1.5px solid #cbd5e1;
      color: #475569;
      border-radius: 10px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      cursor: pointer;
      transition: all 0.15s ease;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
      &:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
      }
      &.selected {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%) !important;
        border-color: #1e40af !important;
        color: #ffffff !important;
        box-shadow: 0 4px 10px rgba(37, 99, 235, 0.35) !important;
        transform: translateY(-1px);
        .day-check-bullet {
          background: #ffffff !important;
          color: #2563eb !important;
        }
        .day-text {
          color: #ffffff !important;
        }
        .day-micro-state {
          color: #dbeafe !important;
        }
      }
    }

    .day-check-bullet {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #e2e8f0;
      color: #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
      mat-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        font-weight: bold;
      }
    }

    .day-text {
      font-size: 0.92rem;
      font-weight: 700;
    }

    .day-micro-state {
      font-size: 0.65rem;
      font-weight: 600;
      text-transform: uppercase;
      color: #94a3b8;
    }

    .period-chips {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: 6px;
      margin-bottom: 4px;
    }

    .p-chip {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 6px 8px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      cursor: pointer;
      transition: all 0.15s;
      .p-name { font-size: 0.74rem; font-weight: 700; color: #1e3a8a; }
      .p-time { font-size: 0.7rem; color: #64748b; }
      &:hover { background: #f1f5f9; border-color: #cbd5e1; }
      &.active {
        background: #eff6ff;
        border-color: #2563eb;
        .p-name { color: #1d4ed8; }
        .p-time { color: #2563eb; font-weight: 600; }
      }
      &.period-taken {
        border-color: #bfdbfe;
        background: #f8fafc;
      }
      &.is-activity-chip {
        background: #fdf4ff;
        border-color: #f0abfc;
        .p-name { color: #7e22ce; display: flex; align-items: center; gap: 3px; }
        .p-time { color: #a855f7; }
        .chip-act-icon { font-size: 13px; width: 13px; height: 13px; color: #a855f7; }
        &:hover { background: #fae8ff; border-color: #e879f9; }
        &.active {
          background: #f3e8ff;
          border-color: #a855f7;
          box-shadow: 0 0 0 2px rgba(168, 85, 247, 0.2);
          .p-name { color: #6b21a8; }
          .p-time { color: #7e22ce; font-weight: 600; }
        }
      }
    }

    .p-top-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
      margin-bottom: 2px;
    }

    .p-tag-pill {
      font-size: 0.65rem;
      font-weight: 700;
      color: #1e40af;
      background: #dbeafe;
      padding: 1px 5px;
      border-radius: 4px;
      &.free-tag {
        background: #dcfce7;
        color: #15803d;
      }
      &.act-tag {
        background: #f3e8ff;
        color: #7e22ce;
        border: 1px solid #d8b4fe;
      }
    }

    .subj-chip.already-configured {
      background: #f0fdf4 !important;
      border-color: #bbf7d0 !important;
      color: #166534 !important;
      .badge-done {
        font-size: 0.65rem;
        font-weight: 700;
        background: #dcfce7;
        color: #15803d;
        padding: 1px 5px;
        border-radius: 4px;
        margin-left: 4px;
      }
    }

    .subj-chip .badge-pending {
      font-size: 0.65rem;
      font-weight: 700;
      background: #eff6ff;
      color: #2563eb;
      padding: 1px 5px;
      border-radius: 4px;
      margin-left: 4px;
    }

    /* Dynamic Coaching Timing Card */
    .coaching-timing-card {
      background: #ffffff;
      border: 1.5px solid #bfdbfe;
      border-radius: 12px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      margin-bottom: 6px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
    }

    .coaching-duration-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;

      .c-label {
        font-size: 0.78rem;
        font-weight: 700;
        color: #1e3a8a;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; }
      }

      .c-dur-pills {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }

      .c-dur-btn {
        background: #f8fafc;
        border: 1.5px solid #cbd5e1;
        border-radius: 20px;
        padding: 5px 14px;
        font-size: 0.78rem;
        font-weight: 600;
        color: #334155;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: all 0.15s ease;
        &:hover {
          background: #eff6ff;
          border-color: #93c5fd;
        }
        &.active {
          background: linear-gradient(135deg, #059669 0%, #047857 100%) !important;
          color: #ffffff !important;
          border-color: #047857 !important;
          font-weight: 800 !important;
          box-shadow: 0 3px 8px rgba(5, 150, 105, 0.3) !important;
        }
      }

      .btn-chk-ic {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }

      .live-dur-badge {
        font-size: 0.74rem;
        color: #065f46;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        border-radius: 6px;
        padding: 3px 10px;
        font-weight: 700;
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        .badge-mini-ic { font-size: 14px; width: 14px; height: 14px; color: #059669; }
      }
    }

    .coaching-presets-row {
      display: flex;
      flex-direction: column;
      gap: 8px;

      .c-label {
        font-size: 0.78rem;
        font-weight: 700;
        color: #1e3a8a;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; }
      }

      .c-presets-wrap {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 8px;
        width: 100%;
      }

      .c-preset-pill {
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 0.78rem;
        font-weight: 600;
        color: #1e293b;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 3px;
        transition: all 0.15s ease;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
        text-align: left;

        .preset-pill-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
        }

        .pill-check-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
          color: #ffffff;
        }

        .preset-dur-sub {
          color: #64748b;
          font-weight: 500;
          font-size: 0.72rem;
        }

        &:hover {
          background: #f0fdf4;
          border-color: #93c5fd;
        }

        &.active {
          background: linear-gradient(135deg, #1e40af 0%, #1d4ed8 100%) !important;
          border: 1.5px solid #1e3a8a !important;
          color: #ffffff !important;
          box-shadow: 0 4px 10px rgba(30, 64, 175, 0.35) !important;
          transform: translateY(-1px);

          .preset-dur-sub {
            color: #dbeafe !important;
            font-weight: 700;
          }
        }
      }
    }

    .coaching-native-time-row {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 14px;
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 16px;

      @media (max-width: 600px) {
        grid-template-columns: 1fr;
        .c-to-sep { display: none; }
      }

      .c-time-field {
        display: flex;
        flex-direction: column;
        gap: 6px;

        label {
          font-size: 0.76rem;
          font-weight: 700;
          color: #1e3a8a;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .time-lbl-ic {
          font-size: 15px;
          width: 15px;
          height: 15px;
          color: #2563eb;
        }

        .c-native-input {
          border: 1.5px solid #cbd5e1;
          border-radius: 8px;
          padding: 8px 12px;
          font-size: 0.95rem;
          font-weight: 700;
          color: #0f172a;
          background: #ffffff;
          outline: none;
          transition: all 0.15s ease;
          &:focus {
            border-color: #2563eb;
            box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
          }
        }
      }

      .c-to-sep {
        font-size: 0.82rem;
        font-weight: 800;
        color: #2563eb;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        padding: 4px 12px;
        border-radius: 20px;
        text-transform: uppercase;
        margin-top: 20px;
      }
    }

    .active-time-banner {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1.5px solid #bfdbfe;
      border-radius: 10px;
      padding: 12px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;

      .at-left {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .at-ic {
        font-size: 26px;
        width: 26px;
        height: 26px;
        color: #2563eb;
        flex-shrink: 0;
      }

      .at-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .at-lbl {
        font-size: 0.74rem;
        font-weight: 700;
        color: #3b82f6;
        text-transform: uppercase;
      }

      .at-slot-val {
        font-size: 1.12rem;
        font-weight: 800;
        color: #1e3a8a;
      }

      .at-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .at-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 0.76rem;
        font-weight: 700;

        &.dur {
          background: #dcfce7;
          color: #166534;
          border: 1px solid #bbf7d0;
          mat-icon { font-size: 14px; width: 14px; height: 14px; color: #16a34a; }
        }

        &.days {
          background: #ffffff;
          color: #1e40af;
          border: 1px solid #bfdbfe;
          mat-icon { font-size: 14px; width: 14px; height: 14px; color: #2563eb; }
        }
      }
    }

    .slot-display-input {
      font-weight: 600;
      color: #1e3a8a;
      background: #eff6ff;
      border-color: #bfdbfe;
    }

    /* Coaching Scope Toggle Bar */
    .coaching-scope-toggle-bar {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 12px;
    }

    .scope-toggle-label {
      font-size: 0.76rem;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .scope-toggle-pills {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .scope-pill-btn {
      flex: 1;
      min-width: 220px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 8px 14px;
      border-radius: 8px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #64748b;
      }

      .mini-count-badge {
        font-size: 0.7rem;
        font-weight: 700;
        background: #e2e8f0;
        color: #1e293b;
        border-radius: 12px;
        padding: 2px 7px;
      }

      &:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
      }

      &.active {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-color: #2563eb;
        color: #1e40af;
        box-shadow: 0 2px 6px rgba(37,99,235,0.15);

        mat-icon {
          color: #2563eb;
        }

        .mini-count-badge {
          background: #2563eb;
          color: #ffffff;
        }
      }
    }

    .single-mode-helper {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 0.78rem;
      color: #166534;
      margin-bottom: 8px;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: #16a34a;
      }
    }

    .meta-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .meta-type-tag {
      font-size: 0.72rem;
      font-weight: 700;
      border-radius: 6px;
      padding: 2px 8px;
      display: inline-flex;
      align-items: center;
      gap: 4px;

      &.single {
        background: #dbeafe;
        color: #1e40af;
        border: 1px solid #bfdbfe;
      }

      &.combined {
        background: #ede9fe;
        color: #6b21a8;
        border: 1px solid #ddd6fe;
      }
    }

    /* 1-Click All Subjects Bar */
    .coaching-all-subjects-bar {
      margin-bottom: 8px;
    }

    .btn-all-subjects {
      width: 100%;
      background: linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%);
      border: 1.5px dashed #3b82f6;
      border-radius: 10px;
      padding: 10px 14px;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
      text-align: left;
      transition: all 0.2s ease;

      mat-icon {
        font-size: 24px;
        width: 24px;
        height: 24px;
        color: #2563eb;
        flex-shrink: 0;
      }

      .btn-all-text {
        display: flex;
        flex-direction: column;
        flex: 1;

        .all-title {
          font-size: 0.88rem;
          font-weight: 700;
          color: #1e3a8a;
        }

        .all-sub {
          font-size: 0.74rem;
          color: #475569;
          margin-top: 1px;
        }
      }

      .all-badge {
        font-size: 0.74rem;
        font-weight: 700;
        background: #dbeafe;
        color: #1e40af;
        border: 1px solid #bfdbfe;
        border-radius: 20px;
        padding: 3px 10px;
        white-space: nowrap;
      }

      &:hover {
        background: linear-gradient(135deg, #dbeafe 0%, #dcfce7 100%);
        border-color: #2563eb;
        transform: translateY(-1px);
        box-shadow: 0 3px 8px rgba(37,99,235,0.15);
      }

      &.active {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        border: 1.5px solid #1e3a8a;
        box-shadow: 0 4px 12px rgba(37,99,235,0.3);

        mat-icon { color: #fef08a; }

        .btn-all-text {
          .all-title { color: #ffffff; }
          .all-sub { color: #bfdbfe; }
        }

        .all-badge {
          background: rgba(255, 255, 255, 0.25);
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.4);
        }
      }
    }

    .coaching-subj-badge {
      background: #fdf4ff !important;
      color: #7e22ce !important;
      border-color: #f0abfc !important;
      mat-icon { color: #9333ea !important; }
    }

    .all-subjects-tag {
      background: #eff6ff !important;
      color: #1d4ed8 !important;
      border-color: #93c5fd !important;
      font-weight: 700 !important;
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 4px;
      border-top: 1px solid #f1f5f9;
      padding-top: 10px;
    }

    .save-slot-btn {
      background: #2563eb !important;
      color: #ffffff !important;
      font-weight: 700;
    }

    /* Routine Table */
    .routine-table-container {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      background: #ffffff;
    }

    .routine-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;

      th {
        background: #f8fafc;
        border-bottom: 1.5px solid #e2e8f0;
        padding: 10px 12px;
        text-align: left;
        font-weight: 700;
        color: #475569;
        font-size: 0.76rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        white-space: nowrap;
      }

      td {
        padding: 10px 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }

      tr:last-child td { border-bottom: none; }
      tr:hover td { background: #fafafa; }
      tr.is-ct-row td { background: #f0fdf4; }

      .col-slot { min-width: 162px; width: 170px; white-space: nowrap; }
      .col-subject { min-width: 130px; }
      .col-teacher { min-width: 195px; }
      .col-days { min-width: 190px; }
      .col-action { width: 76px; text-align: center; white-space: nowrap; }
    }

    .slot-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 700;
      color: #1e293b;
      font-size: 0.82rem;
      white-space: nowrap;
      background: #eff6ff;
      border: 1px solid #dbeafe;
      padding: 4px 10px;
      border-radius: 8px;
      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        line-height: 16px;
        flex-shrink: 0;
        color: #2563eb;
      }
    }
    .period-seq-chip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 1px 7px;
      border-radius: 999px;
      background: #2563eb;
      color: #ffffff;
      font-size: 0.72rem;
      font-weight: 800;
      flex-shrink: 0;
    }

    .subject-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-weight: 700;
      font-size: 0.8rem;
      padding: 3px 10px;
      border-radius: 6px;

      &.activity-tag {
        background: #fdf4ff;
        border-color: #f0abfc;
        color: #7e22ce;
      }
      .table-act-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #a855f7;
      }
    }

    .activity-slot-alert {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      background: linear-gradient(135deg, #fdf4ff 0%, #fae8ff 100%);
      border: 1px solid #f0abfc;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
      animation: fadeIn 0.2s ease-in-out;

      .act-alert-icon {
        background: #a855f7;
        color: #ffffff;
        border-radius: 8px;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }

      .act-alert-content {
        strong {
          color: #6b21a8;
          font-size: 0.83rem;
          display: block;
          margin-bottom: 2px;
        }
        p {
          color: #7e22ce;
          font-size: 0.77rem;
          margin: 0;
          line-height: 1.4;
        }
      }
    }

    .act-auto-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #f3e8ff;
      color: #7e22ce;
      border: 1px solid #d8b4fe;
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      margin-left: 8px;
      mat-icon { font-size: 14px; width: 14px; height: 14px; color: #a855f7; }
    }

    .activity-locked-input {
      background: #fdf4ff !important;
      border-color: #d8b4fe !important;
      color: #6b21a8 !important;
      font-weight: 700 !important;
      cursor: default;
    }

    .teacher-cell {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .t-avatar {
      width: 28px;
      height: 28px;
      border-radius: 6px;
      background: #e2e8f0;
      color: #334155;
      font-weight: 700;
      font-size: 0.75rem;
      display: flex;
      align-items: center;
      justify-content: center;
      &.ct-avatar {
        background: #16a34a;
        color: #ffffff;
      }
    }

    .t-info {
      display: flex;
      flex-direction: column;
    }

    .t-name {
      font-size: 0.85rem;
      color: #0f172a;
    }

    .t-sub {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .t-code {
      font-size: 0.72rem;
      color: #64748b;
      white-space: nowrap;
    }

    .ct-badge-pill {
      font-size: 0.65rem;
      background: #dcfce7;
      color: #15803d;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 4px;
      white-space: nowrap;
    }

    .days-badges {
      display: flex;
      gap: 4px;
      flex-wrap: nowrap;
      white-space: nowrap;
    }

    .day-chip {
      background: #f1f5f9;
      color: #334155;
      font-size: 0.7rem;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 4px;
    }

    .col-action { width: 90px; text-align: right; }

    .action-btn-group {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      justify-content: flex-end;
    }

    .edit-btn, .del-btn {
      width: 32px !important;
      height: 32px !important;
      min-width: 32px !important;
      padding: 0 !important;
      border-radius: 50% !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      outline: none !important;
      position: relative !important;

      .mat-mdc-button-persistent-ripple,
      .mat-mdc-focus-indicator {
        border-radius: 50% !important;
        inset: 0 !important;
        width: 32px !important;
        height: 32px !important;
      }
      .mat-mdc-button-persistent-ripple::before {
        display: none !important;
      }
      .mat-mdc-button-touch-target {
        display: none !important;
      }

      mat-icon {
        font-size: 18px !important;
        width: 18px !important;
        height: 18px !important;
        line-height: 18px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        padding: 0 !important;
      }
    }

    .edit-btn {
      color: #2563eb;
      &:hover { color: #1d4ed8; background: #eff6ff !important; }
    }

    .del-btn {
      color: #94a3b8;
      &:hover { color: #ef4444; background: #fee2e2 !important; }
    }

    /* Empty Routine */
    .empty-routine {
      text-align: center;
      padding: 36px 16px;
      background: #f8fafc;
      border: 1.5px dashed #cbd5e1;
      border-radius: 12px;
      .empty-icon mat-icon { font-size: 42px; width: 42px; height: 42px; color: #94a3b8; }
      h4 { margin: 8px 0 4px; font-size: 1rem; color: #1e293b; }
      p { margin: 0 0 16px; font-size: 0.84rem; color: #64748b; }
      .start-btn { font-weight: 700; background: #2563eb !important; color: #fff !important; }
    }

    /* Footer */
    .dialog-footer {
      border-top: 1px solid #e2e8f0;
      padding: 12px 22px;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-radius: 0 0 12px 12px;
    }

    .footer-note {
      font-size: 0.78rem;
      color: #64748b;
      display: flex;
      align-items: center;
      gap: 5px;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #3b82f6; }
    }
  `]
})
export class SectionRoutineDialogComponent implements OnInit {
  routine: SectionPeriodRoutineDto[] = [];
  loading = false;
  saving = false;
  showAddForm = false;
  clashWarning: string | null = null;
  editingPeriodId: string | null = null;

  readonly popularSubjects = [
    'Mathematics', 'English', 'Science', 'Hindi',
    'Social Science', 'Computer', 'Drawing', 'EVS', 'Moral Science'
  ];

  weeklyOffPattern = 'SundayOnly';
  weekDaysList: string[] = getWorkingShortDays('SundayOnly');
  schedulePresets: WorkingSchedulePresets = getWorkingSchedulePresets('SundayOnly');

  presetPeriods: { name: string; slot: string; isBreak?: boolean; slotType?: string }[] = [];

  isActivitySlot(p?: { name?: string; slot?: string; slotType?: string } | null): boolean {
    if (!p) return false;
    if (p.slotType && p.slotType !== 'Teaching' && p.slotType !== 'Break') return true;
    const n = (p.name || '').toLowerCase();
    return n.includes('dance') || n.includes('quiz') || n.includes('play') || n.includes('activity') || n.includes('assembly') || n.includes('singing') || n.includes('art') || n.includes('drawing') || n.includes('antakshri');
  }

  get currentSelectedSlotObj(): { name: string; slot: string; isBreak?: boolean; slotType?: string } | undefined {
    return this.presetPeriods.find(p => p.slot === this.selectedTimeSlot);
  }

  get isCurrentSelectedSlotActivity(): boolean {
    return this.isActivitySlot(this.currentSelectedSlotObj);
  }

  isSubjectActivity(subjectName?: string): boolean {
    if (!subjectName) return false;
    const s = subjectName.toLowerCase();
    const actSlot = this.presetPeriods.find(p => this.isActivitySlot(p) && p.name.toLowerCase() === s);
    if (actSlot) return true;
    return s.includes('dance') || s.includes('quiz') || s.includes('play') || s.includes('activity') || s.includes('assembly') || s.includes('singing') || s.includes('art') || s.includes('drawing') || s.includes('antakshri');
  }

  get isCoachingMode(): boolean {
    return !!this.data.batchId;
  }

  get isCoachingSingleClass(): boolean {
    return this.isCoachingMode && !!this.data.classId;
  }

  get isCoachingCombined(): boolean {
    return this.isCoachingMode && !this.data.classId;
  }

  coachingRoutineMode: 'single' | 'combined' = 'single';

  setCoachingRoutineMode(mode: 'single' | 'combined'): void {
    this.coachingRoutineMode = mode;
    this.clashWarning = null;

    if (mode === 'combined') {
      this.isAllSubjectsSelected = true;
      this.selectedMultiSubjects = this.displaySubjects.map(s => s.name);
      this.newSubject = 'All Subjects (सभी विषय - Complete Tuition)';
      if (this.mentorTeacherObj && !this.isTeacherClashed(this.mentorTeacherObj.id)) {
        this.selectedTeacherId = this.mentorTeacherObj.id;
      }
      this.selectedDays = [...this.weekDaysList];
      this.applyCoachingDuration(120);
    } else {
      // Single Subject Mode (Case 1: Individual slot per subject)
      this.isAllSubjectsSelected = false;
      this.selectedMultiSubjects = [];

      const targetSubj = this.displaySubjects.find(s => !this.isSubjectAssigned(s.name)) || this.displaySubjects[0];
      if (targetSubj) {
        this.pickSubject(targetSubj);
      } else {
        this.newSubject = '';
      }
      this.applyCoachingDuration(60);
    }
  }

  setTtsDays(): void {
    this.selectedDays = [...this.schedulePresets.evenDays];
  }

  get mentorTeacherFirstName(): string {
    return this.data.mentorTeacherName ? this.data.mentorTeacherName.split(' ')[0] : 'Mentor';
  }

  get mentorTeacherObj(): TeacherDto | undefined {
    if (!this.data.mentorTeacherId) return undefined;
    const mt = this.data.teachers.find(t => t.id === this.data.mentorTeacherId);
    return (mt && this.isTeachingStaff(mt)) ? mt : undefined;
  }

  quickPickMentorTeacher(): void {
    if (this.mentorTeacherObj && !this.isTeacherClashed(this.mentorTeacherObj.id)) {
      this.selectedTeacherId = this.mentorTeacherObj.id;
    }
  }

  // Coaching Flexible Timings State
  coachingStartTime = '17:00'; // 05:00 PM default for evening batches
  coachingEndTime = '19:00';   // 07:00 PM default (2 hrs)
  coachingSelectedDuration = 120; // in minutes (default 2 hrs)

  coachingDurationOptions = [
    { label: '45 Mins', minutes: 45 },
    { label: '1 Hour', minutes: 60 },
    { label: '1.5 Hours', minutes: 90 },
    { label: '2 Hours', minutes: 120 },
    { label: '2.5 Hours', minutes: 150 },
    { label: '3 Hours', minutes: 180 }
  ];

  coachingShiftPresets = [
    { label: '🌇 04:00 PM – 05:00 PM', duration: '1 hr', start: '16:00', end: '17:00', slotString: '04:00 PM - 05:00 PM' },
    { label: '🌇 04:00 PM – 06:00 PM', duration: '2 hrs', start: '16:00', end: '18:00', slotString: '04:00 PM - 06:00 PM' },
    { label: '🌆 05:00 PM – 06:30 PM', duration: '1.5 hrs', start: '17:00', end: '18:30', slotString: '05:00 PM - 06:30 PM' },
    { label: '🌆 05:00 PM – 07:00 PM', duration: '2 hrs', start: '17:00', end: '19:00', slotString: '05:00 PM - 07:00 PM' },
    { label: '🌙 06:00 PM – 08:00 PM', duration: '2 hrs', start: '18:00', end: '20:00', slotString: '06:00 PM - 08:00 PM' },
    { label: '🌅 06:30 AM – 08:30 AM', duration: '2 hrs', start: '06:30', end: '08:30', slotString: '06:30 AM - 08:30 AM' },
    { label: '☀️ 07:00 AM – 09:00 AM', duration: '2 hrs', start: '07:00', end: '09:00', slotString: '07:00 AM - 09:00 AM' }
  ];

  applyCoachingPreset(preset: { start: string; end: string; slotString: string }): void {
    this.coachingStartTime = preset.start;
    this.coachingEndTime = preset.end;
    this.selectedTimeSlot = preset.slotString;
    this.updateCoachingDurationFromTimes();
  }

  applyCoachingDuration(minutes: number): void {
    this.coachingSelectedDuration = minutes;
    if (this.coachingStartTime) {
      const [h, m] = this.coachingStartTime.split(':').map(Number);
      const startMin = h * 60 + m;
      const endMin = startMin + minutes;
      const endH = Math.floor(endMin / 60) % 24;
      const endM = endMin % 60;
      this.coachingEndTime = `${endH.toString().padStart(2, '0')}:${endM.toString().padStart(2, '0')}`;
      this.syncCoachingTimeSlot();
    }
  }

  onCoachingTimeChange(): void {
    this.syncCoachingTimeSlot();
    this.updateCoachingDurationFromTimes();
  }

  syncCoachingTimeSlot(): void {
    if (!this.coachingStartTime || !this.coachingEndTime) return;
    const s12 = this.formatTo12Hour(this.coachingStartTime);
    const e12 = this.formatTo12Hour(this.coachingEndTime);
    this.selectedTimeSlot = `${s12} - ${e12}`;
  }

  updateCoachingDurationFromTimes(): void {
    if (!this.coachingStartTime || !this.coachingEndTime) return;
    const [h1, m1] = this.coachingStartTime.split(':').map(Number);
    const [h2, m2] = this.coachingEndTime.split(':').map(Number);
    let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (diff < 0) diff += 24 * 60;
    this.coachingSelectedDuration = diff;
  }

  formatTo12Hour(t24: string): string {
    if (!t24) return '';
    const [hStr, mStr] = t24.split(':');
    let h = parseInt(hStr, 10);
    const m = mStr || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    return `${h.toString().padStart(2, '0')}:${m} ${ampm}`;
  }

  get coachingCalculatedDurationText(): string {
    if (!this.coachingStartTime || !this.coachingEndTime) return '';
    const [h1, m1] = this.coachingStartTime.split(':').map(Number);
    const [h2, m2] = this.coachingEndTime.split(':').map(Number);
    let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (diff < 0) diff += 24 * 60;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    if (mins === 0) return `${hrs} hr${hrs > 1 ? 's' : ''}`;
    if (hrs === 0) return `${mins} mins`;
    return `${hrs} hr${hrs > 1 ? 's' : ''} ${mins} mins`;
  }

  parseSlotToCoachingTimes(slot: string): void {
    if (!slot) return;
    const parts = slot.split('-').map(s => s.trim());
    if (parts.length === 2) {
      const t1 = this.parse12To24(parts[0]);
      const t2 = this.parse12To24(parts[1]);
      if (t1 && t2) {
        this.coachingStartTime = t1;
        this.coachingEndTime = t2;
        this.updateCoachingDurationFromTimes();
      }
    }
  }

  parse12To24(t12: string): string | null {
    const match = t12.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = match[2];
    const ampm = match[3].toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return `${h.toString().padStart(2, '0')}:${m}`;
  }

  newSubject = '';
  selectedTeacherId = '';
  selectedDays: string[] = [...getWorkingShortDays('SundayOnly')];
  selectedTimeSlot = '';

  classSubjects: ClassSubjectDto[] = [];
  loadingClassSubjects = false;
  allSchoolRoutines: SectionPeriodRoutineDto[] = [];

  constructor(
    public dialogRef: MatDialogRef<SectionRoutineDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SectionRoutineDialogData,
    private schoolService: SchoolService,
    private subjectsService: SubjectsService,
    private batchesService: BatchesService,
    private confirmDialog: ConfirmDialogService,
    private http: HttpClient
  ) {
    if (data?.weeklyOffPattern) {
      this.applyWeeklyOffPattern(data.weeklyOffPattern);
    }
  }

  displaySubjects: { name: string; teacherId?: string; isCurriculum: boolean }[] = [];

  updateDisplaySubjects(): void {
    if (this.isCoachingMode && this.data.batchSubjects) {
      const batchSubjs = this.data.batchSubjects.split(',')
        .map(s => s.trim())
        .filter(s => s.length > 0);
      if (batchSubjs.length > 0) {
        this.displaySubjects = batchSubjs.map(name => {
          const matched = this.classSubjects.find(cs => cs.subjectName.toLowerCase() === name.toLowerCase());
          return {
            name,
            teacherId: matched?.teacherId || (this.data.mentorTeacherId || undefined),
            isCurriculum: true
          };
        });
        return;
      }
    }

    if (this.classSubjects && this.classSubjects.length > 0) {
      this.displaySubjects = this.classSubjects.map(cs => ({
        name: cs.subjectName,
        teacherId: cs.teacherId,
        isCurriculum: true
      }));
    } else {
      this.displaySubjects = this.popularSubjects.map(s => ({
        name: s,
        isCurriculum: false
      }));
    }
  }

  trackBySubject(index: number, item: { name: string; teacherId?: string; isCurriculum: boolean }): string {
    return item ? item.name : `${index}`;
  }

  trackByTeacherId(index: number, item: TeacherDto): string {
    return item ? item.id : `${index}`;
  }

  private normalizeSlot(s?: string): string {
    return (s || '').replace(/[\u2010-\u2015\u2212–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  private normalizeDay(d: string): string {
    return d.trim().substring(0, 3).toLowerCase();
  }

  isAllSubjectsSelected = false;
  selectedMultiSubjects: string[] = [];

  toggleAllSubjects(): void {
    if (this.isAllSubjectsSelected) {
      this.isAllSubjectsSelected = false;
      this.selectedMultiSubjects = [];
      this.newSubject = '';
    } else {
      this.isAllSubjectsSelected = true;
      this.selectedMultiSubjects = this.displaySubjects.map(s => s.name);
      this.newSubject = 'All Subjects (सभी विषय - Complete Tuition)';

      // Auto-prefill Mentor Teacher (e.g. Pawan Yadav)
      if (this.mentorTeacherObj && !this.isTeacherClashed(this.mentorTeacherObj.id)) {
        this.selectedTeacherId = this.mentorTeacherObj.id;
      }

      // Auto-prefill Daily active working days
      this.selectedDays = [...this.weekDaysList];

      // Auto-prefill 2hr evening timing if empty
      if (!this.selectedTimeSlot) {
        this.coachingStartTime = '17:00';
        this.coachingEndTime = '19:00';
        this.coachingSelectedDuration = 120;
        this.syncCoachingTimeSlot();
      }
    }
  }

  isSubjectPillActive(name: string): boolean {
    if (this.coachingRoutineMode === 'combined' && this.isAllSubjectsSelected) return true;
    if (this.coachingRoutineMode === 'single') {
      return !!(this.newSubject && this.newSubject.trim().toLowerCase() === name.trim().toLowerCase());
    }
    if (this.isAllSubjectsSelected) return true;
    if (this.selectedMultiSubjects.length > 0) {
      return this.selectedMultiSubjects.some(s => s.toLowerCase() === name.toLowerCase());
    }
    return !!(this.newSubject && this.newSubject.trim().toLowerCase() === name.trim().toLowerCase());
  }

  isSubjectAllSubjects(subj?: string): boolean {
    if (!subj) return false;
    return subj.toLowerCase().includes('all subjects');
  }

  isSubjectAssigned(subjectName: string): boolean {
    if (!subjectName) return false;
    const nameNorm = subjectName.trim().toLowerCase();
    return this.routine.some(r => {
      if (this.editingPeriodId && r.id === this.editingPeriodId) return false;
      const rSubj = (r.subject || '').trim().toLowerCase();
      if (rSubj === nameNorm) return true;
      if (this.coachingRoutineMode === 'combined' && rSubj.includes('all subjects')) return true;
      return false;
    });
  }

  isPeriodAssigned(slot: string): boolean {
    if (!slot) return false;
    const slotNorm = this.normalizeSlot(slot);
    return this.routine.some(r => 
      this.normalizeSlot(r.timeSlot) === slotNorm && 
      (!this.editingPeriodId || r.id !== this.editingPeriodId)
    );
  }

  getPeriodSubjectName(slot: string): string | null {
    if (!slot) return null;
    const slotNorm = this.normalizeSlot(slot);
    const found = this.routine.find(r => 
      this.normalizeSlot(r.timeSlot) === slotNorm && 
      (!this.editingPeriodId || r.id !== this.editingPeriodId)
    );
    return found ? found.subject : null;
  }

  getTeacherClash(teacherId: string): string | null {
    if (!teacherId || !this.selectedTimeSlot) return null;
    const currentSlotNorm = this.normalizeSlot(this.selectedTimeSlot);
    const selectedDaysNorm = this.selectedDays.map(d => this.normalizeDay(d));

    const clash = this.allSchoolRoutines.find(r => {
      if (r.teacherId !== teacherId) return false;
      if (this.editingPeriodId && r.id === this.editingPeriodId) return false;

      const rSlotNorm = this.normalizeSlot(r.timeSlot);
      if (rSlotNorm !== currentSlotNorm) return false;

      const rDays = this.getDaysArray(r.daysOfWeek).map(d => this.normalizeDay(d));
      return selectedDaysNorm.some(d => rDays.includes(d));
    });

    if (clash) {
      const clsName = clash.className ? `${clash.className} - ${clash.sectionName}` : 'Another class';
      return `${clsName} (${clash.subject})`;
    }
    return null;
  }

  isTeacherClashed(teacherId: string): boolean {
    return this.getTeacherClash(teacherId) !== null;
  }

  get selectedTeacherClash(): string | null {
    return this.selectedTeacherId ? this.getTeacherClash(this.selectedTeacherId) : null;
  }

  get selectedTeacherObj(): TeacherDto | undefined {
    return (this.data.teachers || []).find(t => t.id === this.selectedTeacherId);
  }

  get availableTeachers(): TeacherDto[] {
    const list = (this.data.teachers || []).filter(t => t.isActive && this.isTeachingStaff(t));
    return list.filter(t => !this.isTeacherClashed(t.id));
  }

  get busyTeachers(): TeacherDto[] {
    const list = (this.data.teachers || []).filter(t => t.isActive && this.isTeachingStaff(t));
    return list.filter(t => this.isTeacherClashed(t.id));
  }

  get availableNonCtTeachers(): TeacherDto[] {
    return this.nonCtTeachers.filter(t => !this.isTeacherClashed(t.id));
  }

  get busyNonCtTeachers(): TeacherDto[] {
    return this.nonCtTeachers.filter(t => this.isTeacherClashed(t.id));
  }

  pickFirstAvailableTeacher(): void {
    this.clashWarning = null;
    if (this.isCoachingMode && this.mentorTeacherObj && !this.isTeacherClashed(this.mentorTeacherObj.id)) {
      this.selectedTeacherId = this.mentorTeacherObj.id;
      return;
    }
    if (!this.isCoachingMode && this.classTeacherObj && !this.isTeacherClashed(this.classTeacherObj.id)) {
      this.selectedTeacherId = this.classTeacherObj.id;
      return;
    }
    const free = this.availableNonCtTeachers;
    if (free.length > 0) {
      this.selectedTeacherId = free[0].id;
      return;
    }
    const anyFree = this.availableTeachers;
    if (anyFree.length > 0) {
      this.selectedTeacherId = anyFree[0].id;
    }
  }

  onSelectPeriodSlot(slot: string): void {
    this.selectedTimeSlot = slot;
    this.clashWarning = null;

    const matchedPeriod = this.presetPeriods.find(p => p.slot === slot);
    if (matchedPeriod && this.isActivitySlot(matchedPeriod)) {
      // 🎯 SMART AUTO-MAPPING: Automatically pre-fill and lock Subject to the activity name!
      this.newSubject = matchedPeriod.name;
    } else {
      // If switching back from an activity slot to a regular teaching slot,
      // and newSubject was the activity name, restore first unassigned academic subject!
      const isCurSubjActivity = this.presetPeriods.some(p => this.isActivitySlot(p) && p.name === this.newSubject);
      if (isCurSubjActivity) {
        const nextSubj = this.displaySubjects.find(s => !this.isSubjectAssigned(s.name)) || this.displaySubjects[0];
        this.newSubject = nextSubj ? nextSubj.name : '';
      }
    }

    if (this.selectedTeacherId && this.isTeacherClashed(this.selectedTeacherId)) {
      this.pickFirstAvailableTeacher();
    }
  }

  pickSubject(item: { name: string; teacherId?: string; isCurriculum: boolean }): void {
    if (this.isCoachingMode && this.coachingRoutineMode === 'single') {
      // 🎯 CASE 1: Single Class Coaching Batch - Single subject selection!
      this.isAllSubjectsSelected = false;
      this.selectedMultiSubjects = [item.name];
      this.newSubject = item.name;

      if (item.teacherId && !this.isTeacherClashed(item.teacherId)) {
        this.selectedTeacherId = item.teacherId;
      } else if (this.mentorTeacherObj && !this.isTeacherClashed(this.mentorTeacherObj.id)) {
        this.selectedTeacherId = this.mentorTeacherObj.id;
      } else {
        this.pickFirstAvailableTeacher();
      }
      return;
    }

    if (this.isAllSubjectsSelected) {
      // Switching from "All Subjects" to individual subject
      this.isAllSubjectsSelected = false;
      this.selectedMultiSubjects = [item.name];
      this.newSubject = item.name;
    } else {
      if (this.isCoachingMode) {
        // Multi/combined mode: multi-select chips
        const idx = this.selectedMultiSubjects.findIndex(s => s.toLowerCase() === item.name.toLowerCase());
        if (idx !== -1) {
          this.selectedMultiSubjects.splice(idx, 1);
        } else {
          this.selectedMultiSubjects.push(item.name);
        }
        if (this.selectedMultiSubjects.length === 0) {
          this.newSubject = '';
        } else if (this.selectedMultiSubjects.length === 1) {
          this.newSubject = this.selectedMultiSubjects[0];
        } else if (this.selectedMultiSubjects.length === this.displaySubjects.length && this.displaySubjects.length > 1) {
          this.isAllSubjectsSelected = true;
          this.newSubject = 'All Subjects (सभी विषय - Complete Tuition)';
        } else {
          this.newSubject = this.selectedMultiSubjects.join(' + ');
        }
      } else {
        // School mode: 100% UNTOUCHED single selection
        if (this.newSubject && this.newSubject.trim().toLowerCase() === (item.name || '').trim().toLowerCase()) {
          this.newSubject = '';
        } else {
          this.newSubject = item.name;
        }
      }
    }

    this.clashWarning = null;

    if (!this.isCoachingMode) {
      // Auto-assign next free TEACHING period if current period is already taken OR is an activity slot
      const curSlotObj = this.presetPeriods.find(p => p.slot === this.selectedTimeSlot);
      if (this.isPeriodAssigned(this.selectedTimeSlot) || this.isActivitySlot(curSlotObj)) {
        const nextFreeTeachingPeriod = this.presetPeriods.find(p => !this.isActivitySlot(p) && !this.isPeriodAssigned(p.slot));
        if (nextFreeTeachingPeriod) {
          this.selectedTimeSlot = nextFreeTeachingPeriod.slot;
        }
      }
    }

    if (item.teacherId && !this.isTeacherClashed(item.teacherId)) {
      this.selectedTeacherId = item.teacherId;
    } else {
      this.pickFirstAvailableTeacher();
    }
  }

  autoFillNextSlot(): void {
    this.clashWarning = null;

    // 1. Next Unassigned Academic Subject
    const unassignedSubj = this.displaySubjects.find(s => !this.isSubjectAssigned(s.name));

    // 2. Next Unassigned Teaching Period Slot (skipping Activity slots like Dance)
    const unassignedTeachingPeriod = this.presetPeriods.find(p => !this.isActivitySlot(p) && !this.isPeriodAssigned(p.slot));

    if (unassignedSubj && unassignedTeachingPeriod) {
      this.newSubject = unassignedSubj.name;
      this.selectedTimeSlot = unassignedTeachingPeriod.slot;

      // Faculty: If subject's curriculum teacher is available, use them; otherwise pick first available teacher!
      if (unassignedSubj.teacherId && !this.isTeacherClashed(unassignedSubj.teacherId)) {
        this.selectedTeacherId = unassignedSubj.teacherId;
      } else {
        this.pickFirstAvailableTeacher();
      }
      return;
    }

    // 3. If all teaching periods are assigned, check if an Activity slot is pending
    const unassignedActivityPeriod = this.presetPeriods.find(p => this.isActivitySlot(p) && !this.isPeriodAssigned(p.slot));
    if (unassignedActivityPeriod) {
      this.selectedTimeSlot = unassignedActivityPeriod.slot;
      this.newSubject = unassignedActivityPeriod.name;
      this.pickFirstAvailableTeacher();
      return;
    }

    // Fallback if everything is filled
    const fallbackPeriod = this.presetPeriods[0];
    if (fallbackPeriod) {
      this.selectedTimeSlot = fallbackPeriod.slot;
    }
    const fallbackSubj = this.displaySubjects[0];
    if (fallbackSubj) {
      this.newSubject = fallbackSubj.name;
    }
    this.pickFirstAvailableTeacher();
  }

  toggleAddForm(): void {
    this.showAddForm = !this.showAddForm;
    if (this.showAddForm && !this.editingPeriodId) {
      if (this.isCoachingMode && this.coachingRoutineMode === 'single') {
        const nextSubj = this.displaySubjects.find(s => !this.isSubjectAssigned(s.name)) || this.displaySubjects[0];
        if (nextSubj) {
          this.pickSubject(nextSubj);
        }
      } else {
        this.autoFillNextSlot();
      }
    }
  }

  isTeachingStaff(t: any): boolean {
    if (!t) return false;
    const st = (t.staffType || '').toString().toLowerCase();
    if (st === 'nonteaching' || st.includes('non') || st === '2' || t.staffType === 2) return false;
    const dept = (t.department || '').toLowerCase();
    const desig = (t.designation || '').toLowerCase();
    const code = (t.employeeCode || '').toLowerCase();
    const name = (t.fullName || '').toLowerCase();
    if (code.startsWith('hr') || name.includes('(hr') || name.includes('hr manager') || dept.includes('hr') || dept.includes('human resource') || desig.includes('hr') || desig.includes('accountant') || desig.includes('receptionist') || desig.includes('driver')) {
      return false;
    }
    return true;
  }

  ngOnInit() {
    this.loadWeeklyOffPolicy();
    this.updateDisplaySubjects();
    this.loadRoutine();
    this.loadPeriodSlots();
    this.loadAllSchoolRoutines();
    this.loadClassSubjects();

    if (this.isCoachingMode) {
      this.syncCoachingTimeSlot();
      const initialMode = this.isCoachingSingleClass ? 'single' : 'combined';
      this.setCoachingRoutineMode(initialMode);
    } else if (this.data.classTeacherId && this.classTeacherObj) {
      this.selectedTeacherId = this.data.classTeacherId;
    } else {
      this.selectedTeacherId = '';
    }
  }

  loadWeeklyOffPolicy(): void {
    this.http.get<any>(`${API_BASE}/attendance/settings`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: s => {
        const pattern = this.isCoachingMode
          ? (s?.coachingWeeklyOffPattern || s?.studentWeeklyOffPattern || 'SundayOnly')
          : (s?.studentWeeklyOffPattern || 'SundayOnly');
        this.applyWeeklyOffPattern(pattern);
      },
      error: () => {}
    });
  }

  private applyWeeklyOffPattern(pattern: string): void {
    const prevAll = [...this.weekDaysList];
    this.weeklyOffPattern = pattern || 'SundayOnly';
    this.weekDaysList = getWorkingShortDays(this.weeklyOffPattern);
    this.schedulePresets = getWorkingSchedulePresets(this.weeklyOffPattern);
    if (!this.editingPeriodId) {
      const wasAllSelected = this.selectedDays.length === prevAll.length && prevAll.every(d => this.selectedDays.includes(d));
      if (wasAllSelected || this.selectedDays.length === 0) {
        this.selectedDays = [...this.weekDaysList];
      }
    }
  }

  loadPeriodSlots(): void {
    const branchId = this.data.branchId || null;
    this.schoolService.getPeriodSlots(branchId, true).subscribe({
      next: (slots) => {
        if (slots && slots.length > 0) {
          const teachingSlots = slots
            .filter(s => !s.isBreak)
            .map(s => ({
              name: s.name,
              slot: s.timeSlot,
              isBreak: s.isBreak,
              slotType: s.slotType || (s.isBreak ? 'Break' : 'Teaching')
            }));

          if (teachingSlots.length > 0) {
            this.presetPeriods = teachingSlots;

            if (!this.editingPeriodId) {
              const unassignedTeaching = this.presetPeriods.find(p => !this.isActivitySlot(p) && !this.isPeriodAssigned(p.slot))
                || this.presetPeriods.find(p => !this.isPeriodAssigned(p.slot))
                || this.presetPeriods[0];
              this.selectedTimeSlot = unassignedTeaching.slot;
              if (this.isActivitySlot(unassignedTeaching)) {
                this.newSubject = unassignedTeaching.name;
              }
            }
          }
        }
      },
      error: () => {}
    });
  }

  loadAllSchoolRoutines(): void {
    this.schoolService.getAllSectionRoutines().subscribe({
      next: (routines) => {
        if (routines && routines.length > 0) {
          this.allSchoolRoutines = routines;
          this.autoSelectFreeSlotIfEmpty();
        } else {
          this.fallbackLoadAllRoutines();
        }
      },
      error: () => {
        this.fallbackLoadAllRoutines();
      }
    });
  }

  fallbackLoadAllRoutines(): void {
    this.schoolService.getClasses(false).subscribe({
      next: (classes) => {
        const sections: { id: string; className: string; secName: string }[] = [];
        (classes || []).forEach(c => {
          (c.sections || []).forEach(s => {
            sections.push({ id: s.id, className: c.name, secName: s.name });
          });
        });

        if (sections.length === 0) {
          this.allSchoolRoutines = [];
          return;
        }

        forkJoin(
          sections.map(sec => 
            this.schoolService.getSectionRoutine(sec.id).pipe(
              map(arr => (arr || []).map(r => ({
                ...r,
                className: r.className || sec.className,
                sectionName: r.sectionName || sec.secName
              }))),
              catchError(() => of([]))
            )
          )
        ).subscribe(results => {
          this.allSchoolRoutines = results.flat();
          this.autoSelectFreeSlotIfEmpty();
        });
      },
      error: () => {
        this.allSchoolRoutines = [];
      }
    });
  }

  autoSelectFreeSlotIfEmpty(): void {
    if (!this.editingPeriodId) {
      if (!this.selectedTeacherId || this.isTeacherClashed(this.selectedTeacherId)) {
        this.pickFirstAvailableTeacher();
      }
    }
  }

  loadClassSubjects(): void {
    if (!this.data.classId) {
      this.updateDisplaySubjects();
      return;
    }
    this.loadingClassSubjects = true;
    this.subjectsService.getClassSubjects(this.data.classId).subscribe({
      next: (subs) => {
        this.loadingClassSubjects = false;
        this.classSubjects = subs || [];
        this.updateDisplaySubjects();
        if (this.isCoachingMode && this.coachingRoutineMode === 'single' && !this.editingPeriodId && !this.newSubject) {
          const targetSubj = this.displaySubjects.find(s => !this.isSubjectAssigned(s.name)) || this.displaySubjects[0];
          if (targetSubj) {
            this.pickSubject(targetSubj);
          }
        }
      },
      error: () => {
        this.loadingClassSubjects = false;
        this.classSubjects = [];
        this.updateDisplaySubjects();
      }
    });
  }

  private parseSlotStartMinutes(timeSlot?: string | null): number {
    if (!timeSlot) return Number.MAX_SAFE_INTEGER;
    const startPart = timeSlot.split('-')[0].trim();
    const m = startPart.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!m) return Number.MAX_SAFE_INTEGER;
    let hr = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const mer = (m[3] || '').toUpperCase();
    if (mer === 'PM' && hr < 12) hr += 12;
    if (mer === 'AM' && hr === 12) hr = 0;
    return hr * 60 + min;
  }

  private sortRoutineChronologically(): void {
    this.routine = [...(this.routine || [])].sort((a, b) => {
      const diff = this.parseSlotStartMinutes(a.timeSlot) - this.parseSlotStartMinutes(b.timeSlot);
      if (diff !== 0) return diff;
      return (a.subject || '').localeCompare(b.subject || '');
    });
  }

  loadRoutine() {
    this.loading = true;
    if (this.data.batchId) {
      this.batchesService.getBatchRoutine(this.data.batchId).subscribe({
        next: (res) => {
          this.routine = res || [];
          this.sortRoutineChronologically();
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
      return;
    }

    if (this.data.sectionId) {
      this.schoolService.getSectionRoutine(this.data.sectionId).subscribe({
        next: (res) => {
          this.routine = res || [];
          this.sortRoutineChronologically();
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
    } else {
      this.loading = false;
    }
  }

  get classTeacherFirstName(): string {
    return this.data.classTeacherName ? this.data.classTeacherName.split(' ')[0] : 'Class Teacher';
  }

  get classTeacherObj(): TeacherDto | undefined {
    if (!this.data.classTeacherId) return undefined;
    const ct = this.data.teachers.find(t => t.id === this.data.classTeacherId);
    return (ct && this.isTeachingStaff(ct)) ? ct : undefined;
  }

  get nonCtTeachers(): TeacherDto[] {
    const list = (this.data.teachers || []).filter(t => t.isActive && this.isTeachingStaff(t));
    if (!this.data.classTeacherId) return list;
    return list.filter(t => t.id !== this.data.classTeacherId);
  }

  get uniqueSubjects(): string[] {
    const s = new Set<string>();
    this.routine.forEach(r => s.add(r.subject));
    return Array.from(s);
  }

  get isClassTeacherAssignedToPeriod(): boolean {
    if (!this.data.classTeacherId) return false;
    return this.routine.some(r => r.teacherId === this.data.classTeacherId);
  }

  quickPickClassTeacher() {
    if (this.data.classTeacherId) {
      this.selectedTeacherId = this.data.classTeacherId;
      this.showAddForm = true;
    }
  }

  isDaySelected(day: string): boolean {
    return this.selectedDays.includes(day);
  }

  toggleDay(day: string) {
    if (this.selectedDays.includes(day)) {
      this.selectedDays = this.selectedDays.filter(d => d !== day);
    } else {
      this.selectedDays = [...this.selectedDays, day];
    }
  }

  setAllDays() {
    this.selectedDays = [...this.schedulePresets.allDays];
  }

  setWeekdays() {
    this.selectedDays = [...this.schedulePresets.fiveDayDays];
  }

  setAltDays() {
    this.selectedDays = [...this.schedulePresets.oddDays];
  }

  isPresetActive(preset: 'all' | 'weekdays' | 'mwf' | 'tts'): boolean {
    if (!this.selectedDays || this.selectedDays.length === 0) return false;
    const map: Record<'all' | 'weekdays' | 'mwf' | 'tts', string[]> = {
      all: this.schedulePresets.allDays,
      weekdays: this.schedulePresets.fiveDayDays,
      mwf: this.schedulePresets.oddDays,
      tts: this.schedulePresets.evenDays
    };
    const target = map[preset] || [];
    return target.length > 0 && this.selectedDays.length === target.length && target.every(d => this.selectedDays.includes(d));
  }

  isShiftPresetActive(sp: { start: string; end: string; slotString?: string }): boolean {
    if (this.coachingStartTime === sp.start && this.coachingEndTime === sp.end) {
      return true;
    }
    if (this.selectedTimeSlot && sp.slotString) {
      const clean = (s: string) => s.replace(/[\s\u2013\u2014-]+/g, '').toLowerCase();
      if (clean(this.selectedTimeSlot) === clean(sp.slotString)) {
        return true;
      }
    }
    return false;
  }

  getDaysArray(daysStr?: string): string[] {
    if (!daysStr) return [];
    return daysStr.split(',').map(s => s.trim()).filter(s => s.length > 0);
  }

  editPeriod(item: SectionPeriodRoutineDto) {
    this.editingPeriodId = item.id;
    this.newSubject = item.subject;
    if (item.subject && item.subject.toLowerCase().includes('all subjects')) {
      if (this.isCoachingMode) {
        this.coachingRoutineMode = 'combined';
      }
      this.isAllSubjectsSelected = true;
      this.selectedMultiSubjects = this.displaySubjects.map(s => s.name);
    } else if (item.subject && item.subject.includes('+')) {
      if (this.isCoachingMode) {
        this.coachingRoutineMode = 'combined';
      }
      this.isAllSubjectsSelected = false;
      this.selectedMultiSubjects = item.subject.split('+').map(s => s.trim());
    } else {
      if (this.isCoachingMode) {
        this.coachingRoutineMode = 'single';
      }
      this.isAllSubjectsSelected = false;
      this.selectedMultiSubjects = item.subject ? [item.subject] : [];
    }
    this.selectedTeacherId = item.teacherId;
    this.selectedTimeSlot = item.timeSlot || '08:00 AM - 08:45 AM';
    if (this.isCoachingMode && item.timeSlot) {
      this.parseSlotToCoachingTimes(item.timeSlot);
    }
    this.selectedDays = this.getDaysArray(item.daysOfWeek);
    this.clashWarning = null;
    this.showAddForm = true;
  }

  resetForm() {
    this.newSubject = '';
    this.isAllSubjectsSelected = false;
    this.selectedMultiSubjects = [];
    this.editingPeriodId = null;
    this.clashWarning = null;
    this.showAddForm = false;
  }

  submitPeriod(allowOverride: boolean = false) {
    if (!this.newSubject.trim()) {
      this.confirmDialog.alert('Subject Required (विषय आवश्यक)', 'कृपया विषय (Subject) चुनें या नाम टाइप करें।', 'warning');
      return;
    }
    if (!this.selectedTeacherId) {
      this.confirmDialog.alert('Teacher Required (अध्यापक आवश्यक)', 'कृपया अध्यापक (Faculty Member) का चयन करें।', 'warning');
      return;
    }
    if (this.selectedDays.length === 0) {
      this.confirmDialog.alert('Days Required (दिन आवश्यक)', 'कृपया कम से कम एक दिन (Scheduled Days) चुनें।', 'warning');
      return;
    }
    if (!this.selectedTimeSlot.trim()) {
      this.confirmDialog.alert('Timing Required (समय आवश्यक)', 'कृपया Period / Timing Slot चुनें।', 'warning');
      return;
    }

    // 1. Conflict Check in the same section (exclude the one currently being edited)
    const normalizeSlot = (s?: string) => (s || '').replace(/[\u2010-\u2015\u2212–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
    const normalizeDay = (d: string) => d.trim().substring(0, 3).toLowerCase();

    const selectedSlotNorm = normalizeSlot(this.selectedTimeSlot);
    const selectedDaysNorm = this.selectedDays.map(normalizeDay);

    const sameSectionClash = this.routine.find(p => {
      if (this.editingPeriodId && p.id === this.editingPeriodId) return false;
      const pSlotNorm = normalizeSlot(p.timeSlot);
      if (pSlotNorm !== selectedSlotNorm) return false;

      const pDays = this.getDaysArray(p.daysOfWeek).map(normalizeDay);
      return selectedDaysNorm.some(d => pDays.includes(d));
    });

    if (sameSectionClash && !allowOverride) {
      const isDiffTeacher = sameSectionClash.teacherId !== this.selectedTeacherId;
      if (isDiffTeacher) {
        const newTeacher = (this.data.teachers || []).find(t => t.id === this.selectedTeacherId);
        const newTeacherName = newTeacher?.fullName || 'New Faculty';

        this.confirmDialog.confirm(
          'Slot Conflict: Replace Faculty? (अध्यापक बदलें)',
          `इस Class में इस समय (${sameSectionClash.timeSlot || this.selectedTimeSlot}) पर पहले से ${sameSectionClash.teacherName} [${sameSectionClash.subject}] पढ़ा रहे हैं।\n\nक्या आप ${sameSectionClash.teacherName} की जगह "${newTeacherName}" को इस Period में Replace (अध्यापक बदलना) करना चाहते हैं?`,
          'Yes, Replace Faculty',
          'Cancel',
          'warning'
        ).subscribe(confirmed => {
          if (confirmed) {
            this.executeSave(allowOverride, sameSectionClash.id);
          }
        });
        return;
      } else {
        const msg = `इस Class में इस समय (${sameSectionClash.timeSlot || this.selectedTimeSlot}) पर ${sameSectionClash.teacherName} पहले से ही [${sameSectionClash.subject}] पढ़ा रहे हैं।\n\nकृपया दूसरा Period / Time Slot चुनें।`;
        this.clashWarning = msg;
        this.confirmDialog.alert('Period Already Occupied (समय पहले से तय है)', msg, 'warning');
        return;
      }
    }

    this.executeSave(allowOverride);
  }

  private executeSave(allowOverride: boolean, replaceId?: string) {
    this.saving = true;
    this.clashWarning = null;

    const payload: CreateSectionPeriodRequestDto = {
      teacherId: this.selectedTeacherId,
      subject: this.newSubject.trim(),
      daysOfWeek: this.selectedDays.join(', '),
      timeSlot: this.selectedTimeSlot.trim(),
      allowClashOverride: allowOverride,
      replaceExistingAssignmentId: replaceId
    };

    if (this.data.batchId) {
      if (this.editingPeriodId) {
        this.batchesService.updateBatchPeriod(this.editingPeriodId, payload).subscribe({
          next: (updated) => {
            this.saving = false;
            const idx = this.routine.findIndex(r => r.id === updated.id);
            if (idx !== -1) {
              this.routine[idx] = updated;
            } else {
              this.routine.push(updated);
            }
            this.resetForm();
          },
          error: (err) => this.handleSaveError(err)
        });
      } else {
        this.batchesService.addBatchPeriod(this.data.batchId, payload).subscribe({
          next: (res) => {
            this.saving = false;
            const idx = this.routine.findIndex(r => r.id === res.id);
            if (idx !== -1) {
              this.routine[idx] = res;
            } else {
              this.routine.push(res);
            }
            this.resetForm();
          },
          error: (err) => this.handleSaveError(err)
        });
      }
      return;
    }

    if (this.editingPeriodId) {
      this.schoolService.updateSectionPeriod(this.editingPeriodId, payload).subscribe({
        next: (updated) => {
          this.saving = false;
          const idx = this.routine.findIndex(r => r.id === updated.id);
          if (idx !== -1) {
            this.routine[idx] = updated;
          } else {
            this.routine.push(updated);
          }
          this.sortRoutineChronologically();
          const allIdx = this.allSchoolRoutines.findIndex(r => r.id === updated.id);
          if (allIdx !== -1) {
            this.allSchoolRoutines[allIdx] = updated;
          } else {
            this.allSchoolRoutines.push(updated);
          }
          this.resetForm();
        },
        error: (err) => this.handleSaveError(err)
      });
    } else {
      this.schoolService.addSectionPeriod(this.data.sectionId || '', payload).subscribe({
        next: (res) => {
          this.saving = false;
          const idx = this.routine.findIndex(r => r.id === res.id);
          if (idx !== -1) {
            this.routine[idx] = res;
          } else {
            this.routine.push(res);
          }
          this.sortRoutineChronologically();
          const allIdx = this.allSchoolRoutines.findIndex(r => r.id === res.id);
          if (allIdx !== -1) {
            this.allSchoolRoutines[allIdx] = res;
          } else {
            this.allSchoolRoutines.push(res);
          }
          this.resetForm();
        },
        error: (err) => this.handleSaveError(err)
      });
    }
  }

  private handleSaveError(err: any) {
    this.saving = false;
    if (err.status === 409) {
      if (err.error?.requiresOverride) {
        this.clashWarning = err.error.message;
      } else {
        this.confirmDialog.alert(
          'Already Assigned (पहले से आवंटित)',
          err.error?.message || 'इस समय पर पहले से दूसरे अध्यापक को assign किया गया है।',
          'warning'
        );
      }
    } else if (err.status === 404) {
      this.confirmDialog.alert(
        'Backend Restart Required',
        'Backend server route not found (404). Please restart Visual Studio backend (F5) so the new routine endpoints are loaded.',
        'danger'
      );
    } else {
      this.confirmDialog.alert(
        'Assignment Error',
        err.error?.message || `Failed to save period slot (Status: ${err.status}).`,
        'danger'
      );
    }
  }

  deletePeriod(item: SectionPeriodRoutineDto) {
    const label = this.data.batchId ? `this batch's` : `this section's`;
    this.confirmDialog.danger(
      'Remove Period',
      `Are you sure you want to remove "${item.subject}" (${item.teacherName}) from ${label} weekly routine?`
    ).subscribe(ok => {
      if (!ok) return;

      if (this.data.batchId) {
        this.batchesService.removeBatchPeriod(item.id).subscribe({
          next: () => {
            this.routine = this.routine.filter(r => r.id !== item.id);
          },
          error: (err) => {
            this.confirmDialog.alert('Error', err.error?.message || 'Failed to remove period.', 'danger');
          }
        });
        return;
      }

      this.schoolService.removeSectionPeriod(item.id).subscribe({
        next: () => {
          this.routine = this.routine.filter(r => r.id !== item.id);
          this.allSchoolRoutines = this.allSchoolRoutines.filter(r => r.id !== item.id);
        },
        error: (err) => {
          this.confirmDialog.alert('Error', err.error?.message || 'Failed to remove period.', 'danger');
        }
      });
    });
  }

  printRoutine() {
    const win = window.open('', '_blank');
    if (!win) return;

    let rowsHtml = '';
    this.routine.forEach((p, idx) => {
      rowsHtml += `
        <tr>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">${idx + 1}</td>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1;"><strong>${p.timeSlot || '-'}</strong></td>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1; font-weight: bold; color: #1e40af;">${p.subject}</td>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">${p.teacherName} (${p.teacherEmployeeCode}) ${p.isClassTeacher ? '<span style="color: #16a34a; font-weight: bold;">[Class Teacher]</span>' : ''}</td>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">${p.daysOfWeek || 'All Days'}</td>
        </tr>
      `;
    });

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Weekly Routine - ${this.data.className} ${this.data.sectionName}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
          .header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 18px; }
          h2 { margin: 0; color: #1e3a8a; }
          p { margin: 4px 0; color: #475569; font-size: 0.9rem; }
          table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 0.88rem; }
          th { background: #eff6ff; color: #1e3a8a; padding: 10px 12px; border: 1px solid #cbd5e1; text-align: left; }
          .ct-box { background: #f0fdf4; border: 1px solid #bbf7d0; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>Weekly Class Routine & Timetable</h2>
          <p><strong>${this.data.className} - ${this.data.sectionName}</strong></p>
        </div>
        <div class="ct-box">
          <strong>Class Teacher (कक्षा अध्यापक):</strong> ${this.data.classTeacherName || 'Unassigned'} 
          ${this.data.classTeacherPhone ? ' &bull; Contact: ' + this.data.classTeacherPhone : ''}
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Time Slot</th>
              <th>Subject</th>
              <th>Faculty Member</th>
              <th>Days</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        <div style="margin-top: 30px; display: flex; justify-content: space-between; font-size: 0.85rem; color: #64748b;">
          <span>Generated on: ${new Date().toLocaleDateString()}</span>
          <span>Principal / Authorized Signature</span>
        </div>
      </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  }

  onClose() {
    this.dialogRef.close({ updated: true });
  }
}
