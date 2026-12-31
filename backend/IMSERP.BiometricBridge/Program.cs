using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace IMSERP.BiometricBridge;

public sealed class BridgeConfig
{
    public string ErpWebhookUrl { get; set; } = "";
    public string WebhookKey { get; set; } = "";
    public string TenantId { get; set; } = "";
    public string DeviceName { get; set; } = "Hikvision Attendance Terminal";
    public string DeviceSerialNumber { get; set; } = "";
    public string DeviceIp { get; set; } = "192.168.1.2";
    public int DevicePort { get; set; } = 80;
    public string DeviceUsername { get; set; } = "admin";
    public string DevicePassword { get; set; } = "";
    public int PollIntervalSeconds { get; set; } = 5;
    public int LookbackDays { get; set; } = 2;
}

public sealed class BridgeState
{
    public long LastHikvisionSerialNo { get; set; } = 0;
    public string? LastSyncedDateIso { get; set; }
    public HashSet<string> RecentEventIds { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

public sealed class HeartbeatPayload
{
    public string serialNumber { get; set; } = "";
    public bool heartbeat { get; set; } = true;
    public bool? backfillDone { get; set; }
    public int? backfillSyncedCount { get; set; }
    public string? backfillError { get; set; }
}

public sealed class BackfillJobPayload
{
    public string? fromDate { get; set; }
    public string? toDate { get; set; }
}

public sealed class HeartbeatResponse
{
    public string? message { get; set; }
    public string? device { get; set; }
    public string? status { get; set; }
    public int lookbackDays { get; set; }
    public BackfillJobPayload? pendingBackfill { get; set; }
}

public sealed class PunchPayload
{
    public string serialNumber { get; set; } = "";
    public string employeeNoString { get; set; } = "";
    public string cardNo { get; set; } = "";
    public string dateTime { get; set; } = "";
    public string deviceEventId { get; set; } = "";
    public string verifyMode { get; set; } = "";
}

public sealed class BatchPunchPayload
{
    public string serialNumber { get; set; } = "";
    public List<PunchPayload> events { get; set; } = new();
}

public sealed class BatchPushResponse
{
    public int processed { get; set; }
    public int duplicates { get; set; }
    public int skipped { get; set; }
    public int unmapped { get; set; }
    public List<string>? cacheableEventIds { get; set; }
}

[JsonSourceGenerationOptions(WriteIndented = true)]
[JsonSerializable(typeof(BridgeConfig))]
[JsonSerializable(typeof(BridgeState))]
[JsonSerializable(typeof(HeartbeatPayload))]
[JsonSerializable(typeof(BackfillJobPayload))]
[JsonSerializable(typeof(HeartbeatResponse))]
[JsonSerializable(typeof(PunchPayload))]
[JsonSerializable(typeof(BatchPunchPayload))]
[JsonSerializable(typeof(BatchPushResponse))]
internal partial class BridgeJsonContext : JsonSerializerContext
{
}

public static class Program
{
    private static readonly string AppDir = AppContext.BaseDirectory;
    private static readonly string ConfigPath = Path.Combine(AppDir, "bridge-config.json");
    private static readonly string StatePath = Path.Combine(AppDir, "bridge-state.json");
    private static readonly HashSet<int> DeniedMinorEventCodes = new()
    {
        10,  // Card expired
        14,  // Invalid time schedule
        26,  // Access denied / no permission
        27,  // User does not exist
        39,  // Fingerprint authentication failed
        41,  // Face & fingerprint failed
        76,  // Face verification failed / unrecognized
        77,  // Face not in library
        104, // Anti-spoofing / fake face rejected
        112, // Authentication failed
        153  // Person locked
    };
    private static readonly BridgeJsonContext JsonCtx = new(new JsonSerializerOptions
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true
    });

    public static async Task Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        Console.Title = "IMSERP Biometric Live Sync Bridge";

        PrintBanner();

        var config = LoadOrCreateConfig();
        if (string.IsNullOrWhiteSpace(config.ErpWebhookUrl) || string.IsNullOrWhiteSpace(config.WebhookKey))
        {
            LogError("bridge-config.json is missing ErpWebhookUrl or WebhookKey.");
            LogInfo("Please download the pre-configured Bridge ZIP from your ERP Biometric Devices page.");
            WaitExit();
            return;
        }

        // First-time setup: ask for Hikvision Device IP / Admin Password if not saved yet
        if (string.IsNullOrWhiteSpace(config.DeviceIp))
        {
            Console.Write("Enter Hikvision Device Local IP (e.g. 192.168.1.2): ");
            config.DeviceIp = (Console.ReadLine() ?? "").Trim();
            SaveConfig(config);
        }

        if (string.IsNullOrWhiteSpace(config.DevicePassword))
        {
            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine($"First-Time Setup for {config.DeviceName} ({config.DeviceIp}):");
            Console.ResetColor();
            Console.Write($"Enter Hikvision Admin Password (username: {config.DeviceUsername}): ");
            config.DevicePassword = ReadPassword();
            Console.WriteLine();
            if (string.IsNullOrWhiteSpace(config.DevicePassword))
            {
                LogError("Password cannot be empty. Restart the bridge and enter the Hikvision admin password.");
                WaitExit();
                return;
            }
            SaveConfig(config);
            LogOk("Device password saved locally in bridge-config.json (you won't be asked again).");
        }

        var state = LoadState();

        using var cts = new CancellationTokenSource();
        Console.CancelKeyPress += (_, e) =>
        {
            e.Cancel = true;
            LogWarn("Stopping IMSERP Biometric Bridge...");
            cts.Cancel();
        };

        var erpHandler = new HttpClientHandler();
        try
        {
            erpHandler.SslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13;
        }
        catch
        {
            try { erpHandler.SslProtocols = SslProtocols.Tls12; } catch { }
        }
        using var erpClient = new HttpClient(erpHandler) { Timeout = TimeSpan.FromSeconds(45) };
        using var deviceClient = CreateDeviceHttpClient(config);

        var localIps = GetLocalIPv4Addresses();
        var deviceScheme = GetDeviceScheme(config);
        LogInfo($"ERP Cloud Endpoint : {config.ErpWebhookUrl}");
        LogInfo($"This PC Local IP   : {(localIps.Count > 0 ? string.Join(", ", localIps) : "Not detected")}");
        LogInfo($"Biometric Terminal : {deviceScheme}://{config.DeviceIp}:{config.DevicePort} (Serial: {config.DeviceSerialNumber})");
        LogInfo($"Sync Interval      : Every {Math.Max(3, config.PollIntervalSeconds)} seconds (Lookback Policy: {Math.Clamp(config.LookbackDays, 1, 30)} day(s))");
        Console.WriteLine("------------------------------------------------------------------");

        // Verify device info over LAN ISAPI; if unreachable, auto-discover on local LAN subnet
        bool deviceReachable = await VerifyHikvisionDeviceAsync(deviceClient, config, cts.Token);
        if (!deviceReachable)
        {
            var discoveredIp = await AutoDiscoverHikvisionOnLanAsync(deviceClient, config, localIps, cts.Token);
            if (!string.IsNullOrWhiteSpace(discoveredIp))
            {
                config.DeviceIp = discoveredIp;
                SaveConfig(config);
                LogOk($"Auto-updated bridge-config.json with discovered IP: {config.DeviceIp}");
                deviceReachable = await VerifyHikvisionDeviceAsync(deviceClient, config, cts.Token);
            }
        }

        bool fullLookbackCatchupNeeded = Math.Clamp(config.LookbackDays, 1, 30) > 2;
        var lastDeepSweepUtc = DateTime.MinValue;

        // Send initial heartbeat to ERP only if local Hikvision terminal is reachable
        if (deviceReachable)
        {
            var (initialBackfill, initialLookbackExpanded) = await SendHeartbeatAsync(erpClient, config, cts.Token);
            if (initialLookbackExpanded || Math.Clamp(config.LookbackDays, 1, 30) > 2)
            {
                fullLookbackCatchupNeeded = true;
            }
            if (initialBackfill != null)
            {
                await RunBackfillJobAsync(deviceClient, erpClient, config, state, initialBackfill, cts.Token);
            }
        }
        else
        {
            LogWarn($"Local Hikvision machine ({config.DeviceIp}:{config.DevicePort}) is NOT reachable from this PC yet.");
            LogWarn("Check on Hikvision screen: Menu -> Comm. -> Ethernet -> IP Address (must be in same subnet as this PC).");
            LogWarn("Will automatically keep scanning & retrying every 30 seconds...");
        }

        var lastHeartbeatUtc = DateTime.UtcNow;
        var lastDiscoveryUtc = DateTime.UtcNow;
        var pollDelay = TimeSpan.FromSeconds(Math.Clamp(config.PollIntervalSeconds, 3, 60));

        while (!cts.IsCancellationRequested)
        {
            try
            {
                if (!deviceReachable)
                {
                    if ((DateTime.UtcNow - lastDiscoveryUtc).TotalSeconds >= 30)
                    {
                        lastDiscoveryUtc = DateTime.UtcNow;
                        deviceReachable = await VerifyHikvisionDeviceAsync(deviceClient, config, cts.Token);
                        if (!deviceReachable)
                        {
                            var discoveredIp = await AutoDiscoverHikvisionOnLanAsync(deviceClient, config, GetLocalIPv4Addresses(), cts.Token);
                            if (!string.IsNullOrWhiteSpace(discoveredIp))
                            {
                                config.DeviceIp = discoveredIp;
                                SaveConfig(config);
                                LogOk($"Auto-updated bridge-config.json with discovered IP: {config.DeviceIp}");
                                deviceReachable = await VerifyHikvisionDeviceAsync(deviceClient, config, cts.Token);
                            }
                        }
                        if (deviceReachable)
                        {
                            var (pendingBackfill, lookbackExpanded) = await SendHeartbeatAsync(erpClient, config, cts.Token);
                            lastHeartbeatUtc = DateTime.UtcNow;
                            if (lookbackExpanded || Math.Clamp(config.LookbackDays, 1, 30) > 2)
                            {
                                fullLookbackCatchupNeeded = true;
                            }
                            if (pendingBackfill != null)
                            {
                                await RunBackfillJobAsync(deviceClient, erpClient, config, state, pendingBackfill, cts.Token);
                                lastHeartbeatUtc = DateTime.UtcNow;
                            }
                        }
                    }
                }
                else
                {
                    var effectiveLookback = Math.Clamp(config.LookbackDays, 1, 30);
                    bool shouldRunFullCatchup = fullLookbackCatchupNeeded ||
                        (effectiveLookback > 2 && (DateTime.UtcNow - lastDeepSweepUtc).TotalMinutes >= 30);

                    bool pollOk;
                    if (shouldRunFullCatchup && effectiveLookback > 2)
                    {
                        pollOk = await PollLookbackChunkedAsync(deviceClient, erpClient, config, state, effectiveLookback, cts.Token);
                        if (pollOk)
                        {
                            fullLookbackCatchupNeeded = false;
                            lastDeepSweepUtc = DateTime.UtcNow;
                        }
                    }
                    else
                    {
                        pollOk = await PollAndSyncEventsAsync(deviceClient, erpClient, config, state, cts.Token);
                        if (pollOk && lastDeepSweepUtc == DateTime.MinValue)
                        {
                            lastDeepSweepUtc = DateTime.UtcNow;
                        }
                    }

                    if (!pollOk)
                    {
                        deviceReachable = false;
                        lastDiscoveryUtc = DateTime.UtcNow;
                    }
                    else if ((DateTime.UtcNow - lastHeartbeatUtc).TotalSeconds >= 5)
                    {
                        var (pendingBackfill, lookbackExpanded) = await SendHeartbeatAsync(erpClient, config, cts.Token);
                        lastHeartbeatUtc = DateTime.UtcNow;
                        if (lookbackExpanded)
                        {
                            fullLookbackCatchupNeeded = true;
                        }
                        if (pendingBackfill != null)
                        {
                            await RunBackfillJobAsync(deviceClient, erpClient, config, state, pendingBackfill, cts.Token);
                            lastHeartbeatUtc = DateTime.UtcNow;
                        }
                    }
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                LogWarn($"Sync cycle warning: {ex.Message}");
            }

            try
            {
                await Task.Delay(pollDelay, cts.Token);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }

        LogInfo("IMSERP Biometric Bridge stopped cleanly.");
    }

    private static HttpClient CreateDeviceHttpClient(BridgeConfig config)
    {
        var handler = new HttpClientHandler
        {
            Credentials = new NetworkCredential(config.DeviceUsername, config.DevicePassword),
            PreAuthenticate = false,
            ServerCertificateCustomValidationCallback = (_, _, _, _) => true
        };
        return new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(25) };
    }

    private static List<string> GetLocalIPv4Addresses()
    {
        var result = new List<string>();
        try
        {
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback ||
                    ni.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue;
                var props = ni.GetIPProperties();
                foreach (var ua in props.UnicastAddresses)
                {
                    if (ua.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    var ip = ua.Address.ToString();
                    if (ip.StartsWith("127.") || ip.StartsWith("169.254.")) continue;
                    result.Add(ip);
                }
            }
        }
        catch { }
        return result.Distinct().ToList();
    }

    private static async Task<string?> AutoDiscoverHikvisionOnLanAsync(
        HttpClient deviceClient,
        BridgeConfig config,
        List<string> localIps,
        CancellationToken ct)
    {
        if (localIps.Count == 0) return null;

        var prefixes = localIps
            .Select(ip => ip.Split('.'))
            .Where(parts => parts.Length == 4)
            .Select(parts => $"{parts[0]}.{parts[1]}.{parts[2]}")
            .Distinct()
            .ToList();

        if (prefixes.Count == 0) return null;

        LogInfo($"Auto-scanning local LAN subnet(s) [{string.Join(", ", prefixes.Select(p => p + ".x"))}] on port {config.DevicePort} for Hikvision terminal...");

        var candidates = new List<string>();
        using var sem = new SemaphoreSlim(64);
        var tasks = new List<Task>();

        foreach (var prefix in prefixes)
        {
            for (int host = 1; host <= 254; host++)
            {
                var ip = $"{prefix}.{host}";
                if (localIps.Contains(ip)) continue;

                tasks.Add(Task.Run(async () =>
                {
                    await sem.WaitAsync(ct);
                    try
                    {
                        using var tcp = new TcpClient();
                        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                        timeoutCts.CancelAfter(600);
                        await tcp.ConnectAsync(ip, config.DevicePort, timeoutCts.Token);
                        if (tcp.Connected)
                        {
                            lock (candidates) { candidates.Add(ip); }
                        }
                    }
                    catch { }
                    finally { sem.Release(); }
                }, ct));
            }
        }

        try { await Task.WhenAll(tasks); } catch { }

        if (candidates.Count == 0)
        {
            LogWarn($"No device responded on port {config.DevicePort} in PC subnet(s).");
            return null;
        }

        string? fallbackHikvisionIp = null;
        foreach (var ip in candidates)
        {
            try
            {
                using var probeCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                probeCts.CancelAfter(2500);
                var scheme = GetDeviceScheme(config);
                using var resp = await deviceClient.GetAsync($"{scheme}://{ip}:{config.DevicePort}/ISAPI/System/deviceInfo", probeCts.Token);
                var body = await resp.Content.ReadAsStringAsync(probeCts.Token);

                if (resp.IsSuccessStatusCode && (body.Contains("<DeviceInfo", StringComparison.OrdinalIgnoreCase) || body.Contains("<serialNumber>", StringComparison.OrdinalIgnoreCase)))
                {
                    var serial = ExtractXmlTag(body, "serialNumber") ?? "";
                    var model = ExtractXmlTag(body, "model") ?? "Hikvision";
                    LogOk($"Found Hikvision terminal at {ip}:{config.DevicePort} ({model}, Serial: {serial})");

                    if (!string.IsNullOrWhiteSpace(config.DeviceSerialNumber) &&
                        serial.Contains(config.DeviceSerialNumber.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        return ip;
                    }
                    fallbackHikvisionIp ??= ip;
                }
                else if (resp.StatusCode == HttpStatusCode.Unauthorized)
                {
                    var wwwAuth = resp.Headers.WwwAuthenticate.ToString();
                    if (wwwAuth.Contains("Digest", StringComparison.OrdinalIgnoreCase))
                    {
                        LogWarn($"Found ISAPI device at {ip}:{config.DevicePort} but password was rejected (401).");
                        fallbackHikvisionIp ??= ip;
                    }
                }
            }
            catch { }
        }

        return fallbackHikvisionIp;
    }

    private static string GetDeviceScheme(BridgeConfig config) => config.DevicePort == 443 ? "https" : "http";

    private static async Task<bool> VerifyHikvisionDeviceAsync(HttpClient deviceClient, BridgeConfig config, CancellationToken ct)
    {
        var url = $"{GetDeviceScheme(config)}://{config.DeviceIp}:{config.DevicePort}/ISAPI/System/deviceInfo";
        try
        {
            using var quickCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            quickCts.CancelAfter(6000);
            using var resp = await deviceClient.GetAsync(url, quickCts.Token);
            var body = await resp.Content.ReadAsStringAsync(quickCts.Token);

            if (resp.StatusCode == HttpStatusCode.Unauthorized)
            {
                LogError($"Hikvision at {config.DeviceIp}:{config.DevicePort} rejected username/password (401 Unauthorized).");
                LogWarn("Please edit bridge-config.json -> clear DevicePassword -> restart this bridge to re-enter password.");
                return false;
            }

            if (resp.IsSuccessStatusCode)
            {
                var model = ExtractXmlTag(body, "model") ?? "Hikvision Terminal";
                var serial = ExtractXmlTag(body, "serialNumber");
                LogOk($"Connected to local Hikvision machine: {model} at {config.DeviceIp}:{config.DevicePort} (Serial: {serial ?? config.DeviceSerialNumber})");

                if (string.IsNullOrWhiteSpace(config.DeviceSerialNumber) && !string.IsNullOrWhiteSpace(serial))
                {
                    config.DeviceSerialNumber = serial;
                    SaveConfig(config);
                }
                return true;
            }
            else
            {
                LogWarn($"Device info at {config.DeviceIp}:{config.DevicePort} returned HTTP {(int)resp.StatusCode}. Will keep polling ISAPI events.");
                return true;
            }
        }
        catch (Exception ex)
        {
            LogWarn($"Could not reach {config.DeviceIp}:{config.DevicePort} right now ({ex.Message}).");
            return false;
        }
    }

    private static async Task<DateTimeOffset?> TryGetDeviceTimeAsync(HttpClient deviceClient, BridgeConfig config, CancellationToken ct)
    {
        try
        {
            using var quickCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            quickCts.CancelAfter(6000);
            using var resp = await deviceClient.GetAsync($"{GetDeviceScheme(config)}://{config.DeviceIp}:{config.DevicePort}/ISAPI/System/time", quickCts.Token);
            if (!resp.IsSuccessStatusCode) return null;
            var xml = await resp.Content.ReadAsStringAsync(quickCts.Token);
            var localTimeStr = ExtractXmlTag(xml, "localTime");
            if (!string.IsNullOrWhiteSpace(localTimeStr) && DateTimeOffset.TryParse(localTimeStr, out var dto))
            {
                return dto;
            }
        }
        catch { }
        return null;
    }

    private static async Task<(BackfillJobPayload? PendingBackfill, bool LookbackExpanded)> SendHeartbeatAsync(
        HttpClient erpClient,
        BridgeConfig config,
        CancellationToken ct,
        bool? backfillDone = null,
        int? backfillSyncedCount = null,
        string? backfillError = null)
    {
        bool lookbackExpanded = false;
        try
        {
            var url = BuildWebhookUrl(config);
            var payload = JsonSerializer.Serialize(new HeartbeatPayload
            {
                serialNumber = config.DeviceSerialNumber,
                heartbeat = true,
                backfillDone = backfillDone,
                backfillSyncedCount = backfillSyncedCount,
                backfillError = backfillError
            }, JsonCtx.HeartbeatPayload);

            using var req = new HttpRequestMessage(HttpMethod.Post, url)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            };
            req.Headers.Add("X-Biometric-Webhook-Key", config.WebhookKey);

            using var resp = await erpClient.SendAsync(req, ct);
            if (resp.IsSuccessStatusCode)
            {
                var body = await resp.Content.ReadAsStringAsync(ct);
                BackfillJobPayload? pendingBackfill = null;
                try
                {
                    var hbResp = JsonSerializer.Deserialize(body, JsonCtx.HeartbeatResponse);
                    if (hbResp != null)
                    {
                        if (hbResp.lookbackDays >= 1)
                        {
                            var serverLookback = Math.Clamp(hbResp.lookbackDays, 1, 30);
                            if (serverLookback != config.LookbackDays)
                            {
                                if (serverLookback > config.LookbackDays)
                                {
                                    lookbackExpanded = true;
                                }
                                config.LookbackDays = serverLookback;
                                SaveConfig(config);
                                LogOk($"Cloud Policy Synced -> Offline Lookback Window set to {serverLookback} day(s).");
                            }
                        }
                        if (backfillDone != true && hbResp.pendingBackfill != null &&
                            !string.IsNullOrWhiteSpace(hbResp.pendingBackfill.fromDate) &&
                            !string.IsNullOrWhiteSpace(hbResp.pendingBackfill.toDate))
                        {
                            pendingBackfill = hbResp.pendingBackfill;
                        }
                    }
                }
                catch { }
                LogOk("Cloud ERP Heartbeat OK -> Device marked Online.");
                return (pendingBackfill, lookbackExpanded);
            }
            else
            {
                var err = await resp.Content.ReadAsStringAsync(ct);
                LogWarn($"Cloud ERP Heartbeat HTTP {(int)resp.StatusCode}: {err}");
            }
        }
        catch (Exception ex)
        {
            LogWarn($"Cloud ERP Heartbeat failed ({ex.Message}). Will retry automatically.");
        }
        return (null, lookbackExpanded);
    }

    private static async Task RunBackfillJobAsync(
        HttpClient deviceClient,
        HttpClient erpClient,
        BridgeConfig config,
        BridgeState state,
        BackfillJobPayload job,
        CancellationToken ct)
    {
        if (!DateTime.TryParseExact(job.fromDate?.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var fromDt) ||
            !DateTime.TryParseExact(job.toDate?.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var toDt) ||
            fromDt > toDt)
        {
            await SendHeartbeatAsync(erpClient, config, ct, backfillDone: true, backfillSyncedCount: 0, backfillError: "Invalid backfill date range.");
            return;
        }

        LogInfo($"Starting queued Historical Backfill Sync: {fromDt:dd MMM yyyy} -> {toDt:dd MMM yyyy}...");
        var istOffset = TimeSpan.FromHours(5.5);
        int totalSynced = 0;
        string? errorMsg = null;

        try
        {
            // Query 2 days per chunk so firmware AcsEvent per-query row caps and slow Wi-Fi timeouts never drop punches
            var chunkStart = fromDt.Date;
            while (chunkStart <= toDt.Date && !ct.IsCancellationRequested)
            {
                var chunkEnd = chunkStart.AddDays(1);
                if (chunkEnd > toDt.Date) chunkEnd = toDt.Date;

                var startIst = new DateTimeOffset(chunkStart, istOffset);
                var endIst = new DateTimeOffset(chunkEnd.AddDays(1).AddSeconds(-1), istOffset);

                var (reachable, synced, chunkErr) = await FetchAndPushRangeAsync(
                    deviceClient, erpClient, config, state, startIst, endIst, bypassRecentCache: true, ct);

                totalSynced += synced;
                if (!reachable)
                {
                    errorMsg = chunkErr ?? $"Lost connection to Hikvision terminal while scanning {chunkStart:yyyy-MM-dd} to {chunkEnd:yyyy-MM-dd}.";
                    break;
                }
                if (!string.IsNullOrWhiteSpace(chunkErr))
                {
                    errorMsg = chunkErr;
                    break;
                }

                // Report live progress count after each chunk so UI overlay updates in real time
                await SendHeartbeatAsync(erpClient, config, ct, backfillDone: false, backfillSyncedCount: totalSynced);
                chunkStart = chunkEnd.AddDays(1);
            }
        }
        catch (Exception ex)
        {
            errorMsg = ex.Message;
        }

        if (string.IsNullOrWhiteSpace(errorMsg))
        {
            LogOk($"Historical Backfill Completed ({fromDt:dd MMM yyyy} -> {toDt:dd MMM yyyy}): pushed {totalSynced} event(s).");
        }
        else
        {
            LogWarn($"Historical Backfill finished with error: {errorMsg}");
        }

        await SendHeartbeatAsync(erpClient, config, ct, backfillDone: true, backfillSyncedCount: totalSynced, backfillError: errorMsg);
    }

    private static async Task<bool> PollLookbackChunkedAsync(
        HttpClient deviceClient,
        HttpClient erpClient,
        BridgeConfig config,
        BridgeState state,
        int lookbackDays,
        CancellationToken ct)
    {
        var istOffset = TimeSpan.FromHours(5.5);
        var deviceTime = await TryGetDeviceTimeAsync(deviceClient, config, ct);
        var nowIst = deviceTime ?? DateTimeOffset.UtcNow.ToOffset(istOffset);
        var lookback = Math.Clamp(lookbackDays, 1, 30);
        var rangeStartDate = nowIst.Date.AddDays(-lookback + 1);
        var rangeEndDate = nowIst.Date;

        LogInfo($"Running chunked {lookback}-day Lookback Sync ({rangeStartDate:dd MMM} -> {rangeEndDate:dd MMM})...");
        int totalSynced = 0;

        var chunkStart = rangeStartDate;
        while (chunkStart <= rangeEndDate && !ct.IsCancellationRequested)
        {
            var chunkEnd = chunkStart.AddDays(1);
            if (chunkEnd > rangeEndDate) chunkEnd = rangeEndDate;

            var startIst = new DateTimeOffset(chunkStart, nowIst.Offset);
            var endIst = chunkEnd == rangeEndDate
                ? nowIst.AddMinutes(10)
                : new DateTimeOffset(chunkEnd.AddDays(1).AddSeconds(-1), nowIst.Offset);

            var (reachable, synced, chunkErr) = await FetchAndPushRangeAsync(
                deviceClient, erpClient, config, state, startIst, endIst, bypassRecentCache: false, ct);

            totalSynced += synced;
            if (!reachable)
            {
                return false;
            }
            if (!string.IsNullOrWhiteSpace(chunkErr))
            {
                LogWarn($"Lookback chunk {chunkStart:dd MMM}->{chunkEnd:dd MMM} paused: {chunkErr}");
                return true;
            }

            chunkStart = chunkEnd.AddDays(1);
        }

        if (totalSynced > 0)
        {
            LogOk($"Chunked {lookback}-day Lookback Sync complete: pushed {totalSynced} punch(es) to Cloud ERP.");
        }
        return true;
    }

    private static async Task<bool> PollAndSyncEventsAsync(
        HttpClient deviceClient,
        HttpClient erpClient,
        BridgeConfig config,
        BridgeState state,
        CancellationToken ct)
    {
        var istOffset = TimeSpan.FromHours(5.5);
        var deviceTime = await TryGetDeviceTimeAsync(deviceClient, config, ct);
        var nowIst = deviceTime ?? DateTimeOffset.UtcNow.ToOffset(istOffset);
        // Fast 5-second poll covers Today + Yesterday; older lookback days (3-30) run via PollLookbackChunkedAsync
        var fastLookback = Math.Clamp(config.LookbackDays, 1, 2);
        var startIst = new DateTimeOffset(nowIst.Date.AddDays(-fastLookback + 1), nowIst.Offset);
        var endIst = nowIst.AddMinutes(10);

        var (reachable, syncedInCycle, _) = await FetchAndPushRangeAsync(
            deviceClient, erpClient, config, state, startIst, endIst, bypassRecentCache: false, ct);

        if (syncedInCycle > 0)
        {
            LogOk($"Synced {syncedInCycle} new attendance punch(es) to Cloud ERP.");
        }
        return reachable;
    }

    private static async Task<(bool DeviceReachable, int SyncedCount, string? ErrorMessage)> FetchAndPushRangeAsync(
        HttpClient deviceClient,
        HttpClient erpClient,
        BridgeConfig config,
        BridgeState state,
        DateTimeOffset startIst,
        DateTimeOffset endIst,
        bool bypassRecentCache,
        CancellationToken ct)
    {
        string startStr = startIst.ToString("yyyy-MM-ddTHH:mm:sszzz");
        string endStr = endIst.ToString("yyyy-MM-ddTHH:mm:sszzz");
        string searchId = $"imserp-{Guid.NewGuid():N}"[..20];

        int position = 0;
        const int pageSize = 30;
        int syncedInCycle = 0;

        while (!ct.IsCancellationRequested)
        {
            var acsUrl = $"{GetDeviceScheme(config)}://{config.DeviceIp}:{config.DevicePort}/ISAPI/AccessControl/AcsEvent?format=json";
            var searchPayload =
                $$"""
                {
                  "AcsEventCond": {
                    "searchID": "{{searchId}}",
                    "searchResultPosition": {{position}},
                    "maxResults": {{pageSize}},
                    "major": 5,
                    "minor": 0,
                    "startTime": "{{startStr}}",
                    "endTime": "{{endStr}}"
                  }
                }
                """;

            using var req = new HttpRequestMessage(HttpMethod.Post, acsUrl)
            {
                Content = new StringContent(searchPayload, Encoding.UTF8, "application/json")
            };

            HttpResponseMessage resp;
            try
            {
                resp = await deviceClient.SendAsync(req, ct);
            }
            catch (Exception ex)
            {
                LogWarn($"Lost connection to Hikvision at {config.DeviceIp}:{config.DevicePort} ({ex.Message}). Will re-discover...");
                return (false, syncedInCycle, ex.Message);
            }

            using (resp)
            {
                if (!resp.IsSuccessStatusCode)
                {
                    if (resp.StatusCode == HttpStatusCode.Unauthorized)
                    {
                        LogError("Hikvision 401 Unauthorized while polling events. Verify DevicePassword in bridge-config.json.");
                        return (true, syncedInCycle, "Hikvision returned 401 Unauthorized.");
                    }
                    else
                    {
                        var errBody = await resp.Content.ReadAsStringAsync(ct);
                        var shortErr = errBody.Length > 200 ? errBody[..200] : errBody;
                        LogWarn($"Hikvision AcsEvent HTTP {(int)resp.StatusCode}: {shortErr}");
                        return (true, syncedInCycle, $"Hikvision AcsEvent HTTP {(int)resp.StatusCode}");
                    }
                }

                var json = await resp.Content.ReadAsStringAsync(ct);
                using var doc = JsonDocument.Parse(json);

                if (!doc.RootElement.TryGetProperty("AcsEvent", out var acsEvent))
                {
                    return (true, syncedInCycle, null);
                }

                int numOfMatches = acsEvent.TryGetProperty("numOfMatches", out var nm) && nm.TryGetInt32(out var n) ? n : 0;
                string statusStr = acsEvent.TryGetProperty("responseStatusStrg", out var rs) ? (rs.GetString() ?? "") : "";

                if (acsEvent.TryGetProperty("InfoList", out var infoList) && infoList.ValueKind == JsonValueKind.Array)
                {
                    var pageEvents = new List<(PunchPayload Payload, long Serial, string EventId)>();
                    foreach (var evt in infoList.EnumerateArray())
                    {
                        string verifyMode = GetJsonString(evt, "currentVerifyMode") ?? "";
                        int? minorCode = evt.TryGetProperty("minor", out var mnEl) && mnEl.TryGetInt32(out var mnVal)
                            ? mnVal
                            : (evt.TryGetProperty("subEventType", out var seEl) && seEl.TryGetInt32(out var seVal) ? seVal : null);

                        // Skip unrecognized / failed face, fingerprint, or card attempts on multi-modal terminals (e.g. DS-K1T320EFWX)
                        if (string.Equals(verifyMode, "invalid", StringComparison.OrdinalIgnoreCase) ||
                            (minorCode.HasValue && DeniedMinorEventCodes.Contains(minorCode.Value)))
                        {
                            continue;
                        }

                        string empNo = GetJsonString(evt, "employeeNoString") ?? GetJsonString(evt, "employeeNo") ?? "";
                        string cardNo = GetJsonString(evt, "cardNo") ?? "";
                        if (string.IsNullOrWhiteSpace(empNo) && string.IsNullOrWhiteSpace(cardNo))
                        {
                            continue; // Non-user event (e.g. door sensor or unrecognized scan)
                        }

                        long evtSerial = evt.TryGetProperty("serialNo", out var sn) && sn.TryGetInt64(out var s) ? s : 0;
                        string evtTime = GetJsonString(evt, "time") ?? startIst.ToString("yyyy-MM-ddTHH:mm:ss+05:30");

                        string uniqueEventId = evtSerial > 0
                            ? $"HIK-{config.DeviceSerialNumber}-{evtSerial}"
                            : $"HIK-{config.DeviceSerialNumber}-{empNo}-{cardNo}-{evtTime}";

                        if (!bypassRecentCache && state.RecentEventIds.Contains(uniqueEventId))
                        {
                            continue;
                        }

                        pageEvents.Add((new PunchPayload
                        {
                            serialNumber = config.DeviceSerialNumber,
                            employeeNoString = empNo,
                            cardNo = cardNo,
                            dateTime = evtTime,
                            deviceEventId = uniqueEventId,
                            verifyMode = verifyMode
                        }, evtSerial, uniqueEventId));
                    }

                    if (pageEvents.Count > 0)
                    {
                        var (batchOk, cacheableIds, batchErr) = await PushBatchWithRetryAsync(
                            erpClient, config, pageEvents.Select(p => p.Payload).ToList(), ct);

                        if (!batchOk)
                        {
                            return (true, syncedInCycle, batchErr ?? "Failed pushing attendance batch to Cloud ERP.");
                        }

                        var cacheSet = cacheableIds != null
                            ? cacheableIds.ToHashSet(StringComparer.OrdinalIgnoreCase)
                            : null;

                        foreach (var p in pageEvents)
                        {
                            if (cacheSet == null || cacheSet.Contains(p.EventId))
                            {
                                state.RecentEventIds.Add(p.EventId);
                            }
                            if (p.Serial > state.LastHikvisionSerialNo)
                            {
                                state.LastHikvisionSerialNo = p.Serial;
                            }
                        }
                        state.LastSyncedDateIso = DateTime.UtcNow.ToString("O");
                        syncedInCycle += cacheableIds != null ? cacheableIds.Count : pageEvents.Count;

                        if (state.RecentEventIds.Count > 25000)
                        {
                            state.RecentEventIds = state.RecentEventIds.TakeLast(15000).ToHashSet(StringComparer.OrdinalIgnoreCase);
                        }
                        SaveState(state);
                    }
                }

                if (string.Equals(statusStr, "MORE", StringComparison.OrdinalIgnoreCase) && numOfMatches > 0)
                {
                    position += numOfMatches;
                }
                else
                {
                    break;
                }
            }
        }

        return (true, syncedInCycle, null);
    }

    private static async Task<bool> PushPunchToErpAsync(
        HttpClient erpClient,
        BridgeConfig config,
        string employeeNo,
        string cardNo,
        string eventTime,
        string deviceEventId,
        string deviceUserName,
        string verifyMode,
        CancellationToken ct)
    {
        try
        {
            var url = BuildWebhookUrl(config);
            var payload = JsonSerializer.Serialize(new PunchPayload
            {
                serialNumber = config.DeviceSerialNumber,
                employeeNoString = employeeNo,
                cardNo = cardNo,
                dateTime = eventTime,
                deviceEventId = deviceEventId,
                verifyMode = verifyMode
            }, JsonCtx.PunchPayload);

            using var req = new HttpRequestMessage(HttpMethod.Post, url)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            };
            req.Headers.Add("X-Biometric-Webhook-Key", config.WebhookKey);

            using var resp = await erpClient.SendAsync(req, ct);
            var body = await resp.Content.ReadAsStringAsync(ct);

            if (resp.IsSuccessStatusCode)
            {
                var modeLabel = string.IsNullOrWhiteSpace(verifyMode) ? "" : $" [{verifyMode}]";
                LogPunch($"ID={(!string.IsNullOrWhiteSpace(employeeNo) ? employeeNo : cardNo)}{modeLabel} {(string.IsNullOrWhiteSpace(deviceUserName) ? "" : $"({deviceUserName}) ")}@ {eventTime} -> Synced OK");
                return true;
            }

            LogWarn($"ERP rejected punch ID={employeeNo} (HTTP {(int)resp.StatusCode}): {body}");
            // Do not endlessly retry 400/404 unmapped user errors
            return (int)resp.StatusCode >= 400 && (int)resp.StatusCode < 500 && resp.StatusCode != HttpStatusCode.TooManyRequests;
        }
        catch (Exception ex)
        {
            LogWarn($"Network error pushing punch ID={employeeNo}: {ex.Message} (will retry next cycle)");
            return false;
        }
    }

    private static async Task<(bool Ok, List<string>? CacheableIds, string? ErrorMessage)> PushBatchWithRetryAsync(
        HttpClient erpClient,
        BridgeConfig config,
        List<PunchPayload> events,
        CancellationToken ct)
    {
        for (int attempt = 1; attempt <= 3; attempt++)
        {
            var (ok, cacheableIds, err) = await PushBatchToErpAsync(erpClient, config, events, ct);
            if (ok) return (true, cacheableIds, null);
            if (attempt < 3)
            {
                await Task.Delay(attempt == 1 ? 1000 : 2500, ct);
            }
            else
            {
                return (false, null, err);
            }
        }
        return (false, null, "Batch sync failed after retries.");
    }

    private static async Task<(bool Ok, List<string>? CacheableIds, string? ErrorMessage)> PushBatchToErpAsync(
        HttpClient erpClient,
        BridgeConfig config,
        List<PunchPayload> events,
        CancellationToken ct)
    {
        if (events.Count == 0) return (true, new List<string>(), null);
        try
        {
            var batchUrl = BuildBatchWebhookUrl(config);
            var payload = JsonSerializer.Serialize(new BatchPunchPayload
            {
                serialNumber = config.DeviceSerialNumber,
                events = events
            }, JsonCtx.BatchPunchPayload);

            using var req = new HttpRequestMessage(HttpMethod.Post, batchUrl)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            };
            req.Headers.Add("X-Biometric-Webhook-Key", config.WebhookKey);

            using var resp = await erpClient.SendAsync(req, ct);
            if (resp.IsSuccessStatusCode)
            {
                var body = await resp.Content.ReadAsStringAsync(ct);
                List<string>? cacheableIds = null;
                try
                {
                    var batchResp = JsonSerializer.Deserialize(body, JsonCtx.BatchPushResponse);
                    if (batchResp?.cacheableEventIds != null)
                    {
                        cacheableIds = batchResp.cacheableEventIds;
                    }
                    else if (batchResp != null && (batchResp.unmapped > 0 || batchResp.skipped > 0))
                    {
                        // Older server without cacheableEventIds: do not permanently cache unmapped/skipped events
                        cacheableIds = new List<string>();
                    }
                }
                catch { }
                LogPunch($"Batch synced {events.Count} event(s) -> ERP OK");
                return (true, cacheableIds, null);
            }

            // Fallback to sequential single-event endpoint only if older API returns 404/405
            if (resp.StatusCode == HttpStatusCode.NotFound || resp.StatusCode == HttpStatusCode.MethodNotAllowed)
            {
                var fallbackCached = new List<string>();
                bool allOk = true;
                foreach (var e in events)
                {
                    if (await PushPunchToErpAsync(erpClient, config, e.employeeNoString, e.cardNo, e.dateTime, e.deviceEventId, "", e.verifyMode, ct))
                    {
                        fallbackCached.Add(e.deviceEventId);
                    }
                    else
                    {
                        allOk = false;
                    }
                }
                return (allOk, fallbackCached, allOk ? null : "One or more single-punch fallback requests failed.");
            }

            var err = await resp.Content.ReadAsStringAsync(ct);
            LogWarn($"ERP rejected batch ({events.Count} events, HTTP {(int)resp.StatusCode}): {err}");
            bool permanentClientError = (int)resp.StatusCode >= 400 && (int)resp.StatusCode < 500 && resp.StatusCode != HttpStatusCode.TooManyRequests;
            return (permanentClientError, permanentClientError ? new List<string>() : null, $"ERP returned HTTP {(int)resp.StatusCode}");
        }
        catch (Exception ex)
        {
            LogWarn($"Network error pushing batch ({events.Count} events): {ex.Message}");
            return (false, null, ex.Message);
        }
    }

    private static string BuildWebhookUrl(BridgeConfig config)
        => AppendWebhookQuery(config.ErpWebhookUrl.Trim(), config);

    private static string BuildBatchWebhookUrl(BridgeConfig config)
    {
        var raw = config.ErpWebhookUrl.Trim();
        var qIdx = raw.IndexOf('?');
        var pathPart = qIdx >= 0 ? raw[..qIdx].TrimEnd('/') : raw.TrimEnd('/');
        var batchPath = pathPart.EndsWith("/batch", StringComparison.OrdinalIgnoreCase) ? pathPart : $"{pathPart}/batch";
        var withQuery = qIdx >= 0 ? $"{batchPath}{raw[qIdx..]}" : batchPath;
        return AppendWebhookQuery(withQuery, config);
    }

    private static string AppendWebhookQuery(string baseUrl, BridgeConfig config)
    {
        var sep = baseUrl.Contains('?') ? "&" : "?";
        var sb = new StringBuilder(baseUrl);
        if (!string.IsNullOrWhiteSpace(config.TenantId))
        {
            sb.Append($"{sep}tenantId={Uri.EscapeDataString(config.TenantId)}");
            sep = "&";
        }
        if (!string.IsNullOrWhiteSpace(config.DeviceSerialNumber))
        {
            sb.Append($"{sep}serialNumber={Uri.EscapeDataString(config.DeviceSerialNumber)}");
        }
        return sb.ToString();
    }

    private static string? GetJsonString(JsonElement elem, string prop)
    {
        if (!elem.TryGetProperty(prop, out var val)) return null;
        return val.ValueKind switch
        {
            JsonValueKind.String => val.GetString(),
            JsonValueKind.Number => val.GetRawText(),
            _ => null
        };
    }

    private static string? ExtractXmlTag(string xml, string tag)
    {
        var m = Regex.Match(xml, $@"<{tag}>([^<]+)</{tag}>", RegexOptions.IgnoreCase);
        return m.Success ? m.Groups[1].Value.Trim() : null;
    }

    private static BridgeConfig LoadOrCreateConfig()
    {
        if (File.Exists(ConfigPath))
        {
            try
            {
                var json = File.ReadAllText(ConfigPath);
                return JsonSerializer.Deserialize(json, JsonCtx.BridgeConfig) ?? new BridgeConfig();
            }
            catch (Exception ex)
            {
                LogWarn($"Could not parse bridge-config.json: {ex.Message}");
            }
        }
        return new BridgeConfig();
    }

    private static void SaveConfig(BridgeConfig config)
    {
        var json = JsonSerializer.Serialize(config, JsonCtx.BridgeConfig);
        File.WriteAllText(ConfigPath, json, Encoding.UTF8);
    }

    private static BridgeState LoadState()
    {
        if (File.Exists(StatePath))
        {
            try
            {
                var json = File.ReadAllText(StatePath);
                return JsonSerializer.Deserialize(json, JsonCtx.BridgeState) ?? new BridgeState();
            }
            catch { }
        }
        return new BridgeState();
    }

    private static void SaveState(BridgeState state)
    {
        try
        {
            var json = JsonSerializer.Serialize(state, JsonCtx.BridgeState);
            File.WriteAllText(StatePath, json, Encoding.UTF8);
        }
        catch { }
    }

    private static string ReadPassword()
    {
        var sb = new StringBuilder();
        while (true)
        {
            var key = Console.ReadKey(intercept: true);
            if (key.Key == ConsoleKey.Enter) break;
            if (key.Key == ConsoleKey.Backspace && sb.Length > 0)
            {
                sb.Length--;
                Console.Write("\b \b");
            }
            else if (!char.IsControl(key.KeyChar))
            {
                sb.Append(key.KeyChar);
                Console.Write("*");
            }
        }
        return sb.ToString();
    }

    private static void PrintBanner()
    {
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine("==================================================================");
        Console.WriteLine("   IMSERP BIOMETRIC LIVE SYNC BRIDGE (Hikvision ISAPI -> Cloud)   ");
        Console.WriteLine("==================================================================");
        Console.ResetColor();
    }

    private static void LogInfo(string msg) => Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] [INFO]  {msg}");

    private static void LogOk(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] [OK]    {msg}");
        Console.ResetColor();
    }

    private static void LogPunch(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] [PUNCH] {msg}");
        Console.ResetColor();
    }

    private static void LogWarn(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Yellow;
        Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] [WARN]  {msg}");
        Console.ResetColor();
    }

    private static void LogError(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Red;
        Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] [ERROR] {msg}");
        Console.ResetColor();
    }

    private static void WaitExit()
    {
        Console.WriteLine("\nPress any key to exit...");
        Console.ReadKey(true);
    }
}
