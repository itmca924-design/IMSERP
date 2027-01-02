using System.Text;
using System.Threading.RateLimiting;
using IMSERP.Application.Interfaces;
using IMSERP.Infrastructure.Persistence;
using IMSERP.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// 1. Infrastructure Services
builder.Services.AddHttpContextAccessor();
builder.Services.AddHttpClient();
builder.Services.AddMemoryCache();
builder.Services.AddScoped<ICurrentUserService, CurrentUserService>();
builder.Services.AddScoped<IWhatsAppService, WhatsAppService>();
builder.Services.AddScoped<IAiVoiceService, AiHindiVoiceService>();
builder.Services.AddScoped<IPasswordHasherService, PasswordHasherService>();
builder.Services.AddScoped<IMSERP.API.Services.IMenuPermissionService, IMSERP.API.Services.MenuPermissionService>();
builder.Services.AddScoped<IMSERP.API.Services.DynamicMenuPermissionFilter>();
builder.Services.AddScoped<IMSERP.API.Services.DynamicMenuPermissionHubFilter>();
builder.Services.AddScoped<IAutomationService, AutomationService>();
builder.Services.AddScoped<IFeeRecoveryAgentService, FeeRecoveryAgentService>();
builder.Services.AddHostedService<InstituteAutomationBackgroundService>();

// 2. DbContext Configuration (SQL Server Database: IMSERP)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");

builder.Services.AddDbContext<IMSERPDbContext>(options =>
{
    if (!string.IsNullOrEmpty(connectionString))
    {
        options.UseSqlServer(connectionString, sqlOptions =>
        {
            sqlOptions.CommandTimeout(60);
            sqlOptions.EnableRetryOnFailure(
                maxRetryCount: 5,
                maxRetryDelay: TimeSpan.FromSeconds(10),
                errorNumbersToAdd: null);
        });
    }
    else
    {
        options.UseInMemoryDatabase("IMSERPCoaching_Db");
    }
});

builder.Services.AddScoped<IIMSERPDbContext>(provider => provider.GetRequiredService<IMSERPDbContext>());

// 3. JWT Authentication
var secretKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(secretKey) && builder.Environment.IsDevelopment())
{
    secretKey = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
}

if (string.IsNullOrWhiteSpace(secretKey) || Encoding.UTF8.GetByteCount(secretKey) < 32)
{
    throw new InvalidOperationException("Configure Jwt:Key with at least 32 bytes before starting the API.");
}

builder.Configuration["Jwt:Key"] = secretKey;

var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];
if (string.IsNullOrWhiteSpace(jwtIssuer) || string.IsNullOrWhiteSpace(jwtAudience))
{
    throw new InvalidOperationException("Configure Jwt:Issuer and Jwt:Audience before starting the API.");
}

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
}).AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = jwtIssuer,
        ValidateAudience = true,
        ValidAudience = jwtAudience,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromMinutes(1)
    };
    options.Events = new Microsoft.AspNetCore.Authentication.JwtBearer.JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
            {
                context.Token = accessToken;
            }
            return System.Threading.Tasks.Task.CompletedTask;
        }
    };
});

builder.Services.AddAuthorization();

// SignalR & Presence Tracking
builder.Services.AddSignalR(options =>
    options.AddFilter<IMSERP.API.Services.DynamicMenuPermissionHubFilter>());
builder.Services.AddSingleton<IMSERP.API.Services.PresenceTracker>();
builder.Services.AddSingleton<IMSERP.API.Services.ILoginAttemptTracker, IMSERP.API.Services.LoginAttemptTracker>();

// Enterprise Rate Limiting Policy (Anti-Brute Force Protection)
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth-rate-limit", httpContext =>
    {
        var clientIp = httpContext.Connection.RemoteIpAddress?.ToString()
            ?? httpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault()
            ?? "anonymous";
        clientIp = clientIp.Split(',')[0].Trim();

        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: clientIp,
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 15,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            });
    });
});

// 4. Controllers & OpenAPI
builder.Services.AddControllers(options =>
    options.Filters.AddService<IMSERP.API.Services.DynamicMenuPermissionFilter>());
builder.Services.AddOpenApi();

// 5. CORS for the configured frontend origins
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
if (allowedOrigins.Length == 0 && builder.Environment.IsDevelopment())
{
    allowedOrigins = ["http://localhost:4200"];
}

if (allowedOrigins.Length == 0 ||
    allowedOrigins.Any(origin =>
        !Uri.TryCreate(origin, UriKind.Absolute, out var uri) ||
        (uri.Scheme != Uri.UriSchemeHttps && !(builder.Environment.IsDevelopment() && uri.Scheme == Uri.UriSchemeHttp)) ||
        !string.Equals(uri.GetLeftPart(UriPartial.Authority), origin.TrimEnd('/'), StringComparison.OrdinalIgnoreCase)))
{
    throw new InvalidOperationException("Configure Cors:AllowedOrigins with exact trusted frontend origins.");
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngular", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

var app = builder.Build();

// Ensure Database, Tables & Valid Hashed Passwords on startup
using (var scope = app.Services.CreateScope())
{
    try
    {
        var context = scope.ServiceProvider.GetRequiredService<IMSERPDbContext>();
        context.Database.EnsureCreated();

        context.Database.ExecuteSqlRaw(@"
            IF COL_LENGTH('dbo.MenuItems', 'TenantId') IS NULL
                ALTER TABLE dbo.MenuItems ADD TenantId UNIQUEIDENTIFIER NULL;
            IF COL_LENGTH('dbo.MenuItems', 'BranchId') IS NULL
                ALTER TABLE dbo.MenuItems ADD BranchId UNIQUEIDENTIFIER NULL;
            IF OBJECT_ID('dbo.Tenants', 'U') IS NOT NULL AND
               NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_MenuItems_Tenants_TenantId')
                ALTER TABLE dbo.MenuItems WITH CHECK ADD CONSTRAINT FK_MenuItems_Tenants_TenantId
                    FOREIGN KEY (TenantId) REFERENCES dbo.Tenants(Id);
            IF OBJECT_ID('dbo.Branches', 'U') IS NOT NULL AND
               NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_MenuItems_Branches_BranchId')
                ALTER TABLE dbo.MenuItems WITH CHECK ADD CONSTRAINT FK_MenuItems_Branches_BranchId
                    FOREIGN KEY (BranchId) REFERENCES dbo.Branches(Id);
            IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MenuItems_TenantId_BranchId' AND object_id = OBJECT_ID('dbo.MenuItems'))
                CREATE INDEX IX_MenuItems_TenantId_BranchId ON dbo.MenuItems(TenantId, BranchId);
        ");

        // Payslip snapshot columns on TeacherSalaryPayments
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('TeacherSalaryPayments') IS NOT NULL
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'WorkingDays') ALTER TABLE TeacherSalaryPayments ADD WorkingDays INT NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'HalfDays') ALTER TABLE TeacherSalaryPayments ADD HalfDays INT NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'LateDays') ALTER TABLE TeacherSalaryPayments ADD LateDays INT NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'PaidLeaveDays') ALTER TABLE TeacherSalaryPayments ADD PaidLeaveDays INT NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'UnpaidLeaveDays') ALTER TABLE TeacherSalaryPayments ADD UnpaidLeaveDays INT NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'LopDays') ALTER TABLE TeacherSalaryPayments ADD LopDays DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'PerDayRate') ALTER TABLE TeacherSalaryPayments ADD PerDayRate DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'BasicSalary') ALTER TABLE TeacherSalaryPayments ADD BasicSalary DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'HRA') ALTER TABLE TeacherSalaryPayments ADD HRA DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'OtherAllowances') ALTER TABLE TeacherSalaryPayments ADD OtherAllowances DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'AttendanceDeduction') ALTER TABLE TeacherSalaryPayments ADD AttendanceDeduction DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'PFDeduction') ALTER TABLE TeacherSalaryPayments ADD PFDeduction DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'TDSDeduction') ALTER TABLE TeacherSalaryPayments ADD TDSDeduction DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'OtherStatutoryDeduction') ALTER TABLE TeacherSalaryPayments ADD OtherStatutoryDeduction DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'HostelDeduction') ALTER TABLE TeacherSalaryPayments ADD HostelDeduction DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherSalaryPayments') AND name = 'TransportDeduction') ALTER TABLE TeacherSalaryPayments ADD TransportDeduction DECIMAL(18,2) NULL;
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] TeacherSalaryPayments snapshot columns patch failed: {ex.Message}");
        }

        // Batch Shift & Timings columns on Batches
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('Batches') IS NOT NULL
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Batches') AND name = 'Shift')
                        ALTER TABLE Batches ADD Shift NVARCHAR(30) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Batches') AND name = 'StartTime')
                        ALTER TABLE Batches ADD StartTime NVARCHAR(10) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Batches') AND name = 'EndTime')
                        ALTER TABLE Batches ADD EndTime NVARCHAR(10) NULL;

                    EXEC sp_executesql N'
                        UPDATE Batches
                        SET
                            Shift = CASE
                                WHEN Shift IS NULL AND (Name LIKE N''%Morning%'' OR Name LIKE N''%6th To 10th%'') THEN N''Morning''
                                WHEN Shift IS NULL AND Name LIKE N''%Evening%'' THEN N''Evening''
                                ELSE Shift
                            END,
                            StartTime = CASE
                                WHEN (StartTime IS NULL OR StartTime = '''') AND (Name LIKE N''%Morning%'' OR Name LIKE N''%6th To 10th%'') THEN N''05:00''
                                WHEN (StartTime IS NULL OR StartTime = '''') AND Name LIKE N''%Evening%'' THEN N''16:00''
                                WHEN (StartTime IS NULL OR StartTime = '''') THEN N''07:00''
                                ELSE StartTime
                            END,
                            EndTime = CASE
                                WHEN (EndTime IS NULL OR EndTime = '''') AND (Name LIKE N''%Morning%'' OR Name LIKE N''%6th To 10th%'') THEN N''07:30''
                                WHEN (EndTime IS NULL OR EndTime = '''') AND Name LIKE N''%Evening%'' THEN N''19:00''
                                WHEN (EndTime IS NULL OR EndTime = '''') THEN N''10:00''
                                ELSE EndTime
                            END
                        WHERE Shift IS NULL
                           OR StartTime IS NULL
                           OR StartTime = ''''
                           OR EndTime IS NULL
                           OR EndTime = '''';';
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] Batches Shift/Timing columns patch failed: {ex.Message}");
        }

        // SchoolNotices BatchId, BatchName & BranchId columns
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('SchoolNotices') IS NOT NULL
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('SchoolNotices') AND name = 'BranchId')
                        ALTER TABLE SchoolNotices ADD BranchId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('SchoolNotices') AND name = 'BatchId')
                        ALTER TABLE SchoolNotices ADD BatchId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('SchoolNotices') AND name = 'BatchName')
                        ALTER TABLE SchoolNotices ADD BatchName NVARCHAR(200) NULL;
                END
                ELSE
                BEGIN
                    CREATE TABLE SchoolNotices (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        NoticeNumber NVARCHAR(50) NOT NULL DEFAULT '',
                        Title NVARCHAR(250) NOT NULL DEFAULT '',
                        Content NVARCHAR(MAX) NOT NULL DEFAULT '',
                        Category NVARCHAR(100) NOT NULL DEFAULT 'Academic',
                        TargetAudience NVARCHAR(100) NOT NULL DEFAULT 'All',
                        ClassId UNIQUEIDENTIFIER NULL,
                        ClassName NVARCHAR(150) NULL,
                        BatchId UNIQUEIDENTIFIER NULL,
                        BatchName NVARCHAR(200) NULL,
                        Priority NVARCHAR(50) NOT NULL DEFAULT 'Normal',
                        PublishDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                        ExpiryDate DATETIME2 NULL,
                        AttachmentUrl NVARCHAR(MAX) NULL,
                        IsPinned BIT NOT NULL DEFAULT 0,
                        IsActive BIT NOT NULL DEFAULT 1,
                        CreatedBy NVARCHAR(150) NULL,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                        UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] SchoolNotices columns patch failed: {ex.Message}");
        }

        // Student Absence Fine columns on AttendanceSettings
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('AttendanceSettings') IS NOT NULL
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AttendanceSettings') AND name = 'EnableStudentAbsenceFine')
                        ALTER TABLE AttendanceSettings ADD EnableStudentAbsenceFine BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AttendanceSettings') AND name = 'AbsenceFineDaysThreshold')
                        ALTER TABLE AttendanceSettings ADD AbsenceFineDaysThreshold INT NOT NULL DEFAULT 3;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AttendanceSettings') AND name = 'AbsenceFineAmount')
                        ALTER TABLE AttendanceSettings ADD AbsenceFineAmount DECIMAL(18,2) NOT NULL DEFAULT 10.00;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AttendanceSettings') AND name = 'AbsenceFineMode')
                        ALTER TABLE AttendanceSettings ADD AbsenceFineMode NVARCHAR(50) NOT NULL DEFAULT 'PerBlock';
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AttendanceSettings') AND name = 'BiometricLookbackDays')
                        ALTER TABLE AttendanceSettings ADD BiometricLookbackDays INT NOT NULL DEFAULT 2;
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] AttendanceSettings absence fine columns patch failed: {ex.Message}");
        }

        // Separate School vs Coaching Stream column on TeacherAttendances
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('TeacherAttendances') IS NOT NULL
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherAttendances') AND name = 'Stream')
                    BEGIN
                        ALTER TABLE TeacherAttendances ADD Stream NVARCHAR(20) NOT NULL CONSTRAINT DF_TeacherAttendances_Stream DEFAULT 'School';
                    END
                    -- Drop any legacy unique constraint/index on TeacherAttendances missing Stream (regardless of index name)
                    DECLARE @dropSql NVARCHAR(MAX) = N'';
                    SELECT @dropSql = @dropSql + CASE WHEN i.is_unique_constraint = 1
                        THEN N'ALTER TABLE dbo.TeacherAttendances DROP CONSTRAINT ' + QUOTENAME(i.name) + N';'
                        ELSE N'DROP INDEX ' + QUOTENAME(i.name) + N' ON dbo.TeacherAttendances;'
                    END
                    FROM sys.indexes i
                    WHERE i.object_id = OBJECT_ID('dbo.TeacherAttendances')
                      AND i.is_unique = 1
                      AND i.is_primary_key = 0
                      AND NOT EXISTS (
                          SELECT 1
                          FROM sys.index_columns ic
                          INNER JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                          WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND c.name = 'Stream'
                      );
                    IF LEN(@dropSql) > 0 EXEC sp_executesql @dropSql;

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_TeacherAttendances_TeacherId_AttendanceDate_Stream' AND object_id = OBJECT_ID('TeacherAttendances'))
                    BEGIN
                        CREATE UNIQUE INDEX IX_TeacherAttendances_TeacherId_AttendanceDate_Stream ON TeacherAttendances (TeacherId, AttendanceDate, Stream);
                    END

                    -- For School-Only tenants (HasCoachingModule = 0), ensure biometric teacher rows use School stream
                    IF OBJECT_ID('dbo.Tenants') IS NOT NULL
                    BEGIN
                        EXEC(N'
                            UPDATE ta
                            SET ta.Stream = ''School''
                            FROM dbo.TeacherAttendances ta
                            INNER JOIN dbo.Tenants t ON t.Id = ta.TenantId
                            WHERE t.HasCoachingModule = 0
                              AND ta.Stream <> ''School''
                              AND NOT EXISTS (
                                  SELECT 1 FROM dbo.TeacherAttendances ta2
                                  WHERE ta2.TeacherId = ta.TeacherId
                                    AND ta2.AttendanceDate = ta.AttendanceDate
                                    AND ta2.Stream = ''School''
                              );
                        ');
                    END
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] TeacherAttendances Stream patch failed: {ex.Message}");
        }

        // Data-fix: Re-classify any TeacherAttendance rows where Stream='Coaching' but CheckInTime falls
        // within school hours (i.e., before TeacherShiftEndTime from AttendanceSettings).
        // These were mis-routed by the old ResolveBiometricTeacherStream logic before the post-school-only fix.
        // Safe to run on every startup — it only touches rows that have no corresponding School record for that day
        // and whose CheckInTime is earlier than school end time (indicating a morning/school-hours punch).
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('TeacherAttendances') IS NOT NULL AND OBJECT_ID('AttendanceSettings') IS NOT NULL
                BEGIN
                    -- Re-classify Coaching records whose check-in is before school shift end (school hours punch)
                    -- Only fix rows where no School record already exists for that (TeacherId, Date) pair
                    UPDATE ta
                    SET ta.Stream = 'School'
                    FROM TeacherAttendances ta
                    INNER JOIN AttendanceSettings [as] ON [as].TenantId = ta.TenantId
                    WHERE ta.Stream = 'Coaching'
                      AND ta.CheckInTime IS NOT NULL
                      AND ta.CaptureSource = 'Biometric'
                      AND NOT EXISTS (
                          SELECT 1 FROM TeacherAttendances ta2
                          WHERE ta2.TeacherId = ta.TeacherId
                            AND ta2.AttendanceDate = ta.AttendanceDate
                            AND ta2.Stream = 'School'
                      )
                      AND (
                          -- Parse CheckInTime HH:mm and compare to school shift end (also HH:mm)
                          -- Use string comparison (works correctly for HH:mm 24h format)
                          ta.CheckInTime < ISNULL([as].TeacherShiftEndTime, '17:00')
                      );
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] TeacherAttendances stream re-classification patch failed: {ex.Message}");
        }

        // Separate School vs Coaching Stream column on StudentAttendances
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('StudentAttendances') IS NOT NULL
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('StudentAttendances') AND name = 'Stream')
                    BEGIN
                        ALTER TABLE StudentAttendances ADD Stream NVARCHAR(20) NOT NULL CONSTRAINT DF_StudentAttendances_Stream DEFAULT 'School';
                        EXEC('UPDATE a SET a.Stream = ''Coaching'' FROM StudentAttendances a INNER JOIN Students s ON s.Id = a.StudentId WHERE s.IsCoachingStudent = 1 AND s.IsSchoolStudent = 0');
                    END
                    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_StudentAttendances_StudentId_AttendanceDate' AND object_id = OBJECT_ID('StudentAttendances'))
                    BEGIN
                        DROP INDEX IX_StudentAttendances_StudentId_AttendanceDate ON StudentAttendances;
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_StudentAttendances_StudentId_AttendanceDate_Stream' AND object_id = OBJECT_ID('StudentAttendances'))
                    BEGIN
                        CREATE UNIQUE INDEX IX_StudentAttendances_StudentId_AttendanceDate_Stream ON StudentAttendances (StudentId, AttendanceDate, Stream);
                    END
                END");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] StudentAttendances Stream patch failed: {ex.Message}");
        }

        // Coaching AI Weekly Exam Question Papers & Tenant AI Config tables
        try
        {
            context.Database.ExecuteSqlRaw(@"
                IF OBJECT_ID('CoachingQuestionPapers') IS NULL
                BEGIN
                    CREATE TABLE CoachingQuestionPapers (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        TestId UNIQUEIDENTIFIER NOT NULL,
                        ClassId UNIQUEIDENTIFIER NULL,
                        BatchId UNIQUEIDENTIFIER NULL,
                        Subject NVARCHAR(150) NOT NULL DEFAULT '',
                        ChapterTitle NVARCHAR(300) NOT NULL DEFAULT '',
                        ChapterSourceType NVARCHAR(30) NOT NULL DEFAULT 'Text',
                        ChapterSourceText NVARCHAR(MAX) NULL,
                        Language NVARCHAR(30) NOT NULL DEFAULT 'English',
                        DurationMinutes INT NOT NULL DEFAULT 60,
                        TotalMarks DECIMAL(18,2) NOT NULL DEFAULT 20,
                        DifficultyMixJson NVARCHAR(MAX) NULL,
                        BlueprintJson NVARCHAR(MAX) NULL,
                        QuestionsJson NVARCHAR(MAX) NOT NULL DEFAULT '[]',
                        AnswerKeyJson NVARCHAR(MAX) NULL,
                        GeneralInstructions NVARCHAR(MAX) NULL,
                        PaperStatus NVARCHAR(40) NOT NULL DEFAULT 'Draft',
                        RevisionRemarks NVARCHAR(MAX) NULL,
                        ApprovedBy NVARCHAR(150) NULL,
                        ApprovedAt DATETIME2 NULL,
                        AiModelUsed NVARCHAR(100) NULL,
                        CreatedBy NVARCHAR(150) NULL,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                        UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                    CREATE INDEX IX_CoachingQuestionPapers_Tenant_Test ON CoachingQuestionPapers (TenantId, TestId);
                END
                IF OBJECT_ID('TenantAiConfigs') IS NULL
                BEGIN
                    CREATE TABLE TenantAiConfigs (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        Provider NVARCHAR(40) NOT NULL DEFAULT 'Gemini',
                        ModelName NVARCHAR(100) NOT NULL DEFAULT 'gemini-2.5-flash',
                        ApiKey NVARCHAR(500) NULL,
                        IsEnabled BIT NOT NULL DEFAULT 1,
                        UpdatedBy NVARCHAR(150) NULL,
                        UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                    CREATE UNIQUE INDEX IX_TenantAiConfigs_TenantId ON TenantAiConfigs (TenantId);
                END
                IF OBJECT_ID('dbo.HolidayCategories', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.HolidayCategories (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        Name NVARCHAR(120) NOT NULL,
                        IsActive BIT NOT NULL DEFAULT 1,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                    CREATE INDEX IX_HolidayCategories_Tenant_Name ON dbo.HolidayCategories (TenantId, Name);
                END
                IF OBJECT_ID('dbo.OnlineClassSessions', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.OnlineClassSessions (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        Title NVARCHAR(250) NOT NULL,
                        SubjectName NVARCHAR(150) NOT NULL DEFAULT '',
                        Topic NVARCHAR(300) NULL,
                        AcademicScope NVARCHAR(30) NOT NULL DEFAULT 'School',
                        ClassId UNIQUEIDENTIFIER NULL,
                        SectionId UNIQUEIDENTIFIER NULL,
                        BatchId UNIQUEIDENTIFIER NULL,
                        TeacherId UNIQUEIDENTIFIER NULL,
                        TeacherName NVARCHAR(180) NOT NULL DEFAULT '',
                        CreatedByUserId UNIQUEIDENTIFIER NOT NULL,
                        ScheduledDate DATETIME2 NOT NULL,
                        StartTime NVARCHAR(20) NOT NULL DEFAULT '09:00',
                        EndTime NVARCHAR(20) NOT NULL DEFAULT '09:45',
                        RoomCode NVARCHAR(120) NOT NULL,
                        ProviderType NVARCHAR(40) NOT NULL DEFAULT 'BuiltInVideoRoom',
                        MeetingUrl NVARCHAR(600) NULL,
                        RecordingUrl NVARCHAR(600) NULL,
                        Status NVARCHAR(30) NOT NULL DEFAULT 'Scheduled',
                        AllowStudentMic BIT NOT NULL DEFAULT 0,
                        AllowStudentCamera BIT NOT NULL DEFAULT 0,
                        AllowStudentChat BIT NOT NULL DEFAULT 1,
                        AutoMarkAttendance BIT NOT NULL DEFAULT 1,
                        StartedAt DATETIME2 NULL,
                        EndedAt DATETIME2 NULL,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                    CREATE INDEX IX_OnlineClassSessions_Tenant_Date_Status ON dbo.OnlineClassSessions (TenantId, ScheduledDate, Status);
                END
                IF OBJECT_ID('dbo.OnlineClassAttendances', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.OnlineClassAttendances (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        SessionId UNIQUEIDENTIFIER NOT NULL,
                        StudentId UNIQUEIDENTIFIER NULL,
                        UserId UNIQUEIDENTIFIER NOT NULL,
                        ParticipantName NVARCHAR(180) NOT NULL DEFAULT '',
                        ParticipantRole NVARCHAR(40) NOT NULL DEFAULT 'Student',
                        JoinedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                        LeftAt DATETIME2 NULL,
                        DurationMinutes INT NOT NULL DEFAULT 0,
                        JoinCount INT NOT NULL DEFAULT 1,
                        IsAutoMarkedPresent BIT NOT NULL DEFAULT 0,
                        CONSTRAINT FK_OnlineClassAttendances_Session FOREIGN KEY (SessionId) REFERENCES dbo.OnlineClassSessions(Id) ON DELETE CASCADE
                    );
                    CREATE INDEX IX_OnlineClassAttendances_Tenant_Session_User ON dbo.OnlineClassAttendances (TenantId, SessionId, UserId);
                END
                IF OBJECT_ID('dbo.OnlineClassChatMessages', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.OnlineClassChatMessages (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        SessionId UNIQUEIDENTIFIER NOT NULL,
                        SenderUserId UNIQUEIDENTIFIER NOT NULL,
                        SenderName NVARCHAR(180) NOT NULL DEFAULT '',
                        SenderRole NVARCHAR(40) NOT NULL DEFAULT 'Student',
                        IsHost BIT NOT NULL DEFAULT 0,
                        Message NVARCHAR(1000) NOT NULL DEFAULT '',
                        AttachmentUrl NVARCHAR(600) NULL,
                        AttachmentFileName NVARCHAR(300) NULL,
                        FileSizeBytes BIGINT NULL,
                        MessageType NVARCHAR(30) NOT NULL DEFAULT 'Text',
                        SentAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                        CONSTRAINT FK_OnlineClassChatMessages_Session FOREIGN KEY (SessionId) REFERENCES dbo.OnlineClassSessions(Id) ON DELETE CASCADE
                    );
                    CREATE INDEX IX_OnlineClassChatMessages_Tenant_Session_Time ON dbo.OnlineClassChatMessages (TenantId, SessionId, SentAtUtc);
                END
                IF OBJECT_ID('CoachingExamHallAllocations') IS NULL
                BEGIN
                    CREATE TABLE CoachingExamHallAllocations (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        TestId UNIQUEIDENTIFIER NOT NULL,
                        RoomId UNIQUEIDENTIFIER NULL,
                        RoomName NVARCHAR(150) NOT NULL DEFAULT '',
                        Capacity INT NOT NULL DEFAULT 30,
                        InvigilatorTeacherId UNIQUEIDENTIFIER NULL,
                        InvigilatorName NVARCHAR(200) NULL,
                        ExamStartTime NVARCHAR(30) NULL,
                        ExamEndTime NVARCHAR(30) NULL,
                        SortOrder INT NOT NULL DEFAULT 1,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                    CREATE INDEX IX_CoachingExamHallAllocations_Tenant_Test ON CoachingExamHallAllocations (TenantId, TestId);
                END
                IF OBJECT_ID('CoachingExamSeatAllocations') IS NULL
                BEGIN
                    CREATE TABLE CoachingExamSeatAllocations (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        TenantId UNIQUEIDENTIFIER NOT NULL,
                        BranchId UNIQUEIDENTIFIER NULL,
                        TestId UNIQUEIDENTIFIER NOT NULL,
                        HallAllocationId UNIQUEIDENTIFIER NOT NULL,
                        RoomId UNIQUEIDENTIFIER NULL,
                        RoomName NVARCHAR(150) NOT NULL DEFAULT '',
                        StudentId UNIQUEIDENTIFIER NOT NULL,
                        SeatNumber NVARCHAR(40) NOT NULL DEFAULT '',
                        BenchNumber INT NOT NULL DEFAULT 1,
                        AttendanceStatus NVARCHAR(30) NOT NULL DEFAULT 'Scheduled',
                        AttendanceSource NVARCHAR(30) NULL,
                        AttendanceMarkedAt DATETIMEOFFSET NULL,
                        AttendanceMarkedByUserId UNIQUEIDENTIFIER NULL,
                        UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                    );
                    CREATE UNIQUE INDEX IX_CoachingExamSeatAllocations_Test_Student ON CoachingExamSeatAllocations (TestId, StudentId);
                END");
                context.Database.ExecuteSqlRaw(@"
                    IF COL_LENGTH('CoachingExamSeatAllocations', 'AttendanceSource') IS NULL
                        ALTER TABLE CoachingExamSeatAllocations ADD AttendanceSource NVARCHAR(30) NULL;
                    IF COL_LENGTH('CoachingExamSeatAllocations', 'AttendanceMarkedAt') IS NULL
                        ALTER TABLE CoachingExamSeatAllocations ADD AttendanceMarkedAt DATETIMEOFFSET NULL;
                    IF COL_LENGTH('CoachingExamSeatAllocations', 'AttendanceMarkedByUserId') IS NULL
                        ALTER TABLE CoachingExamSeatAllocations ADD AttendanceMarkedByUserId UNIQUEIDENTIFIER NULL;");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Startup] CoachingQuestionPapers/TenantAiConfigs table creation failed: {ex.Message}");
        }

        if (!string.IsNullOrEmpty(connectionString))
        {
            // Dedicated pre-batch schema patch for Multi-Branch Licensing columns so static INSERTs below compile cleanly on existing DBs
            try
            {
                context.Database.ExecuteSqlRaw(@"
                    IF OBJECT_ID('dbo.Tenants', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'AllowMultiBranch')
                    BEGIN
                        ALTER TABLE dbo.Tenants ADD AllowMultiBranch BIT NOT NULL DEFAULT 0;
                        EXEC('UPDATE t SET AllowMultiBranch = 1 FROM Tenants t WHERE (SELECT COUNT(*) FROM Branches b WHERE b.TenantId = t.Id AND b.IsActive = 1) > 1');
                    END

                    IF OBJECT_ID('dbo.SubscriptionPlanConfigs', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SubscriptionPlanConfigs' AND COLUMN_NAME = 'AllowMultiBranchByDefault')
                    BEGIN
                        ALTER TABLE dbo.SubscriptionPlanConfigs ADD AllowMultiBranchByDefault BIT NOT NULL DEFAULT 0;
                    END

                    IF OBJECT_ID('dbo.Tenants', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'MaxBiometricDevicesLimit')
                    BEGIN
                        ALTER TABLE dbo.Tenants ADD MaxBiometricDevicesLimit INT NOT NULL DEFAULT 1;
                    END

                    IF OBJECT_ID('dbo.Tenants', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'AllowCustomerBiometricDeviceManage')
                    BEGIN
                        ALTER TABLE dbo.Tenants ADD AllowCustomerBiometricDeviceManage BIT NOT NULL DEFAULT 0;
                    END

                    IF OBJECT_ID('dbo.BiometricDevices', 'U') IS NOT NULL
                    BEGIN
                        IF COL_LENGTH('BiometricDevices', 'BackfillStatus') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillStatus NVARCHAR(40) NULL;
                        IF COL_LENGTH('BiometricDevices', 'BackfillFromDate') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillFromDate NVARCHAR(20) NULL;
                        IF COL_LENGTH('BiometricDevices', 'BackfillToDate') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillToDate NVARCHAR(20) NULL;
                        IF COL_LENGTH('BiometricDevices', 'BackfillRequestedAt') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillRequestedAt DATETIME2 NULL;
                        IF COL_LENGTH('BiometricDevices', 'BackfillCompletedAt') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillCompletedAt DATETIME2 NULL;
                        IF COL_LENGTH('BiometricDevices', 'BackfillSyncedCount') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillSyncedCount INT NULL;
                        IF COL_LENGTH('BiometricDevices', 'BackfillError') IS NULL ALTER TABLE dbo.BiometricDevices ADD BackfillError NVARCHAR(500) NULL;
                    END

                    IF OBJECT_ID('dbo.BiometricDeviceModels', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.BiometricDeviceModels (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            Brand NVARCHAR(100) NOT NULL,
                            ModelCode NVARCHAR(120) NOT NULL,
                            DisplayName NVARCHAR(250) NOT NULL,
                            SupportedModes NVARCHAR(200) NULL,
                            DefaultPort INT NOT NULL DEFAULT 80,
                            ConnectionMode NVARCHAR(100) NOT NULL DEFAULT 'ISAPI / HTTP Push',
                            ProtocolKey NVARCHAR(50) NOT NULL DEFAULT 'hikvision',
                            IsDefault BIT NOT NULL DEFAULT 0,
                            IsActive BIT NOT NULL DEFAULT 1,
                            DisplayOrder INT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE UNIQUE INDEX IX_BiometricDeviceModels_Brand_ModelCode ON dbo.BiometricDeviceModels (Brand, ModelCode);

                        EXEC(N'
                            INSERT INTO dbo.BiometricDeviceModels (Id, Brand, ModelCode, DisplayName, SupportedModes, DefaultPort, ConnectionMode, ProtocolKey, IsDefault, IsActive, DisplayOrder)
                            VALUES
                                (NEWID(), ''Hikvision'', ''DS-K1T320EFWX'', ''Hikvision DS-K1T320EFWX (Face + Fingerprint + EM RFID + Wi-Fi)'', ''Face,Fingerprint,EM RFID,Wi-Fi'', 80, ''ISAPI / HTTP Push'', ''hikvision'', 1, 1, 1),
                                (NEWID(), ''Hikvision'', ''DS-K1A802AEF'', ''Hikvision DS-K1A802AEF (Fingerprint + 125kHz EM RFID)'', ''Fingerprint,EM RFID'', 80, ''ISAPI / HTTP Push'', ''hikvision'', 0, 1, 2),
                                (NEWID(), ''Hikvision'', ''DS-K1T341AMF'', ''Hikvision DS-K1T341AMF (Face + Fingerprint + Card)'', ''Face,Fingerprint,RFID Card'', 80, ''ISAPI / HTTP Push'', ''hikvision'', 0, 1, 3);
                        ');
                    END

                    -- Auto-register any existing BiometricDevices model into BiometricDeviceModels if missing (zero data loss)
                    IF OBJECT_ID('dbo.BiometricDevices', 'U') IS NOT NULL AND OBJECT_ID('dbo.BiometricDeviceModels', 'U') IS NOT NULL
                    BEGIN
                        EXEC(N'
                            INSERT INTO dbo.BiometricDeviceModels (Id, Brand, ModelCode, DisplayName, SupportedModes, DefaultPort, ConnectionMode, ProtocolKey, IsDefault, IsActive, DisplayOrder)
                            SELECT DISTINCT NEWID(), ISNULL(NULLIF(LTRIM(RTRIM(d.Brand)), ''''), ''Biometric''), LTRIM(RTRIM(d.Model)),
                                   ISNULL(NULLIF(LTRIM(RTRIM(d.Brand)), ''''), ''Biometric'') + '' '' + LTRIM(RTRIM(d.Model)),
                                   ''Multi-Modal'', CASE WHEN d.Port > 0 THEN d.Port ELSE 80 END,
                                   ISNULL(NULLIF(LTRIM(RTRIM(d.ConnectionMode)), ''''), ''ISAPI / HTTP Push''),
                                   ''hikvision'', 0, 1, 50
                            FROM dbo.BiometricDevices d
                            WHERE d.Model IS NOT NULL AND LTRIM(RTRIM(d.Model)) <> ''''
                              AND NOT EXISTS (
                                  SELECT 1 FROM dbo.BiometricDeviceModels m
                                  WHERE LOWER(m.Brand) = LOWER(ISNULL(NULLIF(LTRIM(RTRIM(d.Brand)), ''''), ''Biometric''))
                                    AND LOWER(m.ModelCode) = LOWER(LTRIM(RTRIM(d.Model)))
                              );
                        ');
                    END
                ");
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Startup] Multi-Branch column pre-patch failed: {ex.Message}");
            }

            try
            {
                context.Database.ExecuteSqlRaw(@"
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('SchoolClasses') AND name = 'AcademicScope')
                        ALTER TABLE SchoolClasses ADD AcademicScope NVARCHAR(50) NOT NULL DEFAULT 'Both';

                    -- Purge Section C from SchoolSections across all classes (Permanent rule: sections are strictly A and B)
                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SchoolSections')
                    BEGIN
                        IF COL_LENGTH('ChatConversations', 'SectionId') IS NOT NULL
                            EXEC('UPDATE ChatConversations SET SectionId = NULL WHERE SectionId IN (SELECT Id FROM SchoolSections WHERE Name IN (''C'', ''Section C'', ''SEC-C'') OR Name LIKE ''%Section C%'')');
                        IF COL_LENGTH('Homework', 'SectionId') IS NOT NULL
                            EXEC('UPDATE Homework SET SectionId = NULL WHERE SectionId IN (SELECT Id FROM SchoolSections WHERE Name IN (''C'', ''Section C'', ''SEC-C'') OR Name LIKE ''%Section C%'')');
                        IF COL_LENGTH('StudentAttendances', 'SectionId') IS NOT NULL
                            EXEC('UPDATE StudentAttendances SET SectionId = NULL WHERE SectionId IN (SELECT Id FROM SchoolSections WHERE Name IN (''C'', ''Section C'', ''SEC-C'') OR Name LIKE ''%Section C%'')');
                        
                        -- Reassign any students from Section C to Section A of the same class
                        IF COL_LENGTH('Students', 'SectionId') IS NOT NULL
                        BEGIN
                            EXEC('UPDATE s
                            SET s.SectionId = secA.Id
                            FROM Students s
                            JOIN SchoolSections secC ON s.SectionId = secC.Id AND (secC.Name IN (''C'', ''Section C'', ''SEC-C'') OR secC.Name LIKE ''%Section C%'')
                            JOIN SchoolSections secA ON secA.ClassId = secC.ClassId AND (secA.Name IN (''A'', ''Section A'', ''SEC-A'') OR secA.Name LIKE ''%Section A%'');

                            UPDATE Students SET SectionId = NULL WHERE SectionId IN (SELECT Id FROM SchoolSections WHERE Name IN (''C'', ''Section C'', ''SEC-C'') OR Name LIKE ''%Section C%'');');
                        END

                        DELETE FROM SchoolSections WHERE Name IN ('C', 'Section C', 'SEC-C') OR Name LIKE '%Section C%';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'HasSchoolModule')
                        ALTER TABLE Tenants ADD HasSchoolModule BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'HasCoachingModule')
                        ALTER TABLE Tenants ADD HasCoachingModule BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'HasHostelModule')
                        ALTER TABLE Tenants ADD HasHostelModule BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'HasLibraryModule')
                        ALTER TABLE Tenants ADD HasLibraryModule BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'HasTransportModule')
                        ALTER TABLE Tenants ADD HasTransportModule BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'HasOrnamentsModule')
                        ALTER TABLE Tenants ADD HasOrnamentsModule BIT NOT NULL DEFAULT 0;

                    -- TransportAttendances Live Boarding & Tracking Columns
                    IF OBJECT_ID('TransportAttendances') IS NOT NULL
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TransportAttendances') AND name = 'Status')
                            ALTER TABLE TransportAttendances ADD [Status] NVARCHAR(50) NOT NULL DEFAULT 'Pending';
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TransportAttendances') AND name = 'DroppedAt')
                            ALTER TABLE TransportAttendances ADD [DroppedAt] DATETIME2 NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TransportAttendances') AND name = 'Remarks')
                            ALTER TABLE TransportAttendances ADD [Remarks] NVARCHAR(255) NULL;
                    END

                    -- StudentAttendances CaptureSource Column Expansion (Avoid Truncation)
                    IF OBJECT_ID('StudentAttendances') IS NOT NULL
                    BEGIN
                        IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('StudentAttendances') AND name = 'CaptureSource' AND max_length < 100)
                        BEGIN
                            ALTER TABLE StudentAttendances ALTER COLUMN CaptureSource NVARCHAR(50) NOT NULL;
                        END
                    END

                    -- UPI Dynamic QR & Online Fee Collection Columns
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'UpiId')
                        ALTER TABLE Tenants ADD UpiId NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'UpiMerchantName')
                        ALTER TABLE Tenants ADD UpiMerchantName NVARCHAR(200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'UpiMerchantCode')
                        ALTER TABLE Tenants ADD UpiMerchantCode NVARCHAR(20) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'UpiQrEnabled')
                        ALTER TABLE Tenants ADD UpiQrEnabled BIT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'UpiAutoVerify')
                        ALTER TABLE Tenants ADD UpiAutoVerify BIT NOT NULL DEFAULT 1;

                    -- Company Settlement Bank Account Columns
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'BankName')
                        ALTER TABLE Tenants ADD BankName NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'BankAccountNumber')
                        ALTER TABLE Tenants ADD BankAccountNumber NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'BankIfscCode')
                        ALTER TABLE Tenants ADD BankIfscCode NVARCHAR(20) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'BankAccountHolderName')
                        ALTER TABLE Tenants ADD BankAccountHolderName NVARCHAR(200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'BankAccountType')
                        ALTER TABLE Tenants ADD BankAccountType NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'BankBranch')
                        ALTER TABLE Tenants ADD BankBranch NVARCHAR(150) NULL;

                    -- Institute / Tenant profile & contact columns
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'Email')
                        ALTER TABLE Tenants ADD Email NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'City')
                        ALTER TABLE Tenants ADD City NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'State')
                        ALTER TABLE Tenants ADD State NVARCHAR(100) NULL;

                    -- Student Structured Address Columns
                    IF OBJECT_ID('Students') IS NOT NULL
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'Country')
                            ALTER TABLE Students ADD Country NVARCHAR(100) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'State')
                            ALTER TABLE Students ADD State NVARCHAR(100) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'District')
                            ALTER TABLE Students ADD District NVARCHAR(120) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'Block')
                            ALTER TABLE Students ADD Block NVARCHAR(120) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'CityOrVillage')
                            ALTER TABLE Students ADD CityOrVillage NVARCHAR(150) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'PinCode')
                            ALTER TABLE Students ADD PinCode NVARCHAR(20) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'HouseStreet')
                            ALTER TABLE Students ADD HouseStreet NVARCHAR(255) NULL;
                    END

                    IF OBJECT_ID('FeeInvoices') IS NOT NULL
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'CreatedByName')
                            ALTER TABLE FeeInvoices ADD CreatedByName NVARCHAR(150) NULL;
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'Pincode')
                        ALTER TABLE Tenants ADD Pincode NVARCHAR(20) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'Website')
                        ALTER TABLE Tenants ADD Website NVARCHAR(200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'AffiliationNumber')
                        ALTER TABLE Tenants ADD AffiliationNumber NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'EstablishedYear')
                        ALTER TABLE Tenants ADD EstablishedYear NVARCHAR(20) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'OfficialSeal')
                        ALTER TABLE Tenants ADD OfficialSeal NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'DigitalSignature')
                        ALTER TABLE Tenants ADD DigitalSignature NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'OfficialSealsJson')
                        ALTER TABLE Tenants ADD OfficialSealsJson NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'DigitalSignaturesJson')
                        ALTER TABLE Tenants ADD DigitalSignaturesJson NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tenants') AND name = 'AllowMultiBranch')
                    BEGIN
                        ALTER TABLE Tenants ADD AllowMultiBranch BIT NOT NULL DEFAULT 0;
                        EXEC('UPDATE t SET AllowMultiBranch = 1 FROM Tenants t WHERE (SELECT COUNT(*) FROM Branches b WHERE b.TenantId = t.Id AND b.IsActive = 1) > 1');
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'UpiId')
                        ALTER TABLE Branches ADD UpiId NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'UpiMerchantName')
                        ALTER TABLE Branches ADD UpiMerchantName NVARCHAR(200) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'BankName')
                        ALTER TABLE Branches ADD BankName NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'BankAccountNumber')
                        ALTER TABLE Branches ADD BankAccountNumber NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'BankIfscCode')
                        ALTER TABLE Branches ADD BankIfscCode NVARCHAR(20) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'BankAccountHolderName')
                        ALTER TABLE Branches ADD BankAccountHolderName NVARCHAR(200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'BankAccountType')
                        ALTER TABLE Branches ADD BankAccountType NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'BankBranch')
                        ALTER TABLE Branches ADD BankBranch NVARCHAR(150) NULL;

                    -- Branch contact & location columns
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'Email')
                        ALTER TABLE Branches ADD Email NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'City')
                        ALTER TABLE Branches ADD City NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'State')
                        ALTER TABLE Branches ADD State NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Branches') AND name = 'Pincode')
                        ALTER TABLE Branches ADD Pincode NVARCHAR(20) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'UpiRrn')
                        ALTER TABLE FeePayments ADD UpiRrn NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'PayerVpa')
                        ALTER TABLE FeePayments ADD PayerVpa NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'PayerName')
                        ALTER TABLE FeePayments ADD PayerName NVARCHAR(200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'PayerPhone')
                        ALTER TABLE FeePayments ADD PayerPhone NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'OnlinePaymentStatus')
                        ALTER TABLE FeePayments ADD OnlinePaymentStatus NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'VerifiedBy')
                        ALTER TABLE FeePayments ADD VerifiedBy NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'VerifiedAt')
                        ALTER TABLE FeePayments ADD VerifiedAt DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'AdvanceDepositAmount')
                        ALTER TABLE FeePayments ADD AdvanceDepositAmount DECIMAL(18,2) NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeePayments') AND name = 'IsAdvanceAdjustment')
                        ALTER TABLE FeePayments ADD IsAdvanceAdjustment BIT NOT NULL DEFAULT 0;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'AdvanceAdjustedAmount')
                        ALTER TABLE FeeInvoices ADD AdvanceAdjustedAmount DECIMAL(18,2) NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'AdvanceAdjustedFromReceipt')
                        ALTER TABLE FeeInvoices ADD AdvanceAdjustedFromReceipt NVARCHAR(100) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'AdvanceBalance')
                        ALTER TABLE Students ADD AdvanceBalance DECIMAL(18,2) NOT NULL DEFAULT 0;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoiceItems') AND name = 'Description')
                        ALTER TABLE FeeInvoiceItems ADD Description NVARCHAR(300) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoiceItems') AND name = 'TargetMonthKey')
                        ALTER TABLE FeeInvoiceItems ADD TargetMonthKey NVARCHAR(7) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'ActiveSessionId')
                        ALTER TABLE Users ADD ActiveSessionId NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'LastActiveAt')
                        ALTER TABLE Users ADD LastActiveAt DATETIME2 NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'LeavingDate')
                        ALTER TABLE Students ADD LeavingDate DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'LeavingReason')
                        ALTER TABLE Students ADD LeavingReason NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'TCNumber')
                        ALTER TABLE Students ADD TCNumber NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'AadhaarNumber')
                        ALTER TABLE Students ADD AadhaarNumber NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'PenNumber')
                        ALTER TABLE Students ADD PenNumber NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'ApaarId')
                        ALTER TABLE Students ADD ApaarId NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'Category')
                        ALTER TABLE Students ADD Category NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'Religion')
                        ALTER TABLE Students ADD Religion NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'EmergencyContactName')
                        ALTER TABLE Students ADD EmergencyContactName NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'EmergencyContactPhone')
                        ALTER TABLE Students ADD EmergencyContactPhone NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'PreviousSchoolName')
                        ALTER TABLE Students ADD PreviousSchoolName NVARCHAR(200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'PreviousBoard')
                        ALTER TABLE Students ADD PreviousBoard NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'IsDeleted')
                        ALTER TABLE Students ADD IsDeleted BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'DeletedAt')
                        ALTER TABLE Students ADD DeletedAt DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'DeletedBy')
                        ALTER TABLE Students ADD DeletedBy UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'CoachingJoiningDate')
                        ALTER TABLE Students ADD CoachingJoiningDate DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'IsSuspended')
                        ALTER TABLE Students ADD IsSuspended BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'SuspendedFromDate')
                        ALTER TABLE Students ADD SuspendedFromDate DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'SuspendedUntilDate')
                        ALTER TABLE Students ADD SuspendedUntilDate DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'SuspensionReason')
                        ALTER TABLE Students ADD SuspensionReason NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'SuspensionRemarks')
                        ALTER TABLE Students ADD SuspensionRemarks NVARCHAR(500) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'PauseFeesDuringSuspension')
                        ALTER TABLE Students ADD PauseFeesDuringSuspension BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'SuspendedByUserId')
                        ALTER TABLE Students ADD SuspendedByUserId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'ResumedAt')
                        ALTER TABLE Students ADD ResumedAt DATETIME2 NULL;

                    -- Tests table schema updates for School Examination support
                    IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'BatchId' AND is_nullable = 0)
                        ALTER TABLE Tests ALTER COLUMN BatchId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'ClassId')
                        ALTER TABLE Tests ADD ClassId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'SectionId')
                        ALTER TABLE Tests ADD SectionId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'ExamType')
                        ALTER TABLE Tests ADD ExamType NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'AcademicYear')
                        ALTER TABLE Tests ADD AcademicYear NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'PassingMarks')
                        ALTER TABLE Tests ADD PassingMarks DECIMAL(18,2) NOT NULL DEFAULT 33;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'EvaluatorTeacherId')
                        ALTER TABLE Tests ADD EvaluatorTeacherId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'EvaluationStatus')
                        ALTER TABLE Tests ADD EvaluationStatus NVARCHAR(50) NOT NULL DEFAULT 'Scheduled';
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'EvaluationDueDate')
                        ALTER TABLE Tests ADD EvaluationDueDate DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'TotalCopiesIssued')
                        ALTER TABLE Tests ADD TotalCopiesIssued INT NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'CopiesSubmittedDate')
                        ALTER TABLE Tests ADD CopiesSubmittedDate DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'IsMarksLocked')
                        ALTER TABLE Tests ADD IsMarksLocked BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'MarksLockedAt')
                        ALTER TABLE Tests ADD MarksLockedAt DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'MarksLockedBy')
                        ALTER TABLE Tests ADD MarksLockedBy NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Tests') AND name = 'EvaluationRemarks')
                        ALTER TABLE Tests ADD EvaluationRemarks NVARCHAR(MAX) NULL;
                    ELSE
                        ALTER TABLE Tests ALTER COLUMN EvaluationRemarks NVARCHAR(MAX) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'ClassId')
                        ALTER TABLE FeeInvoices ADD ClassId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'SectionId')
                        ALTER TABLE FeeInvoices ADD SectionId UNIQUEIDENTIFIER NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'ClassName')
                        ALTER TABLE FeeInvoices ADD ClassName NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('FeeInvoices') AND name = 'SectionName')
                        ALTER TABLE FeeInvoices ADD SectionName NVARCHAR(50) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('StudentAttendances') AND name = 'CheckInTime')
                        ALTER TABLE StudentAttendances ADD CheckInTime NVARCHAR(20) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('StudentAttendances') AND name = 'CheckOutTime')
                        ALTER TABLE StudentAttendances ADD CheckOutTime NVARCHAR(20) NULL;

                    IF OBJECT_ID('dbo.AttendanceSettings', 'U') IS NOT NULL
                    BEGIN
                        IF COL_LENGTH('dbo.AttendanceSettings', 'BranchId') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [BranchId] UNIQUEIDENTIFIER NULL;
                        IF COL_LENGTH('dbo.AttendanceSettings', 'HostelMode') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [HostelMode] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_HostelMode] DEFAULT ('Both');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'TeacherShiftStartTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [TeacherShiftStartTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_TeacherShiftStartTime] DEFAULT ('08:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'TeacherShiftEndTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [TeacherShiftEndTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_TeacherShiftEndTime] DEFAULT ('17:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'TeacherGracePeriodMinutes') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [TeacherGracePeriodMinutes] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_TeacherGracePeriodMinutes] DEFAULT (15);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'TeacherHalfDayThresholdMinutes') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [TeacherHalfDayThresholdMinutes] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_TeacherHalfDayThresholdMinutes] DEFAULT (240);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'TeacherAllowedLateDaysPerMonth') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [TeacherAllowedLateDaysPerMonth] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_TeacherAllowedLateDaysPerMonth] DEFAULT (3);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'StudentShiftStartTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [StudentShiftStartTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_StudentShiftStartTime] DEFAULT ('08:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'StudentShiftEndTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [StudentShiftEndTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_StudentShiftEndTime] DEFAULT ('14:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'StudentGracePeriodMinutes') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [StudentGracePeriodMinutes] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_StudentGracePeriodMinutes] DEFAULT (15);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'StudentHalfDayThresholdMinutes') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [StudentHalfDayThresholdMinutes] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_StudentHalfDayThresholdMinutes] DEFAULT (240);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'StudentAllowedLateDaysPerMonth') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [StudentAllowedLateDaysPerMonth] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_StudentAllowedLateDaysPerMonth] DEFAULT (3);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'TeacherWeeklyOffPattern') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [TeacherWeeklyOffPattern] NVARCHAR(50) NOT NULL CONSTRAINT [DF_AttendanceSettings_TeacherWeeklyOffPattern] DEFAULT ('SundayOnly');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'StudentWeeklyOffPattern') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [StudentWeeklyOffPattern] NVARCHAR(50) NOT NULL CONSTRAINT [DF_AttendanceSettings_StudentWeeklyOffPattern] DEFAULT ('SundayOnly');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingMode') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingMode] NVARCHAR(50) NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingMode] DEFAULT ('Both');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingWeeklyOffPattern') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingWeeklyOffPattern] NVARCHAR(50) NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingWeeklyOffPattern] DEFAULT ('SundayOnly');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingMorningStartTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingMorningStartTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingMorningStartTime] DEFAULT ('07:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingMorningEndTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingMorningEndTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingMorningEndTime] DEFAULT ('10:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingMorningGraceMinutes') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingMorningGraceMinutes] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingMorningGraceMinutes] DEFAULT (15);
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingEveningStartTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingEveningStartTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingEveningStartTime] DEFAULT ('16:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingEveningEndTime') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingEveningEndTime] NVARCHAR(20) NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingEveningEndTime] DEFAULT ('19:00');
                        IF COL_LENGTH('dbo.AttendanceSettings', 'CoachingEveningGraceMinutes') IS NULL
                            ALTER TABLE [dbo].[AttendanceSettings] ADD [CoachingEveningGraceMinutes] INT NOT NULL CONSTRAINT [DF_AttendanceSettings_CoachingEveningGraceMinutes] DEFAULT (15);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentPromotionHistories')
                    BEGIN
                        CREATE TABLE StudentPromotionHistories (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            FromClassId UNIQUEIDENTIFIER NOT NULL,
                            FromSectionId UNIQUEIDENTIFIER NULL,
                            FromRollNumber NVARCHAR(MAX) NULL,
                            FromAcademicYear NVARCHAR(MAX) NOT NULL,
                            ToClassId UNIQUEIDENTIFIER NOT NULL,
                            ToSectionId UNIQUEIDENTIFIER NULL,
                            ToRollNumber NVARCHAR(MAX) NULL,
                            ToAcademicYear NVARCHAR(MAX) NOT NULL,
                            ResultStatus NVARCHAR(MAX) NOT NULL,
                            PromotionDate DATETIME2 NOT NULL,
                            PromotedBy NVARCHAR(MAX) NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'ExamSettings')
                    BEGIN
                        CREATE TABLE ExamSettings (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            PassingPercentage DECIMAL(5,2) NOT NULL DEFAULT 33.00,
                            MaxCompartmentSubjects INT NOT NULL DEFAULT 2,
                            AllowGraceMarks BIT NOT NULL DEFAULT 1,
                            MaxGraceMarks INT NOT NULL DEFAULT 5,
                            SchoolAffiliationNumber NVARCHAR(MAX) NULL,
                            PrincipalSignTitle NVARCHAR(MAX) NULL,
                            ClassTeacherSignTitle NVARCHAR(MAX) NULL,
                            ResultDeclarationNote NVARCHAR(MAX) NULL,
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END
                    ELSE
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('ExamSettings') AND name = 'ActiveAcademicYear')
                        BEGIN
                            ALTER TABLE ExamSettings ADD ActiveAcademicYear NVARCHAR(50) NOT NULL DEFAULT '2025-2026';
                            ALTER TABLE ExamSettings ADD NextAcademicYear NVARCHAR(50) NOT NULL DEFAULT '2026-2027';
                            ALTER TABLE ExamSettings ADD AvailableAcademicYears NVARCHAR(MAX) NOT NULL DEFAULT '2024-2025,2025-2026,2026-2027,2027-2028';
                            ALTER TABLE ExamSettings ADD AvailableExamTypes NVARCHAR(MAX) NOT NULL DEFAULT 'Unit Test 1,Unit Test 2,Quarterly Exam,Half Yearly Exam,Pre-Board Exam,Annual Exam';
                            ALTER TABLE ExamSettings ADD EvaluationDueDays INT NOT NULL DEFAULT 7;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('ExamSettings') AND name = 'OfficialSealUrl')
                            ALTER TABLE ExamSettings ADD OfficialSealUrl NVARCHAR(MAX) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('ExamSettings') AND name = 'PrincipalSignatureUrl')
                            ALTER TABLE ExamSettings ADD PrincipalSignatureUrl NVARCHAR(MAX) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AutomationSettings')
                    BEGIN
                        CREATE TABLE AutomationSettings (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            WhatsAppFeeReceiptsEnabled BIT NOT NULL DEFAULT 1,
                            DailyAbsenteeAlertEnabled BIT NOT NULL DEFAULT 1,
                            DailyAbsenteeAlertTime NVARCHAR(10) NOT NULL DEFAULT '10:30',
                            LastAbsenteeAlertDate DATETIME2 NULL,
                            FeeDueRemindersEnabled BIT NOT NULL DEFAULT 1,
                            FeeDueDaysPrior INT NOT NULL DEFAULT 3,
                            LastFeeReminderDate DATETIME2 NULL,
                            BiometricSyncEnabled BIT NOT NULL DEFAULT 1,
                            LastBiometricSyncAt DATETIME2 NULL,
                            LateFeeAutoComputeEnabled BIT NOT NULL DEFAULT 1,
                            LateFeeDailyRate DECIMAL(18,2) NOT NULL DEFAULT 10,
                            LateFeeGraceDays INT NOT NULL DEFAULT 5,
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoPilotFeeInvoicingEnabled' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD AutoPilotFeeInvoicingEnabled BIT NOT NULL DEFAULT 0;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoPilotInvoicingDayOfMonth' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD AutoPilotInvoicingDayOfMonth INT NOT NULL DEFAULT 25;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoPilotInvoicingTime' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD AutoPilotInvoicingTime NVARCHAR(10) NOT NULL CONSTRAINT DF_AutomationSettings_AutoPilotInvoicingTime DEFAULT '22:00';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LastAutoPilotInvoicingRun' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD LastAutoPilotInvoicingRun DATETIME2 NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AdmissionCutoffDay' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD AdmissionCutoffDay INT NOT NULL DEFAULT 20;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AdmissionRolloverPolicy' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD AdmissionRolloverPolicy NVARCHAR(50) NOT NULL DEFAULT 'NextMonthFull';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FinancialYearStartMonth' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FinancialYearStartMonth INT NOT NULL DEFAULT 4;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueVoiceNoteEnabled' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueVoiceNoteEnabled BIT NOT NULL DEFAULT 1;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueReminderDayOfMonth' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueReminderDayOfMonth INT NOT NULL DEFAULT 10;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueVoiceGender' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueVoiceGender NVARCHAR(50) NOT NULL DEFAULT 'Female';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppCloudApiToken' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppCloudApiToken NVARCHAR(MAX) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppPhoneNumberId' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppPhoneNumberId NVARCHAR(100) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppBusinessAccountId' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppBusinessAccountId NVARCHAR(100) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueReminderStartDay' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueReminderStartDay INT NOT NULL CONSTRAINT DF_AutomationSettings_FeeDueReminderStartDay DEFAULT 5;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueReminderEndDay' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueReminderEndDay INT NOT NULL CONSTRAINT DF_AutomationSettings_FeeDueReminderEndDay DEFAULT 10;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppDailyMessageLimit' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppDailyMessageLimit INT NOT NULL CONSTRAINT DF_AutomationSettings_WhatsAppDailyMessageLimit DEFAULT 250;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReminderTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReminderTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReminderTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReminderTemplateLanguage NVARCHAR(20) NULL CONSTRAINT DF_AutomationSettings_WhatsAppFeeReminderTemplateLanguage DEFAULT 'en';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppAbsentAlertTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppAbsentAlertTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppAbsentAlertTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppAbsentAlertTemplateLanguage NVARCHAR(20) NULL CONSTRAINT DF_AutomationSettings_WhatsAppAbsentAlertTemplateLanguage DEFAULT 'en';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReceiptTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReceiptTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReceiptTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReceiptTemplateLanguage NVARCHAR(20) NULL CONSTRAINT DF_AutomationSettings_WhatsAppFeeReceiptTemplateLanguage DEFAULT 'en';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReceiptLinkTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReceiptLinkTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeDueVoiceTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeDueVoiceTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppAutoPilotInvoiceTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppAutoPilotInvoiceTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppAutoPilotInvoiceTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppAutoPilotInvoiceTemplateLanguage NVARCHAR(20) NULL CONSTRAINT DF_AutomationSettings_WhatsAppAutoPilotInvoiceTemplateLanguage DEFAULT 'en';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReceiptLinkEnabled' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReceiptLinkEnabled BIT NOT NULL CONSTRAINT DF_AutomationSettings_WhatsAppFeeReceiptLinkEnabled DEFAULT 1;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppAutoPilotInvoiceAlertEnabled' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppAutoPilotInvoiceAlertEnabled BIT NOT NULL CONSTRAINT DF_AutomationSettings_WhatsAppAutoPilotInvoiceAlertEnabled DEFAULT 1;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeDueVoiceTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeDueVoiceTemplateLanguage NVARCHAR(20) NULL DEFAULT 'en';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppDemandBillOnPrintEnabled' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppDemandBillOnPrintEnabled BIT NOT NULL CONSTRAINT DF_AutomationSettings_WhatsAppDemandBillOnPrintEnabled DEFAULT 0;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppDemandBillTemplateName' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppDemandBillTemplateName NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppDemandBillTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppDemandBillTemplateLanguage NVARCHAR(20) NULL CONSTRAINT DF_AutomationSettings_WhatsAppDemandBillTemplateLanguage DEFAULT 'en';
                    END

                    -- Google Calendar Per-Tenant Integration Columns
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarEnabled' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarEnabled BIT NOT NULL CONSTRAINT DF_AutomationSettings_GoogleCalendarEnabled DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarClientId' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarClientId NVARCHAR(300) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarClientSecret' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarClientSecret NVARCHAR(300) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarId' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarId NVARCHAR(300) NULL CONSTRAINT DF_AutomationSettings_GoogleCalendarId DEFAULT 'primary';
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarRefreshToken' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarRefreshToken NVARCHAR(1200) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarAccessToken' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarAccessToken NVARCHAR(2500) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarTokenExpiryUtc' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarTokenExpiryUtc DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarAutoSyncOnDayClose' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarAutoSyncOnDayClose BIT NOT NULL CONSTRAINT DF_AutomationSettings_GoogleCalendarAutoSync DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarLastSyncAt' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarLastSyncAt DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'GoogleCalendarLastSyncStatus' AND object_id = OBJECT_ID('AutomationSettings'))
                        ALTER TABLE AutomationSettings ADD GoogleCalendarLastSyncStatus NVARCHAR(500) NULL;

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'WhatsAppFeeReceiptLinkTemplateLanguage' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD WhatsAppFeeReceiptLinkTemplateLanguage NVARCHAR(20) NULL CONSTRAINT DF_AutomationSettings_WhatsAppFeeReceiptLinkTemplateLanguage DEFAULT 'en';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'SkipSundaysForWhatsApp' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD SkipSundaysForWhatsApp BIT NOT NULL CONSTRAINT DF_AutomationSettings_SkipSundaysForWhatsApp DEFAULT 1;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LateFineMode' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD LateFineMode NVARCHAR(50) NOT NULL CONSTRAINT DF_AutomationSettings_LateFineMode DEFAULT 'MonthlySlab';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LateFineDueCutoffDay' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD LateFineDueCutoffDay INT NOT NULL CONSTRAINT DF_AutomationSettings_LateFineDueCutoffDay DEFAULT 10;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LateFineAmount' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD LateFineAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_AutomationSettings_LateFineAmount DEFAULT 50.00;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ReceiptFooterNoteEnglish' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD ReceiptFooterNoteEnglish NVARCHAR(MAX) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ReceiptFooterNoteHindi' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD ReceiptFooterNoteHindi NVARCHAR(MAX) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ShowFooterNoteOnReceipt' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD ShowFooterNoteOnReceipt BIT NOT NULL CONSTRAINT DF_AutomationSettings_ShowFooterNoteOnReceipt DEFAULT 1;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ShowFooterNoteOnDueSlip' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD ShowFooterNoteOnDueSlip BIT NOT NULL CONSTRAINT DF_AutomationSettings_ShowFooterNoteOnDueSlip DEFAULT 1;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueReminderStartTime' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueReminderStartTime NVARCHAR(10) NOT NULL CONSTRAINT DF_AutomationSettings_FeeDueReminderStartTime DEFAULT '09:00';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueReminderEndTime' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueReminderEndTime NVARCHAR(10) NOT NULL CONSTRAINT DF_AutomationSettings_FeeDueReminderEndTime DEFAULT '11:00';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FeeDueReminderFrequencyMode' AND object_id = OBJECT_ID('AutomationSettings'))
                    BEGIN
                        ALTER TABLE AutomationSettings ADD FeeDueReminderFrequencyMode NVARCHAR(32) NOT NULL CONSTRAINT DF_AutomationSettings_FeeDueReminderFrequencyMode DEFAULT 'OncePerWindow';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'MetaMessageId' AND object_id = OBJECT_ID('WhatsAppLogs'))
                    BEGIN
                        ALTER TABLE WhatsAppLogs ADD MetaMessageId NVARCHAR(160) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'DeliveryState' AND object_id = OBJECT_ID('WhatsAppLogs'))
                    BEGIN
                        ALTER TABLE WhatsAppLogs ADD DeliveryState NVARCHAR(32) NOT NULL CONSTRAINT DF_WhatsAppLogs_DeliveryState DEFAULT 'Accepted';
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'FailureReason' AND object_id = OBJECT_ID('WhatsAppLogs'))
                    BEGIN
                        ALTER TABLE WhatsAppLogs ADD FailureReason NVARCHAR(500) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'DeliveryUpdatedAt' AND object_id = OBJECT_ID('WhatsAppLogs'))
                    BEGIN
                        ALTER TABLE WhatsAppLogs ADD DeliveryUpdatedAt DATETIME2 NULL;
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'FeeInvoices')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LastReminderSentAt' AND object_id = OBJECT_ID('FeeInvoices'))
                        BEGIN
                            ALTER TABLE FeeInvoices ADD LastReminderSentAt DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LastReminderStatus' AND object_id = OBJECT_ID('FeeInvoices'))
                        BEGIN
                            ALTER TABLE FeeInvoices ADD LastReminderStatus NVARCHAR(32) NULL;
                        END
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'FeeMonthExemptions')
                    BEGIN
                        CREATE TABLE FeeMonthExemptions (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            ClassId UNIQUEIDENTIFIER NULL,
                            BatchId UNIQUEIDENTIFIER NULL,
                            ScopeMode NVARCHAR(24) NOT NULL DEFAULT 'all',
                            [Year] INT NOT NULL,
                            [Month] INT NOT NULL,
                            WaiverScope NVARCHAR(32) NOT NULL DEFAULT 'FullMonth',
                            DiscountPercent DECIMAL(5,2) NOT NULL DEFAULT 100.00,
                            ExemptedHeadIdsJson NVARCHAR(MAX) NULL,
                            InvoiceAction NVARCHAR(32) NOT NULL DEFAULT 'CancelUnpaid',
                            CreditPaidToAdvance BIT NOT NULL DEFAULT 1,
                            Reason NVARCHAR(300) NOT NULL,
                            AffectedInvoicesCount INT NOT NULL DEFAULT 0,
                            TotalWaivedAmount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            AdvanceCreditedStudentsCount INT NOT NULL DEFAULT 0,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedBy NVARCHAR(120) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            RevertedAt DATETIME2 NULL,
                            RevertedBy NVARCHAR(120) NULL
                        );
                        CREATE INDEX IX_FeeMonthExemptions_Tenant_YearMonth ON FeeMonthExemptions (TenantId, [Year], [Month], IsActive);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentFeeOverrides')
                    BEGIN
                        CREATE TABLE StudentFeeOverrides (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            FeeHeadId UNIQUEIDENTIFIER NOT NULL,
                            CustomAmount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            ApplicableFrom DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            ApplicableTo DATETIME2 NULL,
                            Status NVARCHAR(32) NOT NULL DEFAULT 'Active',
                            ApprovedBy NVARCHAR(160) NULL,
                            Remarks NVARCHAR(400) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NULL
                        );
                        CREATE INDEX IX_StudentFeeOverrides_Tenant_Student ON StudentFeeOverrides (TenantId, StudentId, Status);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AdmissionOfferCampaigns')
                    BEGIN
                        CREATE TABLE AdmissionOfferCampaigns (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Title NVARCHAR(200) NOT NULL,
                            PromoCode NVARCHAR(64) NULL,
                            Description NVARCHAR(500) NULL,
                            ApproachType NVARCHAR(40) NOT NULL DEFAULT 'DateRangeWaiver',
                            ScopeMode NVARCHAR(24) NOT NULL DEFAULT 'all',
                            TargetClassIdsJson NVARCHAR(MAX) NULL,
                            TargetBatchIdsJson NVARCHAR(MAX) NULL,
                            EligibleAdmissionType NVARCHAR(40) NOT NULL DEFAULT 'NewAdmissionOnly',
                            OfferStartDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            OfferEndDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            MaxSeatsLimit INT NULL,
                            RedeemedCount INT NOT NULL DEFAULT 0,
                            StackableWithSibling BIT NOT NULL DEFAULT 0,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedBy NVARCHAR(160) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NULL
                        );
                        CREATE INDEX IX_AdmissionOfferCampaigns_Tenant_Active ON AdmissionOfferCampaigns (TenantId, IsActive, OfferStartDate, OfferEndDate);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AdmissionOfferSlabs')
                    BEGIN
                        CREATE TABLE AdmissionOfferSlabs (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            CampaignId UNIQUEIDENTIFIER NOT NULL,
                            SlabOrder INT NOT NULL DEFAULT 1,
                            SlabName NVARCHAR(160) NOT NULL DEFAULT 'Standard Offer',
                            SlabFromDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            SlabToDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            FeeHeadId UNIQUEIDENTIFIER NULL,
                            DiscountMode NVARCHAR(32) NOT NULL DEFAULT 'Percentage',
                            DiscountValue DECIMAL(18,2) NOT NULL DEFAULT 100.00,
                            DurationScope NVARCHAR(32) NOT NULL DEFAULT 'AdmissionMonthOnly',
                            FreeMonthsCount INT NOT NULL DEFAULT 1,
                            CONSTRAINT FK_AdmissionOfferSlabs_Campaign FOREIGN KEY (CampaignId) REFERENCES AdmissionOfferCampaigns(Id) ON DELETE CASCADE
                        );
                        CREATE INDEX IX_AdmissionOfferSlabs_Campaign ON AdmissionOfferSlabs (CampaignId, SlabOrder);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AdmissionOfferRedemptions')
                    BEGIN
                        CREATE TABLE AdmissionOfferRedemptions (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            CampaignId UNIQUEIDENTIFIER NULL,
                            SlabId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            ApproachType NVARCHAR(40) NOT NULL DEFAULT 'DateRangeWaiver',
                            CampaignTitle NVARCHAR(200) NOT NULL,
                            SlabName NVARCHAR(160) NULL,
                            FeeHeadId UNIQUEIDENTIFIER NULL,
                            FeeHeadName NVARCHAR(160) NULL,
                            DiscountMode NVARCHAR(32) NOT NULL DEFAULT 'Percentage',
                            DiscountValue DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            DurationScope NVARCHAR(32) NOT NULL DEFAULT 'AdmissionMonthOnly',
                            FreeMonthsCount INT NOT NULL DEFAULT 1,
                            AdmissionDate DATETIME2 NOT NULL,
                            ApplicableFrom DATETIME2 NOT NULL,
                            ApplicableTo DATETIME2 NULL,
                            EstimatedFirstBillSavings DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            IsCustomDeskOffer BIT NOT NULL DEFAULT 0,
                            GeneratedConcessionIdsJson NVARCHAR(MAX) NULL,
                            AppliedBy NVARCHAR(160) NULL,
                            RedeemedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_AdmissionOfferRedemptions_Tenant_Campaign ON AdmissionOfferRedemptions (TenantId, CampaignId, RedeemedAt DESC);
                        CREATE INDEX IX_AdmissionOfferRedemptions_Student ON AdmissionOfferRedemptions (StudentId);
                    END

                    -- Cheque Tracking & Cashier Daily Closing Additive Migrations
                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'FeePayments')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ChequeNumber' AND object_id = OBJECT_ID('FeePayments'))
                            ALTER TABLE FeePayments ADD ChequeNumber NVARCHAR(64) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ChequeBankName' AND object_id = OBJECT_ID('FeePayments'))
                            ALTER TABLE FeePayments ADD ChequeBankName NVARCHAR(120) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ChequeStatus' AND object_id = OBJECT_ID('FeePayments'))
                            ALTER TABLE FeePayments ADD ChequeStatus NVARCHAR(32) NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ChequeClearedAt' AND object_id = OBJECT_ID('FeePayments'))
                            ALTER TABLE FeePayments ADD ChequeClearedAt DATETIME2 NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'CashierDayClosings')
                    BEGIN
                        CREATE TABLE CashierDayClosings (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            ClosingDateIst DATETIME2 NOT NULL,
                            ClosedByName NVARCHAR(160) NOT NULL,
                            ClosedByUserId UNIQUEIDENTIFIER NULL,
                            SystemCashTotal DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            SystemUpiTotal DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            SystemBankTotal DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            SystemChequeTotal DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            SystemLibraryFineTotal DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            SystemTotalCollected DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            ReceiptsCount INT NOT NULL DEFAULT 0,
                            PhysicalCashCounted DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            VarianceAmount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            DenominationBreakdownJson NVARCHAR(MAX) NULL,
                            HandedOverTo NVARCHAR(160) NULL,
                            Remarks NVARCHAR(500) NULL,
                            Status NVARCHAR(32) NOT NULL DEFAULT 'Submitted',
                            VerifiedByName NVARCHAR(160) NULL,
                            VerifiedAt DATETIME2 NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_CashierDayClosings_Tenant_Date ON CashierDayClosings (TenantId, ClosingDateIst DESC);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentFeeRefunds')
                    BEGIN
                        CREATE TABLE StudentFeeRefunds (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            VoucherNumber NVARCHAR(64) NOT NULL,
                            RefundType NVARCHAR(32) NOT NULL DEFAULT 'AdvanceBalance',
                            Amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            RefundMode NVARCHAR(32) NOT NULL DEFAULT 'Cash',
                            TransactionRef NVARCHAR(128) NULL,
                            RecipientName NVARCHAR(160) NULL,
                            Reason NVARCHAR(500) NOT NULL DEFAULT '',
                            RefundedBy NVARCHAR(160) NOT NULL DEFAULT '',
                            RefundDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NULL,
                            IsDeleted BIT NOT NULL DEFAULT 0
                        );
                        CREATE INDEX IX_StudentFeeRefunds_Tenant_Date ON StudentFeeRefunds (TenantId, RefundDate DESC);
                        CREATE INDEX IX_StudentFeeRefunds_StudentId ON StudentFeeRefunds (StudentId);
                    END

                    -- Teacher Module Hybrid School & Login Migrations
                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SchoolSections') AND NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ClassTeacherId' AND object_id = OBJECT_ID('SchoolSections'))
                    BEGIN
                        ALTER TABLE SchoolSections ADD ClassTeacherId UNIQUEIDENTIFIER NULL;
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'Teachers') AND NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'UserId' AND object_id = OBJECT_ID('Teachers'))
                    BEGIN
                        ALTER TABLE Teachers ADD UserId UNIQUEIDENTIFIER NULL;
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'Teachers') AND NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'UpiId' AND object_id = OBJECT_ID('Teachers'))
                    BEGIN
                        ALTER TABLE Teachers ADD UpiId NVARCHAR(120) NULL;
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherBatchAssignments')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ClassId' AND object_id = OBJECT_ID('TeacherBatchAssignments'))
                        BEGIN
                            ALTER TABLE TeacherBatchAssignments ADD ClassId UNIQUEIDENTIFIER NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'SectionId' AND object_id = OBJECT_ID('TeacherBatchAssignments'))
                        BEGIN
                            ALTER TABLE TeacherBatchAssignments ADD SectionId UNIQUEIDENTIFIER NULL;
                        END
                        ALTER TABLE TeacherBatchAssignments ALTER COLUMN BatchId UNIQUEIDENTIFIER NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherFnFSettlements')
                    BEGIN
                        CREATE TABLE TeacherFnFSettlements (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            TeacherId UNIQUEIDENTIFIER NOT NULL,
                            ResignationDate DATETIME2 NOT NULL,
                            LastWorkingDate DATETIME2 NOT NULL,
                            ReasonForLeaving NVARCHAR(MAX) NOT NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            AcademicClearance BIT NOT NULL DEFAULT 1,
                            LibraryClearance BIT NOT NULL DEFAULT 1,
                            AssetClearance BIT NOT NULL DEFAULT 1,
                            HostelClearance BIT NOT NULL DEFAULT 1,
                            AllClearancesApproved BIT NOT NULL DEFAULT 1,
                            ClearanceApprovedBy NVARCHAR(MAX) NULL,
                            WorkingDaysInFinalMonth INT NOT NULL DEFAULT 0,
                            PerDaySalaryRate DECIMAL(18,2) NOT NULL DEFAULT 0,
                            UnpaidSalary DECIMAL(18,2) NOT NULL DEFAULT 0,
                            EarnedLeaveEncashment DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GratuityOrBonus DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OtherAdditions DECIMAL(18,2) NOT NULL DEFAULT 0,
                            TotalEarnings DECIMAL(18,2) NOT NULL DEFAULT 0,
                            PendingAdvanceDeduction DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NoticeShortfallDeduction DECIMAL(18,2) NOT NULL DEFAULT 0,
                            LibraryDuesDeduction DECIMAL(18,2) NOT NULL DEFAULT 0,
                            AssetLossDeduction DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OtherDeductions DECIMAL(18,2) NOT NULL DEFAULT 0,
                            TotalDeductions DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NetPayableAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            Status NVARCHAR(MAX) NOT NULL DEFAULT 'Settled',
                            SettlementDate DATETIME2 NULL,
                            PaymentMode NVARCHAR(MAX) NULL,
                            PaymentReference NVARCHAR(MAX) NULL,
                            SettlementVoucherNo NVARCHAR(MAX) NOT NULL DEFAULT '',
                            RelievingLetterIssued BIT NOT NULL DEFAULT 1,
                            ExperienceCertificateIssued BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StaffPromotionIncrements')
                    BEGIN
                        CREATE TABLE StaffPromotionIncrements (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            TeacherId UNIQUEIDENTIFIER NOT NULL,
                            Type NVARCHAR(50) NOT NULL DEFAULT 'PromotionAndIncrement',
                            OldDesignation NVARCHAR(150) NOT NULL,
                            NewDesignation NVARCHAR(150) NOT NULL,
                            OldDepartment NVARCHAR(150) NULL,
                            NewDepartment NVARCHAR(150) NULL,
                            OldBasicSalary DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NewBasicSalary DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OldHRA DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NewHRA DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OldOtherAllowances DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NewOtherAllowances DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OldGrossSalary DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NewGrossSalary DECIMAL(18,2) NOT NULL DEFAULT 0,
                            IncrementPercentage DECIMAL(18,2) NULL,
                            IncrementAmount DECIMAL(18,2) NULL,
                            EffectiveDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            Reason NVARCHAR(MAX) NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            ApprovedBy NVARCHAR(150) NULL,
                            ApprovalDate DATETIME2 NULL,
                            Status NVARCHAR(50) NOT NULL DEFAULT 'Approved',
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherSubstitutions')
                    BEGIN
                        CREATE TABLE TeacherSubstitutions (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            SubstitutionDate DATETIME2 NOT NULL,
                            OriginalTeacherId UNIQUEIDENTIFIER NOT NULL,
                            SubstituteTeacherId UNIQUEIDENTIFIER NOT NULL,
                            BatchId UNIQUEIDENTIFIER NULL,
                            ClassSectionId UNIQUEIDENTIFIER NULL,
                            SubjectId UNIQUEIDENTIFIER NULL,
                            SubjectName NVARCHAR(MAX) NULL,
                            TimeSlot NVARCHAR(MAX) NOT NULL DEFAULT '',
                            RoomNumber NVARCHAR(MAX) NULL,
                            TopicToCover NVARCHAR(MAX) NULL,
                            Reason NVARCHAR(MAX) NULL,
                            Status NVARCHAR(MAX) NOT NULL DEFAULT 'Assigned',
                            ProxyAllowance DECIMAL(18,2) NOT NULL DEFAULT 0,
                            Remarks NVARCHAR(MAX) NULL,
                            AssignedBy NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherLessonPlans')
                    BEGIN
                        CREATE TABLE TeacherLessonPlans (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            TeacherId UNIQUEIDENTIFIER NOT NULL,
                            PlanDate DATETIME2 NOT NULL,
                            BatchId UNIQUEIDENTIFIER NULL,
                            ClassSectionId UNIQUEIDENTIFIER NULL,
                            SubjectId UNIQUEIDENTIFIER NULL,
                            SubjectName NVARCHAR(MAX) NOT NULL DEFAULT '',
                            ChapterTopic NVARCHAR(MAX) NOT NULL DEFAULT '',
                            LearningObjectives NVARCHAR(MAX) NULL,
                            TeachingMethodology NVARCHAR(MAX) NULL,
                            HomeworkAssigned NVARCHAR(MAX) NULL,
                            Status NVARCHAR(MAX) NOT NULL DEFAULT 'Completed',
                            CompletionPercentage NVARCHAR(MAX) NULL,
                            StudentResponse NVARCHAR(MAX) NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            PrincipalFeedback NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherDocuments')
                    BEGIN
                        CREATE TABLE TeacherDocuments (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            TeacherId UNIQUEIDENTIFIER NOT NULL,
                            DocumentType NVARCHAR(MAX) NOT NULL DEFAULT 'Aadhaar',
                            Title NVARCHAR(MAX) NOT NULL DEFAULT '',
                            DocumentNumber NVARCHAR(MAX) NULL,
                            FileUrl NVARCHAR(MAX) NULL,
                            FileName NVARCHAR(MAX) NULL,
                            VerificationStatus NVARCHAR(MAX) NOT NULL DEFAULT 'Pending',
                            VerifiedBy NVARCHAR(MAX) NULL,
                            VerifiedAt DATETIME2 NULL,
                            ExpiryDate DATETIME2 NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentDocuments')
                    BEGIN
                        CREATE TABLE StudentDocuments (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            DocumentType NVARCHAR(MAX) NOT NULL DEFAULT 'Aadhaar',
                            Title NVARCHAR(MAX) NOT NULL DEFAULT '',
                            DocumentNumber NVARCHAR(MAX) NULL,
                            FileUrl NVARCHAR(MAX) NULL,
                            FileName NVARCHAR(MAX) NULL,
                            VerificationStatus NVARCHAR(MAX) NOT NULL DEFAULT 'Verified',
                            VerifiedBy NVARCHAR(MAX) NULL,
                            VerifiedAt DATETIME2 NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentAchievements')
                    BEGIN
                        CREATE TABLE StudentAchievements (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            Title NVARCHAR(200) NOT NULL,
                            Category NVARCHAR(100) NOT NULL DEFAULT 'Academic',
                            AwardLevel NVARCHAR(100) NOT NULL DEFAULT 'School',
                            AwardDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            BadgeIcon NVARCHAR(100) NOT NULL DEFAULT 'emoji_events',
                            CertificateNumber NVARCHAR(100) NULL,
                            Description NVARCHAR(MAX) NULL,
                            AwardedBy NVARCHAR(200) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentDisciplinaryRecords')
                    BEGIN
                        CREATE TABLE StudentDisciplinaryRecords (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            IncidentDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            IncidentType NVARCHAR(100) NOT NULL DEFAULT 'Warning',
                            Severity NVARCHAR(50) NOT NULL DEFAULT 'Low',
                            Title NVARCHAR(200) NOT NULL,
                            Description NVARCHAR(MAX) NOT NULL,
                            ActionTaken NVARCHAR(MAX) NULL,
                            ReportedBy NVARCHAR(200) NULL,
                            ParentNotified BIT NOT NULL DEFAULT 0,
                            IsResolved BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentPtmRecords')
                    BEGIN
                        CREATE TABLE StudentPtmRecords (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            PtmDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            TeacherName NVARCHAR(200) NOT NULL,
                            TeacherRemarks NVARCHAR(MAX) NOT NULL,
                            ParentFeedback NVARCHAR(MAX) NULL,
                            ChildStrengths NVARCHAR(MAX) NULL,
                            AreasOfImprovement NVARCHAR(MAX) NULL,
                            ParentAttended NVARCHAR(50) NOT NULL DEFAULT 'Both',
                            FollowUpRequired BIT NOT NULL DEFAULT 0,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentHealthRecords')
                    BEGIN
                        CREATE TABLE StudentHealthRecords (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            HeightCm DECIMAL(6,2) NULL,
                            WeightKg DECIMAL(6,2) NULL,
                            Bmi DECIMAL(5,2) NULL,
                            BmiCategory NVARCHAR(50) NULL,
                            VisionLeft NVARCHAR(50) NULL,
                            VisionRight NVARCHAR(50) NULL,
                            BloodGroup NVARCHAR(10) NULL,
                            KnownAllergies NVARCHAR(MAX) NULL,
                            ChronicConditions NVARCHAR(MAX) NULL,
                            RegularMedications NVARCHAR(MAX) NULL,
                            EmergencyDoctorName NVARCHAR(200) NULL,
                            EmergencyDoctorPhone NVARCHAR(50) NULL,
                            LastCheckupDate DATETIME2 NULL,
                            DoctorRemarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    -- Finance & Accounting Tables
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'ExpenseCategories')
                    BEGIN
                        CREATE TABLE ExpenseCategories (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Name NVARCHAR(150) NOT NULL,
                            Code NVARCHAR(50) NOT NULL,
                            Description NVARCHAR(500) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            SortOrder INT NOT NULL DEFAULT 0,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'ExpenseVouchers')
                    BEGIN
                        CREATE TABLE ExpenseVouchers (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            VoucherNo NVARCHAR(50) NOT NULL,
                            ExpenseDate DATETIME2 NOT NULL,
                            ExpenseCategoryId UNIQUEIDENTIFIER NOT NULL,
                            Title NVARCHAR(200) NOT NULL,
                            Amount DECIMAL(18,2) NOT NULL,
                            PaymentMode INT NOT NULL DEFAULT 1,
                            VendorName NVARCHAR(200) NULL,
                            BillInvoiceNo NVARCHAR(100) NULL,
                            Description NVARCHAR(MAX) NULL,
                            ReceiptAttachmentUrl NVARCHAR(500) NULL,
                            CreatedByUserId UNIQUEIDENTIFIER NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AccountLedgers')
                    BEGIN
                        CREATE TABLE AccountLedgers (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            AccountCode NVARCHAR(50) NOT NULL,
                            AccountName NVARCHAR(150) NOT NULL,
                            AccountType INT NOT NULL,
                            SubType INT NOT NULL,
                            OpeningBalance DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            CurrentBalance DECIMAL(18,2) NOT NULL DEFAULT 0.00,
                            Description NVARCHAR(500) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            IsDefault BIT NOT NULL DEFAULT 0,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    -- School Events, Functions & Celebrations Tables
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SchoolEvents')
                    BEGIN
                        CREATE TABLE SchoolEvents (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Title NVARCHAR(200) NOT NULL,
                            Category NVARCHAR(50) NOT NULL DEFAULT 'Cultural',
                            StartDate DATETIME2 NOT NULL,
                            EndDate DATETIME2 NULL,
                            StartTime NVARCHAR(50) NULL,
                            EndTime NVARCHAR(50) NULL,
                            Venue NVARCHAR(200) NULL,
                            Description NVARCHAR(MAX) NULL,
                            TargetAudience NVARCHAR(100) NOT NULL DEFAULT 'All',
                            BannerUrl NVARCHAR(MAX) NULL,
                            AttachmentPdfUrl NVARCHAR(MAX) NULL,
                            ChiefGuestName NVARCHAR(150) NULL,
                            CoordinatorName NVARCHAR(150) NULL,
                            Status NVARCHAR(50) NOT NULL DEFAULT 'Upcoming',
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'EventPhotos')
                    BEGIN
                        CREATE TABLE EventPhotos (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            EventId UNIQUEIDENTIFIER NOT NULL,
                            PhotoUrl NVARCHAR(MAX) NOT NULL,
                            Caption NVARCHAR(250) NULL,
                            UploadedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    -- Option B: Digital Homework & Diary Table
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentHomeworks')
                    BEGIN
                        CREATE TABLE StudentHomeworks (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            BatchId UNIQUEIDENTIFIER NULL,
                            SubjectId UNIQUEIDENTIFIER NULL,
                            SubjectName NVARCHAR(150) NOT NULL DEFAULT '',
                            TeacherId UNIQUEIDENTIFIER NULL,
                            TeacherName NVARCHAR(150) NULL,
                            Title NVARCHAR(250) NOT NULL,
                            Description NVARCHAR(MAX) NOT NULL,
                            AssignedDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            DueDate DATETIME2 NOT NULL,
                            AttachmentUrl NVARCHAR(MAX) NULL,
                            AttachmentFileName NVARCHAR(250) NULL,
                            Status NVARCHAR(50) NOT NULL DEFAULT 'Active',
                            EstimatedMinutes INT NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('StudentHomeworks') AND name = 'AttachmentFileName')
                    BEGIN
                        ALTER TABLE StudentHomeworks ADD AttachmentFileName NVARCHAR(250) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentHomeworkSubmissions')
                    BEGIN
                        CREATE TABLE StudentHomeworkSubmissions (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            HomeworkId UNIQUEIDENTIFIER NOT NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            SubmissionDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            StudentRemarks NVARCHAR(MAX) NULL,
                            SubmissionFileUrl NVARCHAR(MAX) NOT NULL,
                            SubmissionFileName NVARCHAR(250) NOT NULL,
                            Status NVARCHAR(50) NOT NULL DEFAULT 'Submitted',
                            TeacherRemarks NVARCHAR(MAX) NULL,
                            GradeOrMarks NVARCHAR(50) NULL,
                            ReviewedAt DATETIME2 NULL,
                            ReviewedByTeacherId UNIQUEIDENTIFIER NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    -- Daily Student Classwork & Homework Diary Table
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'DailyStudentDiaries')
                    BEGIN
                        CREATE TABLE DailyStudentDiaries (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            DiaryDate DATETIME2 NOT NULL,
                            ClassWorkJson NVARCHAR(MAX) NULL,
                            HomeWorkJson NVARCHAR(MAX) NULL,
                            IsAbsent BIT NOT NULL DEFAULT 0,
                            TeacherRemarks NVARCHAR(500) NULL,
                            TeacherId UNIQUEIDENTIFIER NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );

                        CREATE INDEX IX_DailyStudentDiaries_Tenant_Date_Class ON DailyStudentDiaries (TenantId, DiaryDate, ClassId);
                        CREATE INDEX IX_DailyStudentDiaries_Student_Date ON DailyStudentDiaries (TenantId, StudentId, DiaryDate);
                    END

                    -- Daily Student Good Manners & Behaviour Table
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'DailyStudentBehaviours')
                    BEGIN
                        CREATE TABLE DailyStudentBehaviours (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            RecordDate DATETIME2 NOT NULL,
                            UniformCleanliness NVARCHAR(50) NOT NULL DEFAULT 'NeatAndClean',
                            DisciplineConduct NVARCHAR(50) NOT NULL DEFAULT 'Disciplined',
                            PolitenessRespect NVARCHAR(50) NOT NULL DEFAULT 'PoliteAndRespectful',
                            BooksAndDiary NVARCHAR(50) NOT NULL DEFAULT 'BroughtAll',
                            StarRating INT NOT NULL DEFAULT 5,
                            BadgesJson NVARCHAR(MAX) NULL,
                            TeacherRemarks NVARCHAR(500) NULL,
                            TeacherId UNIQUEIDENTIFIER NULL,
                            IsAbsent BIT NOT NULL DEFAULT 0,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );

                        CREATE INDEX IX_DailyStudentBehaviours_Tenant_Branch_Date_Class ON DailyStudentBehaviours (TenantId, BranchId, RecordDate, ClassId);
                        CREATE INDEX IX_DailyStudentBehaviours_Student_Date ON DailyStudentBehaviours (TenantId, StudentId, RecordDate);
                    END

                    -- Monthly Student Performance & Evaluation Table
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentMonthlyEvaluations')
                    BEGIN
                        CREATE TABLE StudentMonthlyEvaluations (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            [Month] INT NOT NULL,
                            [Year] INT NOT NULL,
                            AttendancePercent DECIMAL(5, 2) NOT NULL DEFAULT 0,
                            HwCompletionPercent DECIMAL(5, 2) NOT NULL DEFAULT 0,
                            BehaviourAvgStars DECIMAL(3, 2) NOT NULL DEFAULT 5.0,
                            AcademicTestPercent DECIMAL(5, 2) NOT NULL DEFAULT 0,
                            OverallGrade NVARCHAR(10) NOT NULL DEFAULT 'A',
                            TeacherRemarks NVARCHAR(500) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );

                        CREATE INDEX IX_StudentMonthlyEvaluations_Tenant_Branch_Month_Year ON StudentMonthlyEvaluations (TenantId, BranchId, [Month], [Year], ClassId);
                        CREATE INDEX IX_StudentMonthlyEvaluations_Student_Month_Year ON StudentMonthlyEvaluations (TenantId, StudentId, [Month], [Year]);
                    END

                    -- Option C: Admission Enquiry & CRM Table
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AdmissionEnquiries')
                    BEGIN
                        CREATE TABLE AdmissionEnquiries (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            EnquiryNumber NVARCHAR(50) NOT NULL,
                            StudentName NVARCHAR(150) NOT NULL,
                            ParentName NVARCHAR(150) NOT NULL,
                            Phone NVARCHAR(50) NOT NULL,
                            AlternatePhone NVARCHAR(50) NULL,
                            Email NVARCHAR(150) NULL,
                            InterestedClassId UNIQUEIDENTIFIER NULL,
                            InterestedClassName NVARCHAR(150) NULL,
                            InterestedBatchId UNIQUEIDENTIFIER NULL,
                            InterestedBatchName NVARCHAR(150) NULL,
                            EnquiryDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            FollowUpDate DATETIME2 NULL,
                            Source NVARCHAR(50) NOT NULL DEFAULT 'Walk-in',
                            Status NVARCHAR(50) NOT NULL DEFAULT 'New',
                            Priority NVARCHAR(50) NOT NULL DEFAULT 'Medium',
                            Remarks NVARCHAR(MAX) NULL,
                            ConvertedStudentId UNIQUEIDENTIFIER NULL,
                            ConvertedAt DATETIME2 NULL,
                            CreatedBy NVARCHAR(150) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END
                    -- Front Desk: Visitor Book
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'VisitorLogs')
                    BEGIN
                        CREATE TABLE VisitorLogs (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            VisitorNumber NVARCHAR(50) NOT NULL DEFAULT '',
                            VisitorType NVARCHAR(50) NOT NULL DEFAULT 'Visitor',
                            VisitorName NVARCHAR(150) NOT NULL,
                            Organization NVARCHAR(150) NULL,
                            ContactNumber NVARCHAR(50) NULL,
                            Email NVARCHAR(150) NULL,
                            IdProofType NVARCHAR(50) NULL,
                            IdProofNumber NVARCHAR(100) NULL,
                            PersonToMeet NVARCHAR(150) NULL,
                            DepartmentToVisit NVARCHAR(100) NULL,
                            StudentId UNIQUEIDENTIFIER NULL,
                            StudentName NVARCHAR(150) NULL,
                            StudentClass NVARCHAR(100) NULL,
                            Purpose NVARCHAR(500) NOT NULL DEFAULT '',
                            CheckInTime DATETIME2 NOT NULL DEFAULT GETDATE(),
                            CheckOutTime DATETIME2 NULL,
                            Status NVARCHAR(50) NOT NULL DEFAULT 'Active',
                            NumberOfVisitors INT NULL DEFAULT 1,
                            VehicleNumber NVARCHAR(50) NULL,
                            PhotoUrl NVARCHAR(MAX) NULL,
                            BadgeNumber NVARCHAR(50) NULL,
                            MaterialCarried NVARCHAR(500) NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            ReceivedBy NVARCHAR(150) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
                        );
                    END

                    -- Front Desk: Student Gate Pass
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentGatePasses')
                    BEGIN
                        CREATE TABLE StudentGatePasses (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            GatePassNumber NVARCHAR(50) NOT NULL DEFAULT '',
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            Reason NVARCHAR(MAX) NOT NULL DEFAULT '',
                            ReasonCategory NVARCHAR(100) NOT NULL DEFAULT 'Early Pickup',
                            OutDateTime DATETIME2 NOT NULL DEFAULT GETDATE(),
                            ExpectedReturnTime DATETIME2 NULL,
                            ActualReturnTime DATETIME2 NULL,
                            Status NVARCHAR(50) NOT NULL DEFAULT 'Pending',
                            ParentGuardianName NVARCHAR(150) NULL,
                            ParentContactNumber NVARCHAR(50) NULL,
                            ParentRelation NVARCHAR(100) NULL,
                            ApprovedBy NVARCHAR(150) NULL,
                            ApprovedAt DATETIME2 NULL,
                            ApprovalRemarks NVARCHAR(MAX) NULL,
                            SecurityGuardName NVARCHAR(150) NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
                        );
                    END

                    -- Teacher Attendance Regularization & Leave Policy Migration
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherAttendanceRegularizations')
                    BEGIN
                        CREATE TABLE TeacherAttendanceRegularizations (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            TeacherId UNIQUEIDENTIFIER NOT NULL,
                            AttendanceDate DATETIME2 NOT NULL,
                            RequestedStatus INT NOT NULL DEFAULT 1,
                            RequestedCheckIn NVARCHAR(10) NULL,
                            RequestedCheckOut NVARCHAR(10) NULL,
                            Reason NVARCHAR(MAX) NOT NULL DEFAULT '',
                            AttachmentUrl NVARCHAR(500) NULL,
                            Status INT NOT NULL DEFAULT 1,
                            ReviewedBy NVARCHAR(150) NULL,
                            ReviewedAt DATETIME2 NULL,
                            ReviewRemarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    -- Student Attendance Regularization Migration
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentAttendanceRegularizations')
                    BEGIN
                        CREATE TABLE StudentAttendanceRegularizations (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            AttendanceDate DATETIME2 NOT NULL,
                            RequestedStatus INT NOT NULL DEFAULT 1,
                            ReasonCategory NVARCHAR(50) NOT NULL DEFAULT 'OnDuty',
                            Reason NVARCHAR(MAX) NOT NULL DEFAULT '',
                            AttachmentUrl NVARCHAR(500) NULL,
                            Status INT NOT NULL DEFAULT 1,
                            ReviewedBy NVARCHAR(150) NULL,
                            ReviewedAt DATETIME2 NULL,
                            ReviewRemarks NVARCHAR(MAX) NULL,
                            AppliedBy NVARCHAR(100) NOT NULL DEFAULT 'Student',
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );

                        CREATE INDEX IX_StudentAttendanceRegularizations_Student_Date ON StudentAttendanceRegularizations (TenantId, StudentId, AttendanceDate);
                        CREATE INDEX IX_StudentAttendanceRegularizations_Status ON StudentAttendanceRegularizations (TenantId, Status);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'BatchId' AND object_id = OBJECT_ID('StudentAttendanceRegularizations'))
                    BEGIN
                        ALTER TABLE StudentAttendanceRegularizations ADD BatchId UNIQUEIDENTIFIER NULL;
                        CREATE INDEX IX_StudentAttendanceRegularizations_Batch ON StudentAttendanceRegularizations (TenantId, BatchId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_StudentAttendances_Tenant_Date_Student' AND object_id = OBJECT_ID('StudentAttendances'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_StudentAttendances_Tenant_Date_Student 
                        ON StudentAttendances (TenantId, AttendanceDate, StudentId) 
                        INCLUDE (Status, CheckInTime, CheckOutTime);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Students_Tenant_Class_Active' AND object_id = OBJECT_ID('Students'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_Students_Tenant_Class_Active 
                        ON Students (TenantId, ClassId, IsActive, IsSchoolStudent) 
                        INCLUDE (StudentName, SchoolRollNumber, AdmissionNumber, SectionId, JoiningDate);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Students_Tenant_Batch_Active' AND object_id = OBJECT_ID('Students'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_Students_Tenant_Batch_Active 
                        ON Students (TenantId, BatchId, IsActive) 
                        INCLUDE (StudentName, RollNumber, JoiningDate);
                    END

                    -- High-Speed Covering Indexes for Finance Day Book, P&L & Balance Sheet
                    IF OBJECT_ID('FeePayments') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_FeePayments_Tenant_PaymentDate' AND object_id = OBJECT_ID('FeePayments'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_FeePayments_Tenant_PaymentDate
                        ON FeePayments (TenantId, PaymentDate)
                        INCLUDE (BranchId, AmountPaid, IsReversed, IsAdvanceAdjustment, ReversalType, ReversedAt, Mode, InvoiceId, ReceiptNumber, AdvanceDepositAmount);
                    END

                    IF OBJECT_ID('ExpenseVouchers') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ExpenseVouchers_Tenant_ExpenseDate' AND object_id = OBJECT_ID('ExpenseVouchers'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_ExpenseVouchers_Tenant_ExpenseDate
                        ON ExpenseVouchers (TenantId, ExpenseDate)
                        INCLUDE (BranchId, Amount, PaymentMode);
                    END

                    IF OBJECT_ID('TeacherSalaryPayments') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_TeacherSalaryPayments_Tenant_PaymentDate' AND object_id = OBJECT_ID('TeacherSalaryPayments'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_TeacherSalaryPayments_Tenant_PaymentDate
                        ON TeacherSalaryPayments (TenantId, PaymentDate)
                        INCLUDE (TeacherId, NetPaid, PaymentMode);
                    END

                    IF OBJECT_ID('InventoryVendorPayments') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_InventoryVendorPayments_Tenant_PaymentDate' AND object_id = OBJECT_ID('InventoryVendorPayments'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_InventoryVendorPayments_Tenant_PaymentDate
                        ON InventoryVendorPayments (TenantId, PaymentDate)
                        INCLUDE (BranchId, Amount, PaymentMode, PaymentType, VendorId, ReferenceNumber);
                    END

                    IF OBJECT_ID('InventoryInwards') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_InventoryInwards_Tenant_InwardDate' AND object_id = OBJECT_ID('InventoryInwards'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_InventoryInwards_Tenant_InwardDate
                        ON InventoryInwards (TenantId, InwardDate)
                        INCLUDE (BranchId, VendorId, NetAmount, PaymentStatus, PaymentMode, InvoiceBillNumber, InwardNumber);
                    END

                    IF OBJECT_ID('InventoryOutwards') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_InventoryOutwards_Tenant_IssueDate' AND object_id = OBJECT_ID('InventoryOutwards'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_InventoryOutwards_Tenant_IssueDate
                        ON InventoryOutwards (TenantId, IssueDate)
                        INCLUDE (BranchId, TotalAmount, PaymentStatus, PaymentMode);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'LeaveAndAttendancePolicies')
                    BEGIN
                        CREATE TABLE LeaveAndAttendancePolicies (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            AnnualCasualLeaveQuota DECIMAL(5,2) NOT NULL DEFAULT 12.00,
                            AnnualSickLeaveQuota DECIMAL(5,2) NOT NULL DEFAULT 10.00,
                            AnnualEarnedLeaveQuota DECIMAL(5,2) NOT NULL DEFAULT 15.00,
                            LeaveAccrualFrequency NVARCHAR(50) NOT NULL DEFAULT 'Monthly',
                            MonthlyCasualLeaveAccrual DECIMAL(5,2) NOT NULL DEFAULT 1.00,
                            MaxRegularizationDaysBackdated INT NOT NULL DEFAULT 15,
                            MaxRegularizationPerMonth INT NOT NULL DEFAULT 3,
                            AutoCancelLeaveOnBiometricPunch BIT NOT NULL DEFAULT 1,
                            AllowFullDayLeaveIfMarkedPresent BIT NOT NULL DEFAULT 0,
                            ExcludeHolidaysFromLeaveCount BIT NOT NULL DEFAULT 1,
                            ExcludeSundaysFromLeaveCount BIT NOT NULL DEFAULT 1,
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END
                    ELSE
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ExcludeHolidaysFromLeaveCount' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD ExcludeHolidaysFromLeaveCount BIT NOT NULL DEFAULT 1;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'ExcludeSundaysFromLeaveCount' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD ExcludeSundaysFromLeaveCount BIT NOT NULL DEFAULT 1;
                        END
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StaffAppraisalPolicies')
                    BEGIN
                        CREATE TABLE StaffAppraisalPolicies (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            MinServiceMonthsForIncrement INT NOT NULL DEFAULT 12,
                            EnforceDryPromotionInProbation BIT NOT NULL DEFAULT 1,
                            AllowSpecialBypass BIT NOT NULL DEFAULT 1,
                            BypassApprovalRole NVARCHAR(MAX) NULL,
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StaffAppraisalPolicies_TenantId ON StaffAppraisalPolicies (TenantId);
                    END

                    -- TeacherLeaves Cancellation, Revocation & DeductibleDays Columns
                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherLeaves')
                    BEGIN
                        ALTER TABLE TeacherLeaves ALTER COLUMN Status NVARCHAR(50) NOT NULL;
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'DeductibleDays' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD DeductibleDays DECIMAL(5,2) NOT NULL DEFAULT 0;
                            EXEC('UPDATE TeacherLeaves SET DeductibleDays = DATEDIFF(day, FromDate, ToDate) + 1 WHERE DeductibleDays = 0;');
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'IsCancellationRequested' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD IsCancellationRequested BIT NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'IsPartialCancellation' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD IsPartialCancellation BIT NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationFromDate' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationFromDate DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationToDate' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationToDate DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReason' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationReason NVARCHAR(MAX) NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationRequestedAt' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationRequestedAt DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReviewedBy' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationReviewedBy NVARCHAR(150) NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReviewedAt' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationReviewedAt DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReviewRemarks' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD CancellationReviewRemarks NVARCHAR(MAX) NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'IsCancellationApproved' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD IsCancellationApproved BIT NULL;
                        END
                    END

                    -- StudentLeaves Cancellation & Revocation Columns
                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentLeaves')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'IsCancellationRequested' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD IsCancellationRequested BIT NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'IsPartialCancellation' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD IsPartialCancellation BIT NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationFromDate' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationFromDate DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationToDate' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationToDate DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReason' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationReason NVARCHAR(MAX) NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationRequestedAt' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationRequestedAt DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReviewedBy' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationReviewedBy NVARCHAR(150) NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReviewedAt' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationReviewedAt DATETIME2 NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'CancellationReviewRemarks' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD CancellationReviewRemarks NVARCHAR(MAX) NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'IsCancellationApproved' AND object_id = OBJECT_ID('StudentLeaves'))
                        BEGIN
                            ALTER TABLE StudentLeaves ADD IsCancellationApproved BIT NULL;
                        END
                    END

                                        -- Enterprise HRMS & Payroll Enhancements (BranchId, EMI Advances, Policies & Locks)
                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherSalaries')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'BranchId' AND object_id = OBJECT_ID('TeacherSalaries'))
                        BEGIN
                            ALTER TABLE TeacherSalaries ADD BranchId UNIQUEIDENTIFIER NULL;
                        END
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherSalaryPayments')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'BranchId' AND object_id = OBJECT_ID('TeacherSalaryPayments'))
                        BEGIN
                            ALTER TABLE TeacherSalaryPayments ADD BranchId UNIQUEIDENTIFIER NULL;
                        END
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherSalaryAdvances')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'BranchId' AND object_id = OBJECT_ID('TeacherSalaryAdvances'))
                        BEGIN
                            ALTER TABLE TeacherSalaryAdvances ADD BranchId UNIQUEIDENTIFIER NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'MonthlyInstallment' AND object_id = OBJECT_ID('TeacherSalaryAdvances'))
                        BEGIN
                            ALTER TABLE TeacherSalaryAdvances ADD MonthlyInstallment DECIMAL(18,2) NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'RecoveredAmount' AND object_id = OBJECT_ID('TeacherSalaryAdvances'))
                        BEGIN
                            ALTER TABLE TeacherSalaryAdvances ADD RecoveredAmount DECIMAL(18,2) NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'InstallmentTenureMonths' AND object_id = OBJECT_ID('TeacherSalaryAdvances'))
                        BEGIN
                            ALTER TABLE TeacherSalaryAdvances ADD InstallmentTenureMonths INT NOT NULL DEFAULT 1;
                        END
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherLeaves')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'BranchId' AND object_id = OBJECT_ID('TeacherLeaves'))
                        BEGIN
                            ALTER TABLE TeacherLeaves ADD BranchId UNIQUEIDENTIFIER NULL;
                        END
                    END

                    IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'LeaveAndAttendancePolicies')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'SalaryDivisorMode' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD SalaryDivisorMode NVARCHAR(50) NOT NULL DEFAULT 'WorkingDays';
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LatePenaltyMode' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD LatePenaltyMode NVARCHAR(50) NOT NULL DEFAULT 'HalfDayPerThreeLates';
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LatePenaltyThresholdDays' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD LatePenaltyThresholdDays INT NOT NULL DEFAULT 3;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'LatePenaltyDeductionFactor' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD LatePenaltyDeductionFactor DECIMAL(3,2) NOT NULL DEFAULT 0.50;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoCalculateStatutoryPF' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD AutoCalculateStatutoryPF BIT NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'StatutoryPfRatePercent' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD StatutoryPfRatePercent DECIMAL(5,2) NOT NULL DEFAULT 12.00;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'StatutoryPfWageCeiling' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD StatutoryPfWageCeiling DECIMAL(10,2) NOT NULL DEFAULT 25000.00;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'StandardHraPercentOfBasic' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD StandardHraPercentOfBasic DECIMAL(5,2) NOT NULL DEFAULT 0.00;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoCalculateStatutoryESI' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD AutoCalculateStatutoryESI BIT NOT NULL DEFAULT 0;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoPostPayrollToDayBook' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD AutoPostPayrollToDayBook BIT NOT NULL DEFAULT 1;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'AutoSendWhatsAppPayslip' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD AutoSendWhatsAppPayslip BIT NOT NULL DEFAULT 1;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE name = 'NoticePeriodDays' AND object_id = OBJECT_ID('LeaveAndAttendancePolicies'))
                        BEGIN
                            ALTER TABLE LeaveAndAttendancePolicies ADD NoticePeriodDays INT NOT NULL DEFAULT 30;
                        END
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherPayrollMonthLocks')
                    BEGIN
                        CREATE TABLE TeacherPayrollMonthLocks (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Month INT NOT NULL,
                            Year INT NOT NULL,
                            IsLocked BIT NOT NULL DEFAULT 1,
                            LockedAt DATETIME2 NULL,
                            LockedBy NVARCHAR(150) NULL,
                            Remarks NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_TeacherPayrollMonthLocks_Tenant_Year_Month ON TeacherPayrollMonthLocks (TenantId, Year, Month);
                    END
                    ELSE
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('TeacherPayrollMonthLocks') AND name = 'CreatedAt')
                        BEGIN
                            ALTER TABLE TeacherPayrollMonthLocks ADD CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE();
                        END
                        ALTER TABLE TeacherPayrollMonthLocks ALTER COLUMN LockedAt DATETIME2 NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherLeaveAccrualLogs')
                    BEGIN
                        CREATE TABLE TeacherLeaveAccrualLogs (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            TeacherId UNIQUEIDENTIFIER NOT NULL,
                            Month INT NOT NULL,
                            Year INT NOT NULL,
                            CasualLeaveAdded DECIMAL(5,2) NOT NULL DEFAULT 1.0,
                            SickLeaveAdded DECIMAL(5,2) NOT NULL DEFAULT 0.83,
                            EarnedLeaveAdded DECIMAL(5,2) NOT NULL DEFAULT 1.25,
                            AccruedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            Remarks NVARCHAR(300) NOT NULL DEFAULT 'Monthly Automated Leave Accrual'
                        );
                        CREATE INDEX IX_TeacherLeaveAccrualLogs_Tenant_Teacher ON TeacherLeaveAccrualLogs (TenantId, TeacherId, Year, Month);
                    END

-- Study Material & Question Bank Repository (Digital Notes & PYQ)
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudyMaterials')
                    BEGIN
                        CREATE TABLE StudyMaterials (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Title NVARCHAR(300) NOT NULL,
                            Description NVARCHAR(MAX) NULL,
                            TargetScope NVARCHAR(50) NOT NULL DEFAULT 'Both', -- Both | School | Coaching
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            BatchId UNIQUEIDENTIFIER NULL,
                            SubjectId UNIQUEIDENTIFIER NULL,
                            Subject NVARCHAR(150) NOT NULL DEFAULT '',
                            MaterialType NVARCHAR(50) NOT NULL DEFAULT 'Notes', -- Notes | PYQ | QuestionBank | FormulaSheet | SamplePaper | Syllabus
                            ChapterName NVARCHAR(200) NULL,
                            Topic NVARCHAR(200) NULL,
                            AcademicYear NVARCHAR(50) NULL,
                            TargetExam NVARCHAR(100) NULL,
                            ExamYear NVARCHAR(50) NULL,
                            HasSolutions BIT NOT NULL DEFAULT 0,
                            DifficultyLevel NVARCHAR(50) NULL,
                            FileUrl NVARCHAR(1000) NOT NULL,
                            FileName NVARCHAR(300) NOT NULL,
                            FileSizeBytes BIGINT NOT NULL DEFAULT 0,
                            FileFormat NVARCHAR(50) NOT NULL DEFAULT 'pdf',
                            ExternalLink NVARCHAR(1000) NULL,
                            SolutionFileUrl NVARCHAR(1000) NULL,
                            SolutionFileName NVARCHAR(300) NULL,
                            UploadedByName NVARCHAR(150) NOT NULL DEFAULT '',
                            UploadedByUserId UNIQUEIDENTIFIER NULL,
                            DownloadCount INT NOT NULL DEFAULT 0,
                            ViewCount INT NOT NULL DEFAULT 0,
                            IsPublished BIT NOT NULL DEFAULT 1,
                            IsFeatured BIT NOT NULL DEFAULT 0,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );

                        CREATE INDEX IX_StudyMaterials_Tenant_Scope ON StudyMaterials (TenantId, TargetScope, MaterialType, IsPublished);
                        CREATE INDEX IX_StudyMaterials_Class_Batch ON StudyMaterials (TenantId, ClassId, BatchId);
                        CREATE INDEX IX_StudyMaterials_Subject ON StudyMaterials (TenantId, Subject);
                        CREATE INDEX IX_StudyMaterials_CreatedAt ON StudyMaterials (TenantId, CreatedAt DESC);
                    END

                    -- Multi-Tenant & Branch-Wise Chat System Tables
                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'ChatConversations')
                    BEGIN
                        CREATE TABLE ChatConversations (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            ConversationType INT NOT NULL DEFAULT 1,
                            ClassId UNIQUEIDENTIFIER NULL,
                            SectionId UNIQUEIDENTIFIER NULL,
                            Title NVARCHAR(200) NOT NULL DEFAULT '',
                            Description NVARCHAR(500) NULL,
                            LastMessageContent NVARCHAR(500) NULL,
                            LastMessageAt DATETIME2 NULL,
                            LastMessageSenderId UNIQUEIDENTIFIER NULL,
                            LastMessageSenderName NVARCHAR(150) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            CreatedByUserId UNIQUEIDENTIFIER NOT NULL,
                            IsActive BIT NOT NULL DEFAULT 1
                        );
                        CREATE INDEX IX_ChatConversations_Tenant_Branch ON ChatConversations (TenantId, BranchId);
                        CREATE INDEX IX_ChatConversations_Class_Section ON ChatConversations (TenantId, ClassId, SectionId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'ChatParticipants')
                    BEGIN
                        CREATE TABLE ChatParticipants (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            ConversationId UNIQUEIDENTIFIER NOT NULL,
                            UserId UNIQUEIDENTIFIER NOT NULL,
                            RoleInChat NVARCHAR(50) NOT NULL DEFAULT 'Member',
                            LastReadMessageId UNIQUEIDENTIFIER NULL,
                            UnreadCount INT NOT NULL DEFAULT 0,
                            JoinedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            IsMuted BIT NOT NULL DEFAULT 0
                        );
                        CREATE INDEX IX_ChatParticipants_User ON ChatParticipants (TenantId, UserId);
                        CREATE INDEX IX_ChatParticipants_Conv_User ON ChatParticipants (TenantId, ConversationId, UserId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'ChatMessages')
                    BEGIN
                        CREATE TABLE ChatMessages (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            ConversationId UNIQUEIDENTIFIER NOT NULL,
                            SenderUserId UNIQUEIDENTIFIER NOT NULL,
                            SenderName NVARCHAR(150) NOT NULL DEFAULT '',
                            SenderRole NVARCHAR(50) NOT NULL DEFAULT '',
                            Content NVARCHAR(MAX) NOT NULL DEFAULT '',
                            MessageType NVARCHAR(50) NOT NULL DEFAULT 'Text',
                            AttachmentUrl NVARCHAR(1000) NULL,
                            AttachmentFileName NVARCHAR(300) NULL,
                            FileSizeBytes BIGINT NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            IsDeleted BIT NOT NULL DEFAULT 0
                        );
                        CREATE INDEX IX_ChatMessages_Conv_Created ON ChatMessages (TenantId, ConversationId, CreatedAt);
                    END

                    -- Dynamic Multi-Tenant Custom Fields Engine
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'CustomFieldsJson')
                    BEGIN
                        ALTER TABLE Students ADD CustomFieldsJson NVARCHAR(MAX) NULL;
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Students') AND name = 'CreatedAt')
                    BEGIN
                        ALTER TABLE Students ADD CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE();
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'CustomFieldDefinitions')
                    BEGIN
                        CREATE TABLE CustomFieldDefinitions (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            EntityType NVARCHAR(50) NOT NULL DEFAULT 'Student',
                            FieldKey NVARCHAR(100) NOT NULL,
                            FieldLabel NVARCHAR(200) NOT NULL,
                            DataType NVARCHAR(50) NOT NULL DEFAULT 'Text',
                            DropdownOptionsJson NVARCHAR(MAX) NULL,
                            Placeholder NVARCHAR(300) NULL,
                            IsRequired BIT NOT NULL DEFAULT 0,
                            ShowInTable BIT NOT NULL DEFAULT 0,
                            SortOrder INT NOT NULL DEFAULT 0,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_CustomFieldDefinitions_Tenant_Entity ON CustomFieldDefinitions (TenantId, EntityType, IsActive, SortOrder);
                        CREATE UNIQUE INDEX UX_CustomFieldDefinitions_Tenant_Entity_Key ON CustomFieldDefinitions (TenantId, EntityType, FieldKey);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'FeeRecoveryPlans')
                    BEGIN
                        CREATE TABLE FeeRecoveryPlans (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            InvoiceId UNIQUEIDENTIFIER NULL,
                            TotalOverdueAmount DECIMAL(18, 2) NOT NULL DEFAULT 0,
                            DaysOverdue INT NOT NULL DEFAULT 0,
                            RiskLevel INT NOT NULL DEFAULT 1,
                            Status INT NOT NULL DEFAULT 1,
                            RecommendedChannel INT NOT NULL DEFAULT 1,
                            RecommendedTone NVARCHAR(100) NOT NULL DEFAULT 'Gentle',
                            GeneratedMessage NVARCHAR(MAX) NOT NULL DEFAULT '',
                            AiRationale NVARCHAR(MAX) NULL,
                            FollowUpCount INT NOT NULL DEFAULT 0,
                            LastFollowUpAt DATETIME2 NULL,
                            NextFollowUpScheduledAt DATETIME2 NULL,
                            ResolutionNotes NVARCHAR(MAX) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_FeeRecoveryPlans_Tenant_Risk ON FeeRecoveryPlans (TenantId, RiskLevel, Status);
                        CREATE INDEX IX_FeeRecoveryPlans_Student ON FeeRecoveryPlans (TenantId, StudentId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'FeePromisesToPay')
                    BEGIN
                        CREATE TABLE FeePromisesToPay (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            RecoveryPlanId UNIQUEIDENTIFIER NULL,
                            InvoiceId UNIQUEIDENTIFIER NULL,
                            PromisedAmount DECIMAL(18, 2) NOT NULL DEFAULT 0,
                            PromisedDate DATETIME2 NOT NULL,
                            ContactPerson NVARCHAR(200) NOT NULL DEFAULT '',
                            ContactPhone NVARCHAR(50) NOT NULL DEFAULT '',
                            Notes NVARCHAR(MAX) NULL,
                            IsKept BIT NOT NULL DEFAULT 0,
                            IsBroken BIT NOT NULL DEFAULT 0,
                            SettledAt DATETIME2 NULL,
                            SettledAmount DECIMAL(18, 2) NULL,
                            RecordedByName NVARCHAR(150) NOT NULL DEFAULT 'Accounts',
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_FeePromisesToPay_Tenant_Date ON FeePromisesToPay (TenantId, PromisedDate);
                        CREATE INDEX IX_FeePromisesToPay_Student ON FeePromisesToPay (TenantId, StudentId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'StudentRetentionInterventions')
                    BEGIN
                        CREATE TABLE StudentRetentionInterventions (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            StudentId UNIQUEIDENTIFIER NOT NULL,
                            InterventionDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            InterventionType NVARCHAR(100) NOT NULL DEFAULT 'ParentCounseling',
                            CounselorName NVARCHAR(200) NOT NULL DEFAULT '',
                            ParentFeedback NVARCHAR(MAX) NULL,
                            ReasonForRisk NVARCHAR(100) NOT NULL DEFAULT 'Other',
                            OutcomeStatus NVARCHAR(100) NOT NULL DEFAULT 'UnderMonitoring',
                            NextFollowUpDate DATETIME2 NULL,
                            ActionNotes NVARCHAR(MAX) NULL,
                            CreatedBy NVARCHAR(200) NOT NULL DEFAULT '',
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Retention_Tenant_Student ON StudentRetentionInterventions (TenantId, StudentId);
                        CREATE INDEX IX_Retention_Branch ON StudentRetentionInterventions (TenantId, BranchId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherQuestionPapers')
                    BEGIN
                        CREATE TABLE TeacherQuestionPapers (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Title NVARCHAR(300) NOT NULL DEFAULT '',
                            Subject NVARCHAR(150) NOT NULL DEFAULT '',
                            ClassName NVARCHAR(150) NOT NULL DEFAULT '',
                            BoardOrCurriculum NVARCHAR(150) NOT NULL DEFAULT 'CBSE / State Board',
                            TotalMarks INT NOT NULL DEFAULT 50,
                            DurationMinutes INT NOT NULL DEFAULT 90,
                            DifficultyLevel NVARCHAR(50) NOT NULL DEFAULT 'Balanced',
                            Language NVARCHAR(50) NOT NULL DEFAULT 'Bilingual',
                            ChaptersList NVARCHAR(1000) NOT NULL DEFAULT '',
                            GeneralInstructions NVARCHAR(MAX) NOT NULL DEFAULT '',
                            PaperSectionsJson NVARCHAR(MAX) NOT NULL DEFAULT '',
                            MarkingSchemeJson NVARCHAR(MAX) NOT NULL DEFAULT '',
                            CreatedBy NVARCHAR(200) NOT NULL DEFAULT '',
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_QuestionPapers_Tenant_Branch ON TeacherQuestionPapers (TenantId, BranchId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TeacherAiLessonPlans')
                    BEGIN
                        CREATE TABLE TeacherAiLessonPlans (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Title NVARCHAR(300) NOT NULL DEFAULT '',
                            Subject NVARCHAR(150) NOT NULL DEFAULT '',
                            ClassName NVARCHAR(150) NOT NULL DEFAULT '',
                            TopicOrChapter NVARCHAR(300) NOT NULL DEFAULT '',
                            TotalPeriods INT NOT NULL DEFAULT 4,
                            PedagogicalApproach NVARCHAR(150) NOT NULL DEFAULT 'Experiential & Inquiry-Based (NEP 2020)',
                            LearningObjectives NVARCHAR(MAX) NOT NULL DEFAULT '',
                            TeachingAidsAndResources NVARCHAR(MAX) NOT NULL DEFAULT '',
                            PlanPeriodsJson NVARCHAR(MAX) NOT NULL DEFAULT '',
                            FormativeAssessmentQuestions NVARCHAR(MAX) NOT NULL DEFAULT '',
                            HomeworkAndWorksheetAssignment NVARCHAR(MAX) NOT NULL DEFAULT '',
                            CreatedBy NVARCHAR(200) NOT NULL DEFAULT '',
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_AiLessonPlans_Tenant_Branch ON TeacherAiLessonPlans (TenantId, BranchId);
                    END

                    -- Seed 'Campus Chat' Menu Item & Role Permissions
                    IF NOT EXISTS (SELECT 1 FROM MenuItems WHERE RouteUrl = '/chat')
                    BEGIN
                        DECLARE @ChatMenuId UNIQUEIDENTIFIER = NEWID();
                        INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive)
                        VALUES (@ChatMenuId, 'Campus Chat', '/chat', 'forum', NULL, 15, 'Communication', 1);

                        IF EXISTS (SELECT 1 FROM Roles)
                        BEGIN
                            INSERT INTO RolePermissions (Id, RoleId, MenuItemId, CanView, CanCreate, CanEdit, CanDelete)
                            SELECT NEWID(), r.Id, @ChatMenuId, 1, 1, 1, 1
                            FROM Roles r;
                        END
                    END

                    -- Seed 'Smart Fee Recovery Agent (AI)' Menu Item & Role Permissions under Finance
                    IF NOT EXISTS (SELECT 1 FROM MenuItems WHERE RouteUrl = '/finance/fee-recovery-agent')
                    BEGIN
                        DECLARE @FinParentId UNIQUEIDENTIFIER = (
                            SELECT TOP 1 Id FROM MenuItems 
                            WHERE (Title = 'Finance & Accounts' OR Module = 'Finance') AND ParentId IS NULL
                            ORDER BY SortOrder
                        );
                        DECLARE @RecoveryMenuId UNIQUEIDENTIFIER = NEWID();

                        INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive)
                        VALUES (@RecoveryMenuId, 'Smart Fee Recovery Agent (AI)', '/finance/fee-recovery-agent', 'psychology', @FinParentId, 6, 'Finance', 1);

                        IF EXISTS (SELECT 1 FROM Roles)
                        BEGIN
                            INSERT INTO RolePermissions (Id, RoleId, MenuItemId, CanView, CanCreate, CanEdit, CanDelete)
                            SELECT NEWID(), r.Id, @RecoveryMenuId, 1, 1, 1, 1
                            FROM Roles r
                            WHERE r.Name LIKE '%Admin%' OR r.Name LIKE '%Super%' OR r.Name LIKE '%Accountant%' OR r.Name LIKE '%Manager%' OR r.Name LIKE '%Principal%' OR r.Name LIKE '%Director%';
                        END
                    END

                    -- Deduplicate & normalize standalone 'Activities' module + '/activities' ('Clubs, Houses & Activities') globally
                    BEGIN
                        DECLARE @ActNeedsReset BIT = 0;
                        DECLARE @ActParentCount INT = (SELECT COUNT(*) FROM MenuItems WHERE ParentId IS NULL AND (Module = 'Activities' OR Title = 'Activities'));
                        DECLARE @ActChildCount INT = (SELECT COUNT(*) FROM MenuItems WHERE RouteUrl = '/activities');

                        IF @ActParentCount <> 1 OR @ActChildCount <> 1
                            SET @ActNeedsReset = 1;

                        IF EXISTS (
                            SELECT 1 FROM MenuItems
                            WHERE (RouteUrl = '/activities' AND (Module <> 'Activities' OR TenantId IS NOT NULL OR BranchId IS NOT NULL OR Title <> 'Clubs, Houses & Activities'))
                               OR (ParentId IS NULL AND (Module = 'Activities' OR Title = 'Activities') AND (TenantId IS NOT NULL OR BranchId IS NOT NULL OR Module <> 'Activities'))
                        )
                            SET @ActNeedsReset = 1;

                        DECLARE @CanonicalActParentId UNIQUEIDENTIFIER = (
                            SELECT TOP 1 Id FROM MenuItems
                            WHERE ParentId IS NULL AND (Module = 'Activities' OR Title = 'Activities')
                            ORDER BY CASE WHEN TenantId IS NULL THEN 0 ELSE 1 END, SortOrder, Id
                        );

                        IF @CanonicalActParentId IS NULL
                        BEGIN
                            SET @CanonicalActParentId = NEWID();
                            INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive, TenantId, BranchId)
                            VALUES (@CanonicalActParentId, 'Activities', NULL, 'sports_kabaddi', NULL, 6, 'Activities', 1, NULL, NULL);
                            SET @ActNeedsReset = 1;
                        END
                        ELSE
                        BEGIN
                            UPDATE MenuItems
                            SET Title = 'Activities',
                                RouteUrl = NULL,
                                Icon = 'sports_kabaddi',
                                ParentId = NULL,
                                SortOrder = 6,
                                Module = 'Activities',
                                IsActive = 1,
                                TenantId = NULL,
                                BranchId = NULL
                            WHERE Id = @CanonicalActParentId;

                            UPDATE MenuItems
                            SET ParentId = @CanonicalActParentId
                            WHERE ParentId IN (
                                SELECT Id FROM MenuItems
                                WHERE ParentId IS NULL AND (Module = 'Activities' OR Title = 'Activities') AND Id <> @CanonicalActParentId
                            );

                            DELETE FROM RolePermissions
                            WHERE MenuItemId IN (
                                SELECT Id FROM MenuItems
                                WHERE ParentId IS NULL AND (Module = 'Activities' OR Title = 'Activities') AND Id <> @CanonicalActParentId
                            );

                            DELETE FROM MenuItems
                            WHERE ParentId IS NULL AND (Module = 'Activities' OR Title = 'Activities') AND Id <> @CanonicalActParentId;
                        END

                        DECLARE @CanonicalActChildId UNIQUEIDENTIFIER = (
                            SELECT TOP 1 Id FROM MenuItems
                            WHERE RouteUrl = '/activities'
                            ORDER BY CASE WHEN TenantId IS NULL THEN 0 ELSE 1 END, SortOrder, Id
                        );

                        IF @CanonicalActChildId IS NULL
                        BEGIN
                            SET @CanonicalActChildId = NEWID();
                            INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive, TenantId, BranchId)
                            VALUES (@CanonicalActChildId, 'Clubs, Houses & Activities', '/activities', 'sports_kabaddi', @CanonicalActParentId, 1, 'Activities', 1, NULL, NULL);
                            SET @ActNeedsReset = 1;
                        END
                        ELSE
                        BEGIN
                            UPDATE MenuItems
                            SET Title = 'Clubs, Houses & Activities',
                                RouteUrl = '/activities',
                                Icon = 'sports_kabaddi',
                                ParentId = @CanonicalActParentId,
                                SortOrder = 1,
                                Module = 'Activities',
                                IsActive = 1,
                                TenantId = NULL,
                                BranchId = NULL
                            WHERE Id = @CanonicalActChildId;

                            DELETE FROM RolePermissions
                            WHERE MenuItemId IN (SELECT Id FROM MenuItems WHERE RouteUrl = '/activities' AND Id <> @CanonicalActChildId);

                            DELETE FROM MenuItems
                            WHERE RouteUrl = '/activities' AND Id <> @CanonicalActChildId;
                        END

                        IF @ActNeedsReset = 1 AND EXISTS (SELECT 1 FROM Roles)
                        BEGIN
                            DELETE FROM RolePermissions WHERE MenuItemId IN (@CanonicalActParentId, @CanonicalActChildId);

                            INSERT INTO RolePermissions (Id, RoleId, MenuItemId, CanView, CanCreate, CanEdit, CanDelete)
                            SELECT
                                NEWID(),
                                r.Id,
                                m.Id,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END
                            FROM Roles r
                            CROSS JOIN (VALUES (@CanonicalActParentId), (@CanonicalActChildId)) m(Id);
                        END
                    END

                    -- Add DivisionScope isolation column to SchoolHouses & CoCurricularActivities + seed Coaching Activities menu safely
                    BEGIN
                        IF OBJECT_ID('dbo.SchoolHouses') IS NOT NULL AND COL_LENGTH('dbo.SchoolHouses', 'DivisionScope') IS NULL
                            ALTER TABLE dbo.SchoolHouses ADD DivisionScope NVARCHAR(20) NOT NULL CONSTRAINT DF_SchoolHouses_DivisionScope DEFAULT 'School';

                        IF OBJECT_ID('dbo.CoCurricularActivities') IS NOT NULL AND COL_LENGTH('dbo.CoCurricularActivities', 'DivisionScope') IS NULL
                            ALTER TABLE dbo.CoCurricularActivities ADD DivisionScope NVARCHAR(20) NOT NULL CONSTRAINT DF_CoCurricularActivities_DivisionScope DEFAULT 'School';

                        DECLARE @CoachOpParentId UNIQUEIDENTIFIER = (
                            SELECT TOP 1 Id FROM MenuItems
                            WHERE ParentId IS NULL AND Module = 'Coaching'
                            ORDER BY SortOrder, Id
                        );
                        IF @CoachOpParentId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM MenuItems WHERE RouteUrl = '/coaching/activities')
                        BEGIN
                            DECLARE @CoachActMenuId UNIQUEIDENTIFIER = NEWID();
                            INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive, TenantId, BranchId)
                            VALUES (@CoachActMenuId, 'Batch Activities & Clubs', '/coaching/activities', 'sports_kabaddi', @CoachOpParentId, 10, 'Coaching', 1, NULL, NULL);

                            IF EXISTS (SELECT 1 FROM Roles)
                            BEGIN
                                INSERT INTO RolePermissions (Id, RoleId, MenuItemId, CanView, CanCreate, CanEdit, CanDelete)
                                SELECT
                                    NEWID(),
                                    r.Id,
                                    @CoachActMenuId,
                                    CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                    CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                    CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                    CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END
                                FROM Roles r;
                            END
                        END
                    END

                    -- Critical Performance Indexes for Fast Menu Routing & User Lookups
                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RolePermissions_RoleId_CanView' AND object_id = OBJECT_ID('RolePermissions'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_RolePermissions_RoleId_CanView ON RolePermissions(RoleId, CanView) INCLUDE (MenuItemId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MenuItems_IsActive_SortOrder' AND object_id = OBJECT_ID('MenuItems'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_MenuItems_IsActive_SortOrder ON MenuItems(IsActive, SortOrder);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Users_RoleId' AND object_id = OBJECT_ID('Users'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_Users_RoleId ON Users(RoleId);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Users_TenantId' AND object_id = OBJECT_ID('Users'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_Users_TenantId ON Users(TenantId);
                    END

                    -- Performance Indexes for Subjects & Curriculum Mapping
                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Subjects_TenantId_IsActive_Name' AND object_id = OBJECT_ID('Subjects'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_Subjects_TenantId_IsActive_Name ON Subjects(TenantId, IsActive, Name);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ClassSubjects_Tenant_Class' AND object_id = OBJECT_ID('ClassSubjects'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_ClassSubjects_Tenant_Class ON ClassSubjects(TenantId, ClassId) INCLUDE (SubjectId, TeacherId, DisplayOrder);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SchoolClasses_Tenant_Active_Display' AND object_id = OBJECT_ID('SchoolClasses'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_SchoolClasses_Tenant_Active_Display ON SchoolClasses(TenantId, IsActive, DisplayOrder) INCLUDE (Name, Code);
                    END

                    -- Performance Covering Indexes for High-Volume WhatsApp Audit Logs (Zero-Delete Fast Loading)
                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_WhatsAppLogs_TenantId_SentAt_Covering' AND object_id = OBJECT_ID('WhatsAppLogs'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_WhatsAppLogs_TenantId_SentAt_Covering ON WhatsAppLogs(TenantId, SentAt DESC) INCLUDE (RecipientPhone, StudentName, MessageType, Status, DeliveryState);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_WhatsAppLogs_MetaMessageId' AND object_id = OBJECT_ID('WhatsAppLogs'))
                    BEGIN
                        CREATE NONCLUSTERED INDEX IX_WhatsAppLogs_MetaMessageId ON WhatsAppLogs(MetaMessageId) WHERE MetaMessageId IS NOT NULL;
                    END

                    -- Ensure SubscriptionPlanConfigs table & default seed
                    IF OBJECT_ID('SubscriptionPlanConfigs') IS NULL
                    BEGIN
                        CREATE TABLE dbo.SubscriptionPlanConfigs (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            PlanCode NVARCHAR(50) NOT NULL DEFAULT 'PREMIUM',
                            PlanName NVARCHAR(100) NOT NULL DEFAULT 'Premium Enterprise Edition',
                            TrialDurationDays INT NOT NULL DEFAULT 90,
                            TrialFee DECIMAL(18, 2) NOT NULL DEFAULT 3000.00,
                            AnnualOneTimePrice DECIMAL(18, 2) NOT NULL DEFAULT 10000.00,
                            MonthlyRate DECIMAL(18, 2) NOT NULL DEFAULT 1000.00,
                            AnnualMonthlyTotal DECIMAL(18, 2) NOT NULL DEFAULT 12000.00,
                            SoftwareSetupFee DECIMAL(18, 2) NOT NULL DEFAULT 15000.00,
                            MaxStudentsLimit INT NOT NULL DEFAULT 1000,
                            MaxBranchesLimit INT NOT NULL DEFAULT 1,
                            AllowMultiBranchByDefault BIT NOT NULL DEFAULT 0,
                            IsActive BIT NOT NULL DEFAULT 1,
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedBy NVARCHAR(100) NULL
                        );

                        EXEC(N'INSERT INTO dbo.SubscriptionPlanConfigs (
                            Id, PlanCode, PlanName, TrialDurationDays, TrialFee,
                            AnnualOneTimePrice, MonthlyRate, AnnualMonthlyTotal, SoftwareSetupFee,
                            MaxStudentsLimit, MaxBranchesLimit, AllowMultiBranchByDefault, IsActive, UpdatedAt, UpdatedBy
                        ) VALUES (
                            NEWID(), ''PREMIUM'', ''Premium Enterprise Edition'', 90, 3000.00,
                            10000.00, 1000.00, 12000.00, 15000.00,
                            1000, 1, 0, 1, GETUTCDATE(), ''SYSTEM''
                        );');
                    END

                    IF OBJECT_ID('SubscriptionPlanConfigs') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SubscriptionPlanConfigs' AND COLUMN_NAME = 'AllowMultiBranchByDefault')
                        ALTER TABLE dbo.SubscriptionPlanConfigs ADD AllowMultiBranchByDefault BIT NOT NULL DEFAULT 0;

                    -- Ensure Platform Payment details in SubscriptionPlanConfigs
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SubscriptionPlanConfigs' AND COLUMN_NAME = 'PlatformUpiId')
                    BEGIN
                        ALTER TABLE dbo.SubscriptionPlanConfigs ADD 
                            PlatformUpiId NVARCHAR(100) NULL,
                            PlatformPayeeName NVARCHAR(150) NULL,
                            PlatformBankName NVARCHAR(100) NULL,
                            PlatformBankAccountNumber NVARCHAR(50) NULL,
                            PlatformBankIfsc NVARCHAR(30) NULL;

                        UPDATE dbo.SubscriptionPlanConfigs
                        SET PlatformUpiId = 'imserp@icici',
                            PlatformPayeeName = 'IMSERP Technologies',
                            PlatformBankName = 'ICICI Bank',
                            PlatformBankAccountNumber = '123405001234',
                            PlatformBankIfsc = 'ICIC0001234'
                        WHERE PlatformUpiId IS NULL;
                    END

                    -- Ensure SubscriptionRenewalRequests table exists
                    IF OBJECT_ID('SubscriptionRenewalRequests') IS NULL
                    BEGIN
                        CREATE TABLE dbo.SubscriptionRenewalRequests (
                            Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            TenantCode NVARCHAR(50) NOT NULL,
                            InstituteName NVARCHAR(200) NOT NULL,
                            PlanCode NVARCHAR(50) NOT NULL DEFAULT 'PREMIUM',
                            BillingCycle NVARCHAR(20) NOT NULL DEFAULT 'Annual',
                            Amount DECIMAL(18,2) NOT NULL,
                            PaymentMode NVARCHAR(30) NOT NULL DEFAULT 'UPI',
                            UtrNumber NVARCHAR(100) NULL,
                            Notes NVARCHAR(500) NULL,
                            Status NVARCHAR(30) NOT NULL DEFAULT 'Pending',
                            RequestedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            ProcessedAt DATETIME2 NULL,
                            ProcessedBy NVARCHAR(100) NULL,
                            AdminRemarks NVARCHAR(500) NULL
                        );
                    END
                    ELSE IF NOT EXISTS (SELECT 1 FROM dbo.SubscriptionPlanConfigs WHERE IsActive = 1)
                    BEGIN
                        EXEC(N'INSERT INTO dbo.SubscriptionPlanConfigs (
                            Id, PlanCode, PlanName, TrialDurationDays, TrialFee,
                            AnnualOneTimePrice, MonthlyRate, AnnualMonthlyTotal, SoftwareSetupFee,
                            MaxStudentsLimit, MaxBranchesLimit, AllowMultiBranchByDefault, IsActive, UpdatedAt, UpdatedBy
                        ) VALUES (
                            NEWID(), ''PREMIUM'', ''Premium Enterprise Edition'', 90, 3000.00,
                            10000.00, 1000.00, 12000.00, 15000.00,
                            1000, 1, 0, 1, GETUTCDATE(), ''SYSTEM''
                        );');
                    END

                    IF OBJECT_ID('SubscriptionPlanConfigs') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SubscriptionPlanConfigs' AND COLUMN_NAME = 'AllowMultiBranchByDefault')
                        ALTER TABLE dbo.SubscriptionPlanConfigs ADD AllowMultiBranchByDefault BIT NOT NULL DEFAULT 0;

                    -- Ensure Platform Payment details in SubscriptionPlanConfigs
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SubscriptionPlanConfigs' AND COLUMN_NAME = 'PlatformUpiId')
                    BEGIN
                        ALTER TABLE dbo.SubscriptionPlanConfigs ADD 
                            PlatformUpiId NVARCHAR(100) NULL,
                            PlatformPayeeName NVARCHAR(150) NULL,
                            PlatformBankName NVARCHAR(100) NULL,
                            PlatformBankAccountNumber NVARCHAR(50) NULL,
                            PlatformBankIfsc NVARCHAR(30) NULL;

                        UPDATE dbo.SubscriptionPlanConfigs
                        SET PlatformUpiId = 'imserp@icici',
                            PlatformPayeeName = 'IMSERP Technologies',
                            PlatformBankName = 'ICICI Bank',
                            PlatformBankAccountNumber = '123405001234',
                            PlatformBankIfsc = 'ICIC0001234'
                        WHERE PlatformUpiId IS NULL;
                    END

                    -- Ensure SubscriptionRenewalRequests table exists
                    IF OBJECT_ID('SubscriptionRenewalRequests') IS NULL
                    BEGIN
                        CREATE TABLE dbo.SubscriptionRenewalRequests (
                            Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            TenantCode NVARCHAR(50) NOT NULL,
                            InstituteName NVARCHAR(200) NOT NULL,
                            PlanCode NVARCHAR(50) NOT NULL DEFAULT 'PREMIUM',
                            BillingCycle NVARCHAR(20) NOT NULL DEFAULT 'Annual',
                            Amount DECIMAL(18,2) NOT NULL,
                            PaymentMode NVARCHAR(30) NOT NULL DEFAULT 'UPI',
                            UtrNumber NVARCHAR(100) NULL,
                            Notes NVARCHAR(500) NULL,
                            Status NVARCHAR(30) NOT NULL DEFAULT 'Pending',
                            RequestedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            ProcessedAt DATETIME2 NULL,
                            ProcessedBy NVARCHAR(100) NULL,
                            AdminRemarks NVARCHAR(500) NULL
                        );
                    END

                    -- Auto-migrate SmartBellSettings and Room Speaker columns
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Rooms') AND name = 'SpeakerIp')
                    BEGIN
                        ALTER TABLE dbo.Rooms ADD SpeakerIp NVARCHAR(100) NULL;
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Rooms') AND name = 'SpeakerPort')
                    BEGIN
                        ALTER TABLE dbo.Rooms ADD SpeakerPort INT NOT NULL CONSTRAINT DF_Rooms_SpeakerPort DEFAULT 80;
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Rooms') AND name = 'SpeakerProtocol')
                    BEGIN
                        ALTER TABLE dbo.Rooms ADD SpeakerProtocol NVARCHAR(60) NOT NULL CONSTRAINT DF_Rooms_SpeakerProtocol DEFAULT 'GenericHttp';
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Rooms') AND name = 'SpeakerEndpointTemplate')
                    BEGIN
                        ALTER TABLE dbo.Rooms ADD SpeakerEndpointTemplate NVARCHAR(500) NULL;
                    END
                    IF OBJECT_ID('dbo.StaffDepartments', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.StaffDepartments (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [Name] NVARCHAR(120) NOT NULL,
                            [Code] NVARCHAR(40) NULL,
                            [Description] NVARCHAR(300) NULL,
                            [IsActive] BIT NOT NULL DEFAULT 1,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StaffDepartments_Tenant_Branch ON dbo.StaffDepartments ([TenantId], [BranchId]);
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Teachers') AND name = 'ClassificationId')
                    BEGIN
                        ALTER TABLE dbo.Teachers ADD ClassificationId UNIQUEIDENTIFIER NULL;
                    END
                    IF OBJECT_ID('dbo.StaffClassifications', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.StaffClassifications (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [Name] NVARCHAR(120) NOT NULL,
                            [CodePrefix] NVARCHAR(20) NULL,
                            [BaseStaffType] INT NOT NULL DEFAULT 1,
                            [Description] NVARCHAR(300) NULL,
                            [IsActive] BIT NOT NULL DEFAULT 1,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StaffClassifications_Tenant_Branch ON dbo.StaffClassifications ([TenantId], [BranchId]);

                        INSERT INTO dbo.StaffClassifications ([Id], [TenantId], [BranchId], [Name], [CodePrefix], [BaseStaffType], [Description], [IsActive], [CreatedAt], [UpdatedAt])
                        SELECT NEWID(), t.Id, NULL, v.Name, v.CodePrefix, v.BaseStaffType, v.Description, 1, GETUTCDATE(), GETUTCDATE()
                        FROM dbo.Tenants t
                        CROSS JOIN (VALUES
                            (N'Teaching Faculty (Teacher / Lecturer)', N'TCH', 1, N'School and Coaching academic faculty members'),
                            (N'Administrative & Management (Admin / Principal)', N'ADM', 2, N'Principal, Vice Principal, Coordinators and Office Administration'),
                            (N'HR & Operations', N'HR', 2, N'Human Resources and campus operations'),
                            (N'Accounts & Finance (Accountant / Cashier)', N'ACC', 2, N'Accounts, fee billing and payroll finance staff'),
                            (N'Support & Facility Staff (Librarian / Lab / Front Office)', N'SUP', 2, N'Librarian, Lab Assistant, Front Desk, Transport and Support staff')
                        ) v(Name, CodePrefix, BaseStaffType, Description)
                        WHERE t.IsActive = 1 AND (t.HasSchoolModule = 1 OR t.HasCoachingModule = 1);
                    END
                    IF OBJECT_ID('dbo.StaffDesignations', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.StaffDesignations (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [Name] NVARCHAR(120) NOT NULL,
                            [Code] NVARCHAR(40) NULL,
                            [Description] NVARCHAR(300) NULL,
                            [IsActive] BIT NOT NULL DEFAULT 1,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StaffDesignations_Tenant_Branch ON dbo.StaffDesignations ([TenantId], [BranchId]);

                        INSERT INTO dbo.StaffDesignations ([Id], [TenantId], [BranchId], [Name], [Code], [Description], [IsActive], [CreatedAt], [UpdatedAt])
                        SELECT NEWID(), tr.TenantId, NULL, LTRIM(RTRIM(tr.Designation)), NULL, N'Existing Staff Designation', 1, GETUTCDATE(), GETUTCDATE()
                        FROM dbo.Teachers tr
                        WHERE tr.Designation IS NOT NULL AND LTRIM(RTRIM(tr.Designation)) <> N''
                        GROUP BY tr.TenantId, LTRIM(RTRIM(tr.Designation));

                        INSERT INTO dbo.StaffDesignations ([Id], [TenantId], [BranchId], [Name], [Code], [Description], [IsActive], [CreatedAt], [UpdatedAt])
                        SELECT NEWID(), t.Id, NULL, v.Name, v.Code, v.Description, 1, GETUTCDATE(), GETUTCDATE()
                        FROM dbo.Tenants t
                        CROSS JOIN (VALUES
                            (N'Principal', N'PRIN', N'Head of Institution'),
                            (N'Vice Principal', N'VP', N'Deputy Academic and Admin Head'),
                            (N'Academic Coordinator', N'COORD', N'Wing or Academic Coordinator'),
                            (N'Head of Department (HOD)', N'HOD', N'Subject Department Head'),
                            (N'PGT (Post Graduate Teacher)', N'PGT', N'Senior Secondary Faculty'),
                            (N'TGT (Trained Graduate Teacher)', N'TGT', N'Secondary School Faculty'),
                            (N'PRT (Primary Teacher)', N'PRT', N'Primary School Faculty'),
                            (N'Senior Lecturer / Faculty', N'LECT', N'Senior Teaching Faculty'),
                            (N'Assistant Teacher', N'AT', N'Assistant Teaching Staff'),
                            (N'HR Manager', N'HRM', N'Human Resources Manager'),
                            (N'Accountant', N'ACC', N'Accounts and Payroll Officer'),
                            (N'Front Desk Executive', N'FDE', N'Reception and Admissions Desk'),
                            (N'Librarian', N'LIB', N'Library Incharge'),
                            (N'Lab Assistant', N'LAB', N'Laboratory Support Staff')
                        ) v(Name, Code, Description)
                        WHERE t.IsActive = 1 AND (t.HasSchoolModule = 1 OR t.HasCoachingModule = 1)
                          AND NOT EXISTS (
                              SELECT 1 FROM dbo.StaffDesignations d
                              WHERE d.TenantId = t.Id AND LOWER(LTRIM(RTRIM(d.Name))) = LOWER(v.Name)
                          );
                    END
                    ;WITH DesigDedup AS (
                        SELECT Id, ROW_NUMBER() OVER (PARTITION BY TenantId, BranchId, LOWER(LTRIM(RTRIM(Name))) ORDER BY CreatedAt ASC, Id ASC) AS rn
                        FROM dbo.StaffDesignations
                    )
                    DELETE FROM DesigDedup WHERE rn > 1;
                    ;WITH ClsDedup AS (
                        SELECT Id, ROW_NUMBER() OVER (PARTITION BY TenantId, BranchId, LOWER(LTRIM(RTRIM(Name))) ORDER BY CreatedAt ASC, Id ASC) AS rn
                        FROM dbo.StaffClassifications
                    )
                    DELETE FROM ClsDedup WHERE rn > 1;
                    -- Co-Curricular Activities, Houses, Enrollments, Attendance & Report Card Co-Scholastic Grades
                    IF OBJECT_ID('dbo.SchoolHouses', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.SchoolHouses (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [Name] NVARCHAR(120) NOT NULL,
                            [ColorHex] NVARCHAR(20) NOT NULL DEFAULT '#2563eb',
                            [Motto] NVARCHAR(250) NULL,
                            [CoordinatorTeacherId] UNIQUEIDENTIFIER NULL,
                            [CoordinatorName] NVARCHAR(150) NULL,
                            [BonusPoints] INT NOT NULL DEFAULT 0,
                            [IsActive] BIT NOT NULL DEFAULT 1,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_SchoolHouses_Tenant_Branch ON dbo.SchoolHouses ([TenantId], [BranchId]);
                    END
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Students') AND name = 'HouseId')
                    BEGIN
                        ALTER TABLE dbo.Students ADD HouseId UNIQUEIDENTIFIER NULL;
                    END
                    IF OBJECT_ID('dbo.CoCurricularActivities', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.CoCurricularActivities (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [Title] NVARCHAR(180) NOT NULL,
                            [Category] NVARCHAR(60) NOT NULL DEFAULT 'Sports',
                            [ActivityType] NVARCHAR(60) NOT NULL DEFAULT 'Club',
                            [SchoolEventId] UNIQUEIDENTIFIER NULL,
                            [CoachTeacherId] UNIQUEIDENTIFIER NULL,
                            [CoachName] NVARCHAR(150) NULL,
                            [ScheduleText] NVARCHAR(180) NULL,
                            [Venue] NVARCHAR(180) NULL,
                            [MaxCapacity] INT NULL,
                            [AcademicSession] NVARCHAR(40) NULL,
                            [Description] NVARCHAR(1000) NULL,
                            [IsActive] BIT NOT NULL DEFAULT 1,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_CoCurricularActivities_Tenant_Branch ON dbo.CoCurricularActivities ([TenantId], [BranchId]);
                    END
                    IF OBJECT_ID('dbo.StudentActivityEnrollments', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.StudentActivityEnrollments (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [ActivityId] UNIQUEIDENTIFIER NOT NULL,
                            [StudentId] UNIQUEIDENTIFIER NOT NULL,
                            [RoleTitle] NVARCHAR(80) NOT NULL DEFAULT 'Participant',
                            [Status] NVARCHAR(40) NOT NULL DEFAULT 'Active',
                            [PerformanceGrade] NVARCHAR(16) NULL,
                            [HousePointsEarned] INT NOT NULL DEFAULT 0,
                            [Remarks] NVARCHAR(400) NULL,
                            [EnrolledAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StudentActivityEnrollments_Tenant_Activity ON dbo.StudentActivityEnrollments ([TenantId], [ActivityId]);
                        CREATE UNIQUE INDEX UX_StudentActivityEnrollments_Activity_Student ON dbo.StudentActivityEnrollments ([ActivityId], [StudentId]);
                    END
                    IF OBJECT_ID('dbo.StudentActivityAttendances', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.StudentActivityAttendances (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [ActivityId] UNIQUEIDENTIFIER NOT NULL,
                            [StudentId] UNIQUEIDENTIFIER NOT NULL,
                            [SessionDate] DATETIME2 NOT NULL,
                            [Status] NVARCHAR(30) NOT NULL DEFAULT 'Present',
                            [Remarks] NVARCHAR(300) NULL,
                            [MarkedBy] NVARCHAR(150) NULL,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StudentActivityAttendances_Tenant_Activity_Date ON dbo.StudentActivityAttendances ([TenantId], [ActivityId], [SessionDate]);
                    END
                    IF OBJECT_ID('dbo.StudentCoScholasticGrades', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.StudentCoScholasticGrades (
                            [Id] UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            [TenantId] UNIQUEIDENTIFIER NOT NULL,
                            [BranchId] UNIQUEIDENTIFIER NULL,
                            [StudentId] UNIQUEIDENTIFIER NOT NULL,
                            [ClassId] UNIQUEIDENTIFIER NULL,
                            [SectionId] UNIQUEIDENTIFIER NULL,
                            [AcademicYear] NVARCHAR(40) NOT NULL,
                            [ExamType] NVARCHAR(80) NOT NULL,
                            [AreaName] NVARCHAR(150) NOT NULL,
                            [Grade] NVARCHAR(16) NOT NULL DEFAULT 'A',
                            [Remarks] NVARCHAR(300) NULL,
                            [UpdatedBy] NVARCHAR(150) NULL,
                            [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_StudentCoScholasticGrades_Tenant_Class ON dbo.StudentCoScholasticGrades ([TenantId], [ClassId], [AcademicYear], [ExamType]);
                    END
                    IF OBJECT_ID('dbo.SmartBellSettings', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.SmartBellSettings (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            IsEnabled BIT NOT NULL DEFAULT 1,
                            PreBellWarningMinutes INT NOT NULL DEFAULT 2,
                            VoiceAnnouncementEnabled BIT NOT NULL DEFAULT 1,
                            VoiceLanguage NVARCHAR(50) NOT NULL DEFAULT 'hi-IN',
                            BellType NVARCHAR(50) NOT NULL DEFAULT 'ElectricGong',
                            BellDurationSeconds INT NOT NULL DEFAULT 3,
                            LunchBellDurationSeconds INT NOT NULL DEFAULT 8,
                            DismissalBellDurationSeconds INT NOT NULL DEFAULT 12,
                            Volume INT NOT NULL DEFAULT 100,
                            BroadcastMode NVARCHAR(50) NOT NULL DEFAULT 'AllCall',
                            SilentOnHolidays BIT NOT NULL DEFAULT 1,
                            WarningTemplateHi NVARCHAR(500) NOT NULL DEFAULT '',
                            WarningTemplateEn NVARCHAR(500) NOT NULL DEFAULT '',
                            PeriodOverTemplateHi NVARCHAR(500) NOT NULL DEFAULT '',
                            PeriodOverTemplateEn NVARCHAR(500) NOT NULL DEFAULT '',
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    -- =========================================================================
                    -- ORNAMENTS ERP MODULE (DEDICATED [orn] SCHEMA - 100% SEPARATE FROM SCHOOL)
                    -- =========================================================================
                    IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'orn')
                        EXEC('CREATE SCHEMA [orn]');

                    IF OBJECT_ID('orn.MetalRates', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.MetalRates (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            MetalType NVARCHAR(40) NOT NULL DEFAULT 'Gold',
                            Purity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            RatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            EffectiveDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedByName NVARCHAR(150) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_MetalRates_Tenant ON orn.MetalRates (TenantId, BranchId, MetalType, Purity);
                    END

                    IF OBJECT_ID('orn.Categories', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.Categories (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Name NVARCHAR(120) NOT NULL,
                            Code NVARCHAR(40) NULL,
                            MetalType NVARCHAR(40) NOT NULL DEFAULT 'Gold',
                            DefaultPurity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            DefaultHsnCode NVARCHAR(20) NOT NULL DEFAULT '7113',
                            DefaultGstPercent DECIMAL(18,2) NOT NULL DEFAULT 3.00,
                            Description NVARCHAR(300) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_Categories_Tenant ON orn.Categories (TenantId, Name);
                    END

                    IF OBJECT_ID('orn.Racks', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.Racks (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            RackCode NVARCHAR(40) NULL,
                            Name NVARCHAR(120) NOT NULL,
                            RackType NVARCHAR(40) NOT NULL DEFAULT 'Display Counter',
                            Description NVARCHAR(300) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_Racks_Tenant ON orn.Racks (TenantId, BranchId, Name);
                    END

                    IF OBJECT_ID('orn.Items', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.Items (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            CategoryId UNIQUEIDENTIFIER NULL REFERENCES orn.Categories(Id) ON DELETE SET NULL,
                            ItemCode NVARCHAR(60) NOT NULL,
                            HuidCode NVARCHAR(40) NULL,
                            Barcode NVARCHAR(80) NULL,
                            ItemName NVARCHAR(200) NOT NULL,
                            MetalType NVARCHAR(40) NOT NULL DEFAULT 'Gold',
                            Purity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            Unit NVARCHAR(20) NOT NULL DEFAULT 'Pcs',
                            HsnCode NVARCHAR(20) NOT NULL DEFAULT '7113',
                            DefaultRatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingChargeType NVARCHAR(30) NOT NULL DEFAULT 'PerGram',
                            MakingChargeValue DECIMAL(18,2) NOT NULL DEFAULT 0,
                            WastagePercent DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstPercent DECIMAL(18,2) NOT NULL DEFAULT 3.00,
                            CurrentQty INT NOT NULL DEFAULT 0,
                            CurrentGrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            CurrentStoneWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            CurrentNetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            ReorderLevelQty INT NOT NULL DEFAULT 2,
                            LocationVault NVARCHAR(100) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_Items_Tenant_Code ON orn.Items (TenantId, ItemCode);
                    END
                    IF COL_LENGTH('orn.Items', 'RackId') IS NULL
                        ALTER TABLE orn.Items ADD RackId UNIQUEIDENTIFIER NULL;

                    IF OBJECT_ID('orn.Parties', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.Parties (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            PartyType NVARCHAR(30) NOT NULL DEFAULT 'Customer',
                            PartyCode NVARCHAR(50) NULL,
                            FullName NVARCHAR(180) NOT NULL,
                            CompanyName NVARCHAR(200) NULL,
                            Mobile NVARCHAR(30) NOT NULL,
                            WhatsAppPhone NVARCHAR(30) NULL,
                            Email NVARCHAR(150) NULL,
                            Address NVARCHAR(400) NULL,
                            PinCode NVARCHAR(15) NULL,
                            Country NVARCHAR(100) NULL DEFAULT 'INDIA',
                            City NVARCHAR(100) NULL,
                            State NVARCHAR(100) NULL,
                            District NVARCHAR(100) NULL,
                            Block NVARCHAR(100) NULL,
                            Panchayat NVARCHAR(100) NULL,
                            CityOrVillage NVARCHAR(120) NULL,
                            HouseStreet NVARCHAR(250) NULL,
                            Gstin NVARCHAR(30) NULL,
                            PanNumber NVARCHAR(30) NULL,
                            CreditLimit DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OpeningBalance DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OpeningBalanceType NVARCHAR(10) NOT NULL DEFAULT 'Dr',
                            CurrentBalance DECIMAL(18,2) NOT NULL DEFAULT 0,
                            Notes NVARCHAR(400) NULL,
                            IsActive BIT NOT NULL DEFAULT 1,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            UpdatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_Parties_Tenant ON orn.Parties (TenantId, PartyType, Mobile);
                    END
                    IF COL_LENGTH('orn.Parties', 'PinCode') IS NULL ALTER TABLE orn.Parties ADD PinCode NVARCHAR(15) NULL;
                    IF COL_LENGTH('orn.Parties', 'Country') IS NULL ALTER TABLE orn.Parties ADD Country NVARCHAR(100) NULL DEFAULT 'INDIA';
                    IF COL_LENGTH('orn.Parties', 'District') IS NULL ALTER TABLE orn.Parties ADD District NVARCHAR(100) NULL;
                    IF COL_LENGTH('orn.Parties', 'Block') IS NULL ALTER TABLE orn.Parties ADD Block NVARCHAR(100) NULL;
                    IF COL_LENGTH('orn.Parties', 'Panchayat') IS NULL ALTER TABLE orn.Parties ADD Panchayat NVARCHAR(100) NULL;
                    IF COL_LENGTH('orn.Parties', 'CityOrVillage') IS NULL ALTER TABLE orn.Parties ADD CityOrVillage NVARCHAR(120) NULL;
                    IF COL_LENGTH('orn.Parties', 'HouseStreet') IS NULL ALTER TABLE orn.Parties ADD HouseStreet NVARCHAR(250) NULL;

                    IF OBJECT_ID('orn.PurchaseOrders', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.PurchaseOrders (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            SupplierId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Parties(Id),
                            PoNumber NVARCHAR(50) NOT NULL,
                            PoDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            SupplierInvoiceNo NVARCHAR(80) NULL,
                            Status NVARCHAR(30) NOT NULL DEFAULT 'Received',
                            TotalQty INT NOT NULL DEFAULT 0,
                            TotalGrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            TotalStoneWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            TotalNetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            SubTotalAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            DiscountAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GrandTotal DECIMAL(18,2) NOT NULL DEFAULT 0,
                            PaidAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            BalanceAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            PaymentMode NVARCHAR(40) NOT NULL DEFAULT 'Credit',
                            Remarks NVARCHAR(400) NULL,
                            CreatedByName NVARCHAR(150) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_PO_Tenant_Date ON orn.PurchaseOrders (TenantId, PoDate DESC);
                    END

                    IF OBJECT_ID('orn.PurchaseOrderItems', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.PurchaseOrderItems (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            PurchaseOrderId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.PurchaseOrders(Id) ON DELETE CASCADE,
                            OrnamentItemId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Items(Id),
                            ItemName NVARCHAR(200) NOT NULL,
                            MetalType NVARCHAR(40) NOT NULL DEFAULT 'Gold',
                            Purity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            Qty INT NOT NULL DEFAULT 1,
                            GrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            StoneWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            NetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            RatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingCharges DECIMAL(18,2) NOT NULL DEFAULT 0,
                            StoneCharges DECIMAL(18,2) NOT NULL DEFAULT 0,
                            TaxableAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstPercent DECIMAL(18,2) NOT NULL DEFAULT 3.00,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            LineTotal DECIMAL(18,2) NOT NULL DEFAULT 0
                        );
                    END

                    IF OBJECT_ID('orn.PurchaseReturns', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.PurchaseReturns (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            SupplierId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Parties(Id),
                            PurchaseOrderId UNIQUEIDENTIFIER NULL REFERENCES orn.PurchaseOrders(Id) ON DELETE SET NULL,
                            PrNumber NVARCHAR(50) NOT NULL,
                            ReturnDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            Reason NVARCHAR(300) NULL,
                            Status NVARCHAR(30) NOT NULL DEFAULT 'Confirmed',
                            TotalQty INT NOT NULL DEFAULT 0,
                            TotalGrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            TotalNetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            SubTotalAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GrandTotal DECIMAL(18,2) NOT NULL DEFAULT 0,
                            SettlementMode NVARCHAR(40) NOT NULL DEFAULT 'LedgerCredit',
                            Remarks NVARCHAR(400) NULL,
                            CreatedByName NVARCHAR(150) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF OBJECT_ID('orn.PurchaseReturnItems', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.PurchaseReturnItems (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            PurchaseReturnId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.PurchaseReturns(Id) ON DELETE CASCADE,
                            OrnamentItemId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Items(Id),
                            ItemName NVARCHAR(200) NOT NULL,
                            Purity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            Qty INT NOT NULL DEFAULT 1,
                            GrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            NetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            RatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingCharges DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstPercent DECIMAL(18,2) NOT NULL DEFAULT 3.00,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            LineTotal DECIMAL(18,2) NOT NULL DEFAULT 0
                        );
                    END

                    IF OBJECT_ID('orn.SalesOrders', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.SalesOrders (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            CustomerId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Parties(Id),
                            SoNumber NVARCHAR(50) NOT NULL,
                            InvoiceNumber NVARCHAR(50) NOT NULL,
                            OrderDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            OrderType NVARCHAR(30) NOT NULL DEFAULT 'TaxInvoice',
                            Status NVARCHAR(30) NOT NULL DEFAULT 'Completed',
                            TotalQty INT NOT NULL DEFAULT 0,
                            TotalGrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            TotalStoneWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            TotalNetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            SubTotalAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            DiscountAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            OldGoldExchangeWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            OldGoldExchangeAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GrandTotal DECIMAL(18,2) NOT NULL DEFAULT 0,
                            PaidAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            BalanceAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            PaymentMode NVARCHAR(40) NOT NULL DEFAULT 'Cash',
                            TransactionRef NVARCHAR(120) NULL,
                            SalesPersonName NVARCHAR(150) NULL,
                            Remarks NVARCHAR(400) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_SO_Tenant_Date ON orn.SalesOrders (TenantId, OrderDate DESC);
                    END

                    IF OBJECT_ID('orn.SalesOrderItems', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.SalesOrderItems (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            SalesOrderId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.SalesOrders(Id) ON DELETE CASCADE,
                            OrnamentItemId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Items(Id),
                            ItemName NVARCHAR(200) NOT NULL,
                            HuidCode NVARCHAR(40) NULL,
                            MetalType NVARCHAR(40) NOT NULL DEFAULT 'Gold',
                            Purity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            Qty INT NOT NULL DEFAULT 1,
                            GrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            StoneWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            NetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            RatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingCharges DECIMAL(18,2) NOT NULL DEFAULT 0,
                            StoneCharges DECIMAL(18,2) NOT NULL DEFAULT 0,
                            DiscountAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            TaxableAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstPercent DECIMAL(18,2) NOT NULL DEFAULT 3.00,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            LineTotal DECIMAL(18,2) NOT NULL DEFAULT 0
                        );
                    END

                    IF OBJECT_ID('orn.SaleReturns', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.SaleReturns (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            CustomerId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Parties(Id),
                            SalesOrderId UNIQUEIDENTIFIER NULL REFERENCES orn.SalesOrders(Id) ON DELETE SET NULL,
                            SrNumber NVARCHAR(50) NOT NULL,
                            ReturnDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            Reason NVARCHAR(300) NULL,
                            Status NVARCHAR(30) NOT NULL DEFAULT 'Confirmed',
                            TotalQty INT NOT NULL DEFAULT 0,
                            TotalGrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            TotalNetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            SubTotalAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GrandTotal DECIMAL(18,2) NOT NULL DEFAULT 0,
                            RefundAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            RefundMode NVARCHAR(40) NOT NULL DEFAULT 'LedgerAdjust',
                            Remarks NVARCHAR(400) NULL,
                            CreatedByName NVARCHAR(150) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                    END

                    IF OBJECT_ID('orn.SaleReturnItems', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.SaleReturnItems (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            SaleReturnId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.SaleReturns(Id) ON DELETE CASCADE,
                            OrnamentItemId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Items(Id),
                            ItemName NVARCHAR(200) NOT NULL,
                            Purity NVARCHAR(60) NOT NULL DEFAULT '22K (916)',
                            Qty INT NOT NULL DEFAULT 1,
                            GrossWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            NetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            RatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            MakingCharges DECIMAL(18,2) NOT NULL DEFAULT 0,
                            GstPercent DECIMAL(18,2) NOT NULL DEFAULT 3.00,
                            GstAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            LineTotal DECIMAL(18,2) NOT NULL DEFAULT 0
                        );
                    END

                    IF OBJECT_ID('orn.StockMovements', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.StockMovements (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            OrnamentItemId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Items(Id),
                            MovementType NVARCHAR(30) NOT NULL DEFAULT 'OPENING',
                            ReferenceType NVARCHAR(40) NOT NULL DEFAULT '',
                            ReferenceId UNIQUEIDENTIFIER NULL,
                            ReferenceNumber NVARCHAR(60) NOT NULL DEFAULT '',
                            QtyChange INT NOT NULL DEFAULT 0,
                            GrossWeightChange DECIMAL(18,3) NOT NULL DEFAULT 0,
                            NetWeightChange DECIMAL(18,3) NOT NULL DEFAULT 0,
                            BalanceQty INT NOT NULL DEFAULT 0,
                            BalanceNetWeight DECIMAL(18,3) NOT NULL DEFAULT 0,
                            RatePerGram DECIMAL(18,2) NOT NULL DEFAULT 0,
                            Notes NVARCHAR(300) NULL,
                            CreatedByName NVARCHAR(150) NULL,
                            MovementDate DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE INDEX IX_Orn_StockMovements_Tenant_Item ON orn.StockMovements (TenantId, OrnamentItemId, MovementDate DESC);
                    END

                    IF OBJECT_ID('orn.PartyLedgers', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.PartyLedgers (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            PartyId UNIQUEIDENTIFIER NOT NULL REFERENCES orn.Parties(Id),
                            EntryType NVARCHAR(40) NOT NULL,
                            VoucherNumber NVARCHAR(60) NOT NULL,
                            ReferenceId UNIQUEIDENTIFIER NULL,
                            DebitAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            CreditAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
                            RunningBalance DECIMAL(18,2) NOT NULL DEFAULT 0,
                            PaymentMode NVARCHAR(40) NOT NULL DEFAULT 'Ledger',
                            TransactionRef NVARCHAR(120) NULL,
                            Narration NVARCHAR(400) NULL,
                            EntryDate DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                            CreatedByName NVARCHAR(150) NULL
                        );
                        CREATE INDEX IX_Orn_PartyLedgers_Tenant_Party ON orn.PartyLedgers (TenantId, PartyId, EntryDate DESC);
                    END

                    IF OBJECT_ID('orn.BillSequences', 'U') IS NULL
                    BEGIN
                        CREATE TABLE orn.BillSequences (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            TenantId UNIQUEIDENTIFIER NOT NULL,
                            BranchId UNIQUEIDENTIFIER NULL,
                            Prefix NVARCHAR(20) NOT NULL,
                            FiscalYear NVARCHAR(20) NOT NULL,
                            LastNumber INT NOT NULL DEFAULT 0
                        );
                    END

                    IF OBJECT_ID('dbo.GeoDirectoryEntries', 'U') IS NULL
                    BEGIN
                        CREATE TABLE dbo.GeoDirectoryEntries (
                            Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
                            Level NVARCHAR(20) NOT NULL,
                            ParentKey NVARCHAR(300) NOT NULL,
                            Name NVARCHAR(200) NOT NULL,
                            PinCode NVARCHAR(15) NULL,
                            LgdCode NVARCHAR(30) NULL,
                            Source NVARCHAR(50) NULL,
                            CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE()
                        );
                        CREATE UNIQUE INDEX UX_GeoDirectoryEntries_Level_Parent_Name ON dbo.GeoDirectoryEntries (Level, ParentKey, Name);
                        CREATE INDEX IX_GeoDirectoryEntries_Level_Parent ON dbo.GeoDirectoryEntries (Level, ParentKey);
                    END

                    -- Global Dynamic Menu Seeding for 'Ornaments' Module (SuperAdmin enabled; tenant roles via Roles & Permissions)
                    BEGIN
                        DECLARE @OrnParentId UNIQUEIDENTIFIER = (
                            SELECT TOP 1 Id FROM MenuItems WHERE ParentId IS NULL AND Module = 'Ornaments' AND Title = 'Ornaments ERP'
                        );
                        IF @OrnParentId IS NULL
                        BEGIN
                            SET @OrnParentId = NEWID();
                            INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive, TenantId, BranchId)
                            VALUES (@OrnParentId, 'Ornaments ERP', NULL, 'diamond', NULL, 2, 'Ornaments', 1, NULL, NULL);

                            INSERT INTO RolePermissions (Id, RoleId, MenuItemId, CanView, CanCreate, CanEdit, CanDelete)
                            SELECT NEWID(), r.Id, @OrnParentId,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END,
                                CASE WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1 ELSE 0 END
                            FROM Roles r;
                        END

                        DECLARE @OrnMenus TABLE (Title NVARCHAR(120), RouteUrl NVARCHAR(150), Icon NVARCHAR(60), SortOrder INT);
                        INSERT INTO @OrnMenus VALUES
                            ('Ornaments Dashboard', '/ornaments/dashboard', 'dashboard', 1),
                            ('Metal Rates & Catalog', '/ornaments/masters', 'diamond', 2),
                            ('Customers & Suppliers', '/ornaments/parties', 'storefront', 3),
                            ('Purchase Order & Return', '/ornaments/purchase', 'shopping_cart', 4),
                            ('Sales Billing & Return', '/ornaments/sales', 'point_of_sale', 5),
                            ('Vault Stock & History', '/ornaments/stock', 'inventory_2', 6),
                            ('Party Ledger & Vouchers', '/ornaments/ledger', 'account_balance_wallet', 7),
                            ('Payment History & Reversals', '/ornaments/payments', 'history', 8),
                            ('Stock Register', '/ornaments/stock-register', 'analytics', 9);

                        INSERT INTO MenuItems (Id, Title, RouteUrl, Icon, ParentId, SortOrder, Module, IsActive, TenantId, BranchId)
                        SELECT NEWID(), m.Title, m.RouteUrl, m.Icon, @OrnParentId, m.SortOrder, 'Ornaments', 1, NULL, NULL
                        FROM @OrnMenus m
                        WHERE NOT EXISTS (SELECT 1 FROM MenuItems mi WHERE mi.RouteUrl = m.RouteUrl);

                        INSERT INTO RolePermissions (Id, RoleId, MenuItemId, CanView, CanCreate, CanEdit, CanDelete)
                        SELECT NEWID(), r.Id, mi.Id,
                            CASE
                                WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1
                                WHEN mi.RouteUrl = '/ornaments/payments' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpL
                                    INNER JOIN MenuItems miL ON rpL.MenuItemId = miL.Id
                                    WHERE rpL.RoleId = r.Id AND miL.RouteUrl = '/ornaments/ledger' AND rpL.CanView = 1
                                ) THEN 1
                                WHEN mi.RouteUrl = '/ornaments/stock-register' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpS
                                    INNER JOIN MenuItems miS ON rpS.MenuItemId = miS.Id
                                    WHERE rpS.RoleId = r.Id AND miS.RouteUrl = '/ornaments/stock' AND rpS.CanView = 1
                                ) THEN 1
                                ELSE 0
                            END,
                            CASE
                                WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1
                                WHEN mi.RouteUrl = '/ornaments/payments' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpL
                                    INNER JOIN MenuItems miL ON rpL.MenuItemId = miL.Id
                                    WHERE rpL.RoleId = r.Id AND miL.RouteUrl = '/ornaments/ledger' AND rpL.CanCreate = 1
                                ) THEN 1
                                WHEN mi.RouteUrl = '/ornaments/stock-register' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpS
                                    INNER JOIN MenuItems miS ON rpS.MenuItemId = miS.Id
                                    WHERE rpS.RoleId = r.Id AND miS.RouteUrl = '/ornaments/stock' AND rpS.CanCreate = 1
                                ) THEN 1
                                ELSE 0
                            END,
                            CASE
                                WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1
                                WHEN mi.RouteUrl = '/ornaments/payments' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpL
                                    INNER JOIN MenuItems miL ON rpL.MenuItemId = miL.Id
                                    WHERE rpL.RoleId = r.Id AND miL.RouteUrl = '/ornaments/ledger' AND rpL.CanEdit = 1
                                ) THEN 1
                                WHEN mi.RouteUrl = '/ornaments/stock-register' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpS
                                    INNER JOIN MenuItems miS ON rpS.MenuItemId = miS.Id
                                    WHERE rpS.RoleId = r.Id AND miS.RouteUrl = '/ornaments/stock' AND rpS.CanEdit = 1
                                ) THEN 1
                                ELSE 0
                            END,
                            CASE
                                WHEN REPLACE(LOWER(ISNULL(r.Name, '')), ' ', '') = 'superadmin' THEN 1
                                WHEN mi.RouteUrl = '/ornaments/payments' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpL
                                    INNER JOIN MenuItems miL ON rpL.MenuItemId = miL.Id
                                    WHERE rpL.RoleId = r.Id AND miL.RouteUrl = '/ornaments/ledger' AND rpL.CanDelete = 1
                                ) THEN 1
                                WHEN mi.RouteUrl = '/ornaments/stock-register' AND EXISTS (
                                    SELECT 1 FROM RolePermissions rpS
                                    INNER JOIN MenuItems miS ON rpS.MenuItemId = miS.Id
                                    WHERE rpS.RoleId = r.Id AND miS.RouteUrl = '/ornaments/stock' AND rpS.CanDelete = 1
                                ) THEN 1
                                ELSE 0
                            END
                        FROM Roles r
                        CROSS JOIN MenuItems mi
                        WHERE mi.Module = 'Ornaments'
                          AND NOT EXISTS (SELECT 1 FROM RolePermissions rp WHERE rp.RoleId = r.Id AND rp.MenuItemId = mi.Id);
                    END

                    -- Seed 5 standard Jewellery Showroom Racks & Safes per Ornaments-enabled Tenant (multi-tenant safe, idempotent)
                    IF OBJECT_ID('orn.Racks', 'U') IS NOT NULL
                    BEGIN
                        ;WITH OrnTenants AS (
                            SELECT t.Id AS TenantId
                            FROM dbo.Tenants t
                            WHERE t.HasOrnamentsModule = 1
                               OR ISNULL(t.LicensedModules, '') LIKE '%Ornaments%'
                               OR EXISTS (SELECT 1 FROM orn.Items i WHERE i.TenantId = t.Id)
                        ),
                        DefaultRacks AS (
                            SELECT 'RACK-A1' AS RackCode, N'Gold Chains & Necklaces Display' AS Name, N'Display Counter' AS RackType, N'Main front glass counter for chains, harams & mangalsutras' AS Description
                            UNION ALL SELECT 'RACK-B1', N'Rings, Earrings & Studs Tray', N'Display Counter', N'Ring & earring velvet showcase tray counter'
                            UNION ALL SELECT 'RACK-C1', N'Bangles, Kada & Bracelet Stand', N'Display Counter', N'Bangles, kangan & gents kada display rack'
                            UNION ALL SELECT 'SAFE-A1', N'Bullion Coins & Bridal Strong Room', N'Strong Room Safe', N'High-security safe for gold coins, bars & bridal sets'
                            UNION ALL SELECT 'VAULT-A1', N'Silverware & Payal Locker', N'Locker', N'Silver payal, idol & gift items locker'
                        )
                        INSERT INTO orn.Racks (Id, TenantId, BranchId, RackCode, Name, RackType, Description, IsActive, CreatedAt, UpdatedAt)
                        SELECT NEWID(), ot.TenantId, NULL, dr.RackCode, dr.Name, dr.RackType, dr.Description, 1, GETUTCDATE(), GETUTCDATE()
                        FROM OrnTenants ot
                        CROSS JOIN DefaultRacks dr
                        WHERE NOT EXISTS (
                            SELECT 1 FROM orn.Racks r
                            WHERE r.TenantId = ot.TenantId
                              AND (r.RackCode = dr.RackCode OR LOWER(r.Name) = LOWER(dr.Name))
                        );

                        -- Auto-map existing unmapped Ornaments (RackId IS NULL) to the matching Rack cleanly
                        UPDATE i
                        SET i.RackId = targetRack.Id,
                            i.LocationVault = CASE
                                WHEN NULLIF(LTRIM(RTRIM(ISNULL(targetRack.RackCode, ''))), '') IS NOT NULL
                                    THEN targetRack.RackCode + N' ' + NCHAR(8226) + N' ' + targetRack.Name
                                ELSE targetRack.Name
                            END,
                            i.UpdatedAt = GETUTCDATE()
                        FROM orn.Items i
                        CROSS APPLY (
                            SELECT TOP 1 r.Id, r.RackCode, r.Name
                            FROM orn.Racks r
                            WHERE r.TenantId = i.TenantId
                              AND r.IsActive = 1
                              AND (r.BranchId IS NULL OR r.BranchId = i.BranchId)
                              AND r.RackCode = CASE
                                  WHEN LOWER(ISNULL(i.ItemName, '') + ' ' + ISNULL(i.MetalType, '')) LIKE '%silver%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%payal%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%sterling%' THEN 'VAULT-A1'
                                  WHEN LOWER(ISNULL(i.ItemName, '')) LIKE '%coin%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%bar%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%bridal%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%24k%' THEN 'SAFE-A1'
                                  WHEN LOWER(ISNULL(i.ItemName, '')) LIKE '%ring%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%earring%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%jhumka%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%stud%' THEN 'RACK-B1'
                                  WHEN LOWER(ISNULL(i.ItemName, '')) LIKE '%bangle%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%kangan%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%kada%'
                                    OR LOWER(ISNULL(i.ItemName, '')) LIKE '%bracelet%' THEN 'RACK-C1'
                                  ELSE 'RACK-A1'
                              END
                            ORDER BY CASE WHEN r.BranchId = i.BranchId THEN 0 ELSE 1 END, r.CreatedAt
                        ) targetRack
                        WHERE i.RackId IS NULL;
                    END
                ");
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Database Migration Warning] {ex.Message}");
            }
        }

        // Auto-seed Standard Roles ('Institute Admin', 'Accountant', 'Teacher', 'HR', 'Front Desk / Receptionist') for every tenant
        try
        {
            context.Database.ExecuteSqlRaw(@"
                UPDATE dbo.Roles 
                SET Description = REPLACE(REPLACE(REPLACE(REPLACE(Description, N'â€""', ' - '), N'â€“', ' - '), N'â€”', ' - '), N'—', ' - ')
                WHERE Description LIKE '%â%' OR Description LIKE '%—%';

                UPDATE dbo.Roles 
                SET Description = 'Principal / Center Director - full administrative access to master setup, academics, faculty, finance, attendance and institute settings.'
                WHERE Name = 'Institute Admin' AND (Description LIKE '%Principal%' OR Description LIKE '%â%');
            ");
        }
        catch { }

        var allTenantIds = context.Tenants.Select(t => t.Id).ToList();
        foreach (var tenantId in allTenantIds)
        {
            // 1. Institute Admin
            if (!context.Roles.Any(r => r.TenantId == tenantId && r.Name == "Institute Admin"))
            {
                var role = new IMSERP.Domain.Entities.RoleEntity
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    Name = "Institute Admin",
                    Description = "Principal / Center Director - full administrative access to master setup, academics, faculty, finance, attendance and institute settings.",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                context.Roles.Add(role);
                context.SaveChanges();

                var allMenus = context.MenuItems.Where(m => m.IsActive).ToList();
                foreach (var m in allMenus)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = m.Id,
                        CanView = true, CanCreate = true, CanEdit = true, CanDelete = true
                    });
                }
                context.SaveChanges();
            }

            // 2. Accountant
            if (!context.Roles.Any(r => r.TenantId == tenantId && r.Name == "Accountant"))
            {
                var role = new IMSERP.Domain.Entities.RoleEntity
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    Name = "Accountant",
                    Description = "Accounts & Fee Manager - handles student fee collection, invoice receipts, fee heads master, expense vouchers, accounting ledger and financial reports.",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                context.Roles.Add(role);
                context.SaveChanges();

                var accRoutes = new[] { "/dashboard", "/school/classes", "/batches", "/students", "/fees", "/fee-heads", "/whatsapp", "/finance/profit-loss", "/finance/balance-sheet", "/finance/day-book", "/finance/expenses", "/finance/chart-of-accounts", "/attendance/reports" };
                var accMenus = context.MenuItems.Where(m => accRoutes.Contains(m.RouteUrl)).ToList();
                foreach (var m in accMenus)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(), RoleId = role.Id, MenuItemId = m.Id,
                        CanView = true, CanCreate = true, CanEdit = true, CanDelete = true
                    });
                }
                context.SaveChanges();
            }

            // 3. Teacher
            if (!context.Roles.Any(r => r.TenantId == tenantId && r.Name == "Teacher"))
            {
                var role = new IMSERP.Domain.Entities.RoleEntity
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    Name = "Teacher",
                    Description = "Faculty Member - batch lecture assignments, daily lesson diary, faculty attendance, student test marks, exam management and proxy substitution.",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                context.Roles.Add(role);
                context.SaveChanges();

                var teacherRoutes = new[] { "/dashboard", "/school/classes", "/batches", "/rooms", "/subjects", "/students", "/students/attendance", "/holidays", "/attendance/reports", "/teachers/assignments", "/teachers/attendance", "/teachers/substitution", "/teachers/lesson-plans", "/teachers/reports", "/school/exams", "/tests" };
                var teacherMenus = context.MenuItems.Where(m => teacherRoutes.Contains(m.RouteUrl)).ToList();
                foreach (var m in teacherMenus)
                {
                    bool canCreate = m.RouteUrl == "/teachers/lesson-plans" || m.RouteUrl == "/tests" || m.RouteUrl == "/teachers/attendance" || m.RouteUrl == "/students/attendance";
                    bool canEdit = canCreate || m.RouteUrl == "/school/exams" || m.RouteUrl == "/teachers/substitution";
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(), RoleId = role.Id, MenuItemId = m.Id,
                        CanView = true, CanCreate = canCreate, CanEdit = canEdit, CanDelete = false
                    });
                }
                context.SaveChanges();
            }

            // 4. HR
            if (!context.Roles.Any(r => r.TenantId == tenantId && r.Name == "HR"))
            {
                var hrRole = new IMSERP.Domain.Entities.RoleEntity
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    Name = "HR",
                    Description = "Human Resources - manages teacher profiles, attendance, leaves, salary, advances, FNF and payroll processing.",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                context.Roles.Add(hrRole);
                context.SaveChanges();

                var hrAllowedRoutes = new[]
                {
                    "/teachers", "/teachers/assignments", "/teachers/attendance",
                    "/teachers/salary", "/teachers/payments", "/teachers/advances",
                    "/teachers/leaves", "/teachers/reports", "/teachers/fnf",
                    "/teachers/promotions",
                    "/teachers/substitution", "/teachers/lesson-plans",
                    "/dashboard", "/attendance/reports",
                    "/attendance/permissions/manual", "/attendance/permissions/correction"
                };

                var hrMenuItems = context.MenuItems.Where(m => hrAllowedRoutes.Contains(m.RouteUrl)).ToList();
                foreach (var menuItem in hrMenuItems)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(), RoleId = hrRole.Id, MenuItemId = menuItem.Id,
                        CanView = true, CanCreate = true, CanEdit = true, CanDelete = true
                    });
                }
                context.SaveChanges();
            }

            // 5. Front Desk / Receptionist
            if (!context.Roles.Any(r => r.TenantId == tenantId && r.Name == "Front Desk / Receptionist"))
            {
                var role = new IMSERP.Domain.Entities.RoleEntity
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    Name = "Front Desk / Receptionist",
                    Description = "Front Desk & Admissions - student inquiries, new admission registration, fee desk collection, WhatsApp notices and attendance verification.",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                context.Roles.Add(role);
                context.SaveChanges();

                var fdRoutes = new[] { "/dashboard", "/school/classes", "/batches", "/students", "/holidays", "/fees", "/whatsapp", "/attendance/reports" };
                var fdMenus = context.MenuItems.Where(m => fdRoutes.Contains(m.RouteUrl)).ToList();
                foreach (var m in fdMenus)
                {
                    bool canCreate = m.RouteUrl == "/students" || m.RouteUrl == "/fees" || m.RouteUrl == "/whatsapp";
                    bool canEdit = m.RouteUrl == "/students" || m.RouteUrl == "/fees";
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(), RoleId = role.Id, MenuItemId = m.Id,
                        CanView = true, CanCreate = canCreate, CanEdit = canEdit, CanDelete = false
                    });
                }
                context.SaveChanges();
            }
        }

        // Auto-seed 'Subscription & Plan' MenuItem under Admin Settings
        var adminSettingsParent = context.MenuItems.FirstOrDefault(m => m.Title == "Admin Settings" && m.ParentId == null);
        if (adminSettingsParent != null)
        {
            var subMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/subscription");
            if (subMenu == null)
            {
                context.MenuItems.Add(new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Subscription & Plan",
                    RouteUrl = "/subscription",
                    Icon = "workspace_premium",
                    ParentId = adminSettingsParent.Id,
                    SortOrder = 5,
                    Module = "Admin",
                    IsActive = true
                });
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Subscription & Plan' under Admin Settings.");
            }

            var bioMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/attendance/devices");
            if (bioMenu != null && bioMenu.ParentId != adminSettingsParent.Id)
            {
                bioMenu.ParentId = adminSettingsParent.Id;
                bioMenu.SortOrder = 3;
                context.SaveChanges();
            }

            // Auto-seed 'Academic & Exam Workflow' MenuItem under Admin Settings
            var workflowMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/admin/academic-workflow");
            if (workflowMenu == null)
            {
                workflowMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Academic & Exam Workflow",
                    RouteUrl = "/admin/academic-workflow",
                    Icon = "tune",
                    ParentId = adminSettingsParent.Id,
                    SortOrder = 6,
                    Module = "Admin",
                    IsActive = true
                };
                context.MenuItems.Add(workflowMenu);
                context.SaveChanges();

                var allRoles = context.Roles.ToList();
                foreach (var role in allRoles)
                {
                    if (role.Name.Contains("Admin", StringComparison.OrdinalIgnoreCase) || 
                        role.Name.Contains("Director", StringComparison.OrdinalIgnoreCase) || 
                        role.Name.Contains("Principal", StringComparison.OrdinalIgnoreCase))
                    {
                        if (!context.RolePermissions.Any(rp => rp.RoleId == role.Id && rp.MenuItemId == workflowMenu.Id))
                        {
                            context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                            {
                                Id = Guid.NewGuid(),
                                RoleId = role.Id,
                                MenuItemId = workflowMenu.Id,
                                CanView = true,
                                CanCreate = true,
                                CanEdit = true,
                                CanDelete = true
                            });
                        }
                    }
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Academic & Exam Workflow' under Admin Settings.");
            }

            var menuManagementItem = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/admin/menu-management");
            if (menuManagementItem == null)
            {
                menuManagementItem = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Menu Management",
                    RouteUrl = "/admin/menu-management",
                    Icon = "account_tree",
                    ParentId = adminSettingsParent.Id,
                    SortOrder = 7,
                    Module = "Admin",
                    IsActive = true
                };
                context.MenuItems.Add(menuManagementItem);
                context.SaveChanges();
            }
            else
            {
                menuManagementItem.Title = "Menu Management";
                menuManagementItem.Icon = "account_tree";
                menuManagementItem.ParentId = adminSettingsParent.Id;
                menuManagementItem.SortOrder = 7;
                menuManagementItem.Module = "Admin";
                menuManagementItem.IsActive = true;
                menuManagementItem.TenantId = null;
                menuManagementItem.BranchId = null;
            }

            context.SaveChanges();
        }

        // Auto-seed 'Classes & Sections' MenuItem under Master Management
        var masterMenu = context.MenuItems.FirstOrDefault(m => m.Title == "Master Management" && m.ParentId == null);
        if (masterMenu != null)
        {
            var schoolMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/classes");
            if (schoolMenu == null)
            {
                var newMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Classes & Sections",
                    RouteUrl = "/school/classes",
                    Icon = "domain",
                    ParentId = masterMenu.Id,
                    SortOrder = 1,
                    Module = "Master",
                    IsActive = true
                };
                context.MenuItems.Add(newMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Classes & Sections' menu item under Master Management.");
            }
        }

        // Auto-seed 'Fee Heads Master' MenuItem under Academic Operations
        var academicMenu = context.MenuItems.FirstOrDefault(m => m.Title == "Academic Operations" && m.ParentId == null);
        if (academicMenu != null)
        {
            var feeHeadMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fee-heads");
            if (feeHeadMenu == null)
            {
                var newFeeHeadMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Fee Heads Master",
                    RouteUrl = "/fee-heads",
                    Icon = "account_tree",
                    ParentId = academicMenu.Id,
                    SortOrder = 2,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newFeeHeadMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newFeeHeadMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Fee Heads Master' menu item under Academic Operations.");
            }

            // Auto-seed 'Student Promotion' MenuItem under Academic Operations
            var promoMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/students/promotion");
            if (promoMenu == null)
            {
                var newPromoMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Student Promotion",
                    RouteUrl = "/students/promotion",
                    Icon = "trending_up",
                    ParentId = academicMenu.Id,
                    SortOrder = 9,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newPromoMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newPromoMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Student Promotion' menu item under Academic Operations.");
            }

            // Auto-seed 'School Examinations' MenuItem under Academic Operations
            var schoolExamMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/exams");
            if (schoolExamMenu == null)
            {
                var newSchoolExamMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "School Examinations",
                    RouteUrl = "/school/exams",
                    Icon = "assignment",
                    ParentId = academicMenu.Id,
                    SortOrder = 3,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newSchoolExamMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newSchoolExamMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'School Examinations' menu item under Academic Operations.");
            }

            // Auto-seed 'Homework & Daily Diary' MenuItem under Academic Operations
            var homeworkMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/homework");
            if (homeworkMenu == null)
            {
                var newHomeworkMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Homework & Daily Diary",
                    RouteUrl = "/school/homework",
                    Icon = "assignment_turned_in",
                    ParentId = academicMenu.Id,
                    SortOrder = 3,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newHomeworkMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newHomeworkMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Homework & Daily Diary' menu item under Academic Operations.");
            }

            // Auto-seed 'Notice Board & Circulars' MenuItem under Academic Operations
            var noticeMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/notices");
            if (noticeMenu == null)
            {
                var newNoticeMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Notice Board & Circulars",
                    RouteUrl = "/school/notices",
                    Icon = "campaign",
                    ParentId = academicMenu.Id,
                    SortOrder = 4,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newNoticeMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newNoticeMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Notice Board & Circulars' menu item under Academic Operations.");
            }

            // Auto-seed 'Good Manners & Behaviour' MenuItem under Academic Operations
            var mannersMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/good-manners");
            if (mannersMenu == null)
            {
                var newMannersMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Good Manners & Behaviour",
                    RouteUrl = "/school/good-manners",
                    Icon = "hotel_class",
                    ParentId = academicMenu.Id,
                    SortOrder = 5,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newMannersMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newMannersMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Good Manners & Behaviour' menu item under Academic Operations.");
            }

            // Auto-seed 'Monthly Student Performance' MenuItem under Academic Operations
            var monthlyPerfMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/monthly-performance");
            if (monthlyPerfMenu == null)
            {
                var newMonthlyPerfMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Monthly Student Performance",
                    RouteUrl = "/school/monthly-performance",
                    Icon = "insights",
                    ParentId = academicMenu.Id,
                    SortOrder = 6,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newMonthlyPerfMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newMonthlyPerfMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Monthly Student Performance' menu item under Academic Operations.");
            }
        }

        // Auto-seed 'Admission Enquiries' MenuItem under Master Management
        if (masterMenu != null)
        {
            var enquiryMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/students/enquiries");
            if (enquiryMenu == null)
            {
                var newEnquiryMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Admission Enquiries",
                    RouteUrl = "/students/enquiries",
                    Icon = "contact_phone",
                    ParentId = masterMenu.Id,
                    SortOrder = 6,
                    Module = "Master",
                    IsActive = true
                };
                context.MenuItems.Add(newEnquiryMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newEnquiryMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Admission Enquiries' menu item under Master Management.");
            }
        }

        // Auto-seed 'Exit & FNF Settlement' MenuItem under HRMS & Staff / Teacher Module
        var teacherMenu = context.MenuItems.FirstOrDefault(m => (m.Title == "HRMS & Staff" || m.Title == "Teacher Module") && m.ParentId == null)
            ?? context.MenuItems.FirstOrDefault(m => m.Module == "Teachers" && m.ParentId == null);
        if (teacherMenu != null)
        {
            var fnfMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/teachers/fnf");
            if (fnfMenu == null)
            {
                var newFnfMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Exit & FNF Settlement",
                    RouteUrl = "/teachers/fnf",
                    Icon = "exit_to_app",
                    ParentId = teacherMenu.Id,
                    SortOrder = 9,
                    Module = "Teachers",
                    IsActive = true
                };
                context.MenuItems.Add(newFnfMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newFnfMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Exit & FNF Settlement' menu item under Teacher Module.");
            }

            // Auto-seed 'Proxy & Substitution' MenuItem under Teacher Module
            var subMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/teachers/substitution");
            if (subMenu == null)
            {
                var newSubMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Proxy & Substitution",
                    RouteUrl = "/teachers/substitution",
                    Icon = "swap_horiz",
                    ParentId = teacherMenu.Id,
                    SortOrder = 10,
                    Module = "Teachers",
                    IsActive = true
                };
                context.MenuItems.Add(newSubMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newSubMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Proxy & Substitution' menu item under Teacher Module.");
            }

            // Auto-seed 'Daily Lesson Diary' MenuItem under Teacher Module
            var diaryMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/teachers/lesson-plans");
            if (diaryMenu == null)
            {
                var newDiaryMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Daily Lesson Diary",
                    RouteUrl = "/teachers/lesson-plans",
                    Icon = "menu_book",
                    ParentId = teacherMenu.Id,
                    SortOrder = 11,
                    Module = "Teachers",
                    IsActive = true
                };
                context.MenuItems.Add(newDiaryMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newDiaryMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Daily Lesson Diary' menu item under Teacher Module.");
            }

            // Auto-seed 'Promotions & Appraisals' MenuItem under Teacher Module
            var promoMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/teachers/promotions");
            if (promoMenu == null)
            {
                var newPromoMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Promotions & Appraisals",
                    RouteUrl = "/teachers/promotions",
                    Icon = "military_tech",
                    ParentId = teacherMenu.Id,
                    SortOrder = 8,
                    Module = "Teachers",
                    IsActive = true
                };
                context.MenuItems.Add(newPromoMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newPromoMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Promotions & Appraisals' menu item under Teacher Module.");
            }
        }

                // Auto-seed / ensure 'Faculty Operations' parent menu item and re-parent '/tests' strictly to it
        var facultyMenu = context.MenuItems.FirstOrDefault(m => m.Title == "Faculty Operations" && m.ParentId == null);
        if (facultyMenu == null)
        {
            facultyMenu = new IMSERP.Domain.Entities.MenuItem
            {
                Id = Guid.NewGuid(),
                Title = "Faculty Operations",
                RouteUrl = null,
                Icon = "school",
                ParentId = null,
                SortOrder = 5,
                Module = "Teachers",
                IsActive = true
            };
            context.MenuItems.Add(facultyMenu);
            context.SaveChanges();

            var allRoles = context.Roles.ToList();
            foreach (var role in allRoles)
            {
                context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                {
                    Id = Guid.NewGuid(),
                    RoleId = role.Id,
                    MenuItemId = facultyMenu.Id,
                    CanView = true,
                    CanCreate = true,
                    CanEdit = true,
                    CanDelete = true
                });
            }
            context.SaveChanges();
            Console.WriteLine("[Database] Auto-seeded 'Faculty Operations' parent menu item.");
        }

        // Ensure '/tests' is bound to Academic Operations so Test Exams & Marks Entry appears under Academic Operations
        var testsMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/tests");
        if (academicMenu != null)
        {
            if (testsMenu == null)
            {
                testsMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Test Exams & Marks Entry",
                    RouteUrl = "/tests",
                    Icon = "quiz",
                    ParentId = academicMenu.Id,
                    SortOrder = 4,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(testsMenu);
                context.SaveChanges();

                var allRolesForTests = context.Roles.ToList();
                foreach (var role in allRolesForTests)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = testsMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded '/tests' menu item under 'Academic Operations'.");
            }
            else if (testsMenu.ParentId != academicMenu.Id || testsMenu.Title != "Test Exams & Marks Entry" || !testsMenu.IsActive || testsMenu.Module != "Academic")
            {
                testsMenu.ParentId = academicMenu.Id;
                testsMenu.Title = "Test Exams & Marks Entry";
                testsMenu.Module = "Academic";
                testsMenu.SortOrder = 4;
                testsMenu.IsActive = true;
                context.SaveChanges();
                Console.WriteLine("[Database] Re-parented '/tests' menu item to 'Academic Operations'.");
            }
        }

// Auto-seed 'Transport & Fleet' MenuItem under Academic Operations
        if (academicMenu != null)
        {
            var transportMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/transport");
            if (transportMenu == null)
            {
                var newTransportMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Transport & Fleet",
                    RouteUrl = "/transport",
                    Icon = "directions_bus",
                    ParentId = academicMenu.Id,
                    SortOrder = 8,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newTransportMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newTransportMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Transport & Fleet' menu item under Academic Operations.");
            }

            var noticesMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/school/notices");
            if (noticesMenu == null)
            {
                var newNoticesMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Notice Board & Circulars",
                    RouteUrl = "/school/notices",
                    Icon = "campaign",
                    ParentId = academicMenu.Id,
                    SortOrder = 4,
                    Module = "Academic",
                    IsActive = true
                };
                context.MenuItems.Add(newNoticesMenu);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newNoticesMenu.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
            }

            var attendanceParent = context.MenuItems.FirstOrDefault(m => m.Title == "Attendance Management" && m.ParentId == null);
            if (attendanceParent != null)
            {
                var studentLeavesMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/students/leaves");
                if (studentLeavesMenu == null)
                {
                    var newLeavesMenu = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.NewGuid(),
                        Title = "Student Leaves & Linkage",
                        RouteUrl = "/students/leaves",
                        Icon = "event_busy",
                        ParentId = attendanceParent.Id,
                        SortOrder = 4,
                        Module = "Attendance",
                        IsActive = true
                    };
                    context.MenuItems.Add(newLeavesMenu);
                    context.SaveChanges();

                    var roles = context.Roles.ToList();
                    foreach (var role in roles)
                    {
                        context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = role.Id,
                            MenuItemId = newLeavesMenu.Id,
                            CanView = true,
                            CanCreate = true,
                            CanEdit = true,
                            CanDelete = true
                        });
                    }
                    context.SaveChanges();
                }
            }
        }

        // Auto-seed 'Finance & Accounts' parent menu and submenus
        var financeParent = context.MenuItems.FirstOrDefault(m => m.Title == "Finance & Accounts" && m.ParentId == null);
        if (financeParent == null)
        {
            financeParent = new IMSERP.Domain.Entities.MenuItem
            {
                Id = Guid.NewGuid(),
                Title = "Finance & Accounts",
                RouteUrl = null,
                Icon = "account_balance",
                ParentId = null,
                SortOrder = 6,
                Module = "Finance",
                IsActive = true
            };
            context.MenuItems.Add(financeParent);
            context.SaveChanges();

            var roles = context.Roles.ToList();
            foreach (var role in roles)
            {
                context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                {
                    Id = Guid.NewGuid(),
                    RoleId = role.Id,
                    MenuItemId = financeParent.Id,
                    CanView = true,
                    CanCreate = true,
                    CanEdit = true,
                    CanDelete = true
                });
            }
            context.SaveChanges();
            Console.WriteLine("[Database] Auto-seeded 'Finance & Accounts' parent menu.");
        }

        var financeSubmenus = new[]
        {
            new { Title = "Profit & Loss", Route = "/finance/profit-loss", Icon = "query_stats", Order = 1 },
            new { Title = "Balance Sheet", Route = "/finance/balance-sheet", Icon = "account_balance_wallet", Order = 2 },
            new { Title = "Day Book", Route = "/finance/day-book", Icon = "auto_stories", Order = 3 },
            new { Title = "Expense Vouchers", Route = "/finance/expenses", Icon = "receipt_long", Order = 4 },
            new { Title = "Chart of Accounts", Route = "/finance/chart-of-accounts", Icon = "account_tree", Order = 5 },
            new { Title = "Smart Fee Recovery Agent (AI)", Route = "/finance/fee-recovery-agent", Icon = "psychology", Order = 6 }
        };

        foreach (var sub in financeSubmenus)
        {
            var existingSub = context.MenuItems.FirstOrDefault(m => m.RouteUrl == sub.Route);
            if (existingSub == null)
            {
                var newSub = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = sub.Title,
                    RouteUrl = sub.Route,
                    Icon = sub.Icon,
                    ParentId = financeParent.Id,
                    SortOrder = sub.Order,
                    Module = "Finance",
                    IsActive = true
                };
                context.MenuItems.Add(newSub);
                context.SaveChanges();

                var roles = context.Roles.ToList();
                foreach (var role in roles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = newSub.Id,
                        CanView = true,
                        CanCreate = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine($"[Database] Auto-seeded '{sub.Title}' under Finance & Accounts.");
            }
        }

        // Auto-seed 'Front Desk' parent menu and submenus (Visitor Book & Student Gate Pass)
        var frontDeskParent = context.MenuItems.FirstOrDefault(m => m.Title == "Front Desk" && m.ParentId == null);
        if (frontDeskParent == null)
        {
            frontDeskParent = new IMSERP.Domain.Entities.MenuItem
            {
                Id        = Guid.NewGuid(),
                Title     = "Front Desk",
                RouteUrl  = null,
                Icon      = "sensor_door",
                ParentId  = null,
                SortOrder = 9,
                Module    = "FrontDesk",
                IsActive  = true
            };
            context.MenuItems.Add(frontDeskParent);
            context.SaveChanges();

            var allRoles = context.Roles.ToList();
            foreach (var role in allRoles)
            {
                context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                {
                    Id = Guid.NewGuid(), RoleId = role.Id, MenuItemId = frontDeskParent.Id,
                    CanView = true, CanCreate = true, CanEdit = true, CanDelete = true
                });
            }
            context.SaveChanges();
            Console.WriteLine("[Database] Auto-seeded 'Front Desk' parent menu.");
        }

        var frontDeskSubmenus = new[]
        {
            new { Title = "Visitor Book",           Route = "/front-desk/visitors",   Icon = "badge",           Order = 1 },
            new { Title = "Student Gate Pass",      Route = "/front-desk/gate-passes", Icon = "exit_to_app",     Order = 2 },
            new { Title = "Infirmary & Sick Bay",   Route = "/front-desk/infirmary",   Icon = "local_hospital",  Order = 3 },
            new { Title = "PTM Scheduler",          Route = "/front-desk/ptm",         Icon = "calendar_month",  Order = 4 },
            new { Title = "Grievance Helpdesk",     Route = "/front-desk/grievances",  Icon = "support_agent",   Order = 5 }
        };

        foreach (var sub in frontDeskSubmenus)
        {
            var existingSub = context.MenuItems.FirstOrDefault(m => m.RouteUrl == sub.Route);
            if (existingSub == null)
            {
                var newSub = new IMSERP.Domain.Entities.MenuItem
                {
                    Id        = Guid.NewGuid(),
                    Title     = sub.Title,
                    RouteUrl  = sub.Route,
                    Icon      = sub.Icon,
                    ParentId  = frontDeskParent.Id,
                    SortOrder = sub.Order,
                    Module    = "FrontDesk",
                    IsActive  = true
                };
                context.MenuItems.Add(newSub);
                context.SaveChanges();

                var allRoles = context.Roles.ToList();
                foreach (var role in allRoles)
                {
                    context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(), RoleId = role.Id, MenuItemId = newSub.Id,
                        CanView = true, CanCreate = true, CanEdit = true, CanDelete = true
                    });
                }
                context.SaveChanges();
                Console.WriteLine($"[Database] Auto-seeded '{sub.Title}' under Front Desk.");
            }
        }

        // Backfill: grant existing Teacher roles access to /students/attendance (roll call)
        {
            var studAttMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/students/attendance");
            if (studAttMenu != null)
            {
                var teacherRoles = context.Roles.Where(r => r.Name == "Teacher" || r.Name == "Teacher / Faculty" || r.Name == "Faculty / Teacher").ToList();
                foreach (var tRole in teacherRoles)
                {
                    bool alreadyGranted = context.RolePermissions.Any(rp => rp.RoleId == tRole.Id && rp.MenuItemId == studAttMenu.Id);
                    if (!alreadyGranted)
                    {
                        context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = tRole.Id,
                            MenuItemId = studAttMenu.Id,
                            CanView = true,
                            CanCreate = true,
                            CanEdit = true,
                            CanDelete = false
                        });
                        Console.WriteLine($"[Database] Backfill: granted Teacher role '{tRole.Id}' access to /students/attendance.");
                    }
                    else
                    {
                        // Ensure existing permissions are enabled (in case they were set to false)
                        var existing = context.RolePermissions.First(rp => rp.RoleId == tRole.Id && rp.MenuItemId == studAttMenu.Id);
                        if (!existing.CanView || !existing.CanCreate)
                        {
                            existing.CanView = true;
                            existing.CanCreate = true;
                            existing.CanEdit = true;
                            Console.WriteLine($"[Database] Backfill: updated Teacher role '{tRole.Name}' permissions for /students/attendance.");
                        }
                    }
                }
                context.SaveChanges();
            }

            // Ensure 'Student Fee Card' menu item exists and has default role permissions
            var feeCardMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees/fee-card");
            if (feeCardMenu == null)
            {
                var academicParent = context.MenuItems.FirstOrDefault(m => m.Title == "Academic Operations" || m.Id == Guid.Parse("00000000-0000-0000-0000-000000000004"));
                feeCardMenu = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.Parse("FEE00000-0000-0000-0000-0000000000FC"),
                    Title = "Student Fee Card",
                    RouteUrl = "/fees/fee-card",
                    Icon = "contact_page",
                    Module = "Academic",
                    SortOrder = 2,
                    ParentId = academicParent?.Id ?? Guid.Parse("00000000-0000-0000-0000-000000000004"),
                    IsActive = true
                };
                context.MenuItems.Add(feeCardMenu);
                context.SaveChanges();

                var allRolesList = context.Roles.ToList();
                foreach (var r in allRolesList)
                {
                    bool isAdmin = r.Name.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
                                  r.Name.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
                                  r.Name.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
                                  r.Name.Contains("Accountant", StringComparison.OrdinalIgnoreCase) ||
                                  r.Name.Contains("Manager", StringComparison.OrdinalIgnoreCase);

                    bool isReceptionistOrStaff = r.Name.Contains("Receptionist", StringComparison.OrdinalIgnoreCase) ||
                                                r.Name.Contains("Front Desk", StringComparison.OrdinalIgnoreCase) ||
                                                r.Name.Contains("Cashier", StringComparison.OrdinalIgnoreCase) ||
                                                r.Name.Contains("Teacher", StringComparison.OrdinalIgnoreCase);

                    if (!context.RolePermissions.Any(rp => rp.RoleId == r.Id && rp.MenuItemId == feeCardMenu.Id))
                    {
                        context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = r.Id,
                            MenuItemId = feeCardMenu.Id,
                            CanView = isAdmin || isReceptionistOrStaff,
                            CanCreate = isAdmin,
                            CanEdit = isAdmin,
                            CanDelete = isAdmin
                        });
                    }
                }
                context.SaveChanges();
                Console.WriteLine("[Database] Auto-seeded 'Student Fee Card' menu item and role permissions.");
            }

            // Ensure 'All Invoices & Ledger' under Fee Management exists and has default role permissions
            var allInvoicesMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees/all-invoices");
            if (allInvoicesMenu == null)
            {
                var feeMgmtParent = context.MenuItems.FirstOrDefault(m => m.Title == "Fee Management" && m.ParentId == null)
                    ?? context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees")?.Parent;
                var feeCollectionItem = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees");
                var feeParentId = feeMgmtParent?.Id ?? feeCollectionItem?.ParentId;

                if (feeParentId.HasValue)
                {
                    allInvoicesMenu = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.Parse("FEE00000-0000-0000-0000-0000000000A1"),
                        Title = "All Invoices & Ledger",
                        RouteUrl = "/fees/all-invoices",
                        Icon = "receipt_long",
                        Module = feeMgmtParent?.Module ?? feeCollectionItem?.Module ?? "Fees",
                        SortOrder = 2,
                        ParentId = feeParentId.Value,
                        IsActive = true
                    };
                    context.MenuItems.Add(allInvoicesMenu);
                    context.SaveChanges();

                    var allRolesList = context.Roles.ToList();
                    foreach (var r in allRolesList)
                    {
                        bool isAdmin = r.Name.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Accountant", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Manager", StringComparison.OrdinalIgnoreCase);

                        bool isStaff = r.Name.Contains("Receptionist", StringComparison.OrdinalIgnoreCase) ||
                                       r.Name.Contains("Front Desk", StringComparison.OrdinalIgnoreCase) ||
                                       r.Name.Contains("Cashier", StringComparison.OrdinalIgnoreCase);

                        if (!context.RolePermissions.Any(rp => rp.RoleId == r.Id && rp.MenuItemId == allInvoicesMenu.Id))
                        {
                            context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                            {
                                Id = Guid.NewGuid(),
                                RoleId = r.Id,
                                MenuItemId = allInvoicesMenu.Id,
                                CanView = isAdmin || isStaff,
                                CanCreate = isAdmin,
                                CanEdit = isAdmin,
                                CanDelete = isAdmin
                            });
                        }
                    }
                    context.SaveChanges();
                    Console.WriteLine("[Database] Auto-seeded 'All Invoices & Ledger' menu item and role permissions.");
                }
            }

            // Ensure 'Yearly Collection & Calendar' under Fee Management exists and has default role permissions
            var yearlyCollectionMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees/yearly-collection");
            if (yearlyCollectionMenu == null)
            {
                var feeMgmtParent = context.MenuItems.FirstOrDefault(m => m.Title == "Fee Management" && m.ParentId == null)
                    ?? context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees")?.Parent;
                var feeCollectionItem = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/fees");
                var feeParentId = feeMgmtParent?.Id ?? feeCollectionItem?.ParentId;

                if (feeParentId.HasValue)
                {
                    yearlyCollectionMenu = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.Parse("FEE00000-0000-0000-0000-0000000000A9"),
                        Title = "Yearly Collection & Calendar",
                        RouteUrl = "/fees/yearly-collection",
                        Icon = "calendar_month",
                        Module = feeMgmtParent?.Module ?? feeCollectionItem?.Module ?? "Fees",
                        SortOrder = 3,
                        ParentId = feeParentId.Value,
                        IsActive = true
                    };
                    context.MenuItems.Add(yearlyCollectionMenu);
                    context.SaveChanges();

                    var allRolesList = context.Roles.ToList();
                    foreach (var r in allRolesList)
                    {
                        bool isAdmin = r.Name.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Accountant", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Manager", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Owner", StringComparison.OrdinalIgnoreCase);

                        bool isStaff = r.Name.Contains("Receptionist", StringComparison.OrdinalIgnoreCase) ||
                                       r.Name.Contains("Front Desk", StringComparison.OrdinalIgnoreCase) ||
                                       r.Name.Contains("Cashier", StringComparison.OrdinalIgnoreCase);

                        if (!context.RolePermissions.Any(rp => rp.RoleId == r.Id && rp.MenuItemId == yearlyCollectionMenu.Id))
                        {
                            context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                            {
                                Id = Guid.NewGuid(),
                                RoleId = r.Id,
                                MenuItemId = yearlyCollectionMenu.Id,
                                CanView = isAdmin || isStaff,
                                CanCreate = isAdmin,
                                CanEdit = isAdmin,
                                CanDelete = isAdmin
                            });
                        }
                    }
                    context.SaveChanges();
                    Console.WriteLine("[Database] Auto-seeded 'Yearly Collection & Calendar' menu item and role permissions.");
                }
            }

            // Ensure 'Coaching Invoices & Ledger' under Coaching Operations exists and has default role permissions
            var coachingInvoicesMenu = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/coaching/all-invoices");
            if (coachingInvoicesMenu == null)
            {
                var coachingParent = context.MenuItems.FirstOrDefault(m => m.Title == "Coaching Operations" && m.ParentId == null)
                    ?? context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/coaching/fee-vouchers")?.Parent;
                var coachingVoucherItem = context.MenuItems.FirstOrDefault(m => m.RouteUrl == "/coaching/fee-vouchers");
                var coachingParentId = coachingParent?.Id ?? coachingVoucherItem?.ParentId;

                if (coachingParentId.HasValue)
                {
                    coachingInvoicesMenu = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.Parse("FEE00000-0000-0000-0000-0000000000C1"),
                        Title = "Coaching Invoices & Ledger",
                        RouteUrl = "/coaching/all-invoices",
                        Icon = "receipt_long",
                        Module = coachingParent?.Module ?? coachingVoucherItem?.Module ?? "Coaching",
                        SortOrder = 8,
                        ParentId = coachingParentId.Value,
                        IsActive = true
                    };
                    context.MenuItems.Add(coachingInvoicesMenu);
                    context.SaveChanges();

                    var allRolesList = context.Roles.ToList();
                    foreach (var r in allRolesList)
                    {
                        bool isAdmin = r.Name.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Accountant", StringComparison.OrdinalIgnoreCase) ||
                                      r.Name.Contains("Manager", StringComparison.OrdinalIgnoreCase);

                        bool isStaff = r.Name.Contains("Receptionist", StringComparison.OrdinalIgnoreCase) ||
                                       r.Name.Contains("Front Desk", StringComparison.OrdinalIgnoreCase) ||
                                       r.Name.Contains("Cashier", StringComparison.OrdinalIgnoreCase);

                        if (!context.RolePermissions.Any(rp => rp.RoleId == r.Id && rp.MenuItemId == coachingInvoicesMenu.Id))
                        {
                            context.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                            {
                                Id = Guid.NewGuid(),
                                RoleId = r.Id,
                                MenuItemId = coachingInvoicesMenu.Id,
                                CanView = isAdmin || isStaff,
                                CanCreate = isAdmin,
                                CanEdit = isAdmin,
                                CanDelete = isAdmin
                            });
                        }
                    }
                    context.SaveChanges();
                    Console.WriteLine("[Database] Auto-seeded 'Coaching Invoices & Ledger' menu item and role permissions.");
                }
            }
        }

        Console.WriteLine("[Database] IMSERP Database ensured and ready.");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Database Warning] Could not connect to SQL Server: {ex.Message}");
    }
}

if (!string.IsNullOrEmpty(connectionString))
{
    using var examSchemaScope = app.Services.CreateScope();
    var examSchemaContext = examSchemaScope.ServiceProvider.GetRequiredService<IMSERPDbContext>();
    examSchemaContext.Database.ExecuteSqlRaw(@"
        IF OBJECT_ID(N'dbo.Tests', N'U') IS NULL
        BEGIN
            THROW 50001, 'The Tests table is required for exam conduct schema updates.', 1;
        END;
        IF COL_LENGTH(N'dbo.Tests', N'ExamConductedAt') IS NULL
            ALTER TABLE dbo.Tests ADD ExamConductedAt DATETIMEOFFSET NULL;
        IF COL_LENGTH(N'dbo.Tests', N'ExamConductedByUserId') IS NULL
            ALTER TABLE dbo.Tests ADD ExamConductedByUserId UNIQUEIDENTIFIER NULL;
        IF COL_LENGTH(N'dbo.ExamSettings', N'AdmitCardFeePolicy') IS NULL
            ALTER TABLE dbo.ExamSettings ADD AdmitCardFeePolicy NVARCHAR(40) NOT NULL CONSTRAINT DF_ExamSettings_AdmitCardFeePolicy DEFAULT 'StrictBlock';
        IF COL_LENGTH(N'dbo.ExamSettings', N'AdmitCardMaxAllowedDue') IS NULL
            ALTER TABLE dbo.ExamSettings ADD AdmitCardMaxAllowedDue DECIMAL(18,2) NOT NULL CONSTRAINT DF_ExamSettings_AdmitCardMaxAllowedDue DEFAULT 0;
        IF COL_LENGTH(N'dbo.ExamSettings', N'IncludeFutureInvoicesInAdmitCardDue') IS NULL
            ALTER TABLE dbo.ExamSettings ADD IncludeFutureInvoicesInAdmitCardDue BIT NOT NULL CONSTRAINT DF_ExamSettings_IncludeFutureInvoicesInAdmitCardDue DEFAULT 0;
        IF COL_LENGTH(N'dbo.ExamSettings', N'MonthlyTestWeightPercent') IS NULL
            ALTER TABLE dbo.ExamSettings ADD MonthlyTestWeightPercent DECIMAL(5,2) NOT NULL CONSTRAINT DF_ExamSettings_MonthlyTestWeightPercent DEFAULT 40;
        IF COL_LENGTH(N'dbo.ExamSettings', N'MonthlyAttendanceWeightPercent') IS NULL
            ALTER TABLE dbo.ExamSettings ADD MonthlyAttendanceWeightPercent DECIMAL(5,2) NOT NULL CONSTRAINT DF_ExamSettings_MonthlyAttendanceWeightPercent DEFAULT 25;
        IF COL_LENGTH(N'dbo.ExamSettings', N'MonthlyHomeworkWeightPercent') IS NULL
            ALTER TABLE dbo.ExamSettings ADD MonthlyHomeworkWeightPercent DECIMAL(5,2) NOT NULL CONSTRAINT DF_ExamSettings_MonthlyHomeworkWeightPercent DEFAULT 20;
        IF COL_LENGTH(N'dbo.ExamSettings', N'MonthlyBehaviourWeightPercent') IS NULL
            ALTER TABLE dbo.ExamSettings ADD MonthlyBehaviourWeightPercent DECIMAL(5,2) NOT NULL CONSTRAINT DF_ExamSettings_MonthlyBehaviourWeightPercent DEFAULT 15;
        IF COL_LENGTH(N'dbo.ExamSettings', N'MonthlyZeroDataPolicy') IS NULL
            ALTER TABLE dbo.ExamSettings ADD MonthlyZeroDataPolicy NVARCHAR(40) NOT NULL CONSTRAINT DF_ExamSettings_MonthlyZeroDataPolicy DEFAULT 'ExcludeAndNormalize';
        IF COL_LENGTH(N'dbo.ExamSettings', N'GradeScaleJson') IS NULL
            ALTER TABLE dbo.ExamSettings ADD GradeScaleJson NVARCHAR(MAX) NULL;
        IF COL_LENGTH(N'dbo.Students', N'ExamFeeOverrideUntilDate') IS NULL
            ALTER TABLE dbo.Students ADD ExamFeeOverrideUntilDate DATETIME2 NULL;
        IF COL_LENGTH(N'dbo.Students', N'ExamFeeOverrideRemarks') IS NULL
            ALTER TABLE dbo.Students ADD ExamFeeOverrideRemarks NVARCHAR(300) NULL;
        IF COL_LENGTH(N'dbo.Students', N'ExamFeeOverrideByUserId') IS NULL
            ALTER TABLE dbo.Students ADD ExamFeeOverrideByUserId UNIQUEIDENTIFIER NULL;");
    examSchemaContext.Database.ExecuteSqlRaw(@"
        UPDATE dbo.Tests
        SET ExamConductedAt = TODATETIMEOFFSET(
            COALESCE(CopiesSubmittedDate, MarksLockedAt, TestDate), '+00:00')
        WHERE ExamConductedAt IS NULL
          AND (
                CopiesSubmittedDate IS NOT NULL
                OR IsMarksLocked = 1
                OR TotalCopiesIssued > 0
                OR EvaluationStatus IN ('CopiesUnderEvaluation', 'EvaluationCompleted', 'MarksEntered', 'MarksLocked')
          );");
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

// Global Aborted / Cancelled Socket Resilience Middleware:
// Catches BadHttpRequestException and OperationCanceledException when clients (browsers, devices, mobile apps)
// disconnect, cancel, or reload pages mid-flight. Prevents Visual Studio debugger from halting on aborted connections.
app.Use(async (context, next) =>
{
    try
    {
        await next();
    }
    catch (Microsoft.AspNetCore.Server.Kestrel.Core.BadHttpRequestException)
    {
        if (!context.Response.HasStarted)
        {
            try { context.Response.StatusCode = StatusCodes.Status400BadRequest; } catch { }
        }
    }
    catch (OperationCanceledException)
    {
        // Gracefully ignore client-aborted requests
    }
});

app.UseCors("AllowAngular");

// Enterprise Security Headers Middleware (OWASP Security Hardening)
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Frame-Options"] = "SAMEORIGIN";
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers["X-XSS-Protection"] = "1; mode=block";
    context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(self)";

    if (context.Request.IsHttps || !app.Environment.IsDevelopment())
    {
        context.Response.Headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    }

    await next();
});

app.UseRateLimiter();

// Rewrite /api/uploads/* to /uploads/* so Nginx /api proxy serves static uploads seamlessly,
// and gracefully handle missing upload images without throwing 404 console errors.
var transparentPng1x1 = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=");
app.Use(async (context, next) =>
{
    var reqPath = context.Request.Path.Value ?? string.Empty;
    if (reqPath.StartsWith("/api/uploads/", StringComparison.OrdinalIgnoreCase))
    {
        context.Request.Path = reqPath.Substring(4); // "/uploads/..."
        reqPath = context.Request.Path.Value ?? string.Empty;
    }

    if (reqPath.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
    {
        var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");
        var relPath = reqPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        var fullFilePath = Path.Combine(webRoot, relPath);
        if (!File.Exists(fullFilePath))
        {
            var ext = Path.GetExtension(fullFilePath).ToLowerInvariant();
            if (ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".webp" || ext == ".gif" || ext == ".svg")
            {
                context.Response.StatusCode = StatusCodes.Status200OK;
                context.Response.ContentType = "image/png";
                context.Response.Headers["Cache-Control"] = "no-cache";
                await context.Response.Body.WriteAsync(transparentPng1x1);
                return;
            }
        }
    }

    await next();
});

app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers["Cache-Control"] = "public,max-age=2592000";
        ctx.Context.Response.Headers["Access-Control-Allow-Origin"] = "*";
        ctx.Context.Response.Headers["Access-Control-Allow-Methods"] = "GET,HEAD,OPTIONS";
        ctx.Context.Response.Headers["Access-Control-Allow-Headers"] = "*";
    }
});
app.UseAuthentication();
app.Use(async (context, next) =>
{
    if (context.User.Identity?.IsAuthenticated == true)
    {
        if (!Guid.TryParse(context.User.FindFirst("TenantId")?.Value, out var tenantId) || tenantId == Guid.Empty)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return;
        }

        var branchHeader = context.Request.Headers["X-Branch-Id"].ToString();
        if (!string.IsNullOrWhiteSpace(branchHeader))
        {
            if (!Guid.TryParse(branchHeader, out var branchId) || branchId == Guid.Empty)
            {
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            var role = context.User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
            var isSuperAdmin = string.Equals(role, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
            var isBranchAdministrator = isSuperAdmin ||
                                        string.Equals(role, "InstituteAdmin", StringComparison.OrdinalIgnoreCase);
            if (!isBranchAdministrator &&
                (!Guid.TryParse(context.User.FindFirst("BranchId")?.Value, out var assignedBranchId) ||
                 assignedBranchId != branchId))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            var dbContext = context.RequestServices.GetRequiredService<IMSERPDbContext>();
            var branchBelongsToTenant = await dbContext.Branches
                .IgnoreQueryFilters()
                .AnyAsync(branch => branch.Id == branchId && (branch.TenantId == tenantId || isSuperAdmin));
            if (!branchBelongsToTenant)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }
        }
    }

    await next();
});
app.UseAuthorization();

// Fallback HTTP Middleware: Verifies SessionId against active session to prevent stale concurrent usage
app.Use(async (context, next) =>
{
    if (context.User?.Identity?.IsAuthenticated == true)
    {
        var tokenSessionId = context.User.FindFirst("sessionId")?.Value;
        var userIdStr = context.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;

        if (!string.IsNullOrEmpty(tokenSessionId) && Guid.TryParse(userIdStr, out var userId))
        {
            var presenceTracker = context.RequestServices.GetRequiredService<IMSERP.API.Services.PresenceTracker>();
            var activeSession = presenceTracker.GetActiveSession(userId);

            if (!string.IsNullOrEmpty(activeSession) && activeSession != tokenSessionId)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.Headers["X-Session-Terminated"] = "true";
                context.Response.ContentType = "application/json";
                await context.Response.WriteAsJsonAsync(new
                {
                    error = "SessionTerminated",
                    message = "Your account has been logged in from another browser or device. For security reasons, this session has been terminated."
                });
                return;
            }
        }
    }

    try
    {
        await next();
    }
    catch (Microsoft.AspNetCore.Server.Kestrel.Core.BadHttpRequestException)
    {
        // Gracefully absorb aborted/cancelled requests when client disconnects, cancels, or reloads page mid-flight
        if (!context.Response.HasStarted)
        {
            try { context.Response.StatusCode = StatusCodes.Status400BadRequest; } catch { }
        }
    }
    catch (OperationCanceledException)
    {
        // Gracefully absorb cancellations when browser closes socket or navigation cancels request
    }
});

app.MapControllers();
app.MapHub<IMSERP.API.Hubs.PresenceHub>("/hubs/presence");
app.MapHub<IMSERP.API.Hubs.ChatHub>("/hubs/chat");
app.MapHub<IMSERP.API.Hubs.OnlineClassHub>("/hubs/online-class");

app.Run();
