SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

-- 1. Strict Multi-Tenant Lock: Identify ONLY RN Mission Public School uniquely
DECLARE @MatchCount INT;
SELECT @MatchCount = COUNT(*)
FROM Tenants
WHERE IsActive = 1
  AND (
      LOWER(ISNULL(Website, '')) LIKE '%rnmission%'
      OR LOWER(ISNULL(Name, '')) LIKE '%rn mission%'
  );

IF @MatchCount <> 1
BEGIN
    ROLLBACK TRANSACTION;
    THROW 50001, 'SAFETY ABORT: RN Mission tenant was not uniquely identified (count != 1). Zero rows changed.', 1;
END

DECLARE @Tid UNIQUEIDENTIFIER;
DECLARE @TenantName NVARCHAR(200);
SELECT TOP 1 @Tid = Id, @TenantName = Name
FROM Tenants
WHERE IsActive = 1
  AND (
      LOWER(ISNULL(Website, '')) LIKE '%rnmission%'
      OR LOWER(ISNULL(Name, '')) LIKE '%rn mission%'
  );

IF LOWER(ISNULL(@TenantName, '')) LIKE '%drona%'
BEGIN
    ROLLBACK TRANSACTION;
    THROW 50002, 'SAFETY ABORT: Tenant guard blocked non-RN-Mission tenant.', 1;
END

-- 2. Baseline safety count across ALL other customers (must remain identical after cleanup)
DECLARE @OtherTenantsBefore INT = (SELECT COUNT(*) FROM FeeInvoices WHERE TenantId <> @Tid);

-- 3. Target ONLY RN Mission non-Inventory invoices (any year) that have NO real Cash/Bank/UPI payments
SELECT fi.Id, fi.StudentId, fi.AdvanceAdjustedAmount
INTO #DelIds
FROM FeeInvoices fi
WHERE fi.TenantId = @Tid
  AND fi.InvoiceCategory <> 'Inventory'
  AND fi.PaidAmount = 0
  AND NOT EXISTS (
      SELECT 1
      FROM FeePayments fp
      WHERE fp.InvoiceId = fi.Id
        AND fp.IsReversed = 0
        AND fp.IsAdvanceAdjustment = 0
  );

-- 4. Restore any FIFO-adjusted student advance balances if applicable
UPDATE s
SET s.AdvanceBalance = s.AdvanceBalance + agg.TotalAdv
FROM Students s
INNER JOIN (
    SELECT StudentId, SUM(AdvanceAdjustedAmount) AS TotalAdv
    FROM #DelIds
    WHERE AdvanceAdjustedAmount > 0
    GROUP BY StudentId
) agg ON agg.StudentId = s.Id
WHERE s.TenantId = @Tid;

-- 5. Clean dependent child/nullable references strictly scoped to #DelIds
DELETE FROM FeePayments
WHERE TenantId = @Tid
  AND InvoiceId IN (SELECT Id FROM #DelIds);

UPDATE FeePromisesToPay
SET InvoiceId = NULL
WHERE TenantId = @Tid
  AND InvoiceId IN (SELECT Id FROM #DelIds);

UPDATE FeeRecoveryPlans
SET InvoiceId = NULL
WHERE TenantId = @Tid
  AND InvoiceId IN (SELECT Id FROM #DelIds);

DELETE FROM FeeInvoiceItems
WHERE TenantId = @Tid
  AND InvoiceId IN (SELECT Id FROM #DelIds);

DELETE FROM FeeInvoices
WHERE TenantId = @Tid
  AND Id IN (SELECT Id FROM #DelIds);

DECLARE @DeletedCount INT = @@ROWCOUNT;

-- 6. Reset Auto-Pilot monthly run marker ONLY for RN Mission so tonight 10:00 PM IST runs cleanly
UPDATE AutomationSettings
SET LastAutoPilotInvoicingRun = NULL
WHERE TenantId = @Tid;

-- 7. Proof Check: Verify ALL other customers' invoices are 100% untouched
DECLARE @OtherTenantsAfter INT = (SELECT COUNT(*) FROM FeeInvoices WHERE TenantId <> @Tid);
IF @OtherTenantsAfter <> @OtherTenantsBefore
BEGIN
    ROLLBACK TRANSACTION;
    THROW 50003, 'SAFETY ABORT: Unexpected invoice count mismatch on other tenants. Rolled back.', 1;
END

DECLARE @RnmRemaining INT = (SELECT COUNT(*) FROM FeeInvoices WHERE TenantId = @Tid);

SELECT
    @TenantName AS TargetTenantName,
    @Tid AS TargetTenantId,
    @DeletedCount AS DeletedInvoicesCount,
    @RnmRemaining AS RemainingInvoicesForRNMission,
    @OtherTenantsBefore AS OtherCustomersBefore,
    @OtherTenantsAfter AS OtherCustomersAfter;

DROP TABLE #DelIds;

COMMIT TRANSACTION;
