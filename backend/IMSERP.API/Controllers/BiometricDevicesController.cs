using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using IMSERP.API.Services;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/biometric-devices")]
[Authorize]
public class BiometricDevicesController : ControllerBase
{
    private const string DevicesMenuRoute = "/attendance/devices";
    private const string LegacyMappingRoute = "/attendance/permissions/biometric-mapping";

    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _env;
    private readonly IMenuPermissionService _menuPermissions;

    public BiometricDevicesController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IConfiguration configuration,
        IWebHostEnvironment env,
        IMenuPermissionService menuPermissions)
    {
        _db = db;
        _currentUser = currentUser;
        _configuration = configuration;
        _env = env;
        _menuPermissions = menuPermissions;
    }

    [HttpGet("permissions")]
    [SkipMenuPermission]
    public async Task<ActionResult<BiometricDevicePermissionsDto>> GetPermissions()
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();

        return Ok(new BiometricDevicePermissionsDto(
            IsSuperAdmin: caps.IsSuperAdmin,
            AllowCustomerBiometricDeviceManage: caps.AllowCustomerManage,
            MaxBiometricDevicesLimit: caps.MaxLimit,
            CurrentDevicesCount: caps.CurrentCount,
            CanCreateDevice: caps.CanCreate,
            CanEditDevice: caps.CanEdit,
            CanDeleteDevice: caps.CanDelete,
            CanManageModels: caps.IsSuperAdmin
        ));
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<BiometricDeviceDto>>> GetDevices(
        [FromQuery] Guid? tenantId = null,
        [FromQuery] Guid? branchId = null)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();

        IQueryable<BiometricDevice> query;
        if (caps.IsSuperAdmin && tenantId.HasValue)
        {
            query = _db.BiometricDevices.IgnoreQueryFilters()
                .AsNoTracking()
                .Include(d => d.Branch)
                .Where(d => d.TenantId == tenantId.Value);
            if (branchId.HasValue)
            {
                query = query.Where(d => d.BranchId == branchId.Value);
            }
        }
        else
        {
            query = _db.BiometricDevices
                .AsNoTracking()
                .Include(d => d.Branch);
            if (branchId.HasValue)
            {
                query = query.Where(d => d.BranchId == branchId.Value);
            }
        }

        var devices = await query.OrderBy(d => d.Name).ToListAsync();
        var tenantIds = devices.Select(d => d.TenantId).Distinct().ToList();
        var tenantNames = await _db.Tenants.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => tenantIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name);

        return Ok(devices.Select(d => ToDto(d, tenantNames.TryGetValue(d.TenantId, out var tn) ? tn : null)));
    }

    [HttpPost]
    public async Task<ActionResult<BiometricDeviceDto>> CreateDevice([FromBody] SaveBiometricDeviceDto dto)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.IsSuperAdmin)
        {
            if (!caps.AllowCustomerManage || !caps.HasRoleCreate)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    code = "BIOMETRIC_DEVICE_PLATFORM_LOCKED",
                    message = "Biometric terminal setup is managed by the Platform Administrator. Please contact support to register a new device."
                });
            }

            if (caps.CurrentCount >= caps.MaxLimit)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    code = "BIOMETRIC_DEVICE_QUOTA_EXCEEDED",
                    message = $"You have reached your licensed biometric terminal quota ({caps.CurrentCount} / {caps.MaxLimit}). Please contact the Platform Administrator to upgrade."
                });
            }
        }

        var targetTenantId = caps.IsSuperAdmin && dto.TenantId.HasValue && dto.TenantId.Value != Guid.Empty
            ? dto.TenantId.Value
            : _currentUser.TenantId;
        var targetBranchId = caps.IsSuperAdmin && dto.TenantId.HasValue
            ? dto.BranchId
            : (dto.BranchId ?? _currentUser.BranchId);

        if (caps.IsSuperAdmin)
        {
            HttpContext.Items["TrustedTenantWrite"] = true;
        }

        var device = new BiometricDevice
        {
            TenantId = targetTenantId,
            BranchId = targetBranchId,
            Name = dto.Name.Trim(),
            Brand = dto.Brand?.Trim(),
            Model = dto.Model?.Trim(),
            SerialNumber = string.IsNullOrWhiteSpace(dto.SerialNumber) ? null : dto.SerialNumber.Trim(),
            IpAddress = dto.IpAddress?.Trim(),
            Port = dto.Port > 0 ? dto.Port : 80,
            ConnectionMode = string.IsNullOrWhiteSpace(dto.ConnectionMode) ? "ISAPI / HTTP Push" : dto.ConnectionMode.Trim(),
            IsActive = dto.IsActive,
            Status = "NotConfigured"
        };
        _db.BiometricDevices.Add(device);
        await _db.SaveChangesAsync();

        var created = await _db.BiometricDevices.IgnoreQueryFilters()
            .AsNoTracking()
            .Include(d => d.Branch)
            .FirstOrDefaultAsync(d => d.Id == device.Id) ?? device;
        return Ok(ToDto(created));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<BiometricDeviceDto>> UpdateDevice(Guid id, [FromBody] SaveBiometricDeviceDto dto)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.IsSuperAdmin && (!caps.AllowCustomerManage || !caps.HasRoleEdit))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                code = "BIOMETRIC_DEVICE_PLATFORM_LOCKED",
                message = "Biometric terminal configuration is locked and managed by the Platform Administrator."
            });
        }

        BiometricDevice? device;
        if (caps.IsSuperAdmin)
        {
            HttpContext.Items["TrustedTenantWrite"] = true;
            device = await _db.BiometricDevices.IgnoreQueryFilters()
                .Include(d => d.Branch)
                .FirstOrDefaultAsync(d => d.Id == id);
        }
        else
        {
            device = await _db.BiometricDevices
                .Include(d => d.Branch)
                .FirstOrDefaultAsync(d => d.Id == id);
        }

        if (device == null) return NotFound();

        device.Name = dto.Name.Trim();
        device.Brand = dto.Brand?.Trim();
        device.Model = dto.Model?.Trim();
        device.SerialNumber = string.IsNullOrWhiteSpace(dto.SerialNumber) ? null : dto.SerialNumber.Trim();
        device.IpAddress = dto.IpAddress?.Trim();
        device.Port = dto.Port > 0 ? dto.Port : 80;
        device.ConnectionMode = string.IsNullOrWhiteSpace(dto.ConnectionMode) ? "ISAPI / HTTP Push" : dto.ConnectionMode.Trim();
        device.IsActive = dto.IsActive;
        if (caps.IsSuperAdmin && dto.BranchId.HasValue)
        {
            device.BranchId = dto.BranchId;
        }
        await _db.SaveChangesAsync();
        return Ok(ToDto(device));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteDevice(Guid id)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.IsSuperAdmin && (!caps.AllowCustomerManage || !caps.HasRoleDelete))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                code = "BIOMETRIC_DEVICE_PLATFORM_LOCKED",
                message = "Only the Platform Administrator can remove registered biometric terminals."
            });
        }

        BiometricDevice? device;
        if (caps.IsSuperAdmin)
        {
            HttpContext.Items["TrustedTenantWrite"] = true;
            device = await _db.BiometricDevices.IgnoreQueryFilters().FirstOrDefaultAsync(d => d.Id == id);
        }
        else
        {
            device = await _db.BiometricDevices.FirstOrDefaultAsync(d => d.Id == id);
        }

        if (device == null) return NotFound();

        _db.BiometricDevices.Remove(device);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Biometric device removed successfully." });
    }

    [HttpPost("{id:guid}/test-connection")]
    public async Task<ActionResult<BiometricDeviceDto>> TestConnection(Guid id)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();

        BiometricDevice? device;
        if (caps.IsSuperAdmin)
        {
            HttpContext.Items["TrustedTenantWrite"] = true;
            device = await _db.BiometricDevices.IgnoreQueryFilters().Include(d => d.Branch).FirstOrDefaultAsync(d => d.Id == id);
        }
        else
        {
            device = await _db.BiometricDevices.Include(d => d.Branch).FirstOrDefaultAsync(d => d.Id == id);
        }
        if (device == null) return NotFound();

        if (string.IsNullOrWhiteSpace(device.IpAddress))
        {
            device.Status = "ConfigRequired";
            device.LastError = "Please configure the Device IP Address to test LAN/Wi-Fi connection.";
            await _db.SaveChangesAsync();
            return Ok(ToDto(device));
        }

        try
        {
            using var tcp = new System.Net.Sockets.TcpClient();
            var port = device.Port > 0 ? device.Port : 80;
            var connectTask = tcp.ConnectAsync(device.IpAddress.Trim(), port);
            var timeoutTask = Task.Delay(2500);

            if (await Task.WhenAny(connectTask, timeoutTask) == connectTask && tcp.Connected)
            {
                device.Status = "Online";
                device.LastSeenAt = DateTime.UtcNow;
                device.LastError = null;
            }
            else
            {
                device.Status = "Offline";
                device.LastError = $"Cannot connect to {device.IpAddress}:{port}. Check device power, LAN/Wi-Fi cable, or assigned IP.";
            }
        }
        catch (Exception ex)
        {
            device.Status = "Offline";
            device.LastError = $"Connection failed: {ex.Message}";
        }

        await _db.SaveChangesAsync();
        return Ok(ToDto(device));
    }

    [HttpPost("{id:guid}/backfill-sync")]
    public async Task<ActionResult<BiometricDeviceDto>> RequestBackfillSync(Guid id, [FromBody] RequestBackfillSyncDto dto)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();

        BiometricDevice? device;
        if (caps.IsSuperAdmin)
        {
            HttpContext.Items["TrustedTenantWrite"] = true;
            device = await _db.BiometricDevices.IgnoreQueryFilters().Include(d => d.Branch).FirstOrDefaultAsync(d => d.Id == id);
        }
        else
        {
            device = await _db.BiometricDevices.Include(d => d.Branch).FirstOrDefaultAsync(d => d.Id == id);
        }
        if (device == null) return NotFound(new { message = "Biometric device not found." });

        if (!DateTime.TryParseExact(dto.FromDate?.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var fromDt) ||
            !DateTime.TryParseExact(dto.ToDate?.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var toDt))
        {
            return BadRequest(new { message = "Please select valid From and To dates (yyyy-MM-dd)." });
        }

        var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
        var istToday = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;

        if (fromDt > toDt)
        {
            return BadRequest(new { message = "From Date cannot be after To Date." });
        }
        if (toDt > istToday)
        {
            return BadRequest(new { message = "To Date cannot be in the future." });
        }
        if ((toDt - fromDt).TotalDays > 185)
        {
            return BadRequest(new { message = "Please sync up to 6 months (185 days) per batch to keep hardware retrieval fast and reliable." });
        }

        device.BackfillStatus = "Queued";
        device.BackfillFromDate = fromDt.ToString("yyyy-MM-dd");
        device.BackfillToDate = toDt.ToString("yyyy-MM-dd");
        device.BackfillRequestedAt = DateTime.UtcNow;
        device.BackfillCompletedAt = null;
        device.BackfillSyncedCount = null;
        device.BackfillError = null;

        await _db.SaveChangesAsync();
        return Ok(ToDto(device));
    }

    [HttpDelete("{id:guid}/backfill-sync")]
    public async Task<ActionResult<BiometricDeviceDto>> CancelBackfillSync(Guid id)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();

        BiometricDevice? device;
        if (caps.IsSuperAdmin)
        {
            HttpContext.Items["TrustedTenantWrite"] = true;
            device = await _db.BiometricDevices.IgnoreQueryFilters().Include(d => d.Branch).FirstOrDefaultAsync(d => d.Id == id);
        }
        else
        {
            device = await _db.BiometricDevices.Include(d => d.Branch).FirstOrDefaultAsync(d => d.Id == id);
        }
        if (device == null) return NotFound(new { message = "Biometric device not found." });

        device.BackfillStatus = null;
        device.BackfillFromDate = null;
        device.BackfillToDate = null;
        device.BackfillRequestedAt = null;
        device.BackfillCompletedAt = null;
        device.BackfillSyncedCount = null;
        device.BackfillError = null;

        await _db.SaveChangesAsync();
        return Ok(ToDto(device));
    }

    [HttpGet("{id:guid}/bridge-package")]
    public async Task<IActionResult> DownloadBridgePackage(Guid id)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();

        var device = caps.IsSuperAdmin
            ? await _db.BiometricDevices.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(d => d.Id == id)
            : await _db.BiometricDevices.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id);
        if (device == null) return NotFound(new { message = "Biometric device not found." });

        var webhookKey = _configuration["Biometric:WebhookKey"];
        if (string.IsNullOrWhiteSpace(webhookKey) || Encoding.UTF8.GetByteCount(webhookKey) < 32)
        {
            return BadRequest(new { message = "Biometric WebhookKey is not configured on the server. Please contact your system administrator." });
        }

        var bridgeExePath = Path.Combine(_env.ContentRootPath, "Assets", "IMSERP.BiometricBridge.exe");
        if (!System.IO.File.Exists(bridgeExePath))
        {
            return NotFound(new { message = "IMSERP Biometric Bridge binary is not deployed on the server yet." });
        }

        var forwardedProto = Request.Headers["X-Forwarded-Proto"].FirstOrDefault();
        var scheme = !string.IsNullOrWhiteSpace(forwardedProto) ? forwardedProto.Split(',')[0].Trim() : Request.Scheme;
        var host = Request.Host.Value;
        var webhookUrl = $"{scheme}://{host}/api/attendance/biometric/hikvision";

        var attSettings = await _db.AttendanceSettings.IgnoreQueryFilters().AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == device.TenantId);
        int dynamicLookbackDays = Math.Clamp(attSettings?.BiometricLookbackDays ?? 2, 1, 30);

        var bridgeConfig = new
        {
            ErpWebhookUrl = webhookUrl,
            WebhookKey = webhookKey,
            TenantId = device.TenantId.ToString(),
            DeviceName = device.Name,
            DeviceSerialNumber = device.SerialNumber ?? "",
            DeviceIp = string.IsNullOrWhiteSpace(device.IpAddress) ? "192.168.1.2" : device.IpAddress.Trim(),
            DevicePort = device.Port > 0 ? device.Port : 80,
            DeviceUsername = "admin",
            DevicePassword = "",
            PollIntervalSeconds = 5,
            LookbackDays = dynamicLookbackDays
        };

        var configJson = JsonSerializer.Serialize(bridgeConfig, new JsonSerializerOptions { WriteIndented = true });

        var autoStartBat =
            "@echo off\r\n" +
            "setlocal\r\n" +
            "set \"SCRIPT_DIR=%~dp0\"\r\n" +
            "set \"EXE_PATH=%SCRIPT_DIR%IMSERP.BiometricBridge.exe\"\r\n" +
            "set \"STARTUP_DIR=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\"\r\n" +
            "powershell -NoProfile -Command \"$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('%STARTUP_DIR%\\IMSERP-Biometric-Bridge.lnk'); $s.TargetPath = '%EXE_PATH%'; $s.WorkingDirectory = '%SCRIPT_DIR%'; $s.WindowStyle = 7; $s.Save()\"\r\n" +
            "echo.\r\n" +
            "echo [OK] IMSERP Biometric Bridge added to Windows Startup!\r\n" +
            "echo Ab har baar PC on hone par attendance automatic sync hogi.\r\n" +
            "echo.\r\n" +
            "pause\r\n";

        var brandLabel = string.IsNullOrWhiteSpace(device.Brand) ? "Biometric" : device.Brand.Trim();
        var modelLabel = string.IsNullOrWhiteSpace(device.Model) ? "ISAPI Terminal" : device.Model.Trim();

        var readmeTxt =
            "====================================================================\r\n" +
            $"   IMSERP BIOMETRIC LIVE SYNC BRIDGE ({brandLabel} {modelLabel})\r\n" +
            "====================================================================\r\n\r\n" +
            $"Device Name   : {device.Name}\r\n" +
            $"Device Model  : {brandLabel} {modelLabel}\r\n" +
            $"Serial Number : {device.SerialNumber ?? "Not set"}\r\n" +
            $"Local IP      : {bridgeConfig.DeviceIp}:{bridgeConfig.DevicePort}\r\n" +
            $"Cloud ERP URL : {webhookUrl}\r\n\r\n" +
            "SETUP STEPS (Sirf 1 Baar Karna Hai - 2 Minute Setup):\r\n" +
            "1. Is ZIP folder ko apne School Desktop PC par extract kar lein\r\n" +
            "   (Desktop PC usi Wi-Fi/LAN network par hona chahiye jis par biometric device connected hai).\r\n" +
            "2. 'IMSERP.BiometricBridge.exe' par double-click karein.\r\n" +
            "3. Pehli baar aapse Biometric Terminal ka Admin Password pucha jayega.\r\n" +
            "   Password daal kar Enter dabate hi:\r\n" +
            "   - Password locally bridge-config.json me save ho jayega.\r\n" +
            "   - ERP me machine turant 'Online' dikhne lagegi.\r\n" +
            "   - Har 5 second me Face / Fingerprint / RFID punches seedha ERP me sync honge!\r\n" +
            "4. (Optional) 'Install-AutoStart.bat' ko 1 baar double-click kar dein\r\n" +
            "   taaki har baar PC start hone par bridge apne aap background me chal jaye.\r\n\r\n" +
            "NOTE: Biometric machine me sirf Network (Wi-Fi/LAN) & HTTP/ISAPI enabled rakhein.\r\n" +
            "      Koi extra URL, EHome ya Router Port Forwarding karne ki zaroorat nahi hai!\r\n";

        using var ms = new MemoryStream();
        using (var archive = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            var exeEntry = archive.CreateEntry("IMSERP.BiometricBridge.exe", CompressionLevel.Fastest);
            await using (var entryStream = exeEntry.Open())
            await using (var fileStream = System.IO.File.OpenRead(bridgeExePath))
            {
                await fileStream.CopyToAsync(entryStream);
            }

            var cfgEntry = archive.CreateEntry("bridge-config.json", CompressionLevel.Optimal);
            await using (var sw = new StreamWriter(cfgEntry.Open(), new UTF8Encoding(false)))
            {
                await sw.WriteAsync(configJson);
            }

            var batEntry = archive.CreateEntry("Install-AutoStart.bat", CompressionLevel.Optimal);
            await using (var sw = new StreamWriter(batEntry.Open(), new UTF8Encoding(false)))
            {
                await sw.WriteAsync(autoStartBat);
            }

            var readmeEntry = archive.CreateEntry("README.txt", CompressionLevel.Optimal);
            await using (var sw = new StreamWriter(readmeEntry.Open(), new UTF8Encoding(false)))
            {
                await sw.WriteAsync(readmeTxt);
            }
        }

        var safeName = Regex.Replace(device.SerialNumber ?? device.Name ?? "Device", @"[^A-Za-z0-9_-]", "");
        return File(ms.ToArray(), "application/zip", $"IMSERP-Biometric-Bridge-{safeName}.zip");
    }

    [HttpGet("events")]
    public async Task<ActionResult<IEnumerable<BiometricEventLogDto>>> GetEvents([FromQuery] int take = 100)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();
        take = Math.Clamp(take, 1, 500);
        return Ok(await _db.BiometricEventLogs.AsNoTracking().OrderByDescending(e => e.ReceivedAt).Take(take).Select(e => new BiometricEventLogDto(
            e.Id, e.DeviceId, e.PersonType, e.BiometricUserId, e.EventTime, e.DeviceEventId,
            e.Status, e.ErrorMessage, e.AttendanceId, e.ReceivedAt)).ToListAsync());
    }

    [HttpGet("events/paged")]
    public async Task<ActionResult<PagedBiometricEventsDto>> GetEventsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10)
    {
        var caps = await ResolveDeviceCapabilitiesAsync();
        if (!caps.CanView) return Forbid();
        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 1, 1000);

        var query = _db.BiometricEventLogs.AsNoTracking();
        var totalCount = await query.CountAsync();
        var totalPages = Math.Max(1, (int)Math.Ceiling(totalCount / (double)pageSize));
        if (pageNumber > totalPages) pageNumber = totalPages;

        var items = await query
            .OrderByDescending(e => e.ReceivedAt)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(e => new BiometricEventLogDto(
                e.Id, e.DeviceId, e.PersonType, e.BiometricUserId, e.EventTime, e.DeviceEventId,
                e.Status, e.ErrorMessage, e.AttendanceId, e.ReceivedAt))
            .ToListAsync();

        return Ok(new PagedBiometricEventsDto(items, totalCount, pageNumber, pageSize, totalPages));
    }

    // ─── Dynamic Platform-Controlled Biometric Model Catalog (Zero Hardcoding) ───

    [HttpGet("models")]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<BiometricDeviceModelDto>>> GetModels([FromQuery] bool includeInactive = false)
    {
        var isSuperAdmin = await IsStrictSuperAdminAsync();
        var query = _db.BiometricDeviceModels.AsNoTracking();
        if (!includeInactive || !isSuperAdmin)
        {
            query = query.Where(m => m.IsActive);
        }

        var list = await query
            .OrderByDescending(m => m.IsDefault)
            .ThenBy(m => m.DisplayOrder)
            .ThenBy(m => m.Brand)
            .ThenBy(m => m.ModelCode)
            .Select(m => new BiometricDeviceModelDto(
                m.Id, m.Brand, m.ModelCode, m.DisplayName, m.SupportedModes,
                m.DefaultPort, m.ConnectionMode, m.ProtocolKey, m.IsDefault, m.IsActive, m.DisplayOrder))
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost("models")]
    [SkipMenuPermission]
    public async Task<ActionResult<BiometricDeviceModelDto>> CreateModel([FromBody] SaveBiometricDeviceModelDto dto)
    {
        if (!await IsStrictSuperAdminAsync())
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only Platform Administrator (SuperAdmin) can add biometric device models." });
        }

        if (string.IsNullOrWhiteSpace(dto.Brand) || string.IsNullOrWhiteSpace(dto.ModelCode))
        {
            return BadRequest(new { message = "Brand and Model Code are required." });
        }

        var brand = dto.Brand.Trim();
        var code = dto.ModelCode.Trim();
        var exists = await _db.BiometricDeviceModels.AnyAsync(m =>
            m.Brand.ToLower() == brand.ToLower() && m.ModelCode.ToLower() == code.ToLower());
        if (exists)
        {
            return Conflict(new { message = $"Model '{brand} {code}' already exists in catalog." });
        }

        if (dto.IsDefault)
        {
            var others = await _db.BiometricDeviceModels.Where(m => m.IsDefault).ToListAsync();
            foreach (var o in others) o.IsDefault = false;
        }

        var model = new BiometricDeviceModel
        {
            Brand = brand,
            ModelCode = code,
            DisplayName = string.IsNullOrWhiteSpace(dto.DisplayName) ? $"{brand} {code}" : dto.DisplayName.Trim(),
            SupportedModes = dto.SupportedModes?.Trim(),
            DefaultPort = dto.DefaultPort > 0 ? dto.DefaultPort : 80,
            ConnectionMode = string.IsNullOrWhiteSpace(dto.ConnectionMode) ? "ISAPI / HTTP Push" : dto.ConnectionMode.Trim(),
            ProtocolKey = string.IsNullOrWhiteSpace(dto.ProtocolKey) ? "hikvision" : dto.ProtocolKey.Trim().ToLowerInvariant(),
            IsDefault = dto.IsDefault,
            IsActive = dto.IsActive,
            DisplayOrder = dto.DisplayOrder > 0 ? dto.DisplayOrder : 1
        };

        _db.BiometricDeviceModels.Add(model);
        await _db.SaveChangesAsync();

        return Ok(new BiometricDeviceModelDto(
            model.Id, model.Brand, model.ModelCode, model.DisplayName, model.SupportedModes,
            model.DefaultPort, model.ConnectionMode, model.ProtocolKey, model.IsDefault, model.IsActive, model.DisplayOrder));
    }

    [HttpPut("models/{id:guid}")]
    [SkipMenuPermission]
    public async Task<ActionResult<BiometricDeviceModelDto>> UpdateModel(Guid id, [FromBody] SaveBiometricDeviceModelDto dto)
    {
        if (!await IsStrictSuperAdminAsync())
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only Platform Administrator (SuperAdmin) can update biometric device models." });
        }

        var model = await _db.BiometricDeviceModels.FirstOrDefaultAsync(m => m.Id == id);
        if (model == null) return NotFound(new { message = "Device model not found." });

        if (string.IsNullOrWhiteSpace(dto.Brand) || string.IsNullOrWhiteSpace(dto.ModelCode))
        {
            return BadRequest(new { message = "Brand and Model Code are required." });
        }

        var brand = dto.Brand.Trim();
        var code = dto.ModelCode.Trim();
        var duplicate = await _db.BiometricDeviceModels.AnyAsync(m =>
            m.Id != id && m.Brand.ToLower() == brand.ToLower() && m.ModelCode.ToLower() == code.ToLower());
        if (duplicate)
        {
            return Conflict(new { message = $"Model '{brand} {code}' already exists in catalog." });
        }

        if (dto.IsDefault && !model.IsDefault)
        {
            var others = await _db.BiometricDeviceModels.Where(m => m.IsDefault && m.Id != id).ToListAsync();
            foreach (var o in others) o.IsDefault = false;
        }

        model.Brand = brand;
        model.ModelCode = code;
        model.DisplayName = string.IsNullOrWhiteSpace(dto.DisplayName) ? $"{brand} {code}" : dto.DisplayName.Trim();
        model.SupportedModes = dto.SupportedModes?.Trim();
        model.DefaultPort = dto.DefaultPort > 0 ? dto.DefaultPort : 80;
        model.ConnectionMode = string.IsNullOrWhiteSpace(dto.ConnectionMode) ? "ISAPI / HTTP Push" : dto.ConnectionMode.Trim();
        model.ProtocolKey = string.IsNullOrWhiteSpace(dto.ProtocolKey) ? "hikvision" : dto.ProtocolKey.Trim().ToLowerInvariant();
        model.IsDefault = dto.IsDefault;
        model.IsActive = dto.IsActive;
        model.DisplayOrder = dto.DisplayOrder > 0 ? dto.DisplayOrder : model.DisplayOrder;

        await _db.SaveChangesAsync();

        return Ok(new BiometricDeviceModelDto(
            model.Id, model.Brand, model.ModelCode, model.DisplayName, model.SupportedModes,
            model.DefaultPort, model.ConnectionMode, model.ProtocolKey, model.IsDefault, model.IsActive, model.DisplayOrder));
    }

    [HttpDelete("models/{id:guid}")]
    [SkipMenuPermission]
    public async Task<IActionResult> DeleteModel(Guid id)
    {
        if (!await IsStrictSuperAdminAsync())
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Only Platform Administrator (SuperAdmin) can delete biometric device models." });
        }

        var model = await _db.BiometricDeviceModels.FirstOrDefaultAsync(m => m.Id == id);
        if (model == null) return NotFound(new { message = "Device model not found." });

        _db.BiometricDeviceModels.Remove(model);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Biometric device model removed from catalog." });
    }

    private static BiometricDeviceDto ToDto(BiometricDevice d, string? tenantName = null) => new(
        d.Id, d.Name, d.Brand, d.Model, d.SerialNumber, d.IpAddress, d.Port, d.ConnectionMode,
        d.IsActive, d.Status, d.LastSeenAt, d.LastSyncAt, d.LastError,
        d.BranchId, d.Branch?.Name, d.TenantId, tenantName,
        d.BackfillStatus, d.BackfillFromDate, d.BackfillToDate,
        d.BackfillRequestedAt, d.BackfillCompletedAt,
        d.BackfillSyncedCount, d.BackfillError);

    public sealed record PagedBiometricEventsDto(
        IReadOnlyList<BiometricEventLogDto> Items,
        int TotalCount,
        int PageNumber,
        int PageSize,
        int TotalPages);

    private sealed record DeviceCapabilities(
        bool IsSuperAdmin,
        bool AllowCustomerManage,
        int MaxLimit,
        int CurrentCount,
        bool HasRoleCreate,
        bool HasRoleEdit,
        bool HasRoleDelete,
        bool CanView,
        bool CanCreate,
        bool CanEdit,
        bool CanDelete);

    private Task<bool> IsStrictSuperAdminAsync() =>
        _db.Users.IgnoreQueryFilters().AsNoTracking()
            .AnyAsync(u => u.Id == _currentUser.UserId && u.IsActive && u.Role == UserRole.SuperAdmin);

    private async Task<DeviceCapabilities> ResolveDeviceCapabilitiesAsync()
    {
        var isSuperAdmin = await IsStrictSuperAdminAsync();
        if (isSuperAdmin)
        {
            var allCount = await _db.BiometricDevices.IgnoreQueryFilters().CountAsync();
            return new DeviceCapabilities(true, true, int.MaxValue, allCount, true, true, true, true, true, true, true);
        }

        var tenant = await _db.Tenants.AsNoTracking()
            .Where(t => t.Id == _currentUser.TenantId)
            .Select(t => new { t.AllowCustomerBiometricDeviceManage, t.MaxBiometricDevicesLimit })
            .FirstOrDefaultAsync();

        var hasView = await _menuPermissions.HasPermissionAsync(DevicesMenuRoute, MenuPermissionOperation.View) ||
                      await _menuPermissions.HasPermissionAsync(LegacyMappingRoute, MenuPermissionOperation.View);
        var hasCreate = await _menuPermissions.HasPermissionAsync(DevicesMenuRoute, MenuPermissionOperation.Create);
        var hasEdit = await _menuPermissions.HasPermissionAsync(DevicesMenuRoute, MenuPermissionOperation.Edit);
        var hasDelete = await _menuPermissions.HasPermissionAsync(DevicesMenuRoute, MenuPermissionOperation.Delete);

        var currentCount = await _db.BiometricDevices.IgnoreQueryFilters()
            .CountAsync(d => d.TenantId == _currentUser.TenantId && d.IsActive);

        var allowCustomerManage = tenant?.AllowCustomerBiometricDeviceManage ?? false;
        var maxLimit = Math.Max(1, tenant?.MaxBiometricDevicesLimit ?? 1);

        return new DeviceCapabilities(
            IsSuperAdmin: false,
            AllowCustomerManage: allowCustomerManage,
            MaxLimit: maxLimit,
            CurrentCount: currentCount,
            HasRoleCreate: hasCreate,
            HasRoleEdit: hasEdit,
            HasRoleDelete: hasDelete,
            CanView: hasView,
            CanCreate: allowCustomerManage && hasCreate && currentCount < maxLimit,
            CanEdit: allowCustomerManage && hasEdit,
            CanDelete: allowCustomerManage && hasDelete);
    }
}