using System.Text.Json;
using IMSERP.Domain.Entities;

namespace IMSERP.API.Helpers;

public sealed record GradeBandConfig(string Grade, decimal MinPct, string Label);

/// <summary>
/// Centralized helper for dynamic ExamSettings rules (Grade scales, Monthly Performance weights,
/// IST calendar resolution, and Coaching/School exam-type filtering). Zero hardcoded per-tenant overrides.
/// </summary>
public static class AcademicRuleHelper
{
    private static readonly string[] CoachingExamTypeKeywords =
        ["dpp", "mock", "jee", "neet", "minor", "cumulative", "coaching"];

    public static DateTime GetIstToday()
    {
        try
        {
            var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        }
        catch
        {
            return DateTime.UtcNow.AddMinutes(330).Date;
        }
    }

    public static bool IsCoachingOnlyExamType(string? examType)
    {
        if (string.IsNullOrWhiteSpace(examType)) return false;
        var lower = examType.Trim().ToLowerInvariant();
        return CoachingExamTypeKeywords.Any(k => lower.Contains(k));
    }

    public static List<GradeBandConfig> GetEffectiveGradeScale(string? gradeScaleJson, decimal passingPct = 33m)
    {
        var safePass = passingPct > 0m && passingPct <= 100m ? passingPct : 33m;
        if (!string.IsNullOrWhiteSpace(gradeScaleJson))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<List<GradeBandConfig>>(
                    gradeScaleJson,
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                if (parsed != null && parsed.Count > 0)
                {
                    return parsed
                        .Where(x => !string.IsNullOrWhiteSpace(x.Grade))
                        .OrderByDescending(x => x.MinPct)
                        .ToList();
                }
            }
            catch
            {
                // Fall back cleanly if legacy malformed JSON exists
            }
        }

        return
        [
            new GradeBandConfig("A+", 90m, "Outstanding"),
            new GradeBandConfig("A", 80m, "Very Good"),
            new GradeBandConfig("B+", 70m, "Good"),
            new GradeBandConfig("B", 60m, "Above Average"),
            new GradeBandConfig("C", 50m, "Average"),
            new GradeBandConfig("D", safePass, "Pass")
        ];
    }

    public static string ResolveGrade(decimal pct, string? gradeScaleJson, decimal passingPct = 33m, string failGrade = "F")
    {
        var bands = GetEffectiveGradeScale(gradeScaleJson, passingPct);
        foreach (var band in bands)
        {
            if (pct >= band.MinPct) return band.Grade.Trim();
        }
        return failGrade;
    }

    public static (decimal TestW, decimal AttW, decimal HwW, decimal BehW, string ZeroDataPolicy) ResolveMonthlyWeights(ExamSetting? setting)
    {
        if (setting == null)
            return (40m, 25m, 20m, 15m, "ExcludeAndNormalize");

        decimal tw = setting.MonthlyTestWeightPercent >= 0m ? setting.MonthlyTestWeightPercent : 40m;
        decimal aw = setting.MonthlyAttendanceWeightPercent >= 0m ? setting.MonthlyAttendanceWeightPercent : 25m;
        decimal hw = setting.MonthlyHomeworkWeightPercent >= 0m ? setting.MonthlyHomeworkWeightPercent : 20m;
        decimal bw = setting.MonthlyBehaviourWeightPercent >= 0m ? setting.MonthlyBehaviourWeightPercent : 15m;

        if (tw + aw + hw + bw <= 0m)
        {
            tw = 40m; aw = 25m; hw = 20m; bw = 15m;
        }

        var policy = string.Equals(setting.MonthlyZeroDataPolicy, "ZeroForMissing", StringComparison.OrdinalIgnoreCase)
            ? "ZeroForMissing"
            : "ExcludeAndNormalize";

        return (tw, aw, hw, bw, policy);
    }
}
