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
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { BlockOptionItem, LocationService, PostOfficeItem } from '../../../core/services/location.service';
import { UppercaseAutocorrectDirective } from '../../directives/uppercase-autocorrect.directive';
import { MapAddressPickerDialogComponent, MapPickedAddress } from './map-address-picker-dialog.component';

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
    MatButtonModule,
    MatDialogModule,
    UppercaseAutocorrectDirective
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="smart-address-box" [formGroup]="group">
      <div class="smart-address-header">
        <div class="sa-title">
          <mat-icon>location_on</mat-icon>
          <span>Structured Residential Address (PIN &rarr; State &rarr; District &rarr; Block &rarr; Panchayat &rarr; Village)</span>
        </div>
        <div class="sa-header-right">
          @if (pinStatusMessage) {
            <span class="pin-status-badge" [class.pin-found]="pinFound" [class.pin-miss]="!pinFound">
              <mat-icon>{{ pinFound ? 'verified' : 'info' }}</mat-icon>
              {{ pinStatusMessage }}
            </span>
          }
          <button
            type="button"
            mat-stroked-button
            color="primary"
            class="pick-map-btn"
            (click)="openMapPicker()"
            matTooltip="Search PIN Code or drop a pin on map to auto-fill address">
            <mat-icon>add_location_alt</mat-icon>
            Pick on Map
          </button>
        </div>
      </div>

      @if (loadingGeo) {
        <mat-progress-bar mode="indeterminate" class="geo-loader"></mat-progress-bar>
      }

      <div class="smart-address-grid">
        <!-- 1. PIN / Postal Code (First Field -> Auto-fills Country, State, District & Binds Blocks) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>1. PIN / Postal Code</mat-label>
          <mat-icon matPrefix class="field-prefix-icon">local_post_office</mat-icon>
          <input
            matInput
            formControlName="pinCode"
            [appUppercaseAutocorrect]="'code'"
            maxlength="6"
            placeholder="e.g. 841219" />
          <mat-hint>6-digit PIN auto-binds State, District &amp; Blocks</mat-hint>
        </mat-form-field>

        <!-- 2. Country -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>2. Country</mat-label>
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
                <button type="button" class="select-search-clear" (click)="countrySearchCtrl.setValue('')">&#x2715;</button>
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

        <!-- 3. State / UT -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>3. State / UT</mat-label>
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
                <button type="button" class="select-search-clear" (click)="stateSearchCtrl.setValue('')">&#x2715;</button>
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

        <!-- 4. District -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>4. District (&#x091C;&#x093F;&#x0932;&#x093E;)</mat-label>
          <mat-icon matPrefix>location_city</mat-icon>
          <mat-select
            formControlName="district"
            (openedChange)="onDistrictDropdownToggle($event)"
            (selectionChange)="onDistrictSelected($event.value)"
            placeholder="Select District">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="districtSearchCtrl"
                placeholder="Search District..." />
              @if (districtSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="districtSearchCtrl.setValue('')">&#x2715;</button>
              }
            </div>
            <mat-option value="">-- Select District --</mat-option>
            @for (d of filteredDistrictOptions; track d) {
              <mat-option [value]="d">{{ d }}</mat-option>
            }
            @if (customDistrictOption) {
              <mat-option [value]="customDistrictOption">+ Use "{{ customDistrictOption }}"</mat-option>
            }
            @if (filteredDistrictOptions.length === 0 && !customDistrictOption) {
              <mat-option disabled>No matching district</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 5. Block / Prakhand (Bound from PIN or District -> Selecting binds Block-wise Villages) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>5. Block / Prakhand (&#x092A;&#x094D;&#x0930;&#x0916;&#x0902;&#x0921;)</mat-label>
          <mat-icon matPrefix>account_tree</mat-icon>
          <mat-select
            formControlName="block"
            (openedChange)="onBlockDropdownToggle($event)"
            (selectionChange)="onBlockSelected($event.value)"
            placeholder="Select Prakhand / Block">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="blockSearchCtrl"
                placeholder="Search or type Prakhand..." />
              @if (blockSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="blockSearchCtrl.setValue('')">&#x2715;</button>
              }
            </div>
            <mat-option value="">-- Select Block / Prakhand --</mat-option>
            @for (b of filteredBlockOptions; track b.name) {
              <mat-option [value]="b.name">
                <span>{{ b.name }}</span>
                @if (b.officeCount > 0) {
                  <small class="po-meta"> ({{ b.officeCount }} villages)</small>
                }
              </mat-option>
            }
            @if (customBlockOption) {
              <mat-option [value]="customBlockOption">+ Use "{{ customBlockOption }}"</mat-option>
            }
            @if (filteredBlockOptions.length === 0 && !customBlockOption) {
              <mat-option disabled>Enter PIN or select District first</mat-option>
            }
          </mat-select>
          <mat-hint>Select Block to filter Villages</mat-hint>
        </mat-form-field>

        <!-- 6. Panchayat (Cascades from selected Block) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>6. Panchayat (&#x092A;&#x0902;&#x091A;&#x093E;&#x092F;&#x0924;)</mat-label>
          <mat-icon matPrefix>holiday_village</mat-icon>
          <mat-select
            formControlName="panchayat"
            (openedChange)="onPanchayatDropdownToggle($event)"
            (selectionChange)="onPanchayatSelected($event.value)"
            placeholder="Select Panchayat">
            <div class="select-search-wrap" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="select-search-input"
                [formControl]="panchayatSearchCtrl"
                placeholder="Search or type Panchayat..." />
              @if (panchayatSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="panchayatSearchCtrl.setValue('')">&#x2715;</button>
              }
            </div>
            <mat-option value="">-- Select Panchayat --</mat-option>
            @for (p of filteredPanchayatOptions; track p) {
              <mat-option [value]="p">{{ p }}</mat-option>
            }
            @if (customPanchayatOption) {
              <mat-option [value]="customPanchayatOption">+ Use "{{ customPanchayatOption }}"</mat-option>
            }
            @if (filteredPanchayatOptions.length === 0 && !customPanchayatOption) {
              <mat-option disabled>Select Block or type Panchayat</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 7. Village / Town / Post Office (Strictly Block-Wise Filtered) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>7. Village / Town (&#x0917;&#x093E;&#x0901;&#x0935; / &#x0936;&#x0939;&#x0930;)</mat-label>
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
                placeholder="Search or type Village..." />
              @if (villageSearchCtrl.value) {
                <button type="button" class="select-search-clear" (click)="villageSearchCtrl.setValue('')">&#x2715;</button>
              }
            </div>
            <mat-option value="">-- Select Village / City --</mat-option>
            @for (po of filteredPostOffices; track po.name + '_' + (po.pinCode || '') + '_' + (po.block || '')) {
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
            @if (customVillageOption) {
              <mat-option [value]="customVillageOption">+ Use "{{ customVillageOption }}"</mat-option>
            }
            @if (filteredPostOffices.length === 0 && filteredExtraCityOptions.length === 0 && !customVillageOption) {
              <mat-option disabled>Select Block or type Village</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- 8. House / Ward / Street / Landmark -->
        <mat-form-field appearance="outline" class="span-2" subscriptSizing="dynamic">
          <mat-label>8. House No / Ward / Street / Landmark</mat-label>
          <mat-icon matPrefix>home</mat-icon>
          <input
            matInput
            formControlName="houseStreet"
            [appUppercaseAutocorrect]="'text'"
            placeholder="e.g. WARD NO 04, NEAR SHIV MANDIR" />
        </mat-form-field>

        <!-- 9. Composed Full Address -->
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
    .sa-header-right {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .pick-map-btn {
      height: 30px;
      line-height: 28px;
      padding: 0 10px;
      font-size: 0.76rem;
      font-weight: 600;
      border-radius: 999px;
      background: #ffffff;
    }
    .sa-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 0.88rem;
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
  blockSearchCtrl = new FormControl('');
  panchayatSearchCtrl = new FormControl('');
  villageSearchCtrl = new FormControl('');

  loadingGeo = false;
  pinStatusMessage = '';
  pinFound = false;

  countries: string[] = ['INDIA'];
  states: string[] = [];
  cities: string[] = [];
  blocks: BlockOptionItem[] = [];
  panchayats: string[] = [];
  postOffices: PostOfficeItem[] = [];

  private subs = new Subscription();
  private lastLookedUpPin = '';
  private isInternalPatch = false;

  constructor(
    private locationService: LocationService,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef
  ) {}

  openMapPicker(): void {
    const v = this.group.value || {};
    const initialPin = (v.pinCode || '').toString().trim();
    const initialQuery = initialPin || [v.cityOrVillage, v.district, v.state].filter(Boolean).join(', ');

    const ref = this.dialog.open(MapAddressPickerDialogComponent, {
      width: '780px',
      maxWidth: '95vw',
      data: {
        initialPinCode: /^\d{6}$/.test(initialPin) ? initialPin : undefined,
        initialQuery
      }
    });

    ref.afterClosed().subscribe((picked: MapPickedAddress | null) => {
      if (!picked) return;

      const patch: Record<string, any> = {};
      if (picked.country) patch['country'] = picked.country.toUpperCase();
      if (picked.state) patch['state'] = picked.state.toUpperCase();
      if (picked.district) patch['district'] = picked.district.toUpperCase();
      if (picked.block) patch['block'] = picked.block.toUpperCase();
      if (picked.cityOrVillage) patch['cityOrVillage'] = picked.cityOrVillage.toUpperCase();
      if (picked.houseStreet) patch['houseStreet'] = picked.houseStreet.toUpperCase();

      this.isInternalPatch = true;
      this.group.patchValue(patch, { emitEvent: false });
      this.isInternalPatch = false;

      if (picked.pinCode && /^\d{6}$/.test(picked.pinCode)) {
        this.lastLookedUpPin = '';
        this.group.get('pinCode')?.setValue(picked.pinCode);
      } else {
        const pCountry = (picked.country || this.group.get('country')?.value || 'INDIA').toString().trim().toUpperCase();
        const pState = (picked.state || this.group.get('state')?.value || '').toString().trim().toUpperCase();
        const pDistrict = (picked.district || this.group.get('district')?.value || '').toString().trim().toUpperCase();
        const pBlock = (picked.block || this.group.get('block')?.value || '').toString().trim().toUpperCase();
        this.loadStatesForCountry(pCountry);
        if (pState) this.loadCitiesForState(pCountry, pState);
        if (pDistrict) {
          this.loadBlocksForDistrict(pDistrict, pState);
          if (pBlock) {
            this.loadPanchayatsForBlock(pDistrict, pBlock);
            this.loadOfficesForBlock(pDistrict, pBlock, pState);
          }
        }
      }

      this.composeFullAddress();
      this.group.markAsDirty();
      this.cdr.markForCheck();
    });
  }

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

  get customDistrictOption(): string | null {
    const q = (this.districtSearchCtrl.value || '').trim().toUpperCase();
    if (!q || this.districtOptions.includes(q)) return null;
    return q;
  }

  get blockOptions(): BlockOptionItem[] {
    const cur = (this.group.get('block')?.value || '').toString().trim().toUpperCase();
    const map = new Map<string, BlockOptionItem>();

    // Prefer blocks derived directly from active postOffices (e.g. from PIN lookup)
    this.postOffices.forEach(p => {
      if (p.block) {
        const key = p.block.toUpperCase();
        const existing = map.get(key);
        if (existing) {
          existing.officeCount += 1;
        } else {
          map.set(key, { name: key, pinCode: p.pinCode || null, officeCount: 1 });
        }
      }
    });

    // Also include district-level blocks if not already present from PIN lookup
    this.blocks.forEach(b => {
      const key = b.name.toUpperCase();
      if (!map.has(key)) {
        map.set(key, { name: key, pinCode: b.pinCode || null, officeCount: b.officeCount });
      }
    });

    if (cur && !map.has(cur)) {
      map.set(cur, { name: cur, pinCode: this.group.get('pinCode')?.value || null, officeCount: 0 });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  get filteredBlockOptions(): BlockOptionItem[] {
    const q = (this.blockSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.blockOptions;
    return this.blockOptions.filter(b => b.name.includes(q) || (b.pinCode && b.pinCode.includes(q)));
  }

  get customBlockOption(): string | null {
    const q = (this.blockSearchCtrl.value || '').trim().toUpperCase();
    if (!q || this.blockOptions.some(b => b.name === q)) return null;
    return q;
  }

  /** Post offices prioritized by selected Block, plus remaining offices in the same PIN so no village is ever hidden */
  get blockFilteredPostOffices(): PostOfficeItem[] {
    const selectedBlock = (this.group.get('block')?.value || '').toString().trim().toUpperCase();
    if (!selectedBlock) return this.postOffices;

    const matching = this.postOffices.filter(p => (p.block || '').trim().toUpperCase() === selectedBlock);
    const others = this.postOffices.filter(p => (p.block || '').trim().toUpperCase() !== selectedBlock);
    return [...matching, ...others];
  }

  get panchayatOptions(): string[] {
    const cur = (this.group.get('panchayat')?.value || '').toString().trim().toUpperCase();
    if (this.panchayats.length > 0) {
      const set = new Set<string>(this.panchayats.map(p => p.toUpperCase()));
      if (cur) set.add(cur);
      return Array.from(set).sort();
    }
    const set = new Set<string>();
    this.blockFilteredPostOffices.forEach(p => {
      if (p.name) set.add(p.name.toUpperCase());
    });
    if (cur) set.add(cur);
    return Array.from(set).sort();
  }

  get filteredPanchayatOptions(): string[] {
    const q = (this.panchayatSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return this.panchayatOptions;
    return this.panchayatOptions.filter(p => p.includes(q));
  }

  get customPanchayatOption(): string | null {
    const q = (this.panchayatSearchCtrl.value || '').trim().toUpperCase();
    if (!q || this.panchayatOptions.includes(q)) return null;
    return q;
  }

  get filteredPostOffices(): PostOfficeItem[] {
    const list = this.blockFilteredPostOffices;
    const q = (this.villageSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return list;
    return list.filter(p =>
      p.name.toUpperCase().includes(q) || (p.block && p.block.toUpperCase().includes(q))
    );
  }

  get extraCityOptions(): string[] {
    const poNames = new Set(this.blockFilteredPostOffices.map(p => p.name.toUpperCase()));
    const cur = (this.group.get('cityOrVillage')?.value || '').toString().trim().toUpperCase();
    // If a block is selected and we already have block-specific villages, keep the dropdown focused on that block
    const selectedBlock = (this.group.get('block')?.value || '').toString().trim();
    const list = (selectedBlock && this.blockFilteredPostOffices.length > 0)
      ? []
      : this.cities.filter(c => !poNames.has(c.toUpperCase()));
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

  get customVillageOption(): string | null {
    const q = (this.villageSearchCtrl.value || '').trim().toUpperCase();
    if (!q) return null;
    const inPo = this.blockFilteredPostOffices.some(p => p.name.toUpperCase() === q);
    const inExtra = this.extraCityOptions.includes(q);
    return (inPo || inExtra) ? null : q;
  }

  ngOnInit(): void {
    if (!this.group.get('panchayat')) {
      this.group.addControl('panchayat', new FormControl(''));
    }
    if (!this.group.get('country')?.value) {
      this.group.patchValue({ country: 'INDIA' }, { emitEvent: false });
    }

    const initCountry = (this.group.get('country')?.value || 'INDIA').toString().trim().toUpperCase();
    const initState = (this.group.get('state')?.value || '').toString().trim().toUpperCase();
    const initDistrict = (this.group.get('district')?.value || '').toString().trim().toUpperCase();
    const initBlock = (this.group.get('block')?.value || '').toString().trim().toUpperCase();
    const initPin = (this.group.get('pinCode')?.value || '').toString().replace(/\D/g, '');

    this.subs.add(
      this.locationService.getCountries().subscribe(list => {
        if (list?.length) {
          this.countries = list;
          this.cdr.markForCheck();
        }
      })
    );

    this.loadStatesForCountry(initCountry);
    if (initState) {
      this.loadCitiesForState(initCountry, initState);
    }
    if (initPin.length === 6) {
      this.lookupPin(initPin, true);
    } else if (initDistrict) {
      this.loadBlocksForDistrict(initDistrict, initState);
      if (initBlock) {
        this.loadPanchayatsForBlock(initDistrict, initBlock);
        this.loadOfficesForBlock(initDistrict, initBlock, initState);
      }
    }

    // Trigger change detection when search boxes type
    [
      this.countrySearchCtrl,
      this.stateSearchCtrl,
      this.districtSearchCtrl,
      this.blockSearchCtrl,
      this.panchayatSearchCtrl,
      this.villageSearchCtrl
    ].forEach(ctrl => {
      this.subs.add(ctrl.valueChanges.subscribe(() => this.cdr.markForCheck()));
    });

    // Auto-lookup on manual 6-digit PIN Code entry
    this.subs.add(
      this.group.get('pinCode')!.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe((val: string) => {
          if (this.isInternalPatch) return;
          const clean = (val || '').replace(/\D/g, '');
          if (clean.length === 6 && clean !== this.lastLookedUpPin) {
            this.lookupPin(clean, false);
          } else if (clean.length < 6) {
            this.lastLookedUpPin = '';
            this.pinStatusMessage = '';
            this.pinFound = false;
            this.cdr.markForCheck();
          }
        })
    );

    // Auto-compose formatted full address when structured fields change
    ['houseStreet', 'cityOrVillage', 'panchayat', 'block', 'district', 'state', 'pinCode', 'country'].forEach(ctrl => {
      const c = this.group.get(ctrl);
      if (c) {
        this.subs.add(
          c.valueChanges
            .pipe(debounceTime(120))
            .subscribe(() => {
              if (!this.isInternalPatch) {
                this.composeFullAddress();
              }
            })
        );
      }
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

  onBlockDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.blockSearchCtrl.setValue('');
      return;
    }
    const district = this.group.get('district')?.value;
    const state = this.group.get('state')?.value || '';
    const hasPinBlocks = this.postOffices.some(p => !!p.block);
    if (district && !hasPinBlocks && this.blocks.length === 0) {
      this.loadBlocksForDistrict(district, state);
    }
  }

  onPanchayatDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.panchayatSearchCtrl.setValue('');
      return;
    }
    const district = this.group.get('district')?.value;
    const block = this.group.get('block')?.value;
    const state = this.group.get('state')?.value || '';
    if (district && block && this.panchayats.length === 0) {
      this.loadPanchayatsForBlock(district, block, state);
    }
    if (district && this.postOffices.length === 0) {
      this.loadOfficesForBlock(district, block, state);
    }
  }

  onVillageDropdownToggle(opened: boolean): void {
    if (!opened) {
      this.villageSearchCtrl.setValue('');
      return;
    }
    const district = this.group.get('district')?.value;
    const block = this.group.get('block')?.value;
    const state = this.group.get('state')?.value || '';
    if (district && this.postOffices.length === 0) {
      this.loadOfficesForBlock(district, block, state);
    } else if (this.cities.length === 0 && state) {
      const country = this.group.get('country')?.value || 'INDIA';
      this.loadCitiesForState(country, state);
    }
  }

  onCountrySelected(country: string): void {
    this.isInternalPatch = true;
    this.group.patchValue({ state: '', district: '', block: '', panchayat: '', cityOrVillage: '', pinCode: '' }, { emitEvent: false });
    this.isInternalPatch = false;
    this.lastLookedUpPin = '';
    this.states = [];
    this.cities = [];
    this.blocks = [];
    this.panchayats = [];
    this.postOffices = [];
    this.pinStatusMessage = '';
    this.pinFound = false;
    this.loadStatesForCountry(country);
    this.composeFullAddress();
  }

  onStateSelected(state: string): void {
    const country = this.group.get('country')?.value || 'INDIA';
    this.isInternalPatch = true;
    this.group.patchValue({ district: '', block: '', panchayat: '', cityOrVillage: '', pinCode: '' }, { emitEvent: false });
    this.isInternalPatch = false;
    this.lastLookedUpPin = '';
    this.cities = [];
    this.blocks = [];
    this.panchayats = [];
    this.postOffices = [];
    this.pinStatusMessage = '';
    this.pinFound = false;
    if (state) {
      this.loadCitiesForState(country, state);
    }
    this.composeFullAddress();
  }

  onDistrictSelected(district: string): void {
    const state = this.group.get('state')?.value || '';
    this.isInternalPatch = true;
    this.group.patchValue({ block: '', panchayat: '', cityOrVillage: '', pinCode: '' }, { emitEvent: false });
    this.isInternalPatch = false;
    this.lastLookedUpPin = '';
    this.blocks = [];
    this.panchayats = [];
    this.postOffices = [];
    this.pinStatusMessage = '';
    this.pinFound = false;
    if (district) {
      this.loadBlocksForDistrict(district, state);
    }
    this.composeFullAddress();
  }

  onBlockSelected(blockName: string): void {
    const district = this.group.get('district')?.value || '';
    const state = this.group.get('state')?.value || '';
    const existingPin = (this.group.get('pinCode')?.value || '').toString().replace(/\D/g, '');
    const matchedBlock = this.blockOptions.find(b => b.name.toUpperCase() === (blockName || '').toUpperCase());

    this.isInternalPatch = true;
    // Keep user's valid 6-digit PIN if already entered; otherwise bind Block's primary PIN
    const pinToUse = existingPin.length === 6 ? existingPin : (matchedBlock?.pinCode || '');
    this.group.patchValue({
      panchayat: '',
      cityOrVillage: '',
      pinCode: pinToUse
    }, { emitEvent: false });
    if (pinToUse.length === 6) {
      this.lastLookedUpPin = pinToUse;
    }
    this.isInternalPatch = false;

    if (district && blockName) {
      this.loadPanchayatsForBlock(district, blockName, state);
      this.loadOfficesForBlock(district, blockName, state);
    } else {
      this.panchayats = [];
    }

    this.composeFullAddress();
  }

  onPanchayatSelected(panchayatName: string): void {
    const district = this.group.get('district')?.value || '';
    const block = this.group.get('block')?.value || '';
    const state = this.group.get('state')?.value || '';
    const matched = this.blockFilteredPostOffices.find(p => p.name.toUpperCase() === (panchayatName || '').toUpperCase());
    if (matched?.pinCode && !(this.group.get('pinCode')?.value || '').trim()) {
      this.isInternalPatch = true;
      this.lastLookedUpPin = matched.pinCode;
      this.group.patchValue({ pinCode: matched.pinCode }, { emitEvent: false });
      this.isInternalPatch = false;
    }
    if (district && block) {
      this.loadOfficesForBlock(district, block, state, panchayatName);
    }
    if (panchayatName && block && district) {
      this.subs.add(
        this.locationService.learnLocation({
          country: this.group.get('country')?.value || 'INDIA',
          state,
          district,
          block,
          panchayat: panchayatName,
          pinCode: this.group.get('pinCode')?.value || ''
        }).subscribe()
      );
    }
    this.composeFullAddress();
  }

  onPostOfficeSelected(poName: string): void {
    const matched = this.postOffices.find(p => p.name.toUpperCase() === (poName || '').toUpperCase());
    if (matched) {
      this.isInternalPatch = true;
      const existingPin = (this.group.get('pinCode')?.value || '').toString().replace(/\D/g, '');
      const pinToUse = existingPin.length === 6 ? existingPin : (matched.pinCode || '');
      if (pinToUse.length === 6) this.lastLookedUpPin = pinToUse;

      this.group.patchValue({
        block: this.group.get('block')?.value || matched.block || '',
        district: matched.district || this.group.get('district')?.value || '',
        state: matched.state || this.group.get('state')?.value || '',
        pinCode: pinToUse
      }, { emitEvent: false });
      this.isInternalPatch = false;
    }
    this.composeFullAddress();
  }

  private lookupPin(pin: string, preserveExistingSelections: boolean): void {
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

          const uniqueBlocks = Array.from(
            new Set(this.postOffices.map(p => (p.block || '').trim().toUpperCase()).filter(Boolean))
          );

          this.isInternalPatch = true;
          const nextCountry = res.country || 'INDIA';
          const nextState = res.state || this.group.get('state')?.value || '';
          const nextDistrict = res.district || this.group.get('district')?.value || '';

          const curBlock = (this.group.get('block')?.value || '').toString().trim().toUpperCase();
          const curPanchayat = (this.group.get('panchayat')?.value || '').toString().trim().toUpperCase();
          const curVillage = (this.group.get('cityOrVillage')?.value || '').toString().trim().toUpperCase();

          let nextBlock = preserveExistingSelections && curBlock ? curBlock : '';
          if (!nextBlock && uniqueBlocks.length === 1) {
            nextBlock = uniqueBlocks[0];
          } else if (nextBlock && uniqueBlocks.length > 0 && !uniqueBlocks.includes(nextBlock) && !preserveExistingSelections) {
            nextBlock = uniqueBlocks.length === 1 ? uniqueBlocks[0] : '';
          }

          let nextVillage = preserveExistingSelections ? curVillage : '';
          const nextPanchayat = preserveExistingSelections ? curPanchayat : '';

          if (!nextVillage && nextBlock) {
            const blockOffices = this.postOffices.filter(p => (p.block || '').trim().toUpperCase() === nextBlock);
            if (blockOffices.length === 1) {
              nextVillage = blockOffices[0].name;
            }
          }

          this.group.patchValue({
            country: nextCountry,
            state: nextState,
            district: nextDistrict,
            block: nextBlock,
            panchayat: nextPanchayat,
            cityOrVillage: nextVillage
          }, { emitEvent: false });
          this.isInternalPatch = false;

          if (nextState) {
            this.loadCitiesForState(nextCountry, nextState);
          }
          if (nextDistrict) {
            this.loadBlocksForDistrict(nextDistrict, nextState);
            if (nextBlock) {
              this.loadPanchayatsForBlock(nextDistrict, nextBlock);
            }
          }

          this.pinStatusMessage = uniqueBlocks.length > 0
            ? `PIN ${pin}: ${uniqueBlocks.length} Block(s), ${this.postOffices.length} Village(s)`
            : `PIN ${pin}: ${this.postOffices.length} Village(s) found`;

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

  private loadBlocksForDistrict(district: string, state: string): void {
    if (!district) return;
    this.loadingGeo = true;
    this.cdr.markForCheck();
    this.subs.add(
      this.locationService.getBlocks(district, state).subscribe(list => {
        this.blocks = list || [];
        this.loadingGeo = false;
        this.cdr.markForCheck();
      })
    );
  }

  private loadPanchayatsForBlock(district: string, block: string, state = ''): void {
    if (!district || !block) {
      this.panchayats = [];
      return;
    }
    const resolvedState = state || (this.group.get('state')?.value || '');
    this.subs.add(
      this.locationService.getPanchayats(district, block, resolvedState).subscribe(list => {
        this.panchayats = list || [];
        this.cdr.markForCheck();
      })
    );
  }

  private loadOfficesForBlock(district: string, block: string, state: string, panchayat = ''): void {
    if (!district) return;
    this.loadingGeo = true;
    this.cdr.markForCheck();
    const resolvedPanchayat = panchayat || (this.group.get('panchayat')?.value || '');
    this.subs.add(
      this.locationService.getBlockOffices(district, block, state, resolvedPanchayat).subscribe(list => {
        this.postOffices = list || [];
        if (!this.group.get('pinCode')?.value && this.postOffices[0]?.pinCode) {
          this.isInternalPatch = true;
          this.lastLookedUpPin = this.postOffices[0].pinCode!;
          this.group.patchValue({ pinCode: this.postOffices[0].pinCode }, { emitEvent: false });
          this.isInternalPatch = false;
        }
        const blockVillages = this.blockFilteredPostOffices;
        this.pinFound = blockVillages.length > 0;
        this.pinStatusMessage = blockVillages.length > 0
          ? `${blockVillages.length} Village(s) in ${block || district}`
          : '';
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
    if (v.panchayat?.trim()) parts.push(`PANCHAYAT ${v.panchayat.trim().toUpperCase()}`);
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
