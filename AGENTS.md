# IMSERP Project Rules & Guidelines

- **No Docker**: IMSERP must NEVER be containerized, moved to Docker, or run inside Docker containers.
- **Native / Local Environment**:
  - Backend must always run natively on the local Windows host via Visual Studio / `dotnet run` (Kestrel on local ports).
  - Frontend must always run natively via Angular CLI (`ng serve`).
  - Database runs locally on SQL Server.
- **Dialog & Popup Header Styling (Strict UI Rule)**:
  - NEVER use black, dark slate, or dark backgrounds for any popup / dialog header.
  - ALL popups and dialogs across the entire ERP must use the consistent light blue gradient header styling matching `generate-invoices-dialog`:
    - Header background: `background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);`
    - Header bottom border: `border-bottom: 1px solid #bfdbfe;`
    - Header icon box: `background: #2563eb; color: #ffffff; border-radius: 10px; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);`
    - Main Title: `color: #1e3a8a; font-weight: 700;`
    - Subtitle / Meta details: `color: #3b82f6;` (with `strong` tags in `#1e40af` or `#0f172a`)
    - Close button: `color: #64748b;` (hover `#1e293b`)
- **DateTime Display (Strict Timezone Rule)**:
  - ALWAYS display timestamps and datetimes in **Indian Standard Time (IST - Asia/Kolkata)**.
  - Never display raw UTC strings or rely on raw browser default date pipes without timezone.
  - Use the shared `[appIstDatetime]` directive (`src/app/shared/directives/ist-datetime.directive.ts`) or `localDatetime` pipe across the entire application for all date/time rendering.
- **Standard Page Width & Layout Rule (Strict UI Rule)**:
  - NEVER put custom padding (e.g., `padding: 24px; min-height: 100vh;`) on `:host` or artificial `max-width` constraints (e.g., `max-width: 1440px; margin: 0 auto;`) inside page components.
  - The outer `LayoutComponent` (`.main-content`) already manages layout padding (`padding: 24px`) and scrolling.
  - ALL page components across the ERP MUST use the uniform, standard full-width page layout matching `Profit & Loss`:
    ```scss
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
    ```
  - Controls, filters, decks, and tables must consistently use pure Angular Material styling (`mat-card`, `mat-form-field`, `mat-select`, `mat-button`, `mat-chip`, `mat-icon`) for a smooth, high-precision ERP experience.
- **Angular Material Reactive Forms Rule (Strict Frontend Rule)**:
  - NEVER use template-driven forms (`FormsModule`, `[(ngModel)]`) for filters, controls, search inputs, dialogs, or forms.
  - ALWAYS use **Angular Material Reactive Forms (`ReactiveFormsModule`, `FormGroup`, `FormControl`, `FormBuilder`)**:
    - Build filter decks and forms with `FormGroup` and typed `FormControl`s (`date`, `branchId`, `academicScope`, `voucherType`, `paymentMode`, `searchTerm`).
    - Bind templates via `[formGroup]="filterForm"` and `formControlName="..."`.
    - Handle reactive state updates cleanly via `valueChanges` or reactive handlers, ensuring clean architecture, testability, and enterprise-grade performance.
- **Strict Multi-Tenant & Multi-Branch Architecture (Core ERP Rule)**:
  - EVERYTHING across the entire ERP (Finance, Day Book, P&L, Balance Sheet, Fees, Admissions, Students, Faculty, Payroll, Attendance, Exams, Library, Hostel, Transport, Reports) MUST operate with dual-tier isolation:
    1. **Tenant Isolation**: Every database entity, query, insert, and update is strictly partitioned by `TenantId` (`_currentUser.TenantId`). Data from one tenant must NEVER be visible or accessible to another.
    2. **Branch-Wise Partitioning**:
       - ALWAYS include `BranchId` (`public Guid? BranchId { get; set; }` with `[ForeignKey("BranchId")] public Branch? Branch { get; set; }`) in every new database table / entity created. In SQL scripts, always define `[BranchId] UNIQUEIDENTIFIER NULL`.
       - Every frontend module, list, transaction screen, and report MUST support branch-wise operation: auto-syncing with the globally active branch (`authService.selectedBranchId()`), providing branch filters (individual branch vs. 'All Campuses Consolidated'), and passing `branchId` to backend APIs.
       - Backend API endpoints must strictly filter by `BranchId` when a branch context is active or requested.
- **Zero Hardcoding & 100% Multi-Tenant Dynamic Architecture (Permanent Core ERP Rule)**:
  - This ERP is an enterprise multi-tenant SaaS platform: **ABSOLUTELY ZERO HARDCODED STRINGS, NAMES, ADDRESSES, OR IDENTIFIERS ARE PERMITTED ANYWHERE.**
  - **Institute / Tenant Identity**: NEVER hardcode tenant names, institute names, campus names (e.g., 'Jnandeep Campus', 'Apex Academy', etc.), addresses (e.g., 'Anjani Parsa...'), contact numbers, emails, affiliation numbers, scope descriptions, or founder/director/signatory names (e.g., 'Pawan Rai') anywhere in frontend templates, TypeScript files, backend controllers, or SQL scripts.
  - **Dynamic Resolution**:
    - ALWAYS fetch institute details dynamically via `AuthService` (`authService.getInstituteName()`, `authService.currentUser()?.instituteName`) and backend `TenantService.getCurrentTenant()`.
    - ALWAYS fetch campus crest logos, official rubber seals, and digital signatures dynamically via `AuthService` (`getInstituteLogoUrl()`, `getOfficialSealUrl()`, `getDigitalSignatureUrl()`, `resolveLogoUrl()`).
    - ALWAYS bind director/authority signatories and designations dynamically from the authenticated user session (`currentUser()?.fullName`, role-based title), never static text.
    - ALWAYS bind campus addresses dynamically from active branch context (`user.branches` matching `selectedBranchId()` or `user.branchId`) or tenant profile. If not configured, hide the container gracefully (`*ngIf="branchAddress"`).
    - ALWAYS compute module scope tags dynamically from licensed tenant modules (`hasSchoolModule`, `hasCoachingModule`).
    - ALWAYS fetch dates, academic sessions, and financial years dynamically from active session state and backend APIs.
  - **Printables, Letterheads, WhatsApp & Circulars**: All official circulars, reports (including Finance P&L, Balance Sheet, Day Book, Ornaments Registers/Passbooks), statements, passbooks, invoices, receipts, admit cards, report cards, ID cards, vouchers, WhatsApp posters, and WhatsApp share messages MUST adapt 100% dynamically to the currently logged-in tenant:
    - NEVER hardcode generic placeholder headings like `IMSERP EDUCATIONAL INSTITUTION` on any print sheet.
    - ALWAYS bind the active tenant's dynamic **Logo (`authService.getInstituteLogoUrl()`)** (with a dynamic tenant-initials monogram crest fallback if no image has been uploaded yet), **Official Seal / Stamp (`authService.getOfficialSealUrl()` — automatically resolving Saved Seals Library `★ Default`)**, **Authorized Digital Signature (`authService.getDigitalSignatureUrl()` — automatically resolving Saved Signatures Library `★ Default`)**, **Institute Name (`authService.getInstituteName()`)**, and **Branch Address**, and wait for print images to finish loading before invoking `window.print()`.
  - **Dynamic Menus & Permissions**: ALL navigation links, menu items, action buttons, and feature access permissions MUST be dynamically driven by database `MenuItems` and `RolePermissions` architecture, never hardcoded in client logic.
- **No Snackbar Rule / Pure Angular Material Popup Standard (Strict UI Rule)**:
  - NEVER use `MatSnackBar`, toasts, or floating snackbar banners anywhere in the application.
  - ALWAYS use **Angular Material Dialogs / Popups (`ConfirmDialogService.alert()`, `ConfirmDialogService.confirm()`, or `MatDialog`)** for displaying all user messages, success feedback, error alerts, informational notices, and confirmations.
  - All popups must strictly maintain the standard light-blue gradient header styling.
- **Responsive UI Across All Devices (Strict UI Standard)**:
  - Every page, module, control deck, filter bar, KPI deck, table, dialog, and report MUST be 100% fully responsive across **Mobile (< 640px), Tablet (640px - 1024px), and Desktop (> 1024px)** with zero horizontal page overflow or right-edge button/card clipping.
  - Decks and filters must flex-wrap or switch to column layout on smaller screens with full-width search and control units.
  - CSS Grids containing tables, charts, or side panels MUST use `minmax(0, ...)` tracks (e.g. `minmax(0, 1.35fr) minmax(0, 1fr)`) and `min-width: 0` on grid/flex children (`panel-card`, `side-stack`), stacking cleanly to `minmax(0, 1fr)` on narrower laptop/tablet viewports; panel headers with action buttons must use `flex-wrap: wrap` and `flex-shrink: 0` on buttons so buttons/badges never collide or clip.
  - Tables must always be wrapped in `.table-responsive` (`overflow-x: auto; -webkit-overflow-scrolling: touch;`) with explicit column min-widths (`white-space: nowrap`) to avoid content squishing or clipping.
  - KPI grids must automatically adapt from 4 columns on large screens to 2 columns on tablets, and 1 column on mobile phones.
- **Strict Single Loader Rule (Strict UI Rule)**:
  - NEVER run multiple loading indicators simultaneously (e.g., do NOT combine `mat-progress-bar` with an overlay spinner, button loader, or search box spinner at the same time).
  - Across the entire application, ONLY ONE single, clean, prominent loader must ever be displayed on the screen for any data fetch, filter change, pagination, or page action.
- **Strict Coaching Batch Hierarchy Rule (Class ➔ Batches ➔ Students Cascade - Permanent ERP Rule)**:
  - In Coaching mode everywhere across the entire ERP (Promotion, Homework/Daily Diary, Attendance, Examinations/Tests, Fees, Timetable, Material, Reports, P1-P5 modules), **NEVER** expose an unbounded or flat list of coaching batches without Academic Class context.
  - ALWAYS bind **Academic Class (कक्षा)** first!
  - The coaching batches dropdown MUST cascade dynamically from the selected Academic Class (`b.classId === selectedClassId` or `All Classes`), and subsequent student dropdowns/rosters MUST bind to the selected batch.
  - In Promotion & Transition: Both **Source (Source Class ➔ Source Batch)** and **Destination (Target Class ➔ Target Batch)** must strictly follow this cascading hierarchy.
- **Tri-Modal Division Architecture (School + Coaching Hybrid, School Only, Coaching Only - Permanent SaaS Rule)**:
  - IMSERP is an enterprise multi-tenant education management platform natively supporting three operational division scopes across modules:
    1. **Hybrid Consolidated (School + Coaching Combined / All Divisions)**: Consolidates both school and coaching operations, financials, receivables, attendance, and rosters under one unified umbrella.
    2. **School Division Only**: Operates strictly on School students (`IsSchoolStudent = true`), academic classes (कक्षा), sections, and school-specific fee heads/dues.
    3. **Coaching Division Only**: Operates strictly on Coaching students (`IsCoachingStudent = true`), adhering to the strict Academic Class ➔ Coaching Batches cascading hierarchy.
  - All transaction modules, fee ledgers, recovery agents, reports, and analytical dashboards MUST cleanly provide this tri-modal division scope selector (`All/Hybrid`, `School`, `Coaching`) with user-friendly, responsive controls and dynamic tag indicators.
- **Standard Uniform Action Button Design Rule (Strict UI Rule)**:
  - ALL action buttons across pages, control strips, toolbars, and cards MUST use the uniform rounded / pill filled Angular Material styling (`color="primary" matButton="filled" class="action-btn"`, matching `Assign House`, `Load Sheet`, `Roster`, `Attendance`, `Add Area Column`).
  - NEVER mix boxy/outlined or inconsistent button styles alongside standard primary action buttons in toolbars or bulk-action strips.
- **Platform Core (`IMSERP`) vs School Product Brand (`SMSERP`) Naming Rule**:
  - NEVER rename internal `IMSERP` namespaces, `.csproj` / `.sln`, database, systemd service (`imserp-api`), VPS directories (`/var/www/imserp-api`, `/var/www/imserp-client`), Service Worker cache names (`imserp-*`), or storage/cookie keys (`imserp_*`) — renaming internal identifiers breaks saved sessions, caches, and deployment scripts.
  - Pre-login / unresolved-tenant default UI & PWA fallback branding intentionally uses **`SMSERP`** (`BrandingService.DEFAULT_TITLE`, `index.html`, `manifest.webmanifest`, `AuthController` fallback manifest), while logged-in / custom-domain sessions always resolve **100% dynamically** to the active customer's institute name and logo.




