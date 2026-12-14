namespace IMSERP.Application.Interfaces;

public interface IAiVoiceService
{
    /// <summary>
    /// Generates dynamic Hindi speech audio bytes for a personalized fee dues reminder.
    /// </summary>
    Task<byte[]> GenerateDuesReminderVoiceAsync(
        string parentName,
        string studentName,
        string className,
        decimal dueAmount,
        string monthName,
        int dueDay,
        string instituteName,
        string voiceGender = "Female",
        string outputFormat = "audio-24khz-48kbitrate-mono-mp3",
        CancellationToken cancellationToken = default
    );

    /// <summary>
    /// Generates natural speech audio bytes from arbitrary text in Hindi or English using Edge Neural TTS.
    /// </summary>
    Task<byte[]> SynthesizeSpeechAsync(
        string text,
        string voiceName = "hi-IN-SwaraNeural",
        string outputFormat = "audio-24khz-48kbitrate-mono-mp3",
        CancellationToken cancellationToken = default
    );

    /// <summary>
    /// Constructs respectful and natural Hindi script for fee reminder.
    /// </summary>
    string BuildHindiScript(
        string parentName,
        string studentName,
        string className,
        decimal dueAmount,
        string monthName,
        int dueDay,
        string instituteName
    );

    /// <summary>
    /// Constructs natural Hindi speech script detailing previous dues, current month fee, and total payable till current month.
    /// </summary>
    string BuildDuesBreakdownHindiScript(
        string parentName,
        string studentName,
        string className,
        decimal previousDueAmount,
        decimal currentMonthDueAmount,
        string? previousPeriodLabel,
        string? currentPeriodLabel,
        DateTime dueDate,
        string instituteName
    );

    /// <summary>
    /// Generates dynamic Hindi speech audio bytes detailing previous dues, current month fee, and total payable.
    /// </summary>
    Task<byte[]> GenerateDuesBreakdownVoiceAsync(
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
        CancellationToken cancellationToken = default
    );
}
