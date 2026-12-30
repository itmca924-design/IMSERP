using System.Collections.Concurrent;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.API.Services;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;

using IMSERP.API.Helpers;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class SchoolController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IWhatsAppService _whatsAppService;
    private readonly IWebHostEnvironment _env;
    private readonly IMenuPermissionService _menuPermissions;
    private static readonly ConcurrentDictionary<Guid, bool> _sectionCPurgedTenants = new();

    public SchoolController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IWhatsAppService whatsAppService,
        IWebHostEnvironment env,
        IMenuPermissionService menuPermissions)
    {
        _db = db;
        _currentUser = currentUser;
        _whatsAppService = whatsAppService;
        _env = env;
        _menuPermissions = menuPermissions;
    }

    #region Classes Management

    [HttpGet("classes")]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<SchoolClassDto>>> GetClasses([FromQuery] bool activeOnly = false, [FromQuery] string? scope = null, [FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;

        // Auto-purge any Section C from the database once per tenant in process (Permanent rule: Class sections are strictly Section A and B)
        if (_sectionCPurgedTenants.TryAdd(tenantId, true))
        {
            var secCToDelete = await _db.SchoolSections
                .Where(s => s.TenantId == tenantId && (s.Name == "C" || s.Name == "Section C" || s.Name == "SEC-C"))
                .ToListAsync();
            if (secCToDelete.Count > 0)
            {
                var secCIds = secCToDelete.Select(s => s.Id).ToList();
                var studentsInSecC = await _db.Students.Where(st => st.SectionId.HasValue && secCIds.Contains(st.SectionId.Value)).ToListAsync();
                foreach (var st in studentsInSecC)
                {
                    st.SectionId = null;
                }
                _db.SchoolSections.RemoveRange(secCToDelete);
                await _db.SaveChangesAsync();
            }
        }

        var query = _db.SchoolClasses.AsNoTracking().Where(c => c.TenantId == tenantId);
        if (activeOnly)
        {
            query = query.Where(c => c.IsActive);
        }

        if (!string.IsNullOrWhiteSpace(scope) && !scope.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(c => c.AcademicScope == "School" || c.AcademicScope == "Both" || string.IsNullOrEmpty(c.AcademicScope));
            }
            else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(c => c.AcademicScope == "Coaching" || c.AcademicScope == "Both" || string.IsNullOrEmpty(c.AcademicScope));
            }
        }

        var classesRaw = await query
            .Include(c => c.Sections)
                .ThenInclude(s => s.Room)
            .Include(c => c.Sections)
                .ThenInclude(s => s.ClassTeacher)
            .AsSplitQuery()
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.Name)
            .ToListAsync();

        var studentCountsQuery = _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive && s.IsSchoolStudent);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            studentCountsQuery = studentCountsQuery.Where(s => s.BranchId == branchId.Value);
        }

        var studentCountsByClass = await studentCountsQuery
            .Where(s => s.ClassId != null)
            .GroupBy(s => s.ClassId!.Value)
            .Select(g => new { ClassId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ClassId, x => x.Count);

        var studentCountsBySection = await studentCountsQuery
            .Where(s => s.SectionId != null)
            .GroupBy(s => s.SectionId!.Value)
            .Select(g => new { SectionId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SectionId, x => x.Count);

        var classes = classesRaw.Select(c => new SchoolClassDto(
            c.Id,
            c.TenantId,
            c.Name,
            c.Code,
            c.DisplayOrder,
            c.IsActive,
            c.CreatedAt,
            c.BranchId,
            c.Sections.Count(s => s.Name != null && s.Name.Trim() != "C" && s.Name.Trim() != "Section C" && s.Name.Trim() != "SEC-C"),
            studentCountsByClass.GetValueOrDefault(c.Id, 0),
            c.Sections
                .Where(s => s.Name != null && s.Name.Trim() != "C" && s.Name.Trim() != "Section C" && s.Name.Trim() != "SEC-C")
                .OrderBy(s => s.Name)
                .Select(s => new SchoolSectionDto(
                s.Id,
                s.TenantId,
                s.ClassId,
                c.Name,
                s.Name,
                s.MaxCapacity,
                s.RoomId,
                s.Room != null ? s.Room.RoomNumber : null,
                s.IsActive,
                s.CreatedAt,
                s.BranchId,
                studentCountsBySection.GetValueOrDefault(s.Id, 0),
                s.ClassTeacherId,
                s.ClassTeacher != null ? s.ClassTeacher.FullName : null,
                s.ClassTeacher != null ? s.ClassTeacher.EmployeeCode : null,
                s.ClassTeacher != null ? s.ClassTeacher.PhoneNumber : null
            )).ToList(),
            c.AcademicScope ?? "Both"
        )).ToList();

        return Ok(classes);
    }

    [HttpGet("classes/{id}")]
    public async Task<ActionResult<SchoolClassDto>> GetClassById(Guid id)
    {
        var c = await _db.SchoolClasses
            .Include(x => x.Sections)
                .ThenInclude(sec => sec.Room)
            .Include(x => x.Sections)
                .ThenInclude(sec => sec.ClassTeacher)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (c == null) return NotFound();

        var filteredSections = c.Sections
            .Where(s => s.Name != null && s.Name.Trim() != "C" && s.Name.Trim() != "Section C" && s.Name.Trim() != "SEC-C")
            .OrderBy(s => s.Name)
            .ToList();

        var dto = new SchoolClassDto(
            c.Id,
            c.TenantId,
            c.Name,
            c.Code,
            c.DisplayOrder,
            c.IsActive,
            c.CreatedAt,
            c.BranchId,
            filteredSections.Count,
            await _db.Students.CountAsync(s => s.ClassId == c.Id && s.IsActive),
            filteredSections.Select(s => new SchoolSectionDto(
                s.Id,
                s.TenantId,
                s.ClassId,
                c.Name,
                s.Name,
                s.MaxCapacity,
                s.RoomId,
                s.Room?.RoomNumber,
                s.IsActive,
                s.CreatedAt,
                s.BranchId,
                _db.Students.Count(st => st.SectionId == s.Id && st.IsActive),
                s.ClassTeacherId,
                s.ClassTeacher != null ? s.ClassTeacher.FullName : null,
                s.ClassTeacher != null ? s.ClassTeacher.EmployeeCode : null,
                s.ClassTeacher != null ? s.ClassTeacher.PhoneNumber : null
            )).ToList(),
            c.AcademicScope ?? "Both"
        );

        return Ok(dto);
    }

    [HttpPost("classes")]
    public async Task<ActionResult<SchoolClassDto>> CreateClass([FromBody] CreateSchoolClassDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
        {
            return BadRequest(new { message = "Class name is required." });
        }

        var newClass = new SchoolClass
        {
            TenantId = _currentUser.TenantId,
            BranchId = dto.BranchId ?? _currentUser.BranchId,
            Name = dto.Name.Trim(),
            Code = dto.Code?.Trim(),
            DisplayOrder = dto.DisplayOrder,
            IsActive = true,
            AcademicScope = string.IsNullOrWhiteSpace(dto.AcademicScope) ? "Both" : dto.AcademicScope.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _db.SchoolClasses.Add(newClass);

        // Auto-create Sections A and B as per enterprise standard (Class sections: A and B)
        var secA = new SchoolSection
        {
            TenantId = _currentUser.TenantId,
            BranchId = newClass.BranchId,
            ClassId = newClass.Id,
            Name = "A",
            MaxCapacity = 45,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };
        var secB = new SchoolSection
        {
            TenantId = _currentUser.TenantId,
            BranchId = newClass.BranchId,
            ClassId = newClass.Id,
            Name = "B",
            MaxCapacity = 45,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };
        _db.SchoolSections.AddRange(secA, secB);
        await _db.SaveChangesAsync();

        var sectionsList = new List<SchoolSectionDto>
        {
            new SchoolSectionDto(secA.Id, secA.TenantId, secA.ClassId, newClass.Name, secA.Name, secA.MaxCapacity, null, null, secA.IsActive, secA.CreatedAt, secA.BranchId),
            new SchoolSectionDto(secB.Id, secB.TenantId, secB.ClassId, newClass.Name, secB.Name, secB.MaxCapacity, null, null, secB.IsActive, secB.CreatedAt, secB.BranchId)
        };

        return CreatedAtAction(nameof(GetClassById), new { id = newClass.Id }, new SchoolClassDto(
            newClass.Id,
            newClass.TenantId,
            newClass.Name,
            newClass.Code,
            newClass.DisplayOrder,
            newClass.IsActive,
            newClass.CreatedAt,
            newClass.BranchId,
            0,
            0,
            sectionsList,
            newClass.AcademicScope
        ));
    }

    [HttpPut("classes/{id}")]
    public async Task<IActionResult> UpdateClass(Guid id, [FromBody] UpdateSchoolClassDto dto)
    {
        var c = await _db.SchoolClasses.FindAsync(id);
        if (c == null) return NotFound();

        if (string.IsNullOrWhiteSpace(dto.Name))
        {
            return BadRequest(new { message = "Class name is required." });
        }

        c.Name = dto.Name.Trim();
        c.Code = dto.Code?.Trim();
        c.DisplayOrder = dto.DisplayOrder;
        c.IsActive = dto.IsActive;
        if (!string.IsNullOrWhiteSpace(dto.AcademicScope))
        {
            c.AcademicScope = dto.AcademicScope.Trim();
        }

        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("classes/{id}")]
    public async Task<IActionResult> DeleteClass(Guid id)
    {
        var c = await _db.SchoolClasses.Include(x => x.Sections).FirstOrDefaultAsync(x => x.Id == id);
        if (c == null) return NotFound();

        var studentCount = await _db.Students.CountAsync(s => s.ClassId == id);
        if (studentCount > 0)
        {
            return BadRequest(new { message = $"Cannot delete class with {studentCount} active students. Please transfer or reassign students first." });
        }

        _db.SchoolClasses.Remove(c);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    #endregion

    #region Sections Management

    [HttpGet("sections")]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<SchoolSectionDto>>> GetSections([FromQuery] Guid? classId = null)
    {
        var query = _db.SchoolSections
            .Include(s => s.Class)
            .Include(s => s.Room)
            .Include(s => s.ClassTeacher)
            .AsNoTracking();
        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value);
        }

        var sections = await query
            .OrderBy(s => s.Class != null ? s.Class.DisplayOrder : 0)
            .ThenBy(s => s.Name)
            .Select(s => new SchoolSectionDto(
                s.Id,
                s.TenantId,
                s.ClassId,
                s.Class != null ? s.Class.Name : null,
                s.Name,
                s.MaxCapacity,
                s.RoomId,
                s.Room != null ? s.Room.RoomNumber : null,
                s.IsActive,
                s.CreatedAt,
                s.BranchId,
                _db.Students.Count(st => st.SectionId == s.Id && st.IsActive),
                s.ClassTeacherId,
                s.ClassTeacher != null ? s.ClassTeacher.FullName : null,
                s.ClassTeacher != null ? s.ClassTeacher.EmployeeCode : null,
                s.ClassTeacher != null ? s.ClassTeacher.PhoneNumber : null
            ))
            .ToListAsync();

        return Ok(sections);
    }

    [HttpPost("sections")]
    public async Task<ActionResult<SchoolSectionDto>> CreateSection([FromBody] CreateSchoolSectionDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
        {
            return BadRequest(new { message = "Section name is required." });
        }

        var parentClass = await _db.SchoolClasses.FindAsync(dto.ClassId);
        if (parentClass == null)
        {
            return BadRequest(new { message = "Selected class not found." });
        }

        var section = new SchoolSection
        {
            TenantId = _currentUser.TenantId,
            BranchId = dto.BranchId ?? _currentUser.BranchId,
            ClassId = dto.ClassId,
            Name = dto.Name.Trim(),
            MaxCapacity = dto.MaxCapacity > 0 ? dto.MaxCapacity : 45,
            RoomId = dto.RoomId,
            ClassTeacherId = dto.ClassTeacherId,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        _db.SchoolSections.Add(section);
        await _db.SaveChangesAsync();

        string? roomNumber = null;
        if (section.RoomId.HasValue)
        {
            var room = await _db.Rooms.FindAsync(section.RoomId.Value);
            roomNumber = room?.RoomNumber;
        }

        string? classTeacherName = null;
        string? classTeacherCode = null;
        string? classTeacherPhone = null;
        if (section.ClassTeacherId.HasValue)
        {
            var teacher = await _db.Teachers.FindAsync(section.ClassTeacherId.Value);
            classTeacherName = teacher?.FullName;
            classTeacherCode = teacher?.EmployeeCode;
            classTeacherPhone = teacher?.PhoneNumber;
        }

        return Ok(new SchoolSectionDto(
            section.Id,
            section.TenantId,
            section.ClassId,
            parentClass.Name,
            section.Name,
            section.MaxCapacity,
            section.RoomId,
            roomNumber,
            section.IsActive,
            section.CreatedAt,
            section.BranchId,
            0,
            section.ClassTeacherId,
            classTeacherName,
            classTeacherCode,
            classTeacherPhone
        ));
    }

    [HttpPut("sections/{id}")]
    public async Task<IActionResult> UpdateSection(Guid id, [FromBody] UpdateSchoolSectionDto dto)
    {
        var section = await _db.SchoolSections.FindAsync(id);
        if (section == null) return NotFound();

        if (string.IsNullOrWhiteSpace(dto.Name))
        {
            return BadRequest(new { message = "Section name is required." });
        }

        section.Name = dto.Name.Trim();
        section.MaxCapacity = dto.MaxCapacity > 0 ? dto.MaxCapacity : 45;
        section.RoomId = dto.RoomId;
        section.ClassTeacherId = dto.ClassTeacherId;
        section.IsActive = dto.IsActive;

        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("sections/{id}")]
    public async Task<IActionResult> DeleteSection(Guid id)
    {
        var section = await _db.SchoolSections.FindAsync(id);
        if (section == null) return NotFound();

        var studentCount = await _db.Students.CountAsync(s => s.SectionId == id);
        if (studentCount > 0)
        {
            return BadRequest(new { message = $"Cannot delete section with {studentCount} assigned students. Please reassign students first." });
        }

        _db.SchoolSections.Remove(section);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("class-teachers-matrix")]
    public async Task<ActionResult<IEnumerable<ClassTeacherMatrixItemDto>>> GetClassTeachersMatrix()
    {
        var classes = await _db.SchoolClasses
            .AsNoTracking()
            .Include(c => c.Sections)
                .ThenInclude(s => s.ClassTeacher)
            .AsSplitQuery()
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.Name)
            .ToListAsync();

        var studentCounts = await _db.Students
            .AsNoTracking()
            .Where(st => st.SectionId.HasValue && st.IsActive)
            .GroupBy(st => st.SectionId!.Value)
            .Select(g => new { SectionId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SectionId, x => x.Count);

        var sectionAssignments = await _db.TeacherBatchAssignments
            .AsNoTracking()
            .Where(a => a.SectionId.HasValue && a.IsActive)
            .Select(a => new { a.SectionId, a.Subject })
            .ToListAsync();

        var subjectsBySection = sectionAssignments
            .GroupBy(a => a.SectionId!.Value)
            .ToDictionary(
                g => g.Key,
                g => g.Select(x => x.Subject).Where(s => !string.IsNullOrWhiteSpace(s)).Distinct().ToList()
            );

        var periodCountsBySection = sectionAssignments
            .GroupBy(a => a.SectionId!.Value)
            .ToDictionary(g => g.Key, g => g.Count());

        var matrix = new List<ClassTeacherMatrixItemDto>();
        foreach (var c in classes)
        {
            foreach (var s in c.Sections.OrderBy(s => s.Name))
            {
                var studentCount = studentCounts.GetValueOrDefault(s.Id, 0);
                var assignedSubjects = subjectsBySection.GetValueOrDefault(s.Id, new List<string>());
                var periodsCount = periodCountsBySection.GetValueOrDefault(s.Id, 0);

                matrix.Add(new ClassTeacherMatrixItemDto(
                    s.Id,
                    s.Name,
                    c.Id,
                    c.Name,
                    s.MaxCapacity,
                    studentCount,
                    s.ClassTeacherId,
                    s.ClassTeacher?.FullName,
                    s.ClassTeacher?.EmployeeCode,
                    s.ClassTeacher?.PhoneNumber,
                    s.IsActive,
                    assignedSubjects,
                    periodsCount
                ));
            }
        }
        return Ok(matrix);
    }

    private static int ParseTimeSlotSortMinutes(string? timeSlot)
    {
        if (string.IsNullOrWhiteSpace(timeSlot)) return int.MaxValue;
        var startToken = timeSlot.Split('-')[0].Trim();
        var match = System.Text.RegularExpressions.Regex.Match(startToken, @"^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        if (!match.Success) return int.MaxValue;
        int hr = int.Parse(match.Groups[1].Value);
        int min = int.Parse(match.Groups[2].Value);
        string mer = match.Groups[3].Value.ToUpperInvariant();
        if (mer == "PM" && hr < 12) hr += 12;
        if (mer == "AM" && hr == 12) hr = 0;
        return hr * 60 + min;
    }

    [HttpGet("sections/{sectionId}/routine")]
    public async Task<ActionResult<IEnumerable<SectionPeriodRoutineDto>>> GetSectionRoutine(Guid sectionId)
    {
        var section = await _db.SchoolSections.AsNoTracking()
            .Include(s => s.Class)
            .FirstOrDefaultAsync(s => s.Id == sectionId);
        if (section == null) return NotFound(new { message = "Section not found." });

        var assignmentsRaw = await _db.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Where(a => a.SectionId == sectionId && a.IsActive)
            .ToListAsync();

        var assignments = assignmentsRaw
            .OrderBy(a => ParseTimeSlotSortMinutes(a.TimeSlot))
            .ThenBy(a => a.Subject)
            .ToList();

        var list = assignments.Select(a => new SectionPeriodRoutineDto(
            a.Id,
            section.Id,
            section.Name,
            section.ClassId,
            section.Class?.Name ?? "Class",
            a.TeacherId,
            a.Teacher?.FullName ?? "Unknown",
            a.Teacher?.EmployeeCode ?? "N/A",
            a.Teacher?.PhoneNumber,
            a.Subject,
            a.DaysOfWeek,
            a.TimeSlot,
            section.ClassTeacherId == a.TeacherId,
            a.AssignedAt
        )).ToList();

        return Ok(list);
    }

    [HttpGet("routines/all")]
    public async Task<ActionResult<IEnumerable<SectionPeriodRoutineDto>>> GetAllSchoolRoutines()
    {
        var tenantId = _currentUser.TenantId;
        var assignmentsRaw = await _db.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Where(a => a.TenantId == tenantId && a.IsActive && a.SectionId.HasValue)
            .ToListAsync();

        var assignments = assignmentsRaw
            .OrderBy(a => ParseTimeSlotSortMinutes(a.TimeSlot))
            .ThenBy(a => a.Subject)
            .ToList();

        var list = assignments.Select(a => new SectionPeriodRoutineDto(
            a.Id,
            a.SectionId!.Value,
            a.Section?.Name ?? "Section",
            a.ClassId ?? a.Section?.ClassId ?? Guid.Empty,
            a.Class?.Name ?? a.Section?.Class?.Name ?? "Class",
            a.TeacherId,
            a.Teacher?.FullName ?? "Unknown",
            a.Teacher?.EmployeeCode ?? "N/A",
            a.Teacher?.PhoneNumber,
            a.Subject,
            a.DaysOfWeek,
            a.TimeSlot,
            a.Section?.ClassTeacherId == a.TeacherId,
            a.AssignedAt
        )).ToList();

        return Ok(list);
    }

    #region School Period Slots & Timetable Timings

    private static SchoolPeriodSlotDto ToPeriodSlotDto(SchoolPeriodSlot s) => new(
        s.Id,
        s.TenantId,
        s.BranchId,
        s.Branch?.Name,
        s.Name,
        s.StartTime,
        s.EndTime,
        s.TimeSlot,
        s.IsBreak,
        s.DisplayOrder,
        s.IsActive,
        s.CreatedAt,
        !string.IsNullOrWhiteSpace(s.SlotType) ? s.SlotType : (s.IsBreak ? "Break" : "Teaching")
    );

    [HttpGet("period-slots")]
    public async Task<ActionResult<IEnumerable<SchoolPeriodSlotDto>>> GetPeriodSlots([FromQuery] Guid? branchId = null, [FromQuery] bool activeOnly = true)
    {
        var tenantId = _currentUser.TenantId;
        var query = _db.SchoolPeriodSlots.AsNoTracking()
            .Include(s => s.Branch)
            .Where(s => s.TenantId == tenantId);

        if (branchId.HasValue)
        {
            var branchSpecific = await query
                .Where(s => s.BranchId == branchId.Value && (!activeOnly || s.IsActive))
                .OrderBy(s => s.DisplayOrder)
                .ToListAsync();

            if (branchSpecific.Any())
            {
                return Ok(branchSpecific.Select(ToPeriodSlotDto));
            }
        }

        // Global / Institute-wide default slots (BranchId == null)
        var globalSlots = await query
            .Where(s => s.BranchId == null && (!activeOnly || s.IsActive))
            .OrderBy(s => s.DisplayOrder)
            .ToListAsync();

        if (globalSlots.Any())
        {
            return Ok(globalSlots.Select(ToPeriodSlotDto));
        }

        var effectiveBranch = branchId ?? _currentUser.BranchId;
        if (effectiveBranch.HasValue)
        {
            var userBranchSlots = await query
                .Where(s => s.BranchId == effectiveBranch.Value && (!activeOnly || s.IsActive))
                .OrderBy(s => s.DisplayOrder)
                .ToListAsync();

            if (userBranchSlots.Any())
            {
                return Ok(userBranchSlots.Select(ToPeriodSlotDto));
            }
        }

        return Ok(Enumerable.Empty<SchoolPeriodSlotDto>());
    }

    [HttpPost("period-slots/bulk")]
    public async Task<ActionResult<IEnumerable<SchoolPeriodSlotDto>>> BulkSavePeriodSlots([FromBody] BulkSaveSchoolPeriodSlotsDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;
        var existing = await _db.SchoolPeriodSlots
            .Where(s => s.TenantId == tenantId && (s.BranchId == targetBranchId || s.BranchId == dto.BranchId || (dto.BranchId == null && s.BranchId == null)))
            .ToListAsync();

        _db.SchoolPeriodSlots.RemoveRange(existing);

        var newSlots = new List<SchoolPeriodSlot>();
        int order = 1;
        foreach (var item in dto.Slots)
        {
            var timeSlot = !string.IsNullOrWhiteSpace(item.TimeSlot)
                ? item.TimeSlot.Trim()
                : $"{item.StartTime.Trim()} - {item.EndTime.Trim()}";

            var slotType = !string.IsNullOrWhiteSpace(item.SlotType)
                ? item.SlotType.Trim()
                : (item.IsBreak ? "Break" : "Teaching");

            newSlots.Add(new SchoolPeriodSlot
            {
                TenantId = tenantId,
                BranchId = targetBranchId,
                Name = item.Name.Trim(),
                StartTime = item.StartTime.Trim(),
                EndTime = item.EndTime.Trim(),
                TimeSlot = timeSlot,
                IsBreak = item.IsBreak || slotType.Equals("Break", StringComparison.OrdinalIgnoreCase),
                SlotType = slotType,
                DisplayOrder = item.DisplayOrder > 0 ? item.DisplayOrder : order++,
                IsActive = item.IsActive
            });
        }

        await _db.SchoolPeriodSlots.AddRangeAsync(newSlots);
        await _db.SaveChangesAsync();

        return Ok(newSlots.OrderBy(s => s.DisplayOrder).Select(ToPeriodSlotDto));
    }

    [HttpPost("period-slots/generate-preview")]
    public ActionResult<IEnumerable<CreateSchoolPeriodSlotDto>> GeneratePeriodSlotsPreview([FromBody] GeneratePeriodSlotsRequestDto req)
    {
        if (!DateTime.TryParseExact(req.SchoolStartTime.Trim(), new[] { "hh:mm tt", "h:mm tt", "HH:mm", "H:mm" },
            System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var currentStart))
        {
            currentStart = DateTime.Today.AddHours(8);
        }

        var result = new List<CreateSchoolPeriodSlotDto>();
        int periodNumber = 1;
        int order = 1;

        for (int i = 1; i <= req.TotalPeriods; i++)
        {
            var periodEnd = currentStart.AddMinutes(req.PeriodDurationMinutes);
            var startStr = currentStart.ToString("hh:mm tt");
            var endStr = periodEnd.ToString("hh:mm tt");
            var slotStr = $"{startStr} - {endStr}";

            result.Add(new CreateSchoolPeriodSlotDto(
                req.BranchId,
                $"Period {periodNumber}",
                startStr,
                endStr,
                slotStr,
                false,
                order++,
                true,
                "Teaching"
            ));

            currentStart = periodEnd;
            periodNumber++;

            if (req.BreakAfterPeriod.HasValue && req.BreakAfterPeriod.Value == i && req.BreakDurationMinutes.HasValue && req.BreakDurationMinutes.Value > 0)
            {
                var breakEnd = currentStart.AddMinutes(req.BreakDurationMinutes.Value);
                var breakStartStr = currentStart.ToString("hh:mm tt");
                var breakEndStr = breakEnd.ToString("hh:mm tt");
                var breakSlotStr = $"{breakStartStr} - {breakEndStr}";

                result.Add(new CreateSchoolPeriodSlotDto(
                    req.BranchId,
                    "Recess / Lunch Break",
                    breakStartStr,
                    breakEndStr,
                    breakSlotStr,
                    true,
                    order++,
                    true,
                    "Break"
                ));

                currentStart = breakEnd;
            }

            if (req.ActivityAfterPeriod.HasValue && req.ActivityAfterPeriod.Value == i && req.ActivityDurationMinutes.HasValue && req.ActivityDurationMinutes.Value > 0)
            {
                var actEnd = currentStart.AddMinutes(req.ActivityDurationMinutes.Value);
                var actStartStr = currentStart.ToString("hh:mm tt");
                var actEndStr = actEnd.ToString("hh:mm tt");
                var actSlotStr = $"{actStartStr} - {actEndStr}";
                var actName = !string.IsNullOrWhiteSpace(req.ActivityName) ? req.ActivityName.Trim() : "Quiz / Activity";
                var actType = !string.IsNullOrWhiteSpace(req.ActivityType) ? req.ActivityType.Trim() : "Activity";

                result.Add(new CreateSchoolPeriodSlotDto(
                    req.BranchId,
                    actName,
                    actStartStr,
                    actEndStr,
                    actSlotStr,
                    false,
                    order++,
                    true,
                    actType
                ));

                currentStart = actEnd;
            }
        }

        return Ok(result);
    }

    [HttpDelete("period-slots/{id}")]
    public async Task<ActionResult> DeletePeriodSlot(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var slot = await _db.SchoolPeriodSlots.FirstOrDefaultAsync(s => s.Id == id && s.TenantId == tenantId);
        if (slot == null) return NotFound(new { message = "Period slot not found." });

        _db.SchoolPeriodSlots.Remove(slot);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Period slot removed successfully." });
    }

    [HttpGet("smart-bell-settings")]
    public async Task<ActionResult<SmartBellSettingDto>> GetSmartBellSettings([FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var targetBranchId = branchId ?? _currentUser.BranchId;

        var setting = await _db.SmartBellSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && (s.BranchId == targetBranchId || s.BranchId == null));

        if (setting == null)
        {
            return Ok(new SmartBellSettingDto(
                Guid.Empty,
                tenantId,
                targetBranchId,
                true,
                2,
                true,
                "hi-IN",
                "ElectricGong",
                3,
                8,
                12,
                100,
                "AllCall",
                true,
                "ध्यान दें: {periodName} समाप्त होने में {remainingMinutes} मिनट शेष हैं। कृपया अपना व्याख्यान समेटें।",
                "Attention: {periodName} is ending in {remainingMinutes} minutes. Please wrap up the lesson.",
                "{periodName} का समय समाप्त हो चुका है।",
                "{periodName} has concluded.",
                true,
                "08:45 AM",
                15,
                5,
                "Mon,Tue,Wed,Thu,Fri,Sat",
                "ध्यान दें: सभी शिक्षक एवं विद्यार्थीगण, प्रातःकालीन प्रार्थना सभा के लिए कृपया मुख्य प्रांगण में एकत्रित हों।",
                "Attention: All teachers and students, please assemble in the main hall or ground for morning prayer assembly.",
                "प्रार्थना सभा संपन्न हुई। सभी विद्यार्थी कतारबद्ध होकर अनुशासित रूप से अपनी कक्षाओं में प्रस्थान करें।",
                "Morning prayer has concluded. Students, please proceed to your respective classrooms in an orderly queue.",
                true,
                false,
                null,
                3,
                "All",
                DateTime.UtcNow
            ));
        }

        return Ok(new SmartBellSettingDto(
            setting.Id,
            setting.TenantId,
            setting.BranchId,
            setting.IsEnabled,
            setting.PreBellWarningMinutes,
            setting.VoiceAnnouncementEnabled,
            setting.VoiceLanguage,
            setting.BellType,
            setting.BellDurationSeconds,
            setting.LunchBellDurationSeconds,
            setting.DismissalBellDurationSeconds,
            setting.Volume,
            setting.BroadcastMode,
            setting.SilentOnHolidays,
            setting.WarningTemplateHi,
            setting.WarningTemplateEn,
            setting.PeriodOverTemplateHi,
            setting.PeriodOverTemplateEn,
            setting.IsAssemblyEnabled,
            setting.AssemblyStartTime,
            setting.AssemblyDurationMinutes,
            setting.AssemblyWarningLeadMinutes,
            setting.AssemblyDaysOfWeek,
            setting.AssemblyWarningTemplateHi,
            setting.AssemblyWarningTemplateEn,
            setting.AssemblyDismissalTemplateHi,
            setting.AssemblyDismissalTemplateEn,
            setting.EmergencySirenEnabled,
            setting.IsPhysicalRelayEnabled,
            setting.PhysicalRelayWebhookUrl,
            setting.PhysicalRelayPulseSeconds,
            setting.DivisionScope,
            setting.UpdatedAt
        ));
    }

    [HttpPost("smart-bell-settings")]
    public async Task<ActionResult<SmartBellSettingDto>> SaveSmartBellSettings([FromBody] SaveSmartBellSettingDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;

        var setting = await _db.SmartBellSettings
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && (s.BranchId == targetBranchId || (targetBranchId == null && s.BranchId == null)));

        if (setting == null)
        {
            setting = new SmartBellSetting
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                BranchId = targetBranchId
            };
            _db.SmartBellSettings.Add(setting);
        }

        setting.IsEnabled = dto.IsEnabled;
        setting.PreBellWarningMinutes = Math.Clamp(dto.PreBellWarningMinutes, 1, 10);
        setting.VoiceAnnouncementEnabled = dto.VoiceAnnouncementEnabled;
        setting.VoiceLanguage = string.IsNullOrWhiteSpace(dto.VoiceLanguage) ? "hi-IN" : dto.VoiceLanguage.Trim();
        setting.BellType = string.IsNullOrWhiteSpace(dto.BellType) ? "ElectricGong" : dto.BellType.Trim();
        setting.BellDurationSeconds = Math.Clamp(dto.BellDurationSeconds, 1, 30);
        setting.LunchBellDurationSeconds = Math.Clamp(dto.LunchBellDurationSeconds, 1, 30);
        setting.DismissalBellDurationSeconds = Math.Clamp(dto.DismissalBellDurationSeconds, 1, 30);
        setting.Volume = Math.Clamp(dto.Volume, 0, 100);
        setting.BroadcastMode = string.IsNullOrWhiteSpace(dto.BroadcastMode) ? "AllCall" : dto.BroadcastMode.Trim();
        setting.SilentOnHolidays = dto.SilentOnHolidays;
        setting.WarningTemplateHi = dto.WarningTemplateHi ?? "ध्यान दें: {periodName} समाप्त होने में {remainingMinutes} मिनट शेष हैं। कृपया अपना व्याख्यान समेटें।";
        setting.WarningTemplateEn = dto.WarningTemplateEn ?? "Attention: {periodName} is ending in {remainingMinutes} minutes. Please wrap up the lesson.";
        setting.PeriodOverTemplateHi = dto.PeriodOverTemplateHi ?? "{periodName} का समय समाप्त हो चुका है।";
        setting.PeriodOverTemplateEn = dto.PeriodOverTemplateEn ?? "{periodName} has concluded.";

        setting.IsAssemblyEnabled = dto.IsAssemblyEnabled;
        setting.AssemblyStartTime = string.IsNullOrWhiteSpace(dto.AssemblyStartTime) ? "08:45 AM" : dto.AssemblyStartTime.Trim();
        setting.AssemblyDurationMinutes = Math.Clamp(dto.AssemblyDurationMinutes, 5, 60);
        setting.AssemblyWarningLeadMinutes = Math.Clamp(dto.AssemblyWarningLeadMinutes, 1, 15);
        setting.AssemblyDaysOfWeek = string.IsNullOrWhiteSpace(dto.AssemblyDaysOfWeek) ? "Mon,Tue,Wed,Thu,Fri,Sat" : dto.AssemblyDaysOfWeek.Trim();
        setting.AssemblyWarningTemplateHi = dto.AssemblyWarningTemplateHi ?? "ध्यान दें: सभी शिक्षक एवं विद्यार्थीगण, प्रातःकालीन प्रार्थना सभा के लिए कृपया मुख्य प्रांगण में एकत्रित हों।";
        setting.AssemblyWarningTemplateEn = dto.AssemblyWarningTemplateEn ?? "Attention: All teachers and students, please assemble in the main hall or ground for morning prayer assembly.";
        setting.AssemblyDismissalTemplateHi = dto.AssemblyDismissalTemplateHi ?? "प्रार्थना सभा संपन्न हुई। सभी विद्यार्थी कतारबद्ध होकर अनुशासित रूप से अपनी कक्षाओं में प्रस्थान करें।";
        setting.AssemblyDismissalTemplateEn = dto.AssemblyDismissalTemplateEn ?? "Morning prayer has concluded. Students, please proceed to your respective classrooms in an orderly queue.";
        setting.EmergencySirenEnabled = dto.EmergencySirenEnabled;
        setting.IsPhysicalRelayEnabled = dto.IsPhysicalRelayEnabled;
        setting.PhysicalRelayWebhookUrl = string.IsNullOrWhiteSpace(dto.PhysicalRelayWebhookUrl) ? null : dto.PhysicalRelayWebhookUrl.Trim();
        setting.PhysicalRelayPulseSeconds = Math.Clamp(dto.PhysicalRelayPulseSeconds, 1, 10);
        setting.DivisionScope = string.IsNullOrWhiteSpace(dto.DivisionScope) ? "All" : dto.DivisionScope.Trim();
        setting.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new SmartBellSettingDto(
            setting.Id,
            setting.TenantId,
            setting.BranchId,
            setting.IsEnabled,
            setting.PreBellWarningMinutes,
            setting.VoiceAnnouncementEnabled,
            setting.VoiceLanguage,
            setting.BellType,
            setting.BellDurationSeconds,
            setting.LunchBellDurationSeconds,
            setting.DismissalBellDurationSeconds,
            setting.Volume,
            setting.BroadcastMode,
            setting.SilentOnHolidays,
            setting.WarningTemplateHi,
            setting.WarningTemplateEn,
            setting.PeriodOverTemplateHi,
            setting.PeriodOverTemplateEn,
            setting.IsAssemblyEnabled,
            setting.AssemblyStartTime,
            setting.AssemblyDurationMinutes,
            setting.AssemblyWarningLeadMinutes,
            setting.AssemblyDaysOfWeek,
            setting.AssemblyWarningTemplateHi,
            setting.AssemblyWarningTemplateEn,
            setting.AssemblyDismissalTemplateHi,
            setting.AssemblyDismissalTemplateEn,
            setting.EmergencySirenEnabled,
            setting.IsPhysicalRelayEnabled,
            setting.PhysicalRelayWebhookUrl,
            setting.PhysicalRelayPulseSeconds,
            setting.DivisionScope,
            setting.UpdatedAt
        ));
    }

    private static SchoolActivityTypeDto ToActivityTypeDto(SchoolActivityType a) => new(
        a.Id,
        a.BranchId,
        a.Name,
        a.DisplayNameHi,
        a.Icon,
        a.ColorHex,
        a.DisplayOrder,
        a.IsActive
    );

    [HttpGet("activity-types")]
    public async Task<ActionResult<IEnumerable<SchoolActivityTypeDto>>> GetActivityTypes([FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var existing = await _db.SchoolActivityTypes
            .Where(a => a.TenantId == tenantId && (branchId == null || a.BranchId == null || a.BranchId == branchId))
            .OrderBy(a => a.DisplayOrder)
            .ToListAsync();

        if (existing.Count == 0)
        {
            var defaults = new List<SchoolActivityType>
            {
                new() { TenantId = tenantId, BranchId = branchId, Name = "Quiz", DisplayNameHi = "प्रश्नोत्तरी", Icon = "psychology", ColorHex = "#7e22ce", DisplayOrder = 1 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Play", DisplayNameHi = "खेलकूद", Icon = "sports_soccer", ColorHex = "#15803d", DisplayOrder = 2 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Activity", DisplayNameHi = "गतिविधि", Icon = "local_activity", ColorHex = "#0f766e", DisplayOrder = 3 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Assembly", DisplayNameHi = "प्रार्थना सभा", Icon = "groups", ColorHex = "#c2410c", DisplayOrder = 4 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Dance", DisplayNameHi = "नृत्य", Icon = "music_note", ColorHex = "#be185d", DisplayOrder = 5 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Singing", DisplayNameHi = "गायन", Icon = "mic", ColorHex = "#6d28d9", DisplayOrder = 6 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Art", DisplayNameHi = "कला", Icon = "palette", ColorHex = "#0e7490", DisplayOrder = 7 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Drawing", DisplayNameHi = "ड्राइंग", Icon = "brush", ColorHex = "#4338ca", DisplayOrder = 8 },
                new() { TenantId = tenantId, BranchId = branchId, Name = "Antakshri", DisplayNameHi = "अंताक्षरी", Icon = "celebration", ColorHex = "#a16207", DisplayOrder = 9 }
            };
            await _db.SchoolActivityTypes.AddRangeAsync(defaults);
            await _db.SaveChangesAsync();
            existing = defaults;
        }

        return Ok(existing.Select(ToActivityTypeDto));
    }

    [HttpPost("activity-types")]
    public async Task<ActionResult<SchoolActivityTypeDto>> CreateActivityType([FromBody] CreateSchoolActivityTypeDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var cleanName = dto.Name.Trim();

        var existing = await _db.SchoolActivityTypes
            .FirstOrDefaultAsync(a => a.TenantId == tenantId && a.Name.ToLower() == cleanName.ToLower());
        if (existing != null)
        {
            return Ok(ToActivityTypeDto(existing));
        }

        var maxOrder = await _db.SchoolActivityTypes
            .Where(a => a.TenantId == tenantId)
            .MaxAsync(a => (int?)a.DisplayOrder) ?? 0;

        var entity = new SchoolActivityType
        {
            TenantId = tenantId,
            BranchId = dto.BranchId,
            Name = cleanName,
            DisplayNameHi = !string.IsNullOrWhiteSpace(dto.DisplayNameHi) ? dto.DisplayNameHi.Trim() : cleanName,
            Icon = !string.IsNullOrWhiteSpace(dto.Icon) ? dto.Icon.Trim() : "local_activity",
            ColorHex = !string.IsNullOrWhiteSpace(dto.ColorHex) ? dto.ColorHex.Trim() : "#7e22ce",
            DisplayOrder = dto.DisplayOrder > 0 ? dto.DisplayOrder : maxOrder + 1,
            IsActive = dto.IsActive
        };

        _db.SchoolActivityTypes.Add(entity);
        await _db.SaveChangesAsync();

        return Ok(ToActivityTypeDto(entity));
    }

    [HttpDelete("activity-types/{id}")]
    public async Task<ActionResult> DeleteActivityType(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var act = await _db.SchoolActivityTypes.FirstOrDefaultAsync(a => a.Id == id && a.TenantId == tenantId);
        if (act == null) return NotFound(new { message = "Activity type not found." });

        _db.SchoolActivityTypes.Remove(act);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Activity type deleted successfully." });
    }

    #endregion

    [HttpPost("sections/{sectionId}/routine")]
    public async Task<ActionResult<SectionPeriodRoutineDto>> AddSectionPeriod(Guid sectionId, [FromBody] CreateSectionPeriodRequestDto dto)
    {
        var section = await _db.SchoolSections
            .Include(s => s.Class)
            .FirstOrDefaultAsync(s => s.Id == sectionId);
        if (section == null) return NotFound(new { message = "Section not found." });

        var teacher = await _db.Teachers.FindAsync(dto.TeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.TeacherId && s.Status == "Settled");
        if (!teacher.IsActive || isFnFSettled)
        {
            return BadRequest(new { message = $"Cannot assign period to {teacher.FullName}: Faculty member is inactive or offboarded (FnF settled)." });
        }

        // Clash Detection: Check if another teacher is already scheduled in this section at this time slot
        if (!dto.AllowClashOverride && !string.IsNullOrWhiteSpace(dto.TimeSlot) && !string.IsNullOrWhiteSpace(dto.DaysOfWeek))
        {
            var newDays = dto.DaysOfWeek.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            var existingSectionPeriods = await _db.TeacherBatchAssignments
                .Include(a => a.Teacher)
                .Where(a => a.SectionId == sectionId && a.IsActive && a.TimeSlot == dto.TimeSlot.Trim() && (!dto.ReplaceExistingAssignmentId.HasValue || a.Id != dto.ReplaceExistingAssignmentId.Value))
                .ToListAsync();

            foreach (var existing in existingSectionPeriods)
            {
                if (!string.IsNullOrWhiteSpace(existing.DaysOfWeek))
                {
                    var existingDays = existing.DaysOfWeek.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                    var commonDays = newDays.Intersect(existingDays, StringComparer.OrdinalIgnoreCase).ToList();
                    if (commonDays.Any())
                    {
                        var assignedTeacherName = existing.Teacher?.FullName ?? "Unknown Faculty";
                        var msg = existing.TeacherId != dto.TeacherId
                            ? $"इस Class में इस समय ({existing.TimeSlot}) पर पहले से ही दूसरे अध्यापक {assignedTeacherName} ({existing.Subject}) को assign किया जा चुका है।"
                            : $"इस Class में इस समय ({existing.TimeSlot}) पर {assignedTeacherName} पहले से ही {existing.Subject} पढ़ा रहे हैं।";

                        return Conflict(new {
                            message = msg,
                            existingAssignmentId = existing.Id,
                            existingTeacherName = assignedTeacherName,
                            existingSubject = existing.Subject,
                            requiresOverride = false,
                            canReplace = existing.TeacherId != dto.TeacherId
                        });
                    }
                }
            }

            // Clash Detection 2: Check if teacher has an existing overlapping assignment elsewhere
            var existingTeacherAssignments = await _db.TeacherBatchAssignments
                .Include(a => a.Batch)
                .Include(a => a.Class)
                .Include(a => a.Section)
                .Where(a => a.TeacherId == dto.TeacherId && a.IsActive && a.TimeSlot == dto.TimeSlot.Trim() && (!dto.ReplaceExistingAssignmentId.HasValue || a.Id != dto.ReplaceExistingAssignmentId.Value))
                .ToListAsync();

            foreach (var existing in existingTeacherAssignments)
            {
                if (!string.IsNullOrWhiteSpace(existing.DaysOfWeek))
                {
                    var existingDays = existing.DaysOfWeek.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                    var commonDays = newDays.Intersect(existingDays, StringComparer.OrdinalIgnoreCase).ToList();
                    if (commonDays.Any())
                    {
                        var targetName = existing.Batch != null ? existing.Batch.Name : $"{existing.Class?.Name} - {existing.Section?.Name}";
                        return Conflict(new {
                            message = $"Schedule Clash: {teacher.FullName} is already scheduled for {targetName} ({existing.Subject}) on {string.Join(", ", commonDays)} at {existing.TimeSlot}.",
                            clashDetails = $"Occupied by {targetName}",
                            requiresOverride = true
                        });
                    }
                }
            }
        }

        TeacherBatchAssignment assignment;
        if (dto.ReplaceExistingAssignmentId.HasValue)
        {
            assignment = await _db.TeacherBatchAssignments.FindAsync(dto.ReplaceExistingAssignmentId.Value)
                ?? new TeacherBatchAssignment { TenantId = _currentUser.TenantId, ClassId = section.ClassId, SectionId = section.Id, IsActive = true };

            assignment.TeacherId = dto.TeacherId;
            assignment.Subject = dto.Subject.Trim();
            assignment.DaysOfWeek = dto.DaysOfWeek?.Trim();
            assignment.TimeSlot = dto.TimeSlot?.Trim();
            assignment.AssignedAt = DateTime.UtcNow;

            if (assignment.Id == Guid.Empty)
            {
                _db.TeacherBatchAssignments.Add(assignment);
            }
        }
        else
        {
            assignment = new TeacherBatchAssignment
            {
                TenantId = _currentUser.TenantId,
                TeacherId = dto.TeacherId,
                ClassId = section.ClassId,
                SectionId = section.Id,
                Subject = dto.Subject.Trim(),
                DaysOfWeek = dto.DaysOfWeek?.Trim(),
                TimeSlot = dto.TimeSlot?.Trim(),
                IsActive = true,
                AssignedAt = DateTime.UtcNow
            };
            _db.TeacherBatchAssignments.Add(assignment);
        }

        await _db.SaveChangesAsync();

        var resultDto = new SectionPeriodRoutineDto(
            assignment.Id,
            section.Id,
            section.Name,
            section.ClassId,
            section.Class?.Name ?? "Class",
            teacher.Id,
            teacher.FullName,
            teacher.EmployeeCode,
            teacher.PhoneNumber,
            assignment.Subject,
            assignment.DaysOfWeek,
            assignment.TimeSlot,
            section.ClassTeacherId == teacher.Id,
            assignment.AssignedAt
        );

        return Ok(resultDto);
    }

    [HttpPut("sections/routine/{assignmentId}")]
    public async Task<ActionResult<SectionPeriodRoutineDto>> UpdateSectionPeriod(Guid assignmentId, [FromBody] CreateSectionPeriodRequestDto dto)
    {
        var assignment = await _db.TeacherBatchAssignments
            .Include(a => a.Section)
                .ThenInclude(s => s.Class)
            .FirstOrDefaultAsync(a => a.Id == assignmentId);

        if (assignment == null) return NotFound(new { message = "Period assignment not found." });

        var teacher = await _db.Teachers.FindAsync(dto.TeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.TeacherId && s.Status == "Settled");
        if (!teacher.IsActive || isFnFSettled)
        {
            return BadRequest(new { message = $"Cannot assign period to {teacher.FullName}: Faculty member is inactive or offboarded (FnF settled)." });
        }

        assignment.TeacherId = dto.TeacherId;
        assignment.Subject = dto.Subject.Trim();
        assignment.DaysOfWeek = dto.DaysOfWeek?.Trim();
        assignment.TimeSlot = dto.TimeSlot?.Trim();
        assignment.AssignedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        var isClassTeacher = assignment.Section?.ClassTeacherId == teacher.Id;
        return Ok(new SectionPeriodRoutineDto(
            assignment.Id,
            assignment.SectionId ?? Guid.Empty,
            assignment.Section?.Name ?? "Section",
            assignment.ClassId ?? Guid.Empty,
            assignment.Section?.Class?.Name ?? "Class",
            teacher.Id,
            teacher.FullName,
            teacher.EmployeeCode,
            teacher.PhoneNumber,
            assignment.Subject,
            assignment.DaysOfWeek,
            assignment.TimeSlot,
            isClassTeacher,
            assignment.AssignedAt
        ));
    }

    [HttpDelete("sections/routine/{assignmentId}")]
    public async Task<IActionResult> RemoveSectionPeriod(Guid assignmentId)
    {
        var assignment = await _db.TeacherBatchAssignments.FindAsync(assignmentId);
        if (assignment == null) return NotFound(new { message = "Period assignment not found." });

        _db.TeacherBatchAssignments.Remove(assignment);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPatch("sections/{id}/class-teacher")]
    public async Task<IActionResult> QuickAssignClassTeacher(Guid id, [FromBody] QuickAssignClassTeacherDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/classes", MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        var section = await _db.SchoolSections
            .Include(s => s.Class)
            .FirstOrDefaultAsync(s => s.Id == id);

        if (section == null) return NotFound(new { message = "Section not found." });

        if (dto.ClassTeacherId.HasValue)
        {
            var teacher = await _db.Teachers.FindAsync(dto.ClassTeacherId.Value);
            if (teacher == null) return NotFound(new { message = "Teacher not found." });

            var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.ClassTeacherId.Value && s.Status == "Settled");
            if (!teacher.IsActive || isFnFSettled)
            {
                return BadRequest(new { message = $"Cannot assign {teacher.FullName}: Faculty member is inactive or offboarded (FnF settled)." });
            }

            // Check if teacher is already assigned to another active section
            var existingAssignment = await _db.SchoolSections
                .Include(s => s.Class)
                .FirstOrDefaultAsync(s => s.ClassTeacherId == dto.ClassTeacherId.Value && s.Id != id && s.IsActive);

            if (existingAssignment != null)
            {
                if (!dto.ForceReassign)
                {
                    return Conflict(new {
                        message = $"{teacher.FullName} is already assigned as Class Teacher for {existingAssignment.Class?.Name} - {existingAssignment.Name}.",
                        alreadyAssignedSectionId = existingAssignment.Id,
                        alreadyAssignedSectionName = $"{existingAssignment.Class?.Name} - {existingAssignment.Name}",
                        teacherName = teacher.FullName,
                        requiresConfirmation = true
                    });
                }
                else
                {
                    // Reassign: Clear old assignment
                    existingAssignment.ClassTeacherId = null;
                }
            }

            section.ClassTeacherId = dto.ClassTeacherId.Value;
        }
        else
        {
            section.ClassTeacherId = null;
        }

        await _db.SaveChangesAsync();

        var updatedTeacher = section.ClassTeacherId.HasValue ? await _db.Teachers.FindAsync(section.ClassTeacherId.Value) : null;
        return Ok(new {
            sectionId = section.Id,
            sectionName = section.Name,
            className = section.Class?.Name,
            classTeacherId = section.ClassTeacherId,
            classTeacherName = updatedTeacher?.FullName,
            classTeacherEmployeeCode = updatedTeacher?.EmployeeCode,
            classTeacherPhone = updatedTeacher?.PhoneNumber,
            message = section.ClassTeacherId.HasValue
                ? $"Assigned {updatedTeacher?.FullName} as Class Teacher for {section.Class?.Name} - {section.Name}."
                : $"Unassigned Class Teacher for {section.Class?.Name} - {section.Name}."
        });
    }

    #endregion

    #region School + Coaching Integration & Dual Enrollment

    [HttpGet("students/search")]
    public async Task<ActionResult<IEnumerable<object>>> SearchSchoolStudents([FromQuery] string query)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Trim().Length < 2)
        {
            return Ok(new List<object>());
        }

        var q = query.Trim().ToLower();
        var students = await _db.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.IsActive && (
                s.StudentName.ToLower().Contains(q) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(q)) ||
                (s.RollNumber.ToLower().Contains(q)) ||
                (s.ParentWhatsAppPhone.Contains(q))
            ))
            .Take(15)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Address,
                s.ProfilePhoto,
                s.AdmissionNumber,
                s.SchoolRollNumber,
                s.CoachingRollNumber,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                ClassId = s.ClassId,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionId = s.SectionId,
                SectionName = s.Section != null ? s.Section.Name : null,
                BatchId = s.BatchId,
                BatchName = s.Batch != null ? s.Batch.Name : null
            })
            .ToListAsync();

        return Ok(students);
    }

    [HttpPost("students/enroll-coaching")]
    public async Task<ActionResult<object>> EnrollSchoolStudentInCoaching([FromBody] EnrollSchoolStudentInCoachingDto dto)
    {
        var student = await _db.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .FirstOrDefaultAsync(s => s.Id == dto.StudentId);

        if (student == null)
        {
            return NotFound(new { message = "Student not found." });
        }

        var batch = await _db.Batches.FindAsync(dto.BatchId);
        if (batch == null)
        {
            return BadRequest(new { message = "Selected coaching batch not found." });
        }

        // Assign coaching batch and mark as coaching student
        student.BatchId = dto.BatchId;
        student.IsCoachingStudent = true;

        // Preserve school roll number if currently in RollNumber
        if (string.IsNullOrWhiteSpace(student.SchoolRollNumber) && !string.IsNullOrWhiteSpace(student.RollNumber) && !student.RollNumber.StartsWith("CH"))
        {
            student.SchoolRollNumber = student.RollNumber;
        }

        if (!string.IsNullOrWhiteSpace(dto.CoachingRollNumber))
        {
            student.CoachingRollNumber = dto.CoachingRollNumber.Trim();
        }
        else
        {
            // Build batch-wise roll number using AcademicYear (e.g. "2026-2027" => "2027")
            var ayParts = batch.AcademicYear?.Split('-');
            var ayShort = ayParts != null && ayParts.Length >= 2
                ? ayParts[^1].Trim()
                : (batch.AcademicYear ?? DateTime.UtcNow.Year.ToString());

            // Anti-duplicate: find existing roll numbers in this batch to determine max sequence
            var existingRolls = await _db.Students
                .AsNoTracking()
                .Where(s => s.BatchId == dto.BatchId && s.Id != student.Id)
                .Select(s => new { s.RollNumber, s.CoachingRollNumber })
                .ToListAsync();

            int maxSeq = 0;
            foreach (var item in existingRolls)
            {
                var rollStr = !string.IsNullOrWhiteSpace(item.CoachingRollNumber) ? item.CoachingRollNumber : item.RollNumber;
                if (!string.IsNullOrWhiteSpace(rollStr))
                {
                    var dashIndex = rollStr.LastIndexOf('-');
                    if (dashIndex >= 0 && dashIndex < rollStr.Length - 1)
                    {
                        if (int.TryParse(rollStr.Substring(dashIndex + 1), out int parsedNum))
                        {
                            if (parsedNum > maxSeq) maxSeq = parsedNum;
                        }
                    }
                }
            }

            int nextSeq = Math.Max(maxSeq + 1, existingRolls.Count + 1);
            var rollNumber = $"CH{ayShort}-{nextSeq:D3}";

            // Guarantee uniqueness across the whole tenant
            while (await _db.Students.AsNoTracking().AnyAsync(s => (s.RollNumber == rollNumber || s.CoachingRollNumber == rollNumber) && s.Id != student.Id))
            {
                nextSeq++;
                rollNumber = $"CH{ayShort}-{nextSeq:D3}";
            }

            student.CoachingRollNumber = rollNumber;
        }

        student.CoachingJoiningDate = dto.CoachingJoiningDate ?? DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = $"Student '{student.StudentName}' successfully enrolled into coaching batch '{batch.Name}'.",
            studentId = student.Id,
            studentName = student.StudentName,
            batchId = batch.Id,
            batchName = batch.Name,
            coachingRollNumber = student.CoachingRollNumber,
            isSchoolStudent = student.IsSchoolStudent,
            isCoachingStudent = student.IsCoachingStudent
        });
    }

    [HttpGet("stats")]
    public async Task<ActionResult<object>> GetUnifiedStats()
    {
        var totalSchoolStudents = await _db.Students.CountAsync(s => s.IsActive && s.IsSchoolStudent);
        var totalCoachingStudents = await _db.Students.CountAsync(s => s.IsActive && s.IsCoachingStudent);
        var dualEnrolledStudents = await _db.Students.CountAsync(s => s.IsActive && s.IsSchoolStudent && s.IsCoachingStudent);
        var totalClasses = await _db.SchoolClasses.CountAsync(c => c.IsActive);
        var totalBatches = await _db.Batches.CountAsync();

        return Ok(new
        {
            TotalSchoolStudents = totalSchoolStudents,
            TotalCoachingStudents = totalCoachingStudents,
            DualEnrolledStudents = dualEnrolledStudents,
            TotalClasses = totalClasses,
            TotalBatches = totalBatches
        });
    }

    #endregion

    #region Student Promotion & Academic Transition

    [HttpGet("promotions/class-exams")]
    public async Task<ActionResult<List<ClassExamDto>>> GetClassExams(
        [FromQuery] Guid? classId,
        [FromQuery] Guid? batchId,
        [FromQuery] string? academicYear)
    {
        if ((!classId.HasValue || classId.Value == Guid.Empty) && (!batchId.HasValue || batchId.Value == Guid.Empty))
            return BadRequest(new { message = "ClassId or BatchId is required." });

        var query = _db.Tests
            .AsNoTracking()
            .Include(t => t.MarksList)
            .AsQueryable();

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(t => t.BatchId == batchId.Value);
        }
        else if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(t => t.ClassId == classId.Value);
        }

        if (!string.IsNullOrWhiteSpace(academicYear))
        {
            query = query.Where(t => t.AcademicYear == academicYear);
        }

        var exams = await query
            .OrderByDescending(t => t.TestDate)
            .Select(t => new ClassExamDto(
                t.Id,
                t.Title,
                t.Subject,
                t.ExamType ?? "Annual Exam",
                t.AcademicYear ?? "2025-2026",
                t.MaxMarks,
                t.PassingMarks,
                t.TestDate,
                t.MarksList.Count
            ))
            .ToListAsync();

        return Ok(exams);
    }

    [HttpGet("promotions/candidates")]
    public async Task<ActionResult<PromotionCandidatesPagedResultDto>> GetPromotionCandidates(
        [FromQuery] Guid? fromClassId,
        [FromQuery] Guid? fromSectionId,
        [FromQuery] Guid? fromBatchId,
        [FromQuery] string? academicYear,
        [FromQuery] Guid? examId,
        [FromQuery] decimal? passingPercentage = null,
        [FromQuery] string scope = "School",
        [FromQuery] string? examType = null,
        [FromQuery] string? targetAcademicYear = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? examResultFilter = null,
        [FromQuery] string? eligibilityFilter = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = "asc")
    {
        bool isCoaching = string.Equals(scope, "Coaching", StringComparison.OrdinalIgnoreCase) || (fromBatchId.HasValue && fromBatchId.Value != Guid.Empty);
        var tenantId = _currentUser.TenantId;

        if (isCoaching)
        {
            if (!fromBatchId.HasValue || fromBatchId.Value == Guid.Empty)
                return BadRequest(new { message = "FromBatchId is required for coaching batch migration." });
        }
        else
        {
            if (!fromClassId.HasValue || fromClassId.Value == Guid.Empty)
                return BadRequest(new { message = "FromClassId is required." });
        }

        var setting = await _db.ExamSettings.AsNoTracking().FirstOrDefaultAsync(x => x.TenantId == tenantId);
        decimal effectivePassingPct = passingPercentage.HasValue && passingPercentage.Value > 0
            ? passingPercentage.Value
            : (setting?.PassingPercentage ?? 33m);
        int effectiveCompartmentMax = setting?.MaxCompartmentSubjects ?? 2;
        bool allowGrace = setting?.AllowGraceMarks ?? true;
        int maxGrace = setting?.MaxGraceMarks ?? 5;

        int clampedPage = Math.Max(1, page);
        int clampedPageSize = Math.Clamp(pageSize, 1, 200);

        var query = _db.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BranchId == branchId.Value);
        }

        if (isCoaching)
        {
            query = query.Where(s => s.BatchId == fromBatchId!.Value);
        }
        else
        {
            query = query.Where(s => s.IsSchoolStudent && s.ClassId == fromClassId!.Value);
            if (fromSectionId.HasValue && fromSectionId.Value != Guid.Empty)
            {
                query = query.Where(s => s.SectionId == fromSectionId.Value);
            }
        }

        var students = await query
            .OrderBy(s => isCoaching
                ? (s.CoachingRollNumber != null && s.CoachingRollNumber != "" ? s.CoachingRollNumber : s.RollNumber)
                : (s.SchoolRollNumber != null && s.SchoolRollNumber != "" ? s.SchoolRollNumber : s.RollNumber))
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        // Check existing promotions for target session (Zero Duplicate Promotion Shield)
        var studentIdsList = students.Select(s => s.Id).ToList();

        // Efficient server-side SQL aggregation for pending dues and attendance
        var duesMap = new Dictionary<Guid, decimal>();
        var attMap = new Dictionary<Guid, int>();
        if (studentIdsList.Count > 0)
        {
            var duesList = await _db.FeeInvoices
                .AsNoTracking()
                .Where(f => f.TenantId == tenantId &&
                            studentIdsList.Contains(f.StudentId) &&
                            f.Status != InvoiceStatus.Cancelled &&
                            f.InvoiceCategory != "Inventory")
                .GroupBy(f => f.StudentId)
                .Select(g => new { StudentId = g.Key, TotalDues = g.Sum(f => f.TotalAmount - f.PaidAmount) })
                .ToListAsync();
            duesMap = duesList.ToDictionary(x => x.StudentId, x => Math.Max(0m, x.TotalDues));

            var attList = await _db.StudentAttendances
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && studentIdsList.Contains(a.StudentId))
                .GroupBy(a => a.StudentId)
                .Select(g => new
                {
                    StudentId = g.Key,
                    Total = g.Count(),
                    Present = g.Count(a => a.Status == TeacherAttendanceStatus.Present)
                })
                .ToListAsync();
            attMap = attList.ToDictionary(
                x => x.StudentId,
                x => x.Total > 0 ? (int)Math.Round((double)x.Present / x.Total * 100) : 100);
        }
        var scopeName = isCoaching ? "Coaching" : "School";
        var effectiveTargetSession = !string.IsNullOrWhiteSpace(targetAcademicYear)
            ? targetAcademicYear.Trim()
            : null;
        var priorPromotionsMap = new Dictionary<Guid, string>();
        if (!string.IsNullOrWhiteSpace(effectiveTargetSession) && studentIdsList.Count > 0)
        {
            var priorRecords = await _db.StudentPromotionHistories
                .AsNoTracking()
                .Include(h => h.ToClass)
                .Include(h => h.ToBatch)
                .Where(h => h.TenantId == tenantId &&
                            studentIdsList.Contains(h.StudentId) &&
                            h.Scope == scopeName &&
                            h.ToAcademicYear == effectiveTargetSession &&
                            (h.ResultStatus == "Promoted" || h.ResultStatus == "Migrated" || h.ResultStatus == "Passed with Grace" || h.ResultStatus == "Double Promoted" || h.ResultStatus == "Graduated"))
                .OrderByDescending(h => h.PromotionDate)
                .ToListAsync();
            foreach (var pr in priorRecords)
            {
                if (!priorPromotionsMap.ContainsKey(pr.StudentId))
                {
                    var destLabel = pr.ResultStatus == "Graduated"
                        ? "Graduated / Alumni"
                        : (isCoaching ? (pr.ToBatch?.Name ?? "Target Batch") : (pr.ToClass?.Name ?? "Next Class"));
                    priorPromotionsMap[pr.StudentId] = destLabel;
                }
            }
        }

        // Exam evaluation logic (Term/ExamType multi-subject aware)
        List<Test> evaluatedTests = new();
        if (examId.HasValue && examId.Value != Guid.Empty)
        {
            var test = await _db.Tests
                .AsNoTracking()
                .Include(t => t.MarksList)
                .FirstOrDefaultAsync(t => t.TenantId == tenantId && t.Id == examId.Value);
            if (test != null) evaluatedTests.Add(test);
        }
        else if (!string.IsNullOrWhiteSpace(academicYear))
        {
            var tQuery = _db.Tests
                .AsNoTracking()
                .Include(t => t.MarksList)
                .Where(t => t.TenantId == tenantId && t.AcademicYear == academicYear);
            if (isCoaching)
                tQuery = tQuery.Where(t => t.BatchId == fromBatchId!.Value);
            else
                tQuery = tQuery.Where(t => t.ClassId == fromClassId!.Value);

            if (!string.IsNullOrWhiteSpace(examType))
            {
                tQuery = tQuery.Where(t => t.ExamType == examType);
            }

            evaluatedTests = await tQuery.ToListAsync();
        }
        else
        {
            var tQuery = _db.Tests
                .AsNoTracking()
                .Include(t => t.MarksList)
                .Where(t => t.TenantId == tenantId);
            if (isCoaching)
                tQuery = tQuery.Where(t => t.BatchId == fromBatchId!.Value);
            else
                tQuery = tQuery.Where(t => t.ClassId == fromClassId!.Value);

            if (!string.IsNullOrWhiteSpace(examType))
            {
                tQuery = tQuery.Where(t => t.ExamType == examType);
            }

            evaluatedTests = await tQuery
                .OrderByDescending(t => t.TestDate)
                .Take(10)
                .ToListAsync();
        }

        bool hasUnlockedMarks = evaluatedTests.Any(t => !t.IsMarksLocked);

        var result = students.Select(s =>
        {
            var totalDues = duesMap.TryGetValue(s.Id, out var dVal) ? dVal : 0m;
            var attPct = attMap.TryGetValue(s.Id, out var aVal) ? aVal : 100;

            bool isAlreadyPromoted = priorPromotionsMap.TryGetValue(s.Id, out var prevPromotedDest);

            // Compute exam marks for student
            decimal? examMarksObtained = null;
            decimal? examMaxMarks = null;
            decimal? examPercentage = null;
            string? examResultStatus = null;
            string? examGrade = null;
            int? failedSubjectsOut = null;
            string suggestedStatus = "Detained";

            if (evaluatedTests.Any())
            {
                var studentMarks = evaluatedTests
                    .SelectMany(t => t.MarksList.Where(m => m.StudentId == s.Id).Select(m => new { Test = t, Mark = m }))
                    .ToList();

                if (studentMarks.Any())
                {
                    decimal totalMax = studentMarks.Sum(x => x.Test.MaxMarks);
                    decimal totalObt = studentMarks.Where(x => !x.Mark.IsAbsent).Sum(x => x.Mark.MarksObtained);
                    bool hasAbsent = studentMarks.Any(x => x.Mark.IsAbsent);
                    int failedSubjects = 0;
                    decimal totalDeficit = 0;

                    foreach (var sm in studentMarks)
                    {
                        decimal testPass = sm.Test.PassingMarks > 0 ? sm.Test.PassingMarks : Math.Round(sm.Test.MaxMarks * (effectivePassingPct / 100m), 1);
                        if (sm.Mark.IsAbsent || sm.Mark.MarksObtained < testPass)
                        {
                            failedSubjects++;
                            if (!sm.Mark.IsAbsent)
                            {
                                totalDeficit += (testPass - sm.Mark.MarksObtained);
                            }
                        }
                    }
                    failedSubjectsOut = failedSubjects;

                    examMarksObtained = totalObt;
                    examMaxMarks = totalMax;
                    examPercentage = totalMax > 0 ? Math.Round((totalObt / totalMax) * 100, 1) : 0;

                    // Determine grade
                    if (examPercentage >= 90) examGrade = "A+";
                    else if (examPercentage >= 80) examGrade = "A";
                    else if (examPercentage >= 70) examGrade = "B";
                    else if (examPercentage >= 60) examGrade = "C";
                    else if (examPercentage >= effectivePassingPct) examGrade = "D";
                    else examGrade = "F";

                    if (hasAbsent && totalObt == 0)
                    {
                        examResultStatus = "Absent";
                        suggestedStatus = "Detained";
                    }
                    else if (failedSubjects == 0 && examPercentage >= effectivePassingPct)
                    {
                        examResultStatus = "Passed";
                        suggestedStatus = "Promoted";
                    }
                    else if (failedSubjects <= effectiveCompartmentMax && failedSubjects > 0)
                    {
                        if (allowGrace && failedSubjects == 1 && totalDeficit > 0 && totalDeficit <= maxGrace)
                        {
                            examResultStatus = "Passed with Grace";
                            suggestedStatus = "Passed with Grace";
                        }
                        else
                        {
                            examResultStatus = "Compartment";
                            suggestedStatus = "Compartment Hold";
                        }
                    }
                    else
                    {
                        examResultStatus = "Failed";
                        suggestedStatus = "Detained";
                    }
                }
                else
                {
                    examResultStatus = "Pending Evaluation";
                    suggestedStatus = "Detained";
                }
            }
            else
            {
                examResultStatus = "Pending Evaluation";
                suggestedStatus = "Detained";
            }

            if (s.IsSuspended)
            {
                suggestedStatus = "Hold (Suspended)";
            }
            else if (isAlreadyPromoted)
            {
                suggestedStatus = "Already Promoted";
            }

            return new PromotionCandidateDto(
                s.Id,
                s.StudentName,
                s.AdmissionNumber ?? "N/A",
                s.RollNumber,
                s.SchoolRollNumber,
                s.CoachingRollNumber,
                s.ClassId ?? Guid.Empty,
                s.Class?.Name ?? "Class",
                s.SectionId,
                s.Section?.Name,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Gender,
                s.ProfilePhoto,
                totalDues,
                attPct,
                s.IsCoachingStudent,
                s.BatchId,
                s.Batch?.Name,
                examMarksObtained,
                examMaxMarks,
                examPercentage,
                examResultStatus,
                examGrade,
                suggestedStatus,
                s.IsSuspended,
                s.SuspensionReason,
                isAlreadyPromoted,
                prevPromotedDest,
                failedSubjectsOut,
                hasUnlockedMarks
            );
        }).ToList();

        // Full class-level summary counts before filter/pagination
        int totalClassCount = result.Count;
        int evaluableCount = result.Count(x => !x.IsSuspended && !x.AlreadyPromotedInSession);
        int pendingEvaluationCount = result.Count(x => x.ExamResultStatus == "Pending Evaluation" || x.ExamResultStatus == "No Exam Record");
        int suspendedHoldCount = result.Count(x => x.IsSuspended);
        int alreadyPromotedCount = result.Count(x => x.AlreadyPromotedInSession);
        int passedCount = result.Count(x => x.ExamResultStatus == "Passed" || x.ExamResultStatus == "Passed with Grace");
        int failedCount = result.Count(x => x.ExamResultStatus == "Failed" || x.ExamResultStatus == "Absent");
        int compartmentCount = result.Count(x => x.ExamResultStatus == "Compartment");

        // Server-side Searching & Filtering
        IEnumerable<PromotionCandidateDto> filtered = result;

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            filtered = filtered.Where(c =>
                (c.StudentName ?? "").ToLowerInvariant().Contains(term) ||
                (c.AdmissionNumber ?? "").ToLowerInvariant().Contains(term) ||
                (c.CurrentRollNumber ?? "").ToLowerInvariant().Contains(term) ||
                (c.SchoolRollNumber ?? "").ToLowerInvariant().Contains(term) ||
                (c.CoachingRollNumber ?? "").ToLowerInvariant().Contains(term) ||
                (c.ParentName ?? "").ToLowerInvariant().Contains(term) ||
                (c.ParentWhatsAppPhone ?? "").ToLowerInvariant().Contains(term) ||
                (c.CurrentSectionName ?? "").ToLowerInvariant().Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(examResultFilter))
        {
            var ef = examResultFilter.Trim();
            filtered = filtered.Where(c => string.Equals(c.ExamResultStatus, ef, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(eligibilityFilter))
        {
            filtered = eligibilityFilter.Trim().ToLowerInvariant() switch
            {
                "eligible" => filtered.Where(c => !c.IsSuspended && !c.AlreadyPromotedInSession),
                "hasdues" => filtered.Where(c => c.PendingDues > 0),
                "cleareddues" => filtered.Where(c => c.PendingDues <= 0),
                "lowattendance" => filtered.Where(c => c.AttendancePercentage < 75),
                "suspended" => filtered.Where(c => c.IsSuspended),
                "alreadypromoted" => filtered.Where(c => c.AlreadyPromotedInSession),
                _ => filtered
            };
        }

        // Server-side Header Sorting
        bool desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        static int ParseRollOrder(string? roll) => int.TryParse((roll ?? "").Trim(), out var n) ? n : int.MaxValue;

        IOrderedEnumerable<PromotionCandidateDto> sorted = (sortBy ?? "").Trim().ToLowerInvariant() switch
        {
            "name" => desc
                ? filtered.OrderByDescending(c => c.StudentName)
                : filtered.OrderBy(c => c.StudentName),
            "grade" or "roll" => desc
                ? filtered.OrderByDescending(c => isCoaching ? (c.CoachingBatchName ?? "") : (c.CurrentSectionName ?? ""))
                          .ThenByDescending(c => ParseRollOrder(isCoaching ? (c.CoachingRollNumber ?? c.CurrentRollNumber) : (c.SchoolRollNumber ?? c.CurrentRollNumber)))
                          .ThenByDescending(c => c.StudentName)
                : filtered.OrderBy(c => isCoaching ? (c.CoachingBatchName ?? "") : (c.CurrentSectionName ?? ""))
                          .ThenBy(c => ParseRollOrder(isCoaching ? (c.CoachingRollNumber ?? c.CurrentRollNumber) : (c.SchoolRollNumber ?? c.CurrentRollNumber)))
                          .ThenBy(c => c.StudentName),
            "exam" => desc
                ? filtered.OrderByDescending(c => c.ExamPercentage ?? -1m).ThenByDescending(c => c.ExamMarksObtained ?? -1m)
                : filtered.OrderBy(c => c.ExamPercentage ?? -1m).ThenBy(c => c.ExamMarksObtained ?? -1m),
            "attendance" or "metrics" => desc
                ? filtered.OrderByDescending(c => c.AttendancePercentage).ThenBy(c => c.PendingDues)
                : filtered.OrderBy(c => c.AttendancePercentage).ThenByDescending(c => c.PendingDues),
            "dues" => desc
                ? filtered.OrderByDescending(c => c.PendingDues)
                : filtered.OrderBy(c => c.PendingDues),
            "status" => desc
                ? filtered.OrderByDescending(c => c.SuggestedStatus ?? "")
                : filtered.OrderBy(c => c.SuggestedStatus ?? ""),
            _ => filtered
                .OrderBy(c => ParseRollOrder(isCoaching ? (c.CoachingRollNumber ?? c.CurrentRollNumber) : (c.SchoolRollNumber ?? c.CurrentRollNumber)))
                .ThenBy(c => c.StudentName)
        };

        var sortedList = sorted.ToList();
        int totalFiltered = sortedList.Count;
        int totalPages = Math.Max(1, (int)Math.Ceiling(totalFiltered / (double)clampedPageSize));
        int safePage = Math.Min(clampedPage, totalPages);
        var pagedItems = sortedList.Skip((safePage - 1) * clampedPageSize).Take(clampedPageSize).ToList();

        return Ok(new PromotionCandidatesPagedResultDto(
            totalFiltered,
            totalClassCount,
            evaluableCount,
            pendingEvaluationCount,
            suspendedHoldCount,
            alreadyPromotedCount,
            passedCount,
            failedCount,
            compartmentCount,
            hasUnlockedMarks,
            safePage,
            clampedPageSize,
            pagedItems
        ));
    }

    [HttpPost("promotions/execute")]
    public async Task<ActionResult<PromotionExecutionResultDto>> ExecutePromotion([FromBody] ExecutePromotionRequestDto dto)
    {
        bool isCoaching = string.Equals(dto.Scope, "Coaching", StringComparison.OrdinalIgnoreCase) || dto.FromBatchId.HasValue;

        if (dto.Promotions == null || dto.Promotions.Count == 0)
            return BadRequest(new { message = "No students selected for promotion / migration." });

        if (isCoaching)
        {
            if (!dto.FromBatchId.HasValue || dto.FromBatchId.Value == Guid.Empty ||
                !dto.ToBatchId.HasValue || dto.ToBatchId.Value == Guid.Empty)
            {
                return BadRequest(new { message = "Source Batch and Destination Batch are required for coaching migration." });
            }

            if (dto.FromBatchId == dto.ToBatchId)
            {
                return BadRequest(new { message = "Destination batch cannot be the same as source batch." });
            }

            var fromBatch = await _db.Batches.FindAsync(dto.FromBatchId.Value);
            var toBatch = await _db.Batches.FindAsync(dto.ToBatchId.Value);

            if (fromBatch == null || toBatch == null)
                return BadRequest(new { message = "Invalid source or destination coaching batch." });

            int migratedCount = 0;
            int retainedCount = 0;
            var migratedIds = new List<Guid>();

            foreach (var item in dto.Promotions)
            {
                var student = await _db.Students
                    .Include(s => s.Batch)
                    .FirstOrDefaultAsync(s => s.Id == item.StudentId);

                if (student == null) continue;

                var oldBatchId = student.BatchId ?? dto.FromBatchId;
                var oldRollNumber = !string.IsNullOrWhiteSpace(student.CoachingRollNumber) ? student.CoachingRollNumber : student.RollNumber;

                var history = new StudentPromotionHistory
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = student.BranchId,
                    StudentId = student.Id,
                    Scope = "Coaching",
                    FromBatchId = oldBatchId,
                    FromRollNumber = oldRollNumber,
                    FromAcademicYear = !string.IsNullOrWhiteSpace(dto.FromAcademicYear) ? dto.FromAcademicYear : (fromBatch.AcademicYear ?? "2025-2026"),
                    ToBatchId = dto.ToBatchId,
                    ToRollNumber = item.NewRollNumber,
                    ToAcademicYear = !string.IsNullOrWhiteSpace(dto.ToAcademicYear) ? dto.ToAcademicYear : (toBatch.AcademicYear ?? "2026-2027"),
                    ResultStatus = item.ResultStatus ?? "Promoted",
                    PromotionDate = DateTime.UtcNow,
                    PromotedBy = User.Identity?.Name ?? _currentUser.UserRole ?? "Administrator",
                    Remarks = !string.IsNullOrWhiteSpace(item.Remarks) ? item.Remarks : $"Migrated from {fromBatch.Name} to {toBatch.Name}",
                    ExamPercentage = item.ExamPercentage,
                    ExamTotalMarks = item.ExamTotalMarks,
                    ExamGrade = item.ExamGrade,
                    ExamResultStatus = item.ExamResultStatus
                };

                _db.StudentPromotionHistories.Add(history);

                if (item.ResultStatus == "Promoted" || item.ResultStatus == "Migrated" || item.ResultStatus == "Passed with Grace" || item.ResultStatus == "Double Promoted")
                {
                    student.BatchId = dto.ToBatchId;
                    student.IsCoachingStudent = true;

                    if (!string.IsNullOrWhiteSpace(item.NewRollNumber))
                    {
                        student.CoachingRollNumber = item.NewRollNumber.Trim();
                        if (!student.IsSchoolStudent || string.IsNullOrWhiteSpace(student.SchoolRollNumber))
                        {
                            student.RollNumber = item.NewRollNumber.Trim();
                        }
                    }

                    migratedCount++;
                    migratedIds.Add(student.Id);
                }
                else if (item.ResultStatus == "Detained" || item.ResultStatus == "Retained")
                {
                    retainedCount++;
                }
            }

            await _db.SaveChangesAsync();

            return Ok(new PromotionExecutionResultDto(
                dto.Promotions.Count,
                migratedCount,
                retainedCount,
                $"Batch migration successfully executed! {migratedCount} student(s) migrated to {toBatch.Name}, {retainedCount} retained in current batch.",
                migratedIds
            ));
        }

        // Standard School Class Promotion & Terminal Graduation
        bool isGraduationBatch = dto.GraduateMode || dto.Promotions.All(p => p.ResultStatus == "Graduated");
        if (!dto.FromClassId.HasValue || dto.FromClassId.Value == Guid.Empty)
        {
            return BadRequest(new { message = "FromClassId is required." });
        }

        if (!isGraduationBatch && (!dto.ToClassId.HasValue || dto.ToClassId.Value == Guid.Empty))
        {
            return BadRequest(new { message = "Destination class (ToClassId) is required unless graduating a terminal class." });
        }

        var fromClass = await _db.SchoolClasses.FirstOrDefaultAsync(c => c.Id == dto.FromClassId.Value && c.TenantId == _currentUser.TenantId);
        SchoolClass? toClass = (dto.ToClassId.HasValue && dto.ToClassId.Value != Guid.Empty)
            ? await _db.SchoolClasses.FirstOrDefaultAsync(c => c.Id == dto.ToClassId.Value && c.TenantId == _currentUser.TenantId)
            : null;

        if (fromClass == null || (!isGraduationBatch && toClass == null))
            return BadRequest(new { message = "Invalid source or destination class." });

        if (toClass != null)
        {
            int fromRank = GetClassRank(fromClass);
            int toRank = GetClassRank(toClass);
            if (toRank <= fromRank)
            {
                return BadRequest(new { message = $"Destination class '{toClass.Name}' must be a higher grade than source class '{fromClass.Name}'. Promoting into the same or a lower class is not permitted." });
            }
        }

        string effectiveToSession = !string.IsNullOrWhiteSpace(dto.ToAcademicYear) ? dto.ToAcademicYear.Trim() : await GetNextAcademicYearAsync();
        string effectiveFromSession = !string.IsNullOrWhiteSpace(dto.FromAcademicYear) ? dto.FromAcademicYear.Trim() : await GetActiveAcademicYearAsync();
        var incomingIds = dto.Promotions.Select(x => x.StudentId).ToList();
        var alreadyPromotedSet = (await _db.StudentPromotionHistories
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId &&
                        incomingIds.Contains(h.StudentId) &&
                        h.Scope == "School" &&
                        h.ToAcademicYear == effectiveToSession &&
                        (h.ResultStatus == "Promoted" || h.ResultStatus == "Passed with Grace" || h.ResultStatus == "Double Promoted" || h.ResultStatus == "Graduated"))
            .Select(h => h.StudentId)
            .Distinct()
            .ToListAsync()).ToHashSet();

        int promotedCount = 0;
        int detainedCount = 0;
        int skippedSuspendedOrDuplicateCount = 0;
        var promotedIds = new List<Guid>();

        var targetClassSections = (!isGraduationBatch && toClass != null)
            ? await _db.SchoolSections
                .AsNoTracking()
                .Where(sec => sec.TenantId == _currentUser.TenantId && sec.ClassId == toClass.Id && sec.IsActive)
                .OrderBy(sec => sec.Name)
                .ToListAsync()
            : new List<SchoolSection>();

        Guid? ResolveTargetSectionId(SchoolSection? currentSection)
        {
            if (isGraduationBatch || toClass == null) return null;
            if (dto.ToSectionId.HasValue && dto.ToSectionId.Value != Guid.Empty) return dto.ToSectionId.Value;
            if (currentSection != null && !string.IsNullOrWhiteSpace(currentSection.Name))
            {
                var curName = currentSection.Name.Trim();
                var matched = targetClassSections.FirstOrDefault(sec =>
                    string.Equals(sec.Name?.Trim(), curName, StringComparison.OrdinalIgnoreCase));
                if (matched != null) return matched.Id;
            }
            return targetClassSections.FirstOrDefault()?.Id;
        }

        foreach (var item in dto.Promotions)
        {
            var student = await _db.Students
                .Include(s => s.Class)
                .Include(s => s.Section)
                .FirstOrDefaultAsync(s => s.Id == item.StudentId && s.TenantId == _currentUser.TenantId);

            if (student == null) continue;

            if (student.IsSuspended)
            {
                skippedSuspendedOrDuplicateCount++;
                continue;
            }

            bool isAdvanceAction = item.ResultStatus == "Promoted" || item.ResultStatus == "Passed with Grace" || item.ResultStatus == "Double Promoted" || item.ResultStatus == "Graduated";
            if (isAdvanceAction && alreadyPromotedSet.Contains(student.Id))
            {
                skippedSuspendedOrDuplicateCount++;
                continue;
            }

            bool isGraduatingStudent = item.ResultStatus == "Graduated" || (dto.GraduateMode && isAdvanceAction);
            var resolvedStatus = isGraduatingStudent ? "Graduated" : (item.ResultStatus ?? "Promoted");
            var oldClassId = student.ClassId ?? dto.FromClassId;
            var oldSectionId = student.SectionId;
            var oldRollNumber = !string.IsNullOrWhiteSpace(student.SchoolRollNumber) ? student.SchoolRollNumber : student.RollNumber;
            Guid? resolvedToSectionId = ResolveTargetSectionId(student.Section);

            var history = new StudentPromotionHistory
            {
                TenantId = _currentUser.TenantId,
                BranchId = student.BranchId,
                StudentId = student.Id,
                Scope = "School",
                FromClassId = oldClassId,
                FromSectionId = oldSectionId,
                FromRollNumber = oldRollNumber,
                FromAcademicYear = effectiveFromSession,
                ToClassId = isGraduatingStudent ? null : dto.ToClassId,
                ToSectionId = isGraduatingStudent ? null : resolvedToSectionId,
                ToRollNumber = isGraduatingStudent ? oldRollNumber : item.NewRollNumber,
                ToAcademicYear = effectiveToSession,
                ResultStatus = resolvedStatus,
                PromotionDate = DateTime.UtcNow,
                PromotedBy = User.Identity?.Name ?? _currentUser.UserRole ?? "Administrator",
                Remarks = !string.IsNullOrWhiteSpace(item.Remarks)
                    ? item.Remarks
                    : (isGraduatingStudent ? $"Graduated / Pass-Out from {fromClass.Name}" : $"Promoted from {fromClass.Name} to {toClass?.Name}"),
                ExamPercentage = item.ExamPercentage,
                ExamTotalMarks = item.ExamTotalMarks,
                ExamGrade = item.ExamGrade,
                ExamResultStatus = item.ExamResultStatus
            };

            _db.StudentPromotionHistories.Add(history);

            if (isGraduatingStudent)
            {
                student.IsActive = false;
                student.LeavingDate = DateTime.UtcNow;
                student.LeavingReason = "Graduated";
                promotedCount++;
                promotedIds.Add(student.Id);
            }
            else if (resolvedStatus == "Promoted" || resolvedStatus == "Passed with Grace" || resolvedStatus == "Double Promoted")
            {
                student.ClassId = dto.ToClassId;
                student.SectionId = resolvedToSectionId;

                if (!string.IsNullOrWhiteSpace(item.NewRollNumber))
                {
                    student.SchoolRollNumber = item.NewRollNumber.Trim();
                    if (!student.IsCoachingStudent || string.IsNullOrWhiteSpace(student.CoachingRollNumber))
                    {
                        student.RollNumber = item.NewRollNumber.Trim();
                    }
                }

                promotedCount++;
                promotedIds.Add(student.Id);
            }
            else
            {
                detainedCount++;
            }
        }

        await _db.SaveChangesAsync();

        var summaryActionLabel = isGraduationBatch ? $"graduated / passed out from {fromClass.Name}" : $"promoted to {toClass?.Name}";
        var skippedNote = skippedSuspendedOrDuplicateCount > 0
            ? $" ({skippedSuspendedOrDuplicateCount} skipped due to active Suspension or Duplicate Session lock)."
            : "";

        return Ok(new PromotionExecutionResultDto(
            dto.Promotions.Count,
            promotedCount,
            detainedCount,
            $"Transition successfully executed! {promotedCount} student(s) {summaryActionLabel}, {detainedCount} retained/held.{skippedNote}",
            promotedIds
        ));
    }

    [HttpGet("promotions/history")]
    public async Task<ActionResult<object>> GetPromotionHistory(
        [FromQuery] Guid? classId,
        [FromQuery] Guid? batchId,
        [FromQuery] string? scope,
        [FromQuery] string? academicYear,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var query = _db.StudentPromotionHistories
            .AsNoTracking()
            .Include(p => p.Student)
            .Include(p => p.FromClass)
            .Include(p => p.FromSection)
            .Include(p => p.ToClass)
            .Include(p => p.ToSection)
            .Include(p => p.FromBatch)
            .Include(p => p.ToBatch)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(scope))
        {
            query = query.Where(p => p.Scope == scope);
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(p => p.FromBatchId == batchId.Value || p.ToBatchId == batchId.Value);
        }
        else if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(p => p.FromClassId == classId.Value || p.ToClassId == classId.Value);
        }

        if (!string.IsNullOrWhiteSpace(academicYear))
        {
            query = query.Where(p => p.ToAcademicYear == academicYear || p.FromAcademicYear == academicYear);
        }

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderByDescending(p => p.PromotionDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new StudentPromotionHistoryDto(
                p.Id,
                p.StudentId,
                p.Student != null ? p.Student.StudentName : "Unknown",
                p.Student != null ? (p.Student.AdmissionNumber ?? "N/A") : "N/A",
                p.FromClassId,
                p.FromClass != null ? p.FromClass.Name : null,
                p.FromSectionId,
                p.FromSection != null ? p.FromSection.Name : null,
                p.FromRollNumber,
                p.FromAcademicYear,
                p.ToClassId,
                p.ToClass != null ? p.ToClass.Name : null,
                p.ToSectionId,
                p.ToSection != null ? p.ToSection.Name : null,
                p.ToRollNumber,
                p.ToAcademicYear,
                p.ResultStatus,
                p.PromotionDate,
                p.PromotedBy,
                p.Remarks,
                p.ExamPercentage,
                p.ExamTotalMarks,
                p.ExamGrade,
                p.Scope,
                p.FromBatchId,
                p.FromBatch != null ? p.FromBatch.Name : null,
                p.ToBatchId,
                p.ToBatch != null ? p.ToBatch.Name : null
            ))
            .ToListAsync();

        return Ok(new
        {
            totalCount,
            page,
            pageSize,
            items
        });
    }

    [HttpPost("promotions/revert")]
    public async Task<ActionResult<object>> RevertPromotion([FromBody] List<Guid> historyIds)
    {
        if (historyIds == null || historyIds.Count == 0)
            return BadRequest(new { message = "No promotion records specified for reversion." });

        int revertedCount = 0;
        foreach (var id in historyIds)
        {
            var history = await _db.StudentPromotionHistories
                .Include(h => h.Student)
                .FirstOrDefaultAsync(h => h.Id == id);

            if (history == null || history.Student == null) continue;

            if (history.Scope == "Coaching" || history.FromBatchId.HasValue)
            {
                history.Student.BatchId = history.FromBatchId;
                if (!string.IsNullOrWhiteSpace(history.FromRollNumber))
                {
                    history.Student.CoachingRollNumber = history.FromRollNumber;
                    if (!history.Student.IsSchoolStudent || string.IsNullOrWhiteSpace(history.Student.SchoolRollNumber))
                    {
                        history.Student.RollNumber = history.FromRollNumber;
                    }
                }
            }
            else
            {
                history.Student.ClassId = history.FromClassId;
                history.Student.SectionId = history.FromSectionId;
                if (history.ResultStatus == "Graduated")
                {
                    history.Student.IsActive = true;
                    history.Student.LeavingDate = null;
                    history.Student.LeavingReason = null;
                }
                if (!string.IsNullOrWhiteSpace(history.FromRollNumber))
                {
                    history.Student.SchoolRollNumber = history.FromRollNumber;
                    if (!history.Student.IsCoachingStudent || string.IsNullOrWhiteSpace(history.Student.CoachingRollNumber))
                    {
                        history.Student.RollNumber = history.FromRollNumber;
                    }
                }
            }

            _db.StudentPromotionHistories.Remove(history);
            revertedCount++;
        }

        await _db.SaveChangesAsync();

        return Ok(new { message = $"Successfully reverted {revertedCount} promotion / migration record(s)." });
    }

    #endregion

    #region Academic Session & Exam Dynamic Helpers

    private async Task<string> GetActiveAcademicYearAsync()
    {
        var setting = await _db.ExamSettings.FirstOrDefaultAsync();
        if (setting != null && !string.IsNullOrWhiteSpace(setting.ActiveAcademicYear))
        {
            return setting.ActiveAcademicYear.Trim();
        }

        var now = DateTime.UtcNow;
        return now.Month >= 4
            ? $"{now.Year}-{now.Year + 1}"
            : $"{now.Year - 1}-{now.Year}";
    }

    private async Task<string> GetNextAcademicYearAsync()
    {
        var setting = await _db.ExamSettings.FirstOrDefaultAsync();
        if (setting != null && !string.IsNullOrWhiteSpace(setting.NextAcademicYear))
        {
            return setting.NextAcademicYear.Trim();
        }

        var now = DateTime.UtcNow;
        return now.Month >= 4
            ? $"{now.Year + 1}-{now.Year + 2}"
            : $"{now.Year}-{now.Year + 1}";
    }

    private const string DefaultStandardExamTypes = "Unit Test 1,Unit Test 2,Quarterly Exam,Half Yearly Exam,Pre-Board Exam,Annual Exam";

    private string GetDynamicRollingSessions(int pastYears = 1, int futureYears = 3)
    {
        var now = DateTime.UtcNow;
        int baseYear = now.Month >= 4 ? now.Year : now.Year - 1;

        var sessions = new List<string>();
        for (int y = baseYear - pastYears; y <= baseYear + futureYears; y++)
        {
            sessions.Add($"{y}-{y + 1}");
        }
        return string.Join(",", sessions);
    }

    #endregion

    #region School Examinations & Marks Entry

    [HttpGet("my-exams")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<StudentMyExamsDto>> GetMyExams(
        [FromQuery] string? academicYear,
        [FromQuery] string? examType,
        [FromQuery] string? category)
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Resolve student for current user
        var student = await _db.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
                .ThenInclude(b => b!.Class)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);

        if (student == null)
        {
            student = await _db.Students.AsNoTracking()
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                    .ThenInclude(b => b!.Class)
                .Include(s => s.Branch)
                .FirstOrDefaultAsync(s => s.ParentUserId == userId && s.TenantId == tenantId);
        }

        if (student == null)
        {
            var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                student = await _db.Students.AsNoTracking()
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Include(s => s.Batch)
                        .ThenInclude(b => b!.Class)
                    .Include(s => s.Branch)
                    .FirstOrDefaultAsync(s =>
                        s.TenantId == tenantId && (
                            (!string.IsNullOrEmpty(user.PhoneNumber) && (s.ParentWhatsAppPhone == user.PhoneNumber || s.EmergencyContactPhone == user.PhoneNumber)) ||
                            (!string.IsNullOrEmpty(user.FullName) && s.StudentName == user.FullName)
                        ));
            }
        }

        if (student == null)
        {
            // Staff / admin preview fallback: first active student
            student = await _db.Students.AsNoTracking()
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                    .ThenInclude(b => b!.Class)
                .Include(s => s.Branch)
                .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive);
        }

        if (student == null)
        {
            return NotFound(new { message = "No active student record linked to this account." });
        }

        var tenantEntity = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        var entitlements = MenuController.ResolveTenantModuleEntitlements(
            tenantEntity?.HasSchoolModule ?? true,
            tenantEntity?.HasCoachingModule ?? false,
            tenantEntity?.HasHostelModule ?? false,
            tenantEntity?.HasLibraryModule ?? false,
            tenantEntity?.HasTransportModule ?? false,
            tenantEntity?.LicensedModules,
            tenantEntity?.HasOrnamentsModule ?? false);
        bool hasSchool = entitlements.HasSchool;
        bool hasCoaching = entitlements.HasCoaching;

        // 2. Resolve Dynamic Academic Sessions from ExamSettings, Tests, and subscribed Batches
        var examSetting = await _db.ExamSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        var activeSession = !string.IsNullOrWhiteSpace(examSetting?.ActiveAcademicYear)
            ? examSetting.ActiveAcademicYear.Trim()
            : await GetActiveAcademicYearAsync();

        var dynamicSessionsSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(examSetting?.AvailableAcademicYears))
        {
            foreach (var s in examSetting.AvailableAcademicYears.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                dynamicSessionsSet.Add(s);
            }
        }

        var testSessions = await _db.Tests.AsNoTracking()
            .Where(t => t.TenantId == tenantId &&
                        !string.IsNullOrWhiteSpace(t.AcademicYear) &&
                        (hasCoaching || !t.BatchId.HasValue))
            .Select(t => t.AcademicYear!)
            .Distinct()
            .ToListAsync();
        foreach (var s in testSessions) dynamicSessionsSet.Add(s.Trim());

        if (hasCoaching)
        {
            var batchSessions = await _db.Batches.AsNoTracking()
                .Where(b => b.TenantId == tenantId && !string.IsNullOrWhiteSpace(b.AcademicYear))
                .Select(b => b.AcademicYear!)
                .Distinct()
                .ToListAsync();
            foreach (var s in batchSessions) dynamicSessionsSet.Add(s.Trim());
            if (!string.IsNullOrWhiteSpace(student.Batch?.AcademicYear)) dynamicSessionsSet.Add(student.Batch.AcademicYear.Trim());
        }

        if (!string.IsNullOrWhiteSpace(activeSession)) dynamicSessionsSet.Add(activeSession);

        if (dynamicSessionsSet.Count == 0)
        {
            foreach (var s in GetDynamicRollingSessions().Split(',')) dynamicSessionsSet.Add(s.Trim());
        }

        var availableSessionsList = dynamicSessionsSet.OrderByDescending(s => s).ToList();

        // If no academic year requested or "All", pick activeSession if it exists in available, or the first available
        var selectedSession = !string.IsNullOrWhiteSpace(academicYear)
            ? academicYear.Trim()
            : (availableSessionsList.Contains(activeSession) ? activeSession : availableSessionsList.FirstOrDefault() ?? activeSession);

        // 3. Resolve Dynamic Exam Types strictly from UI-configured ExamSettings + active DB Tests (zero forced hardcodes)
        var examTypesSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(examSetting?.AvailableExamTypes))
        {
            foreach (var t in examSetting.AvailableExamTypes.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (!hasCoaching && AcademicRuleHelper.IsCoachingOnlyExamType(t)) continue;
                examTypesSet.Add(t);
            }
        }

        var dbExamTypes = await _db.Tests.AsNoTracking()
            .Where(t => t.TenantId == tenantId &&
                        !string.IsNullOrWhiteSpace(t.ExamType) &&
                        (hasCoaching || !t.BatchId.HasValue))
            .Select(t => t.ExamType!)
            .Distinct()
            .ToListAsync();
        foreach (var t in dbExamTypes)
        {
            var trimmed = t.Trim();
            if (!hasCoaching && AcademicRuleHelper.IsCoachingOnlyExamType(trimmed)) continue;
            examTypesSet.Add(trimmed);
        }

        if (examTypesSet.Count == 0)
        {
            foreach (var t in DefaultStandardExamTypes.Split(',')) examTypesSet.Add(t.Trim());
        }

        var availableExamTypesList = examTypesSet.OrderBy(t => t).ToList();

        // 4. Query tests relevant to student's school class, section, or (when licensed) coaching batch
        var testsQuery = _db.Tests
            .AsNoTracking()
            .Include(t => t.EvaluatorTeacher)
            .Include(t => t.MarksList)
            .Include(t => t.Class)
            .Include(t => t.Batch)
            .Where(t => t.TenantId == tenantId &&
                        (hasCoaching || !t.BatchId.HasValue) && (
                (student.ClassId != null && t.ClassId == student.ClassId && (t.SectionId == null || t.SectionId == student.SectionId)) ||
                (hasCoaching && student.BatchId != null && t.BatchId == student.BatchId) ||
                t.MarksList.Any(m => m.StudentId == student.Id)
            ));

        if (!string.IsNullOrWhiteSpace(selectedSession) && selectedSession != "All")
        {
            testsQuery = testsQuery.Where(t => t.AcademicYear == selectedSession || string.IsNullOrEmpty(t.AcademicYear));
        }

        if (!string.IsNullOrWhiteSpace(examType) && examType != "All")
        {
            testsQuery = testsQuery.Where(t => t.ExamType == examType);
        }

        if (!string.IsNullOrWhiteSpace(category) && category != "all")
        {
            if (category.Equals("school", StringComparison.OrdinalIgnoreCase))
            {
                testsQuery = testsQuery.Where(t => t.ClassId != null);
            }
            else if (category.Equals("coaching", StringComparison.OrdinalIgnoreCase))
            {
                testsQuery = testsQuery.Where(t => t.BatchId != null);
            }
        }

        var tests = await testsQuery
            .OrderBy(t => t.TestDate)
            .ThenBy(t => t.Subject)
            .ToListAsync();

        var today = AcademicRuleHelper.GetIstToday();
        decimal effectivePassPct = examSetting?.PassingPercentage > 0m ? examSetting.PassingPercentage : 33m;
        string? gradeScaleJson = examSetting?.GradeScaleJson;
        var defaultFallbackExamType = availableExamTypesList.LastOrDefault(t =>
            t.Contains("Annual", StringComparison.OrdinalIgnoreCase) || t.Contains("Final", StringComparison.OrdinalIgnoreCase))
            ?? availableExamTypesList.FirstOrDefault() ?? "Annual Exam";

        var examItems = new List<StudentMyExamItemDto>();
        decimal totalMaxMarks = 0;
        decimal totalMarksObtained = 0;
        int evaluatedCount = 0;
        int passedCount = 0;
        int failedCount = 0;

        foreach (var t in tests)
        {
            var mark = t.MarksList.FirstOrDefault(m => m.StudentId == student.Id);
            decimal? obtained = (!student.IsSuspended && mark != null && !mark.IsAbsent) ? mark.MarksObtained : null;
            bool isAbsent = mark?.IsAbsent ?? false;
            string? remarks = student.IsSuspended ? "Result Held — Enrollment Temporarily Suspended" : mark?.Remarks;
            int? rank = (!student.IsSuspended && mark != null && mark.Rank > 0) ? mark.Rank : null;

            decimal passMark = t.PassingMarks > 0 ? t.PassingMarks : Math.Round(t.MaxMarks * (effectivePassPct / 100m), 1);
            bool? isPassed = null;
            decimal? pct = null;
            string? grade = null;

            if (mark != null && !student.IsSuspended)
            {
                evaluatedCount++;
                totalMaxMarks += t.MaxMarks;

                if (!isAbsent)
                {
                    totalMarksObtained += mark.MarksObtained;
                    pct = t.MaxMarks > 0 ? Math.Round((mark.MarksObtained / t.MaxMarks) * 100, 1) : 0;
                    isPassed = mark.MarksObtained >= passMark;
                    grade = AcademicRuleHelper.ResolveGrade(pct.Value, gradeScaleJson, effectivePassPct);

                    if (isPassed.Value) passedCount++; else failedCount++;
                }
                else
                {
                    isPassed = false;
                    grade = "ABS";
                    failedCount++;
                }
            }
            else if (mark != null && student.IsSuspended)
            {
                grade = "HOLD";
            }

            int daysRemaining = (int)(t.TestDate.Date - today).TotalDays;

            string itemCategory = (hasCoaching && t.BatchId.HasValue) ? "Coaching" : "School";
            string? itemBatchName = hasCoaching ? (t.Batch?.Name ?? (t.BatchId.HasValue ? student.Batch?.Name : null)) : null;
            string? itemClassName = t.Class?.Name ?? (t.ClassId.HasValue ? student.Class?.Name : null);

            examItems.Add(new StudentMyExamItemDto(
                t.Id,
                t.Title,
                t.Subject,
                !string.IsNullOrWhiteSpace(t.ExamType) ? t.ExamType : defaultFallbackExamType,
                !string.IsNullOrEmpty(t.AcademicYear) ? t.AcademicYear : selectedSession,
                t.TestDate,
                t.MaxMarks,
                passMark,
                student.IsSuspended ? "Withheld" : (t.EvaluationStatus ?? (mark != null ? "MarksEntered" : "Scheduled")),
                t.IsMarksLocked,
                obtained,
                isAbsent,
                pct,
                grade,
                isPassed,
                remarks,
                rank,
                daysRemaining,
                t.EvaluatorTeacher?.FullName,
                itemCategory,
                itemBatchName,
                itemClassName
            ));
        }

        int upcomingCount = examItems.Count(e => e.DaysRemaining >= 0 && e.MarksObtained == null && !e.IsAbsent);
        decimal overallPct = (!student.IsSuspended && totalMaxMarks > 0) ? Math.Round((totalMarksObtained / totalMaxMarks) * 100, 1) : 0;
        string overallGrade = student.IsSuspended
            ? "HOLD"
            : (evaluatedCount > 0 ? AcademicRuleHelper.ResolveGrade(overallPct, gradeScaleJson, effectivePassPct) : "N/A");

        int maxCompAllowed = examSetting?.MaxCompartmentSubjects >= 0 ? examSetting.MaxCompartmentSubjects : 2;
        string resultStatus = student.IsSuspended
            ? "Withheld (Suspended)"
            : (evaluatedCount == 0
                ? "Scheduled"
                : (failedCount == 0 ? "Passed" : (failedCount <= maxCompAllowed ? "Compartment" : "Failed")));

        var summary = new StudentExamPerformanceSummaryDto(
            tests.Count,
            evaluatedCount,
            upcomingCount,
            totalMaxMarks,
            totalMarksObtained,
            overallPct,
            overallGrade,
            passedCount,
            failedCount,
            resultStatus
        );

        string displayClassName = student.Class?.Name ?? (hasCoaching && student.IsCoachingStudent && !student.IsSchoolStudent ? (student.Batch?.Name ?? "Coaching Batch") : "General");

        TimeZoneInfo myIstZone;
        try { myIstZone = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata"); }
        catch { myIstZone = TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "India Standard Time", "IST"); }
        var myNowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, myIstZone);
        var myMonthEndUtc = new DateTime(myNowIst.Year, myNowIst.Month, DateTime.DaysInMonth(myNowIst.Year, myNowIst.Month), 23, 59, 59, DateTimeKind.Utc);
        var myAdmitPolicy = !string.IsNullOrWhiteSpace(examSetting?.AdmitCardFeePolicy) ? examSetting!.AdmitCardFeePolicy : "StrictBlock";
        decimal myMaxAllowedDue = examSetting?.AdmitCardMaxAllowedDue ?? 0m;
        bool myIncludeFutureDue = examSetting?.IncludeFutureInvoicesInAdmitCardDue ?? false;

        var myDuesQuery = _db.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == student.TenantId &&
                        i.StudentId == student.Id &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory");
        if (!myIncludeFutureDue)
        {
            myDuesQuery = myDuesQuery.Where(i => i.DueDate <= myMonthEndUtc);
        }
        decimal myOutstandingDue = Math.Max(0m, await myDuesQuery.SumAsync(i => (decimal?)(i.TotalAmount - i.PaidAmount)) ?? 0m);
        bool myHasFeeOverride = student.ExamFeeOverrideUntilDate.HasValue && student.ExamFeeOverrideUntilDate.Value.Date >= myNowIst.Date;
        bool myIsFeeCleared = myOutstandingDue <= myMaxAllowedDue || myHasFeeOverride;

        var studentInfo = new StudentMyInfoSummaryDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.SchoolRollNumber,
            student.AdmissionNumber,
            student.ClassId,
            displayClassName,
            student.SectionId,
            student.Section?.Name,
            hasCoaching ? student.Batch?.Name : null,
            student.Branch?.Name,
            selectedSession,
            student.ParentName,
            student.ParentWhatsAppPhone ?? student.EmergencyContactPhone,
            student.ParentName,
            student.MotherName,
            student.Gender,
            student.DateOfBirth,
            student.IsSchoolStudent,
            hasCoaching && student.IsCoachingStudent,
            hasCoaching ? student.CoachingRollNumber : null,
            hasCoaching ? student.BatchId : null,
            hasCoaching ? student.Batch?.Subject : null,
            student.ProfilePhoto,
            student.IsSuspended,
            student.SuspensionReason,
            myOutstandingDue,
            myIsFeeCleared,
            myHasFeeOverride,
            myHasFeeOverride ? student.ExamFeeOverrideUntilDate : null,
            myHasFeeOverride ? student.ExamFeeOverrideRemarks : null,
            myAdmitPolicy,
            myMaxAllowedDue
        );

        // Also build consolidated student result if school class is present and student is school student
        ConsolidatedStudentResultDto? consolidated = null;
        if (student.IsSchoolStudent && student.ClassId.HasValue)
        {
            try
            {
                var targetConsExamType = !string.IsNullOrWhiteSpace(examType) && examType != "All"
                    ? examType
                    : (availableExamTypesList.LastOrDefault(t => t.Contains("Annual", StringComparison.OrdinalIgnoreCase) || t.Contains("Final", StringComparison.OrdinalIgnoreCase))
                        ?? availableExamTypesList.LastOrDefault()
                        ?? "Annual Exam");
                var consRes = await GetConsolidatedResults(
                    student.ClassId.Value,
                    selectedSession,
                    targetConsExamType,
                    student.SectionId
                );

                if (consRes.Result is OkObjectResult okObj && okObj.Value is ConsolidatedClassResultDto classRes)
                {
                    consolidated = classRes.Students.FirstOrDefault(s => s.StudentId == student.Id);
                }
                else if (consRes.Value != null)
                {
                    consolidated = consRes.Value.Students.FirstOrDefault(s => s.StudentId == student.Id);
                }
            }
            catch
            {
                // Non-blocking fallback
            }
        }

        return Ok(new StudentMyExamsDto(
            studentInfo,
            summary,
            examItems,
            availableSessionsList,
            availableExamTypesList,
            consolidated
        ));
    }

    [HttpGet("exams")]
    public async Task<ActionResult<object>> GetSchoolExams(
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] string? academicYear,
        [FromQuery] string? examType,
        [FromQuery] string? searchTerm,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var query = _db.Tests
            .AsNoTracking()
            .Where(t => t.ClassId != null);

        if (classId.HasValue && classId != Guid.Empty)
            query = query.Where(t => t.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId != Guid.Empty)
            query = query.Where(t => t.SectionId == sectionId.Value);

        if (!string.IsNullOrWhiteSpace(academicYear))
            query = query.Where(t => t.AcademicYear == academicYear);

        if (!string.IsNullOrWhiteSpace(examType))
            query = query.Where(t => t.ExamType == examType);

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(t => t.Title.ToLower().Contains(term) || t.Subject.ToLower().Contains(term));
        }

        var totalCount = await query.CountAsync();
        var activeSession = await GetActiveAcademicYearAsync();

        // High-performance direct projection: avoids massive Include(MarksList) memory load & Cartesian products
        var pagedExams = await query
            .OrderByDescending(t => t.TestDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.Title,
                t.Subject,
                ExamType = t.ExamType ?? "Annual Exam",
                AcademicYear = t.AcademicYear ?? activeSession,
                ClassId = t.ClassId!.Value,
                ClassName = t.Class != null ? t.Class.Name : "Class",
                t.SectionId,
                SectionName = t.Section != null ? t.Section.Name : null,
                t.MaxMarks,
                t.PassingMarks,
                t.TestDate,
                EvaluatedCount = t.MarksList.Count(),
                t.EvaluatorTeacherId,
                EvaluatorTeacherName = t.EvaluatorTeacher != null ? t.EvaluatorTeacher.FullName : null,
                EvaluatorPhone = t.EvaluatorTeacher != null ? t.EvaluatorTeacher.PhoneNumber : null,
                EvaluationStatus = t.EvaluationStatus ?? "Scheduled",
                t.EvaluationDueDate,
                t.TotalCopiesIssued,
                t.CopiesSubmittedDate,
                t.IsMarksLocked,
                t.MarksLockedAt,
                t.MarksLockedBy,
                t.EvaluationRemarks,
                t.ExamConductedAt,
                t.ExamConductedByUserId
            })
            .ToListAsync();

        // Query student counts ONLY for classes present on current page
        var pagedClassIds = pagedExams.Select(e => e.ClassId).Distinct().ToList();
        var studentCounts = pagedClassIds.Count > 0
            ? await _db.Students
                .AsNoTracking()
                .Where(s => s.ClassId != null && pagedClassIds.Contains(s.ClassId.Value) && s.IsActive && s.IsSchoolStudent)
                .GroupBy(s => new { ClassId = s.ClassId!.Value, s.SectionId })
                .Select(g => new { g.Key.ClassId, g.Key.SectionId, Count = g.Count() })
                .ToListAsync()
            : new();

        var items = pagedExams.Select(t =>
        {
            int totalInClass = 0;
            if (t.SectionId.HasValue)
            {
                totalInClass = studentCounts.FirstOrDefault(x => x.ClassId == t.ClassId && x.SectionId == t.SectionId.Value)?.Count ?? 0;
            }
            else
            {
                totalInClass = studentCounts.Where(x => x.ClassId == t.ClassId).Sum(x => x.Count);
            }

            return new SchoolExamDto(
                t.Id,
                t.Title,
                t.Subject,
                t.ExamType,
                t.AcademicYear,
                t.ClassId,
                t.ClassName,
                t.SectionId,
                t.SectionName,
                t.MaxMarks,
                t.PassingMarks,
                t.TestDate,
                totalInClass,
                t.EvaluatedCount,
                t.EvaluatorTeacherId,
                t.EvaluatorTeacherName,
                t.EvaluatorPhone,
                t.EvaluationStatus,
                t.EvaluationDueDate,
                t.TotalCopiesIssued,
                t.CopiesSubmittedDate,
                t.IsMarksLocked,
                t.MarksLockedAt,
                t.MarksLockedBy,
                t.EvaluationRemarks,
                t.ExamConductedAt.HasValue,
                t.ExamConductedAt,
                t.ExamConductedByUserId
            );
        }).ToList();

        return Ok(new
        {
            totalCount,
            page,
            pageSize,
            items
        });
    }

    [HttpPost("exams/bulk")]
    public async Task<ActionResult<List<SchoolExamDto>>> CreateBulkSchoolExams([FromBody] CreateBulkSchoolExamsDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/exams", MenuPermissionOperation.Create))
        {
            return Forbid();
        }

        if (dto.ClassId == Guid.Empty)
            return BadRequest(new { message = "ClassId is required." });

        if (dto.Exams == null || dto.Exams.Count == 0)
            return BadRequest(new { message = "No exam items specified." });

        var schoolClass = await _db.SchoolClasses.FindAsync(dto.ClassId);
        if (schoolClass == null)
            return BadRequest(new { message = "Invalid class specified." });

        var defaultSession = await GetActiveAcademicYearAsync();
        var session = !string.IsNullOrWhiteSpace(dto.AcademicYear) ? dto.AcademicYear : defaultSession;
        var examType = !string.IsNullOrWhiteSpace(dto.ExamType) ? dto.ExamType : "Annual Exam";

        var effectiveTenantId = schoolClass.TenantId != Guid.Empty
            ? schoolClass.TenantId
            : (_currentUser.TenantId != Guid.Empty ? _currentUser.TenantId : Guid.Parse("A8C89FF2-ED12-4E4B-80C4-316453C3A1C6"));

        var entities = dto.Exams.Select(item => new Test
        {
            TenantId = effectiveTenantId,
            BranchId = schoolClass.BranchId ?? _currentUser.BranchId,
            ClassId = dto.ClassId,
            SectionId = dto.SectionId,
            Title = string.IsNullOrWhiteSpace(item.Title) ? $"{examType} - {item.Subject}" : item.Title.Trim(),
            Subject = item.Subject.Trim(),
            ExamType = examType,
            AcademicYear = session,
            MaxMarks = item.MaxMarks > 0 ? item.MaxMarks : 100,
            PassingMarks = item.PassingMarks > 0 ? item.PassingMarks : 33,
            TestDate = item.TestDate != default ? item.TestDate : DateTime.UtcNow
        }).ToList();

        _db.Tests.AddRange(entities);
        await _db.SaveChangesAsync();

        var result = entities.Select(t => new SchoolExamDto(
            t.Id,
            t.Title,
            t.Subject,
            t.ExamType ?? "Annual Exam",
            t.AcademicYear ?? defaultSession,
            t.ClassId!.Value,
            schoolClass.Name,
            t.SectionId,
            null,
            t.MaxMarks,
            t.PassingMarks,
            t.TestDate,
            0,
            0,
            null,
            null,
            null,
            "Scheduled",
            null,
            null,
            null,
            false,
            null,
            null,
            null
        )).ToList();

        return Ok(result);
    }

    [HttpGet("exams/{id}/marks")]
    public async Task<ActionResult<List<SchoolExamMarksItemDto>>> GetSchoolExamMarks(Guid id)
    {
        var test = await _db.Tests
            .AsNoTracking()
            .Include(t => t.Class)
            .Include(t => t.Section)
            .Include(t => t.MarksList)
            .FirstOrDefaultAsync(t => t.Id == id);

        if (test == null)
            return NotFound(new { message = "Exam not found." });

        var studentsQuery = _db.Students
            .AsNoTracking()
            .Where(s => s.IsActive && s.IsSchoolStudent && s.ClassId == test.ClassId);

        if (test.SectionId.HasValue && test.SectionId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == test.SectionId.Value);
        }

        var students = await studentsQuery
            .Include(s => s.House)
            .OrderBy(s => s.SchoolRollNumber != null && s.SchoolRollNumber != "" ? s.SchoolRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var marksMap = test.MarksList.ToDictionary(m => m.StudentId, m => m);

        var result = students.Select(s =>
        {
            marksMap.TryGetValue(s.Id, out var existingMark);
            var obtained = existingMark?.MarksObtained ?? 0;
            var isAbsent = existingMark?.IsAbsent ?? false;
            var pct = test.MaxMarks > 0 ? Math.Round((obtained / test.MaxMarks) * 100, 1) : 0;
            var isPassed = !isAbsent && (obtained >= test.PassingMarks || pct >= (test.PassingMarks > 0 && test.PassingMarks <= 100 ? test.PassingMarks : 33));

            return new SchoolExamMarksItemDto(
                s.Id,
                s.StudentName,
                s.RollNumber,
                s.SchoolRollNumber,
                s.AdmissionNumber ?? "N/A",
                s.Gender,
                obtained,
                isAbsent,
                existingMark?.Remarks,
                pct,
                isPassed,
                s.IsSuspended,
                s.SuspensionReason
            );
        }).ToList();

        return Ok(result);
    }

    [HttpPost("exams/bulk-marks")]
    public async Task<ActionResult<object>> SaveSchoolExamMarks([FromBody] SaveSchoolExamMarksDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/exams", MenuPermissionOperation.Create))
        {
            return Forbid();
        }

        var test = await _db.Tests.FirstOrDefaultAsync(t => t.Id == dto.ExamId);
        if (test == null)
            return NotFound(new { message = "Exam not found." });

        if (!test.ExamConductedAt.HasValue)
            return BadRequest(new { message = "Mark the exam as conducted before entering or saving marks." });

        if (test.IsMarksLocked)
            return BadRequest(new { message = $"Marks for '{test.Title}' are locked/frozen by examination authority. Unlock marks first to make changes." });

        var effectiveTenantId = test.TenantId != Guid.Empty
            ? test.TenantId
            : (_currentUser.TenantId != Guid.Empty ? _currentUser.TenantId : Guid.Parse("A8C89FF2-ED12-4E4B-80C4-316453C3A1C6"));

        var requestedStudentIds = dto.MarksList.Select(m => m.StudentId).Distinct().ToList();
        var suspendedStudentIds = await _db.Students
            .AsNoTracking()
            .Where(s => s.TenantId == effectiveTenantId && requestedStudentIds.Contains(s.Id) && s.IsSuspended)
            .Select(s => s.Id)
            .ToHashSetAsync();

        var existingMarks = await _db.TestMarks.Where(m => m.TestId == dto.ExamId).ToListAsync();
        var editableExistingMarks = existingMarks.Where(m => !suspendedStudentIds.Contains(m.StudentId)).ToList();
        _db.TestMarks.RemoveRange(editableExistingMarks);

        int rank = 1;
        int savedCount = 0;
        var sorted = dto.MarksList
            .Where(m => !suspendedStudentIds.Contains(m.StudentId))
            .OrderByDescending(m => m.IsAbsent ? -1 : m.MarksObtained)
            .ToList();

        foreach (var item in sorted)
        {
            var mark = new TestMarks
            {
                TenantId = effectiveTenantId,
                TestId = dto.ExamId,
                StudentId = item.StudentId,
                MarksObtained = item.IsAbsent ? 0 : item.MarksObtained,
                IsAbsent = item.IsAbsent,
                Remarks = item.Remarks,
                Rank = item.IsAbsent ? 9999 : rank++
            };
            _db.TestMarks.Add(mark);
            savedCount++;
        }

        if (test.EvaluationStatus == "Scheduled" || test.EvaluationStatus == "CopiesUnderEvaluation")
        {
            test.EvaluationStatus = "MarksEntered";
        }

        await _db.SaveChangesAsync();

        var skippedNote = suspendedStudentIds.Count > 0
            ? $" ({suspendedStudentIds.Count} temporarily suspended student record(s) kept on hold/preserved)."
            : string.Empty;
        return Ok(new { message = $"Successfully saved marks for {savedCount} student(s)!{skippedNote}" });
    }

    [HttpPost("exams/evaluation-workflow")]
    public async Task<ActionResult<object>> UpdateExamEvaluationWorkflow([FromBody] UpdateExamEvaluationWorkflowDto dto)
    {
        var test = await _db.Tests.FirstOrDefaultAsync(t => t.Id == dto.ExamId);
        if (test == null)
            return NotFound(new { message = "Exam not found." });

        bool isStartingCopyWorkflow =
            (dto.EvaluatorTeacherId.HasValue && dto.EvaluatorTeacherId.Value != Guid.Empty)
            || dto.TotalCopiesIssued.HasValue
            || dto.CopiesSubmittedDate.HasValue
            || (!string.IsNullOrWhiteSpace(dto.EvaluationStatus)
                && !string.Equals(dto.EvaluationStatus, "Scheduled", StringComparison.OrdinalIgnoreCase));
        if (!test.ExamConductedAt.HasValue && isStartingCopyWorkflow)
            return BadRequest(new { message = "Mark the exam as conducted before assigning or processing answer-sheet bundles." });

        if (dto.EvaluatorTeacherId.HasValue && dto.EvaluatorTeacherId.Value != Guid.Empty)
        {
            var availableCopies = dto.TotalCopiesIssued ?? test.TotalCopiesIssued;
            if (!availableCopies.HasValue || availableCopies.Value <= 0)
                return BadRequest(new { message = "No present exam attendees are available for copy-bundle assignment." });
            if (test.TotalCopiesIssued.HasValue && availableCopies.Value > test.TotalCopiesIssued.Value)
                return BadRequest(new { message = "Assigned copy count cannot exceed the number of students marked present." });
        }

        if (test.IsMarksLocked)
            return BadRequest(new { message = "Cannot modify copy evaluation details because marks are already locked/frozen." });

        if (dto.EvaluatorTeacherId.HasValue && dto.EvaluatorTeacherId.Value != Guid.Empty)
        {
            var teacher = await _db.Teachers.FindAsync(dto.EvaluatorTeacherId.Value);
            if (teacher == null) return NotFound(new { message = "Teacher not found." });

            var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.EvaluatorTeacherId.Value && (s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed"));
            if (!teacher.IsActive || isFnFSettled || (teacher.LeavingDate.HasValue && teacher.LeavingDate.Value.Date < DateTime.UtcNow.Date))
            {
                return BadRequest(new { message = $"Cannot assign {teacher.FullName}: Faculty member is inactive or offboarded (FnF settled)." });
            }
        }

        // Date Range Validations
        if (dto.EvaluationDueDate.HasValue && dto.EvaluationDueDate.Value.Date < test.TestDate.Date)
        {
            return BadRequest(new { message = $"Evaluation Due Date ({dto.EvaluationDueDate.Value:dd-MM-yyyy}) cannot be earlier than the Exam Date ({test.TestDate:dd-MM-yyyy})." });
        }

        if (dto.CopiesSubmittedDate.HasValue)
        {
            if (dto.CopiesSubmittedDate.Value.Date < test.TestDate.Date)
            {
                return BadRequest(new { message = $"Return / Submission Date ({dto.CopiesSubmittedDate.Value:dd-MM-yyyy}) cannot be earlier than the Exam Date ({test.TestDate:dd-MM-yyyy})." });
            }

            if (dto.CopiesSubmittedDate.Value.Date > DateTime.UtcNow.Date)
            {
                return BadRequest(new { message = $"Return / Submission Date ({dto.CopiesSubmittedDate.Value:dd-MM-yyyy}) cannot be in the future." });
            }
        }

        test.EvaluatorTeacherId = dto.EvaluatorTeacherId ?? test.EvaluatorTeacherId;
        test.EvaluationStatus = !string.IsNullOrWhiteSpace(dto.EvaluationStatus) ? dto.EvaluationStatus : (test.EvaluationStatus ?? "Scheduled");
        test.EvaluationDueDate = dto.EvaluationDueDate ?? test.EvaluationDueDate;
        test.TotalCopiesIssued = dto.TotalCopiesIssued ?? test.TotalCopiesIssued;
        test.CopiesSubmittedDate = dto.CopiesSubmittedDate ?? test.CopiesSubmittedDate;
        test.EvaluationRemarks = dto.EvaluationRemarks ?? test.EvaluationRemarks;

        if (dto.CopiesSubmittedDate.HasValue && (test.EvaluationStatus == "CopiesUnderEvaluation" || test.EvaluationStatus == "Scheduled"))
        {
            test.EvaluationStatus = "EvaluationCompleted";
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = "Evaluation workflow status updated successfully!" });
    }

    [HttpPost("exams/lock-marks")]
    public async Task<ActionResult<object>> LockExamMarks([FromBody] LockExamMarksDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/exams", MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        var test = await _db.Tests.FirstOrDefaultAsync(t => t.Id == dto.ExamId);
        if (test == null)
            return NotFound(new { message = "Exam not found." });

        if (dto.LockState && !test.ExamConductedAt.HasValue)
            return BadRequest(new { message = "Mark the exam as conducted before locking marks." });

        test.IsMarksLocked = dto.LockState;
        if (dto.LockState)
        {
            test.MarksLockedAt = DateTime.UtcNow;
            test.MarksLockedBy = User?.Identity?.Name ?? _currentUser.UserRole ?? "Exam Controller";
            test.EvaluationStatus = "MarksLocked";
        }
        else
        {
            test.MarksLockedAt = null;
            test.MarksLockedBy = null;
            test.EvaluationStatus = "MarksEntered";
        }

        await _db.SaveChangesAsync();
        return Ok(new
        {
            message = dto.LockState ? "Marks have been locked and frozen successfully." : "Marks have been unlocked for editing.",
            isLocked = test.IsMarksLocked
        });
    }

    [HttpGet("exams/{id}/award-sheet")]
    public async Task<ActionResult<BlankAwardSheetDto>> GetBlankAwardSheet(Guid id)
    {
        var test = await _db.Tests
            .AsNoTracking()
            .Include(t => t.Class)
            .Include(t => t.Section)
            .Include(t => t.EvaluatorTeacher)
            .FirstOrDefaultAsync(t => t.Id == id);

        if (test == null)
            return NotFound(new { message = "Exam not found." });

        var studentsQuery = _db.Students
            .AsNoTracking()
            .Include(s => s.Section)
            .Where(s => s.IsActive && s.IsSchoolStudent && s.ClassId == test.ClassId);

        if (test.SectionId.HasValue && test.SectionId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == test.SectionId.Value);
        }

        var students = await studentsQuery
            .Include(s => s.House)
            .OrderBy(s => s.SchoolRollNumber != null && s.SchoolRollNumber != "" ? s.SchoolRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .Select(s => new BlankAwardSheetItemDto(
                s.Id,
                s.RollNumber,
                s.SchoolRollNumber ?? s.RollNumber,
                s.AdmissionNumber ?? "N/A",
                s.StudentName,
                s.Gender,
                s.Section != null ? s.Section.Name : (test.Section != null ? test.Section.Name : null)
            ))
            .ToListAsync();

        var activeSession = await GetActiveAcademicYearAsync();

        var result = new BlankAwardSheetDto(
            test.Id,
            test.Title,
            test.Subject,
            test.ExamType ?? "Annual Exam",
            test.AcademicYear ?? activeSession,
            test.Class?.Name ?? "Class",
            test.Section?.Name,
            test.MaxMarks,
            test.PassingMarks,
            test.TestDate,
            test.EvaluatorTeacher?.FullName,
            test.TotalCopiesIssued ?? students.Count,
            test.EvaluationDueDate,
            students
        );

        return Ok(result);
    }

    [HttpGet("exams/class-multi-marks")]
    public async Task<ActionResult<ClassMultiSubjectMatrixDto>> GetClassMultiSubjectMarks(
        [FromQuery] Guid classId,
        [FromQuery] string academicYear,
        [FromQuery] string examType,
        [FromQuery] Guid? sectionId = null)
    {
        if (classId == Guid.Empty)
            return BadRequest(new { message = "ClassId is required." });

        var schoolClass = await _db.SchoolClasses.FindAsync(classId);
        if (schoolClass == null)
            return BadRequest(new { message = "Class not found." });

        var testsQuery = _db.Tests
            .AsNoTracking()
            .Include(t => t.MarksList)
            .Where(t => t.ClassId == classId && t.AcademicYear == academicYear && t.ExamType == examType);

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            testsQuery = testsQuery.Where(t => t.SectionId == null || t.SectionId == sectionId.Value);
        }

        var tests = await testsQuery.OrderBy(t => t.Subject).ToListAsync();

        var subjects = tests.Select(t => new ClassExamSubjectHeaderDto(
            t.Id,
            t.Subject,
            t.MaxMarks,
            t.PassingMarks
        )).ToList();

        var studentsQuery = _db.Students
            .AsNoTracking()
            .Where(s => s.ClassId == classId && s.IsActive && s.IsSchoolStudent);

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);
        }

        var students = await studentsQuery
            .Include(s => s.House)
            .OrderBy(s => s.SchoolRollNumber != null && s.SchoolRollNumber != "" ? s.SchoolRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var studentRows = students.Select(s =>
        {
            var cellMarks = tests.Select(t =>
            {
                var mark = t.MarksList.FirstOrDefault(m => m.StudentId == s.Id);
                return new ClassStudentMarksCellDto(
                    t.Id,
                    mark?.MarksObtained,
                    mark?.IsAbsent ?? false,
                    mark?.Remarks
                );
            }).ToList();

            return new ClassStudentMultiSubjectRowDto(
                s.Id,
                s.StudentName,
                s.AdmissionNumber ?? s.RollNumber,
                s.SchoolRollNumber ?? s.RollNumber,
                cellMarks
            );
        }).ToList();

        return Ok(new ClassMultiSubjectMatrixDto(
            schoolClass.Id,
            schoolClass.Name,
            academicYear,
            examType,
            subjects,
            studentRows
        ));
    }

    [HttpPost("exams/class-multi-marks")]
    public async Task<ActionResult<object>> SaveClassMultiSubjectMarks([FromBody] SaveClassMultiSubjectMarksDto dto)
    {
        if (dto.ClassId == Guid.Empty || dto.Rows == null || dto.Rows.Count == 0)
            return BadRequest(new { message = "No student rows provided to save." });

        var distinctExamIds = dto.Rows
            .SelectMany(r => r.SubjectMarks)
            .Select(m => m.ExamId)
            .Distinct()
            .ToList();

        var tests = await _db.Tests.Where(t => distinctExamIds.Contains(t.Id)).ToListAsync();
        if (tests.Count == 0)
            return BadRequest(new { message = "No valid exam tests found for the provided IDs." });

        var unconductedExam = tests.FirstOrDefault(t => !t.ExamConductedAt.HasValue);
        if (unconductedExam != null)
            return BadRequest(new { message = $"Mark '{unconductedExam.Title}' as conducted before entering marks." });

        var lockedExam = tests.FirstOrDefault(t => t.IsMarksLocked);
        if (lockedExam != null)
            return BadRequest(new { message = $"Marks for '{lockedExam.Subject}' are locked/frozen. Please unlock the exam before modifying marks." });

        var existingMarks = await _db.TestMarks
            .Where(m => distinctExamIds.Contains(m.TestId))
            .ToListAsync();

        foreach (var row in dto.Rows)
        {
            foreach (var cell in row.SubjectMarks)
            {
                var existing = existingMarks.FirstOrDefault(m => m.TestId == cell.ExamId && m.StudentId == row.StudentId);
                if (existing != null)
                {
                    existing.MarksObtained = cell.IsAbsent ? 0 : (cell.MarksObtained ?? 0);
                    existing.IsAbsent = cell.IsAbsent;
                    existing.Remarks = cell.Remarks;
                }
                else if (cell.MarksObtained.HasValue || cell.IsAbsent)
                {
                    var newMark = new TestMarks
                    {
                        TenantId = _currentUser.TenantId,
                        TestId = cell.ExamId,
                        StudentId = row.StudentId,
                        MarksObtained = cell.IsAbsent ? 0 : (cell.MarksObtained ?? 0),
                        IsAbsent = cell.IsAbsent,
                        Remarks = cell.Remarks,
                        Rank = 0
                    };
                    _db.TestMarks.Add(newMark);
                    existingMarks.Add(newMark);
                }
            }
        }

        // Recalculate ranks per exam
        foreach (var examId in distinctExamIds)
        {
            var examMarks = existingMarks
                .Where(m => m.TestId == examId)
                .OrderByDescending(m => m.IsAbsent ? -1 : m.MarksObtained)
                .ToList();

            int rank = 1;
            foreach (var em in examMarks)
            {
                em.Rank = em.IsAbsent ? 9999 : rank++;
            }
        }

        foreach (var t in tests)
        {
            if (t.EvaluationStatus == "Scheduled" || t.EvaluationStatus == "CopiesUnderEvaluation")
            {
                t.EvaluationStatus = "MarksEntered";
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new { message = $"Successfully saved marks for {dto.Rows.Count} student(s) across {distinctExamIds.Count} subjects!" });
    }

    #region Exam Settings & Evaluation Configuration

    [HttpGet("exam-settings")]
    public async Task<ActionResult<ExamSettingDto>> GetExamSettings()
    {
        var setting = await _db.ExamSettings.FirstOrDefaultAsync();
        if (setting == null)
        {
            setting = new ExamSetting
            {
                TenantId = _currentUser.TenantId,
                BranchId = _currentUser.BranchId,
                PassingPercentage = 33m,
                MaxCompartmentSubjects = 2,
                AllowGraceMarks = true,
                MaxGraceMarks = 5,
                SchoolAffiliationNumber = "CBSE/STATE-AFF-2025",
                PrincipalSignTitle = "Principal / Headmaster",
                ClassTeacherSignTitle = "Class Teacher",
                ResultDeclarationNote = "Continuous and Comprehensive Evaluation Scheme",
                ActiveAcademicYear = await GetActiveAcademicYearAsync(),
                NextAcademicYear = await GetNextAcademicYearAsync(),
                AvailableAcademicYears = GetDynamicRollingSessions(),
                AvailableExamTypes = DefaultStandardExamTypes,
                EvaluationDueDays = 7
            };
            _db.ExamSettings.Add(setting);
            await _db.SaveChangesAsync();
        }

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        var effectiveSeal = !string.IsNullOrWhiteSpace(setting.OfficialSealUrl) ? setting.OfficialSealUrl : tenant?.OfficialSeal;
        var effectiveSign = !string.IsNullOrWhiteSpace(setting.PrincipalSignatureUrl) ? setting.PrincipalSignatureUrl : tenant?.DigitalSignature;

        return Ok(new ExamSettingDto(
            setting.Id,
            setting.PassingPercentage,
            setting.MaxCompartmentSubjects,
            setting.AllowGraceMarks,
            setting.MaxGraceMarks,
            setting.SchoolAffiliationNumber,
            setting.PrincipalSignTitle,
            setting.ClassTeacherSignTitle,
            setting.ResultDeclarationNote,
            setting.ActiveAcademicYear ?? await GetActiveAcademicYearAsync(),
            setting.NextAcademicYear ?? await GetNextAcademicYearAsync(),
            !string.IsNullOrWhiteSpace(setting.AvailableAcademicYears) ? setting.AvailableAcademicYears : GetDynamicRollingSessions(),
            !string.IsNullOrWhiteSpace(setting.AvailableExamTypes) ? setting.AvailableExamTypes : DefaultStandardExamTypes,
            setting.EvaluationDueDays > 0 ? setting.EvaluationDueDays : 7,
            effectiveSeal,
            effectiveSign,
            !string.IsNullOrWhiteSpace(setting.AdmitCardFeePolicy) ? setting.AdmitCardFeePolicy : "StrictBlock",
            setting.AdmitCardMaxAllowedDue,
            setting.IncludeFutureInvoicesInAdmitCardDue,
            setting.MonthlyTestWeightPercent,
            setting.MonthlyAttendanceWeightPercent,
            setting.MonthlyHomeworkWeightPercent,
            setting.MonthlyBehaviourWeightPercent,
            !string.IsNullOrWhiteSpace(setting.MonthlyZeroDataPolicy) ? setting.MonthlyZeroDataPolicy : "ExcludeAndNormalize",
            setting.GradeScaleJson
        ));
    }

    [HttpPut("exam-settings")]
    public async Task<ActionResult<ExamSettingDto>> UpdateExamSettings([FromBody] UpdateExamSettingDto dto)
    {
        var setting = await _db.ExamSettings.FirstOrDefaultAsync();
        if (setting == null)
        {
            setting = new ExamSetting
            {
                TenantId = _currentUser.TenantId,
                BranchId = _currentUser.BranchId
            };
            _db.ExamSettings.Add(setting);
        }

        setting.PassingPercentage = dto.PassingPercentage > 0 ? dto.PassingPercentage : 33m;
        setting.MaxCompartmentSubjects = dto.MaxCompartmentSubjects >= 0 ? dto.MaxCompartmentSubjects : 2;
        setting.AllowGraceMarks = dto.AllowGraceMarks;
        setting.MaxGraceMarks = dto.MaxGraceMarks >= 0 ? dto.MaxGraceMarks : 5;
        setting.SchoolAffiliationNumber = !string.IsNullOrWhiteSpace(dto.SchoolAffiliationNumber) ? dto.SchoolAffiliationNumber : "CBSE/STATE-AFF-2025";
        setting.PrincipalSignTitle = !string.IsNullOrWhiteSpace(dto.PrincipalSignTitle) ? dto.PrincipalSignTitle : "Principal / Headmaster";
        setting.ClassTeacherSignTitle = !string.IsNullOrWhiteSpace(dto.ClassTeacherSignTitle) ? dto.ClassTeacherSignTitle : "Class Teacher";
        setting.ResultDeclarationNote = !string.IsNullOrWhiteSpace(dto.ResultDeclarationNote) ? dto.ResultDeclarationNote : "Continuous and Comprehensive Evaluation Scheme";

        if (!string.IsNullOrWhiteSpace(dto.ActiveAcademicYear))
            setting.ActiveAcademicYear = dto.ActiveAcademicYear.Trim();
        if (!string.IsNullOrWhiteSpace(dto.NextAcademicYear))
            setting.NextAcademicYear = dto.NextAcademicYear.Trim();
        if (!string.IsNullOrWhiteSpace(dto.AvailableAcademicYears))
            setting.AvailableAcademicYears = dto.AvailableAcademicYears.Trim();
        if (!string.IsNullOrWhiteSpace(dto.AvailableExamTypes))
            setting.AvailableExamTypes = dto.AvailableExamTypes.Trim();
        if (dto.EvaluationDueDays > 0)
            setting.EvaluationDueDays = dto.EvaluationDueDays;

        if (dto.OfficialSealUrl != null)
        {
            var savedSeal = ImageStorageHelper.SaveBase64Image(dto.OfficialSealUrl, "seals", _currentUser.TenantId.ToString(), _env.ContentRootPath);
            setting.OfficialSealUrl = savedSeal ?? dto.OfficialSealUrl;
        }
        if (dto.PrincipalSignatureUrl != null)
        {
            var savedSign = ImageStorageHelper.SaveBase64Image(dto.PrincipalSignatureUrl, "signatures", _currentUser.TenantId.ToString(), _env.ContentRootPath);
            setting.PrincipalSignatureUrl = savedSign ?? dto.PrincipalSignatureUrl;
        }

        if (!string.IsNullOrWhiteSpace(dto.AdmitCardFeePolicy))
        {
            var normPolicy = dto.AdmitCardFeePolicy.Trim();
            if (normPolicy == "StrictBlock" || normPolicy == "ProvisionalWithNotice" || normPolicy == "AllowAll")
            {
                setting.AdmitCardFeePolicy = normPolicy;
            }
        }
        if (dto.AdmitCardMaxAllowedDue.HasValue && dto.AdmitCardMaxAllowedDue.Value >= 0)
        {
            setting.AdmitCardMaxAllowedDue = dto.AdmitCardMaxAllowedDue.Value;
        }
        if (dto.IncludeFutureInvoicesInAdmitCardDue.HasValue)
        {
            setting.IncludeFutureInvoicesInAdmitCardDue = dto.IncludeFutureInvoicesInAdmitCardDue.Value;
        }

        if (dto.MonthlyTestWeightPercent.HasValue && dto.MonthlyTestWeightPercent.Value >= 0)
            setting.MonthlyTestWeightPercent = dto.MonthlyTestWeightPercent.Value;
        if (dto.MonthlyAttendanceWeightPercent.HasValue && dto.MonthlyAttendanceWeightPercent.Value >= 0)
            setting.MonthlyAttendanceWeightPercent = dto.MonthlyAttendanceWeightPercent.Value;
        if (dto.MonthlyHomeworkWeightPercent.HasValue && dto.MonthlyHomeworkWeightPercent.Value >= 0)
            setting.MonthlyHomeworkWeightPercent = dto.MonthlyHomeworkWeightPercent.Value;
        if (dto.MonthlyBehaviourWeightPercent.HasValue && dto.MonthlyBehaviourWeightPercent.Value >= 0)
            setting.MonthlyBehaviourWeightPercent = dto.MonthlyBehaviourWeightPercent.Value;
        if (!string.IsNullOrWhiteSpace(dto.MonthlyZeroDataPolicy))
        {
            var zPol = dto.MonthlyZeroDataPolicy.Trim();
            if (zPol == "ExcludeAndNormalize" || zPol == "ZeroForMissing")
                setting.MonthlyZeroDataPolicy = zPol;
        }
        if (dto.GradeScaleJson != null)
        {
            setting.GradeScaleJson = string.IsNullOrWhiteSpace(dto.GradeScaleJson) ? null : dto.GradeScaleJson.Trim();
        }

        // Synchronize with tenant record
        var currentTenant = await _db.Tenants.FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        if (currentTenant != null)
        {
            if (setting.OfficialSealUrl != null) currentTenant.OfficialSeal = setting.OfficialSealUrl;
            if (setting.PrincipalSignatureUrl != null) currentTenant.DigitalSignature = setting.PrincipalSignatureUrl;
        }

        setting.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new ExamSettingDto(
            setting.Id,
            setting.PassingPercentage,
            setting.MaxCompartmentSubjects,
            setting.AllowGraceMarks,
            setting.MaxGraceMarks,
            setting.SchoolAffiliationNumber,
            setting.PrincipalSignTitle,
            setting.ClassTeacherSignTitle,
            setting.ResultDeclarationNote,
            setting.ActiveAcademicYear,
            setting.NextAcademicYear,
            setting.AvailableAcademicYears,
            setting.AvailableExamTypes,
            setting.EvaluationDueDays,
            setting.OfficialSealUrl ?? currentTenant?.OfficialSeal,
            setting.PrincipalSignatureUrl ?? currentTenant?.DigitalSignature,
            !string.IsNullOrWhiteSpace(setting.AdmitCardFeePolicy) ? setting.AdmitCardFeePolicy : "StrictBlock",
            setting.AdmitCardMaxAllowedDue,
            setting.IncludeFutureInvoicesInAdmitCardDue,
            setting.MonthlyTestWeightPercent,
            setting.MonthlyAttendanceWeightPercent,
            setting.MonthlyHomeworkWeightPercent,
            setting.MonthlyBehaviourWeightPercent,
            !string.IsNullOrWhiteSpace(setting.MonthlyZeroDataPolicy) ? setting.MonthlyZeroDataPolicy : "ExcludeAndNormalize",
            setting.GradeScaleJson
        ));
    }

    [HttpGet("academic-config")]
    [SkipMenuPermission]
    public async Task<ActionResult> GetAcademicConfig()
    {
        var setting = await _db.ExamSettings.AsNoTracking().FirstOrDefaultAsync();
        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        var entitlements = MenuController.ResolveTenantModuleEntitlements(
            tenant?.HasSchoolModule ?? true,
            tenant?.HasCoachingModule ?? false,
            tenant?.HasHostelModule ?? false,
            tenant?.HasLibraryModule ?? false,
            tenant?.HasTransportModule ?? false,
            tenant?.LicensedModules,
            tenant?.HasOrnamentsModule ?? false);
        bool hasCoaching = entitlements.HasCoaching;

        var activeYear = setting?.ActiveAcademicYear ?? await GetActiveAcademicYearAsync();
        var nextYear = setting?.NextAcademicYear ?? await GetNextAcademicYearAsync();
        var rawYears = !string.IsNullOrWhiteSpace(setting?.AvailableAcademicYears)
            ? setting.AvailableAcademicYears
            : GetDynamicRollingSessions();

        var yearsList = rawYears
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct()
            .ToList();

        if (!yearsList.Contains(activeYear))
            yearsList.Insert(0, activeYear);

        var rawTypes = !string.IsNullOrWhiteSpace(setting?.AvailableExamTypes)
            ? setting.AvailableExamTypes
            : DefaultStandardExamTypes;

        var examTypesList = rawTypes
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(t => hasCoaching || !AcademicRuleHelper.IsCoachingOnlyExamType(t))
            .Distinct()
            .ToList();

        return Ok(new
        {
            activeAcademicYear = activeYear,
            nextAcademicYear = nextYear,
            availableAcademicYears = yearsList,
            availableExamTypes = examTypesList,
            evaluationDueDays = setting?.EvaluationDueDays ?? 7,
            passingPercentage = setting?.PassingPercentage ?? 33m
        });
    }

    [HttpPost("exams/whatsapp-result")]
    public async Task<ActionResult> SendExamResultWhatsApp([FromBody] SendAnnualResultWhatsAppDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.RecipientPhone))
            return BadRequest(new { message = "Recipient phone number is required." });

        var sent = await _whatsAppService.SendAnnualExamReportAsync(
            _currentUser.TenantId,
            dto.RecipientPhone,
            dto.StudentName,
            dto.ExamTitle,
            dto.AcademicYear,
            dto.TotalObtained,
            dto.TotalMax,
            dto.Percentage,
            dto.Grade,
            dto.ResultStatus,
            dto.Rank
        );

        if (sent)
            return Ok(new { message = $"Annual exam report sent to {dto.RecipientPhone} successfully! 📱" });

        return BadRequest(new { message = "Failed to send WhatsApp message." });
    }

    #endregion

    [HttpGet("exams/consolidated-results")]
    public async Task<ActionResult<ConsolidatedClassResultDto>> GetConsolidatedResults(
        [FromQuery] Guid classId,
        [FromQuery] string academicYear,
        [FromQuery] string? examType = "Annual Exam",
        [FromQuery] Guid? sectionId = null,
        [FromQuery] decimal? passingPercentage = null,
        [FromQuery] int? maxCompartmentSubjects = null,
        [FromQuery] bool? allowGraceMarks = null,
        [FromQuery] int? maxGraceMarks = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 0,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = "asc",
        [FromQuery] string? search = null,
        [FromQuery] string? resultFilter = null,
        [FromQuery] string? feeFilter = null)
    {
        if (classId == Guid.Empty)
            return BadRequest(new { message = "ClassId is required." });

        var tenantId = _currentUser.TenantId;
        var schoolClass = await _db.SchoolClasses.FirstOrDefaultAsync(c => c.Id == classId && c.TenantId == tenantId);
        if (schoolClass == null)
            return BadRequest(new { message = "Class not found." });

        // Retrieve or initialize saved Exam Settings
        var setting = await _db.ExamSettings.FirstOrDefaultAsync(s => s.TenantId == tenantId);
        if (setting == null)
        {
            setting = new ExamSetting
            {
                TenantId = _currentUser.TenantId,
                BranchId = _currentUser.BranchId,
                PassingPercentage = 33m,
                MaxCompartmentSubjects = 2,
                AllowGraceMarks = true,
                MaxGraceMarks = 5,
                SchoolAffiliationNumber = "CBSE/STATE-AFF-2025",
                PrincipalSignTitle = "Principal / Headmaster",
                ClassTeacherSignTitle = "Class Teacher",
                ResultDeclarationNote = "Continuous and Comprehensive Evaluation Scheme",
                ActiveAcademicYear = await GetActiveAcademicYearAsync(),
                NextAcademicYear = await GetNextAcademicYearAsync(),
                AvailableAcademicYears = GetDynamicRollingSessions(),
                AvailableExamTypes = DefaultStandardExamTypes,
                EvaluationDueDays = 7
            };
            _db.ExamSettings.Add(setting);
            await _db.SaveChangesAsync();
        }

        // Apply dynamic query overrides if user changed them in the UI
        decimal effectivePassingPct = passingPercentage.HasValue && passingPercentage.Value > 0 
            ? passingPercentage.Value 
            : setting.PassingPercentage;

        int effectiveCompartmentMax = maxCompartmentSubjects.HasValue && maxCompartmentSubjects.Value >= 0 
            ? maxCompartmentSubjects.Value 
            : setting.MaxCompartmentSubjects;

        bool effectiveAllowGrace = allowGraceMarks.HasValue 
            ? allowGraceMarks.Value 
            : setting.AllowGraceMarks;

        int effectiveMaxGrace = maxGraceMarks.HasValue && maxGraceMarks.Value >= 0 
            ? maxGraceMarks.Value 
            : setting.MaxGraceMarks;

        var testsQuery = _db.Tests
            .AsNoTracking()
            .Include(t => t.MarksList)
            .Where(t => t.TenantId == tenantId && t.ClassId == classId && t.AcademicYear == academicYear);

        if (!string.IsNullOrWhiteSpace(examType))
        {
            testsQuery = testsQuery.Where(t => t.ExamType == examType);
        }

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            testsQuery = testsQuery.Where(t => t.SectionId == null || t.SectionId == sectionId.Value);
        }

        var tests = await testsQuery.OrderBy(t => t.Subject).ToListAsync();
        var subjects = tests.Select(t => t.Subject).Distinct().ToList();

        var studentsQuery = _db.Students
            .AsNoTracking()
            .Include(s => s.Section).ThenInclude(sec => sec!.ClassTeacher)
            .Where(s => s.TenantId == tenantId && s.ClassId == classId && s.IsActive && s.IsSchoolStudent);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BranchId == branchId.Value);
        }

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);
        }

        var students = await studentsQuery
            .Include(s => s.House)
            .OrderBy(s => s.SchoolRollNumber != null && s.SchoolRollNumber != "" ? s.SchoolRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        TimeZoneInfo consIstZone;
        try { consIstZone = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata"); }
        catch { consIstZone = TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "India Standard Time", "IST"); }
        var consNowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, consIstZone);
        var consMonthEndUtc = new DateTime(consNowIst.Year, consNowIst.Month, DateTime.DaysInMonth(consNowIst.Year, consNowIst.Month), 23, 59, 59, DateTimeKind.Utc);
        var consAdmitPolicy = !string.IsNullOrWhiteSpace(setting.AdmitCardFeePolicy) ? setting.AdmitCardFeePolicy : "StrictBlock";
        decimal consMaxAllowedDue = setting.AdmitCardMaxAllowedDue;
        bool consIncludeFutureDue = setting.IncludeFutureInvoicesInAdmitCardDue;
        var consStudentIds = students.Select(s => s.Id).ToList();

        var consDuesQuery = _db.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == setting.TenantId &&
                        consStudentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory");
        if (!consIncludeFutureDue)
        {
            consDuesQuery = consDuesQuery.Where(i => i.DueDate <= consMonthEndUtc);
        }
        var consDuesMap = consStudentIds.Count == 0
            ? new Dictionary<Guid, decimal>()
            : await consDuesQuery
                .GroupBy(i => i.StudentId)
                .Select(g => new { StudentId = g.Key, TotalDue = g.Sum(i => i.TotalAmount - i.PaidAmount) })
                .ToDictionaryAsync(x => x.StudentId, x => Math.Max(0m, x.TotalDue));

        var attCountsMap = consStudentIds.Count == 0
            ? new Dictionary<Guid, (int Total, int Present)>()
            : (await _db.StudentAttendances
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && consStudentIds.Contains(a.StudentId) && a.Stream != "Coaching")
                .GroupBy(a => a.StudentId)
                .Select(g => new
                {
                    StudentId = g.Key,
                    Total = g.Count(),
                    Present = g.Count(a =>
                        a.Status == TeacherAttendanceStatus.Present ||
                        a.Status == TeacherAttendanceStatus.Late ||
                        a.Status == TeacherAttendanceStatus.HalfDay)
                })
                .ToListAsync())
                .ToDictionary(x => x.StudentId, x => (x.Total, x.Present));

        decimal totalMaxMarksAll = tests.Sum(t => t.MaxMarks);
        int passedCount = 0;
        int compartmentCount = 0;
        int failedCount = 0;

        // Preliminary computation to calculate student scores for ranking
        var evaluatedStudents = students.Select(s =>
        {
            var subjectMarks = new Dictionary<string, decimal?>();
            var subjectDetails = new List<ConsolidatedSubjectDetailDto>();
            decimal studentTotalObtained = 0;
            bool hasAbsent = false;
            int failedSubjects = 0;
            decimal totalDeficitForGrace = 0;

            foreach (var test in tests)
            {
                var mark = test.MarksList.FirstOrDefault(m => m.StudentId == s.Id);
                decimal testPassMark = test.PassingMarks > 0 ? test.PassingMarks : Math.Round(test.MaxMarks * (effectivePassingPct / 100m), 1);
                
                if (mark != null)
                {
                    if (mark.IsAbsent)
                    {
                        hasAbsent = true;
                        failedSubjects++;
                        subjectMarks[test.Subject] = null;
                        subjectDetails.Add(new ConsolidatedSubjectDetailDto(
                            test.Subject,
                            test.MaxMarks,
                            testPassMark,
                            null,
                            true,
                            "F",
                            false
                        ));
                    }
                    else
                    {
                        subjectMarks[test.Subject] = mark.MarksObtained;
                        studentTotalObtained += mark.MarksObtained;
                        bool isSubjectPassed = mark.MarksObtained >= testPassMark;

                        if (!isSubjectPassed)
                        {
                            failedSubjects++;
                            totalDeficitForGrace += (testPassMark - mark.MarksObtained);
                        }

                        decimal subPct = test.MaxMarks > 0 ? Math.Round((mark.MarksObtained / test.MaxMarks) * 100, 1) : 0;
                        string subGrade = AcademicRuleHelper.ResolveGrade(subPct, setting.GradeScaleJson, effectivePassingPct);

                        subjectDetails.Add(new ConsolidatedSubjectDetailDto(
                            test.Subject,
                            test.MaxMarks,
                            testPassMark,
                            mark.MarksObtained,
                            false,
                            subGrade,
                            isSubjectPassed
                        ));
                    }
                }
                else
                {
                    // Not appeared / unrecorded
                    subjectMarks[test.Subject] = null;
                    failedSubjects++;
                    subjectDetails.Add(new ConsolidatedSubjectDetailDto(
                        test.Subject,
                        test.MaxMarks,
                        testPassMark,
                        null,
                        true,
                        "-",
                        false
                    ));
                }
            }

            decimal pct = totalMaxMarksAll > 0 ? Math.Round((studentTotalObtained / totalMaxMarksAll) * 100, 1) : 0;
            string grade = s.IsSuspended
                ? "HOLD"
                : AcademicRuleHelper.ResolveGrade(pct, setting.GradeScaleJson, effectivePassingPct);

            string status;
            string promotionVerdict;

            if (s.IsSuspended)
            {
                status = "Withheld (Suspended)";
                promotionVerdict = "Held — Enrollment Suspended";
            }
            else if (hasAbsent && studentTotalObtained == 0)
            {
                status = "Absent";
                promotionVerdict = "Detained in Current Grade";
                failedCount++;
            }
            else if (failedSubjects == 0 && pct >= effectivePassingPct)
            {
                status = "Passed";
                promotionVerdict = "Promote to Next Grade";
                passedCount++;
            }
            else if (failedSubjects <= effectiveCompartmentMax && failedSubjects > 0)
            {
                if (effectiveAllowGrace && failedSubjects == 1 && totalDeficitForGrace > 0 && totalDeficitForGrace <= effectiveMaxGrace)
                {
                    status = "Passed with Grace";
                    promotionVerdict = "Promote to Next Grade";
                    passedCount++;
                }
                else
                {
                    status = "Compartment";
                    promotionVerdict = "Eligible for Compartment Exam";
                    compartmentCount++;
                }
            }
            else
            {
                status = "Failed";
                promotionVerdict = "Detained in Current Grade";
                failedCount++;
            }

            // Real attendance stats without fake 206/220 fallback
            bool hasAtt = attCountsMap.TryGetValue(s.Id, out var attStats) && attStats.Total > 0;
            int totalAttDays = hasAtt ? attStats.Total : 0;
            int presentAttDays = hasAtt ? attStats.Present : 0;
            decimal attPct = totalAttDays > 0 ? Math.Round(((decimal)presentAttDays / totalAttDays) * 100, 1) : 0m;

            return new
            {
                Student = s,
                SubjectMarks = subjectMarks,
                SubjectDetails = subjectDetails,
                TotalObtained = s.IsSuspended ? 0m : studentTotalObtained,
                TotalMax = totalMaxMarksAll,
                Percentage = s.IsSuspended ? 0m : pct,
                Grade = grade,
                ResultStatus = status,
                PromotionVerdict = promotionVerdict,
                FailedSubjectCount = failedSubjects,
                AttendancePct = attPct,
                PresentDays = presentAttDays,
                TotalDays = totalAttDays
            };
        }).ToList();

        // Calculate Rank based on TotalObtained (descending) excluding Suspended and Absent students
        var scoreRankings = evaluatedStudents
            .Where(x => !x.Student.IsSuspended && x.TotalObtained > 0 && x.ResultStatus != "Absent")
            .OrderByDescending(x => x.TotalObtained)
            .Select((item, index) => new { item.Student.Id, Rank = index + 1 })
            .ToDictionary(x => x.Id, x => x.Rank);

        // Batch load Co-Scholastic Report Card Grades for these students
        var evalStudentIds = evaluatedStudents.Select(x => x.Student.Id).ToList();
        var coScholasticList = await _db.StudentCoScholasticGrades
            .AsNoTracking()
            .Where(g => evalStudentIds.Contains(g.StudentId) &&
                        g.AcademicYear == academicYear &&
                        (string.IsNullOrWhiteSpace(examType) || g.ExamType == examType))
            .OrderBy(g => g.AreaName)
            .ToListAsync();
        var coScholasticByStudent = coScholasticList
            .GroupBy(g => g.StudentId)
            .ToDictionary(
                g => g.Key,
                g => g.Select(x => new ReportCardCoScholasticItemDto(x.AreaName, x.Grade, x.Remarks)).ToList()
            );

        var studentResults = evaluatedStudents.Select(item =>
        {
            scoreRankings.TryGetValue(item.Student.Id, out int studentRank);
            coScholasticByStudent.TryGetValue(item.Student.Id, out var studentCoScholastic);
            var roll = !string.IsNullOrWhiteSpace(item.Student.SchoolRollNumber) 
                ? item.Student.SchoolRollNumber 
                : (!string.IsNullOrWhiteSpace(item.Student.RollNumber) ? item.Student.RollNumber : "N/A");

            return new ConsolidatedStudentResultDto(
                item.Student.Id,
                item.Student.StudentName,
                roll,
                item.Student.AdmissionNumber ?? "N/A",
                item.SubjectMarks,
                item.TotalObtained,
                item.TotalMax,
                item.Percentage,
                item.Grade,
                item.ResultStatus,
                studentRank > 0 ? studentRank : 0,
                item.FailedSubjectCount,
                item.PromotionVerdict,
                item.AttendancePct,
                item.PresentDays,
                item.TotalDays,
                item.Student.ParentName,
                null,
                item.Student.DateOfBirth.HasValue ? item.Student.DateOfBirth.Value.ToString("dd MMM yyyy") : null,
                item.Student.Gender,
                item.Student.ParentWhatsAppPhone,
                item.Student.Section?.Name,
                item.SubjectDetails,
                item.Student.Section?.ClassTeacher?.FullName,
                item.Student.ProfilePhoto,
                item.Student.House?.Name,
                item.Student.House?.ColorHex,
                studentCoScholastic,
                item.Student.IsSuspended,
                item.Student.SuspensionReason,
                consDuesMap.TryGetValue(item.Student.Id, out var stDue) ? stDue : 0m,
                (consDuesMap.TryGetValue(item.Student.Id, out var stDueCheck) ? stDueCheck : 0m) <= consMaxAllowedDue
                    || (item.Student.ExamFeeOverrideUntilDate.HasValue && item.Student.ExamFeeOverrideUntilDate.Value.Date >= consNowIst.Date),
                item.Student.ExamFeeOverrideUntilDate.HasValue && item.Student.ExamFeeOverrideUntilDate.Value.Date >= consNowIst.Date,
                (item.Student.ExamFeeOverrideUntilDate.HasValue && item.Student.ExamFeeOverrideUntilDate.Value.Date >= consNowIst.Date) ? item.Student.ExamFeeOverrideUntilDate : null,
                (item.Student.ExamFeeOverrideUntilDate.HasValue && item.Student.ExamFeeOverrideUntilDate.Value.Date >= consNowIst.Date) ? item.Student.ExamFeeOverrideRemarks : null
            );
        }).ToList();

        var tenantInst = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        var effectiveSealCons = !string.IsNullOrWhiteSpace(setting.OfficialSealUrl) ? setting.OfficialSealUrl : tenantInst?.OfficialSeal;
        var effectiveSignCons = !string.IsNullOrWhiteSpace(setting.PrincipalSignatureUrl) ? setting.PrincipalSignatureUrl : tenantInst?.DigitalSignature;

        var settingsDto = new ExamSettingDto(
            setting.Id,
            effectivePassingPct,
            effectiveCompartmentMax,
            effectiveAllowGrace,
            effectiveMaxGrace,
            setting.SchoolAffiliationNumber,
            setting.PrincipalSignTitle,
            setting.ClassTeacherSignTitle,
            setting.ResultDeclarationNote,
            setting.ActiveAcademicYear,
            setting.NextAcademicYear,
            setting.AvailableAcademicYears,
            setting.AvailableExamTypes,
            setting.EvaluationDueDays > 0 ? setting.EvaluationDueDays : 7,
            effectiveSealCons,
            effectiveSignCons,
            consAdmitPolicy,
            consMaxAllowedDue,
            consIncludeFutureDue,
            setting.MonthlyTestWeightPercent,
            setting.MonthlyAttendanceWeightPercent,
            setting.MonthlyHomeworkWeightPercent,
            setting.MonthlyBehaviourWeightPercent,
            !string.IsNullOrWhiteSpace(setting.MonthlyZeroDataPolicy) ? setting.MonthlyZeroDataPolicy : "ExcludeAndNormalize",
            setting.GradeScaleJson
        );

        int clearedCount = studentResults.Count(s => !s.IsSuspended && s.IsFeeCleared);
        int feeHeldCount = studentResults.Count(s => !s.IsSuspended && !s.IsFeeCleared);
        int suspendedCount = studentResults.Count(s => s.IsSuspended);

        IEnumerable<ConsolidatedStudentResultDto> filtered = studentResults;

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            filtered = filtered.Where(s =>
                (s.StudentName?.ToLower().Contains(term) ?? false) ||
                (s.AdmissionNumber?.ToLower().Contains(term) ?? false) ||
                (s.RollNumber?.ToLower().Contains(term) ?? false) ||
                (s.FatherName?.ToLower().Contains(term) ?? false) ||
                (s.ParentWhatsAppPhone?.ToLower().Contains(term) ?? false));
        }

        if (!string.IsNullOrWhiteSpace(resultFilter))
        {
            var rf = resultFilter.Trim().ToLower();
            filtered = filtered.Where(s => (s.ResultStatus ?? "").ToLower() == rf);
        }

        if (!string.IsNullOrWhiteSpace(feeFilter))
        {
            var ff = feeFilter.Trim().ToLower();
            filtered = ff switch
            {
                "cleared" => filtered.Where(s => !s.IsSuspended && s.IsFeeCleared),
                "held" => filtered.Where(s => !s.IsSuspended && !s.IsFeeCleared),
                "override" => filtered.Where(s => s.HasFeeOverride),
                "suspended" => filtered.Where(s => s.IsSuspended),
                _ => filtered
            };
        }

        bool desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        if (!string.IsNullOrWhiteSpace(sortBy))
        {
            filtered = sortBy.Trim().ToLower() switch
            {
                "rank" => desc
                    ? filtered.OrderByDescending(s => s.Rank == 0 ? int.MinValue : s.Rank)
                    : filtered.OrderBy(s => s.Rank == 0 ? int.MaxValue : s.Rank),
                "roll" => desc
                    ? filtered.OrderByDescending(s => int.TryParse(s.RollNumber, out var rn) ? rn : int.MinValue).ThenByDescending(s => s.RollNumber)
                    : filtered.OrderBy(s => int.TryParse(s.RollNumber, out var rn) ? rn : int.MaxValue).ThenBy(s => s.RollNumber),
                "adm" => desc
                    ? filtered.OrderByDescending(s => s.AdmissionNumber)
                    : filtered.OrderBy(s => s.AdmissionNumber),
                "name" => desc
                    ? filtered.OrderByDescending(s => s.StudentName)
                    : filtered.OrderBy(s => s.StudentName),
                "total" => desc
                    ? filtered.OrderByDescending(s => s.TotalObtained)
                    : filtered.OrderBy(s => s.TotalObtained),
                "pct" => desc
                    ? filtered.OrderByDescending(s => s.OverallPercentage)
                    : filtered.OrderBy(s => s.OverallPercentage),
                "grade" => desc
                    ? filtered.OrderByDescending(s => s.Grade)
                    : filtered.OrderBy(s => s.Grade),
                "status" => desc
                    ? filtered.OrderByDescending(s => s.ResultStatus)
                    : filtered.OrderBy(s => s.ResultStatus),
                "due" => desc
                    ? filtered.OrderByDescending(s => s.OutstandingDue)
                    : filtered.OrderBy(s => s.OutstandingDue),
                _ => filtered
            };
        }

        var filteredList = filtered.ToList();
        int totalFilteredCount = filteredList.Count;
        int safePage = Math.Max(1, page);
        var pagedResults = pageSize > 0
            ? filteredList.Skip((safePage - 1) * pageSize).Take(pageSize).ToList()
            : filteredList;

        return Ok(new ConsolidatedClassResultDto(
            classId,
            schoolClass.Name,
            academicYear,
            examType ?? "Annual Exam",
            subjects,
            effectivePassingPct,
            students.Count,
            passedCount,
            compartmentCount,
            failedCount,
            settingsDto,
            pagedResults,
            safePage,
            pageSize,
            totalFilteredCount,
            clearedCount,
            feeHeldCount,
            suspendedCount
        ));
    }


    [HttpDelete("exams/{id}")]
    public async Task<ActionResult> DeleteSchoolExam(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/school/exams", MenuPermissionOperation.Delete))
        {
            return Forbid();
        }

        var test = await _db.Tests.FirstOrDefaultAsync(t => t.Id == id);
        if (test == null)
            return NotFound(new { message = "Exam not found." });

        if (test.IsMarksLocked)
        {
            return BadRequest(new { message = "Cannot delete an exam whose marks have been locked & frozen by administration." });
        }

        var marks = await _db.TestMarks.Where(m => m.TestId == id).ToListAsync();
        _db.TestMarks.RemoveRange(marks);
        _db.Tests.Remove(test);

        await _db.SaveChangesAsync();

        return Ok(new { message = "School exam and associated marks deleted successfully." });
    }

    private static int GetClassRank(SchoolClass? cls)
    {
        if (cls == null) return 0;
        var name = (cls.Name ?? "").ToLower().Trim();
        if (name.Contains("play") || name.Contains("pg")) return -3;
        if (name.Contains("nursery")) return -2;
        if (name.Contains("lkg")) return -1;
        if (name.Contains("ukg") || name.Contains("kg")) return 0;
        if (name.Contains("10+2") || name.Contains("12")) return 12;
        if (name.Contains("10+1") || name.Contains("11")) return 11;
        var match = System.Text.RegularExpressions.Regex.Match(name, @"\d+");
        if (match.Success && int.TryParse(match.Value, out int num))
            return num;
        return cls.DisplayOrder;
    }

    #endregion
}
