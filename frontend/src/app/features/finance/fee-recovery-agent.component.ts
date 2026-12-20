import { Component, OnInit, OnDestroy, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormControl } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatMenuModule } from '@angular/material/menu';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';

import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SchoolService } from '../../core/services/school.service';
import { BatchesService } from '../../core/services/batches.service';
import { FeesService, UpiIntentResponse } from '../../core/services/fees.service';
import {
  FeeRecoveryAgentService,
  FeeRecoveryPlanItemDto,
  FeeRecoverySummaryKpiDto,
  FeePromiseItemDto,
  RunAnalysisRequest,
  PagedResult,
  FeeDueAutomationStatus,
  UpdateFeeDueAutomationSettings,
  PreviewVoiceResult
} from '../../core/services/fee-recovery-agent.service';
import { RecordPromiseDialogComponent } from './dialogs/record-promise-dialog.component';
import { EditNudgeMessageDialogComponent } from './dialogs/edit-nudge-message-dialog.component';
import { StudentVoiceDialogComponent } from './dialogs/student-voice-dialog.component';
import { FeeCollectionDialogComponent } from '../fees/fee-collection-dialog.component';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-fee-recovery-agent',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatChipsModule,
    MatTooltipModule,
    MatDialogModule,
    MatProgressBarModule,
    MatTabsModule,
    MatCheckboxModule,
    MatMenuModule,
    MatSortModule,
    MatPaginatorModule
  ],
  template: `
    <div class="page-container">
      <!-- Executive Top Header Card strictly matching standard AGENTS.md light-blue header rule -->
      <div class="page-top-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>psychology</mat-icon>
          </div>
          <div class="header-text-group">
            <h2 class="main-title">Smart Fee Recovery &amp; AI Follow-up Agent</h2>
            <p class="subtitle">
              Autonomous fee risk clustering, tailored WhatsApp recovery nudges, and Promise-to-Pay (PTP) tracker.
            </p>
          </div>
        </div>
    
        <div class="header-action-buttons">
          <button class="run-analysis-btn" (click)="triggerAnalysis()" [disabled]="loading" matTooltip="Scan all student accounts & generate tailored recovery plans" matButton="filled">
            <mat-icon>auto_awesome</mat-icon>
            <span>Run AI Analysis</span>
          </button>
    
          <button class="batch-dispatch-btn" (click)="batchDispatchSelected()" [disabled]="loading || selectedPlanIds.size === 0" matTooltip="Send AI nudges to all selected students" matButton="filled">
            <mat-icon>send</mat-icon>
            <span>Batch Dispatch ({{ selectedPlanIds.size }})</span>
          </button>
        </div>
      </div>
    
      <!-- Single Prominent Loader (Strict Rule) -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="page-loader"></mat-progress-bar>
      }

      <!-- Autonomous WhatsApp Dues & AI Hindi Voice Engine Control Deck -->
      <mat-card class="voice-engine-card mat-elevation-z1">
        <div class="engine-card-header">
          <div class="engine-header-left">
            <div class="engine-badge-icon" [class.active]="automationStatus?.feeDueRemindersEnabled">
              <mat-icon>{{ isPlayingVoice ? 'graphic_eq' : 'record_voice_over' }}</mat-icon>
            </div>
            <div class="engine-info">
              <div class="engine-title-row">
                <h3 class="engine-title">Autonomous WhatsApp Dues &amp; AI Hindi Voice Engine</h3>
                <span class="engine-status-pill" [class.active]="automationStatus?.feeDueRemindersEnabled">
                  <mat-icon class="status-dot">fiber_manual_record</mat-icon>
                  {{ automationStatus?.feeDueRemindersEnabled ? ('Scheduled on ' + (automationStatus?.feeDueReminderDayOfMonth || 10) + 'th of every month') : 'Paused' }}
                </span>
                <span class="voice-badge">
                  <mat-icon>mic</mat-icon>
                  AI Voice: {{ automationStatus?.feeDueVoiceGender === 'Male' ? 'Madhur (Male)' : 'Swara (Female)' }}
                </span>
                @if (automationStatus?.hasMetaCloudApiConfigured) {
                  <span class="meta-badge live">
                    <mat-icon>verified</mat-icon>
                    Meta Cloud API Live
                  </span>
                } @else {
                  <span class="meta-badge simulated" matTooltip="Internal gateway audit logging active. Configure Meta API credentials for direct mobile delivery.">
                    <mat-icon>cloud_queue</mat-icon>
                    Gateway Logger Active
                  </span>
                }
              </div>
              <p class="engine-desc">
                Dispatches automated WhatsApp dues notices with personalized <strong>AI Hindi Voice Notes</strong> (कक्षा, देय राशि, अंतिम तारीख) before the 10th of every month. Unpaid students across School &amp; Coaching are auto-clustered without manual button clicking.
              </p>
            </div>
          </div>

          <div class="engine-actions">
            <!-- Audio Voice Player Button -->
            <button
              class="engine-btn voice-play-btn"
              [class.playing]="isPlayingVoice"
              (click)="playSampleAiVoice()"
              [disabled]="isLoadingAutomation"
              matTooltip="Play sample personalized Hindi voice reminder in browser"
              matButton="filled">
              <mat-icon [class.spinning]="isLoadingAutomation">{{ isPlayingVoice ? 'pause_circle' : 'play_circle' }}</mat-icon>
              <span>{{ isPlayingVoice ? 'Stop AI Voice' : 'Play Sample Hindi Voice' }}</span>
            </button>

            <!-- Script Toggle Button -->
            <button
              class="engine-btn script-toggle-btn"
              (click)="showVoiceScript = !showVoiceScript"
              matTooltip="View sample Hindi script spoken by AI"
              matButton="outlined">
              <mat-icon>{{ showVoiceScript ? 'visibility_off' : 'chat_bubble_outline' }}</mat-icon>
              <span>{{ showVoiceScript ? 'Hide Script' : 'Hindi Script' }}</span>
            </button>

            <!-- Instant Trigger Button -->
            <button
              class="engine-btn trigger-now-btn"
              (click)="triggerAutomatedRemindersNow()"
              [disabled]="isTriggeringAutomated"
              matTooltip="Run fee due scan & WhatsApp + Voice dispatch now for all unpaid accounts"
              matButton="filled">
              <mat-icon [class.spinning]="isTriggeringAutomated">bolt</mat-icon>
              <span>{{ isTriggeringAutomated ? 'Sending Reminders...' : 'Trigger Reminders Now' }}</span>
            </button>
          </div>
        </div>

        <!-- Script Preview Dropdown/Box -->
        @if (showVoiceScript) {
          <div class="voice-script-box">
            <div class="script-header">
              <mat-icon class="script-icon">translate</mat-icon>
              <strong>AI Hindi Voice Script Preview (उच्चारण एवं संदेश प्रारूप):</strong>
            </div>
            <p class="script-text">
              "नमस्ते <strong>राजेश कुमार</strong> जी! <strong>{{ instituteDisplayName }}</strong> से सादर अनुरोध है। आपके सुपुत्र/सुपुत्री <strong>रोहित कुमार</strong>, कक्षा <strong>Class 10 (PCM)</strong>, की चालू माह की फीस <strong>₹2,500</strong> देय है। फीस जमा करने की नियत तारीख <strong>{{ automationStatus?.feeDueReminderDayOfMonth || 10 }} तारीख {{ currentYear }}</strong> है। कृपया समय पर फीस जमा कराकर सहयोग करें। धन्यवाद!"
            </p>
          </div>
        }

        <!-- Control Deck Footer: Settings & Test Dispatch Bar -->
        <div class="engine-card-footer">
          <div class="footer-settings-group">
            <label class="setting-label">Voice Gender:</label>
            <div class="gender-toggle-group">
              <button
                type="button"
                class="gender-pill"
                [class.active]="automationStatus?.feeDueVoiceGender !== 'Male'"
                (click)="saveAutomationSettings('gender', 'Female')">
                👩 Swara (Female)
              </button>
              <button
                type="button"
                class="gender-pill"
                [class.active]="automationStatus?.feeDueVoiceGender === 'Male'"
                (click)="saveAutomationSettings('gender', 'Male')">
                👨 Madhur (Male)
              </button>
            </div>

            <span class="setting-divider">|</span>

            <label class="setting-label">Due Day:</label>
            <select
              class="day-select"
              [value]="automationStatus?.feeDueReminderDayOfMonth || 10"
              (change)="onDayOfMonthSelected($event)">
              <option [value]="5">5th of Month</option>
              <option [value]="7">7th of Month</option>
              <option [value]="10">10th of Month (Standard)</option>
              <option [value]="15">15th of Month</option>
            </select>

            <span class="setting-divider">|</span>

            <label class="setting-label">AI Voice Note:</label>
            <button
              type="button"
              class="toggle-mini-pill"
              [class.enabled]="automationStatus?.feeDueVoiceNoteEnabled"
              (click)="saveAutomationSettings('voice', !automationStatus?.feeDueVoiceNoteEnabled)">
              {{ automationStatus?.feeDueVoiceNoteEnabled ? 'Attached (Voice On)' : 'Text Only (Voice Off)' }}
            </button>
          </div>

          <div class="footer-test-dispatch">
            <input
              type="tel"
              class="test-phone-input"
              placeholder="Enter Mobile No. (e.g. 9876543210)"
              [formControl]="testPhoneControl"
              maxlength="15" />
            <button
              class="send-test-btn"
              (click)="sendSampleTestWhatsApp()"
              [disabled]="isSendingTestWhatsApp"
              matTooltip="Send test dues reminder with AI voice note to this number"
              matButton="filled">
              <mat-icon [class.spinning]="isSendingTestWhatsApp">send</mat-icon>
              <span>{{ isSendingTestWhatsApp ? 'Sending...' : 'Auto-Send' }}</span>
            </button>
            <button
              type="button"
              class="direct-wa-btn"
              (click)="openDirectWhatsAppWeb()"
              matTooltip="Open this message directly in WhatsApp Web or App"
              matButton="filled">
              <mat-icon>chat</mat-icon>
              <span>Open in WhatsApp</span>
            </button>
          </div>
        </div>
      </mat-card>

      <!-- 4-Column Standard Executive KPI Deck -->
      <div class="kpi-grid">
        <div class="kpi-card overdue-kpi" (click)="filterByRisk('')" matTooltip="Click to show all fee defaulters" style="cursor: pointer;">
          <div class="kpi-icon-box">
            <mat-icon>account_balance_wallet</mat-icon>
          </div>
          <div class="kpi-meta">
            <span class="kpi-label">Total Overdue Receivables</span>
            <span class="kpi-value">₹{{ (summary?.totalOverdueAmount || 0) | number:'1.0-0' }}</span>
            <span class="kpi-sub">{{ summary?.totalDefaultersCount || 0 }} Accounts Pending</span>
          </div>
        </div>
    
        <div class="kpi-card critical-kpi" (click)="filterByRisk('CriticalOrHigh')" matTooltip="Click to show Critical & High Risk defaulters" style="cursor: pointer;">
          <div class="kpi-icon-box">
            <mat-icon>warning</mat-icon>
          </div>
          <div class="kpi-meta">
            <span class="kpi-label">Critical &amp; High Risk</span>
            <span class="kpi-value text-red">{{ (summary?.criticalCount || 0) + (summary?.highRiskCount || 0) }}</span>
            <span class="kpi-sub">{{ summary?.criticalCount || 0 }} Critical (&gt;45 days overdue)</span>
          </div>
        </div>
    
        <div class="kpi-card ptp-kpi">
          <div class="kpi-icon-box">
            <mat-icon>event_available</mat-icon>
          </div>
          <div class="kpi-meta">
            <span class="kpi-label">Active Commitments (PTP)</span>
            <span class="kpi-value text-blue">{{ summary?.activePromisesCount || 0 }}</span>
            <span class="kpi-sub">₹{{ (summary?.activePromisesAmount || 0) | number:'1.0-0' }} Promised</span>
          </div>
        </div>
    
        <div class="kpi-card recovered-kpi">
          <div class="kpi-icon-box">
            <mat-icon>verified</mat-icon>
          </div>
          <div class="kpi-meta">
            <span class="kpi-label">Recovered via AI Agent</span>
            <span class="kpi-value text-green">₹{{ (summary?.totalRecoveredAmount || 0) | number:'1.0-0' }}</span>
            <span class="kpi-sub">{{ summary?.recoveredCount || 0 }} Invoices Settled</span>
          </div>
        </div>
      </div>
    
      <!-- Reactive Filters Card -->
      <mat-card class="filter-card mat-elevation-z1">
        <form [formGroup]="filterForm" class="filter-form">
          <mat-form-field appearance="outline" class="filter-field scope-field" *ngIf="authService.hasSchoolModule() || authService.hasCoachingModule()">
            <mat-label>Division Scope</mat-label>
            <mat-select formControlName="academicScope" (selectionChange)="onScopeChanged()">
              @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
                <mat-option value="All">🏛️ All (Hybrid Consolidated)</mat-option>
              }
              @if (authService.hasSchoolModule()) {
                <mat-option value="School">🏫 School Division Only</mat-option>
              }
              @if (authService.hasCoachingModule()) {
                <mat-option value="Coaching">🎯 Coaching Division Only</mat-option>
              }
            </mat-select>
          </mat-form-field>
    
          @if (branches.length > 1) {
            <mat-form-field appearance="outline" class="filter-field branch-field">
              <mat-label>Campus / Branch</mat-label>
              <mat-select formControlName="branchId" (selectionChange)="onFilterChanged()">
                <mat-option value="">All Campuses (Consolidated)</mat-option>
                @for (b of branches; track b) {
                  <mat-option [value]="b.id">{{ b.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
    
          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>{{ selectedAcademicScope === 'School' ? 'School Class (कक्षा)' : 'Academic Class (कक्षा)' }}</mat-label>
            <mat-select formControlName="classId" (selectionChange)="onClassChanged()">
              <mat-option value="">All Classes</mat-option>
              @for (c of classes; track c) {
                <mat-option [value]="c.id">{{ c.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
    
          @if (authService.hasCoachingModule() && selectedAcademicScope !== 'School') {
            <mat-form-field appearance="outline" class="filter-field">
              <mat-label>Coaching Batch</mat-label>
              <mat-select formControlName="batchId" (selectionChange)="onFilterChanged()">
                <mat-option value="">All Batches</mat-option>
                @for (b of filteredBatches; track b) {
                  <mat-option [value]="b.id">{{ b.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
    
          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Risk Category</mat-label>
            <mat-select formControlName="riskLevel" (selectionChange)="onFilterChanged()">
              <mat-option value="">All Risk Profiles ({{ summary?.totalDefaultersCount || 0 }})</mat-option>
              <mat-option value="CriticalOrHigh">🚨 Critical &amp; High Risk ({{ (summary?.criticalCount || 0) + (summary?.highRiskCount || 0) }})</mat-option>
              <mat-option value="Critical">🔴 Critical Defaulters &gt;45d ({{ summary?.criticalCount || 0 }})</mat-option>
              <mat-option value="High">🟠 High Risk 21-45d ({{ summary?.highRiskCount || 0 }})</mat-option>
              <mat-option value="Moderate">🟡 Moderate Delay 8-20d ({{ summary?.moderateCount || 0 }})</mat-option>
              <mat-option value="Low">🟢 Low / Recent 1-7d ({{ summary?.lowRiskCount || 0 }})</mat-option>
            </mat-select>
          </mat-form-field>
    
          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Plan Status</mat-label>
            <mat-select formControlName="status" (selectionChange)="onFilterChanged()">
              <mat-option value="">All Statuses</mat-option>
              <mat-option value="Proposed">Proposed (Awaiting Action)</mat-option>
              <mat-option value="Dispatched">Dispatched (Nudge Sent)</mat-option>
              <mat-option value="PromiseMade">Commitment Logged (PTP)</mat-option>
              <mat-option value="PromiseBroken">Commitment Broken</mat-option>
              <mat-option value="Resolved">Resolved / Paid</mat-option>
            </mat-select>
          </mat-form-field>
    
          <mat-form-field appearance="outline" class="filter-field search-field">
            <mat-label>Search Student or Roll</mat-label>
            <input matInput formControlName="searchTerm" placeholder="Type student name or roll..." />
            <mat-icon matPrefix>search</mat-icon>
          </mat-form-field>
        </form>
      </mat-card>
    
      <!-- Main Navigation Tabs -->
      <mat-tab-group animationDuration="200ms" class="agent-tabs-wrap">
        <!-- TAB 1: AI Recovery Action Plans -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">psychology</mat-icon>
            <span>AI Recovery Action Plans</span>
            @if (totalCount > 0) {
              <span class="tab-badge">{{ totalCount }}</span>
            }
          </ng-template>
    
          <div class="tab-body-container">
            <!-- Table Action Toolbar -->
            @if (totalCount > 0) {
              <div class="table-toolbar">
                <div class="toolbar-left">
                  <mat-checkbox [checked]="isAllSelected()" [indeterminate]="isPartiallySelected()" (change)="toggleSelectAll($event.checked)">
                    Select All Defaulters ({{ selectedPlanIds.size }} selected)
                  </mat-checkbox>
                </div>
                <div class="toolbar-right">
                  @if (summary?.lastAnalysisRunAt) {
                    <span class="last-sync">
                      Last AI Analysis: <strong>{{ $safeNavigationMigration(summary?.lastAnalysisRunAt) | date:'dd-MMM-yyyy hh:mm a' }}</strong>
                    </span>
                  }
                </div>
              </div>
            }
    
            <!-- Responsive Table Wrap -->
            @if (!loading && filteredPlans.length > 0) {
              <div class="table-responsive">
                <table
                  class="agent-table"
                  matSort
                  (matSortChange)="onSortChange($event)"
                  [matSortActive]="sortBy"
                  [matSortDirection]="sortDirection"
                  >
                  <thead>
                    <tr>
                      <th class="cb-col"></th>
                      <th mat-sort-header="student" class="sortable-th">Student Details</th>
                      <th mat-sort-header="class" class="sortable-th">Class / Batch</th>
                      <th mat-sort-header="overdue" class="text-right sortable-th">Overdue</th>
                      <th mat-sort-header="delay" class="sortable-th">Delay</th>
                      <th mat-sort-header="risk" class="sortable-th">AI Risk</th>
                      <th mat-sort-header="action" class="sortable-th">Action Plan</th>
                      <th mat-sort-header="status" class="sortable-th">Commitment</th>
                      <th class="text-center actions-th" matTooltip="Action Menu">
                        <mat-icon class="th-action-icon">settings</mat-icon>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of filteredPlans; track p) {
                      <tr [class.selected-row]="selectedPlanIds.has(p.id)">
                        <td class="cb-col">
                          <mat-checkbox [checked]="selectedPlanIds.has(p.id)" (change)="toggleSelectPlan(p.id, $event.checked)">
                          </mat-checkbox>
                        </td>
                        <td class="student-cell">
                          <div class="student-info-box">
                            <div class="stu-avatar">
                              @if (p.profilePhoto) {
                                <img
                                  [src]="getPhotoUrl(p.profilePhoto)"
                                  [alt]="p.studentName"
                                  class="stu-img"
                                  (error)="p.profilePhoto = undefined"
                                  />
                              }
                              @if (!p.profilePhoto) {
                                <div
                                  class="stu-initials"
                                  [style.background]="getAvatarGradient(p.studentName)"
                                  >
                                  {{ getInitials(p.studentName) }}
                                </div>
                              }
                            </div>
                            <div class="stu-details">
                              <div class="stu-name-row">
                                <span class="stu-name">{{ p.studentName }}</span>
                                @if (hasSharedPhone(p)) {
                                  <span class="sibling-badge" matTooltip="Sibling Account (Shared Parent Mobile Number)">👥 Sibling</span>
                                }
                              </div>
                              <span class="stu-roll">Roll: {{ p.rollNumber || p.admissionNumber || 'N/A' }}</span>
                              @if (p.parentPhone) {
                                <span class="stu-parent"><span class="phone-icon">📱</span><span class="phone-num">{{ p.parentPhone }}</span></span>
                              }
                            </div>
                          </div>
                        </td>
                        <td>
                          <div class="class-batch-badge">
                            <span class="division-pill" [ngClass]="getDivisionPillClass(p)">
                              {{ getDivisionPillLabel(p) }}
                            </span>
                            <span class="c-name">{{ p.className || 'General Class' }}</span>
                            @if (p.batchName) {
                              <span class="b-name" [matTooltip]="p.batchName">• {{ p.batchName }}</span>
                            }
                          </div>
                        </td>
                        <td class="text-right amount-col">
                          <span class="due-amt">₹{{ p.totalOverdueAmount | number:'1.0-0' }}</span>
                          @if (p.invoiceNumber) {
                            <span class="inv-ref">#{{ p.invoiceNumber }}</span>
                          }
                        </td>
                        <td>
                          <span class="days-chip" [ngClass]="getDelayClass(p.daysOverdue)">
                            {{ p.daysOverdue }} days
                          </span>
                        </td>
                        <td>
                          <span class="risk-pill" [ngClass]="p.riskLevel.toLowerCase()" [matTooltip]="p.aiRationale || ''">
                            <span class="dot">●</span> {{ p.riskLevel }} Risk
                          </span>
                        </td>
                        <td>
                          <div class="strategy-box">
                            <span class="channel-pill">{{ p.recommendedChannel }}</span>
                            <span class="tone-text">{{ p.recommendedTone }}</span>
                          </div>
                        </td>
                        <td>
                          <div class="status-cell-box">
                            <span class="status-chip" [ngClass]="p.status.toLowerCase()">
                              {{ getStatusLabel(p.status) }}
                            </span>
                            @if (p.activePromiseDate) {
                              <div class="promise-inline-chip">
                                📅 Promised: <strong>{{ p.activePromiseDate | date:'dd-MMM' }}</strong>
                              </div>
                            }
                          </div>
                        </td>
                        <td class="text-center actions-col">
                          @if (p.totalOverdueAmount > 0) {
                            <button type="button" class="mini-voice-btn" (click)="openStudentVoiceDialog(p)" matTooltip="AI Hindi Voice Note & Download" mat-icon-button>
                              <mat-icon style="color: #7c3aed;">mic</mat-icon>
                            </button>
                            <button type="button" class="mini-wa-btn" (click)="openDirectWhatsAppForPlan(p)" matTooltip="Open in WhatsApp Web / App" mat-icon-button>
                              <mat-icon style="color: #25d366;">chat</mat-icon>
                            </button>
                          } @else {
                            <span class="settled-tag" matTooltip="Fee already fully paid & settled">
                              <mat-icon style="color: #16a34a; font-size: 20px; width: 20px; height: 20px; vertical-align: middle;">check_circle</mat-icon>
                            </span>
                          }
                          <button type="button" [matMenuTriggerFor]="planActionMenu" class="action-more-btn" matTooltip="Action Menu" mat-icon-button>
                            <mat-icon>more_vert</mat-icon>
                          </button>
                          <mat-menu #planActionMenu="matMenu" xPosition="before" class="plan-actions-dropdown">
                            <button mat-menu-item (click)="openStudentVoiceDialog(p)">
                              <mat-icon style="color: #7c3aed;">mic</mat-icon>
                              <span>AI Voice Note &amp; Audio Player</span>
                            </button>
                            <button mat-menu-item (click)="openDirectWhatsAppForPlan(p)">
                              <mat-icon style="color: #25d366;">chat</mat-icon>
                              <span>Direct WhatsApp Web / App</span>
                            </button>
                            <button mat-menu-item (click)="openNudgeModal(p)">
                              <mat-icon style="color: #16a34a;">send</mat-icon>
                              <span>Send WhatsApp Nudge</span>
                            </button>
                            <button mat-menu-item (click)="openPromiseModal(p)">
                              <mat-icon style="color: #2563eb;">event_available</mat-icon>
                              <span>Log Promise to Pay (PTP)</span>
                            </button>
                            <button mat-menu-item (click)="openFeeCollection(p)">
                              <mat-icon style="color: #9333ea;">payments</mat-icon>
                              <span>Collect Fee &amp; Settle</span>
                            </button>
                          </mat-menu>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
    
            <!-- Server-Side Pagination -->
            @if (totalCount > 0) {
              <mat-paginator
                [length]="totalCount"
                [pageSize]="pageSize"
                [pageSizeOptions]="[10, 25, 50, 100]"
                [pageIndex]="pageIndex"
                (page)="onPageChange($event)"
                showFirstLastButtons
                class="agent-paginator mat-elevation-z1"
                >
              </mat-paginator>
            }
    
            <!-- Empty State -->
            @if (!loading && filteredPlans.length === 0) {
              <div class="empty-state">
                <div class="empty-icon-wrap">
                  <mat-icon>{{ totalCount === 0 && (summary?.totalDefaultersCount || 0) > 0 ? 'filter_alt_off' : 'verified' }}</mat-icon>
                </div>
                <h3>{{ totalCount === 0 && (summary?.totalDefaultersCount || 0) > 0 ? 'No Defaulters for Current Filter' : 'No Fee Overdues Found' }}</h3>
                @if (totalCount === 0 && (summary?.totalDefaultersCount || 0) > 0) {
                  <p>
                    No fee records matched the selected Risk Profile. There are <strong>{{ summary?.totalDefaultersCount }}</strong> total overdue accounts in this division.
                  </p>
                }
                @if ((summary?.totalDefaultersCount || 0) === 0) {
                  <p>
                    Either all student fees are settled, or click "Run AI Analysis" to scan active rosters.
                  </p>
                }
                <div class="empty-actions" style="display: flex; gap: 10px; margin-top: 8px; flex-wrap: wrap; justify-content: center;">
                  @if (totalCount === 0 && (summary?.totalDefaultersCount || 0) > 0) {
                    <button color="primary" (click)="filterByRisk('')" matButton="filled">
                      <mat-icon>clear_all</mat-icon>
                      <span>Show All Defaulters ({{ summary?.totalDefaultersCount }})</span>
                    </button>
                  }
                  <button color="primary" (click)="triggerAnalysis()" matButton="filled">
                    <mat-icon>auto_awesome</mat-icon>
                    <span>Run Real-Time AI Analysis</span>
                  </button>
                </div>
              </div>
            }
          </div>
        </mat-tab>
    
        <!-- TAB 2: Promise to Pay (PTP) Commitment Tracker -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">event_available</mat-icon>
            <span>Promise to Pay (PTP) Tracker</span>
            @if (promises.length > 0) {
              <span class="tab-badge ptp-badge">{{ promises.length }}</span>
            }
          </ng-template>
    
          <div class="tab-body-container">
            @if (!loading && promises.length > 0) {
              <div class="table-responsive">
                <table class="agent-table">
                  <thead>
                    <tr>
                      <th>Student Name</th>
                      <th>Class / Batch</th>
                      <th class="text-right">Promised Amount</th>
                      <th>Promised Date</th>
                      <th>Contact Person &amp; Phone</th>
                      <th>Remarks / Notes</th>
                      <th>Status</th>
                      <th class="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (prom of promises; track prom) {
                      <tr>
                        <td class="student-cell">
                          <div class="stu-details">
                            <span class="stu-name">{{ prom.studentName }}</span>
                            <span class="stu-roll">Roll: {{ prom.rollNumber || 'N/A' }}</span>
                          </div>
                        </td>
                        <td>
                          <div class="class-batch-badge">
                            <span class="division-pill" [ngClass]="getDivisionPillClass(prom)">
                              {{ getDivisionPillLabel(prom) }}
                            </span>
                            <span>{{ prom.className || 'General' }}</span>
                            @if (prom.batchName) {
                              <span>• {{ prom.batchName }}</span>
                            }
                          </div>
                        </td>
                        <td class="text-right amount-col">
                          <span class="due-amt">₹{{ prom.promisedAmount | number:'1.0-0' }}</span>
                        </td>
                        <td>
                          <span class="promise-date-chip" [class.broken]="prom.isBroken" [class.kept]="prom.isKept">
                            {{ prom.promisedDate | date:'dd-MMM-yyyy' }}
                          </span>
                        </td>
                        <td>
                          <div class="contact-box">
                            <span class="cp-name">{{ prom.contactPerson }}</span>
                            <span class="cp-phone">📱 {{ prom.contactPhone }}</span>
                          </div>
                        </td>
                        <td class="notes-cell">
                          <span>{{ prom.notes || '—' }}</span>
                        </td>
                        <td>
                          <span class="ptp-status-pill" [class.kept]="prom.isKept" [class.broken]="prom.isBroken" [class.pending]="!prom.isKept && !prom.isBroken">
                            {{ prom.isKept ? '✅ Kept / Settled' : prom.isBroken ? '❌ Promise Broken' : '⏳ Pending' }}
                          </span>
                        </td>
                        <td class="text-right actions-col">
                          @if (!prom.isKept) {
                            <button class="mini-btn kept-btn" (click)="resolvePromise(prom, true)" matTooltip="Mark as payment received" matButton="filled">
                              Kept
                            </button>
                          }
                          @if (!prom.isKept && !prom.isBroken) {
                            <button class="mini-btn broken-btn" (click)="resolvePromise(prom, false)" matTooltip="Mark as promise broken" matButton="filled">
                              Broken
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
    
            @if (!loading && promises.length === 0) {
              <div class="empty-state">
                <div class="empty-icon-wrap">
                  <mat-icon>event_note</mat-icon>
                </div>
                <h3>No Parent Promises Logged</h3>
                <p>When parents promise a future payment date, click "Log Promise" on their fee plan.</p>
              </div>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .page-container {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    /* Strict Sharp Light Blue Gradient Header matching AGENTS.md rule */
    .page-top-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-radius: 14px;
      padding: 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      box-shadow: 0 2px 8px -2px rgba(37, 99, 235, 0.1);
      flex-wrap: nowrap;

      @media (max-width: 992px) {
        flex-wrap: wrap;
      }

      .header-left {
        display: flex;
        align-items: center;
        gap: 14px;
        min-width: 0;
        flex: 1 1 auto;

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

          mat-icon {
            font-size: 24px;
            width: 24px;
            height: 24px;
          }
        }

        .header-text-group {
          min-width: 0;

          .main-title {
            color: #1e3a8a;
            font-weight: 700;
            font-size: 1.25rem;
            margin: 0 0 2px 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .subtitle {
            color: #3b82f6;
            margin: 0;
            font-size: 0.85rem;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
        }
      }

      .header-action-buttons {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
        margin-left: auto;

        button {
          white-space: nowrap;
          height: 38px;
          border-radius: 8px;
          font-weight: 600;
        }

        .run-analysis-btn {
          border-color: #93c5fd;
          color: #1d4ed8;
          background: #ffffff;
        }

        .batch-dispatch-btn {
          background: #16a34a;
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(22, 163, 74, 0.3);
        }
      }
    }

    @media (max-width: 640px) {
      .page-top-header {
        padding: 12px 14px;
        gap: 12px;
        flex-direction: column;
        align-items: flex-start;

        .header-left {
          width: 100%;
          .header-text-group {
            .main-title, .subtitle { white-space: normal; }
          }
        }

        .header-action-buttons {
          width: 100%;
          flex-direction: column;
          gap: 8px;
          button { width: 100%; justify-content: center; }
        }
      }
    }

    .page-loader {
      border-radius: 4px;
    }

    /* Autonomous WhatsApp Dues & AI Hindi Voice Engine Card */
    .voice-engine-card {
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 14px;
      overflow: hidden;
      padding: 0;
      box-shadow: 0 4px 12px -2px rgba(37, 99, 235, 0.08);

      .engine-card-header {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-bottom: 1px solid #bfdbfe;
        padding: 16px 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;

        @media (max-width: 992px) {
          flex-direction: column;
          align-items: stretch;
        }

        .engine-header-left {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          flex: 1 1 auto;
          min-width: 0;

          .engine-badge-icon {
            background: #2563eb;
            color: #ffffff;
            border-radius: 12px;
            width: 46px;
            height: 46px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            box-shadow: 0 4px 8px -2px rgba(37, 99, 235, 0.3);

            &.active {
              background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
            }

            mat-icon {
              font-size: 26px;
              width: 26px;
              height: 26px;
            }
          }

          .engine-info {
            min-width: 0;

            .engine-title-row {
              display: flex;
              align-items: center;
              gap: 10px;
              flex-wrap: wrap;
              margin-bottom: 4px;

              .engine-title {
                color: #1e3a8a;
                font-weight: 700;
                font-size: 1.125rem;
                margin: 0;
              }

              .engine-status-pill {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 3px 10px;
                border-radius: 12px;
                font-size: 0.75rem;
                font-weight: 600;
                background: #f1f5f9;
                color: #64748b;
                border: 1px solid #cbd5e1;

                &.active {
                  background: #ecfdf5;
                  color: #059669;
                  border-color: #a7f3d0;
                }

                .status-dot {
                  font-size: 8px;
                  width: 8px;
                  height: 8px;
                }
              }

              .voice-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 3px 10px;
                border-radius: 12px;
                font-size: 0.75rem;
                font-weight: 600;
                background: #ede9fe;
                color: #6d28d9;
                border: 1px solid #ddd6fe;

                mat-icon {
                  font-size: 14px;
                  width: 14px;
                  height: 14px;
                }
              }

              .meta-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 3px 10px;
                border-radius: 12px;
                font-size: 0.75rem;
                font-weight: 600;

                &.live {
                  background: #dcfce7;
                  color: #166534;
                  border: 1px solid #bbf7d0;
                }

                &.simulated {
                  background: #fef3c7;
                  color: #92400e;
                  border: 1px solid #fde68a;
                }

                mat-icon {
                  font-size: 14px;
                  width: 14px;
                  height: 14px;
                }
              }
            }

            .engine-desc {
              color: #3b82f6;
              font-size: 0.85rem;
              margin: 0;
              line-height: 1.4;

              strong {
                color: #1e40af;
              }
            }
          }
        }

        .engine-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;

          .engine-btn {
            font-size: 0.82rem;
            font-weight: 600;
            border-radius: 8px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 8px 14px;

            mat-icon {
              font-size: 18px;
              width: 18px;
              height: 18px;
            }
          }

          .voice-play-btn {
            background: #2563eb;
            color: #ffffff;

            &.playing {
              background: #dc2626;
            }
          }

          .script-toggle-btn {
            border: 1px solid #93c5fd;
            color: #1d4ed8;
            background: #ffffff;
          }

          .trigger-now-btn {
            background: linear-gradient(135deg, #059669 0%, #047857 100%);
            color: #ffffff;
            box-shadow: 0 2px 6px -1px rgba(5, 150, 105, 0.3);
          }
        }
      }

      .voice-script-box {
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
        padding: 14px 20px;

        .script-header {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #1e3a8a;
          font-size: 0.82rem;
          margin-bottom: 6px;

          .script-icon {
            font-size: 18px;
            width: 18px;
            height: 18px;
            color: #2563eb;
          }
        }

        .script-text {
          margin: 0;
          color: #334155;
          font-size: 0.9rem;
          line-height: 1.6;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-left: 4px solid #2563eb;
          padding: 10px 14px;
          border-radius: 6px;
        }
      }

      .engine-card-footer {
        padding: 12px 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        background: #ffffff;

        .footer-settings-group {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;

          .setting-label {
            font-size: 0.78rem;
            font-weight: 700;
            color: #475569;
            text-transform: uppercase;
            letter-spacing: 0.03em;
          }

          .setting-divider {
            color: #cbd5e1;
            font-weight: 300;
          }

          .gender-toggle-group {
            display: inline-flex;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            overflow: hidden;

            .gender-pill {
              border: none;
              background: #f8fafc;
              padding: 5px 10px;
              font-size: 0.78rem;
              font-weight: 600;
              color: #64748b;
              cursor: pointer;
              transition: all 0.2s;

              &.active {
                background: #eff6ff;
                color: #1d4ed8;
                font-weight: 700;
              }

              &:hover:not(.active) {
                background: #f1f5f9;
              }
            }
          }

          .day-select {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 4px 8px;
            font-size: 0.8rem;
            font-weight: 600;
            color: #1e293b;
            background: #ffffff;
            cursor: pointer;
          }

          .toggle-mini-pill {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 4px 10px;
            font-size: 0.78rem;
            font-weight: 600;
            background: #f8fafc;
            color: #64748b;
            cursor: pointer;
            transition: all 0.2s;

            &.enabled {
              background: #eff6ff;
              color: #1d4ed8;
              border-color: #93c5fd;
            }
          }
        }

        .footer-test-dispatch {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;

          .test-phone-input {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 7px 12px;
            font-size: 0.82rem;
            width: 220px;
            color: #1e293b;
            outline: none;
            transition: border-color 0.2s;

            &:focus {
              border-color: #2563eb;
              box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
            }
          }

          .send-test-btn {
            background: #1e3a8a;
            color: #ffffff;
            font-size: 0.8rem;
            font-weight: 600;
            border-radius: 8px;
            padding: 7px 12px;
            display: inline-flex;
            align-items: center;
            gap: 6px;

            mat-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
            }
          }

          .direct-wa-btn {
            background: #25d366;
            color: #ffffff;
            font-size: 0.8rem;
            font-weight: 600;
            border-radius: 8px;
            padding: 7px 14px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            box-shadow: 0 2px 6px -1px rgba(37, 211, 102, 0.4);
            cursor: pointer;
            transition: all 0.2s;

            mat-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
            }

            &:hover {
              background: #1eb855;
            }
          }
        }
      }

      @media (max-width: 640px) {
        .engine-card-header {
          padding: 14px 12px;
          gap: 12px;

          .engine-header-left {
            gap: 10px;

            .engine-badge-icon {
              width: 38px;
              height: 38px;
              border-radius: 10px;
              mat-icon { font-size: 20px; width: 20px; height: 20px; }
            }

            .engine-info {
              .engine-title-row { gap: 6px; }
              .engine-title-row .engine-title { font-size: 0.98rem; }
              .engine-desc { font-size: 0.78rem; }
            }
          }

          .engine-actions {
            width: 100%;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;

            .engine-btn {
              width: 100%;
              min-width: 0;
              justify-content: center;
              padding: 8px 10px;
              font-size: 0.76rem;
              white-space: nowrap;
            }

            .trigger-now-btn {
              grid-column: 1 / -1;
            }
          }
        }

        .engine-card-footer {
          padding: 12px;
          flex-direction: column;
          align-items: stretch;
          gap: 12px;

          .footer-settings-group {
            width: 100%;
            display: grid;
            grid-template-columns: auto minmax(0, 1fr);
            align-items: center;
            gap: 8px 10px;

            .setting-divider {
              display: none;
            }

            .setting-label {
              font-size: 0.72rem;
              white-space: nowrap;
            }

            .gender-toggle-group {
              width: 100%;
              display: flex;
              .gender-pill {
                flex: 1;
                text-align: center;
                padding: 6px 6px;
                font-size: 0.74rem;
              }
            }

            .day-select,
            .toggle-mini-pill {
              width: 100%;
              box-sizing: border-box;
              text-align: center;
              padding: 6px 8px;
              font-size: 0.76rem;
            }
          }

          .footer-test-dispatch {
            width: 100%;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;

            .test-phone-input {
              grid-column: 1 / -1;
              width: 100%;
              box-sizing: border-box;
            }

            .send-test-btn,
            .direct-wa-btn {
              width: 100%;
              min-width: 0;
              justify-content: center;
              padding: 8px 10px;
              font-size: 0.78rem;
            }
          }
        }
      }
    }

    /* Standard IMSERP Executive KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;

      @media (max-width: 1024px) {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }

      @media (max-width: 640px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
    }

    .kpi-card {
      background: #ffffff;
      border-radius: 12px;
      padding: 14px 16px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 14px;
      min-width: 0;
      min-height: 76px;
      box-sizing: border-box;
      transition: transform 0.15s ease, box-shadow 0.15s ease;

      @media (max-width: 640px) {
        padding: 10px 12px;
        gap: 10px;
        min-height: 68px;
        border-radius: 10px;
      }

      .kpi-icon-box {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        mat-icon {
          font-size: 24px;
          width: 24px;
          height: 24px;
        }

        @media (max-width: 640px) {
          width: 36px;
          height: 36px;
          border-radius: 8px;

          mat-icon {
            font-size: 20px;
            width: 20px;
            height: 20px;
          }
        }
      }

      .kpi-meta {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;

        .kpi-label {
          font-size: 11px;
          font-weight: 700;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;

          @media (max-width: 640px) {
            font-size: 10px;
            letter-spacing: 0.2px;
          }
        }

        .kpi-value {
          font-size: 20px;
          font-weight: 800;
          color: #0f172a;
          margin: 1px 0;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;

          @media (max-width: 640px) {
            font-size: 16px;
          }
        }

        .kpi-sub {
          font-size: 11px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;

          @media (max-width: 640px) {
            font-size: 10px;
          }
        }
      }

      &.overdue-kpi .kpi-icon-box { background: #eff6ff; color: #2563eb; }
      &.critical-kpi .kpi-icon-box { background: #fef2f2; color: #dc2626; }
      &.ptp-kpi .kpi-icon-box { background: #f0fdf4; color: #16a34a; }
      &.recovered-kpi .kpi-icon-box { background: #faf5ff; color: #9333ea; }
    }

    .text-red { color: #dc2626 !important; }
    .text-blue { color: #2563eb !important; }
    .text-green { color: #16a34a !important; }

    /* Filter Deck */
    .filter-card {
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      padding: 14px 18px;

      .filter-form {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;

        .filter-field {
          flex: 1 1 180px;
          min-width: 170px;
        }

        .search-field {
          flex: 2 1 240px;
        }
      }
    }

    /* Tabs Wrap */
    .agent-tabs-wrap {
      background: #ffffff;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      overflow: hidden;

      .tab-icon {
        margin-right: 6px;
        font-size: 20px;
        width: 20px;
        height: 20px;
      }

      .tab-badge {
        background: #2563eb;
        color: #ffffff;
        font-size: 0.7rem;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 12px;
        margin-left: 8px;

        &.ptp-badge {
          background: #16a34a;
        }
      }
    }

    .tab-body-container {
      padding: 16px 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .table-toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 4px;
      border-bottom: 1px solid #f1f5f9;

      .last-sync {
        font-size: 0.78rem;
        color: #64748b;
        strong { color: #0f172a; }
      }
    }

    /* Responsive Table - Clean Fit Without Horizontal Scrollbar on Desktop */
    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      width: 100%;

      @media (min-width: 1024px) {
        overflow-x: hidden;
      }

      &::-webkit-scrollbar {
        height: 4px;
      }
      &::-webkit-scrollbar-track {
        background: transparent;
      }
      &::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 4px;
      }
      &::-webkit-scrollbar-thumb:hover {
        background: #94a3b8;
      }
    }

    .agent-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;

      th {
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        text-align: left;
        padding: 9px 8px;
        border-bottom: 2px solid #e2e8f0;
        white-space: nowrap;

        &.sortable-th {
          cursor: pointer;
          user-select: none;
          transition: background 0.15s ease, color 0.15s ease;
          &:hover {
            background: #eff6ff;
            color: #1d4ed8;
          }
        }
      }

      td {
        padding: 8px 8px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }

      tr:hover td {
        background: #f8fafc;
      }

      .selected-row td {
        background: #eff6ff !important;
      }

      .cb-col {
        width: 36px;
        min-width: 36px;
        max-width: 36px;
        text-align: center;
        padding: 8px 4px !important;
      }

      .text-right {
        text-align: right;
      }
    }

    .student-info-box {
      display: flex;
      align-items: center;
      gap: 8px;

      .stu-avatar {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        overflow: hidden;
        background: #eff6ff;

        img.stu-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 8px;
        }

        .stu-initials {
          width: 100%;
          height: 100%;
          color: #ffffff;
          font-weight: 700;
          font-size: 0.75rem;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          letter-spacing: 0.5px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
        }

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
      }

      .stu-details {
        display: flex;
        flex-direction: column;
        min-width: 0;

        .stu-name-row {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }

        .stu-name {
          font-weight: 700;
          color: #0f172a;
          white-space: nowrap;
        }

        .sibling-badge {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          font-size: 0.62rem;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: #fdf4ff;
          color: #a21caf;
          border: 1px solid #f0abfc;
          white-space: nowrap;
        }

        .stu-roll {
          font-size: 0.72rem;
          color: #64748b;
          white-space: nowrap;
        }

        .stu-parent {
          font-size: 0.72rem;
          color: #15803d;
          font-weight: 600;
          white-space: nowrap !important;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          margin-top: 1px;

          .phone-icon {
            font-size: 0.75rem;
            line-height: 1;
            flex-shrink: 0;
          }

          .phone-num {
            white-space: nowrap !important;
            letter-spacing: 0.2px;
          }
        }
      }
    }

    .class-batch-badge {
      display: flex;
      flex-direction: column;
      font-size: 0.78rem;
      max-width: 160px;
      .c-name { font-weight: 600; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .b-name { color: #64748b; font-size: 0.72rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      .division-pill {
        font-size: 0.65rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 4px;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        display: inline-block;
        width: fit-content;
        margin-bottom: 3px;

        &.div-pill-school {
          background: #eff6ff;
          color: #1d4ed8;
          border: 1px solid #bfdbfe;
        }

        &.div-pill-coaching {
          background: #fff7ed;
          color: #c2410c;
          border: 1px solid #fed7aa;
        }

        &.div-pill-hybrid {
          background: #f5f3ff;
          color: #6d28d9;
          border: 1px solid #ddd6fe;
        }

        &.div-pill-general {
          background: #f1f5f9;
          color: #475569;
          border: 1px solid #e2e8f0;
        }
      }
    }

    .amount-col {
      .due-amt {
        display: block;
        font-weight: 800;
        color: #0f172a;
        font-size: 0.95rem;
      }

      .inv-ref {
        font-size: 0.7rem;
        color: #94a3b8;
        font-family: monospace;
      }
    }

    .days-chip {
      padding: 3px 8px;
      border-radius: 6px;
      font-size: 0.75rem;
      font-weight: 700;

      &.mild { background: #f0fdf4; color: #15803d; }
      &.moderate { background: #fefce8; color: #a16207; }
      &.high { background: #fff7ed; color: #c2410c; }
      &.critical { background: #fef2f2; color: #b91c1c; }
    }

    .risk-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 12px;
      font-size: 0.75rem;
      font-weight: 700;
      white-space: nowrap;

      .dot { font-size: 10px; }

      &.critical { background: #fee2e2; color: #991b1b; }
      &.high { background: #ffedd5; color: #9a3412; }
      &.moderate { background: #fef9c3; color: #854d0e; }
      &.low { background: #dcfce7; color: #166534; }
    }

    .strategy-box {
      display: flex;
      flex-direction: column;
      gap: 2px;

      .channel-pill {
        font-size: 0.72rem;
        font-weight: 700;
        color: #1e40af;
        background: #dbeafe;
        padding: 2px 6px;
        border-radius: 4px;
        display: inline-block;
        width: fit-content;
      }

      .tone-text {
        font-size: 0.74rem;
        color: #64748b;
      }
    }

    .status-cell-box {
      display: flex;
      flex-direction: column;
      gap: 4px;

      .status-chip {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 6px;
        width: fit-content;

        &.proposed { background: #f1f5f9; color: #475569; }
        &.dispatched { background: #e0f2fe; color: #0369a1; }
        &.promisemade { background: #ecfdf5; color: #047857; }
        &.promisebroken { background: #fee2e2; color: #b91c1c; }
        &.resolved { background: #dcfce7; color: #15803d; }
      }

      .promise-inline-chip {
        font-size: 0.72rem;
        color: #047857;
      }
    }

    .actions-th {
      width: 42px;
      min-width: 42px;
      text-align: center !important;
      padding: 8px 4px !important;

      .th-action-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        line-height: 18px;
        color: #64748b;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        vertical-align: middle;
      }
    }

    .actions-col {
      white-space: nowrap;
      text-align: center !important;
      width: 114px;
      min-width: 114px;
      padding: 6px 4px !important;

      .mini-voice-btn {
        width: 30px;
        height: 30px;
        min-width: 30px;
        min-height: 30px;
        padding: 0;
        margin-right: 4px;
        border: 1px solid #ddd6fe;
        border-radius: 50%;
        background: #f5f3ff;
        color: #7c3aed;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s;

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }

        &:hover {
          background: #ede9fe;
          border-color: #c4b5fd;
        }
      }

      .mini-wa-btn {
        width: 30px;
        height: 30px;
        min-width: 30px;
        min-height: 30px;
        padding: 0;
        margin-right: 4px;
        border: 1px solid #bbf7d0;
        border-radius: 50%;
        background: #f0fdf4;
        color: #16a34a;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s;

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }

        &:hover {
          background: #dcfce7;
          border-color: #86efac;
        }
      }

      .action-more-btn {
        width: 30px;
        height: 30px;
        min-width: 32px;
        min-height: 32px;
        padding: 0;
        margin: 0 auto;
        border: 1px solid #e2e8f0;
        border-radius: 50%;
        background: #ffffff;
        color: #475569;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        outline: none;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        transition: all 0.15s ease;

        &:hover {
          background: #eff6ff;
          color: #1d4ed8;
          border-color: #93c5fd;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.2);
          transform: scale(1.06);
        }

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          line-height: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0;
          padding: 0;
        }
      }

      .action-btn {
        margin-left: 6px;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid transparent;
        cursor: pointer;
        outline: none;
        padding: 0;
        vertical-align: middle;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
        transition: transform 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;

        mat-icon {
          font-size: 17px;
          width: 17px;
          height: 17px;
          line-height: 17px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0;
        }

        &.send-btn {
          color: #16a34a;
          background: #f0fdf4;
          border-color: #bbf7d0;
          &:hover { background: #dcfce7; transform: scale(1.08); box-shadow: 0 2px 4px rgba(22, 163, 74, 0.2); }
        }

        &.ptp-btn {
          color: #2563eb;
          background: #eff6ff;
          border-color: #bfdbfe;
          &:hover { background: #dbeafe; transform: scale(1.08); box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); }
        }

        &.pay-btn {
          color: #9333ea;
          background: #faf5ff;
          border-color: #e9d5ff;
          &:hover { background: #f3e8ff; transform: scale(1.08); box-shadow: 0 2px 4px rgba(147, 51, 234, 0.2); }
        }
      }

      .mini-btn {
        height: 28px;
        line-height: 26px;
        padding: 0 8px;
        font-size: 0.75rem;
        font-weight: 700;
        border-radius: 6px;
        margin-left: 4px;

        &.kept-btn { color: #16a34a; border-color: #86efac; background: #f0fdf4; }
        &.broken-btn { color: #dc2626; border-color: #fca5a5; background: #fef2f2; }
      }
    }

    .promise-date-chip {
      padding: 3px 8px;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 700;
      background: #eff6ff;
      color: #1e40af;

      &.kept { background: #dcfce7; color: #15803d; }
      &.broken { background: #fee2e2; color: #b91c1c; }
    }

    .contact-box {
      display: flex;
      flex-direction: column;
      font-size: 0.8rem;
      .cp-name { font-weight: 700; color: #0f172a; }
      .cp-phone { color: #16a34a; font-weight: 600; font-size: 0.74rem; }
    }

    .ptp-status-pill {
      font-size: 0.74rem;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 6px;

      &.kept { background: #dcfce7; color: #15803d; }
      &.broken { background: #fee2e2; color: #b91c1c; }
      &.pending { background: #fef9c3; color: #854d0e; }
    }

    .agent-paginator {
      margin-top: 14px;
      border-radius: 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      overflow: hidden;
    }

    ::ng-deep .mat-sort-header-container {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    /* Empty State */
    .empty-state {
      padding: 48px 20px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      color: #64748b;

      .empty-icon-wrap {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;

        mat-icon {
          font-size: 32px;
          width: 32px;
          height: 32px;
        }
      }

      h3 {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 700;
        color: #1e293b;
      }

      p {
        margin: 0;
        font-size: 0.88rem;
        max-width: 440px;
      }
    }
  `]
})
export class FeeRecoveryAgentComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private agentService = inject(FeeRecoveryAgentService);
  public authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private schoolService = inject(SchoolService);
  private batchesService = inject(BatchesService);
  private feesService = inject(FeesService);
  private dialog = inject(MatDialog);

  filterForm!: FormGroup;
  loading = false;

  // Automated WhatsApp & AI Hindi Voice Engine state
  automationStatus: FeeDueAutomationStatus | null = null;
  currentYear = new Date().getFullYear();
  isLoadingAutomation = false;
  isPlayingVoice = false;
  currentAudio: HTMLAudioElement | null = null;
  voiceScriptPreview: string | null = null;
  showVoiceScript = false;
  testPhoneControl = new FormControl('');
  isSendingTestWhatsApp = false;
  isTriggeringAutomated = false;

  branches: any[] = [];
  classes: any[] = [];
  batches: any[] = [];
  filteredBatches: any[] = [];

  summary: FeeRecoverySummaryKpiDto | null = null;
  plans: FeeRecoveryPlanItemDto[] = [];
  filteredPlans: FeeRecoveryPlanItemDto[] = [];
  promises: FeePromiseItemDto[] = [];

  selectedPlanIds = new Set<string>();

  totalCount = 0;
  pageIndex = 0;
  pageSize = 10;
  sortBy = 'overdue';
  sortDirection: 'asc' | 'desc' = 'desc';

  ngOnInit(): void {
    this.branches = this.authService.currentUser()?.branches || [];
    const activeBranch = this.authService.selectedBranchId() || '';
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const defaultScope = (hasSchool && hasCoaching) ? 'All' : (hasCoaching ? 'Coaching' : 'School');

    this.filterForm = this.fb.group({
      branchId: [activeBranch],
      academicScope: [defaultScope],
      classId: [''],
      batchId: [''],
      riskLevel: [''],
      status: [''],
      searchTerm: ['']
    });

    this.filterForm.get('searchTerm')?.valueChanges
      .pipe(
        debounceTime(350),
        distinctUntilChanged()
      )
      .subscribe(() => {
        this.pageIndex = 0;
        this.loadPlans();
      });

    this.loadMetadata();
    this.refreshAll();
    this.loadAutomationStatus();
  }

  ngOnDestroy(): void {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
  }

  get instituteDisplayName(): string {
    return this.authService.getInstituteName() || 'Institute Management ERP';
  }

  loadAutomationStatus(): void {
    this.agentService.getAutomationStatus().subscribe({
      next: (status) => {
        this.automationStatus = status;
      },
      error: () => {}
    });
  }

  saveAutomationSettings(toggleField?: string, value?: any): void {
    if (!this.automationStatus) return;

    const dto: UpdateFeeDueAutomationSettings = {
      feeDueRemindersEnabled: toggleField === 'reminders' ? value : this.automationStatus.feeDueRemindersEnabled,
      feeDueVoiceNoteEnabled: toggleField === 'voice' ? value : this.automationStatus.feeDueVoiceNoteEnabled,
      feeDueVoiceGender: toggleField === 'gender' ? value : this.automationStatus.feeDueVoiceGender,
      feeDueReminderDayOfMonth: toggleField === 'day' ? value : this.automationStatus.feeDueReminderDayOfMonth,
      feeDueDaysPrior: this.automationStatus.feeDueDaysPrior
    };

    this.agentService.updateAutomationSettings(dto).subscribe({
      next: (updated) => {
        this.automationStatus = updated;
      },
      error: (err) => {
        this.confirmDialog.alert('Settings Update Failed', err.error?.message || 'Could not update automation preferences.', 'danger');
      }
    });
  }

  onDayOfMonthSelected(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.saveAutomationSettings('day', parseInt(val, 10));
  }

  playSampleAiVoice(): void {
    if (this.isPlayingVoice && this.currentAudio) {
      this.currentAudio.pause();
      this.isPlayingVoice = false;
      return;
    }

    this.isLoadingAutomation = true;
    const instName = this.instituteDisplayName;
    const gender = this.automationStatus?.feeDueVoiceGender || 'Female';
    const dueDay = this.automationStatus?.feeDueReminderDayOfMonth || 10;

    this.agentService.previewVoice({
      parentName: 'राजेश कुमार',
      studentName: 'रोहित कुमार',
      className: 'Class 10 (PCM)',
      dueAmount: 2500,
      dueDay: dueDay,
      instituteName: instName,
      voiceGender: gender
    }).subscribe({
      next: (res) => {
        this.isLoadingAutomation = false;
        this.voiceScriptPreview = res.hindiScript;
        if (res.audioBase64) {
          const audioSrc = `data:${res.contentType};base64,${res.audioBase64}`;
          if (this.currentAudio) {
            this.currentAudio.pause();
          }
          this.currentAudio = new Audio(audioSrc);
          this.isPlayingVoice = true;
          this.currentAudio.play().catch(() => {
            this.isPlayingVoice = false;
          });
          this.currentAudio.onended = () => {
            this.isPlayingVoice = false;
          };
          this.currentAudio.onerror = () => {
            this.isPlayingVoice = false;
            this.confirmDialog.alert('Voice Playback', 'Could not play audio in this browser session.', 'warning');
          };
        }
      },
      error: (err) => {
        this.isLoadingAutomation = false;
        this.confirmDialog.alert('AI Voice Generation', err.error?.message || 'Failed to synthesize sample Hindi voice note.', 'danger');
      }
    });
  }

  sendSampleTestWhatsApp(): void {
    const phone = this.testPhoneControl.value?.trim();
    if (!phone) {
      this.confirmDialog.alert('WhatsApp Test', 'Please enter a valid recipient WhatsApp mobile number (e.g. 9876543210).', 'info');
      return;
    }

    this.confirmDialog.confirm(
      'Send Test WhatsApp Notice',
      `Dispatch live test fee due reminder with AI Hindi Voice Note to ${phone}?`,
      'Send Now',
      'Cancel'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.isSendingTestWhatsApp = true;
      const gender = this.automationStatus?.feeDueVoiceGender || 'Female';

      this.agentService.sendTestWhatsApp({
        recipientPhone: phone,
        studentName: 'रोहित कुमार',
        parentName: 'राजेश कुमार',
        className: 'Class 10 (PCM)',
        dueAmount: 2500,
        voiceGender: gender
      }).subscribe({
        next: (res) => {
          this.isSendingTestWhatsApp = false;
          this.confirmDialog.alert('WhatsApp Test Success', res.message || 'Test reminder sent successfully!', 'success');
        },
        error: (err) => {
          this.isSendingTestWhatsApp = false;
          this.confirmDialog.alert('WhatsApp Test Failed', err.error?.message || 'Failed to dispatch test WhatsApp reminder.', 'danger');
        }
      });
    });
  }

  triggerAutomatedRemindersNow(): void {
    this.confirmDialog.confirm(
      'Trigger Monthly Dues Reminders Now',
      `This will immediately scan all unpaid invoices across all classes/batches and dispatch WhatsApp notices + AI Hindi voice notes. Proceed?`,
      '⚡ Dispatch Now',
      'Cancel'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.isTriggeringAutomated = true;
      this.agentService.triggerAutomatedReminders().subscribe({
        next: (res) => {
          this.isTriggeringAutomated = false;
          const msg = res.message || `Dispatched ${res.processedCount || 0} dues reminders.`;
          this.confirmDialog.alert('Automated Dues Reminders', msg, 'success');
          this.loadAutomationStatus();
          this.refreshAll();
        },
        error: (err) => {
          this.isTriggeringAutomated = false;
          this.confirmDialog.alert('Execution Notice', err.error?.message || 'Failed to trigger automated reminders.', 'danger');
        }
      });
    });
  }

  openDirectWhatsAppWeb(): void {
    const rawPhone = this.testPhoneControl.value?.trim();
    if (!rawPhone) {
      this.confirmDialog.alert('WhatsApp Number', 'Please enter a valid mobile number to open WhatsApp.', 'info');
      return;
    }
    const cleanPhone = this.normalizePhoneForWhatsApp(rawPhone);
    const instName = this.instituteDisplayName;
    const dueDay = this.automationStatus?.feeDueReminderDayOfMonth || 10;
    const now = new Date();
    const currentMonthYear = now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const text = `🔔 *फीस भुगतान अनुस्मारक | FEE PAYMENT NOTICE*\n\n` +
      `नमस्ते राजेश कुमार जी,\n` +
      `${instName} से सादर अनुरोध है कि आपके सुपुत्र/सुपुत्री *रोहित कुमार* (Class 10) की फीस *₹2,500* देय है।\n\n` +
      `📅 नियत देय तिथि: *${dueDay} ${currentMonthYear}*\n\n` +
      `कृपया समय पर फीस जमा कराकर सहयोग प्रदान करें।\nधन्यवाद,\n*${instName}*`;

    const encoded = encodeURIComponent(text);
    const waUrl = `https://wa.me/${cleanPhone}?text=${encoded}`;
    window.open(waUrl, '_blank');
  }

  openStudentVoiceDialog(plan: FeeRecoveryPlanItemDto): void {
    if (plan.totalOverdueAmount <= 0) {
      this.confirmDialog.alert('Fee Fully Paid', `Student ${plan.studentName} has ₹0 overdue fees (Account already fully settled). No dues reminder needed!`, 'info');
      return;
    }

    this.dialog.open(StudentVoiceDialogComponent, {
      width: '560px',
      data: {
        plan,
        instituteName: this.instituteDisplayName,
        dueDay: this.automationStatus?.feeDueReminderDayOfMonth || 10,
        initialGender: this.automationStatus?.feeDueVoiceGender || 'Female'
      }
    });
  }

  openDirectWhatsAppForPlan(plan: FeeRecoveryPlanItemDto): void {
    if (plan.totalOverdueAmount <= 0) {
      this.confirmDialog.alert('Fee Fully Paid', `Student ${plan.studentName} has ₹0 overdue fees (Account already fully settled). No dues reminder needed!`, 'info');
      return;
    }

    const rawPhone = plan.parentPhone || '';
    if (!rawPhone) {
      this.confirmDialog.alert('No Phone Number', `Student ${plan.studentName} has no parent WhatsApp phone recorded in admissions profile.`, 'warning');
      return;
    }

    const cleanPhone = this.normalizePhoneForWhatsApp(rawPhone);
    const classPart = plan.className ? ` (${plan.className})` : '';
    const rollPart = plan.rollNumber ? ` [Roll: ${plan.rollNumber}]` : '';
    const invPart = plan.invoiceNumber ? ` [Invoice: #${plan.invoiceNumber}]` : '';
    const message = plan.generatedMessage || `🔔 *फीस बकाया रिमाइंडर*\n\nनमस्ते!\nआपके सुपुत्र/सुपुत्री *${plan.studentName}*${classPart}${rollPart}${invPart} की फीस *₹${plan.totalOverdueAmount}* देय है। कृपया समय पर फीस जमा कराकर सहयोग करें। धन्यवाद!`;
    const encoded = encodeURIComponent(message);
    const waUrl = `https://wa.me/${cleanPhone}?text=${encoded}`;
    window.open(waUrl, '_blank');
  }

  hasSharedPhone(plan: FeeRecoveryPlanItemDto): boolean {
    const raw = (plan.parentPhone || '').replace(/\D/g, '');
    if (raw.length < 10) return false;
    const norm = raw.slice(-10);
    const sName = (plan.studentName || '').trim().toLowerCase();
    return this.filteredPlans.some((other) => {
      const otherName = (other.studentName || '').trim().toLowerCase();
      if (otherName === sName) return false;
      const otherRaw = (other.parentPhone || '').replace(/\D/g, '');
      return otherRaw.length >= 10 && otherRaw.slice(-10) === norm;
    });
  }

  private normalizePhoneForWhatsApp(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 10) return '91' + digits;
    if (digits.length === 12 && digits.startsWith('91')) return digits;
    return digits;
  }

  get selectedAcademicScope(): string {
    return this.filterForm?.get('academicScope')?.value || 'All';
  }

  onScopeChanged(): void {
    const scope = this.selectedAcademicScope;
    if (scope === 'School') {
      this.filterForm.patchValue({ batchId: '' }, { emitEvent: false });
    }
    this.pageIndex = 0;
    this.refreshAll();
  }

  loadMetadata(): void {
    this.schoolService.getClasses().subscribe({
      next: (cls) => (this.classes = cls),
      error: (err) => console.error('Failed to load classes', err)
    });

    if (this.authService.hasCoachingModule()) {
      this.batchesService.getBatches().subscribe({
        next: (b) => {
          this.batches = b;
          this.filteredBatches = b;
        },
        error: (err) => console.error('Failed to load batches', err)
      });
    }
  }

  onClassChanged(): void {
    const selectedClassId = this.filterForm.get('classId')?.value;
    if (selectedClassId) {
      this.filteredBatches = this.batches.filter((b) => b.classId === selectedClassId);
    } else {
      this.filteredBatches = this.batches;
    }
    this.filterForm.patchValue({ batchId: '' });
    this.pageIndex = 0;
    this.refreshAll();
  }

  onFilterChanged(): void {
    this.pageIndex = 0;
    this.refreshAll();
  }

  filterByRisk(risk: string): void {
    this.filterForm.patchValue({ riskLevel: risk });
    this.pageIndex = 0;
    this.loadPlans();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'overdue';
    this.sortDirection = (sort.direction as 'asc' | 'desc') || 'desc';
    this.pageIndex = 0;
    this.loadPlans();
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadPlans();
  }

  refreshSummaryAndPromises(): void {
    const { branchId, academicScope } = this.filterForm.value;

    this.agentService.getSummary(branchId, academicScope).subscribe({
      next: (sum) => (this.summary = sum),
      error: (err) => console.error('Summary error', err)
    });

    this.agentService.getPromises(branchId, false, academicScope).subscribe({
      next: (prom) => (this.promises = prom),
      error: (err) => console.error('Promises error', err)
    });
  }

  refreshAll(): void {
    this.refreshSummaryAndPromises();
    this.loadPlans();
  }

  loadPlans(): void {
    this.loading = true;
    const { branchId, academicScope, classId, batchId, riskLevel, status, searchTerm } = this.filterForm.value;
    const pageNum = this.pageIndex + 1;

    this.agentService.getPlans(
      branchId,
      classId,
      batchId,
      riskLevel,
      status,
      academicScope,
      searchTerm?.trim() || null,
      this.sortBy,
      this.sortDirection,
      pageNum,
      this.pageSize
    ).subscribe({
      next: (res: any) => {
        if (Array.isArray(res)) {
          this.plans = res;
          this.totalCount = res.length;
        } else if (res && res.items) {
          this.plans = res.items || [];
          this.totalCount = res.totalCount ?? this.plans.length;
        } else {
          this.plans = [];
          this.totalCount = 0;
        }
        this.filteredPlans = this.plans;
        this.loading = false;
      },
      error: (err) => {
        this.plans = [];
        this.filteredPlans = [];
        this.totalCount = 0;
        this.loading = false;
        this.confirmDialog.alert('Fetch Error', err.error?.message || 'Could not load fee recovery plans.', 'danger');
      }
    });
  }

  triggerAnalysis(): void {
    this.loading = true;
    const { branchId, academicScope, classId, batchId } = this.filterForm.value;
    const req: RunAnalysisRequest = {
      branchId: branchId || null,
      classId: classId || null,
      batchId: batchId || null,
      minDaysOverdue: 1,
      academicScope: academicScope || 'All'
    };

    this.agentService.runAnalysis(req).subscribe({
      next: (res: any) => {
        this.loading = false;
        const total = res?.totalCount ?? (Array.isArray(res) ? res.length : 0);
        this.confirmDialog.alert(
          'AI Analysis Completed',
          `AI Recovery Agent analyzed all fee records and generated ${total} tailored recovery plans.`,
          'success'
        );
        this.refreshAll();
      },
      error: (err) => {
        this.loading = false;
        this.confirmDialog.alert('Analysis Failed', err.error?.message || 'Failed to complete fee recovery analysis.', 'danger');
      }
    });
  }

  // Row Selection logic
  toggleSelectPlan(id: string, checked: boolean): void {
    if (checked) this.selectedPlanIds.add(id);
    else this.selectedPlanIds.delete(id);
  }

  toggleSelectAll(checked: boolean): void {
    if (checked) {
      this.filteredPlans.forEach((p) => this.selectedPlanIds.add(p.id));
    } else {
      this.selectedPlanIds.clear();
    }
  }

  isAllSelected(): boolean {
    return this.filteredPlans.length > 0 && this.selectedPlanIds.size === this.filteredPlans.length;
  }

  isPartiallySelected(): boolean {
    return this.selectedPlanIds.size > 0 && this.selectedPlanIds.size < this.filteredPlans.length;
  }

  batchDispatchSelected(): void {
    if (this.selectedPlanIds.size === 0) return;

    this.confirmDialog.confirm(
      'Batch Dispatch AI Nudges',
      `Are you sure you want to dispatch personalized WhatsApp recovery messages to all ${this.selectedPlanIds.size} selected parents?`,
      'Yes, Dispatch All',
      'Cancel',
      'info'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.loading = true;
      const ids = Array.from(this.selectedPlanIds);
      this.agentService.batchDispatchNudges(ids).subscribe({
        next: (count) => {
          this.loading = false;
          this.selectedPlanIds.clear();
          this.confirmDialog.alert(
            'Dispatch Complete',
            `Successfully dispatched ${count} personalized recovery nudges via WhatsApp.`,
            'success'
          );
          this.refreshAll();
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert('Dispatch Error', err.error?.message || 'Batch dispatch failed.', 'danger');
        }
      });
    });
  }

  openNudgeModal(plan: FeeRecoveryPlanItemDto): void {
    const isPaid = plan.status === 'Resolved' || plan.totalOverdueAmount <= 0;
    const instName = this.authService.getInstituteName();
    const parentGreeting = plan.parentName ? `Dear ${plan.parentName}` : 'Respected Parent / Guardian';

    if (isPaid) {
      const settledMsg =
        `✅ *FEE PAYMENT ACKNOWLEDGMENT* - ${instName}\n\n` +
        `${parentGreeting},\n` +
        `We acknowledge with thanks that the educational fee for *${plan.studentName}* (${plan.className || 'General'}) has been successfully paid and settled.\n\n` +
        `• Current Outstanding Balance: *₹0.00*\n` +
        `• Status: *Settled & Cleared*\n\n` +
        `Thank you for your continued cooperation and support.\n\n` +
        `— Accounts Department, ${instName}`;

      this.showNudgeDialog(plan, settledMsg);
      return;
    }

    if (plan.invoiceId) {
      this.loading = true;
      this.feesService.getInvoiceUpiIntent(plan.invoiceId).subscribe({
        next: (upi: UpiIntentResponse) => {
          this.loading = false;
          const payPortalUrl = `${window.location.origin}/pay/${plan.invoiceId}`;
          const currentDue = upi.dueAmount > 0 ? upi.dueAmount : plan.totalOverdueAmount;

          const paymentBlock =
            `💳 *Instant Online UPI Payment:*\n` +
            `• Payee UPI ID (VPA): \`${upi.payeeUpiId}\`\n` +
            `• Payee Name: *${upi.payeeName}*\n` +
            `• Payable Amount: *₹${currentDue}*\n\n` +
            `👉 *Click to Pay Online (GPay / PhonePe / Paytm / QR):*\n` +
            `${payPortalUrl}\n\n`;

          let enriched = plan.generatedMessage || '';
          if (enriched.includes('upi://pay')) {
            const upiIndex = enriched.indexOf('upi://pay');
            const endLine = enriched.indexOf('\n', upiIndex);
            if (endLine !== -1) {
              enriched = enriched.substring(0, upiIndex) + payPortalUrl + enriched.substring(endLine);
            }
          }

          if (enriched.includes('Kindly remit the payment online')) {
            enriched = enriched.replace(
              'Kindly remit the payment online via UPI or at the school counter to avoid late fee charges.',
              paymentBlock + 'Kindly remit the payment via the link above or at the school counter to avoid late fee charges.'
            );
          } else if (!enriched.includes(payPortalUrl)) {
            enriched += `\n\n${paymentBlock}`;
          }

          this.showNudgeDialog(plan, enriched, upi);
        },
        error: () => {
          this.loading = false;
          this.showNudgeDialog(plan, plan.generatedMessage);
        }
      });
    } else {
      this.showNudgeDialog(plan, plan.generatedMessage);
    }
  }

  private showNudgeDialog(plan: FeeRecoveryPlanItemDto, customMessage?: string, upiIntent?: UpiIntentResponse): void {
    const dialogRef = this.dialog.open(EditNudgeMessageDialogComponent, {
      width: '560px',
      data: { plan, customMessage, upiIntent }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        // Direct Free WhatsApp Launch (Opens WhatsApp Web or App with pre-filled message)
        if (result.channel === 'WhatsApp' && plan.parentPhone) {
          const rawPhone = plan.parentPhone.replace(/\D/g, '');
          const formattedPhone = rawPhone.length === 10 ? '91' + rawPhone : rawPhone;
          const waUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(result.message)}`;
          window.open(waUrl, '_blank');
        }

        this.loading = true;
        this.agentService.dispatchNudge(plan.id, result.message, result.channel).subscribe({
          next: () => {
            this.loading = false;
            this.confirmDialog.alert(
              'WhatsApp Dispatched & Logged',
              `WhatsApp chat opened with pre-filled message for ${plan.studentName}. Recovery plan status updated to Dispatched.`,
              'success'
            );
            this.refreshAll();
          },
          error: (err) => {
            this.loading = false;
            this.confirmDialog.alert('Dispatch Failed', err.error?.message || 'Could not send WhatsApp nudge.', 'danger');
          }
        });
      }
    });
  }

  openPromiseModal(plan: FeeRecoveryPlanItemDto): void {
    const dialogRef = this.dialog.open(RecordPromiseDialogComponent, {
      width: '520px',
      data: { plan }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.loading = true;
        const req = {
          studentId: plan.studentId,
          recoveryPlanId: plan.id,
          invoiceId: plan.invoiceId,
          promisedAmount: result.promisedAmount,
          promisedDate: result.promisedDate.toISOString(),
          contactPerson: result.contactPerson,
          contactPhone: result.contactPhone,
          notes: result.notes
        };

        this.agentService.recordPromise(req).subscribe({
          next: () => {
            this.loading = false;
            this.confirmDialog.alert(
              'Commitment Logged',
              `Promise to Pay for ₹${result.promisedAmount} recorded for ${plan.studentName}. Follow-up tracked automatically.`,
              'success'
            );
            this.refreshAll();
          },
          error: (err) => {
            this.loading = false;
            this.confirmDialog.alert('Record Failed', err.error?.message || 'Could not log promise.', 'danger');
          }
        });
      }
    });
  }

  openFeeCollection(plan: FeeRecoveryPlanItemDto): void {
    this.loading = true;
    this.feesService.getStudentLedger(plan.studentId).subscribe({
      next: (ledger) => {
        this.loading = false;
        const matchedInv = (ledger?.invoices || []).find((i) => i.id === plan.invoiceId)
          || (ledger?.invoices || []).find((i) => i.dueAmount > 0);

        const outstandingAmount = matchedInv ? matchedInv.dueAmount : plan.totalOverdueAmount;

        const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
          data: {
            studentId: plan.studentId,
            studentName: plan.studentName,
            rollNumber: plan.rollNumber || plan.admissionNumber || '',
            className: plan.className,
            sectionName: plan.sectionName,
            batchName: plan.batchName,
            parentWhatsAppPhone: plan.parentPhone || '',
            totalOutstandingDue: outstandingAmount,
            initialAmount: outstandingAmount,
            items: matchedInv?.items,
            invoiceDueDate: matchedInv?.dueDate,
            invoiceTitle: matchedInv?.invoiceNumber ? `Invoice #${matchedInv.invoiceNumber}` : (plan.invoiceNumber ? `Invoice #${plan.invoiceNumber}` : 'Fee Payment'),
            branchName: this.authService.getCurrentBranchName?.() || ''
          }
        });

        dialogRef.afterClosed().subscribe((collected) => {
          if (collected) {
            this.refreshAll();
          }
        });
      },
      error: () => {
        this.loading = false;
        const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
          data: {
            studentId: plan.studentId,
            studentName: plan.studentName,
            rollNumber: plan.rollNumber || plan.admissionNumber || '',
            className: plan.className,
            sectionName: plan.sectionName,
            batchName: plan.batchName,
            parentWhatsAppPhone: plan.parentPhone || '',
            totalOutstandingDue: plan.totalOverdueAmount,
            initialAmount: plan.totalOverdueAmount,
            invoiceTitle: plan.invoiceNumber ? `Invoice #${plan.invoiceNumber}` : 'Fee Payment',
            branchName: this.authService.getCurrentBranchName?.() || ''
          }
        });

        dialogRef.afterClosed().subscribe((collected) => {
          if (collected) {
            this.refreshAll();
          }
        });
      }
    });
  }

  resolvePromise(promise: FeePromiseItemDto, isKept: boolean): void {
    const actionName = isKept ? 'Kept & Settled' : 'Broken';
    this.confirmDialog.confirm(
      `Mark Promise as ${actionName}?`,
      `Are you sure you want to mark the payment commitment for ${promise.studentName} (₹${promise.promisedAmount}) as ${actionName}?`,
      'Confirm',
      'Cancel',
      isKept ? 'info' : 'danger'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.loading = true;
      this.agentService.updatePromiseStatus(promise.id, isKept, !isKept, isKept ? promise.promisedAmount : undefined).subscribe({
        next: () => {
          this.loading = false;
          this.confirmDialog.alert('Updated', `Promise status marked as ${actionName}.`, 'success');
          this.refreshAll();
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert('Update Failed', err.error?.message || 'Could not update promise status.', 'danger');
        }
      });
    });
  }

  getDelayClass(days: number): string {
    if (days > 45) return 'critical';
    if (days > 20) return 'high';
    if (days > 7) return 'moderate';
    return 'mild';
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'Proposed': return 'Proposed';
      case 'Dispatched': return 'Nudge Sent';
      case 'PromiseMade': return 'PTP Logged';
      case 'PromiseBroken': return 'PTP Broken';
      case 'PromiseKept': return 'PTP Settled';
      case 'Resolved': return 'Paid / Resolved';
      default: return status;
    }
  }

  getDivisionPillLabel(item: any): string {
    if (item.divisionTag && item.divisionTag !== 'General') {
      return item.divisionTag;
    }
    if (item.isSchoolStudent && item.isCoachingStudent) return 'Hybrid';
    if (item.isSchoolStudent) return 'School';
    if (item.isCoachingStudent) return 'Coaching';
    if (item.batchName) return 'Coaching';
    return 'School';
  }

  getDivisionPillClass(item: { isSchoolStudent?: boolean; isCoachingStudent?: boolean; divisionTag?: string }): string {
    const tag = this.getDivisionPillLabel(item).toLowerCase();
    return `div-pill-${tag}`;
  }

  getPhotoUrl(path?: string | null): string | null {
    if (!path || typeof path !== 'string') return null;
    const trimmed = path.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${environment.apiBaseUrl}${cleanPath}`;
  }

  getInitials(name?: string | null): string {
    if (!name) return 'S';
    const clean = name.replace(/[()[\]{}_-]/g, ' ').replace(/[^a-zA-Z0-9\s]/g, '').trim();
    const parts = clean.split(/\s+/).filter((p) => p.length > 0);
    if (parts.length === 0) return 'S';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getAvatarGradient(name?: string | null): string {
    const gradients = [
      'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
      'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
      'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
      'linear-gradient(135deg, #10b981 0%, #047857 100%)',
      'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
      'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)',
      'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)'
    ];
    if (!name) return gradients[0];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % gradients.length;
    return gradients[index];
  }
}
type RunFeeRecoveryAnalysisRequestDto = RunAnalysisRequest;

