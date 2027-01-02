using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;

namespace IMSERP.API.Helpers;

public sealed record GoogleCalendarExternalEvent(
    string Id,
    string StartDateIst,
    string Title,
    string? Description,
    string? Location,
    string? TimeLabel
);

/// <summary>Shared Google Calendar v3 OAuth token & event helpers reused across Finance and Executive Calendar controllers.</summary>
public static class GoogleCalendarApiHelper
{
    public static string BuildDeterministicEventId(string rawKey)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(rawKey));
        return "imserp" + Convert.ToHexString(hash).ToLowerInvariant()[..32];
    }

    public static async Task<string?> EnsureValidAccessTokenAsync(
        AutomationSettings settings,
        IIMSERPDbContext db,
        HttpClient client)
    {
        if (!string.IsNullOrWhiteSpace(settings.GoogleCalendarAccessToken) &&
            settings.GoogleCalendarTokenExpiryUtc.HasValue &&
            settings.GoogleCalendarTokenExpiryUtc.Value > DateTime.UtcNow.AddMinutes(2))
        {
            return settings.GoogleCalendarAccessToken;
        }

        if (string.IsNullOrWhiteSpace(settings.GoogleCalendarRefreshToken) ||
            string.IsNullOrWhiteSpace(settings.GoogleCalendarClientId) ||
            string.IsNullOrWhiteSpace(settings.GoogleCalendarClientSecret))
        {
            return null;
        }

        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = settings.GoogleCalendarClientId.Trim(),
            ["client_secret"] = settings.GoogleCalendarClientSecret.Trim(),
            ["refresh_token"] = settings.GoogleCalendarRefreshToken.Trim(),
            ["grant_type"] = "refresh_token"
        });

        using var res = await client.PostAsync("https://oauth2.googleapis.com/token", form);
        if (!res.IsSuccessStatusCode) return null;

        var body = await res.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(body);
        string? newToken = doc.RootElement.TryGetProperty("access_token", out var atEl) ? atEl.GetString() : null;
        int expiresIn = doc.RootElement.TryGetProperty("expires_in", out var exEl) ? exEl.GetInt32() : 3600;
        if (string.IsNullOrWhiteSpace(newToken)) return null;

        settings.GoogleCalendarAccessToken = newToken;
        settings.GoogleCalendarTokenExpiryUtc = DateTime.UtcNow.AddSeconds(Math.Max(60, expiresIn - 60));
        settings.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return newToken;
    }

    public static async Task<bool> UpsertAllDayEventAsync(
        HttpClient client,
        string accessToken,
        string calendarId,
        string deterministicEventId,
        DateTime startDate,
        DateTime? endDateInclusive,
        string summary,
        string description,
        string? location = null)
    {
        var endExclusive = (endDateInclusive.HasValue && endDateInclusive.Value.Date >= startDate.Date
            ? endDateInclusive.Value.Date
            : startDate.Date).AddDays(1);

        var payloadObj = new
        {
            id = deterministicEventId,
            summary,
            description,
            location = string.IsNullOrWhiteSpace(location) ? null : location,
            start = new { date = startDate.Date.ToString("yyyy-MM-dd") },
            end = new { date = endExclusive.ToString("yyyy-MM-dd") }
        };
        string json = JsonSerializer.Serialize(payloadObj);
        string calEsc = Uri.EscapeDataString(string.IsNullOrWhiteSpace(calendarId) ? "primary" : calendarId.Trim());
        string putUrl = $"https://www.googleapis.com/calendar/v3/calendars/{calEsc}/events/{deterministicEventId}";

        using var putReq = new HttpRequestMessage(HttpMethod.Put, putUrl);
        putReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        putReq.Content = new StringContent(json, Encoding.UTF8, "application/json");
        using var putRes = await client.SendAsync(putReq);
        if (putRes.IsSuccessStatusCode) return true;

        if (putRes.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            string postUrl = $"https://www.googleapis.com/calendar/v3/calendars/{calEsc}/events";
            using var postReq = new HttpRequestMessage(HttpMethod.Post, postUrl);
            postReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            postReq.Content = new StringContent(json, Encoding.UTF8, "application/json");
            using var postRes = await client.SendAsync(postReq);
            return postRes.IsSuccessStatusCode;
        }

        return false;
    }

    public static async Task<List<GoogleCalendarExternalEvent>> ListMonthEventsAsync(
        HttpClient client,
        string accessToken,
        string calendarId,
        DateTime monthStartIst,
        DateTime monthEndIst)
    {
        var results = new List<GoogleCalendarExternalEvent>();
        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(4));
            string calEsc = Uri.EscapeDataString(string.IsNullOrWhiteSpace(calendarId) ? "primary" : calendarId.Trim());
            string timeMin = TimeZoneInfo.ConvertTimeToUtc(monthStartIst.Date, IstTimeZoneHelper.Zone).ToString("yyyy-MM-ddTHH:mm:ssZ");
            string timeMax = TimeZoneInfo.ConvertTimeToUtc(monthEndIst.Date.AddDays(1).AddSeconds(-1), IstTimeZoneHelper.Zone).ToString("yyyy-MM-ddTHH:mm:ssZ");
            string url = $"https://www.googleapis.com/calendar/v3/calendars/{calEsc}/events"
                + $"?timeMin={Uri.EscapeDataString(timeMin)}"
                + $"&timeMax={Uri.EscapeDataString(timeMax)}"
                + "&singleEvents=true&orderBy=startTime&maxResults=80";

            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            using var res = await client.SendAsync(req, cts.Token);
            if (!res.IsSuccessStatusCode) return results;

            var json = await res.Content.ReadAsStringAsync(cts.Token);
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("items", out var itemsEl) || itemsEl.ValueKind != JsonValueKind.Array)
                return results;

            foreach (var ev in itemsEl.EnumerateArray())
            {
                string id = ev.TryGetProperty("id", out var idEl) ? (idEl.GetString() ?? "") : "";
                string summary = ev.TryGetProperty("summary", out var sumEl) ? (sumEl.GetString() ?? "Google Event") : "Google Event";
                string? desc = ev.TryGetProperty("description", out var descEl) ? descEl.GetString() : null;
                string? loc = ev.TryGetProperty("location", out var locEl) ? locEl.GetString() : null;

                if (!ev.TryGetProperty("start", out var startEl)) continue;

                string? dateStr = startEl.TryGetProperty("date", out var dEl) ? dEl.GetString() : null;
                string? timeLabel = null;
                if (string.IsNullOrWhiteSpace(dateStr) && startEl.TryGetProperty("dateTime", out var dtEl))
                {
                    if (DateTimeOffset.TryParse(dtEl.GetString(), out var dto))
                    {
                        var ist = IstTimeZoneHelper.UtcToIst(dto.UtcDateTime);
                        dateStr = ist.ToString("yyyy-MM-dd");
                        timeLabel = ist.ToString("hh:mm tt") + " IST";
                    }
                }
                if (string.IsNullOrWhiteSpace(dateStr)) continue;

                results.Add(new GoogleCalendarExternalEvent(id, dateStr!, summary, desc, loc, timeLabel ?? "All Day"));
            }
        }
        catch
        {
            // Non-blocking: live Google Calendar pull must never break the local ERP dashboard calendar.
        }
        return results;
    }
}
