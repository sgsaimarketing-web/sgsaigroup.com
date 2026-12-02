import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SITE_CONFIG,
  NAV_LINKS,
  HERO_CONTENT,
  WHO_WE_ARE_CONTENT,
  INDUSTRIES_CONTENT,
  EXPERTISE_CONTENT,
  WORK_CATEGORIES,
  CASE_STUDIES,
  CONTACT_CONTENT,
} from './siteContent.ts';
import { isImageAssetUrl, isVideoAssetUrl } from '../utils/responsiveMedia.ts';

test('site config contains verified SGS AI Group contact details and branding', () => {
  assert.equal(SITE_CONFIG.brandName, 'SGS AI Group');
  assert.equal(SITE_CONFIG.marketingBrandName, 'SGS AI Marketing');
  assert.equal(SITE_CONFIG.philosophy, 'The New Way of Seeing Business');
  assert.equal(SITE_CONFIG.email, 'marketing@sgsaigroup.com');
  assert.equal(SITE_CONFIG.phoneTK, '+60 11-3944 0907');
  assert.equal(SITE_CONFIG.phoneAppointments, '+60 17-270 8575');
  assert.equal(SITE_CONFIG.regions, 'Malaysia · Singapore');
});

test('navigation contains exactly the 5 links from the approved mockup', () => {
  const labels = NAV_LINKS.map((n) => n.label);
  assert.deepEqual(labels, ['About', 'Industries', 'Expertise', 'Our Work', 'Contact']);
});

test('hero content matches approved growth CTA hierarchy and retains showreel source', () => {
  assert.equal(HERO_CONTENT.eyebrow, 'THE NEW WAY OF SEEING BUSINESS');
  assert.deepEqual(HERO_CONTENT.headlineLines, ['WE BUILD WHAT', 'MOVES BUSINESS', 'FORWARD.']);
  assert.equal(HERO_CONTENT.primaryCta.label, 'Discuss Your Project');
  assert.equal(HERO_CONTENT.primaryCta.href, '#contact');
  assert.equal(HERO_CONTENT.secondaryCta.label, 'Explore Our Work');
  assert.equal(HERO_CONTENT.secondaryCta.href, '#our-work');
  assert.equal(HERO_CONTENT.niraBadge.title, 'NIRA');
  assert.ok(HERO_CONTENT.supportParagraph.includes('Strategy-led. Human-led. AI-powered.'));
  assert.ok(CONTACT_CONTENT.footerTagline?.includes('Strategy-led. Human-led. AI-powered.'));
  assert.ok(HERO_CONTENT.showreelVideo && isVideoAssetUrl(HERO_CONTENT.showreelVideo));
});

test('who we are contains 3 core discipline cards and 3 engagement pathways', () => {
  assert.equal(WHO_WE_ARE_CONTENT.baseline, 'CREATE · CONNECT · ENGINEER');
  assert.equal(WHO_WE_ARE_CONTENT.cards.length, 3);
  assert.equal(WHO_WE_ARE_CONTENT.cards[0].title, 'CREATE');
  assert.equal(WHO_WE_ARE_CONTENT.cards[1].title, 'CONNECT');
  assert.equal(WHO_WE_ARE_CONTENT.cards[2].title, 'ENGINEER');
  assert.equal(WHO_WE_ARE_CONTENT.pathways?.length, 3);
  assert.deepEqual(
    WHO_WE_ARE_CONTENT.pathways?.map((p) => p.title),
    ['START & BUILD', 'GROW & SCALE', 'TRANSFORM & LEAD']
  );
});

test('industries section contains all 5 required industries', () => {
  assert.equal(INDUSTRIES_CONTENT.items.length, 5);
  const titles = INDUSTRIES_CONTENT.items.map((i) => i.title);
  assert.deepEqual(titles, [
    'FMCG & Consumer Brands',
    'Industrial & Engineering',
    'Retail & Consumer Experience',
    'Corporate & Professional Services',
    'Trading & Distribution',
  ]);
});

test('expertise section contains all 6 core capabilities', () => {
  assert.equal(EXPERTISE_CONTENT.capabilities.length, 6);
  assert.equal(EXPERTISE_CONTENT.capabilities[0].title, 'Brand Strategy & Creative');
  assert.equal(EXPERTISE_CONTENT.capabilities[5].title, 'Websites & Digital Experiences');
});

test('selected work has 5 deliverable-led categories and rich case study dossiers', () => {
  assert.equal(WORK_CATEGORIES.length, 5);
  const categoryIds = WORK_CATEGORIES.map((c) => c.id);
  assert.ok(categoryIds.includes('brand-campaigns'));
  assert.ok(categoryIds.includes('packaging-experience'));
  assert.ok(categoryIds.includes('company-assets'));
  assert.ok(categoryIds.includes('websites-commerce'));
  assert.ok(categoryIds.includes('ai-systems'));
  assert.equal(categoryIds.includes('corporate-solutions'), false);

  const kantha = CASE_STUDIES.find((c) => c.id === 'kantha-inflow-corporate-presence');
  assert.ok(kantha);
  assert.equal(kantha.projectType, 'client');
  assert.equal(kantha.categoryId, 'company-assets');
  assert.equal(kantha.gallery?.length, 3);
  assert.ok(kantha.gallery?.every((item) => item.type === 'image'));

  const mallora = CASE_STUDIES.find((c) => c.id === 'mallora-wellness-packaging');
  assert.ok(mallora);
  assert.equal(mallora.categoryId, 'websites-commerce');

  const primaryProject = CASE_STUDIES.find(
    (c) => c.id === 'nelson-trading-launch' || c.id === 'luxury-fragrance-launch'
  );
  assert.ok(primaryProject);
  assert.equal(primaryProject.sector, 'FMCG');
  assert.ok(primaryProject.challenge);
  assert.ok(primaryProject.approach);
  assert.ok(primaryProject.execution);
  assert.ok(primaryProject.outcome);
  assert.ok(primaryProject.thumbnails.length >= 3);

  for (const nonVideoId of [
    'nelson-trading-launch',
    'enterprise-workflow-automation',
    'connected-intelligence-dashboard',
  ]) {
    const item = CASE_STUDIES.find((c) => c.id === nonVideoId);
    assert.ok(item, `Missing ${nonVideoId}`);
    assert.equal(item.hasVideo, false);
    assert.equal(item.videoUrl, undefined);
  }

  const rasaDunia = CASE_STUDIES.find((c) => c.id === 'rasa-dunia-packaging');
  assert.ok(rasaDunia);
  assert.equal(
    rasaDunia.thumbnails.some((u) => u.includes('biho-') || u.includes('alzara-')),
    false,
    'Rasa Dunia must not reference unrelated Biho/Alzara brand files'
  );
});

test('contact section preserves verified direct communication links', () => {
  assert.equal(CONTACT_CONTENT.details[0].value, '+60 11-3944 0907');
  assert.equal(CONTACT_CONTENT.details[1].value, '+60 17-270 8575');
  assert.equal(CONTACT_CONTENT.details[2].value, 'marketing@sgsaigroup.com');
  assert.ok(CONTACT_CONTENT.successMessage && CONTACT_CONTENT.successMessage.length > 20);
});

test('all case study assets exist on disk and non-video posters are typed as image', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const checkAssetExists = (assetPath?: string) => {
    if (!assetPath || !assetPath.startsWith('/assets/')) return;
    const diskPath = path.join(process.cwd(), 'public', assetPath);
    assert.ok(fs.existsSync(diskPath), `Missing public asset: ${assetPath}`);
  };

  for (const card of WHO_WE_ARE_CONTENT.cards) {
    checkAssetExists(card.image);
  }
  for (const ind of INDUSTRIES_CONTENT.items) {
    checkAssetExists(ind.image);
  }
  for (const study of CASE_STUDIES) {
    checkAssetExists(study.coverImage);
    checkAssetExists(study.posterUrl);
    checkAssetExists(study.videoUrl);
    for (const thumb of study.thumbnails) {
      checkAssetExists(thumb);
    }
    for (const item of study.gallery || []) {
      checkAssetExists(item.url);
      checkAssetExists(item.poster);
      if (item.url.endsWith('.webp') || item.url.endsWith('.png') || item.url.endsWith('.jpg')) {
        assert.equal(item.type, 'image', `Image asset ${item.url} should not have type "video"`);
      }
    }
  }
  checkAssetExists(HERO_CONTENT.backgroundImage);
  checkAssetExists(HERO_CONTENT.backgroundVideo);
  checkAssetExists(SITE_CONFIG.heroImage);
  assert.ok(HERO_CONTENT.backgroundVideo && isVideoAssetUrl(HERO_CONTENT.backgroundVideo));
});

test('media URL classifiers distinguish local image assets from video reels accurately', () => {
  assert.equal(isImageAssetUrl('/assets/work/nelson-trading.png'), true);
  assert.equal(isVideoAssetUrl('/assets/work/nelson-trading.png'), false);

  assert.equal(isImageAssetUrl('/assets/work/biho-festive-poster.webp?v=2'), true);
  assert.equal(isVideoAssetUrl('/assets/work/biho-festive-poster.webp?v=2'), false);

  assert.equal(isVideoAssetUrl('/assets/nira-loop.mp4'), true);
  assert.equal(isImageAssetUrl('/assets/nira-loop.mp4'), false);

  assert.equal(isVideoAssetUrl('blob:https://example.com/123'), true);
  assert.equal(isImageAssetUrl('data:image/webp;base64,AAAA'), true);
  assert.equal(isVideoAssetUrl('data:image/webp;base64,AAAA'), false);
});
