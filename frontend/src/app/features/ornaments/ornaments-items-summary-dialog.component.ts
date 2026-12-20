import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

export interface OrnamentsItemsSummaryDialogData {
  title: string;
  subtitle?: string;
  badgeText?: string;
  itemsText?: string | null;
  fallbackSummary?: string | null;
}

interface ParsedItemLine {
  index: number;
  name: string;
  meta: string;
}

@Component({
  selector: 'app-ornaments-items-summary-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="orn-items-dialog">
      <div class="dialog-header">
        <div class="dialog-header-left">
          <div class="dialog-icon-box">
            <mat-icon>diamond</mat-icon>
          </div>
          <div class="dialog-title-wrap">
            <h3 class="dialog-title">{{ data.title }}</h3>
            @if (data.subtitle) {
              <p class="dialog-subtitle">{{ data.subtitle }}</p>
            }
          </div>
        </div>
        <button type="button" class="dialog-close-btn" (click)="close()" aria-label="Close popup">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="dialog-body">
        <div class="meta-strip">
          <span class="count-pill">
            <mat-icon>inventory_2</mat-icon>
            <span>{{ parsedLines.length }} {{ parsedLines.length === 1 ? 'Ornament' : 'Ornaments' }}</span>
          </span>
          @if (data.badgeText) {
            <span class="stat-pill">{{ data.badgeText }}</span>
          }
        </div>

        @if (parsedLines.length > 0) {
          <div class="items-list">
            @for (row of parsedLines; track row.index) {
              <div class="item-row">
                <span class="row-num">{{ row.index }}</span>
                <div class="row-content">
                  <div class="row-name">{{ row.name }}</div>
                  @if (row.meta) {
                    <div class="row-meta">{{ row.meta }}</div>
                  }
                </div>
              </div>
            }
          </div>
        } @else {
          <div class="empty-note">
            {{ data.fallbackSummary || 'No ornament line details available for this record.' }}
          </div>
        }
      </div>

      <div class="dialog-footer">
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="close()">
          <mat-icon>check</mat-icon><span>Close</span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .orn-items-dialog {
      display: flex;
      flex-direction: column;
      max-height: 86vh;
      background: #ffffff;
    }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .dialog-header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .dialog-icon-box {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .dialog-title-wrap {
      min-width: 0;
    }
    .dialog-title {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }
    .dialog-subtitle {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: #3b82f6;
      word-break: break-word;
    }
    .dialog-close-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: #64748b;
      width: 32px;
      height: 32px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: all 0.15s ease;
      &:hover {
        color: #1e293b;
        background: rgba(30, 58, 138, 0.08);
      }
    }
    .dialog-body {
      padding: 16px 18px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .meta-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .count-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 11px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e3a8a;
      font-size: 0.78rem;
      font-weight: 700;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }
    }
    .stat-pill {
      padding: 4px 11px;
      border-radius: 999px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      color: #334155;
      font-size: 0.78rem;
      font-weight: 700;
    }
    .items-list {
      display: flex;
      flex-direction: column;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
    }
    .item-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 9px 12px;
      border-bottom: 1px solid #f1f5f9;
      background: #ffffff;
      &:nth-child(even) { background: #f8fafc; }
      &:last-child { border-bottom: none; }
      &:hover { background: #eff6ff; }
    }
    .row-num {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: #dbeafe;
      color: #1e40af;
      font-size: 0.75rem;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .row-content {
      min-width: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 12px;
      flex: 1;
    }
    .row-name {
      font-size: 0.85rem;
      font-weight: 700;
      color: #0f172a;
      word-break: break-word;
    }
    .row-meta {
      font-size: 0.76rem;
      font-weight: 600;
      color: #475569;
      background: #f1f5f9;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .empty-note {
      padding: 20px;
      text-align: center;
      font-size: 0.84rem;
      color: #64748b;
      background: #f8fafc;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
    }
    .dialog-footer {
      padding: 12px 18px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      justify-content: flex-end;
    }
    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  `]
})
export class OrnamentsItemsSummaryDialogComponent {
  readonly data = inject<OrnamentsItemsSummaryDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject(MatDialogRef<OrnamentsItemsSummaryDialogComponent>);

  readonly parsedLines: ParsedItemLine[] = this.parseLines(
    this.data.itemsText || this.data.fallbackSummary || ''
  );

  private parseLines(raw: string): ParsedItemLine[] {
    const lines = raw
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);

    return lines.map((line, idx) => {
      const m = line.match(/^\d+\.\s*(.+)$/);
      const body = (m ? m[1] : line).trim();
      const splitIdx = body.indexOf('(');
      if (splitIdx > 0 && body.endsWith(')')) {
        return {
          index: idx + 1,
          name: body.slice(0, splitIdx).trim(),
          meta: body.slice(splitIdx + 1, -1).trim()
        };
      }
      return { index: idx + 1, name: body, meta: '' };
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
