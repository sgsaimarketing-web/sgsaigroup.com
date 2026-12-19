export const DRAFT_BASELINE_META_KEY = 'sgs_site_content_baseline_v2';

export type DraftBaselineOrigin = 'remote_draft' | 'remote_live';

export interface PersistedDraftBaseline {
  origin: DraftBaselineOrigin;
  updatedAt: string;
  draftHash: string | null;
}

export interface RemoteDraftStateSnapshot<TData = unknown> {
  has_draft?: boolean;
  data?: TData | null;
  updated_at?: string | null;
  draft_hash?: string | null;
}

export interface LocalDraftSnapshot<TData = unknown> {
  hasDirtyLocalDraft: boolean;
  localData: TData | null;
  baseline: PersistedDraftBaseline | null;
}

export type DraftRecoveryResolution<TData = unknown> =
  | {
      action: 'restore_local_dirty';
      data: TData;
      baseline: PersistedDraftBaseline;
      remoteUpdatedAt: string | null;
      remoteDraftHash: string | null;
    }
  | {
      action: 'restore_remote_draft';
      data: TData;
      baseline: PersistedDraftBaseline;
      remoteUpdatedAt: string;
      remoteDraftHash: string;
    }
  | {
      action: 'conflict';
      reason: string;
      remoteData: TData | null;
      /** Display-only timestamp of the conflicting remote change; never adopt into OCC submission refs. */
      conflictRemoteUpdatedAt: string | null;
    }
  | {
      action: 'error';
      reason: string;
    }
  | {
      action: 'no_draft';
      remoteUpdatedAt: null;
      remoteDraftHash: null;
    };

export type DraftPersistenceGateResult =
  | { allowed: true }
  | { allowed: false; code: 'UNRESOLVED_CONFLICT'; message: string };

function nonEmptyStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractSubMillisecondDigits(iso: string): string {
  const match = /\.(\d+)/.exec(iso.trim());
  if (!match) return '000000';
  return match[1].padEnd(6, '0').slice(0, 6);
}

/**
 * Exact timestamp revision comparator with zero tolerance window (0ms).
 * Handles equivalent ISO timezone suffixes (e.g. `Z` vs `+00:00`) while still detecting
 * differences as small as 1 millisecond or 1 microsecond.
 */
export function revisionsMatchExactly(tsA: string | null | undefined, tsB: string | null | undefined): boolean {
  const a = nonEmptyStringOrNull(tsA);
  const b = nonEmptyStringOrNull(tsB);
  if (!a || !b) return false;
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) {
    return false;
  }
  if (msA !== msB) {
    return false;
  }
  return extractSubMillisecondDigits(a) === extractSubMillisecondDigits(b);
}

export function validatePersistedDraftBaseline(
  candidate: unknown
): PersistedDraftBaseline | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return null;
  }
  const raw = candidate as Record<string, unknown>;
  const origin = raw.origin;
  if (origin !== 'remote_draft' && origin !== 'remote_live') {
    return null;
  }
  const updatedAt = nonEmptyStringOrNull(raw.updatedAt);
  if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) {
    return null;
  }
  if (origin === 'remote_draft') {
    const draftHash = nonEmptyStringOrNull(raw.draftHash);
    if (!draftHash) {
      return null;
    }
    return { origin, updatedAt, draftHash };
  }
  if (raw.draftHash !== null && raw.draftHash !== undefined) {
    return null;
  }
  return { origin: 'remote_live', updatedAt, draftHash: null };
}

export function parsePersistedDraftBaseline(rawJson: string | null | undefined): PersistedDraftBaseline | null {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return null;
  try {
    const parsed = JSON.parse(rawJson);
    return validatePersistedDraftBaseline(parsed);
  } catch {
    return null;
  }
}

export function serializePersistedDraftBaseline(baseline: PersistedDraftBaseline): string {
  const validated = validatePersistedDraftBaseline(baseline);
  if (!validated) {
    throw new Error('Cannot serialize invalid draft baseline metadata.');
  }
  return JSON.stringify(validated);
}

/**
 * Enforces unresolved recovery/save conflict lock inside persistence methods (autosave, Save Draft, Publish).
 * Only an explicit administrator `forceOverwrite` bypasses an unresolved conflict lock.
 */
export function evaluateDraftPersistenceGate(params: {
  unresolvedConflictReason: string | null | undefined;
  forceOverwrite?: boolean;
}): DraftPersistenceGateResult {
  const conflictReason = nonEmptyStringOrNull(params.unresolvedConflictReason);
  if (conflictReason && !params.forceOverwrite) {
    return {
      allowed: false,
      code: 'UNRESOLVED_CONFLICT',
      message: conflictReason,
    };
  }
  return { allowed: true };
}

/**
 * Evaluates authoritative remote draft + live state against a persisted local dirty draft and its
 * authoritative baseline identity, timestamp, and hash.
 *
 * Strict guarantees:
 * - Zero 1-second tolerance window: any millisecond/microsecond or hash change triggers conflict.
 * - Missing or malformed local baseline triggers conflict (never silently restores over remote state).
 * - A dirty local draft anchored to `remote_draft` triggers conflict if that remote draft was discarded or published elsewhere.
 * - Conflict resolutions never expose a remote hash for silent adoption into ordinary save refs.
 */
export function resolveAuthorizedDraftRecovery<TData>(params: {
  storageBackend: 'supabase' | 'server';
  rpcSucceeded: boolean;
  rpcErrorMessage?: string | null;
  remoteState: RemoteDraftStateSnapshot<TData> | null;
  remoteLiveUpdatedAt: string | null;
  local: LocalDraftSnapshot<TData>;
}): DraftRecoveryResolution<TData> {
  const { storageBackend, rpcSucceeded, rpcErrorMessage, remoteState, remoteLiveUpdatedAt, local } = params;

  if (!rpcSucceeded) {
    if (storageBackend === 'supabase') {
      return {
        action: 'error',
        reason:
          rpcErrorMessage ||
          'Authoritative draft concurrency metadata (get_site_content_draft_state) could not be loaded. Refresh or apply Phase 3 SQL migrations before editing.',
      };
    }
    if (local.hasDirtyLocalDraft && local.localData) {
      return {
        action: 'error',
        reason:
          rpcErrorMessage ||
          'Authoritative local server draft state could not be verified before restoring unsaved changes.',
      };
    }
    return { action: 'no_draft', remoteUpdatedAt: null, remoteDraftHash: null };
  }

  const hasRemoteDraft = Boolean(remoteState?.has_draft && remoteState.data);
  const remoteUpdatedAt = nonEmptyStringOrNull(remoteState?.updated_at);
  const remoteDraftHash = nonEmptyStringOrNull(remoteState?.draft_hash);

  if (hasRemoteDraft && (!remoteUpdatedAt || !remoteDraftHash)) {
    return {
      action: 'error',
      reason:
        'Remote draft exists without an authoritative revision timestamp or content hash. Reload remote state before editing.',
    };
  }

  if (local.hasDirtyLocalDraft && local.localData) {
    const validBaseline = validatePersistedDraftBaseline(local.baseline);
    if (!validBaseline) {
      return {
        action: 'conflict',
        reason:
          'Local unsaved changes are missing authoritative baseline metadata (origin, timestamp, or hash). Reload remote state or overwrite intentionally.',
        remoteData: (hasRemoteDraft ? remoteState?.data ?? null : null) as TData | null,
        conflictRemoteUpdatedAt: remoteUpdatedAt || nonEmptyStringOrNull(remoteLiveUpdatedAt),
      };
    }

    if (validBaseline.origin === 'remote_draft') {
      if (!hasRemoteDraft) {
        return {
          action: 'conflict',
          reason:
            'The remote draft your unsaved local edits were based on was discarded or published in another session. Reload live state or overwrite intentionally.',
          remoteData: null,
          conflictRemoteUpdatedAt: nonEmptyStringOrNull(remoteLiveUpdatedAt),
        };
      }

      if (
        !revisionsMatchExactly(validBaseline.updatedAt, remoteUpdatedAt) ||
        validBaseline.draftHash !== remoteDraftHash
      ) {
        return {
          action: 'conflict',
          reason:
            'A newer or different remote draft exists than the baseline of your unsaved browser copy. Reload remote draft or overwrite intentionally.',
          remoteData: (remoteState?.data ?? null) as TData | null,
          conflictRemoteUpdatedAt: remoteUpdatedAt,
        };
      }

      return {
        action: 'restore_local_dirty',
        data: local.localData,
        baseline: validBaseline,
        remoteUpdatedAt,
        remoteDraftHash,
      };
    }

    // validBaseline.origin === 'remote_live'
    if (hasRemoteDraft) {
      return {
        action: 'conflict',
        reason:
          'A remote draft was created in another session after your local edits began from live content. Reload remote draft or overwrite intentionally.',
        remoteData: (remoteState?.data ?? null) as TData | null,
        conflictRemoteUpdatedAt: remoteUpdatedAt,
      };
    }

    const authoritativeLiveAt = nonEmptyStringOrNull(remoteLiveUpdatedAt);
    if (!authoritativeLiveAt || !revisionsMatchExactly(validBaseline.updatedAt, authoritativeLiveAt)) {
      return {
        action: 'conflict',
        reason:
          'Published live content changed or could not be verified against your local baseline timestamp. Reload live content or overwrite intentionally.',
        remoteData: null,
        conflictRemoteUpdatedAt: authoritativeLiveAt,
      };
    }

    return {
      action: 'restore_local_dirty',
      data: local.localData,
      baseline: validBaseline,
      remoteUpdatedAt: null,
      remoteDraftHash: null,
    };
  }

  if (hasRemoteDraft && remoteState?.data && remoteUpdatedAt && remoteDraftHash) {
    return {
      action: 'restore_remote_draft',
      data: remoteState.data,
      baseline: {
        origin: 'remote_draft',
        updatedAt: remoteUpdatedAt,
        draftHash: remoteDraftHash,
      },
      remoteUpdatedAt,
      remoteDraftHash,
    };
  }

  return { action: 'no_draft', remoteUpdatedAt: null, remoteDraftHash: null };
}
