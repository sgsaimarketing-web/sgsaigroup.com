import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPublishingLiveInFlight,
  publishLiveCmsSnapshot,
  resetPublishingLockForTests,
  validateSnapshotForPublish,
  verifyPublishedLiveData,
} from '../lib/cmsPublishing.ts';
import { DEFAULT_SITE_DATA } from '../context/ContentContext.tsx';
import type { SiteData } from '../data/contentSerializer.ts';
import {
  SUPABASE_DRAFT_ROW_ID,
  SUPABASE_SITE_ROW_ID,
} from '../lib/supabase.ts';

function cloneBaseline(): SiteData {
  return structuredClone(DEFAULT_SITE_DATA);
}

type MockSupabaseOptions = {
  isAdmin?: boolean;
  rpcError?: { code?: string; message?: string } | null;
  liveRow?: { id: string; updated_at?: string; data?: SiteData } | null;
  verifiedLiveRow?: { id: string; updated_at?: string; data?: SiteData } | null;
  draftRow?: { updated_at?: string } | null;
  versionInsertError?: { message: string } | null;
  draftDeleteError?: { message: string } | null;
  events?: string[];
};

function createMockSupabase(opts: MockSupabaseOptions = {}) {
  const events = opts.events ?? [];
  let deletedDraft = false;
  let capturedDeleteFilters: Array<[string, string]> = [];
  let capturedRpcArgs: Record<string, unknown> | null = null;

  const client = {
    auth: {
      async getSession() {
        return { data: { session: { user: { id: 'uid-1', email: 'admin@sgsaigroup.com' } } } };
      },
    },
    async rpc(fnName: string, args?: Record<string, unknown>) {
      events.push(`rpc:${fnName}`);
      if (fnName === 'is_cms_admin') {
        return { data: opts.isAdmin ?? true, error: null };
      }
      if (fnName === 'publish_site_content_draft') {
        capturedRpcArgs = args || null;
        return {
          data: opts.rpcError
            ? null
            : {
                ok: true,
                updated_at: '2026-12-16T05:40:00.000Z',
                live_revision: 'rev-1',
                draft_consumed: true,
              },
          error: opts.rpcError ?? null,
        };
      }
      return { data: null, error: null };
    },
    from(table: string) {
      return {
        select() {
          return {
            eq(_col: string, id: string) {
              return {
                async maybeSingle() {
                  events.push(`select:${table}:${id}`);
                  if (table === 'site_content' && id === SUPABASE_SITE_ROW_ID) {
                    const useVerified = opts.verifiedLiveRow && events.filter((e) => e === `select:${table}:${id}`).length > 0;
                    const row =
                      opts.verifiedLiveRow &&
                      (events.includes('rpc:publish_site_content_draft') || events.includes('insert:site_content_versions'))
                        ? opts.verifiedLiveRow
                        : opts.liveRow ?? {
                            id: SUPABASE_SITE_ROW_ID,
                            data: cloneBaseline(),
                            updated_at: '2026-12-16T05:40:00.000Z',
                          };
                    void useVerified;
                    return { data: row, error: null };
                  }
                  if (table === 'site_content' && id === SUPABASE_DRAFT_ROW_ID) {
                    return {
                      data: opts.draftRow ?? { updated_at: '2026-12-16T05:39:00.000Z' },
                      error: null,
                    };
                  }
                  return { data: null, error: null };
                },
              };
            },
          };
        },
        async insert() {
          events.push(`insert:${table}`);
          if (table === 'site_content_versions') {
            return { data: null, error: opts.versionInsertError ?? null };
          }
          return { data: null, error: null };
        },
        delete() {
          const filters: Array<[string, string]> = [];
          const chain = {
            eq(col: string, val: string) {
              filters.push([col, val]);
              if (col === 'id' && val === SUPABASE_DRAFT_ROW_ID) {
                capturedDeleteFilters = filters;
                deletedDraft = true;
                events.push(`delete:${table}:${val}`);
              }
              return chain;
            },
            then(onFulfilled: (val: { data: null; error: { message: string } | null }) => unknown) {
              return Promise.resolve(onFulfilled({ data: null, error: opts.draftDeleteError ?? null }));
            },
          };
          return chain;
        },
      };
    },
    wasDraftDeleted: () => deletedDraft,
    getDeleteFilters: () => capturedDeleteFilters,
    getRpcArgs: () => capturedRpcArgs,
  };

  return client;
}

test('validateSnapshotForPublish rejects malformed snapshots and temporary blob/data URLs', () => {
  const valid = cloneBaseline();
  assert.deepEqual(validateSnapshotForPublish(valid), { valid: true });

  const withBlob = cloneBaseline();
  withBlob.caseStudies[0].videoUrl = 'blob:https://sgsaigroup.com/temporary-preview';
  const blobResult = validateSnapshotForPublish(withBlob);
  assert.equal(blobResult.valid, false);
  if (!blobResult.valid) {
    assert.match(blobResult.reason, /temporary preview media/i);
  }

  const withDataVideo = cloneBaseline();
  withDataVideo.hero.showreelVideo = 'data:video/mp4;base64,AAAA';
  assert.equal(validateSnapshotForPublish(withDataVideo).valid, false);

  assert.equal(validateSnapshotForPublish({} as SiteData).valid, false);
});

test('publishLiveCmsSnapshot uses authoritative atomic RPC with draft revision without trusting client actor_email', async () => {
  resetPublishingLockForTests();
  const events: string[] = [];
  const snapshot = cloneBaseline();
  snapshot.hero.eyebrow = 'VERIFIED ATOMIC EYEBROW';

  const supabase = createMockSupabase({
    events,
    verifiedLiveRow: {
      id: SUPABASE_SITE_ROW_ID,
      updated_at: '2026-12-16T05:40:00.000Z',
      data: snapshot,
    },
  });
  let liveServerCalled = false;

  const result = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'spoofed@example.com',
    saveDraftToServer: async () => {
      events.push('saveDraftToServer');
      return {
        success: true,
        draftUpdatedAt: '2026-12-16T05:39:00.000Z',
        draftHash: 'mock-phase1-draft-hash',
      };
    },
    saveLiveToServer: async () => {
      liveServerCalled = true;
      return { success: true };
    },
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabase as never,
  });

  assert.equal(result.success, true);
  assert.equal(result.atomicRpcUsed, true);
  assert.equal(liveServerCalled, false);
  assert.deepEqual(events, [
    'saveDraftToServer',
    'rpc:is_cms_admin',
    'rpc:publish_site_content_draft',
    'select:site_content:live',
  ]);
  const rpcArgs = supabase.getRpcArgs();
  assert.ok(rpcArgs);
  assert.equal('actor_email' in rpcArgs, false);
  assert.equal(rpcArgs.expected_draft_updated_at, '2026-12-16T05:39:00.000Z');
  assert.equal(isPublishingLiveInFlight(), false);
});

test('publishLiveCmsSnapshot verifies actual live payload data rather than just row existence', async () => {
  resetPublishingLockForTests();
  const submitted = cloneBaseline();
  submitted.hero.eyebrow = 'NEW SUBMITTED EYEBROW';

  const staleLive = cloneBaseline();
  staleLive.hero.eyebrow = 'STALE LIVE EYEBROW';

  assert.equal(verifyPublishedLiveData(submitted, submitted), true);
  assert.equal(verifyPublishedLiveData(staleLive, submitted), false);

  const supabase = createMockSupabase({
    verifiedLiveRow: {
      id: SUPABASE_SITE_ROW_ID,
      updated_at: '2026-12-16T05:40:00.000Z',
      data: staleLive,
    },
  });

  const result = await publishLiveCmsSnapshot({
    cleanSnapshot: submitted,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-16T05:39:00.000Z',
      draftHash: 'mock-phase1-draft-hash',
    }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabase as never,
  });

  assert.equal(result.success, false);
  assert.match(result.message, /verification mismatch/i);
});

test('publishLiveCmsSnapshot aborts without falling back or deleting newer drafts on RPC conflict (40001)', async () => {
  resetPublishingLockForTests();
  let liveServerCalled = false;
  const supabase = createMockSupabase({
    rpcError: { code: '40001', message: 'Draft conflict: a newer draft revision exists.' },
  });

  const res = await publishLiveCmsSnapshot({
    cleanSnapshot: cloneBaseline(),
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-16T05:39:00.000Z',
      draftHash: 'mock-phase1-draft-hash',
    }),
    saveLiveToServer: async () => {
      liveServerCalled = true;
      return { success: true };
    },
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabase as never,
  });

  assert.equal(res.success, false);
  assert.match(res.message, /Draft conflict/i);
  assert.equal(liveServerCalled, false);
  assert.equal(supabase.wasDraftDeleted(), false);
});

test('publishLiveCmsSnapshot pre-migration fallback protects newer cross-device drafts and validates matching draft deletion', async () => {
  resetPublishingLockForTests();

  // Case A: Newer draft from another device exists in pre-migration fallback -> aborts before touching live
  const supabaseConflict = createMockSupabase({
    rpcError: { code: 'PGRST202', message: 'Could not find publish_site_content_draft' },
    draftRow: { updated_at: '2026-12-16T05:45:00.000Z' },
  });
  let liveTouched = false;
  const conflictRes = await publishLiveCmsSnapshot({
    cleanSnapshot: cloneBaseline(),
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-16T05:39:00.000Z',
      draftHash: 'mock-phase1-draft-hash',
    }),
    saveLiveToServer: async () => {
      liveTouched = true;
      return { success: true };
    },
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabaseConflict as never,
    allowLegacyFallback: true,
  });

  assert.equal(conflictRes.success, false);
  assert.match(conflictRes.message, /Draft conflict/i);
  assert.equal(liveTouched, false);
  assert.equal(supabaseConflict.wasDraftDeleted(), false);

  // Case B: Successful fallback only deletes the draft matching expectedDraftUpdatedAt after verified live update
  const events: string[] = [];
  const snapshot = cloneBaseline();
  const supabaseSuccessFallback = createMockSupabase({
    events,
    rpcError: { code: 'PGRST202', message: 'Could not find publish_site_content_draft' },
    draftRow: { updated_at: '2026-12-16T05:39:00.000Z' },
    verifiedLiveRow: {
      id: SUPABASE_SITE_ROW_ID,
      updated_at: '2026-12-16T05:40:00.000Z',
      data: snapshot,
    },
  });

  const okRes = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => {
      events.push('saveDraftToServer');
      return {
        success: true,
        draftUpdatedAt: '2026-12-16T05:39:00.000Z',
        draftHash: 'mock-phase1-draft-hash',
      };
    },
    saveLiveToServer: async () => {
      events.push('saveLiveToServer');
      return { success: true, liveUpdatedAt: '2026-12-16T05:40:00.000Z' };
    },
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabaseSuccessFallback as never,
    allowLegacyFallback: true,
  });

  assert.equal(okRes.success, true);
  assert.equal(okRes.atomicRpcUsed, false);
  assert.equal(supabaseSuccessFallback.wasDraftDeleted(), true);
  assert.deepEqual(supabaseSuccessFallback.getDeleteFilters(), [
    ['id', SUPABASE_DRAFT_ROW_ID],
    ['updated_at', '2026-12-16T05:39:00.000Z'],
  ]);
  assert.ok(events.indexOf('saveLiveToServer') < events.indexOf(`delete:site_content:${SUPABASE_DRAFT_ROW_ID}`));
  assert.ok(events.indexOf('insert:site_content_versions') < events.indexOf('saveLiveToServer'));
});

test('publishLiveCmsSnapshot blocks concurrent duplicate publish submissions', async () => {
  resetPublishingLockForTests();
  let resolveDraft!: () => void;
  const draftBarrier = new Promise<void>((r) => {
    resolveDraft = r;
  });

  const firstPromise = publishLiveCmsSnapshot({
    cleanSnapshot: cloneBaseline(),
    storageBackend: 'server',
    adminEmail: null,
    saveDraftToServer: async () => {
      await draftBarrier;
      return { success: true };
    },
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
    fetchImpl: async () =>
      new Response(JSON.stringify({ ok: true, message: 'Published live', bytes: 128 }), { status: 200 }),
  });

  assert.equal(isPublishingLiveInFlight(), true);

  const duplicateResult = await publishLiveCmsSnapshot({
    cleanSnapshot: cloneBaseline(),
    storageBackend: 'server',
    adminEmail: null,
    saveDraftToServer: async () => ({ success: true }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
  });

  assert.equal(duplicateResult.success, false);
  assert.match(duplicateResult.message, /already in progress/i);

  resolveDraft();
  const firstResult = await firstPromise;
  assert.equal(firstResult.success, true);
  assert.equal(isPublishingLiveInFlight(), false);
});
