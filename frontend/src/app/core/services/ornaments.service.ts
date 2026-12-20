import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface OrnamentMetalRateDto {
  id: string;
  branchId?: string | null;
  metalType: string;
  purity: string;
  ratePerGram: number;
  effectiveDate: string;
  updatedByName?: string | null;
  isActive: boolean;
  updatedAt: string;
  linkedItemsCount?: number;
  linkedItemNames?: string[] | null;
}

export interface OrnamentMarketReferenceQuoteDto {
  metalType: string;
  purity: string;
  ratePerGram: number;
  ratePer10Gram: number;
  ratePerKg: number;
}

export interface OrnamentMarketReferenceResponseDto {
  available: boolean;
  source: string;
  disclaimer: string;
  fetchedAtUtc: string;
  quotes: OrnamentMarketReferenceQuoteDto[];
  errorMessage?: string | null;
}

export interface OrnamentCategoryDto {
  id: string;
  branchId?: string | null;
  name: string;
  code?: string | null;
  metalType: string;
  defaultPurity: string;
  defaultHsnCode: string;
  defaultGstPercent: number;
  description?: string | null;
  isActive: boolean;
  itemsCount: number;
}

export interface OrnamentRackDto {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  rackCode?: string | null;
  name: string;
  rackType: string;
  description?: string | null;
  isActive: boolean;
  itemsCount?: number;
  totalQty?: number;
  totalNetWeightGrams?: number;
}

export interface OrnamentItemDto {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  itemCode: string;
  huidCode?: string | null;
  barcode?: string | null;
  itemName: string;
  metalType: string;
  purity: string;
  unit: string;
  hsnCode: string;
  defaultRatePerGram: number;
  makingChargeType: string;
  makingChargeValue: number;
  wastagePercent: number;
  gstPercent: number;
  currentQty: number;
  currentGrossWeight: number;
  currentStoneWeight: number;
  currentNetWeight: number;
  reorderLevelQty: number;
  locationVault?: string | null;
  rackId?: string | null;
  rackName?: string | null;
  estimatedValuation: number;
  isLowStock: boolean;
  isActive: boolean;
  updatedAt: string;
}

export interface OrnamentPartyDto {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  partyType: string;
  partyCode?: string | null;
  fullName: string;
  companyName?: string | null;
  mobile: string;
  whatsAppPhone?: string | null;
  email?: string | null;
  address?: string | null;
  pinCode?: string | null;
  country?: string | null;
  city?: string | null;
  state?: string | null;
  district?: string | null;
  block?: string | null;
  panchayat?: string | null;
  cityOrVillage?: string | null;
  houseStreet?: string | null;
  gstin?: string | null;
  panNumber?: string | null;
  creditLimit: number;
  openingBalance: number;
  openingBalanceType: string;
  currentBalance: number;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OrnamentOrderLinePayload {
  ornamentItemId: string;
  itemName: string;
  huidCode?: string | null;
  metalType: string;
  purity: string;
  qty: number;
  grossWeight: number;
  stoneWeight: number;
  netWeight: number;
  ratePerGram: number;
  makingCharges: number;
  stoneCharges: number;
  discountAmount: number;
  gstPercent: number;
  rackId?: string | null;
}

export interface OrnamentPurchaseOrderDto {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  supplierId: string;
  supplierName: string;
  supplierMobile?: string | null;
  poNumber: string;
  poDate: string;
  supplierInvoiceNo?: string | null;
  status: string;
  totalQty: number;
  totalGrossWeight: number;
  totalStoneWeight: number;
  totalNetWeight: number;
  subTotalAmount: number;
  makingAmount: number;
  discountAmount: number;
  gstAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  paymentMode: string;
  remarks?: string | null;
  createdByName?: string | null;
  createdAt: string;
  items?: any[] | null;
  itemSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentPurchaseReturnDto {
  id: string;
  branchId?: string | null;
  supplierId: string;
  supplierName: string;
  purchaseOrderId?: string | null;
  poNumber?: string | null;
  prNumber: string;
  returnDate: string;
  reason?: string | null;
  status: string;
  totalQty: number;
  totalGrossWeight: number;
  totalNetWeight: number;
  subTotalAmount: number;
  gstAmount: number;
  grandTotal: number;
  settlementMode: string;
  remarks?: string | null;
  createdAt: string;
  items?: any[] | null;
  itemSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentSalesOrderDto {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  customerId: string;
  customerName: string;
  customerMobile?: string | null;
  customerAddress?: string | null;
  customerGstin?: string | null;
  soNumber: string;
  invoiceNumber: string;
  orderDate: string;
  orderType: string;
  status: string;
  totalQty: number;
  totalGrossWeight: number;
  totalStoneWeight: number;
  totalNetWeight: number;
  subTotalAmount: number;
  makingAmount: number;
  discountAmount: number;
  oldGoldExchangeWeight: number;
  oldGoldExchangeAmount: number;
  gstAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  paymentMode: string;
  transactionRef?: string | null;
  salesPersonName?: string | null;
  remarks?: string | null;
  createdAt: string;
  items?: any[] | null;
  itemSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentSaleReturnDto {
  id: string;
  branchId?: string | null;
  customerId: string;
  customerName: string;
  salesOrderId?: string | null;
  invoiceNumber?: string | null;
  srNumber: string;
  returnDate: string;
  reason?: string | null;
  status: string;
  totalQty: number;
  totalGrossWeight: number;
  totalNetWeight: number;
  subTotalAmount: number;
  gstAmount: number;
  grandTotal: number;
  refundAmount: number;
  refundMode: string;
  remarks?: string | null;
  createdAt: string;
  items?: any[] | null;
  itemSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentStockMovementDto {
  id: string;
  branchId?: string | null;
  ornamentItemId: string;
  itemName: string;
  itemCode: string;
  metalType: string;
  purity: string;
  movementType: string;
  referenceType: string;
  referenceNumber: string;
  qtyChange: number;
  grossWeightChange: number;
  netWeightChange: number;
  balanceQty: number;
  balanceNetWeight: number;
  ratePerGram: number;
  notes?: string | null;
  createdByName?: string | null;
  movementDate: string;
  referenceId?: string | null;
  partyName?: string | null;
  linkedReferenceNumber?: string | null;
  lineTotalAmount?: number;
  locationVault?: string | null;
}

export interface BulkOrnamentStockAdjustmentLineDto {
  ornamentItemId: string;
  qtyChange: number;
  grossWeightChange: number;
  netWeightChange: number;
  stoneWeightChange?: number;
  notes?: string | null;
}

export interface BulkOrnamentStockAdjustmentDto {
  entries: BulkOrnamentStockAdjustmentLineDto[];
  batchNotes?: string | null;
  branchId?: string | null;
}

export interface OrnamentOldGoldExchangeRowDto {
  salesOrderId: string;
  invoiceNumber: string;
  soNumber: string;
  orderDate: string;
  customerId: string;
  customerName: string;
  customerMobile?: string | null;
  oldGoldWeightGrams: number;
  oldGoldAmount: number;
  billGrandTotal: number;
  salesPersonName?: string | null;
  remarks?: string | null;
}

export interface OrnamentOldGoldSummaryPagedDto {
  items: OrnamentOldGoldExchangeRowDto[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalOldGoldWeightGrams: number;
  totalOldGoldAmount: number;
}

export interface OrnamentPartyLedgerEntryDto {
  id: string;
  branchId?: string | null;
  partyId: string;
  partyName: string;
  partyType: string;
  partyMobile?: string | null;
  entryType: string;
  voucherNumber: string;
  referenceId?: string | null;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
  paymentMode: string;
  transactionRef?: string | null;
  narration?: string | null;
  entryDate: string;
  createdByName?: string | null;
  itemSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentPaymentHistoryRowDto extends OrnamentPartyLedgerEntryDto {
  isReversed: boolean;
  reversedByVoucher?: string | null;
  canReverse: boolean;
}

export interface OrnamentPartyBillStatusDto {
  id: string;
  billType: string;
  billNumber: string;
  billDate: string;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  status: string;
  totalQty: number;
  totalNetWeight: number;
  itemSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentPartyStatementSummaryDto {
  party: OrnamentPartyDto;
  totalSalesBilled: number;
  totalPurchaseBilled: number;
  totalPaidOrReceived: number;
  totalAdjustments: number;
  netOutstanding: number;
  bills: OrnamentPartyBillStatusDto[];
  entries: OrnamentPartyLedgerEntryDto[];
}

export interface OrnamentUpiSettingsDto {
  upiId?: string | null;
  merchantName: string;
  merchantCode?: string | null;
  upiQrEnabled: boolean;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankAccountHolderName?: string | null;
  bankAccountType?: string | null;
  bankBranch?: string | null;
  branchName?: string | null;
}

export interface OrnamentPagedResultDto<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
}

export interface OrnamentPaymentHistoryPagedDto extends OrnamentPagedResultDto<OrnamentPaymentHistoryRowDto> {
  totalCustomerIn: number;
  customerInCount: number;
  totalSupplierOut: number;
  supplierOutCount: number;
  totalAdjustments: number;
  reversedCount: number;
}

export interface OrnamentPhoneCheckDto {
  mobileTaken: boolean;
  mobileTakenBy?: string | null;
  whatsappTaken: boolean;
  whatsappTakenBy?: string | null;
}

export interface OrnamentItemDuplicateCheckDto {
  nameExists: boolean;
  nameConflictInfo?: string | null;
  differentPurityExists: boolean;
  differentPurityInfo?: string | null;
  codeExists: boolean;
  codeConflictInfo?: string | null;
  huidExists: boolean;
  huidConflictInfo?: string | null;
}

export interface OrnamentPurityWeightSummaryDto {
  metalType: string;
  purity: string;
  itemCount: number;
  totalQty: number;
  totalNetWeightGrams: number;
  totalValuation: number;
}

export interface OrnamentStockAnalyticsItemDto {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  categoryName?: string | null;
  itemCode: string;
  huidCode?: string | null;
  barcode?: string | null;
  itemName: string;
  metalType: string;
  purity: string;
  unit: string;
  hsnCode: string;
  ratePerGram: number;
  makingChargeType: string;
  makingChargeValue: number;
  gstPercent: number;
  locationVault?: string | null;
  currentQty: number;
  currentGrossWeight: number;
  currentStoneWeight: number;
  currentNetWeight: number;
  reorderLevelQty: number;
  estimatedValuation: number;
  stockStatus: 'OutOfStock' | 'LowStock' | 'Healthy';
  purchasedQty: number;
  purchasedNetWeight: number;
  soldOutQty: number;
  soldOutNetWeight: number;
  purchaseReturnedQty: number;
  purchaseReturnedNetWeight: number;
  saleReturnedQty: number;
  saleReturnedNetWeight: number;
  lastMovementType?: string | null;
  lastReferenceNumber?: string | null;
  lastMovementDate?: string | null;
  openingQty?: number;
  openingNetWeight?: number;
  periodClosingQty?: number;
  periodClosingNetWeight?: number;
  adjustmentsNetQty?: number;
  adjustmentsNetWeight?: number;
  lastSoldDate?: string | null;
  unsoldDays?: number | null;
  isMissingHuid?: boolean;
}

export interface OrnamentStockRegisterPagedDto {
  items: OrnamentStockAnalyticsItemDto[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalSkus: number;
  totalInStockQty: number;
  totalNetWeightGrams: number;
  totalValuation: number;
  outOfStockCount: number;
  lowStockCount: number;
  healthyStockCount: number;
  totalPurchasedQty: number;
  totalPurchasedNetWeight: number;
  totalSoldOutQty: number;
  totalSoldOutNetWeight: number;
  totalPurchaseReturnedQty: number;
  totalSaleReturnedQty: number;
  slowMovingCount?: number;
  missingHuidCount?: number;
  hasPeriodRange?: boolean;
  purityBreakdown?: OrnamentPurityWeightSummaryDto[] | null;
  rackBreakdown?: OrnamentRackStockSummaryDto[] | null;
  availableCategories?: string[] | null;
  availablePurities?: string[] | null;
  availableVaults?: string[] | null;
}

export interface OrnamentRackStockSummaryDto {
  rackLabel: string;
  itemCount: number;
  totalQty: number;
  totalNetWeightGrams: number;
  totalValuation: number;
}

export interface OrnamentDailyStockSummaryDto {
  dateIst: string;
  dateLabel: string;
  poBillsCount: number;
  poQty: number;
  poNetWeight: number;
  soBillsCount: number;
  soQty: number;
  soNetWeight: number;
  prCount: number;
  prQty: number;
  prNetWeight: number;
  srCount: number;
  srQty: number;
  srNetWeight: number;
  netQtyDelta: number;
  netWeightDelta: number;
  itemsSummary?: string | null;
  itemsTooltip?: string | null;
}

export interface OrnamentStockVoucherLineDto {
  movementId: string;
  ornamentItemId: string;
  itemName: string;
  itemCode: string;
  metalType: string;
  purity: string;
  qtyChange: number;
  grossWeightChange: number;
  netWeightChange: number;
  ratePerGram: number;
  lineTotalAmount: number;
  balanceQty: number;
  balanceNetWeight: number;
  notes?: string | null;
  locationVault?: string | null;
}

export interface OrnamentStockVoucherSummaryDto {
  voucherKey: string;
  direction: 'IN' | 'OUT' | string;
  movementType: string;
  referenceType: string;
  referenceId?: string | null;
  referenceNumber: string;
  linkedReferenceNumber?: string | null;
  partyName?: string | null;
  movementDate: string;
  itemsCount: number;
  totalQtyDelta: number;
  totalGrossWeightDelta: number;
  totalNetWeightDelta: number;
  totalBillAmount: number;
  createdByName?: string | null;
  itemsPreview: string;
  lines: OrnamentStockVoucherLineDto[];
}

export interface OrnamentItemStockTraceDto {
  ornamentItemId: string;
  itemName: string;
  itemCode: string;
  metalType: string;
  purity: string;
  unit: string;
  currentQty: number;
  currentNetWeight: number;
  totalInQty: number;
  totalInNetWeight: number;
  totalOutQty: number;
  totalOutNetWeight: number;
  inMovements: OrnamentStockMovementDto[];
  outMovements: OrnamentStockMovementDto[];
  allMovements: OrnamentStockMovementDto[];
}

export interface OrnamentReturnableBillOptionDto {
  id: string;
  billNumber: string;
  secondaryNumber?: string | null;
  billDate: string;
  originalQty: number;
  originalNetWeight: number;
  alreadyReturnedQty: number;
  alreadyReturnedNetWeight: number;
  remainingQty: number;
  remainingNetWeight: number;
  grandTotal: number;
  isFullyReturned: boolean;
}

export interface OrnamentReturnableLineDto {
  ornamentItemId: string;
  itemName: string;
  metalType: string;
  purity: string;
  originalQty: number;
  alreadyReturnedQty: number;
  remainingQty: number;
  maxAllowedQty: number;
  originalGrossWeight: number;
  originalStoneWeight: number;
  originalNetWeight: number;
  remainingNetWeight: number;
  maxAllowedNetWeight: number;
  ratePerGram: number;
  originalMakingCharges: number;
  gstPercent: number;
  vaultCurrentQty?: number | null;
  vaultCurrentNetWeight?: number | null;
}

export interface OrnamentRateHistoryPointDto {
  id: string;
  metalType: string;
  purity: string;
  ratePerGram: number;
  previousRatePerGram: number;
  changeAmount: number;
  changePercent: number;
  effectiveDate: string;
  updatedByName?: string | null;
  isActive: boolean;
}

export interface OrnamentDashboardDto {
  todaySalesAmount: number;
  periodSalesAmount: number;
  periodSalesCount: number;
  periodSalesNetWeightGrams: number;
  todayPurchaseAmount: number;
  periodPurchaseAmount: number;
  periodPurchaseCount: number;
  periodPurchaseNetWeightGrams: number;
  periodSaleReturnAmount: number;
  periodPurchaseReturnAmount: number;
  totalVaultValuation: number;
  totalVaultQty: number;
  totalVaultGrossWeightGrams: number;
  totalVaultNetWeightGrams: number;
  totalCustomerReceivable: number;
  totalSupplierPayable: number;
  totalCustomersCount: number;
  totalSuppliersCount: number;
  lowStockItemsCount: number;
  liveMetalRates: OrnamentMetalRateDto[];
  trendSeries: {
    label: string;
    salesAmount: number;
    purchaseAmount: number;
    netWeightSoldGrams: number;
    netWeightPurchasedGrams: number;
  }[];
  metalBreakdown: {
    metalLabel: string;
    itemCount: number;
    totalQty: number;
    totalNetWeightGrams: number;
    estimatedValue: number;
  }[];
  lowStockItems: OrnamentItemDto[];
  topCustomerReceivables: OrnamentPartyDto[];
  topSupplierPayables: OrnamentPartyDto[];
  recentTransactions: {
    id: string;
    voucherType: string;
    voucherNumber: string;
    partyName: string;
    netWeightGrams: number;
    amount: number;
    status: string;
    paymentMode: string;
    timestamp: string;
    itemSummary?: string | null;
    itemsTooltip?: string | null;
  }[];
  rateHistory?: OrnamentRateHistoryPointDto[] | null;
}

@Injectable({ providedIn: 'root' })
export class OrnamentsService {
  private http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  private buildParams(filters: Record<string, any>): HttpParams {
    let params = new HttpParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') {
        params = params.set(k, String(v));
      }
    });
    return params;
  }

  // Dashboard
  getDashboardSummary(filters: { branchId?: string | null; fromDate?: string | null; toDate?: string | null; days?: number; lowStockBelowQty?: number } = {}): Observable<OrnamentDashboardDto> {
    return this.http.get<OrnamentDashboardDto>(`${this.baseUrl}/ornaments-dashboard/summary`, {
      params: this.buildParams(filters)
    });
  }

  // Masters: Rates, Categories, Items
  getRates(branchId?: string | null, includeHistory = false): Observable<OrnamentMetalRateDto[]> {
    return this.http.get<OrnamentMetalRateDto[]>(`${this.baseUrl}/ornaments-masters/rates`, {
      params: this.buildParams({ branchId, includeHistory })
    });
  }
  getRatesPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentMetalRateDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentMetalRateDto>>(`${this.baseUrl}/ornaments-masters/rates/paged`, {
      params: this.buildParams(filters)
    });
  }
  saveRate(payload: { metalType: string; purity: string; ratePerGram: number; effectiveDate?: string | null; branchId?: string | null }): Observable<OrnamentMetalRateDto> {
    return this.http.post<OrnamentMetalRateDto>(`${this.baseUrl}/ornaments-masters/rates`, payload);
  }
  getMarketReference(forceRefresh = false): Observable<OrnamentMarketReferenceResponseDto> {
    return this.http.get<OrnamentMarketReferenceResponseDto>(`${this.baseUrl}/ornaments-masters/market-reference`, {
      params: this.buildParams({ forceRefresh })
    });
  }
  deleteRate(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/ornaments-masters/rates/${id}`);
  }

  getCategories(branchId?: string | null): Observable<OrnamentCategoryDto[]> {
    return this.http.get<OrnamentCategoryDto[]>(`${this.baseUrl}/ornaments-masters/categories`, {
      params: this.buildParams({ branchId })
    });
  }
  createCategory(payload: any): Observable<OrnamentCategoryDto> {
    return this.http.post<OrnamentCategoryDto>(`${this.baseUrl}/ornaments-masters/categories`, payload);
  }
  updateCategory(id: string, payload: any): Observable<OrnamentCategoryDto> {
    return this.http.put<OrnamentCategoryDto>(`${this.baseUrl}/ornaments-masters/categories/${id}`, payload);
  }
  deleteCategory(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/ornaments-masters/categories/${id}`);
  }

  getRacks(branchId?: string | null): Observable<OrnamentRackDto[]> {
    return this.http.get<OrnamentRackDto[]>(`${this.baseUrl}/ornaments-masters/racks`, {
      params: this.buildParams({ branchId })
    });
  }
  createRack(payload: any): Observable<OrnamentRackDto> {
    return this.http.post<OrnamentRackDto>(`${this.baseUrl}/ornaments-masters/racks`, payload);
  }
  updateRack(id: string, payload: any): Observable<OrnamentRackDto> {
    return this.http.put<OrnamentRackDto>(`${this.baseUrl}/ornaments-masters/racks/${id}`, payload);
  }
  deleteRack(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/ornaments-masters/racks/${id}`);
  }

  getItems(filters: { branchId?: string | null; categoryId?: string | null; metalType?: string | null; search?: string | null; lowStockOnly?: boolean } = {}): Observable<OrnamentItemDto[]> {
    return this.http.get<OrnamentItemDto[]>(`${this.baseUrl}/ornaments-masters/items`, {
      params: this.buildParams(filters)
    });
  }
  getItemsPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentItemDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentItemDto>>(`${this.baseUrl}/ornaments-masters/items/paged`, {
      params: this.buildParams(filters)
    });
  }
  checkItemDuplicate(params: {
    itemName?: string | null;
    metalType?: string | null;
    purity?: string | null;
    itemCode?: string | null;
    huidCode?: string | null;
    branchId?: string | null;
    excludeId?: string | null;
  }): Observable<OrnamentItemDuplicateCheckDto> {
    return this.http.get<OrnamentItemDuplicateCheckDto>(`${this.baseUrl}/ornaments-masters/items/check-duplicate`, {
      params: this.buildParams(params),
      headers: { 'X-Skip-Loader': 'true' }
    });
  }
  createItem(payload: any): Observable<OrnamentItemDto> {
    return this.http.post<OrnamentItemDto>(`${this.baseUrl}/ornaments-masters/items`, payload);
  }
  updateItem(id: string, payload: any): Observable<OrnamentItemDto> {
    return this.http.put<OrnamentItemDto>(`${this.baseUrl}/ornaments-masters/items/${id}`, payload);
  }
  deleteItem(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/ornaments-masters/items/${id}`);
  }

  // Parties (Customers & Suppliers)
  getParties(filters: { branchId?: string | null; partyType?: string | null; search?: string | null } = {}): Observable<OrnamentPartyDto[]> {
    return this.http.get<OrnamentPartyDto[]>(`${this.baseUrl}/ornaments-parties`, {
      params: this.buildParams(filters)
    });
  }
  getPartiesPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentPartyDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentPartyDto>>(`${this.baseUrl}/ornaments-parties/paged`, {
      params: this.buildParams(filters)
    });
  }
  checkPartyPhone(mobile?: string | null, whatsapp?: string | null, excludeId?: string | null): Observable<OrnamentPhoneCheckDto> {
    return this.http.get<OrnamentPhoneCheckDto>(`${this.baseUrl}/ornaments-parties/check-phone`, {
      params: this.buildParams({ mobile, whatsapp, excludeId }),
      headers: { 'X-Skip-Loader': 'true' }
    });
  }
  createParty(payload: any): Observable<OrnamentPartyDto> {
    return this.http.post<OrnamentPartyDto>(`${this.baseUrl}/ornaments-parties`, payload);
  }
  updateParty(id: string, payload: any): Observable<OrnamentPartyDto> {
    return this.http.put<OrnamentPartyDto>(`${this.baseUrl}/ornaments-parties/${id}`, payload);
  }
  deleteParty(id: string): Observable<any> {
    return this.http.delete(`${this.baseUrl}/ornaments-parties/${id}`);
  }

  // Purchase Orders & Purchase Returns
  getPurchaseOrders(filters: Record<string, any> = {}): Observable<OrnamentPurchaseOrderDto[]> {
    return this.http.get<OrnamentPurchaseOrderDto[]>(`${this.baseUrl}/ornaments-purchase/orders`, {
      params: this.buildParams(filters)
    });
  }
  getPurchaseOrdersPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentPurchaseOrderDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentPurchaseOrderDto>>(`${this.baseUrl}/ornaments-purchase/orders/paged`, {
      params: this.buildParams(filters)
    });
  }
  getPurchaseOrderById(id: string, skipLoader = false): Observable<OrnamentPurchaseOrderDto> {
    return this.http.get<OrnamentPurchaseOrderDto>(`${this.baseUrl}/ornaments-purchase/orders/${id}`, {
      headers: skipLoader ? { 'X-Skip-Loader': 'true' } : undefined
    });
  }
  createPurchaseOrder(payload: any): Observable<OrnamentPurchaseOrderDto> {
    return this.http.post<OrnamentPurchaseOrderDto>(`${this.baseUrl}/ornaments-purchase/orders`, payload);
  }
  receivePurchaseOrder(id: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/ornaments-purchase/orders/${id}/receive`, {});
  }
  cancelPurchaseOrder(id: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/ornaments-purchase/orders/${id}/cancel`, {});
  }
  getPurchaseReturns(filters: Record<string, any> = {}): Observable<OrnamentPurchaseReturnDto[]> {
    return this.http.get<OrnamentPurchaseReturnDto[]>(`${this.baseUrl}/ornaments-purchase/returns`, {
      params: this.buildParams(filters)
    });
  }
  getPurchaseReturnsPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentPurchaseReturnDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentPurchaseReturnDto>>(`${this.baseUrl}/ornaments-purchase/returns/paged`, {
      params: this.buildParams(filters)
    });
  }
  getPurchaseReturnById(id: string, skipLoader = false): Observable<OrnamentPurchaseReturnDto> {
    return this.http.get<OrnamentPurchaseReturnDto>(`${this.baseUrl}/ornaments-purchase/returns/${id}`, {
      headers: skipLoader ? { 'X-Skip-Loader': 'true' } : undefined
    });
  }
  createPurchaseReturn(payload: any): Observable<OrnamentPurchaseReturnDto> {
    return this.http.post<OrnamentPurchaseReturnDto>(`${this.baseUrl}/ornaments-purchase/returns`, payload);
  }
  getSupplierReturnablePos(supplierId: string, branchId?: string | null): Observable<OrnamentReturnableBillOptionDto[]> {
    return this.http.get<OrnamentReturnableBillOptionDto[]>(
      `${this.baseUrl}/ornaments-purchase/suppliers/${supplierId}/returnable-pos`,
      { params: this.buildParams({ branchId }) }
    );
  }
  getPurchaseOrderReturnableItems(id: string): Observable<OrnamentReturnableLineDto[]> {
    return this.http.get<OrnamentReturnableLineDto[]>(
      `${this.baseUrl}/ornaments-purchase/orders/${id}/returnable-items`
    );
  }

  // Sales Orders & Sale Returns
  getSalesOrders(filters: Record<string, any> = {}): Observable<OrnamentSalesOrderDto[]> {
    return this.http.get<OrnamentSalesOrderDto[]>(`${this.baseUrl}/ornaments-sales/orders`, {
      params: this.buildParams(filters)
    });
  }
  getSalesOrdersPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentSalesOrderDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentSalesOrderDto>>(`${this.baseUrl}/ornaments-sales/orders/paged`, {
      params: this.buildParams(filters)
    });
  }
  getSalesOrderById(id: string, skipLoader = false): Observable<OrnamentSalesOrderDto> {
    return this.http.get<OrnamentSalesOrderDto>(`${this.baseUrl}/ornaments-sales/orders/${id}`, {
      headers: skipLoader ? { 'X-Skip-Loader': 'true' } : undefined
    });
  }
  createSalesOrder(payload: any): Observable<OrnamentSalesOrderDto> {
    return this.http.post<OrnamentSalesOrderDto>(`${this.baseUrl}/ornaments-sales/orders`, payload);
  }
  cancelSalesOrder(id: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/ornaments-sales/orders/${id}/cancel`, {});
  }
  getSaleReturns(filters: Record<string, any> = {}): Observable<OrnamentSaleReturnDto[]> {
    return this.http.get<OrnamentSaleReturnDto[]>(`${this.baseUrl}/ornaments-sales/returns`, {
      params: this.buildParams(filters)
    });
  }
  getSaleReturnsPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentSaleReturnDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentSaleReturnDto>>(`${this.baseUrl}/ornaments-sales/returns/paged`, {
      params: this.buildParams(filters)
    });
  }
  getSaleReturnById(id: string, skipLoader = false): Observable<OrnamentSaleReturnDto> {
    return this.http.get<OrnamentSaleReturnDto>(`${this.baseUrl}/ornaments-sales/returns/${id}`, {
      headers: skipLoader ? { 'X-Skip-Loader': 'true' } : undefined
    });
  }
  createSaleReturn(payload: any): Observable<OrnamentSaleReturnDto> {
    return this.http.post<OrnamentSaleReturnDto>(`${this.baseUrl}/ornaments-sales/returns`, payload);
  }
  getCustomerReturnableInvoices(customerId: string, branchId?: string | null): Observable<OrnamentReturnableBillOptionDto[]> {
    return this.http.get<OrnamentReturnableBillOptionDto[]>(
      `${this.baseUrl}/ornaments-sales/customers/${customerId}/returnable-invoices`,
      { params: this.buildParams({ branchId }) }
    );
  }
  getSalesOrderReturnableItems(id: string): Observable<OrnamentReturnableLineDto[]> {
    return this.http.get<OrnamentReturnableLineDto[]>(
      `${this.baseUrl}/ornaments-sales/orders/${id}/returnable-items`
    );
  }

  // Stock Movements & Audit Adjustments
  getStockMovements(filters: Record<string, any> = {}): Observable<OrnamentStockMovementDto[]> {
    return this.http.get<OrnamentStockMovementDto[]>(`${this.baseUrl}/ornaments-stock/movements`, {
      params: this.buildParams(filters)
    });
  }
  getStockMovementsPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentStockMovementDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentStockMovementDto>>(`${this.baseUrl}/ornaments-stock/movements/paged`, {
      params: this.buildParams(filters)
    });
  }
  getStockAnalyticsPaged(filters: Record<string, any> = {}): Observable<OrnamentStockRegisterPagedDto> {
    return this.http.get<OrnamentStockRegisterPagedDto>(`${this.baseUrl}/ornaments-stock/analytics/paged`, {
      params: this.buildParams(filters)
    });
  }
  getDailyStockSummaryPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentDailyStockSummaryDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentDailyStockSummaryDto>>(`${this.baseUrl}/ornaments-stock/daily-summary/paged`, {
      params: this.buildParams(filters)
    });
  }
  getStockVouchersPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentStockVoucherSummaryDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentStockVoucherSummaryDto>>(`${this.baseUrl}/ornaments-stock/vouchers/paged`, {
      params: this.buildParams(filters)
    });
  }
  getItemStockTrace(itemId: string, filters: { branchId?: string | null; fromDate?: string | null; toDate?: string | null } = {}): Observable<OrnamentItemStockTraceDto> {
    return this.http.get<OrnamentItemStockTraceDto>(`${this.baseUrl}/ornaments-stock/item-trace/${itemId}`, {
      params: this.buildParams(filters),
      headers: { 'X-Skip-Loader': 'true' }
    });
  }
  adjustStock(payload: {
    ornamentItemId: string;
    qtyChange: number;
    grossWeightChange: number;
    stoneWeightChange?: number;
    netWeightChange: number;
    notes?: string | null;
    branchId?: string | null;
  }): Observable<any> {
    return this.http.post(`${this.baseUrl}/ornaments-stock/adjust`, payload);
  }
  bulkAdjustStock(payload: BulkOrnamentStockAdjustmentDto): Observable<any> {
    return this.http.post(`${this.baseUrl}/ornaments-stock/bulk-adjust`, payload);
  }
  getOldGoldExchangePaged(filters: Record<string, any> = {}): Observable<OrnamentOldGoldSummaryPagedDto> {
    return this.http.get<OrnamentOldGoldSummaryPagedDto>(`${this.baseUrl}/ornaments-stock/old-gold/paged`, {
      params: this.buildParams(filters)
    });
  }

  // Party Ledger & Vouchers
  getLedgerEntries(filters: Record<string, any> = {}): Observable<OrnamentPartyLedgerEntryDto[]> {
    return this.http.get<OrnamentPartyLedgerEntryDto[]>(`${this.baseUrl}/ornaments-ledger/entries`, {
      params: this.buildParams(filters)
    });
  }
  getLedgerEntriesPaged(filters: Record<string, any> = {}): Observable<OrnamentPagedResultDto<OrnamentPartyLedgerEntryDto>> {
    return this.http.get<OrnamentPagedResultDto<OrnamentPartyLedgerEntryDto>>(`${this.baseUrl}/ornaments-ledger/entries/paged`, {
      params: this.buildParams(filters)
    });
  }
  getPartySummary(partyId: string, branchId?: string | null): Observable<OrnamentPartyStatementSummaryDto> {
    return this.http.get<OrnamentPartyStatementSummaryDto>(`${this.baseUrl}/ornaments-ledger/party-summary`, {
      params: this.buildParams({ partyId, branchId })
    });
  }
  recordVoucher(payload: any): Observable<OrnamentPartyLedgerEntryDto> {
    return this.http.post<OrnamentPartyLedgerEntryDto>(`${this.baseUrl}/ornaments-ledger/voucher`, payload);
  }
  getPaymentHistory(filters: Record<string, any> = {}): Observable<OrnamentPaymentHistoryRowDto[]> {
    return this.http.get<OrnamentPaymentHistoryRowDto[]>(`${this.baseUrl}/ornaments-ledger/payment-history`, {
      params: this.buildParams(filters)
    });
  }
  getPaymentHistoryPaged(filters: Record<string, any> = {}): Observable<OrnamentPaymentHistoryPagedDto> {
    return this.http.get<OrnamentPaymentHistoryPagedDto>(`${this.baseUrl}/ornaments-ledger/payment-history/paged`, {
      params: this.buildParams(filters)
    });
  }
  reverseVoucher(payload: { voucherLedgerId: string; reason?: string | null; branchId?: string | null }): Observable<OrnamentPartyLedgerEntryDto> {
    return this.http.post<OrnamentPartyLedgerEntryDto>(`${this.baseUrl}/ornaments-ledger/reverse`, payload);
  }
  getUpiSettings(branchId?: string | null): Observable<OrnamentUpiSettingsDto> {
    return this.http.get<OrnamentUpiSettingsDto>(`${this.baseUrl}/ornaments-ledger/upi-settings`, {
      params: this.buildParams({ branchId })
    });
  }
}
