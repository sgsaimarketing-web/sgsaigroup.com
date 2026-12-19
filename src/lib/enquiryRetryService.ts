import { buildEnquiryNotificationSubject } from '../utils/brandAudit.ts';
import { escapeEmailHtml, sanitizeSingleLineHeader } from '../utils/enquiryValidation.ts';

export const VERIFIED_RESEND_FROM =
  'SGS AI Group — Website Enquiries <enquiries@notify.sgsaigroup.com>';

export const AMBIGUOUS_DELIVERY_PREFIX = 'AMBIGUOUS_DELIVERY:';
export const DEFAULT_RESEND_TIMEOUT_MS = 8000;

export interface ServiceEnquiryRecord {
  id: string;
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
  notification_status?: string;
  notification_attempts?: number;
  notification_last_attempt_at?: string | null;
  notification_error?: string | null;
  notification_message_id?: string | null;
}

export interface AdminVerificationResult {
  ok: boolean;
  httpStatus: 200 | 401 | 403 | 503;
  email: string | null;
  userId: string | null;
  reason?: string;
}

export interface DispatchOutcome {
  ok: boolean;
  httpStatus: number;
  status: 'sent' | 'failed' | 'pending';
  alreadySent?: boolean;
  reconciliationRequired?: boolean;
  sentByProvider?: boolean;
  code?: string;
  messageId?: string;
  error?: string;
}

export function isAmbiguousNotificationError(errorText: string | null | undefined): boolean {
  if (typeof errorText !== 'string') return false;
  return errorText.trim().startsWith(AMBIGUOUS_DELIVERY_PREFIX);
}

export interface NotificationRetryEligibility {
  retryable: boolean;
  reconciliationRequired: boolean;
  reasonKind:
    | 'already_sent'
    | 'has_provider_message_id'
    | 'pending_in_progress'
    | 'ambiguous_pending'
    | 'skipped_eligible'
    | 'definitive_failed'
    | 'historical_ambiguous_failed'
    | 'historical_missing_error'
    | 'historical_unclassified_failed'
    | 'unsupported_status';
  reason: string | null;
}

const DEFINITIVE_RESEND_4XX_RE =
  /^Resend HTTP (?:400|401|402|403|404|405|410|413|415|422)(?:\b|:)/i;
const DEFINITIVE_CONFIG_ERROR_RE =
  /(RESEND_API_KEY|ENQUIRY_NOTIFY_EMAIL|verified sender domain|validation_error|invalid_from_address|missing_required_field)/i;
const AMBIGUOUS_HTTP_STATUS_RE = /\b(?:http\s*)?(?:408|409|425|429|5\d{2})\b/i;
const AMBIGUOUS_TRANSPORT_RE =
  /(timeout|timed out|abort|aborted|network|fetch failed|econn|etimedout|enotfound|ehostunreach|epipe|socket|hang up|tls|ssl|dns|gateway|unavailable|upstream|unreadable|unknown|ambiguous|resend logs|uncertain|reconcil)/i;

/**
 * Conservative retry eligibility classifier.
 * Legacy (pre-Phase 4.1) records stored transport timeouts, 5xx, 429, unreadable bodies,
 * and missing errors under `notification_status = 'failed'`. Any `'failed'` record whose
 * stored error could indicate uncertain provider acceptance is blocked from automatic retries
 * and routed to manual reconciliation in Resend Logs without mutating the record.
 */
export function classifyNotificationRetryEligibility(
  enquiry: Pick<
    ServiceEnquiryRecord,
    'notification_status' | 'notification_error' | 'notification_message_id'
  >
): NotificationRetryEligibility {
  const status = (enquiry.notification_status || 'failed').trim().toLowerCase();
  const messageId =
    typeof enquiry.notification_message_id === 'string'
      ? enquiry.notification_message_id.trim()
      : '';
  const rawError =
    typeof enquiry.notification_error === 'string' ? enquiry.notification_error.trim() : '';

  if (status === 'sent') {
    return {
      retryable: false,
      reconciliationRequired: false,
      reasonKind: 'already_sent',
      reason: 'Resend already accepted this notification.',
    };
  }

  if (messageId) {
    return {
      retryable: false,
      reconciliationRequired: true,
      reasonKind: 'has_provider_message_id',
      reason:
        'A Resend message ID is already recorded on this enquiry. Reconcile in Resend Logs rather than resending.',
    };
  }

  if (status === 'pending') {
    const ambiguous = isAmbiguousNotificationError(rawError);
    return {
      retryable: false,
      reconciliationRequired: ambiguous,
      reasonKind: ambiguous ? 'ambiguous_pending' : 'pending_in_progress',
      reason: ambiguous
        ? 'Previous email delivery status is uncertain or awaiting confirmation in Resend Logs. Automatic retries are blocked to avoid duplicate notifications.'
        : 'An email notification attempt is already pending. Automatic override retries are disabled to protect against duplicates.',
    };
  }

  if (status === 'skipped') {
    if (isAmbiguousNotificationError(rawError)) {
      return {
        retryable: false,
        reconciliationRequired: true,
        reasonKind: 'historical_ambiguous_failed',
        reason:
          'Recorded error indicates an uncertain provider outcome. Check Resend Logs before taking action.',
      };
    }
    return {
      retryable: true,
      reconciliationRequired: false,
      reasonKind: 'skipped_eligible',
      reason: null,
    };
  }

  if (status !== 'failed') {
    return {
      retryable: false,
      reconciliationRequired: true,
      reasonKind: 'unsupported_status',
      reason: 'Only verified non-delivered failed or skipped email notifications may be retried.',
    };
  }

  if (!rawError) {
    return {
      retryable: false,
      reconciliationRequired: true,
      reasonKind: 'historical_missing_error',
      reason:
        'Legacy failed record has no failure diagnostic error stored. Confirm delivery in Resend Logs manually to prevent duplicate alerts.',
    };
  }

  if (
    isAmbiguousNotificationError(rawError) ||
    AMBIGUOUS_HTTP_STATUS_RE.test(rawError) ||
    AMBIGUOUS_TRANSPORT_RE.test(rawError)
  ) {
    return {
      retryable: false,
      reconciliationRequired: true,
      reasonKind: 'historical_ambiguous_failed',
      reason:
        'Stored failure reason indicates a timeout, network error, rate limit, or server 5xx where Resend acceptance is uncertain. Reconcile manually in Resend Logs instead of retrying.',
    };
  }

  if (DEFINITIVE_RESEND_4XX_RE.test(rawError) || DEFINITIVE_CONFIG_ERROR_RE.test(rawError)) {
    return {
      retryable: true,
      reconciliationRequired: false,
      reasonKind: 'definitive_failed',
      reason: null,
    };
  }

  return {
    retryable: false,
    reconciliationRequired: true,
    reasonKind: 'historical_unclassified_failed',
    reason:
      'Historical failed record does not show a definitive Resend client/config rejection. Confirm status in Resend Logs manually to prevent duplicate notifications.',
  };
}

/**
 * Authoritative Supabase CMS admin session & privilege verification.
 * Validates the caller JWT via /auth/v1/user, then executes the server-side
 * SECURITY DEFINER RPC `public.is_cms_admin()` under the caller's own token.
 * Fails closed whenever configuration is incomplete, token is invalid, or RPC != true.
 * Never uses wildcard `ilike` email matching.
 */
export async function verifySupabaseCmsAdminSession(params: {
  authorizationHeader: string | null | undefined;
  supabaseOrigin: string;
  anonKey: string;
  fetchImpl?: typeof fetch;
}): Promise<AdminVerificationResult> {
  const { authorizationHeader, supabaseOrigin, anonKey } = params;
  const doFetch = params.fetchImpl ?? fetch;

  if (!supabaseOrigin || !anonKey) {
    return {
      ok: false,
      httpStatus: 503,
      email: null,
      userId: null,
      reason: 'Supabase authentication configuration is incomplete.',
    };
  }

  const rawAuth = typeof authorizationHeader === 'string' ? authorizationHeader.trim() : '';
  if (!rawAuth.startsWith('Bearer ')) {
    return {
      ok: false,
      httpStatus: 401,
      email: null,
      userId: null,
      reason: 'Unauthorized: Bearer token required.',
    };
  }

  const jwt = rawAuth.slice(7).trim();
  if (!jwt || jwt.length < 16) {
    return {
      ok: false,
      httpStatus: 401,
      email: null,
      userId: null,
      reason: 'Unauthorized: Invalid bearer token.',
    };
  }

  try {
    const userRes = await doFetch(`${supabaseOrigin}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${jwt}`,
      },
    });
    if (!userRes.ok) {
      return {
        ok: false,
        httpStatus: 401,
        email: null,
        userId: null,
        reason: 'Unauthorized: Invalid or expired Supabase session.',
      };
    }

    const userJson = (await userRes.json().catch(() => null)) as {
      id?: string;
      email?: string;
    } | null;
    const userId = typeof userJson?.id === 'string' ? userJson.id.trim() : '';
    const email = typeof userJson?.email === 'string' ? userJson.email.trim().toLowerCase() : '';
    if (!userId || !email) {
      return {
        ok: false,
        httpStatus: 401,
        email: null,
        userId: null,
        reason: 'Unauthorized: User identity missing from Supabase session.',
      };
    }

    const adminRpcRes = await doFetch(`${supabaseOrigin}/rest/v1/rpc/is_cms_admin`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: '{}',
    });

    if (!adminRpcRes.ok) {
      return {
        ok: false,
        httpStatus: 403,
        email: null,
        userId: null,
        reason: 'Forbidden: Unable to confirm CMS administrator role.',
      };
    }

    const isAdminPayload = await adminRpcRes.json().catch(() => false);
    if (isAdminPayload !== true) {
      return {
        ok: false,
        httpStatus: 403,
        email: null,
        userId: null,
        reason: 'Forbidden: Account does not hold CMS administrator permissions.',
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      email,
      userId,
    };
  } catch {
    return {
      ok: false,
      httpStatus: 503,
      email: null,
      userId: null,
      reason: 'Unable to reach Supabase authentication service.',
    };
  }
}

export function buildEnquiryIdempotencyKey(enquiryId: string): string {
  return `enquiry-${enquiryId}`;
}

export async function dispatchEnquiryEmailAndPersistOutcome(params: {
  enquiry: ServiceEnquiryRecord;
  resendKey: string;
  notifyEmail: string;
  supabaseOrigin: string;
  serviceRoleKey: string;
  expectedStatus: 'pending';
  expectedAttempts: number;
  nextAttempts: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  verifiedFrom?: string;
}): Promise<DispatchOutcome> {
  const {
    enquiry,
    resendKey,
    notifyEmail,
    supabaseOrigin,
    serviceRoleKey,
    expectedStatus,
    expectedAttempts,
    nextAttempts,
  } = params;
  const doFetch = params.fetchImpl ?? fetch;
  const timeoutMs =
    typeof params.timeoutMs === 'number' && params.timeoutMs > 0
      ? params.timeoutMs
      : DEFAULT_RESEND_TIMEOUT_MS;
  const fromHeader = params.verifiedFrom || VERIFIED_RESEND_FROM;

  const attemptAt = new Date().toISOString();
  const safeSubject = sanitizeSingleLineHeader(buildEnquiryNotificationSubject(enquiry), 160);
  const safeReplyTo = sanitizeSingleLineHeader(enquiry.email, 254);

  const plainText =
    `SGS AI Group — Verified Website Enquiry\n` +
    `Reference ID: ${enquiry.id}\n\n` +
    `Name: ${enquiry.name}\n` +
    `Email: ${enquiry.email}\n` +
    `WhatsApp/Phone: ${enquiry.phone_or_whatsapp || 'Not provided'}\n` +
    `Engagement Scope: ${enquiry.engagement_pathway || 'Not specified'}\n` +
    `Objective: ${enquiry.service_category}\n` +
    (enquiry.source_page ? `Landing Page: ${enquiry.source_page}\n` : '') +
    (enquiry.utm_source
      ? `Campaign Source: ${enquiry.utm_source}${enquiry.utm_medium ? ` / ${enquiry.utm_medium}` : ''}${enquiry.utm_campaign ? ` (${enquiry.utm_campaign})` : ''}\n`
      : '') +
    `\nProject Brief:\n${enquiry.message}\n`;

  const htmlBody =
    `<div style="font-family:Inter,Arial,sans-serif;color:#101318;line-height:1.5;max-width:640px;">` +
    `<h2 style="margin:0 0 12px;font-size:18px;">New Website Enquiry — SGS AI Group</h2>` +
    `<p style="margin:0 0 16px;font-size:12px;color:#64748B;">Reference ID: <code>${escapeEmailHtml(enquiry.id)}</code></p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">` +
    `<tr><td style="padding:6px 8px;border:1px solid #E2E8F0;font-weight:600;">Name</td><td style="padding:6px 8px;border:1px solid #E2E8F0;">${escapeEmailHtml(enquiry.name)}</td></tr>` +
    `<tr><td style="padding:6px 8px;border:1px solid #E2E8F0;font-weight:600;">Email</td><td style="padding:6px 8px;border:1px solid #E2E8F0;">${escapeEmailHtml(enquiry.email)}</td></tr>` +
    `<tr><td style="padding:6px 8px;border:1px solid #E2E8F0;font-weight:600;">WhatsApp / Phone</td><td style="padding:6px 8px;border:1px solid #E2E8F0;">${escapeEmailHtml(enquiry.phone_or_whatsapp || 'Not provided')}</td></tr>` +
    `<tr><td style="padding:6px 8px;border:1px solid #E2E8F0;font-weight:600;">Engagement Scope</td><td style="padding:6px 8px;border:1px solid #E2E8F0;">${escapeEmailHtml(enquiry.engagement_pathway || 'Not specified')}</td></tr>` +
    `<tr><td style="padding:6px 8px;border:1px solid #E2E8F0;font-weight:600;">Objective</td><td style="padding:6px 8px;border:1px solid #E2E8F0;">${escapeEmailHtml(enquiry.service_category)}</td></tr>` +
    `</table>` +
    `<div style="padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;white-space:pre-wrap;font-size:13px;">${escapeEmailHtml(enquiry.message)}</div>` +
    `</div>`;

  // Stable idempotency key per logical enquiry dispatch — never rotated across uncertain deliveries
  const idempotencyKey = buildEnquiryIdempotencyKey(enquiry.id);

  let outcomeStatus: 'sent' | 'failed' | 'pending' = 'pending';
  let ambiguousOutcome = false;
  let messageId: string | undefined;
  let errorText: string | undefined;

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resendRes = await doFetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        from: fromHeader,
        to: [notifyEmail],
        reply_to: safeReplyTo,
        subject: safeSubject,
        text: plainText,
        html: htmlBody,
      }),
    });

    if (resendRes.ok) {
      const resendData = (await resendRes.json().catch(() => null)) as { id?: string } | null;
      if (resendData && typeof resendData.id === 'string' && resendData.id.trim()) {
        outcomeStatus = 'sent';
        messageId = resendData.id.trim().slice(0, 120);
      } else {
        // Provider returned 2xx without an identifiable message id: treat as ambiguous outcome requiring reconciliation
        outcomeStatus = 'pending';
        ambiguousOutcome = true;
        errorText = `${AMBIGUOUS_DELIVERY_PREFIX} Resend returned HTTP ${resendRes.status} with an unreadable response body. Check Resend Logs before reconciling.`;
      }
    } else if (resendRes.status === 400 || resendRes.status === 401 || resendRes.status === 403 || resendRes.status === 422) {
      const errBody = await resendRes.text().catch(() => '');
      outcomeStatus = 'failed';
      errorText = `Resend HTTP ${resendRes.status}${errBody ? `: ${errBody.slice(0, 320)}` : ''}`.slice(0, 500);
    } else {
      // 408, 409, 425, 429, or 5xx responses leave provider acceptance uncertain
      const errBody = await resendRes.text().catch(() => '');
      outcomeStatus = 'pending';
      ambiguousOutcome = true;
      errorText = `${AMBIGUOUS_DELIVERY_PREFIX} Resend HTTP ${resendRes.status}${errBody ? `: ${errBody.slice(0, 260)}` : ''}. Verify Resend Logs before retrying.`.slice(0, 500);
    }
  } catch (err) {
    const rawMsg =
      err instanceof Error && err.name === 'AbortError'
        ? `Resend request timed out after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : 'Resend network error';
    outcomeStatus = 'pending';
    ambiguousOutcome = true;
    errorText = `${AMBIGUOUS_DELIVERY_PREFIX} ${rawMsg}. Verify Resend Logs before retrying.`.slice(0, 500);
  } finally {
    clearTimeout(timeoutHandle);
  }

  // Persist final outcome strictly conditioned on owning the claimed attempt
  const persistUrl =
    `${supabaseOrigin}/rest/v1/contact_enquiries?id=eq.${encodeURIComponent(enquiry.id)}` +
    `&notification_status=eq.${encodeURIComponent(expectedStatus)}` +
    `&notification_attempts=eq.${encodeURIComponent(String(expectedAttempts))}`;

  let persistenceOk = false;
  let persistenceErrorDetail = '';
  try {
    const patchRes = await doFetch(persistUrl, {
      method: 'PATCH',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        notification_status: outcomeStatus,
        notification_attempts: nextAttempts,
        notification_last_attempt_at: attemptAt,
        notification_sent_at: outcomeStatus === 'sent' ? attemptAt : null,
        notification_message_id: outcomeStatus === 'sent' ? messageId || null : null,
        notification_error:
          outcomeStatus === 'sent' ? null : errorText || 'Email dispatch failed',
      }),
    });

    if (patchRes.ok) {
      const updatedRows = (await patchRes.json().catch(() => [])) as Array<{ id?: string }>;
      if (Array.isArray(updatedRows) && updatedRows.length === 1) {
        persistenceOk = true;
      } else {
        persistenceErrorDetail = 'Database ownership check matched 0 rows when recording notification outcome.';
      }
    } else {
      persistenceErrorDetail = `Database persistence returned HTTP ${patchRes.status}.`;
    }
  } catch (err) {
    persistenceErrorDetail =
      err instanceof Error ? err.message : 'Database persistence network error.';
  }

  if (outcomeStatus === 'sent') {
    if (!persistenceOk) {
      // Never mark Resend-accepted delivery as failed or allow a duplicate retry
      return {
        ok: false,
        httpStatus: 502,
        status: 'pending',
        sentByProvider: true,
        reconciliationRequired: true,
        code: 'PERSISTENCE_AFTER_PROVIDER_ACCEPT',
        messageId,
        error: `Resend accepted the notification email${messageId ? ` (${messageId})` : ''}, but database confirmation failed (${persistenceErrorDetail}). Record stays Pending to prevent duplicate alerts.`,
      };
    }
    return {
      ok: true,
      httpStatus: 200,
      status: 'sent',
      messageId,
    };
  }

  if (ambiguousOutcome) {
    return {
      ok: false,
      httpStatus: 504,
      status: 'pending',
      reconciliationRequired: true,
      code: 'AMBIGUOUS_PROVIDER_OUTCOME',
      error: persistenceOk
        ? errorText
        : `${errorText || 'Uncertain Resend outcome.'} (${persistenceErrorDetail})`,
    };
  }

  return {
    ok: false,
    httpStatus: 502,
    status: persistenceOk ? 'failed' : 'pending',
    reconciliationRequired: !persistenceOk,
    code: persistenceOk ? 'PROVIDER_REJECTED' : 'PERSISTENCE_FAILED',
    error: persistenceOk
      ? errorText
      : `${errorText || 'Email dispatch failed.'} (${persistenceErrorDetail})`,
  };
}

/**
 * Atomically claims and executes manual notification retry for ONLY `failed` or `skipped`
 * enquiries. Rejects `pending` and `sent` notifications cleanly and preserves idempotency.
 */
export async function executeAtomicEnquiryRetry(params: {
  enquiryId: string;
  supabaseOrigin: string;
  serviceRoleKey: string;
  resendKey: string;
  notifyEmail: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  verifiedFrom?: string;
}): Promise<DispatchOutcome> {
  const { enquiryId, supabaseOrigin, serviceRoleKey, resendKey, notifyEmail } = params;
  const doFetch = params.fetchImpl ?? fetch;

  const rowRes = await doFetch(
    `${supabaseOrigin}/rest/v1/contact_enquiries?id=eq.${encodeURIComponent(enquiryId)}&select=*`,
    {
      method: 'GET',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
    }
  );

  if (!rowRes.ok) {
    return {
      ok: false,
      httpStatus: 502,
      status: 'failed',
      error: 'Unable to load enquiry record.',
    };
  }

  const rows = (await rowRes.json().catch(() => [])) as ServiceEnquiryRecord[];
  const enquiry = Array.isArray(rows) ? rows[0] : null;
  if (!enquiry) {
    return {
      ok: false,
      httpStatus: 404,
      status: 'failed',
      error: 'Enquiry not found.',
    };
  }

  const eligibility = classifyNotificationRetryEligibility(enquiry);
  if (eligibility.reasonKind === 'already_sent') {
    return {
      ok: true,
      httpStatus: 200,
      alreadySent: true,
      status: 'sent',
      messageId: enquiry.notification_message_id ?? undefined,
    };
  }

  const currentStatus = (enquiry.notification_status || 'failed').trim().toLowerCase();
  if (!eligibility.retryable) {
    return {
      ok: false,
      httpStatus: 409,
      status: currentStatus === 'pending' ? 'pending' : 'failed',
      reconciliationRequired: eligibility.reconciliationRequired,
      code: eligibility.reconciliationRequired ? 'RECONCILIATION_REQUIRED' : 'RETRY_IN_PROGRESS',
      error:
        eligibility.reason ||
        'Automatic retry is blocked pending manual reconciliation in Resend Logs.',
    };
  }

  const currentAttempts =
    typeof enquiry.notification_attempts === 'number' ? enquiry.notification_attempts : 0;
  const nextAttempts = currentAttempts + 1;
  const claimAt = new Date().toISOString();

  const claimUrl =
    `${supabaseOrigin}/rest/v1/contact_enquiries?id=eq.${encodeURIComponent(enquiry.id)}` +
    `&notification_attempts=eq.${encodeURIComponent(String(currentAttempts))}` +
    `&notification_status=eq.${encodeURIComponent(currentStatus)}`;

  const claimRes = await doFetch(claimUrl, {
    method: 'PATCH',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      notification_status: 'pending',
      notification_attempts: nextAttempts,
      notification_last_attempt_at: claimAt,
    }),
  });

  if (!claimRes.ok) {
    return {
      ok: false,
      httpStatus: 502,
      status: 'failed',
      error: 'Unable to reserve retry lock on enquiry record.',
    };
  }

  const claimedRows = (await claimRes.json().catch(() => [])) as ServiceEnquiryRecord[];
  if (!Array.isArray(claimedRows) || claimedRows.length !== 1) {
    return {
      ok: false,
      httpStatus: 409,
      status: 'pending',
      code: 'RETRY_IN_PROGRESS',
      error: 'Another notification attempt or status change is already in progress.',
    };
  }

  const claimedEnquiry = claimedRows[0];
  return dispatchEnquiryEmailAndPersistOutcome({
    enquiry: claimedEnquiry,
    resendKey,
    notifyEmail,
    supabaseOrigin,
    serviceRoleKey,
    expectedStatus: 'pending',
    expectedAttempts: nextAttempts,
    nextAttempts,
    fetchImpl: doFetch,
    timeoutMs: params.timeoutMs,
    verifiedFrom: params.verifiedFrom,
  });
}
