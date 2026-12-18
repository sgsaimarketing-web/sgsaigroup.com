/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Persistent Media Upload Service
 * Routes uploads to Supabase Storage (Cloudflare Pages compatible) when configured,
 * with local Express (/api/upload-media) fallback during local Node development.
 */

import {
  getSupabaseClient,
  getSupabaseConfig,
  isSupabaseConfigured,
  SUPABASE_MEDIA_BUCKET,
} from './supabase.ts';

export interface MediaUploadResult {
  url: string;
  provider: 'supabase' | 'server';
  sizeBytes: number;
  storagePath: string;
  playbackWarning?: string | null;
  sha256Hash?: string;
}

export class PauseUploadError extends Error {
  constructor(message = 'Upload paused.') {
    super(message);
    this.name = 'PauseUploadError';
  }
}

export interface CmsStoredMediaObject {
  name: string;
  storagePath: string;
  url: string;
  folder: 'images' | 'videos' | 'posters';
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export const MAX_IMAGE_UPLOAD_MB = 15;
export const MAX_VIDEO_UPLOAD_MB = 50;
export const MAX_IMAGE_UPLOAD_BYTES = MAX_IMAGE_UPLOAD_MB * 1024 * 1024; // 15 MB
export const MAX_VIDEO_UPLOAD_BYTES = MAX_VIDEO_UPLOAD_MB * 1024 * 1024; // 50 MB
export const TUS_CHUNK_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB chunk size required by Supabase Storage TUS

export type MediaUploadFolder = 'images' | 'videos' | 'posters';

export const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
]);

export const ALLOWED_VIDEO_EXTENSIONS = new Set([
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
]);

export const VIDEO_FILE_INPUT_ACCEPT =
  '.mp4,.m4v,.mov,.webm,.ogv,.ogg,.mkv,.avi,.3gp,.mpeg,.mpg,video/*';
export const IMAGE_FILE_INPUT_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif';
export const MEDIA_FILE_INPUT_ACCEPT = `${IMAGE_FILE_INPUT_ACCEPT},${VIDEO_FILE_INPUT_ACCEPT}`;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/x-m4v',
  'video/m4v',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'application/ogg',
  'video/x-matroska',
  'video/matroska',
  'video/x-msvideo',
  'video/avi',
  'video/msvideo',
  'video/3gpp',
  'video/mpeg',
  'video/x-mpeg',
]);

const UNSAFE_OR_BLOCKED_EXTENSIONS = new Set([
  '.svg',
  '.svgz',
  '.html',
  '.htm',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.php',
  '.py',
  '.rb',
  '.pl',
  '.sh',
  '.bash',
  '.bat',
  '.cmd',
  '.ps1',
  '.exe',
  '.dll',
  '.bin',
  '.msi',
  '.dmg',
  '.app',
  '.apk',
  '.jar',
  '.wasm',
  '.swf',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.rar',
]);

export interface MediaValidationResult {
  ok: true;
  kind: 'image' | 'video';
  resolvedFolder: MediaUploadFolder;
  safeName: string;
  ext: string;
  contentType: string;
  sizeBytes: number;
}

export interface VideoPlaybackCompatibility {
  browserSupported: 'likely' | 'maybe' | 'unlikely';
  warning: string | null;
}

export function inferMediaKindFromFile(
  file: Pick<Blob, 'type'>,
  fileName?: string
): 'image' | 'video' | 'unknown' {
  const rawBase = (fileName || '').split(/[\\/]/).pop() || '';
  const dotIdx = rawBase.lastIndexOf('.');
  const ext = dotIdx >= 0 ? rawBase.slice(dotIdx).toLowerCase() : '';
  if (ALLOWED_VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (ALLOWED_IMAGE_EXTENSIONS.has(ext)) return 'image';

  const mimeBase = (file.type || '').split(';')[0].trim().toLowerCase();
  if (mimeBase.startsWith('video/') && !mimeBase.includes('svg')) return 'video';
  if (ALLOWED_IMAGE_MIMES.has(mimeBase)) return 'image';
  return 'unknown';
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function checkBrowserVideoPlaybackCompatibility(
  ext: string,
  contentType: string
): VideoPlaybackCompatibility {
  const normalizedExt = ext.toLowerCase();
  const limitedInlineExts = new Set(['.mkv', '.avi', '.mpeg', '.mpg', '.3gp']);

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    try {
      const probe = document.createElement('video');
      if (typeof probe.canPlayType === 'function') {
        const support = probe.canPlayType(contentType);
        if (support === '' || (limitedInlineExts.has(normalizedExt) && support !== 'probably')) {
          return {
            browserSupported: 'unlikely',
            warning: `Uploaded ${normalizedExt.toUpperCase()} successfully, but this container/codec may not play inline in all browsers. Re-export as MP4 (H.264/AAC) or WebM for universal playback.`,
          };
        }
        if (normalizedExt === '.mov' && support === 'maybe') {
          return {
            browserSupported: 'maybe',
            warning:
              'Uploaded MOV successfully. If preview fails in Chrome/Edge (for example HEVC/ProRes MOV), re-export as MP4 (H.264/AAC) for universal browser playback.',
          };
        }
        return { browserSupported: 'likely', warning: null };
      }
    } catch {
      // fallback to extension check below
    }
  }

  if (limitedInlineExts.has(normalizedExt)) {
    return {
      browserSupported: 'unlikely',
      warning: `Uploaded ${normalizedExt.toUpperCase()} successfully, but browsers rarely play this container inline. Export as MP4 (H.264/AAC) or WebM for universal playback.`,
    };
  }
  if (normalizedExt === '.mov') {
    return {
      browserSupported: 'maybe',
      warning:
        'Uploaded MOV successfully. For guaranteed inline playback across Chrome, Safari, and mobile devices, MP4 (H.264/AAC) or WebM is recommended.',
    };
  }
  return { browserSupported: 'likely', warning: null };
}

export function validateMediaUploadFile(
  file: Pick<Blob, 'size' | 'type'>,
  options: {
    fileName: string;
    folder?: MediaUploadFolder | 'auto';
    contentType?: string;
  }
): MediaValidationResult {
  const folder = options.folder || 'images';
  const rawBase = (options.fileName || '').split(/[\\/]/).pop() || '';
  const cleaned = rawBase.replace(/[^a-zA-Z0-9._-]/g, '_');
  const dotIdx = cleaned.lastIndexOf('.');
  const ext = dotIdx >= 0 ? cleaned.slice(dotIdx).toLowerCase() : '';

  if (!cleaned || !ext) {
    throw new Error(
      'File must include a supported extension (.jpg, .png, .webp, .avif for images; .mp4, .m4v, .mov, .webm, .mkv, .avi, .ogv for videos).'
    );
  }

  if (UNSAFE_OR_BLOCKED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported or unsafe file type "${ext}". Upload raster images (JPG, PNG, WebP, AVIF) or videos (MP4, MOV, M4V, WebM, MKV, AVI, OGV) only.`
    );
  }

  const rawExplicitMime = (options.contentType || file.type || '').trim().toLowerCase();
  const explicitMime = rawExplicitMime.split(';')[0].trim();
  if (
    explicitMime.includes('svg') ||
    explicitMime.includes('html') ||
    explicitMime.includes('javascript') ||
    explicitMime.includes('ecmascript') ||
    explicitMime.includes('executable') ||
    explicitMime.includes('x-msdownload')
  ) {
    throw new Error(
      `Blocked MIME type "${explicitMime}". Only approved image and video assets are allowed.`
    );
  }

  const isImageExt = ALLOWED_IMAGE_EXTENSIONS.has(ext);
  const isVideoExt = ALLOWED_VIDEO_EXTENSIONS.has(ext);

  if (!isImageExt && !isVideoExt) {
    throw new Error(
      `Unsupported file extension "${ext}". Allowed images: JPG, PNG, WebP, AVIF. Allowed videos: MP4, M4V, MOV, WebM, MKV, AVI, OGV, 3GP, MPEG.`
    );
  }

  if (folder === 'videos' && !isVideoExt) {
    throw new Error(
      'Video uploads accept .mp4, .m4v, .mov, .webm, .mkv, .avi, .ogv, .3gp, or .mpeg files.'
    );
  }
  if (folder === 'posters' && !isImageExt) {
    throw new Error('Poster and cover uploads only accept .jpg, .jpeg, .png, .webp, or .avif images.');
  }
  if (folder === 'images' && !isImageExt) {
    throw new Error('Image uploads only accept .jpg, .jpeg, .png, .webp, or .avif files.');
  }

  const kind: 'image' | 'video' = isVideoExt ? 'video' : 'image';

  if (
    explicitMime &&
    explicitMime !== 'application/octet-stream' &&
    explicitMime !== 'binary/octet-stream'
  ) {
    const validMime =
      kind === 'video'
        ? ALLOWED_VIDEO_MIMES.has(explicitMime) || explicitMime.startsWith('video/')
        : ALLOWED_IMAGE_MIMES.has(explicitMime);
    if (!validMime) {
      throw new Error(
        `File MIME type "${explicitMime}" does not match allowed ${kind} formats.`
      );
    }
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error('Selected file is empty (0 bytes).');
  }

  const maxBytes = kind === 'video' ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES;
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `${kind === 'video' ? 'Video' : 'Image'} (${sizeMb} MB) exceeds the ${maxMb} MB maximum upload limit.`
    );
  }

  const contentType = guessContentType(ext, explicitMime);
  const resolvedFolder: MediaUploadFolder =
    kind === 'video' ? 'videos' : folder === 'posters' ? 'posters' : 'images';

  return {
    ok: true,
    kind,
    resolvedFolder,
    safeName: cleaned,
    ext,
    contentType,
    sizeBytes: file.size,
  };
}

function bytesEqual(bytes: Uint8Array, expected: number[], offset = 0): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((value, index) => bytes[offset + index] === value);
}

/**
 * Shared binary signature verification used by both browser preflight validation
 * and Express `/api/upload-media`. Confirms magic bytes match the declared extension.
 */
export function matchesMediaSignatureBytes(bytes: Uint8Array, ext: string): boolean {
  const ascii = new TextDecoder('latin1').decode(bytes);
  switch (ext.toLowerCase()) {
    case '.jpg':
    case '.jpeg':
      return bytesEqual(bytes, [0xff, 0xd8, 0xff]);
    case '.png':
      return bytesEqual(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case '.webp':
      return ascii.slice(0, 4) === 'RIFF' && ascii.slice(8, 12) === 'WEBP';
    case '.avif':
      return (
        ascii.slice(4, 8) === 'ftyp' && /(avif|avis|mif1|msf1)/.test(ascii.slice(8, 28))
      );
    case '.webm':
    case '.mkv':
      return bytesEqual(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
    case '.mp4':
    case '.m4v':
    case '.3gp':
      return bytes.length >= 12 && ascii.slice(4, 8) === 'ftyp';
    case '.mov':
      return (
        bytes.length >= 8 && /^(ftyp|moov|mdat|wide|free|skip)$/.test(ascii.slice(4, 8))
      );
    case '.ogv':
    case '.ogg':
      return ascii.slice(0, 4) === 'OggS';
    case '.avi':
      return ascii.slice(0, 4) === 'RIFF' && ascii.slice(8, 12) === 'AVI ';
    case '.mpeg':
    case '.mpg':
      return (
        bytesEqual(bytes, [0x00, 0x00, 0x01, 0xba]) ||
        bytesEqual(bytes, [0x00, 0x00, 0x01, 0xb3])
      );
    default:
      return false;
  }
}

/**
 * Confirms that the file header matches the approved extension. Browser-supplied
 * MIME types and filenames are user-controlled and are not a security boundary.
 */
export async function validateMediaFileSignature(
  file: Blob,
  validated: MediaValidationResult
): Promise<void> {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (!matchesMediaSignatureBytes(bytes, validated.ext)) {
    throw new Error(
      `The file contents do not match the ${validated.ext.toUpperCase()} extension. Export the original asset again instead of renaming its extension.`
    );
  }
}

function guessContentType(ext: string, explicitType?: string): string {
  const lowerMime = (explicitType || '').split(';')[0].trim().toLowerCase();
  if (
    lowerMime &&
    lowerMime !== 'application/octet-stream' &&
    lowerMime !== 'binary/octet-stream' &&
    (ALLOWED_IMAGE_MIMES.has(lowerMime) ||
      ALLOWED_VIDEO_MIMES.has(lowerMime) ||
      lowerMime.startsWith('video/'))
  ) {
    if (lowerMime === 'image/jpg') return 'image/jpeg';
    if (lowerMime === 'video/m4v') return 'video/x-m4v';
    return lowerMime;
  }
  switch (ext.toLowerCase()) {
    case '.mp4':
      return 'video/mp4';
    case '.m4v':
      return 'video/x-m4v';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
    case '.ogv':
    case '.ogg':
      return 'video/ogg';
    case '.mkv':
      return 'video/x-matroska';
    case '.avi':
      return 'video/x-msvideo';
    case '.3gp':
      return 'video/3gpp';
    case '.mpeg':
    case '.mpg':
      return 'video/mpeg';
    case '.webp':
      return 'image/webp';
    case '.avif':
      return 'image/avif';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    default:
      return 'application/octet-stream';
  }
}

export function resolveImageExtensionFromMime(
  mimeType: string,
  fallbackExt = '.webp'
): string {
  const normalized = (mimeType || '').split(';')[0].trim().toLowerCase();
  switch (normalized) {
    case 'image/webp':
      return '.webp';
    case 'image/png':
      return '.png';
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/avif':
      return '.avif';
    default:
      return fallbackExt;
  }
}

export function applyMimeExtensionToFileName(fileName: string, mimeType: string): string {
  const cleanName = (fileName || 'asset').trim() || 'asset';
  const ext = resolveImageExtensionFromMime(mimeType, '');
  if (!ext) return cleanName;
  const lastSlash = Math.max(cleanName.lastIndexOf('/'), cleanName.lastIndexOf('\\'));
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot > lastSlash) {
    return `${cleanName.slice(0, lastDot)}${ext}`;
  }
  return `${cleanName}${ext}`;
}

function sniffRasterImageMime(bytes: Uint8Array): string | null {
  if (matchesMediaSignatureBytes(bytes, '.png')) return 'image/png';
  if (matchesMediaSignatureBytes(bytes, '.jpg')) return 'image/jpeg';
  if (matchesMediaSignatureBytes(bytes, '.webp')) return 'image/webp';
  if (matchesMediaSignatureBytes(bytes, '.avif')) return 'image/avif';
  return null;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('Invalid image data URL payload.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1).trim();
  const mimeMatch = /^data:([^;,]+);base64/i.exec(header);

  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  let mime = mimeMatch ? mimeMatch[1].trim().toLowerCase() : '';
  if (mime === 'image/jpg') {
    mime = 'image/jpeg';
  }
  const sniffed = sniffRasterImageMime(bytes.slice(0, 64));
  if (!mime || mime === 'application/octet-stream' || (sniffed && sniffed !== mime)) {
    mime = sniffed || mime || 'image/png';
  }

  return new Blob([bytes], { type: mime });
}

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function formatSupabaseUploadErrorMessage(rawMessage: string, fileSizeBytes: number): string {
  const msg = (rawMessage || '').trim();
  const sizeMb = (fileSizeBytes / (1024 * 1024)).toFixed(1);
  if (/payload too large|maximum allowed size|413|entity too large|object exceeded/i.test(msg)) {
    return (
      `Video (${sizeMb} MB) exceeded your Supabase Storage file-size limit (max ${MAX_VIDEO_UPLOAD_MB} MB). ` +
      'Verify Supabase Dashboard -> Storage -> Settings -> Global file size limit matches 50 MB.'
    );
  }
  if (/mime type|not supported|invalid content type/i.test(msg)) {
    return (
      `Supabase Storage bucket rejected this file MIME type (${msg}). ` +
      'Run the latest supabase/schema.sql in Supabase SQL Editor to update allowed_mime_types on cms-media.'
    );
  }
  if (/401|403|jwt|expired|unauthorized/i.test(msg)) {
    return 'Your administrator session expired during upload. Sign in again and retry.';
  }
  return `Supabase upload failed: ${msg || 'Unknown storage error'}`;
}

export interface ChunkResponse {
  status: number;
  responseText: string;
  location?: string | null;
  uploadOffset?: number | null;
}

function sendXhrChunk(options: {
  method: 'PATCH' | 'POST';
  url: string;
  headers: Record<string, string>;
  body: Blob;
  signal?: AbortSignal;
  onProgress?: (loaded: number) => void;
}): Promise<ChunkResponse> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new DOMException('Upload cancelled.', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;

    const onAbortSignal = () => {
      if (!settled) {
        settled = true;
        xhr.abort();
        reject(new DOMException('Upload cancelled.', 'AbortError'));
      }
    };

    options.signal?.addEventListener('abort', onAbortSignal, { once: true });

    xhr.open(options.method, options.url, true);
    xhr.timeout = 10 * 60 * 1000;

    for (const [k, v] of Object.entries(options.headers)) {
      xhr.setRequestHeader(k, v);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && options.onProgress) {
        options.onProgress(evt.loaded);
      }
    };

    xhr.onload = () => {
      options.signal?.removeEventListener('abort', onAbortSignal);
      if (settled) return;
      settled = true;
      const offsetHeader = xhr.getResponseHeader('Upload-Offset');
      const parsedOffset = offsetHeader !== null ? Number.parseInt(offsetHeader, 10) : NaN;
      resolve({
        status: xhr.status,
        responseText: xhr.responseText || '',
        location: xhr.getResponseHeader('Location'),
        uploadOffset: Number.isFinite(parsedOffset) ? parsedOffset : null,
      });
    };

    xhr.onerror = () => {
      options.signal?.removeEventListener('abort', onAbortSignal);
      if (settled) return;
      settled = true;
      reject(new Error('Network connection interrupted during upload.'));
    };

    xhr.ontimeout = () => {
      options.signal?.removeEventListener('abort', onAbortSignal);
      if (settled) return;
      settled = true;
      reject(new Error('Upload timed out while waiting for server response.'));
    };

    xhr.send(options.body);
  });
}

// In-memory TUS session recovery cache (valid for 15 minutes within browser session)
interface CachedTusSession {
  uploadUrl: string;
  storagePath: string;
  createdAt: number;
}

const tusSessionCache = new Map<string, CachedTusSession>();
const TUS_SESSION_TTL_MS = 15 * 60 * 1000;

export function clearTusSessionCacheForTests(): void {
  tusSessionCache.clear();
}

async function queryTusUploadOffset(options: {
  uploadUrl: string;
  accessToken: string;
  anonKey: string;
  signal?: AbortSignal;
  fetchFn: typeof fetch;
}): Promise<{ ok: boolean; status: number; offset: number | null }> {
  const res = await options.fetchFn(options.uploadUrl, {
    method: 'HEAD',
    signal: options.signal,
    headers: {
      Authorization: `Bearer ${options.accessToken}`,
      ...(options.anonKey ? { apikey: options.anonKey } : {}),
      'Tus-Resumable': '1.0.0',
    },
  });
  if (!res.ok) {
    return { ok: false, status: res.status, offset: null };
  }
  const rawOffset = res.headers.get('Upload-Offset');
  const parsed = rawOffset !== null ? Number.parseInt(rawOffset, 10) : NaN;
  return {
    ok: true,
    status: res.status,
    offset: Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
  };
}

async function deleteIncompleteTusUpload(options: {
  uploadUrl: string;
  accessToken: string;
  anonKey: string;
  fetchFn: typeof fetch;
}): Promise<void> {
  try {
    await options.fetchFn(options.uploadUrl, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        ...(options.anonKey ? { apikey: options.anonKey } : {}),
        'Tus-Resumable': '1.0.0',
      },
    });
  } catch {
    // Best-effort cleanup on explicit user abort
  }
}

export function resolveSupabaseTusEndpoints(supabaseOrigin: string): string[] {
  const normalized = (supabaseOrigin || '').replace(/\/+$/, '');
  if (!normalized) return [];
  try {
    const parsed = new URL(normalized);
    const match = /^([a-z0-9-]+)\.supabase\.co$/i.exec(parsed.hostname);
    if (match?.[1]) {
      const directStorageOrigin = `https://${match[1]}.storage.supabase.co`;
      return [
        `${directStorageOrigin}/storage/v1/upload/resumable`,
        `${parsed.origin}/storage/v1/upload/resumable`,
      ];
    }
    return [`${parsed.origin}/storage/v1/upload/resumable`];
  } catch {
    return [`${normalized}/storage/v1/upload/resumable`];
  }
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

class IncrementalSha256 {
  private h0 = 0x6a09e667;
  private h1 = 0xbb67ae85;
  private h2 = 0x3c6ef372;
  private h3 = 0xa54ff53a;
  private h4 = 0x510e527f;
  private h5 = 0x9b05688c;
  private h6 = 0x1f83d9ab;
  private h7 = 0x5be0cd19;
  private readonly buffer = new Uint8Array(64);
  private bufferLen = 0;
  private totalBytes = 0;
  private readonly w = new Uint32Array(64);

  update(chunk: Uint8Array): void {
    let offset = 0;
    this.totalBytes += chunk.length;

    while (offset < chunk.length) {
      const copyLen = Math.min(64 - this.bufferLen, chunk.length - offset);
      this.buffer.set(chunk.subarray(offset, offset + copyLen), this.bufferLen);
      this.bufferLen += copyLen;
      offset += copyLen;

      if (this.bufferLen === 64) {
        this.compress(this.buffer, 0);
        this.bufferLen = 0;
      }
    }
  }

  digestHex(): string {
    const bitLen = this.totalBytes * 8;
    const highBits = Math.floor(bitLen / 0x100000000) >>> 0;
    const lowBits = bitLen >>> 0;

    this.buffer[this.bufferLen++] = 0x80;
    if (this.bufferLen > 56) {
      this.buffer.fill(0, this.bufferLen, 64);
      this.compress(this.buffer, 0);
      this.bufferLen = 0;
    }
    this.buffer.fill(0, this.bufferLen, 56);

    const view = new DataView(this.buffer.buffer, this.buffer.byteOffset, 64);
    view.setUint32(56, highBits, false);
    view.setUint32(60, lowBits, false);
    this.compress(this.buffer, 0);

    const words = [this.h0, this.h1, this.h2, this.h3, this.h4, this.h5, this.h6, this.h7];
    return words.map((word) => (word >>> 0).toString(16).padStart(8, '0')).join('');
  }

  private compress(block: Uint8Array, offset: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i += 1) {
      const p = offset + i * 4;
      w[i] =
        ((block[p] << 24) | (block[p + 1] << 16) | (block[p + 2] << 8) | block[p + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        (((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
          ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
          (w[i - 15] >>> 3)) >>>
        0;
      const s1 =
        (((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
          ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
          (w[i - 2] >>> 10)) >>>
        0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = this.h0;
    let b = this.h1;
    let c = this.h2;
    let d = this.h3;
    let e = this.h4;
    let f = this.h5;
    let g = this.h6;
    let h = this.h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    this.h0 = (this.h0 + a) >>> 0;
    this.h1 = (this.h1 + b) >>> 0;
    this.h2 = (this.h2 + c) >>> 0;
    this.h3 = (this.h3 + d) >>> 0;
    this.h4 = (this.h4 + e) >>> 0;
    this.h5 = (this.h5 + f) >>> 0;
    this.h6 = (this.h6 + g) >>> 0;
    this.h7 = (this.h7 + h) >>> 0;
  }
}

const FULL_SHA256_SLICE_BYTES = 2 * 1024 * 1024; // 2 MB slices keep memory tiny & UI responsive

/**
 * Computes an exact, full-file FIPS 180-4 SHA-256 hex digest in bounded 2 MB slices,
 * yielding between slices so multi-megabyte videos never block the main UI thread.
 */
export async function computeFullFileSha256(
  file: Blob,
  options?: {
    signal?: AbortSignal;
    onProgress?: (hashedBytes: number, totalBytes: number) => void;
  }
): Promise<string> {
  if (options?.signal?.aborted) {
    throw new DOMException('Hashing cancelled.', 'AbortError');
  }

  const total = file.size;
  // Fast WebCrypto path for compact files (<= 4 MB)
  if (total <= 4 * 1024 * 1024 && typeof globalThis.crypto?.subtle?.digest === 'function') {
    const buf = await file.arrayBuffer();
    const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
    options?.onProgress?.(total, total);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  const hasher = new IncrementalSha256();
  let offset = 0;

  while (offset < total) {
    if (options?.signal?.aborted) {
      throw new DOMException('Hashing cancelled.', 'AbortError');
    }
    const end = Math.min(offset + FULL_SHA256_SLICE_BYTES, total);
    const sliceBytes = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    hasher.update(sliceBytes);
    offset = end;
    options?.onProgress?.(offset, total);

    if (offset < total) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return hasher.digestHex();
}

export async function computeMediaUploadFingerprint(
  file: Blob,
  context: {
    supabaseOrigin: string;
    userId: string;
    bucket: string;
    folder: string;
    safeName: string;
    contentType: string;
    sha256Hash?: string;
  }
): Promise<string> {
  const fullSha256 = context.sha256Hash || (await computeFullFileSha256(file));
  return [
    context.supabaseOrigin.replace(/\/+$/, ''),
    context.userId || 'anon',
    context.bucket,
    context.folder,
    context.safeName,
    String(file.size),
    context.contentType,
    fullSha256,
  ].join(':');
}

const MAX_CONFLICT_RESYNCS = 5;
const MAX_STALLED_OFFSET_ATTEMPTS = 3;

export async function uploadToSupabaseTusResumable(options: {
  supabaseUrl: string;
  anonKey: string;
  accessToken: string;
  bucket: string;
  storagePath: string;
  contentType: string;
  file: Blob;
  fingerprintKey?: string;
  signal?: AbortSignal;
  isPauseRequested?: () => boolean;
  onProgress?: (percent: number, stage: string) => void;
  refreshAccessToken?: () => Promise<string | null>;
  fetchFn?: typeof fetch;
  sendChunkFn?: typeof sendXhrChunk;
}): Promise<{ storagePath: string; offset: number; uploadUrl: string }> {
  const { supabaseUrl, anonKey, bucket, contentType, file, signal } = options;
  const fetchFn = options.fetchFn ?? fetch;
  const sendChunkFn = options.sendChunkFn ?? sendXhrChunk;
  const tusEndpoints = resolveSupabaseTusEndpoints(supabaseUrl);

  let currentToken = options.accessToken;
  let activeStoragePath = options.storagePath;
  let uploadUrl: string | null = null;
  let offset = 0;

  const cacheKey = options.fingerprintKey;
  if (cacheKey) {
    const cached = tusSessionCache.get(cacheKey);
    if (cached && Date.now() - cached.createdAt < TUS_SESSION_TTL_MS) {
      try {
        let head = await queryTusUploadOffset({
          uploadUrl: cached.uploadUrl,
          accessToken: currentToken,
          anonKey,
          signal,
          fetchFn,
        });
        if (!head.ok && (head.status === 401 || head.status === 403) && options.refreshAccessToken) {
          const refreshed = await options.refreshAccessToken();
          if (refreshed) {
            currentToken = refreshed;
            head = await queryTusUploadOffset({
              uploadUrl: cached.uploadUrl,
              accessToken: currentToken,
              anonKey,
              signal,
              fetchFn,
            });
          }
        }
        if (head.ok && head.offset !== null && head.offset <= file.size) {
          uploadUrl = cached.uploadUrl;
          activeStoragePath = cached.storagePath;
          offset = head.offset;
          options.onProgress?.(
            Math.max(12, Math.round((offset / file.size) * 84) + 12),
            `Resuming upload from ${formatBytesCompact(offset)}`
          );
        } else {
          tusSessionCache.delete(cacheKey);
        }
      } catch {
        tusSessionCache.delete(cacheKey);
      }
    } else if (cached) {
      tusSessionCache.delete(cacheKey);
    }
  }

  if (!uploadUrl) {
    options.onProgress?.(12, 'Initializing resumable upload');
    const metadata = [
      `bucketName ${encodeBase64Utf8(bucket)}`,
      `objectName ${encodeBase64Utf8(activeStoragePath)}`,
      `contentType ${encodeBase64Utf8(contentType)}`,
      `cacheControl ${encodeBase64Utf8('31536000')}`,
    ].join(',');

    let initRes: Response | null = null;
    let chosenEndpoint = tusEndpoints[0] || `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/upload/resumable`;
    let lastInitErr: Error | null = null;

    for (let epIdx = 0; epIdx < tusEndpoints.length; epIdx += 1) {
      const candidateEndpoint = tusEndpoints[epIdx];
      chosenEndpoint = candidateEndpoint;
      const createSession = (token: string) =>
        fetchFn(candidateEndpoint, {
          method: 'POST',
          signal,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(anonKey ? { apikey: anonKey } : {}),
            'Tus-Resumable': '1.0.0',
            'Upload-Length': String(file.size),
            'x-upsert': 'false',
            'Upload-Metadata': metadata,
          },
        });

      try {
        let res = await createSession(currentToken);
        if ((res.status === 401 || res.status === 403) && options.refreshAccessToken) {
          const refreshed = await options.refreshAccessToken();
          if (refreshed) {
            currentToken = refreshed;
            res = await createSession(currentToken);
          }
        }

        if (res.ok) {
          initRes = res;
          break;
        }

        // Only try secondary endpoint on gateway/unsupported status before session exists
        const canRetrySecondary =
          epIdx < tusEndpoints.length - 1 && [404, 405, 501, 502, 503, 504].includes(res.status);
        if (!canRetrySecondary) {
          initRes = res;
          break;
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal?.aborted) {
          throw new DOMException('Upload cancelled.', 'AbortError');
        }
        lastInitErr = err instanceof Error ? err : new Error('Failed to reach TUS upload endpoint');
      }
    }

    if (!initRes) {
      throw lastInitErr || new Error('Failed to initialize resumable upload session.');
    }

    if (!initRes.ok) {
      const errText = await initRes.text().catch(() => '');
      const err = new Error(errText || `HTTP ${initRes.status}`) as Error & { status?: number };
      err.status = initRes.status;
      throw err;
    }

    const rawLocation = initRes.headers.get('Location') || '';
    if (!rawLocation) {
      const err = new Error('Missing TUS upload location header') as Error & { status?: number };
      err.status = 502;
      throw err;
    }

    const endpointOrigin = (() => {
      try {
        return new URL(chosenEndpoint).origin;
      } catch {
        return supabaseUrl;
      }
    })();

    uploadUrl = rawLocation.startsWith('http')
      ? rawLocation
      : new URL(rawLocation, endpointOrigin).href;

    if (cacheKey) {
      tusSessionCache.set(cacheKey, {
        uploadUrl,
        storagePath: activeStoragePath,
        createdAt: Date.now(),
      });
    }
  }

  let conflictResyncCount = 0;
  let stalledOffsetCount = 0;
  let lastPatchReportedOffset: number | null = null;

  try {
    while (offset < file.size) {
      if (options.isPauseRequested?.()) {
        throw new PauseUploadError('Upload paused. Resume anytime to continue from saved byte offset.');
      }
      if (signal?.aborted) {
        if (options.isPauseRequested?.()) {
          throw new PauseUploadError('Upload paused. Resume anytime to continue from saved byte offset.');
        }
        throw new DOMException('Upload cancelled.', 'AbortError');
      }

      const end = Math.min(offset + TUS_CHUNK_SIZE_BYTES, file.size);
      const chunk = file.slice(offset, end);
      let chunkResolved = false;
      let nextOffset = offset;
      let lastChunkErr: Error | null = null;
      let refreshedAuthForChunk = false;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (signal?.aborted) {
          throw new DOMException('Upload cancelled.', 'AbortError');
        }

        try {
          const patchRes = await sendChunkFn({
            method: 'PATCH',
            url: uploadUrl,
            headers: {
              Authorization: `Bearer ${currentToken}`,
              ...(anonKey ? { apikey: anonKey } : {}),
              'Tus-Resumable': '1.0.0',
              'Upload-Offset': String(offset),
              'Content-Type': 'application/offset+octet-stream',
            },
            body: chunk,
            signal,
            onProgress: (loadedBytes) => {
              const totalLoaded = Math.min(file.size, offset + loadedBytes);
              const pct = Math.min(
                95,
                Math.max(15, Math.round((totalLoaded / file.size) * 80) + 15)
              );
              options.onProgress?.(
                pct,
                `Uploading ${formatBytesCompact(totalLoaded)} / ${formatBytesCompact(file.size)}`
              );
            },
          });

          if (patchRes.status >= 200 && patchRes.status < 300) {
            if (
              typeof patchRes.uploadOffset === 'number' &&
              patchRes.uploadOffset > offset &&
              patchRes.uploadOffset <= file.size
            ) {
              nextOffset = patchRes.uploadOffset;
              lastPatchReportedOffset = patchRes.uploadOffset;
            } else {
              nextOffset = end;
              lastPatchReportedOffset = typeof patchRes.uploadOffset === 'number' ? patchRes.uploadOffset : null;
            }
            stalledOffsetCount = 0;
            chunkResolved = true;
            break;
          }

          if (
            (patchRes.status === 401 || patchRes.status === 403) &&
            !refreshedAuthForChunk &&
            options.refreshAccessToken
          ) {
            refreshedAuthForChunk = true;
            const refreshed = await options.refreshAccessToken();
            if (refreshed) {
              currentToken = refreshed;
              continue;
            }
          }

          if (patchRes.status === 409) {
            conflictResyncCount += 1;
            if (conflictResyncCount > MAX_CONFLICT_RESYNCS) {
              if (cacheKey) tusSessionCache.delete(cacheKey);
              throw new Error(
                'Resumable upload aborted after repeated HTTP 409 offset conflicts. Please retry the upload.'
              );
            }

            const head = await queryTusUploadOffset({
              uploadUrl,
              accessToken: currentToken,
              anonKey,
              signal,
              fetchFn,
            });
            if (!head.ok || head.offset === null || head.offset > file.size) {
              if (cacheKey) tusSessionCache.delete(cacheKey);
              throw new Error(
                'Unable to synchronize server upload offset after HTTP 409 conflict.'
              );
            }

            if (head.offset > offset) {
              nextOffset = head.offset;
              lastPatchReportedOffset = head.offset;
              stalledOffsetCount = 0;
              chunkResolved = true;
              break;
            }

            // Server offset did not advance: enforce strict bounded stall limit
            stalledOffsetCount += 1;
            if (stalledOffsetCount >= MAX_STALLED_OFFSET_ATTEMPTS) {
              if (cacheKey) tusSessionCache.delete(cacheKey);
              throw new Error(
                `Server Upload-Offset stalled at ${formatBytesCompact(head.offset)} after repeated 409 conflicts. Cleared stale session; please retry.`
              );
            }
            offset = head.offset;
            lastChunkErr = new Error('Upload offset did not advance after HTTP 409; retrying chunk.');
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
            continue;
          }

          const err = new Error(patchRes.responseText || `HTTP ${patchRes.status}`) as Error & {
            status?: number;
          };
          err.status = patchRes.status;
          if (patchRes.status >= 400 && patchRes.status < 500 && patchRes.status !== 409) {
            throw err;
          }
          lastChunkErr = err;
        } catch (err: any) {
          if (err?.name === 'PauseUploadError' || options.isPauseRequested?.()) {
            throw new PauseUploadError('Upload paused. Resume anytime to continue from saved byte offset.');
          }
          if (err?.name === 'AbortError') {
            throw err;
          }
          if (
            err?.status === 413 ||
            err?.status === 415 ||
            (err?.status >= 400 && err?.status < 500 && err?.status !== 409 && err?.status !== 401 && err?.status !== 403) ||
            /repeated HTTP 409|stalled at/i.test(err?.message || '')
          ) {
            throw err;
          }
          // Resync offset with server before retrying after transient drop
          try {
            const head = await queryTusUploadOffset({
              uploadUrl,
              accessToken: currentToken,
              anonKey,
              signal,
              fetchFn,
            });
            if (head.ok && head.offset !== null && head.offset > offset && head.offset <= file.size) {
              nextOffset = head.offset;
              lastPatchReportedOffset = head.offset;
              stalledOffsetCount = 0;
              chunkResolved = true;
              break;
            }
          } catch {
            // continue to retry backoff
          }
          lastChunkErr = err;
        }

        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }

      if (!chunkResolved) {
        throw lastChunkErr || new Error('Failed to upload video chunk.');
      }

      offset = nextOffset;
    }

    // Confirm final server-side offset when PATCH response didn't already assert file.size
    if (lastPatchReportedOffset !== file.size) {
      const finalHead = await queryTusUploadOffset({
        uploadUrl,
        accessToken: currentToken,
        anonKey,
        signal,
        fetchFn,
      });
      if (finalHead.ok && finalHead.offset !== null && finalHead.offset !== file.size) {
        throw new Error(
          `Server reported incomplete TUS upload (${formatBytesCompact(finalHead.offset)} of ${formatBytesCompact(file.size)}).`
        );
      }
    }
  } catch (err: any) {
    if (err instanceof PauseUploadError || err?.name === 'PauseUploadError' || options.isPauseRequested?.()) {
      // Preserve tusSessionCache and server offset so user can resume seamlessly
      throw new PauseUploadError(err?.message || 'Upload paused.');
    }
    if (err?.name === 'AbortError' && uploadUrl) {
      if (cacheKey) tusSessionCache.delete(cacheKey);
      await deleteIncompleteTusUpload({
        uploadUrl,
        accessToken: currentToken,
        anonKey,
        fetchFn,
      });
    }
    throw err;
  }

  if (offset !== file.size) {
    throw new Error(
      `Incomplete resumable upload (${formatBytesCompact(offset)} of ${formatBytesCompact(file.size)} verified).`
    );
  }

  if (cacheKey) {
    tusSessionCache.delete(cacheKey);
  }

  return {
    storagePath: activeStoragePath,
    offset,
    uploadUrl,
  };
}

async function uploadStandardSupabaseObjectWithAbort(options: {
  supabaseOrigin: string;
  anonKey: string;
  accessToken: string;
  bucket: string;
  storagePath: string;
  contentType: string;
  file: Blob;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
  refreshAccessToken?: () => Promise<string | null>;
  sendChunkFn?: typeof sendXhrChunk;
}): Promise<void> {
  const sendChunkFn = options.sendChunkFn ?? sendXhrChunk;
  const encodedPath = options.storagePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const endpoint = `${options.supabaseOrigin.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(options.bucket)}/${encodedPath}`;

  let token = options.accessToken;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await sendChunkFn({
      method: 'POST',
      url: endpoint,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.anonKey ? { apikey: options.anonKey } : {}),
        'x-upsert': 'false',
        'cache-control': 'max-age=31536000',
        'content-type': options.contentType,
      },
      body: options.file,
      signal: options.signal,
      onProgress: (loadedBytes) => {
        const pct = Math.min(95, Math.max(15, Math.round((loadedBytes / options.file.size) * 80) + 15));
        options.onProgress?.(
          pct,
          `Uploading ${formatBytesCompact(loadedBytes)} / ${formatBytesCompact(options.file.size)}`
        );
      },
    });

    if (res.status >= 200 && res.status < 300) {
      return;
    }

    if ((res.status === 401 || res.status === 403) && attempt === 0 && options.refreshAccessToken) {
      const refreshed = await options.refreshAccessToken();
      if (refreshed) {
        token = refreshed;
        continue;
      }
    }

    let serverMessage = res.responseText || `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(res.responseText);
      if (parsed?.message || parsed?.error) {
        serverMessage = parsed.message || parsed.error;
      }
    } catch {
      // keep raw text
    }
    throw new Error(serverMessage);
  }
}

async function verifySupabaseStoredMediaObject(options: {
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>;
  bucket: string;
  storagePath: string;
  expectedSizeBytes: number;
  publicUrl: string;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}): Promise<void> {
  const { supabase, bucket, storagePath, expectedSizeBytes, publicUrl, signal } = options;
  const fetchFn = options.fetchFn ?? fetch;
  const storageBucketApi = supabase.storage.from(bucket) as unknown as {
    info?: (path: string) => Promise<{ data?: { size?: number | null } | null; error?: { message?: string } | null }>;
    list?: (
      path?: string,
      opts?: { limit?: number; search?: string }
    ) => Promise<{ data?: Array<{ name?: string; metadata?: { size?: number } | null }> | null; error?: { message?: string } | null }>;
  };

  let verified = false;

  if (typeof storageBucketApi.info === 'function') {
    const { data, error } = await storageBucketApi.info(storagePath);
    if (error) {
      throw new Error(`Uploaded file verification failed: ${error.message || 'object metadata missing'}.`);
    }
    if (!data) {
      throw new Error('Uploaded file verification failed: object not found in storage.');
    }
    if (typeof data.size === 'number' && data.size >= 0 && data.size !== expectedSizeBytes) {
      throw new Error(
        `Uploaded file size mismatch (expected ${formatBytesCompact(expectedSizeBytes)}, stored ${formatBytesCompact(data.size)}).`
      );
    }
    verified = true;
  }

  if (!verified && typeof storageBucketApi.list === 'function') {
    const slashIdx = storagePath.lastIndexOf('/');
    const parentFolder = slashIdx >= 0 ? storagePath.slice(0, slashIdx) : '';
    const fileName = slashIdx >= 0 ? storagePath.slice(slashIdx + 1) : storagePath;
    const { data, error } = await storageBucketApi.list(parentFolder, {
      limit: 25,
      search: fileName,
    });
    if (error) {
      throw new Error(`Uploaded file verification failed: ${error.message || 'storage list error'}.`);
    }
    const matched = (data || []).find((entry) => entry.name === fileName);
    if (!matched) {
      throw new Error('Uploaded file verification failed: stored object could not be confirmed.');
    }
    const storedSize = Number(matched.metadata?.size);
    if (Number.isFinite(storedSize) && storedSize > 0 && storedSize !== expectedSizeBytes) {
      throw new Error(
        `Uploaded file size mismatch (expected ${formatBytesCompact(expectedSizeBytes)}, stored ${formatBytesCompact(storedSize)}).`
      );
    }
    verified = true;
  }

  if (!verified) {
    const headRes = await fetchFn(publicUrl, { method: 'HEAD', signal });
    if (!headRes.ok) {
      throw new Error(`Uploaded file verification failed (HTTP ${headRes.status}).`);
    }
    const lenHeader = headRes.headers.get('Content-Length');
    const contentLength = lenHeader !== null ? Number.parseInt(lenHeader, 10) : NaN;
    if (Number.isFinite(contentLength) && contentLength !== expectedSizeBytes) {
      throw new Error(
        `Uploaded file size mismatch (expected ${formatBytesCompact(expectedSizeBytes)}, stored ${formatBytesCompact(contentLength)}).`
      );
    }
  }
}

/**
 * Uploads a validated binary File or Blob permanently to Supabase Storage (with TUS resumable chunks for large files)
 * or local Express (/api/upload-media) with real byte-level XHR progress and abort support.
 */
export async function uploadCmsMediaFile(
  file: Blob,
  options: {
    fileName: string;
    folder?: MediaUploadFolder | 'auto';
    contentType?: string;
    authHeaders?: Record<string, string>;
    signal?: AbortSignal;
    isPauseRequested?: () => boolean;
    sha256Hash?: string;
    onProgress?: (percent: number, stage: string) => void;
    supabaseClient?: ReturnType<typeof getSupabaseClient>;
    fetchFn?: typeof fetch;
    sendChunkFn?: typeof sendXhrChunk;
  }
): Promise<MediaUploadResult> {
  if (options.isPauseRequested?.()) {
    throw new PauseUploadError('Upload paused.');
  }
  if (options.signal?.aborted) {
    throw new DOMException('Upload cancelled.', 'AbortError');
  }

  const validated = validateMediaUploadFile(file, {
    fileName: options.fileName,
    folder: options.folder || 'auto',
    contentType: options.contentType || file.type,
  });
  await validateMediaFileSignature(file, validated);
  options.onProgress?.(4, 'Computing SHA-256 fingerprint');
  const sha256Hash =
    options.sha256Hash || (await computeFullFileSha256(file, { signal: options.signal }));

  const playbackInfo =
    validated.kind === 'video'
      ? checkBrowserVideoPlaybackCompatibility(validated.ext, validated.contentType)
      : { browserSupported: 'likely' as const, warning: null };

  const targetFolder = validated.resolvedFolder;
  const uniqueName = `${Date.now()}-${validated.safeName}`;
  const contentType = validated.contentType;
  options.onProgress?.(8, 'Validating file');

  // 1. Primary Cloud Path: Supabase Storage CDN
  if (options.supabaseClient || isSupabaseConfigured()) {
    const supabase = options.supabaseClient ?? getSupabaseClient();
    if (!supabase) {
      throw new Error('Supabase client is not initialized.');
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      throw new Error(
        'Please sign in to the CMS with your verified administrator account before uploading media.'
      );
    }

    const { data: isAdmin, error: adminCheckError } = await supabase.rpc('is_cms_admin');
    if (adminCheckError || isAdmin !== true) {
      throw new Error(
        'Administrator privileges required: this account is not authorized to upload CMS media.'
      );
    }

    let storagePath = `${targetFolder}/${uniqueName}`;
    const { url: supabaseOrigin, anonKey } = getSupabaseConfig();
    const userId = sessionData.session.user?.id || sessionData.session.user?.email || 'admin';
    const accessToken = sessionData.session.access_token;

    const refreshAccessToken = async () => {
      const { data } = await supabase.auth.refreshSession().catch(() => ({
        data: { session: null },
      }));
      return data.session?.access_token || null;
    };

    const shouldUseTus =
      file.size > TUS_CHUNK_SIZE_BYTES &&
      Boolean(supabaseOrigin && accessToken);

    let uploadedViaTus = false;
    if (shouldUseTus) {
      const fingerprintKey = await computeMediaUploadFingerprint(file, {
        supabaseOrigin,
        userId,
        bucket: SUPABASE_MEDIA_BUCKET,
        folder: targetFolder,
        safeName: validated.safeName,
        contentType,
        sha256Hash,
      });

      try {
        const tusResult = await uploadToSupabaseTusResumable({
          supabaseUrl: supabaseOrigin,
          anonKey,
          accessToken,
          bucket: SUPABASE_MEDIA_BUCKET,
          storagePath,
          contentType,
          file,
          fingerprintKey,
          signal: options.signal,
          isPauseRequested: options.isPauseRequested,
          onProgress: options.onProgress,
          refreshAccessToken,
          fetchFn: options.fetchFn,
          sendChunkFn: options.sendChunkFn,
        });
        storagePath = tusResult.storagePath;
        uploadedViaTus = true;
      } catch (tusErr: any) {
        if (tusErr instanceof PauseUploadError || tusErr?.name === 'PauseUploadError') {
          throw tusErr;
        }
        if (tusErr?.name === 'AbortError') {
          throw new Error('Upload cancelled.');
        }
        // Only fall back to standard upload if resumable endpoint itself is unsupported (404/405/501)
        if (![404, 405, 501].includes(Number(tusErr?.status))) {
          throw new Error(formatSupabaseUploadErrorMessage(tusErr?.message || '', file.size));
        }
      }
    }

    if (!uploadedViaTus) {
      if (options.signal?.aborted) {
        throw new Error('Upload cancelled.');
      }
      options.onProgress?.(20, `Uploading ${formatBytesCompact(file.size)} to Supabase Storage`);
      if (supabaseOrigin && accessToken) {
        try {
          await uploadStandardSupabaseObjectWithAbort({
            supabaseOrigin,
            anonKey,
            accessToken,
            bucket: SUPABASE_MEDIA_BUCKET,
            storagePath,
            contentType,
            file,
            signal: options.signal,
            onProgress: options.onProgress,
            refreshAccessToken,
            sendChunkFn: options.sendChunkFn,
          });
        } catch (stdErr: any) {
          if (stdErr?.name === 'AbortError') {
            throw new Error('Upload cancelled.');
          }
          throw new Error(formatSupabaseUploadErrorMessage(stdErr?.message || '', file.size));
        }
      } else {
        const { error: uploadError } = await supabase.storage
          .from(SUPABASE_MEDIA_BUCKET)
          .upload(storagePath, file, {
            contentType,
            cacheControl: '31536000',
            upsert: false,
          });

        if (options.signal?.aborted) {
          throw new Error('Upload cancelled.');
        }
        if (uploadError) {
          throw new Error(formatSupabaseUploadErrorMessage(uploadError.message, file.size));
        }
      }
    }

    options.onProgress?.(97, 'Verifying uploaded asset on Supabase Storage');
    const { data: publicData } = supabase.storage
      .from(SUPABASE_MEDIA_BUCKET)
      .getPublicUrl(storagePath);

    if (
      !publicData?.publicUrl ||
      !/^https?:\/\//i.test(publicData.publicUrl)
    ) {
      throw new Error('Supabase upload succeeded, but failed to resolve permanent CDN URL.');
    }

    await verifySupabaseStoredMediaObject({
      supabase,
      bucket: SUPABASE_MEDIA_BUCKET,
      storagePath,
      expectedSizeBytes: file.size,
      publicUrl: publicData.publicUrl,
      signal: options.signal,
      fetchFn: options.fetchFn,
    });

    options.onProgress?.(100, 'Upload complete');
    return {
      url: publicData.publicUrl,
      provider: 'supabase',
      sizeBytes: file.size,
      storagePath,
      playbackWarning: playbackInfo.warning,
      sha256Hash,
    };
  }

  // 2. Local Express Server Fallback (/api/upload-media) via XMLHttpRequest for live progress + abort
  try {
    options.onProgress?.(12, `Uploading ${formatBytesCompact(file.size)} to media server`);
    const result = await sendXhrChunk({
      method: 'POST',
      url: '/api/upload-media',
      headers: {
        'x-file-name': uniqueName,
        'x-upload-folder': targetFolder,
        'content-type': contentType,
        ...(options.authHeaders || {}),
      },
      body: file,
      signal: options.signal,
      onProgress: (loaded) => {
        const pct = Math.min(97, Math.max(12, Math.round((loaded / file.size) * 85) + 12));
        options.onProgress?.(
          pct,
          `Uploading ${formatBytesCompact(loaded)} / ${formatBytesCompact(file.size)}`
        );
      },
    });

    let errJson: { error?: string; url?: string } | null = null;
    try {
      errJson = JSON.parse(result.responseText);
    } catch {
      errJson = null;
    }

    if (result.status < 200 || result.status >= 300) {
      throw new Error(
        errJson?.error ||
          (result.status === 401
            ? 'Unauthorized: CMS administrator sign-in required.'
            : result.status === 404
            ? 'Static host detected. Connect Supabase in Settings to persist uploaded media.'
            : `Upload failed (HTTP ${result.status}).`)
      );
    }

    if (!errJson?.url || errJson.url.startsWith('blob:')) {
      throw new Error('Server upload returned no permanent asset URL.');
    }

    options.onProgress?.(100, 'Upload complete');
    return {
      url: errJson.url,
      provider: 'server',
      sizeBytes: file.size,
      storagePath: errJson.url,
      playbackWarning: playbackInfo.warning,
      sha256Hash,
    };
  } catch (err: any) {
    if (options.isPauseRequested?.()) {
      throw new PauseUploadError('Upload paused.');
    }
    if (err?.name === 'AbortError') {
      throw new Error('Upload cancelled.');
    }
    throw err;
  }
}

export async function listCmsStoredMedia(options?: {
  supabaseClient?: ReturnType<typeof getSupabaseClient>;
  pageSize?: number;
}): Promise<CmsStoredMediaObject[]> {
  const supabase =
    options?.supabaseClient ?? (isSupabaseConfigured() ? getSupabaseClient() : null);
  if (!supabase) return [];
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) throw new Error('Administrator sign-in required.');
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_cms_admin');
  if (adminError || isAdmin !== true) throw new Error('Administrator privileges required.');

  const folders: Array<'images' | 'videos' | 'posters'> = ['images', 'videos', 'posters'];
  const results: CmsStoredMediaObject[] = [];
  const seenPaths = new Set<string>();
  const pageSize = Math.max(10, Math.min(500, options?.pageSize ?? 100));

  for (const folder of folders) {
    let offset = 0;
    while (offset < 10000) {
      const { data, error } = await supabase.storage.from(SUPABASE_MEDIA_BUCKET).list(folder, {
        limit: pageSize,
        offset,
        sortBy: { column: 'created_at', order: 'desc' },
      });
      if (error) throw new Error(`Unable to list ${folder}: ${error.message}`);
      const batch = data || [];
      for (const item of batch) {
        if (!item.name || !item.id) continue;
        const storagePath = `${folder}/${item.name}`;
        if (seenPaths.has(storagePath)) continue;
        seenPaths.add(storagePath);
        const { data: publicData } = supabase.storage
          .from(SUPABASE_MEDIA_BUCKET)
          .getPublicUrl(storagePath);
        results.push({
          name: item.name,
          storagePath,
          url: publicData.publicUrl,
          folder,
          sizeBytes: Number(item.metadata?.size || 0),
          createdAt: item.created_at || '',
          updatedAt: item.updated_at || item.created_at || '',
        });
      }
      if (batch.length < pageSize) break;
      offset += batch.length;
    }
  }
  return results;
}

/**
 * Metadata-only soft-trash: marks the asset as trashed in cms_media_assets (or local server catalog)
 * WITHOUT moving or renaming the Storage object so live & version-history public URLs never break.
 */
export async function moveCmsMediaToTrash(
  storagePath: string,
  authHeaders?: Record<string, string>
): Promise<string> {
  const cleanPath = (storagePath || '').trim();
  if (!cleanPath) {
    throw new Error('Invalid media storage path.');
  }

  const trashedAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase client is unavailable.');
    const { data: isAdmin, error: adminError } = await supabase.rpc('is_cms_admin');
    if (adminError || isAdmin !== true) throw new Error('Administrator privileges required.');

    const { error } = await supabase
      .from('cms_media_assets')
      .update({ trashed_at: trashedAt })
      .eq('storage_path', cleanPath);

    if (error && !/PGRST205|42P01|schema cache/i.test(error.message || '')) {
      throw new Error(`Unable to move asset to trash: ${error.message}`);
    }
    return cleanPath;
  }

  const res = await fetch('/api/media-library/trash', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authHeaders || {}),
    },
    body: JSON.stringify({ storagePath: cleanPath }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || 'Unable to move asset to trash.');
  }
  return cleanPath;
}

/**
 * Convenience helper for uploading canvas WebP/PNG/JPEG data URLs (e.g. compressed images or video frame grabs).
 * Automatically derives the file extension from the actual encoded MIME type so filename, MIME, and binary header match.
 */
export async function uploadDataUrlAsset(
  dataUrl: string,
  options: {
    fileName: string;
    folder?: 'images' | 'posters';
    authHeaders?: Record<string, string>;
    signal?: AbortSignal;
    onProgress?: (percent: number, stage: string) => void;
    supabaseClient?: ReturnType<typeof getSupabaseClient>;
    fetchFn?: typeof fetch;
    sendChunkFn?: typeof sendXhrChunk;
  }
): Promise<MediaUploadResult> {
  const blob = dataUrlToBlob(dataUrl);
  const resolvedMime = blob.type || 'image/png';
  const resolvedFileName = applyMimeExtensionToFileName(options.fileName, resolvedMime);
  return uploadCmsMediaFile(blob, {
    fileName: resolvedFileName,
    folder: options.folder || 'images',
    contentType: resolvedMime,
    authHeaders: options.authHeaders,
    signal: options.signal,
    onProgress: options.onProgress,
    supabaseClient: options.supabaseClient,
    fetchFn: options.fetchFn,
    sendChunkFn: options.sendChunkFn,
  });
}
