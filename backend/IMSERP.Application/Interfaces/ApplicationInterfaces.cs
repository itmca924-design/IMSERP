using IMSERP.Domain.Entities;
using IMSERP.Application.DTOs;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace IMSERP.Application.Interfaces;

public interface IIMSERPDbContext
{
    DatabaseFacade Database { get; }
    DbSet<Tenant> Tenants { get; }
    DbSet<User> Users { get; }
    DbSet<RoleEntity> Roles { get; }
    DbSet<SubjectEntity> Subjects { get; }
    DbSet<ClassSubject> ClassSubjects { get; }
    DbSet<MenuItem> MenuItems { get; }
    DbSet<RolePermission> RolePermissions { get; }
    DbSet<Batch> Batches { get; }
    DbSet<Student> Students { get; }
    DbSet<StudentAttendance> StudentAttendances { get; }
    DbSet<AttendanceSettings> AttendanceSettings { get; }
    DbSet<AutomationSettings> AutomationSettings { get; }
    DbSet<BiometricDevice> BiometricDevices { get; }
    DbSet<BiometricDeviceModel> BiometricDeviceModels { get; }
    DbSet<BiometricEventLog> BiometricEventLogs { get; }
    DbSet<FeeInvoice> FeeInvoices { get; }
    DbSet<FeePayment> FeePayments { get; }
    DbSet<Test> Tests { get; }
    DbSet<TestMarks> TestMarks { get; }
    DbSet<CoachingQuestionPaper> CoachingQuestionPapers { get; }
    DbSet<TenantAiConfig> TenantAiConfigs { get; }
    DbSet<CoachingExamHallAllocation> CoachingExamHallAllocations { get; }
    DbSet<CoachingExamSeatAllocation> CoachingExamSeatAllocations { get; }
    DbSet<WhatsAppLog> WhatsAppLogs { get; }
    DbSet<Teacher> Teachers { get; }
    DbSet<StaffDepartment> StaffDepartments { get; }
    DbSet<StaffClassification> StaffClassifications { get; }
    DbSet<StaffDesignation> StaffDesignations { get; }
    DbSet<TeacherBatchAssignment> TeacherBatchAssignments { get; }
    DbSet<TeacherAttendance> TeacherAttendances { get; }
    DbSet<TeacherSalary> TeacherSalaries { get; }
    DbSet<TeacherSalaryPayment> TeacherSalaryPayments { get; }
    DbSet<TeacherSalaryAdvance> TeacherSalaryAdvances { get; }
    DbSet<StaffPromotionIncrement> StaffPromotionIncrements { get; }
    DbSet<Branch> Branches { get; }
    DbSet<Room> Rooms { get; }
    DbSet<TeacherLeave> TeacherLeaves { get; }
    DbSet<TeacherAttendanceRegularization> TeacherAttendanceRegularizations { get; }
    DbSet<StudentAttendanceRegularization> StudentAttendanceRegularizations { get; }
    DbSet<TeacherPayrollMonthLock> TeacherPayrollMonthLocks { get; }
    DbSet<TeacherLeaveAccrualLog> TeacherLeaveAccrualLogs { get; }
    DbSet<LeaveAndAttendancePolicySettings> LeaveAndAttendancePolicies { get; }
    DbSet<StaffAppraisalPolicySettings> StaffAppraisalPolicies { get; }
    DbSet<Holiday> Holidays { get; }
    DbSet<HolidayCategory> HolidayCategories { get; }
    DbSet<SchoolEvent> SchoolEvents { get; }
    DbSet<EventPhoto> EventPhotos { get; }
    DbSet<SchoolClass> SchoolClasses { get; }
    DbSet<SchoolSection> SchoolSections { get; }
    DbSet<LibraryBook> LibraryBooks { get; }
    DbSet<BookCopy> BookCopies { get; }
    DbSet<LibraryCirculation> LibraryCirculations { get; }
    DbSet<LibrarySetting> LibrarySettings { get; }
    DbSet<LibraryMembershipPlan> LibraryMembershipPlans { get; }
    DbSet<FeeHead> FeeHeads { get; }
    DbSet<ClassFeeStructure> ClassFeeStructures { get; }
    DbSet<FeeInvoiceItem> FeeInvoiceItems { get; }
    DbSet<Hostel> Hostels { get; }
    DbSet<HostelRoom> HostelRooms { get; }
    DbSet<HostelBed> HostelBeds { get; }
    DbSet<HostelAllocation> HostelAllocations { get; }
    DbSet<HostelGatePass> HostelGatePasses { get; }
    DbSet<HostelAttendance> HostelAttendances { get; }
    DbSet<StudentPromotionHistory> StudentPromotionHistories { get; }
    DbSet<ExamSetting> ExamSettings { get; }
    DbSet<TeacherFnFSettlement> TeacherFnFSettlements { get; }
    DbSet<TeacherSubstitution> TeacherSubstitutions { get; }
    DbSet<TeacherLessonPlan> TeacherLessonPlans { get; }
    DbSet<TeacherDocument> TeacherDocuments { get; }
    DbSet<StudentDocument> StudentDocuments { get; }
    // Transport module
    DbSet<TransportDriver> TransportDrivers { get; }
    DbSet<TransportVehicle> TransportVehicles { get; }
    DbSet<TransportRoute> TransportRoutes { get; }
    DbSet<TransportRouteStop> TransportRouteStops { get; }
    DbSet<TransportAllocation> TransportAllocations { get; }
    DbSet<TransportAttendance> TransportAttendances { get; }
    DbSet<CampusGatePass> CampusGatePasses { get; }
    // Finance & Accounting module
    DbSet<ExpenseCategory> ExpenseCategories { get; }
    DbSet<ExpenseVoucher> ExpenseVouchers { get; }
    DbSet<AccountLedger> AccountLedgers { get; }
    DbSet<StudentHomework> StudentHomeworks { get; }
    DbSet<StudentHomeworkSubmission> StudentHomeworkSubmissions { get; }
    DbSet<DailyStudentDiary> DailyStudentDiaries { get; }
    DbSet<DailyStudentBehaviour> DailyStudentBehaviours { get; }
    DbSet<StudentMonthlyEvaluation> StudentMonthlyEvaluations { get; }
    DbSet<AdmissionEnquiry> AdmissionEnquiries { get; }
    DbSet<SchoolNotice> SchoolNotices { get; }
    DbSet<StudentLeave> StudentLeaves { get; }
    // Front Desk module
    DbSet<VisitorLog> VisitorLogs { get; }
    DbSet<StudentGatePass> StudentGatePasses { get; }
    // Student 360 Enhancements
    DbSet<StudentAchievement> StudentAchievements { get; }
    DbSet<StudentDisciplinaryRecord> StudentDisciplinaryRecords { get; }
    DbSet<StudentPtmRecord> StudentPtmRecords { get; }
    DbSet<StudentHealthRecord> StudentHealthRecords { get; }
    DbSet<StudentSibling> StudentSiblings { get; }
    DbSet<StudentFeeConcession> StudentFeeConcessions { get; }
    DbSet<StudentFeeOverride> StudentFeeOverrides { get; }
    DbSet<FeeMonthExemption> FeeMonthExemptions { get; }
    DbSet<AdmissionOfferCampaign> AdmissionOfferCampaigns { get; }
    DbSet<AdmissionOfferSlab> AdmissionOfferSlabs { get; }
    DbSet<AdmissionOfferRedemption> AdmissionOfferRedemptions { get; }
    DbSet<CashierDayClosing> CashierDayClosings { get; }
    DbSet<StudentFeeRefund> StudentFeeRefunds { get; }
    DbSet<StudyMaterial> StudyMaterials { get; }
    DbSet<SchoolPeriodSlot> SchoolPeriodSlots { get; }
    DbSet<SmartBellSetting> SmartBellSettings { get; }
    DbSet<SchoolActivityType> SchoolActivityTypes { get; }
    DbSet<ChatConversation> ChatConversations { get; }
    DbSet<ChatParticipant> ChatParticipants { get; }
    DbSet<ChatMessage> ChatMessages { get; }
    // Inventory & Store module
    DbSet<InventoryCategory> InventoryCategories { get; }
    DbSet<InventoryItem> InventoryItems { get; }
    DbSet<InventoryVendor> InventoryVendors { get; }
    DbSet<InventoryInward> InventoryInwards { get; }
    DbSet<InventoryInwardItem> InventoryInwardItems { get; }
    DbSet<InventoryOutward> InventoryOutwards { get; }
    DbSet<InventoryOutwardItem> InventoryOutwardItems { get; }
    DbSet<InventoryStockAdjustment> InventoryStockAdjustments { get; }
    DbSet<InventoryPurchaseReturn> InventoryPurchaseReturns { get; }
    DbSet<InventoryPurchaseReturnItem> InventoryPurchaseReturnItems { get; }
    DbSet<InventorySaleReturn> InventorySaleReturns { get; }
    DbSet<InventorySaleReturnItem> InventorySaleReturnItems { get; }
    DbSet<InventoryVendorPayment> InventoryVendorPayments { get; }
    DbSet<InventoryBillSequence> InventoryBillSequences { get; }
    DbSet<InfirmaryVisit> InfirmaryVisits { get; }
    DbSet<PtmSession> PtmSessions { get; }
    DbSet<PtmBooking> PtmBookings { get; }
    DbSet<GrievanceTicket> GrievanceTickets { get; }
    DbSet<GrievanceComment> GrievanceComments { get; }
    DbSet<FeeRecoveryPlan> FeeRecoveryPlans { get; }
    DbSet<FeePromiseToPay> FeePromisesToPay { get; }
    DbSet<CustomFieldDefinition> CustomFieldDefinitions { get; }
    DbSet<SubscriptionPlanConfig> SubscriptionPlanConfigs { get; }
    DbSet<SchoolHouse> SchoolHouses { get; }
    DbSet<CoCurricularActivity> CoCurricularActivities { get; }
    DbSet<StudentActivityEnrollment> StudentActivityEnrollments { get; }
    DbSet<StudentActivityAttendance> StudentActivityAttendances { get; }
    DbSet<StudentCoScholasticGrade> StudentCoScholasticGrades { get; }

    // Ornaments ERP (Separate 'orn' Schema)
    DbSet<OrnamentMetalRate> OrnamentMetalRates { get; }
    DbSet<OrnamentCategory> OrnamentCategories { get; }
    DbSet<OrnamentRack> OrnamentRacks { get; }
    DbSet<OrnamentItem> OrnamentItems { get; }
    DbSet<OrnamentParty> OrnamentParties { get; }
    DbSet<OrnamentPurchaseOrder> OrnamentPurchaseOrders { get; }
    DbSet<OrnamentPurchaseOrderItem> OrnamentPurchaseOrderItems { get; }
    DbSet<OrnamentPurchaseReturn> OrnamentPurchaseReturns { get; }
    DbSet<OrnamentPurchaseReturnItem> OrnamentPurchaseReturnItems { get; }
    DbSet<OrnamentSalesOrder> OrnamentSalesOrders { get; }
    DbSet<OrnamentSalesOrderItem> OrnamentSalesOrderItems { get; }
    DbSet<OrnamentSaleReturn> OrnamentSaleReturns { get; }
    DbSet<OrnamentSaleReturnItem> OrnamentSaleReturnItems { get; }
    DbSet<OrnamentStockMovement> OrnamentStockMovements { get; }
    DbSet<OrnamentPartyLedger> OrnamentPartyLedgers { get; }
    DbSet<OrnamentBillSequence> OrnamentBillSequences { get; }
    DbSet<GeoDirectoryEntry> GeoDirectoryEntries { get; }
    DbSet<OnlineClassSession> OnlineClassSessions { get; }
    DbSet<OnlineClassAttendance> OnlineClassAttendances { get; }
    DbSet<OnlineClassChatMessage> OnlineClassChatMessages { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}

public record WhatsAppDispatchResultDto(
    bool Success,
    bool SentViaMeta,
    int? HttpStatusCode,
    int? MetaErrorCode,
    int? MetaErrorSubcode,
    string? ErrorSummary,
    string? RawMetaResponse,
    bool ShouldAbortBatch,
    string? Wamid);

public interface IWhatsAppService
{
    Task<bool> SendFeeReceiptAsync(Guid tenantId, string recipientPhone, string studentName, string receiptNo, decimal amount, decimal balanceDue, string? receiptUrl = null);
    Task<bool> SendFeeReminderAsync(Guid tenantId, string recipientPhone, string studentName, string invoiceNo, decimal amountDue, DateTime dueDate);
    Task<bool> SendFeeDueWithVoiceAsync(
        Guid tenantId,
        string recipientPhone,
        string studentName,
        string? parentName,
        string? className,
        string invoiceNo,
        decimal amountDue,
        DateTime dueDate,
        string? upiPaymentUrl = null,
        bool includeVoiceNote = true,
        string voiceGender = "Female",
        Guid? targetId = null,
        decimal? previousDueAmount = null,
        decimal? currentMonthDueAmount = null,
        string? previousPeriodLabel = null,
        string? currentPeriodLabel = null,
        string? fullPeriodLabel = null,
        bool isFamilyCombined = false,
        string? customDuesSection = null,
        string? customTemplateAmountText = null);
    Task<WhatsAppDispatchResultDto> SendFeeDueWithVoiceDetailedAsync(
        Guid tenantId,
        string recipientPhone,
        string studentName,
        string? parentName,
        string? className,
        string invoiceNo,
        decimal amountDue,
        DateTime dueDate,
        string? upiPaymentUrl = null,
        bool includeVoiceNote = true,
        string voiceGender = "Female",
        Guid? targetId = null,
        decimal? previousDueAmount = null,
        decimal? currentMonthDueAmount = null,
        string? previousPeriodLabel = null,
        string? currentPeriodLabel = null,
        string? fullPeriodLabel = null,
        bool isFamilyCombined = false,
        string? customDuesSection = null,
        string? customTemplateAmountText = null,
        CancellationToken cancellationToken = default);
    Task<WhatsAppTestResultDto> TestWhatsAppGatewayAsync(Guid tenantId, string recipientPhone, string? testMessage = null);
    Task<bool> SendTestMarksReportAsync(Guid tenantId, string recipientPhone, string studentName, string testTitle, decimal marksObtained, decimal maxMarks, int rank);
    Task<bool> SendAnnualExamReportAsync(Guid tenantId, string recipientPhone, string studentName, string examTitle, string academicYear, decimal totalObtained, decimal totalMax, decimal percentage, string grade, string resultStatus, int? rank);
    Task<bool> SendTeacherSalarySlipAsync(Guid tenantId, string recipientPhone, string teacherName, string monthName, int year, decimal netPaid, string receiptNo);
    Task<bool> SendTransportBoardingAlertAsync(Guid tenantId, string recipientPhone, string studentName, string busNumber, string stopName, string timeStr, string departureType, string? instituteName = null);
    Task<bool> SendTransportDropAlertAsync(Guid tenantId, string recipientPhone, string studentName, string busNumber, string stopName, string timeStr, string? instituteName = null);
    Task<bool> SendTransportAbsentAlertAsync(Guid tenantId, string recipientPhone, string studentName, string busNumber, string stopName, string timeStr, string departureType, string? instituteName = null);
    Task<bool> SendAbsenteeAlertAsync(Guid tenantId, string recipientPhone, string studentName, string rollNumber, string dateStr);
    Task<bool> SendLeaveStatusAlertAsync(Guid tenantId, string recipientPhone, string studentName, string status, DateTime fromDate, DateTime toDate, string? remarks, string reviewerName);
    Task<bool> SendTeacherLeaveDecisionAlertAsync(Guid tenantId, string recipientPhone, string teacherName, string leaveType, string status, DateTime fromDate, DateTime toDate, string? remarks, string reviewerName);
    Task<bool> SendDailyDiaryAlertAsync(Guid tenantId, string recipientPhone, string studentName, string rollNumber, string dateStr, string messageContent);
    Task<bool> SendAutoPilotInvoiceAlertAsync(Guid tenantId, string recipientPhone, string instituteName, string periodLabel, int generatedCount, decimal totalBilledAmount, DateTime dueDate);
    Task<bool> SendDemandBillAsync(Guid tenantId, string recipientPhone, string studentNames, string classNames, string periodLabel, decimal totalDue, string? demandBillUrl = null);
}

public interface ICurrentUserService
{
    bool IsSystemContext { get; }
    bool IsTrustedTenantWrite { get; }
    Guid TenantId { get; }
    Guid? BranchId { get; }
    string? BranchName { get; }
    Guid UserId { get; }
    string UserRole { get; }
    string? Username { get; }
}

public interface IFeeRecoveryAgentService
{
    Task<FeeRecoverySummaryKpiDto> GetSummaryKpisAsync(Guid tenantId, Guid? branchId, string? academicScope = "All");
    Task<PagedResult<FeeRecoveryPlanItemDto>> GetPlansAsync(
        Guid tenantId,
        Guid? branchId,
        Guid? classId,
        Guid? batchId,
        string? riskLevel,
        string? status,
        string? academicScope = "All",
        string? search = null,
        string? sortBy = "overdue",
        string? sortDirection = "desc",
        int pageNumber = 1,
        int pageSize = 10);
    Task<PagedResult<FeeRecoveryPlanItemDto>> RunAnalysisAsync(Guid tenantId, Guid? branchId, RunFeeRecoveryAnalysisRequestDto request);
    Task<bool> DispatchNudgeAsync(Guid tenantId, Guid? branchId, DispatchRecoveryNudgeRequestDto request);
    Task<int> BatchDispatchNudgesAsync(Guid tenantId, Guid? branchId, BatchDispatchNudgesRequestDto request);
    Task<FeePromiseItemDto> RecordPromiseAsync(Guid tenantId, Guid? branchId, RecordPromiseToPayDto request, string recordedByName);
    Task<List<FeePromiseItemDto>> GetPromisesAsync(Guid tenantId, Guid? branchId, bool? pendingOnly, string? academicScope = "All");
    Task<bool> UpdatePromiseStatusAsync(Guid tenantId, Guid promiseId, UpdatePromiseStatusDto request);
}
