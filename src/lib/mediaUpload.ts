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
  isSupabaseConfigured,
  SUPABASE_MEDIA_BUCKET,
} from './supabase.ts';

export interface MediaUploadResult {
  url: string;
  provider: 'supabase' | 'server';
  sizeBytes: number;
  storagePath: string;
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

export const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
]);

export const ALLOWED_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.webm',
  '.mov',
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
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
  '.zip',
  '.tar',
  '.gz',
]);

export interface MediaValidationResult {
  ok: true;
  kind: 'image' | 'video';
  safeName: string;
  ext: string;
  contentType: string;
  sizeBytes: number;
}

export function validateMediaUploadFile(
  file: Pick<Blob, 'size' | 'type'>,
  options: {
    fileName: string;
    folder?: 'images' | 'videos' | 'posters';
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
      'File must include a supported extension (.jpg, .png, .webp, .avif for images; .mp4, .webm, .mov for videos).'
    );
  }

  if (UNSAFE_OR_BLOCKED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported or unsafe file type "${ext}". Upload raster images (JPG, PNG, WebP, AVIF) or videos (MP4, WebM, MOV) only.`
    );
  }

  const explicitMime = (options.contentType || file.type || '').trim().toLowerCase();
  if (
    explicitMime.includes('svg') ||
    explicitMime.includes('html') ||
    explicitMime.includes('javascript') ||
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
      `Unsupported file extension "${ext}". Allowed images: JPG, PNG, WebP, AVIF. Allowed videos: MP4, WebM, MOV.`
    );
  }

  if (folder === 'videos' && !isVideoExt) {
    throw new Error('Video uploads only accept .mp4, .webm, or .mov files.');
  }
  if ((folder === 'images' || folder === 'posters') && !isImageExt) {
    throw new Error('Image uploads only accept .jpg, .jpeg, .png, .webp, or .avif files.');
  }

  const kind: 'image' | 'video' = isVideoExt ? 'video' : 'image';

  if (explicitMime && explicitMime !== 'application/octet-stream') {
    const validMimeSet = kind === 'video' ? ALLOWED_VIDEO_MIMES : ALLOWED_IMAGE_MIMES;
    if (!validMimeSet.has(explicitMime)) {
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
  return {
    ok: true,
    kind,
    safeName: cleaned,
    ext,
    contentType,
    sizeBytes: file.size,
  };
}

function bytesEqual(bytes: Uint8Array, expected: number[], offset = 0): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}

/**
 * Confirms that the file header matches the approved extension. Browser supplied
 * MIME types and filenames are user-controlled and are not a security boundary.
 */
export async function validateMediaFileSignature(
  file: Blob,
  validated: MediaValidationResult
): Promise<void> {
  const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const ascii = new TextDecoder('latin1').decode(bytes);
  let valid = false;

  switch (validated.ext) {
    case '.jpg':
    case '.jpeg':
      valid = bytesEqual(bytes, [0xff, 0xd8, 0xff]);
      break;
    case '.png':
      valid = bytesEqual(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case '.webp':
      valid = ascii.slice(0, 4) === 'RIFF' && ascii.slice(8, 12) === 'WEBP';
      break;
    case '.avif':
      valid = ascii.slice(4, 8) === 'ftyp' && /(avif|avis)/.test(ascii.slice(8, 24));
      break;
    case '.webm':
      valid = bytesEqual(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
      break;
    case '.mp4':
    case '.mov':
      valid = ascii.slice(4, 8) === 'ftyp';
      break;
  }

  if (!valid) {
    throw new Error(
      `The file contents do not match the ${validated.ext.toUpperCase()} extension. Export the original asset again instead of renaming its extension.`
    );
  }
}

function guessContentType(ext: string, explicitType?: string): string {
  const lowerMime = (explicitType || '').trim().toLowerCase();
  if (
    lowerMime &&
    lowerMime !== 'application/octet-stream' &&
    (ALLOWED_IMAGE_MIMES.has(lowerMime) || ALLOWED_VIDEO_MIMES.has(lowerMime))
  ) {
    return lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime;
  }
  switch (ext.toLowerCase()) {
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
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

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const base64 = parts[1] || '';
  const mimeMatch = /data:([^;]+);base64/i.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : 'image/webp';

  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Uploads a validated binary File or Blob permanently to Supabase Storage (or local Express fallback).
 */
export async function uploadCmsMediaFile(
  file: Blob,
  options: {
    fileName: string;
    folder?: 'images' | 'videos' | 'posters';
    contentType?: string;
    authHeaders?: Record<string, string>;
    onProgress?: (percent: number, stage: string) => void;
  }
): Promise<MediaUploadResult> {
  const folder = options.folder || 'images';
  const validated = validateMediaUploadFile(file, {
    fileName: options.fileName,
    folder,
    contentType: options.contentType || file.type,
  });
  await validateMediaFileSignature(file, validated);

  const uniqueName = `${Date.now()}-${validated.safeName}`;
  const contentType = validated.contentType;
  options.onProgress?.(10, 'Validating file');

  // 1. Primary Cloud Path: Supabase Storage CDN
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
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

    options.onProgress?.(35, 'Uploading to Supabase Storage');
    const storagePath = `${folder}/${uniqueName}`;
    const { error: uploadError } = await supabase.storage
      .from(SUPABASE_MEDIA_BUCKET)
      .upload(storagePath, file, {
        contentType,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Supabase upload failed: ${uploadError.message}`);
    }

    options.onProgress?.(85, 'Resolving public CDN URL');
    const { data: publicData } = supabase.storage
      .from(SUPABASE_MEDIA_BUCKET)
      .getPublicUrl(storagePath);

    if (!publicData?.publicUrl) {
      throw new Error('Supabase upload succeeded, but failed to resolve public CDN URL.');
    }

    options.onProgress?.(100, 'Upload complete');
    return {
      url: publicData.publicUrl,
      provider: 'supabase',
      sizeBytes: file.size,
      storagePath,
    };
  }

  // 2. Local Express Server Fallback (/api/upload-media)
  const controller = new AbortController();
  const timeoutMs = folder === 'videos' ? 120000 : 25000;
  const abortTimer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    options.onProgress?.(35, 'Uploading to media server');
    const res = await fetch('/api/upload-media', {
      method: 'POST',
      headers: {
        'x-file-name': uniqueName,
        'content-type': contentType,
        ...(options.authHeaders || {}),
      },
      body: file,
      signal: controller.signal,
    });
    clearTimeout(abortTimer);

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(
        errJson?.error ||
          (res.status === 401
            ? 'Unauthorized: CMS administrator sign-in required.'
            : res.status === 404
            ? 'Static host detected. Connect Supabase in Settings to persist uploaded media.'
            : `Upload failed (HTTP ${res.status}).`)
      );
    }

    const json = await res.json();
    if (!json?.url) {
      throw new Error('Server upload returned no asset URL.');
    }

    options.onProgress?.(100, 'Upload complete');
    return {
      url: json.url,
      provider: 'server',
      sizeBytes: file.size,
      storagePath: json.url,
    };
  } catch (err: any) {
    clearTimeout(abortTimer);
    if (err?.name === 'AbortError') {
      throw new Error(
        'Upload timed out. Please try a smaller compressed file or verify network connection.'
      );
    }
    throw err;
  }
}

export async function listCmsStoredMedia(): Promise<CmsStoredMediaObject[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) throw new Error('Administrator sign-in required.');
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_cms_admin');
  if (adminError || isAdmin !== true) throw new Error('Administrator privileges required.');

  const folders: Array<'images' | 'videos' | 'posters'> = ['images', 'videos', 'posters'];
  const results: CmsStoredMediaObject[] = [];
  for (const folder of folders) {
    const { data, error } = await supabase.storage.from(SUPABASE_MEDIA_BUCKET).list(folder, {
      limit: 500,
      sortBy: { column: 'created_at', order: 'desc' },
    });
    if (error) throw new Error(`Unable to list ${folder}: ${error.message}`);
    for (const item of data || []) {
      if (!item.name || !item.id) continue;
      const storagePath = `${folder}/${item.name}`;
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
  }
  return results;
}

export async function moveCmsMediaToTrash(storagePath: string): Promise<string> {
  if (!/^(images|videos|posters)\/[a-zA-Z0-9._-]+$/.test(storagePath)) {
    throw new Error('Invalid media storage path.');
  }
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is unavailable.');
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_cms_admin');
  if (adminError || isAdmin !== true) throw new Error('Administrator privileges required.');
  const fileName = storagePath.split('/').pop() || 'asset';
  const trashPath = `trash/${Date.now()}-${fileName}`;
  const { error } = await supabase.storage.from(SUPABASE_MEDIA_BUCKET).move(storagePath, trashPath);
  if (error) throw new Error(`Unable to move asset to trash: ${error.message}`);
  return trashPath;
}

/**
 * Convenience helper for uploading canvas WebP/JPEG data URLs (e.g. compressed images or video frame grabs).
 */
export async function uploadDataUrlAsset(
  dataUrl: string,
  options: {
    fileName: string;
    folder?: 'images' | 'posters';
    authHeaders?: Record<string, string>;
    onProgress?: (percent: number, stage: string) => void;
  }
): Promise<MediaUploadResult> {
  const blob = dataUrlToBlob(dataUrl);
  return uploadCmsMediaFile(blob, {
    fileName: options.fileName,
    folder: options.folder || 'images',
    contentType: blob.type || 'image/webp',
    authHeaders: options.authHeaders,
    onProgress: options.onProgress,
  });
}
