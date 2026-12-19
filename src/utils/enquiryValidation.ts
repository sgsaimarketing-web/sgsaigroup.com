import {
  COMPLIMENTARY_AUDIT_PATHWAY,
  COMPLIMENTARY_AUDIT_SERVICE_LABEL,
  COMPLIMENTARY_AUDIT_SOURCE_PAGE,
  formatBrandAuditSummary,
  isValidPhoneOrWhatsapp,
  normalizePublicBrandPageUrl,
} from './brandAudit.ts';

export interface RawEnquiryPayload {
  name?: unknown;
  email?: unknown;
  phoneOrWhatsapp?: unknown;
  engagementPathway?: unknown;
  service?: unknown;
  message?: unknown;
  companyName?: unknown;
  publicBrandUrl?: unknown;
  auditChallenge?: unknown;
  auditOutcome?: unknown;
  auditConsent?: unknown;
  sourcePage?: unknown;
  utmSource?: unknown;
  utmMedium?: unknown;
  utmCampaign?: unknown;
  utmTerm?: unknown;
  utmContent?: unknown;
  attributionConsent?: unknown;
  companyWebsite?: unknown; // Honeypot field — must remain empty
  formLoadedAt?: unknown;
  turnstileToken?: unknown;
}

export interface ValidatedEnquiryRecord {
  name: string;
  email: string;
  phone_or_whatsapp: string | null;
  engagement_pathway: string | null;
  service_category: string;
  message: string;
  source_page: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
}

export type EnquiryValidationResult =
  | { ok: true; record: ValidatedEnquiryRecord; turnstileToken: string | null }
  | {
      ok: false;
      status: 400;
      code: 'SPAM_DETECTED' | 'VALIDATION_ERROR';
      error: string;
      fieldErrors?: Record<string, string>;
    };

export const ALLOWED_ENGAGEMENT_PATHWAYS = new Set<string>([
  'Start & Build',
  'Grow & Scale',
  'Transform & Lead',
  'Advisory / Not Sure Yet',
]);

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function isValidEmailAddress(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (/[\r\n\u0000-\u001F\u007F]/.test(raw)) return false;
  const email = raw.trim();
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) return false;
  const atIdx = email.indexOf('@');
  if (atIdx <= 0 || atIdx !== email.lastIndexOf('@')) return false;
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (domain.length > 253 || domain.includes('..')) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (!label || label.length > 63 || label.startsWith('-') || label.endsWith('-')) {
      return false;
    }
  }
  const tld = labels[labels.length - 1];
  return /^[a-zA-Z]{2,}$/.test(tld) || /^xn--[a-zA-Z0-9]{2,}$/.test(tld);
}

function cleanOptionalText(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const cleaned = val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

export function validateEnquiryPayload(
  raw: unknown,
  nowMs = Date.now()
): EnquiryValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'Invalid enquiry payload.',
    };
  }

  const body = raw as RawEnquiryPayload;

  // 1. Honeypot trap check
  if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
    return {
      ok: false,
      status: 400,
      code: 'SPAM_DETECTED',
      error: 'Automated submission rejected.',
    };
  }

  // 2. Minimum human interaction timing check (when form timestamp supplied)
  if (typeof body.formLoadedAt === 'number' && Number.isFinite(body.formLoadedAt)) {
    const elapsedMs = nowMs - body.formLoadedAt;
    if (elapsedMs >= 0 && elapsedMs < 1200) {
      return {
        ok: false,
        status: 400,
        code: 'SPAM_DETECTED',
        error: 'Submission was too fast. Please review your brief and try again.',
      };
    }
  }

  // 3. Header injection prevention check
  if (
    (typeof body.name === 'string' && /[\r\n]/.test(body.name)) ||
    (typeof body.email === 'string' && /[\r\n]/.test(body.email)) ||
    (typeof body.service === 'string' && /[\r\n]/.test(body.service))
  ) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'Invalid input characters detected.',
    };
  }

  const fieldErrors: Record<string, string> = {};

  const name = cleanOptionalText(body.name, 160) || '';
  if (!name || name.length < 2) {
    fieldErrors.name = 'Please enter your full name or company contact (at least 2 characters).';
  }

  const emailRaw = cleanOptionalText(body.email, 254) || '';
  const email = emailRaw.toLowerCase();
  if (!isValidEmailAddress(email)) {
    fieldErrors.email = 'Please enter a valid work or business email address.';
  }

  const service = cleanOptionalText(body.service, 120) || '';
  if (!service) {
    fieldErrors.service = 'Please select a primary objective or service area.';
  }

  const isBrandAudit = service === COMPLIMENTARY_AUDIT_SERVICE_LABEL;
  const phoneOrWhatsappRaw = cleanOptionalText(body.phoneOrWhatsapp, 40);

  const pathwayRaw = cleanOptionalText(body.engagementPathway, 60);
  let engagementPathway =
    pathwayRaw && ALLOWED_ENGAGEMENT_PATHWAYS.has(pathwayRaw) ? pathwayRaw : null;

  let finalMessage = cleanOptionalText(body.message, 4000) || '';

  if (isBrandAudit) {
    if (phoneOrWhatsappRaw && !isValidPhoneOrWhatsapp(phoneOrWhatsappRaw)) {
      fieldErrors.phoneOrWhatsapp = 'Please enter a valid WhatsApp or phone number.';
    }

    const companyName = cleanOptionalText(body.companyName, 160);
    const normalizedUrl = body.publicBrandUrl
      ? normalizePublicBrandPageUrl(body.publicBrandUrl)
      : null;
    const auditChallenge = cleanOptionalText(body.auditChallenge, 600);
    const auditOutcome = cleanOptionalText(body.auditOutcome, 600);

    // Support structured audit fields when supplied, otherwise validate the unified #message brief
    if (!finalMessage && companyName && normalizedUrl && auditChallenge) {
      if (!engagementPathway) {
        engagementPathway = COMPLIMENTARY_AUDIT_PATHWAY;
      }
      finalMessage = formatBrandAuditSummary({
        contactName: name,
        companyName,
        email,
        phoneOrWhatsapp: phoneOrWhatsappRaw || 'Not provided',
        publicBrandUrl: normalizedUrl,
        mainChallenge: auditChallenge,
        desiredOutcome: auditOutcome,
        engagementPathway,
        sourcePage: COMPLIMENTARY_AUDIT_SOURCE_PAGE,
      });
    } else if (!finalMessage || finalMessage.length < 10) {
      fieldErrors.message =
        'Please share your business details, website or social links (at least 10 characters).';
    }
  } else {
    if (phoneOrWhatsappRaw && !isValidPhoneOrWhatsapp(phoneOrWhatsappRaw)) {
      fieldErrors.phoneOrWhatsapp = 'Please enter a valid WhatsApp or phone number.';
    }
    if (!finalMessage || finalMessage.length < 10) {
      fieldErrors.message = 'Please provide a short project brief (at least 10 characters).';
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    };
  }

  // Only include campaign attribution metadata if analytics consent was granted
  const allowAttribution = body.attributionConsent === true;

  const sourcePageRaw = allowAttribution ? cleanOptionalText(body.sourcePage, 300) : null;
  const safeSourcePage =
    sourcePageRaw && sourcePageRaw.startsWith('/') ? sourcePageRaw : null;

  const turnstileToken = cleanOptionalText(body.turnstileToken, 2048);

  return {
    ok: true,
    turnstileToken,
    record: {
      name,
      email,
      phone_or_whatsapp: phoneOrWhatsappRaw,
      engagement_pathway: engagementPathway,
      service_category: service,
      message: finalMessage,
      source_page: safeSourcePage,
      utm_source: allowAttribution ? cleanOptionalText(body.utmSource, 120) : null,
      utm_medium: allowAttribution ? cleanOptionalText(body.utmMedium, 120) : null,
      utm_campaign: allowAttribution ? cleanOptionalText(body.utmCampaign, 120) : null,
      utm_term: allowAttribution ? cleanOptionalText(body.utmTerm, 120) : null,
      utm_content: allowAttribution ? cleanOptionalText(body.utmContent, 120) : null,
    },
  };
}

export async function computeSubmissionHash(record: {
  email: string;
  service_category: string;
  message: string;
}): Promise<string> {
  const normalized = `${record.email.trim().toLowerCase()}|${record.service_category.trim().toLowerCase()}|${record.message.trim().replace(/\s+/g, ' ').toLowerCase()}`;
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function computeSubmissionWindow(nowMs = Date.now()): number {
  return Math.floor(nowMs / (10 * 60 * 1000));
}

export function sanitizeSingleLineHeader(value: string, maxLen = 160): string {
  return value
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isLocalDevHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
  );
}

