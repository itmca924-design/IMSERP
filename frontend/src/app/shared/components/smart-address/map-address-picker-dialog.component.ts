import { Component, AfterViewInit, OnDestroy, Inject, Optional, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import * as L from 'leaflet';
import { LocationService, PostOfficeItem } from '../../../core/services/location.service';

export interface MapPickedAddress {
  pinCode?: string;
  country?: string;
  state?: string;
  district?: string;
  block?: string;
  cityOrVillage?: string;
  houseStreet?: string;
  fullAddress?: string;
  lat?: number;
  lng?: number;
}

export interface MapPickerDialogData {
  initialPinCode?: string;
  initialQuery?: string;
}

@Component({
  selector: 'app-map-address-picker-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="map-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>add_location_alt</mat-icon>
          </div>
          <div>
            <h2 class="dialog-title">Pick Address on Map (PIN / Village / GPS)</h2>
            <p class="dialog-subtitle">Search 6-digit PIN or village, select from nearby village chips, or drop a pin on the map</p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <div class="dialog-body">
        <!-- Search Bar + GPS Button + Live Suggestions -->
        <div class="search-container">
          <div class="search-row">
            <mat-form-field appearance="outline" class="search-input" subscriptSizing="dynamic">
              <mat-label>Search 6-digit PIN Code, Village, Town or Landmark</mat-label>
              <input
                matInput
                [formControl]="searchCtrl"
                (keyup.enter)="searchLocation()"
                placeholder="Enter 6-digit PIN code, village, city or landmark" />
              <mat-icon matPrefix>search</mat-icon>
            </mat-form-field>
            <button mat-flat-button color="primary" type="button" (click)="searchLocation()" [disabled]="loading || !searchCtrl.value?.trim()">
              <mat-icon>travel_explore</mat-icon>
              Find
            </button>
            <button mat-stroked-button color="primary" type="button" (click)="useCurrentGps()" [disabled]="loading" matTooltip="Use current device GPS location">
              <mat-icon>my_location</mat-icon>
              GPS
            </button>
          </div>

          @if (suggestions.length > 0) {
            <div class="suggestions-list mat-elevation-z3">
              @for (s of suggestions; track s.place_id) {
                <button type="button" class="suggestion-item" (click)="pickSuggestion(s)">
                  <mat-icon>place</mat-icon>
                  <span>{{ s.display_name }}</span>
                </button>
              }
            </div>
          }
        </div>

        @if (errorMsg) {
          <div class="error-banner">
            <mat-icon>info</mat-icon>
            <span>{{ errorMsg }}</span>
          </div>
        }

        <!-- Interactive Map Container + Google Map / Satellite Toggle -->
        <div class="map-wrap">
          <div #mapContainer class="leaflet-canvas"></div>
          <div class="map-layer-toggle">
            <button type="button" [class.active]="mapLayerMode === 'street'" (click)="setMapLayer('street')">Google Map</button>
            <button type="button" [class.active]="mapLayerMode === 'satellite'" (click)="setMapLayer('satellite')">Satellite</button>
          </div>
          <div class="map-hint-pill">
            <mat-icon>touch_app</mat-icon>
            <span>Click anywhere on map or drag pin to pick exact location</span>
          </div>
        </div>

        <!-- PIN-Wise Clickable Village Chips (100% Dynamic from India Post) -->
        @if (pinVillages.length > 0) {
          <div class="village-chips-box">
            <div class="vchips-head">
              <mat-icon>holiday_village</mat-icon>
              <span>Select Village / Post Office in PIN <strong>{{ activePinForVillages }}</strong> ({{ pinVillages.length }} found):</span>
            </div>
            <div class="vchips-list">
              @for (po of pinVillages; track po.name) {
                <button
                  type="button"
                  class="vchip"
                  [class.selected]="isVillageSelected(po.name)"
                  (click)="selectVillageChip(po)">
                  <mat-icon class="vc-ic">{{ isVillageSelected(po.name) ? 'check_circle' : 'location_on' }}</mat-icon>
                  <span>{{ po.name }}</span>
                </button>
              }
            </div>
          </div>
        }

        <!-- Live Decoded & Editable Location Card -->
        @if (pickedAddress) {
          <div class="picked-preview">
            <div class="picked-head">
              <mat-icon>verified</mat-icon>
              <strong>Selected Location Details</strong>
              @if (pickedAddress.pinCode) {
                <span class="pin-pill">PIN: {{ pickedAddress.pinCode }}</span>
              }
            </div>
            <div class="picked-grid">
              <div class="pk-item">
                <label>Block / Tehsil</label>
                <span>{{ pickedAddress.block || '—' }}</span>
              </div>
              <div class="pk-item">
                <label>District</label>
                <span>{{ pickedAddress.district || '—' }}</span>
              </div>
              <div class="pk-item">
                <label>State</label>
                <span>{{ pickedAddress.state || '—' }}</span>
              </div>
              <!-- Always-Visible Editable Village / Town Box -->
              <div class="pk-item editable-item">
                <label>Village / Town / City *</label>
                <input
                  type="text"
                  class="inline-edit-input"
                  [formControl]="villageCtrl"
                  placeholder="Click a village chip above or type village name..." />
              </div>
              <div class="pk-item span-2 editable-item">
                <label>House / Tola / Street / Landmark (Optional)</label>
                <input
                  type="text"
                  class="inline-edit-input"
                  [formControl]="streetCtrl"
                  placeholder="e.g. Ward No. 4, Near Shiv Mandir..." />
              </div>
            </div>
          </div>
        }
      </div>

      <div class="dialog-footer">
        <button mat-stroked-button type="button" (click)="close()">Cancel</button>
        <button mat-flat-button color="primary" type="button" (click)="apply()" [disabled]="!pickedAddress">
          <mat-icon>check_circle</mat-icon>
          Apply Address to Form
        </button>
      </div>
    </div>
  `,
  styles: [`
    .map-dialog-shell {
      display: flex;
      flex-direction: column;
      width: 100%;
      max-width: 820px;
    }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header-left { display: flex; align-items: center; gap: 12px; }
    .header-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .close-btn { color: #64748b; }
    .close-btn:hover { color: #1e293b; }

    .dialog-body {
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-height: 76vh;
      overflow-y: auto;
    }
    .search-container { position: relative; }
    .search-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .search-input { flex: 1 1 260px; }

    .suggestions-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 900;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      margin-top: 4px;
      max-height: 200px;
      overflow-y: auto;
    }
    .suggestion-item {
      width: 100%;
      text-align: left;
      border: none;
      background: #ffffff;
      padding: 9px 12px;
      display: flex;
      align-items: flex-start;
      gap: 8px;
      cursor: pointer;
      font-size: 0.82rem;
      color: #1e293b;
      border-bottom: 1px solid #f1f5f9;

      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; flex-shrink: 0; margin-top: 1px; }
      &:hover { background: #eff6ff; color: #1e3a8a; }
      &:last-child { border-bottom: none; }
    }

    .error-banner {
      padding: 8px 12px;
      border-radius: 8px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      font-size: 0.8rem;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .map-wrap {
      position: relative;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
      height: 290px;
      width: 100%;
    }
    .leaflet-canvas {
      height: 100%;
      width: 100%;
      z-index: 1;
    }
    .map-layer-toggle {
      position: absolute;
      top: 10px;
      right: 10px;
      z-index: 500;
      display: inline-flex;
      background: #ffffff;
      border-radius: 8px;
      padding: 2px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.25);
      border: 1px solid #cbd5e1;

      button {
        border: none;
        background: transparent;
        padding: 4px 10px;
        font-size: 0.74rem;
        font-weight: 700;
        color: #475569;
        border-radius: 6px;
        cursor: pointer;

        &.active {
          background: #2563eb;
          color: #ffffff;
        }
      }
    }
    .map-hint-pill {
      position: absolute;
      bottom: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 500;
      background: rgba(15, 23, 42, 0.82);
      color: #ffffff;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.73rem;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      pointer-events: none;
      white-space: nowrap;

      mat-icon { font-size: 15px; width: 15px; height: 15px; }
    }

    /* PIN-wise Village Chips Strip */
    .village-chips-box {
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .vchips-head {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      color: #1e3a8a;

      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; }
    }
    .vchips-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-height: 110px;
      overflow-y: auto;
    }
    .vchip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid #93c5fd;
      background: #ffffff;
      color: #1e40af;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;

      .vc-ic { font-size: 14px; width: 14px; height: 14px; }

      &:hover {
        background: #dbeafe;
        border-color: #2563eb;
      }

      &.selected {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.3);
      }
    }

    .picked-preview {
      border: 1px solid #bbf7d0;
      background: #f0fdf4;
      border-radius: 10px;
      padding: 12px 14px;
    }
    .picked-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 10px;
      color: #166534;
      font-size: 0.86rem;

      mat-icon { color: #16a34a; font-size: 20px; width: 20px; height: 20px; }
      .pin-pill {
        margin-left: auto;
        background: #dcfce7;
        color: #15803d;
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 700;
      }
    }
    .picked-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .pk-item {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 7px 10px;
      display: flex;
      flex-direction: column;
      gap: 3px;

      &.span-2 { grid-column: span 2; }
      &.editable-item { border-color: #93c5fd; background: #ffffff; }
      label { font-size: 0.68rem; font-weight: 700; color: #64748b; text-transform: uppercase; }
      span { font-size: 0.84rem; font-weight: 600; color: #0f172a; }
    }
    .inline-edit-input {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 5px 8px;
      font-size: 0.84rem;
      font-weight: 600;
      color: #0f172a;
      outline: none;
      width: 100%;
      box-sizing: border-box;

      &:focus {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
      }
    }

    .dialog-footer {
      padding: 12px 18px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    @media (max-width: 600px) {
      .map-wrap { height: 230px; }
      .picked-grid { grid-template-columns: 1fr; }
      .pk-item.span-2 { grid-column: span 1; }
    }
  `]
})
export class MapAddressPickerDialogComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainer!: ElementRef<HTMLDivElement>;

  searchCtrl = new FormControl('');
  villageCtrl = new FormControl('');
  streetCtrl = new FormControl('');

  loading = false;
  errorMsg = '';
  pickedAddress: MapPickedAddress | null = null;
  suggestions: any[] = [];
  pinVillages: PostOfficeItem[] = [];
  activePinForVillages = '';
  mapLayerMode: 'street' | 'satellite' = 'street';

  private map?: L.Map;
  private marker?: L.Marker;
  private streetLayer?: L.TileLayer;
  private satelliteLayer?: L.TileLayer;
  private subs = new Subscription();

  private readonly pinIcon = L.divIcon({
    className: 'imserp-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#2563eb;transform:rotate(-45deg);border:3px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#ffffff;"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28]
  });

  constructor(
    private dialogRef: MatDialogRef<MapAddressPickerDialogComponent>,
    private locationService: LocationService,
    @Optional() @Inject(MAT_DIALOG_DATA) public data?: MapPickerDialogData
  ) {
    const initial = (data?.initialPinCode || data?.initialQuery || '').trim();
    if (initial) {
      this.searchCtrl.setValue(initial, { emitEvent: false });
    }

    // Live type-ahead suggestions + instant 6-digit PIN code village lookup
    this.subs.add(
      this.searchCtrl.valueChanges
        .pipe(debounceTime(450), distinctUntilChanged())
        .subscribe(val => {
          const q = (val || '').trim();
          if (/^\d{6}$/.test(q)) {
            this.searchLocation();
          } else if (q.length >= 3) {
            this.fetchSuggestions(q);
          } else {
            this.suggestions = [];
          }
        })
    );
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.initMap();
      const initial = (this.searchCtrl.value || '').trim();
      if (initial) {
        this.searchLocation();
      }
    }, 50);
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    if (this.map) {
      this.map.remove();
      this.map = undefined;
    }
  }

  private initMap(): void {
    if (!this.mapContainer?.nativeElement) return;
    this.map = L.map(this.mapContainer.nativeElement, {
      center: [22.9734, 78.6569],
      zoom: 5
    });

    this.streetLayer = L.tileLayer('https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; Google Maps'
    });
    this.satelliteLayer = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; Google Satellite'
    });

    this.streetLayer.addTo(this.map);

    this.map.on('click', (ev: L.LeafletMouseEvent) => {
      this.suggestions = [];
      this.placePinAndReverse(ev.latlng.lat, ev.latlng.lng);
    });
  }

  setMapLayer(mode: 'street' | 'satellite'): void {
    if (!this.map || this.mapLayerMode === mode) return;
    this.mapLayerMode = mode;
    if (mode === 'satellite') {
      if (this.streetLayer) this.map.removeLayer(this.streetLayer);
      this.satelliteLayer?.addTo(this.map);
    } else {
      if (this.satelliteLayer) this.map.removeLayer(this.satelliteLayer);
      this.streetLayer?.addTo(this.map);
    }
  }

  private async fetchSuggestions(q: string): Promise<void> {
    try {
      const isPin = /^\d{6}$/.test(q);
      const url = isPin
        ? `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&postalcode=${encodeURIComponent(q)}&limit=5`
        : `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&q=${encodeURIComponent(q)}&limit=5`;
      const resp = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      const data = await resp.json();
      this.suggestions = Array.isArray(data) ? data : [];
    } catch {
      this.suggestions = [];
    }
  }

  pickSuggestion(item: any): void {
    this.suggestions = [];
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    this.movePin(lat, lng, 15);
    const queryText = (this.searchCtrl.value || '').trim();
    const mapped = this.mapNominatimResult(item, lat, lng, this.extractPinFromText(queryText), queryText);
    this.applyPickedState(mapped, queryText);
  }

  async searchLocation(): Promise<void> {
    const q = (this.searchCtrl.value || '').trim();
    if (!q) return;

    this.suggestions = [];
    this.loading = true;
    this.errorMsg = '';

    const extractedPin = this.extractPinFromText(q);
    if (extractedPin) {
      this.loadVillagesForPin(extractedPin, q);
    }

    try {
      const isPin = /^\d{6}$/.test(q);
      const url = isPin
        ? `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&postalcode=${encodeURIComponent(q)}&limit=1`
        : `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&q=${encodeURIComponent(q)}&limit=1`;

      const resp = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      const results = await resp.json();

      if (!Array.isArray(results) || results.length === 0) {
        // Fallback: if a 6-digit PIN was inside the query, zoom by PIN
        if (extractedPin && !isPin) {
          const pinResp = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&postalcode=${encodeURIComponent(extractedPin)}&limit=1`,
            { headers: { 'Accept-Language': 'en' } }
          );
          const pinResults = await pinResp.json();
          if (Array.isArray(pinResults) && pinResults.length > 0) {
            const f = pinResults[0];
            const lat = parseFloat(f.lat);
            const lng = parseFloat(f.lon);
            this.movePin(lat, lng, 14);
            const mapped = this.mapNominatimResult(f, lat, lng, extractedPin, q);
            this.applyPickedState(mapped, q);
            this.loading = false;
            return;
          }
        }
        if (this.pinVillages.length === 0) {
          this.errorMsg = `Location "${q}" not found on map. Try another 6-digit PIN code or click directly on the map.`;
        }
        this.loading = false;
        return;
      }

      const first = results[0];
      const lat = parseFloat(first.lat);
      const lng = parseFloat(first.lon);

      this.movePin(lat, lng, isPin ? 14 : 15);
      const mapped = this.mapNominatimResult(first, lat, lng, extractedPin, q);
      this.applyPickedState(mapped, q);
    } catch {
      this.errorMsg = 'Could not reach map search service. Please check internet connection and try again.';
    } finally {
      this.loading = false;
    }
  }

  useCurrentGps(): void {
    if (!navigator.geolocation) {
      this.errorMsg = 'Geolocation is not supported by this browser.';
      return;
    }
    this.suggestions = [];
    this.loading = true;
    this.errorMsg = '';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.placePinAndReverse(pos.coords.latitude, pos.coords.longitude, 16);
      },
      (err) => {
        this.loading = false;
        this.errorMsg = 'GPS permission denied or unavailable: ' + (err?.message || 'Allow location access.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  isVillageSelected(name: string): boolean {
    const cur = (this.villageCtrl.value || '').trim().toLowerCase();
    return !!cur && cur === (name || '').trim().toLowerCase();
  }

  async selectVillageChip(po: PostOfficeItem): Promise<void> {
    const villageName = (po.name || '').trim();
    this.villageCtrl.setValue(villageName);

    this.pickedAddress = {
      ...(this.pickedAddress || {}),
      pinCode: po.pinCode || this.activePinForVillages || this.pickedAddress?.pinCode,
      country: 'INDIA',
      state: po.state || this.pickedAddress?.state,
      district: po.district || this.pickedAddress?.district,
      block: po.block || this.pickedAddress?.block,
      cityOrVillage: villageName
    };

    // Try to fly map to this specific village
    const q = [villageName, po.district, po.state, po.pinCode].filter(Boolean).join(', ');
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&q=${encodeURIComponent(q)}&limit=1`,
        { headers: { 'Accept-Language': 'en' } }
      );
      const results = await resp.json();
      if (Array.isArray(results) && results.length > 0) {
        this.movePin(parseFloat(results[0].lat), parseFloat(results[0].lon), 15);
      }
    } catch {
      // Keep current pin if village polygon is absent in OSM
    }
  }

  private loadVillagesForPin(pin: string, searchQueryHint?: string): void {
    if (!pin || pin.length !== 6) return;
    if (this.activePinForVillages === pin && this.pinVillages.length > 0) {
      this.autoMatchVillageFromHint(searchQueryHint);
      return;
    }

    this.activePinForVillages = pin;
    this.subs.add(
      this.locationService.lookupPinCode(pin).subscribe(res => {
        this.pinVillages = res?.postOffices || [];
        if (this.pinVillages.length > 0 && !this.pickedAddress) {
          const first = this.pinVillages[0];
          this.pickedAddress = {
            pinCode: pin,
            country: 'INDIA',
            state: first.state || undefined,
            district: first.district || undefined,
            block: first.block || undefined
          };
          // If map pin has not been placed yet (e.g. Nominatim missed a rural PIN), fly to District/State
          if (!this.marker && (first.district || first.state)) {
            this.flyMapByIndiaPostMeta(first.block, first.district, first.state);
          }
          this.errorMsg = '';
        }
        this.autoMatchVillageFromHint(searchQueryHint);
      })
    );
  }

  private async flyMapByIndiaPostMeta(block?: string | null, district?: string | null, state?: string | null): Promise<void> {
    const q = [block, district, state, 'India'].filter(Boolean).join(', ');
    if (!q) return;
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&q=${encodeURIComponent(q)}&limit=1`,
        { headers: { 'Accept-Language': 'en' } }
      );
      const results = await resp.json();
      if (Array.isArray(results) && results.length > 0 && !this.marker) {
        this.movePin(parseFloat(results[0].lat), parseFloat(results[0].lon), 12);
      }
    } catch {}
  }

  private autoMatchVillageFromHint(hint?: string): void {
    if (!hint || this.pinVillages.length === 0) return;
    const lowerHint = hint.toLowerCase();
    const matched = this.pinVillages.find(po => lowerHint.includes((po.name || '').trim().toLowerCase()));
    if (matched) {
      this.villageCtrl.setValue(matched.name.trim());
      if (this.pickedAddress) {
        this.pickedAddress = {
          ...this.pickedAddress,
          cityOrVillage: matched.name.trim(),
          block: matched.block || this.pickedAddress.block,
          district: matched.district || this.pickedAddress.district,
          state: matched.state || this.pickedAddress.state
        };
      }
    }
  }

  private applyPickedState(mapped: MapPickedAddress, searchHint?: string): void {
    this.pickedAddress = mapped;
    this.villageCtrl.setValue(mapped.cityOrVillage || '');
    this.streetCtrl.setValue(mapped.houseStreet || '');
    if (mapped.pinCode && /^\d{6}$/.test(mapped.pinCode)) {
      this.loadVillagesForPin(mapped.pinCode, searchHint);
    }
  }

  private movePin(lat: number, lng: number, zoom?: number): void {
    if (!this.map) return;
    if (zoom) {
      this.map.setView([lat, lng], zoom);
    } else {
      this.map.panTo([lat, lng]);
    }

    if (!this.marker) {
      this.marker = L.marker([lat, lng], { draggable: true, icon: this.pinIcon }).addTo(this.map);
      this.marker.on('dragend', () => {
        const p = this.marker?.getLatLng();
        if (p) this.placePinAndReverse(p.lat, p.lng);
      });
    } else {
      this.marker.setLatLng([lat, lng]);
    }
  }

  private async placePinAndReverse(lat: number, lng: number, zoom?: number): Promise<void> {
    this.movePin(lat, lng, zoom);
    this.loading = true;
    this.errorMsg = '';

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lng}`;
      const resp = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      const data = await resp.json();
      if (data && data.address) {
        const mapped = this.mapNominatimResult(data, lat, lng);
        this.applyPickedState(mapped);
      } else {
        this.errorMsg = 'Could not resolve address at this exact pin. Try clicking a nearby road or selecting a village chip.';
      }
    } catch {
      this.errorMsg = 'Reverse geocoding failed. Please check internet connection.';
    } finally {
      this.loading = false;
    }
  }

  private extractPinFromText(text: string): string | undefined {
    const m = (text || '').match(/\b(\d{6})\b/);
    return m ? m[1] : undefined;
  }

  private mapNominatimResult(item: any, lat: number, lng: number, fallbackPin?: string, rawQuery?: string): MapPickedAddress {
    const a = item?.address || {};
    const pin = ((a.postcode || fallbackPin || '') + '').replace(/\D/g, '').slice(0, 6);
    const state = (a.state || '').trim();
    const district = (a.state_district || a.county || '').replace(/\s+district$/i, '').trim();
    const block = (a.subdistrict || a.county || a.town || '').replace(/\s+district$/i, '').trim();
    let cityOrVillage = (a.village || a.hamlet || a.town || a.city || a.suburb || item?.name || '').trim();

    // If geocoder returned only a PIN or district name, fall back to the first non-numeric token from user's search query
    if ((!cityOrVillage || /^\d{6}$/.test(cityOrVillage) || cityOrVillage.toLowerCase() === district.toLowerCase()) && rawQuery) {
      const firstToken = rawQuery.split(',')[0].trim();
      if (firstToken && !/^\d{6}$/.test(firstToken) && firstToken.toLowerCase() !== district.toLowerCase()) {
        cityOrVillage = firstToken;
      }
    }

    const streetParts = [a.house_number, a.road, a.neighbourhood, a.suburb]
      .map((x: any) => (x || '').trim())
      .filter((x: string, idx: number, arr: string[]) => !!x && arr.indexOf(x) === idx);
    const houseStreet = streetParts.join(', ');

    return {
      pinCode: pin || undefined,
      country: (a.country || 'INDIA').toUpperCase(),
      state: state || undefined,
      district: district || undefined,
      block: block && block.toLowerCase() !== district.toLowerCase() ? block : undefined,
      cityOrVillage: cityOrVillage || undefined,
      houseStreet: houseStreet || undefined,
      fullAddress: (item?.display_name || '').trim() || undefined,
      lat,
      lng
    };
  }

  apply(): void {
    if (!this.pickedAddress) return;
    const finalVillage = (this.villageCtrl.value || '').trim() || this.pickedAddress.cityOrVillage;
    const finalStreet = (this.streetCtrl.value || '').trim() || this.pickedAddress.houseStreet;
    const blockVal = (this.pickedAddress.block || '').trim();
    const distVal = (this.pickedAddress.district || '').trim();
    const stateVal = (this.pickedAddress.state || '').trim();
    const pinVal = (this.pickedAddress.pinCode || '').trim();

    const rawParts = [
      finalStreet,
      finalVillage,
      blockVal && blockVal.toLowerCase() !== (finalVillage || '').toLowerCase() ? blockVal : '',
      distVal && distVal.toLowerCase() !== (finalVillage || '').toLowerCase() ? distVal : '',
      stateVal,
      pinVal ? `PIN - ${pinVal}` : ''
    ];

    const seen = new Set<string>();
    const cleanParts: string[] = [];
    for (const part of rawParts) {
      const p = (part || '').trim();
      if (!p) continue;
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        cleanParts.push(p);
      }
    }

    const formattedFullAddress = cleanParts.length > 0
      ? cleanParts.join(', ')
      : (this.pickedAddress.fullAddress || '');

    this.dialogRef.close({
      ...this.pickedAddress,
      cityOrVillage: finalVillage || undefined,
      houseStreet: finalStreet || undefined,
      fullAddress: formattedFullAddress || undefined
    });
  }

  close(): void {
    this.dialogRef.close(null);
  }
}
