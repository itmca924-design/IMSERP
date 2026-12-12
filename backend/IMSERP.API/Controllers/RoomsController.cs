using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class RoomsController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    private record SpeakerProtocolPreset(
        string Protocol,
        string Label,
        int DefaultPort,
        string EndpointTemplate,
        bool RequiresLocalBridge,
        string SetupHint);

    private static readonly SpeakerProtocolPreset[] SupportedSpeakerPresets =
    [
        new(
            Protocol: "GenericHttp",
            Label: "ESP32 / ESP8266 / DIY Wi-Fi Speaker (HTTP)",
            DefaultPort: 80,
            EndpointTemplate: "http://{ip}:{port}/api/play?action={action}&name={period}&message={message}&room={room}",
            RequiresLocalBridge: false,
            SetupHint: "Direct local HTTP endpoint on Port 80 (ideal for DIY ESP32/ESP8266 or Android HTTP receiver)."
        ),
        new(
            Protocol: "GoogleNestCast",
            Label: "Google Nest / Home / Chromecast Audio",
            DefaultPort: 8009,
            EndpointTemplate: "http://127.0.0.1:5055/api/speaker/play?protocol=cast&ip={ip}&port={port}&action={action}&name={period}&message={message}&audioUrl={audioUrl}&lang={lang}",
            RequiresLocalBridge: true,
            SetupHint: "Save your Google Nest Wi-Fi IP (port 8009). Bell Standby routes Cast/TTS via Local Speaker Bridge on Port 5055."
        ),
        new(
            Protocol: "ArylicLinkplay",
            Label: "Arylic / Linkplay Wi-Fi Audio Receiver",
            DefaultPort: 80,
            EndpointTemplate: "http://{ip}:{port}/httpapi.asp?command=setPlayerCmd:play:{audioUrl}",
            RequiresLocalBridge: false,
            SetupHint: "Works directly over LAN/Wi-Fi using Linkplay HTTP API and plays the ERP bell audio stream URL."
        ),
        new(
            Protocol: "HikvisionIsapi",
            Label: "Hikvision IP Horn / Ceiling Speaker",
            DefaultPort: 80,
            EndpointTemplate: "http://127.0.0.1:5055/api/speaker/play?protocol=hikvision&ip={ip}&port={port}&action={action}&name={period}&message={message}&audioUrl={audioUrl}",
            RequiresLocalBridge: true,
            SetupHint: "Save Hikvision Speaker LAN IP (port 80). Uses Local Speaker Bridge for authenticated ISAPI audio dispatch."
        ),
        new(
            Protocol: "DlnaUpnp",
            Label: "DLNA / UPnP Smart Wi-Fi Speaker",
            DefaultPort: 1400,
            EndpointTemplate: "http://127.0.0.1:5055/api/speaker/play?protocol=dlna&ip={ip}&port={port}&action={action}&name={period}&audioUrl={audioUrl}",
            RequiresLocalBridge: true,
            SetupHint: "Works with any DLNA/UPnP speaker IP over Wi-Fi via Local Speaker Bridge."
        ),
        new(
            Protocol: "CustomTemplate",
            Label: "Custom / Future Wi-Fi Speaker Endpoint",
            DefaultPort: 80,
            EndpointTemplate: "http://{ip}:{port}/api/play?action={action}&name={period}&message={message}",
            RequiresLocalBridge: false,
            SetupHint: "Use placeholders {ip}, {port}, {action}, {period}, {message}, {audioUrl}, {room}, {lang}, {duration}, {volume}."
        )
    ];

    public RoomsController(IIMSERPDbContext dbContext, ICurrentUserService currentUser)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    [HttpGet("speaker-presets")]
    [IMSERP.API.Services.SkipMenuPermission]
    public ActionResult<IEnumerable<object>> GetSpeakerPresets() => Ok(SupportedSpeakerPresets);

    [HttpGet("bell-audio")]
    [AllowAnonymous]
    public IActionResult GetBellAudio([FromQuery] string? bellType = "ElectricGong", [FromQuery] int duration = 3)
    {
        var clampedSeconds = Math.Clamp(duration, 1, 10);
        const int sampleRate = 16000;
        var totalSamples = sampleRate * clampedSeconds;
        var dataBytes = totalSamples * 2;

        using var ms = new MemoryStream(44 + dataBytes);
        using var bw = new BinaryWriter(ms);

        // Standard 16-bit mono PCM WAV header
        bw.Write(System.Text.Encoding.ASCII.GetBytes("RIFF"));
        bw.Write(36 + dataBytes);
        bw.Write(System.Text.Encoding.ASCII.GetBytes("WAVE"));
        bw.Write(System.Text.Encoding.ASCII.GetBytes("fmt "));
        bw.Write(16);
        bw.Write((short)1);
        bw.Write((short)1);
        bw.Write(sampleRate);
        bw.Write(sampleRate * 2);
        bw.Write((short)2);
        bw.Write((short)16);
        bw.Write(System.Text.Encoding.ASCII.GetBytes("data"));
        bw.Write(dataBytes);

        var normalizedType = (bellType ?? "ElectricGong").Trim();
        var freqs = normalizedType switch
        {
            "BrassBell" => new[] { 587.33, 880.0, 1174.66 },
            "MelodicChime" => new[] { 523.25, 659.25, 783.99, 1046.5 },
            _ => new[] { 440.0, 880.0, 1320.0, 1760.0 }
        };

        for (int i = 0; i < totalSamples; i++)
        {
            var t = (double)i / sampleRate;
            var cycleT = t % 1.4;
            var envelope = Math.Exp(-3.0 * cycleT);
            double sample = 0;

            if (normalizedType == "MelodicChime")
            {
                var step = Math.Min(freqs.Length - 1, (int)(t / (clampedSeconds / (double)freqs.Length)));
                var stepStart = step * (clampedSeconds / (double)freqs.Length);
                var noteEnv = Math.Exp(-3.5 * Math.Max(0, t - stepStart));
                sample = Math.Sin(2 * Math.PI * freqs[step] * t) * noteEnv * 0.65;
            }
            else
            {
                for (int f = 0; f < freqs.Length; f++)
                {
                    sample += Math.Sin(2 * Math.PI * freqs[f] * t) * (0.35 / (f + 1));
                }
                sample *= envelope;
            }

            var pcm = (short)Math.Clamp(sample * short.MaxValue, short.MinValue, short.MaxValue);
            bw.Write(pcm);
        }

        bw.Flush();
        return File(ms.ToArray(), "audio/wav", "school-bell.wav");
    }

    [HttpGet]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<RoomDto>>> GetRooms([FromQuery] Guid? branchId)
    {
        var query = _dbContext.Rooms
            .AsNoTracking()
            .Include(r => r.Branch)
            .AsQueryable();

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(r => r.BranchId == branchId.Value);
        }

        var rooms = await query
            .OrderBy(r => r.Branch != null ? r.Branch.Name : "")
            .ThenBy(r => r.RoomNumber)
            .ToListAsync();

        var roomIds = rooms.Select(r => r.Id).ToList();
        var batchCountsByRoom = await _dbContext.Batches
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(b => b.RoomId.HasValue && roomIds.Contains(b.RoomId.Value) && !b.IsDeleted)
            .GroupBy(b => b.RoomId!.Value)
            .Select(g => new { RoomId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.RoomId, x => x.Count);

        var result = new List<RoomDto>(rooms.Count);
        foreach (var r in rooms)
        {
            var activeBatchCount = batchCountsByRoom.TryGetValue(r.Id, out var cnt) ? cnt : 0;
            result.Add(MapRoomDto(r, r.Branch?.Name ?? "Branch", activeBatchCount));
        }

        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<RoomDto>> GetRoomById(Guid id)
    {
        var r = await _dbContext.Rooms
            .AsNoTracking()
            .Include(x => x.Branch)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (r == null) return NotFound(new { message = "Classroom / Room not found." });

        var activeBatchCount = await _dbContext.Batches
            .IgnoreQueryFilters()
            .CountAsync(b => b.RoomId == r.Id);

        return Ok(MapRoomDto(r, r.Branch?.Name ?? "Branch", activeBatchCount));
    }

    [HttpPost]
    public async Task<ActionResult<RoomDto>> CreateRoom([FromBody] CreateRoomDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.RoomNumber))
        {
            return BadRequest(new { message = "Room Number / Name is required." });
        }

        var branchExists = await _dbContext.Branches.AnyAsync(b => b.Id == dto.BranchId);
        if (!branchExists)
        {
            return BadRequest(new { message = "Invalid Branch selected." });
        }

        var normalizedNumber = dto.RoomNumber.Trim();
        var existsInBranch = await _dbContext.Rooms.AnyAsync(r => r.BranchId == dto.BranchId && r.RoomNumber.ToLower() == normalizedNumber.ToLower());
        if (existsInBranch)
        {
            return Conflict(new { message = $"A room with number '{normalizedNumber}' already exists in this branch." });
        }

        var resolvedProtocol = NormalizeSpeakerProtocol(dto.SpeakerProtocol);
        var defaultPort = GetPresetForProtocol(resolvedProtocol)?.DefaultPort ?? 80;
        var room = new Room
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = dto.BranchId,
            RoomNumber = normalizedNumber,
            Capacity = dto.Capacity > 0 ? dto.Capacity : 40,
            Floor = dto.Floor?.Trim(),
            IsActive = true,
            SpeakerIp = dto.SpeakerIp?.Trim(),
            SpeakerPort = dto.SpeakerPort is > 0 ? dto.SpeakerPort.Value : defaultPort,
            SpeakerProtocol = resolvedProtocol,
            SpeakerEndpointTemplate = string.IsNullOrWhiteSpace(dto.SpeakerEndpointTemplate)
                ? null
                : dto.SpeakerEndpointTemplate.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.Rooms.Add(room);
        await _dbContext.SaveChangesAsync();

        var branch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == dto.BranchId);

        return CreatedAtAction(nameof(GetRoomById), new { id = room.Id }, MapRoomDto(room, branch?.Name ?? "Branch", 0));
    }

    [HttpPut("{id}")]
    public async Task<ActionResult> UpdateRoom(Guid id, [FromBody] UpdateRoomDto dto)
    {
        var room = await _dbContext.Rooms.FirstOrDefaultAsync(r => r.Id == id);
        if (room == null) return NotFound(new { message = "Classroom / Room not found." });

        var resolvedProtocol = NormalizeSpeakerProtocol(dto.SpeakerProtocol);
        var defaultPort = GetPresetForProtocol(resolvedProtocol)?.DefaultPort ?? 80;
        room.RoomNumber = dto.RoomNumber.Trim();
        room.Capacity = dto.Capacity > 0 ? dto.Capacity : room.Capacity;
        room.Floor = dto.Floor?.Trim();
        room.IsActive = dto.IsActive;
        room.SpeakerIp = dto.SpeakerIp?.Trim();
        room.SpeakerPort = dto.SpeakerPort is > 0 ? dto.SpeakerPort.Value : defaultPort;
        room.SpeakerProtocol = resolvedProtocol;
        room.SpeakerEndpointTemplate = string.IsNullOrWhiteSpace(dto.SpeakerEndpointTemplate)
            ? null
            : dto.SpeakerEndpointTemplate.Trim();

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Classroom details updated successfully." });
    }

    [HttpPost("{id}/test-speaker")]
    public async Task<ActionResult> TestSpeaker(Guid id)
    {
        var room = await _dbContext.Rooms.FirstOrDefaultAsync(r => r.Id == id);
        if (room == null) return NotFound(new { message = "Classroom / Room not found." });

        if (string.IsNullOrWhiteSpace(room.SpeakerIp))
        {
            return BadRequest(new { message = $"No Wi-Fi Speaker IP configured for Room {room.RoomNumber}." });
        }

        var preset = GetPresetForProtocol(room.SpeakerProtocol);
        var template = !string.IsNullOrWhiteSpace(room.SpeakerEndpointTemplate)
            ? room.SpeakerEndpointTemplate!
            : preset?.EndpointTemplate ?? "http://{ip}:{port}/api/play?action={action}&name={period}";

        var effectivePort = room.SpeakerPort > 0 ? room.SpeakerPort : (preset?.DefaultPort ?? 80);
        var baseUrl = $"{Request.Scheme}://{Request.Host}";
        var audioUrl = $"{baseUrl}/api/rooms/bell-audio?bellType=ElectricGong&duration=3";
        var resolvedUrl = template
            .Replace("{ip}", room.SpeakerIp.Trim())
            .Replace("{port}", effectivePort.ToString())
            .Replace("{action}", "bell")
            .Replace("{period}", Uri.EscapeDataString("Speaker Test"))
            .Replace("{message}", Uri.EscapeDataString($"Test bell for {room.RoomNumber}"))
            .Replace("{room}", Uri.EscapeDataString(room.RoomNumber))
            .Replace("{lang}", "hi-IN")
            .Replace("{bellType}", "ElectricGong")
            .Replace("{duration}", "3")
            .Replace("{volume}", "100")
            .Replace("{audioUrl}", Uri.EscapeDataString(audioUrl));

        return Ok(new
        {
            message = $"Test trigger prepared for {preset?.Label ?? room.SpeakerProtocol} at {room.SpeakerIp}:{effectivePort} (Room {room.RoomNumber}).",
            roomNumber = room.RoomNumber,
            speakerIp = room.SpeakerIp,
            speakerPort = effectivePort,
            speakerProtocol = room.SpeakerProtocol,
            requiresLocalBridge = preset?.RequiresLocalBridge ?? false,
            resolvedUrl,
            audioUrl
        });
    }

    [HttpPatch("{id}/toggle-status")]
    public async Task<ActionResult> ToggleRoomStatus(Guid id)
    {
        var room = await _dbContext.Rooms.FirstOrDefaultAsync(r => r.Id == id);
        if (room == null) return NotFound(new { message = "Classroom / Room not found." });

        room.IsActive = !room.IsActive;
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = $"Room {(room.IsActive ? "activated" : "deactivated")} successfully.", isActive = room.IsActive });
    }

    [HttpDelete("{id}")]
    public async Task<ActionResult> DeleteRoom(Guid id)
    {
        var room = await _dbContext.Rooms.FirstOrDefaultAsync(r => r.Id == id);
        if (room == null) return NotFound(new { message = "Classroom / Room not found." });

        var hasBatches = await _dbContext.Batches.AnyAsync(b => b.RoomId == id);
        if (hasBatches)
        {
            return BadRequest(new { message = "Cannot delete room because it is currently assigned to one or more batches. Deactivate it instead." });
        }

        _dbContext.Rooms.Remove(room);
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = "Classroom deleted successfully." });
    }

    private static RoomDto MapRoomDto(Room r, string branchName, int activeBatchCount) =>
        new(
            r.Id,
            r.TenantId,
            r.BranchId,
            branchName,
            r.RoomNumber,
            r.Capacity,
            r.Floor,
            r.IsActive,
            r.CreatedAt,
            activeBatchCount,
            r.SpeakerIp,
            r.SpeakerPort,
            string.IsNullOrWhiteSpace(r.SpeakerProtocol) ? "GenericHttp" : r.SpeakerProtocol,
            r.SpeakerEndpointTemplate
        );

    private static string NormalizeSpeakerProtocol(string? protocol)
    {
        if (string.IsNullOrWhiteSpace(protocol)) return "GenericHttp";
        return protocol.Trim();
    }

    private static SpeakerProtocolPreset? GetPresetForProtocol(string? protocol) =>
        SupportedSpeakerPresets.FirstOrDefault(p =>
            string.Equals(p.Protocol, protocol?.Trim(), StringComparison.OrdinalIgnoreCase));
}
