using IMSERP.Domain.Enums;
using System.Text.Json.Serialization;

namespace IMSERP.Application.DTOs;

public record LoginRequestDto(string TenantCode, string Username, string Password, bool RememberMe = false);

public record LoginResponseDto(
    string Token,
    string RefreshToken,
    Guid UserId,
    string Username,
    string FullName,
    string Role,
    Guid TenantId,
    string InstituteName,
    string TenantCode,
    string? ProfilePhoto = null,
    Guid? BranchId = null,
    string? BranchName = null,
    List<BranchDto>? Branches = null,
    bool HasSchoolModule = true,
    bool HasCoachingModule = true,
    bool HasHostelModule = true,
    bool HasLibraryModule = true,
    bool HasTransportModule = true,
    bool HasOrnamentsModule = false,
    string? LicensedModules = null,
    string SubscriptionPlan = "FreeTrial",
    string SubscriptionStatus = "TrialActive",
    int? TrialDaysLeft = null,
    int MaxStudentsLimit = 50,
    int MaxBranchesLimit = 1,
    bool IsSubscriptionExpired = false,
    string? UserProfilePhoto = null,
    string? SessionId = null,
    string? OfficialSeal = null,
    string? DigitalSignature = null,
    string? OfficialSealsJson = null,
    string? DigitalSignaturesJson = null,
    bool RememberMe = false,
    int IdleTimeoutMinutes = 60,
    bool AllowMultiBranch = false,
    int MaxBiometricDevicesLimit = 1,
    bool AllowCustomerBiometricDeviceManage = false,
    string? PhoneNumber = null,
    string? IdentityTitle = null,
    string? IdentitySubtitle = null
);

public record BranchDto(
    Guid Id,
    Guid TenantId,
    string Name,
    string Code,
    string? Address,
    string? ContactPhone,
    bool IsMainBranch,
    bool IsActive,
    DateTime CreatedAt,
    int StudentCount = 0,
    int BatchCount = 0,
    int RoomCount = 0,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null
);

public record CreateBranchDto(
    string Name,
    string Code,
    string? Address,
    string? ContactPhone,
    bool IsMainBranch = false,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null
);

public record UpdateBranchDto(
    string Name,
    string? Address,
    string? ContactPhone,
    bool IsActive,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null
);

public record RoomDto(
    Guid Id,
    Guid TenantId,
    Guid BranchId,
    string? BranchName,
    string RoomNumber,
    int Capacity,
    string? Floor,
    bool IsActive,
    DateTime CreatedAt,
    int ActiveBatchCount = 0,
    string? SpeakerIp = null,
    int? SpeakerPort = 80,
    string? SpeakerProtocol = "GenericHttp",
    string? SpeakerEndpointTemplate = null
);

public record CreateRoomDto(
    Guid BranchId,
    string RoomNumber,
    int Capacity,
    string? Floor,
    string? SpeakerIp = null,
    int? SpeakerPort = 80,
    string? SpeakerProtocol = "GenericHttp",
    string? SpeakerEndpointTemplate = null
);

public record UpdateRoomDto(
    string RoomNumber,
    int Capacity,
    string? Floor,
    bool IsActive,
    string? SpeakerIp = null,
    int? SpeakerPort = 80,
    string? SpeakerProtocol = "GenericHttp",
    string? SpeakerEndpointTemplate = null
);

public record RefreshTokenRequestDto(string Token, string RefreshToken, bool RememberMe = false);

public record RegisterInstituteDto(
    string InstituteName,
    string InstituteCode,
    string AdminFullName,
    string AdminUsername,
    string AdminPassword,
    string Phone,
    string Address,
    string? ProfilePhoto = null
);

public record TenantDto(
    Guid Id,
    string Name,
    string Code,
    string? ContactPhone,
    string? Address,
    string? ProfilePhoto,
    string? WhatsAppPhoneId,
    bool IsActive,
    DateTime CreatedAt,
    int StudentCount,
    int BatchCount,
    bool HasSchoolModule = true,
    bool HasCoachingModule = true,
    bool HasHostelModule = true,
    bool HasLibraryModule = true,
    bool HasTransportModule = true,
    bool HasOrnamentsModule = false,
    string? LicensedModules = null,
    string SubscriptionPlan = "FreeTrial",
    string SubscriptionStatus = "TrialActive",
    DateTime? TrialStartDate = null,
    DateTime? TrialEndDate = null,
    DateTime? PaidUntil = null,
    int MaxStudentsLimit = 50,
    int MaxBranchesLimit = 1,
    string? UpiId = null,
    string? UpiMerchantName = null,
    string? UpiMerchantCode = null,
    bool UpiQrEnabled = true,
    bool UpiAutoVerify = true,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolderName = null,
    string? BankAccountType = null,
    string? BankBranch = null,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null,
    string? Website = null,
    string? AffiliationNumber = null,
    string? EstablishedYear = null,
    string? OfficialSeal = null,
    string? DigitalSignature = null,
    string? OfficialSealsJson = null,
    string? DigitalSignaturesJson = null,
    bool RememberMe = false,
    int IdleTimeoutMinutes = 60,
    bool AllowMultiBranch = false,
    int MaxBiometricDevicesLimit = 1,
    bool AllowCustomerBiometricDeviceManage = false,
    string? PhoneNumber = null,
    string? IdentityTitle = null,
    string? IdentitySubtitle = null
);

public record CreateTenantDto(
    string Name,
    string Code,
    string? ContactPhone,
    string? Address,
    string? ProfilePhoto,
    string? WhatsAppPhoneId,
    string? WhatsAppAccessToken,
    string AdminUsername,
    string AdminPassword,
    string AdminFullName,
    List<CreateBranchDto>? Branches = null,
    bool HasSchoolModule = true,
    bool HasCoachingModule = true,
    bool HasHostelModule = true,
    bool HasLibraryModule = true,
    bool HasTransportModule = true,
    bool HasOrnamentsModule = false,
    string SubscriptionPlan = "FreeTrial",
    int MaxStudentsLimit = 50,
    int MaxBranchesLimit = 1,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null,
    string? Website = null,
    string? AffiliationNumber = null,
    string? EstablishedYear = null,
    string? OfficialSeal = null,
    string? DigitalSignature = null,
    bool AllowMultiBranch = false,
    int MaxBiometricDevicesLimit = 1,
    bool AllowCustomerBiometricDeviceManage = false,
    string? PhoneNumber = null,
    string? IdentityTitle = null,
    string? IdentitySubtitle = null
);

public record RegisterTrialTenantDto(
    string Name,
    string Code,
    string? ContactPhone,
    string? Address,
    string AdminFullName,
    string AdminUsername,
    string AdminPassword,
    bool HasSchoolModule = true,
    bool HasCoachingModule = true,
    bool HasHostelModule = false,
    bool HasLibraryModule = false,
    bool HasTransportModule = false,
    bool HasOrnamentsModule = false,
    bool SeedSampleDemoData = true,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null
);

public record UpdateTenantDto(
    string Name,
    string? ContactPhone,
    string? Address,
    string? ProfilePhoto,
    string? WhatsAppPhoneId,
    string? WhatsAppAccessToken,
    bool? HasSchoolModule = null,
    bool? HasCoachingModule = null,
    bool? HasHostelModule = null,
    bool? HasLibraryModule = null,
    bool? HasTransportModule = null,
    bool? HasOrnamentsModule = null,
    string? SubscriptionPlan = null,
    string? SubscriptionStatus = null,
    DateTime? TrialEndDate = null,
    DateTime? PaidUntil = null,
    int? MaxStudentsLimit = null,
    int? MaxBranchesLimit = null,
    string? UpiId = null,
    string? UpiMerchantName = null,
    string? UpiMerchantCode = null,
    bool? UpiQrEnabled = null,
    bool? UpiAutoVerify = null,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolderName = null,
    string? BankAccountType = null,
    string? BankBranch = null,
    string? Email = null,
    string? City = null,
    string? State = null,
    string? Pincode = null,
    string? Website = null,
    string? AffiliationNumber = null,
    string? EstablishedYear = null,
    string? OfficialSeal = null,
    string? DigitalSignature = null,
    string? OfficialSealsJson = null,
    string? DigitalSignaturesJson = null,
    bool RememberMe = false,
    int IdleTimeoutMinutes = 60,
    bool? AllowMultiBranch = null,
    int? MaxBiometricDevicesLimit = null,
    bool? AllowCustomerBiometricDeviceManage = null
);

public record TenantAssetItemDto(
    string Id,
    string Title,
    string Url,
    bool IsDefault = false,
    string? Name = null,
    string? CreatedAt = null
);

public record UploadTenantAssetDto(
    string AssetType, // "seal" | "signature"
    string ImageData, // base64 string
    string Title,
    string? SignatoryName = null,
    bool SetAsDefault = true
);

public record SetDefaultTenantAssetDto(
    string AssetType, // "seal" | "signature"
    string AssetId
);

public record ExtendSubscriptionDto(
    int? DaysToAdd = null,
    DateTime? NewEndDate = null,
    string? NewPlan = null,
    string? NewStatus = null,
    int? MaxStudentsLimit = null,
    int? MaxBranchesLimit = null,
    bool? AllowMultiBranch = null,
    int? MaxBiometricDevicesLimit = null,
    bool? AllowCustomerBiometricDeviceManage = null
);

public record UpdateTenantModulesDto(
    bool HasSchoolModule,
    bool HasCoachingModule,
    bool HasHostelModule,
    bool HasLibraryModule,
    bool HasTransportModule,
    bool HasOrnamentsModule = false
);

public record SchoolClassDto(
    Guid Id,
    Guid TenantId,
    string Name,
    string? Code,
    int DisplayOrder,
    bool IsActive,
    DateTime CreatedAt,
    Guid? BranchId = null,
    int SectionCount = 0,
    int StudentCount = 0,
    List<SchoolSectionDto>? Sections = null,
    string AcademicScope = "Both"
);

public record CreateSchoolClassDto(
    string Name,
    string? Code,
    int DisplayOrder = 0,
    Guid? BranchId = null,
    string AcademicScope = "Both"
);

public record UpdateSchoolClassDto(
    string Name,
    string? Code,
    int DisplayOrder,
    bool IsActive,
    string AcademicScope = "Both"
);

public record SchoolSectionDto(
    Guid Id,
    Guid TenantId,
    Guid ClassId,
    string? ClassName,
    string Name,
    int MaxCapacity,
    Guid? RoomId,
    string? RoomNumber,
    bool IsActive,
    DateTime CreatedAt,
    Guid? BranchId = null,
    int StudentCount = 0,
    Guid? ClassTeacherId = null,
    string? ClassTeacherName = null,
    string? ClassTeacherEmployeeCode = null,
    string? ClassTeacherPhone = null
);

public record CreateSchoolSectionDto(
    Guid ClassId,
    string Name,
    int MaxCapacity = 45,
    Guid? RoomId = null,
    Guid? BranchId = null,
    Guid? ClassTeacherId = null
);

public record UpdateSchoolSectionDto(
    string Name,
    int MaxCapacity,
    Guid? RoomId,
    bool IsActive,
    Guid? ClassTeacherId = null
);

public record QuickAssignClassTeacherDto(
    Guid? ClassTeacherId,
    bool ForceReassign = false
);

public record ClassTeacherMatrixItemDto(
    Guid SectionId,
    string SectionName,
    Guid ClassId,
    string ClassName,
    int MaxCapacity,
    int StudentCount,
    Guid? ClassTeacherId,
    string? ClassTeacherName,
    string? ClassTeacherEmployeeCode,
    string? ClassTeacherPhone,
    bool IsActive,
    List<string>? AssignedSubjects = null,
    int TotalPeriodsCount = 0
);

public record SectionPeriodRoutineDto(
    Guid Id,
    Guid SectionId,
    string SectionName,
    Guid ClassId,
    string ClassName,
    Guid TeacherId,
    string TeacherName,
    string TeacherEmployeeCode,
    string? TeacherPhone,
    string Subject,
    string? DaysOfWeek,
    string? TimeSlot,
    bool IsClassTeacher,
    DateTime AssignedAt
);

public record CreateSectionPeriodRequestDto(
    Guid TeacherId,
    string Subject,
    string? DaysOfWeek,
    string? TimeSlot,
    bool AllowClashOverride = false,
    Guid? ReplaceExistingAssignmentId = null
);

public record SchoolPeriodSlotDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Name,
    string StartTime,
    string EndTime,
    string TimeSlot,
    bool IsBreak,
    int DisplayOrder,
    bool IsActive,
    DateTime CreatedAt,
    string? SlotType = "Teaching"
);

public record SmartBellSettingDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    bool IsEnabled,
    int PreBellWarningMinutes,
    bool VoiceAnnouncementEnabled,
    string VoiceLanguage,
    string BellType,
    int BellDurationSeconds,
    int LunchBellDurationSeconds,
    int DismissalBellDurationSeconds,
    int Volume,
    string BroadcastMode,
    bool SilentOnHolidays,
    string WarningTemplateHi,
    string WarningTemplateEn,
    string PeriodOverTemplateHi,
    string PeriodOverTemplateEn,
    bool IsAssemblyEnabled,
    string AssemblyStartTime,
    int AssemblyDurationMinutes,
    int AssemblyWarningLeadMinutes,
    string AssemblyDaysOfWeek,
    string AssemblyWarningTemplateHi,
    string AssemblyWarningTemplateEn,
    string AssemblyDismissalTemplateHi,
    string AssemblyDismissalTemplateEn,
    bool EmergencySirenEnabled,
    bool IsPhysicalRelayEnabled,
    string? PhysicalRelayWebhookUrl,
    int PhysicalRelayPulseSeconds,
    string DivisionScope,
    DateTime UpdatedAt
);

public record SaveSmartBellSettingDto(
    Guid? BranchId,
    bool IsEnabled,
    int PreBellWarningMinutes,
    bool VoiceAnnouncementEnabled,
    string VoiceLanguage,
    string BellType,
    int BellDurationSeconds,
    int LunchBellDurationSeconds,
    int DismissalBellDurationSeconds,
    int Volume,
    string BroadcastMode,
    bool SilentOnHolidays,
    string WarningTemplateHi,
    string WarningTemplateEn,
    string PeriodOverTemplateHi,
    string PeriodOverTemplateEn,
    bool IsAssemblyEnabled,
    string AssemblyStartTime,
    int AssemblyDurationMinutes,
    int AssemblyWarningLeadMinutes,
    string AssemblyDaysOfWeek,
    string AssemblyWarningTemplateHi,
    string AssemblyWarningTemplateEn,
    string AssemblyDismissalTemplateHi,
    string AssemblyDismissalTemplateEn,
    bool EmergencySirenEnabled,
    bool IsPhysicalRelayEnabled,
    string? PhysicalRelayWebhookUrl,
    int PhysicalRelayPulseSeconds,
    string DivisionScope
);

public record CreateSchoolPeriodSlotDto(
    Guid? BranchId,
    string Name,
    string StartTime,
    string EndTime,
    string? TimeSlot,
    bool IsBreak,
    int DisplayOrder,
    bool IsActive = true,
    string? SlotType = "Teaching"
);

public record BulkSaveSchoolPeriodSlotsDto(
    Guid? BranchId,
    List<CreateSchoolPeriodSlotDto> Slots
);

public record GeneratePeriodSlotsRequestDto(
    Guid? BranchId,
    string SchoolStartTime,
    int PeriodDurationMinutes,
    int TotalPeriods,
    int? BreakAfterPeriod = 4,
    int? BreakDurationMinutes = 30,
    int? ActivityAfterPeriod = null,
    int? ActivityDurationMinutes = null,
    string? ActivityName = null,
    string? ActivityType = null
);

public record SchoolActivityTypeDto(
    Guid Id,
    Guid? BranchId,
    string Name,
    string? DisplayNameHi,
    string? Icon,
    string? ColorHex,
    int DisplayOrder,
    bool IsActive
);

public record CreateSchoolActivityTypeDto(
    Guid? BranchId,
    string Name,
    string? DisplayNameHi,
    string? Icon = "local_activity",
    string? ColorHex = "#7e22ce",
    int DisplayOrder = 1,
    bool IsActive = true
);

public record EnrollSchoolStudentInCoachingDto(
    Guid StudentId,
    Guid BatchId,
    string? CoachingRollNumber,
    decimal? CustomMonthlyFee = null,
    DateTime? CoachingJoiningDate = null
);

public record StudentDto(
    Guid Id,
    Guid? BatchId,
    string? BatchName,
    string RollNumber,
    string StudentName,
    string ParentName,
    string ParentWhatsAppPhone,
    bool IsActive,
    DateTime JoiningDate,
    string? Address,
    string? ProfilePhoto,
    Guid? BranchId = null,
    string? BranchName = null,
    Guid? ClassId = null,
    string? ClassName = null,
    Guid? SectionId = null,
    string? SectionName = null,
    string? AdmissionNumber = null,
    string? SchoolRollNumber = null,
    string? CoachingRollNumber = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = true,
    string? MotherName = null,
    string? Gender = null,
    DateTime? DateOfBirth = null,
    string? BloodGroup = null,
    bool IsHostelStudent = false,
    Guid? HostelBedId = null,
    string? HostelName = null,
    string? RoomNumber = null,
    string? BedCode = null,
    Guid? HostelId = null,
    DateTime? LeavingDate = null,
    string? LeavingReason = null,
    string? TCNumber = null,
    bool IsLibraryMember = false,
    string? LibraryCardNumber = null,
    string? LibraryMembershipType = null,
    int MaxLibraryBooks = 2,
    decimal MonthlyLibraryFee = 0,
    // Transport
    bool IsTransportStudent = false,
    Guid? TransportAllocationId = null,
    string? TransportRouteName = null,
    string? TransportStopName = null,
    string? TransportVehicleNumber = null,
    decimal MonthlyTransportFare = 0,
    // School Class Teacher
    Guid? ClassTeacherId = null,
    string? ClassTeacherName = null,
    string? ClassTeacherPhone = null,
    // Compliance & Standard Identifiers
    string? AadhaarNumber = null,
    string? PenNumber = null,
    string? ApaarId = null,
    string? Category = null,
    string? Religion = null,
    string? EmergencyContactName = null,
    string? EmergencyContactPhone = null,
    string? PreviousSchoolName = null,
    string? PreviousBoard = null,
    DateTime? CoachingJoiningDate = null,
    // Portal Login Status
    Guid? UserId = null,
    string? StudentUsername = null,
    bool HasStudentAccount = false,
    Guid? ParentUserId = null,
    string? ParentUsername = null,
    bool HasParentAccount = false,
    bool HasAdmissionKit = false,
    string? KitStatus = null,
    // Additional Transport Details
    Guid? TransportRouteId = null,
    Guid? TransportRouteStopId = null,
    string? TransportPickupDropType = null,
    // Dynamic Multi-Tenant Custom Fields (JSON dictionary)
    string? CustomFieldsJson = null,
    DateTime? CreatedAt = null,
    decimal PendingFeeDues = 0,
    string? Country = null,
    string? State = null,
    string? District = null,
    string? Block = null,
    string? CityOrVillage = null,
    string? PinCode = null,
    string? HouseStreet = null,
    List<StudentDirectorySiblingDto>? Siblings = null,
    bool IsSuspended = false,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null,
    string? SuspensionReason = null,
    string? SuspensionRemarks = null,
    bool PauseFeesDuringSuspension = false,
    bool HasFeeInvoices = false
);

public record SuspendStudentDto(
    DateTime SuspendedFromDate,
    DateTime? SuspendedUntilDate,
    string SuspensionReason,
    string? SuspensionRemarks = null,
    bool PauseFeesDuringSuspension = false
);

public record ResumeStudentDto(
    string? Remarks = null
);

public record BulkTransportSiblingDto(
    Guid StudentId,
    string StudentName,
    string? ClassName,
    string? SectionName,
    string? RollNumber,
    bool IsTransportMapped,
    Guid? RouteId,
    Guid? StopId,
    string? StopName,
    string? PickupDropType,
    decimal MonthlyFare
);

public record BulkTransportRosterItemDto(
    Guid StudentId,
    string RollNumber,
    string? AdmissionNumber,
    string StudentName,
    string ParentName,
    string ParentWhatsAppPhone,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    bool IsTransportStudent,
    Guid? TransportAllocationId,
    Guid? RouteId,
    string? RouteCode,
    string? RouteName,
    Guid? StopId,
    string? StopName,
    string PickupDropType,
    decimal MonthlyFare,
    decimal StopDefaultFare,
    List<BulkTransportSiblingDto>? Siblings = null
);

public record BulkTransportSaveItemDto(
    Guid StudentId,
    bool EnableTransport,
    Guid? RouteId,
    Guid? StopId,
    string? PickupDropType,
    decimal MonthlyFare
);

public record BulkTransportSaveRequestDto(
    List<BulkTransportSaveItemDto> Items
);

public record BulkDojSiblingDto(
    Guid StudentId,
    string StudentName,
    string? ClassName,
    string? SectionName,
    string? RollNumber,
    DateTime JoiningDate,
    string? AdmissionNumber
);

public record BulkDojRosterItemDto(
    Guid StudentId,
    string RollNumber,
    string? AdmissionNumber,
    string StudentName,
    string ParentName,
    string ParentWhatsAppPhone,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    DateTime JoiningDate,
    int ActiveInvoicesCount,
    DateTime? EarliestInvoiceDate,
    List<BulkDojSiblingDto>? Siblings = null
);

public record BulkDojUpdateItemDto(
    Guid StudentId,
    DateTime NewJoiningDate,
    string? NewAdmissionNumber = null
);

public record BulkDojUpdateRequestDto(
    List<BulkDojUpdateItemDto> Items,
    bool AutoSyncSrYear = true
);

public record StudentDirectorySiblingDto(
    Guid StudentId,
    string StudentName,
    string? ClassName,
    string? SectionName,
    string? RollNumber,
    string? ParentPhone
);

public record StudentLeavingClearanceDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    bool IsActive,
    decimal PendingFees,
    int PendingInvoicesCount,
    bool HasHostelBed,
    Guid? HostelBedId,
    Guid? HostelAllocationId,
    string? HostelName,
    string? RoomNumber,
    string? BedCode,
    int IssuedLibraryBooksCount,
    decimal PendingLibraryFines,
    string? ExistingTCNumber,
    DateTime? ExistingLeavingDate,
    string? ExistingLeavingReason,
    // Transport clearance
    bool IsTransportStudent = false,
    Guid? TransportAllocationId = null,
    string? TransportRouteName = null,
    string? TransportStopName = null
);

public record MarkStudentLeftDto(
    DateTime LeavingDate,
    string LeavingReason, // e.g., "TC Issued", "School Transfer", "Course Completed", "Dropped Out", "Rusticated", "Other"
    string? Remarks,
    bool VacateHostelBed = true,
    bool ReleaseTransportSeat = true,
    string? CustomTCNumber = null
);

public record MarkStudentLeftResultDto(
    bool Success,
    string Message,
    string TCNumber,
    DateTime LeavingDate,
    string LeavingReason,
    decimal PendingFeesRemaining,
    bool HostelVacated,
    bool TransportReleased = false
);

public record ReAdmitStudentDto(
    DateTime ReAdmissionDate,
    string? Remarks = null,
    Guid? ClassId = null,
    Guid? SectionId = null,
    Guid? BatchId = null,
    string? NewRollNumber = null,
    decimal ReAdmissionFee = 0,
    bool ResetTC = true
);


public record CreateStudentDto(
    Guid? BatchId,
    string? RollNumber,
    string StudentName,
    string ParentName,
    string ParentWhatsAppPhone,
    string? Address,
    string? ProfilePhoto,
    Guid? BranchId = null,
    Guid? ClassId = null,
    Guid? SectionId = null,
    string? AdmissionNumber = null,
    string? SchoolRollNumber = null,
    string? CoachingRollNumber = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = true,
    string? MotherName = null,
    string? Gender = null,
    DateTime? DateOfBirth = null,
    string? BloodGroup = null,
    bool IsHostelStudent = false,
    Guid? HostelBedId = null,
    bool IsLibraryMember = false,
    string? LibraryCardNumber = null,
    string? LibraryMembershipType = null,
    int MaxLibraryBooks = 2,
    decimal MonthlyLibraryFee = 0,
    bool IsTransportStudent = false,
    Guid? TransportAllocationId = null,
    Guid? TransportRouteId = null,
    Guid? TransportRouteStopId = null,
    string? TransportPickupDropType = null,
    decimal MonthlyTransportFare = 0,
    // Compliance & Standard Identifiers
    string? AadhaarNumber = null,
    string? PenNumber = null,
    string? ApaarId = null,
    string? Category = null,
    string? Religion = null,
    string? EmergencyContactName = null,
    string? EmergencyContactPhone = null,
    string? PreviousSchoolName = null,
    string? PreviousBoard = null,
    DateTime? JoiningDate = null,
    // Inventory Admission Kit Issuance
    bool IsIssueAdmissionKit = false,
    List<CreateStudentKitItemDto>? AdmissionKitItems = null,
    string? KitPaymentStatus = null,
    string? KitPaymentMode = null,
    // Sibling & Family Linkage on Admission
    Guid? LinkedSiblingStudentId = null,
    string? SiblingRelationship = null,
    decimal? SiblingDiscountPercent = null,
    string? SiblingDiscountNotes = null,
    DateTime? CoachingJoiningDate = null,
    string? CustomFieldsJson = null,
    string? Country = null,
    string? State = null,
    string? District = null,
    string? Block = null,
    string? CityOrVillage = null,
    string? PinCode = null,
    string? HouseStreet = null,
    AdmissionOfferSelectionDto? AdmissionOffer = null
);

public record CreateStudentKitItemDto(
    Guid ItemId,
    decimal Quantity,
    decimal UnitPrice
);

public record StudentAttendanceDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string RollNumber,
    DateTime AttendanceDate,
    string Status,
    string? Remarks,
    string CaptureSource,
    DateTime? CapturedAt = null,
    string? CheckInTime = null,
    string? CheckOutTime = null
);

public record StudentAttendanceSummaryDto(
    int PresentDays,
    int AbsentDays,
    int LateDays,
    int HalfDays,
    int HolidayDays,
    int TotalWorkingDays,
    decimal AttendancePercentage,
    int ElapsedWorkingDays = 0
);

public record MarkStudentAttendanceDto(
    DateTime AttendanceDate,
    string Status,
    string? Remarks,
    string? CheckInTime = null,
    string? CheckOutTime = null,
    string? Stream = null,
    DateTime? Date = null
);

public record BulkStudentMultiDatesAttendanceDto(
    List<DateTime> AttendanceDates,
    string Status,
    string? Remarks,
    string? CheckInTime = null,
    string? CheckOutTime = null,
    string? Stream = null
);

public record StudentMonthlyRegisterDayItem(
    DateTime Date,
    bool IsPresent,
    string? CheckInTime = null,
    string? CheckOutTime = null,
    string? Remarks = null
);

public record SaveStudentMonthlyRegisterDto(
    int Month,
    int Year,
    string? DefaultCheckInTime,
    string? DefaultCheckOutTime,
    List<StudentMonthlyRegisterDayItem> Days,
    string? Stream = null
);

public record BatchStudentAttendanceItemDto(
    Guid StudentId,
    string Status,
    string? Remarks,
    string? CheckInTime = null,
    string? CheckOutTime = null
);

public record BulkBatchAttendanceDto(
    Guid BatchId,
    DateTime AttendanceDate,
    bool SendWhatsAppAlerts,
    List<BatchStudentAttendanceItemDto> Items
)
{
    public DateTime? Date { get; init; }
}

public record BulkBatchMultiDatesAttendanceDto(
    Guid BatchId,
    List<DateTime> AttendanceDates,
    List<BatchStudentAttendanceItemDto> Items,
    bool SendWhatsAppAlerts = false
);

public record BatchAttendanceStudentRowDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? ProfilePhoto,
    string? ParentWhatsAppPhone,
    string Status,
    string? Remarks,
    Guid? AttendanceId,
    DateTime? CapturedAt = null,
    string? CaptureSource = null,
    string? CheckInTime = null,
    string? CheckOutTime = null,
    string? CoachingRollNumber = null,
    string? AdmissionNumber = null,
    bool HasPendingRegularization = false,
    string? PendingRegularizationReason = null,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null
);

public record BulkSchoolAttendanceDto(
    Guid ClassId,
    Guid? SectionId,
    DateTime AttendanceDate,
    bool SendWhatsAppAlerts,
    List<BatchStudentAttendanceItemDto> Items,
    DateTime? Date = null
);

public record MonthlyBulkSchoolAttendanceDto(
    Guid ClassId,
    Guid? SectionId,
    int Year,
    int Month,
    string Mode = "FillMissingOnly", // "FillMissingOnly" or "Overwrite"
    string Status = "Present",
    string? Remarks = "Monthly Bulk Roll Call",
    string? CheckInTime = "08:00",
    string? CheckOutTime = "14:00",
    bool ExcludeSundays = true,
    bool ExcludeHolidays = true
);

public record MonthlyAttendancePreviewDayDto(
    int DayNumber,
    string DateStr,
    string DayOfWeek,
    bool IsSunday,
    bool IsHoliday,
    string? HolidayName,
    bool IsFuture,
    bool IsPastOrToday,
    bool IsWorkingDay,
    int ExistingCount
);

public record MonthlyAttendancePreviewDto(
    int Year,
    int Month,
    string MonthName,
    int TotalDaysInMonth,
    int SundaysCount,
    int HolidaysCount,
    int WorkingDaysCount,
    int FutureDaysCount,
    int TotalStudents,
    int ExpectedRecords,
    int ExistingRecordsCount,
    List<MonthlyAttendancePreviewDayDto> Days
);

public record SchoolAttendanceStudentRowDto(
    Guid StudentId,
    string StudentName,
    string? SchoolRollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? ProfilePhoto,
    string? ParentWhatsAppPhone,
    string Status,
    string? Remarks,
    Guid? AttendanceId,
    DateTime? CapturedAt = null,
    string? CaptureSource = null,
    string? CheckInTime = null,
    string? CheckOutTime = null,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null
);

public record AttendanceReportRowDto(
    Guid PersonId,
    string PersonName,
    string Code,
    string GroupName,
    int PresentDays,
    int AbsentDays,
    int LateDays,
    int HalfDays,
    int HolidayDays,
    int TotalWorkingDays,
    decimal AttendancePercentage,
    string? DailyStatuses = null,
    string? SchoolClass = null,
    string? CoachingBatch = null,
    string? SchoolRoll = null,
    string? CoachingRoll = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false,
    int ElapsedWorkingDays = 0,
    string? JoiningDate = null,
    string? PhotoUrl = null,
    int UnmarkedDays = 0,
    string? BiometricUserId = null
);


public record AttendanceReportDto(
    string ReportType,
    int Month,
    int Year,
    int TotalPeople,
    int TotalPresentDays,
    int TotalAbsentDays,
    int TotalLateDays,
    int TotalHalfDays,
    int TotalHolidayDays,
    List<AttendanceReportRowDto> Rows,
    bool IsDualEnrolled = false,
    string? DefaultStream = null,
    int TotalWorkingDaysInMonth = 0,
    int ElapsedWorkingDaysInMonth = 0,
    int TotalCount = 0,
    int Page = 1,
    int PageSize = 10,
    int TotalUnmarkedDays = 0
);

public record BatchDto(
    Guid Id,
    string Name,
    string Subject,
    string AcademicYear,
    decimal StandardMonthlyFee,
    int StudentCount,
    Guid? BranchId = null,
    string? BranchName = null,
    Guid? RoomId = null,
    string? RoomNumber = null,
    string Category = "Coaching",
    Guid? ClassId = null,
    Guid? SectionId = null,
    string? SectionName = null,
    string? ClassName = null,
    Guid? MentorTeacherId = null,
    string? MentorTeacherName = null,
    string? MentorTeacherPhone = null,
    string? Shift = null,
    string? StartTime = null,
    string? EndTime = null
);

public record CreateBatchDto(
    string Name,
    string Subject,
    string AcademicYear,
    decimal StandardMonthlyFee,
    Guid? BranchId = null,
    Guid? RoomId = null,
    Guid? ClassId = null,
    Guid? MentorTeacherId = null,
    string? Shift = null,
    string? StartTime = null,
    string? EndTime = null
);

public record UpdateBatchTimingDto(
    Guid BatchId,
    string? Shift = null,
    string? StartTime = null,
    string? EndTime = null
);

public record AssignBatchMentorDto(
    Guid? MentorTeacherId
);

public record FeeInvoiceDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string ParentWhatsAppPhone,
    string InvoiceNumber,
    string Title,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    DateTime DueDate,
    string Status,
    string? ClassName = null,
    string? ProfilePhoto = null,
    bool AlreadyRemindedToday = false,
    DateTime? LastRemindedAt = null,
    string? LastReminderType = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false,
    string? ScopeTag = null,
    Guid? ClassId = null,
    Guid? SectionId = null,
    Guid? BatchId = null,
    bool IsSuspended = false,
    string? ParentName = null,
    int UnpaidInvoicesCount = 1
);

public record BulkFeeReminderApiRequestDto(
    List<Guid> StudentIds,
    string? VoiceGender = "Female",
    bool IncludeVoiceNote = true
);

public record BulkFeeReminderApiResultDto(
    int RequestedCount,
    int SentCount,
    int SkippedAlreadySentCount,
    int SkippedInvalidPhoneCount,
    int FailedCount,
    bool WabaConfigured,
    string Message,
    List<Guid> SentStudentIds
);

public record LogReminderDispatchedDto(
    Guid StudentId,
    string? StudentName,
    string? RecipientPhone,
    string? ReminderType,
    Guid? InvoiceId
);

public record CreateInvoiceDto(
    Guid StudentId,
    string Title,
    decimal TotalAmount,
    DateTime DueDate
);

public record CollectFeeDto(
    Guid InvoiceId,
    decimal AmountPaid,
    PaymentMode Mode,
    string TransactionRef,
    string Remarks,
    bool SendWhatsAppReceipt
);

public record FeeReceiptLineItemDto(
    int ItemIndex,
    string Particulars,
    string? SubTitle,
    string? Reference,
    decimal Amount
);

public record FeeReceiptArrearDto(
    string Period,
    string InvoiceNumber,
    string Title,
    decimal DueAmount
);

public record SiblingReceiptSummaryDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? Relationship,
    decimal DiscountPercent,
    decimal AmountPaid,
    decimal RemainingDue,
    List<FeeReceiptLineItemDto> Items
);

public record FeePaymentReceiptDto(
    Guid PaymentId,
    string ReceiptNumber,
    string StudentName,
    string RollNumber,
    string BatchName,
    string ParentName,
    string ParentPhone,
    string InvoiceNumber,
    decimal AmountPaid,
    decimal RemainingDue,
    DateTime PaymentDate,
    PaymentMode Mode,
    string? TransactionRef,
    string? Remarks,
    decimal TuitionAmountPaid = 0,
    decimal LibraryFineAmountPaid = 0,
    string? LibraryFineParticulars = null,
    decimal PendingLibraryFine = 0,
    List<FeeReceiptLineItemDto>? Items = null,
    string? HostelInfo = null,
    string? BranchName = null,
    string? ClassName = null,
    string? SectionName = null,
    string? InstituteName = null,
    string? InstituteLogoUrl = null,
    string? InstituteContactPhone = null,
    string? InstituteAddress = null,
    Guid? StudentId = null,
    Guid? InvoiceId = null,
    string? AcademicSession = null,
    List<FeeReceiptArrearDto>? PendingArrears = null,
    decimal TotalDemandBeforePayment = 0,
    string? FeePeriod = null,
    string? OfficialSealUrl = null,
    string? DigitalSignatureUrl = null,
    decimal AdvanceDepositAmount = 0,
    decimal AdvanceAdjustedAmount = 0,
    string? AdvanceAdjustedFromReceipt = null,
    decimal StudentAdvanceBalance = 0,
    string? FooterNoteEnglish = null,
    string? FooterNoteHindi = null,
    DateTime? AdmissionDate = null,
    string? AdmissionNumber = null,
    bool IsFamilyReceipt = false,
    List<SiblingReceiptSummaryDto>? SiblingBreakdowns = null,
    string? PayeeUpiId = null,
    string? PayeeMerchantName = null,
    bool IsStudentSuspended = false,
    string? SplitModeSummary = null
);

public record StudentPendingFineItemDto(
    Guid CirculationId,
    string AccessionNumber,
    string BookTitle,
    int OverdueDays,
    decimal FineAmount,
    DateTime DueDate,
    DateTime? ReturnDate
);

public record StudentLibraryDuesDto(
    Guid StudentId,
    decimal PendingFineAmount,
    int PendingFinesCount,
    List<StudentPendingFineItemDto> PendingFines,
    int ActiveOverdueBooksCount
);

public record ReversePaymentDto(
    string? Reason = null,
    string? ReversalType = "ClericalCorrection",
    string? RefundMode = "Cash",
    string? RefundRecipient = null,
    string? RefundReference = null
);

public record ReversePaymentResponseDto(
    string Message,
    string InvoiceNumber,
    decimal NewPaidAmount,
    decimal NewDueAmount,
    string NewInvoiceStatus
);

public record FeeDueSlipItemDto(
    Guid InvoiceId,
    string InvoiceNumber,
    string Title,
    DateTime DueDate,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    List<FeeInvoiceItemDto>? Breakdown = null,
    decimal AdvanceAdjustedAmount = 0,
    string? AdvanceAdjustedFromReceipt = null,
    decimal ConcessionAmount = 0,
    string? ConcessionReason = null
);

public record FeeDueSlipDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string BatchName,
    string ParentName,
    string ParentPhone,
    decimal TotalOutstandingDue,
    DateTime GeneratedDate,
    List<FeeDueSlipItemDto> DueItems,
    decimal PendingLibraryFine = 0,
    int ActiveOverdueBooksCount = 0,
    string? HostelInfo = null,
    string? BranchName = null,
    decimal StudentAdvanceBalance = 0,
    string? FooterNoteEnglish = null,
    string? FooterNoteHindi = null,
    DateTime? AdmissionDate = null,
    string? AdmissionNumber = null,
    string? ClassName = null,
    string? SectionName = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false
);

// ─── Student Dropout & Retention Early Warning DTOs ───
public record StudentDropoutRiskItemDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    string? PhotoUrl,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid? BranchId,
    string? BranchName,
    string? ParentName,
    string? ParentPhone,
    bool IsSchoolStudent,
    bool IsCoachingStudent,
    int RiskScore, // 0 - 100
    string RiskLevel, // Critical, Moderate, Safe
    decimal AttendancePercentage,
    int ConsecutiveAbsentDays,
    decimal OverdueFeeAmount,
    int OverdueFeeDays,
    decimal? LatestTestPercentage,
    string PrimaryRiskFactor,
    string RecommendedAction,
    string GeneratedOutreachMessageHindi,
    string GeneratedOutreachMessageEnglish,
    int PreviousInterventionsCount,
    DateTime? LastInterventionDate,
    string? LastInterventionOutcome
);

public record StudentDropoutRiskSummaryKpiDto(
    int TotalStudentsMonitored,
    int CriticalRiskCount,
    int ModerateRiskCount,
    int SafeCount,
    decimal PotentialFeeAtRisk,
    int InterventionsCompletedCount,
    int StudentsRetainedCount
);

public record StudentRetentionInterventionDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    DateTime InterventionDate,
    string InterventionType,
    string CounselorName,
    string? ParentFeedback,
    string ReasonForRisk,
    string OutcomeStatus,
    DateTime? NextFollowUpDate,
    string? ActionNotes,
    string CreatedBy,
    DateTime CreatedAt
);

public record RecordRetentionInterventionRequestDto(
    Guid StudentId,
    string InterventionType = "ParentCounseling",
    string CounselorName = "",
    string? ParentFeedback = null,
    string ReasonForRisk = "Other",
    string OutcomeStatus = "UnderMonitoring",
    DateTime? NextFollowUpDate = null,
    string? ActionNotes = null
);

public record RetentionWhatsAppOutreachRequestDto(
    Guid StudentId,
    string RecipientPhone,
    string MessageText
);

public record TestDto(
    Guid Id,
    Guid? BatchId,
    string? BatchName,
    string Title,
    string Subject,
    decimal MaxMarks,
    DateTime TestDate,
    int TotalStudentsEvaluated,
    Guid? ClassId = null,
    string? ClassName = null,
    Guid? SectionId = null,
    string? SectionName = null,
    Guid? EvaluatorTeacherId = null,
    string? EvaluatorTeacherName = null,
    string? EvaluatorTeacherPhone = null,
    string EvaluationStatus = "Scheduled",
    DateTime? EvaluationDueDate = null,
    int? TotalCopiesIssued = null,
    DateTime? CopiesSubmittedDate = null,
    bool IsMarksLocked = false,
    DateTime? MarksLockedAt = null,
    string? MarksLockedBy = null,
    string? EvaluationRemarks = null
);

public record UpdateTestEvaluationWorkflowDto(
    Guid? EvaluatorTeacherId,
    string EvaluationStatus,
    DateTime? EvaluationDueDate,
    int? TotalCopiesIssued,
    DateTime? CopiesSubmittedDate,
    string? EvaluationRemarks
);

public record ApproveAndLockTestMarksDto(
    string? Remarks
);

public record RejectTestMarksDto(
    string Reason
);

public record TestAwardSheetItemDto(
    Guid StudentId,
    string RollNumber,
    string StudentName,
    string? BatchName
);

public record TestAwardSheetDto(
    Guid TestId,
    string TestTitle,
    string Subject,
    decimal MaxMarks,
    DateTime TestDate,
    string BatchName,
    string EvaluatorTeacherName,
    string EvaluatorTeacherPhone,
    DateTime? EvaluationDueDate,
    int TotalCopiesIssued,
    List<TestAwardSheetItemDto> Students
);

public record CreateTestDto(
    Guid? BatchId,
    string Title,
    string Subject,
    decimal MaxMarks,
    DateTime TestDate,
    Guid? ClassId = null,
    Guid? SectionId = null,
    string? ExamType = "Annual Exam",
    string? AcademicYear = null,
    decimal PassingMarks = 33
);

public record StudentMarksEntryItem(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    decimal MarksObtained,
    bool IsAbsent,
    string Remarks,
    string ClassName = "",
    string SectionName = "",
    string BatchName = "",
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false,
    string EnrollmentType = "",
    bool IsSuspended = false,
    string? SuspensionReason = null
);

public record BulkSaveMarksDto(
    Guid TestId,
    List<StudentMarksEntryItem> MarksList,
    bool NotifyParentsViaWhatsApp
);

public record TestReportCardDto(
    Guid TestId,
    string TestTitle,
    string Subject,
    decimal MaxMarks,
    List<StudentRankItem> Rankings,
    string BatchName = "",
    string BranchName = "",
    DateTime? TestDate = null
);

public record StudentRankItem(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    decimal MarksObtained,
    decimal Percentage,
    int Rank,
    bool IsAbsent,
    string Remarks,
    string ParentWhatsAppPhone = "",
    string ParentName = "",
    string ClassName = "",
    string SectionName = "",
    string BatchName = "",
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false,
    string EnrollmentType = "",
    string SchoolRollNumber = "",
    string CoachingRollNumber = "",
    bool IsSuspended = false,
    string? SuspensionReason = null
);

public record ExamAdmitCardDto(
    Guid TestId,
    string ExamTitle,
    string Subject,
    DateTime ExamDate,
    decimal MaxMarks,
    string BatchName,
    string BranchName,
    List<StudentAdmitCardItemDto> Students,
    string AdmitCardFeePolicy = "StrictBlock",
    decimal AdmitCardMaxAllowedDue = 0m,
    bool IncludeFutureInvoicesInAdmitCardDue = false
);

public record StudentAdmitCardItemDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string BatchName,
    string ParentName,
    string ParentWhatsAppPhone,
    string? PhotoUrl,
    decimal OutstandingDue,
    bool IsFeeCleared,
    string ExamRollNumber,
    string CenterName,
    string ReportingTime,
    string ExamDuration,
    string? HallName = null,
    string? SeatNumber = null,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    bool HasFeeOverride = false,
    DateTime? FeeOverrideUntilDate = null,
    string? FeeOverrideRemarks = null
);

public record GrantExamFeeOverrideDto(
    DateTime? UntilDate = null,
    string? Remarks = null
);

public record MonthlyRevenueTrendItemDto(
    string MonthName,
    int Year,
    int Month,
    decimal BilledAmount,
    decimal CollectedAmount
);

public record BatchDistributionItemDto(
    Guid BatchId,
    string BatchName,
    int StudentCount,
    decimal MonthlyFeeRate,
    decimal TotalMonthlyRevenuePotential
);

public record FeeCollectionBreakdownDto(
    decimal TotalBilled,
    decimal TotalPaid,
    decimal TotalPending,
    decimal RecoveryPercentage
);

public record TodayAttendanceSummaryDto(
    int TotalMarked,
    int PresentCount,
    int AbsentCount,
    int LateCount,
    int HalfDayCount,
    decimal AttendancePercentage,
    string? LastMarkedTime,
    string? LastBatchName
);

public record DashboardSummaryDto(
    int TotalStudents,
    int ActiveBatches,
    decimal TotalFeeCollectedThisMonth,
    decimal PendingFeesTotal,
    int TotalTestsConducted,
    int WhatsAppMessagesSent,
    List<FeeInvoiceDto> OverdueInvoices,
    List<TestDto> RecentTests,
    List<MonthlyRevenueTrendItemDto> RevenueTrends,
    List<BatchDistributionItemDto> BatchDistributions,
    FeeCollectionBreakdownDto FeeBreakdown,
    TodayAttendanceSummaryDto? TodayAttendance = null
);

public record MenuItemDto(
    Guid Id,
    string Title,
    string? RouteUrl,
    string? Icon,
    Guid? ParentId,
    int SortOrder,
    string Module,
    bool IsActive,
    List<MenuItemDto> Children,
    bool CanView = true,
    bool CanCreate = false,
    bool CanEdit = false,
    bool CanDelete = false
);

public record RoutePermissionDto(
    string RouteUrl,
    bool CanView,
    bool CanCreate,
    bool CanEdit,
    bool CanDelete
);

public record RolePermissionDto(
    Guid Id,
    Guid RoleId,
    Guid MenuItemId,
    string MenuTitle,
    string? RouteUrl,
    string? Icon,
    string Module,
    bool CanView,
    bool CanCreate,
    bool CanEdit,
    bool CanDelete
);

public record UserPermissionSummaryDto(
    bool CanView,
    bool CanCreate,
    bool CanEdit,
    bool CanDelete
);

public record SaveRolePermissionsDto(
    Guid RoleId,
    List<RolePermissionDto> Permissions
);

public record RoleDto(
    Guid Id,
    string Name,
    string? Description,
    bool IsActive,
    int UserCount,
    List<RolePermissionDto> Permissions
);

public record CreateRoleDto(
    string Name,
    string? Description,
    bool IsActive,
    List<RolePermissionDto>? Permissions,
    Guid? TenantId = null
);

public record UserDto(
    Guid Id,
    string Username,
    string FullName,
    string? Email,
    string? PhoneNumber,
    string RoleName,
    Guid? RoleId,
    bool IsActive,
    DateTime CreatedAt,
    Guid? BranchId = null,
    string? BranchName = null,
    string? ProfilePhoto = null,
    string? IdentityTitle = null,
    string? IdentitySubtitle = null
);

public record CreateUserDto(
    string Username,
    string? Password,
    string FullName,
    string? Email,
    string? PhoneNumber,
    Guid RoleId,
    bool IsActive,
    Guid? BranchId = null,
    string? ProfilePhoto = null
);

public record BatchPagedQueryDto(
    int PageNumber = 1,
    int PageSize = 10,
    string? SearchTerm = null,
    string? SortBy = "Name",
    bool SortDescending = false
);

public record SubjectDto(
    Guid Id,
    string Name,
    string? Code,
    string? Description,
    bool IsActive,
    DateTime CreatedAt
);

public record CreateSubjectDto(
    string Name,
    string? Code,
    string? Description,
    bool IsActive = true
);

public record ClassSubjectDto(
    Guid Id,
    Guid ClassId,
    string ClassName,
    Guid SubjectId,
    string SubjectName,
    string? SubjectCode,
    Guid? TeacherId,
    string? TeacherName,
    bool IsCompulsory,
    int TotalMarks,
    int PassingMarks,
    int DisplayOrder,
    DateTime CreatedAt
);

public record AllocateClassSubjectItemDto(
    Guid SubjectId,
    Guid? TeacherId = null,
    bool IsCompulsory = true,
    int TotalMarks = 100,
    int PassingMarks = 33,
    int DisplayOrder = 0
);

public record AllocateClassSubjectsRequestDto(
    Guid ClassId,
    List<AllocateClassSubjectItemDto> Subjects
);

public record ClassSubjectSummaryDto(
    Guid ClassId,
    string ClassName,
    string? ClassCode,
    int DisplayOrder,
    int AssignedSubjectsCount,
    List<string> SubjectNames
);

public record PagedResultDto<T>(
    List<T> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    decimal? SummaryTotalAmount = null,
    decimal? SummaryPaidAmount = null,
    decimal? SummaryDueAmount = null,
    int? SummaryPendingCount = null,
    int? SiblingInvoiceCount = null,
    int? SiblingStudentCount = null,
    int? SiblingFamilyCount = null,
    int? SuspendedInvoiceCount = null,
    int? SuspendedStudentCount = null,
    int? HiddenFutureInvoiceCount = null,
    decimal? HiddenFutureDueAmount = null,
    string? EffectiveCutoffLabel = null,
    int? PriorYearArrearCount = null,
    decimal? PriorYearArrearAmount = null
);

public record SiblingFeeSummaryDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string ClassName,
    string SectionName,
    string BatchName,
    decimal BalanceDue,
    decimal DiscountPercent
);

public record FeeInvoicePagedItemDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string BatchName,
    string ParentWhatsAppPhone,
    string InvoiceNumber,
    string Title,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    DateTime DueDate,
    string Status,
    string? CancellationReason = null,
    DateTime? CancelledAt = null,
    List<FeeInvoiceItemDto>? Items = null,
    string? ClassName = null,
    string? SectionName = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = true,
    string? CurrentClassName = null,
    string? CurrentSectionName = null,
    string? BranchName = null,
    string? ParentName = null,
    DateTime? StudentJoiningDate = null,
    DateTime? CreatedAt = null,
    bool IsPromoted = false,
    decimal SiblingDiscountPercent = 0m,
    bool HasSiblings = false,
    List<SiblingFeeSummaryDto>? SiblingsInfo = null,
    decimal FamilyTotalDue = 0m,
    decimal StudentAdvanceBalance = 0m,
    decimal StudentTotalDue = 0m,
    bool IsStudentSuspended = false,
    string? SuspensionReason = null,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null,
    string? SuspensionRemarks = null,
    bool PauseFeesDuringSuspension = false,
    int UnpaidMonthCount = 0,
    string? UnpaidMonthsSummary = null
);

public record LedgerInvoiceDetailDto(
    Guid Id,
    string InvoiceNumber,
    string Title,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    DateTime DueDate,
    DateTime? CreatedAt,
    string Status,
    string? CancellationReason = null,
    DateTime? CancelledAt = null,
    List<FeeInvoiceItemDto>? Items = null,
    string? CreatedByName = null
);

public record LedgerPaymentDetailDto(
    Guid Id,
    Guid InvoiceId,
    string InvoiceNumber,
    string ReceiptNumber,
    decimal AmountPaid,
    DateTime PaymentDate,
    string PaymentMode,
    string? TransactionRef = null
);

public record StudentInvoiceLedgerGroupDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string ParentName,
    string ParentWhatsAppPhone,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? BranchName,
    bool IsSchoolStudent,
    bool IsCoachingStudent,
    DateTime? StudentJoiningDate,
    int TotalInvoicesCount,
    int TotalPaymentsCount,
    decimal TotalBilled,
    decimal TotalPaid,
    decimal TotalDue,
    List<LedgerInvoiceDetailDto> Invoices,
    List<LedgerPaymentDetailDto> Payments,
    bool HasSiblings = false,
    List<SiblingFeeSummaryDto>? SiblingsInfo = null,
    decimal FamilyTotalDue = 0m
);

public record AllInvoicesKpiDto(
    int TotalStudents,
    int TotalInvoices,
    int PaidInvoicesCount,
    int PartialOrPendingInvoicesCount,
    decimal TotalBilled,
    decimal TotalPaid,
    decimal TotalDue
);

public record AllInvoicesLedgerResponseDto(
    AllInvoicesKpiDto Kpis,
    List<StudentInvoiceLedgerGroupDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int? HiddenFutureInvoiceCount = null,
    decimal? HiddenFutureDueAmount = null,
    string? EffectiveCutoffLabel = null,
    int? PriorYearArrearCount = null,
    decimal? PriorYearArrearAmount = null
);

public record StudentLedgerInvoiceItemDto(
    Guid Id,
    string InvoiceNumber,
    string Title,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    DateTime DueDate,
    string Status,
    string? CancellationReason = null,
    DateTime? CancelledAt = null,
    List<FeeInvoiceItemDto>? Items = null,
    decimal AdvanceAdjustedAmount = 0,
    string? AdvanceAdjustedFromReceipt = null
);

public record StudentLedgerPaymentItemDto(
    Guid PaymentId,
    string ReceiptNumber,
    string InvoiceNumber,
    decimal AmountPaid,
    PaymentMode Mode,
    string? TransactionRef,
    string? Remarks,
    DateTime PaymentDate,
    bool IsReversed = false,
    DateTime? ReversedAt = null,
    string? ReversedBy = null,
    string? ReversalReason = null,
    string? ReversalType = null,
    string? RefundMode = null,
    string? RefundRecipient = null,
    string? RefundReference = null,
    decimal AdvanceDepositAmount = 0,
    bool IsAdvanceAdjustment = false,
    string? InvoiceTitle = null,
    DateTime? InvoiceDueDate = null
);

public record StudentLedgerDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string BatchName,
    string ParentName,
    string ParentWhatsAppPhone,
    decimal StandardMonthlyFee,
    decimal TotalFeesCharged,
    decimal TotalFeesPaid,
    decimal TotalOutstandingDue,
    List<StudentLedgerInvoiceItemDto> Invoices,
    List<StudentLedgerPaymentItemDto> Payments,
    decimal PendingLibraryFine = 0,
    string? BranchName = null,
    List<StudentLedgerPaymentItemDto>? ReversedPayments = null,
    decimal AdvanceBalance = 0,
    string? ClassName = null,
    string? SectionName = null,
    List<SiblingFeeSummaryDto>? SiblingsInfo = null,
    decimal FamilyTotalDue = 0,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null,
    string? SuspensionRemarks = null,
    bool PauseFeesDuringSuspension = false,
    int? HiddenFutureInvoiceCount = null,
    decimal? HiddenFutureDueAmount = null,
    string? EffectiveCutoffLabel = null,
    int? PriorYearArrearCount = null,
    decimal? PriorYearArrearAmount = null
);

public record LedgerStudentSearchItemDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    Guid? ClassId,
    string? ClassName,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    string ParentName,
    string? MotherName,
    string ParentWhatsAppPhone,
    decimal TotalDue,
    decimal AdvanceBalance,
    bool HasSiblings,
    bool MatchedViaSibling,
    decimal FamilyTotalDue,
    List<SiblingFeeSummaryDto> SiblingsInfo
);

public record ClassDueSummaryItemDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? ParentName,
    string ParentWhatsAppPhone,
    Guid? ClassId,
    string? ClassName,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    decimal TotalBilled,
    decimal TotalPaid,
    decimal TotalDue,
    int UnpaidInvoicesCount,
    DateTime OldestDueDate,
    int OverdueDays,
    string? PeriodLabelEn,
    string? PeriodLabelHi,
    bool IsSchoolStudent,
    bool IsCoachingStudent,
    bool IsSuspended = false
);

public record FeeCardMonthEntryDto(
    int MonthIndex,
    string MonthName,
    string MonthShort,
    int CalendarMonth,
    int CalendarYear,
    string Status,
    decimal AmountPayable,
    decimal ConcessionAmount,
    decimal NetPayable,
    decimal AmountPaid,
    decimal BalanceDue,
    string? InvoiceNumber,
    string? ReceiptNumber,
    DateTime? PaymentDate,
    string? PaymentMode,
    string? Remarks,
    decimal OneTimeCharges = 0,
    string? OneTimeChargesNote = null,
    string? BillingCycleTag = null
);

public record StudentFeeCardDto(
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? Gender,
    DateTime? JoiningDate,
    string? ParentName,
    string? MotherName,
    string? ParentWhatsAppPhone,
    string? EmergencyContactPhone,
    string? Address,
    string? ProfilePhoto,
    decimal MonthlyFeeRate,
    string SessionName,
    string InstituteName,
    string? InstituteAddress,
    string? InstitutePhone,
    string? InstituteEmail,
    string? InstituteLogo,
    string? BranchName,
    List<FeeCardMonthEntryDto> Months,
    decimal TotalAnnualFee,
    decimal TotalConcession,
    decimal TotalPaid,
    decimal TotalBalanceDue,
    decimal PendingLibraryFine = 0,
    string? SchoolRollNumber = null,
    string? CoachingRollNumber = null,
    bool IsSchoolStudent = true,
    bool IsCoachingStudent = false,
    decimal TotalOneTimeFee = 0,
    DateTime? CoachingJoiningDate = null,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null,
    string? SuspensionRemarks = null,
    bool PauseFeesDuringSuspension = false,
    int? HiddenFutureInvoiceCount = null,
    decimal? HiddenFutureDueAmount = null,
    string? EffectiveCutoffLabel = null,
    int? PriorYearArrearCount = null,
    decimal? PriorYearArrearAmount = null
);

public record FeeItemPaymentDto(
    Guid ItemId,
    decimal Amount
);

public record SiblingFeeCollectionItemDto(
    Guid StudentId,
    decimal AmountPaid,
    List<FeeItemPaymentDto>? ItemPayments = null
);

public record SiblingPendingDueDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? Relationship,
    decimal DiscountPercent,
    decimal TotalOutstandingDue,
    List<FeeDueSlipItemDto> DueItems,
    string? ParentName = null,
    string? ParentPhone = null,
    decimal TotalFeesCharged = 0m,
    decimal TotalFeesPaid = 0m
);

public record CollectFifoFeeDto(
    Guid StudentId,
    decimal AmountPaid,
    PaymentMode Mode,
    string? TransactionRef,
    string? Remarks,
    bool SendWhatsAppReceipt,
    bool IncludeLibraryFine = false,
    List<Guid>? LibraryCirculationIds = null,
    List<FeeItemPaymentDto>? ItemPayments = null,
    List<SiblingFeeCollectionItemDto>? SiblingPayments = null,
    bool WaiveRemainingBalance = false,
    string? WaiverReason = null,
    decimal? WaiverAmount = null,
    string? DueFrom = null,
    string? DueTo = null,
    bool TillCurrentMonth = false,
    List<SplitPaymentPartDto>? SplitPayments = null,
    string? ChequeNumber = null,
    string? ChequeBankName = null
);

public record SplitPaymentPartDto(
    PaymentMode Mode,
    decimal Amount,
    string? TransactionRef = null
);

public record UpiIntentResponseDto(
    Guid InvoiceId,
    string InvoiceNumber,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    string PayeeUpiId,
    string PayeeName,
    string? PayeeMerchantCode,
    string UpiIntentUri,
    string GPayUri,
    string PhonePeUri,
    string PaytmUri,
    string BhimUri,
    string? BranchName,
    string InstituteName,
    string? InstituteLogo
);

public record PublicFamilyMemberDueDto(
    Guid StudentId,
    string StudentName,
    string? ClassName,
    string? RollNumber,
    decimal TotalCharged,
    decimal TotalPaid,
    decimal NetDue,
    int UnpaidCount,
    List<FeeInvoiceItemDto> Items
);

public record PublicInvoiceDueSlipDto(
    Guid InvoiceId,
    string InvoiceNumber,
    string NoticeNumber,
    DateTime NoticeDate,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? ParentName,
    string? ParentPhone,
    string? BranchName,
    string InstituteName,
    string? InstituteLogo,
    string? OfficialSealUrl,
    string? DigitalSignatureUrl,
    string? CashierName,
    string PayeeUpiId,
    string PayeeMerchantName,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    DateTime DueDate,
    string Title,
    List<FeeInvoiceItemDto> Items,
    string UpiIntentUri,
    int TotalUnpaidInvoices = 1,
    string? FooterNoteEnglish = null,
    string? FooterNoteHindi = null,
    DateTime? AdmissionDate = null,
    string? AdmissionNumber = null,
    bool IsCombinedFamily = false,
    List<PublicFamilyMemberDueDto>? FamilyMembers = null
);

public record CollectUpiPaymentRequestDto(
    decimal Amount,
    string UpiRrn,
    string? PayerVpa = null,
    string? PayerName = null,
    string? PayerPhone = null,
    string? Remarks = null,
    bool SendWhatsAppReceipt = true
);

public record CollectStudentFifoUpiPaymentRequestDto(
    Guid StudentId,
    decimal Amount,
    string UpiRrn,
    string? PayerVpa = null,
    string? PayerName = null,
    string? PayerPhone = null,
    string? Remarks = null,
    bool SendWhatsAppReceipt = true,
    bool IncludeLibraryFine = false
);

public record UpiPaymentSettingsDto(
    string? UpiId,
    string? UpiMerchantName,
    string? UpiMerchantCode,
    bool UpiQrEnabled,
    bool UpiAutoVerify,
    string? BranchUpiId,
    string? BranchUpiMerchantName,
    string EffectiveUpiId,
    string EffectiveMerchantName,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolderName = null,
    string? BankAccountType = null,
    string? BankBranch = null
);

public record UpdateUpiPaymentSettingsDto(
    string UpiId,
    string UpiMerchantName,
    string? UpiMerchantCode,
    bool UpiQrEnabled,
    bool UpiAutoVerify,
    bool ApplyToBranchOnly = false,
    Guid? BranchId = null,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolderName = null,
    string? BankAccountType = null,
    string? BankBranch = null
);

public record OnlineUpiTransactionItemDto(
    Guid PaymentId,
    Guid InvoiceId,
    string InvoiceNumber,
    string ReceiptNumber,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? BranchName,
    decimal AmountPaid,
    string? UpiRrn,
    string? PayerVpa,
    string? PayerName,
    string? PayerPhone,
    string? OnlinePaymentStatus,
    DateTime PaymentDate,
    string? VerifiedBy,
    DateTime? VerifiedAt
);


public record WhatsAppLogPagedItemDto(
    Guid Id,
    string RecipientPhone,
    string StudentName,
    string MessageType,
    string Content,
    string Status,
    DateTime SentAt,
    string? SentAtIstDate = null,
    string? SentAtIstTime = null,
    Guid? ClassId = null,
    string? ClassName = null,
    string DeliveryState = "Accepted",
    string? FailureReason = null,
    string? MetaMessageId = null,
    string? ParentName = null,
    bool HasVoiceAttachment = false,
    string? VoicePlayerUrl = null,
    string? VoiceAudioUrl = null,
    string? VoiceGender = null,
    string? VoiceSizeLabel = null
);

public record WhatsAppMobileIssueStudentDto(
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? ParentName,
    string? ParentWhatsAppPhone,
    Guid? ClassId,
    string ClassName,
    string IssueType,
    string IssueDetail,
    decimal PendingDueAmount
);

public record WhatsAppMobileIssuesResultDto(
    List<WhatsAppMobileIssueStudentDto> Students,
    int TotalStudentsWithMobileIssues,
    int MissingNumberCount,
    int InvalidNumberCount,
    int WithPendingDuesCount,
    List<WhatsAppLogPagedItemDto>? FailedDispatches = null
);

public record WhatsAppClassBreakdownItemDto(
    Guid? ClassId,
    string ClassName,
    int MessageCount,
    int UniqueStudents
);

public record WhatsAppClassOptionDto(
    Guid Id,
    string Name
);

public record WhatsAppLogsAnalyticsPagedResultDto(
    List<WhatsAppLogPagedItemDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int DeliveredCount,
    int FailedCount,
    int UniqueRecipientsCount,
    List<WhatsAppClassBreakdownItemDto> ClassBreakdown,
    List<WhatsAppClassOptionDto> AvailableClasses
);

public record StudentBillingCycleOverrideDto(
    Guid StudentId,
    BillingCycle BillingCycle,
    int? StartMonth = null,
    int? StartYear = null
);

public record GenerateMonthlyInvoicesRequestDto(
    int Year,
    int Month,
    Guid? BatchId,
    DateTime DueDate,
    BillingCycle BillingCycle = BillingCycle.Monthly,
    Guid? ClassId = null,
    Guid? StudentId = null,
    List<StudentBillingCycleOverrideDto>? StudentCycleOverrides = null,
    Guid? BranchId = null,
    bool AutoBillNewAdmissionsFromDoj = false,
    List<Guid>? ClassIds = null,
    string? DivisionScope = null,
    bool BypassAdmissionCutoff = false
);

public record GenerateMonthlyInvoicesResultDto(
    int GeneratedCount,
    int SkippedCount,
    string Message,
    string? MessageHi = null
);

public record CatchUpInvoicesRequestDto(
    int ToYear,
    int ToMonth,
    string CatchUpMode = "Monthly",
    string ScopeMode = "all",
    Guid? ClassId = null,
    List<Guid>? ClassIds = null,
    Guid? BatchId = null,
    Guid? BranchId = null,
    int? AdmissionYear = null,
    DateTime? DueDate = null,
    Guid? StudentId = null,
    bool BypassAdmissionCutoff = false
);

public record CatchUpYearBreakdownDto(
    int Year,
    int StudentCount,
    DateTime EarliestDoj,
    int EstimatedInvoices
);

public record CatchUpInvoicesPreviewDto(
    int EligibleStudentCount,
    int SuspendedExcludedCount,
    int EstimatedInvoicesToCreate,
    int EstimatedMonthsAlreadyCovered,
    int MinAdmissionYear,
    int MaxAdmissionYear,
    List<int> AvailableYears,
    List<CatchUpYearBreakdownDto> AdmissionYearBreakdown,
    List<string> MissingFeeMatrixClasses
);

public record CatchUpInvoicesResultDto(
    int GeneratedCount,
    int SkippedCount,
    int StudentsProcessed,
    string Message,
    string? MessageHi = null
);

public record PendingInvoicingStudentDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    Guid? ClassId,
    string? ClassName,
    Guid? BatchId,
    string? BatchName,
    DateTime JoiningDate,
    decimal EstimatedMonthlyFee,
    bool HasAdmissionKit = false,
    string? KitStatus = null,
    DateTime? CoachingJoiningDate = null,
    bool IsSchoolStudent = true,
    bool IsCoachingStudent = false
);

public record CancelInvoiceDto(
    string Reason,
    string? PartialAction = null,
    bool MarkStudentLeft = false
);

public record AddFeeInvoiceItemDto(
    Guid? FeeHeadId,
    string HeadName,
    decimal Amount,
    string? TargetMonthKey = null,
    string? Description = null
);

public record UpdateSingleInvoiceItemDto(
    decimal Amount,
    string? Description = null
);

public record StudentFeeOverrideHeadRowDto(
    Guid FeeHeadId,
    string HeadName,
    string HeadCode,
    string Frequency,
    string Category,
    decimal MatrixAmount,
    Guid? OverrideId,
    decimal? CustomAmount,
    DateTime? ApplicableFrom,
    DateTime? ApplicableTo,
    string? Status,
    string? ApprovedBy,
    string? Remarks
);

public record StudentFeeOverrideContextDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    Guid? BranchId,
    string? BranchName,
    DateTime CurrentSessionEnd,
    string CurrentSessionLabel,
    List<StudentFeeOverrideHeadRowDto> Heads,
    List<StudentDiscountInvoiceOptionDto> UnpaidInvoices
);

public record SaveStudentFeeOverrideItemDto(
    Guid FeeHeadId,
    decimal CustomAmount
);

public record SaveStudentFeeOverridesRequestDto(
    Guid StudentId,
    List<SaveStudentFeeOverrideItemDto> Overrides,
    DateTime? ApplicableFrom = null,
    DateTime? ApplicableTo = null,
    string? ApprovedBy = null,
    string? Remarks = null,
    bool SyncToUnpaidInvoices = true,
    List<Guid>? UnpaidInvoiceIds = null
);

public record SaveStudentFeeOverridesResultDto(
    int SavedCount,
    int RemovedCount,
    int InvoicesUpdated,
    string Message,
    string? MessageHi = null
);

public record UpdateInvoiceHeadChangeOpDto(
    string OpType, // "Upsert" | "Remove"
    Guid? FeeHeadId,
    string HeadName,
    decimal Amount,
    string? TargetMonthKey = null,
    string? Description = null
);

public record UpdateInvoiceHeadsRequestDto(
    List<AddFeeInvoiceItemDto> Items,
    List<Guid>? TargetInvoiceIds = null,
    string SyncMode = "SyncChangesOnly", // "SyncChangesOnly" | "ReplaceAll"
    bool AddMissingToOtherMonths = false,
    List<UpdateInvoiceHeadChangeOpDto>? ChangeOps = null
);

public record BatchInvoiceItemsEntryDto(
    Guid InvoiceId,
    List<AddFeeInvoiceItemDto> Items
);

public record BatchUpdateInvoiceItemsRequestDto(
    List<BatchInvoiceItemsEntryDto> Entries
);

// ─── Teacher Module DTOs ──────────────────────────────────────

public record TeacherDto(
    Guid Id,
    string EmployeeCode,
    string FullName,
    string? FatherName,
    string Gender,
    DateTime? DateOfBirth,
    string? Qualification,
    string? Specialization,
    int ExperienceYears,
    string PhoneNumber,
    string? WhatsAppPhone,
    string? Email,
    string? Address,
    string? PhotoUrl,
    DateTime JoiningDate,
    DateTime? LeavingDate,
    bool IsActive,
    DateTime CreatedAt,
    int AssignedBatchCount,
    Guid? BranchId = null,
    string? BranchName = null,
    Guid? UserId = null,
    string? Username = null,
    bool HasLoginAccount = false,
    // Transport
    bool IsTransportStaff = false,
    Guid? TransportAllocationId = null,
    string? TransportRouteName = null,
    string? TransportStopName = null,
    string? TransportVehicleNumber = null,
    // Hostel / Staff Quarters
    bool IsHostelResident = false,
    Guid? HostelBedId = null,
    string? HostelName = null,
    string? HostelRoomNumber = null,
    string? HostelBedCode = null,
    // Library
    int ActiveLibraryLoans = 0,
    decimal PendingLibraryFines = 0,
    string StaffType = "Teaching",
    string? Department = null,
    string? Designation = null,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolder = null,
    string? PanNumber = null,
    string? AadhaarNumber = null,
    string? UanNumber = null,
    string? EmploymentType = null,
    string? BloodGroup = null,
    string? EmergencyContactName = null,
    string? EmergencyContactPhone = null,
    string? BiometricUserId = null,
    string? ClassTeacherOf = null,
    List<string>? AssignedClasses = null,
    string? UpiId = null,
    Guid? ClassificationId = null,
    string? ClassificationName = null
);

public record CreateTeacherDto(
    string EmployeeCode,
    string FullName,
    string? FatherName,
    string Gender,
    DateTime? DateOfBirth,
    string? Qualification,
    string? Specialization,
    int ExperienceYears,
    string PhoneNumber,
    string? WhatsAppPhone,
    string? Email,
    string? Address,
    DateTime JoiningDate,
    bool IsActive = true,
    Guid? BranchId = null,
    string StaffType = "Teaching",
    string? Department = null,
    string? Designation = null,
    string? PhotoUrl = null,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolder = null,
    string? PanNumber = null,
    string? AadhaarNumber = null,
    string? UanNumber = null,
    string? EmploymentType = null,
    string? BloodGroup = null,
    string? EmergencyContactName = null,
    string? EmergencyContactPhone = null,
    string? BiometricUserId = null,
    string? UpiId = null,
    Guid? ClassificationId = null
);

public record UpdateTeacherUpiDto(string? UpiId);

public record TeacherBatchAssignmentDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    Guid? BatchId,
    string? BatchName,
    string Subject,
    string? DaysOfWeek,
    string? TimeSlot,
    bool IsActive,
    DateTime AssignedAt,
    Guid? ClassId = null,
    string? ClassName = null,
    Guid? SectionId = null,
    string? SectionName = null,
    string? EmployeeCode = null,
    string? PhotoUrl = null,
    string? RoomNumber = null
);

public record MasterTimetableReportDto(
    List<TeacherBatchAssignmentDto> Items,
    int TotalCount,
    int Page,
    int PageSize,
    int TotalTeachersCount = 0,
    int TotalBatchesCount = 0,
    int TotalSubjectsCount = 0
);

public record CreateTeacherBatchAssignmentDto(
    Guid TeacherId,
    Guid? BatchId,
    string Subject,
    string? DaysOfWeek,
    string? TimeSlot,
    Guid? ClassId = null,
    Guid? SectionId = null
);

public record TeacherBatchSlotDto(
    Guid? BatchId,
    string Subject,
    string? DaysOfWeek,
    string? TimeSlot,
    Guid? ClassId = null,
    Guid? SectionId = null
);

public record BulkCreateTeacherBatchAssignmentDto(
    Guid TeacherId,
    List<TeacherBatchSlotDto> Slots
);

public record CreateTeacherUserAccountDto(
    string Username,
    string Password,
    Guid? RoleId = null,
    string? ProfilePhoto = null
);

public record SendTeacherSalarySlipWhatsAppDto(
    Guid PaymentId
);

public record TeacherAttendanceDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    DateTime AttendanceDate,
    string Status,
    string? CheckInTime,
    string? CheckOutTime,
    string? Remarks,
    string CaptureSource,
    DateTime? CapturedAt,
    string Stream = "School"
);

public record MarkTeacherAttendanceDto(
    DateTime AttendanceDate,
    string Status,
    string? CheckInTime,
    string? CheckOutTime,
    string? Remarks,
    string? Stream = null
);

public record AttendanceSettingsDto(
    string StudentMode,
    string TeacherMode,
    string HostelMode = "Both",
    string TeacherShiftStartTime = "08:00",
    string TeacherShiftEndTime = "17:00",
    int TeacherGracePeriodMinutes = 15,
    int TeacherHalfDayThresholdMinutes = 240,
    int TeacherAllowedLateDaysPerMonth = 3,
    string StudentShiftStartTime = "08:00",
    string StudentShiftEndTime = "14:00",
    int StudentGracePeriodMinutes = 15,
    int StudentHalfDayThresholdMinutes = 240,
    int StudentAllowedLateDaysPerMonth = 3,
    string TeacherWeeklyOffPattern = "SundayOnly",
    string StudentWeeklyOffPattern = "SundayOnly",
    bool EnableStudentAbsenceFine = true,
    int AbsenceFineDaysThreshold = 3,
    decimal AbsenceFineAmount = 10.00m,
    string AbsenceFineMode = "PerBlock",
    string CoachingMode = "Both",
    string CoachingWeeklyOffPattern = "SundayOnly",
    string CoachingMorningStartTime = "07:00",
    string CoachingMorningEndTime = "10:00",
    int CoachingMorningGraceMinutes = 15,
    string CoachingEveningStartTime = "16:00",
    string CoachingEveningEndTime = "19:00",
    int CoachingEveningGraceMinutes = 15,
    int BiometricLookbackDays = 2
);

public record BiometricAttendanceEventDto(
    string PersonType,
    string BiometricUserId,
    DateTime EventTime,
    string? DeviceId,
    string? EventId,
    bool IsCheckOut = false
);

public record BiometricMappingDto(string BiometricUserId);

public record AttendancePermissionsDto(
    bool CanChangeMode,
    bool CanManualMark,
    bool CanBiometricCapture,
    bool CanMapBiometric,
    bool CanCorrectAttendance
);

public record BiometricDeviceDto(
    Guid Id, string Name, string? Brand, string? Model, string? SerialNumber,
    string? IpAddress, int Port, string ConnectionMode, bool IsActive,
    string Status, DateTime? LastSeenAt, DateTime? LastSyncAt, string? LastError,
    Guid? BranchId = null, string? BranchName = null, Guid TenantId = default, string? TenantName = null,
    string? BackfillStatus = null, string? BackfillFromDate = null, string? BackfillToDate = null,
    DateTime? BackfillRequestedAt = null, DateTime? BackfillCompletedAt = null,
    int? BackfillSyncedCount = null, string? BackfillError = null
);

public record RequestBackfillSyncDto(string FromDate, string ToDate);

public record SaveBiometricDeviceDto(
    string Name, string? Brand, string? Model, string? SerialNumber,
    string? IpAddress, int Port, string ConnectionMode, bool IsActive,
    Guid? TenantId = null, Guid? BranchId = null
);

public record BiometricDeviceModelDto(
    Guid Id, string Brand, string ModelCode, string DisplayName,
    string? SupportedModes, int DefaultPort, string ConnectionMode,
    string ProtocolKey, bool IsDefault, bool IsActive, int DisplayOrder
);

public record SaveBiometricDeviceModelDto(
    string Brand, string ModelCode, string DisplayName,
    string? SupportedModes, int DefaultPort, string ConnectionMode,
    string ProtocolKey, bool IsDefault, bool IsActive, int DisplayOrder
);

public record BiometricDevicePermissionsDto(
    bool IsSuperAdmin,
    bool AllowCustomerBiometricDeviceManage,
    int MaxBiometricDevicesLimit,
    int CurrentDevicesCount,
    bool CanCreateDevice,
    bool CanEditDevice,
    bool CanDeleteDevice,
    bool CanManageModels
);

public record BiometricEventLogDto(
    Guid Id, Guid? DeviceId, string PersonType, string BiometricUserId,
    DateTime EventTime, string? DeviceEventId, string Status, string? ErrorMessage,
    Guid? AttendanceId, DateTime ReceivedAt
);

public record BiometricMappingPersonDto(
    Guid Id,
    string PersonType,
    string Name,
    string Code,
    string? BiometricUserId,
    string? BatchName,
    string? ClassName = null,
    string? SectionName = null,
    string? Stream = null,
    string? SuggestedBiometricId = null,
    bool IsThumbEnrolled = false,
    DateTime? LastBiometricPunchAt = null,
    string? StaffRoleLabel = null,
    bool IsPendingUserAccount = false,
    string? ParentName = null,
    string? MobileNumber = null
);

public record BiometricMappingPagedResultDto(
    IEnumerable<BiometricMappingPersonDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int TotalPages,
    int CoachingCount,
    int SchoolCount,
    int TeacherCount,
    int HybridCount = 0,
    int AllStudentCount = 0,
    int PendingUserCount = 0
);

public record BulkAttendanceEntryItem(
    Guid TeacherId,
    string Status,
    string? CheckInTime,
    string? CheckOutTime,
    string? Remarks
);

public record BulkMarkAttendanceDto(
    DateTime AttendanceDate,
    List<BulkAttendanceEntryItem> Entries
);

public record TeacherMonthlyRegisterDayItem(
    DateTime Date,
    bool IsPresent,
    string? CheckInTime = null,
    string? CheckOutTime = null,
    string? Remarks = null
);

public record SaveTeacherMonthlyRegisterDto(
    int Month,
    int Year,
    string? DefaultCheckInTime,
    string? DefaultCheckOutTime,
    List<TeacherMonthlyRegisterDayItem> Days
);

public record BulkTeacherMultiDatesAttendanceDto(
    List<DateTime> AttendanceDates,
    string Status,
    string? Remarks,
    string? CheckInTime = null,
    string? CheckOutTime = null
);

public record TeacherAttendanceSummaryDto(
    int PresentDays,
    int AbsentDays,
    int LateDays,
    int HalfDays,
    int HolidayDays,
    int TotalWorkingDays,
    decimal AttendancePercentage,
    int AllowedLateDays = 3,
    int ExcessLateDays = 0,
    decimal LatePenaltyDays = 0,
    decimal PayableDays = 0
);

public record TeacherPayrollPreviewDto(
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    int Month,
    int Year,
    decimal BasicSalary,
    decimal HRA,
    decimal OtherAllowances,
    decimal GrossSalary,
    decimal PFDeduction,
    decimal TDSDeduction,
    decimal OtherDeductions,
    int TotalWorkingDays,
    decimal PerDayRate,
    int PresentDays,
    int AbsentDays,
    int HalfDays,
    int LateDays,
    int AllowedLateDays,
    int ExcessLateDays,
    decimal LatePenaltyDays,
    decimal AbsentDeduction,
    decimal HalfDayDeduction,
    decimal LatePenaltyDeduction,
    decimal TotalAttendanceDeduction,
    decimal PendingAdvance,
    decimal RecommendedNetPaid,
    decimal HostelRentDeduction = 0,
    decimal TransportFareDeduction = 0,
    string? HostelRentInfo = null,
    string? TransportFareInfo = null,
    int UnpaidLeaveDays = 0,
    int PaidLeaveDays = 0,
    int UnmarkedDays = 0,
    int PendingFutureDays = 0,
    decimal LopDays = 0,
    decimal PayableDays = 0,
    decimal ArrearsAmount = 0,
    string? ArrearsRemarks = null,
    int PreJoiningDays = 0
);

public record TeacherSalaryDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    decimal BasicSalary,
    decimal HRA,
    decimal OtherAllowances,
    decimal GrossSalary,
    decimal PFDeduction,
    decimal TDSDeduction,
    decimal OtherDeductions,
    decimal NetSalary,
    DateTime EffectiveFrom,
    DateTime? EffectiveTo,
    bool IsActive
);

public record CreateTeacherSalaryDto(
    Guid TeacherId,
    decimal BasicSalary,
    decimal HRA,
    decimal OtherAllowances,
    decimal PFDeduction,
    decimal TDSDeduction,
    decimal OtherDeductions,
    DateTime EffectiveFrom,
    DateTime? EffectiveTo
);

public record StaffSalaryOverviewItemDto(
    TeacherDto Teacher,
    TeacherSalaryDto? Salary,
    string Status
);

public record StaffSalaryDirectoryKpisDto(
    int TotalActiveStaff,
    int SalaryConfigured,
    int MissingSalaryStructure,
    decimal AverageMonthlyGross
);

public record StaffSalaryDirectoryResponseDto(
    List<StaffSalaryOverviewItemDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    StaffSalaryDirectoryKpisDto Kpis,
    List<string> Departments
);

public record MonthlyPayrollStaffItemDto(
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    string? Designation,
    string? Department,
    string? StaffType,
    bool HasSalaryStructure,
    bool IsAlreadyPaid,
    Guid? PaidPaymentId,
    string? PaidReceiptNumber,
    DateTime? PaidDate,
    decimal GrossAmount,
    decimal AttendanceDeductions,
    decimal StatutoryDeductions,
    decimal AdvanceAdjusted,
    decimal TotalDeductions,
    decimal NetPaid,
    int PresentDays,
    int AbsentDays,
    int TotalWorkingDays,
    bool Selected = false,
    decimal FacilityDeductions = 0,
    int HalfDays = 0,
    int LateDays = 0,
    int PaidLeaveDays = 0,
    int UnpaidLeaveDays = 0,
    int UnmarkedDays = 0,
    int PendingFutureDays = 0,
    decimal LopDays = 0,
    decimal PerDayRate = 0,
    decimal ArrearsAmount = 0,
    string? ArrearsRemarks = null,
    string? BankName = null,
    string? BankAccountNumber = null,
    string? BankIfscCode = null,
    string? BankAccountHolder = null,
    string? UpiId = null
);

public record MonthlyPayrollSummaryDto(
    int Month,
    int Year,
    int TotalStaff,
    int AlreadyPaidCount,
    int PendingCount,
    decimal TotalGross,
    decimal TotalDeductions,
    decimal TotalNetPayable,
    List<MonthlyPayrollStaffItemDto> Items
);

public record BulkSalaryPaymentItemDto(
    Guid TeacherId,
    decimal GrossAmount,
    decimal Deductions,
    decimal AdvanceAdjusted,
    decimal NetPaid,
    int PresentDays,
    int AbsentDays,
    string? TransactionRef,
    string? Remarks,
    decimal ArrearsAmount = 0,
    string? ArrearsRemarks = null
);

public record BulkSalaryPaymentRequestDto(
    int PaymentMonth,
    int PaymentYear,
    DateTime PaymentDate,
    string PaymentMode,
    string? TransactionRef,
    string? Remarks,
    List<BulkSalaryPaymentItemDto> Payments,
    bool AllowEarlyDisbursal = false
);

public record TeacherSalaryPaymentDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    int PaymentMonth,
    int PaymentYear,
    string MonthName,
    DateTime PaymentDate,
    decimal GrossAmount,
    decimal Deductions,
    decimal AdvanceAdjusted,
    decimal NetPaid,
    string PaymentMode,
    string? TransactionRef,
    string ReceiptNumber,
    int PresentDays,
    int AbsentDays,
    string? Remarks,
    int? WorkingDays = null,
    int? HalfDays = null,
    int? LateDays = null,
    int? PaidLeaveDays = null,
    int? UnpaidLeaveDays = null,
    decimal? LopDays = null,
    decimal? PerDayRate = null,
    decimal? BasicSalary = null,
    decimal? HRA = null,
    decimal? OtherAllowances = null,
    decimal? AttendanceDeduction = null,
    decimal? PFDeduction = null,
    decimal? TDSDeduction = null,
    decimal? OtherStatutoryDeduction = null,
    decimal? HostelDeduction = null,
    decimal? TransportDeduction = null,
    decimal? ArrearsAmount = null,
    string? ArrearsRemarks = null,
    string? PhotoUrl = null
);

public record CreateSalaryPaymentDto(
    Guid TeacherId,
    int PaymentMonth,
    int PaymentYear,
    DateTime PaymentDate,
    decimal GrossAmount,
    decimal Deductions,
    decimal AdvanceAdjusted,
    decimal NetPaid,
    string PaymentMode,
    string? TransactionRef,
    int PresentDays,
    int AbsentDays,
    string? Remarks,
    decimal ArrearsAmount = 0,
    string? ArrearsRemarks = null,
    bool AllowEarlyDisbursal = false
);

public record TeacherSalaryAdvanceDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    decimal Amount,
    DateTime RequestDate,
    DateTime? ApprovedDate,
    string? Reason,
    string Status,
    int? AdjustedInMonth,
    int? AdjustedInYear,
    decimal MonthlyInstallment = 0,
    decimal RecoveredAmount = 0,
    int InstallmentTenureMonths = 1,
    decimal RemainingBalance = 0,
    Guid? BranchId = null,
    string? BranchName = null
);

public record CreateAdvanceDto(
    Guid TeacherId,
    decimal Amount,
    string? Reason,
    decimal MonthlyInstallment = 0,
    int InstallmentTenureMonths = 1,
    Guid? BranchId = null
);

public record ApproveAdvanceDto(
    bool Approve,
    int? AdjustedInMonth,
    int? AdjustedInYear,
    decimal? MonthlyInstallment = null,
    int? InstallmentTenureMonths = null
);

public record TeacherLeaveDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    string LeaveType,
    DateTime FromDate,
    DateTime ToDate,
    int TotalDays,
    string? Reason,
    string Status,
    string? ApprovedBy,
    DateTime? ApprovedAt,
    string? RejectionReason,
    DateTime CreatedAt,
    bool IsCancellationRequested = false,
    bool IsPartialCancellation = false,
    DateTime? CancellationFromDate = null,
    DateTime? CancellationToDate = null,
    string? CancellationReason = null,
    DateTime? CancellationRequestedAt = null,
    string? CancellationReviewedBy = null,
    DateTime? CancellationReviewedAt = null,
    string? CancellationReviewRemarks = null,
    bool? IsCancellationApproved = null,
    decimal DeductibleDays = 0
);

public record ApplyLeaveDto(
    Guid TeacherId,
    string LeaveType,
    DateTime FromDate,
    DateTime ToDate,
    string? Reason
);

public record ApproveLeaveDto(
    bool Approve,
    string? RejectionReason
);

public record RequestLeaveCancellationDto(
    bool IsPartialCancellation,
    DateTime? CancelFromDate,
    DateTime? CancelToDate,
    string Reason
);

public record ReviewLeaveCancellationDto(
    bool Approve,
    string? ReviewRemarks
);

public record TeacherAttendanceRegularizationDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    DateTime AttendanceDate,
    string RequestedStatus,
    string? RequestedCheckIn,
    string? RequestedCheckOut,
    string Reason,
    string? AttachmentUrl,
    string Status,
    string? ReviewedBy,
    DateTime? ReviewedAt,
    string? ReviewRemarks,
    DateTime CreatedAt
);

public record ApplyRegularizationDto(
    Guid TeacherId,
    DateTime AttendanceDate,
    string RequestedStatus,
    string? RequestedCheckIn,
    string? RequestedCheckOut,
    string Reason,
    string? AttachmentUrl
);

public record ReviewRegularizationDto(
    bool Approve,
    string? ReviewRemarks
);

public record StudentAttendanceRegularizationDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid StudentId,
    string StudentName,
    string RollNumber,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    DateTime AttendanceDate,
    string RequestedStatus,
    string ReasonCategory,
    string Reason,
    string? AttachmentUrl,
    string Status,
    string? ReviewedBy,
    DateTime? ReviewedAt,
    string? ReviewRemarks,
    string AppliedBy,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public record ApplyStudentRegularizationDto(
    Guid StudentId,
    DateTime AttendanceDate,
    string RequestedStatus,
    string ReasonCategory,
    string Reason,
    string? AttachmentUrl,
    Guid? BatchId = null
);

public record ReviewStudentRegularizationDto(
    bool Approve,
    string? ReviewRemarks,
    string? ApprovedStatus = null
);

public record StudentRegularizationStatsDto(
    int TotalRequests,
    int PendingRequests,
    int ApprovedRequests,
    int RejectedRequests
);

public record LeavePolicySettingsDto(
    decimal AnnualCasualLeaveQuota,
    decimal AnnualSickLeaveQuota,
    decimal AnnualEarnedLeaveQuota,
    string LeaveAccrualFrequency,
    decimal MonthlyCasualLeaveAccrual,
    int MaxRegularizationDaysBackdated,
    int MaxRegularizationPerMonth,
    bool AutoCancelLeaveOnBiometricPunch,
    bool AllowFullDayLeaveIfMarkedPresent,
    bool ExcludeHolidaysFromLeaveCount = true,
    bool ExcludeSundaysFromLeaveCount = true,
    string SalaryDivisorMode = "WorkingDays",
    string LatePenaltyMode = "StandardRule",
    int LatePenaltyThresholdDays = 3,
    decimal LatePenaltyDeductionFactor = 0.5m,
    bool AutoCalculateStatutoryPF = false,
    bool AutoCalculateStatutoryESI = false,
    bool AutoPostPayrollToDayBook = true,
    bool AutoSendWhatsAppPayslip = false,
    int NoticePeriodDays = 30,
    decimal StatutoryPfRatePercent = 12.0m,
    decimal StatutoryPfWageCeiling = 25000.0m,
    decimal StandardHraPercentOfBasic = 0.0m
);

public record TeacherPayrollMonthLockDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    int Month,
    int Year,
    bool IsLocked,
    DateTime? LockedAt,
    string? LockedBy,
    string? Remarks
);

public record ToggleMonthLockDto(
    int Month,
    int Year,
    Guid? BranchId,
    bool Lock,
    string? Remarks
);

public record TeacherLeaveAccrualLogDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    int Month,
    int Year,
    decimal CasualLeaveAdded,
    decimal SickLeaveAdded,
    decimal EarnedLeaveAdded,
    string? Remarks,
    DateTime AccruedAt
);

public record TriggerLeaveAccrualRequestDto(
    int? Month,
    int? Year,
    Guid? BranchId
);

public record TriggerLeaveAccrualResultDto(
    int Month,
    int Year,
    int TotalStaffProcessed,
    decimal TotalClAccrued,
    decimal TotalSlAccrued,
    decimal TotalElAccrued,
    string Message
)
{
    public int TotalEligible => TotalStaffProcessed;
    public int AccruedCount => TotalStaffProcessed;
    public int SkippedCount => 0;
    public decimal TotalCLCredited => TotalClAccrued;
    public decimal TotalSLCredited => TotalSlAccrued;
    public decimal TotalELCredited => TotalElAccrued;
}

public record PayrollAuditIssueDto(
    string Severity,
    string Category,
    Guid? TeacherId,
    string? TeacherName,
    string? EmployeeCode,
    string Issue,
    string ActionRecommendation
);

public record PayrollAuditSummaryDto(
    int Month,
    int Year,
    int HealthScore,
    int TotalStaffAudited,
    int ReadyForDisbursalCount,
    int CriticalIssuesCount,
    int WarningCount,
    List<PayrollAuditIssueDto> Issues
);

public record TeacherLeaveBalanceItemDto(
    string LeaveType,
    decimal AllocatedDays,
    decimal AccruedToDate,
    decimal UsedDays,
    decimal PendingDays,
    decimal AvailableBalance
);

public record TeacherLeaveBalancesSummaryDto(
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    List<TeacherLeaveBalanceItemDto> Balances,
    int RegularizationsUsedThisMonth,
    int MaxRegularizationsAllowedPerMonth
);

public record TeacherDashboardDto(
    Guid TeacherId,
    string FullName,
    string EmployeeCode,
    string? Specialization,
    int AssignedBatches,
    int TotalStudents,
    TeacherAttendanceSummaryDto AttendanceThisMonth,
    decimal? CurrentNetSalary,
    decimal TotalSalaryPaidThisYear,
    int PendingLeaves,
    int ApprovedLeavesThisYear,
    decimal PendingAdvanceAmount
);

public record HolidayDto(
    Guid Id,
    string Title,
    DateTime StartDate,
    DateTime EndDate,
    string HolidayType,
    string? Description,
    bool IsActive,
    DateTime CreatedAt
);

public record CreateHolidayDto(
    string Title,
    DateTime StartDate,
    DateTime EndDate,
    string HolidayType,
    string? Description
);

public record UpdateHolidayDto(
    string Title,
    DateTime StartDate,
    DateTime EndDate,
    string HolidayType,
    string? Description,
    bool IsActive
);

public record BulkHolidayRowDto(
    Guid? Id,
    string? Title,
    DateTime? StartDate,
    DateTime? EndDate,
    string? HolidayType,
    string? Description,
    bool IsActive = true
);

public record BulkSaveHolidaysDto(
    List<BulkHolidayRowDto>? Items,
    List<Guid>? DeletedIds = null
);

public record BulkDeleteHolidaysDto(
    List<Guid> Ids
);

public record HolidayCategoryDto(
    Guid Id,
    string Name,
    bool IsActive,
    int UsageCount,
    DateTime CreatedAt
);

public record SaveHolidayCategoryDto(
    string Name,
    bool IsActive = true
);

// ─── Teacher Reports & Analytics DTOs ──────────────────────────────
public record TeacherWorkloadSummaryItemDto(
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    string? Qualification,
    string? Specialization,
    int AssignedBatchCount,
    int WeeklyClassesCount,
    decimal WeeklyHours,
    int TotalStudentReach,
    List<TeacherBatchAssignmentDto> AssignedBatches,
    string? PhotoUrl = null
);

public record TeacherWorkloadReportDto(
    int TotalActiveTeachers,
    int TotalAssignedBatches,
    int TotalWeeklyClasses,
    decimal TotalWeeklyHours,
    int TotalStudentsReached,
    List<TeacherWorkloadSummaryItemDto> Teachers,
    int TotalCount = 0,
    int PageNumber = 1,
    int PageSize = 10
);

public record TeacherBatchCoverageReportDto(
    int TotalBatches,
    int AssignedBatchesCount,
    int UnassignedBatchesCount,
    decimal CoveragePercentage,
    List<BatchDto> UnassignedBatches,
    List<TeacherBatchAssignmentDto> AllAssignments
);

public record TeacherMonthlyPayrollReportDto(
    int Month,
    int Year,
    string MonthName,
    int TotalTeachers,
    int PaidTeachersCount,
    int PendingTeachersCount,
    decimal TotalGrossAmount,
    decimal TotalDeductions,
    decimal TotalAdvancesAdjusted,
    decimal TotalNetPaid,
    List<TeacherSalaryPaymentDto> Payments,
    int TotalRecords = 0,
    int Page = 1,
    int PageSize = 10
);

// --- Library Management System DTOs ---

public record LibraryBookDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string Title,
    string Author,
    string? Publisher,
    string? Edition,
    string? ISBN,
    string Category,
    string? Subject,
    Guid? ClassId,
    string? ClassName,
    string? Description,
    int TotalCopies,
    int AvailableCopies,
    int IssuedCopies,
    DateTime CreatedAt,
    bool IsActive,
    List<BookCopyDto>? Copies
);

public record CreateLibraryBookDto(
    string Title,
    string Author,
    string? Publisher,
    string? Edition,
    string? ISBN,
    string Category,
    string? Subject,
    Guid? ClassId,
    string? Description,
    int InitialCopiesCount,
    string? InitialRackLocation,
    decimal InitialPrice
);

public record UpdateLibraryBookDto(
    string Title,
    string Author,
    string? Publisher,
    string? Edition,
    string? ISBN,
    string Category,
    string? Subject,
    Guid? ClassId,
    string? Description,
    bool IsActive
);

public record BookCopyDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid BookId,
    string BookTitle,
    string Author,
    string AccessionNumber,
    string? Barcode,
    string? RackLocation,
    decimal Price,
    string Status,
    string? ConditionNotes,
    DateTime CreatedAt,
    bool IsActive
);

public record CreateBookCopyDto(
    Guid BookId,
    string AccessionNumber,
    string? Barcode,
    string? RackLocation,
    decimal Price,
    string? ConditionNotes
);

public record UpdateBookCopyDto(
    string AccessionNumber,
    string? Barcode,
    string? RackLocation,
    decimal Price,
    string Status,
    string? ConditionNotes,
    bool IsActive
);

public record IssueBookDto(
    string AccessionNumber,
    Guid? StudentId,
    Guid? TeacherId,
    string MemberType,
    int? CustomDueDays,
    string? Remarks
);

public record ReturnBookDto(
    string AccessionNumber,
    string? Remarks,
    decimal? CollectedFineAmount,
    string FinePaymentStatus
);

public record LibraryCirculationDto(
    Guid Id,
    Guid BookCopyId,
    string AccessionNumber,
    string BookTitle,
    string Author,
    string? RackLocation,
    Guid? StudentId,
    string? StudentName,
    string? StudentRollNumber,
    string? StudentAdmissionNumber,
    string? StudentClassName,
    string? StudentBatchName,
    string? ParentWhatsAppPhone,
    Guid? TeacherId,
    string? TeacherName,
    string? TeacherEmployeeCode,
    string MemberType,
    DateTime IssueDate,
    DateTime DueDate,
    DateTime? ReturnDate,
    string Status,
    int OverdueDays,
    decimal FinePerDay,
    decimal FineAmount,
    string FineStatus,
    string? Remarks,
    decimal BookPrice = 0
);

public record LibraryStatsDto(
    int TotalTitles,
    int TotalCopies,
    int AvailableCopies,
    int IssuedCopies,
    int OverdueCount,
    decimal TotalFinesCollected,
    decimal TotalFinesPending
);

public record LibrarySettingDto(
    Guid Id,
    int MaxBooksPerStudent,
    int MaxBooksPerTeacher,
    int StudentIssueDays,
    int TeacherIssueDays,
    decimal DailyFineRate,
    bool AllowFineWaiver
);

public record UpdateLibrarySettingDto(
    int MaxBooksPerStudent,
    int MaxBooksPerTeacher,
    int StudentIssueDays,
    int TeacherIssueDays,
    decimal DailyFineRate,
    bool AllowFineWaiver
);

public record LibraryMembershipPlanDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string PlanName,
    string? ShiftTiming,
    decimal MonthlyFee,
    int MaxBooks,
    bool IsActive,
    int SortOrder
);

public record CreateLibraryMembershipPlanDto(
    string PlanName,
    string? ShiftTiming,
    decimal MonthlyFee,
    int MaxBooks,
    int SortOrder
);

public record UpdateLibraryMembershipPlanDto(
    string PlanName,
    string? ShiftTiming,
    decimal MonthlyFee,
    int MaxBooks,
    bool IsActive,
    int SortOrder
);

public record AssignLibraryMembershipDto(
    string? LibraryMembershipType = null,
    string? LibraryCardNumber = null,
    int MaxBooks = 2,
    decimal MonthlyFee = 0
);

// ─── School Multi-Head Fees & Structure DTOs ────────────────────

public record FeeInvoiceItemDto(
    Guid Id,
    Guid InvoiceId,
    Guid? FeeHeadId,
    string HeadName,
    decimal Amount,
    decimal PaidAmount,
    string? Description = null,
    string? TargetMonthKey = null
);

public record FeeHeadDto(
    Guid Id,
    string Name,
    string Code,
    string Category,
    string Frequency,
    string? Description,
    bool IsActive,
    bool IsDefault,
    int SortOrder,
    string ApplicableTo = "Both",
    List<int>? ApplicableMonths = null
);

public record CreateFeeHeadDto(
    string Name,
    string Code,
    string Category,
    string Frequency,
    string? Description,
    int SortOrder = 0,
    bool IsActive = true,
    bool IsDefault = false,
    string ApplicableTo = "Both"
);

public record UpdateFeeHeadDto(
    string Name,
    string Code,
    string Category,
    string Frequency,
    string? Description,
    bool IsActive,
    int SortOrder,
    bool IsDefault = false,
    string ApplicableTo = "Both"
);

public record ClassFeeStructureItemDto(
    Guid Id,
    Guid? ClassId,
    string? ClassName,
    Guid? BatchId,
    string? BatchName,
    Guid FeeHeadId,
    string FeeHeadName,
    string FeeHeadCode,
    string Category,
    string Frequency,
    decimal Amount,
    int? ApplicableMonth,
    bool IsActive,
    string? ApplicableTo = "Both"
);

public record SaveClassFeeStructureItemDto(
    Guid? Id,
    Guid? ClassId,
    Guid? BatchId,
    Guid FeeHeadId,
    decimal Amount,
    int? ApplicableMonth,
    bool IsActive = true
);

public record SaveClassFeeStructureBatchDto(
    Guid? ClassId,
    Guid? BatchId,
    List<SaveClassFeeStructureItemDto> Items
);

// ─── Student Promotion & Class Upgrade DTOs ──────────────────────

public record PromotionCandidateDto(
    Guid StudentId,
    string StudentName,
    string AdmissionNumber,
    string CurrentRollNumber,
    string? SchoolRollNumber,
    string? CoachingRollNumber,
    Guid CurrentClassId,
    string CurrentClassName,
    Guid? CurrentSectionId,
    string? CurrentSectionName,
    string? ParentName,
    string? ParentWhatsAppPhone,
    string? Gender,
    string? ProfilePhoto,
    decimal PendingDues,
    int AttendancePercentage,
    bool IsCoachingStudent,
    Guid? CoachingBatchId,
    string? CoachingBatchName,
    decimal? ExamMarksObtained = null,
    decimal? ExamMaxMarks = null,
    decimal? ExamPercentage = null,
    string? ExamResultStatus = null, // "Passed", "Failed", "Absent", "No Exam Record"
    string? ExamGrade = null, // "A+", "A", "B", "C", "D", "F"
    string? SuggestedStatus = "Promoted", // "Promoted", "Detained", "Passed with Grace", "Compartment Hold", "Hold (Suspended)", "Already Promoted"
    bool IsSuspended = false,
    string? SuspensionReason = null,
    bool AlreadyPromotedInSession = false,
    string? PreviousPromotedTo = null,
    int? FailedSubjectCount = null,
    bool HasUnlockedMarks = false
);

public record PromotionCandidatesPagedResultDto(
    int TotalCount,
    int TotalClassCount,
    int EvaluableCount,
    int PendingEvaluationCount,
    int SuspendedHoldCount,
    int AlreadyPromotedCount,
    int PassedCount,
    int FailedCount,
    int CompartmentCount,
    bool HasUnlockedMarks,
    int Page,
    int PageSize,
    List<PromotionCandidateDto> Items
);

public record ClassExamDto(
    Guid Id,
    string Title,
    string Subject,
    string ExamType,
    string? AcademicYear,
    decimal MaxMarks,
    decimal PassingMarks,
    DateTime TestDate,
    int EvaluatedCount
);

public record StudentPromotionItemDto(
    Guid StudentId,
    string ResultStatus, // "Promoted", "Detained", "Passed with Grace", "Double Promoted"
    string? NewRollNumber,
    string? Remarks,
    decimal? ExamPercentage = null,
    string? ExamTotalMarks = null,
    string? ExamGrade = null,
    string? ExamResultStatus = null
);

public record ExecutePromotionRequestDto(
    Guid? FromClassId,
    Guid? FromSectionId,
    string? FromAcademicYear,
    Guid? ToClassId,
    Guid? ToSectionId,
    string? ToAcademicYear,
    List<StudentPromotionItemDto> Promotions,
    string Scope = "School", // "School" or "Coaching"
    Guid? FromBatchId = null,
    Guid? ToBatchId = null,
    bool GraduateMode = false
);

public record PromotionExecutionResultDto(
    int TotalProcessed,
    int PromotedCount,
    int DetainedCount,
    string Message,
    List<Guid> PromotedStudentIds
);

public record StudentPromotionHistoryDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string AdmissionNumber,
    Guid? FromClassId,
    string? FromClassName,
    Guid? FromSectionId,
    string? FromSectionName,
    string? FromRollNumber,
    string FromAcademicYear,
    Guid? ToClassId,
    string? ToClassName,
    Guid? ToSectionId,
    string? ToSectionName,
    string? ToRollNumber,
    string ToAcademicYear,
    string ResultStatus,
    DateTime PromotionDate,
    string? PromotedBy,
    string? Remarks,
    decimal? ExamPercentage = null,
    string? ExamTotalMarks = null,
    string? ExamGrade = null,
    string Scope = "School",
    Guid? FromBatchId = null,
    string? FromBatchName = null,
    Guid? ToBatchId = null,
    string? ToBatchName = null
);

// ─── School Examination & Marks Entry DTOs ──────────────────────

public record SchoolExamDto(
    Guid Id,
    string Title,
    string Subject,
    string ExamType,
    string AcademicYear,
    Guid ClassId,
    string ClassName,
    Guid? SectionId,
    string? SectionName,
    decimal MaxMarks,
    decimal PassingMarks,
    DateTime TestDate,
    int TotalStudents,
    int EvaluatedStudents,
    Guid? EvaluatorTeacherId = null,
    string? EvaluatorTeacherName = null,
    string? EvaluatorPhone = null,
    string EvaluationStatus = "Scheduled",
    DateTime? EvaluationDueDate = null,
    int? TotalCopiesIssued = null,
    DateTime? CopiesSubmittedDate = null,
    bool IsMarksLocked = false,
    DateTime? MarksLockedAt = null,
    string? MarksLockedBy = null,
    string? EvaluationRemarks = null,
    bool IsExamConducted = false,
    DateTimeOffset? ExamConductedAt = null,
    Guid? ExamConductedByUserId = null
);

public record UpdateExamEvaluationWorkflowDto(
    Guid ExamId,
    Guid? EvaluatorTeacherId,
    string EvaluationStatus,
    DateTime? EvaluationDueDate,
    int? TotalCopiesIssued,
    DateTime? CopiesSubmittedDate,
    string? EvaluationRemarks
);

public record LockExamMarksDto(
    Guid ExamId,
    bool LockState,
    string? Reason = null
);

public record BlankAwardSheetItemDto(
    Guid StudentId,
    string RollNumber,
    string SchoolRollNumber,
    string AdmissionNumber,
    string StudentName,
    string? Gender,
    string? SectionName
);

public record BlankAwardSheetDto(
    Guid ExamId,
    string ExamTitle,
    string Subject,
    string ExamType,
    string AcademicYear,
    string ClassName,
    string? SectionName,
    decimal MaxMarks,
    decimal PassingMarks,
    DateTime ExamDate,
    string? EvaluatorTeacherName,
    int? TotalCopiesIssued,
    DateTime? EvaluationDueDate,
    List<BlankAwardSheetItemDto> Students
);

public record CreateSchoolExamItemDto(
    string Subject,
    string Title,
    DateTime TestDate,
    decimal MaxMarks = 100,
    decimal PassingMarks = 33
);

public record CreateBulkSchoolExamsDto(
    Guid ClassId,
    Guid? SectionId,
    string AcademicYear,
    string ExamType,
    List<CreateSchoolExamItemDto> Exams
);

public record SchoolExamMarksItemDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? SchoolRollNumber,
    string AdmissionNumber,
    string? Gender,
    decimal MarksObtained,
    bool IsAbsent,
    string? Remarks,
    decimal Percentage,
    bool IsPassed,
    bool IsSuspended = false,
    string? SuspensionReason = null
);

public record SaveSchoolExamMarkItemDto(
    Guid StudentId,
    decimal MarksObtained,
    bool IsAbsent = false,
    string? Remarks = null
);

public record SaveSchoolExamMarksDto(
    Guid ExamId,
    List<SaveSchoolExamMarkItemDto> MarksList
);

public record ClassExamSubjectHeaderDto(
    Guid ExamId,
    string SubjectName,
    decimal MaxMarks,
    decimal PassingMarks
);

public record ClassStudentMarksCellDto(
    Guid ExamId,
    decimal? MarksObtained,
    bool IsAbsent,
    string? Remarks
);

public record ClassStudentMultiSubjectRowDto(
    Guid StudentId,
    string StudentName,
    string AdmissionNumber,
    string? RollNumber,
    List<ClassStudentMarksCellDto> SubjectMarks
);

public record ClassMultiSubjectMatrixDto(
    Guid ClassId,
    string ClassName,
    string AcademicYear,
    string ExamType,
    List<ClassExamSubjectHeaderDto> Subjects,
    List<ClassStudentMultiSubjectRowDto> Students
);

public record ClassSaveCellMarkDto(
    Guid ExamId,
    decimal? MarksObtained,
    bool IsAbsent = false,
    string? Remarks = null
);

public record ClassSaveStudentRowDto(
    Guid StudentId,
    List<ClassSaveCellMarkDto> SubjectMarks
);

public record SaveClassMultiSubjectMarksDto(
    Guid ClassId,
    string AcademicYear,
    string ExamType,
    List<ClassSaveStudentRowDto> Rows
);

public record ExamSettingDto(
    Guid Id,
    decimal PassingPercentage,
    int MaxCompartmentSubjects,
    bool AllowGraceMarks,
    int MaxGraceMarks,
    string? SchoolAffiliationNumber,
    string? PrincipalSignTitle,
    string? ClassTeacherSignTitle,
    string? ResultDeclarationNote,
    string? ActiveAcademicYear = null,
    string? NextAcademicYear = null,
    string? AvailableAcademicYears = null,
    string? AvailableExamTypes = null,
    int EvaluationDueDays = 7,
    string? OfficialSealUrl = null,
    string? PrincipalSignatureUrl = null,
    string AdmitCardFeePolicy = "StrictBlock",
    decimal AdmitCardMaxAllowedDue = 0m,
    bool IncludeFutureInvoicesInAdmitCardDue = false,
    decimal MonthlyTestWeightPercent = 40m,
    decimal MonthlyAttendanceWeightPercent = 25m,
    decimal MonthlyHomeworkWeightPercent = 20m,
    decimal MonthlyBehaviourWeightPercent = 15m,
    string MonthlyZeroDataPolicy = "ExcludeAndNormalize",
    string? GradeScaleJson = null
);

public record UpdateExamSettingDto(
    decimal PassingPercentage,
    int MaxCompartmentSubjects,
    bool AllowGraceMarks,
    int MaxGraceMarks,
    string? SchoolAffiliationNumber,
    string? PrincipalSignTitle,
    string? ClassTeacherSignTitle,
    string? ResultDeclarationNote,
    string? ActiveAcademicYear = null,
    string? NextAcademicYear = null,
    string? AvailableAcademicYears = null,
    string? AvailableExamTypes = null,
    int EvaluationDueDays = 7,
    string? OfficialSealUrl = null,
    string? PrincipalSignatureUrl = null,
    string? AdmitCardFeePolicy = null,
    decimal? AdmitCardMaxAllowedDue = null,
    bool? IncludeFutureInvoicesInAdmitCardDue = null,
    decimal? MonthlyTestWeightPercent = null,
    decimal? MonthlyAttendanceWeightPercent = null,
    decimal? MonthlyHomeworkWeightPercent = null,
    decimal? MonthlyBehaviourWeightPercent = null,
    string? MonthlyZeroDataPolicy = null,
    string? GradeScaleJson = null
);

public record ConsolidatedSubjectDetailDto(
    string Subject,
    decimal MaxMarks,
    decimal PassingMarks,
    decimal? MarksObtained,
    bool IsAbsent,
    string Grade,
    bool IsPassed
);

public record ConsolidatedStudentResultDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string AdmissionNumber,
    Dictionary<string, decimal?> SubjectMarks,
    decimal TotalObtained,
    decimal TotalMax,
    decimal OverallPercentage,
    string Grade,
    string ResultStatus, // "Passed", "Compartment", "Failed", "Passed with Grace", "Absent"
    int Rank,
    int FailedSubjectCount,
    string PromotionVerdict, // "Promoted to Next Grade", "Eligible for Compartment Exam", "Detained in Current Grade"
    decimal AttendancePercentage,
    int PresentDays,
    int TotalAttendanceDays,
    string? FatherName,
    string? MotherName,
    string? DateOfBirth,
    string? Gender,
    string? ParentWhatsAppPhone,
    string? SectionName,
    List<ConsolidatedSubjectDetailDto> SubjectDetails,
    string? ClassTeacherName = null,
    string? PhotoUrl = null,
    string? HouseName = null,
    string? HouseColorHex = null,
    List<ReportCardCoScholasticItemDto>? CoScholasticGrades = null,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    decimal OutstandingDue = 0m,
    bool IsFeeCleared = true,
    bool HasFeeOverride = false,
    DateTime? FeeOverrideUntilDate = null,
    string? FeeOverrideRemarks = null
);

public record ConsolidatedClassResultDto(
    Guid ClassId,
    string ClassName,
    string AcademicYear,
    string ExamType,
    List<string> Subjects,
    decimal PassingPercentage,
    int TotalStudents,
    int PassedCount,
    int CompartmentCount,
    int FailedCount,
    ExamSettingDto Settings,
    List<ConsolidatedStudentResultDto> Students,
    int Page = 1,
    int PageSize = 0,
    int TotalFilteredCount = 0,
    int ClearedCount = 0,
    int FeeHeldCount = 0,
    int SuspendedCount = 0
);

public record SendAnnualResultWhatsAppDto(
    Guid StudentId,
    string StudentName,
    string RecipientPhone,
    string ExamTitle,
    string AcademicYear,
    decimal TotalObtained,
    decimal TotalMax,
    decimal Percentage,
    string Grade,
    string ResultStatus,
    int? Rank
);

// ── Teacher Exit & FNF DTOs ──────────────────────────────────────────

public record TeacherFnFPreviewDto(
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    string? PhoneNumber,
    string? Email,
    string? Designation,
    DateTime JoiningDate,
    decimal BasicSalary,
    decimal GrossMonthlySalary,
    decimal PerDayRate,
    int FinalMonthPresentDays,
    decimal SuggestedUnpaidSalary,
    decimal OutstandingAdvanceBalance,
    int PendingLibraryBooksCount,
    decimal PendingLibraryFines,
    int ActiveBatchesCount,
    int AssignedSectionsCount,
    List<string> ActiveAssignmentNames,
    bool HasActiveLoginAccount,
    string? LoginUsername,
    // Transport clearance
    bool IsTransportStaff = false,
    string? TransportRouteName = null,
    string? TransportStopName = null,
    Guid? TransportAllocationId = null,
    // Hostel clearance
    bool IsHostelResident = false,
    string? HostelBedCode = null,
    string? HostelRoomNumber = null,
    Guid? HostelAllocationId = null,
    // Final month salary check & FNF status
    bool IsFinalMonthSalaryPaid = false,
    string? FinalMonthSalaryReceiptNumber = null,
    decimal FinalMonthSalaryPaidAmount = 0,
    DateTime? FinalMonthSalaryPaymentDate = null,
    bool IsFnFAlreadySettled = false,
    // Dynamic Leave Encashment & Notice Shortfall calculation
    decimal AvailableEarnedLeaveDays = 0,
    decimal EarnedLeaveEncashmentAmount = 0,
    int NoticePeriodRequiredDays = 30,
    int NoticeServedDays = 0,
    int NoticeShortfallDays = 0,
    decimal NoticeShortfallAmount = 0,
    Guid? BranchId = null,
    string? BranchName = null
);

public record CreateTeacherFnFRequestDto(
    Guid TeacherId,
    DateTime ResignationDate,
    DateTime LastWorkingDate,
    string ReasonForLeaving,
    string? Remarks,
    bool AcademicClearance,
    bool LibraryClearance,
    bool AssetClearance,
    bool HostelClearance,
    bool TransportClearance,
    int WorkingDaysInFinalMonth,
    decimal UnpaidSalary,
    decimal EarnedLeaveEncashment,
    decimal GratuityOrBonus,
    decimal OtherAdditions,
    decimal PendingAdvanceDeduction,
    decimal NoticeShortfallDeduction,
    decimal LibraryDuesDeduction,
    decimal AssetLossDeduction,
    decimal OtherDeductions,
    string? PaymentMode,
    string? PaymentReference,
    bool FinalizeNow = true
);

public record TeacherFnFSettlementDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    string? Designation,
    DateTime JoiningDate,
    DateTime ResignationDate,
    DateTime LastWorkingDate,
    string ReasonForLeaving,
    string? Remarks,
    bool AcademicClearance,
    bool LibraryClearance,
    bool AssetClearance,
    bool HostelClearance,
    bool AllClearancesApproved,
    string? ClearanceApprovedBy,
    int WorkingDaysInFinalMonth,
    decimal PerDaySalaryRate,
    decimal UnpaidSalary,
    decimal EarnedLeaveEncashment,
    decimal GratuityOrBonus,
    decimal OtherAdditions,
    decimal TotalEarnings,
    decimal PendingAdvanceDeduction,
    decimal NoticeShortfallDeduction,
    decimal LibraryDuesDeduction,
    decimal AssetLossDeduction,
    decimal OtherDeductions,
    decimal TotalDeductions,
    decimal NetPayableAmount,
    string Status,
    DateTime? SettlementDate,
    string? PaymentMode,
    string? PaymentReference,
    string SettlementVoucherNo,
    bool RelievingLetterIssued,
    bool ExperienceCertificateIssued,
    DateTime CreatedAt
);

// ==========================================
// TEACHER MODULE PART 2 DTOs
// ==========================================

public record TeacherSubstitutionDto(
    Guid Id,
    DateTime SubstitutionDate,
    Guid OriginalTeacherId,
    string OriginalTeacherName,
    string OriginalTeacherCode,
    Guid SubstituteTeacherId,
    string SubstituteTeacherName,
    string SubstituteTeacherCode,
    Guid? BatchId,
    string? BatchName,
    Guid? ClassSectionId,
    string? ClassSectionName,
    Guid? SubjectId,
    string? SubjectName,
    string TimeSlot,
    string? RoomNumber,
    string? TopicToCover,
    string? Reason,
    string Status,
    decimal ProxyAllowance,
    string? Remarks,
    string? AssignedBy,
    DateTime CreatedAt
);

public record CreateTeacherSubstitutionDto(
    DateTime SubstitutionDate,
    Guid OriginalTeacherId,
    Guid SubstituteTeacherId,
    Guid? BatchId,
    Guid? ClassSectionId,
    Guid? SubjectId,
    string? SubjectName,
    string TimeSlot,
    string? RoomNumber,
    string? TopicToCover,
    string? Reason,
    decimal ProxyAllowance = 0,
    string? Remarks = null
);

public record UpdateTeacherSubstitutionDto(
    string Status,
    string? Remarks,
    decimal? ProxyAllowance
);

public record TeacherLessonPlanDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string TeacherCode,
    DateTime PlanDate,
    Guid? BatchId,
    string? BatchName,
    Guid? ClassSectionId,
    string? ClassSectionName,
    Guid? SubjectId,
    string SubjectName,
    string ChapterTopic,
    string? LearningObjectives,
    string? TeachingMethodology,
    string? HomeworkAssigned,
    string Status,
    string? CompletionPercentage,
    string? StudentResponse,
    string? Remarks,
    string? PrincipalFeedback,
    DateTime CreatedAt
);

public record CreateTeacherLessonPlanDto(
    Guid TeacherId,
    DateTime PlanDate,
    Guid? BatchId,
    Guid? ClassSectionId,
    Guid? SubjectId,
    string SubjectName,
    string ChapterTopic,
    string? LearningObjectives,
    string? TeachingMethodology,
    string? HomeworkAssigned,
    string Status = "Completed",
    string? CompletionPercentage = "100%",
    string? StudentResponse = null,
    string? Remarks = null
);

public record UpdateTeacherLessonPlanDto(
    string? ChapterTopic,
    string? LearningObjectives,
    string? HomeworkAssigned,
    string? Status,
    string? CompletionPercentage,
    string? StudentResponse,
    string? Remarks,
    string? PrincipalFeedback,
    Guid? SubjectId = null,
    string? SubjectName = null,
    Guid? BatchId = null,
    Guid? ClassSectionId = null
);

public record TeacherDocumentDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string DocumentType,
    string Title,
    string? DocumentNumber,
    string? FileUrl,
    string? FileName,
    string VerificationStatus,
    string? VerifiedBy,
    DateTime? VerifiedAt,
    DateTime? ExpiryDate,
    string? Remarks,
    DateTime CreatedAt
);

public record CreateTeacherDocumentDto(
    string DocumentType,
    string Title,
    string? DocumentNumber,
    string? FileUrl,
    string? FileName,
    DateTime? ExpiryDate,
    string? Remarks
);

public record VerifyTeacherDocumentDto(
    string VerificationStatus,
    string? Remarks
);

public record TeacherIdCardDto(
    Guid Id,
    string FullName,
    string EmployeeCode,
    string? Designation,
    string? Specialization,
    string? Qualification,
    string PhoneNumber,
    string? EmergencyContact,
    string? BloodGroup,
    string? Email,
    string? Address,
    DateTime JoiningDate,
    string? PhotoUrl,
    string InstitutionName,
    string? BranchName,
    string? InstitutionAddress,
    string? InstitutionPhone,
    string? AffiliationCode,
    string QrCodeData,
    string? InstitutionLogo = null
);

// =========================================================================
// TRANSPORT MODULE DTOs
// =========================================================================

public record TransportOverviewDto(
    int TotalVehicles,
    int ActiveRoutes,
    int TotalStudentAllocations,
    int TotalTeacherAllocations,
    int TodayBusDepartures,
    int ExpiredDocumentAlerts
);

public record TransportDriverDto(
    Guid Id,
    string FullName,
    string PhoneNumber,
    string? EmergencyPhone,
    string LicenseNumber,
    DateTime? LicenseExpiry,
    string? AadhaarNumber,
    string? Address,
    string? PhotoUrl,
    bool IsActive,
    DateTime CreatedAt,
    int AssignedVehicleCount = 0
);

public record CreateTransportDriverDto(
    string FullName,
    string PhoneNumber,
    string? EmergencyPhone,
    string LicenseNumber,
    DateTime? LicenseExpiry,
    string? AadhaarNumber,
    string? Address,
    string? PhotoUrl = null
);

public record TransportVehicleDto(
    Guid Id,
    string VehicleNumber,
    string VehicleType,
    int TotalCapacity,
    string? Model,
    string? Color,
    Guid? DriverId,
    string? DriverName,
    string? DriverPhone,
    string? ConductorName,
    string? ConductorPhone,
    string? GpsDeviceId,
    DateTime? InsuranceExpiry,
    DateTime? FitnessExpiry,
    DateTime? PollutionExpiry,
    bool IsActive,
    DateTime CreatedAt,
    int AllocatedPassengers = 0,
    bool InsuranceExpiringSoon = false,
    bool FitnessExpiringSoon = false
);

public record CreateTransportVehicleDto(
    string VehicleNumber,
    string VehicleType,
    int TotalCapacity,
    string? Model,
    string? Color,
    Guid? DriverId,
    string? ConductorName,
    string? ConductorPhone,
    string? GpsDeviceId,
    DateTime? InsuranceExpiry,
    DateTime? FitnessExpiry,
    DateTime? PollutionExpiry
);

public record TransportRouteDto(
    Guid Id,
    string RouteCode,
    string RouteName,
    string StartPoint,
    string EndPoint,
    Guid? VehicleId,
    string? VehicleNumber,
    string? DriverName,
    string? DriverPhone,
    string? Description,
    string MorningDepartureTime,
    string EveningDepartureTime,
    bool IsActive,
    DateTime CreatedAt,
    int StopCount = 0,
    int TotalAllocations = 0,
    List<TransportRouteStopDto>? Stops = null
);

public record CreateTransportRouteDto(
    string RouteCode,
    string RouteName,
    string StartPoint,
    string EndPoint,
    Guid? VehicleId,
    string? Description,
    string MorningDepartureTime,
    string EveningDepartureTime
);

public record TransportRouteStopDto(
    Guid Id,
    Guid RouteId,
    string RouteName,
    string StopName,
    int StopOrder,
    string? PickupTime,
    string? DropTime,
    decimal MonthlyFare,
    decimal? QuarterlyFare,
    decimal? HalfYearlyFare,
    decimal? AnnualFare,
    string? Landmark,
    decimal? DistanceKm,
    bool IsActive,
    int AllocationCount = 0
);

public record CreateTransportRouteStopDto(
    Guid RouteId,
    string StopName,
    int StopOrder,
    string? PickupTime,
    string? DropTime,
    decimal MonthlyFare,
    decimal? QuarterlyFare,
    decimal? HalfYearlyFare,
    decimal? AnnualFare,
    string? Landmark,
    decimal? DistanceKm
);

public record TransportAllocationDto(
    Guid Id,
    string MemberType,
    Guid? StudentId,
    string? StudentName,
    string? StudentRollNumber,
    string? StudentClass,
    Guid? TeacherId,
    string? TeacherName,
    string? TeacherEmployeeCode,
    Guid RouteId,
    string RouteName,
    string RouteCode,
    Guid RouteStopId,
    string StopName,
    string? PickupTime,
    string? DropTime,
    Guid? VehicleId,
    string? VehicleNumber,
    string PickupDropType,
    decimal MonthlyFare,
    bool IsFreeAllocation,
    DateTime EffectiveFrom,
    DateTime? EffectiveTo,
    string Status,
    string? Remarks,
    DateTime CreatedAt,
    string? StudentBatch = null,
    string? AdmissionNumber = null
);

public record CreateTransportAllocationDto(
    string MemberType,
    Guid? StudentId,
    Guid? TeacherId,
    Guid RouteId,
    Guid RouteStopId,
    Guid? VehicleId,
    string PickupDropType,
    decimal MonthlyFare,
    bool IsFreeAllocation,
    DateTime EffectiveFrom,
    string? Remarks = null
);

public record TransportBusPassDto(
    Guid AllocationId,
    string MemberType,
    string MemberName,
    string? RollOrEmployeeCode,
    string? ClassName,
    string? PhotoUrl,
    string? ParentOrContactPhone,
    string RouteName,
    string RouteCode,
    string StopName,
    string? PickupTime,
    string? DropTime,
    string VehicleNumber,
    string? DriverName,
    string? DriverPhone,
    string PickupDropType,
    DateTime EffectiveFrom,
    string InstitutionName,
    string? BranchName,
    string QrCodeData
);

public record BusBoardingManifestDto(
    Guid RouteId,
    string RouteCode,
    string RouteName,
    string VehicleNumber,
    string? DriverName,
    string? DriverPhone,
    string? ConductorName,
    string ManifestDate,
    string DepartureType,
    int TotalPassengers,
    List<BusBoardingManifestRowDto> Passengers
);

public record BusBoardingManifestRowDto(
    int SrNo,
    string MemberType,
    string Name,
    string? Code,
    string? ClassName,
    string StopName,
    string? PickupTime,
    string? ParentPhone,
    bool IsPresent = false,
    bool IsBoarded = false,
    string Status = "Pending",
    Guid? StudentId = null,
    Guid? TeacherId = null,
    DateTime? BoardedAt = null,
    DateTime? DroppedAt = null,
    string? LastUpdatedFormatted = null
);

public record TapBoardingRequestDto(
    Guid RouteId,
    string DepartureType, // "Morning" | "Evening"
    string MemberType,    // "Student" | "Teacher"
    Guid? StudentId,
    Guid? TeacherId,
    string PassengerName,
    string? PassengerCode,
    string StopName,
    string Status,        // "Boarded" | "Dropped" | "Absent" | "Pending"
    bool SendWhatsAppAlert = true,
    string? Remarks = null
);

public record TapBoardingResponseDto(
    bool Success,
    string Status,
    string DepartureType,
    DateTime Timestamp,
    string TimeFormatted,
    string PassengerName,
    string StopName,
    bool WhatsAppSent,
    string Message
);

public record LiveTransportFleetTrackerDto(
    DateTime TrackerDate,
    string DateFormatted,
    int ActiveBusesCount,
    int TotalCommutersToday,
    int MorningBoardedCount,
    int MorningAbsentCount,
    int EveningBoardedCount,
    int EveningDroppedCount,
    int EveningAbsentCount,
    List<LiveRouteProgressDto> Routes,
    List<LiveBoardingFeedItemDto> RecentFeed
);

public record LiveRouteProgressDto(
    Guid RouteId,
    string RouteCode,
    string RouteName,
    string VehicleNumber,
    string? DriverName,
    string? DriverPhone,
    string? ConductorName,
    int TotalPassengers,
    int MorningBoarded,
    int MorningAbsent,
    int EveningBoarded,
    int EveningDropped,
    int EveningAbsent,
    string? LastActivityStop,
    DateTime? LastActivityAt,
    string? LastActivityTimeFormatted,
    double? Latitude = null,
    double? Longitude = null,
    double? Speed = null,
    double? Heading = null,
    double? Accuracy = null,
    bool IsLiveGps = false,
    DateTime? GpsUpdatedAt = null
);

public record UpdateRouteLiveLocationDto(
    double Latitude,
    double Longitude,
    double? Speed,
    double? Heading,
    double? Accuracy,
    string? DeviceType = "DriverMobile"
);

public class HardwareGpsTelemetryDto
{
    // Identification
    [JsonPropertyName("deviceId")]
    public string? DeviceId { get; set; }

    [JsonPropertyName("imei")]
    public string? Imei { get; set; }

    [JsonPropertyName("trackerId")]
    public string? TrackerId { get; set; }

    [JsonPropertyName("vehicleNumber")]
    public string? VehicleNumber { get; set; }

    // Coordinates
    [JsonPropertyName("latitude")]
    public double? Latitude { get; set; }

    [JsonPropertyName("lat")]
    public double? Lat { get; set; }

    [JsonPropertyName("longitude")]
    public double? Longitude { get; set; }

    [JsonPropertyName("lng")]
    public double? Lng { get; set; }

    [JsonPropertyName("lon")]
    public double? Lon { get; set; }

    // Telemetry
    [JsonPropertyName("speed")]
    public double? Speed { get; set; }

    [JsonPropertyName("heading")]
    public double? Heading { get; set; }

    [JsonPropertyName("course")]
    public double? Course { get; set; }

    [JsonPropertyName("bearing")]
    public double? Bearing { get; set; }

    [JsonPropertyName("altitude")]
    public double? Altitude { get; set; }

    [JsonPropertyName("accuracy")]
    public double? Accuracy { get; set; }

    // Hardware Status
    [JsonPropertyName("ignition")]
    public object? Ignition { get; set; }

    [JsonPropertyName("battery")]
    public double? Battery { get; set; }

    [JsonPropertyName("timestamp")]
    public object? Timestamp { get; set; }

    [JsonPropertyName("deviceModel")]
    public string? DeviceModel { get; set; }

    [JsonPropertyName("protocol")]
    public string? Protocol { get; set; }

    public string? ResolveDeviceId() =>
        !string.IsNullOrWhiteSpace(DeviceId) ? DeviceId.Trim() :
        !string.IsNullOrWhiteSpace(Imei) ? Imei.Trim() :
        !string.IsNullOrWhiteSpace(TrackerId) ? TrackerId.Trim() : null;

    public double? ResolveLatitude() => Latitude ?? Lat;
    public double? ResolveLongitude() => Longitude ?? Lng ?? Lon;
    public double? ResolveHeading() => Heading ?? Course ?? Bearing;
}

public record RouteLiveLocationDto(
    Guid RouteId,
    string RouteCode,
    string RouteName,
    string VehicleNumber,
    string? DriverName,
    double Latitude,
    double Longitude,
    double? Speed,
    double? Heading,
    double? Accuracy,
    string DeviceType,
    DateTime UpdatedAtUtc,
    string UpdatedAtFormatted,
    bool IsLive,
    int SecondsAgo
);

public record LiveBoardingFeedItemDto(
    Guid Id,
    string PassengerName,
    string? PassengerCode,
    string? ClassOrBatch,
    string RouteCode,
    string StopName,
    string Action,
    string DepartureType,
    DateTime Timestamp,
    string TimeFormatted,
    string? MarkedBy
);

public record StudentLiveTransportStatusDto(
    bool HasTransport,
    Guid? StudentId,
    string? StudentName,
    string? StudentCode,
    string? ClassOrBatch,
    Guid? RouteId,
    string? RouteCode,
    string? RouteName,
    string? VehicleNumber,
    string? DriverName,
    string? DriverPhone,
    string? ConductorName,
    string? StopName,
    string? ScheduledPickupTime,
    string? ScheduledDropTime,
    string MorningStatus, // "Pending" | "Boarded" | "Absent" | "NotEnrolled"
    DateTime? MorningBoardedAt,
    string? MorningBoardedAtFormatted,
    string EveningStatus, // "Pending" | "Boarded" | "Dropped" | "Absent" | "NotEnrolled"
    DateTime? EveningBoardedAt,
    DateTime? EveningDroppedAt,
    string? EveningTimeFormatted,
    string? LastMarkedBy
);

public record SaveBoardingAttendanceDto(
    Guid RouteId,
    string DepartureType,
    List<BoardingPassengerStatusDto> Passengers,
    bool SendWhatsAppAlerts = false,
    string? Remarks = null
);

public record BoardingPassengerStatusDto(
    string MemberType,
    string Name,
    string? Code,
    string StopName,
    bool IsBoarded,
    string? Phone
);

public record NotifyBoardingParentsDto(
    Guid RouteId,
    string DepartureType,
    List<BoardingPassengerStatusDto> Passengers
);

public record VerifyPassQrRequestDto(
    string QrPayload
);

public record CampusGatePassDto(
    Guid Id,
    string PassType,
    string PassNumber,
    Guid? StudentId,
    string? StudentName,
    string? StudentRollNumber,
    string? StudentClass,
    Guid? TeacherId,
    string? TeacherName,
    string? TeacherCode,
    Guid? VehicleId,
    string? VehicleNumber,
    string? PersonName,
    string? ContactNumber,
    string? Purpose,
    DateTime OutDateTime,
    DateTime? ExpectedInDateTime,
    DateTime? ActualInDateTime,
    string? ApprovedBy,
    string? SecurityGuardName,
    int? PassengerCount,
    string Status,
    string? Remarks,
    DateTime CreatedAt
);

public record CreateCampusGatePassDto(
    string PassType,
    Guid? StudentId,
    Guid? TeacherId,
    Guid? VehicleId,
    string? PersonName,
    string? ContactNumber,
    string? Purpose,
    DateTime OutDateTime,
    DateTime? ExpectedInDateTime,
    string? ApprovedBy,
    string? SecurityGuardName,
    int? PassengerCount = null,
    string? Remarks = null
);

// =========================================================================
// AUTOMATION PRO & SYSTEM ENGINE DTOS
// =========================================================================

public record AutomationSettingsDto(
    Guid? Id,
    Guid TenantId,
    bool WhatsAppFeeReceiptsEnabled,
    bool DailyAbsenteeAlertEnabled,
    string DailyAbsenteeAlertTime,
    DateTime? LastAbsenteeAlertDate,
    bool FeeDueRemindersEnabled,
    int FeeDueDaysPrior,
    DateTime? LastFeeReminderDate,
    bool FeeDueVoiceNoteEnabled = true,
    int FeeDueReminderDayOfMonth = 10,
    string FeeDueVoiceGender = "Female",
    string? WhatsAppCloudApiToken = null,
    string? WhatsAppPhoneNumberId = null,
    string? WhatsAppBusinessAccountId = null,
    bool BiometricSyncEnabled = true,
    DateTime? LastBiometricSyncAt = null,
    bool LateFeeAutoComputeEnabled = true,
    decimal LateFeeDailyRate = 10,
    int LateFeeGraceDays = 0,
    string LateFineMode = "MonthlySlab",
    int LateFineDueCutoffDay = 10,
    decimal LateFineAmount = 50.00m,
    string? ReceiptFooterNoteEnglish = null,
    string? ReceiptFooterNoteHindi = null,
    bool ShowFooterNoteOnReceipt = true,
    bool ShowFooterNoteOnDueSlip = true,
    bool AutoPilotFeeInvoicingEnabled = false,
    int AutoPilotInvoicingDayOfMonth = 25,
    DateTime? LastAutoPilotInvoicingRun = null,
    int AdmissionCutoffDay = 20,
    string AdmissionRolloverPolicy = "NextMonthFull",
    int FinancialYearStartMonth = 4,
    DateTime? UpdatedAt = null,
    int FeeDueReminderStartDay = 5,
    int FeeDueReminderEndDay = 10,
    int WhatsAppDailyMessageLimit = 250,
    string? WhatsAppFeeReminderTemplateName = null,
    string? WhatsAppFeeReminderTemplateLanguage = "en_US",
    string FeeDueReminderStartTime = "09:00",
    string FeeDueReminderEndTime = "11:00",
    string FeeDueReminderFrequencyMode = "OncePerWindow",
    string AutoPilotInvoicingTime = "22:00"
);

public record SaveAutomationSettingsDto(
    bool WhatsAppFeeReceiptsEnabled,
    bool DailyAbsenteeAlertEnabled,
    string DailyAbsenteeAlertTime,
    bool FeeDueRemindersEnabled,
    int FeeDueDaysPrior,
    bool BiometricSyncEnabled,
    bool LateFeeAutoComputeEnabled,
    decimal LateFeeDailyRate,
    int LateFeeGraceDays,
    bool AutoPilotFeeInvoicingEnabled = false,
    int AutoPilotInvoicingDayOfMonth = 25,
    int AdmissionCutoffDay = 20,
    string AdmissionRolloverPolicy = "NextMonthFull",
    int FinancialYearStartMonth = 4,
    bool FeeDueVoiceNoteEnabled = true,
    int FeeDueReminderDayOfMonth = 10,
    string FeeDueVoiceGender = "Female",
    string? WhatsAppCloudApiToken = null,
    string? WhatsAppPhoneNumberId = null,
    string? WhatsAppBusinessAccountId = null,
    string LateFineMode = "MonthlySlab",
    int LateFineDueCutoffDay = 10,
    decimal LateFineAmount = 50.00m,
    string? ReceiptFooterNoteEnglish = null,
    string? ReceiptFooterNoteHindi = null,
    bool ShowFooterNoteOnReceipt = true,
    bool ShowFooterNoteOnDueSlip = true,
    int? FeeDueReminderStartDay = null,
    int? FeeDueReminderEndDay = null,
    int? WhatsAppDailyMessageLimit = null,
    string? WhatsAppFeeReminderTemplateName = null,
    string? WhatsAppFeeReminderTemplateLanguage = null,
    string? FeeDueReminderStartTime = null,
    string? FeeDueReminderEndTime = null,
    string? FeeDueReminderFrequencyMode = null,
    string? AutoPilotInvoicingTime = null
);

public record TenantWhatsAppAutomationDto(
    Guid TenantId,
    string? WhatsAppPhoneNumberId,
    string? WhatsAppBusinessAccountId,
    bool HasPermanentToken,
    bool FeeDueRemindersEnabled,
    bool FeeDueVoiceNoteEnabled,
    int FeeDueReminderStartDay,
    int FeeDueReminderEndDay,
    int WhatsAppDailyMessageLimit,
    string? WhatsAppFeeReminderTemplateName,
    string WhatsAppFeeReminderTemplateLanguage,
    int SentLast24Hours,
    bool WhatsAppFeeReceiptsEnabled = true,
    bool DailyAbsenteeAlertEnabled = true,
    string? WhatsAppAbsentAlertTemplateName = null,
    string WhatsAppAbsentAlertTemplateLanguage = "en",
    string? WhatsAppFeeReceiptTemplateName = null,
    string WhatsAppFeeReceiptTemplateLanguage = "en",
    bool SkipSundaysForWhatsApp = true,
    string? WhatsAppFeeReceiptLinkTemplateName = null,
    string WhatsAppFeeReceiptLinkTemplateLanguage = "en",
    string? WhatsAppFeeDueVoiceTemplateName = null,
    string WhatsAppFeeDueVoiceTemplateLanguage = "en",
    string? WhatsAppAutoPilotInvoiceTemplateName = null,
    string WhatsAppAutoPilotInvoiceTemplateLanguage = "en",
    bool WhatsAppFeeReceiptLinkEnabled = true,
    bool WhatsAppAutoPilotInvoiceAlertEnabled = true,
    bool WhatsAppDemandBillOnPrintEnabled = false,
    string? WhatsAppDemandBillTemplateName = null,
    string WhatsAppDemandBillTemplateLanguage = "en",
    string? WhatsAppCloudApiToken = null,
    string FeeDueReminderStartTime = "09:00",
    string FeeDueReminderEndTime = "11:00",
    string FeeDueReminderFrequencyMode = "OncePerWindow",
    string AutoPilotInvoicingTime = "22:00"
);

public record UpdateTenantWhatsAppAutomationDto(
    string? WhatsAppPhoneNumberId,
    string? WhatsAppBusinessAccountId,
    string? WhatsAppCloudApiToken,
    bool FeeDueRemindersEnabled,
    bool FeeDueVoiceNoteEnabled,
    int FeeDueReminderStartDay,
    int FeeDueReminderEndDay,
    int WhatsAppDailyMessageLimit,
    string? WhatsAppFeeReminderTemplateName,
    string? WhatsAppFeeReminderTemplateLanguage,
    bool WhatsAppFeeReceiptsEnabled = true,
    bool DailyAbsenteeAlertEnabled = true,
    string? WhatsAppAbsentAlertTemplateName = null,
    string? WhatsAppAbsentAlertTemplateLanguage = "en",
    string? WhatsAppFeeReceiptTemplateName = null,
    string? WhatsAppFeeReceiptTemplateLanguage = "en",
    bool SkipSundaysForWhatsApp = true,
    string? WhatsAppFeeReceiptLinkTemplateName = null,
    string? WhatsAppFeeReceiptLinkTemplateLanguage = "en",
    string? WhatsAppFeeDueVoiceTemplateName = null,
    string? WhatsAppFeeDueVoiceTemplateLanguage = "en",
    string? WhatsAppAutoPilotInvoiceTemplateName = null,
    string? WhatsAppAutoPilotInvoiceTemplateLanguage = "en",
    bool WhatsAppFeeReceiptLinkEnabled = true,
    bool WhatsAppAutoPilotInvoiceAlertEnabled = true,
    bool WhatsAppDemandBillOnPrintEnabled = false,
    string? WhatsAppDemandBillTemplateName = null,
    string? WhatsAppDemandBillTemplateLanguage = "en",
    string? FeeDueReminderStartTime = null,
    string? FeeDueReminderEndTime = null,
    string? FeeDueReminderFrequencyMode = null,
    string? AutoPilotInvoicingTime = null
);

public record SendBulkDemandBillsWhatsAppRequest(
    List<Guid> StudentIds,
    string CycleType = "Monthly",
    int? Year = null,
    int? Month = null,
    int? Quarter = null,
    int? HalfYear = null,
    bool IncludeArrears = true,
    string? Division = null,
    Guid? BranchId = null
);

public record SendBulkDemandBillsWhatsAppResultDto(
    bool Enabled,
    int TotalStudents,
    int UniqueFamilies,
    int SentCount,
    int SkippedNoPhoneCount,
    int FailedCount,
    string Message,
    int SkippedAlreadySentCount = 0
);

public record RunAutomationJobResultDto(
    string JobName,
    bool Success,
    string Message,
    int ProcessedCount,
    DateTime ExecutedAt,
    List<string>? Details = null
);

// =========================================================================
// FINANCE, PROFIT & LOSS, BALANCE SHEET & EXPENSE DTOS
// =========================================================================

public record ExpenseCategoryDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string Name,
    string Code,
    string? Description,
    bool IsActive,
    int SortOrder,
    int VoucherCount,
    decimal TotalSpent
);

public record CreateExpenseCategoryDto(
    string Name,
    string Code,
    string? Description,
    Guid? BranchId = null,
    int SortOrder = 0
);

public record ExpenseVoucherDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string VoucherNo,
    DateTime ExpenseDate,
    Guid ExpenseCategoryId,
    string CategoryName,
    string CategoryCode,
    string Title,
    decimal Amount,
    ExpensePaymentMode PaymentMode,
    string? VendorName,
    string? BillInvoiceNo,
    string? Description,
    string? ReceiptAttachmentUrl,
    Guid? CreatedByUserId,
    string? CreatedByUserName,
    DateTime CreatedAt
);

public record PagedExpenseResultDto(
    List<ExpenseVoucherDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int TotalPages,
    decimal TotalFilteredAmount,
    decimal TotalCashAmount,
    decimal TotalBankAmount
);

public record CreateExpenseVoucherDto(
    DateTime ExpenseDate,
    Guid ExpenseCategoryId,
    string Title,
    decimal Amount,
    ExpensePaymentMode PaymentMode,
    string? VendorName,
    string? BillInvoiceNo,
    string? Description,
    string? ReceiptAttachmentUrl,
    Guid? BranchId = null
);

public record UpdateExpenseVoucherDto(
    DateTime ExpenseDate,
    Guid ExpenseCategoryId,
    string Title,
    decimal Amount,
    ExpensePaymentMode PaymentMode,
    string? VendorName,
    string? BillInvoiceNo,
    string? Description,
    string? ReceiptAttachmentUrl,
    Guid? BranchId = null
);

public record AccountLedgerDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string AccountCode,
    string AccountName,
    AccountType AccountType,
    AccountSubType SubType,
    decimal OpeningBalance,
    decimal CurrentBalance,
    string? Description,
    bool IsActive,
    bool IsDefault
);

public record PagedLedgerResultDto(
    List<AccountLedgerDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int TotalPages,
    decimal TotalFilteredBalance,
    decimal TotalAssetsValuation,
    decimal TotalLiabilitiesValuation,
    decimal TotalEquityValuation,
    int AssetCount,
    int LiabilityCount,
    int EquityCount
);

public record CreateAccountLedgerDto(
    string AccountCode,
    string AccountName,
    AccountType AccountType,
    AccountSubType SubType,
    decimal OpeningBalance,
    string? Description,
    Guid? BranchId = null
);

public record UpdateAccountLedgerDto(
    string AccountCode,
    string AccountName,
    AccountType AccountType,
    AccountSubType SubType,
    decimal OpeningBalance,
    string? Description,
    bool IsActive
);

// ─── Profit & Loss (Income & Expenditure) Models ────────────────
public record IncomeHeadSummaryDto(
    string Category,
    string HeadName,
    decimal Amount,
    decimal PercentageOfTotal,
    string Division = "Consolidated"
);

public record ExpenseHeadSummaryDto(
    string Category,
    string HeadName,
    decimal Amount,
    decimal PercentageOfTotal,
    bool IsPayroll = false
);

public record MonthlySurplusTrendDto(
    string MonthName,
    int Month,
    int Year,
    decimal TotalIncome,
    decimal TotalExpense,
    decimal NetSurplus,
    decimal RealizedCollections = 0m
);

public record ProfitLossReportDto(
    DateTime FromDate,
    DateTime ToDate,
    string FinancialYear,
    Guid? BranchId,
    string BranchName,
    decimal TotalDirectIncome,
    decimal TotalPayrollExpense,
    decimal TotalOperatingExpense,
    decimal TotalExpense,
    decimal NetProfitOrLoss,
    decimal ProfitMarginPercentage,
    bool IsSurplus,
    List<IncomeHeadSummaryDto> Incomes,
    List<ExpenseHeadSummaryDto> Expenses,
    List<MonthlySurplusTrendDto> MonthlyTrends,
    string AcademicScope = "All",
    decimal RealizedCashCollections = 0m,
    decimal AccruedFeeReceivables = 0m,
    decimal LibraryFinesIncome = 0m
);

// ─── Balance Sheet Models ───────────────────────────────────────
public record BalanceSheetItemDto(
    string Code,
    string Title,
    decimal Amount,
    string Category,
    bool IsDynamic = false,
    string? Note = null
);

public record BalanceSheetGroupDto(
    string GroupName,
    decimal TotalAmount,
    List<BalanceSheetItemDto> Items
);

public record BalanceSheetReportDto(
    DateTime AsOfDate,
    Guid? BranchId,
    string BranchName,
    BalanceSheetGroupDto CurrentAssets,
    BalanceSheetGroupDto FixedAssets,
    decimal TotalAssets,
    BalanceSheetGroupDto CurrentLiabilities,
    BalanceSheetGroupDto LongTermLiabilities,
    BalanceSheetGroupDto EquityAndCapital,
    decimal TotalLiabilitiesAndEquity,
    decimal Difference,
    bool IsBalanced,
    decimal CurrentPeriodProfit,
    string AcademicScope = "All",
    decimal RealizedCashBalance = 0m,
    decimal AccountsReceivableTotal = 0m,
    decimal StaffAdvancesTotal = 0m
);

// ─── Finance Overview KPI DTO ──────────────────────────────────
public record FinanceDashboardKpiDto(
    decimal TotalIncomeThisMonth,
    decimal TotalExpenseThisMonth,
    decimal NetSurplusThisMonth,
    decimal TotalFeeDuesOutstanding,
    decimal CashInHandBalance,
    decimal BankAccountsBalance,
    decimal CurrentFinancialYearRevenue,
    decimal CurrentFinancialYearExpense,
    decimal CurrentFinancialYearSurplus
);

// ─── Day Book (दैनिक रोकड़ / रोजनामचा बही) DTOs ──────────────────────────────
public record DayBookLineItemDto(
    string Label,
    string? SubLabel,
    decimal? Quantity,
    string? Unit,
    decimal? UnitPrice,
    decimal Amount,
    string? Tag = null
);

public class DayBookTransactionDto
{
    public string Id { get; set; } = string.Empty;
    public DateTime Timestamp { get; set; }
    public string VoucherNumber { get; set; } = string.Empty;
    public string VoucherType { get; set; } = "Receipt"; // "Receipt", "Payment", "Purchase"
    public string Category { get; set; } = "General"; // "Fees", "Expenses", "Inventory", "Payroll", "StoreSales", "Library", "Refunds"
    public string AccountHead { get; set; } = string.Empty;
    public string Particulars { get; set; } = string.Empty;
    public string Division { get; set; } = "General"; // "School", "Coaching", "Integrated", "General"
    public string PaymentMode { get; set; } = "Cash"; // "Cash", "UPI / Online", "Bank Transfer", "Cheque", "Credit (Pending)"
    public string? ReferenceNumber { get; set; }
    public decimal DebitAmount { get; set; } // Outflow (₹)
    public decimal CreditAmount { get; set; } // Inflow (₹)
    public decimal RunningBalance { get; set; }
    public string? PayeeOrPayerName { get; set; }
    public string? Remarks { get; set; }
    public string? CreatedBy { get; set; }
    public bool IsNonCash { get; set; } = false;
    public decimal? MemoAmount { get; set; }
    public decimal? TotalUnits { get; set; }
    public int? ItemCount { get; set; }
    public List<DayBookLineItemDto>? LineItems { get; set; }
}

public record DayBookCategorySummaryDto(
    decimal FeeCollectionTotal,
    int FeeReceiptCount,
    decimal FeeCashTotal,
    decimal FeeBankTotal,
    decimal ExpenseTotal,
    int ExpenseCount,
    decimal ExpenseCashTotal,
    decimal ExpenseBankTotal,
    decimal InventoryPurchaseTotal,
    int InventoryBillCount,
    decimal InventoryTotalUnits,
    decimal InventoryPaidToday,
    decimal InventoryCreditToday,
    decimal PayrollTotal,
    int PayrollCount,
    decimal StoreSalesTotal,
    int StoreSalesCount,
    decimal OtherReceiptsTotal,
    decimal OtherOutflowsTotal
);

public record DayBookDailySummaryDto(
    DateTime Date,
    int ReceiptCount,
    int PaymentCount,
    decimal CashInflow,
    decimal BankInflow,
    decimal TotalInflow,
    decimal CashOutflow,
    decimal BankOutflow,
    decimal TotalOutflow,
    decimal NetCash,
    decimal NetTotal,
    decimal FeeInflow = 0m,
    int FeeCount = 0,
    decimal OtherInflow = 0m,
    decimal ExpenseOutflow = 0m,
    int ExpenseCount = 0,
    decimal InventoryPurchaseTotal = 0m,
    int InventoryBillCount = 0,
    decimal InventoryTotalUnits = 0m,
    decimal InventoryPaidOutflow = 0m,
    decimal PayrollOutflow = 0m,
    int PayrollCount = 0,
    List<DayBookLineItemDto>? InventoryItemsSummary = null
);

public record DayBookOperatorSummaryDto(
    string OperatorName,
    int ReceiptCount,
    int PaymentCount,
    decimal CashInflow,
    decimal BankInflow,
    decimal TotalInflow,
    decimal CashOutflow,
    decimal BankOutflow,
    decimal TotalOutflow,
    decimal NetCashHandover
);

public record DayBookReportDto(
    DateTime Date,
    DateTime? FromDate,
    DateTime? ToDate,
    Guid? BranchId,
    string BranchName,
    decimal OpeningBalance,
    decimal TotalInflow,
    decimal TotalOutflow,
    decimal NetDailyChange,
    decimal ClosingBalance,
    decimal CashInflow,
    decimal BankInflow,
    decimal CashOutflow,
    decimal BankOutflow,
    int TotalTransactions,
    int ReceiptCount,
    int PaymentCount,
    List<DayBookTransactionDto> Transactions,
    string AcademicScope = "All",
    int PageNumber = 1,
    int PageSize = 25,
    int TotalCount = 0,
    int TotalPages = 0,
    List<DayBookDailySummaryDto>? DailySummaries = null,
    List<DayBookOperatorSummaryDto>? OperatorSummaries = null,
    DayBookCategorySummaryDto? CategorySummary = null,
    string CategoryFilter = "All",
    bool HasCoachingSubscription = false,
    bool HasSchoolSubscription = true
);

// ─── School Events, Functions & Celebrations DTOs ──────────────────────
public record SchoolEventDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Title,
    string Category,
    DateTime StartDate,
    DateTime? EndDate,
    string? StartTime,
    string? EndTime,
    string? Venue,
    string? Description,
    string TargetAudience,
    string? BannerUrl,
    string? AttachmentPdfUrl,
    string? ChiefGuestName,
    string? CoordinatorName,
    string Status,
    bool IsActive,
    DateTime CreatedAt,
    int PhotosCount,
    List<EventPhotoDto>? Photos = null
);

public record EventPhotoDto(
    Guid Id,
    Guid EventId,
    string PhotoUrl,
    string? Caption,
    DateTime UploadedAt
);

public record CreateSchoolEventDto(
    string Title,
    string Category,
    DateTime StartDate,
    DateTime? EndDate = null,
    string? StartTime = null,
    string? EndTime = null,
    string? Venue = null,
    string? Description = null,
    string TargetAudience = "All",
    string? BannerBase64 = null,
    string? AttachmentPdfBase64 = null,
    string? ChiefGuestName = null,
    string? CoordinatorName = null,
    Guid? BranchId = null,
    bool SendWhatsAppBroadcast = false
);

public record UpdateSchoolEventDto(
    string Title,
    string Category,
    DateTime StartDate,
    DateTime? EndDate = null,
    string? StartTime = null,
    string? EndTime = null,
    string? Venue = null,
    string? Description = null,
    string TargetAudience = "All",
    string? BannerBase64 = null,
    string? AttachmentPdfBase64 = null,
    string? ChiefGuestName = null,
    string? CoordinatorName = null,
    string Status = "Upcoming",
    bool IsActive = true,
    Guid? BranchId = null
);

public record AddEventPhotosDto(
    List<string> PhotosBase64,
    string? Caption = null
);

public record BirthdayItemDto(
    Guid Id,
    string Name,
    string Role, // "Student" | "Staff"
    string? ClassOrDepartment,
    string? RollNumber,
    string? PhotoUrl,
    DateTime DateOfBirth,
    int AgeTurning,
    string? WhatsAppPhone,
    string BirthdayDateFormatted,
    bool IsToday
);

public record DashboardCelebrationsSummaryDto(
    List<SchoolEventDto> UpcomingEvents,
    List<BirthdayItemDto> TodayBirthdays,
    List<BirthdayItemDto> UpcomingBirthdaysThisWeek,
    List<EventPhotoDto> RecentGalleryHighlights,
    int TotalEventsThisMonth,
    int TotalBirthdaysToday
);

public record CalendarActivityItemDto(
    string Date, // YYYY-MM-DD
    string Type, // "Holiday" | "Event" | "Birthday"
    string Title,
    string? Subtitle,
    string? BadgeColor,
    string? Extra
);

public record ExecutiveCalendarItemDto(
    string Date,
    string Type, // Holiday | Event | Exam | PTM | Birthday | Collection | GoogleCalendar
    string Title,
    string? Subtitle,
    string? BadgeColor,
    string? Description,
    string? TimeLabel,
    string? VenueOrRef,
    string? WhatsAppPhone,
    decimal? Amount,
    int? Count,
    bool IsFromGoogleCalendar = false
);

public record ExecutiveCalendarResponseDto(
    int Year,
    int Month,
    string MonthLabel,
    string TodayIst,
    bool IsGoogleCalendarConnected,
    string? GoogleCalendarId,
    int HolidayCount,
    int EventCount,
    int ExamPtmCount,
    int BirthdayCount,
    int GoogleEventCount,
    decimal MonthCollectionTotal,
    List<ExecutiveCalendarItemDto> Items
);

public record SyncCalendarHolidaysGoogleRequestDto(
    int Year,
    int Month,
    Guid? BranchId = null
);

public record SyncCalendarHolidaysGoogleResultDto(
    bool Success,
    int SyncedCount,
    int FailedCount,
    string Message
);

// =========================================================================
// STUDENT ID CARD & CERTIFICATE DTOs
// =========================================================================

public record StudentIdCardDto(
    Guid Id,
    string StudentName,
    string? AdmissionNumber,
    string? SchoolRollNumber,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? DateOfBirth,
    string? Gender,
    string? BloodGroup,
    string? ParentName,
    string? ParentPhone,
    string? Address,
    string? ProfilePhoto,
    string? AadhaarNumber,
    string? Category,
    string InstitutionName,
    string? BranchName,
    string? InstitutionAddress,
    string? InstitutionPhone,
    string? AffiliationCode,
    string? AcademicYear,
    string QrCodeData
);

public record BonafideCertificateDto(
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? SchoolRollNumber,
    string? ClassName,
    string? SectionName,
    string? AcademicYear,
    string? DateOfBirth,
    string? Gender,
    string? Category,
    string? ParentName,
    string? MotherName,
    string? Address,
    string? ProfilePhoto,
    string? PreviousSchoolName,
    string? BloodGroup,
    string? Religion,
    DateTime AdmissionDate,
    string InstitutionName,
    string? BranchName,
    string? InstitutionAddress,
    string? InstitutionPhone,
    string? PrincipalName,
    string? AffiliationCode,
    string? AffiliationNumber,
    string CertificateType, // "Bonafide" | "Character" | "StudyCertificate"
    string GeneratedOn,
    string? RollNumber = null
);

// =========================================================================
// OPTION B: DIGITAL HOMEWORK & DIARY DTOs
// =========================================================================

public record StudentHomeworkDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid? SubjectId,
    string SubjectName,
    Guid? TeacherId,
    string? TeacherName,
    string Title,
    string Description,
    DateTime AssignedDate,
    DateTime DueDate,
    string? AttachmentUrl,
    string? AttachmentFileName,
    string Status,
    int? EstimatedMinutes,
    DateTime CreatedAt,
    int TotalSubmissions = 0
);

public record CreateStudentHomeworkDto(
    Guid? ClassId,
    Guid? SectionId,
    Guid? BatchId,
    Guid? SubjectId,
    string SubjectName,
    Guid? TeacherId,
    string? TeacherName,
    string Title,
    string Description,
    DateTime AssignedDate,
    DateTime DueDate,
    string? AttachmentUrl,
    string? AttachmentFileName,
    int? EstimatedMinutes
);

public record UpdateStudentHomeworkDto(
    string Title,
    string Description,
    DateTime DueDate,
    string Status,
    string? AttachmentUrl,
    string? AttachmentFileName,
    int? EstimatedMinutes
);

public record HomeworkStatsDto(
    int TotalActive,
    int DueToday,
    int AssignedToday,
    int Completed
);

public record StudentHomeworkSubmissionDto(
    Guid Id,
    Guid HomeworkId,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    DateTime SubmissionDate,
    string? StudentRemarks,
    string SubmissionFileUrl,
    string SubmissionFileName,
    string Status, // Submitted, Reviewed, NeedsCorrection, Approved
    string? TeacherRemarks,
    string? GradeOrMarks,
    DateTime? ReviewedAt,
    string? ReviewedByTeacherName
);

public record SubmitHomeworkRequestDto(
    string SubmissionFileUrl,
    string SubmissionFileName,
    string? StudentRemarks,
    Guid? StudentId = null
);

public record ReviewHomeworkSubmissionDto(
    string Status, // Approved, NeedsCorrection, Reviewed
    string? TeacherRemarks,
    string? GradeOrMarks
);

public record StudentHomeworkWithSubmissionDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid? SubjectId,
    string SubjectName,
    Guid? TeacherId,
    string? TeacherName,
    string Title,
    string Description,
    DateTime AssignedDate,
    DateTime DueDate,
    string? AttachmentUrl,
    string? AttachmentFileName,
    string Status,
    int? EstimatedMinutes,
    DateTime CreatedAt,
    bool IsSubmitted,
    StudentHomeworkSubmissionDto? MySubmission
);

public record ClassStudentSubmissionRosterDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    bool HasSubmitted,
    StudentHomeworkSubmissionDto? Submission
);

// =========================================================================
// DAILY STUDENT CLASSWORK & HOMEWORK DIARY DTOs
// =========================================================================

/// <summary>
/// One C.W./H.W. point. Status (H.W. only): Pending | Completed | Partial | NotDone.
/// TeacherId/TeacherName = teacher who assigned the point (resolved server-side).
/// </summary>
public record DailySubjectTaskItem(
    string Subject,
    string Task,
    Guid? TeacherId = null,
    string? TeacherName = null,
    string? Status = null,
    string? StatusRemark = null,
    DateTime? CheckedAt = null,
    string? CheckedByName = null
);

public record DailyStudentDiaryRowDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    bool IsAbsent,
    List<DailySubjectTaskItem> ClassWork,
    List<DailySubjectTaskItem> HomeWork,
    string? Remarks,
    Guid? DiaryId,
    string AttendanceStatus = "Present",
    string? ParentWhatsAppPhone = null,
    Guid? BatchId = null,
    string? BatchName = null
);

public record DailyDiaryWhatsAppStudentDispatchItem(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? Phone,
    string MessageText
);

public record DailyDiaryWhatsAppDispatchRequestDto(
    DateTime DiaryDate,
    Guid? ClassId,
    Guid? SectionId,
    List<DailyDiaryWhatsAppStudentDispatchItem> Items,
    Guid? BatchId = null
);

public record DailyDiaryWhatsAppDispatchResultDto(
    int TotalRequested,
    int SentCount,
    int SkippedCount,
    List<string> SentRecipients,
    List<string> SkippedRecipients,
    string Message
);

public record DailyStudentDiarySaveItemDto(
    Guid StudentId,
    bool IsAbsent,
    List<DailySubjectTaskItem> ClassWork,
    List<DailySubjectTaskItem> HomeWork,
    string? Remarks,
    string? AttendanceStatus = null
);

public record BulkSaveDailyStudentDiaryDto(
    DateTime DiaryDate,
    Guid? ClassId,
    Guid? SectionId,
    List<DailyStudentDiarySaveItemDto> Items,
    Guid? BatchId = null
);

public record DailyDiaryReportHeaderDto(
    string InstitutionName,
    string SubtitleOrAddress,
    string ReportTitle,
    DateTime DiaryDate,
    string? ClassName,
    string? SectionName,
    List<DailyStudentDiaryRowDto> Rows,
    string? ClassTeacherName = null,
    DateTime? PreviousHwDate = null,
    List<HwPreviousRowDto>? PreviousHw = null,
    string? BatchName = null
);

/// <summary>Previous diary day's H.W. points of one student with their check status (shown on the next report).</summary>
public record HwPreviousRowDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    bool IsAbsent,
    List<DailySubjectTaskItem> HomeWork
);

/// <summary>One date that has H.W. awaiting / already checked (drives the "Check H.W." date picker).</summary>
public record HwCheckDateDto(
    DateTime Date,
    int Students,
    int TotalPoints,
    int CheckedPoints,
    int PendingPoints
);

public record HwStatusUpdateItemDto(
    Guid StudentId,
    string Subject,
    string Task,
    string Status,
    string? Remark = null
);

public record HwStatusUpdateDto(
    DateTime DiaryDate,
    Guid? ClassId,
    Guid? SectionId,
    List<HwStatusUpdateItemDto> Items
);

public record HwAnalyticsStudentDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    int Assigned,
    int Completed,
    int Partial,
    int NotDone,
    int Pending,
    int AbsentExcused,
    double CompletionPercent
);

public record HwAnalyticsSubjectDto(
    string Subject,
    int Assigned,
    int Completed,
    int Partial,
    int NotDone,
    int Pending,
    double CompletionPercent
);

public record HwAnalyticsSummaryDto(
    int TotalPoints,
    int Completed,
    int Partial,
    int NotDone,
    int Pending,
    int AbsentExcused,
    double CompletionPercent,
    double CheckedPercent
);

public record HwAnalyticsDto(
    DateTime From,
    DateTime To,
    HwAnalyticsSummaryDto Summary,
    List<HwAnalyticsStudentDto> Students,
    List<HwAnalyticsSubjectDto> Subjects
);

// =========================================================================
// DAILY STUDENT GOOD MANNERS & BEHAVIOUR DTOs
// =========================================================================

public record DailyStudentBehaviourRowDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    bool IsAbsent,
    string UniformCleanliness,
    string DisciplineConduct,
    string PolitenessRespect,
    string BooksAndDiary,
    int StarRating,
    List<string> Badges,
    string? Remarks,
    Guid? RecordId,
    string AttendanceStatus = "Present",
    string? ParentWhatsAppPhone = null,
    bool IsSuspended = false,
    string? SuspensionReason = null
);

public record DailyStudentBehaviourSaveItemDto(
    Guid StudentId,
    bool IsAbsent,
    string UniformCleanliness,
    string DisciplineConduct,
    string PolitenessRespect,
    string BooksAndDiary,
    int StarRating,
    List<string>? Badges,
    string? Remarks,
    string? AttendanceStatus = null
);

public record BulkSaveDailyStudentBehaviourDto(
    DateTime RecordDate,
    Guid? ClassId,
    Guid? SectionId,
    List<DailyStudentBehaviourSaveItemDto> Items
);

public record DailyBehaviourReportHeaderDto(
    string InstitutionName,
    string SubtitleOrAddress,
    string ReportTitle,
    DateTime RecordDate,
    string? ClassName,
    string? SectionName,
    List<DailyStudentBehaviourRowDto> Rows,
    string? ClassTeacherName = null,
    int TotalStudents = 0,
    int PresentStudents = 0,
    int FiveStarStudents = 0,
    int AttentionNeededCount = 0,
    string? BatchName = null,
    int AbsentStudents = 0,
    int NotMarkedStudents = 0,
    int SuspendedStudentsCount = 0
);

public record DailyBehaviourWhatsAppStudentDispatchItem(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? Phone,
    string MessageText
);

public record DailyBehaviourWhatsAppDispatchRequestDto(
    DateTime RecordDate,
    Guid? ClassId,
    Guid? SectionId,
    List<DailyBehaviourWhatsAppStudentDispatchItem> Items
);

// =========================================================================
// MONTHLY STUDENT PERFORMANCE DTOs (POINT 3)
// =========================================================================

public record MonthlySubjectTestMarkDto(
    string SubjectName,
    decimal MaxMarks,
    decimal ObtainedMarks,
    decimal Percentage,
    string Grade
);

public record MonthlyStudentPerformanceRowDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    string? ParentWhatsAppPhone,
    // 1. Attendance Metrics
    int TotalWorkingDays,
    int DaysPresent,
    int DaysAbsent,
    int DaysLate,
    int DaysHalfDay,
    decimal AttendancePercentage,
    // 2. Homework / Classwork Metrics (Point 1)
    int TotalHwAssigned,
    int TotalHwCompleted,
    int TotalHwDefaulter,
    decimal HwCompletionRate,
    // 3. Good Manners & Conduct Metrics (Point 2)
    decimal BehaviourAvgStars,
    int TotalBehaviourDays,
    int FiveStarDays,
    string DominantUniformStatus,
    string DominantDisciplineStatus,
    // 4. Academic Tests & Assessments
    List<MonthlySubjectTestMarkDto> SubjectTests,
    decimal TotalTestMaxMarks,
    decimal TotalTestObtainedMarks,
    decimal TestAveragePercentage,
    // 5. Consolidated Overall Index & Grade
    decimal OverallPerformanceScore,
    string OverallGrade,
    int ClassRank,
    string? TeacherMonthlyRemark,
    string? ProfilePhoto = null,
    bool HasAttendanceData = false,
    bool HasHwData = false,
    bool HasBehaviourData = false,
    bool HasTestData = false,
    bool IsSuspended = false,
    string? SuspensionReason = null
);

public record MonthlyPerformanceReportHeaderDto(
    string InstitutionName,
    string SubtitleOrAddress,
    string ReportTitle,
    int Month,
    int Year,
    string MonthName,
    string? ClassName,
    string? SectionName,
    string? ClassTeacherName,
    int TotalStudentsEvaluated,
    decimal ClassAverageAttendance,
    decimal ClassAverageHwRate,
    decimal ClassAverageBehaviourStars,
    decimal ClassAverageTestScore,
    List<MonthlyStudentPerformanceRowDto> Rows,
    string? BatchName = null,
    int SuspendedStudentsCount = 0,
    string FormulaSummary = "",
    string ZeroDataPolicy = "ExcludeAndNormalize"
);

public record SaveMonthlyTeacherRemarksItemDto(
    Guid StudentId,
    string? TeacherRemarks,
    string? OverallGrade
);

public record BulkSaveMonthlyEvaluationDto(
    int Month,
    int Year,
    Guid? ClassId,
    Guid? SectionId,
    List<SaveMonthlyTeacherRemarksItemDto> Items
);


// =========================================================================
// OPTION C: ADMISSION ENQUIRY CRM DTOs
// =========================================================================

public record AdmissionEnquiryDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string EnquiryNumber,
    string StudentName,
    string ParentName,
    string Phone,
    string? AlternatePhone,
    string? Email,
    Guid? InterestedClassId,
    string? InterestedClassName,
    Guid? InterestedBatchId,
    string? InterestedBatchName,
    DateTime EnquiryDate,
    DateTime? FollowUpDate,
    string Source,
    string Status,
    string Priority,
    string? Remarks,
    Guid? ConvertedStudentId,
    DateTime? ConvertedAt,
    string? CreatedBy,
    DateTime CreatedAt,
    DateTime? DateOfBirth = null,
    string? Gender = null,
    string? MotherName = null,
    string? FatherOccupation = null,
    string? Address = null,
    string? City = null,
    string? State = null,
    string? Pincode = null,
    string? BloodGroup = null,
    string? Category = null,
    string? AadhaarNumber = null,
    string? PreviousSchoolName = null,
    string? PreviousMarks = null,
    bool RequiresTransport = false,
    bool RequiresHostel = false,
    string? AcademicYear = null,
    string? ApplicationNumber = null
);

public record CreateAdmissionEnquiryDto(
    string StudentName,
    string ParentName,
    string Phone,
    string? AlternatePhone,
    string? Email,
    Guid? InterestedClassId,
    string? InterestedClassName,
    Guid? InterestedBatchId,
    string? InterestedBatchName,
    DateTime EnquiryDate,
    DateTime? FollowUpDate,
    string Source,
    string Priority,
    string? Remarks,
    string? Status = "New",
    DateTime? DateOfBirth = null,
    string? Gender = null,
    string? MotherName = null,
    string? FatherOccupation = null,
    string? Address = null,
    string? City = null,
    string? State = null,
    string? Pincode = null,
    string? BloodGroup = null,
    string? Category = null,
    string? AadhaarNumber = null,
    string? PreviousSchoolName = null,
    string? PreviousMarks = null,
    bool RequiresTransport = false,
    bool RequiresHostel = false,
    string? AcademicYear = null
);

public record UpdateAdmissionEnquiryDto(
    string StudentName,
    string ParentName,
    string Phone,
    string? AlternatePhone,
    string? Email,
    Guid? InterestedClassId,
    string? InterestedClassName,
    Guid? InterestedBatchId,
    string? InterestedBatchName,
    DateTime? FollowUpDate,
    string Source,
    string Status,
    string Priority,
    string? Remarks,
    DateTime? DateOfBirth = null,
    string? Gender = null,
    string? MotherName = null,
    string? FatherOccupation = null,
    string? Address = null,
    string? City = null,
    string? State = null,
    string? Pincode = null,
    string? BloodGroup = null,
    string? Category = null,
    string? AadhaarNumber = null,
    string? PreviousSchoolName = null,
    string? PreviousMarks = null,
    bool RequiresTransport = false,
    bool RequiresHostel = false,
    string? AcademicYear = null
);

public record ConvertEnquiryDto(
    string? AdmissionNumber,
    Guid? ClassId,
    Guid? SectionId,
    Guid? BatchId,
    DateTime? DateOfBirth,
    string? Gender
);

public record PublicAdmissionApplicationDto(
    string? TenantCode,
    Guid? TenantId,
    Guid? BranchId,
    string StudentName,
    DateTime? DateOfBirth,
    string? Gender,
    string? BloodGroup,
    string? Category,
    string? AadhaarNumber,
    string ParentName,
    string? MotherName,
    string? FatherOccupation,
    string Phone,
    string? AlternatePhone,
    string? Email,
    string? Address,
    string? City,
    string? State,
    string? Pincode,
    string? AdmissionStream = "School",
    Guid? InterestedClassId = null,
    string? InterestedClassName = null,
    Guid? InterestedBatchId = null,
    string? InterestedBatchName = null,
    string? AcademicYear = null,
    string? PreviousSchoolName = null,
    string? PreviousMarks = null,
    bool RequiresTransport = false,
    bool RequiresHostel = false,
    string? Remarks = null
);

public record PublicAdmissionResponseDto(
    bool Success,
    string ApplicationNumber,
    string StudentName,
    string SubmissionDate,
    string InstituteName,
    string? BranchName,
    string Message
);

public record PublicInstituteDetailsDto(
    Guid TenantId,
    string TenantName,
    string TenantCode,
    string? Address,
    string? ContactPhone,
    string? ProfilePhoto,
    List<PublicBranchDto> Branches,
    List<PublicClassDto> Classes,
    List<PublicBatchDto> Batches,
    List<string> AcademicYears
);

public record PublicBranchDto(
    Guid Id,
    string Name,
    string Code,
    string? Address,
    string? ContactPhone
);

public record PublicClassDto(
    Guid Id,
    string Name,
    Guid? BranchId
);

public record PublicBatchDto(
    Guid Id,
    string Name,
    string Subject,
    decimal StandardMonthlyFee,
    Guid? BranchId
);

public record ApplicationTrackingResultDto(
    bool Found,
    string? ApplicationNumber,
    string? StudentName,
    string? ParentName,
    string? Phone,
    string? ClassName,
    string? BranchName,
    string? Status,
    DateTime? ApplicationDate,
    string? Remarks
);

public record EnquiryStatsDto(
    int TotalEnquiries,
    int NewEnquiries,
    int FollowUpPending,
    int DemoOrVisit,
    int AdmittedConverted,
    int LostDropped,
    double ConversionRate
);

public record SchoolNoticeDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string NoticeNumber,
    string Title,
    string Content,
    string Category,
    string TargetAudience,
    Guid? ClassId,
    string? ClassName,
    Guid? BatchId,
    string? BatchName,
    string Priority,
    DateTime PublishDate,
    DateTime? ExpiryDate,
    string? AttachmentUrl,
    bool IsPinned,
    bool IsActive,
    string? CreatedBy,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public record CreateSchoolNoticeDto(
    string Title,
    string Content,
    string Category,
    string TargetAudience,
    Guid? ClassId,
    string? ClassName,
    Guid? BatchId,
    string? BatchName,
    string Priority,
    DateTime PublishDate,
    DateTime? ExpiryDate,
    string? AttachmentUrl,
    bool IsPinned
);

public record UpdateSchoolNoticeDto(
    string Title,
    string Content,
    string Category,
    string TargetAudience,
    Guid? ClassId,
    string? ClassName,
    Guid? BatchId,
    string? BatchName,
    string Priority,
    DateTime PublishDate,
    DateTime? ExpiryDate,
    string? AttachmentUrl,
    bool IsPinned,
    bool IsActive
);

public record NoticeStatsDto(
    int TotalNotices,
    int UrgentNotices,
    int PinnedNotices,
    int ActiveCirculars,
    int StudentNotices,
    int StaffNotices
);

public record StudentLeaveDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? ClassName,
    string? SectionName,
    string? ParentContactNumber,
    string LeaveCategory,
    DateTime FromDate,
    DateTime ToDate,
    int TotalDays,
    string Reason,
    string? AttachmentUrl,
    string Status,
    string? ReviewedBy,
    DateTime? ReviewedAt,
    string? ReviewRemarks,
    bool AttendanceMarked,
    string AppliedBy,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    bool IsCancellationRequested = false,
    bool IsPartialCancellation = false,
    DateTime? CancellationFromDate = null,
    DateTime? CancellationToDate = null,
    string? CancellationReason = null,
    DateTime? CancellationRequestedAt = null,
    string? CancellationReviewedBy = null,
    DateTime? CancellationReviewedAt = null,
    string? CancellationReviewRemarks = null,
    bool? IsCancellationApproved = null,
    Guid? BatchId = null,
    string? BatchName = null,
    string? CoachingRollNumber = null
);

public record CreateStudentLeaveDto(
    Guid StudentId,
    string LeaveCategory,
    DateTime FromDate,
    DateTime ToDate,
    string Reason,
    string? ParentContactNumber,
    string? AttachmentUrl,
    string AppliedBy = "Parent"
);

public record ReviewStudentLeaveDto(
    string Status,
    string? ReviewRemarks
);

public record RequestStudentLeaveCancellationDto(
    bool IsPartialCancellation,
    DateTime? CancellationFromDate,
    DateTime? CancellationToDate,
    string Reason
);

public record ReviewStudentLeaveCancellationDto(
    bool Approve,
    string? ReviewRemarks
);

public record StudentLeaveStatsDto(
    int TotalLeaves,
    int PendingLeaves,
    int ApprovedLeaves,
    int RejectedLeaves,
    int TodayOnLeave,
    int CancellationPendingLeaves = 0
);

// ─── Student Documents & 360 Profile DTOs ────────────────────────────────────

public record StudentDocumentDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string DocumentType,
    string Title,
    string? DocumentNumber,
    string? FileUrl,
    string? FileName,
    string VerificationStatus,
    string? VerifiedBy,
    DateTime? VerifiedAt,
    string? Remarks,
    DateTime CreatedAt
);

public record CreateStudentDocumentDto(
    string DocumentType,
    string Title,
    string? DocumentNumber,
    string? FileUrl,
    string? FileName,
    string? FileBase64,
    string? Remarks
);

public record StudentDetail360Dto(
    Guid Id,
    string StudentName,
    string RollNumber,
    string? SchoolRollNumber,
    string? CoachingRollNumber,
    string? AdmissionNumber,
    bool IsSchoolStudent,
    bool IsCoachingStudent,
    bool IsHostelStudent,
    bool IsLibraryMember,
    bool IsTransportStudent,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    string? ClassTeacherName,
    string? ClassTeacherPhone,
    Guid? BatchId,
    string? BatchName,
    string? BatchSubject,
    string ParentName,
    string ParentWhatsAppPhone,
    string? MotherName,
    string? Gender,
    DateTime? DateOfBirth,
    int? Age,
    string? BloodGroup,
    string? Address,
    string? ProfilePhoto,
    bool IsActive,
    DateTime JoiningDate,
    string? AadhaarNumber,
    string? PenNumber,
    string? ApaarId,
    string? Category,
    string? Religion,
    string? EmergencyContactName,
    string? EmergencyContactPhone,
    string? PreviousSchoolName,
    string? PreviousBoard,
    string? BranchName,
    DateTime? CoachingJoiningDate = null
);

public record StudentSibling360Dto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? ProfilePhoto,
    bool IsActive
);

public record StudentAdmissionFeeHeadDto(
    string HeadName,
    decimal Amount
);

public record StudentAdmissionInvoiceSnapshotDto(
    Guid InvoiceId,
    string InvoiceNumber,
    string Title,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal BalanceAmount,
    string Status,
    DateTime DueDate,
    DateTime CreatedAt,
    List<StudentAdmissionFeeHeadDto> Items
);

public record StudentFeeSummary360Dto(
    decimal TotalInvoiced,
    decimal TotalPaid,
    decimal TotalPending,
    int TotalInvoicesCount,
    int UnpaidInvoicesCount,
    List<StudentFeeInvoiceItem360Dto> RecentInvoices,
    StudentAdmissionInvoiceSnapshotDto? InitialAdmissionInvoice = null
);

public record StudentFeeInvoiceItem360Dto(
    Guid InvoiceId,
    string InvoiceNumber,
    string Title,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal BalanceAmount,
    string Status,
    DateTime DueDate,
    DateTime CreatedAt
);

public record StudentAttendance360Dto(
    int TotalRecordedDays,
    int PresentDays,
    int AbsentDays,
    int LateDays,
    int HalfDays,
    int LeaveDays,
    decimal AttendancePercentage,
    List<StudentRecentAttendanceItem360Dto> RecentLogs
);

public record StudentRecentAttendanceItem360Dto(
    DateTime Date,
    string Status,
    string? Remarks,
    string? CaptureSource
);

public record StudentExamMark360Dto(
    Guid TestId,
    string TestName,
    string SubjectName,
    DateTime TestDate,
    decimal MarksObtained,
    decimal MaxMarks,
    decimal Percentage,
    string Status,
    string? Remarks
);

public record StudentLibrary360Dto(
    bool IsMember,
    string? LibraryCardNumber,
    string? MembershipPlan,
    int MaxBooksAllowed,
    decimal MonthlyFee,
    int CurrentlyIssuedCount,
    List<StudentIssuedBook360Dto> IssuedBooks
);

public record StudentIssuedBook360Dto(
    Guid CirculationId,
    string BookTitle,
    string? AccessionNumber,
    DateTime IssueDate,
    DateTime DueDate,
    bool IsOverdue,
    decimal FineAmount,
    string FineStatus
);

public record StudentFacility360Dto(
    bool HasHostel,
    string? HostelName,
    string? RoomNumber,
    string? BedCode,
    decimal? MonthlyBedRent,
    bool HasTransport,
    string? RouteName,
    string? StopName,
    string? VehicleNumber,
    decimal? TransportMonthlyFee
);

public record StudentLeave360Dto(
    Guid LeaveId,
    string Reason,
    DateTime FromDate,
    DateTime ToDate,
    int TotalDays,
    string Status,
    DateTime AppliedAt
);

public record StudentGatePass360Dto(
    Guid PassId,
    string PassNumber,
    string Reason,
    DateTime OutTime,
    DateTime? InTime,
    string Status,
    string? GuardianName
);

public record StudentAchievementDto(
    Guid Id,
    Guid StudentId,
    string Title,
    string Category,
    string AwardLevel,
    DateTime AwardDate,
    string BadgeIcon,
    string? CertificateNumber,
    string? Description,
    string? AwardedBy,
    DateTime CreatedAt
);

public record CreateStudentAchievementDto(
    string Title,
    string Category,
    string AwardLevel,
    DateTime AwardDate,
    string BadgeIcon,
    string? CertificateNumber,
    string? Description,
    string? AwardedBy
);

public record StudentDisciplinaryDto(
    Guid Id,
    Guid StudentId,
    DateTime IncidentDate,
    string IncidentType,
    string Severity,
    string Title,
    string Description,
    string? ActionTaken,
    string? ReportedBy,
    bool ParentNotified,
    bool IsResolved,
    DateTime CreatedAt
);

public record CreateStudentDisciplinaryDto(
    DateTime IncidentDate,
    string IncidentType,
    string Severity,
    string Title,
    string Description,
    string? ActionTaken,
    string? ReportedBy,
    bool ParentNotified = false,
    bool IsResolved = true
);

public record StudentPtmDto(
    Guid Id,
    Guid StudentId,
    DateTime PtmDate,
    string TeacherName,
    string TeacherRemarks,
    string? ParentFeedback,
    string? ChildStrengths,
    string? AreasOfImprovement,
    string ParentAttended,
    bool FollowUpRequired,
    DateTime CreatedAt
);

public record CreateStudentPtmDto(
    DateTime PtmDate,
    string TeacherName,
    string TeacherRemarks,
    string? ParentFeedback,
    string? ChildStrengths,
    string? AreasOfImprovement,
    string ParentAttended = "Both",
    bool FollowUpRequired = false
);

public record StudentHealthDto(
    Guid? Id,
    Guid StudentId,
    decimal? HeightCm,
    decimal? WeightKg,
    decimal? Bmi,
    string? BmiCategory,
    string? VisionLeft,
    string? VisionRight,
    string? BloodGroup,
    string? KnownAllergies,
    string? ChronicConditions,
    string? RegularMedications,
    string? EmergencyDoctorName,
    string? EmergencyDoctorPhone,
    DateTime? LastCheckupDate,
    string? DoctorRemarks
);

public record SaveStudentHealthDto(
    decimal? HeightCm,
    decimal? WeightKg,
    string? VisionLeft,
    string? VisionRight,
    string? BloodGroup,
    string? KnownAllergies,
    string? ChronicConditions,
    string? RegularMedications,
    string? EmergencyDoctorName,
    string? EmergencyDoctorPhone,
    DateTime? LastCheckupDate,
    string? DoctorRemarks
);

public record StudentAcademicAlert360Dto(
    bool HasAttendanceWarning,
    string? AttendanceAlertMessage,
    bool HasExamWarning,
    string? ExamAlertMessage,
    bool IsStarPerformer,
    string PerformanceBadgeText,
    List<string> StrongSubjects,
    List<string> WeakSubjects
);

public record StudentInventoryKit360Dto(
    Guid OutwardId,
    string IssueNumber,
    DateTime IssueDate,
    string ItemsSummary,
    decimal TotalQuantity,
    decimal TotalAmount,
    string PaymentStatus,
    string? Remarks
);

public record Student360Dto(
    StudentDetail360Dto Student,
    List<StudentSibling360Dto> Siblings,
    StudentFeeSummary360Dto FeeSummary,
    StudentAttendance360Dto AttendanceSummary,
    List<StudentExamMark360Dto> ExamMarks,
    StudentLibrary360Dto Library,
    StudentFacility360Dto Facilities,
    List<StudentLeave360Dto> Leaves,
    List<StudentGatePass360Dto> GatePasses,
    List<StudentDocumentDto> Documents,
    StudentAcademicAlert360Dto PerformanceAlert,
    List<StudentAchievementDto> Achievements,
    List<StudentDisciplinaryDto> DisciplinaryRecords,
    List<StudentPtmDto> PtmRecords,
    StudentHealthDto? HealthProfile,
    List<StudentInventoryKit360Dto>? InventoryKits = null
);

public record StudentUpcomingTestDto(Guid Id, string Title, string Subject, DateTime TestDate, decimal MaxMarks, string BatchOrClass);
public record StudentHomeworkItemDto(Guid Id, string Subject, string Title, string Description, DateTime AssignedDate, DateTime DueDate, string TeacherName);
public record StudentIssuedBookDto(Guid Id, string BookTitle, string AccessionNumber, DateTime IssueDate, DateTime DueDate, bool IsOverdue);
public record StudentTodayRoutineDto(string PeriodName, string Subject, string TeacherName, string TimeSlot, string? RoomNumber);
public record DashboardNoticeItemDto(Guid Id, string Title, string Content, string Category, DateTime PublishedDate, string Priority);

public record StudentDashboardSummaryDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? BranchName,
    string? ProfilePhoto,
    bool IsStarPerformer,
    string PerformanceBadge,
    // Attendance
    int TotalAttendanceDays,
    int PresentDays,
    int AbsentDays,
    decimal AttendancePercentage,
    string AttendanceStatusTag,
    // Fees
    decimal TotalFeeBilled,
    decimal TotalFeePaid,
    decimal TotalFeeDue,
    DateTime? NextDueDate,
    string? LastReceiptNumber,
    decimal? LastPaymentAmount,
    DateTime? LastPaymentDate,
    // Tests
    int UpcomingTestsCount,
    List<StudentUpcomingTestDto> UpcomingTests,
    decimal? LatestTestPercentage,
    string? LatestTestSubject,
    // Homework
    int PendingHomeworkCount,
    List<StudentHomeworkItemDto> RecentHomework,
    // Library
    int IssuedBooksCount,
    int OverdueBooksCount,
    List<StudentIssuedBookDto> IssuedBooks,
    // Honors
    int TotalAccoladesCount,
    List<string> RecentAccolades,
    // Routine & Notices
    List<StudentTodayRoutineDto> TodayRoutine,
    List<DashboardNoticeItemDto> RecentNotices,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    DateTime? SuspendedFromDate = null,
    DateTime? SuspendedUntilDate = null,
    string? SuspensionRemarks = null
);

public record TeacherTodayLectureDto(string PeriodName, string ClassOrBatch, string Subject, string? RoomNumber, string TimeSlot);
public record TeacherPendingTestDto(Guid TestId, string Title, string Subject, string BatchOrClass, DateTime TestDate);

public record TeacherDashboardSummaryDto(
    Guid TeacherId,
    string TeacherName,
    string EmployeeCode,
    string Designation,
    string? Department,
    string? BranchName,
    string? ProfilePhoto,
    // Schedule
    int TodayLecturesCount,
    List<TeacherTodayLectureDto> TodaySchedule,
    // Batches
    int AssignedBatchesCount,
    List<string> AssignedBatchNames,
    // Attendance
    bool HasPunchedInToday,
    string? TodayPunchTime,
    int PendingAttendanceCount,
    // Tests
    int PendingMarksEntryTestsCount,
    List<TeacherPendingTestDto> PendingTests,
    // Homework
    int HomeworkGivenThisWeekCount,
    // Leaves
    int CasualLeaveBalance,
    int MedicalLeaveBalance,
    // Notices
    List<DashboardNoticeItemDto> RecentNotices
);

// =========================================================================
// STUDENT SIBLING & FAMILY LINKAGE DTOS
// =========================================================================
public record StudentSiblingDto(
    Guid Id,
    Guid StudentId,
    Guid SiblingStudentId,
    string SiblingName,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? SchoolRollNumber,
    string? RollNumber,
    string? Gender,
    string? ProfilePhoto,
    string Relationship,
    decimal DiscountPercent,
    string? ParentName,
    string? ParentPhone,
    decimal OutstandingDues,
    string? Notes,
    DateTime CreatedAt
);

public record AddStudentSiblingDto(
    Guid SiblingStudentId,
    string Relationship = "Brother", // Brother | Sister | Twin | Cousin
    decimal DiscountPercent = 0,
    string? Notes = null
);

public record SiblingCandidateSearchDto(
    Guid Id,
    string StudentName,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? RollNumber,
    string? SchoolRollNumber,
    string? ParentName,
    string? ParentPhone,
    string? Gender,
    string? ProfilePhoto,
    string? BatchName = null,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false
);

// =========================================================================
// =========================================================================
// UNIVERSAL ROLL NUMBER RE-SEQUENCER DTOS (SCHOOL & COACHING BATCHES)
// =========================================================================
public record ResequenceRollNumbersRequestDto(
    Guid? ClassId = null,
    Guid? SectionId = null,
    string SortRule = "alphabetical", // "alphabetical" | "gender_alphabetical" | "admission_date" | "admission_no" | "current_roll"
    int StartFrom = 1,
    string? Prefix = "",
    bool IsDryRun = false,
    string TargetScope = "school", // "school" | "coaching"
    Guid? BatchId = null,
    int NumberPadding = 1, // 1 (1,2..), 2 (01,02..), 3 (001,002..), 4 (0001,0002..)
    bool FillBlanksOnly = false // true = keep existing roll numbers, assign sequentially only to unassigned students
);

public record StudentRollNumberPreviewItemDto(
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? Gender,
    string? CurrentRollNumber,
    string NewRollNumber,
    string? Status = "Updated" // "Updated" | "Unchanged" | "New Assigned"
);

public record ResequenceRollNumbersResultDto(
    int TotalStudents,
    int UpdatedCount,
    bool IsDryRun,
    string SortRule,
    List<StudentRollNumberPreviewItemDto> Students
);

// =========================================================================
// STUDENT LIVE CLASS ROUTINE & TIMETABLE DTOS
// =========================================================================
public record StudentTimetableSlotDto(
    Guid Id,
    int PeriodNumber,
    string Subject,
    string TimeSlot,
    string? StartTime,
    string? EndTime,
    Guid? TeacherId,
    string TeacherName,
    string? TeacherPhone,
    string? TeacherPhotoUrl,
    bool IsClassTeacher,
    string? RoomNumber,
    string DaysOfWeek,
    string StreamType,
    bool IsLiveNow,
    bool IsUpcoming,
    bool IsCompleted,
    bool IsSubstituted,
    string? SubstituteTeacherName,
    string? SubstituteReason,
    string? SubstituteTopic
);

public record StudentFacultyContactDto(
    Guid TeacherId,
    string TeacherName,
    string Subject,
    string? Phone,
    string? Email,
    string? PhotoUrl,
    bool IsClassTeacher,
    string? RoomNumber
);

public record StudentWeeklyTimetableDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? BranchName,
    string? ClassTeacherName,
    string? ClassTeacherPhone,
    string TodayDayOfWeek,
    string CurrentLiveTimeIst,
    List<StudentTimetableSlotDto> TodayPeriods,
    Dictionary<string, List<StudentTimetableSlotDto>> WeeklySchedule,
    List<StudentFacultyContactDto> FacultyContacts
);

// ==========================================
// STUDY MATERIAL & QUESTION BANK DTOs (OPTIMIZED & PROJECTED)
// ==========================================
public record StudyMaterialDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string Title,
    string? Description,
    string TargetScope, // "Both" | "School" | "Coaching"
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid? SubjectId,
    string Subject,
    string MaterialType, // "Notes" | "PYQ" | "QuestionBank" | "FormulaSheet" | "SamplePaper" | "Syllabus"
    string? ChapterName,
    string? Topic,
    string? AcademicYear,
    string? TargetExam,
    string? ExamYear,
    bool HasSolutions,
    string? DifficultyLevel,
    string FileUrl,
    string FileName,
    long FileSizeBytes,
    string FileFormat,
    string? ExternalLink,
    string? SolutionFileUrl,
    string? SolutionFileName,
    string UploadedByName,
    Guid? UploadedByUserId,
    int DownloadCount,
    int ViewCount,
    bool IsPublished,
    bool IsFeatured,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public record CreateStudyMaterialDto(
    string Title,
    string? Description,
    string TargetScope = "Both",
    Guid? ClassId = null,
    Guid? SectionId = null,
    Guid? BatchId = null,
    Guid? SubjectId = null,
    string Subject = "",
    string MaterialType = "Notes",
    string? ChapterName = null,
    string? Topic = null,
    string? AcademicYear = null,
    string? TargetExam = null,
    string? ExamYear = null,
    bool HasSolutions = false,
    string? DifficultyLevel = null,
    string FileUrl = "",
    string FileName = "",
    long FileSizeBytes = 0,
    string FileFormat = "pdf",
    string? ExternalLink = null,
    string? SolutionFileUrl = null,
    string? SolutionFileName = null,
    bool IsPublished = true,
    bool IsFeatured = false
);

public record UpdateStudyMaterialDto(
    string Title,
    string? Description,
    string TargetScope,
    Guid? ClassId,
    Guid? SectionId,
    Guid? BatchId,
    Guid? SubjectId,
    string Subject,
    string MaterialType,
    string? ChapterName,
    string? Topic,
    string? AcademicYear,
    string? TargetExam,
    string? ExamYear,
    bool HasSolutions,
    string? DifficultyLevel,
    string FileUrl,
    string FileName,
    long FileSizeBytes,
    string FileFormat,
    string? ExternalLink,
    string? SolutionFileUrl,
    string? SolutionFileName,
    bool IsPublished,
    bool IsFeatured
);

public record StudyMaterialStatsDto(
    int TotalItems,
    int NotesCount,
    int PyqCount,
    int QuestionBankCount,
    int FormulaSheetCount,
    int TotalDownloads,
    List<StudyMaterialSubjectCountDto> TopSubjects
);

public record StudyMaterialSubjectCountDto(
    string Subject,
    int Count
);

// ── Student & Parent Portal Login DTOs ──
public class StudentPortalLoginInfoDto
{
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string? RollNumber { get; set; }
    public string? AdmissionNumber { get; set; }
    public string? ClassOrBatch { get; set; }
    public string ParentName { get; set; } = string.Empty;
    public string ParentPhone { get; set; } = string.Empty;
    public string? ProfilePhoto { get; set; }

    // Student account details
    public bool HasStudentAccount { get; set; }
    public string? StudentUsername { get; set; }
    public string DefaultStudentUsername { get; set; } = string.Empty;
    public string DefaultStudentPassword { get; set; } = string.Empty;

    // Parent account details
    public bool HasParentAccount { get; set; }
    public string? ParentUsername { get; set; }
    public string DefaultParentUsername { get; set; } = string.Empty;
    public string DefaultParentPassword { get; set; } = string.Empty;
    public bool IsParentLinkedToSiblings { get; set; }
    public List<string> SiblingNames { get; set; } = new();
}

public class CreateStudentPortalLoginRequestDto
{
    public string AccountType { get; set; } = "Both"; // "Student" | "Parent" | "Both"
    public string? StudentUsername { get; set; }
    public string? StudentPassword { get; set; }
    public string? ParentUsername { get; set; }
    public string? ParentPassword { get; set; }
    public bool ResetExistingPassword { get; set; } = false;
    public string? StudentProfilePhoto { get; set; }
}

public class StudentPortalLoginResultDto
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public StudentPortalLoginInfoDto LoginInfo { get; set; } = null!;
}

// ─── Student & Parent Exam Datesheet & Results DTOs ──────────────────────────────
public record StudentMyExamItemDto(
    Guid Id,
    string Title,
    string Subject,
    string ExamType,
    string AcademicYear,
    DateTime TestDate,
    decimal MaxMarks,
    decimal PassingMarks,
    string EvaluationStatus,
    bool IsMarksLocked,
    decimal? MarksObtained,
    bool IsAbsent,
    decimal? Percentage,
    string? Grade,
    bool? IsPassed,
    string? Remarks,
    int? Rank,
    int DaysRemaining,
    string? EvaluatorTeacherName,
    string Category = "School",
    string? BatchName = null,
    string? ClassName = null
);

public record StudentExamPerformanceSummaryDto(
    int TotalExams,
    int EvaluatedExams,
    int UpcomingExams,
    decimal TotalMaxMarks,
    decimal TotalMarksObtained,
    decimal OverallPercentage,
    string OverallGrade,
    int PassedExamsCount,
    int FailedExamsCount,
    string ResultStatus
);

public record StudentMyInfoSummaryDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? SchoolRollNumber,
    string? AdmissionNumber,
    Guid? ClassId,
    string ClassName,
    Guid? SectionId,
    string? SectionName,
    string? BatchName,
    string? BranchName,
    string? AcademicYear,
    string? ParentName,
    string? ParentWhatsAppPhone,
    string? FatherName,
    string? MotherName,
    string? Gender,
    DateTime? DateOfBirth,
    bool IsSchoolStudent = true,
    bool IsCoachingStudent = false,
    string? CoachingRollNumber = null,
    Guid? BatchId = null,
    string? BatchSubject = null,
    string? ProfilePhoto = null,
    bool IsSuspended = false,
    string? SuspensionReason = null,
    decimal OutstandingDue = 0m,
    bool IsFeeCleared = true,
    bool HasFeeOverride = false,
    DateTime? FeeOverrideUntilDate = null,
    string? FeeOverrideRemarks = null,
    string AdmitCardFeePolicy = "StrictBlock",
    decimal AdmitCardMaxAllowedDue = 0m
);

public record StudentMyExamsDto(
    StudentMyInfoSummaryDto Student,
    StudentExamPerformanceSummaryDto Summary,
    List<StudentMyExamItemDto> Exams,
    List<string> AvailableSessions,
    List<string> AvailableExamTypes,
    ConsolidatedStudentResultDto? ConsolidatedResult
);

// ─── Fee Concessions & Sibling Discount Engine DTOs ──────────────────────────────
public record StudentFeeConcessionDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    string? ClassOrBatchName,
    Guid? BranchId,
    string? BranchName,
    string ConcessionType,
    string Title,
    string DiscountMode,
    decimal DiscountValue,
    Guid? FeeHeadId,
    string? FeeHeadName,
    DateTime ApplicableFrom,
    DateTime? ApplicableTo,
    string Status,
    string? ApprovedBy,
    string? Remarks,
    DateTime CreatedAt,
    int RetroactiveInvoicesUpdated = 0,
    decimal RetroactiveTotalDiscount = 0m,
    string? ParentName = null,
    string? ParentPhone = null
);

public record CreateFeeConcessionDto(
    Guid StudentId,
    string ConcessionType,
    string Title,
    string DiscountMode,
    decimal DiscountValue,
    Guid? FeeHeadId = null,
    DateTime? ApplicableFrom = null,
    DateTime? ApplicableTo = null,
    string? ApprovedBy = null,
    string? Remarks = null,
    bool ApplyToExistingPendingInvoices = false,
    List<Guid>? TargetInvoiceIds = null
);

public record StudentDiscountHeadOptionDto(
    Guid? FeeHeadId,
    string HeadName,
    string Code,
    decimal CurrentAmount,
    decimal MatrixAmount = 0m,
    bool HasActiveRule = false
);

public record StudentDiscountInvoiceOptionDto(
    Guid InvoiceId,
    string InvoiceNumber,
    string Title,
    string InvoiceCategory,
    DateTime DueDate,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal DueAmount,
    decimal ConcessionAmount,
    string? ConcessionReason,
    int MonthsCovered,
    List<FeeInvoiceItemDto> Items
);

public record StudentDiscountContextDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    Guid? BranchId,
    string? BranchName,
    List<StudentDiscountInvoiceOptionDto> PendingInvoices,
    List<StudentFeeConcessionDto> ActiveConcessions,
    List<StudentDiscountHeadOptionDto> AvailableFeeHeads,
    DateTime? CurrentSessionEnd = null,
    string? CurrentSessionLabel = null
);

public record UpdateFeeConcessionDto(
    string? Title = null,
    string? DiscountMode = null,
    decimal? DiscountValue = null,
    Guid? FeeHeadId = null,
    bool UpdateFeeHead = false,
    DateTime? ApplicableFrom = null,
    DateTime? ApplicableTo = null,
    bool ClearApplicableTo = false,
    string? Status = null,
    string? ApprovedBy = null,
    string? Remarks = null
);

public record ApplyStudentDiscountTargetHeadDto(
    Guid? FeeHeadId = null,
    string? TargetHeadName = null
);

public record ApplyStudentDiscountRequestDto(
    Guid StudentId,
    Guid? FeeHeadId,
    string? TargetHeadName,
    string ConcessionType,
    string Title,
    string DiscountMode,
    decimal DiscountValue,
    string ApplicationScope, // "PendingAndFuture" | "SelectedPendingInvoices" | "FutureOnly"
    List<Guid>? InvoiceIds = null,
    DateTime? ApplicableFrom = null,
    DateTime? ApplicableTo = null,
    string? ApprovedBy = null,
    string? Remarks = null,
    Guid? ReplaceExistingConcessionId = null,
    string PendingBillMode = "ConcessionItem", // "ConcessionItem" | "RemoveHead"
    List<ApplyStudentDiscountTargetHeadDto>? TargetHeads = null
);

public record ApplyStudentDiscountResultDto(
    Guid? ConcessionId,
    int InvoicesUpdatedCount,
    decimal TotalDiscountApplied,
    string Message,
    string? MessageHi = null,
    int HeadsRemovedCount = 0
);

public record SyncActiveConcessionsRequestDto(
    Guid? StudentId = null,
    Guid? BranchId = null,
    string PendingBillMode = "Auto"
);

public record SyncActiveConcessionsResultDto(
    int RulesCheckedCount,
    int StudentsAffectedCount,
    int InvoicesUpdatedCount,
    int HeadsRemovedCount,
    decimal TotalDiscountApplied,
    string Message,
    string MessageHi
);

public record BulkPoorStudentRowDto(
    Guid StudentId,
    string StudentName,
    string RollNumber,
    string? AdmissionNumber,
    string? ParentName,
    string? ParentPhone,
    Guid? ClassId,
    string? ClassName,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid? BranchId,
    string? BranchName,
    int PendingInvoicesCount,
    decimal TotalPendingDue,
    decimal ActiveHeadRate,
    List<string> ExistingRuleSummaries
);

public record BulkPoorStudentRosterResponseDto(
    List<BulkPoorStudentRowDto> Students,
    List<StudentDiscountHeadOptionDto> FeeHeads,
    DateTime CurrentSessionEnd,
    string CurrentSessionLabel,
    int TotalCount = 0,
    int PageNumber = 1,
    int PageSize = 50,
    decimal TotalPendingDueAll = 0m
);

public record BulkApplyStudentDiscountRequestDto(
    List<Guid> StudentIds,
    Guid? FeeHeadId,
    string? TargetHeadName,
    string ConcessionType,
    string Title,
    string DiscountMode,
    decimal DiscountValue,
    string ApplicationScope, // "PendingAndFuture" | "SelectedPendingInvoices" | "FutureOnly"
    string PendingBillMode = "ConcessionItem", // "ConcessionItem" | "RemoveHead"
    DateTime? ApplicableFrom = null,
    DateTime? ApplicableTo = null,
    string? ApprovedBy = null,
    string? Remarks = null
);

public record BulkApplyStudentDiscountResultDto(
    int StudentsProcessed,
    int ConcessionsSavedCount,
    int InvoicesUpdatedCount,
    int HeadsRemovedCount,
    decimal TotalDiscountApplied,
    string Message,
    string? MessageHi = null
);

public record FeeMonthExemptionDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    Guid? ClassId,
    string? ClassName,
    Guid? BatchId,
    string? BatchName,
    string ScopeMode,
    int Year,
    int Month,
    string PeriodLabel,
    string WaiverScope,
    decimal DiscountPercent,
    List<Guid> FeeHeadIds,
    string InvoiceAction,
    bool CreditPaidToAdvance,
    string Reason,
    int AffectedInvoicesCount,
    decimal TotalWaivedAmount,
    int AdvanceCreditedStudentsCount,
    bool IsActive,
    string? CreatedBy,
    DateTime CreatedAt,
    DateTime? RevertedAt,
    string? RevertedBy
);

public record FeeMonthExemptionsPagedResponseDto(
    List<FeeMonthExemptionDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int ActiveCount,
    List<int> AvailableYears
);

public record CreateMonthExemptionRequestDto(
    int Year,
    int Month,
    Guid? BranchId = null,
    string ScopeMode = "school",
    List<Guid>? ClassIds = null,
    Guid? BatchId = null,
    string WaiverScope = "FullMonth",
    decimal DiscountPercent = 100m,
    List<Guid>? FeeHeadIds = null,
    string InvoiceAction = "CancelUnpaid",
    bool CreditPaidToAdvance = true,
    string Reason = ""
);

public record MonthExemptionPreviewDto(
    int EligibleStudentsCount,
    int UnpaidMonthlyInvoicesCount,
    decimal UnpaidMonthlyAmount,
    int PaidOrPartialInvoicesCount,
    decimal RefundableToAdvanceAmount,
    int ConsolidatedInvoicesAffectedCount,
    int AlreadyExemptedMatchesCount,
    List<int> AvailableYears
);

public record MonthExemptionApplyResultDto(
    int RulesCreatedCount,
    int CancelledInvoicesCount,
    int WaivedInvoicesCount,
    decimal TotalWaivedAmount,
    int AdvanceCreditedStudentsCount,
    decimal TotalAdvanceCredited,
    string Message,
    string? MessageHi = null
);

public record UpdateFeeConcessionStatusDto(
    string Status,
    string? Remarks = null
);

public record FeeConcessionStatsDto(
    int TotalActiveConcessions,
    int SiblingDiscountsActive,
    int MeritScholarshipsActive,
    int EwsRteActive,
    decimal TotalConcessionAmountBilled
);

// ─── Infirmary & First-Aid Sick Bay Management DTOs ──────────────────────────────
public record DispensedMedicineDto(
    Guid ItemId,
    string ItemName,
    string ItemCode,
    decimal Quantity,
    string? Dosage = null,
    string? Unit = null
);

public record InfirmaryVisitDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string VisitNumber,
    string PatientType,
    Guid? StudentId,
    Guid? StaffId,
    string PatientName,
    string? ClassOrDesignation,
    string? ContactPhone,
    DateTime VisitDate,
    string ChiefComplaints,
    string? SymptomsList,
    decimal? TemperatureF,
    int? PulseBpm,
    string? BloodPressure,
    int? SpO2,
    string Severity,
    bool BedRestRequired,
    string? BedNumber,
    DateTime? AdmittedAt,
    DateTime? DischargedAt,
    string BedStatus,
    string? Diagnosis,
    string? TreatmentGiven,
    List<DispensedMedicineDto>? MedicinesDispensed,
    bool ParentContacted,
    DateTime? ParentContactedAt,
    string? ParentNotificationNotes,
    bool ReferredToHospital,
    string? HospitalName,
    bool SentHome,
    string? AccompaniedBy,
    string? AttendingStaffName,
    string Status,
    string? Remarks,
    DateTime CreatedAt
);

public record CreateInfirmaryVisitDto(
    Guid? BranchId,
    string PatientType,
    Guid? StudentId,
    Guid? StaffId,
    string PatientName,
    string? ClassOrDesignation,
    string? ContactPhone,
    DateTime? VisitDate,
    string ChiefComplaints,
    string? SymptomsList,
    decimal? TemperatureF,
    int? PulseBpm,
    string? BloodPressure,
    int? SpO2,
    string Severity,
    bool BedRestRequired,
    string? BedNumber,
    DateTime? AdmittedAt,
    string? Diagnosis,
    string? TreatmentGiven,
    List<DispensedMedicineDto>? MedicinesDispensed,
    bool ParentContacted,
    DateTime? ParentContactedAt,
    string? ParentNotificationNotes,
    bool ReferredToHospital,
    string? HospitalName,
    bool SentHome,
    string? AccompaniedBy,
    string? AttendingStaffName,
    string? Status,
    string? Remarks
);

public record UpdateInfirmaryVisitDto(
    string? ChiefComplaints,
    string? SymptomsList,
    decimal? TemperatureF,
    int? PulseBpm,
    string? BloodPressure,
    int? SpO2,
    string? Severity,
    bool? BedRestRequired,
    string? BedNumber,
    DateTime? AdmittedAt,
    DateTime? DischargedAt,
    string? BedStatus,
    string? Diagnosis,
    string? TreatmentGiven,
    List<DispensedMedicineDto>? MedicinesDispensed,
    bool? ParentContacted,
    DateTime? ParentContactedAt,
    string? ParentNotificationNotes,
    bool? ReferredToHospital,
    string? HospitalName,
    bool? SentHome,
    string? AccompaniedBy,
    string? AttendingStaffName,
    string? Status,
    string? Remarks
);

public record DischargeInfirmaryVisitDto(
    DateTime? DischargedAt,
    string? Status = "Discharged",
    string? Remarks = null
);

public record InfirmaryStatsDto(
    int TodayVisitsCount,
    int CurrentlyOccupiedBeds,
    int SevereReferredMonthCount,
    decimal TotalMedicinesDispensedUnits,
    int TotalStudentVisitsMonth,
    int TotalStaffVisitsMonth
);

// ─── PTM Scheduler & Grievance Helpdesk DTOs ──────────────────────────────

public record PtmSessionDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string Title,
    string? AcademicYear,
    DateTime MeetingDate,
    string StartTime,
    string EndTime,
    string MeetingMode,
    string? VenueOrLink,
    string DivisionScope,
    Guid? TargetClassId,
    string? TargetClassName,
    string? TargetSection,
    Guid? TargetBatchId,
    string? TargetBatchName,
    string OrganizerName,
    string? Agenda,
    string Status,
    DateTime CreatedAt,
    int BookingsCount,
    int AttendedCount
);

public record CreatePtmSessionDto(
    string Title,
    string? AcademicYear,
    DateTime MeetingDate,
    string StartTime,
    string EndTime,
    string MeetingMode,
    string? VenueOrLink,
    string? DivisionScope,
    Guid? TargetClassId,
    string? TargetClassName,
    string? TargetSection,
    Guid? TargetBatchId,
    string? TargetBatchName,
    string OrganizerName,
    string? Agenda,
    string? Status = "Scheduled"
);

public record UpdatePtmSessionDto(
    string Title,
    string? AcademicYear,
    DateTime MeetingDate,
    string StartTime,
    string EndTime,
    string MeetingMode,
    string? VenueOrLink,
    string? DivisionScope,
    Guid? TargetClassId,
    string? TargetClassName,
    string? TargetSection,
    Guid? TargetBatchId,
    string? TargetBatchName,
    string OrganizerName,
    string? Agenda,
    string Status
);

public record PtmBookingDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    Guid PtmSessionId,
    string SessionTitle,
    DateTime MeetingDate,
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? ClassName,
    string? ParentName,
    string? ParentPhone,
    string? SlotTime,
    string ParentAttended,
    string? TeacherName,
    string? TeacherFeedback,
    string? ParentFeedback,
    string? ActionPoints,
    bool FollowUpRequired,
    DateTime? FollowUpDate,
    DateTime? AttendedAt,
    DateTime CreatedAt
);

public record CreatePtmBookingDto(
    Guid PtmSessionId,
    Guid StudentId,
    string? SlotTime,
    string? TeacherName,
    string? ParentAttended = "Pending",
    string? TeacherFeedback = null,
    string? ParentFeedback = null,
    string? ActionPoints = null,
    bool FollowUpRequired = false,
    DateTime? FollowUpDate = null
);

public record UpdatePtmBookingDto(
    string? SlotTime,
    string? TeacherName,
    string ParentAttended,
    string? TeacherFeedback,
    string? ParentFeedback,
    string? ActionPoints,
    bool FollowUpRequired,
    DateTime? FollowUpDate
);

public record PtmStatsDto(
    int TotalSessions,
    int UpcomingSessions,
    int TotalBookings,
    int TotalAttended,
    decimal AttendanceRatePercentage,
    int PendingFollowUps
);

public record GrievanceTicketDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string TicketNumber,
    string DivisionScope,
    Guid? StudentId,
    string? StudentName,
    string? AdmissionNumber,
    string? ClassName,
    string RaisedByName,
    string RaisedByRole,
    string ContactPhone,
    string? ContactEmail,
    string Category,
    string Priority,
    string Subject,
    string Description,
    string Status,
    Guid? AssignedToUserId,
    string? AssignedToName,
    string? ResolutionSummary,
    DateTime? ResolvedAt,
    string? ResolvedByName,
    DateTime CreatedAt,
    int CommentsCount
);

public record GrievanceCommentDto(
    Guid Id,
    Guid TicketId,
    Guid? BranchId,
    string AuthorName,
    string AuthorRole,
    string Comment,
    bool IsInternal,
    DateTime CreatedAt
);

public record CreateGrievanceTicketDto(
    Guid? StudentId,
    string? DivisionScope,
    string RaisedByName,
    string RaisedByRole,
    string ContactPhone,
    string? ContactEmail,
    string Category,
    string Priority,
    string Subject,
    string Description,
    Guid? AssignedToUserId,
    string? AssignedToName
);

public record UpdateGrievanceStatusDto(
    string Status,
    string? ResolutionSummary,
    string? ResolvedByName,
    Guid? AssignedToUserId,
    string? AssignedToName
);

public record AddGrievanceCommentDto(
    string AuthorName,
    string AuthorRole,
    string Comment,
    bool IsInternal
);

public record GrievanceStatsDto(
    int TotalTickets,
    int OpenTickets,
    int InProgressTickets,
    int ResolvedTickets,
    int UrgentTickets,
    decimal ResolutionRatePercentage
);

// ── Smart Fee Recovery AI Agent DTOs ─────────────────────────────
public record FeeRecoveryPlanItemDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? ParentName,
    string? ParentPhone,
    string? ProfilePhoto,
    Guid? InvoiceId,
    string? InvoiceNumber,
    decimal TotalOverdueAmount,
    int DaysOverdue,
    string RiskLevel,
    string Status,
    string RecommendedChannel,
    string RecommendedTone,
    string GeneratedMessage,
    string? AiRationale,
    int FollowUpCount,
    DateTime? LastFollowUpAt,
    DateTime? NextFollowUpScheduledAt,
    DateTime? ActivePromiseDate,
    decimal? ActivePromiseAmount,
    string? ActivePromiseContact,
    DateTime CreatedAt,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false,
    string DivisionTag = "Hybrid"
);

public record FeeRecoverySummaryKpiDto(
    decimal TotalOverdueAmount,
    int TotalDefaultersCount,
    int CriticalCount,
    int HighRiskCount,
    int ModerateCount,
    int LowRiskCount,
    int ActivePromisesCount,
    decimal ActivePromisesAmount,
    int RecoveredCount,
    decimal TotalRecoveredAmount,
    DateTime? LastAnalysisRunAt
);

public record RunFeeRecoveryAnalysisRequestDto(
    Guid? BranchId,
    Guid? ClassId,
    Guid? BatchId,
    int MinDaysOverdue = 1,
    string? AcademicScope = "All"
);

public record DispatchRecoveryNudgeRequestDto(
    Guid PlanId,
    string? CustomMessage,
    string? OverrideChannel
);

public record BatchDispatchNudgesRequestDto(
    List<Guid> PlanIds
);

public record RecordPromiseToPayDto(
    Guid StudentId,
    Guid? RecoveryPlanId,
    Guid? InvoiceId,
    decimal PromisedAmount,
    DateTime PromisedDate,
    string ContactPerson,
    string ContactPhone,
    string? Notes
);

public record UpdatePromiseStatusDto(
    bool IsKept,
    bool IsBroken,
    decimal? SettledAmount,
    string? Notes
);

public record FeePromiseItemDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassName,
    string? BatchName,
    decimal PromisedAmount,
    DateTime PromisedDate,
    string ContactPerson,
    string ContactPhone,
    string? Notes,
    bool IsKept,
    bool IsBroken,
    DateTime? SettledAt,
    decimal? SettledAmount,
    string RecordedByName,
    DateTime CreatedAt,
    bool IsSchoolStudent = false,
    bool IsCoachingStudent = false,
    string DivisionTag = "Hybrid"
);

public record AiGenerateDailyDiaryRequestDto(
    Guid? ClassId,
    Guid? SectionId,
    Guid? BatchId,
    DateTime? Date,
    List<string>? Subjects,
    string? AcademicScope = "School"
);

public record AiGenerateDailyDiaryResultDto(
    List<DailySubjectTaskItem> ClassWork,
    List<DailySubjectTaskItem> HomeWork,
    string ClassName,
    string AiRationale,
    DateTime GeneratedDate
);

public record PreviewDuesVoiceRequestDto(
    string? ParentName,
    string? StudentName,
    string? ClassName,
    decimal DueAmount,
    string? MonthName,
    int DueDay,
    string? InstituteName,
    string? VoiceGender,
    string? CustomScript = null
);

public record PreviewDuesVoiceResultDto(
    string HindiScript,
    string AudioBase64,
    string ContentType,
    int ByteLength
);

public record WhatsAppTestResultDto(
    bool Success,
    string Message,
    string RecipientPhone,
    string GatewayMode,
    DateTime SentAt
);

public record SendDuesTestWhatsAppRequestDto(
    string RecipientPhone,
    string? StudentName,
    string? ParentName,
    string? ClassName,
    decimal DueAmount,
    string? VoiceGender
);

public record FeeDueAutomationStatusDto(
    bool FeeDueRemindersEnabled,
    bool FeeDueVoiceNoteEnabled,
    string FeeDueVoiceGender,
    int FeeDueReminderDayOfMonth,
    int FeeDueDaysPrior,
    bool HasMetaCloudApiConfigured,
    string? WhatsAppPhoneNumberId,
    DateTime? LastFeeReminderDate
);

public record UpdateFeeDueAutomationSettingsDto(
    bool FeeDueRemindersEnabled,
    bool FeeDueVoiceNoteEnabled,
    string FeeDueVoiceGender,
    int FeeDueReminderDayOfMonth,
    int? FeeDueDaysPrior,
    string? WhatsAppCloudApiToken,
    string? WhatsAppPhoneNumberId,
    string? WhatsAppBusinessAccountId
);

// --- Teacher Copilot & Autonomous Academic Paper / Lesson Plan DTOs ---

public record QuestionItemDto(
    int QuestionNumber,
    string QuestionTextEn,
    string? QuestionTextHi,
    int Marks,
    string QuestionType, // MCQ, VeryShort, Short, Long, CaseStudy
    List<string>? OptionsEn,
    List<string>? OptionsHi,
    string? CorrectAnswerOrKey,
    string? StepWiseExplanation
);

public record QuestionSectionDto(
    string SectionName, // e.g. "Section A", "Section B"
    string SectionTitle, // e.g. "Multiple Choice Questions (1 Mark Each)"
    int MarksPerQuestion,
    int TotalQuestions,
    int SectionTotalMarks,
    List<QuestionItemDto> Questions
);

public record GenerateQuestionPaperRequestDto(
    Guid? BranchId,
    string Title,
    string Subject,
    string ClassName,
    string? BoardOrCurriculum,
    int TotalMarks,
    int DurationMinutes,
    string DifficultyLevel, // Easy, Moderate, Challenging, Balanced
    string Language, // English, Hindi, Bilingual
    string ChaptersList,
    bool IncludeSolutions
);

public record TeacherQuestionPaperDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Title,
    string Subject,
    string ClassName,
    string BoardOrCurriculum,
    int TotalMarks,
    int DurationMinutes,
    string DifficultyLevel,
    string Language,
    string ChaptersList,
    string GeneralInstructions,
    List<QuestionSectionDto> Sections,
    string? MarkingSchemeHtmlOrJson,
    string CreatedBy,
    DateTime CreatedAt
);

public record LessonPeriodItemDto(
    int PeriodNumber,
    string PhaseName, // e.g. "Engage", "Explore", "Explain", "Elaborate", "Evaluate"
    string KeyConcept,
    string TeacherAction,
    string StudentActivity,
    string TeachingAidsUsed,
    string AssessmentCheck
);

public record GenerateAiLessonPlanRequestDto(
    Guid? BranchId,
    string Subject,
    string ClassName,
    string TopicOrChapter,
    int TotalPeriods,
    string? PedagogicalApproach
);

public record TeacherAiLessonPlanDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Title,
    string Subject,
    string ClassName,
    string TopicOrChapter,
    int TotalPeriods,
    string PedagogicalApproach,
    string LearningObjectives,
    string TeachingAidsAndResources,
    List<LessonPeriodItemDto> Periods,
    string FormativeAssessmentQuestions,
    string HomeworkAndWorksheetAssignment,
    string CreatedBy,
    DateTime CreatedAt
);

// --- Principal AI Morning Briefing Desk DTOs ---

public record BriefingFinancialsDto(
    decimal TodayCollection,
    decimal TodayCash,
    decimal TodayOnlineOrUpi,
    decimal TodayChequeOrOther,
    decimal MonthToDateCollection,
    decimal TodayExpense,
    int ReceiptsIssuedTodayCount
);

public record BriefingAttendanceDto(
    int TotalStudents,
    int PresentStudents,
    int AbsentStudents,
    int LateStudents,
    decimal AttendancePercentage,
    int UnmarkedStudentsCount,
    List<string> LowAttendanceAlerts
);

public record AbsentTeacherSummaryDto(
    Guid TeacherId,
    string TeacherName,
    string Designation,
    string LeaveTypeOrStatus,
    string? Reason,
    int AffectedPeriodsCount
);

public record BriefingStaffStatusDto(
    int TotalStaff,
    int PresentStaff,
    int AbsentStaff,
    int StaffOnLeave,
    List<AbsentTeacherSummaryDto> AbsentTeachers
);

public record BriefingBirthdayItemDto(
    Guid Id,
    string Name,
    string Role, // "Student" | "Staff"
    string? ClassOrDesignation,
    string? Phone,
    string? PhotoUrl
);

public record BriefingActionItemDto(
    string Category, // "Academic" | "Finance" | "Staff" | "Admission"
    string Title,
    string Description,
    string Severity, // "Critical" | "Warning" | "Info"
    string ActionUrl
);

public record PrincipalMorningBriefingDto(
    DateTime BriefingDateUtc,
    string BriefingDateIstFormatted,
    string InstituteName,
    string? BranchName,
    string GreetingMessageHindi,
    string GreetingMessageEnglish,
    string AiSpokenScriptHindi,
    string AiSpokenScriptEnglish,
    BriefingFinancialsDto Financials,
    BriefingAttendanceDto Attendance,
    BriefingStaffStatusDto Staff,
    List<BriefingBirthdayItemDto> BirthdaysToday,
    List<BriefingActionItemDto> ActionItems
);

// ─── AI Camera / Face Attendance Scanner DTOs ──────────────────────────────
public class AiAttendanceRosterItemDto
{
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string RollNumber { get; set; } = string.Empty;
    public string? SchoolRollNumber { get; set; }
    public string? CoachingRollNumber { get; set; }
    public string? AdmissionNumber { get; set; }
    public string? ProfilePhoto { get; set; }
    public string? ParentName { get; set; }
    public string? ParentWhatsAppPhone { get; set; }
    public string? ClassName { get; set; }
    public string? SectionName { get; set; }
    public string? BatchName { get; set; }
    public bool IsSchoolStudent { get; set; }
    public bool IsCoachingStudent { get; set; }
    public string AttendanceStatus { get; set; } = "Unmarked"; // Present, Late, Absent, HalfDay, Unmarked
    public string? CheckInTime { get; set; }
    public string? CheckOutTime { get; set; }
    public string? Remarks { get; set; }
    public string? CaptureSource { get; set; }
    public DateTime? PunchDate { get; set; }
}

public class AiAttendancePunchRequestDto
{
    public Guid StudentId { get; set; }
    public DateTime? AttendanceDate { get; set; }
    public string Status { get; set; } = "Present";
    public string? CheckInTime { get; set; }
    public string? Remarks { get; set; }
    public bool SendWhatsAppAlert { get; set; } = false;
}

public class AiAttendanceBulkPunchRequestDto
{
    public List<Guid> StudentIds { get; set; } = new();
    public DateTime? AttendanceDate { get; set; }
    public string Status { get; set; } = "Present";
    public string? Remarks { get; set; }
    public bool SendWhatsAppAlert { get; set; } = false;
}

public class AiAttendancePhotoUploadRequestDto
{
    public Guid StudentId { get; set; }
    public string PhotoBase64 { get; set; } = string.Empty;
}

public class AiAttendanceSummaryDto
{
    public int TotalStudents { get; set; }
    public int PresentCount { get; set; }
    public int AbsentCount { get; set; }
    public int LateCount { get; set; }
    public int UnmarkedCount { get; set; }
    public decimal AttendancePercentage { get; set; }
    public List<AiAttendanceRosterItemDto> RecentPunches { get; set; } = new();
}

public record StaffDepartmentDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Name,
    string? Code,
    string? Description,
    bool IsActive,
    int StaffCount,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public record SaveStaffDepartmentDto(
    string Name,
    string? Code = null,
    string? Description = null,
    Guid? BranchId = null,
    bool IsActive = true
);

public record StaffClassificationDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Name,
    string? CodePrefix,
    string BaseStaffType,
    string? Description,
    bool IsActive,
    int StaffCount,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public record SaveStaffClassificationDto(
    string Name,
    string? CodePrefix = null,
    string BaseStaffType = "Teaching",
    string? Description = null,
    Guid? BranchId = null,
    bool IsActive = true
);

public record StaffDesignationDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Name,
    string? Code,
    string? Description,
    bool IsActive,
    int StaffCount,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public record SaveStaffDesignationDto(
    string Name,
    string? Code = null,
    string? Description = null,
    Guid? BranchId = null,
    bool IsActive = true
);

// ==========================================
// CO-CURRICULAR ACTIVITIES, HOUSES & CO-SCHOLASTIC GRADES DTOs
// ==========================================
public record ReportCardCoScholasticItemDto(
    string AreaName,
    string Grade,
    string? Remarks = null
);

public record SchoolHouseDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Name,
    string ColorHex,
    string? Motto,
    Guid? CoordinatorTeacherId,
    string? CoordinatorName,
    int BonusPoints,
    int EarnedActivityPoints,
    int TotalPoints,
    int MemberCount,
    bool IsActive,
    DateTime CreatedAt,
    string DivisionScope = "School"
);

public record SaveSchoolHouseDto(
    string Name,
    string ColorHex = "#2563eb",
    string? Motto = null,
    Guid? CoordinatorTeacherId = null,
    string? CoordinatorName = null,
    int BonusPoints = 0,
    Guid? BranchId = null,
    bool IsActive = true,
    string DivisionScope = "School"
);

public record HouseStudentRowDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    bool IsSchoolStudent,
    bool IsCoachingStudent,
    Guid? HouseId,
    string? HouseName,
    string? HouseColorHex,
    string? ProfilePhoto,
    string? ParentName = null,
    string? ParentWhatsAppPhone = null
);

public record BulkAssignHouseDto(
    List<Guid> StudentIds,
    Guid? HouseId
);

public record CoCurricularActivityDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Title,
    string Category,
    string ActivityType,
    Guid? SchoolEventId,
    string? SchoolEventTitle,
    Guid? CoachTeacherId,
    string? CoachName,
    string? ScheduleText,
    string? Venue,
    int? MaxCapacity,
    string? AcademicSession,
    string? Description,
    int ParticipantCount,
    int SessionDatesCount,
    bool IsActive,
    DateTime CreatedAt,
    string DivisionScope = "School"
);

public record SaveCoCurricularActivityDto(
    string Title,
    string Category = "Sports",
    string ActivityType = "Club",
    Guid? SchoolEventId = null,
    Guid? CoachTeacherId = null,
    string? CoachName = null,
    string? ScheduleText = null,
    string? Venue = null,
    int? MaxCapacity = null,
    string? AcademicSession = null,
    string? Description = null,
    Guid? BranchId = null,
    bool IsActive = true,
    string DivisionScope = "School"
);

public record ActivityParticipantDto(
    Guid EnrollmentId,
    Guid ActivityId,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? BatchName,
    string? HouseName,
    string? HouseColorHex,
    string RoleTitle,
    string Status,
    string? PerformanceGrade,
    int HousePointsEarned,
    string? Remarks,
    DateTime EnrolledAt,
    int PresentSessions,
    int TotalSessions,
    string? ParentName = null,
    string? ParentWhatsAppPhone = null
);

public record EnrollActivityStudentsDto(
    List<Guid> StudentIds,
    string RoleTitle = "Participant"
);

public record UpdateActivityParticipantDto(
    string RoleTitle,
    string Status,
    string? PerformanceGrade,
    int HousePointsEarned,
    string? Remarks
);

public record ActivityAttendanceRowDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassName,
    string? SectionName,
    string? HouseName,
    string? HouseColorHex,
    string RoleTitle,
    string Status,
    string? Remarks,
    int PresentSessions,
    int TotalSessions,
    string? AttendanceSource = null,
    string? CheckInTime = null,
    string? ParentName = null,
    string? ParentWhatsAppPhone = null
);

public record SaveActivityAttendanceItemDto(
    Guid StudentId,
    string Status,
    string? Remarks = null
);

public record SaveActivityAttendanceDto(
    DateTime SessionDate,
    List<SaveActivityAttendanceItemDto> Items
);

public record CoScholasticGradeCellDto(
    string AreaName,
    string Grade,
    string? Remarks = null
);

public record StudentCoScholasticRowDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber,
    string? ClassName,
    string? SectionName,
    string? HouseName,
    string? HouseColorHex,
    List<CoScholasticGradeCellDto> Grades
);

public record CoScholasticMatrixDto(
    Guid ClassId,
    string ClassName,
    string AcademicYear,
    string ExamType,
    List<string> Areas,
    List<StudentCoScholasticRowDto> Students
);

public record SaveStudentCoScholasticItemDto(
    Guid StudentId,
    string AreaName,
    string Grade,
    string? Remarks = null
);

public record SaveClassCoScholasticGradesDto(
    Guid ClassId,
    Guid? SectionId,
    string AcademicYear,
    string ExamType,
    List<SaveStudentCoScholasticItemDto> Items
);

public record CoCurricularSummaryDto(
    int TotalHouses,
    int ActiveActivities,
    int TotalEnrollments,
    int LinkedEventsCount,
    decimal OverallAttendancePct,
    int CoScholasticAssessmentsCount
);

public record OnlineClassSessionDto(
    Guid Id,
    Guid TenantId,
    Guid? BranchId,
    string? BranchName,
    string Title,
    string SubjectName,
    string? Topic,
    string AcademicScope,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid? TeacherId,
    string TeacherName,
    DateTime ScheduledDate,
    string StartTime,
    string EndTime,
    string RoomCode,
    string ProviderType,
    string? MeetingUrl,
    string? RecordingUrl,
    string Status,
    bool AllowStudentMic,
    bool AllowStudentCamera,
    bool AllowStudentChat,
    bool AutoMarkAttendance,
    DateTime? StartedAt,
    DateTime? EndedAt,
    DateTime CreatedAt,
    int JoinedCount,
    bool CurrentUserJoined,
    int AttachmentCount = 0
);

public record CreateOnlineClassSessionDto(
    string Title,
    string SubjectName,
    string? Topic,
    string AcademicScope,
    Guid? ClassId,
    Guid? SectionId,
    Guid? BatchId,
    Guid? TeacherId,
    DateTime ScheduledDate,
    string StartTime,
    string EndTime,
    string ProviderType = "BuiltInVideoRoom",
    string? MeetingUrl = null,
    bool AllowStudentMic = false,
    bool AllowStudentCamera = false,
    bool AllowStudentChat = true,
    bool AutoMarkAttendance = true,
    bool StartImmediately = false
);

public record GoLiveFromSlotDto(
    Guid AssignmentId,
    DateTime? ScheduledDate = null,
    string? Topic = null,
    string ProviderType = "BuiltInVideoRoom",
    string? MeetingUrl = null,
    bool AllowStudentMic = false,
    bool AllowStudentChat = true,
    bool AutoMarkAttendance = true
);

public record EndOnlineClassDto(string? RecordingUrl = null);

public record OnlineClassTimetableSlotDto(
    Guid AssignmentId,
    string SubjectName,
    string AcademicScope,
    Guid? ClassId,
    string? ClassName,
    Guid? SectionId,
    string? SectionName,
    Guid? BatchId,
    string? BatchName,
    Guid TeacherId,
    string TeacherName,
    string TimeSlot,
    string StartTime,
    string EndTime,
    Guid? ExistingSessionId,
    string? ExistingSessionStatus
);

public record OnlineClassAttendanceDto(
    Guid Id,
    Guid SessionId,
    Guid? StudentId,
    string? StudentCode,
    Guid UserId,
    string ParticipantName,
    string ParticipantRole,
    DateTime JoinedAt,
    DateTime? LeftAt,
    int DurationMinutes,
    int JoinCount,
    bool IsAutoMarkedPresent
);

public record OnlineClassAbsentStudentDto(
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? AdmissionNumber
);

public record OnlineClassAttendanceReportDto(
    Guid SessionId,
    string Title,
    string SubjectName,
    int TotalEligibleStudents,
    int JoinedStudentsCount,
    List<OnlineClassAttendanceDto> Participants,
    List<OnlineClassAbsentStudentDto> AbsentStudents
);

public record OnlineClassChatMessageDto(
    Guid Id,
    Guid SessionId,
    string SenderName,
    string SenderRole,
    bool IsHost,
    string Message,
    string? AttachmentUrl,
    string? AttachmentFileName,
    long? FileSizeBytes,
    string MessageType,
    DateTime SentAtUtc
);

public record OnlineClassAttachmentItemDto(
    Guid Id,
    Guid SessionId,
    string SessionTitle,
    string SubjectName,
    string AcademicScope,
    string AudienceLabel,
    DateTime ScheduledDate,
    string SenderName,
    string SenderRole,
    string AttachmentUrl,
    string AttachmentFileName,
    long FileSizeBytes,
    string MessageType,
    string Message,
    DateTime SentAtUtc
);

public record BulkDeleteOnlineAttachmentsDto(List<Guid> Ids);

public record OnlineClassAttachmentsPagedResultDto(
    List<OnlineClassAttachmentItemDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int TotalPages,
    long TotalBytes
);

// ── Dynamic Admission Offers & Early Bird Schemes ──

public record AdmissionOfferCustomSlabDto(
    string? SlabName,
    DateTime FromDate,
    DateTime ToDate,
    Guid? FeeHeadId,
    string DiscountMode,
    decimal DiscountValue,
    string DurationScope,
    int FreeMonthsCount = 1
);

public record AdmissionOfferSelectionDto(
    string SelectionType = "None", // None | Campaign | CustomDesk
    Guid? CampaignId = null,
    string? ApproachType = null, // DateRangeWaiver | PhaseWiseSlabs | FirstNMonthsFree
    string? CustomTitle = null,
    Guid? FeeHeadId = null,
    string? DiscountMode = "Percentage",
    decimal DiscountValue = 0m,
    DateTime? OfferFromDate = null,
    DateTime? OfferToDate = null,
    int FreeMonthsCount = 1,
    string? DurationScope = "AdmissionMonthOnly",
    bool StackableWithSibling = false,
    List<AdmissionOfferCustomSlabDto>? CustomSlabs = null
);

public record AdmissionOfferSlabInputDto(
    int SlabOrder,
    string SlabName,
    DateTime SlabFromDate,
    DateTime SlabToDate,
    Guid? FeeHeadId,
    string DiscountMode,
    decimal DiscountValue,
    string DurationScope,
    int FreeMonthsCount = 1
);

public record CreateAdmissionOfferCampaignDto(
    string Title,
    string? PromoCode,
    string? Description,
    string ApproachType, // DateRangeWaiver | PhaseWiseSlabs | FirstNMonthsFree
    string ScopeMode, // all | school | coaching
    List<Guid>? TargetClassIds,
    List<Guid>? TargetBatchIds,
    string EligibleAdmissionType, // NewAdmissionOnly | NewAndReAdmission
    DateTime OfferStartDate,
    DateTime OfferEndDate,
    int? MaxSeatsLimit,
    bool StackableWithSibling,
    Guid? BranchId,
    List<AdmissionOfferSlabInputDto> Slabs
);

public record AdmissionOfferSlabDto(
    Guid Id,
    int SlabOrder,
    string SlabName,
    DateTime SlabFromDate,
    DateTime SlabToDate,
    Guid? FeeHeadId,
    string? FeeHeadName,
    string DiscountMode,
    decimal DiscountValue,
    string DurationScope,
    int FreeMonthsCount
);

public record AdmissionOfferCampaignDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    string Title,
    string? PromoCode,
    string? Description,
    string ApproachType,
    string ScopeMode,
    List<Guid> TargetClassIds,
    List<Guid> TargetBatchIds,
    string EligibleAdmissionType,
    DateTime OfferStartDate,
    DateTime OfferEndDate,
    int? MaxSeatsLimit,
    int RedeemedCount,
    bool StackableWithSibling,
    bool IsActive,
    string? CreatedBy,
    DateTime CreatedAt,
    List<AdmissionOfferSlabDto> Slabs
);

public record AdmissionOfferRedemptionDto(
    Guid Id,
    Guid? CampaignId,
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? ClassOrBatchName,
    string? BranchName,
    string ApproachType,
    string CampaignTitle,
    string? SlabName,
    string? FeeHeadName,
    string DiscountMode,
    decimal DiscountValue,
    string DurationScope,
    int FreeMonthsCount,
    DateTime AdmissionDate,
    DateTime ApplicableFrom,
    DateTime? ApplicableTo,
    decimal EstimatedFirstBillSavings,
    bool IsCustomDeskOffer,
    string? AppliedBy,
    DateTime RedeemedAt
);

public record AdmissionOfferAnalyticsDto(
    int TotalCampaigns,
    int ActiveCampaigns,
    int TotalRedemptions,
    decimal TotalEstimatedSavings,
    List<AdmissionOfferRedemptionDto> RecentRedemptions
);

public record AdmissionOfferFeeHeadRateDto(
    Guid FeeHeadId,
    string Name,
    string Frequency,
    string Category,
    string ApplicableTo,
    decimal MatrixAmount
);

public record EligibleAdmissionOfferSlabMatchDto(
    Guid? SlabId,
    string SlabName,
    Guid? FeeHeadId,
    string FeeHeadName,
    decimal MasterHeadAmount,
    string DiscountMode,
    decimal DiscountValue,
    decimal CalculatedDiscountAmount,
    string DurationScope,
    int FreeMonthsCount
);

public record EligibleAdmissionOfferDto(
    Guid? CampaignId,
    string Title,
    string? PromoCode,
    string? Description,
    string ApproachType,
    int? MaxSeatsLimit,
    int RedeemedCount,
    int? RemainingSeats,
    bool StackableWithSibling,
    List<EligibleAdmissionOfferSlabMatchDto> MatchedRules,
    decimal TotalEstimatedFirstBillSavings
);

public record EligibleAdmissionOffersResponseDto(
    DateTime EvaluatedDateIst,
    List<AdmissionOfferFeeHeadRateDto> AvailableFeeHeads,
    List<EligibleAdmissionOfferDto> EligibleCampaigns
);

// ── Cashier Counter Closing, Cheque Clearance & Collection Register ──

public record CashierDayClosingRecordDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    DateTime ClosingDateIst,
    string ClosedByName,
    decimal SystemCashTotal,
    decimal SystemUpiTotal,
    decimal SystemBankTotal,
    decimal SystemChequeTotal,
    decimal SystemLibraryFineTotal,
    decimal SystemTotalCollected,
    int ReceiptsCount,
    decimal PhysicalCashCounted,
    decimal VarianceAmount,
    string? DenominationBreakdownJson,
    string? HandedOverTo,
    string? Remarks,
    string Status,
    string? VerifiedByName,
    DateTime? VerifiedAt,
    DateTime CreatedAt
);

public record CashierDayClosingSummaryDto(
    string DateIst,
    Guid? BranchId,
    string? BranchName,
    decimal SystemCashTotal,
    decimal SystemUpiTotal,
    decimal SystemBankTotal,
    decimal SystemChequeTotal,
    decimal SystemLibraryFineTotal,
    decimal SystemTotalCollected,
    int ReceiptsCount,
    List<CollectionRegisterRowDto> Receipts,
    List<CashierDayClosingRecordDto> Closings,
    decimal RefundsTotal = 0m
);

public record SubmitCashierDayClosingDto(
    string DateIst,
    Guid? BranchId,
    decimal PhysicalCashCounted,
    string? DenominationBreakdownJson,
    string? HandedOverTo,
    string? Remarks
);

public record ChequePaymentItemDto(
    Guid PaymentId,
    string ReceiptNumber,
    Guid InvoiceId,
    string InvoiceNumber,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassOrBatchName,
    string? ParentPhone,
    decimal AmountPaid,
    DateTime PaymentDate,
    string? ChequeNumber,
    string? ChequeBankName,
    string ChequeStatus,
    DateTime? ChequeClearedAt,
    bool IsReversed,
    string? Remarks
);

public record UpdateChequeStatusDto(
    string Status, // Deposited | Cleared | Bounced
    string? Remarks = null,
    decimal? BounceChargeAmount = null
);

public record CollectionRegisterRowDto(
    string ReceiptNumber,
    DateTime PaymentDate,
    Guid StudentId,
    string StudentName,
    string? RollNumber,
    string? ClassOrBatchName,
    string? BranchName,
    string ModeDisplay,
    string? TransactionRef,
    decimal CashAmount,
    decimal UpiAmount,
    decimal BankAmount,
    decimal ChequeAmount,
    decimal LibraryFineAmount,
    decimal AdvanceAmount,
    decimal TotalAmount,
    string HeadSummary
);

public record CollectionRegisterHeadTotalDto(
    string HeadName,
    decimal TotalCollected,
    int ReceiptCount
);

public record CollectionRegisterResponseDto(
    string FromDateIst,
    string ToDateIst,
    int TotalReceipts,
    decimal TotalCollected,
    decimal CashTotal,
    decimal UpiTotal,
    decimal BankTotal,
    decimal ChequeTotal,
    decimal LibraryFineTotal,
    decimal AdvanceTotal,
    List<CollectionRegisterHeadTotalDto> HeadTotals,
    List<CollectionRegisterRowDto> Rows
);

public record AdvanceRefundStudentContextDto(
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? RollNumber,
    string? ClassOrBatchName,
    string? ParentName,
    string? ParentPhone,
    Guid? BranchId,
    string? BranchName,
    decimal AdvanceBalance,
    string Status,
    decimal TotalFeePaid = 0m,
    decimal CautionPaid = 0m,
    decimal AlreadyCautionRefunded = 0m,
    decimal AvailablePaidRefundCap = 0m,
    bool CanOverrideDiscretionaryRefund = false
);

public record CreateStudentFeeRefundDto(
    Guid StudentId,
    string RefundType, // AdvanceBalance | CautionDeposit
    decimal Amount,
    string RefundMode, // Cash | UPI | BankTransfer
    string? TransactionRef,
    string? RecipientName,
    string Reason,
    string? RefundDateIst = null,
    bool AllowDiscretionaryOverride = false
);

public record StudentFeeRefundDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    string? AdmissionNumber,
    string? RollNumber,
    string? ClassOrBatchName,
    string? ParentName,
    string? BranchName,
    string VoucherNumber,
    string RefundType,
    decimal Amount,
    string RefundMode,
    string? TransactionRef,
    string? RecipientName,
    string Reason,
    string RefundedBy,
    DateTime RefundDate,
    DateTime CreatedAt,
    decimal RemainingAdvanceBalance
);

public record SplitMonthlyCreatedInvoiceDto(
    Guid InvoiceId,
    string InvoiceNumber,
    string Title,
    DateTime DueDate,
    decimal TotalAmount
);

public record SplitMonthlyInvoicesResultDto(
    string Message,
    string CancelledInvoiceNumber,
    int CreatedCount,
    decimal OriginalTotalAmount,
    List<SplitMonthlyCreatedInvoiceDto> CreatedInvoices
);

public record MonthlyCollectionSummaryRowDto(
    int Year,
    int Month,
    string MonthKey,
    string MonthLabel,
    int ReceiptsCount,
    decimal CashTotal,
    decimal UpiTotal,
    decimal BankTotal,
    decimal ChequeTotal,
    decimal LibraryFineTotal,
    decimal RefundsTotal,
    decimal GrossCollected,
    decimal NetCollection,
    decimal SharePercentage
);

public record DailyCollectionCalendarDayDto(
    string DateIst,
    int DayOfMonth,
    int ReceiptsCount,
    decimal CashTotal,
    decimal UpiTotal,
    decimal BankTotal,
    decimal ChequeTotal,
    decimal LibraryFineTotal,
    decimal RefundsTotal,
    decimal NetCollection
);

public record YearlyCollectionResponseDto(
    int Year,
    string PeriodType,
    string PeriodLabel,
    string StartDateIst,
    string EndDateIst,
    int TotalReceipts,
    decimal TotalGrossCollected,
    decimal TotalCash,
    decimal TotalUpi,
    decimal TotalBank,
    decimal TotalCheque,
    decimal TotalLibraryFines,
    decimal TotalRefunds,
    decimal TotalNetCollection,
    string ActiveMonthForCalendar,
    List<MonthlyCollectionSummaryRowDto> Months,
    List<DailyCollectionCalendarDayDto> DailyDays,
    List<CollectionRegisterHeadTotalDto> HeadTotals
);

public record GoogleCalendarConfigDto(
    bool Enabled,
    string? ClientId,
    bool HasClientSecret,
    string CalendarId,
    bool IsConnected,
    bool AutoSyncOnDayClose,
    DateTime? LastSyncAt,
    string? LastSyncStatus,
    string RedirectUriSuggestion
);

public record UpdateGoogleCalendarConfigDto(
    bool Enabled,
    string? ClientId,
    string? ClientSecret,
    string? CalendarId,
    bool AutoSyncOnDayClose,
    bool ClearConnection = false
);

public record GoogleCalendarSyncRequestDto(
    int Year,
    string PeriodType = "Calendar",
    Guid? BranchId = null,
    string? ScopeMode = null,
    string SyncGranularity = "Monthly", // Monthly | Daily
    string? MonthKey = null
);

public record GoogleCalendarSyncResultDto(
    bool Success,
    int SyncedEventsCount,
    int FailedCount,
    string Message,
    DateTime? LastSyncAt
);

public record YearlyMonthDayBarDto(
    string DateIst,
    string DayLabel,
    int ReceiptsCount,
    decimal NetCollection
);

public record YearlyMonthReceiptDetailDto(
    string ReceiptNumber,
    DateTime PaymentDate,
    string StudentName,
    string? ParentName,
    string? ParentPhone,
    string? RollOrAdmNumber,
    string? ClassOrBatch,
    string? BranchName,
    string PaymentMode,
    string? TransactionRef,
    string HeadsSummary,
    decimal Amount,
    bool IsRefund = false
);

public record YearlyMonthHoverDetailsDto(
    string MonthKey,
    string MonthLabel,
    int ReceiptsCount,
    decimal GrossCollected,
    decimal CashTotal,
    decimal UpiTotal,
    decimal BankTotal,
    decimal ChequeTotal,
    decimal LibraryFineTotal,
    decimal RefundsTotal,
    decimal NetCollection,
    List<CollectionRegisterHeadTotalDto> HeadTotals,
    List<YearlyMonthDayBarDto> DayBars,
    List<YearlyMonthReceiptDetailDto> Receipts
);




