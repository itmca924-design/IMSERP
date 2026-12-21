namespace IMSERP.Domain.Common;

/// <summary>
/// Centralized per-tenant / per-stream Weekly Off evaluation helper.
/// Ensures zero hardcoded Sunday assumptions across attendance, leaves, payroll, and alerts.
/// </summary>
public static class WeeklyOffHelper
{
    public static bool IsWeeklyOff(DateTime date, string? pattern)
    {
        var normalized = (pattern ?? "SundayOnly").Trim();
        if (string.IsNullOrEmpty(normalized))
            normalized = "SundayOnly";

        if (normalized.Equals("NoWeeklyOff", StringComparison.OrdinalIgnoreCase) ||
            normalized.Equals("AllWorking", StringComparison.OrdinalIgnoreCase) ||
            normalized.Equals("None", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (normalized.Equals("SundayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Sunday;

        if (normalized.Equals("MondayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Monday;

        if (normalized.Equals("TuesdayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Tuesday;

        if (normalized.Equals("WednesdayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Wednesday;

        if (normalized.Equals("ThursdayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Thursday;

        if (normalized.Equals("FridayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Friday;

        if (normalized.Equals("SaturdayOnly", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek == DayOfWeek.Saturday;

        if (normalized.Equals("SaturdaySunday", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday;

        if (normalized.Equals("SundayFriday", StringComparison.OrdinalIgnoreCase))
            return date.DayOfWeek is DayOfWeek.Sunday or DayOfWeek.Friday;

        if (normalized.Equals("SecondFourthSaturday", StringComparison.OrdinalIgnoreCase))
        {
            if (date.DayOfWeek == DayOfWeek.Sunday) return true;
            if (date.DayOfWeek == DayOfWeek.Saturday)
            {
                int weekIndex = ((date.Day - 1) / 7) + 1;
                return weekIndex == 2 || weekIndex == 4;
            }
            return false;
        }

        if (normalized.StartsWith("Custom:", StringComparison.OrdinalIgnoreCase))
        {
            var dayCode = date.DayOfWeek.ToString()[..3];
            var parts = normalized["Custom:".Length..]
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            return parts.Any(p => p.StartsWith(dayCode, StringComparison.OrdinalIgnoreCase));
        }

        return date.DayOfWeek == DayOfWeek.Sunday;
    }

    public static string GetWeeklyOffLabel(string? pattern) =>
        (pattern ?? "SundayOnly").Trim() switch
        {
            "MondayOnly" => "Monday Off (Tue - Sun Working)",
            "TuesdayOnly" => "Tuesday Off (Wed - Mon Working)",
            "WednesdayOnly" => "Wednesday Off (Thu - Tue Working)",
            "ThursdayOnly" => "Thursday Off (Fri - Wed Working)",
            "FridayOnly" => "Friday Off (Sat - Thu Working)",
            "SaturdayOnly" => "Saturday Off (Sun - Fri Working)",
            "SaturdaySunday" => "Saturday & Sunday Off (Mon - Fri)",
            "SecondFourthSaturday" => "2nd & 4th Saturday + Sunday Off",
            "NoWeeklyOff" => "No Weekly Off (All 7 Days Working)",
            _ => "Sunday Off (Mon - Sat Working)"
        };

    /// <summary>
    /// Returns ordered academic working day names (e.g. Tuesday..Sunday for MondayOnly,
    /// Monday..Saturday for SundayOnly) using a 1st-week Monday-to-Sunday baseline so
    /// 2nd/4th Saturday schedules still include Saturday as a scheduled class day.
    /// </summary>
    public static List<string> GetWorkingDaysOfWeek(string? pattern)
    {
        var monFirstWeek = new DateTime(2026, 11, 30); // Monday
        var result = new List<string>(7);
        for (int i = 0; i < 7; i++)
        {
            var dt = monFirstWeek.AddDays(i);
            if (!IsWeeklyOff(dt, pattern))
            {
                result.Add(dt.DayOfWeek.ToString());
            }
        }
        if (result.Count == 0)
        {
            for (int i = 0; i < 7; i++)
                result.Add(monFirstWeek.AddDays(i).DayOfWeek.ToString());
        }
        return result;
    }

    public static string GetWorkingShortRangeLabel(string? pattern)
    {
        var days = GetWorkingDaysOfWeek(pattern);
        if (days.Count == 7) return "Mon-Sun";
        if (days.Count == 0) return "Mon-Sat";
        if (days.Count == 1) return days[0][..3];
        return $"{days[0][..3]}-{days[^1][..3]}";
    }
}
