import { Component, OnInit, OnDestroy, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSortModule, MatSort, Sort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { CoachingService } from '../../core/services/coaching.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';

@Component({
  selector: 'app-whatsapp',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatChipsModule,
    MatTooltipModule,
    IstDatetimeDirective,
    LocalDatetimePipe
  ],
  template: `
    <div class="page-container">
      <div class="header-actions">
        <div>
          <h2>WhatsApp Parent Notification Audit Logs</h2>
          <p>Track delivery status, IST timestamps, and exact message contents sent to parents.</p>
        </div>
      </div>

      <mat-card class="table-card mat-elevation-z2">
        @if (loading) {
          <mat-progress-bar mode="indeterminate" class="grid-loader"></mat-progress-bar>
        }

        <form [formGroup]="filterForm" class="filter-toolbar" (ngSubmit)="onSearch()">
          <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
            <mat-label>Search WhatsApp Logs...</mat-label>
            <input
              matInput
              formControlName="searchTerm"
              (keyup.enter)="onSearch()"
              placeholder="Search by Student, Phone, Content..."
            />
            <button matSuffix type="submit" aria-label="Search" mat-icon-button>
              <mat-icon>search</mat-icon>
            </button>
          </mat-form-field>

          <mat-form-field appearance="outline" class="type-filter" subscriptSizing="dynamic">
            <mat-label>Filter by Message Type</mat-label>
            <mat-select formControlName="messageType">
              <mat-option value="">All Message Types</mat-option>
              <mat-option value="FeeReceipt">Fee Payment Receipt</mat-option>
              <mat-option value="FeeReminder">Fee Due Reminder</mat-option>
              <mat-option value="TestMarks">Test Marks Report</mat-option>
            </mat-select>
          </mat-form-field>
        </form>

        <mat-card-content class="table-container">
          <div class="table-responsive">
            <table mat-table [dataSource]="logs" matSort (matSortChange)="onSortChange($event)" class="full-width">

              <!-- Time Dispatched (Formatted in IST +05:30) -->
              <ng-container matColumnDef="sentAt">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="sentAt">Time Dispatched</th>
                <td mat-cell *matCellDef="let log" class="time-cell">
                  <div class="ist-time-text" [matTooltip]="(log.sentAt | localDatetime:'datetime') + ' IST'">
                    <span class="dispatch-date" [appIstDatetime]="log.sentAt" format="date"></span>
                    <span class="dispatch-time">
                      <mat-icon class="clock-icon">schedule</mat-icon>
                      <span [appIstDatetime]="log.sentAt" format="time"></span>
                      <span class="ist-tag">IST</span>
                    </span>
                  </div>
                </td>
              </ng-container>

              <!-- Student + Compact Parent Phone & Message Type Hints -->
              <ng-container matColumnDef="studentName">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName">Student</th>
                <td mat-cell *matCellDef="let log" class="student-cell">
                  <div class="student-stack">
                    <strong class="student-name">{{ log.studentName }}</strong>
                    <div class="student-meta-hints">
                      @if (log.recipientPhone) {
                        <span class="wa-phone-hint" matTooltip="Parent WhatsApp Number">
                          <mat-icon class="wa-icon">chat</mat-icon>
                          <span>{{ log.recipientPhone }}</span>
                        </span>
                      }
                      <span [class]="getBadgeClass(log.messageType)">
                        {{ formatMessageType(log.messageType) }}
                      </span>
                    </div>
                  </div>
                </td>
              </ng-container>

              <!-- Message Content -->
              <ng-container matColumnDef="content">
                <th mat-header-cell *matHeaderCellDef>Message Content</th>
                <td mat-cell *matCellDef="let log" class="content-cell">
                  <div class="msg-content">{{ log.content }}</div>
                </td>
              </ng-container>

              <!-- Status -->
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="status">Status</th>
                <td mat-cell *matCellDef="let log" class="status-cell">
                  <span class="status-badge delivered">
                    <mat-icon class="check-icon">done_all</mat-icon>
                    {{ log.status }}
                  </span>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>

              <tr class="mat-row" *matNoDataRow>
                <td class="mat-cell empty-cell" [attr.colspan]="displayedColumns.length">
                  @if (!loading) {
                    <div class="empty-state">
                      <mat-icon class="empty-icon">chat</mat-icon>
                      <p>No WhatsApp dispatch logs found matching your filter criteria.</p>
                    </div>
                  }
                </td>
              </tr>
            </table>
          </div>
        </mat-card-content>

        <mat-paginator
          [length]="totalCount"
          [pageSize]="pageSize"
          [pageSizeOptions]="[5, 10, 20, 50]"
          [pageIndex]="pageIndex"
          (page)="onPageChange($event)"
          showFirstLastButtons>
        </mat-paginator>
      </mat-card>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }
    .page-container {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .header-actions {
      h2 { margin: 0; font-size: 1.5rem; color: #128c7e; font-weight: 700; }
      p { margin: 4px 0 0 0; color: #64748b; font-size: 0.9rem; }
    }
    .table-card {
      border-radius: 10px;
      overflow: hidden;
      position: relative;
    }
    .grid-loader {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 2;
    }
    .filter-toolbar {
      padding: 16px 20px;
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      align-items: center;
      border-bottom: 1px solid #f1f5f9;

      .search-field {
        flex: 1 1 320px;
        max-width: 480px;
      }
      .type-filter {
        flex: 0 1 240px;
        min-width: 200px;
      }
    }
    .table-container { padding: 0; }
    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    .full-width { width: 100%; }

    .time-cell {
      white-space: nowrap;
      vertical-align: top;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      min-width: 140px;
    }
    .ist-time-text {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      color: #1e293b;
      font-weight: 500;

      .dispatch-date {
        font-size: 0.84rem;
        font-weight: 600;
        color: #0f172a;
      }

      .dispatch-time {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #475569;
        font-size: 0.74rem;
        line-height: 1.2;
      }

      .ist-tag {
        font-size: 0.64rem;
        font-weight: 700;
        color: #0369a1;
        background: #e0f2fe;
        padding: 1px 5px;
        border-radius: 4px;
        letter-spacing: 0.02em;
      }

      .clock-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        color: #0284c7;
      }
    }

    .student-cell {
      vertical-align: top;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      min-width: 210px;
      max-width: 270px;
    }
    .student-stack {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .student-name {
      font-size: 0.9rem;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
      letter-spacing: 0.01em;
    }
    .student-meta-hints {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .wa-phone-hint {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 10px;
      background-color: #ecfdf5;
      border: 1px solid #d1fae5;
      color: #0f766e;
      font-size: 0.72rem;
      font-weight: 600;
      white-space: nowrap;

      .wa-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        color: #128c7e;
      }
    }

    .type-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 0.7rem;
      font-weight: 600;
      white-space: nowrap;
      line-height: 1.4;

      &.receipt { background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
      &.reminder { background-color: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
      &.marks { background-color: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; }
      &.general { background-color: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
    }

    .content-cell {
      vertical-align: top;
      padding-top: 12px !important;
      padding-bottom: 12px !important;
      min-width: 320px;
    }
    .msg-content {
      max-width: 560px;
      white-space: pre-wrap;
      font-size: 0.84rem;
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 10px 14px;
      border-radius: 8px;
      color: #1e293b;
      line-height: 1.45;
    }

    .status-cell {
      vertical-align: top;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      white-space: nowrap;
    }
    .status-badge.delivered {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background-color: #dcfce7;
      color: #166534;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 0.76rem;
      font-weight: 600;
      white-space: nowrap;

      .check-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #16a34a;
      }
    }

    .empty-cell { padding: 40px; text-align: center; }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      color: #94a3b8;
      .empty-icon { font-size: 48px; width: 48px; height: 48px; margin-bottom: 8px; }
    }

    @media (max-width: 640px) {
      .filter-toolbar {
        padding: 12px 14px;
        .search-field,
        .type-filter {
          flex: 1 1 100%;
          max-width: 100%;
          min-width: 0;
        }
      }
    }
  `]
})
export class WhatsAppLogsComponent implements OnInit, OnDestroy {
  logs: any[] = [];
  displayedColumns = ['sentAt', 'studentName', 'content', 'status'];
  filterForm: FormGroup;

  loading = false;
  totalCount = 0;
  pageSize = 10;
  pageIndex = 0;
  sortBy = 'sentAt';
  sortDescending = true;

  private subscriptions = new Subscription();

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private coachingService: CoachingService,
    private fb: FormBuilder
  ) {
    this.filterForm = this.fb.group({
      searchTerm: [''],
      messageType: ['']
    });
  }

  ngOnInit(): void {
    this.subscriptions.add(
      this.filterForm.get('searchTerm')!.valueChanges
        .pipe(debounceTime(350), distinctUntilChanged())
        .subscribe(() => {
          this.pageIndex = 0;
          this.loadLogs();
        })
    );

    this.subscriptions.add(
      this.filterForm.get('messageType')!.valueChanges
        .pipe(distinctUntilChanged())
        .subscribe(() => {
          this.pageIndex = 0;
          this.loadLogs();
        })
    );

    this.loadLogs();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadLogs(): void {
    this.loading = true;
    const searchTerm = (this.filterForm.get('searchTerm')?.value || '').trim();
    const messageType = this.filterForm.get('messageType')?.value || '';

    this.coachingService.getWhatsAppLogsPaged(
      this.pageIndex + 1,
      this.pageSize,
      searchTerm,
      messageType,
      this.sortBy,
      this.sortDescending
    ).subscribe({
      next: (res) => {
        this.logs = res.items;
        this.totalCount = res.totalCount;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        console.error('Error fetching paged WhatsApp logs:', err);
      }
    });
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadLogs();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'sentAt';
    this.sortDescending = sort.direction === 'desc';
    this.pageIndex = 0;
    this.loadLogs();
  }

  onSearch(): void {
    this.pageIndex = 0;
    this.loadLogs();
  }

  formatMessageType(typeStr: string): string {
    switch (typeStr) {
      case 'FeeReceipt': return 'Fee Payment Receipt';
      case 'FeeReminder': return 'Fee Due Reminder';
      case 'TestMarks': return 'Test Marks Report';
      default: return typeStr || 'Notification';
    }
  }

  getBadgeClass(typeStr: string): string {
    switch (typeStr) {
      case 'FeeReceipt': return 'type-badge receipt';
      case 'FeeReminder': return 'type-badge reminder';
      case 'TestMarks': return 'type-badge marks';
      default: return 'type-badge general';
    }
  }
}
