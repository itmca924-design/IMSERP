import { environment } from '../../../environments/environment';

export const API_BASE = environment.apiUrl;

export interface StaffDepartmentDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive: boolean;
  staffCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StaffClassificationDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  name: string;
  codePrefix?: string | null;
  baseStaffType: 'Teaching' | 'NonTeaching';
  description?: string | null;
  isActive: boolean;
  staffCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StaffDesignationDto {
  id: string;
  tenantId: string;
  branchId?: string | null;
  branchName?: string | null;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive: boolean;
  staffCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherDto {
  id: string; employeeCode: string; fullName: string; fatherName?: string;
  gender: string; dateOfBirth?: string; qualification?: string; specialization?: string;
  experienceYears: number; phoneNumber: string; whatsAppPhone?: string;
  email?: string; address?: string; photoUrl?: string;
  joiningDate: string; leavingDate?: string; isActive: boolean;
  createdAt: string; assignedBatchCount: number;
  activeLibraryLoans?: number; pendingLibraryFines?: number;
  branchId?: string; branchName?: string;
  userId?: string; username?: string; hasLoginAccount?: boolean;
  staffType?: 'Teaching' | 'NonTeaching' | number;
  classificationId?: string | null;
  classificationName?: string | null;
  department?: string;
  designation?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  bankAccountHolder?: string;
  upiId?: string;
  panNumber?: string;
  aadhaarNumber?: string;
  uanNumber?: string;
  employmentType?: string;
  bloodGroup?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  biometricUserId?: string;
  classTeacherOf?: string;
  assignedClasses?: string[];
}
export interface BatchAssignmentDto {
  id: string; teacherId: string; teacherName: string; batchId?: string;
  batchName?: string; subject: string; daysOfWeek?: string; timeSlot?: string;
  isActive: boolean; assignedAt: string;
  classId?: string; className?: string; sectionId?: string; sectionName?: string;
  employeeCode?: string; photoUrl?: string; roomNumber?: string;
}
export interface MasterTimetableReportDto {
  items: BatchAssignmentDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalTeachersCount?: number;
  totalBatchesCount?: number;
  totalSubjectsCount?: number;
}
export interface CreateTeacherUserAccountDto {
  username: string;
  password: string;
  roleId?: string;
}
export interface AttendanceDto {
  id: string; teacherId: string; teacherName: string; employeeCode: string;
  attendanceDate: string; status: string; checkInTime?: string; checkOutTime?: string; remarks?: string; captureSource?: string; capturedAt?: string; stream?: string;
}
export interface AttendanceSettingsDto {
  studentMode: 'Manual' | 'Biometric' | 'Both';
  teacherMode: 'Manual' | 'Biometric' | 'Both';
  hostelMode?: 'Manual' | 'Biometric' | 'Both';
  teacherShiftStartTime?: string;
  teacherShiftEndTime?: string;
  teacherGracePeriodMinutes?: number;
  teacherHalfDayThresholdMinutes?: number;
  teacherAllowedLateDaysPerMonth?: number;
  teacherWeeklyOffPattern?: 'SundayOnly' | 'SaturdaySunday' | 'SecondFourthSaturday';
  studentShiftStartTime?: string;
  studentShiftEndTime?: string;
  studentGracePeriodMinutes?: number;
  studentHalfDayThresholdMinutes?: number;
  studentAllowedLateDaysPerMonth?: number;
  studentWeeklyOffPattern?: 'SundayOnly' | 'SaturdaySunday' | 'SecondFourthSaturday';
  enableStudentAbsenceFine?: boolean;
  absenceFineDaysThreshold?: number;
  absenceFineAmount?: number;
  absenceFineMode?: 'PerBlock' | 'Flat';
  coachingMode?: 'Manual' | 'Biometric' | 'Both';
  coachingWeeklyOffPattern?: 'SundayOnly' | 'SaturdaySunday' | 'SecondFourthSaturday';
  coachingMorningStartTime?: string;
  coachingMorningEndTime?: string;
  coachingMorningGraceMinutes?: number;
  coachingEveningStartTime?: string;
  coachingEveningEndTime?: string;
  coachingEveningGraceMinutes?: number;
}
export interface AttendancePermissionsDto {
  canChangeMode: boolean; canManualMark: boolean; canBiometricCapture: boolean;
  canMapBiometric: boolean; canCorrectAttendance: boolean;
}
export interface AttendanceSummaryDto {
  presentDays: number; absentDays: number; lateDays: number; halfDays: number;
  holidayDays: number; totalWorkingDays: number; attendancePercentage: number;
  allowedLateDays?: number; excessLateDays?: number; latePenaltyDays?: number; payableDays?: number;
}

export interface PayrollPreviewDto {
  teacherId: string; teacherName: string; employeeCode: string;
  month: number; year: number;
  basicSalary: number; hra: number; otherAllowances: number; grossSalary: number;
  pfDeduction: number; tdsDeduction: number; otherDeductions: number;
  totalWorkingDays: number; perDayRate: number;
  presentDays: number; absentDays: number; halfDays: number; lateDays: number;
  allowedLateDays: number; excessLateDays: number; latePenaltyDays: number;
  absentDeduction: number; halfDayDeduction: number; latePenaltyDeduction: number;
  totalAttendanceDeduction: number; pendingAdvance: number; recommendedNetPaid: number;
  hostelRentDeduction: number;
  transportFareDeduction: number;
  hostelRentInfo?: string;
  transportFareInfo?: string;
  unpaidLeaveDays?: number;
  paidLeaveDays?: number;
  arrearsAmount?: number;
  arrearsRemarks?: string;
  preJoiningDays?: number;
}
export interface SalaryDto {
  id: string; teacherId: string; teacherName: string;
  basicSalary: number; hra: number; otherAllowances: number; grossSalary: number;
  pfDeduction: number; tdsDeduction: number; otherDeductions: number; netSalary: number;
  effectiveFrom: string; effectiveTo?: string; isActive: boolean;
}

export interface StaffSalaryOverviewItem {
  teacher: TeacherDto;
  salary: SalaryDto | null;
  status: 'configured' | 'missing';
  selected?: boolean;
}

export interface StaffSalaryDirectoryKpis {
  totalActiveStaff: number;
  salaryConfigured: number;
  missingSalaryStructure: number;
  averageMonthlyGross: number;
}

export interface StaffSalaryDirectoryResponse {
  items: StaffSalaryOverviewItem[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  kpis: StaffSalaryDirectoryKpis;
  departments: string[];
}
export interface SalaryPaymentDto {
  id: string; teacherId: string; teacherName: string; employeeCode: string;
  paymentMonth: number; paymentYear: number; monthName: string; paymentDate: string;
  grossAmount: number; deductions: number; advanceAdjusted: number; netPaid: number;
  paymentMode: string; transactionRef?: string; receiptNumber: string;
  presentDays: number; absentDays: number; remarks?: string;
  workingDays?: number;
  halfDays?: number;
  lateDays?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  lopDays?: number;
  perDayRate?: number;
  basicSalary?: number;
  hra?: number;
  otherAllowances?: number;
  attendanceDeduction?: number;
  pfDeduction?: number;
  tdsDeduction?: number;
  otherStatutoryDeduction?: number;
  hostelDeduction?: number;
  transportDeduction?: number;
  arrearsAmount?: number;
  arrearsRemarks?: string;
  photoUrl?: string;
}

export interface MonthlyPayrollStaffItemDto {
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  designation?: string;
  department?: string;
  staffType?: string;
  hasSalaryStructure: boolean;
  isAlreadyPaid: boolean;
  paidPaymentId?: string;
  paidReceiptNumber?: string;
  paidDate?: string;
  grossAmount: number;
  attendanceDeductions: number;
  statutoryDeductions: number;
  advanceAdjusted: number;
  totalDeductions: number;
  netPaid: number;
  presentDays: number;
  absentDays: number;
  totalWorkingDays: number;
  selected?: boolean;
  facilityDeductions?: number;
  halfDays?: number;
  lateDays?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  unmarkedDays?: number;
  pendingFutureDays?: number;
  lopDays?: number;
  perDayRate?: number;
  arrearsAmount?: number;
  arrearsRemarks?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  bankAccountHolder?: string;
  upiId?: string;
}

export interface MonthlyPayrollSummaryDto {
  month: number;
  year: number;
  totalStaff: number;
  alreadyPaidCount: number;
  pendingCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNetPayable: number;
  items: MonthlyPayrollStaffItemDto[];
}

export interface BulkSalaryPaymentItemDto {
  teacherId: string;
  grossAmount: number;
  deductions: number;
  advanceAdjusted: number;
  netPaid: number;
  presentDays: number;
  absentDays: number;
  transactionRef?: string;
  remarks?: string;
  arrearsAmount?: number;
  arrearsRemarks?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  bankAccountHolder?: string;
  upiId?: string;
}

export interface BulkSalaryPaymentRequestDto {
  paymentMonth: number;
  paymentYear: number;
  paymentDate: string;
  paymentMode: string;
  transactionRef?: string;
  remarks?: string;
  allowEarlyDisbursal?: boolean;
  payments: BulkSalaryPaymentItemDto[];
}
export interface AdvanceDto {
  id: string; teacherId: string; teacherName: string; employeeCode: string;
  amount: number; requestDate: string; approvedDate?: string; reason?: string;
  status: string; adjustedInMonth?: number; adjustedInYear?: number;
  monthlyInstallment?: number;
  recoveredAmount?: number;
  installmentTenureMonths?: number;
  remainingBalance?: number;
  branchId?: string;
  branchName?: string;
}
export interface LeaveDto {
  id: string; teacherId: string; teacherName: string; employeeCode: string;
  leaveType: string; fromDate: string; toDate: string; totalDays: number;
  reason?: string; status: string; approvedBy?: string; approvedAt?: string;
  rejectionReason?: string; createdAt: string;
  isCancellationRequested?: boolean;
  isPartialCancellation?: boolean;
  cancellationFromDate?: string;
  cancellationToDate?: string;
  cancellationReason?: string;
  cancellationRequestedAt?: string;
  cancellationReviewedBy?: string;
  cancellationReviewedAt?: string;
  cancellationReviewRemarks?: string;
  isCancellationApproved?: boolean;
  deductibleDays?: number;
}

export interface RequestLeaveCancellationDto {
  isPartialCancellation: boolean;
  cancelFromDate?: string;
  cancelToDate?: string;
  reason: string;
}

export interface ReviewLeaveCancellationDto {
  approve: boolean;
  reviewRemarks?: string;
}

export interface TeacherAttendanceRegularizationDto {
  id: string;
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  attendanceDate: string;
  requestedStatus: string;
  requestedCheckIn?: string;
  requestedCheckOut?: string;
  reason: string;
  attachmentUrl?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  createdAt: string;
}

export interface ApplyRegularizationDto {
  teacherId: string;
  attendanceDate: string;
  requestedStatus: string;
  requestedCheckIn?: string;
  requestedCheckOut?: string;
  reason: string;
  attachmentUrl?: string;
}

export interface ReviewRegularizationDto {
  approve: boolean;
  reviewRemarks?: string;
}

export interface LeavePolicySettingsDto {
  annualCasualLeaveQuota: number;
  annualSickLeaveQuota: number;
  annualEarnedLeaveQuota: number;
  leaveAccrualFrequency: string;
  monthlyCasualLeaveAccrual: number;
  maxRegularizationDaysBackdated: number;
  maxRegularizationPerMonth: number;
  autoCancelLeaveOnBiometricPunch: boolean;
  allowFullDayLeaveIfMarkedPresent: boolean;
  excludeHolidaysFromLeaveCount?: boolean;
  excludeSundaysFromLeaveCount?: boolean;
  salaryDivisorMode?: string;
  latePenaltyMode?: string;
  latePenaltyThresholdDays?: number;
  latePenaltyDeductionFactor?: number;
  autoCalculateStatutoryPF?: boolean;
  autoCalculateStatutoryESI?: boolean;
  autoPostPayrollToDayBook?: boolean;
  autoSendWhatsAppPayslip?: boolean;
  noticePeriodDays?: number;
}

export interface TeacherLeaveBalanceItemDto {
  leaveType: string;
  allocatedDays: number;
  accruedToDate: number;
  usedDays: number;
  pendingDays: number;
  availableBalance: number;
}

export interface TeacherLeaveBalancesSummaryDto {
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  balances: TeacherLeaveBalanceItemDto[];
  regularizationsUsedThisMonth: number;
  maxRegularizationsAllowedPerMonth: number;
}

export interface BatchDto {
  id: string; name: string; subject: string; academicYear: string;
  standardMonthlyFee: number; studentCount: number;
  category?: 'Coaching' | 'School';
  classId?: string;
  className?: string;
  sectionId?: string;
  sectionName?: string;
  roomId?: string;
  roomNumber?: string;
}

export interface SubjectDto {
  id: string;
  name: string;
  code?: string;
  description?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface HolidayDto {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  holidayType: string;
  description?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface TeacherWorkloadSummaryItemDto {
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  qualification?: string;
  specialization?: string;
  assignedBatchCount: number;
  weeklyClassesCount: number;
  weeklyHours: number;
  totalStudentReach: number;
  assignedBatches: BatchAssignmentDto[];
  photoUrl?: string;
}

export interface TeacherWorkloadReportDto {
  totalActiveTeachers: number;
  totalAssignedBatches: number;
  totalWeeklyClasses: number;
  totalWeeklyHours: number;
  totalStudentsReached: number;
  teachers: TeacherWorkloadSummaryItemDto[];
  totalCount?: number;
  pageNumber?: number;
  pageSize?: number;
}

export interface TeacherBatchCoverageReportDto {
  totalBatches: number;
  assignedBatchesCount: number;
  unassignedBatchesCount: number;
  coveragePercentage: number;
  unassignedBatches: BatchDto[];
  allAssignments: BatchAssignmentDto[];
}

export interface TeacherMonthlyPayrollReportDto {
  month: number;
  year: number;
  monthName: string;
  totalTeachers: number;
  paidTeachersCount: number;
  pendingTeachersCount: number;
  totalGrossAmount: number;
  totalDeductions: number;
  totalAdvancesAdjusted: number;
  totalNetPaid: number;
  payments: SalaryPaymentDto[];
  totalRecords?: number;
  page?: number;
  pageSize?: number;
}

export interface AttendanceReportRowDto {
  personId: string;
  personName: string;
  name?: string;
  code: string;
  groupName?: string;
  batchOrRoleName?: string;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  halfDays: number;
  holidayDays: number;
  totalWorkingDays: number;
  attendancePercentage: number;
  dailyStatuses?: string;
  photoUrl?: string;
}

export interface AttendanceReportDto {
  reportType: string;
  month: number;
  year: number;
  totalRecords: number;
  totalPresent: number;
  totalAbsent: number;
  totalLate: number;
  totalHalfDays: number;
  totalHolidays: number;
  rows: AttendanceReportRowDto[];
  totalCount?: number;
  page?: number;
  pageSize?: number;
}

export interface TeacherFnFPreviewDto {
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  phoneNumber?: string;
  email?: string;
  designation?: string;
  joiningDate: string;
  basicSalary: number;
  grossMonthlySalary: number;
  perDayRate: number;
  finalMonthPresentDays: number;
  suggestedUnpaidSalary: number;
  outstandingAdvanceBalance: number;
  pendingLibraryBooksCount: number;
  pendingLibraryFines: number;
  activeBatchesCount: number;
  assignedSectionsCount: number;
  activeAssignmentNames: string[];
  hasActiveLoginAccount: boolean;
  loginUsername?: string;
  isTransportStaff?: boolean;
  transportRouteName?: string;
  transportStopName?: string;
  transportAllocationId?: string;
  isHostelResident?: boolean;
  hostelBedCode?: string;
  hostelRoomNumber?: string;
  hostelAllocationId?: string;
  isFinalMonthSalaryPaid?: boolean;
  finalMonthSalaryReceiptNumber?: string;
  finalMonthSalaryPaidAmount?: number;
  finalMonthSalaryPaymentDate?: string;
  isFnFAlreadySettled?: boolean;
  availableEarnedLeaveDays?: number;
  earnedLeaveEncashmentAmount?: number;
  noticePeriodRequiredDays?: number;
  noticeServedDays?: number;
  noticeShortfallDays?: number;
  noticeShortfallAmount?: number;
  branchId?: string;
  branchName?: string;
}

export interface TeacherPayrollMonthLockDto {
  id: string;
  tenantId: string;
  branchId?: string;
  branchName?: string;
  month: number;
  year: number;
  isLocked: boolean;
  lockedAt?: string;
  lockedBy?: string;
  remarks?: string;
}

export interface ToggleMonthLockDto {
  month: number;
  year: number;
  branchId?: string;
  lock: boolean;
  remarks?: string;
}

export interface TeacherLeaveAccrualLogDto {
  id: string;
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  month: number;
  year: number;
  casualLeaveAdded: number;
  sickLeaveAdded: number;
  earnedLeaveAdded: number;
  remarks?: string;
  accruedAt: string;
}

export interface TriggerLeaveAccrualResultDto {
  month: number;
  year: number;
  totalStaffProcessed: number;
  totalClAccrued: number;
  totalSlAccrued: number;
  totalElAccrued: number;
  message: string;
}

export interface PayrollAuditIssueDto {
  severity: 'Critical' | 'Warning' | 'Info';
  category: string;
  teacherId?: string;
  teacherName?: string;
  employeeCode?: string;
  issue: string;
  actionRecommendation: string;
}

export interface PayrollAuditSummaryDto {
  month: number;
  year: number;
  healthScore: number;
  totalStaffAudited: number;
  readyForDisbursalCount: number;
  criticalIssuesCount: number;
  warningCount: number;
  issues: PayrollAuditIssueDto[];
}

export interface CreateTeacherFnFRequestDto {
  teacherId: string;
  resignationDate: string;
  lastWorkingDate: string;
  reasonForLeaving: string;
  remarks?: string;
  academicClearance: boolean;
  libraryClearance: boolean;
  assetClearance: boolean;
  hostelClearance: boolean;
  transportClearance?: boolean;
  workingDaysInFinalMonth: number;
  unpaidSalary: number;
  earnedLeaveEncashment: number;
  gratuityOrBonus: number;
  otherAdditions: number;
  pendingAdvanceDeduction: number;
  noticeShortfallDeduction: number;
  libraryDuesDeduction: number;
  assetLossDeduction: number;
  otherDeductions: number;
  paymentMode?: string;
  paymentReference?: string;
  finalizeNow: boolean;
}

export interface TeacherFnFSettlementDto {
  id: string;
  tenantId: string;
  branchId?: string;
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  designation?: string;
  joiningDate: string;
  resignationDate: string;
  lastWorkingDate: string;
  reasonForLeaving: string;
  remarks?: string;
  academicClearance: boolean;
  libraryClearance: boolean;
  assetClearance: boolean;
  hostelClearance: boolean;
  allClearancesApproved: boolean;
  clearanceApprovedBy?: string;
  workingDaysInFinalMonth: number;
  perDaySalaryRate: number;
  unpaidSalary: number;
  earnedLeaveEncashment: number;
  gratuityOrBonus: number;
  otherAdditions: number;
  totalEarnings: number;
  pendingAdvanceDeduction: number;
  noticeShortfallDeduction: number;
  libraryDuesDeduction: number;
  assetLossDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netPayableAmount: number;
  status: string;
  settlementDate?: string;
  paymentMode?: string;
  paymentReference?: string;
  settlementVoucherNo: string;
  relievingLetterIssued: boolean;
  experienceCertificateIssued: boolean;
  createdAt: string;
}

export interface TeacherSubstitutionDto {
  id: string;
  substitutionDate: string;
  originalTeacherId: string;
  originalTeacherName: string;
  originalTeacherCode: string;
  substituteTeacherId: string;
  substituteTeacherName: string;
  substituteTeacherCode: string;
  batchId?: string;
  batchName?: string;
  classSectionId?: string;
  classSectionName?: string;
  subjectId?: string;
  subjectName?: string;
  timeSlot: string;
  roomNumber?: string;
  topicToCover?: string;
  reason?: string;
  status: string;
  proxyAllowance: number;
  remarks?: string;
  assignedBy?: string;
  createdAt: string;
}

export interface CreateTeacherSubstitutionDto {
  substitutionDate: string;
  originalTeacherId: string;
  substituteTeacherId: string;
  batchId?: string;
  classSectionId?: string;
  subjectId?: string;
  subjectName?: string;
  timeSlot: string;
  roomNumber?: string;
  topicToCover?: string;
  reason?: string;
  proxyAllowance?: number;
  remarks?: string;
}

export interface TeacherLessonPlanDto {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherCode: string;
  planDate: string;
  batchId?: string;
  batchName?: string;
  classSectionId?: string;
  classSectionName?: string;
  subjectId?: string;
  subjectName: string;
  chapterTopic: string;
  learningObjectives?: string;
  teachingMethodology?: string;
  homeworkAssigned?: string;
  status: string;
  completionPercentage?: string;
  studentResponse?: string;
  remarks?: string;
  principalFeedback?: string;
  createdAt: string;
}

export interface CreateTeacherLessonPlanDto {
  teacherId: string;
  planDate: string;
  batchId?: string;
  classSectionId?: string;
  subjectId?: string;
  subjectName: string;
  chapterTopic: string;
  learningObjectives?: string;
  teachingMethodology?: string;
  homeworkAssigned?: string;
  status?: string;
  completionPercentage?: string;
  studentResponse?: string;
  remarks?: string;
}

export interface UpdateTeacherLessonPlanDto {
  chapterTopic?: string;
  learningObjectives?: string;
  homeworkAssigned?: string;
  status?: string;
  completionPercentage?: string;
  studentResponse?: string;
  remarks?: string;
  principalFeedback?: string;
  subjectId?: string;
  subjectName?: string;
  batchId?: string;
  classSectionId?: string;
}

export interface TeacherDocumentDto {
  id: string;
  teacherId: string;
  teacherName: string;
  documentType: string;
  title: string;
  documentNumber?: string;
  fileUrl?: string;
  fileName?: string;
  verificationStatus: string;
  verifiedBy?: string;
  verifiedAt?: string;
  expiryDate?: string;
  remarks?: string;
  createdAt: string;
}

export interface CreateTeacherDocumentDto {
  documentType: string;
  title: string;
  documentNumber?: string;
  fileUrl?: string;
  fileName?: string;
  expiryDate?: string;
  remarks?: string;
}

export interface TeacherIdCardDto {
  id: string;
  fullName: string;
  employeeCode: string;
  designation?: string;
  specialization?: string;
  qualification?: string;
  phoneNumber: string;
  emergencyContact?: string;
  bloodGroup?: string;
  email?: string;
  address?: string;
  joiningDate: string;
  photoUrl?: string;
  institutionName: string;
  branchName?: string;
  institutionAddress?: string;
  institutionPhone?: string;
  affiliationCode?: string;
  qrCodeData: string;
  institutionLogo?: string;
}

export interface StaffPromotionIncrementDto {
  id: string;
  tenantId: string;
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  staffType?: string;
  type: string;
  oldDesignation: string;
  newDesignation: string;
  oldDepartment?: string;
  newDepartment?: string;
  oldBasicSalary: number;
  newBasicSalary: number;
  oldHRA: number;
  newHRA: number;
  oldOtherAllowances: number;
  newOtherAllowances: number;
  oldGrossSalary: number;
  newGrossSalary: number;
  incrementPercentage?: number;
  incrementAmount?: number;
  effectiveDate: string;
  reason?: string;
  remarks?: string;
  approvedBy?: string;
  approvalDate?: string;
  status: string;
  isSpecialBypass?: boolean;
  specialBypassReason?: string;
  createdAt: string;
  photoUrl?: string;
}

export interface CreateStaffPromotionIncrementDto {
  teacherId: string;
  type: string;
  newDesignation?: string;
  newDepartment?: string;
  newBasicSalary?: number;
  newHRA?: number;
  newOtherAllowances?: number;
  incrementPercentage?: number;
  incrementAmount?: number;
  effectiveDate: string;
  reason?: string;
  remarks?: string;
  isSpecialBypass?: boolean;
  specialBypassReason?: string;
}

export interface StaffAppraisalPolicy {
  minServiceMonthsForIncrement: number;
  enforceDryPromotionInProbation: boolean;
  allowSpecialBypass: boolean;
  bypassApprovalRole?: string;
  updatedAt?: string;
}

export interface BulkIncrementDto {
  staffType?: string;
  department?: string;
  incrementType: string;
  incrementValue: number;
  effectiveDate: string;
  reason?: string;
  remarks?: string;
}

export interface StaffPromotionSummaryDto {
  totalRecords: number;
  totalPromotions: number;
  totalIncrements: number;
  totalMonthlyGrossHike: number;
  averageHikePercentage: number;
}

export interface StaffPromotionsPagedResponse {
  summary: StaffPromotionSummaryDto;
  records: StaffPromotionIncrementDto[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  distinctCycles: string[];
}
