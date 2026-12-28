import { Injectable, signal, effect, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ErpThemeMode = 'light' | 'dark' | 'auto';
export type ErpAccentColor = 'default' | 'indigo' | 'emerald' | 'blue' | 'purple' | 'amber' | 'rose' | 'teal' | 'cyan' | 'orange' | 'lime' | 'crimson' | 'slate';
export type ErpDensity = 'comfortable' | 'compact';
export type ErpHeaderTheme = 'accent' | 'light' | 'dark';

export interface ErpSettingsState {
  theme: ErpThemeMode;
  accent: ErpAccentColor;
  headerTheme: ErpHeaderTheme;
  academicSession: string;
  density: ErpDensity;
  whatsappFeeAlerts: boolean;
  absentSmsAlerts: boolean;
  dueFeeReminders: boolean;
  biometricSync: boolean;
  lateFeeCalc: boolean;
  autoPilotInvoicing?: boolean;
  soundEffects: boolean;
  autoRefreshInterval: number; // in seconds, 0 = off
}

export interface AutomationSettingsDto {
  id?: string;
  tenantId: string;
  whatsAppFeeReceiptsEnabled: boolean;
  dailyAbsenteeAlertEnabled: boolean;
  dailyAbsenteeAlertTime: string;
  lastAbsenteeAlertDate?: string | null;
  feeDueRemindersEnabled: boolean;
  feeDueDaysPrior: number;
  lastFeeReminderDate?: string | null;
  biometricSyncEnabled: boolean;
  lastBiometricSyncAt?: string | null;
  lateFeeAutoComputeEnabled: boolean;
  lateFeeDailyRate: number;
  lateFeeGraceDays: number;
  lateFineMode?: string;
  lateFineDueCutoffDay?: number;
  lateFineAmount?: number;
  receiptFooterNoteEnglish?: string | null;
  receiptFooterNoteHindi?: string | null;
  showFooterNoteOnReceipt?: boolean;
  showFooterNoteOnDueSlip?: boolean;
  autoPilotFeeInvoicingEnabled?: boolean;
  autoPilotInvoicingDayOfMonth?: number;
  autoPilotInvoicingTime?: string;
  lastAutoPilotInvoicingRun?: string | null;
  admissionCutoffDay?: number;
  admissionRolloverPolicy?: string;
  financialYearStartMonth?: number;
  updatedAt?: string | null;
}

export interface RunJobResult {
  jobName: string;
  success: boolean;
  message: string;
  processedCount: number;
  executedAt: string;
  details?: string[];
}

const STORAGE_KEY = 'imserp_quick_settings_v1';

const DEFAULT_SETTINGS: ErpSettingsState = {
  theme: 'light',
  accent: 'default',
  headerTheme: 'accent',
  academicSession: '2026-2027',
  density: 'comfortable',
  whatsappFeeAlerts: true,
  absentSmsAlerts: true,
  dueFeeReminders: true,
  biometricSync: true,
  lateFeeCalc: true,
  autoPilotInvoicing: false,
  soundEffects: true,
  autoRefreshInterval: 0
};

@Injectable({
  providedIn: 'root'
})
export class QuickSettingsService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/automation-settings`;

  // Drawer open/close state
  readonly isDrawerOpen = signal<boolean>(false);

  // Settings signals
  readonly theme = signal<ErpThemeMode>(DEFAULT_SETTINGS.theme);
  readonly accent = signal<ErpAccentColor>(DEFAULT_SETTINGS.accent);
  readonly headerTheme = signal<ErpHeaderTheme>(DEFAULT_SETTINGS.headerTheme);
  readonly academicSession = signal<string>(DEFAULT_SETTINGS.academicSession);
  readonly density = signal<ErpDensity>(DEFAULT_SETTINGS.density);
  readonly whatsappFeeAlerts = signal<boolean>(DEFAULT_SETTINGS.whatsappFeeAlerts);
  readonly absentSmsAlerts = signal<boolean>(DEFAULT_SETTINGS.absentSmsAlerts);
  readonly dueFeeReminders = signal<boolean>(DEFAULT_SETTINGS.dueFeeReminders);
  readonly biometricSync = signal<boolean>(DEFAULT_SETTINGS.biometricSync);
  readonly lateFeeCalc = signal<boolean>(DEFAULT_SETTINGS.lateFeeCalc);
  readonly lateFineMode = signal<'MonthlySlab' | 'Flat' | 'PerDay'>('MonthlySlab');
  readonly lateFineDueCutoffDay = signal<number>(10);
  readonly lateFineAmount = signal<number>(50);
  readonly lateFeeGraceDays = signal<number>(0);
  readonly receiptFooterNoteEnglish = signal<string>('Fees once paid are non-refundable. Please keep this receipt safe for future academic reference.');
  readonly receiptFooterNoteHindi = signal<string>('जमा किया गया शुल्क वापस नहीं होगा। कृपया भविष्य के संदर्भ हेतु इस रसीद को सुरक्षित रखें।');
  readonly showFooterNoteOnReceipt = signal<boolean>(true);
  readonly showFooterNoteOnDueSlip = signal<boolean>(true);
  readonly autoPilotInvoicing = signal<boolean>(DEFAULT_SETTINGS.autoPilotInvoicing ?? false);
  readonly autoPilotInvoicingDay = signal<number>(25);
  readonly autoPilotInvoicingTime = signal<string>('22:00');
  readonly admissionCutoffDay = signal<number>(20);
  readonly admissionRolloverPolicy = signal<string>('NextMonthFull');
  readonly financialYearStartMonth = signal<number>(4);
  readonly soundEffects = signal<boolean>(DEFAULT_SETTINGS.soundEffects);
  readonly autoRefreshInterval = signal<number>(DEFAULT_SETTINGS.autoRefreshInterval);

  readonly backendSettings = signal<AutomationSettingsDto | null>(null);
  readonly isSyncing = signal<boolean>(false);

  constructor() {
    this.loadFromStorage();
    this.loadFromBackend();

    // Setup effect to persist and apply DOM classes whenever settings change
    effect(() => {
      const state: ErpSettingsState = {
        theme: this.theme(),
        accent: this.accent(),
        headerTheme: this.headerTheme(),
        academicSession: this.academicSession(),
        density: this.density(),
        whatsappFeeAlerts: this.whatsappFeeAlerts(),
        absentSmsAlerts: this.absentSmsAlerts(),
        dueFeeReminders: this.dueFeeReminders(),
        biometricSync: this.biometricSync(),
        lateFeeCalc: this.lateFeeCalc(),
        soundEffects: this.soundEffects(),
        autoRefreshInterval: this.autoRefreshInterval()
      };
      this.saveToStorage(state);
      this.applyToDom(state);
    });
  }

  loadFromBackend(): void {
    this.http.get<AutomationSettingsDto>(this.API_URL).subscribe({
      next: (res) => {
        if (!res) return;
        this.backendSettings.set(res);
        this.whatsappFeeAlerts.set(res.whatsAppFeeReceiptsEnabled);
        this.absentSmsAlerts.set(res.dailyAbsenteeAlertEnabled);
        this.dueFeeReminders.set(res.feeDueRemindersEnabled);
        this.biometricSync.set(res.biometricSyncEnabled);
        this.lateFeeCalc.set(res.lateFeeAutoComputeEnabled);
        if (res.lateFineMode) {
          this.lateFineMode.set(res.lateFineMode as any);
        }
        if (res.lateFineDueCutoffDay !== undefined && res.lateFineDueCutoffDay !== null) {
          this.lateFineDueCutoffDay.set(res.lateFineDueCutoffDay);
        }
        if (res.lateFineAmount !== undefined && res.lateFineAmount !== null) {
          this.lateFineAmount.set(res.lateFineAmount);
        }
        if (res.lateFeeGraceDays !== undefined && res.lateFeeGraceDays !== null) {
          this.lateFeeGraceDays.set(res.lateFeeGraceDays);
        }
        if (res.receiptFooterNoteEnglish !== undefined && res.receiptFooterNoteEnglish !== null) {
          this.receiptFooterNoteEnglish.set(res.receiptFooterNoteEnglish);
        }
        if (res.receiptFooterNoteHindi !== undefined && res.receiptFooterNoteHindi !== null) {
          this.receiptFooterNoteHindi.set(res.receiptFooterNoteHindi);
        }
        if (res.showFooterNoteOnReceipt !== undefined && res.showFooterNoteOnReceipt !== null) {
          this.showFooterNoteOnReceipt.set(res.showFooterNoteOnReceipt);
        }
        if (res.showFooterNoteOnDueSlip !== undefined && res.showFooterNoteOnDueSlip !== null) {
          this.showFooterNoteOnDueSlip.set(res.showFooterNoteOnDueSlip);
        }
        this.autoPilotInvoicing.set(res.autoPilotFeeInvoicingEnabled ?? false);
        if (res.autoPilotInvoicingDayOfMonth !== undefined && res.autoPilotInvoicingDayOfMonth !== null && res.autoPilotInvoicingDayOfMonth > 0) {
          this.autoPilotInvoicingDay.set(Math.min(28, Math.max(1, res.autoPilotInvoicingDayOfMonth)));
        }
        if (res.autoPilotInvoicingTime) {
          this.autoPilotInvoicingTime.set(res.autoPilotInvoicingTime);
        }
        if (res.admissionCutoffDay !== undefined && res.admissionCutoffDay !== null) {
          this.admissionCutoffDay.set(res.admissionCutoffDay);
        }
        if (res.admissionRolloverPolicy) {
          this.admissionRolloverPolicy.set(res.admissionRolloverPolicy);
        }
        if (res.financialYearStartMonth !== undefined && res.financialYearStartMonth !== null) {
          this.financialYearStartMonth.set(res.financialYearStartMonth);
        }
      },
      error: () => {
        // Fall back gracefully to localStorage if backend is still initializing
      }
    });
  }

  syncToBackend(): void {
    this.isSyncing.set(true);
    const payload = {
      whatsAppFeeReceiptsEnabled: this.whatsappFeeAlerts(),
      dailyAbsenteeAlertEnabled: this.absentSmsAlerts(),
      dailyAbsenteeAlertTime: this.backendSettings()?.dailyAbsenteeAlertTime || '10:30',
      feeDueRemindersEnabled: this.dueFeeReminders(),
      feeDueDaysPrior: this.backendSettings()?.feeDueDaysPrior || 3,
      biometricSyncEnabled: this.biometricSync(),
      lateFeeAutoComputeEnabled: this.lateFeeCalc(),
      lateFeeDailyRate: this.backendSettings()?.lateFeeDailyRate || 10,
      lateFeeGraceDays: this.lateFeeGraceDays(),
      lateFineMode: this.lateFineMode(),
      lateFineDueCutoffDay: this.lateFineDueCutoffDay(),
      lateFineAmount: this.lateFineAmount(),
      receiptFooterNoteEnglish: this.receiptFooterNoteEnglish(),
      receiptFooterNoteHindi: this.receiptFooterNoteHindi(),
      showFooterNoteOnReceipt: this.showFooterNoteOnReceipt(),
      showFooterNoteOnDueSlip: this.showFooterNoteOnDueSlip(),
      autoPilotFeeInvoicingEnabled: this.autoPilotInvoicing(),
      autoPilotInvoicingDayOfMonth: Math.min(28, Math.max(1, this.autoPilotInvoicingDay() || 25)),
      autoPilotInvoicingTime: this.autoPilotInvoicingTime() || '22:00',
      admissionCutoffDay: this.admissionCutoffDay(),
      admissionRolloverPolicy: this.admissionRolloverPolicy(),
      financialYearStartMonth: this.financialYearStartMonth()
    };

    this.http.put<AutomationSettingsDto>(this.API_URL, payload).subscribe({
      next: (res) => {
        this.backendSettings.set(res);
        this.isSyncing.set(false);
      },
      error: () => {
        this.isSyncing.set(false);
      }
    });
  }

  updateBillingCutoffSettings(
    cutoffDay: number,
    policy: string = 'NextMonthFull',
    fyStartMonth: number = 4,
    autoPilot?: { enabled?: boolean; dayOfMonth?: number; time?: string }
  ): Observable<AutomationSettingsDto> {
    this.isSyncing.set(true);
    const current = this.backendSettings();
    const resolvedAutoPilotEnabled = autoPilot?.enabled ?? this.autoPilotInvoicing() ?? current?.autoPilotFeeInvoicingEnabled ?? false;
    const resolvedAutoPilotDay = Math.min(28, Math.max(1, Number(autoPilot?.dayOfMonth ?? (this.autoPilotInvoicingDay() || current?.autoPilotInvoicingDayOfMonth || 25))));
    const resolvedAutoPilotTime = autoPilot?.time || this.autoPilotInvoicingTime() || current?.autoPilotInvoicingTime || '22:00';
    const payload = {
      whatsAppFeeReceiptsEnabled: current?.whatsAppFeeReceiptsEnabled ?? this.whatsappFeeAlerts(),
      dailyAbsenteeAlertEnabled: current?.dailyAbsenteeAlertEnabled ?? this.absentSmsAlerts(),
      dailyAbsenteeAlertTime: current?.dailyAbsenteeAlertTime || '10:30',
      feeDueRemindersEnabled: current?.feeDueRemindersEnabled ?? this.dueFeeReminders(),
      feeDueDaysPrior: current?.feeDueDaysPrior || 3,
      biometricSyncEnabled: current?.biometricSyncEnabled ?? this.biometricSync(),
      lateFeeAutoComputeEnabled: current?.lateFeeAutoComputeEnabled ?? this.lateFeeCalc(),
      lateFeeDailyRate: current?.lateFeeDailyRate || 10,
      lateFeeGraceDays: current?.lateFeeGraceDays ?? this.lateFeeGraceDays(),
      lateFineMode: current?.lateFineMode ?? this.lateFineMode(),
      lateFineDueCutoffDay: current?.lateFineDueCutoffDay ?? this.lateFineDueCutoffDay(),
      lateFineAmount: current?.lateFineAmount ?? this.lateFineAmount(),
      receiptFooterNoteEnglish: current?.receiptFooterNoteEnglish ?? this.receiptFooterNoteEnglish(),
      receiptFooterNoteHindi: current?.receiptFooterNoteHindi ?? this.receiptFooterNoteHindi(),
      showFooterNoteOnReceipt: current?.showFooterNoteOnReceipt ?? this.showFooterNoteOnReceipt(),
      showFooterNoteOnDueSlip: current?.showFooterNoteOnDueSlip ?? this.showFooterNoteOnDueSlip(),
      autoPilotFeeInvoicingEnabled: resolvedAutoPilotEnabled,
      autoPilotInvoicingDayOfMonth: resolvedAutoPilotDay,
      autoPilotInvoicingTime: resolvedAutoPilotTime,
      admissionCutoffDay: cutoffDay,
      admissionRolloverPolicy: policy,
      financialYearStartMonth: fyStartMonth
    };

    return this.http.put<AutomationSettingsDto>(this.API_URL, payload).pipe(
      tap((res) => {
        this.backendSettings.set(res);
        this.admissionCutoffDay.set(res.admissionCutoffDay ?? cutoffDay);
        this.admissionRolloverPolicy.set(res.admissionRolloverPolicy ?? policy);
        this.financialYearStartMonth.set(res.financialYearStartMonth ?? fyStartMonth);
        this.autoPilotInvoicing.set(res.autoPilotFeeInvoicingEnabled ?? resolvedAutoPilotEnabled);
        if (res.autoPilotInvoicingDayOfMonth && res.autoPilotInvoicingDayOfMonth > 0) {
          this.autoPilotInvoicingDay.set(Math.min(28, Math.max(1, res.autoPilotInvoicingDayOfMonth)));
        }
        if (res.autoPilotInvoicingTime) {
          this.autoPilotInvoicingTime.set(res.autoPilotInvoicingTime);
        }
        this.isSyncing.set(false);
      })
    );
  }

  updateFeePolicySettings(policy: {
    lateFeeAutoComputeEnabled: boolean;
    lateFineMode: 'MonthlySlab' | 'Flat' | 'PerDay';
    lateFineDueCutoffDay: number;
    lateFineAmount: number;
    lateFeeGraceDays: number;
    receiptFooterNoteEnglish: string;
    receiptFooterNoteHindi: string;
    showFooterNoteOnReceipt: boolean;
    showFooterNoteOnDueSlip: boolean;
  }): Observable<AutomationSettingsDto> {
    this.isSyncing.set(true);
    const current = this.backendSettings();
    const payload = {
      whatsAppFeeReceiptsEnabled: current?.whatsAppFeeReceiptsEnabled ?? this.whatsappFeeAlerts(),
      dailyAbsenteeAlertEnabled: current?.dailyAbsenteeAlertEnabled ?? this.absentSmsAlerts(),
      dailyAbsenteeAlertTime: current?.dailyAbsenteeAlertTime || '10:30',
      feeDueRemindersEnabled: current?.feeDueRemindersEnabled ?? this.dueFeeReminders(),
      feeDueDaysPrior: current?.feeDueDaysPrior || 3,
      biometricSyncEnabled: current?.biometricSyncEnabled ?? this.biometricSync(),
      lateFeeAutoComputeEnabled: policy.lateFeeAutoComputeEnabled,
      lateFeeDailyRate: current?.lateFeeDailyRate || 10,
      lateFeeGraceDays: policy.lateFeeGraceDays,
      lateFineMode: policy.lateFineMode,
      lateFineDueCutoffDay: policy.lateFineDueCutoffDay,
      lateFineAmount: policy.lateFineAmount,
      receiptFooterNoteEnglish: policy.receiptFooterNoteEnglish,
      receiptFooterNoteHindi: policy.receiptFooterNoteHindi,
      showFooterNoteOnReceipt: policy.showFooterNoteOnReceipt,
      showFooterNoteOnDueSlip: policy.showFooterNoteOnDueSlip,
      autoPilotFeeInvoicingEnabled: this.autoPilotInvoicing(),
      autoPilotInvoicingDayOfMonth: Math.min(28, Math.max(1, this.autoPilotInvoicingDay() || current?.autoPilotInvoicingDayOfMonth || 25)),
      autoPilotInvoicingTime: this.autoPilotInvoicingTime() || current?.autoPilotInvoicingTime || '22:00',
      admissionCutoffDay: current?.admissionCutoffDay ?? this.admissionCutoffDay(),
      admissionRolloverPolicy: current?.admissionRolloverPolicy ?? this.admissionRolloverPolicy(),
      financialYearStartMonth: current?.financialYearStartMonth ?? this.financialYearStartMonth()
    };

    return this.http.put<AutomationSettingsDto>(this.API_URL, payload).pipe(
      tap((res) => {
        this.backendSettings.set(res);
        this.lateFeeCalc.set(res.lateFeeAutoComputeEnabled);
        if (res.lateFineMode) this.lateFineMode.set(res.lateFineMode as any);
        if (res.lateFineDueCutoffDay !== undefined && res.lateFineDueCutoffDay !== null) this.lateFineDueCutoffDay.set(res.lateFineDueCutoffDay);
        if (res.lateFineAmount !== undefined && res.lateFineAmount !== null) this.lateFineAmount.set(res.lateFineAmount);
        if (res.lateFeeGraceDays !== undefined && res.lateFeeGraceDays !== null) this.lateFeeGraceDays.set(res.lateFeeGraceDays);
        if (res.receiptFooterNoteEnglish !== undefined && res.receiptFooterNoteEnglish !== null) this.receiptFooterNoteEnglish.set(res.receiptFooterNoteEnglish);
        if (res.receiptFooterNoteHindi !== undefined && res.receiptFooterNoteHindi !== null) this.receiptFooterNoteHindi.set(res.receiptFooterNoteHindi);
        if (res.showFooterNoteOnReceipt !== undefined && res.showFooterNoteOnReceipt !== null) this.showFooterNoteOnReceipt.set(res.showFooterNoteOnReceipt);
        if (res.showFooterNoteOnDueSlip !== undefined && res.showFooterNoteOnDueSlip !== null) this.showFooterNoteOnDueSlip.set(res.showFooterNoteOnDueSlip);
        this.isSyncing.set(false);
      })
    );
  }

  runJob(jobName: string): Observable<RunJobResult> {
    return this.http.post<RunJobResult>(`${this.API_URL}/run/${jobName}`, {}).pipe(
      tap(res => {
        if (res) {
          this.loadFromBackend();
          if (this.soundEffects()) {
            this.playChime(750, 0.15, 'sine');
          }
        }
      })
    );
  }

  toggleDrawer(open?: boolean): void {
    if (typeof open === 'boolean') {
      this.isDrawerOpen.set(open);
    } else {
      this.isDrawerOpen.update(v => !v);
    }

    if (this.isDrawerOpen() && this.soundEffects()) {
      this.playChime(640, 0.08, 'sine');
    }
  }

  setTheme(mode: ErpThemeMode): void {
    this.theme.set(mode);
    if (this.soundEffects()) this.playChime(800, 0.06);
  }

  setAccent(color: ErpAccentColor): void {
    this.accent.set(color);
    if (this.headerTheme() !== 'light') {
      this.headerTheme.set('accent');
    }
    if (this.soundEffects()) this.playChime(900, 0.06);
  }

  setHeaderTheme(theme: ErpHeaderTheme): void {
    this.headerTheme.set(theme);
    if (this.soundEffects()) this.playChime(850, 0.06);
  }

  setAcademicSession(session: string): void {
    this.academicSession.set(session);
    if (this.soundEffects()) this.playChime(520, 0.1);
  }

  setDensity(density: ErpDensity): void {
    this.density.set(density);
  }

  toggleWhatsappFee(val?: boolean): void {
    this.whatsappFeeAlerts.update(v => typeof val === 'boolean' ? val : !v);
    this.syncToBackend();
  }

  toggleAbsentSms(val?: boolean): void {
    this.absentSmsAlerts.update(v => typeof val === 'boolean' ? val : !v);
    this.syncToBackend();
  }

  toggleDueFeeReminders(val?: boolean): void {
    this.dueFeeReminders.update(v => typeof val === 'boolean' ? val : !v);
    this.syncToBackend();
  }

  toggleBiometricSync(val?: boolean): void {
    this.biometricSync.update(v => typeof val === 'boolean' ? val : !v);
    this.syncToBackend();
  }

  toggleLateFeeCalc(val?: boolean): void {
    this.lateFeeCalc.update(v => typeof val === 'boolean' ? val : !v);
    this.syncToBackend();
  }

  toggleAutoPilotInvoicing(val?: boolean): void {
    this.autoPilotInvoicing.update(v => typeof val === 'boolean' ? val : !v);
    this.syncToBackend();
  }

  setAutoPilotInvoicingTime(timeStr: string): void {
    if (!timeStr) return;
    this.autoPilotInvoicingTime.set(timeStr);
    this.syncToBackend();
  }

  setAutoPilotInvoicingDay(day: number): void {
    const clamped = Math.min(28, Math.max(1, Math.round(Number(day) || 25)));
    this.autoPilotInvoicingDay.set(clamped);
    this.syncToBackend();
  }

  saveAutoPilotSchedule(dayOfMonth: number, timeStr: string, enabled?: boolean): Observable<AutomationSettingsDto> {
    const clampedDay = Math.min(28, Math.max(1, Math.round(Number(dayOfMonth) || 25)));
    const resolvedTime = timeStr?.trim() || this.autoPilotInvoicingTime() || '22:00';
    const resolvedEnabled = typeof enabled === 'boolean' ? enabled : this.autoPilotInvoicing();
    this.isSyncing.set(true);

    const current = this.backendSettings();
    const payload = {
      whatsAppFeeReceiptsEnabled: this.whatsappFeeAlerts(),
      dailyAbsenteeAlertEnabled: this.absentSmsAlerts(),
      dailyAbsenteeAlertTime: current?.dailyAbsenteeAlertTime || '10:30',
      feeDueRemindersEnabled: this.dueFeeReminders(),
      feeDueDaysPrior: current?.feeDueDaysPrior || 3,
      biometricSyncEnabled: this.biometricSync(),
      lateFeeAutoComputeEnabled: this.lateFeeCalc(),
      lateFeeDailyRate: current?.lateFeeDailyRate || 10,
      lateFeeGraceDays: this.lateFeeGraceDays(),
      lateFineMode: this.lateFineMode(),
      lateFineDueCutoffDay: this.lateFineDueCutoffDay(),
      lateFineAmount: this.lateFineAmount(),
      receiptFooterNoteEnglish: this.receiptFooterNoteEnglish(),
      receiptFooterNoteHindi: this.receiptFooterNoteHindi(),
      showFooterNoteOnReceipt: this.showFooterNoteOnReceipt(),
      showFooterNoteOnDueSlip: this.showFooterNoteOnDueSlip(),
      autoPilotFeeInvoicingEnabled: resolvedEnabled,
      autoPilotInvoicingDayOfMonth: clampedDay,
      autoPilotInvoicingTime: resolvedTime,
      admissionCutoffDay: this.admissionCutoffDay(),
      admissionRolloverPolicy: this.admissionRolloverPolicy(),
      financialYearStartMonth: this.financialYearStartMonth()
    };

    return this.http.put<AutomationSettingsDto>(this.API_URL, payload).pipe(
      tap((res) => {
        this.backendSettings.set(res);
        this.autoPilotInvoicing.set(res.autoPilotFeeInvoicingEnabled ?? resolvedEnabled);
        this.autoPilotInvoicingDay.set(Math.min(28, Math.max(1, res.autoPilotInvoicingDayOfMonth || clampedDay)));
        this.autoPilotInvoicingTime.set(res.autoPilotInvoicingTime || resolvedTime);
        this.isSyncing.set(false);
      })
    );
  }

  formatOrdinalDay(day: number): string {
    const d = Math.min(28, Math.max(1, Math.round(Number(day) || 25)));
    if (d >= 11 && d <= 13) return `${d}th`;
    switch (d % 10) {
      case 1: return `${d}st`;
      case 2: return `${d}nd`;
      case 3: return `${d}rd`;
      default: return `${d}th`;
    }
  }

  getAutoPilotDayOrdinal(): string {
    return this.formatOrdinalDay(this.autoPilotInvoicingDay() || 25);
  }

  getAutoPilotTimeFormatted(): string {
    const raw = this.autoPilotInvoicingTime() || '22:00';
    const [hhStr, mmStr] = raw.split(':');
    const hh = Number(hhStr);
    const mm = Number(mmStr || 0);
    if (isNaN(hh)) return '10:00 PM';
    const suffix = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
  }

  toggleSoundEffects(val?: boolean): void {
    this.soundEffects.update(v => typeof val === 'boolean' ? val : !v);
  }

  setAutoRefreshInterval(sec: number): void {
    this.autoRefreshInterval.set(sec);
  }

  resetToDefaults(): void {
    this.theme.set(DEFAULT_SETTINGS.theme);
    this.accent.set(DEFAULT_SETTINGS.accent);
    this.headerTheme.set(DEFAULT_SETTINGS.headerTheme);
    this.academicSession.set(DEFAULT_SETTINGS.academicSession);
    this.density.set(DEFAULT_SETTINGS.density);
    this.whatsappFeeAlerts.set(DEFAULT_SETTINGS.whatsappFeeAlerts);
    this.absentSmsAlerts.set(DEFAULT_SETTINGS.absentSmsAlerts);
    this.dueFeeReminders.set(DEFAULT_SETTINGS.dueFeeReminders);
    this.biometricSync.set(DEFAULT_SETTINGS.biometricSync);
    this.lateFeeCalc.set(DEFAULT_SETTINGS.lateFeeCalc);
    this.soundEffects.set(DEFAULT_SETTINGS.soundEffects);
    this.autoRefreshInterval.set(DEFAULT_SETTINGS.autoRefreshInterval);
    this.syncToBackend();
  }

  /**
   * Play a clean, subtle synthesizer audio chime via Web Audio API
   */
  playChime(freq = 587.33, duration = 0.12, type: OscillatorType = 'sine'): void {
    if (!this.soundEffects()) return;
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, audioCtx.currentTime + duration);

      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Audio context might be restricted before user gesture
    }
  }

  clearLocalCacheAndReload(): void {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && !key.includes('token') && !key.includes('auth') && !key.includes('user')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
      window.location.reload();
    } catch (e) {
      window.location.reload();
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<ErpSettingsState>;

      if (parsed.theme) this.theme.set(parsed.theme);
      if (parsed.accent) this.accent.set(parsed.accent);
      if (parsed.headerTheme) this.headerTheme.set(parsed.headerTheme);
      if (parsed.academicSession) this.academicSession.set(parsed.academicSession);
      if (parsed.density) this.density.set(parsed.density);
      if (typeof parsed.whatsappFeeAlerts === 'boolean') this.whatsappFeeAlerts.set(parsed.whatsappFeeAlerts);
      if (typeof parsed.absentSmsAlerts === 'boolean') this.absentSmsAlerts.set(parsed.absentSmsAlerts);
      if (typeof parsed.dueFeeReminders === 'boolean') this.dueFeeReminders.set(parsed.dueFeeReminders);
      if (typeof parsed.biometricSync === 'boolean') this.biometricSync.set(parsed.biometricSync);
      if (typeof parsed.lateFeeCalc === 'boolean') this.lateFeeCalc.set(parsed.lateFeeCalc);
      if (typeof parsed.soundEffects === 'boolean') this.soundEffects.set(parsed.soundEffects);
      if (typeof parsed.autoRefreshInterval === 'number') this.autoRefreshInterval.set(parsed.autoRefreshInterval);
    } catch {
      // Ignore storage parse issues
    }
  }

  private saveToStorage(state: ErpSettingsState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable or quota exceeded
    }
  }

  private applyToDom(state: ErpSettingsState): void {
    if (typeof document === 'undefined') return;
    const body = document.body;

    // Theme mode
    const isDark = state.theme === 'dark' || 
      (state.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    
    if (isDark) {
      body.classList.add('erp-dark-theme');
    } else {
      body.classList.remove('erp-dark-theme');
    }

    // Density
    if (state.density === 'compact') {
      body.classList.add('erp-compact');
    } else {
      body.classList.remove('erp-compact');
    }

    // Accent Palette — remove all, then apply selected
    const accents: ErpAccentColor[] = [
      'default', 'indigo', 'emerald', 'blue', 'purple', 'amber',
      'rose', 'teal', 'cyan', 'orange', 'lime', 'crimson', 'slate'
    ];
    accents.forEach(a => body.classList.remove(`theme-${a}`));
    body.classList.add(`theme-${state.accent}`);

    // Header Theme class on body
    const headerThemes: ErpHeaderTheme[] = ['accent', 'light', 'dark'];
    headerThemes.forEach(ht => body.classList.remove(`header-theme-${ht}`));
    body.classList.add(`header-theme-${state.headerTheme || 'accent'}`);
  }
}
