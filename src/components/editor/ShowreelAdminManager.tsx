import React, { useRef, useState } from 'react';
import {
  X,
  Plus,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import {
  applyMimeExtensionToFileName,
  formatBytesCompact,
  IMAGE_FILE_INPUT_ACCEPT,
  MAX_VIDEO_UPLOAD_MB,
  uploadCmsMediaFile,
  uploadDataUrlAsset,
  validateMediaFileSignature,
  validateMediaUploadFile,
  VIDEO_FILE_INPUT_ACCEPT,
} from '../../lib/mediaUpload.ts';
import { processMediaUpload } from '../../utils/mediaCompressor.ts';
import {
  readImageDimensionsFromBlob,
  readVideoMetadataFromBlob,
  recordUploadedMediaAsset,
  type RecordUploadedMediaAssetParams,
} from '../../lib/cmsMediaLibrary.ts';
import { isImageAssetUrl, isVideoAssetUrl } from '../../utils/responsiveMedia.ts';
import type { ShowreelVideoItem } from '../../data/siteContent.ts';
import { MediaAssetPickerModal } from './MediaAssetPickerModal.tsx';

interface ShowreelAdminManagerProps {
  existingTrackSrcs: string[];
  manualVideos: ShowreelVideoItem[];
  onSwitchTrack: (trackIndex: number) => void;
  onCloseManager: () => void;
  allowInAdminPage?: boolean;
}

export const ShowreelAdminManager: React.FC<ShowreelAdminManagerProps> = ({
  existingTrackSrcs,
  manualVideos,
  onSwitchTrack,
  onCloseManager,
  allowInAdminPage = false,
}) => {
  const { canUseEditor, isEditorOpen, updateHero, getCmsAuthHeaders } = useSiteContent();

  const [draftLabel, setDraftLabel] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftVideoUrl, setDraftVideoUrl] = useState('');
  const [draftPosterUrl, setDraftPosterUrl] = useState('');
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [managerError, setManagerError] = useState<string | null>(null);
  const [managerNotice, setManagerNotice] = useState<string | null>(null);
  const [catalogWarning, setCatalogWarning] = useState<string | null>(null);
  const [pendingCatalogRecord, setPendingCatalogRecord] =
    useState<RecordUploadedMediaAssetParams | null>(null);
  const [retryingCatalog, setRetryingCatalog] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'video' | 'poster' | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const tryRecordCatalogAsset = async (params: RecordUploadedMediaAssetParams) => {
    try {
      await recordUploadedMediaAsset(params);
      setCatalogWarning(null);
      setPendingCatalogRecord(null);
    } catch (err: unknown) {
      setPendingCatalogRecord(params);
      setCatalogWarning(
        err instanceof Error
          ? err.message
          : 'Media uploaded to Storage, but catalog registration failed.'
      );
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

  // Strict fail-closed gate: never mount/execute if session expired or not active CMS admin
  if (!canUseEditor || (!isEditorOpen && !allowInAdminPage)) return null;

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsUploadingVideo(false);
    setUploadProgress(0);
    setUploadStage('');
    setManagerError('Video upload cancelled.');
  };

  const handleUploadVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setManagerError(null);
    setManagerNotice(null);
    setUploadProgress(5);
    setUploadStage('Validating video file');

    let preflight;
    try {
      preflight = validateMediaUploadFile(file, {
        fileName: file.name,
        folder: 'videos',
        contentType: file.type,
      });
    } catch (err: unknown) {
      setManagerError(err instanceof Error ? err.message : 'Invalid video file.');
      setUploadProgress(0);
      setUploadStage('');
      e.target.value = '';
      return;
    }

    setIsUploadingVideo(true);
    try {
      const result = await uploadCmsMediaFile(file, {
        fileName: file.name,
        folder: 'videos',
        contentType: file.type || preflight.contentType,
        authHeaders: getCmsAuthHeaders(),
        signal: controller.signal,
        onProgress: (percent, stage) => {
          setUploadProgress(percent);
          setUploadStage(stage);
        },
      });
      const vidMeta = await readVideoMetadataFromBlob(file);
      await tryRecordCatalogAsset({
        storagePath: result.storagePath,
        publicUrl: result.url,
        fileName: file.name,
        displayName: file.name.replace(/\.[^.]+$/, ''),
        mediaKind: 'video',
        mimeType: file.type || preflight.contentType,
        sizeBytes: result.sizeBytes,
        width: vidMeta?.width || null,
        height: vidMeta?.height || null,
        aspectRatio: vidMeta?.aspectRatio || null,
        durationSeconds: vidMeta?.durationSeconds || null,
        sha256Hash: result.sha256Hash || null,
        isCoverAsset: false,
        authHeaders: getCmsAuthHeaders(),
      });

      setDraftVideoUrl(result.url);
      if (!draftTitle.trim()) {
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
        if (cleanName) {
          setDraftTitle(cleanName);
        }
      }
      const sizeLabel = formatBytesCompact(file.size);
      const baseNotice =
        result.provider === 'supabase'
          ? `Video (${sizeLabel}) uploaded to Supabase CDN. Enter a label and click Add to Showreel.`
          : `Video (${sizeLabel}) uploaded to server. Enter a label and click Add to Showreel.`;
      setManagerNotice(
        result.playbackWarning ? `${baseNotice} Note: ${result.playbackWarning}` : baseNotice
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to upload video file.';
      setManagerError(msg);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsUploadingVideo(false);
      e.target.value = '';
    }
  };

  const handleUploadPosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setManagerError(null);
    setManagerNotice(null);
    setIsUploadingPoster(true);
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
      const posterDims = await readImageDimensionsFromBlob(file);
      await tryRecordCatalogAsset({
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
      });

      setDraftPosterUrl(uploaded.url);
      setManagerNotice('Poster image uploaded to storage cleanly.');
    } catch (err: unknown) {
      setManagerError(err instanceof Error ? err.message : 'Unable to upload poster image.');
    } finally {
      setIsUploadingPoster(false);
      e.target.value = '';
    }
  };

  const handleAddManualVideo = (e: React.FormEvent) => {
    e.preventDefault();
    setManagerError(null);
    setManagerNotice(null);

    const videoUrl = draftVideoUrl.trim();
    if (!videoUrl) {
      setManagerError('Please enter a video URL/path or upload a video file (MP4, MOV, M4V, WebM, MKV, AVI, OGV).');
      return;
    }
    if (!isVideoAssetUrl(videoUrl)) {
      setManagerError('Please use a valid video asset URL ending in .mp4, .m4v, .mov, .webm, .mkv, .avi, or .ogv.');
      return;
    }
    if (existingTrackSrcs.includes(videoUrl)) {
      setManagerError('This video is already included in the showreel playlist.');
      return;
    }

    const posterUrl = draftPosterUrl.trim();
    if (posterUrl && !isImageAssetUrl(posterUrl)) {
      setManagerError('Optional poster cover must be a valid image (.webp, .avif, .jpg, .png).');
      return;
    }

    const nextIndex = manualVideos.length + 1;
    const title = draftTitle.trim() || `Showreel Feature ${nextIndex}`;
    const label = draftLabel.trim() || title.split(' ').slice(0, 2).join(' ') || `Reel ${nextIndex}`;
    const subtitle = draftSubtitle.trim();

    const newItem: ShowreelVideoItem = {
      id: `showreel-${Date.now()}`,
      label,
      title,
      ...(subtitle ? { subtitle } : {}),
      videoUrl,
      ...(posterUrl ? { posterUrl } : {}),
      published: true,
    };

    const nextList = [...manualVideos, newItem];
    updateHero({ showreelVideos: nextList });

    setDraftLabel('');
    setDraftTitle('');
    setDraftSubtitle('');
    setDraftVideoUrl('');
    setDraftPosterUrl('');
    setUploadProgress(0);
    setUploadStage('');
    setManagerNotice(`Added "${title}" to your showreel draft.`);
    onSwitchTrack(1 + manualVideos.length);
  };

  const handleMoveManualVideo = (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= manualVideos.length) return;
    const nextList = [...manualVideos];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(targetIdx, 0, moved);
    updateHero({ showreelVideos: nextList });
  };

  const handleRemoveManualVideo = (id: string) => {
    const nextList = manualVideos.filter((item) => item.id !== id);
    updateHero({ showreelVideos: nextList });
    onSwitchTrack(0);
  };

  return (
    <div className="border-t border-white/10 bg-[#0D1016] p-4 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="type-card-title text-white">Add Videos to Showreel</h3>
          <p className="mt-0.5 type-meta text-[#94A3B8]">
            Manually add video URLs or upload MP4, M4V, MOV, WebM, MKV, AVI, or OGV files (up to {MAX_VIDEO_UPLOAD_MB} MB) into your Showreel playlist.
          </p>
        </div>
        {!allowInAdminPage && (
          <button
            type="button"
            onClick={onCloseManager}
            aria-label="Close video manager"
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-md border border-white/10 text-[#94A3B8] hover:text-white hover:border-white/30 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {managerError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 type-meta text-red-300"
        >
          <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" />
          <span>{managerError}</span>
        </div>
      )}

      {catalogWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 p-3 type-meta text-amber-200"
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
              className="rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {retryingCatalog ? 'Retrying...' : 'Retry Catalog Registration'}
            </button>
          )}
        </div>
      )}

      {managerNotice && (
        <div
          role="status"
          className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 type-meta text-emerald-300"
        >
          {managerNotice}
        </div>
      )}

      <form onSubmit={handleAddManualVideo} className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="md:col-span-2">
          <label htmlFor="showreel-add-video-url" className="block type-label text-white mb-1.5">
            Video URL or Upload File *
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="showreel-add-video-url"
              type="text"
              value={draftVideoUrl}
              onChange={(e) => {
                setDraftVideoUrl(e.target.value);
                if (managerError) setManagerError(null);
              }}
              placeholder="/assets/work/my-video.mp4 or https://..."
              className="flex-1 min-w-0 rounded-md border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <label
                className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 min-h-[44px] type-btn text-white shrink-0 transition ${
                  isUploadingVideo
                    ? 'bg-[#1D4ED8] opacity-80 cursor-wait'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer'
                }`}
              >
                {isUploadingVideo ? (
                  <RefreshCw className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                <span>
                  {isUploadingVideo
                    ? `Uploading${uploadProgress ? ` ${uploadProgress}%` : '...'}`
                    : 'Upload Video'}
                </span>
                <input
                  type="file"
                  disabled={isUploadingVideo}
                  accept={VIDEO_FILE_INPUT_ACCEPT}
                  onChange={handleUploadVideoFile}
                  className="sr-only"
                />
              </label>
              {isUploadingVideo && (
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-red-500/20 px-3 min-h-[44px] text-xs font-semibold text-white/80 hover:text-red-200 cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={() => setPickerTarget('video')}
                className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-3 min-h-[44px] text-xs font-semibold text-[#38BDF8] cursor-pointer"
              >
                Library
              </button>
            </div>
          </div>
          {isUploadingVideo && (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#38BDF8] transition-all duration-200"
                  style={{ width: `${Math.max(6, uploadProgress)}%` }}
                />
              </div>
              {uploadStage && (
                <p className="type-meta text-[#38BDF8]">
                  {uploadStage} ({uploadProgress}%)
                </p>
              )}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="showreel-add-label" className="block type-label text-white mb-1.5">
            Button Label
          </label>
          <input
            id="showreel-add-label"
            type="text"
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            placeholder="e.g. Brand Reel"
            className="w-full min-w-0 rounded-md border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="showreel-add-title" className="block type-label text-white mb-1.5">
            Video Title
          </label>
          <input
            id="showreel-add-title"
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="e.g. SGS AI Group · Brand Film"
            className="w-full min-w-0 rounded-md border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="showreel-add-subtitle" className="block type-label text-white mb-1.5">
            Subtitle (Optional)
          </label>
          <input
            id="showreel-add-subtitle"
            type="text"
            value={draftSubtitle}
            onChange={(e) => setDraftSubtitle(e.target.value)}
            placeholder="Short project or campaign context"
            className="w-full min-w-0 rounded-md border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="showreel-add-poster" className="block type-label text-white mb-1.5">
            Poster Cover URL or Upload (Optional)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="showreel-add-poster"
              type="text"
              value={draftPosterUrl}
              onChange={(e) => setDraftPosterUrl(e.target.value)}
              placeholder="/assets/nira-official.webp"
              className="flex-1 min-w-0 rounded-md border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
            />
            <label
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-3 min-h-[44px] text-xs font-semibold text-white shrink-0 transition ${
                isUploadingPoster ? 'opacity-70 cursor-wait' : 'cursor-pointer'
              }`}
            >
              {isUploadingPoster ? (
                <RefreshCw className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>{isUploadingPoster ? 'Saving...' : 'Poster'}</span>
              <input
                type="file"
                disabled={isUploadingPoster}
                accept={IMAGE_FILE_INPUT_ACCEPT}
                onChange={handleUploadPosterFile}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerTarget('poster')}
              className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-3 min-h-[44px] text-xs font-semibold text-[#38BDF8] shrink-0 cursor-pointer"
            >
              Library
            </button>
          </div>
        </div>

        <div className="md:col-span-2 flex justify-end pt-1">
          <button
            type="submit"
            disabled={isUploadingVideo || isUploadingPoster}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 min-h-[44px] type-btn text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="size-4" />
            <span>Add to Showreel</span>
          </button>
        </div>
      </form>

      {manualVideos.length > 0 && (
        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <p className="type-eyebrow text-[#94A3B8]">
            Manually Added Showreel Videos ({manualVideos.length})
          </p>
          <div className="space-y-2">
            {manualVideos.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.03] px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="type-label text-white truncate">
                    {item.label} · {item.title}
                  </p>
                  <p className="type-meta text-[#94A3B8] truncate">{item.videoUrl}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMoveManualVideo(idx, 'up')}
                    disabled={idx === 0}
                    aria-label={`Move ${item.title} up`}
                    className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded border border-white/10 text-[#CBD5E1] hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveManualVideo(idx, 'down')}
                    disabled={idx === manualVideos.length - 1}
                    aria-label={`Move ${item.title} down`}
                    className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded border border-white/10 text-[#CBD5E1] hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveManualVideo(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded border border-red-500/30 text-red-400 hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <MediaAssetPickerModal
        isOpen={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        allowedKinds={pickerTarget === 'video' ? ['video'] : ['image']}
        title={pickerTarget === 'video' ? 'Choose Showreel Video' : 'Choose Showreel Poster'}
        onSelectAsset={(asset) => {
          if (pickerTarget === 'video') {
            setDraftVideoUrl(asset.publicUrl);
          } else {
            setDraftPosterUrl(asset.publicUrl);
          }
        }}
      />
    </div>
  );
};
