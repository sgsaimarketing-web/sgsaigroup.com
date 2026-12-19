import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import worker from '../../worker.ts';
import {
  DRAFT_BASELINE_META_KEY,
  evaluateDraftPersistenceGate,
  parsePersistedDraftBaseline,
  resolveAuthorizedDraftRecovery,
  revisionsMatchExactly,
  serializePersistedDraftBaseline,
} from '../lib/cmsDraftRecovery.ts';
import {
  buildSafeMailtoHref,
  buildSafeWhatsAppHref,
  computeEnquiryBusinessIntelligence,
  computeEnquiryKpis,
  DEFAULT_ENQUIRY_FILTERS,
  fetchSupabaseEnquiriesAnalytics,
  fetchSupabaseEnquiriesPage,
  filterAndPaginateEnquiries,
  formatEnquiryClipboardText,
  getEnquiryRetryEligibility,
  isEnquiryRetryEligible,
  normalizeWhatsAppDigits,
  resolveDateBounds,
  sanitizePostgrestSearchTerm,
  updateSupabaseEnquiryStatus,
  type EnquiryRecord,
} from '../lib/cmsEnquiries.ts';
import {
  AMBIGUOUS_DELIVERY_PREFIX,
  buildEnquiryIdempotencyKey,
  classifyNotificationRetryEligibility,
  dispatchEnquiryEmailAndPersistOutcome,
  executeAtomicEnquiryRetry,
  verifySupabaseCmsAdminSession,
  type ServiceEnquiryRecord,
} from '../lib/enquiryRetryService.ts';
import { isValidPhoneOrWhatsapp } from '../utils/brandAudit.ts';
import { isValidEmailAddress, validateEnquiryPayload } from '../utils/enquiryValidation.ts';
import { isAdminRoutePath, normalizeAppRoute } from '../utils/navigation.ts';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf-8');
}

function makeSampleEnquiry(overrides: Partial<EnquiryRecord> = {}): EnquiryRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    created_at: '2026-12-18T08:30:00.000Z',
    name: 'Aiman Hakim',
    email: 'aiman@example.my',
    phone_or_whatsapp: '+60 11-3944 0907',
    engagement_pathway: 'Brand & AI Growth Sprint',
    service_category: 'AI Business Applications & Workflows',
    message: 'Looking to automate B2B quotation intake and WhatsApp customer updates.',
    source_page: '/services/ai-business-applications-malaysia',
    utm_source: 'linkedin',
    utm_medium: 'paid-social',
    utm_campaign: 'sme-ai-q4',
    utm_term: null,
    utm_content: null,
    status: 'new',
    notification_status: 'sent',
    notification_attempts: 1,
    notification_last_attempt_at: '2026-12-18T08:30:05.000Z',
    notification_sent_at: '2026-12-18T08:30:06.000Z',
    notification_error: null,
    notification_message_id: 'resend_123',
    ...overrides,
  };
}

function createStatefulRetryMock(options: {
  initialRow: ServiceEnquiryRecord | null;
  resendHandler: (
    init: RequestInit | undefined,
    callIndex: number
  ) => Promise<Response> | Response;
  failFinalPatchHttpStatus?: number;
  failFinalPatchEmptyRows?: boolean;
}) {
  let row = options.initialRow ? { ...options.initialRow } : null;
  let resendCalls = 0;
  const resendIdempotencyKeys: string[] = [];
  const requestedUrls: string[] = [];
  let claimMutexLocked = false;

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    requestedUrls.push(url);
    const method = (init?.method || 'GET').toUpperCase();

    if (url.includes('api.resend.com/emails')) {
      resendCalls += 1;
      const headers = (init?.headers || {}) as Record<string, string>;
      if (headers['Idempotency-Key']) {
        resendIdempotencyKeys.push(headers['Idempotency-Key']);
      }
      return options.resendHandler(init, resendCalls);
    }

    if (url.includes('/rest/v1/contact_enquiries')) {
      if (method === 'GET') {
        return new Response(JSON.stringify(row ? [row] : []), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (method === 'PATCH') {
        const parsed = new URL(url);
        const targetId = parsed.searchParams.get('id')?.replace('eq.', '');
        const expectedStatus = parsed.searchParams.get('notification_status')?.replace('eq.', '');
        const expectedAttempts = parsed.searchParams.get('notification_attempts')?.replace('eq.', '');
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        const isClaimPatch = body.notification_status === 'pending' && typeof body.notification_sent_at === 'undefined';

        if (!isClaimPatch && options.failFinalPatchHttpStatus) {
          return new Response('Simulated DB write failure', { status: options.failFinalPatchHttpStatus });
        }
        if (!isClaimPatch && options.failFinalPatchEmptyRows) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (
          !row ||
          row.id !== targetId ||
          (expectedStatus && row.notification_status !== expectedStatus) ||
          (expectedAttempts && String(row.notification_attempts ?? 0) !== expectedAttempts) ||
          (isClaimPatch && claimMutexLocked)
        ) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (isClaimPatch) {
          claimMutexLocked = true;
        } else {
          claimMutexLocked = false;
        }

        row = {
          ...row,
          ...(body as Partial<ServiceEnquiryRecord>),
        };
        return new Response(JSON.stringify([row]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    return new Response('Not Found', { status: 404 });
  };

  return {
    mockFetch,
    getRow: () => (row ? { ...row } : null),
    getResendCalls: () => resendCalls,
    getResendIdempotencyKeys: () => [...resendIdempotencyKeys],
    getRequestedUrls: () => [...requestedUrls],
  };
}

// ============================================================================
// Baseline & Phase 4 Existing Integrity Tests (Updated for Phase 4.1)
// ============================================================================

test('Phase 4: Admin Enquiries routing, RBAC gating, and V1.3 RC1 baseline preservation', () => {
  assert.equal(isAdminRoutePath('/admin/enquiries'), true);
  assert.equal(normalizeAppRoute('/admin/enquiries'), '/admin/enquiries');
  assert.equal(normalizeAppRoute('/admin/enquiries/'), '/admin/enquiries');

  const portalRouterSrc = readProjectFile('src/admin/AdminPortalRouter.tsx');
  assert.match(portalRouterSrc, /ProtectedAdminRoute/);
  assert.match(portalRouterSrc, /currentRoute === '\/admin\/enquiries'/);
  assert.match(portalRouterSrc, /<AdminEnquiriesPage\s*\/>/);

  const adminLayoutSrc = readProjectFile('src/admin/AdminLayout.tsx');
  assert.match(adminLayoutSrc, /id:\s*'enquiries'/);
  assert.match(adminLayoutSrc, /route:\s*'\/admin\/enquiries'/);

  // V1.3 RC1 baseline artifacts & diagnostics must remain intact
  const adminDashboardSrc = readProjectFile('src/admin/AdminDashboard.tsx');
  assert.match(adminDashboardSrc, /Production Configuration/);
  assert.match(adminDashboardSrc, /\/api\/admin\/diagnostics/);

  const wranglerSrc = readProjectFile('wrangler.jsonc');
  assert.match(wranglerSrc, /"keep_vars"\s*:\s*true/);
  assert.match(wranglerSrc, /"\/api\/admin\/diagnostics"/);
  assert.match(wranglerSrc, /"\/api\/enquiry-retry"/);

  const serviceRoleSql = readProjectFile(
    'supabase/migrations/20261219000000_service_role_admin_read.sql'
  );
  assert.match(serviceRoleSql, /GRANT SELECT ON TABLE public\.cms_admins\s+TO service_role/i);

  const rc1Notes = readProjectFile('docs/RC1_RELEASE_NOTES.md');
  assert.match(rc1Notes, /SGS AI Group V1\.3 RC1/i);
  assert.equal(fs.existsSync(path.resolve(ROOT, 'public/assets/aistudio')), false);
});

test('Phase 4 & 4.1: Privacy, non-destructive safeguards, and SQL BI migration validation', () => {
  const cmsEnquiriesSrc = readProjectFile('src/lib/cmsEnquiries.ts');
  const enquiriesPageSrc = readProjectFile('src/admin/AdminEnquiriesPage.tsx');

  // Must NEVER store customer enquiry records in localStorage or sessionStorage
  assert.equal(/localStorage|sessionStorage/.test(cmsEnquiriesSrc), false);
  assert.equal(/localStorage|sessionStorage/.test(enquiriesPageSrc), false);
  // Must NOT silently truncate analytics queries or overstate closed revenue conversion
  assert.equal(/\.limit\s*\(\s*1000\s*\)/.test(cmsEnquiriesSrc), false);
  assert.equal(/Lead & Conversion Intelligence/i.test(enquiriesPageSrc), false);
  assert.match(enquiriesPageSrc, /Pipeline &amp; Intake Intelligence/);

  const indexSql = readProjectFile(
    'supabase/migrations/20261219010000_enquiry_management_indexes.sql'
  );
  assert.match(indexSql, /CREATE INDEX IF NOT EXISTS idx_contact_enquiries_status_created_at/i);
  assert.match(
    indexSql,
    /CREATE INDEX IF NOT EXISTS idx_contact_enquiries_notification_created_at/i
  );
  assert.match(indexSql, /CREATE INDEX IF NOT EXISTS idx_contact_enquiries_service_created_at/i);
  assert.equal(/\bDROP\s+TABLE\b|\bDELETE\s+FROM\b|\bTRUNCATE\b/i.test(indexSql), false);

  const biRpcSql = readProjectFile(
    'supabase/migrations/20261219020000_enquiry_bi_summary_rpc.sql'
  );
  const dollarDelimCount = (biRpcSql.match(/\$\$/g) || []).length;
  assert.equal(dollarDelimCount % 2, 0, 'SQL migration $$ blocks must be balanced');
  assert.match(biRpcSql, /create or replace function public\.get_contact_enquiries_bi_summary\(\)/i);
  assert.match(biRpcSql, /security definer/i);
  assert.match(biRpcSql, /set search_path = public/i);
  assert.match(biRpcSql, /auth\.uid\(\) is null or not public\.is_cms_admin\(\)/i);
  assert.match(biRpcSql, /revoke all on function public\.get_contact_enquiries_bi_summary\(\) from anon/i);
  assert.match(biRpcSql, /grant execute on function public\.get_contact_enquiries_bi_summary\(\) to authenticated/i);
  assert.equal(/\bDROP\s+TABLE\b|\bDELETE\s+FROM\b|\bTRUNCATE\b/i.test(biRpcSql), false);
});

test('Phase 4: Search sanitization, multi-filtering, deterministic sorting tie-breaks, and pagination', () => {
  assert.equal(
    sanitizePostgrestSearchTerm('  aiman,status.eq.(hack)%*\\\nhello  '),
    'aiman status.eq. hack hello'
  );

  const nowMs = Date.parse('2026-12-19T12:00:00.000Z');
  const bounds7d = resolveDateBounds('7d', '', '', nowMs);
  assert.equal(bounds7d.startIso, '2026-12-12T12:00:00.000Z');
  assert.equal(bounds7d.endIso, null);

  const customBounds = resolveDateBounds('custom', '2026-12-01', '2026-12-10', nowMs);
  assert.equal(customBounds.startIso, '2026-12-01T00:00:00.000Z');
  assert.equal(customBounds.endIso, '2026-12-10T23:59:59.999Z');

  const rows: EnquiryRecord[] = [
    makeSampleEnquiry({
      id: 'b-same-ts',
      created_at: '2026-12-18T10:00:00.000Z',
      name: 'Alice Tan',
      status: 'new',
      notification_status: 'sent',
      service_category: 'Brand Strategy & Positioning',
    }),
    makeSampleEnquiry({
      id: 'a-same-ts',
      created_at: '2026-12-18T10:00:00.000Z',
      name: 'Aaron Lim',
      status: 'new',
      notification_status: 'sent',
      service_category: 'Brand Strategy & Positioning',
    }),
    makeSampleEnquiry({
      id: '2',
      created_at: '2026-12-16T10:00:00.000Z',
      name: 'Bala Subramaniam',
      status: 'contacted',
      notification_status: 'failed',
      service_category: 'AI Business Applications & Workflows',
    }),
    makeSampleEnquiry({
      id: '3',
      created_at: '2026-12-10T10:00:00.000Z',
      name: 'Chong Wei',
      status: 'qualified',
      notification_status: 'skipped',
      service_category: 'AI Business Applications & Workflows',
      utm_campaign: 'year-end-growth',
    }),
  ];

  // Tie-break ordering on equal created_at timestamps must be deterministic by id
  const newestOrdered = filterAndPaginateEnquiries(rows, DEFAULT_ENQUIRY_FILTERS, nowMs);
  assert.deepEqual(
    newestOrdered.items.slice(0, 2).map((i) => i.id),
    ['b-same-ts', 'a-same-ts']
  );

  // Attention filter captures failed and skipped only
  const attentionRes = filterAndPaginateEnquiries(
    rows,
    { ...DEFAULT_ENQUIRY_FILTERS, notificationStatus: 'attention' },
    nowMs
  );
  assert.deepEqual(
    attentionRes.items.map((i) => i.id),
    ['2', '3']
  );

  // Pagination & oldest sort + clamped page number
  const paged = filterAndPaginateEnquiries(
    rows,
    { ...DEFAULT_ENQUIRY_FILTERS, sort: 'oldest', pageSize: 2, page: 99 },
    nowMs
  );
  assert.equal(paged.totalCount, 4);
  assert.equal(paged.totalPages, 2);
  assert.equal(paged.safePage, 2);
  assert.deepEqual(
    paged.items.map((i) => i.id),
    ['a-same-ts', 'b-same-ts']
  );
});

test('Phase 4 & 4.1: Strict email, phone/WhatsApp validation, mailto CRLF neutralization, and clipboard summary', () => {
  assert.equal(isValidEmailAddress('aiman@example.my'), true);
  assert.equal(isValidEmailAddress('aa..bb@example.com'), false);
  assert.equal(isValidEmailAddress('.aiman@example.com'), false);
  assert.equal(isValidEmailAddress('aiman@localhost'), false);

  assert.equal(isValidPhoneOrWhatsapp('+60 11-3944 0907'), true);
  assert.equal(isValidPhoneOrWhatsapp('011-3944 0907'), true);
  assert.equal(isValidPhoneOrWhatsapp('00000000'), false);
  assert.equal(isValidPhoneOrWhatsapp('12+3456789'), false);
  assert.equal(isValidPhoneOrWhatsapp('12345abcde'), false);

  assert.equal(normalizeWhatsAppDigits('011-3944 0907'), '601139440907');
  assert.equal(normalizeWhatsAppDigits('+60 12 345 6789'), '60123456789');
  assert.equal(normalizeWhatsAppDigits('0060198887766'), '60198887766');
  assert.equal(normalizeWhatsAppDigits('00000000'), null);
  assert.equal(normalizeWhatsAppDigits('12+3456789'), null);
  assert.equal(normalizeWhatsAppDigits('123'), null);
  assert.equal(normalizeWhatsAppDigits(null), null);

  const rejectedMalformedPhone = validateEnquiryPayload({
    name: 'Aiman',
    email: 'aiman@example.my',
    phoneOrWhatsapp: '00000000',
    service: 'AI Systems',
    message: 'Checking strict phone rejection on submission.',
    turnstileToken: 'test-token',
  });
  assert.equal(rejectedMalformedPhone.ok, false);

  const rejectedMalformedEmail = validateEnquiryPayload({
    name: 'Aiman',
    email: 'aa..bb@example.my',
    phoneOrWhatsapp: '+60 11-3944 0907',
    service: 'AI Systems',
    message: 'Checking strict email rejection on submission.',
    turnstileToken: 'test-token',
  });
  assert.equal(rejectedMalformedEmail.ok, false);

  const waHref = buildSafeWhatsAppHref(
    makeSampleEnquiry({ phone_or_whatsapp: '011-3944 0907', name: 'Aiman\r\nHakim' })
  );
  assert.ok(waHref && waHref.startsWith('https://wa.me/601139440907?text='));
  assert.equal(buildSafeWhatsAppHref(makeSampleEnquiry({ phone_or_whatsapp: '00000000' })), null);

  assert.equal(
    buildSafeMailtoHref(makeSampleEnquiry({ email: 'aa..bb@example.my' })),
    null
  );
  assert.equal(
    buildSafeMailtoHref(makeSampleEnquiry({ email: 'aiman@example.my\r\nBcc:evil@x.com' })),
    null
  );
  const mailHref = buildSafeMailtoHref(
    makeSampleEnquiry({
      email: 'aiman@example.my',
      name: 'Aiman\r\nHakim',
      service_category: 'AI Systems\r\nStrategy',
    })
  );
  assert.ok(mailHref && mailHref.startsWith('mailto:aiman%40example.my?subject='));
  assert.equal(mailHref.includes('%0D'), false);

  const clip = formatEnquiryClipboardText(makeSampleEnquiry());
  assert.match(clip, /Reference ID: 11111111-1111-4111-8111-111111111111/);
});

// ============================================================================
// Phase 4.1 Mandatory Behavioural Regression Suite (All 11 Scenarios)
// ============================================================================

test('Phase 4.1 Scenario 1: Stale local draft restoration protection blocks silent overwrites of newer remote draft or live snapshots', () => {
  // 1a. Dirty local draft older than remote draft -> conflict (no silent overwrite & never exposes OCC hash for adoption)
  const conflictNewerRemoteDraft = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: {
      has_draft: true,
      data: { marker: 'remote-newer' },
      updated_at: '2026-12-19T12:10:00.000Z',
      draft_hash: 'hash-remote-new',
    },
    remoteLiveUpdatedAt: '2026-12-18T00:00:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-stale' },
      baseline: {
        origin: 'remote_draft',
        updatedAt: '2026-12-19T12:00:00.000Z',
        draftHash: 'hash-remote-old',
      },
    },
  });
  assert.equal(conflictNewerRemoteDraft.action, 'conflict');
  assert.equal('remoteDraftHash' in conflictNewerRemoteDraft, false);
  assert.equal(conflictNewerRemoteDraft.conflictRemoteUpdatedAt, '2026-12-19T12:10:00.000Z');

  // 1b. Dirty local draft without baseline metadata -> conflict (both when remote draft exists and when absent)
  const conflictMissingLocalBaseline = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: {
      has_draft: true,
      data: { marker: 'remote' },
      updated_at: '2026-12-19T12:10:00.000Z',
      draft_hash: 'hash-remote',
    },
    remoteLiveUpdatedAt: '2026-12-18T00:00:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-unknown-age' },
      baseline: null,
    },
  });
  assert.equal(conflictMissingLocalBaseline.action, 'conflict');

  // 1c. No remote draft (published/discarded elsewhere after local draft baseline) -> conflict
  const conflictNewerLive = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: { has_draft: false, data: null, updated_at: null, draft_hash: null },
    remoteLiveUpdatedAt: '2026-12-19T12:20:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-pre-publish' },
      baseline: {
        origin: 'remote_live',
        updatedAt: '2026-12-19T12:00:00.000Z',
        draftHash: null,
      },
    },
  });
  assert.equal(conflictNewerLive.action, 'conflict');

  // 1d. Matching local baseline against same remote draft -> safe restore preserving hash & updatedAt
  const safeLocalRestore = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: {
      has_draft: true,
      data: { marker: 'remote-same' },
      updated_at: '2026-12-19T12:00:00.000Z',
      draft_hash: 'hash-same',
    },
    remoteLiveUpdatedAt: '2026-12-18T00:00:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-unsaved-edits' },
      baseline: {
        origin: 'remote_draft',
        updatedAt: '2026-12-19T12:00:00.000Z',
        draftHash: 'hash-same',
      },
    },
  });
  assert.equal(safeLocalRestore.action, 'restore_local_dirty');
  assert.equal(safeLocalRestore.remoteDraftHash, 'hash-same');
  assert.equal(safeLocalRestore.remoteUpdatedAt, '2026-12-19T12:00:00.000Z');
});

test('Phase 4.1 Scenario 2: Missing authoritative draft hashes fail closed across recovery and V1.3 RC1 SQL protections', () => {
  // 2a. Active remote draft missing draft_hash must fail closed rather than allowing blind save
  const missingHashErr = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: {
      has_draft: true,
      data: { marker: 'remote' },
      updated_at: '2026-12-19T12:00:00.000Z',
      draft_hash: '',
    },
    remoteLiveUpdatedAt: null,
    local: {
      hasDirtyLocalDraft: false,
      localData: null,
      baseline: null,
    },
  });
  assert.equal(missingHashErr.action, 'error');

  // 2b. RPC failure in supabase mode must fail closed instead of falling back to un-hashed row reads
  const rpcFailureErr = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: false,
    rpcErrorMessage: 'get_site_content_draft_state failed',
    remoteState: null,
    remoteLiveUpdatedAt: null,
    local: {
      hasDirtyLocalDraft: false,
      localData: null,
      baseline: null,
    },
  });
  assert.equal(rpcFailureErr.action, 'error');
  assert.match(rpcFailureErr.reason, /get_site_content_draft_state/i);

  // 2c. Restored V1.3 RC1 Phase 3 SQL migration enforces expected_draft_hash and 40001 conflict
  const phase3Sql = readProjectFile(
    'supabase/migrations/20261217070000_phase3_draft_concurrency_and_hardening.sql'
  );
  assert.match(phase3Sql, /expected_draft_hash/);
  assert.match(phase3Sql, /expected_draft_updated_at/);
  assert.match(phase3Sql, /errcode = '40001'/);
});

test('Phase 4.1 Scenario 3: Anonymous and non-admin authorization fails closed via RPC is_cms_admin (zero ilike wildcard matching)', async () => {
  const calledUrls: string[] = [];
  const fakeEnv = {
    SUPABASE_URL: 'https://demo.supabase.co',
    VITE_SUPABASE_URL: 'https://demo.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.signature12345',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret-123',
    RESEND_API_KEY: 're_test_123',
    ENQUIRY_NOTIFY_EMAIL: 'ops@sgsaigroup.com',
    ASSETS: { fetch: async () => new Response('ok', { status: 200 }) },
  };
  const fakeCtx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as Parameters<typeof worker.fetch>[2];

  const originalFetch = globalThis.fetch;
  let userMode: 'invalid' | 'non_admin' | 'wildcard_non_admin' | 'rpc_error' | 'admin' = 'invalid';

  globalThis.fetch = (async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calledUrls.push(url);

    // Explicitly assert NO query ever touches cms_admins?email=ilike
    if (url.includes('ilike')) {
      throw new Error(`Forbidden wildcard ilike lookup detected: ${url}`);
    }

    if (url.endsWith('/auth/v1/user')) {
      if (userMode === 'invalid') {
        return new Response(JSON.stringify({ message: 'invalid token' }), { status: 401 });
      }
      const email = userMode === 'wildcard_non_admin' ? 'a%b@evil.com' : 'visitor@example.com';
      return new Response(JSON.stringify({ id: 'user-1', email }), { status: 200 });
    }

    if (url.endsWith('/rest/v1/rpc/is_cms_admin')) {
      const auth = (init?.headers as Record<string, string>)?.Authorization || '';
      assert.ok(auth.startsWith('Bearer '), 'is_cms_admin must run under caller Bearer JWT');
      if (userMode === 'rpc_error') {
        return new Response('rpc error', { status: 500 });
      }
      return new Response(JSON.stringify(userMode === 'admin'), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;

  try {
    // 3a. Missing Authorization header -> Worker rejects with 401
    const unauthRes = await worker.fetch(
      new Request('https://sgsaigroup.com/api/enquiry-retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enquiryId: '11111111-1111-4111-8111-111111111111' }),
      }),
      fakeEnv,
      fakeCtx
    );
    assert.equal(unauthRes.status, 401);

    // 3b. Expired / invalid JWT -> Worker rejects diagnostics and retry with 401
    userMode = 'invalid';
    const invalidDiagRes = await worker.fetch(
      new Request('https://sgsaigroup.com/api/admin/diagnostics', {
        method: 'GET',
        headers: { Authorization: 'Bearer expired.jwt.token.value' },
      }),
      fakeEnv,
      fakeCtx
    );
    assert.equal(invalidDiagRes.status, 401);

    // 3c. Authenticated non-admin user (including wildcard '%' email) -> 403 fail closed
    userMode = 'wildcard_non_admin';
    const nonAdminRetryRes = await worker.fetch(
      new Request('https://sgsaigroup.com/api/enquiry-retry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.nonadmin.jwt.token',
        },
        body: JSON.stringify({ enquiryId: '11111111-1111-4111-8111-111111111111' }),
      }),
      fakeEnv,
      fakeCtx
    );
    assert.equal(nonAdminRetryRes.status, 403);

    // 3d. RPC failure fails closed with 403
    userMode = 'rpc_error';
    const rpcErrAuth = await verifySupabaseCmsAdminSession({
      authorizationHeader: 'Bearer valid.jwt.token.123456',
      supabaseOrigin: 'https://demo.supabase.co',
      anonKey: 'anon-key-123',
      fetchImpl: globalThis.fetch,
    });
    assert.equal(rpcErrAuth.ok, false);
    assert.equal(rpcErrAuth.httpStatus, 403);

    // 3e. Confirm zero wildcard ilike queries anywhere in calledUrls
    assert.equal(calledUrls.some((u) => u.includes('ilike')), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Phase 4.1 Scenario 4: Concurrent email retry attempts trigger only one Resend send', async () => {
  const enquiryId = '22222222-2222-4222-8222-222222222222';
  const mock = createStatefulRetryMock({
    initialRow: {
      id: enquiryId,
      name: 'Farid',
      email: 'farid@example.my',
      phone_or_whatsapp: '+60123456789',
      engagement_pathway: 'Brand Growth',
      service_category: 'Digital Marketing',
      message: 'Need Q1 campaign planning.',
      source_page: '/',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      notification_status: 'failed',
      notification_attempts: 1,
      notification_last_attempt_at: '2026-12-19T10:00:00.000Z',
      notification_error: 'Resend HTTP 422',
      notification_message_id: null,
    },
    resendHandler: async () => {
      await new Promise((r) => setTimeout(r, 25));
      return new Response(JSON.stringify({ id: 'resend_single_winner' }), { status: 200 });
    },
  });

  const [first, second] = await Promise.all([
    executeAtomicEnquiryRetry({
      enquiryId,
      supabaseOrigin: 'https://demo.supabase.co',
      serviceRoleKey: 'srv',
      resendKey: 're_key',
      notifyEmail: 'ops@sgsaigroup.com',
      fetchImpl: mock.mockFetch,
    }),
    executeAtomicEnquiryRetry({
      enquiryId,
      supabaseOrigin: 'https://demo.supabase.co',
      serviceRoleKey: 'srv',
      resendKey: 're_key',
      notifyEmail: 'ops@sgsaigroup.com',
      fetchImpl: mock.mockFetch,
    }),
  ]);

  assert.equal(mock.getResendCalls(), 1, 'Resend must only be called once across concurrent retries');
  assert.deepEqual(mock.getResendIdempotencyKeys(), [`enquiry-${enquiryId}`]);
  const outcomes = [first, second].sort((a, b) => a.httpStatus - b.httpStatus);
  assert.equal(outcomes[0].ok, true);
  assert.equal(outcomes[0].httpStatus, 200);
  assert.equal(outcomes[0].messageId, 'resend_single_winner');
  assert.equal(outcomes[1].ok, false);
  assert.equal(outcomes[1].httpStatus, 409);
  assert.equal(outcomes[1].code, 'RETRY_IN_PROGRESS');
  assert.equal(mock.getRow()?.notification_status, 'sent');
  assert.equal(mock.getRow()?.notification_attempts, 2);
});

test('Phase 4.1 Scenario 5: Uncertain pending notifications (even older than 2 minutes) block automatic retries', async () => {
  const enquiryId = '33333333-3333-4333-8333-333333333333';

  // Pending and sent notifications must NEVER be retry-eligible (even with an old attempt timestamp on the row)
  assert.equal(
    isEnquiryRetryEligible(
      makeSampleEnquiry({
        notification_status: 'pending',
        notification_last_attempt_at: '2026-12-19T08:00:00.000Z',
      })
    ),
    false
  );
  assert.equal(
    isEnquiryRetryEligible({
      notification_status: 'sent',
      notification_error: null,
      notification_message_id: 'resend_123',
    }),
    false
  );
  assert.equal(
    isEnquiryRetryEligible({
      notification_status: 'failed',
      notification_error: 'Resend HTTP 422: Domain verification pending',
      notification_message_id: null,
    }),
    true
  );
  assert.equal(
    isEnquiryRetryEligible({
      notification_status: 'failed',
      notification_error: null,
      notification_message_id: null,
    }),
    false
  );
  assert.equal(
    isEnquiryRetryEligible({
      notification_status: 'skipped',
      notification_error: null,
      notification_message_id: null,
    }),
    true
  );

  // Worker /api/enquiry-retry invocation against an old ambiguous pending row
  const mock = createStatefulRetryMock({
    initialRow: {
      id: enquiryId,
      name: 'Nadia',
      email: 'nadia@example.my',
      phone_or_whatsapp: null,
      engagement_pathway: null,
      service_category: 'AI Systems',
      message: 'Checking pending lock.',
      source_page: '/',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      notification_status: 'pending',
      notification_attempts: 1,
      notification_last_attempt_at: '2026-12-19T06:00:00.000Z',
      notification_error: `${AMBIGUOUS_DELIVERY_PREFIX} Resend timed out.`,
      notification_message_id: null,
    },
    resendHandler: () => new Response(JSON.stringify({ id: 'should_never_send' }), { status: 200 }),
  });

  const fakeEnv = {
    SUPABASE_URL: 'https://demo.supabase.co',
    VITE_SUPABASE_URL: 'https://demo.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.signature12345',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret-123',
    RESEND_API_KEY: 're_test_123',
    ENQUIRY_NOTIFY_EMAIL: 'ops@sgsaigroup.com',
    ASSETS: { fetch: async () => new Response('ok', { status: 200 }) },
  };
  const fakeCtx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as Parameters<typeof worker.fetch>[2];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'admin-1', email: 'admin@sgsaigroup.com' }), { status: 200 });
    }
    if (url.endsWith('/rest/v1/rpc/is_cms_admin')) {
      return new Response('true', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return mock.mockFetch(input, init);
  }) as typeof fetch;

  try {
    const workerRes = await worker.fetch(
      new Request('https://sgsaigroup.com/api/enquiry-retry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.admin.jwt.token',
        },
        body: JSON.stringify({ enquiryId }),
      }),
      fakeEnv,
      fakeCtx
    );
    const body = (await workerRes.json()) as {
      success: boolean;
      code?: string;
      reconciliationRequired?: boolean;
    };
    assert.equal(workerRes.status, 409);
    assert.equal(body.success, false);
    assert.equal(body.code, 'RECONCILIATION_REQUIRED');
    assert.equal(body.reconciliationRequired, true);
    assert.equal(mock.getResendCalls(), 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Phase 4.1 Scenario 6: Resend success followed by DB persistence failure surfaces error cleanly without marking failed', async () => {
  const enquiryId = '44444444-4444-4444-8444-444444444444';
  const mock = createStatefulRetryMock({
    initialRow: {
      id: enquiryId,
      name: 'Siti',
      email: 'siti@example.my',
      phone_or_whatsapp: '+60172708575',
      engagement_pathway: null,
      service_category: 'Brand Strategy',
      message: 'Persistence failure after Resend accept.',
      source_page: '/',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      notification_status: 'failed',
      notification_attempts: 1,
      notification_last_attempt_at: null,
      notification_error: 'Resend HTTP 422',
      notification_message_id: null,
    },
    resendHandler: () => new Response(JSON.stringify({ id: 're_accepted_555' }), { status: 200 }),
    failFinalPatchHttpStatus: 500,
  });

  const outcome = await executeAtomicEnquiryRetry({
    enquiryId,
    supabaseOrigin: 'https://demo.supabase.co',
    serviceRoleKey: 'srv',
    resendKey: 're_key',
    notifyEmail: 'ops@sgsaigroup.com',
    fetchImpl: mock.mockFetch,
  });

  assert.equal(mock.getResendCalls(), 1);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.httpStatus, 502);
  assert.equal(outcome.sentByProvider, true);
  assert.equal(outcome.reconciliationRequired, true);
  assert.equal(outcome.code, 'PERSISTENCE_AFTER_PROVIDER_ACCEPT');
  assert.equal(outcome.status, 'pending');
  assert.equal(outcome.messageId, 're_accepted_555');
  assert.equal(mock.getRow()?.notification_status, 'pending');
});

test('Phase 4.1 Scenario 7: Network timeouts & 5xx ambiguous Resend outcomes preserve pending reconciliation state and reuse stable Idempotency-Key', async () => {
  const enquiryId = '55555555-5555-4555-8555-555555555555';
  assert.equal(buildEnquiryIdempotencyKey(enquiryId), `enquiry-${enquiryId}`);

  // 7a. Initial submission encounters AbortError timeout
  const timeoutMock = createStatefulRetryMock({
    initialRow: {
      id: enquiryId,
      name: 'Kenji',
      email: 'kenji@example.my',
      phone_or_whatsapp: null,
      engagement_pathway: null,
      service_category: 'AI Systems',
      message: 'Simulating timeout.',
      source_page: '/',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      notification_status: 'pending',
      notification_attempts: 0,
      notification_last_attempt_at: null,
      notification_error: null,
      notification_message_id: null,
    },
    resendHandler: () => {
      const err = new Error('The operation was aborted.');
      err.name = 'AbortError';
      return Promise.reject(err);
    },
  });

  const timeoutOutcome = await dispatchEnquiryEmailAndPersistOutcome({
    enquiry: timeoutMock.getRow()!,
    resendKey: 're_key',
    notifyEmail: 'ops@sgsaigroup.com',
    supabaseOrigin: 'https://demo.supabase.co',
    serviceRoleKey: 'srv',
    expectedStatus: 'pending',
    expectedAttempts: 0,
    nextAttempts: 1,
    fetchImpl: timeoutMock.mockFetch,
    timeoutMs: 25,
  });

  assert.equal(timeoutOutcome.ok, false);
  assert.equal(timeoutOutcome.httpStatus, 504);
  assert.equal(timeoutOutcome.status, 'pending');
  assert.equal(timeoutOutcome.reconciliationRequired, true);
  assert.equal(timeoutOutcome.code, 'AMBIGUOUS_PROVIDER_OUTCOME');
  assert.equal(timeoutMock.getRow()?.notification_status, 'pending');
  assert.ok(timeoutMock.getRow()?.notification_error?.startsWith(AMBIGUOUS_DELIVERY_PREFIX));
  assert.deepEqual(timeoutMock.getResendIdempotencyKeys(), [`enquiry-${enquiryId}`]);

  // Subsequent retry on that ambiguous pending record must be blocked cleanly (zero new keys minted)
  const blockedRetry = await executeAtomicEnquiryRetry({
    enquiryId,
    supabaseOrigin: 'https://demo.supabase.co',
    serviceRoleKey: 'srv',
    resendKey: 're_key',
    notifyEmail: 'ops@sgsaigroup.com',
    fetchImpl: timeoutMock.mockFetch,
  });
  assert.equal(blockedRetry.ok, false);
  assert.equal(blockedRetry.httpStatus, 409);
  assert.equal(blockedRetry.code, 'RECONCILIATION_REQUIRED');
  assert.equal(timeoutMock.getResendCalls(), 1);
});

test('Phase 4.1 Scenario 8: Zero-row Supabase status updates are rejected rather than falsely reported as saved', async () => {
  const zeroRowClient = {
    from: () => ({
      update: () => ({
        eq: () => ({
          select: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof updateSupabaseEnquiryStatus>[2] extends { client?: infer C } ? C : never;

  const zeroResult = await updateSupabaseEnquiryStatus(
    '66666666-6666-4666-8666-666666666666',
    'qualified',
    { client: zeroRowClient }
  );
  assert.equal(zeroResult.ok, false);
  assert.match(zeroResult.error || '', /0 rows updated/i);

  const oneRowClient = {
    from: () => ({
      update: () => ({
        eq: () => ({
          select: async () => ({
            data: [{ id: '66666666-6666-4666-8666-666666666666', status: 'qualified' }],
            error: null,
          }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof updateSupabaseEnquiryStatus>[2] extends { client?: infer C } ? C : never;

  const okResult = await updateSupabaseEnquiryStatus(
    '66666666-6666-4666-8666-666666666666',
    'qualified',
    { client: oneRowClient }
  );
  assert.equal(okResult.ok, true);
  assert.equal(okResult.updatedStatus, 'qualified');
});

test('Phase 4.1 Scenario 9: Business Intelligence handles > 1,000 enquiries accurately via RPC and paginated full-scan fallback', async () => {
  const nowMs = Date.parse('2026-12-19T12:00:00.000Z');

  // 9a. Server-side RPC returns summary across 1,450 enquiries
  const rpcClient = {
    rpc: async (fnName: string) => {
      assert.equal(fnName, 'get_contact_enquiries_bi_summary');
      return {
        data: {
          total_enquiries: 1450,
          new_count: 850,
          contacted_count: 350,
          qualified_count: 150,
          archived_count: 100,
          active_pipeline_count: 1350,
          progressed_rate_pct: 34,
          failed_or_skipped_alerts: 12,
          pending_alerts: 3,
          sent_alerts: 1435,
          recent_7_days_count: 210,
          previous_7_days_count: 190,
          attribution_protected_count: 420,
          daily_trend: [{ dateKey: '2026-12-19', label: 'Dec 19', count: 31 }],
          service_breakdown: [{ label: 'AI Systems', count: 725, sharePct: 50 }],
          top_landing_pages: [{ label: '/', count: 900, sharePct: 62 }],
          top_campaigns: [{ label: 'google / cpc / sme', count: 400, sharePct: 28 }],
          service_categories: ['AI Systems', 'Brand Strategy'],
        },
        error: null,
      };
    },
  } as unknown as Parameters<typeof fetchSupabaseEnquiriesAnalytics>[0] extends { client?: infer C } ? C : never;

  const rpcRes = await fetchSupabaseEnquiriesAnalytics({ client: rpcClient, nowMs });
  assert.equal(rpcRes.error, null);
  assert.equal(rpcRes.summary?.sourceMode, 'rpc');
  assert.equal(rpcRes.summary?.kpis.totalEnquiries, 1450);
  assert.equal(rpcRes.summary?.kpis.qualifiedCount, 150);

  // 9b. When RPC returns PGRST202 (pre-migration), paginated scan reads ALL 1,350 rows across 2 batches
  const syntheticRows = Array.from({ length: 1350 }, (_, idx) => ({
    id: `row-${String(idx).padStart(4, '0')}`,
    created_at: '2026-12-18T12:00:00.000Z',
    status: (idx % 2 === 0 ? 'qualified' : 'new') as EnquiryRecord['status'],
    notification_status: 'sent' as EnquiryRecord['notification_status'],
    service_category: idx % 3 === 0 ? 'AI Systems' : 'Brand Strategy',
    source_page: '/services/ai-business-applications-malaysia',
    utm_source: 'linkedin',
    utm_medium: 'paid-social',
    utm_campaign: 'q4',
  }));

  const fallbackClient = {
    rpc: async () => ({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find function public.get_contact_enquiries_bi_summary' },
    }),
    from: () => ({
      select: () => ({
        order: () => ({
          order: () => ({
            range: async (from: number, to: number) => ({
              data: syntheticRows.slice(from, to + 1),
              error: null,
            }),
          }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof fetchSupabaseEnquiriesAnalytics>[0] extends { client?: infer C } ? C : never;

  const paginatedRes = await fetchSupabaseEnquiriesAnalytics({
    client: fallbackClient,
    pageSize: 1000,
    nowMs,
  });
  assert.equal(paginatedRes.error, null);
  assert.equal(paginatedRes.summary?.sourceMode, 'paginated');
  assert.equal(paginatedRes.summary?.kpis.totalEnquiries, 1350);
  assert.equal(paginatedRes.summary?.kpis.qualifiedCount, 675);

  // 9c. Real DB error returns explicit error & null summary (no misleading zeroed analytics)
  const errorClient = {
    rpc: async () => ({
      data: null,
      error: { code: '42501', message: 'Permission denied' },
    }),
  } as unknown as Parameters<typeof fetchSupabaseEnquiriesAnalytics>[0] extends { client?: infer C } ? C : never;

  const failedRes = await fetchSupabaseEnquiriesAnalytics({ client: errorClient, nowMs });
  assert.equal(failedRes.summary, null);
  assert.match(failedRes.error || '', /Permission denied/i);
});

test('Phase 4.1 Scenario 10: Out-of-order async search queries cancel stale requests and never overwrite newer results', async () => {
  let orderCalls = 0;
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const slowFirstClient = {
    from: () => ({
      select: () => ({
        order: () => {
          orderCalls += 1;
          return {
            order: () => {
              orderCalls += 1;
              return {
                or: () => ({
                  range: () => ({
                    abortSignal: async (sig: AbortSignal) => {
                      await new Promise((r) => setTimeout(r, 40));
                      if (sig.aborted) {
                        return { data: null, count: 0, error: { message: 'Aborted' } };
                      }
                      return {
                        data: [makeSampleEnquiry({ id: 'slow-ai', name: 'Slow AI Match' })],
                        count: 1,
                        error: null,
                      };
                    },
                  }),
                }),
              };
            },
          };
        },
      }),
    }),
  } as unknown as Parameters<typeof fetchSupabaseEnquiriesPage>[2] extends { client?: infer C } ? C : never;

  const fastSecondClient = {
    from: () => ({
      select: () => ({
        order: () => ({
          order: () => ({
            or: () => ({
              range: () => ({
                abortSignal: async () => {
                  await new Promise((r) => setTimeout(r, 5));
                  return {
                    data: [makeSampleEnquiry({ id: 'fast-logistics', name: 'Logistics Lead' })],
                    count: 1,
                    error: null,
                  };
                },
              }),
            }),
          }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof fetchSupabaseEnquiriesPage>[2] extends { client?: infer C } ? C : never;

  const p1 = fetchSupabaseEnquiriesPage(
    { ...DEFAULT_ENQUIRY_FILTERS, search: 'ai' },
    Date.now(),
    { signal: controller1.signal, client: slowFirstClient }
  );
  controller1.abort(); // New search arrives immediately and cancels the earlier slow query
  const p2 = fetchSupabaseEnquiriesPage(
    { ...DEFAULT_ENQUIRY_FILTERS, search: 'logistics' },
    Date.now(),
    { signal: controller2.signal, client: fastSecondClient }
  );

  const [res1, res2] = await Promise.all([p1, p2]);
  assert.equal(res1.aborted, true, 'Cancelled older search response must be marked aborted');
  assert.equal(res1.items.length, 0);
  assert.equal(res2.error, null);
  assert.equal(res2.items[0]?.id, 'fast-logistics');
  assert.equal(orderCalls, 2, 'Page query must enforce both created_at and tie-break id ordering');
});

test('Phase 4.1 Scenario 11: Production HTTP isolation rejects dev fixtures & local mutations (403) and dev enforces draft OCC', () => {
  const gitignoreSrc = readProjectFile('.gitignore');
  assert.match(gitignoreSrc, /data\/dev-enquiries\.json/);

  // 11a. Subprocess Express HTTP check with NODE_ENV=production
  const prodScript = `
    import http from 'node:http';
    import assert from 'node:assert/strict';
    process.env.NODE_ENV = 'production';
    process.env.SGS_NO_AUTO_LISTEN = '1';
    process.env.CMS_PASSCODE = 'test-passcode-123';
    const { app } = await import('./server.ts');
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const base = 'http://127.0.0.1:' + port;
    try {
      const loginRes = await fetch(base + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'test-passcode-123' }),
      });
      const loginJson = await loginRes.json();
      assert.equal(loginRes.status, 200);
      const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + loginJson.token };

      for (const [method, urlPath, body] of [
        ['GET', '/api/admin/dev-enquiries', undefined],
        ['PATCH', '/api/admin/dev-enquiries/11111111-1111-4111-8111-111111111111/status', { status: 'qualified' }],
        ['POST', '/api/admin/dev-enquiries/11111111-1111-4111-8111-111111111111/retry-dev', {}],
        ['GET', '/api/draft', undefined],
        ['POST', '/api/draft', { data: { hero: {}, caseStudies: [] } }],
        ['DELETE', '/api/draft', { expectedUpdatedAt: 'x', expectedDraftHash: 'y' }],
        ['POST', '/api/content', { data: { hero: {}, caseStudies: [] } }],
        ['POST', '/api/save-content', { data: { hero: {}, caseStudies: [] } }],
        ['GET', '/api/media-library', undefined],
        ['POST', '/api/media-library', { storagePath: '/x.png' }],
        ['POST', '/api/upload-media', { dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }],
        ['POST', '/api/auth/setup', { passcode: '123456' }],
      ]) {
        const res = await fetch(base + urlPath, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
        assert.equal(res.status, 403, method + ' ' + urlPath + ' must return 403 in production, got ' + res.status);
      }
    } finally {
      server.close();
    }
  `;

  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', prodScript], {
    cwd: ROOT,
    stdio: 'pipe',
  });

  // 11b. Subprocess Express HTTP check with NODE_ENV=development verifying OCC on POST & DELETE /api/draft
  const devScript = `
    import http from 'node:http';
    import fs from 'node:fs';
    import path from 'node:path';
    import assert from 'node:assert/strict';
    process.env.NODE_ENV = 'development';
    process.env.SGS_NO_AUTO_LISTEN = '1';
    process.env.CMS_PASSCODE = 'test-dev-pass-123';
    const draftPath = path.resolve(process.cwd(), 'data/site-content-draft.json');
    const prevDraft = fs.existsSync(draftPath) ? fs.readFileSync(draftPath, 'utf-8') : null;
    if (fs.existsSync(draftPath)) fs.unlinkSync(draftPath);

    const { app } = await import('./server.ts');
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const base = 'http://127.0.0.1:' + port;
    try {
      const loginRes = await fetch(base + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'test-dev-pass-123' }),
      });
      const loginJson = await loginRes.json();
      const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + loginJson.token };
      const payload = { hero: { eyebrow: 'Test' }, caseStudies: [] };

      const save1 = await fetch(base + '/api/draft', {
        method: 'POST',
        headers,
        body: JSON.stringify({ data: payload }),
      });
      assert.equal(save1.status, 200);
      const save1Json = await save1.json();
      assert.ok(save1Json.draftHash && save1Json.updatedAt);

      // Missing/stale expectedDraftHash must return 409 conflict
      const conflictSave = await fetch(base + '/api/draft', {
        method: 'POST',
        headers,
        body: JSON.stringify({ data: payload, expectedDraftHash: 'stale-hash', expectedUpdatedAt: save1Json.updatedAt }),
      });
      assert.equal(conflictSave.status, 409);

      const conflictDelete = await fetch(base + '/api/draft', {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ expectedDraftHash: 'stale-hash', expectedUpdatedAt: save1Json.updatedAt }),
      });
      assert.equal(conflictDelete.status, 409);

      const cleanDelete = await fetch(base + '/api/draft', {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ expectedDraftHash: save1Json.draftHash, expectedUpdatedAt: save1Json.updatedAt }),
      });
      assert.equal(cleanDelete.status, 200);
    } finally {
      server.close();
      if (prevDraft !== null) fs.writeFileSync(draftPath, prevDraft, 'utf-8');
      else if (fs.existsSync(draftPath)) fs.unlinkSync(draftPath);
    }
  `;

  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', devScript], {
    cwd: ROOT,
    stdio: 'pipe',
  });
});

test('Phase 4: KPI summary and Business Intelligence aggregations use real saved rows accurately', () => {
  const nowMs = Date.parse('2026-12-19T12:00:00.000Z');
  const rows = [
    makeSampleEnquiry({
      id: 'a',
      created_at: '2026-12-19T06:00:00.000Z',
      status: 'new',
      notification_status: 'sent',
      service_category: 'AI Business Applications & Workflows',
      source_page: '/services/ai-business-applications-malaysia',
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'brand-ai',
    }),
    makeSampleEnquiry({
      id: 'b',
      created_at: '2026-12-17T06:00:00.000Z',
      status: 'contacted',
      notification_status: 'failed',
      service_category: 'Brand Strategy & Positioning',
      source_page: '/',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
    }),
    makeSampleEnquiry({
      id: 'c',
      created_at: '2026-12-10T06:00:00.000Z',
      status: 'qualified',
      notification_status: 'skipped',
      service_category: 'AI Business Applications & Workflows',
      source_page: null,
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
    }),
    makeSampleEnquiry({
      id: 'd',
      created_at: '2026-11-20T06:00:00.000Z',
      status: 'archived',
      notification_status: 'sent',
      service_category: 'Brand Strategy & Positioning',
      source_page: null,
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
    }),
  ];

  const kpis = computeEnquiryKpis(rows, nowMs);
  assert.equal(kpis.totalEnquiries, 4);
  assert.equal(kpis.newCount, 1);
  assert.equal(kpis.contactedCount, 1);
  assert.equal(kpis.qualifiedCount, 1);
  assert.equal(kpis.archivedCount, 1);
  assert.equal(kpis.activePipelineCount, 3);
  assert.equal(kpis.progressedRatePct, 50); // (1 contacted + 1 qualified) / 4
  assert.equal(kpis.failedOrSkippedAlerts, 2);
  assert.equal(kpis.sentAlerts, 2);
  assert.equal(kpis.recent7DaysCount, 2);
  assert.equal(kpis.previous7DaysCount, 1);

  const bi = computeEnquiryBusinessIntelligence(rows, nowMs);
  assert.equal(bi.dailyTrend.length, 14);
  assert.equal(bi.dailyTrend[bi.dailyTrend.length - 1].dateKey, '2026-12-19');
  assert.equal(bi.dailyTrend[bi.dailyTrend.length - 1].count, 1);
  assert.equal(bi.attributionProtectedCount, 2);
  assert.equal(bi.topCampaigns[0]?.label, 'google / cpc / brand-ai');
  assert.equal(bi.serviceBreakdown[0]?.sharePct, 50);
});

// ============================================================================
// Phase 4.1.1 Hardening Behavioural Regression Tests
// ============================================================================

test('Phase 4.1.1 Scenario 12: Draft recovery enforces exact baseline integrity, zero-ms tolerance, discarded draft blocks, and conflict persistence locks', () => {
  // 12a. Dirty local draft with missing baseline metadata when NO remote draft exists -> conflict (fail closed)
  const missingBaselineNoRemote = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: { has_draft: false, data: null, updated_at: null, draft_hash: null },
    remoteLiveUpdatedAt: '2026-12-19T12:00:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'unverified-dirty-local' },
      baseline: null,
    },
  });
  assert.equal(missingBaselineNoRemote.action, 'conflict');

  // 12b. Newer remote revision within 1,000ms (even 1ms or 50ms) triggers conflict (zero 1s tolerance)
  assert.equal(
    revisionsMatchExactly('2026-12-19T12:00:00.000Z', '2026-12-19T12:00:00.001Z'),
    false
  );
  assert.equal(
    revisionsMatchExactly('2026-12-19T12:00:00.123456Z', '2026-12-19T12:00:00.123456+00:00'),
    true
  );

  const subSecondRemoteDraftConflict = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: {
      has_draft: true,
      data: { marker: 'remote-50ms-newer' },
      updated_at: '2026-12-19T12:00:00.050Z',
      draft_hash: 'hash-new-50ms',
    },
    remoteLiveUpdatedAt: '2026-12-19T11:00:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-stale' },
      baseline: {
        origin: 'remote_draft',
        updatedAt: '2026-12-19T12:00:00.000Z',
        draftHash: 'hash-old',
      },
    },
  });
  assert.equal(subSecondRemoteDraftConflict.action, 'conflict');

  const subSecondLiveConflict = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: { has_draft: false, data: null, updated_at: null, draft_hash: null },
    remoteLiveUpdatedAt: '2026-12-19T12:00:00.250Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-from-older-live' },
      baseline: {
        origin: 'remote_live',
        updatedAt: '2026-12-19T12:00:00.000Z',
        draftHash: null,
      },
    },
  });
  assert.equal(subSecondLiveConflict.action, 'conflict');

  // Matching remote_live baseline restores cleanly ONLY when no remote draft exists and live ts matches exactly
  const validLiveAnchoredRestore = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: { has_draft: false, data: null, updated_at: null, draft_hash: null },
    remoteLiveUpdatedAt: '2026-12-19T12:00:00.250+00:00',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'local-clean-offline-edit' },
      baseline: {
        origin: 'remote_live',
        updatedAt: '2026-12-19T12:00:00.250Z',
        draftHash: null,
      },
    },
  });
  assert.equal(validLiveAnchoredRestore.action, 'restore_local_dirty');
  assert.equal(validLiveAnchoredRestore.remoteUpdatedAt, null);
  assert.equal(validLiveAnchoredRestore.remoteDraftHash, null);

  // 12c. Stale local draft anchored to a discarded/published remote_draft is blocked from recreating remote draft
  const discardedRemoteDraftConflict = resolveAuthorizedDraftRecovery({
    storageBackend: 'supabase',
    rpcSucceeded: true,
    remoteState: { has_draft: false, data: null, updated_at: null, draft_hash: null },
    remoteLiveUpdatedAt: '2026-12-19T11:00:00.000Z',
    local: {
      hasDirtyLocalDraft: true,
      localData: { marker: 'stale-recreation-attempt' },
      baseline: {
        origin: 'remote_draft',
        updatedAt: '2026-12-19T11:30:00.000Z',
        draftHash: 'hash-discarded-draft',
      },
    },
  });
  assert.equal(discardedRemoteDraftConflict.action, 'conflict');
  assert.equal('remoteUpdatedAt' in discardedRemoteDraftConflict, false);
  assert.equal('remoteDraftHash' in discardedRemoteDraftConflict, false);

  // Serialization & tampering rejection checks for persisted dirty baseline metadata
  const serialized = serializePersistedDraftBaseline({
    origin: 'remote_draft',
    updatedAt: '2026-12-19T11:30:00.000Z',
    draftHash: 'hash-abc',
  });
  assert.deepEqual(parsePersistedDraftBaseline(serialized), {
    origin: 'remote_draft',
    updatedAt: '2026-12-19T11:30:00.000Z',
    draftHash: 'hash-abc',
  });
  assert.equal(
    parsePersistedDraftBaseline(
      JSON.stringify({ origin: 'remote_draft', updatedAt: '2026-12-19T11:30:00.000Z', draftHash: null })
    ),
    null
  );

  // 12d. Persistence gate blocks ordinary autosave, Save Draft, and Publish while conflicted, allowing ONLY explicit forceOverwrite
  const blockedOrdinarySave = evaluateDraftPersistenceGate({
    unresolvedConflictReason: discardedRemoteDraftConflict.reason,
    forceOverwrite: false,
  });
  assert.equal(blockedOrdinarySave.allowed, false);
  if (!blockedOrdinarySave.allowed) {
    assert.equal(blockedOrdinarySave.code, 'UNRESOLVED_CONFLICT');
  }
  const explicitOverwrite = evaluateDraftPersistenceGate({
    unresolvedConflictReason: discardedRemoteDraftConflict.reason,
    forceOverwrite: true,
  });
  assert.equal(explicitOverwrite.allowed, true);

  // 12e. Verify ContentContext wiring keeps public hydration out of dirty baseline storage & enforces conflict locks across save/autosave/publish
  const contentContextSrc = readProjectFile('src/context/ContentContext.tsx');
  assert.match(contentContextSrc, /DRAFT_BASELINE_META_KEY/);
  assert.match(
    readProjectFile('src/lib/cmsDraftRecovery.ts'),
    new RegExp(DRAFT_BASELINE_META_KEY)
  );
  const hydrateSection = contentContextSrc.slice(
    contentContextSrc.indexOf('async function hydrateInitialContent'),
    contentContextSrc.indexOf('recoverAuthorizedAdminDraft')
  );
  assert.equal(
    hydrateSection.includes('DRAFT_BASELINE_META_KEY'),
    false,
    'Public hydration must never overwrite dirty local baseline metadata'
  );
  assert.equal(
    hydrateSection.includes('LEGACY_BASELINE_UPDATED_AT_KEY'),
    false,
    'Public hydration must never write legacy baseline storage'
  );
  assert.match(contentContextSrc, /blockIfUnresolvedConflict\(false\)/);
  assert.match(contentContextSrc, /unresolvedConflictReasonRef\.current = resolution\.reason/);
  const dismissFn = contentContextSrc.slice(
    contentContextSrc.indexOf('const dismissDraftConflict'),
    contentContextSrc.indexOf('const [undoStack')
  );
  assert.equal(
    dismissFn.includes('unresolvedConflictReasonRef'),
    false,
    'Dismissing banner must not unlock persistence conflict lock'
  );
});

test('Phase 4.1.1 Scenario 13: Historical ambiguous failed notifications block auto/manual retries cleanly and preserve records for Resend Logs reconciliation', async () => {
  const historicalAmbiguousCases: Array<{ label: string; record: ServiceEnquiryRecord }> = [
    {
      label: 'Legacy Resend HTTP 500',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777701',
        notification_status: 'failed',
        notification_error: 'Resend HTTP 500: Internal server error',
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy Resend HTTP 502',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777702',
        notification_status: 'failed',
        notification_error: 'Resend HTTP 502: Bad Gateway',
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy 429 Rate Limit',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777703',
        notification_status: 'failed',
        notification_error: 'Resend HTTP 429: Too Many Requests',
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy 408 Timeout',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777704',
        notification_status: 'failed',
        notification_error: 'Resend HTTP 408: Request Timeout',
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy AbortError / Timeout',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777705',
        notification_status: 'failed',
        notification_error: 'The operation was aborted after 8000ms timeout',
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy Network ECONNRESET',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777706',
        notification_status: 'failed',
        notification_error: 'TypeError: fetch failed (ECONNRESET)',
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy Null Diagnostic Error',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777707',
        notification_status: 'failed',
        notification_error: null,
        notification_message_id: null,
      },
    },
    {
      label: 'Legacy Failed Row With Existing Message ID',
      record: {
        ...makeSampleEnquiry(),
        id: '77777777-7777-4777-8777-777777777708',
        notification_status: 'failed',
        notification_error: 'Resend HTTP 422: late mismatch',
        notification_message_id: 're_existing_msg_99',
      },
    },
  ];

  for (const testCase of historicalAmbiguousCases) {
    const classification = classifyNotificationRetryEligibility(testCase.record);
    assert.equal(classification.retryable, false, `${testCase.label} must not be retryable`);
    assert.equal(
      classification.reconciliationRequired,
      true,
      `${testCase.label} must require manual reconciliation`
    );
    assert.equal(
      isEnquiryRetryEligible({
        notification_status: 'failed',
        notification_error: testCase.record.notification_error ?? null,
        notification_message_id: testCase.record.notification_message_id ?? null,
      }),
      false
    );
    assert.equal(
      getEnquiryRetryEligibility({
        notification_status: 'failed',
        notification_error: testCase.record.notification_error ?? null,
        notification_message_id: testCase.record.notification_message_id ?? null,
      }).reconciliationRequired,
      true
    );

    const patchUrls: string[] = [];
    const mock = createStatefulRetryMock({
      initialRow: testCase.record,
      resendHandler: () => new Response(JSON.stringify({ id: 'never_resend' }), { status: 200 }),
    });
    const spyFetch: typeof fetch = async (input, init) => {
      if ((init?.method || 'GET').toUpperCase() === 'PATCH') {
        patchUrls.push(String(input));
      }
      return mock.mockFetch(input, init);
    };

    const outcome = await executeAtomicEnquiryRetry({
      enquiryId: testCase.record.id,
      supabaseOrigin: 'https://demo.supabase.co',
      serviceRoleKey: 'srv',
      resendKey: 're_key',
      notifyEmail: 'ops@sgsaigroup.com',
      fetchImpl: spyFetch,
    });

    assert.equal(outcome.ok, false, `${testCase.label} retry outcome must reject`);
    assert.equal(outcome.httpStatus, 409, `${testCase.label} must return 409`);
    assert.equal(outcome.reconciliationRequired, true);
    assert.equal(outcome.code, 'RECONCILIATION_REQUIRED');
    assert.equal(mock.getResendCalls(), 0, `${testCase.label} must trigger 0 Resend calls`);
    assert.equal(patchUrls.length, 0, `${testCase.label} must leave DB record untouched (0 PATCHes)`);
    assert.deepEqual(mock.getRow(), testCase.record);
  }

  // Definitive pre-acceptance 4xx failures and skipped records remain cleanly retryable
  const clear422Id = '77777777-7777-4777-8777-777777777799';
  const retryableMock = createStatefulRetryMock({
    initialRow: {
      ...makeSampleEnquiry(),
      id: clear422Id,
      notification_status: 'failed',
      notification_attempts: 1,
      notification_error: 'Resend HTTP 422: Domain not verified in Resend',
      notification_message_id: null,
    },
    resendHandler: () => new Response(JSON.stringify({ id: 're_clear_422_recovered' }), { status: 200 }),
  });

  const retryOk = await executeAtomicEnquiryRetry({
    enquiryId: clear422Id,
    supabaseOrigin: 'https://demo.supabase.co',
    serviceRoleKey: 'srv',
    resendKey: 're_key',
    notifyEmail: 'ops@sgsaigroup.com',
    fetchImpl: retryableMock.mockFetch,
  });
  assert.equal(retryOk.ok, true);
  assert.equal(retryOk.httpStatus, 200);
  assert.equal(retryOk.status, 'sent');
  assert.deepEqual(retryableMock.getResendIdempotencyKeys(), [`enquiry-${clear422Id}`]);
});

test('Phase 4.1.1 Scenario 14: Unvalidated backup script removed while verified V1.3 RC1 docs remain preserved', () => {
  assert.equal(
    fs.existsSync(path.resolve(ROOT, 'scripts/backup-database.sh')),
    false,
    'scripts/backup-database.sh must be removed'
  );
  assert.equal(
    fs.existsSync(path.resolve(ROOT, 'docs/PRODUCTION_SECURITY_AND_RECOVERY.md')),
    true,
    'docs/PRODUCTION_SECURITY_AND_RECOVERY.md must remain intact'
  );
  assert.equal(
    fs.existsSync(path.resolve(ROOT, 'docs/RC1_RELEASE_NOTES.md')),
    true,
    'docs/RC1_RELEASE_NOTES.md must remain intact'
  );
});

