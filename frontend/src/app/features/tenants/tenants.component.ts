import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { TenantService, TenantDto, CreateTenantDto, UpdateTenantDto } from '../../core/services/tenant.service';
import { AuthService, TenantAssetItem } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { StampMakerDialogComponent } from './stamp-maker-dialog.component';
import { SignatureStudioDialogComponent } from './signature-studio-dialog.component';
import { BiometricModelsDialogComponent } from '../attendance/biometric-models-dialog.component';
import { TenantBiometricTerminalsDialogComponent } from './tenant-biometric-terminals-dialog.component';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-tenants',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatInputModule,
    MatFormFieldModule,
    MatChipsModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatSlideToggleModule,
    MatSelectModule,
    MatAutocompleteModule
  ],
  template: `
    <div class="tenants-wrapper">
      <!-- Header Section -->
      <div class="page-header">
        <div class="header-titles">
          <h2 class="page-title">{{ isSuperAdmin ? 'Coaching Institutes &amp; Tenants Management' : 'My Institute Profile &amp; Settings' }}</h2>
          <p class="page-subtitle">{{ isSuperAdmin ? 'Platform SaaS provisioning, multi-tenant instances, subscription tiers, student quotas, and module licensing.' : 'Manage your institute profile, contact branding, campus branches, and view subscription entitlements.' }}</p>
        </div>
        @if (isSuperAdmin) {
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <button color="primary" class="add-btn" (click)="openBiometricModelsCatalog()" matButton="filled">
              <mat-icon>devices</mat-icon>
              <span>Biometric Models Catalog</span>
            </button>
            <button color="primary" class="add-btn" (click)="openCreateModal()" matButton="filled">
              <mat-icon>add_business</mat-icon>
              <span>Provision New Institute</span>
            </button>
          </div>
        }
      </div>
    
      <!-- KPI Summary Cards - Super Admin View -->
      @if (isSuperAdmin) {
        <div class="kpi-container">
          <mat-card class="kpi-card blue">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Total Institutes</span>
                <span class="kpi-val">{{ tenants.length }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>corporate_fare</mat-icon>
              </div>
            </div>
          </mat-card>
          <mat-card class="kpi-card emerald">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Active Tenants</span>
                <span class="kpi-val">{{ activeCount }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>check_circle</mat-icon>
              </div>
            </div>
          </mat-card>
          <mat-card class="kpi-card violet">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Total Students Across SaaS</span>
                <span class="kpi-val">{{ totalStudents }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>school</mat-icon>
              </div>
            </div>
          </mat-card>
          <mat-card class="kpi-card amber">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Active Batches Total</span>
                <span class="kpi-val">{{ totalBatches }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>groups</mat-icon>
              </div>
            </div>
          </mat-card>
        </div>
      }
    
      <!-- KPI Summary Cards - Institute Admin View -->
      @if (!isSuperAdmin) {
        <div class="kpi-container">
          <mat-card class="kpi-card blue">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Current Plan</span>
                <span class="kpi-val" style="font-size:1.35rem;">{{ currentTenantPlan }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>workspace_premium</mat-icon>
              </div>
            </div>
          </mat-card>
          <mat-card class="kpi-card emerald">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Student Quota Used</span>
                <span class="kpi-val">{{ totalStudents }} / {{ currentMaxStudents }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>school</mat-icon>
              </div>
            </div>
          </mat-card>
          <mat-card class="kpi-card violet">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Active Batches</span>
                <span class="kpi-val">{{ totalBatches }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>groups</mat-icon>
              </div>
            </div>
          </mat-card>
          <mat-card class="kpi-card amber">
            <div class="kpi-inner">
              <div>
                <span class="kpi-label">Subscription Status</span>
                <span class="kpi-val" style="font-size:1.25rem;">{{ currentTenantStatus }}</span>
              </div>
              <div class="kpi-icon-box">
                <mat-icon>verified</mat-icon>
              </div>
            </div>
          </mat-card>
        </div>
      }
    
      <!-- Search & Controls Bar -->
      @if (isSuperAdmin || filteredTenants.length > 1) {
        <div class="controls-bar">
          <div class="search-box">
            <mat-icon class="search-icon">search</mat-icon>
            <input type="text" placeholder="Search institute name or code..." [(ngModel)]="searchQuery" (input)="filterTenants()">
          </div>
          <button (click)="loadTenants()" class="refresh-btn" matTooltip="Refresh institutes list" matButton="filled">
            <mat-icon [class.spin]="loading">sync</mat-icon>
            <span>Refresh</span>
          </button>
        </div>
      }
    
      <!-- Institutes Grid -->
      @if (!loading || tenants.length > 0) {
        <div class="tenants-grid">
          @for (t of filteredTenants; track t.id) {
            <mat-card class="tenant-card mat-elevation-z2" [class.inactive-card]="!t.isActive">
              <div class="card-top-bar">
                <span class="code-pill">{{ t.code }}</span>
                <span class="status-badge" [class.active]="t.isActive" [class.inactive]="!t.isActive">
                  {{ t.isActive ? 'Active' : 'Suspended' }}
                </span>
              </div>
              <div class="institute-identity">
                <div class="logo-box">
                  @if (t.profilePhoto) {
                    <img [src]="getPhotoUrl(t.profilePhoto)" [alt]="t.name" class="logo-img">
                  }
                  @if (!t.profilePhoto) {
                    <mat-icon class="default-logo-icon">account_balance</mat-icon>
                  }
                </div>
                <div class="name-meta">
                  <h3 class="institute-name" [matTooltip]="t.name">{{ t.name }}</h3>
                  <span class="created-meta">Registered {{ t.createdAt | date:'mediumDate' }}</span>
                </div>
              </div>
              <div class="info-list">
                @if (t.email) {
                  <div class="info-item">
                    <mat-icon class="item-icon">email</mat-icon>
                    <span>{{ t.email }}</span>
                  </div>
                }
                <div class="info-item">
                  <mat-icon class="item-icon">phone</mat-icon>
                  <span>{{ t.contactPhone || 'No contact phone' }}</span>
                </div>
                <div class="info-item">
                  <mat-icon class="item-icon">location_on</mat-icon>
                  <span class="address-text" [matTooltip]="formatFullAddress(t)">{{ formatFullAddress(t) || 'Address not configured' }}</span>
                </div>
                @if (t.website) {
                  <div class="info-item">
                    <mat-icon class="item-icon">language</mat-icon>
                    <span style="color:#2563eb;">{{ t.website }}</span>
                  </div>
                }
              </div>
              <div class="metrics-strip">
                <div class="metric-cell">
                  <span class="metric-count">{{ t.studentCount }}</span>
                  <span class="metric-lbl">Students</span>
                </div>
                <div class="metric-divider"></div>
                <div class="metric-cell">
                  <span class="metric-count">{{ t.batchCount }}</span>
                  <span class="metric-lbl">Batches</span>
                </div>
                <div class="metric-divider"></div>
                <div class="metric-cell">
                  <span class="metric-count">
                    <mat-icon class="wa-icon" [class.wa-ready]="!!t.whatsAppPhoneId">
                      {{ t.whatsAppPhoneId ? 'verified' : 'pending' }}
                    </mat-icon>
                  </span>
                  <span class="metric-lbl">WhatsApp</span>
                </div>
                <div class="metric-divider"></div>
                <div class="metric-cell" [matTooltip]="t.upiId ? 'UPI Active: ' + t.upiId : 'UPI Gateway Not Configured'">
                  <span class="metric-count">
                    <mat-icon class="upi-status-icon" [style.color]="t.upiId && t.upiQrEnabled !== false ? '#16a34a' : '#94a3b8'">
                      {{ t.upiId && t.upiQrEnabled !== false ? 'qr_code_2' : 'qr_code_scanner' }}
                    </mat-icon>
                  </span>
                  <span class="metric-lbl">UPI Pay</span>
                </div>
              </div>
              <!-- Subscription Plan & Quota Details Strip -->
              <div class="subscription-strip" style="display:flex; justify-content:space-between; align-items:center; background:#f8fafc; border:1px solid #e2e8f0; padding:8px 12px; border-radius:8px; margin: 4px 0 6px;">
                <div style="display:flex; align-items:center; gap:6px;">
                  <mat-icon style="font-size:18px; width:18px; height:18px; color:#2563eb;">verified_user</mat-icon>
                  <strong style="color:#1e3a8a; font-size:12px;">{{ t.subscriptionPlan || 'FreeTrial' }}</strong>
                  <span [style.background]="t.subscriptionStatus === 'Active' ? '#dcfce7' : '#e0f2fe'"
                    [style.color]="t.subscriptionStatus === 'Active' ? '#15803d' : '#0369a1'"
                    style="font-size:10px; font-weight:700; padding:2px 6px; border-radius:12px;">
                    {{ t.subscriptionStatus || 'TrialActive' }}
                  </span>
                </div>
                @if (t.trialEndDate) {
                  <span style="font-size:11px; color:#64748b; font-weight:600;">
                    {{ getTrialDaysText(t) }}
                  </span>
                }
              </div>
              <div class="tenant-limits-row">
                <span class="limit-badge">
                  <mat-icon>groups</mat-icon>
                  <span>Max Students: <strong>{{ t.maxStudentsLimit || 50 }}</strong></span>
                </span>
                <span class="limit-badge">
                  <mat-icon>apartment</mat-icon>
                  <span>Max Branches: <strong>{{ t.maxBranchesLimit || 1 }}</strong></span>
                </span>
                <span class="limit-badge"
                  [style.background]="t.allowMultiBranch ? '#ecfdf5' : '#fef2f2'"
                  [style.color]="t.allowMultiBranch ? '#047857' : '#b91c1c'"
                  [style.borderColor]="t.allowMultiBranch ? '#a7f3d0' : '#fecaca'">
                  <mat-icon>{{ t.allowMultiBranch ? 'lock_open' : 'lock' }}</mat-icon>
                  <span>{{ t.allowMultiBranch ? 'Multi-Branch On' : 'Single Branch' }}</span>
                </span>
                <span class="limit-badge"
                  [style.background]="t.allowCustomerBiometricDeviceManage ? '#ecfdf5' : '#eff6ff'"
                  [style.color]="t.allowCustomerBiometricDeviceManage ? '#047857' : '#1e40af'"
                  [style.borderColor]="t.allowCustomerBiometricDeviceManage ? '#a7f3d0' : '#bfdbfe'">
                  <mat-icon>fingerprint</mat-icon>
                  <span>Devices: <strong>{{ t.maxBiometricDevicesLimit || 1 }}</strong> ({{ t.allowCustomerBiometricDeviceManage ? 'Customer On' : 'Platform Locked' }})</span>
                </span>
              </div>
              <div class="tenant-modules-strip">
                @if (isTenantModuleActive(t, 'school')) {
                  <span class="mod-pill school" matTooltip="School Module Active">
                    <mat-icon>school</mat-icon>
                    <span>School</span>
                  </span>
                }
                @if (isTenantModuleActive(t, 'coaching')) {
                  <span class="mod-pill coaching" matTooltip="Coaching Module Active">
                    <mat-icon>menu_book</mat-icon>
                    <span>Coaching</span>
                  </span>
                }
                @if (isTenantModuleActive(t, 'hostel')) {
                  <span class="mod-pill hostel" matTooltip="Hostel Module Active">
                    <mat-icon>hotel</mat-icon>
                    <span>Hostel</span>
                  </span>
                }
                @if (isTenantModuleActive(t, 'library')) {
                  <span class="mod-pill library" matTooltip="Library Module Active">
                    <mat-icon>local_library</mat-icon>
                    <span>Library</span>
                  </span>
                }
                @if (isTenantModuleActive(t, 'transport')) {
                  <span class="mod-pill transport" matTooltip="Transport Module Active">
                    <mat-icon>directions_bus</mat-icon>
                    <span>Transport</span>
                  </span>
                }
              </div>
              <div class="card-actions" [class.two-col]="!isSuperAdmin" [class.four-col]="isSuperAdmin">
                <button class="card-action-btn edit-btn" (click)="openEditModal(t)" [matTooltip]="isSuperAdmin ? 'Configure Institute Settings' : 'Edit Institute Profile'" matTooltipPosition="above" [attr.aria-label]="isSuperAdmin ? 'Configure Institute' : 'Edit Profile'" matButton="filled">
                  <mat-icon>tune</mat-icon>
                </button>
                <button class="card-action-btn upi-action-btn" (click)="openUpiModal(t)" matTooltip="Configure Dynamic UPI QR &amp; Gateway" matTooltipPosition="above" aria-label="Configure Dynamic UPI QR &amp; Gateway" matButton="filled">
                  <mat-icon class="upi-btn-icon">qr_code_2</mat-icon>
                </button>
                @if (isSuperAdmin) {
                  <button class="card-action-btn bio-action-btn" (click)="openTenantBiometricTerminalsModal(t)" matTooltip="Manage Customer Biometric Terminals" matTooltipPosition="above" aria-label="Manage Customer Biometric Terminals" matButton="filled">
                    <mat-icon>fingerprint</mat-icon>
                  </button>
                  <button class="card-action-btn status-btn" [class.deactivate-btn]="t.isActive" [class.activate-btn]="!t.isActive" (click)="toggleStatus(t)" [matTooltip]="t.isActive ? 'Deactivate Institute Access' : 'Activate Institute Access'" matTooltipPosition="above" [attr.aria-label]="t.isActive ? 'Deactivate Institute Access' : 'Activate Institute Access'" matButton="filled">
                    <mat-icon>{{ t.isActive ? 'pause_circle' : 'play_circle' }}</mat-icon>
                  </button>
                }
              </div>
            </mat-card>
          }
          @if (filteredTenants.length === 0 && !loading) {
            <div class="empty-state">
              <mat-icon class="empty-icon">domain_disabled</mat-icon>
              <h3>No Coaching Institutes Found</h3>
              <p>No institutes match your search or no tenants have been provisioned yet.</p>
              @if (isSuperAdmin) {
                <button color="primary" (click)="openCreateModal()" matButton="filled">Provision First Institute</button>
              }
            </div>
          }
        </div>
      }
    
      <!-- Create / Edit Modal Backdrop (Clicks outside do NOT close modal to prevent accidental data loss) -->
      @if (showModal) {
        <div class="modal-backdrop">
          <div class="modal-dialog" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <div class="modal-title-group">
                <div class="header-icon-box" [style.background]="activeModalTab === 'upi' ? '#059669' : '#2563eb'">
                  @if (!isEditing) {
                    <mat-icon>add_business</mat-icon>
                  }
                  @if (isEditing && activeModalTab === 'profile') {
                    <mat-icon>business</mat-icon>
                  }
                  @if (isEditing && activeModalTab === 'upi') {
                    <mat-icon>qr_code_2</mat-icon>
                  }
                  @if (isEditing && activeModalTab === 'whatsapp') {
                    <mat-icon>chat</mat-icon>
                  }
                  @if (isEditing && activeModalTab === 'modules') {
                    <mat-icon>hub</mat-icon>
                  }
                </div>
                <div class="modal-title-texts">
                  @if (!isEditing) {
                    <h3>Provision New Institute</h3>
                  }
                  @if (isEditing && activeModalTab === 'profile') {
                    <h3>{{ isSuperAdmin ? 'Configure Institute' : 'Edit Institute Profile' }}</h3>
                  }
                  @if (isEditing && activeModalTab === 'upi') {
                    <h3>Dynamic UPI Gateway</h3>
                  }
                  @if (isEditing && activeModalTab === 'whatsapp') {
                    <h3>WhatsApp API Integration</h3>
                  }
                  @if (isEditing && activeModalTab === 'modules') {
                    <h3>Modules &amp; Licensing</h3>
                  }
                  @if (!isEditing) {
                    <p>Deploy a new multi-tenant instance</p>
                  }
                  @if (isEditing && activeModalTab === 'profile') {
                    <p>Institute branding, contact phone &amp; campus address</p>
                  }
                  @if (isEditing && activeModalTab === 'upi') {
                    <p>0% fee direct bank settlements via UPI QR</p>
                  }
                  @if (isEditing && activeModalTab === 'whatsapp') {
                    <p>Automated digital fee receipts &amp; parent alerts</p>
                  }
                  @if (isEditing && activeModalTab === 'modules') {
                    <p>Manage active modules &amp; student/branch limits</p>
                  }
                </div>
              </div>
              <div class="modal-header-actions">
                @if (isEditing && activeModalTab !== 'profile') {
                  <button
                    type="button"
                    class="header-back-btn app-button-cancel"
                    (click)="activeModalTab = 'profile'"
                    matTooltip="Return to Institute Profile" matButton="filled">
                    <mat-icon>arrow_back</mat-icon>
                    <span class="back-text">Back</span>
                  </button>
                }
                <button (click)="closeModal()" class="close-btn" matTooltip="Close dialog" mat-icon-button>
                  <mat-icon>close</mat-icon>
                </button>
              </div>
            </div>
            <!-- Smart Modal Navigation Tabs (When Editing) -->
            @if (isEditing) {
              <div class="modal-nav-tabs">
                <button
                  type="button"
                  class="modal-tab-btn"
                  [class.active]="activeModalTab === 'profile'"
                  (click)="activeModalTab = 'profile'" matButton="filled">
                  <mat-icon>business</mat-icon>
                  <span>Profile &amp; Contact</span>
                </button>
                <button
                  type="button"
                  class="modal-tab-btn upi-tab"
                  [class.active]="activeModalTab === 'upi'"
                  (click)="activeModalTab = 'upi'" matButton="filled">
                  <mat-icon class="tab-upi-icon">qr_code_2</mat-icon>
                  <span>Dynamic UPI Gateway</span>
                  @if (tenantForm.get('upiId')?.value) {
                    <span class="tab-status-dot online" matTooltip="UPI Gateway Configured &amp; Active"></span>
                  }
                  @if (!tenantForm.get('upiId')?.value) {
                    <span class="tab-status-badge warn">Setup</span>
                  }
                </button>
                <button
                  type="button"
                  class="modal-tab-btn"
                  [class.active]="activeModalTab === 'whatsapp'"
                  (click)="activeModalTab = 'whatsapp'" matButton="filled">
                  <mat-icon>chat</mat-icon>
                  <span>WhatsApp Cloud API</span>
                  @if (tenantForm.get('whatsAppPhoneId')?.value) {
                    <span class="tab-status-dot online" matTooltip="WhatsApp Configured"></span>
                  }
                </button>
                <button
                  type="button"
                  class="modal-tab-btn"
                  [class.active]="activeModalTab === 'modules'"
                  (click)="activeModalTab = 'modules'" matButton="filled">
                  <mat-icon>hub</mat-icon>
                  <span>Modules &amp; Licensing</span>
                </button>
              </div>
            }
            <form [formGroup]="tenantForm" (ngSubmit)="saveTenant()" class="modal-body">
              <!-- TAB 1: Profile & Contact -->
              @if (!isEditing || activeModalTab === 'profile') {
                <div class="tab-pane">
                  <!-- Branding & Official Assets Upload Deck (Logo, Official Seal & Digital Signature) -->
                  <div class="branding-assets-deck">
                    <!-- 1. Institute Logo / Emblem -->
                    <div class="asset-card">
                      <div class="asset-header">
                        <span class="asset-title">Institute Logo</span>
                        <span class="asset-tag">Header &amp; ID</span>
                      </div>
                      <div class="asset-body">
                        <div class="asset-preview-box">
                          @if (profilePhotoPreview) {
                            <img [src]="getPhotoUrl(profilePhotoPreview)" alt="Logo Preview" class="asset-img logo-img">
                          }
                          @if (!profilePhotoPreview) {
                            <mat-icon class="asset-placeholder-icon">school</mat-icon>
                          }
                        </div>
                        <div class="asset-actions">
                          <label class="asset-upload-btn">
                            <mat-icon>cloud_upload</mat-icon>
                            <span>{{ profilePhotoPreview ? 'Change' : 'Upload' }}</span>
                            <input type="file" accept="image/*" (change)="onFileSelected($event)" style="display:none;">
                          </label>
                          @if (profilePhotoPreview) {
                            <button type="button" color="warn" class="remove-asset-btn app-button-delete" (click)="removePhoto()" matButton="filled">
                              <mat-icon>delete_outline</mat-icon>
                              <span>Remove</span>
                            </button>
                          }
                        </div>
                      </div>
                      <span class="asset-hint">Square PNG/JPG • Header &amp; Cards</span>
                    </div>
                    <!-- 2. Official Seal / Rubber Stamp (मुहर) -->
                    <div class="asset-card seal-card">
                      <div class="asset-header">
                        <span class="asset-title">Official Seal (मुहर / Stamp)</span>
                        <button type="button" class="library-toggle-pill seal-pill" (click)="showSealsLibrary = !showSealsLibrary" [matTooltip]="'View & Manage all saved seals (' + savedSeals.length + ')'" matButton="filled">
                          <mat-icon class="pill-icon">collections_bookmark</mat-icon>
                          <span>Vault ({{ savedSeals.length }})</span>
                          <mat-icon class="pill-arrow">{{ showSealsLibrary ? 'expand_less' : 'expand_more' }}</mat-icon>
                        </button>
                      </div>
                      <div class="asset-body">
                        <div class="asset-preview-box seal-preview-box">
                          @if (officialSealPreview) {
                            <img [src]="getPhotoUrl(officialSealPreview)" alt="Official Seal" class="asset-img seal-img">
                          }
                          @if (!officialSealPreview) {
                            <mat-icon class="asset-placeholder-icon seal-ph">verified</mat-icon>
                          }
                        </div>
                        <div class="asset-actions">
                          <button type="button" color="primary" class="generator-btn seal-gen-btn" (click)="openStampMaker()" matTooltip="Create circular/oval digital rubber stamp in real-time" matButton="filled">
                            <mat-icon>auto_awesome</mat-icon>
                            <span>Generate (मुहर बनाएं)</span>
                          </button>
                          <label class="asset-upload-btn seal-btn">
                            <mat-icon>upload_file</mat-icon>
                            <span>Upload File</span>
                            <input type="file" accept="image/png,image/jpeg,image/webp" (change)="onSealSelected($event)" style="display:none;">
                          </label>
                          @if (officialSealPreview) {
                            <button type="button" color="warn" class="remove-asset-btn app-button-delete" (click)="removeSeal()" matButton="filled">
                              <mat-icon>delete_outline</mat-icon>
                              <span>Remove</span>
                            </button>
                          }
                        </div>
                      </div>
                      <span class="asset-hint">Transparent circular PNG • Crisp &amp; sharp on all prints</span>
                      <!-- Multi-Seal Vault / Saved Presets Tray -->
                      @if (showSealsLibrary) {
                        <div class="asset-vault-tray">
                          <div class="vault-tray-header">
                            <span class="tray-title">Saved Seals Library (मुहरें):</span>
                            <button type="button" class="tray-add-btn" (click)="openStampMaker()" matButton="filled">
                              <mat-icon>add</mat-icon> New Seal
                            </button>
                          </div>
                          @if (savedSeals.length > 0) {
                            <div class="vault-items-grid">
                              @for (s of savedSeals; track s) {
                                <div
                                  class="vault-item-card"
                                  [class.active-default]="s.isDefault || s.url === officialSealPreview"
                                  (click)="selectDefaultSeal(s)">
                                  <div class="vault-item-thumb">
                                    @if (s.url) {
                                      <img [src]="getPhotoUrl(s.url)" alt="{{ s.title }}" (error)="$any($event.target).style.display='none'" />
                                    }
                                    @if (!s.url) {
                                      <mat-icon class="vault-fallback-icon">verified</mat-icon>
                                    }
                                  </div>
                                  <div class="vault-item-info">
                                    <span class="vault-item-name" [matTooltip]="s.title">{{ s.title }}</span>
                                    <span class="vault-status-badge" [class.is-default]="s.isDefault || s.url === officialSealPreview">
                                      {{ (s.isDefault || s.url === officialSealPreview) ? '★ Default (लागू)' : 'Click to Apply' }}
                                    </span>
                                  </div>
                                  <button type="button" class="vault-del-btn" (click)="deleteSeal(s, $event)" matTooltip="Delete from library" aria-label="Delete" mat-icon-button>
                                    <mat-icon>close</mat-icon>
                                  </button>
                                </div>
                              }
                            </div>
                          }
                          @if (savedSeals.length === 0) {
                            <p class="empty-tray-msg">No additional seals saved yet. Click "+ New Seal" to generate one.</p>
                          }
                        </div>
                      }
                    </div>
                    <!-- 3. Authority / Principal Digital Signature -->
                    <div class="asset-card sign-card">
                      <div class="asset-header">
                        <span class="asset-title">Principal / Controller Sign</span>
                        <button type="button" class="library-toggle-pill sign-pill" (click)="showSignaturesLibrary = !showSignaturesLibrary" [matTooltip]="'View & Manage all saved signatures (' + savedSignatures.length + ')'" matButton="filled">
                          <mat-icon class="pill-icon">collections_bookmark</mat-icon>
                          <span>Vault ({{ savedSignatures.length }})</span>
                          <mat-icon class="pill-arrow">{{ showSignaturesLibrary ? 'expand_less' : 'expand_more' }}</mat-icon>
                        </button>
                      </div>
                      <div class="asset-body">
                        <div class="asset-preview-box sign-preview-box">
                          @if (digitalSignaturePreview) {
                            <img [src]="getPhotoUrl(digitalSignaturePreview)" alt="Digital Signature" class="asset-img sign-img">
                          }
                          @if (!digitalSignaturePreview) {
                            <mat-icon class="asset-placeholder-icon sign-ph">draw</mat-icon>
                          }
                        </div>
                        <div class="asset-actions">
                          <button type="button" color="primary" class="generator-btn sign-gen-btn" (click)="openSignatureStudio()" matTooltip="Draw or generate cursive digital signature in real-time" matButton="filled">
                            <mat-icon>draw</mat-icon>
                            <span>Create / Draw (साइन बनाएं)</span>
                          </button>
                          <label class="asset-upload-btn sign-btn">
                            <mat-icon>upload_file</mat-icon>
                            <span>Upload File</span>
                            <input type="file" accept="image/png,image/jpeg,image/webp" (change)="onSignatureSelected($event)" style="display:none;">
                          </label>
                          @if (digitalSignaturePreview) {
                            <button type="button" color="warn" class="remove-asset-btn app-button-delete" (click)="removeSignature()" matButton="filled">
                              <mat-icon>delete_outline</mat-icon>
                              <span>Remove</span>
                            </button>
                          }
                        </div>
                      </div>
                      <span class="asset-hint">Transparent PNG sign • Marksheets, Admit Cards &amp; Certificates</span>
                      <!-- Multi-Signature Vault / Saved Presets Tray -->
                      @if (showSignaturesLibrary) {
                        <div class="asset-vault-tray">
                          <div class="vault-tray-header">
                            <span class="tray-title">Saved Signatures Library (हस्ताक्षर):</span>
                            <button type="button" class="tray-add-btn" (click)="openSignatureStudio()" matButton="filled">
                              <mat-icon>add</mat-icon> New Sign
                            </button>
                          </div>
                          @if (savedSignatures.length > 0) {
                            <div class="vault-items-grid">
                              @for (sg of savedSignatures; track sg) {
                                <div
                                  class="vault-item-card"
                                  [class.active-default]="sg.isDefault || sg.url === digitalSignaturePreview"
                                  (click)="selectDefaultSignature(sg)">
                                  <div class="vault-item-thumb sign-thumb">
                                    @if (sg.url) {
                                      <img [src]="getPhotoUrl(sg.url)" alt="{{ sg.title }}" (error)="$any($event.target).style.display='none'" />
                                    }
                                    @if (!sg.url) {
                                      <mat-icon class="vault-fallback-icon">draw</mat-icon>
                                    }
                                  </div>
                                  <div class="vault-item-info">
                                    <span class="vault-item-name" [matTooltip]="sg.title">{{ sg.title }}</span>
                                    <span class="vault-status-badge" [class.is-default]="sg.isDefault || sg.url === digitalSignaturePreview">
                                      {{ (sg.isDefault || sg.url === digitalSignaturePreview) ? '★ Default (लागू)' : 'Click to Apply' }}
                                    </span>
                                  </div>
                                  <button type="button" class="vault-del-btn" (click)="deleteSignature(sg, $event)" matTooltip="Delete from library" aria-label="Delete" mat-icon-button>
                                    <mat-icon>close</mat-icon>
                                  </button>
                                </div>
                              }
                            </div>
                          }
                          @if (savedSignatures.length === 0) {
                            <p class="empty-tray-msg">No additional signatures saved yet. Click "+ New Sign" to draw or generate one.</p>
                          }
                        </div>
                      }
                    </div>
                  </div>
                  <div class="form-grid">
                    <!-- Code (Only for new) -->
                    @if (!isEditing) {
                      <mat-form-field appearance="outline" class="span-1">
                        <mat-label>Company / Institute Code (Unique)</mat-label>
                        <input matInput formControlName="code" placeholder="e.g. INST01, CAMPUS" (input)="onCodeInput($event)">
                        <mat-icon matSuffix>vpn_key</mat-icon>
                        <mat-hint>Used by users to sign in</mat-hint>
                        @if (tenantForm.get('code')?.hasError('required')) {
                          <mat-error>Code is required</mat-error>
                        }
                      </mat-form-field>
                    }
                    <!-- Name -->
                    <mat-form-field appearance="outline" [class.span-2]="isEditing" [class.span-1]="!isEditing">
                      <mat-label>Institute Name *</mat-label>
                      <input matInput formControlName="name" placeholder="e.g. Registered Institute Name">
                      <mat-icon matSuffix>school</mat-icon>
                      @if (tenantForm.get('name')?.hasError('required')) {
                        <mat-error>Name is required</mat-error>
                      }
                    </mat-form-field>
                    <!-- Email -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>Official Email</mat-label>
                      <input matInput type="email" formControlName="email" placeholder="e.g. info@institute.edu.in">
                      <mat-icon matSuffix>email</mat-icon>
                      @if (tenantForm.get('email')?.hasError('email')) {
                        <mat-error>Invalid email address</mat-error>
                      }
                    </mat-form-field>
                    <!-- Phone -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>Contact Phone / Mobile</mat-label>
                      <input matInput formControlName="contactPhone" placeholder="e.g. +91 9876543210">
                      <mat-icon matSuffix>phone</mat-icon>
                    </mat-form-field>
                    <!-- Website -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>Website / Portal URL</mat-label>
                      <input matInput formControlName="website" placeholder="e.g. https://www.institute.edu.in">
                      <mat-icon matSuffix>language</mat-icon>
                    </mat-form-field>
                    <!-- Affiliation / Registration No. -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>Affiliation / Registration No.</mat-label>
                      <input matInput formControlName="affiliationNumber" placeholder="e.g. CBSE/2026/0491 or Reg. No.">
                      <mat-icon matSuffix>verified</mat-icon>
                    </mat-form-field>
                    <!-- Established Year -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>Established Year</mat-label>
                      <input matInput formControlName="establishedYear" placeholder="e.g. 2015">
                      <mat-icon matSuffix>calendar_today</mat-icon>
                    </mat-form-field>
                    <!-- Address -->
                    <mat-form-field appearance="outline" class="span-2">
                      <mat-label>Campus Street Address</mat-label>
                      <input matInput formControlName="address" placeholder="e.g. Main Campus Road, City">
                      <mat-icon matSuffix>location_on</mat-icon>
                    </mat-form-field>
                    <!-- City -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>City / District</mat-label>
                      <input matInput formControlName="city" placeholder="e.g. Patna / Siwan">
                      <mat-icon matSuffix>apartment</mat-icon>
                    </mat-form-field>
                    <!-- State -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>State</mat-label>
                      <input matInput formControlName="state" placeholder="e.g. Bihar / UP">
                      <mat-icon matSuffix>map</mat-icon>
                    </mat-form-field>
                    <!-- Pincode -->
                    <mat-form-field appearance="outline" class="span-1">
                      <mat-label>PIN Code (Pincode)</mat-label>
                      <input matInput formControlName="pincode" placeholder="e.g. 841301" maxlength="10">
                      <mat-icon matSuffix>pin_drop</mat-icon>
                    </mat-form-field>
                  </div>
                </div>
              }
              <!-- TAB 2: Dynamic UPI Payment Gateway -->
              @if (isEditing && activeModalTab === 'upi') {
                <div class="tab-pane">
                  <!-- Live Status & Gateway Intro Banner -->
                  <div class="upi-config-banner">
                    <div class="upi-banner-icon">
                      <mat-icon>{{ tenantForm.get('upiId')?.value ? 'verified' : 'account_balance_wallet' }}</mat-icon>
                    </div>
                    <div class="upi-banner-text">
                      <div class="upi-banner-header">
                        <strong>Zero-Cost Bharat Dynamic UPI Gateway (Direct Bank-to-Bank)</strong>
                        <span class="upi-live-badge" [class.active]="!!tenantForm.get('upiId')?.value">
                          <mat-icon style="font-size:12px; width:12px; height:12px; vertical-align:middle; margin-right:3px;">{{ tenantForm.get('upiId')?.value ? 'check_circle' : 'pending' }}</mat-icon><span>{{ tenantForm.get('upiId')?.value ? 'Active: ' + tenantForm.get('upiId')?.value : 'Setup Required' }}</span>
                        </span>
                      </div>
                      <p>All student fee payments made via GPay, PhonePe, Paytm, or BHIM settle <strong>instantly into your institute bank account</strong> with zero middleman gateway commission.</p>
                    </div>
                  </div>
                  <!-- Two-Column Layout for Spacious Wide Popup -->
                  <div class="upi-two-col-layout">
                    <!-- Left Column: Inputs & Controls -->
                    <div class="upi-col-fields">
                      <!-- Institute VPA -->
                      <mat-form-field appearance="outline" class="w-100">
                        <mat-label>Institute / Campus UPI ID (VPA)</mat-label>
                        <input
                          matInput
                          formControlName="upiId"
                          placeholder="e.g. institute@sbi or merchant@upi"
                          autocomplete="off"
                          />
                          <mat-icon matPrefix class="field-icon">alternate_email</mat-icon>
                          <mat-hint>The official UPI ID linked directly to your school/coaching bank account</mat-hint>
                        </mat-form-field>
                        <div class="form-grid-inner">
                          <!-- Payee Display Name -->
                          <mat-form-field appearance="outline">
                            <mat-label>Payee / Merchant Business Name</mat-label>
                            <input
                              matInput
                              formControlName="upiMerchantName"
                              placeholder="e.g. Registered Merchant Name"
                              autocomplete="off"
                              />
                              <mat-icon matPrefix class="field-icon">business</mat-icon>
                              <mat-hint>Verified name on payer app</mat-hint>
                            </mat-form-field>
                            <!-- MCC Code (Locked to 8211) -->
                            <mat-form-field appearance="outline">
                              <mat-label>Merchant Category Code (MCC)</mat-label>
                              <input
                                matInput
                                formControlName="upiMerchantCode"
                                placeholder="8211"
                                [readonly]="true"
                                />
                                <mat-icon matSuffix matTooltip="Locked to 8211 (Official NPCI Standard Code for Educational Services)" style="font-size:18px; color:#64748b;">lock</mat-icon>
                                <mat-hint class="single-line-hint" matTooltip="Official NPCI Standard Code (Fixed: 8211)">Official NPCI Standard Code (Fixed: 8211)</mat-hint>
                              </mat-form-field>
                            </div>
                            <!-- Company Settlement Bank Account Details (Mapped to Tenant & Branches) -->
                            <div class="bank-account-setup-card">
                              <div class="bank-card-header">
                                <div class="header-left">
                                  <mat-icon class="bank-card-icon">account_balance</mat-icon>
                                  <div class="header-titles">
                                    <strong class="title">Company Settlement Bank Account</strong>
                                    <span class="sub">Official Institute Bank details for NPCI direct settlements &amp; audit records</span>
                                  </div>
                                </div>
                                @if (tenantForm.get('bankAccountNumber')?.value && !tenantForm.get('bankAccountNumber')?.invalid) {
                                  <span class="verified-pill">
                                    <mat-icon style="font-size:13px; width:13px; height:13px; vertical-align:middle; margin-right:3px;">check_circle</mat-icon>
                                    <span>Standard Verified</span>
                                  </span>
                                }
                              </div>
                              <div class="form-grid-inner">
                                <!-- Bank Name with Autocomplete of Popular Indian Banks -->
                                <mat-form-field appearance="outline">
                                  <mat-label>Bank Name</mat-label>
                                  <input
                                    matInput
                                    formControlName="bankName"
                                    placeholder="e.g. State Bank of India"
                                    [matAutocomplete]="autoBank"
                                    autocomplete="off"
                                    />
                                    <mat-icon matPrefix class="field-icon">account_balance</mat-icon>
                                    <mat-autocomplete #autoBank="matAutocomplete">
                                      @for (b of filteredBanks; track b) {
                                        <mat-option [value]="b">{{ b }}</mat-option>
                                      }
                                    </mat-autocomplete>
                                    <mat-hint class="single-line-hint" matTooltip="Bank where school/coaching account is maintained">Bank where account is maintained</mat-hint>
                                  </mat-form-field>
                                  <!-- Account Type -->
                                  <mat-form-field appearance="outline">
                                    <mat-label>Account Type</mat-label>
                                    <mat-select formControlName="bankAccountType">
                                      <mat-option value="Current">Current Account (Institutional)</mat-option>
                                      <mat-option value="Savings">Savings Account</mat-option>
                                      <mat-option value="OD/CC">Cash Credit / Overdraft (CC/OD)</mat-option>
                                    </mat-select>
                                    <mat-icon matPrefix class="field-icon">account_box</mat-icon>
                                    <mat-hint class="single-line-hint" matTooltip="Institutional standard is Current A/C">Institutional standard: Current A/C</mat-hint>
                                  </mat-form-field>
                                </div>
                                <div class="form-grid-inner">
                                  <!-- Bank Account Number -->
                                  <mat-form-field appearance="outline">
                                    <mat-label>Bank Account Number</mat-label>
                                    <input
                                      matInput
                                      formControlName="bankAccountNumber"
                                      placeholder="9 to 18 digits Account No"
                                      (input)="onAccountNumberInput($event)"
                                      maxlength="18"
                                      autocomplete="off"
                                      />
                                      <mat-icon matPrefix class="field-icon">credit_card</mat-icon>
                                      <mat-hint class="single-line-hint" matTooltip="9 to 18 digits numeric account number">9 to 18 numeric digits</mat-hint>
                                      @if (tenantForm.get('bankAccountNumber')?.hasError('pattern')) {
                                        <mat-error>
                                          Must be 9 to 18 numeric digits
                                        </mat-error>
                                      }
                                    </mat-form-field>
                                    <!-- Confirm Account Number -->
                                    <mat-form-field appearance="outline">
                                      <mat-label>Confirm Account Number</mat-label>
                                      <input
                                        matInput
                                        formControlName="confirmAccountNumber"
                                        placeholder="Re-enter to verify"
                                        (input)="onConfirmAccountNumberInput($event)"
                                        maxlength="18"
                                        autocomplete="off"
                                        />
                                        <mat-icon matPrefix class="field-icon">verified</mat-icon>
                                        <mat-hint class="single-line-hint" matTooltip="Re-type account number to prevent typo errors">Re-type to prevent typo errors</mat-hint>
                                        @if (tenantForm.get('confirmAccountNumber')?.hasError('mismatch')) {
                                          <mat-error>
                                            Account numbers do not match
                                          </mat-error>
                                        }
                                      </mat-form-field>
                                    </div>
                                    <div class="form-grid-inner">
                                      <!-- Bank IFSC Code -->
                                      <mat-form-field appearance="outline">
                                        <mat-label>Bank IFSC Code</mat-label>
                                        <input
                                          matInput
                                          formControlName="bankIfscCode"
                                          placeholder="e.g. SBIN0001234"
                                          (input)="onIfscInput($event)"
                                          maxlength="11"
                                          style="text-transform: uppercase; font-family: monospace; font-weight: 600;"
                                          autocomplete="off"
                                          />
                                          <mat-icon matPrefix class="field-icon">pin</mat-icon>
                                          <mat-hint class="single-line-hint" matTooltip="11-character RBI standard code (e.g. SBIN0001234)">11-character RBI standard code</mat-hint>
                                          @if (tenantForm.get('bankIfscCode')?.hasError('pattern')) {
                                            <mat-error>
                                              Invalid IFSC (e.g. SBIN0001234)
                                            </mat-error>
                                          }
                                        </mat-form-field>
                                        <!-- Bank Branch Location -->
                                        <mat-form-field appearance="outline">
                                          <mat-label>Bank Branch / City</mat-label>
                                          <input
                                            matInput
                                            formControlName="bankBranch"
                                            placeholder="e.g. Main Branch, Patna"
                                            autocomplete="off"
                                            />
                                            <mat-icon matPrefix class="field-icon">location_city</mat-icon>
                                            <mat-hint class="single-line-hint" matTooltip="Bank branch location or city">Branch location or city</mat-hint>
                                          </mat-form-field>
                                        </div>
                                        <!-- Account Holder Legal Beneficiary Name -->
                                        <mat-form-field appearance="outline" class="w-100">
                                          <mat-label>Account Holder / Beneficiary Name</mat-label>
                                          <input
                                            matInput
                                            formControlName="bankAccountHolderName"
                                            placeholder="e.g. Registered Educational Trust Name"
                                            autocomplete="off"
                                            />
                                            <mat-icon matPrefix class="field-icon">badge</mat-icon>
                                            <mat-hint class="single-line-hint" matTooltip="Official beneficiary legal title registered with bank">Official beneficiary title registered with bank</mat-hint>
                                          </mat-form-field>
                                        </div>
                                        <!-- Toggles Card -->
                                        <div class="toggles-card">
                                          <div class="toggle-item">
                                            <div class="toggle-text">
                                              <strong class="toggle-title">Enable Dynamic UPI QR on Invoices &amp; Receipts</strong>
                                              <p class="toggle-sub">Shows instant scan &amp; pay QR codes on student portals, fee counters, and public receipt links.</p>
                                            </div>
                                            <mat-slide-toggle formControlName="upiQrEnabled" color="primary"></mat-slide-toggle>
                                          </div>
                                          <div class="toggle-item">
                                            <div class="toggle-text">
                                              <strong class="toggle-title">Automated UTR Verification &amp; Instant Settlement</strong>
                                              <p class="toggle-sub">When parents submit a valid 12-digit UTR, automatically clear invoice dues, settle in Day Book, and generate receipt.</p>
                                            </div>
                                            <mat-slide-toggle formControlName="upiAutoVerify" color="primary"></mat-slide-toggle>
                                          </div>
                                        </div>
                                      </div>
                                      <!-- Right Column: Interactive Live Preview Card -->
                                      <div class="upi-col-preview">
                                        <div class="upi-preview-card">
                                          <div class="preview-header">
                                            <span class="preview-title">
                                              <mat-icon>smartphone</mat-icon>
                                              <span>Payer Screen Live Preview</span>
                                            </span>
                                            <span class="commission-pill">0% Fee (NPCI)</span>
                                          </div>
                                          <div class="preview-body">
                                            <div class="preview-details">
                                              <div class="preview-row">
                                                <span class="lbl">Payee:</span>
                                                <strong class="val">{{ tenantForm.get('upiMerchantName')?.value || tenantForm.get('name')?.value || 'Your Institute Name' }}</strong>
                                              </div>
                                              <div class="preview-row">
                                                <span class="lbl">UPI VPA:</span>
                                                <span class="vpa-tag">{{ tenantForm.get('upiId')?.value || 'upi-id@bank (enter on left)' }}</span>
                                              </div>
                                              <div class="preview-row">
                                                <span class="lbl">Category:</span>
                                                <span class="val">8211 (Educational Services)</span>
                                              </div>
                                              <div class="preview-row">
                                                <span class="lbl">Direct Bank:</span>
                                                <span class="val" style="color:#16a34a; font-weight:700;">Instant Direct Credit</span>
                                              </div>
                                              @if (tenantForm.get('bankName')?.value) {
                                                <div class="preview-row">
                                                  <span class="lbl">Settlement Bank:</span>
                                                  <span class="val" style="font-weight:600; color:#0f172a;">{{ tenantForm.get('bankName')?.value }} ({{ getMaskedAccount() }})</span>
                                                </div>
                                              }
                                              @if (tenantForm.get('bankIfscCode')?.value) {
                                                <div class="preview-row">
                                                  <span class="lbl">Bank IFSC:</span>
                                                  <span class="val" style="font-family:monospace; font-weight:700; color:#1e40af;">{{ tenantForm.get('bankIfscCode')?.value }}</span>
                                                </div>
                                              }
                                              @if (tenantForm.get('bankAccountHolderName')?.value) {
                                                <div class="preview-row">
                                                  <span class="lbl">Beneficiary:</span>
                                                  <span class="val" style="font-weight:600;">{{ tenantForm.get('bankAccountHolderName')?.value }}</span>
                                                </div>
                                              }
                                            </div>
                                            <div class="supported-apps">
                                              <span class="apps-label">Supported Apps:</span>
                                              <div class="apps-badges">
                                                <span class="app-chip gpay">Google Pay</span>
                                                <span class="app-chip phonepe">PhonePe</span>
                                                <span class="app-chip paytm">Paytm</span>
                                                <span class="app-chip bhim">BHIM UPI</span>
                                                <span class="app-chip cred">CRED</span>
                                                <span class="app-chip any">Any UPI App</span>
                                              </div>
                                            </div>
                                            @if (tenantForm.get('bankAccountNumber')?.value) {
                                              <div class="settlement-verified-badge">
                                                <mat-icon>verified_user</mat-icon>
                                                <span>Direct NPCI Settlement Bank Mapped</span>
                                              </div>
                                            }
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                }
                                <!-- TAB 3: WhatsApp Cloud API & Fee Reminder Policy -->
                                @if (isEditing && activeModalTab === 'whatsapp') {
                                  <div class="tab-pane">
                                    <div class="wa-config-banner">
                                      <div class="wa-banner-icon">
                                        <mat-icon>chat</mat-icon>
                                      </div>
                                      <div class="wa-banner-text">
                                        <strong>Meta Cloud WhatsApp API &amp; Fee Reminder Policy</strong>
                                        <p>Configure per-tenant Meta Cloud API credentials, automated reminder date window, 24-hour dispatch quota, and approved utility template.</p>
                                      </div>
                                      @if (isSuperAdmin) {
                                        <div style="margin-left:auto; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                                          <span style="font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px;"
                                                [style.background]="waHasPermanentToken ? '#dcfce7' : '#fef3c7'"
                                                [style.color]="waHasPermanentToken ? '#166534' : '#92400e'">
                                            {{ waHasPermanentToken ? 'Token Active ✓' : 'No Token Saved' }}
                                          </span>
                                          <span style="font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px; background:#eff6ff; color:#1e40af;">
                                            24h Sent: {{ waSentLast24Hours }} / {{ tenantForm.get('whatsAppDailyMessageLimit')?.value || '∞' }}
                                          </span>
                                        </div>
                                      }
                                    </div>
                                    <div class="form-grid">
                                      <!-- WhatsApp Phone ID -->
                                      <mat-form-field appearance="outline">
                                        <mat-label>WhatsApp Phone Number ID</mat-label>
                                        <input matInput formControlName="whatsAppPhoneId" [placeholder]="isSuperAdmin ? 'e.g. 1515201251676027' : 'Managed by Platform Admin'">
                                        <mat-icon matPrefix>chat</mat-icon>
                                        <mat-hint>{{ isSuperAdmin ? 'Meta Cloud API Phone Number ID' : 'Managed by Platform Console (Read-only)' }}</mat-hint>
                                      </mat-form-field>
                                      <!-- WhatsApp Business Account ID -->
                                      <mat-form-field appearance="outline">
                                        <mat-label>WhatsApp Business Account (WABA) ID</mat-label>
                                        <input matInput formControlName="whatsAppWabaId" [placeholder]="isSuperAdmin ? 'e.g. 1177179778071228' : 'Managed by Platform Admin'">
                                        <mat-icon matPrefix>business</mat-icon>
                                        <mat-hint>{{ isSuperAdmin ? 'Meta Business WABA ID' : 'Managed by Platform Console (Read-only)' }}</mat-hint>
                                      </mat-form-field>
                                      <!-- WhatsApp Access Token -->
                                      <mat-form-field appearance="outline" class="span-2">
                                        <mat-label>WhatsApp Permanent Access Token</mat-label>
                                        <input matInput formControlName="whatsAppAccessToken" [type]="isSuperAdmin ? 'text' : 'password'" [placeholder]="isSuperAdmin ? (waHasPermanentToken ? 'Saved permanent token loaded' : 'Paste Meta Graph API System User Token') : (waHasPermanentToken ? 'Configured & Protected by Platform Admin' : 'Not configured yet')">
                                        <mat-icon matPrefix>security</mat-icon>
                                        @if (isSuperAdmin && tenantForm.get('whatsAppAccessToken')?.value) {
                                          <button type="button" mat-icon-button matSuffix
                                            (click)="copyWhatsAppToken()"
                                            [matTooltip]="waTokenCopied ? 'Copied!' : 'Copy Permanent Token'">
                                            <mat-icon [style.color]="waTokenCopied ? '#16a34a' : '#2563eb'">
                                              {{ waTokenCopied ? 'check_circle' : 'content_copy' }}
                                            </mat-icon>
                                          </button>
                                        }
                                        @if (!isSuperAdmin) {
                                          <mat-icon matSuffix style="color:#64748b;" matTooltip="Restricted to Platform Admin Console">lock</mat-icon>
                                        }
                                        <mat-hint>
                                          @if (isSuperAdmin) {
                                            {{ waHasPermanentToken ? 'Saved permanent token is populated above. You can copy it or replace it if rotating.' : 'System User Permanent Token from Meta Business Suite' }}
                                          } @else {
                                            Enabled exclusively on Platform Admin Console for security. Contact your SaaS provider to update Meta API credentials.
                                          }
                                        </mat-hint>
                                      </mat-form-field>

                                      @if (!isSuperAdmin) {
                                        <div class="span-2" style="padding:10px 14px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; display:flex; align-items:center; gap:10px; font-size:12.5px; color:#1e40af;">
                                          <mat-icon style="color:#2563eb; flex-shrink:0;">verified_user</mat-icon>
                                          <div>
                                            <strong>Platform Managed Credentials:</strong> Meta Cloud WhatsApp API credentials &amp; dispatch rules are securely configured and locked by your Platform Administrator.
                                          </div>
                                        </div>
                                      }

                                      @if (isSuperAdmin) {
                                        <div class="span-2" style="display:flex; gap:18px; flex-wrap:wrap; padding:10px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px;">
                                          <mat-slide-toggle formControlName="feeDueRemindersEnabled" color="primary">
                                            <strong>Fee Due Reminders</strong> (Daily 09:00 AM IST)
                                          </mat-slide-toggle>
                                          <mat-slide-toggle formControlName="dailyAbsenteeAlertEnabled" color="primary">
                                            <strong>Daily Absentee Alerts</strong> (10:30 AM IST)
                                          </mat-slide-toggle>
                                          <mat-slide-toggle formControlName="whatsAppFeeReceiptsEnabled" color="primary">
                                            <strong>Auto Fee Receipts</strong>
                                          </mat-slide-toggle>
                                          <mat-slide-toggle formControlName="feeDueVoiceNoteEnabled" color="primary">
                                            <strong>Attach AI Voice Note</strong>
                                          </mat-slide-toggle>
                                          <mat-slide-toggle formControlName="skipSundaysForWhatsApp" color="primary">
                                            <strong>Pause on Sundays</strong> (Skip Sunday Alerts)
                                          </mat-slide-toggle>
                                        </div>

                                        <mat-form-field appearance="outline">
                                          <mat-label>Reminder Window Start Day (1–28)</mat-label>
                                          <input matInput type="number" min="1" max="28" formControlName="feeDueReminderStartDay">
                                          <mat-icon matPrefix>date_range</mat-icon>
                                          <mat-hint>e.g. 5 (starts on 5th of month)</mat-hint>
                                        </mat-form-field>

                                        <mat-form-field appearance="outline">
                                          <mat-label>Reminder Window End Day (1–28)</mat-label>
                                          <input matInput type="number" min="1" max="28" formControlName="feeDueReminderEndDay">
                                          <mat-icon matPrefix>event_available</mat-icon>
                                          <mat-hint>e.g. 10 (stops after 10th of month)</mat-hint>
                                        </mat-form-field>

                                        <mat-form-field appearance="outline">
                                          <mat-label>Dispatch Start Time (IST)</mat-label>
                                          <input matInput type="time" formControlName="feeDueReminderStartTime">
                                          <mat-icon matPrefix>schedule</mat-icon>
                                          <mat-hint>Auto-send starts at this IST time (e.g. 09:00)</mat-hint>
                                        </mat-form-field>

                                        <mat-form-field appearance="outline">
                                          <mat-label>Dispatch End Time (IST)</mat-label>
                                          <input matInput type="time" formControlName="feeDueReminderEndTime">
                                          <mat-icon matPrefix>alarm_off</mat-icon>
                                          @if (isDispatchTimeRangeInvalid()) {
                                            <mat-hint style="color:#dc2626;font-weight:600;">End time must be after Start time (IST)</mat-hint>
                                          } @else {
                                            <mat-hint>No auto-send after this IST time (e.g. 11:00)</mat-hint>
                                          }
                                        </mat-form-field>

                                        <mat-form-field appearance="outline" class="span-2">
                                          <mat-label>24-Hour Daily Message Cap</mat-label>
                                          <input matInput type="number" min="0" formControlName="whatsAppDailyMessageLimit">
                                          <mat-icon matPrefix>speed</mat-icon>
                                          <mat-hint>Default: 250 per 24h (0 = Unlimited)</mat-hint>
                                        </mat-form-field>

                                        @let cyclePreview = getReminderCyclePreview();
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <span style="font-size:12.5px; font-weight:700; color:#1e3a8a; display:inline-flex; align-items:center; gap:6px;">
                                              <mat-icon style="font-size:18px;width:18px;height:18px;color:#2563eb;">tune</mat-icon>
                                              Reminder Frequency Mode (Any 1 Active Toggle)
                                            </span>
                                            <span style="font-size:11px; color:#475569;">Only 1 mode stays active at a time</span>
                                          </div>

                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:10px;">
                                            <div [style.borderColor]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'OncePerWindow' ? '#2563eb' : '#e2e8f0'"
                                                 [style.background]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'OncePerWindow' ? '#eff6ff' : '#ffffff'"
                                                 style="padding:10px 12px; border:1.5px solid #e2e8f0; border-radius:8px; display:flex; flex-direction:column; gap:4px;">
                                              <mat-slide-toggle
                                                color="primary"
                                                [checked]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'OncePerWindow'"
                                                (change)="selectReminderFrequencyToggle('OncePerWindow', $event)">
                                                <strong>1-Time in Window</strong>
                                              </mat-slide-toggle>
                                              <small style="color:#475569; padding-left:4px;">Day {{ cyclePreview.startDay }}–{{ cyclePreview.endDay }} me sirf 1 baar (No Duplicate)</small>
                                            </div>

                                            <div [style.borderColor]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'StartAndEndOnly' ? '#2563eb' : '#e2e8f0'"
                                                 [style.background]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'StartAndEndOnly' ? '#eff6ff' : '#ffffff'"
                                                 style="padding:10px 12px; border:1.5px solid #e2e8f0; border-radius:8px; display:flex; flex-direction:column; gap:4px;">
                                              <mat-slide-toggle
                                                color="primary"
                                                [checked]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'StartAndEndOnly'"
                                                (change)="selectReminderFrequencyToggle('StartAndEndOnly', $event)">
                                                <strong>2-Time (Day {{ cyclePreview.startDay }} &amp; {{ cyclePreview.endDay }})</strong>
                                              </mat-slide-toggle>
                                              <small style="color:#475569; padding-left:4px;">Wave 1 on Day {{ cyclePreview.startDay }} (Smart Catch-Up) + Final on Day {{ cyclePreview.endDay }}</small>
                                            </div>

                                            <div [style.borderColor]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'Daily' ? '#2563eb' : '#e2e8f0'"
                                                 [style.background]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'Daily' ? '#eff6ff' : '#ffffff'"
                                                 style="padding:10px 12px; border:1.5px solid #e2e8f0; border-radius:8px; display:flex; flex-direction:column; gap:4px;">
                                              <mat-slide-toggle
                                                color="primary"
                                                [checked]="tenantForm.get('feeDueReminderFrequencyMode')?.value === 'Daily'"
                                                (change)="selectReminderFrequencyToggle('Daily', $event)">
                                                <strong>Daily (Day {{ cyclePreview.startDay }}–{{ cyclePreview.endDay }})</strong>
                                              </mat-slide-toggle>
                                              <small style="color:#475569; padding-left:4px;">Day {{ cyclePreview.startDay }} se {{ cyclePreview.endDay }} tak har roz jab tak unpaid hai</small>
                                            </div>
                                          </div>
                                        </div>

                                        @if (tenantForm.get('feeDueRemindersEnabled')?.value) {
                                          <div class="span-2" [style.background]="cyclePreview.isTimeInvalid ? '#fef2f2' : '#eff6ff'" [style.borderColor]="cyclePreview.isTimeInvalid ? '#fecaca' : '#bfdbfe'" style="padding:10px 14px; border:1px solid #bfdbfe; border-radius:10px; display:flex; align-items:flex-start; gap:10px; font-size:12.5px; line-height:1.45;">
                                            <mat-icon [style.color]="cyclePreview.isTimeInvalid ? '#dc2626' : '#2563eb'" style="font-size:19px;width:19px;height:19px;flex-shrink:0;margin-top:1px;">
                                              {{ cyclePreview.isTimeInvalid ? 'error_outline' : 'verified_user' }}
                                            </mat-icon>
                                            <div>
                                              <div style="font-weight:700; color:#1e3a8a;">Active Cycle: {{ cyclePreview.cycleLabel }}</div>
                                              <div [style.color]="cyclePreview.isTimeInvalid ? '#b91c1c' : '#1e40af'">{{ cyclePreview.summary }}</div>
                                            </div>
                                          </div>
                                        }

                                        <!-- 1. Fee Due Reminder Template -->
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="feeDueRemindersEnabled" color="primary">
                                              <strong>1. Fee Due Reminder Template</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('feeDueRemindersEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('feeDueRemindersEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('feeDueRemindersEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Fee Due Reminder Template (7 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppFeeReminderTemplateName" placeholder="e.g. edu_desk_due_reminder_utility">
                                              <mat-icon matPrefix>notifications_active</mat-icon>
                                              <mat-hint>Vars: (due_amount, student, class, month, due_date, school_name, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Fee Due Template Language</mat-label>
                                              <input matInput formControlName="whatsAppFeeReminderTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>

                                        <!-- 2. Absent Alert Template -->
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="dailyAbsenteeAlertEnabled" color="primary">
                                              <strong>2. Student Absent Alert Template</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('dailyAbsenteeAlertEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('dailyAbsenteeAlertEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('dailyAbsenteeAlertEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Student Absent Alert Template (5 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppAbsentAlertTemplateName" placeholder="e.g. edu_dek_student_absent_alert_utility">
                                              <mat-icon matPrefix>person_off</mat-icon>
                                              <mat-hint>Vars: (student_name, class_section, date, school_name, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Absent Template Language</mat-label>
                                              <input matInput formControlName="whatsAppAbsentAlertTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>

                                        <!-- 3. Fee Receipt Confirmation Template -->
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="whatsAppFeeReceiptsEnabled" color="primary">
                                              <strong>3. Fee Receipt Confirmation Template</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('whatsAppFeeReceiptsEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('whatsAppFeeReceiptsEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('whatsAppFeeReceiptsEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Fee Receipt Confirmation Template (6 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppFeeReceiptTemplateName" placeholder="e.g. edu_desk_fee_receipt_confirmation_utility">
                                              <mat-icon matPrefix>receipt_long</mat-icon>
                                              <mat-hint>Vars: (paid_amount, student, receipt_no, payment_date, school_name, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Receipt Template Language</mat-label>
                                              <input matInput formControlName="whatsAppFeeReceiptTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>

                                        <!-- 4. Fee Receipt Link Template (with PDF/Web Link) -->
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="whatsAppFeeReceiptLinkEnabled" color="primary">
                                              <strong>4. Fee Receipt Link Template (7 Vars)</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('whatsAppFeeReceiptLinkEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('whatsAppFeeReceiptLinkEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('whatsAppFeeReceiptLinkEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Fee Receipt Link Template (7 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppFeeReceiptLinkTemplateName" placeholder="e.g. edu_desk_fee_receipt_link_utility">
                                              <mat-icon matPrefix>link</mat-icon>
                                              <mat-hint>Vars: (paid_amount, student, receipt_no, payment_date, school_name, receipt_link, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Receipt Link Language</mat-label>
                                              <input matInput formControlName="whatsAppFeeReceiptLinkTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>

                                        <!-- 5. Fee Due Voice Link Template (8 Vars) -->
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="feeDueVoiceNoteEnabled" color="primary">
                                              <strong>5. Fee Due Voice Link Template (8 Vars)</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('feeDueVoiceNoteEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('feeDueVoiceNoteEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('feeDueVoiceNoteEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Fee Due Voice Link Template (8 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppFeeDueVoiceTemplateName" placeholder="e.g. edu_desk_fee_due_voice_link_utility">
                                              <mat-icon matPrefix>record_voice_over</mat-icon>
                                              <mat-hint>Vars: (due_amount, student, class, month, due_date, school_name, voice_link, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Due Voice Language</mat-label>
                                              <input matInput formControlName="whatsAppFeeDueVoiceTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>

                                        <!-- 6. Monthly Auto-Pilot Invoice Summary Alert (5 Vars -> Sent to Tenant Contact Phone on 25th) -->
                                        <div class="span-2" style="padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="whatsAppAutoPilotInvoiceAlertEnabled" color="primary">
                                              <strong>6. Auto-Pilot Invoice Alert Template (6 Vars)</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('whatsAppAutoPilotInvoiceAlertEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('whatsAppAutoPilotInvoiceAlertEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('whatsAppAutoPilotInvoiceAlertEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Auto-Pilot Invoice Alert Template (6 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppAutoPilotInvoiceTemplateName" placeholder="e.g. edu_desk_autopilot_utility">
                                              <mat-icon matPrefix>auto_awesome</mat-icon>
                                              <mat-hint>Vars: (school_name, billing_month, invoice_count, total_amount, due_date, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Auto-Pilot Alert Language</mat-label>
                                              <input matInput formControlName="whatsAppAutoPilotInvoiceTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>

                                        <!-- 7. Demand Bill on Print Template (7 Vars — Auto Sibling Combined) -->
                                        <div class="span-2" style="padding:12px 14px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                                          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                            <mat-slide-toggle formControlName="whatsAppDemandBillOnPrintEnabled" color="primary">
                                              <strong>7. Send Demand Bill on Print (Auto Sibling Combined • 7 Vars)</strong>
                                            </mat-slide-toggle>
                                            <span [style.background]="tenantForm.get('whatsAppDemandBillOnPrintEnabled')?.value ? '#dcfce7' : '#fee2e2'" [style.color]="tenantForm.get('whatsAppDemandBillOnPrintEnabled')?.value ? '#166534' : '#991b1b'" style="font-size:11px; font-weight:700; padding:2px 10px; border-radius:999px;">
                                              {{ tenantForm.get('whatsAppDemandBillOnPrintEnabled')?.value ? 'ACTIVE' : 'STOPPED' }}
                                            </span>
                                          </div>
                                          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                                            <mat-form-field appearance="outline">
                                              <mat-label>Demand Bill Template (7 Vars)</mat-label>
                                              <input matInput formControlName="whatsAppDemandBillTemplateName" placeholder="e.g. edu_desk_send_demand_bill_utility">
                                              <mat-icon matPrefix>request_quote</mat-icon>
                                              <mat-hint>Vars: (total_due, student_names, class_names, period_label, school_name, bill_link, contact_phone)</mat-hint>
                                            </mat-form-field>
                                            <mat-form-field appearance="outline">
                                              <mat-label>Demand Bill Language</mat-label>
                                              <input matInput formControlName="whatsAppDemandBillTemplateLanguage" placeholder="en">
                                              <mat-icon matPrefix>translate</mat-icon>
                                              <mat-hint>e.g. en, en_US, hi</mat-hint>
                                            </mat-form-field>
                                          </div>
                                        </div>
                                      }
                                    </div>
                                  </div>
                                }
                                <!-- TAB 4: Modules & Licensing -->
                                @if (!isEditing || activeModalTab === 'modules') {
                                  <div class="tab-pane">
                                    <!-- ERP Module Packaging / Subscription Selection -->
                                    <div class="modules-setup-block" style="margin: 0 0 16px; padding: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
                                      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 6px;">
                                        <h4 class="block-title" style="display:flex; align-items:center; gap:6px; margin:0; font-size:14px; font-weight:700; color:#1e3a8a;">
                                          <mat-icon style="color:#2563eb; font-size:20px; width:20px; height:20px;">hub</mat-icon>
                                          <span>Subscribed Modules &amp; Licensing</span>
                                        </h4>
                                        @if (!isSuperAdmin) {
                                          <span style="font-size:11px; font-weight:700; background:#eff6ff; color:#2563eb; border:1px solid #bfdbfe; padding:2px 8px; border-radius:12px; display:inline-flex; align-items:center; gap:4px;">
                                            <mat-icon style="font-size:13px; width:13px; height:13px;">lock</mat-icon> Managed by Super Admin
                                          </span>
                                        }
                                      </div>
                                      <p style="margin:0 0 12px; font-size:12px; color:#64748b;">
                                        {{ isSuperAdmin ? 'Configure which modules are licensed for this institute. Unchecked modules will be completely hidden from their sidebar and student forms.' : 'The functional modules enabled for your institute. Contact SaaS support to subscribe to additional modules.' }}
                                      </p>
                                      <div class="modules-checkbox-grid">
                                        <label class="module-check-card" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <input type="checkbox" formControlName="hasSchoolModule" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <mat-icon class="mod-check-icon school">school</mat-icon>
                                          <span class="mod-check-label">School Module</span>
                                        </label>
                                        <label class="module-check-card" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <input type="checkbox" formControlName="hasCoachingModule" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <mat-icon class="mod-check-icon coaching">menu_book</mat-icon>
                                          <span class="mod-check-label">Coaching Module</span>
                                        </label>
                                        <label class="module-check-card" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <input type="checkbox" formControlName="hasHostelModule" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <mat-icon class="mod-check-icon hostel">hotel</mat-icon>
                                          <span class="mod-check-label">Hostel &amp; Residential</span>
                                        </label>
                                        <label class="module-check-card" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <input type="checkbox" formControlName="hasLibraryModule" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <mat-icon class="mod-check-icon library">local_library</mat-icon>
                                          <span class="mod-check-label">Library Management</span>
                                        </label>
                                        <label class="module-check-card" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <input type="checkbox" formControlName="hasTransportModule" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <mat-icon class="mod-check-icon transport">directions_bus</mat-icon>
                                          <span class="mod-check-label">Transport &amp; Fleet</span>
                                        </label>
                                        <label class="module-check-card" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <input type="checkbox" formControlName="hasOrnamentsModule" [style.cursor]="isSuperAdmin ? 'pointer' : 'not-allowed'">
                                          <mat-icon class="mod-check-icon" style="color:#d97706;">diamond</mat-icon>
                                          <span class="mod-check-label">Ornaments ERP (Billing &amp; Stock)</span>
                                        </label>
                                      </div>
                                    </div>
                                    <!-- Subscription Plan & Quota Tier -->
                                    <div class="subscription-setup-block" style="margin: 0 0 16px; padding: 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px;">
                                      <h4 class="block-title" style="display:flex; align-items:center; gap:6px; margin:0 0 8px; font-size:14px; font-weight:700; color:#1e3a8a;">
                                        <mat-icon style="color:#2563eb; font-size:20px; width:20px; height:20px;">workspace_premium</mat-icon>
                                        <span>Subscription Plan &amp; Quotas</span>
                                      </h4>
                                      @if (!isSuperAdmin) {
                                        <p style="margin:0 0 10px; font-size:12px; color:#1e40af;">
                                          Subscription tier and limits are controlled by your SaaS administrator.
                                        </p>
                                      }
                                      @if (isSuperAdmin) {
                                        <div class="form-grid">
                                          <mat-form-field appearance="outline" class="span-1">
                                            <mat-label>Subscription Plan</mat-label>
                                            <input matInput formControlName="subscriptionPlan" placeholder="FreeTrial, Starter, Growth, Enterprise">
                                            <mat-icon matSuffix>card_membership</mat-icon>
                                          </mat-form-field>
                                          <mat-form-field appearance="outline" class="span-1">
                                            <mat-label>Subscription Status</mat-label>
                                            <input matInput formControlName="subscriptionStatus" placeholder="TrialActive, Active, Expired">
                                            <mat-icon matSuffix>verified</mat-icon>
                                          </mat-form-field>
                                          <mat-form-field appearance="outline" class="span-1">
                                            <mat-label>Max Students Quota</mat-label>
                                            <input matInput type="number" formControlName="maxStudentsLimit" placeholder="e.g. 50">
                                            <mat-icon matSuffix>school</mat-icon>
                                          </mat-form-field>
                                          <mat-form-field appearance="outline" class="span-1">
                                            <mat-label>Max Branches Limit</mat-label>
                                            <input matInput type="number" min="1" formControlName="maxBranchesLimit" placeholder="e.g. 1">
                                            <mat-icon matSuffix>apartment</mat-icon>
                                          </mat-form-field>
                                          <div class="span-2" style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 14px; background:#ffffff; border:1px solid #bfdbfe; border-radius:8px; flex-wrap:wrap;">
                                            <div style="display:flex; flex-direction:column; gap:2px;">
                                              <strong style="font-size:13px; color:#1e3a8a; display:flex; align-items:center; gap:6px;">
                                                <mat-icon style="font-size:18px; width:18px; height:18px; color:#2563eb;">account_tree</mat-icon>
                                                Allow Customer to Create Multiple Branches
                                              </strong>
                                              <span style="font-size:11.5px; color:#64748b;">
                                                When OFF, customer cannot create extra campuses beyond their Main Branch without Platform Admin approval.
                                              </span>
                                            </div>
                                            <mat-slide-toggle color="primary" formControlName="allowMultiBranch" (change)="onAllowMultiBranchChange($event.checked)">
                                              {{ tenantForm.get('allowMultiBranch')?.value ? 'Unlocked' : 'Locked' }}
                                            </mat-slide-toggle>
                                          </div>
                                          <mat-form-field appearance="outline" class="span-1">
                                            <mat-label>Max Biometric Devices Limit</mat-label>
                                            <input matInput type="number" min="1" formControlName="maxBiometricDevicesLimit" placeholder="e.g. 1">
                                            <mat-icon matSuffix>fingerprint</mat-icon>
                                          </mat-form-field>
                                          <div class="span-2" style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 14px; background:#ffffff; border:1px solid #bfdbfe; border-radius:8px; flex-wrap:wrap;">
                                            <div style="display:flex; flex-direction:column; gap:2px;">
                                              <strong style="font-size:13px; color:#1e3a8a; display:flex; align-items:center; gap:6px;">
                                                <mat-icon style="font-size:18px; width:18px; height:18px; color:#2563eb;">fingerprint</mat-icon>
                                                Allow Customer to Add/Edit Biometric Devices
                                              </strong>
                                              <span style="font-size:11.5px; color:#64748b;">
                                                When OFF, customer views biometric devices read-only (Download Sync Bridge &amp; Test only). Hardware setup is controlled by Platform Admin.
                                              </span>
                                            </div>
                                            <mat-slide-toggle color="primary" formControlName="allowCustomerBiometricDeviceManage">
                                              {{ tenantForm.get('allowCustomerBiometricDeviceManage')?.value ? 'Unlocked' : 'Locked' }}
                                            </mat-slide-toggle>
                                          </div>
                                        </div>
                                      }
                                      @if (!isSuperAdmin) {
                                        <div style="display:flex; gap:16px; flex-wrap:wrap; font-size:12px; color:#1e3a8a; background:#ffffff; padding:10px 14px; border-radius:6px; border:1px solid #dbeafe;">
                                          <div>Plan: <strong>{{ tenantForm.get('subscriptionPlan')?.value || 'FreeTrial' }}</strong></div>
                                          <div>Status: <strong>{{ tenantForm.get('subscriptionStatus')?.value || 'TrialActive' }}</strong></div>
                                          <div>Max Students: <strong>{{ tenantForm.get('maxStudentsLimit')?.value || 50 }}</strong></div>
                                          <div>Max Branches: <strong>{{ tenantForm.get('maxBranchesLimit')?.value || 1 }}</strong></div>
                                          <div>Multi-Branch Access: <strong>{{ tenantForm.get('allowMultiBranch')?.value ? 'Enabled' : 'Locked (Platform Controlled)' }}</strong></div>
                                          <div>Biometric Terminals: <strong>{{ tenantForm.get('maxBiometricDevicesLimit')?.value || 1 }} ({{ tenantForm.get('allowCustomerBiometricDeviceManage')?.value ? 'Self-Managed' : 'Platform Controlled' }})</strong></div>
                                        </div>
                                      }
                                    </div>
                                  </div>
                                }
                                <!-- Initial Administrator Provisioning (Only on Create) -->
                                @if (!isEditing) {
                                  <div class="admin-setup-block">
                                    <h4 class="block-title">
                                      <mat-icon>admin_panel_settings</mat-icon>
                                      <span>Initial Institute Director / Admin Credentials</span>
                                    </h4>
                                    <div class="form-grid">
                                      <mat-form-field appearance="outline" class="span-1">
                                        <mat-label>Admin Full Name</mat-label>
                                        <input matInput formControlName="adminFullName" placeholder="e.g. Dr. Rajesh Sharma">
                                        <mat-icon matSuffix>person</mat-icon>
                                      </mat-form-field>
                                      <mat-form-field appearance="outline" class="span-1">
                                        <mat-label>Admin Username</mat-label>
                                        <input matInput formControlName="adminUsername" placeholder="e.g. admin">
                                        <mat-icon matSuffix>badge</mat-icon>
                                        @if (tenantForm.get('adminUsername')?.hasError('required')) {
                                          <mat-error>Username required</mat-error>
                                        }
                                      </mat-form-field>
                                      <mat-form-field appearance="outline" class="span-2">
                                        <mat-label>Initial Admin Password</mat-label>
                                        <input matInput type="password" formControlName="adminPassword" placeholder="Minimum 6 characters">
                                        <mat-icon matSuffix>lock</mat-icon>
                                        @if (tenantForm.get('adminPassword')?.hasError('required')) {
                                          <mat-error>Password required</mat-error>
                                        }
                                      </mat-form-field>
                                    </div>
                                  </div>
                                }
                                <!-- Initial Branches Provisioning (Only on Create) -->
                                @if (!isEditing) {
                                  <div class="branches-setup-block">
                                    <div class="block-title-row">
                                      <h4 class="block-title">
                                        <mat-icon>store</mat-icon>
                                        <span>Institute Branches (Multi-Branch Setup)</span>
                                      </h4>
                                      <button type="button" color="primary" class="add-branch-btn" (click)="addBranchRow(false)" matButton="filled">
                                        <mat-icon>add</mat-icon>
                                        <span>Add Branch</span>
                                      </button>
                                    </div>
                                    <p class="block-desc">Configure the initial branches for this institute (e.g. Main Branch, Delhi, Patna). You can add more later.</p>
                                    <div formArrayName="branches" class="branches-list">
                                      @for (br of branchesFormArray.controls; track br; let i = $index) {
                                        <div [formGroupName]="i" class="branch-row-card">
                                          <div class="branch-row-header">
                                            <span class="branch-row-badge" [class.main-badge]="br.get('isMainBranch')?.value">
                                              <mat-icon>{{ br.get('isMainBranch')?.value ? 'star' : 'apartment' }}</mat-icon>
                                              {{ br.get('isMainBranch')?.value ? 'Main Branch (HQ)' : 'Branch #' + (i + 1) }}
                                            </span>
                                            @if (branchesFormArray.length > 1) {
                                              <button type="button" color="warn" (click)="removeBranchRow(i)" matTooltip="Remove branch" mat-icon-button>
                                                <mat-icon>delete_outline</mat-icon>
                                              </button>
                                            }
                                          </div>
                                          <div class="form-grid">
                                            <mat-form-field appearance="outline" class="span-1">
                                              <mat-label>Branch Name *</mat-label>
                                              <input matInput formControlName="name" placeholder="e.g. Delhi Branch">
                                              @if (br.get('name')?.hasError('required')) {
                                                <mat-error>Branch name required</mat-error>
                                              }
                                            </mat-form-field>
                                            <mat-form-field appearance="outline" class="span-1">
                                              <mat-label>Branch Code *</mat-label>
                                              <input matInput formControlName="code" placeholder="e.g. DEL" (input)="onBranchCodeInput($event, i)">
                                              @if (br.get('code')?.hasError('required')) {
                                                <mat-error>Code required</mat-error>
                                              }
                                            </mat-form-field>
                                            <mat-form-field appearance="outline" class="span-1">
                                              <mat-label>Contact Phone</mat-label>
                                              <input matInput formControlName="contactPhone" placeholder="Branch phone">
                                            </mat-form-field>
                                            <mat-form-field appearance="outline" class="span-1">
                                              <mat-label>Branch Address</mat-label>
                                              <input matInput formControlName="address" placeholder="e.g. Connaught Place, New Delhi">
                                            </mat-form-field>
                                            <mat-form-field appearance="outline" class="span-1">
                                              <mat-label>Branch City</mat-label>
                                              <input matInput formControlName="city" placeholder="e.g. New Delhi">
                                            </mat-form-field>
                                            <mat-form-field appearance="outline" class="span-1">
                                              <mat-label>PIN Code</mat-label>
                                              <input matInput formControlName="pincode" placeholder="e.g. 110001">
                                            </mat-form-field>
                                          </div>
                                        </div>
                                      }
                                    </div>
                                  </div>
                                }
                                @if (formError) {
                                  <div class="modal-error">
                                    <mat-icon>error</mat-icon>
                                    <span>{{ formError }}</span>
                                  </div>
                                }
                                <div class="modal-footer">
                                  @if (isEditing && activeModalTab !== 'profile') {
                                    <button
                                      type="button"
                                      color="primary"
                                      class="back-to-profile-btn"
                                      (click)="activeModalTab = 'profile'" matButton="filled">
                                      <mat-icon>arrow_back</mat-icon>
                                      <span>Back to Profile</span>
                                    </button>
                                  }
                                  <div class="footer-right-actions">
                                    <button type="button" (click)="onCancel()" matButton="filled">{{ (isEditing && activeModalTab !== 'profile') ? 'Back' : 'Cancel' }}</button>
                                    <button type="submit" color="primary" [disabled]="formSaving" matButton="filled" [class.app-button-update]="isEditing">
                                      @if (formSaving) {
                                        <mat-spinner diameter="18" style="display:inline-block; margin-right:6px;"></mat-spinner>
                                      }
                                      <span>{{ isEditing ? 'Save Changes' : 'Provision Institute' }}</span>
                                    </button>
                                  </div>
                                </div>
                              </form>
                            </div>
                          </div>
                        }
    
                      </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .tenants-wrapper {
      padding: 0 0 40px;
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 20px;
      box-sizing: border-box;
      font-family: 'Inter', system-ui, sans-serif;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;

      .header-titles {
        .page-title {
          font-size: 1.5rem;
          font-weight: 700;
          margin: 0;
          color: #1976d2;
          letter-spacing: -0.01em;
        }
        .page-subtitle {
          color: #64748b;
          margin: 4px 0 0 0;
          font-size: 0.9rem;
        }
      }

      .add-btn {
        height: 42px;
        font-weight: 600;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }

    .kpi-container {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;

      @media (max-width: 1024px) {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }
      @media (max-width: 640px) {
        grid-template-columns: repeat(2, 1fr);
        gap: 10px;
      }
    }

    .kpi-card {
      border-radius: 12px;
      padding: 16px 20px;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06) !important;
      border: 1px solid #e2e8f0;

      .kpi-inner {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .kpi-label { font-size: 0.78rem; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
      .kpi-val { font-size: 1.7rem; font-weight: 800; color: #0f172a; display: block; margin-top: 4px; }

      .kpi-icon-box {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 24px; width: 24px; height: 24px; }
      }

      &.blue { .kpi-icon-box { background: #eff6ff; color: #2563eb; } }
      &.emerald { .kpi-icon-box { background: #ecfdf5; color: #059669; } }
      &.violet { .kpi-icon-box { background: #f5f3ff; color: #7c3aed; } }
      &.amber { .kpi-icon-box { background: #fffbeb; color: #d97706; } }

      @media (max-width: 640px) {
        padding: 12px 12px;

        .kpi-label { font-size: 0.65rem; letter-spacing: 0.02em; }
        .kpi-val { font-size: 1.22rem !important; margin-top: 2px; }
        .kpi-icon-box {
          width: 34px;
          height: 34px;
          border-radius: 8px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }
    }

    .controls-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;

      .search-box {
        display: flex;
        align-items: center;
        gap: 10px;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 0 16px;
        width: 380px;
        height: 42px;

        .search-icon { color: #94a3b8; font-size: 20px; width: 20px; height: 20px; }
        input {
          border: none;
          outline: none;
          font-size: 0.88rem;
          width: 100%;
          color: #1e293b;
          font-family: inherit;
        }
      }

      .refresh-btn {
        height: 42px;
        border-radius: 9px;
        font-weight: 600;
        mat-icon.spin { animation: spin 1s infinite linear; }
      }
    }

    @keyframes spin {
      100% { transform: rotate(360deg); }
    }

    .tenants-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 20px;
    }

    .tenant-card {
      border-radius: 14px;
      padding: 20px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
      display: flex;
      flex-direction: column;
      gap: 14px;

      &:hover {
        transform: translateY(-3px);
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08) !important;
      }

      &.inactive-card {
        opacity: 0.75;
        background: #f8fafc;
      }
    }

    .card-top-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;

      .code-pill {
        background: #dbeafe;
        color: #1e40af;
        font-weight: 800;
        font-size: 0.8rem;
        padding: 3px 10px;
        border-radius: 7px;
        letter-spacing: 0.05em;
      }

      .status-badge {
        font-size: 0.75rem;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 10px;

        &.active { background: #dcfce7; color: #15803d; }
        &.inactive { background: #fee2e2; color: #b91c1c; }
      }
    }

    .institute-identity {
      display: flex;
      align-items: center;
      gap: 14px;

      .logo-box {
        width: 52px;
        height: 52px;
        border-radius: 12px;
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        flex-shrink: 0;

        .logo-img { width: 100%; height: 100%; object-fit: cover; }
        .default-logo-icon { color: #64748b; font-size: 28px; width: 28px; height: 28px; }
      }

      .name-meta {
        overflow: hidden;
        .institute-name {
          font-size: 1.05rem;
          font-weight: 700;
          color: #0f172a;
          margin: 0 0 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .created-meta { font-size: 0.75rem; color: #94a3b8; }
      }
    }

    .info-list {
      display: flex;
      flex-direction: column;
      gap: 6px;

      .info-item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.82rem;
        color: #475569;

        .item-icon { font-size: 16px; width: 16px; height: 16px; color: #94a3b8; }
        .address-text {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 260px;
        }
      }
    }

    .metrics-strip {
      display: flex;
      align-items: center;
      justify-content: space-around;
      background: #f8fafc;
      border: 1px solid #f1f5f9;
      border-radius: 10px;
      padding: 10px 8px;

      .metric-cell {
        display: flex;
        flex-direction: column;
        align-items: center;

        .metric-count { font-size: 1.1rem; font-weight: 800; color: #1e293b; }
        .metric-lbl { font-size: 0.7rem; font-weight: 600; color: #64748b; text-transform: uppercase; }

        .wa-icon { font-size: 18px; width: 18px; height: 18px; color: #94a3b8; }
        .wa-icon.wa-ready { color: #16a34a; }
      }

      .metric-divider {
        width: 1px;
        height: 24px;
        background: #e2e8f0;
      }
    }

    .tenant-limits-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 0.78rem;
      color: #475569;
      padding: 0 2px;
      flex-wrap: wrap;

      .limit-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: #f8fafc;
        border: 1px solid #f1f5f9;
        padding: 3px 8px;
        border-radius: 6px;
        mat-icon { font-size: 15px; width: 15px; height: 15px; color: #64748b; }
        strong { color: #1e293b; font-weight: 700; }
      }
    }

    .tenant-modules-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 4px 0 10px;
      padding: 8px 10px;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px solid #f1f5f9;

      .mod-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 6px;
        transition: all 0.15s ease;

        mat-icon { font-size: 14px; width: 14px; height: 14px; }

        &.school { background: #dbeafe; color: #1e40af; mat-icon { color: #1e40af; } }
        &.coaching { background: #fef3c7; color: #92400e; mat-icon { color: #92400e; } }
        &.hostel { background: #ede9fe; color: #5b21b6; mat-icon { color: #5b21b6; } }
        &.library { background: #dcfce7; color: #166534; mat-icon { color: #166534; } }
        &.transport { background: #fce7f3; color: #9d174d; mat-icon { color: #9d174d; } }
      }
    }

    .card-actions {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 8px;
      width: 100%;
      box-sizing: border-box;

      &.two-col {
        grid-template-columns: repeat(2, 1fr);
      }

      &.four-col {
        grid-template-columns: repeat(4, 1fr);
      }

      button.card-action-btn {
        width: 100%;
        min-width: 0;
        border-radius: 8px;
        height: 38px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        cursor: pointer;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
          line-height: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0;
        }
      }

      .edit-btn {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%) !important;
        color: #ffffff !important;
        border: 1px solid #1d4ed8 !important;
        box-shadow: 0 2px 4px rgba(37, 99, 235, 0.25);

        mat-icon { color: #ffffff !important; }

        &:hover {
          background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%) !important;
          box-shadow: 0 4px 8px rgba(37, 99, 235, 0.35);
          transform: translateY(-1px);
        }
      }

      .upi-action-btn {
        background: #ecfdf5 !important;
        color: #047857 !important;
        border: 1px solid #a7f3d0 !important;

        .upi-btn-icon { color: #059669 !important; }

        &:hover {
          background: #d1fae5 !important;
          border-color: #059669 !important;
          color: #065f46 !important;
          box-shadow: 0 2px 6px rgba(5, 150, 105, 0.2);
          transform: translateY(-1px);
        }
      }

      .bio-action-btn {
        background: #eff6ff !important;
        color: #1d4ed8 !important;
        border: 1px solid #bfdbfe !important;

        mat-icon { color: #2563eb !important; }

        &:hover {
          background: #dbeafe !important;
          border-color: #3b82f6 !important;
          color: #1e3a8a !important;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.2);
          transform: translateY(-1px);
        }
      }

      .status-btn {
        &.deactivate-btn {
          background: #fff1f2 !important;
          color: #e11d48 !important;
          border: 1px solid #fecdd3 !important;

          mat-icon { color: #e11d48 !important; }

          &:hover {
            background: #ffe4e6 !important;
            border-color: #f43f5e !important;
            color: #be123c !important;
            box-shadow: 0 2px 6px rgba(225, 29, 72, 0.2);
            transform: translateY(-1px);
          }
        }

        &.activate-btn {
          background: #f0fdf4 !important;
          color: #16a34a !important;
          border: 1px solid #bbf7d0 !important;

          mat-icon { color: #16a34a !important; }

          &:hover {
            background: #dcfce7 !important;
            border-color: #22c55e !important;
            color: #15803d !important;
            box-shadow: 0 2px 6px rgba(22, 163, 74, 0.2);
            transform: translateY(-1px);
          }
        }
      }
    }

    .modules-checkbox-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 10px;

      .module-check-card {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        transition: all 0.15s ease;

        input[type="checkbox"] {
          width: 16px;
          height: 16px;
          accent-color: #2563eb;
        }

        .mod-check-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          &.school { color: #2563eb; }
          &.coaching { color: #d97706; }
          &.hostel { color: #7c3aed; }
          &.library { color: #059669; }
          &.transport { color: #db2777; }
        }

        .mod-check-label {
          font-size: 0.82rem;
          font-weight: 600;
          color: #1e293b;
        }

        &:hover {
          border-color: #93c5fd;
          background: #f8fafc;
        }
      }
    }

    .modal-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(15, 23, 42, 0.65);
      backdrop-filter: blur(4px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      box-sizing: border-box;

      @media (max-width: 640px) {
        padding: 6px;
      }
    }

    .modal-dialog {
      background: #ffffff;
      border-radius: 16px;
      width: 95vw;
      max-width: 1240px;
      max-height: 90vh;
      overflow: hidden;
      box-shadow: 0 25px 60px rgba(15, 23, 42, 0.25);
      display: flex;
      flex-direction: column;

      @media (max-width: 640px) {
        width: 100%;
        max-width: 100%;
        max-height: 96vh;
        border-radius: 12px;
      }
    }

    /* Modal Navigation Tabs */
    .modal-nav-tabs {
      flex-shrink: 0;
      display: flex;
      gap: 8px;
      padding: 10px 24px 0 24px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      overflow-x: auto;
      scrollbar-width: none;
      &::-webkit-scrollbar { display: none; }
      -webkit-overflow-scrolling: touch;

      .modal-tab-btn {
        border: none;
        background: transparent;
        padding: 9px 14px;
        border-radius: 8px 8px 0 0;
        font-size: 0.85rem;
        font-weight: 600;
        color: #64748b;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
        transition: all 0.2s ease;
        border-bottom: 2px solid transparent;

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }

        .tab-status-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          margin-left: 2px;
          display: inline-block;
          &.online { background: #10b981; box-shadow: 0 0 6px rgba(16, 185, 129, 0.5); }
        }

        .tab-status-badge {
          font-size: 10px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 10px;
          margin-left: 4px;
          &.warn { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
        }

        &:hover {
          color: #1e293b;
          background: #f1f5f9;
        }

        &.active {
          color: #2563eb;
          font-weight: 700;
          background: #ffffff;
          border-bottom: 2px solid #2563eb;
        }

        &.upi-tab.active {
          color: #059669;
          border-bottom-color: #059669;
          .tab-upi-icon { color: #059669; }
        }
      }

      @media (max-width: 640px) {
        padding: 8px 12px 0 12px;
        gap: 4px;

        .modal-tab-btn {
          padding: 8px 10px;
          font-size: 0.76rem;
          gap: 4px;
          mat-icon { font-size: 15px; width: 15px; height: 15px; }
        }
      }
    }

    .tab-pane {
      display: flex;
      flex-direction: column;
      gap: 16px;
      animation: fadeIn 0.2s ease;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .upi-config-banner, .wa-config-banner {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 10px;

      mat-icon { font-size: 22px; width: 22px; height: 22px; }
      strong { font-size: 0.88rem; display: block; margin-bottom: 2px; }
      p { font-size: 0.78rem; margin: 0; line-height: 1.35; }
    }

    .upi-config-banner {
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      .upi-banner-icon { color: #16a34a; }
      .upi-banner-text { width: 100%; }
      .upi-banner-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 2px;
      }
      .upi-live-badge {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 12px;
        background: #e2e8f0;
        color: #475569;
        &.active {
          background: #dcfce7;
          color: #15803d;
          border: 1px solid #bbf7d0;
        }
      }
      strong { color: #14532d; }
      p { color: #15803d; }
    }

    /* Smart Live Preview Card */
    .upi-preview-card {
      background: #ffffff;
      border: 1px solid #d1fae5;
      border-radius: 12px;
      padding: 14px 16px;
      box-shadow: 0 2px 8px rgba(16, 185, 129, 0.06);
      display: flex;
      flex-direction: column;
      gap: 10px;

      .preview-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;

        .preview-title {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: 700;
          color: #065f46;
          mat-icon { font-size: 16px; width: 16px; height: 16px; color: #059669; }
        }

        .commission-pill {
          font-size: 0.68rem;
          font-weight: 800;
          background: #ecfdf5;
          color: #059669;
          border: 1px solid #a7f3d0;
          padding: 2px 8px;
          border-radius: 20px;
          text-transform: uppercase;
          letter-spacing: 0.03em;
        }
      }

      .preview-body {
        display: flex;
        flex-direction: column;
        gap: 8px;

        .preview-details {
          display: flex;
          flex-direction: column;
          gap: 6px;

          .preview-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 0.8rem;

            .lbl {
              color: #64748b;
              font-weight: 500;
              min-width: 95px;
            }

            .val {
              color: #1e293b;
            }

            .vpa-tag {
              background: #f0fdf4;
              color: #166534;
              font-weight: 700;
              font-family: monospace;
              font-size: 0.82rem;
              padding: 2px 8px;
              border-radius: 6px;
              border: 1px solid #bbf7d0;
            }
          }
        }

        .supported-apps {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 4px;
          padding-top: 8px;
          border-top: 1px dashed #e2e8f0;

          .apps-label {
            font-size: 0.72rem;
            font-weight: 600;
            color: #64748b;
          }

          .apps-badges {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;

            .app-chip {
              font-size: 0.68rem;
              font-weight: 700;
              padding: 2px 7px;
              border-radius: 6px;

              &.gpay { background: #e8f0fe; color: #1967d2; }
              &.phonepe { background: #f3e8ff; color: #6b21a8; }
              &.paytm { background: #e0f2fe; color: #0284c7; }
              &.bhim { background: #fff7ed; color: #c2410c; }
              &.cred { background: #f1f5f9; color: #0f172a; }
              &.any { background: #f0fdf4; color: #15803d; border: 1px dashed #86efac; }
            }
          }
        }
      }
    }

    .wa-config-banner {
      background: #f0fdf4;
      border: 1px solid #86efac;
      .wa-banner-icon { color: #16a34a; }
      strong { color: #14532d; }
      p { color: #15803d; }
    }

    .settlement-verified-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: 6px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1d4ed8;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 0.72rem;
      font-weight: 600;

      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #2563eb;
      }
    }

    .bank-account-setup-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .bank-card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: 8px;
        border-bottom: 1px dashed #cbd5e1;
        margin-bottom: 4px;

        .header-left {
          display: flex;
          align-items: center;
          gap: 8px;

          .bank-card-icon {
            font-size: 20px;
            width: 20px;
            height: 20px;
            color: #0369a1;
          }

          .header-titles {
            .title {
              font-size: 0.86rem;
              font-weight: 700;
              color: #0f172a;
              display: block;
            }
            .sub {
              font-size: 0.72rem;
              color: #64748b;
            }
          }
        }

        .verified-pill {
          background: #dcfce7;
          color: #15803d;
          border: 1px solid #86efac;
          border-radius: 12px;
          padding: 2px 8px;
          font-size: 0.68rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
        }
      }
    }

    .toggles-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;

      .toggle-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;

        .toggle-text {
          .toggle-title { font-size: 0.85rem; color: #1e293b; display: block; }
          .toggle-sub { font-size: 0.75rem; color: #64748b; margin: 2px 0 0; }
        }
      }
    }

    .modal-header {
      flex-shrink: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      gap: 12px;

      .modal-title-group {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;

        .header-icon-box {
          background: #2563eb;
          color: #ffffff;
          border-radius: 10px;
          box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
          width: 38px;
          height: 38px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          mat-icon { font-size: 22px; width: 22px; height: 22px; color: #ffffff; }
        }

        .modal-title-texts {
          min-width: 0;
          flex: 1;
        }

        h3 {
          font-size: 1.05rem;
          font-weight: 700;
          color: #1e3a8a;
          margin: 0;
          line-height: 1.25;
        }
        p {
          font-size: 0.76rem;
          color: #3b82f6;
          margin: 2px 0 0;
          line-height: 1.25;
        }
      }

      .modal-header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;

        .header-back-btn {
          border-radius: 8px;
          font-size: 0.8rem;
          font-weight: 600;
          height: 34px;
          padding: 0 10px;
          color: #2563eb;
          border-color: #bfdbfe;
          background: #ffffff;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
          &:hover { background: #eff6ff; border-color: #93c5fd; }
        }

        .close-btn {
          color: #64748b;
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          &:hover { color: #1e293b; background: rgba(0,0,0,0.04); }
        }
      }

      @media (max-width: 640px) {
        padding: 10px 12px;
        gap: 6px;

        .modal-title-group {
          gap: 8px;

          .header-icon-box {
            width: 32px;
            height: 32px;
            border-radius: 8px;
            mat-icon { font-size: 18px; width: 18px; height: 18px; }
          }

          h3 {
            font-size: 0.88rem;
          }
          p {
            font-size: 0.7rem;
          }
        }

        .modal-header-actions {
          gap: 4px;

          .header-back-btn {
            height: 30px;
            padding: 0 8px;
            font-size: 0.72rem;
            gap: 2px;
            mat-icon { font-size: 14px; width: 14px; height: 14px; }
          }

          .close-btn {
            width: 30px;
            height: 30px;
            mat-icon { font-size: 18px; width: 18px; height: 18px; }
          }
        }
      }
    }

    .modal-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;

      @media (max-width: 640px) {
        padding: 12px 10px;
        gap: 12px;
      }
    }

    .branding-assets-deck {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 6px;

      @media (max-width: 900px) {
        grid-template-columns: 1fr;
      }

      .asset-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;

        &:hover {
          border-color: #93c5fd;
          box-shadow: 0 4px 14px rgba(37, 99, 235, 0.06);
        }

        &.seal-card {
          border-top: 3px solid #2563eb;
        }

        &.sign-card {
          border-top: 3px solid #0ea5e9;
        }

        .asset-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;

          .asset-title {
            font-size: 0.8rem;
            font-weight: 700;
            color: #0f172a;
            letter-spacing: -0.01em;
          }

          .asset-tag {
            font-size: 0.66rem;
            font-weight: 600;
            color: #1d4ed8;
            background: #eff6ff;
            border: 1px solid #dbeafe;
            padding: 2px 7px;
            border-radius: 6px;
          }
        }

        .asset-body {
          display: flex;
          align-items: center;
          gap: 12px;

          .asset-preview-box {
            width: 72px;
            height: 72px;
            border-radius: 10px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            flex-shrink: 0;
            padding: 4px;

            .asset-img {
              width: 100%;
              height: 100%;
              object-fit: contain;
            }

            .asset-placeholder-icon {
              font-size: 28px;
              width: 28px;
              height: 28px;
              color: #94a3b8;
            }
          }

          .asset-actions {
            display: flex;
            flex-direction: row;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            flex: 1;

            .generator-btn,
            .seal-gen-btn,
            .sign-gen-btn {
              height: 30px !important;
              min-height: 30px !important;
              line-height: 30px !important;
              padding: 0 11px !important;
              border-radius: 7px !important;
              font-size: 0.74rem !important;
              font-weight: 600 !important;
              background: #2563eb !important;
              color: #ffffff !important;
              box-shadow: 0 1px 2px rgba(37, 99, 235, 0.2) !important;
              mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 4px; }
            }

            .asset-upload-btn {
              cursor: pointer;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 5px;
              height: 30px;
              background: #ffffff;
              color: #334155;
              padding: 0 10px;
              border-radius: 7px;
              font-size: 0.74rem;
              font-weight: 600;
              border: 1px solid #cbd5e1;
              box-sizing: border-box;
              transition: all 0.15s ease;

              &:hover { background: #f1f5f9; border-color: #94a3b8; color: #0f172a; }
              mat-icon { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }
            }

            .remove-asset-btn {
              height: 30px !important;
              min-height: 30px !important;
              line-height: 30px !important;
              padding: 0 10px !important;
              border-radius: 7px !important;
              font-size: 0.74rem !important;
              font-weight: 600 !important;
              background: #fff1f2 !important;
              color: #e11d48 !important;
              border: 1px solid #fecdd3 !important;
              box-shadow: none !important;
              mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 3px; }
              &:hover { background: #ffe4e6 !important; border-color: #fda4af !important; }
            }
          }
        }

        .asset-hint {
          font-size: 0.67rem;
          color: #64748b;
          line-height: 1.25;
        }

        .library-toggle-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 20px;
          border: 1px solid #bfdbfe;
          background: #eff6ff;
          color: #2563eb;
          font-size: 0.68rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;

          &:hover {
            background: #dbeafe;
          }

          &.seal-pill {
            border-color: #fecaca;
            background: #fef2f2;
            color: #dc2626;
            &:hover { background: #fee2e2; }
          }

          &.sign-pill {
            border-color: #bbf7d0;
            background: #f0fdf4;
            color: #16a34a;
            &:hover { background: #dcfce7; }
          }

          .pill-icon { font-size: 13px; width: 13px; height: 13px; }
          .pill-arrow { font-size: 15px; width: 15px; height: 15px; margin-left: -2px; }
        }

        .generator-btn {
          font-size: 0.72rem;
          height: 24px;
          line-height: 24px;
          padding: 0 8px;
          border-radius: 6px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          width: fit-content;

          mat-icon { font-size: 14px; width: 14px; height: 14px; }

          &.seal-gen-btn {
            border-color: #fca5a5;
            color: #dc2626;
            background: #ffffff;
            &:hover { background: #fee2e2; }
          }

          &.sign-gen-btn {
            border-color: #86efac;
            color: #16a34a;
            background: #ffffff;
            &:hover { background: #dcfce7; }
          }
        }

        .asset-vault-tray {
          margin-top: 8px;
          padding-top: 8px;
          border-top: 1px dashed #cbd5e1;
          display: flex;
          flex-direction: column;
          gap: 6px;

          .vault-tray-header {
            display: flex;
            justify-content: space-between;
            align-items: center;

            .tray-title {
              font-size: 0.72rem;
              font-weight: 700;
              color: #334155;
            }

            .tray-add-btn {
              font-size: 0.7rem;
              height: 20px;
              line-height: 20px;
              padding: 0 4px;
              color: #2563eb;
              mat-icon { font-size: 13px; width: 13px; height: 13px; margin-right: 2px; }
            }
          }

          .vault-items-grid {
            display: flex;
            flex-direction: column;
            gap: 5px;
            max-height: 160px;
            overflow-y: auto;
            padding-right: 2px;

            .vault-item-card {
              display: flex;
              align-items: center;
              gap: 8px;
              padding: 5px 8px;
              background: #ffffff;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              cursor: pointer;
              transition: all 0.15s ease;

              &:hover {
                border-color: #2563eb;
                background: #f8fafc;
              }

              &.active-default {
                border-color: #2563eb;
                background: #eff6ff;
                box-shadow: 0 0 0 1px #2563eb;
              }

              .vault-item-thumb {
                width: 32px;
                height: 32px;
                border-radius: 4px;
                border: 1px solid #e2e8f0;
                display: flex;
                align-items: center;
                justify-content: center;
                overflow: hidden;
                background: #ffffff;
                flex-shrink: 0;

                img { width: 100%; height: 100%; object-fit: contain; }
                &.sign-thumb { width: 44px; }
              }

              .vault-item-info {
                display: flex;
                flex-direction: column;
                flex: 1;
                min-width: 0;

                .vault-item-name {
                  font-size: 0.72rem;
                  font-weight: 600;
                  color: #0f172a;
                  white-space: nowrap;
                  overflow: hidden;
                  text-overflow: ellipsis;
                }

                .vault-status-badge {
                  font-size: 0.63rem;
                  color: #64748b;
                  &.is-default {
                    color: #2563eb;
                    font-weight: 700;
                  }
                }
              }

              .vault-del-btn {
                width: 22px;
                height: 22px;
                min-width: 22px;
                min-height: 22px;
                padding: 0;
                margin: 0 0 0 auto;
                border: none;
                border-radius: 50%;
                background: transparent;
                color: #ef4444;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                flex-shrink: 0;
                transition: all 0.15s ease;

                &:hover {
                  background: #fee2e2;
                  color: #dc2626;
                  transform: scale(1.08);
                }

                mat-icon {
                  font-size: 14px;
                  width: 14px;
                  height: 14px;
                  line-height: 14px;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  margin: 0;
                  padding: 0;
                }
              }
            }
          }

          .empty-tray-msg {
            font-size: 0.68rem;
            color: #94a3b8;
            font-style: italic;
            margin: 0;
            padding: 4px 0;
          }
        }
      }
    }

    .photo-upload-section {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 12px 16px;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 12px;

      .avatar-preview {
        width: 64px;
        height: 64px;
        border-radius: 12px;
        background: #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        flex-shrink: 0;

        .preview-img { width: 100%; height: 100%; object-fit: cover; }
        .avatar-placeholder { color: #94a3b8; font-size: 28px; width: 28px; height: 28px; }
      }

      .upload-controls {
        display: flex;
        flex-direction: column;
        gap: 4px;

        .upload-btn {
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: #eff6ff;
          color: #2563eb;
          padding: 6px 14px;
          border-radius: 8px;
          font-size: 0.82rem;
          font-weight: 600;
          border: 1px solid #bfdbfe;
          width: fit-content;
          transition: background 0.15s ease;
          &:hover { background: #dbeafe; }
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }

        .upload-hint { font-size: 0.72rem; color: #94a3b8; }
        .remove-photo-btn { font-size: 0.75rem; height: 24px; line-height: 24px; padding: 0 8px; }
      }
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;

      .span-1 { grid-column: span 1; }
      .span-2 { grid-column: span 2; }
      mat-form-field { width: 100%; }
    }

    .admin-setup-block {
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 12px;
      padding: 16px;

      .block-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.88rem;
        font-weight: 700;
        color: #166534;
        margin: 0 0 12px;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
    }

    .branches-setup-block {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      padding: 16px;

      .block-title-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 4px;

        .block-title {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          font-weight: 700;
          color: #1e40af;
          margin: 0;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }

        .add-branch-btn {
          height: 32px;
          font-size: 0.78rem;
          font-weight: 600;
          border-radius: 6px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }
      }

      .block-desc {
        font-size: 0.8rem;
        color: #64748b;
        margin: 0 0 14px;
      }

      .branches-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .branch-row-card {
        background: #ffffff;
        border: 1px solid #dbeafe;
        border-radius: 10px;
        padding: 12px 14px;

        .branch-row-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;

          .branch-row-badge {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 2px 10px;
            border-radius: 20px;
            background: #e2e8f0;
            color: #475569;
            mat-icon { font-size: 14px; width: 14px; height: 14px; }

            &.main-badge {
              background: #dbeafe;
              color: #1d4ed8;
            }
          }
        }
      }
    }

    .modal-error {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #fee2e2;
      color: #991b1b;
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 0.85rem;
      mat-icon { font-size: 18px; width: 18px; height: 18px; flex-shrink: 0; }
    }

    .modal-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid #f1f5f9;

      button {
        height: 40px;
        border-radius: 8px;
        font-weight: 600;
        font-size: 0.88rem;
      }

      .back-to-profile-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #2563eb;
        border-color: #bfdbfe;
        &:hover { background: #eff6ff; }
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }

      .footer-right-actions {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-left: auto;
      }

      @media (max-width: 640px) {
        padding-top: 10px;
        gap: 6px;

        button {
          height: 36px;
          font-size: 0.8rem;
          padding: 0 10px;
        }

        .back-to-profile-btn {
          font-size: 0.78rem;
          padding: 0 8px;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }
      }
    }

    /* Two-column UPI Gateway Tab Layout */
    .upi-two-col-layout {
      display: grid;
      grid-template-columns: 1.25fr 0.75fr;
      gap: 24px;
      align-items: start;

      @media (max-width: 900px) {
        grid-template-columns: 1fr;
        gap: 16px;
      }
    }

    .upi-col-fields {
      display: flex;
      flex-direction: column;
      gap: 14px;

      mat-form-field {
        width: 100%;
        margin-bottom: 6px;
      }
    }

    .upi-col-preview {
      display: flex;
      flex-direction: column;
      gap: 14px;
      position: sticky;
      top: 0;

      @media (max-width: 820px) {
        position: static;
      }
    }

    .single-line-hint {
      white-space: nowrap !important;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 11px;
      line-height: 1.2;
      display: block;
    }

    .form-grid-inner {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      mat-form-field { 
        width: 100%; 
        margin-bottom: 6px; 
        mat-hint {
          white-space: nowrap !important;
          font-size: 11px;
          line-height: 1.2;
        }
      }

      @media (max-width: 640px) {
        grid-template-columns: 1fr;
        gap: 8px;
        mat-form-field mat-hint {
          white-space: normal;
        }
      }
    }

    .w-100 { width: 100%; }

    .empty-state {
      grid-column: 1 / -1;
      text-align: center;
      padding: 48px 20px;
      background: #ffffff;
      border-radius: 14px;
      border: 1px dashed #cbd5e1;

      .empty-icon { font-size: 48px; width: 48px; height: 48px; color: #94a3b8; margin-bottom: 12px; }
      h3 { font-size: 1.2rem; color: #1e293b; margin: 0 0 6px; }
      p { color: #64748b; font-size: 0.88rem; margin: 0 0 16px; }
    }

    .spinner-center {
      display: flex;
      justify-content: center;
      padding: 40px;
    }

    /* Complete Responsive System Across Mobile, Tablet & Desktop */
    @media (max-width: 768px) {
      .modal-backdrop {
        padding: 12px;
      }

      .modal-dialog {
        max-width: 100%;
        width: 100%;
        max-height: 94vh;
        border-radius: 12px;
      }

      .modal-header {
        padding: 14px 16px;
        .modal-title-group h3 { font-size: 1rem; }
        .modal-title-group p { font-size: 0.72rem; }
      }

      .modal-nav-tabs {
        padding: 8px 12px 0 12px;
        gap: 4px;
        .modal-tab-btn {
          padding: 8px 10px;
          font-size: 0.78rem;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }
      }

      .modal-body {
        padding: 14px 16px;
      }

      .form-grid {
        grid-template-columns: 1fr;
        .span-1, .span-2 { grid-column: span 1; }
      }

      .controls-bar {
        flex-direction: column;
        align-items: stretch;
        .search-box { width: 100%; box-sizing: border-box; }
        .refresh-btn { width: 100%; }
      }

      .tenants-grid {
        grid-template-columns: 1fr;
      }

      .photo-upload-section {
        flex-direction: column;
        align-items: flex-start;
      }
    }

    @media (max-width: 480px) {
      .modal-backdrop {
        padding: 6px;
      }

      .modal-dialog {
        max-height: 96vh;
        border-radius: 10px;
      }

      .preview-row {
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
      }

      .toggle-item {
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
      }

      .metrics-strip {
        padding: 8px 4px;
        .metric-cell .metric-count { font-size: 0.95rem; }
        .metric-cell .metric-lbl { font-size: 0.65rem; }
      }

      .card-actions {
        gap: 6px;
        button.card-action-btn {
          height: 36px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }
    }

    @media (max-width: 360px) {
      .card-actions {
        gap: 4px;
        button.card-action-btn {
          height: 34px;
          mat-icon { font-size: 17px; width: 17px; height: 17px; }
        }
      }
    }
  `]
})
export class TenantsComponent implements OnInit {
  tenants: TenantDto[] = [];
  filteredTenants: TenantDto[] = [];
  loading = false;
  searchQuery = '';

  showModal = false;
  isEditing = false;
  editingId?: string;
  formSaving = false;
  formError = '';
  profilePhotoPreview: string | null = null;
  officialSealPreview: string | null = null;
  digitalSignaturePreview: string | null = null;

  showSealsLibrary = false;
  showSignaturesLibrary = false;
  savedSeals: TenantAssetItem[] = [];
  savedSignatures: TenantAssetItem[] = [];

  activeModalTab: 'profile' | 'upi' | 'whatsapp' | 'modules' = 'profile';

  tenantForm: FormGroup;

  popularBanks: string[] = [
    'State Bank of India',
    'HDFC Bank',
    'ICICI Bank',
    'Punjab National Bank',
    'Bank of Baroda',
    'Axis Bank',
    'Canara Bank',
    'Union Bank of India',
    'Bank of India',
    'Indian Bank',
    'Central Bank of India',
    'Kotak Mahindra Bank',
    'IndusInd Bank',
    'Bandhan Bank',
    'IDBI Bank',
    'Yes Bank',
    'Federal Bank',
    'UCO Bank',
    'Bank of Maharashtra',
    'Indian Overseas Bank',
    'Punjab & Sind Bank',
    'RBL Bank',
    'AU Small Finance Bank',
    'South Indian Bank',
    'Karur Vysya Bank'
  ];

  get filteredBanks(): string[] {
    const val = (this.tenantForm?.get('bankName')?.value || '').toLowerCase().trim();
    if (!val) return this.popularBanks;
    return this.popularBanks.filter(b => b.toLowerCase().includes(val));
  }

  constructor(
    private tenantService: TenantService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private fb: FormBuilder
  ) {
    this.tenantForm = this.fb.group({
      name: ['', Validators.required],
      code: ['', Validators.required],
      email: ['', [Validators.email]],
      contactPhone: [''],
      address: [''],
      city: [''],
      state: [''],
      pincode: [''],
      website: [''],
      affiliationNumber: [''],
      establishedYear: [''],
      whatsAppPhoneId: [''],
      whatsAppWabaId: [''],
      whatsAppAccessToken: [''],
      feeDueRemindersEnabled: [true],
      dailyAbsenteeAlertEnabled: [true],
      whatsAppFeeReceiptsEnabled: [true],
      feeDueVoiceNoteEnabled: [true],
      skipSundaysForWhatsApp: [true],
      feeDueReminderStartDay: [5, [Validators.min(1), Validators.max(28)]],
      feeDueReminderEndDay: [10, [Validators.min(1), Validators.max(28)]],
      feeDueReminderStartTime: ['09:00'],
      feeDueReminderEndTime: ['11:00'],
      feeDueReminderFrequencyMode: ['OncePerWindow'],
      whatsAppDailyMessageLimit: [250, [Validators.min(0)]],
      whatsAppFeeReminderTemplateName: [''],
      whatsAppFeeReminderTemplateLanguage: ['en'],
      whatsAppAbsentAlertTemplateName: [''],
      whatsAppAbsentAlertTemplateLanguage: ['en'],
      whatsAppFeeReceiptTemplateName: [''],
      whatsAppFeeReceiptTemplateLanguage: ['en'],
      whatsAppFeeReceiptLinkTemplateName: [''],
      whatsAppFeeReceiptLinkTemplateLanguage: ['en'],
      whatsAppFeeDueVoiceTemplateName: [''],
      whatsAppFeeDueVoiceTemplateLanguage: ['en'],
      whatsAppAutoPilotInvoiceTemplateName: [''],
      whatsAppAutoPilotInvoiceTemplateLanguage: ['en'],
      whatsAppFeeReceiptLinkEnabled: [true],
      whatsAppAutoPilotInvoiceAlertEnabled: [true],
      whatsAppDemandBillOnPrintEnabled: [false],
      whatsAppDemandBillTemplateName: [''],
      whatsAppDemandBillTemplateLanguage: ['en'],
      upiId: [''],
      upiMerchantName: [''],
      upiMerchantCode: ['8211'],
      upiQrEnabled: [true],
      upiAutoVerify: [true],
      bankName: [''],
      bankAccountNumber: ['', [Validators.pattern('^[0-9]{9,18}$')]],
      confirmAccountNumber: [''],
      bankIfscCode: ['', [Validators.pattern('^[A-Z]{4}0[A-Z0-9]{6}$')]],
      bankAccountHolderName: [''],
      bankAccountType: ['Current'],
      bankBranch: [''],
      adminUsername: ['admin', Validators.required],
      adminPassword: ['admin123', Validators.required],
      adminFullName: [''],
      hasSchoolModule: [true],
      hasCoachingModule: [true],
      hasHostelModule: [false],
      hasLibraryModule: [false],
      hasTransportModule: [false],
      hasOrnamentsModule: [false],
      subscriptionPlan: ['FreeTrial'],
      subscriptionStatus: ['TrialActive'],
      maxStudentsLimit: [50],
      maxBranchesLimit: [1],
      allowMultiBranch: [false],
      maxBiometricDevicesLimit: [1],
      allowCustomerBiometricDeviceManage: [false],
      branches: this.fb.array([])
    });
  }

  get branchesFormArray(): FormArray {
    return this.tenantForm.get('branches') as FormArray;
  }

  addBranchRow(isMain = false): void {
    const defaultName = isMain ? 'Main Branch' : '';
    const defaultCode = isMain ? 'MAIN' : '';
    this.branchesFormArray.push(this.fb.group({
      name: [defaultName, Validators.required],
      code: [defaultCode, Validators.required],
      email: [''],
      contactPhone: [''],
      address: [''],
      city: [''],
      state: [''],
      pincode: [''],
      isMainBranch: [isMain]
    }));
  }

  removeBranchRow(index: number): void {
    if (this.branchesFormArray.length > 1) {
      this.branchesFormArray.removeAt(index);
    }
  }

  onBranchCodeInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      this.branchesFormArray.at(index).get('code')?.setValue(input.value, { emitEvent: false });
    }
  }

  onAccountNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      input.value = input.value.replace(/[^0-9]/g, '');
      this.tenantForm.get('bankAccountNumber')?.setValue(input.value, { emitEvent: false });
      this.validateAccountMatch();
    }
  }

  onConfirmAccountNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      input.value = input.value.replace(/[^0-9]/g, '');
      this.tenantForm.get('confirmAccountNumber')?.setValue(input.value, { emitEvent: false });
      this.validateAccountMatch();
    }
  }

  onIfscInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      this.tenantForm.get('bankIfscCode')?.setValue(input.value, { emitEvent: false });
    }
  }

  validateAccountMatch(): void {
    const acc = this.tenantForm.get('bankAccountNumber')?.value?.trim();
    const confirm = this.tenantForm.get('confirmAccountNumber')?.value?.trim();
    const confirmCtrl = this.tenantForm.get('confirmAccountNumber');
    if (acc && confirm && acc !== confirm) {
      confirmCtrl?.setErrors({ mismatch: true });
    } else if (confirmCtrl?.hasError('mismatch')) {
      confirmCtrl.setErrors(null);
    }
  }

  getMaskedAccount(): string {
    const acc = this.tenantForm.get('bankAccountNumber')?.value;
    if (!acc || acc.length < 4) return '••••';
    return '••••' + acc.slice(-4);
  }

  get isSuperAdmin(): boolean {
    return this.authService.isSuperAdmin();
  }

  get currentTenantPlan(): string {
    const t = this.tenants[0];
    return t?.subscriptionPlan || this.authService.subscriptionPlan();
  }

  get currentTenantStatus(): string {
    const t = this.tenants[0];
    return t?.subscriptionStatus || this.authService.subscriptionStatus();
  }

  get currentMaxStudents(): number {
    const t = this.tenants[0];
    return t?.maxStudentsLimit || 50;
  }

  getTrialDaysText(t: TenantDto): string {
    if (!t.trialEndDate) return '';
    const diff = Math.ceil((new Date(t.trialEndDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    if (diff > 0) return `${diff} days trial`;
    if (diff === 0) return 'Trial expires today';
    return 'Trial expired';
  }

  get activeCount(): number {
    return this.tenants.filter(t => t.isActive).length;
  }

  get totalStudents(): number {
    return this.tenants.reduce((acc, t) => acc + (t.studentCount || 0), 0);
  }

  get totalBatches(): number {
    return this.tenants.reduce((acc, t) => acc + (t.batchCount || 0), 0);
  }

  ngOnInit(): void {
    this.loadTenants();
  }

  loadTenants(): void {
    this.loading = true;
    this.tenantService.getAllTenants().subscribe({
      next: (data) => {
        this.tenants = data || [];
        this.filterTenants();
        this.loading = false;
        const currentTenantId = this.authService.currentUser()?.tenantId;
        const current = currentTenantId ? this.tenants.find(t => t.id === currentTenantId) : undefined;
        if (current) {
          this.authService.updateTenantProfile(
            current.profilePhoto,
            current.name,
            current.code,
            current.officialSeal,
            current.digitalSignature
          );
        }
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  filterTenants(): void {
    const q = (this.searchQuery || '').trim().toLowerCase();
    if (!q) {
      this.filteredTenants = [...this.tenants];
    } else {
      this.filteredTenants = this.tenants.filter(t =>
        t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q)
      );
    }
  }

  openCreateModal(): void {
    this.isEditing = false;
    this.editingId = undefined;
    this.formError = '';
    this.profilePhotoPreview = null;
    this.officialSealPreview = null;
    this.digitalSignaturePreview = null;
    this.tenantForm.reset({
      name: '',
      code: '',
      email: '',
      contactPhone: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      website: '',
      affiliationNumber: '',
      establishedYear: '',
      whatsAppPhoneId: '',
      whatsAppAccessToken: '',
      upiId: '',
      upiMerchantName: '',
      upiMerchantCode: '8211',
      upiQrEnabled: true,
      upiAutoVerify: true,
      bankName: '',
      bankAccountNumber: '',
      confirmAccountNumber: '',
      bankIfscCode: '',
      bankAccountHolderName: '',
      bankAccountType: 'Current',
      bankBranch: '',
      adminUsername: 'admin',
      adminPassword: 'password123',
      adminFullName: '',
      hasSchoolModule: true,
      hasCoachingModule: true,
      hasHostelModule: false,
      hasLibraryModule: false,
      hasTransportModule: false,
      hasOrnamentsModule: false,
      subscriptionPlan: 'FreeTrial',
      subscriptionStatus: 'TrialActive',
      maxStudentsLimit: 50,
      maxBranchesLimit: 1,
      allowMultiBranch: false,
      maxBiometricDevicesLimit: 1,
      allowCustomerBiometricDeviceManage: false
    });
    this.branchesFormArray.clear();
    this.addBranchRow(true);
    this.tenantForm.get('adminUsername')?.setValidators([Validators.required]);
    this.tenantForm.get('adminUsername')?.updateValueAndValidity();
    this.tenantForm.get('adminPassword')?.setValidators([Validators.required]);
    this.tenantForm.get('adminPassword')?.updateValueAndValidity();
    this.tenantForm.get('code')?.enable();
    this.tenantForm.get('hasSchoolModule')?.enable();
    this.tenantForm.get('hasCoachingModule')?.enable();
    this.tenantForm.get('hasHostelModule')?.enable();
    this.tenantForm.get('hasLibraryModule')?.enable();
    this.tenantForm.get('hasTransportModule')?.enable();
    this.tenantForm.get('hasOrnamentsModule')?.enable();
    this.tenantForm.get('subscriptionPlan')?.enable();
    this.tenantForm.get('subscriptionStatus')?.enable();
    this.tenantForm.get('maxStudentsLimit')?.enable();
    this.tenantForm.get('maxBranchesLimit')?.enable();
    this.tenantForm.get('allowMultiBranch')?.enable();
    this.showModal = true;
  }

  onAllowMultiBranchChange(enabled: boolean): void {
    const currentLimit = Number(this.tenantForm.get('maxBranchesLimit')?.value || 1);
    if (enabled && currentLimit < 2) {
      this.tenantForm.patchValue({ maxBranchesLimit: 2 });
    }
  }

  isTenantModuleActive(t: TenantDto, moduleKey: 'school' | 'coaching' | 'hostel' | 'library' | 'transport' | 'ornaments'): boolean {
    const currentUser = this.authService.currentUser();
    // If this card is strictly for the currently signed-in tenant (match by tenantId only), dynamically track authService signals
    if (currentUser && currentUser.tenantId === t.id) {
      if (moduleKey === 'school') return this.authService.hasSchoolModule();
      if (moduleKey === 'coaching') return this.authService.hasCoachingModule();
      if (moduleKey === 'hostel') return this.authService.hasHostelModule();
      if (moduleKey === 'library') return this.authService.hasLibraryModule();
      if (moduleKey === 'transport') return this.authService.hasTransportModule();
      if (moduleKey === 'ornaments') return this.authService.hasOrnamentsModule();
    }
    // Respect LicensedModules CSV strictly when populated (matches backend MenuController)
    if (t.licensedModules !== null && t.licensedModules !== undefined) {
      const licensedSet = new Set(
        t.licensedModules.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
      );
      if (!licensedSet.has(moduleKey)) {
        return false;
      }
    }
    if (moduleKey === 'school') return t.hasSchoolModule ?? true;
    if (moduleKey === 'coaching') return t.hasCoachingModule ?? true;
    if (moduleKey === 'hostel') return !!t.hasHostelModule;
    if (moduleKey === 'library') return !!t.hasLibraryModule;
    if (moduleKey === 'transport') return !!t.hasTransportModule;
    if (moduleKey === 'ornaments') return !!t.hasOrnamentsModule;
    return false;
  }

  waHasPermanentToken = false;
  waSentLast24Hours = 0;
  waTokenCopied = false;

  copyWhatsAppToken(): void {
    const token = (this.tenantForm.get('whatsAppAccessToken')?.value || '').trim();
    if (!token) return;
    navigator.clipboard?.writeText(token).then(() => {
      this.waTokenCopied = true;
      setTimeout(() => { this.waTokenCopied = false; }, 2000);
    }).catch(() => {});
  }

  openEditModal(tenant: TenantDto): void {
    this.isEditing = true;
    this.editingId = tenant.id;
    this.activeModalTab = 'profile';
    this.formError = '';
    this.profilePhotoPreview = tenant.profilePhoto || null;
    this.officialSealPreview = tenant.officialSeal || null;
    this.digitalSignaturePreview = tenant.digitalSignature || null;
    this.showSealsLibrary = false;
    this.showSignaturesLibrary = false;
    this.savedSeals = this.parseAssetsJson(tenant.officialSealsJson);
    this.savedSignatures = this.parseAssetsJson(tenant.digitalSignaturesJson);
    if (this.savedSeals.length === 0 && tenant.officialSeal) {
      this.savedSeals = [{
        id: 'default-seal',
        title: 'Default Official Seal',
        url: tenant.officialSeal,
        isDefault: true
      }];
    }
    if (this.savedSignatures.length === 0 && tenant.digitalSignature) {
      this.savedSignatures = [{
        id: 'default-sign',
        title: 'Default Principal Sign',
        url: tenant.digitalSignature,
        isDefault: true
      }];
    }

    // Hydrate multi-asset Vault JSON silently in background (never block UI with loader or re-trigger branding loop)
    if (!tenant.officialSealsJson && !tenant.digitalSignaturesJson) {
      this.tenantService.getTenantById(tenant.id, true).subscribe({
        next: (full) => {
          if (this.editingId !== tenant.id) return;
          if (!this.officialSealPreview && full.officialSeal) {
            this.officialSealPreview = full.officialSeal;
          }
          if (!this.digitalSignaturePreview && full.digitalSignature) {
            this.digitalSignaturePreview = full.digitalSignature;
          }
          const seals = this.parseAssetsJson(full.officialSealsJson);
          if (seals.length > 0) this.savedSeals = seals;
          const signs = this.parseAssetsJson(full.digitalSignaturesJson);
          if (signs.length > 0) this.savedSignatures = signs;
        },
        error: () => {}
      });
    }
    this.branchesFormArray.clear();
    this.tenantForm.patchValue({
      name: tenant.name,
      code: tenant.code,
      email: tenant.email || '',
      contactPhone: tenant.contactPhone || '',
      address: tenant.address || '',
      city: tenant.city || '',
      state: tenant.state || '',
      pincode: tenant.pincode || '',
      website: tenant.website || '',
      affiliationNumber: tenant.affiliationNumber || '',
      establishedYear: tenant.establishedYear || '',
      whatsAppPhoneId: tenant.whatsAppPhoneId || '',
      whatsAppWabaId: '',
      whatsAppAccessToken: '',
      feeDueRemindersEnabled: true,
      dailyAbsenteeAlertEnabled: true,
      whatsAppFeeReceiptsEnabled: true,
      feeDueVoiceNoteEnabled: true,
      feeDueReminderStartDay: 5,
      feeDueReminderEndDay: 10,
      feeDueReminderStartTime: '09:00',
      feeDueReminderEndTime: '11:00',
      feeDueReminderFrequencyMode: 'OncePerWindow',
      whatsAppDailyMessageLimit: 250,
      whatsAppFeeReminderTemplateName: '',
      whatsAppFeeReminderTemplateLanguage: 'en',
      whatsAppAbsentAlertTemplateName: '',
      whatsAppAbsentAlertTemplateLanguage: 'en',
      whatsAppFeeReceiptTemplateName: '',
      whatsAppFeeReceiptTemplateLanguage: 'en',
      whatsAppFeeReceiptLinkTemplateName: '',
      whatsAppFeeReceiptLinkTemplateLanguage: 'en',
      whatsAppFeeDueVoiceTemplateName: '',
      whatsAppFeeDueVoiceTemplateLanguage: 'en',
      whatsAppAutoPilotInvoiceTemplateName: '',
      whatsAppAutoPilotInvoiceTemplateLanguage: 'en',
      whatsAppFeeReceiptLinkEnabled: true,
      whatsAppAutoPilotInvoiceAlertEnabled: true,
      whatsAppDemandBillOnPrintEnabled: false,
      whatsAppDemandBillTemplateName: '',
      whatsAppDemandBillTemplateLanguage: 'en',
      upiId: tenant.upiId || '',
      upiMerchantName: tenant.upiMerchantName || tenant.name || '',
      upiMerchantCode: tenant.upiMerchantCode || '8211',
      upiQrEnabled: tenant.upiQrEnabled !== false,
      upiAutoVerify: tenant.upiAutoVerify !== false,
      bankName: tenant.bankName || '',
      bankAccountNumber: tenant.bankAccountNumber || '',
      confirmAccountNumber: tenant.bankAccountNumber || '',
      bankIfscCode: tenant.bankIfscCode || '',
      bankAccountHolderName: tenant.bankAccountHolderName || tenant.name || '',
      bankAccountType: tenant.bankAccountType || 'Current',
      bankBranch: tenant.bankBranch || '',
      hasSchoolModule: this.isTenantModuleActive(tenant, 'school'),
      hasCoachingModule: this.isTenantModuleActive(tenant, 'coaching'),
      hasHostelModule: this.isTenantModuleActive(tenant, 'hostel'),
      hasLibraryModule: this.isTenantModuleActive(tenant, 'library'),
      hasTransportModule: this.isTenantModuleActive(tenant, 'transport'),
      hasOrnamentsModule: this.isTenantModuleActive(tenant, 'ornaments'),
      subscriptionPlan: tenant.subscriptionPlan || 'FreeTrial',
      subscriptionStatus: tenant.subscriptionStatus || 'TrialActive',
      maxStudentsLimit: tenant.maxStudentsLimit || 50,
      maxBranchesLimit: tenant.maxBranchesLimit || 1,
      allowMultiBranch: !!tenant.allowMultiBranch,
      maxBiometricDevicesLimit: tenant.maxBiometricDevicesLimit || 1,
      allowCustomerBiometricDeviceManage: !!tenant.allowCustomerBiometricDeviceManage
    });
    this.tenantForm.get('adminUsername')?.clearValidators();
    this.tenantForm.get('adminUsername')?.updateValueAndValidity();
    this.tenantForm.get('adminPassword')?.clearValidators();
    this.tenantForm.get('adminPassword')?.updateValueAndValidity();
    this.tenantForm.get('code')?.disable();

    this.waHasPermanentToken = false;
    this.waSentLast24Hours = 0;
    this.tenantService.getWhatsAppAutomation(tenant.id, true).subscribe({
      next: (wa) => {
        this.waHasPermanentToken = wa.hasPermanentToken;
        this.waSentLast24Hours = wa.sentLast24Hours;
        this.tenantForm.patchValue({
          whatsAppPhoneId: wa.whatsAppPhoneNumberId || tenant.whatsAppPhoneId || '',
          whatsAppWabaId: wa.whatsAppBusinessAccountId || '',
          whatsAppAccessToken: this.isSuperAdmin
            ? (wa.whatsAppCloudApiToken || '')
            : (wa.hasPermanentToken ? '••••••••••••••••••••••••••••' : ''),
          feeDueRemindersEnabled: wa.feeDueRemindersEnabled,
          dailyAbsenteeAlertEnabled: wa.dailyAbsenteeAlertEnabled,
          whatsAppFeeReceiptsEnabled: wa.whatsAppFeeReceiptsEnabled,
          feeDueVoiceNoteEnabled: wa.feeDueVoiceNoteEnabled,
          skipSundaysForWhatsApp: wa.skipSundaysForWhatsApp !== false,
          feeDueReminderStartDay: wa.feeDueReminderStartDay,
          feeDueReminderEndDay: wa.feeDueReminderEndDay,
          feeDueReminderStartTime: wa.feeDueReminderStartTime || '09:00',
          feeDueReminderEndTime: wa.feeDueReminderEndTime || '11:00',
          feeDueReminderFrequencyMode: wa.feeDueReminderFrequencyMode || 'OncePerWindow',
          whatsAppDailyMessageLimit: wa.whatsAppDailyMessageLimit,
          whatsAppFeeReminderTemplateName: wa.whatsAppFeeReminderTemplateName || '',
          whatsAppFeeReminderTemplateLanguage: wa.whatsAppFeeReminderTemplateLanguage || 'en',
          whatsAppAbsentAlertTemplateName: wa.whatsAppAbsentAlertTemplateName || '',
          whatsAppAbsentAlertTemplateLanguage: wa.whatsAppAbsentAlertTemplateLanguage || 'en',
          whatsAppFeeReceiptTemplateName: wa.whatsAppFeeReceiptTemplateName || '',
          whatsAppFeeReceiptTemplateLanguage: wa.whatsAppFeeReceiptTemplateLanguage || 'en',
          whatsAppFeeReceiptLinkTemplateName: wa.whatsAppFeeReceiptLinkTemplateName || '',
          whatsAppFeeReceiptLinkTemplateLanguage: wa.whatsAppFeeReceiptLinkTemplateLanguage || 'en',
          whatsAppFeeDueVoiceTemplateName: wa.whatsAppFeeDueVoiceTemplateName || '',
          whatsAppFeeDueVoiceTemplateLanguage: wa.whatsAppFeeDueVoiceTemplateLanguage || 'en',
          whatsAppAutoPilotInvoiceTemplateName: wa.whatsAppAutoPilotInvoiceTemplateName || '',
          whatsAppAutoPilotInvoiceTemplateLanguage: wa.whatsAppAutoPilotInvoiceTemplateLanguage || 'en',
          whatsAppFeeReceiptLinkEnabled: wa.whatsAppFeeReceiptLinkEnabled !== false,
          whatsAppAutoPilotInvoiceAlertEnabled: wa.whatsAppAutoPilotInvoiceAlertEnabled !== false,
          whatsAppDemandBillOnPrintEnabled: wa.whatsAppDemandBillOnPrintEnabled === true,
          whatsAppDemandBillTemplateName: wa.whatsAppDemandBillTemplateName || '',
          whatsAppDemandBillTemplateLanguage: wa.whatsAppDemandBillTemplateLanguage || 'en'
        });
      },
      error: () => {}
    });

    if (!this.isSuperAdmin) {
      this.tenantForm.get('whatsAppPhoneId')?.disable();
      this.tenantForm.get('whatsAppWabaId')?.disable();
      this.tenantForm.get('whatsAppAccessToken')?.disable();
      this.tenantForm.get('hasSchoolModule')?.disable();
      this.tenantForm.get('hasCoachingModule')?.disable();
      this.tenantForm.get('hasHostelModule')?.disable();
      this.tenantForm.get('hasLibraryModule')?.disable();
      this.tenantForm.get('hasTransportModule')?.disable();
      this.tenantForm.get('hasOrnamentsModule')?.disable();
      this.tenantForm.get('subscriptionPlan')?.disable();
      this.tenantForm.get('subscriptionStatus')?.disable();
      this.tenantForm.get('maxStudentsLimit')?.disable();
      this.tenantForm.get('maxBranchesLimit')?.disable();
      this.tenantForm.get('allowMultiBranch')?.disable();
      this.tenantForm.get('maxBiometricDevicesLimit')?.disable();
      this.tenantForm.get('allowCustomerBiometricDeviceManage')?.disable();
    } else {
      this.tenantForm.get('whatsAppPhoneId')?.enable();
      this.tenantForm.get('whatsAppWabaId')?.enable();
      this.tenantForm.get('whatsAppAccessToken')?.enable();
      this.tenantForm.get('hasSchoolModule')?.enable();
      this.tenantForm.get('hasCoachingModule')?.enable();
      this.tenantForm.get('hasHostelModule')?.enable();
      this.tenantForm.get('hasLibraryModule')?.enable();
      this.tenantForm.get('hasTransportModule')?.enable();
      this.tenantForm.get('hasOrnamentsModule')?.enable();
      this.tenantForm.get('subscriptionPlan')?.enable();
      this.tenantForm.get('subscriptionStatus')?.enable();
      this.tenantForm.get('maxStudentsLimit')?.enable();
      this.tenantForm.get('maxBranchesLimit')?.enable();
      this.tenantForm.get('allowMultiBranch')?.enable();
      this.tenantForm.get('maxBiometricDevicesLimit')?.enable();
      this.tenantForm.get('allowCustomerBiometricDeviceManage')?.enable();
    }

    this.showModal = true;
  }

  openUpiModal(tenant: TenantDto): void {
    this.openEditModal(tenant);
    this.activeModalTab = 'upi';
  }

  onCancel(): void {
    if (this.isEditing && this.activeModalTab !== 'profile') {
      this.activeModalTab = 'profile';
    } else {
      this.closeModal();
    }
  }

  closeModal(): void {
    this.showModal = false;
    this.isEditing = false;
    this.editingId = undefined;
    this.formSaving = false;
    this.formError = '';
    this.profilePhotoPreview = null;
    this.officialSealPreview = null;
    this.digitalSignaturePreview = null;
    this.showSealsLibrary = false;
    this.showSignaturesLibrary = false;
  }

  onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      this.tenantForm.get('code')?.setValue(input.value, { emitEvent: false });
    }
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      this.formError = '';

      try {
        // High performance client-side compression to ~25-40KB for instant loading
        this.profilePhotoPreview = await this.compressImage(file, 400, 400, 0.85);
      } catch {
        // Fallback to standard reader if canvas is unavailable
        const reader = new FileReader();
        reader.onload = () => {
          this.profilePhotoPreview = reader.result as string;
        };
        reader.readAsDataURL(file);
      }
    }
  }

  private compressImage(file: File, maxWidth = 400, maxHeight = 400, quality = 0.85): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();

      reader.onload = (e) => {
        img.onload = () => {
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(reader.result as string);
            return;
          }

          // Preserve PNG transparency; fall back to JPEG for opaque images
          const isPng = file.type === 'image/png';
          if (!isPng) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', isPng ? undefined : quality));
        };
        img.onerror = () => resolve(reader.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  }

  getPhotoUrl(photo?: string | null): string {
    return this.authService.resolveLogoUrl(photo) || '';
  }

  removePhoto(): void {
    this.profilePhotoPreview = null;
  }

  // ── Official Seal (मुहर / Rubber Stamp) ──────────────────────────────────
  async onSealSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      try {
        // Use large canvas so seal prints crisp and sharp; always PNG for transparency
        this.officialSealPreview = await this.compressPng(file, 600, 600);
      } catch {
        const reader = new FileReader();
        reader.onload = () => { this.officialSealPreview = reader.result as string; };
        reader.readAsDataURL(file);
      }
    }
  }

  removeSeal(): void {
    this.officialSealPreview = null;
  }

  // ── Principal / Controller Digital Signature ─────────────────────────────
  async onSignatureSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      try {
        // Wide canvas so signature stays sharp; always preserve PNG transparency
        this.digitalSignaturePreview = await this.compressPng(file, 800, 300);
      } catch {
        const reader = new FileReader();
        reader.onload = () => { this.digitalSignaturePreview = reader.result as string; };
        reader.readAsDataURL(file);
      }
    }
  }

  removeSignature(): void {
    this.digitalSignaturePreview = null;
  }

  // ── Multi-Asset Library Helpers & Runtime Dialog Openers ───────────────────
  parseAssetsJson(json?: string | null): TenantAssetItem[] {
    if (!json) return [];
    try {
      const parsed = JSON.parse(json);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((x: any) => ({
          id: x.id || x.Id || '',
          title: x.title || x.Title || (x.name || x.Name || 'Saved Item'),
          url: x.url || x.Url || '',
          isDefault: !!(x.isDefault ?? x.IsDefault),
          name: x.name || x.Name || '',
          createdAt: x.createdAt || x.CreatedAt || ''
        }))
        .filter((item: TenantAssetItem) => !!item.url);
    } catch {
      return [];
    }
  }

  openStampMaker(): void {
    const dialogRef = this.dialog.open(StampMakerDialogComponent, {
      width: '980px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      data: {
        instituteName: this.tenantForm.get('name')?.value || this.authService.getInstituteName(),
        city: this.tenantForm.get('city')?.value || '',
        establishedYear: this.tenantForm.get('establishedYear')?.value || ''
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.success) {
        if (result.asset) {
          if (result.asset.isDefault) {
            this.officialSealPreview = result.asset.url;
            this.savedSeals.forEach(s => s.isDefault = false);
          }
          this.savedSeals.push(result.asset);
        } else if (result.fallbackDataUrl) {
          this.officialSealPreview = result.fallbackDataUrl;
        }
        if (result.officialSealsJson) {
          this.savedSeals = this.parseAssetsJson(result.officialSealsJson);
        }
        if (result.officialSeal) {
          this.officialSealPreview = result.officialSeal;
        }
        this.showSealsLibrary = true;
        this.authService.updateTenantProfile(undefined, undefined, undefined, this.officialSealPreview, undefined, JSON.stringify(this.savedSeals));
        this.confirmDialog.alert('Official Seal Applied', 'New digital rubber stamp generated and saved to library successfully.', 'success');
      }
    });
  }

  openSignatureStudio(): void {
    const dialogRef = this.dialog.open(SignatureStudioDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      data: {
        signatoryName: this.authService.currentUser()?.fullName || 'Principal / Controller',
        designation: 'Principal / Controller'
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.success) {
        if (result.asset) {
          if (result.asset.isDefault) {
            this.digitalSignaturePreview = result.asset.url;
            this.savedSignatures.forEach(s => s.isDefault = false);
          }
          this.savedSignatures.push(result.asset);
        } else if (result.fallbackDataUrl) {
          this.digitalSignaturePreview = result.fallbackDataUrl;
        }
        if (result.digitalSignaturesJson) {
          this.savedSignatures = this.parseAssetsJson(result.digitalSignaturesJson);
        }
        if (result.digitalSignature) {
          this.digitalSignaturePreview = result.digitalSignature;
        }
        this.showSignaturesLibrary = true;
        this.authService.updateTenantProfile(undefined, undefined, undefined, undefined, this.digitalSignaturePreview, undefined, JSON.stringify(this.savedSignatures));
        this.confirmDialog.alert('Digital Signature Applied', 'New digital signature generated and saved to library successfully.', 'success');
      }
    });
  }

  selectDefaultSeal(seal: TenantAssetItem): void {
    this.officialSealPreview = seal.url;
    this.savedSeals.forEach(s => s.isDefault = (s.id === seal.id));
    this.tenantService.setDefaultTenantAsset('seal', seal.id).subscribe({
      next: (res) => {
        if (res.officialSealsJson) this.savedSeals = this.parseAssetsJson(res.officialSealsJson);
        if (res.officialSeal) this.officialSealPreview = res.officialSeal;
        this.authService.updateTenantProfile(undefined, undefined, undefined, this.officialSealPreview, undefined, JSON.stringify(this.savedSeals));
      }
    });
  }

  deleteSeal(seal: TenantAssetItem, event: MouseEvent): void {
    event.stopPropagation();
    this.confirmDialog.danger(
      'Delete Official Seal',
      `Are you sure you want to delete "${seal.title}" from library?`,
      'Delete'
    ).subscribe(ok => {
      if (ok) {
        this.tenantService.deleteTenantAsset('seal', seal.id).subscribe({
          next: (res) => {
            if (res.officialSealsJson) this.savedSeals = this.parseAssetsJson(res.officialSealsJson);
            this.officialSealPreview = res.officialSeal || null;
            this.authService.updateTenantProfile(undefined, undefined, undefined, this.officialSealPreview, undefined, JSON.stringify(this.savedSeals));
          }
        });
      }
    });
  }

  selectDefaultSignature(sig: TenantAssetItem): void {
    this.digitalSignaturePreview = sig.url;
    this.savedSignatures.forEach(s => s.isDefault = (s.id === sig.id));
    this.tenantService.setDefaultTenantAsset('signature', sig.id).subscribe({
      next: (res) => {
        if (res.digitalSignaturesJson) this.savedSignatures = this.parseAssetsJson(res.digitalSignaturesJson);
        if (res.digitalSignature) this.digitalSignaturePreview = res.digitalSignature;
        this.authService.updateTenantProfile(undefined, undefined, undefined, undefined, this.digitalSignaturePreview, undefined, JSON.stringify(this.savedSignatures));
      }
    });
  }

  deleteSignature(sig: TenantAssetItem, event: MouseEvent): void {
    event.stopPropagation();
    this.confirmDialog.danger(
      'Delete Signature',
      `Are you sure you want to delete "${sig.title}" from library?`,
      'Delete'
    ).subscribe(ok => {
      if (ok) {
        this.tenantService.deleteTenantAsset('signature', sig.id).subscribe({
          next: (res) => {
            if (res.digitalSignaturesJson) this.savedSignatures = this.parseAssetsJson(res.digitalSignaturesJson);
            this.digitalSignaturePreview = res.digitalSignature || null;
            this.authService.updateTenantProfile(undefined, undefined, undefined, undefined, this.digitalSignaturePreview, undefined, JSON.stringify(this.savedSignatures));
          }
        });
      }
    });
  }

  /** Compress & resize while preserving PNG transparency (no opaque background). */
  private compressPng(file: File, maxWidth: number, maxHeight: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = (e) => {
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          const ratio = Math.min(maxWidth / w, maxHeight / h, 1);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { resolve(reader.result as string); return; }
          // Do NOT fill background — keeps full transparency
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(reader.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  }

  selectReminderFrequencyToggle(mode: 'OncePerWindow' | 'StartAndEndOnly' | 'Daily', event: any): void {
    if (event?.checked) {
      this.tenantForm.patchValue({ feeDueReminderFrequencyMode: mode });
      return;
    }
    // Enforce mutually exclusive invariant: one of the 3 mode toggles must remain active
    const currentMode = this.tenantForm.get('feeDueReminderFrequencyMode')?.value;
    if (currentMode === mode && event?.source) {
      event.source.checked = true;
    }
  }

  isDispatchTimeRangeInvalid(): boolean {
    const val = this.tenantForm?.getRawValue();
    if (!val?.feeDueRemindersEnabled) return false;
    const start = (val.feeDueReminderStartTime || '').trim();
    const end = (val.feeDueReminderEndTime || '').trim();
    if (!start || !end) return false;
    return end <= start;
  }

  getReminderCyclePreview(): { startDay: number; endDay: number; cycleLabel: string; summary: string; isTimeInvalid: boolean } {
    const val = this.tenantForm?.getRawValue();
    const rawStart = Number(val?.feeDueReminderStartDay) || 5;
    const rawEnd = Number(val?.feeDueReminderEndDay) || 10;
    const startDay = Math.min(28, Math.max(1, rawStart));
    const endDay = Math.min(28, Math.max(1, rawEnd));
    const startTime = (val?.feeDueReminderStartTime || '09:00').trim();
    const endTime = (val?.feeDueReminderEndTime || '11:00').trim();
    const mode = (val?.feeDueReminderFrequencyMode || 'OncePerWindow').trim();

    // Derive current IST date dynamically (zero hardcoded month/year)
    const istParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const y = Number(istParts.find(p => p.type === 'year')?.value || new Date().getFullYear());
    const m = Number(istParts.find(p => p.type === 'month')?.value || (new Date().getMonth() + 1));
    const d = Number(istParts.find(p => p.type === 'day')?.value || new Date().getDate());

    const formatIstDayMonth = (yearVal: number, monthVal: number, dayVal: number) =>
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }).format(new Date(Date.UTC(yearVal, monthVal - 1, dayVal, 6, 0, 0)));

    let cycleStartLabel = '';
    let cycleEndLabel = '';
    if (startDay <= endDay) {
      cycleStartLabel = formatIstDayMonth(y, m, startDay);
      cycleEndLabel = formatIstDayMonth(y, m, endDay);
    } else if (d >= startDay) {
      cycleStartLabel = formatIstDayMonth(y, m, startDay);
      const nextM = m === 12 ? 1 : m + 1;
      const nextY = m === 12 ? y + 1 : y;
      cycleEndLabel = formatIstDayMonth(nextY, nextM, endDay);
    } else {
      const prevM = m === 1 ? 12 : m - 1;
      const prevY = m === 1 ? y - 1 : y;
      cycleStartLabel = formatIstDayMonth(prevY, prevM, startDay);
      cycleEndLabel = formatIstDayMonth(y, m, endDay);
    }

    const cycleLabel = `Day ${startDay} – Day ${endDay} • ${startTime}–${endTime} IST`;
    if (this.isDispatchTimeRangeInvalid()) {
      return {
        startDay,
        endDay,
        cycleLabel,
        summary: `Dispatch End Time (${endTime}) must be strictly later than Start Time (${startTime}). Please correct the time range before saving.`,
        isTimeInvalid: true
      };
    }

    const summary = mode === 'OncePerWindow'
      ? `1-Time Mode: Parents who already received a successful (200 OK) fee reminder on or after ${cycleStartLabel} will NOT receive duplicates — only pending/failed or newly invoiced parents are notified.`
      : mode === 'StartAndEndOnly'
        ? `2-Time Mode (Smart Option B): Wave 1 goes on ${cycleStartLabel} (with automatic catch-up inside window if skipped by Sunday/250 cap), and Wave 2 final reminder goes on ${cycleEndLabel} to still-unpaid parents (strictly max 2 messages per cycle).`
        : mode === 'Every3Days'
          ? `Each unpaid parent receives at most 1 reminder every 3 days during Day ${startDay}–${endDay}.`
          : mode === 'Every5Days'
            ? `Each unpaid parent receives at most 1 reminder every 5 days during Day ${startDay}–${endDay}.`
            : `Daily Mode: Unpaid parents receive 1 reminder per day from Day ${startDay} to Day ${endDay} until cleared (no same-day duplicate).`;

    return { startDay, endDay, cycleLabel, summary, isTimeInvalid: false };
  }

  private handleInvalidTenantForm(): void {
    this.tenantForm.markAllAsTouched();
    const tabMap: Record<string, { tab: 'profile' | 'upi' | 'whatsapp' | 'modules'; label: string }> = {
      name: { tab: 'profile', label: 'Institute Name' },
      code: { tab: 'profile', label: 'Institute Code' },
      email: { tab: 'profile', label: 'Email Address' },
      adminUsername: { tab: 'profile', label: 'Administrator Username' },
      adminPassword: { tab: 'profile', label: 'Administrator Password' },
      bankAccountNumber: { tab: 'upi', label: 'Settlement Bank Account Number (9–18 digits)' },
      confirmAccountNumber: { tab: 'upi', label: 'Confirm Bank Account Number' },
      bankIfscCode: { tab: 'upi', label: 'Bank IFSC Code (11 chars e.g. SBIN0001234)' },
      feeDueReminderStartDay: { tab: 'whatsapp', label: 'Reminder Window Start Day (1–28)' },
      feeDueReminderEndDay: { tab: 'whatsapp', label: 'Reminder Window End Day (1–28)' },
      whatsAppDailyMessageLimit: { tab: 'whatsapp', label: '24-Hour Daily Message Cap' }
    };

    const invalidLabels: string[] = [];
    let firstTab: 'profile' | 'upi' | 'whatsapp' | 'modules' | null = null;
    for (const key of Object.keys(this.tenantForm.controls)) {
      const ctrl = this.tenantForm.get(key);
      if (ctrl && ctrl.invalid) {
        const meta = tabMap[key];
        if (meta) {
          if (!firstTab) firstTab = meta.tab;
          invalidLabels.push(meta.label);
        } else {
          invalidLabels.push(key);
        }
      }
    }

    if (firstTab && this.isEditing) {
      this.activeModalTab = firstTab;
    }
    const detail = invalidLabels.length > 0
      ? `Please fix: ${invalidLabels.join(', ')}.`
      : 'Please check highlighted fields across the form tabs before saving.';
    this.formError = detail;
    this.confirmDialog.alert('Validation Required', detail, 'warning');
  }

  saveTenant(): void {
    if (this.formSaving) return;
    if (this.tenantForm.invalid) {
      this.handleInvalidTenantForm();
      return;
    }
    if (this.isDispatchTimeRangeInvalid()) {
      if (this.isEditing) {
        this.activeModalTab = 'whatsapp';
      }
      this.confirmDialog.alert(
        'Invalid Dispatch Time Window',
        'Dispatch End Time (IST) must be later than Dispatch Start Time (IST). Please adjust the time range before saving.',
        'warning'
      );
      return;
    }

    this.formSaving = true;
    this.formError = '';
    const val = this.tenantForm.getRawValue();
    const targetId = this.editingId || this.authService.currentUser()?.tenantId;

    if (this.isEditing && targetId) {
      const licensedModulesList: string[] = [];
      if (val.hasSchoolModule) licensedModulesList.push('School');
      if (val.hasCoachingModule) licensedModulesList.push('Coaching');
      if (val.hasHostelModule) licensedModulesList.push('Hostel');
      if (val.hasLibraryModule) licensedModulesList.push('Library');
      if (val.hasTransportModule) licensedModulesList.push('Transport');
      if (val.hasOrnamentsModule) licensedModulesList.push('Ornaments');

      const updateDto: UpdateTenantDto = {
        name: val.name?.trim() || '',
        email: val.email?.trim() || null,
        contactPhone: val.contactPhone?.trim() || null,
        address: val.address?.trim() || null,
        city: val.city?.trim() || null,
        state: val.state?.trim() || null,
        pincode: val.pincode?.trim() || null,
        website: val.website?.trim() || null,
        affiliationNumber: val.affiliationNumber?.trim() || null,
        establishedYear: val.establishedYear?.trim() || null,
        profilePhoto: this.profilePhotoPreview,
        officialSeal: this.officialSealPreview,
        digitalSignature: this.digitalSignaturePreview,
        officialSealsJson: JSON.stringify(this.savedSeals),
        digitalSignaturesJson: JSON.stringify(this.savedSignatures),
        whatsAppPhoneId: this.isSuperAdmin ? (val.whatsAppPhoneId?.trim() || null) : null,
        whatsAppAccessToken: this.isSuperAdmin ? (val.whatsAppAccessToken?.trim() || null) : null,
        upiId: val.upiId?.trim() || null,
        upiMerchantName: val.upiMerchantName?.trim() || null,
        upiMerchantCode: val.upiMerchantCode?.trim() || '8211',
        upiQrEnabled: val.upiQrEnabled !== false,
        upiAutoVerify: val.upiAutoVerify !== false,
        bankName: val.bankName?.trim() || null,
        bankAccountNumber: val.bankAccountNumber?.trim() || null,
        bankIfscCode: val.bankIfscCode?.trim()?.toUpperCase() || null,
        bankAccountHolderName: val.bankAccountHolderName?.trim() || null,
        bankAccountType: val.bankAccountType?.trim() || 'Current',
        bankBranch: val.bankBranch?.trim() || null,
        hasSchoolModule: !!val.hasSchoolModule,
        hasCoachingModule: !!val.hasCoachingModule,
        hasHostelModule: !!val.hasHostelModule,
        hasLibraryModule: !!val.hasLibraryModule,
        hasTransportModule: !!val.hasTransportModule,
        hasOrnamentsModule: !!val.hasOrnamentsModule,
        licensedModules: this.isSuperAdmin ? licensedModulesList.join(',') : undefined,
        subscriptionPlan: val.subscriptionPlan,
        subscriptionStatus: val.subscriptionStatus,
        maxStudentsLimit: val.maxStudentsLimit ? Number(val.maxStudentsLimit) : undefined,
        maxBranchesLimit: val.maxBranchesLimit ? Number(val.maxBranchesLimit) : undefined,
        allowMultiBranch: this.isSuperAdmin ? !!val.allowMultiBranch : undefined,
        maxBiometricDevicesLimit: val.maxBiometricDevicesLimit ? Number(val.maxBiometricDevicesLimit) : undefined,
        allowCustomerBiometricDeviceManage: this.isSuperAdmin ? !!val.allowCustomerBiometricDeviceManage : undefined
      };

      this.tenantService.updateTenant(targetId, updateDto).subscribe({
        next: (res: any) => {
          const resolvedModules = {
            hasSchoolModule: res?.hasSchoolModule ?? !!val.hasSchoolModule,
            hasCoachingModule: res?.hasCoachingModule ?? !!val.hasCoachingModule,
            hasHostelModule: res?.hasHostelModule ?? !!val.hasHostelModule,
            hasLibraryModule: res?.hasLibraryModule ?? !!val.hasLibraryModule,
            hasTransportModule: res?.hasTransportModule ?? !!val.hasTransportModule,
            hasOrnamentsModule: res?.hasOrnamentsModule ?? !!val.hasOrnamentsModule,
            licensedModules: res?.licensedModules ?? updateDto.licensedModules
          };

          const idx = this.tenants.findIndex(t => t.id === targetId);
          if (idx !== -1) {
            this.tenants[idx] = {
              ...this.tenants[idx],
              ...updateDto,
              ...resolvedModules,
              id: targetId,
              profilePhoto: res?.profilePhoto || updateDto.profilePhoto
            };
            this.filterTenants();
          }

          if (this.authService.currentUser()?.tenantId === targetId) {
            this.authService.updateTenantProfile(
              res?.profilePhoto || updateDto.profilePhoto,
              updateDto.name,
              res?.code,
              res?.officialSeal || updateDto.officialSeal,
              res?.digitalSignature || updateDto.digitalSignature,
              res?.officialSealsJson || updateDto.officialSealsJson,
              res?.digitalSignaturesJson || updateDto.digitalSignaturesJson
            );
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('imserp-tenant-updated'));
            }
            this.authService.updateTenantModules(resolvedModules);
            this.authService.updateSubscription({
              subscriptionPlan: val.subscriptionPlan,
              subscriptionStatus: val.subscriptionStatus,
              maxStudentsLimit: val.maxStudentsLimit ? Number(val.maxStudentsLimit) : undefined,
              maxBranchesLimit: val.maxBranchesLimit ? Number(val.maxBranchesLimit) : undefined
            });
          }

          const finalizeTenantSave = () => {
            this.formSaving = false;
            this.closeModal();
            this.loadTenants();
            this.confirmDialog.alert(
              'Institute Settings Saved',
              'Institute profile, WhatsApp automation, Dynamic UPI Gateway, and Modules & Licensing settings have been saved successfully.',
              'success'
            );
          };

          if (this.isSuperAdmin) {
            this.tenantService.updateWhatsAppAutomation(targetId, {
              whatsAppPhoneNumberId: val.whatsAppPhoneId?.trim() || null,
              whatsAppBusinessAccountId: val.whatsAppWabaId?.trim() || null,
              whatsAppCloudApiToken: val.whatsAppAccessToken?.trim() || null,
              feeDueRemindersEnabled: val.feeDueRemindersEnabled !== false,
              dailyAbsenteeAlertEnabled: val.dailyAbsenteeAlertEnabled !== false,
              whatsAppFeeReceiptsEnabled: val.whatsAppFeeReceiptsEnabled !== false,
              feeDueVoiceNoteEnabled: val.feeDueVoiceNoteEnabled !== false,
              skipSundaysForWhatsApp: val.skipSundaysForWhatsApp !== false,
              feeDueReminderStartDay: Number(val.feeDueReminderStartDay) || 5,
              feeDueReminderEndDay: Number(val.feeDueReminderEndDay) || 10,
              feeDueReminderStartTime: val.feeDueReminderStartTime || '09:00',
              feeDueReminderEndTime: val.feeDueReminderEndTime || '11:00',
              feeDueReminderFrequencyMode: val.feeDueReminderFrequencyMode || 'OncePerWindow',
              whatsAppDailyMessageLimit: Number(val.whatsAppDailyMessageLimit ?? 250),
              whatsAppFeeReminderTemplateName: val.whatsAppFeeReminderTemplateName?.trim() || null,
              whatsAppFeeReminderTemplateLanguage: val.whatsAppFeeReminderTemplateLanguage?.trim() || 'en',
              whatsAppAbsentAlertTemplateName: val.whatsAppAbsentAlertTemplateName?.trim() || null,
              whatsAppAbsentAlertTemplateLanguage: val.whatsAppAbsentAlertTemplateLanguage?.trim() || 'en',
              whatsAppFeeReceiptTemplateName: val.whatsAppFeeReceiptTemplateName?.trim() || null,
              whatsAppFeeReceiptTemplateLanguage: val.whatsAppFeeReceiptTemplateLanguage?.trim() || 'en',
              whatsAppFeeReceiptLinkTemplateName: val.whatsAppFeeReceiptLinkTemplateName?.trim() || null,
              whatsAppFeeReceiptLinkTemplateLanguage: val.whatsAppFeeReceiptLinkTemplateLanguage?.trim() || 'en',
              whatsAppFeeDueVoiceTemplateName: val.whatsAppFeeDueVoiceTemplateName?.trim() || null,
              whatsAppFeeDueVoiceTemplateLanguage: val.whatsAppFeeDueVoiceTemplateLanguage?.trim() || 'en',
              whatsAppAutoPilotInvoiceTemplateName: val.whatsAppAutoPilotInvoiceTemplateName?.trim() || null,
              whatsAppAutoPilotInvoiceTemplateLanguage: val.whatsAppAutoPilotInvoiceTemplateLanguage?.trim() || 'en',
              whatsAppFeeReceiptLinkEnabled: val.whatsAppFeeReceiptLinkEnabled !== false,
              whatsAppAutoPilotInvoiceAlertEnabled: val.whatsAppAutoPilotInvoiceAlertEnabled !== false,
              whatsAppDemandBillOnPrintEnabled: val.whatsAppDemandBillOnPrintEnabled === true,
              whatsAppDemandBillTemplateName: val.whatsAppDemandBillTemplateName?.trim() || null,
              whatsAppDemandBillTemplateLanguage: val.whatsAppDemandBillTemplateLanguage?.trim() || 'en'
            }).subscribe({
              next: () => finalizeTenantSave(),
              error: (waErr: any) => {
                this.formSaving = false;
                this.loadTenants();
                this.activeModalTab = 'whatsapp';
                const msg = waErr?.error?.message || 'WhatsApp automation settings validation failed.';
                this.confirmDialog.alert(
                  'Modules Saved, Check WhatsApp Tab',
                  `Profile & Module licensing saved to database, but WhatsApp Automation returned: ${msg}`,
                  'warning'
                );
              }
            });
          } else {
            finalizeTenantSave();
          }
        },
        error: (err) => {
          this.formSaving = false;
          const msg = err?.error?.message || 'Failed to update institute details.';
          this.formError = msg;
          this.confirmDialog.alert('Save Failed', msg, 'danger');
        }
      });
    } else {
      const branchesList = (this.branchesFormArray.value || [])
        .filter((b: any) => b.name && b.name.trim().length > 0)
        .map((b: any) => ({
          name: b.name.trim(),
          code: (b.code || 'MAIN').trim().toUpperCase(),
          email: b.email?.trim() || null,
          contactPhone: b.contactPhone?.trim() || null,
          address: b.address?.trim() || null,
          city: b.city?.trim() || null,
          state: b.state?.trim() || null,
          pincode: b.pincode?.trim() || null,
          isMainBranch: !!b.isMainBranch
        }));

      const createDto: CreateTenantDto = {
        name: val.name.trim(),
        code: val.code.trim().toUpperCase(),
        email: val.email?.trim() || null,
        contactPhone: val.contactPhone?.trim() || null,
        address: val.address?.trim() || null,
        city: val.city?.trim() || null,
        state: val.state?.trim() || null,
        pincode: val.pincode?.trim() || null,
        website: val.website?.trim() || null,
        affiliationNumber: val.affiliationNumber?.trim() || null,
        establishedYear: val.establishedYear?.trim() || null,
        profilePhoto: this.profilePhotoPreview,
        officialSeal: this.officialSealPreview,
        digitalSignature: this.digitalSignaturePreview,
        whatsAppPhoneId: this.isSuperAdmin ? (val.whatsAppPhoneId?.trim() || null) : null,
        whatsAppAccessToken: this.isSuperAdmin ? (val.whatsAppAccessToken?.trim() || null) : null,
        adminUsername: val.adminUsername.trim(),
        adminPassword: val.adminPassword,
        adminFullName: val.adminFullName?.trim() || `${val.name.trim()} Administrator`,
        branches: branchesList,
        hasSchoolModule: val.hasSchoolModule,
        hasCoachingModule: val.hasCoachingModule,
        hasHostelModule: val.hasHostelModule,
        hasLibraryModule: val.hasLibraryModule,
        hasTransportModule: val.hasTransportModule,
        hasOrnamentsModule: val.hasOrnamentsModule,
        subscriptionPlan: val.subscriptionPlan || 'FreeTrial',
        maxStudentsLimit: val.maxStudentsLimit ? Number(val.maxStudentsLimit) : 50,
        maxBranchesLimit: val.maxBranchesLimit ? Number(val.maxBranchesLimit) : 1,
        allowMultiBranch: this.isSuperAdmin ? (!!val.allowMultiBranch || branchesList.length > 1) : false,
        maxBiometricDevicesLimit: val.maxBiometricDevicesLimit ? Number(val.maxBiometricDevicesLimit) : 1,
        allowCustomerBiometricDeviceManage: this.isSuperAdmin ? !!val.allowCustomerBiometricDeviceManage : false
      };

      this.tenantService.createTenant(createDto).subscribe({
        next: () => {
          this.closeModal();
          this.loadTenants();
        },
        error: (err) => {
          this.formSaving = false;
          this.formError = err?.error?.message || 'Failed to provision institute.';
        }
      });
    }
  }

  toggleStatus(tenant: TenantDto): void {
    this.tenantService.toggleTenantStatus(tenant.id).subscribe({
      next: (res) => {
        tenant.isActive = res.isActive;
      },
      error: () => {}
    });
  }

  openBiometricModelsCatalog(): void {
    this.dialog.open(BiometricModelsDialogComponent, {
      width: '880px',
      maxWidth: '96vw'
    });
  }

  openTenantBiometricTerminalsModal(tenant: TenantDto): void {
    this.dialog.open(TenantBiometricTerminalsDialogComponent, {
      width: '920px',
      maxWidth: '96vw',
      data: {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantCode: tenant.code,
        maxBiometricDevicesLimit: tenant.maxBiometricDevicesLimit || 1,
        allowCustomerBiometricDeviceManage: !!tenant.allowCustomerBiometricDeviceManage
      }
    });
  }

  formatFullAddress(t: TenantDto): string {
    return [t.address, t.city, t.state, t.pincode].filter(p => !!p).join(', ');
  }
}
