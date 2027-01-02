using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using IMSERP.API.Helpers;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/enquiries")]
[Authorize]
public class AdmissionEnquiriesController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public AdmissionEnquiriesController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<AdmissionEnquiryDto>>> GetEnquiries(
        [FromQuery] string? status,
        [FromQuery] string? source,
        [FromQuery] string? priority,
        [FromQuery] string? search,
        [FromQuery] bool? followUpToday,
        [FromQuery] Guid? classId)
    {
        var tenantId = _currentUser.TenantId;
        var query = _db.AdmissionEnquiries
            .AsNoTracking()
            .Where(e => e.TenantId == tenantId);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(e => !e.BranchId.HasValue || e.BranchId == branchId);
        }

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(e => e.Status.ToLower() == status.ToLower());

        if (!string.IsNullOrWhiteSpace(source))
            query = query.Where(e => e.Source.ToLower() == source.ToLower());

        if (!string.IsNullOrWhiteSpace(priority))
            query = query.Where(e => e.Priority.ToLower() == priority.ToLower());

        if (classId.HasValue && classId.Value != Guid.Empty)
            query = query.Where(e => e.InterestedClassId == classId.Value);

        if (followUpToday == true)
        {
            var today = DateTime.UtcNow.Date;
            query = query.Where(e => e.FollowUpDate.HasValue && e.FollowUpDate.Value.Date <= today && e.Status != "Admitted" && e.Status != "Lost");
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(e =>
                e.StudentName.ToLower().Contains(s) ||
                e.ParentName.ToLower().Contains(s) ||
                e.Phone.Contains(s) ||
                e.EnquiryNumber.ToLower().Contains(s));
        }

        var items = await query
            .OrderByDescending(e => e.EnquiryDate)
            .Select(e => new AdmissionEnquiryDto(
                e.Id,
                e.TenantId,
                e.BranchId,
                e.EnquiryNumber,
                e.StudentName,
                e.ParentName,
                e.Phone,
                e.AlternatePhone,
                e.Email,
                e.InterestedClassId,
                e.InterestedClassName,
                e.InterestedBatchId,
                e.InterestedBatchName,
                e.EnquiryDate,
                e.FollowUpDate,
                e.Source,
                e.Status,
                e.Priority,
                e.Remarks,
                e.ConvertedStudentId,
                e.ConvertedAt,
                e.CreatedBy,
                e.CreatedAt,
                e.DateOfBirth,
                e.Gender,
                e.MotherName,
                e.FatherOccupation,
                e.Address,
                e.City,
                e.State,
                e.Pincode,
                e.BloodGroup,
                e.Category,
                e.AadhaarNumber,
                e.PreviousSchoolName,
                e.PreviousMarks,
                e.RequiresTransport,
                e.RequiresHostel,
                e.AcademicYear,
                e.ApplicationNumber
            ))
            .ToListAsync();

        return Ok(items);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<AdmissionEnquiryDto>> GetEnquiryById(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var e = await _db.AdmissionEnquiries
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);

        if (e == null) return NotFound(new { message = "Enquiry record not found." });

        return Ok(new AdmissionEnquiryDto(
            e.Id,
            e.TenantId,
            e.BranchId,
            e.EnquiryNumber,
            e.StudentName,
            e.ParentName,
            e.Phone,
            e.AlternatePhone,
            e.Email,
            e.InterestedClassId,
            e.InterestedClassName,
            e.InterestedBatchId,
            e.InterestedBatchName,
            e.EnquiryDate,
            e.FollowUpDate,
            e.Source,
            e.Status,
            e.Priority,
            e.Remarks,
            e.ConvertedStudentId,
            e.ConvertedAt,
            e.CreatedBy,
            e.CreatedAt,
            e.DateOfBirth,
            e.Gender,
            e.MotherName,
            e.FatherOccupation,
            e.Address,
            e.City,
            e.State,
            e.Pincode,
            e.BloodGroup,
            e.Category,
            e.AadhaarNumber,
            e.PreviousSchoolName,
            e.PreviousMarks,
            e.RequiresTransport,
            e.RequiresHostel,
            e.AcademicYear,
            e.ApplicationNumber
        ));
    }

    [HttpGet("stats")]
    public async Task<ActionResult<EnquiryStatsDto>> GetEnquiryStats()
    {
        var tenantId = _currentUser.TenantId;
        var today = DateTime.Now.Date;

        var query = _db.AdmissionEnquiries.AsNoTracking().Where(e => e.TenantId == tenantId);
        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(e => !e.BranchId.HasValue || e.BranchId == branchId);
        }

        var total = await query.CountAsync();
        var newCount = await query.CountAsync(e => e.Status == "New");
        var followUpPending = await query.CountAsync(e => e.FollowUpDate.HasValue && e.FollowUpDate.Value.Date <= today && e.Status != "Admitted" && e.Status != "Lost");
        var demoOrVisit = await query.CountAsync(e => e.Status == "Demo / Visit" || e.Status == "Contacted");
        var admitted = await query.CountAsync(e => e.Status == "Admitted");
        var lost = await query.CountAsync(e => e.Status == "Lost");

        double convRate = total > 0 ? Math.Round(((double)admitted / total) * 100, 1) : 0;

        return Ok(new EnquiryStatsDto(total, newCount, followUpPending, demoOrVisit, admitted, lost, convRate));
    }

    [HttpPost]
    public async Task<ActionResult<AdmissionEnquiryDto>> CreateEnquiry([FromBody] CreateAdmissionEnquiryDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.StudentName))
            return BadRequest(new { message = "Student name is required." });

        if (string.IsNullOrWhiteSpace(dto.Phone))
            return BadRequest(new { message = "Primary contact phone is required." });

        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId;

        // Auto-generate serial enquiry number: ENQ-2026-0001
        var now = DateTime.Now;
        var year = now.Year;
        var count = await _db.AdmissionEnquiries
            .CountAsync(e => e.TenantId == tenantId && e.EnquiryDate.Year == year);
        var enqNum = $"ENQ-{year}-{(count + 1):D4}";

        var enquiry = new AdmissionEnquiry
        {
            TenantId = tenantId,
            BranchId = branchId,
            EnquiryNumber = enqNum,
            ApplicationNumber = enqNum,
            StudentName = dto.StudentName.Trim(),
            ParentName = dto.ParentName?.Trim() ?? string.Empty,
            MotherName = dto.MotherName?.Trim(),
            FatherOccupation = dto.FatherOccupation?.Trim(),
            Phone = dto.Phone.Trim(),
            AlternatePhone = dto.AlternatePhone?.Trim(),
            Email = dto.Email?.Trim(),
            Address = dto.Address?.Trim(),
            City = dto.City?.Trim(),
            State = dto.State?.Trim(),
            Pincode = dto.Pincode?.Trim(),
            DateOfBirth = dto.DateOfBirth,
            Gender = dto.Gender ?? "Male",
            BloodGroup = dto.BloodGroup?.Trim(),
            Category = dto.Category?.Trim() ?? "General",
            AadhaarNumber = dto.AadhaarNumber?.Trim(),
            PreviousSchoolName = dto.PreviousSchoolName?.Trim(),
            PreviousMarks = dto.PreviousMarks?.Trim(),
            RequiresTransport = dto.RequiresTransport,
            RequiresHostel = dto.RequiresHostel,
            AcademicYear = dto.AcademicYear,
            InterestedClassId = dto.InterestedClassId,
            InterestedClassName = dto.InterestedClassName,
            InterestedBatchId = dto.InterestedBatchId,
            InterestedBatchName = dto.InterestedBatchName,
            EnquiryDate = dto.EnquiryDate != default ? dto.EnquiryDate : now,
            FollowUpDate = dto.FollowUpDate,
            Source = !string.IsNullOrWhiteSpace(dto.Source) ? dto.Source : "Walk-in",
            Status = !string.IsNullOrWhiteSpace(dto.Status) ? dto.Status : "New",
            Priority = !string.IsNullOrWhiteSpace(dto.Priority) ? dto.Priority : "Medium",
            Remarks = dto.Remarks?.Trim(),
            CreatedBy = _currentUser.UserId.ToString(),
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.AdmissionEnquiries.Add(enquiry);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetEnquiryById), new { id = enquiry.Id }, new AdmissionEnquiryDto(
            enquiry.Id,
            enquiry.TenantId,
            enquiry.BranchId,
            enquiry.EnquiryNumber,
            enquiry.StudentName,
            enquiry.ParentName,
            enquiry.Phone,
            enquiry.AlternatePhone,
            enquiry.Email,
            enquiry.InterestedClassId,
            enquiry.InterestedClassName,
            enquiry.InterestedBatchId,
            enquiry.InterestedBatchName,
            enquiry.EnquiryDate,
            enquiry.FollowUpDate,
            enquiry.Source,
            enquiry.Status,
            enquiry.Priority,
            enquiry.Remarks,
            enquiry.ConvertedStudentId,
            enquiry.ConvertedAt,
            enquiry.CreatedBy,
            enquiry.CreatedAt,
            enquiry.DateOfBirth,
            enquiry.Gender,
            enquiry.MotherName,
            enquiry.FatherOccupation,
            enquiry.Address,
            enquiry.City,
            enquiry.State,
            enquiry.Pincode,
            enquiry.BloodGroup,
            enquiry.Category,
            enquiry.AadhaarNumber,
            enquiry.PreviousSchoolName,
            enquiry.PreviousMarks,
            enquiry.RequiresTransport,
            enquiry.RequiresHostel,
            enquiry.AcademicYear,
            enquiry.ApplicationNumber
        ));
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateEnquiry(Guid id, [FromBody] UpdateAdmissionEnquiryDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var enquiry = await _db.AdmissionEnquiries.FirstOrDefaultAsync(e => e.Id == id && e.TenantId == tenantId);
        if (enquiry == null) return NotFound(new { message = "Enquiry record not found." });

        enquiry.StudentName = dto.StudentName?.Trim() ?? enquiry.StudentName;
        enquiry.ParentName = dto.ParentName?.Trim() ?? enquiry.ParentName;
        enquiry.MotherName = dto.MotherName?.Trim() ?? enquiry.MotherName;
        enquiry.FatherOccupation = dto.FatherOccupation?.Trim() ?? enquiry.FatherOccupation;
        enquiry.Phone = dto.Phone?.Trim() ?? enquiry.Phone;
        enquiry.AlternatePhone = dto.AlternatePhone?.Trim();
        enquiry.Email = dto.Email?.Trim();
        enquiry.Address = dto.Address?.Trim() ?? enquiry.Address;
        enquiry.City = dto.City?.Trim() ?? enquiry.City;
        enquiry.State = dto.State?.Trim() ?? enquiry.State;
        enquiry.Pincode = dto.Pincode?.Trim() ?? enquiry.Pincode;
        enquiry.DateOfBirth = dto.DateOfBirth ?? enquiry.DateOfBirth;
        enquiry.Gender = dto.Gender ?? enquiry.Gender;
        enquiry.BloodGroup = dto.BloodGroup?.Trim() ?? enquiry.BloodGroup;
        enquiry.Category = dto.Category?.Trim() ?? enquiry.Category;
        enquiry.AadhaarNumber = dto.AadhaarNumber?.Trim() ?? enquiry.AadhaarNumber;
        enquiry.PreviousSchoolName = dto.PreviousSchoolName?.Trim() ?? enquiry.PreviousSchoolName;
        enquiry.PreviousMarks = dto.PreviousMarks?.Trim() ?? enquiry.PreviousMarks;
        enquiry.RequiresTransport = dto.RequiresTransport;
        enquiry.RequiresHostel = dto.RequiresHostel;
        enquiry.AcademicYear = dto.AcademicYear ?? enquiry.AcademicYear;
        enquiry.InterestedClassId = dto.InterestedClassId ?? enquiry.InterestedClassId;
        enquiry.InterestedClassName = dto.InterestedClassName ?? enquiry.InterestedClassName;
        enquiry.InterestedBatchId = dto.InterestedBatchId ?? enquiry.InterestedBatchId;
        enquiry.InterestedBatchName = dto.InterestedBatchName ?? enquiry.InterestedBatchName;
        enquiry.FollowUpDate = dto.FollowUpDate;
        if (!string.IsNullOrWhiteSpace(dto.Source)) enquiry.Source = dto.Source;
        if (!string.IsNullOrWhiteSpace(dto.Status)) enquiry.Status = dto.Status;
        if (!string.IsNullOrWhiteSpace(dto.Priority)) enquiry.Priority = dto.Priority;
        enquiry.Remarks = dto.Remarks?.Trim();
        enquiry.UpdatedAt = DateTime.Now;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Enquiry updated successfully." });
    }

    [HttpPost("{id}/convert")]
    public async Task<IActionResult> ConvertEnquiryToStudent(Guid id, [FromBody] ConvertEnquiryDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId;
        var enquiry = await _db.AdmissionEnquiries.FirstOrDefaultAsync(e => e.Id == id && e.TenantId == tenantId);
        if (enquiry == null) return NotFound(new { message = "Enquiry record not found." });

        if (enquiry.ConvertedStudentId.HasValue)
            return BadRequest(new { message = "This enquiry has already been converted to an admitted student." });

        var now = DateTime.Now;
        // Auto-generate admission number if not provided
        string admissionNumber = dto.AdmissionNumber ?? string.Empty;
        if (string.IsNullOrWhiteSpace(admissionNumber))
        {
            var year = now.Year;
            var studentCount = await _db.Students.CountAsync(s => s.TenantId == tenantId && s.JoiningDate.Year == year);
            admissionNumber = $"ADM-{year}-{(studentCount + 1):D4}";
        }

        var student = new Student
        {
            TenantId = tenantId,
            BranchId = branchId ?? enquiry.BranchId,
            StudentName = enquiry.StudentName,
            ParentName = enquiry.ParentName,
            MotherName = enquiry.MotherName,
            ParentWhatsAppPhone = enquiry.Phone,
            AdmissionNumber = admissionNumber,
            ClassId = dto.ClassId ?? enquiry.InterestedClassId,
            SectionId = dto.SectionId,
            BatchId = dto.BatchId ?? enquiry.InterestedBatchId,
            DateOfBirth = dto.DateOfBirth ?? enquiry.DateOfBirth,
            Gender = dto.Gender ?? enquiry.Gender ?? "Male",
            BloodGroup = enquiry.BloodGroup,
            Address = enquiry.Address,
            Category = enquiry.Category,
            AadhaarNumber = enquiry.AadhaarNumber,
            PreviousSchoolName = enquiry.PreviousSchoolName,
            IsTransportStudent = enquiry.RequiresTransport,
            IsHostelStudent = enquiry.RequiresHostel,
            IsSchoolStudent = dto.ClassId.HasValue || enquiry.InterestedClassId.HasValue,
            IsCoachingStudent = dto.BatchId.HasValue || enquiry.InterestedBatchId.HasValue,
            JoiningDate = now,
            IsActive = true
        };

        _db.Students.Add(student);
        await _db.SaveChangesAsync();

        // Update enquiry record status
        enquiry.Status = "Admitted";
        enquiry.ConvertedStudentId = student.Id;
        enquiry.ConvertedAt = now;
        enquiry.UpdatedAt = now;

        await _db.SaveChangesAsync();

        return Ok(new {
            message = "Enquiry successfully converted to student admission!",
            studentId = student.Id,
            admissionNumber = student.AdmissionNumber,
            studentName = student.StudentName
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteEnquiry(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var enquiry = await _db.AdmissionEnquiries.FirstOrDefaultAsync(e => e.Id == id && e.TenantId == tenantId);
        if (enquiry == null) return NotFound(new { message = "Enquiry record not found." });

        _db.AdmissionEnquiries.Remove(enquiry);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Enquiry record deleted successfully." });
    }

    [HttpGet("{id}/ai-nurture-pitch")]
    public async Task<ActionResult<object>> GetAiNurturePitch(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var enquiry = await _db.AdmissionEnquiries.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id && e.TenantId == tenantId);
        if (enquiry == null) return NotFound(new { message = "Enquiry not found." });

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        var instituteName = tenant?.Name ?? "Our Institute";
        var supportPhone = !string.IsNullOrWhiteSpace(tenant?.ContactPhone)
            ? tenant.ContactPhone.Trim()
            : await _db.Branches.AsNoTracking()
                .Where(b => b.TenantId == tenantId && b.IsActive && !string.IsNullOrEmpty(b.ContactPhone))
                .OrderByDescending(b => b.IsMainBranch)
                .Select(b => b.ContactPhone!)
                .FirstOrDefaultAsync() ?? string.Empty;
        var supportContact = !string.IsNullOrWhiteSpace(supportPhone)
            ? $"{supportPhone.Trim()} ({instituteName})"
            : instituteName;

        // Calculate AI Lead Score (0 - 100)
        int score = 40;
        if (enquiry.Priority?.Equals("High", StringComparison.OrdinalIgnoreCase) == true) score += 25;
        else if (enquiry.Priority?.Equals("Medium", StringComparison.OrdinalIgnoreCase) == true) score += 15;

        if (enquiry.Status?.Equals("Demo / Visit", StringComparison.OrdinalIgnoreCase) == true || enquiry.Status?.Equals("Contacted", StringComparison.OrdinalIgnoreCase) == true) score += 20;
        else if (enquiry.Status?.Equals("Admitted", StringComparison.OrdinalIgnoreCase) == true) score = 100;
        else if (enquiry.Status?.Equals("Lost", StringComparison.OrdinalIgnoreCase) == true) score = 10;

        if (enquiry.RequiresHostel || enquiry.RequiresTransport) score += 10;
        if (enquiry.FollowUpDate.HasValue && enquiry.FollowUpDate.Value.Date < DateTime.UtcNow.Date) score -= 15;
        score = Math.Clamp(score, 5, 98);

        string intentCategory = score >= 75 ? "Hot Lead 🔥" : score >= 50 ? "Warm Lead ⚡" : "Cold Lead ❄️";

        var parentName = !string.IsNullOrWhiteSpace(enquiry.ParentName) ? enquiry.ParentName : "Respected Parent";
        var studentName = enquiry.StudentName;
        var className = !string.IsNullOrWhiteSpace(enquiry.InterestedClassName) ? enquiry.InterestedClassName : "the upcoming session";
        var followUpStr = enquiry.FollowUpDate?.ToString("dd MMM yyyy") ?? "this week";

        var pitches = new[]
        {
            new
            {
                Type = "Welcome & Digital Prospectus",
                Title = "1. Welcome & Highlights Brochure",
                Description = "Warm introductory greeting with curriculum strengths and academic track record.",
                Message = $"Namaste {parentName}! Thank you for your interest in {instituteName} for {studentName}'s admission in {className}.\n\nAt {instituteName}, we provide smart digital classrooms, dedicated subject faculty, and personalized academic attention to help every student excel.\n\nWe would love to share our session prospectus and fee structure with you. Please feel free to reply or visit our admission office.\n\nWarm regards,\nAdmission Desk, {instituteName}\n📞 Support: {supportContact}"
            },
            new
            {
                Type = "Campus Tour & Demo Class",
                Title = "2. Free Demo Class & Campus Tour Invite",
                Description = "Invites parent and child for personal interaction and classroom demo.",
                Message = $"Dear {parentName}, we cordially invite you and {studentName} for a personalized Campus Visit and interactive Demo Class for {className} at {instituteName}.\n\nYou can meet our faculty heads, inspect our labs and library, and experience our learning environment firsthand.\n\nSuggested visit: {followUpStr}.\n\nPlease let us know what time works best for you!\n\nBest wishes,\n{instituteName}\n📞 Support: {supportContact}"
            },
            new
            {
                Type = "Urgent Seat Reservation",
                Title = "3. Limited Seats & Early Admission Alert",
                Description = "High-conversion urgency pitch regarding limited batch seats and early benefits.",
                Message = $"Namaste {parentName}! This is a gentle update from {instituteName}. Admissions for {className} (Session 2026-27) are progressing swiftly with limited seats per section to maintain optimal teacher-student ratio.\n\nTo reserve {studentName}'s seat and avail early-bird admission benefits, please complete the enrollment formalities by {followUpStr}.\n\n📞 Support: {supportContact}\nAdmission Office, {instituteName}"
            }
        };

        var nextAction = score >= 75
            ? "Urgent Call: Invite parent for spot campus registration and fee concession discussion."
            : score >= 50
            ? "Send WhatsApp Demo invitation and schedule follow-up call in 48 hours."
            : "Share digital brochure on WhatsApp and schedule gentle reminder next week.";

        return Ok(new
        {
            EnquiryId = enquiry.Id,
            StudentName = enquiry.StudentName,
            ParentName = enquiry.ParentName,
            Phone = enquiry.Phone,
            ClassName = enquiry.InterestedClassName,
            LeadScore = score,
            IntentCategory = intentCategory,
            RecommendedAction = nextAction,
            Pitches = pitches
        });
    }

    [HttpPost("{id}/log-outreach")]
    public async Task<IActionResult> LogOutreach(Guid id, [FromBody] LogOutreachRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var enquiry = await _db.AdmissionEnquiries.FirstOrDefaultAsync(e => e.Id == id && e.TenantId == tenantId);
        if (enquiry == null) return NotFound(new { message = "Enquiry not found." });

        var phone = !string.IsNullOrWhiteSpace(dto.RecipientPhone) ? dto.RecipientPhone : enquiry.Phone;
        var cleanPhone = System.Text.RegularExpressions.Regex.Replace(phone, @"[^\d]", "");
        if (cleanPhone.Length == 10) cleanPhone = "91" + cleanPhone;

        var log = new WhatsAppLog
        {
            TenantId = tenantId,
            RecipientPhone = cleanPhone,
            StudentName = enquiry.StudentName,
            MessageType = MessageType.Announcement,
            Content = dto.Content,
            Status = "Sent",
            SentAt = DateTime.UtcNow
        };
        _db.WhatsAppLogs.Add(log);

        var nowIst = IstTimeZoneHelper.NowIst.ToString("dd MMM hh:mm tt");
        enquiry.Remarks = (enquiry.Remarks ?? "") + $"\n[AI Outreach: {dto.OutreachType} sent on {nowIst}]";
        enquiry.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Outreach logged successfully." });
    }
}

public class LogOutreachRequestDto
{
    public string OutreachType { get; set; } = "WhatsApp Nurture";
    public string Content { get; set; } = string.Empty;
    public string? RecipientPhone { get; set; }
}
