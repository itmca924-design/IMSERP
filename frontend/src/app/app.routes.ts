import { inject } from '@angular/core';
import { Routes, Router, CanActivateFn } from '@angular/router';
import { LayoutComponent } from './layout/layout.component';
import { authGuard } from './core/guards/auth.guard';
import { AuthService } from './core/services/auth.service';
import { MenuService } from './core/services/menu.service';
import { PeriodSettingsComponent } from './features/school/period-settings.component';
import { catchError, map, of } from 'rxjs';

// Security Guards for Administrative Desks

export const adminFeeDeskGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isStudentOrParent()) {
    router.navigate(['/my-fees']);
    return false;
  }
  return true;
};

export const adminExamDeskGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isStudentOrParent()) {
    router.navigate(['/my-exams']);
    return false;
  }
  return true;
};

export const menuManagementGuard: CanActivateFn = () => {
  const router = inject(Router);
  const authService = inject(AuthService);
  if (!authService.isSuperAdmin()) {
    return router.createUrlTree(['/dashboard']);
  }
  const menuService = inject(MenuService);
  return menuService.getMyMenu().pipe(
    map(menuItems => {
      const hasMenuManagement = menuItems.some(item =>
        item.routeUrl === '/admin/menu-management' ||
        item.children?.some(child => child.routeUrl === '/admin/menu-management')
      );
      return hasMenuManagement || router.createUrlTree(['/dashboard']);
    }),
    catchError(error => {
      console.error('Unable to verify menu management permissions.', error);
      return of(router.createUrlTree(['/dashboard']));
    })
  );
};

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('./features/public/privacy-policy.component').then(m => m.PrivacyPolicyComponent)
  },
  {
    path: 'receipt/:receiptNumber',
    loadComponent: () => import('./features/fees/public-receipt.component').then(m => m.PublicReceiptComponent)
  },
  {
    path: 'demand-bill/:studentId',
    loadComponent: () => import('./features/fees/public-demand-bill.component').then(m => m.PublicDemandBillComponent)
  },
  {
    path: 'pay/:invoiceId',
    loadComponent: () => import('./features/fees/public-invoice-pay.component').then(m => m.PublicInvoicePayComponent)
  },
  {
    path: 'apply-online',
    loadComponent: () => import('./features/admissions/public-admission-portal.component').then(m => m.PublicAdmissionPortalComponent)
  },
  {
    path: 'admissions/apply',
    redirectTo: 'apply-online',
    pathMatch: 'full'
  },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard-entry.component').then(m => m.DashboardEntryComponent)
      },
      {
        path: 'dashboard/briefing',
        loadComponent: () => import('./features/dashboard/principal-briefing.component').then(m => m.PrincipalBriefingComponent)
      },

      // Master Management
      {
        path: 'school/classes',
        loadComponent: () => import('./features/school/school-classes.component').then(m => m.SchoolClassesComponent)
      },
      {
        path: 'school/period-settings',
        component: PeriodSettingsComponent
      },
      {
        path: 'school/exams',
        canActivate: [adminExamDeskGuard],
        loadComponent: () => import('./features/school/school-exams.component').then(m => m.SchoolExamsComponent)
      },
      {
        path: 'branches',
        loadComponent: () => import('./features/branches/branches.component').then(m => m.BranchesComponent)
      },
      {
        path: 'batches',
        loadComponent: () => import('./features/batches/batches.component').then(m => m.BatchesComponent)
      },
      // Coaching Operations
      {
        path: 'coaching/batch-allocation',
        loadComponent: () => import('./features/coaching/coaching-batch-allocation.component').then(m => m.CoachingBatchAllocationComponent)
      },
      {
        path: 'coaching/attendance',
        loadComponent: () => import('./features/coaching/coaching-attendance.component').then(m => m.CoachingAttendanceComponent)
      },
      {
        path: 'coaching/tests',
        canActivate: [adminExamDeskGuard],
        data: { divisionMode: 'coaching' },
        loadComponent: () => import('./features/tests/tests.component').then(m => m.TestsComponent)
      },
      {
        path: 'coaching/timetable',
        loadComponent: () => import('./features/coaching/coaching-timetable.component').then(m => m.CoachingTimetableComponent)
      },
      {
        path: 'coaching/id-cards',
        loadComponent: () => import('./features/coaching/coaching-id-cards.component').then(m => m.CoachingIdCardsComponent)
      },
      {
        path: 'coaching/fee-vouchers',
        loadComponent: () => import('./features/coaching/coaching-fee-vouchers.component').then(m => m.CoachingFeeVouchersComponent)
      },
      {
        path: 'coaching/all-invoices',
        canActivate: [adminFeeDeskGuard],
        data: { divisionMode: 'coaching' },
        loadComponent: () => import('./features/fees/all-invoices-ledger.component').then(m => m.AllInvoicesLedgerComponent)
      },
      {
        path: 'coaching/analytics',
        loadComponent: () => import('./features/coaching/coaching-analytics.component').then(m => m.CoachingAnalyticsComponent)
      },
      {
        path: 'coaching/activities',
        data: { divisionMode: 'coaching' },
        loadComponent: () => import('./features/activities/activities.component').then(m => m.ActivitiesComponent)
      },
      // Ornaments & Jewellery ERP (100% Isolated Module)
      {
        path: 'ornaments/dashboard',
        loadComponent: () => import('./features/ornaments/ornaments-dashboard.component').then(m => m.OrnamentsDashboardComponent)
      },
      {
        path: 'ornaments/masters',
        loadComponent: () => import('./features/ornaments/ornaments-masters.component').then(m => m.OrnamentsMastersComponent)
      },
      {
        path: 'ornaments/parties',
        loadComponent: () => import('./features/ornaments/ornaments-parties.component').then(m => m.OrnamentsPartiesComponent)
      },
      {
        path: 'ornaments/purchase',
        loadComponent: () => import('./features/ornaments/ornaments-purchase.component').then(m => m.OrnamentsPurchaseComponent)
      },
      {
        path: 'ornaments/sales',
        loadComponent: () => import('./features/ornaments/ornaments-sales.component').then(m => m.OrnamentsSalesComponent)
      },
      {
        path: 'ornaments/stock',
        loadComponent: () => import('./features/ornaments/ornaments-stock.component').then(m => m.OrnamentsStockComponent)
      },
      {
        path: 'ornaments/stock-register',
        loadComponent: () => import('./features/ornaments/ornaments-stock-register.component').then(m => m.OrnamentsStockRegisterComponent)
      },
      {
        path: 'ornaments/ledger',
        loadComponent: () => import('./features/ornaments/ornaments-ledger.component').then(m => m.OrnamentsLedgerComponent)
      },
      {
        path: 'ornaments/payments',
        loadComponent: () => import('./features/ornaments/ornaments-payments.component').then(m => m.OrnamentsPaymentsComponent)
      },
      {
        path: 'rooms',
        loadComponent: () => import('./features/rooms/rooms.component').then(m => m.RoomsComponent)
      },
      {
        path: 'subjects',
        loadComponent: () => import('./features/subjects/subjects.component').then(m => m.SubjectsComponent)
      },
      {
        path: 'students',
        loadComponent: () => import('./features/students/students.component').then(m => m.StudentsComponent)
      },
      {
        path: 'students/retention',
        loadComponent: () => import('./features/students/student-retention.component').then(m => m.StudentRetentionComponent)
      },
      {
        path: 'students/my-profile',
        loadComponent: () => import('./features/students/my-student-profile.component').then(m => m.MyStudentProfileComponent)
      },
      {
        path: 'students/timetable',
        loadComponent: () => import('./features/students/student-timetable.component').then(m => m.StudentTimetableComponent)
      },
      {
        path: 'students/attendance',
        loadComponent: () => import('./features/students/student-attendance.component').then(m => m.StudentAttendanceComponent)
      },
      {
        path: 'students/leaves',
        loadComponent: () => import('./features/students/student-leaves.component').then(m => m.StudentLeavesComponent)
      },
      {
        path: 'students/gate-pass',
        loadComponent: () => import('./features/students/student-gate-pass.component').then(m => m.StudentGatePassComponent)
      },
      {
        path: 'students/gate-passes',
        redirectTo: 'students/gate-pass',
        pathMatch: 'full'
      },
      {
        path: 'students/promotion',
        loadComponent: () => import('./features/students/student-promotion.component').then(m => m.StudentPromotionComponent)
      },
      {
        path: 'holidays',
        loadComponent: () => import('./features/holidays/holidays.component').then(m => m.HolidaysComponent)
      },
      {
        path: 'events',
        loadComponent: () => import('./features/events/events.component').then(m => m.EventsComponent)
      },
      {
        path: 'activities',
        data: { divisionMode: 'school' },
        loadComponent: () => import('./features/activities/activities.component').then(m => m.ActivitiesComponent)
      },
      {
        path: 'school/homework',
        loadComponent: () => import('./features/school/homework-diary.component').then(m => m.HomeworkDiaryComponent)
      },
      {
        path: 'school/good-manners',
        loadComponent: () => import('./features/school/good-manners.component').then(m => m.GoodMannersComponent)
      },
      {
        path: 'school/monthly-performance',
        loadComponent: () => import('./features/school/monthly-performance.component').then(m => m.MonthlyPerformanceComponent)
      },
      {
        path: 'monthly-performance',
        redirectTo: 'school/monthly-performance',
        pathMatch: 'full'
      },
      {
        path: 'academic/monthly-performance',
        redirectTo: 'school/monthly-performance',
        pathMatch: 'full'
      },
      {
        path: 'school/notices',
        loadComponent: () => import('./features/school/school-notices.component').then(m => m.SchoolNoticesComponent)
      },
      {
        path: 'online-classes',
        loadComponent: () => import('./features/online-classes/online-classes.component').then(m => m.OnlineClassesComponent)
      },
      { path: 'live-classes', redirectTo: 'online-classes', pathMatch: 'full' },
      { path: 'school/online-classes', redirectTo: 'online-classes', pathMatch: 'full' },
      {
        path: 'students/enquiries',
        loadComponent: () => import('./features/students/admission-enquiries.component').then(m => m.AdmissionEnquiriesComponent)
      },
      {
        path: 'attendance/reports',
        loadComponent: () => import('./features/attendance/attendance-reports.component').then(m => m.AttendanceReportsComponent)
      },
      {
        path: 'attendance/ai-scanner',
        loadComponent: () => import('./features/attendance/ai-attendance-scanner.component').then(m => m.AiAttendanceScannerComponent)
      },
      {
        path: 'students/ai-attendance-scanner',
        loadComponent: () => import('./features/attendance/ai-attendance-scanner.component').then(m => m.AiAttendanceScannerComponent)
      },
      {
        path: 'attendance/devices',
        loadComponent: () => import('./features/attendance/biometric-devices.component').then(m => m.BiometricDevicesComponent)
      },
      {
        path: 'attendance/settings',
        loadComponent: () => import('./features/attendance/attendance-settings.component').then(m => m.AttendanceSettingsComponent)
      },

      // Teacher Module – 7 dedicated pages
      {
        path: 'teachers',
        loadComponent: () => import('./features/teachers/teacher-profiles.component').then(m => m.TeacherProfilesComponent)
      },
      {
        path: 'teachers/assignments',
        loadComponent: () => import('./features/teachers/teacher-assignments.component').then(m => m.TeacherAssignmentsComponent)
      },
      {
        path: 'teachers/attendance',
        loadComponent: () => import('./features/teachers/teacher-attendance.component').then(m => m.TeacherAttendanceComponent)
      },
      {
        path: 'teachers/salary',
        loadComponent: () => import('./features/teachers/teacher-salary.component').then(m => m.TeacherSalaryComponent)
      },
      {
        path: 'teachers/payments',
        loadComponent: () => import('./features/teachers/teacher-payments.component').then(m => m.TeacherPaymentsComponent)
      },
      {
        path: 'teachers/advances',
        loadComponent: () => import('./features/teachers/teacher-advances.component').then(m => m.TeacherAdvancesComponent)
      },
      {
        path: 'teachers/leaves',
        loadComponent: () => import('./features/teachers/teacher-leaves.component').then(m => m.TeacherLeavesComponent)
      },
      {
        path: 'teachers/reports',
        loadComponent: () => import('./features/teachers/teacher-reports.component').then(m => m.TeacherReportsComponent)
      },
      {
        path: 'teachers/fnf',
        loadComponent: () => import('./features/teachers/teacher-fnf.component').then(m => m.TeacherFnFComponent)
      },
      {
        path: 'teachers/promotions',
        loadComponent: () => import('./features/teachers/staff-promotions.component').then(m => m.StaffPromotionsComponent)
      },
      {
        path: 'teachers/substitution',
        loadComponent: () => import('./features/teachers/teacher-substitution.component').then(m => m.TeacherSubstitutionComponent)
      },
      {
        path: 'teachers/lesson-plans',
        loadComponent: () => import('./features/teachers/teacher-lesson-plans.component').then(m => m.TeacherLessonPlansComponent)
      },
      {
        path: 'teachers/copilot',
        loadComponent: () => import('./features/teachers/teacher-copilot.component').then(m => m.TeacherCopilotComponent)
      },

      // Academic Operations
      {
        path: 'fees',
        canActivate: [adminFeeDeskGuard],
        loadComponent: () => import('./features/fees/fees.component').then(m => m.FeesComponent)
      },
      {
        path: 'fees/all-invoices',
        canActivate: [adminFeeDeskGuard],
        data: { divisionMode: 'school' },
        loadComponent: () => import('./features/fees/all-invoices-ledger.component').then(m => m.AllInvoicesLedgerComponent)
      },
      {
        path: 'fees/fee-card',
        loadComponent: () => import('./features/fees/fee-card.component').then(m => m.FeeCardComponent)
      },
      {
        path: 'fees/concessions',
        canActivate: [adminFeeDeskGuard],
        loadComponent: () => import('./features/fees/fee-concessions.component').then(m => m.FeeConcessionsComponent)
      },
      {
        path: 'fees/yearly-collection',
        canActivate: [adminFeeDeskGuard],
        loadComponent: () => import('./features/fees/yearly-collection.component').then(m => m.YearlyCollectionComponent)
      },
      {
        path: 'my-fees',
        loadComponent: () => import('./features/fees/my-fees.component').then(m => m.MyFeesComponent)
      },
      // Student / Parent Portal - Exams & Datesheets
      {
        path: 'my-exams',
        loadComponent: () => import('./features/school/my-exams.component').then(m => m.MyExamsComponent)
      },
      {
        path: 'study-materials',
        loadComponent: () => import('./features/study-materials/study-materials.component').then(m => m.StudyMaterialsComponent)
      },
      {
        path: 'fee-heads',
        loadComponent: () => import('./features/fee-heads/fee-heads.component').then(m => m.FeeHeadsComponent)
      },
      {
        path: 'tests',
        canActivate: [adminExamDeskGuard],
        data: { divisionMode: 'school' },
        loadComponent: () => import('./features/tests/tests.component').then(m => m.TestsComponent)
      },
      {
        path: 'whatsapp',
        loadComponent: () => import('./features/whatsapp/whatsapp.component').then(m => m.WhatsAppLogsComponent)
      },

      // Library Management
      {
        path: 'library/books',
        loadComponent: () => import('./features/library/library-books.component').then(m => m.LibraryBooksComponent)
      },
      {
        path: 'library/circulation',
        loadComponent: () => import('./features/library/library-circulation.component').then(m => m.LibraryCirculationComponent)
      },
      {
        path: 'library/plans',
        loadComponent: () => import('./features/library/library-plans.component').then(m => m.LibraryPlansComponent)
      },
      { path: 'library', redirectTo: 'library/books', pathMatch: 'full' },

      // Hostel & Residential Management (School + Hostel & Coaching + Hostel)
      {
        path: 'hostel',
        loadComponent: () => import('./features/hostel/hostel-management.component').then(m => m.HostelManagementComponent)
      },

      // Transport & Fleet Management
      {
        path: 'transport',
        loadComponent: () => import('./features/transport/transport-management.component').then(m => m.TransportManagementComponent)
      },

      // Finance & Accounts (Day Book, Profit & Loss, Balance Sheet, Expenses, Chart of Accounts)
      {
        path: 'finance/day-book',
        loadComponent: () => import('./features/finance/day-book.component').then(m => m.DayBookComponent)
      },
      {
        path: 'finance/profit-loss',
        loadComponent: () => import('./features/finance/profit-loss.component').then(m => m.ProfitLossComponent)
      },
      {
        path: 'finance/balance-sheet',
        loadComponent: () => import('./features/finance/balance-sheet.component').then(m => m.BalanceSheetComponent)
      },
      {
        path: 'finance/expenses',
        loadComponent: () => import('./features/finance/expenses.component').then(m => m.ExpensesComponent)
      },
      {
        path: 'finance/chart-of-accounts',
        loadComponent: () => import('./features/finance/chart-of-accounts.component').then(m => m.ChartOfAccountsComponent)
      },
      {
        path: 'finance/fee-recovery-agent',
        loadComponent: () => import('./features/finance/fee-recovery-agent.component').then(m => m.FeeRecoveryAgentComponent)
      },
      {
        path: 'fees/recovery-agent',
        loadComponent: () => import('./features/finance/fee-recovery-agent.component').then(m => m.FeeRecoveryAgentComponent)
      },
      { path: 'finance', redirectTo: 'finance/profit-loss', pathMatch: 'full' },

      // Admin Settings
      {
        path: 'roles',
        loadComponent: () => import('./features/roles/roles.component').then(m => m.RolesComponent)
      },
      {
        path: 'admin/menu-management',
        canActivate: [menuManagementGuard],
        loadComponent: () => import('./features/menu-management/menu-management.component').then(m => m.MenuManagementComponent)
      },
      {
        path: 'users',
        loadComponent: () => import('./features/users/users.component').then(m => m.UsersComponent)
      },
      {
        path: 'admin/tenants',
        loadComponent: () => import('./features/tenants/tenants.component').then(m => m.TenantsComponent)
      },
      { path: 'tenants', redirectTo: 'admin/tenants', pathMatch: 'full' },
      {
        path: 'subscription',
        loadComponent: () => import('./features/subscription/subscription.component').then(m => m.SubscriptionComponent)
      },
      {
        path: 'admin/academic-workflow',
        loadComponent: () => import('./features/school/academic-workflow-settings.component').then(m => m.AcademicWorkflowSettingsComponent)
      },
      {
        path: 'chat',
        loadComponent: () => import('./features/chat/chat.component').then(m => m.ChatComponent)
      },

      // Front Desk — Visitor Book, Student Gate Pass, Infirmary, PTM & Grievances
      {
        path: 'front-desk/visitors',
        loadComponent: () => import('./features/front-desk/visitors.component').then(m => m.VisitorsComponent)
      },
      {
        path: 'front-desk/gate-passes',
        loadComponent: () => import('./features/front-desk/visitors.component').then(m => m.VisitorsComponent)
      },
      {
        path: 'front-desk/infirmary',
        loadComponent: () => import('./features/infirmary/infirmary.component').then(m => m.InfirmaryComponent)
      },
      {
        path: 'front-desk/ptm',
        loadComponent: () => import('./features/ptm/ptm-scheduler.component').then(m => m.PtmSchedulerComponent)
      },
      {
        path: 'front-desk/grievances',
        loadComponent: () => import('./features/grievances/grievance-helpdesk.component').then(m => m.GrievanceHelpdeskComponent)
      },
      { path: 'ptm', redirectTo: 'front-desk/ptm', pathMatch: 'full' },
      { path: 'grievances', redirectTo: 'front-desk/grievances', pathMatch: 'full' },
      { path: 'helpdesk', redirectTo: 'front-desk/grievances', pathMatch: 'full' },
      { path: 'infirmary', redirectTo: 'front-desk/infirmary', pathMatch: 'full' },
      { path: 'sick-bay', redirectTo: 'front-desk/infirmary', pathMatch: 'full' },
      { path: 'front-desk', redirectTo: 'front-desk/visitors', pathMatch: 'full' },

      // Inventory & Stock Management Module
      {
        path: 'inventory',
        loadComponent: () => import('./features/inventory/inventory.component').then(m => m.InventoryComponent)
      },
      {
        path: 'inventory/purchase-returns',
        loadComponent: () => import('./features/inventory/purchase-returns.component').then(m => m.PurchaseReturnsComponent)
      },
      {
        path: 'inventory/sale-returns',
        loadComponent: () => import('./features/inventory/sale-returns.component').then(m => m.SaleReturnsComponent)
      },
      {
        path: 'inventory/vendors',
        loadComponent: () => import('./features/inventory/vendor-ledger.component').then(m => m.VendorLedgerComponent)
      },
      { path: 'stock', redirectTo: 'inventory', pathMatch: 'full' },
      // Developer & Technical Architecture Team
      {
        path: 'developer',
        loadComponent: () => import('./features/developer/developer-team.component').then(m => m.DeveloperTeamComponent)
      },
      { path: 'developer-team', redirectTo: 'developer', pathMatch: 'full' },
      { path: 'support', redirectTo: 'developer', pathMatch: 'full' },
      { path: 'about-developer', redirectTo: 'developer', pathMatch: 'full' },

      // Route Aliases
      { path: 'period-settings', redirectTo: 'school/period-settings', pathMatch: 'full' },
      { path: 'school/periods', redirectTo: 'school/period-settings', pathMatch: 'full' },
      { path: 'periods', redirectTo: 'school/period-settings', pathMatch: 'full' },
      { path: 'school/period-timings', redirectTo: 'school/period-settings', pathMatch: 'full' },
      { path: 'period-timings', redirectTo: 'school/period-settings', pathMatch: 'full' },
      { path: 'school-exams', redirectTo: 'school/exams', pathMatch: 'full' },
      { path: 'homework-diary', redirectTo: 'school/homework', pathMatch: 'full' },
      { path: 'teacher-substitution', redirectTo: 'teachers/substitution', pathMatch: 'full' },
      { path: 'academic/study-materials', redirectTo: 'study-materials', pathMatch: 'full' },
      { path: 'pyq-bank', redirectTo: 'study-materials', pathMatch: 'full' },
      { path: 'notes', redirectTo: 'study-materials', pathMatch: 'full' },
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];
