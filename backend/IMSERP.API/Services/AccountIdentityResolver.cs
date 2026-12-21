using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Services;

public sealed record AccountIdentityResult(
    string? PhoneNumber,
    string? ProfilePhoto,
    string? IdentityTitle,
    string? IdentitySubtitle
);

public static class AccountIdentityResolver
{
    public static async Task<AccountIdentityResult> ResolveAsync(
        IIMSERPDbContext db,
        User user,
        string effectiveRole,
        CancellationToken cancellationToken = default)
    {
        var roleLower = (effectiveRole ?? string.Empty).Trim().ToLowerInvariant();
        var phone = TrimOrNull(user.PhoneNumber);
        var photo = TrimOrNull(user.ProfilePhoto);

        // 1. Check direct Student account login first
        var ownStudent = await db.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == user.TenantId && !s.IsDeleted && s.IsActive && s.UserId == user.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (ownStudent != null || roleLower == "student")
        {
            if (ownStudent != null)
            {
                phone ??= FirstNonEmpty(ownStudent.ParentWhatsAppPhone, ownStudent.EmergencyContactPhone);
                photo ??= TrimOrNull(ownStudent.ProfilePhoto);

                var studentTitle = !string.IsNullOrWhiteSpace(ownStudent.StudentName)
                    ? $"Student: {ownStudent.StudentName.Trim()}"
                    : effectiveRole;
                var classLabel = FormatStudentClassLabel(ownStudent);
                var roll = FirstNonEmpty(ownStudent.SchoolRollNumber, ownStudent.CoachingRollNumber, ownStudent.RollNumber);
                var subtitleParts = new[]
                {
                    classLabel,
                    !string.IsNullOrWhiteSpace(roll) ? $"Roll {roll}" : null
                }.Where(x => !string.IsNullOrWhiteSpace(x));

                return new AccountIdentityResult(
                    phone,
                    photo,
                    studentTitle,
                    NullIfWhiteSpace(string.Join(" \u2022 ", subtitleParts))
                );
            }

            return new AccountIdentityResult(
                phone,
                photo,
                !string.IsNullOrWhiteSpace(user.FullName) ? $"Student: {user.FullName.Trim()}" : effectiveRole,
                null
            );
        }

        // 2. Check Parent account login (ParentUserId link or phone match when role is Parent)
        var parentChildren = await db.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == user.TenantId && !s.IsDeleted && s.IsActive && s.ParentUserId == user.Id)
            .ToListAsync(cancellationToken);

        if (parentChildren.Count == 0 && roleLower.Contains("parent") && !string.IsNullOrWhiteSpace(phone))
        {
            var normalizedUserPhone = NormalizePhoneDigits(phone);
            var candidateStudents = await db.Students
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .Where(s => s.TenantId == user.TenantId && !s.IsDeleted && s.IsActive &&
                            (s.ParentWhatsAppPhone != null || s.EmergencyContactPhone != null))
                .ToListAsync(cancellationToken);

            parentChildren = candidateStudents
                .Where(s =>
                    NormalizePhoneDigits(s.ParentWhatsAppPhone) == normalizedUserPhone ||
                    NormalizePhoneDigits(s.EmergencyContactPhone) == normalizedUserPhone)
                .ToList();
        }

        if (parentChildren.Count > 0 || roleLower.Contains("parent"))
        {
            var primaryChild = parentChildren.FirstOrDefault();
            var parentName = FirstNonEmpty(primaryChild?.ParentName, user.FullName);
            if (primaryChild != null)
            {
                phone ??= FirstNonEmpty(primaryChild.ParentWhatsAppPhone, primaryChild.EmergencyContactPhone);
            }

            var parentTitle = !string.IsNullOrWhiteSpace(parentName)
                ? $"Parent: {parentName}"
                : effectiveRole;

            string? studentSummary = null;
            if (parentChildren.Count > 0)
            {
                var wardLabels = parentChildren
                    .Where(c => !string.IsNullOrWhiteSpace(c.StudentName))
                    .Select(c =>
                    {
                        var cls = FormatStudentClassLabel(c);
                        return !string.IsNullOrWhiteSpace(cls)
                            ? $"{c.StudentName.Trim()} ({cls})"
                            : c.StudentName.Trim();
                    })
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Take(3)
                    .ToList();

                if (wardLabels.Count > 0)
                {
                    var prefix = wardLabels.Count > 1 ? "Students" : "Student";
                    studentSummary = $"{prefix}: {string.Join(", ", wardLabels)}";
                }
            }

            return new AccountIdentityResult(phone, photo, parentTitle, studentSummary);
        }

        // 3. Check Teacher / Staff account link
        var teacher = await db.Teachers
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => t.TenantId == user.TenantId && t.IsActive &&
                        (t.UserId == user.Id ||
                         (!string.IsNullOrEmpty(user.Email) && t.Email == user.Email) ||
                         (!string.IsNullOrEmpty(user.PhoneNumber) && t.PhoneNumber == user.PhoneNumber)))
            .OrderByDescending(t => t.UserId == user.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (teacher != null)
        {
            phone ??= FirstNonEmpty(teacher.PhoneNumber, teacher.WhatsAppPhone);
            photo ??= TrimOrNull(teacher.PhotoUrl);

            var teacherBadge = effectiveRole;
            var subtitle = FirstNonEmpty(
                teacher.Designation,
                !string.IsNullOrWhiteSpace(teacher.EmployeeCode) ? $"Emp Code: {teacher.EmployeeCode.Trim()}" : null
            );

            return new AccountIdentityResult(phone, photo, teacherBadge, subtitle);
        }

        return new AccountIdentityResult(phone, photo, effectiveRole, null);
    }

    private static string? FormatStudentClassLabel(Student student)
    {
        if (student.Class != null)
        {
            var clsName = student.Class.Name?.Trim();
            var secName = student.Section?.Name?.Trim();
            if (!string.IsNullOrWhiteSpace(clsName))
            {
                return !string.IsNullOrWhiteSpace(secName) ? $"{clsName} - {secName}" : clsName;
            }
        }

        return TrimOrNull(student.Batch?.Name);
    }

    private static string? TrimOrNull(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? NullIfWhiteSpace(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? FirstNonEmpty(params string?[] values)
    {
        foreach (var v in values)
        {
            if (!string.IsNullOrWhiteSpace(v))
            {
                return v.Trim();
            }
        }
        return null;
    }

    private static string NormalizePhoneDigits(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;
        var digits = new string(phone.Where(char.IsDigit).ToArray());
        return digits.Length > 10 ? digits[^10..] : digits;
    }
}
