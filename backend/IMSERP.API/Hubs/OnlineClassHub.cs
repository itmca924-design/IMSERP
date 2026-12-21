using System.Collections.Concurrent;
using System.Security.Claims;
using IMSERP.API.Services;
using IMSERP.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Hubs;

public sealed record OnlineRoomParticipant(
    string ConnectionId,
    string SessionId,
    string UserId,
    string FullName,
    string UserRole,
    bool IsHost,
    bool HandRaised,
    bool CanSpeak,
    bool IsMicOn,
    bool IsCamOn,
    bool IsScreenSharing,
    DateTime JoinedAtUtc
);

[Authorize]
public class OnlineClassHub : Hub
{
    private const string OnlineClassesMenuRoute = "/online-classes";
    private readonly IIMSERPDbContext _db;
    private readonly IMenuPermissionService _menuPermissions;

    // RoomId (lowercase SessionId string) -> (ConnectionId -> Participant state)
    private static readonly ConcurrentDictionary<string, ConcurrentDictionary<string, OnlineRoomParticipant>> Rooms =
        new(StringComparer.OrdinalIgnoreCase);

    // Track ConnectionId -> RoomId for clean OnDisconnectedAsync cleanup
    private static readonly ConcurrentDictionary<string, string> ConnectionRooms =
        new(StringComparer.OrdinalIgnoreCase);

    public OnlineClassHub(IIMSERPDbContext db, IMenuPermissionService menuPermissions)
    {
        _db = db;
        _menuPermissions = menuPermissions;
    }

    public async Task<object?> JoinRoom(string sessionId)
    {
        if (!Guid.TryParse(sessionId, out var sessionGuid))
        {
            throw new HubException("Invalid live classroom session.");
        }

        var userIdStr = Context.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? string.Empty;
        var tenantIdStr = Context.User?.FindFirst("tenantId")?.Value ?? string.Empty;
        var branchIdStr = Context.User?.FindFirst("branchId")?.Value;
        var fullName = Context.User?.FindFirst("fullName")?.Value
            ?? Context.User?.FindFirst(ClaimTypes.Name)?.Value
            ?? "Participant";
        var role = Context.User?.FindFirst(ClaimTypes.Role)?.Value ?? "Student";

        if (!Guid.TryParse(userIdStr, out var userId) || !Guid.TryParse(tenantIdStr, out var tenantId))
        {
            throw new HubException("Invalid user session.");
        }

        var session = await _db.OnlineClassSessions.IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == sessionGuid && s.TenantId == tenantId);

        if (session == null)
        {
            throw new HubException("Live class session was not found.");
        }

        if (Guid.TryParse(branchIdStr, out var activeBranchId) &&
            session.BranchId.HasValue &&
            session.BranchId.Value != activeBranchId)
        {
            throw new HubException("This live class belongs to another campus branch.");
        }

        bool isStudentOrParent = role.Equals("Student", StringComparison.OrdinalIgnoreCase) ||
                                   role.Equals("Parent", StringComparison.OrdinalIgnoreCase);
        bool isHost = !isStudentOrParent &&
                      (await _menuPermissions.HasPermissionAsync(OnlineClassesMenuRoute, MenuPermissionOperation.Edit, Context.ConnectionAborted) ||
                       await _menuPermissions.HasPermissionAsync(OnlineClassesMenuRoute, MenuPermissionOperation.Create, Context.ConnectionAborted));

        if (!isHost && (session.ClassId.HasValue || session.BatchId.HasValue))
        {
            // Verify Student or any linked child of a Parent belongs to this Class/Section/Batch when scoped
            var students = await _db.Students.IgnoreQueryFilters()
                .AsNoTracking()
                .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive && (s.UserId == userId || s.ParentUserId == userId))
                .ToListAsync();

            if (students.Count > 0)
            {
                bool anyMatch = students.Any(student =>
                {
                    bool batchOk = !session.BatchId.HasValue || student.BatchId == session.BatchId;
                    bool classOk = !session.ClassId.HasValue || (student.ClassId == session.ClassId && (!session.SectionId.HasValue || !student.SectionId.HasValue || student.SectionId == session.SectionId));
                    return batchOk && classOk;
                });
                if (!anyMatch)
                {
                    throw new HubException("You are not enrolled in this class or batch.");
                }
            }
        }

        var roomKey = sessionGuid.ToString();
        var groupName = $"online_room_{roomKey}";
        await Groups.AddToGroupAsync(Context.ConnectionId, groupName);

        var participant = new OnlineRoomParticipant(
            ConnectionId: Context.ConnectionId,
            SessionId: roomKey,
            UserId: userIdStr,
            FullName: fullName,
            UserRole: role,
            IsHost: isHost,
            HandRaised: false,
            CanSpeak: isHost || session.AllowStudentMic,
            IsMicOn: isHost,
            IsCamOn: isHost,
            IsScreenSharing: false,
            JoinedAtUtc: DateTime.UtcNow
        );

        var roomDict = Rooms.GetOrAdd(roomKey, _ => new ConcurrentDictionary<string, OnlineRoomParticipant>(StringComparer.OrdinalIgnoreCase));
        roomDict[Context.ConnectionId] = participant;
        ConnectionRooms[Context.ConnectionId] = roomKey;

        await Clients.OthersInGroup(groupName).SendAsync("ParticipantJoined", participant);

        var recentDbMessages = await _db.OnlineClassChatMessages
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(m => m.TenantId == tenantId && m.SessionId == sessionGuid)
            .OrderByDescending(m => m.SentAtUtc)
            .Take(100)
            .OrderBy(m => m.SentAtUtc)
            .Select(m => new
            {
                id = m.Id.ToString(),
                sessionId = roomKey,
                senderConnectionId = string.Empty,
                senderName = m.SenderName,
                senderRole = m.SenderRole,
                isHost = m.IsHost,
                message = m.Message,
                attachmentUrl = m.AttachmentUrl,
                attachmentFileName = m.AttachmentFileName,
                fileSizeBytes = m.FileSizeBytes,
                messageType = m.MessageType,
                sentAtUtc = m.SentAtUtc
            })
            .ToListAsync();

        return new
        {
            self = participant,
            participants = roomDict.Values.OrderByDescending(p => p.IsHost).ThenBy(p => p.JoinedAtUtc).ToList(),
            chatHistory = recentDbMessages,
            status = session.Status
        };
    }

    public async Task LeaveRoom(string sessionId)
    {
        await RemoveFromRoomAsync(sessionId, Context.ConnectionId);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (ConnectionRooms.TryRemove(Context.ConnectionId, out var roomKey))
        {
            await RemoveFromRoomAsync(roomKey, Context.ConnectionId);
        }
        await base.OnDisconnectedAsync(exception);
    }

    public async Task SendOffer(string sessionId, string targetConnectionId, string sdpJson)
    {
        if (!IsConnectionInRoom(sessionId, Context.ConnectionId) || !IsConnectionInRoom(sessionId, targetConnectionId))
            return;

        await Clients.Client(targetConnectionId).SendAsync("ReceiveOffer", new
        {
            fromConnectionId = Context.ConnectionId,
            sdpJson
        });
    }

    public async Task SendAnswer(string sessionId, string targetConnectionId, string sdpJson)
    {
        if (!IsConnectionInRoom(sessionId, Context.ConnectionId) || !IsConnectionInRoom(sessionId, targetConnectionId))
            return;

        await Clients.Client(targetConnectionId).SendAsync("ReceiveAnswer", new
        {
            fromConnectionId = Context.ConnectionId,
            sdpJson
        });
    }

    public async Task SendIceCandidate(string sessionId, string targetConnectionId, string candidateJson)
    {
        if (!IsConnectionInRoom(sessionId, Context.ConnectionId) || !IsConnectionInRoom(sessionId, targetConnectionId))
            return;

        await Clients.Client(targetConnectionId).SendAsync("ReceiveIceCandidate", new
        {
            fromConnectionId = Context.ConnectionId,
            candidateJson
        });
    }

    public async Task RaiseHand(string sessionId, bool raised)
    {
        var roomKey = NormalizeRoomKey(sessionId);
        if (!Rooms.TryGetValue(roomKey, out var roomDict) || !roomDict.TryGetValue(Context.ConnectionId, out var existing))
            return;

        var updated = existing with { HandRaised = raised };
        roomDict[Context.ConnectionId] = updated;
        await Clients.Group($"online_room_{roomKey}").SendAsync("HandRaisedChanged", updated);
    }

    public async Task UpdateMediaState(string sessionId, bool isMicOn, bool isCamOn, bool isScreenSharing)
    {
        var roomKey = NormalizeRoomKey(sessionId);
        if (!Rooms.TryGetValue(roomKey, out var roomDict) || !roomDict.TryGetValue(Context.ConnectionId, out var existing))
            return;

        bool effectiveMic = existing.CanSpeak && isMicOn;
        var updated = existing with
        {
            IsMicOn = effectiveMic,
            IsCamOn = isCamOn,
            IsScreenSharing = existing.IsHost && isScreenSharing
        };
        roomDict[Context.ConnectionId] = updated;
        await Clients.Group($"online_room_{roomKey}").SendAsync("ParticipantMediaUpdated", updated);
    }

    public async Task AllowStudentSpeak(string sessionId, string targetConnectionId, bool allow)
    {
        var roomKey = NormalizeRoomKey(sessionId);
        if (!await IsCallerHostInRoomAsync(roomKey))
            throw new HubException("Only authorized host/teacher can manage student microphone permissions.");

        if (!Rooms.TryGetValue(roomKey, out var roomDict) || !roomDict.TryGetValue(targetConnectionId, out var target))
            return;

        var updated = target with
        {
            CanSpeak = allow,
            IsMicOn = allow ? target.IsMicOn : false,
            HandRaised = allow ? false : target.HandRaised
        };
        roomDict[targetConnectionId] = updated;
        await Clients.Group($"online_room_{roomKey}").SendAsync("StudentSpeakPermissionChanged", updated);
    }

    public async Task MuteAllStudents(string sessionId)
    {
        var roomKey = NormalizeRoomKey(sessionId);
        if (!await IsCallerHostInRoomAsync(roomKey))
            throw new HubException("Only authorized host/teacher can mute all students.");

        if (!Rooms.TryGetValue(roomKey, out var roomDict)) return;

        foreach (var kv in roomDict.ToArray())
        {
            if (!kv.Value.IsHost)
            {
                roomDict[kv.Key] = kv.Value with { CanSpeak = false, IsMicOn = false };
            }
        }
        await Clients.Group($"online_room_{roomKey}").SendAsync("AllStudentsMuted", new { sessionId = roomKey });
    }

    public async Task UnmuteAllStudents(string sessionId)
    {
        var roomKey = NormalizeRoomKey(sessionId);
        if (!await IsCallerHostInRoomAsync(roomKey))
            throw new HubException("Only authorized host/teacher can unmute all students.");

        if (!Rooms.TryGetValue(roomKey, out var roomDict)) return;

        foreach (var kv in roomDict.ToArray())
        {
            if (!kv.Value.IsHost)
            {
                roomDict[kv.Key] = kv.Value with { CanSpeak = true };
            }
        }
        await Clients.Group($"online_room_{roomKey}").SendAsync("AllStudentsUnmuted", new { sessionId = roomKey });
    }

    public async Task SendClassChat(
        string sessionId,
        string? message,
        string? attachmentUrl = null,
        string? attachmentFileName = null,
        long? fileSizeBytes = null,
        string? messageType = null)
    {
        var hasText = !string.IsNullOrWhiteSpace(message);
        var hasAttachment = !string.IsNullOrWhiteSpace(attachmentUrl);
        if (!hasText && !hasAttachment) return;

        var roomKey = NormalizeRoomKey(sessionId);
        if (!Rooms.TryGetValue(roomKey, out var roomDict) || !roomDict.TryGetValue(Context.ConnectionId, out var sender))
        {
            // Self-heal if caller's connection reconnected or was created without calling JoinRoom yet
            await JoinRoom(sessionId);
            if (!Rooms.TryGetValue(roomKey, out roomDict) || !roomDict.TryGetValue(Context.ConnectionId, out sender))
            {
                throw new HubException("Unable to deliver message because you are not connected to this classroom.");
            }
        }

        var cleanMsg = (message ?? string.Empty).Trim();
        if (cleanMsg.Length > 600) cleanMsg = cleanMsg[..600];

        Guid.TryParse(sender.UserId, out var senderUserGuid);
        var sessionMeta = Guid.TryParse(roomKey, out var sessionGuid)
            ? await _db.OnlineClassSessions.IgnoreQueryFilters().AsNoTracking()
                .Where(s => s.Id == sessionGuid)
                .Select(s => new { s.TenantId, s.BranchId })
                .FirstOrDefaultAsync()
            : null;

        Guid.TryParse(Context.User?.FindFirst("tenantId")?.Value, out var claimTenantId);
        Guid? claimBranchId = Guid.TryParse(Context.User?.FindFirst("branchId")?.Value, out var cb) ? cb : null;

        var msgEntity = new IMSERP.Domain.Entities.OnlineClassChatMessage
        {
            Id = Guid.NewGuid(),
            TenantId = sessionMeta?.TenantId ?? claimTenantId,
            BranchId = sessionMeta?.BranchId ?? claimBranchId,
            SessionId = sessionGuid,
            SenderUserId = senderUserGuid,
            SenderName = sender.FullName,
            SenderRole = sender.UserRole,
            IsHost = sender.IsHost,
            Message = cleanMsg,
            AttachmentUrl = hasAttachment ? attachmentUrl!.Trim() : null,
            AttachmentFileName = hasAttachment ? (attachmentFileName ?? "Attachment").Trim() : null,
            FileSizeBytes = hasAttachment ? fileSizeBytes : null,
            MessageType = hasAttachment ? (messageType ?? "File") : "Text",
            SentAtUtc = DateTime.UtcNow
        };

        if (msgEntity.TenantId != Guid.Empty && msgEntity.SessionId != Guid.Empty)
        {
            _db.OnlineClassChatMessages.Add(msgEntity);
            await _db.SaveChangesAsync();
        }

        var payload = new
        {
            id = msgEntity.Id.ToString(),
            sessionId = roomKey,
            senderConnectionId = Context.ConnectionId,
            senderName = msgEntity.SenderName,
            senderRole = msgEntity.SenderRole,
            isHost = msgEntity.IsHost,
            message = msgEntity.Message,
            attachmentUrl = msgEntity.AttachmentUrl,
            attachmentFileName = msgEntity.AttachmentFileName,
            fileSizeBytes = msgEntity.FileSizeBytes,
            messageType = msgEntity.MessageType,
            sentAtUtc = msgEntity.SentAtUtc
        };

        await Clients.Group($"online_room_{roomKey}").SendAsync("ReceiveClassChat", payload);
    }

    private async Task RemoveFromRoomAsync(string roomKey, string connectionId)
    {
        ConnectionRooms.TryRemove(connectionId, out _);
        if (Rooms.TryGetValue(roomKey, out var roomDict) && roomDict.TryRemove(connectionId, out var removed))
        {
            await Groups.RemoveFromGroupAsync(connectionId, $"online_room_{roomKey}");
            await Clients.Group($"online_room_{roomKey}").SendAsync("ParticipantLeft", new
            {
                connectionId,
                userId = removed.UserId,
                fullName = removed.FullName
            });
            if (roomDict.IsEmpty)
            {
                Rooms.TryRemove(roomKey, out _);
            }
        }
    }

    private static string NormalizeRoomKey(string sessionId) =>
        Guid.TryParse(sessionId, out var g) ? g.ToString() : (sessionId ?? string.Empty).Trim().ToLowerInvariant();

    private static bool IsConnectionInRoom(string sessionId, string connectionId) =>
        Rooms.TryGetValue(NormalizeRoomKey(sessionId), out var roomDict) && roomDict.ContainsKey(connectionId);

    private async Task<bool> IsCallerHostInRoomAsync(string sessionId)
    {
        if (Rooms.TryGetValue(sessionId, out var roomDict) &&
            roomDict.TryGetValue(Context.ConnectionId, out var caller))
        {
            return caller.IsHost;
        }
        return await _menuPermissions.HasPermissionAsync(OnlineClassesMenuRoute, MenuPermissionOperation.Edit, Context.ConnectionAborted);
    }
}
