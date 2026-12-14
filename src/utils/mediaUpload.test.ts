import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_BYTES,
  validateMediaFileSignature,
  validateMediaUploadFile,
} from '../lib/mediaUpload.ts';

const binaryFile = (name: string, type: string, header: number[]) => {
  const file = new Blob([Uint8Array.from([...header, ...new Array(32).fill(0)])], { type });
  return { name, file };
};

test('CMS media validation enforces the production 15 MB image and 50 MB video limits', () => {
  assert.equal(MAX_IMAGE_UPLOAD_BYTES, 15 * 1024 * 1024);
  assert.equal(MAX_VIDEO_UPLOAD_BYTES, 50 * 1024 * 1024);

  assert.throws(
    () => validateMediaUploadFile({ size: MAX_IMAGE_UPLOAD_BYTES + 1, type: 'image/png' }, { fileName: 'too-big.png' }),
    /15 MB/
  );
  assert.throws(
    () => validateMediaUploadFile({ size: MAX_VIDEO_UPLOAD_BYTES + 1, type: 'video/mp4' }, { fileName: 'too-big.mp4', folder: 'videos' }),
    /50 MB/
  );
  assert.throws(
    () => validateMediaUploadFile({ size: 100, type: 'image/svg+xml' }, { fileName: 'unsafe.svg' }),
    /unsafe file type|Blocked MIME/
  );
});

test('CMS media signature checks accept approved formats and reject renamed/spoofed files', async () => {
  const samples = [
    binaryFile('photo.jpg', 'image/jpeg', [0xff, 0xd8, 0xff]),
    binaryFile('graphic.png', 'image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    binaryFile('image.webp', 'image/webp', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
    binaryFile('image.avif', 'image/avif', [0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]),
    binaryFile('clip.webm', 'video/webm', [0x1a, 0x45, 0xdf, 0xa3]),
    binaryFile('clip.mp4', 'video/mp4', [0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
    binaryFile('clip.mov', 'video/quicktime', [0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]),
  ];

  for (const sample of samples) {
    const folder = sample.file.type.startsWith('video/') ? 'videos' : 'images';
    const validated = validateMediaUploadFile(sample.file, { fileName: sample.name, folder });
    await assert.doesNotReject(validateMediaFileSignature(sample.file, validated));
  }

  const spoofed = new Blob(['<script>alert(1)</script>'], { type: 'image/png' });
  const validated = validateMediaUploadFile(spoofed, { fileName: 'renamed.png' });
  await assert.rejects(validateMediaFileSignature(spoofed, validated), /contents do not match/);
});
