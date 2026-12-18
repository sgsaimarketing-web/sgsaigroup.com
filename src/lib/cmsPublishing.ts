import { generateSiteContentTs, type SiteData } from '../data/contentSerializer.ts';
import {
  getSupabaseClient,
  SUPABASE_DRAFT_ROW_ID,
  SUPABASE_SITE_ROW_ID,
} from './supabase.ts';

let publishingInFlight = false;

export function isPublishingLiveInFlight(): boolean {
  return publishingInFlight;
}

export function resetPublishingLockForTests(): void {
  publishingInFlight = false;
}

export function createSerializedDraftQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    enqueue<T>(task: () => Promise<T>): Promise<T> {
      const next = tail.catch(() => null).then(task);
      tail = next.catch(() => null);
      return next;
    },
    waitIdle(): Promise<void> {
      return tail.then(
        () => undefined,
        () => undefined
      );
    },
  };
}

function isNonPermanentMediaUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('filesystem:') ||
    trimmed.startsWith('data:video/')
  );
}

export function validateSnapshotForPublish(
  snapshot: SiteData
): { valid: true } | { valid: false; reason: string } {
  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, reason: 'Invalid CMS snapshot payload.' };
  }
  if (
    !snapshot.config ||
    !snapshot.hero ||
    !snapshot.whoWeAre ||
    !snapshot.industries ||
    !snapshot.expertise ||
    !snapshot.contact ||
    !Array.isArray(snapshot.workCategories) ||
    !Array.isArray(snapshot.caseStudies)
  ) {
    return {
      valid: false,
      reason: 'CMS snapshot is missing required sections (config, hero, whoWeAre, industries, expertise, categories, caseStudies, or contact).',
    };
  }

  const badFields: string[] = [];
  const checkUrl = (url: unknown, label: string) => {
    if (isNonPermanentMediaUrl(url)) {
      badFields.push(label);
    }
  };

  checkUrl(snapshot.config?.logoWhite, 'Config Light Logo');
  checkUrl(snapshot.config?.logoDark, 'Config Dark Logo');
  checkUrl(snapshot.config?.heroImage, 'Config Hero Image');
  checkUrl(snapshot.hero.backgroundImage, 'Hero Background Image');
  checkUrl(snapshot.hero.backgroundVideo, 'Hero Background Video');
  checkUrl(snapshot.hero.showreelVideo, 'Hero Showreel Video');
  (snapshot.hero.showreelVideos || []).forEach((v, idx) => {
    checkUrl(v.videoUrl, `Showreel Track #${idx + 1} Video`);
    checkUrl(v.posterUrl, `Showreel Track #${idx + 1} Poster`);
  });
  (snapshot.whoWeAre.cards || []).forEach((c, idx) => {
    checkUrl(c.image, `Who We Are Card #${idx + 1}`);
  });
  (snapshot.industries.items || []).forEach((item, idx) => {
    checkUrl(item.image, `Industry Item #${idx + 1}`);
  });
  snapshot.caseStudies.forEach((cs) => {
    const labelPrefix = cs.title || cs.id || 'Portfolio Project';
    checkUrl(cs.coverImage, `${labelPrefix} Cover Image`);
    checkUrl(cs.posterUrl, `${labelPrefix} Poster Image`);
    checkUrl(cs.videoUrl, `${labelPrefix} Showcase Video`);
    (cs.thumbnails || []).forEach((t, idx) => {
      checkUrl(t, `${labelPrefix} Thumbnail #${idx + 1}`);
    });
    (cs.gallery || []).forEach((g, idx) => {
      checkUrl(g.url, `${labelPrefix} Gallery Asset #${idx + 1}`);
      checkUrl(g.poster, `${labelPrefix} Gallery Poster #${idx + 1}`);
    });
  });

  if (badFields.length > 0) {
    return {
      valid: false,
      reason: `Publish blocked: finish uploading temporary preview media (${badFields[0]}) before publishing live.`,
    };
  }

  return { valid: true };
}

function stableCanonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableCanonicalStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableCanonicalStringify(v)}`)
    .join(',')}}`;
}

export function verifyPublishedLiveData(
  persistedData: unknown,
  expectedSnapshot: SiteData
): boolean {
  if (!persistedData || typeof persistedData !== 'object') {
    return false;
  }
  return stableCanonicalStringify(persistedData) === stableCanonicalStringify(expectedSnapshot);
}

function timestampsDifferSignificantly(tsA?: string | null, tsB?: string | null): boolean {
  if (!tsA || !tsB) return false;
  const msA = Date.parse(tsA);
  const msB = Date.parse(tsB);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) {
    return tsA !== tsB;
  }
  return Math.abs(msA - msB) > 1000;
}

function isMissingRpcError(
  err: { code?: string; message?: string } | null | undefined,
  fnName = 'publish_site_content_draft'
): boolean {
  if (!err) return false;
  if (err.code === 'PGRST202' || err.code === '42883') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes(fnName.toLowerCase()) && msg.includes('could not find');
}

function isRpcConflictOrValidationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '40001' || err.code === '22023' || err.code === '42501';
}

export function isDraftConflictRpcError(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  if (err.code === '40001') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('draft conflict');
}

export async function executeSafeDraftDiscard(options: {
  storageBackend: 'supabase' | 'server';
  isAuthorized: boolean;
  discardRemote: () => Promise<{ ok: boolean; error?: string }>;
  fetchAuthoritativeLive: () => Promise<{
    found: boolean;
    data?: Partial<SiteData> | null;
    error?: string;
  }>;
  clearLocalDraftStorage: () => Promise<void> | void;
}): Promise<{ success: boolean; message: string; liveData?: Partial<SiteData> | null }> {
  if (!options.isAuthorized) {
    return {
      success: false,
      message: 'Administrator authentication required before discarding the remote draft.',
    };
  }

  try {
    const remoteRes = await options.discardRemote();
    if (!remoteRes.ok) {
      return {
        success: false,
        message:
          remoteRes.error ||
          'Unable to discard the remote draft. Your local draft changes were preserved.',
      };
    }
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error
          ? `${err.message} Your local draft changes were preserved.`
          : 'Network error discarding remote draft. Your local draft changes were preserved.',
    };
  }

  // Only remove local / IndexedDB drafts AFTER authoritative remote discard succeeds
  await options.clearLocalDraftStorage();

  try {
    const liveRes = await options.fetchAuthoritativeLive();
    if (liveRes.error) {
      return {
        success: true,
        liveData: null,
        message: 'Remote draft discarded. Refreshing live baseline.',
      };
    }
    return {
      success: true,
      liveData: liveRes.found ? liveRes.data ?? null : null,
      message: 'Draft discarded and synced with live content.',
    };
  } catch {
    return {
      success: true,
      liveData: null,
      message: 'Remote draft discarded.',
    };
  }
}

export interface PublishResult {
  success: boolean;
  message: string;
  bytes?: number;
  atomicRpcUsed?: boolean;
  publishedAt?: string;
  draftConsumed?: boolean;
  draftHash?: string | null;
}

function isProductionRuntime(): boolean {
  try {
    return Boolean(
      typeof import.meta !== 'undefined' &&
        (import.meta as { env?: { PROD?: boolean } }).env?.PROD === true
    );
  } catch {
    return true;
  }
}

export async function publishLiveCmsSnapshot(options: {
  cleanSnapshot: SiteData;
  storageBackend: 'supabase' | 'server';
  adminEmail: string | null;
  saveDraftToServer: (snapshot?: SiteData) => Promise<{
    success: boolean;
    message?: string;
    draftUpdatedAt?: string | null;
    draftHash?: string | null;
  }>;
  saveLiveToServer: (
    snapshot?: SiteData
  ) => Promise<{ success: boolean; message?: string; liveUpdatedAt?: string | null }>;
  getCmsAuthHeaders: () => Record<string, string>;
  supabaseClient?: ReturnType<typeof getSupabaseClient>;
  fetchImpl?: typeof fetch;
  allowLegacyFallback?: boolean;
}): Promise<PublishResult> {
  if (publishingInFlight) {
    return {
      success: false,
      message: 'A publish request is already in progress. Wait for it to complete before trying again.',
    };
  }

  publishingInFlight = true;
  try {
    const {
      cleanSnapshot,
      storageBackend,
      adminEmail,
      saveDraftToServer,
      saveLiveToServer,
      getCmsAuthHeaders,
    } = options;
    const legacyFallbackAllowed =
      options.allowLegacyFallback === true && !isProductionRuntime();

    // 1. Validate snapshot structure & verify all media URLs are permanent (never blob: or raw video data URLs)
    const validation = validateSnapshotForPublish(cleanSnapshot);
    if (!validation.valid) {
      return {
        success: false,
        message: validation.reason,
      };
    }

    // 2. Save & confirm the latest private draft and capture its authoritative draft revision timestamp + hash
    const draftResult = await saveDraftToServer(cleanSnapshot);
    if (!draftResult.success) {
      return {
        success: false,
        message: draftResult.message || 'Failed to save the private draft before publishing.',
      };
    }
    const expectedDraftUpdatedAt =
      typeof draftResult.draftUpdatedAt === 'string' && draftResult.draftUpdatedAt.trim()
        ? draftResult.draftUpdatedAt.trim()
        : null;
    const expectedDraftHash =
      typeof draftResult.draftHash === 'string' && draftResult.draftHash.trim()
        ? draftResult.draftHash.trim()
        : null;

    if (storageBackend === 'supabase') {
      if (!expectedDraftUpdatedAt) {
        return {
          success: false,
          message:
            'Publish aborted safely (draft preserved): authoritative draft revision timestamp could not be confirmed before publishing.',
        };
      }

      if (!expectedDraftHash) {
        return {
          success: false,
          message:
            'Publish aborted safely (draft preserved): authoritative draft content hash could not be confirmed before publishing.',
        };
      }

      const supabase = options.supabaseClient ?? getSupabaseClient();
      if (!supabase) {
        return { success: false, message: 'Supabase client is unavailable.' };
      }

      // 3. Confirm active administrator session + DB admin role
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        return { success: false, message: 'Administrator session expired. Sign in again.' };
      }

      const { data: isAdmin, error: adminCheckError } = await supabase.rpc('is_cms_admin');
      if (adminCheckError || isAdmin !== true) {
        return {
          success: false,
          message: 'Administrator privileges required to publish live changes.',
        };
      }

      const actorEmail = sessionData.session.user?.email || adminEmail || 'admin';

      // 4. Authoritative atomic transactional publishing RPC
      let rpcNotDeployed = false;
      try {
        let { data: rpcPayload, error: rpcError } = await supabase.rpc(
          'publish_site_content_draft',
          {
            next_data: cleanSnapshot,
            expected_draft_updated_at: expectedDraftUpdatedAt,
            expected_draft_hash: expectedDraftHash,
          }
        );

        // Controlled migration-sequencing compatibility ONLY when explicitly enabled outside production
        if (
          legacyFallbackAllowed &&
          rpcError &&
          isMissingRpcError(rpcError, 'publish_site_content_draft')
        ) {
          const fallbackRpc = await supabase.rpc('publish_site_content_draft', {
            next_data: cleanSnapshot,
            expected_draft_updated_at: expectedDraftUpdatedAt,
          });
          rpcPayload = fallbackRpc.data;
          rpcError = fallbackRpc.error;
        }

        if (!rpcError) {
          const rpcResult = (rpcPayload || {}) as {
            ok?: boolean;
            updated_at?: string;
            live_revision?: string;
            draft_consumed?: boolean;
            draft_hash?: string | null;
          };
          if (rpcResult.ok === false) {
            return {
              success: false,
              message: 'Publish aborted safely (draft preserved): database did not confirm atomic completion.',
            };
          }

          // Verify actual persisted live data & revision match what we published
          const { data: verifiedLive, error: verifyError } = await supabase
            .from('site_content')
            .select('id, updated_at, data')
            .eq('id', SUPABASE_SITE_ROW_ID)
            .maybeSingle();

          if (verifyError || !verifiedLive?.id) {
            return {
              success: false,
              message:
                verifyError?.message ||
                'Published live record could not be verified after atomic transaction.',
            };
          }

          if (verifiedLive.data && !verifyPublishedLiveData(verifiedLive.data, cleanSnapshot)) {
            return {
              success: false,
              message:
                'Live verification mismatch: stored live data differs from the submitted snapshot. Refresh before retrying.',
            };
          }

          const draftConsumed = rpcResult.draft_consumed === true;
          return {
            success: true,
            atomicRpcUsed: true,
            publishedAt: verifiedLive.updated_at || rpcResult.updated_at,
            draftConsumed,
            draftHash: rpcResult.draft_hash ?? expectedDraftHash,
            message: draftConsumed
              ? 'Published live atomically with a rollback snapshot. The private draft was cleared.'
              : 'Published live atomically with a rollback snapshot. Please refresh to confirm draft state.',
          };
        }

        // Never swallow draft conflict (40001), missing revision/validation (22023), or auth denial (42501)
        if (
          isRpcConflictOrValidationError(rpcError) ||
          !isMissingRpcError(rpcError, 'publish_site_content_draft')
        ) {
          return {
            success: false,
            message: `Publish aborted safely (draft preserved): ${rpcError.message || 'Database rejected live update.'}`,
          };
        }
        rpcNotDeployed = true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (msg && !isMissingRpcError({ message: msg }, 'publish_site_content_draft')) {
          return {
            success: false,
            message: `Publish aborted safely (draft preserved): ${msg}`,
          };
        }
        rpcNotDeployed = true;
      }

      if (!rpcNotDeployed) {
        return {
          success: false,
          message: 'Publish aborted unexpectedly (draft preserved).',
        };
      }

      // Production builds never bypass the authoritative atomic publishing RPC with direct client table writes
      if (!legacyFallbackAllowed) {
        return {
          success: false,
          message:
            'Publish blocked (draft preserved): the authoritative publish_site_content_draft RPC must be deployed before publishing live.',
        };
      }

      // 5. Controlled pre-migration sequencing fallback (explicitly gated to non-production migration testing)
      const { data: currentDraftRow, error: draftCheckError } = await supabase
        .from('site_content')
        .select('updated_at')
        .eq('id', SUPABASE_DRAFT_ROW_ID)
        .maybeSingle();

      if (draftCheckError) {
        return {
          success: false,
          message: `Unable to verify draft revision before publish: ${draftCheckError.message}`,
        };
      }
      if (!currentDraftRow?.updated_at) {
        return {
          success: false,
          message: 'Authoritative draft missing on server before publish.',
        };
      }
      if (timestampsDifferSignificantly(currentDraftRow.updated_at, expectedDraftUpdatedAt)) {
        return {
          success: false,
          message:
            'Draft conflict: a newer draft revision was saved from another browser or session. Your draft was preserved; refresh and publish again.',
        };
      }

      const { data: currentLive, error: liveReadError } = await supabase
        .from('site_content')
        .select('data')
        .eq('id', SUPABASE_SITE_ROW_ID)
        .maybeSingle();
      if (liveReadError) {
        return {
          success: false,
          message: `Unable to read current live content (draft preserved): ${liveReadError.message}`,
        };
      }

      if (currentLive?.data) {
        const { error: versionError } = await supabase.from('site_content_versions').insert({
          content_id: SUPABASE_SITE_ROW_ID,
          data: currentLive.data,
          created_by: actorEmail,
        });
        if (versionError) {
          return {
            success: false,
            message: `Unable to create the required rollback snapshot (draft preserved): ${versionError.message}`,
          };
        }
      }

      const liveResult = await saveLiveToServer(cleanSnapshot);
      if (!liveResult.success) {
        return {
          success: false,
          message: liveResult.message || 'Publishing the live record failed. Your private draft is still intact.',
        };
      }

      const { data: verifiedLive, error: verifyError } = await supabase
        .from('site_content')
        .select('id, updated_at, data')
        .eq('id', SUPABASE_SITE_ROW_ID)
        .maybeSingle();
      if (verifyError || !verifiedLive?.id) {
        return {
          success: false,
          message:
            verifyError?.message ||
            'Live content persistence could not be verified. Your private draft was preserved.',
        };
      }

      if (
        (verifiedLive.data && !verifyPublishedLiveData(verifiedLive.data, cleanSnapshot)) ||
        (liveResult.liveUpdatedAt &&
          verifiedLive.updated_at &&
          timestampsDifferSignificantly(verifiedLive.updated_at, liveResult.liveUpdatedAt))
      ) {
        return {
          success: false,
          message:
            'Published live data verification failed: live record did not match the submitted snapshot. Draft preserved.',
        };
      }

      // 6. Only delete the private draft AFTER confirmed live data persistence AND only matching our revision
      const { error: draftDeleteError } = await supabase
        .from('site_content')
        .delete()
        .eq('id', SUPABASE_DRAFT_ROW_ID)
        .eq('updated_at', expectedDraftUpdatedAt);

      const draftConsumed = !draftDeleteError;
      if (draftDeleteError) {
        console.warn('Published successfully, but draft cleanup failed:', draftDeleteError.message);
      }

      return {
        success: true,
        atomicRpcUsed: false,
        draftConsumed,
        publishedAt: verifiedLive.updated_at || liveResult.liveUpdatedAt || undefined,
        message: draftConsumed
          ? 'Published live with a rollback snapshot. The private draft was cleared.'
          : 'Published live with a rollback snapshot. Note: remote draft cleanup requires manual refresh.',
      };
    }

    // Express Server backend path
    const liveResult = await saveLiveToServer(cleanSnapshot);
    if (!liveResult.success) {
      return {
        success: false,
        message: liveResult.message || 'Failed to publish the local live record. Your draft is still intact.',
      };
    }

    const doFetch = options.fetchImpl ?? fetch;
    const tsCode = generateSiteContentTs(cleanSnapshot);
    try {
      const res = await doFetch('/api/save-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getCmsAuthHeaders(),
        },
        body: JSON.stringify({ tsContent: tsCode }),
      });

      if (res.ok) {
        const data = await res.json();
        return {
          success: true,
          message: data.message || 'Published 24/7 Live to Server & Codebase',
          bytes: data.bytes,
        };
      }
      const errData = await res.json().catch(() => null);
      return {
        success: false,
        message: errData?.error || 'Authorization required or codebase write failed.',
      };
    } catch {
      return {
        success: false,
        message: 'Connect Supabase environment variables to publish live on static hosting.',
      };
    }
  } finally {
    publishingInFlight = false;
  }
}
