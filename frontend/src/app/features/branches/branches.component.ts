import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { BranchService, BranchDto, BranchQuotaDto } from '../../core/services/branch.service';
import { AuthService, BranchInfo } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { BranchDialogComponent } from './branch-dialog.component';

@Component({
  selector: 'app-branches',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatInputModule,
    MatFormFieldModule,
    MatChipsModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    MatDialogModule
  ],
  template: `
    <div class="branches-wrapper">
      <!-- Page Header -->
      <div class="page-header">
        <div class="header-titles">
          <h2 class="page-title">Branch Management</h2>
          <p class="page-subtitle">Manage multi-branch operations, campus locations, codes, and branch-level statistics.</p>
        </div>
        <div class="header-actions-wrap">
          @if (branchQuota) {
            <div class="quota-status-pill" [class.locked]="!branchQuota.canCreateBranch" [class.unlocked]="branchQuota.canCreateBranch"
              matTooltip="Branch creation entitlement is managed dynamically by the Platform Administrator.">
              <mat-icon>{{ branchQuota.canCreateBranch ? 'verified_user' : 'lock' }}</mat-icon>
              <span>
                Campuses: <strong>{{ branchQuota.currentBranchesCount }} / {{ branchQuota.isSuperAdmin ? '∞' : branchQuota.maxBranchesLimit }}</strong>
                @if (!branchQuota.isSuperAdmin) {
                  <span> &bull; {{ branchQuota.allowMultiBranch ? 'Multi-Branch Active' : 'Single Branch License' }}</span>
                }
              </span>
            </div>
          }
          @if (canManageBranches) {
            @if (isBranchCreationAllowed) {
              <button color="primary" class="add-btn" (click)="openCreateModal()" matButton="filled">
                <mat-icon>add_business</mat-icon>
                <span>Add New Branch</span>
              </button>
            } @else {
              <button type="button" class="add-btn locked-branch-btn" (click)="showBranchLockedAlert()" matButton="outlined"
                matTooltip="Additional branch creation requires Platform Administrator approval">
                <mat-icon>lock</mat-icon>
                <span>Add Branch Locked</span>
              </button>
            }
          }
        </div>
      </div>
    
      <!-- KPI Summary Cards -->
      <div class="kpi-container">
        <mat-card class="kpi-card blue">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Total Branches</span>
              <span class="kpi-val">{{ branches.length }}</span>
            </div>
            <div class="kpi-icon-box">
              <mat-icon>domain</mat-icon>
            </div>
          </div>
        </mat-card>
    
        <mat-card class="kpi-card emerald">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Active Campuses</span>
              <span class="kpi-val">{{ activeBranchesCount }}</span>
            </div>
            <div class="kpi-icon-box">
              <mat-icon>check_circle</mat-icon>
            </div>
          </div>
        </mat-card>
    
        <mat-card class="kpi-card amber">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Head Office (HQ)</span>
              <span class="kpi-val main-hq-name">{{ mainBranchName }}</span>
            </div>
            <div class="kpi-icon-box">
              <mat-icon>stars</mat-icon>
            </div>
          </div>
        </mat-card>
    
        <mat-card class="kpi-card violet">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Total Students Enrolled</span>
              <span class="kpi-val">{{ totalStudents }}</span>
            </div>
            <div class="kpi-icon-box">
              <mat-icon>groups</mat-icon>
            </div>
          </div>
        </mat-card>
      </div>
    
      <!-- Main Content Card -->
      <mat-card class="table-card">
        <!-- Search & Actions Bar -->
        <div class="table-toolbar">
          <div class="search-box">
            <mat-icon class="search-icon">search</mat-icon>
            <input
              type="text"
              placeholder="Search by branch name, code, or address..."
              [(ngModel)]="searchQuery"
              (ngModelChange)="filterBranches()"
              />
            @if (searchQuery) {
              <button (click)="searchQuery = ''; filterBranches()" mat-icon-button>
                <mat-icon>close</mat-icon>
              </button>
            }
          </div>
    
          <div class="toolbar-stats">
            Showing <strong>{{ filteredBranches.length }}</strong> of {{ branches.length }} branches
          </div>
        </div>
    
        <!-- Branches Table -->
        @if (!loading) {
          <div class="table-responsive">
            <table mat-table [dataSource]="filteredBranches" class="branches-table">
              <!-- Branch Name Column -->
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Branch / Campus</th>
                <td mat-cell *matCellDef="let b">
                  <div class="branch-name-cell">
                    <div class="branch-avatar" [class.is-hq]="b.isMainBranch">
                      <mat-icon>{{ b.isMainBranch ? 'account_balance' : 'store' }}</mat-icon>
                    </div>
                    <div class="branch-meta">
                      <div class="name-row">
                        <span class="branch-name">{{ b.name }}</span>
                        @if (b.isMainBranch) {
                          <span class="hq-pill">
                            <mat-icon>star</mat-icon> Head Office
                          </span>
                        }
                      </div>
                      <span class="branch-created">Added {{ b.createdAt | date:'mediumDate' }}</span>
                    </div>
                  </div>
                </td>
              </ng-container>
              <!-- Code Column -->
              <ng-container matColumnDef="code">
                <th mat-header-cell *matHeaderCellDef>Code</th>
                <td mat-cell *matCellDef="let b">
                  <span class="code-badge">{{ b.code }}</span>
                </td>
              </ng-container>
              <!-- Contact & Address Column -->
              <ng-container matColumnDef="contact">
                <th mat-header-cell *matHeaderCellDef>Contact &amp; Location</th>
                <td mat-cell *matCellDef="let b">
                  <div class="contact-cell">
                    @if (b.contactPhone) {
                      <span class="phone-item">
                        <mat-icon>call</mat-icon> {{ b.contactPhone }}
                      </span>
                    }
                    @if (b.email) {
                      <span class="email-item">
                        <mat-icon>email</mat-icon> {{ b.email }}
                      </span>
                    }
                    @if (formatBranchAddress(b)) {
                      <span class="address-item" [matTooltip]="formatBranchAddress(b)">
                        <mat-icon>place</mat-icon> {{ formatBranchAddress(b) }}
                      </span>
                    }
                    @if (!b.contactPhone && !b.email && !formatBranchAddress(b)) {
                      <span class="empty-field">—</span>
                    }
                  </div>
                </td>
              </ng-container>
              <!-- Stats Column -->
              <ng-container matColumnDef="stats">
                <th mat-header-cell *matHeaderCellDef>Enrolled Data</th>
                <td mat-cell *matCellDef="let b">
                  <div class="stats-pills">
                    <span class="stat-chip blue" [matTooltip]="'Students in this branch'">
                      <mat-icon>school</mat-icon> {{ b.studentCount }} Students
                    </span>
                    <span class="stat-chip purple" [matTooltip]="'Batches in this branch'">
                      <mat-icon>class</mat-icon> {{ b.batchCount }} Batches
                    </span>
                    <span class="stat-chip green" [matTooltip]="'Rooms in this branch'">
                      <mat-icon>meeting_room</mat-icon> {{ b.roomCount }} Rooms
                    </span>
                  </div>
                </td>
              </ng-container>
              <!-- Status Column -->
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let b">
                  <span class="status-badge" [class.active]="b.isActive" [class.inactive]="!b.isActive">
                    <span class="status-dot"></span>
                    {{ b.isActive ? 'Active' : 'Inactive' }}
                  </span>
                </td>
              </ng-container>
              <!-- Actions Column -->
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef class="text-right">Actions</th>
                <td mat-cell *matCellDef="let b" class="text-right">
                  <div class="actions-row">
                    @if (canManageBranches) {
                      <button color="primary" (click)="openEditModal(b)" matTooltip="Edit Branch Details" mat-icon-button>
                        <mat-icon>edit</mat-icon>
                      </button>
                    }
                    @if (canManageBranches && !b.isMainBranch) {
                      <button
                        color="warn"
                        (click)="deleteBranch(b)"
                        matTooltip="Delete Branch" mat-icon-button>
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    }
                  </div>
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns;" class="branch-table-row"></tr>
              <!-- Row shown when there is no matching data -->
              <tr class="mat-row" *matNoDataRow>
                <td class="mat-cell empty-table-cell" [attr.colspan]="displayedColumns.length">
                  <mat-icon>search_off</mat-icon>
                  <p>No branches found matching your search criteria.</p>
                </td>
              </tr>
            </table>
          </div>
        }
      </mat-card>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .branches-wrapper {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }

    /* Page Header */
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      flex-wrap: wrap;
      gap: 16px;

      .header-titles {
        .page-title {
          font-size: 1.5rem;
          font-weight: 700;
          color: #1976d2;
          margin: 0;
          letter-spacing: -0.01em;
        }
        p, .page-subtitle {
          font-size: 0.9rem;
          color: #64748b;
          margin: 4px 0 0 0;
        }
      }

      .header-actions-wrap {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
      }

      .quota-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 999px;
        font-size: 0.78rem;
        font-weight: 600;
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        mat-icon { font-size: 16px; width: 16px; height: 16px; }
        &.unlocked { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; mat-icon { color: #059669; } }
        &.locked { background: #fff7ed; border-color: #fed7aa; color: #9a3412; mat-icon { color: #d97706; } }
      }

      .add-btn {
        height: 42px;
        border-radius: 8px;
        font-weight: 600;
        padding: 0 18px;
        display: inline-flex;
        align-items: center;
        gap: 6px;

        &.locked-branch-btn {
          border-color: #fdba74 !important;
          color: #9a3412 !important;
          background: #fff7ed !important;
        }
      }
    }

    /* KPI Grid */
    .kpi-container {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 24px;

      /* Tablet: 2 x 2 grid */
      @media (max-width: 1024px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      /* Mobile: compact 2 x 2 grid */
      @media (max-width: 640px) {
        gap: 10px;
        margin-bottom: 16px;

        .kpi-card {
          padding: 12px !important;
          border-radius: 12px !important;
        }

        .kpi-card .kpi-inner {
          flex-direction: column-reverse;
          align-items: flex-start;
          gap: 8px;
        }

        .kpi-card .kpi-label {
          font-size: 0.66rem;
          letter-spacing: 0.02em;
          margin-bottom: 4px;
          line-height: 1.25;
        }

        .kpi-card .kpi-val {
          font-size: 1.35rem;

          &.main-hq-name {
            font-size: 0.88rem;
            max-width: 100%;
          }
        }

        .kpi-card .kpi-icon-box {
          width: 32px;
          height: 32px;
          border-radius: 9px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }

      /* Very small phones: single column */
      @media (max-width: 340px) {
        grid-template-columns: 1fr;
      }
    }

    .kpi-card {
      border-radius: 16px;
      padding: 20px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);

      .kpi-inner {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;

        > div:first-child {
          min-width: 0;
        }
      }

      .kpi-label {
        font-size: 0.8rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #64748b;
        display: block;
        margin-bottom: 6px;
      }

      .kpi-val {
        font-size: 1.8rem;
        font-weight: 800;
        color: #0f172a;
        line-height: 1.1;

        &.main-hq-name {
          font-size: 1.1rem;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 170px;
          display: block;
        }
      }

      .kpi-icon-box {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 22px; width: 22px; height: 22px; }
      }

      &.blue {
        .kpi-icon-box { background: #eff6ff; color: #2563eb; }
      }
      &.emerald {
        .kpi-icon-box { background: #ecfdf5; color: #059669; }
      }
      &.amber {
        .kpi-icon-box { background: #fffbeb; color: #d97706; }
      }
      &.violet {
        .kpi-icon-box { background: #f5f3ff; color: #7c3aed; }
      }
    }

    /* Table Card */
    .table-card {
      border-radius: 16px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
      overflow: hidden;
      padding: 0;
    }

    .table-toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 20px;
      border-bottom: 1px solid #f1f5f9;
      flex-wrap: wrap;
      gap: 12px;

      .search-box {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 6px 14px;
        width: 360px;
        max-width: 100%;

        .search-icon { color: #94a3b8; font-size: 20px; width: 20px; height: 20px; }
        input {
          border: none;
          background: transparent;
          outline: none;
          width: 100%;
          font-size: 0.88rem;
          color: #1e293b;
        }
      }

      .toolbar-stats {
        font-size: 0.85rem;
        color: #64748b;
      }
    }

    .table-responsive {
      overflow-x: auto;
    }

    .branches-table {
      width: 100%;
      border-collapse: collapse;

      th.mat-header-cell {
        background: #f8fafc;
        color: #475569;
        font-size: 0.78rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        padding: 14px 20px;
        border-bottom: 1px solid #e2e8f0;
      }

      td.mat-cell {
        padding: 16px 20px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 0.88rem;
        color: #1e293b;
      }

      tr.branch-table-row:hover {
        background: #f8fafc;
        transition: background 0.15s ease;
      }
    }

    .branch-name-cell {
      display: flex;
      align-items: center;
      gap: 14px;

      .branch-avatar {
        width: 40px;
        height: 40px;
        border-radius: 10px;
        background: #f1f5f9;
        color: #475569;
        display: flex;
        align-items: center;
        justify-content: center;

        &.is-hq {
          background: #eff6ff;
          color: #2563eb;
        }
      }

      .branch-meta {
        display: flex;
        flex-direction: column;
        gap: 2px;

        .name-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .branch-name {
          font-weight: 600;
          color: #0f172a;
          font-size: 0.95rem;
        }

        .hq-pill {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          background: #fef3c7;
          color: #b45309;
          font-size: 0.7rem;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 12px;
          mat-icon { font-size: 13px; width: 13px; height: 13px; }
        }

        .branch-created {
          font-size: 0.75rem;
          color: #94a3b8;
        }
      }
    }

    .code-badge {
      display: inline-block;
      font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      font-size: 0.8rem;
      padding: 4px 10px;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
    }

    .contact-cell {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.82rem;

      span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #475569;
        mat-icon { font-size: 15px; width: 15px; height: 15px; color: #94a3b8; }
      }

      .address-item {
        max-width: 280px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .empty-field { color: #cbd5e1; }
    }

    .stats-pills {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;

      .stat-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.75rem;
        font-weight: 600;
        padding: 3px 8px;
        border-radius: 6px;
        mat-icon { font-size: 14px; width: 14px; height: 14px; }

        &.blue { background: #eff6ff; color: #2563eb; }
        &.purple { background: #f5f3ff; color: #7c3aed; }
        &.green { background: #f0fdf4; color: #16a34a; }
      }
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 20px;

      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
      }

      &.active {
        background: #ecfdf5;
        color: #047857;
        .status-dot { background: #10b981; }
      }

      &.inactive {
        background: #f1f5f9;
        color: #64748b;
        .status-dot { background: #94a3b8; }
      }
    }

    .text-right { text-align: right; }
    .actions-row {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .empty-table-cell {
      text-align: center;
      padding: 48px 20px;
      color: #64748b;
      mat-icon { font-size: 40px; width: 40px; height: 40px; color: #94a3b8; margin-bottom: 8px; }
      p { margin: 0; font-size: 0.9rem; }
    }

    .spinner-center {
      display: flex;
      justify-content: center;
      padding: 48px 0;
    }

  `]
})
export class BranchesComponent implements OnInit {
  branches: BranchDto[] = [];
  filteredBranches: BranchDto[] = [];
  branchQuota: BranchQuotaDto | null = null;
  loading = false;
  searchQuery = '';
  displayedColumns: string[] = ['name', 'code', 'contact', 'stats', 'status', 'actions'];

  constructor(
    private branchService: BranchService,
    private authService: AuthService,
    private dialog: MatDialog,
    private confirmDialog: ConfirmDialogService
  ) {}

  get canManageBranches(): boolean {
    const role = this.authService.currentUser()?.role;
    return role === 'SuperAdmin' || role === 'InstituteAdmin';
  }

  get isBranchCreationAllowed(): boolean {
    const role = this.authService.currentUser()?.role;
    if (role === 'SuperAdmin') return true;
    if (!this.branchQuota) return false;
    return this.branchQuota.canCreateBranch;
  }

  get activeBranchesCount(): number {
    return this.branches.filter(b => b.isActive).length;
  }

  get mainBranchName(): string {
    const main = this.branches.find(b => b.isMainBranch);
    return main ? main.name : '—';
  }

  get totalStudents(): number {
    return this.branches.reduce((acc, b) => acc + (b.studentCount || 0), 0);
  }

  ngOnInit(): void {
    this.loadBranches();
  }

  loadBranches(): void {
    this.loading = true;
    this.loadBranchQuota();
    this.branchService.getAllBranches().subscribe({
      next: (data) => {
        this.branches = data || [];
        this.filterBranches();
        this.loading = false;
        const branchInfos: BranchInfo[] = (data || []).map(b => ({
          id: b.id,
          tenantId: b.tenantId,
          name: b.name,
          code: b.code,
          email: b.email,
          address: b.address,
          city: b.city,
          state: b.state,
          pincode: b.pincode,
          contactPhone: b.contactPhone,
          isMainBranch: b.isMainBranch,
          isActive: b.isActive,
          createdAt: b.createdAt
        }));
        this.authService.updateBranches(branchInfos);
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  formatBranchAddress(b: BranchDto): string {
    return [b.address, b.city, b.state, b.pincode].map(s => s?.trim()).filter(s => !!s).join(', ');
  }

  filterBranches(): void {
    const q = (this.searchQuery || '').trim().toLowerCase();
    if (!q) {
      this.filteredBranches = [...this.branches];
    } else {
      this.filteredBranches = this.branches.filter(b =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.email && b.email.toLowerCase().includes(q)) ||
        (b.city && b.city.toLowerCase().includes(q)) ||
        (b.state && b.state.toLowerCase().includes(q)) ||
        (b.pincode && b.pincode.toLowerCase().includes(q)) ||
        (b.address && b.address.toLowerCase().includes(q))
      );
    }
  }

  loadBranchQuota(): void {
    this.branchService.getBranchQuota().subscribe({
      next: (q) => { this.branchQuota = q; },
      error: () => { this.branchQuota = null; }
    });
  }

  showBranchLockedAlert(): void {
    const used = this.branchQuota?.currentBranchesCount ?? this.branches.length;
    const limit = this.branchQuota?.maxBranchesLimit ?? 1;
    const msg = this.branchQuota && !this.branchQuota.allowMultiBranch
      ? `Multi-branch creation is currently locked for your institute (${used} / ${limit} campus active). Please contact the Platform Administrator to enable additional branches.`
      : `You have reached your licensed campus quota (${used} / ${limit} branches). Please contact the Platform Administrator to upgrade your branch limit.`;
    this.confirmDialog.alert('Platform Admin Approval Required', msg, 'warning');
  }

  openCreateModal(): void {
    if (!this.isBranchCreationAllowed) {
      this.showBranchLockedAlert();
      return;
    }
    const dialogRef = this.dialog.open(BranchDialogComponent, {
      width: '100%',
      maxWidth: '640px',
      autoFocus: false,
      data: { isFirstBranch: this.branches.length === 0 }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.loadBranches();
        this.confirmDialog.alert('Branch Created', 'New campus branch created successfully!', 'success');
      }
    });
  }

  openEditModal(branch: BranchDto): void {
    const dialogRef = this.dialog.open(BranchDialogComponent, {
      width: '100%',
      maxWidth: '640px',
      autoFocus: false,
      data: { branch }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.loadBranches();
        this.confirmDialog.alert('Branch Updated', 'Branch details updated successfully!', 'success');
      }
    });
  }

  deleteBranch(branch: BranchDto): void {
    if (branch.isMainBranch) {
      this.confirmDialog.alert('Action Restricted', 'The Main Branch (Head Office) cannot be deleted.', 'warning');
      return;
    }

    if (!confirm(`Are you sure you want to delete branch "${branch.name}" (${branch.code})? This action cannot be undone.`)) {
      return;
    }

    this.branchService.deleteBranch(branch.id).subscribe({
      next: () => {
        this.loadBranches();
        this.confirmDialog.alert('Branch Deleted', 'Branch deleted successfully.', 'success');
      },
      error: (err) => {
        this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Cannot delete branch because active records or students are assigned to it.', 'danger');
      }
    });
  }
}

