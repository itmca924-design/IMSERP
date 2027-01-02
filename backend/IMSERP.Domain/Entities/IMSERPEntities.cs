using System.ComponentModel.DataAnnotations.Schema;
using IMSERP.Domain.Enums;

namespace IMSERP.Domain.Entities;

public class Tenant
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? ContactPhone { get; set; }
    public string? Address { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Pincode { get; set; }
    public string? Website { get; set; }
    public string? AffiliationNumber { get; set; }
    public string? EstablishedYear { get; set; }
    public string? ProfilePhoto { get; set; }
    public string? OfficialSeal { get; set; }
    public string? DigitalSignature { get; set; }
    public string? OfficialSealsJson { get; set; }
    public string? DigitalSignaturesJson { get; set; }
    public string? WhatsAppPhoneId { get; set; }
    public string? WhatsAppAccessToken { get; set; }
    public bool HasSchoolModule { get; set; } = true;
    public bool HasCoachingModule { get; set; } = true;
    public bool HasHostelModule { get; set; } = true;
    public bool HasLibraryModule { get; set; } = true;
    public bool HasTransportModule { get; set; } = true;
    public bool HasOrnamentsModule { get; set; } = false;
    public string? LicensedModules { get; set; }
    public string? UpiId { get; set; }
    public string? UpiMerchantName { get; set; }
    public string? UpiMerchantCode { get; set; } = "8211";
    public bool UpiQrEnabled { get; set; } = true;
    public bool UpiAutoVerify { get; set; } = true;
    public string? BankName { get; set; }
    public string? BankAccountNumber { get; set; }
    public string? BankIfscCode { get; set; }
    public string? BankAccountHolderName { get; set; }
    public string? BankAccountType { get; set; } = "Current";
    public string? BankBranch { get; set; }
    public string SubscriptionPlan { get; set; } = "FreeTrial";
    public string SubscriptionStatus { get; set; } = "TrialActive";
    public DateTime? TrialStartDate { get; set; }
    public DateTime? TrialEndDate { get; set; }
    public DateTime? PaidUntil { get; set; }
    public int MaxStudentsLimit { get; set; } = 50;
    public int MaxBranchesLimit { get; set; } = 1;
    public bool AllowMultiBranch { get; set; } = false;
    public int MaxBiometricDevicesLimit { get; set; } = 1;
    public bool AllowCustomerBiometricDeviceManage { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<Branch> Branches { get; set; } = new List<Branch>();
}

public class StudentRetentionIntervention
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public DateTime InterventionDate { get; set; } = DateTime.UtcNow;
    public string InterventionType { get; set; } = "ParentCounseling"; // ParentCounseling, WhatsAppOutreach, PhoneCall, FeeConcession, HomeVisit
    public string CounselorName { get; set; } = string.Empty;
    public string? ParentFeedback { get; set; }
    public string ReasonForRisk { get; set; } = "Other"; // Financial, AcademicStruggle, LongAbsence, Relocation, Health, Other
    public string OutcomeStatus { get; set; } = "UnderMonitoring"; // Retained, UnderMonitoring, FinancialReliefGiven, TcRequested, LeftSchool
    public DateTime? NextFollowUpDate { get; set; }
    public string? ActionNotes { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class TeacherQuestionPaper
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string ClassName { get; set; } = string.Empty;
    public string BoardOrCurriculum { get; set; } = "CBSE / State Board";
    public int TotalMarks { get; set; } = 50;
    public int DurationMinutes { get; set; } = 90;
    public string DifficultyLevel { get; set; } = "Balanced"; // Easy, Moderate, Challenging, Balanced
    public string Language { get; set; } = "Bilingual"; // Hindi, English, Bilingual
    public string ChaptersList { get; set; } = string.Empty;
    public string GeneralInstructions { get; set; } = string.Empty;
    public string PaperSectionsJson { get; set; } = string.Empty; // JSON structure of sections & questions
    public string MarkingSchemeJson { get; set; } = string.Empty; // Answers and step marking
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class TeacherAiLessonPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string ClassName { get; set; } = string.Empty;
    public string TopicOrChapter { get; set; } = string.Empty;
    public int TotalPeriods { get; set; } = 4;
    public string PedagogicalApproach { get; set; } = "Experiential & Inquiry-Based (NEP 2020)";
    public string LearningObjectives { get; set; } = string.Empty;
    public string TeachingAidsAndResources { get; set; } = string.Empty;
    public string PlanPeriodsJson { get; set; } = string.Empty; // Period-by-period 5E breakdown
    public string FormativeAssessmentQuestions { get; set; } = string.Empty;
    public string HomeworkAndWorksheetAssignment { get; set; } = string.Empty;
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class Branch
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? ContactPhone { get; set; }
    public string? Address { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Pincode { get; set; }
    public string? UpiId { get; set; }
    public string? UpiMerchantName { get; set; }
    public string? BankName { get; set; }
    public string? BankAccountNumber { get; set; }
    public string? BankIfscCode { get; set; }
    public string? BankAccountHolderName { get; set; }
    public string? BankAccountType { get; set; } = "Current";
    public string? BankBranch { get; set; }
    public bool IsMainBranch { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    public ICollection<Room> Rooms { get; set; } = new List<Room>();
    public ICollection<User> Users { get; set; } = new List<User>();
    public ICollection<Batch> Batches { get; set; } = new List<Batch>();
    public ICollection<Student> Students { get; set; } = new List<Student>();
    public ICollection<Teacher> Teachers { get; set; } = new List<Teacher>();
}

public class Room
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public string RoomNumber { get; set; } = string.Empty;
    public int Capacity { get; set; } = 40;
    public string? Floor { get; set; }
    public bool IsActive { get; set; } = true;
    public string? SpeakerIp { get; set; }
    public int SpeakerPort { get; set; } = 80;
    public string SpeakerProtocol { get; set; } = "GenericHttp";
    public string? SpeakerEndpointTemplate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Branch? Branch { get; set; }
    public ICollection<Batch> Batches { get; set; } = new List<Batch>();
}

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Username { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public UserRole Role { get; set; }
    public Guid? RoleId { get; set; }
    
    [ForeignKey("RoleId")]
    public RoleEntity? AssignedRole { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public bool IsActive { get; set; } = true;
    public string? RefreshToken { get; set; }
    public DateTime? RefreshTokenExpiryTime { get; set; }
    public string? ActiveSessionId { get; set; }
    public DateTime? LastActiveAt { get; set; }
    public string? ProfilePhoto { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class RoleEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<RolePermission> RolePermissions { get; set; } = new List<RolePermission>();
}

public class SubjectEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Code { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class ClassSubject
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ClassId { get; set; }
    public Guid SubjectId { get; set; }
    public Guid? TeacherId { get; set; }
    public bool IsCompulsory { get; set; } = true;
    public int TotalMarks { get; set; } = 100;
    public int PassingMarks { get; set; } = 33;
    public int DisplayOrder { get; set; } = 0;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SubjectId")]
    public SubjectEntity? Subject { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class MenuItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? RouteUrl { get; set; }
    public string? Icon { get; set; }
    public Guid? ParentId { get; set; }
    public int SortOrder { get; set; } = 0;
    public string Module { get; set; } = "Master";
    public bool IsActive { get; set; } = true;

    [ForeignKey("TenantId")]
    public Tenant? Tenant { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public MenuItem? Parent { get; set; }
    public ICollection<MenuItem> Children { get; set; } = new List<MenuItem>();
}

public class RolePermission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoleId { get; set; }
    public Guid MenuItemId { get; set; }
    public bool CanView { get; set; } = true;
    public bool CanCreate { get; set; } = true;
    public bool CanEdit { get; set; } = true;
    public bool CanDelete { get; set; } = true;

    public RoleEntity? Role { get; set; }
    public MenuItem? MenuItem { get; set; }
}

public class Batch
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? RoomId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? MentorTeacherId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string AcademicYear { get; set; } = string.Empty;
    public decimal StandardMonthlyFee { get; set; }
    public string? Shift { get; set; } = "Morning"; // Morning, Afternoon, Evening
    public string? StartTime { get; set; } // e.g. "05:00"
    public string? EndTime { get; set; } // e.g. "07:30"
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; } = false;
    public DateTime? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("RoomId")]
    public Room? Room { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("MentorTeacherId")]
    public Teacher? MentorTeacher { get; set; }

    public ICollection<Student> Students { get; set; } = new List<Student>();
}

public class SchoolClass
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Code { get; set; }
    public int DisplayOrder { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public string AcademicScope { get; set; } = "Both";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<SchoolSection> Sections { get; set; } = new List<SchoolSection>();
    public ICollection<Student> Students { get; set; } = new List<Student>();
    public ICollection<Batch> Batches { get; set; } = new List<Batch>();
}

public class SchoolSection
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ClassId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int MaxCapacity { get; set; } = 45;
    public Guid? RoomId { get; set; }
    public Guid? ClassTeacherId { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("RoomId")]
    public Room? Room { get; set; }

    [ForeignKey("ClassTeacherId")]
    public Teacher? ClassTeacher { get; set; }

    public ICollection<Student> Students { get; set; } = new List<Student>();
}

public class Student
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public string RollNumber { get; set; } = string.Empty;
    public string? SchoolRollNumber { get; set; }
    public string? CoachingRollNumber { get; set; }
    public string? AdmissionNumber { get; set; }
    public bool IsSchoolStudent { get; set; } = false;
    public bool IsCoachingStudent { get; set; } = true;
    public bool IsHostelStudent { get; set; } = false;
    public Guid? HostelBedId { get; set; }
    public bool IsLibraryMember { get; set; } = false;
    public string? LibraryCardNumber { get; set; }
    public string? LibraryMembershipType { get; set; }
    public int MaxLibraryBooks { get; set; } = 2;
    public decimal MonthlyLibraryFee { get; set; } = 0;
    // Transport fields
    public bool IsTransportStudent { get; set; } = false;
    public Guid? TransportAllocationId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string ParentName { get; set; } = string.Empty;
    public string ParentWhatsAppPhone { get; set; } = string.Empty;
    public string? MotherName { get; set; }
    public string? Gender { get; set; }
    public DateTime? DateOfBirth { get; set; }
    public string? BloodGroup { get; set; }
    public string? Address { get; set; }
    public string? Country { get; set; }
    public string? State { get; set; }
    public string? District { get; set; }
    public string? Block { get; set; }
    public string? CityOrVillage { get; set; }
    public string? PinCode { get; set; }
    public string? HouseStreet { get; set; }
    public string? ProfilePhoto { get; set; }
    public bool IsActive { get; set; } = true;
    public bool IsDeleted { get; set; } = false;
    public DateTime? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }
    public DateTime JoiningDate { get; set; } = DateTime.UtcNow;
    public DateTime? CoachingJoiningDate { get; set; }
    public DateTime? LeavingDate { get; set; }
    public string? LeavingReason { get; set; }  // TC | Transfer | Rustication | Expelled | Other
    public string? TCNumber { get; set; }
    // Temporary Enrollment Suspension (Student remains enrolled; attendance/portal restricted)
    public bool IsSuspended { get; set; } = false;
    public DateTime? SuspendedFromDate { get; set; }
    public DateTime? SuspendedUntilDate { get; set; }
    public string? SuspensionReason { get; set; } // Fee Hold | Discipline | Long Absence | Parent Request | Other
    public string? SuspensionRemarks { get; set; }
    public bool PauseFeesDuringSuspension { get; set; } = false;
    public Guid? SuspendedByUserId { get; set; }
    public DateTime? ResumedAt { get; set; }
    // Principal / Admin Emergency Fee Undertaking Override for Exam Admit Cards
    public DateTime? ExamFeeOverrideUntilDate { get; set; }
    public string? ExamFeeOverrideRemarks { get; set; }
    public Guid? ExamFeeOverrideByUserId { get; set; }
    public string? BiometricUserId { get; set; }
    public Guid? UserId { get; set; }
    public Guid? ParentUserId { get; set; }
    // Standard ERP & Compliance Fields (UDISE+, NEP 2020)
    public string? AadhaarNumber { get; set; }
    public string? PenNumber { get; set; }
    public string? ApaarId { get; set; }
    public string? Category { get; set; } // General | OBC | SC | ST | EWS
    public string? Religion { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactPhone { get; set; }
    public string? PreviousSchoolName { get; set; }
    public decimal AdvanceBalance { get; set; } = 0m;
    public string? PreviousBoard { get; set; }
    // Dynamic Multi-Tenant Custom Fields (JSON dictionary: { "field_key": "value" })
    public string? CustomFieldsJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }

    [ForeignKey("HostelBedId")]
    public HostelBed? HostelBed { get; set; }

    [ForeignKey("TransportAllocationId")]
    public TransportAllocation? TransportAllocation { get; set; }

    public Guid? HouseId { get; set; }

    [ForeignKey("HouseId")]
    public SchoolHouse? House { get; set; }

    public ICollection<FeeInvoice> FeeInvoices { get; set; } = new List<FeeInvoice>();
    public ICollection<TestMarks> TestMarks { get; set; } = new List<TestMarks>();
    public ICollection<StudentAttendance> Attendances { get; set; } = new List<StudentAttendance>();
    public ICollection<HostelAllocation> HostelAllocations { get; set; } = new List<HostelAllocation>();
    public ICollection<HostelGatePass> HostelGatePasses { get; set; } = new List<HostelGatePass>();
    public ICollection<HostelAttendance> HostelAttendances { get; set; } = new List<HostelAttendance>();
    public ICollection<StudentPromotionHistory> PromotionHistories { get; set; } = new List<StudentPromotionHistory>();
    public ICollection<StudentDocument> Documents { get; set; } = new List<StudentDocument>();
    public ICollection<StudentAchievement> Achievements { get; set; } = new List<StudentAchievement>();
    public ICollection<StudentDisciplinaryRecord> DisciplinaryRecords { get; set; } = new List<StudentDisciplinaryRecord>();
    public ICollection<StudentPtmRecord> PtmRecords { get; set; } = new List<StudentPtmRecord>();
    public ICollection<StudentHealthRecord> HealthRecords { get; set; } = new List<StudentHealthRecord>();
    public ICollection<StudentSibling> Siblings { get; set; } = new List<StudentSibling>();
}

public class StudentPromotionHistory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? FromClassId { get; set; }
    public Guid? FromSectionId { get; set; }
    public Guid? FromBatchId { get; set; }
    public string? FromRollNumber { get; set; }
    public string FromAcademicYear { get; set; } = string.Empty;
    public Guid? ToClassId { get; set; }
    public Guid? ToSectionId { get; set; }
    public Guid? ToBatchId { get; set; }
    public string? ToRollNumber { get; set; }
    public string ToAcademicYear { get; set; } = string.Empty;
    public string Scope { get; set; } = "School"; // "School", "Coaching"
    public string ResultStatus { get; set; } = "Promoted"; // "Promoted", "Detained", "Passed with Grace", "Double Promoted", "Migrated"
    public DateTime PromotionDate { get; set; } = DateTime.UtcNow;
    public string? PromotedBy { get; set; }
    public string? Remarks { get; set; }
    public decimal? ExamPercentage { get; set; }
    public string? ExamTotalMarks { get; set; } // e.g. "450/600"
    public string? ExamGrade { get; set; } // e.g. "A", "B", "Fail"
    public string? ExamResultStatus { get; set; } // e.g. "Passed", "Failed", "Passed with Grace"
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("FromClassId")]
    public SchoolClass? FromClass { get; set; }

    [ForeignKey("FromSectionId")]
    public SchoolSection? FromSection { get; set; }

    [ForeignKey("ToClassId")]
    public SchoolClass? ToClass { get; set; }

    [ForeignKey("ToSectionId")]
    public SchoolSection? ToSection { get; set; }

    [ForeignKey("FromBatchId")]
    public Batch? FromBatch { get; set; }

    [ForeignKey("ToBatchId")]
    public Batch? ToBatch { get; set; }
}

public class ExamSetting
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public decimal PassingPercentage { get; set; } = 33m;
    public int MaxCompartmentSubjects { get; set; } = 2;
    public bool AllowGraceMarks { get; set; } = true;
    public int MaxGraceMarks { get; set; } = 5;
    public string SchoolAffiliationNumber { get; set; } = $"CBSE/STATE-AFF-{DateTime.UtcNow.Year}";
    public string PrincipalSignTitle { get; set; } = "Principal / Headmaster";
    public string ClassTeacherSignTitle { get; set; } = "Class Teacher";
    public string ResultDeclarationNote { get; set; } = "Continuous and Comprehensive Evaluation Scheme";
    public string? OfficialSealUrl { get; set; }
    public string? PrincipalSignatureUrl { get; set; }
    // Standard Admit Card Fee Clearance Policy (StrictBlock | ProvisionalWithNotice | AllowAll)
    public string AdmitCardFeePolicy { get; set; } = "StrictBlock";
    public decimal AdmitCardMaxAllowedDue { get; set; } = 0m;
    public bool IncludeFutureInvoicesInAdmitCardDue { get; set; } = false;

    // UI-Driven Monthly Performance Formula & Grading Scale (Zero Hardcoding)
    public decimal MonthlyTestWeightPercent { get; set; } = 40m;
    public decimal MonthlyAttendanceWeightPercent { get; set; } = 25m;
    public decimal MonthlyHomeworkWeightPercent { get; set; } = 20m;
    public decimal MonthlyBehaviourWeightPercent { get; set; } = 15m;
    public string MonthlyZeroDataPolicy { get; set; } = "ExcludeAndNormalize"; // ExcludeAndNormalize | ZeroForMissing
    public string? GradeScaleJson { get; set; }

    // Dynamic session defaults based on current date (Indian Academic Session: April to March)
    public string? ActiveAcademicYear { get; set; } = CalculateCurrentSession();
    public string? NextAcademicYear { get; set; } = CalculateNextSession();
    public string? AvailableAcademicYears { get; set; } = CalculateRollingSessions();
    public string? AvailableExamTypes { get; set; } = "Unit Test 1,Unit Test 2,Quarterly Exam,Half Yearly Exam,Pre-Board Exam,Annual Exam";
    public int EvaluationDueDays { get; set; } = 7;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public static string CalculateCurrentSession()
    {
        var now = DateTime.UtcNow;
        return now.Month >= 4 ? $"{now.Year}-{now.Year + 1}" : $"{now.Year - 1}-{now.Year}";
    }

    public static string CalculateNextSession()
    {
        var now = DateTime.UtcNow;
        return now.Month >= 4 ? $"{now.Year + 1}-{now.Year + 2}" : $"{now.Year}-{now.Year + 1}";
    }

    public static string CalculateRollingSessions(int pastYears = 2, int futureYears = 4)
    {
        var now = DateTime.UtcNow;
        int baseYear = now.Month >= 4 ? now.Year : now.Year - 1;
        var list = new List<string>();
        for (int y = baseYear - pastYears; y <= baseYear + futureYears; y++)
        {
            list.Add($"{y}-{y + 1}");
        }
        return string.Join(",", list);
    }
}

    
public class StudentAttendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public DateTime AttendanceDate { get; set; }
    public string Stream { get; set; } = "School"; // "School" or "Coaching"
    public TeacherAttendanceStatus Status { get; set; } = TeacherAttendanceStatus.Present;
    public string? CheckInTime { get; set; }
    public string? CheckOutTime { get; set; }
    public string? Remarks { get; set; }
    public string? MarkedBy { get; set; }
    public string CaptureSource { get; set; } = "Manual";
    public string? BiometricDeviceId { get; set; }
    public string? BiometricEventId { get; set; }
    public DateTime? CapturedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public Student? Student { get; set; }
}

public class FeeInvoice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string InvoiceCategory { get; set; } = "Coaching";
    public decimal TotalAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal DueAmount => TotalAmount - PaidAmount;
    public DateTime DueDate { get; set; }
    public InvoiceStatus Status { get; set; } = InvoiceStatus.Pending;
    public string? CancellationReason { get; set; }
    public DateTime? CancelledAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string? CreatedByName { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public string? ClassName { get; set; }
    public string? SectionName { get; set; }
    public decimal ConcessionAmount { get; set; } = 0;
    public string? ConcessionReason { get; set; }
    public decimal AdvanceAdjustedAmount { get; set; } = 0m;
    public string? AdvanceAdjustedFromReceipt { get; set; }
    public DateTime? LastReminderSentAt { get; set; }
    public string? LastReminderStatus { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }

    public Student? Student { get; set; }
    public ICollection<FeePayment> Payments { get; set; } = new List<FeePayment>();
    public ICollection<FeeInvoiceItem> Items { get; set; } = new List<FeeInvoiceItem>();

    public bool CoversPeriod(int targetYear, int targetMonth) =>
        CheckCoversPeriod(InvoiceNumber, Title, DueDate, targetYear, targetMonth);

    public static bool CheckCoversPeriod(string? invoiceNumber, string? title, DateTime dueDate, int targetYear, int targetMonth)
    {
        var targetStart = new DateTime(targetYear, targetMonth, 1);
        var targetEnd = targetStart.AddMonths(1).AddDays(-1);

        // 1. DueDate directly inside the target month
        if (dueDate >= targetStart && dueDate <= targetEnd)
            return true;

        // 2. Title mentions a multi-month range "{Month1} {Year1} – {Month2} {Year2}" (e.g. "May 2025 – December 2025")
        if (!string.IsNullOrEmpty(title))
        {
            var rangeMatch = System.Text.RegularExpressions.Regex.Match(
                title,
                @"([A-Za-z]+)\s+(\d{4})\s*[–\-]\s*([A-Za-z]+)\s+(\d{4})",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (rangeMatch.Success &&
                DateTime.TryParseExact(
                    $"{rangeMatch.Groups[1].Value} {rangeMatch.Groups[2].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" },
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var rangeStart) &&
                DateTime.TryParseExact(
                    $"{rangeMatch.Groups[3].Value} {rangeMatch.Groups[4].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" },
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var rangeEndMonth))
            {
                var rangeEnd = new DateTime(rangeEndMonth.Year, rangeEndMonth.Month, 1).AddMonths(1).AddDays(-1);
                if (targetStart >= new DateTime(rangeStart.Year, rangeStart.Month, 1) && targetStart <= rangeEnd)
                    return true;
            }

            // 2b. Title mentions "{MonthName} {Year}", e.g. "October 2026"
            var monthName = targetStart.ToString("MMMM", System.Globalization.CultureInfo.InvariantCulture);
            var periodString = $"{monthName} {targetYear}";
            if (title.Contains(periodString, StringComparison.OrdinalIgnoreCase))
                return true;
        }

        // 3. Parse InvoiceNumber format: INV-yyyyMM[QHY]?-... or INV-HOSTEL-yyyyMM-...
        // e.g. INV-202608Q-481 -> year 2026, month 8, cycle Q (3 months: Aug, Sep, Oct)
        if (!string.IsNullOrEmpty(invoiceNumber))
        {
            var match = System.Text.RegularExpressions.Regex.Match(
                invoiceNumber,
                @"^INV-(?:HOSTEL-)?(\d{4})(\d{2})([QHY])?-",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);

            if (match.Success)
            {
                int invYear = int.Parse(match.Groups[1].Value);
                int invMonth = int.Parse(match.Groups[2].Value);
                string cycleType = match.Groups[3].Value.ToUpperInvariant();

                int cycleMonths = cycleType switch
                {
                    "Q" => 3,
                    "H" => 6,
                    "Y" => 12,
                    _ => 1
                };

                if (invMonth >= 1 && invMonth <= 12 && invYear >= 2000 && invYear <= 2100)
                {
                    var invStart = new DateTime(invYear, invMonth, 1);
                    var invEnd = invStart.AddMonths(cycleMonths).AddDays(-1);

                    if (targetStart >= invStart && targetStart <= invEnd)
                        return true;
                }
            }
        }

        return false;
    }
}

public class FeePayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid InvoiceId { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public decimal AmountPaid { get; set; }
    public PaymentMode Mode { get; set; } = PaymentMode.Cash;
    public string? TransactionRef { get; set; }
    public string? UpiRrn { get; set; }
    public string? PayerVpa { get; set; }
    public string? PayerName { get; set; }
    public string? PayerPhone { get; set; }
    public string? OnlinePaymentStatus { get; set; } = "Completed";
    public string? VerifiedBy { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public DateTime PaymentDate { get; set; } = DateTime.UtcNow;
    public string? Remarks { get; set; }
    public bool IsReversed { get; set; } = false;
    public DateTime? ReversedAt { get; set; }
    public string? ReversedBy { get; set; }
    public string? ReversalReason { get; set; }
    public string? ReversalType { get; set; } // "ClericalCorrection", "RefundToParent"
    public string? RefundMode { get; set; } // "Cash", "BankTransfer", "UPI"
    public string? RefundRecipient { get; set; }
    public string? RefundReference { get; set; }
    public decimal AdvanceDepositAmount { get; set; } = 0m;
    public bool IsAdvanceAdjustment { get; set; } = false;
    public string? ChequeNumber { get; set; }
    public string? ChequeBankName { get; set; }
    public string? ChequeStatus { get; set; } // Pending, Deposited, Cleared, Bounced
    public DateTime? ChequeClearedAt { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public FeeInvoice? Invoice { get; set; }
}

public class Test
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string? ExamType { get; set; } = "Annual Exam"; // "Annual Exam", "Half Yearly", "Term 1", "Unit Test"
    public string? AcademicYear { get; set; } = string.Empty;
    public decimal MaxMarks { get; set; }
    public decimal PassingMarks { get; set; } = 33;
    public DateTime TestDate { get; set; }
    public DateTimeOffset? ExamConductedAt { get; set; }
    public Guid? ExamConductedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public Batch? Batch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }

    public Guid? EvaluatorTeacherId { get; set; }
    [ForeignKey("EvaluatorTeacherId")]
    public Teacher? EvaluatorTeacher { get; set; }

    public string EvaluationStatus { get; set; } = "Scheduled"; // Scheduled, CopiesUnderEvaluation, EvaluationCompleted, MarksEntered, MarksLocked
    public DateTime? EvaluationDueDate { get; set; }
    public int? TotalCopiesIssued { get; set; }
    public DateTime? CopiesSubmittedDate { get; set; }
    public bool IsMarksLocked { get; set; } = false;
    public DateTime? MarksLockedAt { get; set; }
    public string? MarksLockedBy { get; set; }
    public string? EvaluationRemarks { get; set; }

    public ICollection<TestMarks> MarksList { get; set; } = new List<TestMarks>();
}

public class TestMarks
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid TestId { get; set; }
    public Guid StudentId { get; set; }
    public decimal MarksObtained { get; set; }
    public int Rank { get; set; }
    public bool IsAbsent { get; set; } = false;
    public string? Remarks { get; set; }

    public Test? Test { get; set; }
    public Student? Student { get; set; }
}

public class CoachingQuestionPaper
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TestId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? BatchId { get; set; }
    public string Subject { get; set; } = string.Empty;
    public string ChapterTitle { get; set; } = string.Empty;
    public string ChapterSourceType { get; set; } = "Text"; // Text, Pdf, Image
    public string? ChapterSourceText { get; set; }
    public string Language { get; set; } = "English"; // English, Hindi, Bilingual
    public int DurationMinutes { get; set; } = 60;
    public decimal TotalMarks { get; set; } = 20;
    public string? DifficultyMixJson { get; set; }
    public string? BlueprintJson { get; set; }
    public string QuestionsJson { get; set; } = "[]";
    public string? AnswerKeyJson { get; set; }
    public string? GeneralInstructions { get; set; }
    public string PaperStatus { get; set; } = "Draft"; // Draft, SubmittedForApproval, ApprovedAndLocked, RevisionRequested
    public string? RevisionRemarks { get; set; }
    public string? ApprovedBy { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public string? AiModelUsed { get; set; }
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("TestId")]
    public Test? Test { get; set; }
}

public class TenantAiConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Provider { get; set; } = "Gemini";
    public string ModelName { get; set; } = "gemini-2.5-flash";
    public string? ApiKey { get; set; }
    public bool IsEnabled { get; set; } = true;
    public string? UpdatedBy { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class CoachingExamHallAllocation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TestId { get; set; }
    public Guid? RoomId { get; set; }
    public string RoomName { get; set; } = string.Empty;
    public int Capacity { get; set; } = 30;
    public Guid? InvigilatorTeacherId { get; set; }
    public string? InvigilatorName { get; set; }
    public string? ExamStartTime { get; set; }
    public string? ExamEndTime { get; set; }
    public int SortOrder { get; set; } = 1;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class CoachingExamSeatAllocation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TestId { get; set; }
    public Guid HallAllocationId { get; set; }
    public Guid? RoomId { get; set; }
    public string RoomName { get; set; } = string.Empty;
    public Guid StudentId { get; set; }
    public string SeatNumber { get; set; } = string.Empty;
    public int BenchNumber { get; set; } = 1;
    public string AttendanceStatus { get; set; } = "Scheduled"; // Scheduled, Present, Absent
    public string? AttendanceSource { get; set; }
    public DateTimeOffset? AttendanceMarkedAt { get; set; }
    public Guid? AttendanceMarkedByUserId { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class WhatsAppLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string RecipientPhone { get; set; } = string.Empty;
    public string StudentName { get; set; } = string.Empty;
    public MessageType MessageType { get; set; }
    public string Content { get; set; } = string.Empty;
    public string Status { get; set; } = "Sent";
    public DateTime SentAt { get; set; } = DateTime.UtcNow;
    public string? MetaMessageId { get; set; }
    public string DeliveryState { get; set; } = "Accepted";
    public string? FailureReason { get; set; }
    public DateTime? DeliveryUpdatedAt { get; set; }
}

// ─── Teacher Module Entities ─────────────────────────────────

public class Teacher
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string EmployeeCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? FatherName { get; set; }
    public Gender Gender { get; set; } = Gender.Male;
    public DateTime? DateOfBirth { get; set; }
    public string? Qualification { get; set; }
    public string? Specialization { get; set; }
    public StaffType StaffType { get; set; } = StaffType.Teaching;
    public Guid? ClassificationId { get; set; }
    [ForeignKey("ClassificationId")]
    public StaffClassification? Classification { get; set; }
    public string? Department { get; set; }
    public string? Designation { get; set; }
    public int ExperienceYears { get; set; } = 0;
    public string PhoneNumber { get; set; } = string.Empty;
    public string? WhatsAppPhone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? PhotoUrl { get; set; }
    public DateTime JoiningDate { get; set; } = DateTime.UtcNow;
    public DateTime? LeavingDate { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string? BiometricUserId { get; set; }
    public Guid? UserId { get; set; }
    // Bank & Payroll Details
    public string? BankName { get; set; }
    public string? BankAccountNumber { get; set; }
    public string? BankIfscCode { get; set; }
    public string? BankAccountHolder { get; set; }
    public string? UpiId { get; set; }
    public string? PanNumber { get; set; }
    public string? AadhaarNumber { get; set; }
    public string? UanNumber { get; set; }
    public string? EmploymentType { get; set; }
    public string? BloodGroup { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactPhone { get; set; }
    // Transport fields
    public bool IsTransportStaff { get; set; } = false;
    public Guid? TransportAllocationId { get; set; }
    // Hostel / Staff Quarters fields
    public bool IsHostelResident { get; set; } = false;
    public Guid? HostelBedId { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("UserId")]
    public User? User { get; set; }

    [ForeignKey("TransportAllocationId")]
    public TransportAllocation? TransportAllocation { get; set; }

    [ForeignKey("HostelBedId")]
    public HostelBed? HostelBed { get; set; }

    public ICollection<TeacherBatchAssignment> BatchAssignments { get; set; } = new List<TeacherBatchAssignment>();
    public ICollection<TeacherAttendance> Attendances { get; set; } = new List<TeacherAttendance>();
    public ICollection<TeacherSalary> Salaries { get; set; } = new List<TeacherSalary>();
    public ICollection<TeacherSalaryPayment> SalaryPayments { get; set; } = new List<TeacherSalaryPayment>();
    public ICollection<TeacherSalaryAdvance> SalaryAdvances { get; set; } = new List<TeacherSalaryAdvance>();
    public ICollection<TeacherLeave> Leaves { get; set; } = new List<TeacherLeave>();
    public ICollection<TeacherFnFSettlement> FnFSettlements { get; set; } = new List<TeacherFnFSettlement>();
    public ICollection<TeacherSubstitution> OriginalSubstitutions { get; set; } = new List<TeacherSubstitution>();
    public ICollection<TeacherSubstitution> ProxySubstitutions { get; set; } = new List<TeacherSubstitution>();
    public ICollection<TeacherLessonPlan> LessonPlans { get; set; } = new List<TeacherLessonPlan>();
    public ICollection<TeacherDocument> Documents { get; set; } = new List<TeacherDocument>();
    public ICollection<StaffPromotionIncrement> PromotionIncrements { get; set; } = new List<StaffPromotionIncrement>();
}

public class TeacherBatchAssignment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid TeacherId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public string Subject { get; set; } = string.Empty;
    public string? DaysOfWeek { get; set; }
    public string? TimeSlot { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime AssignedAt { get; set; } = DateTime.UtcNow;

    public Teacher? Teacher { get; set; }
    public Batch? Batch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }
}

public class TeacherAttendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public DateTime AttendanceDate { get; set; }
    public string Stream { get; set; } = "School"; // "School" or "Coaching"
    public TeacherAttendanceStatus Status { get; set; } = TeacherAttendanceStatus.Present;
    public string? CheckInTime { get; set; }
    public string? CheckOutTime { get; set; }
    public string? Remarks { get; set; }
    public string? MarkedBy { get; set; }
    public string CaptureSource { get; set; } = "Manual";
    public string? BiometricDeviceId { get; set; }
    public string? BiometricEventId { get; set; }
    public DateTime? CapturedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public Teacher? Teacher { get; set; }
}

public class AttendanceSettings
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string StudentMode { get; set; } = "Both";
    public string TeacherMode { get; set; } = "Both";
    public string HostelMode { get; set; } = "Both";

    // Dynamic Teacher Shift & Attendance Policy
    public string TeacherShiftStartTime { get; set; } = "08:00";
    public string TeacherShiftEndTime { get; set; } = "17:00";
    public int TeacherGracePeriodMinutes { get; set; } = 15;
    public int TeacherHalfDayThresholdMinutes { get; set; } = 240;
    public int TeacherAllowedLateDaysPerMonth { get; set; } = 3;
    public string TeacherWeeklyOffPattern { get; set; } = "SundayOnly";

    // Dynamic Student Shift & Attendance Policy
    public string StudentShiftStartTime { get; set; } = "08:00";
    public string StudentShiftEndTime { get; set; } = "14:00";
    public int StudentGracePeriodMinutes { get; set; } = 15;
    public int StudentHalfDayThresholdMinutes { get; set; } = 240;
    public int StudentAllowedLateDaysPerMonth { get; set; } = 3;
    public string StudentWeeklyOffPattern { get; set; } = "SundayOnly";

    // Dynamic Coaching Shift Policy (Morning & Evening Shifts)
    public string CoachingMode { get; set; } = "Both";
    public string CoachingWeeklyOffPattern { get; set; } = "SundayOnly";
    public string CoachingMorningStartTime { get; set; } = "07:00";
    public string CoachingMorningEndTime { get; set; } = "10:00";
    public int CoachingMorningGraceMinutes { get; set; } = 15;
    public string CoachingEveningStartTime { get; set; } = "16:00";
    public string CoachingEveningEndTime { get; set; } = "19:00";
    public int CoachingEveningGraceMinutes { get; set; } = 15;

    // Dynamic Student Absence Fine Policy (100% UI Configurable)
    public bool EnableStudentAbsenceFine { get; set; } = true;
    public int AbsenceFineDaysThreshold { get; set; } = 3;
    public decimal AbsenceFineAmount { get; set; } = 10.00m;
    public string AbsenceFineMode { get; set; } = "PerBlock"; // "PerBlock" (e.g. ₹10 per 3 days) or "Flat" (e.g. ₹10 flat for 3+ days)

    // Dynamic Biometric Offline Recovery Lookback Window (Days: 1-30)
    public int BiometricLookbackDays { get; set; } = 2;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class AutomationSettings
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    public bool WhatsAppFeeReceiptsEnabled { get; set; } = true;

    public bool DailyAbsenteeAlertEnabled { get; set; } = true;
    public string DailyAbsenteeAlertTime { get; set; } = "10:30";
    public DateTime? LastAbsenteeAlertDate { get; set; }

    public bool FeeDueRemindersEnabled { get; set; } = true;
    public int FeeDueDaysPrior { get; set; } = 7;
    public DateTime? LastFeeReminderDate { get; set; }
    public bool FeeDueVoiceNoteEnabled { get; set; } = true;
    public bool SkipSundaysForWhatsApp { get; set; } = true;
    public int FeeDueReminderDayOfMonth { get; set; } = 10;
    public string FeeDueVoiceGender { get; set; } = "Female";
    public string? WhatsAppCloudApiToken { get; set; }
    public string? WhatsAppPhoneNumberId { get; set; }
    public string? WhatsAppBusinessAccountId { get; set; }
    public int FeeDueReminderStartDay { get; set; } = 5;
    public int FeeDueReminderEndDay { get; set; } = 10;
    public string FeeDueReminderStartTime { get; set; } = "09:00";
    public string FeeDueReminderEndTime { get; set; } = "11:00";
    public string FeeDueReminderFrequencyMode { get; set; } = "OncePerWindow"; // "OncePerWindow", "Every3Days", "Every5Days", "Daily"
    public int WhatsAppDailyMessageLimit { get; set; } = 250;
    public string? WhatsAppFeeReminderTemplateName { get; set; }
    public string? WhatsAppFeeReminderTemplateLanguage { get; set; } = "en";
    public string? WhatsAppAbsentAlertTemplateName { get; set; }
    public string? WhatsAppAbsentAlertTemplateLanguage { get; set; } = "en";
    public string? WhatsAppFeeReceiptTemplateName { get; set; }
    public string? WhatsAppFeeReceiptTemplateLanguage { get; set; } = "en";
    public string? WhatsAppFeeReceiptLinkTemplateName { get; set; }
    public string? WhatsAppFeeReceiptLinkTemplateLanguage { get; set; } = "en";
    public string? WhatsAppFeeDueVoiceTemplateName { get; set; }
    public string? WhatsAppFeeDueVoiceTemplateLanguage { get; set; } = "en";
    public string? WhatsAppAutoPilotInvoiceTemplateName { get; set; }
    public string? WhatsAppAutoPilotInvoiceTemplateLanguage { get; set; } = "en";
    public bool WhatsAppFeeReceiptLinkEnabled { get; set; } = true;
    public bool WhatsAppAutoPilotInvoiceAlertEnabled { get; set; } = true;
    public bool WhatsAppDemandBillOnPrintEnabled { get; set; } = false;
    public string? WhatsAppDemandBillTemplateName { get; set; }
    public string? WhatsAppDemandBillTemplateLanguage { get; set; } = "en";

    public bool BiometricSyncEnabled { get; set; } = true;
    public DateTime? LastBiometricSyncAt { get; set; }

    public bool LateFeeAutoComputeEnabled { get; set; } = true;
    public decimal LateFeeDailyRate { get; set; } = 10;
    public int LateFeeGraceDays { get; set; } = 0;
    public string LateFineMode { get; set; } = "MonthlySlab"; // "Flat", "MonthlySlab", or "PerDay"
    public int LateFineDueCutoffDay { get; set; } = 10; // 10th of every month
    public decimal LateFineAmount { get; set; } = 50.00m; // Default ₹50
    public string? ReceiptFooterNoteEnglish { get; set; }
    public string? ReceiptFooterNoteHindi { get; set; }
    public bool ShowFooterNoteOnReceipt { get; set; } = true;
    public bool ShowFooterNoteOnDueSlip { get; set; } = true;

    public bool AutoPilotFeeInvoicingEnabled { get; set; } = false;
    public int AutoPilotInvoicingDayOfMonth { get; set; } = 25;
    public string AutoPilotInvoicingTime { get; set; } = "22:00";
    public DateTime? LastAutoPilotInvoicingRun { get; set; }

    public int AdmissionCutoffDay { get; set; } = 20;
    public string AdmissionRolloverPolicy { get; set; } = "NextMonthFull";
    public int FinancialYearStartMonth { get; set; } = 4;

    // Multi-Tenant Google Calendar Integration
    public bool GoogleCalendarEnabled { get; set; } = false;
    public string? GoogleCalendarClientId { get; set; }
    public string? GoogleCalendarClientSecret { get; set; }
    public string? GoogleCalendarId { get; set; } = "primary";
    public string? GoogleCalendarRefreshToken { get; set; }
    public string? GoogleCalendarAccessToken { get; set; }
    public DateTime? GoogleCalendarTokenExpiryUtc { get; set; }
    public bool GoogleCalendarAutoSyncOnDayClose { get; set; } = false;
    public DateTime? GoogleCalendarLastSyncAt { get; set; }
    public string? GoogleCalendarLastSyncStatus { get; set; }

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class BiometricDevice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Brand { get; set; }
    public string? Model { get; set; }
    public string? SerialNumber { get; set; }
    public string? IpAddress { get; set; }
    public int Port { get; set; } = 80;
    public string ConnectionMode { get; set; } = "PendingAdapter";
    public bool IsActive { get; set; } = true;
    public string Status { get; set; } = "NotConfigured";

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    public DateTime? LastSeenAt { get; set; }
    public DateTime? LastSyncAt { get; set; }
    public string? LastError { get; set; }
    public string? BackfillStatus { get; set; }
    public string? BackfillFromDate { get; set; }
    public string? BackfillToDate { get; set; }
    public DateTime? BackfillRequestedAt { get; set; }
    public DateTime? BackfillCompletedAt { get; set; }
    public int? BackfillSyncedCount { get; set; }
    public string? BackfillError { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class BiometricEventLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? DeviceId { get; set; }
    public string PersonType { get; set; } = string.Empty;
    public string BiometricUserId { get; set; } = string.Empty;
    public DateTime EventTime { get; set; }
    public string? DeviceEventId { get; set; }
    public string? RawPayload { get; set; }
    public string Status { get; set; } = "Received";
    public string? ErrorMessage { get; set; }
    public Guid? AttendanceId { get; set; }
    public DateTime ReceivedAt { get; set; } = DateTime.UtcNow;
}

public class BiometricDeviceModel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Brand { get; set; } = string.Empty;
    public string ModelCode { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string? SupportedModes { get; set; }
    public int DefaultPort { get; set; } = 80;
    public string ConnectionMode { get; set; } = "ISAPI / HTTP Push";
    public string ProtocolKey { get; set; } = "hikvision";
    public bool IsDefault { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; } = 1;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class TeacherSalary
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public decimal BasicSalary { get; set; }
    public decimal HRA { get; set; }
    public decimal OtherAllowances { get; set; }
    public decimal GrossSalary => BasicSalary + HRA + OtherAllowances;
    public decimal PFDeduction { get; set; }
    public decimal TDSDeduction { get; set; }
    public decimal OtherDeductions { get; set; }
    public decimal NetSalary => GrossSalary - PFDeduction - TDSDeduction - OtherDeductions;
    public DateTime EffectiveFrom { get; set; }
    public DateTime? EffectiveTo { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Teacher? Teacher { get; set; }
}

public class TeacherSalaryPayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public int PaymentMonth { get; set; }
    public int PaymentYear { get; set; }
    public DateTime PaymentDate { get; set; } = DateTime.UtcNow;
    public decimal GrossAmount { get; set; }
    public decimal Deductions { get; set; }
    public decimal AdvanceAdjusted { get; set; }
    public decimal NetPaid { get; set; }
    public SalaryPaymentMode PaymentMode { get; set; } = SalaryPaymentMode.Cash;
    public string? TransactionRef { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public int PresentDays { get; set; }
    public int AbsentDays { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // ── Payslip snapshot (frozen at time of payment) ──
    public int? WorkingDays { get; set; }
    public int? HalfDays { get; set; }
    public int? LateDays { get; set; }
    public int? PaidLeaveDays { get; set; }
    public int? UnpaidLeaveDays { get; set; }
    public decimal? LopDays { get; set; }
    public decimal? PerDayRate { get; set; }
    public decimal? BasicSalary { get; set; }
    public decimal? HRA { get; set; }
    public decimal? OtherAllowances { get; set; }
    public decimal? AttendanceDeduction { get; set; }
    public decimal? PFDeduction { get; set; }
    public decimal? TDSDeduction { get; set; }
    public decimal? OtherStatutoryDeduction { get; set; }
    public decimal? HostelDeduction { get; set; }
    public decimal? TransportDeduction { get; set; }
    public decimal? ArrearsAmount { get; set; }
    public string? ArrearsRemarks { get; set; }

    public Teacher? Teacher { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class TeacherSalaryAdvance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public decimal Amount { get; set; }
    public decimal MonthlyInstallment { get; set; } = 0;
    public decimal RecoveredAmount { get; set; } = 0;
    public int InstallmentTenureMonths { get; set; } = 1;
    public decimal RemainingBalance => Math.Max(0m, Amount - RecoveredAmount);
    public DateTime RequestDate { get; set; } = DateTime.UtcNow;
    public DateTime? ApprovedDate { get; set; }
    public string? Reason { get; set; }
    public AdvanceStatus Status { get; set; } = AdvanceStatus.Pending;
    public int? AdjustedInMonth { get; set; }
    public int? AdjustedInYear { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Teacher? Teacher { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StaffPromotionIncrement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public string Type { get; set; } = "PromotionAndIncrement"; // "Promotion", "Increment", "PromotionAndIncrement"
    public string OldDesignation { get; set; } = string.Empty;
    public string NewDesignation { get; set; } = string.Empty;
    public string? OldDepartment { get; set; }
    public string? NewDepartment { get; set; }
    public decimal OldBasicSalary { get; set; } = 0;
    public decimal NewBasicSalary { get; set; } = 0;
    public decimal OldHRA { get; set; } = 0;
    public decimal NewHRA { get; set; } = 0;
    public decimal OldOtherAllowances { get; set; } = 0;
    public decimal NewOtherAllowances { get; set; } = 0;
    public decimal OldGrossSalary { get; set; } = 0;
    public decimal NewGrossSalary { get; set; } = 0;
    public decimal? IncrementPercentage { get; set; }
    public decimal? IncrementAmount { get; set; }
    public DateTime EffectiveDate { get; set; } = DateTime.UtcNow;
    public string? Reason { get; set; }
    public string? Remarks { get; set; }
    public string? ApprovedBy { get; set; }
    public DateTime? ApprovalDate { get; set; }
    public string Status { get; set; } = "Approved"; // "Approved", "Pending", "Rejected"
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Teacher? Teacher { get; set; }
    public Branch? Branch { get; set; }
}

public class TeacherLeave
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public LeaveType LeaveType { get; set; } = LeaveType.CasualLeave;
    public DateTime FromDate { get; set; }
    public DateTime ToDate { get; set; }
    public int TotalDays => (int)(ToDate - FromDate).TotalDays + 1;
    public decimal DeductibleDays { get; set; } = 0;
    public string? Reason { get; set; }
    public LeaveStatus Status { get; set; } = LeaveStatus.Pending;
    public string? ApprovedBy { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public string? RejectionReason { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Cancellation & Revocation properties
    public bool IsCancellationRequested { get; set; } = false;
    public bool IsPartialCancellation { get; set; } = false;
    public DateTime? CancellationFromDate { get; set; }
    public DateTime? CancellationToDate { get; set; }
    public string? CancellationReason { get; set; }
    public DateTime? CancellationRequestedAt { get; set; }
    public string? CancellationReviewedBy { get; set; }
    public DateTime? CancellationReviewedAt { get; set; }
    public string? CancellationReviewRemarks { get; set; }
    public bool? IsCancellationApproved { get; set; }

    public Teacher? Teacher { get; set; }
}

public class TeacherAttendanceRegularization
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public DateTime AttendanceDate { get; set; }
    public TeacherAttendanceStatus RequestedStatus { get; set; } = TeacherAttendanceStatus.Present;
    public string? RequestedCheckIn { get; set; }
    public string? RequestedCheckOut { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string? AttachmentUrl { get; set; }
    public RegularizationStatus Status { get; set; } = RegularizationStatus.Pending;
    public string? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewRemarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Teacher? Teacher { get; set; }
}

public class StudentAttendanceRegularization
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public Guid? BatchId { get; set; }
    public DateTime AttendanceDate { get; set; }
    public TeacherAttendanceStatus RequestedStatus { get; set; } = TeacherAttendanceStatus.Present;
    public string ReasonCategory { get; set; } = "OnDuty";
    public string Reason { get; set; } = string.Empty;
    public string? AttachmentUrl { get; set; }
    public RegularizationStatus Status { get; set; } = RegularizationStatus.Pending;
    public string? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewRemarks { get; set; }
    public string AppliedBy { get; set; } = "Student";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Student? Student { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }
    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }
    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }
}

public class LeaveAndAttendancePolicySettings
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public decimal AnnualCasualLeaveQuota { get; set; } = 12.0m;
    public decimal AnnualSickLeaveQuota { get; set; } = 10.0m;
    public decimal AnnualEarnedLeaveQuota { get; set; } = 15.0m;
    public string LeaveAccrualFrequency { get; set; } = "Monthly"; // "Monthly" or "AnnualUpfront"
    public decimal MonthlyCasualLeaveAccrual { get; set; } = 1.0m;
    public int MaxRegularizationDaysBackdated { get; set; } = 15;
    public int MaxRegularizationPerMonth { get; set; } = 3;
    public bool AutoCancelLeaveOnBiometricPunch { get; set; } = true;
    public bool AllowFullDayLeaveIfMarkedPresent { get; set; } = false;
    public bool ExcludeHolidaysFromLeaveCount { get; set; } = true;
    public bool ExcludeSundaysFromLeaveCount { get; set; } = true;
    
    // Enterprise Payroll & Divisor Policies (Zero Hardcoding)
    public string SalaryDivisorMode { get; set; } = "WorkingDays"; // "WorkingDays", "Fixed30Days", "CalendarDays", "Standard26Days"
    public string LatePenaltyMode { get; set; } = "HalfDayPerThreeLates"; // "HalfDayPerThreeLates", "Custom", "WarningOnly"
    public int LatePenaltyThresholdDays { get; set; } = 3;
    public decimal LatePenaltyDeductionFactor { get; set; } = 0.5m;
    public bool AutoCalculateStatutoryPF { get; set; } = false;
    public decimal StatutoryPfRatePercent { get; set; } = 12.0m;
    public decimal StatutoryPfWageCeiling { get; set; } = 25000.0m;
    public decimal StandardHraPercentOfBasic { get; set; } = 0.0m;
    public bool AutoCalculateStatutoryESI { get; set; } = false;
    public bool AutoPostPayrollToDayBook { get; set; } = true;
    public bool AutoSendWhatsAppPayslip { get; set; } = true;
    public int NoticePeriodDays { get; set; } = 30;
    
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}



public class TeacherPayrollMonthLock
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public int Month { get; set; }
    public int Year { get; set; }
    public bool IsLocked { get; set; } = true;
    public DateTime? LockedAt { get; set; }
    public string? LockedBy { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class TeacherLeaveAccrualLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public int Month { get; set; }
    public int Year { get; set; }
    public decimal CasualLeaveAdded { get; set; } = 1.0m;
    public decimal SickLeaveAdded { get; set; } = 0.83m;
    public decimal EarnedLeaveAdded { get; set; } = 1.25m;
    public DateTime AccruedAt { get; set; } = DateTime.UtcNow;
    public string Remarks { get; set; } = "Monthly Automated Leave Accrual";

    public Teacher? Teacher { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StaffAppraisalPolicySettings
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public int MinServiceMonthsForIncrement { get; set; } = 12; // Standard 1 year default
    public bool EnforceDryPromotionInProbation { get; set; } = true;
    public bool AllowSpecialBypass { get; set; } = true;
    public string? BypassApprovalRole { get; set; } = "SuperAdmin,InstituteAdmin,HR";
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class TeacherFnFSettlement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }

    public DateTime ResignationDate { get; set; } = DateTime.UtcNow;
    public DateTime LastWorkingDate { get; set; } = DateTime.UtcNow;
    public string ReasonForLeaving { get; set; } = "Resignation";
    public string? Remarks { get; set; }

    // Clearances Checklist
    public bool AcademicClearance { get; set; } = true;
    public bool LibraryClearance { get; set; } = true;
    public bool AssetClearance { get; set; } = true;
    public bool HostelClearance { get; set; } = true;
    public bool AllClearancesApproved { get; set; } = true;
    public string? ClearanceApprovedBy { get; set; }

    // Financial Breakdown
    public int WorkingDaysInFinalMonth { get; set; } = 0;
    public decimal PerDaySalaryRate { get; set; } = 0;
    public decimal UnpaidSalary { get; set; } = 0;
    public decimal EarnedLeaveEncashment { get; set; } = 0;
    public decimal GratuityOrBonus { get; set; } = 0;
    public decimal OtherAdditions { get; set; } = 0;
    public decimal TotalEarnings { get; set; } = 0;

    public decimal PendingAdvanceDeduction { get; set; } = 0;
    public decimal NoticeShortfallDeduction { get; set; } = 0;
    public decimal LibraryDuesDeduction { get; set; } = 0;
    public decimal AssetLossDeduction { get; set; } = 0;
    public decimal OtherDeductions { get; set; } = 0;
    public decimal TotalDeductions { get; set; } = 0;

    public decimal NetPayableAmount { get; set; } = 0;

    // Status & Payment
    public string Status { get; set; } = "Settled"; // Draft, Approved, Settled
    public DateTime? SettlementDate { get; set; }
    public string? PaymentMode { get; set; } = "BankTransfer"; // BankTransfer, Cheque, Cash, UPI
    public string? PaymentReference { get; set; }
    public string SettlementVoucherNo { get; set; } = string.Empty;
    public bool RelievingLetterIssued { get; set; } = true;
    public bool ExperienceCertificateIssued { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }
}

public class TeacherSubstitution
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public DateTime SubstitutionDate { get; set; }
    public Guid OriginalTeacherId { get; set; }
    public Guid SubstituteTeacherId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? ClassSectionId { get; set; }
    public Guid? SubjectId { get; set; }
    public string? SubjectName { get; set; }
    public string TimeSlot { get; set; } = string.Empty; // e.g. "09:00 AM - 10:00 AM" or "Period 2"
    public string? RoomNumber { get; set; }
    public string? TopicToCover { get; set; }
    public string? Reason { get; set; }
    public string Status { get; set; } = "Assigned"; // Assigned, Completed, Cancelled
    public decimal ProxyAllowance { get; set; } = 0;
    public string? Remarks { get; set; }
    public string? AssignedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("OriginalTeacherId")]
    public Teacher? OriginalTeacher { get; set; }

    [ForeignKey("SubstituteTeacherId")]
    public Teacher? SubstituteTeacher { get; set; }

    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }

    [ForeignKey("ClassSectionId")]
    public SchoolSection? ClassSection { get; set; }
}

public class TeacherLessonPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public DateTime PlanDate { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? ClassSectionId { get; set; }
    public Guid? SubjectId { get; set; }
    public string SubjectName { get; set; } = string.Empty;
    public string ChapterTopic { get; set; } = string.Empty;
    public string? LearningObjectives { get; set; }
    public string? TeachingMethodology { get; set; } // Lecture, Interactive, Activity, Lab, Revision
    public string? HomeworkAssigned { get; set; }
    public string Status { get; set; } = "Completed"; // Planned, InProgress, Completed, Revision
    public string? CompletionPercentage { get; set; } // e.g. "100%", "75%"
    public string? StudentResponse { get; set; } // Excellent, Good, Average, NeedsImprovement
    public string? Remarks { get; set; }
    public string? PrincipalFeedback { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }

    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }

    [ForeignKey("ClassSectionId")]
    public SchoolSection? ClassSection { get; set; }
}

public class TeacherDocument
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TeacherId { get; set; }
    public string DocumentType { get; set; } = "Aadhaar"; // Aadhaar, PAN, Degree, BEd, PoliceVerification, AppointmentLetter, Resume, Other
    public string Title { get; set; } = string.Empty;
    public string? DocumentNumber { get; set; } // e.g. Aadhaar / PAN / Reg Number
    public string? FileUrl { get; set; }
    public string? FileName { get; set; }
    public string VerificationStatus { get; set; } = "Pending"; // Pending, Verified, Rejected
    public string? VerifiedBy { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public DateTime? ExpiryDate { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }
}

public class StudentDocument
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string DocumentType { get; set; } = "Aadhaar"; // Aadhaar, BirthCertificate, TransferCertificate, Marksheet, CasteCertificate, IncomeCertificate, MedicalRecord, Other
    public string Title { get; set; } = string.Empty;
    public string? DocumentNumber { get; set; }
    public string? FileUrl { get; set; }
    public string? FileName { get; set; }
    public string VerificationStatus { get; set; } = "Verified"; // Verified, Pending, Rejected
    public string? VerifiedBy { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class Holiday
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Title { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public string HolidayType { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class HolidayCategory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class SchoolEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "Cultural"; // National, Cultural, Sports, Academic, PTM, Celebration, Other
    public DateTime StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public string? StartTime { get; set; } // e.g. "09:00 AM"
    public string? EndTime { get; set; } // e.g. "01:00 PM"
    public string? Venue { get; set; }
    public string? Description { get; set; }
    public string TargetAudience { get; set; } = "All"; // All, SchoolOnly, CoachingOnly, StaffOnly, Primary, Secondary, Senior
    public string? BannerUrl { get; set; }
    public string? AttachmentPdfUrl { get; set; }
    public string? ChiefGuestName { get; set; }
    public string? CoordinatorName { get; set; }
    public string Status { get; set; } = "Upcoming"; // Upcoming, Ongoing, Completed, Postponed, Cancelled
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<EventPhoto> Photos { get; set; } = new List<EventPhoto>();
}

public class EventPhoto
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid EventId { get; set; }
    public string PhotoUrl { get; set; } = string.Empty;
    public string? Caption { get; set; }
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("EventId")]
    public SchoolEvent? Event { get; set; }
}


public class LibraryBook
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Author { get; set; } = string.Empty;
    public string? Publisher { get; set; }
    public string? Edition { get; set; }
    public string? ISBN { get; set; }
    public string Category { get; set; } = "General"; // NCERT, JEE Advanced, NEET, Foundation, Reference, Sample Papers
    public string? Subject { get; set; }
    public Guid? ClassId { get; set; }
    public string? Description { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsActive { get; set; } = true;

    public SchoolClass? Class { get; set; }
    public ICollection<BookCopy> Copies { get; set; } = new List<BookCopy>();
}

public class BookCopy
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid BookId { get; set; }
    public string AccessionNumber { get; set; } = string.Empty;
    public string? Barcode { get; set; }
    public string? RackLocation { get; set; }
    public decimal Price { get; set; }
    public string Status { get; set; } = "Available"; // Available, Issued, Lost, Damaged, ReferenceOnly
    public string? ConditionNotes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsActive { get; set; } = true;

    public LibraryBook? Book { get; set; }
    public ICollection<LibraryCirculation> Circulations { get; set; } = new List<LibraryCirculation>();
}

public class LibraryCirculation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid BookCopyId { get; set; }
    public Guid? StudentId { get; set; }
    public Guid? TeacherId { get; set; }
    public string MemberType { get; set; } = "Student"; // Student or Teacher
    public DateTime IssueDate { get; set; } = DateTime.UtcNow;
    public DateTime DueDate { get; set; }
    public DateTime? ReturnDate { get; set; }
    public string Status { get; set; } = "Issued"; // Issued, Returned, Overdue, Lost
    public int OverdueDays { get; set; } = 0;
    public decimal FinePerDay { get; set; } = 0;
    public decimal FineAmount { get; set; } = 0;
    public string FineStatus { get; set; } = "None"; // None, Pending, Paid, Waived
    public string? FinePaymentReceiptNumber { get; set; }
    public DateTime? FinePaidAt { get; set; }
    public string? Remarks { get; set; }
    public Guid? IssuedByUserId { get; set; }
    public Guid? ReceivedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public BookCopy? BookCopy { get; set; }
    public Student? Student { get; set; }
    public Teacher? Teacher { get; set; }
}

public class LibrarySetting
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public int MaxBooksPerStudent { get; set; } = 2;
    public int MaxBooksPerTeacher { get; set; } = 5;
    public int StudentIssueDays { get; set; } = 14;
    public int TeacherIssueDays { get; set; } = 30;
    public decimal DailyFineRate { get; set; } = 2.00m;
    public bool AllowFineWaiver { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class LibraryMembershipPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string PlanName { get; set; } = string.Empty;
    public string? ShiftTiming { get; set; }
    public decimal MonthlyFee { get; set; } = 0;
    public int MaxBooks { get; set; } = 2;
    public int SortOrder { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class FeeHead
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string Category { get; set; } = "Academic";
    public string Frequency { get; set; } = "Monthly";
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public bool IsDefault { get; set; } = false;
    public string ApplicableTo { get; set; } = "Both";
    public int SortOrder { get; set; } = 0;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    public Branch? Branch { get; set; }
}

public class ClassFeeStructure
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid FeeHeadId { get; set; }
    public decimal Amount { get; set; } = 0.00m;
    public int? ApplicableMonth { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public FeeHead? FeeHead { get; set; }
    public SchoolClass? Class { get; set; }
    public Batch? Batch { get; set; }
}

public class FeeInvoiceItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid InvoiceId { get; set; }
    public Guid? FeeHeadId { get; set; }
    public string HeadName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? TargetMonthKey { get; set; }
    public decimal Amount { get; set; } = 0.00m;
    public decimal PaidAmount { get; set; } = 0.00m;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public FeeInvoice? Invoice { get; set; }
    public FeeHead? FeeHead { get; set; }
}

// ─── Hostel & Residential Management Entities ────────────────

public class Hostel
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string HostelType { get; set; } = "Boys"; // Boys, Girls, Co-ed, Staff
    public string? Address { get; set; }
    public string? WardenName { get; set; }
    public string? WardenPhone { get; set; }
    public int TotalFloors { get; set; } = 1;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<HostelRoom> Rooms { get; set; } = new List<HostelRoom>();
    public ICollection<HostelAttendance> Attendances { get; set; } = new List<HostelAttendance>();
}

public class HostelRoom
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid HostelId { get; set; }
    public string RoomNumber { get; set; } = string.Empty;
    public string Floor { get; set; } = "Ground";
    public string RoomType { get; set; } = "Double"; // Single, Double, Triple, 4-Bed, Dormitory
    public int Capacity { get; set; } = 2;
    public decimal MonthlyRent { get; set; } = 0.00m;
    public bool HasAC { get; set; } = false;
    public bool HasAttachedBath { get; set; } = false;
    public string? Amenities { get; set; }
    public string Status { get; set; } = "Active"; // Active, UnderMaintenance
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("HostelId")]
    public Hostel? Hostel { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<HostelBed> Beds { get; set; } = new List<HostelBed>();
}

public class HostelBed
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid RoomId { get; set; }
    public string BedCode { get; set; } = string.Empty; // e.g. 101-A, 101-B
    public string Status { get; set; } = "Available"; // Available, Occupied, Maintenance, Reserved
    public decimal MonthlyRent { get; set; } = 0.00m;
    public Guid? CurrentStudentId { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("RoomId")]
    public HostelRoom? Room { get; set; }

    [ForeignKey("CurrentStudentId")]
    public Student? CurrentStudent { get; set; }

    public ICollection<HostelAllocation> Allocations { get; set; } = new List<HostelAllocation>();
}

public class HostelAllocation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string MemberType { get; set; } = "Student"; // Student | Teacher
    public Guid? StudentId { get; set; }
    public Guid? TeacherId { get; set; }
    public Guid BedId { get; set; }
    public DateTime AllocatedDate { get; set; } = DateTime.UtcNow;
    public DateTime? VacatedDate { get; set; }
    public decimal MonthlyRent { get; set; } = 0.00m;
    public bool IsMessIncluded { get; set; } = true;
    public string MessPlan { get; set; } = "Full Board";
    public decimal MonthlyMessFee { get; set; } = 0.00m;
    public string Status { get; set; } = "Active"; // Active, Vacated, Transferred
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }

    [ForeignKey("BedId")]
    public HostelBed? Bed { get; set; }
}

public class HostelGatePass
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string PassNumber { get; set; } = string.Empty;
    public DateTime OutDate { get; set; } = DateTime.UtcNow;
    public DateTime ExpectedReturnDate { get; set; }
    public DateTime? ActualReturnDate { get; set; }
    public string Purpose { get; set; } = string.Empty;
    public bool ParentConsentGiven { get; set; } = true;
    public string? ParentContactNumber { get; set; }
    public string WardenApprovalStatus { get; set; } = "Approved"; // Pending, Approved, Rejected, Completed, Overdue
    public string? ApprovedByWarden { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class HostelAttendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid HostelId { get; set; }
    public DateTime AttendanceDate { get; set; }
    public string RollCallShift { get; set; } = "Night";
    public string Status { get; set; } = "Present"; // Present, Absent, OnLeave, Late, GatePass
    public string CaptureSource { get; set; } = "Manual"; // Manual, Biometric
    public string? BiometricDeviceId { get; set; }
    public string? BiometricEventId { get; set; }
    public DateTime? CapturedAt { get; set; }
    public string? PunchTime { get; set; }
    public string? MarkedBy { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("HostelId")]
    public Hostel? Hostel { get; set; }
}

// =========================================================================
// TRANSPORT MODULE ENTITIES
// =========================================================================

public class TransportDriver
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string? EmergencyPhone { get; set; }
    public string LicenseNumber { get; set; } = string.Empty;
    public DateTime? LicenseExpiry { get; set; }
    public string? AadhaarNumber { get; set; }
    public string? Address { get; set; }
    public string? PhotoUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<TransportVehicle> Vehicles { get; set; } = new List<TransportVehicle>();
}

public class TransportVehicle
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string VehicleNumber { get; set; } = string.Empty; // e.g. UP-14-BT-1234
    public string VehicleType { get; set; } = "Bus"; // Bus | Van | Auto
    public int TotalCapacity { get; set; } = 40;
    public string? Model { get; set; }
    public string? Color { get; set; }
    public Guid? DriverId { get; set; }
    public string? ConductorName { get; set; }
    public string? ConductorPhone { get; set; }
    public string? GpsDeviceId { get; set; }
    public DateTime? InsuranceExpiry { get; set; }
    public DateTime? FitnessExpiry { get; set; }
    public DateTime? PollutionExpiry { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("DriverId")]
    public TransportDriver? Driver { get; set; }

    public ICollection<TransportRoute> Routes { get; set; } = new List<TransportRoute>();
}

public class TransportRoute
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string RouteCode { get; set; } = string.Empty; // e.g. R-01
    public string RouteName { get; set; } = string.Empty; // e.g. City Centre to Campus
    public string StartPoint { get; set; } = string.Empty;
    public string EndPoint { get; set; } = string.Empty;
    public Guid? VehicleId { get; set; }
    public string? Description { get; set; }
    public string MorningDepartureTime { get; set; } = "07:00"; // HH:mm
    public string EveningDepartureTime { get; set; } = "14:00"; // HH:mm
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("VehicleId")]
    public TransportVehicle? Vehicle { get; set; }

    public ICollection<TransportRouteStop> Stops { get; set; } = new List<TransportRouteStop>();
    public ICollection<TransportAllocation> Allocations { get; set; } = new List<TransportAllocation>();
}

public class TransportRouteStop
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid RouteId { get; set; }
    public string StopName { get; set; } = string.Empty;
    public int StopOrder { get; set; } = 1;
    public string? PickupTime { get; set; } // HH:mm morning pickup
    public string? DropTime { get; set; }   // HH:mm evening drop
    public decimal MonthlyFare { get; set; } = 0;
    public decimal? QuarterlyFare { get; set; }
    public decimal? HalfYearlyFare { get; set; }
    public decimal? AnnualFare { get; set; }
    public string? Landmark { get; set; }
    public decimal? DistanceKm { get; set; }
    public bool IsActive { get; set; } = true;

    [ForeignKey("RouteId")]
    public TransportRoute? Route { get; set; }

    public ICollection<TransportAllocation> Allocations { get; set; } = new List<TransportAllocation>();
}

public class TransportAllocation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string MemberType { get; set; } = "Student"; // Student | Teacher
    public Guid? StudentId { get; set; }
    public Guid? TeacherId { get; set; }
    public Guid RouteId { get; set; }
    public Guid RouteStopId { get; set; }
    public Guid? VehicleId { get; set; }
    public string PickupDropType { get; set; } = "Both"; // Both | PickupOnly | DropOnly
    public decimal MonthlyFare { get; set; } = 0;
    public bool IsFreeAllocation { get; set; } = false; // For teachers: free perk
    public DateTime EffectiveFrom { get; set; } = DateTime.UtcNow;
    public DateTime? EffectiveTo { get; set; }
    public string Status { get; set; } = "Active"; // Active | Suspended | Discontinued
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }

    [ForeignKey("RouteId")]
    public TransportRoute? Route { get; set; }

    [ForeignKey("RouteStopId")]
    public TransportRouteStop? Stop { get; set; }

    [ForeignKey("VehicleId")]
    public TransportVehicle? Vehicle { get; set; }
}

public class TransportAttendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid RouteId { get; set; }
    public string MemberType { get; set; } = "Student"; // Student | Teacher
    public Guid? StudentId { get; set; }
    public Guid? TeacherId { get; set; }
    public string PassengerName { get; set; } = string.Empty;
    public string? PassengerCode { get; set; }
    public string? StopName { get; set; }
    public DateTime AttendanceDate { get; set; }
    public string DepartureType { get; set; } = "Morning"; // Morning | Evening
    public bool IsBoarded { get; set; } = false;
    public string Status { get; set; } = "Pending"; // Pending | Boarded | Dropped | Absent
    public DateTime? BoardedAt { get; set; }
    public DateTime? DroppedAt { get; set; }
    public string? Remarks { get; set; }
    public string? MarkedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("RouteId")]
    public TransportRoute? Route { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }
}

// =========================================================================
// CAMPUS GATE PASS (Unified Security Desk)
// =========================================================================

public class CampusGatePass
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    /// <summary>StudentEarlyExit | BusDeparture | TeacherMovement | Visitor</summary>
    public string PassType { get; set; } = "StudentEarlyExit";
    public string PassNumber { get; set; } = string.Empty;
    public Guid? StudentId { get; set; }
    public Guid? TeacherId { get; set; }
    public Guid? VehicleId { get; set; }
    /// <summary>For Visitor passes — name of visiting person</summary>
    public string? PersonName { get; set; }
    public string? ContactNumber { get; set; }
    public string? Purpose { get; set; }
    public DateTime OutDateTime { get; set; } = DateTime.UtcNow;
    public DateTime? ExpectedInDateTime { get; set; }
    public DateTime? ActualInDateTime { get; set; }
    public string? ApprovedBy { get; set; }
    public string? SecurityGuardName { get; set; }
    public int? PassengerCount { get; set; } // for BusDeparture type
    public string Status { get; set; } = "Issued"; // Issued | Closed | Overdue
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }

    [ForeignKey("VehicleId")]
    public TransportVehicle? Vehicle { get; set; }
}

// ─── Finance, Balance Sheet & Accounting Entities ─────────────

public class ExpenseCategory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; } = 0;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    public Branch? Branch { get; set; }
    public ICollection<ExpenseVoucher> Vouchers { get; set; } = new List<ExpenseVoucher>();
}

public class ExpenseVoucher
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string VoucherNo { get; set; } = string.Empty;
    public DateTime ExpenseDate { get; set; } = DateTime.UtcNow;
    public Guid ExpenseCategoryId { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public ExpensePaymentMode PaymentMode { get; set; } = ExpensePaymentMode.Cash;
    public string? VendorName { get; set; }
    public string? BillInvoiceNo { get; set; }
    public string? Description { get; set; }
    public string? ReceiptAttachmentUrl { get; set; }
    public Guid? CreatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("ExpenseCategoryId")]
    public ExpenseCategory? Category { get; set; }
    [ForeignKey("CreatedByUserId")]
    public User? CreatedByUser { get; set; }
}

public class AccountLedger
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string AccountCode { get; set; } = string.Empty;
    public string AccountName { get; set; } = string.Empty;
    public AccountType AccountType { get; set; } = AccountType.Asset;
    public AccountSubType SubType { get; set; } = AccountSubType.CurrentAsset;
    public decimal OpeningBalance { get; set; } = 0.00m;
    public decimal CurrentBalance { get; set; } = 0.00m;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public bool IsDefault { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StudentHomework
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? SubjectId { get; set; }
    public string SubjectName { get; set; } = string.Empty;
    public Guid? TeacherId { get; set; }
    public string? TeacherName { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime AssignedDate { get; set; } = DateTime.UtcNow;
    public DateTime DueDate { get; set; }
    public string? AttachmentUrl { get; set; }
    public string? AttachmentFileName { get; set; }
    public string Status { get; set; } = "Active"; // Active, Completed, Archived
    public int? EstimatedMinutes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }
    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }
    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }
    [ForeignKey("SubjectId")]
    public SubjectEntity? Subject { get; set; }
    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }

    public ICollection<StudentHomeworkSubmission> Submissions { get; set; } = new List<StudentHomeworkSubmission>();
}

public class StudentHomeworkSubmission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid HomeworkId { get; set; }
    public Guid StudentId { get; set; }
    public DateTime SubmissionDate { get; set; } = DateTime.UtcNow;
    public string? StudentRemarks { get; set; }
    public string SubmissionFileUrl { get; set; } = string.Empty;
    public string SubmissionFileName { get; set; } = string.Empty;
    public string Status { get; set; } = "Submitted"; // Submitted, Reviewed, NeedsCorrection, Approved
    public string? TeacherRemarks { get; set; }
    public string? GradeOrMarks { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public Guid? ReviewedByTeacherId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("HomeworkId")]
    public StudentHomework? Homework { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("ReviewedByTeacherId")]
    public Teacher? ReviewedByTeacher { get; set; }
}

public class DailyStudentDiary
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public Guid? BatchId { get; set; }
    public DateTime DiaryDate { get; set; }
    public string? ClassWorkJson { get; set; }
    public string? HomeWorkJson { get; set; }
    public bool IsAbsent { get; set; } = false;
    public string? TeacherRemarks { get; set; }
    public Guid? TeacherId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }
    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }
    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }
    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }
}

public class DailyStudentBehaviour
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public DateTime RecordDate { get; set; }
    public string UniformCleanliness { get; set; } = "NeatAndClean"; // NeatAndClean | NailsHaircutIssue | IncompleteUniform | ShoesUnpolished | DirtyClothes
    public string DisciplineConduct { get; set; } = "Disciplined"; // Disciplined | Talkative | Restless | Aggressive | AttentiveActive
    public string PolitenessRespect { get; set; } = "PoliteAndRespectful"; // PoliteAndRespectful | Disobedient | UsesRudeWords | FriendlyHelpful
    public string BooksAndDiary { get; set; } = "BroughtAll"; // BroughtAll | ForgotDiary | ForgotBooks | IncompleteKit
    public int StarRating { get; set; } = 5; // 1 to 5 Stars
    public string? BadgesJson { get; set; } // JSON array of badges awarded e.g. ["Star Student ⭐"]
    public string? TeacherRemarks { get; set; }
    public Guid? TeacherId { get; set; }
    public bool IsAbsent { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }
    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }
    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }
}

public class StudentMonthlyEvaluation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public int Month { get; set; }
    public int Year { get; set; }
    public decimal AttendancePercent { get; set; }
    public decimal HwCompletionPercent { get; set; }
    public decimal BehaviourAvgStars { get; set; }
    public decimal AcademicTestPercent { get; set; }
    public string OverallGrade { get; set; } = "A";
    public string? TeacherRemarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }
    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }
}

public class AdmissionEnquiry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string EnquiryNumber { get; set; } = string.Empty;
    public string StudentName { get; set; } = string.Empty;
    public string ParentName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? AlternatePhone { get; set; }
    public string? Email { get; set; }
    public Guid? InterestedClassId { get; set; }
    public string? InterestedClassName { get; set; }
    public string AdmissionStream { get; set; } = "School"; // School, Coaching
    public Guid? InterestedBatchId { get; set; }
    public string? InterestedBatchName { get; set; }
    public DateTime EnquiryDate { get; set; } = DateTime.UtcNow;
    public DateTime? FollowUpDate { get; set; }
    public string Source { get; set; } = "Walk-in"; // Walk-in, Phone, Website, Referral, Social Media, Newspaper
    public string Status { get; set; } = "New"; // New, Contacted, Demo/Visit, Admitted, Lost
    public string Priority { get; set; } = "Medium"; // High, Medium, Low
    public string? Remarks { get; set; }
    public Guid? ConvertedStudentId { get; set; }
    public DateTime? ConvertedAt { get; set; }
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // Public Online Admission Application Fields
    public DateTime? DateOfBirth { get; set; }
    public string? Gender { get; set; }
    public string? MotherName { get; set; }
    public string? FatherOccupation { get; set; }
    public string? Address { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Pincode { get; set; }
    public string? BloodGroup { get; set; }
    public string? Category { get; set; }
    public string? AadhaarNumber { get; set; }
    public string? PreviousSchoolName { get; set; }
    public string? PreviousMarks { get; set; }
    public bool RequiresTransport { get; set; } = false;
    public bool RequiresHostel { get; set; } = false;
    public string? AcademicYear { get; set; }
    public string? ApplicationNumber { get; set; }

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("InterestedClassId")]
    public SchoolClass? InterestedClass { get; set; }
    [ForeignKey("InterestedBatchId")]
    public Batch? InterestedBatch { get; set; }
    [ForeignKey("ConvertedStudentId")]
    public Student? ConvertedStudent { get; set; }
}

public class SchoolNotice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string NoticeNumber { get; set; } = string.Empty; // CIR-2026-0001
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string Category { get; set; } = "Academic"; // Academic, Administrative, Holiday, Examination, Event, Fee Reminder, Emergency
    public string TargetAudience { get; set; } = "All"; // All, Students, Teachers, Parents, SpecificClass
    public Guid? ClassId { get; set; }
    public string? ClassName { get; set; }
    public Guid? BatchId { get; set; }
    public string? BatchName { get; set; }
    public string Priority { get; set; } = "Normal"; // Urgent, High, Normal
    public DateTime PublishDate { get; set; } = DateTime.Now;
    public DateTime? ExpiryDate { get; set; }
    public string? AttachmentUrl { get; set; }
    public bool IsPinned { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime UpdatedAt { get; set; } = DateTime.Now;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }
    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }
}

public class StudentLeave
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string LeaveCategory { get; set; } = "Medical"; // Medical, Sick, Family Event, Emergency, Planned, Other
    public DateTime FromDate { get; set; }
    public DateTime ToDate { get; set; }
    public int TotalDays { get; set; } = 1;
    public string Reason { get; set; } = string.Empty;
    public string? ParentContactNumber { get; set; }
    public string? AttachmentUrl { get; set; }
    public string Status { get; set; } = "Pending"; // Pending, Approved, Rejected, Cancelled
    public string? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewRemarks { get; set; }
    public bool AttendanceMarked { get; set; } = false;
    public string AppliedBy { get; set; } = "Parent"; // Parent, Student, Class Teacher, Admin
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime UpdatedAt { get; set; } = DateTime.Now;

    // Cancellation & Revocation properties
    public bool IsCancellationRequested { get; set; } = false;
    public bool IsPartialCancellation { get; set; } = false;
    public DateTime? CancellationFromDate { get; set; }
    public DateTime? CancellationToDate { get; set; }
    public string? CancellationReason { get; set; }
    public DateTime? CancellationRequestedAt { get; set; }
    public string? CancellationReviewedBy { get; set; }
    public DateTime? CancellationReviewedAt { get; set; }
    public string? CancellationReviewRemarks { get; set; }
    public bool? IsCancellationApproved { get; set; }

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

// ─── Front Desk / Visitor Book & Gate Pass Entities ──────────────

/// <summary>
/// Visitor Book — records every external visitor arriving at campus.
/// Tracks purpose, host person, check-in/check-out times, ID proof and photo.
/// </summary>
public class VisitorLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    /// <summary>Auto-generated: VIS-2026-0001</summary>
    public string VisitorNumber { get; set; } = string.Empty;

    /// <summary>Visitor | Vendor | Parent | Official | Contractor | Delivery | Other</summary>
    public string VisitorType { get; set; } = "Visitor";

    public string VisitorName { get; set; } = string.Empty;
    public string? Organization { get; set; }
    public string? ContactNumber { get; set; }
    public string? Email { get; set; }

    /// <summary>Aadhaar | PAN | DL | VoterID | Passport | Other</summary>
    public string? IdProofType { get; set; }
    public string? IdProofNumber { get; set; }

    /// <summary>Person or department being visited</summary>
    public string? PersonToMeet { get; set; }
    public string? DepartmentToVisit { get; set; }

    /// <summary>Student being visited (for parent visits)</summary>
    public Guid? StudentId { get; set; }
    public string? StudentName { get; set; }
    public string? StudentClass { get; set; }

    public string Purpose { get; set; } = string.Empty;

    public DateTime CheckInTime { get; set; } = DateTime.Now;
    public DateTime? CheckOutTime { get; set; }

    /// <summary>Active | CheckedOut | Overstay</summary>
    public string Status { get; set; } = "Active";

    public int? NumberOfVisitors { get; set; } = 1;
    public string? VehicleNumber { get; set; }
    public string? PhotoUrl { get; set; }
    public string? BadgeNumber { get; set; }

    /// <summary>Items / equipment being carried in</summary>
    public string? MaterialCarried { get; set; }
    public string? Remarks { get; set; }
    public string? ReceivedBy { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime UpdatedAt { get; set; } = DateTime.Now;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

/// <summary>
/// Student Gate Pass — issued when a student leaves campus early (before school hours end).
/// Linked to the requesting parent / guardian. Admin / teacher must approve.
/// </summary>
public class StudentGatePass
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    /// <summary>Auto-generated: SGP-2026-0001</summary>
    public string GatePassNumber { get; set; } = string.Empty;

    public Guid StudentId { get; set; }

    /// <summary>Medical Emergency | Family Emergency | Early Pickup | Event | Other</summary>
    public string Reason { get; set; } = string.Empty;
    public string ReasonCategory { get; set; } = "Early Pickup";

    public DateTime OutDateTime { get; set; } = DateTime.Now;
    public DateTime? ExpectedReturnTime { get; set; }
    public DateTime? ActualReturnTime { get; set; }

    /// <summary>Pending | Approved | Rejected | Returned | Expired</summary>
    public string Status { get; set; } = "Pending";

    public string? ParentGuardianName { get; set; }
    public string? ParentContactNumber { get; set; }
    public string? ParentRelation { get; set; }

    public string? ApprovedBy { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public string? ApprovalRemarks { get; set; }

    public string? SecurityGuardName { get; set; }
    public string? Remarks { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime UpdatedAt { get; set; } = DateTime.Now;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentAchievement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "Academic"; // Academic | Sports | Arts | Olympiad | Leadership | Attendance | CoCurricular | Other
    public string AwardLevel { get; set; } = "School"; // Class | School | Inter-School | District | State | National | International
    public DateTime AwardDate { get; set; } = DateTime.UtcNow;
    public string BadgeIcon { get; set; } = "emoji_events"; // emoji_events, military_tech, workspace_premium, star, psychology, sports_soccer
    public string? CertificateNumber { get; set; }
    public string? Description { get; set; }
    public string? AwardedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentDisciplinaryRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public DateTime IncidentDate { get; set; } = DateTime.UtcNow;
    public string IncidentType { get; set; } = "Warning"; // PositiveCommendation | Warning | UniformViolation | PunctualityLate | HomeworkDefaulter | Misconduct | Bullying | Other
    public string Severity { get; set; } = "Low"; // Commendation | Low | Medium | High
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? ActionTaken { get; set; }
    public string? ReportedBy { get; set; }
    public bool ParentNotified { get; set; } = false;
    public bool IsResolved { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentPtmRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public DateTime PtmDate { get; set; } = DateTime.UtcNow;
    public string TeacherName { get; set; } = string.Empty;
    public string TeacherRemarks { get; set; } = string.Empty;
    public string? ParentFeedback { get; set; }
    public string? ChildStrengths { get; set; }
    public string? AreasOfImprovement { get; set; }
    public string ParentAttended { get; set; } = "Both"; // Both | Mother | Father | Guardian | Absent
    public bool FollowUpRequired { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentHealthRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public decimal? HeightCm { get; set; }
    public decimal? WeightKg { get; set; }
    public decimal? Bmi { get; set; }
    public string? BmiCategory { get; set; } // Underweight | Normal | Overweight | Obese
    public string? VisionLeft { get; set; }
    public string? VisionRight { get; set; }
    public string? BloodGroup { get; set; }
    public string? KnownAllergies { get; set; }
    public string? ChronicConditions { get; set; }
    public string? RegularMedications { get; set; }
    public string? EmergencyDoctorName { get; set; }
    public string? EmergencyDoctorPhone { get; set; }
    public DateTime? LastCheckupDate { get; set; }
    public string? DoctorRemarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentSibling
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid SiblingStudentId { get; set; }
    public string Relationship { get; set; } = "Brother"; // Brother | Sister | Twin | Cousin
    public decimal DiscountPercent { get; set; } = 0;
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("SiblingStudentId")]
    public Student? SiblingStudent { get; set; }
}

public class StudentFeeConcession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string ConcessionType { get; set; } = "SiblingDiscount"; // SiblingDiscount, MeritScholarship, StaffWard, EWS_RTE, SportsQuota, SpecialManagement
    public string Title { get; set; } = string.Empty;
    public string DiscountMode { get; set; } = "Percentage"; // Percentage, FixedAmount
    public decimal DiscountValue { get; set; } = 0;
    public Guid? FeeHeadId { get; set; }
    public DateTime ApplicableFrom { get; set; } = DateTime.UtcNow;
    public DateTime? ApplicableTo { get; set; }
    public string Status { get; set; } = "Active"; // Active, Suspended, Expired
    public string? ApprovedBy { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("FeeHeadId")]
    public FeeHead? FeeHead { get; set; }
}

/// <summary>
/// Per-student custom fee rate override for any Fee Head (independent of ClassFeeStructure & StudentFeeConcession).
/// Used when an individual student (e.g. mid-session new admission) is billed a custom head rate without affecting existing students.
/// </summary>
public class StudentFeeOverride
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid FeeHeadId { get; set; }
    public decimal CustomAmount { get; set; } = 0m;
    public DateTime ApplicableFrom { get; set; } = DateTime.UtcNow;
    public DateTime? ApplicableTo { get; set; }
    public string Status { get; set; } = "Active"; // Active, Paused
    public string? ApprovedBy { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("FeeHeadId")]
    public FeeHead? FeeHead { get; set; }
}

public class FeeMonthExemption
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? BatchId { get; set; }
    public string ScopeMode { get; set; } = "all"; // all, school, coaching
    public int Year { get; set; }
    public int Month { get; set; }
    public string WaiverScope { get; set; } = "FullMonth"; // FullMonth, PartialPercent, SpecificHeads
    public decimal DiscountPercent { get; set; } = 100m;
    public string? ExemptedHeadIdsJson { get; set; }
    public string InvoiceAction { get; set; } = "CancelUnpaid"; // CancelUnpaid, WaiveToZero
    public bool CreditPaidToAdvance { get; set; } = true;
    public string Reason { get; set; } = string.Empty;
    public int AffectedInvoicesCount { get; set; } = 0;
    public decimal TotalWaivedAmount { get; set; } = 0m;
    public int AdvanceCreditedStudentsCount { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RevertedAt { get; set; }
    public string? RevertedBy { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }

    public bool MatchesStudent(Student s, bool hasCoachingModule)
    {
        if (!IsActive || s.TenantId != TenantId) return false;
        var studentBranchId = s.BranchId ?? s.Batch?.BranchId;
        if (BranchId.HasValue && BranchId.Value != Guid.Empty && studentBranchId != BranchId.Value)
            return false;

        var mode = (ScopeMode ?? "all").Trim().ToLowerInvariant();
        if (mode == "school" && !s.IsSchoolStudent) return false;
        if (mode == "coaching" && (!hasCoachingModule || !s.IsCoachingStudent)) return false;

        var effectiveClassId = s.ClassId ?? (hasCoachingModule ? s.Batch?.ClassId : null);
        if (ClassId.HasValue && ClassId.Value != Guid.Empty && effectiveClassId != ClassId.Value)
            return false;

        if (BatchId.HasValue && BatchId.Value != Guid.Empty && (!hasCoachingModule || s.BatchId != BatchId.Value))
            return false;

        return true;
    }

    public HashSet<Guid> GetExemptedHeadIds()
    {
        if (string.IsNullOrWhiteSpace(ExemptedHeadIdsJson)) return new HashSet<Guid>();
        try
        {
            var ids = System.Text.Json.JsonSerializer.Deserialize<List<Guid>>(ExemptedHeadIdsJson);
            return ids != null ? ids.Where(x => x != Guid.Empty).ToHashSet() : new HashSet<Guid>();
        }
        catch
        {
            return new HashSet<Guid>();
        }
    }

    public bool IsFullMonthExempt() =>
        IsActive &&
        DiscountPercent >= 100m &&
        string.Equals(WaiverScope, "FullMonth", StringComparison.OrdinalIgnoreCase) &&
        GetExemptedHeadIds().Count == 0;

    public decimal ComputeExemptionConcessionForItems(IEnumerable<FeeInvoiceItem> items, int spanMonths = 1, int matchingMonthsInSpan = 1)
    {
        if (!IsActive || DiscountPercent <= 0m || spanMonths <= 0 || matchingMonthsInSpan <= 0) return 0m;
        var headIds = GetExemptedHeadIds();
        var eligible = items.Where(it => it.Amount > 0 && it.Description != "InventoryKit");
        if (string.Equals(WaiverScope, "SpecificHeads", StringComparison.OrdinalIgnoreCase) && headIds.Count > 0)
        {
            eligible = eligible.Where(it => it.FeeHeadId.HasValue && headIds.Contains(it.FeeHeadId.Value));
        }
        decimal baseAmt = eligible.Sum(it => it.Amount);
        if (baseAmt <= 0m) return 0m;
        decimal share = spanMonths > 1
            ? Math.Round((baseAmt / spanMonths) * matchingMonthsInSpan, 2)
            : baseAmt;
        return Math.Round(share * (Math.Clamp(DiscountPercent, 0m, 100m) / 100m), 2);
    }
}

/// <summary>
/// Dynamic Admission Offer / Early Bird Campaign supporting:
/// 1. DateRangeWaiver (e.g., 1 Jan - 31 Jan Admission Fee Free / Discount)
/// 2. PhaseWiseSlabs (e.g., Jan 100%, Feb 50%, Mar 25%)
/// 3. FirstNMonthsFree (e.g., First 1-3 months Tuition/Monthly Head Free from admission month)
/// </summary>
public class AdmissionOfferCampaign
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    public string Title { get; set; } = string.Empty;
    public string? PromoCode { get; set; }
    public string? Description { get; set; }

    /// <summary>DateRangeWaiver | PhaseWiseSlabs | FirstNMonthsFree</summary>
    public string ApproachType { get; set; } = "DateRangeWaiver";

    /// <summary>all | school | coaching</summary>
    public string ScopeMode { get; set; } = "all";
    public string? TargetClassIdsJson { get; set; }
    public string? TargetBatchIdsJson { get; set; }

    /// <summary>NewAdmissionOnly | NewAndReAdmission</summary>
    public string EligibleAdmissionType { get; set; } = "NewAdmissionOnly";

    public DateTime OfferStartDate { get; set; } = DateTime.UtcNow;
    public DateTime OfferEndDate { get; set; } = DateTime.UtcNow.AddMonths(1);

    public int? MaxSeatsLimit { get; set; }
    public int RedeemedCount { get; set; } = 0;
    public bool StackableWithSibling { get; set; } = false;
    public bool IsActive { get; set; } = true;

    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public List<AdmissionOfferSlab> Slabs { get; set; } = new();

    public List<Guid> GetTargetClassIds()
    {
        if (string.IsNullOrWhiteSpace(TargetClassIdsJson)) return new List<Guid>();
        try { return System.Text.Json.JsonSerializer.Deserialize<List<Guid>>(TargetClassIdsJson) ?? new List<Guid>(); }
        catch { return new List<Guid>(); }
    }

    public List<Guid> GetTargetBatchIds()
    {
        if (string.IsNullOrWhiteSpace(TargetBatchIdsJson)) return new List<Guid>();
        try { return System.Text.Json.JsonSerializer.Deserialize<List<Guid>>(TargetBatchIdsJson) ?? new List<Guid>(); }
        catch { return new List<Guid>(); }
    }
}

public class AdmissionOfferSlab
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid CampaignId { get; set; }

    public int SlabOrder { get; set; } = 1;
    public string SlabName { get; set; } = "Standard Offer";
    public DateTime SlabFromDate { get; set; } = DateTime.UtcNow;
    public DateTime SlabToDate { get; set; } = DateTime.UtcNow.AddMonths(1);

    public Guid? FeeHeadId { get; set; }
    /// <summary>Percentage | FixedAmount</summary>
    public string DiscountMode { get; set; } = "Percentage";
    public decimal DiscountValue { get; set; } = 100m;

    /// <summary>AdmissionMonthOnly | FirstNMonths | TillSessionEnd | Ongoing</summary>
    public string DurationScope { get; set; } = "AdmissionMonthOnly";
    public int FreeMonthsCount { get; set; } = 1;

    [ForeignKey("CampaignId")]
    public AdmissionOfferCampaign? Campaign { get; set; }

    [ForeignKey("FeeHeadId")]
    public FeeHead? FeeHead { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class AdmissionOfferRedemption
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    public Guid? CampaignId { get; set; }
    public Guid? SlabId { get; set; }
    public Guid StudentId { get; set; }

    public string ApproachType { get; set; } = "DateRangeWaiver";
    public string CampaignTitle { get; set; } = string.Empty;
    public string? SlabName { get; set; }
    public Guid? FeeHeadId { get; set; }
    public string? FeeHeadName { get; set; }
    public string DiscountMode { get; set; } = "Percentage";
    public decimal DiscountValue { get; set; } = 0m;
    public string DurationScope { get; set; } = "AdmissionMonthOnly";
    public int FreeMonthsCount { get; set; } = 1;

    public DateTime AdmissionDate { get; set; }
    public DateTime ApplicableFrom { get; set; }
    public DateTime? ApplicableTo { get; set; }
    public decimal EstimatedFirstBillSavings { get; set; } = 0m;
    public bool IsCustomDeskOffer { get; set; } = false;
    public string? GeneratedConcessionIdsJson { get; set; }
    public string? AppliedBy { get; set; }
    public DateTime RedeemedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("CampaignId")]
    public AdmissionOfferCampaign? Campaign { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

/// <summary>
/// Cashier daily counter closing & physical currency denomination reconciliation slip.
/// </summary>
public class CashierDayClosing
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public DateTime ClosingDateIst { get; set; }
    public string ClosedByName { get; set; } = string.Empty;
    public Guid? ClosedByUserId { get; set; }

    public decimal SystemCashTotal { get; set; } = 0m;
    public decimal SystemUpiTotal { get; set; } = 0m;
    public decimal SystemBankTotal { get; set; } = 0m;
    public decimal SystemChequeTotal { get; set; } = 0m;
    public decimal SystemLibraryFineTotal { get; set; } = 0m;
    public decimal SystemTotalCollected { get; set; } = 0m;
    public int ReceiptsCount { get; set; } = 0;

    public decimal PhysicalCashCounted { get; set; } = 0m;
    public decimal VarianceAmount { get; set; } = 0m;
    public string? DenominationBreakdownJson { get; set; }
    public string? HandedOverTo { get; set; }
    public string? Remarks { get; set; }
    public string Status { get; set; } = "Submitted"; // Submitted | Verified
    public string? VerifiedByName { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StudentFeeRefund
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public string VoucherNumber { get; set; } = string.Empty;
    public string RefundType { get; set; } = "AdvanceBalance"; // AdvanceBalance | CautionDeposit
    public decimal Amount { get; set; }
    public string RefundMode { get; set; } = "Cash"; // Cash | UPI | BankTransfer
    public string? TransactionRef { get; set; }
    public string? RecipientName { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string RefundedBy { get; set; } = string.Empty;
    public DateTime RefundDate { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public bool IsDeleted { get; set; } = false;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StudyMaterial
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    // Core Content
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }

    // Target Scope & Optional Filters (ALL OPTIONAL)
    // TargetScope: "Both" | "School" | "Coaching"
    public string TargetScope { get; set; } = "Both";
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? SubjectId { get; set; }
    public string Subject { get; set; } = string.Empty;

    // Academic Categorization
    // MaterialType: "Notes" | "PYQ" | "QuestionBank" | "FormulaSheet" | "SamplePaper" | "Syllabus"
    public string MaterialType { get; set; } = "Notes";
    public string? ChapterName { get; set; }
    public string? Topic { get; set; }
    public string? AcademicYear { get; set; } // e.g. "2026-27"

    // Exam & PYQ specific (Optional)
    public string? TargetExam { get; set; } // CBSE Board, ICSE, State Board, JEE Main, JEE Adv, NEET, Olympiad, Foundation, General
    public string? ExamYear { get; set; } // e.g. "2024", "2023", "2020-2024"
    public bool HasSolutions { get; set; } = false;
    public string? DifficultyLevel { get; set; } // Easy, Medium, Hard, All Levels

    // File / Attachment
    public string FileUrl { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; } = 0;
    public string FileFormat { get; set; } = "pdf"; // pdf, docx, pptx, zip, link
    public string? ExternalLink { get; set; } // YouTube / Drive link
    public string? SolutionFileUrl { get; set; }
    public string? SolutionFileName { get; set; }

    // Meta & Analytics
    public string UploadedByName { get; set; } = string.Empty;
    public Guid? UploadedByUserId { get; set; }
    public int DownloadCount { get; set; } = 0;
    public int ViewCount { get; set; } = 0;
    public bool IsPublished { get; set; } = true;
    public bool IsFeatured { get; set; } = false;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // Navigations (Optional)
    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }

    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }
}

public class SmartBellSetting
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }

    public bool IsEnabled { get; set; } = true;
    public int PreBellWarningMinutes { get; set; } = 2;
    public bool VoiceAnnouncementEnabled { get; set; } = true;
    public string VoiceLanguage { get; set; } = "hi-IN";
    public string BellType { get; set; } = "ElectricGong";
    public int BellDurationSeconds { get; set; } = 3;
    public int LunchBellDurationSeconds { get; set; } = 8;
    public int DismissalBellDurationSeconds { get; set; } = 12;
    public int Volume { get; set; } = 100;
    public string BroadcastMode { get; set; } = "AllCall";
    public bool SilentOnHolidays { get; set; } = true;

    public string WarningTemplateHi { get; set; } = "ध्यान दें: {periodName} समाप्त होने में {remainingMinutes} मिनट शेष हैं। कृपया अपना व्याख्यान समेटें।";
    public string WarningTemplateEn { get; set; } = "Attention: {periodName} is ending in {remainingMinutes} minutes. Please wrap up the lesson.";
    public string PeriodOverTemplateHi { get; set; } = "{periodName} का समय समाप्त हो चुका है।";
    public string PeriodOverTemplateEn { get; set; } = "{periodName} has concluded.";

    // 🌅 Morning Assembly & Daily Prayer Automation
    public bool IsAssemblyEnabled { get; set; } = true;
    public string AssemblyStartTime { get; set; } = "08:45 AM";
    public int AssemblyDurationMinutes { get; set; } = 15;
    public int AssemblyWarningLeadMinutes { get; set; } = 5;
    public string AssemblyDaysOfWeek { get; set; } = "Mon,Tue,Wed,Thu,Fri,Sat";
    public string AssemblyWarningTemplateHi { get; set; } = "ध्यान दें: सभी शिक्षक एवं विद्यार्थीगण, प्रातःकालीन प्रार्थना सभा के लिए कृपया मुख्य प्रांगण में एकत्रित हों।";
    public string AssemblyWarningTemplateEn { get; set; } = "Attention: All teachers and students, please assemble in the main hall or ground for morning prayer assembly.";
    public string AssemblyDismissalTemplateHi { get; set; } = "प्रार्थना सभा संपन्न हुई। सभी विद्यार्थी कतारबद्ध होकर अनुशासित रूप से अपनी कक्षाओं में प्रस्थान करें।";
    public string AssemblyDismissalTemplateEn { get; set; } = "Morning prayer has concluded. Students, please proceed to your respective classrooms in an orderly queue.";

    // 🚨 Emergency & Instant Siren
    public bool EmergencySirenEnabled { get; set; } = true;

    // 🔌 Physical Hardware Relay / Wi-Fi Smart Switch
    public bool IsPhysicalRelayEnabled { get; set; } = false;
    public string? PhysicalRelayWebhookUrl { get; set; }
    public int PhysicalRelayPulseSeconds { get; set; } = 3;

    // 📚 Scope
    public string DivisionScope { get; set; } = "All"; // School, Coaching, All

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class SchoolPeriodSlot
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string StartTime { get; set; } = string.Empty;
    public string EndTime { get; set; } = string.Empty;
    public string TimeSlot { get; set; } = string.Empty;
    public bool IsBreak { get; set; } = false;
    public string? SlotType { get; set; } = "Teaching";
    public int DisplayOrder { get; set; } = 1;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class SchoolActivityType
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? DisplayNameHi { get; set; }
    public string? Icon { get; set; } = "local_activity";
    public string? ColorHex { get; set; } = "#7e22ce";
    public int DisplayOrder { get; set; } = 1;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

// ─── Multi-Tenant & Branch-Wise Chat Entities ─────────────────

public enum ChatConversationType
{
    Direct1on1 = 1,
    ClassGroup = 2,
    StaffGroup = 3,
    Broadcast = 4
}

public class ChatConversation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public ChatConversationType ConversationType { get; set; } = ChatConversationType.Direct1on1;
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? LastMessageContent { get; set; }
    public DateTime? LastMessageAt { get; set; }
    public Guid? LastMessageSenderId { get; set; }
    public string? LastMessageSenderName { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public Guid CreatedByUserId { get; set; }
    public bool IsActive { get; set; } = true;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? SchoolClass { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? SchoolSection { get; set; }

    public ICollection<ChatParticipant> Participants { get; set; } = new List<ChatParticipant>();
    public ICollection<ChatMessage> Messages { get; set; } = new List<ChatMessage>();
}

public class ChatParticipant
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ConversationId { get; set; }
    public Guid UserId { get; set; }
    public string RoleInChat { get; set; } = "Member"; // Admin, Member
    public Guid? LastReadMessageId { get; set; }
    public int UnreadCount { get; set; } = 0;
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
    public bool IsMuted { get; set; } = false;

    [ForeignKey("ConversationId")]
    public ChatConversation? Conversation { get; set; }

    [ForeignKey("UserId")]
    public User? User { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class ChatMessage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ConversationId { get; set; }
    public Guid SenderUserId { get; set; }
    public string SenderName { get; set; } = string.Empty;
    public string SenderRole { get; set; } = string.Empty; // Student, Teacher, Admin
    public string Content { get; set; } = string.Empty;
    public string MessageType { get; set; } = "Text"; // Text, Image, File
    public string? AttachmentUrl { get; set; }
    public string? AttachmentFileName { get; set; }
    public long? FileSizeBytes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; } = false;

    [ForeignKey("ConversationId")]
    public ChatConversation? Conversation { get; set; }

    [ForeignKey("SenderUserId")]
    public User? SenderUser { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

// =========================================================================================
// INVENTORY & STORE MANAGEMENT MODULE ENTITIES
// =========================================================================================

public class InventoryCategory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    public ICollection<InventoryItem> Items { get; set; } = new List<InventoryItem>();
}

public class InventoryItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid CategoryId { get; set; }
    public string ItemCode { get; set; } = string.Empty;
    public string ItemName { get; set; } = string.Empty;
    public string ItemType { get; set; } = "Consumable"; // Consumable, Kit/Sellable, Asset
    public string UnitOfMeasurement { get; set; } = "Pcs"; // Pcs, Box, Set, Packet, Dozen, Roll, Kg
    public decimal PurchasePrice { get; set; } = 0;
    public decimal SellingPrice { get; set; } = 0;
    public decimal CurrentStock { get; set; } = 0;
    public decimal MinStockAlertLevel { get; set; } = 5;
    public string? RackOrLocation { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    [ForeignKey("CategoryId")]
    public InventoryCategory? Category { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventoryVendor
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string VendorName { get; set; } = string.Empty;
    public string? ContactPerson { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? Gstin { get; set; }
    public string? Pan { get; set; }
    public string? PaymentTerms { get; set; }
    public string? BankDetails { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    public ICollection<InventoryInward> Inwards { get; set; } = new List<InventoryInward>();
}

public class InventoryInward
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? VendorId { get; set; }
    public string InwardNumber { get; set; } = string.Empty;
    public string? InvoiceBillNumber { get; set; }
    public DateTime InwardDate { get; set; } = DateTime.UtcNow;
    public decimal TotalAmount { get; set; } = 0;
    public decimal DiscountAmount { get; set; } = 0;
    public decimal TaxAmount { get; set; } = 0;
    public decimal NetAmount { get; set; } = 0;
    public string PaymentStatus { get; set; } = "Paid"; // Paid, Pending, Partial
    public string PaymentMode { get; set; } = "Cash"; // Cash, Bank Transfer, UPI, Cheque
    public string? Remarks { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("VendorId")]
    public InventoryVendor? Vendor { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<InventoryInwardItem> Items { get; set; } = new List<InventoryInwardItem>();
}

public class InventoryInwardItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid InwardId { get; set; }
    public Guid ItemId { get; set; }
    public decimal Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; } = 0;
    public decimal TotalAmount { get; set; } = 0;
    public string? BatchOrSerialNo { get; set; }
    public string? Remarks { get; set; }

    [ForeignKey("InwardId")]
    public InventoryInward? Inward { get; set; }

    [ForeignKey("ItemId")]
    public InventoryItem? Item { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventoryOutward
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string IssueNumber { get; set; } = string.Empty;
    public DateTime IssueDate { get; set; } = DateTime.UtcNow;
    public string IssueType { get; set; } = "StaffDepartmentIssue"; // StaffDepartmentIssue, StudentKitSale, DisposalDamage
    public Guid? StudentId { get; set; }
    public string IssuedToName { get; set; } = string.Empty;
    public string? DepartmentOrClass { get; set; }
    public decimal TotalAmount { get; set; } = 0;
    public string PaymentStatus { get; set; } = "Free/Complimentary"; // Paid, Free/Complimentary, Unpaid, AddedToFeeBill
    public string? PaymentMode { get; set; }
    public string? Remarks { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<InventoryOutwardItem> Items { get; set; } = new List<InventoryOutwardItem>();
}

public class InventoryOutwardItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid OutwardId { get; set; }
    public Guid ItemId { get; set; }
    public decimal Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; } = 0;
    public decimal TotalAmount { get; set; } = 0;
    public string? Remarks { get; set; }

    [ForeignKey("OutwardId")]
    public InventoryOutward? Outward { get; set; }

    [ForeignKey("ItemId")]
    public InventoryItem? Item { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventoryStockAdjustment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ItemId { get; set; }
    public string AdjustmentType { get; set; } = "PhysicalAuditCorrection"; // PhysicalAuditCorrection, DamagedLoss, ReturnToVendor, FoundExcess
    public decimal PreviousStock { get; set; } = 0;
    public decimal AdjustedQuantity { get; set; } = 0; // Positive or negative
    public decimal NewStock { get; set; } = 0;
    public string? Reason { get; set; }
    public DateTime AdjustedAt { get; set; } = DateTime.UtcNow;
    public Guid? AdjustedBy { get; set; }

    [ForeignKey("ItemId")]
    public InventoryItem? Item { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventoryPurchaseReturn
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid VendorId { get; set; }
    public Guid? InwardId { get; set; }
    public string ReturnNumber { get; set; } = string.Empty;
    public string? DebitNoteNumber { get; set; }
    public DateTime ReturnDate { get; set; } = DateTime.UtcNow;
    public decimal TotalAmount { get; set; } = 0;
    public string RefundStatus { get; set; } = "AdjustedInLedger"; // AdjustedInLedger, RefundReceived, Pending
    public string? Remarks { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("VendorId")]
    public InventoryVendor? Vendor { get; set; }

    [ForeignKey("InwardId")]
    public InventoryInward? Inward { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<InventoryPurchaseReturnItem> Items { get; set; } = new List<InventoryPurchaseReturnItem>();
}

public class InventoryPurchaseReturnItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid PurchaseReturnId { get; set; }
    public Guid ItemId { get; set; }
    public decimal Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; } = 0;
    public decimal TotalAmount { get; set; } = 0;
    public string? Reason { get; set; }

    [ForeignKey("PurchaseReturnId")]
    public InventoryPurchaseReturn? PurchaseReturn { get; set; }

    [ForeignKey("ItemId")]
    public InventoryItem? Item { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventorySaleReturn
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? OutwardId { get; set; }
    public Guid? StudentId { get; set; }
    public string ReturnedByName { get; set; } = string.Empty;
    public string? DepartmentOrClass { get; set; }
    public string ReturnNumber { get; set; } = string.Empty;
    public DateTime ReturnDate { get; set; } = DateTime.UtcNow;
    public decimal TotalAmount { get; set; } = 0;
    public string RefundStatus { get; set; } = "NoRefund"; // RefundedCash, AdjustedInFees, NoRefund
    public string? RefundPaymentMode { get; set; }
    public string? Remarks { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("OutwardId")]
    public InventoryOutward? Outward { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    public ICollection<InventorySaleReturnItem> Items { get; set; } = new List<InventorySaleReturnItem>();
}

public class InventorySaleReturnItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SaleReturnId { get; set; }
    public Guid ItemId { get; set; }
    public decimal Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; } = 0;
    public decimal TotalAmount { get; set; } = 0;
    public string Condition { get; set; } = "Good/Resellable"; // Good/Resellable, Damaged
    public string? Reason { get; set; }

    [ForeignKey("SaleReturnId")]
    public InventorySaleReturn? SaleReturn { get; set; }

    [ForeignKey("ItemId")]
    public InventoryItem? Item { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventoryVendorPayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid VendorId { get; set; }
    public string VoucherNumber { get; set; } = string.Empty;
    public DateTime PaymentDate { get; set; } = DateTime.UtcNow;
    public decimal Amount { get; set; } = 0;
    public string PaymentMode { get; set; } = "Cash"; // Cash, Bank Transfer, Cheque, UPI
    public string PaymentType { get; set; } = "Disbursement"; // Disbursement, Refund
    public string? ReferenceNumber { get; set; }
    public string? BankName { get; set; }
    public string? Remarks { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("VendorId")]
    public InventoryVendor? Vendor { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InventoryBillSequence
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Prefix { get; set; } = "BILL-";
    public int NextNumber { get; set; } = 1;
    public int PaddingDigits { get; set; } = 4;
    public bool IncludeFinancialYear { get; set; } = true;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class InfirmaryVisit
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string VisitNumber { get; set; } = string.Empty;
    public string PatientType { get; set; } = "Student"; // "Student" | "Staff"
    public Guid? StudentId { get; set; }
    public Guid? StaffId { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public string? ClassOrDesignation { get; set; }
    public string? ContactPhone { get; set; }
    public DateTime VisitDate { get; set; } = DateTime.UtcNow;
    public string ChiefComplaints { get; set; } = string.Empty;
    public string? SymptomsList { get; set; }
    public decimal? TemperatureF { get; set; }
    public int? PulseBpm { get; set; }
    public string? BloodPressure { get; set; }
    public int? SpO2 { get; set; }
    public string Severity { get; set; } = "Mild"; // "Mild" | "Moderate" | "Severe"
    public bool BedRestRequired { get; set; } = false;
    public string? BedNumber { get; set; }
    public DateTime? AdmittedAt { get; set; }
    public DateTime? DischargedAt { get; set; }
    public string BedStatus { get; set; } = "NotAssigned"; // "NotAssigned" | "Occupied" | "Discharged"
    public string? Diagnosis { get; set; }
    public string? TreatmentGiven { get; set; }
    public string? MedicinesDispensedJson { get; set; }
    public bool ParentContacted { get; set; } = false;
    public DateTime? ParentContactedAt { get; set; }
    public string? ParentNotificationNotes { get; set; }
    public bool ReferredToHospital { get; set; } = false;
    public string? HospitalName { get; set; }
    public bool SentHome { get; set; } = false;
    public string? AccompaniedBy { get; set; }
    public string? AttendingStaffName { get; set; }
    public string Status { get; set; } = "Recovered"; // "UnderObservation" | "Recovered" | "Referred" | "SentHome" | "Discharged"
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

// ─── PTM Scheduler & Grievance Helpdesk Entities ─────────────────────────

public class PtmSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? AcademicYear { get; set; }
    public DateTime MeetingDate { get; set; }
    public string StartTime { get; set; } = "09:00 AM";
    public string EndTime { get; set; } = "01:30 PM";
    public string MeetingMode { get; set; } = "In-Person"; // In-Person, Virtual / Online, Hybrid
    public string? VenueOrLink { get; set; }
    public string DivisionScope { get; set; } = "All"; // "All" | "School" | "Coaching"
    public Guid? TargetClassId { get; set; }
    public string? TargetClassName { get; set; }
    public string? TargetSection { get; set; }
    public Guid? TargetBatchId { get; set; }
    public string? TargetBatchName { get; set; }
    public string OrganizerName { get; set; } = string.Empty;
    public string? Agenda { get; set; }
    public string Status { get; set; } = "Scheduled"; // Scheduled, In-Progress, Completed, Cancelled
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("TargetBatchId")]
    public Batch? TargetBatch { get; set; }
    public ICollection<PtmBooking> Bookings { get; set; } = new List<PtmBooking>();
}

public class PtmBooking
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid PtmSessionId { get; set; }
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string? AdmissionNumber { get; set; }
    public string? ClassName { get; set; }
    public string? ParentName { get; set; }
    public string? ParentPhone { get; set; }
    public string? SlotTime { get; set; }
    public string ParentAttended { get; set; } = "Pending"; // Pending, Attended, Father, Mother, Both, Absent, Cancelled
    public string? TeacherName { get; set; }
    public string? TeacherFeedback { get; set; }
    public string? ParentFeedback { get; set; }
    public string? ActionPoints { get; set; }
    public bool FollowUpRequired { get; set; } = false;
    public DateTime? FollowUpDate { get; set; }
    public DateTime? AttendedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("PtmSessionId")]
    public PtmSession? PtmSession { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class GrievanceTicket
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string TicketNumber { get; set; } = string.Empty;
    public string DivisionScope { get; set; } = "All"; // "All" | "School" | "Coaching" | "Dual"
    public Guid? StudentId { get; set; }
    public string? StudentName { get; set; }
    public string? AdmissionNumber { get; set; }
    public string? ClassName { get; set; }
    public string RaisedByName { get; set; } = string.Empty;
    public string RaisedByRole { get; set; } = "Parent"; // Parent, Student, Staff, Visitor
    public string ContactPhone { get; set; } = string.Empty;
    public string? ContactEmail { get; set; }
    public string Category { get; set; } = "Academic"; // Academic, Fee & Billing, Transport, Hostel, Discipline & Safety, Infrastructure, Staff Behavior, Other
    public string Priority { get; set; } = "Medium"; // Low, Medium, High, Urgent
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Status { get; set; } = "Open"; // Open, Under Review, In Progress, Resolved, Closed, Rejected
    public Guid? AssignedToUserId { get; set; }
    public string? AssignedToName { get; set; }
    public string? ResolutionSummary { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public string? ResolvedByName { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    public ICollection<GrievanceComment> Comments { get; set; } = new List<GrievanceComment>();
}

public class GrievanceComment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid TicketId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string AuthorRole { get; set; } = "Staff";
    public string Comment { get; set; } = string.Empty;
    public bool IsInternal { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("TicketId")]
    public GrievanceTicket? Ticket { get; set; }
}

// ── Smart Fee Recovery AI Agent Entities ─────────────────────────────
public class FeeRecoveryPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? InvoiceId { get; set; }

    public decimal TotalOverdueAmount { get; set; }
    public int DaysOverdue { get; set; }
    public RecoveryRiskLevel RiskLevel { get; set; } = RecoveryRiskLevel.Low;
    public RecoveryPlanStatus Status { get; set; } = RecoveryPlanStatus.Proposed;
    public RecoveryActionChannel RecommendedChannel { get; set; } = RecoveryActionChannel.WhatsApp;

    public string RecommendedTone { get; set; } = "Gentle";
    public string GeneratedMessage { get; set; } = string.Empty;
    public string? AiRationale { get; set; }
    public int FollowUpCount { get; set; } = 0;
    public DateTime? LastFollowUpAt { get; set; }
    public DateTime? NextFollowUpScheduledAt { get; set; }

    public string? ResolutionNotes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("InvoiceId")]
    public FeeInvoice? Invoice { get; set; }
    public ICollection<FeePromiseToPay> PromisesToPay { get; set; } = new List<FeePromiseToPay>();
}

public class FeePromiseToPay
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? RecoveryPlanId { get; set; }
    public Guid? InvoiceId { get; set; }

    public decimal PromisedAmount { get; set; }
    public DateTime PromisedDate { get; set; }
    public string ContactPerson { get; set; } = string.Empty;
    public string ContactPhone { get; set; } = string.Empty;
    public string? Notes { get; set; }

    public bool IsKept { get; set; } = false;
    public bool IsBroken { get; set; } = false;
    public DateTime? SettledAt { get; set; }
    public decimal? SettledAmount { get; set; }

    public string RecordedByName { get; set; } = "Accounts";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Tenant? Tenant { get; set; }
    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
    [ForeignKey("RecoveryPlanId")]
    public FeeRecoveryPlan? RecoveryPlan { get; set; }
    [ForeignKey("InvoiceId")]
    public FeeInvoice? Invoice { get; set; }
}

public class SubscriptionPlanConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string PlanCode { get; set; } = "PREMIUM";
    public string PlanName { get; set; } = "Premium Enterprise Edition";
    public int TrialDurationDays { get; set; } = 90;
    public decimal TrialFee { get; set; } = 3000.00m;
    public decimal AnnualOneTimePrice { get; set; } = 10000.00m;
    public decimal MonthlyRate { get; set; } = 1000.00m;
    public decimal AnnualMonthlyTotal { get; set; } = 12000.00m;
    public decimal SoftwareSetupFee { get; set; } = 15000.00m;
    public int MaxStudentsLimit { get; set; } = 1000;
    public int MaxBranchesLimit { get; set; } = 1;
    public bool AllowMultiBranchByDefault { get; set; } = false;
    public string? PlatformUpiId { get; set; } = "imserp@icici";
    public string? PlatformPayeeName { get; set; } = "IMSERP Technologies";
    public string? PlatformBankName { get; set; } = "ICICI Bank";
    public string? PlatformBankAccountNumber { get; set; } = "123405001234";
    public string? PlatformBankIfsc { get; set; } = "ICIC0001234";
    public bool IsActive { get; set; } = true;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public string? UpdatedBy { get; set; } = "SYSTEM";
}

public class SubscriptionRenewalRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string TenantCode { get; set; } = string.Empty;
    public string InstituteName { get; set; } = string.Empty;
    public string PlanCode { get; set; } = "PREMIUM";
    public string BillingCycle { get; set; } = "Annual"; // "Annual" or "Monthly"
    public decimal Amount { get; set; }
    public string PaymentMode { get; set; } = "UPI";
    public string? UtrNumber { get; set; }
    public string? Notes { get; set; }
    public string Status { get; set; } = "Pending"; // "Pending", "Approved", "Rejected"
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ProcessedAt { get; set; }
    public string? ProcessedBy { get; set; }
    public string? AdminRemarks { get; set; }
}

// =========================================================================================
// DYNAMIC MULTI-TENANT CUSTOM FIELDS ENGINE
// =========================================================================================

public class CustomFieldDefinition
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string EntityType { get; set; } = "Student"; // Student | Teacher | Enquiry
    public string FieldKey { get; set; } = string.Empty; // snake_case key e.g. permanent_address, height
    public string FieldLabel { get; set; } = string.Empty; // Display label e.g. Permanent Address
    public string DataType { get; set; } = "Text"; // Text | Textarea | Number | Date | Dropdown | Checkbox
    public string? DropdownOptionsJson { get; set; } // JSON array of strings e.g. ["Red", "Blue"]
    public string? Placeholder { get; set; }
    public bool IsRequired { get; set; } = false;
    public bool ShowInTable { get; set; } = false;
    public int SortOrder { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StaffDepartment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Code { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StaffClassification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? CodePrefix { get; set; }
    public StaffType BaseStaffType { get; set; } = StaffType.Teaching;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class StaffDesignation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Code { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

// =========================================================================
// CO-CURRICULAR ACTIVITIES, HOUSES, PARTICIPANT ROSTER & CO-SCHOLASTIC GRADES
// =========================================================================

public class SchoolHouse
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string DivisionScope { get; set; } = "School"; // "School" | "Coaching"
    public string Name { get; set; } = string.Empty;
    public string ColorHex { get; set; } = "#2563eb";
    public string? Motto { get; set; }
    public Guid? CoordinatorTeacherId { get; set; }
    public string? CoordinatorName { get; set; }
    public int BonusPoints { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

public class CoCurricularActivity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string DivisionScope { get; set; } = "School"; // "School" | "Coaching"
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "Sports";
    public string ActivityType { get; set; } = "Club";
    public Guid? SchoolEventId { get; set; }
    public Guid? CoachTeacherId { get; set; }
    public string? CoachName { get; set; }
    public string? ScheduleText { get; set; }
    public string? Venue { get; set; }
    public int? MaxCapacity { get; set; }
    public string? AcademicSession { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("SchoolEventId")]
    public SchoolEvent? SchoolEvent { get; set; }

    public ICollection<StudentActivityEnrollment> Enrollments { get; set; } = new List<StudentActivityEnrollment>();
    public ICollection<StudentActivityAttendance> Attendances { get; set; } = new List<StudentActivityAttendance>();
}

public class StudentActivityEnrollment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ActivityId { get; set; }
    public Guid StudentId { get; set; }
    public string RoleTitle { get; set; } = "Participant";
    public string Status { get; set; } = "Active";
    public string? PerformanceGrade { get; set; }
    public int HousePointsEarned { get; set; } = 0;
    public string? Remarks { get; set; }
    public DateTime EnrolledAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("ActivityId")]
    public CoCurricularActivity? Activity { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentActivityAttendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid ActivityId { get; set; }
    public Guid StudentId { get; set; }
    public DateTime SessionDate { get; set; }
    public string Status { get; set; } = "Present";
    public string? Remarks { get; set; }
    public string? MarkedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("ActivityId")]
    public CoCurricularActivity? Activity { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

public class StudentCoScholasticGrade
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid StudentId { get; set; }
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public string AcademicYear { get; set; } = string.Empty;
    public string ExamType { get; set; } = "Annual Exam";
    public string AreaName { get; set; } = string.Empty;
    public string Grade { get; set; } = "A";
    public string? Remarks { get; set; }
    public string? UpdatedBy { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}

[Table("GeoDirectoryEntries")]
public class GeoDirectoryEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Level { get; set; } = string.Empty; // STATE, DISTRICT, BLOCK, PANCHAYAT, VILLAGE
    public string ParentKey { get; set; } = string.Empty; // Normalized hierarchy parent key e.g. INDIA|BIHAR|SARAN|PARSA
    public string Name { get; set; } = string.Empty;
    public string? PinCode { get; set; }
    public string? LgdCode { get; set; }
    public string? Source { get; set; } // LGD_API, VILLAGE_FINDER, ALLMAP, OVERPASS, INDIA_POST, USER
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class OnlineClassSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string SubjectName { get; set; } = string.Empty;
    public string? Topic { get; set; }
    public string AcademicScope { get; set; } = "School"; // School | Coaching
    public Guid? ClassId { get; set; }
    public Guid? SectionId { get; set; }
    public Guid? BatchId { get; set; }
    public Guid? TeacherId { get; set; }
    public string TeacherName { get; set; } = string.Empty;
    public Guid CreatedByUserId { get; set; }
    public DateTime ScheduledDate { get; set; }
    public string StartTime { get; set; } = "09:00";
    public string EndTime { get; set; } = "09:45";
    public string RoomCode { get; set; } = string.Empty;
    public string ProviderType { get; set; } = "BuiltInVideoRoom"; // BuiltInVideoRoom | ExternalLink
    public string? MeetingUrl { get; set; }
    public string? RecordingUrl { get; set; }
    public string Status { get; set; } = "Scheduled"; // Scheduled | Live | Completed | Cancelled
    public bool AllowStudentMic { get; set; } = false;
    public bool AllowStudentCamera { get; set; } = false;
    public bool AllowStudentChat { get; set; } = true;
    public bool AutoMarkAttendance { get; set; } = true;
    public DateTime? StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("ClassId")]
    public SchoolClass? Class { get; set; }

    [ForeignKey("SectionId")]
    public SchoolSection? Section { get; set; }

    [ForeignKey("BatchId")]
    public Batch? Batch { get; set; }

    [ForeignKey("TeacherId")]
    public Teacher? Teacher { get; set; }

    public ICollection<OnlineClassAttendance> Attendances { get; set; } = new List<OnlineClassAttendance>();
    public ICollection<OnlineClassChatMessage> ChatMessages { get; set; } = new List<OnlineClassChatMessage>();
}

public class OnlineClassAttendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SessionId { get; set; }
    public Guid? StudentId { get; set; }
    public Guid UserId { get; set; }
    public string ParticipantName { get; set; } = string.Empty;
    public string ParticipantRole { get; set; } = "Student"; // Student | Parent | Teacher | Admin
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LeftAt { get; set; }
    public int DurationMinutes { get; set; } = 0;
    public int JoinCount { get; set; } = 1;
    public bool IsAutoMarkedPresent { get; set; } = false;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("SessionId")]
    public OnlineClassSession? Session { get; set; }

    [ForeignKey("StudentId")]
    public Student? Student { get; set; }
}



public class OnlineClassChatMessage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SessionId { get; set; }
    public Guid SenderUserId { get; set; }
    public string SenderName { get; set; } = string.Empty;
    public string SenderRole { get; set; } = "Student";
    public bool IsHost { get; set; } = false;
    public string Message { get; set; } = string.Empty;
    public string? AttachmentUrl { get; set; }
    public string? AttachmentFileName { get; set; }
    public long? FileSizeBytes { get; set; }
    public string MessageType { get; set; } = "Text"; // Text | Image | File
    public DateTime SentAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }

    [ForeignKey("SessionId")]
    public OnlineClassSession? Session { get; set; }
}
