export const COMPLIMENTARY_AUDIT_SERVICE_LABEL = 'Complimentary Brand & Digital Audit';
export const COMPLIMENTARY_AUDIT_PUBLIC_NAME = 'Complimentary 2-Page Brand & Digital Presence Audit';
export const COMPLIMENTARY_AUDIT_PATHWAY = 'Advisory / Not Sure Yet';
export const COMPLIMENTARY_AUDIT_SOURCE_PAGE = 'https://sgsaigroup.com/';

export interface BrandAuditDeliverable {
  num: string;
  title: string;
  description: string;
}

export interface BrandAuditConfig {
  eyebrow: string;
  headline: string;
  description: string;
  supportingLine?: string;
  deliverables?: BrandAuditDeliverable[];
  ctaLabel: string;
  qualificationNote: string;
}

export const DEFAULT_BRAND_AUDIT_CONTENT: BrandAuditConfig = {
  eyebrow: 'COMPLIMENTARY REVIEW',
  headline: 'Start with a clearer view.',
  description:
    'Receive a focused two-page Brand & Digital Presence Audit covering three priority gaps, practical improvements and recommended next steps.',
  deliverables: [
    {
      num: '01',
      title: 'Priority gaps',
      description: 'The three issues most likely to weaken clarity, credibility or conversion.',
    },
    {
      num: '02',
      title: 'Practical improvements',
      description: 'Focused changes suited to your current business stage and resources.',
    },
    {
      num: '03',
      title: 'Recommended next steps',
      description: 'A clear sequence for improving your brand and digital presence.',
    },
  ],
  ctaLabel: 'Request Complimentary Audit',
  qualificationNote: 'Available to selected Malaysian SMEs and growing brands. No obligation.',
};

const BLOCKED_URL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);

/**
 * Validates and normalizes public website, social profile, or marketplace links.
 * Allows explicit https/http URLs as well as scheme-less public domains/paths
 * (e.g. linkedin.com/company/acme, tiktok.com/@brand, shopee.com.my/shop).
 */
export function normalizePublicBrandPageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 500);
  if (!trimmed || /\s/.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  ) {
    return null;
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }

    const host = parsed.hostname.trim().toLowerCase();
    if (!host || BLOCKED_URL_HOSTNAMES.has(host) || !host.includes('.')) {
      return null;
    }

    // Reject bare IPv4 literals
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
      return null;
    }

    const tld = host.split('.').pop() || '';
    if (tld.length < 2 || !/^[a-z0-9-]+$/i.test(tld)) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates business phone / WhatsApp numbers with international formatting tolerance.
 */
export function isValidPhoneOrWhatsapp(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned || cleaned.length > 40) return false;
  if (!/^[+\d()\s.-]+$/.test(cleaned)) return false;
  if (cleaned.indexOf('+', 1) !== -1) return false;
  if (!/\d$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return true;
}

export interface BrandAuditSummaryInput {
  contactName: string;
  companyName: string;
  email: string;
  phoneOrWhatsapp: string;
  publicBrandUrl: string;
  mainChallenge: string;
  desiredOutcome?: string | null;
  engagementPathway?: string | null;
  sourcePage?: string | null;
}

export function formatBrandAuditSummary(input: BrandAuditSummaryInput): string {
  const desired = input.desiredOutcome?.trim() || 'Not specified';
  const pathway = input.engagementPathway?.trim() || COMPLIMENTARY_AUDIT_PATHWAY;
  const sourcePage = input.sourcePage?.trim() || COMPLIMENTARY_AUDIT_SOURCE_PAGE;

  return [
    'Enquiry Type:',
    COMPLIMENTARY_AUDIT_PUBLIC_NAME,
    '',
    'Contact Name:',
    input.contactName.trim(),
    '',
    'Company or Brand:',
    input.companyName.trim(),
    '',
    'Email:',
    input.email.trim(),
    '',
    'WhatsApp:',
    input.phoneOrWhatsapp.trim(),
    '',
    'Website or Public Page:',
    input.publicBrandUrl.trim(),
    '',
    'Main Challenge:',
    input.mainChallenge.trim(),
    '',
    'Desired Improvement:',
    desired,
    '',
    'Engagement Pathway:',
    pathway,
    '',
    'Source Page:',
    sourcePage,
  ].join('\n');
}

export function buildAuditWhatsAppMessage(input: BrandAuditSummaryInput): string {
  return (
    `Hello SGS AI Marketing. I would like to request the Complimentary 2-Page Brand & Digital Presence Audit.\n\n` +
    formatBrandAuditSummary(input)
  );
}

export function buildAuditEmailSubject(companyOrBrand: string): string {
  const safeCompany = companyOrBrand
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  return `Complimentary Brand Audit Request — ${safeCompany || 'Business Review'}`;
}

export function extractCompanyNameFromAuditMessage(message: string): string | null {
  if (!message) return null;
  const match = message.match(/Company or Brand:\s*\r?\n([^\r\n]+)/i);
  if (!match || !match[1]) return null;
  const value = match[1].trim();
  return value ? value.slice(0, 120) : null;
}

export function buildEnquiryNotificationSubject(enquiry: {
  name: string;
  service_category: string;
  message: string;
}): string {
  if (enquiry.service_category === COMPLIMENTARY_AUDIT_SERVICE_LABEL) {
    const company = extractCompanyNameFromAuditMessage(enquiry.message) || enquiry.name;
    return buildAuditEmailSubject(company);
  }
  return `New Website Enquiry: ${enquiry.service_category} (${enquiry.name})`;
}
