-- Idempotent Migration: Student Temporary Suspension Columns
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'IsSuspended')
    ALTER TABLE dbo.Students ADD IsSuspended BIT NOT NULL CONSTRAINT DF_Students_IsSuspended DEFAULT 0;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'SuspendedFromDate')
    ALTER TABLE dbo.Students ADD SuspendedFromDate DATETIME2 NULL;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'SuspendedUntilDate')
    ALTER TABLE dbo.Students ADD SuspendedUntilDate DATETIME2 NULL;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'SuspensionReason')
    ALTER TABLE dbo.Students ADD SuspensionReason NVARCHAR(100) NULL;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'SuspensionRemarks')
    ALTER TABLE dbo.Students ADD SuspensionRemarks NVARCHAR(500) NULL;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'PauseFeesDuringSuspension')
    ALTER TABLE dbo.Students ADD PauseFeesDuringSuspension BIT NOT NULL CONSTRAINT DF_Students_PauseFeesDuringSuspension DEFAULT 0;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'SuspendedByUserId')
    ALTER TABLE dbo.Students ADD SuspendedByUserId UNIQUEIDENTIFIER NULL;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'ResumedAt')
    ALTER TABLE dbo.Students ADD ResumedAt DATETIME2 NULL;
GO
