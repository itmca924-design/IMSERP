-- =========================================================================
-- IMSERP: Clone Fee Heads Master from DRONA -> RNM
-- Target Tenant: RNM (RN Mission Public School)
-- Strictly idempotent, multi-tenant & module-aware (respects target modules)
-- =========================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @SourceTenantId UNIQUEIDENTIFIER;
DECLARE @TargetTenantId UNIQUEIDENTIFIER;
DECLARE @TargetBranchId UNIQUEIDENTIFIER;
DECLARE @TargetHasSchool BIT = 1;
DECLARE @TargetHasCoaching BIT = 0;
DECLARE @TargetHasHostel BIT = 0;
DECLARE @TargetHasTransport BIT = 0;

SELECT TOP 1 @SourceTenantId = [Id]
FROM [dbo].[Tenants]
WHERE UPPER([Code]) = 'DRONA';

SELECT TOP 1
    @TargetTenantId     = [Id],
    @TargetHasSchool    = [HasSchoolModule],
    @TargetHasCoaching  = [HasCoachingModule],
    @TargetHasHostel    = [HasHostelModule],
    @TargetHasTransport = [HasTransportModule]
FROM [dbo].[Tenants]
WHERE UPPER([Code]) = 'RNM';

SELECT TOP 1 @TargetBranchId = [Id]
FROM [dbo].[Branches]
WHERE [TenantId] = @TargetTenantId AND [IsActive] = 1
ORDER BY [IsMainBranch] DESC, [CreatedAt] ASC;

IF @SourceTenantId IS NULL
BEGIN
    RAISERROR('Source tenant (Code: DRONA) not found.', 16, 1);
    RETURN;
END;

IF @TargetTenantId IS NULL
BEGIN
    RAISERROR('Target tenant (Code: RNM) not found.', 16, 1);
    RETURN;
END;

PRINT 'Source Tenant (DRONA): ' + CAST(@SourceTenantId AS NVARCHAR(50));
PRINT 'Target Tenant (RNM):   ' + CAST(@TargetTenantId AS NVARCHAR(50));
PRINT 'Target Branch:         ' + ISNULL(CAST(@TargetBranchId AS NVARCHAR(50)), 'NULL');

BEGIN TRANSACTION;

INSERT INTO [dbo].[FeeHeads] (
    [Id],
    [TenantId],
    [BranchId],
    [Name],
    [Code],
    [Category],
    [Frequency],
    [Description],
    [IsActive],
    [IsDefault],
    [ApplicableTo],
    [SortOrder],
    [CreatedAt]
)
SELECT
    NEWID(),
    @TargetTenantId,
    CASE WHEN dfh.[BranchId] IS NULL THEN NULL ELSE @TargetBranchId END,
    dfh.[Name],
    UPPER(LTRIM(RTRIM(dfh.[Code]))),
    dfh.[Category],
    dfh.[Frequency],
    dfh.[Description],
    dfh.[IsActive],
    dfh.[IsDefault],
    CASE
        WHEN @TargetHasSchool = 1 AND @TargetHasCoaching = 1 THEN ISNULL(NULLIF(LTRIM(RTRIM(dfh.[ApplicableTo])), ''), 'Both')
        WHEN @TargetHasSchool = 1 AND @TargetHasCoaching = 0 THEN 'School'
        WHEN @TargetHasCoaching = 1 AND @TargetHasSchool = 0 THEN 'Coaching'
        ELSE ISNULL(NULLIF(LTRIM(RTRIM(dfh.[ApplicableTo])), ''), 'School')
    END,
    dfh.[SortOrder],
    GETUTCDATE()
FROM [dbo].[FeeHeads] dfh
WHERE dfh.[TenantId] = @SourceTenantId
  AND dfh.[IsActive] = 1
  -- Respect target tenant's subscribed modules
  AND NOT (@TargetHasCoaching = 0 AND UPPER(ISNULL(dfh.[ApplicableTo], '')) = 'COACHING')
  AND NOT (@TargetHasSchool = 0 AND UPPER(ISNULL(dfh.[ApplicableTo], '')) = 'SCHOOL')
  AND NOT (@TargetHasHostel = 0 AND (UPPER(ISNULL(dfh.[Category], '')) = 'RESIDENTIAL' OR UPPER(LTRIM(RTRIM(dfh.[Code]))) IN ('HOSTEL', 'MESS')))
  AND NOT (@TargetHasTransport = 0 AND (UPPER(ISNULL(dfh.[Category], '')) = 'TRANSPORT' OR UPPER(LTRIM(RTRIM(dfh.[Code]))) = 'TRANS'))
  AND NOT EXISTS (
      SELECT 1
      FROM [dbo].[FeeHeads] rfh
      WHERE rfh.[TenantId] = @TargetTenantId
        AND UPPER(LTRIM(RTRIM(rfh.[Code]))) = UPPER(LTRIM(RTRIM(dfh.[Code])))
  );

PRINT 'Fee Heads cloned from DRONA -> RNM: ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

COMMIT TRANSACTION;

-- Verification query
SELECT
    [Code],
    [Name],
    [Category],
    [Frequency],
    [ApplicableTo],
    [IsDefault],
    [IsActive],
    [SortOrder]
FROM [dbo].[FeeHeads]
WHERE [TenantId] = @TargetTenantId
ORDER BY [SortOrder], [Name];
