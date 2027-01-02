import { Component, Inject, OnInit, OnDestroy, Optional, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormControl } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { CoachingService } from '../../../core/services/coaching.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { FeeRecoveryAgentService } from '../../../core/services/fee-recovery-agent.service';
import { FeesService, StudentLedger, ClassDueSummaryItem } from '../../../core/services/fees.service';
import { SchoolService, SchoolClassDto } from '../../../core/services/school.service';
import { BatchesService, BatchDto } from '../../../core/services/batches.service';
import { AuthService } from '../../../core/services/auth.service';
import { TenantService } from '../../../core/services/tenant.service';
import { HindiTypingDirective } from '../../../shared/directives/hindi-typing.directive';
import { HindiTransliterationService } from '../../../core/services/hindi-transliteration.service';

export interface FeeReminderSiblingBreakdown {
  studentId?: string;
  studentName: string;
  className?: string;
  rollNumber?: string;
  totalAmount?: number;
  paidAmount?: number;
  dueAmount: number;
  unpaidCount?: number;
}

export interface FeeReminderDispatchItem {
  id?: string;
  studentId?: string;
  studentName: string;
  parentName?: string;
  rollNumber?: string;
  className?: string;
  profilePhoto?: string;
  invoiceNumber?: string;
  totalAmount?: number;
  paidAmount?: number;
  dueAmount: number;
  status?: string;
  dueDate: string | Date;
  parentWhatsAppPhone?: string;
  selected?: boolean;
  dispatched?: boolean;
  alreadyRemindedToday?: boolean;
  lastRemindedAt?: string | Date;
  lastReminderType?: string;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  scopeTag?: string;
  overdueMonthsCount?: number;
  unpaidInvoicesCount?: number;
  overdueFromHi?: string;
  overdueToHi?: string;
  overdueFromEn?: string;
  overdueToEn?: string;
  upcomingHi?: string;
  upcomingEn?: string;
  billingPeriodLabel?: string;
  isCombinedFamily?: boolean;
  familyMembers?: FeeReminderSiblingBreakdown[];
  classId?: string;
  sectionId?: string;
  batchId?: string;
  isSuspended?: boolean;
  primaryStudentName?: string;
  primaryStudentDueAmount?: number;
  primaryStudentPaidAmount?: number;
  primaryStudentTotalAmount?: number;
}

export interface FeeReminderDispatchDialogData {
  mode: 'single' | 'bulk';
  invoice?: FeeReminderDispatchItem;
  invoices?: FeeReminderDispatchItem[];
  instituteName: string;
  liveSyncFromServer?: boolean;
  initialScope?: string;
  initialClassId?: string;
  initialSearch?: string;
}

@Component({
  selector: 'app-fee-reminder-dispatch-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatSlideToggleModule,
    MatProgressBarModule,
    HindiTypingDirective
  ],
  template: `
    <div class="dispatch-dialog-wrap" [class.is-fixed-shell]="isBulkMode || isGroupDispatchMode">
      <!-- Strict AGENTS.md Light Blue Gradient Header -->
      <div class="modal-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>{{ isGroupDispatchMode ? 'groups' : (isBulkMode ? 'campaign' : 'chat') }}</mat-icon>
          </div>
          <div>
            <h2 class="modal-title">
              {{ isGroupDispatchMode ? 'Class-Wise WhatsApp Group Dispatch' : (isBulkMode ? 'Bulk WhatsApp Fee Reminders' : (isPaidSingle ? 'Send WhatsApp Payment Receipt' : 'Send WhatsApp Fee Reminder')) }}
            </h2>
            <p class="modal-subtitle">
              <strong style="color: #1e40af">{{ activeInstituteName }}</strong>
              <span> &bull; {{ isGroupDispatchMode ? 'Manual Class Group Consolidated Summary' : (isBulkMode ? 'Manual Multi-Student Dispatch' : (isPaidSingle ? 'Paid Receipt Dispatch' : 'Personalized Student Dispatch')) }}</span>
            </p>
          </div>
        </div>
        <button type="button" (click)="dialogRef.close()" class="close-btn" matTooltip="Close" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Mode Tabs Pinned Below Header (Available in both Single & Bulk Modes) -->
      <div class="dispatch-mode-tabs-strip">
        <div class="dispatch-mode-tabs" role="tablist" aria-label="WhatsApp Dispatch Mode">
          <button
            type="button"
            role="tab"
            class="dmode-tab-btn"
            [class.active]="dispatchMode === 'individual'"
            (click)="switchDispatchMode('individual')">
            <mat-icon>{{ isBulkMode ? 'campaign' : 'person' }}</mat-icon>
            <span>{{ isBulkMode ? '1-to-1 & Bulk Queue' : 'Individual Parent (1-to-1)' }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="dmode-tab-btn"
            [class.active]="dispatchMode === 'group'"
            (click)="switchDispatchMode('group')">
            <mat-icon>groups</mat-icon>
            <span>Class Group Message (Manual)</span>
            <span class="new-pill-tag">{{ isBulkMode ? 'Send All in Group' : 'Class Total' }}</span>
          </button>
        </div>
      </div>

      <!-- Dialog Body -->
      <div class="modal-body" [class.is-bulk-body]="!isGroupDispatchMode && isBulkMode" [class.is-group-body]="isGroupDispatchMode">
        @if (!isGroupDispatchMode) {
        <!-- Message Type Selector (Agentic AI Toggle) -->
        <div class="msg-type-card">
          <div class="msg-type-header">
            <mat-icon class="ai-spark-icon">auto_awesome</mat-icon>
            <span class="ai-label">Agentic AI Message Format:</span>
          </div>
          <div class="type-pill-group">
            <button
              type="button"
              class="type-pill-btn"
              [class.active]="messageType === 'invoice'"
              (click)="selectMessageType('invoice')">
              <mat-icon>receipt_long</mat-icon>
              <div class="type-text">
                <span class="title">Invoice Message</span>
                <span class="sub">औपचारिक इनवॉइस विवरण</span>
              </div>
            </button>

            <button
              type="button"
              class="type-pill-btn"
              [class.active]="messageType === 'normal'"
              (click)="selectMessageType('normal')">
              <mat-icon>chat_bubble_outline</mat-icon>
              <div class="type-text">
                <span class="title">Normal / Friendly Nudge</span>
                <span class="sub">विनम्र स्मरण संदेश</span>
              </div>
            </button>

            <button
              type="button"
              class="type-pill-btn"
              [class.active]="messageType === 'voice'"
              (click)="selectMessageType('voice')">
              <mat-icon>record_voice_over</mat-icon>
              <div class="type-text">
                <span class="title">Voice Message</span>
                <span class="sub">वॉयस संदेश व ऑडियो</span>
              </div>
            </button>
          </div>
        </div>

        <!-- ─── SINGLE MODE VIEW ─── -->
        @if (!isBulkMode && targetSingle) {
          <div class="single-card-wrap">
            @if (!isPaidSingle && (hasMultipleUnpaidBills || hasLedgerSiblingDues || loadingSingleLedger)) {
              <!-- Clear Due Scope Switcher: Current Month Bill vs All-Months Student Total Dues vs Family -->
              <div class="due-scope-bar">
                <div class="due-scope-label">
                  <mat-icon>account_balance_wallet</mat-icon>
                  <span>Dues Amount in Message:</span>
                </div>
                @if (loadingSingleLedger) {
                  <span class="scope-loading-chip">Checking all pending months...</span>
                } @else {
                  <div class="due-scope-pills">
                    <button
                      type="button"
                      class="due-scope-pill"
                      [class.active]="dueScope === 'student_total'"
                      (click)="selectDueScope('student_total')"
                      matTooltip="Send total pending fees across all unpaid months for this student">
                      <span>Student Total Dues</span>
                      <strong>₹{{ studentLedgerTotalDue | number:'1.0-0' }}</strong>
                      @if (studentUnpaidCount > 1) {
                        <span class="bills-mini-tag">{{ studentUnpaidCount }} Bills</span>
                      }
                    </button>
                    <button
                      type="button"
                      class="due-scope-pill"
                      [class.active]="dueScope === 'current'"
                      (click)="selectDueScope('current')"
                      matTooltip="Send reminder for only this single invoice row">
                      <span>This Bill Only</span>
                      <strong>₹{{ currentInvoiceDueAmount | number:'1.0-0' }}</strong>
                    </button>
                    @if (hasLedgerSiblingDues) {
                      <button
                        type="button"
                        class="due-scope-pill family-pill"
                        [class.active]="dueScope === 'family_total'"
                        (click)="selectDueScope('family_total')"
                        matTooltip="Include siblings' pending dues on same parent family ledger">
                        <span>👨‍👩‍👧‍👦 Family Combined</span>
                        <strong>₹{{ familyLedgerTotalDue | number:'1.0-0' }}</strong>
                      </button>
                    }
                  </div>
                }
              </div>
            }
            <div class="student-meta-banner">
              <div class="stu-badge">
                <span class="avatar">{{ (targetSingle.studentName || 'S').charAt(0).toUpperCase() }}</span>
                <div class="stu-details">
                  <div class="stu-name-row">
                    <h4 class="name">{{ targetSingle.studentName }}</h4>
                    @if (hasFamilySiblings(targetSingle)) {
                      <span class="admission-scope-badge badge-hybrid">
                        👨‍👩‍👧‍👦 {{ targetSingle.familyMembers!.length }} Siblings Combined
                      </span>
                    } @else {
                      <span class="admission-scope-badge" [ngClass]="getScopeBadgeClass(targetSingle)">
                        {{ getScopeBadgeLabel(targetSingle) }}
                      </span>
                    }
                  </div>
                  @if (hasFamilySiblings(targetSingle)) {
                    <div class="stu-tags-row" style="margin-top: 4px; flex-wrap: wrap;">
                      @for (m of targetSingle.familyMembers!; track m.studentName) {
                        <span class="meta-tag" style="background:#eff6ff; color:#1e40af; border:1px solid #bfdbfe;">
                          {{ m.studentName }}{{ m.className ? ' (' + cleanClassLabel(m.className) + ')' : '' }}:
                          @if ((m.paidAmount || 0) > 0) {
                            <span style="color:#15803d; margin-right:3px;">Paid ₹{{ m.paidAmount | number:'1.0-0' }}</span> |
                          }
                          <strong style="color:#b91c1c;">Due ₹{{ m.dueAmount | number:'1.0-0' }}</strong>
                        </span>
                      }
                    </div>
                  } @else {
                    <div class="stu-tags-row">
                      <span class="meta-tag"><mat-icon>school</mat-icon> {{ cleanClassLabel(targetSingle.className) || 'General' }}</span>
                      @if (targetSingle.rollNumber) {
                        <span class="meta-tag"><mat-icon>badge</mat-icon> Roll: {{ targetSingle.rollNumber }}</span>
                      }
                      @if (targetSingle.invoiceNumber) {
                        <span class="meta-tag"><mat-icon>receipt</mat-icon> #{{ targetSingle.invoiceNumber }}</span>
                      }
                    </div>
                  }
                </div>
              </div>

              <!-- Dues Status Pod -->
              <div class="due-card-pod" [class.is-paid]="isPaidSingle">
                <div class="due-pod-top">
                  <mat-icon class="due-pod-icon">{{ isPaidSingle ? 'verified' : 'pending_actions' }}</mat-icon>
                  <span class="due-label">{{ isPaidSingle ? 'Payment Status' : (hasFamilySiblings(targetSingle) ? 'Family Total Due' : 'Pending Dues') }}</span>
                </div>
                    <div class="due-amount-display">
                  {{ isPaidSingle ? 'PAID / ₹0' : ('₹' + (targetSingle.dueAmount | number:'1.0-0')) }}
                </div>
                @if (!isPaidSingle && targetSingle.billingPeriodLabel) {
                  <span class="period-tag">{{ targetSingle.billingPeriodLabel }}{{ (targetSingle.unpaidInvoicesCount || 0) > 1 ? (' (' + targetSingle.unpaidInvoicesCount + ' Bills)') : '' }}</span>
                }
                @if (!isPaidSingle && (targetSingle.paidAmount || 0) > 0) {
                  <span class="partial-tag">{{ hasFamilySiblings(targetSingle) ? 'Family Paid' : 'Total Paid' }}: ₹{{ targetSingle.paidAmount | number:'1.0-0' }}</span>
                }
              </div>
            </div>

            <!-- Smart AI Voice Studio Card -->
            @if (messageType === 'voice') {
              <div class="voice-audio-card smart-voice-card">
                <!-- Top config bar: Voice selection + Speed + Waveform -->
                <div class="voice-top-header">
                  <div class="voice-talent-wrap">
                    <span class="section-label">🎙️ AI Hindi Voice:</span>
                    <div class="talent-pill-group">
                      <button
                        type="button"
                        class="talent-btn"
                        [class.active]="selectedVoiceGender === 'Female'"
                        (click)="setVoiceGender('Female')">
                        <span class="talent-avatar female">👩</span>
                        <div class="talent-info">
                          <span class="t-name">Swara</span>
                          <span class="t-desc">प्राकृतिक हिंदी (Female)</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        class="talent-btn"
                        [class.active]="selectedVoiceGender === 'Male'"
                        (click)="setVoiceGender('Male')">
                        <span class="talent-avatar male">👨</span>
                        <div class="talent-info">
                          <span class="t-name">Madhur</span>
                          <span class="t-desc">स्पष्ट हिंदी (Male)</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  <!-- Voice Speed & Equalizer -->
                  <div class="voice-meta-tools">
                    <div class="speed-toggle-wrap">
                      <span class="tool-label">Speed:</span>
                      <button type="button" class="speed-btn" [class.active]="speechRate === 0.9" (click)="setSpeechRate(0.9)">0.9x</button>
                      <button type="button" class="speed-btn" [class.active]="speechRate === 1.0" (click)="setSpeechRate(1.0)">1.0x</button>
                      <button type="button" class="speed-btn" [class.active]="speechRate === 1.15" (click)="setSpeechRate(1.15)">1.2x</button>
                    </div>
                    <div class="lang-toggle-wrap">
                      <span class="tool-label">Lang:</span>
                      <button type="button" class="lang-btn" [class.active]="speechLang === 'hi-IN'" (click)="setSpeechLang('hi-IN')">
                        🇮🇳 HIN
                      </button>
                      <button type="button" class="lang-btn" [class.active]="speechLang === 'en-IN'" (click)="setSpeechLang('en-IN')">
                        🔤 ENG
                      </button>
                    </div>

                    <div class="audio-wave-badge" [class.is-playing]="isPlayingAudio">
                      <div class="equalizer-bars" [class.animating]="isPlayingAudio">
                        <span class="bar bar-1"></span>
                        <span class="bar bar-2"></span>
                        <span class="bar bar-3"></span>
                        <span class="bar bar-4"></span>
                        <span class="bar bar-5"></span>
                      </div>
                      <span class="wave-status-text">
                        {{ isLoadingVoice ? 'Connecting AI Voice...' : (isPlayingAudio ? 'Speaking Voice Note...' : 'Voice Ready') }}
                      </span>
                    </div>
                  </div>
                </div>

                <!-- Voice Action Bar -->
                <div class="voice-smart-actions">
                  <button
                    type="button"
                    class="main-voice-play-btn"
                    [class.playing]="isPlayingAudio"
                    (click)="togglePlaySpeech()"
                    matTooltip="Play / Stop Voice Note in natural Hindi">
                    <mat-icon>{{ isLoadingVoice ? 'hourglass_top' : (isPlayingAudio ? 'stop_circle' : 'play_circle') }}</mat-icon>
                    <span>{{ isLoadingVoice ? 'Loading AI Voice...' : (isPlayingAudio ? 'Stop Voice (रोकें)' : 'Play Voice Note (सुनें)') }}</span>
                  </button>

                  <button
                    type="button"
                    class="main-voice-download-btn"
                    (click)="downloadVoiceAudio()"
                    [disabled]="isDownloadingAudio"
                    matTooltip="Download MP3 audio to attach in WhatsApp chat">
                    <mat-icon>{{ isDownloadingAudio ? 'hourglass_top' : 'download_for_offline' }}</mat-icon>
                    <span>{{ isDownloadingAudio ? 'Generating MP3...' : 'Download MP3 Note' }}</span>
                  </button>

                  <div class="pronounce-badge" [matTooltip]="'Natural AI Neural Hindi Voice: ' + activeInstituteName">
                    <mat-icon>record_voice_over</mat-icon>
                    <span>वॉइस: <strong>{{ activeInstituteName }}</strong></span>
                  </div>
                </div>

                <!-- WhatsApp Audio Attachment Guidance Tip -->
                <div class="voice-hint-tip">
                  <mat-icon class="hint-icon">lightbulb</mat-icon>
                  <span>WhatsApp चैट में असली ग्रीन प्ले बटन वाला वॉयस नोट भेजने के लिए <strong>'Download MP3 Note'</strong> करें और चैट में अटैच (📎) कर भेजें।</span>
                </div>
              </div>
            }

            <!-- Message Preview Bubble -->
            <div class="wa-preview-box">
              <div class="wa-preview-header">
                <div class="wa-brand">
                  <mat-icon style="color: #25d366;">chat</mat-icon>
                  <span>WhatsApp Message Preview (Editable)</span>
                </div>
                <div class="header-action-tools">
                  <!-- Language Mode Toggle Pill (ENG / HIN) -->
                  <div class="lang-toggle-pill" [class.is-hindi]="isHindiMessageMode" role="group" aria-label="Message Language & Typing Mode">
                    <button
                      type="button"
                      class="lang-pill-btn lang-eng"
                      [class.active]="!isHindiMessageMode"
                      (click)="setLanguageMode(false)"
                      matTooltip="English mode (English format & standard English typing)">
                      ENG
                    </button>
                    <button
                      type="button"
                      class="lang-pill-btn lang-hin"
                      [class.active]="isHindiMessageMode"
                      (click)="setLanguageMode(true)"
                      matTooltip="हिंदी मोड: टाइप करते समय स्पेस दबाने पर देवनागरी में स्वतः ट्रांसलेट होगा">
                      <span>🇮🇳 HIN</span>
                      @if (isHindiMessageMode) {
                        <span class="active-dot"></span>
                      }
                    </button>
                  </div>

                  <!-- Quick Translate / Convert Button -->
                  <button
                    type="button"
                    class="transliterate-convert-btn"
                    [class.translating]="isTranslating"
                    (click)="translateOrSwitchMessage()"
                    [disabled]="isTranslating"
                    [matTooltip]="isHindiMessageMode ? 'Translate English words to Devanagari Hindi' : 'Reset to English Invoice format'">
                    <mat-icon>{{ isTranslating ? 'hourglass_top' : 'translate' }}</mat-icon>
                    <span class="btn-text">{{ isTranslating ? 'Translating...' : (isHindiMessageMode ? 'Translate' : 'Eng Format') }}</span>
                  </button>

                  <button
                    type="button"
                    class="listen-speech-mini-btn"
                    [class.is-playing]="isPlayingAudio"
                    (click)="togglePlaySpeech()"
                    [matTooltip]="isPlayingAudio ? 'Stop Voice Playback' : 'Listen to message in Hindi voice'">
                    <mat-icon>{{ isPlayingAudio ? 'stop' : 'volume_up' }}</mat-icon>
                    <span>{{ isPlayingAudio ? 'Stop' : 'Listen' }}</span>
                  </button>
                  <button type="button" class="copy-text-btn" (click)="copyCurrentMessage()" matTooltip="Copy Message">
                    <mat-icon>content_copy</mat-icon> Copy
                  </button>
                </div>
              </div>
              <textarea
                class="wa-message-textarea"
                rows="8"
                [formControl]="messageControl"
                [appHindiTyping]="isHindiMessageMode"
                placeholder="Type your message here... (When HIN is active, type in Hinglish e.g. 'namaste' and press Space to auto-transliterate to 'नमस्ते')">
              </textarea>
              <div class="phone-meta-row">
                <div class="phone-info">
                  <mat-icon class="ph-icon">phone_android</mat-icon>
                  <span>Target Phone: <strong>{{ targetSingle.parentWhatsAppPhone || 'Phone Not Available' }}</strong></span>
                </div>
                @if (isHindiMessageMode) {
                  <span class="hindi-typing-status-pill" matTooltip="Type English/Hinglish words and press Space to convert into Devanagari script">
                    <span class="status-dot"></span>
                    <span>हिंदी टाइपिंग चालू (Hinglish ➔ देवनागरी on Space)</span>
                  </span>
                }
              </div>
            </div>
          </div>
        }

        <!-- ─── BULK MODE VIEW ─── -->
        @if (isBulkMode) {
          <div class="bulk-card-wrap" [formGroup]="bulkFilterForm">
            <!-- Dynamic Class / Section / Batch / Suspended Filter Deck ABOVE Search (Zero Hardcoding) -->
            <div class="bulk-cascade-filters">
              @if (hasSchoolModule && hasCoachingModule) {
                <mat-form-field appearance="outline" class="blk-field" subscriptSizing="dynamic">
                  <mat-label>Division Scope</mat-label>
                  <mat-select formControlName="academicScope">
                    <mat-option value="All">All Divisions (Hybrid)</mat-option>
                    <mat-option value="School">School Division</mat-option>
                    <mat-option value="Coaching">Coaching Division</mat-option>
                  </mat-select>
                </mat-form-field>
              }

              <mat-form-field appearance="outline" class="blk-field" subscriptSizing="dynamic">
                <mat-label>Academic Class</mat-label>
                <mat-select formControlName="classId">
                  <mat-option value="">All Classes</mat-option>
                  @for (cls of filteredBulkClasses; track cls.id) {
                    <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              @if (bulkFilterForm.get('academicScope')?.value !== 'Coaching') {
                <mat-form-field appearance="outline" class="blk-field" subscriptSizing="dynamic">
                  <mat-label>Section</mat-label>
                  <mat-select formControlName="sectionId" [disabled]="availableBulkSections.length === 0">
                    <mat-option value="">All Sections</mat-option>
                    @for (sec of availableBulkSections; track sec.id) {
                      <mat-option [value]="sec.id">{{ sec.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              }

              @if (hasCoachingModule && bulkFilterForm.get('academicScope')?.value !== 'School' && filteredBulkBatches.length > 0) {
                <mat-form-field appearance="outline" class="blk-field" subscriptSizing="dynamic">
                  <mat-label>Coaching Batch</mat-label>
                  <mat-select formControlName="batchId">
                    <mat-option value="">All Batches</mat-option>
                    @for (b of filteredBulkBatches; track b.id) {
                      <mat-option [value]="b.id">{{ b.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              }

              <mat-form-field appearance="outline" class="blk-field" subscriptSizing="dynamic">
                <mat-label>Student Status (Suspended)</mat-label>
                <mat-select formControlName="suspendedFilter">
                  <mat-option value="active">Active Students Only</mat-option>
                  <mat-option value="include">Include Suspended</mat-option>
                  <mat-option value="only">Only Suspended Students</mat-option>
                </mat-select>
              </mat-form-field>
            </div>

            <!-- Smart Search & Quick Option Toggles -->
            <div class="bulk-filter-toolbar">
              <div class="bulk-search-box">
                <mat-icon class="search-ic">search</mat-icon>
                <input
                  type="text"
                  formControlName="searchTerm"
                  placeholder="Search student, class, roll, invoice or phone..."
                  aria-label="Search defaulters" />
                @if (bulkFilterForm.get('searchTerm')?.value) {
                  <button type="button" class="clear-search-btn" (click)="clearBulkSearch()" aria-label="Clear search">
                    <mat-icon>close</mat-icon>
                  </button>
                }
              </div>

              <div class="bulk-toggles-strip">
                <mat-slide-toggle formControlName="hideSentToday" color="primary" class="pending-only-toggle">
                  <span class="toggle-txt">Pending Only ({{ studentList.length - sentTodayCount }})</span>
                </mat-slide-toggle>

                <mat-slide-toggle formControlName="onlyValidPhone" color="primary" class="pending-only-toggle">
                  <span class="toggle-txt">Valid WhatsApp Only</span>
                </mat-slide-toggle>

                @if (messageType === 'voice') {
                  <mat-checkbox formControlName="autoDownloadVoiceMp3" color="primary" matTooltip="Download MP3 note file on each manual Send">
                    <span class="toggle-txt">Auto MP3</span>
                  </mat-checkbox>
                }
              </div>
            </div>

            <div class="smooth-loader-slot">
              @if (loadingBulkDefaulters) {
                <mat-progress-bar mode="indeterminate" color="primary" class="group-loader-bar"></mat-progress-bar>
              }
            </div>

            <!-- Summary Action Bar (Counts & Clear Only — Select-All Checkbox moved to Grid Header) -->
            <div class="bulk-summary-bar">
              <div class="select-all-box">
                <span class="counter-badge">
                  {{ selectedCount }} Selected (Across Classes)
                </span>
                <span class="filtered-badge">{{ filteredStudentList.length }} Shown</span>
                @if (selectedCount > 0) {
                  <button type="button" class="clear-sel-pill" (click)="clearAllBulkSelections()" matTooltip="Clear all selected students">
                    <mat-icon>close</mat-icon> Clear ({{ selectedCount }})
                  </button>
                }
              </div>
              <div class="total-due-chip">
                <span>Selected Dues:</span>
                <strong>₹{{ selectedTotalDue | number:'1.0-0' }}</strong>
              </div>
            </div>

            <!-- Message Template Notice -->
            <div class="template-notice">
              <mat-icon>info</mat-icon>
              <span>
                {{ messageType === 'invoice' ? 'Invoices format: औपचारिक इनवॉइस नंबर, बकाया राशि और ड्यू डेट शामिल रहेगा।' : (messageType === 'normal' ? 'Normal format: विनम्र स्मरण संदेश व समय पर फीस जमा करने का अनुरोध रहेगा।' : 'Voice format: अभिभावक को हिंदी में वॉयस स्मरण संदेश व नियत देय तिथि के साथ आधिकारिक विवरण भेजा जाएगा।') }}
              </span>
            </div>

            <!-- Students Scrollable Table List -->
            <div class="bulk-list-container" [class.is-refreshing]="loadingBulkDefaulters">
              <table class="bulk-table">
                <thead>
                  <tr>
                    <th class="cb-th">
                      <mat-checkbox
                        [checked]="isAllSelected"
                        [indeterminate]="isPartiallySelected"
                        (change)="toggleSelectAll($event.checked)"
                        matTooltip="Select or deselect all students in current view">
                      </mat-checkbox>
                    </th>
                    <th>Student Details</th>
                    <th>Invoice</th>
                    <th class="text-right">Dues</th>
                    <th>Parent Phone</th>
                    <th class="text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of filteredStudentList; track (s.studentId || s.invoiceNumber || s.studentName)) {
                    @let invParts = splitInvoiceParts(s.invoiceNumber);
                    @let validPhone = hasValidWhatsAppPhone(s.parentWhatsAppPhone);
                    <tr [class.selected-row]="isBulkStudentSelected(s)" [class.dispatched-row]="s.dispatched || s.alreadyRemindedToday">
                      <td class="cb-td">
                        <mat-checkbox
                          [checked]="isBulkStudentSelected(s)"
                          (change)="toggleBulkStudent(s, $event.checked)"></mat-checkbox>
                      </td>
                      <td class="stu-col">
                        <div class="stu-info-flex">
                          <div class="stu-name-row">
                            <strong class="stu-name">{{ s.studentName }}</strong>
                            @if (hasSchoolModule && hasCoachingModule) {
                              <span class="admission-scope-badge" [ngClass]="getScopeBadgeClass(s)">
                                {{ getScopeBadgeLabel(s) }}
                              </span>
                            }
                            @if (s.isSuspended) {
                              <span class="suspended-badge" matTooltip="Suspended Student">
                                Suspended
                              </span>
                            }
                            @if (isSibling(s)) {
                              <span class="sibling-badge" matTooltip="Shares phone with sibling in list">
                                <mat-icon>people</mat-icon> Sibling
                              </span>
                            }
                          </div>
                          <small class="stu-roll">Roll: {{ s.rollNumber || 'N/A' }} • {{ cleanClassLabel(s.className) || 'General' }}</small>
                          @if (s.alreadyRemindedToday || s.dispatched) {
                            <span class="already-today-tag">
                              <mat-icon>done_all</mat-icon> Sent Today
                            </span>
                          }
                        </div>
                      </td>
                      <td class="inv-col">
                        <div class="inv-stack">
                          <span class="inv-tag">#{{ invParts.main }}</span>
                          @if (invParts.extra) {
                            <span class="inv-extra-chip">{{ invParts.extra }}</span>
                          }
                        </div>
                      </td>
                      <td class="due-col text-right">
                        <div class="due-col-stack">
                          <span class="due-text">₹{{ s.dueAmount | number:'1.0-0' }}</span>
                          @if ((s.paidAmount || 0) > 0 && (s.dueAmount || 0) > 0) {
                            <span class="partial-paid-badge" [matTooltip]="'Total: ₹' + (s.totalAmount || (s.paidAmount! + s.dueAmount)) + ' | Paid: ₹' + s.paidAmount">
                              Partial • Paid ₹{{ s.paidAmount | number:'1.0-0' }}
                            </span>
                          }
                        </div>
                      </td>
                      <td class="phone-col">
                        @if (validPhone) {
                          <span class="phone-tag">
                            <mat-icon>chat</mat-icon>
                            {{ s.parentWhatsAppPhone }}
                          </span>
                        } @else if (s.parentWhatsAppPhone) {
                          <span class="invalid-phone-tag" matTooltip="Phone number must be at least 10 digits for WhatsApp">
                            <mat-icon>warning</mat-icon>
                            {{ s.parentWhatsAppPhone }} (Invalid)
                          </span>
                        } @else {
                          <span class="no-phone-tag">No Phone</span>
                        }
                      </td>
                      <td class="action-col text-center">
                        <button
                          type="button"
                          class="dispatch-wa-btn"
                          (click)="sendSingleFromBulk(s)"
                          [disabled]="!validPhone"
                          [matTooltip]="!validPhone ? 'Valid 10-digit WhatsApp number required' : ((s.alreadyRemindedToday || s.dispatched) ? 'Re-send WhatsApp reminder' : 'Send WhatsApp reminder')"
                          matButton="filled">
                          <mat-icon>{{ (s.alreadyRemindedToday || s.dispatched) ? 'done_all' : 'chat' }}</mat-icon>
                          <span>{{ (s.alreadyRemindedToday || s.dispatched) ? 'Re-send' : 'Send' }}</span>
                        </button>
                      </td>
                    </tr>
                  }
                  @if (!loadingBulkDefaulters && filteredStudentList.length === 0) {
                    <tr>
                      <td colspan="6" class="bulk-empty-filter-cell">
                        No students match your current filter.
                        <button type="button" class="bulk-clear-inline-btn" (click)="clearBulkFilters()">Reset Filters</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
        } <!-- End !isGroupDispatchMode -->

        <!-- ─── CLASS GROUP MESSAGE MODE (MANUAL) ─── -->
        @if (isGroupDispatchMode) {
          <div class="group-dispatch-wrap" [formGroup]="groupForm">
            <!-- Step 1: Class / Batch / Scope Filters -->
            <div class="group-filter-deck">
              <div class="group-filter-row">
                <mat-form-field appearance="outline" class="grp-field grp-class-field" subscriptSizing="dynamic">
                  <mat-label>Academic Class</mat-label>
                  <mat-select formControlName="classId">
                    <mat-option value="">All Classes</mat-option>
                    @for (cls of filteredGroupClasses; track cls.id) {
                      <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>

                @if (groupForm.get('academicScope')?.value !== 'Coaching') {
                  <mat-form-field appearance="outline" class="grp-field" subscriptSizing="dynamic">
                    <mat-label>Section</mat-label>
                    <mat-select formControlName="sectionId" [disabled]="availableGroupSections.length === 0">
                      <mat-option value="">All Sections</mat-option>
                      @for (sec of availableGroupSections; track sec.id) {
                        <mat-option [value]="sec.id">{{ sec.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }

                <mat-form-field appearance="outline" class="grp-field grp-search-field" subscriptSizing="dynamic">
                  <mat-label>Search Student (Name, Roll, Phone)</mat-label>
                  <mat-icon matPrefix color="primary">search</mat-icon>
                  <input matInput formControlName="searchTerm" placeholder="Type name, roll no or phone..." />
                  @if (groupForm.get('searchTerm')?.value) {
                    <button type="button" mat-icon-button matSuffix (click)="clearGroupSearch()" aria-label="Clear search">
                      <mat-icon>close</mat-icon>
                    </button>
                  }
                </mat-form-field>

                @if (hasSchoolModule && hasCoachingModule) {
                  <mat-form-field appearance="outline" class="grp-field grp-scope-field" subscriptSizing="dynamic">
                    <mat-label>Division Scope</mat-label>
                    <mat-select formControlName="academicScope">
                      <mat-option value="All">All Divisions (Hybrid)</mat-option>
                      <mat-option value="School">School Division</mat-option>
                      <mat-option value="Coaching">Coaching Division</mat-option>
                    </mat-select>
                  </mat-form-field>
                }

                @if (hasCoachingModule && groupForm.get('academicScope')?.value !== 'School' && filteredGroupBatches.length > 0) {
                  <mat-form-field appearance="outline" class="grp-field grp-batch-field" subscriptSizing="dynamic">
                    <mat-label>Coaching Batch</mat-label>
                    <mat-select formControlName="batchId">
                      <mat-option value="">All Batches</mat-option>
                      @for (b of filteredGroupBatches; track b.id) {
                        <mat-option [value]="b.id">{{ b.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }

                <mat-form-field appearance="outline" class="grp-field" subscriptSizing="dynamic">
                  <mat-label>Student Status (Suspended)</mat-label>
                  <mat-select formControlName="suspendedFilter">
                    <mat-option value="active">Active Students Only</mat-option>
                    <mat-option value="include">Include Suspended</mat-option>
                    <mat-option value="only">Only Suspended Students</mat-option>
                  </mat-select>
                </mat-form-field>
              </div>

              <div class="group-options-strip">
                <mat-slide-toggle formControlName="showAmount" color="primary">
                  <span class="opt-toggle-text">Show Exact Dues (₹) in Group</span>
                </mat-slide-toggle>

                <mat-slide-toggle formControlName="onlyOverdue" color="warn">
                  <span class="opt-toggle-text">Only Overdue Dues</span>
                </mat-slide-toggle>

                <div class="group-summary-badge">
                  <span>Selected: <strong>{{ selectedGroupCount }} / {{ groupStudents.length }}</strong></span>
                  @if (groupForm.get('showAmount')?.value) {
                    <span class="grp-tot-due">• Total: <strong>₹{{ selectedGroupTotalDue | number:'1.0-0' }}</strong></span>
                  }
                </div>
              </div>
            </div>

            <!-- Step 2: Fixed-Geometry Roster Container (Zero Height Jump on Filter/Search/Load) -->
            <div class="group-roster-shell">
              <div class="smooth-loader-slot">
                @if (loadingGroupDues) {
                  <mat-progress-bar mode="indeterminate" color="primary" class="group-loader-bar"></mat-progress-bar>
                }
              </div>

              @if (groupStudents.length === 0 && !loadingGroupDues) {
                <div class="group-empty-state">
                  <mat-icon>check_circle_outline</mat-icon>
                  <div>
                    <strong>No pending dues found for this class/filter.</strong>
                    <p>Try selecting another class or disabling "Only Overdue Dues".</p>
                  </div>
                </div>
              } @else {
                <div class="group-roster-card" [class.is-refreshing]="loadingGroupDues">
                  <div class="table-responsive group-table-scroll">
                    <table class="group-dues-table">
                      <thead>
                        <tr>
                          <th class="cb-col">
                            <mat-checkbox
                              [checked]="isAllGroupSelected"
                              [indeterminate]="isPartiallyGroupSelected"
                              (change)="toggleSelectAllGroup($event.checked)">
                            </mat-checkbox>
                          </th>
                          <th>Student (Roll No)</th>
                          <th>Pending Months</th>
                          <th class="text-right">Total Dues (₹)</th>
                          <th class="text-center">Personal Send</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (st of filteredGroupStudents; track st.studentId) {
                          <tr [class.unchecked-row]="!groupSelectedIds.has(st.studentId)" [class.personal-sent-row]="groupPersonalSentIds.has(st.studentId)">
                            <td class="cb-col">
                              <mat-checkbox
                                [checked]="groupSelectedIds.has(st.studentId)"
                                (change)="toggleGroupStudent(st.studentId, $event.checked)">
                              </mat-checkbox>
                            </td>
                            <td>
                              <div class="gst-name-wrap">
                                <div class="gst-name-line">
                                  <strong>{{ st.studentName }}</strong>
                                  @if (st.isSuspended) {
                                    <span class="suspended-badge">Suspended</span>
                                  }
                                </div>
                                <span class="gst-meta">Roll: {{ st.rollNumber || 'N/A' }}{{ st.className ? (' • ' + cleanClassLabel(st.className)) : '' }}</span>
                              </div>
                            </td>
                            <td>
                              <span class="gst-period-chip">
                                {{ st.periodLabelEn || 'Pending' }} ({{ st.unpaidInvoicesCount }} {{ st.unpaidInvoicesCount > 1 ? 'Bills' : 'Bill' }})
                              </span>
                            </td>
                            <td class="text-right">
                              <strong class="gst-due-amt">₹{{ st.totalDue | number:'1.0-0' }}</strong>
                            </td>
                            <td class="text-center">
                              @if (hasValidWhatsAppPhone(st.parentWhatsAppPhone)) {
                                <button
                                  type="button"
                                  class="grp-personal-send-btn"
                                  [class.is-sent]="groupPersonalSentIds.has(st.studentId)"
                                  (click)="sendPersonalFromGroup(st)"
                                  [matTooltip]="'Send personal Total Dues (₹' + (st.totalDue | number:'1.0-0') + ') directly to ' + (st.parentName || 'Parent') + ' (' + st.parentWhatsAppPhone + ')'">
                                  <mat-icon>{{ groupPersonalSentIds.has(st.studentId) ? 'done_all' : 'chat' }}</mat-icon>
                                  <span>{{ groupPersonalSentIds.has(st.studentId) ? 'Sent ✓' : 'Send' }}</span>
                                </button>
                              } @else if (st.parentWhatsAppPhone) {
                                <span class="grp-no-phone" matTooltip="Invalid WhatsApp phone (<10 digits)">Invalid ({{ st.parentWhatsAppPhone }})</span>
                              } @else {
                                <span class="grp-no-phone">No Phone</span>
                              }
                            </td>
                          </tr>
                        }
                        @if (!loadingGroupDues && filteredGroupStudents.length === 0) {
                          <tr>
                            <td colspan="5" class="grp-empty-filter-cell">
                              No students match "<strong>{{ groupForm.get('searchTerm')?.value }}</strong>".
                              <button type="button" class="grp-clear-inline-btn" (click)="clearGroupSearch()">Clear Search</button>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            </div>

            <!-- Step 3: Ready-to-Share WhatsApp Group Message Preview (Editable) -->
            <div class="wa-preview-box group-preview-box">
              <div class="wa-preview-header">
                <div class="wa-brand">
                  <mat-icon style="color: #25d366;">groups</mat-icon>
                  <span>Class Group Message Preview (Editable)</span>
                </div>
                <div class="header-action-tools">
                  <div class="lang-toggle-pill" [class.is-hindi]="groupForm.get('lang')?.value === 'hi'" role="group" aria-label="Group Message Language">
                    <button
                      type="button"
                      class="lang-pill-btn lang-eng"
                      [class.active]="groupForm.get('lang')?.value === 'en'"
                      (click)="groupForm.patchValue({ lang: 'en' })">
                      ENG
                    </button>
                    <button
                      type="button"
                      class="lang-pill-btn lang-hin"
                      [class.active]="groupForm.get('lang')?.value === 'hi'"
                      (click)="groupForm.patchValue({ lang: 'hi' })">
                      <span>🇮🇳 HIN</span>
                    </button>
                  </div>
                  <button type="button" class="copy-text-btn" (click)="copyGroupMessage()" [disabled]="selectedGroupCount === 0" matTooltip="Copy Group Message">
                    <mat-icon>content_copy</mat-icon> Copy
                  </button>
                </div>
              </div>
              <textarea
                class="wa-message-textarea"
                rows="6"
                formControlName="messageText"
                placeholder="Select a class to generate the consolidated WhatsApp group message...">
              </textarea>
            </div>
          </div>
        }
      </div>

      <!-- Inline Status / API Confirmation Banner (No Nested Popups) -->
      @if (!isGroupDispatchMode && isBulkMode && bulkApiBanner) {
        <div class="inline-api-banner" [ngClass]="'banner-' + bulkApiBanner.tone">
          <div class="banner-msg">
            <mat-icon>{{ bulkApiBanner.tone === 'success' ? 'check_circle' : (bulkApiBanner.tone === 'warning' ? 'warning' : 'bolt') }}</mat-icon>
            <span>{{ bulkApiBanner.text }}</span>
          </div>
          <div class="banner-actions">
            @if (bulkApiBanner.tone === 'confirm') {
              <button type="button" class="banner-confirm-btn" (click)="executeBulkSendViaOfficialApi()" [disabled]="sendingOfficialBulkApi">
                {{ sendingOfficialBulkApi ? 'Sending...' : 'Confirm & Send' }}
              </button>
              <button type="button" class="banner-dismiss-btn" (click)="bulkApiBanner = null">Cancel</button>
            } @else {
              <button type="button" class="banner-dismiss-btn" (click)="bulkApiBanner = null" aria-label="Dismiss">OK</button>
            }
          </div>
        </div>
      }

      <!-- Dialog Footer Actions -->
      <div class="modal-footer">
        @if (!isGroupDispatchMode && isBulkMode) {
          <div class="footer-meta-hint">
            <mat-icon>verified_user</mat-icon>
            <span>
              <strong>{{ selectedWithPhoneCount }}</strong> ready with valid WhatsApp
              @if (selectedInvalidPhoneCount > 0) {
                <span class="invalid-skip-note">({{ selectedInvalidPhoneCount }} missing/invalid skipped)</span>
              }
            </span>
          </div>
        }

        <div class="footer-btn-group">
          <button type="button" class="cancel-btn" (click)="dialogRef.close()" matButton="outlined">
            Close
          </button>

          @if (!isGroupDispatchMode && !isBulkMode && targetSingle) {
            <button
              type="button"
              class="open-wa-btn"
              (click)="dispatchSingleWhatsApp(targetSingle)"
              [disabled]="!hasValidWhatsAppPhone(targetSingle.parentWhatsAppPhone)"
              matTooltip="Launch WhatsApp Web or Desktop App"
              matButton="filled">
              <mat-icon>chat</mat-icon>
              <span>Open in WhatsApp</span>
            </button>
          }

          @if (!isGroupDispatchMode && isBulkMode) {
            @if (hasMetaWabaConfigured) {
              <button
                type="button"
                class="api-bulk-btn"
                (click)="bulkSendViaOfficialApi()"
                [disabled]="selectedWithPhoneCount === 0 || sendingOfficialBulkApi || loadingBulkDefaulters"
                matTooltip="Send official automated WhatsApp template to all selected parents at once"
                matButton="filled">
                <mat-icon>{{ sendingOfficialBulkApi ? 'hourglass_top' : 'bolt' }}</mat-icon>
                <span>{{ sendingOfficialBulkApi ? 'Sending API Batch...' : ('Send All via API (' + selectedWithPhoneCount + ')') }}</span>
              </button>
            }
            <button
              type="button"
              class="open-wa-btn"
              (click)="dispatchFirstSelected()"
              [disabled]="selectedWithPhoneCount === 0 || sendingOfficialBulkApi || loadingBulkDefaulters"
              matTooltip="Open next selected student manually in WhatsApp (1-by-1 queue)"
              matButton="filled">
              <mat-icon>send</mat-icon>
              <span>Next Manual ({{ selectedWithPhoneCount }})</span>
            </button>
          }

          @if (isGroupDispatchMode) {
            <button
              type="button"
              class="copy-footer-btn"
              (click)="copyGroupMessage()"
              [disabled]="selectedGroupCount === 0"
              matButton="outlined">
              <mat-icon>content_copy</mat-icon>
              <span>Copy Group Message</span>
            </button>
            <button
              type="button"
              class="open-wa-btn"
              (click)="shareGroupOnWhatsApp()"
              [disabled]="selectedGroupCount === 0 || !groupForm.get('messageText')?.value?.trim()"
              matTooltip="Opens WhatsApp where you can pick your Class Group and hit Send"
              matButton="filled">
              <mat-icon>groups</mat-icon>
              <span>Choose Group &amp; Send ({{ selectedGroupCount }})</span>
            </button>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .dispatch-dialog-wrap {
      display: flex;
      flex-direction: column;
      width: 100%;
      max-width: 100%;
      max-height: 92vh;
      min-width: 0;
      background: #ffffff;
      border-radius: inherit;
      overflow: hidden;
      box-sizing: border-box;

      &.is-fixed-shell {
        height: min(90vh, 780px);

        @media (max-width: 640px) {
          height: 95vh;
        }
      }
    }

    /* Strict AGENTS.md Header */
    .modal-header {
      flex-shrink: 0;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;

      .header-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;

        .header-icon-box {
          background: #2563eb;
          color: #ffffff;
          border-radius: 10px;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          mat-icon {
            font-size: 22px;
            width: 22px;
            height: 22px;
          }
        }

        .modal-title {
          margin: 0;
          font-size: 1.12rem;
          font-weight: 700;
          color: #1e3a8a;
          line-height: 1.25;
        }

        .modal-subtitle {
          margin: 2px 0 0;
          font-size: 0.8rem;
          color: #3b82f6;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
      }

      .close-btn {
        color: #64748b;
        flex-shrink: 0;
        width: 36px;
        height: 36px;
        min-width: 36px;
        min-height: 36px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background: rgba(148, 163, 184, 0.2);
        border: none;
        cursor: pointer;
        transition: all 0.2s ease;

        &:hover {
          color: #1e293b;
          background: rgba(148, 163, 184, 0.35);
        }

        mat-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
          width: 20px;
          height: 20px;
          line-height: 20px;
          margin: 0;
        }
      }
    }

    .modal-body {
      flex: 1 1 auto;
      min-height: 0;
      padding: 14px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
      box-sizing: border-box;

      &.is-bulk-body {
        overflow-y: hidden;

        .bulk-card-wrap {
          flex: 1 1 auto;
          min-height: 0;
        }

        .bulk-list-container {
          flex: 1 1 auto;
          min-height: 180px;
          max-height: none;
          transition: opacity 0.16s ease;

          &.is-refreshing {
            opacity: 0.58;
            pointer-events: none;
          }
        }

        @media (max-width: 640px), (max-height: 560px) {
          overflow-y: auto;

          .bulk-card-wrap {
            flex: none;
          }

          .bulk-list-container {
            flex: none;
            height: 280px;
            max-height: 280px;
          }
        }
      }

      &.is-group-body {
        overflow-y: hidden;

        .group-dispatch-wrap {
          flex: 1 1 auto;
          min-height: 0;
          height: 100%;
        }

        @media (max-width: 640px), (max-height: 560px) {
          overflow-y: auto;

          .group-dispatch-wrap {
            height: auto;
            flex: none;
          }

          .group-roster-shell {
            flex: none;
            height: 200px;
            min-height: 200px;
          }
        }
      }

      .smooth-loader-slot {
        height: 3px;
        min-height: 3px;
        width: 100%;
        flex-shrink: 0;
        overflow: hidden;
        border-radius: 3px;
        background: transparent;
      }

      &::-webkit-scrollbar { width: 5px; }
      &::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 6px; }
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 #f8fafc;
    }

    /* Agentic AI Message Type Selector */
    .msg-type-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .msg-type-header {
        display: flex;
        align-items: center;
        gap: 6px;
        color: #1e3a8a;
        font-size: 0.82rem;
        font-weight: 700;

        .ai-spark-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
          color: #2563eb;
        }
      }

      .type-pill-group {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 10px;

        @media (max-width: 600px) {
          grid-template-columns: 1fr;
        }
      }

      .type-pill-btn {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 8px;
        cursor: pointer;
        text-align: left;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          color: #64748b;
          font-size: 20px;
          width: 20px;
          height: 20px;
          flex-shrink: 0;
        }

        .type-text {
          display: flex;
          flex-direction: column;
          min-width: 0;

          .title {
            font-size: 0.85rem;
            font-weight: 700;
            color: #1e293b;
          }

          .sub {
            font-size: 0.72rem;
            color: #64748b;
          }
        }

        &:hover {
          border-color: #93c5fd;
          background: #eff6ff;
        }

        &.active {
          border-color: #2563eb;
          background: #eff6ff;
          box-shadow: 0 0 0 1px #2563eb;

          mat-icon {
            color: #2563eb;
          }

          .type-text .title {
            color: #1d4ed8;
          }
        }
      }
    }

    /* Single Mode Wrap */
    .single-card-wrap {
      display: flex;
      flex-direction: column;
      gap: 12px;

      .student-meta-banner {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 12px 16px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
        flex-wrap: wrap;
        gap: 14px;

        .stu-badge {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 240px;
          flex: 1 1 auto;

          .avatar {
            width: 44px;
            height: 44px;
            border-radius: 10px;
            background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
            color: #ffffff;
            font-weight: 800;
            font-size: 1.15rem;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
            flex-shrink: 0;
          }

          .stu-details {
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 0;

            .stu-name-row {
              display: flex;
              align-items: center;
              gap: 8px;
              flex-wrap: wrap;

              .name {
                margin: 0;
                font-size: 1.05rem;
                font-weight: 700;
                color: #0f172a;
                text-transform: capitalize;
              }
            }

            .stu-tags-row {
              display: flex;
              align-items: center;
              gap: 6px;
              flex-wrap: wrap;

              .meta-tag {
                display: inline-flex;
                align-items: center;
                gap: 3px;
                font-size: 0.72rem;
                color: #475569;
                background: #f1f5f9;
                border: 1px solid #e2e8f0;
                padding: 1px 6px;
                border-radius: 4px;
                font-weight: 500;

                mat-icon {
                  font-size: 13px;
                  width: 13px;
                  height: 13px;
                  color: #64748b;
                }
              }
            }
          }
        }

        .due-card-pod {
          background: #fef2f2;
          border: 1.5px solid #fecaca;
          border-radius: 10px;
          padding: 8px 14px;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          min-width: 130px;
          box-shadow: 0 1px 2px rgba(239, 68, 68, 0.06);

          .due-pod-top {
            display: flex;
            align-items: center;
            gap: 4px;

            .due-pod-icon {
              font-size: 15px;
              width: 15px;
              height: 15px;
              color: #dc2626;
            }

            .due-label {
              font-size: 0.72rem;
              font-weight: 700;
              color: #991b1b;
              text-transform: uppercase;
              letter-spacing: 0.03em;
            }
          }

          .due-amount-display {
            font-size: 1.25rem;
            font-weight: 800;
            color: #b91c1c;
            line-height: 1.2;
            margin-top: 2px;
          }

          .partial-tag {
            font-size: 0.64rem;
            font-weight: 700;
            color: #b45309;
            background: #fef3c7;
            padding: 1px 5px;
            border-radius: 3px;
            margin-top: 3px;
          }

          &.is-paid {
            background: #f0fdf4;
            border-color: #bbf7d0;

            .due-pod-icon { color: #16a34a; }
            .due-label { color: #166534; }
            .due-amount-display { color: #15803d; }
          }
        }
      }

      /* Smart AI Voice Card */
      .voice-audio-card.smart-voice-card {
        background: linear-gradient(135deg, #f0fdf4 0%, #eff6ff 60%, #faf5ff 100%);
        border: 1.5px solid #bfdbfe;
        border-radius: 12px;
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.06);

        .voice-top-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;

          .voice-talent-wrap {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;

            .section-label {
              font-size: 0.8rem;
              font-weight: 700;
              color: #1e3a8a;
            }

            .talent-pill-group {
              display: flex;
              align-items: center;
              gap: 8px;

              .talent-btn {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                border-radius: 8px;
                padding: 5px 12px;
                cursor: pointer;
                transition: all 0.2s ease;
                text-align: left;

                .talent-avatar {
                  font-size: 1.1rem;
                  line-height: 1;
                }

                .talent-info {
                  display: flex;
                  flex-direction: column;

                  .t-name {
                    font-size: 0.82rem;
                    font-weight: 700;
                    color: #1e293b;
                  }

                  .t-desc {
                    font-size: 0.65rem;
                    color: #64748b;
                  }
                }

                &:hover {
                  background: #f8fafc;
                  border-color: #93c5fd;
                }

                &.active {
                  background: #eff6ff;
                  border-color: #2563eb;
                  box-shadow: 0 0 0 1px #2563eb;

                  .talent-info .t-name {
                    color: #1d4ed8;
                  }
                }
              }
            }
          }

          .voice-meta-tools {
            display: flex;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;

            .speed-toggle-wrap {
              display: flex;
              align-items: center;
              gap: 4px;
              background: #ffffff;
              border: 1px solid #cbd5e1;
              padding: 2px 6px;
              border-radius: 6px;

              .tool-label {
                font-size: 0.7rem;
                font-weight: 700;
                color: #64748b;
                margin-right: 2px;
              }

              .speed-btn {
                background: transparent;
                border: none;
                padding: 2px 6px;
                font-size: 0.72rem;
                font-weight: 700;
                color: #475569;
                border-radius: 4px;
                cursor: pointer;
                transition: all 0.15s ease;

                &:hover { background: #f1f5f9; }

                &.active {
                  background: #2563eb;
                  color: #ffffff;
                }
              }
            }

            .lang-toggle-wrap {
              display: flex;
              align-items: center;
              gap: 4px;
              background: #ffffff;
              border: 1px solid #cbd5e1;
              padding: 2px 6px;
              border-radius: 6px;

              .tool-label {
                font-size: 0.7rem;
                font-weight: 700;
                color: #64748b;
                margin-right: 2px;
              }

              .lang-btn {
                background: transparent;
                border: none;
                padding: 2px 8px;
                font-size: 0.72rem;
                font-weight: 700;
                color: #475569;
                border-radius: 4px;
                cursor: pointer;
                transition: all 0.15s ease;
                letter-spacing: 0.03em;

                &:hover { background: #f1f5f9; }

                &.active {
                  background: #7c3aed;
                  color: #ffffff;
                }
              }
            }

            .audio-wave-badge {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              background: #ffffff;
              border: 1px solid #cbd5e1;
              padding: 4px 10px;
              border-radius: 6px;

              .equalizer-bars {
                display: inline-flex;
                align-items: flex-end;
                gap: 2px;
                height: 14px;

                .bar {
                  width: 3px;
                  background: #16a34a;
                  border-radius: 2px;
                  height: 4px;
                  transition: height 0.2s ease;
                }

                &.animating {
                  .bar-1 { animation: eqAnim 0.6s ease-in-out infinite alternate; }
                  .bar-2 { animation: eqAnim 0.8s ease-in-out infinite alternate 0.2s; }
                  .bar-3 { animation: eqAnim 0.5s ease-in-out infinite alternate 0.4s; }
                  .bar-4 { animation: eqAnim 0.7s ease-in-out infinite alternate 0.1s; }
                  .bar-5 { animation: eqAnim 0.9s ease-in-out infinite alternate 0.3s; }
                }
              }

              .wave-status-text {
                font-size: 0.72rem;
                font-weight: 600;
                color: #475569;
              }

              &.is-playing {
                border-color: #16a34a;
                background: #f0fdf4;

                .wave-status-text {
                  color: #15803d;
                  font-weight: 700;
                }
              }
            }
          }
        }

        .voice-smart-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;

          .main-voice-play-btn {
            height: 38px;
            padding: 0 16px;
            background: #16a34a;
            color: #ffffff;
            border: none;
            border-radius: 8px;
            font-size: 0.82rem;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            gap: 7px;
            cursor: pointer;
            box-shadow: 0 2px 6px rgba(22, 163, 74, 0.3);
            transition: all 0.2s ease;

            mat-icon { font-size: 20px; width: 20px; height: 20px; }

            &:hover {
              background: #15803d;
              transform: translateY(-1px);
              box-shadow: 0 4px 10px rgba(22, 163, 74, 0.35);
            }

            &.playing {
              background: #dc2626;
              box-shadow: 0 2px 6px rgba(220, 38, 38, 0.35);
              &:hover { background: #b91c1c; }
            }
          }

          .main-voice-download-btn {
            height: 38px;
            padding: 0 14px;
            background: #ffffff;
            color: #0369a1;
            border: 1.5px solid #7dd3fc;
            border-radius: 8px;
            font-size: 0.78rem;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            transition: all 0.2s ease;

            mat-icon { font-size: 18px; width: 18px; height: 18px; color: #0284c7; }

            &:hover:not(:disabled) {
              background: #f0f9ff;
              border-color: #38bdf8;
              transform: translateY(-1px);
            }

            &:disabled {
              opacity: 0.6;
              cursor: not-allowed;
            }
          }

          .pronounce-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: #f8fafc;
            border: 1px dashed #cbd5e1;
            padding: 6px 10px;
            border-radius: 6px;
            font-size: 0.72rem;
            color: #475569;
            margin-left: auto;

            mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
            strong { color: #1e3a8a; }
          }
        }

        .voice-hint-tip {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.72rem;
          color: #0369a1;
          background: rgba(224, 242, 254, 0.6);
          border: 1px solid #bae6fd;
          padding: 6px 10px;
          border-radius: 6px;
          line-height: 1.35;

          .hint-icon { font-size: 15px; width: 15px; height: 15px; color: #0284c7; flex-shrink: 0; }
        }
      }

      @keyframes eqAnim {
        0% { height: 3px; opacity: 0.5; }
        100% { height: 14px; opacity: 1; }
      }
    }

    /* Shared WhatsApp Message Preview Box (used in both Individual & Class Group modes) */
    .wa-preview-box {
      width: 100%;
      box-sizing: border-box;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .wa-preview-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;

          .wa-brand {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 0.82rem;
            font-weight: 700;
            color: #15803d;
          }

          .header-action-tools {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;

            .lang-toggle-pill {
              display: inline-flex;
              align-items: center;
              background: #f1f5f9;
              border: 1px solid #cbd5e1;
              border-radius: 20px;
              padding: 2px;
              gap: 2px;
              box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.05);

              &.is-hindi {
                background: #f0fdf4;
                border-color: #86efac;
              }

              .lang-pill-btn {
                background: transparent;
                border: none;
                border-radius: 16px;
                padding: 3px 8px;
                font-size: 0.72rem;
                font-weight: 700;
                color: #64748b;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 4px;
                transition: all 0.18s ease;
                line-height: 1.2;

                &:hover {
                  color: #1e293b;
                }

                &.active {
                  background: #ffffff;
                  color: #1e293b;
                  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);

                  &.lang-hin {
                    background: #16a34a;
                    color: #ffffff;
                    box-shadow: 0 2px 4px rgba(22, 163, 74, 0.25);
                  }

                  &.lang-eng {
                    background: #2563eb;
                    color: #ffffff;
                    box-shadow: 0 2px 4px rgba(37, 99, 235, 0.25);
                  }
                }

                .active-dot {
                  width: 5px;
                  height: 5px;
                  border-radius: 50%;
                  background: #ffffff;
                }
              }
            }

            .transliterate-convert-btn {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              padding: 4px 8px;
              font-size: 0.72rem;
              font-weight: 600;
              color: #7c3aed;
              background: #f5f3ff;
              border: 1px solid #ddd6fe;
              border-radius: 6px;
              cursor: pointer;
              transition: all 0.15s ease;
              white-space: nowrap;

              mat-icon { font-size: 14px; width: 14px; height: 14px; }

              &:hover:not(:disabled) {
                background: #ede9fe;
                border-color: #c4b5fd;
              }

              &.translating {
                background: #fdf2f8;
                color: #db2777;
                border-color: #fbcfe8;
              }

              &:disabled {
                opacity: 0.6;
                cursor: not-allowed;
              }
            }

            .listen-speech-mini-btn {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              padding: 4px 8px;
              font-size: 0.72rem;
              font-weight: 600;
              color: #2563eb;
              background: #eff6ff;
              border: 1px solid #bfdbfe;
              border-radius: 6px;
              cursor: pointer;
              transition: all 0.15s ease;

              mat-icon { font-size: 14px; width: 14px; height: 14px; }

              &:hover {
                background: #dbeafe;
              }

              &.is-playing {
                background: #fee2e2;
                color: #dc2626;
                border-color: #fca5a5;
              }
            }

            .copy-text-btn {
              border: 1px solid #cbd5e1;
              background: #f8fafc;
              border-radius: 6px;
              padding: 3px 8px;
              font-size: 0.72rem;
              font-weight: 600;
              color: #475569;
              cursor: pointer;
              display: inline-flex;
              align-items: center;
              gap: 4px;

              mat-icon { font-size: 14px; width: 14px; height: 14px; }
              &:hover { background: #eff6ff; color: #1d4ed8; }
            }
          }
        }

        .wa-message-textarea {
          width: 100%;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 10px;
          font-family: inherit;
          font-size: 0.85rem;
          color: #0f172a;
          line-height: 1.45;
          resize: vertical;
          box-sizing: border-box;
          background: #fdfdfd;

          &:focus {
            outline: none;
            border-color: #2563eb;
            box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
          }
        }

        .phone-meta-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
          font-size: 0.8rem;
          color: #475569;
          padding-top: 2px;

          .phone-info {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            .ph-icon { font-size: 16px; width: 16px; height: 16px; color: #16a34a; }
          }

            .hindi-typing-status-pill {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 2px 8px;
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            border-radius: 12px;
            font-size: 0.7rem;
            font-weight: 600;
            color: #166534;

            .status-dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
              background: #16a34a;
              box-shadow: 0 0 4px #86efac;
            }
          }
        }
      }

    /* Bulk Mode Wrap */
    .bulk-card-wrap {
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      min-width: 0;

      .bulk-cascade-filters {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 10px;
        background: #f8fafc;
        border: 1px solid #dbeafe;
        border-radius: 10px;
        padding: 10px 12px;

        .blk-field {
          width: 100%;
          min-width: 0;
          --mat-form-field-container-height: 42px;
          --mat-form-field-container-vertical-padding: 9px;
        }
      }

      .bulk-filter-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;

        .bulk-toggles-strip {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .bulk-search-box {
          flex: 1 1 260px;
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 8px;
          height: 38px;
          padding: 0 12px;
          background: #ffffff;
          border: 1.5px solid #cbd5e1;
          border-radius: 999px;
          box-sizing: border-box;
          transition: border-color 0.16s ease, box-shadow 0.16s ease;

          &:focus-within {
            border-color: #2563eb;
            box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
          }

          .search-ic {
            font-size: 18px;
            width: 18px;
            height: 18px;
            color: #64748b;
            flex-shrink: 0;
          }

          input {
            flex: 1;
            min-width: 0;
            border: none;
            outline: none;
            background: transparent;
            font-size: 0.84rem;
            color: #0f172a;
            font-family: inherit;
          }

          .clear-search-btn {
            border: none;
            background: #f1f5f9;
            color: #64748b;
            width: 22px;
            height: 22px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            padding: 0;

            mat-icon { font-size: 14px; width: 14px; height: 14px; }
            &:hover { background: #e2e8f0; color: #0f172a; }
          }
        }

        .pending-only-toggle {
          flex-shrink: 0;
          .toggle-txt {
            font-size: 0.8rem;
            font-weight: 600;
            color: #334155;
          }
        }
      }

      .bulk-summary-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 8px 14px;
        flex-wrap: wrap;
        gap: 8px;

        .select-all-box {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;

          .counter-badge {
            background: #e0f2fe;
            color: #0369a1;
            padding: 2px 10px;
            border-radius: 999px;
            font-size: 0.76rem;
            font-weight: 700;
          }

          .filtered-badge {
            background: #fef3c7;
            color: #b45309;
            padding: 2px 9px;
            border-radius: 999px;
            font-size: 0.74rem;
            font-weight: 700;
          }

          .clear-sel-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 2px 9px;
            border-radius: 999px;
            background: #fee2e2;
            color: #b91c1c;
            border: 1px solid #fecaca;
            font-size: 0.72rem;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.15s ease;

            mat-icon { font-size: 13px; width: 13px; height: 13px; }
            &:hover { background: #fecaca; color: #991b1b; }
          }
        }

        .total-due-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 0.82rem;
          color: #475569;

          strong {
            color: #dc2626;
            font-size: 0.95rem;
          }
        }
      }

      .template-notice {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 0.78rem;
        color: #1e40af;

        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; flex-shrink: 0; }
      }

      .bulk-list-container {
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        overflow: auto;
        max-height: 330px;

        &::-webkit-scrollbar { height: 5px; width: 5px; }
        &::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 6px; }
        scrollbar-width: thin;
        scrollbar-color: #cbd5e1 #f8fafc;
      }

      .bulk-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.82rem;

        th {
          position: sticky;
          top: 0;
          z-index: 2;
          background: #f8fafc;
          padding: 9px 10px;
          color: #475569;
          font-weight: 700;
          border-bottom: 1.5px solid #e2e8f0;
          white-space: nowrap;
          text-align: left;
        }

        td {
          padding: 8px 10px;
          border-bottom: 1px solid #f1f5f9;
          vertical-align: middle;
          transition: background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }

        tbody tr {
          transition: background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s ease;

          &:hover {
            box-shadow: inset 3px 0 0 #2563eb;

            td {
              background-color: #f0f7ff !important;
            }
          }
        }

        tr.selected-row td {
          background: #eff6ff;
        }

        tr.selected-row:hover td {
          background: #dbeafe !important;
        }

        tr.dispatched-row td {
          opacity: 0.85;
        }

        .cb-th, .cb-td {
          width: 36px;
          text-align: center;
        }

        .stu-col {
          padding: 8px 10px;

          .stu-info-flex {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 3px;

            .stu-name-row {
              display: flex;
              align-items: center;
              gap: 6px;
              flex-wrap: wrap;
            }

            .admission-scope-badge {
              font-size: 0.65rem;
              font-weight: 700;
              letter-spacing: 0.02em;
              padding: 1px 6px;
              border-radius: 4px;
              display: inline-flex;
              align-items: center;
              line-height: 1.4;
              white-space: nowrap;

              &.badge-school {
                background: #eff6ff;
                color: #1d4ed8;
                border: 1px solid #bfdbfe;
              }

              &.badge-coaching {
                background: #f5f3ff;
                color: #6d28d9;
                border: 1px solid #ddd6fe;
              }

              &.badge-hybrid {
                background: linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%);
                color: #047857;
                border: 1px solid #86efac;
              }
            }

            .sibling-badge {
              display: inline-flex;
              align-items: center;
              gap: 2px;
              font-size: 0.65rem;
              font-weight: 700;
              padding: 1px 5px;
              border-radius: 4px;
              background: #fef3c7;
              color: #b45309;
              border: 1px solid #fde68a;
              line-height: 1.4;
              white-space: nowrap;

              mat-icon {
                font-size: 11px;
                width: 11px;
                height: 11px;
                line-height: 11px;
              }
            }

            .stu-name {
              color: #0f172a;
              font-size: 0.85rem;
              font-weight: 700;
              line-height: 1.25;
              white-space: nowrap;
            }

            .stu-roll {
              color: #64748b;
              font-size: 0.73rem;
              line-height: 1.2;
              white-space: nowrap;
            }
          }
        }

        .inv-stack {
          display: inline-flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 3px;
        }

        .inv-tag {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          color: #334155;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          padding: 2px 7px;
          border-radius: 6px;
          font-size: 0.74rem;
          font-weight: 600;
          white-space: nowrap;
        }

        .inv-extra-chip {
          font-size: 0.66rem;
          font-weight: 700;
          color: #1d4ed8;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          padding: 1px 6px;
          border-radius: 999px;
          white-space: nowrap;
        }

        .due-col-stack {
          display: inline-flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 2px;
        }

        .due-text {
          font-weight: 700;
          color: #dc2626;
        }

        .partial-paid-badge {
          font-size: 0.62rem;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          background: #fffbeb;
          color: #b45309;
          border: 1px solid #fde68a;
          white-space: nowrap;
          line-height: 1.25;
        }

        .phone-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: #15803d;
          font-size: 0.75rem;
          white-space: nowrap;
          mat-icon { font-size: 14px; width: 14px; height: 14px; color: #25d366; }
        }

        .no-phone-tag {
          color: #94a3b8;
          font-size: 0.72rem;
          font-style: italic;
        }

        .invalid-phone-tag {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          color: #b45309;
          background: #fef3c7;
          border: 1px solid #fde68a;
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 0.7rem;
          font-weight: 700;
          white-space: nowrap;
          mat-icon { font-size: 13px; width: 13px; height: 13px; color: #d97706; }
        }

        .suspended-badge {
          display: inline-flex;
          align-items: center;
          padding: 1px 6px;
          border-radius: 4px;
          background: #fef2f2;
          color: #dc2626;
          border: 1px solid #fecaca;
          font-size: 0.66rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.02em;
        }

        .dispatched-badge {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 0.72rem;
          color: #16a34a;
          font-weight: 700;
          margin-right: 6px;
          mat-icon { font-size: 14px; width: 14px; height: 14px; }
        }

        .already-today-tag {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 0.68rem;
          color: #0369a1;
          background: #e0f2fe;
          border: 1px solid #bae6fd;
          padding: 1px 5px;
          border-radius: 4px;
          font-weight: 700;
          margin-top: 2px;
          width: fit-content;
          mat-icon { font-size: 12px; width: 12px; height: 12px; color: #0284c7; }
        }

        .dispatch-wa-btn {
          background: #16a34a;
          color: #ffffff;
          padding: 5px 12px;
          font-size: 0.75rem;
          font-weight: 600;
          border-radius: 999px;
          border: none;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
          transition: background-color 0.16s ease, transform 0.16s ease;

          mat-icon { font-size: 15px; width: 15px; height: 15px; }
          &:hover:not(:disabled) { background: #15803d; transform: translateY(-1px); }
          &:disabled { background: #e2e8f0; color: #94a3b8; cursor: not-allowed; }
        }

        .bulk-empty-filter-cell {
          text-align: center;
          padding: 22px 12px !important;
          color: #64748b;
          font-size: 0.84rem;
        }

        .bulk-clear-inline-btn {
          margin-left: 8px;
          border: 1px solid #bfdbfe;
          background: #eff6ff;
          color: #1d4ed8;
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 0.75rem;
          font-weight: 600;
          cursor: pointer;
          &:hover { background: #dbeafe; }
        }
      }
    }

    .inline-api-banner {
      flex-shrink: 0;
      padding: 8px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 0.78rem;
      font-weight: 600;
      border-top: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1e3a8a;

      &.banner-success {
        border-top-color: #bbf7d0;
        background: #f0fdf4;
        color: #166534;
        mat-icon { color: #16a34a; }
      }

      &.banner-warning {
        border-top-color: #fde68a;
        background: #fffbeb;
        color: #92400e;
        mat-icon { color: #d97706; }
      }

      .banner-msg {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        mat-icon { font-size: 17px; width: 17px; height: 17px; flex-shrink: 0; }
      }

      .banner-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }

      .banner-confirm-btn {
        border: none;
        background: #2563eb;
        color: #ffffff;
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 700;
        cursor: pointer;
        &:hover:not(:disabled) { background: #1d4ed8; }
        &:disabled { opacity: 0.6; cursor: not-allowed; }
      }

      .banner-dismiss-btn {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
        &:hover { background: #f1f5f9; }
      }
    }

    .modal-footer {
      flex-shrink: 0;
      border-top: 1px solid #e2e8f0;
      padding: 12px 20px;
      display: flex;
      justify-content: flex-end;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      background: #f8fafc;

      .footer-meta-hint {
        margin-right: auto;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.78rem;
        color: #475569;

        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #16a34a; }
        strong { color: #0f172a; }
        .invalid-skip-note { color: #b45309; font-size: 0.72rem; margin-left: 4px; font-weight: 600; }
      }

      .footer-btn-group {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
      }

      .cancel-btn {
        color: #475569;
        border-color: #cbd5e1;
        border-radius: 999px;
      }

      .api-bulk-btn {
        background: #2563eb;
        color: #ffffff;
        font-weight: 700;
        border-radius: 999px;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);

        &:hover:not(:disabled) { background: #1d4ed8; }
        &:disabled { background: #cbd5e1; color: #64748b; box-shadow: none; }
      }

      .open-wa-btn {
        background: #16a34a;
        color: #ffffff;
        font-weight: 700;
        border-radius: 999px;
        box-shadow: 0 2px 6px rgba(22, 163, 74, 0.28);

        &:hover:not(:disabled) { background: #15803d; }
        &:disabled { background: #cbd5e1; color: #64748b; box-shadow: none; }
      }
    }

    @media (max-width: 640px) {
      .dispatch-dialog-wrap {
        min-width: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        border-radius: 0 !important;
      }

      .modal-header {
        padding: 10px 14px;
        .header-left {
          gap: 8px;
          .header-icon-box {
            width: 32px;
            height: 32px;
            min-width: 32px;
            border-radius: 8px;
            mat-icon { font-size: 17px; width: 17px; height: 17px; }
          }
          .modal-title {
            font-size: 0.95rem;
            line-height: 1.2;
          }
          .modal-subtitle {
            font-size: 0.68rem;
            line-height: 1.2;
          }
        }
      }

      .modal-body {
        padding: 10px 12px;
        gap: 10px;
      }

      .format-type-selector {
        display: flex;
        flex-direction: column;
        gap: 6px;

        .type-btn {
          padding: 8px 12px;
        }
      }

      .student-meta-banner,
      .single-student-card {
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 12px !important;
        padding: 10px 12px !important;

        .stu-badge {
          width: 100% !important;
          flex: none !important;
          min-width: 0 !important;
          align-items: flex-start !important;

          .avatar {
            width: 40px !important;
            height: 40px !important;
            font-size: 1.05rem !important;
            border-radius: 8px !important;
          }

          .stu-details {
            width: 100% !important;
            min-width: 0 !important;

            .stu-name-row {
              gap: 6px !important;
              .name {
                font-size: 0.98rem !important;
              }
            }

            .stu-tags-row {
              display: flex !important;
              flex-wrap: wrap !important;
              gap: 5px !important;
              margin-top: 2px !important;

              .meta-tag {
                font-size: 0.72rem !important;
                padding: 2px 7px !important;
                white-space: normal !important;
                word-break: break-word !important;
                line-height: 1.3 !important;

                mat-icon {
                  font-size: 14px !important;
                  width: 14px !important;
                  height: 14px !important;
                }
              }
            }
          }
        }

        .due-card-pod {
          width: 100% !important;
          flex-direction: row !important;
          justify-content: space-between !important;
          align-items: center !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
          padding: 8px 12px !important;
          margin-top: 2px !important;

          .due-pod-top {
            display: flex !important;
            flex-direction: row !important;
            align-items: center !important;
            gap: 6px !important;

            .due-pod-icon {
              font-size: 18px !important;
              width: 18px !important;
              height: 18px !important;
            }

            .due-label {
              font-size: 0.72rem !important;
            }
          }

          .due-amount-display {
            margin-top: 0 !important;
            font-size: 1.25rem !important;
            font-weight: 800 !important;
          }
        }
      }

      .smart-voice-card {
        padding: 10px 12px;
        gap: 10px;

        .voice-top-header {
          flex-direction: column;
          align-items: stretch;
          gap: 10px;
        }

        .talent-pill-group {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;

          .talent-btn {
            padding: 6px 8px;
            .talent-info {
              .t-name { font-size: 0.8rem; }
              .t-desc { font-size: 0.62rem; }
            }
          }
        }

        .voice-meta-tools {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          justify-content: flex-start;
        }

        .voice-smart-actions {
          flex-direction: column;
          gap: 8px;

          .main-voice-play-btn, .main-voice-download-btn {
            width: 100% !important;
            justify-content: center !important;
          }
        }
      }

      .inline-api-banner {
      flex-shrink: 0;
      padding: 8px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 0.78rem;
      font-weight: 600;
      border-top: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1e3a8a;

      &.banner-success {
        border-top-color: #bbf7d0;
        background: #f0fdf4;
        color: #166534;
        mat-icon { color: #16a34a; }
      }

      &.banner-warning {
        border-top-color: #fde68a;
        background: #fffbeb;
        color: #92400e;
        mat-icon { color: #d97706; }
      }

      .banner-msg {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        mat-icon { font-size: 17px; width: 17px; height: 17px; flex-shrink: 0; }
      }

      .banner-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }

      .banner-confirm-btn {
        border: none;
        background: #2563eb;
        color: #ffffff;
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 700;
        cursor: pointer;
        &:hover:not(:disabled) { background: #1d4ed8; }
        &:disabled { opacity: 0.6; cursor: not-allowed; }
      }

      .banner-dismiss-btn {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
        &:hover { background: #f1f5f9; }
      }
    }

    .modal-footer {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
        padding: 10px 14px;

        .footer-meta-hint {
          margin-right: 0;
          justify-content: center;
        }

        .footer-btn-group {
          display: flex;
          flex-direction: column-reverse;
          width: 100%;
          gap: 8px;

          button {
            width: 100% !important;
            justify-content: center !important;
          }
        }
      }

      .dispatch-mode-tabs {
        grid-template-columns: 1fr;
      }

      .group-filter-deck .group-filter-row {
        grid-template-columns: 1fr;
        .grp-field { width: 100%; min-width: 100%; }
      }
    }

    .dispatch-mode-tabs-strip {
      padding: 12px 22px 0;
      flex-shrink: 0;
      background: #ffffff;
      @media (max-width: 640px) {
        padding: 10px 14px 0;
      }
    }

    /* Mode Switcher Tabs (Individual Parent vs Class Group Message) */
    .dispatch-mode-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      padding: 4px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 10px;

      .dmode-tab-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 12px;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: #475569;
        font-size: 0.82rem;
        font-weight: 700;
        font-family: inherit;
        cursor: pointer;
        transition: all 0.16s ease;

        mat-icon { font-size: 18px; width: 18px; height: 18px; }

        .new-pill-tag {
          font-size: 0.64rem;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: #dcfce7;
          color: #15803d;
          border: 1px solid #86efac;
        }

        &:hover:not(.active) {
          background: rgba(255, 255, 255, 0.7);
          color: #1e293b;
        }

        &.active {
          background: #ffffff;
          color: #1d4ed8;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.1);
        }
      }
    }

    /* Due Scope Selector (Current Bill vs Student Total Dues vs Family) */
    .due-scope-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px 12px;
      margin-bottom: 10px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 10px;

      .due-scope-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #1e3a8a;
        mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; }
      }

      .scope-loading-chip {
        font-size: 0.74rem;
        font-weight: 600;
        color: #2563eb;
      }

      .due-scope-pills {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }

      .due-scope-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        border: 1px solid #cbd5e1;
        border-radius: 999px;
        background: #ffffff;
        color: #334155;
        font-size: 0.74rem;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
        transition: all 0.15s ease;

        strong { font-weight: 800; color: #0f172a; }

        .bills-mini-tag {
          font-size: 0.65rem;
          padding: 1px 6px;
          border-radius: 999px;
          background: #dbeafe;
          color: #1e40af;
          font-weight: 700;
        }

        &:hover:not(.active) {
          border-color: #93c5fd;
          background: #f8fafc;
        }

        &.active {
          background: #2563eb;
          border-color: #2563eb;
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);

          strong { color: #ffffff; }
          .bills-mini-tag { background: rgba(255, 255, 255, 0.22); color: #ffffff; }
        }
      }
    }

    .period-tag {
      display: block;
      margin-top: 2px;
      font-size: 0.7rem;
      font-weight: 700;
      color: #b45309;
    }

    /* Class Group Message (Manual) Section */
    .group-dispatch-wrap {
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex: 1 1 auto;
      min-height: 0;
    }

    .group-roster-shell {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-height: 170px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
      background: #ffffff;
    }

    .group-preview-box {
      flex-shrink: 0;

      .wa-message-textarea {
        height: 112px;
        min-height: 112px;
        max-height: 150px;
      }
    }

    .group-filter-deck {
      background: #f8fafc;
      border: 1px solid #dbeafe;
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;

      .group-filter-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;

        .grp-field {
          width: 100%;
          min-width: 0;
          --mat-form-field-container-height: 44px;
          --mat-form-field-container-vertical-padding: 10px;
        }
      }

      .group-options-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        padding-top: 4px;
        border-top: 1px dashed #cbd5e1;

        .opt-toggle-text {
          font-size: 0.78rem;
          font-weight: 600;
          color: #1e293b;
        }

        .group-summary-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          border-radius: 999px;
          font-size: 0.76rem;
          color: #1e3a8a;

          .grp-tot-due strong { color: #b91c1c; }
        }
      }
    }

    .group-loader-bar {
      height: 3px;
      border-radius: 3px;
    }

    .group-empty-state {
      flex: 1 1 auto;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 16px;
      background: #f0fdf4;
      color: #166534;

      mat-icon { font-size: 24px; width: 24px; height: 24px; color: #16a34a; }
      strong { font-size: 0.85rem; }
      p { margin: 2px 0 0; font-size: 0.76rem; color: #15803d; }
    }

    .group-roster-card {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      background: #ffffff;
      transition: opacity 0.16s ease;

      &.is-refreshing {
        opacity: 0.58;
        pointer-events: none;
      }

      .group-table-scroll {
        flex: 1 1 auto;
        min-height: 0;
        overflow: auto;
      }

      .group-dues-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.78rem;

        th, td {
          padding: 6px 10px;
          border-bottom: 1px solid #f1f5f9;
          text-align: left;
          white-space: nowrap;
        }

        thead th {
          position: sticky;
          top: 0;
          z-index: 2;
          background: #f8fafc;
          color: #475569;
          font-weight: 700;
          border-bottom: 1px solid #e2e8f0;
        }

        .cb-col { width: 42px; text-align: center; }
        .text-right { text-align: right; }
        .text-center { text-align: center; }

        .unchecked-row { opacity: 0.5; background: #fafafa; }
        .personal-sent-row { background: #f0fdf4; }

        .gst-name-wrap {
          display: flex;
          flex-direction: column;
          .gst-name-line {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
          }
          strong { color: #0f172a; font-size: 0.8rem; }
          .gst-meta { color: #64748b; font-size: 0.7rem; }

          .suspended-badge {
            display: inline-flex;
            align-items: center;
            padding: 0 5px;
            border-radius: 4px;
            background: #fef2f2;
            color: #dc2626;
            border: 1px solid #fecaca;
            font-size: 0.62rem;
            font-weight: 700;
            text-transform: uppercase;
          }
        }

        .gst-period-chip {
          display: inline-block;
          padding: 2px 7px;
          border-radius: 6px;
          background: #fffbeb;
          border: 1px solid #fde68a;
          color: #92400e;
          font-size: 0.7rem;
          font-weight: 600;
        }

        .gst-due-amt {
          color: #dc2626;
          font-weight: 800;
        }

        .grp-personal-send-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid #16a34a;
          background: #16a34a;
          color: #ffffff;
          font-size: 0.72rem;
          font-weight: 700;
          font-family: inherit;
          cursor: pointer;
          transition: all 0.15s ease;

          mat-icon { font-size: 13px; width: 13px; height: 13px; }
          &:hover { background: #15803d; border-color: #15803d; }

          &.is-sent {
            background: #dcfce7;
            color: #15803d;
            border-color: #86efac;
            &:hover { background: #bbf7d0; }
          }
        }

        .grp-no-phone {
          font-size: 0.68rem;
          color: #94a3b8;
          font-weight: 600;
        }

        .grp-empty-filter-cell {
          text-align: center;
          padding: 16px 10px;
          color: #64748b;
          font-size: 0.78rem;
        }

        .grp-clear-inline-btn {
          margin-left: 8px;
          border: none;
          background: transparent;
          color: #2563eb;
          font-weight: 700;
          font-size: 0.76rem;
          cursor: pointer;
          text-decoration: underline;
        }
      }
    }

    .copy-footer-btn {
      color: #1e40af !important;
      border-color: #93c5fd !important;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FeeReminderDispatchDialogComponent implements OnInit, OnDestroy {
  isBulkMode = false;
  dispatchMode: 'individual' | 'group' = 'individual';
  messageType: 'invoice' | 'normal' | 'voice' = 'invoice';
  targetSingle: FeeReminderDispatchItem | null = null;
  studentList: FeeReminderDispatchItem[] = [];
  selectedBulkMap = new Map<string, FeeReminderDispatchItem>();
  loadingBulkDefaulters = false;
  sendingOfficialBulkApi = false;
  hasMetaWabaConfigured = false;
  bulkApiBanner: { tone: 'confirm' | 'success' | 'warning'; text: string } | null = null;
  private hasManualBulkSelection = false;
  private bulkLoadSeq = 0;
  private groupUncheckedIds = new Set<string>();

  messageControl = new FormControl('', { nonNullable: true });
  get activeMessageText(): string {
    return this.messageControl.value;
  }
  set activeMessageText(val: string) {
    this.messageControl.setValue(val ?? '', { emitEvent: false });
  }

  // Individual mode Due Scope state (This Bill vs All Pending Months vs Family)
  dueScope: 'current' | 'student_total' | 'family_total' = 'current';
  loadingSingleLedger = false;
  loadedLedger: StudentLedger | null = null;
  private initialSingleSnapshot: FeeReminderDispatchItem | null = null;

  // Class Group Message (Manual) & Bulk Defaulter Filter Reactive Forms
  bulkFilterForm: FormGroup;
  groupForm: FormGroup;
  schoolClasses: SchoolClassDto[] = [];
  batches: BatchDto[] = [];
  private sharedCatalogsLoaded = false;
  groupStudents: ClassDueSummaryItem[] = [];
  groupSelectedIds = new Set<string>();
  groupPersonalSentIds = new Set<string>();
  loadingGroupDues = false;
  private groupDataLoaded = false;
  private groupLoadSeq = 0;

  selectedVoiceGender: 'Female' | 'Male' = 'Male';
  speechRate = 1.0;
  speechLang: 'hi-IN' | 'en-IN' = 'hi-IN';
  isPlayingAudio = false;
  isLoadingVoice = false;
  isDownloadingAudio = false;
  availableVoices: SpeechSynthesisVoice[] = [];
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private voiceAudioCache = new Map<string, string>();
  private prewarmingKey: string | null = null;
  private fb = inject(FormBuilder);
  private feesService = inject(FeesService);
  private schoolService = inject(SchoolService);
  private batchesService = inject(BatchesService);
  private authService = inject(AuthService);
  private tenantService = inject(TenantService);
  private hindiTrans = inject(HindiTransliterationService);

  instituteContactPhone = '';

  get contactFooterEn(): string {
    return this.instituteContactPhone ? `\n📞 Contact: ${this.instituteContactPhone}` : '';
  }

  get contactFooterHi(): string {
    return this.instituteContactPhone ? `\n📞 संपर्क: ${this.instituteContactPhone}` : '';
  }

  isHindiMessageMode = false;
  isTranslating = false;
  private userManuallyToggledLang = false;

  get activeInstituteName(): string {
    const fromData = this.data?.instituteName?.trim();
    if (fromData) return fromData;
    const fromAuth = this.authService.getInstituteName()?.trim();
    if (fromAuth) return fromAuth;
    return this.speechLang === 'hi-IN' ? 'संस्थान प्रशासन' : 'Institute Office';
  }

  constructor(
    public dialogRef: MatDialogRef<FeeReminderDispatchDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: FeeReminderDispatchDialogData,
    private coachingService: CoachingService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    @Optional() private feeRecoveryService?: FeeRecoveryAgentService
  ) {
    this.isBulkMode = data.mode === 'bulk';
    if (this.isBulkMode && data.invoices && !data.liveSyncFromServer) {
      this.studentList = data.invoices.map(x => ({
        ...x,
        selected: true,
        dispatched: x.alreadyRemindedToday || false
      }));
      for (const item of this.studentList) {
        this.selectedBulkMap.set(this.bulkKey(item), item);
      }
    } else if (!this.isBulkMode && data.invoice) {
      this.targetSingle = { ...data.invoice };
      this.initialSingleSnapshot = { ...data.invoice };
      this.dueScope = this.hasFamilySiblings(data.invoice) ? 'family_total' : 'current';
    }

    const defaultScope = data.initialScope || (this.hasSchoolModule && !this.hasCoachingModule ? 'School' : 'All');

    this.bulkFilterForm = this.fb.group({
      academicScope: [defaultScope],
      classId: [data.initialClassId || ''],
      sectionId: [''],
      batchId: [''],
      suspendedFilter: ['active'],
      searchTerm: [data.initialSearch || ''],
      hideSentToday: [false],
      onlyValidPhone: [false],
      autoDownloadVoiceMp3: [false]
    });

    this.groupForm = this.fb.group({
      academicScope: [defaultScope],
      classId: [data.invoice?.classId || data.initialClassId || ''],
      sectionId: [''],
      batchId: [data.invoice?.batchId || ''],
      suspendedFilter: ['active'],
      searchTerm: [''],
      onlyOverdue: [false],
      showAmount: [true],
      lang: ['hi'],
      messageText: ['']
    });
  }

  get isGroupDispatchMode(): boolean {
    return this.dispatchMode === 'group';
  }

  get hasSchoolModule(): boolean {
    return this.authService.hasSchoolModule();
  }

  get hasCoachingModule(): boolean {
    return this.authService.hasCoachingModule();
  }

  private filterClassesByScope(scopeVal: string): SchoolClassDto[] {
    if (!this.hasSchoolModule || !this.hasCoachingModule) return this.schoolClasses;
    const scope = (scopeVal || 'All').toLowerCase();
    if (scope === 'school') {
      return this.schoolClasses.filter(c => !c.academicScope || c.academicScope === 'Both' || c.academicScope === 'School');
    }
    if (scope === 'coaching') {
      return this.schoolClasses.filter(c => !c.academicScope || c.academicScope === 'Both' || c.academicScope === 'Coaching');
    }
    return this.schoolClasses;
  }

  get filteredBulkClasses(): SchoolClassDto[] {
    return this.filterClassesByScope(this.bulkFilterForm?.get('academicScope')?.value);
  }

  get availableBulkSections(): { id: string; name: string }[] {
    const classId = this.bulkFilterForm?.get('classId')?.value;
    if (!classId) return [];
    const cls = this.schoolClasses.find(c => c.id === classId);
    return cls?.sections || [];
  }

  get filteredBulkBatches(): BatchDto[] {
    if (!this.hasCoachingModule) return [];
    const classId = this.bulkFilterForm?.get('classId')?.value;
    if (!classId) return this.batches;
    return this.batches.filter(b => !b.classId || b.classId === classId);
  }

  get filteredGroupClasses(): SchoolClassDto[] {
    return this.filterClassesByScope(this.groupForm?.get('academicScope')?.value);
  }

  get availableGroupSections(): { id: string; name: string }[] {
    const classId = this.groupForm?.get('classId')?.value;
    if (!classId) return [];
    const cls = this.schoolClasses.find(c => c.id === classId);
    return cls?.sections || [];
  }

  get filteredGroupBatches(): BatchDto[] {
    if (!this.hasCoachingModule) return [];
    const classId = this.groupForm?.get('classId')?.value;
    if (!classId) return this.batches;
    return this.batches.filter(b => !b.classId || b.classId === classId);
  }

  get currentInvoiceDueAmount(): number {
    if (!this.initialSingleSnapshot) return 0;
    return Number(this.initialSingleSnapshot.primaryStudentDueAmount ?? this.initialSingleSnapshot.dueAmount ?? 0);
  }

  get studentLedgerTotalDue(): number {
    if (this.loadedLedger) {
      return Number(this.loadedLedger.totalOutstandingDue ?? 0);
    }
    return this.currentInvoiceDueAmount;
  }

  get studentUnpaidCount(): number {
    if (!this.loadedLedger?.invoices) return 1;
    return this.loadedLedger.invoices.filter(i => i.status !== 'Cancelled' && (i.dueAmount || 0) > 0).length || 1;
  }

  get hasMultipleUnpaidBills(): boolean {
    return this.studentUnpaidCount > 1 || this.studentLedgerTotalDue > this.currentInvoiceDueAmount;
  }

  get hasLedgerSiblingDues(): boolean {
    if (this.loadedLedger?.siblingsInfo?.some(s => (s.balanceDue || 0) > 0)) return true;
    return this.hasFamilySiblings(this.initialSingleSnapshot);
  }

  get familyLedgerTotalDue(): number {
    if (this.loadedLedger && this.loadedLedger.familyTotalDue != null) {
      return Number(this.loadedLedger.familyTotalDue);
    }
    return Number(this.initialSingleSnapshot?.dueAmount ?? 0);
  }

  ngOnInit(): void {
    this.isHindiMessageMode = this.messageType !== 'invoice';
    this.speechLang = this.isHindiMessageMode ? 'hi-IN' : 'en-IN';
    // Resolve active branch phone immediately if available, then load live Tenant contactPhone
    const user: any = this.authService.currentUser();
    const selBranchId = this.authService.selectedBranchId();
    const activeBranch = Array.isArray(user?.branches)
      ? user.branches.find((b: any) => b.id === selBranchId || b.isMainBranch)
      : null;
    if (activeBranch?.contactPhone) {
      this.instituteContactPhone = String(activeBranch.contactPhone).trim();
    }
    this.updateActiveMessage();
    this.tenantService.getCurrentTenant().subscribe({
      next: (tenant) => {
        const phone = tenant?.contactPhone?.trim();
        if (phone && phone !== this.instituteContactPhone) {
          this.instituteContactPhone = phone;
          this.updateActiveMessage();
          if (this.isGroupDispatchMode) {
            this.rebuildGroupWhatsAppMessage();
          }
          this.cdr.markForCheck();
        }
      },
      error: () => {}
    });

    // Fetch live consolidated student ledger so user can send Total Student Dues (all unpaid months) without confusion
    if (!this.isBulkMode && this.targetSingle?.studentId && !this.isPaidSingle) {
      this.loadStudentConsolidatedDues(this.targetSingle.studentId);
    }

    this.setupBulkFormListeners();
    this.setupGroupFormListeners();

    if (this.isBulkMode) {
      this.loadSharedFilterCatalogs(!!this.data.liveSyncFromServer || !this.data.invoices?.length);
      this.feeRecoveryService?.getAutomationStatus().subscribe({
        next: (st) => {
          this.hasMetaWabaConfigured = !!st?.hasMetaCloudApiConfigured;
          this.cdr.markForCheck();
        },
        error: () => {}
      });
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
      }
    }
  }

  ngOnDestroy(): void {
    this.stopAudio();
  }

  loadVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.availableVoices = window.speechSynthesis.getVoices();
  }

  selectMessageType(type: 'invoice' | 'normal' | 'voice'): void {
    if (this.messageType === type) return;
    this.stopAudio();
    this.messageType = type;
    if (!this.userManuallyToggledLang) {
      this.isHindiMessageMode = type !== 'invoice';
      this.speechLang = this.isHindiMessageMode ? 'hi-IN' : 'en-IN';
    }
    this.updateActiveMessage();
    if (type === 'voice') {
      this.prewarmVoiceAudio();
    }
    this.cdr.markForCheck();
  }

  setLanguageMode(isHindi: boolean): void {
    if (this.isHindiMessageMode === isHindi) return;
    this.userManuallyToggledLang = true;
    this.isHindiMessageMode = isHindi;
    this.speechLang = isHindi ? 'hi-IN' : 'en-IN';

    if (this.targetSingle) {
      if (isHindi) {
        if (this.messageType === 'voice') {
          this.activeMessageText = this.buildVoiceMessage(this.targetSingle);
        } else {
          this.activeMessageText = this.buildNormalMessage(this.targetSingle);
        }
      } else {
        this.activeMessageText = this.buildInvoiceMessage(this.targetSingle);
      }
    }
    this.cdr.markForCheck();
  }

  async translateOrSwitchMessage(): Promise<void> {
    if (this.isTranslating) return;

    if (this.isHindiMessageMode) {
      if (this.activeMessageText && /[a-zA-Z]/.test(this.activeMessageText)) {
        this.isTranslating = true;
        this.cdr.markForCheck();
        try {
          this.activeMessageText = await this.hindiTrans.transliterateSentence(this.activeMessageText);
        } catch {
          // ignore error
        } finally {
          this.isTranslating = false;
          this.cdr.markForCheck();
        }
      } else if (this.targetSingle) {
        this.activeMessageText = this.messageType === 'voice'
          ? this.buildVoiceMessage(this.targetSingle)
          : this.buildNormalMessage(this.targetSingle);
        this.cdr.markForCheck();
      }
    } else {
      if (this.targetSingle) {
        this.activeMessageText = this.buildInvoiceMessage(this.targetSingle);
        this.cdr.markForCheck();
      }
    }
  }

  setVoiceGender(gender: 'Female' | 'Male'): void {
    if (this.selectedVoiceGender === gender) return;
    this.selectedVoiceGender = gender;

    // Immediately sync the WhatsApp voice link (?gender=Female / ?gender=Male) in the message preview
    if (this.activeMessageText && /[?&]gender=(Male|Female)/i.test(this.activeMessageText)) {
      this.activeMessageText = this.activeMessageText.replace(
        /([?&]gender=)(Male|Female)/gi,
        `$1${gender}`
      );
    } else if (this.messageType === 'voice') {
      this.updateActiveMessage();
    }

    if (this.isPlayingAudio) {
      this.stopAudio();
      this.playCurrentMessageSpeech();
    } else {
      this.prewarmVoiceAudio();
    }
    this.cdr.markForCheck();
  }

  private buildVoicePreviewPayload(s: FeeReminderDispatchItem): { key: string; req: any } {
    const rawDueDate = s.dueDate ? new Date(s.dueDate) : null;
    const dueDay = rawDueDate ? rawDueDate.getDate() : 10;
    const monthName = rawDueDate
      ? rawDueDate.toLocaleString('en-IN', { month: 'long', year: 'numeric' })
      : new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    const script = this.buildNaturalSpokenScript();
    const key = `${this.selectedVoiceGender}|${this.speechLang}|${script}`;
    const req = {
      parentName: s.parentName || 'अभिभावक',
      studentName: s.studentName,
      className: this.cleanClassLabel(s.className) || 'General',
      dueAmount: s.dueAmount != null ? s.dueAmount : 0,
      dueDay,
      monthName,
      instituteName: this.activeInstituteName,
      voiceGender: this.selectedVoiceGender,
      customScript: script
    };
    return { key, req };
  }

  private prewarmVoiceAudio(): void {
    if (!this.targetSingle || !this.feeRecoveryService) return;
    const { key, req } = this.buildVoicePreviewPayload(this.targetSingle);
    if (this.voiceAudioCache.has(key) || this.prewarmingKey === key) return;
    this.prewarmingKey = key;
    this.feeRecoveryService.previewVoice(req).subscribe({
      next: (res) => {
        if (this.prewarmingKey === key) this.prewarmingKey = null;
        if (res?.audioBase64) {
          this.voiceAudioCache.set(key, res.audioBase64);
        }
      },
      error: () => {
        if (this.prewarmingKey === key) this.prewarmingKey = null;
      }
    });
  }

  private playAudioBase64(base64: string): void {
    try {
      const audio = new Audio('data:audio/mp3;base64,' + base64);
      audio.playbackRate = this.speechRate ?? 1.0;
      this.activeAudio = audio;

      audio.onplay = () => {
        this.isPlayingAudio = true;
        this.isLoadingVoice = false;
        this.cdr.markForCheck();
      };
      audio.onended = () => {
        this.isPlayingAudio = false;
        this.activeAudio = null;
        this.cdr.markForCheck();
      };
      audio.onerror = (e) => {
        console.warn('Audio element error, falling back to local TTS', e);
        this.activeAudio = null;
        this.playLocalWebSpeech();
      };

      audio.play().catch(err => {
        console.warn('Audio play promise rejected, falling back to local TTS', err);
        this.activeAudio = null;
        this.playLocalWebSpeech();
      });
    } catch (err) {
      console.warn('Failed to construct Audio, falling back to local TTS', err);
      this.playLocalWebSpeech();
    }
  }

  setSpeechRate(rate: number): void {
    this.speechRate = rate;
    if (this.activeAudio) {
      this.activeAudio.playbackRate = rate;
    } else if (this.isPlayingAudio) {
      this.stopAudio();
      this.playCurrentMessageSpeech();
    }
    this.cdr.markForCheck();
  }

  setSpeechLang(lang: 'hi-IN' | 'en-IN'): void {
    if (this.speechLang === lang) return;
    this.speechLang = lang;
    if (this.isPlayingAudio) {
      this.stopAudio();
      this.playCurrentMessageSpeech();
    }
    this.cdr.markForCheck();
  }

  updateActiveMessage(): void {
    if (this.targetSingle) {
      if (this.messageType === 'invoice') {
        this.activeMessageText = this.buildInvoiceMessage(this.targetSingle);
      } else if (this.messageType === 'normal') {
        this.activeMessageText = this.buildNormalMessage(this.targetSingle);
      } else {
        this.activeMessageText = this.buildVoiceMessage(this.targetSingle);
      }
    }
  }

  get isPaidSingle(): boolean {
    return !this.isBulkMode && !!this.targetSingle && (this.targetSingle.dueAmount === 0 || this.targetSingle.status === 'Paid');
  }

  hasFamilySiblings(inv?: FeeReminderDispatchItem | null): boolean {
    return !!(inv && inv.isCombinedFamily && inv.familyMembers && inv.familyMembers.length > 1);
  }

  cleanClassLabel(cls?: string): string {
    if (!cls) return '';
    return cls.replace(/^Class\s+/i, '').trim();
  }

  private fmtInr(n?: number): string {
    return Math.round(Number(n) || 0).toLocaleString('en-IN');
  }

  private formatFamilyListEn(members: FeeReminderSiblingBreakdown[]): string {
    return members
      .map((m, idx) => {
        const cls = this.cleanClassLabel(m.className);
        const meta = cls ? ` (Class: *${cls}*${m.rollNumber ? ` | Roll: *${m.rollNumber}*` : ''})` : '';
        const paid = Number(m.paidAmount) || 0;
        const total = Number(m.totalAmount) || (paid + (Number(m.dueAmount) || 0));
        if (paid > 0) {
          return `${idx + 1}. *${m.studentName}*${meta}\n   Total: ₹${this.fmtInr(total)} | Paid: ₹${this.fmtInr(paid)} | Pending Due: *₹${this.fmtInr(m.dueAmount)}*`;
        }
        return `${idx + 1}. *${m.studentName}*${meta} — Pending Due: *₹${this.fmtInr(m.dueAmount)}*`;
      })
      .join('\n');
  }

  private formatFamilyListHi(members: FeeReminderSiblingBreakdown[]): string {
    return members
      .map((m, idx) => {
        const cls = this.cleanClassLabel(m.className);
        const meta = cls ? ` (कक्षा: *${cls}*${m.rollNumber ? ` | Roll: *${m.rollNumber}*` : ''})` : '';
        const paid = Number(m.paidAmount) || 0;
        const total = Number(m.totalAmount) || (paid + (Number(m.dueAmount) || 0));
        if (paid > 0) {
          return `${idx + 1}. *${m.studentName}*${meta}\n   कुल शुल्क: ₹${this.fmtInr(total)} | जमा: ₹${this.fmtInr(paid)} | बकाया: *₹${this.fmtInr(m.dueAmount)}*`;
        }
        return `${idx + 1}. *${m.studentName}*${meta} — बकाया: *₹${this.fmtInr(m.dueAmount)}*`;
      })
      .join('\n');
  }

  private formatFamilySpokenHi(members: FeeReminderSiblingBreakdown[]): string {
    const parts = members.map(m => {
      const cls = this.cleanClassLabel(m.className);
      const clsPhrase = cls ? `, कक्षा ${cls},` : '';
      const paid = Math.round(Number(m.paidAmount) || 0);
      const total = Math.round(Number(m.totalAmount) || (paid + Math.round(m.dueAmount)));
      const due = Math.round(m.dueAmount);
      if (paid > 0) {
        return `${m.studentName}${clsPhrase} जिनका कुल शुल्क ${total} रुपए में से ${paid} रुपए जमा और ${due} रुपए बकाया है`;
      }
      return `${m.studentName}${clsPhrase} जिनका बकाया ${due} रुपए है`;
    });
    if (parts.length <= 1) return parts[0] || '';
    return `${parts.slice(0, -1).join(', ')} और ${parts[parts.length - 1]}`;
  }

  private formatFamilySpokenEn(members: FeeReminderSiblingBreakdown[]): string {
    const parts = members.map(m => {
      const cls = this.cleanClassLabel(m.className);
      const clsPhrase = cls ? ` of Class ${cls}` : '';
      const paid = Math.round(Number(m.paidAmount) || 0);
      const due = Math.round(m.dueAmount);
      if (paid > 0) {
        return `${m.studentName}${clsPhrase} with ${paid} rupees paid and ${due} rupees due`;
      }
      return `${m.studentName}${clsPhrase} with ${due} rupees due`;
    });
    if (parts.length <= 1) return parts[0] || '';
    return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  }

  buildInvoiceMessage(inv: FeeReminderDispatchItem): string {
    const inst = this.activeInstituteName;
    const sName = inv.studentName || 'Student';
    const roll = inv.rollNumber || 'N/A';
    const cls = this.cleanClassLabel(inv.className) || 'General';
    const scope = this.getScopeBadgeLabel(inv);
    const invNo = inv.invoiceNumber || 'INV';
    const amt = inv.dueAmount != null ? inv.dueAmount : 0;
    const paid = inv.paidAmount || 0;
    const total = inv.totalAmount || (paid + amt);

    const rawDueDate = inv.dueDate ? new Date(inv.dueDate) : null;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const isOverdue = rawDueDate ? rawDueDate < todayStart : false;
    const dDate = rawDueDate
      ? rawDueDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'Due Soon';

    const hasMultiMonthOverdue = !!(inv.overdueMonthsCount && inv.overdueMonthsCount > 1 && inv.overdueFromEn && inv.overdueToEn);
    const pendingPeriodLine = inv.billingPeriodLabel
      ? `• Pending Period: *${inv.billingPeriodLabel}*${inv.unpaidInvoicesCount && inv.unpaidInvoicesCount > 1 ? ` (${inv.unpaidInvoicesCount} Unpaid Bills)` : ''}\n`
      : '';

    const dueDateLine = hasMultiMonthOverdue
      ? `• Overdue Since: ~~${dDate}~~ ⚠️ *OVERDUE (${inv.overdueFromEn} – ${inv.overdueToEn}${inv.upcomingEn ? ' + ' + inv.upcomingEn : ''})*`
      : isOverdue
        ? `• Due Date: ~~${dDate}~~ ⚠️ *OVERDUE — Payment Pending Since ${dDate}*`
        : `• Due Date: ${dDate}`;

    if (this.hasFamilySiblings(inv) && amt > 0) {
      const members = inv.familyMembers!;
      const pGreet = inv.parentName ? `Dear ${inv.parentName},` : 'Dear Parent,';
      const listBlock = this.formatFamilyListEn(members);
      const familySummaryLines = paid > 0
        ? `• Total Family Billed: ₹${this.fmtInr(total)}\n• Total Family Paid: ₹${this.fmtInr(paid)}\n• Net Combined Payable Due: *₹${this.fmtInr(amt)}*`
        : `• Total Combined Payable Due: *₹${this.fmtInr(amt)}*`;
      const famUrgency = isOverdue
        ? `\n\n🚨 *URGENT:* Payment is overdue since *${dDate}*. Kindly clear the combined family dues at the earliest.`
        : '';
      return `*COMBINED FAMILY FEE DEMAND REMINDER*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\n${pGreet}\nThis is an official combined fee payment intimation for your children (*${members.length} Siblings*):\n\n👨‍👩‍👧‍👦 *Sibling-Wise Fee Account:*\n${listBlock}\n\n📋 *Combined Family Summary:*\n${pendingPeriodLine}${familySummaryLines}\n${dueDateLine}${famUrgency}\n\n💳 *Payment Clearance:*\nKindly clear the combined family fee dues at your earliest convenience via Online UPI or at the Campus Accounts Desk.${this.buildSlipSection(inv)}\n\nThank you for your cooperation!\n*Accounts Department, ${inst}*${this.contactFooterEn}`;
    }

    if (amt === 0 || inv.status === 'Paid') {
      return `*FEE PAYMENT RECEIPT & ACKNOWLEDGEMENT*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nDear Parent,\nThis is an official fee payment acknowledgement for your ward *${sName}* (Class: *${cls}* | Roll: *${roll}* | Division: *${scope}*).\n\n📋 *Payment Receipt Summary:*\n• Invoice No: #${invNo}\n• Total Amount Paid: *₹${this.fmtInr(paid || total)}*\n• Status: *Fully Paid / Cleared (₹0 Due)*\n\nThank you for your timely payment and continued cooperation!${this.buildSlipSection(inv)}\n\n*Accounts Department*\n*${inst}*${this.contactFooterEn}`;
    }

    const amountBreakdown = paid > 0
      ? `• Total Fee Billed: ₹${this.fmtInr(total)}\n• Total Amount Paid: ₹${this.fmtInr(paid)}\n• Net Remaining Balance Due: *₹${this.fmtInr(amt)}*`
      : `• Pending Dues: *₹${this.fmtInr(amt)}*`;

    const urgencyLine = isOverdue
      ? `\n\n🚨 *URGENT:* The fee due date has already passed. Immediate clearance is required to avoid any disruption to your ward's academic continuity.`
      : '';

    return `*FEE DUE INVOICE REMINDER*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nDear Parent,\nThis is an official fee payment intimation for your ward *${sName}* (Class: *${cls}* | Roll: *${roll}* | Division: *${scope}*).\n\n📋 *Invoice Summary:*\n• Invoice No: #${invNo}\n${pendingPeriodLine}${amountBreakdown}\n${dueDateLine}${urgencyLine}\n\n💳 *Payment Clearance:*\nKindly clear the pending fee dues at your earliest convenience via Online UPI or at the Campus Accounts Desk.${this.buildSlipSection(inv)}\n\nThank you for your cooperation!\n*Accounts Department, ${inst}*${this.contactFooterEn}`;
  }

  buildVoiceMessage(inv: FeeReminderDispatchItem): string {
    const inst = this.activeInstituteName;
    const sName = inv.studentName || 'Student';
    const roll = inv.rollNumber || 'N/A';
    const cls = this.cleanClassLabel(inv.className) || 'General';
    const scope = this.getScopeBadgeLabel(inv);
    const amt = inv.dueAmount != null ? inv.dueAmount : 0;
    const paid = inv.paidAmount || 0;
    const total = inv.totalAmount || (paid + amt);
    const invNo = inv.invoiceNumber || 'INV';

    const rawDueDate2 = inv.dueDate ? new Date(inv.dueDate) : null;
    const todayStart2 = new Date();
    todayStart2.setHours(0, 0, 0, 0);
    const isOverdue2 = rawDueDate2 ? rawDueDate2 < todayStart2 : false;
    const dDate = rawDueDate2
      ? rawDueDate2.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'शीघ्र';

    const dueDateHindi = (inv.overdueMonthsCount && inv.overdueMonthsCount > 1 && inv.overdueFromHi && inv.overdueToHi)
      ? `⚠️ *बकाया अवधि: ${inv.overdueFromHi} से ${inv.overdueToHi} तक (OVERDUE)${inv.upcomingHi ? ' + ' + inv.upcomingHi : ''} — ${dDate} से भुगतान लंबित है।*`
      : isOverdue2
        ? `⚠️ *देय तिथि ${dDate} बीत चुकी है — फीस अभी भी बकाया है (OVERDUE)।*`
        : `📅 नियत देय तिथि (Due Date): *${dDate}*`;

    if (this.hasFamilySiblings(inv) && amt > 0) {
      const members = inv.familyMembers!;
      const pGreet = inv.parentName ? `नमस्ते ${inv.parentName} जी!` : 'नमस्ते अभिभावक जी!';
      const listBlock = this.formatFamilyListHi(members);
      const famTotalsHi = paid > 0
        ? `📊 *संयुक्त पारिवारिक खाता सारांश:*\n• कुल शुल्क (Total Billed): ₹${this.fmtInr(total)}\n• कुल जमा (Total Paid): ₹${this.fmtInr(paid)}\n• कुल संयुक्त बकाया (Net Due): *₹${this.fmtInr(amt)}*`
        : `💰 *कुल संयुक्त पारिवारिक बकाया: ₹${this.fmtInr(amt)}*`;
      return `🎙️ *COMBINED FAMILY FEE VOICE REMINDER*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\n${pGreet}\n${inst} से सादर अनुरोध है।\n\nसंस्थान रिकॉर्ड अनुसार आपके बच्चों (*${members.length} भाई-बहन*) के शुल्क खाते का विवरण इस प्रकार है:\n\n👨‍👩‍👧‍👦 *भाई-बहन शुल्क विवरण:*\n${listBlock}\n\n${famTotalsHi}\n${dueDateHindi}\n\nबच्चों की नियमित पढ़ाई एवं परीक्षा की निरंतरता हेतु कृपया कुल बकाया फीस समय पर ऑनलाइन UPI या संस्थान काउंटर पर जमा कराएं।${this.buildVoiceSection(inv)}${this.buildSlipSection(inv)}\n\nसधन्यवाद,\n*Accounts Office, ${inst}*${this.contactFooterHi}`;
    }

    if (amt === 0 || inv.status === 'Paid') {
      return `🎙️ *FEE PAYMENT VOICE ACKNOWLEDGEMENT*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nनमस्ते अभिभावक जी!\n${inst} से सादर प्रणाम।\n\nसंस्थान रिकॉर्ड अनुसार आपके बच्चे *${sName}* (कक्षा: *${cls}* | Roll: *${roll}* | विभाग: *${scope}*) की फीस *₹${this.fmtInr(paid || total)}* (इनवॉइस: #${invNo}) प्राप्त हो चुकी है। वर्तमान में कोई बकाया शेष नहीं है। समय पर भुगतान हेतु हार्दिक धन्यवाद!${this.buildVoiceSection(inv)}${this.buildSlipSection(inv)}\n\nसधन्यवाद,\n*Accounts Office, ${inst}*${this.contactFooterHi}`;
    }

    const feeLine = paid > 0
      ? `कुल शुल्क *₹${this.fmtInr(total)}* में से कुल जमा राशि *₹${this.fmtInr(paid)}* के उपरांत शेष बकाया राशि *₹${this.fmtInr(amt)}* देय है।`
      : `बकाया फीस राशि *₹${this.fmtInr(amt)}* देय है।`;

    const urgencyHindi = isOverdue2
      ? `\n\n🚨 *अत्यावश्यक सूचना:* फीस जमा करने की अंतिम तिथि निकल चुकी है। कृपया अविलंब (तुरंत) फीस जमा कराएं अन्यथा बच्चे की पढ़ाई एवं परीक्षा में बाधा उत्पन्न हो सकती है।`
      : '';

    return `🎙️ *OFFICIAL FEE DUE VOICE REMINDER*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nनमस्ते अभिभावक जी!\n${inst} से सादर अनुरोध है।\n\nसंस्थान रिकॉर्ड अनुसार आपके बच्चे *${sName}* (कक्षा: *${cls}* | Roll: *${roll}* | विभाग: *${scope}*) की ${feeLine}\n\n${dueDateHindi}${urgencyHindi}\n\nबच्चे की नियमित पढ़ाई एवं परीक्षा की निरंतरता हेतु कृपया शेष फीस समय पर ऑनलाइन UPI या संस्थान काउंटर पर जमा कराएं।${this.buildVoiceSection(inv)}${this.buildSlipSection(inv)}\n\nसधन्यवाद,\n*Accounts Office, ${inst}*${this.contactFooterHi}`;
  }

  private buildVoiceSection(inv: FeeReminderDispatchItem): string {
    const targetId = inv.studentId || inv.id;
    if (!targetId) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const apiBase = origin.includes(':4200') ? 'http://localhost:5000' : origin;
    const familyParam = this.hasFamilySiblings(inv) ? '&family=true' : '';
    const listenUrl = `${apiBase}/api/finance/fee-recovery-agent/listen/${targetId}?gender=${this.selectedVoiceGender}${familyParam}`;
    return `\n\n━━━━━━━━━━━━━━━━━━━━━━\n🎙️ *संस्थान का वॉयस संदेश (AI Voice Note) सुनें:*\n🎧 ${listenUrl}\n_(उपरोक्त लिंक पर क्लिक करके आप अपने मोबाइल पर सीधे संस्थान का आधिकारिक ऑडियो संदेश सुन सकते हैं।)_`;
  }

  /** Public fee-slip / payment page link for WhatsApp */
  private buildSlipLink(inv: FeeReminderDispatchItem): string {
    const linkTargetId = inv?.id || inv?.studentId;
    if (!linkTargetId) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const familyQuery = this.hasFamilySiblings(inv) ? '?family=true' : '';
    return `${origin}/pay/${linkTargetId}${familyQuery}`;
  }

  /** Standard WhatsApp slip-link block appended to all message types */
  private buildSlipSection(inv: FeeReminderDispatchItem): string {
    const link = this.buildSlipLink(inv);
    if (!link) return '';
    const isPaid = (inv.dueAmount === 0 || inv.status === 'Paid');
    if (isPaid) {
      return `\n\n━━━━━━━━━━━━━━━━━━━━━━\n📥 *Fee Receipt / रसीद डाउनलोड करें:*\n🔗 ${link}\n_(उपरोक्त लिंक पर क्लिक करके अपनी आधिकारिक फीस रसीद PDF डाउनलोड करें।)_`;
    }
    return `\n\n━━━━━━━━━━━━━━━━━━━━━━\n📥 *Fee Due Slip / पर्ची डाउनलोड एवं भुगतान:*\n🔗 ${link}\n_(उपरोक्त लिंक पर क्लिक करके फीस मांग पत्र / पर्ची PDF डाउनलोड करें अथवा ऑनलाइन UPI से भुगतान करें।)_`;
  }

  getScopeBadgeLabel(s: any): string {
    if (s?.scopeTag) return s.scopeTag;
    if (s?.isSchoolStudent && s?.isCoachingStudent) return 'School + Coaching';
    if (s?.isCoachingStudent) return 'Coaching';
    return 'School';
  }

  getScopeBadgeClass(s: any): string {
    const label = this.getScopeBadgeLabel(s);
    if (label.includes('+')) return 'badge-hybrid';
    if (label === 'Coaching') return 'badge-coaching';
    return 'badge-school';
  }

  isSibling(s: any): boolean {
    if (!s?.parentWhatsAppPhone) return false;
    const clean = s.parentWhatsAppPhone.replace(/\D/g, '');
    if (clean.length < 10) return false;
    const target = clean.slice(-10);
    return this.studentList.filter(x => x.parentWhatsAppPhone && x.parentWhatsAppPhone.replace(/\D/g, '').endsWith(target)).length > 1;
  }

  buildNormalMessage(inv: FeeReminderDispatchItem): string {
    const inst = this.activeInstituteName;
    const sName = inv.studentName || 'Student';
    const roll = inv.rollNumber || 'N/A';
    const cls = this.cleanClassLabel(inv.className) || 'General';
    const scope = this.getScopeBadgeLabel(inv);
    const amt = inv.dueAmount != null ? inv.dueAmount : 0;
    const paid = inv.paidAmount || 0;
    const total = inv.totalAmount || (paid + amt);
    const invNo = inv.invoiceNumber || 'INV';

    const rawDueDate3 = inv.dueDate ? new Date(inv.dueDate) : null;
    const todayStart3 = new Date();
    todayStart3.setHours(0, 0, 0, 0);
    const isOverdue3 = rawDueDate3 ? rawDueDate3 < todayStart3 : false;
    const dDate = rawDueDate3
      ? rawDueDate3.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '';
    const hasMultiMonthOverdue3 = !!(inv.overdueMonthsCount && inv.overdueMonthsCount > 1 && inv.overdueFromHi && inv.overdueToHi);
    const dateNotice = hasMultiMonthOverdue3
      ? `\n⚠️ *बकाया अवधि: ${inv.overdueFromHi} से ${inv.overdueToHi} तक (OVERDUE)${inv.upcomingHi ? ' + ' + inv.upcomingHi : ''} — ${dDate} से भुगतान लंबित है।*\n`
      : dDate
        ? isOverdue3
          ? `\n⚠️ *देय तिथि ${dDate} बीत चुकी है — फीस अभी भी बकाया है (OVERDUE)।*\n`
          : `\n📅 नियत देय तिथि (Due Date): *${dDate}*\n`
        : '';

    const urgencyNotice = isOverdue3
      ? `\n🚨 *अत्यावश्यक:* फीस जमा करने की अंतिम तिथि निकल चुकी है। कृपया अविलंब फीस जमा कराएं।\n`
      : '';

    if (this.hasFamilySiblings(inv) && amt > 0) {
      const members = inv.familyMembers!;
      const pGreet = inv.parentName ? `आदरणीय ${inv.parentName} जी,` : 'आदरणीय अभिभावक जी,';
      const listBlock = this.formatFamilyListHi(members);
      const famTotalsHi = paid > 0
        ? `📊 *संयुक्त पारिवारिक खाता सारांश:*\n• कुल शुल्क (Total Billed): ₹${this.fmtInr(total)}\n• कुल जमा (Total Paid): ₹${this.fmtInr(paid)}\n• कुल शेष बकाया (Net Due): *₹${this.fmtInr(amt)}*`
        : `💰 *कुल पारिवारिक बकाया राशि: ₹${this.fmtInr(amt)}*`;
      return `*COMBINED FAMILY FEE REMINDER*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\n${pGreet}\nसादर प्रणाम।\n\nसंस्थान के रिकॉर्ड अनुसार आपके बच्चों (*${members.length} भाई-बहन*) के शुल्क खाते का विवरण इस प्रकार है:\n\n${listBlock}\n\n${famTotalsHi}${dateNotice}${urgencyNotice}\nबच्चों की नियमित पढ़ाई और आगामी परीक्षाओं की सुचारू निरंतरता हेतु कृपया शेष फीस समय पर संस्थान कार्यालय में जमा कराएं अथवा ऑनलाइन माध्यम से भुगतान करें।${this.buildSlipSection(inv)}\n\nसधन्यवाद,\n*${inst} (Accounts Office)*${this.contactFooterHi}`;
    }

    if (amt === 0 || inv.status === 'Paid') {
      return `*FEE PAYMENT ACKNOWLEDGEMENT*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nआदरणीय अभिभावक जी,\n सादर प्रणाम।\n\nसंस्थान के रिकॉर्ड अनुसार आपके बच्चे *${sName}* (कक्षा/बैच: *${cls}* | Roll: *${roll}* | विभाग: *${scope}*) की फीस *₹${this.fmtInr(paid || total)}* (इनवॉइस: #${invNo}) सफलतापूर्वक प्राप्त हो चुकी है। वर्तमान में कोई बकाया शेष नहीं है।\n\nसमय पर भुगतान हेतु आपका हार्दिक धन्यवाद।${this.buildSlipSection(inv)}\n\nसधन्यवाद,\n*${inst} (Accounts Office)*${this.contactFooterHi}`;
    }

    const feeSentence = paid > 0
      ? `संस्थान के रिकॉर्ड अनुसार आपके बच्चे *${sName}* (कक्षा/बैच: *${cls}* | Roll: *${roll}* | विभाग: *${scope}*) की कुल फीस *₹${this.fmtInr(total)}* में से कुल *₹${this.fmtInr(paid)}* जमा हो चुकी है तथा शेष बकाया राशि *₹${this.fmtInr(amt)}* देय है।`
      : `संस्थान के रिकॉर्ड अनुसार आपके बच्चे *${sName}* (कक्षा/बैच: *${cls}* | Roll: *${roll}* | विभाग: *${scope}*) की फीस *₹${this.fmtInr(amt)}* देय है।`;

    return `*FEE REMINDER NOTICE*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nआदरणीय अभिभावक जी,\nसादर प्रणाम।\n\n${feeSentence}${dateNotice}${urgencyNotice}\nबच्चे की नियमित पढ़ाई, उपस्थिति और आगामी परीक्षाओं की सुचारू निरंतरता हेतु कृपया शेष फीस समय पर संस्थान कार्यालय में जमा कराएं अथवा ऑनलाइन माध्यम से भुगतान करें।${this.buildSlipSection(inv)}\n\nसधन्यवाद,\n*${inst} (Accounts Office)*${this.contactFooterHi}`;
  }

  togglePlaySpeech(): void {
    if (this.isPlayingAudio) {
      this.stopAudio();
    } else {
      this.playCurrentMessageSpeech();
    }
  }

  stopAudio(): void {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch (e) {
        console.warn('Audio pause error', e);
      }
      this.activeAudio = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        console.warn('Speech cancel error', e);
      }
    }
    this.isPlayingAudio = false;
    this.isLoadingVoice = false;
    this.activeUtterance = null;
    this.cdr.markForCheck();
  }

  /** Builds a crystal-clear, smart natural spoken announcement for voice playback (pure speech, no emojis/markdown/URLs) */
  buildNaturalSpokenScript(): string {
    const s = this.targetSingle;
    const isHindi = this.speechLang === 'hi-IN';
    const inst = this.activeInstituteName;

    if (!s) {
      return this.cleanTextForNaturalSpeech(this.activeMessageText);
    }

    const sName = s.studentName || (isHindi ? 'विद्यार्थी' : 'Student');
    const amt = Math.round(s.dueAmount != null ? s.dueAmount : 0);
    const paid = Math.round(Number(s.paidAmount) || 0);
    const total = Math.round(Number(s.totalAmount) || (paid + amt));

    if (this.hasFamilySiblings(s) && amt > 0) {
      const members = s.familyMembers!;
      const parentHi = s.parentName ? `${s.parentName} जी` : 'अभिभावक जी';
      const parentEn = s.parentName || 'respected parent';
      if (isHindi) {
        const spokenList = this.formatFamilySpokenHi(members);
        const totalSummaryHi = paid > 0
          ? `इस प्रकार कुल पारिवारिक शुल्क ${total} रुपए में से ${paid} रुपए जमा हो चुके हैं तथा कुल संयुक्त बकाया राशि ${amt} रुपए देय है।`
          : `इस प्रकार कुल संयुक्त पारिवारिक बकाया राशि ${amt} रुपए देय है।`;
        return `नमस्ते ${parentHi}! ${inst} से सादर अनुरोध है। संस्थान रिकॉर्ड के अनुसार, आपके बच्चों — ${spokenList} — ${totalSummaryHi} कृपया बच्चों की नियमित पढ़ाई और परीक्षा की निरंतरता के लिए बकाया फीस समय पर संस्थान काउंटर पर या ऑनलाइन यू पी आई के माध्यम से जमा कराने का कष्ट करें। धन्यवाद!`;
      } else {
        const spokenList = this.formatFamilySpokenEn(members);
        const totalSummaryEn = paid > 0
          ? `out of a combined total of ${total} rupees, ${paid} rupees have been paid, leaving a net combined balance due of ${amt} rupees.`
          : `the combined family total due is ${amt} rupees.`;
        return `Hello ${parentEn}! This is an important fee reminder from ${inst}. As per our records, for your children — ${spokenList} — ${totalSummaryEn} Kindly clear the pending dues at your earliest convenience via online UPI or at the campus accounts desk. Thank you!`;
      }
    }

    if (amt === 0 || s.status === 'Paid') {
      if (isHindi) {
        return `नमस्ते अभिभावक जी! ${inst} से सादर प्रणाम। आपके बच्चे ${sName} की फीस प्राप्त हो चुकी है। संस्थान में वर्तमान में कोई बकाया शेष नहीं है। समय पर भुगतान के लिए आपका बहुत-बहुत धन्यवाद!`;
      } else {
        return `Hello respected parent! Greetings from ${inst}. We have received the fee payment for your ward ${sName}. There are currently no pending dues. Thank you for your timely payment!`;
      }
    }

    const rawDueDate = s.dueDate ? new Date(s.dueDate) : null;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const isOverdue = rawDueDate ? rawDueDate < todayStart : false;
    const isMultiMonthOverdue = !!(s.overdueMonthsCount && s.overdueMonthsCount > 1 && s.overdueFromHi && s.overdueToHi);

    if (isHindi) {
      let datePhrase = '';
      if (rawDueDate) {
        const day = rawDueDate.getDate();
        const months = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
        const month = months[rawDueDate.getMonth()];
        const yr = rawDueDate.getFullYear();
        datePhrase = `${day} ${month} ${yr}`;
      }

      const paidDuePhraseHi = paid > 0
        ? `कुल शुल्क ${total} रुपए में से ${paid} रुपए जमा हो चुके हैं तथा शेष बकाया राशि ${amt} रुपए देय है`
        : `कुल बकाया फीस राशि ${amt} रुपए देय है`;

      if (isMultiMonthOverdue) {
        const upcomingClause = s.upcomingHi ? ` और ${s.upcomingHi}` : '';
        return `नमस्ते अभिभावक जी! ${inst} से सादर अनुरोध है। संस्थान रिकॉर्ड के अनुसार, आपके बच्चे ${sName} की ${s.overdueFromHi} से ${s.overdueToHi} तक की बकाया${upcomingClause} सहित, ${paidDuePhraseHi}। यह एक अत्यावश्यक सूचना है। कृपया अविलंब बकाया फीस का भुगतान करें, ताकि बच्चे की नियमित पढ़ाई और परीक्षा में कोई रुकावट न आए। आप संस्थान काउंटर पर आकर या ऑनलाइन यू पी आई के माध्यम से तुरंत भुगतान कर सकते हैं। धन्यवाद!`;
      }

      const overduePhrase = isOverdue && datePhrase
        ? `जिसका भुगतान ${datePhrase} से लंबित है, और फीस अभी तक बकाया है।`
        : (datePhrase ? `जिसकी अंतिम तिथि ${datePhrase} है।` : '');

      const urgencyPhrase = isOverdue
        ? `यह एक अत्यावश्यक सूचना है। कृपया अविलंब बकाया फीस का भुगतान करें, ताकि बच्चे की नियमित पढ़ाई और परीक्षा में कोई रुकावट न आए।`
        : `कृपया नियत समय पर फीस जमा कराने का कष्ट करें।`;

      return `नमस्ते अभिभावक जी! ${inst} से सादर अनुरोध है। संस्थान रिकॉर्ड के अनुसार, आपके बच्चे ${sName} की ${paidDuePhraseHi}। ${overduePhrase} ${urgencyPhrase} आप संस्थान काउंटर पर आकर या ऑनलाइन यू पी आई के माध्यम से तुरंत भुगतान कर सकते हैं। धन्यवाद!`;
    } else {
      const paidDuePhraseEn = paid > 0
        ? `out of total fees of ${total} rupees, ${paid} rupees have been paid and the remaining balance due is ${amt} rupees`
        : `an outstanding fee amount of ${amt} rupees is due`;

      if (s.overdueMonthsCount && s.overdueMonthsCount > 1 && s.overdueFromEn && s.overdueToEn) {
        const upcomingClauseEn = s.upcomingEn ? ` including ${s.upcomingEn}` : '';
        return `Hello respected parent! This is an important notification from ${inst}. As per our records, for your ward ${sName}, for overdue fees from ${s.overdueFromEn} to ${s.overdueToEn}${upcomingClauseEn}, ${paidDuePhraseEn}. This is an urgent reminder. Please clear the pending fee immediately to ensure your child's classes and examinations continue smoothly. You can make the payment conveniently via online UPI or at the campus accounts desk. Thank you!`;
      }

      const dDate = rawDueDate
        ? rawDueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
        : '';

      const overduePhrase = isOverdue && dDate
        ? `Payment has been overdue since ${dDate}.`
        : (dDate ? `The due date is ${dDate}.` : '');

      const urgencyPhrase = isOverdue
        ? `This is an urgent reminder. Please clear the pending fee immediately to ensure your child's classes and examinations continue smoothly.`
        : `Kindly ensure timely fee clearance.`;

      return `Hello respected parent! This is an important notification from ${inst}. As per our records, for your ward ${sName}, ${paidDuePhraseEn}. ${overduePhrase} ${urgencyPhrase} You can make the payment conveniently via online UPI or at the campus accounts desk. Thank you!`;
    }
  }

  /** Cleans up raw WhatsApp markdown, emojis, URLs, and technical codes for smooth TTS reading */
  cleanTextForNaturalSpeech(text: string): string {
    if (!text) return '';
    const isHindi = this.speechLang === 'hi-IN';
    return text
      // 1. Remove URLs
      .replace(/https?:\/\/\S+/gi, '')
      // 2. Remove emojis (pictographs, symbols, flags)
      .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
      // 3. Remove header titles like *OFFICIAL FEE DUE VOICE REMINDER*, *FEE DUE INVOICE REMINDER*
      .replace(/\*+(?:OFFICIAL|FEE DUE|INVOICE|PAYMENT|REMINDER|NOTICE)[^*]*\*+/gi, '')
      // 4. Remove divider lines and markdown symbols
      .replace(/[━─_=~*#•|`]/g, ' ')
      // 5. Remove technical IDs and roll codes that sound noisy
      .replace(/#?INV-[\w-]+/gi, '')
      .replace(/Roll:\s*[\w-]+/gi, '')
      // 6. Remove parenthetical link hints: (लिंक पर क्लिक करके...)
      .replace(/\(लिंक[^)]*\)/gi, '')
      // 7. Natural phonetic replacements
      .replace(/₹\s*(\d+)/g, isHindi ? '$1 रुपए' : '$1 rupees')
      .replace(/\bUPI\b/gi, isHindi ? 'यू पी आई' : 'U P I')
      .replace(/\bOVERDUE\b/gi, isHindi ? 'समय सीमा समाप्त' : 'overdue')
      .replace(/\s+/g, ' ')
      .trim();
  }

  playCurrentMessageSpeech(): void {
    this.stopAudio();

    // Priority 1: High-fidelity AI Neural Voice from backend (Madhur Neural = genuine Gents/Male, Swara Neural = Ladies)
    if (this.targetSingle && this.feeRecoveryService) {
      const { key, req } = this.buildVoicePreviewPayload(this.targetSingle);

      // Instant 0ms playback if already pre-warmed / cached!
      const cachedBase64 = this.voiceAudioCache.get(key);
      if (cachedBase64) {
        this.isLoadingVoice = false;
        this.isPlayingAudio = true;
        this.cdr.markForCheck();
        this.playAudioBase64(cachedBase64);
        return;
      }

      this.isLoadingVoice = true;
      this.isPlayingAudio = true;
      this.cdr.markForCheck();

      this.feeRecoveryService.previewVoice(req).subscribe({
        next: (res) => {
          this.isLoadingVoice = false;
          if (res?.audioBase64) {
            this.voiceAudioCache.set(key, res.audioBase64);
            this.playAudioBase64(res.audioBase64);
          } else {
            this.playLocalWebSpeech();
          }
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.warn('previewVoice API error, falling back to local TTS', err);
          this.isLoadingVoice = false;
          this.playLocalWebSpeech();
        }
      });
      return;
    }

    // Fallback: If no single target or service unavailable, use local browser speech
    this.playLocalWebSpeech();
  }

  playLocalWebSpeech(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.confirmDialog.alert('Speech Unsupported', 'Speech synthesis is not supported on this browser device.', 'warning');
      this.isPlayingAudio = false;
      this.cdr.markForCheck();
      return;
    }

    // Use clean natural spoken script for voice mode or clean the active message
    let spokenText = '';
    if (this.messageType === 'voice' && this.targetSingle) {
      spokenText = this.buildNaturalSpokenScript();
    } else {
      const rawText = this.activeMessageText || (this.targetSingle ? this.buildVoiceMessage(this.targetSingle) : '');
      spokenText = this.cleanTextForNaturalSpeech(rawText);
    }

    if (!spokenText.trim()) {
      this.isPlayingAudio = false;
      this.cdr.markForCheck();
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = this.speechLang;
      utterance.rate = this.speechRate ?? 1.0;

      // Refresh voices list in case Chrome loaded them after init
      const freshVoices = window.speechSynthesis.getVoices();
      if (freshVoices.length > 0) {
        this.availableVoices = freshVoices;
      }

      const voices = this.availableVoices.length > 0 ? this.availableVoices : freshVoices;
      if (voices.length > 0) {
        const isHindi = this.speechLang === 'hi-IN';

        if (isHindi) {
          const hiVoices = voices.filter(v => v.lang.toLowerCase().startsWith('hi'));
          const pool = hiVoices.length > 0 ? hiVoices : voices;

          if (this.selectedVoiceGender === 'Female') {
            // Swara: Natural online voice > Google हिन्दी > Kalpana > Heera > female > any Hindi
            const fVoice = pool.find(v => /swara/i.test(v.name))
              ?? pool.find(v => /google\s*हिन्दी/i.test(v.name))
              ?? pool.find(v => /kalpana|heera/i.test(v.name))
              ?? pool.find(v => /female/i.test(v.name))
              ?? pool[0];
            if (fVoice) utterance.voice = fVoice;
            utterance.pitch = 1.02; // Clean, natural, friendly female tone
          } else {
            // Madhur: Dedicated male voice if installed, else deep masculine pitch 0.72
            const mVoice = pool.find(v => /madhur/i.test(v.name))
              ?? pool.find(v => /hemant/i.test(v.name))
              ?? pool.find(v => /\bmale\b/i.test(v.name) && !/female/i.test(v.name))
              ?? pool.find(v => /google\s*हिन्दी/i.test(v.name))
              ?? pool[pool.length > 1 ? 1 : 0]
              ?? pool[0];
            if (mVoice) utterance.voice = mVoice;
            const isDedicatedMale = mVoice && /madhur|hemant|\bmale\b/i.test(mVoice.name);
            utterance.pitch = isDedicatedMale ? 1.0 : 0.72; // 0.72 lowers female voice into authentic male register
          }
        } else {
          // English mode
          const enVoices = voices.filter(v => v.lang.toLowerCase().startsWith('en'));
          const pool = enVoices.length > 0 ? enVoices : voices;

          if (this.selectedVoiceGender === 'Female') {
            const fVoice = pool.find(v => /neerja|zira|samantha/i.test(v.name))
              ?? pool.find(v => /google uk english female|google us english/i.test(v.name))
              ?? pool.find(v => /female/i.test(v.name))
              ?? pool[0];
            if (fVoice) utterance.voice = fVoice;
            utterance.pitch = 1.02;
          } else {
            const mVoice = pool.find(v => /prabhat|david|mark|george/i.test(v.name))
              ?? pool.find(v => /google uk english male/i.test(v.name))
              ?? pool.find(v => /\bmale\b/i.test(v.name))
              ?? pool[0];
            if (mVoice) utterance.voice = mVoice;
            utterance.pitch = 0.94;
          }
        }
      }

      utterance.onstart = () => {
        this.isPlayingAudio = true;
        this.isLoadingVoice = false;
        this.cdr.markForCheck();
      };

      utterance.onend = () => {
        this.isPlayingAudio = false;
        this.activeUtterance = null;
        this.cdr.markForCheck();
      };

      utterance.onerror = (e) => {
        console.warn('Speech error', e);
        this.isPlayingAudio = false;
        this.activeUtterance = null;
        this.cdr.markForCheck();
      };

      this.activeUtterance = utterance;
      // Stagger slightly to allow audio device initialization
      setTimeout(() => {
        window.speechSynthesis.speak(utterance);
      }, 50);
    } catch (err) {
      console.warn('Speech error', err);
      this.isPlayingAudio = false;
      this.activeUtterance = null;
      this.cdr.markForCheck();
    }
  }

  downloadVoiceAudio(): void {
    if (this.isDownloadingAudio || !this.targetSingle) return;
    const { key, req } = this.buildVoicePreviewPayload(this.targetSingle);
    const cachedBase64 = this.voiceAudioCache.get(key);
    if (cachedBase64) {
      this.triggerAudioDownload(cachedBase64, `Voice_Reminder_${this.targetSingle.studentName.replace(/\s+/g, '_')}.mp3`);
      this.confirmDialog.alert('Audio Downloaded', 'MP3 voice note downloaded successfully. You can attach it directly into WhatsApp chat.', 'success');
      return;
    }

    this.isDownloadingAudio = true;
    this.cdr.markForCheck();

    if (this.feeRecoveryService) {
      this.feeRecoveryService.previewVoice(req).subscribe({
        next: (res) => {
          this.isDownloadingAudio = false;
          if (res?.audioBase64) {
            this.voiceAudioCache.set(key, res.audioBase64);
            this.triggerAudioDownload(res.audioBase64, `Voice_Reminder_${this.targetSingle?.studentName.replace(/\s+/g, '_')}.mp3`);
            this.confirmDialog.alert('Audio Downloaded', 'MP3 voice note downloaded successfully. You can attach it directly into WhatsApp chat.', 'success');
          } else {
            this.confirmDialog.alert('Voice Note Ready', 'Speech audio is ready. You can listen directly using the Play Voice button.', 'info');
          }
          this.cdr.markForCheck();
        },
        error: () => {
          this.isDownloadingAudio = false;
          this.confirmDialog.alert('Voice Note Ready', 'Speech audio is ready. You can listen directly using the Play Voice button.', 'info');
          this.cdr.markForCheck();
        }
      });
    } else {
      this.isDownloadingAudio = false;
      this.confirmDialog.alert('Voice Note Ready', 'Speech audio is ready. You can listen directly using the Play Voice button.', 'info');
      this.cdr.markForCheck();
    }
  }

  private triggerAudioDownload(base64: string, filename: string): void {
    try {
      const byteCharacters = atob(base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.warn('Error downloading audio:', e);
    }
  }

  private bulkKey(s: FeeReminderDispatchItem): string {
    return (s.studentId || s.id || s.invoiceNumber || s.studentName || '').trim().toLowerCase();
  }

  hasValidWhatsAppPhone(phone?: string | null): boolean {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return true;
    if (digits.length === 11 && digits.startsWith('0')) return true;
    return digits.length >= 10 && digits.length <= 15;
  }

  private setupBulkFormListeners(): void {
    this.bulkFilterForm.get('academicScope')?.valueChanges.subscribe(() => {
      const validClsIds = new Set(this.filteredBulkClasses.map(c => c.id));
      const curClassId = this.bulkFilterForm.get('classId')?.value;
      if (curClassId && !validClsIds.has(curClassId)) {
        this.bulkFilterForm.patchValue({ classId: '', sectionId: '', batchId: '' }, { emitEvent: false });
      }
      if (this.bulkFilterForm.get('academicScope')?.value === 'School') {
        this.bulkFilterForm.patchValue({ batchId: '' }, { emitEvent: false });
      } else if (this.bulkFilterForm.get('academicScope')?.value === 'Coaching') {
        this.bulkFilterForm.patchValue({ sectionId: '' }, { emitEvent: false });
      }
      if (this.data.liveSyncFromServer) {
        queueMicrotask(() => this.loadBulkDefaultersFromServer());
      } else {
        this.cdr.markForCheck();
      }
    });

    this.bulkFilterForm.get('classId')?.valueChanges.subscribe(() => {
      this.bulkFilterForm.patchValue({ sectionId: '' }, { emitEvent: false });
      const curBatchId = this.bulkFilterForm.get('batchId')?.value;
      if (curBatchId && !this.filteredBulkBatches.some(b => b.id === curBatchId)) {
        this.bulkFilterForm.patchValue({ batchId: '' }, { emitEvent: false });
      }
      if (this.data.liveSyncFromServer) {
        queueMicrotask(() => this.loadBulkDefaultersFromServer());
      } else {
        this.cdr.markForCheck();
      }
    });

    this.bulkFilterForm.get('sectionId')?.valueChanges.subscribe(() => {
      if (this.data.liveSyncFromServer) {
        queueMicrotask(() => this.loadBulkDefaultersFromServer());
      } else {
        this.cdr.markForCheck();
      }
    });

    this.bulkFilterForm.get('batchId')?.valueChanges.subscribe(() => {
      if (this.data.liveSyncFromServer) {
        queueMicrotask(() => this.loadBulkDefaultersFromServer());
      } else {
        this.cdr.markForCheck();
      }
    });

    this.bulkFilterForm.get('suspendedFilter')?.valueChanges.subscribe(() => {
      if (this.data.liveSyncFromServer) {
        queueMicrotask(() => this.loadBulkDefaultersFromServer());
      } else {
        this.cdr.markForCheck();
      }
    });

    this.bulkFilterForm.get('searchTerm')?.valueChanges
      .pipe(debounceTime(120), distinctUntilChanged())
      .subscribe(() => this.cdr.markForCheck());

    this.bulkFilterForm.get('hideSentToday')?.valueChanges.subscribe(() => this.cdr.markForCheck());
    this.bulkFilterForm.get('onlyValidPhone')?.valueChanges.subscribe(() => this.cdr.markForCheck());
    this.bulkFilterForm.get('autoDownloadVoiceMp3')?.valueChanges.subscribe(() => this.cdr.markForCheck());
  }

  loadBulkDefaultersFromServer(): void {
    const seq = ++this.bulkLoadSeq;
    this.loadingBulkDefaulters = true;
    this.cdr.markForCheck();

    const v = this.bulkFilterForm.getRawValue();
    this.coachingService.getUrgentFeeReminders(
      0,
      1000,
      '',
      v.academicScope || 'All',
      v.classId || '',
      'dueamount',
      'desc',
      {
        sectionId: v.sectionId || undefined,
        batchId: v.batchId || undefined,
        suspendedFilter: (v.suspendedFilter || 'active') as 'active' | 'include' | 'only',
        fetchAll: true
      }
    ).subscribe({
      next: (res: any) => {
        if (seq !== this.bulkLoadSeq) return;
        const items: FeeReminderDispatchItem[] = (res?.items || []).map((x: any) => ({
          ...x,
          dispatched: x.alreadyRemindedToday || false
        }));
        this.studentList = items;

        // Preserve all selected checkboxes across Class / Section / Batch / Suspended switches;
        // only refresh live row metadata for already-selected students.
        for (const item of items) {
          const key = this.bulkKey(item);
          if (this.selectedBulkMap.has(key)) {
            this.selectedBulkMap.set(key, item);
          }
        }

        this.loadingBulkDefaulters = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (seq !== this.bulkLoadSeq) return;
        this.loadingBulkDefaulters = false;
        this.cdr.markForCheck();
      }
    });
  }

  get filteredStudentList(): FeeReminderDispatchItem[] {
    const v = this.bulkFilterForm?.getRawValue() || {};
    const q = (v.searchTerm || '').trim().toLowerCase();
    const hideSent = !!v.hideSentToday;
    const onlyValid = !!v.onlyValidPhone;
    const susp = (v.suspendedFilter || 'active').toLowerCase();
    const digits = q.replace(/\D/g, '');

    return this.studentList.filter(s => {
      if (hideSent && (s.alreadyRemindedToday || s.dispatched)) return false;
      if (onlyValid && !this.hasValidWhatsAppPhone(s.parentWhatsAppPhone)) return false;
      if (!this.data.liveSyncFromServer) {
        if (v.classId) {
          const selClsName = this.schoolClasses.find(c => c.id === v.classId)?.name?.toLowerCase();
          const matchesId = s.classId === v.classId;
          const matchesName = !!selClsName && (s.className || '').toLowerCase().includes(selClsName);
          if (!matchesId && !matchesName) return false;
        }
        if (v.sectionId && s.sectionId && s.sectionId !== v.sectionId) return false;
        if (v.batchId && s.batchId && s.batchId !== v.batchId) return false;
        if (susp === 'active' && s.isSuspended) return false;
        if (susp === 'only' && !s.isSuspended) return false;
      }
      if (!q) return true;
      return (s.studentName || '').toLowerCase().includes(q) ||
        (s.className || '').toLowerCase().includes(q) ||
        (s.rollNumber || '').toLowerCase().includes(q) ||
        (s.invoiceNumber || '').toLowerCase().includes(q) ||
        (digits.length >= 3 && (s.parentWhatsAppPhone || '').replace(/\D/g, '').includes(digits)) ||
        (s.parentWhatsAppPhone || '').toLowerCase().includes(q);
    });
  }

  get sentTodayCount(): number {
    return this.studentList.filter(s => s.alreadyRemindedToday || s.dispatched).length;
  }

  isBulkStudentSelected(s: FeeReminderDispatchItem): boolean {
    return this.selectedBulkMap.has(this.bulkKey(s));
  }

  get isAllSelected(): boolean {
    const visible = this.filteredStudentList;
    return visible.length > 0 && visible.every(s => this.isBulkStudentSelected(s));
  }

  get isPartiallySelected(): boolean {
    const visible = this.filteredStudentList;
    const count = visible.filter(s => this.isBulkStudentSelected(s)).length;
    return count > 0 && count < visible.length;
  }

  get selectedCount(): number {
    return this.selectedBulkMap.size;
  }

  get selectedWithPhoneCount(): number {
    let cnt = 0;
    for (const s of this.selectedBulkMap.values()) {
      if (this.hasValidWhatsAppPhone(s.parentWhatsAppPhone)) cnt++;
    }
    return cnt;
  }

  get selectedInvalidPhoneCount(): number {
    return Math.max(0, this.selectedBulkMap.size - this.selectedWithPhoneCount);
  }

  get selectedTotalDue(): number {
    let sum = 0;
    for (const s of this.selectedBulkMap.values()) {
      sum += Number(s.dueAmount) || 0;
    }
    return sum;
  }

  toggleSelectAll(checked: boolean): void {
    this.hasManualBulkSelection = true;
    for (const s of this.filteredStudentList) {
      const k = this.bulkKey(s);
      if (checked) {
        this.selectedBulkMap.set(k, s);
      } else {
        this.selectedBulkMap.delete(k);
      }
    }
    this.cdr.markForCheck();
  }

  toggleBulkStudent(s: FeeReminderDispatchItem, checked: boolean): void {
    this.hasManualBulkSelection = true;
    const k = this.bulkKey(s);
    if (checked) {
      this.selectedBulkMap.set(k, s);
    } else {
      this.selectedBulkMap.delete(k);
    }
    this.cdr.markForCheck();
  }

  clearAllBulkSelections(): void {
    this.hasManualBulkSelection = true;
    this.selectedBulkMap.clear();
    this.cdr.markForCheck();
  }

  clearBulkSearch(): void {
    this.bulkFilterForm.patchValue({ searchTerm: '' });
  }

  clearBulkFilters(): void {
    this.bulkFilterForm.patchValue({
      academicScope: this.hasSchoolModule && !this.hasCoachingModule ? 'School' : 'All',
      classId: '',
      sectionId: '',
      batchId: '',
      suspendedFilter: 'active',
      searchTerm: '',
      hideSentToday: false,
      onlyValidPhone: false
    });
  }

  splitInvoiceParts(invNo?: string): { main: string; extra?: string } {
    const raw = (invNo || 'INV').trim();
    const match = raw.match(/^(.*?)\s*\(\+(\d+)(?:\s*more)?\)$/i);
    if (match) {
      return { main: match[1].trim(), extra: `+${match[2]} bills` };
    }
    return { main: raw };
  }

  onStudentSelectChange(): void {
    this.cdr.markForCheck();
  }

  copyCurrentMessage(): void {
    if (!this.activeMessageText) return;
    navigator.clipboard.writeText(this.activeMessageText).then(() => {
      this.confirmDialog.alert('Copied!', 'WhatsApp message copied to clipboard.', 'success');
    });
  }

  dispatchSingleWhatsApp(inv: FeeReminderDispatchItem): void {
    this.stopAudio();
    if (!this.hasValidWhatsAppPhone(inv.parentWhatsAppPhone)) {
      this.confirmDialog.alert('Invalid Phone', 'Valid 10-digit parent WhatsApp phone number is required for this student.', 'warning');
      return;
    }

    // When Voice Message mode is selected, automatically download the audio MP3 file to attach in WhatsApp chat
    if (this.messageType === 'voice') {
      this.downloadVoiceAudio();
    }

    const msg = this.activeMessageText || (
      this.messageType === 'invoice' ? this.buildInvoiceMessage(inv) :
      (this.messageType === 'normal' ? this.buildNormalMessage(inv) : this.buildVoiceMessage(inv))
    );

    this.coachingService.logReminderDispatched({
      studentId: inv.studentId || inv.id || '',
      studentName: inv.studentName,
      recipientPhone: inv.parentWhatsAppPhone,
      reminderType: 'WhatsApp',
      invoiceId: inv.id
    }).subscribe({ error: () => {} });

    this.authService.openManualWhatsApp(inv.parentWhatsAppPhone, msg);
    inv.dispatched = true;
    inv.alreadyRemindedToday = true;
    this.cdr.markForCheck();

    // Auto-close dialog smoothly after launching WhatsApp (allow download initiation if voice)
    const closeDelay = this.messageType === 'voice' ? 900 : 450;
    setTimeout(() => {
      this.dialogRef.close({ dispatched: true });
    }, closeDelay);
  }

  sendSingleFromBulk(s: FeeReminderDispatchItem): void {
    if (!this.hasValidWhatsAppPhone(s.parentWhatsAppPhone)) {
      this.confirmDialog.alert('Invalid Phone', `Valid 10-digit WhatsApp phone is required for ${s.studentName}.`, 'warning');
      return;
    }

    if (this.messageType === 'voice' && !!this.bulkFilterForm.get('autoDownloadVoiceMp3')?.value) {
      this.downloadVoiceAudioForItem(s);
    }

    const msg = this.messageType === 'invoice' ? this.buildInvoiceMessage(s) :
      (this.messageType === 'normal' ? this.buildNormalMessage(s) : this.buildVoiceMessage(s));

    this.coachingService.logReminderDispatched({
      studentId: s.studentId || s.id || '',
      studentName: s.studentName,
      recipientPhone: s.parentWhatsAppPhone,
      reminderType: this.messageType === 'voice' ? 'AI Voice' : 'WhatsApp',
      invoiceId: s.id
    }).subscribe({ error: () => {} });

    this.authService.openManualWhatsApp(s.parentWhatsAppPhone, msg);
    s.dispatched = true;
    s.alreadyRemindedToday = true;
    this.selectedBulkMap.delete(this.bulkKey(s));
    this.cdr.markForCheck();
  }

  private downloadVoiceAudioForItem(s: FeeReminderDispatchItem): void {
    if (!this.feeRecoveryService) return;
    const rawDueDate = s.dueDate ? new Date(s.dueDate) : null;
    const dueDay = rawDueDate ? rawDueDate.getDate() : 10;
    const monthName = rawDueDate
      ? rawDueDate.toLocaleString('en-IN', { month: 'long', year: 'numeric' })
      : new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    this.feeRecoveryService.previewVoice({
      parentName: s.parentName || 'अभिभावक',
      studentName: s.studentName,
      className: this.cleanClassLabel(s.className) || 'General',
      dueAmount: s.dueAmount != null ? s.dueAmount : 0,
      dueDay,
      monthName,
      instituteName: this.activeInstituteName,
      voiceGender: this.selectedVoiceGender
    }).subscribe({
      next: (res) => {
        if (res?.audioBase64) {
          this.triggerAudioDownload(res.audioBase64, `Voice_Reminder_${s.studentName.replace(/\s+/g, '_')}.mp3`);
        }
      },
      error: () => {}
    });
  }

  dispatchFirstSelected(): void {
    const visibleNext = this.filteredStudentList.find(
      s => this.isBulkStudentSelected(s) && this.hasValidWhatsAppPhone(s.parentWhatsAppPhone) && !s.dispatched
    );
    if (visibleNext) {
      this.sendSingleFromBulk(visibleNext);
      return;
    }

    const crossClassNext = Array.from(this.selectedBulkMap.values()).find(
      s => this.hasValidWhatsAppPhone(s.parentWhatsAppPhone) && !s.dispatched
    );
    if (crossClassNext) {
      this.sendSingleFromBulk(crossClassNext);
      return;
    }

    const anySelected = Array.from(this.selectedBulkMap.values()).find(
      s => this.hasValidWhatsAppPhone(s.parentWhatsAppPhone)
    );
    if (anySelected) {
      this.sendSingleFromBulk(anySelected);
    } else {
      this.confirmDialog.alert('All Sent', 'All selected students with valid WhatsApp numbers have been dispatched.', 'info');
    }
  }

  bulkSendViaOfficialApi(): void {
    if (this.sendingOfficialBulkApi) return;
    const eligible = Array.from(this.selectedBulkMap.values()).filter(
      s => this.hasValidWhatsAppPhone(s.parentWhatsAppPhone) && !!(s.studentId || s.id)
    );
    if (eligible.length === 0) {
      this.bulkApiBanner = {
        tone: 'warning',
        text: 'Please select at least one student with a valid 10-digit parent WhatsApp number.'
      };
      this.cdr.markForCheck();
      return;
    }

    const totalDue = eligible.reduce((acc, s) => acc + (Number(s.dueAmount) || 0), 0);
    this.bulkApiBanner = {
      tone: 'confirm',
      text: `Send Official WhatsApp fee reminders to ${eligible.length} students (Total Due: ₹${this.fmtInr(totalDue)})? Already reminded today will be skipped.`
    };
    this.cdr.markForCheck();
  }

  executeBulkSendViaOfficialApi(): void {
    if (this.sendingOfficialBulkApi) return;
    const eligible = Array.from(this.selectedBulkMap.values()).filter(
      s => this.hasValidWhatsAppPhone(s.parentWhatsAppPhone) && !!(s.studentId || s.id)
    );
    if (eligible.length === 0) {
      this.bulkApiBanner = null;
      return;
    }

    this.sendingOfficialBulkApi = true;
    this.cdr.markForCheck();

    const studentIds = eligible.map(s => (s.studentId || s.id)!).filter(Boolean);
    this.coachingService.bulkSendFeeReminders({
      studentIds,
      voiceGender: this.selectedVoiceGender,
      includeVoiceNote: this.messageType === 'voice'
    }).subscribe({
      next: (res) => {
        this.sendingOfficialBulkApi = false;
        if (res?.wabaConfigured === false) {
          this.hasMetaWabaConfigured = false;
        }
        const sentSet = new Set((res?.sentStudentIds || []).map(id => String(id).toLowerCase()));
        if (sentSet.size > 0) {
          for (const item of this.studentList) {
            if (item.studentId && sentSet.has(item.studentId.toLowerCase())) {
              item.dispatched = true;
              item.alreadyRemindedToday = true;
            }
          }
          for (const [key, item] of Array.from(this.selectedBulkMap.entries())) {
            if (item.studentId && sentSet.has(item.studentId.toLowerCase())) {
              item.dispatched = true;
              item.alreadyRemindedToday = true;
              this.selectedBulkMap.delete(key);
            }
          }
        }
        this.bulkApiBanner = {
          tone: res?.wabaConfigured === false ? 'warning' : 'success',
          text: res?.message || 'Bulk WhatsApp dispatch finished.'
        };
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.sendingOfficialBulkApi = false;
        this.bulkApiBanner = {
          tone: 'warning',
          text: err?.error?.message || 'Unable to complete automated WhatsApp dispatch.'
        };
        this.cdr.markForCheck();
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CONSOLIDATED STUDENT TOTAL DUES & DUE SCOPE SWITCHING (INDIVIDUAL MODE)
  // ─────────────────────────────────────────────────────────────────────────────

  private loadStudentConsolidatedDues(studentId: string): void {
    this.loadingSingleLedger = true;
    this.cdr.markForCheck();

    this.feesService.getStudentLedger(studentId).subscribe({
      next: (ledger) => {
        this.loadedLedger = ledger;
        this.loadingSingleLedger = false;

        // Automatically default to 'student_total' when student has multiple unpaid months
        // (unless siblings combined family dues was already explicitly prepared with >0 sibling balance)
        const hasSibDues = !!(ledger.siblingsInfo?.some(s => (s.balanceDue || 0) > 0));
        const unpaidBills = (ledger.invoices || []).filter(i => i.status !== 'Cancelled' && (i.dueAmount || 0) > 0);
        if (unpaidBills.length > 1 || Number(ledger.totalOutstandingDue || 0) > this.currentInvoiceDueAmount) {
          this.selectDueScope(hasSibDues && this.hasFamilySiblings(this.initialSingleSnapshot) ? 'family_total' : 'student_total');
        } else {
          this.selectDueScope(this.dueScope);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingSingleLedger = false;
        this.cdr.markForCheck();
      }
    });
  }

  selectDueScope(scope: 'current' | 'student_total' | 'family_total'): void {
    if (!this.initialSingleSnapshot || !this.targetSingle) return;
    this.dueScope = scope;

    const base = this.initialSingleSnapshot;
    const ledger = this.loadedLedger;
    const pureName = base.primaryStudentName || base.studentName;

    if (scope === 'current') {
      this.targetSingle = {
        ...base,
        studentName: pureName,
        dueAmount: this.currentInvoiceDueAmount,
        paidAmount: Number(base.primaryStudentPaidAmount ?? base.paidAmount ?? 0),
        totalAmount: Number(base.primaryStudentTotalAmount ?? base.totalAmount ?? this.currentInvoiceDueAmount),
        isCombinedFamily: false,
        familyMembers: undefined,
        unpaidInvoicesCount: 1,
        overdueMonthsCount: 1,
        overdueFromEn: undefined,
        overdueToEn: undefined,
        overdueFromHi: undefined,
        overdueToHi: undefined,
        billingPeriodLabel: undefined
      };
    } else if (scope === 'student_total' && ledger) {
      const unpaid = (ledger.invoices || [])
        .filter(i => i.status !== 'Cancelled' && (i.dueAmount || 0) > 0)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

      const totalBilled = unpaid.reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0);
      const totalPaidOnUnpaid = unpaid.reduce((sum, i) => sum + (Number(i.paidAmount) || 0), 0);
      const totalDue = Number(ledger.totalOutstandingDue ?? 0);
      const firstDate = unpaid[0]?.dueDate || base.dueDate;
      const lastDate = unpaid[unpaid.length - 1]?.dueDate || firstDate;

      const fromEn = this.formatMonthEn(firstDate);
      const toEn = this.formatMonthEn(lastDate);
      const fromHi = this.formatMonthHi(firstDate);
      const toHi = this.formatMonthHi(lastDate);
      const periodEn = unpaid.length <= 1 || fromEn === toEn ? fromEn : `${fromEn} – ${toEn}`;

      this.targetSingle = {
        ...base,
        studentName: pureName,
        invoiceNumber: unpaid.length > 1
          ? `${unpaid[0].invoiceNumber} (+${unpaid.length - 1} more)`
          : (unpaid[0]?.invoiceNumber || base.invoiceNumber),
        totalAmount: totalBilled > 0 ? totalBilled : (totalPaidOnUnpaid + totalDue),
        paidAmount: totalPaidOnUnpaid,
        dueAmount: totalDue,
        dueDate: firstDate,
        isCombinedFamily: false,
        familyMembers: undefined,
        unpaidInvoicesCount: unpaid.length || 1,
        overdueMonthsCount: unpaid.length || 1,
        overdueFromEn: fromEn,
        overdueToEn: toEn,
        overdueFromHi: fromHi,
        overdueToHi: toHi,
        billingPeriodLabel: periodEn
      };
    } else if (scope === 'family_total') {
      if (ledger) {
        const unpaid = (ledger.invoices || [])
          .filter(i => i.status !== 'Cancelled' && (i.dueAmount || 0) > 0)
          .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
        const ownDue = Number(ledger.totalOutstandingDue ?? 0);
        const activeSibs = (ledger.siblingsInfo || []).filter(s => (s.balanceDue || 0) > 0);
        const members: FeeReminderSiblingBreakdown[] = [
          {
            studentId: ledger.studentId,
            studentName: ledger.studentName,
            className: ledger.className || ledger.batchName || base.className,
            rollNumber: ledger.rollNumber,
            dueAmount: ownDue,
            unpaidCount: unpaid.length
          },
          ...activeSibs.map(s => ({
            studentId: s.studentId,
            studentName: s.studentName,
            className: s.className || s.batchName || 'General',
            dueAmount: s.balanceDue || 0
          }))
        ];
        const famTotal = Number(ledger.familyTotalDue ?? (ownDue + activeSibs.reduce((a, b) => a + (b.balanceDue || 0), 0)));
        const firstDate = unpaid[0]?.dueDate || base.dueDate;
        const lastDate = unpaid[unpaid.length - 1]?.dueDate || firstDate;
        const fromEn = this.formatMonthEn(firstDate);
        const toEn = this.formatMonthEn(lastDate);

        this.targetSingle = {
          ...base,
          studentName: members.map(m => m.studentName).join(' + '),
          dueAmount: famTotal,
          paidAmount: 0,
          totalAmount: famTotal,
          dueDate: firstDate,
          isCombinedFamily: members.length > 1,
          familyMembers: members.length > 1 ? members : undefined,
          unpaidInvoicesCount: unpaid.length || 1,
          overdueMonthsCount: unpaid.length || 1,
          overdueFromEn: fromEn,
          overdueToEn: toEn,
          overdueFromHi: this.formatMonthHi(firstDate),
          overdueToHi: this.formatMonthHi(lastDate),
          billingPeriodLabel: unpaid.length <= 1 || fromEn === toEn ? fromEn : `${fromEn} – ${toEn}`
        };
      } else {
        this.targetSingle = { ...base };
      }
    }

    this.updateActiveMessage();
    if (this.messageType === 'voice') {
      this.prewarmVoiceAudio();
    }
    this.cdr.markForCheck();
  }

  private formatMonthEn(rawDate: string | Date): string {
    const dt = new Date(rawDate);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      year: 'numeric'
    });
  }

  private formatMonthHi(rawDate: string | Date): string {
    const dt = new Date(rawDate);
    if (isNaN(dt.getTime())) return '';
    const istParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      month: 'numeric',
      year: 'numeric'
    }).formatToParts(dt);
    const monthNum = Number(istParts.find(p => p.type === 'month')?.value || (dt.getMonth() + 1));
    const yr = istParts.find(p => p.type === 'year')?.value || String(dt.getFullYear());
    const hiMonths = ['', 'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
    return `${hiMonths[monthNum] || ''} ${yr}`.trim();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CLASS-WISE WHATSAPP GROUP MESSAGE DISPATCH (MANUAL)
  // ─────────────────────────────────────────────────────────────────────────────

  switchDispatchMode(mode: 'individual' | 'group'): void {
    if (this.dispatchMode === mode) return;
    this.stopAudio();
    this.dispatchMode = mode;
    if (mode === 'group') {
      // Carry active bulk class / section / suspended filters into Group Mode when opened from Bulk
      if (this.isBulkMode) {
        const blk = this.bulkFilterForm.getRawValue();
        this.groupForm.patchValue({
          academicScope: blk.academicScope || 'All',
          classId: blk.classId || '',
          sectionId: blk.sectionId || '',
          batchId: blk.batchId || '',
          suspendedFilter: blk.suspendedFilter || 'active'
        }, { emitEvent: false });
        if (this.groupDataLoaded) {
          this.loadClassDuesSummary();
        }
      }
      if (!this.groupDataLoaded) {
        this.loadGroupFiltersAndDues();
      }
    }
    this.cdr.markForCheck();
  }

  private setupGroupFormListeners(): void {
    const scheduleGroupReload = () => {
      if (!this.isGroupDispatchMode) return;
      queueMicrotask(() => this.loadClassDuesSummary());
    };

    this.groupForm.get('academicScope')?.valueChanges.subscribe(() => {
      const validClsIds = new Set(this.filteredGroupClasses.map(c => c.id));
      const curClassId = this.groupForm.get('classId')?.value;
      if (curClassId && !validClsIds.has(curClassId)) {
        this.groupForm.patchValue({ classId: '', sectionId: '', batchId: '' }, { emitEvent: false });
      }
      if (this.groupForm.get('academicScope')?.value === 'School') {
        this.groupForm.patchValue({ batchId: '' }, { emitEvent: false });
      } else if (this.groupForm.get('academicScope')?.value === 'Coaching') {
        this.groupForm.patchValue({ sectionId: '' }, { emitEvent: false });
      }
      scheduleGroupReload();
    });
    this.groupForm.get('classId')?.valueChanges.subscribe((clsId) => {
      this.groupForm.patchValue({ sectionId: '' }, { emitEvent: false });
      const validBatches = !clsId
        ? this.batches
        : this.batches.filter(b => !b.classId || b.classId === clsId);
      const curBatchId = this.groupForm.get('batchId')?.value;
      if (curBatchId && !validBatches.some(b => b.id === curBatchId)) {
        this.groupForm.patchValue({ batchId: '' }, { emitEvent: false });
      }
      scheduleGroupReload();
    });
    this.groupForm.get('sectionId')?.valueChanges.subscribe(scheduleGroupReload);
    this.groupForm.get('batchId')?.valueChanges.subscribe(scheduleGroupReload);
    this.groupForm.get('suspendedFilter')?.valueChanges.subscribe(scheduleGroupReload);
    this.groupForm.get('onlyOverdue')?.valueChanges.subscribe(scheduleGroupReload);
    this.groupForm.get('showAmount')?.valueChanges.subscribe(() => {
      queueMicrotask(() => this.rebuildGroupWhatsAppMessage());
    });
    this.groupForm.get('lang')?.valueChanges.subscribe(() => {
      queueMicrotask(() => this.rebuildGroupWhatsAppMessage());
    });
    this.groupForm.get('searchTerm')?.valueChanges.subscribe(() => {
      this.cdr.markForCheck();
    });
  }

  private loadSharedFilterCatalogs(loadBulkAfter: boolean = false, loadGroupAfter: boolean = false): void {
    if (this.sharedCatalogsLoaded) {
      if (loadBulkAfter) this.loadBulkDefaultersFromServer();
      if (loadGroupAfter) this.loadClassDuesSummary();
      return;
    }
    this.sharedCatalogsLoaded = true;

    if (this.hasSchoolModule || !this.hasCoachingModule) {
      this.schoolService.getClasses().subscribe({
        next: (classes) => {
          this.schoolClasses = classes || [];
          const currentClsId = this.groupForm.get('classId')?.value;
          if (!currentClsId && this.targetSingle?.className && this.schoolClasses.length > 0) {
            const cleanTarget = this.cleanClassLabel(this.targetSingle.className).toLowerCase();
            const matched = this.schoolClasses.find(c =>
              this.cleanClassLabel(c.name).toLowerCase() === cleanTarget ||
              c.name.toLowerCase().includes(cleanTarget)
            );
            if (matched) {
              this.groupForm.patchValue({ classId: matched.id }, { emitEvent: false });
            }
          }
          if (loadBulkAfter) this.loadBulkDefaultersFromServer();
          if (loadGroupAfter) this.loadClassDuesSummary();
          this.cdr.markForCheck();
        },
        error: () => {
          if (loadBulkAfter) this.loadBulkDefaultersFromServer();
          if (loadGroupAfter) this.loadClassDuesSummary();
        }
      });
    } else {
      if (loadBulkAfter) this.loadBulkDefaultersFromServer();
      if (loadGroupAfter) this.loadClassDuesSummary();
    }

    if (this.hasCoachingModule) {
      this.batchesService.getBatches().subscribe({
        next: (list) => {
          this.batches = list || [];
          this.cdr.markForCheck();
        },
        error: () => {}
      });
    }
  }

  private loadGroupFiltersAndDues(): void {
    this.groupDataLoaded = true;
    this.loadSharedFilterCatalogs(false, true);
  }

  loadClassDuesSummary(): void {
    const reqSeq = ++this.groupLoadSeq;
    this.loadingGroupDues = true;
    this.cdr.markForCheck();

    const v = this.groupForm.getRawValue();
    const branchId = this.authService.selectedBranchId() || undefined;

    this.feesService.getClassDuesSummary({
      classId: v.classId || undefined,
      sectionId: v.sectionId || undefined,
      batchId: v.batchId || undefined,
      branchId,
      academicScope: v.academicScope || 'All',
      suspendedFilter: (v.suspendedFilter || 'active') as 'active' | 'include' | 'only',
      onlyOverdue: !!v.onlyOverdue
    }).subscribe({
      next: (rows) => {
        if (reqSeq !== this.groupLoadSeq) return;
        this.groupStudents = rows || [];
        // Preserve per-student checked/unchecked decisions across class switches
        this.groupSelectedIds = new Set(
          this.groupStudents
            .filter(r => !this.groupUncheckedIds.has(r.studentId))
            .map(r => r.studentId)
        );
        this.loadingGroupDues = false;
        this.rebuildGroupWhatsAppMessage();
        this.cdr.markForCheck();
      },
      error: () => {
        if (reqSeq !== this.groupLoadSeq) return;
        this.groupStudents = [];
        this.groupSelectedIds.clear();
        this.loadingGroupDues = false;
        this.rebuildGroupWhatsAppMessage();
        this.cdr.markForCheck();
      }
    });
  }

  get filteredGroupStudents(): ClassDueSummaryItem[] {
    const q = (this.groupForm?.get('searchTerm')?.value || '').trim().toLowerCase();
    if (!q) return this.groupStudents;
    const digits = q.replace(/\D/g, '');
    return this.groupStudents.filter(st =>
      (st.studentName || '').toLowerCase().includes(q) ||
      (st.rollNumber || '').toLowerCase().includes(q) ||
      (st.parentName || '').toLowerCase().includes(q) ||
      (st.className || '').toLowerCase().includes(q) ||
      (digits.length >= 3 && (st.parentWhatsAppPhone || '').replace(/\D/g, '').includes(digits)) ||
      (st.parentWhatsAppPhone || '').toLowerCase().includes(q)
    );
  }

  clearGroupSearch(): void {
    this.groupForm.patchValue({ searchTerm: '' });
    this.cdr.markForCheck();
  }

  get selectedGroupCount(): number {
    return this.groupStudents.filter(s => this.groupSelectedIds.has(s.studentId)).length;
  }

  get selectedGroupTotalDue(): number {
    return this.groupStudents
      .filter(s => this.groupSelectedIds.has(s.studentId))
      .reduce((sum, s) => sum + (Number(s.totalDue) || 0), 0);
  }

  get isAllGroupSelected(): boolean {
    const visible = this.filteredGroupStudents;
    return visible.length > 0 && visible.every(s => this.groupSelectedIds.has(s.studentId));
  }

  get isPartiallyGroupSelected(): boolean {
    const visible = this.filteredGroupStudents;
    const selVisible = visible.filter(s => this.groupSelectedIds.has(s.studentId)).length;
    return selVisible > 0 && selVisible < visible.length;
  }

  toggleSelectAllGroup(checked: boolean): void {
    for (const st of this.filteredGroupStudents) {
      if (checked) {
        this.groupSelectedIds.add(st.studentId);
        this.groupUncheckedIds.delete(st.studentId);
      } else {
        this.groupSelectedIds.delete(st.studentId);
        this.groupUncheckedIds.add(st.studentId);
      }
    }
    this.rebuildGroupWhatsAppMessage();
    this.cdr.markForCheck();
  }

  toggleGroupStudent(studentId: string, checked: boolean): void {
    if (checked) {
      this.groupSelectedIds.add(studentId);
      this.groupUncheckedIds.delete(studentId);
    } else {
      this.groupSelectedIds.delete(studentId);
      this.groupUncheckedIds.add(studentId);
    }
    this.rebuildGroupWhatsAppMessage();
    this.cdr.markForCheck();
  }

  rebuildGroupWhatsAppMessage(): void {
    const selected = this.groupStudents.filter(s => this.groupSelectedIds.has(s.studentId));
    if (selected.length === 0) {
      this.groupForm.patchValue({ messageText: '' }, { emitEvent: false });
      return;
    }

    const inst = this.activeInstituteName;
    const v = this.groupForm.value;
    const isHi = v.lang === 'hi';
    const showAmt = !!v.showAmount;

    const selectedClassObj = this.schoolClasses.find(c => c.id === v.classId);
    const selectedBatchObj = this.batches.find(b => b.id === v.batchId);
    const targetParts: string[] = [];
    if (selectedClassObj) targetParts.push(`Class ${this.cleanClassLabel(selectedClassObj.name)}`);
    if (selectedBatchObj) targetParts.push(selectedBatchObj.name);
    const groupTargetLabel = targetParts.length > 0
      ? targetParts.join(' • ')
      : (isHi ? 'सभी कक्षाएं' : 'All Classes');

    const lines = selected.map((st, idx) => {
      const rollTxt = st.rollNumber ? ` (Roll: ${st.rollNumber})` : '';
      const periodTxt = isHi
        ? (st.periodLabelHi || '')
        : (st.periodLabelEn || '');
      const billsTag = st.unpaidInvoicesCount > 1
        ? (isHi ? `${st.unpaidInvoicesCount} माह` : `${st.unpaidInvoicesCount} Bills`)
        : (periodTxt || (isHi ? '1 बिल' : '1 Bill'));

      if (showAmt) {
        return `${idx + 1}. *${st.studentName}*${rollTxt} — *₹${this.fmtInr(st.totalDue)}* _(${billsTag}${periodTxt && st.unpaidInvoicesCount > 1 ? `: ${periodTxt}` : ''})_`;
      }
      return `${idx + 1}. *${st.studentName}*${rollTxt} — _(${billsTag} ${isHi ? 'बकाया' : 'Pending'})_`;
    }).join('\n');

    const totalClassDue = selected.reduce((sum, s) => sum + (Number(s.totalDue) || 0), 0);
    const summaryLine = showAmt
      ? (isHi
        ? `📊 *कुल चयनित छात्र:* ${selected.length} | *कुल बकाया राशि:* ₹${this.fmtInr(totalClassDue)}`
        : `📊 *Total Students:* ${selected.length} | *Class Total Due:* ₹${this.fmtInr(totalClassDue)}`)
      : (isHi
        ? `📊 *कुल लंबित छात्र:* ${selected.length} _(कृपया अपनी कुल बकाया राशि हेतु अकाउंट्स ऑफिस/व्यक्तिगत लिंक देखें)_`
        : `📊 *Total Pending Students:* ${selected.length} _(Please check personal link or Accounts Office for exact amount)_`);

    const msg = isHi
      ? `📢 *CLASS FEE DUE REMINDER — ${groupTargetLabel}*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nआदरणीय अभिभावकगण,\nसादर सूचित किया जाता है कि संस्थान रिकॉर्ड के अनुसार निम्नलिखित विद्यार्थियों की कुल बकाया फीस लंबित है:\n\n${lines}\n\n━━━━━━━━━━━━━━━━━━━━━━\n${summaryLine}\n\n💳 कृपया बच्चों की नियमित पढ़ाई एवं परीक्षा में सुगमता हेतु बकाया शुल्क शीघ्र ऑनलाइन UPI अथवा स्कूल कार्यालय में जमा करने का कष्ट करें।\nसधन्यवाद,\n*Accounts Department, ${inst}*${this.contactFooterHi}`
      : `📢 *CLASS FEE DUE REMINDER — ${groupTargetLabel}*\n🏛️ *${inst}*\n━━━━━━━━━━━━━━━━━━━━━━\nDear Parents,\nKindly note that total pending fee dues as per institute records are due for the following students:\n\n${lines}\n\n━━━━━━━━━━━━━━━━━━━━━━\n${summaryLine}\n\n💳 Kindly clear the pending fee dues at your earliest convenience via Online UPI or at the Campus Accounts Desk.\nThank you!\n*Accounts Department, ${inst}*${this.contactFooterEn}`;

    this.groupForm.patchValue({ messageText: msg }, { emitEvent: false });
  }

  copyGroupMessage(): void {
    const msg = this.groupForm.get('messageText')?.value || '';
    if (!msg.trim()) return;
    navigator.clipboard.writeText(msg).then(() => {
      this.confirmDialog.alert('Copied!', 'Class WhatsApp Group message copied to clipboard. You can paste it directly into your Class Group.', 'success');
    });
  }

  shareGroupOnWhatsApp(): void {
    const msg = (this.groupForm.get('messageText')?.value || '').trim();
    if (!msg) return;
    // Standard manual WhatsApp share intent without target phone: opens chat/group picker directly
    this.authService.openManualWhatsApp(null, msg);
  }

  sendPersonalFromGroup(st: ClassDueSummaryItem): void {
    if (!st.parentWhatsAppPhone) {
      this.confirmDialog.alert('No Phone', `Parent WhatsApp phone number is not available for ${st.studentName}.`, 'warning');
      return;
    }

    const splitRange = (raw?: string | null): [string | undefined, string | undefined] => {
      if (!raw) return [undefined, undefined];
      const parts = raw.split(/\s*[–-]\s*/).map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2) return [parts[0], parts[parts.length - 1]];
      return [parts[0], parts[0]];
    };

    const [fromEn, toEn] = splitRange(st.periodLabelEn);
    const [fromHi, toHi] = splitRange(st.periodLabelHi);

    const item: FeeReminderDispatchItem = {
      id: st.studentId,
      studentId: st.studentId,
      studentName: st.studentName,
      parentName: st.parentName || undefined,
      rollNumber: st.rollNumber,
      className: st.className || st.batchName || 'General',
      invoiceNumber: st.unpaidInvoicesCount > 1
        ? `Consolidated (${st.unpaidInvoicesCount} Unpaid Bills)`
        : 'Consolidated Due',
      totalAmount: st.totalBilled,
      paidAmount: st.totalPaid,
      dueAmount: st.totalDue,
      dueDate: st.oldestDueDate,
      parentWhatsAppPhone: st.parentWhatsAppPhone,
      isSchoolStudent: st.isSchoolStudent,
      isCoachingStudent: st.isCoachingStudent,
      unpaidInvoicesCount: st.unpaidInvoicesCount,
      overdueMonthsCount: st.unpaidInvoicesCount,
      overdueFromEn: fromEn,
      overdueToEn: toEn,
      overdueFromHi: fromHi,
      overdueToHi: toHi,
      billingPeriodLabel: st.periodLabelEn || undefined
    };

    const isHi = this.groupForm.get('lang')?.value === 'hi';
    const msg = isHi ? this.buildNormalMessage(item) : this.buildInvoiceMessage(item);

    this.coachingService.logReminderDispatched({
      studentId: st.studentId,
      studentName: st.studentName,
      recipientPhone: st.parentWhatsAppPhone,
      reminderType: 'WhatsApp'
    }).subscribe({ error: () => {} });

    this.authService.openManualWhatsApp(st.parentWhatsAppPhone, msg);
    this.groupPersonalSentIds.add(st.studentId);
    this.cdr.markForCheck();
  }
}

