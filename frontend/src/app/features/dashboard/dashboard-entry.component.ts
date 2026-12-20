import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { DashboardComponent } from './dashboard.component';
import { OrnamentsDashboardComponent } from '../ornaments/ornaments-dashboard.component';

@Component({
  selector: 'app-dashboard-entry',
  standalone: true,
  imports: [DashboardComponent, OrnamentsDashboardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (authService.isPureOrnamentsTenant()) {
      <app-ornaments-dashboard />
    } @else {
      <app-dashboard />
    }
  `
})
export class DashboardEntryComponent {
  readonly authService = inject(AuthService);
}
