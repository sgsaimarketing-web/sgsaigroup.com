import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Film, ArrowUp, ArrowDown, Trash2, Upload, RefreshCw, AlertCircle } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { ShowreelAdminManager } from '../components/editor/ShowreelAdminManager.tsx';
import {
  applyMimeExtensionToFileName,
  IMAGE_FILE_INPUT_ACCEPT,
  MAX_VIDEO_UPLOAD_MB,
  uploadCmsMediaFile,
  uploadDataUrlAsset,
  validateMediaFileSignature,
  validateMediaUploadFile,
} from '../lib/mediaUpload.ts';
import { processMediaUpload } from '../utils/mediaCompressor.ts';
import {
  readImageDimensionsFromBlob,
  recordUploadedMediaAsset,
  type RecordUploadedMediaAssetParams,
} from '../lib/cmsMediaLibrary.ts';
import { isImageAssetUrl, isVideoAssetUrl } from '../utils/responsiveMedia.ts';
import { MediaAssetPickerModal } from '../components/editor/MediaAssetPickerModal.tsx';

export const AdminShowreelPage: React.FC = () => {
  const { siteData, updateHero, getCmsAuthHeaders } = useSiteContent();
  const [selectedPreviewIndex, setSelectedPreviewIndex] = useState(0);
  const [uploadingPosterId, setUploadingPosterId] = useState<string | null>(null);
  const [pickerTrackId, setPickerTrackId] = useState<string | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [catalogWarning, setCatalogWarning] = useState<string | null>(null);
  const [pendingCatalogRecord, setPendingCatalogRecord] =
    useState<RecordUploadedMediaAssetParams | null>(null);
  const [retryingCatalog, setRetryingCatalog] = useState(false);

  const manualVideos = useMemo(
    () => (Array.isArray(siteData.hero.showreelVideos) ? siteData.hero.showreelVideos : []),
    [siteData.hero.showreelVideos]
  );

  const masterSrc = useMemo(() => {
    if (siteData.hero.showreelVideo && isVideoAssetUrl(siteData.hero.showreelVideo)) {
      return siteData.hero.showreelVideo;
    }
    if (siteData.hero.backgroundVideo && isVideoAssetUrl(siteData.hero.backgroundVideo)) {
      return siteData.hero.backgroundVideo;
    }
    return '/assets/nira-loop.mp4';
  }, [siteData.hero.showreelVideo, siteData.hero.backgroundVideo]);

  const masterPoster = useMemo(() => {
    if (siteData.hero.backgroundImage && isImageAssetUrl(siteData.hero.backgroundImage)) {
      return siteData.hero.backgroundImage;
    }
    return '/assets/work/cinema-camera.jpg';
  }, [siteData.hero.backgroundImage]);

  const allPreviewTracks = useMemo(() => {
    const items = [
      {
        id: 'master-reel',
        label: siteData.hero.niraBadge?.title || 'Agency Reel',
        title: `${siteData.config.brandName} · Agency Showreel`,
        videoUrl: masterSrc,
        posterUrl: masterPoster,
        published: true,
        source: 'Master Reel',
      },
    ];

    manualVideos.forEach((v, idx) => {
      items.push({
        id: v.id,
        label: v.label || `Reel ${idx + 1}`,
        title: v.title || `Showreel Video ${idx + 1}`,
        videoUrl: v.videoUrl,
        posterUrl: v.posterUrl && isImageAssetUrl(v.posterUrl) ? v.posterUrl : masterPoster,
        published: v.published !== false,
        source: 'Custom Playlist',
      });
    });

    siteData.caseStudies.forEach((cs) => {
      if (cs.hasVideo && cs.videoUrl && isVideoAssetUrl(cs.videoUrl)) {
        items.push({
          id: cs.id,
          label: cs.sector?.split(' ')[0] || cs.title.split(' ')[0],
          title: cs.title,
          videoUrl: cs.videoUrl,
          posterUrl: cs.posterUrl || cs.coverImage || masterPoster,
          published: true,
          source: 'Portfolio Video',
        });
      }
    });

    return items;
  }, [siteData.hero.niraBadge, siteData.config.brandName, masterSrc, masterPoster, manualVideos, siteData.caseStudies]);

  const safeIdx = selectedPreviewIndex < allPreviewTracks.length ? selectedPreviewIndex : 0;
  const activePreview = allPreviewTracks[safeIdx] || allPreviewTracks[0];

  const handleTogglePublished = (id: string) => {
    const next = manualVideos.map((v) =>
      v.id === id ? { ...v, published: v.published === false } : v
    );
    updateHero({ showreelVideos: next });
  };

  const handleUpdateField = (
    id: string,
    patch: { title?: string; label?: string; subtitle?: string; posterUrl?: string }
  ) => {
    const next = manualVideos.map((v) => (v.id === id ? { ...v, ...patch } : v));
    updateHero({ showreelVideos: next });
  };

  const handleMove = (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= manualVideos.length) return;
    const next = [...manualVideos];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    updateHero({ showreelVideos: next });
  };

  const handleDelete = (id: string) => {
    updateHero({ showreelVideos: manualVideos.filter((v) => v.id !== id) });
    setSelectedPreviewIndex(0);
  };

  const handleUploadTrackPoster = async (
    id: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrackError(null);
    setUploadingPosterId(id);
    try {
      const preflight = validateMediaUploadFile(file, {
        fileName: file.name,
        folder: 'posters',
        contentType: file.type,
      });
      await validateMediaFileSignature(file, preflight);

      let compressed: { dataUrl: string; format: string } | null = null;
      try {
        compressed = await processMediaUpload(file, 1600, 1600, 0.84);
      } catch {
        compressed = null;
      }

      const uploaded = compressed
        ? await uploadDataUrlAsset(compressed.dataUrl, {
            fileName: applyMimeExtensionToFileName(`showreel-poster-${file.name}`, compressed.format),
            folder: 'posters',
            authHeaders: getCmsAuthHeaders(),
          })
        : await uploadCmsMediaFile(file, {
            fileName: file.name,
            folder: 'posters',
            contentType: file.type || preflight.contentType,
            authHeaders: getCmsAuthHeaders(),
          });
      handleUpdateField(id, { posterUrl: uploaded.url });
      setCatalogWarning(null);
      setPendingCatalogRecord(null);

      const posterDims = await readImageDimensionsFromBlob(file);
      const catalogParams: RecordUploadedMediaAssetParams = {
        storagePath: uploaded.storagePath,
        publicUrl: uploaded.url,
        fileName: file.name,
        displayName: file.name.replace(/\.[^.]+$/, ''),
        mediaKind: 'image',
        mimeType: compressed?.format || file.type || preflight.contentType,
        sizeBytes: uploaded.sizeBytes,
        width: posterDims?.width || null,
        height: posterDims?.height || null,
        sha256Hash: uploaded.sha256Hash || null,
        isCoverAsset: true,
        authHeaders: getCmsAuthHeaders(),
      };
      try {
        await recordUploadedMediaAsset(catalogParams);
      } catch (catalogErr: unknown) {
        setPendingCatalogRecord(catalogParams);
        setCatalogWarning(
          catalogErr instanceof Error
            ? catalogErr.message
            : 'Poster uploaded to Storage, but catalog registration failed.'
        );
      }
    } catch (err: unknown) {
      setTrackError(err instanceof Error ? err.message : 'Unable to upload track poster.');
    } finally {
      setUploadingPosterId(null);
      e.target.value = '';
    }
  };

  const handleRetryCatalogRegistration = async () => {
    if (!pendingCatalogRecord || retryingCatalog) return;
    setRetryingCatalog(true);
    try {
      await recordUploadedMediaAsset({
        ...pendingCatalogRecord,
        authHeaders: getCmsAuthHeaders(),
      });
      setCatalogWarning(null);
      setPendingCatalogRecord(null);
    } catch (err: unknown) {
      setCatalogWarning(
        err instanceof Error ? err.message : 'Catalog registration retry failed.'
      );
    } finally {
      setRetryingCatalog(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
          Agency Showreel
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Showreel Management
        </h1>
        <p className="mt-1.5 text-sm text-[#94A3B8]">
          Upload MP4, M4V, MOV, WebM, MKV, AVI, or OGV showreel videos (up to {MAX_VIDEO_UPLOAD_MB} MB), edit playlist titles and cover posters, reorder custom tracks, and control public visibility. Existing reels remain intact.
        </p>
      </div>

      {/* Preview Stage */}
      {activePreview && (
        <div className="rounded-xl border border-white/10 bg-[#10141D] overflow-hidden">
          <div className="border-b border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Film className="size-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
              <span className="text-sm font-semibold text-white truncate">
                {activePreview.title}
              </span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-[#CBD5E1]">
                {activePreview.source}
              </span>
            </div>
            <span
              className={`text-xs font-medium ${
                activePreview.published ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {activePreview.published ? 'Visible on Public Showreel' : 'Hidden (Draft)'}
            </span>
          </div>

          <div className="aspect-[16/9] max-h-[420px] w-full bg-black">
            <video
              key={activePreview.id}
              src={activePreview.videoUrl}
              poster={activePreview.posterUrl}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full object-contain bg-black"
            />
          </div>

          <div className="border-t border-white/10 px-4 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {allPreviewTracks.map((track, idx) => (
              <button
                key={track.id}
                type="button"
                onClick={() => setSelectedPreviewIndex(idx)}
                className={`px-3 py-1.5 min-h-[40px] rounded-md text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  idx === safeIdx
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white/5 text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                }`}
              >
                {track.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Custom Playlist Item Metadata & Visibility Controls */}
      {manualVideos.length > 0 && (
        <section className="rounded-xl border border-white/10 bg-[#10141D] p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-white">
            Custom Showreel Tracks ({manualVideos.length})
          </h2>
          {catalogWarning && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200"
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-400" />
                <span>{catalogWarning}</span>
              </div>
              {pendingCatalogRecord && (
                <button
                  type="button"
                  disabled={retryingCatalog}
                  onClick={() => void handleRetryCatalogRegistration()}
                  className="rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  {retryingCatalog ? 'Retrying...' : 'Retry Catalog Registration'}
                </button>
              )}
            </div>
          )}

          {trackError && (
            <div
              role="alert"
              className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200"
            >
              {trackError}
            </div>
          )}
          <div className="space-y-4">
            {manualVideos.map((item, idx) => {
              const isPublished = item.published !== false;
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-white/10 bg-black/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      Track 0{idx + 1} · {item.title}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePublished(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 min-h-[38px] text-xs font-semibold transition cursor-pointer ${
                          isPublished
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200'
                            : 'border-amber-500/30 bg-amber-500/15 text-amber-200'
                        }`}
                      >
                        {isPublished ? (
                          <Eye className="size-3.5" aria-hidden="true" />
                        ) : (
                          <EyeOff className="size-3.5" aria-hidden="true" />
                        )}
                        <span>{isPublished ? 'Published' : 'Unpublished'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 'up')}
                        disabled={idx === 0}
                        aria-label={`Move ${item.title} up`}
                        className="inline-flex size-9 items-center justify-center rounded-md border border-white/10 text-[#CBD5E1] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 'down')}
                        disabled={idx === manualVideos.length - 1}
                        aria-label={`Move ${item.title} down`}
                        className="inline-flex size-9 items-center justify-center rounded-md border border-white/10 text-[#CBD5E1] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="inline-flex size-9 items-center justify-center rounded-md border border-red-500/30 text-red-400 hover:bg-red-500/15 cursor-pointer"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        Button Label
                      </label>
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) => handleUpdateField(item.id, { label: e.target.value })}
                        className="w-full min-w-0 rounded-md border border-white/15 bg-black/60 px-3 py-2 min-h-[40px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        Track Title
                      </label>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => handleUpdateField(item.id, { title: e.target.value })}
                        className="w-full min-w-0 rounded-md border border-white/15 bg-black/60 px-3 py-2 min-h-[40px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        Subtitle
                      </label>
                      <input
                        type="text"
                        value={item.subtitle || ''}
                        onChange={(e) => handleUpdateField(item.id, { subtitle: e.target.value })}
                        className="w-full min-w-0 rounded-md border border-white/15 bg-black/60 px-3 py-2 min-h-[40px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        Poster URL or Upload
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.posterUrl || ''}
                          onChange={(e) => handleUpdateField(item.id, { posterUrl: e.target.value })}
                          placeholder="/assets/nira-official.webp"
                          className="flex-1 min-w-0 rounded-md border border-white/15 bg-black/60 px-3 py-2 min-h-[40px] text-sm text-white focus:border-[#2563EB] focus:outline-none"
                        />
                        <label
                          className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-3 min-h-[40px] text-xs font-semibold text-white shrink-0 transition ${
                            uploadingPosterId === item.id ? 'opacity-70 cursor-wait' : 'cursor-pointer'
                          }`}
                        >
                          {uploadingPosterId === item.id ? (
                            <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="size-3.5" aria-hidden="true" />
                          )}
                          <span>{uploadingPosterId === item.id ? 'Saving...' : 'Upload'}</span>
                          <input
                            type="file"
                            disabled={uploadingPosterId === item.id}
                            accept={IMAGE_FILE_INPUT_ACCEPT}
                            onChange={(e) => {
                              void handleUploadTrackPoster(item.id, e);
                            }}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setPickerTrackId(item.id)}
                          className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-3 min-h-[40px] text-xs font-semibold text-[#38BDF8] shrink-0 cursor-pointer"
                        >
                          Library
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Upload & Add Video Form */}
      <div className="rounded-xl overflow-hidden border border-white/10">
        <ShowreelAdminManager
          allowInAdminPage={true}
          existingTrackSrcs={allPreviewTracks.map((t) => t.videoUrl)}
          manualVideos={manualVideos}
          onSwitchTrack={(idx) => setSelectedPreviewIndex(idx)}
          onCloseManager={() => {}}
        />
      </div>

      <MediaAssetPickerModal
        isOpen={pickerTrackId !== null}
        onClose={() => setPickerTrackId(null)}
        allowedKinds={['image']}
        title="Choose Showreel Poster from Media Library"
        onSelectAsset={(asset) => {
          if (pickerTrackId) {
            handleUpdateField(pickerTrackId, { posterUrl: asset.publicUrl });
          }
        }}
      />
    </div>
  );
};
