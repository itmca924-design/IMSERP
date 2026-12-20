import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-select-search',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatButtonModule],
  template: `
    <div class="select-search-wrap" (click)="$event.stopPropagation()" (mousedown)="$event.stopPropagation()">
      <mat-icon class="search-box-icon">search</mat-icon>
      <input
        type="text"
        class="select-search-input"
        [placeholder]="placeholder"
        [value]="searchText"
        (input)="onInput($event)"
        (click)="$event.stopPropagation()"
        (mousedown)="$event.stopPropagation()"
        (keydown)="$event.stopPropagation()"
        (keyup)="$event.stopPropagation()"
        (keypress)="$event.stopPropagation()"
      />
      @if (searchText) {
        <button
          type="button"
          class="clear-search-btn"
          mat-icon-button
          aria-label="Clear search"
          (click)="clear($event)"
          (mousedown)="$event.stopPropagation()">
          <mat-icon>close</mat-icon>
        </button>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
  `]
})
export class SelectSearchComponent {
  @Input() searchText = '';
  @Input() placeholder = 'Search options...';
  @Output() searchTextChange = new EventEmitter<string>();

  onInput(event: Event): void {
    const val = (event.target as HTMLInputElement)?.value ?? '';
    this.searchText = val;
    this.searchTextChange.emit(val);
  }

  clear(event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();
    this.searchText = '';
    this.searchTextChange.emit('');
  }
}
