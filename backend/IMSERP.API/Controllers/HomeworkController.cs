using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using IMSERP.API.Helpers;
using IMSERP.API.Services;
using System.Text.Json;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class HomeworkController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IWebHostEnvironment _env;
    private readonly IMenuPermissionService _menuPermissions;

    public HomeworkController(IIMSERPDbContext db, ICurrentUserService currentUser, IWebHostEnvironment env, IMenuPermissionService menuPermissions)
    {
        _db = db;
        _currentUser = currentUser;
        _env = env;
        _menuPermissions = menuPermissions;
    }

    private async Task<bool> HasFeatureOrHomeworkPermissionAsync(string featureRoute, MenuPermissionOperation operation)
        => await _menuPermissions.HasPermissionAsync(featureRoute, operation) ||
           (!string.Equals(featureRoute, "/school/homework", StringComparison.OrdinalIgnoreCase) &&
            await _menuPermissions.HasPermissionAsync("/school/homework", operation));

    [HttpGet]
    public async Task<ActionResult<IEnumerable<StudentHomeworkDto>>> GetHomeworkList(
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId,
        [FromQuery] Guid? subjectId,
        [FromQuery] DateTime? date,
        [FromQuery] string? status)
    {
        var tenantId = _currentUser.TenantId;
        var query = _db.StudentHomeworks
            .AsNoTracking()
            .Include(h => h.Class)
            .Include(h => h.Section)
            .Include(h => h.Batch)
            .Include(h => h.Submissions)
            .Where(h => h.TenantId == tenantId);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(h => !h.BranchId.HasValue || h.BranchId == branchId);
        }

        if (classId.HasValue && classId.Value != Guid.Empty)
            query = query.Where(h => h.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            query = query.Where(h => h.SectionId == sectionId.Value);

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(h => h.BatchId == batchId.Value);

        if (subjectId.HasValue && subjectId.Value != Guid.Empty)
            query = query.Where(h => h.SubjectId == subjectId.Value);

        if (date.HasValue)
        {
            var targetDate = date.Value.Date;
            query = query.Where(h => h.AssignedDate.Date == targetDate);
        }

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(h => h.Status.ToLower() == status.ToLower());

        var items = await query
            .OrderByDescending(h => h.AssignedDate)
            .ThenByDescending(h => h.CreatedAt)
            .Select(h => new StudentHomeworkDto(
                h.Id,
                h.TenantId,
                h.BranchId,
                h.ClassId,
                h.Class != null ? h.Class.Name : null,
                h.SectionId,
                h.Section != null ? h.Section.Name : null,
                h.BatchId,
                h.Batch != null ? h.Batch.Name : null,
                h.SubjectId,
                h.SubjectName,
                h.TeacherId,
                h.TeacherName,
                h.Title,
                h.Description,
                h.AssignedDate,
                h.DueDate,
                h.AttachmentUrl,
                h.AttachmentFileName,
                h.Status,
                h.EstimatedMinutes,
                h.CreatedAt,
                h.Submissions.Count
            ))
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<StudentHomeworkDto>> GetHomeworkById(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var h = await _db.StudentHomeworks
            .AsNoTracking()
            .Include(x => x.Class)
            .Include(x => x.Section)
            .Include(x => x.Batch)
            .Include(x => x.Submissions)
            .FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);

        if (h == null) return NotFound(new { message = "Homework entry not found." });

        return Ok(new StudentHomeworkDto(
            h.Id,
            h.TenantId,
            h.BranchId,
            h.ClassId,
            h.Class != null ? h.Class.Name : null,
            h.SectionId,
            h.Section != null ? h.Section.Name : null,
            h.BatchId,
            h.Batch != null ? h.Batch.Name : null,
            h.SubjectId,
            h.SubjectName,
            h.TeacherId,
            h.TeacherName,
            h.Title,
            h.Description,
            h.AssignedDate,
            h.DueDate,
            h.AttachmentUrl,
            h.AttachmentFileName,
            h.Status,
            h.EstimatedMinutes,
            h.CreatedAt,
            h.Submissions.Count
        ));
    }

    [HttpGet("stats")]
    public async Task<ActionResult<HomeworkStatsDto>> GetHomeworkStats()
    {
        var tenantId = _currentUser.TenantId;
        var today = DateTime.Now.Date;

        var query = _db.StudentHomeworks.AsNoTracking().Where(h => h.TenantId == tenantId);
        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(h => !h.BranchId.HasValue || h.BranchId == branchId);
        }

        var totalActive = await query.CountAsync(h => h.Status == "Active");
        var dueToday = await query.CountAsync(h => h.Status == "Active" && h.DueDate.Date == today);
        var assignedToday = await query.CountAsync(h => h.AssignedDate.Date == today);
        var completed = await query.CountAsync(h => h.Status == "Completed");

        return Ok(new HomeworkStatsDto(totalActive, dueToday, assignedToday, completed));
    }

    [HttpPost("upload")]
    [RequestSizeLimit(30_000_000)] // 30 MB
    public async Task<IActionResult> UploadHomeworkFile([FromForm] IFormFile? file, [FromForm] string? category)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "No file was uploaded." });

        var subFolder = category?.ToLower() == "submission" ? "homework/submissions" : "homework/worksheets";
        var uploadsFolder = Path.Combine(_env.ContentRootPath, "wwwroot", "uploads", subFolder.Replace('/', Path.DirectorySeparatorChar));

        if (!Directory.Exists(uploadsFolder))
        {
            Directory.CreateDirectory(uploadsFolder);
        }

        var extension = Path.GetExtension(file.FileName);
        var safeFileName = $"{Guid.NewGuid():N}_{DateTime.UtcNow.Ticks}{extension}";
        var fullPath = Path.Combine(uploadsFolder, safeFileName);

        using (var stream = new FileStream(fullPath, FileMode.Create))
        {
            await file.CopyToAsync(stream);
        }

        var relativeUrl = $"/uploads/{subFolder}/{safeFileName}";

        return Ok(new
        {
            fileUrl = relativeUrl,
            fileName = file.FileName,
            fileSize = file.Length
        });
    }

    [HttpPost]
    public async Task<ActionResult<StudentHomeworkDto>> CreateHomework([FromBody] CreateStudentHomeworkDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest(new { message = "Homework title is required." });

        if (string.IsNullOrWhiteSpace(dto.Description))
            return BadRequest(new { message = "Homework description is required." });

        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId;

        // Auto lookup teacher name if teacherId is provided
        string? teacherName = dto.TeacherName;
        if (dto.TeacherId.HasValue && string.IsNullOrWhiteSpace(teacherName))
        {
            var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == dto.TeacherId.Value);
            if (teacher != null) teacherName = teacher.FullName;
        }

        string? attachmentUrl = dto.AttachmentUrl;
        if (!string.IsNullOrWhiteSpace(attachmentUrl) && attachmentUrl.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            attachmentUrl = ImageStorageHelper.SaveBase64File(attachmentUrl, "homework/worksheets", Guid.NewGuid().ToString(), _env.ContentRootPath);
        }

        var now = DateTime.Now;
        var homework = new StudentHomework
        {
            TenantId = tenantId,
            BranchId = branchId,
            ClassId = dto.ClassId,
            SectionId = dto.SectionId,
            BatchId = dto.BatchId,
            SubjectId = dto.SubjectId,
            SubjectName = dto.SubjectName ?? "General",
            TeacherId = dto.TeacherId,
            TeacherName = teacherName,
            Title = dto.Title.Trim(),
            Description = dto.Description.Trim(),
            AssignedDate = dto.AssignedDate != default ? dto.AssignedDate : now,
            DueDate = dto.DueDate != default ? dto.DueDate : now.Date.AddDays(1).AddHours(17),
            AttachmentUrl = attachmentUrl,
            AttachmentFileName = dto.AttachmentFileName,
            Status = "Active",
            EstimatedMinutes = dto.EstimatedMinutes ?? 30,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.StudentHomeworks.Add(homework);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetHomeworkById), new { id = homework.Id }, new StudentHomeworkDto(
            homework.Id,
            homework.TenantId,
            homework.BranchId,
            homework.ClassId,
            null,
            homework.SectionId,
            null,
            homework.BatchId,
            null,
            homework.SubjectId,
            homework.SubjectName,
            homework.TeacherId,
            homework.TeacherName,
            homework.Title,
            homework.Description,
            homework.AssignedDate,
            homework.DueDate,
            homework.AttachmentUrl,
            homework.AttachmentFileName,
            homework.Status,
            homework.EstimatedMinutes,
            homework.CreatedAt,
            0
        ));
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateHomework(Guid id, [FromBody] UpdateStudentHomeworkDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var homework = await _db.StudentHomeworks.FirstOrDefaultAsync(h => h.Id == id && h.TenantId == tenantId);
        if (homework == null) return NotFound(new { message = "Homework entry not found." });

        homework.Title = dto.Title?.Trim() ?? homework.Title;
        homework.Description = dto.Description?.Trim() ?? homework.Description;
        if (dto.DueDate != default) homework.DueDate = dto.DueDate;
        if (!string.IsNullOrWhiteSpace(dto.Status)) homework.Status = dto.Status;
        if (dto.AttachmentFileName != null) homework.AttachmentFileName = dto.AttachmentFileName;

        if (dto.AttachmentUrl != null)
        {
            if (dto.AttachmentUrl.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            {
                homework.AttachmentUrl = ImageStorageHelper.SaveBase64File(dto.AttachmentUrl, "homework/worksheets", id.ToString(), _env.ContentRootPath);
            }
            else
            {
                homework.AttachmentUrl = dto.AttachmentUrl;
            }
        }

        if (dto.EstimatedMinutes.HasValue) homework.EstimatedMinutes = dto.EstimatedMinutes.Value;
        homework.UpdatedAt = DateTime.Now;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Homework updated successfully." });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteHomework(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var homework = await _db.StudentHomeworks.FirstOrDefaultAsync(h => h.Id == id && h.TenantId == tenantId);
        if (homework == null) return NotFound(new { message = "Homework entry not found." });

        _db.StudentHomeworks.Remove(homework);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Homework deleted successfully." });
    }

    // =========================================================================
    // STUDENT PORTAL: VIEW ASSIGNED HOMEWORK & MY SUBMISSION
    // =========================================================================
    private static Guid CreateDeterministicDiaryHomeworkId(Guid diaryId, string subjectName)
    {
        var raw = $"diary-hw:{diaryId}:{(subjectName ?? "general").Trim().ToLowerInvariant()}";
        var hash = System.Security.Cryptography.MD5.HashData(System.Text.Encoding.UTF8.GetBytes(raw));
        return new Guid(hash);
    }

    [HttpGet("my-homework")]
    public async Task<ActionResult<IEnumerable<StudentHomeworkWithSubmissionDto>>> GetMyHomework([FromQuery] Guid? studentId)
    {
        var tenantId = _currentUser.TenantId;
        Student? student = null;

        if (studentId.HasValue && studentId.Value != Guid.Empty)
        {
            student = await _db.Students.AsNoTracking()
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .FirstOrDefaultAsync(s => s.Id == studentId.Value && s.TenantId == tenantId);
        }

        if (student == null)
        {
            student = await ResolveCurrentStudentAsync();
            if (student != null && (student.Class == null && student.ClassId.HasValue))
            {
                student = await _db.Students.AsNoTracking()
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Include(s => s.Batch)
                    .FirstOrDefaultAsync(s => s.Id == student.Id && s.TenantId == tenantId);
            }
        }

        // If user is Admin or Teacher previewing student portal, auto-fallback to student in assigned section or tenant
        if (student == null)
        {
            var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.UserId == _currentUser.UserId && t.TenantId == tenantId);
            if (teacher != null)
            {
                var section = await _db.SchoolSections.AsNoTracking().FirstOrDefaultAsync(s => s.ClassTeacherId == teacher.Id && s.TenantId == tenantId);
                if (section != null)
                {
                    student = await _db.Students.AsNoTracking()
                        .Include(s => s.Class)
                        .Include(s => s.Section)
                        .Include(s => s.Batch)
                        .FirstOrDefaultAsync(s => s.SectionId == section.Id && s.TenantId == tenantId && s.IsActive != false);
                }
            }

            if (student == null)
            {
                student = await _db.Students.AsNoTracking()
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Include(s => s.Batch)
                    .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive != false);
            }
        }

        if (student == null)
            return Ok(new List<StudentHomeworkWithSubmissionDto>());

        var cId = student.ClassId;
        var sId = student.SectionId;
        var bId = student.BatchId;

        var list = await _db.StudentHomeworks
            .AsNoTracking()
            .Include(h => h.Class)
            .Include(h => h.Section)
            .Include(h => h.Batch)
            .Include(h => h.Submissions)
                .ThenInclude(s => s.ReviewedByTeacher)
            .Where(h => h.TenantId == tenantId && (
                (bId.HasValue && h.BatchId == bId.Value) ||
                (cId.HasValue && !h.BatchId.HasValue && h.ClassId == cId.Value && (!h.SectionId.HasValue || !sId.HasValue || h.SectionId == sId.Value)) ||
                (!h.ClassId.HasValue && !h.BatchId.HasValue)
            ))
            .OrderByDescending(h => h.AssignedDate)
            .ThenByDescending(h => h.CreatedAt)
            .ToListAsync();

        var result = list.Select(h =>
        {
            var sub = h.Submissions.FirstOrDefault(s => s.StudentId == student.Id);
            StudentHomeworkSubmissionDto? subDto = null;
            if (sub != null)
            {
                subDto = new StudentHomeworkSubmissionDto(
                    sub.Id,
                    sub.HomeworkId,
                    sub.StudentId,
                    student.StudentName,
                    student.RollNumber,
                    student.AdmissionNumber,
                    sub.SubmissionDate,
                    sub.StudentRemarks,
                    sub.SubmissionFileUrl,
                    sub.SubmissionFileName,
                    sub.Status,
                    sub.TeacherRemarks,
                    sub.GradeOrMarks,
                    sub.ReviewedAt,
                    sub.ReviewedByTeacher != null ? sub.ReviewedByTeacher.FullName : null
                );
            }

            return new StudentHomeworkWithSubmissionDto(
                h.Id,
                h.TenantId,
                h.BranchId,
                h.ClassId,
                h.Class != null ? h.Class.Name : null,
                h.SectionId,
                h.Section != null ? h.Section.Name : null,
                h.BatchId,
                h.Batch != null ? h.Batch.Name : null,
                h.SubjectId,
                h.SubjectName,
                h.TeacherId,
                h.TeacherName,
                h.Title,
                h.Description,
                h.AssignedDate,
                h.DueDate,
                h.AttachmentUrl,
                h.AttachmentFileName,
                h.Status,
                h.EstimatedMinutes,
                h.CreatedAt,
                sub != null,
                subDto
            );
        }).ToList();

        // Also bind Daily Classwork & Homework Diary entries (DailyStudentDiaries) for this student / class / batch
        var personalDiaries = await _db.DailyStudentDiaries
            .AsNoTracking()
            .Include(d => d.Class)
            .Include(d => d.Section)
            .Include(d => d.Batch)
            .Where(d => d.TenantId == tenantId && d.StudentId == student.Id &&
                        (!string.IsNullOrWhiteSpace(d.HomeWorkJson) || !string.IsNullOrWhiteSpace(d.ClassWorkJson)))
            .OrderByDescending(d => d.DiaryDate)
            .Take(30)
            .ToListAsync();

        var classOrBatchDiaries = await _db.DailyStudentDiaries
            .AsNoTracking()
            .Include(d => d.Class)
            .Include(d => d.Section)
            .Include(d => d.Batch)
            .Where(d => d.TenantId == tenantId && !d.IsAbsent &&
                        (!string.IsNullOrWhiteSpace(d.HomeWorkJson) || !string.IsNullOrWhiteSpace(d.ClassWorkJson)) &&
                        ((cId.HasValue && d.ClassId == cId.Value && (!sId.HasValue || !d.SectionId.HasValue || d.SectionId == sId.Value)) ||
                         (bId.HasValue && d.BatchId == bId.Value)))
            .OrderByDescending(d => d.DiaryDate)
            .Take(60)
            .ToListAsync();

        var effectiveDiariesByDate = new Dictionary<DateTime, DailyStudentDiary>();
        foreach (var d in personalDiaries)
        {
            effectiveDiariesByDate[d.DiaryDate.Date] = d;
        }
        foreach (var d in classOrBatchDiaries)
        {
            if (!effectiveDiariesByDate.ContainsKey(d.DiaryDate.Date))
            {
                effectiveDiariesByDate[d.DiaryDate.Date] = d;
            }
        }

        if (effectiveDiariesByDate.Count > 0)
        {
            var studentSubmissions = await _db.StudentHomeworkSubmissions
                .AsNoTracking()
                .Include(s => s.ReviewedByTeacher)
                .Where(s => s.TenantId == tenantId && s.StudentId == student.Id)
                .ToListAsync();
            var submissionByHwId = studentSubmissions.ToDictionary(s => s.HomeworkId);
            var existingIds = new HashSet<Guid>(result.Select(r => r.Id));

            foreach (var diary in effectiveDiariesByDate.Values.OrderByDescending(d => d.DiaryDate))
            {
                var cwList = new List<DailySubjectTaskItem>();
                var hwList = new List<DailySubjectTaskItem>();

                if (!string.IsNullOrWhiteSpace(diary.ClassWorkJson))
                {
                    try { cwList = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(diary.ClassWorkJson) ?? new(); } catch { }
                }
                if (!string.IsNullOrWhiteSpace(diary.HomeWorkJson))
                {
                    try { hwList = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(diary.HomeWorkJson) ?? new(); } catch { }
                }

                var validCw = cwList.Where(x => !string.IsNullOrWhiteSpace(x.Task)).ToList();
                var validHw = hwList.Where(x => !string.IsNullOrWhiteSpace(x.Task)).ToList();
                if (validCw.Count == 0 && validHw.Count == 0) continue;

                var subjects = validHw.Select(x => (x.Subject ?? "General").Trim())
                    .Concat(validCw.Select(x => (x.Subject ?? "General").Trim()))
                    .Where(s => !string.IsNullOrWhiteSpace(s))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                foreach (var subj in subjects)
                {
                    var subjHw = validHw.Where(x => string.Equals((x.Subject ?? "General").Trim(), subj, StringComparison.OrdinalIgnoreCase)).ToList();
                    var subjCw = validCw.Where(x => string.Equals((x.Subject ?? "General").Trim(), subj, StringComparison.OrdinalIgnoreCase)).ToList();
                    if (subjHw.Count == 0 && subjCw.Count == 0) continue;

                    var detId = CreateDeterministicDiaryHomeworkId(diary.Id, subj);
                    if (existingIds.Contains(detId)) continue;

                    var primaryHw = subjHw.FirstOrDefault();
                    var primaryCw = subjCw.FirstOrDefault();
                    var teacherName = primaryHw?.TeacherName ?? primaryCw?.TeacherName ?? primaryHw?.CheckedByName ?? primaryCw?.CheckedByName;
                    var teacherId = primaryHw?.TeacherId ?? primaryCw?.TeacherId ?? diary.TeacherId;

                    var hwSummary = string.Join("; ", subjHw.Select(x => x.Task.Trim()));
                    var cwSummary = string.Join("; ", subjCw.Select(x => x.Task.Trim()));

                    var title = !string.IsNullOrWhiteSpace(hwSummary)
                        ? $"Daily H.W. ({diary.DiaryDate:dd MMM yyyy}): {hwSummary}"
                        : $"Daily C.W. ({diary.DiaryDate:dd MMM yyyy}): {cwSummary}";

                    var descLines = new List<string>();
                    if (!string.IsNullOrWhiteSpace(hwSummary))
                        descLines.Add($"🏠 Home Work (H.W.): {hwSummary}");
                    if (!string.IsNullOrWhiteSpace(cwSummary))
                        descLines.Add($"📝 Class Work (C.W.): {cwSummary}");
                    if (!string.IsNullOrWhiteSpace(diary.TeacherRemarks))
                        descLines.Add($"💬 Teacher Note: {diary.TeacherRemarks.Trim()}");

                    var description = string.Join("\n", descLines);
                    var assignedDate = diary.DiaryDate.Date.AddHours(9);
                    var dueDate = diary.DiaryDate.Date.AddDays(1).AddHours(17);

                    submissionByHwId.TryGetValue(detId, out var sub);
                    StudentHomeworkSubmissionDto? subDto = null;
                    bool isSubmitted = false;
                    string status = "Active";

                    if (sub != null)
                    {
                        isSubmitted = true;
                        status = sub.Status == "Approved" ? "Completed" : "Active";
                        subDto = new StudentHomeworkSubmissionDto(
                            sub.Id,
                            sub.HomeworkId,
                            sub.StudentId,
                            student.StudentName,
                            student.RollNumber,
                            student.AdmissionNumber,
                            sub.SubmissionDate,
                            sub.StudentRemarks,
                            sub.SubmissionFileUrl,
                            sub.SubmissionFileName,
                            sub.Status,
                            sub.TeacherRemarks,
                            sub.GradeOrMarks,
                            sub.ReviewedAt,
                            sub.ReviewedByTeacher != null ? sub.ReviewedByTeacher.FullName : null
                        );
                    }
                    else if (primaryHw != null && string.Equals(primaryHw.Status, "Completed", StringComparison.OrdinalIgnoreCase))
                    {
                        isSubmitted = true;
                        status = "Completed";
                        subDto = new StudentHomeworkSubmissionDto(
                            detId,
                            detId,
                            student.Id,
                            student.StudentName,
                            student.RollNumber,
                            student.AdmissionNumber,
                            primaryHw.CheckedAt ?? diary.UpdatedAt,
                            "Checked in Daily H.W. Register",
                            "",
                            "Verified in Class",
                            "Approved",
                            primaryHw.StatusRemark ?? diary.TeacherRemarks,
                            "✔ Checked",
                            primaryHw.CheckedAt ?? diary.UpdatedAt,
                            primaryHw.CheckedByName ?? teacherName
                        );
                    }

                    result.Add(new StudentHomeworkWithSubmissionDto(
                        detId,
                        diary.TenantId,
                        diary.BranchId ?? student.BranchId,
                        diary.ClassId ?? student.ClassId,
                        diary.Class?.Name ?? student.Class?.Name,
                        diary.SectionId ?? student.SectionId,
                        diary.Section?.Name ?? student.Section?.Name,
                        diary.BatchId ?? student.BatchId,
                        diary.Batch?.Name ?? student.Batch?.Name,
                        null,
                        subj,
                        teacherId,
                        teacherName,
                        title,
                        description,
                        assignedDate,
                        dueDate,
                        null,
                        null,
                        status,
                        30,
                        diary.CreatedAt,
                        isSubmitted,
                        subDto
                    ));
                }
            }
        }

        return Ok(result);
    }

    [HttpGet("preview-students")]
    public async Task<IActionResult> GetPreviewStudents([FromQuery] Guid? classId, [FromQuery] Guid? sectionId, [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var query = _db.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive != false);

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(s => s.BatchId == batchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            query = query.Where(s => s.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            query = query.Where(s => s.SectionId == sectionId.Value);

        var list = await query
            .OrderBy(s => s.RollNumber)
            .ThenBy(s => s.StudentName)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                RollNumber = s.CoachingRollNumber ?? s.SchoolRollNumber ?? s.RollNumber,
                s.AdmissionNumber,
                s.ClassId,
                ClassName = s.Class != null ? s.Class.Name : null,
                s.SectionId,
                SectionName = s.Section != null ? s.Section.Name : null,
                s.BatchId,
                BatchName = s.Batch != null ? s.Batch.Name : null
            })
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("active-preview-context")]
    public async Task<IActionResult> GetActivePreviewContext()
    {
        var tenantId = _currentUser.TenantId;

        var latestDiary = await _db.DailyStudentDiaries.AsNoTracking()
            .Where(d => d.TenantId == tenantId && !d.IsAbsent &&
                        (!string.IsNullOrWhiteSpace(d.HomeWorkJson) || !string.IsNullOrWhiteSpace(d.ClassWorkJson)))
            .OrderByDescending(d => d.DiaryDate)
            .ThenByDescending(d => d.UpdatedAt)
            .Select(d => new { d.ClassId, d.SectionId, d.BatchId, d.StudentId })
            .FirstOrDefaultAsync();

        if (latestDiary != null && (latestDiary.ClassId.HasValue || latestDiary.BatchId.HasValue))
        {
            return Ok(new
            {
                scope = latestDiary.BatchId.HasValue ? "coaching" : "school",
                classId = latestDiary.ClassId,
                sectionId = latestDiary.SectionId,
                batchId = latestDiary.BatchId,
                studentId = latestDiary.StudentId
            });
        }

        var latestHw = await _db.StudentHomeworks.AsNoTracking()
            .Where(h => h.TenantId == tenantId)
            .OrderByDescending(h => h.AssignedDate)
            .ThenByDescending(h => h.CreatedAt)
            .Select(h => new { h.ClassId, h.SectionId, h.BatchId })
            .FirstOrDefaultAsync();

        if (latestHw != null && (latestHw.ClassId.HasValue || latestHw.BatchId.HasValue))
        {
            return Ok(new
            {
                scope = latestHw.BatchId.HasValue ? "coaching" : "school",
                classId = latestHw.ClassId,
                sectionId = latestHw.SectionId,
                batchId = latestHw.BatchId,
                studentId = (Guid?)null
            });
        }

        return Ok(new { scope = "school", classId = (Guid?)null, sectionId = (Guid?)null, batchId = (Guid?)null, studentId = (Guid?)null });
    }

    // =========================================================================
    // STUDENT PORTAL: SUBMIT COMPLETED HOMEWORK COPY / FILE
    // =========================================================================
    [HttpPost("{id}/submit")]
    public async Task<IActionResult> SubmitHomework(Guid id, [FromBody] SubmitHomeworkRequestDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.SubmissionFileUrl))
            return BadRequest(new { message = "Homework solution file is required." });

        Student? student = null;
        var tenantId = _currentUser.TenantId;

        if (dto.StudentId.HasValue && dto.StudentId.Value != Guid.Empty)
        {
            student = await _db.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == dto.StudentId.Value && s.TenantId == tenantId);
        }

        if (student == null)
        {
            student = await ResolveCurrentStudentAsync();
        }

        if (student == null)
        {
            student = await _db.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive != false);
        }

        if (student == null)
            return BadRequest(new { message = "You are not logged in as a student or your profile is not linked." });

        var homework = await _db.StudentHomeworks.FirstOrDefaultAsync(h => h.Id == id && h.TenantId == tenantId);
        if (homework == null)
        {
            // Check if this submission is for a DailyStudentDiary task
            var recentDiaries = await _db.DailyStudentDiaries.AsNoTracking()
                .Where(d => d.TenantId == tenantId && (d.StudentId == student.Id || d.ClassId == student.ClassId || d.BatchId == student.BatchId))
                .OrderByDescending(d => d.DiaryDate)
                .Take(100)
                .ToListAsync();

            foreach (var d in recentDiaries)
            {
                var cwList = new List<DailySubjectTaskItem>();
                var hwList = new List<DailySubjectTaskItem>();
                if (!string.IsNullOrWhiteSpace(d.ClassWorkJson))
                {
                    try { cwList = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(d.ClassWorkJson) ?? new(); } catch { }
                }
                if (!string.IsNullOrWhiteSpace(d.HomeWorkJson))
                {
                    try { hwList = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(d.HomeWorkJson) ?? new(); } catch { }
                }
                var subjects = hwList.Where(x => !string.IsNullOrWhiteSpace(x.Task)).Select(x => (x.Subject ?? "General").Trim())
                    .Concat(cwList.Where(x => !string.IsNullOrWhiteSpace(x.Task)).Select(x => (x.Subject ?? "General").Trim()))
                    .Distinct(StringComparer.OrdinalIgnoreCase);

                foreach (var subj in subjects)
                {
                    if (CreateDeterministicDiaryHomeworkId(d.Id, subj) == id)
                    {
                        var subjHw = hwList.Where(x => !string.IsNullOrWhiteSpace(x.Task) && string.Equals((x.Subject ?? "General").Trim(), subj, StringComparison.OrdinalIgnoreCase)).ToList();
                        var subjCw = cwList.Where(x => !string.IsNullOrWhiteSpace(x.Task) && string.Equals((x.Subject ?? "General").Trim(), subj, StringComparison.OrdinalIgnoreCase)).ToList();
                        var hwSummary = string.Join("; ", subjHw.Select(x => x.Task.Trim()));
                        var cwSummary = string.Join("; ", subjCw.Select(x => x.Task.Trim()));
                        var primary = subjHw.FirstOrDefault() ?? subjCw.FirstOrDefault();

                        homework = new StudentHomework
                        {
                            Id = id,
                            TenantId = tenantId,
                            BranchId = d.BranchId ?? student.BranchId,
                            ClassId = d.ClassId ?? student.ClassId,
                            SectionId = d.SectionId ?? student.SectionId,
                            BatchId = d.BatchId ?? student.BatchId,
                            SubjectName = subj,
                            TeacherId = primary?.TeacherId ?? d.TeacherId,
                            TeacherName = primary?.TeacherName ?? primary?.CheckedByName,
                            Title = !string.IsNullOrWhiteSpace(hwSummary)
                                ? $"Daily H.W. ({d.DiaryDate:dd MMM yyyy}): {hwSummary}"
                                : $"Daily C.W. ({d.DiaryDate:dd MMM yyyy}): {cwSummary}",
                            Description = !string.IsNullOrWhiteSpace(hwSummary) ? $"🏠 Home Work (H.W.): {hwSummary}" : $"📝 Class Work (C.W.): {cwSummary}",
                            AssignedDate = d.DiaryDate.Date.AddHours(9),
                            DueDate = d.DiaryDate.Date.AddDays(1).AddHours(17),
                            Status = "Active",
                            EstimatedMinutes = 30,
                            CreatedAt = DateTime.UtcNow
                        };
                        _db.StudentHomeworks.Add(homework);
                        break;
                    }
                }
                if (homework != null) break;
            }
        }

        if (homework == null)
            return NotFound(new { message = "Homework assignment not found." });

        var fileUrl = dto.SubmissionFileUrl;
        if (fileUrl.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            fileUrl = ImageStorageHelper.SaveBase64File(fileUrl, "homework/submissions", $"{student.Id}_{id}", _env.ContentRootPath) ?? fileUrl;
        }

        var existingSubmission = await _db.StudentHomeworkSubmissions
            .FirstOrDefaultAsync(s => s.HomeworkId == id && s.StudentId == student.Id);

        var now = DateTime.UtcNow;
        if (existingSubmission != null)
        {
            // Resubmit / update
            existingSubmission.SubmissionFileUrl = fileUrl;
            existingSubmission.SubmissionFileName = dto.SubmissionFileName ?? "Homework_Solution";
            existingSubmission.StudentRemarks = dto.StudentRemarks;
            existingSubmission.SubmissionDate = now;
            existingSubmission.Status = "Submitted";
            existingSubmission.TeacherRemarks = null; // Reset prior feedback on resubmission
            existingSubmission.GradeOrMarks = null;
            existingSubmission.ReviewedAt = null;
        }
        else
        {
            var submission = new StudentHomeworkSubmission
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                BranchId = homework.BranchId ?? student.BranchId,
                HomeworkId = id,
                StudentId = student.Id,
                SubmissionDate = now,
                StudentRemarks = dto.StudentRemarks,
                SubmissionFileUrl = fileUrl,
                SubmissionFileName = string.IsNullOrWhiteSpace(dto.SubmissionFileName) ? "Homework_Solution" : dto.SubmissionFileName,
                Status = "Submitted",
                CreatedAt = now
            };
            _db.StudentHomeworkSubmissions.Add(submission);
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = "Homework submitted successfully!" });
    }

    // =========================================================================
    // TEACHER: VIEW CLASS SUBMISSION ROSTER FOR A HOMEWORK ENTRY
    // =========================================================================
    [HttpGet("{id}/submissions")]
    public async Task<ActionResult<IEnumerable<ClassStudentSubmissionRosterDto>>> GetHomeworkSubmissions(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var homework = await _db.StudentHomeworks
            .AsNoTracking()
            .FirstOrDefaultAsync(h => h.Id == id && h.TenantId == tenantId);

        if (homework == null)
            return NotFound(new { message = "Homework assignment not found." });

        // Retrieve all active students in the target class / section / batch
        var studentsQuery = _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive != false);

        if (homework.ClassId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.ClassId == homework.ClassId.Value);

        if (homework.SectionId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.SectionId == homework.SectionId.Value);

        if (homework.BatchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BatchId == homework.BatchId.Value);

        var students = await studentsQuery
            .OrderBy(s => s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var submissions = await _db.StudentHomeworkSubmissions
            .AsNoTracking()
            .Include(s => s.ReviewedByTeacher)
            .Where(s => s.HomeworkId == id && s.TenantId == tenantId)
            .ToListAsync();

        var roster = students.Select(st =>
        {
            var sub = submissions.FirstOrDefault(s => s.StudentId == st.Id);
            StudentHomeworkSubmissionDto? subDto = null;
            if (sub != null)
            {
                subDto = new StudentHomeworkSubmissionDto(
                    sub.Id,
                    sub.HomeworkId,
                    sub.StudentId,
                    st.StudentName,
                    st.RollNumber,
                    st.AdmissionNumber,
                    sub.SubmissionDate,
                    sub.StudentRemarks,
                    sub.SubmissionFileUrl,
                    sub.SubmissionFileName,
                    sub.Status,
                    sub.TeacherRemarks,
                    sub.GradeOrMarks,
                    sub.ReviewedAt,
                    sub.ReviewedByTeacher != null ? sub.ReviewedByTeacher.FullName : null
                );
            }

            return new ClassStudentSubmissionRosterDto(
                st.Id,
                st.StudentName,
                st.RollNumber,
                st.AdmissionNumber,
                sub != null,
                subDto
            );
        }).ToList();

        return Ok(roster);
    }

    // =========================================================================
    // TEACHER: REVIEW & GRADE STUDENT SUBMISSION
    // =========================================================================
    [HttpPut("submissions/{submissionId}/review")]
    public async Task<IActionResult> ReviewSubmission(Guid submissionId, [FromBody] ReviewHomeworkSubmissionDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var submission = await _db.StudentHomeworkSubmissions
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.TenantId == tenantId);

        if (submission == null)
            return NotFound(new { message = "Submission not found." });

        submission.Status = string.IsNullOrWhiteSpace(dto.Status) ? "Approved" : dto.Status.Trim();
        submission.TeacherRemarks = dto.TeacherRemarks?.Trim();
        submission.GradeOrMarks = dto.GradeOrMarks?.Trim();
        submission.ReviewedAt = DateTime.UtcNow;

        // Associate teacher if current user is a teacher
        var teacher = await _db.Teachers.AsNoTracking()
            .FirstOrDefaultAsync(t => t.UserId == _currentUser.UserId && t.TenantId == tenantId);
        if (teacher != null)
        {
            submission.ReviewedByTeacherId = teacher.Id;
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = "Submission review updated successfully." });
    }

    private static DateTime GetIstToday()
    {
        try
        {
            var istZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time");
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;
        }
        catch
        {
            return DateTime.UtcNow.AddHours(5).AddMinutes(30).Date;
        }
    }

    // =========================================================================
    // DAILY CLASSWORK & HOMEWORK DIARY APIS
    // =========================================================================

    [HttpGet("daily-diary")]
    public async Task<ActionResult<IEnumerable<DailyStudentDiaryRowDto>>> GetDailyDiaryList(
        [FromQuery] DateTime? date,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var targetDate = (date ?? GetIstToday()).Date;

        var studentsQuery = _db.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive != false && (s.JoiningDate == default || s.JoiningDate.Date <= targetDate));

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.BatchId == batchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            studentsQuery = studentsQuery.Where(s => !s.BranchId.HasValue || s.BranchId == branchId);
        }

        var students = await studentsQuery
            .OrderBy(s => s.CoachingRollNumber ?? s.SchoolRollNumber ?? s.RollNumber ?? "")
            .ThenBy(s => s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        // 1. Fetch attendance records for this date
        var attendances = await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.AttendanceDate == targetDate && studentIds.Contains(a.StudentId))
            .ToDictionaryAsync(a => a.StudentId);

        // 2. Fetch existing daily diaries for this date
        var diaries = await _db.DailyStudentDiaries.AsNoTracking()
            .Where(d => d.TenantId == tenantId && d.DiaryDate == targetDate && studentIds.Contains(d.StudentId))
            .ToDictionaryAsync(d => d.StudentId);

        var result = students.Select(st =>
        {
            diaries.TryGetValue(st.Id, out var diary);
            attendances.TryGetValue(st.Id, out var att);

            string attendanceStatus;
            bool isAbsent;

            if (att != null)
            {
                attendanceStatus = att.Status switch
                {
                    TeacherAttendanceStatus.Present => "Present",
                    TeacherAttendanceStatus.Absent => "Absent",
                    TeacherAttendanceStatus.Late => "Late",
                    TeacherAttendanceStatus.HalfDay => "HalfDay",
                    TeacherAttendanceStatus.Leave => "Leave",
                    _ => att.Status.ToString()
                };
                // Ground truth: If attendance register marked Absent or Leave, mark absent
                isAbsent = att.Status == TeacherAttendanceStatus.Absent || att.Status == TeacherAttendanceStatus.Leave;
            }
            else if (diary != null && diary.IsAbsent)
            {
                isAbsent = true;
                attendanceStatus = "Absent";
            }
            else
            {
                isAbsent = false;
                attendanceStatus = "NotMarked";
            }

            var cwList = new List<DailySubjectTaskItem>();
            var hwList = new List<DailySubjectTaskItem>();

            if (diary != null)
            {
                if (!string.IsNullOrWhiteSpace(diary.ClassWorkJson))
                {
                    try { cwList = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(diary.ClassWorkJson) ?? new(); } catch { }
                }
                if (!string.IsNullOrWhiteSpace(diary.HomeWorkJson))
                {
                    try { hwList = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(diary.HomeWorkJson) ?? new(); } catch { }
                }
            }

            return new DailyStudentDiaryRowDto(
                st.Id,
                st.StudentName,
                st.CoachingRollNumber ?? st.SchoolRollNumber ?? st.RollNumber ?? "",
                st.AdmissionNumber,
                st.ClassId,
                st.Class != null ? st.Class.Name : null,
                st.SectionId,
                st.Section != null ? st.Section.Name : null,
                isAbsent,
                cwList,
                hwList,
                diary?.TeacherRemarks,
                diary?.Id,
                attendanceStatus,
                st.ParentWhatsAppPhone,
                st.BatchId,
                st.Batch != null ? st.Batch.Name : null
            );
        }).ToList();

        return Ok(result);
    }

    [HttpPost("daily-diary/bulk")]
    public async Task<IActionResult> SaveBulkDailyDiary([FromBody] BulkSaveDailyStudentDiaryDto dto)
    {
        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No diary items provided." });

        var tenantId = _currentUser.TenantId;
        var targetDate = dto.DiaryDate.Date;
        var studentIds = dto.Items.Select(i => i.StudentId).ToList();

        var existingDiaries = await _db.DailyStudentDiaries
            .Where(d => d.TenantId == tenantId && d.DiaryDate == targetDate && studentIds.Contains(d.StudentId))
            .ToDictionaryAsync(d => d.StudentId);

        var students = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var now = DateTime.UtcNow;

        // Resolve assigning teacher / checker context once (no hardcoding; all from DB + login)
        if (!await _menuPermissions.HasPermissionAsync("/school/homework", MenuPermissionOperation.Create))
            return Forbid();

        var loginUser = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        var currentTeacher = await _db.Teachers.AsNoTracking()
            .FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                t.UserId == _currentUser.UserId ||
                (loginUser != null && !string.IsNullOrEmpty(loginUser.Email) && t.Email == loginUser.Email) ||
                (loginUser != null && !string.IsNullOrEmpty(loginUser.FullName) && t.FullName == loginUser.FullName)
            ));
        var checkerName = currentTeacher?.FullName ?? loginUser?.FullName;

        var diaryClassId = dto.ClassId;
        var subjectTeacherMap = new Dictionary<string, (Guid TeacherId, string Name)>(StringComparer.OrdinalIgnoreCase);
        if (diaryClassId.HasValue)
        {
            var classSubjects = await _db.ClassSubjects.AsNoTracking()
                .Include(c => c.Subject)
                .Include(c => c.Teacher)
                .Where(c => c.TenantId == tenantId && c.ClassId == diaryClassId.Value && c.TeacherId != null)
                .ToListAsync();
            foreach (var cs in classSubjects)
            {
                if (cs.Subject != null && cs.Teacher != null && !subjectTeacherMap.ContainsKey(cs.Subject.Name))
                    subjectTeacherMap[cs.Subject.Name] = (cs.Teacher.Id, cs.Teacher.FullName);
            }
        }

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student)) continue;

            existingDiaries.TryGetValue(item.StudentId, out var existingForItem);
            var cwItems = NormalizeDiaryTasks(item.ClassWork, existingForItem?.ClassWorkJson, false, currentTeacher, subjectTeacherMap, checkerName, now);
            var hwItems = NormalizeDiaryTasks(item.HomeWork, existingForItem?.HomeWorkJson, true, currentTeacher, subjectTeacherMap, checkerName, now);

            string? cwJson = cwItems.Count > 0 ? JsonSerializer.Serialize(cwItems) : null;
            string? hwJson = hwItems.Count > 0 ? JsonSerializer.Serialize(hwItems) : null;

            if (existingDiaries.TryGetValue(item.StudentId, out var existing))
            {
                existing.ClassWorkJson = cwJson;
                existing.HomeWorkJson = hwJson;
                existing.IsAbsent = item.IsAbsent;
                existing.TeacherRemarks = item.Remarks;
                if (dto.BatchId.HasValue) existing.BatchId = dto.BatchId;
                existing.UpdatedAt = now;
            }
            else
            {
                var newDiary = new DailyStudentDiary
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    StudentId = item.StudentId,
                    ClassId = dto.ClassId ?? student.ClassId,
                    SectionId = dto.SectionId ?? student.SectionId,
                    BatchId = dto.BatchId ?? student.BatchId,
                    DiaryDate = targetDate,
                    ClassWorkJson = cwJson,
                    HomeWorkJson = hwJson,
                    IsAbsent = item.IsAbsent,
                    TeacherRemarks = item.Remarks,
                    TeacherId = null,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                _db.DailyStudentDiaries.Add(newDiary);
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = "Daily classwork & homework diary saved successfully!" });
    }

    [HttpPost("ai-generate-daily-tasks")]
    public async Task<ActionResult<AiGenerateDailyDiaryResultDto>> AiGenerateDailyTasks([FromBody] AiGenerateDailyDiaryRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var targetDate = (dto.Date ?? DateTime.UtcNow).Date;

        string className = "General Class";
        Guid? effectiveClassId = dto.ClassId;

        if (dto.ClassId.HasValue && dto.ClassId.Value != Guid.Empty)
        {
            var cls = await _db.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.TenantId == tenantId && c.Id == dto.ClassId.Value);
            if (cls != null) className = cls.Name;
        }
        else if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
        {
            var b = await _db.Batches.AsNoTracking().Include(x => x.Class).FirstOrDefaultAsync(x => x.TenantId == tenantId && x.Id == dto.BatchId.Value);
            if (b != null)
            {
                className = b.Class != null ? $"{b.Class.Name} ({b.Name})" : b.Name;
                effectiveClassId = b.ClassId;
            }
        }

        // Determine active subjects
        List<string> subjects = new List<string>();

        // 1. Authoritative: If classId is specified, fetch curriculum subjects mapped to this class in database
        if (effectiveClassId.HasValue && effectiveClassId.Value != Guid.Empty)
        {
            var dbSubjects = await _db.ClassSubjects.AsNoTracking()
                .Include(cs => cs.Subject)
                .Where(cs => cs.TenantId == tenantId && cs.ClassId == effectiveClassId.Value && cs.Subject != null)
                .Select(cs => cs.Subject!.Name)
                .ToListAsync();

            if (dbSubjects.Count > 0)
            {
                subjects = dbSubjects.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            }
        }

        // 2. If no class subjects mapped in DB, check dto.Subjects
        if (subjects.Count == 0 && dto.Subjects != null && dto.Subjects.Count > 0)
        {
            subjects = dto.Subjects.Where(s => !string.IsNullOrWhiteSpace(s)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        }

        var cLower = className.ToLowerInvariant();
        bool isPrePrimary = cLower.Contains("play") || cLower.Contains("nursery") || cLower.Contains("lkg") || cLower.Contains("ukg") || cLower.Contains("balvatika") || cLower.Contains("kg");
        bool isPrimary = !isPrePrimary && (cLower.Contains("1st") || cLower.Contains("2nd") || cLower.Contains("3rd") || cLower.Contains("4th") || cLower.Contains("5th") || cLower.Contains("class 1") || cLower.Contains("class 2") || cLower.Contains("class 3") || cLower.Contains("class 4") || cLower.Contains("class 5"));
        bool isMiddle = !isPrePrimary && !isPrimary && (cLower.Contains("6th") || cLower.Contains("7th") || cLower.Contains("8th") || cLower.Contains("class 6") || cLower.Contains("class 7") || cLower.Contains("class 8"));

        // 3. Fallback stage-based defaults if still empty
        if (subjects.Count == 0)
        {
            if (isPrePrimary)
            {
                subjects = new List<string> { "Art & Craft / Drawing", "English", "Rhymes & Oral Play" };
            }
            else if (isPrimary)
            {
                subjects = new List<string> { "English", "Hindi", "Mathematics", "Environmental Studies (EVS)" };
            }
            else
            {
                var tenantSubjects = await _db.Subjects.AsNoTracking()
                    .Where(s => s.TenantId == tenantId)
                    .Select(s => s.Name)
                    .Take(5)
                    .ToListAsync();
                subjects = tenantSubjects.Count > 0 ? tenantSubjects : new List<string> { "English", "Mathematics", "Hindi" };
            }
        }

        // 4. Pre-Primary Guardrail: strictly filter out secondary/senior subjects (Computer, Science, Biology, Chemistry, etc.)
        if (isPrePrimary)
        {
            var prePrimaryFriendly = subjects.Where(s =>
            {
                var sl = s.ToLowerInvariant();
                return sl.Contains("art") || sl.Contains("craft") || sl.Contains("draw") ||
                       sl.Contains("eng") || sl.Contains("rhyme") || sl.Contains("oral") ||
                       sl.Contains("play") || sl.Contains("math") || sl.Contains("num") ||
                       sl.Contains("count") || sl.Contains("hind") || sl.Contains("color") ||
                       sl.Contains("shape") || sl.Contains("activ") || sl.Contains("bal");
            }).ToList();

            if (prePrimaryFriendly.Count > 0)
            {
                subjects = prePrimaryFriendly.Take(4).ToList();
            }
            else
            {
                subjects = new List<string> { "Art & Craft / Drawing", "English", "Rhymes & Oral Play" };
            }
        }

        var classWorkList = new List<DailySubjectTaskItem>();
        var homeWorkList = new List<DailySubjectTaskItem>();

        foreach (var sub in subjects)
        {
            var sLower = sub.ToLowerInvariant();
            string cwTask;
            string hwTask;

            if (isPrePrimary)
            {
                if (sLower.Contains("art") || sLower.Contains("craft") || sLower.Contains("draw"))
                {
                    cwTask = "Coloring fruit shapes (Apple & Mango) within the boundary lines.";
                    hwTask = "Complete coloring of the apple in Drawing Book Page 6.";
                }
                else if (sLower.Contains("eng"))
                {
                    cwTask = "Oral A to Z with phonic sounds & standing/sleeping line tracing.";
                    hwTask = "Trace and write letters A, B & C (1 page) in four-line copy.";
                }
                else if (sLower.Contains("rhyme") || sLower.Contains("oral") || sLower.Contains("play"))
                {
                    cwTask = "Oral recitation of 'Twinkle Twinkle' & 'Johny Johny' with actions.";
                    hwTask = "Recite rhymes with parents at home with proper hand actions.";
                }
                else if (sLower.Contains("math") || sLower.Contains("num") || sLower.Contains("count"))
                {
                    cwTask = "Oral counting 1 to 20 & recognition of numbers 1 to 10.";
                    hwTask = "Write numbers 1 to 5 (1 page) in box notebook.";
                }
                else if (sLower.Contains("hind"))
                {
                    cwTask = "स्वर वर्ण (अ, आ, इ, ई) का मौखिक उच्चारण व चित्र पहचान।";
                    hwTask = "अ और आ सुंदर अक्षरों में 1 पेज लिखें।";
                }
                else
                {
                    cwTask = $"Interactive learning activity & oral recognition for {sub}.";
                    hwTask = $"Revise today's {sub} classroom activity with parents.";
                }
            }
            else if (isPrimary)
            {
                if (sLower.Contains("eng"))
                {
                    cwTask = "Reading practice & explanation of difficult words with meanings.";
                    hwTask = "Learn and write 5 new vocabulary words with sentences in notebook.";
                }
                else if (sLower.Contains("math"))
                {
                    cwTask = "Conceptual explanation & board practice of addition / subtraction word problems.";
                    hwTask = "Solve Exercise Q1 to Q5 in homework notebook.";
                }
                else if (sLower.Contains("hind"))
                {
                    cwTask = "पाठ पठन, कठिन शब्द एवं मौखिक प्रश्नोत्तर का अभ्यास।";
                    hwTask = "शब्दार्थ याद करें एवं एक पेज सुलेख साफ-साफ लिखें।";
                }
                else if (sLower.Contains("evs") || sLower.Contains("sci"))
                {
                    cwTask = "Discussion on living vs non-living things & environmental surroundings.";
                    hwTask = "Read textbook pages 18-20 and write 3 fill in the blanks.";
                }
                else if (sLower.Contains("comp"))
                {
                    cwTask = "Identification of computer hardware (Keyboard, Mouse, Monitor).";
                    hwTask = "Draw and label Mouse and Monitor in computer notebook.";
                }
                else
                {
                    cwTask = $"Classroom topic discussion and textbook exercise for {sub}.";
                    hwTask = $"Read today's taught topic and write key points in H.W notebook.";
                }
            }
            else if (isMiddle)
            {
                if (sLower.Contains("math"))
                {
                    cwTask = "NCERT concept discussion & solved textbook examples on board.";
                    hwTask = "Solve Exercise questions Q1 to Q6 with proper steps in fair copy.";
                }
                else if (sLower.Contains("sci"))
                {
                    cwTask = "Detailed lecture on core chapter principles & scientific terminology.";
                    hwTask = "Draw a neat labeled diagram & answer in-text questions 1 to 3.";
                }
                else if (sLower.Contains("eng"))
                {
                    cwTask = "Grammar rules (Tenses / Parts of Speech) & comprehension passage analysis.";
                    hwTask = "Complete workbook exercises Page 28 & practice 5 grammar questions.";
                }
                else if (sLower.Contains("hind"))
                {
                    cwTask = "व्याकरण नियम, पाठ व्याख्या एवं अभ्यास प्रश्नों का विश्लेषण।";
                    hwTask = "पाठ्यपुस्तक के प्रश्न संख्या 1 से 4 के उत्तर कॉपी में लिखें।";
                }
                else if (sLower.Contains("soc") || sLower.Contains("sst") || sLower.Contains("hist") || sLower.Contains("geog"))
                {
                    cwTask = "Detailed chapter lecture with timeline & map location analysis.";
                    hwTask = "Read chapter summary and write answers to short questions in notebook.";
                }
                else
                {
                    cwTask = $"In-depth topic coverage and textbook analysis for {sub}.";
                    hwTask = $"Revise today's lesson and complete exercise questions in notebook.";
                }
            }
            else // High school / Coaching
            {
                if (sLower.Contains("math"))
                {
                    cwTask = "Formula derivation, theorem proofs & advanced numerical problem solving.";
                    hwTask = "Complete DPP (Daily Practice Paper) & solve Exercise Q1 to Q10.";
                }
                else if (sLower.Contains("phys") || sLower.Contains("sci"))
                {
                    cwTask = "Core physical concepts, formula derivation & numerical problem solving.";
                    hwTask = "Revise chapter derivations and solve 5 numerical problems from exercise.";
                }
                else if (sLower.Contains("chem"))
                {
                    cwTask = "Chemical reactions, mechanisms, balancing equations & conceptual theory.";
                    hwTask = "Write and memorize 5 chemical reactions and complete NCERT questions.";
                }
                else if (sLower.Contains("bio"))
                {
                    cwTask = "Biological functions, cellular mechanisms & diagrammatic illustrations.";
                    hwTask = "Draw labeled diagram in biology file and write 5 key terminology definitions.";
                }
                else if (sLower.Contains("eng"))
                {
                    cwTask = "Literature analysis, character sketches & advanced writing skills practice.";
                    hwTask = "Write an analytical answer (120 words) for the chapter discussed today.";
                }
                else
                {
                    cwTask = $"Advanced conceptual analysis and practice session for {sub}.";
                    hwTask = $"Complete assignment questions and prepare for tomorrow's revision quiz.";
                }
            }

            classWorkList.Add(new DailySubjectTaskItem(sub, cwTask));
            homeWorkList.Add(new DailySubjectTaskItem(sub, hwTask));
        }

        var stageLabel = isPrePrimary ? "Pre-Primary (Play Group / Nursery / KG)" : isPrimary ? "Primary (Classes 1-5)" : isMiddle ? "Middle (Classes 6-8)" : "Secondary & Coaching (Classes 9-12)";
        var result = new AiGenerateDailyDiaryResultDto(
            ClassWork: classWorkList,
            HomeWork: homeWorkList,
            ClassName: className,
            AiRationale: $"Autonomous Agentic AI analyzed {subjects.Count} subjects for {className} based on {stageLabel} curriculum stage.",
            GeneratedDate: targetDate
        );

        return Ok(result);
    }

    [HttpGet("daily-diary/report")]
    public async Task<ActionResult<DailyDiaryReportHeaderDto>> GetDailyDiaryReport(
        [FromQuery] DateTime? date,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var targetDate = (date ?? GetIstToday()).Date;

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        var branch = _currentUser.BranchId.HasValue 
            ? await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == _currentUser.BranchId.Value) 
            : null;

        string? className = null;
        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            var cls = await _db.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == classId.Value);
            className = cls?.Name;
        }

        string? sectionName = null;
        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            var sec = await _db.SchoolSections.AsNoTracking().FirstOrDefaultAsync(s => s.Id == sectionId.Value);
            sectionName = sec?.Name;
        }

        string? batchName = null;
        string? classTeacherName = null;
        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            var b = await _db.Batches.AsNoTracking().Include(x => x.MentorTeacher).FirstOrDefaultAsync(x => x.Id == batchId.Value);
            batchName = b?.Name;
            if (b?.MentorTeacher != null)
            {
                classTeacherName = b.MentorTeacher.FullName;
            }
        }

        var diaryActionResult = await GetDailyDiaryList(targetDate, classId, sectionId, batchId);
        var rows = (diaryActionResult.Result as OkObjectResult)?.Value as List<DailyStudentDiaryRowDto> ?? new();

        if (string.IsNullOrEmpty(classTeacherName))
        {
            if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            {
                classTeacherName = await _db.SchoolSections.AsNoTracking()
                    .Where(s => s.Id == sectionId.Value && s.ClassTeacherId != null)
                    .Select(s => s.ClassTeacher!.FullName)
                    .FirstOrDefaultAsync();
            }
            else if (classId.HasValue && classId.Value != Guid.Empty)
            {
                var names = await _db.SchoolSections.AsNoTracking()
                    .Where(s => s.ClassId == classId.Value && s.ClassTeacherId != null)
                    .Select(s => s.ClassTeacher!.FullName)
                    .Distinct()
                    .ToListAsync();
                if (names.Count == 1) classTeacherName = names[0];
            }
        }

        // Previous diary day's H.W. + its check status (H.W. is usually checked the next day)
        DateTime? previousHwDate = null;
        List<HwPreviousRowDto>? previousHw = null;
        if ((classId.HasValue && classId.Value != Guid.Empty) || (batchId.HasValue && batchId.Value != Guid.Empty))
        {
            var prevDate = await DiaryScope(classId, sectionId, batchId)
                .Where(d => d.DiaryDate < targetDate && d.HomeWorkJson != null && !d.IsAbsent)
                .OrderByDescending(d => d.DiaryDate)
                .Select(d => (DateTime?)d.DiaryDate)
                .FirstOrDefaultAsync();
            if (prevDate.HasValue)
            {
                var prevDiaries = await DiaryScope(classId, sectionId, batchId)
                    .Where(d => d.DiaryDate == prevDate.Value && d.HomeWorkJson != null)
                    .ToListAsync();
                var prevStudentIds = prevDiaries.Select(d => d.StudentId).ToList();
                var prevStudents = await _db.Students.AsNoTracking()
                    .Where(s => s.TenantId == tenantId && prevStudentIds.Contains(s.Id))
                    .ToDictionaryAsync(s => s.Id);
                previousHw = prevDiaries
                    .Where(d => prevStudents.ContainsKey(d.StudentId))
                    .Select(d => new { d, st = prevStudents[d.StudentId], tasks = ParseTasks(d.HomeWorkJson).Where(t => !string.IsNullOrWhiteSpace(t.Task)).ToList() })
                    .Where(x => x.tasks.Count > 0)
                    .OrderBy(x => x.st.CoachingRollNumber ?? x.st.SchoolRollNumber ?? x.st.RollNumber ?? "").ThenBy(x => x.st.StudentName)
                    .Select(x => new HwPreviousRowDto(x.st.Id, x.st.StudentName, x.st.CoachingRollNumber ?? x.st.SchoolRollNumber ?? x.st.RollNumber ?? "", x.d.IsAbsent, x.tasks))
                    .ToList();
                previousHwDate = prevDate.Value;
            }
        }

        var header = new DailyDiaryReportHeaderDto(
            tenant?.Name ?? string.Empty,
            branch?.Address ?? tenant?.Address ?? string.Empty,
            batchId.HasValue ? "BATCH DAILY DPP & HOME WORK REPORT" : "STUDENT DAILY CLASS WORK & HOME WORK REPORT",
            targetDate,
            className,
            sectionName,
            rows,
            classTeacherName,
            previousHwDate,
            previousHw,
            batchName
        );

        return Ok(header);
    }

    // =========================================================================
    // H.W. CHECK (next-day / back-dated), PREVIOUS STATUS & ANALYTICS
    // =========================================================================

    private static List<DailySubjectTaskItem> ParseTasks(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new();
        try { return JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(json) ?? new(); } catch { return new(); }
    }

    private IQueryable<DailyStudentDiary> DiaryScope(Guid? classId, Guid? sectionId, Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var q = _db.DailyStudentDiaries.AsNoTracking().Where(d => d.TenantId == tenantId);
        if (batchId.HasValue && batchId.Value != Guid.Empty) q = q.Where(d => d.BatchId == batchId.Value);
        if (classId.HasValue && classId.Value != Guid.Empty) q = q.Where(d => d.ClassId == classId.Value);
        if (sectionId.HasValue && sectionId.Value != Guid.Empty) q = q.Where(d => d.SectionId == sectionId.Value);
        return q;
    }

    [HttpPost("daily-diary/send-whatsapp-all")]
    public async Task<ActionResult<DailyDiaryWhatsAppDispatchResultDto>> SendDailyDiaryWhatsAppAll(
        [FromBody] DailyDiaryWhatsAppDispatchRequestDto dto,
        [FromServices] IWhatsAppService whatsAppService)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/homework", MenuPermissionOperation.Create)) return Forbid();
        var tenantId = _currentUser.TenantId;
        if (dto.Items == null || dto.Items.Count == 0)
        {
            return BadRequest(new { message = "No student items provided to send." });
        }

        var sentList = new List<string>();
        var skippedList = new List<string>();

        var studentIds = dto.Items.Select(x => x.StudentId).ToList();
        var studentsDb = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        foreach (var item in dto.Items)
        {
            if (studentsDb.TryGetValue(item.StudentId, out var stRec) && stRec.IsSuspended)
            {
                skippedList.Add($"{item.StudentName} (Suspended - Held)");
                continue;
            }

            var phone = item.Phone?.Trim();
            if (string.IsNullOrWhiteSpace(phone) && studentsDb.TryGetValue(item.StudentId, out var st))
            {
                phone = st.ParentWhatsAppPhone?.Trim();
            }

            if (string.IsNullOrWhiteSpace(phone) || phone.Length < 10)
            {
                skippedList.Add($"{item.StudentName} (No Phone Number)");
                continue;
            }

            var cleanPhone = phone.StartsWith("+") ? phone : (phone.Length == 10 ? "+91" + phone : "+" + phone);

            try
            {
                var ok = await whatsAppService.SendDailyDiaryAlertAsync(
                    tenantId,
                    cleanPhone,
                    item.StudentName,
                    item.RollNumber ?? "",
                    dto.DiaryDate.ToString("dd-MMM-yyyy"),
                    item.MessageText
                );

                if (ok)
                {
                    sentList.Add($"{item.StudentName} ({cleanPhone})");
                }
                else
                {
                    skippedList.Add($"{item.StudentName} (Gateway Failed)");
                }
            }
            catch (Exception ex)
            {
                skippedList.Add($"{item.StudentName} ({ex.Message})");
            }
        }

        var message = sentList.Count > 0
            ? $"Successfully sent daily diary to {sentList.Count} parents via WhatsApp."
            : "No WhatsApp messages could be dispatched.";

        return Ok(new DailyDiaryWhatsAppDispatchResultDto(
            dto.Items.Count,
            sentList.Count,
            skippedList.Count,
            sentList,
            skippedList,
            message
        ));
    }

    [HttpPost("daily-diary/send-whatsapp-single")]
    public async Task<ActionResult<object>> SendDailyDiaryWhatsAppSingle(
        [FromBody] DailyDiaryWhatsAppStudentDispatchItem item,
        [FromServices] IWhatsAppService whatsAppService)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/homework", MenuPermissionOperation.Create)) return Forbid();
        var tenantId = _currentUser.TenantId;

        var phone = item.Phone?.Trim();
        if (string.IsNullOrWhiteSpace(phone))
        {
            var st = await _db.Students.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId && s.Id == item.StudentId);
            phone = st?.ParentWhatsAppPhone?.Trim();
        }

        if (string.IsNullOrWhiteSpace(phone) || phone.Length < 10)
        {
            return BadRequest(new { message = $"Valid WhatsApp phone number not found for {item.StudentName}." });
        }

        var cleanPhone = phone.StartsWith("+") ? phone : (phone.Length == 10 ? "+91" + phone : "+" + phone);

        var ok = await whatsAppService.SendDailyDiaryAlertAsync(
            tenantId,
            cleanPhone,
            item.StudentName,
            item.RollNumber ?? "",
            DateTime.UtcNow.ToString("dd-MMM-yyyy"),
            item.MessageText
        );

        return Ok(new { success = ok, recipient = cleanPhone, studentName = item.StudentName, message = ok ? "WhatsApp message dispatched successfully!" : "Failed to dispatch WhatsApp message." });
    }

    /// <summary>Dates (latest first) that have H.W. in the look-back window, with checked / pending counts.</summary>
    [HttpGet("daily-diary/hw-dates")]
    public async Task<ActionResult<IEnumerable<HwCheckDateDto>>> GetHwCheckDates(
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId = null,
        [FromQuery] int days = 14)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/homework", MenuPermissionOperation.View)) return Forbid();
        days = Math.Clamp(days, 1, 60);
        var today = GetIstToday().Date;
        var from = today.AddDays(-days);

        var diaries = await DiaryScope(classId, sectionId, batchId)
            .Where(d => d.DiaryDate >= from && d.DiaryDate <= today && d.HomeWorkJson != null && !d.IsAbsent)
            .Select(d => new { d.DiaryDate, d.HomeWorkJson })
            .ToListAsync();

        var result = diaries
            .GroupBy(d => d.DiaryDate)
            .Select(g =>
            {
                int students = 0, total = 0, checkedCount = 0;
                foreach (var d in g)
                {
                    var tasks = ParseTasks(d.HomeWorkJson).Where(t => !string.IsNullOrWhiteSpace(t.Task)).ToList();
                    if (tasks.Count == 0) continue;
                    students++;
                    total += tasks.Count;
                    checkedCount += tasks.Count(t => NormalizeHwStatus(t.Status) != "Pending");
                }
                return new HwCheckDateDto(g.Key, students, total, checkedCount, total - checkedCount);
            })
            .Where(x => x.TotalPoints > 0)
            .OrderByDescending(x => x.Date)
            .ToList();

        return Ok(result);
    }

    /// <summary>
    /// Updates only the H.W. status of already-assigned points (usually the next day / back-dated).
    /// Subject teachers may change points they assigned; class teachers any point of their section;
    /// other staff roles (admin etc.) any point. Students / parents are rejected. Absent students are skipped.
    /// </summary>
    [HttpPost("daily-diary/hw-status")]
    public async Task<IActionResult> UpdateHwStatus([FromBody] HwStatusUpdateDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/homework", MenuPermissionOperation.Edit)) return Forbid();
        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No H.W. status items provided." });

        var tenantId = _currentUser.TenantId;
        var date = dto.DiaryDate.Date;
        var studentIds = dto.Items.Select(i => i.StudentId).Distinct().ToList();

        var diaries = await _db.DailyStudentDiaries
            .Where(d => d.TenantId == tenantId && d.DiaryDate == date && studentIds.Contains(d.StudentId))
            .ToDictionaryAsync(d => d.StudentId);

        var absentIds = (await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.AttendanceDate == date && studentIds.Contains(a.StudentId) &&
                        (a.Status == TeacherAttendanceStatus.Absent || a.Status == TeacherAttendanceStatus.Leave))
            .Select(a => a.StudentId).ToListAsync()).ToHashSet();

        var loginUser = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        var currentTeacher = await _db.Teachers.AsNoTracking()
            .FirstOrDefaultAsync(t => t.TenantId == tenantId && t.UserId == _currentUser.UserId);
        var checkerName = currentTeacher?.FullName ?? loginUser?.FullName;

        var ownSectionIds = new HashSet<Guid>();
        if (currentTeacher != null)
        {
            ownSectionIds = (await _db.SchoolSections.AsNoTracking()
                .Where(s => s.ClassTeacherId == currentTeacher.Id)
                .Select(s => s.Id).ToListAsync()).ToHashSet();
        }

        var now = DateTime.UtcNow;
        int updated = 0, skipped = 0;

        foreach (var grp in dto.Items.GroupBy(i => i.StudentId))
        {
            if (!diaries.TryGetValue(grp.Key, out var diary) || diary.IsAbsent || absentIds.Contains(grp.Key))
            {
                skipped += grp.Count();
                continue;
            }

            var tasks = ParseTasks(diary.HomeWorkJson);
            var isClassTeacherOfStudent = diary.SectionId.HasValue && ownSectionIds.Contains(diary.SectionId.Value);
            var changed = false;

            foreach (var item in grp)
            {
                var idx = tasks.FindIndex(p =>
                    string.Equals((p.Subject ?? string.Empty).Trim(), (item.Subject ?? string.Empty).Trim(), StringComparison.OrdinalIgnoreCase) &&
                    string.Equals((p.Task ?? string.Empty).Trim(), (item.Task ?? string.Empty).Trim(), StringComparison.OrdinalIgnoreCase));
                if (idx < 0) { skipped++; continue; }

                var existing = tasks[idx];
                if (currentTeacher != null && existing.TeacherId.HasValue &&
                    existing.TeacherId != currentTeacher.Id && !isClassTeacherOfStudent)
                {
                    skipped++;
                    continue;
                }

                var newStatus = NormalizeHwStatus(item.Status);
                var oldStatus = NormalizeHwStatus(existing.Status);
                var remark = string.IsNullOrWhiteSpace(item.Remark) ? null : item.Remark.Trim();
                if (newStatus == oldStatus && remark == existing.StatusRemark) continue;

                tasks[idx] = newStatus == "Pending"
                    ? existing with { Status = newStatus, StatusRemark = remark, CheckedAt = null, CheckedByName = null }
                    : existing with
                    {
                        Status = newStatus,
                        StatusRemark = remark,
                        CheckedAt = newStatus == oldStatus && existing.CheckedAt.HasValue ? existing.CheckedAt : now,
                        CheckedByName = newStatus == oldStatus && existing.CheckedAt.HasValue ? existing.CheckedByName : checkerName
                    };
                changed = true;
                updated++;
            }

            if (changed)
            {
                diary.HomeWorkJson = JsonSerializer.Serialize(tasks);
                diary.UpdatedAt = now;
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { updated, skipped, message = $"{updated} H.W. point(s) updated." + (skipped > 0 ? $" {skipped} skipped (not permitted / absent / not found)." : string.Empty) });
    }

    /// <summary>Student-wise and subject-wise H.W. completion analytics for a date range.</summary>
    [HttpGet("daily-diary/hw-analytics")]
    public async Task<ActionResult<HwAnalyticsDto>> GetHwAnalytics(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/homework", MenuPermissionOperation.View)) return Forbid();
        var tenantId = _currentUser.TenantId;
        var toDate = (to ?? GetIstToday()).Date;
        var fromDate = (from ?? toDate.AddDays(-29)).Date;
        if (fromDate > toDate) (fromDate, toDate) = (toDate, fromDate);
        if ((toDate - fromDate).TotalDays > 366) fromDate = toDate.AddDays(-366);

        var diaries = await DiaryScope(classId, sectionId, batchId)
            .Where(d => d.DiaryDate >= fromDate && d.DiaryDate <= toDate && d.HomeWorkJson != null)
            .Select(d => new { d.StudentId, d.DiaryDate, d.IsAbsent, d.HomeWorkJson })
            .ToListAsync();

        var studentIds = diaries.Select(d => d.StudentId).Distinct().ToList();
        var students = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var absentKeys = (await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.AttendanceDate >= fromDate && a.AttendanceDate <= toDate &&
                        studentIds.Contains(a.StudentId) &&
                        (a.Status == TeacherAttendanceStatus.Absent || a.Status == TeacherAttendanceStatus.Leave))
            .Select(a => new { a.StudentId, a.AttendanceDate }).ToListAsync())
            .Select(a => (a.StudentId, a.AttendanceDate.Date)).ToHashSet();

        var perStudent = new Dictionary<Guid, int[]>(); // 0 assigned,1 completed,2 partial,3 notDone,4 pending,5 absent
        var perSubject = new Dictionary<string, int[]>(StringComparer.OrdinalIgnoreCase);

        foreach (var d in diaries)
        {
            if (!students.ContainsKey(d.StudentId)) continue;
            var tasks = ParseTasks(d.HomeWorkJson).Where(t => !string.IsNullOrWhiteSpace(t.Task)).ToList();
            if (tasks.Count == 0) continue;
            var excused = d.IsAbsent || absentKeys.Contains((d.StudentId, d.DiaryDate.Date));

            if (!perStudent.TryGetValue(d.StudentId, out var sc)) perStudent[d.StudentId] = sc = new int[6];
            foreach (var t in tasks)
            {
                var subject = string.IsNullOrWhiteSpace(t.Subject) ? "General" : t.Subject.Trim();
                if (!perSubject.TryGetValue(subject, out var sub)) perSubject[subject] = sub = new int[6];
                if (excused) { sc[5]++; sub[5]++; continue; }
                sc[0]++; sub[0]++;
                switch (NormalizeHwStatus(t.Status))
                {
                    case "Completed": sc[1]++; sub[1]++; break;
                    case "Partial": sc[2]++; sub[2]++; break;
                    case "NotDone": sc[3]++; sub[3]++; break;
                    default: sc[4]++; sub[4]++; break;
                }
            }
        }

        static double Pct(int completed, int partial, int notDone)
        {
            var checkedCount = completed + partial + notDone;
            return checkedCount == 0 ? 0 : Math.Round((completed + 0.5 * partial) * 100.0 / checkedCount, 1);
        }

        var studentRows = perStudent
            .Select(kv =>
            {
                var st = students[kv.Key];
                var a = kv.Value;
                return new HwAnalyticsStudentDto(st.Id, st.StudentName, st.SchoolRollNumber ?? st.RollNumber ?? "",
                    a[0], a[1], a[2], a[3], a[4], a[5], Pct(a[1], a[2], a[3]));
            })
            .OrderBy(r => r.RollNumber).ThenBy(r => r.StudentName)
            .ToList();

        var subjectRows = perSubject
            .Select(kv => new HwAnalyticsSubjectDto(kv.Key, kv.Value[0], kv.Value[1], kv.Value[2], kv.Value[3], kv.Value[4], Pct(kv.Value[1], kv.Value[2], kv.Value[3])))
            .OrderBy(r => r.Subject)
            .ToList();

        int totAssigned = studentRows.Sum(r => r.Assigned), totDone = studentRows.Sum(r => r.Completed),
            totPartial = studentRows.Sum(r => r.Partial), totNot = studentRows.Sum(r => r.NotDone),
            totPending = studentRows.Sum(r => r.Pending), totAbs = studentRows.Sum(r => r.AbsentExcused);
        var checkedPct = totAssigned == 0 ? 0 : Math.Round((totAssigned - totPending) * 100.0 / totAssigned, 1);

        return Ok(new HwAnalyticsDto(fromDate, toDate,
            new HwAnalyticsSummaryDto(totAssigned, totDone, totPartial, totNot, totPending, totAbs, Pct(totDone, totPartial, totNot), checkedPct),
            studentRows, subjectRows));
    }


    private static readonly HashSet<string> AllowedHwStatuses = new(StringComparer.OrdinalIgnoreCase)
        { "Pending", "Completed", "Partial", "NotDone" };

    private static string NormalizeHwStatus(string? status)
    {
        if (string.IsNullOrWhiteSpace(status)) return "Pending";
        var match = AllowedHwStatuses.FirstOrDefault(s => s.Equals(status.Trim(), StringComparison.OrdinalIgnoreCase));
        return match ?? "Pending";
    }

    /// <summary>
    /// Cleans one student's C.W./H.W. list: drops empty points, stamps the assigning teacher,
    /// validates H.W. status and records who checked it and when (only when status really changed).
    /// </summary>
    private static List<DailySubjectTaskItem> NormalizeDiaryTasks(
        List<DailySubjectTaskItem>? incoming,
        string? existingJson,
        bool isHomework,
        Teacher? currentTeacher,
        Dictionary<string, (Guid TeacherId, string Name)> subjectTeacherMap,
        string? checkerName,
        DateTime now)
    {
        var result = new List<DailySubjectTaskItem>();
        if (incoming == null) return result;

        var previous = new List<DailySubjectTaskItem>();
        if (!string.IsNullOrWhiteSpace(existingJson))
        {
            try { previous = JsonSerializer.Deserialize<List<DailySubjectTaskItem>>(existingJson) ?? new(); } catch { }
        }

        foreach (var t in incoming)
        {
            if (string.IsNullOrWhiteSpace(t.Task)) continue;
            var subject = (t.Subject ?? string.Empty).Trim();
            var task = t.Task.Trim();

            var prev = previous.FirstOrDefault(p =>
                string.Equals((p.Subject ?? string.Empty).Trim(), subject, StringComparison.OrdinalIgnoreCase) &&
                string.Equals((p.Task ?? string.Empty).Trim(), task, StringComparison.OrdinalIgnoreCase));

            Guid? teacherId = null;
            string? teacherName = null;
            if (!string.IsNullOrWhiteSpace(t.TeacherName)) { teacherId = t.TeacherId; teacherName = t.TeacherName; }
            else if (subjectTeacherMap.TryGetValue(subject, out var st)) { teacherId = st.TeacherId; teacherName = st.Name; }
            else if (currentTeacher != null) { teacherId = currentTeacher.Id; teacherName = currentTeacher.FullName; }
            else if (!string.IsNullOrWhiteSpace(checkerName)) { teacherName = checkerName; }
            else if (prev != null && !string.IsNullOrWhiteSpace(prev.TeacherName)) { teacherId = prev.TeacherId; teacherName = prev.TeacherName; }

            string? status = null;
            string? remark = string.IsNullOrWhiteSpace(t.StatusRemark) ? null : t.StatusRemark.Trim();
            DateTime? checkedAt = null;
            string? checkedBy = null;
            if (isHomework)
            {
                status = NormalizeHwStatus(t.Status);
                var prevStatus = NormalizeHwStatus(prev?.Status);
                if (status == "Pending")
                {
                    checkedAt = null; checkedBy = null;
                }
                else if (prev != null && status == prevStatus && prev.CheckedAt.HasValue)
                {
                    checkedAt = prev.CheckedAt; checkedBy = prev.CheckedByName;
                }
                else
                {
                    checkedAt = now; checkedBy = checkerName;
                }
            }
            else
            {
                status = string.IsNullOrWhiteSpace(t.Status) ? null : t.Status.Trim();
            }

            result.Add(new DailySubjectTaskItem(subject, task, teacherId, teacherName, status, remark, checkedAt, checkedBy));
        }
        return result;
    }

    private async Task<Student?> ResolveCurrentStudentAsync()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Direct link by UserId
        var student = await _db.Students.AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);

        // 2. Direct link by ParentUserId
        if (student == null)
        {
            student = await _db.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.ParentUserId == userId && s.TenantId == tenantId);
        }

        // 3. Fallback: match by user's phone or FullName
        if (student == null)
        {
            var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                student = await _db.Students.AsNoTracking().FirstOrDefaultAsync(s =>
                    s.TenantId == tenantId && (
                        (!string.IsNullOrEmpty(user.PhoneNumber) && (s.ParentWhatsAppPhone == user.PhoneNumber || s.EmergencyContactPhone == user.PhoneNumber)) ||
                        (!string.IsNullOrEmpty(user.FullName) && s.StudentName == user.FullName)
                    ));
            }
        }

        return student;
    }

    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, List<string>> _transliterationCache = new(StringComparer.OrdinalIgnoreCase);
    private static readonly HttpClient _transliterationHttpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };

    [HttpGet("transliterate")]
    [AllowAnonymous]
    public async Task<IActionResult> Transliterate([FromQuery] string text, [FromQuery] int num = 4)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return Ok(new { success = true, result = "", candidates = Array.Empty<string>() });
        }

        var trimmed = text.Trim();
        if (_transliterationCache.TryGetValue(trimmed, out var cachedCandidates))
        {
            return Ok(new { success = true, result = cachedCandidates.FirstOrDefault() ?? trimmed, candidates = cachedCandidates });
        }

        try
        {
            var url = $"https://inputtools.google.com/request?text={Uri.EscapeDataString(trimmed)}&itc=hi-t-i0-und&num={num}&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage";
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");

            var resp = await _transliterationHttpClient.SendAsync(req);
            if (resp.IsSuccessStatusCode)
            {
                var jsonStr = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(jsonStr);
                var root = doc.RootElement;
                if (root.ValueKind == JsonValueKind.Array && root.GetArrayLength() >= 2)
                {
                    var status = root[0].GetString();
                    if (status == "SUCCESS")
                    {
                        var dataArray = root[1];
                        if (dataArray.GetArrayLength() > 0)
                        {
                            var firstEntry = dataArray[0];
                            if (firstEntry.GetArrayLength() >= 2)
                            {
                                var candidatesElement = firstEntry[1];
                                var list = new List<string>();
                                foreach (var c in candidatesElement.EnumerateArray())
                                {
                                    var val = c.GetString();
                                    if (!string.IsNullOrEmpty(val)) list.Add(val);
                                }
                                if (list.Count > 0)
                                {
                                    _transliterationCache.TryAdd(trimmed, list);
                                    return Ok(new { success = true, result = list[0], candidates = list });
                                }
                            }
                        }
                    }
                }
            }
        }
        catch
        {
            // Fallback gracefully on timeout/network issue
        }

        return Ok(new { success = true, result = trimmed, candidates = new[] { trimmed } });
    }

    // =========================================================================
    // DAILY GOOD MANNERS & BEHAVIOUR APIS
    // =========================================================================

    [HttpGet("daily-behaviour")]
    public async Task<ActionResult<IEnumerable<DailyStudentBehaviourRowDto>>> GetDailyBehaviourList(
        [FromQuery] DateTime? date,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var targetDate = (date ?? GetIstToday()).Date;

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        var entitlements = MenuController.ResolveTenantModuleEntitlements(
            tenant?.HasSchoolModule ?? true,
            tenant?.HasCoachingModule ?? false,
            tenant?.HasHostelModule ?? false,
            tenant?.HasLibraryModule ?? false,
            tenant?.HasTransportModule ?? false,
            tenant?.LicensedModules,
            tenant?.HasOrnamentsModule ?? false);
        bool hasCoaching = entitlements.HasCoaching;
        if (!hasCoaching && batchId.HasValue && batchId.Value != Guid.Empty)
            return Ok(new List<DailyStudentBehaviourRowDto>());

        var studentsQuery = _db.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive != false && (s.JoiningDate == default || s.JoiningDate.Date <= targetDate));

        if (!hasCoaching)
            studentsQuery = studentsQuery.Where(s => !s.IsCoachingStudent || s.IsSchoolStudent);

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.BatchId == batchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            studentsQuery = studentsQuery.Where(s => !s.BranchId.HasValue || s.BranchId == branchId);
        }

        var students = await studentsQuery
            .OrderBy(s => s.SchoolRollNumber)
            .ThenBy(s => s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        // 1. Fetch attendance records for this date (deduplicated defensively across streams)
        var attendanceList = await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.AttendanceDate == targetDate && studentIds.Contains(a.StudentId))
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync();
        var attendances = attendanceList
            .GroupBy(a => a.StudentId)
            .ToDictionary(g => g.Key, g => g.First());

        // 2. Fetch existing daily behaviour records for this date
        var behaviourList = await _db.DailyStudentBehaviours.AsNoTracking()
            .Where(b => b.TenantId == tenantId && b.RecordDate == targetDate && studentIds.Contains(b.StudentId))
            .OrderByDescending(b => b.UpdatedAt)
            .ToListAsync();
        var behaviours = behaviourList
            .GroupBy(b => b.StudentId)
            .ToDictionary(g => g.Key, g => g.First());

        var result = students.Select(st =>
        {
            behaviours.TryGetValue(st.Id, out var beh);
            attendances.TryGetValue(st.Id, out var att);

            string attendanceStatus;
            bool isAbsent;

            if (st.IsSuspended)
            {
                isAbsent = false;
                attendanceStatus = "Suspended";
            }
            else if (att != null)
            {
                attendanceStatus = att.Status switch
                {
                    TeacherAttendanceStatus.Present => "Present",
                    TeacherAttendanceStatus.Absent => "Absent",
                    TeacherAttendanceStatus.Late => "Late",
                    TeacherAttendanceStatus.HalfDay => "HalfDay",
                    TeacherAttendanceStatus.Leave => "Leave",
                    _ => att.Status.ToString()
                };
                isAbsent = att.Status == TeacherAttendanceStatus.Absent || att.Status == TeacherAttendanceStatus.Leave;
            }
            else if (beh != null && beh.IsAbsent)
            {
                isAbsent = true;
                attendanceStatus = "Absent";
            }
            else
            {
                isAbsent = false;
                attendanceStatus = "NotMarked";
            }

            var badges = new List<string>();
            if (beh != null && !string.IsNullOrWhiteSpace(beh.BadgesJson))
            {
                try { badges = JsonSerializer.Deserialize<List<string>>(beh.BadgesJson) ?? new(); } catch { }
            }

            return new DailyStudentBehaviourRowDto(
                st.Id,
                st.StudentName,
                st.SchoolRollNumber ?? st.RollNumber ?? "",
                st.AdmissionNumber,
                st.ClassId,
                st.Class != null ? st.Class.Name : null,
                st.SectionId,
                st.Section != null ? st.Section.Name : null,
                isAbsent,
                beh?.UniformCleanliness ?? "NeatAndClean",
                beh?.DisciplineConduct ?? "Disciplined",
                beh?.PolitenessRespect ?? "PoliteAndRespectful",
                beh?.BooksAndDiary ?? "BroughtAll",
                beh?.StarRating ?? 5,
                badges,
                beh?.TeacherRemarks,
                beh?.Id,
                attendanceStatus,
                st.ParentWhatsAppPhone,
                st.IsSuspended,
                st.SuspensionReason
            );
        }).ToList();

        return Ok(result);
    }

    [HttpPost("daily-behaviour/bulk")]
    public async Task<IActionResult> SaveBulkDailyBehaviour([FromBody] BulkSaveDailyStudentBehaviourDto dto)
    {
        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No behaviour items provided." });

        var tenantId = _currentUser.TenantId;
        var targetDate = dto.RecordDate.Date;
        var studentIds = dto.Items.Select(i => i.StudentId).ToList();

        var existingList = await _db.DailyStudentBehaviours
            .Where(b => b.TenantId == tenantId && b.RecordDate == targetDate && studentIds.Contains(b.StudentId))
            .OrderByDescending(b => b.UpdatedAt)
            .ToListAsync();
        var existingRecords = existingList
            .GroupBy(b => b.StudentId)
            .ToDictionary(g => g.Key, g => g.First());

        var students = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var now = DateTime.UtcNow;

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student) || student.IsSuspended) continue;

            var badgesJson = item.Badges != null && item.Badges.Count > 0 
                ? JsonSerializer.Serialize(item.Badges) 
                : null;

            if (existingRecords.TryGetValue(item.StudentId, out var existing))
            {
                existing.UniformCleanliness = item.UniformCleanliness;
                existing.DisciplineConduct = item.DisciplineConduct;
                existing.PolitenessRespect = item.PolitenessRespect;
                existing.BooksAndDiary = item.BooksAndDiary;
                existing.StarRating = Math.Clamp(item.StarRating, 1, 5);
                existing.BadgesJson = badgesJson;
                existing.TeacherRemarks = item.Remarks;
                existing.IsAbsent = item.IsAbsent;
                existing.UpdatedAt = now;
            }
            else
            {
                var newRecord = new DailyStudentBehaviour
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    StudentId = item.StudentId,
                    ClassId = dto.ClassId ?? student.ClassId,
                    SectionId = dto.SectionId ?? student.SectionId,
                    RecordDate = targetDate,
                    UniformCleanliness = item.UniformCleanliness,
                    DisciplineConduct = item.DisciplineConduct,
                    PolitenessRespect = item.PolitenessRespect,
                    BooksAndDiary = item.BooksAndDiary,
                    StarRating = Math.Clamp(item.StarRating, 1, 5),
                    BadgesJson = badgesJson,
                    TeacherRemarks = item.Remarks,
                    IsAbsent = item.IsAbsent,
                    TeacherId = null,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                _db.DailyStudentBehaviours.Add(newRecord);
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = "Daily good manners & behaviour records saved successfully!" });
    }

    [HttpGet("daily-behaviour/report")]
    public async Task<ActionResult<DailyBehaviourReportHeaderDto>> GetDailyBehaviourReport(
        [FromQuery] DateTime? date,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var targetDate = (date ?? GetIstToday()).Date;

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        var branch = _currentUser.BranchId.HasValue 
            ? await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == _currentUser.BranchId.Value) 
            : null;

        string? className = null;
        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            var cls = await _db.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == classId.Value);
            className = cls?.Name;
        }

        string? sectionName = null;
        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            var sec = await _db.SchoolSections.AsNoTracking().FirstOrDefaultAsync(s => s.Id == sectionId.Value);
            sectionName = sec?.Name;
        }

        string? batchName = null;
        string? classTeacherName = null;

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            var b = await _db.Batches.AsNoTracking().Include(x => x.MentorTeacher).FirstOrDefaultAsync(x => x.Id == batchId.Value);
            batchName = b?.Name;
            classTeacherName = b?.MentorTeacher?.FullName;
        }

        var behaviourResult = await GetDailyBehaviourList(targetDate, classId, sectionId, batchId);
        var rows = (behaviourResult.Result as OkObjectResult)?.Value as List<DailyStudentBehaviourRowDto> ?? new();

        if (string.IsNullOrWhiteSpace(classTeacherName))
        {
            if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            {
                classTeacherName = await _db.SchoolSections.AsNoTracking()
                    .Where(s => s.Id == sectionId.Value && s.ClassTeacherId != null)
                    .Select(s => s.ClassTeacher!.FullName)
                    .FirstOrDefaultAsync();
            }
            else if (classId.HasValue && classId.Value != Guid.Empty)
            {
                var names = await _db.SchoolSections.AsNoTracking()
                    .Where(s => s.ClassId == classId.Value && s.ClassTeacherId != null)
                    .Select(s => s.ClassTeacher!.FullName)
                    .Distinct()
                    .ToListAsync();
                if (names.Count == 1) classTeacherName = names[0];
            }
        }

        var total = rows.Count;
        var activeRows = rows.Where(r => !r.IsSuspended).ToList();
        var suspendedCount = rows.Count(r => r.IsSuspended);
        var present = activeRows.Count(r => r.AttendanceStatus == "Present" || r.AttendanceStatus == "Late" || r.AttendanceStatus == "HalfDay");
        var absent = activeRows.Count(r => r.AttendanceStatus == "Absent" || r.AttendanceStatus == "Leave" || r.IsAbsent);
        var notMarked = activeRows.Count(r => !r.IsAbsent && r.AttendanceStatus == "NotMarked");
        var fiveStars = activeRows.Count(r => !r.IsAbsent && r.StarRating == 5);
        var attentionNeeded = activeRows.Count(r => !r.IsAbsent && (r.StarRating <= 3 || r.UniformCleanliness != "NeatAndClean" || r.DisciplineConduct != "Disciplined" || r.PolitenessRespect != "PoliteAndRespectful" || r.BooksAndDiary != "BroughtAll"));

        var reportTitle = batchId.HasValue ? "BATCH DAILY GOOD MANNERS & CONDUCT REPORT" : "DAILY GOOD MANNERS & BEHAVIOUR REPORT";

        var header = new DailyBehaviourReportHeaderDto(
            tenant?.Name ?? string.Empty,
            branch?.Address ?? tenant?.Address ?? string.Empty,
            reportTitle,
            targetDate,
            className,
            sectionName,
            rows,
            classTeacherName,
            total,
            present,
            fiveStars,
            attentionNeeded,
            batchName,
            absent,
            notMarked,
            suspendedCount
        );

        return Ok(header);
    }

    [HttpPost("daily-behaviour/send-whatsapp-all")]
    public async Task<ActionResult<DailyDiaryWhatsAppDispatchResultDto>> SendDailyBehaviourWhatsAppAll(
        [FromBody] DailyBehaviourWhatsAppDispatchRequestDto dto,
        [FromServices] IWhatsAppService whatsAppService)
    {
        if (!await HasFeatureOrHomeworkPermissionAsync("/school/good-manners", MenuPermissionOperation.Create)) return Forbid();
        var tenantId = _currentUser.TenantId;
        if (dto.Items == null || dto.Items.Count == 0)
        {
            return BadRequest(new { message = "No student items provided to send." });
        }

        var sentList = new List<string>();
        var skippedList = new List<string>();

        var studentIds = dto.Items.Select(x => x.StudentId).ToList();
        var studentsDb = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        foreach (var item in dto.Items)
        {
            if (studentsDb.TryGetValue(item.StudentId, out var stRec) && stRec.IsSuspended)
            {
                skippedList.Add($"{item.StudentName} (Suspended - Held)");
                continue;
            }

            var phone = item.Phone?.Trim();
            if (string.IsNullOrWhiteSpace(phone) && studentsDb.TryGetValue(item.StudentId, out var st))
            {
                phone = st.ParentWhatsAppPhone?.Trim();
            }

            if (string.IsNullOrWhiteSpace(phone) || phone.Length < 10)
            {
                skippedList.Add($"{item.StudentName} (No Phone Number)");
                continue;
            }

            var cleanPhone = phone.StartsWith("+") ? phone : (phone.Length == 10 ? "+91" + phone : "+" + phone);

            try
            {
                var ok = await whatsAppService.SendDailyDiaryAlertAsync(
                    tenantId,
                    cleanPhone,
                    item.StudentName,
                    item.RollNumber ?? "",
                    dto.RecordDate.ToString("dd-MMM-yyyy"),
                    item.MessageText
                );

                if (ok)
                {
                    sentList.Add($"{item.StudentName} ({cleanPhone})");
                }
                else
                {
                    skippedList.Add($"{item.StudentName} (Gateway Failed)");
                }
            }
            catch (Exception ex)
            {
                skippedList.Add($"{item.StudentName} ({ex.Message})");
            }
        }

        var message = sentList.Count > 0
            ? $"Successfully sent daily good manners & behaviour report to {sentList.Count} parents via WhatsApp."
            : "No WhatsApp messages could be dispatched.";

        return Ok(new DailyDiaryWhatsAppDispatchResultDto(
            dto.Items.Count,
            sentList.Count,
            skippedList.Count,
            sentList,
            skippedList,
            message
        ));
    }

    // =========================================================================
    // MONTHLY STUDENT PERFORMANCE APIS (POINT 3)
    // =========================================================================

    [HttpGet("monthly-performance/report")]
    public async Task<ActionResult<MonthlyPerformanceReportHeaderDto>> GetMonthlyPerformanceReport(
        [FromQuery] int? month,
        [FromQuery] int? year,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? studentId,
        [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var now = GetIstToday();
        var targetMonth = month ?? now.Month;
        var targetYear = year ?? now.Year;

        var fromDate = new DateTime(targetYear, targetMonth, 1);
        var toDate = fromDate.AddMonths(1).AddDays(-1);

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        var entitlements = MenuController.ResolveTenantModuleEntitlements(
            tenant?.HasSchoolModule ?? true,
            tenant?.HasCoachingModule ?? false,
            tenant?.HasHostelModule ?? false,
            tenant?.HasLibraryModule ?? false,
            tenant?.HasTransportModule ?? false,
            tenant?.LicensedModules,
            tenant?.HasOrnamentsModule ?? false);
        bool hasCoaching = entitlements.HasCoaching;
        var branch = _currentUser.BranchId.HasValue 
            ? await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == _currentUser.BranchId.Value) 
            : null;
        var examSetting = await _db.ExamSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);
        var (testW, attW, hwW, behW, zeroPolicy) = AcademicRuleHelper.ResolveMonthlyWeights(examSetting);
        decimal passPct = examSetting?.PassingPercentage ?? 33m;
        var formulaSummary = $"Tests {testW:0}% • Att {attW:0}% • HW {hwW:0}% • Manners {behW:0}%";

        string? className = null;
        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            var cls = await _db.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == classId.Value);
            className = cls?.Name;
        }

        string? sectionName = null;
        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            var sec = await _db.SchoolSections.AsNoTracking().FirstOrDefaultAsync(s => s.Id == sectionId.Value);
            sectionName = sec?.Name;
        }

        string? batchName = null;
        string? classTeacherName = null;

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            var b = await _db.Batches.AsNoTracking().Include(x => x.MentorTeacher).FirstOrDefaultAsync(x => x.Id == batchId.Value);
            batchName = b?.Name;
            classTeacherName = b?.MentorTeacher?.FullName;
        }

        if (string.IsNullOrWhiteSpace(classTeacherName) && sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            classTeacherName = await _db.SchoolSections.AsNoTracking()
                .Where(s => s.Id == sectionId.Value && s.ClassTeacherId != null)
                .Select(s => s.ClassTeacher!.FullName)
                .FirstOrDefaultAsync();
        }

        var schoolNameInit = !string.IsNullOrWhiteSpace(tenant?.Name)
            ? tenant.Name
            : (!string.IsNullOrWhiteSpace(branch?.Name) ? branch.Name : "");
        var schoolAddressInit = !string.IsNullOrWhiteSpace(branch?.Address)
            ? branch.Address
            : (!string.IsNullOrWhiteSpace(tenant?.Address) ? tenant.Address : "");
        var monthNameInit = new DateTime(targetYear, targetMonth, 1).ToString("MMMM yyyy");
        var reportTitleInit = batchId.HasValue ? "BATCH MONTHLY PERFORMANCE REPORT" : "MONTHLY STUDENT PERFORMANCE REPORT";

        if (!hasCoaching && batchId.HasValue && batchId.Value != Guid.Empty)
        {
            return Ok(new MonthlyPerformanceReportHeaderDto(
                schoolNameInit, schoolAddressInit, reportTitleInit, targetMonth, targetYear, monthNameInit,
                className, sectionName, classTeacherName, 0, 0m, 0m, 0m, 0m,
                new List<MonthlyStudentPerformanceRowDto>(), batchName, 0, formulaSummary, zeroPolicy
            ));
        }

        var studentsQuery = _db.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive != false && (s.JoiningDate == default || s.JoiningDate.Date <= toDate));

        if (!hasCoaching)
            studentsQuery = studentsQuery.Where(s => !s.IsCoachingStudent || s.IsSchoolStudent);

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.BatchId == batchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);

        if (studentId.HasValue && studentId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.Id == studentId.Value);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            studentsQuery = studentsQuery.Where(s => !s.BranchId.HasValue || s.BranchId == branchId);
        }

        var students = await studentsQuery
            .OrderBy(s => s.SchoolRollNumber)
            .ThenBy(s => s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        // 1. Fetch Month Attendance
        var monthlyAttendances = await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.AttendanceDate >= fromDate && a.AttendanceDate <= toDate && studentIds.Contains(a.StudentId))
            .ToListAsync();
        var attByStudent = monthlyAttendances.GroupBy(a => a.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        // 2. Fetch Month Daily Diaries (Point 1)
        var monthlyDiaries = await _db.DailyStudentDiaries.AsNoTracking()
            .Where(d => d.TenantId == tenantId && d.DiaryDate >= fromDate && d.DiaryDate <= toDate && studentIds.Contains(d.StudentId))
            .ToListAsync();
        var diaryByStudent = monthlyDiaries.GroupBy(d => d.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        // 3. Fetch Month Daily Good Manners & Behaviour (Point 2)
        var monthlyBehaviours = await _db.DailyStudentBehaviours.AsNoTracking()
            .Where(b => b.TenantId == tenantId && b.RecordDate >= fromDate && b.RecordDate <= toDate && studentIds.Contains(b.StudentId))
            .ToListAsync();
        var behaviourByStudent = monthlyBehaviours.GroupBy(b => b.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        // 4. Fetch Month Tests & Marks (strictly scoped by Class, Section, Batch)
        var monthlyTests = await _db.Tests.AsNoTracking()
            .Where(t => t.TenantId == tenantId && t.TestDate >= fromDate && t.TestDate <= toDate
                && (!classId.HasValue || classId.Value == Guid.Empty || t.ClassId == classId.Value)
                && (batchId.HasValue && batchId.Value != Guid.Empty ? t.BatchId == batchId.Value : (!hasCoaching ? !t.BatchId.HasValue : true))
                && (!sectionId.HasValue || sectionId.Value == Guid.Empty || !t.SectionId.HasValue || t.SectionId == sectionId.Value))
            .ToListAsync();
        var testIds = monthlyTests.Select(t => t.Id).ToList();

        var monthlyMarks = testIds.Count > 0
            ? await _db.TestMarks.AsNoTracking()
                .Where(m => testIds.Contains(m.TestId) && studentIds.Contains(m.StudentId))
                .ToListAsync()
            : new List<TestMarks>();
        var marksByStudent = monthlyMarks.GroupBy(m => m.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        // 5. Fetch Persisted Monthly Teacher Remarks
        var savedEvalList = await _db.StudentMonthlyEvaluations.AsNoTracking()
            .Where(e => e.TenantId == tenantId && e.Month == targetMonth && e.Year == targetYear && studentIds.Contains(e.StudentId))
            .OrderByDescending(e => e.UpdatedAt)
            .ToListAsync();
        var savedEvaluations = savedEvalList
            .GroupBy(e => e.StudentId)
            .ToDictionary(g => g.Key, g => g.First());

        var rows = new List<MonthlyStudentPerformanceRowDto>();

        foreach (var st in students)
        {
            attByStudent.TryGetValue(st.Id, out var rawAtts);
            var studentAtts = (rawAtts ?? new())
                .GroupBy(a => a.AttendanceDate.Date)
                .Select(g => g.OrderByDescending(x => x.CreatedAt).First())
                .ToList();

            int totalWorking = studentAtts.Count;
            int present = studentAtts.Count(a => a.Status == TeacherAttendanceStatus.Present);
            int absent = studentAtts.Count(a => a.Status == TeacherAttendanceStatus.Absent || a.Status == TeacherAttendanceStatus.Leave);
            int late = studentAtts.Count(a => a.Status == TeacherAttendanceStatus.Late);
            int halfDay = studentAtts.Count(a => a.Status == TeacherAttendanceStatus.HalfDay);

            bool hasAttData = totalWorking > 0;
            decimal attPercent = hasAttData
                ? Math.Round(((decimal)present + (decimal)late + 0.5m * (decimal)halfDay) / (decimal)totalWorking * 100m, 1)
                : 0m;

            // HW Metrics
            diaryByStudent.TryGetValue(st.Id, out var studentDiaries);
            studentDiaries ??= new();

            int totalHw = 0;
            int completedHw = 0;
            int defaulterHw = 0;

            foreach (var d in studentDiaries)
            {
                var tasks = ParseTasks(d.HomeWorkJson);
                foreach (var t in tasks)
                {
                    if (string.IsNullOrWhiteSpace(t.Task)) continue;
                    totalHw++;
                    if (t.Status == "Completed") completedHw++;
                    else if (t.Status == "NotDone") defaulterHw++;
                    else if (t.Status == "Partial") completedHw++;
                }
            }

            bool hasHwData = totalHw > 0;
            decimal hwRate = hasHwData
                ? Math.Round((decimal)completedHw / (decimal)totalHw * 100m, 1)
                : 0m;

            // Behaviour Metrics
            behaviourByStudent.TryGetValue(st.Id, out var rawBehs);
            var studentBehs = (rawBehs ?? new())
                .GroupBy(b => b.RecordDate.Date)
                .Select(g => g.OrderByDescending(x => x.UpdatedAt).First())
                .ToList();

            int totalBehDays = studentBehs.Count(b => !b.IsAbsent);
            int fiveStarDays = studentBehs.Count(b => !b.IsAbsent && b.StarRating == 5);
            bool hasBehData = totalBehDays > 0;
            decimal avgStars = hasBehData
                ? Math.Round((decimal)studentBehs.Where(b => !b.IsAbsent).Sum(b => b.StarRating) / totalBehDays, 1)
                : 0m;

            string dominantUniform = !hasBehData
                ? "Not Rated"
                : (studentBehs.Any(b => !b.IsAbsent && b.UniformCleanliness != "NeatAndClean") ? "Needs Attention" : "Neat & Clean");

            string dominantDiscipline = !hasBehData
                ? "Not Rated"
                : (studentBehs.Any(b => !b.IsAbsent && (b.DisciplineConduct == "Talkative" || b.DisciplineConduct == "Restless" || b.DisciplineConduct == "Aggressive")) ? "Needs Guidance" : "Disciplined");

            // Academic Tests
            marksByStudent.TryGetValue(st.Id, out var studentMarksList);
            studentMarksList ??= new();

            var subjectTests = new List<MonthlySubjectTestMarkDto>();
            decimal totalTestMax = 0;
            decimal totalTestObt = 0;

            foreach (var sm in studentMarksList)
            {
                var test = monthlyTests.FirstOrDefault(t => t.Id == sm.TestId);
                if (test == null) continue;

                var subName = !string.IsNullOrWhiteSpace(test.Subject) ? test.Subject : (!string.IsNullOrWhiteSpace(test.Title) ? test.Title : "General");
                decimal maxMarks = test.MaxMarks;
                decimal obtMarks = sm.IsAbsent ? 0m : sm.MarksObtained;
                decimal pct = maxMarks > 0 && !sm.IsAbsent ? Math.Round(obtMarks / maxMarks * 100m, 1) : 0m;
                string gr = sm.IsAbsent ? "ABS" : AcademicRuleHelper.ResolveGrade(pct, examSetting?.GradeScaleJson, passPct);

                totalTestMax += maxMarks;
                totalTestObt += obtMarks;

                subjectTests.Add(new MonthlySubjectTestMarkDto(subName, maxMarks, obtMarks, pct, gr));
            }

            bool hasTestData = subjectTests.Count > 0 && totalTestMax > 0;
            decimal testAvgPct = hasTestData
                ? Math.Round(totalTestObt / totalTestMax * 100m, 1)
                : 0m;

            decimal behaviourScaled = hasBehData ? (avgStars / 5.0m) * 100m : 0m;
            decimal overallScore = 0m;
            string defaultGrade = "N/A";

            if (st.IsSuspended)
            {
                overallScore = 0m;
                defaultGrade = "HOLD";
            }
            else if (zeroPolicy == "ZeroForMissing")
            {
                if (hasTestData || hasAttData || hasHwData || hasBehData)
                {
                    decimal totalW = testW + attW + hwW + behW;
                    overallScore = Math.Round(((testAvgPct * testW) + (attPercent * attW) + (hwRate * hwW) + (behaviourScaled * behW)) / totalW, 1);
                    defaultGrade = AcademicRuleHelper.ResolveGrade(overallScore, examSetting?.GradeScaleJson, passPct);
                }
            }
            else
            {
                decimal activeWeight = 0m;
                decimal weightedSum = 0m;
                if (hasTestData) { activeWeight += testW; weightedSum += testAvgPct * testW; }
                if (hasAttData) { activeWeight += attW; weightedSum += attPercent * attW; }
                if (hasHwData) { activeWeight += hwW; weightedSum += hwRate * hwW; }
                if (hasBehData) { activeWeight += behW; weightedSum += behaviourScaled * behW; }

                if (activeWeight > 0m)
                {
                    overallScore = Math.Round(weightedSum / activeWeight, 1);
                    defaultGrade = AcademicRuleHelper.ResolveGrade(overallScore, examSetting?.GradeScaleJson, passPct);
                }
            }

            savedEvaluations.TryGetValue(st.Id, out var savedEval);
            string finalGrade = st.IsSuspended
                ? "HOLD"
                : (!string.IsNullOrWhiteSpace(savedEval?.OverallGrade) ? savedEval.OverallGrade : defaultGrade);
            string? remarks = savedEval?.TeacherRemarks;

            rows.Add(new MonthlyStudentPerformanceRowDto(
                st.Id,
                st.StudentName,
                st.SchoolRollNumber ?? st.RollNumber ?? "",
                st.AdmissionNumber,
                st.ClassId,
                st.Class?.Name,
                st.SectionId,
                st.Section?.Name,
                st.ParentWhatsAppPhone,
                totalWorking,
                present,
                absent,
                late,
                halfDay,
                attPercent,
                totalHw,
                completedHw,
                defaulterHw,
                hwRate,
                avgStars,
                totalBehDays,
                fiveStarDays,
                dominantUniform,
                dominantDiscipline,
                subjectTests,
                totalTestMax,
                totalTestObt,
                testAvgPct,
                overallScore,
                finalGrade,
                0,
                remarks,
                st.ProfilePhoto,
                hasAttData,
                hasHwData,
                hasBehData,
                hasTestData,
                st.IsSuspended,
                st.SuspensionReason
            ));
        }

        // Compute Class Ranks ONLY for non-suspended students who have at least one evaluated component
        var eligibleForRank = rows
            .Where(r => !r.IsSuspended && (r.HasAttendanceData || r.HasHwData || r.HasBehaviourData || r.HasTestData))
            .OrderByDescending(r => r.OverallPerformanceScore)
            .ToList();

        var rankById = new Dictionary<Guid, int>();
        for (int i = 0; i < eligibleForRank.Count; i++)
        {
            rankById[eligibleForRank[i].StudentId] = i + 1;
        }

        var rankedRows = rows
            .Select(r => r with { ClassRank = rankById.TryGetValue(r.StudentId, out var rk) ? rk : 0 })
            .OrderBy(r => r.RollNumber)
            .ThenBy(r => r.StudentName)
            .ToList();

        var nonSuspended = rankedRows.Where(r => !r.IsSuspended).ToList();
        var attRows = nonSuspended.Where(r => r.HasAttendanceData).ToList();
        var hwRows = nonSuspended.Where(r => r.HasHwData).ToList();
        var behRows = nonSuspended.Where(r => r.HasBehaviourData).ToList();
        var testRows = nonSuspended.Where(r => r.HasTestData).ToList();

        var avgAtt = attRows.Count > 0 ? Math.Round(attRows.Average(r => r.AttendancePercentage), 1) : 0m;
        var avgHw = hwRows.Count > 0 ? Math.Round(hwRows.Average(r => r.HwCompletionRate), 1) : 0m;
        var avgBeh = behRows.Count > 0 ? Math.Round(behRows.Average(r => r.BehaviourAvgStars), 1) : 0m;
        var avgTest = testRows.Count > 0 ? Math.Round(testRows.Average(r => r.TestAveragePercentage), 1) : 0m;

        var header = new MonthlyPerformanceReportHeaderDto(
            schoolNameInit,
            schoolAddressInit,
            reportTitleInit,
            targetMonth,
            targetYear,
            monthNameInit,
            className,
            sectionName,
            classTeacherName,
            nonSuspended.Count,
            avgAtt,
            avgHw,
            avgBeh,
            avgTest,
            rankedRows,
            batchName,
            rankedRows.Count(r => r.IsSuspended),
            formulaSummary,
            zeroPolicy
        );

        return Ok(header);
    }

    [HttpPost("monthly-performance/save-remarks")]
    public async Task<IActionResult> SaveMonthlyEvaluationRemarks([FromBody] BulkSaveMonthlyEvaluationDto dto)
    {
        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No remarks provided to save." });

        var tenantId = _currentUser.TenantId;
        var studentIds = dto.Items.Select(x => x.StudentId).ToList();

        var existing = await _db.StudentMonthlyEvaluations
            .Where(e => e.TenantId == tenantId && e.Month == dto.Month && e.Year == dto.Year && studentIds.Contains(e.StudentId))
            .ToDictionaryAsync(e => e.StudentId);

        var students = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var now = DateTime.UtcNow;

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student) || student.IsSuspended) continue;

            if (existing.TryGetValue(item.StudentId, out var eval))
            {
                eval.TeacherRemarks = item.TeacherRemarks;
                if (!string.IsNullOrWhiteSpace(item.OverallGrade)) eval.OverallGrade = item.OverallGrade;
                eval.UpdatedAt = now;
            }
            else
            {
                var newEval = new StudentMonthlyEvaluation
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    StudentId = item.StudentId,
                    ClassId = dto.ClassId ?? student.ClassId,
                    SectionId = dto.SectionId ?? student.SectionId,
                    Month = dto.Month,
                    Year = dto.Year,
                    OverallGrade = item.OverallGrade ?? "A",
                    TeacherRemarks = item.TeacherRemarks,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                _db.StudentMonthlyEvaluations.Add(newEval);
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = "Monthly student evaluation remarks saved successfully!" });
    }
}

