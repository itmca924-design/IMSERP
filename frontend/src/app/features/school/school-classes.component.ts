import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';

import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { HttpClient } from '@angular/common/http';
import { SchoolService, SchoolClassDto, SchoolSectionDto, UnifiedStatsDto } from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { SubjectsService } from '../../core/services/subjects.service';
import type { RoomDto } from '../../core/services/room.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { QuickClassTeacherDialogComponent } from './quick-class-teacher-dialog.component';
import { SectionRoutineDialogComponent } from './section-routine-dialog.component';
import { MasterExcelImportDialogComponent } from '../../shared/components/master-excel-import-dialog.component';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-school-classes',
  standalone: true,
  imports: [
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatProgressBarModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    MatSlideToggleModule,
    MatDialogModule,
    RouterModule
],
  template: `
    <div class="page-container">
      <!-- Header -->
      <div class="page-header">
        <div class="header-main-row">
          <div class="header-title-box">
            <h1 class="page-title">
              <mat-icon class="title-icon">school</mat-icon>
              <span>School Classes &amp; Sections Master</span>
            </h1>
          </div>
          <div class="header-actions">
            <button class="action-btn excel-btn" (click)="openExcelImportDialog()" matTooltip="Bulk import classes & auto-create sections A and B from Excel" matButton="filled">
              <mat-icon>upload_file</mat-icon>
              <span>Import from Excel</span>
            </button>
            <button color="primary" class="action-btn" (click)="openAddSectionDrawer()" matButton="filled">
              <mat-icon>add_box</mat-icon>
              <span>Add Section</span>
            </button>
            <button color="primary" class="action-btn primary" (click)="openAddClassDrawer()" matButton="filled">
              <mat-icon>add</mat-icon>
              <span>Add New Class</span>
            </button>
          </div>
        </div>
        <p class="page-subtitle">
          @if (authService.hasCoachingModule()) {
            Configure academic classes (Nursery to 12th) and their sections. Students in these classes can seamlessly enroll in evening coaching batches.
          } @else {
            Configure academic classes (Nursery to 12th), sections, classroom allocations, and class teachers.
          }
        </p>
      </div>
    
      <!-- Unified Stats Cards -->
      <div class="stats-grid">
        <mat-card class="stat-card classes mat-elevation-z1">
          <div class="stat-icon"><mat-icon>menu_book</mat-icon></div>
          <div class="stat-info">
            <span class="stat-val">{{ classes.length }}</span>
            <span class="stat-lbl">Active Classes</span>
          </div>
        </mat-card>
    
        <mat-card class="stat-card sections mat-elevation-z1">
          <div class="stat-icon"><mat-icon>meeting_room</mat-icon></div>
          <div class="stat-info">
            <span class="stat-val">{{ getTotalSections() }}</span>
            <span class="stat-lbl">Total Sections</span>
          </div>
        </mat-card>
    
        <mat-card class="stat-card school-students mat-elevation-z1">
          <div class="stat-icon"><mat-icon>badge</mat-icon></div>
          <div class="stat-info">
            <span class="stat-val">{{ stats?.totalSchoolStudents || 0 }}</span>
            <span class="stat-lbl">School Students</span>
          </div>
        </mat-card>
    
        @if (authService.hasCoachingModule()) {
          <mat-card class="stat-card dual-students mat-elevation-z1">
            <div class="stat-icon"><mat-icon>auto_awesome</mat-icon></div>
            <div class="stat-info">
              <span class="stat-val">{{ stats?.dualEnrolledStudents || 0 }}</span>
              <span class="stat-lbl">Dual Enrolled (School + Coaching)</span>
            </div>
          </mat-card>
        }
      </div>
    
      <!-- Class Drawer Modal -->
      @if (showClassDrawer) {
        <mat-card class="form-drawer mat-elevation-z3" [class.edit-mode-active]="isEditingClass" id="class-form-drawer">
          <div class="drawer-header">
            <div class="drawer-title">
              <div class="drawer-icon-wrap" [class.is-edit]="isEditingClass">
                <mat-icon>{{ isEditingClass ? 'edit_note' : 'add_circle' }}</mat-icon>
              </div>
              <div>
                <div class="drawer-headline">
                  <strong>{{ isEditingClass ? 'Edit School Class' : 'Create New School Class' }}</strong>
                  @if (isEditingClass) {
                    <span class="editing-chip">
                      <span class="pulse-dot"></span>
                      Editing: {{ classFormData.name }}
                    </span>
                  }
                </div>
                <small>{{ isEditingClass ? 'Update class title, code, and display order' : 'e.g. Nursery, UKG, Class 1st, Class 8th, Class 10th' }}</small>
              </div>
            </div>
            <button (click)="closeClassDrawer()" matTooltip="Close Edit Form" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          </div>
          <div class="form-row">
            <mat-form-field appearance="outline" class="f-flex-2">
              <mat-label>Class Name *</mat-label>
              <input matInput [(ngModel)]="classFormData.name" placeholder="e.g. Class 8th, Class 10th" required />
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-flex-1">
              <mat-label>Class Code (Optional)</mat-label>
              <input matInput [(ngModel)]="classFormData.code" placeholder="e.g. C08, C10" />
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-flex-1">
              <mat-label>Display Order</mat-label>
              <input matInput type="number" [(ngModel)]="classFormData.displayOrder" />
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-flex-2">
              <mat-label>Academic Scope (उपयोग का दायरा) *</mat-label>
              <mat-select [(ngModel)]="classFormData.academicScope" required>
                @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
                  <mat-option value="Both">🌟 School + Coaching (दोनों के लिए)</mat-option>
                }
                @if (authService.hasCoachingModule()) {
                  <mat-option value="Coaching">🎓 Coaching Only (केवल कोचिंग - 6th to 12th)</mat-option>
                }
                @if (authService.hasSchoolModule()) {
                  <mat-option value="School">🏫 School Only (केवल स्कूल कक्षा)</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
          <div class="drawer-footer">
            @if (isEditingClass) {
              <mat-slide-toggle [(ngModel)]="classFormData.isActive" color="primary">
                Active Status
              </mat-slide-toggle>
            }
            <div class="btn-group">
              <button (click)="closeClassDrawer()" matButton="filled" class="app-button-cancel">Cancel</button>
              <button color="primary" (click)="saveClass()" [disabled]="!classFormData.name || saving" matButton="filled" [class.app-button-update]="isEditingClass" [class.app-button-save]="!(isEditingClass)">
                <mat-icon>{{ saving ? 'hourglass_empty' : 'save' }}</mat-icon>
                {{ isEditingClass ? 'Update Class' : 'Save Class' }}
              </button>
            </div>
          </div>
        </mat-card>
      }
    
      <!-- Section Drawer Modal -->
      @if (showSectionDrawer) {
        <mat-card class="form-drawer mat-elevation-z3" [class.edit-mode-active]="isEditingSection" id="section-form-drawer">
          <div class="drawer-header">
            <div class="drawer-title">
              <div class="drawer-icon-wrap" [class.is-edit]="isEditingSection">
                <mat-icon>{{ isEditingSection ? 'edit_note' : 'view_stream' }}</mat-icon>
              </div>
              <div>
                <div class="drawer-headline">
                  <strong>{{ isEditingSection ? 'Edit Section Details' : 'Add Section to Class' }}</strong>
                  @if (isEditingSection) {
                    <span class="editing-chip">
                      <span class="pulse-dot"></span>
                      Editing: {{ sectionFormData.name }} {{ editingParentClassName ? '(' + editingParentClassName + ')' : '' }}
                    </span>
                  }
                </div>
                <small>{{ isEditingSection ? 'Update section name, capacity, classroom allocation, or class teacher' : 'e.g. Section A, Section B, Commerce, Science' }}</small>
              </div>
            </div>
            <button (click)="closeSectionDrawer()" matTooltip="Close Edit Form" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          </div>
          <div class="form-row">
            @if (!isEditingSection) {
              <mat-form-field appearance="outline" class="f-flex-2">
                <mat-label>Assign to Class *</mat-label>
                <mat-select [(ngModel)]="sectionFormData.classId" required>
                  @for (c of classes; track c) {
                    <mat-option [value]="c.id">{{ c.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" class="f-flex-1">
              <mat-label>Section Name *</mat-label>
              <mat-select [(ngModel)]="sectionFormData.name" required>
                <mat-option value="A">Section A</mat-option>
                <mat-option value="B">Section B</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-flex-1">
              <mat-label>Max Capacity</mat-label>
              <input matInput type="number" [(ngModel)]="sectionFormData.maxCapacity" />
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-flex-2">
              <mat-label>Allocated Classroom</mat-label>
              <mat-select [(ngModel)]="sectionFormData.roomId">
                <mat-option [value]="null">-- None / General --</mat-option>
                @for (r of rooms; track r) {
                  <mat-option [value]="r.id">
                    {{ r.roomNumber }} (Cap: {{ r.capacity }})
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="f-flex-2">
              <mat-label>Class Teacher (कक्षा अध्यापक)</mat-label>
              <mat-select [(ngModel)]="sectionFormData.classTeacherId">
                <mat-option [value]="null">-- None / Unassigned --</mat-option>
                @for (t of teachers; track t) {
                  <mat-option [value]="t.id">
                    👨‍🏫 {{ t.fullName }} ({{ t.employeeCode }})
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
          <div class="drawer-footer">
            @if (isEditingSection) {
              <mat-slide-toggle [(ngModel)]="sectionFormData.isActive" color="primary">
                Active Status
              </mat-slide-toggle>
            }
            <div class="btn-group">
              <button (click)="closeSectionDrawer()" matButton="filled" class="app-button-cancel">Cancel</button>
              <button color="primary" (click)="saveSection()" [disabled]="!sectionFormData.name || saving" matButton="filled" [class.app-button-update]="isEditingSection" [class.app-button-save]="!(isEditingSection)">
                <mat-icon>{{ saving ? 'hourglass_empty' : 'save' }}</mat-icon>
                {{ isEditingSection ? 'Update Section' : 'Save Section' }}
              </button>
            </div>
          </div>
        </mat-card>
      }
    
      <!-- Scope Filter Toolbar -->
      @if (!loading && classes.length > 0) {
        <div class="scope-filter-toolbar">
          <div class="scope-filter-toggle">
            <button type="button" class="s-toggle-btn"
              [class.active]="selectedScopeFilter === 'All'"
              (click)="setScopeFilter('All')" matButton="filled">
              <span>✨ All Classes</span>
              <span class="count-pill">{{ classes.length }}</span>
            </button>
            @if (authService.hasSchoolModule()) {
              <button type="button" class="s-toggle-btn"
                [class.active]="selectedScopeFilter === 'School'"
                (click)="setScopeFilter('School')" matButton="filled">
                <mat-icon>school</mat-icon>
                <span>School Classes</span>
                <span class="count-pill">{{ getSchoolClassesCount() }}</span>
              </button>
            }
            @if (authService.hasCoachingModule()) {
              <button type="button" class="s-toggle-btn"
                [class.active]="selectedScopeFilter === 'Coaching'"
                (click)="setScopeFilter('Coaching')" matButton="filled">
                <mat-icon>groups</mat-icon>
                <span>Coaching Classes</span>
                <span class="count-pill">{{ getCoachingClassesCount() }}</span>
              </button>
            }
          </div>
        </div>
      }
    
      @if (!loading && filteredClasses.length > 0) {
        <div class="classes-container">
          @for (c of filteredClasses; track c) {
            <mat-card class="class-card mat-elevation-z1">
              <div class="class-card-header">
                <div class="class-title-wrap">
                  <div class="class-badge" [class.coaching-badge]="c.academicScope === 'Coaching'">
                    <mat-icon>{{ c.academicScope === 'Coaching' ? 'groups' : 'school' }}</mat-icon>
                  </div>
                  <div class="class-title-info">
                    <div class="class-title-row">
                      <h3 class="class-name">{{ c.name }}</h3>
                      @if (authService.hasCoachingModule() && (c.academicScope === 'Both' || !c.academicScope)) {
                        <span class="scope-tag both">🌟 School + Coaching</span>
                      }
                      @if (authService.hasCoachingModule() && c.academicScope === 'Coaching') {
                        <span class="scope-tag coaching">🎓 Coaching Only</span>
                      }
                      @if (c.academicScope === 'School' || (!authService.hasCoachingModule() && (c.academicScope === 'Both' || !c.academicScope))) {
                        <span class="scope-tag school">🏫 School Only</span>
                      }
                    </div>
                    @if (c.code) {
                      <span class="class-code">Code: {{ c.code }}</span>
                    }
                  </div>
                </div>
                <div class="class-actions">
                  <button type="button" mat-icon-button class="action-btn-circle subjects-btn" matTooltip="Manage Class Curriculum & Subjects" (click)="openClassSubjects(c.id)">
                    <mat-icon>menu_book</mat-icon>
                  </button>
                  <button class="action-btn-circle add-btn" matTooltip="Add Section to this Class" (click)="quickAddSection(c)" mat-icon-button>
                    <mat-icon>add</mat-icon>
                  </button>
                  <button class="action-btn-circle edit-btn" matTooltip="Edit Class" (click)="editClass(c)" mat-icon-button>
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button class="action-btn-circle delete-btn" matTooltip="Delete Class" (click)="deleteClass(c)" mat-icon-button>
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
              </div>
              <div class="class-meta-bar">
                <span class="meta-tag students-tag">
                  <mat-icon>groups</mat-icon>
                  <span>{{ c.studentCount }} Student{{ c.studentCount === 1 ? '' : 's' }}</span>
                </span>
                <span class="meta-tag sections-tag">
                  <mat-icon>layers</mat-icon>
                  <span>{{ c.sections?.length || 0 }} Section{{ (c.sections?.length || 0) === 1 ? '' : 's' }}</span>
                </span>
                <a class="meta-tag subjects-tag" (click)="$event.preventDefault(); openClassSubjects(c.id)" href="javascript:void(0)" matTooltip="Manage Class Curriculum & Subjects">
                  <mat-icon>menu_book</mat-icon>
                  <span>{{ classSubjectCounts[c.id] !== undefined ? classSubjectCounts[c.id] + ' Subjects' : 'Subjects' }}</span>
                </a>
              </div>
              <!-- Sections List in Class -->
              <div class="sections-list">
                @for (s of c.sections; track s) {
                  <div class="section-card">
                    <!-- Header Row: Section Badge + Name + Seats + Action Buttons -->
                    <div class="sec-header-row">
                      <div class="sec-identity">
                        <div class="sec-badge">{{ getSectionBadge(s.name) }}</div>
                        <div class="sec-identity-text">
                          <span class="sec-name">{{ formatSectionName(s.name) }}</span>
                          <span class="sec-capacity-chip" [class.is-full]="s.studentCount >= s.maxCapacity && s.maxCapacity > 0">
                            <mat-icon class="capacity-icon">groups</mat-icon>
                            <span>{{ s.studentCount }} / {{ s.maxCapacity }} Seats</span>
                          </span>
                        </div>
                      </div>
                      <div class="sec-actions">
                        <button class="mini-action-btn routine-sec" (click)="openSectionRoutine(s, c)" matTooltip="Class Timetable / Period Routine (समय सारणी)" mat-icon-button>
                          <mat-icon>schedule</mat-icon>
                        </button>
                        <button class="mini-action-btn edit-sec" (click)="editSection(s)" matTooltip="Edit Section" mat-icon-button>
                          <mat-icon>edit</mat-icon>
                        </button>
                        <button class="mini-action-btn delete-sec" (click)="deleteSection(s)" matTooltip="Delete Section" mat-icon-button>
                          <mat-icon>delete_outline</mat-icon>
                        </button>
                      </div>
                    </div>
                    <!-- Meta Row: Room & Class Teacher -->
                    <div class="sec-meta-row">
                      @if (s.roomNumber) {
                        <span class="sec-room-tag">
                          <mat-icon>meeting_room</mat-icon>
                          <span>{{ formatRoomName(s.roomNumber) }}</span>
                        </span>
                      }
                      <div class="sec-teacher-tag clickable-tag"
                        (click)="openQuickAssignTeacher(s, c)"
                        [class.unassigned]="!s.classTeacherName"
                        [matTooltip]="s.classTeacherName ? 'Class Teacher: ' + s.classTeacherName + ' (Click to change)' : 'Click to Assign Class Teacher'">
                        <mat-icon class="teacher-icon">{{ s.classTeacherName ? 'school' : 'person_add' }}</mat-icon>
                        <span class="teacher-name-label">{{ s.classTeacherName || 'Assign Class Teacher' }}</span>
                        <mat-icon class="quick-caret">arrow_drop_down</mat-icon>
                        @if (s.classTeacherName) {
                          <button type="button" class="remove-teacher-chip-btn" (click)="$event.stopPropagation(); removeClassTeacher(s, c)" matTooltip="Remove Class Teacher" mat-icon-button>
                            <mat-icon>close</mat-icon>
                          </button>
                        }
                      </div>
                    </div>
                    <!-- Mini Capacity / Occupancy Bar -->
                    @if (s.maxCapacity && s.maxCapacity > 0) {
                      <div class="sec-occupancy-track">
                        <div class="sec-occupancy-fill" [style.width.%]="getOccupancyPercent(s)" [class.is-full]="s.studentCount >= s.maxCapacity"></div>
                      </div>
                    }
                  </div>
                }
                @if (!c.sections || c.sections.length === 0) {
                  <div class="no-sections">
                    <mat-icon class="empty-icon">add_circle_outline</mat-icon>
                    <span>No sections yet. Click '+' to add Section A.</span>
                  </div>
                }
              </div>
            </mat-card>
          }
        </div>
      }
    
      <!-- Empty State -->
      @if (!loading && classes.length === 0) {
        <div class="empty-state">
          <mat-icon class="empty-state-icon">school</mat-icon>
          <h3>No School Classes Declared</h3>
          <p>Set up your institution's school classes (e.g. Class 1st to 12th) to begin enrolling school students and linking them with coaching batches.</p>
          <button color="primary" class="declare-btn" (click)="openAddClassDrawer()" matButton="filled">
            <mat-icon class="btn-icon">add</mat-icon>
            <span>Declare First Class</span>
          </button>
        </div>
      }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-container { display: flex; flex-direction: column; gap: 20px; }

    /* Header: Same line on desktop, clean responsive stack on mobile */
    .page-header {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
    }
    .header-main-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
      gap: 16px;
    }
    .header-title-box {
      display: flex;
      align-items: center;
      min-width: 0;
    }
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      margin: 0;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 10px;
      white-space: nowrap;

      .title-icon {
        color: #2563eb;
        font-size: 1.7rem;
        width: 1.7rem;
        height: 1.7rem;
        flex-shrink: 0;
      }
    }
    .page-subtitle {
      color: #64748b;
      margin: 0;
      font-size: 0.86rem;
      max-width: 900px;
      line-height: 1.4;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
      white-space: nowrap;
    }
    .action-btn {
      font-weight: 600;
      border-radius: 8px;
      height: 38px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .action-btn.excel-btn {
      background: #059669 !important;
      color: #ffffff !important;
      border: 1px solid #047857;
      &:hover {
        background: #047857 !important;
      }
    }

    @media (max-width: 900px) {
      .header-main-row {
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
      }
      .page-title {
        white-space: normal;
      }
      .header-actions {
        width: 100%;
        flex-wrap: wrap;
        gap: 8px;
      }
    }

    /* Standard Sleek ERP KPI Stats Grid */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
      width: 100%;
      box-sizing: border-box;

      @media (max-width: 1024px) {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 12px !important;
      }

      @media (max-width: 640px) {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 10px !important;
      }

      @media (max-width: 440px) {
        grid-template-columns: 1fr !important;
        gap: 8px !important;
      }
    }

    .stat-card {
      background: #ffffff !important;
      border-radius: 12px !important;
      padding: 12px 16px !important;
      display: flex !important;
      flex-direction: row !important;
      align-items: center !important;
      justify-content: flex-start !important;
      text-align: left !important;
      gap: 14px !important;
      height: 72px !important;
      box-sizing: border-box !important;
      border: 1px solid #e2e8f0 !important;
      border-left: 4px solid transparent !important;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02) !important;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
      min-width: 0 !important;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 14px -3px rgba(15, 23, 42, 0.08) !important;
        border-color: #cbd5e1 !important;
      }

      .stat-icon {
        width: 42px !important;
        height: 42px !important;
        min-width: 42px !important;
        border-radius: 10px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        margin: 0 !important;

        mat-icon {
          font-size: 22px;
          width: 22px;
          height: 22px;
          line-height: 22px;
        }
      }

      .stat-info {
        display: flex !important;
        flex-direction: column !important;
        align-items: flex-start !important;
        justify-content: center !important;
        text-align: left !important;
        min-width: 0 !important;
        flex: 1 !important;

        .stat-val {
          display: block !important;
          font-size: 1.45rem !important;
          font-weight: 800 !important;
          color: #0f172a !important;
          line-height: 1.1 !important;
          letter-spacing: -0.02em;
          text-align: left !important;
          margin: 0 !important;
        }

        .stat-lbl {
          font-size: 0.74rem !important;
          font-weight: 600 !important;
          color: #64748b !important;
          margin-top: 2px !important;
          display: block !important;
          text-align: left !important;
          line-height: 1.2 !important;
          white-space: nowrap !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
          width: 100% !important;
        }
      }

      &.classes {
        border-left-color: #2563eb !important;
        .stat-icon {
          background: #eff6ff !important;
          color: #2563eb !important;
          mat-icon { color: #2563eb !important; }
        }
      }
      &.sections {
        border-left-color: #db2777 !important;
        .stat-icon {
          background: #fdf2f8 !important;
          color: #db2777 !important;
          mat-icon { color: #db2777 !important; }
        }
      }
      &.school-students {
        border-left-color: #059669 !important;
        .stat-icon {
          background: #ecfdf5 !important;
          color: #059669 !important;
          mat-icon { color: #059669 !important; }
        }
      }
      &.dual-students {
        border-left-color: #d97706 !important;
        .stat-icon {
          background: #fffbeb !important;
          color: #d97706 !important;
          mat-icon { color: #d97706 !important; }
        }
      }

      @media (max-width: 640px) {
        padding: 10px 12px !important;
        height: 64px !important;
        gap: 10px !important;

        .stat-icon {
          width: 36px !important;
          height: 36px !important;
          min-width: 36px !important;
          border-radius: 8px !important;

          mat-icon {
            font-size: 19px;
            width: 19px;
            height: 19px;
            line-height: 19px;
          }
        }

        .stat-info .stat-val {
          font-size: 1.25rem !important;
        }

        .stat-info .stat-lbl {
          font-size: 0.7rem !important;
        }
      }
    }

    /* Drawers */
    .form-drawer {
      padding: 20px !important; border-radius: 16px !important; border: 1px solid #cbd5e1 !important; background: #ffffff !important;
      display: flex; flex-direction: column; gap: 16px;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;

      &.edit-mode-active {
        border: 2px solid #2563eb !important;
        background: linear-gradient(180deg, #f8faff 0%, #ffffff 100%) !important;
        box-shadow: 0 14px 30px -4px rgba(37, 99, 235, 0.2), 0 4px 12px -2px rgba(37, 99, 235, 0.08) !important;
        animation: drawerPulse 0.35s ease-out;
      }

      .drawer-header {
        display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px;
        .drawer-title {
          display: flex; align-items: center; gap: 12px;
          .drawer-icon-wrap {
            width: 42px; height: 42px; border-radius: 10px; display: flex; align-items: center; justify-content: center;
            background: #eff6ff; color: #2563eb;
            mat-icon { font-size: 22px; width: 22px; height: 22px; }
            &.is-edit {
              background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff;
              box-shadow: 0 4px 10px rgba(37, 99, 235, 0.3);
            }
          }
          .drawer-headline {
            display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
            strong { font-size: 1.1rem; color: #0f172a; display: block; font-weight: 700; }
            .editing-chip {
              display: inline-flex; align-items: center; gap: 6px;
              background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;
              font-size: 0.76rem; font-weight: 700; padding: 2px 10px; border-radius: 20px;
              .pulse-dot {
                width: 8px; height: 8px; border-radius: 50%; background: #2563eb;
                box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.7);
                animation: dotPulse 1.6s infinite;
              }
            }
          }
          small { color: #64748b; font-size: 0.82rem; margin-top: 2px; display: block; }
        }
      }
      .form-row { display: flex; flex-wrap: wrap; gap: 14px; }
      .f-flex-1 { flex: 1; min-width: 140px; }
      .f-flex-2 { flex: 2; min-width: 220px; }
      .drawer-footer {
        display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #f1f5f9; padding-top: 14px;
        .btn-group { display: flex; gap: 10px; }
      }
    }

    /* Scope Filter Toolbar */
    .scope-filter-toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }

    .scope-filter-toggle {
      display: inline-flex;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 4px;
      gap: 4px;

      .s-toggle-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 14px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: #475569;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s ease;

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }

        .count-pill {
          background: #e2e8f0;
          color: #334155;
          font-size: 0.72rem;
          font-weight: 700;
          padding: 1px 7px;
          border-radius: 10px;
        }

        &:hover {
          color: #0f172a;
          background: rgba(255, 255, 255, 0.6);
        }

        &.active {
          background: #ffffff;
          color: #1e40af;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);

          .count-pill {
            background: #dbeafe;
            color: #1e40af;
          }
        }
      }
    }

    .class-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .scope-tag {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      white-space: nowrap;

      &.both {
        background: #f0fdf4;
        color: #15803d;
        border: 1px solid #bbf7d0;
      }

      &.coaching {
        background: #ede9fe;
        color: #6b21a8;
        border: 1px solid #ddd6fe;
      }

      &.school {
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
      }
    }

    .class-badge.coaching-badge {
      background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%) !important;
      color: #7c3aed !important;
      border: 1px solid #ddd6fe !important;
    }

    /* Responsive Material 3 Classes Cards Grid */
    .classes-container {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
      gap: 20px;
      align-items: stretch;
    }

    .class-card {
      background: #ffffff !important;
      border: 1px solid #e2e8f0 !important;
      border-radius: 16px !important;
      padding: 18px !important;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02) !important;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1) !important;
      display: flex !important;
      flex-direction: column !important;

      &:hover {
        transform: translateY(-4px);
        box-shadow: 0 14px 28px -6px rgba(15, 23, 42, 0.08), 0 6px 12px -4px rgba(15, 23, 42, 0.04) !important;
        border-color: #cbd5e1 !important;
      }
      
      .class-card-header {
        display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;
        .class-title-wrap {
          display: flex; align-items: center; gap: 12px;
          .class-badge {
            width: 44px; height: 44px; border-radius: 12px;
            background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
            color: #2563eb;
            border: 1px solid #bfdbfe;
            display: flex; align-items: center; justify-content: center;
            box-shadow: 0 3px 8px -1px rgba(37, 99, 235, 0.15);
            flex-shrink: 0;
            mat-icon { font-size: 24px; width: 24px; height: 24px; }
          }
          .class-title-info {
            .class-name { margin: 0; font-size: 1.15rem; font-weight: 700; color: #0f172a; line-height: 1.25; }
            .class-code { display: inline-block; font-size: 0.72rem; font-weight: 600; color: #475569; background: #f1f5f9; padding: 2px 7px; border-radius: 6px; margin-top: 3px; }
          }
        }
        .class-actions {
          display: flex;
          align-items: center;
          gap: 6px;

          .action-btn-circle {
            width: 32px !important;
            height: 32px !important;
            min-width: 32px !important;
            padding: 0 !important;
            border-radius: 50% !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;

            ::ng-deep .mat-mdc-button-touch-target { display: none !important; }
            ::ng-deep .mat-mdc-button-persistent-ripple,
            ::ng-deep .mat-ripple { border-radius: 50% !important; }

            mat-icon { font-size: 18px !important; width: 18px !important; height: 18px !important; line-height: 18px !important; }

            &.subjects-btn {
              color: #2563eb; background: #eff6ff;
              &:hover { background: #dbeafe !important; transform: scale(1.08); }
            }
            &.add-btn {
              color: #2563eb; background: #eff6ff;
              &:hover { background: #dbeafe !important; transform: scale(1.08); }
            }
            &.edit-btn {
              color: #475569; background: #f8fafc; border: 1px solid #e2e8f0;
              &:hover { background: #f1f5f9 !important; color: #0f172a; transform: scale(1.08); }
            }
            &.delete-btn {
              color: #ef4444; background: #fef2f2;
              &:hover { background: #fee2e2 !important; color: #dc2626; transform: scale(1.08); }
            }
          }
        }
      }

      .class-meta-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        background: #f8fafc;
        border-radius: 8px;
        border: 1px solid #f1f5f9;
        margin-bottom: 12px;

        .meta-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 0.72rem;
          font-weight: 600;
          white-space: nowrap !important;
          flex-shrink: 0;

          span {
            white-space: nowrap !important;
          }

          &.students-tag {
            color: #475569;
            mat-icon { font-size: 15px; width: 15px; height: 15px; line-height: 15px; color: #64748b; flex-shrink: 0; }
          }
          &.sections-tag {
            color: #2563eb;
            background: #ffffff;
            padding: 2px 7px;
            border-radius: 6px;
            border: 1px solid #e2e8f0;
            font-size: 0.71rem;
            font-weight: 700;
            mat-icon { font-size: 14px; width: 14px; height: 14px; line-height: 14px; color: #2563eb; flex-shrink: 0; }
          }
          &.subjects-tag {
            color: #1d4ed8;
            background: #eff6ff;
            padding: 2px 7px;
            border-radius: 6px;
            border: 1px solid #bfdbfe;
            font-size: 0.71rem;
            font-weight: 700;
            text-decoration: none;
            cursor: pointer;
            transition: all 0.2s;
            mat-icon { font-size: 14px; width: 14px; height: 14px; line-height: 14px; color: #2563eb; flex-shrink: 0; }
            &:hover { background: #dbeafe; border-color: #93c5fd; }
          }
        }
      }

      .sections-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;

        .section-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 10px 12px;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          display: flex;
          flex-direction: column;
          gap: 8px;
          position: relative;
          overflow: hidden;

          &:hover {
            border-color: #93c5fd;
            background: #fcfdff;
            box-shadow: 0 4px 12px rgba(37, 99, 235, 0.08);
            transform: translateY(-1px);
          }

          .sec-header-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;

            .sec-identity {
              display: flex;
              align-items: center;
              gap: 8px;
              min-width: 0;

              .sec-badge {
                width: 28px;
                height: 28px;
                min-width: 28px;
                border-radius: 8px;
                background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
                color: #1d4ed8;
                border: 1px solid #bfdbfe;
                font-weight: 800;
                font-size: 0.78rem;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 1px 3px rgba(37, 99, 235, 0.12);
                flex-shrink: 0;
              }

              .sec-identity-text {
                display: flex;
                align-items: center;
                gap: 6px;
                flex-wrap: wrap;
                min-width: 0;

                .sec-name {
                  font-weight: 700;
                  font-size: 0.92rem;
                  color: #0f172a;
                  line-height: 1.2;
                  white-space: nowrap;
                }

                .sec-capacity-chip {
                  font-size: 0.7rem;
                  font-weight: 600;
                  color: #475569;
                  background: #f1f5f9;
                  padding: 2px 7px;
                  border-radius: 6px;
                  border: 1px solid #e2e8f0;
                  display: inline-flex;
                  align-items: center;
                  gap: 3px;
                  white-space: nowrap;

                  .capacity-icon {
                    font-size: 13px;
                    width: 13px;
                    height: 13px;
                    line-height: 13px;
                    color: #64748b;
                  }

                  &.is-full {
                    background: #fef2f2;
                    color: #b91c1c;
                    border-color: #fecaca;
                    .capacity-icon { color: #dc2626; }
                  }
                }
              }
            }

            .sec-actions {
              display: flex;
              align-items: center;
              gap: 4px;
              flex-shrink: 0;

              .mini-action-btn {
                width: 28px !important;
                height: 28px !important;
                min-width: 28px !important;
                padding: 0 !important;
                border-radius: 50% !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                transition: all 0.15s ease !important;

                ::ng-deep .mat-mdc-button-touch-target { display: none !important; }
                ::ng-deep .mat-mdc-button-persistent-ripple,
                ::ng-deep .mat-ripple { border-radius: 50% !important; }

                mat-icon {
                  font-size: 16px !important;
                  width: 16px !important;
                  height: 16px !important;
                  line-height: 16px !important;
                }

                &.routine-sec {
                  color: #2563eb;
                  background: #eff6ff;
                  &:hover { background-color: #dbeafe !important; color: #1d4ed8; }
                }
                &.edit-sec {
                  color: #475569;
                  background: #f8fafc;
                  border: 1px solid #e2e8f0;
                  &:hover { background-color: #f1f5f9 !important; color: #0f172a; }
                }
                &.delete-sec {
                  color: #ef4444;
                  background: #fef2f2;
                  &:hover { background-color: #fee2e2 !important; color: #dc2626; }
                }
              }
            }
          }

          .sec-meta-row {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;

            .sec-room-tag {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              font-size: 0.72rem;
              font-weight: 600;
              color: #475569;
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 2px 7px;
              white-space: nowrap;

              mat-icon {
                font-size: 13px;
                width: 13px;
                height: 13px;
                line-height: 13px;
                color: #64748b;
              }
            }

            .sec-teacher-tag {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              font-size: 0.72rem;
              font-weight: 600;
              color: #15803d;
              background: #f0fdf4;
              border: 1px solid #bbf7d0;
              border-radius: 6px;
              padding: 2px 8px;
              white-space: nowrap;

              .teacher-icon {
                font-size: 14px;
                width: 14px;
                height: 14px;
                line-height: 14px;
                color: #16a34a;
              }

              .teacher-name-label {
                white-space: nowrap;
                max-width: 160px;
                overflow: hidden;
                text-overflow: ellipsis;
              }

              &.unassigned {
                color: #92400e;
                background: #fefce8;
                border: 1px dashed #fde047;

                .teacher-icon {
                  color: #d97706;
                }
              }

              &.clickable-tag {
                cursor: pointer;
                transition: all 0.15s ease;
                user-select: none;

                &:hover {
                  background: #dcfce7;
                  border-color: #86efac;
                  transform: translateY(-1px);
                  box-shadow: 0 2px 6px rgba(22, 163, 74, 0.15);
                }

                &.unassigned:hover {
                  background: #fef9c3;
                  border-color: #facc15;
                  color: #78350f;
                  box-shadow: 0 2px 6px rgba(217, 119, 6, 0.15);
                }

                .quick-caret {
                  font-size: 15px;
                  width: 15px;
                  height: 15px;
                  line-height: 15px;
                  margin-left: -2px;
                  opacity: 0.7;
                }

                .remove-teacher-chip-btn {
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  background: #fee2e2;
                  border: 1px solid #fca5a5;
                  color: #dc2626;
                  border-radius: 50%;
                  width: 16px;
                  height: 16px;
                  min-width: 16px;
                  padding: 0;
                  margin-left: 4px;
                  cursor: pointer;
                  transition: all 0.15s ease;

                  mat-icon {
                    font-size: 11px !important;
                    width: 11px !important;
                    height: 11px !important;
                    line-height: 11px !important;
                  }

                  &:hover {
                    background: #ef4444;
                    border-color: #dc2626;
                    color: #ffffff;
                    transform: scale(1.15);
                  }
                }
              }
            }
          }

          .sec-occupancy-track {
            height: 3px;
            background: #f1f5f9;
            border-radius: 2px;
            overflow: hidden;
            width: 100%;
            margin-top: 2px;

            .sec-occupancy-fill {
              height: 100%;
              background: linear-gradient(90deg, #3b82f6 0%, #2563eb 100%);
              border-radius: 2px;
              transition: width 0.3s ease;

              &.is-full {
                background: linear-gradient(90deg, #ef4444 0%, #dc2626 100%);
              }
            }
          }
        }

        .no-sections {
          display: flex; align-items: center; justify-content: center; gap: 8px;
          color: #94a3b8; font-size: 0.8rem; font-style: italic; padding: 14px 10px;
          background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px;
          .empty-icon { font-size: 18px; width: 18px; height: 18px; color: #94a3b8; }
        }
      }
    }

    .empty-state {
      display: flex; flex-direction: column; align-items: center; text-align: center; padding: 60px 20px;
      .empty-state-icon { font-size: 64px; width: 64px; height: 64px; color: #cbd5e1; margin-bottom: 12px; }
      h3 { margin: 0 0 6px; font-size: 1.2rem; color: #1e293b; }
      p { margin: 0 0 20px; color: #64748b; font-size: 0.9rem; max-width: 480px; }
      .declare-btn {
        font-weight: 600;
        border-radius: 8px;
        padding: 0 22px;
        height: 42px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        mat-icon.btn-icon {
          font-size: 20px !important;
          width: 20px !important;
          height: 20px !important;
          line-height: 20px !important;
          margin-bottom: 0 !important;
          margin-right: 2px !important;
          color: #ffffff !important;
        }
      }
    }

    /* Responsive Media Queries */
    @media (max-width: 1024px) {
      .classes-container {
        grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
        gap: 16px;
      }
    }

    @media (max-width: 768px) {
      .page-header {
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
      }
      .header-actions {
        width: 100% !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 8px !important;

        .action-btn,
        button {
          width: 100% !important;
          min-width: 0 !important;
          height: 38px !important;
          line-height: 38px !important;
          padding: 0 12px !important;
          font-size: 0.85rem !important;
          white-space: nowrap !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          box-sizing: border-box !important;

          mat-icon {
            font-size: 18px !important;
            width: 18px !important;
            height: 18px !important;
            line-height: 18px !important;
            margin-right: 6px !important;
          }

          span {
            white-space: nowrap !important;
          }
        }
      }

      @media (min-width: 520px) and (max-width: 768px) {
        .header-actions {
          flex-direction: row !important;

          .action-btn,
          button {
            flex: 1 !important;
            width: auto !important;
          }
        }
      }
      .stats-grid {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }
      .classes-container {
        grid-template-columns: 1fr;
        gap: 14px;
      }
    }

    @media (max-width: 480px) {
      .stats-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 10px;
      }
      .class-card {
        padding: 12px !important;
        border-radius: 14px !important;
      }
      .class-meta-bar {
        padding: 6px 8px !important;
        gap: 4px !important;
        flex-wrap: wrap;
        .meta-tag {
          font-size: 0.68rem !important;
        }
      }
      .section-card {
        padding: 9px 10px !important;
        border-radius: 10px !important;

        .sec-header-row {
          .sec-identity {
            .sec-badge {
              width: 24px;
              height: 24px;
              min-width: 24px;
              font-size: 0.72rem;
            }
            .sec-identity-text {
              .sec-name {
                font-size: 0.86rem !important;
              }
              .sec-capacity-chip {
                font-size: 0.66rem !important;
                padding: 1px 5px !important;
              }
            }
          }
        }

        .sec-meta-row {
          .sec-teacher-tag {
            .teacher-name-label {
              max-width: 140px;
            }
          }
        }
      }
    }

    @keyframes drawerPulse {
      0% { transform: translateY(-8px); opacity: 0.7; }
      100% { transform: translateY(0); opacity: 1; }
    }

    @keyframes dotPulse {
      0% { box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.7); }
      70% { box-shadow: 0 0 0 6px rgba(37, 99, 235, 0); }
      100% { box-shadow: 0 0 0 0 rgba(37, 99, 235, 0); }
    }
  `]
})
export class SchoolClassesComponent implements OnInit {
  private readonly secureRoute = inject(SecureRouteStateService);
  classes: SchoolClassDto[] = [];

  openClassSubjects(classId: string): void {
    this.secureRoute.navigate(['/subjects'], { classId, tab: 1 });
  }
  rooms: RoomDto[] = [];
  teachers: any[] = [];
  stats: UnifiedStatsDto | null = null;
  loading = false;
  saving = false;

  showClassDrawer = false;
  isEditingClass = false;
  editingClassId: string | null = null;
  classFormData: any = {
    name: '',
    code: '',
    displayOrder: 0,
    academicScope: 'Both',
    isActive: true
  };

  showSectionDrawer = false;
  isEditingSection = false;
  editingSectionId: string | null = null;
  editingParentClassName = '';
  sectionFormData: any = {
    classId: '',
    name: '',
    maxCapacity: 45,
    roomId: null,
    classTeacherId: null,
    isActive: true
  };

  private scrollToDrawer(): void {
    setTimeout(() => {
      // 1. Scroll window
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // 2. Scroll MatSidenavContent
      const sidenavContent = document.querySelector('mat-sidenav-content');
      if (sidenavContent) {
        sidenavContent.scrollTo({ top: 0, behavior: 'smooth' });
      }
      // 3. Scroll specific drawer element into view
      const drawer = document.getElementById('section-form-drawer') || 
                     document.getElementById('class-form-drawer') || 
                     document.querySelector('.form-drawer');
      if (drawer) {
        drawer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }

  classSubjectCounts: { [classId: string]: number } = {};

  constructor(
    public authService: AuthService,
    private schoolService: SchoolService,
    private subjectsService: SubjectsService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.loadData();
    this.loadSubjectCounts();
    this.loadRooms();
    this.loadTeachers();
    this.loadStats();
  }

  loadSubjectCounts(): void {
    this.subjectsService.getClassSubjectSummaries().subscribe({
      next: (summaries) => {
        const map: { [classId: string]: number } = {};
        (summaries || []).forEach(s => {
          map[s.classId] = s.assignedSubjectsCount;
        });
        this.classSubjectCounts = map;
      },
      error: () => {}
    });
  }

  isTeachingStaff(t: any): boolean {
    if (!t) return false;
    const st = (t.staffType || '').toString().toLowerCase();
    if (st === 'nonteaching' || st.includes('non') || st === '2' || t.staffType === 2) return false;
    const dept = (t.department || '').toLowerCase();
    const desig = (t.designation || '').toLowerCase();
    const code = (t.employeeCode || '').toLowerCase();
    const name = (t.fullName || '').toLowerCase();
    if (code.startsWith('hr') || name.includes('(hr') || name.includes('hr manager') || dept.includes('hr') || dept.includes('human resource') || desig.includes('hr') || desig.includes('accountant') || desig.includes('receptionist') || desig.includes('driver')) {
      return false;
    }
    return true;
  }

  formatSectionName(name: string | undefined | null): string {
    if (!name) return 'Section';
    const clean = name.trim();
    return clean.toLowerCase().startsWith('section') ? clean : `Section ${clean}`;
  }

  formatRoomName(room: string | undefined | null): string {
    if (!room) return '';
    const clean = room.trim();
    return clean.toLowerCase().startsWith('room') ? clean : `Room ${clean}`;
  }

  getSectionBadge(name: string | undefined | null): string {
    if (!name) return 'S';
    const clean = name.replace(/^section\s*/i, '').trim();
    return clean ? clean.substring(0, 3).toUpperCase() : 'S';
  }

  getOccupancyPercent(s: SchoolSectionDto): number {
    if (!s.maxCapacity || s.maxCapacity <= 0) return 0;
    return Math.min(100, Math.round(((s.studentCount || 0) / s.maxCapacity) * 100));
  }

  loadTeachers(): void {
    this.http.get<any[]>(`${environment.apiUrl}/teachers?activeOnly=true&staffType=Teaching`).subscribe({
      next: (res) => this.teachers = (res || []).filter(t => this.isTeachingStaff(t)),
      error: () => this.teachers = []
    });
  }

  openQuickAssignTeacher(section: SchoolSectionDto, parentClass: SchoolClassDto): void {
    const dialogRef = this.dialog.open(QuickClassTeacherDialogComponent, {
      width: '520px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      autoFocus: false,
      data: {
        sectionId: section.id,
        sectionName: section.name,
        className: parentClass.name,
        currentClassTeacherId: section.classTeacherId,
        currentClassTeacherName: section.classTeacherName,
        teachers: this.teachers,
        classes: this.classes
      }
    });

    dialogRef.afterClosed().subscribe(res => {
      if (res?.success) {
        section.classTeacherId = res.classTeacherId;
        section.classTeacherName = res.classTeacherName;
        this.loadData();
      }
    });
  }

  removeClassTeacher(section: SchoolSectionDto, parentClass: SchoolClassDto): void {
    const teacherName = section.classTeacherName || 'Class Teacher';
    this.confirmDialog.danger(
      'Remove Class Teacher',
      `Are you sure you want to remove ${teacherName} as Class Teacher for ${parentClass.name} - ${section.name}?`,
      'Remove Class Teacher'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.schoolService.quickAssignClassTeacher(section.id, null, false).subscribe({
          next: () => {
            section.classTeacherId = undefined;
            section.classTeacherName = undefined;
            section.classTeacherEmployeeCode = undefined;
            section.classTeacherPhone = undefined;
            this.loadData();
            this.confirmDialog.alert('Class Teacher Removed', `Class Teacher unassigned from ${parentClass.name} - ${section.name}.`, 'success');
          },
          error: (err) => {
            this.confirmDialog.alert('Failed', err?.error?.message || 'Failed to remove class teacher.', 'danger');
          }
        });
      }
    });
  }

  openSectionRoutine(section: SchoolSectionDto, parentClass: SchoolClassDto): void {
    this.dialog.open(SectionRoutineDialogComponent, {
      width: '1180px',
      maxWidth: '96vw',
      data: {
        sectionId: section.id,
        sectionName: section.name,
        classId: parentClass.id,
        className: parentClass.name,
        classTeacherId: section.classTeacherId,
        classTeacherName: section.classTeacherName,
        classTeacherPhone: section.classTeacherPhone,
        teachers: this.teachers || []
      }
    });
  }

  loadData(): void {
    this.loading = true;
    this.schoolService.getClasses(false).subscribe({
      next: (res) => {
        const list = res || [];
        // Ensure sections in every class are strictly Section A and Section B (Section C completely deleted)
        list.forEach(c => {
          if (c.sections && c.sections.length > 0) {
            c.sections = c.sections.filter(s => {
              const clean = (s.name || '').replace(/^Section\s*/i, '').trim().toUpperCase();
              return clean === 'A' || clean === 'B';
            });
            c.sections.sort((a, b) => {
              const nameA = (a.name || '').replace(/^Section\s*/i, '').trim();
              const nameB = (b.name || '').replace(/^Section\s*/i, '').trim();
              return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
            });
          }
        });
        this.classes = list;
        this.loading = false;
        this.loadSubjectCounts();
      },
      error: () => {
        this.loading = false;
        this.classes = [];
      }
    });
  }

  loadRooms(): void {
    this.http.get<RoomDto[]>(`${environment.apiUrl}/rooms`).subscribe({
      next: (res) => {
        this.rooms = (res || []).filter(r => r.isActive);
      }
    });
  }

  loadStats(): void {
    this.schoolService.getUnifiedStats().subscribe({
      next: (res) => {
        this.stats = res;
      }
    });
  }

  getTotalSections(): number {
    return this.classes.reduce((acc, c) => acc + (c.sections?.length || 0), 0);
  }

  selectedScopeFilter: 'All' | 'School' | 'Coaching' = 'All';

  setScopeFilter(scope: 'All' | 'School' | 'Coaching'): void {
    this.selectedScopeFilter = scope;
  }

  get filteredClasses(): SchoolClassDto[] {
    if (this.selectedScopeFilter === 'School') {
      return this.classes.filter(c => c.academicScope === 'School' || c.academicScope === 'Both' || !c.academicScope);
    }
    if (this.selectedScopeFilter === 'Coaching') {
      return this.classes.filter(c => c.academicScope === 'Coaching' || c.academicScope === 'Both');
    }
    return this.classes;
  }

  getSchoolClassesCount(): number {
    return this.classes.filter(c => c.academicScope === 'School' || c.academicScope === 'Both' || !c.academicScope).length;
  }

  getCoachingClassesCount(): number {
    return this.classes.filter(c => c.academicScope === 'Coaching' || c.academicScope === 'Both').length;
  }

  getDefaultAcademicScope(): 'Both' | 'School' | 'Coaching' {
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    if (hasSchool && hasCoaching) return 'Both';
    if (hasCoaching && !hasSchool) return 'Coaching';
    return 'School';
  }

  openAddClassDrawer(): void {
    this.isEditingClass = false;
    this.editingClassId = null;
    this.classFormData = {
      name: '',
      code: '',
      displayOrder: this.classes.length + 1,
      academicScope: this.getDefaultAcademicScope(),
      isActive: true
    };
    this.showClassDrawer = true;
    this.scrollToDrawer();
  }

  editClass(c: SchoolClassDto): void {
    this.isEditingClass = true;
    this.editingClassId = c.id;
    let resolvedScope = c.academicScope || this.getDefaultAcademicScope();
    if (!this.authService.hasCoachingModule() && (resolvedScope === 'Both' || resolvedScope === 'Coaching')) {
      resolvedScope = 'School';
    } else if (!this.authService.hasSchoolModule() && (resolvedScope === 'Both' || resolvedScope === 'School')) {
      resolvedScope = 'Coaching';
    }
    this.classFormData = {
      name: c.name,
      code: c.code || '',
      displayOrder: c.displayOrder,
      academicScope: resolvedScope,
      isActive: c.isActive
    };
    this.showClassDrawer = true;
    this.scrollToDrawer();
  }

  closeClassDrawer(): void {
    this.showClassDrawer = false;
    this.isEditingClass = false;
    this.editingClassId = null;
  }

  saveClass(): void {
    if (!this.classFormData.name) return;
    this.saving = true;

    if (this.isEditingClass && this.editingClassId) {
      this.schoolService.updateClass(this.editingClassId, this.classFormData).subscribe({
        next: () => {
          this.saving = false;
          this.closeClassDrawer();
          this.loadData();
          this.confirmDialog.alert('Class Updated', 'School class updated successfully.', 'success');
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to update class.', 'danger');
        }
      });
    } else {
      this.schoolService.createClass(this.classFormData).subscribe({
        next: () => {
          this.saving = false;
          this.closeClassDrawer();
          this.loadData();
          this.confirmDialog.alert('Class Added', 'New school class created successfully.', 'success');
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to add class.', 'danger');
        }
      });
    }
  }

  deleteClass(c: SchoolClassDto): void {
    this.confirmDialog.danger(
      'Delete School Class',
      `Are you sure you want to delete "${c.name}"? This action cannot be undone.`,
      'Delete'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.schoolService.deleteClass(c.id).subscribe({
          next: () => {
            this.loadData();
            this.confirmDialog.alert('Deleted', 'School class removed.', 'success');
          },
          error: (err) => {
            this.confirmDialog.alert('Error', err?.error?.message || 'Failed to delete class.', 'danger');
          }
        });
      }
    });
  }

  openExcelImportDialog(): void {
    const dialogRef = this.dialog.open(MasterExcelImportDialogComponent, {
      width: '1150px',
      maxWidth: '96vw',
      data: {
        type: 'classes',
        title: 'Import Academic Classes & Sections Master',
        subtitle: 'Bulk onboarding of school classes with automatic Section A & B initialization',
        icon: 'school',
        templateFileName: 'IMSERP_Classes_Master_Template.csv',
        existingItems: (this.classes || []).map(c => ({ name: c.name, code: c.code }))
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.success) {
        this.loadData();
        this.confirmDialog.alert('Classes Setup Complete', res.message || 'Classes and sections imported successfully.', 'success');
      }
    });
  }

  openAddSectionDrawer(classId?: string): void {
    this.isEditingSection = false;
    this.editingSectionId = null;
    const targetClassId = classId || (this.classes.length > 0 ? this.classes[0].id : '');
    const parentClass = this.classes.find(c => c.id === targetClassId);
    this.editingParentClassName = parentClass?.name || '';

    // Smart Section naming: default to 'A', or 'B' if 'A' already exists
    const existingSecs = (parentClass?.sections || []).map(s => s.name?.toUpperCase());
    const defaultSec = existingSecs.includes('A') ? 'B' : 'A';

    this.sectionFormData = {
      classId: targetClassId,
      name: defaultSec,
      maxCapacity: 45,
      roomId: null,
      classTeacherId: null,
      isActive: true
    };
    this.showSectionDrawer = true;
    this.scrollToDrawer();
  }

  quickAddSection(c: SchoolClassDto): void {
    this.openAddSectionDrawer(c.id);
  }

  editSection(s: SchoolSectionDto): void {
    const parentClass = this.classes.find(c => c.id === s.classId);
    this.editingParentClassName = parentClass?.name || '';
    this.isEditingSection = true;
    this.editingSectionId = s.id;
    this.sectionFormData = {
      classId: s.classId,
      name: s.name,
      maxCapacity: s.maxCapacity,
      roomId: s.roomId || null,
      classTeacherId: s.classTeacherId || null,
      isActive: s.isActive
    };
    this.showSectionDrawer = true;
    this.scrollToDrawer();
  }

  closeSectionDrawer(): void {
    this.showSectionDrawer = false;
    this.isEditingSection = false;
    this.editingSectionId = null;
    this.editingParentClassName = '';
  }

  saveSection(): void {
    if (!this.sectionFormData.name) return;
    this.saving = true;

    if (this.isEditingSection && this.editingSectionId) {
      this.schoolService.updateSection(this.editingSectionId, this.sectionFormData).subscribe({
        next: () => {
          this.saving = false;
          const assignedTeacher = this.teachers.find(t => t.id === this.sectionFormData.classTeacherId);
          const teacherMsg = assignedTeacher 
            ? ` with Class Teacher (${assignedTeacher.fullName})` 
            : ' (Class Teacher unassigned)';
          const secName = this.sectionFormData.name;
          this.closeSectionDrawer();
          this.loadData();
          this.confirmDialog.alert('Section Updated', `Section "${secName}" updated successfully${teacherMsg}.`, 'success');
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to update section.', 'danger');
        }
      });
    } else {
      this.schoolService.createSection(this.sectionFormData).subscribe({
        next: () => {
          this.saving = false;
          const secName = this.sectionFormData.name;
          this.closeSectionDrawer();
          this.loadData();
          this.confirmDialog.alert('Section Added', `New section "${secName}" assigned to class successfully.`, 'success');
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to add section.', 'danger');
        }
      });
    }
  }

  deleteSection(s: SchoolSectionDto): void {
    this.confirmDialog.danger(
      'Delete Section',
      `Are you sure you want to delete Section "${s.name}"?`,
      'Delete'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.schoolService.deleteSection(s.id).subscribe({
          next: () => {
            this.loadData();
            this.confirmDialog.alert('Deleted', 'Section removed.', 'success');
          },
          error: (err) => {
            this.confirmDialog.alert('Error', err?.error?.message || 'Failed to delete section.', 'danger');
          }
        });
      }
    });
  }
}
