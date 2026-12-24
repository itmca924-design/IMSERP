import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { TransportRouteDto, TransportRouteStopDto, TransportService } from '../../core/services/transport.service';
import { QuickAddTransportStopDialogComponent } from './quick-add-transport-stop-dialog.component';

export interface BulkTransportDialogData {
  classes?: SchoolClassDto[];
  initialClassId?: string;
  initialSectionId?: string;
}

export interface BulkTransportSibling {
  studentId: string;
  studentName: string;
  className?: string | null;
  sectionName?: string | null;
  rollNumber?: string | null;
  isTransportMapped: boolean;
  routeId?: string | null;
  stopId?: string | null;
  stopName?: string | null;
  pickupDropType: string;
  monthlyFare: number;
}

export interface BulkTransportRosterItem {
  studentId: string;
  rollNumber: string;
  admissionNumber?: string | null;
  studentName: string;
  parentName: string;
  parentWhatsAppPhone: string;
  classId?: string | null;
  className?: string | null;
  sectionId?: string | null;
  sectionName?: string | null;
  isTransportStudent: boolean;
  transportAllocationId?: string | null;
  routeId?: string | null;
  routeCode?: string | null;
  routeName?: string | null;
  stopId?: string | null;
  stopName?: string | null;
  pickupDropType: string;
  monthlyFare: number;
  stopDefaultFare: number;
  siblings?: BulkTransportSibling[];
}

@Component({
  selector: 'app-bulk-transport-mapping-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatSlideToggleModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="bulk-transport-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>directions_bus</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Class-Wise Bulk Transport Mapping</h2>
            <p class="subtitle">
              Map students to bus routes, stops &amp; custom monthly fares in one fast grid — already mapped students remain pre-populated.
            </p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="dialogRef.close(hasSavedChanges)" matTooltip="Close" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Loader -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="dialog-loader"></mat-progress-bar>
      }

      <div class="dialog-body">
        <!-- Reactive Filter & Quick Apply Bar -->
        <form [formGroup]="filterForm" class="controls-card">
          <div class="filters-grid" [class.filters-3col]="routes.length <= 1">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Academic Class</mat-label>
              <mat-select formControlName="classId">
                <mat-option value="">All Classes</mat-option>
                @for (c of classes; track c.id) {
                  <mat-option [value]="c.id">{{ c.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Section</mat-label>
              <mat-select formControlName="sectionId">
                <mat-option value="">All Sections</mat-option>
                @for (s of availableSections; track s.id) {
                  <mat-option [value]="s.id">{{ formatSectionLabel(s.name) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            @if (routes.length > 1) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Default Route (Quick Fill)</mat-label>
                <mat-select formControlName="defaultRouteId">
                  <mat-option value="">-- Select Quick Route --</mat-option>
                  @for (r of routes; track r.id) {
                    <mat-option [value]="r.id">{{ r.routeCode }} — {{ r.routeName }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
              <mat-label>Search Student, Father Name, Roll, Stop...</mat-label>
              <input matInput formControlName="searchTerm" placeholder="Type name, father, roll..." />
              @if (filterForm.get('searchTerm')?.value) {
                <button type="button" matSuffix mat-icon-button (click)="filterForm.patchValue({ searchTerm: '' })">
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>
          </div>

          <div class="view-mode-bar">
            <div class="view-pills">
              <button
                type="button"
                class="view-pill all-pill"
                [class.active]="filterForm.value.mappingFilter === 'all'"
                (click)="setMappingFilter('all')">
                <span>All Students</span>
                <span class="vp-count">{{ totalCount }}</span>
              </button>
              <button
                type="button"
                class="view-pill unmapped-pill"
                [class.active]="filterForm.value.mappingFilter === 'unmapped'"
                (click)="setMappingFilter('unmapped')">
                <span>Unmapped Only</span>
                <span class="vp-count">{{ unmappedCount }}</span>
              </button>
              <button
                type="button"
                class="view-pill mapped-pill"
                [class.active]="filterForm.value.mappingFilter === 'mapped'"
                (click)="setMappingFilter('mapped')">
                <span>Already Mapped</span>
                <span class="vp-count">{{ mappedCount }}</span>
              </button>
              <button
                type="button"
                class="view-pill siblings-pill"
                [class.active]="filterForm.value.mappingFilter === 'siblings'"
                (click)="setMappingFilter('siblings')"
                [matTooltip]="siblingCount + ' student(s) in this class have siblings in school'">
                <mat-icon class="vp-sib-ic">family_restroom</mat-icon>
                <span>Siblings</span>
                <span class="vp-count">{{ siblingCount }}</span>
              </button>
            </div>

            <div class="quick-tools">
              <mat-slide-toggle
                [checked]="filterForm.value.mappingFilter !== 'unmapped'"
                (change)="onShowMappedToggle($event.checked)"
                color="primary">
                Show Already Mapped
              </mat-slide-toggle>

              @if (routes.length > 1 && filterForm.value.defaultRouteId) {
                <button type="button" color="primary" class="action-btn apply-route-btn" (click)="applyDefaultRouteToBlankRows()" matButton="filled">
                  <mat-icon>bolt</mat-icon>
                  <span>Apply Route to Unmapped Rows</span>
                </button>
              }
            </div>
          </div>
        </form>

        <!-- Editable Bulk Mapping Grid -->
        <div class="table-responsive grid-scroll">
          @if (!loading && visibleRowCount === 0) {
            <div class="empty-grid">
              <mat-icon>directions_bus_filled</mat-icon>
              <strong>No Students Found</strong>
              <p>Select another class, adjust filters, or toggle "Show Already Mapped" above.</p>
            </div>
          }

          @if (rowGroups.length > 0) {
            <form [formGroup]="gridForm" [style.display]="visibleRowCount > 0 ? '' : 'none'">
              <table class="mapping-table" formArrayName="rows">
                <thead>
                  <tr>
                    <th class="col-check">
                      <mat-checkbox
                        [checked]="areAllVisibleSelected"
                        [indeterminate]="isSomeVisibleSelected"
                        (change)="toggleSelectAll($event.checked)"
                        color="primary"
                        matTooltip="Select / Deselect all visible rows">
                      </mat-checkbox>
                    </th>
                    <th class="col-roll">Roll / Sec</th>
                    <th class="col-student">Student &amp; Father / Guardian</th>
                    <th class="col-route">Transport Route</th>
                    <th class="col-stop">Pickup / Drop Stop</th>
                    <th class="col-fare">Monthly Fare (₹)</th>
                    <th class="col-type">Pickup / Drop</th>
                    <th class="col-status">Status / Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (rowGroup of rowGroups; track rowGroup.value.studentId; let idx = $index) {
                    <tr
                      [formGroupName]="idx"
                      [style.display]="isRowVisible(rowGroup) ? '' : 'none'"
                      [class.row-selected]="rowGroup.value.selected"
                      [class.row-mapped]="rowGroup.value.originallyMapped && rowGroup.value.enableTransport"
                      [class.row-unmap]="!rowGroup.value.enableTransport">
                      <td class="col-check">
                        <mat-checkbox formControlName="selected" color="primary"></mat-checkbox>
                      </td>

                      <td class="col-roll">
                        <div class="roll-box">
                          <strong>
                            @if (rowGroup.value.rollNumber) {
                              @for (p of highlightParts(rowGroup.value.rollNumber); track $index) {
                                @if (p.match) { <mark class="search-hl">{{ p.text }}</mark> } @else { {{ p.text }} }
                              }
                            } @else { — }
                          </strong>
                          @if (rowGroup.value.className) {
                            <small>{{ rowGroup.value.className }}{{ rowGroup.value.sectionName ? '-' + formatCompactSection(rowGroup.value.sectionName) : '' }}</small>
                          }
                        </div>
                      </td>

                      <td class="col-student">
                        <div class="student-cell">
                          <strong>
                            @for (p of highlightParts(rowGroup.value.studentName); track $index) {
                              @if (p.match) { <mark class="search-hl">{{ p.text }}</mark> } @else { {{ p.text }} }
                            }
                          </strong>
                          <span class="father-line">
                            @if (rowGroup.value.parentName) {
                              @for (p of highlightParts(rowGroup.value.parentName); track $index) {
                                @if (p.match) { <mark class="search-hl">{{ p.text }}</mark> } @else { {{ p.text }} }
                              }
                            } @else { — }
                            @if (rowGroup.value.parentWhatsAppPhone) {
                              <small> · @for (p of highlightParts(rowGroup.value.parentWhatsAppPhone); track $index) {
                                @if (p.match) { <mark class="search-hl">{{ p.text }}</mark> } @else { {{ p.text }} }
                              }</small>
                            }
                          </span>
                          @if (rowGroup.value.siblings?.length > 0) {
                            <div class="row-sib-wrap">
                              <button
                                type="button"
                                class="row-sib-pill"
                                (click)="filterByFamilySibling(rowGroup)"
                                [matTooltip]="getSiblingTooltip(rowGroup)">
                                <span>👨‍👩‍👧‍👦</span>
                                @if (rowGroup.value.siblings.length === 1) {
                                  <span>
                                    <strong>{{ rowGroup.value.siblings[0].studentName }}</strong>@if (rowGroup.value.siblings[0].className) { ({{ rowGroup.value.siblings[0].className }}@if (rowGroup.value.siblings[0].isTransportMapped && rowGroup.value.siblings[0].stopName) { · {{ rowGroup.value.siblings[0].stopName }} ₹{{ rowGroup.value.siblings[0].monthlyFare | number:'1.0-0' }}}) } @else { ) }
                                  </span>
                                } @else {
                                  <span><strong>{{ rowGroup.value.siblings.length }} Siblings</strong> · View</span>
                                }
                              </button>
                              @if (!rowGroup.value.stopId && getMappedSibling(rowGroup); as mappedSib) {
                                <button
                                  type="button"
                                  class="copy-sib-btn"
                                  (click)="copySiblingTransport(idx, mappedSib)"
                                  [matTooltip]="'Copy stop from ' + mappedSib.studentName + ' (' + mappedSib.stopName + ' ₹' + mappedSib.monthlyFare + ')'">
                                  ⚡ Copy {{ mappedSib.stopName }} (₹{{ mappedSib.monthlyFare | number:'1.0-0' }})
                                </button>
                              }
                            </div>
                          }
                        </div>
                      </td>

                      <td class="col-route">
                        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="cell-field">
                          <mat-select formControlName="routeId" (selectionChange)="onRowRouteChange(idx, $event.value)" placeholder="Select Route">
                            <mat-option value="">-- Select Route --</mat-option>
                            @for (r of routes; track r.id) {
                              <mat-option [value]="r.id">{{ r.routeCode }} — {{ r.routeName }}</mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      </td>

                      <td class="col-stop">
                        <div class="stop-cell-wrap">
                          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="cell-field stop-field">
                            <mat-select
                              formControlName="stopId"
                              (selectionChange)="onRowStopChange(idx, $event.value)"
                              (openedChange)="onRowStopDropdownToggle($event, rowStopInput, rowGroup.value.routeId)"
                              placeholder="Select Stop">
                              <div class="stop-search-box" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                                <mat-icon>search</mat-icon>
                                <input
                                  #rowStopInput
                                  type="text"
                                  class="stop-search-input"
                                  [formControl]="stopSearchControl"
                                  placeholder="Search village / stop..."
                                  autocomplete="off"
                                  (keydown)="$event.stopPropagation()" />
                              </div>
                              <mat-option value="">-- Select Stop --</mat-option>
                              @for (st of getStopsForRoute(rowGroup.value.routeId); track st.id) {
                                <mat-option [value]="st.id" [style.display]="isStopMatch(st) ? '' : 'none'">
                                  {{ st.stopName }} (₹{{ st.monthlyFare | number:'1.0-0' }})
                                </mat-option>
                              }
                            </mat-select>
                          </mat-form-field>

                          <button
                            type="button"
                            class="quick-add-stop-btn"
                            [disabled]="!rowGroup.value.routeId"
                            (click)="openQuickAddStopForRow(idx)"
                            matTooltip="Quick Add New Stop on this Route"
                            mat-icon-button>
                            <mat-icon>add_location_alt</mat-icon>
                          </button>
                        </div>
                      </td>

                      <td class="col-fare">
                        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="cell-field fare-field">
                          <span matTextPrefix class="rs-prefix">₹&nbsp;</span>
                          <input
                            matInput
                            type="number"
                            min="0"
                            formControlName="monthlyFare"
                            (input)="onRowEdited(idx)"
                            placeholder="0" />
                        </mat-form-field>
                      </td>

                      <td class="col-type">
                        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="cell-field">
                          <mat-select formControlName="pickupDropType" (selectionChange)="onRowPickupDropTypeChange(idx)">
                            <mat-option value="Both">Both</mat-option>
                            <mat-option value="PickupOnly">Pickup Only</mat-option>
                            <mat-option value="DropOnly">Drop Only</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </td>

                      <td class="col-status">
                        <div class="status-actions-box">
                          @if (!rowGroup.value.enableTransport) {
                            <span class="badge-pill remove-pill">REMOVE</span>
                            <button type="button" class="mini-undo-btn" (click)="undoUnmapRow(idx)" matTooltip="Keep Transport Mapped">Undo</button>
                          } @else if (rowGroup.value.originallyMapped) {
                            <span class="badge-pill mapped-pill">MAPPED</span>
                            <button
                              type="button"
                              class="mini-unmap-btn"
                              (click)="markRowForUnmap(idx)"
                              matTooltip="Mark for removal / unmap transport"
                              mat-icon-button>
                              <mat-icon>link_off</mat-icon>
                            </button>
                          } @else if (rowGroup.value.selected && rowGroup.value.routeId && rowGroup.value.stopId) {
                            <span class="badge-pill ready-pill">READY</span>
                          } @else {
                            <span class="badge-pill pending-pill">UNMAPPED</span>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </form>
          }
        </div>
      </div>

      <!-- Footer Summary & Save Bar -->
      <div class="dialog-footer">
        <div class="footer-stats">
          <span class="stat-chip selected-chip">
            <mat-icon>check_box</mat-icon>
            Checked to Update: <strong>{{ selectedCount }}</strong>
          </span>
          <span class="stat-chip mapped-chip">Already Mapped: <strong>{{ mappedCount }}</strong></span>
          <span class="stat-chip unmapped-chip">Unmapped Left: <strong>{{ unmappedCount }}</strong></span>
        </div>

        <div class="footer-btns">
          <button type="button" class="action-btn close-action-btn" (click)="dialogRef.close(hasSavedChanges)" [disabled]="loading" matButton="filled">
            Close
          </button>
          <button
            type="button"
            color="primary"
            class="action-btn save-action-btn"
            (click)="saveBulkMappings()"
            [disabled]="loading || selectedCount === 0"
            matButton="filled">
            <mat-icon>save</mat-icon>
            <span>Save Selected Mappings ({{ selectedCount }})</span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .bulk-transport-shell {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      max-height: 92vh;
      position: relative;
    }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-shrink: 0;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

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

    .header-titles {
      min-width: 0;
      h2 {
        margin: 0;
        font-size: 1.08rem;
        font-weight: 700;
        color: #1e3a8a;
      }
      .subtitle {
        margin: 2px 0 0;
        font-size: 0.78rem;
        color: #3b82f6;
      }
    }

    .close-btn {
      color: #64748b;
      &:hover { color: #1e293b; }
    }

    .dialog-loader {
      position: absolute;
      top: 70px;
      left: 0;
      right: 0;
      z-index: 10;
    }

    .dialog-body {
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow: hidden;
      flex: 1;
      min-height: 0;
    }

    .controls-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex-shrink: 0;
    }

    .filters-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      &.filters-3col {
        grid-template-columns: 1fr 1fr 1.5fr;
      }
    }

    .view-mode-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
    }

    .view-pills {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }

    .view-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;

      .vp-count {
        background: #f1f5f9;
        color: #1e293b;
        padding: 1px 7px;
        border-radius: 999px;
        font-size: 0.71rem;
        font-weight: 800;
      }

      &.all-pill.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
        .vp-count { background: #ffffff; color: #1e40af; }
      }
      &.unmapped-pill.active {
        background: #d97706;
        border-color: #d97706;
        color: #ffffff;
        .vp-count { background: #ffffff; color: #92400e; }
      }
      &.mapped-pill.active {
        background: #059669;
        border-color: #059669;
        color: #ffffff;
        .vp-count { background: #ffffff; color: #065f46; }
      }
      &.siblings-pill {
        border-color: #fbcfe8;
        color: #9d174d;
        background: #fdf2f8;
        .vp-sib-ic { font-size: 15px; width: 15px; height: 15px; color: #db2777; }
        .vp-count { background: #fce7f3; color: #9d174d; }
        &.active {
          background: #db2777;
          border-color: #db2777;
          color: #ffffff;
          .vp-sib-ic { color: #ffffff; }
          .vp-count { background: #ffffff; color: #9d174d; }
        }
      }
    }

    .row-sib-wrap {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 3px;
    }

    .row-sib-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 1px 7px;
      border-radius: 999px;
      border: 1px solid #fbcfe8;
      background: #fdf2f8;
      color: #9d174d;
      font-size: 0.69rem;
      font-weight: 600;
      cursor: pointer;
      max-width: 100%;
      &:hover { background: #fce7f3; border-color: #f472b6; }
    }

    .copy-sib-btn {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      border: 1px solid #93c5fd;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 0.68rem;
      font-weight: 700;
      cursor: pointer;
      &:hover { background: #dbeafe; }
    }

    .quick-tools {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }

    .table-responsive.grid-scroll {
      overflow: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      flex: 1;
      min-height: 280px;
    }

    .empty-grid {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 48px 20px;
      text-align: center;
      color: #64748b;
      mat-icon { font-size: 40px; width: 40px; height: 40px; color: #94a3b8; margin-bottom: 8px; }
      strong { color: #0f172a; font-size: 0.96rem; margin-bottom: 4px; }
      p { margin: 0; font-size: 0.8rem; }
    }

    .mapping-table {
      width: 100%;
      min-width: 880px;
      border-collapse: collapse;

      thead th {
        position: sticky;
        top: 0;
        z-index: 4;
        background: #1e3a8a;
        color: #ffffff;
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        text-align: left;
        padding: 8px 6px;
        border-bottom: 2px solid #1e40af;
        white-space: nowrap;
      }

      tbody td {
        padding: 5px 6px;
        border-bottom: 1px solid #e2e8f0;
        vertical-align: middle;
        font-size: 0.8rem;
      }

      tbody tr {
        transition: background 0.12s ease;
        &:nth-child(even) { background: #fafcff; }
        &.row-mapped { background: #f0fdf4; }
        &.row-selected { background: #eff6ff; }
        &.row-unmap { background: #fef2f2; opacity: 0.85; }
        &:hover { background: #f1f5f9; }
      }
    }

    .col-check { width: 36px; text-align: center !important; }
    .col-roll { width: 68px; }
    .col-student { min-width: 170px; }
    .col-route { min-width: 152px; }
    .col-stop { min-width: 198px; }
    .col-fare { width: 96px; }
    .col-type { width: 104px; }
    .col-status { width: 102px; }

    .search-hl {
      background: #fef08a;
      color: #713f12;
      padding: 0 2px;
      border-radius: 3px;
      font-weight: 800;
      box-shadow: inset 0 -1px 0 #eab308;
    }

    .roll-box {
      display: flex;
      flex-direction: column;
      strong { color: #0f172a; font-size: 0.86rem; }
      small { color: #64748b; font-size: 0.7rem; font-weight: 600; }
    }

    .student-cell {
      display: flex;
      flex-direction: column;
      strong { color: #0f172a; font-size: 0.84rem; }
      .father-line {
        color: #475569;
        font-size: 0.75rem;
        small { color: #64748b; }
      }
    }

    .cell-field {
      width: 100%;
      ::ng-deep .mat-mdc-text-field-wrapper {
        background: #ffffff;
        min-height: 38px;
      }
      ::ng-deep .mat-mdc-form-field-infix {
        padding-top: 7px !important;
        padding-bottom: 7px !important;
        min-height: 38px !important;
      }
    }

    .stop-cell-wrap {
      display: flex;
      align-items: center;
      gap: 4px;
      .stop-field { flex: 1; min-width: 0; }
    }

    .quick-add-stop-btn {
      color: #2563eb;
      width: 32px !important;
      height: 32px !important;
      padding: 4px !important;
      flex-shrink: 0;
    }

    .stop-search-box {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      position: sticky;
      top: 0;
      z-index: 3;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #64748b; }
      .stop-search-input {
        border: none;
        outline: none;
        background: transparent;
        width: 100%;
        font-size: 0.82rem;
        color: #0f172a;
      }
    }

    .rs-prefix {
      font-weight: 700;
      color: #1e3a8a;
    }

    .status-actions-box {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .badge-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 800;
      white-space: nowrap;

      &.mapped-pill { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
      &.ready-pill { background: #dbeafe; color: #1e40af; border: 1px solid #93c5fd; }
      &.pending-pill { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
      &.remove-pill { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    }

    .mini-unmap-btn {
      width: 28px !important;
      height: 28px !important;
      padding: 2px !important;
      color: #dc2626 !important;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    .mini-undo-btn {
      border: 1px solid #94a3b8;
      background: #ffffff;
      color: #334155;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 700;
      padding: 2px 8px;
      cursor: pointer;
    }

    .dialog-footer {
      padding: 12px 18px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      flex-shrink: 0;
    }

    .footer-stats {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .stat-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 600;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }

      &.selected-chip { background: #eff6ff; border-color: #93c5fd; color: #1e40af; }
      &.mapped-chip { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
      &.unmapped-chip { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    }

    .footer-btns {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      display: inline-flex !important;
      align-items: center;
      gap: 6px;
    }

    .close-action-btn {
      background: #e2e8f0 !important;
      color: #334155 !important;
    }

    .apply-route-btn {
      background: #2563eb !important;
      color: #ffffff !important;
    }

    @media (max-width: 960px) {
      .filters-grid,
      .filters-grid.filters-3col {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 600px) {
      .filters-grid,
      .filters-grid.filters-3col {
        grid-template-columns: minmax(0, 1fr);
      }
      .footer-btns {
        width: 100%;
        .action-btn { flex: 1; justify-content: center; }
      }
    }
  `]
})
export class BulkTransportMappingDialogComponent implements OnInit, OnDestroy {
  private subs = new Subscription();

  classes: SchoolClassDto[] = [];
  availableSections: SchoolSectionDto[] = [];
  routes: TransportRouteDto[] = [];
  stopsByRouteId = new Map<string, TransportRouteStopDto[]>();

  loading = false;
  hasSavedChanges = false;
  totalCount = 0;
  mappedCount = 0;
  unmappedCount = 0;
  siblingCount = 0;

  filterForm: FormGroup;
  gridForm: FormGroup;
  stopSearchControl = new FormControl<string>('', { nonNullable: true });

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private transportService: TransportService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<BulkTransportMappingDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: BulkTransportDialogData
  ) {
    this.classes = data?.classes || [];
    const initialClassId = data?.initialClassId || (this.classes[0]?.id || '');

    this.filterForm = this.fb.group({
      classId: new FormControl<string>(initialClassId),
      sectionId: new FormControl<string>(data?.initialSectionId || ''),
      mappingFilter: new FormControl<'all' | 'unmapped' | 'mapped' | 'siblings'>('all'),
      searchTerm: new FormControl<string>(''),
      defaultRouteId: new FormControl<string>('')
    });

    this.gridForm = this.fb.group({
      rows: this.fb.array([])
    });

    this.syncSections(initialClassId);
  }

  get rowsArray(): FormArray {
    return this.gridForm.get('rows') as FormArray;
  }

  get rowGroups(): FormGroup[] {
    return this.rowsArray.controls as FormGroup[];
  }

  get visibleRowGroups(): FormGroup[] {
    return this.rowGroups.filter(g => this.isRowVisible(g));
  }

  get visibleRowCount(): number {
    return this.visibleRowGroups.length;
  }

  get selectedCount(): number {
    return this.rowGroups.filter(g => !!g.value.selected).length;
  }

  get areAllVisibleSelected(): boolean {
    const visible = this.visibleRowGroups;
    return visible.length > 0 && visible.every(g => !!g.value.selected);
  }

  get isSomeVisibleSelected(): boolean {
    const visible = this.visibleRowGroups;
    const sel = visible.filter(g => !!g.value.selected).length;
    return sel > 0 && sel < visible.length;
  }

  isRowVisible(rowGroup: FormGroup): boolean {
    const v = rowGroup.value;
    const mode = this.filterForm.value.mappingFilter || 'all';
    if (mode === 'unmapped' && v.originallyMapped) return false;
    if (mode === 'mapped' && !v.originallyMapped) return false;
    if (mode === 'siblings' && (!v.siblings || v.siblings.length === 0)) return false;

    const term = String(this.filterForm.value.searchTerm || '').trim().toLowerCase();
    if (!term) return true;

    const stopObj = v.routeId && v.stopId
      ? this.getStopsForRoute(v.routeId).find(s => (s.id || '').toLowerCase() === (v.stopId || '').toLowerCase())
      : null;

    const sibNames = (v.siblings || []).map((sb: BulkTransportSibling) => `${sb.studentName} ${sb.className || ''} ${sb.stopName || ''}`).join(' ');
    const hay = `${v.studentName || ''} ${v.parentName || ''} ${v.parentWhatsAppPhone || ''} ${v.rollNumber || ''} ${v.className || ''} ${v.sectionName || ''} ${stopObj?.stopName || ''} ${sibNames}`.toLowerCase();
    return hay.includes(term);
  }

  getSiblingTooltip(rowGroup: FormGroup): string {
    const sibs: BulkTransportSibling[] = rowGroup.value.siblings || [];
    return sibs.map(s => {
      const cls = s.className ? ` (${s.className})` : '';
      const tr = s.isTransportMapped && s.stopName ? ` — ${s.stopName} ₹${Math.round(s.monthlyFare || 0)}` : ' — No Transport';
      return `${s.studentName}${cls}${tr}`;
    }).join(' | ') + ' — Click to filter by family';
  }

  getMappedSibling(rowGroup: FormGroup): BulkTransportSibling | null {
    const sibs: BulkTransportSibling[] = rowGroup.value.siblings || [];
    return sibs.find(s => s.isTransportMapped && s.routeId && s.stopId) || null;
  }

  filterByFamilySibling(rowGroup: FormGroup): void {
    const digits = String(rowGroup.value.parentWhatsAppPhone || '').replace(/\D/g, '');
    const p10 = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    const query = p10.length >= 10 ? p10 : (rowGroup.value.siblings?.[0]?.studentName || rowGroup.value.parentName || '');
    if (query) {
      this.filterForm.patchValue({ mappingFilter: 'all', searchTerm: query });
    }
  }

  copySiblingTransport(index: number, sib: BulkTransportSibling): void {
    if (!sib.routeId || !sib.stopId) return;
    const row = this.rowsArray.at(index) as FormGroup;
    row.patchValue({
      routeId: sib.routeId,
      stopId: sib.stopId,
      monthlyFare: Number(sib.monthlyFare || 0),
      pickupDropType: sib.pickupDropType || 'Both',
      enableTransport: true,
      selected: true
    });
    if (!this.stopsByRouteId.has(sib.routeId.toLowerCase())) {
      this.transportService.getStops(sib.routeId).subscribe(stops => {
        this.stopsByRouteId.set(sib.routeId!.toLowerCase(), (stops || []).filter(s => s.isActive));
        this.cdr.markForCheck();
      });
    }
    this.cdr.markForCheck();
  }

  highlightParts(value: any): { text: string; match: boolean }[] {
    const raw = String(value ?? '');
    if (!raw) return [];
    const term = String(this.filterForm.value.searchTerm || '').trim();
    if (!term) return [{ text: raw, match: false }];

    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const segments = raw.split(regex);
    const termLower = term.toLowerCase();

    return segments
      .filter(s => s.length > 0)
      .map(s => ({ text: s, match: s.toLowerCase() === termLower }));
  }

  ngOnInit(): void {
    this.loadRoutesAndStops();

    this.subs.add(
      this.filterForm.get('classId')!.valueChanges.subscribe((cid) => {
        this.syncSections(cid || '');
        this.filterForm.patchValue({ sectionId: '' }, { emitEvent: false });
        this.loadRoster();
      })
    );

    this.subs.add(
      this.filterForm.get('sectionId')!.valueChanges.subscribe(() => this.loadRoster())
    );

    this.subs.add(
      this.filterForm.get('mappingFilter')!.valueChanges.subscribe(() => this.cdr.markForCheck())
    );

    this.subs.add(
      this.filterForm.get('searchTerm')!.valueChanges
        .pipe(debounceTime(120), distinctUntilChanged())
        .subscribe(() => this.cdr.markForCheck())
    );

    this.loadRoster();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  private loadRoutesAndStops(): void {
    this.transportService.getRoutes(true).subscribe({
      next: (routes) => {
        this.routes = (routes || []).filter(r => r.isActive);
        this.stopsByRouteId.clear();
        for (const r of this.routes) {
          const activeStops = (r.stops || []).filter(s => s.isActive);
          this.stopsByRouteId.set(r.id.toLowerCase(), activeStops);
        }
        if (this.routes.length === 1 && !this.filterForm.value.defaultRouteId) {
          const onlyRouteId = this.routes[0].id;
          this.filterForm.patchValue({ defaultRouteId: onlyRouteId }, { emitEvent: false });
          for (const row of this.rowGroups) {
            if (!row.value.routeId && !row.value.originallyMapped) {
              row.patchValue({ routeId: onlyRouteId }, { emitEvent: false });
            }
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  private syncSections(classId: string): void {
    if (!classId) {
      this.availableSections = [];
      return;
    }
    const cls = this.classes.find(c => (c.id || '').toLowerCase() === classId.toLowerCase());
    this.availableSections = cls?.sections || [];
  }

  formatSectionLabel(name: string): string {
    const clean = (name || '').trim();
    if (!clean) return '—';
    return /^section\s+/i.test(clean) ? clean : `Section ${clean}`;
  }

  formatCompactSection(name: string): string {
    return (name || '').trim().replace(/^section\s+/i, '');
  }

  setMappingFilter(mode: 'all' | 'unmapped' | 'mapped' | 'siblings'): void {
    this.filterForm.patchValue({ mappingFilter: mode });
  }

  onShowMappedToggle(checked: boolean): void {
    this.setMappingFilter(checked ? 'all' : 'unmapped');
  }

  loadRoster(): void {
    const v = this.filterForm.getRawValue();
    let params = new HttpParams().set('mappingFilter', 'all');
    if (v.classId) params = params.set('classId', v.classId);
    if (v.sectionId) params = params.set('sectionId', v.sectionId);

    this.loading = true;
    this.cdr.markForCheck();

    this.http.get<any>(`${environment.apiUrl}/students/bulk-transport-roster`, { params }).subscribe({
      next: (res) => {
        this.loading = false;
        this.totalCount = res?.totalCount ?? 0;
        this.mappedCount = res?.mappedCount ?? 0;
        this.unmappedCount = res?.unmappedCount ?? 0;
        this.siblingCount = res?.siblingCount ?? 0;

        const items: BulkTransportRosterItem[] = res?.items || [];
        const defaultRouteId = this.filterForm.value.defaultRouteId || '';

        const groups = items.map(item => this.fb.group({
          selected: new FormControl<boolean>(false),
          studentId: new FormControl<string>(item.studentId),
          rollNumber: new FormControl<string>(item.rollNumber),
          studentName: new FormControl<string>(item.studentName),
          parentName: new FormControl<string>(item.parentName),
          parentWhatsAppPhone: new FormControl<string>(item.parentWhatsAppPhone),
          className: new FormControl<string>(item.className || ''),
          sectionName: new FormControl<string>(item.sectionName || ''),
          originallyMapped: new FormControl<boolean>(!!item.isTransportStudent),
          enableTransport: new FormControl<boolean>(true),
          routeId: new FormControl<string>(item.routeId || (!item.isTransportStudent ? defaultRouteId : '')),
          stopId: new FormControl<string>(item.stopId || ''),
          monthlyFare: new FormControl<number>(item.monthlyFare || 0),
          pickupDropType: new FormControl<string>(item.pickupDropType || 'Both'),
          siblings: new FormControl<BulkTransportSibling[]>(item.siblings || [])
        }));

        this.gridForm.setControl('rows', this.fb.array(groups));
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.gridForm.setControl('rows', this.fb.array([]));
        this.cdr.markForCheck();
        this.confirmDialog.alert('Load Failed', err?.error?.message || 'Unable to load students roster.', 'danger');
      }
    });
  }

  getStopsForRoute(routeId: string): TransportRouteStopDto[] {
    if (!routeId) return [];
    const cached = this.stopsByRouteId.get(routeId.toLowerCase());
    if (cached) return cached;
    return [];
  }

  onRowStopDropdownToggle(opened: boolean, inputEl?: HTMLInputElement, routeId?: string): void {
    if (opened) {
      this.stopSearchControl.setValue('', { emitEvent: false });
      if (routeId && (!this.stopsByRouteId.has(routeId.toLowerCase()) || (this.stopsByRouteId.get(routeId.toLowerCase())?.length ?? 0) === 0)) {
        this.transportService.getStops(routeId).subscribe(stops => {
          this.stopsByRouteId.set(routeId.toLowerCase(), (stops || []).filter(s => s.isActive));
          this.cdr.markForCheck();
        });
      }
      setTimeout(() => inputEl?.focus(), 60);
    } else {
      this.stopSearchControl.setValue('', { emitEvent: false });
    }
  }

  isStopMatch(stop: TransportRouteStopDto): boolean {
    const q = (this.stopSearchControl.value || '').trim().toLowerCase();
    if (!q) return true;
    const text = `${stop.stopName || ''} ${stop.monthlyFare ?? ''}`.toLowerCase();
    return text.includes(q);
  }

  onRowRouteChange(index: number, routeId: string): void {
    const row = this.rowsArray.at(index) as FormGroup;
    row.patchValue({
      stopId: '',
      monthlyFare: 0,
      enableTransport: true,
      selected: !!routeId
    });
    if (routeId && !this.stopsByRouteId.has(routeId.toLowerCase())) {
      this.transportService.getStops(routeId).subscribe(stops => {
        this.stopsByRouteId.set(routeId.toLowerCase(), (stops || []).filter(s => s.isActive));
        this.cdr.markForCheck();
      });
    }
  }

  onRowStopChange(index: number, stopId: string): void {
    const row = this.rowsArray.at(index) as FormGroup;
    const routeId = row.value.routeId || '';
    const stops = this.getStopsForRoute(routeId);
    const matched = stops.find(s => (s.id || '').toLowerCase() === (stopId || '').toLowerCase());

    if (matched) {
      row.patchValue({
        monthlyFare: Number(matched.monthlyFare ?? 0),
        enableTransport: true,
        selected: true
      });
    } else {
      row.patchValue({
        monthlyFare: 0,
        selected: false
      });
    }
    this.cdr.markForCheck();
  }

  onRowPickupDropTypeChange(index: number): void {
    const row = this.rowsArray.at(index) as FormGroup;
    const currentFare = Number(row.value.monthlyFare || 0);
    if (currentFare <= 0 && row.value.routeId && row.value.stopId) {
      const stops = this.getStopsForRoute(row.value.routeId);
      const matched = stops.find(s => (s.id || '').toLowerCase() === (row.value.stopId || '').toLowerCase());
      if (matched) {
        row.patchValue({ monthlyFare: Number(matched.monthlyFare ?? 0) });
      }
    }
    this.onRowEdited(index);
    this.cdr.markForCheck();
  }

  onRowEdited(index: number): void {
    const row = this.rowsArray.at(index) as FormGroup;
    if (row.value.routeId && row.value.stopId) {
      row.patchValue({ selected: true, enableTransport: true }, { emitEvent: false });
    }
  }

  applyDefaultRouteToBlankRows(): void {
    const routeId = this.filterForm.value.defaultRouteId;
    if (!routeId) return;
    let updated = 0;
    for (const row of this.visibleRowGroups) {
      if (!row.value.routeId) {
        row.patchValue({ routeId }, { emitEvent: false });
        updated++;
      }
    }
    this.cdr.markForCheck();
    if (updated === 0) {
      this.confirmDialog.alert('Already Filled', 'All visible rows already have a route selected.', 'info');
    }
  }

  toggleSelectAll(checked: boolean): void {
    for (const row of this.visibleRowGroups) {
      row.patchValue({ selected: checked }, { emitEvent: false });
    }
    this.cdr.markForCheck();
  }

  markRowForUnmap(index: number): void {
    const row = this.rowsArray.at(index) as FormGroup;
    row.patchValue({
      enableTransport: false,
      selected: true
    });
  }

  undoUnmapRow(index: number): void {
    const row = this.rowsArray.at(index) as FormGroup;
    row.patchValue({
      enableTransport: true,
      selected: false
    });
  }

  openQuickAddStopForRow(index: number): void {
    const row = this.rowsArray.at(index) as FormGroup;
    const routeId = row.value.routeId;
    if (!routeId) return;

    const route = this.routes.find(r => r.id === routeId);
    const routeLabel = route ? `${route.routeCode} — ${route.routeName}` : 'Selected Route';
    const currentStops = this.getStopsForRoute(routeId);

    const ref = this.dialog.open(QuickAddTransportStopDialogComponent, {
      width: '520px',
      maxWidth: '95vw',
      data: { routeId, routeLabel, nextOrder: currentStops.length + 1 }
    });

    ref.afterClosed().subscribe((createdStop: TransportRouteStopDto | undefined) => {
      if (!createdStop) return;
      const updatedStops = [...currentStops, createdStop];
      this.stopsByRouteId.set(routeId.toLowerCase(), updatedStops);
      if (route) {
        route.stops = [...(route.stops || []), createdStop];
      }
      row.patchValue({
        stopId: createdStop.id,
        monthlyFare: createdStop.monthlyFare,
        enableTransport: true,
        selected: true
      });
      this.cdr.markForCheck();
    });
  }

  saveBulkMappings(): void {
    const selectedRows = this.rowGroups.filter(g => !!g.value.selected);
    if (selectedRows.length === 0) return;

    const invalidRow = selectedRows.find(g => g.value.enableTransport && (!g.value.routeId || !g.value.stopId));
    if (invalidRow) {
      this.confirmDialog.alert(
        'Incomplete Stop Selection',
        `Please select both Route and Stop for checked student "${invalidRow.value.studentName}" (or uncheck the row).`,
        'warning'
      );
      return;
    }

    const payload = {
      items: selectedRows.map(g => ({
        studentId: g.value.studentId,
        enableTransport: !!g.value.enableTransport,
        routeId: g.value.enableTransport ? g.value.routeId : null,
        stopId: g.value.enableTransport ? g.value.stopId : null,
        pickupDropType: g.value.pickupDropType || 'Both',
        monthlyFare: Number(g.value.monthlyFare || 0)
      }))
    };

    this.loading = true;
    this.cdr.markForCheck();

    this.http.post<any>(`${environment.apiUrl}/students/bulk-transport-mapping`, payload).subscribe({
      next: (res) => {
        this.loading = false;
        this.hasSavedChanges = true;
        this.confirmDialog.alert('Transport Mappings Saved', res?.message || 'Bulk transport mappings saved cleanly.', 'success')
          .subscribe(() => this.loadRoster());
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Unable to save bulk transport mappings.', 'danger');
      }
    });
  }
}
