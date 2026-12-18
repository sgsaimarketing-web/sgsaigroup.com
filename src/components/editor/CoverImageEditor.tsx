import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Crop,
  Film,
  FolderOpen,
  Monitor,
  RotateCcw,
  Sliders,
  Smartphone,
  Tablet,
  Upload,
} from 'lucide-react';
import type {
  DeviceBreakpoint,
  DeviceMediaOverride,
  MediaAspectRatio,
  MediaCropRect,
  MediaCustomAspectRatio,
  MediaFitMode,
  MediaFocalPoint,
  ResponsiveMediaOverrides,
} from '../../data/siteContent.ts';
import {
  DEFAULT_MEDIA_CROP,
  clampPercentage,
  clampZoom,
  getAspectRatioClass,
  getAspectRatioStyle,
  getFocalClass,
  getMediaFramingStyle,
  isVideoAssetUrl,
  normalizeCropRect,
  resolveMediaForDevice,
} from '../../utils/responsiveMedia.ts';
import { useSiteContent } from '../../context/ContentContext.tsx';
import {
  applyMimeExtensionToFileName,
  dataUrlToBlob,
  IMAGE_FILE_INPUT_ACCEPT,
  MEDIA_FILE_INPUT_ACCEPT,
  uploadCmsMediaFile,
  validateMediaFileSignature,
  validateMediaUploadFile,
} from '../../lib/mediaUpload.ts';
import {
  readImageDimensionsFromBlob,
  recordUploadedMediaAsset,
  type RecordUploadedMediaAssetParams,
} from '../../lib/cmsMediaLibrary.ts';
import { processMediaUpload } from '../../utils/mediaCompressor.ts';
import { useMediaNaturalDimensions } from '../../hooks/useMediaNaturalDimensions.ts';
import { MediaAssetPickerModal } from './MediaAssetPickerModal.tsx';
import { VideoThumbnailPicker } from './VideoThumbnailPicker.tsx';

export interface CoverImageEditorValue {
  mediaUrl: string;
  aspectRatio?: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
  focalX?: number;
  focalY?: number;
  zoom?: number;
  crop?: MediaCropRect;
  responsiveMedia?: ResponsiveMediaOverrides;
}

interface CoverImageEditorProps {
  label?: string;
  value: CoverImageEditorValue;
  videoUrl?: string;
  allowVideoForDeviceOverride?: boolean;
  defaultAspectRatios?: Partial<Record<DeviceBreakpoint, MediaAspectRatio>>;
  onChange: (next: CoverImageEditorValue) => void;
}

const ASPECT_RATIO_OPTIONS: Array<{ value: MediaAspectRatio; label: string }> = [
  { value: 'auto', label: 'Auto (Section Default)' },
  { value: 'original', label: 'Original Image Ratio' },
  { value: '1:1', label: '1:1 Square' },
  { value: '3:4', label: '3:4 Vertical Card' },
  { value: '4:5', label: '4:5 Portrait' },
  { value: '9:16', label: '9:16 Vertical Reel' },
  { value: '4:3', label: '4:3 Classic' },
  { value: '3:2', label: '3:2 Photo' },
  { value: '16:9', label: '16:9 Widescreen' },
  { value: '16:10', label: '16:10 Editorial' },
  { value: '21:9', label: '21:9 Cinema' },
  { value: 'custom', label: 'Custom Ratio...' },
];

export const CoverImageEditor: React.FC<CoverImageEditorProps> = ({
  label = 'Cover & Responsive Framing',
  value,
  videoUrl,
  allowVideoForDeviceOverride = false,
  defaultAspectRatios,
  onChange,
}) => {
  const { getCmsAuthHeaders } = useSiteContent();
  const [targetTab, setTargetTab] = useState<'base' | DeviceBreakpoint>('base');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showFrameExtractor, setShowFrameExtractor] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState<'base' | 'device'>('base');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [catalogWarning, setCatalogWarning] = useState<string | null>(null);
  const [pendingCatalogRecord, setPendingCatalogRecord] =
    useState<RecordUploadedMediaAssetParams | null>(null);
  const [retryingCatalog, setRetryingCatalog] = useState(false);
  const { getDimensions, recordDimensions } = useMediaNaturalDimensions();

  const previewBreakpoint: DeviceBreakpoint = targetTab === 'base' ? 'laptop' : targetTab;
  const sectionDefaults: Partial<Record<DeviceBreakpoint, DeviceMediaOverride>> | undefined =
    defaultAspectRatios
      ? {
          laptop: defaultAspectRatios.laptop ? { aspectRatio: defaultAspectRatios.laptop } : undefined,
          tablet: defaultAspectRatios.tablet ? { aspectRatio: defaultAspectRatios.tablet } : undefined,
          mobile: defaultAspectRatios.mobile ? { aspectRatio: defaultAspectRatios.mobile } : undefined,
        }
      : undefined;

  const resolved = resolveMediaForDevice(
    previewBreakpoint,
    {
      mediaUrl: value.mediaUrl,
      aspectRatio: value.aspectRatio,
      customAspectRatio: value.customAspectRatio,
      fit: value.fit,
      focalPoint: value.focalPoint,
      focalX: value.focalX,
      focalY: value.focalY,
      zoom: value.zoom,
      crop: value.crop,
    },
    value.responsiveMedia,
    sectionDefaults
  );

  const activeDeviceOverride: DeviceMediaOverride =
    targetTab === 'base' ? {} : value.responsiveMedia?.[targetTab] || {};

  const activeAspectRatio =
    targetTab === 'base'
      ? value.aspectRatio || 'auto'
      : activeDeviceOverride.aspectRatio || value.aspectRatio || 'auto';

  const activeCustomRatio =
    targetTab === 'base'
      ? value.customAspectRatio || { width: 16, height: 9 }
      : activeDeviceOverride.customAspectRatio || value.customAspectRatio || { width: 16, height: 9 };

  const activeFit =
    targetTab === 'base' ? value.fit || 'cover' : activeDeviceOverride.fit || value.fit || 'cover';

  const activeFocalPoint =
    targetTab === 'base'
      ? value.focalPoint || 'center'
      : activeDeviceOverride.focalPoint || value.focalPoint || 'center';

  const activeFocalX = resolved.focalX;
  const activeFocalY = resolved.focalY;
  const activeZoom =
    targetTab === 'base' ? clampZoom(value.zoom, 100) : clampZoom(activeDeviceOverride.zoom ?? value.zoom, 100);
  const activeCrop =
    targetTab === 'base'
      ? normalizeCropRect(value.crop)
      : normalizeCropRect(activeDeviceOverride.crop ?? value.crop);

  const patchTarget = (patch: Partial<DeviceMediaOverride>) => {
    if (targetTab === 'base') {
      onChange({
        ...value,
        ...(patch.aspectRatio !== undefined ? { aspectRatio: patch.aspectRatio } : {}),
        ...(patch.customAspectRatio !== undefined
          ? { customAspectRatio: patch.customAspectRatio }
          : {}),
        ...(patch.fit !== undefined ? { fit: patch.fit } : {}),
        ...(patch.focalPoint !== undefined ? { focalPoint: patch.focalPoint } : {}),
        ...(patch.focalX !== undefined ? { focalX: patch.focalX } : {}),
        ...(patch.focalY !== undefined ? { focalY: patch.focalY } : {}),
        ...(patch.zoom !== undefined ? { zoom: patch.zoom } : {}),
        ...(patch.crop !== undefined ? { crop: patch.crop } : {}),
        ...(patch.mediaUrl !== undefined ? { mediaUrl: patch.mediaUrl } : {}),
      });
      return;
    }

    onChange({
      ...value,
      responsiveMedia: {
        ...(value.responsiveMedia || {}),
        [targetTab]: {
          ...(value.responsiveMedia?.[targetTab] || {}),
          ...patch,
        },
      },
    });
  };

  const resetCurrentTarget = () => {
    if (targetTab === 'base') {
      onChange({
        ...value,
        aspectRatio: 'auto',
        customAspectRatio: undefined,
        fit: 'cover',
        focalPoint: 'center',
        focalX: undefined,
        focalY: undefined,
        zoom: undefined,
        crop: undefined,
      });
      return;
    }
    const nextResp = { ...(value.responsiveMedia || {}) };
    delete nextResp[targetTab];
    onChange({
      ...value,
      responsiveMedia: nextResp,
    });
  };

  const handleUploadFile = async (file: File, target: 'base' | 'device') => {
    setUploading(true);
    setUploadError(null);
    setCatalogWarning(null);
    setPendingCatalogRecord(null);
    try {
      const validated = validateMediaUploadFile(file, {
        fileName: file.name,
        folder: target === 'device' && allowVideoForDeviceOverride ? 'auto' : 'posters',
        contentType: file.type,
      });
      await validateMediaFileSignature(file, validated);

      let uploadBlob: Blob = file;
      let uploadName = file.name;
      let uploadMime = validated.contentType;
      let width: number | null = null;
      let height: number | null = null;
      let aspectRatioLabel: string | null = null;

      if (validated.kind === 'image') {
        try {
          const processed = await processMediaUpload(file, 1600, 1600, 0.84);
          if (processed.dataUrl && processed.type === 'image') {
            uploadBlob = dataUrlToBlob(processed.dataUrl);
            uploadMime = uploadBlob.type || validated.contentType;
            uploadName = applyMimeExtensionToFileName(file.name, uploadMime);
          }
        } catch {
          // Keep original validated image blob
        }
        const dims = await readImageDimensionsFromBlob(uploadBlob);
        if (dims) {
          width = dims.width;
          height = dims.height;
          aspectRatioLabel = dims.aspectRatio;
        }
      }

      const uploaded = await uploadCmsMediaFile(uploadBlob, {
        fileName: uploadName,
        folder: validated.kind === 'video' ? 'videos' : 'posters',
        contentType: uploadMime,
        authHeaders: getCmsAuthHeaders(),
      });

      if (target === 'base' || targetTab === 'base') {
        onChange({ ...value, mediaUrl: uploaded.url });
      } else {
        patchTarget({ mediaUrl: uploaded.url });
      }

      const catalogParams: RecordUploadedMediaAssetParams = {
        storagePath: uploaded.storagePath,
        publicUrl: uploaded.url,
        fileName: uploadName,
        displayName: uploadName.replace(/\.[^.]+$/, ''),
        mediaKind: validated.kind,
        mimeType: uploadMime,
        sizeBytes: uploaded.sizeBytes,
        width,
        height,
        aspectRatio: aspectRatioLabel,
        sha256Hash: uploaded.sha256Hash || null,
        isCoverAsset: true,
        authHeaders: getCmsAuthHeaders(),
      };

      try {
        await recordUploadedMediaAsset(catalogParams);
      } catch (catalogErr: any) {
        setPendingCatalogRecord(catalogParams);
        setCatalogWarning(
          catalogErr?.message ||
            'Cover image was uploaded to Storage, but catalog registration failed. Your cover URL remains active.'
        );
      }
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to upload cover asset.');
    } finally {
      setUploading(false);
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
    } catch (err: any) {
      setCatalogWarning(
        err?.message || 'Catalog registration retry failed. Your cover URL remains active.'
      );
    } finally {
      setRetryingCatalog(false);
    }
  };

  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = clampPercentage(((e.clientX - rect.left) / rect.width) * 100);
    const y = clampPercentage(((e.clientY - rect.top) / rect.height) * 100);
    patchTarget({ focalX: x, focalY: y });
  };

  const previewUrl = (resolved.mediaUrl || value.mediaUrl || '').trim();
  const previewDims = getDimensions(previewUrl);
  const safePreviewFallback: MediaAspectRatio =
    defaultAspectRatios?.[previewBreakpoint] || '4:3';
  const previewRatioClass = getAspectRatioClass(resolved.aspectRatio);
  const previewRatioStyle = getAspectRatioStyle(
    resolved.aspectRatio,
    resolved.customAspectRatio,
    previewDims?.width,
    previewDims?.height,
    safePreviewFallback
  );
  const framingStyle = getMediaFramingStyle(resolved);
  const hasVideoSource = Boolean(videoUrl && isVideoAssetUrl(videoUrl));
  const hasDeviceOverride = Boolean(targetTab !== 'base' && value.responsiveMedia?.[targetTab]);

  return (
    <div className="rounded-xl border border-white/10 bg-[#0D1119] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-white">
            {label}
          </h4>
          <p className="text-[11px] text-[#94A3B8]">
            Click anywhere on the preview to set focus. Changes apply without stretching or distortion.
          </p>
        </div>

        {/* Device Breakpoint Tabs */}
        <div className="flex items-center rounded-lg border border-white/10 bg-black/50 p-0.5 text-[11px]">
          {(
            [
              { id: 'base', label: 'Base', Icon: Sliders },
              { id: 'laptop', label: 'Desktop', Icon: Monitor },
              { id: 'tablet', label: 'Tablet', Icon: Tablet },
              { id: 'mobile', label: 'Mobile', Icon: Smartphone },
            ] as const
          ).map(({ id, label: tabLabel, Icon }) => {
            const hasOverride = id !== 'base' && Boolean(value.responsiveMedia?.[id]);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTargetTab(id)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                  targetTab === id
                    ? 'bg-[#2563EB] text-white font-semibold'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Icon className="size-3" />
                <span>{tabLabel}</span>
                {hasOverride && <span className="size-1.5 rounded-full bg-emerald-400" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview Canvas + Primary Actions */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-5 flex flex-col items-center">
          <div
            onClick={handlePreviewClick}
            title="Click to place focal point"
            className={`relative w-full max-w-[260px] ${previewRatioClass} overflow-hidden rounded-xl border border-white/15 bg-black cursor-crosshair select-none shadow-lg`}
            style={previewRatioStyle}
          >
            {previewUrl ? (
              isVideoAssetUrl(previewUrl) ? (
                <video
                  src={previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  style={framingStyle}
                  onLoadedMetadata={(e) => {
                    const vid = e.currentTarget;
                    recordDimensions(previewUrl, vid.videoWidth, vid.videoHeight);
                  }}
                  className={`h-full w-full ${
                    resolved.fit === 'contain' ? 'object-contain bg-black' : 'object-cover'
                  } ${getFocalClass(resolved.focalPoint)}`}
                />
              ) : (
                <img
                  src={previewUrl}
                  alt="Cover framing preview"
                  style={framingStyle}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    recordDimensions(previewUrl, img.naturalWidth, img.naturalHeight);
                  }}
                  className={`h-full w-full ${
                    resolved.fit === 'contain' ? 'object-contain bg-black' : 'object-cover'
                  } ${getFocalClass(resolved.focalPoint)}`}
                />
              )
            ) : (
              <div className="flex h-full min-h-[160px] items-center justify-center text-xs text-white/40">
                No cover image selected
              </div>
            )}

            {/* Focal Target Reticle */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 size-4 rounded-full border-2 border-[#38BDF8] bg-[#2563EB]/50 shadow"
              style={{ left: `${activeFocalX}%`, top: `${activeFocalY}%` }}
            />
          </div>

          <p className="mt-1.5 text-[10px] font-mono text-[#94A3B8]">
            Focus {Math.round(activeFocalX)}% × {Math.round(activeFocalY)}% · Zoom {activeZoom}%
          </p>
        </div>

        {/* Core Controls Column */}
        <div className="md:col-span-7 space-y-3">
          {/* Primary Source Field + Buttons */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[#CBD5E1]">
              {targetTab === 'base'
                ? 'Base Cover Image URL'
                : `${targetTab.charAt(0).toUpperCase() + targetTab.slice(1)} Override Image URL (Optional)`}
            </label>
            <input
              type="text"
              value={targetTab === 'base' ? value.mediaUrl : activeDeviceOverride.mediaUrl || ''}
              placeholder={
                targetTab === 'base'
                  ? 'https://... or /assets/...'
                  : 'Inheriting Base URL — paste URL to override on this screen'
              }
              onChange={(e) => patchTarget({ mediaUrl: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder:text-white/35 outline-none focus:border-[#2563EB]"
            />

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer transition">
                <Upload className="size-3" />
                <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  className="hidden"
                  disabled={uploading}
                  accept={
                    targetTab !== 'base' && allowVideoForDeviceOverride
                      ? MEDIA_FILE_INPUT_ACCEPT
                      : IMAGE_FILE_INPUT_ACCEPT
                  }
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadFile(f, targetTab === 'base' ? 'base' : 'device');
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setPickerMode(targetTab === 'base' ? 'base' : 'device');
                  setShowPicker(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white cursor-pointer transition"
              >
                <FolderOpen className="size-3" />
                <span>Media Library</span>
              </button>

              {hasVideoSource && (
                <button
                  type="button"
                  onClick={() => setShowFrameExtractor((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-medium cursor-pointer transition ${
                    showFrameExtractor
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'border-white/15 bg-white/5 hover:bg-white/10 text-white'
                  }`}
                >
                  <Film className="size-3" />
                  <span>{showFrameExtractor ? 'Hide Extractor' : 'Extract from Video'}</span>
                </button>
              )}
            </div>

            {uploadError && (
              <p className="text-[11px] text-red-300">{uploadError}</p>
            )}

            {catalogWarning && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2 text-[11px] text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                  <AlertCircle className="size-3.5 shrink-0 text-amber-400 mt-0.5" />
                  <span>{catalogWarning}</span>
                </div>
                {pendingCatalogRecord && (
                  <button
                    type="button"
                    disabled={retryingCatalog}
                    onClick={() => void handleRetryCatalogRegistration()}
                    className="rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2 py-1 text-[10px] font-semibold text-white cursor-pointer disabled:opacity-60"
                  >
                    {retryingCatalog ? 'Retrying...' : 'Retry Catalog Registration'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Aspect Ratio / Fit / Focal Preset Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#94A3B8] mb-1">
                Aspect Ratio
              </label>
              <select
                value={activeAspectRatio}
                onChange={(e) => {
                  const nextRatio = e.target.value as MediaAspectRatio;
                  patchTarget({
                    aspectRatio: nextRatio,
                    ...(nextRatio === 'custom' && !activeDeviceOverride.customAspectRatio
                      ? { customAspectRatio: activeCustomRatio }
                      : {}),
                  });
                }}
                className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#2563EB]"
              >
                {ASPECT_RATIO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0D1119] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#94A3B8] mb-1">
                Fit Mode
              </label>
              <select
                value={activeFit}
                onChange={(e) => patchTarget({ fit: e.target.value as MediaFitMode })}
                className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#2563EB]"
              >
                <option value="cover" className="bg-[#0D1119]">
                  Cover (Fill Frame)
                </option>
                <option value="contain" className="bg-[#0D1119]">
                  Contain (No Crop)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#94A3B8] mb-1">
                Focal Preset
              </label>
              <select
                value={activeFocalPoint}
                onChange={(e) => {
                  const fp = e.target.value as MediaFocalPoint;
                  const map: Record<MediaFocalPoint, { x: number; y: number }> = {
                    center: { x: 50, y: 50 },
                    top: { x: 50, y: 0 },
                    bottom: { x: 50, y: 100 },
                    left: { x: 0, y: 50 },
                    right: { x: 100, y: 50 },
                  };
                  patchTarget({ focalPoint: fp, focalX: map[fp].x, focalY: map[fp].y });
                }}
                className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#2563EB]"
              >
                <option value="center" className="bg-[#0D1119]">Center</option>
                <option value="top" className="bg-[#0D1119]">Top</option>
                <option value="bottom" className="bg-[#0D1119]">Bottom</option>
                <option value="left" className="bg-[#0D1119]">Left</option>
                <option value="right" className="bg-[#0D1119]">Right</option>
              </select>
            </div>
          </div>

          {activeAspectRatio === 'custom' && (
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5">
              <span className="text-[11px] text-[#94A3B8]">Custom Ratio:</span>
              <input
                type="number"
                min={0.1}
                max={100}
                step={0.1}
                value={activeCustomRatio.width}
                onChange={(e) =>
                  patchTarget({
                    customAspectRatio: {
                      width: Math.max(0.1, Number(e.target.value) || 16),
                      height: activeCustomRatio.height,
                    },
                  })
                }
                className="w-16 rounded border border-white/15 bg-black px-2 py-1 text-xs text-white text-center"
              />
              <span className="text-white/50">:</span>
              <input
                type="number"
                min={0.1}
                max={100}
                step={0.1}
                value={activeCustomRatio.height}
                onChange={(e) =>
                  patchTarget({
                    customAspectRatio: {
                      width: activeCustomRatio.width,
                      height: Math.max(0.1, Number(e.target.value) || 9),
                    },
                  })
                }
                className="w-16 rounded border border-white/15 bg-black px-2 py-1 text-xs text-white text-center"
              />
            </div>
          )}

          {/* Progressive Disclosure Toggle + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-white cursor-pointer transition"
            >
              <Crop className="size-3.5" />
              <span>Zoom, Crop & Exact Positioning</span>
              {showAdvanced ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>

            <button
              type="button"
              onClick={resetCurrentTarget}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] text-[#CBD5E1] cursor-pointer transition"
            >
              <RotateCcw className="size-3" />
              <span>
                {targetTab === 'base'
                  ? 'Reset to Original'
                  : hasDeviceOverride
                  ? `Reset ${targetTab} Override`
                  : 'Clear Override'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Advanced Zoom & Non-Destructive Crop */}
      {showAdvanced && (
        <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Zoom Level</span>
                <span className="font-mono text-white">{activeZoom}%</span>
              </div>
              <input
                type="range"
                min={100}
                max={250}
                step={1}
                value={activeZoom}
                onChange={(e) => patchTarget({ zoom: clampZoom(Number(e.target.value)) })}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Focal X</span>
                <span className="font-mono text-white">{Math.round(activeFocalX)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={activeFocalX}
                onChange={(e) => patchTarget({ focalX: clampPercentage(Number(e.target.value)) })}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Focal Y</span>
                <span className="font-mono text-white">{Math.round(activeFocalY)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={activeFocalY}
                onChange={(e) => patchTarget({ focalY: clampPercentage(Number(e.target.value)) })}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-white/10">
            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Crop Left</span>
                <span className="font-mono text-white">{Math.round(activeCrop.x)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                value={activeCrop.x}
                onChange={(e) =>
                  patchTarget({
                    crop: normalizeCropRect({ ...activeCrop, x: Number(e.target.value) }),
                  })
                }
                className="w-full accent-[#38BDF8] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Crop Top</span>
                <span className="font-mono text-white">{Math.round(activeCrop.y)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                value={activeCrop.y}
                onChange={(e) =>
                  patchTarget({
                    crop: normalizeCropRect({ ...activeCrop, y: Number(e.target.value) }),
                  })
                }
                className="w-full accent-[#38BDF8] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Crop Width</span>
                <span className="font-mono text-white">{Math.round(activeCrop.width)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100 - activeCrop.x}
                value={activeCrop.width}
                onChange={(e) =>
                  patchTarget({
                    crop: normalizeCropRect({ ...activeCrop, width: Number(e.target.value) }),
                  })
                }
                className="w-full accent-[#38BDF8] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Crop Height</span>
                <span className="font-mono text-white">{Math.round(activeCrop.height)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100 - activeCrop.y}
                value={activeCrop.height}
                onChange={(e) =>
                  patchTarget({
                    crop: normalizeCropRect({ ...activeCrop, height: Number(e.target.value) }),
                  })
                }
                className="w-full accent-[#38BDF8] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#94A3B8] pt-1">
            <span>
              Non-destructive crop preserves your original image file and applies clean framing per device.
            </span>
            <button
              type="button"
              onClick={() => patchTarget({ crop: { ...DEFAULT_MEDIA_CROP }, zoom: 100 })}
              className="text-[#38BDF8] hover:underline cursor-pointer"
            >
              Clear crop & zoom
            </button>
          </div>
        </div>
      )}

      {/* Optional Frame Extractor From Associated Video */}
      {showFrameExtractor && hasVideoSource && videoUrl && (
        <VideoThumbnailPicker
          videoUrl={videoUrl}
          currentPosterUrl={previewUrl}
          defaultAspectRatio={activeAspectRatio === 'auto' ? '9:16' : activeAspectRatio}
          customAspectRatio={activeCustomRatio}
          onSelectPoster={(posterUrl) => {
            if (targetTab === 'base') {
              onChange({ ...value, mediaUrl: posterUrl });
            } else {
              patchTarget({ mediaUrl: posterUrl });
            }
          }}
        />
      )}

      <MediaAssetPickerModal
        isOpen={showPicker}
        onClose={() => setShowPicker(false)}
        allowedKinds={
          pickerMode === 'device' && allowVideoForDeviceOverride ? ['image', 'video'] : ['image']
        }
        title="Choose Cover Visual from Media Library"
        onSelectAsset={(asset) => {
          if (pickerMode === 'base' || targetTab === 'base') {
            onChange({ ...value, mediaUrl: asset.publicUrl });
          } else {
            patchTarget({ mediaUrl: asset.publicUrl });
          }
        }}
      />
    </div>
  );
};

export { Check };
