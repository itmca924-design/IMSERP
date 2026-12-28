import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { Component, OnInit, AfterViewInit, OnDestroy, signal, effect, ViewChild, ElementRef, inject, ChangeDetectionStrategy, ChangeDetectorRef, HostListener, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { SecureRouteStateService } from '../core/services/secure-route-state.service';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { MatDialog } from '@angular/material/dialog';
import { UniversalVoiceCopilotDialogComponent } from '../shared/components/universal-voice-copilot-dialog.component';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { HttpClient } from '@angular/common/http';
import { AuthService, BranchInfo } from '../core/services/auth.service';
import { UsersService } from '../core/services/users.service';
import { MenuService, MenuItem } from '../core/services/menu.service';
import { TenantService } from '../core/services/tenant.service';
import { BranchService } from '../core/services/branch.service';
import { IdleTimeoutService } from '../core/services/idle-timeout.service';
import { TranslationService } from '../core/services/translation.service';
import { API_BASE, HolidayDto } from '../features/teachers/teacher.models';
import { FooterComponent } from './footer/footer.component';
import { QuickSettingsDrawerComponent } from './quick-settings-drawer/quick-settings-drawer.component';
import { PresenceService } from '../core/services/presence.service';
import { ChatService } from '../core/services/chat.service';
import { ConfirmDialogService } from '../core/services/confirm-dialog.service';
import { StudentDuesAssistantComponent } from '../shared/components/student-dues-assistant.component';
import { AiErpCopilotService } from '../core/services/ai-erp-copilot.service';
import { SmartBellService } from '../core/services/smart-bell.service';
import { OrnamentsService, OrnamentDashboardDto } from '../core/services/ornaments.service';
import { OrnamentsBriefingDialogComponent } from '../features/ornaments/ornaments-briefing-dialog.component';
import { ExpressGateCheckInDialogComponent } from '../features/front-desk/express-gate-checkin-dialog.component';
import { environment } from '../../environments/environment';

export interface BreadcrumbItem {
  label: string;
  url?: string;
  icon?: string;
}

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatChipsModule,
    MatExpansionModule,
    MatDividerModule,
    MatMenuModule,
    MatTooltipModule,
    MatProgressBarModule,
    StudentDuesAssistantComponent,
    FooterComponent,
    QuickSettingsDrawerComponent
  ],
  template: `
    <mat-sidenav-container class="sidenav-container" [class.rail-mode]="isRailMode() && !isMobile()" [class.mobile-mode]="isMobile()">
      <mat-sidenav
        #drawer
        class="sidenav"
        [class.rail-collapsed]="isRailMode() && !isMobile()"
        [mode]="isMobile() ? 'over' : 'side'"
        [opened]="!isMobile()">
    
        <div class="brand-section" [matTooltip]="(isRailMode() && !isMobile()) ? (currentUser()?.instituteName || 'Institute Management ERP') : ''" matTooltipPosition="right">
          @if (getInstituteLogoUrl() && !logoImgFailed()) {
            <img
              [src]="getInstituteLogoUrl()"
              (error)="logoImgFailed.set(true)"
              class="brand-logo-img"
              alt="Institute Logo">
          }
          @if (!getInstituteLogoUrl() || logoImgFailed()) {
            <div class="brand-fallback-icon">
              <mat-icon>account_balance</mat-icon>
            </div>
          }
          @if (!isRailMode() || isMobile()) {
            <div class="brand-titles">
              <span class="brand-name" [matTooltip]="currentUser()?.instituteName || 'Institute Management ERP'">{{ currentUser()?.instituteName || 'Institute Management ERP' }}</span>
              <span class="brand-sub">{{ getTenantModuleBadge() }}</span>
            </div>
          }
          @if (isMobile()) {
            <button class="close-drawer-btn" (click)="drawer.close()" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          }
        </div>
    
        <nav class="nav-container" aria-label="Primary navigation">
          <!-- Full Expanded Sidebar Menu (Default Desktop & Mobile Drawer) -->
          @if (!isRailMode() || isMobile()) {
            <mat-nav-list class="menu-list">
              <mat-accordion class="menu-accordion" [multi]="false">
                @for (item of menuTree(); track item.id) {
                  @if (item.children && item.children.length > 0) {
                    <mat-expansion-panel
                      class="menu-section-panel mat-elevation-z0"
                      [style.--menu-accent-bg]="getMenuColorTheme(item).bg"
                      [style.--menu-accent-color]="getMenuColorTheme(item).color"
                      [style.--menu-accent-border]="getMenuColorTheme(item).border"
                      [style.--menu-active-bg]="getMenuColorTheme(item).activeBg"
                      [style.--menu-header-active-bg]="getMenuColorTheme(item).headerActiveBg"
                      [style.--menu-header-active-border]="getMenuColorTheme(item).headerActiveBorder"
                      [style.--menu-header-title-color]="getMenuColorTheme(item).headerTitleColor"
                      [expanded]="isParentActive(item)"
                      (opened)="onPanelOpened(item.id)"
                      (closed)="onPanelClosed(item.id)">
                      <mat-expansion-panel-header
                        class="menu-section-header"
                        [matTooltip]="translationService.translate(item.title)"
                        matTooltipPosition="right">
                        <mat-panel-title class="accordion-title">
                          <mat-icon class="menu-item-icon">{{ item.icon || 'category' }}</mat-icon>
                          <span class="module-title">{{ translationService.translate(item.title) }}</span>
                        </mat-panel-title>
                      </mat-expansion-panel-header>
                      <mat-nav-list class="sub-nav-list">
                        @for (sub of item.children; track sub.id) {
                          <a
                            mat-list-item
                            [routerLink]="sub.routeUrl"
                            routerLinkActive="active-link"
                            [matTooltip]="translationService.translate(sub.title)"
                            matTooltipPosition="right"
                            (click)="onNavClick(drawer)">
                            <mat-icon matListItemIcon class="menu-item-icon">{{ sub.icon || 'star' }}</mat-icon>
                            <span matListItemTitle class="menu-label submenu-label">{{ translationService.translate(sub.title) }}</span>
                          </a>
                        }
                      </mat-nav-list>
                    </mat-expansion-panel>
                  }
                  @if (!item.children || item.children.length === 0) {
                    <a
                      mat-list-item
                      class="menu-standalone-link"
                      [style.--menu-accent-bg]="getMenuColorTheme(item).bg"
                      [style.--menu-accent-color]="getMenuColorTheme(item).color"
                      [style.--menu-accent-border]="getMenuColorTheme(item).border"
                      [style.--menu-active-bg]="getMenuColorTheme(item).activeBg"
                      [style.--menu-header-active-bg]="getMenuColorTheme(item).headerActiveBg"
                      [style.--menu-header-active-border]="getMenuColorTheme(item).headerActiveBorder"
                      [style.--menu-header-title-color]="getMenuColorTheme(item).headerTitleColor"
                      [routerLink]="item.routeUrl"
                      routerLinkActive="active-link"
                      [routerLinkActiveOptions]="{ exact: item.routeUrl === '/' || item.routeUrl === '/dashboard' }"
                      [matTooltip]="translationService.translate(item.title)"
                      matTooltipPosition="right"
                      (click)="onNavClick(drawer)">
                      <div class="standalone-item-content">
                        <mat-icon class="menu-item-icon">{{ item.icon || 'space_dashboard' }}</mat-icon>
                        <span class="menu-label">{{ translationService.translate(item.title) }}</span>
                      </div>
                    </a>
                  }
                }
              </mat-accordion>
            </mat-nav-list>
          }
    
          <!-- Smart Compact Rail Menu (When Collapsed on Desktop) -->
          @if (isRailMode() && !isMobile()) {
            <mat-nav-list class="rail-nav-list">
              @for (item of menuTree(); track item.id) {
                @if (!item.children || item.children.length === 0) {
                  <a
                    mat-icon-button
                    class="rail-nav-btn"
                    [style.--menu-accent-bg]="getMenuColorTheme(item).bg"
                    [style.--menu-accent-color]="getMenuColorTheme(item).color"
                    [style.--menu-accent-border]="getMenuColorTheme(item).border"
                    [style.--menu-active-bg]="getMenuColorTheme(item).activeBg"
                    [routerLink]="item.routeUrl"
                    routerLinkActive="rail-active"
                    [routerLinkActiveOptions]="{ exact: item.routeUrl === '/' || item.routeUrl === '/dashboard' }"
                    [matTooltip]="translationService.translate(item.title)"
                    matTooltipPosition="right">
                    <div class="rail-icon-box">
                      <mat-icon>{{ item.icon || 'space_dashboard' }}</mat-icon>
                    </div>
                  </a>
                }
                @if (item.children && item.children.length > 0) {
                  <button
                    type="button"
                    class="rail-nav-btn"
                    [style.--menu-accent-bg]="getMenuColorTheme(item).bg"
                    [style.--menu-accent-color]="getMenuColorTheme(item).color"
                    [style.--menu-accent-border]="getMenuColorTheme(item).border"
                    [style.--menu-active-bg]="getMenuColorTheme(item).activeBg"
                    [class.rail-active]="isParentActive(item)"
                    [matMenuTriggerFor]="railSubMenu"
                    [matTooltip]="translationService.translate(item.title)"
                    matTooltipPosition="right" mat-icon-button>
                    <div class="rail-icon-box">
                      <mat-icon>{{ item.icon || 'category' }}</mat-icon>
                    </div>
                  </button>
                  <mat-menu #railSubMenu="matMenu" xPosition="after" yPosition="below" [overlapTrigger]="false">
                    @for (sub of item.children; track sub.id) {
                      <a
                        mat-menu-item
                        [routerLink]="sub.routeUrl"
                        routerLinkActive="active-rail-sub">
                        <mat-icon>{{ sub.icon || 'star' }}</mat-icon>
                        <span>{{ translationService.translate(sub.title) }}</span>
                      </a>
                    }
                  </mat-menu>
                }
              }
            </mat-nav-list>
          }
        </nav>
    
        <!-- Expanded Mode Holiday Calendar -->
        @if (!isRailMode() || isMobile()) {
          <div class="sidebar-calendar" [class.collapsed]="isCalendarCollapsed()">
            <div class="calendar-title-row" (click)="toggleCalendarCollapse($event)">
              <strong><mat-icon>event</mat-icon> Holiday Calendar</strong>
              <div class="calendar-header-actions">
                <span>{{ calendarYear }}</span>
                <button type="button" class="calendar-collapse-btn" [matTooltip]="isCalendarCollapsed() ? 'Expand Holiday Calendar' : 'Collapse Holiday Calendar'" (click)="toggleCalendarCollapse($event)" mat-icon-button>
                  <mat-icon>{{ isCalendarCollapsed() ? 'keyboard_arrow_down' : 'keyboard_arrow_up' }}</mat-icon>
                </button>
              </div>
            </div>
            @if (!isCalendarCollapsed()) {
              <div class="calendar-collapsible-body">
                <div class="calendar-controls">
                  <button type="button" (click)="changeCalendarMonth(-1)" matTooltip="Previous month" mat-icon-button>
                    <mat-icon>chevron_left</mat-icon>
                  </button>
                  <strong>{{ calendarMonths[calendarMonth] }}</strong>
                  <button type="button" (click)="changeCalendarMonth(1)" matTooltip="Next month" mat-icon-button>
                    <mat-icon>chevron_right</mat-icon>
                  </button>
                </div>
                <div class="calendar-weekdays">
                  @for (day of calendarWeekdays; track day) {
                    <span>{{ day }}</span>
                  }
                </div>
                <div class="calendar-grid">
                  @for (blank of calendarLeadingBlanks; track blank) {
                    <span></span>
                  }
                  @for (day of calendarDays; track day) {
                    <button
                      type="button"
                      class="calendar-day"
                      [class.today]="day.isToday"
                      [class.saturday]="day.isSaturday"
                      [class.sunday]="day.isSunday"
                      [class.holiday]="day.holiday"
                      [matTooltip]="getCalendarDayTooltip(day)"
                      matTooltipPosition="right">
                      {{ day.day }}
                    </button>
                  }
                </div>
                <div class="calendar-legend">
                  <span><i class="holiday-dot"></i> Holiday</span>
                  <span><i class="sunday-dot"></i> Sun</span>
                  <span><i class="saturday-dot"></i> Sat</span>
                </div>
              </div>
            }
          </div>
        }
    
        <!-- Rail Mode Compact Footer Actions (Holiday Calendar Flyout, Install App, Developer Team) -->
        @if (isRailMode() && !isMobile()) {
          <div class="rail-footer-actions">
            <button type="button"
              class="rail-footer-btn calendar-rail-btn"
              [matMenuTriggerFor]="railCalendarFlyout"
              [matTooltip]="'Holiday Calendar (' + calendarMonths[calendarMonth] + ' ' + calendarYear + ')'"
              matTooltipPosition="right" mat-icon-button>
              <mat-icon>event</mat-icon>
            </button>
            <mat-menu #railCalendarFlyout="matMenu" class="rail-calendar-flyout-menu" xPosition="after" yPosition="above" [overlapTrigger]="false">
              <div class="rail-calendar-flyout-card" (click)="$event.stopPropagation()">
                <div class="rail-cal-header">
                  <div class="cal-title">
                    <mat-icon>event</mat-icon>
                    <strong>Holiday Calendar ({{ calendarYear }})</strong>
                  </div>
                  <a routerLink="/holidays" class="cal-open-link" matTooltip="Open Holiday Master">View All</a>
                </div>
                <div class="sidebar-calendar rail-embedded-calendar">
                  <div class="calendar-controls">
                    <button type="button" (click)="changeCalendarMonth(-1)" matTooltip="Previous month" mat-icon-button>
                      <mat-icon>chevron_left</mat-icon>
                    </button>
                    <strong>{{ calendarMonths[calendarMonth] }}</strong>
                    <button type="button" (click)="changeCalendarMonth(1)" matTooltip="Next month" mat-icon-button>
                      <mat-icon>chevron_right</mat-icon>
                    </button>
                  </div>
                  <div class="calendar-weekdays">
                    @for (day of calendarWeekdays; track day) {
                      <span>{{ day }}</span>
                    }
                  </div>
                  <div class="calendar-grid">
                    @for (blank of calendarLeadingBlanks; track blank) {
                      <span></span>
                    }
                    @for (day of calendarDays; track day) {
                      <button
                        type="button"
                        class="calendar-day"
                        [class.today]="day.isToday"
                        [class.saturday]="day.isSaturday"
                        [class.sunday]="day.isSunday"
                        [class.holiday]="day.holiday"
                        [matTooltip]="getCalendarDayTooltip(day)"
                        matTooltipPosition="right">
                        {{ day.day }}
                      </button>
                    }
                  </div>
                  <div class="calendar-legend">
                    <span><i class="holiday-dot"></i> Holiday</span>
                    <span><i class="sunday-dot"></i> Sun</span>
                    <span><i class="saturday-dot"></i> Sat</span>
                  </div>
                </div>
              </div>
            </mat-menu>
            <button type="button"
              class="rail-footer-btn pwa-rail-btn"
              (click)="installPwa()"
              [matTooltip]="isAppInstalled() ? 'App Installed' : 'Install ERP App'"
              matTooltipPosition="right" mat-icon-button>
              <mat-icon>install_mobile</mat-icon>
            </button>
            <a class="rail-footer-btn dev-rail-btn"
              routerLink="/developer"
              routerLinkActive="rail-active"
              matTooltip="Developer Team • Architecture & Support"
              matTooltipPosition="right">
              <mat-icon>engineering</mat-icon>
            </a>
          </div>
        }
    
        <!-- Sidebar PWA Install App Action (Expanded Mode) -->
        @if (!isRailMode() || isMobile()) {
          <div class="sidebar-pwa-strip">
            <button class="sidebar-pwa-btn" (click)="installPwa()" matButton="filled">
              <mat-icon>install_mobile</mat-icon>
              <div class="pwa-text-wrap">
                <strong>{{ isAppInstalled() ? 'App Installed' : 'Install ERP App' }}</strong>
                <small>{{ isAppInstalled() ? 'Running as standalone app' : 'Add to Home Screen / Desktop' }}</small>
              </div>
            </button>
          </div>
        }
    
        <!-- Sidebar Developer Team Action (Expanded Mode) -->
        @if (!isRailMode() || isMobile()) {
          <div class="sidebar-pwa-strip sidebar-dev-strip">
            <button class="sidebar-pwa-btn sidebar-dev-btn" routerLink="/developer" (click)="onNavClick(drawer)" matButton="filled">
              <mat-icon class="dev-icon">engineering</mat-icon>
              <div class="pwa-text-wrap">
                <strong class="dev-title">Developer Team</strong>
                <small class="dev-sub">Architecture &amp; Support</small>
              </div>
            </button>
          </div>
        }

        <!-- Bottom Safe Area Spacer on Mobile / iPhone -->
        @if (isMobile()) {
          <div class="sidebar-bottom-safe-spacer"></div>
        }
      </mat-sidenav>

      <mat-sidenav
        #assistantDrawer
        class="assistant-drawer"
        position="end"
        mode="over">
        <app-student-dues-assistant (closeRequested)="assistantDrawer.close()"></app-student-dues-assistant>
      </mat-sidenav>
    
      <mat-sidenav-content>
        <mat-toolbar class="header-toolbar">
          <button type="button"
            (click)="onToggleSidebar(drawer)"
            class="menu-toggle-btn"
            [class.rail-toggled]="isRailMode() && !isMobile()"
            [matTooltip]="isMobile() ? 'Toggle Navigation Drawer' : (isRailMode() ? 'Expand Full Sidebar' : 'Collapse to Smart Rail Menu')"
            aria-label="Toggle navigation" mat-icon-button>
            <mat-icon>menu</mat-icon>
          </button>
    
          <div class="header-tools">
            <!-- PWA Network State Indicator (When Offline) -->
            @if (!isOnline()) {
              <div class="offline-pill" matTooltip="Working offline. Local pages cached.">
                <mat-icon>cloud_off</mat-icon>
                <span>Offline</span>
              </div>
            }
    
            <div class="header-search" [class.open]="headerSearchFocused" (click)="openAndFocusSearch()">
              <mat-icon class="search-icon" (click)="toggleSearch($event)">search</mat-icon>
              <input #headerSearchInput type="text" placeholder="Search pages..." [value]="headerSearch" (input)="onHeaderSearch($event)" (focus)="onSearchFocus()" (blur)="closeHeaderSearch()" aria-label="Search pages">
              @if (headerSearchFocused) {
                <button type="button" class="search-clear-btn" (mousedown)="$event.preventDefault()" (click)="closeHeaderSearchImmediate($event)" aria-label="Closesearch" mat-icon-button>
                  <mat-icon>close</mat-icon>
                </button>
              }
              @if (headerSearchFocused && headerSearchResults.length > 0) {
                <div class="search-results" (click)="$event.stopPropagation()">
                  @for (result of headerSearchResults; track result.route) {
                    <a [routerLink]="result.route" (mousedown)="$event.preventDefault()" (click)="onSearchResultClick($event)">
                      <mat-icon>{{ result.icon }}</mat-icon><span>{{ translationService.translate(result.title) }}</span>
                    </a>
                  }
                </div>
              }
            </div>
    
            <!-- Real-time Multi-tenant Branch-wise Active Users Live Button -->
            <button [matMenuTriggerFor]="activeUsersMenu" class="active-users-pill-btn" [matTooltip]="presenceService.activeUsersCount() + ' user(s) currently active in ' + getCurrentBranchLabel()" aria-label="Active Users" matButton="filled">
              <span class="active-pulse-dot"></span>
              <mat-icon class="active-icon">group</mat-icon>
              <span class="active-count">{{ presenceService.activeUsersCount() }}</span>
              <span class="active-text">&nbsp;Online</span>
            </button>
            <mat-menu #activeUsersMenu="matMenu" xPosition="before" class="active-users-menu-panel">
              <div class="active-menu-header">
                <div class="title-row">
                  <span class="live-dot"></span>
                  <strong>Active Sessions ({{ presenceService.activeUsersCount() }})</strong>
                </div>
                <span class="branch-tag">{{ getCurrentBranchCode() }}</span>
              </div>
              <div class="active-menu-branch-scope">
                <mat-icon>storefront</mat-icon>
                <span>{{ getCurrentBranchLabel() }}</span>
              </div>
              <mat-divider></mat-divider>
              <div class="active-users-scroll-container">
                @for (u of presenceService.activeUsers(); track u.userId) {
                  <div class="active-user-item-row">
                    <div class="user-avatar-circle">{{ getInitials(u.fullName) }}</div>
                    <div class="user-details">
                      <div class="name-line">
                        <span class="user-name">{{ u.fullName }}</span>
                        @if (u.userId === currentUser()?.userId) {
                          <span class="self-badge">You</span>
                        }
                      </div>
                      <div class="sub-line">
                        <span class="role-pill">{{ u.role }}</span>
                        @if (u.branchName) {
                          <span class="branch-info">&bull; {{ u.branchName }}</span>
                        }
                      </div>
                    </div>
                    <span class="live-badge"><span class="dot"></span> Live</span>
                  </div>
                }
                @if (presenceService.activeUsers().length === 0) {
                  <div class="no-other-users">
                    <mat-icon>person</mat-icon>
                    <span>1 active user online (You)</span>
                  </div>
                }
              </div>
            </mat-menu>
    
            @if (authService.hasSchoolModule() || authService.hasCoachingModule()) {
              <button routerLink="/chat" class="header-tool-button" matTooltip="Campus & Class Chat" aria-label="Campus & Class Chat" mat-icon-button>
                <mat-icon>forum</mat-icon>
                @if (chatService.totalUnreadCount() > 0) {
                  <span class="chat-unread-badge">
                    {{ chatService.totalUnreadCount() > 99 ? '99+' : chatService.totalUnreadCount() }}
                  </span>
                }
              </button>
            }
    
            <button [matMenuTriggerFor]="notificationMenu" class="header-tool-button" matTooltip="Notifications" aria-label="Notifications" mat-icon-button>
              <mat-icon>notifications_none</mat-icon><span class="notification-dot"></span>
            </button>
            <mat-menu #notificationMenu="matMenu" xPosition="before">
              <div class="menu-section-title">Notifications</div>
              <div class="notification-active-users-card" [matMenuTriggerFor]="activeUsersMenu">
                <div class="pulse-indicator"></div>
                <div class="text-content">
                  <strong>{{ presenceService.activeUsersCount() }} Active Users in Branch</strong>
                  <small>{{ getCurrentBranchLabel() }}</small>
                </div>
                <mat-icon class="chevron">chevron_right</mat-icon>
              </div>
              <mat-divider></mat-divider>
              @if (isRoutePermitted('/fees') && isUpcomingBillingWindowActive()) {
                <button mat-menu-item routerLink="/fees">
                  <mat-icon style="color: #2563eb;">calendar_month</mat-icon>
                  <span>Upcoming Fee Invoicing Alert ({{ getUpcomingBillingCycleLabel() }})</span>
                </button>
              }
              <button mat-menu-item routerLink="/holidays"><mat-icon color="primary">event</mat-icon><span>View Holidays</span></button>
              @if (isRoutePermitted('/fees')) {
                <button mat-menu-item routerLink="/fees"><mat-icon color="warn">payments</mat-icon><span>Review Overdue Fees</span></button>
              }
              @if (isRoutePermitted('/attendance/reports')) {
                <button mat-menu-item routerLink="/attendance/reports"><mat-icon color="accent">summarize</mat-icon><span>Open Attendance Reports</span></button>
              }
              @if (isRoutePermitted('/attendance/ai-scanner')) {
                <button mat-menu-item routerLink="/attendance/ai-scanner"><mat-icon color="primary">camera_indoor</mat-icon><span>AI Face Attendance Scanner</span></button>
              }
              @if (isRoutePermitted('/school/notices')) {
                <button mat-menu-item routerLink="/school/notices"><mat-icon color="primary">campaign</mat-icon><span>School Notices</span></button>
              }
            </mat-menu>

            @if (authService.hasSchoolModule() || authService.hasCoachingModule()) {
              <button type="button" class="header-copilot-pill" (click)="openUniversalVoiceCopilot()" matTooltip="Ask Universal AI Voice Copilot (Alt+V)" aria-label="Ask AI Copilot">
                <span class="pulsing-mic-dot"></span>
                <mat-icon>mic</mat-icon>
                <span class="copilot-pill-label">AI Copilot</span>
              </button>
            }

            @if (isRoutePermitted('/fees') || isRoutePermitted('/finance/fee-recovery-agent')) {
              <button type="button" class="header-tool-button" (click)="openDuesAssistant()" matTooltip="Ask about student dues" aria-label="Ask about student dues" mat-icon-button>
                <mat-icon>psychology</mat-icon>
              </button>
            }

            @if (isRoutePermitted('/front-desk/visitors') || isRoutePermitted('/students')) {
              <button type="button" class="header-tool-button" (click)="openExpressGateCheckIn()" matTooltip="10-Sec Express Parent Gate Check-In & Check-Out" aria-label="Express Gate Check-In" mat-icon-button>
                <mat-icon>how_to_reg</mat-icon>
              </button>
            }

            <!-- 🔔 Smart Bell Live Tracker Widget (School / Coaching / Hybrid) -->
            @if (!authService.isPureOrnamentsTenant() && smartBell.settings().isEnabled) {
              <button [matMenuTriggerFor]="bellStatusMenu"
                class="header-bell-widget"
                [class.bell-live]="smartBell.currentSlot() || smartBell.isAssemblyLive()"
                [class.bell-emergency]="smartBell.isEmergencyActive()"
                matTooltip="Smart Campus Bell & Routine Status">
                <mat-icon class="bell-widget-icon" [class.bell-ringing]="smartBell.isPlayingAudio() || smartBell.isSpeaking()">
                  {{ smartBell.isEmergencyActive() ? 'warning' : (smartBell.isAssemblyLive() ? 'wb_sunny' : (smartBell.currentSlot() ? 'notifications_active' : 'notifications')) }}
                </mat-icon>
                <span class="bell-widget-text">
                  @if (smartBell.isEmergencyActive()) {
                    🚨 EMERGENCY ALARM
                  } @else if (smartBell.isAssemblyLive()) {
                    🌅 Assembly ({{ smartBell.assemblyCountdownSeconds() }}s)
                  } @else if (smartBell.isAssemblyUpcoming()) {
                    🌅 Assembly in {{ smartBell.assemblyCountdownSeconds() }}s
                  } @else if (smartBell.currentSlot()) {
                    {{ smartBell.currentSlot()?.name }} ({{ smartBell.remainingMinutesFormatted() }})
                  } @else {
                    Bell Standby
                  }
                </span>
              </button>

              <mat-menu #bellStatusMenu="matMenu" xPosition="before" class="bell-status-dropdown-panel">
                <div class="bell-dropdown-header" (click)="$event.stopPropagation()">
                  <div class="bd-title-row">
                    <mat-icon color="primary">notifications_active</mat-icon>
                    <strong>Smart Campus Bell Live Status</strong>
                  </div>
                  <div class="bd-current-desc">
                    @if (smartBell.isEmergencyActive()) {
                      <span class="text-danger font-bold">Campus Emergency Siren Active!</span>
                    } @else if (smartBell.isAssemblyLive()) {
                      <span>Morning Assembly in progress ({{ smartBell.assemblyCountdownSeconds() }}s remaining).</span>
                    } @else if (smartBell.currentSlot()) {
                      <span>Running: <strong>{{ smartBell.currentSlot()?.name }}</strong> (Ends in {{ smartBell.remainingMinutesFormatted() }})</span>
                    } @else {
                      <span>Timetable Standby. Next Bell tracks automatically.</span>
                    }
                  </div>
                </div>
                <mat-divider></mat-divider>
                <button mat-menu-item (click)="smartBell.triggerManualBell(3)">
                  <mat-icon style="color: #2563eb;">notifications</mat-icon>
                  <span>Ring Instant Bell Now (3 sec)</span>
                </button>
                @if (smartBell.isEmergencyActive()) {
                  <button mat-menu-item (click)="smartBell.stopEmergencySiren()" style="color: #dc2626;">
                    <mat-icon color="warn">stop_circle</mat-icon>
                    <strong>Stop Emergency Siren</strong>
                  </button>
                }
                <mat-divider></mat-divider>
                <button mat-menu-item routerLink="/school/period-settings">
                  <mat-icon>settings</mat-icon>
                  <span>Configure Periods &amp; Morning Assembly</span>
                </button>
              </mat-menu>
            }

            <!-- 🔔 Ornaments Customer Dues & Vault Alert Bell (Pure Ornaments ERP) -->
            @if (authService.isPureOrnamentsTenant() && (isRoutePermitted('/ornaments/dashboard') || isRoutePermitted('/ornaments/ledger'))) {
              <button [matMenuTriggerFor]="ornamentsDuesMenu"
                (click)="loadOrnamentsAlerts()"
                class="header-bell-widget"
                [class.bell-emergency]="ornamentsDueCustomers().length > 0"
                [class.bell-live]="ornamentsDueCustomers().length === 0"
                [matTooltip]="ornamentsDueCustomers().length > 0 ? (ornamentsDueCustomers().length + ' Customers with Pending Dues') : 'Showroom Customer Dues & Vault Clear'">
                <mat-icon class="bell-widget-icon" [class.bell-ringing]="ornamentsDueCustomers().length > 0">
                  {{ ornamentsDueCustomers().length > 0 ? 'notifications_active' : 'notifications' }}
                </mat-icon>
                <span class="bell-widget-text">
                  @if (ornamentsDueCustomers().length > 0) {
                    {{ ornamentsDueCustomers().length }} {{ ornamentsDueCustomers().length === 1 ? 'Due Alert' : 'Dues Alert' }}
                  } @else {
                    No Customer Dues
                  }
                </span>
              </button>

              <mat-menu #ornamentsDuesMenu="matMenu" xPosition="before" class="bell-status-dropdown-panel">
                <div class="bell-dropdown-header" (click)="$event.stopPropagation()">
                  <div class="bd-title-row">
                    <mat-icon color="primary">account_balance_wallet</mat-icon>
                    <strong>Customer Dues &amp; Vault Alerts</strong>
                  </div>
                  <div class="bd-current-desc">
                    Receivable: <strong>{{ formatOrnamentsRupees(ornamentsAlerts()?.totalCustomerReceivable) }} Dr</strong>
                    • Low Stock: <strong>{{ ornamentsAlerts()?.lowStockItemsCount || 0 }}</strong>
                  </div>
                </div>
                <mat-divider></mat-divider>
                @if (ornamentsDueCustomers().length > 0) {
                  <div class="orn-due-scroll">
                    @for (party of ornamentsDueCustomers(); track party.id) {
                      <button mat-menu-item (click)="openOrnamentDuePartyLedger(party.id)" class="orn-due-item">
                        <mat-icon style="color: #dc2626;">person</mat-icon>
                        <div class="orn-due-meta">
                          <strong>{{ party.fullName }}</strong>
                          <span>{{ party.mobile }} • <b class="orn-due-amt">{{ formatOrnamentsRupees(party.currentBalance) }} Dr</b></span>
                        </div>
                      </button>
                    }
                  </div>
                } @else {
                  <div class="orn-due-empty" (click)="$event.stopPropagation()">
                    All customer receivables are settled in this branch scope.
                  </div>
                }
                <mat-divider></mat-divider>
                @if (isRoutePermitted('/ornaments/ledger')) {
                  <button mat-menu-item routerLink="/ornaments/ledger">
                    <mat-icon style="color: #2563eb;">menu_book</mat-icon>
                    <span>Open Party Ledger &amp; Vouchers</span>
                  </button>
                }
                @if (isRoutePermitted('/ornaments/stock')) {
                  <button mat-menu-item routerLink="/ornaments/stock">
                    <mat-icon style="color: #d97706;">inventory_2</mat-icon>
                    <span>Vault Stock Alerts ({{ ornamentsAlerts()?.lowStockItemsCount || 0 }})</span>
                  </button>
                }
              </mat-menu>
            }

            <!-- 📢 Principal AI Morning Briefing Desk Header Icon (School / Coaching) -->
            @if (!authService.isPureOrnamentsTenant() && !authService.isStudentOrParent() && !authService.isTeacher()) {
              <button type="button"
                class="header-tool-button"
                routerLink="/dashboard/briefing"
                matTooltip="Principal AI Morning Briefing Desk"
                aria-label="Principal AI Morning Briefing Desk"
                mat-icon-button>
                <mat-icon>campaign</mat-icon>
              </button>
            }

            <!-- 📢 Ornaments Executive Dues & Bullion Briefing Desk (Pure Ornaments ERP) -->
            @if (authService.isPureOrnamentsTenant() && (isRoutePermitted('/ornaments/dashboard') || isRoutePermitted('/ornaments/ledger'))) {
              <button type="button"
                class="header-tool-button"
                (click)="openOrnamentsBriefingModal()"
                matTooltip="Showroom Customer Dues &amp; Live Briefing"
                aria-label="Showroom Customer Dues and Live Briefing"
                mat-icon-button>
                <mat-icon>campaign</mat-icon>
              </button>
            }
          </div>
          <span class="spacer"></span>

          <!-- Live IST Swiss Analog Watch (Desktop) -->
          <div
            class="header-analog-clock"
            [matTooltip]="istClockTooltip()"
            matTooltipPosition="below"
            aria-label="Live Indian Standard Time Analog Watch">
            <svg viewBox="0 0 100 100" class="analog-clock-svg">
              <circle cx="50" cy="50" r="46" fill="#ffffff" stroke="#cbd5e1" stroke-width="3.5" />
              <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" stroke-width="0.9" />
              @for (deg of clockHourTicks; track deg) {
                <line
                  x1="50"
                  [attr.y1]="deg % 90 === 0 ? 11 : 12.5"
                  x2="50"
                  [attr.y2]="deg % 90 === 0 ? 19 : 17"
                  [attr.stroke]="deg % 90 === 0 ? '#0f172a' : '#64748b'"
                  [attr.stroke-width]="deg % 90 === 0 ? 3.4 : 2"
                  stroke-linecap="round"
                  [attr.transform]="'rotate(' + deg + ' 50 50)'" />
              }
              <line
                x1="50" y1="53" x2="50" y2="27"
                stroke="#0f172a" stroke-width="4.4" stroke-linecap="round"
                [attr.transform]="'rotate(' + clockHourAngle() + ' 50 50)'" />
              <line
                x1="50" y1="54" x2="50" y2="19"
                stroke="#1e293b" stroke-width="3" stroke-linecap="round"
                [attr.transform]="'rotate(' + clockMinuteAngle() + ' 50 50)'" />
              <line
                x1="50" y1="59" x2="50" y2="15"
                stroke="#ef4444" stroke-width="1.8" stroke-linecap="round"
                [attr.transform]="'rotate(' + clockSecondAngle() + ' 50 50)'" />
              <circle cx="50" cy="50" r="4" fill="#ef4444" stroke="#ffffff" stroke-width="1.2" />
            </svg>
          </div>

          <!-- Branch Switcher Dropdown Button (Only for Admins) -->
          @if ((branches.length > 0 || isSuperAdmin) && canSwitchBranches) {
            <button [matMenuTriggerFor]="branchMenu" class="branch-selector-button" [matTooltip]="'Branch: ' + getCurrentBranchLabel()" matButton="filled">
              <span class="branch-btn-content">
                <mat-icon class="branch-btn-icon">storefront</mat-icon>
                <span class="branch-name-full">{{ getCurrentBranchLabel() }}</span>
                <span class="branch-name-short">{{ getCurrentBranchCode() }}</span>
                <mat-icon class="dropdown-chevron">expand_more</mat-icon>
              </span>
            </button>
          }
    
          <!-- Branch Locked Badge for Staff / Teachers -->
          @if (branches.length > 0 && !canSwitchBranches) {
            <div class="branch-locked-badge" [matTooltip]="'Assigned Branch: ' + getCurrentBranchLabel()">
              <mat-icon class="branch-btn-icon">storefront</mat-icon>
              <span class="branch-name-full">{{ getCurrentBranchLabel() }}</span>
              <span class="branch-name-short">{{ getCurrentBranchCode() }}</span>
              <mat-icon class="lock-icon">lock</mat-icon>
            </div>
          }
    
          <mat-menu #branchMenu="matMenu" xPosition="before" class="branch-dropdown-panel">
            <div class="menu-section-title">Active Branch Scope</div>
            <button mat-menu-item (click)="onSelectBranch(null)" [class.active-branch-item]="!selectedBranchId()">
              <mat-icon [color]="!selectedBranchId() ? 'primary' : ''">corporate_fare</mat-icon>
              <span class="branch-item-text">{{ isSuperAdmin ? 'All Campuses Consolidated (Global Platform Scope)' : 'All Branches / Head Office' }}</span>
              @if (!selectedBranchId()) {
                <mat-icon class="branch-check-icon">check</mat-icon>
              }
            </button>
            <mat-divider></mat-divider>
            @for (b of branches; track b.id) {
              <button mat-menu-item (click)="onSelectBranch(b)" [class.active-branch-item]="selectedBranchId() === b.id">
                <mat-icon [color]="selectedBranchId() === b.id ? 'primary' : ''">store</mat-icon>
                <span class="branch-item-text">{{ b.name }} ({{ b.code }})</span>
                @if (selectedBranchId() === b.id) {
                  <mat-icon class="branch-check-icon">check</mat-icon>
                }
              </button>
            }
          </mat-menu>
    
          <!-- User Account Menu Trigger Button -->
          <button [matMenuTriggerFor]="accountMenu" class="account-btn" matTooltip="My Profile &amp; Settings" mat-icon-button>
            @if (getUserPhoto() && !userAvatarFailed()) {
              <div class="header-avatar-circle">
                <img [src]="getPhotoUrl(getUserPhoto())" [alt]="$safeNavigationMigration(currentUser()?.fullName)" class="header-avatar-img" (error)="onUserAvatarError()" />
              </div>
            }
            @if ((!getUserPhoto() || userAvatarFailed()) && currentUser()?.fullName) {
              <div class="header-avatar-circle header-avatar-initials">
                <span>{{ getUserInitials() }}</span>
              </div>
            }
            @if ((!getUserPhoto() || userAvatarFailed()) && !currentUser()?.fullName) {
              <mat-icon class="account-icon">account_circle</mat-icon>
            }
          </button>
    
          <!-- Account Dropdown Menu -->
          <mat-menu #accountMenu="matMenu" xPosition="before" class="account-dropdown-panel">
            <div class="account-menu-header" (click)="$event.stopPropagation()">
              <div class="user-avatar-circle">
                @if (getUserPhoto() && !userAvatarFailed()) {
                  <img [src]="getPhotoUrl(getUserPhoto())" [alt]="$safeNavigationMigration(currentUser()?.fullName)" class="menu-avatar-img" (error)="onUserAvatarError()" />
                }
                @if ((!getUserPhoto() || userAvatarFailed()) && currentUser()?.fullName) {
                  <span class="avatar-initials-text">{{ getUserInitials() }}</span>
                }
                @if ((!getUserPhoto() || userAvatarFailed()) && !currentUser()?.fullName) {
                  <mat-icon>person</mat-icon>
                }
              </div>
              <div class="user-info-text">
                <span class="user-name">{{ currentUser()?.fullName || currentUser()?.username || 'Administrator' }}</span>
                <span class="user-role">{{ getUserIdentityLine() }}</span>
                @if (getUserIdentitySubtitle()) {
                  <span class="user-identity-sub">{{ getUserIdentitySubtitle() }}</span>
                }
                @if (getUserPhone()) {
                  <span class="user-phone">
                    <mat-icon>call</mat-icon>
                    <span>{{ getUserPhone() }}</span>
                  </span>
                }
                <span class="user-inst">{{ authService.getInstituteName() }}</span>
              </div>
            </div>
    
            <mat-divider></mat-divider>
    
            <button mat-menu-item routerLink="/users">
              <mat-icon color="primary">manage_accounts</mat-icon>
              <span>User Profile &amp; Staff</span>
            </button>
    
            <button mat-menu-item routerLink="/developer">
              <mat-icon style="color: #2563eb;">engineering</mat-icon>
              <span>Developer Team &amp; Support</span>
            </button>
    
            <mat-divider></mat-divider>
    
            <button mat-menu-item (click)="logout()" class="logout-item">
              <mat-icon color="warn">logout</mat-icon>
              <span class="text-warn">Logout</span>
            </button>
          </mat-menu>
        </mat-toolbar>
    
        <main class="main-content" #mainContentEl (scroll)="scheduleScrollDockCheck()">
          <!-- Dynamic Enterprise Breadcrumb Strip -->
          @if (breadcrumbs().length > 0) {
            <nav class="enterprise-breadcrumb-bar" aria-label="Breadcrumb">
              <ol class="breadcrumb-list">
                @for (b of breadcrumbs(); track b.url || b.label; let isLast = $last) {
                  <li class="breadcrumb-item">
                    @if (!isLast && b.url) {
                      <a [routerLink]="b.url" class="breadcrumb-link" [title]="translationService.translate(b.label)">
                        @if (b.icon) {
                          <mat-icon class="bc-icon">{{ b.icon }}</mat-icon>
                        }
                        <span>{{ translationService.translate(b.label) }}</span>
                      </a>
                    }
                    @if (!isLast && !b.url) {
                      <span (click)="onParentCategoryClick(b)" class="breadcrumb-link parent-category" [title]="translationService.translate(b.label)">
                        @if (b.icon) {
                          <mat-icon class="bc-icon">{{ b.icon }}</mat-icon>
                        }
                        <span>{{ translationService.translate(b.label) }}</span>
                      </span>
                    }
                    @if (isLast) {
                      <span class="breadcrumb-current" aria-current="page">
                        @if (b.icon) {
                          <mat-icon class="bc-icon">{{ b.icon }}</mat-icon>
                        }
                        <span>{{ translationService.translate(b.label) }}</span>
                      </span>
                    }
                    @if (!isLast) {
                      <mat-icon class="breadcrumb-separator">chevron_right</mat-icon>
                    }
                  </li>
                }
              </ol>

              <!-- Right side of breadcrumb line: Smart AI Copilot Toggle Button -->
              @if (isDashboardRoute()) {
                <div class="breadcrumb-actions">
                  <button type="button" 
                    class="breadcrumb-ai-toggle-btn" 
                    [class.active]="copilotService.isExecutiveCopilotVisible()"
                    (click)="copilotService.toggleExecutiveCopilot()" 
                    [matTooltip]="copilotService.isExecutiveCopilotVisible() ? 'Hide Executive AI Voice Copilot' : 'Open Executive Director AI Voice Copilot'">
                    <mat-icon class="ai-spark-icon">{{ copilotService.isExecutiveCopilotVisible() ? 'visibility_off' : 'psychology' }}</mat-icon>
                    <span>{{ copilotService.isExecutiveCopilotVisible() ? 'Hide AI Copilot' : '✨ Executive AI Copilot' }}</span>
                    @if (!copilotService.isExecutiveCopilotVisible()) {
                      <span class="ai-chip-pill">Voice</span>
                    }
                  </button>
                </div>
              }
            </nav>
          }
    
          @if (menuReady()) {
            <router-outlet></router-outlet>
          } @else {
            <div class="erp-sync-gate">
              <mat-progress-bar mode="indeterminate"></mat-progress-bar>
            </div>
          }
        </main>
    
        <!-- Global ERP Footer Component -->
        <app-footer></app-footer>

        <!-- Global Animated Quick Scroll Up / Down Dock (Every Scrollable ERP Page) -->
        @if (shouldShowGlobalScrollDock()) {
          <div class="scroll-fab-dock global-scroll-dock" aria-label="Quick page scroll controls">
            <button
              type="button"
              class="scroll-fab-btn up-btn"
              [class.active-dir]="canScrollUp()"
              (click)="scrollMainToTop()"
              matTooltip="Scroll Up to Top">
              <mat-icon>keyboard_double_arrow_up</mat-icon>
            </button>
            <span class="scroll-fab-divider"></span>
            <button
              type="button"
              class="scroll-fab-btn down-btn"
              [class.active-dir]="canScrollDown()"
              (click)="scrollMainToBottom()"
              matTooltip="Scroll Down to Bottom">
              <mat-icon>keyboard_double_arrow_down</mat-icon>
            </button>
          </div>
        }
      </mat-sidenav-content>
    </mat-sidenav-container>
    
    <!-- Floating Settings Gear & Quick Settings Drawer -->
    <app-quick-settings-drawer></app-quick-settings-drawer>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .sidenav-container {
      height: 100vh;
      height: 100dvh;

      &:not(.mobile-mode) {
        ::ng-deep > .mat-drawer-content.mat-sidenav-content {
          margin-left: 320px !important;
          transition: margin-left 0.24s cubic-bezier(0.4, 0, 0.2, 1) !important;
        }
      }

      &.rail-mode:not(.mobile-mode) {
        ::ng-deep > .mat-drawer-content.mat-sidenav-content {
          margin-left: 72px !important;
        }
      }
    }
    .assistant-drawer {
      width: min(460px, 100vw) !important;
      max-width: 100vw !important;
      background: #ffffff !important;
      border-radius: 16px 0 0 16px !important;
      box-shadow: -12px 0 32px rgba(15, 23, 42, 0.16);

      ::ng-deep .mat-drawer-inner-container {
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
    }

    @media (max-width: 640px) {
      .assistant-drawer {
        width: 100vw !important;
        border-radius: 0 !important;
      }
    }

    .sidenav {
      width: 320px !important;
      max-width: 85vw !important;
      height: 100% !important;
      height: 100dvh !important;
      max-height: 100dvh !important;
      background-color: #ffffff !important;
      border-right: 1px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      box-shadow: 2px 0 16px rgba(15, 23, 42, 0.04);
      transition: width 0.24s cubic-bezier(0.4, 0, 0.2, 1), min-width 0.24s cubic-bezier(0.4, 0, 0.2, 1), max-width 0.24s cubic-bezier(0.4, 0, 0.2, 1) !important;

      &.rail-collapsed {
        width: 72px !important;
        min-width: 72px !important;
        max-width: 72px !important;
        overflow-x: hidden !important;

        ::ng-deep .mat-drawer-inner-container {
          overflow-x: hidden !important;
        }

        .brand-section {
          padding: 0 !important;
          justify-content: center !important;
          gap: 0 !important;
        }

        .nav-container {
          padding: 10px 6px !important;
          overflow-x: hidden !important;
        }
      }
      ::ng-deep .mat-drawer-inner-container {
        display: flex !important;
        flex-direction: column !important;
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        touch-action: pan-y !important;
        overscroll-behavior-y: contain !important;
        height: 100% !important;
        max-height: 100% !important;

        &::-webkit-scrollbar {
          width: 4px !important;
          height: 4px !important;
          background: transparent !important;
        }
        &::-webkit-scrollbar-track {
          background: transparent !important;
        }
        &::-webkit-scrollbar-button {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        &::-webkit-scrollbar-thumb {
          background: transparent !important;
          border-radius: 4px !important;
          transition: background-color 0.25s ease !important;
        }

        @supports (-moz-appearance: none) {
          scrollbar-width: thin !important;
          scrollbar-color: transparent transparent !important;
        }
      }

      &:hover {
        ::ng-deep .mat-drawer-inner-container {
          &::-webkit-scrollbar-thumb {
            background: rgba(148, 163, 184, 0.45) !important;

            &:hover {
              background: rgba(100, 116, 139, 0.65) !important;
            }
          }

          @supports (-moz-appearance: none) {
            scrollbar-color: rgba(148, 163, 184, 0.45) transparent !important;
          }
        }
      }

      // Responsive Mobile & iPhone PWA Drawer Styles
      @media (max-width: 960px) {
        width: min(85vw, 320px) !important;
        height: 100% !important;
        height: 100dvh !important;
        max-height: 100dvh !important;
        position: fixed !important;
        top: 0 !important;
        bottom: 0 !important;

        ::ng-deep .mat-drawer-inner-container {
          height: 100% !important;
          height: 100dvh !important;
          max-height: 100dvh !important;
          display: flex !important;
          flex-direction: column !important;
          overflow-y: scroll !important;
          overflow-x: hidden !important;
          -webkit-overflow-scrolling: touch !important;
          touch-action: pan-y !important;
          overscroll-behavior-y: contain !important;
          box-sizing: border-box !important;
        }

        .brand-section {
          flex-shrink: 0 !important;
          position: sticky !important;
          top: 0 !important;
          z-index: 10 !important;
          background: #ffffff !important;
          box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06);
          padding-top: env(safe-area-inset-top, 0px) !important;
          height: calc(56px + env(safe-area-inset-top, 0px)) !important;
          min-height: calc(56px + env(safe-area-inset-top, 0px)) !important;
        }

        .nav-container {
          flex: 1 0 auto !important;
          overflow: visible !important;
          height: auto !important;
          max-height: none !important;
          padding-bottom: 8px !important;
          touch-action: pan-y !important;
        }

        .menu-list, .menu-accordion {
          touch-action: pan-y !important;
        }

        .menu-section-panel {
          touch-action: pan-y !important;

          ::ng-deep .mat-expansion-panel-content {
            overflow: visible !important;
          }

          ::ng-deep .mat-expansion-panel-body {
            overflow: visible !important;
            padding: 0 !important;
          }
        }

        .sub-nav-list {
          touch-action: pan-y !important;
        }

        .sidebar-calendar {
          flex-shrink: 0 !important;
          margin-top: 6px !important;
        }

        .sidebar-pwa-strip {
          flex-shrink: 0 !important;
        }

        .sidebar-bottom-safe-spacer {
          height: calc(48px + env(safe-area-inset-bottom, 24px)) !important;
          min-height: calc(48px + env(safe-area-inset-bottom, 24px)) !important;
          width: 100% !important;
          flex-shrink: 0 !important;
          display: block !important;
        }
      }
    }
    .brand-section {
      height: 64px !important;
      max-height: 64px !important;
      min-height: 64px !important;
      padding: 0 16px !important;
      display: flex;
      align-items: center;
      gap: 12px;
      position: relative;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      flex-shrink: 0;
      box-sizing: border-box !important;

      @media (max-width: 599px) {
        height: 56px !important;
        max-height: 56px !important;
        min-height: 56px !important;
        padding: 0 12px !important;
      }

      .brand-logo-img {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        object-fit: contain;
        border: none !important;
        box-shadow: none !important;
        flex-shrink: 0;
        background: transparent !important;
      }

      .brand-fallback-icon {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border: 1px solid #bfdbfe;
        color: #2563eb;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        mat-icon {
          font-size: 22px;
          width: 22px;
          height: 22px;
        }
      }

      .brand-titles {
        display: flex;
        flex-direction: column;
        justify-content: center;
        flex: 1;
        min-width: 0;
        overflow: hidden;

        .brand-name {
          font-weight: 700;
          font-size: 0.95rem;
          color: #0f172a;
          white-space: nowrap !important;
          overflow: hidden;
          text-overflow: ellipsis;
          letter-spacing: -0.01em;
          line-height: 1.25;
        }
        .brand-sub {
          font-size: 0.68rem;
          color: #2563eb;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          white-space: nowrap !important;
          overflow: hidden;
          text-overflow: ellipsis;
          line-height: 1.25;
          margin-top: 2px;
        }
      }
      .close-drawer-btn {
        margin-left: auto;
        color: #64748b;
        flex-shrink: 0;

        &:hover {
          color: #0f172a;
          background: #f1f5f9;
        }
      }
    }
    .nav-container {
      flex: 1;
      overflow-y: auto;
      padding: 8px 10px;
      scrollbar-width: auto !important;
      scrollbar-color: auto !important;

      /* Sleek custom scrollbar - hidden until mouse enters menu */
      &::-webkit-scrollbar {
        width: 4px !important;
        height: 4px !important;
        background: transparent !important;
      }
      &::-webkit-scrollbar-track {
        background: transparent !important;
      }
      &::-webkit-scrollbar-button {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      &::-webkit-scrollbar-thumb {
        background: transparent !important;
        border-radius: 4px !important;
        transition: background-color 0.25s ease !important;
      }

      @supports (-moz-appearance: none) {
        scrollbar-width: thin !important;
        scrollbar-color: transparent transparent !important;
      }

      &:hover {
        &::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;

          &:hover {
            background: #94a3b8 !important;
          }
        }

        @supports (-moz-appearance: none) {
          scrollbar-color: #cbd5e1 transparent !important;
        }
      }
    }

    .menu-list {
      padding: 0;
    }

    .menu-accordion {
      display: flex;
      flex-direction: column;
      gap: 3px;
      width: 100%;
      padding: 0;
    }

    .sub-nav-list {
      padding: 4px 0 4px 12px;
      margin-inline-start: 22px;
      border-inline-start: 1.5px solid #cbd5e1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .menu-section-panel {
      margin: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
      border-radius: 8px !important;
      border: 1px solid transparent;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      &.mat-expanded {
        margin: 0 !important;

        > .menu-section-header {
          background: var(--menu-header-active-bg, #eff6ff) !important;
          border: 1px solid var(--menu-header-active-border, #bfdbfe) !important;

          .module-title {
            color: var(--menu-header-title-color, #1e40af) !important;
            font-weight: 600;
          }

          .menu-item-icon {
            background: var(--menu-active-bg, #2563eb) !important;
            color: #ffffff !important;
            border: none !important;
            box-shadow: 0 2px 6px -1px rgba(0, 0, 0, 0.2) !important;
          }

          ::ng-deep .mat-expansion-indicator {
            color: var(--menu-accent-color, #2563eb) !important;
            opacity: 1 !important;
          }
        }
      }

      ::ng-deep .mat-expansion-panel-content {
        overflow: visible !important;
      }
      ::ng-deep .mat-expansion-panel-body {
        overflow: visible !important;
        padding: 0 !important;
      }
    }

    .menu-section-header {
      height: 38px !important;
      min-height: 38px !important;
      max-height: 38px !important;
      padding: 0 10px !important;
      border-radius: 8px !important;
      border: 1px solid transparent;
      --mat-expansion-header-collapsed-state-height: 38px;
      --mat-expansion-header-expanded-state-height: 38px;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      &:hover {
        background: #f8fafc;
        border-color: #e2e8f0;

        .menu-item-icon {
          background: #eff6ff;
          color: #2563eb;
          border: none !important;
          transform: scale(1.04);
        }

        .module-title {
          color: #0f172a;
        }

        ::ng-deep .mat-expansion-indicator {
          opacity: 0.85;
        }
      }

      ::ng-deep .mat-content {
        align-items: center;
        overflow: hidden;
      }

      ::ng-deep .mat-expansion-indicator {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        margin-inline-start: 4px;
        color: #64748b;
        opacity: 0.6;
        transition: transform 0.2s ease, color 0.2s ease, opacity 0.2s ease;
      }
    }

    .accordion-title {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      margin: 0;
    }

    .module-title {
      display: block;
      flex: 1 1 auto;
      min-width: 0;
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      line-height: 1.25;
      font-size: 0.86rem;
      font-weight: 600;
      color: #1e293b;
      letter-spacing: -0.01em;
      transition: color 0.15s ease;
    }

    .menu-label {
      display: block;
      flex: 1 1 auto;
      min-width: 0;
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      line-height: 1.25;
      font-size: 0.86rem;
      font-weight: 600;
      color: #1e293b;
      letter-spacing: -0.01em;
      transition: color 0.15s ease;
    }

    .submenu-label {
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      font-size: 0.84rem;
      font-weight: 500;
      color: #334155;
    }

    .menu-item-icon {
      width: 26px !important;
      height: 26px !important;
      font-size: 16px !important;
      line-height: 26px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      border-radius: 6px !important;
      background: var(--menu-accent-bg, #f1f5f9) !important;
      color: var(--menu-accent-color, #475569) !important;
      border: none !important;
      flex: 0 0 26px !important;
      margin-inline-end: 10px !important;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .menu-standalone-link,
    .menu-list a[mat-list-item] {
      height: 38px !important;
      min-height: 38px !important;
      max-height: 38px !important;
      padding: 0 10px !important;
      border-radius: 8px !important;
      margin: 0 !important;
      border: 1px solid transparent;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      --mdc-list-list-item-one-line-container-height: 38px;
      --mdc-list-list-item-leading-spacing: 0px !important;
      --mdc-list-list-item-trailing-spacing: 0px !important;

      ::ng-deep .mdc-list-item__content {
        padding: 0 !important;
        align-items: center;
        width: 100%;
        display: flex;
      }

      ::ng-deep .mdc-list-item__start {
        margin: 0 !important;
        padding: 0 !important;
      }

      .standalone-item-content {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        width: 100%;
      }

      &:hover {
        background: #f8fafc;
        border-color: #e2e8f0;

        .menu-item-icon {
          background: #eff6ff;
          color: #2563eb;
          border: none !important;
          transform: scale(1.04);
        }

        .menu-label {
          color: #0f172a;
        }
      }

      &.active-link {
        background: var(--menu-header-active-bg, #eff6ff) !important;
        border: 1px solid var(--menu-header-active-border, #bfdbfe) !important;

        .menu-label {
          color: var(--menu-header-title-color, #1e40af) !important;
          font-weight: 600;
        }

        .menu-item-icon {
          background: var(--menu-active-bg, #2563eb) !important;
          color: #ffffff !important;
          border: none !important;
          box-shadow: 0 2px 6px -1px rgba(0, 0, 0, 0.2) !important;
        }
      }
    }

    .sub-nav-list a[mat-list-item] {
      height: 34px !important;
      min-height: 34px !important;
      max-height: 34px !important;
      padding: 0 8px !important;
      border-radius: 6px !important;
      margin: 0 !important;
      border: 1px solid transparent;
      transition: all 0.15s ease;
      --mdc-list-list-item-one-line-container-height: 34px;

      ::ng-deep .mdc-list-item__content {
        align-items: center;
      }

      .menu-item-icon {
        width: 18px !important;
        height: 18px !important;
        font-size: 15px !important;
        line-height: 18px !important;
        flex: 0 0 18px !important;
        margin-inline-end: 8px !important;
        border-radius: 0 !important;
        border: none !important;
        background: transparent !important;
        box-shadow: none !important;
        color: var(--menu-accent-color, #64748b) !important;
      }

      .submenu-label {
        font-size: 0.84rem;
        font-weight: 500;
        color: #334155;
        transition: color 0.15s ease;
      }

      &:hover {
        background: #f8fafc;
        transform: translateX(2px);

        .menu-item-icon {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          color: #2563eb !important;
          transform: none;
        }

        .submenu-label {
          color: #0f172a;
        }
      }

      &.active-link {
        background: #eff6ff !important;
        border: 1px solid #dbeafe !important;

        .menu-item-icon {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          color: #1d4ed8 !important;
        }

        .submenu-label {
          color: #1d4ed8 !important;
          font-weight: 600;
        }
      }
    }
    .user-footer {
      display: none;
    }

    .sidebar-calendar {
      border-top: 1px solid #e2e8f0;
      padding: 10px 14px;
      background: #f8fafc;
      flex-shrink: 0;
      transition: padding 0.25s ease;

      &.collapsed {
        padding: 8px 14px;
        background: #ffffff;
      }

      .calendar-title-row, .calendar-controls, .calendar-weekdays, .calendar-legend {
        display: flex;
        align-items: center;
      }
      .calendar-title-row {
        justify-content: space-between;
        color: #1e293b;
        font-size: 0.78rem;
        margin-bottom: 0;
        cursor: pointer;
        user-select: none;
        padding: 2px 0;
        border-radius: 4px;

        strong { display: flex; align-items: center; gap: 6px; font-weight: 700; color: #1e293b; }
        mat-icon { color: #2563eb; font-size: 17px; width: 17px; height: 17px; }
        
        .calendar-header-actions {
          display: flex;
          align-items: center;
          gap: 6px;

          span { color: #64748b; font-weight: 600; font-size: 0.76rem; }

          .calendar-collapse-btn {
            width: 24px;
            height: 24px;
            line-height: 24px;
            padding: 0;
            color: #2563eb;
            background: #eff6ff;
            border-radius: 4px;
            transition: all 0.2s ease;

            &:hover {
              background: #dbeafe;
              color: #1d4ed8;
            }

            mat-icon {
              font-size: 18px;
              width: 18px;
              height: 18px;
              line-height: 18px;
              color: inherit;
            }
          }
        }
      }

      .calendar-collapsible-body {
        margin-top: 6px;
        animation: fadeInCalendar 0.22s ease;
      }

      @keyframes fadeInCalendar {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .calendar-controls {
        justify-content: space-between;
        color: #334155;
        font-size: 0.78rem;
        margin-bottom: 4px;
        button { width: 24px; height: 24px; line-height: 24px; padding: 0; color: #64748b; }
        button:hover { color: #0f172a; background: #e2e8f0; }
        mat-icon { font-size: 18px; width: 18px; height: 18px; line-height: 18px; }
      }
      .calendar-weekdays, .calendar-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 3px;
      }
      .calendar-weekdays {
        margin: 4px 0 3px;
        text-align: center;
        color: #64748b;
        font-size: 0.62rem;
        font-weight: 700;
      }
      .calendar-day {
        appearance: none;
        -webkit-appearance: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 0;
        height: 25px;
        border: 1px solid #e2e8f0;
        border-radius: 5px;
        background: #ffffff;
        color: #334155;
        font-family: inherit;
        font-size: 0.68rem;
        font-weight: 600;
        cursor: pointer;
        padding: 0;
        transition: background 0.15s ease, transform 0.12s ease;

        &:hover {
          filter: brightness(0.96);
        }

        &.saturday {
          background: #eef2ff;
          color: #4338ca;
          border-color: #c7d2fe;
        }
        &.sunday {
          background: #fee2e2;
          color: #b91c1c;
          border-color: #fca5a5;
        }
        &.holiday {
          background: #fef3c7;
          color: #92400e;
          border-color: #f59e0b;
          font-weight: 800;
          box-shadow: inset 0 -2px 0 #d97706;
        }
        &.today {
          background: #2563eb;
          color: #ffffff;
          border-color: #1d4ed8;
          font-weight: 800;
        }
        &.today.holiday {
          background: #fef3c7;
          color: #92400e;
          border-color: #f59e0b;
          box-shadow: 0 0 0 2px #2563eb, inset 0 -2px 0 #d97706;
        }
        &.holiday.sunday {
          border-top-color: #ef4444;
        }
        &.holiday.saturday {
          border-top-color: #6366f1;
        }
      }
      .calendar-legend {
        gap: 10px;
        margin-top: 8px;
        color: #64748b;
        font-size: 0.62rem;
        span { display: inline-flex; align-items: center; gap: 4px; }
        i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
        .holiday-dot { background: #f59e0b; }
        .sunday-dot { background: #ef4444; }
        .saturday-dot { background: #6366f1; }
      }
    }

    .sidebar-pwa-strip {
      padding: 8px 12px;
      border-top: 1px solid #e2e8f0;
      background: #ffffff;
      flex-shrink: 0;

      .sidebar-pwa-btn {
        width: 100% !important;
        display: flex !important;
        align-items: center !important;
        justify-content: flex-start !important;
        gap: 10px !important;
        padding: 8px 10px !important;
        border-radius: 8px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        color: #1e40af;
        text-align: left !important;
        transition: all 180ms ease;
        box-sizing: border-box !important;

        ::ng-deep .mdc-button__label {
          display: flex !important;
          align-items: center !important;
          justify-content: flex-start !important;
          width: 100% !important;
          gap: 10px !important;
          text-align: left !important;
          padding: 0 !important;
        }

        mat-icon, .dev-icon {
          color: #2563eb;
          font-size: 22px !important;
          width: 22px !important;
          height: 22px !important;
          margin: 0 !important;
          flex-shrink: 0 !important;
        }

        .pwa-text-wrap {
          display: flex;
          flex-direction: column;
          line-height: 1.25;
          text-align: left;
          min-width: 0;
          flex: 1;

          strong {
            color: #1e3a8a;
            font-size: 0.8rem;
            font-weight: 700;
            white-space: nowrap;
          }
          small {
            color: #3b82f6;
            font-size: 0.67rem;
            white-space: nowrap;
            letter-spacing: -0.01em;
          }
        }

        &:hover {
          background: #dbeafe;
          border-color: #93c5fd;
        }
      }
    }

    .sidebar-dev-strip {
      margin-top: 4px;
      padding-top: 0 !important;
      border-top: none !important;

      .sidebar-dev-btn {
        background: #f8fafc !important;
        border: 1px solid #e2e8f0 !important;
        color: #334155 !important;

        .dev-icon {
          color: #2563eb !important;
        }

        .pwa-text-wrap {
          .dev-title {
            color: #0f172a !important;
            font-size: 0.8rem;
            font-weight: 700;
            white-space: nowrap;
          }
          .dev-sub {
            color: #64748b !important;
            font-size: 0.67rem;
            white-space: nowrap;
          }
        }

        &:hover {
          background: #eff6ff !important;
          border-color: #cbd5e1 !important;
        }
      }
    }

    .header-toolbar {
      height: 64px !important;
      max-height: 64px !important;
      min-height: 64px !important;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.04);
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 16px 0 14px;
      flex-shrink: 0;
      z-index: 10;
      overflow: visible !important;
      flex-wrap: nowrap;
      width: 100%;
      min-width: 0;
      box-sizing: border-box !important;
      position: relative;
      color: #1e293b;

      @media (max-width: 599px) {
        height: 56px !important;
        max-height: 56px !important;
        min-height: 56px !important;
      }

      @media (max-width: 1440px) {
        gap: 5px;
        padding: 0 16px 0 12px;
      }

      @media (max-width: 1280px) {
        gap: 4px;
        padding: 0 14px 0 10px;
      }

      @media (max-width: 900px) {
        padding: 0 10px;
        gap: 4px;
      }

      @media (max-width: 600px) {
        padding-left: max(4px, env(safe-area-inset-left, 4px)) !important;
        padding-right: max(10px, env(safe-area-inset-right, 10px)) !important;
        gap: 2px !important;

        .menu-toggle-btn {
          width: 36px !important;
          height: 36px !important;
          line-height: 36px !important;
          padding: 0 !important;
          min-width: 36px !important;
        }

        .header-analog-clock {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-right: 10px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28), 0 0 0 1.5px rgba(255, 255, 255, 0.22);
      cursor: default;
      transition: transform 0.18s ease, box-shadow 0.18s ease;

      .analog-clock-svg {
        width: 100%;
        height: 100%;
        display: block;
      }

      &:hover {
        transform: scale(1.06);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), 0 0 0 2px rgba(147, 197, 253, 0.55);
      }

      @media (max-width: 1160px) {
        display: none;
      }
    }
    .header-tool-button {
          width: 34px !important;
          height: 34px !important;
          line-height: 34px !important;
          padding: 0 !important;
          min-width: 34px !important;
        }
      }

      .menu-toggle-btn {
        flex-shrink: 0;
        color: #475569;

        &:hover {
          background: #f1f5f9;
          color: #0f172a;
        }
      }
    }
    .header-tools {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-left: 4px;
      flex: 1 1 auto;
      min-width: 0;

      @media (max-width: 600px) {
        margin-left: 2px !important;
        gap: 2px !important;
      }

      .install-pwa-btn {
        height: 34px;
        line-height: 34px;
        padding: 0 12px;
        border-radius: 17px;
        background: #ecfdf5;
        color: #059669;
        font-weight: 600;
        font-size: 0.78rem;
        border: 1px solid #a7f3d0;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
        transition: all 180ms ease;

        &:hover {
          background: #d1fae5;
          color: #047857;
          border-color: #6ee7b7;
          transform: translateY(-1px);
        }

        .install-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
          color: #059669;
        }

        @media (max-width: 1350px) {
          padding: 0 6px;
          min-width: 32px;
          .install-text {
            display: none;
          }
        }

        @media (max-width: 600px) {
          display: none !important;
        }
      }

      @media (max-width: 650px) {
        .active-users-pill-btn {
          display: none !important;
        }
      }

      .offline-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: #ef4444;
        color: #ffffff;
        font-size: 0.7rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 10px;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        mat-icon {
          font-size: 13px;
          width: 13px;
          height: 13px;
        }
      }

      @media (max-width: 900px) {
        margin-left: 0;
        gap: 3px;
      }
    }
    .header-search {
      position: relative;
      display: flex;
      align-items: center;
      width: 160px;
      height: 34px;
      padding: 0 9px;
      gap: 6px;
      border: 1px solid #e2e8f0;
      border-radius: 17px;
      background: #f8fafc;
      transition: all 180ms ease;
      flex: 0 1 160px;
      min-width: 96px;
      cursor: pointer;
      color: #475569;

      .search-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #64748b;
        flex-shrink: 0;
      }

      &:hover {
        background: #f1f5f9;
        border-color: #cbd5e1;
      }

      @media (max-width: 1366px) {
        width: 125px;
        flex-basis: 125px;
      }

      @media (max-width: 800px) {
        width: 36px;
        flex: 0 0 36px;
        min-width: 36px;
        height: 36px;
        padding: 0;
        justify-content: center;
        border-radius: 50%;
        input {
          display: none;
        }
      }
    }
    .header-search.open {
      width: 240px;
      flex: 0 1 240px;
      background: #ffffff;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
      color: #0f172a;
      cursor: default;

      @media (max-width: 600px) {
        position: absolute;
        left: 8px;
        right: 8px;
        width: auto !important;
        z-index: 100;
        border-radius: 10px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
        padding: 0 12px;
      }
      input {
        display: block !important;
        color: #0f172a;
      }
    }
    .header-search input { width:100%; border:0; outline:0; background:transparent; color:#0f172a; font:inherit; font-size:.82rem; }
    .header-search input::placeholder { color:#94a3b8; }
    .header-search.open input::placeholder { color:#94a3b8; }

    .search-clear-btn {
      width: 22px;
      height: 22px;
      border: none;
      background: #e2e8f0;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      cursor: pointer;
      color: #475569;
      flex-shrink: 0;
      transition: background 0.15s ease;

      mat-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        line-height: 14px;
      }

      &:hover {
        background: #cbd5e1;
        color: #0f172a;
      }
    }

    .search-results {
      position: absolute;
      top: 42px;
      left: 0;
      right: auto;
      min-width: 300px;
      width: max-content;
      max-width: min(400px, calc(100vw - 24px));
      z-index: 200;
      padding: 8px;
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      box-shadow: 0 14px 32px -6px rgba(15, 23, 42, 0.18), 0 8px 16px -6px rgba(37, 99, 235, 0.1);
      max-height: min(460px, 70vh);
      overflow-y: auto;
      overflow-x: hidden;
      scrollbar-width: none;
      -ms-overflow-style: none;

      &::-webkit-scrollbar {
        display: none;
        width: 0;
        height: 0;
      }

      @media (max-width: 600px) {
        right: 0;
        min-width: 100%;
        width: 100%;
        max-width: 100%;
      }
    }
    .search-results a {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 12px;
      border-radius: 8px;
      color: #334155;
      text-decoration: none;
      font-size: 0.83rem;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background 0.14s ease, color 0.14s ease;

      span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .search-results a:hover { background:#eff6ff; color:#2563eb; }
    .search-results mat-icon { font-size:18px; width:18px; height:18px; color:#2563eb; flex-shrink: 0; }
    .header-analog-clock {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-right: 10px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28), 0 0 0 1.5px rgba(255, 255, 255, 0.22);
      cursor: default;
      transition: transform 0.18s ease, box-shadow 0.18s ease;

      .analog-clock-svg {
        width: 100%;
        height: 100%;
        display: block;
      }

      &:hover {
        transform: scale(1.06);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), 0 0 0 2px rgba(147, 197, 253, 0.55);
      }

      @media (max-width: 1160px) {
        display: none;
      }
    }
    .header-tool-button {
      position: relative;
      color: #475569;
      flex-shrink: 0;
      width: 34px !important;
      height: 34px !important;
      min-width: 34px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;

      &:hover {
        background: #f1f5f9;
        color: #0f172a;
      }
    }
    .header-copilot-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: linear-gradient(135deg, #1e40af 0%, #2563eb 100%);
      color: #ffffff;
      border: 1px solid #60a5fa;
      border-radius: 999px;
      padding: 5px 11px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(37,99,235,0.25);
      transition: all 0.2s ease;
      white-space: nowrap;
      flex-shrink: 0;

      &:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(37,99,235,0.35);
      }

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }

      @media (max-width: 1220px) {
        padding: 5px 8px;
      }

      @media (max-width: 640px) {
        padding: 6px 10px;
        .copilot-pill-label {
          display: none;
        }
      }
    }
    .pulsing-mic-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #4ade80;
      box-shadow: 0 0 6px #4ade80;
      animation: pulseMicDot 1.5s infinite;
    }
    @keyframes pulseMicDot {
      0% { transform: scale(0.9); opacity: 0.7; }
      50% { transform: scale(1.3); opacity: 1; }
      100% { transform: scale(0.9); opacity: 0.7; }
    }
    .notification-dot {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 8px;
      height: 8px;
      box-sizing: border-box;
      border-radius: 50%;
      background: #ef4444;
      border: 1.5px solid #ffffff;
      z-index: 2;
      pointer-events: none;
    }
    .chat-unread-badge {
      position: absolute;
      top: 4px;
      right: 4px;
      min-width: 17px;
      height: 17px;
      padding: 0 4px;
      border-radius: 9px;
      background: #ef4444;
      color: #ffffff;
      font-size: 0.65rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.18);
      border: 1.5px solid #ffffff;
      line-height: 1;
    }
    .quick-actions-button {
      --mat-button-outlined-label-text-color: #334155 !important;
      ::ng-deep .mdc-button__label {
        color: #334155 !important;
      }
      height: 36px;
      color: #334155;
      border-color: #cbd5e1;
      background: #ffffff;
      font-size: .78rem;
      font-weight: 600;
      flex-shrink: 0;

      mat-icon {
        color: #d97706;
      }

      &:hover {
        background: #f8fafc;
        border-color: #94a3b8;
        color: #0f172a;
      }

      @media (max-width: 1350px) {
        span { display: none; }
        min-width: 36px;
        padding: 0 8px;
      }
      @media (max-width: 650px) {
        display: none !important;
      }
    }
    /* Real-time Multi-tenant Branch-wise Active Users Badge & Dropdown */
    .active-users-pill-btn {
      ::ng-deep .mdc-button__label {
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
      }
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 34px !important;
      padding: 0 10px !important;
      border-radius: 17px !important;
      background: #f0fdf4 !important;
      border: 1px solid #bbf7d0 !important;
      color: #15803d !important;
      font-size: 0.8rem !important;
      font-weight: 600 !important;
      cursor: pointer;
      transition: all 0.2s ease !important;
      flex-shrink: 0;

      &:hover {
        background: #dcfce7 !important;
        border-color: #86efac !important;
        box-shadow: 0 2px 6px rgba(16, 185, 129, 0.15) !important;
      }

      .active-pulse-dot {
        width: 8px;
        height: 8px;
        background: #10b981;
        border-radius: 50%;
        box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
        animation: activePulse 1.8s infinite;
      }

      .active-icon {
        font-size: 16px !important;
        width: 16px !important;
        height: 16px !important;
        line-height: 16px !important;
        color: #10b981 !important;
        margin: 0 !important;
      }

      .active-count {
        font-size: 0.84rem !important;
        font-weight: 700 !important;
        color: #166534 !important;
      }

      .active-text {
        margin-left: 4px !important;
        font-size: 0.72rem !important;
        font-weight: 600 !important;
        color: #15803d !important;
      }

      @media (max-width: 1350px) {
        padding: 0 8px !important;
        .active-text {
          display: none !important;
        }
      }

      @media (max-width: 650px) {
        display: none !important;
      }
    }

    @keyframes activePulse {
      0% {
        transform: scale(0.95);
        box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
      }
      70% {
        transform: scale(1.1);
        box-shadow: 0 0 0 6px rgba(16, 185, 129, 0);
      }
      100% {
        transform: scale(0.95);
        box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
      }
    }

    /* Active Users Dropdown Menu */
    ::ng-deep .active-users-menu-panel {
      min-width: 290px !important;
      max-width: 340px !important;
      border-radius: 12px !important;
      border: 1px solid #bfdbfe !important;
      box-shadow: 0 14px 30px rgba(15, 23, 42, 0.18) !important;
      overflow: hidden !important;

      .active-menu-header {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        padding: 12px 14px 6px;
        display: flex;
        align-items: center;
        justify-content: space-between;

        .title-row {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #1e3a8a;
          font-size: 0.88rem;

          .live-dot {
            width: 8px;
            height: 8px;
            background: #10b981;
            border-radius: 50%;
            display: inline-block;
          }
        }

        .branch-tag {
          font-size: 0.7rem;
          font-weight: 700;
          color: #1d4ed8;
          background: #dbeafe;
          padding: 2px 7px;
          border-radius: 6px;
          border: 1px solid #bfdbfe;
        }
      }

      .active-menu-branch-scope {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        padding: 0 14px 10px;
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.75rem;
        color: #2563eb;
        font-weight: 600;

        mat-icon {
          font-size: 14px;
          width: 14px;
          height: 14px;
          line-height: 14px;
        }
      }

      .active-users-scroll-container {
        max-height: 260px;
        overflow-y: auto;
        padding: 6px 0;

        .active-user-item-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 14px;
          transition: background 0.15s ease;

          &:hover {
            background: #f8fafc;
          }

          .user-avatar-circle {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            background: linear-gradient(135deg, #2563eb 0%, #3b82f6 100%);
            color: #ffffff;
            font-size: 0.76rem;
            font-weight: 700;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            border: 2px solid #ffffff;
            box-shadow: 0 2px 5px rgba(37, 99, 235, 0.2);
          }

          .user-details {
            flex: 1;
            min-width: 0;

            .name-line {
              display: flex;
              align-items: center;
              gap: 5px;

              .user-name {
                font-size: 0.82rem;
                font-weight: 600;
                color: #1e293b;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .self-badge {
                font-size: 0.65rem;
                font-weight: 700;
                color: #2563eb;
                background: #eff6ff;
                padding: 1px 5px;
                border-radius: 4px;
                border: 1px solid #bfdbfe;
              }
            }

            .sub-line {
              font-size: 0.72rem;
              color: #64748b;
              display: flex;
              align-items: center;
              gap: 4px;
              margin-top: 1px;

              .role-pill {
                font-weight: 600;
                color: #475569;
              }

              .branch-info {
                color: #94a3b8;
              }
            }
          }

          .live-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 0.68rem;
            font-weight: 700;
            color: #059669;
            background: #ecfdf5;
            padding: 2px 7px;
            border-radius: 10px;
            border: 1px solid #a7f3d0;

            .dot {
              width: 5px;
              height: 5px;
              background: #10b981;
              border-radius: 50%;
            }
          }
        }

        .no-other-users {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 16px;
          color: #64748b;
          font-size: 0.8rem;
          justify-content: center;

          mat-icon {
            font-size: 18px;
            width: 18px;
            height: 18px;
            color: #94a3b8;
          }
        }
      }
    }

    .notification-active-users-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      cursor: pointer;
      transition: background 0.2s ease;

      &:hover {
        background: #bbf7d0;
      }

      .pulse-indicator {
        width: 10px;
        height: 10px;
        background: #16a34a;
        border-radius: 50%;
        animation: activePulse 1.8s infinite;
        flex-shrink: 0;
      }

      .text-content {
        flex: 1;
        display: flex;
        flex-direction: column;

        strong {
          color: #166534;
          font-size: 0.82rem;
          font-weight: 700;
        }

        small {
          color: #15803d;
          font-size: 0.72rem;
        }
      }

      .chevron {
        color: #16a34a;
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .quick-actions-button mat-icon { font-size:17px; width:17px; height:17px; margin-right:3px; }

    /* 🔔 Smart Campus Bell Live Tracker Header Widget */
    .header-bell-widget {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 32px !important;
      padding: 0 10px !important;
      border-radius: 16px !important;
      background: #eff6ff !important;
      border: 1px solid #bfdbfe !important;
      color: #1e40af !important;
      font-size: 0.78rem !important;
      font-weight: 600 !important;
      cursor: pointer;
      transition: all 0.2s ease !important;
      flex: 0 1 auto;
      min-width: 34px;
      max-width: 180px;
      overflow: hidden;

      &:hover {
        background: #dbeafe !important;
        border-color: #93c5fd !important;
        box-shadow: 0 2px 8px rgba(37, 99, 235, 0.15) !important;
      }

      &.bell-live {
        background: #f0fdf4 !important;
        border-color: #86efac !important;
        color: #15803d !important;

        &:hover {
          background: #dcfce7 !important;
        }
      }

      &.bell-emergency {
        background: #fef2f2 !important;
        border-color: #fca5a5 !important;
        color: #b91c1c !important;
        animation: emergencyPulse 1.2s infinite;
      }

      .bell-widget-icon {
        font-size: 17px !important;
        width: 17px !important;
        height: 17px !important;
        line-height: 17px !important;
        margin: 0 !important;

        &.bell-ringing {
          animation: bellSwing 0.5s ease infinite alternate;
          color: #d97706 !important;
        }
      }

      .bell-widget-text {
        font-size: 0.76rem;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 138px;
      }

      @media (max-width: 1180px) {
        padding: 0 8px !important;
        .bell-widget-text {
          display: none !important;
        }
      }

      @media (max-width: 600px) {
        display: none !important;
      }
    }

    @keyframes bellSwing {
      0% { transform: rotate(-15deg); }
      100% { transform: rotate(15deg); }
    }

    @keyframes emergencyPulse {
      0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
      70% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
      100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
    }

    ::ng-deep .bell-status-dropdown-panel {
      min-width: 290px !important;
      max-width: 340px !important;
      border-radius: 12px !important;
      border: 1px solid #bfdbfe !important;
      box-shadow: 0 14px 30px rgba(15, 23, 42, 0.18) !important;
      overflow: hidden !important;

      .bell-dropdown-header {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        padding: 12px 14px;

        .bd-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          color: #1e3a8a;
          font-weight: 700;

          mat-icon {
            font-size: 20px;
            width: 20px;
            height: 20px;
          }
        }

        .bd-current-desc {
          margin-top: 6px;
          font-size: 0.78rem;
          color: #475569;
          line-height: 1.4;

          strong {
            color: #1e40af;
          }
        }
      }

      .orn-due-scroll {
        max-height: 220px;
        overflow-y: auto;
      }

      .orn-due-item {
        height: auto !important;
        min-height: 46px !important;
        padding-top: 6px !important;
        padding-bottom: 6px !important;
      }

      .orn-due-meta {
        display: flex;
        flex-direction: column;
        line-height: 1.25;

        strong {
          font-size: 0.82rem;
          color: #0f172a;
        }

        span {
          font-size: 0.74rem;
          color: #64748b;
        }

        .orn-due-amt {
          color: #dc2626;
          font-weight: 700;
        }
      }

      .orn-due-empty {
        padding: 12px 14px;
        font-size: 0.78rem;
        color: #64748b;
      }
    }
    .header-lang-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 10px;
      border-radius: 16px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      color: #334155;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      outline: none;
      transition: all 0.2s ease;
      flex-shrink: 0;

      &:hover {
        background: #e2e8f0;
        border-color: #94a3b8;
        transform: translateY(-1px);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      }

      .lang-flag-badge {
        font-size: 1rem;
        line-height: 1;
      }

      .lang-code-text {
        font-size: 0.78rem;
        font-weight: 700;
        letter-spacing: 0.2px;
      }
    }
    .menu-section-title { padding:10px 16px 6px; color:#64748b; font-size:.72rem; font-weight:700; text-transform:uppercase; letter-spacing:.5px; }
    .spacer {
      flex: 1 1 8px;
      min-width: 6px;
    }
    .branch-selector-button {
      height: 34px;
      color: #1e293b !important;
      border: 1px solid #cbd5e1 !important;
      background: #f8fafc !important;
      border-radius: 8px;
      padding: 0 10px !important;
      margin-right: 4px;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      flex: 0 1 auto;
      min-width: 0;
      --mat-button-outlined-label-text-color: #1e293b !important;

      ::ng-deep .mdc-button__label {
        display: inline-flex !important;
        align-items: center !important;
        height: 100% !important;
        padding: 0 !important;
        color: #1e293b !important;
      }

      .branch-btn-content {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #1e293b !important;
      }

      .branch-btn-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #2563eb !important;
        margin: 0 !important;
        flex-shrink: 0;
      }

      .branch-name-full {
        max-width: 185px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: 600;
        margin: 0;
        line-height: normal;
        color: #1e293b !important;

        @media (max-width: 1440px) {
          max-width: 145px;
        }
        @media (max-width: 1280px) {
          max-width: 112px;
        }
        @media (max-width: 1100px) {
          display: none !important;
        }
      }

      .branch-name-short {
        display: none;
        font-weight: 700;
        font-size: 0.75rem;
        letter-spacing: 0.5px;
        margin: 0;
        line-height: normal;
        color: #1e293b !important;

        @media (max-width: 1100px) {
          display: inline-block !important;
        }
        @media (max-width: 480px) {
          display: none !important;
        }
      }

      .dropdown-chevron {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #64748b !important;
        margin: 0 !important;
        flex-shrink: 0;
      }

      &:hover {
        background: #eff6ff !important;
        border-color: #bfdbfe !important;
        color: #1d4ed8 !important;
        --mat-button-outlined-label-text-color: #1d4ed8 !important;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);

        ::ng-deep .mdc-button__label {
          color: #1d4ed8 !important;
        }

        .branch-btn-content,
        .branch-name-full,
        .branch-name-short {
          color: #1d4ed8 !important;
        }

        .branch-btn-icon {
          color: #2563eb !important;
        }

        .dropdown-chevron {
          color: #1d4ed8 !important;
        }
      }

      @media (max-width: 680px) {
        height: 34px;
        padding: 0 6px !important;
        margin-right: 4px;

        .branch-btn-content {
          gap: 4px;
        }
      }

      @media (max-width: 480px) {
        height: 32px;
        padding: 0 4px !important;
        margin-right: 2px;
        min-width: 30px;

        .branch-name-short {
          display: none !important;
        }
      }
    }

    .branch-locked-badge {
      height: 36px;
      color: #334155 !important;
      border: 1px solid #e2e8f0 !important;
      background: #f8fafc !important;
      border-radius: 8px;
      padding: 0 12px;
      margin-right: 6px;
      font-size: 0.84rem;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;

      .branch-btn-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #2563eb !important;
      }

      .branch-name-full {
        color: #334155 !important;
        max-width: 200px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        @media (max-width: 1440px) { max-width: 120px; }
        @media (max-width: 1280px) { max-width: 90px; }
        @media (max-width: 1100px) { display: none !important; }
      }

      .branch-name-short {
        color: #334155 !important;
        display: none;
        font-weight: 700;
        letter-spacing: 0.05em;
        @media (max-width: 1100px) { display: inline-block !important; }
        @media (max-width: 480px) { display: none !important; }
      }

      .lock-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #64748b !important;
      }

      @media (max-width: 480px) {
        height: 32px;
        padding: 0 6px !important;
        margin-right: 2px;

        .branch-name-short {
          display: none !important;
        }
      }
    }

    ::ng-deep .branch-dropdown-panel {
      min-width: 320px !important;
      max-width: 460px !important;
      max-height: 480px !important;
      overflow-y: auto !important;
      border-radius: 12px !important;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.16) !important;
      padding: 6px 0 !important;

      .menu-section-title {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: #64748b;
        padding: 8px 16px 6px;
      }

      .mat-mdc-menu-item {
        font-size: 0.84rem !important;
        min-height: 48px !important;
        height: auto !important;
        padding: 8px 16px !important;
        line-height: 1.4 !important;
        white-space: normal !important;
        display: flex !important;
        align-items: center !important;
        gap: 10px !important;

        .mdc-list-item__primary-text {
          white-space: normal !important;
          word-break: break-word !important;
          line-height: 1.4 !important;
          display: flex !important;
          align-items: center !important;
          gap: 10px !important;
          width: 100% !important;
        }

        .branch-item-text {
          flex: 1 1 auto;
          white-space: normal;
          line-height: 1.35;
          word-break: break-word;
          overflow-wrap: anywhere;
        }

        mat-icon {
          flex-shrink: 0 !important;
          margin-right: 0 !important;
        }
      }
    }

    .branch-check-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #2563eb;
      margin-left: auto;
      flex-shrink: 0;
    }
    .active-branch-item {
      background-color: #eff6ff !important;
      font-weight: 600;
      color: #1d4ed8;
    }
    .whatsapp-status-badge {
      display: flex;
      align-items: center;
      gap: 6px;
      background-color: #f1f5f9;
      border: 1px solid #e2e8f0;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 0.78rem;
      color: #334155;

      .wa-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: #16a34a;
      }
      .wa-text {
        @media (max-width: 680px) {
          display: none;
        }
      }
    }
    .account-btn {
      color: #334155;
      margin-left: 6px;
      margin-right: 2px;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      transition: transform 0.15s ease;
      flex-shrink: 0 !important;
      width: 38px;
      height: 38px;
      min-width: 38px;
      flex: 0 0 38px !important;
      box-sizing: border-box !important;

      @media (max-width: 1440px) {
        margin-left: 4px;
        margin-right: 0;
      }

      @media (max-width: 600px) {
        margin-left: 2px !important;
        margin-right: 2px !important;
        width: 34px !important;
        height: 34px !important;
        min-width: 34px !important;
        flex-basis: 34px !important;
        box-sizing: border-box !important;

        .header-avatar-circle {
          width: 30px !important;
          height: 30px !important;
        }

        .account-icon {
          font-size: 24px !important;
          width: 24px !important;
          height: 24px !important;
        }
      }

      &:hover {
        transform: scale(1.06);
      }

      .account-icon {
        font-size: 28px;
        width: 28px;
        height: 28px;
        color: #64748b;
      }

      .header-avatar-circle {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #e2e8f0;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);

        .header-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        &.header-avatar-initials {
          color: #ffffff;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.5px;
        }
      }
    }
    mat-sidenav-content {
      display: flex;
      flex-direction: column;
      height: 100vh;
      max-height: 100vh;
      overflow: hidden !important;
    }

    @media (max-width: 1440px) {
      .header-tools {
        gap: 3px;
        margin-left: 2px;
      }

      .header-tools .install-pwa-btn {
        display: none !important;
      }

      .header-search:not(.open) {
        width: clamp(36px, 9vw, 120px);
      }

      .account-btn {
        margin-left: 0 !important;
        margin-right: 0 !important;
      }
    }

    @media (max-width: 1280px) {
      .header-tools .active-users-pill-btn {
        display: none !important;
      }

      .header-search:not(.open) {
        width: 36px;
        padding: 0;
        justify-content: center;
        border-radius: 50%;
      }

      .header-search:not(.open) input {
        display: none;
      }

      .branch-selector-button {
        max-width: 150px;
        margin-right: 2px;
        padding: 0 6px !important;
      }
    }

    .enterprise-breadcrumb-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      padding: 0;
      background: transparent;
      border: none;
      border-radius: 0;
      box-shadow: none;

      @media (max-width: 768px) {
        margin-bottom: 10px;
        padding: 0;
      }

      @media (max-width: 640px) {
        margin-bottom: 10px;
        flex-wrap: wrap;
        gap: 8px;

        .breadcrumb-list {
          flex: 1 1 auto;
        }

        .breadcrumb-actions {
          margin-left: auto;

          .breadcrumb-ai-toggle-btn {
            height: 30px;
            padding: 0 10px;
            font-size: 0.76rem;
            gap: 4px;

            .ai-spark-icon {
              font-size: 15px;
              width: 15px;
              height: 15px;
            }

            .ai-chip-pill {
              font-size: 0.62rem;
              padding: 1px 4px;
            }
          }
        }
      }

      @media (max-width: 420px) {
        .breadcrumb-actions .breadcrumb-ai-toggle-btn .ai-chip-pill {
          display: none;
        }
      }

      .breadcrumb-list {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px;
        list-style: none;
        margin: 0;
        padding: 0;

        .breadcrumb-item {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 0.82rem;

          .breadcrumb-link {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            color: #64748b;
            text-decoration: none;
            font-weight: 500;
            padding: 3px 6px;
            border-radius: 5px;
            transition: all 0.15s ease;
            cursor: pointer;

            .bc-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
              line-height: 16px;
              color: #94a3b8;
            }

            &:hover {
              color: #2563eb;

              .bc-icon {
                color: #2563eb;
              }
            }
          }

          .breadcrumb-current {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            color: #0f172a;
            font-weight: 700;
            padding: 3px 6px;

            .bc-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
              line-height: 16px;
              color: #2563eb;
            }
          }

          .breadcrumb-separator {
            font-size: 15px;
            width: 15px;
            height: 15px;
            line-height: 15px;
            color: #cbd5e1;
            margin: 0;
            flex-shrink: 0;
          }
        }
      }

      .breadcrumb-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;

        .breadcrumb-ai-toggle-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 32px;
          padding: 0 12px;
          border-radius: 8px;
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          border: 1px solid #bfdbfe;
          background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
          color: #1e40af;
          box-shadow: 0 2px 4px rgba(37, 99, 235, 0.08);
          transition: all 0.2s ease;

          &:hover {
            background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
            color: #1e3a8a;
            box-shadow: 0 3px 6px rgba(37, 99, 235, 0.15);
            transform: translateY(-1px);
          }

          &.active {
            background: #2563eb;
            color: #ffffff;
            border-color: #1d4ed8;

            .ai-spark-icon {
              color: #ffffff;
            }
          }

          .ai-spark-icon {
            font-size: 17px;
            width: 17px;
            height: 17px;
            color: #2563eb;
          }

          .ai-chip-pill {
            font-size: 0.68rem;
            padding: 1px 6px;
            border-radius: 10px;
            background: #2563eb;
            color: #ffffff;
            font-weight: 700;
            letter-spacing: 0.3px;
          }
        }
      }

      .breadcrumb-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;

        .live-branch-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 2px 8px;
          border-radius: 6px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          font-size: 0.74rem;
          font-weight: 600;
          color: #475569;

          mat-icon {
            font-size: 14px;
            width: 14px;
            height: 14px;
            color: #3b82f6;
          }
        }

        @media (max-width: 600px) {
          display: none;
        }
      }
    }

    .main-content {
      padding: 24px;
      background-color: #f8fafc;
      flex: 1 1 0;
      min-height: 0;
      overflow-y: auto;

      @media (max-width: 768px) {
        padding: 12px;
      }
    }

    @media print {
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        width: 100% !important;
        max-width: 100% !important;
      }

      .sidenav,
      .assistant-drawer,
      .header-toolbar,
      .brand-section,
      .nav-container,
      .enterprise-breadcrumb-bar,
      app-footer,
      .mat-drawer-backdrop,
      .quick-settings-drawer,
      .app-quick-settings-drawer,
      .sidebar-pwa-strip,
      .scroll-fab-dock,
      .mat-sidenav-backdrop,
      .mat-drawer-inner-container,
      .mat-drawer-side {
        display: none !important;
      }

      .sidenav-container,
      .mat-sidenav-container,
      .mat-sidenav-content,
      .main-content {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        min-height: 0 !important;
        height: auto !important;
        overflow: visible !important;
        background: #ffffff !important;
        margin: 0 !important;
        padding: 0 !important;
        left: 0 !important;
        right: 0 !important;
        transform: none !important;
        position: static !important;
      }

      .mat-sidenav-content {
        margin-left: 0 !important;
        margin-right: 0 !important;
      }

      .sidenav-container:not(.mobile-mode) > .mat-drawer-content.mat-sidenav-content,
      .sidenav-container.rail-mode:not(.mobile-mode) > .mat-drawer-content.mat-sidenav-content {
        margin-left: 0 !important;
        margin-right: 0 !important;
        width: 100% !important;
      }
    }
    app-footer {
      flex-shrink: 0;
      z-index: 10;
    }

    @keyframes globalScrollNudgeUp {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-2.5px); }
    }

    @keyframes globalScrollNudgeDown {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(2.5px); }
    }

    .scroll-fab-dock.global-scroll-dock {
      position: fixed;
      right: 6px;
      bottom: 56px;
      z-index: 90;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(8px);
      border: 1.5px solid #bfdbfe;
      box-shadow: 0 8px 24px -4px rgba(30, 64, 175, 0.22), 0 2px 6px rgba(15, 23, 42, 0.08);
      transition: bottom 0.25s ease, transform 0.2s ease, box-shadow 0.2s ease;

      .scroll-fab-divider {
        width: 20px;
        height: 1px;
        background: #dbeafe;
      }

      .scroll-fab-btn {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        border: none;
        background: #eff6ff;
        color: #1d4ed8;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        &:not(.active-dir) {
          background: #f8fafc;
          color: #94a3b8;
        }

        &.up-btn.active-dir mat-icon {
          animation: globalScrollNudgeUp 1.8s ease-in-out infinite;
        }

        &.down-btn.active-dir mat-icon {
          animation: globalScrollNudgeDown 1.8s ease-in-out infinite;
        }

        &:hover {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff;
          transform: scale(1.08);
          box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);

          mat-icon {
            animation: none;
          }
        }

        &:active {
          transform: scale(0.95);
        }
      }

      @media (max-width: 768px) {
        right: 4px;
        bottom: 60px;
        padding: 3px;
        .scroll-fab-btn {
          width: 30px;
          height: 30px;
          mat-icon { font-size: 19px; width: 19px; height: 19px; }
        }
      }
    }

    .rail-nav-list {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      width: 100%;
      padding: 8px 0;
    }

    .rail-nav-btn {
      width: 42px !important;
      height: 42px !important;
      padding: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      border-radius: 8px !important;
      background: transparent !important;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      .rail-icon-box {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--menu-accent-bg, #f1f5f9);
        color: var(--menu-accent-color, #475569);
        border: 1px solid var(--menu-accent-border, #e2e8f0);
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
          line-height: 19px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
      }

      &:hover .rail-icon-box {
        transform: scale(1.08);
        box-shadow: 0 4px 8px -2px rgba(15, 23, 42, 0.12);
        filter: brightness(0.97);
      }

      &.rail-active .rail-icon-box {
        background: var(--menu-active-bg, #2563eb) !important;
        color: #ffffff !important;
        border-color: var(--menu-active-bg, #2563eb) !important;
        box-shadow: 0 4px 10px -2px rgba(37, 99, 235, 0.45) !important;
        transform: scale(1.05);
      }
    }

    ::ng-deep .active-rail-sub {
      background: #eff6ff !important;
      color: #1d4ed8 !important;
      font-weight: 600 !important;

      mat-icon {
        color: #2563eb !important;
      }
    }

    .rail-footer-actions {
      border-top: 1px solid #e2e8f0;
      padding: 10px 6px 12px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      background: #f8fafc;
      flex-shrink: 0;

      .rail-footer-btn {
        width: 42px;
        height: 40px;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
        background: #ffffff;
        color: #2563eb;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        text-decoration: none;
        transition: all 0.18s ease;
        outline: none;

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        &:hover {
          background: #eff6ff;
          border-color: #93c5fd;
          transform: translateY(-1px);
          box-shadow: 0 3px 8px rgba(37, 99, 235, 0.12);
        }

        &.pwa-rail-btn {
          background: #eff6ff;
          border-color: #bfdbfe;
          color: #1d4ed8;
        }

        &.rail-active {
          background: #dbeafe;
          border-color: #60a5fa;
          color: #1e3a8a;
        }
      }
    }

    ::ng-deep .rail-calendar-flyout-menu.mat-mdc-menu-panel {
      min-width: 265px !important;
      max-width: 280px !important;
      border-radius: 12px !important;
      border: 1px solid #bfdbfe !important;
      box-shadow: 0 16px 36px -4px rgba(15, 23, 42, 0.2) !important;
      overflow: hidden !important;
      margin-left: 6px !important;
      background: #ffffff !important;

      .mat-mdc-menu-content {
        padding: 0 !important;
      }

      .rail-cal-header {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-bottom: 1px solid #bfdbfe;
        padding: 10px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;

        .cal-title {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #1e3a8a;
          font-size: 0.8rem;

          mat-icon {
            font-size: 17px;
            width: 17px;
            height: 17px;
            color: #2563eb;
          }
        }

        .cal-open-link {
          font-size: 0.7rem;
          font-weight: 700;
          color: #2563eb;
          text-decoration: none;
          background: #ffffff;
          padding: 2px 7px;
          border-radius: 6px;
          border: 1px solid #bfdbfe;

          &:hover {
            background: #dbeafe;
          }
        }
      }

      .rail-embedded-calendar {
        border-top: none !important;
        padding: 10px 12px !important;
        background: #ffffff !important;

        .calendar-controls, .calendar-legend {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .calendar-controls {
          color: #334155;
          font-size: 0.78rem;
          margin-bottom: 4px;
          button { width: 24px; height: 24px; line-height: 24px; padding: 0; color: #64748b; }
          mat-icon { font-size: 18px; width: 18px; height: 18px; line-height: 18px; }
        }
        .calendar-weekdays, .calendar-grid {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 3px;
        }
        .calendar-weekdays {
          margin: 4px 0 3px;
          text-align: center;
          color: #64748b;
          font-size: 0.62rem;
          font-weight: 700;
        }
        .calendar-day {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 0;
          height: 25px;
          border: 1px solid #e2e8f0;
          border-radius: 5px;
          background: #ffffff;
          color: #334155;
          font-family: inherit;
          font-size: 0.68rem;
          font-weight: 600;
          padding: 0;
          cursor: pointer;

          &.saturday { background: #eef2ff; color: #4338ca; border-color: #c7d2fe; }
          &.sunday { background: #fee2e2; color: #b91c1c; border-color: #fca5a5; }
          &.holiday { background: #fef3c7; color: #92400e; border-color: #f59e0b; font-weight: 800; box-shadow: inset 0 -2px 0 #d97706; }
          &.today { background: #2563eb; color: #ffffff; border-color: #1d4ed8; font-weight: 800; }
          &.today.holiday { background: #fef3c7; color: #92400e; border-color: #f59e0b; box-shadow: 0 0 0 2px #2563eb, inset 0 -2px 0 #d97706; }
        }
        .calendar-legend {
          justify-content: flex-start;
          gap: 10px;
          margin-top: 8px;
          color: #64748b;
          font-size: 0.62rem;
          span { display: inline-flex; align-items: center; gap: 4px; }
          i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
          .holiday-dot { background: #f59e0b; }
          .sunday-dot { background: #ef4444; }
          .saturday-dot { background: #6366f1; }
        }
      }
    }
  `],
})
export class LayoutComponent implements OnInit, AfterViewInit, OnDestroy {

  readonly router = inject(Router);
  private readonly secureRoute = inject(SecureRouteStateService);

  openOrnamentDuePartyLedger(partyId: string): void {
    this.secureRoute.navigate(['/ornaments/ledger'], { partyId });
  }
  @ViewChild('assistantDrawer') assistantDrawer!: MatSidenav;
  private routerSub?: Subscription;
  private menuSub?: Subscription;
  breadcrumbs = signal<Array<{ label: string; url?: string; icon?: string }>>([]);

  readonly translationService = inject(TranslationService);
  readonly presenceService = inject(PresenceService);
  readonly chatService = inject(ChatService);
  currentUser = this.authService.currentUser;

  getInitials(name?: string | null): string {
    if (!name) return 'U';
    const clean = name.replace(/[()[\]{}_-]/g, ' ').replace(/[^a-zA-Z0-9\s]/g, '').trim();
    const parts = clean.split(/\s+/).filter(p => p.length > 0);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  menuTree = signal<MenuItem[]>([]);
  menuReady = signal<boolean>(false);
  isMobile = signal<boolean>(
    typeof window !== 'undefined' ? window.innerWidth <= 960 : false
  );
  isRailMode = signal<boolean>(typeof window !== 'undefined' ? localStorage.getItem('imserp_sidebar_rail') === 'true' : false);
  activeExpandedPanelId = signal<string | null>(null);

  private dialog = inject(MatDialog);
  private ornamentsService = inject(OrnamentsService);
  ornamentsAlerts = signal<OrnamentDashboardDto | null>(null);

  ornamentsDueCustomers() {
    return (this.ornamentsAlerts()?.topCustomerReceivables || []).filter(c => Number(c.currentBalance || 0) > 0);
  }

  formatOrnamentsRupees(value?: number | null): string {
    return '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  loadOrnamentsAlerts(): void {
    if (!this.authService.isPureOrnamentsTenant() || !this.authService.currentUser()?.userId) {
      this.ornamentsAlerts.set(null);
      return;
    }
    this.ornamentsService.getDashboardSummary({
      branchId: this.authService.selectedBranchId(),
      days: 14
    }).subscribe({
      next: (res) => this.ornamentsAlerts.set(res),
      error: () => { }
    });
  }

  openOrnamentsBriefingModal(): void {
    const branchId = this.authService.selectedBranchId();
    const activeBranch = branchId ? this.activeBranches().find((b: BranchInfo) => b.id === branchId) : null;
    const branchLabel = activeBranch ? activeBranch.name : 'All Branches Consolidated';

    this.dialog.open(OrnamentsBriefingDialogComponent, {
      width: 'min(760px, 95vw)',
      maxWidth: '95vw',
      panelClass: 'imserp-modern-dialog',
      data: {
        summary: this.ornamentsAlerts(),
        branchId,
        branchLabel
      }
    });
  }

  openUniversalVoiceCopilot(): void {
    if (!this.authService.hasSchoolModule() && !this.authService.hasCoachingModule()) {
      return;
    }
    this.dialog.open(UniversalVoiceCopilotDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      disableClose: false
    });
  }

  @HostListener('window:keydown', ['$event'])
  handleGlobalVoiceShortcuts(event: KeyboardEvent): void {
    if (!this.authService.hasSchoolModule() && !this.authService.hasCoachingModule()) {
      return;
    }
    if ((event.altKey && event.key.toLowerCase() === 'v') || (event.ctrlKey && event.code === 'Space')) {
      event.preventDefault();
      this.openUniversalVoiceCopilot();
    }
  }

  openDuesAssistant(): void {
    this.assistantDrawer.open();
  }

  openExpressGateCheckIn(): void {
    this.dialog.open(ExpressGateCheckInDialogComponent, {
      width: 'min(700px, 95vw)',
      maxWidth: '95vw',
      height: 'min(680px, 90vh)',
      maxHeight: '90vh',
      panelClass: 'express-gate-dialog',
      autoFocus: false
    });
  }

  onToggleSidebar(drawer: MatSidenav): void {
    if (this.isMobile()) {
      drawer.toggle();
      return;
    }
    if (!drawer.opened) {
      drawer.open();
    }
    const nextState = !this.isRailMode();
    this.isRailMode.set(nextState);
    if (typeof window !== 'undefined') {
      localStorage.setItem('imserp_sidebar_rail', String(nextState));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
    }
  }

  updateActiveMenuPanel(url?: string): void {
    const currentUrl = (url || this.router.url || '').split('?')[0].split('#')[0].toLowerCase();
    const allParents = this.menuTree();
    if (!allParents || allParents.length === 0) return;

    // 1. Exact match on children
    const exactParent = allParents.find(p => p.children?.some(c => c.routeUrl && c.routeUrl.trim().toLowerCase() === currentUrl));
    if (exactParent) {
      this.activeExpandedPanelId.set(exactParent.id);
      return;
    }

    // 2. Exact match on direct item without children
    const exactDirect = allParents.find(p => (!p.children || p.children.length === 0) && p.routeUrl && p.routeUrl.trim().toLowerCase() === currentUrl);
    if (exactDirect) {
      this.activeExpandedPanelId.set(exactDirect.id);
      return;
    }

    // 3. Prefix matching: longest matching route
    let bestParentId: string | null = null;
    let longestMatchLen = 0;

    for (const p of allParents) {
      if (p.children && p.children.length > 0) {
        for (const c of p.children) {
          if (!c.routeUrl) continue;
          const r = c.routeUrl.trim().toLowerCase();
          if (r !== '/' && r !== '/dashboard' && currentUrl.startsWith(r + '/') && r.length > longestMatchLen) {
            longestMatchLen = r.length;
            bestParentId = p.id;
          }
        }
      }
    }

    if (bestParentId) {
      this.activeExpandedPanelId.set(bestParentId);
    }
  }

  isParentActive(item: MenuItem): boolean {
    return this.activeExpandedPanelId() === item.id;
  }

  onPanelOpened(id: string): void {
    this.activeExpandedPanelId.set(id);
  }

  onPanelClosed(id: string): void {
    if (this.activeExpandedPanelId() === id) {
      this.activeExpandedPanelId.set(null);
    }
  }

  // --- Dynamic Google Material 3 Menu Palettes ---
  private readonly materialMenuPalettes = [
    // 0. Indigo / Royal Blue (Executive / Dashboard)
    { bg: '#e0e7ff', color: '#4338ca', border: '#c7d2fe', activeBg: '#4f46e5', activeColor: '#ffffff', headerActiveBg: '#eef2ff', headerActiveBorder: '#c7d2fe', headerTitleColor: '#3730a3' },
    // 1. Teal (Structure / Operations / Batches)
    { bg: '#ccfbf1', color: '#0f766e', border: '#99f6e4', activeBg: '#0d9488', activeColor: '#ffffff', headerActiveBg: '#f0fdfa', headerActiveBorder: '#99f6e4', headerTitleColor: '#115e59' },
    // 2. Emerald / Green (Attendance / Positive / Live)
    { bg: '#dcfce7', color: '#15803d', border: '#bbf7d0', activeBg: '#16a34a', activeColor: '#ffffff', headerActiveBg: '#f0fdf4', headerActiveBorder: '#bbf7d0', headerTitleColor: '#166534' },
    // 3. Sky Blue / Cyan (Staff / People / HRMS)
    { bg: '#e0f2fe', color: '#0369a1', border: '#bae6fd', activeBg: '#0284c7', activeColor: '#ffffff', headerActiveBg: '#f0f9ff', headerActiveBorder: '#bae6fd', headerTitleColor: '#075985' },
    // 4. Purple / Violet (Faculty / Academics)
    { bg: '#f3e8ff', color: '#7e22ce', border: '#e9d5ff', activeBg: '#9333ea', activeColor: '#ffffff', headerActiveBg: '#faf5ff', headerActiveBorder: '#e9d5ff', headerTitleColor: '#6b21a8' },
    // 5. Amber / Golden Orange (Courses / Tests / Exams)
    { bg: '#fef3c7', color: '#b45309', border: '#fde68a', activeBg: '#d97706', activeColor: '#ffffff', headerActiveBg: '#fffbeb', headerActiveBorder: '#fde68a', headerTitleColor: '#92400e' },
    // 6. Rose / Ruby (Finance / Billing / Fees)
    { bg: '#ffe4e6', color: '#be123c', border: '#fecdd3', activeBg: '#e11d48', activeColor: '#ffffff', headerActiveBg: '#fff1f2', headerActiveBorder: '#fecdd3', headerTitleColor: '#9f1239' },
    // 7. Slate / Steel (Settings / Security / Admin)
    { bg: '#f1f5f9', color: '#334155', border: '#cbd5e1', activeBg: '#475569', activeColor: '#ffffff', headerActiveBg: '#f8fafc', headerActiveBorder: '#cbd5e1', headerTitleColor: '#1e293b' },
    // 8. Blue / Sapphire (Front Desk / Inquiries)
    { bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe', activeBg: '#2563eb', activeColor: '#ffffff', headerActiveBg: '#eff6ff', headerActiveBorder: '#bfdbfe', headerTitleColor: '#1e40af' },
    // 9. Warm Orange / Bronze (Inventory / Store / Goods)
    { bg: '#ffedd5', color: '#c2410c', border: '#fed7aa', activeBg: '#ea580c', activeColor: '#ffffff', headerActiveBg: '#fff7ed', headerActiveBorder: '#fed7aa', headerTitleColor: '#9a3412' },
    // 10. Fuchsia / Magenta (Chat / Messaging / Alerts)
    { bg: '#fae8ff', color: '#a21caf', border: '#f5d0fe', activeBg: '#c026d3', activeColor: '#ffffff', headerActiveBg: '#fdf4ff', headerActiveBorder: '#f5d0fe', headerTitleColor: '#86198f' },
    // 11. Cyan / Turquoise (Transport / Mobility / Fleet)
    { bg: '#cffafe', color: '#0e7490', border: '#a5f3fc', activeBg: '#0891b2', activeColor: '#ffffff', headerActiveBg: '#ecfeff', headerActiveBorder: '#a5f3fc', headerTitleColor: '#155e75' }
  ];

  private menuThemeCache = new Map<string, any>();

  getMenuColorTheme(item: MenuItem): any {
    if (!item) return this.materialMenuPalettes[0];
    const key = item.id || item.title || 'default';
    if (this.menuThemeCache.has(key)) {
      return this.menuThemeCache.get(key);
    }
    const theme = this.computeMenuColorTheme(item);
    this.menuThemeCache.set(key, theme);
    return theme;
  }

  private computeMenuColorTheme(item: MenuItem): any {
    const t = (item.title || '').toLowerCase().trim();

    // 1. Semantic Domain Matching (Smart recognition)
    if (t.includes('dashboard') || t.includes('home')) return this.materialMenuPalettes[0];
    if (t.includes('master') || t.includes('setup') || t.includes('structure')) return this.materialMenuPalettes[1];
    if (t.includes('attend') || t.includes('biometric') || t.includes('punch')) return this.materialMenuPalettes[2];
    if (t.includes('hrms') || t.includes('staff') || t.includes('employee') || t.includes('payroll')) return this.materialMenuPalettes[3];
    if (t.includes('faculty') || t.includes('teacher') || t.includes('lecture')) return this.materialMenuPalettes[4];
    if (t.includes('academic') || t.includes('syllabus') || t.includes('exam') || t.includes('test') || t.includes('homework')) return this.materialMenuPalettes[5];
    if (t.includes('coaching') || t.includes('batch')) return this.materialMenuPalettes[4];
    if (t.includes('finance') || t.includes('fee') || t.includes('account') || t.includes('payment') || t.includes('billing')) return this.materialMenuPalettes[6];
    if (t.includes('admin') || t.includes('setting') || t.includes('config') || t.includes('role')) return this.materialMenuPalettes[7];
    if (t.includes('front') || t.includes('desk') || t.includes('inquiry') || t.includes('visitor')) return this.materialMenuPalettes[8];
    if (t.includes('inventory') || t.includes('stock') || t.includes('store') || t.includes('kit') || t.includes('asset')) return this.materialMenuPalettes[9];
    if (t.includes('chat') || t.includes('message') || t.includes('communication') || t.includes('notice')) return this.materialMenuPalettes[10];
    if (t.includes('transport') || t.includes('fleet') || t.includes('bus') || t.includes('vehicle')) return this.materialMenuPalettes[11];
    if (t.includes('hostel') || t.includes('bed') || t.includes('room')) return this.materialMenuPalettes[1];
    if (t.includes('library') || t.includes('book')) return this.materialMenuPalettes[4];

    // 2. Deterministic Hash Fallback for any NEW or FUTURE Menu Item
    let hash = 0;
    const str = item.id ? (item.id + item.title) : (item.title || 'menu');
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    const index = Math.abs(hash) % this.materialMenuPalettes.length;
    return this.materialMenuPalettes[index];
  }
  headerSearch = '';
  headerSearchFocused = false;
  headerSearchResults: Array<{ title: string; route: string; icon: string }> = [];
  private readonly searchablePages = [
    { title: 'Dashboard', route: '/dashboard', icon: 'dashboard' },
    { title: 'My 360° Profile & Wall of Fame', route: '/students/my-profile', icon: 'military_tech' },
    { title: 'Class Timetable & Routine', route: '/students/timetable', icon: 'calendar_view_week' },
    { title: 'Classes & Sections (School)', route: '/school/classes', icon: 'domain' },
    { title: 'Period & Bell Timings Master', route: '/school/period-settings', icon: 'alarm_on' },
    { title: 'Students', route: '/students', icon: 'people' },
    { title: 'Student Attendance', route: '/students/attendance', icon: 'event_available' },
    { title: 'Batches', route: '/batches', icon: 'class' },
    { title: 'Subjects', route: '/subjects', icon: 'menu_book' },
    { title: 'Holiday Calendar', route: '/holidays', icon: 'event' },
    { title: 'Events & Celebrations', route: '/events', icon: 'celebration' },
    { title: 'Teacher Profiles', route: '/teachers', icon: 'badge' },
    { title: 'Teacher Reports', route: '/teachers/reports', icon: 'assessment' },
    { title: 'Staff & Faculty Attendance', route: '/teachers/attendance', icon: 'event_available' },
    { title: 'AI Face Attendance Scanner', route: '/attendance/ai-scanner', icon: 'camera_indoor' },
    { title: 'Attendance Reports', route: '/attendance/reports', icon: 'summarize' },
    { title: 'Biometric Devices', route: '/attendance/devices', icon: 'fingerprint' },
    { title: 'Shift & Policy Settings', route: '/attendance/settings', icon: 'settings_suggest' },
    { title: 'Fee Collection', route: '/fees', icon: 'payments' },
    { title: 'School Examinations & Marks', route: '/school/exams', icon: 'assignment' },
    { title: 'Student Promotion', route: '/students/promotion', icon: 'trending_up' },
    { title: 'Test Exams & Marks Entry', route: '/tests', icon: 'quiz' },
    { title: 'Coaching Tests & Test Series', route: '/coaching/tests', icon: 'quiz' },
    { title: 'Batch Activities & Clubs', route: '/coaching/activities', icon: 'sports_kabaddi' },
    { title: 'Ornaments Dashboard', route: '/ornaments/dashboard', icon: 'diamond' },
    { title: 'Ornaments Metal Rates & Catalog', route: '/ornaments/masters', icon: 'diamond' },
    { title: 'Ornaments Customers & Suppliers', route: '/ornaments/parties', icon: 'storefront' },
    { title: 'Ornaments Purchase Order & Return', route: '/ornaments/purchase', icon: 'shopping_cart' },
    { title: 'Ornaments Sales Billing & Return', route: '/ornaments/sales', icon: 'point_of_sale' },
    { title: 'Ornaments Vault Stock & History', route: '/ornaments/stock', icon: 'inventory_2' },
    { title: 'Ornaments Party Ledger', route: '/ornaments/ledger', icon: 'account_balance_wallet' },
    { title: 'Library Books Catalog', route: '/library/books', icon: 'local_library' },
    { title: 'Book Issue & Return Desk', route: '/library/circulation', icon: 'sync_alt' },
    { title: 'Library Shifts & Plans', route: '/library/plans', icon: 'schedule' },
    { title: 'Classrooms (Rooms)', route: '/rooms', icon: 'meeting_room' },
    { title: 'Branches Master', route: '/branches', icon: 'store' },
    { title: 'School Notices & Circulars', route: '/school/notices', icon: 'campaign' },
    { title: 'Transport & Fleet Management', route: '/transport', icon: 'directions_bus' },
    { title: 'Day Book (Daily Cash & Bank Journal)', route: '/finance/day-book', icon: 'auto_stories' },
    { title: 'Profit & Loss Statement', route: '/finance/profit-loss', icon: 'query_stats' },
    { title: 'Balance Sheet', route: '/finance/balance-sheet', icon: 'account_balance_wallet' },
    { title: 'Expense Vouchers', route: '/finance/expenses', icon: 'receipt_long' },
    { title: 'Chart of Accounts', route: '/finance/chart-of-accounts', icon: 'account_tree' },
    { title: 'Roles & Permissions', route: '/roles', icon: 'admin_panel_settings' },
    { title: 'Institutes & Tenants', route: '/admin/tenants', icon: 'corporate_fare' },
    { title: 'Subscription & Plan', route: '/subscription', icon: 'workspace_premium' },
    { title: 'Study Material & Question Bank Repository (Notes & PYQ)', route: '/study-materials', icon: 'auto_stories' },
    { title: 'Campus & Class Chat', route: '/chat', icon: 'forum' },
    { title: 'Developer Team & Technical Support', route: '/developer', icon: 'engineering' }
  ];

  readonly allQuickActionCatalog: Array<{ title: string; route: string; icon: string; color: string; roles?: string[] }> = [
    // Teacher / Faculty specific actions
    { title: 'Mark Daily Attendance', route: '/students/attendance', icon: 'how_to_reg', color: '#0284c7', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },
    { title: 'Homework & Daily Diary', route: '/school/homework', icon: 'auto_stories', color: '#2563eb', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },
    { title: 'School Examinations & Marks', route: '/school/exams', icon: 'assignment', color: '#7c3aed', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },
    { title: 'Apply Leave Application', route: '/teachers/leaves', icon: 'event_busy', color: '#d97706', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },
    { title: 'Request Salary Advance', route: '/teachers/advances', icon: 'account_balance_wallet', color: '#059669', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },
    { title: 'Batch Assignments', route: '/teachers/assignments', icon: 'assignment_ind', color: '#4f46e5', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },
    { title: 'Upload Notes & PYQs', route: '/study-materials', icon: 'auto_stories', color: '#8b5cf6', roles: ['Teacher', 'Faculty', 'Teacher / Faculty', 'ClassTeacher'] },

    // Student / Parent specific actions
    { title: 'My 360° Profile', route: '/students/my-profile', icon: 'military_tech', color: '#2563eb', roles: ['Student', 'Parent'] },
    { title: 'Class Timetable & Routine', route: '/students/timetable', icon: 'calendar_view_week', color: '#0ea5e9', roles: ['Student', 'Parent'] },
    { title: 'Download Notes & PYQ Bank', route: '/study-materials', icon: 'auto_stories', color: '#8b5cf6', roles: ['Student', 'Parent'] },
    { title: 'My Attendance Calendar', route: '/students/attendance', icon: 'calendar_month', color: '#0284c7', roles: ['Student', 'Parent'] },
    { title: 'My Homework Diary', route: '/school/homework', icon: 'auto_stories', color: '#7c3aed', roles: ['Student', 'Parent'] },
    { title: 'My Exam Results & Datesheet', route: '/my-exams', icon: 'assignment_turned_in', color: '#d97706', roles: ['Student', 'Parent'] },
    { title: 'Fee Receipts & Dues', route: '/my-fees', icon: 'receipt_long', color: '#059669', roles: ['Student', 'Parent'] },

    // Accountant actions
    { title: 'Day Book (Daily Cash Journal)', route: '/finance/day-book', icon: 'auto_stories', color: '#0ea5e9', roles: ['Accountant'] },
    { title: 'Fee Collection Desk', route: '/fees', icon: 'payments', color: '#059669', roles: ['Accountant'] },
    { title: 'Record Expense Voucher', route: '/finance/expenses', icon: 'receipt_long', color: '#d97706', roles: ['Accountant'] },
    { title: 'Profit & Loss Statement', route: '/finance/profit-loss', icon: 'query_stats', color: '#2563eb', roles: ['Accountant'] },
    { title: 'Balance Sheet', route: '/finance/balance-sheet', icon: 'account_balance_wallet', color: '#7c3aed', roles: ['Accountant'] },

    // Librarian actions
    { title: 'Book Issue & Return Desk', route: '/library/circulation', icon: 'sync_alt', color: '#2563eb', roles: ['Librarian'] },
    { title: 'Search Books Catalog', route: '/library/books', icon: 'local_library', color: '#059669', roles: ['Librarian'] },
    { title: 'Library Shifts & Plans', route: '/library/plans', icon: 'schedule', color: '#d97706', roles: ['Librarian'] },

    // Admin / Management / SuperAdmin actions
    { title: 'Register New Student', route: '/students', icon: 'person_add', color: '#2563eb', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },
    { title: 'Add Faculty / Staff', route: '/teachers', icon: 'badge', color: '#7c3aed', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },
    { title: 'Collect Student Fees', route: '/fees', icon: 'payments', color: '#059669', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },
    { title: 'Schedule School Exams', route: '/school/exams', icon: 'assignment', color: '#d97706', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },
    { title: 'Attendance Reports', route: '/attendance/reports', icon: 'summarize', color: '#4f46e5', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },
    { title: 'Mark Daily Attendance', route: '/students/attendance', icon: 'how_to_reg', color: '#0284c7', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },
    { title: 'Study Material & PYQs', route: '/study-materials', icon: 'auto_stories', color: '#8b5cf6', roles: ['SuperAdmin', 'InstituteAdmin', 'Admin'] },

    // Common fallback actions if permitted
    { title: 'School Notices & Circulars', route: '/school/notices', icon: 'campaign', color: '#0891b2' },
    { title: 'Holiday Calendar', route: '/holidays', icon: 'event', color: '#e11d48' }
  ];

  isRoutePermitted(route?: string | null): boolean {
    if (!route) return false;
    const target = route.trim().toLowerCase().split('?')[0];
    if ((target === '/chat' || target.startsWith('/chat/')) && !this.authService.hasSchoolModule() && !this.authService.hasCoachingModule()) {
      return false;
    }
    if (this.authService.isSuperAdmin()) return true;

    if (target === '/developer' || target === '/support' || target === '/about-developer' || target === '/developer-team') {
      return true;
    }

    const checkList = (items: MenuItem[]): boolean => {
      for (const item of items) {
        if (item.routeUrl) {
          const itemRoute = item.routeUrl.trim().toLowerCase().split('?')[0];
          if (itemRoute === target || target.startsWith(itemRoute + '/')) {
            return true;
          }
        }
        if (item.children && item.children.length > 0) {
          if (checkList(item.children)) return true;
        }
      }
      return false;
    };

    return checkList(this.menuTree());
  }

  isUpcomingBillingWindowActive(): boolean {
    const today = new Date();
    const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    return today.getDate() > (lastDayOfMonth - 7);
  }

  getUpcomingBillingCycleLabel(): string {
    const today = new Date();
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    return nextMonth.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
  }

  get permittedSearchablePages(): Array<{ title: string; route: string; icon: string }> {
    const list: Array<{ title: string; route: string; icon: string }> = [];
    const seen = new Set<string>();

    const traverse = (items: MenuItem[]) => {
      for (const item of items) {
        if (item.routeUrl) {
          const norm = item.routeUrl.trim().toLowerCase().split('?')[0];
          if (!seen.has(norm)) {
            seen.add(norm);
            list.push({
              title: item.title,
              route: item.routeUrl,
              icon: item.icon || 'arrow_forward'
            });
          }
        }
        if (item.children && item.children.length > 0) {
          traverse(item.children);
        }
      }
    };
    traverse(this.menuTree());

    for (const p of this.searchablePages) {
      const norm = p.route.trim().toLowerCase().split('?')[0];
      if (!seen.has(norm) && this.isRoutePermitted(norm)) {
        seen.add(norm);
        list.push(p);
      }
    }

    return list;
  }

  get dynamicQuickActions(): Array<{ title: string; route: string; icon: string; color: string }> {
    const userRole = this.currentUser()?.role || '';
    const userRoleLower = userRole.toLowerCase();

    // 1. Filter catalog items matching user role (or generic) AND permitted in menu
    const matched = this.allQuickActionCatalog.filter(action => {
      if (action.roles && action.roles.length > 0) {
        const roleMatches = action.roles.some(r => r.toLowerCase() === userRoleLower || userRoleLower.includes(r.toLowerCase()));
        if (!roleMatches) return false;
      }
      return this.isRoutePermitted(action.route);
    });

    if (matched.length > 0) {
      return matched.slice(0, 6);
    }

    // 2. Fallback: If no catalog action matched (e.g. custom role), pull top 5 permitted pages directly from menuTree!
    const fallbackList: Array<{ title: string; route: string; icon: string; color: string }> = [];
    const colors = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#0284c7', '#0891b2'];
    let cIdx = 0;
    for (const p of this.permittedSearchablePages) {
      if (p.route !== '/dashboard') {
        fallbackList.push({
          title: p.title,
          route: p.route,
          icon: p.icon || 'bolt',
          color: colors[cIdx % colors.length]
        });
        cIdx++;
        if (fallbackList.length >= 6) break;
      }
    }
    return fallbackList;
  }
  selectedBranchId = this.authService.selectedBranchId;
  activeBranches = signal<BranchInfo[]>(this.currentUser()?.branches || []);

  get isSuperAdmin(): boolean {
    return this.authService.isSuperAdmin();
  }

  get canSwitchBranches(): boolean {
    const role = (this.currentUser()?.role || '').toLowerCase();
    return role === 'superadmin' || role === 'instituteadmin' || this.authService.isSuperAdmin() || this.authService.isAdmin();
  }

  toggleLanguage(): void {
    this.translationService.toggleLanguage();
  }

  get branches(): BranchInfo[] {
    const list = this.activeBranches();
    if (list && list.length > 0) return list;
    return this.currentUser()?.branches || [];
  }

  getCurrentBranchLabel(): string {
    const selectedId = this.selectedBranchId();
    if (selectedId) {
      const b = this.branches.find(x => x.id === selectedId);
      if (b) return `${b.name} (${b.code})`;
    }
    if (this.isSuperAdmin) {
      return 'All Campuses Consolidated (Global Platform Scope)';
    }
    return this.currentUser()?.branchName || 'All Branches / Head Office';
  }

  getCurrentBranchCode(): string {
    const selectedId = this.selectedBranchId();
    if (selectedId) {
      const b = this.branches.find(x => x.id === selectedId);
      if (b) return b.code || b.name.substring(0, 4).toUpperCase();
    }
    if (this.isSuperAdmin) {
      return 'GLOBAL';
    }
    return this.currentUser()?.branchName ? 'MAIN' : 'ALL';
  }

  onSelectBranch(branch: BranchInfo | string | null): void {
    if (!branch) {
      this.authService.switchBranch(null, null);
    } else if (typeof branch === 'string') {
      const b = this.branches.find(x => x.id === branch);
      this.authService.switchBranch(branch, b?.tenantId || null);
    } else {
      this.authService.switchBranch(branch.id, branch.tenantId || null);
    }
    window.location.reload();
  }
  calendarMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  calendarWeekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  calendarMonth = new Date().getMonth();
  calendarYear = new Date().getFullYear();
  calendarLeadingBlanks: number[] = [];
  calendarDays: Array<{ day: number; date: string; isToday: boolean; isSaturday: boolean; isSunday: boolean; holiday?: HolidayDto }> = [];
  calendarHolidays: HolidayDto[] = [];
  isCalendarCollapsed = signal<boolean>(typeof window !== 'undefined' ? localStorage.getItem('imserp_calendar_collapsed') === 'true' : false);

  toggleCalendarCollapse(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    const nextState = !this.isCalendarCollapsed();
    this.isCalendarCollapsed.set(nextState);
    if (typeof window !== 'undefined') {
      localStorage.setItem('imserp_calendar_collapsed', String(nextState));
    }
  }

  // ── Progressive Web App (PWA) State & Controls ──
  deferredPrompt: any = null;
  canInstallPwa = signal<boolean>(false);
  isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  isAppInstalled = signal<boolean>(false);
  private confirmDialog = inject(ConfirmDialogService);

  @ViewChild('drawer') drawer!: MatSidenav;

  logoImgFailed = signal(false);
  headerLogoFailed = signal(false);
  userAvatarFailed = signal(false);
  private rawMenu: MenuItem[] = [];
  private lastMenuLoadedUserId: string | null = null;
  private readonly istTimeFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
  private readonly istDateFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  constructor(
    private authService: AuthService,
    private usersService: UsersService,
    private tenantService: TenantService,
    private branchService: BranchService,
    private menuService: MenuService,
    private idleTimeout: IdleTimeoutService,
    private breakpointObserver: BreakpointObserver,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    public copilotService: AiErpCopilotService,
    public smartBell: SmartBellService
  ) {
    effect(() => {
      const user = this.currentUser();
      if (user?.profilePhoto) {
        this.logoImgFailed.set(false);
        this.headerLogoFailed.set(false);
      }
      if (user?.userProfilePhoto) {
        this.userAvatarFailed.set(false);
      }
      const uid = user?.userId || null;
      if (uid && uid !== this.lastMenuLoadedUserId) {
        this.lastMenuLoadedUserId = uid;
        this.loadMenu(false);
      } else if (!uid) {
        this.lastMenuLoadedUserId = null;
      }
    });

    effect(() => {
      // Reactively re-filter menu when any module license is toggled
      this.authService.hasSchoolModule();
      this.authService.hasCoachingModule();
      this.authService.hasHostelModule();
      this.authService.hasLibraryModule();
      this.authService.hasTransportModule();
      this.authService.hasOrnamentsModule();

      if (this.rawMenu && this.rawMenu.length > 0) {
        let filtered = this.filterMenuByModules(this.rawMenu);
        if (this.authService.isStudentOrParent()) {
          filtered = this.adjustStudentMenu(filtered);
        }
        this.menuTree.set(filtered);
        this.updateBreadcrumbs(this.router.url);
      }
    });

    effect(() => {
      const isPureOrn = this.authService.isPureOrnamentsTenant();
      this.authService.selectedBranchId();
      this.currentUser()?.userId;

      if (isPureOrn) {
        this.loadOrnamentsAlerts();
      } else {
        this.ornamentsAlerts.set(null);
      }
    });
  }

  getInstituteLogoUrl(): string | null {
    return this.authService.getInstituteLogoUrl();
  }

  isDashboardRoute(): boolean {
    const u = (this.router.url || '').split('?')[0].split('#')[0].toLowerCase();
    if (this.authService.isPureOrnamentsTenant()) {
      return u === '/' || u === '/dashboard' || u === '/ornaments/dashboard';
    }
    return (u === '/' || u === '/dashboard') && !this.authService.isStudentOrParent() && !this.authService.isTeacher();
  }

  onLogoImgError(): void {
    this.logoImgFailed.set(true);
  }

  loadCurrentTenant(): void {
    this.tenantService.getCurrentTenant().subscribe({
      next: (t) => {
        if (t) {
          this.logoImgFailed.set(false);
          this.headerLogoFailed.set(false);
          this.authService.updateTenantProfile(
            t.profilePhoto,
            t.name,
            t.code,
            t.officialSeal,
            t.digitalSignature,
            t.officialSealsJson,
            t.digitalSignaturesJson
          );
          this.authService.updateTenantModules({
            hasSchoolModule: t.hasSchoolModule,
            hasCoachingModule: t.hasCoachingModule,
            hasHostelModule: t.hasHostelModule,
            hasLibraryModule: t.hasLibraryModule,
            hasTransportModule: t.hasTransportModule,
            hasOrnamentsModule: t.hasOrnamentsModule,
            licensedModules: t.licensedModules
          });
          this.loadMenu(false);
        }
      },
      error: () => { }
    });
  }

  onHeaderSearch(event: Event): void {
    this.headerSearch = (event.target as HTMLInputElement).value;
    const query = this.headerSearch.trim().toLowerCase();
    this.headerSearchResults = query
      ? this.permittedSearchablePages.filter(page => {
        return page.title.toLowerCase().includes(query) || page.route.toLowerCase().includes(query);
      }).slice(0, 8)
      : this.permittedSearchablePages.slice(0, 6);
  }

  onSearchFocus(): void {
    this.headerSearchFocused = true;
    const query = this.headerSearch.trim().toLowerCase();
    this.headerSearchResults = query
      ? this.permittedSearchablePages.filter(page => {
        return page.title.toLowerCase().includes(query) || page.route.toLowerCase().includes(query);
      }).slice(0, 8)
      : this.permittedSearchablePages.slice(0, 6);
  }

  @ViewChild('headerSearchInput') headerSearchInput?: ElementRef<HTMLInputElement>;
  private openSearchTimer?: ReturnType<typeof setTimeout>;
  private closeSearchTimer?: ReturnType<typeof setTimeout>;

  openAndFocusSearch(): void {
    if (this.closeSearchTimer) {
      clearTimeout(this.closeSearchTimer);
      this.closeSearchTimer = undefined;
    }
    if (this.headerSearchFocused) return;
    this.headerSearchFocused = true;
    this.onSearchFocus();
    if (this.openSearchTimer) clearTimeout(this.openSearchTimer);
    this.openSearchTimer = setTimeout(() => {
      this.headerSearchInput?.nativeElement?.focus();
    }, 50);
  }

  toggleSearch(event: MouseEvent): void {
    if (!this.headerSearchFocused) {
      event.stopPropagation();
      this.openAndFocusSearch();
    }
  }

  onSearchResultClick(event: MouseEvent): void {
    event.stopPropagation();
    if (this.openSearchTimer) {
      clearTimeout(this.openSearchTimer);
      this.openSearchTimer = undefined;
    }
    if (this.closeSearchTimer) {
      clearTimeout(this.closeSearchTimer);
      this.closeSearchTimer = undefined;
    }
    this.headerSearch = '';
    this.headerSearchFocused = false;
    this.headerSearchResults = [];
    this.headerSearchInput?.nativeElement?.blur();
  }

  closeHeaderSearchImmediate(event: MouseEvent): void {
    event.stopPropagation();
    if (this.openSearchTimer) {
      clearTimeout(this.openSearchTimer);
      this.openSearchTimer = undefined;
    }
    this.headerSearch = '';
    this.headerSearchFocused = false;
    this.headerSearchResults = [];
    this.headerSearchInput?.nativeElement?.blur();
  }

  closeHeaderSearch(): void {
    if (this.closeSearchTimer) clearTimeout(this.closeSearchTimer);
    this.closeSearchTimer = setTimeout(() => {
      this.headerSearchFocused = false;
    }, 250);
  }

  loadHeaderBranches(): void {
    if (!this.canSwitchBranches) return;
    this.branchService.getAllBranches(true).subscribe({
      next: (list) => {
        if (list && list.length > 0) {
          const branchInfos: BranchInfo[] = list.map(b => ({
            id: b.id,
            tenantId: b.tenantId,
            name: b.name,
            code: b.code,
            email: b.email,
            address: b.address,
            city: b.city,
            state: b.state,
            pincode: b.pincode,
            contactPhone: b.contactPhone,
            isMainBranch: b.isMainBranch,
            isActive: b.isActive,
            createdAt: b.createdAt
          }));
          this.activeBranches.set(branchInfos);
          this.authService.updateBranches(branchInfos);
        }
      },
      error: () => { }
    });
  }

  private onBeforeInstallPrompt = (e: any) => {
    this.deferredPrompt = e;
    this.canInstallPwa.set(true);
  };

  private onAppInstalled = () => {
    this.canInstallPwa.set(false);
    this.deferredPrompt = null;
    this.isAppInstalled.set(true);
  };

  private onWindowOnline = () => this.isOnline.set(true);
  private onWindowOffline = () => this.isOnline.set(false);

  ngOnInit(): void {
    this.hydrateCachedMenuImmediately();
    this.breakpointObserver.observe(['(max-width: 960px)']).subscribe((result) => {
      if (this.isMobile() !== result.matches) {
        setTimeout(() => {
          this.isMobile.set(result.matches);
          this.cdr.markForCheck();
        }, 0);
      }
    });

    // ── Progressive Web App (PWA) Event Handlers ──
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeinstallprompt', this.onBeforeInstallPrompt);
      window.addEventListener('appinstalled', this.onAppInstalled);
      window.addEventListener('online', this.onWindowOnline);
      window.addEventListener('offline', this.onWindowOffline);

      if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true) {
        this.isAppInstalled.set(true);
      }
    }

    this.updateBreadcrumbs(this.router.url);
    this.updateActiveMenuPanel(this.router.url);
    this.routerSub = this.router.events.pipe(filter((e: any) => e instanceof NavigationEnd)).subscribe((e: any) => {
      const url = e.urlAfterRedirects || e.url || this.router.url;
      this.updateBreadcrumbs(url);
      this.updateActiveMenuPanel(url);
      // Close search dropdown on every navigation
      if (this.openSearchTimer) {
        clearTimeout(this.openSearchTimer);
        this.openSearchTimer = undefined;
      }
      this.headerSearchFocused = false;
      this.headerSearch = '';
      this.headerSearchResults = [];
      this.headerSearchInput?.nativeElement?.blur();
      this.currentRouteUrl.set(url);
      this.scheduleScrollDockCheck(120);
    });
    this.currentRouteUrl.set(this.router.url);
    this.loadCurrentTenant();
    this.loadUserProfile();
    this.loadHeaderBranches();
    this.branchService.branchesChanged.subscribe(() => {
      this.loadHeaderBranches();
    });
    this.menuSub = this.menuService.menuChanged.subscribe(() => {
      if (this.authService.currentUser()?.userId) {
        this.loadMenu(true);
      }
    });
    this.loadMenu(true);
    this.loadCalendarHolidays();
    this.updateAnalogClock();
    this.ngZone.runOutsideAngular(() => {
      this.clockTimer = setInterval(() => {
        this.updateAnalogClock();
      }, 1000);
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('imserp-holidays-updated', this.onHolidaysUpdated);
      window.addEventListener('ornaments-ledger-updated', this.onOrnamentsLedgerUpdated);
      window.addEventListener('imserp-tenant-updated', this.onTenantUpdated);
    }
    this.idleTimeout.startMonitoring();
    this.presenceService.init();
    if (this.authService.hasSchoolModule() || this.authService.hasCoachingModule()) {
      this.chatService.initHub();
      this.chatService.loadConversations().subscribe({ error: () => { } });
    }
  }

  installPwa(): void {
    if (this.deferredPrompt) {
      this.deferredPrompt.prompt();
      this.deferredPrompt.userChoice.then((choiceResult: any) => {
        if (choiceResult && choiceResult.outcome === 'accepted') {
          this.canInstallPwa.set(false);
        }
        this.deferredPrompt = null;
      });
    } else {
      const instName = this.authService.getInstituteName() || 'Campus ERP';

      const messageEn = `<div class="pwa-install-guide">
  <p class="guide-intro">Install <strong>${instName}</strong> on your device for fast 1-click access, full-screen view, and native app experience:</p>
  <div class="platform-cards">
    <div class="platform-card desktop">
      <div class="platform-header desktop">
        <span class="platform-badge">💻 Windows / Mac (Chrome &amp; Edge)</span>
      </div>
      <div class="platform-steps">
        <div class="step-row">
          <span class="step-num">1</span>
          <span>Click the <strong class="action-key">Install</strong> icon in the address bar (top-right).</span>
        </div>
        <div class="step-row">
          <span class="step-num">2</span>
          <span>Or click <strong class="action-key">Menu (⋮)</strong> &gt; <strong class="action-key">Save and share</strong> &gt; <strong class="action-key">Install page as app</strong>.</span>
        </div>
      </div>
    </div>
    <div class="platform-card android">
      <div class="platform-header android">
        <span class="platform-badge">🤖 Android (Chrome)</span>
      </div>
      <div class="platform-steps">
        <div class="step-row">
          <span class="step-num">1</span>
          <span>Tap <strong class="action-key">Menu (⋮)</strong> at the top-right corner.</span>
        </div>
        <div class="step-row">
          <span class="step-num">2</span>
          <span>Select <strong class="action-key">Install app</strong> or <strong class="action-key">Add to Home screen</strong>.</span>
        </div>
      </div>
    </div>
    <div class="platform-card ios">
      <div class="platform-header ios">
        <span class="platform-badge">🍏 iPhone / iPad (Safari)</span>
      </div>
      <div class="platform-steps">
        <div class="step-row">
          <span class="step-num">1</span>
          <span>Tap the <strong class="action-key">Share ⎋</strong> button at the bottom navigation bar.</span>
        </div>
        <div class="step-row">
          <span class="step-num">2</span>
          <span>Scroll down and tap <strong class="action-key">Add to Home Screen</strong>, then tap <strong class="action-key">Add</strong>.</span>
        </div>
      </div>
    </div>
  </div>
</div>`;

      const messageHi = `<div class="pwa-install-guide">
  <p class="guide-intro">अपने मोबाइल या कंप्यूटर पर <strong>${instName}</strong> को 1-क्लिक एक्सेस और फुल-स्क्रीन अनुभव के लिए इंस्टॉल करें:</p>
  <div class="platform-cards">
    <div class="platform-card desktop">
      <div class="platform-header desktop">
        <span class="platform-badge">💻 Windows / Mac (Chrome व Edge)</span>
      </div>
      <div class="platform-steps">
        <div class="step-row">
          <span class="step-num">1</span>
          <span>ब्राउज़र एड्रेस बार (ऊपर दाईं ओर) में <strong class="action-key">Install</strong> आइकन पर क्लिक करें।</span>
        </div>
        <div class="step-row">
          <span class="step-num">2</span>
          <span>या <strong class="action-key">Menu (⋮)</strong> &gt; <strong class="action-key">Save and share</strong> &gt; <strong class="action-key">Install page as app</strong> चुनें।</span>
        </div>
      </div>
    </div>
    <div class="platform-card android">
      <div class="platform-header android">
        <span class="platform-badge">🤖 Android (Chrome)</span>
      </div>
      <div class="platform-steps">
        <div class="step-row">
          <span class="step-num">1</span>
          <span>ऊपर दाईं ओर <strong class="action-key">Menu (⋮)</strong> पर टैप करें।</span>
        </div>
        <div class="step-row">
          <span class="step-num">2</span>
          <span><strong class="action-key">Install app</strong> या <strong class="action-key">Add to Home screen</strong> चुनें।</span>
        </div>
      </div>
    </div>
    <div class="platform-card ios">
      <div class="platform-header ios">
        <span class="platform-badge">🍏 iPhone / iPad (Safari)</span>
      </div>
      <div class="platform-steps">
        <div class="step-row">
          <span class="step-num">1</span>
          <span>नीचे दिए गए <strong class="action-key">Share ⎋</strong> बटन पर टैप करें।</span>
        </div>
        <div class="step-row">
          <span class="step-num">2</span>
          <span>नीचे स्क्रॉल करके <strong class="action-key">Add to Home Screen</strong> पर टैप करें, फिर <strong class="action-key">Add</strong> दबाएं।</span>
        </div>
      </div>
    </div>
  </div>
</div>`;

      this.confirmDialog.bilingualAlert({
        titleEn: `Install ${instName}`,
        titleHi: `${instName} इंस्टॉल करें`,
        messageEn,
        messageHi,
        confirmTextEn: 'Got it (OK)',
        confirmTextHi: 'समझ गया (OK)',
        type: 'info'
      });
    }
  }

  @ViewChild('mainContentEl') mainContentEl?: ElementRef<HTMLElement>;
  canScrollUp = signal<boolean>(false);
  canScrollDown = signal<boolean>(false);
  private currentRouteUrl = signal<string>('');
  private scrollCheckTimer: any;
  private mainMutationObserver?: MutationObserver;

  @HostListener('window:resize')
  onWindowResizeForScrollDock(): void {
    this.scheduleScrollDockCheck(80);
  }

  shouldShowGlobalScrollDock(): boolean {
    const url = this.currentRouteUrl() || this.router.url || '';
    if (url.startsWith('/fees') || url.startsWith('/students')) {
      return false;
    }
    return this.canScrollUp() || this.canScrollDown();
  }

  ngAfterViewInit(): void {
    if (typeof MutationObserver !== 'undefined' && this.mainContentEl?.nativeElement) {
      this.mainMutationObserver = new MutationObserver(() => this.scheduleScrollDockCheck(120));
      this.mainMutationObserver.observe(this.mainContentEl.nativeElement, {
        childList: true,
        subtree: true
      });
    }
    this.scheduleScrollDockCheck(150);
  }

  scheduleScrollDockCheck(delayMs = 0): void {
    if (delayMs > 0) {
      if (this.scrollCheckTimer) clearTimeout(this.scrollCheckTimer);
      this.scrollCheckTimer = setTimeout(() => this.updateGlobalScrollIndicators(), delayMs);
    } else {
      this.updateGlobalScrollIndicators();
    }
  }

  private updateGlobalScrollIndicators(): void {
    const el = this.mainContentEl?.nativeElement || (document.querySelector('main.main-content') as HTMLElement | null);
    if (!el) return;
    const scrollTop = el.scrollTop;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const nextUp = scrollTop > 60;
    const nextDown = maxScroll > 60 && scrollTop < (maxScroll - 40);
    if (this.canScrollUp() !== nextUp || this.canScrollDown() !== nextDown) {
      this.ngZone.run(() => {
        this.canScrollUp.set(nextUp);
        this.canScrollDown.set(nextDown);
        this.cdr.markForCheck();
      });
    }
  }

  scrollMainToTop(): void {
    const el = this.mainContentEl?.nativeElement || (document.querySelector('main.main-content') as HTMLElement | null);
    if (el) {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  scrollMainToBottom(): void {
    const el = this.mainContentEl?.nativeElement || (document.querySelector('main.main-content') as HTMLElement | null);
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  }

  ngOnDestroy(): void {
    if (this.scrollCheckTimer) {
      clearTimeout(this.scrollCheckTimer);
      this.scrollCheckTimer = undefined;
    }
    this.mainMutationObserver?.disconnect();
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = undefined;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeinstallprompt', this.onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', this.onAppInstalled);
      window.removeEventListener('online', this.onWindowOnline);
      window.removeEventListener('offline', this.onWindowOffline);
      window.removeEventListener('imserp-holidays-updated', this.onHolidaysUpdated);
      window.removeEventListener('ornaments-ledger-updated', this.onOrnamentsLedgerUpdated);
      window.removeEventListener('imserp-tenant-updated', this.onTenantUpdated);
    }
    this.routerSub?.unsubscribe();
    this.menuSub?.unsubscribe();
    this.idleTimeout.stopMonitoring();
    this.presenceService.stopConnection();
    this.chatService.stopHub();
  }

  changeCalendarMonth(offset: number): void {
    const next = new Date(this.calendarYear, this.calendarMonth + offset, 1);
    this.calendarMonth = next.getMonth();
    this.calendarYear = next.getFullYear();
    this.loadCalendarHolidays();
  }

  readonly clockHourTicks = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  clockHourAngle = signal<number>(0);
  clockMinuteAngle = signal<number>(0);
  clockSecondAngle = signal<number>(0);
  istClockTooltip = signal<string>('IST Live Clock');
  private clockTimer: any;

  private updateAnalogClock(): void {
    const now = new Date();
    const istMs = now.getTime() + 5.5 * 3600 * 1000;
    const ist = new Date(istMs);
    const hrs = ist.getUTCHours() % 12;
    const mins = ist.getUTCMinutes();
    const secs = ist.getUTCSeconds();

    this.clockSecondAngle.set(secs * 6);
    this.clockMinuteAngle.set(mins * 6 + secs * 0.1);
    this.clockHourAngle.set(hrs * 30 + mins * 0.5);

    const timeText = this.istTimeFormatter.format(now);
    const dateText = this.istDateFormatter.format(now);
    this.istClockTooltip.set(`${timeText} IST • ${dateText}`);
  }

  private onHolidaysUpdated = (): void => {
    this.loadCalendarHolidays();
  };

  private onOrnamentsLedgerUpdated = (): void => {
    this.loadOrnamentsAlerts();
  };

  private onTenantUpdated = (): void => {
    this.loadCurrentTenant();
  };

  loadCalendarHolidays(): void {
    this.menuService.getHolidayCalendar(this.calendarYear, this.calendarMonth + 1).subscribe({
      next: holidays => {
        this.calendarHolidays = holidays || [];
        this.buildCalendar();
      },
      error: () => {
        this.calendarHolidays = [];
        this.buildCalendar();
      }
    });
  }

  buildCalendar(): void {
    const firstDay = new Date(this.calendarYear, this.calendarMonth, 1);
    const daysInMonth = new Date(this.calendarYear, this.calendarMonth + 1, 0).getDate();
    const today = new Date();
    this.calendarLeadingBlanks = Array.from({ length: firstDay.getDay() }, (_, index) => index);
    this.calendarDays = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const date = `${this.calendarYear}-${String(this.calendarMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dateObject = new Date(this.calendarYear, this.calendarMonth, day);
      return {
        day,
        date,
        isToday: today.getFullYear() === this.calendarYear && today.getMonth() === this.calendarMonth && today.getDate() === day,
        isSaturday: dateObject.getDay() === 6,
        isSunday: dateObject.getDay() === 0,
        holiday: this.calendarHolidays.find(holiday => date >= holiday.startDate.split('T')[0] && date <= holiday.endDate.split('T')[0])
      };
    });
  }

  getCalendarDayTooltip(day: { date: string; isSaturday: boolean; isSunday: boolean; holiday?: HolidayDto }): string {
    const parts: string[] = [];
    if (day.holiday) {
      parts.push(`${day.holiday.title} (${day.holiday.holidayType})`);
      if (day.holiday.description) parts.push(day.holiday.description);
      parts.push(`From ${this.formatCalendarDate(day.holiday.startDate)} to ${this.formatCalendarDate(day.holiday.endDate)}`);
    }
    if (day.isSunday) parts.push('Sunday Weekly Off');
    if (day.isSaturday) parts.push('Saturday');
    return parts.length > 0 ? parts.join(' | ') : this.formatCalendarDate(day.date);
  }

  formatCalendarDate(value: string): string {
    const date = new Date(`${value.split('T')[0]}T00:00:00`);
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  getPhotoUrl(photo?: string | null): string {
    return this.authService.resolveLogoUrl(photo) || '';
  }

  getUserPhoto(): string | null {
    const user = this.currentUser();
    if (!user) return null;
    return user.userProfilePhoto || null;
  }

  getUserInitials(): string {
    const raw = this.currentUser()?.fullName || this.currentUser()?.username || '';
    if (!raw) return 'U';
    const cleaned = raw.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
    const parts = cleaned.split(/\s+/).filter(p => p.length > 0);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return raw.slice(0, 2).toUpperCase();
  }

  onUserAvatarError(): void {
    this.userAvatarFailed.set(true);
  }

  getUserIdentityLine(): string {
    const user = this.currentUser();
    const identity = user?.identityTitle?.trim() || user?.role || 'Admin';
    const branch = this.getCurrentBranchLabel();
    return branch ? `${identity} \u2022 ${branch}` : identity;
  }

  getUserIdentitySubtitle(): string | null {
    const sub = this.currentUser()?.identitySubtitle?.trim();
    return sub ? sub : null;
  }

  getUserPhone(): string | null {
    const phone = this.currentUser()?.phoneNumber?.trim();
    return phone ? phone : null;
  }

  loadUserProfile(): void {
    if (this.authService.isLoggedIn()) {
      this.usersService.getCurrentUserProfile().subscribe({
        next: (profile) => {
          if (profile) {
            if (profile.profilePhoto) {
              this.userAvatarFailed.set(false);
            }
            this.authService.syncCurrentUserProfile({
              fullName: profile.fullName || this.currentUser()?.fullName,
              userProfilePhoto: profile.profilePhoto ?? this.currentUser()?.userProfilePhoto ?? null,
              phoneNumber: profile.phoneNumber ?? null,
              identityTitle: profile.identityTitle ?? null,
              identitySubtitle: profile.identitySubtitle ?? null
            });
          }
        },
        error: () => { }
      });
    }
  }

  onNavClick(drawer: MatSidenav): void {
    if (this.isMobile()) {
      drawer.close();
    }
  }

  getTenantModuleBadge(): string {
    const s = this.authService.hasSchoolModule();
    const c = this.authService.hasCoachingModule();
    const h = this.authService.hasHostelModule();
    const l = this.authService.hasLibraryModule();
    const t = this.authService.hasTransportModule();
    const o = this.authService.hasOrnamentsModule();

    const parts: string[] = [];
    if (s && c) parts.push('School + Coaching');
    else if (s) parts.push('School Edition');
    else if (c) parts.push('Coaching Edition');
    else if (o) parts.push('Ornaments ERP Edition');
    else parts.push('ERP Suite');

    if (h) parts.push('Hostel');
    if (l) parts.push('Library');
    if (t) parts.push('Transport');
    if (o && (s || c)) parts.push('Ornaments');

    return parts.join(' • ');
  }

  getHeaderTitle(): string {
    const s = this.authService.hasSchoolModule();
    const c = this.authService.hasCoachingModule();
    const o = this.authService.hasOrnamentsModule();
    if (o && !s && !c) return 'Ornaments & Jewellery ERP';
    if (s && c) return 'School + Coaching ERP';
    if (s && !c) return 'School ERP • Management System';
    if (!s && c) return 'School ERP • Coaching & Tuitions';
    return 'Enterprise ERP System';
  }

  filterMenuByModules(menu: MenuItem[]): MenuItem[] {
    const isSuperAdmin = this.authService.isSuperAdmin();
    const isAdmin = this.authService.isAdmin();
    const isAccountant = this.authService.isAccountant();
    const canAccessFinance = isSuperAdmin || isAdmin || isAccountant;
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const hasHostel = this.authService.hasHostelModule();
    const hasLibrary = this.authService.hasLibraryModule();
    const hasTransport = this.authService.hasTransportModule();
    const hasOrnaments = this.authService.hasOrnamentsModule();

    const moduleEntitlements: Record<string, boolean> = {
      'quick settings': false,
      school: hasSchool,
      coaching: hasCoaching,
      hostel: hasHostel,
      library: hasLibrary,
      transport: hasTransport,
      ornaments: hasOrnaments
    };

    const isModuleAllowed = (moduleName?: string): boolean => {
      const key = (moduleName || '').trim().toLowerCase();
      if (!key) return true;
      return key in moduleEntitlements ? moduleEntitlements[key] : true;
    };

    const isRouteAllowed = (url?: string, moduleName?: string): boolean => {
      if (!isModuleAllowed(moduleName)) return false;
      if (!url) return true;
      const lower = url.toLowerCase();

      // Quick Settings tabs are drawer permission items, NEVER sidebar navigation items
      if (lower.startsWith('/settings/quick')) {
        return false;
      }

      // Menu Management (/admin/menu-management) is strictly restricted to SuperAdmin platform
      if (!isSuperAdmin && (lower === '/admin/menu-management' || lower.includes('/menu-management'))) {
        return false;
      }

      // Finance & Accounts is strictly restricted to Admin & Accountant roles
      if (!canAccessFinance && lower.includes('/finance')) {
        return false;
      }

      if (!hasSchool && !hasCoaching && (lower.includes('/school/homework') || lower === '/chat' || lower.startsWith('/chat/'))) {
        return false;
      }
      if (!hasSchool && (lower.includes('/school/classes') || lower.includes('/school/exams') || lower.includes('/students/promotion') || lower.includes('/school/notices') || lower === '/activities')) {
        return false;
      }
      if (!hasOrnaments && lower.startsWith('/ornaments')) {
        return false;
      }
      if (!hasCoaching && (lower === '/batches' || lower === '/coaching' || lower.includes('/coaching/') || lower.startsWith('/study-materials'))) {
        return false;
      }
      if (!hasSchool && lower === '/tests') {
        return false;
      }
      if (!hasHostel && lower.includes('/hostel')) {
        return false;
      }
      if (!hasLibrary && lower.includes('/library')) {
        return false;
      }
      if (!hasTransport && lower.includes('/transport')) {
        return false;
      }
      return true;
    };

    return (menu || [])
      .filter(item => isModuleAllowed(item.module) && (!item.routeUrl || !item.routeUrl.toLowerCase().startsWith('/settings/quick')))
      .map(item => {
        if (item.children && item.children.length > 0) {
          const children = item.children.filter(c => isRouteAllowed(c.routeUrl, c.module));
          return { ...item, children };
        }
        return item;
      })
      .filter(item => {
        if (!item.children || item.children.length === 0) {
          return isRouteAllowed(item.routeUrl, item.module);
        }
        return item.children.length > 0;
      });
  }


  updateBreadcrumbs(rawUrl: string): void {
    const cleanUrl = (rawUrl || '/dashboard').split('?')[0].split('#')[0].trim();
    const cleanUrlLower = cleanUrl.toLowerCase();

    if (cleanUrlLower === '/' || cleanUrlLower === '/dashboard') {
      this.breadcrumbs.set([
        { label: 'Home', url: '/dashboard', icon: 'home' },
        { label: 'Executive Dashboard', icon: 'space_dashboard' }
      ]);
      return;
    }

    const items: Array<{ label: string; url?: string; icon?: string }> = [
      { label: 'Home', url: '/dashboard', icon: 'home' }
    ];

    const tree = this.menuTree();

    // 1. Pass 1: Look for an EXACT child route match in active menu tree
    for (const parent of tree) {
      if (parent.children && parent.children.length > 0) {
        const child = parent.children.find(c =>
          c.routeUrl && c.routeUrl.trim().toLowerCase() === cleanUrlLower
        );
        if (child) {
          items.push({ label: parent.title, icon: parent.icon });
          items.push({ label: child.title, url: child.routeUrl, icon: child.icon });
          this.breadcrumbs.set(items);
          return;
        }
      }
    }

    // 2. Pass 2: Look for an EXACT parent route match
    for (const parent of tree) {
      if ((!parent.children || parent.children.length === 0) && parent.routeUrl && parent.routeUrl.trim().toLowerCase() === cleanUrlLower) {
        items.push({ label: parent.title, url: parent.routeUrl, icon: parent.icon });
        this.breadcrumbs.set(items);
        return;
      }
    }

    // 3. Pass 3: Prefix matching (longest route match wins across children and parents)
    let bestMatch: { parent: MenuItem; child?: MenuItem; length: number } | null = null;
    for (const parent of tree) {
      if (parent.children && parent.children.length > 0) {
        for (const child of parent.children) {
          const childUrl = child.routeUrl?.trim().toLowerCase();
          if (childUrl && (cleanUrlLower === childUrl || cleanUrlLower.startsWith(childUrl + '/'))) {
            if (!bestMatch || childUrl.length > bestMatch.length) {
              bestMatch = { parent, child, length: childUrl.length };
            }
          }
        }
      } else if (parent.routeUrl) {
        const parentUrl = parent.routeUrl.trim().toLowerCase();
        if (cleanUrlLower === parentUrl || cleanUrlLower.startsWith(parentUrl + '/')) {
          if (!bestMatch || parentUrl.length > bestMatch.length) {
            bestMatch = { parent, length: parentUrl.length };
          }
        }
      }
    }

    if (bestMatch) {
      items.push({ label: bestMatch.parent.title, icon: bestMatch.parent.icon });
      if (bestMatch.child) {
        items.push({ label: bestMatch.child.title, url: bestMatch.child.routeUrl, icon: bestMatch.child.icon });
      }
      this.breadcrumbs.set(items);
      return;
    }

    // 4. Pass 4: If not directly in menu (e.g. sub-pages like reports, profiles, receipts, settings)
    const page = this.searchablePages.find(p => p.route.toLowerCase() === cleanUrlLower || cleanUrlLower.startsWith(p.route.toLowerCase() + '/'));
    if (page) {
      const seg1 = cleanUrlLower.split('/')[1];
      const categoryMap: Record<string, { label: string; icon: string }> = {
        students: { label: 'Academic Operations', icon: 'school' },
        school: { label: 'Academic Operations', icon: 'school' },
        teachers: { label: 'HRMS & Staff', icon: 'badge' },
        attendance: { label: 'Attendance Management', icon: 'event_available' },
        finance: { label: 'Finance & Accounts', icon: 'account_balance' },
        fees: { label: 'Finance & Accounts', icon: 'payments' },
        inventory: { label: 'Stock & Inventory', icon: 'inventory_2' },
        library: { label: 'Library Management', icon: 'local_library' },
        hostel: { label: 'Hostel Management', icon: 'hotel' },
        transport: { label: 'Transport & Fleet', icon: 'directions_bus' },
        admin: { label: 'Admin Settings', icon: 'settings' },
        roles: { label: 'Admin Settings', icon: 'admin_panel_settings' },
        users: { label: 'Admin Settings', icon: 'manage_accounts' },
        chat: { label: 'Campus Chat', icon: 'forum' },
        developer: { label: 'Support & Help', icon: 'engineering' },
        tests: { label: 'Faculty Operations', icon: 'school' }
      };
      if (categoryMap[seg1]) {
        items.push(categoryMap[seg1]);
      }
      items.push({ label: page.title, url: page.route, icon: page.icon });
    } else {
      // Fallback to URL path segments
      const segs = cleanUrl.split('/').filter(s => s.length > 0);
      segs.forEach((seg, i) => {
        const label = seg.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        const isLast = i === segs.length - 1;
        items.push({
          label,
          url: isLast ? undefined : '/' + segs.slice(0, i + 1).join('/')
        });
      });
    }

    this.breadcrumbs.set(items);
  }

  onParentCategoryClick(b: { label: string; url?: string; icon?: string }): void {
    const parent = this.menuTree().find(m => m.title === b.label);
    if (parent && parent.children && parent.children.length > 0 && parent.children[0].routeUrl) {
      this.router.navigate([parent.children[0].routeUrl]);
    }
  }

  private hydrateCachedMenuImmediately(): void {
    const cached = this.menuService.getMenuFromStorage();
    if (cached && cached.length > 0) {
      this.rawMenu = cached;
      let filtered = this.filterMenuByModules(cached);
      if (this.authService.isStudentOrParent()) {
        filtered = this.adjustStudentMenu(filtered);
      }
      this.menuTree.set(filtered);
      this.menuReady.set(true);
    }
  }

  loadMenu(forceRefresh: boolean = true): void {
    this.menuService.refreshMyPermissions().subscribe({ error: () => {} });
    this.menuService.getMyMenu(forceRefresh).subscribe({
      next: (menu) => {
        if (menu && menu.length > 0) {
          this.menuService.saveMenuToStorage(menu);
          this.rawMenu = menu;
          let filtered = this.filterMenuByModules(menu);
          if (this.authService.isStudentOrParent()) {
            filtered = this.adjustStudentMenu(filtered);
          }
          this.menuTree.set(filtered);
          this.menuReady.set(true);
          this.updateActiveMenuPanel();
          if (this.translationService.isHindi()) { this.translationService.retranslate(); }
        } else {
          this.applyCachedOrSafeMenu();
        }
      },
      error: (err) => {
        console.warn('[Layout] Could not fetch live menu from server, checking offline cache:', err);
        this.applyCachedOrSafeMenu();
      }
    });
  }

  private applyCachedOrSafeMenu(): void {
    const cached = this.menuService.getMenuFromStorage();
    if (cached && cached.length > 0) {
      this.rawMenu = cached;
      let filtered = this.filterMenuByModules(cached);
      if (this.authService.isStudentOrParent()) {
        filtered = this.adjustStudentMenu(filtered);
      }
      this.menuTree.set(filtered);
      this.menuReady.set(true);
      this.updateActiveMenuPanel();
      if (this.translationService.isHindi()) { this.translationService.retranslate(); }
    } else {
      const isStudent = this.authService.isStudentOrParent();
      const safeItems: MenuItem[] = [
        { id: '1', title: 'Dashboard', routeUrl: '/dashboard', icon: 'dashboard', sortOrder: 1, module: 'Main', isActive: true, children: [] },
        ...(isStudent ? [{ id: 'my-student-360', title: 'My 360° Profile & Wall of Fame', routeUrl: '/students/my-profile', icon: 'military_tech', sortOrder: 2, module: 'Master', isActive: true, children: [] }] : [])
      ];
      this.menuTree.set(safeItems);
      this.menuReady.set(true);
      this.updateActiveMenuPanel();
    }
  }

  private adjustStudentMenu(menu: MenuItem[]): MenuItem[] {
    const myProfileItem: MenuItem = {
      id: 'my-student-360',
      title: 'My 360° Profile & Wall of Fame',
      routeUrl: '/students/my-profile',
      icon: 'military_tech',
      sortOrder: 2,
      module: 'Master',
      isActive: true,
      children: []
    };

    let found = false;
    const updated = (menu || []).map(m => {
      if (m.children && m.children.length > 0) {
        const newChildren = m.children
          .filter(c => c.routeUrl !== '/fee-heads')
          .map(c => {
            if (c.routeUrl === '/students' || c.routeUrl === '/students/my-profile') {
              found = true;
              return { ...c, title: 'My 360° Profile & Wall of Fame', routeUrl: '/students/my-profile', icon: 'military_tech' };
            }
            if (c.routeUrl === '/fees') {
              return { ...c, title: 'My Fee Ledger & Receipts', routeUrl: '/my-fees', icon: 'receipt_long' };
            }
            if (c.routeUrl === '/school/exams') {
              return { ...c, title: 'My Exams & Datesheet', routeUrl: '/my-exams', icon: 'event_available' };
            }
            return c;
          });
        return { ...m, children: newChildren };
      }
      if (m.routeUrl === '/students' || m.routeUrl === '/students/my-profile') {
        found = true;
        return { ...m, title: 'My 360° Profile & Wall of Fame', routeUrl: '/students/my-profile', icon: 'military_tech' };
      }
      if (m.routeUrl === '/fees') {
        return { ...m, title: 'My Fee Ledger & Receipts', routeUrl: '/my-fees', icon: 'receipt_long' };
      }
      if (m.routeUrl === '/school/exams') {
        return { ...m, title: 'My Exams & Datesheet', routeUrl: '/my-exams', icon: 'event_available' };
      }
      return m;
    });

    if (!found) {
      updated.splice(1, 0, myProfileItem);
    }
    return updated;
  }

  logout() {
    this.authService.logout();
  }
}
