import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Film,
  Grid,
  Image as ImageIcon,
  Info,
  List,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { hydrateSiteData, useSiteContent } from '../context/ContentContext.tsx';
import type { SiteData } from '../data/contentSerializer.ts';
import {
  isPermanentMediaDeletionDisabled,
  loadMediaLibraryCatalog,
  permanentlyDeleteUnusedMediaAsset,
  reconcileStorageMediaAsset,
  restoreTrashedMediaAsset,
  softTrashMediaAsset,
  updateMediaAssetDisplayName,
  type CmsMediaCatalogItem,
  type VersionSnapshotEntry,
} from '../lib/cmsMediaLibrary.ts';
import {
  formatBytesCompact,
  MAX_IMAGE_UPLOAD_MB,
  MAX_VIDEO_UPLOAD_MB,
} from '../lib/mediaUpload.ts';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  SUPABASE_SITE_ROW_ID,
} from '../lib/supabase.ts';
import { UploadQueueManager } from '../components/editor/UploadQueueManager.tsx';

type MediaFilterTab = 'all' | 'image' | 'video' | 'covers' | 'unused' | 'trashed';
type MediaSortKey = 'latest' | 'oldest' | 'name' | 'size';
type DateRangeFilter = 'all' | '7d' | '30d';

const PAGE_SIZE = 24;

function formatDuration(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${secs}s`;
}

function formatDateCompact(iso?: string | null): string {
  if (!iso) return 'Repository asset';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Repository asset';
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const AdminMediaPage: React.FC = () => {
  const { siteData, storageBackend, getCmsAuthHeaders } = useSiteContent();

  const [catalog, setCatalog] = useState<CmsMediaCatalogItem[]>([]);
  const [liveSnapshot, setLiveSnapshot] = useState<SiteData | null>(null);
  const [versionSnapshots, setVersionSnapshots] = useState<VersionSnapshotEntry[]>([]);
  const [catalogTableAvailable, setCatalogTableAvailable] = useState(true);
  const [catalogSyncWarnings, setCatalogSyncWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<MediaFilterTab>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [sortBy, setSortBy] = useState<MediaSortKey>('latest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);

  const fetchLiveSnapshot = useCallback(async (): Promise<SiteData | null> => {
    try {
      if (storageBackend === 'supabase' && isSupabaseConfigured()) {
        const supabase = getSupabaseClient();
        if (supabase) {
          const { data } = await supabase
            .from('site_content')
            .select('data')
            .eq('id', SUPABASE_SITE_ROW_ID)
            .maybeSingle();
          if (data?.data) return hydrateSiteData(data.data as Partial<SiteData>);
        }
      } else {
        const res = await fetch('/api/content', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json?.data) return hydrateSiteData(json.data as Partial<SiteData>);
        }
      }
    } catch {
      // Fallback to draft comparison cleanly if live read is momentarily unavailable
    }
    return null;
  }, [storageBackend]);

  const refreshCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const liveData = await fetchLiveSnapshot();
      setLiveSnapshot(liveData);
      const res = await loadMediaLibraryCatalog({
        usageContext: {
          liveData: liveData || siteData,
          draftData: siteData,
        },
        authHeaders: getCmsAuthHeaders(),
        includeVersionHistory: true,
      });
      setCatalog(res.items);
      setCatalogTableAvailable(res.catalogTableAvailable);
      setVersionSnapshots(res.versionSnapshots);
      setCatalogSyncWarnings(res.catalogSyncWarnings || []);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load Media Library.');
    } finally {
      setLoading(false);
    }
  }, [fetchLiveSnapshot, siteData, getCmsAuthHeaders]);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, filterTab, dateRange, sortBy]);

  const counts = useMemo(() => {
    const active = catalog.filter((i) => !i.trashedAt);
    return {
      all: active.length,
      image: active.filter((i) => i.mediaKind === 'image').length,
      video: active.filter((i) => i.mediaKind === 'video').length,
      covers: active.filter((i) => i.isCoverAsset).length,
      unused: active.filter((i) => i.usageCount === 0 && i.sourceOrigin !== 'site-content').length,
      trashed: catalog.filter((i) => Boolean(i.trashedAt)).length,
    };
  }, [catalog]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    const minAgeMs =
      dateRange === '7d'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : dateRange === '30d'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

    const list = catalog.filter((item) => {
      if (filterTab === 'trashed') {
        if (!item.trashedAt) return false;
      } else {
        if (item.trashedAt) return false;
        if (filterTab === 'image' && item.mediaKind !== 'image') return false;
        if (filterTab === 'video' && item.mediaKind !== 'video') return false;
        if (filterTab === 'covers' && !item.isCoverAsset) return false;
        if (filterTab === 'unused' && (item.usageCount > 0 || item.sourceOrigin === 'site-content')) {
          return false;
        }
      }

      if (minAgeMs > 0 && item.createdAt) {
        const ts = Date.parse(item.createdAt);
        if (Number.isFinite(ts) && ts < minAgeMs) return false;
      }

      if (!q) return true;
      const inLocations = item.usages.some((u) => u.location.toLowerCase().includes(q));
      return (
        item.displayName.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.publicUrl.toLowerCase().includes(q) ||
        (item.sha256Hash || '').toLowerCase().includes(q) ||
        inLocations
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'name') {
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortBy === 'size') {
        return b.sizeBytes - a.sizeBytes;
      }
      const tsA = Date.parse(a.createdAt || '') || 0;
      const tsB = Date.parse(b.createdAt || '') || 0;
      return sortBy === 'oldest' ? tsA - tsB : tsB - tsA;
    });

    return list;
  }, [catalog, filterTab, dateRange, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const selectedAsset = useMemo(
    () => catalog.find((item) => item.id === selectedAssetId) || null,
    [catalog, selectedAssetId]
  );

  useEffect(() => {
    if (selectedAsset) {
      setEditingTitle(selectedAsset.displayName);
      setIsRenaming(false);
      setConfirmPermanentId(null);
    }
  }, [selectedAsset]);

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedUrl(url);
    window.setTimeout(() => setCopiedUrl((curr) => (curr === url ? null : curr)), 2000);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || busyActionId) return;
    setBusyActionId(selectedAsset.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await updateMediaAssetDisplayName(selectedAsset, editingTitle, getCmsAuthHeaders());
      setActionNotice(`Renamed "${selectedAsset.displayName}" to "${editingTitle.trim()}".`);
      setIsRenaming(false);
      await refreshCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to rename asset.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSoftTrash = async (item: CmsMediaCatalogItem) => {
    if (busyActionId) return;
    setBusyActionId(item.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await softTrashMediaAsset(
        item,
        {
          liveData: liveSnapshot || siteData,
          draftData: siteData,
          versionSnapshots,
        },
        getCmsAuthHeaders()
      );
      setActionNotice(
        `Moved "${item.displayName}" to Trash. Existing URL paths remain intact and reversible.`
      );
      await refreshCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to move asset to Trash.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRestore = async (item: CmsMediaCatalogItem) => {
    if (busyActionId) return;
    setBusyActionId(item.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await restoreTrashedMediaAsset(item, getCmsAuthHeaders());
      setActionNotice(`Restored "${item.displayName}" from Trash.`);
      await refreshCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to restore asset.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePermanentDelete = async (item: CmsMediaCatalogItem) => {
    if (busyActionId) return;
    setBusyActionId(item.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await permanentlyDeleteUnusedMediaAsset(
        item,
        {
          liveData: liveSnapshot || siteData,
          draftData: siteData,
          versionSnapshots,
        },
        getCmsAuthHeaders()
      );
      setActionNotice(`Permanently deleted "${item.displayName}" from storage.`);
      setConfirmPermanentId(null);
      if (selectedAssetId === item.id) {
        setSelectedAssetId(null);
      }
      await refreshCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to delete asset.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReconcileAsset = async (item: CmsMediaCatalogItem) => {
    if (busyActionId) return;
    setBusyActionId(item.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await reconcileStorageMediaAsset(item, getCmsAuthHeaders());
      setActionNotice(`Synced "${item.displayName}" into the Media Library catalog.`);
      await refreshCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to reconcile catalog entry.');
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
            Assets, Hashing &amp; Storage Inventory
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Media Library
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Manage uploaded images (up to {MAX_IMAGE_UPLOAD_MB} MB) and videos (up to{' '}
            {MAX_VIDEO_UPLOAD_MB} MB) with SHA-256 duplicate detection, chunked pause/resume, and
            live/draft/version usage protection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshCatalog()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 min-h-[42px] text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Library</span>
        </button>
      </div>

      {!catalogTableAvailable && storageBackend === 'supabase' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <Info className="size-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            Showing Storage &amp; active content inventory. Apply the Phase 2 SQL migration (
            <code className="font-mono text-white">cms_media_assets</code>) to enable persistent
            metadata search, soft-trash history, and instant SHA-256 duplicate matching.
          </span>
        </div>
      )}

      {catalogSyncWarnings.length > 0 && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold text-white">Media catalog synchronization notice</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {catalogSyncWarnings.map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshCatalog()}
            className="rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Refreshing...' : 'Retry Sync'}
          </button>
        </div>
      )}

      {/* Multi-file Drag & Drop Upload Queue */}
      <UploadQueueManager
        existingCatalog={catalog}
        acceptMode="all"
        defaultFolder="auto"
        onUploadCompleted={() => void refreshCatalog()}
      />

      {actionError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
          {loadError}
        </div>
      )}

      {/* Toolbar: Search, Filters, Sort, View Mode */}
      <div className="space-y-3 rounded-xl border border-white/10 bg-[#10141D] p-3.5">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 min-w-0">
            <Search className="size-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, filename, project placement, or SHA-256..."
              aria-label="Search media catalog"
              className="w-full rounded-lg border border-white/10 bg-black/50 pl-9 pr-3.5 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
              aria-label="Filter by upload date"
              className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-2 text-xs text-white outline-none focus:border-[#2563EB]"
            >
              <option value="all" className="bg-[#0D1119]">All Dates</option>
              <option value="7d" className="bg-[#0D1119]">Last 7 Days</option>
              <option value="30d" className="bg-[#0D1119]">Last 30 Days</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MediaSortKey)}
              aria-label="Sort assets"
              className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-2 text-xs text-white outline-none focus:border-[#2563EB]"
            >
              <option value="latest" className="bg-[#0D1119]">Sort: Latest</option>
              <option value="oldest" className="bg-[#0D1119]">Sort: Oldest</option>
              <option value="name" className="bg-[#0D1119]">Sort: Name</option>
              <option value="size" className="bg-[#0D1119]">Sort: File Size</option>
            </select>

            <div className="flex items-center rounded-lg border border-white/10 bg-black/40 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Grid view"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'grid' ? 'bg-[#2563EB] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Grid className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'list' ? 'bg-[#2563EB] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <List className="size-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All Active (${counts.all})` },
              { id: 'image', label: `Images (${counts.image})` },
              { id: 'video', label: `Videos (${counts.video})` },
              { id: 'covers', label: `Covers (${counts.covers})` },
              { id: 'unused', label: `Unassigned (${counts.unused})` },
              { id: 'trashed', label: `Trash (${counts.trashed})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'border border-white/10 bg-black/30 text-[#CBD5E1] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout: Catalog + Optional Inspector */}
      <div className={`grid gap-5 items-start ${selectedAsset ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
        <div className={selectedAsset ? 'lg:col-span-8 space-y-4' : 'space-y-4'}>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-56 rounded-xl border border-white/10 bg-[#10141D] animate-pulse"
                />
              ))}
            </div>
          ) : paginatedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#10141D]/60 p-8 text-center text-xs text-[#94A3B8]">
              No media assets match your current filter.
            </div>
          ) : viewMode === 'grid' ? (
            <div
              className={`grid gap-4 ${
                selectedAsset
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {paginatedItems.map((item) => {
                const isSelected = selectedAsset?.id === item.id;
                const isCopied = copiedUrl === item.publicUrl;
                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedAssetId(item.id)}
                    className={`group rounded-xl border bg-[#10141D] overflow-hidden flex flex-col min-w-0 cursor-pointer transition ${
                      isSelected
                        ? 'border-[#38BDF8] ring-1 ring-[#38BDF8]/40'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full bg-black overflow-hidden">
                      {item.mediaKind === 'video' ? (
                        <video
                          src={item.publicUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.publicUrl}
                          alt={item.displayName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      )}

                      <div className="absolute top-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-mono text-white/90">
                        {item.mediaKind === 'video' ? 'VIDEO' : 'IMAGE'}
                        {item.aspectRatio ? ` · ${item.aspectRatio}` : ''}
                      </div>

                      <div className="absolute bottom-2 right-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-mono text-[#CBD5E1]">
                        {item.usageCount > 0
                          ? `In Use (${item.usageCount})`
                          : item.sourceOrigin === 'site-content'
                          ? 'Built-in'
                          : 'Unassigned'}
                      </div>
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate" title={item.displayName}>
                          {item.displayName}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                          {item.sizeBytes > 0 ? formatBytesCompact(item.sizeBytes) : 'Repository'}{' '}
                          {item.width && item.height ? `· ${item.width}×${item.height}` : ''}{' '}
                          {item.durationSeconds ? `· ${formatDuration(item.durationSeconds)}` : ''}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(item.publicUrl)}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="size-3 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              <span>Copy URL</span>
                            </>
                          )}
                        </button>

                        {item.trashedAt ? (
                          <button
                            type="button"
                            onClick={() => void handleRestore(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 cursor-pointer"
                          >
                            <RotateCcw className="size-3" />
                            <span>Restore</span>
                          </button>
                        ) : (
                          item.usageCount === 0 &&
                          item.sourceOrigin !== 'site-content' && (
                            <button
                              type="button"
                              onClick={() => void handleSoftTrash(item)}
                              title="Move unused file to Trash"
                              className="inline-flex items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 p-1.5 text-red-300 cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#10141D] divide-y divide-white/10">
              {paginatedItems.map((item) => {
                const isSelected = selectedAsset?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedAssetId(item.id)}
                    className={`flex items-center gap-3 p-3 cursor-pointer transition ${
                      isSelected ? 'bg-[#2563EB]/15' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="size-12 shrink-0 rounded-lg bg-black overflow-hidden border border-white/10 flex items-center justify-center">
                      {item.mediaKind === 'video' ? (
                        <Film className="size-5 text-[#38BDF8]" />
                      ) : (
                        <img
                          src={item.publicUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">{item.displayName}</p>
                      <p className="text-[11px] text-[#94A3B8] truncate">
                        {item.fileName} · {item.sizeBytes > 0 ? formatBytesCompact(item.sizeBytes) : 'Static'}{' '}
                        · {formatDateCompact(item.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0 text-[11px] font-mono">
                      <span className={item.usageCount > 0 ? 'text-emerald-300' : 'text-[#94A3B8]'}>
                        {item.usageCount > 0 ? `${item.usageCount} uses` : 'Unused'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-[#94A3B8]">
              <span>
                Page {safePage} of {totalPages} ({filteredItems.length} assets)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-white/10 bg-[#10141D] px-3 py-1.5 text-white disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-white/10 bg-[#10141D] px-3 py-1.5 text-white disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Asset Inspector Drawer / Panel */}
        {selectedAsset && (
          <aside className="lg:col-span-4 rounded-xl border border-white/10 bg-[#10141D] p-4 space-y-4 lg:sticky lg:top-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                {selectedAsset.mediaKind === 'video' ? (
                  <Film className="size-3.5 text-[#38BDF8]" />
                ) : (
                  <ImageIcon className="size-3.5 text-[#38BDF8]" />
                )}
                <span>Asset Inspector</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssetId(null)}
                aria-label="Close inspector"
                className="text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-black border border-white/10">
              {selectedAsset.mediaKind === 'video' ? (
                <video
                  src={selectedAsset.publicUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-contain bg-black"
                />
              ) : (
                <img
                  src={selectedAsset.publicUrl}
                  alt={selectedAsset.displayName}
                  className="h-full w-full object-contain bg-black"
                />
              )}
            </div>

            {/* Editable Title */}
            <div>
              {isRenaming ? (
                <form onSubmit={(e) => void handleRenameSubmit(e)} className="flex gap-1.5">
                  <input
                    type="text"
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    className="flex-1 rounded border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyActionId === selectedAsset.id}
                    className="rounded bg-[#2563EB] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRenaming(false)}
                    className="rounded border border-white/15 px-2 py-1.5 text-xs text-[#94A3B8] cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white break-words">
                      {selectedAsset.displayName}
                    </p>
                    <p className="text-[11px] font-mono text-[#94A3B8] break-all">
                      {selectedAsset.fileName}
                    </p>
                  </div>
                  {selectedAsset.sourceOrigin !== 'site-content' && (
                    <button
                      type="button"
                      onClick={() => setIsRenaming(true)}
                      title="Rename display title"
                      className="rounded border border-white/10 p-1.5 text-[#94A3B8] hover:text-white cursor-pointer shrink-0"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Technical Metadata */}
            <dl className="grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-black/40 p-3 text-[11px]">
              <div>
                <dt className="text-[#94A3B8]">Format</dt>
                <dd className="font-mono text-white truncate">{selectedAsset.mimeType}</dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">File Size</dt>
                <dd className="font-mono text-white">
                  {selectedAsset.sizeBytes > 0
                    ? formatBytesCompact(selectedAsset.sizeBytes)
                    : 'Static'}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Dimensions</dt>
                <dd className="font-mono text-white">
                  {selectedAsset.width && selectedAsset.height
                    ? `${selectedAsset.width}×${selectedAsset.height}${
                        selectedAsset.aspectRatio ? ` (${selectedAsset.aspectRatio})` : ''
                      }`
                    : 'Auto'}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Uploaded</dt>
                <dd className="text-white">{formatDateCompact(selectedAsset.createdAt)}</dd>
              </div>
              {selectedAsset.durationSeconds && (
                <div>
                  <dt className="text-[#94A3B8]">Duration</dt>
                  <dd className="font-mono text-white">
                    {formatDuration(selectedAsset.durationSeconds)}
                  </dd>
                </div>
              )}
              {selectedAsset.uploadedBy && (
                <div className="col-span-2">
                  <dt className="text-[#94A3B8]">Uploader</dt>
                  <dd className="text-white truncate">{selectedAsset.uploadedBy}</dd>
                </div>
              )}
              {selectedAsset.sha256Hash && (
                <div className="col-span-2">
                  <dt className="text-[#94A3B8]">SHA-256</dt>
                  <dd className="font-mono text-[10px] text-[#CBD5E1] break-all">
                    {selectedAsset.sha256Hash}
                  </dd>
                </div>
              )}
            </dl>

            {/* Where It Is Used */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-white">
                Usage &amp; Placement ({selectedAsset.usageCount})
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Live: {selectedAsset.liveUsageCount} · Draft: {selectedAsset.draftUsageCount} ·
                Version History: {selectedAsset.versionUsageCount}
              </p>
              {selectedAsset.usages.length > 0 ? (
                <ul className="max-h-36 overflow-y-auto space-y-1 rounded-lg border border-white/10 bg-black/40 p-2 text-[11px] text-[#CBD5E1]">
                  {selectedAsset.usages.map((u, idx) => (
                    <li key={idx} className="truncate" title={u.location}>
                      • {u.location}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-emerald-300">
                  Not referenced in live, active draft, or version snapshots. Safe to trash or
                  delete.
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => void handleCopyUrl(selectedAsset.publicUrl)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {copiedUrl === selectedAsset.publicUrl ? (
                  <>
                    <Check className="size-3.5 text-emerald-400" />
                    <span>Copied Asset URL</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy Permanent URL</span>
                  </>
                )}
              </button>

              {selectedAsset.sourceOrigin !== 'site-content' && (
                <>
                  {selectedAsset.sourceOrigin === 'storage-backfill' && catalogTableAvailable && (
                    <button
                      type="button"
                      disabled={busyActionId === selectedAsset.id}
                      onClick={() => void handleReconcileAsset(selectedAsset)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 px-3 py-2 text-xs font-semibold text-[#38BDF8] cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="size-3.5" />
                      <span>Reconcile Catalog</span>
                    </button>
                  )}

                  {selectedAsset.trashedAt ? (
                    <button
                      type="button"
                      disabled={busyActionId === selectedAsset.id}
                      onClick={() => void handleRestore(selectedAsset)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Restore from Trash</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={
                          busyActionId === selectedAsset.id ||
                          selectedAsset.liveUsageCount > 0 ||
                          selectedAsset.draftUsageCount > 0
                        }
                        onClick={() => void handleSoftTrash(selectedAsset)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="size-3.5" />
                        <span>
                          {selectedAsset.liveUsageCount > 0 || selectedAsset.draftUsageCount > 0
                            ? 'In Use (Remove Placements First)'
                            : 'Move to Trash (Reversible)'}
                        </span>
                      </button>
                      {selectedAsset.usageCount === 0 && !isPermanentMediaDeletionDisabled() && (
                        <p className="text-[11px] text-[#94A3B8] text-center">
                          Move to Trash first to unlock permanent deletion.
                        </p>
                      )}
                    </>
                  )}

                  {Boolean(selectedAsset.trashedAt) && isPermanentMediaDeletionDisabled() && (
                    <p className="rounded-lg border border-white/10 bg-black/40 p-2.5 text-[11px] text-[#94A3B8] leading-relaxed">
                      Permanent file deletion is disabled in production to safeguard live URLs and
                      version history. Trashed assets remain recoverable via Restore.
                    </p>
                  )}

                  {selectedAsset.usageCount === 0 &&
                    Boolean(selectedAsset.trashedAt) &&
                    !isPermanentMediaDeletionDisabled() && (
                    confirmPermanentId === selectedAsset.id ? (
                      <div className="rounded-lg border border-red-500/40 bg-red-950/60 p-2.5 space-y-2 text-xs">
                        <p className="text-red-200">
                          Permanently delete this file from Storage? This cannot be undone.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyActionId === selectedAsset.id}
                            onClick={() => void handlePermanentDelete(selectedAsset)}
                            className="flex-1 rounded bg-red-600 hover:bg-red-500 px-2.5 py-1.5 font-semibold text-white cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmPermanentId(null)}
                            className="rounded border border-white/15 px-2.5 py-1.5 text-white/80 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmPermanentId(selectedAsset.id)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-300 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Delete Permanently (0 Uses)</span>
                      </button>
                    )
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
