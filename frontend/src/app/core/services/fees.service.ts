import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FeeInvoiceItem {
  id: string;
  invoiceId: string;
  feeHeadId?: string;
  headName: string;
  amount: number;
  paidAmount: number;
  description?: string;
  targetMonthKey?: string | null;
}

export interface FeeHead {
  id: string;
  name: string;
  code: string;
  category: string;
  frequency: string;
  description?: string;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  applicableTo?: string;
  applicableMonths?: number[] | null;
}

export interface CreateFeeHeadPayload {
  name: string;
  code: string;
  category: string;
  frequency: string;
  description?: string;
  sortOrder?: number;
  isActive?: boolean;
  isDefault?: boolean;
  applicableTo?: string;
}

export interface UpdateFeeHeadPayload {
  name: string;
  code: string;
  category: string;
  frequency: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  isDefault?: boolean;
  applicableTo?: string;
}

export interface PagedFeeHeadResult {
  items: FeeHead[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
}

export interface ClassFeeStructureItem {
  id: string;
  classId?: string;
  className?: string;
  batchId?: string;
  batchName?: string;
  feeHeadId: string;
  feeHeadName: string;
  feeHeadCode: string;
  category: string;
  frequency: string;
  amount: number;
  applicableMonth?: number | null;
  isActive: boolean;
  applicableTo?: string;
}

export interface SaveClassFeeStructureItem {
  id?: string;
  classId?: string;
  batchId?: string;
  feeHeadId: string;
  amount: number;
  applicableMonth?: number | null;
  isActive?: boolean;
}

export interface SaveClassFeeStructureBatch {
  classId?: string;
  batchId?: string;
  items: SaveClassFeeStructureItem[];
}

export interface FeeInvoicePagedItem {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  batchName: string;
  parentWhatsAppPhone: string;
  invoiceNumber: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  dueDate: string;
  status: string;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  items?: FeeInvoiceItem[];
  className?: string | null;
  sectionName?: string | null;
  currentClassName?: string | null;
  currentSectionName?: string | null;
  isPromoted?: boolean;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  branchName?: string;
  invoiceCategory?: string | null;
  parentName?: string | null;
  studentJoiningDate?: string | null;
  createdAt?: string | null;
  siblingDiscountPercent?: number;
  hasSiblings?: boolean;
  siblingsInfo?: BulkSiblingDueInfo[];
  familyTotalDue?: number;
  studentAdvanceBalance?: number;
  studentTotalDue?: number;
  isStudentSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedFromDate?: string | null;
  suspendedUntilDate?: string | null;
  suspensionRemarks?: string | null;
  pauseFeesDuringSuspension?: boolean;
  unpaidMonthCount?: number;
  unpaidMonthsSummary?: string | null;
}

export interface LedgerInvoiceDetail {
  id: string;
  invoiceNumber: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  dueDate: string;
  createdAt?: string | null;
  status: string;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  items?: FeeInvoiceItem[];
  createdByName?: string | null;
}

export interface LedgerPaymentDetail {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  receiptNumber: string;
  amountPaid: number;
  paymentDate: string;
  paymentMode: string;
  transactionRef?: string | null;
}

export interface StudentInvoiceLedgerGroup {
  studentId: string;
  studentName: string;
  rollNumber: string;
  parentName: string;
  parentWhatsAppPhone: string;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  branchName?: string | null;
  isSchoolStudent: boolean;
  isCoachingStudent: boolean;
  studentJoiningDate?: string | null;
  totalInvoicesCount: number;
  totalPaymentsCount: number;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  invoices: LedgerInvoiceDetail[];
  payments: LedgerPaymentDetail[];
  hasSiblings?: boolean;
  siblingsInfo?: BulkSiblingDueInfo[];
  familyTotalDue?: number;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedFromDate?: string | null;
  suspendedUntilDate?: string | null;
  suspensionRemarks?: string | null;
  pauseFeesDuringSuspension?: boolean;
  hiddenFutureInvoiceCount?: number | null;
  hiddenFutureDueAmount?: number | null;
  effectiveCutoffLabel?: string | null;
  priorYearArrearCount?: number | null;
  priorYearArrearAmount?: number | null;
}

export interface ClassDueSummaryItem {
  studentId: string;
  studentName: string;
  rollNumber: string;
  parentName?: string | null;
  parentWhatsAppPhone: string;
  classId?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  unpaidInvoicesCount: number;
  oldestDueDate: string;
  overdueDays: number;
  periodLabelEn?: string | null;
  periodLabelHi?: string | null;
  isSchoolStudent: boolean;
  isCoachingStudent: boolean;
  isSuspended?: boolean;
}

export interface AllInvoicesKpi {
  totalStudents: number;
  totalInvoices: number;
  paidInvoicesCount: number;
  partialOrPendingInvoicesCount: number;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
}

export interface AllInvoicesLedgerResponse {
  kpis: AllInvoicesKpi;
  items: StudentInvoiceLedgerGroup[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  hiddenFutureInvoiceCount?: number | null;
  hiddenFutureDueAmount?: number | null;
  effectiveCutoffLabel?: string | null;
  priorYearArrearCount?: number | null;
  priorYearArrearAmount?: number | null;
}

export interface StudentLedgerInvoiceItem {
  id: string;
  invoiceNumber: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  dueDate: string;
  status: string;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  items?: FeeInvoiceItem[];
  advanceAdjustedAmount?: number;
  advanceAdjustedFromReceipt?: string | null;
}

export interface StudentLedgerPaymentItem {
  paymentId: string;
  receiptNumber: string;
  invoiceNumber: string;
  amountPaid: number;
  mode: number | string;
  transactionRef?: string;
  remarks?: string;
  paymentDate: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
  reversalType?: string; // 'ClericalCorrection' | 'RefundToParent'
  refundMode?: string;
  refundRecipient?: string;
  refundReference?: string;
  advanceDepositAmount?: number;
  isAdvanceAdjustment?: boolean;
  invoiceTitle?: string | null;
  invoiceDueDate?: string | null;
}

export interface StudentLedger {
  studentId: string;
  studentName: string;
  rollNumber: string;
  batchName: string;
  parentName: string;
  parentWhatsAppPhone: string;
  standardMonthlyFee: number;
  totalFeesCharged: number;
  totalFeesPaid: number;
  totalOutstandingDue: number;
  invoices: StudentLedgerInvoiceItem[];
  payments: StudentLedgerPaymentItem[];
  pendingLibraryFine?: number;
  branchName?: string;
  reversedPayments?: StudentLedgerPaymentItem[];
  advanceBalance?: number;
  className?: string | null;
  sectionName?: string | null;
  siblingsInfo?: BulkSiblingDueInfo[];
  familyTotalDue?: number;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedFromDate?: string | null;
  suspendedUntilDate?: string | null;
  suspensionRemarks?: string | null;
  pauseFeesDuringSuspension?: boolean;
  hiddenFutureInvoiceCount?: number | null;
  hiddenFutureDueAmount?: number | null;
  effectiveCutoffLabel?: string | null;
  priorYearArrearCount?: number | null;
  priorYearArrearAmount?: number | null;
}

export interface LedgerStudentSearchItem {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string | null;
  classId?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  parentName: string;
  motherName?: string | null;
  parentWhatsAppPhone: string;
  totalDue: number;
  advanceBalance: number;
  hasSiblings: boolean;
  matchedViaSibling: boolean;
  familyTotalDue: number;
  siblingsInfo: BulkSiblingDueInfo[];
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  summaryTotalAmount?: number | null;
  summaryPaidAmount?: number | null;
  summaryDueAmount?: number | null;
  summaryPendingCount?: number | null;
  siblingInvoiceCount?: number | null;
  siblingStudentCount?: number | null;
  siblingFamilyCount?: number | null;
  suspendedInvoiceCount?: number | null;
  suspendedStudentCount?: number | null;
  hiddenFutureInvoiceCount?: number | null;
  hiddenFutureDueAmount?: number | null;
  effectiveCutoffLabel?: string | null;
  priorYearArrearCount?: number | null;
  priorYearArrearAmount?: number | null;
}

export interface FeeItemPayment {
  itemId: string;
  amount: number;
}

export interface SiblingFeeCollectionItem {
  studentId: string;
  amountPaid: number;
  itemPayments?: FeeItemPayment[];
}

export interface SiblingPendingDue {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  relationship?: string | null;
  discountPercent: number;
  totalOutstandingDue: number;
  dueItems: FeeDueSlipItem[];
  parentName?: string | null;
  parentPhone?: string | null;
  totalFeesCharged?: number;
  totalFeesPaid?: number;
}

export interface SiblingReceiptSummary {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  relationship?: string | null;
  discountPercent: number;
  amountPaid: number;
  remainingDue: number;
  items: FeeReceiptLineItem[];
}

export interface CollectFifoFeePayload {
  studentId: string;
  amountPaid: number;
  mode: number;
  transactionRef?: string;
  remarks?: string;
  sendWhatsAppReceipt: boolean;
  includeLibraryFine?: boolean;
  libraryCirculationIds?: string[];
  itemPayments?: FeeItemPayment[];
  siblingPayments?: SiblingFeeCollectionItem[];
  waiveRemainingBalance?: boolean;
  waiverAmount?: number;
  waiverReason?: string;
  dueFrom?: string;
  dueTo?: string;
  tillCurrentMonth?: boolean;
  splitPayments?: SplitPaymentPart[];
  chequeNumber?: string;
  chequeBankName?: string;
}

export interface SplitPaymentPart {
  mode: number;
  amount: number;
  transactionRef?: string;
}

export interface StudentCycleOverridePayload {
  studentId: string;
  billingCycle: number; // 1, 3, 6, 12
  startMonth?: number;
  startYear?: number;
}

export interface GenerateInvoicesPayload {
  year: number;
  month: number;
  batchId?: string | null;
  classId?: string | null;
  classIds?: string[] | null;
  studentId?: string | null;
  dueDate: string;
  billingCycle?: number; // 1=Monthly, 3=Quarterly, 6=HalfYearly, 12=Yearly
  studentCycleOverrides?: StudentCycleOverridePayload[];
  branchId?: string | null;
  autoBillNewAdmissionsFromDoj?: boolean;
  divisionScope?: string | null;
  bypassAdmissionCutoff?: boolean;
}

export interface GenerateInvoicesResult {
  generatedCount: number;
  skippedCount: number;
  message: string;
  messageHi?: string;
}

export interface CatchUpInvoicesRequest {
  toYear: number;
  toMonth: number;
  catchUpMode: 'Monthly' | 'YearlyConsolidated';
  scopeMode: 'all' | 'school' | 'coaching';
  classId?: string | null;
  classIds?: string[] | null;
  batchId?: string | null;
  branchId?: string | null;
  admissionYear?: number | null;
  dueDate?: string | null;
  studentId?: string | null;
  bypassAdmissionCutoff?: boolean;
}

export interface CatchUpYearBreakdown {
  year: number;
  studentCount: number;
  earliestDoj: string;
  estimatedInvoices: number;
}

export interface CatchUpInvoicesPreview {
  eligibleStudentCount: number;
  suspendedExcludedCount: number;
  estimatedInvoicesToCreate: number;
  estimatedMonthsAlreadyCovered: number;
  minAdmissionYear: number;
  maxAdmissionYear: number;
  availableYears: number[];
  admissionYearBreakdown: CatchUpYearBreakdown[];
  missingFeeMatrixClasses: string[];
}

export interface CatchUpInvoicesResult {
  generatedCount: number;
  skippedCount: number;
  studentsProcessed: number;
  message: string;
  messageHi?: string;
}

export interface PendingInvoicingStudent {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string | null;
  classId?: string | null;
  className?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  joiningDate: string;
  coachingJoiningDate?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  estimatedMonthlyFee: number;
}

export interface FeeReceiptLineItem {
  itemIndex: number;
  particulars: string;
  subTitle?: string;
  reference?: string;
  amount: number;
}

export interface FeeReceiptArrear {
  period: string;
  invoiceNumber: string;
  title: string;
  dueAmount: number;
}

export interface FeePaymentReceipt {
  paymentId: string;
  receiptNumber: string;
  studentName: string;
  rollNumber: string;
  batchName: string;
  parentName: string;
  parentPhone: string;
  invoiceNumber: string;
  amountPaid: number;
  remainingDue: number;
  paymentDate: string;
  mode: number | string;
  transactionRef?: string;
  remarks?: string;
  tuitionAmountPaid?: number;
  libraryFineAmountPaid?: number;
  libraryFineParticulars?: string;
  pendingLibraryFine?: number;
  items?: FeeReceiptLineItem[];
  hostelInfo?: string;
  branchName?: string;
  className?: string;
  sectionName?: string;
  instituteName?: string;
  instituteLogoUrl?: string;
  instituteContactPhone?: string;
  instituteAddress?: string;
  studentId?: string;
  invoiceId?: string;
  academicSession?: string;
  splitModeSummary?: string | null;
  pendingArrears?: FeeReceiptArrear[];
  totalDemandBeforePayment?: number;
  feePeriod?: string;
  feeMonth?: string;
  officialSealUrl?: string;
  digitalSignatureUrl?: string;
  advanceDepositAmount?: number;
  advanceAdjustedAmount?: number;
  advanceAdjustedFromReceipt?: string | null;
  studentAdvanceBalance?: number;
  admissionDate?: string;
  admissionNumber?: string;
  isFamilyReceipt?: boolean;
  siblingBreakdowns?: SiblingReceiptSummary[];
  payeeUpiId?: string;
  payeeMerchantName?: string;
  isStudentSuspended?: boolean;
}

export interface StudentPendingFineItem {
  circulationId: string;
  accessionNumber: string;
  bookTitle: string;
  overdueDays: number;
  fineAmount: number;
  dueDate: string;
  returnDate?: string;
}

export interface StudentLibraryDues {
  studentId: string;
  pendingFineAmount: number;
  pendingFinesCount: number;
  pendingFines: StudentPendingFineItem[];
  activeOverdueBooksCount: number;
}

export interface FeeDueSlipItem {
  invoiceId: string;
  invoiceNumber: string;
  title: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  breakdown?: FeeInvoiceItem[];
  advanceAdjustedAmount?: number;
  advanceAdjustedFromReceipt?: string | null;
  concessionAmount?: number;
  concessionReason?: string | null;
}

export interface FeeDueSlip {
  studentId: string;
  studentName: string;
  rollNumber: string;
  batchName: string;
  parentName: string;
  parentPhone: string;
  totalOutstandingDue: number;
  generatedDate: string;
  dueItems: FeeDueSlipItem[];
  pendingLibraryFine?: number;
  activeOverdueBooksCount?: number;
  hostelInfo?: string;
  branchName?: string;
  studentAdvanceBalance?: number;
  admissionDate?: string | Date;
  admissionNumber?: string;
  className?: string | null;
  sectionName?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class FeesService {
  private apiUrl = `${environment.apiUrl}/fees`;

  constructor(private http: HttpClient) {}

  getInvoicesPaged(
    pageNumber: number = 1,
    pageSize: number = 10,
    searchTerm: string = '',
    batchId: string = '',
    classId: string = '',
    status: string = '',
    sortBy: string = 'dueDate',
    sortDescending: boolean = true,
    sectionId: string = '',
    rollNumber: string = '',
    billingCycle: string = '',
    month: number | null = null,
    year: number | null = null,
    studentId: string = '',
    siblingsOnly: boolean = false,
    suspendedOnly: boolean = false,
    dueFrom: string = '',
    dueTo: string = '',
    tillCurrentMonth: boolean = false
  ): Observable<PagedResult<FeeInvoicePagedItem>> {
    let params = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString())
      .set('sortDescending', sortDescending.toString());

    if (searchTerm) params = params.set('searchTerm', searchTerm);
    if (batchId) params = params.set('batchId', batchId);
    if (classId) params = params.set('classId', classId);
    if (sectionId) params = params.set('sectionId', sectionId);
    if (status) params = params.set('status', status);
    if (sortBy) params = params.set('sortBy', sortBy);
    if (rollNumber) params = params.set('rollNumber', rollNumber);
    if (billingCycle) params = params.set('billingCycle', billingCycle);
    if (month) params = params.set('month', month.toString());
    if (year) params = params.set('year', year.toString());
    if (studentId) params = params.set('studentId', studentId);
    if (siblingsOnly) params = params.set('siblingsOnly', 'true');
    if (suspendedOnly) params = params.set('suspendedOnly', 'true');
    if (dueFrom) params = params.set('dueFrom', dueFrom);
    if (dueTo) params = params.set('dueTo', dueTo);
    if (tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');

    return this.http.get<PagedResult<FeeInvoicePagedItem>>(`${this.apiUrl}/invoices/paged`, { params });
  }

  getStudentLedger(
    studentId: string,
    range?: { dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean }
  ): Observable<StudentLedger> {
    let params = new HttpParams();
    if (range?.dueFrom) params = params.set('dueFrom', range.dueFrom);
    if (range?.dueTo) params = params.set('dueTo', range.dueTo);
    if (range?.tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');
    return this.http.get<StudentLedger>(`${this.apiUrl}/student-ledger/${studentId}`, { params });
  }

  getClassDuesSummary(filters: {
    classId?: string | null;
    sectionId?: string | null;
    batchId?: string | null;
    branchId?: string | null;
    academicScope?: string | null;
    suspendedFilter?: 'active' | 'include' | 'only' | null;
    onlyOverdue?: boolean;
  }): Observable<ClassDueSummaryItem[]> {
    let params = new HttpParams();
    if (filters.classId) params = params.set('classId', filters.classId);
    if (filters.sectionId) params = params.set('sectionId', filters.sectionId);
    if (filters.batchId) params = params.set('batchId', filters.batchId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.academicScope) params = params.set('academicScope', filters.academicScope);
    if (filters.suspendedFilter) params = params.set('suspendedFilter', filters.suspendedFilter);
    if (filters.onlyOverdue !== undefined) params = params.set('onlyOverdue', String(filters.onlyOverdue));
    return this.http.get<ClassDueSummaryItem[]>(`${this.apiUrl}/class-dues-summary`, { params });
  }

  searchLedgerStudents(filters: {
    searchTerm?: string;
    classId?: string | null;
    batchId?: string | null;
    branchId?: string | null;
    includeSiblings?: boolean;
    limit?: number;
  }): Observable<LedgerStudentSearchItem[]> {
    let params = new HttpParams();
    if (filters.searchTerm?.trim()) params = params.set('searchTerm', filters.searchTerm.trim());
    if (filters.classId) params = params.set('classId', filters.classId);
    if (filters.batchId) params = params.set('batchId', filters.batchId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.includeSiblings !== undefined) params = params.set('includeSiblings', String(filters.includeSiblings));
    if (filters.limit) params = params.set('limit', String(filters.limit));
    return this.http.get<LedgerStudentSearchItem[]>(`${this.apiUrl}/ledger-students-search`, { params });
  }

  getAllInvoicesLedger(filters: {
    divisionScope?: string;
    branchId?: string;
    classId?: string;
    sectionId?: string;
    batchId?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
    searchTerm?: string;
    pageNumber?: number;
    pageSize?: number;
    tillCurrentMonth?: boolean;
  }): Observable<AllInvoicesLedgerResponse> {
    let params = new HttpParams()
      .set('pageNumber', (filters.pageNumber ?? 1).toString())
      .set('pageSize', (filters.pageSize ?? 15).toString());

    if (filters.divisionScope) params = params.set('divisionScope', filters.divisionScope);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.classId) params = params.set('classId', filters.classId);
    if (filters.sectionId) params = params.set('sectionId', filters.sectionId);
    if (filters.batchId) params = params.set('batchId', filters.batchId);
    if (filters.status && filters.status !== 'All') params = params.set('status', filters.status);
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.searchTerm) params = params.set('searchTerm', filters.searchTerm);
    if (filters.tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');

    return this.http.get<AllInvoicesLedgerResponse>(`${this.apiUrl}/all-invoices-ledger`, { params });
  }

  getMyLedger(): Observable<StudentLedger> {
    return this.http.get<StudentLedger>(`${this.apiUrl}/my-ledger`);
  }

  getStudentLibraryDues(studentId: string): Observable<StudentLibraryDues> {
    return this.http.get<StudentLibraryDues>(`${this.apiUrl}/student/${studentId}/library-dues`);
  }

  getStudentSiblingDues(
    studentId: string,
    range?: { dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean }
  ): Observable<SiblingPendingDue[]> {
    let params = new HttpParams();
    if (range?.dueFrom) params = params.set('dueFrom', range.dueFrom);
    if (range?.dueTo) params = params.set('dueTo', range.dueTo);
    if (range?.tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');
    return this.http.get<SiblingPendingDue[]>(`${this.apiUrl}/student/${studentId}/sibling-dues`, { params });
  }

  collectFeeFifo(payload: CollectFifoFeePayload): Observable<FeePaymentReceipt> {
    return this.http.post<FeePaymentReceipt>(`${this.apiUrl}/collect-fifo`, payload);
  }

  getReceiptByNumber(
    receiptNumber: string,
    range?: { dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean }
  ): Observable<FeePaymentReceipt> {
    let params = new HttpParams();
    if (range?.dueFrom) params = params.set('dueFrom', range.dueFrom);
    if (range?.dueTo) params = params.set('dueTo', range.dueTo);
    if (range?.tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');
    return this.http.get<FeePaymentReceipt>(`${this.apiUrl}/receipt/${receiptNumber}`, { params });
  }

  getPublicReceiptByNumber(receiptNumber: string): Observable<FeePaymentReceipt> {
    return this.http.get<FeePaymentReceipt>(`${this.apiUrl}/public-receipt/${encodeURIComponent(receiptNumber)}`);
  }

  getStudentDueSlip(
    studentId: string,
    invoiceId?: string,
    range?: { dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean }
  ): Observable<FeeDueSlip> {
    let params = new HttpParams();
    if (invoiceId) params = params.set('invoiceId', invoiceId);
    if (range?.dueFrom) params = params.set('dueFrom', range.dueFrom);
    if (range?.dueTo) params = params.set('dueTo', range.dueTo);
    if (range?.tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');
    return this.http.get<FeeDueSlip>(`${this.apiUrl}/due-slip/${studentId}`, { params });
  }

  sendWhatsAppReminder(invoiceId: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/send-reminder/${invoiceId}`, {});
  }

  generateMonthlyInvoices(payload: GenerateInvoicesPayload): Observable<GenerateInvoicesResult> {
    return this.http.post<GenerateInvoicesResult>(`${this.apiUrl}/generate-monthly-invoices`, payload);
  }

  previewCatchUpInvoices(payload: CatchUpInvoicesRequest): Observable<CatchUpInvoicesPreview> {
    return this.http.post<CatchUpInvoicesPreview>(`${this.apiUrl}/catchup-from-doj/preview`, payload);
  }

  executeCatchUpInvoices(payload: CatchUpInvoicesRequest): Observable<CatchUpInvoicesResult> {
    return this.http.post<CatchUpInvoicesResult>(`${this.apiUrl}/catchup-from-doj`, payload);
  }

  getPendingInvoicingStudents(month?: number, year?: number, branchId?: string, newAdmissionsOnly?: boolean): Observable<PendingInvoicingStudent[]> {
    let params: any = {};
    if (month) params.month = month.toString();
    if (year) params.year = year.toString();
    if (branchId) params.branchId = branchId;
    if (newAdmissionsOnly !== undefined) params.newAdmissionsOnly = newAdmissionsOnly.toString();
    return this.http.get<PendingInvoicingStudent[]>(`${this.apiUrl}/pending-invoicing-students`, { params });
  }

  cancelInvoice(invoiceId: string, reason: string, partialAction?: string, markStudentLeft: boolean = false): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/cancel-invoice/${invoiceId}`, { reason, partialAction, markStudentLeft });
  }

  private _refreshRequired$ = new Subject<void>();
  public refreshRequired$ = this._refreshRequired$.asObservable();

  notifyRefreshRequired(): void {
    this._refreshRequired$.next();
  }

  reversePayment(
    paymentId: string,
    reason: string = 'Payment reversed by admin',
    reversalType: string = 'ClericalCorrection',
    refundMode: string = 'Cash',
    refundRecipient?: string,
    refundReference?: string
  ): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/payment/${paymentId}`, {
      body: {
        reason,
        reversalType,
        refundMode,
        refundRecipient,
        refundReference
      }
    });
  }

  getFeeHeads(activeOnly: boolean = true): Observable<FeeHead[]> {
    return this.http.get<FeeHead[]>(`${this.apiUrl}/heads?activeOnly=${activeOnly}`);
  }

  getFeeHeadsPaged(
    pageNumber: number = 1,
    pageSize: number = 10,
    searchTerm?: string,
    category?: string,
    frequency?: string,
    isActive?: boolean,
    sortBy: string = 'sortOrder',
    sortDescending: boolean = false
  ): Observable<PagedFeeHeadResult> {
    let params = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString())
      .set('sortBy', sortBy)
      .set('sortDescending', sortDescending.toString());

    if (searchTerm && searchTerm.trim()) params = params.set('searchTerm', searchTerm.trim());
    if (category && category !== 'All') params = params.set('category', category);
    if (frequency && frequency !== 'All') params = params.set('frequency', frequency);
    if (isActive !== undefined && isActive !== null) params = params.set('isActive', isActive.toString());

    return this.http.get<PagedFeeHeadResult>(`${this.apiUrl}/heads/paged`, { params });
  }

  saveFeeHead(payload: CreateFeeHeadPayload): Observable<FeeHead> {
    return this.http.post<FeeHead>(`${this.apiUrl}/heads`, payload);
  }

  updateFeeHead(id: string, payload: UpdateFeeHeadPayload): Observable<FeeHead> {
    return this.http.put<FeeHead>(`${this.apiUrl}/heads/${id}`, payload);
  }

  toggleFeeHeadStatus(id: string): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/heads/${id}/toggle-status`, {});
  }

  deleteFeeHead(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/heads/${id}`);
  }

  getClassFeeStructures(classId?: string, batchId?: string): Observable<ClassFeeStructureItem[]> {
    let params = new HttpParams();
    if (classId) params = params.set('classId', classId);
    if (batchId) params = params.set('batchId', batchId);
    return this.http.get<ClassFeeStructureItem[]>(`${this.apiUrl}/structures`, { params });
  }

  saveClassFeeStructures(payload: SaveClassFeeStructureBatch): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/structures`, payload);
  }

  addInvoiceItem(invoiceId: string, payload: { feeHeadId?: string; headName: string; amount: number; targetMonthKey?: string; description?: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/invoices/${invoiceId}/items`, payload);
  }

  updateInvoiceItemAmount(invoiceId: string, itemId: string, amount: number, description?: string): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/invoices/${invoiceId}/items/${itemId}/amount`, { amount, description });
  }

  deleteInvoiceItem(invoiceId: string, itemId: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/invoices/${invoiceId}/items/${itemId}`);
  }

  updateInvoiceItems(
    invoiceId: string,
    items: { feeHeadId?: string; headName: string; amount: number; targetMonthKey?: string; description?: string }[],
    options?: {
      targetInvoiceIds?: string[];
      syncMode?: 'SyncChangesOnly' | 'ReplaceAll';
      addMissingToOtherMonths?: boolean;
      changeOps?: { opType: 'Upsert' | 'Remove'; feeHeadId?: string; headName: string; amount: number; targetMonthKey?: string; description?: string }[];
    }
  ): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/invoices/${invoiceId}/items`, {
      items,
      targetInvoiceIds: options?.targetInvoiceIds,
      syncMode: options?.syncMode || 'SyncChangesOnly',
      addMissingToOtherMonths: !!options?.addMissingToOtherMonths,
      changeOps: options?.changeOps
    });
  }

  batchUpdateInvoiceItems(
    entries: Array<{
      invoiceId: string;
      items: Array<{ feeHeadId?: string; headName: string; amount: number; targetMonthKey?: string; description?: string }>;
    }>
  ): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/invoices/batch-update-items`, { entries });
  }

  getStudentFeeCard(studentId: string, sessionStartYear?: number): Observable<StudentFeeCard> {
    let params = new HttpParams();
    if (sessionStartYear) params = params.set('sessionStartYear', sessionStartYear.toString());
    return this.http.get<StudentFeeCard>(`${this.apiUrl}/student-fee-card/${studentId}`, { params });
  }

  getStudentFeeCardsByClass(classId?: string, sectionId?: string, batchId?: string, sessionStartYear?: number): Observable<StudentFeeCard[]> {
    let params = new HttpParams();
    if (classId) params = params.set('classId', classId);
    if (sectionId) params = params.set('sectionId', sectionId);
    if (batchId) params = params.set('batchId', batchId);
    if (sessionStartYear) params = params.set('sessionStartYear', sessionStartYear.toString());
    return this.http.get<StudentFeeCard[]>(`${this.apiUrl}/student-fee-cards-by-class`, { params });
  }

  getBulkPrintData(options: {
    cycleType: 'Monthly' | 'Quarterly' | 'HalfYearly' | 'Yearly' | string;
    year?: number | null;
    month?: number | null;
    quarter?: number | null;
    halfYear?: number | null;
    division?: string | null;
    classId?: string | null;
    sectionId?: string | null;
    batchId?: string | null;
    branchId?: string | null;
    includeArrears?: boolean;
    includeSuspended?: boolean;
    searchTerm?: string | null;
    sortBy?: string | null;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
    fetchAll?: boolean;
    groupSiblingsFirst?: boolean;
    includePaidInRegister?: boolean;
    skipGlobalLoader?: boolean;
  }): Observable<BulkPrintDataResponse> {
    let params = new HttpParams().set('cycleType', options.cycleType || 'Monthly');
    if (options.year) params = params.set('year', options.year.toString());
    if (options.month) params = params.set('month', options.month.toString());
    if (options.quarter) params = params.set('quarter', options.quarter.toString());
    if (options.halfYear) params = params.set('halfYear', options.halfYear.toString());
    if (options.division && options.division !== 'all') params = params.set('division', options.division);
    if (options.classId) params = params.set('classId', options.classId);
    if (options.sectionId) params = params.set('sectionId', options.sectionId);
    if (options.batchId) params = params.set('batchId', options.batchId);
    if (options.branchId) params = params.set('branchId', options.branchId);
    if (options.includeArrears !== undefined) params = params.set('includeArrears', options.includeArrears.toString());
    if (options.includeSuspended !== undefined) params = params.set('includeSuspended', options.includeSuspended.toString());
    if (options.searchTerm && options.searchTerm.trim()) params = params.set('searchTerm', options.searchTerm.trim());
    if (options.sortBy) params = params.set('sortBy', options.sortBy);
    if (options.sortDescending !== undefined) params = params.set('sortDescending', options.sortDescending.toString());
    if (options.pageNumber) params = params.set('pageNumber', options.pageNumber.toString());
    if (options.pageSize) params = params.set('pageSize', options.pageSize.toString());
    if (options.fetchAll !== undefined) params = params.set('fetchAll', options.fetchAll.toString());
    if (options.groupSiblingsFirst !== undefined) params = params.set('groupSiblingsFirst', options.groupSiblingsFirst.toString());
    if (options.includePaidInRegister !== undefined) params = params.set('includePaidInRegister', options.includePaidInRegister.toString());
    return this.http.get<BulkPrintDataResponse>(`${this.apiUrl}/bulk-print-data`, {
      params,
      headers: options.skipGlobalLoader ? { 'X-Skip-Loader': 'true' } : undefined
    });
  }

  getDemandBillWhatsAppStatus(): Observable<{ enabled: boolean; templateName?: string | null; fallbackTemplateName?: string | null; hasTemplate: boolean }> {
    return this.http.get<{ enabled: boolean; templateName?: string | null; fallbackTemplateName?: string | null; hasTemplate: boolean }>(`${this.apiUrl}/demand-bill-whatsapp-status`);
  }

  sendBulkDemandBillsWhatsApp(payload: {
    studentIds: string[];
    cycleType: string;
    year?: number | null;
    month?: number | null;
    quarter?: number | null;
    halfYear?: number | null;
    includeArrears: boolean;
    division?: string | null;
    branchId?: string | null;
  }): Observable<{
    enabled: boolean;
    totalStudents: number;
    uniqueFamilies: number;
    sentCount: number;
    skippedNoPhoneCount: number;
    skippedAlreadySentCount?: number;
    failedCount: number;
    message: string;
  }> {
    return this.http.post<any>(`${this.apiUrl}/send-bulk-demand-bills-whatsapp`, payload);
  }

  getPublicDemandBill(studentId: string, options: {
    cycleType?: string;
    year?: number | null;
    month?: number | null;
    quarter?: number | null;
    halfYear?: number | null;
    includeArrears?: boolean;
    family?: boolean;
  }): Observable<any> {
    let params = new HttpParams();
    if (options.cycleType) params = params.set('cycleType', options.cycleType);
    if (options.year) params = params.set('year', options.year.toString());
    if (options.month) params = params.set('month', options.month.toString());
    if (options.quarter) params = params.set('quarter', options.quarter.toString());
    if (options.halfYear) params = params.set('halfYear', options.halfYear.toString());
    if (options.includeArrears !== undefined) params = params.set('includeArrears', options.includeArrears.toString());
    if (options.family !== undefined) params = params.set('family', options.family.toString());
    return this.http.get<any>(`${this.apiUrl}/public-demand-bill/${studentId}`, { params });
  }

  // ─── Dynamic Bharat UPI QR & Online Fee Collection Methods ───────────

  getInvoiceUpiIntent(invoiceId: string, family = false): Observable<UpiIntentResponse> {
    const query = family ? '?family=true' : '';
    return this.http.get<UpiIntentResponse>(`${this.apiUrl}/invoices/${invoiceId}/upi-intent${query}`);
  }

  getInvoicePublicDueSlip(invoiceId: string, family = false): Observable<PublicInvoiceDueSlip> {
    const query = family ? '?family=true' : '';
    return this.http.get<PublicInvoiceDueSlip>(`${this.apiUrl}/invoices/${invoiceId}/public-due-slip${query}`);
  }

  collectInvoiceUpiPayment(invoiceId: string, payload: CollectUpiPaymentPayload): Observable<FeePaymentReceipt> {
    return this.http.post<FeePaymentReceipt>(`${this.apiUrl}/invoices/${invoiceId}/upi-collect`, payload);
  }

  collectStudentFifoUpiPayment(studentId: string, payload: CollectStudentFifoUpiPayload): Observable<FeePaymentReceipt> {
    return this.http.post<FeePaymentReceipt>(`${this.apiUrl}/student/${studentId}/upi-collect-fifo`, payload);
  }

  getUpiSettings(branchId?: string): Observable<UpiPaymentSettings> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<UpiPaymentSettings>(`${this.apiUrl}/upi-settings`, { params });
  }

  getUpiPaymentSettings(branchId?: string): Observable<UpiPaymentSettings> {
    return this.getUpiSettings(branchId);
  }

  updateUpiSettings(payload: UpdateUpiPaymentSettingsPayload): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/upi-settings`, payload);
  }

  getOnlineUpiTransactions(
    pageNumber: number = 1,
    pageSize: number = 15,
    searchTerm?: string,
    branchId?: string,
    fromDate?: string,
    toDate?: string
  ): Observable<{ items: OnlineUpiTransactionItem[]; totalCount: number; pageNumber: number; pageSize: number }> {
    let params = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString());

    if (searchTerm && searchTerm.trim()) params = params.set('searchTerm', searchTerm.trim());
    if (branchId) params = params.set('branchId', branchId);
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);

    return this.http.get<{ items: OnlineUpiTransactionItem[]; totalCount: number; pageNumber: number; pageSize: number }>(
      `${this.apiUrl}/online-upi-transactions`,
      { params }
    );
  }

  // ── Fee Concessions & Sibling Discount Engine ──
  getConcessions(filters?: {
    search?: string;
    concessionType?: string;
    status?: string;
    branchId?: string;
  }): Observable<StudentFeeConcession[]> {
    let params = new HttpParams();
    if (filters?.search) params = params.set('search', filters.search.trim());
    if (filters?.concessionType) params = params.set('concessionType', filters.concessionType);
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    return this.http.get<StudentFeeConcession[]>(`${environment.apiUrl}/fees/concessions`, { params });
  }

  getConcessionsPaged(filters?: {
    pageNumber?: number;
    pageSize?: number;
    search?: string;
    concessionType?: string;
    status?: string;
    branchId?: string;
    classId?: string;
    sortBy?: string;
    sortDescending?: boolean;
  }): Observable<PagedResult<StudentFeeConcession>> {
    let params = new HttpParams()
      .set('pageNumber', String(filters?.pageNumber || 1))
      .set('pageSize', String(filters?.pageSize || 10));
    if (filters?.search) params = params.set('search', filters.search.trim());
    if (filters?.concessionType) params = params.set('concessionType', filters.concessionType);
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    if (filters?.classId) params = params.set('classId', filters.classId);
    if (filters?.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters?.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    return this.http.get<PagedResult<StudentFeeConcession>>(`${environment.apiUrl}/fees/concessions/paged`, { params });
  }

  getConcessionStats(branchId?: string): Observable<FeeConcessionStats> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<FeeConcessionStats>(`${environment.apiUrl}/fees/concessions/stats`, { params });
  }

  createConcession(dto: CreateFeeConcessionDto): Observable<StudentFeeConcession> {
    return this.http.post<StudentFeeConcession>(`${environment.apiUrl}/fees/concessions`, dto);
  }

  getFeeSessionInfo(): Observable<FeeSessionInfo> {
    return this.http.get<FeeSessionInfo>(`${environment.apiUrl}/fees/concessions/session-info`);
  }

  updateConcession(id: string, dto: UpdateFeeConcessionDto): Observable<StudentFeeConcession> {
    return this.http.put<StudentFeeConcession>(`${environment.apiUrl}/fees/concessions/${id}`, dto);
  }

  updateConcessionStatus(id: string, dto: UpdateFeeConcessionStatusDto): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${environment.apiUrl}/fees/concessions/${id}/status`, dto);
  }

  deleteConcession(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/fees/concessions/${id}`);
  }

  getMonthExemptions(branchId?: string, year?: number, activeOnly: boolean = false): Observable<FeeMonthExemption[]> {
    let params = new HttpParams().set('activeOnly', String(activeOnly));
    if (branchId) params = params.set('branchId', branchId);
    if (year) params = params.set('year', String(year));
    return this.http.get<FeeMonthExemption[]>(`${environment.apiUrl}/fees/concessions/month-exemptions`, { params });
  }

  getMonthExemptionsPaged(filters?: {
    pageNumber?: number;
    pageSize?: number;
    branchId?: string;
    year?: number | null;
    status?: string;
    waiverScope?: string;
    search?: string;
    sortBy?: string;
    sortDescending?: boolean;
  }): Observable<FeeMonthExemptionsPagedResponse> {
    let params = new HttpParams()
      .set('pageNumber', String(filters?.pageNumber || 1))
      .set('pageSize', String(filters?.pageSize || 10));
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    if (filters?.year) params = params.set('year', String(filters.year));
    if (filters?.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters?.waiverScope && filters.waiverScope !== 'all') params = params.set('waiverScope', filters.waiverScope);
    if (filters?.search) params = params.set('search', filters.search.trim());
    if (filters?.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters?.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    return this.http.get<FeeMonthExemptionsPagedResponse>(`${environment.apiUrl}/fees/concessions/month-exemptions/paged`, { params });
  }

  previewMonthExemption(dto: CreateMonthExemptionRequest): Observable<MonthExemptionPreview> {
    return this.http.post<MonthExemptionPreview>(`${environment.apiUrl}/fees/concessions/month-exemptions/preview`, dto);
  }

  applyMonthExemption(dto: CreateMonthExemptionRequest): Observable<MonthExemptionApplyResult> {
    return this.http.post<MonthExemptionApplyResult>(`${environment.apiUrl}/fees/concessions/month-exemptions/apply`, dto);
  }

  revertMonthExemption(id: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/fees/concessions/month-exemptions/${id}/revert`, {});
  }

  getStudentDiscountContext(
    studentId: string,
    range?: { dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean }
  ): Observable<StudentDiscountContext> {
    let params = new HttpParams();
    if (range?.dueFrom) params = params.set('dueFrom', range.dueFrom);
    if (range?.dueTo) params = params.set('dueTo', range.dueTo);
    if (range?.tillCurrentMonth) params = params.set('tillCurrentMonth', 'true');
    return this.http.get<StudentDiscountContext>(`${environment.apiUrl}/fees/concessions/student/${studentId}/discount-context`, { params });
  }

  applyStudentDiscount(dto: ApplyStudentDiscountRequest): Observable<ApplyStudentDiscountResult> {
    return this.http.post<ApplyStudentDiscountResult>(`${environment.apiUrl}/fees/concessions/apply-student-discount`, dto);
  }

  getBulkPoorStudentsRoster(filters?: {
    classId?: string;
    batchId?: string;
    scopeMode?: string;
    feeHeadId?: string;
    search?: string;
    ruleStatus?: string;
    sortBy?: string;
    sortDescending?: boolean;
    pageNumber?: number;
    pageSize?: number;
  }): Observable<BulkPoorStudentRosterResponse> {
    let params = new HttpParams();
    if (filters?.classId) params = params.set('classId', filters.classId);
    if (filters?.batchId) params = params.set('batchId', filters.batchId);
    if (filters?.scopeMode) params = params.set('scopeMode', filters.scopeMode);
    if (filters?.feeHeadId) params = params.set('feeHeadId', filters.feeHeadId);
    if (filters?.search) params = params.set('search', filters.search.trim());
    if (filters?.ruleStatus && filters.ruleStatus !== 'all') params = params.set('ruleStatus', filters.ruleStatus);
    if (filters?.sortBy) params = params.set('sortBy', filters.sortBy);
    if (filters?.sortDescending !== undefined) params = params.set('sortDescending', String(filters.sortDescending));
    if (filters?.pageNumber) params = params.set('pageNumber', String(filters.pageNumber));
    if (filters?.pageSize) params = params.set('pageSize', String(filters.pageSize));
    return this.http.get<BulkPoorStudentRosterResponse>(`${environment.apiUrl}/fees/concessions/bulk-poor-students-roster`, { params });
  }

  bulkApplyStudentDiscount(dto: BulkApplyStudentDiscountRequest): Observable<BulkApplyStudentDiscountResult> {
    return this.http.post<BulkApplyStudentDiscountResult>(`${environment.apiUrl}/fees/concessions/bulk-apply-student-discount`, dto);
  }

  syncActiveConcessionsToInvoices(dto?: SyncActiveConcessionsRequest): Observable<SyncActiveConcessionsResult> {
    return this.http.post<SyncActiveConcessionsResult>(`${environment.apiUrl}/fees/concessions/sync-active-to-invoices`, dto || {});
  }

  getStudentFeeOverrides(studentId: string): Observable<StudentFeeOverrideContext> {
    return this.http.get<StudentFeeOverrideContext>(`${environment.apiUrl}/fees/concessions/student/${studentId}/fee-overrides`);
  }

  saveStudentFeeOverrides(dto: SaveStudentFeeOverridesRequest): Observable<SaveStudentFeeOverridesResult> {
    return this.http.post<SaveStudentFeeOverridesResult>(`${environment.apiUrl}/fees/concessions/save-fee-overrides`, dto);
  }

  // ── Dynamic Admission Offers & Early Bird Schemes ──
  getAdmissionOffers(branchId?: string | null, activeOnly = false): Observable<AdmissionOfferCampaign[]> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    if (activeOnly) params = params.set('activeOnly', 'true');
    return this.http.get<AdmissionOfferCampaign[]>(`${environment.apiUrl}/fees/concessions/admission-offers`, { params });
  }

  createAdmissionOffer(dto: CreateAdmissionOfferCampaignDto): Observable<AdmissionOfferCampaign> {
    return this.http.post<AdmissionOfferCampaign>(`${environment.apiUrl}/fees/concessions/admission-offers`, dto);
  }

  updateAdmissionOffer(id: string, dto: CreateAdmissionOfferCampaignDto): Observable<AdmissionOfferCampaign> {
    return this.http.put<AdmissionOfferCampaign>(`${environment.apiUrl}/fees/concessions/admission-offers/${id}`, dto);
  }

  toggleAdmissionOfferStatus(id: string, status: 'Active' | 'Paused'): Observable<{ message: string; isActive: boolean }> {
    return this.http.put<{ message: string; isActive: boolean }>(`${environment.apiUrl}/fees/concessions/admission-offers/${id}/status`, { status });
  }

  deleteAdmissionOffer(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/fees/concessions/admission-offers/${id}`);
  }

  getAdmissionOfferAnalytics(branchId?: string | null): Observable<AdmissionOfferAnalytics> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<AdmissionOfferAnalytics>(`${environment.apiUrl}/fees/concessions/admission-offers/analytics`, { params });
  }

  getEligibleAdmissionOffers(query: {
    joiningDate?: string | null;
    branchId?: string | null;
    classId?: string | null;
    batchId?: string | null;
    isSchoolStudent?: boolean;
    isCoachingStudent?: boolean;
  }): Observable<EligibleAdmissionOffersResponse> {
    let params = new HttpParams();
    if (query.joiningDate) params = params.set('joiningDate', query.joiningDate);
    if (query.branchId) params = params.set('branchId', query.branchId);
    if (query.classId) params = params.set('classId', query.classId);
    if (query.batchId) params = params.set('batchId', query.batchId);
    if (query.isSchoolStudent !== undefined) params = params.set('isSchoolStudent', String(query.isSchoolStudent));
    if (query.isCoachingStudent !== undefined) params = params.set('isCoachingStudent', String(query.isCoachingStudent));
    return this.http.get<EligibleAdmissionOffersResponse>(`${environment.apiUrl}/fees/concessions/admission-offers/eligible`, { params });
  }

  // ── Collection Register, Cashier Day Closing & Cheque Clearance ──
  getCollectionRegister(query: {
    fromDate?: string;
    toDate?: string;
    branchId?: string | null;
    classId?: string | null;
    batchId?: string | null;
    paymentMode?: number | null;
    scopeMode?: string | null;
  }): Observable<CollectionRegisterResponse> {
    let params = new HttpParams();
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.branchId) params = params.set('branchId', query.branchId);
    if (query.classId) params = params.set('classId', query.classId);
    if (query.batchId) params = params.set('batchId', query.batchId);
    if (query.paymentMode !== undefined && query.paymentMode !== null) params = params.set('paymentMode', String(query.paymentMode));
    if (query.scopeMode) params = params.set('scopeMode', query.scopeMode);
    return this.http.get<CollectionRegisterResponse>(`${environment.apiUrl}/fees/collection-register`, { params });
  }

  getDayClosingSummary(date?: string, branchId?: string | null): Observable<CashierDayClosingSummary> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<CashierDayClosingSummary>(`${environment.apiUrl}/fees/day-closing/summary`, { params });
  }

  submitDayClosing(dto: SubmitCashierDayClosingDto): Observable<CashierDayClosingRecord> {
    return this.http.post<CashierDayClosingRecord>(`${environment.apiUrl}/fees/day-closing`, dto);
  }

  getChequePayments(status?: string, branchId?: string | null): Observable<ChequePaymentItem[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<ChequePaymentItem[]>(`${environment.apiUrl}/fees/cheques`, { params });
  }

  updateChequeStatus(paymentId: string, dto: UpdateChequeStatusDto): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${environment.apiUrl}/fees/cheques/${paymentId}/status`, dto);
  }

  getAdvanceRefundStudents(search?: string, branchId?: string | null): Observable<AdvanceRefundStudentContext[]> {
    let params = new HttpParams();
    if (search && search.trim()) params = params.set('search', search.trim());
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<AdvanceRefundStudentContext[]>(`${environment.apiUrl}/fees/advance-refund/students`, { params });
  }

  getAdvanceRefundHistory(branchId?: string | null, take = 50): Observable<StudentFeeRefundDto[]> {
    let params = new HttpParams().set('take', String(take)).set('_', String(Date.now()));
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<StudentFeeRefundDto[]>(`${environment.apiUrl}/fees/advance-refund/history`, { params });
  }

  issueAdvanceRefund(dto: CreateStudentFeeRefundDto): Observable<StudentFeeRefundDto> {
    return this.http.post<StudentFeeRefundDto>(`${environment.apiUrl}/fees/advance-refund`, dto);
  }

  splitInvoiceMonthly(invoiceId: string): Observable<SplitMonthlyInvoicesResult> {
    return this.http.post<SplitMonthlyInvoicesResult>(`${environment.apiUrl}/fees/split-monthly/${invoiceId}`, {});
  }

  // ── Yearly & Month-Wise Collection + Google Calendar Sync ──
  getYearlyCollectionSummary(query: {
    year?: number;
    periodType?: 'Calendar' | 'Financial';
    branchId?: string | null;
    scopeMode?: string | null;
    calendarMonthKey?: string | null;
  }): Observable<YearlyCollectionResponse> {
    let params = new HttpParams().set('_', String(Date.now()));
    if (query.year) params = params.set('year', String(query.year));
    if (query.periodType) params = params.set('periodType', query.periodType);
    if (query.branchId) params = params.set('branchId', query.branchId);
    if (query.scopeMode) params = params.set('scopeMode', query.scopeMode);
    if (query.calendarMonthKey) params = params.set('calendarMonthKey', query.calendarMonthKey);
    return this.http.get<YearlyCollectionResponse>(`${environment.apiUrl}/fees/yearly-collection`, { params });
  }

  getYearlyCollectionMonthDetails(query: {
    monthKey: string;
    branchId?: string | null;
    scopeMode?: string | null;
  }): Observable<YearlyMonthHoverDetails> {
    let params = new HttpParams()
      .set('monthKey', query.monthKey)
      .set('_', String(Date.now()));
    if (query.branchId) params = params.set('branchId', query.branchId);
    if (query.scopeMode) params = params.set('scopeMode', query.scopeMode);
    return this.http.get<YearlyMonthHoverDetails>(`${environment.apiUrl}/fees/yearly-collection/month-details`, { params });
  }

  downloadYearlyCollectionIcs(query: {
    year?: number;
    periodType?: 'Calendar' | 'Financial';
    branchId?: string | null;
    scopeMode?: string | null;
    monthKey?: string | null;
  }): Observable<Blob> {
    let params = new HttpParams();
    if (query.year) params = params.set('year', String(query.year));
    if (query.periodType) params = params.set('periodType', query.periodType);
    if (query.branchId) params = params.set('branchId', query.branchId);
    if (query.scopeMode) params = params.set('scopeMode', query.scopeMode);
    if (query.monthKey) params = params.set('monthKey', query.monthKey);
    return this.http.get(`${environment.apiUrl}/fees/yearly-collection/ics`, { params, responseType: 'blob' });
  }

  getGoogleCalendarConfig(): Observable<GoogleCalendarConfig> {
    return this.http.get<GoogleCalendarConfig>(`${environment.apiUrl}/fees/google-calendar/config`);
  }

  saveGoogleCalendarConfig(dto: UpdateGoogleCalendarConfigDto): Observable<GoogleCalendarConfig> {
    return this.http.put<GoogleCalendarConfig>(`${environment.apiUrl}/fees/google-calendar/config`, dto);
  }

  getGoogleCalendarAuthUrl(): Observable<{ authUrl: string; redirectUri: string }> {
    return this.http.get<{ authUrl: string; redirectUri: string }>(`${environment.apiUrl}/fees/google-calendar/auth-url`);
  }

  syncToGoogleCalendar(dto: GoogleCalendarSyncRequestDto): Observable<GoogleCalendarSyncResult> {
    return this.http.post<GoogleCalendarSyncResult>(`${environment.apiUrl}/fees/google-calendar/sync`, dto);
  }
}

export interface AdvanceRefundStudentContext {
  studentId: string;
  studentName: string;
  admissionNumber?: string | null;
  rollNumber?: string | null;
  classOrBatchName?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  advanceBalance: number;
  status: string;
  totalFeePaid?: number;
  cautionPaid?: number;
  alreadyCautionRefunded?: number;
  availablePaidRefundCap?: number;
  canOverrideDiscretionaryRefund?: boolean;
}

export interface CreateStudentFeeRefundDto {
  studentId: string;
  refundType: 'AdvanceBalance' | 'CautionDeposit';
  amount: number;
  refundMode: 'Cash' | 'UPI' | 'BankTransfer';
  transactionRef?: string | null;
  recipientName?: string | null;
  reason: string;
  refundDateIst?: string | null;
  allowDiscretionaryOverride?: boolean;
}

export interface StudentFeeRefundDto {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber?: string | null;
  rollNumber?: string | null;
  classOrBatchName?: string | null;
  parentName?: string | null;
  branchName?: string | null;
  voucherNumber: string;
  refundType: 'AdvanceBalance' | 'CautionDeposit' | string;
  amount: number;
  refundMode: 'Cash' | 'UPI' | 'BankTransfer' | string;
  transactionRef?: string | null;
  recipientName?: string | null;
  reason: string;
  refundedBy: string;
  refundDate: string;
  createdAt: string;
  remainingAdvanceBalance: number;
}

export interface SplitMonthlyCreatedInvoice {
  invoiceId: string;
  invoiceNumber: string;
  title: string;
  dueDate: string;
  totalAmount: number;
}

export interface SplitMonthlyInvoicesResult {
  message: string;
  cancelledInvoiceNumber: string;
  createdCount: number;
  originalTotalAmount: number;
  createdInvoices: SplitMonthlyCreatedInvoice[];
}

export interface MonthlyCollectionSummaryRow {
  year: number;
  month: number;
  monthKey: string;
  monthLabel: string;
  receiptsCount: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  chequeTotal: number;
  libraryFineTotal: number;
  refundsTotal: number;
  grossCollected: number;
  netCollection: number;
  sharePercentage: number;
}

export interface DailyCollectionCalendarDay {
  dateIst: string;
  dayOfMonth: number;
  receiptsCount: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  chequeTotal: number;
  libraryFineTotal: number;
  refundsTotal: number;
  netCollection: number;
}

export interface YearlyCollectionResponse {
  year: number;
  periodType: 'Calendar' | 'Financial' | string;
  periodLabel: string;
  startDateIst: string;
  endDateIst: string;
  totalReceipts: number;
  totalGrossCollected: number;
  totalCash: number;
  totalUpi: number;
  totalBank: number;
  totalCheque: number;
  totalLibraryFines: number;
  totalRefunds: number;
  totalNetCollection: number;
  activeMonthForCalendar: string;
  months: MonthlyCollectionSummaryRow[];
  dailyDays: DailyCollectionCalendarDay[];
  headTotals: CollectionRegisterHeadTotal[];
}

export interface GoogleCalendarConfig {
  enabled: boolean;
  clientId?: string | null;
  hasClientSecret: boolean;
  calendarId: string;
  isConnected: boolean;
  autoSyncOnDayClose: boolean;
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
  redirectUriSuggestion: string;
}

export interface UpdateGoogleCalendarConfigDto {
  enabled: boolean;
  clientId?: string | null;
  clientSecret?: string | null;
  calendarId?: string | null;
  autoSyncOnDayClose: boolean;
  clearConnection?: boolean;
}

export interface GoogleCalendarSyncRequestDto {
  year: number;
  periodType: 'Calendar' | 'Financial';
  branchId?: string | null;
  scopeMode?: string | null;
  syncGranularity: 'Monthly' | 'Daily';
  monthKey?: string | null;
}

export interface GoogleCalendarSyncResult {
  success: boolean;
  syncedEventsCount: number;
  failedCount: number;
  message: string;
  lastSyncAt?: string | null;
}

export interface YearlyMonthDayBar {
  dateIst: string;
  dayLabel: string;
  receiptsCount: number;
  netCollection: number;
}

export interface YearlyMonthReceiptDetail {
  receiptNumber: string;
  paymentDate: string;
  studentName: string;
  parentName?: string | null;
  parentPhone?: string | null;
  rollOrAdmNumber?: string | null;
  classOrBatch?: string | null;
  branchName?: string | null;
  paymentMode: string;
  transactionRef?: string | null;
  headsSummary: string;
  amount: number;
  isRefund: boolean;
}

export interface YearlyMonthHoverDetails {
  monthKey: string;
  monthLabel: string;
  receiptsCount: number;
  grossCollected: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  chequeTotal: number;
  libraryFineTotal: number;
  refundsTotal: number;
  netCollection: number;
  headTotals: CollectionRegisterHeadTotal[];
  dayBars: YearlyMonthDayBar[];
  receipts: YearlyMonthReceiptDetail[];
}

export interface CollectionRegisterRow {
  receiptNumber: string;
  paymentDate: string;
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  classOrBatchName?: string | null;
  branchName?: string | null;
  modeDisplay: string;
  transactionRef?: string | null;
  cashAmount: number;
  upiAmount: number;
  bankAmount: number;
  chequeAmount: number;
  libraryFineAmount: number;
  advanceAmount: number;
  totalAmount: number;
  headSummary: string;
}

export interface CollectionRegisterHeadTotal {
  headName: string;
  totalCollected: number;
  receiptCount: number;
}

export interface CollectionRegisterResponse {
  fromDateIst: string;
  toDateIst: string;
  totalReceipts: number;
  totalCollected: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  chequeTotal: number;
  libraryFineTotal: number;
  advanceTotal: number;
  headTotals: CollectionRegisterHeadTotal[];
  rows: CollectionRegisterRow[];
}

export interface CashierDayClosingRecord {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  closingDateIst: string;
  closedByName: string;
  systemCashTotal: number;
  systemUpiTotal: number;
  systemBankTotal: number;
  systemChequeTotal: number;
  systemLibraryFineTotal: number;
  systemTotalCollected: number;
  receiptsCount: number;
  physicalCashCounted: number;
  varianceAmount: number;
  denominationBreakdownJson?: string | null;
  handedOverTo?: string | null;
  remarks?: string | null;
  status: string;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface CashierDayClosingSummary {
  dateIst: string;
  branchId?: string | null;
  branchName?: string | null;
  systemCashTotal: number;
  systemUpiTotal: number;
  systemBankTotal: number;
  systemChequeTotal: number;
  systemLibraryFineTotal: number;
  systemTotalCollected: number;
  receiptsCount: number;
  receipts: CollectionRegisterRow[];
  closings: CashierDayClosingRecord[];
  refundsTotal?: number;
}

export interface SubmitCashierDayClosingDto {
  dateIst: string;
  branchId?: string | null;
  physicalCashCounted: number;
  denominationBreakdownJson?: string | null;
  handedOverTo?: string | null;
  remarks?: string | null;
}

export interface ChequePaymentItem {
  paymentId: string;
  receiptNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  classOrBatchName?: string | null;
  parentPhone?: string | null;
  amountPaid: number;
  paymentDate: string;
  chequeNumber?: string | null;
  chequeBankName?: string | null;
  chequeStatus: string;
  chequeClearedAt?: string | null;
  isReversed: boolean;
  remarks?: string | null;
}

export interface UpdateChequeStatusDto {
  status: 'Deposited' | 'Cleared' | 'Bounced';
  remarks?: string | null;
  bounceChargeAmount?: number | null;
}

export interface StudentFeeConcession {
  id: string;
  studentId: string;
  studentName: string;
  parentName?: string | null;
  parentPhone?: string | null;
  rollNumber: string;
  admissionNumber?: string | null;
  classOrBatchName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  concessionType: string;
  title: string;
  discountMode: string;
  discountValue: number;
  feeHeadId?: string | null;
  feeHeadName?: string | null;
  applicableFrom: string;
  applicableTo?: string | null;
  status: string;
  approvedBy?: string | null;
  remarks?: string | null;
  createdAt: string;
  retroactiveInvoicesUpdated?: number;
  retroactiveTotalDiscount?: number;
}

export interface CreateFeeConcessionDto {
  studentId: string;
  concessionType: string;
  title: string;
  discountMode: string;
  discountValue: number;
  feeHeadId?: string | null;
  applicableFrom?: string | null;
  applicableTo?: string | null;
  approvedBy?: string | null;
  remarks?: string | null;
  applyToExistingPendingInvoices?: boolean;
  targetInvoiceIds?: string[] | null;
}

export interface StudentDiscountHeadOption {
  feeHeadId?: string | null;
  headName: string;
  code: string;
  currentAmount: number;
  matrixAmount?: number;
  hasActiveRule?: boolean;
}

export interface StudentDiscountInvoiceOption {
  invoiceId: string;
  invoiceNumber: string;
  title: string;
  invoiceCategory: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  concessionAmount: number;
  concessionReason?: string | null;
  monthsCovered: number;
  items: Array<{
    id: string;
    invoiceId: string;
    feeHeadId?: string | null;
    headName: string;
    amount: number;
    paidAmount: number;
    description?: string | null;
    targetMonthKey?: string | null;
  }>;
}

export interface StudentDiscountContext {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  pendingInvoices: StudentDiscountInvoiceOption[];
  activeConcessions: StudentFeeConcession[];
  availableFeeHeads: StudentDiscountHeadOption[];
  currentSessionEnd?: string | null;
  currentSessionLabel?: string | null;
}

export interface ApplyStudentDiscountTargetHead {
  feeHeadId?: string | null;
  targetHeadName?: string | null;
}

export interface ApplyStudentDiscountRequest {
  studentId: string;
  feeHeadId?: string | null;
  targetHeadName?: string | null;
  concessionType: string;
  title: string;
  discountMode: 'FixedAmount' | 'Percentage';
  discountValue: number;
  applicationScope: 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly';
  invoiceIds?: string[] | null;
  applicableFrom?: string | null;
  applicableTo?: string | null;
  approvedBy?: string | null;
  remarks?: string | null;
  replaceExistingConcessionId?: string | null;
  pendingBillMode?: 'ConcessionItem' | 'RemoveHead';
  targetHeads?: ApplyStudentDiscountTargetHead[] | null;
}

export interface ApplyStudentDiscountResult {
  concessionId?: string | null;
  invoicesUpdatedCount: number;
  totalDiscountApplied: number;
  message: string;
  messageHi?: string | null;
  headsRemovedCount?: number;
}

export interface BulkPoorStudentRow {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  classId?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  pendingInvoicesCount: number;
  totalPendingDue: number;
  activeHeadRate: number;
  existingRuleSummaries: string[];
}

export interface BulkPoorStudentRosterResponse {
  students: BulkPoorStudentRow[];
  feeHeads: StudentDiscountHeadOption[];
  currentSessionEnd: string;
  currentSessionLabel: string;
  totalCount?: number;
  pageNumber?: number;
  pageSize?: number;
  totalPendingDueAll?: number;
}

export interface FeeMonthExemptionsPagedResponse {
  items: FeeMonthExemption[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  activeCount: number;
  availableYears: number[];
}

export interface BulkApplyStudentDiscountRequest {
  studentIds: string[];
  feeHeadId?: string | null;
  targetHeadName?: string | null;
  concessionType: string;
  title: string;
  discountMode: 'FixedAmount' | 'Percentage';
  discountValue: number;
  applicationScope: 'PendingAndFuture' | 'SelectedPendingInvoices' | 'FutureOnly';
  pendingBillMode: 'ConcessionItem' | 'RemoveHead';
  applicableFrom?: string | null;
  applicableTo?: string | null;
  approvedBy?: string | null;
  remarks?: string | null;
}

export interface BulkApplyStudentDiscountResult {
  studentsProcessed: number;
  concessionsSavedCount: number;
  invoicesUpdatedCount: number;
  headsRemovedCount: number;
  totalDiscountApplied: number;
  message: string;
  messageHi?: string | null;
}

export interface UpdateFeeConcessionDto {
  title?: string | null;
  discountMode?: string | null;
  discountValue?: number | null;
  feeHeadId?: string | null;
  updateFeeHead?: boolean;
  applicableFrom?: string | null;
  applicableTo?: string | null;
  clearApplicableTo?: boolean;
  status?: string | null;
  approvedBy?: string | null;
  remarks?: string | null;
}

export interface FeeSessionInfo {
  fyStartMonth: number;
  sessionStartDate: string;
  sessionEndDate: string;
  sessionLabel: string;
}

export interface UpdateFeeConcessionStatusDto {
  status: string;
  remarks?: string | null;
}

export interface FeeConcessionStats {
  totalActiveConcessions: number;
  siblingDiscountsActive: number;
  meritScholarshipsActive: number;
  ewsRteActive: number;
  totalConcessionAmountBilled: number;
}

export interface FeeMonthExemption {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  classId?: string | null;
  className?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  scopeMode: string;
  year: number;
  month: number;
  periodLabel: string;
  waiverScope: string;
  discountPercent: number;
  feeHeadIds: string[];
  invoiceAction: string;
  creditPaidToAdvance: boolean;
  reason: string;
  affectedInvoicesCount: number;
  totalWaivedAmount: number;
  advanceCreditedStudentsCount: number;
  isActive: boolean;
  createdBy?: string | null;
  createdAt: string;
  revertedAt?: string | null;
  revertedBy?: string | null;
}

export interface CreateMonthExemptionRequest {
  year: number;
  month: number;
  branchId?: string | null;
  scopeMode: string;
  classIds?: string[] | null;
  batchId?: string | null;
  waiverScope: 'FullMonth' | 'PartialPercent' | 'SpecificHeads';
  discountPercent: number;
  feeHeadIds?: string[] | null;
  invoiceAction: 'CancelUnpaid' | 'WaiveToZero';
  creditPaidToAdvance: boolean;
  reason: string;
}

export interface MonthExemptionPreview {
  eligibleStudentsCount: number;
  unpaidMonthlyInvoicesCount: number;
  unpaidMonthlyAmount: number;
  paidOrPartialInvoicesCount: number;
  refundableToAdvanceAmount: number;
  consolidatedInvoicesAffectedCount: number;
  alreadyExemptedMatchesCount: number;
  availableYears: number[];
}

export interface MonthExemptionApplyResult {
  rulesCreatedCount: number;
  cancelledInvoicesCount: number;
  waivedInvoicesCount: number;
  totalWaivedAmount: number;
  advanceCreditedStudentsCount: number;
  totalAdvanceCredited: number;
  message: string;
  messageHi?: string;
}

export interface UpiIntentResponse {
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  rollNumber?: string;
  className?: string;
  sectionName?: string;
  batchName?: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  payeeUpiId: string;
  payeeName: string;
  payeeMerchantCode?: string;
  upiIntentUri: string;
  gpayUri: string;
  phonepeUri: string;
  paytmUri: string;
  bhimUri: string;
  branchName?: string;
  instituteName: string;
  instituteLogo?: string;
}

export interface CollectUpiPaymentPayload {
  amount: number;
  upiRrn: string;
  payerVpa?: string;
  payerName?: string;
  payerPhone?: string;
  remarks?: string;
  sendWhatsAppReceipt?: boolean;
}

export interface CollectStudentFifoUpiPayload {
  studentId: string;
  amount: number;
  upiRrn: string;
  payerVpa?: string;
  payerName?: string;
  payerPhone?: string;
  remarks?: string;
  sendWhatsAppReceipt?: boolean;
  includeLibraryFine?: boolean;
}

export interface UpiPaymentSettings {
  upiId?: string;
  upiMerchantName?: string;
  upiMerchantCode?: string;
  upiQrEnabled: boolean;
  upiAutoVerify: boolean;
  branchUpiId?: string;
  branchUpiMerchantName?: string;
  effectiveUpiId: string;
  effectiveMerchantName: string;
  effectiveBankName?: string;
  effectiveAccountNumber?: string;
  effectiveIfsc?: string;
  effectiveHolder?: string;
  effectiveAccountType?: string;
  effectiveBranchLocation?: string;
}

export interface UpdateUpiPaymentSettingsPayload {
  upiId: string;
  upiMerchantName: string;
  upiMerchantCode?: string;
  upiQrEnabled: boolean;
  upiAutoVerify: boolean;
  applyToBranchOnly?: boolean;
  branchId?: string;
}

export interface OnlineUpiTransactionItem {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  rollNumber?: string;
  className?: string;
  sectionName?: string;
  batchName?: string;
  branchName?: string;
  amountPaid: number;
  upiRrn?: string;
  payerVpa?: string;
  payerName?: string;
  payerPhone?: string;
  onlinePaymentStatus?: string;
  paymentDate: string;
  verifiedBy?: string;
  verifiedAt?: string;
}


export interface FeeCardMonthEntry {
  monthIndex: number;
  monthName: string;
  monthShort: string;
  calendarMonth: number;
  calendarYear: number;
  status: 'Paid' | 'PartiallyPaid' | 'Due' | 'Overdue' | 'Upcoming' | string;
  amountPayable: number;
  concessionAmount: number;
  netPayable: number;
  amountPaid: number;
  balanceDue: number;
  invoiceNumber?: string | null;
  receiptNumber?: string | null;
  paymentDate?: string | null;
  paymentMode?: string | null;
  remarks?: string | null;
  oneTimeCharges?: number;
  oneTimeChargesNote?: string | null;
  billingCycleTag?: string | null;
}

export interface StudentFeeCard {
  studentId: string;
  studentName: string;
  admissionNumber?: string | null;
  rollNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  gender?: string | null;
  joiningDate?: string | null;
  parentName?: string | null;
  motherName?: string | null;
  parentWhatsAppPhone?: string | null;
  emergencyContactPhone?: string | null;
  address?: string | null;
  profilePhoto?: string | null;
  monthlyFeeRate: number;
  sessionName: string;
  instituteName: string;
  instituteAddress?: string | null;
  institutePhone?: string | null;
  instituteEmail?: string | null;
  instituteLogo?: string | null;
  branchName?: string | null;
  months: FeeCardMonthEntry[];
  totalAnnualFee: number;
  totalConcession: number;
  totalPaid: number;
  totalBalanceDue: number;
  pendingLibraryFine: number;
  schoolRollNumber?: string | null;
  coachingRollNumber?: string | null;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  totalOneTimeFee?: number;
  coachingJoiningDate?: string | null;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedFromDate?: string | null;
  suspendedUntilDate?: string | null;
  suspensionRemarks?: string | null;
  pauseFeesDuringSuspension?: boolean;
}

export interface BulkDueSlipInvoiceItem {
  invoiceId: string;
  invoiceNumber: string;
  title: string;
  period: string;
  isArrear: boolean;
  dueDate: string;
  baseAmount: number;
  discountAmount: number;
  lateFeeAmount: number;
  finalAmount: number;
  advanceAdjustedAmount: number;
  advanceAdjustedFromReceipt?: string | null;
  paidAmount: number;
  balanceDue: number;
  status: string;
  heads: { headName: string; amount: number }[];
}

export interface BulkSiblingDueInfo {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber?: string;
  className: string;
  sectionName: string;
  batchName: string;
  balanceDue: number;
  discountPercent: number;
  invoices?: BulkDueSlipInvoiceItem[];
}

export interface BulkDueSlipItem {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  batchName: string;
  division: string;
  parentName: string;
  parentPhone: string;
  branchName?: string | null;
  periodLabel: string;
  totalInvoiced: number;
  advanceAdjusted: number;
  paidAmount: number;
  totalBalanceDue: number;
  advanceWalletBalance: number;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  siblingDiscountPercent?: number;
  familyGroupKey?: string;
  familyTotalDue?: number;
  hasSiblings?: boolean;
  hasSiblingDues?: boolean;
  siblingsInfo?: BulkSiblingDueInfo[];
  qrDataUrl?: string;
  invoices: BulkDueSlipInvoiceItem[];
}

export interface BulkReceiptItem {
  paymentId: string;
  receiptNumber: string;
  paymentDate: string;
  paymentMode: string;
  transactionRef: string;
  remarks: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber: string;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  className: string;
  sectionName: string;
  batchName: string;
  division: string;
  parentName: string;
  parentPhone: string;
  branchName?: string | null;
  periodLabel: string;
  invoiceNumbers: string;
  amountPaid: number;
  advanceDepositAmount: number;
  advanceAdjustedAmount: number;
  advanceAdjustedFromReceipt?: string | null;
  remainingDue: number;
  studentAdvanceBalance: number;
  qrDataUrl?: string;
  lineItems: { index: number; particulars: string; invoiceNumber: string; amount: number }[];
}

export interface BulkRegisterRow {
  studentId: string;
  studentName: string;
  rollNumber: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  batchName: string;
  division: string;
  parentName: string;
  parentPhone: string;
  monthsCount: number;
  periodsSummary: string;
  totalInvoiced: number;
  advanceAdjusted: number;
  totalPaid: number;
  balanceDue: number;
  advanceWalletBalance: number;
  status: 'Paid' | 'Partial' | 'Unpaid' | string;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  siblingDiscountPercent?: number;
  familyGroupKey?: string;
  familyTotalDue?: number;
  hasSiblings?: boolean;
  hasSiblingDues?: boolean;
  siblingsInfo?: BulkSiblingDueInfo[];
}

export interface BulkPrintDataResponse {
  cycleType: string;
  periodLabel: string;
  branchName?: string | null;
  availableYears?: number[];
  summary: {
    totalStudents: number;
    studentsWithDues: number;
    receiptsCount: number;
    suspendedCount?: number;
    totalInvoiced: number;
    totalAdvanceAdjusted: number;
    totalPaid: number;
    totalBalanceDue: number;
  };
  pagination?: {
    pageNumber: number;
    pageSize: number;
    dueSlipsTotalCount: number;
    receiptsTotalCount: number;
    registerTotalCount: number;
  };
  dueSlips: BulkDueSlipItem[];
  receipts: BulkReceiptItem[];
  registerRows: BulkRegisterRow[];
}

export interface PublicFamilyMemberDue {
  studentId: string;
  studentName: string;
  className?: string;
  rollNumber?: string;
  totalCharged: number;
  totalPaid: number;
  netDue: number;
  unpaidCount: number;
  items: FeeInvoiceItem[];
}

export interface PublicInvoiceDueSlip {
  invoiceId: string;
  invoiceNumber: string;
  noticeNumber: string;
  noticeDate: string;
  studentId: string;
  studentName: string;
  rollNumber?: string;
  className?: string;
  sectionName?: string;
  batchName?: string;
  parentName?: string;
  parentPhone?: string;
  branchName?: string;
  instituteName: string;
  instituteLogo?: string;
  officialSealUrl?: string;
  digitalSignatureUrl?: string;
  cashierName?: string;
  payeeUpiId: string;
  payeeMerchantName: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  dueDate: string;
  title: string;
  items: FeeInvoiceItem[];
  upiIntentUri: string;
  totalUnpaidInvoices?: number;
  footerNoteEnglish?: string | null;
  footerNoteHindi?: string | null;
  admissionDate?: string | Date;
  admissionNumber?: string;
  isSchoolStudent?: boolean;
  isCoachingStudent?: boolean;
  isCombinedFamily?: boolean;
  familyMembers?: PublicFamilyMemberDue[];
}

export interface SyncActiveConcessionsRequest {
  studentId?: string | null;
  branchId?: string | null;
  pendingBillMode?: 'Auto' | 'RemoveHead' | 'ConcessionItem';
}

export interface SyncActiveConcessionsResult {
  rulesCheckedCount: number;
  studentsAffectedCount: number;
  invoicesUpdatedCount: number;
  headsRemovedCount: number;
  totalDiscountApplied: number;
  message: string;
  messageHi: string;
}

export interface StudentFeeOverrideHeadRow {
  feeHeadId: string;
  headName: string;
  headCode: string;
  frequency: string;
  category: string;
  matrixAmount: number;
  overrideId?: string | null;
  customAmount?: number | null;
  applicableFrom?: string | null;
  applicableTo?: string | null;
  status?: string | null;
  approvedBy?: string | null;
  remarks?: string | null;
}

export interface StudentFeeOverrideContext {
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  currentSessionEnd: string;
  currentSessionLabel: string;
  heads: StudentFeeOverrideHeadRow[];
  unpaidInvoices: StudentDiscountInvoiceOption[];
}

export interface SaveStudentFeeOverrideItem {
  feeHeadId: string;
  customAmount: number;
}

export interface SaveStudentFeeOverridesRequest {
  studentId: string;
  overrides: SaveStudentFeeOverrideItem[];
  applicableFrom?: string | null;
  applicableTo?: string | null;
  approvedBy?: string | null;
  remarks?: string | null;
  syncToUnpaidInvoices: boolean;
  unpaidInvoiceIds?: string[] | null;
}

export interface SaveStudentFeeOverridesResult {
  savedCount: number;
  removedCount: number;
  invoicesUpdated: number;
  message: string;
  messageHi?: string | null;
}

export type AdmissionOfferApproach = 'DateRangeWaiver' | 'PhaseWiseSlabs' | 'FirstNMonthsFree';
export type AdmissionOfferDurationScope = 'AdmissionMonthOnly' | 'FirstNMonths' | 'TillSessionEnd' | 'Ongoing';

export interface AdmissionOfferSlabInput {
  slabOrder: number;
  slabName: string;
  slabFromDate: string;
  slabToDate: string;
  feeHeadId?: string | null;
  discountMode: 'Percentage' | 'FixedAmount';
  discountValue: number;
  durationScope: AdmissionOfferDurationScope;
  freeMonthsCount: number;
}

export interface CreateAdmissionOfferCampaignDto {
  title: string;
  promoCode?: string | null;
  description?: string | null;
  approachType: AdmissionOfferApproach;
  scopeMode: 'all' | 'school' | 'coaching';
  targetClassIds?: string[] | null;
  targetBatchIds?: string[] | null;
  eligibleAdmissionType: 'NewAdmissionOnly' | 'NewAndReAdmission';
  offerStartDate: string;
  offerEndDate: string;
  maxSeatsLimit?: number | null;
  stackableWithSibling: boolean;
  branchId?: string | null;
  slabs: AdmissionOfferSlabInput[];
}

export interface AdmissionOfferSlab {
  id: string;
  slabOrder: number;
  slabName: string;
  slabFromDate: string;
  slabToDate: string;
  feeHeadId?: string | null;
  feeHeadName?: string | null;
  discountMode: 'Percentage' | 'FixedAmount';
  discountValue: number;
  durationScope: AdmissionOfferDurationScope;
  freeMonthsCount: number;
}

export interface AdmissionOfferCampaign {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  title: string;
  promoCode?: string | null;
  description?: string | null;
  approachType: AdmissionOfferApproach;
  scopeMode: 'all' | 'school' | 'coaching';
  targetClassIds: string[];
  targetBatchIds: string[];
  eligibleAdmissionType: 'NewAdmissionOnly' | 'NewAndReAdmission';
  offerStartDate: string;
  offerEndDate: string;
  maxSeatsLimit?: number | null;
  redeemedCount: number;
  stackableWithSibling: boolean;
  isActive: boolean;
  createdBy?: string | null;
  createdAt: string;
  slabs: AdmissionOfferSlab[];
}

export interface AdmissionOfferRedemption {
  id: string;
  campaignId?: string | null;
  studentId: string;
  studentName: string;
  admissionNumber?: string | null;
  classOrBatchName?: string | null;
  branchName?: string | null;
  approachType: AdmissionOfferApproach;
  campaignTitle: string;
  slabName?: string | null;
  feeHeadName?: string | null;
  discountMode: 'Percentage' | 'FixedAmount';
  discountValue: number;
  durationScope: string;
  freeMonthsCount: number;
  admissionDate: string;
  applicableFrom: string;
  applicableTo?: string | null;
  estimatedFirstBillSavings: number;
  isCustomDeskOffer: boolean;
  appliedBy?: string | null;
  redeemedAt: string;
}

export interface AdmissionOfferAnalytics {
  totalCampaigns: number;
  activeCampaigns: number;
  totalRedemptions: number;
  totalEstimatedSavings: number;
  recentRedemptions: AdmissionOfferRedemption[];
}

export interface AdmissionOfferFeeHeadRate {
  feeHeadId: string;
  name: string;
  frequency: string;
  category: string;
  applicableTo: string;
  matrixAmount: number;
}

export interface EligibleAdmissionOfferSlabMatch {
  slabId?: string | null;
  slabName: string;
  feeHeadId?: string | null;
  feeHeadName: string;
  masterHeadAmount: number;
  discountMode: 'Percentage' | 'FixedAmount';
  discountValue: number;
  calculatedDiscountAmount: number;
  durationScope: string;
  freeMonthsCount: number;
}

export interface EligibleAdmissionOffer {
  campaignId?: string | null;
  title: string;
  promoCode?: string | null;
  description?: string | null;
  approachType: AdmissionOfferApproach;
  maxSeatsLimit?: number | null;
  redeemedCount: number;
  remainingSeats?: number | null;
  stackableWithSibling: boolean;
  matchedRules: EligibleAdmissionOfferSlabMatch[];
  totalEstimatedFirstBillSavings: number;
}

export interface EligibleAdmissionOffersResponse {
  evaluatedDateIst: string;
  availableFeeHeads: AdmissionOfferFeeHeadRate[];
  eligibleCampaigns: EligibleAdmissionOffer[];
}

export interface AdmissionOfferCustomSlabPayload {
  slabName?: string | null;
  fromDate: string;
  toDate: string;
  feeHeadId?: string | null;
  discountMode: 'Percentage' | 'FixedAmount';
  discountValue: number;
  durationScope: AdmissionOfferDurationScope;
  freeMonthsCount: number;
}

export interface AdmissionOfferSelectionPayload {
  selectionType: 'None' | 'Campaign' | 'CustomDesk';
  campaignId?: string | null;
  approachType?: AdmissionOfferApproach | null;
  customTitle?: string | null;
  feeHeadId?: string | null;
  discountMode?: 'Percentage' | 'FixedAmount';
  discountValue?: number;
  offerFromDate?: string | null;
  offerToDate?: string | null;
  freeMonthsCount?: number;
  durationScope?: AdmissionOfferDurationScope;
  stackableWithSibling?: boolean;
  customSlabs?: AdmissionOfferCustomSlabPayload[] | null;
}


