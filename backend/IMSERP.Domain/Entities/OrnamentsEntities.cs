using System.ComponentModel.DataAnnotations.Schema;

namespace IMSERP.Domain.Entities;

[Table("MetalRates", Schema = "orn")]
public class OrnamentMetalRate
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string MetalType { get; set; } = "Gold"; // Gold, Silver, Platinum, Other
    public string Purity { get; set; } = "22K (916)"; // 24K (999), 22K (916), 18K (750), 925 Sterling
    public decimal RatePerGram { get; set; }
    public DateTime EffectiveDate { get; set; } = DateTime.UtcNow;
    public string? UpdatedByName { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

[Table("Categories", Schema = "orn")]
public class OrnamentCategory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Code { get; set; }
    public string MetalType { get; set; } = "Gold";
    public string DefaultPurity { get; set; } = "22K (916)";
    public string DefaultHsnCode { get; set; } = "7113";
    public decimal DefaultGstPercent { get; set; } = 3.00m;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    public ICollection<OrnamentItem> Items { get; set; } = new List<OrnamentItem>();
}

[Table("Racks", Schema = "orn")]
public class OrnamentRack
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string? RackCode { get; set; }
    public string Name { get; set; } = string.Empty;
    public string RackType { get; set; } = "Display Counter"; // Display Counter, Strong Room Safe, Locker, Tray / Box
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    public ICollection<OrnamentItem> Items { get; set; } = new List<OrnamentItem>();
}

[Table("Items", Schema = "orn")]
public class OrnamentItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? CategoryId { get; set; }
    public Guid? RackId { get; set; }
    public string ItemCode { get; set; } = string.Empty;
    public string? HuidCode { get; set; }
    public string? Barcode { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string MetalType { get; set; } = "Gold";
    public string Purity { get; set; } = "22K (916)";
    public string Unit { get; set; } = "Pcs"; // Pcs, Pair, Gram
    public string HsnCode { get; set; } = "7113";
    public decimal DefaultRatePerGram { get; set; }
    public string MakingChargeType { get; set; } = "PerGram"; // PerGram, Percentage, Fixed
    public decimal MakingChargeValue { get; set; }
    public decimal WastagePercent { get; set; }
    public decimal GstPercent { get; set; } = 3.00m;
    public int CurrentQty { get; set; } = 0;
    public decimal CurrentGrossWeight { get; set; } = 0m;
    public decimal CurrentStoneWeight { get; set; } = 0m;
    public decimal CurrentNetWeight { get; set; } = 0m;
    public int ReorderLevelQty { get; set; } = 4;
    public string? LocationVault { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("CategoryId")]
    public OrnamentCategory? Category { get; set; }
    [ForeignKey("RackId")]
    public OrnamentRack? Rack { get; set; }
}

[Table("Parties", Schema = "orn")]
public class OrnamentParty
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string PartyType { get; set; } = "Customer"; // Customer, Supplier, Both
    public string? PartyCode { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? CompanyName { get; set; }
    public string Mobile { get; set; } = string.Empty;
    public string? WhatsAppPhone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? PinCode { get; set; }
    public string? Country { get; set; } = "INDIA";
    public string? State { get; set; }
    public string? District { get; set; }
    public string? Block { get; set; }
    public string? Panchayat { get; set; }
    public string? CityOrVillage { get; set; }
    public string? City { get; set; }
    public string? HouseStreet { get; set; }
    public string? Gstin { get; set; }
    public string? PanNumber { get; set; }
    public decimal CreditLimit { get; set; } = 0m;
    public decimal OpeningBalance { get; set; } = 0m;
    public string OpeningBalanceType { get; set; } = "Dr"; // Dr (Receivable), Cr (Payable)
    /// <summary>
    /// Signed running balance: positive (+) = Dr (Customer owes us), negative (-) = Cr (We owe Supplier).
    /// </summary>
    public decimal CurrentBalance { get; set; } = 0m;
    public string? Notes { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
}

[Table("PurchaseOrders", Schema = "orn")]
public class OrnamentPurchaseOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SupplierId { get; set; }
    public string PoNumber { get; set; } = string.Empty;
    public DateTime PoDate { get; set; } = DateTime.UtcNow;
    public string? SupplierInvoiceNo { get; set; }
    public string Status { get; set; } = "Received"; // Draft, Ordered, Received, Cancelled
    public int TotalQty { get; set; }
    public decimal TotalGrossWeight { get; set; }
    public decimal TotalStoneWeight { get; set; }
    public decimal TotalNetWeight { get; set; }
    public decimal SubTotalAmount { get; set; }
    public decimal MakingAmount { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal GstAmount { get; set; }
    public decimal GrandTotal { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal BalanceAmount { get; set; }
    public string PaymentMode { get; set; } = "Credit";
    public string? Remarks { get; set; }
    public string? CreatedByName { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("SupplierId")]
    public OrnamentParty? Supplier { get; set; }
    public ICollection<OrnamentPurchaseOrderItem> Items { get; set; } = new List<OrnamentPurchaseOrderItem>();
}

[Table("PurchaseOrderItems", Schema = "orn")]
public class OrnamentPurchaseOrderItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid PurchaseOrderId { get; set; }
    public Guid OrnamentItemId { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string MetalType { get; set; } = "Gold";
    public string Purity { get; set; } = "22K (916)";
    public int Qty { get; set; } = 1;
    public decimal GrossWeight { get; set; }
    public decimal StoneWeight { get; set; }
    public decimal NetWeight { get; set; }
    public decimal RatePerGram { get; set; }
    public decimal MakingCharges { get; set; }
    public decimal StoneCharges { get; set; }
    public decimal TaxableAmount { get; set; }
    public decimal GstPercent { get; set; } = 3.00m;
    public decimal GstAmount { get; set; }
    public decimal LineTotal { get; set; }

    [ForeignKey("PurchaseOrderId")]
    public OrnamentPurchaseOrder? PurchaseOrder { get; set; }
    [ForeignKey("OrnamentItemId")]
    public OrnamentItem? OrnamentItem { get; set; }
}

[Table("PurchaseReturns", Schema = "orn")]
public class OrnamentPurchaseReturn
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SupplierId { get; set; }
    public Guid? PurchaseOrderId { get; set; }
    public string PrNumber { get; set; } = string.Empty;
    public DateTime ReturnDate { get; set; } = DateTime.UtcNow;
    public string? Reason { get; set; }
    public string Status { get; set; } = "Confirmed";
    public int TotalQty { get; set; }
    public decimal TotalGrossWeight { get; set; }
    public decimal TotalNetWeight { get; set; }
    public decimal SubTotalAmount { get; set; }
    public decimal GstAmount { get; set; }
    public decimal GrandTotal { get; set; }
    public string SettlementMode { get; set; } = "LedgerCredit";
    public string? Remarks { get; set; }
    public string? CreatedByName { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("SupplierId")]
    public OrnamentParty? Supplier { get; set; }
    [ForeignKey("PurchaseOrderId")]
    public OrnamentPurchaseOrder? PurchaseOrder { get; set; }
    public ICollection<OrnamentPurchaseReturnItem> Items { get; set; } = new List<OrnamentPurchaseReturnItem>();
}

[Table("PurchaseReturnItems", Schema = "orn")]
public class OrnamentPurchaseReturnItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid PurchaseReturnId { get; set; }
    public Guid OrnamentItemId { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string Purity { get; set; } = "22K (916)";
    public int Qty { get; set; } = 1;
    public decimal GrossWeight { get; set; }
    public decimal NetWeight { get; set; }
    public decimal RatePerGram { get; set; }
    public decimal MakingCharges { get; set; }
    public decimal GstPercent { get; set; } = 3.00m;
    public decimal GstAmount { get; set; }
    public decimal LineTotal { get; set; }

    [ForeignKey("PurchaseReturnId")]
    public OrnamentPurchaseReturn? PurchaseReturn { get; set; }
    [ForeignKey("OrnamentItemId")]
    public OrnamentItem? OrnamentItem { get; set; }
}

[Table("SalesOrders", Schema = "orn")]
public class OrnamentSalesOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid CustomerId { get; set; }
    public string SoNumber { get; set; } = string.Empty;
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime OrderDate { get; set; } = DateTime.UtcNow;
    public string OrderType { get; set; } = "TaxInvoice"; // TaxInvoice, Estimate
    public string Status { get; set; } = "Completed"; // Completed, Pending, Cancelled
    public int TotalQty { get; set; }
    public decimal TotalGrossWeight { get; set; }
    public decimal TotalStoneWeight { get; set; }
    public decimal TotalNetWeight { get; set; }
    public decimal SubTotalAmount { get; set; }
    public decimal MakingAmount { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal OldGoldExchangeWeight { get; set; }
    public decimal OldGoldExchangeAmount { get; set; }
    public decimal GstAmount { get; set; }
    public decimal GrandTotal { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal BalanceAmount { get; set; }
    public string PaymentMode { get; set; } = "Cash"; // Cash, UPI, Card, Bank, Credit, Split
    public string? TransactionRef { get; set; }
    public string? SalesPersonName { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("CustomerId")]
    public OrnamentParty? Customer { get; set; }
    public ICollection<OrnamentSalesOrderItem> Items { get; set; } = new List<OrnamentSalesOrderItem>();
}

[Table("SalesOrderItems", Schema = "orn")]
public class OrnamentSalesOrderItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SalesOrderId { get; set; }
    public Guid OrnamentItemId { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string? HuidCode { get; set; }
    public string MetalType { get; set; } = "Gold";
    public string Purity { get; set; } = "22K (916)";
    public int Qty { get; set; } = 1;
    public decimal GrossWeight { get; set; }
    public decimal StoneWeight { get; set; }
    public decimal NetWeight { get; set; }
    public decimal RatePerGram { get; set; }
    public decimal MakingCharges { get; set; }
    public decimal StoneCharges { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxableAmount { get; set; }
    public decimal GstPercent { get; set; } = 3.00m;
    public decimal GstAmount { get; set; }
    public decimal LineTotal { get; set; }

    [ForeignKey("SalesOrderId")]
    public OrnamentSalesOrder? SalesOrder { get; set; }
    [ForeignKey("OrnamentItemId")]
    public OrnamentItem? OrnamentItem { get; set; }
}

[Table("SaleReturns", Schema = "orn")]
public class OrnamentSaleReturn
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid CustomerId { get; set; }
    public Guid? SalesOrderId { get; set; }
    public string SrNumber { get; set; } = string.Empty;
    public DateTime ReturnDate { get; set; } = DateTime.UtcNow;
    public string? Reason { get; set; }
    public string Status { get; set; } = "Confirmed";
    public int TotalQty { get; set; }
    public decimal TotalGrossWeight { get; set; }
    public decimal TotalNetWeight { get; set; }
    public decimal SubTotalAmount { get; set; }
    public decimal GstAmount { get; set; }
    public decimal GrandTotal { get; set; }
    public decimal RefundAmount { get; set; }
    public string RefundMode { get; set; } = "LedgerAdjust"; // Cash, UPI, Bank, LedgerAdjust
    public string? Remarks { get; set; }
    public string? CreatedByName { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("CustomerId")]
    public OrnamentParty? Customer { get; set; }
    [ForeignKey("SalesOrderId")]
    public OrnamentSalesOrder? SalesOrder { get; set; }
    public ICollection<OrnamentSaleReturnItem> Items { get; set; } = new List<OrnamentSaleReturnItem>();
}

[Table("SaleReturnItems", Schema = "orn")]
public class OrnamentSaleReturnItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid SaleReturnId { get; set; }
    public Guid OrnamentItemId { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string Purity { get; set; } = "22K (916)";
    public int Qty { get; set; } = 1;
    public decimal GrossWeight { get; set; }
    public decimal NetWeight { get; set; }
    public decimal RatePerGram { get; set; }
    public decimal MakingCharges { get; set; }
    public decimal GstPercent { get; set; } = 3.00m;
    public decimal GstAmount { get; set; }
    public decimal LineTotal { get; set; }

    [ForeignKey("SaleReturnId")]
    public OrnamentSaleReturn? SaleReturn { get; set; }
    [ForeignKey("OrnamentItemId")]
    public OrnamentItem? OrnamentItem { get; set; }
}

[Table("StockMovements", Schema = "orn")]
public class OrnamentStockMovement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid OrnamentItemId { get; set; }
    public string MovementType { get; set; } = "OPENING"; // OPENING, PO_IN, PR_OUT, SO_OUT, SR_IN, ADJUSTMENT
    public string ReferenceType { get; set; } = string.Empty;
    public Guid? ReferenceId { get; set; }
    public string ReferenceNumber { get; set; } = string.Empty;
    public int QtyChange { get; set; }
    public decimal GrossWeightChange { get; set; }
    public decimal NetWeightChange { get; set; }
    public int BalanceQty { get; set; }
    public decimal BalanceNetWeight { get; set; }
    public decimal RatePerGram { get; set; }
    public string? Notes { get; set; }
    public string? CreatedByName { get; set; }
    public DateTime MovementDate { get; set; } = DateTime.UtcNow;

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("OrnamentItemId")]
    public OrnamentItem? OrnamentItem { get; set; }
}

[Table("PartyLedgers", Schema = "orn")]
public class OrnamentPartyLedger
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public Guid PartyId { get; set; }
    public string EntryType { get; set; } = string.Empty; // OPENING, PO_BILL, PR_DEBIT_NOTE, SO_INVOICE, SR_CREDIT_NOTE, RECEIPT, PAYMENT
    public string VoucherNumber { get; set; } = string.Empty;
    public Guid? ReferenceId { get; set; }
    public decimal DebitAmount { get; set; }
    public decimal CreditAmount { get; set; }
    public decimal RunningBalance { get; set; }
    public string PaymentMode { get; set; } = "Ledger";
    public string? TransactionRef { get; set; }
    public string? Narration { get; set; }
    public DateTime EntryDate { get; set; } = DateTime.UtcNow;
    public string? CreatedByName { get; set; }

    [ForeignKey("BranchId")]
    public Branch? Branch { get; set; }
    [ForeignKey("PartyId")]
    public OrnamentParty? Party { get; set; }
}

[Table("BillSequences", Schema = "orn")]
public class OrnamentBillSequence
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string Prefix { get; set; } = string.Empty;
    public string FiscalYear { get; set; } = string.Empty;
    public int LastNumber { get; set; } = 0;
}
