-- =========================================================================
-- IMSERP: Clone Roles, RolePermissions & Staff/Role Users from DRONA -> RNM
-- Target Tenant: RN Mission Public School (Code: RNM)
-- Strict Scope: ONLY Roles, RolePermissions & Users. NO master/transaction data.
-- =========================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @SourceTenantId UNIQUEIDENTIFIER;
DECLARE @TargetTenantId UNIQUEIDENTIFIER;
DECLARE @TargetBranchId UNIQUEIDENTIFIER;

SELECT TOP 1 @SourceTenantId = [Id] FROM [dbo].[Tenants] WHERE UPPER([Code]) = 'DRONA';
SELECT TOP 1 @TargetTenantId = [Id] FROM [dbo].[Tenants] WHERE UPPER([Code]) = 'RNM';
SELECT TOP 1 @TargetBranchId = [Id]
FROM [dbo].[Branches]
WHERE [TenantId] = @TargetTenantId AND [IsActive] = 1
ORDER BY [IsMainBranch] DESC, [CreatedAt] ASC;

IF @SourceTenantId IS NULL
BEGIN
    RAISERROR('Source tenant DRONA not found.', 16, 1);
    RETURN;
END;

IF @TargetTenantId IS NULL
BEGIN
    RAISERROR('Target tenant RNM not found. Create RNM tenant first.', 16, 1);
    RETURN;
END;

PRINT 'Source Tenant (DRONA): ' + CAST(@SourceTenantId AS NVARCHAR(50));
PRINT 'Target Tenant (RNM):   ' + CAST(@TargetTenantId AS NVARCHAR(50));
PRINT 'Target Main Branch:    ' + ISNULL(CAST(@TargetBranchId AS NVARCHAR(50)), 'NULL');

BEGIN TRANSACTION;

-- -------------------------------------------------------------------------
-- 1. Clone all active Roles from DRONA -> RNM (matching by Name)
-- -------------------------------------------------------------------------
INSERT INTO [dbo].[Roles] ([Id], [TenantId], [Name], [Description], [IsActive], [CreatedAt])
SELECT
    NEWID(),
    @TargetTenantId,
    dr.[Name],
    dr.[Description],
    dr.[IsActive],
    GETUTCDATE()
FROM [dbo].[Roles] dr
WHERE dr.[TenantId] = @SourceTenantId
  AND dr.[IsActive] = 1
  AND NOT EXISTS (
      SELECT 1
      FROM [dbo].[Roles] rr
      WHERE rr.[TenantId] = @TargetTenantId
        AND LOWER(LTRIM(RTRIM(rr.[Name]))) = LOWER(LTRIM(RTRIM(dr.[Name])))
  );

PRINT 'Roles cloned / verified: ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

-- -------------------------------------------------------------------------
-- 2. Sync exact RolePermissions from DRONA -> RNM for every matching Role
--    (Keeps every MenuItem grant identical to DRONA)
-- -------------------------------------------------------------------------
UPDATE rpTarget
SET
    rpTarget.[CanView]   = rpSrc.[CanView],
    rpTarget.[CanCreate] = rpSrc.[CanCreate],
    rpTarget.[CanEdit]   = rpSrc.[CanEdit],
    rpTarget.[CanDelete] = rpSrc.[CanDelete]
FROM [dbo].[RolePermissions] rpTarget
INNER JOIN [dbo].[Roles] rr ON rpTarget.[RoleId] = rr.[Id] AND rr.[TenantId] = @TargetTenantId
INNER JOIN [dbo].[Roles] dr ON dr.[TenantId] = @SourceTenantId
    AND LOWER(LTRIM(RTRIM(dr.[Name]))) = LOWER(LTRIM(RTRIM(rr.[Name])))
INNER JOIN [dbo].[RolePermissions] rpSrc ON rpSrc.[RoleId] = dr.[Id]
    AND rpSrc.[MenuItemId] = rpTarget.[MenuItemId];

INSERT INTO [dbo].[RolePermissions] ([Id], [RoleId], [MenuItemId], [CanView], [CanCreate], [CanEdit], [CanDelete])
SELECT
    NEWID(),
    rr.[Id],
    rpSrc.[MenuItemId],
    rpSrc.[CanView],
    rpSrc.[CanCreate],
    rpSrc.[CanEdit],
    rpSrc.[CanDelete]
FROM [dbo].[Roles] dr
INNER JOIN [dbo].[Roles] rr ON rr.[TenantId] = @TargetTenantId
    AND LOWER(LTRIM(RTRIM(rr.[Name]))) = LOWER(LTRIM(RTRIM(dr.[Name])))
INNER JOIN [dbo].[RolePermissions] rpSrc ON rpSrc.[RoleId] = dr.[Id]
INNER JOIN [dbo].[MenuItems] mi ON mi.[Id] = rpSrc.[MenuItemId] AND mi.[IsActive] = 1
WHERE dr.[TenantId] = @SourceTenantId
  AND NOT EXISTS (
      SELECT 1
      FROM [dbo].[RolePermissions] existingRp
      WHERE existingRp.[RoleId] = rr.[Id]
        AND existingRp.[MenuItemId] = rpSrc.[MenuItemId]
  );

PRINT 'RolePermissions inserted: ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

-- -------------------------------------------------------------------------
-- 3. Clone Staff / Non-Student/Parent Role Users from DRONA -> RNM
--    (Preserves RNM existing admin/admin123 untouched; excludes Student=6 & Parent=5
--     accounts that belong to DRONA student families)
-- -------------------------------------------------------------------------
INSERT INTO [dbo].[Users] (
    [Id],
    [TenantId],
    [BranchId],
    [Username],
    [PasswordHash],
    [FullName],
    [Email],
    [PhoneNumber],
    [Role],
    [RoleId],
    [IsActive],
    [CreatedAt]
)
SELECT
    NEWID(),
    @TargetTenantId,
    @TargetBranchId,
    du.[Username],
    du.[PasswordHash],
    du.[FullName],
    CASE
        WHEN du.[Email] IS NOT NULL AND LTRIM(RTRIM(du.[Email])) <> ''
        THEN LOWER(LTRIM(RTRIM(du.[Username]))) + '@rnm.com'
        ELSE NULL
    END,
    du.[PhoneNumber],
    du.[Role],
    rr.[Id],
    du.[IsActive],
    GETUTCDATE()
FROM [dbo].[Users] du
LEFT JOIN [dbo].[Roles] dr ON du.[RoleId] = dr.[Id]
LEFT JOIN [dbo].[Roles] rr ON rr.[TenantId] = @TargetTenantId
    AND LOWER(LTRIM(RTRIM(rr.[Name]))) = LOWER(LTRIM(RTRIM(dr.[Name])))
WHERE du.[TenantId] = @SourceTenantId
  AND du.[IsActive] = 1
  AND du.[Role] NOT IN (5, 6) -- Exclude Parent (5) and Student (6)
  AND NOT EXISTS (
      SELECT 1
      FROM [dbo].[Users] existingU
      WHERE existingU.[TenantId] = @TargetTenantId
        AND LOWER(LTRIM(RTRIM(existingU.[Username]))) = LOWER(LTRIM(RTRIM(du.[Username])))
  );

PRINT 'Staff/Role Users cloned: ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

COMMIT TRANSACTION;

-- Summary verification
SELECT r.[Name] AS RoleName, COUNT(rp.[Id]) AS PermissionCount
FROM [dbo].[Roles] r
LEFT JOIN [dbo].[RolePermissions] rp ON rp.[RoleId] = r.[Id]
WHERE r.[TenantId] = @TargetTenantId
GROUP BY r.[Name]
ORDER BY r.[Name];

SELECT u.[Username], u.[FullName], r.[Name] AS RoleName, u.[Role] AS EnumRole, u.[IsActive]
FROM [dbo].[Users] u
LEFT JOIN [dbo].[Roles] r ON r.[Id] = u.[RoleId]
WHERE u.[TenantId] = @TargetTenantId
ORDER BY u.[Username];
