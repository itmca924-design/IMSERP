import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { finalize } from 'rxjs';
import { FeesService, GoogleCalendarConfig } from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

@Component({
  selector: 'app-google-calendar-sync-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatProgressBarModule,
    MatTooltipModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="gcal-shell" [class.is-saving]="saving" [attr.aria-busy]="loading || saving">
      <div class="dialog-header">
        <div class="header-icon-box">
          <mat-icon>event_available</mat-icon>
        </div>
        <div class="header-titles">
          <h2 class="main-title">Google Calendar API Sync Setup</h2>
          <p class="subtitle">
            Connect your Google Workspace / Gmail Calendar for automatic daily &amp; monthly fee collection summaries &bull;
            <strong>{{ authService.getInstituteName() }}</strong>
          </p>
        </div>
        <button type="button" mat-icon-button class="close-btn" [disabled]="saving" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading || saving) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <div class="dialog-body" [class.is-saving]="saving">
        @if (cfg) {
          <div class="status-banner" [class.connected]="cfg.isConnected">
            <mat-icon>{{ cfg.isConnected ? 'check_circle' : 'cloud_off' }}</mat-icon>
            <div class="sb-text">
              <strong>
                {{ cfg.isConnected ? 'Google Calendar Connected' : 'Not Connected to Google Calendar OAuth Yet' }}
              </strong>
              <div class="sb-sub">
                @if (cfg.lastSyncAt) {
                  Last Sync (IST): <span [appIstDatetime]="cfg.lastSyncAt" format="shortDatetime"></span> &bull;
                }
                {{ cfg.lastSyncStatus || 'Save OAuth credentials and click Connect Google Account, or use instant .ics / Add-to-Calendar links.' }}
              </div>
            </div>
          </div>

          <div class="redirect-box">
            <div class="rb-lbl">Authorized Redirect URI (Add in Google Cloud OAuth 2.0 Client):</div>
            <div class="rb-row">
              <code>{{ cfg.redirectUriSuggestion }}</code>
              <button type="button" mat-icon-button color="primary" [disabled]="saving || loading" matTooltip="Copy Redirect URI" (click)="copyRedirectUri()">
                <mat-icon>content_copy</mat-icon>
              </button>
            </div>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="saveConfig()" autocomplete="off" class="gcal-form">
          <div class="toggle-row">
            <mat-slide-toggle formControlName="enabled" color="primary">
              Enable Google Calendar Integration
            </mat-slide-toggle>
            <mat-slide-toggle formControlName="autoSyncOnDayClose" color="primary">
              Auto-Sync Daily Summary on Cashier Day Closing
            </mat-slide-toggle>
          </div>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Google OAuth Client ID</mat-label>
            <input matInput formControlName="clientId" name="gcal_client_id" autocomplete="off" placeholder="xxxxxxxxxx.apps.googleusercontent.com" />
          </mat-form-field>

          <div class="grid-2">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Google OAuth Client Secret</mat-label>
              <input matInput type="password" formControlName="clientSecret" name="gcal_client_secret" autocomplete="new-password"
                [placeholder]="cfg?.hasClientSecret ? 'Saved (leave blank to keep existing)' : 'Paste Client Secret'" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Target Google Calendar ID</mat-label>
              <input matInput formControlName="calendarId" name="gcal_calendar_id" autocomplete="off" placeholder="primary" />
            </mat-form-field>
          </div>

          <div class="actions-bar">
            @if (cfg?.isConnected) {
              <button type="button" matButton="filled" class="app-button-cancel" [disabled]="saving || loading" (click)="disconnect()">
                <mat-icon>link_off</mat-icon>
                <span>Disconnect</span>
              </button>
            }
            <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || loading">
              <mat-icon>save</mat-icon>
              <span>{{ saving ? 'Saving...' : 'Save Settings' }}</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="saving || loading" (click)="connectGoogle()">
              <mat-icon>login</mat-icon>
              <span>{{ cfg?.isConnected ? 'Reconnect Google' : 'Connect Google Account' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .gcal-shell { display: flex; flex-direction: column; max-height: 90vh; width: 100%; background: #ffffff; overflow: hidden; &.is-saving { cursor: wait; } }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 12px 18px; display: flex; align-items: center; gap: 12px; flex-shrink: 0;
    }
    .header-icon-box {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); flex-shrink: 0;
    }
    .header-titles {
      flex: 1; min-width: 0;
      .main-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
      .subtitle { margin: 2px 0 0; font-size: 0.76rem; color: #3b82f6; strong { color: #1e40af; } }
    }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }
    .dialog-body { padding: 16px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; &.is-saving { pointer-events: none; user-select: none; opacity: 0.72; } }
    .status-banner {
      display: flex; align-items: flex-start; gap: 10px; padding: 10px 14px; border-radius: 10px;
      background: #fffbeb; border: 1px solid #fde68a; color: #92400e;
      &.connected { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
      mat-icon { flex-shrink: 0; margin-top: 2px; }
      .sb-text strong { font-size: 0.88rem; }
      .sb-sub { font-size: 0.75rem; margin-top: 2px; opacity: 0.9; }
    }
    .redirect-box {
      background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px;
      .rb-lbl { font-size: 0.74rem; font-weight: 700; color: #475569; margin-bottom: 4px; }
      .rb-row { display: flex; align-items: center; justify-content: space-between; gap: 8px;
        code { font-size: 0.76rem; color: #1e40af; word-break: break-all; }
      }
    }
    .gcal-form { display: flex; flex-direction: column; gap: 12px; mat-form-field { width: 100%; min-width: 0; } }
    .toggle-row { display: flex; flex-wrap: wrap; gap: 16px; padding: 4px 0; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .actions-bar { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 4px; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; }
    @media (max-width: 640px) { .grid-2 { grid-template-columns: minmax(0, 1fr); } }
  `]
})
export class GoogleCalendarSyncDialogComponent implements OnInit, OnDestroy {
  form: FormGroup;
  cfg: GoogleCalendarConfig | null = null;
  loading = false;
  saving = false;
  changed = false;
  private msgHandler = (ev: MessageEvent) => {
    if (ev?.data?.type === 'IMSERP_GCAL_CONNECTED') {
      this.changed = true;
      this.loadConfig();
      if (ev.data.success) {
        this.confirmDialog.alert('Google Calendar Connected', 'Your school Google Calendar account has been authorized successfully.', 'success');
      }
    }
  };

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialogRef: MatDialogRef<GoogleCalendarSyncDialogComponent>
  ) {
    this.form = this.fb.group({
      enabled: [true],
      autoSyncOnDayClose: [false],
      clientId: [''],
      clientSecret: [''],
      calendarId: ['primary']
    });
  }

  ngOnInit(): void {
    window.addEventListener('message', this.msgHandler);
    this.loadConfig();
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.msgHandler);
  }

  loadConfig(): void {
    this.loading = true;
    this.form.disable({ emitEvent: false });
    this.feesService.getGoogleCalendarConfig().pipe(finalize(() => {
      this.loading = false;
      if (!this.saving) this.form.enable({ emitEvent: false });
    })).subscribe({
      next: res => {
        this.cfg = res;
        this.form.patchValue({
          enabled: res.enabled,
          autoSyncOnDayClose: res.autoSyncOnDayClose,
          clientId: res.clientId || '',
          clientSecret: '',
          calendarId: res.calendarId || 'primary'
        });
      },
      error: () => {
        this.confirmDialog.alert('Load Failed', 'Could not load Google Calendar settings.', 'danger');
      }
    });
  }

  copyRedirectUri(): void {
    if (this.saving || this.loading || !this.cfg?.redirectUriSuggestion) return;
    navigator.clipboard?.writeText(this.cfg.redirectUriSuggestion);
    this.confirmDialog.alert('Copied', 'Authorized Redirect URI copied to clipboard.', 'success');
  }

  private buildSavePayload(clearConnection = false) {
    const v = this.form.getRawValue();
    return {
      enabled: clearConnection ? false : !!v.enabled,
      clientId: v.clientId || null,
      clientSecret: clearConnection ? null : (v.clientSecret || null),
      calendarId: v.calendarId || 'primary',
      autoSyncOnDayClose: clearConnection ? false : !!v.autoSyncOnDayClose,
      clearConnection
    };
  }

  private validateOAuthClient(requirePresent: boolean): boolean {
    const v = this.form.getRawValue();
    const cid = String(v.clientId || '').trim();
    const sec = String(v.clientSecret || '').trim();
    if (!cid) {
      if (requirePresent) {
        this.confirmDialog.alert(
          'Google Client ID Required',
          'Paste a valid Google OAuth 2.0 Client ID from Google Cloud Console (ends with .apps.googleusercontent.com). Or use Export .ics / row Calendar buttons for zero-setup Google Calendar use.',
          'warning'
        );
        return false;
      }
      return true;
    }
    if (!cid.endsWith('.apps.googleusercontent.com')) {
      this.confirmDialog.alert(
        'Invalid Google OAuth Client ID',
        'Please enter a valid OAuth 2.0 Client ID from Google Cloud Console (it must end with ".apps.googleusercontent.com", not your username).',
        'warning'
      );
      return false;
    }
    if (requirePresent && !sec && !this.cfg?.hasClientSecret) {
      this.confirmDialog.alert(
        'Google Client Secret Required',
        'Paste your Google OAuth 2.0 Client Secret from Google Cloud Console before connecting.',
        'warning'
      );
      return false;
    }
    return true;
  }

  saveConfig(): void {
    if (this.saving || this.loading) return;
    if (!this.validateOAuthClient(false)) return;
    this.setSavingLock(true);
    this.feesService.saveGoogleCalendarConfig(this.buildSavePayload(false))
      .pipe(finalize(() => this.setSavingLock(false)))
      .subscribe({
        next: res => {
          this.cfg = res;
          this.changed = true;
          this.confirmDialog.alert('Saved', 'Google Calendar configuration saved.', 'success');
        },
        error: err => {
          this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save Google Calendar config.', 'danger');
        }
      });
  }

  connectGoogle(): void {
    if (this.saving || this.loading) return;
    if (!this.validateOAuthClient(true)) return;
    this.setSavingLock(true);
    this.feesService.saveGoogleCalendarConfig(this.buildSavePayload(false)).subscribe({
      next: res => {
        this.cfg = res;
        this.changed = true;
        this.feesService.getGoogleCalendarAuthUrl()
          .pipe(finalize(() => this.setSavingLock(false)))
          .subscribe({
            next: auth => {
              window.open(auth.authUrl, 'imserp_gcal_oauth', 'width=560,height=680');
            },
            error: err => {
              this.confirmDialog.alert('Setup Needed', err?.error?.message || 'Could not generate Google OAuth link.', 'warning');
            }
          });
      },
      error: err => {
        this.setSavingLock(false);
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save Google Calendar config.', 'danger');
      }
    });
  }

  disconnect(): void {
    if (this.saving || this.loading) return;
    this.setSavingLock(true);
    this.feesService.saveGoogleCalendarConfig(this.buildSavePayload(true))
      .pipe(finalize(() => this.setSavingLock(false)))
      .subscribe({
        next: res => {
          this.cfg = res;
          this.changed = true;
          this.confirmDialog.alert('Disconnected', 'Google Calendar token cleared.', 'info');
        },
        error: err => {
          this.confirmDialog.alert('Disconnect Failed', err?.error?.message || 'Could not disconnect Google Calendar.', 'danger');
        }
      });
  }

  private setSavingLock(isSaving: boolean): void {
    this.saving = isSaving;
    this.dialogRef.disableClose = isSaving;
    if (isSaving) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
    }
  }

  close(): void {
    if (this.saving) return;
    this.dialogRef.close(this.changed);
  }
}
