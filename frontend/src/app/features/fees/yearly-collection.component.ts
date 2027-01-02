import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subject, takeUntil } from 'rxjs';
import {
  DailyCollectionCalendarDay,
  FeesService,
  GoogleCalendarConfig,
  MonthlyCollectionSummaryRow,
  YearlyCollectionResponse
} from '../../core/services/fees.service';
import { BranchDto, BranchService } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { GoogleCalendarSyncDialogComponent } from './google-calendar-sync-dialog.component';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { YearlyMonthDayBar, YearlyMonthHoverDetails } from '../../core/services/fees.service';

interface CalendarGridCell {
  day: number | null;
  dateIst: string | null;
  summary: DailyCollectionCalendarDay | null;
  isToday: boolean;
}

@Component({
  selector: 'app-yearly-collection',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatDialogModule,
    IstDatetimeDirective
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-container">
      <!-- Header & Control Deck -->
      <div class="header-card">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>calendar_month</mat-icon>
          </div>
          <div>
            <h1 class="page-title">Yearly &amp; Month-Wise Fee Collection + Google Calendar</h1>
            <p class="page-subtitle">
              Track complete 12-month &amp; daily IST collections, export Excel / .ics, and sync directly with Google Calendar &bull;
              <strong>{{ authService.getInstituteName() }}</strong>
            </p>
          </div>
        </div>

        <div class="header-actions">
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openGoogleCalendarSetup()">
            <mat-icon>event_available</mat-icon>
            <span>{{ gcalConfig?.isConnected ? 'Google Calendar Connected' : 'Setup Google Calendar' }}</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="loading || syncingGcal" (click)="syncCurrentYearToGoogleCalendar('Monthly')">
            <mat-icon>cloud_sync</mat-icon>
            <span>{{ syncingGcal ? 'Syncing...' : 'Sync 12 Months to GCal' }}</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="loading || !report" (click)="downloadIcs(false)">
            <mat-icon>calendar_add_on</mat-icon>
            <span>Export .ics Calendar</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="loading || !report" (click)="exportCsv()">
            <mat-icon>download</mat-icon>
            <span>Export Excel (CSV)</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="loading || !report" (click)="printAnnualReport()">
            <mat-icon>print</mat-icon>
            <span>Print Annual Report</span>
          </button>
        </div>
      </div>

      <!-- Filter Bar -->
      <mat-card class="filter-card">
        <form [formGroup]="filterForm" class="filters-grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Select Year</mat-label>
            <mat-select formControlName="year">
              @for (yr of availableYears; track yr) {
                <mat-option [value]="yr">{{ yr }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Period Mode</mat-label>
            <mat-select formControlName="periodType">
              <mat-option value="Calendar">Calendar Year (Jan – Dec)</mat-option>
              <mat-option value="Financial">Financial Year (Apr – Mar)</mat-option>
            </mat-select>
          </mat-form-field>

          @if (branches.length > 0) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Campus Scope</mat-label>
              <mat-select formControlName="branchId">
                <mat-option [value]="null">All Campuses Consolidated</mat-option>
                @for (b of branches; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }

          @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Academic Division</mat-label>
              <mat-select formControlName="scopeMode">
                <mat-option value="All">All Divisions (Hybrid)</mat-option>
                <mat-option value="School">School Division Only</mat-option>
                <mat-option value="Coaching">Coaching Division Only</mat-option>
              </mat-select>
            </mat-form-field>
          }
        </form>
      </mat-card>

      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      @if (report) {
        <!-- 4 KPI Cards -->
        <div class="kpi-grid">
          <div class="kpi-card primary">
            <div class="kpi-lbl">Net Annual Collection ({{ report.periodLabel }})</div>
            <div class="kpi-val">₹{{ report.totalNetCollection | number:'1.2-2' }}</div>
            <div class="kpi-sub">{{ report.totalReceipts }} Total Receipts &bull; Gross ₹{{ report.totalGrossCollected | number:'1.0-0' }}</div>
          </div>

          <div class="kpi-card green">
            <div class="kpi-lbl">Cash Counter Total</div>
            <div class="kpi-val">₹{{ report.totalCash | number:'1.2-2' }}</div>
            <div class="kpi-sub">Library Fine Included: ₹{{ report.totalLibraryFines | number:'1.0-0' }}</div>
          </div>

          <div class="kpi-card blue">
            <div class="kpi-lbl">Digital &amp; Bank (UPI + Bank + Cheque)</div>
            <div class="kpi-val">₹{{ (report.totalUpi + report.totalBank + report.totalCheque) | number:'1.2-2' }}</div>
            <div class="kpi-sub">UPI ₹{{ report.totalUpi | number:'1.0-0' }} &bull; Bank/Chq ₹{{ (report.totalBank + report.totalCheque) | number:'1.0-0' }}</div>
          </div>

          <div class="kpi-card amber">
            <div class="kpi-lbl">Advance &amp; Caution Refunds Deducted</div>
            <div class="kpi-val">-₹{{ report.totalRefunds | number:'1.2-2' }}</div>
            <div class="kpi-sub">Peak Month: <strong>{{ peakMonthLabel }}</strong></div>
          </div>
        </div>

        <!-- 12-Month Breakdown Table -->
        <mat-card class="panel-card">
          <div class="panel-header">
            <div>
              <h3>12-Month Collection Matrix ({{ report.periodLabel }})</h3>
              <p>Click any month row to inspect its daily Google Calendar grid below</p>
            </div>
            <span class="period-chip">{{ report.startDateIst }} to {{ report.endDateIst }} (IST)</span>
          </div>

          <div class="table-responsive">
            <table class="yearly-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th class="text-right">Receipts</th>
                  <th class="text-right">Cash (₹)</th>
                  <th class="text-right">UPI / QR (₹)</th>
                  <th class="text-right">Bank / Chq (₹)</th>
                  <th class="text-right">Lib Fine (₹)</th>
                  <th class="text-right">Refunds (₹)</th>
                  <th class="text-right">Net Collection (₹)</th>
                  <th class="text-right">Share</th>
                  <th class="text-center">Calendar</th>
                </tr>
              </thead>
              <tbody>
                @for (m of report.months; track m.monthKey) {
                  <tr [class.selected-row]="selectedMonthKey === m.monthKey" (click)="selectCalendarMonth(m.monthKey)">
                    <td><strong>{{ m.monthLabel }}</strong></td>
                    <td class="text-right"
                        (click)="$event.stopPropagation(); openHoverPopover(m, 'receipts', $event, true)"
                        (mouseenter)="openHoverPopover(m, 'receipts', $event, false)"
                        (mouseleave)="scheduleHidePopover()">
                      @if (m.receiptsCount > 0) {
                        <span class="hover-chip rec-chip">
                          <span>{{ m.receiptsCount }}</span>
                          <mat-icon>bar_chart</mat-icon>
                        </span>
                      } @else {
                        <span>0</span>
                      }
                    </td>
                    <td class="text-right">₹{{ m.cashTotal | number:'1.0-0' }}</td>
                    <td class="text-right">₹{{ m.upiTotal | number:'1.0-0' }}</td>
                    <td class="text-right">₹{{ (m.bankTotal + m.chequeTotal) | number:'1.0-0' }}</td>
                    <td class="text-right">₹{{ m.libraryFineTotal | number:'1.0-0' }}</td>
                    <td class="text-right text-red">{{ m.refundsTotal > 0 ? ('-₹' + (m.refundsTotal | number:'1.0-0')) : '₹0' }}</td>
                    <td class="text-right net-cell"
                        (click)="$event.stopPropagation(); openHoverPopover(m, 'collection', $event, true)"
                        (mouseenter)="openHoverPopover(m, 'collection', $event, false)"
                        (mouseleave)="scheduleHidePopover()">
                      @if (m.netCollection !== 0 || m.receiptsCount > 0) {
                        <span class="hover-chip net-chip">
                          <strong>₹{{ m.netCollection | number:'1.2-2' }}</strong>
                          <mat-icon>badge</mat-icon>
                        </span>
                      } @else {
                        <strong>₹0.00</strong>
                      }
                    </td>
                    <td class="text-right">{{ m.sharePercentage }}%</td>
                    <td class="text-center" (click)="$event.stopPropagation()">
                      <button type="button" mat-icon-button color="primary" matTooltip="View Daily Calendar Grid" (click)="selectCalendarMonth(m.monthKey, true)">
                        <mat-icon>calendar_view_month</mat-icon>
                      </button>
                      <button type="button" mat-icon-button color="primary" matTooltip="Add Month Summary to Google Calendar" (click)="openMonthInGoogleCalendar(m)">
                        <mat-icon>event_available</mat-icon>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr class="grand-total-row">
                  <td><strong>Grand Total (12 Months)</strong></td>
                  <td class="text-right"><strong>{{ report.totalReceipts }}</strong></td>
                  <td class="text-right"><strong>₹{{ report.totalCash | number:'1.0-0' }}</strong></td>
                  <td class="text-right"><strong>₹{{ report.totalUpi | number:'1.0-0' }}</strong></td>
                  <td class="text-right"><strong>₹{{ (report.totalBank + report.totalCheque) | number:'1.0-0' }}</strong></td>
                  <td class="text-right"><strong>₹{{ report.totalLibraryFines | number:'1.0-0' }}</strong></td>
                  <td class="text-right text-red"><strong>-₹{{ report.totalRefunds | number:'1.0-0' }}</strong></td>
                  <td class="text-right"><strong>₹{{ report.totalNetCollection | number:'1.2-2' }}</strong></td>
                  <td class="text-right"><strong>100%</strong></td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </mat-card>

        <!-- Daily Google-Calendar Style Monthly View -->
        <mat-card #dailyCalendarCard class="panel-card">
          <div class="panel-header">
            <div>
              <h3>Daily Collection Calendar — {{ selectedMonthLabel }}</h3>
              <p>Day-wise collection summary (IST) &bull; Click any active day to add/view on Google Calendar</p>
            </div>
            <div class="cal-actions">
              <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="syncingGcal" (click)="syncCurrentYearToGoogleCalendar('Daily')">
                <mat-icon>sync</mat-icon>
                <span>Sync {{ selectedMonthLabel }} Days to GCal</span>
              </button>
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="downloadIcs(true)">
                <mat-icon>download</mat-icon>
                <span>Month .ics</span>
              </button>
            </div>
          </div>

          <div class="cal-weekdays">
            <div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div>
          </div>
          <div class="cal-grid">
            @for (cell of calendarCells; track $index) {
              <div
                class="cal-cell"
                [class.empty]="!cell.day"
                [class.has-data]="!!cell.summary && cell.summary.netCollection !== 0"
                [class.today]="cell.isToday"
                (click)="cell.summary && openDayInGoogleCalendar(cell.summary)">
                @if (cell.day) {
                  <div class="cal-day-top">
                    <span class="cal-day-num">{{ cell.day }}</span>
                    @if (cell.summary && cell.summary.receiptsCount > 0) {
                      <span class="cal-rec-badge">{{ cell.summary.receiptsCount }} rec</span>
                    }
                  </div>
                  @if (cell.summary && (cell.summary.netCollection !== 0 || cell.summary.refundsTotal > 0)) {
                    <div class="cal-amt">₹{{ cell.summary.netCollection | number:'1.0-0' }}</div>
                    <div class="cal-split">
                      @if (cell.summary.cashTotal > 0) { <span>C:₹{{ cell.summary.cashTotal | number:'1.0-0' }}</span> }
                      @if (cell.summary.upiTotal > 0) { <span>U:₹{{ cell.summary.upiTotal | number:'1.0-0' }}</span> }
                      @if (cell.summary.bankTotal + cell.summary.chequeTotal > 0) { <span>B:₹{{ (cell.summary.bankTotal + cell.summary.chequeTotal) | number:'1.0-0' }}</span> }
                    </div>
                  }
                }
              </div>
            }
          </div>
        </mat-card>

        <!-- Annual Fee-Head Breakdown -->
        @if (report.headTotals.length > 0) {
          <mat-card class="panel-card">
            <div class="panel-header">
              <div>
                <h3>Fee-Head Wise Collection Summary ({{ report.periodLabel }})</h3>
                <p>Gross head-wise distribution across all verified receipts</p>
              </div>
            </div>
            <div class="heads-chip-grid">
              @for (ht of report.headTotals; track ht.headName) {
                <div class="head-box">
                  <span class="hb-name">{{ ht.headName }}</span>
                  <strong class="hb-amt">₹{{ ht.totalCollected | number:'1.0-0' }}</strong>
                  <small class="hb-cnt">{{ ht.receiptCount }} receipts</small>
                </div>
              }
            </div>
          </mat-card>
        }
      }

      <!-- Smart Fade-In Hover Popover (Graph for Receipts / Google-Style Student Details for Net Collection) -->
      @if (hoverMode && hoverRow) {
        <div
          class="smart-hover-popover"
          [style.left.px]="hoverPos.left"
          [style.top.px]="hoverPos.top"
          [style.width.px]="hoverPos.width"
          [style.maxHeight.px]="hoverPos.maxHeight"
          (mouseenter)="cancelHidePopover()"
          (mouseleave)="scheduleHidePopover()">
          <div class="shp-header">
            <div class="shp-icon-box">
              <mat-icon>{{ hoverMode === 'receipts' ? 'insights' : 'event_note' }}</mat-icon>
            </div>
            <div class="shp-titles">
              <h4>
                @if (hoverMode === 'receipts') {
                  {{ hoverRow.monthLabel }} &bull; {{ hoverRow.receiptsCount }} Receipts Graph
                } @else {
                  {{ hoverRow.monthLabel }} &bull; ₹{{ hoverRow.netCollection | number:'1.2-2' }} Details
                }
              </h4>
              <p>
                {{ hoverRow.receiptsCount }} Receipts &bull;
                Gross <strong>₹{{ hoverRow.grossCollected | number:'1.0-0' }}</strong>
                @if (hoverRow.refundsTotal > 0) {
                  &bull; Refunds <strong>-₹{{ hoverRow.refundsTotal | number:'1.0-0' }}</strong>
                }
                &bull; <strong>{{ authService.getInstituteName() }}</strong>
              </p>
            </div>
            <button type="button" mat-icon-button class="shp-close" (click)="closeHoverPopover()">
              <mat-icon>close</mat-icon>
            </button>
          </div>

          @if (hoverLoading) {
            <mat-progress-bar mode="indeterminate"></mat-progress-bar>
          }

          <div class="shp-body">
            @if (hoverDetails && hoverMode === 'receipts') {
              <!-- Stacked Mode Graph -->
              <div class="graph-block">
                <div class="gb-title">Payment Mode Split</div>
                <div class="stacked-bar">
                  @if (hoverDetails.cashTotal > 0) {
                    <div class="sb-seg cash" [style.width.%]="modePct(hoverDetails.cashTotal, hoverDetails.grossCollected)"
                         [matTooltip]="'Cash: ₹' + (hoverDetails.cashTotal | number:'1.0-0')"></div>
                  }
                  @if (hoverDetails.upiTotal > 0) {
                    <div class="sb-seg upi" [style.width.%]="modePct(hoverDetails.upiTotal, hoverDetails.grossCollected)"
                         [matTooltip]="'UPI/QR: ₹' + (hoverDetails.upiTotal | number:'1.0-0')"></div>
                  }
                  @if (hoverDetails.bankTotal + hoverDetails.chequeTotal > 0) {
                    <div class="sb-seg bank" [style.width.%]="modePct(hoverDetails.bankTotal + hoverDetails.chequeTotal, hoverDetails.grossCollected)"
                         [matTooltip]="'Bank/Cheque: ₹' + ((hoverDetails.bankTotal + hoverDetails.chequeTotal) | number:'1.0-0')"></div>
                  }
                  @if (hoverDetails.libraryFineTotal > 0) {
                    <div class="sb-seg lib" [style.width.%]="modePct(hoverDetails.libraryFineTotal, hoverDetails.grossCollected)"
                         [matTooltip]="'Library Fine: ₹' + (hoverDetails.libraryFineTotal | number:'1.0-0')"></div>
                  }
                </div>
                <div class="sb-legend">
                  @if (hoverDetails.cashTotal > 0) { <span><i class="dot cash"></i>Cash ₹{{ hoverDetails.cashTotal | number:'1.0-0' }}</span> }
                  @if (hoverDetails.upiTotal > 0) { <span><i class="dot upi"></i>UPI/QR ₹{{ hoverDetails.upiTotal | number:'1.0-0' }}</span> }
                  @if (hoverDetails.bankTotal + hoverDetails.chequeTotal > 0) { <span><i class="dot bank"></i>Bank/Chq ₹{{ (hoverDetails.bankTotal + hoverDetails.chequeTotal) | number:'1.0-0' }}</span> }
                  @if (hoverDetails.libraryFineTotal > 0) { <span><i class="dot lib"></i>Lib Fine ₹{{ hoverDetails.libraryFineTotal | number:'1.0-0' }}</span> }
                </div>
              </div>

              <!-- Day-wise Mini Bar Chart -->
              @if (hoverDetails.dayBars.length > 0) {
                <div class="graph-block">
                  <div class="gb-title">Date-Wise Receipts &amp; Collection Graph</div>
                  <div class="day-chart">
                    @for (db of hoverDetails.dayBars; track db.dateIst) {
                      <div class="dc-col" [matTooltip]="db.dayLabel + ': ' + db.receiptsCount + ' rec • ₹' + (db.netCollection | number:'1.0-0')">
                        <div class="dc-amt">₹{{ db.netCollection | number:'1.0-0' }}</div>
                        <div class="dc-bar-wrap">
                          <div class="dc-bar" [style.height.%]="dayBarPct(db, hoverDetails.dayBars)"></div>
                        </div>
                        <div class="dc-lbl">{{ db.dayLabel }}</div>
                        <div class="dc-rec">{{ db.receiptsCount }} rec</div>
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Fee-Head Distribution Bars -->
              <div class="graph-block">
                <div class="gb-title">What's Inside These {{ hoverDetails.receiptsCount }} Receipts (Fee Heads)</div>
                @if (hoverDetails.headTotals.length > 0) {
                  <div class="head-bars">
                    @for (ht of hoverDetails.headTotals; track ht.headName) {
                      <div class="hb-row">
                        <div class="hb-top">
                          <span class="hb-lbl">{{ ht.headName }} <small>({{ ht.receiptCount }} rec)</small></span>
                          <strong>₹{{ ht.totalCollected | number:'1.0-0' }}</strong>
                        </div>
                        <div class="hb-track">
                          <div class="hb-fill" [style.width.%]="headBarPct(ht.totalCollected, hoverDetails.headTotals)"></div>
                        </div>
                      </div>
                    }
                  </div>
                } @else {
                  <div class="shp-empty">No itemized fee heads found for this month.</div>
                }
              </div>
            }

            @if (hoverDetails && hoverMode === 'collection') {
              <div class="col-summary-strip">
                <span class="css-pill green">Cash: ₹{{ hoverDetails.cashTotal | number:'1.0-0' }}</span>
                <span class="css-pill blue">UPI: ₹{{ hoverDetails.upiTotal | number:'1.0-0' }}</span>
                <span class="css-pill purple">Bank/Chq: ₹{{ (hoverDetails.bankTotal + hoverDetails.chequeTotal) | number:'1.0-0' }}</span>
                @if (hoverDetails.refundsTotal > 0) {
                  <span class="css-pill red">Refunds: -₹{{ hoverDetails.refundsTotal | number:'1.0-0' }}</span>
                }
              </div>

              @if (hoverDetails.receipts.length > 0) {
                <div class="stu-receipt-list">
                  @for (r of hoverDetails.receipts; track r.receiptNumber + r.paymentDate) {
                    <div class="sr-card" [class.refund]="r.isRefund">
                      <div class="sr-top">
                        <div class="sr-stu">
                          <strong>{{ r.studentName }}</strong>
                          <span class="sr-meta">
                            @if (r.classOrBatch && r.classOrBatch !== 'N/A') { {{ r.classOrBatch }} &bull; }
                            Roll/Adm: {{ r.rollOrAdmNumber || '-' }}
                          </span>
                        </div>
                        <div class="sr-amt" [class.refund]="r.isRefund">
                          {{ r.isRefund ? '-₹' : '₹' }}{{ r.amount | number:'1.2-2' }}
                        </div>
                      </div>

                      <div class="sr-mid">
                        @if (r.parentName) {
                          <span><mat-icon>family_restroom</mat-icon> Parent: <strong>{{ r.parentName }}</strong></span>
                        }
                        @if (r.parentPhone) {
                          <span><mat-icon>call</mat-icon> {{ r.parentPhone }}</span>
                        }
                        <span>
                          <mat-icon>schedule</mat-icon>
                          <span [appIstDatetime]="r.paymentDate" format="shortDatetime"></span>
                        </span>
                      </div>

                      <div class="sr-bot">
                        <span class="sr-rec">{{ r.receiptNumber }}</span>
                        <span class="sr-mode" [class.refund]="r.isRefund">{{ r.paymentMode }}</span>
                        @if (r.transactionRef) {
                          <span class="sr-ref">Ref: {{ r.transactionRef }}</span>
                        }
                        @if (r.branchName) {
                          <span class="sr-br">{{ r.branchName }}</span>
                        }
                      </div>
                      <div class="sr-heads">{{ r.headsSummary }}</div>
                    </div>
                  }
                </div>
              } @else {
                <div class="shp-empty">No student receipts recorded for this month.</div>
              }
            }
          </div>

          <div class="shp-footer">
            <button type="button" color="primary" matButton="filled" class="action-btn shp-btn"
                    (click)="selectCalendarMonth(hoverRow.monthKey, true); closeHoverPopover()">
              <mat-icon>calendar_view_month</mat-icon>
              <span>Daily Grid</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn shp-btn"
                    (click)="openMonthInGoogleCalendar(hoverRow); closeHoverPopover()">
              <mat-icon>event_available</mat-icon>
              <span>Add to Google Calendar</span>
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .page-container { padding: 0 0 40px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px; }
    .header-card {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 20px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
    }
    .header-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .header-icon-box {
      width: 48px; height: 48px; border-radius: 12px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .page-title { margin: 0; font-size: 1.25rem; font-weight: 800; color: #1e3a8a; }
    .page-subtitle { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; strong { color: #1e40af; } }
    .header-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; }
    .filter-card { border-radius: 14px; padding: 14px 18px; }
    .filters-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; mat-form-field { width: 100%; min-width: 0; } }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    .kpi-card {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px;
      .kpi-lbl { font-size: 0.76rem; font-weight: 700; color: #64748b; }
      .kpi-val { font-size: 1.45rem; font-weight: 800; color: #0f172a; margin: 4px 0; }
      .kpi-sub { font-size: 0.74rem; color: #475569; }
      &.primary { background: #eff6ff; border-color: #bfdbfe; .kpi-val { color: #1e3a8a; } }
      &.green { background: #ecfdf5; border-color: #a7f3d0; .kpi-val { color: #047857; } }
      &.blue { background: #f0f9ff; border-color: #bae6fd; .kpi-val { color: #0369a1; } }
      &.amber { background: #fffbeb; border-color: #fde68a; .kpi-val { color: #b45309; } }
    }
    .panel-card { border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .panel-header {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      h3 { margin: 0; font-size: 1.02rem; font-weight: 700; color: #1e3a8a; }
      p { margin: 2px 0 0; font-size: 0.78rem; color: #64748b; }
    }
    .period-chip { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 4px 12px; border-radius: 999px; font-size: 0.76rem; font-weight: 700; }
    .table-responsive { overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 10px; }
    .yearly-table {
      width: 100%; border-collapse: collapse; font-size: 0.84rem;
      th { background: #f8fafc; padding: 10px 12px; text-align: left; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
      td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; cursor: pointer; }
      tbody tr:hover { background: #f8fafc; }
      tbody tr.selected-row { background: #eff6ff; }
      .net-cell { color: #047857; }
      .text-red { color: #b91c1c; }
      .text-right { text-align: right !important; }
      .text-center { text-align: center !important; }
      tfoot tr.grand-total-row { background: #eff6ff; border-top: 2px solid #93c5fd; td { padding: 11px 12px; color: #1e3a8a; } }
    }
    .cal-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .cal-weekdays {
      display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px;
      text-align: center; font-size: 0.76rem; font-weight: 700; color: #64748b; padding: 4px 0;
    }
    .cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
    .cal-cell {
      min-height: 82px; border: 1px solid #e2e8f0; border-radius: 9px; padding: 7px; background: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between; min-width: 0;
      &.empty { background: #f8fafc; border-color: #f1f5f9; }
      &.has-data { background: #ecfdf5; border-color: #86efac; cursor: pointer; &:hover { border-color: #16a34a; box-shadow: 0 2px 6px rgba(22,163,74,0.12); } }
      &.today { box-shadow: inset 0 0 0 2px #2563eb; }
    }
    .cal-day-top { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
    .cal-day-num { font-size: 0.78rem; font-weight: 700; color: #334155; }
    .cal-rec-badge { font-size: 0.65rem; font-weight: 700; background: #dcfce7; color: #166534; padding: 1px 6px; border-radius: 999px; }
    .cal-amt { font-size: 0.92rem; font-weight: 800; color: #065f46; }
    .cal-split { display: flex; flex-wrap: wrap; gap: 4px; font-size: 0.66rem; color: #047857; font-weight: 600; }
    .heads-chip-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 10px; }
    .head-box {
      border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc; display: flex; flex-direction: column; gap: 2px;
      .hb-name { font-size: 0.76rem; font-weight: 700; color: #334155; }
      .hb-amt { font-size: 1rem; font-weight: 800; color: #1e3a8a; }
      .hb-cnt { font-size: 0.7rem; color: #64748b; }
    }
    @media (max-width: 1024px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 640px) {
      .kpi-grid { grid-template-columns: minmax(0, 1fr); }
      .cal-grid, .cal-weekdays { min-width: 540px; }
      .panel-card { overflow-x: auto; }
    }
    .hover-chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px;
      transition: background 140ms ease, transform 140ms ease, box-shadow 140ms ease;
      mat-icon { font-size: 15px; width: 15px; height: 15px; opacity: 0.78; }
      &:hover { transform: translateY(-1px); }
    }
    .rec-chip {
      background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; font-weight: 700;
      &:hover { background: #dbeafe; box-shadow: 0 2px 8px rgba(37,99,235,0.18); }
    }
    .net-chip {
      background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;
      &:hover { background: #d1fae5; box-shadow: 0 2px 8px rgba(5,150,105,0.18); }
    }
    @keyframes hoverFadeIn {
      from { opacity: 0; transform: translateY(8px) scale(0.975); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .smart-hover-popover {
      position: fixed; z-index: 1200; background: #ffffff; border: 1px solid #bfdbfe; border-radius: 14px;
      box-shadow: 0 20px 45px -10px rgba(15, 23, 42, 0.28), 0 6px 18px -4px rgba(37, 99, 235, 0.16);
      display: flex; flex-direction: column; overflow: hidden; max-width: calc(100vw - 24px);
      animation: hoverFadeIn 190ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .shp-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe; padding: 10px 14px; display: flex; align-items: center; gap: 10px; flex-shrink: 0;
    }
    .shp-icon-box {
      width: 36px; height: 36px; border-radius: 10px; background: #2563eb; color: #ffffff; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
      mat-icon { font-size: 20px; width: 20px; height: 20px; }
    }
    .shp-titles {
      flex: 1; min-width: 0;
      h4 { margin: 0; font-size: 0.94rem; font-weight: 700; color: #1e3a8a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      p { margin: 2px 0 0; font-size: 0.72rem; color: #3b82f6; strong { color: #1e40af; } }
    }
    .shp-close { color: #64748b; width: 32px; height: 32px; &:hover { color: #1e293b; } }
    .shp-body { padding: 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
    .shp-empty { text-align: center; padding: 16px; color: #64748b; font-size: 0.82rem; }
    .graph-block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
    .gb-title { font-size: 0.75rem; font-weight: 700; color: #1e3a8a; }
    .stacked-bar { display: flex; height: 12px; border-radius: 999px; overflow: hidden; background: #e2e8f0; gap: 1px; }
    .sb-seg {
      height: 100%; transition: width 260ms ease;
      &.cash { background: #16a34a; }
      &.upi { background: #2563eb; }
      &.bank { background: #7c3aed; }
      &.lib { background: #d97706; }
    }
    .sb-legend {
      display: flex; flex-wrap: wrap; gap: 10px; font-size: 0.72rem; font-weight: 600; color: #334155;
      span { display: inline-flex; align-items: center; gap: 5px; }
      .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block;
        &.cash { background: #16a34a; } &.upi { background: #2563eb; } &.bank { background: #7c3aed; } &.lib { background: #d97706; }
      }
    }
    .day-chart { display: flex; align-items: flex-end; gap: 8px; overflow-x: auto; padding: 4px 2px 2px; }
    .dc-col { min-width: 58px; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px; }
    .dc-amt { font-size: 0.68rem; font-weight: 700; color: #047857; white-space: nowrap; }
    .dc-bar-wrap { width: 22px; height: 64px; background: #e2e8f0; border-radius: 6px; display: flex; align-items: flex-end; overflow: hidden; }
    .dc-bar { width: 100%; min-height: 6px; border-radius: 6px 6px 0 0; background: linear-gradient(180deg, #2563eb 0%, #60a5fa 100%); transition: height 260ms ease; }
    .dc-lbl { font-size: 0.68rem; font-weight: 700; color: #334155; white-space: nowrap; }
    .dc-rec { font-size: 0.64rem; color: #64748b; }
    .head-bars { display: flex; flex-direction: column; gap: 7px; }
    .hb-row { display: flex; flex-direction: column; gap: 3px; }
    .hb-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.74rem; color: #0f172a; small { color: #64748b; } }
    .hb-track { height: 7px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
    .hb-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #2563eb 0%, #3b82f6 100%); }
    .col-summary-strip { display: flex; flex-wrap: wrap; gap: 6px; }
    .css-pill {
      padding: 3px 9px; border-radius: 999px; font-size: 0.72rem; font-weight: 700;
      &.green { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
      &.blue { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
      &.purple { background: #f5f3ff; color: #6d28d9; border: 1px solid #ddd6fe; }
      &.red { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
    }
    .stu-receipt-list { display: flex; flex-direction: column; gap: 8px; }
    .sr-card {
      border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 11px; background: #f8fafc; display: flex; flex-direction: column; gap: 4px;
      &.refund { background: #fef2f2; border-color: #fecaca; }
    }
    .sr-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .sr-stu { display: flex; flex-direction: column; gap: 1px; strong { font-size: 0.84rem; color: #0f172a; } }
    .sr-meta { font-size: 0.71rem; color: #475569; }
    .sr-amt { font-size: 0.9rem; font-weight: 800; color: #047857; white-space: nowrap; &.refund { color: #b91c1c; } }
    .sr-mid {
      display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.72rem; color: #334155;
      span { display: inline-flex; align-items: center; gap: 3px; }
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: #2563eb; }
    }
    .sr-bot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.7rem; color: #475569; }
    .sr-rec { font-weight: 700; color: #1e3a8a; }
    .sr-mode {
      padding: 1px 7px; border-radius: 999px; background: #dbeafe; color: #1e40af; font-weight: 700;
      &.refund { background: #fee2e2; color: #b91c1c; }
    }
    .sr-ref, .sr-br { color: #64748b; }
    .sr-heads { font-size: 0.72rem; color: #334155; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px 7px; line-height: 1.35; }
    .shp-footer {
      border-top: 1px solid #e2e8f0; background: #f8fafc; padding: 8px 12px; display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; flex-shrink: 0;
    }
    .shp-btn { font-size: 0.75rem !important; height: 32px !important; padding: 0 12px !important; }
  `]
})
export class YearlyCollectionComponent implements OnInit, OnDestroy {
  @ViewChild('dailyCalendarCard', { read: ElementRef }) dailyCalendarCard?: ElementRef<HTMLElement>;
  filterForm: FormGroup;
  availableYears: number[] = [];
  branches: BranchDto[] = [];
  report: YearlyCollectionResponse | null = null;
  gcalConfig: GoogleCalendarConfig | null = null;
  selectedMonthKey = '';
  calendarCells: CalendarGridCell[] = [];
  loading = false;
  syncingGcal = false;
  hoverMode: 'receipts' | 'collection' | null = null;
  hoverRow: MonthlyCollectionSummaryRow | null = null;
  hoverDetails: YearlyMonthHoverDetails | null = null;
  hoverLoading = false;
  hoverPos = { left: 16, top: 16, width: 460, maxHeight: 460 };
  private hoverCache = new Map<string, YearlyMonthHoverDetails>();
  private hoverShowTimer: any = null;
  private hoverHideTimer: any = null;
  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private branchService: BranchService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef
  ) {
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const curYear = Number(todayIst.slice(0, 4)) || 2027;
    this.availableYears = [curYear - 2, curYear - 1, curYear, curYear + 1];
    this.filterForm = this.fb.group({
      year: [curYear],
      periodType: ['Calendar'],
      branchId: [this.authService.selectedBranchId() || null],
      scopeMode: ['All']
    });
  }

  get selectedMonthLabel(): string {
    const row = this.report?.months.find(m => m.monthKey === this.selectedMonthKey);
    return row?.monthLabel || this.selectedMonthKey;
  }

  get peakMonthLabel(): string {
    if (!this.report?.months?.length) return 'N/A';
    const best = [...this.report.months].sort((a, b) => b.netCollection - a.netCollection)[0];
    return best && best.netCollection > 0 ? `${best.monthLabel} (₹${best.netCollection.toLocaleString('en-IN')})` : 'None';
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({
      next: b => {
        this.branches = b || [];
        this.cdr.markForCheck();
      }
    });
    this.loadGoogleConfig();
    this.loadReport();
    this.filterForm.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.loadReport());
  }

  ngOnDestroy(): void {
    clearTimeout(this.hoverShowTimer);
    clearTimeout(this.hoverHideTimer);
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadGoogleConfig(): void {
    this.feesService.getGoogleCalendarConfig().subscribe({
      next: cfg => {
        this.gcalConfig = cfg;
        this.cdr.markForCheck();
      }
    });
  }

  loadReport(): void {
    const v = this.filterForm.value;
    this.loading = true;
    this.hoverCache.clear();
    this.closeHoverPopover();
    this.cdr.markForCheck();
    this.feesService.getYearlyCollectionSummary({
      year: v.year,
      periodType: v.periodType,
      branchId: v.branchId || null,
      scopeMode: v.scopeMode || 'All',
      calendarMonthKey: this.selectedMonthKey || null
    }).subscribe({
      next: res => {
        this.report = res;
        this.selectedMonthKey = res.activeMonthForCalendar;
        this.buildCalendarCells();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not load yearly collection report.', 'danger');
      }
    });
  }

  selectCalendarMonth(mKey: string, scrollIntoView = false): void {
    this.selectedMonthKey = mKey;
    this.buildCalendarCells();
    this.cdr.markForCheck();
    if (scrollIntoView) {
      setTimeout(() => {
        this.dailyCalendarCard?.nativeElement?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  }

  private buildCalendarCells(): void {
    if (!this.report || !this.selectedMonthKey) {
      this.calendarCells = [];
      return;
    }
    const [yrStr, moStr] = this.selectedMonthKey.split('-');
    const yr = Number(yrStr);
    const mo = Number(moStr);
    if (!yr || !mo) return;

    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const firstWeekday = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const byDate = new Map<string, DailyCollectionCalendarDay>();
    for (const d of this.report.dailyDays) {
      byDate.set(d.dateIst, d);
    }

    const cells: CalendarGridCell[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, dateIst: null, summary: null, isToday: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateIst = `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({
        day,
        dateIst,
        summary: byDate.get(dateIst) || null,
        isToday: dateIst === todayIst
      });
    }
    this.calendarCells = cells;
  }

  openHoverPopover(
    row: MonthlyCollectionSummaryRow,
    mode: 'receipts' | 'collection',
    ev: MouseEvent,
    immediate: boolean
  ): void {
    if (row.receiptsCount <= 0 && row.netCollection === 0) return;
    clearTimeout(this.hoverHideTimer);
    clearTimeout(this.hoverShowTimer);

    const anchorEl = ev.currentTarget as HTMLElement | null;
    const delayMs = immediate ? 0 : 120;

    this.hoverShowTimer = setTimeout(() => {
      if (this.hoverMode === mode && this.hoverRow?.monthKey === row.monthKey) return;
      this.hoverMode = mode;
      this.hoverRow = row;
      this.positionHoverPopover(anchorEl, mode === 'collection' ? 500 : 440);

      const cached = this.hoverCache.get(row.monthKey);
      if (cached) {
        this.hoverDetails = cached;
        this.hoverLoading = false;
        this.cdr.markForCheck();
        return;
      }

      this.hoverDetails = null;
      this.hoverLoading = true;
      this.cdr.markForCheck();
      const v = this.filterForm.value;
      this.feesService.getYearlyCollectionMonthDetails({
        monthKey: row.monthKey,
        branchId: v.branchId || null,
        scopeMode: v.scopeMode || 'All'
      }).subscribe({
        next: res => {
          this.hoverCache.set(row.monthKey, res);
          if (this.hoverRow?.monthKey === row.monthKey) {
            this.hoverDetails = res;
            this.hoverLoading = false;
            this.cdr.markForCheck();
          }
        },
        error: () => {
          this.hoverLoading = false;
          this.cdr.markForCheck();
        }
      });
    }, delayMs);
  }

  cancelHidePopover(): void {
    clearTimeout(this.hoverHideTimer);
  }

  scheduleHidePopover(): void {
    clearTimeout(this.hoverShowTimer);
    clearTimeout(this.hoverHideTimer);
    this.hoverHideTimer = setTimeout(() => {
      this.closeHoverPopover();
    }, 180);
  }

  closeHoverPopover(): void {
    clearTimeout(this.hoverShowTimer);
    clearTimeout(this.hoverHideTimer);
    this.hoverMode = null;
    this.hoverRow = null;
    this.hoverDetails = null;
    this.hoverLoading = false;
    this.cdr.markForCheck();
  }

  private positionHoverPopover(anchorEl: HTMLElement | null, preferredWidth: number): void {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const width = Math.min(preferredWidth, Math.max(300, vw - 24));
    const maxHeight = Math.min(480, Math.max(280, vh - 36));
    if (!anchorEl) {
      this.hoverPos = { left: Math.round((vw - width) / 2), top: 96, width, maxHeight };
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    let left = Math.round(rect.left + rect.width / 2 - width / 2);
    if (left + width > vw - 12) left = vw - width - 12;
    if (left < 12) left = 12;

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    let top = spaceBelow >= 280 || spaceBelow >= spaceAbove
      ? Math.round(rect.bottom + 8)
      : Math.round(Math.max(12, rect.top - Math.min(maxHeight, spaceAbove) - 8));
    if (top + 220 > vh) top = Math.max(12, vh - maxHeight - 12);

    this.hoverPos = { left, top, width, maxHeight };
  }

  modePct(part: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.max(4, Math.round((part / total) * 100));
  }

  dayBarPct(day: YearlyMonthDayBar, allDays: YearlyMonthDayBar[]): number {
    const maxAmt = Math.max(...allDays.map(d => Math.abs(d.netCollection)), 1);
    return Math.max(12, Math.round((Math.abs(day.netCollection) / maxAmt) * 100));
  }

  headBarPct(val: number, heads: { totalCollected: number }[]): number {
    const maxVal = Math.max(...heads.map(h => h.totalCollected), 1);
    return Math.max(6, Math.round((val / maxVal) * 100));
  }

  openGoogleCalendarSetup(): void {
    const ref = this.dialog.open(GoogleCalendarSyncDialogComponent, {
      width: 'min(640px, 95vw)',
      maxWidth: '95vw',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog'
    });
    ref.afterClosed().subscribe(changed => {
      if (changed) this.loadGoogleConfig();
    });
  }

  syncCurrentYearToGoogleCalendar(granularity: 'Monthly' | 'Daily'): void {
    if (!this.gcalConfig?.isConnected) {
      this.confirmDialog.confirm(
        'Connect Google Calendar First?',
        'Direct Google Calendar API OAuth is not connected yet. Open Google Calendar Setup now (or use Export .ics / row event buttons for 1-click import)?',
        'Open Setup',
        'Cancel'
      ).subscribe(ok => {
        if (ok) this.openGoogleCalendarSetup();
      });
      return;
    }

    const v = this.filterForm.value;
    this.syncingGcal = true;
    this.cdr.markForCheck();
    this.feesService.syncToGoogleCalendar({
      year: v.year,
      periodType: v.periodType,
      branchId: v.branchId || null,
      scopeMode: v.scopeMode || 'All',
      syncGranularity: granularity,
      monthKey: granularity === 'Daily' ? this.selectedMonthKey : null
    }).subscribe({
      next: res => {
        this.syncingGcal = false;
        this.loadGoogleConfig();
        this.cdr.markForCheck();
        this.confirmDialog.alert('Google Calendar Synced', res.message, res.success ? 'success' : 'warning');
      },
      error: err => {
        this.syncingGcal = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Sync Failed', err?.error?.message || 'Could not sync events to Google Calendar.', 'danger');
      }
    });
  }

  openMonthInGoogleCalendar(m: MonthlyCollectionSummaryRow): void {
    const inst = this.authService.getInstituteName() || 'Institute';
    const endDay = new Date(Date.UTC(m.year, m.month, 0)).getUTCDate();
    const startStr = `${m.year}${String(m.month).padStart(2, '0')}${String(endDay).padStart(2, '0')}`;
    const nextDt = new Date(Date.UTC(m.year, m.month - 1, endDay + 1));
    const endStr = `${nextDt.getUTCFullYear()}${String(nextDt.getUTCMonth() + 1).padStart(2, '0')}${String(nextDt.getUTCDate()).padStart(2, '0')}`;
    const title = `${inst} Monthly Collection (${m.monthLabel}): ₹${m.netCollection.toLocaleString('en-IN')}`;
    const details = `Receipts: ${m.receiptsCount}\nCash: ₹${m.cashTotal.toLocaleString('en-IN')}\nUPI/QR: ₹${m.upiTotal.toLocaleString('en-IN')}\nBank/Cheque: ₹${(m.bankTotal + m.chequeTotal).toLocaleString('en-IN')}\nLibrary Fine: ₹${m.libraryFineTotal.toLocaleString('en-IN')}\nRefunds Deducted: ₹${m.refundsTotal.toLocaleString('en-IN')}\nNet Collection: ₹${m.netCollection.toLocaleString('en-IN')}`;
    this.openGoogleCalendarTemplate(title, startStr, endStr, details);
  }

  openDayInGoogleCalendar(d: DailyCollectionCalendarDay): void {
    const inst = this.authService.getInstituteName() || 'Institute';
    const startStr = d.dateIst.replace(/-/g, '');
    const [yr, mo, dy] = d.dateIst.split('-').map(Number);
    const nextDt = new Date(Date.UTC(yr, mo - 1, dy + 1));
    const endStr = `${nextDt.getUTCFullYear()}${String(nextDt.getUTCMonth() + 1).padStart(2, '0')}${String(nextDt.getUTCDate()).padStart(2, '0')}`;
    const title = `${inst} Daily Fee Collection (${d.dateIst}): ₹${d.netCollection.toLocaleString('en-IN')}`;
    const details = `Receipts: ${d.receiptsCount}\nCash: ₹${d.cashTotal.toLocaleString('en-IN')}\nUPI/QR: ₹${d.upiTotal.toLocaleString('en-IN')}\nBank/Cheque: ₹${(d.bankTotal + d.chequeTotal).toLocaleString('en-IN')}\nLibrary Fine: ₹${d.libraryFineTotal.toLocaleString('en-IN')}\nRefunds: ₹${d.refundsTotal.toLocaleString('en-IN')}\nNet Collection: ₹${d.netCollection.toLocaleString('en-IN')}`;
    this.openGoogleCalendarTemplate(title, startStr, endStr, details);
  }

  /** Opens Google Calendar's direct eventedit route so query parameters survive multi-account ?pli=1 redirects. */
  private openGoogleCalendarTemplate(title: string, startStr: string, endStr: string, details: string): void {
    const url =
      `https://calendar.google.com/calendar/r/eventedit` +
      `?text=${encodeURIComponent(title)}` +
      `&dates=${startStr}/${endStr}` +
      `&details=${encodeURIComponent(details)}` +
      `&ctz=Asia%2FKolkata`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  downloadIcs(monthOnly: boolean): void {
    const v = this.filterForm.value;
    this.feesService.downloadYearlyCollectionIcs({
      year: v.year,
      periodType: v.periodType,
      branchId: v.branchId || null,
      scopeMode: v.scopeMode || 'All',
      monthKey: monthOnly ? this.selectedMonthKey : null
    }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = monthOnly ? `IMSERP-Collection-${this.selectedMonthKey}.ics` : `IMSERP-Collection-${v.year}.ics`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.confirmDialog.alert('Export Failed', 'Could not generate .ics calendar file.', 'danger')
    });
  }

  exportCsv(): void {
    if (!this.report) return;
    const esc = (x: any) => `"${String(x ?? '').replace(/"/g, '""')}"`;
    const headers = ['Month', 'Receipts', 'Cash', 'UPI', 'Bank', 'Cheque', 'Library Fine', 'Refunds', 'Gross Collected', 'Net Collection', 'Share %'];
    const lines = [headers.map(esc).join(',')];
    for (const m of this.report.months) {
      lines.push([
        m.monthLabel, m.receiptsCount, m.cashTotal, m.upiTotal, m.bankTotal, m.chequeTotal,
        m.libraryFineTotal, m.refundsTotal, m.grossCollected, m.netCollection, m.sharePercentage
      ].map(esc).join(','));
    }
    lines.push([
      'GRAND TOTAL', this.report.totalReceipts, this.report.totalCash, this.report.totalUpi,
      this.report.totalBank, this.report.totalCheque, this.report.totalLibraryFines,
      this.report.totalRefunds, this.report.totalGrossCollected, this.report.totalNetCollection, 100
    ].map(esc).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Yearly_Fee_Collection_${this.report.periodType}_${this.report.year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  printAnnualReport(): void {
    if (!this.report) return;
    const inst = this.authService.getInstituteName() || '';
    const logo = this.authService.getInstituteLogoUrl() || '';
    const seal = this.authService.getOfficialSealUrl() || '';
    const sig = this.authService.getDigitalSignatureUrl() || '';
    const user = this.authService.currentUser();
    const branchId = this.filterForm.value.branchId;
    const br = branchId
      ? this.branches.find(b => b.id === branchId)
      : (user?.branches?.find(b => b.id === this.authService.selectedBranchId()) || user?.branches?.[0]);
    const branchText = branchId ? [br?.name, br?.address].filter(Boolean).join(' • ') : 'All Campuses Consolidated';
    const esc = (s: string) => (s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));

    const rowsHtml = this.report.months.map(m => `
      <tr>
        <td><strong>${esc(m.monthLabel)}</strong></td>
        <td style="text-align:right">${m.receiptsCount}</td>
        <td style="text-align:right">₹${m.cashTotal.toLocaleString('en-IN')}</td>
        <td style="text-align:right">₹${m.upiTotal.toLocaleString('en-IN')}</td>
        <td style="text-align:right">₹${(m.bankTotal + m.chequeTotal).toLocaleString('en-IN')}</td>
        <td style="text-align:right">₹${m.libraryFineTotal.toLocaleString('en-IN')}</td>
        <td style="text-align:right;color:#b91c1c">${m.refundsTotal > 0 ? '-₹' + m.refundsTotal.toLocaleString('en-IN') : '₹0'}</td>
        <td style="text-align:right"><strong>₹${m.netCollection.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
        <td style="text-align:right">${m.sharePercentage}%</td>
      </tr>`).join('');

    const w = window.open('', '_blank', 'width=980,height=740');
    if (!w) return;
    w.document.write(`
      <!doctype html><html><head><meta charset="utf-8" />
      <title>Yearly Collection Report - ${esc(this.report.periodLabel)}</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;padding:22px;color:#0f172a}
        .hdr{display:flex;align-items:center;gap:14px;border-bottom:2px solid #bfdbfe;padding-bottom:10px}
        .hdr img{width:54px;height:54px;object-fit:contain}
        .hdr h1{margin:0;font-size:19px;color:#1e3a8a;text-transform:uppercase}
        .hdr p{margin:3px 0 0;font-size:12px;color:#475569}
        .banner{margin:12px 0;text-align:center;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-weight:800;padding:7px;border-radius:6px;font-size:13px}
        table{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}
        th,td{border:1px solid #cbd5e1;padding:6px 8px}
        th{background:#f8fafc;text-align:left}
        tfoot tr{background:#eff6ff;font-weight:800}
        .sigs{display:flex;justify-content:space-between;align-items:flex-end;margin-top:32px;font-size:12px}
        .sig{width:30%;text-align:center}
        .line{border-top:1px solid #64748b;margin-top:34px;padding-top:4px;font-weight:600}
      </style></head><body>
      <div class="hdr">
        ${logo ? `<img src="${esc(logo)}" />` : ''}
        <div><h1>${esc(inst)}</h1><p>${esc(branchText)} &bull; ${esc(this.report.periodLabel)} (${esc(this.report.startDateIst)} to ${esc(this.report.endDateIst)})</p></div>
      </div>
      <div class="banner">ANNUAL MONTH-WISE FEE COLLECTION STATEMENT (IST)</div>
      <table>
        <thead><tr><th>Month</th><th style="text-align:right">Receipts</th><th style="text-align:right">Cash</th><th style="text-align:right">UPI / QR</th><th style="text-align:right">Bank / Chq</th><th style="text-align:right">Lib Fine</th><th style="text-align:right">Refunds</th><th style="text-align:right">Net Collection</th><th style="text-align:right">Share %</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot><tr>
          <td>GRAND TOTAL</td>
          <td style="text-align:right">${this.report.totalReceipts}</td>
          <td style="text-align:right">₹${this.report.totalCash.toLocaleString('en-IN')}</td>
          <td style="text-align:right">₹${this.report.totalUpi.toLocaleString('en-IN')}</td>
          <td style="text-align:right">₹${(this.report.totalBank + this.report.totalCheque).toLocaleString('en-IN')}</td>
          <td style="text-align:right">₹${this.report.totalLibraryFines.toLocaleString('en-IN')}</td>
          <td style="text-align:right;color:#b91c1c">-₹${this.report.totalRefunds.toLocaleString('en-IN')}</td>
          <td style="text-align:right">₹${this.report.totalNetCollection.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td style="text-align:right">100%</td>
        </tr></tfoot>
      </table>
      <div class="sigs">
        <div class="sig"><div class="line">Prepared By (${esc(user?.fullName || user?.username || 'Accounts')})</div></div>
        <div class="sig">${seal ? `<img src="${esc(seal)}" style="height:48px;object-fit:contain" />` : ''}</div>
        <div class="sig">${sig ? `<img src="${esc(sig)}" style="height:48px;object-fit:contain" />` : ''}<div class="line">Principal / Authorized Signatory</div></div>
      </div>
      <script>
        (function(){
          var imgs = Array.prototype.slice.call(document.images || []);
          if (!imgs.length) { setTimeout(function(){ window.print(); }, 150); return; }
          Promise.all(imgs.map(function(i){ return i.complete ? Promise.resolve() : new Promise(function(r){ i.onload=r; i.onerror=r; }); }))
            .then(function(){ setTimeout(function(){ window.print(); }, 150); });
        })();
      </script></body></html>
    `);
    w.document.close();
  }
}
