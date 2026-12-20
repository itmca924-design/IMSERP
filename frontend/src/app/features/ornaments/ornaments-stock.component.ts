import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, debounceTime, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { OrnamentsService, OrnamentItemDto, OrnamentStockMovementDto } from '../../core/services/ornaments.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';
import {
  buildOrnamentBrandContext,
  openBrandedPrintWindow,
  renderBrandLogoHtml,
  renderSignatoryFooterHtml
} from '../../core/utils/ornaments-print.util';

@Component({
  selector: 'app-ornaments-stock',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatTabsModule, MatProgressSpinnerModule,
    MatSortModule, MatPaginatorModule, LocalDatetimePipe, ResizableTableDirective, SelectSearchComponent, FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>inventory_2</mat-icon></div>
          <div>
            <h2 class="page-title">Vault Stock &amp; Movement Audit History</h2>
            <p class="page-subtitle">Real-time physical weight &amp; piece balances, valuation &amp; immutable PO/PR/SO/SR trail</p>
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
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openAdjustModal()">
            <mat-icon>tune</mat-icon><span>Vault Stock Adjustment</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="printStockAudit()">
            <mat-icon>print</mat-icon><span>Print Vault Stock</span>
          </button>
        </div>
      </div>

      <mat-card class="main-card">
        <mat-tab-group>
          <mat-tab label="Current Vault Stock ({{ itemsTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search item, SKU, HUID or vault location...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="Search stock..." />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Metal Type</mat-label>
                  <mat-select formControlName="metalType">
                    <mat-option value="All">All Metals</mat-option>
                    <mat-option value="Gold">Gold</mat-option>
                    <mat-option value="Silver">Silver</mat-option>
                    <mat-option value="Platinum">Platinum</mat-option>
                    <mat-option value="Diamond">Diamond</mat-option>
                  </mat-select>
                </mat-form-field>
              </div>

              <div class="server-grid-shell">
                <div class="grid-resize-hint">
                  <mat-icon>swap_horiz</mat-icon>
                  <span>Click column headers to sort &bull; Drag header edges to resize</span>
                </div>
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onItemSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th mat-sort-header="itemName">Item &amp; SKU</th>
                        <th mat-sort-header="purity">Purity</th>
                        <th>Vault Tray</th>
                        <th mat-sort-header="currentQty">Qty</th>
                        <th>Gross Wt (g)</th>
                        <th>Stone Wt (g)</th>
                        <th mat-sort-header="currentNetWeight">Net Wt (g)</th>
                        <th mat-sort-header="defaultRatePerGram">Est. Valuation</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (it of items; track it.id) {
                        <tr>
                          <td>
                            <strong>{{ it.itemName }}</strong>
                            <div class="sub">{{ it.itemCode }} @if (it.huidCode) { &bull; HUID: {{ it.huidCode }} }</div>
                          </td>
                          <td><span class="purity-pill">{{ it.metalType }} {{ it.purity }}</span></td>
                          <td>{{ it.locationVault || '-' }}</td>
                          <td><strong [class.low-txt]="it.isLowStock">{{ it.currentQty }} {{ it.unit }}</strong></td>
                          <td>{{ it.currentGrossWeight | number:'1.3-3' }}</td>
                          <td>{{ it.currentStoneWeight | number:'1.3-3' }}</td>
                          <td><strong>{{ it.currentNetWeight | number:'1.3-3' }}</strong></td>
                          <td><strong>&#8377; {{ it.estimatedValuation | number:'1.2-2' }}</strong></td>
                        </tr>
                      }
                      @if (!loading && items.length === 0) {
                        <tr><td colspan="8" class="empty-cell">No vault items match your filter.</td></tr>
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
            </div>
          </mat-tab>

          <mat-tab label="Stock Movement Audit History ({{ movementsTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search movement ref, item, code or note...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="PO, SO, ORN..." />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Movement Type</mat-label>
                  <mat-select formControlName="movementType">
                    <mat-option value="All">All Movements</mat-option>
                    <mat-option value="PO_IN">Purchase In (PO_IN)</mat-option>
                    <mat-option value="SO_OUT">Sales Out (SO_OUT)</mat-option>
                    <mat-option value="SR_IN">Sale Return (SR_IN)</mat-option>
                    <mat-option value="PR_OUT">Purchase Return (PR_OUT)</mat-option>
                    <mat-option value="ADJUSTMENT">Vault Adjustment</mat-option>
                  </mat-select>
                </mat-form-field>
              </div>

              <div class="server-grid-shell">
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onMovementSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th mat-sort-header="movementDate">Date (IST)</th>
                        <th mat-sort-header="movementType">Movement</th>
                        <th mat-sort-header="referenceNumber">Voucher / Ref</th>
                        <th mat-sort-header="itemName">Ornament Item</th>
                        <th mat-sort-header="qtyChange">Qty Delta</th>
                        <th mat-sort-header="netWeightChange">Net Wt Delta (g)</th>
                        <th mat-sort-header="balanceNetWeight">Closing Balance</th>
                        <th>Notes / User</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of movements; track m.id) {
                        <tr>
                          <td>{{ m.movementDate | localDatetime:'datetime' }}</td>
                          <td><span class="mv-pill" [attr.data-type]="m.movementType">{{ m.movementType }}</span></td>
                          <td><strong>{{ m.referenceNumber }}</strong></td>
                          <td>{{ m.itemName }} <span class="sub">({{ m.purity }})</span></td>
                          <td [class.pos]="m.qtyChange > 0" [class.neg]="m.qtyChange < 0">{{ m.qtyChange > 0 ? '+' + m.qtyChange : m.qtyChange }}</td>
                          <td [class.pos]="m.netWeightChange > 0" [class.neg]="m.netWeightChange < 0">{{ m.netWeightChange > 0 ? '+' + (m.netWeightChange | number:'1.3-3') : (m.netWeightChange | number:'1.3-3') }}</td>
                          <td>{{ m.balanceQty }} pcs / <strong>{{ m.balanceNetWeight | number:'1.3-3' }} g</strong></td>
                          <td>{{ m.notes || '-' }} <span class="sub">&bull; {{ m.createdByName || '-' }}</span></td>
                        </tr>
                      }
                      @if (!loading && movements.length === 0) {
                        <tr><td colspan="8" class="empty-cell">No stock movements logged yet.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator
                  [length]="movementsTotalCount"
                  [pageIndex]="movementsPageNumber - 1"
                  [pageSize]="movementsPageSize"
                  [pageSizeOptions]="[10, 25, 50, 100]"
                  showFirstLastButtons
                  (page)="onMovementsPage($event)">
                </mat-paginator>
              </div>
            </div>
          </mat-tab>
        </mat-tab-group>
      </mat-card>

      @if (showModal) {
        <div class="modal-backdrop" (click)="showModal = false">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>tune</mat-icon></div>
                <div>
                  <h2 class="dialog-title">Vault Stock Adjustment</h2>
                  <p class="dialog-subtitle">Audit correction with immutable StockMovement log</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="adjustForm" (ngSubmit)="saveAdjustment()" class="dialog-body">
              <mat-form-field appearance="outline">
                <mat-label>Select Ornament Item *</mat-label>
                <mat-select formControlName="ornamentItemId" (closed)="modalItemSearch = ''">
                  <mat-option disabled class="select-search-option">
                    <app-select-search [(searchText)]="modalItemSearch" placeholder="Search ornament item or SKU..."></app-select-search>
                  </mat-option>
                  @for (it of allItemsForModal | filterOptions:modalItemSearch:['itemName','itemCode','purity','huidCode']:adjustForm.get('ornamentItemId')?.value; track it.id) {
                    <mat-option [value]="it.id">{{ it.itemName }} ({{ it.currentQty }} pcs / {{ it.currentNetWeight }}g)</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              @if (selectedAdjustItem; as sel) {
                <div class="stock-info-strip">
                  <span>Current Vault Stock: <strong>{{ sel.currentQty }} {{ sel.unit }}</strong> &bull; Gross: <strong>{{ sel.currentGrossWeight | number:'1.3-3' }}g</strong> &bull; Net: <strong>{{ sel.currentNetWeight | number:'1.3-3' }}g</strong></span>
                </div>
              }
              <div class="form-grid-3">
                <mat-form-field appearance="outline">
                  <mat-label>Qty Change (+ / -)</mat-label>
                  <input matInput type="number" formControlName="qtyChange" />
                  @if (adjustQtyError) {
                    <mat-hint style="color:#dc2626; font-weight:700;">{{ adjustQtyError }}</mat-hint>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Gross Wt Delta (g)</mat-label>
                  <input matInput type="number" step="0.001" formControlName="grossWeightChange" />
                  @if (adjustGrossError) {
                    <mat-hint style="color:#dc2626; font-weight:700;">{{ adjustGrossError }}</mat-hint>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Net Wt Delta (g)</mat-label>
                  <input matInput type="number" step="0.001" formControlName="netWeightChange" />
                  @if (adjustNetError) {
                    <mat-hint style="color:#dc2626; font-weight:700;">{{ adjustNetError }}</mat-hint>
                  }
                </mat-form-field>
              </div>
              <mat-form-field appearance="outline">
                <mat-label>Audit Reason / Notes *</mat-label>
                <input matInput formControlName="notes" placeholder="Physical count variance, polish loss..." />
              </mat-form-field>
              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showModal = false">Cancel</button>
                <button
                  type="submit"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="saving || adjustForm.invalid || !!adjustQtyError || !!adjustGrossError || !!adjustNetError">
                  Apply Adjustment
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
    .page-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px; padding: 16px 20px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; }
    .header-left { display: flex; align-items: center; gap: 14px; }
    .header-icon-box { width: 46px; height: 46px; border-radius: 12px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; }
    .page-title { margin: 0; font-size: 1.35rem; font-weight: 800; color: #1e3a8a; }
    .page-subtitle { margin: 2px 0 0; font-size: 0.85rem; color: #64748b; }
    .header-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .branch-select { min-width: 295px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; }
    .single-loader-card { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 40px; background: #fff; border-radius: 12px; border: 1px solid #e2e8f0; }
    .main-card { border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; }
    .tab-body { padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 12px; }
    .search-field { flex: 1; min-width: 240px; }
    .table-responsive { width: 100%; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; }
    .erp-table {
      width: 100%; min-width: 780px; border-collapse: collapse;
      th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.84rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
    }
    .sub { font-size: 0.74rem; color: #64748b; }
    .purity-pill { background: #fef3c7; color: #92400e; padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 0.75rem; }
    .low-txt { color: #dc2626; }
    .pos { color: #059669; font-weight: 700; }
    .neg { color: #dc2626; font-weight: 700; }
    .mv-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; background: #eff6ff; color: #1e40af; }
    .empty-cell { padding: 28px; text-align: center; color: #64748b; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.52); z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { width: 100%; max-width: 600px; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 24px 48px rgba(15,23,42,0.25); }
    .dialog-header { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box { width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; }
    .dialog-body { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
    .stock-info-strip { padding: 9px 12px; border-radius: 10px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 0.82rem; }
    .form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; @media (max-width: 640px) { grid-template-columns: minmax(0, 1fr); } }
    .dialog-footer { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
  `]
})
export class OrnamentsStockComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  branches: BranchDto[] = [];
  items: OrnamentItemDto[] = [];
  allItemsForModal: OrnamentItemDto[] = [];
  movements: OrnamentStockMovementDto[] = [];

  branchSearch = '';
  modalItemSearch = '';

  itemsTotalCount = 0;
  itemsPageNumber = 1;
  itemsPageSize = 25;
  itemsSortBy = 'itemName';
  itemsSortDesc = false;

  movementsTotalCount = 0;
  movementsPageNumber = 1;
  movementsPageSize = 25;
  movementsSortBy = 'movementDate';
  movementsSortDesc = true;

  loading = true;
  saving = false;
  showModal = false;

  filterForm: FormGroup;
  adjustForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      metalType: ['All'],
      movementType: ['All'],
      search: ['']
    });
    this.adjustForm = this.fb.group({
      ornamentItemId: ['', Validators.required],
      qtyChange: [0],
      grossWeightChange: [0],
      netWeightChange: [0],
      notes: ['', Validators.required]
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  private get branchId(): string | null { return this.filterForm.get('branchId')?.value || null; }

  get selectedAdjustItem(): OrnamentItemDto | null {
    const id = this.adjustForm.get('ornamentItemId')?.value;
    return this.allItemsForModal.find(i => i.id === id) || null;
  }

  get adjustQtyError(): string | null {
    const item = this.selectedAdjustItem;
    if (!item) return null;
    const delta = Number(this.adjustForm.get('qtyChange')?.value || 0);
    return item.currentQty + delta < 0 ? `Min: -${item.currentQty} pcs` : null;
  }

  get adjustGrossError(): string | null {
    const item = this.selectedAdjustItem;
    if (!item) return null;
    const delta = Number(this.adjustForm.get('grossWeightChange')?.value || 0);
    return item.currentGrossWeight + delta < -0.001 ? `Min: -${item.currentGrossWeight}g` : null;
  }

  get adjustNetError(): string | null {
    const item = this.selectedAdjustItem;
    if (!item) return null;
    const delta = Number(this.adjustForm.get('netWeightChange')?.value || 0);
    return item.currentNetWeight + delta < -0.001 ? `Min: -${item.currentNetWeight}g` : null;
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({ next: b => { this.branches = b || []; }, error: () => {} });
    this.filterForm.valueChanges
      .pipe(debounceTime(280), takeUntil(this.destroy$))
      .subscribe(() => {
        this.itemsPageNumber = 1;
        this.movementsPageNumber = 1;
        this.loadData();
      });
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onItemSort(sort: Sort): void {
    this.itemsSortBy = sort.active || 'itemName';
    this.itemsSortDesc = sort.direction === 'desc';
    this.itemsPageNumber = 1;
    this.loadData();
  }

  onItemsPage(event: PageEvent): void {
    this.itemsPageNumber = event.pageIndex + 1;
    this.itemsPageSize = event.pageSize;
    this.loadData();
  }

  onMovementSort(sort: Sort): void {
    this.movementsSortBy = sort.active || 'movementDate';
    this.movementsSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.movementsPageNumber = 1;
    this.loadData();
  }

  onMovementsPage(event: PageEvent): void {
    this.movementsPageNumber = event.pageIndex + 1;
    this.movementsPageSize = event.pageSize;
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    const f = this.filterForm.getRawValue();
    this.ornService.getItems({ branchId: this.branchId }).subscribe({ next: i => { this.allItemsForModal = i || []; }, error: () => {} });
    this.ornService.getItemsPaged({
      branchId: this.branchId,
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
        this.cdr.markForCheck();
      },
      error: () => {}
    });
    this.ornService.getStockMovementsPaged({
      branchId: this.branchId,
      movementType: f.movementType,
      search: f.search || null,
      sortBy: this.movementsSortBy,
      sortDescending: this.movementsSortDesc,
      pageNumber: this.movementsPageNumber,
      pageSize: this.movementsPageSize
    }).subscribe({
      next: res => {
        this.movements = res?.items || [];
        this.movementsTotalCount = res?.totalCount ?? this.movements.length;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  openAdjustModal(): void {
    this.adjustForm.reset({ ornamentItemId: this.allItemsForModal[0]?.id || this.items[0]?.id || '', qtyChange: 0, grossWeightChange: 0, netWeightChange: 0, notes: '' });
    this.showModal = true;
  }

  saveAdjustment(): void {
    if (this.adjustForm.invalid) return;
    this.saving = true;
    const v = this.adjustForm.getRawValue();
    this.ornService.adjustStock({
      ornamentItemId: v.ornamentItemId,
      qtyChange: Number(v.qtyChange || 0),
      grossWeightChange: Number(v.grossWeightChange || 0),
      netWeightChange: Number(v.netWeightChange || 0),
      notes: v.notes,
      branchId: this.branchId
    }).subscribe({
      next: res => {
        this.saving = false;
        this.showModal = false;
        this.confirmDialog.alert('Adjusted', res?.message || 'Vault stock updated.', 'success');
        this.loadData();
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Adjustment failed.', 'danger');
      }
    });
  }

  printStockAudit(): void {
    const brand = buildOrnamentBrandContext(this.authService, this.branchId);
    const logoHtml = renderBrandLogoHtml(brand);
    const footerHtml = renderSignatoryFooterHtml(brand);
    const rowsHtml = this.items.map(it => `
      <tr>
        <td><strong>${it.itemCode}</strong></td>
        <td>${it.itemName}</td>
        <td>${it.metalType} &bull; ${it.purity}</td>
        <td class="num">${it.currentQty} ${it.unit}</td>
        <td class="num">${Number(it.currentGrossWeight).toFixed(3)} g</td>
        <td class="num"><strong>${Number(it.currentNetWeight).toFixed(3)} g</strong></td>
        <td class="num">₹ ${Number(it.estimatedValuation).toFixed(2)}</td>
      </tr>`).join('');
    const bodyHtml = `
      <div class="head">
        <div class="brand-wrap">
          ${logoHtml}
          <div><h1>${brand.instituteName}</h1>${brand.branchAddress ? `<div class="org-addr">${brand.branchAddress}</div>` : ''}</div>
        </div>
        <div style="text-align:right;">
          <span class="doc-badge">VAULT STOCK AUDIT REPORT</span>
          <div class="doc-date">Items: ${this.items.length}</div>
        </div>
      </div>
      <table><thead><tr><th>SKU Code</th><th>Ornament Item</th><th>Metal / Purity</th><th class="num">Qty</th><th class="num">Gross Wt</th><th class="num">Net Wt</th><th class="num">Est. Valuation</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="7">No stock items found.</td></tr>'}</tbody></table>
      ${footerHtml}
    `;
    openBrandedPrintWindow(`${brand.instituteName} - Vault Stock Report`, bodyHtml);
  }
}
