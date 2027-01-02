import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, shareReplay, finalize } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { environment } from '../../../environments/environment';
import { MenuService } from './menu.service';
import { LoadingService } from './loading.service';
import {
  appendWhatsAppSupportFooter,
  formatWhatsAppSupportContact,
  openWhatsAppTextOnly
} from '../../shared/utils/whatsapp-image-share';

export interface BranchInfo {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  contactPhone?: string | null;
  isMainBranch: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface TenantAssetItem {
  id: string;
  title: string;
  url: string;
  isDefault: boolean;
  name?: string;
  createdAt?: string;
}

export interface LoginResponse {
  token: string;
  refreshToken: string;
  userId: string;
  username: string;
  fullName: string;
  role: string;
  tenantId: string;
  instituteName: string;
  tenantCode: string;
  profilePhoto?: string | null;
  officialSeal?: string | null;
  digitalSignature?: string | null;
  officialSealsJson?: string | null;
  digitalSignaturesJson?: string | null;
  userProfilePhoto?: string | null;
  rememberMe?: boolean;
  idleTimeoutMinutes?: number;
  branchId?: string | null;
  branchName?: string | null;
  branches?: BranchInfo[] | null;
  hasSchoolModule?: boolean;
  hasCoachingModule?: boolean;
  hasHostelModule?: boolean;
  hasLibraryModule?: boolean;
  hasTransportModule?: boolean;
  hasOrnamentsModule?: boolean;
  licensedModules?: string | null;
  subscriptionPlan?: string;
  subscriptionStatus?: string;
  trialDaysLeft?: number | null;
  maxStudentsLimit?: number;
  maxBranchesLimit?: number;
  maxBiometricDevicesLimit?: number;
  allowCustomerBiometricDeviceManage?: boolean;
  isSubscriptionExpired?: boolean;
  phoneNumber?: string | null;
  identityTitle?: string | null;
  identitySubtitle?: string | null;
}

export interface RegisterTrialTenantDto {
  name: string;
  code: string;
  contactPhone?: string | null;
  address?: string | null;
  adminFullName: string;
  adminUsername: string;
  adminPassword: string;
  hasSchoolModule: boolean;
  hasCoachingModule: boolean;
  hasHostelModule: boolean;
  hasLibraryModule: boolean;
  hasTransportModule: boolean;
  hasOrnamentsModule?: boolean;
  seedSampleDemoData: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly API_URL = `${environment.apiUrl}/auth`;
  private readonly SESSION_COOKIE_NAME = 'imserp_session_alive';
  
  currentUser = signal<LoginResponse | null>(this.getUserFromStorage());
  selectedBranchId = signal<string | null>(this.getStoredBranchId());
  selectedTenantId = signal<string | null>(this.getStoredTenantId());

  readonly isSubscriptionExpired = computed(() => {
    const user = this.currentUser();
    if (!user) return false;
    if (user.role === 'SuperAdmin') return false;
    if (user.isSubscriptionExpired) return true;
    if (user.subscriptionStatus === 'Expired') return true;
    return false;
  });

  readonly hasSchoolModule = computed(() => this.isModuleEnabled('school', this.currentUser()?.hasSchoolModule, true));
  readonly hasCoachingModule = computed(() => this.isModuleEnabled('coaching', this.currentUser()?.hasCoachingModule, true));
  readonly hasHostelModule = computed(() => this.isModuleEnabled('hostel', this.currentUser()?.hasHostelModule, true));
  readonly hasLibraryModule = computed(() => this.isModuleEnabled('library', this.currentUser()?.hasLibraryModule, true));
  readonly hasTransportModule = computed(() => this.isModuleEnabled('transport', this.currentUser()?.hasTransportModule, true));
  readonly hasOrnamentsModule = computed(() => this.isModuleEnabled('ornaments', this.currentUser()?.hasOrnamentsModule, false));
  readonly isPureOrnamentsTenant = computed(() => this.hasOrnamentsModule() && !this.hasSchoolModule() && !this.hasCoachingModule());
  readonly hasInventoryModule = computed(() => this.isModuleLicensed('inventory'));
  readonly licensedModules = computed(() => this.currentUser()?.licensedModules ?? null);

  private isModuleEnabled(moduleKey: string, flag: boolean | undefined, fallback: boolean): boolean {
    const user = this.currentUser();
    if (!user) return false;
    if (user.licensedModules !== null && user.licensedModules !== undefined) {
      const parts = user.licensedModules.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
      if (!parts.includes(moduleKey)) {
        return false;
      }
    }
    return flag ?? fallback;
  }

  /** Returns the institute / coaching center name for the current tenant */
  getInstituteName(): string {
    return this.currentUser()?.instituteName || sessionStorage.getItem('instituteName') || localStorage.getItem('instituteName') || '';
  }

  /** Returns the dynamic support phone number for the active branch or tenant */
  getSupportPhone(): string {
    const user = this.currentUser();
    if (!user) return '';
    const selectedId = this.selectedBranchId() || user.branchId;
    const branches = user.branches || [];
    if (selectedId) {
      const match = branches.find(b => b.id === selectedId && b.contactPhone?.trim());
      if (match?.contactPhone?.trim()) return match.contactPhone.trim();
    }
    const mainBranch = branches.find(b => b.isMainBranch && b.contactPhone?.trim());
    if (mainBranch?.contactPhone?.trim()) return mainBranch.contactPhone.trim();
    const anyBranch = branches.find(b => b.contactPhone?.trim());
    if (anyBranch?.contactPhone?.trim()) return anyBranch.contactPhone.trim();
    return user.phoneNumber?.trim() || '';
  }

  /** Returns formatted support identifier combining dynamic phone + institute name (e.g. "9876543210 (School Name)") */
  getWhatsAppSupportContact(): string {
    return formatWhatsAppSupportContact(this.getInstituteName(), this.getSupportPhone());
  }

  /** Appends the dynamic Support phone & School Name footer to any manual WhatsApp message */
  appendWhatsAppSupport(message: string): string {
    return appendWhatsAppSupportFooter(message, {
      schoolName: this.getInstituteName(),
      contactPhone: this.getSupportPhone()
    });
  }

  /** Opens WhatsApp (wa.me) with the manual message automatically stamped with Support phone + School Name */
  openManualWhatsApp(phone?: string | null, message?: string): void {
    openWhatsAppTextOnly(phone, message, {
      schoolName: this.getInstituteName(),
      contactPhone: this.getSupportPhone()
    });
  }

  /** Checks whether a functional module is licensed/subscribed for the current tenant */
  isModuleLicensed(moduleKey: string): boolean {
    if (this.isSuperAdmin()) return true;
    const user = this.currentUser();
    if (!user) return false;

    const normalized = moduleKey.toLowerCase().replace(/^has/, '').replace(/module$/, '');
    if (user.licensedModules !== null && user.licensedModules !== undefined && normalized !== 'inventory') {
      const parts = user.licensedModules.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
      if (!parts.includes(normalized)) {
        return false;
      }
    }

    switch (normalized) {
      case 'school': return user.hasSchoolModule !== false;
      case 'coaching': return user.hasCoachingModule !== false;
      case 'hostel': return !!user.hasHostelModule;
      case 'library': return !!user.hasLibraryModule;
      case 'transport': return !!user.hasTransportModule;
      case 'ornaments': return !!user.hasOrnamentsModule;
      case 'inventory': return true;
      default: return false;
    }
  }

  // ── Role helpers ──────────────────────────────────────────────────────────
  private getRoleNormalized(): string {
    const user = this.currentUser();
    let role = user?.role || (user as any)?.roleName || sessionStorage.getItem('role') || localStorage.getItem('role') || '';
    if (!role || role === '0' || role === 'null') {
      const uname = (user?.username || sessionStorage.getItem('userName') || localStorage.getItem('userName') || '').toLowerCase().trim();
      if (uname.startsWith('student.') || uname.includes('student')) {
        role = 'Student';
      } else if (uname.startsWith('teacher') || uname.includes('faculty') || uname.startsWith('pappu')) {
        role = 'Teacher';
      } else if (uname.startsWith('parent.')) {
        role = 'Parent';
      } else if (uname === 'superadmin') {
        role = 'SuperAdmin';
      } else if (uname === 'admin') {
        const tcode = (user?.tenantCode || sessionStorage.getItem('tenantCode') || localStorage.getItem('tenantCode') || '').toUpperCase().trim();
        role = (tcode === 'SYSTEM' || !tcode) ? 'SuperAdmin' : 'InstituteAdmin';
      }
    }
    return role.toLowerCase().trim();
  }

  /** True strictly for SaaS Platform Owner / Root Administrator */
  readonly isSuperAdmin = computed(() => {
    const r = this.getRoleNormalized();
    return r === 'superadmin' || r.includes('superadmin');
  });

  /** True for Institute / Coaching Center Owner (e.g. APEX, TEST) */
  readonly isInstituteAdmin = computed(() => {
    const r = this.getRoleNormalized();
    return r === 'instituteadmin' || r.includes('admin') || r.includes('director') || r.includes('principal');
  });

  /** SuperAdmin or InstituteAdmin */
  readonly isAdmin = computed(() => {
    const r = this.getRoleNormalized();
    return r === 'superadmin' || r.includes('admin') || r.includes('director') || r.includes('principal');
  });

  // ── Subscription helpers ──────────────────────────────────────────────────
  readonly subscriptionPlan = computed(() => this.currentUser()?.subscriptionPlan ?? 'FreeTrial');
  readonly subscriptionStatus = computed(() => this.currentUser()?.subscriptionStatus ?? 'TrialActive');
  readonly trialDaysLeft = computed(() => this.currentUser()?.trialDaysLeft ?? null);
  readonly isFreeTrial = computed(() => this.subscriptionPlan() === 'FreeTrial' || this.subscriptionStatus() === 'TrialActive');
  readonly isTrialExpired = computed(() => this.subscriptionStatus() === 'TrialExpired' || (this.trialDaysLeft() !== null && this.trialDaysLeft()! <= 0));

  /** HR Manager role */
  readonly isHR = computed(() => {
    const r = this.getRoleNormalized();
    return r === 'hr' || r.includes('hr manager');
  });

  /** Teacher role (faculty login) */
  readonly isTeacher = computed(() => {
    const r = this.getRoleNormalized();
    return r.includes('teacher') || r.includes('faculty');
  });

  /** Accountant / Cashier role */
  readonly isAccountant = computed(() => {
    const r = this.getRoleNormalized();
    return r.includes('account') || r.includes('cashier');
  });

  /** Student role (student self-service login) */
  readonly isStudent = computed(() => {
    const r = this.getRoleNormalized();
    return r.includes('student');
  });

  /** Parent role (guardian login) */
  readonly isParent = computed(() => {
    const r = this.getRoleNormalized();
    return r.includes('parent');
  });

  /** Student or Parent role */
  readonly isStudentOrParent = computed(() => {
    const r = this.getRoleNormalized();
    return r.includes('student') || r.includes('parent');
  });

  /** Checks dynamic database RolePermissions for a given route & CRUD operation */
  hasRoutePermission(routeUrl: string, operation: 'view' | 'create' | 'edit' | 'delete' = 'view'): boolean {
    const r = this.getRoleNormalized();
    if (r === 'superadmin' || r.includes('superadmin') || r === 'instituteadmin') {
      return true;
    }

    const perms = this.menuService?.routePermissions() ?? {};
    const key = (routeUrl || '').trim().toLowerCase();
    const entry = perms[key];
    if (entry) {
      switch (operation) {
        case 'view': return !!entry.canView;
        case 'create': return !!entry.canCreate;
        case 'edit': return !!entry.canEdit;
        case 'delete': return !!entry.canDelete;
      }
    }

    // Fallback before menu/permissions hydrate if user holds an Admin or HR role
    return Object.keys(perms).length === 0 && (this.isAdmin() || this.isHR());
  }

  /** True if role holds Create/Edit/Delete management permissions on a route */
  canManageRoute(routeUrl: string): boolean {
    return (
      this.hasRoutePermission(routeUrl, 'create') ||
      this.hasRoutePermission(routeUrl, 'edit') ||
      this.hasRoutePermission(routeUrl, 'delete')
    );
  }

  /**
   * Can this user manage staff records?
   * Dynamically driven by Roles & Permissions DB grants (plus Admin / HR roles).
   * Regular Teacher / Faculty without /teachers management rights remains self-service.
   */
  readonly canManageStaff = computed(() => {
    if (this.isAdmin() || this.isHR()) return true;
    const perms = this.menuService?.routePermissions() ?? {};
    const staffPerm = perms['/teachers'];
    if (
      staffPerm &&
      (staffPerm.canCreate ||
        staffPerm.canEdit ||
        staffPerm.canDelete ||
        (staffPerm.canView && !this.isTeacher()))
    ) {
      return true;
    }
    return !!(
      perms['/teachers/salary']?.canEdit ||
      perms['/teachers/payments']?.canCreate ||
      perms['/teachers/payments']?.canEdit ||
      perms['/teachers/leaves']?.canEdit ||
      perms['/teachers/fnf']?.canEdit
    );
  });

  private dialog = inject(MatDialog, { optional: true });
  private menuService = inject(MenuService, { optional: true });
  private loadingService = inject(LoadingService, { optional: true });
  private authChannel: BroadcastChannel | null = null;

  constructor(private http: HttpClient, private router: Router) {
    this.syncStorageAuth();
    if (!this.currentUser() && this.isLoggedIn()) {
      this.currentUser.set(this.getUserFromStorage());
    }
    this.initAuthBroadcastChannel();
  }

  private setSessionAliveCookie(): void {
    try {
      const secureFlag = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${this.SESSION_COOKIE_NAME}=1; path=/; SameSite=Lax${secureFlag}`;
    } catch {}
  }

  private clearSessionAliveCookie(): void {
    try {
      const secureFlag = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${this.SESSION_COOKIE_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureFlag}`;
    } catch {}
  }

  private hasSessionAliveCookie(): boolean {
    try {
      return typeof document !== 'undefined' && document.cookie.split(';').some(c => c.trim().startsWith(`${this.SESSION_COOKIE_NAME}=`));
    } catch {
      return true;
    }
  }

  private initAuthBroadcastChannel(): void {
    try {
      if (typeof BroadcastChannel === 'undefined') return;
      this.authChannel = new BroadcastChannel('imserp_auth_sync');
      this.authChannel.onmessage = (ev: MessageEvent) => {
        const msg = ev?.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'AUTH_REFRESHED' && msg.payload) {
          const isRem = !!msg.rememberMe;
          if (isRem || this.sessionHasToken()) {
            this.writeAuthToStorages(msg.payload, isRem);
            this.currentUser.set(msg.payload);
          }
        } else if (msg.type === 'AUTH_LOGOUT') {
          this.clearStorageAuth(localStorage);
          this.clearStorageAuth(sessionStorage);
          this.clearSessionAliveCookie();
          this.currentUser.set(null);
          this.router.navigate(['/login'], msg.reason ? { queryParams: { reason: msg.reason } } : undefined);
        }
      };
    } catch {}
  }

  private sessionHasToken(): boolean {
    try {
      return !!sessionStorage.getItem('auth_token');
    } catch {
      return false;
    }
  }

  private syncStorageAuth(): void {
    try {
      const keys = ['auth_token', 'refresh_token', 'user_info', 'selected_branch_id', 'userId', 'userName', 'fullName', 'role', 'tenantId', 'instituteName', 'branchId', 'branchName', 'profilePhoto', 'officialSeal', 'digitalSignature', 'officialSealsJson', 'digitalSignaturesJson'];

      if (this.isRememberMe()) {
        const sessionToken = sessionStorage.getItem('auth_token');
        const localToken = localStorage.getItem('auth_token');

        if (sessionToken && !localToken) {
          for (const k of keys) {
            const val = sessionStorage.getItem(k);
            if (val) localStorage.setItem(k, val);
          }
        } else if (localToken && !sessionToken) {
          for (const k of keys) {
            const val = localStorage.getItem(k);
            if (val) sessionStorage.setItem(k, val);
          }
        }
      } else {
        // Non-remembered sessions NEVER persist auth tokens in localStorage across browser/PC restarts
        this.clearStorageAuth(localStorage);
        // Also clear restored sessionStorage if the ephemeral browser-session cookie vanished on browser/PC restart
        if (sessionStorage.getItem('auth_token') && !this.hasSessionAliveCookie()) {
          this.clearStorageAuth(sessionStorage);
        }
      }
    } catch (e) {
      console.warn('Storage sync error:', e);
    }
  }

  isRememberMe(): boolean {
    return localStorage.getItem('remember_me') === 'true';
  }

  getIdleTimeoutMinutes(): number {
    const mins = this.currentUser()?.idleTimeoutMinutes;
    return mins && mins > 0 ? mins : 60;
  }

  getActiveStorage(): Storage {
    if (this.isRememberMe()) {
      return localStorage;
    }
    return sessionStorage;
  }

  private getTargetStorages(): Storage[] {
    return this.isRememberMe() ? [sessionStorage, localStorage] : [sessionStorage];
  }

  private getStoredBranchId(): string | null {
    return sessionStorage.getItem('selected_branch_id') || (this.isRememberMe() ? localStorage.getItem('selected_branch_id') : null);
  }

  private getStoredTenantId(): string | null {
    return sessionStorage.getItem('selected_tenant_id') || (this.isRememberMe() ? localStorage.getItem('selected_tenant_id') : null);
  }

  /**
   * Dynamically resolves any tenant logo or profile photo to an absolute URL.
   * Handles relative backend paths (/uploads/tenants/...), data URLs, and full URLs.
   */
  resolveLogoUrl(photo?: string | null): string | null {
    if (!photo || typeof photo !== 'string') return null;
    const trimmed = photo.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${environment.apiBaseUrl}${cleanPath}`;
  }

  /**
   * Retrieves the current logged-in tenant's dynamic logo URL.
   * Resolves from current session state or persisted storage.
   */
  getInstituteLogoUrl(): string | null {
    const photo = this.currentUser()?.profilePhoto 
      || sessionStorage.getItem('profilePhoto') 
      || localStorage.getItem('profilePhoto');
    return this.resolveLogoUrl(photo);
  }

  /**
   * Retrieves the current logged-in tenant's dynamic official seal / rubber stamp URL.
   * Falls back dynamically to the default saved seal in OfficialSealsJson if the direct field is unset.
   */
  getOfficialSealUrl(): string | null {
    const direct = this.currentUser()?.officialSeal
      || sessionStorage.getItem('officialSeal')
      || localStorage.getItem('officialSeal');
    if (direct && direct.trim()) {
      return this.resolveLogoUrl(direct);
    }
    const vault = this.getOfficialSeals();
    const def = vault.find(s => s.isDefault) || vault[0];
    return this.resolveLogoUrl(def?.url || null);
  }

  /**
   * Retrieves the current logged-in tenant's dynamic authorized digital signature URL.
   * Falls back dynamically to the default saved signature in DigitalSignaturesJson if the direct field is unset.
   */
  getDigitalSignatureUrl(): string | null {
    const direct = this.currentUser()?.digitalSignature
      || sessionStorage.getItem('digitalSignature')
      || localStorage.getItem('digitalSignature');
    if (direct && direct.trim()) {
      return this.resolveLogoUrl(direct);
    }
    const vault = this.getDigitalSignatures();
    const def = vault.find(s => s.isDefault) || vault[0];
    return this.resolveLogoUrl(def?.url || null);
  }

  private cachedSealsRaw: string | null = null;
  private cachedSealsParsed: TenantAssetItem[] = [];
  private cachedSignsRaw: string | null = null;
  private cachedSignsParsed: TenantAssetItem[] = [];

  /**
   * Retrieves all saved official seals from the library (memoized to avoid repeated JSON.parse).
   */
  getOfficialSeals(): TenantAssetItem[] {
    const raw = this.currentUser()?.officialSealsJson
      || sessionStorage.getItem('officialSealsJson')
      || localStorage.getItem('officialSealsJson');
    if (!raw) {
      this.cachedSealsRaw = null;
      this.cachedSealsParsed = [];
      return [];
    }
    if (this.cachedSealsRaw === raw) {
      return this.cachedSealsParsed;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const list = parsed
        .map((x: any) => ({
          id: x.id || x.Id || '',
          title: x.title || x.Title || (x.name || x.Name || 'Official Seal'),
          url: x.url || x.Url || '',
          isDefault: !!(x.isDefault ?? x.IsDefault),
          name: x.name || x.Name || '',
          createdAt: x.createdAt || x.CreatedAt || ''
        }))
        .filter((item: TenantAssetItem) => !!item.url);
      this.cachedSealsRaw = raw;
      this.cachedSealsParsed = list;
      return list;
    } catch {
      return [];
    }
  }

  /**
   * Retrieves all saved digital signatures from the library (memoized to avoid repeated JSON.parse).
   */
  getDigitalSignatures(): TenantAssetItem[] {
    const raw = this.currentUser()?.digitalSignaturesJson
      || sessionStorage.getItem('digitalSignaturesJson')
      || localStorage.getItem('digitalSignaturesJson');
    if (!raw) {
      this.cachedSignsRaw = null;
      this.cachedSignsParsed = [];
      return [];
    }
    if (this.cachedSignsRaw === raw) {
      return this.cachedSignsParsed;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const list = parsed
        .map((x: any) => ({
          id: x.id || x.Id || '',
          title: x.title || x.Title || (x.name || x.Name || 'Digital Signature'),
          url: x.url || x.Url || '',
          isDefault: !!(x.isDefault ?? x.IsDefault),
          name: x.name || x.Name || '',
          createdAt: x.createdAt || x.CreatedAt || ''
        }))
        .filter((item: TenantAssetItem) => !!item.url);
      this.cachedSignsRaw = raw;
      this.cachedSignsParsed = list;
      return list;
    } catch {
      return [];
    }
  }

  login(credentials: { tenantCode: string; username: string; password: string }, rememberMe: boolean = false): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.API_URL}/login`, { ...credentials, rememberMe }).pipe(
      tap(res => {
        this.saveAuthData(res, rememberMe);
      })
    );
  }

  private inFlightRefresh$: Observable<LoginResponse> | null = null;
  private lastProactiveRefreshCheckMs = 0;

  refreshToken(): Observable<LoginResponse> {
    if (this.inFlightRefresh$) {
      return this.inFlightRefresh$;
    }

    const token = this.getToken();
    const refreshToken = this.getRefreshToken();
    const rememberMe = this.isRememberMe();
    this.inFlightRefresh$ = this.http.post<LoginResponse>(`${this.API_URL}/refresh-token`, { token, refreshToken, rememberMe }).pipe(
      tap(res => {
        this.saveAuthData(res, rememberMe);
        this.updateLastActivity();
        try {
          this.authChannel?.postMessage({ type: 'AUTH_REFRESHED', payload: res, rememberMe });
        } catch {}
      }),
      shareReplay(1),
      finalize(() => {
        this.inFlightRefresh$ = null;
      })
    );
    return this.inFlightRefresh$;
  }

  /**
   * Proactively refreshes the access token silently in the background when it is
   * within 15 minutes of expiry so active users NEVER encounter a 401 interruption.
   */
  ensureFreshTokenIfNeeded(): void {
    const now = Date.now();
    if (now - this.lastProactiveRefreshCheckMs < 60_000) return; // Check at most once per minute
    this.lastProactiveRefreshCheckMs = now;

    const token = this.getToken();
    const refreshTok = this.getRefreshToken();
    if (!token || !refreshTok || this.inFlightRefresh$) return;

    try {
      const parts = token.split('.');
      if (parts.length !== 3) return;
      const payload = JSON.parse(atob(parts[1]));
      if (!payload?.exp) return;
      const msUntilExpiry = payload.exp * 1000 - now;
      if (msUntilExpiry <= 15 * 60 * 1000) {
        this.refreshToken().subscribe({
          next: () => {},
          error: () => {} // Let interceptor handle on next API call if offline
        });
      }
    } catch {
      // Ignore malformed token payload
    }
  }

  checkTenantCodeAvailability(code: string): Observable<{ available: boolean; message: string }> {
    return this.http.get<{ available: boolean; message: string }>(`${this.API_URL}/check-tenant-code/${encodeURIComponent(code)}`);
  }

  registerTrialTenant(dto: RegisterTrialTenantDto): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.API_URL}/register-trial`, dto).pipe(
      tap(res => {
        this.saveAuthData(res, true);
      })
    );
  }

  private saveAuthData(res: LoginResponse, rememberMe: boolean = false): void {
    const effectiveRemember = res.rememberMe !== undefined ? !!res.rememberMe : rememberMe;
    if (effectiveRemember) {
      localStorage.setItem('remember_me', 'true');
    } else {
      localStorage.removeItem('remember_me');
      this.clearStorageAuth(localStorage);
      this.setSessionAliveCookie();
    }

    // Always keep last tenant code in localStorage for convenience
    if (res.tenantCode) {
      localStorage.setItem('last_tenant_code', res.tenantCode);
    }

    this.writeAuthToStorages(res, effectiveRemember);

    // Update last activity timestamp
    localStorage.setItem('imserp_last_activity', Date.now().toString());

    this.currentUser.set(res);
    this.menuService?.clearCache();
  }

  private persistLightUserInfo(storage: Storage, user: LoginResponse): void {
    try {
      // Strip multi-MB asset vaults / raw base64 blobs before serializing user_info to prevent storage stalls & QuotaExceededError
      const lightCopy: any = { ...user };
      if (lightCopy.officialSealsJson && lightCopy.officialSealsJson.length > 50000) delete lightCopy.officialSealsJson;
      if (lightCopy.digitalSignaturesJson && lightCopy.digitalSignaturesJson.length > 50000) delete lightCopy.digitalSignaturesJson;
      if (lightCopy.profilePhoto && lightCopy.profilePhoto.length > 80000) delete lightCopy.profilePhoto;
      if (lightCopy.officialSeal && lightCopy.officialSeal.length > 80000) delete lightCopy.officialSeal;
      if (lightCopy.digitalSignature && lightCopy.digitalSignature.length > 80000) delete lightCopy.digitalSignature;
      storage.setItem('user_info', JSON.stringify(lightCopy));
    } catch {
      // Ignore QuotaExceededError safely without blocking UI thread
    }
  }

  private writeAuthToStorages(res: LoginResponse, rememberMe: boolean): void {
    // Store in localStorage ONLY when Remember Me is explicitly checked; otherwise strictly sessionStorage
    const storages: Storage[] = rememberMe ? [sessionStorage, localStorage] : [sessionStorage];
    for (const storage of storages) {
      try {
        storage.setItem('auth_token', res.token);
        if (res.refreshToken) storage.setItem('refresh_token', res.refreshToken);
        if (res.tenantCode) storage.setItem('last_tenant_code', res.tenantCode);
        if (res.userId) storage.setItem('userId', res.userId);
        if (res.username) storage.setItem('userName', res.username);
        if (res.fullName) storage.setItem('fullName', res.fullName);
        if (res.role) storage.setItem('role', res.role);
        if (res.tenantId) storage.setItem('tenantId', res.tenantId);
        if (res.instituteName) storage.setItem('instituteName', res.instituteName);
        if (res.branchId) storage.setItem('branchId', res.branchId);
        if (res.branchName) storage.setItem('branchName', res.branchName);
        if (res.profilePhoto && res.profilePhoto.length < 250000) storage.setItem('profilePhoto', res.profilePhoto);
        else if (!res.profilePhoto) storage.removeItem('profilePhoto');
        if (res.officialSeal && res.officialSeal.length < 250000) storage.setItem('officialSeal', res.officialSeal);
        else if (!res.officialSeal) storage.removeItem('officialSeal');
        if (res.digitalSignature && res.digitalSignature.length < 250000) storage.setItem('digitalSignature', res.digitalSignature);
        else if (!res.digitalSignature) storage.removeItem('digitalSignature');
        if (res.officialSealsJson && res.officialSealsJson.length < 250000) storage.setItem('officialSealsJson', res.officialSealsJson);
        else if (!res.officialSealsJson) storage.removeItem('officialSealsJson');
        if (res.digitalSignaturesJson && res.digitalSignaturesJson.length < 250000) storage.setItem('digitalSignaturesJson', res.digitalSignaturesJson);
        else if (!res.digitalSignaturesJson) storage.removeItem('digitalSignaturesJson');
      } catch {}
      this.persistLightUserInfo(storage, res);
    }
  }

  updateLastActivity(): void {
    localStorage.setItem('imserp_last_activity', Date.now().toString());
  }

  updateUserProfilePhoto(photo?: string | null): void {
    this.syncCurrentUserProfile({ userProfilePhoto: photo });
  }

  syncCurrentUserProfile(patch: Partial<Pick<LoginResponse, 'userProfilePhoto' | 'phoneNumber' | 'identityTitle' | 'identitySubtitle' | 'fullName'>>): void {
    const user = this.currentUser();
    if (user) {
      const updated = { ...user, ...patch };
      this.currentUser.set(updated);
      const storage = this.isRememberMe() ? localStorage : sessionStorage;
      this.persistLightUserInfo(storage, updated);
    }
  }

  checkSessionExpired(): boolean {
    const token = this.getToken();
    if (!token) return true;

    // Non-remembered browser session must end on browser/PC restart
    if (!this.isRememberMe() && !this.hasSessionAliveCookie()) {
      return true;
    }

    // Check last activity timestamp driven by backend-configured idle timeout
    const lastActiveStr = localStorage.getItem('imserp_last_activity');
    if (lastActiveStr) {
      const lastActive = parseInt(lastActiveStr, 10);
      const elapsed = Date.now() - lastActive;

      if (!this.isRememberMe()) {
        const idleLimitMs = this.getIdleTimeoutMinutes() * 60 * 1000;
        if (elapsed > idleLimitMs) {
          return true;
        }
      }
    } else if (!this.isRememberMe()) {
      // Initialize activity timestamp instead of force-expiring valid refreshable sessions
      this.updateLastActivity();
    }

    // Inspect JWT token expiration claim — if expired, ONLY consider session expired when NO refresh token is available!
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1]));
        if (payload.exp) {
          const isExpired = Date.now() >= payload.exp * 1000;
          if (isExpired && !this.getRefreshToken()) {
            return true;
          }
          if (isExpired && this.getRefreshToken()) {
            this.ensureFreshTokenIfNeeded();
          }
        }
      }
    } catch {
      return !this.getRefreshToken();
    }

    return false;
  }

  updateTenantProfile(
    profilePhoto?: string | null, 
    instituteName?: string | null, 
    tenantCode?: string | null,
    officialSeal?: string | null,
    digitalSignature?: string | null,
    officialSealsJson?: string | null,
    digitalSignaturesJson?: string | null
  ): void {
    const current = this.currentUser();
    if (!current) return;

    const nextPhoto = profilePhoto !== undefined ? profilePhoto : current.profilePhoto;
    const nextSeal = officialSeal !== undefined ? officialSeal : current.officialSeal;
    const nextSign = digitalSignature !== undefined ? digitalSignature : current.digitalSignature;
    const nextSealsJson = officialSealsJson !== undefined ? officialSealsJson : current.officialSealsJson;
    const nextSignsJson = digitalSignaturesJson !== undefined ? digitalSignaturesJson : current.digitalSignaturesJson;
    const nextName = instituteName || current.instituteName;
    const nextCode = tenantCode || current.tenantCode;

    if (
      nextPhoto === current.profilePhoto &&
      nextSeal === current.officialSeal &&
      nextSign === current.digitalSignature &&
      nextSealsJson === current.officialSealsJson &&
      nextSignsJson === current.digitalSignaturesJson &&
      nextName === current.instituteName &&
      nextCode === current.tenantCode
    ) {
      return;
    }

    const updated: LoginResponse = {
      ...current,
      profilePhoto: nextPhoto,
      officialSeal: nextSeal,
      digitalSignature: nextSign,
      officialSealsJson: nextSealsJson,
      digitalSignaturesJson: nextSignsJson,
      instituteName: nextName,
      tenantCode: nextCode
    };
    for (const storage of this.getTargetStorages()) {
      try {
        if (updated.profilePhoto && updated.profilePhoto.length < 250000) storage.setItem('profilePhoto', updated.profilePhoto);
        else if (!updated.profilePhoto) storage.removeItem('profilePhoto');
        if (updated.officialSeal && updated.officialSeal.length < 250000) storage.setItem('officialSeal', updated.officialSeal);
        else if (!updated.officialSeal) storage.removeItem('officialSeal');
        if (updated.digitalSignature && updated.digitalSignature.length < 250000) storage.setItem('digitalSignature', updated.digitalSignature);
        else if (!updated.digitalSignature) storage.removeItem('digitalSignature');
        if (updated.officialSealsJson && updated.officialSealsJson.length < 250000) storage.setItem('officialSealsJson', updated.officialSealsJson);
        else if (!updated.officialSealsJson) storage.removeItem('officialSealsJson');
        if (updated.digitalSignaturesJson && updated.digitalSignaturesJson.length < 250000) storage.setItem('digitalSignaturesJson', updated.digitalSignaturesJson);
        else if (!updated.digitalSignaturesJson) storage.removeItem('digitalSignaturesJson');
        if (updated.instituteName) storage.setItem('instituteName', updated.instituteName);
        if (updated.tenantCode) storage.setItem('tenantCode', updated.tenantCode);
      } catch {}
      this.persistLightUserInfo(storage, updated);
    }
    this.currentUser.set(updated);
  }

  updateTenantModules(modules: {
    hasSchoolModule?: boolean;
    hasCoachingModule?: boolean;
    hasHostelModule?: boolean;
    hasLibraryModule?: boolean;
    hasTransportModule?: boolean;
    hasOrnamentsModule?: boolean;
    licensedModules?: string | null;
  }): void {
    const current = this.currentUser();
    if (!current) return;

    const nextSchool = modules.hasSchoolModule !== undefined ? modules.hasSchoolModule : current.hasSchoolModule;
    const nextCoaching = modules.hasCoachingModule !== undefined ? modules.hasCoachingModule : current.hasCoachingModule;
    const nextHostel = modules.hasHostelModule !== undefined ? modules.hasHostelModule : current.hasHostelModule;
    const nextLibrary = modules.hasLibraryModule !== undefined ? modules.hasLibraryModule : current.hasLibraryModule;
    const nextTransport = modules.hasTransportModule !== undefined ? modules.hasTransportModule : current.hasTransportModule;
    const nextOrn = modules.hasOrnamentsModule !== undefined ? modules.hasOrnamentsModule : current.hasOrnamentsModule;
    const nextLic = modules.licensedModules !== undefined ? modules.licensedModules : current.licensedModules;

    if (
      nextSchool === current.hasSchoolModule &&
      nextCoaching === current.hasCoachingModule &&
      nextHostel === current.hasHostelModule &&
      nextLibrary === current.hasLibraryModule &&
      nextTransport === current.hasTransportModule &&
      nextOrn === current.hasOrnamentsModule &&
      nextLic === current.licensedModules
    ) {
      return;
    }

    const updated: LoginResponse = {
      ...current,
      hasSchoolModule: nextSchool,
      hasCoachingModule: nextCoaching,
      hasHostelModule: nextHostel,
      hasLibraryModule: nextLibrary,
      hasTransportModule: nextTransport,
      hasOrnamentsModule: nextOrn,
      licensedModules: nextLic
    };
    for (const storage of this.getTargetStorages()) {
      this.persistLightUserInfo(storage, updated);
    }
    this.currentUser.set(updated);
  }

  updateSubscription(sub: {
    subscriptionPlan?: string;
    subscriptionStatus?: string;
    trialDaysLeft?: number | null;
    maxStudentsLimit?: number;
    maxBranchesLimit?: number;
  }): void {
    const current = this.currentUser();
    if (!current) return;
    const updated: LoginResponse = {
      ...current,
      subscriptionPlan: sub.subscriptionPlan ?? current.subscriptionPlan,
      subscriptionStatus: sub.subscriptionStatus ?? current.subscriptionStatus,
      trialDaysLeft: sub.trialDaysLeft !== undefined ? sub.trialDaysLeft : current.trialDaysLeft,
      maxStudentsLimit: sub.maxStudentsLimit ?? current.maxStudentsLimit,
      maxBranchesLimit: sub.maxBranchesLimit ?? current.maxBranchesLimit
    };
    for (const storage of this.getTargetStorages()) {
      this.persistLightUserInfo(storage, updated);
    }
    this.currentUser.set(updated);
  }

  switchBranch(branchId: string | null, tenantId?: string | null): void {
    if (branchId && !tenantId) {
      const b = this.currentUser()?.branches?.find(x => x.id === branchId);
      if (b?.tenantId) {
        tenantId = b.tenantId;
      }
    }
    for (const storage of this.getTargetStorages()) {
      if (branchId) {
        storage.setItem('selected_branch_id', branchId);
      } else {
        storage.removeItem('selected_branch_id');
      }
      if (tenantId) {
        storage.setItem('selected_tenant_id', tenantId);
      } else {
        storage.removeItem('selected_tenant_id');
      }
    }
    this.selectedBranchId.set(branchId);
    this.selectedTenantId.set(tenantId || null);
    this.menuService?.clearCache();
  }

  getCurrentBranchName(): string {
    const selectedId = this.selectedBranchId();
    const user = this.currentUser();
    if (selectedId && user?.branches) {
      const b = user.branches.find(x => x.id === selectedId);
      if (b) return b.name;
    }
    if (user?.branchName) {
      return user.branchName;
    }
    if (user?.branches && user.branches.length > 0) {
      const main = user.branches.find(x => x.isMainBranch);
      if (main) return main.name;
      return user.branches[0].name;
    }
    const storedBranch = sessionStorage.getItem('branchName') || localStorage.getItem('branchName');
    if (storedBranch) return storedBranch;
    return 'Main Branch';
  }

  updateBranches(branches: BranchInfo[]): void {
    const current = this.currentUser();
    if (!current) return;
    const updated: LoginResponse = {
      ...current,
      branches
    };
    for (const storage of this.getTargetStorages()) {
      this.persistLightUserInfo(storage, updated);
    }
    this.currentUser.set(updated);
  }

  private clearStorageAuth(storage: Storage): void {
    storage.removeItem('auth_token');
    storage.removeItem('refresh_token');
    storage.removeItem('user_info');
    storage.removeItem('selected_branch_id');
    storage.removeItem('selected_tenant_id');
    storage.removeItem('userId');
    storage.removeItem('userName');
    storage.removeItem('fullName');
    storage.removeItem('role');
    storage.removeItem('tenantId');
    storage.removeItem('instituteName');
    storage.removeItem('branchId');
    storage.removeItem('branchName');
    storage.removeItem('profilePhoto');
    storage.removeItem('officialSeal');
    storage.removeItem('digitalSignature');
    storage.removeItem('officialSealsJson');
    storage.removeItem('digitalSignaturesJson');
    storage.removeItem('accessToken');
    storage.removeItem('roles');
    storage.removeItem('email');
  }

  logout(reason?: string): void {
    // Immediately force-hide any active global loading overlay
    try {
      this.loadingService?.forceHide();
    } catch (_) {}

    // Immediately close any open modal dialogs or popups
    try {
      this.dialog?.closeAll();
    } catch (e) {
      console.warn('Could not close dialogs on logout:', e);
    }

    const token = this.getToken();
    if (token) {
      this.http.post(`${this.API_URL}/revoke-token`, {}).subscribe({
        error: () => {} // Best effort revocation
      });
    }

    this.clearStorageAuth(localStorage);
    this.clearStorageAuth(sessionStorage);
    this.clearSessionAliveCookie();
    localStorage.removeItem('remember_me');
    localStorage.removeItem('imserp_last_activity');

    this.selectedBranchId.set(null);
    this.selectedTenantId.set(null);
    for (const storage of [sessionStorage, localStorage]) {
      storage.removeItem('selected_branch_id');
      storage.removeItem('selected_tenant_id');
    }
    this.currentUser.set(null);
    this.menuService?.clearCache();

    try {
      this.authChannel?.postMessage({ type: 'AUTH_LOGOUT', reason });
    } catch {}

    if (reason) {
      this.router.navigate(['/login'], { queryParams: { reason } });
    } else {
      this.router.navigate(['/login']);
    }
  }

  getToken(): string | null {
    const sessionTok = sessionStorage.getItem('auth_token');
    if (sessionTok) return sessionTok;
    return this.isRememberMe() ? localStorage.getItem('auth_token') : null;
  }

  getRefreshToken(): string | null {
    const sessionRef = sessionStorage.getItem('refresh_token');
    if (sessionRef) return sessionRef;
    return this.isRememberMe() ? localStorage.getItem('refresh_token') : null;
  }

  getLastTenantCode(): string {
    return localStorage.getItem('last_tenant_code') || '';
  }

  isLoggedIn(): boolean {
    if (!this.isRememberMe() && !this.hasSessionAliveCookie()) {
      return false;
    }
    return !!this.getToken();
  }

  private getUserFromStorage(): LoginResponse | null {
    if (!this.isRememberMe() && !this.hasSessionAliveCookie()) {
      return null;
    }
    const data = sessionStorage.getItem('user_info') || (this.isRememberMe() ? localStorage.getItem('user_info') : null);
    if (!data) return null;
    try {
      const user: LoginResponse = JSON.parse(data);
      if (user && !user.userId && user.token) {
        const parts = user.token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          const id = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] || payload['nameid'] || payload['sub'];
          if (id) {
            user.userId = id;
            for (const storage of this.getTargetStorages()) {
              storage.setItem('user_info', JSON.stringify(user));
            }
          }
        }
      }
      if (user && !user.profilePhoto) {
        user.profilePhoto = sessionStorage.getItem('profilePhoto') || localStorage.getItem('profilePhoto') || null;
      }
      if (user && !user.officialSeal) {
        user.officialSeal = sessionStorage.getItem('officialSeal') || localStorage.getItem('officialSeal') || null;
      }
      if (user && !user.digitalSignature) {
        user.digitalSignature = sessionStorage.getItem('digitalSignature') || localStorage.getItem('digitalSignature') || null;
      }
      if (user && !user.officialSealsJson) {
        user.officialSealsJson = sessionStorage.getItem('officialSealsJson') || localStorage.getItem('officialSealsJson') || null;
      }
      if (user && !user.digitalSignaturesJson) {
        user.digitalSignaturesJson = sessionStorage.getItem('digitalSignaturesJson') || localStorage.getItem('digitalSignaturesJson') || null;
      }
      return user;
    } catch {
      return null;
    }
  }
}

