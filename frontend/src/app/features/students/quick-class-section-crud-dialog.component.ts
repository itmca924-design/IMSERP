import { Component, Inject, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import {
  SchoolService,
  SchoolClassDto,
  SchoolSectionDto,
  CreateSchoolClassDto,
  UpdateSchoolClassDto,
  CreateSchoolSectionDto,
  UpdateSchoolSectionDto
} from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface QuickClassSectionCrudDialogData {
  initialTab?: 'class' | 'section';
  selectedClassId?: string;
  selectedSectionId?: string;
}

export interface QuickClassSectionCrudDialogResult {
  updatedClasses: SchoolClassDto[];
  selectedClassId?: string;
  selectedSectionId?: string;
}

@Component({
  selector: 'app-quick-class-section-crud-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatSlideToggleModule
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="crud-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon">
            <mat-icon>{{ activeTab === 'class' ? 'school' : 'meeting_room' }}</mat-icon>
          </div>
          <div class="header-text">
            <h2>Quick Class &amp; Section Manager</h2>
            <p>Add, edit, or select <strong>School Classes</strong> and <strong>Sections</strong> directly during admission</p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="closeAndReturn()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Prominent Loader -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" color="primary"></mat-progress-bar>
      }

      <!-- Animated Tab Switcher & Quick Search Strip -->
      <div class="tab-toolbar">
        <div class="tab-pills" role="tablist">
          <button
            type="button"
            class="tab-pill-btn"
            [class.active]="activeTab === 'class'"
            (click)="switchTab('class')">
            <mat-icon>school</mat-icon>
            <span>Classes ({{ classes.length }})</span>
          </button>
          <button
            type="button"
            class="tab-pill-btn"
            [class.active]="activeTab === 'section'"
            (click)="switchTab('section')">
            <mat-icon>meeting_room</mat-icon>
            <span>Sections ({{ activeClassSections.length }})</span>
          </button>
        </div>

        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
          <mat-label>Search {{ activeTab === 'class' ? 'classes' : 'sections' }}...</mat-label>
          <input matInput [formControl]="searchControl" placeholder="Type name or code" />
          <mat-icon matPrefix style="color:#64748b;">search</mat-icon>
          @if (searchControl.value) {
            <button type="button" mat-icon-button matSuffix (click)="searchControl.setValue('')" aria-label="Clear search">
              <mat-icon>close</mat-icon>
            </button>
          }
        </mat-form-field>
      </div>

      <div class="dialog-body">
        <!-- TAB 1: SCHOOL CLASSES CRUD -->
        @if (activeTab === 'class') {
          <div class="tab-pane-anim">
            <!-- Form Card -->
            <form [formGroup]="classForm" (ngSubmit)="saveClass()" class="crud-form-card" [class.editing-highlight]="!!editingClassId">
              <div class="form-card-head">
                <span class="form-mode-badge" [class.edit]="!!editingClassId">
                  <mat-icon>{{ editingClassId ? 'edit' : 'add_circle' }}</mat-icon>
                  {{ editingClassId ? 'Editing Class' : 'Add New School Class' }}
                </span>
                @if (editingClassId) {
                  <button type="button" mat-stroked-button (click)="resetClassForm()" class="mini-reset-btn">
                    <mat-icon>close</mat-icon> Cancel Edit
                  </button>
                }
              </div>

              <div class="form-grid-class">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Class Name *</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. Nursery, LKG, Class 1st" />
                  @if (classForm.get('name')?.hasError('required') && classForm.get('name')?.touched) {
                    <mat-error>Class name is required</mat-error>
                  }
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Class Code</mat-label>
                  <input matInput formControlName="code" placeholder="e.g. KG1, C01" />
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Display Order</mat-label>
                  <input matInput type="number" formControlName="displayOrder" min="1" />
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Division Scope</mat-label>
                  <mat-select formControlName="academicScope">
                    <mat-option value="School">School Division</mat-option>
                    <mat-option value="Coaching">Coaching Division</mat-option>
                    <mat-option value="Both">Both (Hybrid)</mat-option>
                  </mat-select>
                </mat-form-field>
              </div>

              <div class="form-submit-row">
                @if (editingClassId) {
                  <mat-slide-toggle color="primary" formControlName="isActive">Active Class</mat-slide-toggle>
                } @else {
                  <span class="branch-hint">
                    <mat-icon>apartment</mat-icon>
                    Scoped to active campus &amp; tenant
                  </span>
                }
                <button
                  type="submit"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="loading || classForm.invalid">
                  <mat-icon>{{ editingClassId ? 'save' : 'add_circle' }}</mat-icon>
                  <span>{{ editingClassId ? 'Update Class' : 'Add & Select Class' }}</span>
                </button>
              </div>
            </form>

            <!-- Classes List -->
            <div class="items-list-wrap">
              @if (filteredClasses.length === 0) {
                <div class="empty-state">
                  <mat-icon>school</mat-icon>
                  <p>No school classes match your search. Use the form above to add one instantly.</p>
                </div>
              } @else {
                @for (c of filteredClasses; track c.id; let idx = $index) {
                  <div
                    class="item-row"
                    [class.selected-row]="c.id === selectedClassId"
                    [style.animation-delay.ms]="idx * 25">
                    <div class="item-main">
                      <div class="item-title-line">
                        <strong>{{ c.name }}</strong>
                        @if (c.code) {
                          <span class="code-chip">{{ c.code }}</span>
                        }
                        @if (c.id === selectedClassId) {
                          <span class="selected-chip">
                            <mat-icon>check_circle</mat-icon> Selected
                          </span>
                        }
                        @if (!c.isActive) {
                          <span class="inactive-chip">Inactive</span>
                        }
                      </div>
                      <div class="item-meta">
                        <span>Order: #{{ c.displayOrder }}</span>
                        <span>&bull;</span>
                        <span>{{ c.sectionCount || (c.sections?.length || 0) }} Section(s)</span>
                        <span>&bull;</span>
                        <span>{{ c.studentCount || 0 }} Student(s)</span>
                      </div>
                    </div>

                    <div class="item-actions">
                      <button
                        type="button"
                        matButton="filled"
                        color="primary"
                        class="use-pill-btn"
                        (click)="selectClassAndManageSections(c)"
                        matTooltip="Select this class & manage its sections">
                        <mat-icon>check</mat-icon>
                        <span>Use</span>
                      </button>
                      <button
                        type="button"
                        mat-icon-button
                        color="primary"
                        (click)="editClassItem(c)"
                        matTooltip="Edit Class">
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button
                        type="button"
                        mat-icon-button
                        color="warn"
                        (click)="deleteClassItem(c)"
                        matTooltip="Delete Class">
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>
        }

        <!-- TAB 2: CLASS SECTIONS CRUD -->
        @if (activeTab === 'section') {
          <div class="tab-pane-anim">
            <!-- Form Card -->
            <form [formGroup]="sectionForm" (ngSubmit)="saveSection()" class="crud-form-card" [class.editing-highlight]="!!editingSectionId">
              <div class="form-card-head">
                <span class="form-mode-badge" [class.edit]="!!editingSectionId">
                  <mat-icon>{{ editingSectionId ? 'edit' : 'add_box' }}</mat-icon>
                  {{ editingSectionId ? 'Editing Section' : 'Add New Class Section' }}
                </span>
                @if (editingSectionId) {
                  <button type="button" mat-stroked-button (click)="resetSectionForm()" class="mini-reset-btn">
                    <mat-icon>close</mat-icon> Cancel Edit
                  </button>
                }
              </div>

              <div class="form-grid-section">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>School Class *</mat-label>
                  <mat-select formControlName="classId" (selectionChange)="onSectionParentClassChange($event.value)">
                    @for (c of classes; track c.id) {
                      <mat-option [value]="c.id">{{ c.name }}</mat-option>
                    }
                  </mat-select>
                  @if (sectionForm.get('classId')?.hasError('required') && sectionForm.get('classId')?.touched) {
                    <mat-error>Select parent class</mat-error>
                  }
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Section Name *</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. A, B, Rose" />
                  @if (sectionForm.get('name')?.hasError('required') && sectionForm.get('name')?.touched) {
                    <mat-error>Section name is required</mat-error>
                  }
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Max Capacity</mat-label>
                  <input matInput type="number" formControlName="maxCapacity" min="1" max="300" />
                </mat-form-field>
              </div>

              <div class="form-submit-row">
                @if (editingSectionId) {
                  <mat-slide-toggle color="primary" formControlName="isActive">Active Section</mat-slide-toggle>
                } @else {
                  <span class="branch-hint">
                    <mat-icon>info</mat-icon>
                    Suggested next section auto-filled for selected class
                  </span>
                }
                <button
                  type="submit"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="loading || sectionForm.invalid || classes.length === 0">
                  <mat-icon>{{ editingSectionId ? 'save' : 'add_circle' }}</mat-icon>
                  <span>{{ editingSectionId ? 'Update Section' : 'Add & Select Section' }}</span>
                </button>
              </div>
            </form>

            <!-- Sections List for Active Parent Class -->
            <div class="items-list-wrap">
              @if (!sectionForm.get('classId')?.value) {
                <div class="empty-state">
                  <mat-icon>warning_amber</mat-icon>
                  <p>Please create or select a School Class first before adding sections.</p>
                </div>
              } @else if (filteredSections.length === 0) {
                <div class="empty-state">
                  <mat-icon>meeting_room</mat-icon>
                  <p>No sections found for <strong>{{ selectedParentClassName }}</strong> yet. Add one above!</p>
                </div>
              } @else {
                @for (s of filteredSections; track s.id; let idx = $index) {
                  <div
                    class="item-row"
                    [class.selected-row]="s.id === selectedSectionId"
                    [style.animation-delay.ms]="idx * 25">
                    <div class="item-main">
                      <div class="item-title-line">
                        <strong>Section {{ s.name }}</strong>
                        <span class="code-chip">{{ selectedParentClassName }}</span>
                        @if (s.id === selectedSectionId) {
                          <span class="selected-chip">
                            <mat-icon>check_circle</mat-icon> Selected
                          </span>
                        }
                        @if (!s.isActive) {
                          <span class="inactive-chip">Inactive</span>
                        }
                      </div>
                      <div class="item-meta">
                        <span>Capacity: {{ s.maxCapacity }}</span>
                        @if (s.roomNumber) {
                          <span>&bull;</span>
                          <span>Room {{ s.roomNumber }}</span>
                        }
                        @if (s.classTeacherName) {
                          <span>&bull;</span>
                          <span>Teacher: {{ s.classTeacherName }}</span>
                        }
                        <span>&bull;</span>
                        <span>{{ s.studentCount || 0 }} Student(s)</span>
                      </div>
                    </div>

                    <div class="item-actions">
                      <button
                        type="button"
                        matButton="filled"
                        color="primary"
                        class="use-pill-btn"
                        (click)="selectSectionAndClose(s)"
                        matTooltip="Select this section for admission">
                        <mat-icon>check</mat-icon>
                        <span>Use</span>
                      </button>
                      <button
                        type="button"
                        mat-icon-button
                        color="primary"
                        (click)="editSectionItem(s)"
                        matTooltip="Edit Section">
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button
                        type="button"
                        mat-icon-button
                        color="warn"
                        (click)="deleteSectionItem(s)"
                        matTooltip="Delete Section">
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>
        }
      </div>

      <!-- Dialog Footer -->
      <div class="dialog-footer">
        <span class="footer-selection-summary">
          Active Selection:
          <strong>{{ selectedParentClassName || 'None' }}</strong>
          @if (selectedSectionName) {
            <span> &bull; Section {{ selectedSectionName }}</span>
          }
        </span>
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="closeAndReturn()">
          <mat-icon>done_all</mat-icon>
          <span>Done &amp; Apply</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    @keyframes tabSlideFade {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @keyframes rowPopIn {
      from { opacity: 0; transform: translateY(6px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .crud-dialog-shell {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      max-height: 88vh;
      overflow: hidden;
    }

    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      flex-shrink: 0;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .header-icon {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: grid;
      place-items: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }

    .header-text h2 {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 700;
      color: #1e3a8a;
    }

    .header-text p {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
      strong { color: #1e40af; }
    }

    .close-btn {
      color: #64748b;
      &:hover { color: #1e293b; }
    }

    .tab-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    .tab-pills {
      display: inline-flex;
      padding: 4px;
      border-radius: 10px;
      background: #e2e8f0;
      gap: 4px;
    }

    .tab-pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: none;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 0.82rem;
      font-weight: 600;
      color: #475569;
      background: transparent;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);

      mat-icon { font-size: 17px; width: 17px; height: 17px; }

      &.active {
        background: #ffffff;
        color: #1d4ed8;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
      }
    }

    .search-field {
      flex: 1 1 220px;
      max-width: 320px;
    }

    .dialog-body {
      padding: 16px 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .tab-pane-anim {
      display: flex;
      flex-direction: column;
      gap: 14px;
      animation: tabSlideFade 0.24s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .crud-form-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;

      &.editing-highlight {
        background: #eff6ff;
        border-color: #93c5fd;
        box-shadow: 0 4px 14px -4px rgba(37, 99, 235, 0.16);
      }
    }

    .form-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .form-mode-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.84rem;
      font-weight: 700;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      &.edit { color: #b45309; mat-icon { color: #d97706; } }
    }

    .mini-reset-btn {
      height: 30px;
      font-size: 0.76rem;
    }

    .form-grid-class {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1.1fr);
      gap: 10px;
    }

    .form-grid-section {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(0, 1.2fr) minmax(0, 0.8fr);
      gap: 10px;
    }

    .form-submit-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    .branch-hint {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.76rem;
      color: #64748b;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #3b82f6; }
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600;
    }

    .items-list-wrap {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 280px;
      overflow-y: auto;
      padding-right: 2px;
    }

    .item-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      animation: rowPopIn 0.24s cubic-bezier(0.16, 1, 0.3, 1) both;
      transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;

      &:hover {
        transform: translateY(-1px);
        border-color: #93c5fd;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.08);
      }

      &.selected-row {
        background: #eff6ff;
        border-color: #2563eb;
      }
    }

    .item-main {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .item-title-line {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      strong { font-size: 0.9rem; color: #0f172a; }
    }

    .code-chip {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 999px;
      background: #f1f5f9;
      color: #475569;
      border: 1px solid #cbd5e1;
    }

    .selected-chip {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 0.7rem;
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 999px;
      background: #dcfce7;
      color: #15803d;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .inactive-chip {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 999px;
      background: #fee2e2;
      color: #b91c1c;
    }

    .item-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 0.75rem;
      color: #64748b;
    }

    .item-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .use-pill-btn {
      border-radius: 999px !important;
      height: 30px !important;
      font-size: 0.76rem !important;
      padding: 0 12px !important;
      mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 2px; }
    }

    .empty-state {
      text-align: center;
      padding: 28px 16px;
      color: #64748b;
      border: 1px dashed #cbd5e1;
      border-radius: 10px;
      background: #f8fafc;
      mat-icon { font-size: 36px; width: 36px; height: 36px; color: #94a3b8; margin-bottom: 6px; }
      p { margin: 0; font-size: 0.84rem; }
    }

    .dialog-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding: 12px 20px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      flex-shrink: 0;
    }

    .footer-selection-summary {
      font-size: 0.82rem;
      color: #475569;
      strong { color: #1e3a8a; }
    }

    @media (max-width: 760px) {
      .form-grid-class,
      .form-grid-section {
        grid-template-columns: minmax(0, 1fr);
      }
      .search-field {
        max-width: 100%;
        width: 100%;
      }
      .item-row {
        flex-direction: column;
        align-items: flex-start;
      }
      .item-actions {
        width: 100%;
        justify-content: flex-end;
      }
    }
  `]
})
export class QuickClassSectionCrudDialogComponent implements OnInit {
  activeTab: 'class' | 'section' = 'class';
  loading = false;
  classes: SchoolClassDto[] = [];
  selectedClassId = '';
  selectedSectionId = '';
  editingClassId: string | null = null;
  editingSectionId: string | null = null;
  private editingSectionSnapshot: SchoolSectionDto | null = null;

  searchControl = new FormControl<string>('', { nonNullable: true });

  classForm: FormGroup;
  sectionForm: FormGroup;

  constructor(
    public dialogRef: MatDialogRef<QuickClassSectionCrudDialogComponent, QuickClassSectionCrudDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: QuickClassSectionCrudDialogData | null,
    private fb: FormBuilder,
    private schoolService: SchoolService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef
  ) {
    this.activeTab = data?.initialTab === 'section' ? 'section' : 'class';
    this.selectedClassId = data?.selectedClassId || '';
    this.selectedSectionId = data?.selectedSectionId || '';

    this.classForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(80)]],
      code: [''],
      displayOrder: [1, [Validators.min(1)]],
      academicScope: ['School', Validators.required],
      isActive: [true]
    });

    this.sectionForm = this.fb.group({
      classId: [this.selectedClassId || '', Validators.required],
      name: ['A', [Validators.required, Validators.maxLength(40)]],
      maxCapacity: [45, [Validators.required, Validators.min(1), Validators.max(300)]],
      isActive: [true]
    });
  }

  ngOnInit(): void {
    this.loadClasses();
  }

  get activeClassSections(): SchoolSectionDto[] {
    const targetClassId = this.sectionForm.get('classId')?.value || this.selectedClassId;
    const found = this.classes.find(c => (c.id || '').toLowerCase() === (targetClassId || '').toLowerCase());
    return found?.sections || [];
  }

  get selectedParentClassName(): string {
    const targetClassId = (this.activeTab === 'section' ? this.sectionForm.get('classId')?.value : this.selectedClassId) || this.selectedClassId;
    return this.classes.find(c => (c.id || '').toLowerCase() === (targetClassId || '').toLowerCase())?.name || '';
  }

  get selectedSectionName(): string {
    const cls = this.classes.find(c => (c.id || '').toLowerCase() === (this.selectedClassId || '').toLowerCase());
    return (cls?.sections || []).find(s => (s.id || '').toLowerCase() === (this.selectedSectionId || '').toLowerCase())?.name || '';
  }

  get filteredClasses(): SchoolClassDto[] {
    const q = this.searchControl.value.trim().toLowerCase();
    const list = [...this.classes].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999));
    if (!q) return list;
    return list.filter(c =>
      (c.name || '').toLowerCase().includes(q) ||
      (c.code || '').toLowerCase().includes(q)
    );
  }

  get filteredSections(): SchoolSectionDto[] {
    const q = this.searchControl.value.trim().toLowerCase();
    const list = this.activeClassSections;
    if (!q) return list;
    return list.filter(s =>
      (s.name || '').toLowerCase().includes(q) ||
      (s.roomNumber || '').toLowerCase().includes(q)
    );
  }

  switchTab(tab: 'class' | 'section'): void {
    this.activeTab = tab;
    this.searchControl.setValue('');
    if (tab === 'section') {
      const targetId = this.sectionForm.get('classId')?.value || this.selectedClassId || (this.classes[0]?.id || '');
      if (targetId) {
        this.sectionForm.patchValue({ classId: targetId });
        if (!this.editingSectionId) {
          this.suggestNextSectionName(targetId);
        }
      }
    }
  }

  loadClasses(preserveSelection: boolean = true): void {
    this.loading = true;
    this.schoolService.getClasses(false).subscribe({
      next: (list) => {
        this.loading = false;
        this.classes = list || [];
        if (!preserveSelection || !this.selectedClassId) {
          if (!this.selectedClassId && this.classes.length > 0) {
            this.selectedClassId = this.classes[0].id;
          }
        }
        const currentSecClassId = this.sectionForm.get('classId')?.value || this.selectedClassId;
        if (currentSecClassId) {
          this.sectionForm.patchValue({ classId: currentSecClassId });
          if (!this.editingSectionId) {
            this.suggestNextSectionName(currentSecClassId);
          }
        }
        if (!this.editingClassId) {
          const maxOrder = this.classes.reduce((mx, c) => Math.max(mx, Number(c.displayOrder || 0)), 0);
          this.classForm.patchValue({ displayOrder: maxOrder + 1 });
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.confirmDialog.bilingualAlert({
          titleEn: 'Load Error',
          titleHi: 'लोड करने में त्रुटि',
          messageEn: err?.error?.message || 'Unable to load school classes and sections.',
          messageHi: err?.error?.message || 'कक्षाओं और सेक्शन की सूची लोड नहीं हो सकी।',
          type: 'danger'
        });
      }
    });
  }

  onSectionParentClassChange(classId: string): void {
    this.selectedClassId = classId;
    const cls = this.classes.find(c => (c.id || '').toLowerCase() === (classId || '').toLowerCase());
    const secs = cls?.sections || [];
    if (!secs.some(s => s.id === this.selectedSectionId)) {
      this.selectedSectionId = secs[0]?.id || '';
    }
    if (!this.editingSectionId) {
      this.suggestNextSectionName(classId);
    }
  }

  private suggestNextSectionName(classId: string): void {
    const cls = this.classes.find(c => (c.id || '').toLowerCase() === (classId || '').toLowerCase());
    const existing = new Set((cls?.sections || []).map(s => (s.name || '').trim().toUpperCase()));
    const candidates = ['A', 'B', 'C', 'D', 'E', 'F'];
    const next = candidates.find(ch => !existing.has(ch)) || `S${existing.size + 1}`;
    this.sectionForm.patchValue({ name: next });
  }

  // ── Class CRUD ──
  saveClass(): void {
    if (this.classForm.invalid) {
      this.classForm.markAllAsTouched();
      return;
    }
    const v = this.classForm.getRawValue();
    this.loading = true;
    const activeBranchId = this.authService.selectedBranchId() || this.authService.currentUser()?.branchId || undefined;

    if (this.editingClassId) {
      const dto: UpdateSchoolClassDto = {
        name: String(v.name).trim(),
        code: v.code ? String(v.code).trim() : undefined,
        displayOrder: Number(v.displayOrder || 1),
        isActive: v.isActive !== false,
        academicScope: v.academicScope || 'School'
      };
      const editedId = this.editingClassId;
      this.schoolService.updateClass(editedId, dto).subscribe({
        next: () => {
          this.selectedClassId = editedId;
          this.resetClassForm();
          this.loadClasses(true);
          this.confirmDialog.bilingualAlert({
            titleEn: 'Class Updated',
            titleHi: 'कक्षा अपडेट हो गई',
            messageEn: `School class "${dto.name}" updated successfully.`,
            messageHi: `कक्षा "${dto.name}" सफलतापूर्वक अपडेट हो गई है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Update Failed',
            titleHi: 'अपडेट असफल',
            messageEn: err?.error?.message || 'Unable to update class.',
            messageHi: err?.error?.message || 'कक्षा अपडेट करने में समस्या आई।',
            type: 'danger'
          });
        }
      });
    } else {
      const dto: CreateSchoolClassDto = {
        name: String(v.name).trim(),
        code: v.code ? String(v.code).trim() : undefined,
        displayOrder: Number(v.displayOrder || 1),
        branchId: activeBranchId,
        academicScope: v.academicScope || 'School'
      };
      this.schoolService.createClass(dto).subscribe({
        next: (created) => {
          this.selectedClassId = created.id;
          this.selectedSectionId = '';
          this.sectionForm.patchValue({ classId: created.id, name: 'A' });
          this.resetClassForm();
          this.loadClasses(true);
          this.confirmDialog.bilingualAlert({
            titleEn: 'Class Added & Selected',
            titleHi: 'नई कक्षा जुड़ गई व चुनी गई',
            messageEn: `"${created.name}" created and selected for this admission.`,
            messageHi: `नई कक्षा "${created.name}" बन गई है और प्रवेश फॉर्म के लिए चुन ली गई है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Create Failed',
            titleHi: 'कक्षा नहीं बन सकी',
            messageEn: err?.error?.message || 'Unable to create class.',
            messageHi: err?.error?.message || 'नई कक्षा बनाने में त्रुटि आई।',
            type: 'danger'
          });
        }
      });
    }
  }

  editClassItem(c: SchoolClassDto): void {
    this.editingClassId = c.id;
    this.classForm.patchValue({
      name: c.name,
      code: c.code || '',
      displayOrder: c.displayOrder || 1,
      academicScope: c.academicScope || 'School',
      isActive: c.isActive !== false
    });
  }

  resetClassForm(): void {
    this.editingClassId = null;
    const maxOrder = this.classes.reduce((mx, c) => Math.max(mx, Number(c.displayOrder || 0)), 0);
    this.classForm.reset({
      name: '',
      code: '',
      displayOrder: maxOrder + 1,
      academicScope: 'School',
      isActive: true
    });
  }

  deleteClassItem(c: SchoolClassDto): void {
    this.confirmDialog.danger(
      'Delete School Class',
      `Are you sure you want to delete "${c.name}"? Classes with enrolled students or sections cannot be removed unless cleared first.`,
      'Delete Class'
    ).subscribe(confirmed => {
      if (!confirmed) return;
      this.loading = true;
      this.schoolService.deleteClass(c.id).subscribe({
        next: () => {
          if (this.selectedClassId === c.id) {
            this.selectedClassId = '';
            this.selectedSectionId = '';
          }
          if (this.editingClassId === c.id) {
            this.resetClassForm();
          }
          this.loadClasses(true);
          this.confirmDialog.bilingualAlert({
            titleEn: 'Class Deleted',
            titleHi: 'कक्षा हटाई गई',
            messageEn: `"${c.name}" has been deleted.`,
            messageHi: `कक्षा "${c.name}" हटा दी गई है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Cannot Delete Class',
            titleHi: 'कक्षा हटाना संभव नहीं',
            messageEn: err?.error?.message || 'Unable to delete class. Remove linked sections/students first.',
            messageHi: err?.error?.message || 'यह कक्षा नहीं हटाई जा सकी (पहले जुड़े हुए छात्र या सेक्शन हटाएं)।',
            type: 'danger'
          });
        }
      });
    });
  }

  selectClassAndManageSections(c: SchoolClassDto): void {
    this.selectedClassId = c.id;
    const secs = c.sections || [];
    this.selectedSectionId = secs[0]?.id || '';
    this.sectionForm.patchValue({ classId: c.id });
    this.suggestNextSectionName(c.id);
    this.switchTab('section');
  }

  // ── Section CRUD ──
  saveSection(): void {
    if (this.sectionForm.invalid) {
      this.sectionForm.markAllAsTouched();
      return;
    }
    const v = this.sectionForm.getRawValue();
    this.loading = true;
    const activeBranchId = this.authService.selectedBranchId() || this.authService.currentUser()?.branchId || undefined;

    if (this.editingSectionId) {
      const dto: UpdateSchoolSectionDto = {
        name: String(v.name).trim(),
        maxCapacity: Number(v.maxCapacity || 45),
        roomId: this.editingSectionSnapshot?.roomId || undefined,
        classTeacherId: this.editingSectionSnapshot?.classTeacherId || undefined,
        isActive: v.isActive !== false
      };
      const editedId = this.editingSectionId;
      this.schoolService.updateSection(editedId, dto).subscribe({
        next: () => {
          this.selectedClassId = v.classId;
          this.selectedSectionId = editedId;
          this.resetSectionForm();
          this.loadClasses(true);
          this.confirmDialog.bilingualAlert({
            titleEn: 'Section Updated',
            titleHi: 'सेक्शन अपडेट हो गया',
            messageEn: `Section "${dto.name}" updated successfully.`,
            messageHi: `सेक्शन "${dto.name}" सफलतापूर्वक अपडेट हो गया है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Update Failed',
            titleHi: 'सेक्शन अपडेट असफल',
            messageEn: err?.error?.message || 'Unable to update section.',
            messageHi: err?.error?.message || 'सेक्शन अपडेट करने में त्रुटि आई।',
            type: 'danger'
          });
        }
      });
    } else {
      const dto: CreateSchoolSectionDto = {
        classId: v.classId,
        name: String(v.name).trim(),
        maxCapacity: Number(v.maxCapacity || 45),
        branchId: activeBranchId
      };
      this.schoolService.createSection(dto).subscribe({
        next: (created) => {
          this.selectedClassId = created.classId || v.classId;
          this.selectedSectionId = created.id;
          this.resetSectionForm();
          this.loadClasses(true);
          this.confirmDialog.bilingualAlert({
            titleEn: 'Section Added & Selected',
            titleHi: 'नया सेक्शन जुड़ गया व चुना गया',
            messageEn: `Section "${created.name}" created and selected for this admission.`,
            messageHi: `नया सेक्शन "${created.name}" बन गया है और प्रवेश फॉर्म के लिए चुन लिया गया है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Create Failed',
            titleHi: 'सेक्शन नहीं बन सका',
            messageEn: err?.error?.message || 'Unable to create section.',
            messageHi: err?.error?.message || 'नया सेक्शन बनाने में समस्या आई।',
            type: 'danger'
          });
        }
      });
    }
  }

  editSectionItem(s: SchoolSectionDto): void {
    this.editingSectionId = s.id;
    this.editingSectionSnapshot = s;
    this.sectionForm.patchValue({
      classId: s.classId,
      name: s.name,
      maxCapacity: s.maxCapacity || 45,
      isActive: s.isActive !== false
    });
  }

  resetSectionForm(): void {
    const curClassId = this.sectionForm.get('classId')?.value || this.selectedClassId || (this.classes[0]?.id || '');
    this.editingSectionId = null;
    this.editingSectionSnapshot = null;
    this.sectionForm.reset({
      classId: curClassId,
      name: 'A',
      maxCapacity: 45,
      isActive: true
    });
    if (curClassId) {
      this.suggestNextSectionName(curClassId);
    }
  }

  deleteSectionItem(s: SchoolSectionDto): void {
    this.confirmDialog.danger(
      'Delete Section',
      `Are you sure you want to delete Section "${s.name}"?`,
      'Delete Section'
    ).subscribe(confirmed => {
      if (!confirmed) return;
      this.loading = true;
      this.schoolService.deleteSection(s.id).subscribe({
        next: () => {
          if (this.selectedSectionId === s.id) {
            this.selectedSectionId = '';
          }
          if (this.editingSectionId === s.id) {
            this.resetSectionForm();
          }
          this.loadClasses(true);
          this.confirmDialog.bilingualAlert({
            titleEn: 'Section Deleted',
            titleHi: 'सेक्शन हटाया गया',
            messageEn: `Section "${s.name}" has been deleted.`,
            messageHi: `सेक्शन "${s.name}" हटा दिया गया है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Cannot Delete Section',
            titleHi: 'सेक्शन हटाना संभव नहीं',
            messageEn: err?.error?.message || 'Unable to delete section. Check if students are assigned to it.',
            messageHi: err?.error?.message || 'यह सेक्शन नहीं हटाया जा सका (संभवतः इसमें छात्र जुड़े हुए हैं)।',
            type: 'danger'
          });
        }
      });
    });
  }

  selectSectionAndClose(s: SchoolSectionDto): void {
    this.selectedClassId = s.classId;
    this.selectedSectionId = s.id;
    this.closeAndReturn();
  }

  closeAndReturn(): void {
    this.dialogRef.close({
      updatedClasses: this.classes,
      selectedClassId: this.selectedClassId || undefined,
      selectedSectionId: this.selectedSectionId || undefined
    });
  }
}
