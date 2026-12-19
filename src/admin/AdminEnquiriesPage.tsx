import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Filter,
  Inbox,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import {
  buildEnquiryAnalyticsSummaryFromRows,
  buildSafeMailtoHref,
  buildSafeWhatsAppHref,
  DEFAULT_ENQUIRY_FILTERS,
  ENQUIRY_STATUS_OPTIONS,
  fetchLocalDevEnquiries,
  fetchSupabaseEnquiriesAnalytics,
  fetchSupabaseEnquiriesPage,
  filterAndPaginateEnquiries,
  formatEnquiryClipboardText,
  getEnquiryRetryEligibility,
  getEnquiryStatusMeta,
  isEnquiryRetryEligible,
  retrySupabaseEnquiryNotification,
  updateLocalDevEnquiryStatus,
  updateSupabaseEnquiryStatus,
  type EnquiryAnalyticsSummary,
  type EnquiryDateRangePreset,
  type EnquiryFilterState,
  type EnquiryRecord,
  type EnquiryStatus,
  type NotificationStatus,
} from '../lib/cmsEnquiries.ts';

const NOTIFICATION_BADGE_MAP: Record<
  NotificationStatus,
  { label: string; className: string; detailHint: string }
> = {
  sent: {
    label: 'Resend Accepted',
    className: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
    detailHint: 'Accepted by Resend API. Confirm final inbox delivery in Resend Logs.',
  },
  pending: {
    label: 'Pending / Reconcile',
    className: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
    detailHint:
      'Notification is pending or had an uncertain network outcome. Verify Resend Logs before manual reconciliation to avoid duplicates.',
  },
  failed: {
    label: 'Alert Failed',
    className: 'border-red-400/40 bg-red-500/15 text-red-200',
    detailHint:
      'Definitive client/configuration failures can be retried; legacy or ambiguous failures require Resend Logs reconciliation.',
  },
  skipped: {
    label: 'Alert Skipped',
    className: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
    detailHint: 'Email skipped (notification configuration absent at submission time).',
  },
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRelativeAge(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export const AdminEnquiriesPage: React.FC = () => {
  const { storageBackend, isAuthorized, getCmsAuthHeaders } = useSiteContent();

  const [filters, setFilters] = useState<EnquiryFilterState>(DEFAULT_ENQUIRY_FILTERS);
  const [searchInput, setSearchInput] = useState('');

  // Supabase remote mode stores paged rows + full-dataset analytics summary;
  // Local Express dev mode loads isolated dev fixtures into allLocalRows.
  const [pagedRows, setPagedRows] = useState<EnquiryRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [remoteAnalyticsSummary, setRemoteAnalyticsSummary] =
    useState<EnquiryAnalyticsSummary | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [allLocalRows, setAllLocalRows] = useState<EnquiryRecord[]>([]);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const supabaseRequestSeqRef = useRef(0);
  const supabaseAbortControllerRef = useRef<AbortController | null>(null);
  const localRequestSeqRef = useRef(0);

  const mobileDetailRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(Boolean(selectedId), mobileDetailRef);

  // Debounce search query smoothly
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.search === searchInput ? prev : { ...prev, search: searchInput, page: 1 }
      );
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    return () => {
      supabaseAbortControllerRef.current?.abort();
    };
  }, []);

  const loadSupabaseEnquiries = useCallback(async () => {
    const requestSeq = ++supabaseRequestSeqRef.current;
    supabaseAbortControllerRef.current?.abort();
    const controller = new AbortController();
    supabaseAbortControllerRef.current = controller;

    setLoading(true);
    setErrorMessage(null);
    setAnalyticsError(null);
    try {
      const [pageRes, analyticsRes] = await Promise.all([
        fetchSupabaseEnquiriesPage(filters, Date.now(), { signal: controller.signal }),
        fetchSupabaseEnquiriesAnalytics(),
      ]);

      // Ignore superseded out-of-order responses cleanly
      if (requestSeq !== supabaseRequestSeqRef.current || pageRes.aborted) {
        return;
      }

      if (pageRes.error) {
        if (
          pageRes.error.includes('contact_enquiries') ||
          pageRes.error.includes('42P01') ||
          pageRes.error.includes('PGRST205')
        ) {
          setErrorMessage(
            'The private contact_enquiries table is not available yet. Run the V1.3/V1.4 Supabase SQL migrations first.'
          );
        } else {
          setErrorMessage(`Unable to load enquiries: ${pageRes.error}`);
        }
        setPagedRows([]);
        setTotalCount(0);
      } else {
        setPagedRows(pageRes.items);
        setTotalCount(pageRes.totalCount);
        setLastSyncedAt(new Date());
      }

      if (analyticsRes.error || !analyticsRes.summary) {
        setRemoteAnalyticsSummary(null);
        setAnalyticsError(
          analyticsRes.error || 'Full-dataset enquiry analytics could not be retrieved.'
        );
      } else {
        setRemoteAnalyticsSummary(analyticsRes.summary);
        setAnalyticsError(null);
      }
    } catch (err: unknown) {
      if (requestSeq !== supabaseRequestSeqRef.current) return;
      setErrorMessage(err instanceof Error ? err.message : 'Unable to query enquiries.');
    } finally {
      if (requestSeq === supabaseRequestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [filters]);

  const loadLocalEnquiries = useCallback(async () => {
    const requestSeq = ++localRequestSeqRef.current;
    setLoading(true);
    setErrorMessage(null);
    setAnalyticsError(null);
    try {
      const res = await fetchLocalDevEnquiries(getCmsAuthHeaders());
      if (requestSeq !== localRequestSeqRef.current) return;
      if (res.error) {
        setErrorMessage(res.error);
        setAllLocalRows([]);
      } else {
        setAllLocalRows(res.rows);
        setLastSyncedAt(new Date());
      }
    } catch (err: unknown) {
      if (requestSeq !== localRequestSeqRef.current) return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load isolated development enquiries.'
      );
    } finally {
      if (requestSeq === localRequestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [getCmsAuthHeaders]);

  const refreshAll = useCallback(async () => {
    if (!isAuthorized) return;
    if (storageBackend === 'supabase') {
      await loadSupabaseEnquiries();
    } else {
      await loadLocalEnquiries();
    }
  }, [isAuthorized, storageBackend, loadSupabaseEnquiries, loadLocalEnquiries]);

  useEffect(() => {
    if (!isAuthorized) return;
    if (storageBackend === 'supabase') {
      void loadSupabaseEnquiries();
    } else {
      void loadLocalEnquiries();
    }
  }, [isAuthorized, storageBackend, loadSupabaseEnquiries, loadLocalEnquiries]);

  // Escape closes detail drawer on smaller screens
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  const localView = useMemo(() => {
    if (storageBackend === 'supabase') return null;
    return filterAndPaginateEnquiries(allLocalRows, filters);
  }, [storageBackend, allLocalRows, filters]);

  const visibleRows = storageBackend === 'supabase' ? pagedRows : localView?.items || [];
  const effectiveTotalCount =
    storageBackend === 'supabase' ? totalCount : localView?.totalCount || 0;
  const effectiveTotalPages = Math.max(
    1,
    Math.ceil(effectiveTotalCount / Math.max(1, filters.pageSize))
  );
  const effectivePage = Math.min(Math.max(1, filters.page), effectiveTotalPages);

  const localAnalyticsSummary = useMemo(() => {
    if (storageBackend === 'supabase') return null;
    return buildEnquiryAnalyticsSummaryFromRows(allLocalRows, 'local');
  }, [storageBackend, allLocalRows]);

  const activeAnalyticsSummary =
    storageBackend === 'supabase' ? remoteAnalyticsSummary : localAnalyticsSummary;
  const kpis = activeAnalyticsSummary?.kpis || null;
  const intelligence = activeAnalyticsSummary?.intelligence || null;

  const serviceOptions = useMemo(() => {
    const set = new Set<string>(activeAnalyticsSummary?.serviceCategories || []);
    visibleRows.forEach((row) => {
      if (row.service_category?.trim()) set.add(row.service_category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeAnalyticsSummary, visibleRows]);

  const selectedEnquiry = useMemo(() => {
    if (!selectedId) return null;
    return (
      visibleRows.find((r) => r.id === selectedId) ||
      allLocalRows.find((r) => r.id === selectedId) ||
      null
    );
  }, [selectedId, visibleRows, allLocalRows]);

  const handleStatusChange = async (enquiry: EnquiryRecord, nextStatus: EnquiryStatus) => {
    if (enquiry.status === nextStatus || updatingStatusId === enquiry.id) return;
    const prevStatus = enquiry.status;
    setUpdatingStatusId(enquiry.id);
    setActionBanner(null);

    // Optimistic update on visible list
    if (storageBackend === 'supabase') {
      setPagedRows((prev) =>
        prev.map((row) => (row.id === enquiry.id ? { ...row, status: nextStatus } : row))
      );
    } else {
      setAllLocalRows((prev) =>
        prev.map((row) => (row.id === enquiry.id ? { ...row, status: nextStatus } : row))
      );
    }

    const res =
      storageBackend === 'supabase'
        ? await updateSupabaseEnquiryStatus(enquiry.id, nextStatus)
        : await updateLocalDevEnquiryStatus(enquiry.id, nextStatus, getCmsAuthHeaders());

    if (!res.ok) {
      // Rollback on error or 0-row confirmation failure
      if (storageBackend === 'supabase') {
        setPagedRows((prev) =>
          prev.map((row) => (row.id === enquiry.id ? { ...row, status: prevStatus } : row))
        );
      } else {
        setAllLocalRows((prev) =>
          prev.map((row) => (row.id === enquiry.id ? { ...row, status: prevStatus } : row))
        );
      }
      setActionBanner({
        type: 'error',
        text: res.error || 'Failed to confirm pipeline status update.',
      });
    } else {
      setActionBanner({
        type: 'success',
        text: `Lead "${enquiry.name}" moved to ${getEnquiryStatusMeta(nextStatus).label}.`,
      });
      // Authoritatively refresh list and full KPI/BI summary after confirmed status transition
      await refreshAll();
    }
    setUpdatingStatusId(null);
  };

  const handleRetryNotification = async (enquiry: EnquiryRecord) => {
    if (retryingId === enquiry.id || !isEnquiryRetryEligible(enquiry)) return;
    setRetryingId(enquiry.id);
    setActionBanner(null);

    if (storageBackend !== 'supabase') {
      try {
        const res = await fetch(
          `/api/admin/dev-enquiries/${encodeURIComponent(enquiry.id)}/retry-dev`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getCmsAuthHeaders(),
            },
          }
        );
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          error?: string;
        };
        if (!res.ok || !json.success) {
          setActionBanner({
            type: 'error',
            text: json.error || 'Development email alert retry failed.',
          });
        } else {
          setActionBanner({
            type: 'success',
            text: 'Isolated development notification retry recorded (no external email dispatched).',
          });
          await loadLocalEnquiries();
        }
      } catch {
        setActionBanner({
          type: 'error',
          text: 'Network error during local development notification retry.',
        });
      } finally {
        setRetryingId(null);
      }
      return;
    }

    const res = await retrySupabaseEnquiryNotification(enquiry.id);
    if (res.alreadySent) {
      setActionBanner({
        type: 'success',
        text: 'Resend already accepted this notification previously.',
      });
    } else if (res.sentByProvider || res.reconciliationRequired) {
      setActionBanner({
        type: 'error',
        text:
          res.error ||
          'Notification outcome requires verification in Resend Logs; record stays Pending to avoid duplicate alerts.',
      });
    } else if (res.inProgress) {
      setActionBanner({
        type: 'error',
        text: res.error || 'Another retry attempt is already pending.',
      });
    } else if (res.ok) {
      setActionBanner({
        type: 'success',
        text: `Email alert accepted by Resend${res.messageId ? ` (${res.messageId.slice(0, 14)})` : ''}.`,
      });
    } else {
      setActionBanner({
        type: 'error',
        text: res.error || 'Email alert retry failed.',
      });
    }

    await loadSupabaseEnquiries();
    setRetryingId(null);
  };

  const handleCopyDetails = async (enquiry: EnquiryRecord) => {
    try {
      await navigator.clipboard.writeText(formatEnquiryClipboardText(enquiry));
      setCopiedId(enquiry.id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === enquiry.id ? null : cur));
      }, 2000);
    } catch {
      setActionBanner({
        type: 'error',
        text: 'Clipboard access blocked by browser.',
      });
    }
  };

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.status !== 'all' ||
    filters.notificationStatus !== 'all' ||
    filters.serviceCategory !== 'all' ||
    filters.datePreset !== 'all';

  const resetFilters = () => {
    setSearchInput('');
    setFilters(DEFAULT_ENQUIRY_FILTERS);
  };

  const maxDailyCount = useMemo(
    () => Math.max(1, ...(intelligence?.dailyTrend.map((b) => b.count) || [0])),
    [intelligence]
  );

  const renderDetailBody = (enquiry: EnquiryRecord) => {
    const statusMeta = getEnquiryStatusMeta(enquiry.status);
    const notifMeta = NOTIFICATION_BADGE_MAP[enquiry.notification_status];
    const mailtoHref = buildSafeMailtoHref(enquiry);
    const whatsappHref = buildSafeWhatsAppHref(enquiry);
    const retryEligibility = getEnquiryRetryEligibility(enquiry);
    const canRetry = retryEligibility.retryable;

    return (
      <div className="space-y-5">
        {/* Identity Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
              Lead Record
            </p>
            <h2 className="mt-1 text-lg font-bold text-white break-words">
              {enquiry.name}
            </h2>
            <p className="mt-0.5 text-sm text-[#CBD5E1] break-all">{enquiry.email}</p>
            {enquiry.phone_or_whatsapp && (
              <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
                {enquiry.phone_or_whatsapp}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            aria-label="Close enquiry detail panel"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Lead Status Selector */}
        <div className="space-y-2">
          <label
            htmlFor={`detail-status-${enquiry.id}`}
            className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]"
          >
            Pipeline Status
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              id={`detail-status-${enquiry.id}`}
              value={enquiry.status}
              disabled={updatingStatusId === enquiry.id}
              onChange={(e) =>
                void handleStatusChange(enquiry, e.target.value as EnquiryStatus)
              }
              className="flex-1 min-w-[160px] rounded-lg border border-white/15 bg-black/60 px-3 py-2.5 min-h-[44px] text-sm font-medium text-white focus:border-[#2563EB] focus:outline-none disabled:opacity-60"
            >
              {ENQUIRY_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span
              className={`inline-flex items-center rounded-md border px-2.5 py-1.5 text-xs font-semibold ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
          </div>
        </div>

        {/* Practical Lead Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {mailtoHref && (
            <a
              href={mailtoHref}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-white transition"
            >
              <Mail className="size-4 shrink-0" aria-hidden="true" />
              <span>Reply by Email</span>
            </a>
          )}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-emerald-200 transition"
            >
              <MessageSquare className="size-4 shrink-0" aria-hidden="true" />
              <span>WhatsApp Lead</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => void handleCopyDetails(enquiry)}
            className={`inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-white transition cursor-pointer ${
              !whatsappHref ? 'sm:col-span-1' : 'sm:col-span-2'
            }`}
          >
            {copiedId === enquiry.id ? (
              <>
                <Check className="size-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Details Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-4 shrink-0" aria-hidden="true" />
                <span>Copy Full Details</span>
              </>
            )}
          </button>
        </div>

        {/* Full Brief Message */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Project Brief
          </p>
          <div className="rounded-lg border border-white/10 bg-black/50 p-3.5 text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
            {enquiry.message}
          </div>
        </div>

        {/* Service & Attribution Context */}
        <div className="rounded-lg border border-white/10 bg-black/30 p-3.5 space-y-2 text-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#94A3B8]">Service</span>
            <span className="text-right font-medium text-white break-words">
              {enquiry.service_category}
            </span>
          </div>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#94A3B8]">Scope</span>
            <span className="text-right text-[#CBD5E1]">
              {enquiry.engagement_pathway || 'Not specified'}
            </span>
          </div>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#94A3B8]">Submitted</span>
            <span className="text-right text-[#CBD5E1] tabular-nums">
              {formatDateTime(enquiry.created_at)}
            </span>
          </div>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#94A3B8]">Landing Page</span>
            <span className="text-right text-[#CBD5E1] break-all">
              {enquiry.source_page || 'Direct / Consent-protected'}
            </span>
          </div>
          {(enquiry.utm_source || enquiry.utm_medium || enquiry.utm_campaign) && (
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#94A3B8]">Campaign</span>
              <span className="text-right text-[#38BDF8] break-words">
                {[enquiry.utm_source, enquiry.utm_medium, enquiry.utm_campaign]
                  .filter(Boolean)
                  .join(' / ')}
              </span>
            </div>
          )}
          <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-white/10">
            <span className="text-[#94A3B8]">Reference ID</span>
            <span className="text-right text-[#94A3B8] tabular-nums break-all">
              {enquiry.id}
            </span>
          </div>
        </div>

        {/* Email Notification Tracking & Retry */}
        <div className="rounded-lg border border-white/10 bg-black/35 p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold uppercase tracking-wider text-[#94A3B8]">
              Email Notification Status
            </span>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${notifMeta.className}`}
            >
              {notifMeta.label}
            </span>
          </div>

          <p className="text-[#94A3B8] leading-relaxed">{notifMeta.detailHint}</p>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] tabular-nums">
            <div>
              <span className="block text-[#94A3B8]">Attempts</span>
              <span className="font-semibold text-white">{enquiry.notification_attempts}</span>
            </div>
            <div>
              <span className="block text-[#94A3B8]">Last Attempt</span>
              <span className="text-[#CBD5E1]">
                {formatDateTime(enquiry.notification_last_attempt_at)}
              </span>
            </div>
            {enquiry.notification_sent_at && (
              <div className="col-span-2">
                <span className="block text-[#94A3B8]">Accepted Timestamp</span>
                <span className="text-emerald-300">
                  {formatDateTime(enquiry.notification_sent_at)}
                </span>
              </div>
            )}
            {enquiry.notification_message_id && (
              <div className="col-span-2">
                <span className="block text-[#94A3B8]">Resend Message ID</span>
                <span className="text-[#CBD5E1] break-all">
                  {enquiry.notification_message_id}
                </span>
              </div>
            )}
          </div>

          {enquiry.notification_error && enquiry.notification_status !== 'sent' && (
            <div className="rounded-md border border-red-500/25 bg-red-500/10 p-2.5 text-[11px] text-red-200 break-words">
              {enquiry.notification_error}
            </div>
          )}

          {canRetry ? (
            <button
              type="button"
              disabled={retryingId === enquiry.id}
              onClick={() => void handleRetryNotification(enquiry)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              {retryingId === enquiry.id ? (
                <>
                  <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>Retrying Email Alert...</span>
                </>
              ) : (
                <>
                  <Send className="size-3.5" aria-hidden="true" />
                  <span>Retry Email Alert</span>
                </>
              )}
            </button>
          ) : (
            retryEligibility.reconciliationRequired && (
              <div className="rounded-md border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-100">
                {retryEligibility.reason}
              </div>
            )
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
            Lead Pipeline &amp; Intake
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Enquiries
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8] max-w-2xl">
            Review website lead briefs, update pipeline status, monitor Resend email alerts, and inspect full-dataset enquiry analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {lastSyncedAt && (
            <span className="text-xs text-[#94A3B8] tabular-nums">
              Synced {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshAll()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 min-h-[44px] text-sm font-semibold text-white transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {storageBackend !== 'supabase' && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-100"
        >
          <Inbox className="size-4 shrink-0 mt-0.5 text-[#38BDF8]" aria-hidden="true" />
          <p>
            Running in isolated local development mode. Enquiries shown below use non-production test data and do not read from or write to production Supabase.
          </p>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200"
        >
          <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      )}

      {actionBanner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
            actionBanner.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {actionBanner.type === 'error' ? (
              <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-400" aria-hidden="true" />
            )}
            <p>{actionBanner.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            aria-label="Dismiss notification"
            className="text-current/70 hover:text-current cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <section aria-label="Enquiry pipeline metrics">
        {!kpis ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-100"
          >
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
            <p>
              {analyticsError
                ? `Enquiry KPI metrics are currently unavailable: ${analyticsError}`
                : 'Loading full-dataset enquiry metrics...'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#10141D] p-5 space-y-1.5 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                Total Enquiries
              </p>
              <p className="text-2xl font-bold text-white tabular-nums">{kpis.totalEnquiries}</p>
              <p className="text-xs text-[#94A3B8] tabular-nums">
                {kpis.recent7DaysCount} in last 7 days (prev 7d: {kpis.previous7DaysCount})
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  status: prev.status === 'new' ? 'all' : 'new',
                  page: 1,
                }))
              }
              className="text-left rounded-xl border border-white/10 bg-[#10141D] hover:border-[#2563EB]/60 p-5 space-y-1.5 min-w-0 transition cursor-pointer"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                New Enquiries
              </p>
              <p className="text-2xl font-bold text-[#38BDF8] tabular-nums">{kpis.newCount}</p>
              <p className="text-xs text-[#94A3B8]">
                Awaiting first contact · click to filter
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  status: prev.status === 'qualified' ? 'all' : 'qualified',
                  page: 1,
                }))
              }
              className="text-left rounded-xl border border-white/10 bg-[#10141D] hover:border-emerald-500/50 p-5 space-y-1.5 min-w-0 transition cursor-pointer"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                Qualified Leads
              </p>
              <p className="text-2xl font-bold text-emerald-300 tabular-nums">
                {kpis.qualifiedCount}
              </p>
              <p className="text-xs text-[#94A3B8] tabular-nums">
                {kpis.progressedRatePct}% pipeline progression (Contacted / Qualified stages)
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  notificationStatus:
                    prev.notificationStatus === 'attention' ? 'all' : 'attention',
                  page: 1,
                }))
              }
              className={`text-left rounded-xl border p-5 space-y-1.5 min-w-0 transition cursor-pointer ${
                kpis.failedOrSkippedAlerts > 0
                  ? 'border-amber-500/40 bg-amber-500/10 hover:border-amber-400'
                  : 'border-white/10 bg-[#10141D] hover:border-white/25'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                Alerts Needing Attention
              </p>
              <p
                className={`text-2xl font-bold tabular-nums ${
                  kpis.failedOrSkippedAlerts > 0 ? 'text-amber-300' : 'text-white'
                }`}
              >
                {kpis.failedOrSkippedAlerts}
              </p>
              <p className="text-xs text-[#94A3B8] tabular-nums">
                {kpis.sentAlerts} accepted by Resend · {kpis.pendingAlerts} pending
              </p>
            </button>
          </div>
        )}
      </section>

      {/* Filters & Master-Detail Workspace */}
      <section aria-label="Enquiry management workspace" className="space-y-4">
        {/* Search & Filter Controls */}
        <div className="rounded-xl border border-white/10 bg-[#10141D] p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search
                className="size-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search enquiries"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name, email, brief, or campaign..."
                className="w-full rounded-lg border border-white/15 bg-black/55 pl-9 pr-3 py-2.5 min-h-[44px] text-sm text-white placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by pipeline status"
                value={filters.status}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    status: e.target.value as EnquiryFilterState['status'],
                    page: 1,
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-black/55 px-3 py-2.5 min-h-[44px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Statuses</option>
                {ENQUIRY_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filter by service category"
                value={filters.serviceCategory}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    serviceCategory: e.target.value,
                    page: 1,
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-black/55 px-3 py-2.5 min-h-[44px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Service Categories</option>
                {serviceOptions.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by email alert status"
                value={filters.notificationStatus}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    notificationStatus: e.target.value as EnquiryFilterState['notificationStatus'],
                    page: 1,
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-black/55 px-3 py-2.5 min-h-[44px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Email Alerts</option>
                <option value="attention">Needs Retry (Failed/Skipped)</option>
                <option value="sent">Resend Accepted</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
                <Filter className="size-3.5" aria-hidden="true" />
                Date:
              </span>
              {(
                [
                  ['all', 'All Time'],
                  ['7d', '7 Days'],
                  ['30d', '30 Days'],
                  ['90d', '90 Days'],
                  ['custom', 'Custom'],
                ] as Array<[EnquiryDateRangePreset, string]>
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, datePreset: preset, page: 1 }))
                  }
                  className={`rounded-md border px-2.5 py-1.5 min-h-[36px] text-xs font-medium transition cursor-pointer ${
                    filters.datePreset === preset
                      ? 'border-[#2563EB] bg-[#2563EB]/20 text-white'
                      : 'border-white/10 bg-black/40 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}

              {filters.datePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Start date"
                    value={filters.fromDate}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, fromDate: e.target.value, page: 1 }))
                    }
                    className="rounded-md border border-white/15 bg-black/55 px-2.5 py-1.5 min-h-[36px] text-xs text-white"
                  />
                  <span className="text-xs text-[#94A3B8]">to</span>
                  <input
                    type="date"
                    aria-label="End date"
                    value={filters.toDate}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, toDate: e.target.value, page: 1 }))
                    }
                    className="rounded-md border border-white/15 bg-black/55 px-2.5 py-1.5 min-h-[36px] text-xs text-white"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Sort enquiries"
                value={filters.sort}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    sort: e.target.value as EnquiryFilterState['sort'],
                    page: 1,
                  }))
                }
                className="rounded-md border border-white/15 bg-black/55 px-2.5 py-1.5 min-h-[36px] text-xs text-white focus:border-[#2563EB] focus:outline-none"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-md border border-white/15 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[#CBD5E1] hover:bg-white/10 hover:text-white transition cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Master-Detail Split Layout */}
        <div
          className={`grid grid-cols-1 gap-6 ${
            selectedEnquiry ? 'xl:grid-cols-12' : ''
          }`}
        >
          {/* List / Table Pane */}
          <div className={selectedEnquiry ? 'xl:col-span-7 min-w-0' : 'min-w-0'}>
            <div className="rounded-xl border border-white/10 bg-[#10141D] overflow-hidden">
              {loading && visibleRows.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#94A3B8]">
                  Loading enquiries...
                </div>
              ) : visibleRows.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Inbox className="size-8 mx-auto text-[#64748B]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-white">No enquiries match these filters</p>
                  <p className="text-xs text-[#94A3B8]">
                    {hasActiveFilters
                      ? 'Try clearing or broadening your search or date filters.'
                      : 'Verified enquiries submitted through the website will appear here automatically.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 bg-black/30 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                          <th className="py-3 px-4">Lead</th>
                          <th className="py-3 px-3">Service</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3">Email Alert</th>
                          <th className="py-3 px-4 text-right">Received</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10 text-sm">
                        {visibleRows.map((row) => {
                          const isSelected = selectedId === row.id;
                          const statusMeta = getEnquiryStatusMeta(row.status);
                          const notifMeta = NOTIFICATION_BADGE_MAP[row.notification_status];
                          return (
                            <tr
                              key={row.id}
                              onClick={() => setSelectedId(row.id)}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? 'bg-[#2563EB]/15'
                                  : 'hover:bg-white/[0.04]'
                              }`}
                            >
                              <td className="py-3.5 px-4 max-w-[240px]">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedId(row.id);
                                  }}
                                  className="text-left w-full focus:outline-none"
                                >
                                  <p className="font-semibold text-white truncate">
                                    {row.name}
                                  </p>
                                  <p className="text-xs text-[#94A3B8] truncate">
                                    {row.email}
                                  </p>
                                </button>
                              </td>
                              <td className="py-3.5 px-3 max-w-[210px]">
                                <p className="text-xs text-[#CBD5E1] truncate">
                                  {row.service_category}
                                </p>
                                {row.engagement_pathway && (
                                  <p className="text-[11px] text-[#64748B] truncate">
                                    {row.engagement_pathway}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${notifMeta.className}`}
                                >
                                  {notifMeta.label}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                                <span className="block text-xs text-[#CBD5E1]">
                                  {getRelativeAge(row.created_at)}
                                </span>
                                <span className="block text-[11px] text-[#64748B]">
                                  {new Date(row.created_at).toLocaleDateString()}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List (<768px) */}
                  <div className="md:hidden divide-y divide-white/10">
                    {visibleRows.map((row) => {
                      const isSelected = selectedId === row.id;
                      const statusMeta = getEnquiryStatusMeta(row.status);
                      const notifMeta = NOTIFICATION_BADGE_MAP[row.notification_status];
                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => setSelectedId(row.id)}
                          className={`w-full text-left p-4 space-y-2 transition cursor-pointer ${
                            isSelected ? 'bg-[#2563EB]/15' : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate">{row.name}</p>
                              <p className="text-xs text-[#94A3B8] truncate">{row.email}</p>
                            </div>
                            <span className="text-xs text-[#94A3B8] shrink-0 tabular-nums">
                              {getRelativeAge(row.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-[#38BDF8] truncate">
                            {row.service_category}
                          </p>
                          <p className="text-xs text-[#CBD5E1] line-clamp-2">{row.message}</p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${notifMeta.className}`}
                            >
                              {notifMeta.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Pagination Footer */}
              <div className="border-t border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-black/25 text-xs text-[#94A3B8]">
                <div className="flex items-center gap-3 tabular-nums">
                  <span>
                    {effectiveTotalCount === 0
                      ? '0 results'
                      : `Showing ${(effectivePage - 1) * filters.pageSize + 1}–${Math.min(
                          effectivePage * filters.pageSize,
                          effectiveTotalCount
                        )} of ${effectiveTotalCount}`}
                  </span>
                  <select
                    aria-label="Rows per page"
                    value={filters.pageSize}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        pageSize: Number(e.target.value) || 20,
                        page: 1,
                      }))
                    }
                    className="rounded border border-white/15 bg-black/50 px-2 py-1 min-h-[34px] text-xs text-white"
                  >
                    <option value={10}>10 / page</option>
                    <option value={20}>20 / page</option>
                    <option value={50}>50 / page</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={effectivePage <= 1 || loading}
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="tabular-nums text-white font-medium">
                    Page {effectivePage} / {effectiveTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={effectivePage >= effectiveTotalPages || loading}
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        page: Math.min(effectiveTotalPages, prev.page + 1),
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Inspector Panel (xl+) */}
          {selectedEnquiry && (
            <aside
              aria-label="Selected enquiry detail"
              className="hidden xl:block xl:col-span-5 min-w-0"
            >
              <div className="sticky top-24 rounded-xl border border-white/15 bg-[#10141D] p-5 max-h-[calc(100vh-7.5rem)] overflow-y-auto">
                {renderDetailBody(selectedEnquiry)}
              </div>
            </aside>
          )}
        </div>
      </section>

      {/* Mobile & Tablet Detail Drawer (<1280px) */}
      {selectedEnquiry && (
        <div
          className="fixed inset-0 z-[150] xl:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Enquiry details for ${selectedEnquiry.name}`}
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setSelectedId(null)}
          />
          <div
            ref={mobileDetailRef}
            tabIndex={-1}
            className="relative z-10 w-full max-w-lg h-full bg-[#0D1119] border-l border-white/15 p-5 overflow-y-auto focus:outline-none"
          >
            {renderDetailBody(selectedEnquiry)}
          </div>
        </div>
      )}

      {/* Business Intelligence & Pipeline Analytics */}
      <section aria-label="Enquiry business intelligence" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">
              Pipeline &amp; Intake Intelligence
            </h2>
          </div>
          {kpis && (
            <span className="text-xs text-[#94A3B8] tabular-nums">
              Aggregated across all {kpis.totalEnquiries} saved{' '}
              {kpis.totalEnquiries === 1 ? 'enquiry' : 'enquiries'} (pipeline stages only, not sales revenue)
            </span>
          )}
        </div>

        {!intelligence ? (
          <div
            role="status"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-5 text-sm text-amber-100"
          >
            {analyticsError
              ? `Business intelligence unavailable: ${analyticsError}`
              : 'Loading enquiry analytics...'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 14-Day Enquiry Volume Trend */}
            <div className="rounded-xl border border-white/10 bg-[#10141D] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">Enquiries Over Last 14 Days</h3>
                <span className="text-xs text-[#94A3B8] tabular-nums inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden="true" />
                  UTC Daily Volume
                </span>
              </div>
              <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5 items-end h-32 pt-4 border-b border-white/10 pb-2">
                {intelligence.dailyTrend.map((bucket) => {
                const heightPct =
                  bucket.count === 0 ? 6 : Math.max(14, Math.round((bucket.count / maxDailyCount) * 100));
                return (
                  <div
                    key={bucket.dateKey}
                    className="flex flex-col items-center justify-end h-full group"
                    title={`${bucket.label}: ${bucket.count} enquiries`}
                  >
                    <span className="text-[10px] text-[#94A3B8] mb-1 tabular-nums opacity-80 group-hover:text-white">
                      {bucket.count > 0 ? bucket.count : ''}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t transition-all ${
                        bucket.count > 0
                          ? 'bg-[#2563EB] group-hover:bg-[#38BDF8]'
                          : 'bg-white/10'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8] tabular-nums">
              <span>{intelligence.dailyTrend[0]?.label}</span>
              <span>{intelligence.dailyTrend[intelligence.dailyTrend.length - 1]?.label}</span>
            </div>
          </div>

          {/* Pipeline Status & Email Alert Health */}
          <div className="rounded-xl border border-white/10 bg-[#10141D] p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">Pipeline Stage Distribution</h3>
            <div className="space-y-2.5">
              {intelligence.statusBreakdown.map((item) => (
                <div key={item.status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#CBD5E1] font-medium">{item.label}</span>
                    <span className="text-white font-semibold tabular-nums">
                      {item.count} ({item.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${item.sharePct}%` }}
                      className={`h-full rounded-full ${
                        item.status === 'qualified'
                          ? 'bg-emerald-400'
                          : item.status === 'contacted'
                          ? 'bg-indigo-400'
                          : item.status === 'new'
                          ? 'bg-[#38BDF8]'
                          : 'bg-slate-400'
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {intelligence.notificationBreakdown.map((item) => (
                <div key={item.status} className="rounded-lg border border-white/10 bg-black/30 p-2.5">
                  <span className="block text-[11px] text-[#94A3B8] truncate">{item.label}</span>
                  <span className="mt-0.5 block text-sm font-bold text-white tabular-nums">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Top Service Categories */}
          <div className="rounded-xl border border-white/10 bg-[#10141D] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Demand by Service Category</h3>
            {intelligence.serviceBreakdown.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No service category data recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {intelligence.serviceBreakdown.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#CBD5E1] truncate">{item.label}</span>
                      <span className="text-white font-semibold tabular-nums shrink-0">
                        {item.count} ({item.sharePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        style={{ width: `${item.sharePct}%` }}
                        className="h-full rounded-full bg-[#2563EB]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Attribution & Landing Pages */}
          <div className="rounded-xl border border-white/10 bg-[#10141D] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Attribution &amp; Entry Pages</h3>
              <span className="text-xs text-[#94A3B8] tabular-nums">
                Direct / Consent-Protected: {intelligence.attributionProtectedCount}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <p className="font-semibold uppercase tracking-wider text-[11px] text-[#94A3B8]">
                  Top Landing Pages
                </p>
                {intelligence.topLandingPages.length === 0 ? (
                  <p className="text-[#64748B]">No consented page paths captured yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {intelligence.topLandingPages.map((page) => (
                      <li key={page.label} className="flex items-center justify-between gap-2">
                        <span className="text-[#CBD5E1] truncate">{page.label}</span>
                        <span className="text-white font-semibold tabular-nums shrink-0">
                          {page.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-semibold uppercase tracking-wider text-[11px] text-[#94A3B8]">
                  Campaign Tags (UTM)
                </p>
                {intelligence.topCampaigns.length === 0 ? (
                  <p className="text-[#64748B]">No consented UTM campaigns captured yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {intelligence.topCampaigns.map((camp) => (
                      <li key={camp.label} className="flex items-center justify-between gap-2">
                        <span className="text-[#38BDF8] truncate">{camp.label}</span>
                        <span className="text-white font-semibold tabular-nums shrink-0">
                          {camp.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
        )}
      </section>
    </div>
  );
};
