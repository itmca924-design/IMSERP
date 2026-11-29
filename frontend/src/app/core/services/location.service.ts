import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface PostOfficeItem {
  name: string;
  branchType?: string | null;
  deliveryStatus?: string | null;
  block?: string | null;
  district?: string | null;
  state?: string | null;
}

export interface PinCodeLookupResult {
  found: boolean;
  pinCode: string;
  country?: string | null;
  state?: string | null;
  district?: string | null;
  block?: string | null;
  postOffices: PostOfficeItem[];
}

@Injectable({
  providedIn: 'root'
})
export class LocationService {
  private readonly apiUrl = `${environment.apiUrl}/locations`;
  private countries$?: Observable<string[]>;
  private statesCache = new Map<string, Observable<string[]>>();
  private citiesCache = new Map<string, Observable<string[]>>();

  constructor(private http: HttpClient) {}

  lookupPinCode(pinCode: string): Observable<PinCodeLookupResult> {
    const clean = (pinCode || '').replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      return of({ found: false, pinCode: clean, postOffices: [] });
    }
    return this.http.get<PinCodeLookupResult>(`${this.apiUrl}/pincode/${clean}`).pipe(
      catchError(() => of({ found: false, pinCode: clean, postOffices: [] }))
    );
  }

  getCountries(): Observable<string[]> {
    if (!this.countries$) {
      this.countries$ = this.http.get<string[]>(`${this.apiUrl}/countries`).pipe(
        catchError(() => of(['INDIA'])),
        shareReplay(1)
      );
    }
    return this.countries$;
  }

  getStates(country: string): Observable<string[]> {
    const key = (country || 'INDIA').trim().toUpperCase();
    if (!this.statesCache.has(key)) {
      const params = new HttpParams().set('country', key);
      const req$ = this.http.get<string[]>(`${this.apiUrl}/states`, { params }).pipe(
        catchError(() => of([])),
        shareReplay(1)
      );
      this.statesCache.set(key, req$);
    }
    return this.statesCache.get(key)!;
  }

  getCities(country: string, state: string): Observable<string[]> {
    const cKey = (country || 'INDIA').trim().toUpperCase();
    const sKey = (state || '').trim().toUpperCase();
    if (!sKey) return of([]);

    const cacheKey = `${cKey}::${sKey}`;
    if (!this.citiesCache.has(cacheKey)) {
      const params = new HttpParams().set('country', cKey).set('state', sKey);
      const req$ = this.http.get<string[]>(`${this.apiUrl}/cities`, { params }).pipe(
        catchError(() => of([])),
        shareReplay(1)
      );
      this.citiesCache.set(cacheKey, req$);
    }
    return this.citiesCache.get(cacheKey)!;
  }
}
