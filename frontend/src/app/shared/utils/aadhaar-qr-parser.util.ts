export interface ParsedAadhaarData {
  format: 'UIDAI_XML' | 'UIDAI_SECURE_QR';
  aadhaarNumber?: string;      // Full 12-digit (XML) or masked XXXX-XXXX-1234 (Secure QR)
  aadhaarLast4?: string;
  studentName?: string;
  gender?: 'Male' | 'Female' | 'Other';
  dateOfBirth?: string;        // yyyy-MM-dd
  parentName?: string;         // Father / Guardian name (Care Of cleaned)
  houseStreet?: string;
  cityOrVillage?: string;
  block?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  fullAddress?: string;
}

/**
 * Decodes both Legacy UIDAI XML Aadhaar QR codes and Modern UIDAI Secure QR (V1/V2/V3/V4 BigInt + GZip)
 * 100% locally in the browser with zero third-party API calls.
 */
export async function decodeAadhaarQrText(rawText: string): Promise<ParsedAadhaarData | null> {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  // 1. Legacy XML QR (<PrintLetterBarcodeData ... />)
  if (trimmed.startsWith('<') && trimmed.includes('PrintLetterBarcodeData')) {
    return parseXmlAadhaarQr(trimmed);
  }

  // 2. Modern UIDAI Secure QR (BigInteger decimal string)
  if (/^\d{40,}$/.test(trimmed)) {
    return await parseSecureBigIntAadhaarQr(trimmed);
  }

  return null;
}

function parseXmlAadhaarQr(xmlStr: string): ParsedAadhaarData | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const el = doc.querySelector('PrintLetterBarcodeData');
    if (!el) return null;

    const attr = (k: string) => (el.getAttribute(k) || '').trim();

    const uid = attr('uid').replace(/\D/g, '');
    const name = attr('name');
    const gender = normalizeGender(attr('gender'));
    const dob = normalizeDob(attr('dob') || attr('yob'));
    const parentName = cleanCareOf(attr('co') || attr('gname'));

    const house = attr('house');
    const street = attr('street');
    const lm = attr('lm');
    const loc = attr('loc');
    const vtc = attr('vtc');
    const po = attr('po');
    const subdist = attr('subdist');
    const dist = attr('dist');
    const state = attr('state');
    const pc = attr('pc').replace(/\D/g, '').slice(0, 6);

    const houseStreet = joinUnique([house, street, lm, loc]);
    const cityOrVillage = joinUnique([vtc, po && po !== vtc ? `PO: ${po}` : '']);
    const fullAddress = joinUnique([house, street, lm, loc, vtc, po, subdist, dist, state, pc]);

    return {
      format: 'UIDAI_XML',
      aadhaarNumber: uid.length === 12 ? formatAadhaar12(uid) : undefined,
      aadhaarLast4: uid.length >= 4 ? uid.slice(-4) : undefined,
      studentName: name || undefined,
      gender,
      dateOfBirth: dob,
      parentName: parentName || undefined,
      houseStreet: houseStreet || undefined,
      cityOrVillage: cityOrVillage || undefined,
      block: subdist || undefined,
      district: dist || undefined,
      state: state || undefined,
      pinCode: pc || undefined,
      country: 'INDIA',
      fullAddress: fullAddress || undefined
    };
  } catch {
    return null;
  }
}

async function parseSecureBigIntAadhaarQr(decimalStr: string): Promise<ParsedAadhaarData | null> {
  try {
    const bytes = bigIntDecimalToBytes(decimalStr);
    const decompressed = await gunzipBytes(bytes);
    if (!decompressed || decompressed.length < 16) return null;

    // Split by 0xFF (255) delimiter — UIDAI Secure QR separates metadata text fields with 0xFF
    const fields: string[] = [];
    const decoder = new TextDecoder('iso-8859-1');
    let start = 0;
    for (let i = 0; i < decompressed.length && fields.length < 20; i++) {
      if (decompressed[i] === 0xff) {
        fields.push(decoder.decode(decompressed.slice(start, i)).trim());
        start = i + 1;
      }
    }

    if (fields.length < 10) return null;

    // V2/V3/V4 Secure QR starts with version string ("V2", "V3", "V4") at index 0;
    // V1 Secure QR starts directly with email/mobile indicator ("0".."3") at index 0.
    let offset = 0;
    if (/^V\d+$/i.test(fields[0])) {
      offset = 1;
    }

    // Standard UIDAI Secure QR field order after version byte:
    // [offset+0] email/mobile indicator (0/1/2/3)
    // [offset+1] referenceId (first 4 chars = last 4 digits of Aadhaar)
    // [offset+2] name
    // [offset+3] dob (DD-MM-YYYY)
    // [offset+4] gender (M/F/T)
    // [offset+5] careOf (S/O, D/O, W/O, C/O ...)
    // [offset+6] district
    // [offset+7] landmark
    // [offset+8] house
    // [offset+9] location
    // [offset+10] pinCode
    // [offset+11] postOffice
    // [offset+12] state
    // [offset+13] street
    // [offset+14] subDistrict (Block)
    // [offset+15] vtc (Village / Town / City)
    const getF = (idx: number) => (fields[offset + idx] || '').trim();

    const refId = getF(1);
    const last4 = refId.replace(/\D/g, '').slice(0, 4);
    const name = getF(2);
    const dob = normalizeDob(getF(3));
    const gender = normalizeGender(getF(4));
    const parentName = cleanCareOf(getF(5));
    const dist = getF(6);
    const lm = getF(7);
    const house = getF(8);
    const loc = getF(9);
    const pc = getF(10).replace(/\D/g, '').slice(0, 6);
    const po = getF(11);
    const state = getF(12);
    const street = getF(13);
    const subdist = getF(14);
    const vtc = getF(15);

    const houseStreet = joinUnique([house, street, lm, loc]);
    const cityOrVillage = joinUnique([vtc, po && po !== vtc ? `PO: ${po}` : '']);
    const fullAddress = joinUnique([house, street, lm, loc, vtc, po, subdist, dist, state, pc]);

    return {
      format: 'UIDAI_SECURE_QR',
      aadhaarLast4: last4.length === 4 ? last4 : undefined,
      studentName: name || undefined,
      gender,
      dateOfBirth: dob,
      parentName: parentName || undefined,
      houseStreet: houseStreet || undefined,
      cityOrVillage: cityOrVillage || undefined,
      block: subdist || undefined,
      district: dist || undefined,
      state: state || undefined,
      pinCode: pc || undefined,
      country: 'INDIA',
      fullAddress: fullAddress || undefined
    };
  } catch {
    return null;
  }
}

function bigIntDecimalToBytes(decimalStr: string): Uint8Array {
  let n = BigInt(decimalStr);
  let hex = n.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  const len = hex.length / 2;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function gunzipBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream');
  }
  const stream = new DecompressionStream('gzip');
  const writer = stream.writable.getWriter();
  writer.write(compressed as unknown as BufferSource);
  writer.close();

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
    }
  }
  const result = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}

function normalizeGender(raw: string): 'Male' | 'Female' | 'Other' | undefined {
  const g = (raw || '').trim().toUpperCase();
  if (g === 'M' || g === 'MALE') return 'Male';
  if (g === 'F' || g === 'FEMALE') return 'Female';
  if (g === 'T' || g === 'OTHER' || g === 'TRANSGENDER') return 'Other';
  return undefined;
}

function normalizeDob(raw: string): string | undefined {
  const s = (raw || '').trim();
  if (!s) return undefined;
  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  // Year only (e.g. "2016")
  if (/^\d{4}$/.test(s)) return `${s}-01-01`;
  return undefined;
}

function cleanCareOf(raw: string): string {
  return (raw || '')
    .replace(/^(S\/O|D\/O|W\/O|C\/O|SO|DO|WO|CO)\s*[:.,-]?\s*/i, '')
    .trim();
}

function formatAadhaar12(digits12: string): string {
  return `${digits12.slice(0, 4)}-${digits12.slice(4, 8)}-${digits12.slice(8, 12)}`;
}

function joinUnique(parts: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const t = (p || '').trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(t);
    }
  }
  return out.join(', ');
}
