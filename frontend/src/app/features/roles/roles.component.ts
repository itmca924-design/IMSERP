import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { RolesService, RoleDto, RolePermissionDto, CreateRoleDto } from '../../core/services/roles.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuService } from '../../core/services/menu.service';
import { TenantService, TenantDto } from '../../core/services/tenant.service';
import { RoleEditDialogComponent } from './role-edit-dialog.component';

interface ModuleGroup {
  moduleName: string;
  totalPages: number;
  items: { index: number; group: FormGroup }[];
}

interface ModuleHeaderState {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  indeterminate: {
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
  };
}

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatCardModule,
    MatTableModule,
    MatCheckboxModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatChipsModule,
    MatTooltipModule,
    MatSelectModule,
    MatDialogModule
],
  template: `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Role Management & Page Permissions</h1>
          <p class="page-subtitle">Configure user roles and granular hierarchical access rights per module and page.</p>
        </div>
      </div>
    
      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }
    
      <div class="roles-layout">
        <!-- Roles List Sidebar Card -->
        <mat-card class="roles-sidebar-card mat-elevation-z2">
          <div class="card-header">
            <h3 class="card-title">User Roles</h3>
            <button mat-mini-fab color="primary" (click)="openCreateRoleDialog()" title="Create New Role">
              <mat-icon>add</mat-icon>
            </button>
          </div>
    
          <!-- SuperAdmin Tenant Scope Selector -->
          @if (isSuperAdmin && tenants.length > 0) {
            <div class="tenant-scope-wrapper">
              <mat-form-field appearance="outline" class="tenant-scope-field" subscriptSizing="dynamic">
                <mat-label>Institute Scope</mat-label>
                <mat-select [value]="selectedTenantId" (selectionChange)="onTenantFilterChange($event.value)">
                  <mat-option [value]="null">🏢 All / Platform Console Template</mat-option>
                  @for (t of tenants; track t) {
                    <mat-option [value]="t.id">
                      🏫 {{ t.name }} ({{ t.code }})
                    </mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
          }
    
          <div class="role-list">
            @for (role of roles; track role) {
              <div
                class="role-item"
                [class.active]="selectedRole?.id === role.id && !isNewRole"
                (click)="selectRole(role)"
                >
                <div class="role-info">
                  <span class="role-name">{{ role.name }}</span>
                  <span class="role-users">{{ role.userCount }} Assigned Users</span>
                </div>
                <div class="role-item-actions" (click)="$event.stopPropagation()">
                  <button (click)="openEditRoleDialog(role)" title="Edit Role Details" class="role-action-btn edit-act" mat-icon-button>
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button color="warn" (click)="deleteRole(role)" title="Delete Role" class="role-action-btn del-act"
                    [disabled]="role.userCount> 0 || isSystemRole(role)" mat-icon-button>
                    <mat-icon>delete</mat-icon>
                  </button>
                </div>
              </div>
            }
          </div>
        </mat-card>
    
        <!-- Role Configuration & Hierarchical Rights Matrix Card -->
        @if (roleForm) {
          <mat-card class="matrix-card mat-elevation-z2">
            <form [formGroup]="roleForm" (ngSubmit)="saveRole()">
              <div class="matrix-header">
                <div>
                  <h2>{{ isNewRole ? 'Create New Role' : 'Hierarchical Permissions Matrix: ' + selectedRole?.name }}</h2>
                  <p class="muted-text">Toggle permissions by module or individually for granular page actions.</p>
                </div>
                <div class="matrix-actions-group">
                  @if (!isNewRole && selectedRole) {
                    <button type="button" (click)="openEditRoleDialog(selectedRole)" class="hdr-btn app-button-update" matButton="filled">
                      <mat-icon>edit</mat-icon> <span>Edit Role</span>
                    </button>
                  }
                  @if (!isNewRole && selectedRole) {
                    <button color="warn" type="button" (click)="deleteRole(selectedRole)"
                      [disabled]="(selectedRole.userCount || 0)> 0 || isSystemRole(selectedRole)" class="hdr-btn"
                      [title]="isSystemRole(selectedRole) ? 'System role cannot be deleted' : ((selectedRole.userCount || 0) > 0 ? 'Cannot delete role with assigned users' : 'Delete this role')" matButton="filled">
                      <mat-icon>delete</mat-icon> <span>Delete Role</span>
                    </button>
                  }
                  <button color="primary" type="submit" [disabled]="roleForm.invalid || saving" matButton="filled" class="app-button-save">
                    @if (saving) {
                      <mat-spinner diameter="20" class="btn-spinner"></mat-spinner>
                    }
                    @if (!saving) {
                      <mat-icon>save</mat-icon>
                    }
                    <span>Save Permissions</span>
                  </button>
                </div>
              </div>
              <div class="form-row">
                <mat-form-field appearance="outline" class="half-width">
                  <mat-label>Role Name</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. Accountant / Faculty" />
                  @if (roleForm.get('name')?.hasError('required')) {
                    <mat-error>Role name is required</mat-error>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline" class="half-width">
                  <mat-label>Role Description</mat-label>
                  <input matInput formControlName="description" placeholder="Short summary of responsibilities" />
                </mat-form-field>
              </div>
              <!-- Smart Preset Quick Action Toolbar -->
              <div class="preset-toolbar">
                <span class="preset-label">Smart Access Presets:</span>
                <button color="primary" type="button" (click)="grantAll()" matButton="filled">
                  <mat-icon>bolt</mat-icon> Grant Full Access
                </button>
                <button type="button" (click)="grantReadOnly()" matButton="filled">
                  <mat-icon>visibility</mat-icon> Read-Only Access
                </button>
                <button color="warn" type="button" (click)="revokeAll()" matButton="filled">
                  <mat-icon>block</mat-icon> Revoke All
                </button>
                <span class="toolbar-spacer"></span>
                <button type="button" class="collapse-all-btn" (click)="toggleAllModules()"
                  [title]="areAllModulesCollapsed ? 'Expand All Modules' : 'Collapse All Modules'" matButton="filled">
                  <mat-icon>{{ areAllModulesCollapsed ? 'unfold_more' : 'unfold_less' }}</mat-icon>
                  <span>{{ areAllModulesCollapsed ? 'Expand All' : 'Collapse All' }}</span>
                </button>
              </div>
              <!-- Reactive Matrix Search Bar -->
              <div class="matrix-search-bar">
                <mat-form-field appearance="outline" class="matrix-search-field" subscriptSizing="dynamic">
                  <mat-label>Search Page, Navigation Route, or Module</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input
                    matInput
                    [formControl]="matrixSearchControl"
                    placeholder="Type page name or route (e.g. online, live classes, /online-classes, fees)..." />
                  @if (matrixSearchControl.value) {
                    <button
                      type="button"
                      matSuffix
                      mat-icon-button
                      (click)="clearMatrixSearch()"
                      matTooltip="Clear search">
                      <mat-icon>close</mat-icon>
                    </button>
                  }
                </mat-form-field>
                @if (isSearchFiltering) {
                  <span class="matrix-search-badge">
                    Showing <strong>{{ filteredPagesCount }}</strong> matching {{ filteredPagesCount === 1 ? 'page' : 'pages' }}
                    in <strong>{{ filteredModuleGroups.length }}</strong> {{ filteredModuleGroups.length === 1 ? 'module' : 'modules' }}
                  </span>
                }
              </div>

              <!-- Hierarchical Module & Page Matrix -->
              <div class="hierarchical-matrix-container">
                @if (filteredModuleGroups.length === 0) {
                  <div class="empty-search-state">
                    <mat-icon>search_off</mat-icon>
                    <h4>No matching pages found for "{{ matrixSearchControl.value }}"</h4>
                    <p>Try searching a different keyword like online, timetable, fees, or click Clear Search.</p>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="clearMatrixSearch()">
                      <mat-icon>clear</mat-icon>
                      <span>Clear Search</span>
                    </button>
                  </div>
                }
                @for (mod of filteredModuleGroups; track mod.moduleName) {
                  <div class="module-block" [class.is-collapsed]="isModuleCollapsed(mod.moduleName)">
                    <!-- Module Header Bar -->
                    <div class="module-header" (click)="toggleModuleCollapse(mod.moduleName)">
                      <div class="module-title-box">
                        <mat-icon class="collapse-toggle-icon" [class.rotated]="!isModuleCollapsed(mod.moduleName)">
                          chevron_right
                        </mat-icon>
                        <mat-icon color="primary" class="mod-icon">category</mat-icon>
                        <span class="mod-title-text">{{ mod.moduleName }} Module</span>
                        <span class="module-items-badge">
                          @if (isSearchFiltering && mod.items.length !== mod.totalPages) {
                            {{ mod.items.length }} / {{ mod.totalPages }} Pages
                          } @else {
                            {{ mod.items.length }} {{ mod.items.length === 1 ? 'Page' : 'Pages' }}
                          }
                        </span>
                      </div>
                      <div class="module-master-toggles" (click)="$event.stopPropagation()">
                        <span class="mod-toggle-label">Module Toggles:</span>
                        <mat-checkbox
                          color="primary"
                          [checked]="getHeaderState(mod.moduleName, 'canView')"
                          [indeterminate]="getHeaderIndeterminate(mod.moduleName, 'canView')"
                          (change)="toggleModuleAction(mod, 'canView', $event.checked)"
                          matTooltip="Toggle View for all pages in {{ mod.moduleName }}">
                          View All
                        </mat-checkbox>
                        <mat-checkbox
                          color="primary"
                          [checked]="getHeaderState(mod.moduleName, 'canCreate')"
                          [indeterminate]="getHeaderIndeterminate(mod.moduleName, 'canCreate')"
                          (change)="toggleModuleAction(mod, 'canCreate', $event.checked)"
                          matTooltip="Toggle Create for all pages in {{ mod.moduleName }}">
                          Create All
                        </mat-checkbox>
                        <mat-checkbox
                          color="primary"
                          [checked]="getHeaderState(mod.moduleName, 'canEdit')"
                          [indeterminate]="getHeaderIndeterminate(mod.moduleName, 'canEdit')"
                          (change)="toggleModuleAction(mod, 'canEdit', $event.checked)"
                          matTooltip="Toggle Edit for all pages in {{ mod.moduleName }}">
                          Edit All
                        </mat-checkbox>
                        <mat-checkbox
                          color="warn"
                          [checked]="getHeaderState(mod.moduleName, 'canDelete')"
                          [indeterminate]="getHeaderIndeterminate(mod.moduleName, 'canDelete')"
                          (change)="toggleModuleAction(mod, 'canDelete', $event.checked)"
                          matTooltip="Toggle Delete for all pages in {{ mod.moduleName }}">
                          Delete All
                        </mat-checkbox>
                      </div>
                    </div>
                    <!-- Child Pages Table in Animated Collapsible Wrapper -->
                    <div class="module-collapse-wrapper" [class.is-expanded]="!isModuleCollapsed(mod.moduleName)">
                      <div class="module-collapse-inner">
                        <div class="table-responsive-wrapper">
                          <table class="rights-table">
                            <thead>
                              <tr>
                                <th class="page-col">Page Title / Navigation Route</th>
                                <th class="text-center action-col">View / Access Page</th>
                                <th class="text-center action-col">Create Right</th>
                                <th class="text-center action-col">Edit Right</th>
                                <th class="text-center action-col">Delete Right</th>
                              </tr>
                            </thead>
                            <tbody formArrayName="permissions">
                              @for (item of mod.items; track item) {
                                <tr [formGroupName]="item.index">
                                  <td class="menu-title-cell" style="vertical-align: middle !important;">
                                    <div class="menu-title-wrap" style="display: flex !important; flex-direction: row !important; align-items: center !important; gap: 12px !important;">
                                      <mat-icon color="primary" class="menu-icon" style="font-size: 22px !important; width: 22px !important; height: 22px !important; line-height: 22px !important; margin: 0 !important; padding: 0 !important; flex-shrink: 0 !important; align-self: center !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; vertical-align: middle !important;">{{ item.group.get('icon')?.value || 'web' }}</mat-icon>
                                      <div class="menu-titles" style="display: flex !important; flex-direction: column !important; justify-content: center !important; align-self: center !important;">
                                        <span class="item-title" style="font-size: 0.9rem !important; font-weight: 600 !important; color: #1e293b !important; line-height: 1.25 !important; margin: 0 !important; padding: 0 !important;">{{ item.group.get('menuTitle')?.value }}</span>
                                        <span class="route-subtitle" style="font-size: 0.75rem !important; color: #94a3b8 !important; line-height: 1.2 !important; margin: 0 !important; margin-top: 2px !important; padding: 0 !important;">{{ item.group.get('routeUrl')?.value || 'Folder' }}</span>
                                      </div>
                                    </div>
                                  </td>
                                  <td class="text-center action-col">
                                    <mat-checkbox formControlName="canView" color="primary"></mat-checkbox>
                                  </td>
                                  <td class="text-center action-col">
                                    <mat-checkbox formControlName="canCreate" color="primary"></mat-checkbox>
                                  </td>
                                  <td class="text-center action-col">
                                    <mat-checkbox formControlName="canEdit" color="primary"></mat-checkbox>
                                  </td>
                                  <td class="text-center action-col">
                                    <mat-checkbox formControlName="canDelete" color="warn"></mat-checkbox>
                                  </td>
                                </tr>
                              }
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </form>
          </mat-card>
        }
      </div>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
    }
    .page-header {
      .page-title {
        font-size: 1.5rem;
        font-weight: 700;
        margin: 0;
        color: #1976d2;
      }
      .page-subtitle {
        color: #666;
        margin: 4px 0 0 0;
        font-size: 0.9rem;
      }
      @media (max-width: 600px) {
        .page-title { font-size: 1.25rem; }
        .page-subtitle { font-size: 0.82rem; }
      }
    }
    .roles-layout {
      display: flex;
      gap: 24px;
      align-items: flex-start;
      width: 100%;
      min-width: 0;

      @media (max-width: 960px) {
        flex-direction: column;
        gap: 16px;
      }
    }
    .roles-sidebar-card {
      width: 320px;
      flex-shrink: 0;
      border-radius: 8px;
      padding: 16px;
      box-sizing: border-box;

      @media (max-width: 960px) {
        width: 100%;
        padding: 14px;
      }

      .card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
        .card-title {
          margin: 0;
          font-weight: 700;
          font-size: 1.1rem;
        }
      }
      .tenant-scope-wrapper {
        margin-bottom: 14px;
        .tenant-scope-field {
          width: 100%;
        }
      }
    }
    .role-list {
      display: flex;
      flex-direction: column;
      gap: 8px;

      @media (max-width: 960px) {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 10px;
        max-height: 280px;
        overflow-y: auto;
        padding: 2px;
      }

      @media (max-width: 560px) {
        grid-template-columns: 1fr;
        max-height: 240px;
      }
    }
    .role-item {
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #e0e0e0;
      background: #ffffff;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      transition: all 0.2s ease;
      &:hover {
        background-color: #f8fafc;
        border-color: #cbd5e1;
      }
      &.active {
        border-color: #0284c7;
        background-color: #f0f9ff;
        box-shadow: 0 1px 3px rgba(2, 132, 199, 0.15);
        .role-name {
          color: #0284c7;
          font-weight: 700;
        }
      }
    }
    .role-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
      margin-right: 8px;
      .role-name {
        font-weight: 600;
        font-size: 0.92rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .role-users {
        font-size: 0.74rem;
        color: #64748b;
      }
    }
    .role-item-actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
      opacity: 0.85;
      transition: opacity 0.2s ease;
    }
    .role-item:hover .role-item-actions {
      opacity: 1;
    }
    .role-action-btn {
      width: 30px !important;
      height: 30px !important;
      line-height: 30px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      mat-icon {
        font-size: 17px !important;
        width: 17px !important;
        height: 17px !important;
        line-height: 17px !important;
      }
      &.edit-act {
        color: #0284c7;
        &:hover { background: #e0f2fe; }
      }
      &.del-act {
        color: #dc2626;
        &:hover { background: #fee2e2; }
      }
    }
    .matrix-card {
      flex: 1;
      min-width: 0;
      width: 100%;
      border-radius: 8px;
      padding: 24px;
      box-sizing: border-box;

      @media (max-width: 960px) {
        width: 100%;
        padding: 16px;
      }
      @media (max-width: 600px) {
        padding: 12px;
      }
    }
    .matrix-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;
      gap: 16px;
      flex-wrap: wrap;

      @media (max-width: 768px) {
        flex-direction: column;
        align-items: stretch;
      }

      h2 {
        margin: 0;
        font-size: 1.25rem;
        font-weight: 700;
        color: #0f172a;
        line-height: 1.3;
        @media (max-width: 600px) {
          font-size: 1.1rem;
        }
      }
      .muted-text {
        margin: 4px 0 0 0;
        color: #64748b;
        font-size: 0.82rem;
      }
    }
    .matrix-actions-group {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;

      @media (max-width: 768px) {
        width: 100%;
        button {
          flex: 1 1 calc(50% - 5px);
          min-width: 130px;
        }
      }
      @media (max-width: 480px) {
        button {
          flex: 1 1 100%;
          width: 100%;
          justify-content: center;
        }
      }
    }
    .hdr-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 500;
    }
    .form-row {
      display: flex;
      gap: 16px;
      @media (max-width: 640px) {
        flex-direction: column;
        gap: 0;
      }
    }
    .half-width {
      flex: 1;
      min-width: 0;
      width: 100%;
    }
    .preset-toolbar {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #f1f5f9;
      padding: 10px 14px;
      border-radius: 8px;
      margin-bottom: 20px;
      flex-wrap: wrap;

      .preset-label {
        font-weight: 600;
        font-size: 0.85rem;
        color: #334155;
        margin-right: 6px;
      }

      .toolbar-spacer {
        flex: 1;
      }

      .collapse-all-btn {
        background: #ffffff;
        color: #475569;
        font-weight: 600;
        border-color: #cbd5e1;
        &:hover {
          background: #e2e8f0;
          color: #0f172a;
        }
      }

      @media (max-width: 768px) {
        gap: 8px;
        button {
          flex: 1 1 auto;
          font-size: 0.82rem;
        }
      }
      .collapse-all-btn {
        font-weight: 600;
        border-radius: 8px;
        padding: 0 14px;
        background: #f8fafc;
        border-color: #cbd5e1;
        color: #334155;
        transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
          margin-right: 6px;
          transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        &:hover {
          background: #eff6ff;
          border-color: #93c5fd;
          color: #1d4ed8;
          transform: translateY(-1px);
          box-shadow: 0 4px 10px -2px rgba(37, 99, 235, 0.18);

          mat-icon {
            transform: scale(1.15);
          }
        }

        &:active {
          transform: translateY(0);
        }
      }
      @media (max-width: 540px) {
        flex-direction: column;
        align-items: stretch;
        .preset-label {
          width: 100%;
          margin-bottom: 4px;
        }
        .toolbar-spacer {
          display: none;
        }
        button {
          width: 100%;
          justify-content: center;
        }
      }
    }
    .matrix-search-bar {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      width: 100%;
      min-width: 0;
    }
    .matrix-search-field {
      flex: 1 1 320px;
      min-width: 0;
      width: 100%;
    }
    .matrix-search-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 12px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-size: 0.8rem;
      font-weight: 500;
      white-space: nowrap;
    }
    .empty-search-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 36px 16px;
      border: 1px dashed #cbd5e1;
      border-radius: 10px;
      background: #f8fafc;
      gap: 8px;
      mat-icon {
        font-size: 36px;
        width: 36px;
        height: 36px;
        color: #94a3b8;
      }
      h4 {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: #1e293b;
      }
      p {
        margin: 0 0 8px 0;
        font-size: 0.85rem;
        color: #64748b;
      }
    }
    .hierarchical-matrix-container {
      display: flex;
      flex-direction: column;
      gap: 16px;
      width: 100%;
      min-width: 0;
    }
    .module-block {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
      width: 100%;
      background: #ffffff;
      transition: border-color 0.35s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.35s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);

      &:hover {
        border-color: #cbd5e1;
      }

      &:not(.is-collapsed) {
        border-color: #93c5fd;
        box-shadow: 0 8px 24px -4px rgba(37, 99, 235, 0.12), 0 4px 8px -2px rgba(37, 99, 235, 0.05);

        .module-header {
          background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
          border-bottom: 1px solid #bfdbfe;

          .mod-title-text {
            color: #1e3a8a;
          }

          .module-items-badge {
            background: #dbeafe;
            color: #1e40af;
            box-shadow: 0 1px 2px rgba(37, 99, 235, 0.1);
          }
        }

        .mod-icon {
          color: #2563eb;
          transform: scale(1.1);
        }
      }

      &.is-collapsed {
        .module-header {
          border-bottom: 1px solid transparent;
          background: #f8fafc;

          &:hover {
            background: #f1f5f9;

            .collapse-toggle-icon:not(.rotated) {
              transform: translateX(3px);
              color: #2563eb;
            }
          }
        }
      }
    }
    .module-header {
      background: #f1f5f9;
      border-bottom: 1px solid #e2e8f0;
      padding: 11px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      cursor: pointer;
      user-select: none;
      transition: background 0.3s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.3s cubic-bezier(0.4, 0, 0.2, 1);

      @media (max-width: 768px) {
        flex-direction: column;
        align-items: stretch;
      }

      .module-title-box {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #0f172a;
        font-size: 0.95rem;

        .collapse-toggle-icon {
          font-size: 22px;
          width: 22px;
          height: 22px;
          color: #64748b;
          transition: transform 0.35s cubic-bezier(0.34, 1.25, 0.64, 1), color 0.25s ease;

          &.rotated {
            transform: rotate(90deg);
            color: #2563eb;
          }
        }
        .mod-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
          transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), color 0.3s ease;
        }
        .mod-title-text {
          font-weight: 700;
          color: #0f172a;
        }
        .module-items-badge {
          font-size: 0.72rem;
          font-weight: 600;
          background: #e2e8f0;
          color: #475569;
          padding: 2px 8px;
          border-radius: 12px;
          margin-left: 4px;
          transition: all 0.25s ease;
        }
      }

      .module-master-toggles {
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;

        .mod-toggle-label {
          font-size: 0.78rem;
          font-weight: 600;
          color: #475569;
        }

        @media (max-width: 640px) {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px 14px;
          width: 100%;
          background: #ffffff;
          padding: 8px 12px;
          border-radius: 6px;
          border: 1px solid #e2e8f0;

          .mod-toggle-label {
            grid-column: span 2;
            margin-bottom: 2px;
          }
        }
      }
    }

    /* Silky-smooth CSS Grid Animated Collapsible Wrapper */
    .module-collapse-wrapper {
      display: grid;
      grid-template-rows: 0fr;
      transition: grid-template-rows 0.35s cubic-bezier(0.4, 0, 0.2, 1);

      &.is-expanded {
        grid-template-rows: 1fr;

        .module-collapse-inner {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .module-collapse-inner {
        overflow: hidden;
        min-height: 0;
        opacity: 0;
        transform: translateY(-8px);
        transition: opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1), transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
      }
    }
    .table-responsive-wrapper {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    .rights-table {
      width: 100%;
      min-width: 680px;
      border-collapse: collapse;
      tr {
        transition: background-color 0.2s ease;
      }
      tbody tr:hover {
        background-color: #f8fafc;
      }
      th, td {
        padding: 10px 16px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }
      th {
        background-color: #f8fafc;
        font-weight: 600;
        font-size: 0.82rem;
        color: #64748b;
      }
      tr:last-child td {
        border-bottom: none;
      }
    }
    .menu-title-cell {
      vertical-align: middle !important;
    }
    .menu-title-wrap {
      display: flex !important;
      flex-direction: row !important;
      align-items: center !important;
      gap: 12px !important;
    }
    .menu-icon {
      font-size: 22px !important;
      width: 22px !important;
      height: 22px !important;
      line-height: 22px !important;
      margin: 0 !important;
      padding: 0 !important;
      flex-shrink: 0 !important;
      align-self: center !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      vertical-align: middle !important;
    }
    .menu-titles {
      display: flex !important;
      flex-direction: column !important;
      justify-content: center !important;
      align-self: center !important;
      min-width: 0;
    }
    .item-title {
      font-size: 0.9rem !important;
      color: #1e293b !important;
      line-height: 1.25 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .route-subtitle {
      font-size: 0.75rem !important;
      color: #94a3b8 !important;
      line-height: 1.2 !important;
      margin: 0 !important;
      margin-top: 2px !important;
      padding: 0 !important;
    }
    .page-col {
      min-width: 260px;
    }
    .action-col {
      width: 110px;
      min-width: 90px;
      text-align: center;
    }
    .btn-spinner {
      display: inline-block;
      margin-right: 8px;
    }
  `]
})
export class RolesComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  roles: RoleDto[] = [];
  selectedRole?: RoleDto;
  roleForm!: FormGroup;
  moduleGroups: ModuleGroup[] = [];
  filteredModuleGroups: ModuleGroup[] = [];
  moduleHeaderStates = new Map<string, ModuleHeaderState>();
  matrixSearchControl = new FormControl<string>('', { nonNullable: true });

  loading = false;
  saving = false;
  isNewRole = false;

  tenants: TenantDto[] = [];
  selectedTenantId: string | null = null;

  get isSuperAdmin(): boolean {
    return this.authService.isSuperAdmin();
  }

  constructor(
    private fb: FormBuilder,
    private rolesService: RolesService,
    private confirmDialog: ConfirmDialogService,
    readonly authService: AuthService,
    private menuService: MenuService,
    private tenantService: TenantService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.matrixSearchControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.applyMatrixFilter();
      });

    if (this.isSuperAdmin) {
      this.tenantService.getAllTenants().subscribe({
        next: (list: TenantDto[]) => {
          this.tenants = list || [];
        }
      });
    }
    this.loadRoles();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadRoles(tenantId?: string | null): void {
    this.loading = true;
    this.rolesService.getRoles(tenantId || undefined).subscribe({
      next: (data) => {
        this.roles = data;
        this.loading = false;
        if (data.length > 0) {
          this.selectRole(data[0]);
        } else {
          this.selectedRole = undefined;
          this.roleForm = undefined as any;
        }
      },
      error: (err) => {
        this.loading = false;
        console.error('Error fetching roles:', err);
      }
    });
  }

  onTenantFilterChange(tenantId: string | null): void {
    this.selectedTenantId = tenantId;
    this.selectedRole = undefined;
    this.roleForm = undefined as any;
    this.loadRoles(tenantId);
  }

  selectRole(role: RoleDto): void {
    this.isNewRole = false;
    this.selectedRole = role;
    this.loading = true;
    this.rolesService.getRoleById(role.id).subscribe({
      next: (fullRole) => {
        this.selectedRole = fullRole;
        this.buildForm(fullRole);
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load full role details, falling back to list role:', err);
        this.buildForm(role);
        this.loading = false;
      }
    });
  }

  newRoleForm(): void {
    this.isNewRole = true;
    this.selectedRole = undefined;
    this.roleForm = this.fb.group({
      id: [''],
      name: ['', Validators.required],
      description: [''],
      isActive: [true],
      permissions: this.fb.array([])
    });
    this.buildModuleGroups();
  }

  isSystemRole(role?: RoleDto): boolean {
    if (!role) return false;
    const sysNames = ['Institute Admin', 'Admin', 'Super Admin', 'SuperAdmin', 'Teacher / Faculty', 'Parent', 'Student'];
    return sysNames.some(s => s.toLowerCase() === (role.name || '').trim().toLowerCase());
  }

  openCreateRoleDialog(): void {
    const dialogRef = this.dialog.open(RoleEditDialogComponent, {
      width: '540px',
      maxWidth: '95vw',
      panelClass: 'no-overflow-dialog',
      data: {
        isNew: true
      }
    });

    dialogRef.afterClosed().subscribe((result: any) => {
      if (!result) return;
      this.loading = true;
      const createPayload: CreateRoleDto = {
        name: result.name,
        description: result.description,
        isActive: result.isActive,
        tenantId: this.isSuperAdmin && this.selectedTenantId ? this.selectedTenantId : undefined
      };
      this.rolesService.createRole(createPayload).subscribe({
        next: (created) => {
          this.loading = false;
          this.confirmDialog.alert(
            'Role Created Successfully',
            `Role "${created.name}" has been created. You can now configure permissions in the matrix.`,
            'success'
          );
          this.loadRoles(this.selectedTenantId);
          this.selectRole(created);
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert(
            'Create Failed',
            err?.error?.message || 'Failed to create role.',
            'danger'
          );
        }
      });
    });
  }

  openEditRoleDialog(role?: RoleDto): void {
    const target = role || this.selectedRole;
    if (!target) return;

    const dialogRef = this.dialog.open(RoleEditDialogComponent, {
      width: '540px',
      maxWidth: '95vw',
      panelClass: 'no-overflow-dialog',
      data: {
        isNew: false,
        role: target
      }
    });

    dialogRef.afterClosed().subscribe((result: any) => {
      if (!result) return;
      this.loading = true;
      this.rolesService.getRoleById(target.id).subscribe({
        next: (fullRole) => {
          const updatePayload: CreateRoleDto = {
            name: result.name,
            description: result.description,
            isActive: result.isActive,
            permissions: fullRole.permissions
          };
          this.rolesService.updateRole(target.id, updatePayload).subscribe({
            next: (updated) => {
              this.loading = false;
              this.confirmDialog.alert(
                'Role Updated Successfully',
                `Role "${result.name}" details have been updated.`,
                'success'
              );
              this.loadRoles(this.selectedTenantId);
            },
            error: (err) => {
              this.loading = false;
              this.confirmDialog.alert(
                'Update Failed',
                err?.error?.message || 'Failed to update role.',
                'danger'
              );
            }
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert('Error', 'Failed to retrieve role details before update.', 'danger');
        }
      });
    });
  }

  deleteRole(role?: RoleDto): void {
    const target = role || this.selectedRole;
    if (!target) return;

    if (this.isSystemRole(target)) {
      this.confirmDialog.alert(
        'Action Prohibited',
        `The role "${target.name}" is a core system role and cannot be deleted.`,
        'warning'
      );
      return;
    }

    if ((target.userCount || 0) > 0) {
      this.confirmDialog.alert(
        'Role Cannot Be Deleted',
        `Role "${target.name}" currently has ${target.userCount} active assigned user(s). Reassign or remove these users first before deleting the role.`,
        'warning'
      );
      return;
    }

    this.confirmDialog.danger(
      'Delete Role Confirmation',
      `Are you sure you want to permanently delete role "${target.name}"? All associated page permission mappings for this role will also be removed. This action cannot be undone.`
    ).subscribe(confirmed => {
      if (!confirmed) return;

      this.loading = true;
      this.rolesService.deleteRole(target.id).subscribe({
        next: () => {
          this.loading = false;
          this.confirmDialog.alert(
            'Role Deleted',
            `Role "${target.name}" has been deleted successfully.`,
            'success'
          );
          this.loadRoles(this.selectedTenantId);
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert(
            'Failed to Delete Role',
            err?.error?.message || 'Error occurred while deleting role.',
            'danger'
          );
        }
      });
    });
  }

  buildForm(role: RoleDto): void {
    this.roleForm = this.fb.group({
      id: [role.id],
      name: [role.name, Validators.required],
      description: [role.description || ''],
      isActive: [role.isActive],
      permissions: this.fb.array(
        (role.permissions || []).map(p => this.fb.group({
          menuItemId: [p.menuItemId],
          menuTitle: [p.menuTitle],
          routeUrl: [p.routeUrl],
          icon: [p.icon],
          module: [p.module],
          canView: [p.canView],
          canCreate: [p.canCreate],
          canEdit: [p.canEdit],
          canDelete: [p.canDelete]
        }))
      )
    });
    this.buildModuleGroups();
  }

  get permissionsArray(): FormArray {
    return this.roleForm.get('permissions') as FormArray;
  }

  buildModuleGroups(): void {
    this.expandedModuleName = null; // Start with all modules collapsed by default on page / role load
    const groupsMap = new Map<string, { index: number; group: FormGroup }[]>();
    this.permissionsArray.controls.forEach((ctrl, index) => {
      const group = ctrl as FormGroup;
      const modName = group.get('module')?.value || 'General';
      if (!groupsMap.has(modName)) {
        groupsMap.set(modName, []);
      }
      groupsMap.get(modName)!.push({ index, group });
    });

    this.moduleGroups = Array.from(groupsMap.entries()).map(([moduleName, items]) => ({
      moduleName,
      totalPages: items.length,
      items
    }));

    this.applyMatrixFilter();

    // Subscribe to form value changes to keep header states in sync
    this.permissionsArray.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.updateModuleHeaderStates();
      });
  }

  get isSearchFiltering(): boolean {
    return (this.matrixSearchControl.value || '').trim().length > 0;
  }

  get filteredPagesCount(): number {
    return this.filteredModuleGroups.reduce((sum, m) => sum + m.items.length, 0);
  }

  clearMatrixSearch(): void {
    this.matrixSearchControl.setValue('');
  }

  applyMatrixFilter(): void {
    const q = (this.matrixSearchControl.value || '').trim().toLowerCase();
    if (!q) {
      this.filteredModuleGroups = this.moduleGroups;
    } else {
      this.filteredModuleGroups = this.moduleGroups
        .map(mod => {
          const modMatches = mod.moduleName.toLowerCase().includes(q);
          const matchingItems = modMatches
            ? mod.items
            : mod.items.filter(item => {
                const title = String(item.group.get('menuTitle')?.value || '').toLowerCase();
                const route = String(item.group.get('routeUrl')?.value || '').toLowerCase();
                const moduleName = String(item.group.get('module')?.value || '').toLowerCase();
                return title.includes(q) || route.includes(q) || moduleName.includes(q);
              });
          return {
            moduleName: mod.moduleName,
            totalPages: mod.totalPages,
            items: matchingItems
          };
        })
        .filter(mod => mod.items.length > 0);
    }
    this.updateModuleHeaderStates();
  }

  updateModuleHeaderStates(): void {
    const fields: Array<'canView' | 'canCreate' | 'canEdit' | 'canDelete'> = ['canView', 'canCreate', 'canEdit', 'canDelete'];
    this.filteredModuleGroups.forEach(mod => {
      const state: ModuleHeaderState = {
        canView: false, canCreate: false, canEdit: false, canDelete: false,
        indeterminate: { canView: false, canCreate: false, canEdit: false, canDelete: false }
      };
      if (mod.items.length > 0) {
        fields.forEach(field => {
          const checkedCount = mod.items.filter(item => item.group.get(field)?.value === true).length;
          state[field] = checkedCount === mod.items.length;
          state.indeterminate[field] = checkedCount > 0 && checkedCount < mod.items.length;
        });
      }
      this.moduleHeaderStates.set(mod.moduleName, state);
    });
  }

  getHeaderState(moduleName: string, field: 'canView' | 'canCreate' | 'canEdit' | 'canDelete'): boolean {
    return this.moduleHeaderStates.get(moduleName)?.[field] ?? false;
  }

  getHeaderIndeterminate(moduleName: string, field: 'canView' | 'canCreate' | 'canEdit' | 'canDelete'): boolean {
    return this.moduleHeaderStates.get(moduleName)?.indeterminate[field] ?? false;
  }

  isModuleActionChecked(mod: ModuleGroup, field: string): boolean {
    if (mod.items.length === 0) return false;
    return mod.items.every(item => item.group.get(field)?.value === true);
  }

  toggleModuleAction(mod: ModuleGroup, field: string, checked: boolean): void {
    mod.items.forEach(item => {
      item.group.get(field)?.setValue(checked);
      item.group.get(field)?.markAsDirty();
    });
  }

  grantAll(): void {
    this.permissionsArray.controls.forEach(ctrl => {
      ctrl.get('canView')?.setValue(true);
      ctrl.get('canCreate')?.setValue(true);
      ctrl.get('canEdit')?.setValue(true);
      ctrl.get('canDelete')?.setValue(true);
    });
  }

  grantReadOnly(): void {
    this.permissionsArray.controls.forEach(ctrl => {
      ctrl.get('canView')?.setValue(true);
      ctrl.get('canCreate')?.setValue(false);
      ctrl.get('canEdit')?.setValue(false);
      ctrl.get('canDelete')?.setValue(false);
    });
  }

  revokeAll(): void {
    this.permissionsArray.controls.forEach(ctrl => {
      ctrl.get('canView')?.setValue(false);
      ctrl.get('canCreate')?.setValue(false);
      ctrl.get('canEdit')?.setValue(false);
      ctrl.get('canDelete')?.setValue(false);
    });
  }

  // Module Accordion Collapse & Expand Features (Single Module Open at a time, all collapsed by default)
  expandedModuleName: string | null = null;

  isModuleCollapsed(moduleName: string): boolean {
    if (this.isSearchFiltering) return false;
    return this.expandedModuleName !== moduleName && this.expandedModuleName !== '__ALL__';
  }

  isModuleExpanded(moduleName: string): boolean {
    if (this.isSearchFiltering) return true;
    return this.expandedModuleName === moduleName || this.expandedModuleName === '__ALL__';
  }

  toggleModuleCollapse(moduleName: string): void {
    if (this.expandedModuleName === moduleName) {
      // Agar pehle se expand hai, toh click karne par collapse ho jayega
      this.expandedModuleName = null;
    } else {
      // Naya module expand hoga aur doosra automatically collapse ho jayega
      this.expandedModuleName = moduleName;
    }
  }

  expandAllModules(): void {
    this.expandedModuleName = '__ALL__';
  }

  collapseAllModules(): void {
    this.expandedModuleName = null;
  }

  toggleAllModules(): void {
    if (this.areAllModulesCollapsed) {
      this.expandAllModules();
    } else {
      this.collapseAllModules();
    }
  }

  get areAllModulesCollapsed(): boolean {
    return this.expandedModuleName === null;
  }

  saveRole(): void {
    if (this.roleForm.invalid) return;

    this.saving = true;
    const formVal = this.roleForm.value;
    const roleName = formVal.name?.trim() || 'Role';

    if (this.isNewRole) {
      const payload = {
        ...formVal,
        tenantId: this.isSuperAdmin && this.selectedTenantId ? this.selectedTenantId : undefined
      };
      this.rolesService.createRole(payload).subscribe({
        next: (created) => {
          this.saving = false;
          this.menuService.clearCache(true);
          this.loadRoles(this.selectedTenantId);
          this.selectRole(created);
          this.confirmDialog.alert(
            'Role Created Successfully!',
            `The new role "${roleName}" and its granular page permissions have been created.`,
            'success'
          );
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert(
            'Failed to Create Role',
            err?.error?.message || 'Error creating role.',
            'danger'
          );
        }
      });
    } else {
      this.rolesService.updateRole(formVal.id, formVal).subscribe({
        next: () => {
          this.saving = false;
          this.menuService.clearCache(true);
          this.loadRoles(this.selectedTenantId);
          this.confirmDialog.alert(
            'Permissions Saved Successfully!',
            `Hierarchical permissions and settings for role "${roleName}" have been saved successfully.`,
            'success'
          );
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert(
            'Failed to Save Permissions',
            err?.error?.message || 'Error updating role permissions.',
            'danger'
          );
        }
      });
    }
  }
}
