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
  assert.equal(SITE_CONFIG.philosophy, 'A New Way of Seeing Business');
  assert.equal(SITE_CONFIG.email, 'marketing@sgsaigroup.com');
  assert.equal(SITE_CONFIG.phoneTK, '+60 11-3944 0907');
  assert.equal(SITE_CONFIG.phoneAppointments, '+60 17-270 8575');
  assert.equal(SITE_CONFIG.copyright, '© 2026 SGS AI Marketing. All rights reserved. · SSM Registration No. SA0658351-U');
});

test('navigation contains exactly the 5 links from the approved mockup', () => {
  const labels = NAV_LINKS.map((n) => n.label);
  assert.deepEqual(labels, ['About', 'Industries', 'Expertise', 'Our Work', 'Contact']);
});

test('hero content matches approved growth CTA hierarchy and retains showreel source', () => {
  assert.equal(HERO_CONTENT.eyebrow, 'A NEW WAY OF SEEING BUSINESS');
  assert.deepEqual(HERO_CONTENT.headlineLines, [
    'WE BUILD BRANDS,',
    'CAMPAIGNS AND',
    'INTELLIGENT SYSTEMS.',
  ]);
  assert.equal(HERO_CONTENT.primaryCta.label, 'Discuss Your Project');
  assert.equal(HERO_CONTENT.primaryCta.href, '#contact');
  assert.equal(HERO_CONTENT.secondaryCta.label, 'Discover NIRAE AI');
  assert.equal(HERO_CONTENT.secondaryCta.href, '#nirae-ai');
  assert.equal(HERO_CONTENT.niraBadge.title, 'NIRAE AI');
  assert.equal(HERO_CONTENT.niraBadge.subtitle, 'HUMAN-GUIDED BUSINESS TECHNOLOGY.');
  assert.ok(HERO_CONTENT.supportParagraph.includes('Malaysia and Singapore'));
  assert.equal(CONTACT_CONTENT.footerTagline, '');
  assert.ok(HERO_CONTENT.showreelVideo && isVideoAssetUrl(HERO_CONTENT.showreelVideo));
});

test('who we are contains 3 core discipline cards and 3 engagement pathways', () => {
  assert.equal(WHO_WE_ARE_CONTENT.headlineMain, 'One partner for brand growth');
  assert.equal(WHO_WE_ARE_CONTENT.headlineAccent, 'and business technology.');
  assert.equal(WHO_WE_ARE_CONTENT.baseline, '');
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
    'Industrial & Essential Services',
    'Retail & Digital Commerce',
    'SMEs & Professional Services',
    'Distribution & Supply Chain',
  ]);
});

test('expertise section contains headline progression and all 6 core capabilities', () => {
  assert.deepEqual(EXPERTISE_CONTENT.headlineLines, [
    'From market presence',
    'to operational',
    'progress.',
  ]);
  assert.equal(EXPERTISE_CONTENT.capabilities.length, 6);
  assert.deepEqual(
    EXPERTISE_CONTENT.capabilities.map((c) => c.title),
    [
      'Brand Strategy & Creative',
      'Digital Marketing',
      'Content & Media Production',
      'AI Applications & Engineering',
      'Business Process Automation',
      'Websites & Digital Experiences',
    ]
  );
});

test('selected work has 5 domain categories and 14 factual case study dossiers', () => {
  assert.equal(WORK_CATEGORIES.length, 5);
  const categoryIds = WORK_CATEGORIES.map((c) => c.id);
  assert.deepEqual(categoryIds, [
    'brand-campaigns',
    'packaging-experience',
    'company-assets',
    'websites-commerce',
    'ai-systems',
  ]);
  assert.equal(WORK_CATEGORIES[0].shortLabel, 'Brand & Campaigns');
  assert.equal(categoryIds.includes('featured-work'), false);
  assert.equal(categoryIds.includes('corporate-solutions'), false);

  const kantha = CASE_STUDIES.find((c) => c.id === 'kantha-inflow-corporate-presence');
  assert.ok(kantha);
  assert.equal(kantha.projectType, 'client');
  assert.equal(kantha.categoryId, 'company-assets');
  assert.equal(kantha.gallery?.length, 3);
  assert.ok(kantha.gallery?.every((item) => item.type !== 'video'));

  const mallora = CASE_STUDIES.find((c) => c.id === 'mallora-wellness-packaging');
  assert.ok(mallora);
  assert.equal(mallora.categoryId, 'websites-commerce');

  const primaryProject = CASE_STUDIES.find((c) => c.id === 'nelson-trading-launch');
  assert.ok(primaryProject);
  assert.equal(primaryProject.title, 'Nelson Trading Brand Launch');
  assert.equal(primaryProject.sector, 'FMCG · Premium Imports');
  assert.ok(primaryProject.challenge);
  assert.ok(primaryProject.approach);
  assert.ok(primaryProject.execution);
  assert.ok(primaryProject.outcome);
  assert.ok(primaryProject.thumbnails.length >= 3);

  assert.equal(CASE_STUDIES.length, 14);
  for (const removedId of [
    'artisanal-fmcg-packaging',
    'luxury-retail-merchandising',
    'infrastructure-digital-portal',
    'supply-chain-network-suite',
    'enterprise-workflow-automation',
    'connected-intelligence-dashboard',
    'budget-planning-tools',
  ]) {
    assert.equal(
      CASE_STUDIES.some((c) => c.id === removedId),
      false,
      `Removed placeholder case study ${removedId} must not remain`
    );
  }

  const tcw = CASE_STUDIES.find((c) => c.id === 'tcw-mall-campaign-support');
  assert.ok(tcw);
  assert.equal(tcw.categoryId, 'brand-campaigns');
  assert.equal(tcw.featuredRank, 2);
  assert.equal(tcw.coverImage, '');

  const bss = CASE_STUDIES.find((c) => c.id === 'work-completion-inspection-system');
  assert.ok(bss);
  assert.equal(bss.projectType, 'client');
  assert.equal(bss.statusLabel, 'DEPLOYED SYSTEM');
  assert.equal(bss.categoryId, 'ai-systems');
  assert.equal(bss.coverImage.includes('kantha-'), false);

  const docOps = CASE_STUDIES.find((c) => c.id === 'business-document-operations-system');
  assert.ok(docOps);
  assert.equal(docOps.projectType, 'capability');
  assert.equal(docOps.statusLabel, 'CUSTOM SYSTEM');

  const voucherPortal = CASE_STUDIES.find((c) => c.id === 'project-1795967787917');
  assert.ok(voucherPortal);
  assert.equal(voucherPortal.projectType, 'capability');
  assert.equal(voucherPortal.statusLabel, 'CUSTOM SYSTEM');

  const contactDir = CASE_STUDIES.find((c) => c.id === 'smart-contact-capture-directory');
  assert.ok(contactDir);
  assert.equal(contactDir.projectType, 'capability');
  assert.equal(contactDir.statusLabel, 'CUSTOM SYSTEM');
  assert.equal(contactDir.categoryId, 'ai-systems');

  for (const nonVideoId of [
    'nelson-trading-launch',
    'work-completion-inspection-system',
    'business-document-operations-system',
    'project-1795967787917',
    'smart-contact-capture-directory',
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
  assert.equal(CONTACT_CONTENT.details[0].subtext, 'Founder · AI Business Solutions Consultant');
  assert.equal(CONTACT_CONTENT.details[0].subtext?.includes('Executive Director'), false);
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
        assert.notEqual(item.type, 'video', `Image asset ${item.url} should not have type "video"`);
      }
    }
  }
  checkAssetExists(HERO_CONTENT.backgroundImage);
  checkAssetExists(HERO_CONTENT.backgroundVideo);
  checkAssetExists(SITE_CONFIG.heroImage);
  checkAssetExists('/assets/nirae-bg.webm');
  checkAssetExists('/assets/nirae-bg.mp4');
  checkAssetExists('/assets/nirae-bg-poster.webp');
  assert.ok(
    fs.statSync(path.join(process.cwd(), 'public/assets/nirae-bg.webm')).size <= 800 * 1024,
    'nirae-bg.webm must stay <= 800 KB'
  );
  assert.ok(
    fs.statSync(path.join(process.cwd(), 'public/assets/nirae-bg.mp4')).size <= 1100 * 1024,
    'nirae-bg.mp4 must stay <= 1.1 MB'
  );
  assert.ok(
    fs.statSync(path.join(process.cwd(), 'public/assets/nirae-bg-poster.webp')).size < 50 * 1024,
    'nirae-bg-poster.webp must stay < 50 KB'
  );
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
