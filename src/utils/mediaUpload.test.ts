import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_MB,
  MAX_VIDEO_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_MB,
  TUS_CHUNK_SIZE_BYTES,
  applyMimeExtensionToFileName,
  checkBrowserVideoPlaybackCompatibility,
  clearTusSessionCacheForTests,
  computeMediaUploadFingerprint,
  dataUrlToBlob,
  matchesMediaSignatureBytes,
  resolveImageExtensionFromMime,
  resolveSupabaseTusEndpoints,
  uploadCmsMediaFile,
  uploadDataUrlAsset,
  uploadToSupabaseTusResumable,
  validateMediaFileSignature,
  validateMediaUploadFile,
  type ChunkResponse,
} from '../lib/mediaUpload.ts';
import { processMediaUpload } from './mediaCompressor.ts';

const binaryFile = (name: string, type: string, header: number[], padBytes = 32) => {
  const file = new Blob([Uint8Array.from([...header, ...new Array(padBytes).fill(0)])], { type });
  return { name, file };
};

function makeBase64DataUrl(mime: string, headerBytes: number[], totalLength = 32): string {
  const bytes = Uint8Array.from([...headerBytes, ...new Array(Math.max(0, totalLength - headerBytes.length)).fill(0)]);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

test('CMS media validation enforces the standardized 15 MB image and 50 MB video limits everywhere', async () => {
  assert.equal(MAX_IMAGE_UPLOAD_MB, 15);
  assert.equal(MAX_VIDEO_UPLOAD_MB, 50);
  assert.equal(MAX_IMAGE_UPLOAD_BYTES, 15 * 1024 * 1024);
  assert.equal(MAX_VIDEO_UPLOAD_BYTES, 50 * 1024 * 1024);

  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: MAX_IMAGE_UPLOAD_BYTES + 1, type: 'image/png' },
        { fileName: 'too-big.png' }
      ),
    /15 MB/
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: MAX_VIDEO_UPLOAD_BYTES + 1, type: 'video/mp4' },
        { fileName: 'too-big.mp4', folder: 'videos' }
      ),
    /50 MB/
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 100, type: 'image/svg+xml' },
        { fileName: 'unsafe.svg' }
      ),
    /unsafe file type|Blocked MIME/
  );

  // Compressor respects the exact same 50 MB video cap
  await assert.rejects(
    processMediaUpload({
      size: MAX_VIDEO_UPLOAD_BYTES + 1,
      type: 'video/mp4',
      name: 'oversize-reel.mp4',
    } as File),
    /50 MB/
  );
});

test('CMS media signature checks accept every approved image and video format and reject spoofed files', async () => {
  const samples = [
    binaryFile('photo.jpg', 'image/jpeg', [0xff, 0xd8, 0xff]),
    binaryFile('photo.jpeg', 'image/jpeg', [0xff, 0xd8, 0xff]),
    binaryFile('graphic.png', 'image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    binaryFile('image.webp', 'image/webp', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
    binaryFile('image.avif', 'image/avif', [0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]),
    binaryFile('clip.mp4', 'video/mp4', [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
    binaryFile('clip.m4v', 'video/x-m4v', [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x56, 0x20]),
    binaryFile('clip.3gp', 'video/3gpp', [0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70, 0x33, 0x67, 0x70, 0x34]),
    binaryFile('clip.mov', 'video/quicktime', [0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]),
    binaryFile('clip-wide.mov', 'video/quicktime', [0, 0, 0, 0x08, 0x77, 0x69, 0x64, 0x65]),
    binaryFile('clip.webm', 'video/webm', [0x1a, 0x45, 0xdf, 0xa3]),
    binaryFile('clip.mkv', 'video/x-matroska', [0x1a, 0x45, 0xdf, 0xa3]),
    binaryFile('clip.ogv', 'video/ogg', [0x4f, 0x67, 0x67, 0x53]),
    binaryFile('clip.ogg', 'video/ogg', [0x4f, 0x67, 0x67, 0x53]),
    binaryFile('clip.avi', 'video/x-msvideo', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]),
    binaryFile('clip.mpeg', 'video/mpeg', [0x00, 0x00, 0x01, 0xba]),
    binaryFile('clip.mpg', 'video/mpeg', [0x00, 0x00, 0x01, 0xb3]),
  ];

  for (const sample of samples) {
    const folder = sample.file.type.startsWith('video/') ? 'videos' : 'images';
    const validated = validateMediaUploadFile(sample.file, { fileName: sample.name, folder });
    await assert.doesNotReject(validateMediaFileSignature(sample.file, validated));
  }

  // Spoofed/renamed payloads must fail signature verification
  const spoofedPng = new Blob(['<script>alert(1)</script>'], { type: 'image/png' });
  const validatedPng = validateMediaUploadFile(spoofedPng, { fileName: 'renamed.png' });
  await assert.rejects(validateMediaFileSignature(spoofedPng, validatedPng), /contents do not match/);

  const spoofedAvi = new Blob([Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])], {
    type: 'video/x-msvideo',
  });
  const validatedAvi = validateMediaUploadFile(spoofedAvi, { fileName: 'webp-as-avi.avi', folder: 'videos' });
  await assert.rejects(validateMediaFileSignature(spoofedAvi, validatedAvi), /contents do not match/);

  assert.equal(matchesMediaSignatureBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67]), '.mp4'), false);
  assert.equal(matchesMediaSignatureBytes(new Uint8Array([0x00, 0x00, 0x01, 0xba]), '.mpeg'), true);
});

test('Image and poster MIME-to-extension derivation supports WebP, PNG, and JPEG fallbacks without weakening signature checks', async () => {
  assert.equal(resolveImageExtensionFromMime('image/webp'), '.webp');
  assert.equal(resolveImageExtensionFromMime('image/png'), '.png');
  assert.equal(resolveImageExtensionFromMime('image/jpeg'), '.jpg');
  assert.equal(resolveImageExtensionFromMime('image/jpg'), '.jpg');

  assert.equal(applyMimeExtensionToFileName('poster-frame.webp', 'image/png'), 'poster-frame.png');
  assert.equal(applyMimeExtensionToFileName('cover.webp', 'image/jpeg'), 'cover.jpg');
  assert.equal(applyMimeExtensionToFileName('poster-scrub-1s', 'image/webp'), 'poster-scrub-1s.webp');

  const webpDataUrl = makeBase64DataUrl('image/webp', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const pngFallbackDataUrl = makeBase64DataUrl('image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpegFallbackDataUrl = makeBase64DataUrl('image/jpeg', [0xff, 0xd8, 0xff, 0xe0]);

  assert.equal(dataUrlToBlob(webpDataUrl).type, 'image/webp');
  assert.equal(dataUrlToBlob(pngFallbackDataUrl).type, 'image/png');
  assert.equal(dataUrlToBlob(jpegFallbackDataUrl).type, 'image/jpeg');

  const uploadedPayloads: Array<{ fileName: string; contentType: string; sizeBytes: number }> = [];
  const createMockSupabase = () => ({
    auth: {
      async getSession() {
        return { data: { session: { access_token: 'tok-1', user: { id: 'usr-1', email: 'admin@sgsaigroup.com' } } } };
      },
      async refreshSession() {
        return { data: { session: { access_token: 'tok-2' } } };
      },
    },
    async rpc() {
      return { data: true, error: null };
    },
    storage: {
      from() {
        return {
          async upload(path: string, blob: Blob, opts: { contentType: string }) {
            uploadedPayloads.push({ fileName: path, contentType: opts.contentType, sizeBytes: blob.size });
            return { error: null };
          },
          getPublicUrl(path: string) {
            return { data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/cms-media/${path}` } };
          },
          async info(path: string) {
            const match = uploadedPayloads.find((p) => p.fileName === path);
            return { data: match ? { size: match.sizeBytes } : null, error: null };
          },
        };
      },
    },
  });

  // WebP, PNG fallback, and JPEG fallback all pass signature verification with auto-derived matching extensions
  const resWebp = await uploadDataUrlAsset(webpDataUrl, {
    fileName: 'hero-cover.webp',
    folder: 'images',
    supabaseClient: createMockSupabase() as never,
  });
  assert.match(resWebp.storagePath, /^images\/\d+-hero-cover\.webp$/);

  const resPng = await uploadDataUrlAsset(pngFallbackDataUrl, {
    fileName: 'showreel-poster.webp',
    folder: 'posters',
    supabaseClient: createMockSupabase() as never,
  });
  assert.match(resPng.storagePath, /^posters\/\d+-showreel-poster\.png$/);

  const resJpeg = await uploadDataUrlAsset(jpegFallbackDataUrl, {
    fileName: 'video-thumb.webp',
    folder: 'posters',
    supabaseClient: createMockSupabase() as never,
  });
  assert.match(resJpeg.storagePath, /^posters\/\d+-video-thumb\.jpg$/);

  assert.equal(uploadedPayloads.length, 3);

  // Tampered non-image base64 payload still gets rejected by binary signature validation
  const maliciousDataUrl = `data:image/webp;base64,${btoa('<svg onload=alert(1)>')}`;
  await assert.rejects(
    uploadDataUrlAsset(maliciousDataUrl, {
      fileName: 'fake-poster.webp',
      folder: 'posters',
      supabaseClient: createMockSupabase() as never,
    }),
    /contents do not match/
  );
});

test('Browser video playback compatibility check flags limited containers without blocking upload', () => {
  const mp4Compat = checkBrowserVideoPlaybackCompatibility('.mp4', 'video/mp4');
  assert.equal(mp4Compat.browserSupported, 'likely');
  assert.equal(mp4Compat.warning, null);

  const aviCompat = checkBrowserVideoPlaybackCompatibility('.avi', 'video/x-msvideo');
  assert.equal(aviCompat.browserSupported, 'unlikely');
  assert.match(aviCompat.warning || '', /MP4 \(H\.264\/AAC\)/);

  const movCompat = checkBrowserVideoPlaybackCompatibility('.mov', 'video/quicktime');
  assert.equal(movCompat.browserSupported, 'maybe');
  assert.match(movCompat.warning || '', /MOV/);
});

test('Resumable upload fingerprint isolates distinct file contents, users, and projects', async () => {
  assert.deepEqual(resolveSupabaseTusEndpoints('https://myproj.supabase.co'), [
    'https://myproj.storage.supabase.co/storage/v1/upload/resumable',
    'https://myproj.supabase.co/storage/v1/upload/resumable',
  ]);

  const bytesA = new Uint8Array(64).fill(1);
  bytesA.set([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  const bytesB = new Uint8Array(64).fill(2);
  bytesB.set([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);

  const fileA = new Blob([bytesA], { type: 'video/mp4' });
  const fileB = new Blob([bytesB], { type: 'video/mp4' });

  const fpA = await computeMediaUploadFingerprint(fileA, {
    supabaseOrigin: 'https://myproj.supabase.co',
    userId: 'user-1',
    bucket: 'cms-media',
    folder: 'videos',
    safeName: 'same-name.mp4',
    contentType: 'video/mp4',
  });
  const fpB = await computeMediaUploadFingerprint(fileB, {
    supabaseOrigin: 'https://myproj.supabase.co',
    userId: 'user-1',
    bucket: 'cms-media',
    folder: 'videos',
    safeName: 'same-name.mp4',
    contentType: 'video/mp4',
  });
  const fpOtherUser = await computeMediaUploadFingerprint(fileA, {
    supabaseOrigin: 'https://myproj.supabase.co',
    userId: 'user-2',
    bucket: 'cms-media',
    folder: 'videos',
    safeName: 'same-name.mp4',
    contentType: 'video/mp4',
  });

  assert.notEqual(fpA, fpB);
  assert.notEqual(fpA, fpOtherUser);
});

test('Supabase TUS resumable upload handles direct storage hostname, 409 resync/stall bounds, 401 refresh, and abort cleanup', async () => {
  clearTusSessionCacheForTests();
  const payload = new Blob([new Uint8Array(TUS_CHUNK_SIZE_BYTES + 1024)], { type: 'video/mp4' });
  const totalSize = payload.size;

  // Case 1: Direct storage hostname preference + 409 conflict HEAD resync + 401 token refresh + final verification
  let postEndpointUsed = '';
  let headCount = 0;
  let patchCount = 0;
  let refreshCount = 0;
  const seenOffsets: string[] = [];
  const seenTokens: string[] = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'POST' && url.endsWith('/upload/resumable')) {
      postEndpointUsed = url;
      return new Response(null, {
        status: 201,
        headers: { Location: 'https://proj.storage.supabase.co/storage/v1/upload/resumable/session-1' },
      });
    }
    if (method === 'HEAD') {
      headCount += 1;
      return new Response(null, {
        status: 200,
        headers: { 'Upload-Offset': String(TUS_CHUNK_SIZE_BYTES) },
      });
    }
    if (method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  };

  const mockSendChunk = async (opts: {
    method: 'PATCH' | 'POST';
    url: string;
    headers: Record<string, string>;
    body: Blob;
  }): Promise<ChunkResponse> => {
    patchCount += 1;
    seenOffsets.push(opts.headers['Upload-Offset']);
    seenTokens.push(opts.headers.Authorization);

    if (patchCount === 1) {
      return { status: 409, responseText: 'offset mismatch' };
    }
    if (patchCount === 2) {
      return { status: 401, responseText: 'JWT expired' };
    }
    const start = Number.parseInt(opts.headers['Upload-Offset'], 10);
    return {
      status: 204,
      responseText: '',
      uploadOffset: start + opts.body.size,
    };
  };

  const result = await uploadToSupabaseTusResumable({
    supabaseUrl: 'https://proj.supabase.co',
    anonKey: 'anon-key',
    accessToken: 'token-1',
    bucket: 'cms-media',
    storagePath: 'videos/test-clip.mp4',
    contentType: 'video/mp4',
    file: payload,
    fingerprintKey: 'fp-1',
    refreshAccessToken: async () => {
      refreshCount += 1;
      return 'token-2';
    },
    fetchFn: mockFetch,
    sendChunkFn: mockSendChunk,
  });

  assert.equal(postEndpointUsed, 'https://proj.storage.supabase.co/storage/v1/upload/resumable');
  assert.equal(headCount, 1);
  assert.equal(refreshCount, 1);
  assert.deepEqual(seenOffsets, ['0', String(TUS_CHUNK_SIZE_BYTES), String(TUS_CHUNK_SIZE_BYTES)]);
  assert.equal(seenTokens[2], 'Bearer token-2');
  assert.equal(result.offset, totalSize);
  assert.equal(result.storagePath, 'videos/test-clip.mp4');

  // Case 2: Bounded retry when server repeatedly returns 409 with a stalled Upload-Offset (never hangs)
  clearTusSessionCacheForTests();
  let stalledPatches = 0;
  await assert.rejects(
    uploadToSupabaseTusResumable({
      supabaseUrl: 'https://proj.supabase.co',
      anonKey: 'anon-key',
      accessToken: 'token-1',
      bucket: 'cms-media',
      storagePath: 'videos/stalled-clip.mp4',
      contentType: 'video/mp4',
      file: payload,
      fingerprintKey: 'fp-stalled',
      fetchFn: async (_input, init) => {
        const method = (init?.method || 'GET').toUpperCase();
        if (method === 'POST') {
          return new Response(null, {
            status: 201,
            headers: { Location: 'https://proj.storage.supabase.co/storage/v1/upload/resumable/session-stalled' },
          });
        }
        if (method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: { 'Upload-Offset': '0' },
          });
        }
        return new Response(null, { status: 404 });
      },
      sendChunkFn: async () => {
        stalledPatches += 1;
        return { status: 409, responseText: 'offset stalled' };
      },
    }),
    /stalled|repeated HTTP 409/i
  );
  assert.equal(stalledPatches, 3);

  // Case 3: Aborted upload deletes incomplete server upload and clears cached session
  let deleteCalled = false;
  const controller = new AbortController();

  await assert.rejects(
    uploadToSupabaseTusResumable({
      supabaseUrl: 'https://proj.supabase.co',
      anonKey: 'anon-key',
      accessToken: 'token-1',
      bucket: 'cms-media',
      storagePath: 'videos/cancel-clip.mp4',
      contentType: 'video/mp4',
      file: payload,
      fingerprintKey: 'fp-cancel',
      signal: controller.signal,
      fetchFn: async (_input, init) => {
        const method = (init?.method || 'GET').toUpperCase();
        if (method === 'POST') {
          return new Response(null, {
            status: 201,
            headers: { Location: 'https://proj.storage.supabase.co/storage/v1/upload/resumable/session-cancel' },
          });
        }
        if (method === 'DELETE') {
          deleteCalled = true;
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 404 });
      },
      sendChunkFn: async () => {
        controller.abort();
        throw new DOMException('Upload cancelled.', 'AbortError');
      },
    }),
    (err: Error) => err.name === 'AbortError'
  );
  assert.equal(deleteCalled, true);
});

test('uploadCmsMediaFile verifies server-confirmed stored size rather than trusting getPublicUrl alone, and supports abort on standard uploads', async () => {
  const pngFile = binaryFile('cover.png', 'image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).file;

  // Case 1: info() reports missing or size-mismatched stored object -> upload MUST reject
  const mismatchClient = {
    auth: {
      async getSession() {
        return { data: { session: { access_token: 'tok-1', user: { id: 'usr-1' } } } };
      },
    },
    async rpc() {
      return { data: true, error: null };
    },
    storage: {
      from() {
        return {
          async upload() {
            return { error: null };
          },
          getPublicUrl(path: string) {
            return { data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/cms-media/${path}` } };
          },
          async info() {
            return { data: { size: pngFile.size - 10 }, error: null };
          },
        };
      },
    },
  };

  await assert.rejects(
    uploadCmsMediaFile(pngFile, {
      fileName: 'cover.png',
      folder: 'images',
      supabaseClient: mismatchClient as never,
    }),
    /size mismatch/i
  );

  // Case 2: Aborting a standard (<= 6 MB) upload rejects immediately with Upload cancelled
  const abortController = new AbortController();
  abortController.abort();
  await assert.rejects(
    uploadCmsMediaFile(pngFile, {
      fileName: 'cover.png',
      folder: 'images',
      signal: abortController.signal,
      supabaseClient: mismatchClient as never,
    }),
    /Upload cancelled/
  );
});
