namespace IMSERP.Application.DTOs;

public record OrnamentMetalRateDto(
    Guid Id,
    Guid? BranchId,
    string MetalType,
    string Purity,
    decimal RatePerGram,
    DateTime EffectiveDate,
    string? UpdatedByName,
    bool IsActive,
    DateTime UpdatedAt,
    int LinkedItemsCount = 0,
    List<string>? LinkedItemNames = null
);

public record SaveOrnamentMetalRateDto(
    string MetalType,
    string Purity,
    decimal RatePerGram,
    DateTime? EffectiveDate = null,
    Guid? BranchId = null
);

public record OrnamentMarketReferenceQuoteDto(
    string MetalType,
    string Purity,
    decimal RatePerGram,
    decimal RatePer10Gram,
    decimal RatePerKg
);

public record OrnamentMarketReferenceResponseDto(
    bool Available,
    string Source,
    string Disclaimer,
    DateTime FetchedAtUtc,
    List<OrnamentMarketReferenceQuoteDto> Quotes,
    string? ErrorMessage = null
);

public record OrnamentCategoryDto(
    Guid Id,
    Guid? BranchId,
    string Name,
    string? Code,
    string MetalType,
    string DefaultPurity,
    string DefaultHsnCode,
    decimal DefaultGstPercent,
    string? Description,
    bool IsActive,
    int ItemsCount = 0
);

public record SaveOrnamentCategoryDto(
    string Name,
    string? Code,
    string MetalType,
    string DefaultPurity,
    string DefaultHsnCode = "7113",
    decimal DefaultGstPercent = 3.00m,
    string? Description = null,
    Guid? BranchId = null,
    bool IsActive = true
);

public record OrnamentRackDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    string? RackCode,
    string Name,
    string RackType,
    string? Description,
    bool IsActive,
    int ItemsCount = 0,
    int TotalQty = 0,
    decimal TotalNetWeightGrams = 0m
);

public record SaveOrnamentRackDto(
    string? RackCode,
    string Name,
    string RackType = "Display Counter",
    string? Description = null,
    Guid? BranchId = null,
    bool IsActive = true
);

public record OrnamentItemDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    Guid? CategoryId,
    string? CategoryName,
    string ItemCode,
    string? HuidCode,
    string? Barcode,
    string ItemName,
    string MetalType,
    string Purity,
    string Unit,
    string HsnCode,
    decimal DefaultRatePerGram,
    string MakingChargeType,
    decimal MakingChargeValue,
    decimal WastagePercent,
    decimal GstPercent,
    int CurrentQty,
    decimal CurrentGrossWeight,
    decimal CurrentStoneWeight,
    decimal CurrentNetWeight,
    int ReorderLevelQty,
    string? LocationVault,
    decimal EstimatedValuation,
    bool IsLowStock,
    bool IsActive,
    DateTime UpdatedAt,
    Guid? RackId = null,
    string? RackName = null
);

public record OrnamentItemDuplicateCheckDto(
    bool NameExists,
    string? NameConflictInfo,
    bool DifferentPurityExists,
    string? DifferentPurityInfo,
    bool CodeExists,
    string? CodeConflictInfo,
    bool HuidExists,
    string? HuidConflictInfo
);

public record SaveOrnamentItemDto(
    Guid? CategoryId,
    string ItemCode,
    string? HuidCode,
    string? Barcode,
    string ItemName,
    string MetalType,
    string Purity,
    string Unit = "Pcs",
    string HsnCode = "7113",
    decimal DefaultRatePerGram = 0m,
    string MakingChargeType = "PerGram",
    decimal MakingChargeValue = 0m,
    decimal WastagePercent = 0m,
    decimal GstPercent = 3.00m,
    int OpeningQty = 0,
    decimal OpeningGrossWeight = 0m,
    decimal OpeningStoneWeight = 0m,
    decimal OpeningNetWeight = 0m,
    int ReorderLevelQty = 2,
    string? LocationVault = null,
    Guid? BranchId = null,
    bool IsActive = true,
    Guid? RackId = null
);

public record OrnamentPartyDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    string PartyType,
    string? PartyCode,
    string FullName,
    string? CompanyName,
    string Mobile,
    string? WhatsAppPhone,
    string? Email,
    string? Address,
    string? City,
    string? State,
    string? Gstin,
    string? PanNumber,
    decimal CreditLimit,
    decimal OpeningBalance,
    string OpeningBalanceType,
    decimal CurrentBalance,
    string? Notes,
    bool IsActive,
    DateTime CreatedAt,
    string? PinCode = null,
    string? Country = null,
    string? District = null,
    string? Block = null,
    string? Panchayat = null,
    string? CityOrVillage = null,
    string? HouseStreet = null
);

public record SaveOrnamentPartyDto(
    string PartyType,
    string? PartyCode,
    string FullName,
    string? CompanyName,
    string Mobile,
    string? WhatsAppPhone = null,
    string? Email = null,
    string? Address = null,
    string? City = null,
    string? State = null,
    string? Gstin = null,
    string? PanNumber = null,
    decimal CreditLimit = 0m,
    decimal OpeningBalance = 0m,
    string OpeningBalanceType = "Dr",
    string? Notes = null,
    Guid? BranchId = null,
    bool IsActive = true,
    string? PinCode = null,
    string? Country = null,
    string? District = null,
    string? Block = null,
    string? Panchayat = null,
    string? CityOrVillage = null,
    string? HouseStreet = null
);

public record OrnamentOrderLineDto(
    Guid OrnamentItemId,
    string ItemName,
    string? HuidCode,
    string MetalType,
    string Purity,
    int Qty,
    decimal GrossWeight,
    decimal StoneWeight,
    decimal NetWeight,
    decimal RatePerGram,
    decimal MakingCharges,
    decimal StoneCharges = 0m,
    decimal DiscountAmount = 0m,
    decimal GstPercent = 3.00m,
    Guid? RackId = null
);

public record CreateOrnamentPurchaseOrderDto(
    Guid SupplierId,
    DateTime? PoDate,
    string? SupplierInvoiceNo,
    string Status, // Ordered or Received
    decimal DiscountAmount,
    decimal PaidAmount,
    string PaymentMode,
    string? Remarks,
    Guid? BranchId,
    List<OrnamentOrderLineDto> Items
);

public record OrnamentPurchaseOrderItemViewDto(
    Guid Id,
    Guid OrnamentItemId,
    string ItemName,
    string MetalType,
    string Purity,
    int Qty,
    decimal GrossWeight,
    decimal StoneWeight,
    decimal NetWeight,
    decimal RatePerGram,
    decimal MakingCharges,
    decimal StoneCharges,
    decimal TaxableAmount,
    decimal GstPercent,
    decimal GstAmount,
    decimal LineTotal,
    string? LocationVault = null
);

public record OrnamentPurchaseOrderDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    Guid SupplierId,
    string SupplierName,
    string? SupplierMobile,
    string PoNumber,
    DateTime PoDate,
    string? SupplierInvoiceNo,
    string Status,
    int TotalQty,
    decimal TotalGrossWeight,
    decimal TotalStoneWeight,
    decimal TotalNetWeight,
    decimal SubTotalAmount,
    decimal MakingAmount,
    decimal DiscountAmount,
    decimal GstAmount,
    decimal GrandTotal,
    decimal PaidAmount,
    decimal BalanceAmount,
    string PaymentMode,
    string? Remarks,
    string? CreatedByName,
    DateTime CreatedAt,
    List<OrnamentPurchaseOrderItemViewDto>? Items = null,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record CreateOrnamentPurchaseReturnDto(
    Guid SupplierId,
    Guid? PurchaseOrderId,
    DateTime? ReturnDate,
    string? Reason,
    string SettlementMode,
    string? Remarks,
    Guid? BranchId,
    List<OrnamentOrderLineDto> Items
);

public record OrnamentPurchaseReturnDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    Guid SupplierId,
    string SupplierName,
    Guid? PurchaseOrderId,
    string? PoNumber,
    string PrNumber,
    DateTime ReturnDate,
    string? Reason,
    string Status,
    int TotalQty,
    decimal TotalGrossWeight,
    decimal TotalNetWeight,
    decimal SubTotalAmount,
    decimal GstAmount,
    decimal GrandTotal,
    string SettlementMode,
    string? Remarks,
    string? CreatedByName,
    DateTime CreatedAt,
    List<OrnamentPurchaseOrderItemViewDto>? Items = null,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record CreateOrnamentSalesOrderDto(
    Guid CustomerId,
    DateTime? OrderDate,
    string OrderType, // TaxInvoice or Estimate
    decimal DiscountAmount,
    decimal OldGoldExchangeWeight,
    decimal OldGoldExchangeAmount,
    decimal PaidAmount,
    string PaymentMode,
    string? TransactionRef,
    string? SalesPersonName,
    string? Remarks,
    Guid? BranchId,
    List<OrnamentOrderLineDto> Items,
    Guid? SourceEstimateId = null
);

public record OrnamentSalesOrderItemViewDto(
    Guid Id,
    Guid OrnamentItemId,
    string ItemName,
    string? HuidCode,
    string MetalType,
    string Purity,
    int Qty,
    decimal GrossWeight,
    decimal StoneWeight,
    decimal NetWeight,
    decimal RatePerGram,
    decimal MakingCharges,
    decimal StoneCharges,
    decimal DiscountAmount,
    decimal TaxableAmount,
    decimal GstPercent,
    decimal GstAmount,
    decimal LineTotal,
    string? LocationVault = null
);

public record OrnamentSalesOrderDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    Guid CustomerId,
    string CustomerName,
    string? CustomerMobile,
    string? CustomerAddress,
    string? CustomerGstin,
    string SoNumber,
    string InvoiceNumber,
    DateTime OrderDate,
    string OrderType,
    string Status,
    int TotalQty,
    decimal TotalGrossWeight,
    decimal TotalStoneWeight,
    decimal TotalNetWeight,
    decimal SubTotalAmount,
    decimal MakingAmount,
    decimal DiscountAmount,
    decimal OldGoldExchangeWeight,
    decimal OldGoldExchangeAmount,
    decimal GstAmount,
    decimal GrandTotal,
    decimal PaidAmount,
    decimal BalanceAmount,
    string PaymentMode,
    string? TransactionRef,
    string? SalesPersonName,
    string? Remarks,
    DateTime CreatedAt,
    List<OrnamentSalesOrderItemViewDto>? Items = null,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record CreateOrnamentSaleReturnDto(
    Guid CustomerId,
    Guid? SalesOrderId,
    DateTime? ReturnDate,
    string? Reason,
    decimal RefundAmount,
    string RefundMode,
    string? Remarks,
    Guid? BranchId,
    List<OrnamentOrderLineDto> Items
);

public record OrnamentSaleReturnDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    Guid CustomerId,
    string CustomerName,
    Guid? SalesOrderId,
    string? InvoiceNumber,
    string SrNumber,
    DateTime ReturnDate,
    string? Reason,
    string Status,
    int TotalQty,
    decimal TotalGrossWeight,
    decimal TotalNetWeight,
    decimal SubTotalAmount,
    decimal GstAmount,
    decimal GrandTotal,
    decimal RefundAmount,
    string RefundMode,
    string? Remarks,
    string? CreatedByName,
    DateTime CreatedAt,
    List<OrnamentSalesOrderItemViewDto>? Items = null,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record OrnamentStockAdjustmentDto(
    Guid OrnamentItemId,
    int QtyChange,
    decimal GrossWeightChange,
    decimal NetWeightChange,
    string? Notes,
    Guid? BranchId = null,
    decimal StoneWeightChange = 0m
);

public record BulkOrnamentStockAdjustmentLineDto(
    Guid OrnamentItemId,
    int QtyChange,
    decimal GrossWeightChange,
    decimal NetWeightChange,
    decimal StoneWeightChange = 0m,
    string? Notes = null
);

public record BulkOrnamentStockAdjustmentDto(
    List<BulkOrnamentStockAdjustmentLineDto> Entries,
    string? BatchNotes = null,
    Guid? BranchId = null
);

public record OrnamentOldGoldExchangeRowDto(
    Guid SalesOrderId,
    string InvoiceNumber,
    string SoNumber,
    DateTime OrderDate,
    Guid CustomerId,
    string CustomerName,
    string? CustomerMobile,
    decimal OldGoldWeightGrams,
    decimal OldGoldAmount,
    decimal BillGrandTotal,
    string? SalesPersonName,
    string? Remarks
);

public record OrnamentOldGoldSummaryPagedDto(
    List<OrnamentOldGoldExchangeRowDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    decimal TotalOldGoldWeightGrams,
    decimal TotalOldGoldAmount
);

public record OrnamentStockMovementDto(
    Guid Id,
    Guid? BranchId,
    Guid OrnamentItemId,
    string ItemName,
    string ItemCode,
    string MetalType,
    string Purity,
    string MovementType,
    string ReferenceType,
    string ReferenceNumber,
    int QtyChange,
    decimal GrossWeightChange,
    decimal NetWeightChange,
    int BalanceQty,
    decimal BalanceNetWeight,
    decimal RatePerGram,
    string? Notes,
    string? CreatedByName,
    DateTime MovementDate,
    Guid? ReferenceId = null,
    string? PartyName = null,
    string? LinkedReferenceNumber = null,
    decimal LineTotalAmount = 0m,
    string? LocationVault = null
);

public record OrnamentPartyLedgerEntryDto(
    Guid Id,
    Guid? BranchId,
    Guid PartyId,
    string PartyName,
    string PartyType,
    string? PartyMobile,
    string EntryType,
    string VoucherNumber,
    Guid? ReferenceId,
    decimal DebitAmount,
    decimal CreditAmount,
    decimal RunningBalance,
    string PaymentMode,
    string? TransactionRef,
    string? Narration,
    DateTime EntryDate,
    string? CreatedByName,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record CreateOrnamentPartyVoucherDto(
    Guid PartyId,
    string VoucherType, // RECEIPT | ADVANCE_RECEIPT | PAYMENT | ADVANCE_PAYMENT | ADJUSTMENT
    decimal Amount,
    string PaymentMode,
    string? TransactionRef,
    string? Narration,
    DateTime? EntryDate,
    Guid? BranchId = null,
    decimal AdjustmentAmount = 0
);

public record ReverseOrnamentVoucherDto(
    Guid VoucherLedgerId,
    string? Reason,
    Guid? BranchId = null
);

public record OrnamentPaymentHistoryRowDto(
    Guid Id,
    Guid? BranchId,
    Guid PartyId,
    string PartyName,
    string PartyType,
    string? PartyMobile,
    string EntryType,
    string VoucherNumber,
    Guid? ReferenceId,
    decimal DebitAmount,
    decimal CreditAmount,
    decimal RunningBalance,
    string PaymentMode,
    string? TransactionRef,
    string? Narration,
    DateTime EntryDate,
    string? CreatedByName,
    bool IsReversed,
    string? ReversedByVoucher,
    bool CanReverse
);

public record OrnamentPartyBillStatusDto(
    Guid Id,
    string BillType, // SO | PO
    string BillNumber,
    DateTime BillDate,
    decimal GrandTotal,
    decimal PaidAmount,
    decimal BalanceAmount,
    string Status, // Settled | Partial | Unpaid
    int TotalQty,
    decimal TotalNetWeight,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record OrnamentPartyStatementSummaryDto(
    OrnamentPartyDto Party,
    decimal TotalSalesBilled,
    decimal TotalPurchaseBilled,
    decimal TotalPaidOrReceived,
    decimal TotalAdjustments,
    decimal NetOutstanding,
    List<OrnamentPartyBillStatusDto> Bills,
    List<OrnamentPartyLedgerEntryDto> Entries
);

public record OrnamentTrendPointDto(
    string Label,
    decimal SalesAmount,
    decimal PurchaseAmount,
    decimal NetWeightSoldGrams,
    decimal NetWeightPurchasedGrams
);

public record OrnamentMetalBreakdownDto(
    string MetalLabel,
    int ItemCount,
    int TotalQty,
    decimal TotalNetWeightGrams,
    decimal EstimatedValue
);

public record OrnamentRecentActivityDto(
    Guid Id,
    string VoucherType, // SO, SR, PO, PR, RECEIPT, PAYMENT
    string VoucherNumber,
    string PartyName,
    decimal NetWeightGrams,
    decimal Amount,
    string Status,
    string PaymentMode,
    DateTime Timestamp,
    string? ItemSummary = null,
    string? ItemsTooltip = null
);

public record OrnamentRateHistoryPointDto(
    Guid Id,
    string MetalType,
    string Purity,
    decimal RatePerGram,
    decimal PreviousRatePerGram,
    decimal ChangeAmount,
    decimal ChangePercent,
    DateTime EffectiveDate,
    string? UpdatedByName,
    bool IsActive
);

public record OrnamentDashboardDto(
    decimal TodaySalesAmount,
    decimal PeriodSalesAmount,
    int PeriodSalesCount,
    decimal PeriodSalesNetWeightGrams,
    decimal TodayPurchaseAmount,
    decimal PeriodPurchaseAmount,
    int PeriodPurchaseCount,
    decimal PeriodPurchaseNetWeightGrams,
    decimal PeriodSaleReturnAmount,
    decimal PeriodPurchaseReturnAmount,
    decimal TotalVaultValuation,
    int TotalVaultQty,
    decimal TotalVaultGrossWeightGrams,
    decimal TotalVaultNetWeightGrams,
    decimal TotalCustomerReceivable,
    decimal TotalSupplierPayable,
    int TotalCustomersCount,
    int TotalSuppliersCount,
    int LowStockItemsCount,
    List<OrnamentMetalRateDto> LiveMetalRates,
    List<OrnamentTrendPointDto> TrendSeries,
    List<OrnamentMetalBreakdownDto> MetalBreakdown,
    List<OrnamentItemDto> LowStockItems,
    List<OrnamentPartyDto> TopCustomerReceivables,
    List<OrnamentPartyDto> TopSupplierPayables,
    List<OrnamentRecentActivityDto> RecentTransactions,
    List<OrnamentRateHistoryPointDto>? RateHistory = null
);

public record OrnamentUpiSettingsDto(
    string? UpiId,
    string MerchantName,
    string? MerchantCode,
    bool UpiQrEnabled,
    string? BankName,
    string? BankAccountNumber,
    string? BankIfscCode,
    string? BankAccountHolderName,
    string? BankAccountType,
    string? BankBranch,
    string? BranchName
);

public record OrnamentPaymentHistoryPagedDto(
    List<OrnamentPaymentHistoryRowDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    decimal TotalCustomerIn,
    int CustomerInCount,
    decimal TotalSupplierOut,
    int SupplierOutCount,
    decimal TotalAdjustments,
    int ReversedCount
);

public record OrnamentPhoneCheckDto(
    bool MobileTaken,
    string? MobileTakenBy,
    bool WhatsappTaken,
    string? WhatsappTakenBy
);

public record OrnamentPurityWeightSummaryDto(
    string MetalType,
    string Purity,
    int ItemCount,
    int TotalQty,
    decimal TotalNetWeightGrams,
    decimal TotalValuation
);

public record OrnamentStockAnalyticsItemDto(
    Guid Id,
    Guid? BranchId,
    string? BranchName,
    string? CategoryName,
    string ItemCode,
    string? HuidCode,
    string? Barcode,
    string ItemName,
    string MetalType,
    string Purity,
    string Unit,
    string HsnCode,
    decimal RatePerGram,
    string MakingChargeType,
    decimal MakingChargeValue,
    decimal GstPercent,
    string? LocationVault,
    int CurrentQty,
    decimal CurrentGrossWeight,
    decimal CurrentStoneWeight,
    decimal CurrentNetWeight,
    int ReorderLevelQty,
    decimal EstimatedValuation,
    string StockStatus, // OutOfStock | LowStock | Healthy
    int PurchasedQty,
    decimal PurchasedNetWeight,
    int SoldOutQty,
    decimal SoldOutNetWeight,
    int PurchaseReturnedQty,
    decimal PurchaseReturnedNetWeight,
    int SaleReturnedQty,
    decimal SaleReturnedNetWeight,
    string? LastMovementType,
    string? LastReferenceNumber,
    DateTime? LastMovementDate,
    int OpeningQty = 0,
    decimal OpeningNetWeight = 0m,
    int PeriodClosingQty = 0,
    decimal PeriodClosingNetWeight = 0m,
    int AdjustmentsNetQty = 0,
    decimal AdjustmentsNetWeight = 0m,
    DateTime? LastSoldDate = null,
    int? UnsoldDays = null,
    bool IsMissingHuid = false
);

public record OrnamentRackStockSummaryDto(
    string RackLabel,
    int ItemCount,
    int TotalQty,
    decimal TotalNetWeightGrams,
    decimal TotalValuation
);

public record OrnamentStockRegisterPagedDto(
    List<OrnamentStockAnalyticsItemDto> Items,
    int TotalCount,
    int PageNumber,
    int PageSize,
    int TotalSkus,
    int TotalInStockQty,
    decimal TotalNetWeightGrams,
    decimal TotalValuation,
    int OutOfStockCount,
    int LowStockCount,
    int HealthyStockCount,
    int TotalPurchasedQty,
    decimal TotalPurchasedNetWeight,
    int TotalSoldOutQty,
    decimal TotalSoldOutNetWeight,
    int TotalPurchaseReturnedQty,
    int TotalSaleReturnedQty,
    int SlowMovingCount = 0,
    int MissingHuidCount = 0,
    bool HasPeriodRange = false,
    List<OrnamentPurityWeightSummaryDto>? PurityBreakdown = null,
    List<string>? AvailableCategories = null,
    List<string>? AvailablePurities = null,
    List<string>? AvailableVaults = null,
    List<OrnamentRackStockSummaryDto>? RackBreakdown = null
);

public record OrnamentDailyStockSummaryDto(
    DateTime DateIst,
    string DateLabel,
    int PoBillsCount,
    int PoQty,
    decimal PoNetWeight,
    int SoBillsCount,
    int SoQty,
    decimal SoNetWeight,
    int PrCount,
    int PrQty,
    decimal PrNetWeight,
    int SrCount,
    int SrQty,
    decimal SrNetWeight,
    int NetQtyDelta,
    decimal NetWeightDelta,
    string? ItemsSummary,
    string? ItemsTooltip
);

public record OrnamentStockVoucherLineDto(
    Guid MovementId,
    Guid OrnamentItemId,
    string ItemName,
    string ItemCode,
    string MetalType,
    string Purity,
    int QtyChange,
    decimal GrossWeightChange,
    decimal NetWeightChange,
    decimal RatePerGram,
    decimal LineTotalAmount,
    int BalanceQty,
    decimal BalanceNetWeight,
    string? Notes,
    string? LocationVault = null
);

public record OrnamentStockVoucherSummaryDto(
    string VoucherKey,
    string Direction, // IN | OUT | MIXED
    string MovementType,
    string ReferenceType,
    Guid? ReferenceId,
    string ReferenceNumber,
    string? LinkedReferenceNumber,
    string? PartyName,
    DateTime MovementDate,
    int ItemsCount,
    int TotalQtyDelta,
    decimal TotalGrossWeightDelta,
    decimal TotalNetWeightDelta,
    decimal TotalBillAmount,
    string? CreatedByName,
    string ItemsPreview,
    List<OrnamentStockVoucherLineDto> Lines
);

public record OrnamentItemStockTraceDto(
    Guid OrnamentItemId,
    string ItemName,
    string ItemCode,
    string MetalType,
    string Purity,
    string Unit,
    int CurrentQty,
    decimal CurrentNetWeight,
    int TotalInQty,
    decimal TotalInNetWeight,
    int TotalOutQty,
    decimal TotalOutNetWeight,
    List<OrnamentStockMovementDto> InMovements,
    List<OrnamentStockMovementDto> OutMovements,
    List<OrnamentStockMovementDto> AllMovements
);

public record OrnamentReturnableBillOptionDto(
    Guid Id,
    string BillNumber,
    string? SecondaryNumber,
    DateTime BillDate,
    int OriginalQty,
    decimal OriginalNetWeight,
    int AlreadyReturnedQty,
    decimal AlreadyReturnedNetWeight,
    int RemainingQty,
    decimal RemainingNetWeight,
    decimal GrandTotal,
    bool IsFullyReturned
);

public record OrnamentReturnableLineDto(
    Guid OrnamentItemId,
    string ItemName,
    string MetalType,
    string Purity,
    int OriginalQty,
    int AlreadyReturnedQty,
    int RemainingQty,
    int MaxAllowedQty,
    decimal OriginalGrossWeight,
    decimal OriginalStoneWeight,
    decimal OriginalNetWeight,
    decimal RemainingNetWeight,
    decimal MaxAllowedNetWeight,
    decimal RatePerGram,
    decimal OriginalMakingCharges,
    decimal GstPercent,
    int VaultCurrentQty,
    decimal VaultCurrentNetWeight
);
