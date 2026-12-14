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
export const MAX_VIDEO_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB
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
export const IMAGE_FILE_INPUT_ACCEPT = '.jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif';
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
  if ((folder === 'images' || folder === 'posters') && !isImageExt) {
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
  if (
    /payload too large|maximum allowed size|413|entity too large|object exceeded/i.test(msg)
  ) {
    return (
      `Video (${sizeMb} MB) exceeded your Supabase project's Storage file-size cap. ` +
      'Run the updated supabase/schema.sql in SQL Editor and verify Supabase Dashboard -> Storage -> Settings -> Global file size limit ' +
      '(note: Supabase Free tier caps single files at 50 MB).'
    );
  }
  if (/mime type|not supported|invalid content type/i.test(msg)) {
    return (
      `Supabase Storage bucket rejected this file MIME type (${msg}). ` +
      'Re-run supabase/schema.sql in Supabase SQL Editor to allow expanded video formats in cms-media.'
    );
  }
  return `Supabase upload failed: ${msg || 'Unknown storage error'}`;
}

function sendXhrChunk(options: {
  method: 'PATCH' | 'POST';
  url: string;
  headers: Record<string, string>;
  body: Blob;
  signal?: AbortSignal;
  onProgress?: (loaded: number) => void;
}): Promise<{ status: number; responseText: string; location?: string | null }> {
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
    xhr.timeout = 10 * 60 * 1000; // 10 minutes per chunk / upload request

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
      resolve({
        status: xhr.status,
        responseText: xhr.responseText || '',
        location: xhr.getResponseHeader('Location'),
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

async function uploadToSupabaseTusResumable(options: {
  supabaseUrl: string;
  anonKey: string;
  accessToken: string;
  bucket: string;
  storagePath: string;
  contentType: string;
  file: Blob;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<void> {
  const { supabaseUrl, anonKey, accessToken, bucket, storagePath, contentType, file, signal } =
    options;
  const endpoint = `${supabaseUrl}/storage/v1/upload/resumable`;
  const metadata = [
    `bucketName ${encodeBase64Utf8(bucket)}`,
    `objectName ${encodeBase64Utf8(storagePath)}`,
    `contentType ${encodeBase64Utf8(contentType)}`,
    `cacheControl ${encodeBase64Utf8('31536000')}`,
  ].join(',');

  options.onProgress?.(12, 'Initializing resumable upload');

  const initRes = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(anonKey ? { apikey: anonKey } : {}),
      'Tus-Resumable': '1.0.0',
      'Upload-Length': String(file.size),
      'x-upsert': 'false',
      'Upload-Metadata': metadata,
    },
  });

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

  const uploadUrl = rawLocation.startsWith('http')
    ? rawLocation
    : new URL(rawLocation, supabaseUrl).href;

  let offset = 0;
  while (offset < file.size) {
    if (signal?.aborted) {
      throw new DOMException('Upload cancelled.', 'AbortError');
    }

    const end = Math.min(offset + TUS_CHUNK_SIZE_BYTES, file.size);
    const chunk = file.slice(offset, end);
    let chunkUploaded = false;
    let lastChunkErr: Error | null = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const patchRes = await sendXhrChunk({
          method: 'PATCH',
          url: uploadUrl,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            ...(anonKey ? { apikey: anonKey } : {}),
            'Tus-Resumable': '1.0.0',
            'Upload-Offset': String(offset),
            'Content-Type': 'application/offset+octet-stream',
          },
          body: chunk,
          signal,
          onProgress: (loadedBytes) => {
            const totalLoaded = Math.min(file.size, offset + loadedBytes);
            const pct = Math.min(96, Math.max(15, Math.round((totalLoaded / file.size) * 84) + 12));
            options.onProgress?.(
              pct,
              `Uploading ${formatBytesCompact(totalLoaded)} / ${formatBytesCompact(file.size)}`
            );
          },
        });

        if (patchRes.status >= 200 && patchRes.status < 300) {
          chunkUploaded = true;
          break;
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
        if (err?.name === 'AbortError' || err?.status === 413 || err?.status === 415) {
          throw err;
        }
        lastChunkErr = err;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }

    if (!chunkUploaded) {
      throw lastChunkErr || new Error('Failed to upload video chunk.');
    }

    offset = end;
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
    onProgress?: (percent: number, stage: string) => void;
  }
): Promise<MediaUploadResult> {
  if (options.signal?.aborted) {
    throw new DOMException('Upload cancelled.', 'AbortError');
  }

  const validated = validateMediaUploadFile(file, {
    fileName: options.fileName,
    folder: options.folder || 'auto',
    contentType: options.contentType || file.type,
  });
  await validateMediaFileSignature(file, validated);

  const targetFolder = validated.resolvedFolder;
  const uniqueName = `${Date.now()}-${validated.safeName}`;
  const contentType = validated.contentType;
  options.onProgress?.(8, 'Validating file');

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

    const storagePath = `${targetFolder}/${uniqueName}`;
    const { url: supabaseOrigin, anonKey } = getSupabaseConfig();

    const shouldUseTus =
      file.size > TUS_CHUNK_SIZE_BYTES && Boolean(supabaseOrigin && sessionData.session.access_token);

    let uploadedViaTus = false;
    if (shouldUseTus) {
      try {
        await uploadToSupabaseTusResumable({
          supabaseUrl: supabaseOrigin,
          anonKey,
          accessToken: sessionData.session.access_token,
          bucket: SUPABASE_MEDIA_BUCKET,
          storagePath,
          contentType,
          file,
          signal: options.signal,
          onProgress: options.onProgress,
        });
        uploadedViaTus = true;
      } catch (tusErr: any) {
        if (tusErr?.name === 'AbortError') {
          throw new Error('Upload cancelled.');
        }
        // Only fall back to standard upload if endpoint is unavailable (404/405/501)
        if (![404, 405, 501].includes(Number(tusErr?.status))) {
          throw new Error(formatSupabaseUploadErrorMessage(tusErr?.message || '', file.size));
        }
      }
    }

    if (!uploadedViaTus) {
      if (options.signal?.aborted) {
        throw new Error('Upload cancelled.');
      }
      options.onProgress?.(30, `Uploading ${formatBytesCompact(file.size)} to Supabase Storage`);
      const { error: uploadError } = await supabase.storage
        .from(SUPABASE_MEDIA_BUCKET)
        .upload(storagePath, file, {
          contentType,
          cacheControl: '31536000',
          upsert: false,
        });

      if (uploadError) {
        throw new Error(formatSupabaseUploadErrorMessage(uploadError.message, file.size));
      }
    }

    options.onProgress?.(98, 'Resolving public CDN URL');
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

    if (!errJson?.url) {
      throw new Error('Server upload returned no asset URL.');
    }

    options.onProgress?.(100, 'Upload complete');
    return {
      url: errJson.url,
      provider: 'server',
      sizeBytes: file.size,
      storagePath: errJson.url,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Upload cancelled.');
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
    signal?: AbortSignal;
    onProgress?: (percent: number, stage: string) => void;
  }
): Promise<MediaUploadResult> {
  const blob = dataUrlToBlob(dataUrl);
  return uploadCmsMediaFile(blob, {
    fileName: options.fileName,
    folder: options.folder || 'images',
    contentType: blob.type || 'image/webp',
    authHeaders: options.authHeaders,
    signal: options.signal,
    onProgress: options.onProgress,
  });
}
