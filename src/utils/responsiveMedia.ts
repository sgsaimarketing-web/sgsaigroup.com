import type {
  DeviceBreakpoint,
  DeviceHeightScale,
  DeviceMediaOverride,
  MediaAspectRatio,
  MediaCropRect,
  MediaCustomAspectRatio,
  MediaFitMode,
  MediaFocalPoint,
  ResponsiveMediaOverrides,
  ResponsiveSectionOverrides,
  SectionLayoutOverride,
} from '../data/siteContent.ts';

export const DEFAULT_MEDIA_CROP: MediaCropRect = {
  x: 0,
  y: 0,
  width: 100,
  height: 100,
};

export interface ResolvedMediaSettings {
  mediaUrl?: string;
  aspectRatio: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  fit: MediaFitMode;
  focalPoint: MediaFocalPoint;
  focalX: number;
  focalY: number;
  zoom: number;
  crop: MediaCropRect;
  heightScale: DeviceHeightScale;
}

export function clampPercentage(value: unknown, fallback = 50): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(100, Math.max(0, value)) * 100) / 100;
}

export function clampZoom(value: unknown, fallback = 100): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(250, Math.max(100, value)));
}

export function normalizeCustomAspectRatio(
  ratio?: Partial<MediaCustomAspectRatio> | null
): MediaCustomAspectRatio | undefined {
  if (!ratio) return undefined;
  const w = typeof ratio.width === 'number' && Number.isFinite(ratio.width) ? ratio.width : 0;
  const h = typeof ratio.height === 'number' && Number.isFinite(ratio.height) ? ratio.height : 0;
  if (w <= 0 || h <= 0) return undefined;
  return {
    width: Math.round(Math.min(100, Math.max(0.1, w)) * 100) / 100,
    height: Math.round(Math.min(100, Math.max(0.1, h)) * 100) / 100,
  };
}

export function normalizeCropRect(crop?: Partial<MediaCropRect> | null): MediaCropRect {
  if (!crop) return { ...DEFAULT_MEDIA_CROP };
  const rawX = typeof crop.x === 'number' && Number.isFinite(crop.x) ? crop.x : 0;
  const rawY = typeof crop.y === 'number' && Number.isFinite(crop.y) ? crop.y : 0;
  const rawW = typeof crop.width === 'number' && Number.isFinite(crop.width) ? crop.width : 100;
  const rawH = typeof crop.height === 'number' && Number.isFinite(crop.height) ? crop.height : 100;

  const x = Math.round(Math.min(90, Math.max(0, rawX)) * 100) / 100;
  const y = Math.round(Math.min(90, Math.max(0, rawY)) * 100) / 100;
  const width = Math.round(Math.min(100 - x, Math.max(10, rawW)) * 100) / 100;
  const height = Math.round(Math.min(100 - y, Math.max(10, rawH)) * 100) / 100;

  return { x, y, width, height };
}

export function isFullFrameCrop(crop?: Partial<MediaCropRect> | null): boolean {
  if (!crop) return true;
  const normalized = normalizeCropRect(crop);
  return (
    Math.abs(normalized.x) < 0.05 &&
    Math.abs(normalized.y) < 0.05 &&
    Math.abs(normalized.width - 100) < 0.05 &&
    Math.abs(normalized.height - 100) < 0.05
  );
}

export function focalPointToCoordinates(focalPoint?: MediaFocalPoint): { x: number; y: number } {
  switch (focalPoint) {
    case 'top':
      return { x: 50, y: 0 };
    case 'bottom':
      return { x: 50, y: 100 };
    case 'left':
      return { x: 0, y: 50 };
    case 'right':
      return { x: 100, y: 50 };
    default:
      return { x: 50, y: 50 };
  }
}

export function mapPreviewDeviceToBreakpoint(
  previewDevice?: 'desktop' | 'tablet' | 'mobile'
): DeviceBreakpoint {
  if (previewDevice === 'mobile') return 'mobile';
  if (previewDevice === 'tablet') return 'tablet';
  return 'laptop';
}

export function getViewportBreakpoint(width: number): DeviceBreakpoint {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'laptop';
}

export function getFocalClass(focalPoint?: MediaFocalPoint | string): string {
  switch (focalPoint) {
    case 'top':
      return 'object-top';
    case 'bottom':
      return 'object-bottom';
    case 'left':
      return 'object-left';
    case 'right':
      return 'object-right';
    default:
      return 'object-center';
  }
}

function aspectRatioPresetToCss(aspectRatio?: MediaAspectRatio | string): string | undefined {
  switch (aspectRatio) {
    case '16:9':
      return '16 / 9';
    case '16:10':
      return '16 / 10';
    case '4:3':
      return '4 / 3';
    case '3:2':
      return '3 / 2';
    case '4:5':
      return '4 / 5';
    case '3:4':
      return '3 / 4';
    case '9:16':
      return '9 / 16';
    case '1:1':
      return '1 / 1';
    case '21:9':
      return '21 / 9';
    default:
      return undefined;
  }
}

export function getNumericAspectRatio(
  aspectRatio?: MediaAspectRatio | string,
  customAspectRatio?: MediaCustomAspectRatio,
  naturalWidth?: number,
  naturalHeight?: number
): number | null {
  switch (aspectRatio) {
    case '16:9':
      return 16 / 9;
    case '16:10':
      return 16 / 10;
    case '4:3':
      return 4 / 3;
    case '3:2':
      return 3 / 2;
    case '4:5':
      return 4 / 5;
    case '3:4':
      return 3 / 4;
    case '9:16':
      return 9 / 16;
    case '1:1':
      return 1;
    case '21:9':
      return 21 / 9;
    case 'custom': {
      const normalized = normalizeCustomAspectRatio(customAspectRatio);
      return normalized ? normalized.width / normalized.height : 16 / 9;
    }
    case 'original':
      if (
        typeof naturalWidth === 'number' &&
        typeof naturalHeight === 'number' &&
        Number.isFinite(naturalWidth) &&
        Number.isFinite(naturalHeight) &&
        naturalWidth > 0 &&
        naturalHeight > 0
      ) {
        const raw = naturalWidth / naturalHeight;
        return Math.min(4, Math.max(0.25, raw));
      }
      return null;
    default:
      return null;
  }
}

export function getAspectRatioClass(aspectRatio?: MediaAspectRatio | string): string {
  switch (aspectRatio) {
    case '16:9':
      return 'aspect-[16/9]';
    case '16:10':
      return 'aspect-[16/10]';
    case '4:3':
      return 'aspect-[4/3]';
    case '3:2':
      return 'aspect-[3/2]';
    case '4:5':
      return 'aspect-[4/5]';
    case '3:4':
      return 'aspect-[3/4]';
    case '9:16':
      return 'aspect-[9/16]';
    case '1:1':
      return 'aspect-square';
    case '21:9':
      return 'aspect-[21/9]';
    case 'original':
    case 'custom':
      return '';
    default:
      return 'aspect-[4/5]';
  }
}

export function getAspectRatioStyle(
  aspectRatio?: MediaAspectRatio | string,
  customAspectRatio?: MediaCustomAspectRatio,
  naturalWidth?: number,
  naturalHeight?: number,
  fallbackAspectRatio?: MediaAspectRatio
): { aspectRatio?: string } | undefined {
  if (aspectRatio === 'custom') {
    const normalized = normalizeCustomAspectRatio(customAspectRatio);
    if (normalized) {
      return { aspectRatio: `${normalized.width} / ${normalized.height}` };
    }
    return { aspectRatio: '16 / 9' };
  }
  if (aspectRatio === 'original') {
    if (
      typeof naturalWidth === 'number' &&
      typeof naturalHeight === 'number' &&
      Number.isFinite(naturalWidth) &&
      Number.isFinite(naturalHeight) &&
      naturalWidth > 0 &&
      naturalHeight > 0
    ) {
      const ratio = naturalWidth / naturalHeight;
      if (ratio >= 0.25 && ratio <= 4) {
        return { aspectRatio: `${naturalWidth} / ${naturalHeight}` };
      }
      const clamped = Math.round(Math.min(4, Math.max(0.25, ratio)) * 1000) / 1000;
      return { aspectRatio: `${clamped} / 1` };
    }
    const safeCss = aspectRatioPresetToCss(fallbackAspectRatio);
    if (safeCss) {
      return { aspectRatio: safeCss };
    }
  }
  return undefined;
}

export const SUPPORTED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.ogv',
  '.ogg',
  '.mkv',
  '.avi',
  '.3gp',
  '.mpeg',
  '.mpg',
] as const;

export const SUPPORTED_IMAGE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.gif',
  '.svg',
] as const;

export function isVideoAssetUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  const clean = trimmed.split(/[?#]/)[0].toLowerCase();
  return (
    trimmed.toLowerCase().startsWith('data:video/') ||
    trimmed.toLowerCase().startsWith('blob:') ||
    SUPPORTED_VIDEO_EXTENSIONS.some((ext) => clean.endsWith(ext))
  );
}

export function isImageAssetUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  const clean = trimmed.split(/[?#]/)[0].toLowerCase();
  return (
    trimmed.toLowerCase().startsWith('data:image/') ||
    SUPPORTED_IMAGE_EXTENSIONS.some((ext) => clean.endsWith(ext))
  );
}

/**
 * Resolves effective media sizing, aspect ratio, fit, focal coordinates, zoom, crop,
 * and optional per-device alternate media URL.
 * Authoritative Priority:
 *   1. Explicit device override (responsiveMedia[device])
 *   2. Explicit Base configuration (base)
 *   3. Device/component sensible default (deviceDefaults[device])
 */
export function resolveMediaForDevice(
  device: DeviceBreakpoint,
  base: {
    mediaUrl?: string;
    aspectRatio?: MediaAspectRatio;
    customAspectRatio?: MediaCustomAspectRatio;
    fit?: MediaFitMode;
    focalPoint?: MediaFocalPoint;
    focalX?: number;
    focalY?: number;
    zoom?: number;
    crop?: MediaCropRect;
    heightScale?: DeviceHeightScale;
  },
  responsiveMedia?: ResponsiveMediaOverrides,
  deviceDefaults?: Partial<Record<DeviceBreakpoint, DeviceMediaOverride>>
): ResolvedMediaSettings {
  const deviceDefault = deviceDefaults?.[device] || {};
  const explicit = responsiveMedia?.[device] || {};

  const aspectRatio: MediaAspectRatio =
    explicit.aspectRatio && explicit.aspectRatio !== 'auto'
      ? explicit.aspectRatio
      : base.aspectRatio && base.aspectRatio !== 'auto'
      ? base.aspectRatio
      : deviceDefault.aspectRatio || 'auto';

  const focalPoint: MediaFocalPoint =
    explicit.focalPoint || base.focalPoint || deviceDefault.focalPoint || 'center';

  const basePresetCoords = focalPointToCoordinates(base.focalPoint || deviceDefault.focalPoint || 'center');
  const resolvedPresetCoords = focalPointToCoordinates(focalPoint);

  let focalX = resolvedPresetCoords.x;
  let focalY = resolvedPresetCoords.y;

  if (typeof explicit.focalX === 'number' && Number.isFinite(explicit.focalX)) {
    focalX = clampPercentage(explicit.focalX, resolvedPresetCoords.x);
  } else if (explicit.focalPoint) {
    focalX = focalPointToCoordinates(explicit.focalPoint).x;
  } else if (typeof base.focalX === 'number' && Number.isFinite(base.focalX)) {
    focalX = clampPercentage(base.focalX, basePresetCoords.x);
  } else if (typeof deviceDefault.focalX === 'number' && Number.isFinite(deviceDefault.focalX)) {
    focalX = clampPercentage(deviceDefault.focalX, resolvedPresetCoords.x);
  }

  if (typeof explicit.focalY === 'number' && Number.isFinite(explicit.focalY)) {
    focalY = clampPercentage(explicit.focalY, resolvedPresetCoords.y);
  } else if (explicit.focalPoint) {
    focalY = focalPointToCoordinates(explicit.focalPoint).y;
  } else if (typeof base.focalY === 'number' && Number.isFinite(base.focalY)) {
    focalY = clampPercentage(base.focalY, basePresetCoords.y);
  } else if (typeof deviceDefault.focalY === 'number' && Number.isFinite(deviceDefault.focalY)) {
    focalY = clampPercentage(deviceDefault.focalY, resolvedPresetCoords.y);
  }

  const customAspectRatio =
    normalizeCustomAspectRatio(explicit.customAspectRatio) ||
    normalizeCustomAspectRatio(base.customAspectRatio) ||
    normalizeCustomAspectRatio(deviceDefault.customAspectRatio);

  const explicitMediaUrl = typeof explicit.mediaUrl === 'string' ? explicit.mediaUrl.trim() : '';
  const baseMediaUrl = typeof base.mediaUrl === 'string' ? base.mediaUrl.trim() : '';
  const defaultMediaUrl = typeof deviceDefault.mediaUrl === 'string' ? deviceDefault.mediaUrl.trim() : '';

  return {
    mediaUrl: explicitMediaUrl || baseMediaUrl || defaultMediaUrl || undefined,
    aspectRatio,
    customAspectRatio,
    fit: explicit.fit || base.fit || deviceDefault.fit || 'cover',
    focalPoint,
    focalX,
    focalY,
    zoom: clampZoom(explicit.zoom ?? base.zoom ?? deviceDefault.zoom, 100),
    crop: normalizeCropRect(explicit.crop ?? base.crop ?? deviceDefault.crop),
    heightScale: explicit.heightScale || base.heightScale || deviceDefault.heightScale || 'standard',
  };
}

export function hasCustomMediaFraming(resolved: ResolvedMediaSettings): boolean {
  const preset = focalPointToCoordinates(resolved.focalPoint);
  return (
    resolved.zoom > 100 ||
    !isFullFrameCrop(resolved.crop) ||
    Math.abs(resolved.focalX - preset.x) > 0.25 ||
    Math.abs(resolved.focalY - preset.y) > 0.25
  );
}

/**
 * Generates non-distorting inline CSS styles for focal position, uniform zoom, and crop window.
 * Returns undefined when default framing applies so unconfigured public elements render identically.
 */
export function getMediaFramingStyle(
  resolved: ResolvedMediaSettings
): Record<string, string> | undefined {
  if (!hasCustomMediaFraming(resolved)) {
    return undefined;
  }

  const fullCrop = isFullFrameCrop(resolved.crop);
  const cropScale = fullCrop
    ? 1
    : Math.min(4, Math.max(1, 100 / Math.min(resolved.crop.width, resolved.crop.height)));
  const totalScale = Math.min(4, Math.round((resolved.zoom / 100) * cropScale * 1000) / 1000);

  const effectiveX = fullCrop
    ? resolved.focalX
    : clampPercentage(resolved.crop.x + resolved.crop.width * (resolved.focalX / 100));
  const effectiveY = fullCrop
    ? resolved.focalY
    : clampPercentage(resolved.crop.y + resolved.crop.height * (resolved.focalY / 100));

  const style: Record<string, string> = {
    objectPosition: `${effectiveX}% ${effectiveY}%`,
  };

  if (totalScale > 1.001) {
    style.transformOrigin = `${effectiveX}% ${effectiveY}%`;
    style.transform = `scale(${totalScale})`;
  }

  return style;
}

/**
 * Resolves section-level layout overrides (padding density, mobile layout style, tablet columns).
 */
export function resolveSectionLayoutForDevice(
  device: DeviceBreakpoint,
  responsiveLayout?: ResponsiveSectionOverrides,
  defaults?: Partial<Record<DeviceBreakpoint, SectionLayoutOverride>>
): Required<SectionLayoutOverride> {
  const deviceDefault = defaults?.[device] || {};
  const explicit = responsiveLayout?.[device] || {};

  return {
    paddingY: explicit.paddingY || deviceDefault.paddingY || (device === 'mobile' ? 'compact' : 'standard'),
    mobileLayout: explicit.mobileLayout || deviceDefault.mobileLayout || 'carousel',
    columnsTablet: explicit.columnsTablet || deviceDefault.columnsTablet || 3,
    columnsLaptop: explicit.columnsLaptop || deviceDefault.columnsLaptop || 4,
  };
}

export function getSectionPaddingClass(
  device: DeviceBreakpoint,
  paddingY: 'compact' | 'standard' | 'spacious'
): string {
  if (device === 'mobile') {
    if (paddingY === 'compact') return 'py-14';
    if (paddingY === 'spacious') return 'py-24';
    return 'py-16';
  }
  if (device === 'tablet') {
    if (paddingY === 'compact') return 'py-16';
    if (paddingY === 'spacious') return 'py-28';
    return 'py-20';
  }
  if (paddingY === 'compact') return 'py-20';
  if (paddingY === 'spacious') return 'py-36';
  return 'py-28';
}
