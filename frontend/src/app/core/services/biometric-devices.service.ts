import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface BiometricDeviceDto {
  id: string;
  name: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  ipAddress?: string;
  port: number;
  connectionMode: string;
  isActive: boolean;
  status: string;
  lastSeenAt?: string;
  lastSyncAt?: string;
  lastError?: string;
  branchId?: string | null;
  branchName?: string | null;
  tenantId?: string;
  tenantName?: string | null;
  backfillStatus?: string | null;
  backfillFromDate?: string | null;
  backfillToDate?: string | null;
  backfillRequestedAt?: string | null;
  backfillCompletedAt?: string | null;
  backfillSyncedCount?: number | null;
  backfillError?: string | null;
}

export interface RequestBackfillSyncDto {
  fromDate: string;
  toDate: string;
}

export interface SaveBiometricDeviceDto {
  name: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  ipAddress?: string | null;
  port: number;
  connectionMode: string;
  isActive: boolean;
  tenantId?: string | null;
  branchId?: string | null;
}

export interface BiometricDeviceModelDto {
  id: string;
  brand: string;
  modelCode: string;
  displayName: string;
  supportedModes?: string | null;
  defaultPort: number;
  connectionMode: string;
  protocolKey: string;
  isDefault: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface SaveBiometricDeviceModelDto {
  brand: string;
  modelCode: string;
  displayName: string;
  supportedModes?: string | null;
  defaultPort: number;
  connectionMode: string;
  protocolKey: string;
  isDefault: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface BiometricDevicePermissionsDto {
  isSuperAdmin: boolean;
  allowCustomerBiometricDeviceManage: boolean;
  maxBiometricDevicesLimit: number;
  currentDevicesCount: number;
  canCreateDevice: boolean;
  canEditDevice: boolean;
  canDeleteDevice: boolean;
  canManageModels: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class BiometricDevicesService {
  private readonly apiUrl = `${environment.apiUrl}/biometric-devices`;

  constructor(private http: HttpClient) {}

  getPermissions(): Observable<BiometricDevicePermissionsDto> {
    return this.http.get<BiometricDevicePermissionsDto>(`${this.apiUrl}/permissions`, {
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  getDevices(tenantId?: string | null, branchId?: string | null): Observable<BiometricDeviceDto[]> {
    let params = new HttpParams();
    if (tenantId) params = params.set('tenantId', tenantId);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<BiometricDeviceDto[]>(this.apiUrl, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  createDevice(dto: SaveBiometricDeviceDto): Observable<BiometricDeviceDto> {
    return this.http.post<BiometricDeviceDto>(this.apiUrl, dto);
  }

  updateDevice(id: string, dto: SaveBiometricDeviceDto): Observable<BiometricDeviceDto> {
    return this.http.put<BiometricDeviceDto>(`${this.apiUrl}/${id}`, dto);
  }

  deleteDevice(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  testConnection(id: string): Observable<BiometricDeviceDto> {
    return this.http.post<BiometricDeviceDto>(`${this.apiUrl}/${id}/test-connection`, {});
  }

  downloadBridgePackage(id: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiUrl}/${id}/bridge-package`, {
      responseType: 'blob',
      observe: 'response'
    });
  }

  requestBackfillSync(id: string, dto: RequestBackfillSyncDto): Observable<BiometricDeviceDto> {
    return this.http.post<BiometricDeviceDto>(`${this.apiUrl}/${id}/backfill-sync`, dto);
  }

  cancelBackfillSync(id: string): Observable<BiometricDeviceDto> {
    return this.http.delete<BiometricDeviceDto>(`${this.apiUrl}/${id}/backfill-sync`);
  }

  getModels(includeInactive = false): Observable<BiometricDeviceModelDto[]> {
    let params = new HttpParams();
    if (includeInactive) params = params.set('includeInactive', 'true');
    return this.http.get<BiometricDeviceModelDto[]>(`${this.apiUrl}/models`, {
      params,
      headers: { 'X-Skip-Loader': 'true' }
    });
  }

  createModel(dto: SaveBiometricDeviceModelDto): Observable<BiometricDeviceModelDto> {
    return this.http.post<BiometricDeviceModelDto>(`${this.apiUrl}/models`, dto);
  }

  updateModel(id: string, dto: SaveBiometricDeviceModelDto): Observable<BiometricDeviceModelDto> {
    return this.http.put<BiometricDeviceModelDto>(`${this.apiUrl}/models/${id}`, dto);
  }

  deleteModel(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/models/${id}`);
  }
}
