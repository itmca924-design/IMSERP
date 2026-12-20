import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class LoadingService {
  isLoading = signal<boolean>(false);
  loadingMessage = signal<string>('Processing, please wait...');

  private activeRequests = 0;

  show(message: string = 'Loading, please wait...'): void {
    this.activeRequests++;
    this.loadingMessage.set(message);
    this.isLoading.set(true);
  }

  hide(): void {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    if (this.activeRequests === 0) {
      this.isLoading.set(false);
    }
  }

  forceHide(): void {
    this.activeRequests = 0;
    this.isLoading.set(false);
  }

  isOrnamentsContext(currentUrl: string = ''): boolean {
    if (currentUrl.startsWith('/ornaments')) return true;
    try {
      const raw = sessionStorage.getItem('user_info') || localStorage.getItem('user_info');
      if (!raw) return false;
      const u = JSON.parse(raw);
      const lic = typeof u?.licensedModules === 'string'
        ? u.licensedModules.toLowerCase().split(',').map((s: string) => s.trim()).filter(Boolean)
        : null;
      const hasOrn = lic ? lic.includes('ornaments') && u?.hasOrnamentsModule !== false : !!u?.hasOrnamentsModule;
      const hasSch = lic ? lic.includes('school') && u?.hasSchoolModule !== false : u?.hasSchoolModule !== false;
      const hasCoach = lic ? lic.includes('coaching') && u?.hasCoachingModule !== false : u?.hasCoachingModule !== false;
      return hasOrn && !hasSch && !hasCoach;
    } catch {
      return false;
    }
  }
}
