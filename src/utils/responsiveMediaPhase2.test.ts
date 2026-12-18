import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampPercentage,
  clampZoom,
  DEFAULT_MEDIA_CROP,
  getAspectRatioStyle,
  getMediaFramingStyle,
  getNumericAspectRatio,
  isFullFrameCrop,
  normalizeCropRect,
  normalizeCustomAspectRatio,
  resolveMediaForDevice,
} from './responsiveMedia.ts';
import {
  calculateCoverCrop,
  computeTargetDimensionsForAspectRatio,
} from './videoFrameGrabber.ts';

test('Phase 2 clamping and normalizers bound percentages, zoom, custom aspect ratios, and crop rectangles cleanly', () => {
  assert.equal(clampPercentage(-20), 0);
  assert.equal(clampPercentage(140), 100);
  assert.equal(clampPercentage('invalid', 42), 42);

  assert.equal(clampZoom(50), 100);
  assert.equal(clampZoom(400), 250);
  assert.equal(clampZoom(145.4), 145);

  assert.deepEqual(normalizeCustomAspectRatio({ width: 2.39, height: 1 }), { width: 2.39, height: 1 });
  assert.equal(normalizeCustomAspectRatio({ width: 0, height: 9 }), undefined);

  assert.deepEqual(normalizeCropRect({ x: -10, y: 120, width: 200, height: 5 }), {
    x: 0,
    y: 90,
    width: 100,
    height: 10,
  });

  assert.equal(isFullFrameCrop(DEFAULT_MEDIA_CROP), true);
  assert.equal(isFullFrameCrop({ x: 5, y: 5, width: 80, height: 80 }), false);
});

test('Phase 2 aspect ratio helpers support original, 21:9, and custom ratios without breaking existing presets', () => {
  assert.equal(getNumericAspectRatio('21:9'), 21 / 9);
  assert.equal(getNumericAspectRatio('custom', { width: 5, height: 4 }), 1.25);
  assert.equal(getNumericAspectRatio('original', undefined, 1600, 800), 2);
  assert.equal(getNumericAspectRatio('original', undefined, undefined, undefined), null);

  assert.deepEqual(getAspectRatioStyle('custom', { width: 4, height: 3 }), { aspectRatio: '4 / 3' });
  assert.deepEqual(getAspectRatioStyle('original', undefined, 1080, 1920), { aspectRatio: '1080 / 1920' });
  assert.equal(getAspectRatioStyle('9:16'), undefined);
});

test('resolveMediaForDevice resolves base framing and per-device mediaUrl, focalX/Y, zoom, crop, and customAspectRatio', () => {
  const base = {
    mediaUrl: 'https://cdn.example.com/desktop-cover.webp',
    aspectRatio: '9:16' as const,
    fit: 'cover' as const,
    focalPoint: 'center' as const,
    focalX: 50,
    focalY: 35,
    zoom: 120,
    crop: { x: 0, y: 0, width: 100, height: 100 },
  };
  const overrides = {
    mobile: {
      mediaUrl: 'https://cdn.example.com/mobile-cover.webp',
      aspectRatio: 'custom' as const,
      customAspectRatio: { width: 4, height: 5 },
      focalX: 25,
      focalY: 75,
      zoom: 160,
      crop: { x: 10, y: 10, width: 80, height: 80 },
    },
  };

  const laptop = resolveMediaForDevice('laptop', base, overrides);
  assert.equal(laptop.mediaUrl, 'https://cdn.example.com/desktop-cover.webp');
  assert.equal(laptop.zoom, 120);
  assert.equal(laptop.focalY, 35);

  const mobile = resolveMediaForDevice('mobile', base, overrides);
  assert.equal(mobile.mediaUrl, 'https://cdn.example.com/mobile-cover.webp');
  assert.equal(mobile.aspectRatio, 'custom');
  assert.deepEqual(mobile.customAspectRatio, { width: 4, height: 5 });
  assert.equal(mobile.focalX, 25);
  assert.equal(mobile.focalY, 75);
  assert.equal(mobile.zoom, 160);
  assert.deepEqual(mobile.crop, { x: 10, y: 10, width: 80, height: 80 });
});

test('getMediaFramingStyle returns undefined when default framing applies and emits uniform non-distorting transforms otherwise', () => {
  const untouched = resolveMediaForDevice('laptop', {
    aspectRatio: '9:16',
    fit: 'cover',
    focalPoint: 'center',
  });
  assert.equal(getMediaFramingStyle(untouched), undefined);

  const zoomedAndFocused = resolveMediaForDevice('laptop', {
    aspectRatio: '9:16',
    fit: 'cover',
    focalPoint: 'center',
    focalX: 30,
    focalY: 20,
    zoom: 150,
  });
  const style = getMediaFramingStyle(zoomedAndFocused);
  assert.ok(style);
  assert.equal(style.objectPosition, '30% 20%');
  assert.equal(style.transformOrigin, '30% 20%');
  assert.equal(style.transform, 'scale(1.5)');
  // Uniform single-value scale never applies asymmetrical scaleX/scaleY distortion
  assert.equal(/scaleX|scaleY|skew/i.test(style.transform || ''), false);
});

test('videoFrameGrabber helpers compute aspect dimensions and focal-aware crop rectangles accurately', () => {
  const portrait = computeTargetDimensionsForAspectRatio(1920, 1080, '9:16', undefined, 960);
  assert.equal(portrait.height, 960);
  assert.equal(portrait.width, 540);

  const customWide = computeTargetDimensionsForAspectRatio(1920, 1080, 'custom', { width: 2, height: 1 }, 1000);
  assert.equal(customWide.width, 1000);
  assert.equal(customWide.height, 500);

  // Focal X shifts horizontal crop window smoothly inside wide source frame
  const leftCrop = calculateCoverCrop(1600, 900, 1, undefined, { focalX: 0, focalY: 50 });
  const rightCrop = calculateCoverCrop(1600, 900, 1, undefined, { focalX: 100, focalY: 50 });
  assert.equal(leftCrop.sx, 0);
  assert.equal(rightCrop.sx, 700);
  assert.equal(leftCrop.sWidth, 900);
  assert.equal(leftCrop.sHeight, 900);
});

test('resolveMediaForDevice prioritizes explicit device -> explicit base -> component default across breakpoints', () => {
  const sectionDefaults = {
    laptop: { aspectRatio: '4:5' as const },
    tablet: { aspectRatio: '4:5' as const },
    mobile: { aspectRatio: '4:3' as const },
  };

  // Explicit Base 1:1 overrides component/device defaults on laptop, tablet, and mobile
  const baseExplicit = resolveMediaForDevice(
    'mobile',
    { aspectRatio: '1:1' },
    undefined,
    sectionDefaults
  );
  assert.equal(baseExplicit.aspectRatio, '1:1');

  const laptopExplicit = resolveMediaForDevice(
    'laptop',
    { aspectRatio: '1:1' },
    undefined,
    sectionDefaults
  );
  assert.equal(laptopExplicit.aspectRatio, '1:1');

  // Explicit Mobile override wins over Base 1:1, while Tablet still inherits Base 1:1
  const mobileOverride = resolveMediaForDevice(
    'mobile',
    { aspectRatio: '1:1' },
    { mobile: { aspectRatio: '9:16' } },
    sectionDefaults
  );
  const tabletInherited = resolveMediaForDevice(
    'tablet',
    { aspectRatio: '1:1' },
    { mobile: { aspectRatio: '9:16' } },
    sectionDefaults
  );
  assert.equal(mobileOverride.aspectRatio, '9:16');
  assert.equal(tabletInherited.aspectRatio, '1:1');

  // Base 'auto' cleanly falls back to deviceDefault
  const autoFallback = resolveMediaForDevice(
    'mobile',
    { aspectRatio: 'auto' },
    undefined,
    sectionDefaults
  );
  assert.equal(autoFallback.aspectRatio, '4:3');
});

test('getAspectRatioStyle clamps extreme original ratios and falls back safely when natural dimensions are missing', () => {
  assert.deepEqual(getAspectRatioStyle('original', undefined, 1200, 1600, '4:3'), {
    aspectRatio: '1200 / 1600',
  });
  assert.deepEqual(getAspectRatioStyle('original', undefined, 100, 2000, '4:3'), {
    aspectRatio: '0.25 / 1',
  });
  assert.deepEqual(getAspectRatioStyle('original', undefined, 5000, 500, '4:3'), {
    aspectRatio: '4 / 1',
  });
  assert.deepEqual(getAspectRatioStyle('original', undefined, undefined, undefined, '4:3'), {
    aspectRatio: '4 / 3',
  });
});

test('getMediaFramingStyle computes cropScale parity consistently across editor preview and public renderers', () => {
  const croppedAndZoomed = resolveMediaForDevice('laptop', {
    aspectRatio: '16:9',
    fit: 'cover',
    focalPoint: 'center',
    zoom: 120,
    crop: { x: 10, y: 10, width: 50, height: 50 },
  });
  const style = getMediaFramingStyle(croppedAndZoomed);
  assert.ok(style);
  // cropScale = 100 / min(50, 50) = 2; totalScale = 1.2 * 2 = 2.4
  assert.equal(style.transform, 'scale(2.4)');
});

