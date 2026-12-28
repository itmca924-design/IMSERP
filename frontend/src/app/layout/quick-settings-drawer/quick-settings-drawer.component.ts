import { Component, HostListener, OnInit, inject, ChangeDetectionStrategy, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { QuickSettingsService, ErpThemeMode, ErpAccentColor, ErpDensity, ErpHeaderTheme } from '../../core/services/quick-settings.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { TranslationService } from '../../core/services/translation.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { RolesService, UserPermissionSummary } from '../../core/services/roles.service';

@Component({
  selector: 'app-quick-settings-drawer',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule
  ],
  templateUrl: './quick-settings-drawer.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./quick-settings-drawer.component.scss']
})
export class QuickSettingsDrawerComponent implements OnInit {
  readonly settingsService = inject(QuickSettingsService);
  readonly authService = inject(AuthService);
  readonly tenantService = inject(TenantService);
  readonly translationService = inject(TranslationService);
  readonly confirmDialog = inject(ConfirmDialogService);
  readonly rolesService = inject(RolesService);
  readonly router = inject(Router);

  activeTab: 'general' | 'modules' | 'automation' | 'appearance' | 'shortcuts' = 'general';
  updatingModules = false;
  moduleSuccessMessage: string | null = null;

  userPermissions: Record<string, UserPermissionSummary> = {};
  permissionsLoaded = false;

  ngOnInit(): void {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('imserp_reopen_quick_settings') === 'true') {
      sessionStorage.removeItem('imserp_reopen_quick_settings');
      this.settingsService.toggleDrawer(true);
    }
    this.loadPermissions();
  }

  loadPermissions(): void {
    this.rolesService.getMyPermissions().subscribe({
      next: (perms) => {
        this.userPermissions = perms || {};
        this.permissionsLoaded = true;
        this.ensureValidActiveTab();
      },
      error: (err) => {
        console.warn('Could not load user permissions for Quick Settings:', err);
        this.permissionsLoaded = true;
      }
    });
  }

  canViewTab(routeUrl: string): boolean {
    if (this.authService.isSuperAdmin()) {
      return true;
    }
    const perm = this.userPermissions[routeUrl];
    if (perm !== undefined) {
      return perm.canView;
    }
    // Fail-safe while loading or on network lag:
    // Modules and Automation remain strictly hidden for non-admins unless explicitly granted in /roles
    if (routeUrl === '/settings/quick/modules' || routeUrl === '/settings/quick/automation') {
      return false;
    }
    return true;
  }

  canViewGeneral(): boolean {
    return this.canViewTab('/settings/quick/general');
  }

  canViewModules(): boolean {
    return this.canViewTab('/settings/quick/modules');
  }

  canViewAutomation(): boolean {
    return this.canViewTab('/settings/quick/automation');
  }

  canViewAppearance(): boolean {
    return this.canViewTab('/settings/quick/appearance');
  }

  canViewShortcuts(): boolean {
    return this.canViewTab('/settings/quick/shortcuts');
  }

  hasAnyTabPermission(): boolean {
    return (
      this.canViewGeneral() ||
      this.canViewModules() ||
      this.canViewAutomation() ||
      this.canViewAppearance() ||
      this.canViewShortcuts()
    );
  }

  isTabAllowed(tab: string): boolean {
    switch (tab) {
      case 'general': return this.canViewGeneral();
      case 'modules': return this.canViewModules();
      case 'automation': return this.canViewAutomation();
      case 'appearance': return this.canViewAppearance();
      case 'shortcuts': return this.canViewShortcuts();
      default: return false;
    }
  }

  private ensureValidActiveTab(): void {
    if (this.isTabAllowed(this.activeTab)) return;
    if (this.canViewGeneral()) { this.activeTab = 'general'; return; }
    if (this.canViewAppearance()) { this.activeTab = 'appearance'; return; }
    if (this.canViewShortcuts()) { this.activeTab = 'shortcuts'; return; }
    if (this.canViewModules()) { this.activeTab = 'modules'; return; }
    if (this.canViewAutomation()) { this.activeTab = 'automation'; return; }
  }

  isModuleLicensed(moduleKey: 'school' | 'coaching' | 'hostel' | 'library' | 'transport' | 'hasSchoolModule' | 'hasCoachingModule' | 'hasHostelModule' | 'hasLibraryModule' | 'hasTransportModule'): boolean {
    return this.authService.isModuleLicensed(moduleKey);
  }

  toggleModule(moduleKey: 'hasSchoolModule' | 'hasCoachingModule' | 'hasHostelModule' | 'hasLibraryModule' | 'hasTransportModule'): void {
    if (!this.authService.isModuleLicensed(moduleKey)) {
      this.confirmDialog.alert(
        'Module Not Subscribed',
        'This module is not included in your institute\'s subscription plan. Please contact your SaaS administrator to upgrade your plan.',
        'warning'
      );
      return;
    }

    const user = this.authService.currentUser();
    if (!user || !user.tenantId) return;

    const currentSchool = this.authService.hasSchoolModule();
    const currentCoaching = this.authService.hasCoachingModule();
    const currentHostel = this.authService.hasHostelModule();
    const currentLibrary = this.authService.hasLibraryModule();
    const currentTransport = this.authService.hasTransportModule();
    const currentOrnaments = this.authService.hasOrnamentsModule();

    const updated = {
      hasSchoolModule: moduleKey === 'hasSchoolModule' ? !currentSchool : currentSchool,
      hasCoachingModule: moduleKey === 'hasCoachingModule' ? !currentCoaching : currentCoaching,
      hasHostelModule: moduleKey === 'hasHostelModule' ? !currentHostel : currentHostel,
      hasLibraryModule: moduleKey === 'hasLibraryModule' ? !currentLibrary : currentLibrary,
      hasTransportModule: moduleKey === 'hasTransportModule' ? !currentTransport : currentTransport,
      hasOrnamentsModule: currentOrnaments
    };

    const hasPrimary = this.authService.isModuleLicensed('school') || this.authService.isModuleLicensed('coaching') || this.authService.isModuleLicensed('ornaments');
    if (hasPrimary && !updated.hasSchoolModule && !updated.hasCoachingModule && !updated.hasOrnamentsModule) {
      this.confirmDialog.alert(
        'Primary Module Required',
        'Institute must have at least one primary module (School, Coaching or Ornaments) enabled.',
        'warning'
      );
      return;
    }

    this.updatingModules = true;
    this.moduleSuccessMessage = null;

    // 1. Instant soft reactive update across all open components and layout
    this.authService.updateTenantModules(updated);

    // 2. Soft-redirect if current route belongs to a disabled module
    const currentUrl = this.router.url.toLowerCase();
    if (!updated.hasSchoolModule && (currentUrl.includes('/school') || currentUrl.includes('/promotion'))) {
      this.router.navigate(['/dashboard']);
    } else if (!updated.hasCoachingModule && currentUrl.includes('/batches')) {
      this.router.navigate(['/dashboard']);
    } else if (!updated.hasSchoolModule && !updated.hasCoachingModule && currentUrl.includes('/tests')) {
      this.router.navigate(['/dashboard']);
    } else if (!updated.hasHostelModule && currentUrl.includes('/hostel')) {
      this.router.navigate(['/dashboard']);
    } else if (!updated.hasLibraryModule && currentUrl.includes('/library')) {
      this.router.navigate(['/dashboard']);
    } else if (!updated.hasTransportModule && currentUrl.includes('/transport')) {
      this.router.navigate(['/dashboard']);
    }

    // 3. Save to backend asynchronously without reloading the page
    this.tenantService.updateTenantModules(user.tenantId, updated).subscribe({
      next: () => {
        this.updatingModules = false;
        this.moduleSuccessMessage = 'Module preference saved!';
        setTimeout(() => {
          this.moduleSuccessMessage = null;
        }, 3500);
      },
      error: (err) => {
        this.updatingModules = false;
        // Rollback state if server request fails
        this.authService.updateTenantModules({
          hasSchoolModule: currentSchool,
          hasCoachingModule: currentCoaching,
          hasHostelModule: currentHostel,
          hasLibraryModule: currentLibrary,
          hasTransportModule: currentTransport
        });
        const msg = err?.error?.message || 'Failed to update module settings.';
        this.confirmDialog.alert('Save Failed', msg, 'danger');
        console.error('Failed to update tenant modules:', err);
      }
    });
  }

  readonly academicSessions = ['2026-2027', '2025-2026', '2027-2028'];

  readonly accentOptions: { id: ErpAccentColor; name: string; hex: string }[] = [
    { id: 'indigo',  name: 'Royal Indigo',    hex: '#4f46e5' },
    { id: 'emerald', name: 'Emerald Green',   hex: '#059669' },
    { id: 'blue',    name: 'Sky Blue',        hex: '#0284c7' },
    { id: 'purple',  name: 'Vibrant Purple',  hex: '#7c3aed' },
    { id: 'amber',   name: 'Sunset Amber',    hex: '#d97706' },
    { id: 'rose',    name: 'Rose Pink',       hex: '#e11d48' },
    { id: 'teal',    name: 'Deep Teal',       hex: '#0d9488' },
    { id: 'cyan',    name: 'Electric Cyan',   hex: '#0891b2' },
    { id: 'orange',  name: 'Vivid Orange',    hex: '#ea580c' },
    { id: 'lime',    name: 'Fresh Lime',      hex: '#65a30d' },
    { id: 'crimson', name: 'Crimson Red',     hex: '#dc2626' },
    { id: 'slate',   name: 'Cool Slate',      hex: '#475569' }
  ];

  @HostListener('window:keydown.escape')
  handleEscape(): void {
    if (this.settingsService.isDrawerOpen()) {
      this.settingsService.toggleDrawer(false);
    }
  }

  onToggleDrawer(): void {
    this.settingsService.toggleDrawer();
  }

  onCloseDrawer(): void {
    this.settingsService.toggleDrawer(false);
  }

  setTheme(theme: ErpThemeMode): void {
    this.settingsService.setTheme(theme);
    if (theme === 'dark') {
      this.settingsService.setHeaderTheme('dark');
    }
  }

  setAccent(accent: ErpAccentColor): void {
    this.settingsService.setAccent(accent);
    this.settingsService.setHeaderTheme('accent');
  }

  setHeaderTheme(headerTheme: ErpHeaderTheme): void {
    this.settingsService.setHeaderTheme(headerTheme);
  }

  setDensity(density: ErpDensity): void {
    this.settingsService.setDensity(density);
  }

  setAcademicSession(session: string): void {
    this.settingsService.setAcademicSession(session);
  }

  setLanguage(lang: 'en' | 'hi'): void {
    if (this.translationService.currentLang() === lang) return;
    this.translationService.setLanguage(lang);
  }

  toggleLanguage(): void {
    this.translationService.toggleLanguage();
  }

  resetDefaults(): void {
    this.settingsService.resetToDefaults();
  }

  clearCacheAndReload(): void {
    this.confirmDialog.confirm(
      'Clear Local Cache',
      'Are you sure you want to clear local cache and refresh School ERP? Unsaved form drafts may be reset.',
      'warning',
      'Clear & Refresh'
    ).subscribe(confirmed => {
      if (confirmed) {
        this.settingsService.clearLocalCacheAndReload();
      }
    });
  }

  runningJob: string | null = null;
  jobMessage: string | null = null;
  jobSuccess: boolean = true;
  savingAutoPilotSchedule = false;
  readonly monthDays = Array.from({ length: 28 }, (_, i) => i + 1);
  readonly autoPilotScheduleForm = new FormGroup({
    dayOfMonth: new FormControl<number>(25, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1), Validators.max(28)]
    }),
    runTime: new FormControl<string>('22:00', {
      nonNullable: true,
      validators: [Validators.required]
    })
  });

  private readonly syncAutoPilotScheduleEffect = effect(() => {
    const day = this.settingsService.autoPilotInvoicingDay() || 25;
    const t = this.settingsService.autoPilotInvoicingTime() || '22:00';
    if (
      this.autoPilotScheduleForm.controls.dayOfMonth.value !== day ||
      this.autoPilotScheduleForm.controls.runTime.value !== t
    ) {
      this.autoPilotScheduleForm.patchValue({ dayOfMonth: day, runTime: t }, { emitEvent: false });
      this.autoPilotScheduleForm.markAsPristine();
    }
  });

  get hasAutoPilotScheduleChanges(): boolean {
    const day = Number(this.autoPilotScheduleForm.controls.dayOfMonth.value);
    const t = this.autoPilotScheduleForm.controls.runTime.value;
    return (
      day !== (this.settingsService.autoPilotInvoicingDay() || 25) ||
      t !== (this.settingsService.autoPilotInvoicingTime() || '22:00')
    );
  }

  onSaveAutoPilotSchedule(): void {
    if (this.autoPilotScheduleForm.invalid || this.savingAutoPilotSchedule) return;
    const { dayOfMonth, runTime } = this.autoPilotScheduleForm.getRawValue();
    this.savingAutoPilotSchedule = true;
    this.settingsService.saveAutoPilotSchedule(dayOfMonth, runTime).subscribe({
      next: () => {
        this.savingAutoPilotSchedule = false;
        this.autoPilotScheduleForm.markAsPristine();
        const dayOrd = this.settingsService.formatOrdinalDay(dayOfMonth);
        const timeFormatted = this.settingsService.getAutoPilotTimeFormatted();
        this.confirmDialog.alert(
          'Auto-Pilot Schedule Saved',
          `Auto-Pilot Monthly Fee Invoicing is now scheduled for the ${dayOrd} of every month at ${timeFormatted} IST.\n\nNext month's invoices will automatically generate on that date & time.`,
          'success'
        );
      },
      error: (err) => {
        this.savingAutoPilotSchedule = false;
        this.confirmDialog.alert(
          'Save Schedule Failed',
          err?.error?.message || 'Unable to update Auto-Pilot schedule. Please try again.',
          'danger'
        );
      }
    });
  }

  onRunJob(jobName: string, event: MouseEvent): void {
    event.stopPropagation();
    if (jobName === 'autopilot') {
      const schedDay = this.settingsService.getAutoPilotDayOrdinal();
      const schedTime = this.settingsService.getAutoPilotTimeFormatted();
      this.confirmDialog.confirm(
        'Run Auto-Pilot Right Now?',
        `Auto-Pilot is already scheduled to run automatically on the ${schedDay} night at ${schedTime} IST.\n\nIf you click "Force Run Now", it will IMMEDIATELY generate NEXT month's invoices right now without waiting for the scheduled run.`,
        'Force Run Now',
        'Cancel',
        'warning'
      ).subscribe(confirmed => {
        if (confirmed) {
          this.executeRunJob(jobName);
        }
      });
      return;
    }
    this.executeRunJob(jobName);
  }

  private executeRunJob(jobName: string): void {
    this.runningJob = jobName;
    this.jobMessage = null;

    this.settingsService.runJob(jobName).subscribe({
      next: (res) => {
        this.runningJob = null;
        this.jobSuccess = res.success;
        this.jobMessage = res.message;
        setTimeout(() => {
          if (this.jobMessage === res.message) this.jobMessage = null;
        }, 6000);
      },
      error: (err) => {
        this.runningJob = null;
        this.jobSuccess = false;
        this.jobMessage = err.error?.message || 'Automation trigger failed.';
        setTimeout(() => {
          this.jobMessage = null;
        }, 6000);
      }
    });
  }

  playTestChime(): void {
    this.settingsService.playChime(640, 0.15, 'triangle');
  }
}
