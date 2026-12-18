/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Video Frame Grabber & Dynamic Aspect-Ratio Thumbnail Extraction Engine
 * Scrubs through browser-playable videos and extracts crisp poster covers in any aspect ratio.
 */

import type {
  MediaAspectRatio,
  MediaCropRect,
  MediaCustomAspectRatio,
} from '../data/siteContent.ts';
import {
  getNumericAspectRatio,
  normalizeCropRect,
  clampPercentage,
} from './responsiveMedia.ts';
import { formatAspectRatioLabel } from '../lib/cmsMediaLibrary.ts';

function isCrossOriginMediaUrl(url: string): boolean {
  if (typeof window === 'undefined') return false;
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    return new URL(url, window.location.origin).origin !== window.location.origin;
  } catch {
    return false;
  }
}

function cleanupInternalVideo(video: HTMLVideoElement): void {
  try {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  } catch {
    // ignore teardown cleanup errors
  }
}

export function computeTargetDimensionsForAspectRatio(
  srcWidth: number,
  srcHeight: number,
  aspectRatio: MediaAspectRatio = '9:16',
  customAspectRatio?: MediaCustomAspectRatio,
  maxLongSide = 960
): { width: number; height: number; ratio: number } {
  const safeSrcW = Math.max(1, srcWidth || 1080);
  const safeSrcH = Math.max(1, srcHeight || 1920);
  const numeric =
    aspectRatio === 'original' || aspectRatio === 'auto'
      ? safeSrcW / safeSrcH
      : getNumericAspectRatio(aspectRatio, customAspectRatio, safeSrcW, safeSrcH) || 9 / 16;

  if (numeric >= 1) {
    const width = Math.round(maxLongSide);
    const height = Math.max(120, Math.round(maxLongSide / numeric));
    return { width, height, ratio: width / height };
  }
  const height = Math.round(maxLongSide);
  const width = Math.max(120, Math.round(maxLongSide * numeric));
  return { width, height, ratio: width / height };
}

/**
 * Calculates cover cropping coordinates for an HTML5 Canvas supporting custom aspect ratio,
 * focal coordinates (0..100%), and optional normalized crop region.
 */
export function calculateCoverCrop(
  srcWidth: number,
  srcHeight: number,
  targetRatioOrWidth: number = 9 / 16,
  targetHeight?: number,
  options?: {
    focalX?: number;
    focalY?: number;
    crop?: MediaCropRect;
  }
): { sx: number; sy: number; sWidth: number; sHeight: number } {
  const targetRatio = targetHeight ? targetRatioOrWidth / targetHeight : targetRatioOrWidth;
  const crop = normalizeCropRect(options?.crop);
  const regionX = (crop.x / 100) * srcWidth;
  const regionY = (crop.y / 100) * srcHeight;
  const regionW = Math.max(1, (crop.width / 100) * srcWidth);
  const regionH = Math.max(1, (crop.height / 100) * srcHeight);

  const focalX = clampPercentage(options?.focalX, 50) / 100;
  const focalY = clampPercentage(options?.focalY, 50) / 100;
  const currentRatio = regionW / regionH;

  if (currentRatio > targetRatio) {
    const sWidth = regionH * targetRatio;
    const maxOffset = Math.max(0, regionW - sWidth);
    const sx = regionX + maxOffset * focalX;
    return { sx, sy: regionY, sWidth, sHeight: regionH };
  }

  const sHeight = regionW / targetRatio;
  const maxOffset = Math.max(0, regionH - sHeight);
  const sy = regionY + maxOffset * focalY;
  return { sx: regionX, sy, sWidth: regionW, sHeight };
}

export interface CapturedVideoFrameResult {
  dataUrl: string;
  width: number;
  height: number;
  durationSeconds: number;
  detectedAspectRatio: string | null;
}

/**
 * Captures a single frame from an active video element or URL at a specific timestamp,
 * returning both the encoded image data URL and detected natural video metadata.
 */
export async function captureVideoFrameWithMetadata(
  videoSource: HTMLVideoElement | string,
  timeInSeconds: number,
  options?: {
    targetWidth?: number;
    targetHeight?: number;
    aspectRatio?: MediaAspectRatio;
    customAspectRatio?: MediaCustomAspectRatio;
    focalX?: number;
    focalY?: number;
    crop?: MediaCropRect;
  }
): Promise<CapturedVideoFrameResult> {
  if (typeof window === 'undefined') {
    throw new Error('Video frame capture is only supported in browser environments');
  }

  let video: HTMLVideoElement;
  let isInternalElement = false;

  if (typeof videoSource === 'string') {
    isInternalElement = true;
    video = document.createElement('video');
    if (isCrossOriginMediaUrl(videoSource)) {
      video.crossOrigin = 'anonymous';
    }
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoSource;
  } else {
    video = videoSource;
  }

  try {
    if (isInternalElement) {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('Video loading timed out')), 10000);
        video.onloadedmetadata = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        video.onerror = () => {
          window.clearTimeout(timeout);
          reject(
            new Error(
              'This video codec or cross-origin policy cannot be decoded in-browser for frame capture. Upload a custom poster image instead.'
            )
          );
        };
      });
    }

    const durationSeconds = Number.isFinite(video.duration) ? video.duration : 0;
    const safeTime = Math.max(0, Math.min(timeInSeconds, durationSeconds || timeInSeconds));
    await new Promise<void>((resolve) => {
      let resolved = false;
      const onSeeked = () => {
        if (!resolved) {
          resolved = true;
          video.removeEventListener('seeked', onSeeked);
          resolve();
        }
      };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = safeTime;
      window.setTimeout(onSeeked, 650);
    });

    const natWidth = video.videoWidth || options?.targetWidth || 1080;
    const natHeight = video.videoHeight || options?.targetHeight || 1920;

    let outWidth = options?.targetWidth || 0;
    let outHeight = options?.targetHeight || 0;
    if (!outWidth || !outHeight) {
      const dims = computeTargetDimensionsForAspectRatio(
        natWidth,
        natHeight,
        options?.aspectRatio || '9:16',
        options?.customAspectRatio,
        960
      );
      outWidth = dims.width;
      outHeight = dims.height;
    }

    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context');
    }

    const { sx, sy, sWidth, sHeight } = calculateCoverCrop(
      natWidth,
      natHeight,
      outWidth,
      outHeight,
      {
        focalX: options?.focalX,
        focalY: options?.focalY,
        crop: options?.crop,
      }
    );

    ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, outWidth, outHeight);

    let dataUrl = '';
    try {
      const webpUrl = canvas.toDataURL('image/webp', 0.88);
      if (webpUrl.startsWith('data:image/webp')) {
        dataUrl = webpUrl;
      } else {
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
        dataUrl = jpegUrl.startsWith('data:image/') ? jpegUrl : webpUrl;
      }
    } catch {
      try {
        dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      } catch {
        throw new Error(
          'Browser security (CORS) or video codec blocked frame capture. Upload a custom poster image manually instead.'
        );
      }
    }

    return {
      dataUrl,
      width: outWidth,
      height: outHeight,
      durationSeconds,
      detectedAspectRatio: formatAspectRatioLabel(natWidth, natHeight),
    };
  } finally {
    if (isInternalElement) {
      cleanupInternalVideo(video);
    }
  }
}

/**
 * Backwards-compatible single-frame capture wrapper.
 */
export async function captureVideoFrame(
  videoSource: HTMLVideoElement | string,
  timeInSeconds: number,
  targetWidth: number = 540,
  targetHeight: number = 960
): Promise<string> {
  const result = await captureVideoFrameWithMetadata(videoSource, timeInSeconds, {
    targetWidth,
    targetHeight,
  });
  return result.dataUrl;
}

export interface ExtractedFrame {
  time: number;
  label: string;
  dataUrl: string;
}

/**
 * Automatically extracts an array of equidistant preview frames across the video duration
 * matching the requested aspect ratio and cleaning up internal video elements unconditionally.
 */
export async function extractFrameGrid(
  videoUrl: string,
  count: number = 5,
  targetWidth?: number,
  targetHeight?: number,
  options?: {
    aspectRatio?: MediaAspectRatio;
    customAspectRatio?: MediaCustomAspectRatio;
    focalX?: number;
    focalY?: number;
    crop?: MediaCropRect;
  }
): Promise<ExtractedFrame[]> {
  if (typeof window === 'undefined') return [];

  const video = document.createElement('video');
  if (isCrossOriginMediaUrl(videoUrl)) {
    video.crossOrigin = 'anonymous';
  }
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = videoUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Video metadata timeout')), 10000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Browser could not decode this video container for frame extraction.'));
      };
    });

    const duration = video.duration || 5;
    const natWidth = video.videoWidth || 1080;
    const natHeight = video.videoHeight || 1920;
    const computed =
      targetWidth && targetHeight
        ? { width: targetWidth, height: targetHeight }
        : computeTargetDimensionsForAspectRatio(
            natWidth,
            natHeight,
            options?.aspectRatio || '9:16',
            options?.customAspectRatio,
            480
          );

    const results: ExtractedFrame[] = [];
    for (let i = 0; i < count; i++) {
      const pct = (i + 1) / (count + 1);
      const time = Math.round(duration * pct * 10) / 10;
      const captured = await captureVideoFrameWithMetadata(video, time, {
        targetWidth: computed.width,
        targetHeight: computed.height,
        focalX: options?.focalX,
        focalY: options?.focalY,
        crop: options?.crop,
      });

      const mins = Math.floor(time / 60);
      const secs = Math.floor(time % 60);
      const label = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

      results.push({ time, label, dataUrl: captured.dataUrl });
    }

    return results;
  } catch (err) {
    console.warn('Frame grid extraction warning:', err);
    return [];
  } finally {
    cleanupInternalVideo(video);
  }
}
