import {
  Component,
  ElementRef,
  Inject,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  OnlineClassSessionDto,
  OnlineClassesService,
  OnlineRoomChatMsg,
  OnlineRoomParticipant
} from '../../core/services/online-classes.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuService } from '../../core/services/menu.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-online-video-room',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatMenuModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    LocalDatetimePipe
  ],
  template: `
      <div class="room-shell">
        <!-- Light-Blue Gradient Header (AGENTS.md standard) -->
        <div class="room-header">
          <div class="rh-left">
            <div class="rh-icon-box">
              <mat-icon>ondemand_video</mat-icon>
            </div>
            <div>
              <div class="rh-title-row">
                <h2>{{ session.title }}</h2>
                <span class="live-badge">
                  <span class="live-dot"></span> LIVE ROOM
                </span>
              </div>
              <p class="rh-subtitle">
                {{ authService.getInstituteName() }} ·
                <strong>{{ session.subjectName }}</strong> ·
                Host: <strong>{{ session.teacherName }}</strong>
                @if (session.topic) { · Topic: {{ session.topic }} }
              </p>
            </div>
          </div>

          <div class="rh-right">
            @if (attendanceJoinedInfo()) {
              <span class="att-pill">
                <mat-icon>verified</mat-icon>
                {{ attendanceJoinedInfo() }}
              </span>
            }
            <span class="users-pill">
              <mat-icon>groups</mat-icon>
              {{ participants().length }} Inside
            </span>
            @if (isHost) {
              <button type="button" color="warn" matButton="filled" class="action-pill-btn"
                (click)="confirmEndClass()">
                <mat-icon>stop_circle</mat-icon>
                <span>End Class</span>
              </button>
            }
            <button type="button" mat-icon-button class="rh-close-btn" (click)="toggleFullscreen()"
              [matTooltip]="isFullscreen() ? 'Exit Full Screen' : 'Full Screen Mode'">
              <mat-icon>{{ isFullscreen() ? 'fullscreen_exit' : 'fullscreen' }}</mat-icon>
            </button>
            <button type="button" mat-icon-button class="rh-close-btn" (click)="leaveClassroom()" matTooltip="Leave Video Room">
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>

        @if (connecting()) {
          <mat-progress-bar mode="indeterminate"></mat-progress-bar>
        }

        <div class="room-workspace">
          <!-- Main Stage -->
          <div class="stage-col">
            <div class="video-stage">
              @if (isHost) {
                <video #localVideo autoplay muted playsinline
                  [class.stage-video]="!spotlightTile()"
                  [class.pip-video]="!!spotlightTile()"
                  [class.host-pip]="!!spotlightTile()"></video>

                @if (spotlightTile(); as spot) {
                  <video autoplay muted playsinline [srcObject]="spot.stream" class="stage-video"></video>
                  <button type="button" class="unpin-stage-btn" (click)="spotlightConnectionId.set(null)">
                    <mat-icon>push_pin</mat-icon>
                    <span>Pinned: {{ spot.fullName }} · Back to Teacher</span>
                  </button>
                }

                @if (studentVideoTiles().length > 0) {
                  <div class="teams-filmstrip">
                    @for (tile of studentVideoTiles(); track tile.connectionId) {
                      <button type="button" class="teams-tile"
                        [class.is-pinned]="spotlightConnectionId() === tile.connectionId"
                        (click)="toggleSpotlight(tile.connectionId)"
                        [matTooltip]="spotlightConnectionId() === tile.connectionId ? 'Unpin from main stage' : 'Pin ' + tile.fullName + ' to main stage'">
                        <video autoplay muted playsinline [srcObject]="tile.stream" class="tile-video"></video>
                        @if (spotlightConnectionId() === tile.connectionId) {
                          <span class="tile-pin-badge"><mat-icon>push_pin</mat-icon></span>
                        }
                        <span class="tile-name-pill">
                          <mat-icon>{{ tile.isMicOn ? 'mic' : 'mic_off' }}</mat-icon>
                          <span>{{ tile.fullName }}</span>
                          @if (tile.handRaised) { <span>✋</span> }
                        </span>
                      </button>
                    }
                  </div>
                }
              } @else {
                <video #remoteHostVideo autoplay playsinline class="stage-video"></video>
                @if (!hasRemoteHostStream()) {
                  <div class="stage-placeholder">
                    <div class="sp-avatar">
                      <mat-icon>{{ hostParticipant()?.isScreenSharing ? 'present_to_all' : 'cast_for_education' }}</mat-icon>
                    </div>
                    <h3>{{ session.teacherName }}</h3>
                    <p>
                      @if (connecting()) {
                        Connecting to live classroom stream...
                      } @else if (hostParticipant()) {
                        Connected with {{ hostParticipant()?.fullName }} — waiting for camera or screen share.
                      } @else {
                        Waiting for Teacher / Host to start camera or screen share...
                      }
                    </p>
                  </div>
                }
              }

              <!-- Floating Self Mini Preview for Student when Cam On -->
              @if (!isHost && camEnabled()) {
                <video #localVideo autoplay muted playsinline class="pip-video"></video>
              }

              <div class="stage-overlay-badge">
                <mat-icon>{{ screenSharing() ? 'screen_share' : 'videocam' }}</mat-icon>
                <span>
                  {{ isHost ? (spotlightTile() ? spotlightTile()!.fullName : (screenSharing() ? 'Sharing Screen' : 'Your Teacher Stage')) : (hostParticipant()?.fullName || session.teacherName) }}
                </span>
              </div>
            </div>

            <!-- Controls Dock -->
            <div class="controls-bar">
              <div class="ctrl-group">
                <button type="button" matButton="filled" [color]="micEnabled() ? 'primary' : 'warn'"
                  class="ctrl-btn" (click)="toggleMic()" [disabled]="!isHost && !canSpeak()">
                  <mat-icon>{{ micEnabled() ? 'mic' : 'mic_off' }}</mat-icon>
                  <span>{{ micEnabled() ? 'Mic On' : (canSpeak() ? 'Mic Muted' : 'Host Muted') }}</span>
                </button>

                <button type="button" matButton="filled" [color]="camEnabled() ? 'primary' : 'accent'"
                  class="ctrl-btn" (click)="toggleCamera()">
                  <mat-icon>{{ camEnabled() ? 'videocam' : 'videocam_off' }}</mat-icon>
                  <span>{{ camEnabled() ? 'Camera On' : 'Camera Off' }}</span>
                </button>

                @if (isHost) {
                  <button type="button" matButton="filled" [color]="screenSharing() ? 'warn' : 'primary'"
                    class="ctrl-btn" (click)="toggleScreenShare()">
                    <mat-icon>{{ screenSharing() ? 'stop_screen_share' : 'screen_share' }}</mat-icon>
                    <span>{{ screenSharing() ? 'Stop Share' : 'Share Screen' }}</span>
                  </button>

                  <button type="button" matButton="filled" [color]="studentsMicAllowed() ? 'warn' : 'primary'" class="ctrl-btn"
                    (click)="toggleAllStudentsMic()">
                    <mat-icon>{{ studentsMicAllowed() ? 'volume_off' : 'volume_up' }}</mat-icon>
                    <span>{{ studentsMicAllowed() ? 'Mute Students' : 'Unmute Students' }}</span>
                  </button>
                } @else {
                  <button type="button" matButton="filled" [color]="handRaised() ? 'accent' : 'primary'"
                    class="ctrl-btn" (click)="toggleRaiseHand()">
                    <mat-icon>pan_tool</mat-icon>
                    <span>{{ handRaised() ? 'Lower Hand' : 'Raise Hand' }}</span>
                  </button>
                }
              </div>

              <button type="button" mat-stroked-button class="leave-btn" (click)="leaveClassroom()">
                <mat-icon>call_end</mat-icon>
                <span>Leave</span>
              </button>
            </div>
          </div>

          <!-- Right Sidebar: Chat & Participants -->
          <div class="side-col">
            <div class="side-tabs">
              <button type="button" class="side-tab-btn" [class.active]="activeTab() === 'chat'"
                (click)="activeTab.set('chat')">
                <mat-icon>chat</mat-icon>
                <span>Class Chat ({{ chatMessages().length }})</span>
              </button>
              <button type="button" class="side-tab-btn" [class.active]="activeTab() === 'people'"
                (click)="activeTab.set('people')">
                <mat-icon>people</mat-icon>
                <span>People ({{ participants().length }})</span>
              </button>
            </div>

            @if (activeTab() === 'chat') {
              <div class="chat-panel">
                <div class="chat-scroll" #chatScroll>
                  @for (msg of chatMessages(); track msg.id) {
                    <div class="chat-item" [class.host-msg]="msg.isHost">
                      <div class="ci-meta">
                        <strong>{{ msg.senderName }}</strong>
                        <span class="ci-role">{{ msg.isHost ? 'Teacher/Host' : msg.senderRole }}</span>
                        <span class="ci-time">{{ msg.sentAtUtc | localDatetime:'time' }}</span>
                      </div>
                      @if (msg.attachmentUrl) {
                        <div class="ci-attachment">
                          @if (msg.messageType === 'Image') {
                            <a [href]="getAttachmentFullUrl(msg.attachmentUrl)" target="_blank" rel="noopener" class="ci-img-link">
                              <img [src]="getAttachmentFullUrl(msg.attachmentUrl)" [alt]="msg.attachmentFileName || 'Attachment'" class="ci-img-preview" loading="lazy" />
                            </a>
                          } @else {
                            <a [href]="getAttachmentFullUrl(msg.attachmentUrl)" target="_blank" rel="noopener" [attr.download]="msg.attachmentFileName || 'attachment'" class="ci-file-card">
                              <mat-icon>description</mat-icon>
                              <div class="ci-file-meta">
                                <strong>{{ msg.attachmentFileName || 'Download File' }}</strong>
                                @if (msg.fileSizeBytes) {
                                  <small>{{ formatFileSize(msg.fileSizeBytes) }}</small>
                                }
                              </div>
                              <mat-icon class="ci-dl-ico">download</mat-icon>
                            </a>
                          }
                        </div>
                      }
                      @if (msg.message) {
                        <p class="ci-text">{{ msg.message }}</p>
                      }
                    </div>
                  }
                  @if (!chatMessages().length) {
                    <div class="empty-side">
                      <mat-icon>forum</mat-icon>
                      <p>Ask doubts or share class notes here in real time.</p>
                    </div>
                  }
                </div>

                @if (isHost || session.allowStudentChat) {
                  @if (pendingAttachment(); as pending) {
                    <div class="pending-attach-bar">
                      <mat-icon>attach_file</mat-icon>
                      <span class="pa-name">{{ pending.fileName }}</span>
                      <small class="pa-size">({{ formatFileSize(pending.fileSizeBytes) }})</small>
                      <button type="button" mat-icon-button class="pa-remove" (click)="removePendingAttachment()" matTooltip="Remove attachment">
                        <mat-icon>close</mat-icon>
                      </button>
                    </div>
                  }
                  <form [formGroup]="chatForm" class="chat-input-row" (ngSubmit)="sendChat()">
                    <input #chatFileInput type="file" style="display: none;"
                      accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                      (change)="onChatFileSelected($event)" />
                    <button type="button" mat-icon-button class="chat-tool-btn"
                      [disabled]="uploadingAttachment()"
                      (click)="chatFileInput.click()"
                      matTooltip="Attach Notes / Image / PDF">
                      @if (!uploadingAttachment()) {
                        <mat-icon>attach_file</mat-icon>
                      } @else {
                        <mat-spinner diameter="18"></mat-spinner>
                      }
                    </button>
                    <button type="button" mat-icon-button class="chat-tool-btn"
                      [matMenuTriggerFor]="classEmojiMenu"
                      matTooltip="Insert Smiley / Emoji">
                      <mat-icon>sentiment_satisfied_alt</mat-icon>
                    </button>
                    <mat-menu #classEmojiMenu="matMenu" xPosition="before" yPosition="above">
                      <div class="room-emoji-box" (click)="$event.stopPropagation()">
                        <div class="reb-tabs">
                          @for (cat of emojiCategories; track cat.name; let idx = $index) {
                            <button type="button" class="reb-tab"
                              [class.active]="selectedEmojiCategory() === idx"
                              (click)="selectedEmojiCategory.set(idx)">
                              {{ cat.name }}
                            </button>
                          }
                        </div>
                        <div class="reb-grid">
                          @for (em of emojiCategories[selectedEmojiCategory()].emojis; track em) {
                            <button type="button" class="reb-emoji" (click)="insertEmoji(em)">{{ em }}</button>
                          }
                        </div>
                      </div>
                    </mat-menu>
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="chat-field">
                      <input matInput formControlName="message" placeholder="Type doubt or message..."
                        (keydown.enter)="$event.preventDefault(); sendChat()" />
                    </mat-form-field>
                    <button type="button" color="primary" matButton="filled" class="send-chat-btn"
                      [disabled]="!chatForm.controls.message.value.trim() && !pendingAttachment()" (click)="sendChat()">
                      <mat-icon>send</mat-icon>
                    </button>
                  </form>
                } @else {
                  <div class="chat-locked-note">
                    <mat-icon>lock</mat-icon> Student chat is disabled by Teacher.
                  </div>
                }
              </div>
            } @else {
              <div class="people-panel">
                @for (p of sortedParticipants(); track p.connectionId) {
                  <div class="person-row" [class.raised]="p.handRaised">
                    <div class="pr-avatar" [class.host]="p.isHost">
                      {{ (p.fullName || 'U').charAt(0).toUpperCase() }}
                    </div>
                    <div class="pr-info">
                      <strong>
                        {{ p.fullName }}
                        @if (p.isHost) { <span class="host-tag">Host</span> }
                        @if (p.handRaised) { <span class="hand-tag">✋ Hand Raised</span> }
                      </strong>
                      <small>{{ p.userRole }} · {{ p.isMicOn ? 'Mic On' : 'Muted' }}</small>
                    </div>
                    @if (isHost && !p.isHost) {
                      <button type="button" color="primary" matButton="filled" class="pr-allow-btn"
                        (click)="toggleStudentSpeak(p)">
                        <mat-icon>{{ p.canSpeak ? 'mic_off' : 'mic' }}</mat-icon>
                        <span>{{ p.canSpeak ? 'Mute' : 'Allow Mic' }}</span>
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>

      <!-- Hidden audio elements for speaking students when Host or Participants listen -->
      @for (audioEntry of remoteAudioStreams(); track audioEntry.connectionId) {
        <audio autoplay [srcObject]="audioEntry.stream"></audio>
      }
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
    .room-shell {
      width: 100%;
      height: 100%;
      background: #ffffff;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .room-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 14px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-wrap: wrap;
    }
    .rh-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      flex: 1 1 320px;
    }
    .rh-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .rh-title-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .rh-title-row h2 {
      margin: 0;
      font-size: 1.06rem;
      font-weight: 700;
      color: #1e3a8a;
    }
    .live-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border-radius: 999px;
      background: #dc2626;
      color: #ffffff;
      font-size: 0.7rem;
      font-weight: 800;
      letter-spacing: 0.04em;
    }
    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #ffffff;
      animation: pulseLive 1.4s infinite;
    }
    @keyframes pulseLive {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }
    .rh-subtitle {
      margin: 2px 0 0;
      font-size: 0.8rem;
      color: #3b82f6;
    }
    .rh-subtitle strong {
      color: #1e40af;
    }
    .rh-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .att-pill, .users-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 700;
    }
    .att-pill {
      background: #dcfce7;
      color: #166534;
      border: 1px solid #86efac;
    }
    .users-pill {
      background: #ffffff;
      color: #1e40af;
      border: 1px solid #bfdbfe;
    }
    .att-pill mat-icon, .users-pill mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }
    .action-pill-btn {
      border-radius: 999px !important;
      height: 36px !important;
      font-weight: 700 !important;
    }
    .rh-close-btn {
      color: #64748b;
    }
    .rh-close-btn:hover {
      color: #1e293b;
    }
    .room-workspace {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px;
    }
    .stage-col {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      background: #0f172a;
    }
    .video-stage {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .stage-video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #020617;
    }
    .pip-video {
      position: absolute;
      right: 14px;
      bottom: 14px;
      width: 168px;
      height: 112px;
      object-fit: cover;
      border-radius: 10px;
      border: 2px solid #60a5fa;
      background: #0f172a;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .stage-placeholder {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: #e2e8f0;
      text-align: center;
      padding: 24px;
      background: radial-gradient(circle at center, #1e293b 0%, #0f172a 100%);
    }
    .sp-avatar {
      width: 82px;
      height: 82px;
      border-radius: 50%;
      background: rgba(37, 99, 235, 0.22);
      border: 2px solid #3b82f6;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 14px;
    }
    .sp-avatar mat-icon {
      font-size: 40px;
      width: 40px;
      height: 40px;
      color: #93c5fd;
    }
    .stage-placeholder h3 {
      margin: 0 0 6px;
      font-size: 1.15rem;
    }
    .stage-placeholder p {
      margin: 0;
      font-size: 0.85rem;
      color: #94a3b8;
      max-width: 420px;
    }
    .stage-overlay-badge {
      position: absolute;
      left: 14px;
      bottom: 14px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.72);
      color: #f8fafc;
      font-size: 0.78rem;
      font-weight: 600;
      border: 1px solid rgba(255, 255, 255, 0.16);
    }
    .stage-overlay-badge mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }
    .controls-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 16px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      flex-wrap: wrap;
    }
    .ctrl-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ctrl-btn, .leave-btn {
      border-radius: 999px !important;
      font-weight: 700 !important;
      height: 38px !important;
    }
    .side-col {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      border-left: 1px solid #e2e8f0;
      background: #ffffff;
    }
    .side-tabs {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      border-bottom: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .side-tab-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 11px 8px;
      border: none;
      background: transparent;
      color: #64748b;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      border-bottom: 2px solid transparent;
    }
    .side-tab-btn.active {
      color: #1d4ed8;
      background: #ffffff;
      border-bottom-color: #2563eb;
    }
    .side-tab-btn mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
    }
    .chat-panel, .people-panel {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .chat-scroll, .people-panel {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 12px;
      gap: 8px;
    }
    .chat-scroll {
      display: flex;
      flex-direction: column;
    }
    .chat-item {
      padding: 9px 11px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
    }
    .chat-item.host-msg {
      background: #eff6ff;
      border-color: #bfdbfe;
    }
    .ci-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 0.74rem;
      margin-bottom: 3px;
    }
    .ci-meta strong {
      color: #0f172a;
    }
    .ci-role {
      padding: 1px 6px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1e40af;
      font-weight: 700;
      font-size: 0.68rem;
    }
    .ci-time {
      margin-left: auto;
      color: #64748b;
    }
    .ci-text {
      margin: 0;
      font-size: 0.84rem;
      color: #1e293b;
      word-break: break-word;
    }
    .ci-attachment {
      margin: 4px 0;
    }
    .ci-img-link {
      display: block;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
      background: #ffffff;
    }
    .ci-img-preview {
      display: block;
      max-width: 100%;
      max-height: 165px;
      object-fit: cover;
    }
    .ci-file-card {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
      border-radius: 8px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      text-decoration: none;
      color: #0f172a;
    }
    .ci-file-card:hover {
      border-color: #2563eb;
      background: #f8fafc;
    }
    .ci-file-card mat-icon {
      font-size: 20px;
      width: 20px;
      height: 20px;
      color: #2563eb;
      flex-shrink: 0;
    }
    .ci-file-meta {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .ci-file-meta strong {
      font-size: 0.78rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ci-file-meta small {
      font-size: 0.68rem;
      color: #64748b;
    }
    .ci-dl-ico {
      color: #64748b !important;
      font-size: 18px !important;
    }
    .pending-attach-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      background: #eff6ff;
      border-top: 1px solid #bfdbfe;
      font-size: 0.76rem;
      color: #1e3a8a;
    }
    .pending-attach-bar mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: #2563eb;
    }
    .pa-name {
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1 1 auto;
    }
    .pa-size {
      color: #3b82f6;
      flex-shrink: 0;
    }
    .pa-remove {
      width: 26px !important;
      height: 26px !important;
      padding: 2px !important;
    }
    .chat-input-row {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 8px 10px;
      border-top: 1px solid #e2e8f0;
      background: #ffffff;
    }
    .chat-tool-btn {
      width: 34px !important;
      height: 34px !important;
      padding: 5px !important;
      color: #475569;
      flex-shrink: 0;
    }
    .chat-tool-btn:hover {
      color: #2563eb;
    }
    .room-emoji-box {
      width: 258px;
      padding: 8px;
    }
    .reb-tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 6px;
    }
    .reb-tab {
      border: none;
      background: #f1f5f9;
      color: #475569;
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 0.72rem;
      font-weight: 700;
      cursor: pointer;
    }
    .reb-tab.active {
      background: #2563eb;
      color: #ffffff;
    }
    .reb-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 4px;
      max-height: 170px;
      overflow-y: auto;
    }
    .reb-emoji {
      border: none;
      background: transparent;
      font-size: 1.15rem;
      padding: 4px;
      border-radius: 6px;
      cursor: pointer;
      line-height: 1.2;
    }
    .reb-emoji:hover {
      background: #eff6ff;
    }
    .chat-field {
      flex: 1 1 auto;
      min-width: 0;
    }
    .send-chat-btn {
      border-radius: 999px !important;
      min-width: 40px !important;
      height: 38px !important;
      padding: 0 10px !important;
      flex-shrink: 0;
    }
    .chat-locked-note {
      padding: 10px 12px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      color: #64748b;
      background: #f8fafc;
    }
    .empty-side {
      text-align: center;
      padding: 36px 16px;
      color: #94a3b8;
    }
    .empty-side mat-icon {
      font-size: 36px;
      width: 36px;
      height: 36px;
      margin-bottom: 6px;
    }
    .person-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      margin-bottom: 8px;
    }
    .person-row.raised {
      background: #fffbeb;
      border-color: #fde68a;
    }
    .pr-avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #e2e8f0;
      color: #334155;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .pr-avatar.host {
      background: #2563eb;
      color: #ffffff;
    }
    .pr-info {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .pr-info strong {
      font-size: 0.83rem;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .pr-info small {
      font-size: 0.73rem;
      color: #64748b;
    }
    .host-tag {
      font-size: 0.68rem;
      padding: 1px 6px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1e40af;
    }
    .hand-tag {
      font-size: 0.68rem;
      padding: 1px 6px;
      border-radius: 999px;
      background: #fef3c7;
      color: #92400e;
    }
    .pr-allow-btn {
      border-radius: 999px !important;
      font-size: 0.74rem !important;
      height: 32px !important;
      padding: 0 10px !important;
    }
    .host-pip {
      top: 12px;
      right: 12px;
      bottom: auto;
      z-index: 7;
    }
    .unpin-stage-btn {
      position: absolute;
      top: 12px;
      left: 12px;
      z-index: 7;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid rgba(147, 197, 253, 0.55);
      background: rgba(15, 23, 42, 0.82);
      color: #f8fafc;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;
    }
    .unpin-stage-btn mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
      color: #60a5fa;
    }
    .teams-filmstrip {
      position: absolute;
      right: 14px;
      bottom: 14px;
      z-index: 6;
      display: flex;
      align-items: flex-end;
      gap: 10px;
      max-width: calc(100% - 210px);
      overflow-x: auto;
      padding: 4px;
    }
    .teams-tile {
      position: relative;
      width: 152px;
      height: 98px;
      flex: 0 0 auto;
      padding: 0;
      border-radius: 10px;
      border: 2px solid rgba(148, 163, 184, 0.5);
      background: #020617;
      overflow: hidden;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
      transition: border-color 0.16s ease, transform 0.16s ease;
    }
    .teams-tile:hover {
      border-color: #60a5fa;
      transform: translateY(-2px);
    }
    .teams-tile.is-pinned {
      border-color: #3b82f6;
      box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.45), 0 8px 20px rgba(0, 0, 0, 0.55);
    }
    .tile-video {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .tile-pin-badge {
      position: absolute;
      top: 5px;
      right: 5px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .tile-pin-badge mat-icon {
      font-size: 13px;
      width: 13px;
      height: 13px;
    }
    .tile-name-pill {
      position: absolute;
      left: 5px;
      right: 5px;
      bottom: 5px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.78);
      color: #f8fafc;
      font-size: 0.68rem;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tile-name-pill mat-icon {
      font-size: 12px;
      width: 12px;
      height: 12px;
      flex-shrink: 0;
    }
    @media (max-width: 960px) {
      .room-workspace {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto minmax(0, 1fr);
      }
      .stage-col {
        min-height: 0;
      }
      .video-stage {
        flex: 0 0 auto;
        height: 40dvh;
        min-height: 210px;
        max-height: 380px;
      }
      .side-col {
        border-left: none;
        border-top: 1px solid #e2e8f0;
        min-height: 0;
      }
    }
    @media (max-width: 640px) {
      .room-header {
        padding: 10px 12px;
        gap: 8px;
      }
      .rh-left {
        flex: 1 1 100%;
        gap: 10px;
      }
      .rh-icon-box {
        width: 34px;
        height: 34px;
        border-radius: 8px;
      }
      .rh-icon-box mat-icon {
        font-size: 19px;
        width: 19px;
        height: 19px;
      }
      .rh-title-row {
        gap: 6px;
      }
      .rh-title-row h2 {
        font-size: 0.94rem;
      }
      .rh-subtitle {
        font-size: 0.72rem;
        line-height: 1.3;
      }
      .rh-right {
        width: 100%;
        justify-content: space-between;
        gap: 6px;
      }
      .att-pill, .users-pill {
        padding: 4px 8px;
        font-size: 0.7rem;
      }
      .action-pill-btn {
        height: 30px !important;
        font-size: 0.74rem !important;
        padding: 0 10px !important;
      }
      .rh-close-btn {
        width: 32px !important;
        height: 32px !important;
        padding: 4px !important;
      }
      .video-stage {
        height: 34dvh;
        min-height: 185px;
        max-height: 280px;
      }
      .stage-placeholder {
        padding: 14px;
      }
      .sp-avatar {
        width: 56px;
        height: 56px;
        margin-bottom: 8px;
      }
      .sp-avatar mat-icon {
        font-size: 28px;
        width: 28px;
        height: 28px;
      }
      .stage-placeholder h3 {
        font-size: 0.98rem;
      }
      .stage-placeholder p {
        font-size: 0.76rem;
      }
      .pip-video {
        width: 96px;
        height: 68px;
        right: 8px;
        bottom: 8px;
        border-radius: 8px;
      }
      .host-pip {
        top: 8px;
        right: 8px;
        bottom: auto;
      }
      .teams-filmstrip {
        right: 8px;
        bottom: 8px;
        gap: 6px;
        max-width: calc(100% - 16px);
      }
      .teams-tile {
        width: 104px;
        height: 70px;
        border-radius: 8px;
      }
      .unpin-stage-btn {
        top: 8px;
        left: 8px;
        padding: 4px 9px;
        font-size: 0.68rem;
      }
      .stage-overlay-badge {
        left: 8px;
        bottom: 8px;
        padding: 3px 9px;
        font-size: 0.7rem;
      }
      .controls-bar {
        padding: 8px 10px;
        gap: 6px;
        justify-content: center;
      }
      .ctrl-group {
        width: 100%;
        justify-content: center;
        gap: 6px;
      }
      .ctrl-btn, .leave-btn {
        height: 34px !important;
        font-size: 0.74rem !important;
        padding: 0 10px !important;
        flex: 1 1 calc(50% - 6px);
        min-width: 0;
        justify-content: center;
      }
      .leave-btn {
        width: 100%;
        flex: 1 1 100%;
      }
      .side-tab-btn {
        padding: 9px 6px;
        font-size: 0.76rem;
      }
      .chat-scroll, .people-panel {
        padding: 8px 10px;
      }
      .chat-input-row {
        padding: 8px 10px calc(8px + env(safe-area-inset-bottom));
        gap: 6px;
      }
      .pr-allow-btn {
        height: 30px !important;
        font-size: 0.7rem !important;
        padding: 0 8px !important;
      }
    }
  `]
})
export class OnlineVideoRoomComponent implements OnInit, OnDestroy {
  session!: OnlineClassSessionDto;

  @ViewChild('localVideo') localVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteHostVideo') remoteHostVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('chatScroll') chatScrollRef?: ElementRef<HTMLDivElement>;

  public authService = inject(AuthService);
  private menuService = inject(MenuService);
  private onlineService = inject(OnlineClassesService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialogRef = inject(MatDialogRef<OnlineVideoRoomComponent>);

  constructor(@Inject(MAT_DIALOG_DATA) public dialogData: { session: OnlineClassSessionDto }) {
    this.session = dialogData.session;
  }

  connecting = signal<boolean>(true);
  micEnabled = signal<boolean>(false);
  camEnabled = signal<boolean>(false);
  screenSharing = signal<boolean>(false);
  handRaised = signal<boolean>(false);
  canSpeak = signal<boolean>(false);
  studentsMicAllowed = signal<boolean>(false);
  hasRemoteHostStream = signal<boolean>(false);
  activeTab = signal<'chat' | 'people'>('chat');
  isFullscreen = signal<boolean>(false);
  participants = signal<OnlineRoomParticipant[]>([]);
  chatMessages = signal<OnlineRoomChatMsg[]>([]);
  attendanceJoinedInfo = signal<string>('');
  remoteAudioStreams = signal<{ connectionId: string; stream: MediaStream }[]>([]);
  spotlightConnectionId = signal<string | null>(null);
  uploadingAttachment = signal<boolean>(false);
  pendingAttachment = signal<{ url: string; fileName: string; fileSizeBytes: number; messageType: string } | null>(null);
  selectedEmojiCategory = signal<number>(0);

  readonly emojiCategories = [
    {
      name: 'Smileys',
      emojis: ['😀', '😃', '😄', '😁', '😊', '🥰', '😍', '🤩', '😎', '🤔', '😅', '😂', '🙌', '🙏', '👋', '👍', '👏', '🤝', '💪', '🎉', '❤️']
    },
    {
      name: 'Class',
      emojis: ['📚', '📖', '📝', '✏️', '🖍️', '📐', '📏', '🔬', '🧪', '💻', '🖥️', '🎓', '🏫', '📌', '📎', '✅', '💯', '⭐', '🌟', '🏆', '💡']
    },
    {
      name: 'Signals',
      emojis: ['✋', '🙋', '👂', '👀', '📢', '🔔', '⏰', '✔️', '❌', '❓', '❗', '🔥', '🚀', '🥳']
    }
  ];

  chatForm = new FormGroup({
    message: new FormControl<string>('', { nonNullable: true })
  });

  private localStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private myConnectionId = '';
  private closedAlready = false;

  get isHost(): boolean {
    if (this.authService.isStudentOrParent()) return false;
    if (this.authService.isSuperAdmin()) return true;
    const perm = this.menuService.routePermissions()['/online-classes'];
    if (perm) return !!(perm.canEdit || perm.canCreate);
    return true;
  }

  hostParticipant(): OnlineRoomParticipant | undefined {
    return this.participants().find(p => p.isHost);
  }

  studentVideoTiles(): {
    connectionId: string;
    fullName: string;
    userRole: string;
    isMicOn: boolean;
    handRaised: boolean;
    stream: MediaStream;
  }[] {
    const streams = this.remoteAudioStreams();
    return this.participants()
      .filter(p => !p.isHost && p.isCamOn)
      .map(p => {
        const entry = streams.find(s => s.connectionId === p.connectionId);
        if (!entry || entry.stream.getVideoTracks().length === 0) return null;
        return {
          connectionId: p.connectionId,
          fullName: p.fullName,
          userRole: p.userRole,
          isMicOn: p.isMicOn,
          handRaised: p.handRaised,
          stream: entry.stream
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  spotlightTile() {
    const id = this.spotlightConnectionId();
    if (!id) return null;
    return this.studentVideoTiles().find(t => t.connectionId === id) ?? null;
  }

  toggleSpotlight(connectionId: string): void {
    this.spotlightConnectionId.update(curr => curr === connectionId ? null : connectionId);
  }

  sortedParticipants(): OnlineRoomParticipant[] {
    return [...this.participants()].sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
      return a.fullName.localeCompare(b.fullName);
    });
  }

  async ngOnInit(): Promise<void> {
    this.canSpeak.set(this.isHost || this.session.allowStudentMic);
    this.studentsMicAllowed.set(!!this.session.allowStudentMic);

    // 1. Log attendance via REST cleanly
    this.onlineService.joinSession(this.session.id).subscribe({
      next: att => {
        if (att.isAutoMarkedPresent) {
          this.attendanceJoinedInfo.set('Present Marked');
        } else if (this.authService.isStudentOrParent()) {
          this.attendanceJoinedInfo.set('Online Joined');
        }
      },
      error: () => {}
    });

    // 2. Capture local media gracefully (Host acquires cam+mic; Student starts passive recv-only so never blocked)
    if (this.isHost) {
      await this.acquireLocalMedia(true, true);
    }

    // 3. Connect SignalR classroom hub & join room
    try {
      const hub = await this.onlineService.ensureHubConnected();
      await this.bindAndJoinRoom(hub);

      hub.onreconnected(async () => {
        try {
          await this.bindAndJoinRoom(hub);
          await this.pushMediaState();
        } catch {}
      });

      hub.onclose(async () => {
        if (this.closedAlready) return;
        this.connecting.set(true);
        // Retry cleanly if server restarted while modal stayed open
        for (const delayMs of [2000, 4000, 8000, 15000]) {
          if (this.closedAlready) return;
          await new Promise(res => setTimeout(res, delayMs));
          if (this.closedAlready) return;
          try {
            const freshHub = await this.onlineService.ensureHubConnected();
            await this.bindAndJoinRoom(freshHub);
            await this.pushMediaState();
            this.connecting.set(false);
            return;
          } catch {}
        }
        this.connecting.set(false);
      });

      this.connecting.set(false);
    } catch (err: any) {
      this.connecting.set(false);
      this.confirmDialog.alert(
        'Classroom Connection Failed',
        err?.message || 'Unable to connect to the live video room. Please refresh and try again.',
        'danger'
      );
    }
  }

  private async bindAndJoinRoom(hub: any): Promise<void> {
    this.peers.forEach(pc => { try { pc.close(); } catch {} });
    this.peers.clear();
    this.myConnectionId = hub.connectionId || '';
    this.registerHubListeners(hub);

    const joinRes: any = await hub.invoke('JoinRoom', this.session.id);
    if (joinRes?.self) {
      this.canSpeak.set(!!joinRes.self.canSpeak);
    }
    if (Array.isArray(joinRes?.participants)) {
      this.participants.set(joinRes.participants);
      if (this.isHost) {
        for (const p of joinRes.participants as OnlineRoomParticipant[]) {
          if (p.connectionId !== this.myConnectionId) {
            await this.initiatePeerOffer(p.connectionId);
          }
        }
      }
    }
    if (Array.isArray(joinRes?.chatHistory)) {
      this.chatMessages.set(joinRes.chatHistory);
    }
  }

  private async acquireLocalMedia(wantVideo: boolean, wantAudio: boolean): Promise<void> {
    if (!navigator?.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: wantVideo, audio: wantAudio });
      this.attachLocalStream(stream, wantVideo, wantAudio);
    } catch {
      if (wantVideo && wantAudio) {
        // Fallback to audio-only when webcam is missing or busy
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          this.attachLocalStream(audioOnly, false, true);
        } catch {}
      }
    }
  }

  private attachLocalStream(stream: MediaStream, hasVideo: boolean, hasAudio: boolean): void {
    this.localStream = stream;
    this.camEnabled.set(hasVideo && stream.getVideoTracks().length > 0);
    this.micEnabled.set(hasAudio && stream.getAudioTracks().length > 0);
    setTimeout(() => {
      if (this.localVideoRef?.nativeElement) {
        this.localVideoRef.nativeElement.srcObject = stream;
      }
    });
  }

  private registerHubListeners(hub: any): void {
    hub.off('ParticipantJoined');
    hub.off('ParticipantLeft');
    hub.off('ReceiveOffer');
    hub.off('ReceiveAnswer');
    hub.off('ReceiveIceCandidate');
    hub.off('HandRaisedChanged');
    hub.off('ParticipantMediaUpdated');
    hub.off('StudentSpeakPermissionChanged');
    hub.off('AllStudentsMuted');
    hub.off('AllStudentsUnmuted');
    hub.off('ReceiveClassChat');
    hub.off('ClassStatusChanged');

    hub.on('ParticipantJoined', async (participant: OnlineRoomParticipant) => {
      this.participants.update(list => [...list.filter(p => p.connectionId !== participant.connectionId), participant]);
      if (this.isHost && participant.connectionId !== this.myConnectionId) {
        await this.initiatePeerOffer(participant.connectionId);
      }
    });

    hub.on('ParticipantLeft', (info: { connectionId: string }) => {
      this.participants.update(list => list.filter(p => p.connectionId !== info.connectionId));
      this.closePeer(info.connectionId);
      if (!this.isHost && !this.hostParticipant()) {
        this.hasRemoteHostStream.set(false);
      }
    });

    hub.on('ReceiveOffer', async (data: { fromConnectionId: string; sdpJson: string }) => {
      const pc = this.getOrCreatePeer(data.fromConnectionId);
      const offer = JSON.parse(data.sdpJson);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      if (this.localStream) {
        this.syncLocalTracksToPeer(pc, this.localStream);
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await hub.invoke('SendAnswer', this.session.id, data.fromConnectionId, JSON.stringify(answer));
    });

    hub.on('ReceiveAnswer', async (data: { fromConnectionId: string; sdpJson: string }) => {
      const pc = this.peers.get(data.fromConnectionId);
      if (pc) {
        const answer = JSON.parse(data.sdpJson);
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
    });

    hub.on('ReceiveIceCandidate', async (data: { fromConnectionId: string; candidateJson: string }) => {
      const pc = this.peers.get(data.fromConnectionId);
      if (pc) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(data.candidateJson)));
        } catch {}
      }
    });

    hub.on('HandRaisedChanged', (updated: OnlineRoomParticipant) => {
      this.participants.update(list => list.map(p => p.connectionId === updated.connectionId ? updated : p));
    });

    hub.on('ParticipantMediaUpdated', (updated: OnlineRoomParticipant) => {
      this.participants.update(list => list.map(p => p.connectionId === updated.connectionId ? updated : p));
    });

    hub.on('StudentSpeakPermissionChanged', (updated: OnlineRoomParticipant) => {
      this.participants.update(list => list.map(p => p.connectionId === updated.connectionId ? updated : p));
      if (updated.connectionId === this.myConnectionId) {
        this.canSpeak.set(updated.canSpeak);
        this.handRaised.set(updated.handRaised);
        if (!updated.canSpeak && this.micEnabled()) {
          this.stopMicTrack();
        }
      }
    });

    hub.on('AllStudentsMuted', () => {
      this.studentsMicAllowed.set(false);
      this.participants.update(list => list.map(p => p.isHost ? p : { ...p, canSpeak: false, isMicOn: false }));
      if (!this.isHost) {
        this.canSpeak.set(false);
        this.stopMicTrack();
      }
    });

    hub.on('AllStudentsUnmuted', () => {
      this.studentsMicAllowed.set(true);
      this.participants.update(list => list.map(p => p.isHost ? p : { ...p, canSpeak: true }));
      if (!this.isHost) {
        this.canSpeak.set(true);
      }
    });

    hub.on('ReceiveClassChat', (msg: OnlineRoomChatMsg) => {
      this.chatMessages.update(list => [...list, msg]);
      setTimeout(() => {
        if (this.chatScrollRef?.nativeElement) {
          this.chatScrollRef.nativeElement.scrollTop = this.chatScrollRef.nativeElement.scrollHeight;
        }
      });
    });

    hub.on('ClassStatusChanged', (evt: { sessionId: string; status: string; recordingUrl?: string }) => {
      if (evt.sessionId === this.session.id && evt.status === 'Completed' && !this.isHost) {
        this.cleanupRoom(false, undefined, true);
        this.confirmDialog.alert(
          'Class Ended by Teacher',
          `Live class "${this.session.title}" has ended.${evt.recordingUrl ? '\nRecording link has been attached to the session.' : ''}`,
          'info'
        );
      }
    });
  }

  private getOrCreatePeer(remoteConnectionId: string): RTCPeerConnection {
    const existing = this.peers.get(remoteConnectionId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    });

    pc.onicecandidate = async event => {
      if (event.candidate) {
        const hub = this.onlineService.getHub();
        if (hub) {
          try {
            await hub.invoke('SendIceCandidate', this.session.id, remoteConnectionId, JSON.stringify(event.candidate));
          } catch {}
        }
      }
    };

    pc.ontrack = event => {
      const incomingStream = (event.streams && event.streams[0]) ? event.streams[0] : new MediaStream([event.track]);
      const remoteParticipant = this.participants().find(p => p.connectionId === remoteConnectionId);
      if (remoteParticipant?.isHost || !this.isHost) {
        this.hasRemoteHostStream.set(true);
        setTimeout(() => {
          if (this.remoteHostVideoRef?.nativeElement) {
            this.remoteHostVideoRef.nativeElement.srcObject = incomingStream;
          }
        });
      } else {
        this.remoteAudioStreams.update(list => {
          const existing = list.find(x => x.connectionId === remoteConnectionId);
          if (existing) {
            if (!existing.stream.getTracks().some(t => t.id === event.track.id)) {
              existing.stream.addTrack(event.track);
            }
            return list.map(x => x.connectionId === remoteConnectionId ? { connectionId: remoteConnectionId, stream: existing.stream } : x);
          }
          return [...list, { connectionId: remoteConnectionId, stream: incomingStream }];
        });
      }
    };

    this.peers.set(remoteConnectionId, pc);
    return pc;
  }

  private async initiatePeerOffer(remoteConnectionId: string): Promise<void> {
    const hub = this.onlineService.getHub();
    if (!hub) return;
    const pc = this.getOrCreatePeer(remoteConnectionId);
    const activeScreenTrack = this.screenSharing() ? this.screenStream?.getVideoTracks()[0] : undefined;

    if (this.localStream) {
      this.syncLocalTracksToPeer(pc, this.localStream);
    }
    if (activeScreenTrack && this.screenStream) {
      const videoSender = pc.getSenders().find(s => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(activeScreenTrack);
      } else {
        pc.addTrack(activeScreenTrack, this.screenStream);
      }
    } else if (!this.localStream && this.isHost) {
      pc.addTransceiver('video', { direction: 'sendrecv' });
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await hub.invoke('SendOffer', this.session.id, remoteConnectionId, JSON.stringify(offer));
  }

  private syncLocalTracksToPeer(pc: RTCPeerConnection, stream: MediaStream): void {
    const transceivers = pc.getTransceivers();
    for (const track of stream.getTracks()) {
      const transceiver = transceivers.find(t =>
        t.sender?.track?.kind === track.kind ||
        t.receiver?.track?.kind === track.kind
      );
      if (transceiver?.sender) {
        transceiver.direction = 'sendrecv';
        transceiver.sender.replaceTrack(track);
      } else {
        pc.addTrack(track, stream);
      }
    }
  }

  async toggleMic(): Promise<void> {
    if (!this.isHost && !this.canSpeak()) return;
    if (!this.localStream || this.localStream.getAudioTracks().length === 0) {
      await this.acquireLocalMedia(this.camEnabled(), true);
      if (this.localStream) {
        await this.renegotiateWithHostOrRoom();
      }
      this.pushMediaState();
      return;
    }
    const next = !this.micEnabled();
    this.localStream.getAudioTracks().forEach(t => (t.enabled = next));
    this.micEnabled.set(next);
    this.pushMediaState();
  }

  private stopMicTrack(): void {
    this.micEnabled.set(false);
    this.localStream?.getAudioTracks().forEach(t => (t.enabled = false));
  }

  async toggleCamera(): Promise<void> {
    if (!this.localStream || this.localStream.getVideoTracks().length === 0) {
      await this.acquireLocalMedia(true, this.micEnabled());
      if (this.localStream) {
        await this.renegotiateWithHostOrRoom();
      }
      this.pushMediaState();
      return;
    }
    const next = !this.camEnabled();
    this.localStream.getVideoTracks().forEach(t => (t.enabled = next));
    this.camEnabled.set(next);
    this.pushMediaState();
  }

  async toggleScreenShare(): Promise<void> {
    if (!this.isHost) return;
    if (this.screenSharing()) {
      this.stopScreenShare();
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = screen.getVideoTracks()[0];
      if (!screenTrack) return;

      this.screenStream = screen;
      this.screenSharing.set(true);

      let needsRenegotiate = false;
      this.peers.forEach(pc => {
        const videoSender = pc.getSenders().find(s => s.track?.kind === 'video')
          ?? pc.getTransceivers().find(t => t.receiver?.track?.kind === 'video')?.sender;
        if (videoSender) {
          videoSender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, screen);
          needsRenegotiate = true;
        }
      });

      if (needsRenegotiate) {
        await this.renegotiateScreenStream();
      }

      if (this.localVideoRef?.nativeElement) {
        this.localVideoRef.nativeElement.srcObject = screen;
      }

      screenTrack.onended = () => this.stopScreenShare();
      this.pushMediaState();
    } catch {}
  }

  private stopScreenShare(): void {
    this.screenStream?.getTracks().forEach(t => t.stop());
    this.screenStream = null;
    this.screenSharing.set(false);

    const camTrack = this.localStream?.getVideoTracks()[0] || null;
    this.peers.forEach(pc => {
      const videoSender = pc.getSenders().find(s => s.track?.kind === 'video');
      if (videoSender && camTrack) {
        videoSender.replaceTrack(camTrack);
      }
    });
    if (this.localVideoRef?.nativeElement && this.localStream) {
      this.localVideoRef.nativeElement.srcObject = this.localStream;
    }
    this.pushMediaState();
  }

  private async renegotiateScreenStream(): Promise<void> {
    const hub = this.onlineService.getHub();
    if (!hub || !this.isHost) return;
    for (const p of this.participants()) {
      if (p.connectionId !== this.myConnectionId) {
        const pc = this.getOrCreatePeer(p.connectionId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await hub.invoke('SendOffer', this.session.id, p.connectionId, JSON.stringify(offer));
      }
    }
  }

  private async renegotiateWithHostOrRoom(): Promise<void> {
    const hub = this.onlineService.getHub();
    if (!hub || !this.localStream) return;
    if (this.isHost) {
      for (const p of this.participants()) {
        if (p.connectionId !== this.myConnectionId) {
          await this.initiatePeerOffer(p.connectionId);
        }
      }
    } else {
      const host = this.hostParticipant();
      if (host) {
        await this.initiatePeerOffer(host.connectionId);
      }
    }
  }

  private async pushMediaState(): Promise<void> {
    const hub = this.onlineService.getHub();
    if (!hub) return;
    try {
      await hub.invoke('UpdateMediaState', this.session.id, this.micEnabled(), this.camEnabled(), this.screenSharing());
    } catch {}
  }

  async toggleRaiseHand(): Promise<void> {
    const next = !this.handRaised();
    this.handRaised.set(next);
    const hub = this.onlineService.getHub();
    if (hub) {
      try { await hub.invoke('RaiseHand', this.session.id, next); } catch {}
    }
  }

  async toggleStudentSpeak(p: OnlineRoomParticipant): Promise<void> {
    const hub = this.onlineService.getHub();
    if (!hub || !this.isHost) return;
    try {
      await hub.invoke('AllowStudentSpeak', this.session.id, p.connectionId, !p.canSpeak);
    } catch {}
  }

  async toggleAllStudentsMic(): Promise<void> {
    const hub = this.onlineService.getHub();
    if (!hub || !this.isHost) return;
    try {
      if (this.studentsMicAllowed()) {
        await hub.invoke('MuteAllStudents', this.session.id);
        this.studentsMicAllowed.set(false);
      } else {
        await hub.invoke('UnmuteAllStudents', this.session.id);
        this.studentsMicAllowed.set(true);
      }
    } catch {}
  }

  getAttachmentFullUrl(url?: string | null): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${environment.apiBaseUrl}${url.startsWith('/') ? url : '/' + url}`;
  }

  formatFileSize(bytes?: number | null): string {
    if (!bytes || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  insertEmoji(emoji: string): void {
    const curr = this.chatForm.controls.message.value || '';
    this.chatForm.controls.message.setValue(`${curr}${emoji}`);
  }

  onChatFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      this.confirmDialog.alert('File Too Large', 'Attachment size cannot exceed 10 MB.', 'warning');
      return;
    }

    this.uploadingAttachment.set(true);
    this.onlineService.uploadChatAttachment(file).subscribe({
      next: res => {
        this.uploadingAttachment.set(false);
        this.pendingAttachment.set(res);
      },
      error: err => {
        this.uploadingAttachment.set(false);
        this.confirmDialog.alert(
          'Upload Failed',
          err?.error?.message || 'Unable to upload attachment.',
          'danger'
        );
      }
    });
  }

  removePendingAttachment(): void {
    this.pendingAttachment.set(null);
  }

  async sendChat(): Promise<void> {
    const msg = this.chatForm.controls.message.value.trim();
    const attach = this.pendingAttachment();
    if (!msg && !attach) return;
    try {
      const hub = await this.onlineService.ensureHubConnected();
      if (!this.myConnectionId || hub.connectionId !== this.myConnectionId) {
        await this.bindAndJoinRoom(hub);
      }
      await hub.invoke(
        'SendClassChat',
        this.session.id,
        msg,
        attach?.url ?? null,
        attach?.fileName ?? null,
        attach?.fileSizeBytes ?? null,
        attach?.messageType ?? null
      );
      this.chatForm.controls.message.setValue('');
      this.pendingAttachment.set(null);
    } catch (err: any) {
      this.confirmDialog.alert(
        'Message Not Sent',
        err?.message || 'Live chat connection interrupted. Reconnecting...',
        'warning'
      );
    }
  }

  toggleFullscreen(): void {
    const next = !this.isFullscreen();
    this.isFullscreen.set(next);
    if (next) {
      this.dialogRef.addPanelClass('video-room-fullscreen');
      this.dialogRef.updateSize('100vw', '100vh');
      if (document?.documentElement?.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else {
      this.dialogRef.removePanelClass('video-room-fullscreen');
      this.dialogRef.updateSize('94vw', '90vh');
      if (document?.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
  }

  confirmEndClass(): void {
    this.confirmDialog.confirm(
      'End Live Classroom?',
      `This will end "${this.session.title}" for all connected students and finalize online attendance durations.`,
      'warning'
    ).subscribe(ok => {
      if (!ok) return;
      this.onlineService.endSession(this.session.id, null).subscribe({
        next: updated => {
          this.cleanupRoom(true, updated, true);
        },
        error: () => {
          this.cleanupRoom(false, undefined, true);
        }
      });
    });
  }

  leaveClassroom(): void {
    this.cleanupRoom(false, undefined, true);
  }

  private closePeer(connId: string): void {
    const pc = this.peers.get(connId);
    if (pc) {
      try { pc.close(); } catch {}
      this.peers.delete(connId);
    }
    this.remoteAudioStreams.update(list => list.filter(x => x.connectionId !== connId));
  }

  private cleanupRoom(ended: boolean, updatedSession?: OnlineClassSessionDto, emitClose = false): void {
    if (this.closedAlready) return;
    this.closedAlready = true;

    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    this.screenStream?.getTracks().forEach(t => t.stop());
    this.localStream?.getTracks().forEach(t => t.stop());
    this.peers.forEach(pc => { try { pc.close(); } catch {} });
    this.peers.clear();

    const hub = this.onlineService.getHub();
    if (hub) {
      hub.invoke('LeaveRoom', this.session.id).catch(() => {});
    }
    this.onlineService.leaveSession(this.session.id).subscribe({ error: () => {} });

    if (emitClose) {
      this.dialogRef.close({ ended, session: updatedSession });
    }
  }

  ngOnDestroy(): void {
    this.cleanupRoom(false, undefined, false);
  }
}
