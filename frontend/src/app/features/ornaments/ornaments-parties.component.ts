import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { OrnamentsService, OrnamentPartyDto } from '../../core/services/ornaments.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';
import { SmartAddressComponent } from '../../shared/components/smart-address/smart-address.component';

@Component({
  selector: 'app-ornaments-parties',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule, MatMenuModule, MatTooltipModule,
    MatSortModule, MatPaginatorModule, ResizableTableDirective, SelectSearchComponent, FilterOptionsPipe, SmartAddressComponent
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>storefront</mat-icon></div>
          <div>
            <h2 class="page-title">Jewellery Customers &amp; Suppliers</h2>
            <p class="page-subtitle">Manage showroom customers, bullion wholesalers, GSTIN, credit limits &amp; opening balances</p>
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
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openModal()">
            <mat-icon>person_add</mat-icon>
            <span>New Customer / Supplier</span>
          </button>
        </div>
      </div>

      <mat-card class="panel-card">
        <div class="filter-bar" [formGroup]="filterForm">
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
            <mat-label>Search name, company, mobile or city...</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="search" placeholder="Name or mobile..." />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
            <mat-label>Party Type</mat-label>
            <mat-select formControlName="partyType">
              <mat-option value="All">All Parties</mat-option>
              <mat-option value="Customer">Customers Only</mat-option>
              <mat-option value="Supplier">Suppliers Only</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <div class="server-grid-shell">
          <div class="grid-resize-hint">
            <mat-icon>swap_horiz</mat-icon>
            <span>Click column headers to sort &bull; Drag header edges to resize (double-click to reset)</span>
          </div>
          <div class="table-responsive">
            <table appResizableTable matSort (matSortChange)="onSortChange($event)" class="erp-table">
              <thead>
                <tr>
                  <th mat-sort-header="fullName">Party Name &amp; Code</th>
                  <th mat-sort-header="partyType">Type</th>
                  <th mat-sort-header="mobile">Mobile / WhatsApp</th>
                  <th mat-sort-header="city">City / GSTIN</th>
                  <th mat-sort-header="currentBalance">Net Balance (Dr/Cr)</th>
                  <th class="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (p of parties; track p.id) {
                  <tr>
                    <td>
                      <strong>{{ p.fullName }}</strong>
                      <div class="sub">{{ p.partyCode || '-' }} @if (p.companyName) { &bull; {{ p.companyName }} }</div>
                    </td>
                    <td><span class="type-pill" [attr.data-type]="p.partyType">{{ p.partyType }}</span></td>
                    <td>{{ p.mobile }} @if (p.whatsAppPhone && p.whatsAppPhone !== p.mobile) { / {{ p.whatsAppPhone }} }</td>
                    <td>
                      <strong>{{ p.cityOrVillage || p.city || '-' }}</strong>
                      @if (p.gstin) { &bull; {{ p.gstin }} }
                      @if (p.block || p.district || p.pinCode) {
                        <div class="sub">{{ formatPartySubLocation(p) }}</div>
                      }
                    </td>
                    <td>
                      @if (p.currentBalance > 0) {
                        <span class="bal dr">
                          &#8377; {{ p.currentBalance | number:'1.2-2' }} Dr ({{ p.partyType === 'Supplier' ? 'Advance Paid' : 'Receivable' }})
                        </span>
                      } @else if (p.currentBalance < 0) {
                        <span class="bal cr">
                          &#8377; {{ (-p.currentBalance) | number:'1.2-2' }} Cr ({{ p.partyType === 'Supplier' ? 'Payable' : 'Advance Held' }})
                        </span>
                      } @else {
                        <span class="sub">Settled (&#8377;0)</span>
                      }
                    </td>
                    <td>
                      <button type="button" mat-icon-button [matMenuTriggerFor]="partyMenu" matTooltip="Actions" aria-label="Party Actions">
                        <mat-icon>more_vert</mat-icon>
                      </button>
                      <mat-menu #partyMenu="matMenu">
                        <button type="button" mat-menu-item (click)="openLedger(p)">
                          <mat-icon color="primary">receipt_long</mat-icon>
                          <span>Ledger</span>
                        </button>
                        <button type="button" mat-menu-item (click)="openModal(p)">
                          <mat-icon color="primary">edit</mat-icon>
                          <span>Edit</span>
                        </button>
                        <button type="button" mat-menu-item (click)="deleteParty(p)">
                          <mat-icon color="warn">delete</mat-icon>
                          <span>Delete</span>
                        </button>
                      </mat-menu>
                    </td>
                  </tr>
                }
                @if (!loading && parties.length === 0) {
                  <tr><td colspan="6" class="empty-cell">No customers or suppliers match your filter.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <mat-paginator
            [length]="totalCount"
            [pageIndex]="pageNumber - 1"
            [pageSize]="pageSize"
            [pageSizeOptions]="[10, 25, 50, 100]"
            showFirstLastButtons
            (page)="onPageChange($event)">
          </mat-paginator>
        </div>
      </mat-card>

      @if (showModal) {
        <div class="modal-backdrop" (click)="showModal = false">
          <div class="modal-card modal-lg" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>storefront</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ editingId ? 'Edit Party Profile' : 'Add Customer / Supplier' }}</h2>
                  <p class="dialog-subtitle">Contact, GSTIN &amp; opening ledger configuration</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="partyForm" (ngSubmit)="saveParty()" class="dialog-form">
              <div class="dialog-body">
                <div class="form-grid-3">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Party Type</mat-label>
                    <mat-select formControlName="partyType">
                      <mat-option value="Customer">Customer</mat-option>
                      <mat-option value="Supplier">Supplier / Bullion Dealer</mat-option>
                      <mat-option value="Both">Both Customer &amp; Supplier</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="span-2">
                    <mat-label>Full Name</mat-label>
                    <input matInput formControlName="fullName" placeholder="e.g. Rajesh Kumar Verma" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Company / Shop Name</mat-label>
                    <input matInput formControlName="companyName" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Mobile Number</mat-label>
                    <input matInput formControlName="mobile" placeholder="10-digit mobile number" />
                    @if (duplicateMobileMessage) {
                      <mat-error>{{ duplicateMobileMessage }}</mat-error>
                    } @else if (partyForm.get('mobile')?.hasError('required')) {
                      <mat-error>Mobile number is required</mat-error>
                    } @else {
                      <mat-hint>Unique across Customers &amp; Suppliers</mat-hint>
                    }
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>WhatsApp Number</mat-label>
                    <input matInput formControlName="whatsAppPhone" placeholder="Optional WhatsApp no" />
                    @if (duplicateWhatsappMessage) {
                      <mat-error>{{ duplicateWhatsappMessage }}</mat-error>
                    } @else {
                      <mat-hint>Leave blank to use Mobile No</mat-hint>
                    }
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Email</mat-label>
                    <input matInput type="email" formControlName="email" placeholder="Optional email" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>GSTIN</mat-label>
                    <input matInput formControlName="gstin" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>PAN Number</mat-label>
                    <input matInput formControlName="panNumber" />
                  </mat-form-field>
                  <app-smart-address [group]="partyForm" class="span-full"></app-smart-address>
                  @if (!editingId) {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Opening Balance (&#8377;)</mat-label>
                      <input matInput type="number" formControlName="openingBalance" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Opening Type</mat-label>
                      <mat-select formControlName="openingBalanceType">
                        <mat-option value="Dr">Dr (Receivable)</mat-option>
                        <mat-option value="Cr">Cr (Payable)</mat-option>
                      </mat-select>
                    </mat-form-field>
                  }
                </div>
              </div>
              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showModal = false">Cancel</button>
                <button
                  type="submit"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="saving || partyForm.invalid || !!duplicateMobileMessage || !!duplicateWhatsappMessage">
                  {{ saving ? 'Saving...' : 'Save Party' }}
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
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; &.mini-btn { margin-right: 6px; } }
    .single-loader-card { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 40px; background: #fff; border-radius: 12px; border: 1px solid #e2e8f0; }
    .panel-card { padding: 18px; border-radius: 14px; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 14px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 12px; }
    .search-field { flex: 1; min-width: 240px; }
    .compact-field { min-width: 180px; }
    .table-responsive { width: 100%; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; }
    .erp-table {
      width: 100%; min-width: 720px; border-collapse: collapse;
      th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.84rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
    }
    .sub { font-size: 0.74rem; color: #64748b; }
    .type-pill { padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 0.75rem; background: #eff6ff; color: #1e40af; &[data-type='Supplier'] { background: #fef3c7; color: #92400e; } }
    .bal { font-weight: 700; &.dr { color: #059669; } &.cr { color: #dc2626; } }
    .empty-cell { padding: 28px; text-align: center; color: #64748b; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.52); z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card {
      width: min(96vw, 960px);
      max-width: 960px;
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #fff;
      border-radius: 16px;
      box-shadow: 0 24px 48px rgba(15,23,42,0.25);
    }
    .dialog-header { flex-shrink: 0; background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 14px 22px; display: flex; justify-content: space-between; align-items: center; }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box { width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; }
    .dialog-form { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .dialog-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 18px 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 transparent;
      &::-webkit-scrollbar { width: 6px; }
      &::-webkit-scrollbar-track { background: transparent; }
      &::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 999px; }
      &::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
    }
    .form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; .span-2 { grid-column: span 2; } .span-full { grid-column: 1 / -1; } @media (max-width: 700px) { grid-template-columns: minmax(0, 1fr); .span-2, .span-full { grid-column: span 1; } } }
    .dialog-footer { flex-shrink: 0; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 22px; background: #f8fafc; border-top: 1px solid #e2e8f0; }
  `]
})
export class OrnamentsPartiesComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private router = inject(Router);
  private secureRoute = inject(SecureRouteStateService);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  branches: BranchDto[] = [];
  parties: OrnamentPartyDto[] = [];
  loading = true;
  saving = false;
  showModal = false;
  editingId: string | null = null;
  branchSearch = '';
  duplicateMobileMessage: string | null = null;
  duplicateWhatsappMessage: string | null = null;

  totalCount = 0;
  pageNumber = 1;
  pageSize = 25;
  sortBy = 'createdAt';
  sortDescending = true;

  filterForm: FormGroup;
  partyForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      partyType: ['All'],
      search: ['']
    });
    this.partyForm = this.fb.group({
      partyType: ['Customer', Validators.required],
      fullName: ['', Validators.required],
      companyName: [''],
      mobile: ['', Validators.required],
      whatsAppPhone: [''],
      email: [''],
      city: [''],
      pinCode: [''],
      country: ['INDIA'],
      state: [''],
      district: [''],
      block: [''],
      panchayat: [''],
      cityOrVillage: [''],
      houseStreet: [''],
      gstin: [''],
      panNumber: [''],
      address: [''],
      openingBalance: [0],
      openingBalanceType: ['Dr']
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
        this.pageNumber = 1;
        this.loadParties();
      });

    this.partyForm.get('mobile')?.valueChanges
      .pipe(debounceTime(300), takeUntil(this.destroy$))
      .subscribe(() => this.runPhoneDuplicateCheck());

    this.partyForm.get('whatsAppPhone')?.valueChanges
      .pipe(debounceTime(300), takeUntil(this.destroy$))
      .subscribe(() => this.runPhoneDuplicateCheck());

    this.partyForm.get('partyType')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(pt => {
        if (!this.editingId) {
          this.partyForm.patchValue({ openingBalanceType: pt === 'Supplier' ? 'Cr' : 'Dr' }, { emitEvent: false });
        }
      });

    this.loadParties();
  }

  private runPhoneDuplicateCheck(): void {
    if (!this.showModal) return;
    const mob = String(this.partyForm.get('mobile')?.value || '').trim();
    const wa = String(this.partyForm.get('whatsAppPhone')?.value || '').trim();
    const mobDigits = mob.replace(/\D/g, '');
    const waDigits = wa.replace(/\D/g, '');

    if (mobDigits.length < 5 && waDigits.length < 5) {
      this.applyPhoneDuplicateError('mobile', null);
      this.applyPhoneDuplicateError('whatsAppPhone', null);
      return;
    }

    this.ornService.checkPartyPhone(
      mobDigits.length >= 5 ? mob : null,
      waDigits.length >= 5 ? wa : null,
      this.editingId
    ).subscribe({
      next: res => {
        this.applyPhoneDuplicateError('mobile', res.mobileTaken ? `Already taken by ${res.mobileTakenBy}` : null);
        this.applyPhoneDuplicateError('whatsAppPhone', res.whatsappTaken ? `Already taken by ${res.whatsappTakenBy}` : null);
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  private applyPhoneDuplicateError(ctrlName: 'mobile' | 'whatsAppPhone', message: string | null): void {
    const ctrl = this.partyForm.get(ctrlName);
    if (ctrlName === 'mobile') this.duplicateMobileMessage = message;
    else this.duplicateWhatsappMessage = message;

    if (!ctrl) return;
    const currentErrors = { ...(ctrl.errors || {}) };
    if (message) {
      currentErrors['alreadyTaken'] = true;
      ctrl.setErrors(currentErrors);
      ctrl.markAsTouched();
    } else if ('alreadyTaken' in currentErrors) {
      delete currentErrors['alreadyTaken'];
      ctrl.setErrors(Object.keys(currentErrors).length > 0 ? currentErrors : null);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'createdAt';
    this.sortDescending = sort.direction === '' ? true : sort.direction === 'desc';
    this.pageNumber = 1;
    this.loadParties();
  }

  onPageChange(event: PageEvent): void {
    this.pageNumber = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.loadParties();
  }

  loadParties(): void {
    this.loading = true;
    const f = this.filterForm.getRawValue();
    this.ornService.getPartiesPaged({
      branchId: f.branchId || null,
      partyType: f.partyType,
      search: f.search || null,
      sortBy: this.sortBy,
      sortDescending: this.sortDescending,
      pageNumber: this.pageNumber,
      pageSize: this.pageSize
    }).subscribe({
      next: res => {
        this.parties = res?.items || [];
        this.totalCount = res?.totalCount ?? this.parties.length;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  openModal(p?: OrnamentPartyDto): void {
    this.editingId = p?.id || null;
    this.duplicateMobileMessage = null;
    this.duplicateWhatsappMessage = null;
    this.partyForm.reset({
      partyType: p?.partyType || 'Customer',
      fullName: p?.fullName || '',
      companyName: p?.companyName || '',
      mobile: p?.mobile || '',
      whatsAppPhone: p?.whatsAppPhone || '',
      email: p?.email || '',
      city: p?.city || '',
      pinCode: p?.pinCode || '',
      country: (p?.country || 'INDIA').toUpperCase(),
      state: (p?.state || '').toUpperCase(),
      district: (p?.district || '').toUpperCase(),
      block: (p?.block || '').toUpperCase(),
      panchayat: (p?.panchayat || '').toUpperCase(),
      cityOrVillage: (p?.cityOrVillage || p?.city || '').toUpperCase(),
      houseStreet: (p?.houseStreet || '').toUpperCase(),
      gstin: p?.gstin || '',
      panNumber: p?.panNumber || '',
      address: p?.address || '',
      openingBalance: 0,
      openingBalanceType: 'Dr'
    });
    this.showModal = true;
    if (p) {
      this.runPhoneDuplicateCheck();
    }
  }

  saveParty(): void {
    if (this.partyForm.invalid) return;
    this.saving = true;
    const raw = this.partyForm.getRawValue();
    const payload = {
      ...raw,
      city: raw.cityOrVillage || raw.district || raw.city || '',
      branchId: this.filterForm.get('branchId')?.value || null
    };
    const req$ = this.editingId ? this.ornService.updateParty(this.editingId, payload) : this.ornService.createParty(payload);
    req$.subscribe({
      next: () => { this.saving = false; this.showModal = false; this.loadParties(); },
      error: err => { this.saving = false; this.confirmDialog.alert('Error', err?.error?.message || 'Save failed.', 'danger'); }
    });
  }

  deleteParty(p: OrnamentPartyDto): void {
    this.confirmDialog.danger('Delete Party', `Delete "${p.fullName}"?`, 'Delete').subscribe(ok => {
      if (!ok) return;
      this.ornService.deleteParty(p.id).subscribe({ next: () => this.loadParties(), error: () => {} });
    });
  }

  openLedger(p: OrnamentPartyDto): void {
    this.secureRoute.navigate(['/ornaments/ledger'], { partyId: p.id });
  }

  formatPartySubLocation(p: OrnamentPartyDto): string {
    return [p.block, p.district, p.pinCode].filter(Boolean).join(', ');
  }
}
