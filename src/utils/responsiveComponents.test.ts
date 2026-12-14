import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContentProvider } from '../context/ContentContext.tsx';
import { Expertise } from '../components/Expertise.tsx';
import { Contact } from '../components/Contact.tsx';

test('Expertise removes repeated per-card CTAs, preserves accessible cards, and renders one shared CTA row', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(Expertise, {})
    )
  );

  // Repeated per-card CTAs removed
  assert.equal(html.includes('View Work →'), false);
  assert.equal(html.includes('Start a Project →'), false);

  // All six capability cards remain informational and accessible
  const articleCount = (html.match(/<article\b/g) || []).length;
  assert.equal(articleCount, 6);
  for (let idx = 0; idx < 6; idx += 1) {
    assert.ok(html.includes(`aria-labelledby="expertise-capability-title-${idx}"`));
    assert.ok(html.includes(`aria-describedby="expertise-capability-desc-${idx}"`));
  }
  assert.ok(html.includes('focus-visible:ring-2'));
  // Minimal typographic numerals replace decorative SaaS icon boxes
  assert.ok(html.includes('>01<'));
  assert.ok(html.includes('>06<'));
  assert.equal(html.includes('size-10 items-center justify-center rounded-md bg-white/[0.04]'), false);

  // Exactly one shared View Selected Work CTA link
  const viewSelectedWorkMatches = html.match(/href="#our-work"[^>]*><span>View Selected Work<\/span>/g) || [];
  const discussProjectMatches = html.match(/href="#contact"[^>]*><span>Discuss Your Project<\/span>/g) || [];
  assert.equal(viewSelectedWorkMatches.length, 1);
  assert.equal(discussProjectMatches.length, 0);
  assert.ok(html.includes('aria-label="Expertise section actions"'));
});

test('production responses enforce a restrictive Content Security Policy and remote fallback CMS setup cannot be claimed anonymously', () => {
  const workerSrc = readFileSync(resolve(process.cwd(), 'worker.ts'), 'utf8');
  const staticHeaders = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8');
  const serverSrc = readFileSync(resolve(process.cwd(), 'server.ts'), 'utf8');

  for (const source of [workerSrc, staticHeaders]) {
    assert.ok(source.includes('Content-Security-Policy'));
    assert.ok(source.includes("default-src 'self'"));
    assert.ok(source.includes("object-src 'none'"));
    assert.ok(source.includes("frame-ancestors 'self'"));
    assert.ok(source.includes('https://challenges.cloudflare.com'));
    assert.ok(source.includes('https://*.supabase.co'));
  }

  assert.ok(serverSrc.includes('CMS_LOCAL_SETUP_TOKEN'));
  assert.ok(serverSrc.includes('Initial CMS setup is restricted to localhost'));
  assert.ok(serverSrc.includes('if (!isLoopback && !hasValidSetupToken)'));
});

test('Contact form enforces single-column <= 640px layout, full-width min-w-0/box-border controls, and >= 44px touch targets', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(Contact, {})
    )
  );

  // Uses min-[641px]:grid-cols-2 instead of sm:grid-cols-2 so width === 640px remains single-column
  assert.equal(html.includes('sm:grid-cols-2'), false);
  assert.ok(html.includes('contact-channel-grid'));
  assert.ok(html.includes('contact-form-grid'));
  assert.ok(html.includes('grid grid-cols-1 gap-3.5'));

  // Channel buttons stack full-width on mobile with >=44px touch target
  assert.ok(html.includes('WhatsApp Enquiry'));
  assert.ok(html.includes('Email Directly'));
  assert.ok(html.includes('contact-form-channel-btn w-full min-w-0 box-border'));
  assert.ok(html.includes('min-h-[44px]'));

  // The five essential fields remain; optional engagement scope was removed to reduce friction.
  for (const id of ['name', 'email', 'phoneOrWhatsapp', 'service', 'message']) {
    assert.ok(html.includes(`id="${id}"`), `Missing field #${id}`);
  }
  assert.equal(html.includes('id="engagementPathway"'), false);
  assert.ok(html.includes('min-h-[46px]'));
  assert.ok(html.includes('min-h-[96px]'));
  assert.ok(html.includes('min-h-[48px]'));
  assert.ok(html.includes('w-full min-w-0 max-w-full box-border'));

  // Global CSS rules in src/index.css reinforce <= 640px single-column and box-sizing
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(css.includes('@media (max-width: 640px)'));
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr) !important;'));
  assert.ok(css.includes('min-width: 0;'));
  assert.ok(css.includes('box-sizing: border-box;'));
  assert.ok(css.includes('overflow-x: clip;'));
});

test('Hero standardizes mobile stage framing so widescreen media never renders black letterbox voids above the fold', async () => {
  const { Hero } = await import('../components/Hero.tsx');
  const originalWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window?: unknown }).window = {
    innerWidth: 390,
    location: { pathname: '/', search: '', hash: '' },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  };

  try {
    const mobileHtml = renderToStaticMarkup(
      React.createElement(
        ContentProvider,
        null,
        React.createElement(Hero, { onOpenShowreel: () => {} })
      )
    );

    // Compact mobile teaser stage with cover framing and dark slate fallback (no black letterbox)
    assert.ok(mobileHtml.includes('aspect-video'));
    assert.ok(mobileHtml.includes('max-h-[42svh]'));
    assert.ok(mobileHtml.includes('object-cover'));
    assert.equal(mobileHtml.includes('object-contain bg-black'), false);

    // Headline and primary CTAs render cleanly in the mobile layout with static poster stage
    assert.ok(mobileHtml.includes('WE BUILD BRANDS,'));
    assert.ok(mobileHtml.includes('Discuss Your Project'));
    assert.ok(mobileHtml.includes('Discover NIRAE AI'));
    assert.equal(mobileHtml.includes('<video'), false);
    assert.ok(mobileHtml.includes('min-h-[44px]'));
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('Mobile carousels, header menu, consent banner, footer, and modals standardize card widths, overflow guards, and 44px touch targets', () => {
  const headerSrc = readFileSync(resolve(process.cwd(), 'src/components/Header.tsx'), 'utf8');
  const whoWeAreSrc = readFileSync(resolve(process.cwd(), 'src/components/WhoWeAre.tsx'), 'utf8');
  const industriesSrc = readFileSync(resolve(process.cwd(), 'src/components/Industries.tsx'), 'utf8');
  const workSrc = readFileSync(resolve(process.cwd(), 'src/components/SelectedWork.tsx'), 'utf8');
  const consentSrc = readFileSync(resolve(process.cwd(), 'src/components/ConsentBanner.tsx'), 'utf8');
  const footerSrc = readFileSync(resolve(process.cwd(), 'src/components/Footer.tsx'), 'utf8');
  const projectModalSrc = readFileSync(resolve(process.cwd(), 'src/components/ProjectModal.tsx'), 'utf8');
  const showreelModalSrc = readFileSync(resolve(process.cwd(), 'src/components/ShowreelModal.tsx'), 'utf8');

  // Scrollable mobile drawer on short viewports
  assert.ok(headerSrc.includes('max-h-[calc(100dvh-68px)] overflow-y-auto'));

  // Unified mobile carousel card width across sections
  assert.ok(whoWeAreSrc.includes('w-[80vw] max-w-[300px]'));
  assert.ok(industriesSrc.includes('w-[80vw] max-w-[300px]'));
  assert.ok(workSrc.includes('w-[80vw] max-w-[300px]'));

  const heroSrc = readFileSync(resolve(process.cwd(), 'src/components/Hero.tsx'), 'utf8');
  const contactSrc = readFileSync(resolve(process.cwd(), 'src/components/Contact.tsx'), 'utf8');

  // Redundant CTAs and micro-badges removed across sections
  assert.equal(whoWeAreSrc.includes('Scope this stage'), false);
  assert.equal(industriesSrc.includes('View Related Work'), false);
  assert.equal(workSrc.includes('View Project Dossier'), false);
  assert.equal(workSrc.includes('Tap card for dossier'), false);
  assert.equal(contactSrc.includes('Direct Enquiry'), false);
  assert.ok(heroSrc.includes('STRATEGY-LED. HUMAN-LED. AI-POWERED.'));

  // 44px touch targets across mobile triggers, filters, banner, footer, and modals
  assert.ok(heroSrc.includes('min-h-[44px]'));
  assert.ok(workSrc.includes('min-h-[44px]'));
  assert.ok(consentSrc.includes('left-3 right-3 sm:bottom-4 sm:left-4 sm:right-auto'));
  assert.ok(consentSrc.includes('min-h-[44px]'));
  assert.ok(footerSrc.includes('min-h-[44px]'));
  assert.ok(projectModalSrc.includes('size-11 sm:size-8'));
  assert.ok(projectModalSrc.includes('min-h-[44px]'));
  assert.ok(showreelModalSrc.includes('size-11 sm:size-8'));
  assert.ok(showreelModalSrc.includes('flex-col sm:flex-row'));
  assert.ok(showreelModalSrc.includes('min-h-[44px]'));
});

test('Typography system eliminates font-black, font-mono counters, sub-12px copy, and keeps 16px form controls', () => {
  const publicComponentFiles = [
    'Header.tsx',
    'Hero.tsx',
    'WhoWeAre.tsx',
    'Industries.tsx',
    'Expertise.tsx',
    'NiraeAi.tsx',
    'SelectedWork.tsx',
    'ProjectModal.tsx',
    'ShowreelModal.tsx',
    'Contact.tsx',
    'Footer.tsx',
    'ConsentBanner.tsx',
    'PrivacyNotice.tsx',
  ];

  for (const file of publicComponentFiles) {
    const src = readFileSync(resolve(process.cwd(), 'src/components', file), 'utf8');
    assert.equal(src.includes('font-black'), false, `${file} must not use font-black (Manrope max loaded weight is 800)`);
    assert.equal(src.includes('font-mono'), false, `${file} must not use font-mono on counters/text`);
    assert.equal(
      /text-\[(?:[0-9]|1[01])px\]/.test(src),
      false,
      `${file} must not contain sub-12px arbitrary font sizes`
    );
  }

  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
  for (const token of [
    '.type-h1',
    '.type-h2',
    '.type-h3',
    '.type-card-title',
    '.type-lead',
    '.type-body',
    '.type-btn',
    '.type-eyebrow',
    '.type-label',
    '.type-meta',
    '.type-control',
  ]) {
    assert.ok(css.includes(token), `Missing semantic typography token ${token} in src/index.css`);
  }
  assert.ok(/\.type-control\s*\{[^}]*font-size:\s*1rem;/s.test(css));

  const contactHtml = renderToStaticMarkup(
    React.createElement(ContentProvider, null, React.createElement(Contact, {}))
  );
  assert.equal(contactHtml.includes('sm:text-sm'), false);
  for (const fieldId of ['name', 'email', 'phoneOrWhatsapp', 'service', 'message']) {
    const fieldMatch = contactHtml.match(new RegExp(`<[^>]+id="${fieldId}"[^>]*>`));
    assert.ok(fieldMatch?.[0], `Expected rendered control #${fieldId}`);
    assert.ok(fieldMatch[0].includes('type-control'), `Control #${fieldId} must use type-control (1rem)`);
  }
});

test('Footer renders Official Social Channels SVG icon row ordered LinkedIn, Facebook, TikTok and surfaces Instagram once saved', async () => {
  const { Footer } = await import('../components/Footer.tsx');
  const { getActiveSocialChannels, normalizeOfficialSocialUrl } = await import('./socialChannels.ts');

  const html = renderToStaticMarkup(
    React.createElement(ContentProvider, null, React.createElement(Footer, {}))
  );

  assert.ok(html.includes('Official Social Channels'));
  assert.ok(html.includes('aria-label="Official Social Channels"'));

  const expectedOrder = [
    {
      label: 'LinkedIn',
      url: 'https://www.linkedin.com/company/sgs-ai-marketing',
      aria: 'SGS AI Marketing on LinkedIn',
    },
    {
      label: 'Facebook',
      url: 'https://www.facebook.com/sgsaimarketing',
      aria: 'SGS AI Marketing on Facebook',
    },
    {
      label: 'TikTok',
      url: 'https://www.tiktok.com/@sgsaimarketing',
      aria: 'SGS AI Marketing on TikTok',
    },
  ];

  let prevIndex = -1;
  for (const item of expectedOrder) {
    const hrefIdx = html.indexOf(`href="${item.url}"`);
    assert.ok(hrefIdx > prevIndex, `Expected ${item.label} link in exact order`);
    prevIndex = hrefIdx;
    assert.ok(html.includes(`aria-label="${item.aria}"`));
    assert.ok(html.includes(`title="${item.label}"`));
  }

  assert.ok(html.includes('target="_blank"'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(html.includes('min-h-[40px] min-w-[40px]'));
  // Instagram stays hidden by default while blank
  assert.equal(html.includes('instagram.com'), false);

  // Normalization supports full https://, http:// upgrade, bare domain, and @handle while blocking unsafe schemes
  assert.equal(
    normalizeOfficialSocialUrl('instagram.com/sgsaimarketing', 'instagram'),
    'https://instagram.com/sgsaimarketing'
  );
  assert.equal(
    normalizeOfficialSocialUrl('http://www.instagram.com/sgsaimarketing', 'instagram'),
    'https://www.instagram.com/sgsaimarketing'
  );
  assert.equal(
    normalizeOfficialSocialUrl('@sgsaimarketing', 'instagram'),
    'https://www.instagram.com/sgsaimarketing'
  );
  assert.equal(normalizeOfficialSocialUrl('javascript:alert(1)', 'instagram'), '');
  assert.equal(normalizeOfficialSocialUrl('data:text/html,hi', 'instagram'), '');

  // When Instagram URL is configured, getActiveSocialChannels surfaces it cleanly in canonical order
  const withInstagram = getActiveSocialChannels({
    linkedin: 'https://www.linkedin.com/company/sgs-ai-marketing',
    facebook: 'https://www.facebook.com/sgsaimarketing',
    tiktok: 'https://www.tiktok.com/@sgsaimarketing',
    instagram: 'https://www.instagram.com/sgsaimarketing/',
  });
  assert.deepEqual(
    withInstagram.map((entry) => entry.key),
    ['linkedin', 'facebook', 'tiktok', 'instagram']
  );
  assert.equal(withInstagram[3]?.url, 'https://www.instagram.com/sgsaimarketing/');
});

test('ShowreelModal supports manual hero.showreelVideos playlist and gates authoring controls behind CMS authorization', async () => {
  const { ShowreelModal } = await import('../components/ShowreelModal.tsx');
  const { DEFAULT_SITE_DATA, hydrateSiteData } = await import('../context/ContentContext.tsx');

  const publicHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(ShowreelModal, { isOpen: true, onClose: () => {} })
    )
  );

  // Public visitors see showreel player & switcher but never admin Add Video controls
  assert.ok(publicHtml.includes('NIRAE AI'));
  assert.equal(publicHtml.includes('Add Videos to Showreel'), false);
  assert.equal(publicHtml.includes('>Add Video<'), false);

  // Footer renders brand hierarchy, SA0658351-U strictly once, Privacy Notice link, and hides editor launcher for anonymous visitors
  const { Footer } = await import('../components/Footer.tsx');
  const footerHtml = renderToStaticMarkup(
    React.createElement(ContentProvider, null, React.createElement(Footer, {}))
  );
  assert.ok(footerHtml.includes('is the public umbrella brand of'));
  assert.ok(footerHtml.includes('is the technology and product-development brand.'));
  assert.equal(footerHtml.includes('Details you share by email or phone'), false);
  assert.equal((footerHtml.match(/SA0658351-U/g) || []).length, 1);
  assert.ok(footerHtml.includes('href="/privacy"'));
  assert.ok(footerHtml.includes('Privacy Notice'));
  assert.equal(footerHtml.includes('Private Website Content &amp; Design Editor'), false);
  assert.equal(footerHtml.includes('Private Website Content & Design Editor'), false);

  // hydrateSiteData keeps valid manual videos and strips dead blobs or invalid URLs
  const hydrated = hydrateSiteData({
    hero: {
      ...DEFAULT_SITE_DATA.hero,
      showreelVideos: [
        {
          id: 'custom-reel-1',
          label: 'B2B AI',
          title: 'Enterprise AI Workflow Demo',
          subtitle: 'Custom B2B showcase',
          videoUrl: '/assets/work/alzara-curry-reel.mp4',
          posterUrl: '/assets/nira-official.webp',
        },
        {
          id: 'stale-blob',
          label: 'Stale',
          title: 'Stale Blob',
          videoUrl: 'blob:https://sgsaigroup.com/1234',
        },
        {
          id: 'bad-ext',
          label: 'NotVideo',
          title: 'Not Video',
          videoUrl: '/assets/nira-official.webp',
        },
      ],
    },
  });

  assert.equal(hydrated.hero.showreelVideos?.length, 1);
  assert.equal(hydrated.hero.showreelVideos?.[0].id, 'custom-reel-1');
  assert.equal(hydrated.hero.showreelVideos?.[0].label, 'B2B AI');
});

test('NiraeAi section renders #070A11 optical video on desktop, static poster on mobile, 3 factual proof panels, and Contact preselects NIRAE Compliance early access cleanly', async () => {
  const { NiraeAi } = await import('../components/NiraeAi.tsx');

  const niraeHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(NiraeAi, {
        onExploreSystems: () => {},
        onRequestEarlyAccess: () => {},
      })
    )
  );

  assert.ok(niraeHtml.includes('id="nirae-ai"'));
  assert.ok(niraeHtml.includes('bg-[#070A11]'));
  assert.ok(niraeHtml.includes('Intelligence that brings business into focus.'));
  assert.ok(niraeHtml.includes('Observe. Organise. Act.'));
  assert.ok(niraeHtml.includes('Work Completion &amp; Inspection'));
  assert.ok(niraeHtml.includes('Documents &amp; Operations'));
  assert.ok(niraeHtml.includes('NIRAE Compliance'));
  assert.ok(niraeHtml.includes('IN DEVELOPMENT · EARLY ACCESS'));
  assert.ok(
    niraeHtml.includes(
      'Organise obligations, evidence, reviews and follow-up actions.'
    )
  );
  assert.ok(niraeHtml.includes('Explore NIRAE Systems'));
  assert.ok(niraeHtml.includes('Request Compliance Early Access'));
  assert.ok(niraeHtml.includes('poster="/assets/nirae-bg-poster.webp"'));
  assert.ok(niraeHtml.includes('preload="none"'));
  assert.ok(niraeHtml.includes('aria-hidden="true"'));
  const webmIdx = niraeHtml.indexOf('/assets/nirae-bg.webm');
  const mp4Idx = niraeHtml.indexOf('/assets/nirae-bg.mp4');
  assert.ok(webmIdx > -1 && mp4Idx > webmIdx, 'WebM source must appear before MP4 fallback');
  assert.equal(niraeHtml.includes('nirae-orbit-slow'), false);

  // Mobile viewport uses static poster image without <video> element
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    innerWidth: 390,
    location: { pathname: '/', search: '', hash: '' },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  };

  try {
    const mobileNiraeHtml = renderToStaticMarkup(
      React.createElement(
        ContentProvider,
        null,
        React.createElement(NiraeAi, {
          onExploreSystems: () => {},
          onRequestEarlyAccess: () => {},
        })
      )
    );
    assert.equal(mobileNiraeHtml.includes('<video'), false);
    assert.ok(mobileNiraeHtml.includes('src="/assets/nirae-bg-poster.webp"'));
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }

  const contactHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(Contact, {
        preselectedObjective: 'NIRAE Compliance',
        preselectedBriefNote: 'Requesting early access updates for NIRAE Compliance.',
        preselectionVersion: 1,
      })
    )
  );
  assert.ok(contactHtml.includes('<option value="NIRAE Compliance" selected="">NIRAE Compliance</option>'));
  assert.ok(contactHtml.includes('Requesting early access updates for NIRAE Compliance.'));
});

test('Contact renders restrained Complimentary Brand & Digital Audit card cleanly, keeps unified brief form, and preserves coordinates and responsive accessibility', () => {
  const defaultHtml = renderToStaticMarkup(
    React.createElement(ContentProvider, null, React.createElement(Contact, {}))
  );

  // Restrained audit offer card with three concrete deliverables.
  assert.ok(defaultHtml.includes('COMPLIMENTARY REVIEW'));
  assert.ok(defaultHtml.includes('Start with a clearer view.'));
  assert.ok(
    defaultHtml.includes(
      'Receive a focused two-page Brand &amp; Digital Presence Audit covering three priority gaps, practical improvements and recommended next steps.'
    )
  );
  assert.ok(defaultHtml.includes('Priority gaps'));
  assert.ok(defaultHtml.includes('Practical improvements'));
  assert.ok(defaultHtml.includes('Recommended next steps'));
  assert.ok(defaultHtml.includes('href="#contact-enquiry-form"'));
  assert.ok(defaultHtml.includes('Request Complimentary Audit'));
  assert.ok(defaultHtml.includes('Available to selected Malaysian SMEs and growing brands. No obligation.'));
  assert.equal(/\bfree brand audit\b|\bfree 2-page audit\b/i.test(defaultHtml), false);

  // Service dropdown preserves existing options and appends Complimentary Brand & Digital Audit cleanly once
  const auditOptionMatches = defaultHtml.match(/value="Complimentary Brand &amp; Digital Audit"/g) || [];
  assert.equal(auditOptionMatches.length, 1);
  assert.ok(defaultHtml.includes('value="Brand Strategy &amp; Creative"'));
  assert.ok(defaultHtml.includes('value="NIRAE Compliance"'));

  // Standard view keeps unified #message brief, optional phoneOrWhatsapp, and avoids 5 extra audit inputs
  assert.ok(defaultHtml.includes('id="message"'));
  assert.ok(defaultHtml.includes('Project Brief *'));
  assert.ok(defaultHtml.includes('WhatsApp / Phone'));
  assert.ok(defaultHtml.includes('(Optional)'));
  assert.ok(defaultHtml.includes('Submit Project Enquiry'));
  assert.equal(defaultHtml.includes('id="companyName"'), false);
  assert.equal(defaultHtml.includes('id="publicBrandUrl"'), false);
  assert.equal(defaultHtml.includes('id="auditChallenge"'), false);
  assert.equal(defaultHtml.includes('id="auditOutcome"'), false);
  assert.equal(defaultHtml.includes('id="auditConsent"'), false);

  // Existing verified coordinates preserved
  assert.ok(defaultHtml.includes('+60 11-3944 0907'));
  assert.ok(defaultHtml.includes('+60 17-270 8575'));
  assert.ok(defaultHtml.includes('marketing@sgsaigroup.com'));

  // When the audit is active, #service selects it and the unified brief updates label/CTA.
  const auditActiveHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(Contact, {
        preselectedObjective: 'Complimentary Brand & Digital Audit',
        preselectionVersion: 2,
      })
    )
  );

  assert.ok(
    auditActiveHtml.includes(
      '<option value="Complimentary Brand &amp; Digital Audit" selected="">Complimentary Brand &amp; Digital Audit</option>'
    )
  );
  assert.equal(auditActiveHtml.includes('id="engagementPathway"'), false);
  assert.ok(auditActiveHtml.includes('id="message"'));
  assert.ok(auditActiveHtml.includes('Business, Website &amp; Social Links *'));
  assert.ok(auditActiveHtml.includes('Submit Audit Request'));
  assert.equal(auditActiveHtml.includes('id="companyName"'), false);
  assert.equal(auditActiveHtml.includes('sm:grid-cols-2'), false);
  assert.equal(auditActiveHtml.includes('sm:text-sm'), false);

  const fieldMatch = auditActiveHtml.match(/<textarea[^>]+id="message"[^>]*>/);
  assert.ok(fieldMatch?.[0], 'Expected rendered #message textarea when audit selected');
  assert.ok(fieldMatch[0].includes('type-control'), '#message must use type-control (1rem)');

  // Audit success copy and non-guaranteed acceptance phrasing verified in source
  const contactSrc = readFileSync(resolve(process.cwd(), 'src/components/Contact.tsx'), 'utf8');
  assert.ok(contactSrc.includes('Your audit request has been received.'));
  assert.ok(
    contactSrc.includes(
      'Thank you. Our team will review your brand information and contact you if the business is suitable for the complimentary two-page audit.'
    )
  );
  assert.ok(
    contactSrc.includes(
      'Submission does not guarantee acceptance. Please allow us time to conduct the initial review.'
    )
  );
  assert.ok(contactSrc.includes('>Chat on WhatsApp<'));
  assert.ok(contactSrc.includes('>Return to Website<'));
  assert.equal(contactSrc.includes('recipientEmail'), false, 'Contact.tsx must never read or render private internal recipientEmail');
  assert.ok(defaultHtml.includes('href="/privacy"'));
  assert.ok(defaultHtml.includes('>Privacy Notice</a>'));
});

test('SelectedWork eliminates nested interactive elements and differentiates AI portal titles cleanly', async () => {
  const { SelectedWork } = await import('../components/SelectedWork.tsx');
  const { DEFAULT_SITE_DATA } = await import('../context/ContentContext.tsx');
  const html = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(SelectedWork, { onSelectProject: () => {} })
    )
  );

  assert.equal(html.includes('<article role="button"'), false);
  assert.ok(html.includes('View Case Study'));
  assert.equal(html.includes('actual client assets to follow'), false);

  const titles = DEFAULT_SITE_DATA.caseStudies.map((cs) => cs.title);
  assert.ok(titles.includes('Finance Document Portal'));
  assert.ok(titles.includes('Operations & Procurement Portal'));
  assert.equal(
    JSON.stringify(DEFAULT_SITE_DATA).includes('actual client assets to follow'),
    false
  );
});

test('Private Website Content & Design Editor stays strictly hidden from anonymous DOM, bundle source, and keyboard shortcuts', async () => {
  const footerSrc = readFileSync(resolve(process.cwd(), 'src/components/Footer.tsx'), 'utf8');
  const contentCtxSrc = readFileSync(resolve(process.cwd(), 'src/context/ContentContext.tsx'), 'utf8');
  const launcherModule = await import('../components/editor/AdminEditorLauncher.tsx');
  const loginModule = await import('../components/editor/AdminLoginModal.tsx');

  // Footer source must NEVER embed editor launcher, Sliders icon, or login modal markup
  assert.equal(footerSrc.includes('Private Website Content & Design Editor'), false);
  assert.equal(footerSrc.includes('PasscodeModal'), false);
  assert.equal(footerSrc.includes('AdminEditorLauncher'), false);
  assert.equal(footerSrc.includes('Sliders'), false);
  assert.equal(footerSrc.includes('canUseEditor'), false);

  // Ctrl+Shift+E handler in ContentContext must guard cleanly with `if (!canUseEditor) return;` AND restrict to /admin
  assert.ok(contentCtxSrc.includes('if (!canUseEditor) return;'));
  assert.ok(contentCtxSrc.includes("if (cleanPath !== '/admin') return;"));

  // Lazy-loaded admin components fail closed when rendered under anonymous context
  const launcherHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(launcherModule.AdminEditorLauncher, {})
    )
  );
  assert.equal(launcherHtml, '');

  const modalHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(loginModule.AdminLoginModal, {})
    )
  );
  assert.equal(modalHtml, '');

  // ShowreelModal is strictly a public player with zero CMS admin/upload/input imports
  const showreelModalSrc = readFileSync(resolve(process.cwd(), 'src/components/ShowreelModal.tsx'), 'utf8');
  assert.equal(showreelModalSrc.includes('uploadCmsMediaFile'), false);
  assert.equal(showreelModalSrc.includes('ShowreelAdminManager'), false);
  assert.equal(showreelModalSrc.includes('<input'), false);
  assert.equal(showreelModalSrc.includes('Add Videos to Showreel'), false);
  assert.equal(showreelModalSrc.includes('Add Video'), false);

  const showreelAdminModule = await import('../components/editor/ShowreelAdminManager.tsx');
  const showreelAdminHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(showreelAdminModule.ShowreelAdminManager, {
        existingTrackSrcs: [],
        manualVideos: [],
        onSwitchTrack: () => {},
        onCloseManager: () => {},
      })
    )
  );
  assert.equal(showreelAdminHtml, '');

  // Query parameters (?edit=, ?editor=, ?cms=) must never open CMS modal or unlock editor mode
  assert.equal(/\?\s*(edit|editor|cms)/i.test(contentCtxSrc), false);
  assert.equal(contentCtxSrc.includes('isAuthorizedRef.current'), true);

  // Admin navigation routes normalize cleanly while public routes stay pure
  const { isAdminRoutePath, normalizeAppRoute } = await import('./navigation.ts');
  assert.equal(isAdminRoutePath('/'), false);
  assert.equal(isAdminRoutePath('/privacy'), false);
  assert.equal(isAdminRoutePath('/admin'), true);
  assert.equal(isAdminRoutePath('/admin/dashboard'), true);
  assert.equal(normalizeAppRoute('/admin'), '/admin');
  assert.equal(normalizeAppRoute('/admin/dashboard'), '/admin/dashboard');
  assert.equal(normalizeAppRoute('/admin/content'), '/admin/content');
  assert.equal(normalizeAppRoute('/admin/portfolio'), '/admin/portfolio');
  assert.equal(normalizeAppRoute('/admin/showreel'), '/admin/showreel');
  assert.equal(normalizeAppRoute('/admin/media'), '/admin/media');
  assert.equal(normalizeAppRoute('/admin/unknown-subpage'), '/admin/dashboard');

  // AdminLoginPage renders dedicated WordPress-style login page without public sections or CMS panels
  const { AdminLoginPage } = await import('../admin/AdminLoginPage.tsx');
  const loginHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(AdminLoginPage, {
        onSuccessRedirect: () => {},
        onReturnToPublicSite: () => {},
      })
    )
  );
  assert.ok(loginHtml.includes('SECURE WEBSITE ADMINISTRATION'));
  assert.ok(loginHtml.includes('SGS AI Marketing CMS'));
  assert.ok(loginHtml.includes('Sign in with your authorised administrator account.'));
  assert.ok(loginHtml.includes('Sign In to CMS'));
  assert.ok(loginHtml.includes('Return to Public Website'));
  assert.ok(loginHtml.includes('aria-label="Show password"'));
  assert.equal(loginHtml.includes('Published Portfolio Entries'), false);
  assert.equal(loginHtml.includes('WE BUILD BRANDS'), false);

  // ProtectedAdminRoute fails closed when unauthenticated and never renders protected children
  const { ProtectedAdminRoute } = await import('../auth/ProtectedAdminRoute.tsx');
  const protectedHtml = renderToStaticMarkup(
    React.createElement(
      ContentProvider,
      null,
      React.createElement(ProtectedAdminRoute, {
        currentRoute: '/admin/dashboard',
        onRedirectToLogin: () => {},
        onNavigateHome: () => {},
        children: React.createElement('div', null, 'SECRET_CMS_DASHBOARD_CHILDREN'),
      })
    )
  );
  assert.equal(protectedHtml.includes('SECRET_CMS_DASHBOARD_CHILDREN'), false);

  // PublicWebsite & App cleanly separate public bundle from lazy AdminPortalRouter
  const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const publicSiteSrc = readFileSync(resolve(process.cwd(), 'src/public/PublicWebsite.tsx'), 'utf8');
  assert.ok(appSrc.includes("import('./admin/AdminPortalRouter.tsx')"));
  assert.equal(publicSiteSrc.includes('EditorToolbar'), false);
  assert.equal(publicSiteSrc.includes('EditorDrawer'), false);
  assert.equal(publicSiteSrc.includes('AdminLoginPage'), false);
  assert.equal(publicSiteSrc.includes('AdminPortalRouter'), false);

  // Strict media upload allowlist and security rejections
  const { validateMediaUploadFile } = await import('../lib/mediaUpload.ts');
  const okImg = validateMediaUploadFile(
    { size: 1024 * 500, type: 'image/webp' },
    { fileName: 'hero-poster.webp', folder: 'images' }
  );
  assert.equal(okImg.kind, 'image');
  assert.equal(okImg.ext, '.webp');

  const okAvif = validateMediaUploadFile(
    { size: 1024 * 200, type: 'image/avif' },
    { fileName: 'brand-card.avif', folder: 'posters' }
  );
  assert.equal(okAvif.kind, 'image');
  assert.equal(okAvif.ext, '.avif');

  const okVideo = validateMediaUploadFile(
    { size: 10 * 1024 * 1024, type: 'video/mp4' },
    { fileName: 'showreel.mp4', folder: 'videos' }
  );
  assert.equal(okVideo.kind, 'video');

  // Expanded video formats, codec MIME params, blank/octet-stream MIMEs, uppercase extensions, and 'auto' folder
  const okMovAuto = validateMediaUploadFile(
    { size: 120 * 1024 * 1024, type: '' },
    { fileName: 'Client-Reel.MOV', folder: 'auto' }
  );
  assert.equal(okMovAuto.kind, 'video');
  assert.equal(okMovAuto.resolvedFolder, 'videos');
  assert.equal(okMovAuto.contentType, 'video/quicktime');

  const okM4vCodec = validateMediaUploadFile(
    { size: 42 * 1024 * 1024, type: 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"' },
    { fileName: 'campaign-cut.m4v', folder: 'auto' }
  );
  assert.equal(okM4vCodec.kind, 'video');
  assert.equal(okM4vCodec.resolvedFolder, 'videos');

  const okMkvOctet = validateMediaUploadFile(
    { size: 320 * 1024 * 1024, type: 'application/octet-stream' },
    { fileName: 'master-export.mkv', folder: 'videos' }
  );
  assert.equal(okMkvOctet.kind, 'video');
  assert.equal(okMkvOctet.contentType, 'video/x-matroska');

  const okAvi = validateMediaUploadFile(
    { size: 25 * 1024 * 1024, type: 'video/x-msvideo' },
    { fileName: 'studio-cut.avi', folder: 'auto' }
  );
  assert.equal(okAvi.kind, 'video');
  assert.equal(okAvi.resolvedFolder, 'videos');

  const okOgv = validateMediaUploadFile(
    { size: 18 * 1024 * 1024, type: 'video/ogg' },
    { fileName: 'loop.ogv', folder: 'videos' }
  );
  assert.equal(okOgv.kind, 'video');

  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 512, type: 'image/svg+xml' },
        { fileName: 'xss.svg', folder: 'auto' }
      ),
    /Unsupported|Blocked/i
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 512, type: 'text/html' },
        { fileName: 'payload.html', folder: 'auto' }
      ),
    /Unsupported|Blocked/i
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 512, type: 'application/javascript' },
        { fileName: 'script.js', folder: 'auto' }
      ),
    /Unsupported|Blocked/i
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 512, type: 'application/x-msdownload' },
        { fileName: 'payload.exe', folder: 'images' }
      ),
    /Unsupported|Blocked/i
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 16 * 1024 * 1024, type: 'image/png' },
        { fileName: 'too-large.png', folder: 'images' }
      ),
    /15 MB/i
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 501 * 1024 * 1024, type: 'video/mp4' },
        { fileName: 'too-large.mp4', folder: 'videos' }
      ),
    /500 MB/i
  );
  assert.throws(
    () =>
      validateMediaUploadFile(
        { size: 0, type: 'image/jpeg' },
        { fileName: 'empty.jpg', folder: 'images' }
      ),
    /empty/i
  );
});







