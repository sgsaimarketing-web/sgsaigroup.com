import { getSupabaseClient } from './supabase.ts';
import {
  classifyNotificationRetryEligibility,
  type NotificationRetryEligibility,
} from './enquiryRetryService.ts';
import { isValidPhoneOrWhatsapp } from '../utils/brandAudit.ts';
import { isValidEmailAddress } from '../utils/enquiryValidation.ts';

export type EnquiryStatus = 'new' | 'contacted' | 'qualified' | 'archived';
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'skipped';

export interface EnquiryRecord {
  id: string;
  created_at: string;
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
  status: EnquiryStatus;
  notification_status: NotificationStatus;
  notification_attempts: number;
  notification_last_attempt_at: string | null;
  notification_sent_at: string | null;
  notification_error: string | null;
  notification_message_id: string | null;
}

export interface EnquiryAnalyticsRow {
  id: string;
  created_at: string;
  service_category: string;
  engagement_pathway: string | null;
  source_page: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  status: EnquiryStatus;
  notification_status: NotificationStatus;
}

export type EnquiryDateRangePreset = 'all' | '7d' | '30d' | '90d' | 'custom';
export type EnquirySortOrder = 'newest' | 'oldest';

export interface EnquiryFilterState {
  search: string;
  status: 'all' | EnquiryStatus;
  notificationStatus: 'all' | 'attention' | NotificationStatus;
  serviceCategory: string;
  datePreset: EnquiryDateRangePreset;
  fromDate: string;
  toDate: string;
  sort: EnquirySortOrder;
  page: number;
  pageSize: number;
}

export interface EnquiryKpiSummary {
  totalEnquiries: number;
  newCount: number;
  contactedCount: number;
  qualifiedCount: number;
  archivedCount: number;
  activePipelineCount: number;
  progressedRatePct: number;
  failedOrSkippedAlerts: number;
  pendingAlerts: number;
  sentAlerts: number;
  recent7DaysCount: number;
  previous7DaysCount: number;
}

export interface EnquiryBreakdownItem {
  label: string;
  count: number;
  sharePct: number;
}

export interface EnquiryDailyBucket {
  dateKey: string;
  label: string;
  count: number;
}

export interface EnquiryBusinessIntelligence {
  dailyTrend: EnquiryDailyBucket[];
  serviceBreakdown: EnquiryBreakdownItem[];
  statusBreakdown: Array<EnquiryBreakdownItem & { status: EnquiryStatus }>;
  notificationBreakdown: Array<EnquiryBreakdownItem & { status: NotificationStatus }>;
  topLandingPages: EnquiryBreakdownItem[];
  topCampaigns: EnquiryBreakdownItem[];
  attributionProtectedCount: number;
}

export interface EnquiryAnalyticsSummary {
  kpis: EnquiryKpiSummary;
  intelligence: EnquiryBusinessIntelligence;
  serviceCategories: string[];
  sourceMode: 'rpc' | 'paginated' | 'local';
}

export const DEFAULT_ENQUIRY_FILTERS: EnquiryFilterState = {
  search: '',
  status: 'all',
  notificationStatus: 'all',
  serviceCategory: 'all',
  datePreset: 'all',
  fromDate: '',
  toDate: '',
  sort: 'newest',
  page: 1,
  pageSize: 20,
};

export const ENQUIRY_STATUS_OPTIONS: ReadonlyArray<{
  value: EnquiryStatus;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'new',
    label: 'New',
    badgeClass: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  },
  {
    value: 'contacted',
    label: 'Contacted',
    badgeClass: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200',
  },
  {
    value: 'qualified',
    label: 'Qualified',
    badgeClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  },
  {
    value: 'archived',
    label: 'Archived',
    badgeClass: 'border-slate-400/30 bg-slate-500/15 text-slate-300',
  },
];

export const ENQUIRY_ANALYTICS_COLUMNS =
  'id, created_at, service_category, engagement_pathway, source_page, utm_source, utm_medium, utm_campaign, status, notification_status';

export const ENQUIRY_DETAIL_COLUMNS =
  'id, created_at, name, email, phone_or_whatsapp, engagement_pathway, service_category, message, source_page, utm_source, utm_medium, utm_campaign, utm_term, utm_content, status, notification_status, notification_attempts, notification_last_attempt_at, notification_sent_at, notification_error, notification_message_id';

export function getEnquiryStatusMeta(status: EnquiryStatus) {
  return (
    ENQUIRY_STATUS_OPTIONS.find((item) => item.value === status) || ENQUIRY_STATUS_OPTIONS[0]
  );
}

/**
 * Returns conservative retry vs manual reconciliation eligibility for an enquiry notification record.
 * Excludes uncertain `pending`, already-accepted `sent`, and historical `'failed'` rows with ambiguous errors.
 */
export function getEnquiryRetryEligibility(
  enquiry: Pick<
    EnquiryRecord,
    'notification_status' | 'notification_error' | 'notification_message_id'
  >
): NotificationRetryEligibility {
  return classifyNotificationRetryEligibility(enquiry);
}

/**
 * Only definitively non-delivered `failed` (4xx/config rejection) or `skipped` email alerts may be manually retried.
 * Uncertain `pending` outcomes, legacy ambiguous `failed` rows, and already-accepted `sent` records are strictly excluded.
 */
export function isEnquiryRetryEligible(
  enquiry: Pick<
    EnquiryRecord,
    'notification_status' | 'notification_error' | 'notification_message_id'
  >
): boolean {
  return classifyNotificationRetryEligibility(enquiry).retryable;
}

export function sanitizePostgrestSearchTerm(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[,()%*\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function normalizeWhatsAppDigits(rawPhone: string | null | undefined): string | null {
  if (typeof rawPhone !== 'string') return null;
  const trimmed = rawPhone.trim();
  if (!isValidPhoneOrWhatsapp(trimmed)) return null;

  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // Normalize Malaysian local numbers like 011-3944 0907 -> 601139440907
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 12) {
    digits = `6${digits}`;
  }

  if (digits.length < 7 || digits.length > 15 || /^(\d)\1+$/.test(digits)) {
    return null;
  }
  return digits;
}

export function buildSafeWhatsAppHref(
  enquiry: Pick<EnquiryRecord, 'name' | 'phone_or_whatsapp' | 'service_category'>
): string | null {
  const digits = normalizeWhatsAppDigits(enquiry.phone_or_whatsapp);
  if (!digits) return null;
  const safeName = enquiry.name.replace(/[\r\n]+/g, ' ').trim() || 'there';
  const safeCategory = enquiry.service_category.replace(/[\r\n]+/g, ' ').trim();
  const intro = `Hi ${safeName}, following up from SGS AI Group regarding your enquiry on ${safeCategory}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(intro)}`;
}

export function buildSafeMailtoHref(
  enquiry: Pick<EnquiryRecord, 'id' | 'name' | 'email' | 'service_category'>
): string | null {
  if (!isValidEmailAddress(enquiry.email)) {
    return null;
  }
  const email = enquiry.email.trim();
  const safeService = enquiry.service_category.replace(/[\r\n]+/g, ' ').trim();
  const subject = `Re: ${safeService} Enquiry — SGS AI Group`;
  const firstName = enquiry.name.replace(/[\r\n]+/g, ' ').trim().split(/\s+/)[0] || 'there';
  const body =
    `Hi ${firstName},\n\n` +
    `Thank you for reaching out to SGS AI Group regarding ${safeService}.\n\n` +
    `Reference ID: ${enquiry.id}\n`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function formatEnquiryClipboardText(enquiry: EnquiryRecord): string {
  const lines = [
    `SGS AI Group — Lead Enquiry Brief`,
    `Reference ID: ${enquiry.id}`,
    `Submitted: ${new Date(enquiry.created_at).toISOString()}`,
    `Status: ${enquiry.status.toUpperCase()}`,
    `Name: ${enquiry.name}`,
    `Email: ${enquiry.email}`,
    `WhatsApp / Phone: ${enquiry.phone_or_whatsapp || 'Not provided'}`,
    `Service Category: ${enquiry.service_category}`,
    `Engagement Scope: ${enquiry.engagement_pathway || 'Not specified'}`,
    `Email Alert Status: ${enquiry.notification_status} (${enquiry.notification_attempts} attempts)`,
  ];

  if (enquiry.source_page) lines.push(`Landing Page: ${enquiry.source_page}`);
  if (enquiry.utm_source || enquiry.utm_medium || enquiry.utm_campaign) {
    lines.push(
      `Attribution: ${[enquiry.utm_source, enquiry.utm_medium, enquiry.utm_campaign]
        .filter(Boolean)
        .join(' / ')}`
    );
  }
  lines.push('', 'Message Brief:', enquiry.message);
  return lines.join('\n');
}

export function resolveDateBounds(
  preset: EnquiryDateRangePreset,
  fromDate: string,
  toDate: string,
  nowMs = Date.now()
): { startIso: string | null; endIso: string | null } {
  if (preset === 'all') return { startIso: null, endIso: null };

  if (preset === '7d' || preset === '30d' || preset === '90d') {
    const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
    const startMs = nowMs - days * 24 * 60 * 60 * 1000;
    return {
      startIso: new Date(startMs).toISOString(),
      endIso: null,
    };
  }

  let startIso: string | null = null;
  let endIso: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    const parsed = Date.parse(`${fromDate}T00:00:00.000Z`);
    if (!Number.isNaN(parsed)) startIso = new Date(parsed).toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    const parsed = Date.parse(`${toDate}T23:59:59.999Z`);
    if (!Number.isNaN(parsed)) endIso = new Date(parsed).toISOString();
  }
  return { startIso, endIso };
}

export function filterAndPaginateEnquiries<T extends EnquiryRecord>(
  rows: T[],
  filters: EnquiryFilterState,
  nowMs = Date.now()
): {
  items: T[];
  totalCount: number;
  totalPages: number;
  safePage: number;
} {
  const query = filters.search.trim().toLowerCase();
  const { startIso, endIso } = resolveDateBounds(
    filters.datePreset,
    filters.fromDate,
    filters.toDate,
    nowMs
  );
  const startMs = startIso ? Date.parse(startIso) : null;
  const endMs = endIso ? Date.parse(endIso) : null;

  const filtered = rows.filter((row) => {
    if (filters.status !== 'all' && row.status !== filters.status) return false;

    if (filters.notificationStatus === 'attention') {
      if (row.notification_status !== 'failed' && row.notification_status !== 'skipped') {
        return false;
      }
    } else if (
      filters.notificationStatus !== 'all' &&
      row.notification_status !== filters.notificationStatus
    ) {
      return false;
    }

    if (
      filters.serviceCategory &&
      filters.serviceCategory !== 'all' &&
      row.service_category !== filters.serviceCategory
    ) {
      return false;
    }

    const rowMs = Date.parse(row.created_at);
    if (startMs !== null && (!Number.isFinite(rowMs) || rowMs < startMs)) return false;
    if (endMs !== null && (!Number.isFinite(rowMs) || rowMs > endMs)) return false;

    if (query) {
      const haystack = [
        row.id,
        row.name,
        row.email,
        row.phone_or_whatsapp || '',
        row.service_category,
        row.engagement_pathway || '',
        row.message,
        row.source_page || '',
        row.utm_source || '',
        row.utm_campaign || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const aMs = Date.parse(a.created_at) || 0;
    const bMs = Date.parse(b.created_at) || 0;
    if (aMs !== bMs) {
      return filters.sort === 'oldest' ? aMs - bMs : bMs - aMs;
    }
    return filters.sort === 'oldest' ? a.id.localeCompare(b.id) : b.id.localeCompare(a.id);
  });

  const pageSize = Math.max(1, filters.pageSize || 20);
  const totalCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(Math.max(1, filters.page || 1), totalPages);
  const offset = (safePage - 1) * pageSize;

  return {
    items: sorted.slice(offset, offset + pageSize),
    totalCount,
    totalPages,
    safePage,
  };
}

export function computeEnquiryKpis(
  rows: ReadonlyArray<Pick<EnquiryAnalyticsRow, 'created_at' | 'status' | 'notification_status'>>,
  nowMs = Date.now()
): EnquiryKpiSummary {
  let newCount = 0;
  let contactedCount = 0;
  let qualifiedCount = 0;
  let archivedCount = 0;
  let failedOrSkippedAlerts = 0;
  let pendingAlerts = 0;
  let sentAlerts = 0;
  let recent7DaysCount = 0;
  let previous7DaysCount = 0;

  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const fourteenDaysAgo = nowMs - 14 * 24 * 60 * 60 * 1000;

  for (const row of rows) {
    if (row.status === 'new') newCount += 1;
    else if (row.status === 'contacted') contactedCount += 1;
    else if (row.status === 'qualified') qualifiedCount += 1;
    else if (row.status === 'archived') archivedCount += 1;

    if (row.notification_status === 'failed' || row.notification_status === 'skipped') {
      failedOrSkippedAlerts += 1;
    } else if (row.notification_status === 'pending') {
      pendingAlerts += 1;
    } else if (row.notification_status === 'sent') {
      sentAlerts += 1;
    }

    const createdMs = Date.parse(row.created_at);
    if (Number.isFinite(createdMs)) {
      if (createdMs >= sevenDaysAgo && createdMs <= nowMs) {
        recent7DaysCount += 1;
      } else if (createdMs >= fourteenDaysAgo && createdMs < sevenDaysAgo) {
        previous7DaysCount += 1;
      }
    }
  }

  const totalEnquiries = rows.length;
  const activePipelineCount = newCount + contactedCount + qualifiedCount;
  const progressedRatePct =
    totalEnquiries > 0
      ? Math.round(((contactedCount + qualifiedCount) / totalEnquiries) * 100)
      : 0;

  return {
    totalEnquiries,
    newCount,
    contactedCount,
    qualifiedCount,
    archivedCount,
    activePipelineCount,
    progressedRatePct,
    failedOrSkippedAlerts,
    pendingAlerts,
    sentAlerts,
    recent7DaysCount,
    previous7DaysCount,
  };
}

function toBreakdown(counts: Map<string, number>, total: number, limit = 8): EnquiryBreakdownItem[] {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label, count]) => ({
      label,
      count,
      sharePct: total > 0 ? Math.round((count / total) * 100) : 0,
    }));
}

export function computeEnquiryBusinessIntelligence(
  rows: ReadonlyArray<EnquiryAnalyticsRow>,
  nowMs = Date.now()
): EnquiryBusinessIntelligence {
  const total = rows.length;

  // 1. 14-day UTC daily buckets
  const dayBuckets: EnquiryDailyBucket[] = [];
  const dayMap = new Map<string, number>();
  const dayMs = 24 * 60 * 60 * 1000;
  for (let i = 13; i >= 0; i -= 1) {
    const dt = new Date(nowMs - i * dayMs);
    const key = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    dayBuckets.push({ dateKey: key, label, count: 0 });
    dayMap.set(key, 0);
  }

  const serviceCounts = new Map<string, number>();
  const statusCounts = new Map<EnquiryStatus, number>([
    ['new', 0],
    ['contacted', 0],
    ['qualified', 0],
    ['archived', 0],
  ]);
  const notificationCounts = new Map<NotificationStatus, number>([
    ['sent', 0],
    ['pending', 0],
    ['failed', 0],
    ['skipped', 0],
  ]);
  const pageCounts = new Map<string, number>();
  const campaignCounts = new Map<string, number>();
  let attributionProtectedCount = 0;

  for (const row of rows) {
    const dayKey = (row.created_at || '').slice(0, 10);
    if (dayMap.has(dayKey)) {
      dayMap.set(dayKey, (dayMap.get(dayKey) || 0) + 1);
    }

    const svc = row.service_category?.trim() || 'Unspecified';
    serviceCounts.set(svc, (serviceCounts.get(svc) || 0) + 1);

    statusCounts.set(row.status, (statusCounts.get(row.status) || 0) + 1);
    notificationCounts.set(
      row.notification_status,
      (notificationCounts.get(row.notification_status) || 0) + 1
    );

    const landing = row.source_page?.trim();
    const utmSource = row.utm_source?.trim();
    const utmMedium = row.utm_medium?.trim();
    const utmCampaign = row.utm_campaign?.trim();

    if (!landing && !utmSource && !utmCampaign) {
      attributionProtectedCount += 1;
    }

    if (landing) {
      pageCounts.set(landing, (pageCounts.get(landing) || 0) + 1);
    }
    if (utmSource || utmCampaign) {
      const tag = [utmSource, utmMedium, utmCampaign].filter(Boolean).join(' / ');
      campaignCounts.set(tag, (campaignCounts.get(tag) || 0) + 1);
    }
  }

  for (const bucket of dayBuckets) {
    bucket.count = dayMap.get(bucket.dateKey) || 0;
  }

  const statusBreakdown = ENQUIRY_STATUS_OPTIONS.map((opt) => {
    const count = statusCounts.get(opt.value) || 0;
    return {
      status: opt.value,
      label: opt.label,
      count,
      sharePct: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });

  const notifLabels: Record<NotificationStatus, string> = {
    sent: 'Accepted by Resend',
    pending: 'Pending Delivery',
    failed: 'Delivery Failed',
    skipped: 'Notification Skipped',
  };

  const notificationBreakdown = (
    ['sent', 'pending', 'failed', 'skipped'] as NotificationStatus[]
  ).map((status) => {
    const count = notificationCounts.get(status) || 0;
    return {
      status,
      label: notifLabels[status],
      count,
      sharePct: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });

  return {
    dailyTrend: dayBuckets,
    serviceBreakdown: toBreakdown(serviceCounts, total, 8),
    statusBreakdown,
    notificationBreakdown,
    topLandingPages: toBreakdown(pageCounts, total, 6),
    topCampaigns: toBreakdown(campaignCounts, total, 6),
    attributionProtectedCount,
  };
}

export function buildEnquiryAnalyticsSummaryFromRows(
  rows: ReadonlyArray<EnquiryAnalyticsRow>,
  sourceMode: 'paginated' | 'local',
  nowMs = Date.now()
): EnquiryAnalyticsSummary {
  const kpis = computeEnquiryKpis(rows, nowMs);
  const intelligence = computeEnquiryBusinessIntelligence(rows, nowMs);
  const categories = new Set<string>();
  for (const row of rows) {
    if (row.service_category?.trim()) {
      categories.add(row.service_category.trim());
    }
  }
  return {
    kpis,
    intelligence,
    serviceCategories: Array.from(categories).sort((a, b) => a.localeCompare(b)),
    sourceMode,
  };
}

export function parseBiSummaryRpcPayload(payload: unknown): EnquiryAnalyticsSummary | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const raw = payload as Record<string, unknown>;
  if (typeof raw.total_enquiries !== 'number') {
    return null;
  }
  const total = Math.max(0, Math.floor(raw.total_enquiries));
  const num = (k: string) => (typeof raw[k] === 'number' && Number.isFinite(raw[k] as number) ? (raw[k] as number) : 0);

  const newCount = num('new_count');
  const contactedCount = num('contacted_count');
  const qualifiedCount = num('qualified_count');
  const archivedCount = num('archived_count');
  const sentAlerts = num('sent_alerts');
  const pendingAlerts = num('pending_alerts');
  const failedOrSkippedAlerts = num('failed_or_skipped_alerts');

  const kpis: EnquiryKpiSummary = {
    totalEnquiries: total,
    newCount,
    contactedCount,
    qualifiedCount,
    archivedCount,
    activePipelineCount: num('active_pipeline_count') || (newCount + contactedCount + qualifiedCount),
    progressedRatePct:
      typeof raw.progressed_rate_pct === 'number'
        ? raw.progressed_rate_pct
        : total > 0
          ? Math.round(((contactedCount + qualifiedCount) / total) * 100)
          : 0,
    failedOrSkippedAlerts,
    pendingAlerts,
    sentAlerts,
    recent7DaysCount: num('recent_7_days_count'),
    previous7DaysCount: num('previous_7_days_count'),
  };

  const toPct = (c: number) => (total > 0 ? Math.round((c / total) * 100) : 0);

  const statusBreakdown = ENQUIRY_STATUS_OPTIONS.map((opt) => {
    const count =
      opt.value === 'new'
        ? newCount
        : opt.value === 'contacted'
          ? contactedCount
          : opt.value === 'qualified'
            ? qualifiedCount
            : archivedCount;
    return { status: opt.value, label: opt.label, count, sharePct: toPct(count) };
  });

  const notificationBreakdown: Array<EnquiryBreakdownItem & { status: NotificationStatus }> = [
    { status: 'sent', label: 'Accepted by Resend', count: sentAlerts, sharePct: toPct(sentAlerts) },
    { status: 'pending', label: 'Pending Delivery', count: pendingAlerts, sharePct: toPct(pendingAlerts) },
    {
      status: 'failed',
      label: 'Attention Required (Failed / Skipped)',
      count: failedOrSkippedAlerts,
      sharePct: toPct(failedOrSkippedAlerts),
    },
  ];

  const parseBreakdownList = (val: unknown): EnquiryBreakdownItem[] =>
    Array.isArray(val)
      ? val
          .filter((item): item is EnquiryBreakdownItem =>
            Boolean(item && typeof item === 'object' && typeof (item as EnquiryBreakdownItem).label === 'string')
          )
          .map((item) => ({
            label: item.label,
            count: Number(item.count) || 0,
            sharePct: Number(item.sharePct) || 0,
          }))
      : [];

  const dailyTrend: EnquiryDailyBucket[] = Array.isArray(raw.daily_trend)
    ? raw.daily_trend
        .filter((d): d is EnquiryDailyBucket =>
          Boolean(d && typeof d === 'object' && typeof (d as EnquiryDailyBucket).dateKey === 'string')
        )
        .map((d) => ({
          dateKey: d.dateKey,
          label: d.label || d.dateKey,
          count: Number(d.count) || 0,
        }))
    : [];

  const serviceCategories = Array.isArray(raw.service_categories)
    ? raw.service_categories.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];

  return {
    kpis,
    intelligence: {
      dailyTrend,
      serviceBreakdown: parseBreakdownList(raw.service_breakdown),
      statusBreakdown,
      notificationBreakdown,
      topLandingPages: parseBreakdownList(raw.top_landing_pages),
      topCampaigns: parseBreakdownList(raw.top_campaigns),
      attributionProtectedCount: num('attribution_protected_count'),
    },
    serviceCategories,
    sourceMode: 'rpc',
  };
}

function isMissingAnalyticsRpc(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === 'PGRST202' || err.code === '42883') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('get_contact_enquiries_bi_summary') && msg.includes('could not find');
}

export async function fetchSupabaseEnquiriesPage(
  filters: EnquiryFilterState,
  nowMs = Date.now(),
  options?: {
    signal?: AbortSignal;
    client?: ReturnType<typeof getSupabaseClient>;
  }
): Promise<{
  items: EnquiryRecord[];
  totalCount: number;
  error: string | null;
  aborted?: boolean;
}> {
  const supabase = options?.client ?? getSupabaseClient();
  if (!supabase) {
    return { items: [], totalCount: 0, error: 'Supabase client is not initialized.' };
  }

  const pageSize = Math.max(1, Math.min(100, filters.pageSize || 20));
  const safePage = Math.max(1, filters.page || 1);
  const from = (safePage - 1) * pageSize;
  const to = from + pageSize - 1;
  const ascending = filters.sort === 'oldest';

  let query = supabase
    .from('contact_enquiries')
    .select(ENQUIRY_DETAIL_COLUMNS, { count: 'exact' })
    .order('created_at', { ascending })
    .order('id', { ascending });

  if (filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  if (filters.notificationStatus === 'attention') {
    query = query.in('notification_status', ['failed', 'skipped']);
  } else if (filters.notificationStatus !== 'all') {
    query = query.eq('notification_status', filters.notificationStatus);
  }

  if (filters.serviceCategory && filters.serviceCategory !== 'all') {
    query = query.eq('service_category', filters.serviceCategory);
  }

  const { startIso, endIso } = resolveDateBounds(
    filters.datePreset,
    filters.fromDate,
    filters.toDate,
    nowMs
  );
  if (startIso) query = query.gte('created_at', startIso);
  if (endIso) query = query.lte('created_at', endIso);

  const safeSearch = sanitizePostgrestSearchTerm(filters.search);
  if (safeSearch) {
    query = query.or(
      `name.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%,service_category.ilike.%${safeSearch}%,message.ilike.%${safeSearch}%,utm_campaign.ilike.%${safeSearch}%,utm_source.ilike.%${safeSearch}%`
    );
  }

  let pagedQuery = query.range(from, to);
  if (
    options?.signal &&
    typeof (pagedQuery as unknown as { abortSignal?: (s: AbortSignal) => typeof pagedQuery }).abortSignal === 'function'
  ) {
    pagedQuery = (
      pagedQuery as unknown as { abortSignal: (s: AbortSignal) => typeof pagedQuery }
    ).abortSignal(options.signal);
  }

  const { data, count, error } = await pagedQuery;

  if (options?.signal?.aborted) {
    return { items: [], totalCount: 0, error: null, aborted: true };
  }

  if (error) {
    return { items: [], totalCount: 0, error: error.message };
  }

  return {
    items: (Array.isArray(data) ? data : []) as EnquiryRecord[],
    totalCount: typeof count === 'number' ? count : Array.isArray(data) ? data.length : 0,
    error: null,
  };
}

/**
 * Fetches full-dataset Business Intelligence and KPI metrics without 1,000-row truncation.
 * Prefers server-side `get_contact_enquiries_bi_summary()` RPC; falls back to full paginated
 * batch scans only when the additive RPC migration has not yet been applied.
 */
export async function fetchSupabaseEnquiriesAnalytics(options?: {
  client?: ReturnType<typeof getSupabaseClient>;
  pageSize?: number;
  nowMs?: number;
}): Promise<{
  summary: EnquiryAnalyticsSummary | null;
  error: string | null;
}> {
  const supabase = options?.client ?? getSupabaseClient();
  if (!supabase) {
    return { summary: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'get_contact_enquiries_bi_summary'
    );
    if (!rpcError) {
      const parsed = parseBiSummaryRpcPayload(rpcData);
      if (parsed) {
        return { summary: parsed, error: null };
      }
      return {
        summary: null,
        error: 'Analytics RPC returned an invalid payload structure.',
      };
    }

    if (!isMissingAnalyticsRpc(rpcError)) {
      return { summary: null, error: rpcError.message || 'Unable to load analytics summary.' };
    }

    // Controlled fallback when 20261219020000_enquiry_bi_summary_rpc.sql has not been applied yet:
    // iterate deterministic paginated ranges across the entire dataset with no 1,000-row cutoff.
    const batchSize = Math.max(100, Math.min(1000, options?.pageSize ?? 1000));
    const maxPages = 500;
    const allRows: EnquiryAnalyticsRow[] = [];

    for (let page = 0; page < maxPages; page += 1) {
      const from = page * batchSize;
      const to = from + batchSize - 1;
      const { data: batch, error: batchError } = await supabase
        .from('contact_enquiries')
        .select(ENQUIRY_ANALYTICS_COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (batchError) {
        return {
          summary: null,
          error: batchError.message || 'Unable to load enquiry analytics.',
        };
      }

      const items = Array.isArray(batch) ? (batch as EnquiryAnalyticsRow[]) : [];
      allRows.push(...items);
      if (items.length < batchSize) {
        break;
      }
    }

    return {
      summary: buildEnquiryAnalyticsSummaryFromRows(allRows, 'paginated', options?.nowMs),
      error: null,
    };
  } catch (err: unknown) {
    return {
      summary: null,
      error: err instanceof Error ? err.message : 'Unable to load enquiry analytics.',
    };
  }
}

export async function updateSupabaseEnquiryStatus(
  id: string,
  status: EnquiryStatus,
  options?: { client?: ReturnType<typeof getSupabaseClient> }
): Promise<{ ok: boolean; updatedStatus?: EnquiryStatus; error?: string }> {
  const supabase = options?.client ?? getSupabaseClient();
  if (!supabase) return { ok: false, error: 'Supabase client unavailable.' };

  const { data, error } = await supabase
    .from('contact_enquiries')
    .update({ status })
    .eq('id', id)
    .select('id, status');

  if (error) return { ok: false, error: error.message };
  if (!Array.isArray(data) || data.length !== 1 || data[0]?.id !== id) {
    return {
      ok: false,
      error:
        'Status change could not be confirmed in PostgreSQL (0 rows updated or insufficient permission).',
    };
  }
  return { ok: true, updatedStatus: data[0].status as EnquiryStatus };
}

export async function retrySupabaseEnquiryNotification(enquiryId: string): Promise<{
  ok: boolean;
  alreadySent?: boolean;
  inProgress?: boolean;
  reconciliationRequired?: boolean;
  sentByProvider?: boolean;
  code?: string;
  status?: NotificationStatus;
  messageId?: string | null;
  error?: string;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, error: 'Supabase client unavailable.' };

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return { ok: false, error: 'Active Supabase admin session required to retry email alerts.' };
  }

  try {
    const res = await fetch('/api/enquiry-retry', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ enquiryId }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      alreadySent?: boolean;
      reconciliationRequired?: boolean;
      sentByProvider?: boolean;
      code?: string;
      notification_status?: NotificationStatus;
      notification_message_id?: string | null;
      error?: string;
    };

    if (res.status === 409) {
      return {
        ok: false,
        alreadySent: json.code === 'ALREADY_SENT',
        inProgress:
          json.code === 'RETRY_IN_PROGRESS' || json.code === 'RECONCILIATION_REQUIRED',
        reconciliationRequired: Boolean(json.reconciliationRequired),
        code: json.code,
        status: json.notification_status,
        error: json.error || 'A retry or notification attempt is already pending.',
      };
    }

    return {
      ok: Boolean(res.ok && json.success),
      alreadySent: Boolean(json.alreadySent),
      reconciliationRequired: Boolean(json.reconciliationRequired),
      sentByProvider: Boolean(json.sentByProvider),
      code: json.code,
      status: json.notification_status,
      messageId: json.notification_message_id ?? null,
      error: json.error || (!res.ok ? `Retry failed (HTTP ${res.status}).` : undefined),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error retrying email notification.',
    };
  }
}

export async function fetchLocalDevEnquiries(
  authHeaders: Record<string, string>
): Promise<{ rows: EnquiryRecord[]; error: string | null }> {
  try {
    const res = await fetch('/api/admin/dev-enquiries', {
      method: 'GET',
      headers: {
        ...authHeaders,
      },
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      items?: EnquiryRecord[];
      error?: string;
    };
    if (!res.ok || !json.success) {
      return { rows: [], error: json.error || `Unable to load development enquiries (HTTP ${res.status}).` };
    }
    return {
      rows: Array.isArray(json.items) ? json.items : [],
      error: null,
    };
  } catch (err: unknown) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : 'Unable to reach local development enquiries API.',
    };
  }
}

export async function updateLocalDevEnquiryStatus(
  id: string,
  status: EnquiryStatus,
  authHeaders: Record<string, string>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/dev-enquiries/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({ status }),
    });
    const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
    if (!res.ok || !json.success) {
      return { ok: false, error: json.error || `Unable to update status (HTTP ${res.status}).` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error updating development enquiry status.',
    };
  }
}
