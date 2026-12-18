import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeFullFileSha256,
  computeMediaUploadFingerprint,
  listCmsStoredMedia,
} from '../lib/mediaUpload.ts';
import {
  MediaCatalogRegistrationError,
  buildMediaUsageIndex,
  findDuplicateMediaByHash,
  isPermanentMediaDeletionDisabled,
  loadMediaLibraryCatalog,
  permanentlyDeleteUnusedMediaAsset,
  reconcileStorageMediaAsset,
  recordUploadedMediaAsset,
  scanCmsMediaUsage,
  softTrashMediaAsset,
  type CmsMediaCatalogItem,
} from '../lib/cmsMediaLibrary.ts';
import {
  createSerializedDraftQueue,
  publishLiveCmsSnapshot,
  resetPublishingLockForTests,
} from '../lib/cmsPublishing.ts';
import { DEFAULT_SITE_DATA } from '../context/ContentContext.tsx';
import type { SiteData } from './contentSerializer.ts';
import { SUPABASE_MEDIA_BUCKET, SUPABASE_SITE_ROW_ID } from '../lib/supabase.ts';

function cloneBaseline(): SiteData {
  return structuredClone(DEFAULT_SITE_DATA);
}

test('computeFullFileSha256 matches Node crypto SHA-256 across >4MB multi-slice buffers and detects mid-file diffs', async () => {
  const size = 4 * 1024 * 1024 + 512 * 1024; // 4.5 MB exercises multi-slice IncrementalSha256 path (> 4 MB)
  const payloadA = new Uint8Array(size);
  for (let i = 0; i < payloadA.length; i += 1) {
    payloadA[i] = (i * 31 + 7) & 0xff;
  }

  const payloadB = new Uint8Array(payloadA);
  // Mutate a single byte well past 2.5 MB to verify full-file hashing (never header-only)
  payloadB[2_600_000] ^= 0xff;

  const expectedA = crypto.createHash('sha256').update(payloadA).digest('hex');
  const expectedB = crypto.createHash('sha256').update(payloadB).digest('hex');
  assert.notEqual(expectedA, expectedB);

  const progressTicks: number[] = [];
  const actualA = await computeFullFileSha256(new Blob([payloadA]), {
    onProgress: (hashed) => progressTicks.push(hashed),
  });
  const actualB = await computeFullFileSha256(new Blob([payloadB]));

  assert.equal(actualA, expectedA);
  assert.equal(actualB, expectedB);
  assert.equal(progressTicks.at(-1), size);
  assert.ok(progressTicks.length >= 2);
});

test('computeMediaUploadFingerprint incorporates full-file SHA-256 so same-size mid-file edits never collide', async () => {
  const buf1 = new Uint8Array(128 * 1024).fill(1);
  const buf2 = new Uint8Array(128 * 1024).fill(1);
  buf2[90_000] = 99;

  const fp1 = await computeMediaUploadFingerprint(new Blob([buf1]), {
    supabaseOrigin: 'https://demo.supabase.co',
    userId: 'admin-1',
    bucket: SUPABASE_MEDIA_BUCKET,
    folder: 'videos',
    safeName: 'campaign.mp4',
    contentType: 'video/mp4',
  });
  const fp2 = await computeMediaUploadFingerprint(new Blob([buf2]), {
    supabaseOrigin: 'https://demo.supabase.co',
    userId: 'admin-1',
    bucket: SUPABASE_MEDIA_BUCKET,
    folder: 'videos',
    safeName: 'campaign.mp4',
    contentType: 'video/mp4',
  });

  assert.notEqual(fp1, fp2);
});

test('findDuplicateMediaByHash matches active assets case-insensitively and ignores trashed entries', () => {
  const baseItem: CmsMediaCatalogItem = {
    id: 'm1',
    storageBucket: SUPABASE_MEDIA_BUCKET,
    storagePath: 'videos/reel.mp4',
    publicUrl: 'https://demo.supabase.co/storage/v1/object/public/cms-media/videos/reel.mp4',
    fileName: 'reel.mp4',
    displayName: 'Campaign Reel',
    mediaKind: 'video',
    mimeType: 'video/mp4',
    sizeBytes: 1200000,
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    durationSeconds: 18,
    sha256Hash: 'abc123def456',
    isCoverAsset: false,
    uploadedBy: 'admin@sgsaigroup.com',
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    trashedAt: null,
    trashedBy: null,
    usageCount: 0,
    liveUsageCount: 0,
    draftUsageCount: 0,
    versionUsageCount: 0,
    usages: [],
    sourceOrigin: 'catalog',
  };

  assert.equal(findDuplicateMediaByHash([{ ...baseItem, trashedAt: '2026-12-17T01:00:00.000Z' }], 'ABC123DEF456'), null);
  const found = findDuplicateMediaByHash([baseItem], 'ABC123DEF456');
  assert.equal(found?.id, 'm1');
});

test('scanCmsMediaUsage tracks live, draft, version snapshots, and per-device responsiveMedia overrides', async () => {
  const liveUrl = 'https://demo.supabase.co/storage/v1/object/public/cms-media/images/live-cover.webp';
  const mobileOverrideUrl =
    'https://demo.supabase.co/storage/v1/object/public/cms-media/images/mobile-alt.webp';
  const versionOnlyUrl =
    'https://demo.supabase.co/storage/v1/object/public/cms-media/images/old-version-only.webp';
  const unusedUrl =
    'https://demo.supabase.co/storage/v1/object/public/cms-media/images/orphan-unused.webp';

  const liveData = cloneBaseline();
  liveData.caseStudies[0].coverImage = liveUrl;

  const draftData = cloneBaseline();
  draftData.caseStudies[0].responsiveMedia = {
    mobile: { mediaUrl: mobileOverrideUrl, focalX: 40, focalY: 60 },
  };

  const versionData = cloneBaseline();
  versionData.whoWeAre.cards[0].image = versionOnlyUrl;

  const context = {
    liveData,
    draftData,
    versionSnapshots: [{ id: 12, createdAt: '2026-12-16T08:00:00.000Z', data: versionData }],
  };

  const liveReport = scanCmsMediaUsage({ publicUrl: liveUrl }, context);
  assert.equal(liveReport.liveUsageCount, 1);
  assert.equal(liveReport.isProtected, true);
  assert.equal(liveReport.isCoverAnywhere, true);

  const overrideReport = scanCmsMediaUsage({ publicUrl: mobileOverrideUrl }, context);
  assert.equal(overrideReport.draftUsageCount, 1);
  assert.match(overrideReport.references[0].location, /Mobile Override/i);

  const versionReport = scanCmsMediaUsage({ publicUrl: versionOnlyUrl }, context);
  assert.equal(versionReport.versionUsageCount, 1);
  assert.equal(versionReport.liveUsageCount, 0);
  assert.equal(versionReport.draftUsageCount, 0);
  assert.equal(versionReport.isProtected, true);

  const unusedReport = scanCmsMediaUsage({ publicUrl: unusedUrl }, context);
  assert.equal(unusedReport.totalUsageCount, 0);
  assert.equal(unusedReport.isProtected, false);

  // Guarded permanent delete must refuse version-history-only references
  const guardedItem: CmsMediaCatalogItem = {
    id: 'v1',
    storageBucket: SUPABASE_MEDIA_BUCKET,
    storagePath: 'images/old-version-only.webp',
    publicUrl: versionOnlyUrl,
    fileName: 'old-version-only.webp',
    displayName: 'Old Version Asset',
    mediaKind: 'image',
    mimeType: 'image/webp',
    sizeBytes: 12000,
    width: 800,
    height: 1000,
    aspectRatio: '4:5',
    durationSeconds: null,
    sha256Hash: null,
    isCoverAsset: true,
    uploadedBy: 'admin@sgsaigroup.com',
    createdAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T08:00:00.000Z',
    trashedAt: '2026-12-17T00:00:00.000Z',
    trashedBy: 'admin@sgsaigroup.com',
    usageCount: 1,
    liveUsageCount: 0,
    draftUsageCount: 0,
    versionUsageCount: 1,
    usages: versionReport.references,
    sourceOrigin: 'catalog',
  };

  await assert.rejects(
    () => permanentlyDeleteUnusedMediaAsset(guardedItem, context),
    /Deletion blocked/i
  );

  // Soft trash must reject assets currently used in live or draft content
  const liveCatalogItem: CmsMediaCatalogItem = {
    ...guardedItem,
    storagePath: 'images/live-cover.webp',
    publicUrl: liveUrl,
    trashedAt: null,
    trashedBy: null,
  };
  await assert.rejects(
    () => softTrashMediaAsset(liveCatalogItem, context),
    /currently in use/i
  );

  // Sanity check index contains gallery poster references as covers too
  const gallerySnap = cloneBaseline();
  gallerySnap.caseStudies[0].gallery = [
    {
      type: 'video',
      url: 'https://demo.supabase.co/storage/v1/object/public/cms-media/videos/spot.mp4',
      poster: 'https://demo.supabase.co/storage/v1/object/public/cms-media/posters/spot-poster.webp',
      caption: 'Spot',
    },
  ];
  const galleryIdx = buildMediaUsageIndex({ liveData: gallerySnap });
  assert.ok(galleryIdx.has('posters/spot-poster.webp'));
});

test('createSerializedDraftQueue executes overlapping draft saves strictly in FIFO order', async () => {
  const queue = createSerializedDraftQueue();
  const trace: string[] = [];

  const first = queue.enqueue(async () => {
    trace.push('start-1');
    await new Promise((r) => setTimeout(r, 25));
    trace.push('end-1');
    return 'one';
  });
  const second = queue.enqueue(async () => {
    trace.push('start-2');
    await new Promise((r) => setTimeout(r, 5));
    trace.push('end-2');
    return 'two';
  });
  const third = queue.enqueue(async () => {
    trace.push('start-3');
    trace.push('end-3');
    return 'three';
  });

  const results = await Promise.all([first, second, third]);
  assert.deepEqual(results, ['one', 'two', 'three']);
  assert.deepEqual(trace, ['start-1', 'end-1', 'start-2', 'end-2', 'start-3', 'end-3']);
});

test('publishLiveCmsSnapshot passes expected_draft_updated_at + expected_draft_hash, requires non-null revision, and supports 2-arg Phase 1 fallback', async () => {
  resetPublishingLockForTests();
  const snapshot = cloneBaseline();
  snapshot.hero.eyebrow = 'PHASE 2 HASH LOCK';

  // 1. Fail closed in Supabase mode if draftUpdatedAt is missing
  const missingRev = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({ success: true, draftUpdatedAt: null, draftHash: null }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
  });
  assert.equal(missingRev.success, false);
  assert.match(missingRev.message, /revision timestamp/i);

  // 2. Passes 3-arg Phase 2 RPC parameters
  const seenRpcArgs: Array<Record<string, unknown>> = [];
  const supabasePhase2 = {
    auth: {
      async getSession() {
        return { data: { session: { user: { id: 'u1', email: 'admin@sgsaigroup.com' } } } };
      },
    },
    async rpc(name: string, args?: Record<string, unknown>) {
      if (name === 'is_cms_admin') return { data: true, error: null };
      if (name === 'publish_site_content_draft') {
        seenRpcArgs.push(args || {});
        return {
          data: {
            ok: true,
            updated_at: '2026-12-17T02:00:00.000Z',
            draft_consumed: true,
            draft_hash: 'md5-hash-123',
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return {
                    data: {
                      id: SUPABASE_SITE_ROW_ID,
                      updated_at: '2026-12-17T02:00:00.000Z',
                      data: snapshot,
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const phase2Res = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-17T01:59:55.000Z',
      draftHash: 'md5-hash-123',
    }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabasePhase2 as never,
  });
  assert.equal(phase2Res.success, true);
  assert.equal(phase2Res.atomicRpcUsed, true);
  assert.equal(phase2Res.draftConsumed, true);
  assert.equal(seenRpcArgs.length, 1);
  assert.equal(seenRpcArgs[0].expected_draft_updated_at, '2026-12-17T01:59:55.000Z');
  assert.equal(seenRpcArgs[0].expected_draft_hash, 'md5-hash-123');

  // 3. Falls back once to 2-arg Phase 1 RPC signature if 3-arg signature isn't deployed yet
  const fallbackRpcArgs: Array<Record<string, unknown>> = [];
  const supabasePhase1Only = {
    ...supabasePhase2,
    async rpc(name: string, args?: Record<string, unknown>) {
      if (name === 'is_cms_admin') return { data: true, error: null };
      if (name === 'publish_site_content_draft') {
        fallbackRpcArgs.push(args || {});
        if (args && 'expected_draft_hash' in args) {
          return {
            data: null,
            error: { code: 'PGRST202', message: 'Could not find publish_site_content_draft(expected_draft_hash, expected_draft_updated_at, next_data)' },
          };
        }
        return {
          data: { ok: true, updated_at: '2026-12-17T02:01:00.000Z' },
          error: null,
        };
      }
      return { data: null, error: null };
    },
  };

  const phase1FallbackRes = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-17T02:00:55.000Z',
      draftHash: 'md5-hash-999',
    }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabasePhase1Only as never,
    allowLegacyFallback: true,
  });
  assert.equal(phase1FallbackRes.success, true);
  assert.equal(phase1FallbackRes.atomicRpcUsed, true);
  assert.equal(fallbackRpcArgs.length, 2);
  assert.equal('expected_draft_hash' in fallbackRpcArgs[0], true);
  assert.equal('expected_draft_hash' in fallbackRpcArgs[1], false);

  // 4. Rejects missing draft hash and blocks legacy PGRST202 fallback by default
  const missingHashRes = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-17T02:00:55.000Z',
      draftHash: null,
    }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
  });
  assert.equal(missingHashRes.success, false);
  assert.match(missingHashRes.message, /hash/i);

  const blockedFallbackRes = await publishLiveCmsSnapshot({
    cleanSnapshot: snapshot,
    storageBackend: 'supabase',
    adminEmail: 'admin@sgsaigroup.com',
    saveDraftToServer: async () => ({
      success: true,
      draftUpdatedAt: '2026-12-17T02:00:55.000Z',
      draftHash: 'md5-hash-999',
    }),
    saveLiveToServer: async () => ({ success: true }),
    getCmsAuthHeaders: () => ({}),
    supabaseClient: supabasePhase1Only as never,
  });
  assert.equal(blockedFallbackRes.success, false);
  assert.match(blockedFallbackRes.message, /publish_site_content_draft RPC must be deployed/i);
});

test('Phase 2 SQL migration includes server-side reference verification, advisory locks, non-destructive rollback, and strict publish guards', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261217_phase2_media_library_and_strict_publish.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf-8');

  assert.match(sql, /create table if not exists public\.cms_media_assets/i);
  assert.match(sql, /revoke all on table public\.cms_media_assets from public, anon/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /create or replace function public\.is_media_asset_referenced/i);
  assert.match(sql, /create or replace function public\.can_permanently_delete_cms_media/i);
  assert.match(sql, /create or replace function public\.verify_and_prepare_permanent_media_delete/i);
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /Only CMS admins can delete media/i);
  assert.match(sql, /create or replace function public\.trg_cms_media_assets_audit/i);
  assert.match(sql, /create or replace function public\.save_site_content_draft/i);
  assert.match(sql, /expected_draft_hash text default null/i);
  assert.match(sql, /v_draft_data is distinct from next_data/i);
  assert.match(sql, /errcode = '40001'/i);
  assert.match(sql, /errcode = '22023'/i);
  assert.match(sql, /Safe non-destructive rollback sequence/i);
  // Ensure rollback documentation is strictly non-destructive (never runs drop table on cms_media_assets)
  assert.equal(/drop table if exists public\.cms_media_assets/i.test(sql), false);
});

test('permanentlyDeleteUnusedMediaAsset enforces Trash state, scans >50 version snapshots, fails closed when RPC missing, and deletes Storage before catalog row', async () => {
  const targetUrl =
    'https://demo.supabase.co/storage/v1/object/public/cms-media/images/deep-history.webp';
  const baseItem: CmsMediaCatalogItem = {
    id: 'cat-1',
    storageBucket: SUPABASE_MEDIA_BUCKET,
    storagePath: 'images/deep-history.webp',
    publicUrl: targetUrl,
    fileName: 'deep-history.webp',
    displayName: 'Deep History Cover',
    mediaKind: 'image',
    mimeType: 'image/webp',
    sizeBytes: 24500,
    width: 1200,
    height: 1200,
    aspectRatio: '1:1',
    durationSeconds: null,
    sha256Hash: 'abc',
    isCoverAsset: true,
    uploadedBy: 'admin@sgsaigroup.com',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    trashedAt: '2026-12-17T00:00:00.000Z',
    trashedBy: 'admin@sgsaigroup.com',
    usageCount: 0,
    liveUsageCount: 0,
    draftUsageCount: 0,
    versionUsageCount: 0,
    usages: [],
    sourceOrigin: 'catalog',
  };

  // 1. Untrashed item must be rejected before touching Supabase
  await assert.rejects(
    () =>
      permanentlyDeleteUnusedMediaAsset(
        { ...baseItem, trashedAt: null },
        { liveData: cloneBaseline(), draftData: cloneBaseline() }
      ),
    /Move this asset to Trash/i
  );

  // 2. Reference at version #60 (beyond old 30/50 snapshot limit) blocks deletion
  const versions65 = Array.from({ length: 65 }, (_, idx) => {
    const snap = cloneBaseline();
    if (idx === 59) {
      snap.caseStudies[0].coverImage = targetUrl;
    }
    return { id: 200 - idx, created_at: '2026-12-01T00:00:00.000Z', data: snap };
  });

  const events: string[] = [];
  const createVersionMockClient = (opts: {
    versionError?: { message: string } | null;
    rpcGateError?: { code?: string; message: string } | null;
  }) => ({
    auth: {
      async getSession() {
        return { data: { session: { user: { id: 'u1', email: 'admin@sgsaigroup.com' } } } };
      },
    },
    async rpc(name: string) {
      events.push(`rpc:${name}`);
      if (name === 'is_cms_admin') return { data: true, error: null };
      if (name === 'verify_and_prepare_permanent_media_delete') {
        if (opts.rpcGateError) return { data: null, error: opts.rpcGateError };
        return { data: { ok: true, allowed: true }, error: null };
      }
      return { data: null, error: null };
    },
    from(table: string) {
      if (table === 'site_content_versions') {
        return {
          select() {
            return {
              order() {
                return {
                  async range(from: number, to: number) {
                    events.push(`versions:range:${from}-${to}`);
                    if (opts.versionError) {
                      return { data: null, error: opts.versionError };
                    }
                    return { data: versions65.slice(from, to + 1), error: null };
                  },
                };
              },
            };
          },
        };
      }
      if (table === 'cms_media_assets') {
        return {
          delete() {
            return {
              async eq(_col: string, val: string) {
                events.push(`catalog:delete:${val}`);
                return { error: null };
              },
            };
          },
        };
      }
      return {};
    },
    storage: {
      from() {
        return {
          async remove(paths: string[]) {
            events.push(`storage:remove:${paths.join(',')}`);
            return { error: null };
          },
        };
      },
    },
  });

  await assert.rejects(
    () =>
      permanentlyDeleteUnusedMediaAsset(
        baseItem,
        { liveData: cloneBaseline(), draftData: cloneBaseline() },
        {},
        { supabaseClient: createVersionMockClient({}) as never }
      ),
    /Deletion blocked/i
  );
  assert.equal(events.some((e) => e.startsWith('storage:remove')), false);
  assert.equal(events.some((e) => e.startsWith('catalog:delete')), false);

  // 3. Version query failure fails closed without deleting storage or catalog row
  events.length = 0;
  await assert.rejects(
    () =>
      permanentlyDeleteUnusedMediaAsset(
        baseItem,
        { liveData: cloneBaseline(), draftData: cloneBaseline() },
        {},
        {
          supabaseClient: createVersionMockClient({
            versionError: { message: 'timeout scanning versions' },
          }) as never,
        }
      ),
    /Unable to verify full version history/i
  );
  assert.equal(events.some((e) => e.startsWith('storage:remove')), false);

  // 4. Missing verification RPC (PGRST202) fails closed
  const cleanVersions = versions65.slice(0, 2);
  events.length = 0;
  const mockNoRpc = createVersionMockClient({
    rpcGateError: {
      code: 'PGRST202',
      message: 'Could not find verify_and_prepare_permanent_media_delete',
    },
  });
  // Override range to return cleanVersions cleanly
  mockNoRpc.from = (table: string) => {
    if (table === 'site_content_versions') {
      return {
        select: () => ({
          order: () => ({
            async range(from: number, to: number) {
              return { data: cleanVersions.slice(from, to + 1), error: null };
            },
          }),
        }),
      };
    }
    return {
      delete: () => ({
        async eq(_col: string, val: string) {
          events.push(`catalog:delete:${val}`);
          return { error: null };
        },
      }),
    };
  };
  await assert.rejects(
    () =>
      permanentlyDeleteUnusedMediaAsset(
        baseItem,
        { liveData: cloneBaseline(), draftData: cloneBaseline() },
        {},
        { supabaseClient: mockNoRpc as never }
      ),
    /server-side reference verification is not installed/i
  );
  assert.equal(events.some((e) => e.startsWith('storage:remove')), false);
  assert.equal(events.some((e) => e.startsWith('catalog:delete')), false);

  // 5. Verified permanent deletion removes Storage object BEFORE removing catalog row
  events.length = 0;
  const mockAllowed = createVersionMockClient({});
  mockAllowed.from = mockNoRpc.from;
  await permanentlyDeleteUnusedMediaAsset(
    baseItem,
    { liveData: cloneBaseline(), draftData: cloneBaseline() },
    {},
    { supabaseClient: mockAllowed as never }
  );
  const storageIdx = events.indexOf('storage:remove:images/deep-history.webp');
  const catalogIdx = events.indexOf('catalog:delete:images/deep-history.webp');
  assert.ok(storageIdx >= 0);
  assert.ok(catalogIdx > storageIdx);
});

test('recordUploadedMediaAsset throws MediaCatalogRegistrationError on failure and list/catalog helpers paginate past single-page limits', async () => {
  await assert.rejects(
    () =>
      recordUploadedMediaAsset({
        storagePath: 'images/unregistered.webp',
        publicUrl: 'https://demo.supabase.co/storage/v1/object/public/cms-media/images/unregistered.webp',
        fileName: 'unregistered.webp',
        mediaKind: 'image',
        mimeType: 'image/webp',
        sizeBytes: 4096,
        fetchFn: async () =>
          new Response(JSON.stringify({ error: 'Catalog DB write denied' }), { status: 500 }),
      }),
    (err: unknown) =>
      err instanceof MediaCatalogRegistrationError &&
      err.storagePath === 'images/unregistered.webp' &&
      err.sizeBytes === 4096
  );

  let reconciledBody: Record<string, unknown> | null = null;
  await reconcileStorageMediaAsset(
    {
      id: 'storage-images/orphan.webp',
      storageBucket: SUPABASE_MEDIA_BUCKET,
      storagePath: 'images/orphan.webp',
      publicUrl: 'https://demo.supabase.co/storage/v1/object/public/cms-media/images/orphan.webp',
      fileName: 'orphan.webp',
      displayName: 'Orphan Cover',
      mediaKind: 'image',
      mimeType: 'image/webp',
      sizeBytes: 8192,
      width: 800,
      height: 800,
      aspectRatio: '1:1',
      durationSeconds: null,
      sha256Hash: null,
      isCoverAsset: true,
      uploadedBy: null,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
      trashedAt: null,
      trashedBy: null,
      usageCount: 0,
      liveUsageCount: 0,
      draftUsageCount: 0,
      versionUsageCount: 0,
      usages: [],
      sourceOrigin: 'storage-backfill',
    },
    {},
    {
      from(table: string) {
        assert.equal(table, 'cms_media_assets');
        return {
          async upsert(payload: Record<string, unknown>) {
            reconciledBody = payload;
            return { error: null };
          },
        };
      },
    } as never
  );
  assert.equal(reconciledBody?.['storage_path'], 'images/orphan.webp');

  // Verify Storage listing pagination across offsets with pageSize=10
  const fakeImages = Array.from({ length: 25 }, (_, i) => ({
    id: `img-${i}`,
    name: `img-${i}.webp`,
    metadata: { size: 1000 + i },
    created_at: '2026-12-17T00:00:00.000Z',
  }));
  const mockPagedClient = {
    auth: {
      async getSession() {
        return { data: { session: { user: { id: 'u1' } } } };
      },
    },
    async rpc(fnName: string) {
      if (fnName === 'is_cms_admin') return { data: true, error: null };
      return { data: null, error: null };
    },
    storage: {
      from() {
        return {
          async list(folder: string, opts?: { limit?: number; offset?: number }) {
            if (folder !== 'images') return { data: [], error: null };
            const off = opts?.offset || 0;
            const lim = opts?.limit || 100;
            return { data: fakeImages.slice(off, off + lim), error: null };
          },
          getPublicUrl(p: string) {
            return {
              data: {
                publicUrl: `https://demo.supabase.co/storage/v1/object/public/${SUPABASE_MEDIA_BUCKET}/${p}`,
              },
            };
          },
        };
      },
    },
    from(table: string) {
      if (table === 'cms_media_assets') {
        return {
          select: () => ({
            order: () => ({
              async range(from: number, to: number) {
                return {
                  data: fakeImages.slice(0, 22).map((img, i) => ({
                    id: `row-${i}`,
                    storage_bucket: SUPABASE_MEDIA_BUCKET,
                    storage_path: `images/${img.name}`,
                    public_url: `https://demo.supabase.co/storage/v1/object/public/${SUPABASE_MEDIA_BUCKET}/images/${img.name}`,
                    file_name: img.name,
                    display_name: img.name,
                    media_kind: 'image',
                    mime_type: 'image/webp',
                    size_bytes: img.metadata.size,
                    is_cover_asset: false,
                  })).slice(from, to + 1),
                  error: null,
                };
              },
            }),
          }),
          async upsert() {
            return { error: null };
          },
        };
      }
      return {
        select: () => ({
          order: () => ({
            async range() {
              return { data: [], error: null };
            },
          }),
        }),
      };
    },
  };

  const listed = await listCmsStoredMedia({
    supabaseClient: mockPagedClient as never,
    pageSize: 10,
  });
  assert.equal(listed.length, 25);

  const loadedCatalog = await loadMediaLibraryCatalog({
    usageContext: { liveData: cloneBaseline(), draftData: cloneBaseline(), versionSnapshots: [] },
    catalogPageSize: 20,
    supabaseClient: mockPagedClient as never,
  });
  assert.equal(
    loadedCatalog.items.filter((i) => i.storagePath.startsWith('images/img-')).length,
    25
  );
  assert.equal(
    loadedCatalog.items.filter((i) => i.sourceOrigin === 'storage-backfill').length,
    3
  );
});

test('Phase 2.2 SQL migration and schema.sql enforce atomic publish authorization, production delete prevention, and admin-only privileged functions', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261217063000_phase2_2_security_hardening.sql'
  );
  const schemaPath = path.resolve(process.cwd(), 'supabase/schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');

  for (const [label, sql] of [
    ['migration', migrationSql],
    ['schema.sql', schemaSql],
  ] as const) {
    // 1. Admin helper requires auth.uid() is not null & revokes client tampering on role/allowlist tables
    assert.match(sql, /auth\.uid\(\) is not null/i, `${label}: auth.uid() check missing`);
    assert.match(
      sql,
      /revoke insert, update, delete, truncate on table public\.profiles from public, anon, authenticated/i,
      `${label}: profiles write revoke missing`
    );
    assert.match(
      sql,
      /revoke insert, update, delete, truncate on table public\.cms_admins from public, anon, authenticated/i,
      `${label}: cms_admins write revoke missing`
    );

    // 2. Database-enforced atomic publishing authorization (revoked direct writes + triggers + discard RPC)
    assert.match(
      sql,
      /revoke insert, update, delete, truncate on table public\.site_content from public, anon, authenticated/i,
      `${label}: site_content write revoke missing`
    );
    assert.match(
      sql,
      /revoke insert, update, delete, truncate on table public\.site_content_versions from public, anon, authenticated/i,
      `${label}: site_content_versions write revoke missing`
    );
    assert.match(sql, /create or replace function public\.trg_enforce_atomic_site_content_mutations/i);
    assert.match(sql, /create or replace function public\.trg_enforce_atomic_site_content_versions/i);
    assert.match(sql, /set_config\('app\.cms_write_context', 'atomic_publish_rpc', true\)/i);
    assert.match(sql, /set_config\('app\.cms_write_context', 'draft_rpc', true\)/i);
    assert.match(sql, /create or replace function public\.discard_site_content_draft/i);
    assert.match(
      sql,
      /create policy "No direct updates on site content"[\s\S]*?using \(false\)/i,
      `${label}: fail-closed site_content update policy missing`
    );

    // 3. Production-level prevention of permanent media deletion (catalog + Storage)
    assert.match(
      sql,
      /revoke (?:all|delete, truncate) on table public\.cms_media_assets from public, anon, authenticated/i,
      `${label}: cms_media_assets delete revoke missing`
    );
    assert.match(
      sql,
      /create policy "Production blocks permanent media catalog deletion"[\s\S]*?using \(false\)/i,
      `${label}: cms_media_assets fail-closed delete policy missing`
    );
    assert.match(
      sql,
      /create policy "Production blocks permanent media deletion"[\s\S]*?using \(bucket_id = 'cms-media' and false\)/i,
      `${label}: storage.objects fail-closed delete policy missing`
    );
    assert.match(
      sql,
      /Permanent media deletion is disabled in production/i,
      `${label}: verify_and_prepare_permanent_media_delete production guard missing`
    );

    // 4. Administrator-only access to privileged functions (oracle closure & trigger/helper revokes)
    assert.match(
      sql,
      /revoke all on function public\.is_media_asset_referenced\(text, text\) from public, anon, authenticated/i,
      `${label}: is_media_asset_referenced revoke missing`
    );
    assert.match(
      sql,
      /revoke all on function public\.verify_and_prepare_permanent_media_delete\(text\) from public, anon, authenticated/i,
      `${label}: verify_and_prepare_permanent_media_delete revoke missing`
    );
    assert.match(
      sql,
      /revoke all on function public\.can_permanently_delete_cms_media\(text, text\) from public, anon, authenticated/i,
      `${label}: can_permanently_delete_cms_media revoke missing`
    );

    // Non-destructive guarantee
    assert.equal(/drop table if exists public\.cms_media_assets/i.test(sql), false);
    assert.equal(/drop table if exists public\.site_content/i.test(sql), false);
  }
});

test('Phase 2.2 blocks permanent media deletion in production runtime and uses discard_site_content_draft RPC', async () => {
  assert.equal(isPermanentMediaDeletionDisabled({ simulateProduction: true }), true);
  assert.equal(isPermanentMediaDeletionDisabled({ simulateProduction: false }), false);

  const unusedTrashedItem: CmsMediaCatalogItem = {
    id: 'prod-1',
    storageBucket: SUPABASE_MEDIA_BUCKET,
    storagePath: 'images/unused-asset.webp',
    publicUrl: 'https://demo.supabase.co/storage/v1/object/public/cms-media/images/unused-asset.webp',
    fileName: 'unused-asset.webp',
    displayName: 'Unused Asset',
    mediaKind: 'image',
    mimeType: 'image/webp',
    sizeBytes: 10240,
    width: 800,
    height: 800,
    aspectRatio: '1:1',
    durationSeconds: null,
    sha256Hash: 'deadbeef',
    isCoverAsset: false,
    uploadedBy: 'admin@sgsaigroup.com',
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    trashedAt: '2026-12-17T01:00:00.000Z',
    trashedBy: 'admin@sgsaigroup.com',
    usageCount: 0,
    liveUsageCount: 0,
    draftUsageCount: 0,
    versionUsageCount: 0,
    usages: [],
    sourceOrigin: 'catalog',
  };

  let deleteEndpointCalled = false;
  await assert.rejects(
    () =>
      permanentlyDeleteUnusedMediaAsset(
        unusedTrashedItem,
        { liveData: cloneBaseline(), draftData: cloneBaseline(), versionSnapshots: [] },
        {},
        {
          simulateProduction: true,
          fetchFn: async () => {
            deleteEndpointCalled = true;
            return new Response(JSON.stringify({ success: true }), { status: 200 });
          },
        }
      ),
    /Permanent media deletion is disabled in production/i
  );
  assert.equal(deleteEndpointCalled, false);

  // Verify ContentContext uses discard_site_content_draft RPC instead of direct DELETE on site_content
  const contentContextSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/ContentContext.tsx'),
    'utf-8'
  );
  assert.match(contentContextSrc, /supabase\.rpc\('discard_site_content_draft'/);
  assert.equal(
    /\.from\('site_content'\)\s*\.delete\(\)/.test(contentContextSrc),
    false
  );

  // Verify AdminMediaPage gates permanent deletion button behind !isPermanentMediaDeletionDisabled()
  const adminMediaSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/admin/AdminMediaPage.tsx'),
    'utf-8'
  );
  assert.match(adminMediaSrc, /isPermanentMediaDeletionDisabled\(\)/);
});

