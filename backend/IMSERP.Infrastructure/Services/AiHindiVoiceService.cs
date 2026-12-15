using System.Buffers.Binary;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.Net.WebSockets;
using System.Security;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using IMSERP.Application.Interfaces;
using Microsoft.Extensions.Logging;

namespace IMSERP.Infrastructure.Services;

public class AiHindiVoiceService : IAiVoiceService
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<AiHindiVoiceService> _logger;

    private const string TrustedToken = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
    private const string EdgeWssBase = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=" + TrustedToken;
    private const string EdgeOrigin = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";
    private const string EdgeUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";

    private static readonly uint[] MixFirstWord = [0xCF98B111, 0x87085B9F, 0x12CEB96D, 0x257E1D83];
    private static readonly uint[] MixSecondWord = [0xA27416F5, 0xD38396FF, 0x7C932B89, 0xBFA49F69];

    // Fast in-memory MP3 cache (20 min TTL) + in-flight deduplication for instant playback
    private static readonly ConcurrentDictionary<string, (byte[] Audio, DateTime ExpiresAt)> AudioCache = new();
    private static readonly ConcurrentDictionary<string, Task<byte[]>> InFlightSynthesis = new();
    private static DateTime _edgeTtsBlockedUntilUtc = DateTime.MinValue;

    private static string ResolveEdgeSsmlVoiceName(string voiceName)
    {
        if (string.IsNullOrWhiteSpace(voiceName))
            return "hi-IN-SwaraNeural";
        if (voiceName.Contains("Madhur", StringComparison.OrdinalIgnoreCase) ||
            voiceName.Equals("Male", StringComparison.OrdinalIgnoreCase))
            return "hi-IN-MadhurNeural";
        if (voiceName.Contains("Swara", StringComparison.OrdinalIgnoreCase) ||
            voiceName.Equals("Female", StringComparison.OrdinalIgnoreCase))
            return "hi-IN-SwaraNeural";
        return voiceName.Trim();
    }

    public AiHindiVoiceService(
        HttpClient httpClient,
        ILogger<AiHindiVoiceService> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<byte[]> GenerateDuesReminderVoiceAsync(
        string parentName,
        string studentName,
        string className,
        decimal dueAmount,
        string monthName,
        int dueDay,
        string instituteName,
        string voiceGender = "Female",
        string outputFormat = "audio-24khz-48kbitrate-mono-mp3",
        CancellationToken cancellationToken = default)
    {
        var script = BuildHindiScript(parentName, studentName, className, dueAmount, monthName, dueDay, instituteName);
        var voiceName = voiceGender?.Equals("Male", StringComparison.OrdinalIgnoreCase) == true
            ? "hi-IN-MadhurNeural"
            : "hi-IN-SwaraNeural";

        return await SynthesizeSpeechAsync(script, voiceName, outputFormat, cancellationToken);
    }

    public async Task<byte[]> GenerateDuesBreakdownVoiceAsync(
        string parentName,
        string studentName,
        string className,
        decimal previousDueAmount,
        decimal currentMonthDueAmount,
        string? previousPeriodLabel,
        string? currentPeriodLabel,
        DateTime dueDate,
        string instituteName,
        string voiceGender = "Female",
        string outputFormat = "audio-24khz-48kbitrate-mono-mp3",
        CancellationToken cancellationToken = default)
    {
        var script = BuildDuesBreakdownHindiScript(
            parentName,
            studentName,
            className,
            previousDueAmount,
            currentMonthDueAmount,
            previousPeriodLabel,
            currentPeriodLabel,
            dueDate,
            instituteName);
        var voiceName = voiceGender?.Equals("Male", StringComparison.OrdinalIgnoreCase) == true
            ? "hi-IN-MadhurNeural"
            : "hi-IN-SwaraNeural";

        return await SynthesizeSpeechAsync(script, voiceName, outputFormat, cancellationToken);
    }

    public string BuildDuesBreakdownHindiScript(
        string parentName,
        string studentName,
        string className,
        decimal previousDueAmount,
        decimal currentMonthDueAmount,
        string? previousPeriodLabel,
        string? currentPeriodLabel,
        DateTime dueDate,
        string instituteName)
    {
        var cleanParent = NormalizePersonNameForHindiSpeech(parentName, "अभिभावक");
        var cleanStudent = NormalizePersonNameForHindiSpeech(studentName, "आपके बच्चे");
        var cleanInst = PhoneticNormalize(instituteName);
        var cleanClass = FormatClassForHindiSpeech(className);
        var classPhrase = !string.IsNullOrWhiteSpace(cleanClass) ? $", {cleanClass}," : "";

        var prevRounded = Math.Max(0m, Math.Round(previousDueAmount));
        var currRounded = Math.Max(0m, Math.Round(currentMonthDueAmount));
        var totalRounded = prevRounded + currRounded;

        var prevHindi = FormatPeriodRangeToHindi(previousPeriodLabel);
        var currHindi = FormatPeriodRangeToHindi(currentPeriodLabel);
        if (string.IsNullOrWhiteSpace(currHindi))
        {
            var (m, y) = ParseHindiMonthAndYear(dueDate.ToString("MMMM yyyy"));
            currHindi = $"{m} {y}";
        }

        var (dueMonthHindi, dueYearStr) = ParseHindiMonthAndYear(dueDate.ToString("MMMM yyyy"));

        if (prevRounded > 0 && currRounded > 0)
        {
            var prevLabelPart = !string.IsNullOrWhiteSpace(prevHindi) ? $" ({prevHindi})" : "";
            return $"नमस्ते {cleanParent} जी! {cleanInst} से सादर अनुरोध है। आपके सुपुत्र या सुपुत्री {cleanStudent}{classPhrase} का पिछला बकाया{prevLabelPart} {prevRounded} रुपए, और वर्तमान माह ({currHindi}) की फीस {currRounded} रुपए है — इस प्रकार कुल देय बकाया राशि {totalRounded} रुपए देय है। कृपया समय पर फीस जमा कराकर सहयोग प्रदान करें। धन्यवाद!";
        }

        if (prevRounded > 0 && currRounded <= 0)
        {
            var prevLabelPart = !string.IsNullOrWhiteSpace(prevHindi) ? $" ({prevHindi})" : "";
            return $"नमस्ते {cleanParent} जी! {cleanInst} से सादर अनुरोध है। आपके सुपुत्र या सुपुत्री {cleanStudent}{classPhrase} का पिछला बकाया{prevLabelPart} {prevRounded} रुपए देय है, जबकि वर्तमान माह ({currHindi}) की फीस जमा हो चुकी है। कुल देय राशि {totalRounded} रुपए देय है। कृपया समय पर बकाया फीस जमा कराकर सहयोग प्रदान करें। धन्यवाद!";
        }

        return $"नमस्ते {cleanParent} जी! {cleanInst} से सादर अनुरोध है। आपके सुपुत्र या सुपुत्री {cleanStudent}{classPhrase} का पिछले महीनों का कोई बकाया नहीं है, और वर्तमान माह ({currHindi}) की फीस {currRounded} रुपए है — कुल देय राशि {totalRounded} रुपए देय है। फीस जमा करने की नियत तारीख {dueDate.Day} {dueMonthHindi} {dueYearStr} है। कृपया समय पर फीस जमा कराकर सहयोग प्रदान करें। धन्यवाद!";
    }

    public string BuildHindiScript(
        string parentName,
        string studentName,
        string className,
        decimal dueAmount,
        string monthName,
        int dueDay,
        string instituteName)
    {
        var cleanParent = NormalizePersonNameForHindiSpeech(parentName, "अभिभावक");
        var cleanStudent = NormalizePersonNameForHindiSpeech(studentName, "आपके बच्चे");
        var cleanInst = PhoneticNormalize(instituteName);
        var cleanClass = FormatClassForHindiSpeech(className);

        var (hindiMonth, yearStr) = ParseHindiMonthAndYear(monthName);

        var classPhrase = !string.IsNullOrWhiteSpace(cleanClass) ? $", {cleanClass}," : "";
        var amountRounded = Math.Max(0m, Math.Round(dueAmount));
        var amountText = amountRounded > 0 ? $"{amountRounded} रुपए" : "बकाया शुल्क";

        return $"नमस्ते {cleanParent} जी! {cleanInst} से सादर अनुरोध है। आपके सुपुत्र या सुपुत्री {cleanStudent}{classPhrase} की फीस {amountText} देय है। फीस जमा करने की नियत तारीख {dueDay} {hindiMonth} {yearStr} है। कृपया समय पर फीस जमा कराकर सहयोग प्रदान करें। धन्यवाद!";
    }

    public static string FormatPeriodRangeToHindi(string? rawPeriod)
    {
        if (string.IsNullOrWhiteSpace(rawPeriod)) return string.Empty;
        var clean = Regex.Replace(rawPeriod, @"\([^)]*\)", "").Trim();
        if (clean.Equals("Previous Months", StringComparison.OrdinalIgnoreCase))
            return "पिछले महीने";

        var rangeParts = clean.Split(new[] { '–', '—', '-' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (rangeParts.Length >= 2)
        {
            var leftTokens = rangeParts[0].Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var rightTokens = rangeParts[^1].Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var leftMonth = leftTokens.Length > 0 ? TranslateMonthToHindi(leftTokens[0]) : "";
            var leftYear = leftTokens.Length > 1 ? leftTokens[1] : "";
            var rightMonth = rightTokens.Length > 0 ? TranslateMonthToHindi(rightTokens[0]) : "";
            var rightYear = rightTokens.Length > 1 ? rightTokens[1] : "";

            if (!string.IsNullOrWhiteSpace(leftMonth) && !string.IsNullOrWhiteSpace(rightMonth))
            {
                var leftStr = !string.IsNullOrWhiteSpace(leftYear) ? $"{leftMonth} {leftYear}" : leftMonth;
                var rightStr = !string.IsNullOrWhiteSpace(rightYear) ? $"{rightMonth} {rightYear}" : rightMonth;
                return $"{leftStr} से {rightStr}";
            }
        }

        var (m, y) = ParseHindiMonthAndYear(clean);
        return !string.IsNullOrWhiteSpace(y) ? $"{m} {y}" : m;
    }

    private static string TranslateMonthToHindi(string? monthToken)
    {
        if (string.IsNullOrWhiteSpace(monthToken)) return string.Empty;
        return monthToken.Trim().ToLowerInvariant() switch
        {
            "january" or "jan" => "जनवरी",
            "february" or "feb" => "फ़रवरी",
            "march" or "mar" => "मार्च",
            "april" or "apr" => "अप्रैल",
            "may" => "मई",
            "june" or "jun" => "जून",
            "july" or "jul" => "जुलाई",
            "august" or "aug" => "अगस्त",
            "september" or "sep" or "sept" => "सितंबर",
            "october" or "oct" => "अक्टूबर",
            "november" or "nov" => "नवंबर",
            "december" or "dec" => "दिसंबर",
            _ => monthToken.Trim()
        };
    }

    private static (string MonthHindi, string Year) ParseHindiMonthAndYear(string? rawMonth)
    {
        var currentYear = DateTime.UtcNow.AddHours(5.5).Year.ToString();
        if (string.IsNullOrWhiteSpace(rawMonth))
            return ("वर्तमान", currentYear);

        var text = Regex.Replace(rawMonth.Trim(), @"\([^)]*\)", "").Trim();
        var yearMatch = Regex.Match(text, @"\b(20\d{2})\b");
        var year = yearMatch.Success ? yearMatch.Groups[1].Value : currentYear;
        var monthPart = Regex.Replace(text, @"\b20\d{2}\b", "").Trim('-', '–', '—', ' ', ',');

        if (monthPart.Contains('–') || monthPart.Contains('-') || monthPart.Contains('—'))
        {
            var lastSeg = monthPart.Split(new[] { '–', '—', '-' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).LastOrDefault();
            var translated = TranslateMonthToHindi(lastSeg);
            return (!string.IsNullOrWhiteSpace(translated) ? translated : "वर्तमान", year);
        }

        var monthHindi = TranslateMonthToHindi(monthPart);
        return (!string.IsNullOrWhiteSpace(monthHindi) ? monthHindi : "वर्तमान", year);
    }

    private static readonly Dictionary<string, string> IndianNameHindiTokenMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["kumar"] = "कुमार",
        ["kumari"] = "कुमारी",
        ["singh"] = "सिंह",
        ["sharma"] = "शर्मा",
        ["verma"] = "वर्मा",
        ["gupta"] = "गुप्ता",
        ["yadav"] = "यादव",
        ["devi"] = "देवी",
        ["prasad"] = "प्रसाद",
        ["mishra"] = "मिश्रा",
        ["pandey"] = "पांडेय",
        ["tiwari"] = "तिवारी",
        ["jha"] = "झा",
        ["thakur"] = "ठाकुर",
        ["patel"] = "पटेल",
        ["chauhan"] = "चौहान",
        ["sinha"] = "सिन्हा",
        ["sahni"] = "सहनी",
        ["ranjan"] = "रंजन",
        ["paswan"] = "पासवान",
        ["mahto"] = "महतो",
        ["das"] = "दास",
        ["roy"] = "रॉय",
        ["ray"] = "राय",
        ["khan"] = "खान",
        ["alam"] = "आलम",
        ["ansari"] = "अंसारी",
        ["khatoon"] = "खातून",
        ["begum"] = "बेगम",
        ["shukla"] = "शुक्ला",
        ["srivastava"] = "श्रीवास्तव",
        ["choudhary"] = "चौधरी",
        ["chaudhary"] = "चौधरी",
        ["mandal"] = "मंडल",
        ["mahato"] = "महतो",
        ["ram"] = "राम",
        ["lal"] = "लाल",
        ["raj"] = "राज",
        ["rani"] = "रानी"
    };

    public static string NormalizePersonNameForHindiSpeech(string? rawName, string fallback)
    {
        if (string.IsNullOrWhiteSpace(rawName)) return fallback;

        var cleaned = Regex.Replace(rawName.Trim(), @"\([^)]*\)", " ");
        cleaned = cleaned.Replace("/", " ").Replace("_", " ").Replace(".", " ");
        cleaned = Regex.Replace(cleaned, @"\s+", " ").Trim();
        if (string.IsNullOrWhiteSpace(cleaned) || cleaned == "-") return fallback;

        var tokens = cleaned.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var mapped = new List<string>(tokens.Length);
        var textInfo = CultureInfo.InvariantCulture.TextInfo;

        foreach (var tok in tokens)
        {
            if (IndianNameHindiTokenMap.TryGetValue(tok, out var hiTok))
            {
                mapped.Add(hiTok);
            }
            else if (Regex.IsMatch(tok, @"^[A-Za-z]+$"))
            {
                // Convert ALL-CAPS names (e.g. AARUSHI -> Aarushi) so TTS speaks the full name instead of spelling letters
                mapped.Add(textInfo.ToTitleCase(tok.ToLowerInvariant()));
            }
            else
            {
                mapped.Add(tok);
            }
        }

        return string.Join(" ", mapped);
    }

    public static string PrepareScriptForHindiTts(string script)
    {
        if (string.IsNullOrWhiteSpace(script)) return string.Empty;

        var s = script.Trim();
        // Strip commas inside digits (e.g. 1,998 -> 1998) so numbers read cleanly as one full number
        s = Regex.Replace(s, @"(?<=\d),(?=\d)", "");
        // Replace slash between Hindi/English words (e.g. सुपुत्र/सुपुत्री -> सुपुत्र या सुपुत्री)
        s = Regex.Replace(s, @"\s*/\s*", " या ");
        // Replace currency symbol with clean spacing
        s = s.Replace("₹", " रुपए ");
        // Replace long dashes & brackets with natural pause commas so TTS never skips enclosed words
        s = s.Replace("—", ", ").Replace("(", ", ").Replace(")", ", ").Replace("[", ", ").Replace("]", ", ");
        // Normalize ALL-CAPS Roman name tokens that might appear in custom scripts
        s = Regex.Replace(s, @"\b([A-Z]{2,})\b", m =>
        {
            var word = m.Groups[1].Value;
            if (IndianNameHindiTokenMap.TryGetValue(word, out var hiWord)) return hiWord;
            if (word is "UPI" or "OTP" or "PDF" or "SMS") return word;
            return CultureInfo.InvariantCulture.TextInfo.ToTitleCase(word.ToLowerInvariant());
        });
        s = Regex.Replace(s, @"\s*,\s*,+", ", ");
        s = Regex.Replace(s, @"\s+", " ").Trim();
        return s;
    }

    public static string PhoneticNormalize(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "विद्यालय प्रशासन";

        var normalized = Regex.Replace(text.Trim(), @"\s+", " ");
        // Common education entity keywords to Hindi for natural TTS pronunciation across all tenants
        var replacements = new (string Pattern, string Hindi)[]
        {
            (@"\bJnandeep\b", "ज्ञानदीप"),
            (@"\bJnan\b", "ज्ञान"),
            (@"\bDrona\b", "द्रोणा"),
            (@"\bPrep\b", "प्रेप"),
            (@"\bPrimary\b", "प्राइमरी"),
            (@"\bSenior\b", "सीनियर"),
            (@"\bSecondary\b", "सेकेंडरी"),
            (@"\bHigh\b", "हाई"),
            (@"\bModel\b", "मॉडल"),
            (@"\bCentral\b", "सेंट्रल"),
            (@"\bModern\b", "मॉडर्न"),
            (@"\bNational\b", "नेशनल"),
            (@"\bConvent\b", "कॉन्वेंट"),
            (@"\bMission\b", "मिशन"),
            (@"\bMemorial\b", "मेमोरियल"),
            (@"\bGlobal\b", "ग्लोबल"),
            (@"\bFoundation\b", "फाउंडेशन"),
            (@"\bKids\b", "किड्स"),
            (@"\bPlay\b", "प्ले"),
            (@"\bClasses\b", "क्लासेस"),
            (@"\bTutorial\b", "ट्युटोरियल"),
            (@"\bEducation\b", "एजुकेशन"),
            (@"\bVidya\b", "विद्या"),
            (@"\bMandir\b", "मंदिर"),
            (@"\bNiketan\b", "निकेतन"),
            (@"\bGyan\b", "ज्ञान"),
            (@"\bJyoti\b", "ज्योति"),
            (@"\bSaraswati\b", "सरस्वती"),
            (@"\bBal\b", "बाल"),
            (@"\bCampus\b", "कैंपस"),
            (@"\bAcademy\b", "एकेडमी"),
            (@"\bSchool\b", "स्कूल"),
            (@"\bCoaching\b", "कोचिंग"),
            (@"\bInstitute\b", "इंस्टीट्यूट"),
            (@"\bCollege\b", "कॉलेज"),
            (@"\bPublic\b", "पब्लिक"),
            (@"\bInternational\b", "इंटरनेशनल")
        };

        foreach (var (pattern, hindi) in replacements)
        {
            normalized = Regex.Replace(normalized, pattern, hindi, RegexOptions.IgnoreCase);
        }

        normalized = Regex.Replace(normalized, @"\b([A-Z]{2,})\b",
            m => CultureInfo.InvariantCulture.TextInfo.ToTitleCase(m.Groups[1].Value.ToLowerInvariant()));

        return normalized;
    }

    private static readonly Dictionary<string, string> ClassOrdinalHindiMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["1"] = "फर्स्ट", ["1st"] = "फर्स्ट", ["first"] = "फर्स्ट", ["i"] = "फर्स्ट",
        ["2"] = "सेकंड", ["2nd"] = "सेकंड", ["second"] = "सेकंड", ["ii"] = "सेकंड",
        ["3"] = "थर्ड", ["3rd"] = "थर्ड", ["third"] = "थर्ड", ["iii"] = "थर्ड",
        ["4"] = "फोर्थ", ["4th"] = "फोर्थ", ["fourth"] = "फोर्थ", ["iv"] = "फोर्थ",
        ["5"] = "फिफ्थ", ["5th"] = "फिफ्थ", ["fifth"] = "फिफ्थ", ["v"] = "फिफ्थ",
        ["6"] = "सिक्स्थ", ["6th"] = "सिक्स्थ", ["sixth"] = "सिक्स्थ", ["vi"] = "सिक्स्थ",
        ["7"] = "सेवेंथ", ["7th"] = "सेवेंथ", ["seventh"] = "सेवेंथ", ["vii"] = "सेवेंथ",
        ["8"] = "एट्थ", ["8th"] = "एट्थ", ["eighth"] = "एट्थ", ["viii"] = "एट्थ",
        ["9"] = "नाइंथ", ["9th"] = "नाइंथ", ["ninth"] = "नाइंथ", ["ix"] = "नाइंथ",
        ["10"] = "टेंथ", ["10th"] = "टेंथ", ["tenth"] = "टेंथ", ["x"] = "टेंथ",
        ["11"] = "इलेवेंथ", ["11th"] = "इलेवेंथ", ["eleventh"] = "इलेवेंथ", ["xi"] = "इलेवेंथ",
        ["12"] = "ट्वेल्थ", ["12th"] = "ट्वेल्थ", ["twelfth"] = "ट्वेल्थ", ["xii"] = "ट्वेल्थ"
    };

    private static readonly Dictionary<string, string> EarlyClassHindiMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["playgroup"] = "प्ले ग्रुप",
        ["play group"] = "प्ले ग्रुप",
        ["pg"] = "प्ले ग्रुप",
        ["prenursery"] = "प्री-नर्सरी",
        ["pre-nursery"] = "प्री-नर्सरी",
        ["pre nursery"] = "प्री-नर्सरी",
        ["pnur"] = "प्री-नर्सरी",
        ["prenur"] = "प्री-नर्सरी",
        ["nursery"] = "नर्सरी",
        ["nur"] = "नर्सरी",
        ["lkg"] = "एल के जी",
        ["l.k.g"] = "एल के जी",
        ["l.k.g."] = "एल के जी",
        ["l k g"] = "एल के जी",
        ["ukg"] = "यू के जी",
        ["u.k.g"] = "यू के जी",
        ["u.k.g."] = "यू के जी",
        ["u k g"] = "यू के जी",
        ["prep"] = "प्रेप",
        ["kg"] = "के जी",
        ["k.g"] = "के जी"
    };

    private static string TranslateSectionLetterToHindi(string sec)
    {
        var s = sec.Trim().ToUpperInvariant();
        return s switch
        {
            "A" => "ए", "B" => "बी", "C" => "सी", "D" => "डी",
            "E" => "ई", "F" => "एफ", "G" => "जी", "H" => "एच",
            _ => s
        };
    }

    public static string FormatClassForHindiSpeech(string? className)
    {
        if (string.IsNullOrWhiteSpace(className)) return "";
        var raw = className.Trim();

        // Separate optional section suffix like "-A", "(Section A)", "- Section B"
        string sectionSuffix = "";
        var secParenMatch = Regex.Match(raw, @"\(\s*(?:Section\s*)?([A-Za-z])\s*\)$", RegexOptions.IgnoreCase);
        if (secParenMatch.Success)
        {
            sectionSuffix = $", सेक्शन {TranslateSectionLetterToHindi(secParenMatch.Groups[1].Value)}";
            raw = raw[..secParenMatch.Index].Trim();
        }
        else
        {
            var secDashMatch = Regex.Match(raw, @"\s*-\s*(?:Section\s*)?([A-Za-z])$", RegexOptions.IgnoreCase);
            if (secDashMatch.Success)
            {
                sectionSuffix = $", सेक्शन {TranslateSectionLetterToHindi(secDashMatch.Groups[1].Value)}";
                raw = raw[..secDashMatch.Index].Trim();
            }
        }

        var c = Regex.Replace(raw, @"^(?:Class|कक्षा)\s*", "", RegexOptions.IgnoreCase).Trim();
        if (string.IsNullOrWhiteSpace(c) ||
            c.Equals("General", StringComparison.OrdinalIgnoreCase) ||
            c.Equals("School", StringComparison.OrdinalIgnoreCase))
        {
            return "";
        }

        if (EarlyClassHindiMap.TryGetValue(c, out var earlyHindi))
        {
            return $"{earlyHindi}{sectionSuffix}";
        }

        if (ClassOrdinalHindiMap.TryGetValue(c, out var ordinalHindi))
        {
            return $"क्लास {ordinalHindi}{sectionSuffix}";
        }

        // Handle extra qualifiers like "11th (PCM)" or "12th Commerce"
        var numPrefixMatch = Regex.Match(c, @"^(1[0-2]|[1-9])(?:st|nd|rd|th)?\b(.*)$", RegexOptions.IgnoreCase);
        if (numPrefixMatch.Success && ClassOrdinalHindiMap.TryGetValue(numPrefixMatch.Groups[1].Value, out var leadOrd))
        {
            var rest = numPrefixMatch.Groups[2].Value.Trim();
            return string.IsNullOrWhiteSpace(rest)
                ? $"क्लास {leadOrd}{sectionSuffix}"
                : $"क्लास {leadOrd} {rest}{sectionSuffix}";
        }

        return $"क्लास {c}{sectionSuffix}";
    }

    public async Task<byte[]> SynthesizeSpeechAsync(
        string text,
        string voiceName = "hi-IN-SwaraNeural",
        string outputFormat = "audio-24khz-48kbitrate-mono-mp3",
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            throw new ArgumentException("Text cannot be empty for voice synthesis.", nameof(text));
        }

        var ssmlVoice = ResolveEdgeSsmlVoiceName(voiceName);
        var preparedText = PrepareScriptForHindiTts(text);
        var cacheKey = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"v4|{ssmlVoice}|{outputFormat}|{preparedText}")));

        if (AudioCache.TryGetValue(cacheKey, out var cached) && cached.ExpiresAt > DateTime.UtcNow)
        {
            return cached.Audio;
        }

        var synthesisTask = InFlightSynthesis.GetOrAdd(cacheKey, _ => SynthesizeCoreAsync(preparedText, ssmlVoice, outputFormat, CancellationToken.None));
        try
        {
            var result = await synthesisTask.WaitAsync(cancellationToken);
            if (result != null && result.Length > 0)
            {
                // Trim cache if it grows beyond 100 entries
                if (AudioCache.Count > 100)
                {
                    var now = DateTime.UtcNow;
                    foreach (var kv in AudioCache)
                    {
                        if (kv.Value.ExpiresAt <= now) AudioCache.TryRemove(kv.Key, out _);
                    }
                }
                AudioCache[cacheKey] = (result, DateTime.UtcNow.AddMinutes(20));
            }
            return result ?? Array.Empty<byte>();
        }
        finally
        {
            InFlightSynthesis.TryRemove(cacheKey, out _);
        }
    }

    private async Task<byte[]> SynthesizeCoreAsync(
        string text,
        string ssmlVoice,
        string outputFormat,
        CancellationToken cancellationToken)
    {
        bool isMale = ssmlVoice.Contains("Madhur", StringComparison.OrdinalIgnoreCase) ||
                      ssmlVoice.Equals("Male", StringComparison.OrdinalIgnoreCase);

        if (DateTime.UtcNow >= _edgeTtsBlockedUntilUtc)
        {
            // Primary: Edge Neural TTS v2 (hi-IN-MadhurNeural Male & hi-IN-SwaraNeural Female)
            try
            {
                _logger.LogInformation("🎙️ [AI Voice Engine] Synthesizing speech via Edge Neural TTS v2 for voice: {Voice}", ssmlVoice);
                var audioBytesV2 = await SynthesizeViaEdgeWebSocketAsync(text, ssmlVoice, outputFormat, useV2Token: true, cancellationToken);
                if (audioBytesV2 != null && audioBytesV2.Length > 0)
                {
                    _logger.LogInformation("✅ [AI Voice Engine] Speech synthesis completed (v2). Generated {Size} bytes for {Voice}.", audioBytesV2.Length, ssmlVoice);
                    return audioBytesV2;
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "⚠️ [AI Voice Engine] Edge Neural TTS v2 error for {Voice}. Retrying with v1 token...", ssmlVoice);
            }

            // Secondary: Edge Neural TTS v1 token
            try
            {
                var audioBytesV1 = await SynthesizeViaEdgeWebSocketAsync(text, ssmlVoice, outputFormat, useV2Token: false, cancellationToken);
                if (audioBytesV1 != null && audioBytesV1.Length > 0)
                {
                    _logger.LogInformation("✅ [AI Voice Engine] Speech synthesis completed (v1). Generated {Size} bytes for {Voice}.", audioBytesV1.Length, ssmlVoice);
                    return audioBytesV1;
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "⚠️ [AI Voice Engine] Edge Neural TTS v1 error for {Voice}. Pausing Edge retries for 3 min and switching to local/chunked fallback...", ssmlVoice);
                _edgeTtsBlockedUntilUtc = DateTime.UtcNow.AddMinutes(3);
            }
        }

        // Tertiary: Local Piper Hindi Neural Male voice if available on server (native offline Male voice, zero 403 block)
        if (isMale)
        {
            var piperMaleAudio = await TrySynthesizeViaPiperAsync(text, isMale: true, cancellationToken);
            if (piperMaleAudio is { Length: > 0 })
            {
                return piperMaleAudio;
            }
        }

        // Quaternary: Full chunked Hindi TTS (never truncates script) + authentic male pitch/formant synthesis when Male selected
        return await SynthesizeViaFallbackRestAsync(text, isMale, cancellationToken);
    }

    private static uint SwapHalves(uint value) => (value << 16) | (value >> 16);

    private static uint SwapTerm(uint word, uint key, uint swappedWord, uint swappedSum, uint swappedProduct)
    {
        uint sum = (word * key) + (SwapHalves(word) * swappedWord);
        uint product = SwapHalves(sum) * swappedSum;
        return (SwapHalves(product) * swappedProduct) + product;
    }

    private static uint SwapAndMultiply(uint value, uint[] multipliers)
    {
        foreach (var multiplier in multipliers)
        {
            value = SwapHalves(value) * multiplier;
        }
        return value;
    }

    private static byte[] Cs64(byte[] message, byte[] digest)
    {
        uint firstKey = BitConverter.ToUInt32(digest, 0) | 1u;
        uint secondKey = BitConverter.ToUInt32(digest, 4) | 1u;

        int paddedLen = ((message.Length + 7) / 8) * 8;
        byte[] padded = new byte[paddedLen];
        Array.Copy(message, padded, message.Length);

        uint swapSum = 0;
        uint lastSwap = 0;
        uint mix = 0;
        uint mixSum = 0;

        for (int offset = 0; offset < paddedLen; offset += 8)
        {
            uint firstWord = BitConverter.ToUInt32(padded, offset);
            uint secondWord = BitConverter.ToUInt32(padded, offset + 4);

            uint firstSwap = SwapTerm(firstWord, firstKey, 0xEF0569FB, 0x76F50F34, 0xC3EFEA97);
            lastSwap = SwapTerm(secondWord, secondKey, 0xC31713DB, 0x1881CE3C, 0x35BD1EC9);

            swapSum += firstSwap + lastSwap;

            mix = SwapAndMultiply((mix + firstWord) * firstKey, MixFirstWord);
            mixSum += mix;

            mix = SwapAndMultiply((mix + secondWord) * secondKey, MixSecondWord);
            mixSum += mix;
        }

        byte[] checksum = new byte[8];
        BinaryPrimitives.WriteUInt32LittleEndian(checksum.AsSpan(0, 4), lastSwap ^ mix);
        BinaryPrimitives.WriteUInt32LittleEndian(checksum.AsSpan(4, 4), swapSum ^ mixSum);
        return checksum;
    }

    private static string GenerateSecMsGecV2()
    {
        var unixTime = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var ticks = unixTime + 11644473600L;
        var rounded = ticks - (ticks % 300L);
        var windowsTicks = rounded * 10000000L;
        var ticksAndToken = $"{windowsTicks}{TrustedToken}";

        const string edgeCopyright = "Copyright (C) Microsoft Corporation. All rights reserved.";
        byte[] message = Encoding.UTF8.GetBytes(edgeCopyright + ticksAndToken);
        byte[] digest = SHA256.HashData(message);
        byte[] checksum = Cs64(message, digest);

        return $"{Convert.ToHexString(checksum)}-{Convert.ToHexString(digest)}";
    }

    private static string GenerateSecMsGecV1()
    {
        var unixTime = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var ticks = unixTime + 11644473600L;
        var rounded = ticks - (ticks % 300L);
        var windowsTicks = rounded * 10000000L;
        var ticksAndToken = $"{windowsTicks}{TrustedToken}";
        byte[] digest = SHA256.HashData(Encoding.ASCII.GetBytes(ticksAndToken));
        return Convert.ToHexString(digest);
    }

    private async Task<byte[]> SynthesizeViaEdgeWebSocketAsync(
        string text,
        string voiceName,
        string outputFormat,
        bool useV2Token,
        CancellationToken cancellationToken)
    {
        using var ws = new ClientWebSocket();
        ws.Options.SetRequestHeader("Origin", EdgeOrigin);
        ws.Options.SetRequestHeader("User-Agent", EdgeUserAgent);
        ws.Options.SetRequestHeader("Pragma", "no-cache");
        ws.Options.SetRequestHeader("Cache-Control", "no-cache");
        var muid = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        ws.Options.SetRequestHeader("Cookie", $"muid={muid};");

        var connId = Guid.NewGuid().ToString("N");
        var secMsGec = useV2Token ? GenerateSecMsGecV2() : GenerateSecMsGecV1();
        var gecVersion = useV2Token ? "2-143.0.3650.96" : "1-143.0.3650.96";
        var uri = new Uri($"{EdgeWssBase}&ConnectionId={connId}&Sec-MS-GEC={secMsGec}&Sec-MS-GEC-Version={gecVersion}");

        using var cts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        cts.CancelAfter(TimeSpan.FromMilliseconds(3500)); // Fast timeout so fallback starts without noticeable delay

        await ws.ConnectAsync(uri, cts.Token);

        var timestamp = DateTime.UtcNow.ToString("ddd MMM dd yyyy HH:mm:ss 'GMT+0000 (Coordinated Universal Time)'", System.Globalization.CultureInfo.InvariantCulture);

        // 1. Send speech.config
        var configPayload = new
        {
            context = new
            {
                synthesis = new
                {
                    audio = new
                    {
                        metadataoptions = new
                        {
                            sentenceBoundaryEnabled = "false",
                            wordBoundaryEnabled = "false"
                        },
                        outputFormat = outputFormat
                    }
                }
            }
        };

        var configJson = JsonSerializer.Serialize(configPayload);
        var configMsg = $"X-Timestamp:{timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{configJson}";
        var configBytes = Encoding.UTF8.GetBytes(configMsg);
        await ws.SendAsync(new ArraySegment<byte>(configBytes), WebSocketMessageType.Text, true, cts.Token);

        // 2. Send SSML with clean natural rate for full name & number clarity
        var reqId = Guid.NewGuid().ToString("N");
        var escapedText = SecurityElement.Escape(text);
        var ssml = $"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='hi-IN'>" +
                   $"<voice name='{voiceName}'><prosody rate='-3%' pitch='+0%'>{escapedText}</prosody></voice></speak>";
        var ssmlMsg = $"X-RequestId:{reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:{timestamp}Z\r\nPath:ssml\r\n\r\n{ssml}";
        var ssmlBytes = Encoding.UTF8.GetBytes(ssmlMsg);
        await ws.SendAsync(new ArraySegment<byte>(ssmlBytes), WebSocketMessageType.Text, true, cts.Token);

        // 3. Receive audio stream cleanly accumulating fragmented WebSocket frames per message
        using var ms = new MemoryStream();
        var buffer = new byte[16384];

        while (ws.State == WebSocketState.Open && !cts.Token.IsCancellationRequested)
        {
            using var msgStream = new MemoryStream();
            WebSocketReceiveResult result;
            do
            {
                result = await ws.ReceiveAsync(new ArraySegment<byte>(buffer), cts.Token);
                if (result.MessageType == WebSocketMessageType.Close)
                {
                    break;
                }
                if (result.Count > 0)
                {
                    msgStream.Write(buffer, 0, result.Count);
                }
            }
            while (!result.EndOfMessage && !cts.Token.IsCancellationRequested);

            if (result.MessageType == WebSocketMessageType.Close)
            {
                break;
            }

            if (result.MessageType == WebSocketMessageType.Text)
            {
                var textMsg = Encoding.UTF8.GetString(msgStream.GetBuffer(), 0, (int)msgStream.Length);
                if (textMsg.Contains("Path:turn.end", StringComparison.OrdinalIgnoreCase))
                {
                    break;
                }
            }
            else if (result.MessageType == WebSocketMessageType.Binary && msgStream.Length > 2)
            {
                var frameBytes = msgStream.GetBuffer();
                var totalLen = (int)msgStream.Length;
                var headerLen = (frameBytes[0] << 8) | frameBytes[1];
                var audioStart = 2 + headerLen;

                if (totalLen > audioStart)
                {
                    ms.Write(frameBytes, audioStart, totalLen - audioStart);
                }
            }
        }

        try
        {
            if (ws.State == WebSocketState.Open)
            {
                await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "Done", CancellationToken.None);
            }
        }
        catch { }

        return ms.ToArray();
    }

    private static List<string> SplitTextIntoTtsChunks(string text, int maxChunkLen = 165)
    {
        var chunks = new List<string>();
        var remaining = Regex.Replace(text.Trim(), @"\s+", " ");

        while (remaining.Length > 0)
        {
            if (remaining.Length <= maxChunkLen)
            {
                chunks.Add(remaining);
                break;
            }

            int splitIdx = -1;
            char[] sentenceBreaks = ['।', '.', '!', '?'];
            for (int i = maxChunkLen; i >= 45; i--)
            {
                if (Array.IndexOf(sentenceBreaks, remaining[i]) >= 0)
                {
                    splitIdx = i + 1;
                    break;
                }
            }

            if (splitIdx < 0)
            {
                char[] clauseBreaks = [',', ';', ':'];
                for (int i = maxChunkLen; i >= 45; i--)
                {
                    if (Array.IndexOf(clauseBreaks, remaining[i]) >= 0)
                    {
                        splitIdx = i + 1;
                        break;
                    }
                }
            }

            if (splitIdx < 0)
            {
                for (int i = maxChunkLen; i >= 30; i--)
                {
                    if (char.IsWhiteSpace(remaining[i]))
                    {
                        splitIdx = i;
                        break;
                    }
                }
            }

            if (splitIdx <= 0) splitIdx = maxChunkLen;

            var part = remaining[..splitIdx].Trim();
            if (!string.IsNullOrWhiteSpace(part))
                chunks.Add(part);

            remaining = remaining[splitIdx..].TrimStart();
        }

        return chunks;
    }

    private static byte[] StripId3AndCombineMp3Chunks(List<byte[]> mp3Chunks)
    {
        using var combined = new MemoryStream();
        for (int idx = 0; idx < mp3Chunks.Count; idx++)
        {
            var chunk = mp3Chunks[idx];
            if (chunk == null || chunk.Length == 0) continue;

            int offset = 0;
            int length = chunk.Length;

            // Skip ID3v2 header on subsequent chunks so audio decoders play seamlessly across chunk boundaries
            if (idx > 0 && length >= 10 && chunk[0] == (byte)'I' && chunk[1] == (byte)'D' && chunk[2] == (byte)'3')
            {
                int id3Size = ((chunk[6] & 0x7F) << 21) | ((chunk[7] & 0x7F) << 14) | ((chunk[8] & 0x7F) << 7) | (chunk[9] & 0x7F);
                offset = Math.Min(length, 10 + id3Size);
                length -= offset;
            }

            // Strip trailing ID3v1 tag (128 bytes "TAG...") except on final chunk
            if (idx < mp3Chunks.Count - 1 && length > 128 &&
                chunk[offset + length - 128] == (byte)'T' &&
                chunk[offset + length - 127] == (byte)'A' &&
                chunk[offset + length - 126] == (byte)'G')
            {
                length -= 128;
            }

            if (length > 0)
            {
                combined.Write(chunk, offset, length);
            }
        }
        return combined.ToArray();
    }

    private static string? FindExecutableOnSystem(params string[] candidatePaths)
    {
        foreach (var candidate in candidatePaths)
        {
            if (string.IsNullOrWhiteSpace(candidate)) continue;
            if (Path.IsPathRooted(candidate))
            {
                if (File.Exists(candidate)) return candidate;
            }
            else
            {
                var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
                foreach (var dir in pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
                {
                    var full = Path.Combine(dir.Trim(), candidate);
                    if (File.Exists(full)) return full;
                    if (OperatingSystem.IsWindows() && !candidate.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                    {
                        var fullExe = full + ".exe";
                        if (File.Exists(fullExe)) return fullExe;
                    }
                }
            }
        }
        return null;
    }

    private async Task<byte[]?> TrySynthesizeViaPiperAsync(string text, bool isMale, CancellationToken cancellationToken)
    {
        if (!isMale) return null;

        var piperBin = FindExecutableOnSystem("/opt/piper/piper", "/usr/local/bin/piper", "piper");
        var modelPath = new[]
        {
            "/opt/piper/voices/hi_IN-rohan-medium.onnx",
            "/opt/piper/hi_IN-rohan-medium.onnx",
            "/opt/piper/voices/hi_IN-pratham-medium.onnx",
            "/opt/piper/hi_IN-pratham-medium.onnx"
        }.FirstOrDefault(File.Exists);

        var ffmpegBin = FindExecutableOnSystem("/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "ffmpeg");
        if (piperBin == null || modelPath == null || ffmpegBin == null) return null;

        var tempWav = Path.Combine(Path.GetTempPath(), $"imserp_piper_{Guid.NewGuid():N}.wav");
        var tempMp3 = Path.Combine(Path.GetTempPath(), $"imserp_piper_{Guid.NewGuid():N}.mp3");
        try
        {
            using var piperProc = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = piperBin,
                    Arguments = $"--model \"{modelPath}\" --length_scale 1.05 --output_file \"{tempWav}\"",
                    RedirectStandardInput = true,
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    StandardInputEncoding = Encoding.UTF8
                }
            };
            piperProc.Start();
            await piperProc.StandardInput.WriteAsync(text.AsMemory(), cancellationToken);
            await piperProc.StandardInput.FlushAsync(cancellationToken);
            piperProc.StandardInput.Close();
            await piperProc.WaitForExitAsync(cancellationToken);

            if (piperProc.ExitCode != 0 || !File.Exists(tempWav)) return null;

            using var ffProc = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = ffmpegBin,
                    Arguments = $"-y -loglevel error -i \"{tempWav}\" -af \"highpass=f=85,equalizer=f=240:t=q:w=1.3:g=-1.5,equalizer=f=2800:t=q:w=1.2:g=3.5,acompressor=threshold=-16dB:ratio=2.2:attack=8:release=100,alimiter=limit=0.92\" -codec:a libmp3lame -b:a 128k -ar 44100 -ac 1 \"{tempMp3}\"",
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                }
            };
            ffProc.Start();
            await ffProc.WaitForExitAsync(cancellationToken);

            if (ffProc.ExitCode == 0 && File.Exists(tempMp3))
            {
                var bytes = await File.ReadAllBytesAsync(tempMp3, cancellationToken);
                _logger.LogInformation("✅ [AI Voice Engine] Generated offline Piper Male Neural audio ({Size} bytes).", bytes.Length);
                return bytes;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "⚠️ [AI Voice Engine] Piper TTS attempt failed cleanly; continuing to next synthesizer.");
        }
        finally
        {
            try { if (File.Exists(tempWav)) File.Delete(tempWav); } catch { }
            try { if (File.Exists(tempMp3)) File.Delete(tempMp3); } catch { }
        }
        return null;
    }

    private async Task<byte[]?> TryPolishFallbackMp3Async(byte[] rawMp3, bool isMale, CancellationToken cancellationToken)
    {
        var ffmpegBin = FindExecutableOnSystem("/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "ffmpeg");
        if (ffmpegBin == null || rawMp3.Length == 0) return null;

        var tempIn = Path.Combine(Path.GetTempPath(), $"imserp_tts_in_{Guid.NewGuid():N}.mp3");
        var tempOut = Path.Combine(Path.GetTempPath(), $"imserp_tts_out_{Guid.NewGuid():N}.mp3");
        try
        {
            await File.WriteAllBytesAsync(tempIn, rawMp3, cancellationToken);

            // Studio vocal clarity filter: upsample to 48kHz, natural male pitch/presence or crisp female polish, export seamless 44.1kHz 128kbps MP3
            var audioFilter = isMale
                ? "aresample=48000,asetrate=48000*0.855,aresample=48000,atempo=1.15,highpass=f=85,equalizer=f=240:t=q:w=1.3:g=-2,equalizer=f=2600:t=q:w=1.2:g=4.5,equalizer=f=4800:t=q:w=1.4:g=3.5,acompressor=threshold=-16dB:ratio=2.4:attack=8:release=100,alimiter=limit=0.92"
                : "aresample=48000,highpass=f=90,equalizer=f=2900:t=q:w=1.3:g=2.5,acompressor=threshold=-16dB:ratio=2.0:attack=8:release=100,alimiter=limit=0.92";

            using var ffProc = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = ffmpegBin,
                    Arguments = $"-y -loglevel error -i \"{tempIn}\" -af \"{audioFilter}\" -codec:a libmp3lame -b:a 128k -ar 44100 -ac 1 \"{tempOut}\"",
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                }
            };
            ffProc.Start();
            await ffProc.WaitForExitAsync(cancellationToken);

            if (ffProc.ExitCode == 0 && File.Exists(tempOut))
            {
                var polishedBytes = await File.ReadAllBytesAsync(tempOut, cancellationToken);
                if (polishedBytes.Length > 0)
                {
                    _logger.LogInformation("🎙️ [AI Voice Engine] Generated studio-clarity fallback audio (Male={IsMale}, {Size} bytes).", isMale, polishedBytes.Length);
                    return polishedBytes;
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "⚠️ [AI Voice Engine] FFmpeg studio vocal clarity pass skipped cleanly.");
        }
        finally
        {
            try { if (File.Exists(tempIn)) File.Delete(tempIn); } catch { }
            try { if (File.Exists(tempOut)) File.Delete(tempOut); } catch { }
        }

        return null;
    }

    private async Task<byte[]> SynthesizeViaFallbackRestAsync(string text, bool isMale, CancellationToken cancellationToken)
    {
        _logger.LogInformation("🔄 [AI Voice Engine] Generating full-script chunked Hindi fallback audio (Male={IsMale}, Length={Len})...", isMale, text.Length);
        var chunks = SplitTextIntoTtsChunks(text, 165);
        var audioTasks = chunks.Select(async chunk =>
        {
            var encoded = Uri.EscapeDataString(chunk);
            var url = $"https://translate.google.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q={encoded}";
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.UserAgent.ParseAdd(EdgeUserAgent);

            var response = await _httpClient.SendAsync(request, cancellationToken);
            response.EnsureSuccessStatusCode();
            return await response.Content.ReadAsByteArrayAsync(cancellationToken);
        }).ToArray();

        var chunkBytes = await Task.WhenAll(audioTasks);
        var mergedBytes = StripId3AndCombineMp3Chunks(chunkBytes.ToList());

        var polished = await TryPolishFallbackMp3Async(mergedBytes, isMale, cancellationToken);
        if (polished is { Length: > 0 })
        {
            return polished;
        }

        _logger.LogInformation("✅ [AI Voice Engine] Full-script chunked fallback generated ({Chunks} chunks, {Size} bytes).", chunks.Count, mergedBytes.Length);
        return mergedBytes;
    }
}
