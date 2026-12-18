import React, { useState, useEffect, useRef } from 'react';
import { Camera, Sliders, Grid, RefreshCw, Check, Film, AlertCircle, Upload } from 'lucide-react';
import type { MediaAspectRatio, MediaCustomAspectRatio } from '../../data/siteContent.ts';
import {
  captureVideoFrameWithMetadata,
  computeTargetDimensionsForAspectRatio,
  extractFrameGrid,
  type ExtractedFrame,
} from '../../utils/videoFrameGrabber.ts';
import { uploadDataUrlAsset } from '../../lib/mediaUpload.ts';
import {
  formatAspectRatioLabel,
  recordUploadedMediaAsset,
  type RecordUploadedMediaAssetParams,
} from '../../lib/cmsMediaLibrary.ts';
import { getAspectRatioClass, getAspectRatioStyle } from '../../utils/responsiveMedia.ts';
import { useSiteContent } from '../../context/ContentContext.tsx';

interface VideoThumbnailPickerProps {
  videoUrl: string;
  currentPosterUrl?: string;
  defaultAspectRatio?: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  onSelectPoster: (posterDataUrl: string) => void;
  onRequestUploadPoster?: () => void;
}

const POSTER_ASPECT_OPTIONS: Array<{ value: MediaAspectRatio; label: string }> = [
  { value: '9:16', label: '9:16 Vertical' },
  { value: '16:9', label: '16:9 Widescreen' },
  { value: '4:5', label: '4:5 Portrait' },
  { value: '3:4', label: '3:4 Card' },
  { value: '4:3', label: '4:3 Landscape' },
  { value: '1:1', label: '1:1 Square' },
  { value: 'original', label: 'Original Video Ratio' },
];

export const VideoThumbnailPicker: React.FC<VideoThumbnailPickerProps> = ({
  videoUrl,
  currentPosterUrl,
  defaultAspectRatio = '9:16',
  customAspectRatio,
  onSelectPoster,
  onRequestUploadPoster,
}) => {
  const { getCmsAuthHeaders } = useSiteContent();
  const [activeTab, setActiveTab] = useState<'scrubber' | 'grid'>('scrubber');
  const [aspectRatio, setAspectRatio] = useState<MediaAspectRatio>(
    defaultAspectRatio === 'auto' ? '9:16' : defaultAspectRatio
  );
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(10);
  const [videoMeta, setVideoMeta] = useState<{
    width: number;
    height: number;
    ratioLabel: string | null;
  } | null>(null);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [gridFrames, setGridFrames] = useState<ExtractedFrame[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [catalogWarning, setCatalogWarning] = useState<string | null>(null);
  const [pendingCatalogRecord, setPendingCatalogRecord] =
    useState<RecordUploadedMediaAssetParams | null>(null);
  const [retryingCatalog, setRetryingCatalog] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isCrossOrigin = (() => {
    if (typeof window === 'undefined' || !/^https?:\/\//i.test(videoUrl)) return false;
    try {
      return new URL(videoUrl, window.location.origin).origin !== window.location.origin;
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    setGridFrames([]);
    setErrorMessage(null);
    setVideoMeta(null);
  }, [videoUrl]);

  useEffect(() => {
    if (defaultAspectRatio && defaultAspectRatio !== 'auto') {
      setAspectRatio(defaultAspectRatio);
    }
  }, [defaultAspectRatio]);

  const handleLoadedMetadata = () => {
    setErrorMessage(null);
    if (videoRef.current) {
      const d = videoRef.current.duration || 10;
      const w = videoRef.current.videoWidth || 0;
      const h = videoRef.current.videoHeight || 0;
      setDuration(d);
      setCurrentTime(Math.min(1, d / 2));
      videoRef.current.currentTime = Math.min(1, d / 2);
      if (w > 0 && h > 0) {
        setVideoMeta({ width: w, height: h, ratioLabel: formatAspectRatioLabel(w, h) });
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'grid' && gridFrames.length === 0 && videoUrl) {
      void loadGridFrames();
    }
  }, [activeTab, videoUrl, aspectRatio]);

  const loadGridFrames = async () => {
    if (!videoUrl) return;
    setIsExtracting(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const frames = await extractFrameGrid(videoUrl, 5, undefined, undefined, {
        aspectRatio,
        customAspectRatio,
      });
      setGridFrames(frames);
      if (frames.length === 0) {
        setErrorMessage(
          'Browser frame extraction is unavailable for this video codec or origin. Upload a custom poster image instead.'
        );
      }
    } catch (e: any) {
      setErrorMessage(
        e?.message ||
          'Browser frame extraction failed for this codec. Upload a custom poster image instead.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const persistCapturedPoster = async (
    dataUrl: string,
    label: string,
    dims?: { width?: number; height?: number }
  ): Promise<string> => {
    setCatalogWarning(null);
    setPendingCatalogRecord(null);
    const uploaded = await uploadDataUrlAsset(dataUrl, {
      fileName: `poster-${label.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      folder: 'posters',
      authHeaders: getCmsAuthHeaders(),
    });
    const mimeMatch = /^data:([^;,]+);/i.exec(dataUrl);
    const catalogParams: RecordUploadedMediaAssetParams = {
      storagePath: uploaded.storagePath,
      publicUrl: uploaded.url,
      fileName: `poster-${label.replace(/[^a-zA-Z0-9_-]/g, '_')}.webp`,
      displayName: `Video Frame Poster (${label})`,
      mediaKind: 'image',
      mimeType: mimeMatch?.[1] || 'image/webp',
      sizeBytes: uploaded.sizeBytes,
      width: dims?.width || null,
      height: dims?.height || null,
      aspectRatio: formatAspectRatioLabel(dims?.width, dims?.height) || aspectRatio,
      sha256Hash: uploaded.sha256Hash || null,
      isCoverAsset: true,
      authHeaders: getCmsAuthHeaders(),
    };
    try {
      await recordUploadedMediaAsset(catalogParams);
    } catch (err: any) {
      setPendingCatalogRecord(catalogParams);
      setCatalogWarning(
        err?.message ||
          'Captured poster was uploaded to Storage, but catalog registration failed. Poster URL remains applied.'
      );
    }
    return uploaded.url;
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
      setSuccessMessage('Poster entry synced to Media Library catalog.');
    } catch (err: any) {
      setCatalogWarning(err?.message || 'Catalog registration retry failed.');
    } finally {
      setRetryingCatalog(false);
    }
  };

  const handleCaptureScrubbedFrame = async () => {
    if (!videoRef.current || isCapturing) return;
    setIsCapturing(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const captured = await captureVideoFrameWithMetadata(videoRef.current, currentTime, {
        aspectRatio,
        customAspectRatio,
      });
      const publicUrl = await persistCapturedPoster(
        captured.dataUrl,
        `scrub-${Math.round(currentTime)}s`,
        { width: captured.width, height: captured.height }
      );
      onSelectPoster(publicUrl);
      setSuccessMessage(
        `Saved ${aspectRatio} frame (${captured.width}x${captured.height}) at ${formatTime(currentTime)} to Media Library.`
      );
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          'Could not capture & save frame. Upload a custom poster image instead.'
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const handleSelectGridFrame = async (frame: ExtractedFrame) => {
    if (isCapturing) return;
    setIsCapturing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const dims = computeTargetDimensionsForAspectRatio(
        videoMeta?.width || 1080,
        videoMeta?.height || 1920,
        aspectRatio,
        customAspectRatio,
        960
      );
      const publicUrl = await persistCapturedPoster(frame.dataUrl, `grid-${frame.label}`, dims);
      onSelectPoster(publicUrl);
      setSuccessMessage(`Saved ${aspectRatio} frame at ${frame.label} to Media Library.`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to upload selected poster frame.');
    } finally {
      setIsCapturing(false);
    }
  };

  const formatTime = (timeInSecs: number) => {
    const mins = Math.floor(timeInSecs / 60);
    const secs = Math.floor(timeInSecs % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const previewRatioClass =
    aspectRatio === 'original' || aspectRatio === 'custom'
      ? ''
      : getAspectRatioClass(aspectRatio);
  const previewRatioStyle = getAspectRatioStyle(
    aspectRatio,
    customAspectRatio,
    videoMeta?.width,
    videoMeta?.height
  );

  return (
    <div className="rounded-xl border border-white/10 bg-[#12161E] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Film className="size-4 text-[#38BDF8]" />
          <div>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
              Extract Poster From Video
            </span>
            {videoMeta && (
              <span className="ml-2 text-[10px] font-mono text-white/50">
                {videoMeta.width}×{videoMeta.height}
                {videoMeta.ratioLabel ? ` (${videoMeta.ratioLabel})` : ''} · {formatTime(duration)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={aspectRatio}
            aria-label="Poster capture aspect ratio"
            onChange={(e) => {
              setAspectRatio(e.target.value as MediaAspectRatio);
              setGridFrames([]);
            }}
            className="rounded-lg border border-white/10 bg-black/60 px-2 py-1 text-[11px] text-white outline-none focus:border-[#2563EB]"
          >
            {POSTER_ASPECT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#12161E] text-white">
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-lg bg-black/50 p-0.5 border border-white/10 text-[10px]">
            <button
              type="button"
              onClick={() => setActiveTab('scrubber')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                activeTab === 'scrubber'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Sliders className="size-3" />
              <span>Scrubber</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('grid')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                activeTab === 'grid'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Grid className="size-3" />
              <span>5-Frame Grid</span>
            </button>
          </div>
        </div>
      </div>

      {successMessage && (
        <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 p-2 text-xs text-emerald-300">
          <Check className="size-3.5 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {catalogWarning && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/15 border border-amber-500/35 p-2 text-xs text-amber-200">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <AlertCircle className="size-3.5 shrink-0 text-amber-400" />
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

      {errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-500/15 border border-red-500/30 p-2 text-xs text-red-300">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
          {onRequestUploadPoster && (
            <button
              type="button"
              onClick={onRequestUploadPoster}
              className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-medium text-white transition cursor-pointer"
            >
              <Upload className="size-3" />
              Upload Custom Poster
            </button>
          )}
        </div>
      )}

      {activeTab === 'scrubber' && (
        <div className="space-y-3">
          <div
            className={`relative ${previewRatioClass} w-full max-w-[260px] mx-auto rounded-lg overflow-hidden bg-black border border-white/10 shadow-lg flex items-center justify-center`}
            style={previewRatioStyle}
          >
            <video
              ref={videoRef}
              src={videoUrl}
              crossOrigin={isCrossOrigin ? 'anonymous' : undefined}
              muted
              playsInline
              preload="metadata"
              onLoadedMetadata={handleLoadedMetadata}
              onError={() =>
                setErrorMessage(
                  'This video codec or CORS setting cannot play inline for frame capture. You can upload a custom poster image instead.'
                )
              }
              className="h-full w-full object-cover"
            />
            <div className="absolute top-2 left-2 rounded bg-black/80 px-2 py-0.5 font-mono text-[10px] text-white/90 backdrop-blur">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>
            <div className="absolute bottom-2 right-2 rounded bg-[#2563EB]/85 px-1.5 py-0.5 font-mono text-[9px] text-white backdrop-blur uppercase">
              {aspectRatio} Poster
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>Scrub Video Timeline</span>
              <span className="font-mono text-white font-medium">
                {formatTime(currentTime)} of {formatTime(duration)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={duration || 10}
              step={0.1}
              value={currentTime}
              onChange={handleSliderChange}
              className="w-full h-1.5 bg-black/60 rounded-lg appearance-none cursor-pointer accent-[#2563EB]"
            />
          </div>

          <button
            type="button"
            disabled={isCapturing}
            onClick={handleCaptureScrubbedFrame}
            className={`w-full flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-bold text-white shadow-md transition cursor-pointer ${
              isCapturing ? 'bg-blue-800 cursor-wait' : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
            }`}
          >
            {isCapturing ? (
              <RefreshCw className="size-3.5 animate-spin" />
            ) : (
              <Camera className="size-3.5" />
            )}
            <span>
              {isCapturing
                ? `Capturing ${aspectRatio} Frame...`
                : `Extract Frame (${aspectRatio}) as Poster Cover`}
            </span>
          </button>
        </div>
      )}

      {activeTab === 'grid' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>Click any sampled frame to save as {aspectRatio} cover:</span>
            <button
              type="button"
              onClick={loadGridFrames}
              disabled={isExtracting}
              className="text-[#38BDF8] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`size-3 ${isExtracting ? 'animate-spin' : ''}`} />
              <span>Rescan</span>
            </button>
          </div>

          {isExtracting ? (
            <div className="flex flex-col items-center justify-center p-6 text-white/50 text-xs gap-2">
              <RefreshCw className="size-5 animate-spin text-[#2563EB]" />
              <span>Extracting 5 preview frames across video...</span>
            </div>
          ) : gridFrames.length > 0 ? (
            <div className="grid grid-cols-5 gap-1.5">
              {gridFrames.map((frame, idx) => {
                const isSelected = currentPosterUrl === frame.dataUrl;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectGridFrame(frame)}
                    className={`group relative ${previewRatioClass || 'aspect-[9/16]'} rounded-md overflow-hidden border transition-all cursor-pointer bg-black ${
                      isSelected
                        ? 'border-[#2563EB] ring-2 ring-[#2563EB]/50'
                        : 'border-white/10 hover:border-white/30 opacity-85 hover:opacity-100'
                    }`}
                    style={previewRatioStyle}
                  >
                    <img src={frame.dataUrl} alt="" className="h-full w-full object-cover" />
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[8px] font-mono text-[#38BDF8]">
                      {frame.label}
                    </span>
                    {isSelected && (
                      <div className="absolute inset-0 bg-[#2563EB]/30 flex items-center justify-center">
                        <Check className="size-4 text-white drop-shadow" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-4 text-xs text-white/40">
              No frames extracted. Click &ldquo;Rescan&rdquo; to sample frames.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
