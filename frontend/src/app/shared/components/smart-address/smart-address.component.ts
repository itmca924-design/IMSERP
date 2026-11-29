import { Component, Input, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LocationService, PostOfficeItem } from '../../../core/services/location.service';
import { UppercaseAutocorrectDirective } from '../../directives/uppercase-autocorrect.directive';

@Component({
  selector: 'app-smart-address',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    UppercaseAutocorrectDirective
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="smart-address-box" [formGroup]="group">
      <div class="smart-address-header">
        <div class="sa-title">
          <mat-icon>location_on</mat-icon>
          <span>Structured Residential Address (Auto PIN &amp; Geo Lookup)</span>
        </div>
        @if (pinStatusMessage) {
          <span class="pin-status-badge" [class.pin-found]="pinFound" [class.pin-miss]="!pinFound">
            <mat-icon>{{ pinFound ? 'verified' : 'info' }}</mat-icon>
            {{ pinStatusMessage }}
          </span>
        }
      </div>

      @if (loadingGeo) {
        <mat-progress-bar mode="indeterminate" class="geo-loader"></mat-progress-bar>
      }

      <div class="smart-address-grid">
        <!-- 1. PIN Code (Fastest Auto-Fill) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>PIN / Postal Code</mat-label>
          <mat-icon matPrefix class="field-prefix-icon">local_post_office</mat-icon>
          <input
            matInput
            formControlName="pinCode"
            [appUppercaseAutocorrect]="'code'"
            maxlength="6"
            placeholder="e.g. 841219" />
          <mat-hint>6-digit PIN auto-fills address</mat-hint>
        </mat-form-field>

        <!-- 2. Country (Click-only MatSelect with Smart Search) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Country</mat-label>
          <mat-icon matPrefix>public</mat-icon>
          <mat-select
            formControlName="country"
            (openedChange)="onCountryDropdownToggle($event)"
            (selectionChange)="onCountrySelected($event.value)">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="countrySearchCtrl"
                placeholder="Search Country..." />
              @if (countrySearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="countrySearchCtrl.setValue('')">✕</button>
              }
            </div>
            @for (c of filteredCountryOptions; track c) {
              <mat-option [value]="c">{{ c }}</mat-option>
            }
            @if (filteredCountryOptions.length === 0) {
              <mat-option disabled>No matching country</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 3. State / UT (Click-only MatSelect with Smart Search) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>State / UT</mat-label>
          <mat-icon matPrefix>map</mat-icon>
          <mat-select
            formControlName="state"
            (openedChange)="onStateDropdownToggle($event)"
            (selectionChange)="onStateSelected($event.value)"
            placeholder="Select State">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="stateSearchCtrl"
                placeholder="Search State..." />
              @if (stateSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="stateSearchCtrl.setValue('')">✕</button>
              }
            </div>
            <mat-option value="">-- Select State --</mat-option>
            @for (st of filteredStateOptions; track st) {
              <mat-option [value]="st">{{ st }}</mat-option>
            }
            @if (filteredStateOptions.length === 0) {
              <mat-option disabled>No matching state</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 4. District (Click-only MatSelect with Smart Search) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>District</mat-label>
          <mat-icon matPrefix>location_city</mat-icon>
          <mat-select
            formControlName="district"
            (openedChange)="onDistrictDropdownToggle($event)"
            placeholder="Select District">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="districtSearchCtrl"
                placeholder="Search District..." />
              @if (districtSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="districtSearchCtrl.setValue('')">✕</button>
              }
            </div>
            <mat-option value="">-- Select District --</mat-option>
            @for (d of filteredDistrictOptions; track d) {
              <mat-option [value]="d">{{ d }}</mat-option>
            }
            @if (filteredDistrictOptions.length === 0) {
              <mat-option disabled>No matching district</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 5. Block / Tehsil -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Block / Tehsil / Taluk</mat-label>
          <mat-icon matPrefix>account_tree</mat-icon>
          <input
            matInput
            formControlName="block"
            [appUppercaseAutocorrect]="'text'"
            placeholder="Auto-filled from PIN or type Block" />
        </mat-form-field>

        <!-- 6. Village / Town / Post Office (Click-only MatSelect with Smart Search) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Village / Town / Post Office</mat-label>
          <mat-icon matPrefix class="field-prefix-icon">location_on</mat-icon>
          <mat-select
            formControlName="cityOrVillage"
            (openedChange)="onVillageDropdownToggle($event)"
            (selectionChange)="onPostOfficeSelected($event.value)"
            placeholder="Select Village / City">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="villageSearchCtrl"
                placeholder="Search Village / City..." />
              @if (villageSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="villageSearchCtrl.setValue('')">✕</button>
              }
            </div>
            <mat-option value="">-- Select Village / City --</mat-option>
            @for (po of filteredPostOffices; track po.name) {
              <mat-option [value]="po.name">
                <span>{{ po.name }}</span>
                @if (po.block || po.branchType) {
                  <small class="po-meta"> ({{ po.block || po.branchType }})</small>
                }
              </mat-option>
            }
            @for (ct of filteredExtraCityOptions; track ct) {
              <mat-option [value]="ct">{{ ct }}</mat-option>
            }
            @if (filteredPostOffices.length === 0 && filteredExtraCityOptions.length === 0) {
              <mat-option disabled>No matching village / city</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 7. House / Ward / Street / Landmark -->
        <mat-form-field appearance="outline" class="span-2" subscriptSizing="dynamic">
          <mat-label>House No / Ward / Street / Landmark</mat-label>
          <mat-icon matPrefix>home</mat-icon>
          <input
            matInput
            formControlName="houseStreet"
            [appUppercaseAutocorrect]="'text'"
            placeholder="e.g. WARD NO 04, NEAR SHIV MANDIR" />
        </mat-form-field>

        <!-- 8. Composed Full Address -->
        <mat-form-field appearance="outline" class="span-full" subscriptSizing="dynamic">
          <mat-label>Complete Formatted Address (Auto-Composed for ID Card &amp; Reports)</mat-label>
          <mat-icon matPrefix>article</mat-icon>
          <input
            matInput
            formControlName="address"
            [appUppercaseAutocorrect]="'text'"
            placeholder="Auto-composed from fields above (editable)" />
        </mat-form-field>
      </div>
    </div>
  `,
  styles: [`
    .smart-address-box {
      border: 1px solid #dbeafe;
      background: #f8fafc;
      border-radius: 12px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .smart-address-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .sa-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 0.9rem;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }
    .pin-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
    }
    .pin-found { background: #dcfce7; color: #166534; }
    .pin-miss { background: #fef3c7; color: #92400e; }
    .geo-loader { border-radius: 4px; }

    .smart-address-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      align-items: start;
    }
    .smart-address-grid mat-icon[matPrefix] {
      color: #64748b;
      margin-right: 8px;
      font-size: 19px;
      width: 19px;
      height: 19px;
    }
    .span-2 { grid-column: span 2; }
    .span-full { grid-column: 1 / -1; }
    .po-meta { color: #64748b; font-size: 0.78rem; }

    /* Sticky Smart Search inside MatSelect */
    .select-search-wrap {
      position: sticky;
      top: 0;
      z-index: 10;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      padding: 8px 10px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .search-ico {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #64748b;
      flex-shrink: 0;
    }
    .select-search-input {
      flex: 1;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 0.84rem;
      text-transform: uppercase;
      outline: none;
      background: #f8fafc;
      color: #0f172a;
    }
    .select-search-input:focus {
      border-color: #2563eb;
      background: #ffffff;
    }
    .select-search-clear {
      border: none;
      background: transparent;
      color: #64748b;
      cursor: pointer;
      font-size: 0.85rem;
      padding: 2px 4px;
    }

    @media (max-width: 1024px) {
      .smart-address-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .span-2 { grid-column: span 2; }
    }
    @media (max-width: 640px) {
      .smart-address-grid { grid-template-columns: 1fr; }
      .span-2, .span-full { grid-column: span 1; }
    }
  `]
})
export class SmartAddressComponent implements OnInit, OnDestroy {
  @Input({ required: true }) group!: FormGroup;

  countrySearchCtrl = new FormControl('');
  stateSearchCtrl = new FormControl('');
  districtSearchCtrl = new FormControl('');
  villageSearchCtrl = new FormControl('');

  loadingGeo = false;
  pinStatusMessage = '';
  pinFound = false;

  countries: string[] = ['INDIA'];
  states: string[] = [];
  cities: string[] = [];
  postOffices: PostOfficeItem[] = [];

  private subs = new Subscription();
  private lastLookedUpPin = '';
  private isInternalPatch = false;

  constructor(
    private locationService: LocationService,
    private cdr: ChangeDetectorRef
  ) {}

  get countryOptions(): string[] {
    const cur = (this.group.get('country')?.value || '').toString().trim().toUpperCase();
    if (cur && !this.countries.includes(cur)) {
      return [cur, ...this.countries];
    }
    return this.countries;
  }

  get filteredCountryOptions(): string[] {
    const q = (this.countrySearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.countryOptions;
    return this.countryOptions.filter(c => c.includes(q));
  }

  get stateOptions(): string[] {
    const cur = (this.group.get('state')?.value || '').toString().trim().toUpperCase();
    if (cur && !this.states.includes(cur)) {
      return [cur, ...this.states];
    }
    return this.states;
  }

  get filteredStateOptions(): string[] {
    const q = (this.stateSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.stateOptions;
    return this.stateOptions.filter(s => s.includes(q));
  }

  get districtOptions(): string[] {
    const cur = (this.group.get('district')?.value || '').toString().trim().toUpperCase();
    const set = new Set<string>(this.cities);
    this.postOffices.forEach(p => {
      if (p.district) set.add(p.district.toUpperCase());
    });
    if (cur) set.add(cur);
    return Array.from(set).sort();
  }

  get filteredDistrictOptions(): string[] {
    const q = (this.districtSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.districtOptions;
    return this.districtOptions.filter(d => d.includes(q));
  }

  get filteredPostOffices(): PostOfficeItem[] {
    const q = (this.villageSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.postOffices;
    return this.postOffices.filter(p =>
      p.name.toUpperCase().includes(q) || (p.block && p.block.toUpperCase().includes(q))
    );
  }

  get extraCityOptions(): string[] {
    const poNames = new Set(this.postOffices.map(p => p.name.toUpperCase()));
    const cur = (this.group.get('cityOrVillage')?.value || '').toString().trim().toUpperCase();
    const list = this.cities.filter(c => !poNames.has(c.toUpperCase()));
    if (cur && !poNames.has(cur) && !list.includes(cur)) {
      return [cur, ...list];
    }
    return list;
  }

  get filteredExtraCityOptions(): string[] {
    const q = (this.villageSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.extraCityOptions;
    return this.extraCityOptions.filter(c => c.includes(q));
  }

  ngOnInit(): void {
    if (!this.group.get('country')?.value) {
      this.group.patchValue({ country: 'INDIA' }, { emitEvent: false });
    }

    // Trigger change detection when search boxes type
    [this.countrySearchCtrl, this.stateSearchCtrl, this.districtSearchCtrl, this.villageSearchCtrl].forEach(ctrl => {
      this.subs.add(ctrl.valueChanges.subscribe(() => this.cdr.markForCheck()));
    });

    // Auto-lookup on 6-digit PIN Code
    this.subs.add(
      this.group.get('pinCode')!.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe((val: string) => {
          const clean = (val || '').replace(/\D/g, '');
          if (clean.length === 6 && clean !== this.lastLookedUpPin) {
            this.lookupPin(clean);
          } else if (clean.length < 6) {
            this.pinStatusMessage = '';
            this.pinFound = false;
            this.postOffices = [];
            this.cdr.markForCheck();
          }
        })
    );

    // Auto-compose formatted full address when structured fields change
    ['houseStreet', 'cityOrVillage', 'block', 'district', 'state', 'pinCode', 'country'].forEach(ctrl => {
      this.subs.add(
        this.group.get(ctrl)!.valueChanges
          .pipe(debounceTime(120))
          .subscribe(() => {
            if (!this.isInternalPatch) {
              this.composeFullAddress();
            }
          })
      );
    });
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  onCountryDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.countrySearchCtrl.setValue('');
      return;
    }
    if (this.countries.length <= 1) {
      this.loadingGeo = true;
      this.cdr.markForCheck();
      this.subs.add(
        this.locationService.getCountries().subscribe(list => {
          this.countries = list;
          this.loadingGeo = false;
          this.cdr.markForCheck();
        })
      );
    }
  }

  onStateDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.stateSearchCtrl.setValue('');
      return;
    }
    if (this.states.length === 0) {
      const country = this.group.get('country')?.value || 'INDIA';
      this.loadStatesForCountry(country);
    }
  }

  onDistrictDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.districtSearchCtrl.setValue('');
      return;
    }
    if (this.cities.length === 0) {
      const country = this.group.get('country')?.value || 'INDIA';
      const state = this.group.get('state')?.value;
      if (state) {
        this.loadCitiesForState(country, state);
      }
    }
  }

  onVillageDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.villageSearchCtrl.setValue('');
      return;
    }
    if (this.cities.length === 0) {
      const country = this.group.get('country')?.value || 'INDIA';
      const state = this.group.get('state')?.value;
      if (state) {
        this.loadCitiesForState(country, state);
      }
    }
  }

  onCountrySelected(country: string): void {
    this.group.patchValue({ state: '', district: '', cityOrVillage: '' }, { emitEvent: false });
    this.states = [];
    this.cities = [];
    this.postOffices = [];
    this.loadStatesForCountry(country);
    this.composeFullAddress();
  }

  onStateSelected(state: string): void {
    const country = this.group.get('country')?.value || 'INDIA';
    this.group.patchValue({ district: '', cityOrVillage: '' }, { emitEvent: false });
    this.cities = [];
    if (state) {
      this.loadCitiesForState(country, state);
    }
    this.composeFullAddress();
  }

  onPostOfficeSelected(poName: string): void {
    const matched = this.postOffices.find(p => p.name === poName);
    if (matched) {
      this.isInternalPatch = true;
      this.group.patchValue({
        block: matched.block || this.group.get('block')?.value || '',
        district: matched.district || this.group.get('district')?.value || '',
        state: matched.state || this.group.get('state')?.value || ''
      }, { emitEvent: false });
      this.isInternalPatch = false;
    }
    this.composeFullAddress();
  }

  private lookupPin(pin: string): void {
    this.lastLookedUpPin = pin;
    this.loadingGeo = true;
    this.pinStatusMessage = '';
    this.cdr.markForCheck();

    this.subs.add(
      this.locationService.lookupPinCode(pin).subscribe(res => {
        this.loadingGeo = false;
        if (res.found) {
          this.pinFound = true;
          this.postOffices = res.postOffices || [];
          this.pinStatusMessage = `${this.postOffices.length} Post Office / Village(s) found`;

          this.isInternalPatch = true;
          const currentVillage = this.group.get('cityOrVillage')?.value;
          const firstVillage = this.postOffices[0]?.name || '';
          this.group.patchValue({
            country: res.country || 'INDIA',
            state: res.state || this.group.get('state')?.value || '',
            district: res.district || this.group.get('district')?.value || '',
            block: res.block || this.group.get('block')?.value || '',
            cityOrVillage: currentVillage || firstVillage
          }, { emitEvent: false });
          this.isInternalPatch = false;

          this.composeFullAddress();
        } else {
          this.pinFound = false;
          this.postOffices = [];
          this.pinStatusMessage = 'PIN not found — select manually';
        }
        this.cdr.markForCheck();
      })
    );
  }

  private loadStatesForCountry(country: string): void {
    if (!country) return;
    this.loadingGeo = true;
    this.cdr.markForCheck();
    this.subs.add(
      this.locationService.getStates(country).subscribe(list => {
        this.states = list || [];
        this.loadingGeo = false;
        this.cdr.markForCheck();
      })
    );
  }

  private loadCitiesForState(country: string, state: string): void {
    if (!state) return;
    this.loadingGeo = true;
    this.cdr.markForCheck();
    this.subs.add(
      this.locationService.getCities(country, state).subscribe(list => {
        this.cities = list || [];
        this.loadingGeo = false;
        this.cdr.markForCheck();
      })
    );
  }

  private composeFullAddress(): void {
    const v = this.group.value;
    const parts: string[] = [];
    if (v.houseStreet?.trim()) parts.push(v.houseStreet.trim().toUpperCase());
    if (v.cityOrVillage?.trim()) parts.push(v.cityOrVillage.trim().toUpperCase());
    if (v.block?.trim()) parts.push(`BLOCK ${v.block.trim().toUpperCase()}`);
    if (v.district?.trim()) parts.push(`DIST ${v.district.trim().toUpperCase()}`);
    if (v.state?.trim()) {
      parts.push(v.pinCode?.trim() ? `${v.state.trim().toUpperCase()} - ${v.pinCode.trim()}` : v.state.trim().toUpperCase());
    } else if (v.pinCode?.trim()) {
      parts.push(v.pinCode.trim());
    }
    if (v.country?.trim() && v.country.trim().toUpperCase() !== 'INDIA') {
      parts.push(v.country.trim().toUpperCase());
    }

    if (parts.length > 0) {
      this.group.get('address')?.setValue(parts.join(', '), { emitEvent: false });
    }
  }
}
