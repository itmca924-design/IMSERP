using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.Infrastructure.Persistence;

public class IMSERPDbContext : DbContext, IIMSERPDbContext
{
    private readonly ICurrentUserService _currentUserService;

    public IMSERPDbContext(DbContextOptions<IMSERPDbContext> options, ICurrentUserService currentUserService)
        : base(options)
    {
        _currentUserService = currentUserService;
    }

    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RoleEntity> Roles => Set<RoleEntity>();
    public DbSet<SubjectEntity> Subjects => Set<SubjectEntity>();
    public DbSet<ClassSubject> ClassSubjects => Set<ClassSubject>();
    public DbSet<MenuItem> MenuItems => Set<MenuItem>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<Batch> Batches => Set<Batch>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<StudentAttendance> StudentAttendances => Set<StudentAttendance>();
    public DbSet<AttendanceSettings> AttendanceSettings => Set<AttendanceSettings>();
    public DbSet<AutomationSettings> AutomationSettings => Set<AutomationSettings>();
    public DbSet<BiometricDevice> BiometricDevices => Set<BiometricDevice>();
    public DbSet<BiometricDeviceModel> BiometricDeviceModels => Set<BiometricDeviceModel>();
    public DbSet<BiometricEventLog> BiometricEventLogs => Set<BiometricEventLog>();
    public DbSet<FeeInvoice> FeeInvoices => Set<FeeInvoice>();
    public DbSet<FeePayment> FeePayments => Set<FeePayment>();
    public DbSet<Test> Tests => Set<Test>();
    public DbSet<TestMarks> TestMarks => Set<TestMarks>();
    public DbSet<CoachingQuestionPaper> CoachingQuestionPapers => Set<CoachingQuestionPaper>();
    public DbSet<TenantAiConfig> TenantAiConfigs => Set<TenantAiConfig>();
    public DbSet<CoachingExamHallAllocation> CoachingExamHallAllocations => Set<CoachingExamHallAllocation>();
    public DbSet<CoachingExamSeatAllocation> CoachingExamSeatAllocations => Set<CoachingExamSeatAllocation>();
    public DbSet<WhatsAppLog> WhatsAppLogs => Set<WhatsAppLog>();
    public DbSet<Teacher> Teachers => Set<Teacher>();
    public DbSet<StaffDepartment> StaffDepartments => Set<StaffDepartment>();
    public DbSet<StaffClassification> StaffClassifications => Set<StaffClassification>();
    public DbSet<StaffDesignation> StaffDesignations => Set<StaffDesignation>();
    public DbSet<TeacherBatchAssignment> TeacherBatchAssignments => Set<TeacherBatchAssignment>();
    public DbSet<TeacherAttendance> TeacherAttendances => Set<TeacherAttendance>();
    public DbSet<TeacherSalary> TeacherSalaries => Set<TeacherSalary>();
    public DbSet<TeacherSalaryPayment> TeacherSalaryPayments => Set<TeacherSalaryPayment>();
    public DbSet<TeacherSalaryAdvance> TeacherSalaryAdvances => Set<TeacherSalaryAdvance>();
    public DbSet<StaffPromotionIncrement> StaffPromotionIncrements => Set<StaffPromotionIncrement>();
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<Room> Rooms => Set<Room>();
    public DbSet<TeacherLeave> TeacherLeaves => Set<TeacherLeave>();
    public DbSet<TeacherAttendanceRegularization> TeacherAttendanceRegularizations => Set<TeacherAttendanceRegularization>();
    public DbSet<StudentAttendanceRegularization> StudentAttendanceRegularizations => Set<StudentAttendanceRegularization>();
    public DbSet<TeacherPayrollMonthLock> TeacherPayrollMonthLocks => Set<TeacherPayrollMonthLock>();
    public DbSet<TeacherLeaveAccrualLog> TeacherLeaveAccrualLogs => Set<TeacherLeaveAccrualLog>();
    public DbSet<LeaveAndAttendancePolicySettings> LeaveAndAttendancePolicies => Set<LeaveAndAttendancePolicySettings>();
    public DbSet<StaffAppraisalPolicySettings> StaffAppraisalPolicies => Set<StaffAppraisalPolicySettings>();
    public DbSet<Holiday> Holidays => Set<Holiday>();
    public DbSet<HolidayCategory> HolidayCategories => Set<HolidayCategory>();
    public DbSet<SchoolEvent> SchoolEvents => Set<SchoolEvent>();
    public DbSet<EventPhoto> EventPhotos => Set<EventPhoto>();
    public DbSet<SchoolClass> SchoolClasses => Set<SchoolClass>();
    public DbSet<SchoolSection> SchoolSections => Set<SchoolSection>();
    public DbSet<LibraryBook> LibraryBooks => Set<LibraryBook>();
    public DbSet<BookCopy> BookCopies => Set<BookCopy>();
    public DbSet<LibraryCirculation> LibraryCirculations => Set<LibraryCirculation>();
    public DbSet<LibrarySetting> LibrarySettings => Set<LibrarySetting>();
    public DbSet<LibraryMembershipPlan> LibraryMembershipPlans => Set<LibraryMembershipPlan>();
    public DbSet<FeeHead> FeeHeads => Set<FeeHead>();
    public DbSet<ClassFeeStructure> ClassFeeStructures => Set<ClassFeeStructure>();
    public DbSet<FeeInvoiceItem> FeeInvoiceItems => Set<FeeInvoiceItem>();
    public DbSet<Hostel> Hostels => Set<Hostel>();
    public DbSet<HostelRoom> HostelRooms => Set<HostelRoom>();
    public DbSet<HostelBed> HostelBeds => Set<HostelBed>();
    public DbSet<HostelAllocation> HostelAllocations => Set<HostelAllocation>();
    public DbSet<HostelGatePass> HostelGatePasses => Set<HostelGatePass>();
    public DbSet<HostelAttendance> HostelAttendances => Set<HostelAttendance>();
    public DbSet<StudentPromotionHistory> StudentPromotionHistories => Set<StudentPromotionHistory>();
    public DbSet<ExamSetting> ExamSettings => Set<ExamSetting>();
    public DbSet<TeacherFnFSettlement> TeacherFnFSettlements => Set<TeacherFnFSettlement>();
    public DbSet<TeacherSubstitution> TeacherSubstitutions => Set<TeacherSubstitution>();
    public DbSet<TeacherLessonPlan> TeacherLessonPlans => Set<TeacherLessonPlan>();
    public DbSet<TeacherDocument> TeacherDocuments => Set<TeacherDocument>();
    public DbSet<StudentDocument> StudentDocuments => Set<StudentDocument>();
    // Transport module
    public DbSet<TransportDriver> TransportDrivers => Set<TransportDriver>();
    public DbSet<TransportVehicle> TransportVehicles => Set<TransportVehicle>();
    public DbSet<TransportRoute> TransportRoutes => Set<TransportRoute>();
    public DbSet<TransportRouteStop> TransportRouteStops => Set<TransportRouteStop>();
    public DbSet<TransportAllocation> TransportAllocations => Set<TransportAllocation>();
    public DbSet<TransportAttendance> TransportAttendances => Set<TransportAttendance>();
    public DbSet<CampusGatePass> CampusGatePasses => Set<CampusGatePass>();
    public DbSet<ExpenseCategory> ExpenseCategories => Set<ExpenseCategory>();
    public DbSet<ExpenseVoucher> ExpenseVouchers => Set<ExpenseVoucher>();
    public DbSet<AccountLedger> AccountLedgers => Set<AccountLedger>();
    public DbSet<StudentHomework> StudentHomeworks => Set<StudentHomework>();
    public DbSet<StudentHomeworkSubmission> StudentHomeworkSubmissions => Set<StudentHomeworkSubmission>();
    public DbSet<DailyStudentDiary> DailyStudentDiaries => Set<DailyStudentDiary>();
    public DbSet<DailyStudentBehaviour> DailyStudentBehaviours => Set<DailyStudentBehaviour>();
    public DbSet<StudentMonthlyEvaluation> StudentMonthlyEvaluations => Set<StudentMonthlyEvaluation>();
    public DbSet<AdmissionEnquiry> AdmissionEnquiries => Set<AdmissionEnquiry>();
    public DbSet<SchoolNotice> SchoolNotices => Set<SchoolNotice>();
    public DbSet<StudentLeave> StudentLeaves => Set<StudentLeave>();
    // Front Desk module
    public DbSet<VisitorLog> VisitorLogs => Set<VisitorLog>();
    public DbSet<StudentGatePass> StudentGatePasses => Set<StudentGatePass>();
    // Student 360 Enhancements
    public DbSet<StudentAchievement> StudentAchievements => Set<StudentAchievement>();
    public DbSet<StudentDisciplinaryRecord> StudentDisciplinaryRecords => Set<StudentDisciplinaryRecord>();
    public DbSet<StudentPtmRecord> StudentPtmRecords => Set<StudentPtmRecord>();
    public DbSet<StudentHealthRecord> StudentHealthRecords => Set<StudentHealthRecord>();
    public DbSet<StudentSibling> StudentSiblings => Set<StudentSibling>();
    public DbSet<StudentFeeConcession> StudentFeeConcessions => Set<StudentFeeConcession>();
    public DbSet<StudentFeeOverride> StudentFeeOverrides => Set<StudentFeeOverride>();
    public DbSet<FeeMonthExemption> FeeMonthExemptions => Set<FeeMonthExemption>();
    public DbSet<AdmissionOfferCampaign> AdmissionOfferCampaigns => Set<AdmissionOfferCampaign>();
    public DbSet<AdmissionOfferSlab> AdmissionOfferSlabs => Set<AdmissionOfferSlab>();
    public DbSet<AdmissionOfferRedemption> AdmissionOfferRedemptions => Set<AdmissionOfferRedemption>();
    public DbSet<CashierDayClosing> CashierDayClosings => Set<CashierDayClosing>();
    public DbSet<StudentFeeRefund> StudentFeeRefunds => Set<StudentFeeRefund>();
    public DbSet<StudyMaterial> StudyMaterials => Set<StudyMaterial>();
    public DbSet<SchoolPeriodSlot> SchoolPeriodSlots => Set<SchoolPeriodSlot>();
    public DbSet<SmartBellSetting> SmartBellSettings => Set<SmartBellSetting>();
    public DbSet<SchoolActivityType> SchoolActivityTypes => Set<SchoolActivityType>();
    public DbSet<ChatConversation> ChatConversations => Set<ChatConversation>();
    public DbSet<ChatParticipant> ChatParticipants => Set<ChatParticipant>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    // Inventory & Store module
    public DbSet<InventoryCategory> InventoryCategories => Set<InventoryCategory>();
    public DbSet<InventoryItem> InventoryItems => Set<InventoryItem>();
    public DbSet<InventoryVendor> InventoryVendors => Set<InventoryVendor>();
    public DbSet<InventoryInward> InventoryInwards => Set<InventoryInward>();
    public DbSet<InventoryInwardItem> InventoryInwardItems => Set<InventoryInwardItem>();
    public DbSet<InventoryOutward> InventoryOutwards => Set<InventoryOutward>();
    public DbSet<InventoryOutwardItem> InventoryOutwardItems => Set<InventoryOutwardItem>();
    public DbSet<InventoryStockAdjustment> InventoryStockAdjustments => Set<InventoryStockAdjustment>();
    public DbSet<InventoryPurchaseReturn> InventoryPurchaseReturns => Set<InventoryPurchaseReturn>();
    public DbSet<InventoryPurchaseReturnItem> InventoryPurchaseReturnItems => Set<InventoryPurchaseReturnItem>();
    public DbSet<InventorySaleReturn> InventorySaleReturns => Set<InventorySaleReturn>();
    public DbSet<InventorySaleReturnItem> InventorySaleReturnItems => Set<InventorySaleReturnItem>();
    public DbSet<InventoryVendorPayment> InventoryVendorPayments => Set<InventoryVendorPayment>();
    public DbSet<InventoryBillSequence> InventoryBillSequences => Set<InventoryBillSequence>();
    public DbSet<InfirmaryVisit> InfirmaryVisits => Set<InfirmaryVisit>();
    public DbSet<PtmSession> PtmSessions => Set<PtmSession>();
    public DbSet<PtmBooking> PtmBookings => Set<PtmBooking>();
    public DbSet<GrievanceTicket> GrievanceTickets => Set<GrievanceTicket>();
    public DbSet<GrievanceComment> GrievanceComments => Set<GrievanceComment>();
    public DbSet<FeeRecoveryPlan> FeeRecoveryPlans => Set<FeeRecoveryPlan>();
    public DbSet<FeePromiseToPay> FeePromisesToPay => Set<FeePromiseToPay>();
    public DbSet<StudentRetentionIntervention> StudentRetentionInterventions => Set<StudentRetentionIntervention>();
    public DbSet<TeacherQuestionPaper> TeacherQuestionPapers => Set<TeacherQuestionPaper>();
    public DbSet<TeacherAiLessonPlan> TeacherAiLessonPlans => Set<TeacherAiLessonPlan>();
    public DbSet<SubscriptionPlanConfig> SubscriptionPlanConfigs => Set<SubscriptionPlanConfig>();
    public DbSet<SubscriptionRenewalRequest> SubscriptionRenewalRequests => Set<SubscriptionRenewalRequest>();
    public DbSet<CustomFieldDefinition> CustomFieldDefinitions => Set<CustomFieldDefinition>();
    public DbSet<SchoolHouse> SchoolHouses => Set<SchoolHouse>();
    public DbSet<CoCurricularActivity> CoCurricularActivities => Set<CoCurricularActivity>();
    public DbSet<StudentActivityEnrollment> StudentActivityEnrollments => Set<StudentActivityEnrollment>();
    public DbSet<StudentActivityAttendance> StudentActivityAttendances => Set<StudentActivityAttendance>();
    public DbSet<StudentCoScholasticGrade> StudentCoScholasticGrades => Set<StudentCoScholasticGrade>();

    // Ornaments ERP (Separate 'orn' Schema)
    public DbSet<OrnamentMetalRate> OrnamentMetalRates => Set<OrnamentMetalRate>();
    public DbSet<OrnamentCategory> OrnamentCategories => Set<OrnamentCategory>();
    public DbSet<OrnamentRack> OrnamentRacks => Set<OrnamentRack>();
    public DbSet<OrnamentItem> OrnamentItems => Set<OrnamentItem>();
    public DbSet<OrnamentParty> OrnamentParties => Set<OrnamentParty>();
    public DbSet<OrnamentPurchaseOrder> OrnamentPurchaseOrders => Set<OrnamentPurchaseOrder>();
    public DbSet<OrnamentPurchaseOrderItem> OrnamentPurchaseOrderItems => Set<OrnamentPurchaseOrderItem>();
    public DbSet<OrnamentPurchaseReturn> OrnamentPurchaseReturns => Set<OrnamentPurchaseReturn>();
    public DbSet<OrnamentPurchaseReturnItem> OrnamentPurchaseReturnItems => Set<OrnamentPurchaseReturnItem>();
    public DbSet<OrnamentSalesOrder> OrnamentSalesOrders => Set<OrnamentSalesOrder>();
    public DbSet<OrnamentSalesOrderItem> OrnamentSalesOrderItems => Set<OrnamentSalesOrderItem>();
    public DbSet<OrnamentSaleReturn> OrnamentSaleReturns => Set<OrnamentSaleReturn>();
    public DbSet<OrnamentSaleReturnItem> OrnamentSaleReturnItems => Set<OrnamentSaleReturnItem>();
    public DbSet<OrnamentStockMovement> OrnamentStockMovements => Set<OrnamentStockMovement>();
    public DbSet<OrnamentPartyLedger> OrnamentPartyLedgers => Set<OrnamentPartyLedger>();
    public DbSet<OrnamentBillSequence> OrnamentBillSequences => Set<OrnamentBillSequence>();
    public DbSet<GeoDirectoryEntry> GeoDirectoryEntries => Set<GeoDirectoryEntry>();
    public DbSet<OnlineClassSession> OnlineClassSessions => Set<OnlineClassSession>();
    public DbSet<OnlineClassAttendance> OnlineClassAttendances => Set<OnlineClassAttendance>();
    public DbSet<OnlineClassChatMessage> OnlineClassChatMessages => Set<OnlineClassChatMessage>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        base.ConfigureConventions(configurationBuilder);
        configurationBuilder.Properties<decimal>().HavePrecision(18, 2);
        configurationBuilder.Properties<decimal?>().HavePrecision(18, 2);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        foreach (var property in modelBuilder.Model.GetEntityTypes()
                     .SelectMany(t => t.GetProperties())
                     .Where(p => p.ClrType == typeof(decimal) || p.ClrType == typeof(decimal?)))
        {
            property.SetColumnType("decimal(18,2)");
        }

        modelBuilder.Entity<StudyMaterial>(entity =>
        {
            entity.HasOne(s => s.Class)
                .WithMany()
                .HasForeignKey(s => s.ClassId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(s => s.Section)
                .WithMany()
                .HasForeignKey(s => s.SectionId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(s => s.Batch)
                .WithMany()
                .HasForeignKey(s => s.BatchId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(s => new { s.TenantId, s.TargetScope, s.MaterialType, s.IsPublished });
            entity.HasIndex(s => new { s.TenantId, s.ClassId, s.BatchId });
            entity.HasIndex(s => new { s.TenantId, s.Subject });
            entity.HasIndex(s => new { s.TenantId, s.CreatedAt });
        });

        modelBuilder.Entity<StudyMaterial>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentSibling>(entity =>
        {
            entity.HasOne(s => s.Student)
                .WithMany(st => st.Siblings)
                .HasForeignKey(s => s.StudentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(s => s.SiblingStudent)
                .WithMany()
                .HasForeignKey(s => s.SiblingStudentId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<StudentSibling>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentFeeConcession>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentFeeOverride>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<FeeMonthExemption>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<AdmissionOfferCampaign>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<AdmissionOfferSlab>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<AdmissionOfferRedemption>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<CashierDayClosing>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentFeeRefund>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentAchievement>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentDisciplinaryRecord>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentPtmRecord>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<StudentHealthRecord>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<ChatConversation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<ChatParticipant>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<ChatMessage>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<CustomFieldDefinition>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<OnlineClassSession>(entity =>
        {
            entity.HasOne(s => s.Class).WithMany().HasForeignKey(s => s.ClassId).IsRequired(false).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(s => s.Section).WithMany().HasForeignKey(s => s.SectionId).IsRequired(false).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(s => s.Batch).WithMany().HasForeignKey(s => s.BatchId).IsRequired(false).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne(s => s.Teacher).WithMany().HasForeignKey(s => s.TeacherId).IsRequired(false).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(s => new { s.TenantId, s.ScheduledDate, s.Status });
            entity.HasIndex(s => new { s.TenantId, s.ClassId, s.SectionId, s.BatchId });
        });

        modelBuilder.Entity<OnlineClassSession>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<OnlineClassAttendance>(entity =>
        {
            entity.HasOne(a => a.Session).WithMany(s => s.Attendances).HasForeignKey(a => a.SessionId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(a => a.Student).WithMany().HasForeignKey(a => a.StudentId).IsRequired(false).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(a => new { a.TenantId, a.SessionId, a.UserId });
        });

        modelBuilder.Entity<OnlineClassAttendance>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<OnlineClassChatMessage>(entity =>
        {
            entity.HasOne(m => m.Session).WithMany(s => s.ChatMessages).HasForeignKey(m => m.SessionId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(m => new { m.TenantId, m.SessionId, m.SentAtUtc });
            entity.HasIndex(m => new { m.TenantId, m.BranchId });
        });

        modelBuilder.Entity<OnlineClassChatMessage>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<Student>(entity =>
        {
            entity.HasOne(s => s.House)
                .WithMany()
                .HasForeignKey(s => s.HouseId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<CoCurricularActivity>(entity =>
        {
            entity.HasOne(a => a.SchoolEvent)
                .WithMany()
                .HasForeignKey(a => a.SchoolEventId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<StudentActivityEnrollment>(entity =>
        {
            entity.HasOne(e => e.Activity)
                .WithMany(a => a.Enrollments)
                .HasForeignKey(e => e.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.Student)
                .WithMany()
                .HasForeignKey(e => e.StudentId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<StudentActivityAttendance>(entity =>
        {
            entity.HasOne(a => a.Activity)
                .WithMany(act => act.Attendances)
                .HasForeignKey(a => a.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(a => a.Student)
                .WithMany()
                .HasForeignKey(a => a.StudentId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<StudentCoScholasticGrade>(entity =>
        {
            entity.HasOne(g => g.Student)
                .WithMany()
                .HasForeignKey(g => g.StudentId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<SchoolHouse>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<CoCurricularActivity>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentActivityEnrollment>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentActivityAttendance>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentCoScholasticGrade>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<ChatParticipant>()
            .HasOne(p => p.User)
            .WithMany()
            .HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<ChatMessage>()
            .HasOne(m => m.SenderUser)
            .WithMany()
            .HasForeignKey(m => m.SenderUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Dynamic Global Multi-Tenant & Multi-Branch Query Filters
        modelBuilder.Entity<MenuItem>().HasQueryFilter(x =>
            _currentUserService.IsSystemContext ||
            (_currentUserService.TenantId != Guid.Empty &&
             (x.TenantId == null || x.TenantId == _currentUserService.TenantId) &&
             (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId)));
        modelBuilder.Entity<RolePermission>().HasQueryFilter(x =>
            _currentUserService.IsSystemContext ||
            (_currentUserService.TenantId != Guid.Empty &&
             x.Role != null && x.Role.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<AutomationSettings>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherAttendanceRegularization>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentAttendanceRegularization>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<LeaveAndAttendancePolicySettings>().HasQueryFilter(x =>
            _currentUserService.IsSystemContext ||
            (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<StaffAppraisalPolicySettings>().HasQueryFilter(x =>
            _currentUserService.IsSystemContext ||
            (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<LibraryMembershipPlan>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<DailyStudentBehaviour>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentMonthlyEvaluation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<SchoolPeriodSlot>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<SmartBellSetting>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<SchoolActivityType>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext ||
             (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<Branch>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<Room>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == _currentUserService.BranchId));

        modelBuilder.Entity<User>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<RoleEntity>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<SubjectEntity>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<ClassSubject>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<Batch>().HasQueryFilter(x =>
            !x.IsDeleted &&
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<Student>().HasQueryFilter(x =>
            !x.IsDeleted &&
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentAttendance>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<CoachingQuestionPaper>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TenantAiConfig>().HasQueryFilter(x =>
            _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<CoachingExamHallAllocation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<CoachingExamSeatAllocation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentPromotionHistory>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<AttendanceSettings>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<BiometricDevice>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<BiometricEventLog>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<FeeInvoice>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<FeePayment>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<Test>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TestMarks>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<WhatsAppLog>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<Teacher>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StaffDepartment>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StaffClassification>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StaffDesignation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherBatchAssignment>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<TeacherAttendance>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherSalary>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<TeacherSalaryPayment>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<TeacherSalaryAdvance>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<StaffPromotionIncrement>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<TeacherLeave>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<Holiday>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<HolidayCategory>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<SchoolEvent>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<EventPhoto>().HasQueryFilter(x => _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<SchoolClass>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<SchoolSection>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<LibraryBook>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<BookCopy>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<LibraryCirculation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<LibrarySetting>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<FeeHead>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<ClassFeeStructure>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<FeeInvoiceItem>().Property(x => x.TargetMonthKey).HasMaxLength(7);
        modelBuilder.Entity<FeeInvoiceItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)));

        modelBuilder.Entity<Hostel>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<HostelRoom>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<HostelBed>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<HostelAllocation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<HostelGatePass>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<HostelAttendance>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<ExamSetting>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherFnFSettlement>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherSubstitution>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherLessonPlan>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TeacherDocument>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentDocument>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        // Transport module query filters
        modelBuilder.Entity<TransportDriver>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TransportVehicle>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TransportRoute>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TransportRouteStop>().HasQueryFilter(x =>
            _currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId));
        modelBuilder.Entity<TransportAllocation>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<TransportAttendance>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<CampusGatePass>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<ExpenseCategory>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<ExpenseVoucher>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<AccountLedger>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentHomework>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentHomeworkSubmission>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<DailyStudentDiary>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<AdmissionEnquiry>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<SchoolNotice>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentLeave>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        // Front Desk query filters
        modelBuilder.Entity<VisitorLog>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<StudentGatePass>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        // Inventory & Store query filters
        modelBuilder.Entity<InventoryCategory>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryVendor>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryInward>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryInwardItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryOutward>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryOutwardItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryStockAdjustment>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryPurchaseReturn>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryPurchaseReturnItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventorySaleReturn>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventorySaleReturnItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryVendorPayment>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InventoryBillSequence>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<InfirmaryVisit>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<PtmSession>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<PtmBooking>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<GrievanceTicket>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<GrievanceComment>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<FeeRecoveryPlan>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<FeePromiseToPay>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));

        // Inventory Entity relationships and indexes
        modelBuilder.Entity<InventoryItem>(entity =>
        {
            entity.HasOne(i => i.Category)
                .WithMany(c => c.Items)
                .HasForeignKey(i => i.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(i => new { i.TenantId, i.BranchId, i.ItemCode });
            entity.HasIndex(i => new { i.TenantId, i.CategoryId });
        });

        modelBuilder.Entity<InventoryInwardItem>(entity =>
        {
            entity.HasOne(ii => ii.Inward)
                .WithMany(i => i.Items)
                .HasForeignKey(ii => ii.InwardId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(ii => ii.Item)
                .WithMany()
                .HasForeignKey(ii => ii.ItemId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<InventoryOutwardItem>(entity =>
        {
            entity.HasOne(oi => oi.Outward)
                .WithMany(o => o.Items)
                .HasForeignKey(oi => oi.OutwardId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(oi => oi.Item)
                .WithMany()
                .HasForeignKey(oi => oi.ItemId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // HostelAllocation — configure nullable StudentId / TeacherId FKs
        modelBuilder.Entity<HostelAllocation>()
            .HasOne(a => a.Student)
            .WithMany(s => s.HostelAllocations)
            .HasForeignKey(a => a.StudentId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<HostelAllocation>()
            .HasOne(a => a.Teacher)
            .WithMany()
            .HasForeignKey(a => a.TeacherId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        // TransportAllocation — configure nullable FKs
        modelBuilder.Entity<TransportAllocation>()
            .HasOne(a => a.Student)
            .WithMany()
            .HasForeignKey(a => a.StudentId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<TransportAllocation>()
            .HasOne(a => a.Teacher)
            .WithMany()
            .HasForeignKey(a => a.TeacherId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        // Teacher transport/hostel FKs — restrict to prevent cascades
        modelBuilder.Entity<Teacher>()
            .HasOne(t => t.TransportAllocation)
            .WithMany()
            .HasForeignKey(t => t.TransportAllocationId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<Teacher>()
            .HasOne(t => t.HostelBed)
            .WithMany()
            .HasForeignKey(t => t.HostelBedId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.SetNull);

        // Student transport FK
        modelBuilder.Entity<Student>()
            .HasOne(s => s.TransportAllocation)
            .WithMany()
            .HasForeignKey(s => s.TransportAllocationId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<TeacherSubstitution>()
            .HasOne(s => s.OriginalTeacher)
            .WithMany(t => t.OriginalSubstitutions)
            .HasForeignKey(s => s.OriginalTeacherId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<TeacherSubstitution>()
            .HasOne(s => s.SubstituteTeacher)
            .WithMany(t => t.ProxySubstitutions)
            .HasForeignKey(s => s.SubstituteTeacherId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<HostelRoom>()
            .HasOne(r => r.Hostel)
            .WithMany(h => h.Rooms)
            .HasForeignKey(r => r.HostelId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<HostelBed>()
            .HasOne(b => b.Room)
            .WithMany(r => r.Beds)
            .HasForeignKey(b => b.RoomId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<HostelAllocation>()
            .HasOne(a => a.Student)
            .WithMany(s => s.HostelAllocations)
            .HasForeignKey(a => a.StudentId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<HostelAllocation>()
            .HasOne(a => a.Bed)
            .WithMany(b => b.Allocations)
            .HasForeignKey(a => a.BedId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<HostelGatePass>()
            .HasOne(g => g.Student)
            .WithMany(s => s.HostelGatePasses)
            .HasForeignKey(g => g.StudentId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<HostelAttendance>()
            .HasOne(a => a.Student)
            .WithMany(s => s.HostelAttendances)
            .HasForeignKey(a => a.StudentId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<BookCopy>()
            .HasOne(c => c.Book)
            .WithMany(b => b.Copies)
            .HasForeignKey(c => c.BookId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<LibraryCirculation>()
            .HasOne(c => c.BookCopy)
            .WithMany(bc => bc.Circulations)
            .HasForeignKey(c => c.BookCopyId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<SchoolSection>()
            .HasOne(s => s.Class)
            .WithMany(c => c.Sections)
            .HasForeignKey(s => s.ClassId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Student>()
            .HasOne(s => s.Class)
            .WithMany(c => c.Students)
            .HasForeignKey(s => s.ClassId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Student>()
            .HasOne(s => s.Section)
            .WithMany(sec => sec.Students)
            .HasForeignKey(s => s.SectionId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Student>()
            .HasOne(s => s.Batch)
            .WithMany(b => b.Students)
            .HasForeignKey(s => s.BatchId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<User>()
            .HasOne(u => u.AssignedRole)
            .WithMany()
            .HasForeignKey(u => u.RoleId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<RolePermission>()
            .HasOne(rp => rp.Role)
            .WithMany(r => r.RolePermissions)
            .HasForeignKey(rp => rp.RoleId)
            .IsRequired(false);

        modelBuilder.Entity<Branch>()
            .HasOne(b => b.Tenant)
            .WithMany(t => t.Branches)
            .HasForeignKey(b => b.TenantId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Room>()
            .HasOne(r => r.Branch)
            .WithMany(b => b.Rooms)
            .HasForeignKey(r => r.BranchId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.Student)
            .WithMany(s => s.PromotionHistories)
            .HasForeignKey(p => p.StudentId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.FromClass)
            .WithMany()
            .HasForeignKey(p => p.FromClassId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.ToClass)
            .WithMany()
            .HasForeignKey(p => p.ToClassId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.FromSection)
            .WithMany()
            .HasForeignKey(p => p.FromSectionId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.ToSection)
            .WithMany()
            .HasForeignKey(p => p.ToSectionId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.FromBatch)
            .WithMany()
            .HasForeignKey(p => p.FromBatchId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StudentPromotionHistory>()
            .HasOne(p => p.ToBatch)
            .WithMany()
            .HasForeignKey(p => p.ToBatchId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Batch>().Property(b => b.StandardMonthlyFee).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<Batch>().Property(b => b.Subject).HasColumnType("nvarchar(max)");
        modelBuilder.Entity<Batch>()
            .HasOne(b => b.Class)
            .WithMany(c => c.Batches)
            .HasForeignKey(b => b.ClassId)
            .OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<FeeInvoice>().Property(f => f.TotalAmount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<FeeInvoice>().Property(f => f.PaidAmount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StudentFeeOverride>().Property(o => o.CustomAmount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<AdmissionOfferSlab>().Property(s => s.DiscountValue).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<AdmissionOfferRedemption>().Property(r => r.DiscountValue).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<AdmissionOfferRedemption>().Property(r => r.EstimatedFirstBillSavings).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.SystemCashTotal).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.SystemUpiTotal).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.SystemBankTotal).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.SystemChequeTotal).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.SystemLibraryFineTotal).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.SystemTotalCollected).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.PhysicalCashCounted).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<CashierDayClosing>().Property(d => d.VarianceAmount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StudentFeeRefund>().Property(r => r.Amount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StudentFeeRefund>()
            .HasOne(r => r.Student)
            .WithMany()
            .HasForeignKey(r => r.StudentId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<AdmissionOfferSlab>()
            .HasOne(s => s.Campaign)
            .WithMany(c => c.Slabs)
            .HasForeignKey(s => s.CampaignId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<AdmissionOfferRedemption>()
            .HasOne(r => r.Campaign)
            .WithMany()
            .HasForeignKey(r => r.CampaignId)
            .OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<AdmissionOfferRedemption>()
            .HasOne(r => r.Student)
            .WithMany()
            .HasForeignKey(r => r.StudentId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<FeePayment>().Property(f => f.AmountPaid).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<Test>().Property(t => t.MaxMarks).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TestMarks>().Property(tm => tm.MarksObtained).HasColumnType("decimal(18,2)");

        // Teacher salary decimal configs
        modelBuilder.Entity<TeacherSalary>().Property(t => t.BasicSalary).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalary>().Property(t => t.HRA).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalary>().Property(t => t.OtherAllowances).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalary>().Property(t => t.PFDeduction).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalary>().Property(t => t.TDSDeduction).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalary>().Property(t => t.OtherDeductions).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalaryPayment>().Property(t => t.GrossAmount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalaryPayment>().Property(t => t.Deductions).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalaryPayment>().Property(t => t.AdvanceAdjusted).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalaryPayment>().Property(t => t.NetPaid).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<TeacherSalaryAdvance>().Property(t => t.Amount).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.OldBasicSalary).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.NewBasicSalary).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.OldHRA).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.NewHRA).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.OldOtherAllowances).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.NewOtherAllowances).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.OldGrossSalary).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.NewGrossSalary).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.IncrementPercentage).HasColumnType("decimal(18,2)");
        modelBuilder.Entity<StaffPromotionIncrement>().Property(t => t.IncrementAmount).HasColumnType("decimal(18,2)");

        // Ignore computed properties (EF cannot map them to columns)
        modelBuilder.Entity<TeacherSalary>().Ignore(t => t.GrossSalary).Ignore(t => t.NetSalary);
        modelBuilder.Entity<TeacherLeave>().Ignore(t => t.TotalDays);
        modelBuilder.Entity<TeacherLeave>().Property(t => t.DeductibleDays).HasColumnType("decimal(5,2)");

        // Enums → store as string in DB (avoids InvalidCastException when DB column is nvarchar)
        modelBuilder.Entity<Teacher>()
            .Property(t => t.Gender)
            .HasConversion<string>()
            .HasColumnType("nvarchar(20)");

        modelBuilder.Entity<TeacherAttendance>()
            .Property(t => t.Status)
            .HasConversion<string>()
            .HasColumnType("nvarchar(50)");

        modelBuilder.Entity<TeacherAttendance>()
            .Property(t => t.Stream)
            .HasMaxLength(20)
            .HasDefaultValue("School");

        modelBuilder.Entity<StudentAttendance>()
            .Property(t => t.Status)
            .HasConversion<string>()
            .HasColumnType("nvarchar(50)");

        modelBuilder.Entity<StudentAttendance>()
            .Property(t => t.Stream)
            .HasMaxLength(20)
            .HasDefaultValue("School");

        modelBuilder.Entity<TeacherLeave>()
            .Property(t => t.LeaveType)
            .HasConversion<string>()
            .HasColumnType("nvarchar(50)");

        modelBuilder.Entity<TeacherLeave>()
            .Property(t => t.Status)
            .HasConversion<string>()
            .HasColumnType("nvarchar(50)");

        modelBuilder.Entity<TeacherSalaryAdvance>()
            .Property(t => t.Status)
            .HasConversion<string>()
            .HasColumnType("nvarchar(50)");

        modelBuilder.Entity<TeacherSalaryPayment>()
            .Property(t => t.PaymentMode)
            .HasConversion<string>()
            .HasColumnType("nvarchar(50)");

        // Unique index: one attendance record per teacher per date per stream (School vs Coaching)
        modelBuilder.Entity<TeacherAttendance>()
            .HasIndex(t => new { t.TeacherId, t.AttendanceDate, t.Stream })
            .IsUnique();

        modelBuilder.Entity<StudentAttendance>()
            .HasIndex(t => new { t.StudentId, t.AttendanceDate, t.Stream })
            .IsUnique();

        modelBuilder.Entity<AttendanceSettings>()
            .HasIndex(x => x.TenantId)
            .IsUnique();

        modelBuilder.Entity<BiometricDevice>()
            .HasIndex(x => new { x.TenantId, x.SerialNumber })
            .IsUnique()
            .HasFilter("[SerialNumber] IS NOT NULL");

        modelBuilder.Entity<BiometricDeviceModel>()
            .HasIndex(x => new { x.Brand, x.ModelCode })
            .IsUnique();

        modelBuilder.Entity<BiometricEventLog>()
            .HasIndex(x => new { x.TenantId, x.DeviceEventId })
            .IsUnique()
            .HasFilter("[DeviceEventId] IS NOT NULL");

        // Unique index: one salary payment per teacher per month/year
        modelBuilder.Entity<TeacherSalaryPayment>()
            .HasIndex(t => new { t.TeacherId, t.PaymentMonth, t.PaymentYear })
            .IsUnique();

        ConfigureOrnamentsSchema(modelBuilder);

        SeedData(modelBuilder);
    }

    private void ConfigureOrnamentsSchema(ModelBuilder modelBuilder)
    {
        // Weight columns use 3-decimal gram precision (override global 18,2 convention)
        modelBuilder.Entity<OrnamentItem>(e =>
        {
            e.Property(x => x.CurrentGrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.CurrentStoneWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.CurrentNetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.Category).WithMany(c => c.Items).HasForeignKey(x => x.CategoryId).IsRequired(false).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => new { x.TenantId, x.ItemCode });
            e.HasIndex(x => new { x.TenantId, x.Barcode });
        });

        modelBuilder.Entity<OrnamentPurchaseOrder>(e =>
        {
            e.Property(x => x.TotalGrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.TotalStoneWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.TotalNetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.TenantId, x.PoDate });
        });
        modelBuilder.Entity<OrnamentPurchaseOrderItem>(e =>
        {
            e.Property(x => x.GrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.StoneWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.NetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.PurchaseOrder).WithMany(p => p.Items).HasForeignKey(x => x.PurchaseOrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.OrnamentItem).WithMany().HasForeignKey(x => x.OrnamentItemId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<OrnamentPurchaseReturn>(e =>
        {
            e.Property(x => x.TotalGrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.TotalNetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.PurchaseOrder).WithMany().HasForeignKey(x => x.PurchaseOrderId).IsRequired(false).OnDelete(DeleteBehavior.SetNull);
        });
        modelBuilder.Entity<OrnamentPurchaseReturnItem>(e =>
        {
            e.Property(x => x.GrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.NetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.PurchaseReturn).WithMany(p => p.Items).HasForeignKey(x => x.PurchaseReturnId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.OrnamentItem).WithMany().HasForeignKey(x => x.OrnamentItemId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<OrnamentSalesOrder>(e =>
        {
            e.Property(x => x.TotalGrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.TotalStoneWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.TotalNetWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.OldGoldExchangeWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.TenantId, x.OrderDate });
        });
        modelBuilder.Entity<OrnamentSalesOrderItem>(e =>
        {
            e.Property(x => x.GrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.StoneWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.NetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.SalesOrder).WithMany(p => p.Items).HasForeignKey(x => x.SalesOrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.OrnamentItem).WithMany().HasForeignKey(x => x.OrnamentItemId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<OrnamentSaleReturn>(e =>
        {
            e.Property(x => x.TotalGrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.TotalNetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.SalesOrder).WithMany().HasForeignKey(x => x.SalesOrderId).IsRequired(false).OnDelete(DeleteBehavior.SetNull);
        });
        modelBuilder.Entity<OrnamentSaleReturnItem>(e =>
        {
            e.Property(x => x.GrossWeight).HasColumnType("decimal(18,3)");
            e.Property(x => x.NetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.SaleReturn).WithMany(p => p.Items).HasForeignKey(x => x.SaleReturnId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.OrnamentItem).WithMany().HasForeignKey(x => x.OrnamentItemId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<OrnamentStockMovement>(e =>
        {
            e.Property(x => x.GrossWeightChange).HasColumnType("decimal(18,3)");
            e.Property(x => x.NetWeightChange).HasColumnType("decimal(18,3)");
            e.Property(x => x.BalanceNetWeight).HasColumnType("decimal(18,3)");
            e.HasOne(x => x.OrnamentItem).WithMany().HasForeignKey(x => x.OrnamentItemId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.TenantId, x.OrnamentItemId, x.MovementDate });
        });

        modelBuilder.Entity<OrnamentPartyLedger>(e =>
        {
            e.HasOne(x => x.Party).WithMany().HasForeignKey(x => x.PartyId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.TenantId, x.PartyId, x.EntryDate });
        });

        // Strict Multi-Tenant + Multi-Branch Query Filters on all orn.* tables
        modelBuilder.Entity<OrnamentMetalRate>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentCategory>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentRack>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentParty>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentPurchaseOrder>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentPurchaseOrderItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentPurchaseReturn>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentPurchaseReturnItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentSalesOrder>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentSalesOrderItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentSaleReturn>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentSaleReturnItem>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentStockMovement>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentPartyLedger>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
        modelBuilder.Entity<OrnamentBillSequence>().HasQueryFilter(x =>
            (_currentUserService.IsSystemContext || (_currentUserService.TenantId != Guid.Empty && x.TenantId == _currentUserService.TenantId)) &&
            (_currentUserService.BranchId == null || x.BranchId == null || x.BranchId == _currentUserService.BranchId));
    }

    private void SeedData(ModelBuilder modelBuilder)
    {
        var tenantId = Guid.Parse("11111111-1111-1111-1111-111111111111");

        modelBuilder.Entity<Tenant>().HasData(new Tenant
        {
            Id = tenantId,
            Name = "Apex Coaching Academy",
            Code = "APEX",
            ContactPhone = "+919876543210",
            Address = "101 Knowledge Park, New Delhi",
            IsActive = true,
            CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
        });

        var batch1Id = Guid.Parse("55555555-5555-5555-5555-555555555555");
        var batch2Id = Guid.Parse("66666666-6666-6666-6666-666666666666");

        modelBuilder.Entity<Batch>().HasData(
            new Batch
            {
                Id = batch1Id,
                TenantId = tenantId,
                Name = "Class 10th - Science & Math Batch A",
                Subject = "Physics, Chemistry, Math",
                AcademicYear = "2026-2027",
                StandardMonthlyFee = 3500
            },
            new Batch
            {
                Id = batch2Id,
                TenantId = tenantId,
                Name = "Class 12th - Board + JEE Physics Target",
                Subject = "Physics",
                AcademicYear = "2026-2027",
                StandardMonthlyFee = 4500
            }
        );

        var student1Id = Guid.Parse("77777777-7777-7777-7777-777777777777");
        var student2Id = Guid.Parse("88888888-8888-8888-8888-888888888888");
        var student3Id = Guid.Parse("99999999-9999-9999-9999-999999999999");

        modelBuilder.Entity<Student>().HasData(
            new Student
            {
                Id = student1Id,
                TenantId = tenantId,
                BatchId = batch1Id,
                RollNumber = "APX-10-001",
                StudentName = "Rahul Verma",
                ParentName = "Ramesh Verma",
                ParentWhatsAppPhone = "+919988776655",
                Address = "Sector 14, Gurgaon",
                IsActive = true,
                JoiningDate = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Student
            {
                Id = student2Id,
                TenantId = tenantId,
                BatchId = batch1Id,
                RollNumber = "APX-10-002",
                StudentName = "Priya Sharma",
                ParentName = "Vikram Sharma",
                ParentWhatsAppPhone = "+919988776644",
                Address = "DLF Phase 3, Gurgaon",
                IsActive = true,
                JoiningDate = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Student
            {
                Id = student3Id,
                TenantId = tenantId,
                BatchId = batch2Id,
                RollNumber = "APX-12-005",
                StudentName = "Aman Gupta",
                ParentName = "Sunil Gupta",
                ParentWhatsAppPhone = "+919988776633",
                Address = "Green Park, Delhi",
                IsActive = true,
                JoiningDate = new DateTime(2026, 4, 15, 0, 0, 0, DateTimeKind.Utc)
            }
        );

        modelBuilder.Entity<FeeInvoice>().HasData(
            new FeeInvoice
            {
                Id = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
                TenantId = tenantId,
                StudentId = student1Id,
                InvoiceNumber = "INV-2026-0801",
                Title = "Tuition Fee - August 2026",
                TotalAmount = 3500,
                PaidAmount = 3500,
                DueDate = new DateTime(2026, 8, 10, 0, 0, 0, DateTimeKind.Utc),
                Status = InvoiceStatus.Paid
            },
            new FeeInvoice
            {
                Id = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
                TenantId = tenantId,
                StudentId = student2Id,
                InvoiceNumber = "INV-2026-0802",
                Title = "Tuition Fee - August 2026",
                TotalAmount = 3500,
                PaidAmount = 1500,
                DueDate = new DateTime(2026, 8, 10, 0, 0, 0, DateTimeKind.Utc),
                Status = InvoiceStatus.Partial
            },
            new FeeInvoice
            {
                Id = Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc"),
                TenantId = tenantId,
                StudentId = student3Id,
                InvoiceNumber = "INV-2026-0803",
                Title = "Tuition Fee - August 2026",
                TotalAmount = 4500,
                PaidAmount = 0,
                DueDate = new DateTime(2026, 8, 10, 0, 0, 0, DateTimeKind.Utc),
                Status = InvoiceStatus.Overdue
            }
        );

        // ─── Teacher Seed Data ────────────────────────────────────
        var teacher1Id = Guid.Parse("eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee");
        var teacher2Id = Guid.Parse("ffffffff-ffff-ffff-ffff-ffffffffffff");

        modelBuilder.Entity<Teacher>().HasData(
            new Teacher
            {
                Id = teacher1Id,
                TenantId = tenantId,
                EmployeeCode = "TCH-001",
                FullName = "Anita Verma",
                FatherName = "Ramesh Verma",
                Gender = Gender.Female,
                DateOfBirth = new DateTime(1988, 3, 15, 0, 0, 0, DateTimeKind.Utc),
                Qualification = "M.Sc Physics, B.Ed",
                Specialization = "Physics",
                ExperienceYears = 8,
                PhoneNumber = "+919876543211",
                WhatsAppPhone = "+919876543211",
                Email = "anita@apexcoaching.com",
                Address = "Sector 21, Gurgaon",
                JoiningDate = new DateTime(2020, 7, 1, 0, 0, 0, DateTimeKind.Utc),
                IsActive = true,
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Teacher
            {
                Id = teacher2Id,
                TenantId = tenantId,
                EmployeeCode = "TCH-002",
                FullName = "Vikram Joshi",
                FatherName = "Mohan Joshi",
                Gender = Gender.Male,
                DateOfBirth = new DateTime(1985, 11, 22, 0, 0, 0, DateTimeKind.Utc),
                Qualification = "M.Sc Mathematics",
                Specialization = "Mathematics",
                ExperienceYears = 12,
                PhoneNumber = "+919876543220",
                WhatsAppPhone = "+919876543220",
                Email = "vikram@apexcoaching.com",
                Address = "DLF Phase 1, Gurgaon",
                JoiningDate = new DateTime(2018, 4, 1, 0, 0, 0, DateTimeKind.Utc),
                IsActive = true,
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            }
        );

        modelBuilder.Entity<TeacherBatchAssignment>().HasData(
            new TeacherBatchAssignment
            {
                Id = Guid.Parse("11111111-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
                TenantId = tenantId,
                TeacherId = teacher1Id,
                BatchId = batch1Id,
                Subject = "Physics",
                DaysOfWeek = "Mon,Wed,Fri",
                TimeSlot = "08:00-09:30",
                IsActive = true,
                AssignedAt = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new TeacherBatchAssignment
            {
                Id = Guid.Parse("22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
                TenantId = tenantId,
                TeacherId = teacher1Id,
                BatchId = batch2Id,
                Subject = "Physics",
                DaysOfWeek = "Tue,Thu,Sat",
                TimeSlot = "10:00-11:30",
                IsActive = true,
                AssignedAt = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new TeacherBatchAssignment
            {
                Id = Guid.Parse("33333333-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
                TenantId = tenantId,
                TeacherId = teacher2Id,
                BatchId = batch1Id,
                Subject = "Mathematics",
                DaysOfWeek = "Mon,Wed,Fri",
                TimeSlot = "09:30-11:00",
                IsActive = true,
                AssignedAt = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            }
        );

        modelBuilder.Entity<TeacherSalary>().HasData(
            new TeacherSalary
            {
                Id = Guid.Parse("11111111-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
                TenantId = tenantId,
                TeacherId = teacher1Id,
                BasicSalary = 30000,
                HRA = 6000,
                OtherAllowances = 4000,
                PFDeduction = 3600,
                TDSDeduction = 0,
                OtherDeductions = 0,
                EffectiveFrom = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc),
                IsActive = true,
                CreatedAt = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new TeacherSalary
            {
                Id = Guid.Parse("22222222-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
                TenantId = tenantId,
                TeacherId = teacher2Id,
                BasicSalary = 35000,
                HRA = 7000,
                OtherAllowances = 5000,
                PFDeduction = 4200,
                TDSDeduction = 1000,
                OtherDeductions = 0,
                EffectiveFrom = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc),
                IsActive = true,
                CreatedAt = new DateTime(2026, 4, 1, 0, 0, 0, DateTimeKind.Utc)
            }
        );

        var test1Id = Guid.Parse("dddddddd-dddd-dddd-dddd-dddddddddddd");
        modelBuilder.Entity<Test>().HasData(new Test
        {
            Id = test1Id,
            TenantId = tenantId,
            BatchId = batch1Id,
            Title = "Unit Test 3 - Newton's Laws of Motion",
            Subject = "Physics",
            MaxMarks = 50,
            TestDate = new DateTime(2026, 8, 25, 0, 0, 0, DateTimeKind.Utc)
        });

        modelBuilder.Entity<TestMarks>().HasData(
            new TestMarks
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                TestId = test1Id,
                StudentId = student1Id,
                MarksObtained = 46,
                Rank = 1,
                IsAbsent = false,
                Remarks = "Excellent conceptual understanding"
            },
            new TestMarks
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                TestId = test1Id,
                StudentId = student2Id,
                MarksObtained = 41,
                Rank = 2,
                IsAbsent = false,
                Remarks = "Good effort, work on numericals"
            }
        );
    }

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        PrepareChanges();
        await ValidateBranchAssignmentsAsync(cancellationToken);

        try
        {
            return await base.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex)
        {
            var inner = ex.InnerException?.Message ?? ex.Message;
            Console.WriteLine($"[IMSERP DbUpdateException]: {inner}");
            throw new Exception($"Database update error: {inner}", ex);
        }
    }

    public override int SaveChanges()
    {
        PrepareChanges();
        ValidateBranchAssignments();
        return base.SaveChanges();
    }

    private void PrepareChanges()
    {
        if (_currentUserService.IsSystemContext)
        {
            return;
        }

        var tenantId = _currentUserService.TenantId;
        var branchId = _currentUserService.BranchId;
        var isPlatformAdministrator = string.Equals(_currentUserService.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var entries = ChangeTracker.Entries()
            .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .ToList();

        foreach (var entry in entries)
        {
            var tenantProperty = entry.Properties.FirstOrDefault(property => property.Metadata.Name == "TenantId");
            if (tenantProperty != null && !isPlatformAdministrator)
            {
                var entityTenantId = tenantProperty.CurrentValue is Guid value ? value : Guid.Empty;
                if (entry.State == EntityState.Added && entityTenantId == Guid.Empty && tenantId != Guid.Empty)
                {
                    tenantProperty.CurrentValue = tenantId;
                    entityTenantId = tenantId;
                }

                var originalTenantId = tenantProperty.OriginalValue is Guid originalValue
                    ? originalValue
                    : Guid.Empty;
                if (tenantId != Guid.Empty &&
                    (entityTenantId != tenantId ||
                     ((entry.State is EntityState.Modified or EntityState.Deleted) && originalTenantId != tenantId)))
                {
                    throw new UnauthorizedAccessException("Cannot create or modify records outside the authenticated tenant.");
                }

                if (tenantId == Guid.Empty && (!_currentUserService.IsTrustedTenantWrite || entityTenantId == Guid.Empty))
                {
                    throw new UnauthorizedAccessException("A verified tenant context is required to write tenant data.");
                }
            }

            if (!isPlatformAdministrator &&
                tenantId != Guid.Empty &&
                entry.State == EntityState.Added &&
                branchId.HasValue &&
                branchId.Value != Guid.Empty)
            {
                var branchProperty = entry.Properties.FirstOrDefault(property => property.Metadata.Name == "BranchId");
                if (branchProperty != null)
                {
                    if (branchProperty.CurrentValue == null ||
                        (branchProperty.CurrentValue is Guid value && value == Guid.Empty))
                    {
                        branchProperty.CurrentValue = branchProperty.Metadata.ClrType == typeof(Guid)
                            ? branchId.Value
                            : (Guid?)branchId.Value;
                    }
                    else if (branchProperty.CurrentValue is Guid assignedBranchId && assignedBranchId != branchId.Value)
                    {
                        throw new UnauthorizedAccessException("Cannot create records outside the active branch.");
                    }
                }
            }

            if ((entry.State is EntityState.Modified or EntityState.Deleted) &&
                !isPlatformAdministrator &&
                tenantId != Guid.Empty &&
                branchId.HasValue)
            {
                var branchProperty = entry.Properties.FirstOrDefault(property => property.Metadata.Name == "BranchId");
                if (branchProperty != null)
                {
                    var originalBranchId = branchProperty.OriginalValue is Guid originalValue
                        ? originalValue
                        : Guid.Empty;
                    var currentBranchId = branchProperty.CurrentValue is Guid currentValue
                        ? currentValue
                        : Guid.Empty;
                    if ((originalBranchId != Guid.Empty && originalBranchId != branchId.Value) ||
                        (currentBranchId != Guid.Empty && currentBranchId != branchId.Value) ||
                        (originalBranchId == branchId.Value && currentBranchId == Guid.Empty))
                    {
                        throw new UnauthorizedAccessException("Cannot modify records outside the active branch.");
                    }
                }
            }

            if (entry.State is EntityState.Added or EntityState.Modified)
            {
                var biometricProperty = entry.Properties.FirstOrDefault(property => property.Metadata.Name == "BiometricUserId");
                if (biometricProperty != null)
                {
                    if (biometricProperty.CurrentValue is string biometricUserId && string.IsNullOrWhiteSpace(biometricUserId))
                    {
                        biometricProperty.CurrentValue = null;
                    }

                    var isDeletedProperty = entry.Properties.FirstOrDefault(property => property.Metadata.Name == "IsDeleted");
                    if (isDeletedProperty?.CurrentValue is true)
                    {
                        biometricProperty.CurrentValue = null;
                    }
                }

                if (entry.Entity is StudentAttendance att && !string.IsNullOrEmpty(att.CaptureSource) && att.CaptureSource.Length > 20)
                {
                    att.CaptureSource = att.CaptureSource[..20];
                }
            }
        }
    }

    private Guid[] GetChangedBranchIds()
    {
        var branchIds = new HashSet<Guid>();
        foreach (var entry in ChangeTracker.Entries()
                     .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var property = entry.Properties.FirstOrDefault(candidate => candidate.Metadata.Name == "BranchId");
            if (property?.CurrentValue is Guid currentValue && currentValue != Guid.Empty)
            {
                branchIds.Add(currentValue);
            }
            if ((entry.State is EntityState.Modified or EntityState.Deleted) &&
                property?.OriginalValue is Guid originalValue && originalValue != Guid.Empty)
            {
                branchIds.Add(originalValue);
            }
        }

        var newBranchIds = ChangeTracker.Entries<Branch>()
            .Where(entry => entry.State == EntityState.Added && entry.Entity.TenantId == _currentUserService.TenantId)
            .Select(entry => entry.Entity.Id)
            .ToHashSet();
        branchIds.ExceptWith(newBranchIds);
        return branchIds.ToArray();
    }

    private bool ShouldSkipBranchValidation()
    {
        var tenantId = _currentUserService.TenantId;
        return _currentUserService.IsSystemContext ||
               tenantId == Guid.Empty ||
               string.Equals(_currentUserService.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
    }

    private async Task ValidateBranchAssignmentsAsync(CancellationToken cancellationToken)
    {
        if (ShouldSkipBranchValidation())
        {
            return;
        }

        var branchIds = GetChangedBranchIds();
        if (branchIds.Length == 0)
        {
            return;
        }

        var tenantId = _currentUserService.TenantId;
        var validBranchCount = await Branches
            .IgnoreQueryFilters()
            .CountAsync(branch => branch.TenantId == tenantId && branchIds.Contains(branch.Id), cancellationToken);
        if (validBranchCount != branchIds.Length)
        {
            throw new UnauthorizedAccessException("Branch assignments must belong to the authenticated tenant.");
        }
    }

    private void ValidateBranchAssignments()
    {
        if (ShouldSkipBranchValidation())
        {
            return;
        }

        var branchIds = GetChangedBranchIds();
        if (branchIds.Length == 0)
        {
            return;
        }

        var tenantId = _currentUserService.TenantId;
        var validBranchCount = Branches
            .IgnoreQueryFilters()
            .Count(branch => branch.TenantId == tenantId && branchIds.Contains(branch.Id));
        if (validBranchCount != branchIds.Length)
        {
            throw new UnauthorizedAccessException("Branch assignments must belong to the authenticated tenant.");
        }
    }
}
