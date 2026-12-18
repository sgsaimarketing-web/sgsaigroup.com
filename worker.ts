import type { SiteData } from './src/data/contentSerializer.ts';
import {
  DEFAULT_CRAWLER_SITE_DATA,
  applyAdminNoIndexMeta,
  hydrateCrawlerSiteData,
  injectPrerenderedPrivacyHtml,
  injectPrerenderedGrowthHtml,
  injectPrerenderedRootHtml,
  renderLlmsMarkdown,
  renderSitemapXml,
} from './src/utils/crawlerRenderer.ts';
import { getCaseStudySlug, getGrowthPage } from './src/data/growthPages.ts';
import {
  computeSubmissionHash,
  computeSubmissionWindow,
  escapeEmailHtml,
  isLocalDevHostname,
  isUuid,
  sanitizeSingleLineHeader,
  validateEnquiryPayload,
} from './src/utils/enquiryValidation.ts';
import { buildEnquiryNotificationSubject } from './src/utils/brandAudit.ts';

interface AssetsBinding {
  fetch(input: Request | URL | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
  VITE_TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  ENQUIRY_NOTIFY_EMAIL?: string;
  GOOGLE_SITE_VERIFICATION?: string;
  VITE_GOOGLE_SITE_VERIFICATION?: string;
  GA_MEASUREMENT_ID?: string;
  VITE_GA_MEASUREMENT_ID?: string;
  GTM_CONTAINER_ID?: string;
  VITE_GTM_CONTAINER_ID?: string;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface LiveContentResult {
  siteData: SiteData;
  updatedAt: string | null;
  source: 'supabase' | 'default';
}

interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

interface EnquiryRowRecord {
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
  notification_error?: string | null;
}

const SUPABASE_FETCH_TIMEOUT_MS = 2500;
const VERIFIED_RESEND_FROM =
  'SGS AI Group — Website Enquiries <enquiries@notify.sgsaigroup.com>';
let cachedExtractedSupabaseConfig: PublicSupabaseConfig | null | undefined;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "script-src 'self' https://www.googletagmanager.com https://*.googletagmanager.com https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https://*.supabase.co",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com https://www.googletagmanager.com",
    "worker-src 'self' blob:",
    'upgrade-insecure-requests',
  ].join('; '),
};

function getDefaultEdgeCache(): Cache | null {
  try {
    const cfCaches = caches as unknown as { default?: Cache };
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}

function normalizeValidSupabaseOrigin(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      /^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(parsed.hostname)
    ) {
      return parsed.origin;
    }
  } catch {
    return '';
  }
  return '';
}

function isValidSupabaseJwt(rawKey: string | undefined): string {
  if (!rawKey) return '';
  const trimmed = rawKey.trim();
  if (/^eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function fetchTemplateIndexHtml(env: WorkerEnv, origin: string): Promise<string> {
  const res = await env.ASSETS.fetch(new Request(`${origin}/index.html`, { method: 'GET' }));
  if (!res.ok) {
    throw new Error(`Unable to load index.html template from ASSETS (${res.status})`);
  }
  return res.text();
}

async function resolvePublicSupabaseConfig(
  env: WorkerEnv,
  origin: string,
  templateHtml?: string
): Promise<PublicSupabaseConfig | null> {
  const envUrl = normalizeValidSupabaseOrigin(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
  const envKey = isValidSupabaseJwt(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY);
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }

  if (cachedExtractedSupabaseConfig !== undefined) {
    return cachedExtractedSupabaseConfig;
  }

  try {
    const html = templateHtml ?? (await fetchTemplateIndexHtml(env, origin));
    const scriptMatch = html.match(/<script[^>]+src=["'](\/assets\/index-[^"']+\.js)["'][^>]*>/i);
    if (!scriptMatch?.[1]) {
      cachedExtractedSupabaseConfig = null;
      return null;
    }

    const bundleRes = await env.ASSETS.fetch(new Request(`${origin}${scriptMatch[1]}`, { method: 'GET' }));
    if (!bundleRes.ok) {
      cachedExtractedSupabaseConfig = null;
      return null;
    }

    const bundleText = await bundleRes.text();
    const urlMatch = bundleText.match(/https:\/\/[a-z0-9-]+\.supabase\.co/);
    const keyMatch = bundleText.match(/eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}/);

    const extractedUrl = normalizeValidSupabaseOrigin(urlMatch?.[0]);
    const extractedKey = isValidSupabaseJwt(keyMatch?.[0]);

    if (extractedUrl && extractedKey) {
      cachedExtractedSupabaseConfig = { url: extractedUrl, anonKey: extractedKey };
      return cachedExtractedSupabaseConfig;
    }
  } catch {
    // Non-fatal: fall back cleanly to bundled defaults
  }

  cachedExtractedSupabaseConfig = null;
  return null;
}

async function resolveServiceSupabaseOrigin(
  env: WorkerEnv,
  origin: string
): Promise<string> {
  const direct = normalizeValidSupabaseOrigin(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
  if (direct) return direct;
  const publicCfg = await resolvePublicSupabaseConfig(env, origin);
  return publicCfg?.url || '';
}

async function loadLiveSiteContent(
  env: WorkerEnv,
  origin: string,
  templateHtml?: string
): Promise<LiveContentResult> {
  const applyEnvVerification = (siteData: SiteData): SiteData => {
    const envToken = (
      env.GOOGLE_SITE_VERIFICATION ||
      env.VITE_GOOGLE_SITE_VERIFICATION ||
      ''
    ).trim();
    if (
      envToken &&
      /^[a-zA-Z0-9_-]{8,128}$/.test(envToken) &&
      !siteData.seo?.googleSiteVerification
    ) {
      return {
        ...siteData,
        seo: {
          title: siteData.seo?.title || DEFAULT_CRAWLER_SITE_DATA.seo!.title,
          description: siteData.seo?.description || DEFAULT_CRAWLER_SITE_DATA.seo!.description,
          ogImage: siteData.seo?.ogImage || DEFAULT_CRAWLER_SITE_DATA.seo!.ogImage,
          legalName: siteData.seo?.legalName || 'SGS AI Marketing',
          bingSiteVerification: siteData.seo?.bingSiteVerification || '',
          googleSiteVerification: envToken,
        },
      };
    }
    return siteData;
  };

  const config = await resolvePublicSupabaseConfig(env, origin, templateHtml);
  if (!config) {
    return {
      siteData: applyEnvVerification(DEFAULT_CRAWLER_SITE_DATA),
      updatedAt: null,
      source: 'default',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);

  try {
    const endpoint = `${config.url}/rest/v1/site_content?id=eq.live&select=data,updated_at`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        siteData: applyEnvVerification(DEFAULT_CRAWLER_SITE_DATA),
        updatedAt: null,
        source: 'default',
      };
    }

    const rows = (await response.json()) as Array<{ data?: unknown; updated_at?: string | null }>;
    const liveRow = Array.isArray(rows) ? rows[0] : null;
    if (!liveRow?.data) {
      return {
        siteData: applyEnvVerification(DEFAULT_CRAWLER_SITE_DATA),
        updatedAt: null,
        source: 'default',
      };
    }

    return {
      siteData: applyEnvVerification(hydrateCrawlerSiteData(liveRow.data)),
      updatedAt: typeof liveRow.updated_at === 'string' ? liveRow.updated_at : null,
      source: 'supabase',
    };
  } catch {
    return {
      siteData: applyEnvVerification(DEFAULT_CRAWLER_SITE_DATA),
      updatedAt: null,
      source: 'default',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function buildResponse(
  body: string | null,
  status: number,
  contentType: string,
  cacheControl: string,
  method: string,
  noIndex = false
): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set('Content-Type', contentType);
  headers.set('Cache-Control', cacheControl);
  if (noIndex) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  }
  return new Response(method === 'HEAD' ? null : body, { status, headers });
}

function jsonResponse(
  payload: Record<string, unknown>,
  status: number
): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(payload), { status, headers });
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function checkAndIncrementEdgeRateLimit(
  edgeCache: Cache | null,
  origin: string,
  clientIp: string
): Promise<{ limited: boolean; cacheReq?: Request; nextCount: number }> {
  if (!edgeCache) return { limited: false, nextCount: 1 };
  const bucket = Math.floor(Date.now() / (10 * 60 * 1000));
  const ipHash = (await sha256Hex(`rl:${clientIp}:${bucket}`)).slice(0, 24);
  const cacheReq = new Request(`${origin}/__internal/enquiry-rl/${ipHash}`, { method: 'GET' });
  let nextCount = 1;
  try {
    const existing = await edgeCache.match(cacheReq);
    if (existing) {
      const count = parseInt(await existing.text(), 10) || 0;
      if (count >= 5) {
        return { limited: true, cacheReq, nextCount: count };
      }
      nextCount = count + 1;
    }
    await edgeCache.put(
      cacheReq,
      new Response(String(nextCount), {
        headers: { 'Cache-Control': 'max-age=600' },
      })
    );
  } catch {
    // Non-fatal if cache read/write fails
  }
  return { limited: false, cacheReq, nextCount };
}

async function sendEnquiryNotificationAndRecord(params: {
  enquiry: EnquiryRowRecord;
  resendKey: string;
  notifyEmail: string;
  supabaseOrigin: string;
  serviceRoleKey: string;
}): Promise<{ ok: boolean; status: 'sent' | 'failed'; messageId?: string; error?: string }> {
  const { enquiry, resendKey, notifyEmail, supabaseOrigin, serviceRoleKey } = params;
  const attemptAt = new Date().toISOString();
  const nextAttempts = (enquiry.notification_attempts ?? 0) + 1;
  const safeSubject = sanitizeSingleLineHeader(
    buildEnquiryNotificationSubject(enquiry),
    160
  );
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

  let status: 'sent' | 'failed' = 'failed';
  let messageId: string | undefined;
  let errorText: string | undefined;

  const idempotencyKey =
    (enquiry.notification_attempts ?? 0) > 0 &&
    typeof enquiry.notification_error === 'string' &&
    enquiry.notification_error.startsWith('Resend HTTP ')
      ? `enquiry-${enquiry.id}-attempt-${nextAttempts}`
      : `enquiry-${enquiry.id}`;

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        from: VERIFIED_RESEND_FROM,
        to: [notifyEmail],
        reply_to: safeReplyTo,
        subject: safeSubject,
        text: plainText,
        html: htmlBody,
      }),
    });

    if (resendRes.ok) {
      const resendData = (await resendRes.json().catch(() => ({}))) as { id?: string };
      status = 'sent';
      messageId = typeof resendData.id === 'string' ? resendData.id.slice(0, 120) : undefined;
    } else {
      const errBody = await resendRes.text().catch(() => '');
      errorText = `Resend HTTP ${resendRes.status}${errBody ? `: ${errBody.slice(0, 320)}` : ''}`.slice(0, 500);
    }
  } catch (err) {
    errorText = (err instanceof Error ? err.message : 'Resend network error').slice(0, 500);
  }

  try {
    await fetch(
      `${supabaseOrigin}/rest/v1/contact_enquiries?id=eq.${encodeURIComponent(enquiry.id)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          notification_status: status,
          notification_attempts: nextAttempts,
          notification_last_attempt_at: attemptAt,
          notification_sent_at: status === 'sent' ? attemptAt : null,
          notification_message_id: status === 'sent' ? messageId || null : null,
          notification_error: status === 'sent' ? null : errorText || 'Email dispatch failed',
        }),
      }
    );
  } catch {
    // Non-fatal: never throw out of background status patch
  }

  return { ok: status === 'sent', status, messageId, error: errorText };
}

async function handlePostEnquiry(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
  url: URL
): Promise<Response> {
  const origin = url.origin;
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return jsonResponse(
      { success: false, persisted: false, code: 'UNSUPPORTED_MEDIA_TYPE', error: 'JSON request body required.' },
      415
    );
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse(
      { success: false, persisted: false, code: 'BAD_REQUEST', error: 'Unable to read request body.' },
      400
    );
  }

  if (rawText.length > 16384) {
    return jsonResponse(
      { success: false, persisted: false, code: 'PAYLOAD_TOO_LARGE', error: 'Enquiry payload is too large.' },
      413
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return jsonResponse(
      { success: false, persisted: false, code: 'INVALID_JSON', error: 'Malformed JSON body.' },
      400
    );
  }

  const validation = validateEnquiryPayload(parsedBody);
  if (!validation.ok) {
    return jsonResponse(
      {
        success: false,
        persisted: false,
        code: validation.code,
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      },
      400
    );
  }

  const clientIp = (request.headers.get('cf-connecting-ip') || 'unknown').trim();
  const isLocalDev = isLocalDevHostname(url.hostname);
  const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim() || '';

  // Fail closed in non-local deployments if Turnstile secret is missing
  if (!isLocalDev && !turnstileSecret) {
    return jsonResponse(
      {
        success: false,
        persisted: false,
        code: 'SECURITY_UNCONFIGURED',
        error:
          'Security verification is not configured on this environment yet. Send your prepared brief immediately via WhatsApp or direct email below.',
      },
      503
    );
  }

  const edgeCache = getDefaultEdgeCache();
  const rateState = await checkAndIncrementEdgeRateLimit(edgeCache, origin, clientIp);
  if (rateState.limited) {
    return jsonResponse(
      {
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'RATE_LIMITED',
        error: 'Too many submissions received. Please wait a few minutes or contact us directly via WhatsApp.',
      },
      429
    );
  }

  if (turnstileSecret) {
    if (!validation.turnstileToken) {
      return jsonResponse(
        {
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'CHALLENGE_REQUIRED',
          error: 'Please complete the security verification check before submitting.',
        },
        400
      );
    }

    const tokenHash = (await sha256Hex(`ts:${validation.turnstileToken}`)).slice(0, 32);
    const tokenReuseReq = new Request(`${origin}/__internal/ts-used/${tokenHash}`, { method: 'GET' });
    if (edgeCache) {
      try {
        const reused = await edgeCache.match(tokenReuseReq);
        if (reused) {
          return jsonResponse(
            {
              success: false,
              persisted: false,
              resetChallenge: true,
              code: 'CHALLENGE_REUSED',
              error: 'Verification token was already used. Please complete the check again.',
            },
            400
          );
        }
      } catch {
        // ignore cache read error
      }
    }

    try {
      const verifyBody = new URLSearchParams({
        secret: turnstileSecret,
        response: validation.turnstileToken,
        remoteip: clientIp,
        idempotency_key: crypto.randomUUID(),
      });
      const tsRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: verifyBody.toString(),
      });
      const tsJson = (await tsRes.json()) as {
        success?: boolean;
        hostname?: string;
        challenge_ts?: string;
        'error-codes'?: string[];
      };

      if (!tsRes.ok || !tsJson.success) {
        const errCodes = Array.isArray(tsJson['error-codes']) ? tsJson['error-codes'] : [];
        const isTimeoutOrDup = errCodes.includes('timeout-or-duplicate');
        return jsonResponse(
          {
            success: false,
            persisted: false,
            resetChallenge: true,
            code: isTimeoutOrDup ? 'CHALLENGE_EXPIRED' : 'CHALLENGE_FAILED',
            error: isTimeoutOrDup
              ? 'Security verification expired or was already used. Please complete the check again.'
              : 'Security verification failed. Please complete the check again.',
          },
          400
        );
      }

      // Enforce expected hostname matching against request host
      const verifiedHost = (tsJson.hostname || '').trim().toLowerCase();
      const expectedHost = url.hostname.trim().toLowerCase();
      if (!verifiedHost || verifiedHost !== expectedHost) {
        return jsonResponse(
          {
            success: false,
            persisted: false,
            resetChallenge: true,
            code: 'CHALLENGE_HOSTNAME_MISMATCH',
            error: 'Security verification hostname mismatch. Please refresh and retry.',
          },
          400
        );
      }

      // Enforce max 5-minute token age when challenge_ts is provided
      if (tsJson.challenge_ts) {
        const challengeMs = Date.parse(tsJson.challenge_ts);
        if (!Number.isNaN(challengeMs) && Date.now() - challengeMs > 5 * 60 * 1000) {
          return jsonResponse(
            {
              success: false,
              persisted: false,
              resetChallenge: true,
              code: 'CHALLENGE_EXPIRED',
              error: 'Security check expired. Please complete the check again.',
            },
            400
          );
        }
      }

      if (edgeCache) {
        ctx.waitUntil(
          edgeCache.put(
            tokenReuseReq,
            new Response('1', { headers: { 'Cache-Control': 'max-age=300' } })
          )
        );
      }
    } catch {
      return jsonResponse(
        {
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'CHALLENGE_ERROR',
          error: 'Unable to verify security check right now. Please try again or use WhatsApp/email below.',
        },
        503
      );
    }
  }

  const submissionHash = await computeSubmissionHash(validation.record);
  const submissionWindow = computeSubmissionWindow();
  const dedupeReq = new Request(
    `${origin}/__internal/enquiry-dedupe/${submissionHash}/${submissionWindow}`,
    { method: 'GET' }
  );
  if (edgeCache) {
    try {
      const dupMatch = await edgeCache.match(dedupeReq);
      if (dupMatch) {
        return jsonResponse(
          {
            success: false,
            persisted: false,
            resetChallenge: true,
            code: 'DUPLICATE_ENQUIRY',
            error: 'This exact enquiry was already submitted recently.',
          },
          409
        );
      }
    } catch {
      // ignore
    }
  }

  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const supabaseOrigin = await resolveServiceSupabaseOrigin(env, origin);

  if (!supabaseOrigin || !serviceRoleKey) {
    return jsonResponse(
      {
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'PERSISTENCE_UNCONFIGURED',
        error:
          'Online enquiry storage is not yet configured on the server. Send your prepared brief immediately via WhatsApp or direct email below.',
      },
      503
    );
  }

  const resendKey = env.RESEND_API_KEY?.trim() || '';
  const notifyEmail = env.ENQUIRY_NOTIFY_EMAIL?.trim() || '';
  const initialNotificationStatus = resendKey && notifyEmail ? 'pending' : 'skipped';

  try {
    // Rolling 10-minute duplicate check (covers boundary crossings at :00 intervals)
    const tenMinutesAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const rollingCheckRes = await fetch(
      `${supabaseOrigin}/rest/v1/contact_enquiries?submission_hash=eq.${encodeURIComponent(submissionHash)}&created_at=gte.${encodeURIComponent(tenMinutesAgoIso)}&select=id&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (rollingCheckRes.ok) {
      const existingRows = (await rollingCheckRes.json().catch(() => [])) as Array<{ id?: string }>;
      if (Array.isArray(existingRows) && existingRows.length > 0) {
        return jsonResponse(
          {
            success: false,
            persisted: false,
            resetChallenge: true,
            code: 'DUPLICATE_ENQUIRY',
            error: 'This exact enquiry was already submitted recently.',
          },
          409
        );
      }
    }

    const insertRes = await fetch(`${supabaseOrigin}/rest/v1/contact_enquiries`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        ...validation.record,
        submission_hash: submissionHash,
        submission_window: submissionWindow,
        notification_status: initialNotificationStatus,
        notification_attempts: 0,
      }),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      if (insertRes.status === 404 || errText.includes('PGRST205') || errText.includes('42P01')) {
        return jsonResponse(
          {
            success: false,
            persisted: false,
            resetChallenge: true,
            code: 'MIGRATION_REQUIRED',
            error:
              'The enquiry database table migration has not been applied yet. Send your prepared brief directly via WhatsApp or email below.',
          },
          503
        );
      }
      if (insertRes.status === 409 || errText.includes('23505')) {
        return jsonResponse(
          {
            success: false,
            persisted: false,
            resetChallenge: true,
            code: 'DUPLICATE_ENQUIRY',
            error: 'This exact enquiry was already submitted recently.',
          },
          409
        );
      }
      return jsonResponse(
        {
          success: false,
          persisted: false,
          resetChallenge: true,
          code: 'UPSTREAM_ERROR',
          error: 'Unable to store your enquiry right now. Send it directly via WhatsApp or email below.',
        },
        502
      );
    }

    const rows = (await insertRes.json()) as EnquiryRowRecord[];
    const insertedRow = Array.isArray(rows) ? rows[0] : null;
    const insertedId = insertedRow?.id || null;

    if (edgeCache) {
      ctx.waitUntil(
        edgeCache.put(
          dedupeReq,
          new Response('1', {
            headers: { 'Cache-Control': 'max-age=600' },
          })
        )
      );
    }

    if (insertedRow && resendKey && notifyEmail) {
      ctx.waitUntil(
        sendEnquiryNotificationAndRecord({
          enquiry: insertedRow,
          resendKey,
          notifyEmail,
          supabaseOrigin,
          serviceRoleKey,
        })
      );
    }

    return jsonResponse(
      {
        success: true,
        persisted: true,
        enquiryId: insertedId,
        notificationStatus: initialNotificationStatus,
      },
      201
    );
  } catch {
    return jsonResponse(
      {
        success: false,
        persisted: false,
        resetChallenge: true,
        code: 'UPSTREAM_ERROR',
        error: 'Unable to store your enquiry right now. Send it directly via WhatsApp or email below.',
      },
      502
    );
  }
}

async function verifyAdminBearerFromWorker(
  request: Request,
  supabaseOrigin: string,
  serviceRoleKey: string,
  anonKey: string
): Promise<string | null> {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const jwt = authHeader.slice(7).trim();
  if (!jwt) return null;

  try {
    const userRes = await fetch(`${supabaseOrigin}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: anonKey || serviceRoleKey,
        Authorization: `Bearer ${jwt}`,
      },
    });
    if (!userRes.ok) return null;
    const userJson = (await userRes.json()) as { email?: string };
    const email = typeof userJson.email === 'string' ? userJson.email.trim().toLowerCase() : '';
    if (!email) return null;

    const adminRes = await fetch(
      `${supabaseOrigin}/rest/v1/cms_admins?email=ilike.${encodeURIComponent(email)}&select=email`,
      {
        method: 'GET',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (!adminRes.ok) return null;
    const admins = (await adminRes.json()) as Array<{ email?: string }>;
    return Array.isArray(admins) && admins.length > 0 ? email : null;
  } catch {
    return null;
  }
}

async function handleRetryEnquiryNotification(
  request: Request,
  env: WorkerEnv,
  origin: string
): Promise<Response> {
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const supabaseOrigin = await resolveServiceSupabaseOrigin(env, origin);
  const publicCfg = await resolvePublicSupabaseConfig(env, origin);
  const resendKey = env.RESEND_API_KEY?.trim() || '';
  const notifyEmail = env.ENQUIRY_NOTIFY_EMAIL?.trim() || '';

  if (!supabaseOrigin || !serviceRoleKey) {
    return jsonResponse(
      { success: false, error: 'Server Supabase configuration missing.' },
      503
    );
  }

  const adminEmail = await verifyAdminBearerFromWorker(
    request,
    supabaseOrigin,
    serviceRoleKey,
    publicCfg?.anonKey || ''
  );
  if (!adminEmail) {
    return jsonResponse({ success: false, error: 'Unauthorized: CMS admin token required.' }, 401);
  }

  let body: { enquiryId?: unknown } = {};
  try {
    body = (await request.json()) as { enquiryId?: unknown };
  } catch {
    return jsonResponse({ success: false, error: 'Invalid JSON request body.' }, 400);
  }

  if (!isUuid(body.enquiryId)) {
    return jsonResponse({ success: false, error: 'Valid enquiryId UUID required.' }, 400);
  }

  if (!resendKey || !notifyEmail) {
    return jsonResponse(
      { success: false, error: 'RESEND_API_KEY or ENQUIRY_NOTIFY_EMAIL is not configured.' },
      503
    );
  }

  const rowRes = await fetch(
    `${supabaseOrigin}/rest/v1/contact_enquiries?id=eq.${encodeURIComponent(body.enquiryId)}&select=*`,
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
    return jsonResponse({ success: false, error: 'Unable to load enquiry record.' }, 502);
  }

  const rows = (await rowRes.json()) as EnquiryRowRecord[];
  const enquiry = Array.isArray(rows) ? rows[0] : null;
  if (!enquiry) {
    return jsonResponse({ success: false, error: 'Enquiry not found.' }, 404);
  }

  if (enquiry.notification_status === 'sent') {
    return jsonResponse({
      success: true,
      alreadySent: true,
      notification_status: 'sent',
    }, 200);
  }

  const result = await sendEnquiryNotificationAndRecord({
    enquiry,
    resendKey,
    notifyEmail,
    supabaseOrigin,
    serviceRoleKey,
  });

  return jsonResponse(
    {
      success: result.ok,
      notification_status: result.status,
      notification_message_id: result.messageId || null,
      error: result.error || null,
    },
    result.ok ? 200 : 502
  );
}

async function handleAdminDiagnostics(
  request: Request,
  env: WorkerEnv,
  origin: string
): Promise<Response> {
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const supabaseOrigin = await resolveServiceSupabaseOrigin(env, origin);
  const publicCfg = await resolvePublicSupabaseConfig(env, origin);

  if (!supabaseOrigin || !serviceRoleKey || !publicCfg?.anonKey) {
    return jsonResponse(
      { success: false, error: 'Production Supabase server configuration is incomplete.' },
      503
    );
  }

  const adminEmail = await verifyAdminBearerFromWorker(
    request,
    supabaseOrigin,
    serviceRoleKey,
    publicCfg.anonKey
  );
  if (!adminEmail) {
    return jsonResponse({ success: false, error: 'Unauthorized: CMS admin token required.' }, 401);
  }

  let enquiryStoreReachable = false;
  try {
    const tableRes = await fetch(`${supabaseOrigin}/rest/v1/contact_enquiries?select=id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
    });
    enquiryStoreReachable = tableRes.ok;
  } catch {
    enquiryStoreReachable = false;
  }

  const rawGtmId = (env.VITE_GTM_CONTAINER_ID || env.GTM_CONTAINER_ID || '').trim();
  return jsonResponse({
    success: true,
    checkedAt: new Date().toISOString(),
    checks: {
      supabasePublic: Boolean(publicCfg.url && publicCfg.anonKey),
      supabaseServer: Boolean(supabaseOrigin && serviceRoleKey),
      enquiryStore: enquiryStoreReachable,
      turnstile: Boolean(
        (env.VITE_TURNSTILE_SITE_KEY || env.TURNSTILE_SITE_KEY || '').trim() &&
        env.TURNSTILE_SECRET_KEY?.trim()
      ),
      resend: Boolean(env.RESEND_API_KEY?.trim() && env.ENQUIRY_NOTIFY_EMAIL?.trim()),
      gtmEnvironment: /^GTM-[A-Z0-9]{5,12}$/i.test(rawGtmId),
    },
  }, 200);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();

    // Enforce canonical apex host (https://sgsaigroup.com) via permanent 301 redirect
    if (
      url.hostname.toLowerCase() === 'www.sgsaigroup.com' ||
      (url.protocol === 'http:' && url.hostname.toLowerCase() === 'sgsaigroup.com')
    ) {
      const targetUrl = new URL(url.toString());
      targetUrl.protocol = 'https:';
      targetUrl.hostname = 'sgsaigroup.com';
      return Response.redirect(targetUrl.toString(), 301);
    }

    if (pathname === '/api/health') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ success: false, error: 'Method not allowed.' }, 405);
      }
      return jsonResponse(
        {
          status: 'healthy',
          version: '1.3.0',
          timestamp: new Date().toISOString(),
          environment: 'production',
        },
        200
      );
    }

    if (pathname === '/api/public-config') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ success: false, error: 'Method not allowed.' }, 405);
      }
      const pubCfg = await resolvePublicSupabaseConfig(env, url.origin);
      const turnstileSiteKey = (
        env.VITE_TURNSTILE_SITE_KEY ||
        env.TURNSTILE_SITE_KEY ||
        ''
      ).trim();
      const rawGaId = (env.VITE_GA_MEASUREMENT_ID || env.GA_MEASUREMENT_ID || '').trim();
      const gaMeasurementId = /^G-[A-Z0-9]{6,14}$/i.test(rawGaId) ? rawGaId : '';
      const rawGtmId = (env.VITE_GTM_CONTAINER_ID || env.GTM_CONTAINER_ID || '').trim();
      const gtmContainerId = /^GTM-[A-Z0-9]{5,12}$/i.test(rawGtmId) ? rawGtmId : '';
      return jsonResponse(
        {
          success: true,
          supabaseUrl: pubCfg?.url || '',
          supabaseAnonKey: pubCfg?.anonKey || '',
          turnstileSiteKey,
          gaMeasurementId,
          gtmContainerId,
        },
        200
      );
    }

    if (pathname === '/api/enquiry') {
      if (method === 'POST') {
        return handlePostEnquiry(request, env, ctx, url);
      }
      return jsonResponse(
        { success: false, persisted: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed.' },
        405
      );
    }

    if (pathname === '/api/enquiry-retry') {
      if (method === 'POST') {
        return handleRetryEnquiryNotification(request, env, url.origin);
      }
      return jsonResponse(
        { success: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed.' },
        405
      );
    }

    if (pathname === '/api/admin/diagnostics') {
      if (method === 'GET') {
        return handleAdminDiagnostics(request, env, url.origin);
      }
      return jsonResponse(
        { success: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed.' },
        405
      );
    }

    const isPotentialIndexNow =
      /^\/[a-zA-Z0-9_-]{8,128}\.txt$/.test(pathname) &&
      pathname !== '/robots.txt' &&
      pathname !== '/llms.txt';

    if (isPotentialIndexNow && (method === 'GET' || method === 'HEAD')) {
      const { siteData } = await loadLiveSiteContent(env, url.origin);
      const configuredKey = siteData.analytics?.indexNowKey;
      if (configuredKey && pathname === `/${configuredKey}.txt`) {
        return buildResponse(
          configuredKey,
          200,
          'text/plain; charset=utf-8',
          'public, max-age=300',
          method
        );
      }
    }

    const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
    const isGrowthRoute = Boolean(getGrowthPage(pathname) || getCaseStudySlug(pathname));

    const isHandledRoute =
      pathname === '/' ||
      pathname === '/index.html' ||
      pathname === '/privacy' ||
      pathname === '/privacy/' ||
      isGrowthRoute ||
      isAdminRoute ||
      pathname === '/llms.txt' ||
      pathname === '/sitemap.xml';

    if (!isHandledRoute || (method !== 'GET' && method !== 'HEAD')) {
      return env.ASSETS.fetch(request);
    }

    const isCmsAdminUrl =
      isAdminRoute ||
      url.searchParams.has('edit') ||
      url.searchParams.has('editor') ||
      url.searchParams.has('cms');

    const edgeCache = !isCmsAdminUrl ? getDefaultEdgeCache() : null;
    const normalizedPath =
      pathname === '/index.html'
        ? '/'
        : pathname === '/privacy/'
          ? '/privacy'
          : pathname.endsWith('/') && pathname.length > 1
            ? pathname.slice(0, -1)
            : pathname;
    const cacheKeyUrl = new URL(url.origin + normalizedPath);
    const cacheKey = new Request(cacheKeyUrl.toString(), { method: 'GET' });

    if (edgeCache) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        if (method === 'HEAD') {
          return new Response(null, { status: cached.status, headers: cached.headers });
        }
        return cached;
      }
    }

    let response: Response;

    if (pathname === '/' || pathname === '/index.html') {
      const templateHtml = await fetchTemplateIndexHtml(env, url.origin);
      const { siteData } = await loadLiveSiteContent(env, url.origin, templateHtml);
      const prerendered = injectPrerenderedRootHtml(templateHtml, siteData);
      const renderedHtml = isCmsAdminUrl ? applyAdminNoIndexMeta(prerendered) : prerendered;
      response = buildResponse(
        renderedHtml,
        200,
        'text/html; charset=utf-8',
        isCmsAdminUrl ? 'no-store, private' : 'public, max-age=60, stale-while-revalidate=300',
        method,
        isCmsAdminUrl
      );
    } else if (pathname === '/privacy' || pathname === '/privacy/') {
      const templateHtml = await fetchTemplateIndexHtml(env, url.origin);
      const { siteData } = await loadLiveSiteContent(env, url.origin, templateHtml);
      const prerendered = injectPrerenderedPrivacyHtml(templateHtml, siteData);
      const renderedHtml = isCmsAdminUrl ? applyAdminNoIndexMeta(prerendered) : prerendered;
      response = buildResponse(
        renderedHtml,
        200,
        'text/html; charset=utf-8',
        isCmsAdminUrl ? 'no-store, private' : 'public, max-age=60, stale-while-revalidate=300',
        method,
        isCmsAdminUrl
      );
    } else if (isGrowthRoute) {
      const templateHtml = await fetchTemplateIndexHtml(env, url.origin);
      const { siteData } = await loadLiveSiteContent(env, url.origin, templateHtml);
      const caseSlug = getCaseStudySlug(normalizedPath);
      if (caseSlug && !siteData.caseStudies.some((study) => study.id === caseSlug)) {
        response = buildResponse(
          'Not found',
          404,
          'text/plain; charset=utf-8',
          'public, max-age=60',
          method
        );
      } else {
        const renderedHtml = injectPrerenderedGrowthHtml(templateHtml, siteData, normalizedPath);
        response = buildResponse(
          renderedHtml,
          200,
          'text/html; charset=utf-8',
          'public, max-age=60, stale-while-revalidate=300',
          method
        );
      }
    } else if (isAdminRoute) {
      const templateHtml = await fetchTemplateIndexHtml(env, url.origin);
      const renderedHtml = applyAdminNoIndexMeta(templateHtml);
      response = buildResponse(
        renderedHtml,
        200,
        'text/html; charset=utf-8',
        'no-store, private',
        method,
        true
      );
    } else if (pathname === '/llms.txt') {
      const { siteData } = await loadLiveSiteContent(env, url.origin);
      const markdown = renderLlmsMarkdown(siteData);
      response = buildResponse(
        markdown,
        200,
        'text/plain; charset=utf-8',
        'public, max-age=300, stale-while-revalidate=600',
        method
      );
    } else {
      const { updatedAt } = await loadLiveSiteContent(env, url.origin);
      let effectiveLastMod = updatedAt;
      if (!effectiveLastMod) {
        try {
          const assetSitemapRes = await env.ASSETS.fetch(
            new Request(`${url.origin}/sitemap.xml`, { method: 'GET' })
          );
          if (assetSitemapRes.ok) {
            const assetXml = await assetSitemapRes.text();
            const match = assetXml.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/);
            if (match?.[1]) {
              effectiveLastMod = match[1];
            }
          }
        } catch {
          // ignore asset sitemap read error
        }
      }
      const sitemapXml = renderSitemapXml(effectiveLastMod || new Date().toISOString());
      response = buildResponse(
        sitemapXml,
        200,
        'application/xml; charset=utf-8',
        'public, max-age=300, stale-while-revalidate=600',
        method
      );
    }

    if (edgeCache && method === 'GET' && response.ok) {
      ctx.waitUntil(edgeCache.put(cacheKey, response.clone()));
    }

    return response;
  },
};
