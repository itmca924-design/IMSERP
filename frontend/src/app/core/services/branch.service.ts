import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface BranchDto {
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
  studentCount: number;
  batchCount: number;
  roomCount: number;
}
export type Branch = BranchDto;

export interface CreateBranchDto {
  name: string;
  code: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  contactPhone?: string | null;
  isMainBranch?: boolean;
}

export interface UpdateBranchDto {
  name: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  contactPhone?: string | null;
  isActive: boolean;
}

export interface BranchQuotaDto {
  tenantId: string;
  currentBranchesCount: number;
  activeBranchesCount: number;
  maxBranchesLimit: number;
  allowMultiBranch: boolean;
  canCreateBranch: boolean;
  isSuperAdmin: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class BranchService {
  private readonly API_URL = `${environment.apiUrl}/branches`;
  private branchesChanged$ = new Subject<void>();

  get branchesChanged(): Observable<void> {
    return this.branchesChanged$.asObservable();
  }

  notifyBranchesChanged(): void {
    this.branchesChanged$.next();
  }

  constructor(private http: HttpClient) {}

  getAllBranches(skipLoader: boolean = false): Observable<BranchDto[]> {
    return this.http.get<BranchDto[]>(this.API_URL, skipLoader ? { headers: { 'X-Skip-Loader': 'true' } } : {});
  }

  getBranches(): Observable<BranchDto[]> {
    return this.getAllBranches();
  }

  getBranchQuota(): Observable<BranchQuotaDto> {
    return this.http.get<BranchQuotaDto>(`${this.API_URL}/quota`);
  }

  getBranchById(id: string): Observable<BranchDto> {
    return this.http.get<BranchDto>(`${this.API_URL}/${id}`);
  }

  createBranch(dto: CreateBranchDto): Observable<BranchDto> {
    return this.http.post<BranchDto>(this.API_URL, dto).pipe(
      tap(() => this.notifyBranchesChanged())
    );
  }

  updateBranch(id: string, dto: UpdateBranchDto): Observable<BranchDto> {
    return this.http.put<BranchDto>(`${this.API_URL}/${id}`, dto).pipe(
      tap(() => this.notifyBranchesChanged())
    );
  }

  deleteBranch(id: string): Observable<any> {
    return this.http.delete(`${this.API_URL}/${id}`).pipe(
      tap(() => this.notifyBranchesChanged())
    );
  }
}
