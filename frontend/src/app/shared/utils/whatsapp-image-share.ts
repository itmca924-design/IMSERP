import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

export interface WhatsAppShareOptions {
  element: HTMLElement;
  fileName: string;
  phone?: string | null;
  messageText: string;
  shareTitle?: string;
  confirmDialog?: ConfirmDialogService;
}

export async function shareElementOnWhatsApp(options: WhatsAppShareOptions): Promise<boolean> {
  const { phone, messageText } = options;
  openWhatsAppTextOnly(phone, messageText);
  return true;
}

export interface WhatsAppSupportContext {
  schoolName?: string | null;
  contactPhone?: string | null;
}

/**
 * Formats the combined support contact string ("9876543210 (School Name)") dynamically
 * from tenant/branch details, matching the backend WhatsApp Meta template convention.
 */
export function formatWhatsAppSupportContact(schoolName?: string | null, contactPhone?: string | null): string {
  const cleanName = (schoolName || '').trim();
  const cleanPhone = (contactPhone || '').trim();
  if (cleanPhone && cleanPhone.toUpperCase() !== 'N/A') {
    return cleanName ? `${cleanPhone} (${cleanName})` : cleanPhone;
  }
  return cleanName;
}

function resolveSupportFromStoredSession(): WhatsAppSupportContext {
  try {
    const raw = sessionStorage.getItem('user_info') || localStorage.getItem('user_info');
    if (raw) {
      const user = JSON.parse(raw);
      const schoolName = user?.instituteName || sessionStorage.getItem('instituteName') || localStorage.getItem('instituteName') || '';
      const selectedBranchId = sessionStorage.getItem('selected_branch_id') || localStorage.getItem('selected_branch_id') || user?.branchId;
      const branches = Array.isArray(user?.branches) ? user.branches : [];
      const activeBranch = selectedBranchId
        ? branches.find((b: any) => b?.id === selectedBranchId && b?.contactPhone?.trim())
        : null;
      const mainBranch = branches.find((b: any) => b?.isMainBranch && b?.contactPhone?.trim());
      const anyBranch = branches.find((b: any) => b?.contactPhone?.trim());
      const contactPhone = activeBranch?.contactPhone?.trim()
        || mainBranch?.contactPhone?.trim()
        || anyBranch?.contactPhone?.trim()
        || user?.phoneNumber?.trim()
        || '';
      return { schoolName, contactPhone };
    }
    return {
      schoolName: sessionStorage.getItem('instituteName') || localStorage.getItem('instituteName') || '',
      contactPhone: ''
    };
  } catch {
    return {};
  }
}

/**
 * Appends a consistent Support phone + dynamic School Name footer to manual WhatsApp messages
 * (skipping cleanly if already appended or if neither school name nor phone is resolved).
 */
export function appendWhatsAppSupportFooter(message: string, support?: WhatsAppSupportContext): string {
  const body = (message || '').trim();
  if (!body) return body;
  const resolved = support ?? resolveSupportFromStoredSession();
  const formatted = formatWhatsAppSupportContact(resolved.schoolName, resolved.contactPhone);
  if (!formatted) return body;

  const cleanPhone = (resolved.contactPhone || '').trim();
  if (
    body.includes(formatted) ||
    (cleanPhone && body.includes(cleanPhone) && /support|helpline|सहायता/i.test(body))
  ) {
    return body;
  }

  return `${body}\n\n📞 Support: ${formatted}`;
}

export function openWhatsAppTextOnly(
  phone?: string | null,
  text?: string,
  support?: WhatsAppSupportContext | false
): void {
  const cleanPhone = phone ? phone.replace(/\D/g, '') : '';
  const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const finalText = text
    ? (support === false ? text : appendWhatsAppSupportFooter(text, support))
    : '';
  const encodedText = finalText ? encodeURIComponent(finalText) : '';

  let url = '';
  if (formattedPhone && formattedPhone.length >= 10) {
    url = `https://wa.me/${formattedPhone}?text=${encodedText}`;
  } else {
    url = `https://wa.me/?text=${encodedText}`;
  }
  window.open(url, '_blank');
}

