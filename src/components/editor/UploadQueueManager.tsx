import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileWarning,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import {
  PauseUploadError,
  applyMimeExtensionToFileName,
  checkBrowserVideoPlaybackCompatibility,
  computeFullFileSha256,
  dataUrlToBlob,
  formatBytesCompact,
  IMAGE_FILE_INPUT_ACCEPT,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_BYTES,
  MEDIA_FILE_INPUT_ACCEPT,
  TUS_CHUNK_SIZE_BYTES,
  VIDEO_FILE_INPUT_ACCEPT,
  uploadCmsMediaFile,
  validateMediaFileSignature,
  validateMediaUploadFile,
  type MediaUploadFolder,
} from '../../lib/mediaUpload.ts';
import {
  findDuplicateMediaByHash,
  readImageDimensionsFromBlob,
  readVideoMetadataFromBlob,
  recordUploadedMediaAsset,
  type CmsMediaCatalogItem,
  type RecordUploadedMediaAssetParams,
} from '../../lib/cmsMediaLibrary.ts';
import { processMediaUpload } from '../../utils/mediaCompressor.ts';

export type QueueUploadStatus =
  | 'hashing'
  | 'duplicate_prompt'
  | 'uploading'
  | 'paused'
  | 'completed'
  | 'reused'
  | 'failed'
  | 'cancelled';

export interface UploadQueueEntry {
  id: string;
  file: File;
  fileName: string;
  kind: 'image' | 'video';
  sizeBytes: number;
  status: QueueUploadStatus;
  progress: number;
  stage: string;
  sha256Hash?: string;
  duplicateMatch?: CmsMediaCatalogItem | null;
  uploadedUrl?: string;
  playbackWarning?: string | null;
  errorMessage?: string | null;
  catalogWarning?: string | null;
  pendingCatalogRecord?: RecordUploadedMediaAssetParams | null;
  retryingCatalog?: boolean;
}

interface UploadQueueManagerProps {
  existingCatalog: CmsMediaCatalogItem[];
  acceptMode?: 'all' | 'images' | 'videos';
  defaultFolder?: MediaUploadFolder | 'auto';
  isCoverUpload?: boolean;
  onUploadCompleted?: () => void;
  onAssetReady?: (result: {
    url: string;
    fileName: string;
    kind: 'image' | 'video';
    reused: boolean;
  }) => void;
}

export const UploadQueueManager: React.FC<UploadQueueManagerProps> = ({
  existingCatalog,
  acceptMode = 'all',
  defaultFolder = 'auto',
  isCoverUpload = false,
  onUploadCompleted,
  onAssetReady,
}) => {
  const { getCmsAuthHeaders } = useSiteContent();
  const [queue, setQueue] = useState<UploadQueueEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [optimizeLargeImages, setOptimizeLargeImages] = useState(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllersRef = useRef<Record<string, AbortController>>({});
  const pauseFlagsRef = useRef<Record<string, boolean>>({});
  const catalogRef = useRef<CmsMediaCatalogItem[]>(existingCatalog);
  catalogRef.current = existingCatalog;

  const acceptString =
    acceptMode === 'images'
      ? IMAGE_FILE_INPUT_ACCEPT
      : acceptMode === 'videos'
      ? VIDEO_FILE_INPUT_ACCEPT
      : MEDIA_FILE_INPUT_ACCEPT;

  const updateEntry = (id: string, patch: Partial<UploadQueueEntry>) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const executeUploadForEntry = async (
    entry: UploadQueueEntry,
    options?: { skipDuplicateCheck?: boolean }
  ) => {
    const controller = new AbortController();
    abortControllersRef.current[entry.id] = controller;
    pauseFlagsRef.current[entry.id] = false;

    try {
      updateEntry(entry.id, {
        status: 'hashing',
        progress: 2,
        stage: 'Validating & checking duplicates',
        errorMessage: null,
      });

      const validated = validateMediaUploadFile(entry.file, {
        fileName: entry.fileName,
        folder: defaultFolder,
        contentType: entry.file.type,
      });
      await validateMediaFileSignature(entry.file, validated);

      let uploadBlob: Blob = entry.file;
      let uploadName = entry.fileName;
      let uploadMime = validated.contentType;
      let metaWidth: number | null = null;
      let metaHeight: number | null = null;
      let metaRatio: string | null = null;
      let metaDuration: number | null = null;

      if (validated.kind === 'image') {
        const imgMeta = await readImageDimensionsFromBlob(entry.file);
        if (imgMeta) {
          metaWidth = imgMeta.width;
          metaHeight = imgMeta.height;
          metaRatio = imgMeta.aspectRatio;
        }
        if (optimizeLargeImages) {
          try {
            const processed = await processMediaUpload(entry.file, 1600, 1600, 0.84);
            if (processed.dataUrl && processed.type === 'image') {
              uploadBlob = dataUrlToBlob(processed.dataUrl);
              uploadMime = uploadBlob.type || validated.contentType;
              uploadName = applyMimeExtensionToFileName(entry.fileName, uploadMime);
              const postMeta = await readImageDimensionsFromBlob(uploadBlob);
              if (postMeta) {
                metaWidth = postMeta.width;
                metaHeight = postMeta.height;
                metaRatio = postMeta.aspectRatio;
              }
            }
          } catch {
            // Keep original validated image if canvas optimization is skipped
          }
        }
      } else {
        const vidMeta = await readVideoMetadataFromBlob(entry.file);
        if (vidMeta) {
          metaWidth = vidMeta.width || null;
          metaHeight = vidMeta.height || null;
          metaRatio = vidMeta.aspectRatio;
          metaDuration = vidMeta.durationSeconds;
        }
      }

      const sha256Hash = await computeFullFileSha256(uploadBlob, {
        signal: controller.signal,
        onProgress: (hashed, total) => {
          const pct = Math.max(2, Math.min(8, Math.round((hashed / Math.max(1, total)) * 6) + 2));
          updateEntry(entry.id, {
            progress: pct,
            stage: `Hashing (${Math.round((hashed / Math.max(1, total)) * 100)}%)`,
          });
        },
      });

      const duplicate = !options?.skipDuplicateCheck
        ? findDuplicateMediaByHash(catalogRef.current, sha256Hash)
        : null;

      if (duplicate) {
        updateEntry(entry.id, {
          status: 'duplicate_prompt',
          progress: 10,
          stage: `Duplicate detected (${duplicate.displayName})`,
          sha256Hash,
          duplicateMatch: duplicate,
        });
        return;
      }

      const compat =
        validated.kind === 'video'
          ? checkBrowserVideoPlaybackCompatibility(validated.ext, uploadMime)
          : { warning: null };

      updateEntry(entry.id, {
        status: 'uploading',
        progress: 10,
        stage: 'Starting upload',
        sha256Hash,
        playbackWarning: compat.warning,
      });

      const result = await uploadCmsMediaFile(uploadBlob, {
        fileName: uploadName,
        folder: defaultFolder,
        contentType: uploadMime,
        authHeaders: getCmsAuthHeaders(),
        signal: controller.signal,
        isPauseRequested: () => Boolean(pauseFlagsRef.current[entry.id]),
        sha256Hash,
        onProgress: (percent, stage) => {
          updateEntry(entry.id, {
            status: 'uploading',
            progress: percent,
            stage,
          });
        },
      });

      if (!result.url || result.url.startsWith('blob:')) {
        throw new Error('Upload finished without a permanent media URL.');
      }

      const catalogPayload: RecordUploadedMediaAssetParams = {
        storagePath: result.storagePath,
        publicUrl: result.url,
        fileName: uploadName,
        displayName: uploadName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        mediaKind: validated.kind,
        mimeType: uploadMime,
        sizeBytes: result.sizeBytes,
        width: metaWidth,
        height: metaHeight,
        aspectRatio: metaRatio,
        durationSeconds: metaDuration,
        sha256Hash,
        isCoverAsset: isCoverUpload || defaultFolder === 'posters',
        authHeaders: getCmsAuthHeaders(),
      };

      let catalogSyncWarning: string | null = null;
      try {
        await recordUploadedMediaAsset(catalogPayload);
      } catch (catalogErr: any) {
        catalogSyncWarning =
          catalogErr?.message ||
          'File uploaded to Storage, but catalog registration failed.';
      }

      updateEntry(entry.id, {
        status: 'completed',
        progress: 100,
        stage: catalogSyncWarning
          ? 'Uploaded to Storage (Catalog sync pending)'
          : 'Saved to Media Library',
        uploadedUrl: result.url,
        playbackWarning: result.playbackWarning || compat.warning,
        catalogWarning: catalogSyncWarning,
        pendingCatalogRecord: catalogSyncWarning ? catalogPayload : null,
      });

      onAssetReady?.({
        url: result.url,
        fileName: uploadName,
        kind: validated.kind,
        reused: false,
      });
      onUploadCompleted?.();
    } catch (err: any) {
      if (err instanceof PauseUploadError || err?.name === 'PauseUploadError') {
        updateEntry(entry.id, {
          status: 'paused',
          stage: 'Paused — click Resume to continue from saved chunk',
        });
        return;
      }
      if (err?.name === 'AbortError' || /cancelled/i.test(err?.message || '')) {
        updateEntry(entry.id, {
          status: 'cancelled',
          progress: 0,
          stage: 'Cancelled',
        });
        return;
      }
      updateEntry(entry.id, {
        status: 'failed',
        stage: 'Upload failed',
        errorMessage: err?.message || 'Upload failed unexpectedly.',
      });
    } finally {
      delete abortControllersRef.current[entry.id];
    }
  };

  const enqueueFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const newEntries: UploadQueueEntry[] = files.map((file) => {
      let inferredKind: 'image' | 'video' = 'image';
      try {
        const v = validateMediaUploadFile(file, {
          fileName: file.name,
          folder: defaultFolder,
          contentType: file.type,
        });
        inferredKind = v.kind;
      } catch {
        inferredKind = file.type.startsWith('video/') ? 'video' : 'image';
      }
      return {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        fileName: file.name,
        kind: inferredKind,
        sizeBytes: file.size,
        status: 'hashing',
        progress: 0,
        stage: 'Queued',
      };
    });

    setQueue((prev) => [...newEntries, ...prev]);

    for (const entry of newEntries) {
      void executeUploadForEntry(entry);
    }
  };

  const handlePause = (entry: UploadQueueEntry) => {
    pauseFlagsRef.current[entry.id] = true;
    abortControllersRef.current[entry.id]?.abort();
  };

  const handleCancel = (entry: UploadQueueEntry) => {
    pauseFlagsRef.current[entry.id] = false;
    abortControllersRef.current[entry.id]?.abort();
    updateEntry(entry.id, {
      status: 'cancelled',
      progress: 0,
      stage: 'Cancelled',
    });
  };

  const handleReuseDuplicate = (entry: UploadQueueEntry) => {
    const match = entry.duplicateMatch;
    if (!match) return;
    updateEntry(entry.id, {
      status: 'reused',
      progress: 100,
      stage: `Reused existing asset (${match.displayName})`,
      uploadedUrl: match.publicUrl,
      duplicateMatch: match,
    });
    onAssetReady?.({
      url: match.publicUrl,
      fileName: match.displayName,
      kind: match.mediaKind,
      reused: true,
    });
  };

  const handleRetryCatalogSave = async (entry: UploadQueueEntry) => {
    if (!entry.pendingCatalogRecord || entry.retryingCatalog) return;
    updateEntry(entry.id, { retryingCatalog: true });
    try {
      await recordUploadedMediaAsset({
        ...entry.pendingCatalogRecord,
        authHeaders: getCmsAuthHeaders(),
      });
      updateEntry(entry.id, {
        retryingCatalog: false,
        catalogWarning: null,
        pendingCatalogRecord: null,
        stage: 'Saved to Media Library',
      });
      onUploadCompleted?.();
    } catch (err: any) {
      updateEntry(entry.id, {
        retryingCatalog: false,
        catalogWarning: err?.message || 'Catalog registration retry failed.',
      });
    }
  };

  const activeCount = queue.filter((q) => ['hashing', 'uploading', 'paused'].includes(q.status)).length;
  const overallProgress =
    queue.length > 0
      ? Math.round(queue.reduce((sum, item) => sum + item.progress, 0) / queue.length)
      : 0;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
          isDragging
            ? 'border-[#2563EB] bg-[#2563EB]/10'
            : 'border-white/15 bg-[#10141D] hover:border-white/30'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={acceptString}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              enqueueFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <Upload className="size-8 mx-auto text-[#38BDF8] mb-2.5" />
        <p className="font-display text-sm font-semibold text-white">
          Drag & drop files here or select multiple assets
        </p>
        <p className="mt-1 text-xs text-[#94A3B8]">
          Images up to {Math.round(MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024))} MB (JPG, PNG, WebP, AVIF) ·
          Videos up to {Math.round(MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024))} MB (MP4 H.264/AAC or WebM recommended; MOV/M4V/MKV supported)
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow cursor-pointer transition"
          >
            <Upload className="size-3.5" />
            Choose Files to Upload
          </button>

          {acceptMode !== 'videos' && (
            <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={optimizeLargeImages}
                onChange={(e) => setOptimizeLargeImages(e.target.checked)}
                className="accent-[#2563EB] rounded"
              />
              <span>Auto-optimize large photos to WebP</span>
            </label>
          )}
        </div>
      </div>

      {queue.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0D1119] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-semibold text-white">
                Upload Queue ({queue.length} {queue.length === 1 ? 'file' : 'files'})
              </span>
              {activeCount > 0 && (
                <span className="font-mono text-[#38BDF8]">{overallProgress}% total</span>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                setQueue((prev) =>
                  prev.filter((item) => ['hashing', 'uploading', 'paused', 'duplicate_prompt'].includes(item.status))
                )
              }
              className="text-[11px] text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Clear finished
            </button>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {queue.map((item) => {
              const isChunkedResumable = item.sizeBytes > TUS_CHUNK_SIZE_BYTES;
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-white/10 bg-[#141923] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-white truncate">{item.fileName}</p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {formatBytesCompact(item.sizeBytes)} · {item.stage}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.status === 'uploading' && isChunkedResumable && (
                        <button
                          type="button"
                          onClick={() => handlePause(item)}
                          title="Pause upload"
                          className="rounded border border-white/15 bg-white/5 hover:bg-white/10 px-2 py-1 text-[11px] text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Pause className="size-3" /> Pause
                        </button>
                      )}
                      {item.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() => void executeUploadForEntry(item, { skipDuplicateCheck: true })}
                          className="rounded bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-[11px] text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="size-3" /> Resume
                        </button>
                      )}
                      {(item.status === 'uploading' || item.status === 'hashing' || item.status === 'paused') && (
                        <button
                          type="button"
                          onClick={() => handleCancel(item)}
                          title="Cancel upload"
                          className="rounded border border-white/15 bg-white/5 hover:bg-red-500/20 px-2 py-1 text-[11px] text-red-300 flex items-center gap-1 cursor-pointer"
                        >
                          <X className="size-3" /> Cancel
                        </button>
                      )}
                      {(item.status === 'failed' || item.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => void executeUploadForEntry(item)}
                          className="rounded bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-[11px] text-white flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="size-3" /> Retry
                        </button>
                      )}
                      {['completed', 'reused', 'failed', 'cancelled'].includes(item.status) && (
                        <button
                          type="button"
                          onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                          aria-label="Dismiss queue item"
                          className="rounded p-1 text-[#94A3B8] hover:text-white cursor-pointer"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {['hashing', 'uploading', 'paused'].includes(item.status) && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/60">
                      <div
                        className={`h-full transition-all duration-300 ${
                          item.status === 'paused' ? 'bg-amber-400' : 'bg-[#2563EB]'
                        }`}
                        style={{ width: `${Math.max(4, item.progress)}%` }}
                      />
                    </div>
                  )}

                  {item.status === 'duplicate_prompt' && item.duplicateMatch && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-amber-200">
                        <Copy className="size-4 shrink-0" />
                        <span>
                          Identical SHA-256 asset already exists:{' '}
                          <strong className="text-white">{item.duplicateMatch.displayName}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReuseDuplicate(item)}
                          className="rounded bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Reuse Existing
                        </button>
                        <button
                          type="button"
                          onClick={() => void executeUploadForEntry(item, { skipDuplicateCheck: true })}
                          className="rounded border border-white/20 bg-white/5 hover:bg-white/15 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                        >
                          Upload Copy Anyway
                        </button>
                      </div>
                    </div>
                  )}

                  {item.status === 'completed' || item.status === 'reused' ? (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-300">
                      <CheckCircle2 className="size-3.5 shrink-0" />
                      <span>{item.stage}</span>
                    </div>
                  ) : null}

                  {item.playbackWarning && (
                    <div className="flex items-start gap-2 rounded border border-amber-400/25 bg-amber-400/10 p-2 text-[11px] text-amber-200">
                      <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
                      <span>{item.playbackWarning}</span>
                    </div>
                  )}

                  {item.catalogWarning && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/35 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <AlertTriangle className="size-3.5 shrink-0 mt-0.5 text-amber-400" />
                        <span>{item.catalogWarning}</span>
                      </div>
                      {item.pendingCatalogRecord && (
                        <button
                          type="button"
                          disabled={item.retryingCatalog}
                          onClick={() => void handleRetryCatalogSave(item)}
                          className="rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2 py-1 text-[10px] font-semibold text-white cursor-pointer disabled:opacity-60"
                        >
                          {item.retryingCatalog ? 'Retrying...' : 'Retry Catalog Save'}
                        </button>
                      )}
                    </div>
                  )}

                  {item.errorMessage && (
                    <div className="flex items-start gap-2 rounded border border-red-500/30 bg-red-500/10 p-2 text-[11px] text-red-200">
                      <FileWarning className="size-3.5 shrink-0 mt-0.5" />
                      <span>{item.errorMessage}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
