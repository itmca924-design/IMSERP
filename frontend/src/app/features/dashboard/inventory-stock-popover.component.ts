import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Inject,
  OnInit,
  Optional,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, forkJoin, finalize, of } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/services/auth.service';
import { InventoryService } from '../inventory/inventory.service';
import { InventoryCategory, InventoryDashboardStats, InventoryItem } from '../inventory/inventory.models';

export interface InventoryStockDialogData {
  branchId?: string | null;
  campusLabel?: string;
}

export type StockStatusFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';

@Component({
  selector: 'app-inventory-stock-popover',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatTooltipModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="isp-shell">
      <!-- Standard Light-Blue Gradient Dialog Header (AGENTS.md) -->
      <div class="isp-header">
        <div class="isp-title-wrap">
          <div class="isp-icon-box">
            <mat-icon>inventory_2</mat-icon>
          </div>
          <div class="isp-title-copy">
            <h2 class="isp-title">{{ instituteName }} &bull; Live Inventory Stock</h2>
            <p class="isp-subtitle">
              <strong>{{ campusLabel }}</strong>
              @if (istSnapshotTime) {
                <span> &bull; {{ istSnapshotTime }}</span>
              }
              @if (stats(); as s) {
                <span> &bull; Valuation: <strong>₹{{ s.totalStockValuation | number:'1.0-0' }}</strong></span>
              }
            </p>
          </div>
        </div>

        <div class="isp-header-actions">
          <button
            type="button"
            matButton="filled"
            color="primary"
            class="action-btn"
            (click)="loadStock()"
            [disabled]="loading()"
            matTooltip="Refresh Live Stock Quantities">
            <mat-icon>refresh</mat-icon>
            <span>Refresh</span>
          </button>
          <button
            type="button"
            matButton="filled"
            color="primary"
            class="action-btn"
            (click)="openFullInventory()"
            matTooltip="Open Full Stock & Inventory Register">
            <mat-icon>open_in_new</mat-icon>
            <span>Open Inventory</span>
          </button>
          <button type="button" mat-icon-button class="isp-close-btn" (click)="close()" aria-label="Close">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <!-- Summary Status Strip + Search & Reactive Filter Bar -->
      <div class="isp-controls">
        <div class="isp-status-chips">
          <button
            type="button"
            class="s-chip"
            [class.active]="statusFilter() === 'all'"
            (click)="statusFilter.set('all')">
            <span class="dot all"></span>
            All Items ({{ counts().total }})
          </button>
          <button
            type="button"
            class="s-chip"
            [class.active]="statusFilter() === 'in_stock'"
            (click)="statusFilter.set('in_stock')">
            <span class="dot ok"></span>
            In Stock ({{ counts().inStock }})
          </button>
          <button
            type="button"
            class="s-chip"
            [class.active]="statusFilter() === 'low_stock'"
            (click)="statusFilter.set('low_stock')">
            <span class="dot low"></span>
            Low Stock ({{ counts().lowStock }})
          </button>
          <button
            type="button"
            class="s-chip"
            [class.active]="statusFilter() === 'out_of_stock'"
            (click)="statusFilter.set('out_of_stock')">
            <span class="dot out"></span>
            Out of Stock ({{ counts().outOfStock }})
          </button>
        </div>

        <form [formGroup]="filterForm" class="isp-filter-form">
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-search">
            <mat-label>Search Item / Code / Rack</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="search" placeholder="Uniform, Notebook, Rack..." />
            @if (filterForm.get('search')?.value) {
              <button
                type="button"
                mat-icon-button
                matSuffix
                aria-label="Clear search"
                (click)="filterForm.patchValue({ search: '' })">
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-cat">
            <mat-label>Category</mat-label>
            <mat-select formControlName="categoryId">
              <mat-option value="">All Categories</mat-option>
              @for (c of categories(); track c.id) {
                <mat-option [value]="c.id">{{ c.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-type">
            <mat-label>Item Type</mat-label>
            <mat-select formControlName="itemType">
              <mat-option value="All">All Types</mat-option>
              <mat-option value="Kit/Sellable">Kit / Sellable</mat-option>
              <mat-option value="Consumable">Consumable</mat-option>
              <mat-option value="Asset">Asset</mat-option>
            </mat-select>
          </mat-form-field>
        </form>
      </div>

      <!-- Main Table Stage with Single Centered Loader -->
      <div class="isp-stage">
        @if (loading()) {
          <div class="isp-loader-overlay">
            <div class="isp-loader-card">
              <mat-spinner diameter="42"></mat-spinner>
              <div class="isp-loader-text">
                <strong>Loading Available Stock...</strong>
                <span>Fetching live branch item quantities</span>
              </div>
            </div>
          </div>
        }

        <div class="table-responsive">
          <table class="stock-table">
            <thead>
              <tr>
                <th class="col-idx">#</th>
                <th>Item &amp; SKU Code</th>
                <th>Category / Type</th>
                <th>Rack / Location</th>
                <th class="col-num">Available Qty</th>
                <th class="col-num">Min Alert</th>
                <th>Status</th>
                <th class="col-num">Sale Rate</th>
                <th class="col-num">Stock Value</th>
              </tr>
            </thead>
            <tbody>
              @for (item of filteredItems(); track item.id; let idx = $index) {
                <tr [class.row-out]="item.currentStock <= 0" [class.row-low]="item.currentStock > 0 && item.currentStock <= item.minStockAlertLevel">
                  <td class="col-idx">{{ idx + 1 }}</td>
                  <td>
                    <div class="item-main">
                      <span class="item-name">{{ item.itemName }}</span>
                      <span class="item-code">{{ item.itemCode }}</span>
                    </div>
                  </td>
                  <td>
                    <div class="cat-stack">
                      <span class="cat-name">{{ item.categoryName || 'General' }}</span>
                      <span class="type-pill">{{ item.itemType }}</span>
                    </div>
                  </td>
                  <td>
                    <span class="rack-txt">{{ item.rackOrLocation || 'Main Store' }}</span>
                  </td>
                  <td class="col-num">
                    <span
                      class="qty-badge"
                      [class.ok]="item.currentStock > item.minStockAlertLevel"
                      [class.low]="item.currentStock > 0 && item.currentStock <= item.minStockAlertLevel"
                      [class.out]="item.currentStock <= 0">
                      {{ item.currentStock | number:'1.0-2' }} {{ item.unitOfMeasurement }}
                    </span>
                  </td>
                  <td class="col-num muted-num">{{ item.minStockAlertLevel | number:'1.0-2' }}</td>
                  <td>
                    @if (item.currentStock <= 0) {
                      <span class="status-tag out">Out of Stock</span>
                    } @else if (item.currentStock <= item.minStockAlertLevel) {
                      <span class="status-tag low">Low Stock</span>
                    } @else {
                      <span class="status-tag ok">In Stock</span>
                    }
                  </td>
                  <td class="col-num">₹{{ item.sellingPrice | number:'1.0-2' }}</td>
                  <td class="col-num bold-num">₹{{ (item.currentStock * item.purchasePrice) | number:'1.0-0' }}</td>
                </tr>
              } @empty {
                @if (!loading()) {
                  <tr>
                    <td colspan="9" class="empty-cell">
                      <div class="empty-box">
                        <mat-icon>inventory</mat-icon>
                        <strong>No Stock Items Matching Filter</strong>
                        <span>Try clearing search or switching to All Items, or add items from Stock &amp; Inventory.</span>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; overflow: hidden; }
    .isp-shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: #ffffff;
      overflow: hidden;
    }

    /* Consistent Light-Blue Gradient Header */
    .isp-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      flex-shrink: 0;
    }
    .isp-title-wrap { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .isp-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .isp-title-copy { min-width: 0; }
    .isp-title { margin: 0; font-size: 1.04rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
    .isp-subtitle {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
      strong { color: #1e40af; }
    }
    .isp-header-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; flex-shrink: 0; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; font-size: 0.76rem !important; height: 34px !important; }
    .isp-close-btn {
      color: #64748b !important;
      &:hover { color: #1e293b !important; background: rgba(255, 255, 255, 0.65); }
    }

    /* Controls & Filters */
    .isp-controls {
      padding: 12px 18px;
      border-bottom: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex-shrink: 0;
    }
    .isp-status-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .s-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 140ms ease;
      &:hover { background: #f1f5f9; }
      &.active {
        background: #1e3a8a;
        border-color: #1e3a8a;
        color: #ffffff;
        .dot { border: 1px solid #ffffff; }
      }
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
      &.all { background: #2563eb; }
      &.ok { background: #10b981; }
      &.low { background: #f59e0b; }
      &.out { background: #ef4444; }
    }

    .isp-filter-form {
      display: grid;
      grid-template-columns: minmax(220px, 1.8fr) minmax(160px, 1fr) minmax(150px, 0.9fr);
      gap: 10px;
      align-items: center;
      mat-form-field { width: 100%; min-width: 0; }
    }

    /* Table Stage & Single Loader */
    .isp-stage {
      position: relative;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .isp-loader-overlay {
      position: absolute;
      inset: 0;
      z-index: 20;
      background: rgba(248, 250, 252, 0.78);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .isp-loader-card {
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 16px;
      padding: 22px 28px;
      box-shadow: 0 18px 40px -10px rgba(30, 58, 138, 0.2);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      text-align: center;
    }
    .isp-loader-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      strong { font-size: 0.9rem; color: #1e3a8a; }
      span { font-size: 0.76rem; color: #64748b; }
    }

    .table-responsive {
      flex: 1;
      min-height: 0;
      overflow: auto;
      -webkit-overflow-scrolling: touch;
    }
    .stock-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 780px;
      th {
        position: sticky;
        top: 0;
        z-index: 5;
        background: #f1f5f9;
        color: #334155;
        font-size: 0.72rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 10px 12px;
        text-align: left;
        border-bottom: 1px solid #cbd5e1;
        white-space: nowrap;
      }
      td {
        padding: 10px 12px;
        border-bottom: 1px solid #e2e8f0;
        font-size: 0.81rem;
        color: #0f172a;
        vertical-align: middle;
        white-space: nowrap;
      }
      tbody tr:hover { background: #f8fafc; }
      tbody tr.row-low { background: rgba(254, 243, 199, 0.28); }
      tbody tr.row-out { background: rgba(254, 226, 226, 0.3); }
    }
    .col-idx { width: 42px; color: #64748b; font-weight: 700; }
    .col-num { text-align: right !important; font-variant-numeric: tabular-nums; }
    .muted-num { color: #64748b; }
    .bold-num { font-weight: 700; color: #1e293b; }

    .item-main { display: flex; flex-direction: column; gap: 2px; white-space: normal; min-width: 180px; }
    .item-name { font-weight: 700; color: #0f172a; }
    .item-code { font-size: 0.71rem; color: #64748b; font-family: monospace; }

    .cat-stack { display: flex; flex-direction: column; gap: 2px; }
    .cat-name { font-weight: 600; font-size: 0.78rem; color: #334155; }
    .type-pill { font-size: 0.68rem; color: #64748b; }
    .rack-txt { font-size: 0.76rem; color: #475569; }

    .qty-badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 0.78rem;
      &.ok { background: #dcfce7; color: #166534; }
      &.low { background: #fef3c7; color: #92400e; }
      &.out { background: #fee2e2; color: #b91c1c; }
    }
    .status-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 0.7rem;
      font-weight: 700;
      &.ok { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
      &.low { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
      &.out { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
    }

    .empty-cell { padding: 42px 16px !important; text-align: center; white-space: normal !important; }
    .empty-box {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      color: #64748b;
      mat-icon { font-size: 36px; width: 36px; height: 36px; color: #94a3b8; }
      strong { color: #334155; font-size: 0.9rem; }
      span { font-size: 0.76rem; }
    }

    @media (max-width: 768px) {
      .isp-filter-form { grid-template-columns: minmax(0, 1fr); }
    }
  `]
})
export class InventoryStockPopoverComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly inventoryService = inject(InventoryService);

  readonly loading = signal(false);
  readonly stats = signal<InventoryDashboardStats | null>(null);
  readonly items = signal<InventoryItem[]>([]);
  readonly categories = signal<InventoryCategory[]>([]);
  readonly statusFilter = signal<StockStatusFilter>('all');

  readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    categoryId: [''],
    itemType: ['All']
  });

  private readonly formValue = toSignal(this.filterForm.valueChanges, {
    initialValue: this.filterForm.getRawValue()
  });

  readonly instituteName: string;
  readonly campusLabel: string;
  readonly branchId?: string;
  readonly istSnapshotTime: string;

  readonly counts = computed(() => {
    const list = this.items();
    const outOfStock = list.filter(i => i.currentStock <= 0).length;
    const lowStock = list.filter(i => i.currentStock > 0 && i.currentStock <= i.minStockAlertLevel).length;
    const inStock = list.filter(i => i.currentStock > i.minStockAlertLevel).length;
    return {
      total: list.length,
      inStock,
      lowStock,
      outOfStock
    };
  });

  readonly filteredItems = computed(() => {
    const f = this.formValue();
    const search = (f.search || '').trim().toLowerCase();
    const catId = f.categoryId || '';
    const itemType = f.itemType || 'All';
    const st = this.statusFilter();

    return this.items().filter(i => {
      if (catId && i.categoryId !== catId) return false;
      if (itemType && itemType !== 'All' && i.itemType !== itemType) return false;

      if (st === 'out_of_stock' && i.currentStock > 0) return false;
      if (st === 'low_stock' && (i.currentStock <= 0 || i.currentStock > i.minStockAlertLevel)) return false;
      if (st === 'in_stock' && i.currentStock <= i.minStockAlertLevel) return false;

      if (search) {
        const match =
          (i.itemName || '').toLowerCase().includes(search) ||
          (i.itemCode || '').toLowerCase().includes(search) ||
          (i.categoryName || '').toLowerCase().includes(search) ||
          (i.rackOrLocation || '').toLowerCase().includes(search);
        if (!match) return false;
      }
      return true;
    });
  });

  constructor(
    @Optional() private dialogRef: MatDialogRef<InventoryStockPopoverComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: InventoryStockDialogData | null
  ) {
    this.instituteName = this.authService.getInstituteName() || 'Institution';
    this.branchId = data?.branchId || undefined;
    this.campusLabel = data?.campusLabel || 'All Campuses Consolidated';
    this.istSnapshotTime = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date()) + ' IST';
  }

  ngOnInit(): void {
    this.loadStock();
  }

  loadStock(): void {
    this.loading.set(true);
    forkJoin({
      stats: this.inventoryService.getDashboardStats(this.branchId).pipe(catchError(() => of(null))),
      items: this.inventoryService.getItems({ branchId: this.branchId, activeOnly: true }).pipe(catchError(() => of([]))),
      categories: this.inventoryService.getCategories(this.branchId).pipe(catchError(() => of([])))
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe(({ stats, items, categories }) => {
        if (stats) this.stats.set(stats);
        this.items.set(Array.isArray(items) ? items : []);
        this.categories.set(Array.isArray(categories) ? categories : []);
      });
  }

  openFullInventory(): void {
    this.close();
    this.router.navigate(['/inventory']);
  }

  close(): void {
    this.dialogRef?.close();
  }
}
