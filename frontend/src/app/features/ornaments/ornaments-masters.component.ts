import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, map, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import {
  OrnamentsService,
  OrnamentMetalRateDto,
  OrnamentCategoryDto,
  OrnamentItemDto,
  OrnamentRackDto
} from '../../core/services/ornaments.service';
import { OrnamentsRateDialogComponent } from './ornaments-rate-dialog.component';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';

@Component({
  selector: 'app-ornaments-masters',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTabsModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatDialogModule,
    MatMenuModule,
    MatSortModule,
    MatPaginatorModule,
    LocalDatetimePipe,
    ResizableTableDirective,
    SelectSearchComponent,
    FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>diamond</mat-icon></div>
          <div>
            <h2 class="page-title">Metal Rates &amp; Ornaments Catalog</h2>
            <p class="page-subtitle">Manage daily bullion rates, categories, HUID/barcode items &amp; opening vault weights</p>
          </div>
        </div>
        <div class="header-actions" [formGroup]="filterForm">
          @if (branches.length > 0) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="branch-select">
              <mat-label>Showroom / Branch</mat-label>
              <mat-select formControlName="branchId" (closed)="branchSearch = ''">
                <mat-option disabled class="select-search-option">
                  <app-select-search [(searchText)]="branchSearch" placeholder="Search showroom / branch..."></app-select-search>
                </mat-option>
                <mat-option value="">All Branches Consolidated</mat-option>
                @for (b of branches | filterOptions:branchSearch:['name','code']:filterForm.get('branchId')?.value; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }} ({{ b.code }})</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openRateModal()">
            <mat-icon>trending_up</mat-icon>
            <span>Set Metal Rate</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openCategoryModal()">
            <mat-icon>category</mat-icon>
            <span>New Category</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openRackModal()">
            <mat-icon>shelves</mat-icon>
            <span>New Rack / Tray</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openItemModal()">
            <mat-icon>add_circle</mat-icon>
            <span>New Ornament Item</span>
          </button>
        </div>
      </div>

      <mat-card class="main-card">
        <mat-tab-group>
          <!-- TAB 1: ITEMS CATALOG -->
          <mat-tab label="Ornament Items &amp; SKU Catalog ({{ itemsTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search item name, SKU code, HUID or barcode...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="Gold Ring, Neckchain, HUID..." />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Metal Type</mat-label>
                  <mat-select formControlName="metalType">
                    <mat-option value="All">All Metals</mat-option>
                    <mat-option value="Gold">Gold</mat-option>
                    <mat-option value="Silver">Silver</mat-option>
                    <mat-option value="Platinum">Platinum</mat-option>
                    <mat-option value="Diamond">Diamond / Gemstone</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Category</mat-label>
                  <mat-select formControlName="categoryId" (closed)="categorySearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="categorySearch" placeholder="Search category..."></app-select-search>
                    </mat-option>
                    <mat-option value="">All Categories</mat-option>
                    @for (c of categories | filterOptions:categorySearch:['name','code','metalType']:filterForm.get('categoryId')?.value; track c.id) {
                      <mat-option [value]="c.id">{{ c.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>

              @if (!loading && items.length === 0) {
                <div class="empty-state">
                  <mat-icon>diamond</mat-icon>
                  <h3>No Ornament Items Created Yet</h3>
                  <p>Add gold/silver items with HUID, purity, making charges and optional opening stock weights.</p>
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openItemModal()">
                    <mat-icon>add</mat-icon>
                    <span>Create First Ornament</span>
                  </button>
                </div>
              } @else {
                <div class="server-grid-shell">
                  <div class="grid-resize-hint">
                    <mat-icon>swap_horiz</mat-icon>
                    <span>Click headers to sort &bull; Drag column borders to resize</span>
                  </div>
                  <div class="table-responsive">
                    <table appResizableTable matSort (matSortChange)="onItemSort($event)" class="erp-table">
                      <thead>
                        <tr>
                          <th mat-sort-header="itemName">Item &amp; SKU</th>
                          <th>Category</th>
                          <th mat-sort-header="metalType">Metal / Purity</th>
                          <th>Making &amp; GST</th>
                          <th mat-sort-header="currentQty">Stock Qty</th>
                          <th mat-sort-header="currentNetWeight">Gross / Net Wt (g)</th>
                          <th mat-sort-header="defaultRatePerGram">Rate / Est. Value</th>
                          <th class="col-actions">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (item of items; track item.id) {
                          <tr>
                            <td>
                              <div class="item-cell">
                                <strong>{{ item.itemName }}</strong>
                                <span class="sub">
                                  {{ item.itemCode }}
                                  @if (item.huidCode) { &bull; HUID: {{ item.huidCode }} }
                                  @if (item.locationVault || item.rackName) { &bull; Rack: {{ item.rackName || item.locationVault }} }
                                </span>
                              </div>
                            </td>
                            <td>{{ item.categoryName || '-' }}</td>
                            <td>
                              <span class="purity-pill">{{ item.metalType }} &bull; {{ item.purity }}</span>
                            </td>
                            <td>
                              {{ item.makingChargeValue | number:'1.2-2' }} ({{ item.makingChargeType }}) &bull; {{ item.gstPercent }}% GST
                            </td>
                            <td>
                              <span [class.low-pill]="item.isLowStock">{{ item.currentQty }} {{ item.unit }}</span>
                            </td>
                            <td>{{ item.currentGrossWeight | number:'1.3-3' }}g / <strong>{{ item.currentNetWeight | number:'1.3-3' }}g</strong></td>
                            <td>
                              <div>&#8377; {{ item.defaultRatePerGram | number:'1.2-2' }}/g</div>
                              <div class="sub">&#8377; {{ item.estimatedValuation | number:'1.2-2' }}</div>
                            </td>
                            <td>
                              <button type="button" mat-icon-button [matMenuTriggerFor]="itemMenu" matTooltip="Actions" aria-label="Item Actions">
                                <mat-icon>more_vert</mat-icon>
                              </button>
                              <mat-menu #itemMenu="matMenu">
                                <button type="button" mat-menu-item (click)="openItemModal(item)">
                                  <mat-icon color="primary">edit</mat-icon>
                                  <span>Edit Item</span>
                                </button>
                                <button type="button" mat-menu-item (click)="deleteItem(item)">
                                  <mat-icon color="warn">delete</mat-icon>
                                  <span>Delete / Archive</span>
                                </button>
                              </mat-menu>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <mat-paginator
                    [length]="itemsTotalCount"
                    [pageIndex]="itemsPageNumber - 1"
                    [pageSize]="itemsPageSize"
                    [pageSizeOptions]="[10, 25, 50, 100]"
                    showFirstLastButtons
                    (page)="onItemsPage($event)">
                  </mat-paginator>
                </div>
              }
            </div>
          </mat-tab>

          <!-- TAB 2: CATEGORIES -->
          <mat-tab label="Categories ({{ categories.length }})">
            <div class="tab-body">
              <div class="table-responsive">
                <table appResizableTable class="erp-table">
                  <thead>
                    <tr>
                      <th>Category Name</th>
                      <th>Code</th>
                      <th>Default Metal / Purity</th>
                      <th>HSN &amp; GST</th>
                      <th>Items</th>
                      <th class="col-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (cat of categories; track cat.id) {
                      <tr>
                        <td><strong>{{ cat.name }}</strong></td>
                        <td>{{ cat.code || '-' }}</td>
                        <td>{{ cat.metalType }} &bull; {{ cat.defaultPurity }}</td>
                        <td>HSN {{ cat.defaultHsnCode }} &bull; {{ cat.defaultGstPercent }}%</td>
                        <td>{{ cat.itemsCount }}</td>
                        <td>
                          <button type="button" mat-icon-button [matMenuTriggerFor]="catMenu" matTooltip="Actions" aria-label="Category Actions">
                            <mat-icon>more_vert</mat-icon>
                          </button>
                          <mat-menu #catMenu="matMenu">
                            <button type="button" mat-menu-item (click)="openCategoryModal(cat)">
                              <mat-icon color="primary">edit</mat-icon>
                              <span>Edit Category</span>
                            </button>
                            <button type="button" mat-menu-item (click)="deleteCategory(cat)">
                              <mat-icon color="warn">delete</mat-icon>
                              <span>Delete Category</span>
                            </button>
                          </mat-menu>
                        </td>
                      </tr>
                    }
                    @if (categories.length === 0) {
                      <tr><td colspan="6" class="empty-cell">No categories found. Click "New Category" to create one.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </mat-tab>

          <!-- TAB 3: LIVE & HISTORICAL METAL RATES -->
          <mat-tab label="Metal Rates History ({{ ratesTotalCount }})">
            <div class="tab-body">
              <div class="server-grid-shell">
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onRateSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th mat-sort-header="metalType">Metal Type</th>
                        <th mat-sort-header="purity">Purity</th>
                        <th mat-sort-header="ratePerGram">Rate / Gram</th>
                        <th>Rate / 10g</th>
                        <th mat-sort-header="effectiveDate">Effective Date (IST)</th>
                        <th mat-sort-header="isActive">Status</th>
                        <th>Updated By</th>
                        <th class="col-actions">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (r of ratesHistory; track r.id) {
                        <tr>
                          <td><strong>{{ r.metalType }}</strong></td>
                          <td>
                            <div class="purity-rate-cell">
                              <div class="purity-top-row">
                                <span class="purity-name">{{ r.purity }}</span>
                                @if ((r.linkedItemsCount || r.linkedItemNames?.length || 0) > 0) {
                                  <span class="linked-count-chip" [matTooltip]="getLinkedOrnamentsTooltip(r)">
                                    {{ r.linkedItemsCount || r.linkedItemNames?.length }} {{ (r.linkedItemsCount || r.linkedItemNames?.length) === 1 ? 'Ornament' : 'Ornaments' }}
                                  </span>
                                }
                              </div>
                              @if (getLinkedOrnaments(r).length > 0) {
                                <small class="purity-ornaments-sub" [matTooltip]="getLinkedOrnamentsTooltip(r)">
                                  <mat-icon>diamond</mat-icon>
                                  <span>{{ formatLinkedOrnaments(r) }}</span>
                                </small>
                              } @else {
                                <small class="purity-ornaments-empty">
                                  No ornament tagged with {{ r.metalType }} {{ r.purity }} yet
                                </small>
                              }
                            </div>
                          </td>
                          <td><strong>&#8377; {{ r.ratePerGram | number:'1.2-2' }}</strong></td>
                          <td>&#8377; {{ (r.ratePerGram * 10) | number:'1.0-0' }}</td>
                          <td>{{ r.effectiveDate | localDatetime:'datetime' }}</td>
                          <td>
                            <span [class.active-pill]="r.isActive" [class.muted-pill]="!r.isActive">
                              {{ r.isActive ? 'Live Active' : 'Archived' }}
                            </span>
                          </td>
                          <td>{{ r.updatedByName || '-' }}</td>
                          <td>
                            <button type="button" mat-icon-button [matMenuTriggerFor]="rateMenu" matTooltip="Actions" aria-label="Rate Actions">
                              <mat-icon>more_vert</mat-icon>
                            </button>
                            <mat-menu #rateMenu="matMenu">
                              <button type="button" mat-menu-item (click)="openRateModal(r)">
                                <mat-icon color="primary">edit</mat-icon>
                                <span>Update / Correct Rate</span>
                              </button>
                              <button type="button" mat-menu-item (click)="deleteRate(r)">
                                <mat-icon color="warn">delete</mat-icon>
                                <span>Delete Rate</span>
                              </button>
                            </mat-menu>
                          </td>
                        </tr>
                      }
                      @if (!loading && ratesHistory.length === 0) {
                        <tr><td colspan="8" class="empty-cell">No metal rates set yet.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator
                  [length]="ratesTotalCount"
                  [pageIndex]="ratesPageNumber - 1"
                  [pageSize]="ratesPageSize"
                  [pageSizeOptions]="[10, 25, 50, 100]"
                  showFirstLastButtons
                  (page)="onRatesPage($event)">
                </mat-paginator>
              </div>
            </div>
          </mat-tab>

          <!-- TAB 4: RACKS / COUNTERS / VAULT TRAYS -->
          <mat-tab label="Racks &amp; Counters ({{ racks.length }})">
            <div class="tab-body">
              <div class="table-responsive">
                <table appResizableTable class="erp-table">
                  <thead>
                    <tr>
                      <th>Rack / Tray Code</th>
                      <th>Rack / Counter Name</th>
                      <th>Location Type</th>
                      <th>Ornament SKUs</th>
                      <th>Total Stock (Qty &amp; Net Wt)</th>
                      <th>Description</th>
                      <th class="col-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (rk of racks; track rk.id) {
                      <tr>
                        <td><strong>{{ rk.rackCode || '-' }}</strong></td>
                        <td><strong>{{ rk.name }}</strong></td>
                        <td><span class="purity-pill">{{ rk.rackType }}</span></td>
                        <td>{{ rk.itemsCount ?? 0 }} SKUs</td>
                        <td>
                          <strong>{{ rk.totalQty ?? 0 }} pcs</strong> &bull;
                          {{ (rk.totalNetWeightGrams ?? 0) | number:'1.3-3' }} g Net
                        </td>
                        <td class="sub">{{ rk.description || '-' }}</td>
                        <td>
                          <button type="button" mat-icon-button [matMenuTriggerFor]="rackMenu" matTooltip="Actions" aria-label="Rack Actions">
                            <mat-icon>more_vert</mat-icon>
                          </button>
                          <mat-menu #rackMenu="matMenu">
                            <button type="button" mat-menu-item (click)="openRackModal(rk)">
                              <mat-icon color="primary">edit</mat-icon>
                              <span>Edit Rack / Counter</span>
                            </button>
                            <button type="button" mat-menu-item (click)="deleteRack(rk)">
                              <mat-icon color="warn">delete</mat-icon>
                              <span>Delete Rack</span>
                            </button>
                          </mat-menu>
                        </td>
                      </tr>
                    }
                    @if (racks.length === 0) {
                      <tr>
                        <td colspan="7" class="empty-cell">No racks or display counters configured yet. Click "New Rack / Tray" to create one.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </mat-tab>
        </mat-tab-group>
      </mat-card>

      <!-- RACK MODAL -->
      @if (showRackModal) {
        <div class="modal-backdrop" (click)="showRackModal = false">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>shelves</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ editingRackId ? 'Edit Rack / Vault Tray' : 'Add Rack / Counter / Safe' }}</h2>
                  <p class="dialog-subtitle">Organize ornaments across showroom counters, lockers &amp; safes</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showRackModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="rackForm" (ngSubmit)="saveRack()" class="dialog-body">
              <div class="form-grid-2">
                <mat-form-field appearance="outline">
                  <mat-label>Rack / Counter Name *</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. Gold Chains Display" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Rack Code</mat-label>
                  <input matInput formControlName="rackCode" placeholder="e.g. RACK-A1" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Location Type</mat-label>
                  <mat-select formControlName="rackType">
                    <mat-option value="Display Counter">Display Counter</mat-option>
                    <mat-option value="Strong Room Safe">Strong Room Safe</mat-option>
                    <mat-option value="Locker">Locker / Vault</mat-option>
                    <mat-option value="Tray / Box">Tray / Box</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Description / Floor Area</mat-label>
                  <input matInput formControlName="description" placeholder="Front Glass Counter Left..." />
                </mat-form-field>
              </div>
              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showRackModal = false">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || rackForm.invalid">
                  {{ saving ? 'Saving...' : 'Save Rack' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- CATEGORY MODAL -->
      @if (showCatModal) {
        <div class="modal-backdrop" (click)="showCatModal = false">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>category</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ editingCategoryId ? 'Edit Category' : 'New Ornament Category' }}</h2>
                  <p class="dialog-subtitle">Configure HSN, metal default &amp; GST rate</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showCatModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="catForm" (ngSubmit)="saveCategory()" class="dialog-body">
              <div class="form-grid-2">
                <mat-form-field appearance="outline">
                  <mat-label>Category Name *</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. Ring, Necklace, Bangle" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Short Code</mat-label>
                  <input matInput formControlName="code" placeholder="RNG" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Default Metal</mat-label>
                  <mat-select formControlName="metalType" (selectionChange)="onCategoryMetalChange($event.value)">
                    <mat-option value="Gold">Gold</mat-option>
                    <mat-option value="Silver">Silver</mat-option>
                    <mat-option value="Platinum">Platinum</mat-option>
                    <mat-option value="Diamond">Diamond</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Default Purity</mat-label>
                  <mat-select formControlName="defaultPurity">
                    <mat-option value="24K (999)">24K (999)</mat-option>
                    <mat-option value="22K (916)">22K (916)</mat-option>
                    <mat-option value="18K (750)">18K (750)</mat-option>
                    <mat-option value="14K (585)">14K (585)</mat-option>
                    <mat-option value="999 Fine Silver">999 Fine Silver</mat-option>
                    <mat-option value="925 Sterling">925 Sterling</mat-option>
                    <mat-option value="950 Platinum">950 Platinum</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>HSN Code</mat-label>
                  <input matInput formControlName="defaultHsnCode" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>GST %</mat-label>
                  <input matInput type="number" step="0.01" formControlName="defaultGstPercent" />
                </mat-form-field>
              </div>
              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showCatModal = false">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving">Save Category</button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- ITEM MODAL -->
      @if (showItemModal) {
        <div class="modal-backdrop" (click)="showItemModal = false">
          <div class="modal-card modal-lg" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>diamond</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ editingItemId ? 'Edit Ornament Item' : 'Add Ornament Item / SKU' }}</h2>
                  <p class="dialog-subtitle">Define purity, making charges, HUID &amp; opening vault weights</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showItemModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="itemForm" (ngSubmit)="saveItem()" class="dialog-body">
              <div class="form-grid-3">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="span-2">
                  <mat-label>Item Name *</mat-label>
                  <input matInput formControlName="itemName" placeholder="e.g. 22K Bridal Necklace Set" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Category</mat-label>
                  <mat-select formControlName="categoryId" (selectionChange)="onItemCategoryChange($event.value)" (closed)="modalCategorySearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="modalCategorySearch" placeholder="Search category..."></app-select-search>
                    </mat-option>
                    <mat-option value="">None / General</mat-option>
                    @for (c of categories | filterOptions:modalCategorySearch:['name','code']:itemForm.get('categoryId')?.value; track c.id) {
                      <mat-option [value]="c.id">{{ c.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                @if (duplicateNameMessage || differentPurityHint) {
                  <div
                    class="full-span-dup-strip"
                    [class.is-error]="!!duplicateNameMessage"
                    [class.is-warn]="!duplicateNameMessage && !!differentPurityHint"
                    [matTooltip]="duplicateNameMessage || differentPurityHint || ''">
                    <mat-icon>{{ duplicateNameMessage ? 'error_outline' : 'info_outline' }}</mat-icon>
                    <span>{{ duplicateNameMessage || differentPurityHint }}</span>
                  </div>
                }
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>SKU / Item Code (auto if blank)</mat-label>
                  <input matInput formControlName="itemCode" placeholder="ORN-2627-0001" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>HUID Code</mat-label>
                  <input matInput formControlName="huidCode" placeholder="6-digit HUID" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Assigned Rack / Vault Tray</mat-label>
                  <mat-select formControlName="rackId" (selectionChange)="onItemRackChange($event.value)" (closed)="modalRackSearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="modalRackSearch" placeholder="Search rack / counter..."></app-select-search>
                    </mat-option>
                    <mat-option value="">None / Custom Label</mat-option>
                    @for (rk of racks | filterOptions:modalRackSearch:['name','rackCode','rackType']:itemForm.get('rackId')?.value; track rk.id) {
                      <mat-option [value]="rk.id">{{ rk.rackCode ? (rk.rackCode + ' • ' + rk.name) : rk.name }} ({{ rk.rackType }})</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                @if (!itemForm.get('rackId')?.value) {
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Custom Vault / Tray Label (Optional)</mat-label>
                    <input matInput formControlName="locationVault" placeholder="Tray A2 / Locker 1" />
                  </mat-form-field>
                }
                @if (duplicateCodeMessage || duplicateHuidMessage) {
                  <div
                    class="full-span-dup-strip is-error"
                    [matTooltip]="duplicateCodeMessage || duplicateHuidMessage || ''">
                    <mat-icon>error_outline</mat-icon>
                    <span>{{ duplicateCodeMessage || duplicateHuidMessage }}</span>
                  </div>
                }
                <mat-form-field appearance="outline">
                  <mat-label>Metal Type *</mat-label>
                  <mat-select formControlName="metalType" (selectionChange)="onItemMetalChange($event.value)">
                    <mat-option value="Gold">Gold</mat-option>
                    <mat-option value="Silver">Silver</mat-option>
                    <mat-option value="Platinum">Platinum</mat-option>
                    <mat-option value="Diamond">Diamond</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Purity *</mat-label>
                  <mat-select formControlName="purity">
                    <mat-option value="24K (999)">24K (999)</mat-option>
                    <mat-option value="22K (916)">22K (916)</mat-option>
                    <mat-option value="18K (750)">18K (750)</mat-option>
                    <mat-option value="14K (585)">14K (585)</mat-option>
                    <mat-option value="999 Fine Silver">999 Fine Silver</mat-option>
                    <mat-option value="925 Sterling">925 Sterling</mat-option>
                    <mat-option value="950 Platinum">950 Platinum</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Default Rate / g (&#8377;)</mat-label>
                  <input matInput type="number" step="0.01" formControlName="defaultRatePerGram" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Making Charge Type</mat-label>
                  <mat-select formControlName="makingChargeType">
                    <mat-option value="PerGram">Per Gram</mat-option>
                    <mat-option value="Percentage">Percentage (%)</mat-option>
                    <mat-option value="Fixed">Fixed Amount</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Making Charge Value</mat-label>
                  <input matInput type="number" step="0.01" formControlName="makingChargeValue" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>GST %</mat-label>
                  <input matInput type="number" step="0.01" formControlName="gstPercent" />
                </mat-form-field>
                @if (!editingItemId) {
                  <mat-form-field appearance="outline">
                    <mat-label>Opening Qty (Pcs)</mat-label>
                    <input matInput type="number" formControlName="openingQty" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Opening Gross Wt (g)</mat-label>
                    <input matInput type="number" step="0.001" formControlName="openingGrossWeight" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Opening Net Wt (g)</mat-label>
                    <input matInput type="number" step="0.001" formControlName="openingNetWeight" />
                  </mat-form-field>
                }
                <mat-form-field appearance="outline">
                  <mat-label>Reorder Alert Qty</mat-label>
                  <input matInput type="number" formControlName="reorderLevelQty" />
                </mat-form-field>
              </div>
              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showItemModal = false">Cancel</button>
                <button
                  type="submit"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="saving || itemForm.invalid || !!duplicateNameMessage || !!duplicateCodeMessage || !!duplicateHuidMessage">
                  Save Ornament
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .page-container { padding: 0 0 40px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px; }
    .page-header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px;
      padding: 16px 20px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
    }
    .header-left { display: flex; align-items: center; gap: 14px; }
    .header-icon-box {
      width: 46px; height: 46px; border-radius: 12px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #ffffff; display: flex; align-items: center; justify-content: center;
    }
    .page-title { margin: 0; font-size: 1.35rem; font-weight: 800; color: #1e3a8a; }
    .page-subtitle { margin: 2px 0 0; font-size: 0.85rem; color: #64748b; }
    .header-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .branch-select { min-width: 295px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; }
    .single-loader-card { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 40px; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; }
    .main-card { border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; }
    .tab-body { padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    .search-field { flex: 1; min-width: 240px; }
    .compact-field { min-width: 170px; }
    .table-responsive { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 10px; }
    .erp-table {
      width: 100%; min-width: 780px; border-collapse: collapse;
      th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.84rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
    }
    .item-cell { display: flex; flex-direction: column; .sub { font-size: 0.74rem; color: #64748b; } }
    .sub { font-size: 0.74rem; color: #64748b; }
    .purity-rate-cell { display: flex; flex-direction: column; gap: 3px; min-width: 0; max-width: 300px; white-space: normal; }
    .purity-top-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .purity-name { font-weight: 700; color: #0f172a; }
    .linked-count-chip {
      font-size: 0.68rem; font-weight: 700; color: #1d4ed8; background: #eff6ff;
      border: 1px solid #bfdbfe; border-radius: 999px; padding: 1px 7px; white-space: nowrap;
    }
    .purity-ornaments-sub {
      display: inline-flex; align-items: flex-start; gap: 4px;
      font-size: 0.72rem; font-weight: 600; color: #475569; line-height: 1.3;
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: #d97706; margin-top: 1px; flex-shrink: 0; }
    }
    .purity-ornaments-empty {
      font-size: 0.71rem; color: #94a3b8; font-style: italic; line-height: 1.3;
    }
    .purity-pill { background: #fef3c7; color: #92400e; padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 0.75rem; }
    .low-pill { background: #fee2e2; color: #991b1b; padding: 2px 8px; border-radius: 999px; font-weight: 700; }
    .active-pill { background: #dcfce7; color: #166534; padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 0.75rem; }
    .muted-pill { background: #f1f5f9; color: #64748b; padding: 2px 9px; border-radius: 999px; font-size: 0.75rem; }
    .empty-state, .empty-cell { padding: 30px; text-align: center; color: #64748b; mat-icon { font-size: 40px; width: 40px; height: 40px; color: #2563eb; } }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.52); z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { width: 100%; max-width: 560px; max-height: 92vh; overflow-y: auto; background: #fff; border-radius: 16px; box-shadow: 0 24px 48px rgba(15,23,42,0.25); &.modal-lg { max-width: 780px; } }
    .dialog-header { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box { width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; &:hover { color: #1e293b !important; } }
    .dialog-body { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
    .form-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; .span-2 { grid-column: span 2; } @media (max-width: 600px) { grid-template-columns: minmax(0, 1fr); .span-2 { grid-column: span 1; } } }
    .form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 14px; column-gap: 12px; .span-2 { grid-column: span 2; } @media (max-width: 700px) { grid-template-columns: minmax(0, 1fr); .span-2 { grid-column: span 1; } } }
    .full-span-dup-strip {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      margin-top: -6px;
      border-radius: 8px;
      font-size: 0.78rem;
      font-weight: 600;
      line-height: 1.3;
      min-width: 0;
      box-sizing: border-box;
      mat-icon { font-size: 16px; width: 16px; height: 16px; flex-shrink: 0; }
      span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      &.is-error { background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; }
      &.is-warn { background: #fffbeb; border: 1px solid #fde68a; color: #b45309; }
      @media (max-width: 700px) {
        span { white-space: normal; }
      }
    }
    .dialog-footer { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
  `]
})
export class OrnamentsMastersComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  branches: BranchDto[] = [];
  categories: OrnamentCategoryDto[] = [];
  racks: OrnamentRackDto[] = [];
  items: OrnamentItemDto[] = [];
  ratesHistory: OrnamentMetalRateDto[] = [];

  branchSearch = '';
  categorySearch = '';
  modalCategorySearch = '';
  modalRackSearch = '';

  itemsTotalCount = 0;
  itemsPageNumber = 1;
  itemsPageSize = 25;
  itemsSortBy = 'itemName';
  itemsSortDesc = false;

  ratesTotalCount = 0;
  ratesPageNumber = 1;
  ratesPageSize = 25;
  ratesSortBy = 'metalType';
  ratesSortDesc = false;

  loading = true;
  saving = false;

  showCatModal = false;
  editingCategoryId: string | null = null;
  showRackModal = false;
  editingRackId: string | null = null;
  showItemModal = false;
  editingItemId: string | null = null;

  duplicateNameMessage: string | null = null;
  differentPurityHint: string | null = null;
  duplicateCodeMessage: string | null = null;
  duplicateHuidMessage: string | null = null;

  filterForm: FormGroup;
  catForm: FormGroup;
  rackForm: FormGroup;
  itemForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      search: [''],
      metalType: ['All'],
      categoryId: ['']
    });
    this.catForm = this.fb.group({
      name: ['', Validators.required],
      code: [''],
      metalType: ['Gold'],
      defaultPurity: ['22K (916)'],
      defaultHsnCode: ['7113'],
      defaultGstPercent: [3]
    });
    this.rackForm = this.fb.group({
      rackCode: [''],
      name: ['', Validators.required],
      rackType: ['Display Counter'],
      description: ['']
    });
    this.itemForm = this.fb.group({
      categoryId: [''],
      rackId: [''],
      itemCode: [''],
      huidCode: [''],
      itemName: ['', Validators.required],
      metalType: ['Gold', Validators.required],
      purity: ['22K (916)', Validators.required],
      defaultRatePerGram: [0],
      makingChargeType: ['PerGram'],
      makingChargeValue: [0],
      gstPercent: [3],
      openingQty: [0],
      openingGrossWeight: [0],
      openingNetWeight: [0],
      reorderLevelQty: [4],
      locationVault: ['']
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({ next: list => { this.branches = list || []; }, error: () => {} });
    this.filterForm.valueChanges
      .pipe(debounceTime(280), takeUntil(this.destroy$))
      .subscribe(() => {
        this.itemsPageNumber = 1;
        this.ratesPageNumber = 1;
        this.loadAll();
      });

    this.itemForm.valueChanges
      .pipe(
        map(v => JSON.stringify([
          (v?.itemName || '').trim().toLowerCase(),
          (v?.metalType || '').trim().toLowerCase(),
          (v?.purity || '').trim().toLowerCase(),
          (v?.itemCode || '').trim().toUpperCase(),
          (v?.huidCode || '').trim().toUpperCase()
        ])),
        distinctUntilChanged(),
        debounceTime(300),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        if (this.showItemModal) {
          this.runItemDuplicateCheck();
        }
      });

    this.loadAll();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private get branchId(): string | null {
    return this.filterForm.get('branchId')?.value || null;
  }

  onItemSort(sort: Sort): void {
    this.itemsSortBy = sort.active || 'itemName';
    this.itemsSortDesc = sort.direction === 'desc';
    this.itemsPageNumber = 1;
    this.loadAll();
  }

  onItemsPage(event: PageEvent): void {
    this.itemsPageNumber = event.pageIndex + 1;
    this.itemsPageSize = event.pageSize;
    this.loadAll();
  }

  onRateSort(sort: Sort): void {
    this.ratesSortBy = sort.active || 'metalType';
    this.ratesSortDesc = sort.direction === 'desc';
    this.ratesPageNumber = 1;
    this.loadAll();
  }

  onRatesPage(event: PageEvent): void {
    this.ratesPageNumber = event.pageIndex + 1;
    this.ratesPageSize = event.pageSize;
    this.loadAll();
  }

  loadAll(): void {
    this.loading = true;
    const f = this.filterForm.getRawValue();
    this.ornService.getCategories(this.branchId).subscribe({ next: c => { this.categories = c || []; }, error: () => {} });
    this.ornService.getRacks(this.branchId).subscribe({ next: r => { this.racks = r || []; this.cdr.markForCheck(); }, error: () => {} });
    this.ornService.getRatesPaged({
      branchId: this.branchId,
      includeHistory: true,
      metalType: f.metalType,
      search: f.search || null,
      sortBy: this.ratesSortBy,
      sortDescending: this.ratesSortDesc,
      pageNumber: this.ratesPageNumber,
      pageSize: this.ratesPageSize
    }).subscribe({
      next: res => {
        this.ratesHistory = res?.items || [];
        this.ratesTotalCount = res?.totalCount ?? this.ratesHistory.length;
        this.cdr.markForCheck();
      },
      error: () => {}
    });
    this.ornService.getItemsPaged({
      branchId: this.branchId,
      categoryId: f.categoryId || null,
      metalType: f.metalType,
      search: f.search || null,
      sortBy: this.itemsSortBy,
      sortDescending: this.itemsSortDesc,
      pageNumber: this.itemsPageNumber,
      pageSize: this.itemsPageSize
    }).subscribe({
      next: res => {
        this.items = res?.items || [];
        this.itemsTotalCount = res?.totalCount ?? this.items.length;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  openRateModal(existing?: OrnamentMetalRateDto): void {
    const ref = this.dialog.open(OrnamentsRateDialogComponent, {
      width: 'min(820px, 96vw)',
      maxWidth: '96vw',
      data: {
        branchId: this.branchId,
        existing: existing || null
      }
    });
    ref.afterClosed().subscribe((saved?: OrnamentMetalRateDto | null) => {
      if (saved) {
        this.confirmDialog.alert(
          'Rate Published',
          `${saved.metalType} ${saved.purity} updated to ₹${saved.ratePerGram}/g (₹${Math.round(saved.ratePerGram * 10).toLocaleString('en-IN')} per 10g).`,
          'success'
        );
        this.loadAll();
      }
    });
  }

  deleteRate(r: OrnamentMetalRateDto): void {
    this.confirmDialog
      .confirm(
        'Delete Metal Rate',
        `Remove ${r.metalType} • ${r.purity} (₹${r.ratePerGram}/g)?`,
        'Delete',
        'Cancel',
        'danger'
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.ornService.deleteRate(r.id).subscribe({
          next: () => {
            this.confirmDialog.alert('Rate Deleted', `${r.metalType} ${r.purity} rate removed.`, 'success');
            this.loadAll();
          },
          error: (err) => {
            this.confirmDialog.alert('Error', err?.error?.message || 'Failed to delete metal rate.', 'danger');
          }
        });
      });
  }

  openCategoryModal(cat?: OrnamentCategoryDto): void {
    this.editingCategoryId = cat?.id || null;
    this.catForm.reset({
      name: cat?.name || '',
      code: cat?.code || '',
      metalType: cat?.metalType || 'Gold',
      defaultPurity: cat?.defaultPurity || '22K (916)',
      defaultHsnCode: cat?.defaultHsnCode || '7113',
      defaultGstPercent: cat?.defaultGstPercent ?? 3
    });
    this.showCatModal = true;
  }

  saveCategory(): void {
    if (this.catForm.invalid) return;
    this.saving = true;
    const payload = { ...this.catForm.getRawValue(), branchId: this.branchId };
    const req$ = this.editingCategoryId
      ? this.ornService.updateCategory(this.editingCategoryId, payload)
      : this.ornService.createCategory(payload);
    req$.subscribe({
      next: () => { this.saving = false; this.showCatModal = false; this.loadAll(); },
      error: err => { this.saving = false; this.confirmDialog.alert('Error', err?.error?.message || 'Failed to save category.', 'danger'); }
    });
  }

  deleteCategory(cat: OrnamentCategoryDto): void {
    this.confirmDialog.danger('Delete Category', `Delete "${cat.name}"?`, 'Delete').subscribe(ok => {
      if (!ok) return;
      this.ornService.deleteCategory(cat.id).subscribe({ next: () => this.loadAll(), error: () => {} });
    });
  }

  openItemModal(item?: OrnamentItemDto): void {
    this.editingItemId = item?.id || null;
    this.clearItemDuplicateErrors();
    this.itemForm.reset({
      categoryId: item?.categoryId || '',
      rackId: item?.rackId || '',
      itemCode: item?.itemCode || '',
      huidCode: item?.huidCode || '',
      itemName: item?.itemName || '',
      metalType: item?.metalType || 'Gold',
      purity: item?.purity || '22K (916)',
      defaultRatePerGram: item?.defaultRatePerGram ?? 0,
      makingChargeType: item?.makingChargeType || 'PerGram',
      makingChargeValue: item?.makingChargeValue ?? 0,
      gstPercent: item?.gstPercent ?? 3,
      openingQty: 0,
      openingGrossWeight: 0,
      openingNetWeight: 0,
      reorderLevelQty: item?.reorderLevelQty ?? 4,
      locationVault: item?.locationVault || ''
    });
    this.showItemModal = true;
    this.runItemDuplicateCheck();
  }

  private clearItemDuplicateErrors(): void {
    this.differentPurityHint = null;
    this.applyItemDuplicateError('itemName', null);
    this.applyItemDuplicateError('itemCode', null);
    this.applyItemDuplicateError('huidCode', null);
  }

  private runItemDuplicateCheck(): void {
    const v = this.itemForm.getRawValue();
    const itemName = (v.itemName || '').trim();
    const metalType = (v.metalType || '').trim();
    const purity = (v.purity || '').trim();
    const itemCode = (v.itemCode || '').trim();
    const huidCode = (v.huidCode || '').trim();

    if (!itemName && !itemCode && !huidCode) {
      this.clearItemDuplicateErrors();
      return;
    }

    this.ornService
      .checkItemDuplicate({
        itemName: itemName || null,
        metalType: metalType || null,
        purity: purity || null,
        itemCode: itemCode || null,
        huidCode: huidCode || null,
        branchId: this.branchId,
        excludeId: this.editingItemId
      })
      .subscribe({
        next: res => {
          this.applyItemDuplicateError(
            'itemName',
            res.nameExists ? `Duplicate not allowed: already exists in ${res.nameConflictInfo}` : null
          );
          this.differentPurityHint = !res.nameExists && res.differentPurityExists
            ? `Variant info: same name exists in ${res.differentPurityInfo} — allowed as separate ${metalType} ${purity} item`
            : null;
          this.applyItemDuplicateError(
            'itemCode',
            res.codeExists ? `SKU already used by ${res.codeConflictInfo}` : null
          );
          this.applyItemDuplicateError(
            'huidCode',
            res.huidExists ? `HUID already assigned to ${res.huidConflictInfo}` : null
          );
          this.cdr.markForCheck();
        },
        error: () => {}
      });
  }

  private applyItemDuplicateError(
    ctrlName: 'itemName' | 'itemCode' | 'huidCode',
    message: string | null
  ): void {
    if (ctrlName === 'itemName') this.duplicateNameMessage = message;
    else if (ctrlName === 'itemCode') this.duplicateCodeMessage = message;
    else this.duplicateHuidMessage = message;

    const ctrl = this.itemForm.get(ctrlName);
    if (!ctrl) return;
    const currentErrors = { ...(ctrl.errors || {}) };
    if (message) {
      currentErrors['alreadyTaken'] = true;
      ctrl.setErrors(currentErrors, { emitEvent: false });
      ctrl.markAsTouched({ onlySelf: true });
    } else if ('alreadyTaken' in currentErrors) {
      delete currentErrors['alreadyTaken'];
      ctrl.setErrors(Object.keys(currentErrors).length > 0 ? currentErrors : null, { emitEvent: false });
    }
  }

  saveItem(): void {
    if (this.itemForm.invalid || this.duplicateNameMessage || this.duplicateCodeMessage || this.duplicateHuidMessage) {
      this.itemForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const v = this.itemForm.getRawValue();
    const payload = {
      ...v,
      categoryId: v.categoryId || null,
      rackId: v.rackId || null,
      branchId: this.branchId,
      isActive: true
    };
    const req$ = this.editingItemId
      ? this.ornService.updateItem(this.editingItemId, payload)
      : this.ornService.createItem(payload);
    req$.subscribe({
      next: () => { this.saving = false; this.showItemModal = false; this.loadAll(); },
      error: err => { this.saving = false; this.confirmDialog.alert('Error', err?.error?.message || 'Failed to save item.', 'danger'); }
    });
  }

  getLinkedOrnaments(r: OrnamentMetalRateDto): string[] {
    if (r.linkedItemNames && r.linkedItemNames.length > 0) {
      return r.linkedItemNames;
    }
    const metal = (r.metalType || '').trim().toLowerCase();
    const purity = (r.purity || '').trim().toLowerCase();
    const seen = new Set<string>();
    const names: string[] = [];
    for (const item of this.items) {
      if ((item.metalType || '').trim().toLowerCase() === metal &&
          (item.purity || '').trim().toLowerCase() === purity &&
          item.itemName && !seen.has(item.itemName)) {
        seen.add(item.itemName);
        names.push(item.itemName);
      }
    }
    return names;
  }

  formatLinkedOrnaments(r: OrnamentMetalRateDto): string {
    const names = this.getLinkedOrnaments(r);
    if (names.length === 0) return '';
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} (+${names.length - 2} more)`;
  }

  getLinkedOrnamentsTooltip(r: OrnamentMetalRateDto): string {
    const names = this.getLinkedOrnaments(r);
    if (names.length === 0) return `No ornament item mapped to ${r.metalType} ${r.purity}`;
    return `${r.metalType} ${r.purity} Ornaments (${names.length}): ${names.join(', ')}`;
  }

  onCategoryMetalChange(metal: string): void {
    const def = metal === 'Silver' ? '999 Fine Silver' : metal === 'Platinum' ? '950 Platinum' : '22K (916)';
    this.catForm.patchValue({ defaultPurity: def });
  }

  onItemMetalChange(metal: string): void {
    const def = metal === 'Silver' ? '999 Fine Silver' : metal === 'Platinum' ? '950 Platinum' : '22K (916)';
    this.itemForm.patchValue({ purity: def });
  }

  onItemRackChange(rackId: string): void {
    if (!rackId) return;
    const rk = this.racks.find(r => r.id === rackId);
    if (!rk) return;
    const label = rk.rackCode ? `${rk.rackCode} • ${rk.name}` : rk.name;
    this.itemForm.patchValue({ locationVault: label }, { emitEvent: false });
  }

  openRackModal(rk?: OrnamentRackDto): void {
    this.editingRackId = rk?.id || null;
    this.rackForm.reset({
      rackCode: rk?.rackCode || '',
      name: rk?.name || '',
      rackType: rk?.rackType || 'Display Counter',
      description: rk?.description || ''
    });
    this.showRackModal = true;
  }

  saveRack(): void {
    if (this.rackForm.invalid) return;
    this.saving = true;
    const payload = { ...this.rackForm.getRawValue(), branchId: this.branchId, isActive: true };
    const req$ = this.editingRackId
      ? this.ornService.updateRack(this.editingRackId, payload)
      : this.ornService.createRack(payload);
    req$.subscribe({
      next: () => {
        this.saving = false;
        this.showRackModal = false;
        this.loadAll();
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to save rack.', 'danger');
      }
    });
  }

  deleteRack(rk: OrnamentRackDto): void {
    this.confirmDialog.danger('Delete Rack', `Delete rack "${rk.name}"? Assigned items will be unlinked cleanly.`, 'Delete').subscribe(ok => {
      if (!ok) return;
      this.ornService.deleteRack(rk.id).subscribe({
        next: () => this.loadAll(),
        error: err => this.confirmDialog.alert('Error', err?.error?.message || 'Failed to delete rack.', 'danger')
      });
    });
  }

  onItemCategoryChange(categoryId: string): void {
    if (!categoryId || this.editingItemId) return;
    const cat = this.categories.find(c => c.id === categoryId);
    if (!cat) return;
    const metalCtrl = this.itemForm.get('metalType');
    const purityCtrl = this.itemForm.get('purity');
    const gstCtrl = this.itemForm.get('gstPercent');
    if (!metalCtrl?.dirty) metalCtrl?.setValue(cat.metalType || 'Gold');
    if (!purityCtrl?.dirty) purityCtrl?.setValue(cat.defaultPurity || '22K (916)');
    if (!gstCtrl?.dirty) gstCtrl?.setValue(cat.defaultGstPercent ?? 3);
  }

  deleteItem(item: OrnamentItemDto): void {
    this.confirmDialog.danger('Delete Item', `Remove "${item.itemName}"?`, 'Delete').subscribe(ok => {
      if (!ok) return;
      this.ornService.deleteItem(item.id).subscribe({ next: () => this.loadAll(), error: () => {} });
    });
  }
}
