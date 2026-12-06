import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ConfirmDialogService } from '../services/confirm-dialog.service';
import { PresenceService } from '../services/presence.service';
import { catchError, switchMap, throwError } from 'rxjs';

let isForbiddenAlertOpen = false;

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const confirmService = inject(ConfirmDialogService);
  const presenceService = inject(PresenceService);
  const router = inject(Router);
  const token = authService.getToken();
  const branchId = authService.selectedBranchId();
  const tenantId = authService.selectedTenantId();

  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (branchId) {
    headers['X-Branch-Id'] = branchId;
  }
  if (tenantId) {
    headers['X-Tenant-Id'] = tenantId;
  }

  let authReq = req.clone({ setHeaders: headers });

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // If unauthorized and not already refreshing or logging in
      const isAuthApi = req.url.includes('/api/auth/login') || req.url.includes('/api/auth/refresh-token');
      
      // Check if session was terminated due to concurrent login from another place
      const isSessionKicked = error.headers?.get('X-Session-Terminated') === 'true' || error?.error?.error === 'SessionTerminated';
      if (error.status === 401 && isSessionKicked) {
        const msg = error?.error?.message || 'Your account has been logged in from another browser or device. For security reasons, this session has been terminated.';
        presenceService.handleForceLogout(msg);
        return throwError(() => error);
      }

      if (error.status === 401 && !isAuthApi && authService.getRefreshToken()) {
        // If another concurrent request or tab already rotated the token, retry immediately with the fresh token
        const latestToken = authService.getToken();
        if (latestToken && latestToken !== token) {
          const retriedWithLatest = authReq.clone({
            setHeaders: {
              Authorization: `Bearer ${latestToken}`
            }
          });
          return next(retriedWithLatest);
        }

        return authService.refreshToken().pipe(
          switchMap(newRes => {
            const retriedReq = authReq.clone({
              setHeaders: {
                Authorization: `Bearer ${newRes.token}`
              }
            });
            return next(retriedReq);
          }),
          catchError(refreshErr => {
            // Only force logout if the server explicitly rejected the refresh token (401/400)
            if (refreshErr instanceof HttpErrorResponse && (refreshErr.status === 401 || refreshErr.status === 400)) {
              authService.logout('session_expired');
            }
            return throwError(() => refreshErr);
          })
        );
      }

      // Handle 403 Forbidden - Role / Menu permission denied (Show exact API message in English)
      if (error.status === 403) {
        if (!isForbiddenAlertOpen) {
          isForbiddenAlertOpen = true;
          const apiMsg = typeof error?.error === 'string'
            ? error.error
            : (error?.error?.message || error?.error?.title || 'You do not have permission to perform this action. Please contact your Institute Administrator.');

          confirmService.alert('Access Denied', apiMsg, 'danger').subscribe(() => {
            isForbiddenAlertOpen = false;
            // Only redirect if the user was attempting to view a forbidden page
            const isViewOperation = req.method === 'GET' && (!error?.error?.requiredOperation || error.error.requiredOperation.toLowerCase() === 'view');
            const currentUrl = router.url.split('?')[0];
            if (isViewOperation && currentUrl !== '/dashboard' && currentUrl !== '/login') {
              router.navigate(['/dashboard']);
            }
          });
        }
        return throwError(() => error);
      }

      return throwError(() => error);
    })
  );
};

