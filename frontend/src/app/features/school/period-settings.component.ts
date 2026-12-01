import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { SmartBellService } from '../../core/services/smart-bell.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { SchoolService, SchoolPeriodSlotDto, CreateSchoolPeriodSlotDto, BulkSaveSchoolPeriodSlotsDto, SchoolActivityTypeDto } from '../../core/services/school.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { AuthService } from '../../core/services/auth.service';
import { HindiTypingDirective } from '../../shared/directives/hindi-typing.directive';
import { HindiTransliterationService } from '../../core/services/hindi-transliteration.service';

interface PeriodEditorRow {
  id?: string;
  name: string;
  startTime: string;
  endTime: string;
  timeSlot: string;
  isBreak: boolean;
  slotType: string;
  displayOrder: number;
  isActive: boolean;
}

@Component({
  selector: 'app-period-settings',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatChipsModule,
    MatMenuModule,
    MatDividerModule,
    HindiTypingDirective
  ],
  template: `
    <div class="page-container">
      <!-- Standard Light Blue Header matching Project Rules -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>alarm_on</mat-icon>
          </div>
          <div>
            <h1 class="page-title">Period & Bell Timings Master (पीरियड व समय प्रबंधन)</h1>
            <p class="page-subtitle">
              Configure daily school timetable timings, period durations, recess intervals, and branch-specific bell schedules.
            </p>
          </div>
        </div>
        <div class="header-actions">
          <div class="branch-selector-wrap">
            <mat-select
              [(ngModel)]="selectedBranchId"
              (selectionChange)="onBranchChange()"
              panelClass="branch-select-panel"
              class="branch-mat-select"
              disableOptionCentering>
              <mat-select-trigger>
                <div class="trigger-row">
                  <span class="branch-label">Institute / Branch:</span>
                  <span class="trigger-icon">{{ effectiveBranchId ? '🏫' : '🏢' }}</span>
                  <span class="trigger-name">{{ currentBranchDisplayName }}</span>
                </div>
              </mat-select-trigger>
    
              <mat-option value="ALL">
                <span class="opt-icon">🏢</span>
                <span class="opt-title">All Branches (Default / Main Campus)</span>
                <span class="opt-badge">Default</span>
              </mat-option>
              @for (b of branches; track b) {
                <mat-option [value]="b.id">
                  <span class="opt-icon">🏫</span>
                  <span class="opt-title">{{ b.name }}</span>
                  <span class="opt-badge">{{ b.code }}</span>
                </mat-option>
              }
            </mat-select>
          </div>
    
          <button type="button" class="btn-header-action" (click)="exportToCsv()" [disabled]="rows.length === 0" matTooltip="Download CSV / Excel Schedule" matButton="filled">
            <mat-icon>file_download</mat-icon>
            <span>Export CSV</span>
          </button>
          <button type="button" class="btn-header-action" (click)="printReport()" [disabled]="rows.length === 0" matTooltip="Print or Download Official Schedule PDF" matButton="filled">
            <mat-icon>print</mat-icon>
            <span>Print Schedule</span>
          </button>
          <button color="primary" class="btn-save-master app-button-save" (click)="saveSlots()" [disabled]="saving || loading" matButton="filled">
            <mat-icon>{{ saving ? 'hourglass_empty' : 'save' }}</mat-icon>
            {{ saving ? 'Saving...' : 'Save Schedule' }}
          </button>
        </div>
      </div>
    
      @if (!loading) {
        <div class="page-content">
          <!-- 🤖 Smart AI Bell & Voice Automation Control Center -->
          <mat-card class="smart-bell-card mat-elevation-z1">
            <div class="smart-bell-header">
              <div class="smart-bell-icon-wrap" [class.bell-ringing]="smartBell.isPlayingAudio() || smartBell.isSpeaking()">
                <mat-icon>{{ smartBell.isSpeaking() ? 'record_voice_over' : (smartBell.isPlayingAudio() ? 'notifications_active' : 'notifications') }}</mat-icon>
              </div>
              <div class="smart-bell-title-wrap">
                <div class="smart-bell-headline">
                  <h3 class="bell-card-title">🤖 Smart Agentic AI Bell & Classroom Voice Broadcast</h3>
                  <span class="live-status-chip" [class.status-live]="smartBell.currentSlot()" [class.status-standby]="!smartBell.currentSlot()">
                    <span class="pulse-dot"></span>
                    {{ smartBell.currentSlot() ? 'Live Period Active' : 'Standby / Tracking' }}
                  </span>
                </div>
                <p class="bell-card-sub">
                  Fully automated timetable tracking: Agentic AI announces impending period ends beforehand, followed by an automatic school bell.
                </p>
              </div>

              <!-- Header Quick Actions & Main Automation Toggle -->
              <div class="smart-bell-header-actions">
                <button type="button" class="btn-instant-ring" (click)="triggerManualBellNow(3)" matTooltip="Ring instant 3-second school bell" matButton="filled">
                  <mat-icon>notifications_active</mat-icon>
                  <span>Ring Bell Now</span>
                </button>

                @if (!smartBell.isEmergencyActive()) {
                  <button type="button" class="btn-emergency-siren" (click)="triggerEmergencyAlarm()" matTooltip="Trigger campus emergency evacuation siren" matButton="filled">
                    <mat-icon>warning</mat-icon>
                    <span>Emergency Siren</span>
                  </button>
                } @else {
                  <button type="button" class="btn-stop-siren pulse-emergency" (click)="stopEmergencyAlarm()" matTooltip="Stop emergency alarm sound immediately" matButton="filled">
                    <mat-icon>stop_circle</mat-icon>
                    <span>Stop Siren!</span>
                  </button>
                }

                <div class="smart-bell-toggle-box">
                  <span class="toggle-label">Auto Bell Engine</span>
                  <mat-slide-toggle
                    [checked]="smartBell.settings().isEnabled"
                    (change)="onToggleSmartBell($event.checked)"
                    color="primary">
                    {{ smartBell.settings().isEnabled ? 'ON (सक्रिय)' : 'OFF (बंद)' }}
                  </mat-slide-toggle>
                </div>
              </div>
            </div>

            <!-- Live Status & Countdown Banner -->
            <div class="live-countdown-banner" [class.banner-emergency]="smartBell.isEmergencyActive()" [class.banner-assembly]="smartBell.isAssemblyLive()">
              <div class="live-banner-left">
                <mat-icon class="banner-icon">{{ smartBell.isEmergencyActive() ? 'warning' : (smartBell.isAssemblyLive() ? 'wb_sunny' : (smartBell.currentSlot() ? 'timelapse' : 'schedule')) }}</mat-icon>
                <div class="banner-info">
                  @if (smartBell.isEmergencyActive()) {
                    <div class="banner-slot-name text-danger font-bold">
                      🚨 CAMPUS EMERGENCY EVACUATION ALARM ACTIVE!
                    </div>
                    <div class="banner-subtext">
                      Alarm sirens and emergency evacuation voice broadcast in progress. Click Stop Siren to deactivate.
                    </div>
                  } @else if (smartBell.isAssemblyLive()) {
                    <div class="banner-slot-name text-assembly-live">
                      🌅 Morning Prayer Assembly In Progress (प्रातःकालीन प्रार्थना सभा जारी)
                    </div>
                    <div class="banner-subtext">
                      Assembly concluding bell & classroom dispersal announcement will fire in {{ smartBell.assemblyCountdownSeconds() }}s.
                    </div>
                  } @else if (smartBell.isAssemblyUpcoming()) {
                    <div class="banner-slot-name text-assembly-upcoming">
                      🌅 Upcoming: Morning Prayer Assembly at {{ smartBell.settings().assemblyStartTime }}
                    </div>
                    <div class="banner-subtext">
                      Students assembling callout active. Assembly start bell will ring in {{ smartBell.assemblyCountdownSeconds() }}s.
                    </div>
                  } @else if (smartBell.currentSlot()) {
                    <div class="banner-slot-name">
                      Currently Running: <strong>{{ smartBell.currentSlot()?.name }}</strong>
                      <span class="slot-time-badge">{{ smartBell.currentSlot()?.timeSlot }}</span>
                    </div>
                    <div class="banner-subtext">
                      Pre-warning will announce at {{ smartBell.settings().preBellWarningMinutes }} mins prior to end.
                    </div>
                  } @else {
                    <div class="banner-slot-name">
                      No Active Period Running Right Now (School In Standby / Break)
                    </div>
                    <div class="banner-subtext">
                      @if (smartBell.nextSlot()) {
                        Upcoming: <strong>{{ smartBell.nextSlot()?.name }}</strong> at {{ smartBell.nextSlot()?.startTime }}
                      } @else {
                        Schedule tracking in real-time according to configured period slots.
                      }
                    </div>
                  }
                </div>
              </div>

              <div class="live-banner-right">
                <div class="countdown-clock">
                  <span class="countdown-label">{{ smartBell.isAssemblyLive() || smartBell.isAssemblyUpcoming() ? 'Assembly Timer:' : 'Time Remaining:' }}</span>
                  <span class="countdown-val">
                    {{ smartBell.isAssemblyLive() || smartBell.isAssemblyUpcoming() ? (smartBell.assemblyCountdownSeconds() + 's') : smartBell.remainingMinutesFormatted() }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 🌅 MORNING ASSEMBLY & DAILY PRAYER AUTOMATION PANEL -->
            <div class="assembly-routine-card mat-elevation-z1">
              <div class="assembly-card-header">
                <div class="assembly-header-left">
                  <div class="assembly-icon-chip">
                    <mat-icon>wb_sunny</mat-icon>
                  </div>
                  <div>
                    <h4 class="assembly-title">🌅 Morning Assembly & Daily Prayer Automation (प्रातःकालीन प्रार्थना सभा)</h4>
                    <p class="assembly-sub">Automatically announces students to gather for morning prayer and rings assembly commencement and dispersal bells.</p>
                  </div>
                </div>
                <div class="assembly-header-right">
                  <mat-slide-toggle
                    [checked]="smartBell.settings().isAssemblyEnabled"
                    (change)="updateBellSetting('isAssemblyEnabled', $event.checked)"
                    color="primary">
                    {{ smartBell.settings().isAssemblyEnabled ? 'Active (सक्रिय)' : 'Muted (बंद)' }}
                  </mat-slide-toggle>
                </div>
              </div>

              @if (smartBell.settings().isAssemblyEnabled) {
                <div class="assembly-body-grid">
                  <!-- 1. Assembly Start Time (Angular Materialized Select matching adjacent fields with zero overlap) -->
                  <div class="assembly-field-wrap">
                    <mat-form-field appearance="outline" class="assembly-mat-field w-100" subscriptSizing="dynamic">
                      <mat-label>Assembly Start Time (प्रार्थना शुरू होने का समय)</mat-label>
                      <mat-icon matPrefix class="field-icon-orange">schedule</mat-icon>
                      <mat-select
                        [ngModel]="selectedAssemblyTimeOption"
                        (ngModelChange)="onAssemblyTimeSelectChange($event)">
                        <mat-select-trigger>
                          <span>{{ smartBell.settings().assemblyStartTime || '08:45 AM' }}</span>
                        </mat-select-trigger>
                        <mat-option value="07:00 AM">07:00 AM (Early Summer)</mat-option>
                        <mat-option value="07:15 AM">07:15 AM</mat-option>
                        <mat-option value="07:30 AM">07:30 AM (Summer Standard)</mat-option>
                        <mat-option value="07:45 AM">07:45 AM</mat-option>
                        <mat-option value="08:00 AM">08:00 AM (Standard Regular)</mat-option>
                        <mat-option value="08:15 AM">08:15 AM</mat-option>
                        <mat-option value="08:30 AM">08:30 AM</mat-option>
                        <mat-option value="08:45 AM">08:45 AM</mat-option>
                        <mat-option value="09:00 AM">09:00 AM (Winter Schedule)</mat-option>
                        <mat-option value="09:15 AM">09:15 AM</mat-option>
                        <mat-option value="09:30 AM">09:30 AM (Late Winter)</mat-option>
                        <mat-option value="09:45 AM">09:45 AM</mat-option>
                        <mat-option value="10:00 AM">10:00 AM</mat-option>
                        @if (isCustomAssemblyTime) {
                          <mat-option [value]="smartBell.settings().assemblyStartTime">
                            {{ smartBell.settings().assemblyStartTime }} (Custom)
                          </mat-option>
                        }
                        <mat-option value="CUSTOM">✏️ Custom Time (कस्टम समय दर्ज करें)...</mat-option>
                      </mat-select>
                    </mat-form-field>

                    <!-- Quick Clickable Time Pills -->
                    <div class="quick-time-pills">
                      <span class="pills-label">Presets:</span>
                      @for (t of ['07:00 AM', '07:30 AM', '08:00 AM', '08:30 AM', '08:45 AM', '09:00 AM']; track t) {
                        <button type="button"
                          class="time-pill-btn"
                          [class.active]="smartBell.settings().assemblyStartTime === t"
                          (click)="setAssemblyTime(t)">
                          {{ t }}
                        </button>
                      }
                    </div>
                  </div>

                  <!-- 2. Assembly Duration (Angular Materialized) -->
                  <div class="assembly-field-wrap">
                    <mat-form-field appearance="outline" class="assembly-mat-field w-100" subscriptSizing="dynamic">
                      <mat-label>Assembly Duration (प्रार्थना अवधि)</mat-label>
                      <mat-icon matPrefix class="field-icon-orange">hourglass_bottom</mat-icon>
                      <mat-select
                        [ngModel]="smartBell.settings().assemblyDurationMinutes"
                        (ngModelChange)="updateBellSetting('assemblyDurationMinutes', $event)">
                        <mat-option [value]="10">10 Minutes</mat-option>
                        <mat-option [value]="15">15 Minutes (Standard)</mat-option>
                        <mat-option [value]="20">20 Minutes</mat-option>
                        <mat-option [value]="25">25 Minutes</mat-option>
                        <mat-option [value]="30">30 Minutes (Special Assembly)</mat-option>
                      </mat-select>
                    </mat-form-field>
                  </div>

                  <!-- 3. Callout Lead Time (Angular Materialized) -->
                  <div class="assembly-field-wrap">
                    <mat-form-field appearance="outline" class="assembly-mat-field w-100" subscriptSizing="dynamic">
                      <mat-label>Callout Lead Time (बुलावा घोषणा समय)</mat-label>
                      <mat-icon matPrefix class="field-icon-orange">timer</mat-icon>
                      <mat-select
                        [ngModel]="smartBell.settings().assemblyWarningLeadMinutes"
                        (ngModelChange)="updateBellSetting('assemblyWarningLeadMinutes', $event)">
                        <mat-option [value]="1">1 Minute Before Assembly</mat-option>
                        <mat-option [value]="2">2 Minutes Before Assembly</mat-option>
                        <mat-option [value]="3">3 Minutes Before Assembly</mat-option>
                        <mat-option [value]="5">5 Minutes Before Assembly (Recommended)</mat-option>
                        <mat-option [value]="10">10 Minutes Before Assembly</mat-option>
                      </mat-select>
                    </mat-form-field>
                  </div>

                  <!-- 4. Active Bell & Routine Days (Mon - Sun Toggles) -->
                  <div class="control-row full-width-row">
                    <label class="c-label">Active Bell &amp; Routine Days (Mon – Sun / सक्रिय दिन)</label>
                    <div class="day-check-pills">
                      @for (d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; track d) {
                        <div class="day-toggle-card" [class.active]="isAssemblyDayActive(d)">
                          <mat-slide-toggle
                            color="primary"
                            [checked]="isAssemblyDayActive(d)"
                            (change)="toggleAssemblyDay(d)">
                            <span class="day-toggle-lbl">{{ d }}</span>
                          </mat-slide-toggle>
                        </div>
                      }
                    </div>
                  </div>

                  <!-- 5. Assembly Callout Announcement (Angular Materialized with Live Hindi Translator) -->
                  <div class="assembly-full-width-field">
                    <mat-form-field appearance="outline" class="assembly-mat-field w-100" subscriptSizing="dynamic">
                      <mat-label>Assembly Callout Announcement (प्रार्थना बुलावा संदेश)</mat-label>
                      <mat-icon matPrefix class="field-icon-orange">campaign</mat-icon>
                      <input matInput type="text"
                        [appHindiTyping]="isHindiTypingEnabled"
                        [ngModel]="smartBell.settings().assemblyWarningTemplateHi"
                        (ngModelChange)="updateBellSetting('assemblyWarningTemplateHi', $event)"
                        placeholder="Type in English (e.g. 'dhyan de sabhi vidyarthi...') and press Space to auto-transliterate to Hindi" />
                      
                      <div matSuffix class="field-suffix-actions">
                        <button type="button" mat-button class="btn-transliterate-pill"
                          (click)="translateCalloutTemplate()"
                          [disabled]="isTranslatingCallout"
                          matTooltip="Convert entire text to Hindi Devanagari (अ ➔ A)">
                          <mat-icon style="font-size: 16px; width: 16px; height: 16px;">translate</mat-icon>
                          <span>{{ isTranslatingCallout ? 'Translating...' : 'Translate to Hindi' }}</span>
                        </button>
                        <button type="button" mat-icon-button (click)="resetCalloutTemplate()" matTooltip="Reset to Standard Hindi Callout">
                          <mat-icon style="font-size: 18px; color: #94a3b8;">restart_alt</mat-icon>
                        </button>
                      </div>
                    </mat-form-field>
                    <div class="field-hint-row">
                      <span class="hint-transliterate">
                        <mat-icon>keyboard</mat-icon>
                        <span><strong>Hindi Auto-Typing Active:</strong> Type in English (e.g. <em>"dhyan de"</em>) &amp; press Space to convert to Hindi (<em>ध्यान दें</em>).</span>
                      </span>
                      <span class="hint-placeholders">Placeholders: &#123;instituteName&#125;, &#123;remainingMinutes&#125;</span>
                    </div>
                  </div>

                  <!-- 6. Assembly Dispersal Announcement (Angular Materialized with Live Hindi Translator) -->
                  <div class="assembly-full-width-field">
                    <mat-form-field appearance="outline" class="assembly-mat-field w-100" subscriptSizing="dynamic">
                      <mat-label>Assembly Dispersal Announcement (प्रार्थना संपन्न संदेश)</mat-label>
                      <mat-icon matPrefix class="field-icon-orange">record_voice_over</mat-icon>
                      <input matInput type="text"
                        [appHindiTyping]="isHindiTypingEnabled"
                        [ngModel]="smartBell.settings().assemblyDismissalTemplateHi"
                        (ngModelChange)="updateBellSetting('assemblyDismissalTemplateHi', $event)"
                        placeholder="Type in English (e.g. 'prarthana sabha sampann hui...') and press Space to auto-transliterate to Hindi" />
                      
                      <div matSuffix class="field-suffix-actions">
                        <button type="button" mat-button class="btn-transliterate-pill"
                          (click)="translateDispersalTemplate()"
                          [disabled]="isTranslatingDispersal"
                          matTooltip="Convert entire text to Hindi Devanagari (अ ➔ A)">
                          <mat-icon style="font-size: 16px; width: 16px; height: 16px;">translate</mat-icon>
                          <span>{{ isTranslatingDispersal ? 'Translating...' : 'Translate to Hindi' }}</span>
                        </button>
                        <button type="button" mat-icon-button (click)="resetDispersalTemplate()" matTooltip="Reset to Standard Hindi Dispersal">
                          <mat-icon style="font-size: 18px; color: #94a3b8;">restart_alt</mat-icon>
                        </button>
                      </div>
                    </mat-form-field>
                    <div class="field-hint-row">
                      <span class="hint-transliterate">
                        <mat-icon>keyboard</mat-icon>
                        <span><strong>Hindi Auto-Typing Active:</strong> Type in English &amp; press Space to convert to Hindi automatically.</span>
                      </span>
                      <span class="hint-placeholders">Placeholders: &#123;instituteName&#125;, &#123;durationMinutes&#125;</span>
                    </div>
                  </div>

                  <!-- 7. Action Test Buttons -->
                  <div class="assembly-test-buttons-row full-width-row">
                    <button type="button" class="btn-test-action" (click)="testAssemblyCallout()" matButton="filled">
                      <mat-icon>record_voice_over</mat-icon>
                      <span>📢 Test Callout Voice</span>
                    </button>
                    <button type="button" class="btn-test-action" (click)="testAssemblyBell()" matButton="filled">
                      <mat-icon>notifications_active</mat-icon>
                      <span>🔔 Test Assembly Bell</span>
                    </button>
                    <button type="button" class="btn-test-action highlight-btn" (click)="testAssemblyDismissal()" matButton="filled">
                      <mat-icon>directions_walk</mat-icon>
                      <span>🚶 Test Dispersal Call</span>
                    </button>
                  </div>
                </div>
              }
            </div>

            <!-- Configuration & Trigger Controls Grid -->
            <div class="bell-controls-grid">
              <!-- Column 1: AI Voice Warning Settings -->
              <div class="bell-control-panel">
                <div class="panel-heading">
                  <mat-icon>record_voice_over</mat-icon>
                  <span>1. Agentic AI Pre-Bell Warning</span>
                </div>

                <div class="panel-body">
                  <div class="control-row">
                    <label class="c-label">Enable Voice Warning</label>
                    <mat-slide-toggle
                      [checked]="smartBell.settings().voiceAnnouncementEnabled"
                      (change)="updateBellSetting('voiceAnnouncementEnabled', $event.checked)"
                      color="primary">
                      {{ smartBell.settings().voiceAnnouncementEnabled ? 'Enabled' : 'Muted' }}
                    </mat-slide-toggle>
                  </div>

                  <div class="control-row">
                    <label class="c-label">Warning Lead Time</label>
                    <select
                      [ngModel]="smartBell.settings().preBellWarningMinutes"
                      (ngModelChange)="updateBellSetting('preBellWarningMinutes', $event)"
                      class="bell-select">
                      <option [ngValue]="1">1 Minute Before Period End</option>
                      <option [ngValue]="2">2 Minutes Before Period End (Recommended)</option>
                      <option [ngValue]="3">3 Minutes Before Period End</option>
                      <option [ngValue]="5">5 Minutes Before Period End</option>
                    </select>
                  </div>

                  <div class="control-row">
                    <label class="c-label">Voice Language</label>
                    <select
                      [ngModel]="smartBell.settings().voiceLanguage"
                      (ngModelChange)="updateBellSetting('voiceLanguage', $event)"
                      class="bell-select">
                      <option value="hi-IN">🇮🇳 Hindi (हिन्दी उद्घोषणा)</option>
                      <option value="en-IN">🇬🇧 English (Indian Accent)</option>
                    </select>
                  </div>
                </div>
              </div>

              <!-- Column 2: School Bell Sound Configuration -->
              <div class="bell-control-panel">
                <div class="panel-heading">
                  <mat-icon>campaign</mat-icon>
                  <span>2. School Bell Acoustics</span>
                </div>

                <div class="panel-body">
                  <div class="control-row">
                    <label class="c-label">Bell Sound Type</label>
                    <select
                      [ngModel]="smartBell.settings().bellType"
                      (ngModelChange)="updateBellSetting('bellType', $event)"
                      class="bell-select">
                      <option value="ElectricGong">🔔 Electric School PA Gong (इलेक्ट्रिक घंटी)</option>
                      <option value="BrassBell">🏫 Classic Heavy Brass Bell (पीतल घंटी)</option>
                      <option value="MelodicChime">🎶 Westminster Melody Chime (मधुर धुन)</option>
                    </select>
                  </div>

                  <div class="control-row">
                    <label class="c-label">Standard Period Bell Duration</label>
                    <select
                      [ngModel]="smartBell.settings().bellDurationSeconds"
                      (ngModelChange)="updateBellSetting('bellDurationSeconds', $event)"
                      class="bell-select">
                      <option [ngValue]="2">2 Seconds (Quick Strike)</option>
                      <option [ngValue]="3">3 Seconds (Standard Ring)</option>
                      <option [ngValue]="5">5 Seconds (Double Strike)</option>
                      <option [ngValue]="8">8 Seconds (Long Ring)</option>
                    </select>
                  </div>

                  <div class="control-row">
                    <label class="c-label">Lunch & Recess Bell Duration</label>
                    <select
                      [ngModel]="smartBell.settings().lunchBellDurationSeconds"
                      (ngModelChange)="updateBellSetting('lunchBellDurationSeconds', $event)"
                      class="bell-select">
                      <option [ngValue]="5">5 Seconds</option>
                      <option [ngValue]="8">8 Seconds (Standard Recess)</option>
                      <option [ngValue]="12">12 Seconds (Extended)</option>
                    </select>
                  </div>
                </div>
              </div>

              <!-- Column 3: Speaker Broadcast & Test Triggers -->
              <div class="bell-control-panel">
                <div class="panel-heading">
                  <mat-icon>router</mat-icon>
                  <span>3. Wi-Fi Audio Hardware & Instant Test</span>
                </div>

                <div class="panel-body">
                  <div class="control-row">
                    <label class="c-label">Broadcast Output Mode</label>
                    <select
                      [ngModel]="smartBell.settings().broadcastMode"
                      (ngModelChange)="updateBellSetting('broadcastMode', $event)"
                      class="bell-select">
                      <option value="AllCall">📢 All-Call Main PA (Computer Audio / School Amplifier)</option>
                      <option value="RoomSpeakers">📶 Wi-Fi Room Speakers (कमरा-वार आईपी स्पीकर)</option>
                    </select>
                  </div>

                  <div class="control-row">
                    <label class="c-label">Division Operation Scope</label>
                    <select
                      [ngModel]="smartBell.settings().divisionScope || 'All'"
                      (ngModelChange)="updateBellSetting('divisionScope', $event)"
                      class="bell-select">
                      <option value="All">🏛️ All Divisions (School + Coaching Consolidated)</option>
                      <option value="School">🏫 School Division Only</option>
                      <option value="Coaching">📚 Coaching Division Only</option>
                    </select>
                  </div>

                  <div class="control-row">
                    <label class="c-label">Physical Wi-Fi IoT Relay (220V Bell)</label>
                    <mat-slide-toggle
                      [checked]="smartBell.settings().isPhysicalRelayEnabled"
                      (change)="updateBellSetting('isPhysicalRelayEnabled', $event.checked)"
                      color="primary">
                      {{ smartBell.settings().isPhysicalRelayEnabled ? 'Enabled' : 'Disabled' }}
                    </mat-slide-toggle>
                  </div>

                  @if (smartBell.settings().isPhysicalRelayEnabled) {
                    <div class="control-row">
                      <label class="c-label">Relay Webhook / Local IP URL</label>
                      <input type="text"
                        [ngModel]="smartBell.settings().physicalRelayWebhookUrl"
                        (ngModelChange)="updateBellSetting('physicalRelayWebhookUrl', $event)"
                        placeholder="http://192.168.1.150/relay/0?turn=on&timer=3"
                        class="tpl-input" />
                    </div>
                  }

                  <!-- Instant Interactive Test Buttons -->
                  <div class="bell-test-buttons-wrap">
                    <button type="button" class="btn-test-action" (click)="testVoiceWarning()" matButton="filled">
                      <mat-icon>record_voice_over</mat-icon>
                      <span>🔊 Test Voice Warning</span>
                    </button>
                    <button type="button" class="btn-test-action" (click)="testSchoolBell()" matButton="filled">
                      <mat-icon>notifications_active</mat-icon>
                      <span>🔔 Test School Bell</span>
                    </button>
                    <button type="button" class="btn-test-action highlight-btn" (click)="testFullSequence()" matButton="filled">
                      <mat-icon>bolt</mat-icon>
                      <span>⚡ Test Full Transition</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Custom Announcement Message Templates -->
            <div class="template-editor-box">
              <div class="template-box-header" (click)="showTemplates = !showTemplates">
                <mat-icon class="tpl-icon">edit_note</mat-icon>
                <span class="tpl-title">Custom Voice Announcement Templates (कस्टम उद्घोषणा संदेश)</span>
                <span class="tpl-hint">Placeholders: [periodName], [remainingMinutes]</span>
                <mat-icon class="tpl-chevron">{{ showTemplates ? 'expand_less' : 'expand_more' }}</mat-icon>
              </div>

              @if (showTemplates) {
                <div class="template-inputs-grid">
                  <div class="tpl-field">
                    <label class="tpl-label">Hindi Warning Template (हिंदी पूर्व-सूचना)</label>
                    <input type="text"
                      [ngModel]="smartBell.settings().warningTemplateHi"
                      (ngModelChange)="updateBellSetting('warningTemplateHi', $event)"
                      class="tpl-input" />
                  </div>
                  <div class="tpl-field">
                    <label class="tpl-label">English Warning Template (अंग्रेज़ी पूर्व-सूचना)</label>
                    <input type="text"
                      [ngModel]="smartBell.settings().warningTemplateEn"
                      (ngModelChange)="updateBellSetting('warningTemplateEn', $event)"
                      class="tpl-input" />
                  </div>
                  <div class="tpl-field">
                    <label class="tpl-label">Hindi Period-Over Template (समय समाप्ति हिंदी)</label>
                    <input type="text"
                      [ngModel]="smartBell.settings().periodOverTemplateHi"
                      (ngModelChange)="updateBellSetting('periodOverTemplateHi', $event)"
                      class="tpl-input" />
                  </div>
                  <div class="tpl-field">
                    <label class="tpl-label">English Period-Over Template (समय समाप्ति अंग्रेज़ी)</label>
                    <input type="text"
                      [ngModel]="smartBell.settings().periodOverTemplateEn"
                      (ngModelChange)="updateBellSetting('periodOverTemplateEn', $event)"
                      class="tpl-input" />
                  </div>
                </div>
              }
            </div>

            <!-- Footer Action Row -->
            <div class="bell-footer-actions">
              <div class="footer-note">
                <mat-icon>info</mat-icon>
                <span>Timetable syncs in real-time with Indian Standard Time (IST - Asia/Kolkata). Zero-touch operation runs automatically in background.</span>
              </div>
              <button color="primary" class="btn-save-bell app-button-save" (click)="saveBellSettings()" [disabled]="savingBell" matButton="filled">
                <mat-icon>{{ savingBell ? 'hourglass_empty' : 'save' }}</mat-icon>
                <span>{{ savingBell ? 'Saving Settings...' : 'Save Smart Bell Preferences' }}</span>
              </button>
            </div>
          </mat-card>

          <!-- ⚡ 1-Click Smart Timetable Generator Card -->
          <mat-card class="generator-card mat-elevation-z1">
            <div class="gen-header">
              <div class="gen-title-wrap">
                <span class="gen-badge">⚡ Quick Generator</span>
                <h3 class="gen-title">1-Click Bell Schedule Generator (जादुई ऑटो-जनरेटर)</h3>
                <p class="gen-sub">Automatically calculate period timings by setting start time, duration, and lunch break.</p>
              </div>
              <div class="quick-presets">
                <span class="preset-label">Season Presets:</span>
                <button type="button" class="preset-btn" (click)="applyPreset('summer')" matButton="filled">☀️ Summer (07:30 AM)</button>
                <button type="button" class="preset-btn" (click)="applyPreset('standard')" matButton="filled">🏫 Standard (08:00 AM)</button>
                <button type="button" class="preset-btn" (click)="applyPreset('winter')" matButton="filled">❄️ Winter (09:00 AM)</button>
              </div>
            </div>
            <div class="gen-inputs-grid">
              <div class="gen-field">
                <label class="g-label">School Start Time</label>
                <input type="time"
                  [(ngModel)]="genStartTime24"
                  (change)="onGenTimeChange()"
                  class="g-input time-single-input" />
              </div>
              <div class="gen-field">
                <label class="g-label">Period Duration</label>
                <select [(ngModel)]="genDuration" class="g-select">
                  <option [value]="35">35 Minutes</option>
                  <option [value]="40">40 Minutes</option>
                  <option [value]="45">45 Minutes</option>
                  <option [value]="50">50 Minutes</option>
                  <option [value]="60">60 Minutes</option>
                </select>
              </div>
              <div class="gen-field">
                <label class="g-label">Total Teaching Periods</label>
                <select [(ngModel)]="genTotalPeriods" class="g-select">
                  <option [value]="5">5 Periods</option>
                  <option [value]="6">6 Periods</option>
                  <option [value]="7">7 Periods</option>
                  <option [value]="8">8 Periods</option>
                  <option [value]="9">9 Periods</option>
                  <option [value]="10">10 Periods</option>
                </select>
              </div>
              <div class="gen-field">
                <label class="g-label">Lunch / Recess After</label>
                <select [(ngModel)]="genBreakAfter" class="g-select">
                  <option [value]="3">After Period 3</option>
                  <option [value]="4">After Period 4</option>
                  <option [value]="5">After Period 5</option>
                  <option [value]="0">No Lunch Break</option>
                </select>
              </div>
              @if (genBreakAfter > 0) {
                <div class="gen-field">
                  <label class="g-label">Break Duration</label>
                  <select [(ngModel)]="genBreakDuration" class="g-select">
                    <option [value]="15">15 Minutes</option>
                    <option [value]="20">20 Minutes</option>
                    <option [value]="30">30 Minutes</option>
                    <option [value]="45">45 Minutes</option>
                  </select>
                </div>
              }
              <div class="gen-field">
                <label class="g-label">Activity Slot After</label>
                <select [(ngModel)]="genActivityAfter" class="g-select">
                  <option [value]="0">None (कोई नहीं)</option>
                  @for (p of getPeriodNumbersList(); track p) {
                    <option [value]="p">After Period {{ p }}</option>
                  }
                </select>
              </div>
              @if (genActivityAfter > 0) {
                <div class="gen-field">
                  <label class="g-label">Activity Type</label>
                  <select [(ngModel)]="genActivityType" (change)="onActivityTypeChange()" class="g-select">
                    @for (act of activityTypes; track act) {
                      <option [value]="act.name">
                        {{ act.name }} {{ act.displayNameHi ? '(' + act.displayNameHi + ')' : '' }}
                      </option>
                    }
                    <option value="Custom">+ Custom (नया जोड़ें)</option>
                  </select>
                </div>
              }
              @if (genActivityAfter > 0) {
                <div class="gen-field">
                  <label class="g-label">Activity Slot Name</label>
                  <input type="text" [(ngModel)]="genActivityName" class="g-input" placeholder="e.g. Quiz Time" />
                </div>
              }
              @if (genActivityAfter > 0) {
                <div class="gen-field">
                  <label class="g-label">Duration</label>
                  <select [(ngModel)]="genActivityDuration" class="g-select">
                    <option [value]="10">10 Minutes</option>
                    <option [value]="15">15 Minutes</option>
                    <option [value]="20">20 Minutes</option>
                    <option [value]="25">25 Minutes</option>
                    <option [value]="30">30 Minutes</option>
                    <option [value]="40">40 Minutes</option>
                    <option [value]="45">45 Minutes</option>
                    <option [value]="60">60 Minutes</option>
                  </select>
                </div>
              }
              <div class="gen-action-col">
                <label class="g-label">&nbsp;</label>
                <button type="button" class="btn-run-generator" (click)="generateSchedule()" matButton="filled">
                  <mat-icon>auto_awesome</mat-icon> Generate Schedule
                </button>
              </div>
            </div>
          </mat-card>
          <!-- Live Timings Summary Pill Bar -->
          <div class="summary-bar">
            <div class="summary-pill primary-pill">
              <mat-icon>schedule</mat-icon>
              <span>School Timing: <strong>{{ computedSchoolHours }}</strong></span>
            </div>
            <div class="summary-pill">
              <mat-icon>menu_book</mat-icon>
              <span>Teaching Periods: <strong>{{ teachingPeriodCount }}</strong></span>
            </div>
            <div class="summary-pill">
              <mat-icon>restaurant</mat-icon>
              <span>Breaks / Recess: <strong>{{ breakCount }}</strong></span>
            </div>
            @if (activityCount > 0) {
              <div class="summary-pill" style="background:#fdf4ff; border-color:#f0abfc; color:#9333ea;">
                <mat-icon style="color:#a855f7;">local_activity</mat-icon>
                <span>Activities / Quiz: <strong>{{ activityCount }}</strong></span>
              </div>
            }
            <div class="summary-pill branch-pill">
              <mat-icon>domain</mat-icon>
              <span>Scope: <strong>{{ currentScopeText }}</strong></span>
            </div>
          </div>
          <!-- Period Slots Master Table Card -->
          <mat-card class="slots-table-card mat-elevation-z1">
            <div class="table-header-row">
              <div>
                <h3 class="table-title">Configured Period Slots ({{ rows.length }})</h3>
                <p class="table-subtitle">Review, fine-tune individual slot times, or add custom periods.</p>
              </div>
              <div class="table-header-actions">
                <button type="button" class="btn-table-action" (click)="exportToCsv()" [disabled]="rows.length === 0" matTooltip="Download CSV / Excel Schedule" matButton="filled">
                  <mat-icon>file_download</mat-icon> Export CSV
                </button>
                <button type="button" class="btn-table-action" (click)="printReport()" [disabled]="rows.length === 0" matTooltip="Print or Download PDF Schedule" matButton="filled">
                  <mat-icon>print</mat-icon> Print / PDF Report
                </button>
                <button type="button" class="btn-add-row" (click)="addNewRow()" matButton="filled">
                  <mat-icon>add_circle_outline</mat-icon> Add Custom Slot (कस्टम स्लॉट जोड़ें)
                </button>
              </div>
            </div>
            <div class="table-responsive">
              <table class="slots-table">
                <thead>
                  <tr>
                    <th style="width: 50px; text-align: center;"># Order</th>
                    <th style="min-width: 200px;">Slot / Period Name</th>
                    <th style="width: 140px;">Start Time</th>
                    <th style="width: 140px;">End Time</th>
                    <th style="min-width: 170px;">Formatted Time Slot</th>
                    <th style="width: 140px; text-align: center;">Type</th>
                    <th style="width: 80px; text-align: center;">Status</th>
                    <th style="width: 110px; text-align: center;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows; track row; let i = $index) {
                    <tr [class.is-break-row]="row.isBreak" [class.is-activity-row]="isActivitySlot(row)">
                      <td style="text-align: center;">
                        <div class="order-badge" [class.break-order]="row.isBreak" [class.activity-order]="isActivitySlot(row)">{{ i + 1 }}</div>
                      </td>
                      <td>
                        <div class="name-cell">
                          <div class="slot-icon-box" [class.is-break]="row.isBreak" [class.is-activity]="isActivitySlot(row)">
                            <mat-icon>{{ getSlotTypeIcon(row.slotType) }}</mat-icon>
                          </div>
                          <input type="text" [(ngModel)]="row.name" class="row-input" placeholder="e.g. Period 1" (change)="updateRowTimeSlot(row)" />
                        </div>
                      </td>
                      <td>
                        <input type="time"
                          [value]="to24(row.startTime)"
                          (change)="onRowStartTimeChange(row, $any($event.target).value)"
                          class="row-time-input"
                          title="Click clock icon to pick Start Time" />
                      </td>
                      <td>
                        <input type="time"
                          [value]="to24(row.endTime)"
                          (change)="onRowEndTimeChange(row, $any($event.target).value)"
                          class="row-time-input"
                          title="Click clock icon to pick End Time" />
                      </td>
                      <td>
                        <span class="preview-slot-pill" [class.break-pill]="row.isBreak" [class.activity-pill]="isActivitySlot(row)">
                          {{ row.timeSlot }}
                        </span>
                      </td>
                      <td style="text-align: center;">
                        <button type="button"
                          class="type-pill-btn"
                          [ngClass]="getSlotBadgeClass(row.slotType)"
                          [matMenuTriggerFor]="slotTypeMenu"
                          matTooltip="Click to change Slot Type" matButton="filled">
                          <mat-icon class="slot-badge-icon">{{ getSlotTypeIcon(row.slotType) }}</mat-icon>
                          <span class="slot-badge-label">{{ row.slotType || (row.isBreak ? 'Break' : 'Teaching') }}</span>
                          <mat-icon class="slot-badge-arrow">arrow_drop_down</mat-icon>
                        </button>
                        <mat-menu #slotTypeMenu="matMenu" class="slot-type-menu-panel">
                          <div class="menu-head">Main Schedule:</div>
                          <button mat-menu-item (click)="setRowType(row, 'Teaching')">
                            <mat-icon color="primary">school</mat-icon>
                            <span>Teaching Period</span>
                          </button>
                          <button mat-menu-item (click)="setRowType(row, 'Break')">
                            <mat-icon style="color: #b45309;">restaurant</mat-icon>
                            <span>Lunch / Recess Break</span>
                          </button>
                          <mat-divider></mat-divider>
                          <div class="menu-head">Activity / Co-Curricular (DB Master):</div>
                          @for (act of activityTypes; track act) {
                            <button mat-menu-item (click)="setRowType(row, act.name)">
                              <mat-icon [style.color]="act.colorHex || '#7e22ce'">{{ act.icon || 'local_activity' }}</mat-icon>
                              <span>{{ act.name }} {{ act.displayNameHi ? '(' + act.displayNameHi + ')' : '' }}</span>
                            </button>
                          }
                          <mat-divider></mat-divider>
                          <button mat-menu-item (click)="promptCustomType(row)">
                            <mat-icon color="primary">add_circle_outline</mat-icon>
                            <span>+ Add New Activity to DB (नया जोड़ें)</span>
                          </button>
                        </mat-menu>
                      </td>
                      <td style="text-align: center;">
                        <mat-slide-toggle [(ngModel)]="row.isActive" color="primary"></mat-slide-toggle>
                      </td>
                      <td style="text-align: center;">
                        <div class="action-btns">
                          <button type="button" class="btn-icon-move" (click)="moveRow(i, -1)" [disabled]="i === 0" matTooltip="Move Up" mat-icon-button>
                            <mat-icon>arrow_upward</mat-icon>
                          </button>
                          <button type="button" class="btn-icon-move" (click)="moveRow(i, 1)" [disabled]="i === rows.length - 1" matTooltip="Move Down" mat-icon-button>
                            <mat-icon>arrow_downward</mat-icon>
                          </button>
                          <button type="button" class="btn-icon-del" (click)="deleteRow(i)" matTooltip="Remove Slot" mat-icon-button>
                            <mat-icon>delete_outline</mat-icon>
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                  @if (rows.length === 0) {
                    <tr>
                      <td colspan="8" class="empty-cell">
                        <mat-icon class="empty-icon">schedule</mat-icon>
                        <p>No period slots configured yet. Use the 1-Click Generator above to create your schedule!</p>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="table-footer">
              <div class="footer-left-actions">
                <button class="btn-reset" (click)="loadSlots()" matButton="filled">
                  <mat-icon>refresh</mat-icon> Reset / Reload
                </button>
                <button class="btn-footer-report" (click)="exportToCsv()" [disabled]="rows.length === 0" matButton="filled">
                  <mat-icon>file_download</mat-icon> Export CSV
                </button>
                <button class="btn-footer-report" (click)="printReport()" [disabled]="rows.length === 0" matButton="filled">
                  <mat-icon>print</mat-icon> Print / PDF Report
                </button>
              </div>
              <button color="primary" class="btn-save-master-bottom app-button-save" (click)="saveSlots()" [disabled]="saving || rows.length === 0" matButton="filled">
                <mat-icon>save</mat-icon> Save Bell Schedule
              </button>
            </div>
          </mat-card>
        </div>
      }
    </div>
    
    <!-- 🖨️ PRINTABLE BELL SCHEDULE SHEET (Hidden on screen, visible during window.print) -->
    @if (rows.length > 0) {
      <div class="printable-bell-schedule-sheet" id="printBellScheduleArea">
        <div class="print-header">
          <div class="print-brand-badge">IMSERP ACADEMIC TIMETABLE SYSTEM</div>
          <h1 class="print-institute-name">{{ instituteName }}</h1>
          <div class="print-branch-name">{{ currentBranchDisplayName }}</div>
          <h2 class="print-doc-title">OFFICIAL PERIOD & BELL TIMINGS SCHEDULE (दैनिक घंटी व समय सारणी)</h2>
          <div class="print-meta-grid">
            <div class="meta-item">
              <span class="meta-lbl">School Timings:</span>
              <span class="meta-val">{{ computedSchoolHours }}</span>
            </div>
            <div class="meta-item">
              <span class="meta-lbl">Teaching Periods:</span>
              <span class="meta-val">{{ teachingPeriodCount }} Periods</span>
            </div>
            <div class="meta-item">
              <span class="meta-lbl">Breaks / Recess:</span>
              <span class="meta-val">{{ breakCount }}</span>
            </div>
            @if (activityCount > 0) {
              <div class="meta-item">
                <span class="meta-lbl">Activities / Co-Curricular:</span>
                <span class="meta-val">{{ activityCount }}</span>
              </div>
            }
            <div class="meta-item">
              <span class="meta-lbl">Applicable Campus:</span>
              <span class="meta-val">{{ currentScopeText }}</span>
            </div>
            <div class="meta-item">
              <span class="meta-lbl">Generated On (IST):</span>
              <span class="meta-val">{{ reportGeneratedOnIst }}</span>
            </div>
          </div>
        </div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width: 50px; text-align: center;">#</th>
              <th>Period / Slot Name</th>
              <th style="width: 120px; text-align: center;">Start Time</th>
              <th style="width: 120px; text-align: center;">End Time</th>
              <th style="width: 150px; text-align: center;">Time Slot</th>
              <th style="width: 90px; text-align: center;">Duration</th>
              <th style="width: 130px; text-align: center;">Slot Type</th>
              <th style="width: 80px; text-align: center;">Status</th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows; track r; let idx = $index) {
              <tr [class.print-break-row]="r.isBreak" [class.print-act-row]="isActivitySlot(r)">
                <td style="text-align: center; font-weight: bold;">{{ idx + 1 }}</td>
                <td class="print-name-cell">
                  <strong>{{ r.name }}</strong>
                  @if (r.isBreak) {
                    <span class="print-tag-break">(Interval)</span>
                  }
                  @if (isActivitySlot(r)) {
                    <span class="print-tag-act">({{ r.slotType }})</span>
                  }
                </td>
                <td style="text-align: center;">{{ r.startTime }}</td>
                <td style="text-align: center;">{{ r.endTime }}</td>
                <td style="text-align: center; font-weight: 600;">{{ r.timeSlot }}</td>
                <td style="text-align: center;">{{ getSlotDurationMinutes(r.startTime, r.endTime) }} mins</td>
                <td style="text-align: center;">{{ r.slotType || (r.isBreak ? 'Break' : 'Teaching') }}</td>
                <td style="text-align: center;">{{ r.isActive ? 'Active' : 'Inactive' }}</td>
              </tr>
            }
          </tbody>
        </table>
        <div class="print-footer-signatures">
          <div class="print-sign-col">
            <div class="sign-line"></div>
            <div class="sign-title">Timetable In-charge</div>
            <div class="sign-sub">Prepared By</div>
          </div>
          <div class="print-sign-col">
            <div class="sign-line"></div>
            <div class="sign-title">Academic Coordinator</div>
            <div class="sign-sub">Verified By</div>
          </div>
          <div class="print-sign-col">
            <div class="sign-seal-box">Institutional Seal / Stamp</div>
            <div class="sign-line"></div>
            <div class="sign-title">Principal / Director</div>
            <div class="sign-sub">Approved By</div>
          </div>
        </div>
        <div class="print-system-footer">
          <span>IMSERP • School & Coaching Management System</span>
          <span>Official Timings Schedule • Generated in Indian Standard Time (IST)</span>
        </div>
      </div>
    }
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    
    /* 🤖 Smart AI Bell Card */
    .smart-bell-card {
      background: #ffffff;
      border-radius: 14px;
      border: 1px solid #bfdbfe;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 0;
      margin-bottom: 20px;
    }

    .smart-bell-header {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 18px 24px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-wrap: wrap;

      .smart-bell-icon-wrap {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
        mat-icon { font-size: 26px; width: 26px; height: 26px; }

        &.bell-ringing {
          animation: bell-ring 0.6s infinite alternate ease-in-out;
          background: #dc2626;
        }
      }

      .smart-bell-title-wrap {
        flex: 1 1 300px;
        .smart-bell-headline {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          .bell-card-title {
            margin: 0;
            font-size: 1.15rem;
            font-weight: 700;
            color: #1e3a8a;
          }
          .live-status-chip {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 3px 10px;
            border-radius: 20px;
            font-size: 0.76rem;
            font-weight: 600;
            &.status-live {
              background: #dcfce7;
              color: #15803d;
              border: 1px solid #86efac;
              .pulse-dot { background: #22c55e; }
            }
            &.status-standby {
              background: #f1f5f9;
              color: #475569;
              border: 1px solid #cbd5e1;
              .pulse-dot { background: #94a3b8; }
            }
            .pulse-dot {
              width: 8px;
              height: 8px;
              border-radius: 50%;
              display: inline-block;
            }
          }
        }
        .bell-card-sub {
          margin: 4px 0 0;
          font-size: 0.82rem;
          color: #3b82f6;
        }
      }

      .smart-bell-header-actions {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .btn-instant-ring {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        color: #ffffff;
        border: none;
        padding: 6px 14px;
        border-radius: 8px;
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2);
        transition: all 0.15s ease;
        mat-icon { font-size: 16px; width: 16px; height: 16px; }
        &:hover { transform: translateY(-1px); box-shadow: 0 4px 8px rgba(37, 99, 235, 0.3); }
      }

      .btn-emergency-siren {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: #fef2f2;
        color: #dc2626;
        border: 1px solid #fecaca;
        padding: 6px 14px;
        border-radius: 8px;
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #dc2626; }
        &:hover { background: #fee2e2; border-color: #fca5a5; }
      }

      .btn-stop-siren {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: #dc2626;
        color: #ffffff;
        border: none;
        padding: 6px 14px;
        border-radius: 8px;
        font-size: 0.8rem;
        font-weight: 800;
        cursor: pointer;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }

      .pulse-emergency {
        animation: pulse-red 1s infinite alternate;
      }
      @keyframes pulse-red {
        0% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.7); }
        100% { box-shadow: 0 0 0 10px rgba(220, 38, 38, 0); }
      }

      .smart-bell-toggle-box {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 4px;
        .toggle-label {
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
          color: #1e40af;
          letter-spacing: 0.5px;
        }
      }
    }

    /* 🌅 Morning Assembly Card Styling */
    .assembly-routine-card {
      margin: 0 20px 16px;
      background: #ffffff;
      border: 1px solid #fed7aa;
      border-radius: 12px;
      overflow: hidden;
    }

    .assembly-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 18px;
      background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%);
      border-bottom: 1px solid #fed7aa;
      gap: 12px;
      flex-wrap: wrap;

      .assembly-header-left {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .assembly-icon-chip {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: #ea580c;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 20px; width: 20px; height: 20px; }
      }
      .assembly-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: #9a3412;
      }
      .assembly-sub {
        margin: 2px 0 0;
        font-size: 0.78rem;
        color: #c2410c;
      }
    }

    .assembly-body-grid {
      padding: 16px 20px;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 14px;
      align-items: flex-start;

      .full-width-row {
        grid-column: 1 / -1;
      }
    }

    .assembly-field-wrap {
      display: flex;
      flex-direction: column;
      width: 100%;
      min-width: 0;
    }

    .assembly-full-width-field {
      grid-column: 1 / -1;
      width: 100%;
      margin-top: 2px;
    }

    .field-icon-orange {
      color: #ea580c !important;
      margin-right: 8px;
      font-size: 20px !important;
      width: 20px !important;
      height: 20px !important;
      line-height: 20px !important;
    }

    .assembly-mat-field {
      width: 100%;

      ::ng-deep .mat-mdc-text-field-wrapper {
        background-color: #ffffff !important;
        border-radius: 8px !important;
      }

      ::ng-deep .mat-mdc-form-field-subscript-wrapper {
        margin-top: 2px !important;
      }

      .assembly-time-picker-input {
        font-weight: 700;
        font-size: 0.95rem;
        color: #0f172a;
        cursor: pointer;
      }
    }

    .field-suffix-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .btn-transliterate-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 28px !important;
      padding: 0 10px !important;
      border-radius: 14px !important;
      background: #eff6ff !important;
      border: 1px solid #bfdbfe !important;
      color: #1e40af !important;
      font-size: 0.74rem !important;
      font-weight: 700 !important;
      cursor: pointer;
      transition: all 0.15s ease;

      mat-icon {
        color: #2563eb;
      }

      &:hover:not(:disabled) {
        background: #dbeafe !important;
        border-color: #93c5fd !important;
      }
    }

    .field-hint-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 4px;
      padding: 0 4px;
      font-size: 0.74rem;
      gap: 10px;
      flex-wrap: wrap;

      .hint-transliterate {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: #15803d;
        font-weight: 600;
        mat-icon {
          font-size: 15px;
          width: 15px;
          height: 15px;
          color: #16a34a;
        }
      }

      .hint-placeholders {
        color: #64748b;
        font-style: italic;
      }
    }

    .quick-time-pills {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 6px;
      margin-bottom: 4px;
      padding-left: 2px;

      .pills-label {
        font-size: 0.72rem;
        font-weight: 700;
        color: #9a3412;
      }

      .time-pill-btn {
        background: #ffffff;
        border: 1px solid #fed7aa;
        color: #9a3412;
        font-size: 0.72rem;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 12px;
        cursor: pointer;
        transition: all 0.15s ease;

        &:hover {
          background: #ffedd5;
          border-color: #fb923c;
        }

        &.active {
          background: #ea580c;
          border-color: #ea580c;
          color: #ffffff;
          font-weight: 700;
          box-shadow: 0 2px 4px rgba(234, 88, 12, 0.25);
        }
      }
    }

    .day-check-pills {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .day-toggle-card {
      display: inline-flex;
      align-items: center;
      padding: 6px 12px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      transition: all 0.2s ease;
      &.active {
        background: #fff7ed;
        border-color: #fb923c;
        box-shadow: 0 2px 6px rgba(249, 115, 22, 0.12);
      }
      .day-toggle-lbl {
        font-weight: 700;
        font-size: 0.85rem;
        color: #1e293b;
      }
    }

    .day-check-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #475569;
      cursor: pointer;
      transition: all 0.15s;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #94a3b8; }

      &.active {
        background: #ffedd5;
        border-color: #fb923c;
        color: #9a3412;
        font-weight: 700;
        mat-icon { color: #ea580c; }
      }
    }

    .assembly-test-buttons-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 6px;
      padding-top: 10px;
      border-top: 1px dashed #fed7aa;
    }

    .banner-assembly {
      border-left: 4px solid #ea580c;
      background: linear-gradient(135deg, #fff7ed 0%, #ffffff 100%) !important;
    }

    .banner-emergency {
      border-left: 4px solid #dc2626;
      background: linear-gradient(135deg, #fef2f2 0%, #ffffff 100%) !important;
    }

    .text-assembly-live {
      color: #ea580c !important;
      font-weight: 700;
    }

    .text-assembly-upcoming {
      color: #c2410c !important;
      font-weight: 600;
    }

    @keyframes bell-ring {
      0% { transform: rotate(-15deg); }
      100% { transform: rotate(15deg); }
    }

    .live-countdown-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin: 0 20px;
      padding: 14px 20px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      flex-wrap: wrap;

      .live-banner-left {
        display: flex;
        align-items: center;
        gap: 14px;
        .banner-icon {
          font-size: 28px;
          width: 28px;
          height: 28px;
          color: #2563eb;
        }
        .banner-slot-name {
          font-size: 0.95rem;
          color: #0f172a;
          strong { color: #1e3a8a; }
          .slot-time-badge {
            margin-left: 8px;
            padding: 2px 8px;
            background: #e0e7ff;
            color: #3730a3;
            border-radius: 6px;
            font-size: 0.76rem;
            font-weight: 600;
          }
        }
        .banner-subtext {
          font-size: 0.78rem;
          color: #64748b;
          margin-top: 2px;
        }
      }

      .live-banner-right {
        .countdown-clock {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          padding: 6px 14px;
          border-radius: 8px;
          .countdown-label {
            font-size: 0.78rem;
            font-weight: 600;
            color: #1e40af;
          }
          .countdown-val {
            font-size: 1.25rem;
            font-weight: 800;
            color: #1d4ed8;
            font-family: monospace;
          }
        }
      }
    }

    .bell-controls-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 16px;
      padding: 0 20px;
    }

    .bell-control-panel {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;

      .panel-heading {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 14px;
        background: #f1f5f9;
        border-bottom: 1px solid #e2e8f0;
        font-size: 0.84rem;
        font-weight: 700;
        color: #334155;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      }

      .panel-body {
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
    }

    .control-row {
      display: flex;
      flex-direction: column;
      gap: 5px;
      .c-label {
        font-size: 0.78rem;
        font-weight: 600;
        color: #475569;
      }
      .bell-select {
        height: 38px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        padding: 0 10px;
        font-size: 0.85rem;
        color: #1e293b;
        outline: none;
        &:focus { border-color: #2563eb; }
      }
    }

    .bell-test-buttons-wrap {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 6px;

      .btn-test-action {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 36px;
        border-radius: 8px;
        font-size: 0.8rem;
        font-weight: 600;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        color: #334155;
        cursor: pointer;
        transition: all 0.2s;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
        &:hover {
          background: #eff6ff;
          border-color: #93c5fd;
          color: #1d4ed8;
        }
        &.highlight-btn {
          background: #eff6ff;
          border-color: #3b82f6;
          color: #1d4ed8;
          &:hover {
            background: #dbeafe;
          }
        }
      }
    }

    .template-editor-box {
      margin: 0 20px;
      border: 1px dashed #cbd5e1;
      border-radius: 10px;
      background: #fafafa;
      overflow: hidden;

      .template-box-header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 16px;
        cursor: pointer;
        user-select: none;
        &:hover { background: #f1f5f9; }
        .tpl-icon { font-size: 20px; width: 20px; height: 20px; color: #64748b; }
        .tpl-title { font-size: 0.84rem; font-weight: 600; color: #334155; }
        .tpl-hint { font-size: 0.74rem; color: #94a3b8; margin-left: auto; }
        .tpl-chevron { font-size: 20px; width: 20px; height: 20px; color: #64748b; }
      }

      .template-inputs-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
        padding: 14px 16px;
        border-top: 1px solid #e2e8f0;
        @media (max-width: 768px) { grid-template-columns: 1fr; }
        .tpl-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
          .tpl-label { font-size: 0.76rem; font-weight: 600; color: #475569; }
          .tpl-input {
            height: 36px;
            border-radius: 6px;
            border: 1px solid #cbd5e1;
            padding: 0 10px;
            font-size: 0.82rem;
            outline: none;
            &:focus { border-color: #2563eb; }
          }
        }
      }
    }

    .bell-footer-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 20px 18px;
      background: #ffffff;
      border-top: 1px solid #f1f5f9;
      flex-wrap: wrap;

      .footer-note {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.78rem;
        color: #64748b;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #3b82f6; flex-shrink: 0; }
      }

      .btn-save-bell {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 0 20px;
        height: 40px;
        border-radius: 8px;
        font-weight: 600;
      }
    }
.page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
      box-sizing: border-box;
    }

    /* Strict Light Blue Header matching RULE */
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-radius: 14px;
      padding: 18px 24px;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.05);

      .header-left {
        display: flex;
        align-items: center;
        gap: 14px;
        min-width: 0;
      }

      .header-icon-box {
        background: #2563eb;
        color: #ffffff;
        border-radius: 10px;
        box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 24px; width: 24px; height: 24px; }
      }

      .page-title {
        color: #1e3a8a;
        font-weight: 700;
        font-size: 1.25rem;
        margin: 0 0 2px 0;
      }

      .page-subtitle {
        color: #3b82f6;
        font-size: 0.85rem;
        margin: 0;
        font-weight: 500;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
        margin-left: auto;
      }
    }

    .branch-selector-wrap {
      display: flex;
      align-items: center;
      background: #ffffff;
      padding: 0 12px;
      height: 40px;
      box-sizing: border-box;
      border-radius: 8px;
      border: 1px solid #bfdbfe;
      box-shadow: 0 1px 2px rgba(0,0,0,0.03);
      transition: all 0.2s ease;
      min-width: 360px;

      &:hover {
        border-color: #93c5fd;
      }

      &:focus-within {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
      }

      .branch-mat-select {
        width: 100%;
        display: flex;
        align-items: center;
        cursor: pointer;

        .mat-mdc-select-trigger {
          display: flex;
          align-items: center;
          height: 38px;
          width: 100%;
          min-width: 0;
        }

        .mat-mdc-select-value {
          font-size: 0.85rem;
          font-weight: 600;
          color: #1e293b;
          min-width: 0;
          width: 100%;
          overflow: hidden;
        }

        .trigger-row {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          width: 100%;
          overflow: hidden;

          .branch-label {
            font-size: 0.82rem;
            font-weight: 700;
            color: #1e40af;
            white-space: nowrap;
            line-height: 1;
            flex-shrink: 0;
          }

          .trigger-icon {
            font-size: 0.95rem;
            line-height: 1;
            flex-shrink: 0;
          }

          .trigger-name {
            font-size: 0.85rem;
            font-weight: 600;
            color: #1e293b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            min-width: 0;
            flex: 1 1 auto;
          }
        }

        .mat-mdc-select-arrow-wrapper {
          transform: translateY(0);
          flex-shrink: 0;
          margin-left: 8px;
          .mat-mdc-select-arrow {
            color: #2563eb;
          }
        }
      }
    }

    ::ng-deep .branch-select-panel {
      width: 100% !important;
      min-width: 100% !important;
      max-width: calc(100vw - 28px) !important;
      box-sizing: border-box !important;
      border-radius: 12px !important;
      border: 1px solid #bfdbfe !important;
      background: #ffffff !important;
      box-shadow: 0 12px 30px -4px rgba(37, 99, 235, 0.15), 0 4px 12px -2px rgba(15, 23, 42, 0.08) !important;
      padding: 6px !important;
      overflow-x: hidden !important;
      overflow-y: auto !important;
      margin-top: 4px !important;
      animation: panelFadeIn 0.15s ease-out !important;

      .mat-pseudo-checkbox {
        display: none !important;
      }

      .mat-mdc-option {
        min-height: 42px !important;
        padding: 0 14px !important;
        border-radius: 8px !important;
        margin-bottom: 3px !important;
        transition: all 0.15s ease !important;
        box-sizing: border-box !important;
        max-width: 100% !important;

        .mdc-list-item__primary-text {
          font-size: 0.86rem !important;
          color: #1e293b !important;
          font-weight: 600 !important;
          display: flex !important;
          align-items: center !important;
          gap: 10px !important;
          width: 100% !important;
          min-width: 0 !important;
          overflow: hidden !important;
        }

        .opt-icon {
          font-size: 1rem;
          line-height: 1;
          flex-shrink: 0;
        }

        .opt-title {
          flex: 1 1 auto;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .opt-badge {
          margin-left: auto;
          font-size: 0.72rem;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 12px;
          background: #eff6ff;
          color: #2563eb;
          border: 1px solid #bfdbfe;
          flex-shrink: 0;
        }

        &:hover:not(.mdc-list-item--disabled) {
          background-color: #f1f5f9 !important;
        }

        &.mdc-list-item--selected:not(.mdc-list-item--disabled) {
          background-color: #eff6ff !important;
          .mdc-list-item__primary-text {
            color: #1e40af !important;
            font-weight: 700 !important;
          }
          .opt-badge {
            background: #2563eb;
            color: #ffffff;
            border-color: #2563eb;
          }
        }
      }
    }

    @keyframes panelFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .btn-header-action {
      display: inline-flex !important;
      align-items: center !important;
      gap: 6px;
      background: #ffffff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-weight: 600;
      font-size: 0.84rem;
      border-radius: 8px;
      padding: 0 14px;
      height: 40px;
      box-sizing: border-box;
      cursor: pointer;
      white-space: nowrap !important;
      flex-shrink: 0;
      transition: all 0.2s;
      box-shadow: 0 1px 2px rgba(0,0,0,0.03);
      &:hover:not(:disabled) {
        background: #eff6ff;
        border-color: #93c5fd;
        color: #1d4ed8;
      }
      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .btn-save-master {
      background: #2563eb !important;
      color: #ffffff !important;
      font-weight: 700 !important;
      border-radius: 8px;
      padding: 0 20px;
      height: 40px;
      white-space: nowrap !important;
      flex-shrink: 0;
      display: inline-flex !important;
      align-items: center !important;
      gap: 6px;
    }

    /* Generator Card */
    .generator-card {
      border-radius: 14px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      padding: 20px;
      margin-bottom: 18px;
    }

    .gen-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 16px;
      flex-wrap: wrap;
      gap: 12px;
    }

    .gen-badge {
      display: inline-block;
      font-size: 0.72rem;
      font-weight: 700;
      color: #2563eb;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 2px 8px;
      border-radius: 6px;
      margin-bottom: 4px;
    }

    .gen-title {
      margin: 0 0 2px 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #0f172a;
    }

    .gen-sub {
      margin: 0;
      font-size: 0.8rem;
      color: #64748b;
    }

    .quick-presets {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;

      .preset-label {
        font-size: 0.78rem;
        font-weight: 600;
        color: #64748b;
      }

      .preset-btn {
        background: #f1f5f9;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 0.75rem;
        font-weight: 600;
        color: #334155;
        cursor: pointer;
        transition: all 0.2s;
        &:hover {
          background: #eff6ff;
          border-color: #93c5fd;
          color: #1d4ed8;
        }
      }
    }

    .gen-inputs-grid {
      display: flex;
      flex-wrap: nowrap;
      gap: 12px;
      align-items: flex-start;
      background: #f8fafc;
      padding: 16px;
      border-radius: 10px;
      border: 1px solid #f1f5f9;
      overflow-x: auto;
    }

    .gen-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex: 1 1 0;
      min-width: 120px;

      .g-label {
        font-size: 0.78rem;
        font-weight: 700;
        color: #475569;
        white-space: nowrap;
        height: 18px;
        line-height: 18px;
        display: block;
      }

      .g-input, .g-select {
        height: 38px;
        padding: 0 10px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        font-size: 0.85rem;
        color: #1e293b;
        background: #ffffff;
        outline: none;
        width: 100%;
        box-sizing: border-box;
        transition: border 0.2s;
        &:focus { border-color: #2563eb; }
      }
    }

    .time-single-input {
      font-weight: 600;
      color: #0f172a;
      cursor: pointer;
    }

    .gen-action-col {
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex-shrink: 0;

      .g-label {
        height: 18px;
        line-height: 18px;
        display: block;
      }
    }

    .btn-run-generator {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      height: 38px;
      background: #16a34a;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      font-weight: 700;
      font-size: 0.88rem;
      cursor: pointer;
      transition: all 0.2s;
      padding: 0 18px;
      white-space: nowrap !important;
      box-shadow: 0 2px 4px rgba(22, 163, 74, 0.2);
      &:hover { background: #15803d; }
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    .row-time-input {
      height: 36px;
      padding: 0 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 0.88rem;
      font-weight: 600;
      color: #0f172a;
      background: #ffffff;
      cursor: pointer;
      outline: none;
      transition: all 0.2s;
      width: 130px;
      box-sizing: border-box;

      &:focus {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
      }
    }

    /* Summary Bar */
    .summary-bar {
      display: flex;
      gap: 10px;
      margin-bottom: 18px;
      flex-wrap: wrap;
    }

    .summary-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 0.8rem;
      color: #475569;
      box-shadow: 0 1px 2px rgba(0,0,0,0.02);

      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #64748b; }
      strong { color: #0f172a; }

      &.primary-pill {
        background: #eff6ff;
        border-color: #bfdbfe;
        color: #1e40af;
        mat-icon { color: #2563eb; }
        strong { color: #1e3a8a; }
      }

      &.branch-pill {
        margin-left: auto;
        background: #faf5ff;
        border-color: #e9d5ff;
        color: #6b21a8;
        mat-icon { color: #9333ea; }
        strong { color: #581c87; }
      }
    }

    /* Table Card */
    .slots-table-card {
      border-radius: 14px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      padding: 20px;
    }

    .table-header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;

      .table-title {
        margin: 0 0 2px 0;
        font-size: 1.05rem;
        font-weight: 700;
        color: #0f172a;
      }
      .table-subtitle {
        margin: 0;
        font-size: 0.78rem;
        color: #64748b;
      }
    }

    .table-header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .btn-table-action {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      color: #334155;
      font-weight: 600;
      font-size: 0.82rem;
      border-radius: 6px;
      padding: 6px 12px;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover:not(:disabled) {
        background: #f1f5f9;
        border-color: #94a3b8;
        color: #0f172a;
      }
      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; }
    }

    .btn-add-row {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-weight: 700;
      font-size: 0.82rem;
      border-radius: 6px;
      padding: 6px 14px;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      &:hover { background: #dbeafe; }
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }

    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
    }

    .slots-table {
      width: 100%;
      min-width: 900px;
      border-collapse: collapse;

      th {
        background: #f8fafc;
        padding: 10px 12px;
        font-size: 0.75rem;
        font-weight: 700;
        color: #475569;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        border-bottom: 2px solid #e2e8f0;
      }

      td {
        padding: 9px 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }

      tr:hover td {
        background: #fbfdff;
      }

      tr.is-break-row td {
        background: #fffbeb;
      }
    }

    .order-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      border-radius: 6px;
      background: #e2e8f0;
      color: #334155;
      font-weight: 700;
      font-size: 0.78rem;

      &.break-order {
        background: #fef3c7;
        color: #92400e;
      }
    }

    .name-cell {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .slot-icon-box {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: #eff6ff;
      color: #2563eb;
      border: 1px solid #bfdbfe;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      mat-icon {
        font-size: 18px;
        width: 22px;
        height: 22px;
        line-height: 22px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
      }

      &.is-break {
        background: #fef3c7;
        color: #b45309;
        border-color: #fde68a;
      }
    }

    .row-input {
      flex: 1;
      min-width: 0;
      height: 36px;
      padding: 0 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 0.86rem;
      color: #1e293b;
      outline: none;
      transition: all 0.2s;
      &:focus { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15); }
    }

    .preview-slot-pill {
      display: inline-block;
      font-family: monospace;
      font-size: 0.8rem;
      font-weight: 700;
      color: #1e40af;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 3px 10px;
      border-radius: 6px;

      &.break-pill {
        background: #fef3c7;
        border-color: #fde68a;
        color: #92400e;
      }
    }

    .type-pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 0.76rem;
      font-weight: 700;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #475569;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;

      &:hover {
        filter: brightness(0.95);
        box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      }

      .slot-badge-icon {
        font-size: 15px;
        width: 18px;
        height: 18px;
        line-height: 18px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
      }
      .slot-badge-label {
        font-size: 0.76rem;
      }
      .slot-badge-arrow {
        font-size: 16px;
        width: 16px;
        height: 16px;
        line-height: 16px;
        opacity: 0.6;
        margin-left: -2px;
      }
    }

    /* Slot type badge color schemes */
    .badge-teaching {
      background: #eff6ff !important;
      border-color: #bfdbfe !important;
      color: #1e40af !important;
      .slot-badge-icon { color: #2563eb !important; }
    }
    .badge-break {
      background: #fef3c7 !important;
      border-color: #fde68a !important;
      color: #92400e !important;
      .slot-badge-icon { color: #d97706 !important; }
    }
    .badge-quiz {
      background: #f3e8ff !important;
      border-color: #e9d5ff !important;
      color: #6b21a8 !important;
      .slot-badge-icon { color: #9333ea !important; }
    }
    .badge-play {
      background: #dcfce7 !important;
      border-color: #bbf7d0 !important;
      color: #166534 !important;
      .slot-badge-icon { color: #16a34a !important; }
    }
    .badge-activity {
      background: #ccfbf1 !important;
      border-color: #99f6e4 !important;
      color: #115e59 !important;
      .slot-badge-icon { color: #0d9488 !important; }
    }
    .badge-assembly {
      background: #ffedd5 !important;
      border-color: #fed7aa !important;
      color: #9a3412 !important;
      .slot-badge-icon { color: #ea580c !important; }
    }
    .badge-dance {
      background: #fce7f3 !important;
      border-color: #fbcfe8 !important;
      color: #9d174d !important;
      .slot-badge-icon { color: #db2777 !important; }
    }
    .badge-singing {
      background: #ede9fe !important;
      border-color: #ddd6fe !important;
      color: #5b21b6 !important;
      .slot-badge-icon { color: #7c3aed !important; }
    }
    .badge-art {
      background: #cffafe !important;
      border-color: #a5f3fc !important;
      color: #155e75 !important;
      .slot-badge-icon { color: #0891b2 !important; }
    }
    .badge-drawing {
      background: #e0e7ff !important;
      border-color: #c7d2fe !important;
      color: #3730a3 !important;
      .slot-badge-icon { color: #4f46e5 !important; }
    }
    .badge-antakshri {
      background: #fef9c3 !important;
      border-color: #fef08a !important;
      color: #854d0e !important;
      .slot-badge-icon { color: #ca8a04 !important; }
    }
    .badge-custom {
      background: #f1f5f9 !important;
      border-color: #cbd5e1 !important;
      color: #334155 !important;
      .slot-badge-icon { color: #64748b !important; }
    }

    tr.is-activity-row td {
      background: #faf5ff;
    }

    .order-badge.activity-order {
      background: #f3e8ff;
      color: #7e22ce;
    }

    .slot-icon-box.is-activity {
      background: #f3e8ff;
      color: #9333ea;
      border-color: #e9d5ff;
    }

    .preview-slot-pill.activity-pill {
      background: #f3e8ff;
      border-color: #e9d5ff;
      color: #7e22ce;
    }

    ::ng-deep .slot-type-menu-panel {
      border-radius: 10px !important;
      overflow: hidden;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08) !important;

      .menu-head {
        padding: 6px 16px;
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        color: #94a3b8;
        letter-spacing: 0.5px;
      }
      .mat-mdc-menu-item {
        min-height: 40px;
        font-size: 0.85rem;
        mat-icon {
          margin-right: 10px;
          font-size: 20px;
          width: 20px;
          height: 20px;
        }
      }
    }

    .action-btns {
      display: flex;
      justify-content: center;
      gap: 4px;
    }

    .btn-icon-move, .btn-icon-del {
      background: transparent;
      border: none;
      border-radius: 4px;
      padding: 3px;
      cursor: pointer;
      color: #64748b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      &:hover { background: #f1f5f9; color: #0f172a; }
      &:disabled { opacity: 0.3; cursor: not-allowed; }
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    .btn-icon-del:hover {
      background: #fee2e2 !important;
      color: #dc2626 !important;
    }

    .table-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid #f1f5f9;
      flex-wrap: wrap;
      gap: 12px;

      .footer-left-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .btn-footer-report {
        color: #1e40af !important;
        font-weight: 600 !important;
        font-size: 0.82rem !important;
        border: 1px solid #bfdbfe !important;
        border-radius: 6px !important;
        padding: 0 12px !important;
        height: 38px !important;
        background: #eff6ff !important;
        &:hover:not(:disabled) {
          background: #dbeafe !important;
        }
        &:disabled {
          opacity: 0.5;
        }
        mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; margin-right: 4px; }
      }
    }

    .btn-save-master-bottom {
      background: #2563eb !important;
      color: #ffffff !important;
      font-weight: 700 !important;
      border-radius: 8px;
      padding: 0 24px;
      height: 42px;
    }

    .empty-cell {
      text-align: center;
      padding: 40px 10px;
      color: #94a3b8;
      .empty-icon { font-size: 36px; width: 36px; height: 36px; color: #cbd5e1; margin-bottom: 8px; }
      p { margin: 0; font-size: 0.85rem; }
    }

    /* ====================================================
       RESPONSIVE BREAKPOINTS (Desktop, Tablet, Mobile)
       ==================================================== */
    @media (max-width: 1100px) {
      .gen-inputs-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 12px;
        align-items: flex-start;
      }
      .gen-action-col {
        grid-column: 1 / -1;
        .btn-run-generator {
          width: 100%;
        }
      }
    }

    @media (max-width: 960px) {
      .page-header {
        flex-direction: column;
        align-items: stretch;
        padding: 16px;
        gap: 14px;

        .header-left {
          width: 100%;
        }

        .header-actions {
          width: 100%;
          flex-direction: column;
          align-items: stretch;
          gap: 10px;
          margin-left: 0;
        }

        .branch-selector-wrap {
          width: 100%;
          box-sizing: border-box;
          min-width: 0;
          padding: 0 10px;

          .branch-mat-select {
            width: 100%;
          }
        }

        .btn-save-master {
          width: 100%;
          justify-content: center;
        }
      }

      .table-header-row {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;

        .btn-add-row {
          width: 100%;
          justify-content: center;
        }
      }
    }

    @media (max-width: 768px) {
      .generator-card, .slots-table-card {
        padding: 14px;
      }

      .gen-header {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }

      .quick-presets {
        width: 100%;
        .preset-btn {
          flex: 1 1 auto;
          text-align: center;
        }
      }

      .summary-bar {
        gap: 8px;
        .summary-pill {
          flex: 1 1 auto;
          justify-content: center;
          &.branch-pill {
            margin-left: 0;
          }
        }
      }

      .table-footer {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;

        .btn-reset, .btn-save-master-bottom {
          width: 100%;
          justify-content: center;
        }
      }
    }

    @media (max-width: 480px) {
      .page-header {
        padding: 12px;

        .header-left {
          gap: 10px;
        }

        .header-icon-box {
          width: 38px;
          height: 38px;
          mat-icon { font-size: 20px; width: 20px; height: 20px; }
        }

        .page-title {
          font-size: 1.05rem;
        }

        .page-subtitle {
          font-size: 0.78rem;
        }

        .branch-selector-wrap {
          padding: 0 8px;
          gap: 6px;

          .branch-label {
            font-size: 0.74rem;
          }

          .branch-mat-select {
            .trigger-row {
              .trigger-name {
                font-size: 0.78rem;
              }
            }
          }
        }
      }

      .gen-inputs-grid {
        grid-template-columns: 1fr;
      }

      .table-responsive {
        margin: 0 -14px;
        width: calc(100% + 28px);
      }
    }

    /* =========================================================================
       🖨️ PRINTABLE BELL SCHEDULE STYLES
       ========================================================================= */
    .printable-bell-schedule-sheet {
      display: none;
    }

    @media print {
      body {
        background: #ffffff !important;
        color: #0f172a !important;
      }

      .page-container,
      .page-header,
      .generator-card,
      .summary-bar,
      .slots-table-card,
      .no-print,
      mat-progress-bar {
        display: none !important;
      }

      ::ng-deep .mat-toolbar,
      ::ng-deep .sidenav,
      ::ng-deep .sidebar,
      ::ng-deep app-footer,
      ::ng-deep app-quick-settings-drawer,
      ::ng-deep .app-sidebar,
      ::ng-deep .app-header {
        display: none !important;
      }

      .printable-bell-schedule-sheet {
        display: block !important;
        position: relative !important;
        width: 100% !important;
        padding: 8mm 12mm !important;
        background: #ffffff !important;
        color: #0f172a !important;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
        box-sizing: border-box !important;
      }

      .print-header {
        text-align: center;
        border-bottom: 2px solid #1e3a8a;
        padding-bottom: 10px;
        margin-bottom: 14px;
      }

      .print-brand-badge {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 1.5px;
        color: #2563eb;
        text-transform: uppercase;
        margin-bottom: 3px;
      }

      .print-institute-name {
        font-size: 18pt;
        font-weight: 800;
        color: #1e3a8a;
        margin: 0 0 3px 0;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .print-branch-name {
        font-size: 10.5pt;
        font-weight: 600;
        color: #475569;
        margin-bottom: 6px;
      }

      .print-doc-title {
        font-size: 12pt;
        font-weight: 700;
        color: #0f172a;
        margin: 4px 0 10px 0;
        background: #eff6ff;
        padding: 5px 12px;
        border: 1px solid #bfdbfe;
        border-radius: 6px;
        display: inline-block;
      }

      .print-meta-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        text-align: left;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        padding: 6px 10px;
        border-radius: 6px;
        font-size: 8.5pt;

        .meta-item {
          display: flex;
          gap: 6px;
          .meta-lbl { color: #64748b; font-weight: 500; }
          .meta-val { color: #0f172a; font-weight: 700; }
        }
      }

      .print-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 12px;
        font-size: 9pt;

        th, td {
          border: 1px solid #cbd5e1;
          padding: 6px 8px;
          text-align: left;
        }

        th {
          background: #eff6ff !important;
          color: #1e3a8a !important;
          font-weight: 700;
          font-size: 8.5pt;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        tr.print-break-row {
          background: #fefce8 !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        tr.print-act-row {
          background: #fdf4ff !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .print-tag-break {
          font-size: 7.5pt;
          color: #b45309;
          font-weight: 600;
          margin-left: 5px;
        }

        .print-tag-act {
          font-size: 7.5pt;
          color: #7e22ce;
          font-weight: 600;
          margin-left: 5px;
        }
      }

      .print-footer-signatures {
        display: flex;
        justify-content: space-between;
        margin-top: 36px;
        padding-top: 16px;
        page-break-inside: avoid;

        .print-sign-col {
          text-align: center;
          width: 160px;

          .sign-seal-box {
            border: 1px dashed #94a3b8;
            height: 40px;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 7pt;
            color: #94a3b8;
            text-transform: uppercase;
          }

          .sign-line {
            border-top: 1px solid #0f172a;
            margin-bottom: 4px;
          }

          .sign-title {
            font-size: 9pt;
            font-weight: 700;
            color: #0f172a;
          }

          .sign-sub {
            font-size: 7.5pt;
            color: #64748b;
          }
        }
      }

      .print-system-footer {
        margin-top: 20px;
        border-top: 1px solid #e2e8f0;
        padding-top: 6px;
        display: flex;
        justify-content: space-between;
        font-size: 7pt;
        color: #94a3b8;
      }
    }
  `]
})
export class PeriodSettingsComponent implements OnInit {
  readonly smartBell = inject(SmartBellService);
  savingBell = false;
  showTemplates = false;

  updateBellSetting(key: string, val: any): void {
    const current = { ...this.smartBell.settings() };
    (current as any)[key] = val;
    this.smartBell.settings.set(current);
  }

  onToggleSmartBell(enabled: boolean): void {
    this.updateBellSetting('isEnabled', enabled);
    this.saveBellSettings(true);
  }

  saveBellSettings(silent = false): void {
    this.savingBell = true;
    const s = this.smartBell.settings();
    const branchId = this.effectiveBranchId;
    this.schoolService.saveSmartBellSettings({ ...s, branchId }).subscribe({
      next: (res) => {
        this.savingBell = false;
        if (res) this.smartBell.settings.set(res);
        if (!silent) {
          this.confirmDialog.alert(
            'Smart Bell Preferences Saved',
            'AI voice warning and timetable bell automation settings have been safely updated in the database.',
            'success'
          );
        }
      },
      error: (err) => {
        this.savingBell = false;
        if (!silent) {
          this.confirmDialog.alert(
            'Save Failed',
            err?.error?.message || 'Failed to save smart bell preferences.',
            'danger'
          );
        }
      }
    });
  }

  testVoiceWarning(): void {
    const s = this.smartBell.settings();
    const active = this.smartBell.currentSlot() || { name: 'Period 1', startTime: '09:00 AM', endTime: '09:45 AM', timeSlot: '09:00 AM - 09:45 AM', id: 'sample', tenantId: '', isBreak: false, displayOrder: 1, isActive: true, createdAt: '' };
    this.smartBell.announcePreBellWarning(active, s.preBellWarningMinutes || 2);
  }

  testSchoolBell(): void {
    const s = this.smartBell.settings();
    this.smartBell.playBell(s.bellType || 'ElectricGong', s.bellDurationSeconds || 3, (s.volume || 100) / 100);
  }

  testFullSequence(): void {
    const active = this.smartBell.currentSlot() || { name: 'Period 1', startTime: '09:00 AM', endTime: '09:45 AM', timeSlot: '09:00 AM - 09:45 AM', id: 'sample', tenantId: '', isBreak: false, displayOrder: 1, isActive: true, createdAt: '' };
    this.testVoiceWarning();
    setTimeout(() => {
      this.smartBell.triggerPeriodEndBell(active);
    }, 4500);
  }

  triggerManualBellNow(seconds: number = 3): void {
    this.smartBell.triggerManualBell(seconds);
  }

  triggerEmergencyAlarm(): void {
    this.confirmDialog.confirm(
      '🚨 Activate Emergency Siren?',
      'Are you sure you want to trigger the campus-wide Emergency Evacuation Siren? This will immediately broadcast alarm tones and evacuation warnings across speakers.',
      'Yes, Activate Siren',
      'Cancel'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.smartBell.triggerEmergencySiren();
      }
    });
  }

  stopEmergencyAlarm(): void {
    this.smartBell.stopEmergencySiren();
  }

  testAssemblyCallout(): void {
    const s = this.smartBell.settings();
    this.smartBell.announceAssemblyCallout(s, s.assemblyWarningLeadMinutes || 5);
  }

  testAssemblyBell(): void {
    const s = this.smartBell.settings();
    this.smartBell.triggerAssemblyStartBell(s);
  }

  testAssemblyDismissal(): void {
    const s = this.smartBell.settings();
    this.smartBell.triggerAssemblyConclusion(s);
  }

  toggleAssemblyDay(day: string): void {
    const s = this.smartBell.settings();
    const rawDays = s.assemblyDaysOfWeek ?? 'Mon,Tue,Wed,Thu,Fri,Sat';
    let days = rawDays.split(',').map(d => d.trim()).filter(Boolean);
    if (days.includes(day)) {
      days = days.filter(d => d !== day);
    } else {
      days.push(day);
    }
    this.updateBellSetting('assemblyDaysOfWeek', days.join(','));
    this.smartBell.tick();
  }

  isAssemblyDayActive(day: string): boolean {
    const s = this.smartBell.settings();
    const rawDays = s.assemblyDaysOfWeek ?? 'Mon,Tue,Wed,Thu,Fri,Sat';
    const days = rawDays.split(',').map(d => d.trim()).filter(Boolean);
    return days.includes(day);
  }

  onAssemblyTimeChange(val24: string): void {
    if (!val24) return;
    const time12 = this.to12(val24);
    this.updateBellSetting('assemblyStartTime', time12);
  }

  setAssemblyTime(time12: string): void {
    this.updateBellSetting('assemblyStartTime', time12);
  }

  readonly hindiTrans = inject(HindiTransliterationService);
  isHindiTypingEnabled = true;
  isTranslatingCallout = false;
  isTranslatingDispersal = false;

  get selectedAssemblyTimeOption(): string {
    return this.smartBell.settings().assemblyStartTime || '08:45 AM';
  }

  get isCustomAssemblyTime(): boolean {
    const std = ['07:00 AM', '07:15 AM', '07:30 AM', '07:45 AM', '08:00 AM', '08:15 AM', '08:30 AM', '08:45 AM', '09:00 AM', '09:15 AM', '09:30 AM', '09:45 AM', '10:00 AM'];
    const current = this.smartBell.settings().assemblyStartTime;
    return !!current && !std.includes(current);
  }

  onAssemblyTimeSelectChange(val: string): void {
    if (val === 'CUSTOM') {
      this.promptCustomAssemblyTime();
      return;
    }
    this.setAssemblyTime(val);
  }

  promptCustomAssemblyTime(): void {
    this.confirmDialog.prompt(
      'Set Custom Assembly Start Time',
      'Enter the morning prayer start time below (e.g. 07:40 AM, 08:10 AM):',
      {
        inputLabel: 'Start Time (प्रार्थना शुरू होने का समय)',
        inputPlaceholder: 'e.g. 07:40 AM',
        initialValue: this.smartBell.settings().assemblyStartTime || '08:45 AM',
        confirmText: 'Set Time',
        cancelText: 'Cancel',
        type: 'info',
        inputType: 'text'
      }
    ).subscribe((res) => {
      if (res && res.trim()) {
        this.setAssemblyTime(res.trim());
      }
    });
  }

  async translateCalloutTemplate(): Promise<void> {
    const current = this.smartBell.settings().assemblyWarningTemplateHi || '';
    if (!current.trim()) return;
    this.isTranslatingCallout = true;
    try {
      const hi = await this.hindiTrans.transliterateSentence(current);
      this.updateBellSetting('assemblyWarningTemplateHi', hi);
    } finally {
      this.isTranslatingCallout = false;
    }
  }

  async translateDispersalTemplate(): Promise<void> {
    const current = this.smartBell.settings().assemblyDismissalTemplateHi || '';
    if (!current.trim()) return;
    this.isTranslatingDispersal = true;
    try {
      const hi = await this.hindiTrans.transliterateSentence(current);
      this.updateBellSetting('assemblyDismissalTemplateHi', hi);
    } finally {
      this.isTranslatingDispersal = false;
    }
  }

  resetCalloutTemplate(): void {
    this.updateBellSetting('assemblyWarningTemplateHi', 'ध्यान दें, सभी शिक्षक एवं विद्यार्थीगण, प्रातःकालीन प्रार्थना सभा के लिए कृपया मुख्य प्रांगण में एकत्रित हों।');
  }

  resetDispersalTemplate(): void {
    this.updateBellSetting('assemblyDismissalTemplateHi', 'प्रार्थना सभा संपन्न हुई। सभी विद्यार्थी कतारबद्ध होकर अनुशासित रूप से अपनी कक्षाओं में प्रस्थान करें।');
  }

  loading = false;
  saving = false;

  branches: BranchDto[] = [];
  selectedBranchId: string = 'ALL';

  get effectiveBranchId(): string | null {
    return (!this.selectedBranchId || this.selectedBranchId === 'ALL') ? null : this.selectedBranchId;
  }

  rows: PeriodEditorRow[] = [];
  activityTypes: SchoolActivityTypeDto[] = [];

  // Generator inputs
  genStartTime = '08:00 AM';
  genStartTime24 = '08:00';
  genDuration = 45;
  genTotalPeriods = 8;
  genBreakAfter = 4;
  genBreakDuration = 30;
  genActivityAfter = 0;
  genActivityType = 'Quiz';
  genActivityName = 'Quiz Time (प्रश्नोत्तरी)';
  genActivityDuration = 20;

  constructor(
    private schoolService: SchoolService,
    private branchService: BranchService,
    private confirmDialog: ConfirmDialogService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.loadBranches();
    this.loadActivityTypes();
    this.loadSlots();
  }

  loadBranches(): void {
    this.branchService.getAllBranches().subscribe({
      next: (b) => this.branches = b || [],
      error: () => this.branches = []
    });
  }

  loadActivityTypes(): void {
    this.schoolService.getActivityTypes(this.effectiveBranchId).subscribe({
      next: (list) => {
        this.activityTypes = list || [];
        if (this.activityTypes.length > 0) {
          const currentMatches = this.activityTypes.some(a => a.name === this.genActivityType);
          if (!currentMatches) {
            this.genActivityType = this.activityTypes[0].name;
            this.onActivityTypeChange();
          }
        }
      },
      error: () => this.activityTypes = []
    });
  }

  onBranchChange(): void {
    this.loadActivityTypes();
    this.loadSlots();
    this.smartBell.refreshSettings(this.effectiveBranchId);
    this.smartBell.refreshPeriodSlots(this.effectiveBranchId);
  }

  loadSlots(): void {
    this.loading = true;
    this.schoolService.getPeriodSlots(this.effectiveBranchId, false).subscribe({
      next: (slots) => {
        this.loading = false;
        if (slots && slots.length > 0) {
          this.rows = slots.map((s, index) => ({
            id: s.id,
            name: s.name,
            startTime: s.startTime,
            endTime: s.endTime,
            timeSlot: s.timeSlot,
            isBreak: s.isBreak,
            slotType: s.slotType || (s.isBreak ? 'Break' : 'Teaching'),
            displayOrder: s.displayOrder || (index + 1),
            isActive: s.isActive
          }));
          this.smartBell.periodSlots.set(slots);
          this.smartBell.tick();
        } else {
          // Default initial rows if DB is totally empty
          this.applyPreset('standard', false);
        }
        this.smartBell.refreshPeriodSlots(this.effectiveBranchId);
      },
      error: () => {
        this.loading = false;
        this.applyPreset('standard', false);
      }
    });
  }

  applyPreset(preset: 'summer' | 'standard' | 'winter', showAlert: boolean = true): void {
    if (preset === 'summer') {
      this.genStartTime = '07:30 AM';
      this.genStartTime24 = '07:30';
      this.genDuration = 40;
      this.genTotalPeriods = 7;
      this.genBreakAfter = 4;
      this.genBreakDuration = 20;
    } else if (preset === 'winter') {
      this.genStartTime = '09:00 AM';
      this.genStartTime24 = '09:00';
      this.genDuration = 45;
      this.genTotalPeriods = 8;
      this.genBreakAfter = 4;
      this.genBreakDuration = 30;
    } else {
      this.genStartTime = '08:00 AM';
      this.genStartTime24 = '08:00';
      this.genDuration = 45;
      this.genTotalPeriods = 8;
      this.genBreakAfter = 4;
      this.genBreakDuration = 30;
    }
    this.generateSchedule(showAlert);
  }

  to24(time12: string): string {
    if (!time12) return '08:00';
    const clean = time12.trim();
    if (/^\d{2}:\d{2}$/.test(clean)) return clean;
    const { hours, minutes } = this.parseTimeStr(clean);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  to12(time24: string): string {
    if (!time24) return '';
    const parts = time24.split(':');
    if (parts.length < 2) return time24;
    let h = parseInt(parts[0], 10);
    const m = parts[1];
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    return `${String(h).padStart(2, '0')}:${m} ${period}`;
  }

  onGenTimeChange(): void {
    if (this.genStartTime24) {
      this.genStartTime = this.to12(this.genStartTime24);
    }
  }

  onRowStartTimeChange(row: PeriodEditorRow, val24: string): void {
    if (!val24) return;
    row.startTime = this.to12(val24);
    this.updateRowTimeSlot(row);
  }

  onRowEndTimeChange(row: PeriodEditorRow, val24: string): void {
    if (!val24) return;
    row.endTime = this.to12(val24);
    this.updateRowTimeSlot(row);
  }

  getPeriodNumbersList(): number[] {
    const list: number[] = [];
    for (let i = 1; i <= this.genTotalPeriods; i++) {
      list.push(i);
    }
    return list;
  }

  onActivityTypeChange(): void {
    if (this.genActivityType === 'Custom') {
      this.confirmDialog.prompt(
        'Add New Activity / Co-Curricular',
        'Enter the activity name below. It will be saved into the database and available for all period slots.',
        {
          inputLabel: 'Activity Name (गतिविधि का नाम)',
          inputPlaceholder: 'e.g. Yoga, Karate, Robotics, Library...',
          initialValue: '',
          confirmText: 'Save to Database',
          cancelText: 'Cancel',
          type: 'info',
          inputType: 'text'
        }
      ).subscribe((res) => {
        if (res && res.trim()) {
          const clean = res.trim();
          this.schoolService.createActivityType({
            branchId: this.effectiveBranchId,
            name: clean,
            displayNameHi: clean,
            icon: 'local_activity',
            colorHex: '#7e22ce'
          }).subscribe({
            next: (created) => {
              if (!this.activityTypes.some(a => a.name.toLowerCase() === created.name.toLowerCase())) {
                this.activityTypes.push(created);
              }
              this.genActivityType = created.name;
              this.genActivityName = `${created.name} Session`;
            }
          });
        } else {
          this.genActivityType = this.activityTypes[0]?.name || 'Quiz';
        }
      });
      return;
    }

    const found = this.activityTypes.find(a => a.name === this.genActivityType);
    if (found) {
      this.genActivityName = found.displayNameHi ? `${found.name} (${found.displayNameHi})` : `${found.name} Session`;
    } else {
      this.genActivityName = `${this.genActivityType} Session`;
    }
  }

  get activityCount(): number {
    return this.rows.filter(r => !r.isBreak && r.slotType && r.slotType !== 'Teaching' && r.isActive).length;
  }

  isActivitySlot(row: PeriodEditorRow): boolean {
    return !row.isBreak && !!row.slotType && row.slotType !== 'Teaching';
  }

  getSlotTypeIcon(type: string | undefined): string {
    if (!type || type === 'Teaching') return 'school';
    if (type === 'Break') return 'restaurant';
    const found = this.activityTypes.find(a => a.name.toLowerCase() === type.toLowerCase());
    if (found && found.icon) return found.icon;
    switch (type) {
      case 'Quiz': return 'psychology';
      case 'Play': return 'sports_soccer';
      case 'Activity': return 'local_activity';
      case 'Assembly': return 'groups';
      case 'Dance': return 'music_note';
      case 'Singing': return 'mic';
      case 'Art': return 'palette';
      case 'Drawing': return 'brush';
      case 'Antakshri': return 'celebration';
      default: return 'local_activity';
    }
  }

  getSlotBadgeClass(type: string | undefined): string {
    switch (type) {
      case 'Teaching': return 'badge-teaching';
      case 'Break': return 'badge-break';
      case 'Quiz': return 'badge-quiz';
      case 'Play': return 'badge-play';
      case 'Activity': return 'badge-activity';
      case 'Assembly': return 'badge-assembly';
      case 'Dance': return 'badge-dance';
      case 'Singing': return 'badge-singing';
      case 'Art': return 'badge-art';
      case 'Drawing': return 'badge-drawing';
      case 'Antakshri': return 'badge-antakshri';
      default: return 'badge-custom';
    }
  }

  setRowType(row: PeriodEditorRow, type: string): void {
    row.slotType = type;
    if (type === 'Break') {
      row.isBreak = true;
      if (!row.name || row.name.startsWith('Period')) {
        row.name = 'Recess / Lunch Break';
      }
    } else if (type === 'Teaching') {
      row.isBreak = false;
      if (!row.name || row.name === 'Recess / Lunch Break') {
        const teachingIndex = this.rows.filter((r) => !r.isBreak && r.slotType === 'Teaching' && this.rows.indexOf(r) < this.rows.indexOf(row)).length + 1;
        row.name = `Period ${teachingIndex}`;
      }
    } else {
      row.isBreak = false;
      const found = this.activityTypes.find(a => a.name.toLowerCase() === type.toLowerCase());
      const defaultName = found ? (found.displayNameHi ? `${found.name} (${found.displayNameHi})` : `${found.name} Session`) : `${type} Activity`;
      if (!row.name || row.name.startsWith('Period') || row.name === 'Recess / Lunch Break') {
        row.name = defaultName;
      }
    }
  }

  promptCustomType(row: PeriodEditorRow): void {
    this.confirmDialog.prompt(
      'Add New Activity to Database',
      'Enter the activity name below. It will be saved into the database and assigned to this period slot:',
      {
        inputLabel: 'Activity Name (गतिविधि का नाम)',
        inputPlaceholder: 'e.g. Yoga, Karate, Robotics, Library...',
        initialValue: (row.slotType && row.slotType !== 'Teaching' && row.slotType !== 'Break') ? row.slotType : '',
        confirmText: 'Save & Assign',
        cancelText: 'Cancel',
        type: 'info',
        inputType: 'text'
      }
    ).subscribe((res) => {
      if (res && res.trim()) {
        const clean = res.trim();
        this.schoolService.createActivityType({
          branchId: this.effectiveBranchId,
          name: clean,
          displayNameHi: clean,
          icon: 'local_activity',
          colorHex: '#7e22ce'
        }).subscribe({
          next: (created) => {
            if (!this.activityTypes.some(a => a.name.toLowerCase() === created.name.toLowerCase())) {
              this.activityTypes.push(created);
            }
            row.slotType = created.name;
            row.isBreak = false;
            if (!row.name || row.name.startsWith('Period') || row.name === 'Recess / Lunch Break') {
              row.name = created.name;
            }
          }
        });
      }
    });
  }

  generateSchedule(showAlert: boolean = true): void {
    // Generate locally for snappy UI response
    const startParts = this.parseTimeStr(this.genStartTime);
    let curDate = new Date();
    curDate.setHours(startParts.hours, startParts.minutes, 0, 0);

    const generated: PeriodEditorRow[] = [];
    let periodNum = 1;
    let order = 1;

    for (let i = 1; i <= this.genTotalPeriods; i++) {
      const pStart = new Date(curDate);
      curDate.setMinutes(curDate.getMinutes() + Number(this.genDuration));
      const pEnd = new Date(curDate);

      const sStr = this.formatTimeStr(pStart);
      const eStr = this.formatTimeStr(pEnd);

      generated.push({
        name: `Period ${periodNum}`,
        startTime: sStr,
        endTime: eStr,
        timeSlot: `${sStr} - ${eStr}`,
        isBreak: false,
        slotType: 'Teaching',
        displayOrder: order++,
        isActive: true
      });

      periodNum++;

      // Lunch break after period i
      if (this.genBreakAfter > 0 && i === Number(this.genBreakAfter) && this.genBreakDuration > 0) {
        const bStart = new Date(curDate);
        curDate.setMinutes(curDate.getMinutes() + Number(this.genBreakDuration));
        const bEnd = new Date(curDate);

        const bsStr = this.formatTimeStr(bStart);
        const beStr = this.formatTimeStr(bEnd);

        generated.push({
          name: 'Recess / Lunch Break',
          startTime: bsStr,
          endTime: beStr,
          timeSlot: `${bsStr} - ${beStr}`,
          isBreak: true,
          slotType: 'Break',
          displayOrder: order++,
          isActive: true
        });
      }

      // Dynamic activity slot after period i
      if (this.genActivityAfter > 0 && i === Number(this.genActivityAfter) && this.genActivityDuration > 0) {
        const actStart = new Date(curDate);
        curDate.setMinutes(curDate.getMinutes() + Number(this.genActivityDuration));
        const actEnd = new Date(curDate);

        const asStr = this.formatTimeStr(actStart);
        const aeStr = this.formatTimeStr(actEnd);
        const actType = this.genActivityType || 'Activity';
        const actName = this.genActivityName ? this.genActivityName.trim() : `${actType} Slot`;

        generated.push({
          name: actName,
          startTime: asStr,
          endTime: aeStr,
          timeSlot: `${asStr} - ${aeStr}`,
          isBreak: false,
          slotType: actType,
          displayOrder: order++,
          isActive: true
        });
      }
    }

    this.rows = generated;

    if (showAlert) {
      const lastRow = generated[generated.length - 1];
      const recessInfoEn = this.genBreakAfter > 0 ? `${this.genBreakDuration} mins recess` : 'No recess break';
      const recessInfoHi = this.genBreakAfter > 0 ? `${this.genBreakDuration} मिनट का लंच/रिसेस` : 'कोई ब्रेक नहीं';
      const activityInfoEn = this.genActivityAfter > 0 ? `${this.genActivityDuration} mins ${this.genActivityType}` : 'None';
      const activityInfoHi = this.genActivityAfter > 0 ? `${this.genActivityDuration} मिनट की गतिविधि (${this.genActivityType})` : 'कोई नहीं';

      this.confirmDialog.bilingualAlert({
        titleEn: 'Schedule Generated Successfully!',
        titleHi: 'शेड्यूल सफलतापूर्वक तैयार किया गया!',
        messageEn: `
          <div style="font-weight: 600; color: #1e3a8a; margin-bottom: 8px;">
            Daily School Timings: <strong>${this.genStartTime}</strong> to <strong>${lastRow?.endTime || ''}</strong>
          </div>
          <div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;">
            <span style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              Total Slots: ${generated.length}
            </span>
            <span style="background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              Teaching: ${this.genTotalPeriods} Periods
            </span>
            <span style="background: #fefce8; color: #a16207; border: 1px solid #fef08a; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              Recess: ${recessInfoEn}
            </span>
            ${this.genActivityAfter > 0 ? `
            <span style="background: #fdf4ff; color: #9333ea; border: 1px solid #f0abfc; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              Activity: ${activityInfoEn}
            </span>` : ''}
          </div>
          <p style="margin: 0; color: #475569; line-height: 1.6;">
            All ${generated.length} period slots have been calculated. You can customize slot types (Quiz, Play, Dance, etc.) directly in the table below and click <strong>'Save Schedule'</strong> to apply changes to the database.
          </p>
        `,
        messageHi: `
          <div style="font-weight: 600; color: #1e3a8a; margin-bottom: 8px;">
            दैनिक स्कूल समय: <strong>${this.genStartTime}</strong> से <strong>${lastRow?.endTime || ''}</strong> तक
          </div>
          <div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;">
            <span style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              कुल स्लॉट्स: ${generated.length}
            </span>
            <span style="background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              पढ़ाई के पीरियड: ${this.genTotalPeriods}
            </span>
            <span style="background: #fefce8; color: #a16207; border: 1px solid #fef08a; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              इंटरवल/लंच: ${recessInfoHi}
            </span>
            ${this.genActivityAfter > 0 ? `
            <span style="background: #fdf4ff; color: #9333ea; border: 1px solid #f0abfc; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
              गतिविधि: ${activityInfoHi}
            </span>` : ''}
          </div>
          <p style="margin: 0; color: #475569; line-height: 1.6;">
            कुल ${generated.length} पीरियड स्लॉट्स सफलतापूर्वक जनरेट कर लिए गए हैं। आप नीचे दी गई तालिका में किसी भी स्लॉट को Quiz, Dance, Sports आदि में बदल सकते हैं और डेटाबेस में सुरक्षित करने के लिए <strong>'Save Schedule'</strong> बटन पर क्लिक करें।
          </p>
        `,
        type: 'success'
      });
    }
  }

  addNewRow(): void {
    const last = this.rows[this.rows.length - 1];
    let startStr = '08:00 AM';
    let endStr = '08:45 AM';

    if (last && last.endTime) {
      startStr = last.endTime;
      const parsed = this.parseTimeStr(startStr);
      const d = new Date();
      d.setHours(parsed.hours, parsed.minutes + 45, 0, 0);
      endStr = this.formatTimeStr(d);
    }

    const nextNum = this.rows.filter(r => !r.isBreak && r.slotType === 'Teaching').length + 1;
    this.rows.push({
      name: `Period ${nextNum}`,
      startTime: startStr,
      endTime: endStr,
      timeSlot: `${startStr} - ${endStr}`,
      isBreak: false,
      slotType: 'Teaching',
      displayOrder: this.rows.length + 1,
      isActive: true
    });
  }

  updateRowTimeSlot(row: PeriodEditorRow): void {
    if (row.startTime && row.endTime) {
      row.timeSlot = `${row.startTime.trim()} - ${row.endTime.trim()}`;
    }
  }

  moveRow(index: number, delta: number): void {
    const newIdx = index + delta;
    if (newIdx < 0 || newIdx >= this.rows.length) return;
    const temp = this.rows[index];
    this.rows[index] = this.rows[newIdx];
    this.rows[newIdx] = temp;
    this.rows.forEach((r, idx) => r.displayOrder = idx + 1);
  }

  deleteRow(index: number): void {
    this.rows.splice(index, 1);
    this.rows.forEach((r, idx) => r.displayOrder = idx + 1);
  }

  saveSlots(): void {
    if (this.rows.length === 0) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'No Slots Configured',
        titleHi: 'कोई स्लॉट नहीं मिला',
        messageEn: 'Please add or generate at least one period slot before saving.',
        messageHi: 'कृपया शेड्यूल सहेजने से पहले कम से कम एक पीरियड स्लॉट जोड़ें या जनरेट करें।',
        type: 'warning'
      });
      return;
    }

    this.saving = true;
    const targetBranchId = this.effectiveBranchId;
    const payload: BulkSaveSchoolPeriodSlotsDto = {
      branchId: targetBranchId,
      slots: this.rows.map((r, idx) => ({
        branchId: targetBranchId,
        name: r.name.trim(),
        startTime: r.startTime.trim(),
        endTime: r.endTime.trim(),
        timeSlot: r.timeSlot.trim(),
        isBreak: r.isBreak || (r.slotType === 'Break'),
        slotType: r.slotType || (r.isBreak ? 'Break' : 'Teaching'),
        displayOrder: idx + 1,
        isActive: r.isActive
      }))
    };

    this.schoolService.bulkSavePeriodSlots(payload).subscribe({
      next: (saved) => {
        this.saving = false;
        if (saved && saved.length > 0) {
          this.smartBell.periodSlots.set(saved);
          this.smartBell.tick();
        }
        const count = saved?.length || this.rows.length;
        const scope = this.currentScopeText;
        this.confirmDialog.bilingualAlert({
          titleEn: 'Schedule Saved Successfully!',
          titleHi: 'शेड्यूल सफलतापूर्वक सहेजा गया!',
          messageEn: `
            <div style="font-weight: 600; color: #166534; margin-bottom: 8px;">
              ${count} Period Slots Saved to Database
            </div>
            <div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;">
              <span style="background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
                Campus: ${scope}
              </span>
              <span style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
                Hours: ${this.computedSchoolHours}
              </span>
            </div>
            <p style="margin: 0; color: #475569; line-height: 1.6;">
              The bell schedule and period slot timings have been securely saved. These updated timings will now automatically reflect across class routines, timetables, and teacher allocations.
            </p>
          `,
          messageHi: `
            <div style="font-weight: 600; color: #166534; margin-bottom: 8px;">
              कुल ${count} पीरियड स्लॉट्स डेटाबेस में सुरक्षित सहेजे गए
            </div>
            <div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;">
              <span style="background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
                कैंपस: ${scope}
              </span>
              <span style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
                स्कूल समय: ${this.computedSchoolHours}
              </span>
            </div>
            <p style="margin: 0; color: #475569; line-height: 1.6;">
              कुल ${count} पीरियड स्लॉट्स सफलतापूर्वक सहेज लिए गए हैं। अब क्लास रूटीन और टाइम-टेबल बनाते समय यह नया समय स्वचालित रूप से प्रदर्शित और लागू रहेगा।
            </p>
          `,
          type: 'success'
        });
        this.loadSlots();
        this.smartBell.refreshPeriodSlots(this.effectiveBranchId);
      },
      error: (err) => {
        this.saving = false;
        this.confirmDialog.bilingualAlert({
          titleEn: 'Save Failed',
          titleHi: 'सहेजना विफल रहा',
          messageEn: err.error?.message || 'Failed to save period slots to the database. Please try again.',
          messageHi: err.error?.message || 'पीरियड स्लॉट्स डेटाबेस में सहेजने में त्रुटि हुई। कृपया पुनः प्रयास करें।',
          type: 'danger'
        });
      }
    });
  }

  get teachingPeriodCount(): number {
    return this.rows.filter(r => !r.isBreak && (r.slotType === 'Teaching' || !r.slotType) && r.isActive).length;
  }

  get breakCount(): number {
    return this.rows.filter(r => r.isBreak && r.isActive).length;
  }

  get computedSchoolHours(): string {
    if (this.rows.length === 0) return 'Not configured';
    const first = this.rows[0];
    const last = this.rows[this.rows.length - 1];
    return `${first.startTime} to ${last.endTime}`;
  }

  get currentScopeText(): string {
    const bId = this.effectiveBranchId;
    if (!bId) return 'All Branches (Default)';
    const b = this.branches.find(x => x.id === bId);
    return b ? `${b.name} (${b.code})` : 'Specific Branch';
  }

  get currentBranchDisplayName(): string {
    const bId = this.effectiveBranchId;
    if (!bId) return 'All Branches (Default / Main Campus)';
    const b = this.branches.find(x => x.id === bId);
    return b ? `${b.name} (${b.code})` : 'All Branches (Default / Main Campus)';
  }

  get instituteName(): string {
    return this.authService.getInstituteName();
  }

  get reportGeneratedOnIst(): string {
    const d = new Date();
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  }

  getSlotDurationMinutes(startTime: string, endTime: string): number {
    if (!startTime || !endTime) return 0;
    const s = this.parseTimeStr(startTime);
    const e = this.parseTimeStr(endTime);
    let diff = (e.hours * 60 + e.minutes) - (s.hours * 60 + s.minutes);
    if (diff < 0) diff += 24 * 60;
    return diff;
  }

  exportToCsv(): void {
    if (this.rows.length === 0) return;

    let csvContent = 'Order,Slot / Period Name,Start Time,End Time,Time Slot,Duration (Minutes),Slot Type,Is Break,Status\n';

    this.rows.forEach((r, idx) => {
      const duration = this.getSlotDurationMinutes(r.startTime, r.endTime);
      const slotType = r.slotType || (r.isBreak ? 'Break' : 'Teaching');
      const isBreak = r.isBreak ? 'Yes' : 'No';
      const status = r.isActive ? 'Active' : 'Inactive';

      const escapedName = `"${(r.name || '').replace(/"/g, '""')}"`;
      const escapedSlot = `"${(r.timeSlot || '').replace(/"/g, '""')}"`;

      csvContent += `${idx + 1},${escapedName},"${r.startTime}","${r.endTime}",${escapedSlot},${duration},"${slotType}","${isBreak}","${status}"\n`;
    });

    const branchSlug = (this.currentScopeText || 'School').replace(/[^a-zA-Z0-9]/g, '_');
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `School_Bell_Timings_${branchSlug}_${dateStr}.csv`;

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  printReport(): void {
    window.print();
  }

  private parseTimeStr(tStr: string): { hours: number; minutes: number } {
    const s = (tStr || '08:00 AM').trim().toUpperCase();
    const isPM = s.includes('PM');
    const isAM = s.includes('AM');
    const cleaned = s.replace('AM', '').replace('PM', '').trim();
    const [hStr, mStr] = cleaned.split(':');
    let hours = parseInt(hStr || '8', 10);
    const minutes = parseInt(mStr || '0', 10);

    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;

    return { hours, minutes };
  }

  private formatTimeStr(date: Date): string {
    let hours = date.getHours();
    const minutes = date.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12; // 0 => 12
    const hStr = hours < 10 ? '0' + hours : `${hours}`;
    const mStr = minutes < 10 ? '0' + minutes : `${minutes}`;
    return `${hStr}:${mStr} ${ampm}`;
  }
}
