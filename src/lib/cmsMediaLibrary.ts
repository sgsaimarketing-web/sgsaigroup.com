import type { SiteData } from '../data/contentSerializer.ts';
import type { CaseStudy, GalleryMediaItem, ResponsiveMediaOverrides } from '../data/siteContent.ts';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  SUPABASE_MEDIA_BUCKET,
} from './supabase.ts';
import {
  listCmsStoredMedia,
  type CmsStoredMediaObject,
} from './mediaUpload.ts';
import { isVideoAssetUrl } from '../utils/responsiveMedia.ts';

export class MediaCatalogRegistrationError extends Error {
  storagePath: string;
  publicUrl: string;
  sizeBytes: number;

  constructor(
    message: string,
    details: { storagePath: string; publicUrl: string; sizeBytes: number }
  ) {
    super(message);
    this.name = 'MediaCatalogRegistrationError';
    this.storagePath = details.storagePath;
    this.publicUrl = details.publicUrl;
    this.sizeBytes = details.sizeBytes;
  }
}

export interface RecordUploadedMediaAssetParams {
  storagePath: string;
  publicUrl: string;
  fileName: string;
  displayName?: string;
  mediaKind: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  aspectRatio?: string | null;
  durationSeconds?: number | null;
  sha256Hash?: string | null;
  isCoverAsset?: boolean;
  authHeaders?: Record<string, string>;
  supabaseClient?: ReturnType<typeof getSupabaseClient>;
  fetchFn?: typeof fetch;
}

export interface MediaUsageReference {
  scope: 'live' | 'draft' | 'version';
  versionId?: number;
  versionCreatedAt?: string;
  location: string;
  projectId?: string;
  projectTitle?: string;
  isCover?: boolean;
}

export interface MediaUsageReport {
  totalUsageCount: number;
  liveUsageCount: number;
  draftUsageCount: number;
  versionUsageCount: number;
  isProtected: boolean;
  isCoverAnywhere: boolean;
  references: MediaUsageReference[];
}

export interface CmsMediaCatalogItem {
  id: string;
  storageBucket: string;
  storagePath: string;
  publicUrl: string;
  fileName: string;
  displayName: string;
  mediaKind: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  aspectRatio: string | null;
  durationSeconds: number | null;
  sha256Hash: string | null;
  isCoverAsset: boolean;
  uploadedBy: string | null;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
  trashedBy: string | null;
  usageCount: number;
  liveUsageCount: number;
  draftUsageCount: number;
  versionUsageCount: number;
  usages: MediaUsageReference[];
  sourceOrigin: 'catalog' | 'storage-backfill' | 'site-content';
}

export interface VersionSnapshotEntry {
  id?: number;
  createdAt?: string;
  data: SiteData;
}

export interface MediaUsageContext {
  liveData?: SiteData | null;
  draftData?: SiteData | null;
  versionSnapshots?: VersionSnapshotEntry[];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatioLabel(width?: number | null, height?: number | null): string | null {
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  const ratio = width / height;
  const presets: Array<{ label: string; value: number }> = [
    { label: '16:9', value: 16 / 9 },
    { label: '9:16', value: 9 / 16 },
    { label: '4:5', value: 4 / 5 },
    { label: '3:4', value: 3 / 4 },
    { label: '4:3', value: 4 / 3 },
    { label: '3:2', value: 3 / 2 },
    { label: '16:10', value: 16 / 10 },
    { label: '21:9', value: 21 / 9 },
    { label: '1:1', value: 1 },
  ];
  for (const preset of presets) {
    if (Math.abs(ratio - preset.value) / preset.value <= 0.03) {
      return preset.label;
    }
  }
  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w > 40 || h > 40) {
    return `${(Math.round(ratio * 100) / 100).toFixed(2)}:1`;
  }
  return `${w}:${h}`;
}

export async function readImageDimensionsFromBlob(
  blob: Blob
): Promise<{ width: number; height: number; aspectRatio: string | null } | null> {
  if (typeof URL === 'undefined' || typeof Image === 'undefined') return null;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const result = await new Promise<{ width: number; height: number; aspectRatio: string | null } | null>(
      (resolve) => {
        const img = new Image();
        const timer = window.setTimeout(() => {
          img.onload = null;
          img.onerror = null;
          resolve(null);
        }, 4000);
        img.onload = () => {
          window.clearTimeout(timer);
          const w = img.naturalWidth || 0;
          const h = img.naturalHeight || 0;
          if (w > 0 && h > 0) {
            resolve({ width: w, height: h, aspectRatio: formatAspectRatioLabel(w, h) });
          } else {
            resolve(null);
          }
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          resolve(null);
        };
        img.src = objectUrl;
      }
    );
    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function readVideoMetadataFromBlob(
  blob: Blob
): Promise<{ width: number; height: number; aspectRatio: string | null; durationSeconds: number } | null> {
  if (typeof URL === 'undefined' || typeof document === 'undefined') return null;
  const objectUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  try {
    const result = await new Promise<{
      width: number;
      height: number;
      aspectRatio: string | null;
      durationSeconds: number;
    } | null>((resolve) => {
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const timer = window.setTimeout(() => resolve(null), 5000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        const dur = Number.isFinite(video.duration) ? Math.round(video.duration * 1000) / 1000 : 0;
        resolve(
          w > 0 && h > 0
            ? { width: w, height: h, aspectRatio: formatAspectRatioLabel(w, h), durationSeconds: dur }
            : dur > 0
            ? { width: 0, height: 0, aspectRatio: null, durationSeconds: dur }
            : null
        );
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      video.src = objectUrl;
    });
    return result;
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // ignore video teardown errors
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export function normalizeMediaMatchKey(urlOrPath?: string | null): string {
  const raw = (urlOrPath || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:')) return '';
  const withoutHashOrQuery = raw.split(/[?#]/)[0].trim();
  const bucketMarker = `/${SUPABASE_MEDIA_BUCKET}/`;
  const idx = withoutHashOrQuery.indexOf(bucketMarker);
  if (idx >= 0) {
    return decodeUriSafe(withoutHashOrQuery.slice(idx + bucketMarker.length).replace(/^\/+/, ''));
  }
  return decodeUriSafe(withoutHashOrQuery);
}

function decodeUriSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function collectResponsiveOverrideUrls(
  responsive: ResponsiveMediaOverrides | undefined,
  baseLocation: string,
  pushUrl: (url: string | undefined, location: string, opts?: { projectId?: string; projectTitle?: string; isCover?: boolean }) => void,
  opts?: { projectId?: string; projectTitle?: string; isCover?: boolean }
) {
  if (!responsive) return;
  if (responsive.laptop?.mediaUrl) {
    pushUrl(responsive.laptop.mediaUrl, `${baseLocation} · Laptop Override`, opts);
  }
  if (responsive.tablet?.mediaUrl) {
    pushUrl(responsive.tablet.mediaUrl, `${baseLocation} · Tablet Override`, opts);
  }
  if (responsive.mobile?.mediaUrl) {
    pushUrl(responsive.mobile.mediaUrl, `${baseLocation} · Mobile Override`, opts);
  }
}

function scanSiteSnapshotIntoIndex(
  data: SiteData | null | undefined,
  scope: 'live' | 'draft' | 'version',
  index: Map<string, MediaUsageReference[]>,
  meta?: { versionId?: number; versionCreatedAt?: string }
): void {
  if (!data || typeof data !== 'object') return;
  const scopePrefix =
    scope === 'live'
      ? 'Live'
      : scope === 'draft'
      ? 'Draft'
      : `Version #${meta?.versionId ?? '?'}`;

  const pushUrl = (
    rawUrl: string | undefined,
    location: string,
    opts?: { projectId?: string; projectTitle?: string; isCover?: boolean }
  ) => {
    const key = normalizeMediaMatchKey(rawUrl);
    if (!key) return;
    const list = index.get(key) || [];
    list.push({
      scope,
      versionId: meta?.versionId,
      versionCreatedAt: meta?.versionCreatedAt,
      location: `${scopePrefix} · ${location}`,
      projectId: opts?.projectId,
      projectTitle: opts?.projectTitle,
      isCover: opts?.isCover,
    });
    index.set(key, list);
  };

  if (data.config) {
    pushUrl(data.config.logoWhite, 'Brand Logo (Light)', { isCover: false });
    pushUrl(data.config.logoDark, 'Brand Logo (Dark)', { isCover: false });
    pushUrl(data.config.heroImage, 'Site Config Hero Visual', { isCover: true });
    pushUrl(data.config.earthImage, 'Connected Earth Visual', { isCover: false });
  }

  if (data.seo?.ogImage) {
    pushUrl(data.seo.ogImage, 'SEO Social Share Image', { isCover: true });
  }

  if (data.hero) {
    pushUrl(data.hero.backgroundImage, 'Hero · Background Image', { isCover: true });
    pushUrl(data.hero.backgroundVideo, 'Hero · Ambient Background Video');
    pushUrl(data.hero.showreelVideo, 'Hero · Showreel Legacy Video');
    collectResponsiveOverrideUrls(data.hero.responsiveMedia, 'Hero Background', pushUrl, { isCover: true });

    for (const reel of data.hero.showreelVideos || []) {
      const label = reel.title || reel.label || reel.id;
      pushUrl(reel.videoUrl, `Showreel · ${label} · Video`);
      pushUrl(reel.posterUrl, `Showreel · ${label} · Poster`, { isCover: true });
    }
  }

  for (const [idx, card] of (data.whoWeAre?.cards || []).entries()) {
    const cardLabel = card.title || `Card #${idx + 1}`;
    pushUrl(card.image, `Who We Are · ${cardLabel}`, { isCover: true });
    collectResponsiveOverrideUrls(card.responsiveMedia, `Who We Are · ${cardLabel}`, pushUrl, { isCover: true });
  }

  for (const [idx, item] of (data.industries?.items || []).entries()) {
    const itemLabel = item.title || `Industry #${idx + 1}`;
    pushUrl(item.image, `Industries · ${itemLabel}`, { isCover: true });
    collectResponsiveOverrideUrls(item.responsiveMedia, `Industries · ${itemLabel}`, pushUrl, { isCover: true });
  }

  for (const project of data.caseStudies || []) {
    const opts = { projectId: project.id, projectTitle: project.title };
    pushUrl(project.coverImage, `Selected Work · ${project.title} · Cover Image`, { ...opts, isCover: true });
    pushUrl(project.posterUrl, `Selected Work · ${project.title} · Video Poster`, { ...opts, isCover: true });
    pushUrl(project.videoUrl, `Selected Work · ${project.title} · Showcase Video`, opts);
    collectResponsiveOverrideUrls(
      project.responsiveMedia,
      `Selected Work · ${project.title} · Cover`,
      pushUrl,
      { ...opts, isCover: true }
    );

    for (const [tIdx, thumbUrl] of (project.thumbnails || []).entries()) {
      pushUrl(thumbUrl, `Selected Work · ${project.title} · Thumbnail #${tIdx + 1}`, opts);
    }

    for (const [gIdx, item] of (project.gallery || []).entries()) {
      const itemLabel = item.title || item.caption || `Gallery #${gIdx + 1}`;
      pushUrl(item.url || item.src, `Selected Work · ${project.title} · ${itemLabel}`, opts);
      pushUrl(item.poster, `Selected Work · ${project.title} · ${itemLabel} Poster`, { ...opts, isCover: true });
      pushUrl(item.thumbnail, `Selected Work · ${project.title} · ${itemLabel} Thumb`, opts);
      collectResponsiveOverrideUrls(
        item.responsiveMedia,
        `Selected Work · ${project.title} · ${itemLabel}`,
        pushUrl,
        opts
      );
    }
  }
}

export function buildMediaUsageIndex(
  context: MediaUsageContext
): Map<string, MediaUsageReference[]> {
  const index = new Map<string, MediaUsageReference[]>();
  scanSiteSnapshotIntoIndex(context.liveData, 'live', index);
  scanSiteSnapshotIntoIndex(context.draftData, 'draft', index);
  for (const snap of context.versionSnapshots || []) {
    scanSiteSnapshotIntoIndex(snap.data, 'version', index, {
      versionId: snap.id,
      versionCreatedAt: snap.createdAt,
    });
  }
  return index;
}

export function lookupUsageReportFromIndex(
  index: Map<string, MediaUsageReference[]>,
  urlOrPath: string,
  extraPath?: string
): MediaUsageReport {
  const keys = new Set<string>();
  const k1 = normalizeMediaMatchKey(urlOrPath);
  const k2 = normalizeMediaMatchKey(extraPath);
  if (k1) keys.add(k1);
  if (k2) keys.add(k2);

  const refs: MediaUsageReference[] = [];
  for (const key of keys) {
    const matched = index.get(key);
    if (matched) refs.push(...matched);
  }

  let liveUsageCount = 0;
  let draftUsageCount = 0;
  let versionUsageCount = 0;
  let isCoverAnywhere = false;
  for (const ref of refs) {
    if (ref.scope === 'live') liveUsageCount += 1;
    else if (ref.scope === 'draft') draftUsageCount += 1;
    else versionUsageCount += 1;
    if (ref.isCover) isCoverAnywhere = true;
  }

  const totalUsageCount = refs.length;
  return {
    totalUsageCount,
    liveUsageCount,
    draftUsageCount,
    versionUsageCount,
    isProtected: totalUsageCount > 0,
    isCoverAnywhere,
    references: refs,
  };
}

export function scanCmsMediaUsage(
  target: { publicUrl?: string; storagePath?: string },
  context: MediaUsageContext
): MediaUsageReport {
  const index = buildMediaUsageIndex(context);
  return lookupUsageReportFromIndex(index, target.publicUrl || '', target.storagePath);
}

function guessMimeFromName(fileName: string, kind: 'image' | 'video'): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.m4v')) return 'video/x-m4v';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.avi')) return 'video/x-msvideo';
  if (lower.endsWith('.ogv') || lower.endsWith('.ogg')) return 'video/ogg';
  return kind === 'video' ? 'video/mp4' : 'image/webp';
}

export function findDuplicateMediaByHash(
  catalog: CmsMediaCatalogItem[],
  sha256Hash: string
): CmsMediaCatalogItem | null {
  const cleanHash = (sha256Hash || '').trim().toLowerCase();
  if (!cleanHash) return null;
  return (
    catalog.find(
      (item) => !item.trashedAt && (item.sha256Hash || '').trim().toLowerCase() === cleanHash
    ) || null
  );
}

function mapSupabaseCatalogRow(row: any): CmsMediaCatalogItem {
  return {
    id: String(row.id),
    storageBucket: String(row.storage_bucket || SUPABASE_MEDIA_BUCKET),
    storagePath: String(row.storage_path),
    publicUrl: String(row.public_url),
    fileName: String(row.file_name),
    displayName: String(row.display_name || row.file_name),
    mediaKind: row.media_kind === 'video' ? 'video' : 'image',
    mimeType: String(row.mime_type || 'application/octet-stream'),
    sizeBytes: Number(row.size_bytes || 0),
    width: typeof row.width === 'number' ? row.width : null,
    height: typeof row.height === 'number' ? row.height : null,
    aspectRatio: typeof row.aspect_ratio === 'string' ? row.aspect_ratio : null,
    durationSeconds:
      row.duration_seconds !== null && row.duration_seconds !== undefined
        ? Number(row.duration_seconds)
        : null,
    sha256Hash: typeof row.sha256_hash === 'string' ? row.sha256_hash : null,
    isCoverAsset: Boolean(row.is_cover_asset),
    uploadedBy: typeof row.uploaded_by === 'string' ? row.uploaded_by : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
    trashedAt: typeof row.trashed_at === 'string' ? row.trashed_at : null,
    trashedBy: typeof row.trashed_by === 'string' ? row.trashed_by : null,
    usageCount: 0,
    liveUsageCount: 0,
    draftUsageCount: 0,
    versionUsageCount: 0,
    usages: [],
    sourceOrigin: 'catalog',
  };
}

function collectReferencedStaticUrls(
  data: SiteData | null | undefined,
  seenKeys: Set<string>,
  items: CmsMediaCatalogItem[]
) {
  if (!data) return;
  const registerStatic = (url: string | undefined, label: string, isCover = false) => {
    const clean = (url || '').trim();
    if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return;
    const key = normalizeMediaMatchKey(clean);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);

    const fileName = clean.split(/[?#]/)[0].split('/').pop() || clean;
    const kind: 'image' | 'video' = isVideoAssetUrl(clean) ? 'video' : 'image';
    items.push({
      id: `static-${key}`,
      storageBucket: 'static',
      storagePath: clean,
      publicUrl: clean,
      fileName,
      displayName: label || fileName,
      mediaKind: kind,
      mimeType: guessMimeFromName(fileName, kind),
      sizeBytes: 0,
      width: null,
      height: null,
      aspectRatio: null,
      durationSeconds: null,
      sha256Hash: null,
      isCoverAsset: isCover,
      uploadedBy: null,
      createdAt: '',
      updatedAt: '',
      trashedAt: null,
      trashedBy: null,
      usageCount: 0,
      liveUsageCount: 0,
      draftUsageCount: 0,
      versionUsageCount: 0,
      usages: [],
      sourceOrigin: 'site-content',
    });
  };

  registerStatic(data.config?.heroImage, 'Hero Backdrop Default', true);
  registerStatic(data.hero?.backgroundImage, 'Hero Background Visual', true);
  registerStatic(data.hero?.backgroundVideo, 'Hero Ambient Video');
  registerStatic(data.hero?.showreelVideo, 'Showreel Legacy Video');
  for (const reel of data.hero?.showreelVideos || []) {
    registerStatic(reel.videoUrl, `${reel.title || reel.label} Video`);
    registerStatic(reel.posterUrl, `${reel.title || reel.label} Poster`, true);
  }
  for (const card of data.whoWeAre?.cards || []) {
    registerStatic(card.image, card.title, true);
  }
  for (const ind of data.industries?.items || []) {
    registerStatic(ind.image, ind.title, true);
  }
  for (const cs of data.caseStudies || []) {
    registerStatic(cs.coverImage, `${cs.title} Cover`, true);
    registerStatic(cs.posterUrl, `${cs.title} Poster`, true);
    registerStatic(cs.videoUrl, `${cs.title} Video`);
    for (const item of (cs.gallery || []) as GalleryMediaItem[]) {
      registerStatic(item.url || item.src, `${cs.title} · ${item.title || 'Media'}`);
      registerStatic(item.poster, `${cs.title} · ${item.title || 'Poster'}`, true);
    }
  }
}

export async function loadVersionSnapshotsForUsage(options?: {
  limit?: number;
  strict?: boolean;
  pageSize?: number;
  supabaseClient?: ReturnType<typeof getSupabaseClient>;
}): Promise<VersionSnapshotEntry[]> {
  const supabase =
    options?.supabaseClient ?? (isSupabaseConfigured() ? getSupabaseClient() : null);
  if (!supabase) {
    if (options?.strict && isSupabaseConfigured()) {
      throw new Error('Supabase client unavailable for version history verification.');
    }
    return [];
  }

  try {
    if (typeof options?.limit === 'number' && options.limit > 0) {
      const { data, error } = await supabase
        .from('site_content_versions')
        .select('id, created_at, data')
        .order('created_at', { ascending: false })
        .range(0, options.limit - 1);
      if (error) {
        if (options?.strict) {
          throw new Error(`Unable to verify version history: ${error.message}`);
        }
        return [];
      }
      return (Array.isArray(data) ? data : [])
        .filter((row: any) => row?.data && typeof row.data === 'object')
        .map((row: any) => ({
          id: Number(row.id),
          createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
          data: row.data as SiteData,
        }));
    }

    const pageSize = Math.max(10, Math.min(500, options?.pageSize ?? 200));
    const entries: VersionSnapshotEntry[] = [];
    let from = 0;

    while (from < 20000) {
      const { data, error } = await supabase
        .from('site_content_versions')
        .select('id, created_at, data')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) {
        if (options?.strict) {
          throw new Error(`Unable to verify full version history: ${error.message}`);
        }
        return entries;
      }

      const batch = Array.isArray(data) ? data : [];
      for (const row of batch) {
        if (row?.data && typeof row.data === 'object') {
          entries.push({
            id: Number(row.id),
            createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
            data: row.data as SiteData,
          });
        }
      }

      if (batch.length < pageSize) break;
      from += batch.length;
    }

    return entries;
  } catch (err: any) {
    if (options?.strict) {
      throw err instanceof Error
        ? err
        : new Error('Unable to verify full version history before deletion.');
    }
    return [];
  }
}

export async function loadMediaLibraryCatalog(options: {
  usageContext: MediaUsageContext;
  authHeaders?: Record<string, string>;
  includeVersionHistory?: boolean;
  catalogPageSize?: number;
  supabaseClient?: ReturnType<typeof getSupabaseClient>;
}): Promise<{
  items: CmsMediaCatalogItem[];
  catalogTableAvailable: boolean;
  versionSnapshots: VersionSnapshotEntry[];
  catalogSyncWarnings: string[];
}> {
  const catalogSyncWarnings: string[] = [];
  const supabaseOverride = options.supabaseClient;
  const usingSupabase = Boolean(supabaseOverride) || isSupabaseConfigured();

  let versionSnapshots: VersionSnapshotEntry[] = options.usageContext.versionSnapshots || [];
  if (!options.usageContext.versionSnapshots && options.includeVersionHistory !== false && usingSupabase) {
    try {
      versionSnapshots = await loadVersionSnapshotsForUsage({
        strict: true,
        supabaseClient: supabaseOverride,
      });
    } catch (err: any) {
      catalogSyncWarnings.push(
        err?.message || 'Unable to verify full version history; reference counts may be incomplete.'
      );
      versionSnapshots = [];
    }
  }

  const usageIndex = buildMediaUsageIndex({
    liveData: options.usageContext.liveData,
    draftData: options.usageContext.draftData,
    versionSnapshots,
  });

  const mergedItems: CmsMediaCatalogItem[] = [];
  const seenKeys = new Set<string>();
  let catalogTableAvailable = true;

  if (usingSupabase) {
    const supabase = supabaseOverride ?? getSupabaseClient();
    if (!supabase) throw new Error('Supabase client unavailable.');

    // 1. Read persistent cms_media_assets catalog table across all pages
    const pageSize = Math.max(20, Math.min(1000, options.catalogPageSize ?? 500));
    let from = 0;
    while (from < 25000) {
      const { data: rows, error: catalogErr } = await supabase
        .from('cms_media_assets')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);

      if (catalogErr) {
        if (/PGRST205|42P01|schema cache/i.test(catalogErr.message || '')) {
          catalogTableAvailable = false;
          break;
        }
        throw new Error(`Unable to load media catalog: ${catalogErr.message}`);
      }

      const batch = Array.isArray(rows) ? rows : [];
      for (const row of batch) {
        const mapped = mapSupabaseCatalogRow(row);
        seenKeys.add(normalizeMediaMatchKey(mapped.storagePath));
        seenKeys.add(normalizeMediaMatchKey(mapped.publicUrl));
        mergedItems.push(mapped);
      }

      if (batch.length < pageSize) break;
      from += batch.length;
    }

    // 2. Merge / backfill Storage objects from cms-media bucket across all pages
    let storedObjects: CmsStoredMediaObject[] = [];
    try {
      storedObjects = await listCmsStoredMedia({ supabaseClient: supabase });
    } catch (storageErr: any) {
      catalogSyncWarnings.push(
        storageErr?.message || 'Unable to list Supabase Storage bucket objects.'
      );
      storedObjects = [];
    }

    const backfillRows: Array<Record<string, unknown>> = [];
    for (const stored of storedObjects) {
      const key = normalizeMediaMatchKey(stored.storagePath);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const mediaKind: 'image' | 'video' = stored.folder === 'videos' ? 'video' : 'image';
      const mimeType = guessMimeFromName(stored.name, mediaKind);
      const isCover = stored.folder === 'posters';

      const fallbackItem: CmsMediaCatalogItem = {
        id: `storage-${stored.storagePath}`,
        storageBucket: SUPABASE_MEDIA_BUCKET,
        storagePath: stored.storagePath,
        publicUrl: stored.url,
        fileName: stored.name,
        displayName: stored.name,
        mediaKind,
        mimeType,
        sizeBytes: Math.max(1, stored.sizeBytes || 1),
        width: null,
        height: null,
        aspectRatio: null,
        durationSeconds: null,
        sha256Hash: null,
        isCoverAsset: isCover,
        uploadedBy: null,
        createdAt: stored.createdAt || new Date().toISOString(),
        updatedAt: stored.updatedAt || stored.createdAt || new Date().toISOString(),
        trashedAt: null,
        trashedBy: null,
        usageCount: 0,
        liveUsageCount: 0,
        draftUsageCount: 0,
        versionUsageCount: 0,
        usages: [],
        sourceOrigin: 'storage-backfill',
      };
      mergedItems.push(fallbackItem);

      if (catalogTableAvailable && stored.sizeBytes > 0) {
        backfillRows.push({
          storage_bucket: SUPABASE_MEDIA_BUCKET,
          storage_path: stored.storagePath,
          public_url: stored.url,
          file_name: stored.name,
          display_name: stored.name,
          media_kind: mediaKind,
          mime_type: mimeType,
          size_bytes: stored.sizeBytes,
          is_cover_asset: isCover,
        });
      }
    }

    if (catalogTableAvailable && backfillRows.length > 0) {
      for (let i = 0; i < backfillRows.length; i += 200) {
        const slice = backfillRows.slice(i, i + 200);
        const { error: backfillErr } = await supabase
          .from('cms_media_assets')
          .upsert(slice, { onConflict: 'storage_path', ignoreDuplicates: true });
        if (backfillErr) {
          catalogSyncWarnings.push(
            `Storage-to-catalog backfill warning: ${backfillErr.message}`
          );
          break;
        }
      }
    }
  } else {
    // Express local media library endpoint fallback
    try {
      const res = await fetch('/api/media-library', {
        headers: options.authHeaders || {},
      });
      if (res.ok) {
        const json = await res.json();
        for (const row of json?.items || []) {
          const item: CmsMediaCatalogItem = {
            id: String(row.id || row.storagePath),
            storageBucket: 'local',
            storagePath: String(row.storagePath),
            publicUrl: String(row.publicUrl),
            fileName: String(row.fileName),
            displayName: String(row.displayName || row.fileName),
            mediaKind: row.mediaKind === 'video' ? 'video' : 'image',
            mimeType: String(row.mimeType || 'application/octet-stream'),
            sizeBytes: Number(row.sizeBytes || 0),
            width: typeof row.width === 'number' ? row.width : null,
            height: typeof row.height === 'number' ? row.height : null,
            aspectRatio: typeof row.aspectRatio === 'string' ? row.aspectRatio : null,
            durationSeconds:
              typeof row.durationSeconds === 'number' ? row.durationSeconds : null,
            sha256Hash: typeof row.sha256Hash === 'string' ? row.sha256Hash : null,
            isCoverAsset: Boolean(row.isCoverAsset),
            uploadedBy: typeof row.uploadedBy === 'string' ? row.uploadedBy : null,
            createdAt: String(row.createdAt || ''),
            updatedAt: String(row.updatedAt || row.createdAt || ''),
            trashedAt: typeof row.trashedAt === 'string' ? row.trashedAt : null,
            trashedBy: typeof row.trashedBy === 'string' ? row.trashedBy : null,
            usageCount: 0,
            liveUsageCount: 0,
            draftUsageCount: 0,
            versionUsageCount: 0,
            usages: [],
            sourceOrigin: 'catalog',
          };
          seenKeys.add(normalizeMediaMatchKey(item.storagePath));
          seenKeys.add(normalizeMediaMatchKey(item.publicUrl));
          mergedItems.push(item);
        }
      } else {
        catalogSyncWarnings.push(`Local media library returned HTTP ${res.status}.`);
      }
    } catch {
      catalogTableAvailable = false;
    }
  }

  // Merge non-storage static assets referenced in live / draft content
  collectReferencedStaticUrls(options.usageContext.liveData, seenKeys, mergedItems);
  collectReferencedStaticUrls(options.usageContext.draftData, seenKeys, mergedItems);

  // Attach authoritative usage counts & cover flags
  const enriched = mergedItems.map((item) => {
    const report = lookupUsageReportFromIndex(usageIndex, item.publicUrl, item.storagePath);
    return {
      ...item,
      isCoverAsset: item.isCoverAsset || report.isCoverAnywhere,
      usageCount: report.totalUsageCount,
      liveUsageCount: report.liveUsageCount,
      draftUsageCount: report.draftUsageCount,
      versionUsageCount: report.versionUsageCount,
      usages: report.references,
    };
  });

  return {
    items: enriched,
    catalogTableAvailable,
    versionSnapshots,
    catalogSyncWarnings,
  };
}

export async function recordUploadedMediaAsset(
  options: RecordUploadedMediaAssetParams
): Promise<void> {
  const cleanName = options.fileName.trim() || 'asset';
  const sizeBytes = Math.max(1, Math.round(options.sizeBytes));
  const payload = {
    storage_bucket: SUPABASE_MEDIA_BUCKET,
    storage_path: options.storagePath,
    public_url: options.publicUrl,
    file_name: cleanName,
    display_name: (options.displayName || cleanName).trim(),
    media_kind: options.mediaKind,
    mime_type: options.mimeType,
    size_bytes: sizeBytes,
    width: options.width && options.width > 0 ? Math.round(options.width) : null,
    height: options.height && options.height > 0 ? Math.round(options.height) : null,
    aspect_ratio: options.aspectRatio || formatAspectRatioLabel(options.width, options.height),
    duration_seconds:
      typeof options.durationSeconds === 'number' && options.durationSeconds >= 0
        ? Math.round(options.durationSeconds * 1000) / 1000
        : null,
    sha256_hash: options.sha256Hash || null,
    is_cover_asset: Boolean(options.isCoverAsset),
  };

  if (options.supabaseClient || isSupabaseConfigured()) {
    const supabase = options.supabaseClient ?? getSupabaseClient();
    if (!supabase) {
      throw new MediaCatalogRegistrationError(
        'Uploaded file was stored, but the Supabase client was unavailable while saving catalog metadata.',
        {
          storagePath: options.storagePath,
          publicUrl: options.publicUrl,
          sizeBytes,
        }
      );
    }

    const { error } = await supabase
      .from('cms_media_assets')
      .upsert(payload, { onConflict: 'storage_path' });
    if (error) {
      throw new MediaCatalogRegistrationError(
        `Uploaded file saved to Storage, but failed to persist catalog metadata: ${error.message}`,
        {
          storagePath: options.storagePath,
          publicUrl: options.publicUrl,
          sizeBytes,
        }
      );
    }
    return;
  }

  const fetchFn = options.fetchFn ?? fetch;
  let res: Response;
  try {
    res = await fetchFn('/api/media-library', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options.authHeaders || {}),
      },
      body: JSON.stringify({
        storagePath: options.storagePath,
        publicUrl: options.publicUrl,
        fileName: cleanName,
        displayName: payload.display_name,
        mediaKind: options.mediaKind,
        mimeType: options.mimeType,
        sizeBytes,
        width: payload.width,
        height: payload.height,
        aspectRatio: payload.aspect_ratio,
        durationSeconds: payload.duration_seconds,
        sha256Hash: payload.sha256_hash,
        isCoverAsset: payload.is_cover_asset,
      }),
    });
  } catch (err: any) {
    throw new MediaCatalogRegistrationError(
      `Uploaded file saved, but catalog registration request failed: ${err?.message || 'network error'}`,
      {
        storagePath: options.storagePath,
        publicUrl: options.publicUrl,
        sizeBytes,
      }
    );
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new MediaCatalogRegistrationError(
      body?.error || `Uploaded file saved, but catalog registration returned HTTP ${res.status}.`,
      {
        storagePath: options.storagePath,
        publicUrl: options.publicUrl,
        sizeBytes,
      }
    );
  }
}

export async function reconcileStorageMediaAsset(
  item: CmsMediaCatalogItem,
  authHeaders?: Record<string, string>,
  supabaseClient?: ReturnType<typeof getSupabaseClient>
): Promise<void> {
  if (item.sourceOrigin === 'site-content') {
    throw new Error('Built-in static assets do not require storage catalog reconciliation.');
  }
  await recordUploadedMediaAsset({
    storagePath: item.storagePath,
    publicUrl: item.publicUrl,
    fileName: item.fileName,
    displayName: item.displayName,
    mediaKind: item.mediaKind,
    mimeType: item.mimeType,
    sizeBytes: Math.max(1, item.sizeBytes || 1),
    width: item.width,
    height: item.height,
    aspectRatio: item.aspectRatio,
    durationSeconds: item.durationSeconds,
    sha256Hash: item.sha256Hash,
    isCoverAsset: item.isCoverAsset,
    authHeaders,
    supabaseClient,
  });
}

export async function updateMediaAssetDisplayName(
  item: CmsMediaCatalogItem,
  displayName: string,
  authHeaders?: Record<string, string>
): Promise<void> {
  const cleanName = displayName.trim();
  if (!cleanName) throw new Error('Asset title cannot be empty.');
  if (item.sourceOrigin === 'site-content') {
    throw new Error('Bundled static files are managed via repository assets.');
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase client unavailable.');
    const { error } = await supabase
      .from('cms_media_assets')
      .upsert(
        {
          storage_bucket: item.storageBucket || SUPABASE_MEDIA_BUCKET,
          storage_path: item.storagePath,
          public_url: item.publicUrl,
          file_name: item.fileName,
          display_name: cleanName,
          media_kind: item.mediaKind,
          mime_type: item.mimeType,
          size_bytes: Math.max(1, item.sizeBytes || 1),
          is_cover_asset: item.isCoverAsset,
        },
        { onConflict: 'storage_path' }
      );
    if (error) throw new Error(`Unable to rename asset metadata: ${error.message}`);
    return;
  }

  const res = await fetch('/api/media-library', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authHeaders || {}),
    },
    body: JSON.stringify({
      storagePath: item.storagePath,
      publicUrl: item.publicUrl,
      fileName: item.fileName,
      displayName: cleanName,
      mediaKind: item.mediaKind,
      mimeType: item.mimeType,
      sizeBytes: Math.max(1, item.sizeBytes || 1),
      isCoverAsset: item.isCoverAsset,
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || 'Unable to rename asset metadata.');
  }
}

export async function softTrashMediaAsset(
  item: CmsMediaCatalogItem,
  usageContext: MediaUsageContext,
  authHeaders?: Record<string, string>
): Promise<void> {
  if (item.sourceOrigin === 'site-content') {
    throw new Error('Bundled repository assets cannot be moved to trash.');
  }

  const report = scanCmsMediaUsage(item, usageContext);
  if (report.liveUsageCount > 0 || report.draftUsageCount > 0) {
    throw new Error(
      `This file is currently in use (${report.liveUsageCount} live, ${report.draftUsageCount} draft references). Remove those placements before moving to Trash.`
    );
  }

  const trashedAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase client unavailable.');
    const { data: isAdmin, error: adminErr } = await supabase.rpc('is_cms_admin');
    if (adminErr || isAdmin !== true) {
      throw new Error('Administrator privileges required.');
    }

    const { error } = await supabase
      .from('cms_media_assets')
      .upsert(
        {
          storage_bucket: item.storageBucket || SUPABASE_MEDIA_BUCKET,
          storage_path: item.storagePath,
          public_url: item.publicUrl,
          file_name: item.fileName,
          display_name: item.displayName || item.fileName,
          media_kind: item.mediaKind,
          mime_type: item.mimeType,
          size_bytes: Math.max(1, item.sizeBytes || 1),
          trashed_at: trashedAt,
        },
        { onConflict: 'storage_path' }
      );
    if (error) {
      throw new Error(`Unable to soft-trash asset: ${error.message}`);
    }
    return;
  }

  const res = await fetch('/api/media-library/trash', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authHeaders || {}),
    },
    body: JSON.stringify({ storagePath: item.storagePath }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || 'Unable to move asset to trash.');
  }
}

export async function restoreTrashedMediaAsset(
  item: CmsMediaCatalogItem,
  authHeaders?: Record<string, string>
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase client unavailable.');
    const { error } = await supabase
      .from('cms_media_assets')
      .update({ trashed_at: null })
      .eq('storage_path', item.storagePath);
    if (error) throw new Error(`Unable to restore asset: ${error.message}`);
    return;
  }

  const res = await fetch('/api/media-library/restore', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authHeaders || {}),
    },
    body: JSON.stringify({ storagePath: item.storagePath }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || 'Unable to restore asset.');
  }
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

export function isPermanentMediaDeletionDisabled(options?: {
  simulateProduction?: boolean;
}): boolean {
  if (typeof options?.simulateProduction === 'boolean') {
    return options.simulateProduction;
  }
  return isProductionRuntime();
}

/**
 * Strictly deletes both the physical Storage object and its cms_media_assets metadata row,
 * ONLY in non-production environments AND ONLY after confirming:
 *  1) permanent deletion is not blocked by production policy,
 *  2) the asset is in Trash (trashedAt non-null),
 *  3) zero usage across live site, active draft, and ALL saved version history snapshots (fail closed), and
 *  4) authoritative server-side verification (verify_and_prepare_permanent_media_delete RPC with advisory lock) succeeds.
 */
export async function permanentlyDeleteUnusedMediaAsset(
  item: CmsMediaCatalogItem,
  usageContext: MediaUsageContext,
  authHeaders?: Record<string, string>,
  options?: {
    supabaseClient?: ReturnType<typeof getSupabaseClient>;
    fetchFn?: typeof fetch;
    simulateProduction?: boolean;
  }
): Promise<void> {
  if (isPermanentMediaDeletionDisabled({ simulateProduction: options?.simulateProduction })) {
    throw new Error(
      'Permanent media deletion is disabled in production to safeguard live content and version history. Move assets to Trash instead (fully reversible).'
    );
  }

  if (item.sourceOrigin === 'site-content') {
    throw new Error('Bundled repository assets cannot be permanently deleted.');
  }

  if (!item.trashedAt) {
    throw new Error('Move this asset to Trash before permanently deleting it.');
  }

  const supabaseClient =
    options?.supabaseClient ?? (isSupabaseConfigured() ? getSupabaseClient() : null);
  const usingSupabase = Boolean(options?.supabaseClient) || isSupabaseConfigured();

  const versionSnapshots =
    usingSupabase || !usageContext.versionSnapshots
      ? await loadVersionSnapshotsForUsage({ strict: true, supabaseClient })
      : usageContext.versionSnapshots;

  const report = scanCmsMediaUsage(item, {
    liveData: usageContext.liveData,
    draftData: usageContext.draftData,
    versionSnapshots,
  });

  if (report.totalUsageCount > 0) {
    const locations = report.references
      .slice(0, 3)
      .map((r) => r.location)
      .join('; ');
    throw new Error(
      `Deletion blocked: this asset is still referenced (${report.liveUsageCount} live, ${report.draftUsageCount} draft, ${report.versionUsageCount} version history: ${locations}).`
    );
  }

  if (usingSupabase) {
    const supabase = supabaseClient;
    if (!supabase) throw new Error('Supabase client unavailable.');
    const { data: isAdmin, error: adminErr } = await supabase.rpc('is_cms_admin');
    if (adminErr || isAdmin !== true) {
      throw new Error('Administrator privileges required.');
    }

    // Fail-closed server-side authoritative check across ALL live, draft, and ALL version rows
    const { data: gateData, error: gateErr } = await supabase.rpc(
      'verify_and_prepare_permanent_media_delete',
      { p_storage_path: item.storagePath }
    );

    if (gateErr) {
      const msg = gateErr.message || '';
      if (
        gateErr.code === 'PGRST202' ||
        gateErr.code === '42883' ||
        /could not find|verify_and_prepare_permanent_media_delete/i.test(msg)
      ) {
        throw new Error(
          'Permanent deletion is disabled because server-side reference verification is not installed yet. Apply the latest Phase 2 SQL migration first; soft-trash remains active.'
        );
      }
      throw new Error(`Permanent deletion blocked: ${msg || 'server verification failed'}.`);
    }

    const gateObj = gateData as { ok?: boolean; allowed?: boolean; reason?: string } | null;
    if (!gateObj || (gateObj.ok !== true && gateObj.allowed !== true)) {
      throw new Error(
        (gateObj && typeof gateObj.reason === 'string' && gateObj.reason) ||
          'Permanent deletion blocked by authoritative server-side reference verification.'
      );
    }

    // Delete Storage object while trashed cms_media_assets row exists (enforced by storage.objects DELETE RLS),
    // then remove the catalog row once physical deletion succeeds.
    if (/^(images|videos|posters)\/[a-zA-Z0-9._-]+$/.test(item.storagePath)) {
      const { error: removeErr } = await supabase.storage
        .from(item.storageBucket || SUPABASE_MEDIA_BUCKET)
        .remove([item.storagePath]);
      if (removeErr) {
        throw new Error(`Unable to delete storage file: ${removeErr.message}`);
      }
    }

    const { error: deleteErr } = await supabase
      .from('cms_media_assets')
      .delete()
      .eq('storage_path', item.storagePath);
    if (deleteErr) {
      throw new Error(`Unable to remove catalog entry: ${deleteErr.message}`);
    }
    return;
  }

  const fetchFn = options?.fetchFn ?? fetch;
  const res = await fetchFn('/api/media-library/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authHeaders || {}),
    },
    body: JSON.stringify({
      storagePath: item.storagePath,
      usageCount: report.totalUsageCount,
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || 'Unable to delete media file.');
  }
}

export type { CaseStudy };
