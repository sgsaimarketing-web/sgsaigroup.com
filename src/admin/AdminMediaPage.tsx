import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Search,
  Copy,
  Check,
  Image as ImageIcon,
  Film,
  AlertCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import {
  formatBytesCompact,
  listCmsStoredMedia,
  MEDIA_FILE_INPUT_ACCEPT,
  moveCmsMediaToTrash,
  uploadCmsMediaFile,
  validateMediaUploadFile,
  type CmsStoredMediaObject,
} from '../lib/mediaUpload.ts';
import { isImageAssetUrl, isVideoAssetUrl } from '../utils/responsiveMedia.ts';

interface MediaEntry {
  url: string;
  kind: 'image' | 'video';
  source: string;
  usageCount?: number;
  storagePath?: string;
  sizeBytes?: number;
  createdAt?: string;
}

export const AdminMediaPage: React.FC = () => {
  const { siteData, getCmsAuthHeaders } = useSiteContent();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'image' | 'video'>('all');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedSessionUrls, setUploadedSessionUrls] = useState<MediaEntry[]>([]);
  const [storedMedia, setStoredMedia] = useState<CmsStoredMediaObject[]>([]);
  const [isLoadingStorage, setIsLoadingStorage] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshStoredMedia = async () => {
    setIsLoadingStorage(true);
    try {
      setStoredMedia(await listCmsStoredMedia());
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load storage inventory.');
    } finally {
      setIsLoadingStorage(false);
    }
  };

  useEffect(() => {
    void refreshStoredMedia();
  }, []);

  const trackedMedia = useMemo<MediaEntry[]>(() => {
    const map = new Map<string, MediaEntry>();
    const add = (rawUrl: string | undefined, source: string) => {
      const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
      if (!url) return;
      const isVid = isVideoAssetUrl(url);
      const isImg = isImageAssetUrl(url);
      if (!isVid && !isImg) return;
      if (!map.has(url)) {
        map.set(url, {
          url,
          kind: isVid ? 'video' : 'image',
          source,
          usageCount: 1,
        });
      } else {
        const current = map.get(url)!;
        current.usageCount = (current.usageCount || 0) + 1;
      }
    };

    add(siteData.config.logoWhite, 'Brand Logo (Light)');
    add(siteData.config.logoDark, 'Brand Logo (Dark)');
    add(siteData.hero.backgroundImage, 'Hero Poster');
    add(siteData.hero.backgroundVideo, 'Hero Background Video');
    add(siteData.hero.showreelVideo, 'Hero Showreel Video');
    (siteData.hero.showreelVideos || []).forEach((v) => {
      add(v.videoUrl, `Showreel: ${v.title}`);
      add(v.posterUrl, `Showreel Poster: ${v.title}`);
    });
    siteData.whoWeAre.cards.forEach((c) => add(c.image, `Who We Are: ${c.title}`));
    siteData.industries.items.forEach((i) => add(i.image, `Industry: ${i.title}`));
    siteData.caseStudies.forEach((cs) => {
      add(cs.coverImage, `Case Study Cover: ${cs.title}`);
      add(cs.posterUrl, `Case Study Poster: ${cs.title}`);
      add(cs.videoUrl, `Case Study Video: ${cs.title}`);
      (cs.gallery || []).forEach((g) => {
        add(g.url, `Gallery (${cs.title}): ${g.caption || g.type}`);
        add(g.poster, `Gallery Poster (${cs.title})`);
      });
    });

    uploadedSessionUrls.forEach((item) => {
      if (!map.has(item.url)) {
        map.set(item.url, item);
      }
    });

    storedMedia.forEach((item) => {
      const existing = map.get(item.url);
      if (existing) {
        existing.storagePath = item.storagePath;
        existing.sizeBytes = item.sizeBytes;
        existing.createdAt = item.createdAt;
      } else {
        map.set(item.url, {
          url: item.url,
          kind: item.folder === 'videos' ? 'video' : 'image',
          source: 'Unassigned storage asset',
          usageCount: 0,
          storagePath: item.storagePath,
          sizeBytes: item.sizeBytes,
          createdAt: item.createdAt,
        });
      }
    });

    return Array.from(map.values());
  }, [siteData, uploadedSessionUrls, storedMedia]);

  const filteredMedia = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trackedMedia.filter((item) => {
      if (filterKind !== 'all' && item.kind !== filterKind) return false;
      if (!q) return true;
      return item.url.toLowerCase().includes(q) || item.source.toLowerCase().includes(q);
    });
  }, [trackedMedia, filterKind, searchQuery]);

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsUploading(false);
    setUploadPercent(0);
    setUploadStatus(null);
    setUploadError('Upload cancelled.');
  };

  const handleUploadAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setUploadError(null);
    setUploadPercent(5);
    setUploadStatus(`Validating ${file.name}...`);

    try {
      const check = validateMediaUploadFile(file, {
        fileName: file.name,
        folder: 'auto',
        contentType: file.type,
      });

      setIsUploading(true);
      const res = await uploadCmsMediaFile(file, {
        fileName: file.name,
        folder: 'auto',
        contentType: check.contentType,
        authHeaders: getCmsAuthHeaders(),
        signal: controller.signal,
        onProgress: (pct, stage) => {
          setUploadPercent(pct);
          setUploadStatus(`${stage} (${pct}%)`);
        },
      });

      setUploadedSessionUrls((prev) => [
        {
          url: res.url,
          kind: check.kind,
          source: `Uploaded in Media Library (${formatBytesCompact(file.size)})`,
        },
        ...prev,
      ]);
      setUploadPercent(100);
      setUploadStatus(`Uploaded successfully (${formatBytesCompact(file.size)}): ${res.url}`);
      void refreshStoredMedia();
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload asset.');
      setUploadStatus(null);
      setUploadPercent(0);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl((curr) => (curr === url ? null : curr)), 2000);
    } catch {
      setCopiedUrl(url);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
            Assets &amp; Storage
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Media Library
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Browse all tracked website visuals and upload validated images (JPG, PNG, WebP, AVIF up to 15 MB) or videos (MP4, M4V, MOV, WebM, MKV, AVI, OGV up to 50 MB).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white transition ${
              isUploading
                ? 'bg-[#1D4ED8] opacity-80 cursor-wait'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer'
            }`}
          >
            {isUploading ? (
              <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-4" aria-hidden="true" />
            )}
            <span>{isUploading ? `Uploading ${uploadPercent}%` : 'Upload Media Asset'}</span>
            <input
              type="file"
              disabled={isUploading}
              accept={MEDIA_FILE_INPUT_ACCEPT}
              onChange={handleUploadAsset}
              className="sr-only"
            />
          </label>
          {isUploading && (
            <button
              type="button"
              onClick={handleCancelUpload}
              className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-red-500/20 px-3 min-h-[44px] text-xs font-semibold text-white/80 hover:text-red-200 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
        <span>{isLoadingStorage ? 'Scanning storage…' : `${storedMedia.length} stored assets inventoried`}</span>
        <span aria-hidden="true">·</span>
        <span>{trackedMedia.filter((item) => (item.usageCount || 0) === 0).length} unassigned assets</span>
        <span aria-hidden="true">·</span>
        <span>Metadata and safe trash controls appear for files stored in the CMS media bucket.</span>
      </div>

      {isUploading && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-[#38BDF8] transition-all duration-200"
            style={{ width: `${Math.max(6, uploadPercent)}%` }}
          />
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-200"
        >
          <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      )}

      {uploadStatus && !uploadError && (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-200 break-all"
        >
          {uploadStatus}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 min-w-0 max-w-md">
          <Search
            className="size-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by project, section, or URL..."
            aria-label="Search media assets"
            className="w-full min-w-0 rounded-lg border border-white/15 bg-[#10141D] pl-9 pr-3.5 py-2 min-h-[44px] text-sm text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(['all', 'image', 'video'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setFilterKind(kind)}
              className={`rounded-lg px-3.5 py-2 min-h-[44px] text-xs font-semibold capitalize transition cursor-pointer ${
                filterKind === kind
                  ? 'bg-[#2563EB] text-white'
                  : 'border border-white/10 bg-[#10141D] text-[#CBD5E1] hover:text-white'
              }`}
            >
              {kind === 'all' ? `All (${trackedMedia.length})` : `${kind}s`}
            </button>
          ))}
        </div>
      </div>

      {/* Media Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMedia.map((item) => {
          const isCopied = copiedUrl === item.url;
          return (
            <article
              key={item.url}
              className="rounded-xl border border-white/10 bg-[#10141D] overflow-hidden flex flex-col min-w-0"
            >
              <div className="aspect-[16/10] w-full bg-black/70 overflow-hidden flex items-center justify-center">
                {item.kind === 'video' ? (
                  <video
                    src={item.url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={item.url}
                    alt={item.source}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8]">
                    {item.kind === 'video' ? (
                      <Film className="size-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="uppercase">{item.kind}</span>
                  </div>
                  <p className="text-sm font-semibold text-white truncate" title={item.source}>
                    {item.source}
                  </p>
                  <p className="text-xs text-[#94A3B8] truncate" title={item.url}>
                    {item.url}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {item.sizeBytes ? `${formatBytesCompact(item.sizeBytes)} · ` : ''}
                    {(item.usageCount || 0) > 0
                      ? `Used in ${item.usageCount} content field${item.usageCount === 1 ? '' : 's'}`
                      : 'Not assigned to website content'}
                  </p>
                  {item.createdAt && (
                    <p className="text-[11px] text-[#64748B]">
                      Uploaded {new Date(item.createdAt).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyUrl(item.url);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 min-h-[40px] text-xs font-semibold text-white transition cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="size-3.5 text-emerald-400" aria-hidden="true" />
                        <span>URL Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" aria-hidden="true" />
                        <span>Copy Asset URL</span>
                      </>
                    )}
                  </button>
                  {item.storagePath && (item.usageCount || 0) === 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm('Move this unassigned asset to trash?')) return;
                        try {
                          await moveCmsMediaToTrash(item.storagePath!);
                          setUploadError(null);
                          setUploadStatus('Asset moved to trash.');
                          await refreshStoredMedia();
                        } catch (err) {
                          setUploadError(err instanceof Error ? err.message : 'Unable to trash asset.');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/5 hover:bg-red-500/10 px-3 py-2 min-h-[40px] text-xs font-semibold text-red-200 transition"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Move Unused Asset to Trash
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
