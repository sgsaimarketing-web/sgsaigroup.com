import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CRAWLER_SITE_DATA,
  escapeHtml,
  sanitizePublicUrl,
  hydrateCrawlerSiteData,
  renderCrawlerSemanticHtml,
  buildStructuredDataGraph,
  serializeJsonLd,
  injectPrerenderedRootHtml,
  injectPrerenderedPrivacyHtml,
  injectPrerenderedGrowthHtml,
  applyAdminNoIndexMeta,
  renderLlmsMarkdown,
  renderSitemapXml,
} from './crawlerRenderer.ts';
import { getPublishedSitemapEntries, PLANNED_SEO_ROUTES } from './seoRoutes.ts';

const SAMPLE_INDEX_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Placeholder Title</title>
    <meta name="description" content="Placeholder Description" />
    <meta property="og:title" content="Placeholder OG Title" />
    <meta property="og:description" content="Placeholder OG Description" />
    <meta property="og:image" content="https://sgsaigroup.com/assets/placeholder.jpg" />
    <meta property="og:image:alt" content="Placeholder Alt" />
    <meta name="twitter:title" content="Placeholder Twitter Title" />
    <meta name="twitter:description" content="Placeholder Twitter Description" />
    <meta name="twitter:image" content="https://sgsaigroup.com/assets/placeholder.jpg" />
    <meta name="twitter:image:alt" content="Placeholder Alt" />
    <script type="application/ld+json">{}</script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/index-test.js"></script>
  </body>
</html>`;

test('renderCrawlerSemanticHtml includes all core sections, 5 industries, 6 capabilities, and 14 case studies', () => {
  const html = renderCrawlerSemanticHtml(DEFAULT_CRAWLER_SITE_DATA);

  assert.ok(html.includes('WE BUILD BRANDS, CAMPAIGNS AND INTELLIGENT SYSTEMS.'));
  assert.ok(html.includes('A NEW WAY OF SEEING BUSINESS'));
  assert.ok(html.includes('STRATEGY-LED. HUMAN-LED. AI-POWERED.'));
  assert.equal(html.includes('01 | '), false);
  assert.equal(html.includes('02 · '), false);
  assert.equal(html.includes('05 · '), false);
  assert.ok(html.includes('One partner for brand growth'));
  assert.ok(html.includes('Built around how your'));
  assert.ok(html.includes('business actually works.'));
  assert.ok(html.includes('From market presence to operational progress.'));
  assert.ok(html.includes('Work built around real business needs.'));
  assert.ok(html.includes('Tell us what needs to move forward.'));

  for (const industry of DEFAULT_CRAWLER_SITE_DATA.industries.items) {
    assert.ok(html.includes(escapeHtml(industry.title)), `Missing industry ${industry.title}`);
  }

  for (const capability of DEFAULT_CRAWLER_SITE_DATA.expertise.capabilities) {
    assert.ok(html.includes(escapeHtml(capability.title)), `Missing capability ${capability.title}`);
  }

  assert.equal(DEFAULT_CRAWLER_SITE_DATA.caseStudies.length, 14);
  for (const cs of DEFAULT_CRAWLER_SITE_DATA.caseStudies) {
    assert.ok(html.includes(escapeHtml(cs.title)), `Missing case study ${cs.title}`);
    assert.ok(html.includes(escapeHtml(cs.outcome)), `Missing outcome for ${cs.title}`);
  }
  assert.ok(html.includes('<section id="nirae-ai"'));
  assert.ok(html.includes('Intelligence that brings business into focus.'));
  assert.ok(
    html.includes(
      'Practical systems that help teams organise operational information and act with greater clarity.'
    )
  );
  assert.ok(html.includes('Observe. Organise. Act.'));
  assert.ok(html.includes('Work Completion &amp; Inspection'));
  assert.ok(html.includes('Documents &amp; Operations'));
  assert.ok(html.includes('NIRAE Compliance'));
  assert.ok(
    html.includes(
      'Organise obligations, evidence, reviews and follow-up actions.'
    )
  );
  assert.ok(html.includes('Support matched to your next stage.'));
  assert.ok(html.includes('DEPLOYED SYSTEM'));
  assert.ok(html.includes('CUSTOM SYSTEM'));
  assert.ok(html.includes('Mallora Wellness E-commerce Launch'));
  assert.ok(html.includes('Kantha Inflow Services'));
  assert.ok(html.includes('Rasa Dunia Packaging Collection'));
  assert.ok(html.includes('Smart Contact Capture &amp; WhatsApp Directory'));
  assert.ok(html.includes('START &amp; BUILD'));
  assert.ok(html.includes('GROW &amp; SCALE'));
  assert.ok(html.includes('TRANSFORM &amp; LEAD'));

  assert.ok(html.includes('+60 11-3944 0907'));
  assert.ok(html.includes('marketing@sgsaigroup.com'));
  assert.ok(html.includes('https://wa.me/601139440907'));
  assert.ok(html.includes('Complimentary 2-Page Brand &amp; Digital Presence Audit'));
  assert.ok(html.includes('Start with a clearer view.'));
  assert.ok(html.includes('Available to selected Malaysian SMEs and growing brands. No obligation.'));

  const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/);
  assert.ok(footerMatch?.[0], 'Missing footer element');
  assert.equal((footerMatch[0].match(/SA0658351-U/g) || []).length, 1);
  assert.equal(footerMatch[0].includes('Details you share by email or phone'), false);
  assert.ok(
    footerMatch[0].includes(
      'SGS AI Group is the public umbrella brand of SGS AI Marketing. NIRAE AI is the technology and product-development brand.'
    )
  );
  assert.ok(footerMatch[0].includes('href="/privacy"'));
  assert.ok(footerMatch[0].includes('Privacy Notice'));
  assert.equal(html.includes('TECHNOLOGY BY  SGS AI GROUP'), false);
  assert.ok(html.includes('TECHNOLOGY BY SGS AI GROUP'));
});

test('crawler output never exposes CMS admin internals or private recipientEmail', () => {
  const polluted = {
    ...DEFAULT_CRAWLER_SITE_DATA,
    contact: {
      ...DEFAULT_CRAWLER_SITE_DATA.contact,
      recipientEmail: 'private-internal-routing@example.com',
    },
  };
  const hydrated = hydrateCrawlerSiteData(polluted);
  const html = renderCrawlerSemanticHtml(hydrated);
  const llms = renderLlmsMarkdown(hydrated);

  for (const forbidden of [
    'private-internal-routing@example.com',
    'cms_admins',
    'site_content_versions',
    'EditorDrawer',
    'EditorToolbar',
    'passcode',
  ]) {
    assert.equal(html.includes(forbidden), false, `Forbidden token leaked in HTML: ${forbidden}`);
    assert.equal(llms.includes(forbidden), false, `Forbidden token leaked in llms.txt: ${forbidden}`);
  }
});

test('hydrateCrawlerSiteData and renderCrawlerSemanticHtml neutralize XSS and unsafe URL schemes', () => {
  const maliciousPayload = {
    config: {
      brandName: 'SGS <script>alert(1)</script>',
      logoWhite: 'javascript:alert(1)',
    },
    navLinks: [
      { label: 'Evil', href: 'javascript:alert(document.cookie)' },
      { label: 'About', href: '#about' },
    ],
    hero: {
      headlineLines: ['" onmouseover="alert(1)'],
      supportParagraph: 'Safe & <img src=x onerror=alert(1)> paragraph',
      backgroundImage: 'data:text/html,<script>alert(1)</script>',
    },
    caseStudies: [
      {
        id: 'xss-case',
        title: '<script>evil()</script> Case',
        subtitle: 'Testing XSS escape',
        coverImage: '//evil.example.com/steal.png',
        videoUrl: 'vbscript:msgbox(1)',
        hasVideo: true,
        challenge: 'Challenge <tag>',
        approach: 'Approach',
        execution: 'Execution',
        outcome: 'Outcome',
        tags: ['<script>'],
      },
    ],
  };

  const hydrated = hydrateCrawlerSiteData(maliciousPayload);
  const html = renderCrawlerSemanticHtml(hydrated);

  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('javascript:'), false);
  assert.equal(html.includes('vbscript:'), false);
  assert.equal(html.includes('data:text/html'), false);
  assert.equal(html.includes('//evil.example.com'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('href="#about"'));
});

test('sanitizePublicUrl allows valid relative paths, https URLs, and safe hashes while blocking protocols', () => {
  assert.equal(sanitizePublicUrl('/assets/nira-official.webp'), '/assets/nira-official.webp');
  assert.equal(sanitizePublicUrl('https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/a.webp'), 'https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/a.webp');
  assert.equal(sanitizePublicUrl('#our-work', { allowHash: true }), '#our-work');
  assert.equal(sanitizePublicUrl('mailto:marketing@sgsaigroup.com', { allowMailtoTel: true }), 'mailto:marketing@sgsaigroup.com');
  assert.equal(sanitizePublicUrl('tel:+601139440907', { allowMailtoTel: true }), 'tel:+601139440907');

  assert.equal(sanitizePublicUrl('javascript:alert(1)'), '');
  assert.equal(sanitizePublicUrl('data:image/svg+xml,<svg></svg>'), '');
  assert.equal(sanitizePublicUrl('//evil.com/path'), '');
  assert.equal(sanitizePublicUrl('#bad"onclick'), '');
  assert.equal(sanitizePublicUrl('/assets/a.png\n'), '');
});

test('injectPrerenderedRootHtml populates #root and syncs lang, title, description, and alt metadata while preserving script tags', () => {
  const rendered = injectPrerenderedRootHtml(SAMPLE_INDEX_TEMPLATE, DEFAULT_CRAWLER_SITE_DATA);

  assert.ok(rendered.includes('<html lang="en-MY">'));
  assert.ok(rendered.includes('<div id="root">\n<div data-sgs-prerender="true"'));
  assert.ok(
    rendered.includes(
      '<title>SGS AI Marketing Malaysia | Branding, Websites &amp; Business Systems</title>'
    )
  );
  assert.ok(
    rendered.includes(
      'content="SGS AI Marketing helps Malaysian businesses build stronger brands, websites and practical systems for campaigns, operations, documents and compliance."'
    )
  );
  assert.ok(
    rendered.includes(
      'content="SGS AI Marketing — Brand Strategy, Creative Production and Practical Business Systems"'
    )
  );
  assert.ok(rendered.includes('<script type="module" src="/assets/index-test.js"></script>'));
  assert.ok(rendered.includes('WE BUILD BRANDS, CAMPAIGNS AND INTELLIGENT SYSTEMS.'));
  assert.ok(
    rendered.includes(
      'SGS AI Group is the public umbrella brand of SGS AI Marketing. NIRAE AI is the technology and product-development brand.'
    )
  );
  assert.ok(
    rendered.includes('© 2026 SGS AI Marketing. All rights reserved. · SSM Registration No. SA0658351-U')
  );
});

test('buildStructuredDataGraph emits valid Schema.org graph, verified sameAs URLs, NIRAE AI entities, and rejects unavailable/unsafe URLs', () => {
  const graph = buildStructuredDataGraph(DEFAULT_CRAWLER_SITE_DATA) as {
    '@context': string;
    '@graph': Array<Record<string, unknown>>;
  };

  assert.equal(graph['@context'], 'https://schema.org');
  const org = graph['@graph'].find((n) => n['@type'] === 'Organization');
  const niraeBrand = graph['@graph'].find((n) => n['@type'] === 'Brand');
  const niraeCompliance = graph['@graph'].find((n) => n['@type'] === 'SoftwareApplication');
  const website = graph['@graph'].find((n) => n['@type'] === 'WebSite');
  const videos = graph['@graph'].filter((n) => n['@type'] === 'VideoObject');
  const images = graph['@graph'].filter((n) => n['@type'] === 'ImageObject');
  const heroImageNode = images.find((n) => n['@id'] === 'https://sgsaigroup.com/#hero-visual');

  assert.ok(org);
  assert.equal(org.name, 'SGS AI Marketing');
  assert.equal(org.legalName, 'SGS AI Marketing');
  assert.equal(org.alternateName, 'SGS AI Group');
  assert.deepEqual(org.identifier, {
    '@type': 'PropertyValue',
    propertyID: 'SSM Registration No.',
    value: 'SA0658351-U',
  });
  assert.equal(org.slogan, 'A New Way of Seeing Business');
  assert.deepEqual(org.areaServed, [
    { '@type': 'Country', name: 'Malaysia' },
    { '@type': 'Country', name: 'Singapore' },
  ]);
  assert.deepEqual(org.contactPoint, [
    {
      '@type': 'ContactPoint',
      telephone: '+60-11-3944-0907',
      contactType: 'sales',
      email: 'marketing@sgsaigroup.com',
      areaServed: ['MY', 'SG'],
    },
    {
      '@type': 'ContactPoint',
      telephone: '+60-17-270-8575',
      contactType: 'appointments',
      areaServed: ['MY', 'SG'],
    },
  ]);
  assert.deepEqual(org.sameAs, [
    'https://www.linkedin.com/company/sgs-ai-marketing',
    'https://www.facebook.com/sgsaimarketing',
    'https://www.tiktok.com/@sgsaimarketing',
  ]);
  assert.ok(org.hasOfferCatalog);
  const offerCatalog = org.hasOfferCatalog as { itemListElement: Array<Record<string, unknown>> };
  const brandAuditOffer = offerCatalog.itemListElement.find(
    (item) => (item.itemOffered as Record<string, unknown>)?.['@id'] === 'https://sgsaigroup.com/#service-brand-audit'
  );
  assert.ok(brandAuditOffer, 'Organization.hasOfferCatalog must include #service-brand-audit Service offer');
  assert.equal((brandAuditOffer?.itemOffered as Record<string, unknown>)?.['@type'], 'Service');
  assert.equal(
    (brandAuditOffer?.itemOffered as Record<string, unknown>)?.name,
    'Complimentary 2-Page Brand & Digital Presence Audit'
  );
  assert.equal(brandAuditOffer?.price, undefined);

  assert.ok(niraeBrand);
  assert.equal(niraeBrand['@id'], 'https://sgsaigroup.com/#nirae-ai');
  assert.equal(niraeBrand.name, 'NIRAE AI');
  assert.equal(niraeBrand.alternateName, 'NIRAE');
  assert.equal(niraeBrand.slogan, 'Observe. Organise. Act.');

  assert.ok(niraeCompliance);
  assert.equal(niraeCompliance['@id'], 'https://sgsaigroup.com/#nirae-compliance');
  assert.equal(niraeCompliance.name, 'NIRAE Compliance');
  assert.equal(niraeCompliance.applicationCategory, 'BusinessApplication');
  assert.equal(niraeCompliance.applicationSubCategory, 'Compliance Management');
  assert.equal(niraeCompliance.operatingSystem, 'Web');
  assert.deepEqual(niraeCompliance.brand, { '@id': 'https://sgsaigroup.com/#nirae-ai' });
  assert.deepEqual(niraeCompliance.creator, { '@id': 'https://sgsaigroup.com/#organization' });
  assert.equal(niraeCompliance.offers, undefined);
  assert.equal(niraeCompliance.aggregateRating, undefined);
  assert.equal(niraeCompliance.review, undefined);

  assert.ok(website);
  assert.equal(website.url, 'https://sgsaigroup.com/');
  assert.equal(website.name, 'SGS AI Marketing');
  assert.equal(website.alternateName, 'SGS AI Group');

  assert.ok(heroImageNode);
  assert.equal(String(heroImageNode.caption || '').includes('NIRA AI World'), false);
  assert.ok(String(heroImageNode.caption || '').includes('NIRAE AI visual'));

  assert.equal(
    images.length,
    14,
    'Must include #hero-visual plus the 13 portfolio items that currently have published cover media'
  );
  assert.ok(videos.length >= 1);
  assert.equal(
    videos.some((v) => String(v.contentUrl || '').includes('nirae-bg')),
    false,
    'Ambient NIRAE background loop must not be emitted as Schema.org VideoObject'
  );

  // SSM Registration Number must never be accepted as legalName, brandName, or marketingBrandName
  const ssmPolluted = hydrateCrawlerSiteData({
    config: {
      brandName: 'SA0658351-U',
      marketingBrandName: 'SSM Registration No. SA0658351-U',
      philosophy: 'The New Way of Seeing Business',
    },
    seo: {
      legalName: 'SA0658351-U',
    },
  });
  assert.equal(ssmPolluted.config.brandName, 'SGS AI Group');
  assert.equal(ssmPolluted.config.marketingBrandName, 'SGS AI Marketing');
  assert.equal(ssmPolluted.config.philosophy, 'A New Way of Seeing Business');
  assert.equal(ssmPolluted.seo?.legalName, 'SGS AI Marketing');

  const customized = hydrateCrawlerSiteData({
    seo: {
      legalName: 'SGS AI Group Sdn. Bhd.',
      googleSiteVerification: 'abcDEF_123456',
      bingSiteVerification: 'BING987654321',
    },
    social: {
      tiktok: 'https://www.tiktok.com/@sgsaimarketing',
      linkedin: 'javascript:alert(1)',
      instagram: 'instagram.com/sgsaimarketing',
    },
  });

  const customGraph = buildStructuredDataGraph(customized) as {
    '@graph': Array<Record<string, unknown>>;
  };
  const customOrg = customGraph['@graph'].find((n) => n['@type'] === 'Organization');
  assert.equal(customOrg?.legalName, 'SGS AI Group Sdn. Bhd.');
  assert.deepEqual(customOrg?.sameAs, [
    'https://www.facebook.com/sgsaimarketing',
    'https://www.tiktok.com/@sgsaimarketing',
    'https://instagram.com/sgsaimarketing',
  ]);
  assert.equal(
    (customOrg?.sameAs as string[] | undefined)?.includes('javascript:alert(1)'),
    false
  );

  const serialized = serializeJsonLd(customGraph);
  const reparsed = JSON.parse(serialized);
  assert.ok(Array.isArray(reparsed['@graph']));

  const html = injectPrerenderedRootHtml(SAMPLE_INDEX_TEMPLATE, customized);
  assert.ok(html.includes('<meta name="google-site-verification" content="abcDEF_123456" />'));
  assert.ok(html.includes('<meta name="msvalidate.01" content="BING987654321" />'));
  assert.ok(html.includes('SGS AI Group Sdn. Bhd.'));
});

test('renderLlmsMarkdown produces valid Markdown summary with all major sections and canonical URLs', () => {
  const md = renderLlmsMarkdown(DEFAULT_CRAWLER_SITE_DATA);

  assert.ok(md.startsWith('# SGS AI Group (SGS AI Marketing)\n'));
  assert.ok(md.includes('https://sgsaigroup.com/'));
  assert.ok(md.includes('SA0658351-U'));
  assert.ok(md.includes('A New Way of Seeing Business'));
  assert.ok(md.includes('## A NEW WAY OF SEEING BUSINESS'));
  assert.equal(md.includes('**01. '), false);
  assert.ok(md.includes('## WHO WE ARE'));
  assert.ok(md.includes('## INDUSTRIES WE SERVE'));
  assert.ok(md.includes('## OUR EXPERTISE'));
  assert.ok(md.includes('## NIRAE AI'));
  assert.ok(md.includes('Intelligence that brings business into focus.'));
  assert.ok(md.includes('Observe. Organise. Act.'));
  assert.ok(md.includes('Work Completion & Inspection'));
  assert.ok(md.includes('NIRAE Compliance'));
  assert.ok(md.includes('## Selected Work & Case Studies'));
  assert.ok(md.includes('### Nelson Trading Brand Launch'));
  assert.ok(md.includes('### Smart Contact Capture & WhatsApp Directory'));
  assert.ok(md.includes('DEPLOYED SYSTEM'));
  assert.ok(md.includes('START & BUILD'));
  assert.ok(md.includes('https://sgsaigroup.com/assets/work/nelson-trading.webp'));
  assert.ok(md.includes('## Contact & Inquiries'));
  assert.ok(md.includes('Complimentary 2-Page Brand & Digital Presence Audit'));
});

test('renderSitemapXml formats valid ISO timestamps, auto-defaults to current UTC date when omitted, falls back safely on invalid dates, and keeps unpublished Phase 2 routes excluded', () => {
  const xmlLive = renderSitemapXml('2026-11-28T14:20:00.000Z');
  assert.ok(xmlLive.includes('<loc>https://sgsaigroup.com/</loc>'));
  assert.ok(xmlLive.includes('<loc>https://sgsaigroup.com/privacy</loc>'));
  assert.ok(xmlLive.includes('<lastmod>2026-11-28</lastmod>'));

  const todayIso = new Date().toISOString().slice(0, 10);
  const xmlAuto = renderSitemapXml();
  assert.ok(xmlAuto.includes(`<lastmod>${todayIso}</lastmod>`));

  const xmlInvalid = renderSitemapXml('not-a-valid-date');
  assert.ok(xmlInvalid.includes('<lastmod>2026-12-09</lastmod>'));

  const publishedEntries = getPublishedSitemapEntries();
  const publishedPaths = publishedEntries.map((entry) => entry.path);
  assert.deepEqual(publishedPaths.slice(0, 2), ['/', '/privacy']);
  assert.ok(publishedPaths.includes('/services/brand-strategy-malaysia'));
  assert.ok(publishedPaths.includes('/services/ai-business-applications-malaysia'));
  assert.ok(publishedPaths.includes('/industries/sewerage-engineering'));
  assert.ok(publishedPaths.includes('/insights/practical-ai-systems-for-malaysian-smes'));
  assert.ok(publishedPaths.includes('/work/work-completion-inspection-system'));
  assert.equal(new Set(publishedPaths).size, publishedPaths.length, 'Sitemap paths must be unique');
  assert.ok(PLANNED_SEO_ROUTES.length >= 6);
  assert.equal(
    PLANNED_SEO_ROUTES.some((route) => route.published),
    false
  );
});

test('injectPrerenderedGrowthHtml emits indexable service and case-study pages with canonical metadata', () => {
  const serviceHtml = injectPrerenderedGrowthHtml(
    SAMPLE_INDEX_TEMPLATE,
    DEFAULT_CRAWLER_SITE_DATA,
    '/services/ai-business-applications-malaysia'
  );
  assert.ok(serviceHtml.includes('data-sgs-prerender="growth-page"'));
  assert.ok(serviceHtml.includes('Practical business systems designed around real work.'));
  assert.ok(serviceHtml.includes('https://sgsaigroup.com/services/ai-business-applications-malaysia'));
  assert.match(serviceHtml, /"@type"\s*:\s*"Service"/);

  const caseHtml = injectPrerenderedGrowthHtml(
    SAMPLE_INDEX_TEMPLATE,
    DEFAULT_CRAWLER_SITE_DATA,
    '/work/work-completion-inspection-system'
  );
  assert.ok(caseHtml.includes('Work Completion &amp; Inspection System'));
  assert.ok(caseHtml.includes('Verified outcome'));
  assert.ok(caseHtml.includes('Project evidence'));
  assert.match(caseHtml, /"@type"\s*:\s*"CreativeWork"/);

  assert.equal(
    injectPrerenderedGrowthHtml(SAMPLE_INDEX_TEMPLATE, DEFAULT_CRAWLER_SITE_DATA, '/work/not-real'),
    SAMPLE_INDEX_TEMPLATE
  );
});

test('injectPrerenderedPrivacyHtml and applyAdminNoIndexMeta emit accurate canonical, index/noindex directives, and semantic markup', () => {
  const privacyRendered = injectPrerenderedPrivacyHtml(SAMPLE_INDEX_TEMPLATE, DEFAULT_CRAWLER_SITE_DATA);
  assert.ok(privacyRendered.includes('<html lang="en-MY">'));
  assert.ok(privacyRendered.includes('<title>Privacy Notice | SGS AI Marketing</title>'));
  assert.ok(privacyRendered.includes('<div id="root">\n<div data-sgs-prerender="privacy"'));
  assert.ok(privacyRendered.includes('Privacy Notice — SGS AI Marketing'));
  assert.ok(privacyRendered.includes('SA0658351-U'));

  const withCanonical = SAMPLE_INDEX_TEMPLATE.replace(
    '</head>',
    '  <link rel="canonical" href="https://sgsaigroup.com/" />\n  <meta name="robots" content="index, follow" />\n  </head>'
  );
  const privacyCanonical = injectPrerenderedPrivacyHtml(withCanonical, DEFAULT_CRAWLER_SITE_DATA);
  assert.ok(privacyCanonical.includes('<link rel="canonical" href="https://sgsaigroup.com/privacy" />'));
  assert.ok(privacyCanonical.includes('<meta name="robots" content="index, follow" />'));

  const adminHtml = applyAdminNoIndexMeta(withCanonical);
  assert.ok(adminHtml.includes('<meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />'));
  assert.equal(adminHtml.includes('rel="canonical"'), false);
  assert.ok(adminHtml.includes('<title>Private CMS Admin | SGS AI Marketing</title>'));
});

test('hydrateCrawlerSiteData upgrades untouched legacy defaults and strips removed placeholder studies while keeping custom admin edits', () => {
  const legacyUntouched = hydrateCrawlerSiteData({
    hero: {
      headlineLines: ['WE BUILD WHAT', 'MOVES BUSINESS', 'FORWARD.'],
      supportParagraph:
        'Blending human imagination, strategic brand craft, and AI engineering to drive meaningful growth.',
      primaryCta: { label: 'Explore Our Work', href: '#our-work' },
      secondaryCta: { label: 'Watch Showreel', href: '#showreel' },
    },
    whoWeAre: {
      headlineMain: 'Creative by instinct.',
      headlineAccent: 'Intelligent by design.',
      pathways: [],
    },
    caseStudies: [
      {
        id: 'nelson-trading-launch',
        title: 'Nelson Trading Launch',
        hasVideo: true,
        videoUrl: '/assets/nira-loop.mp4',
      },
      {
        id: 'infrastructure-digital-portal',
        title: 'Essential Services Digital Hub & Stakeholder Platform',
      },
      {
        id: 'artisanal-fmcg-packaging',
        title: 'Artisanal Reserve Packaging Architecture',
      },
      {
        id: 'luxury-retail-merchandising',
        title: 'Flagship Merchandising & POS Displays',
      },
    ],
  });

  assert.equal(legacyUntouched.hero.primaryCta.label, 'Discuss Your Project');
  assert.equal(legacyUntouched.hero.primaryCta.href, '#contact');
  assert.equal(legacyUntouched.hero.secondaryCta.label, 'Discover NIRAE AI');
  assert.equal(legacyUntouched.hero.secondaryCta.href, '#nirae-ai');
  assert.deepEqual(legacyUntouched.hero.headlineLines, [
    'WE BUILD BRANDS,',
    'CAMPAIGNS AND',
    'INTELLIGENT SYSTEMS.',
  ]);
  assert.equal(legacyUntouched.whoWeAre.headlineMain, 'One partner for brand growth');
  assert.equal(legacyUntouched.whoWeAre.pathways?.length, 3);
  assert.deepEqual(
    legacyUntouched.caseStudies.map((c) => c.id),
    ['tcw-mall-campaign-support', 'nelson-trading-launch']
  );
  assert.equal(legacyUntouched.caseStudies[0].hasVideo, false);
  assert.equal(legacyUntouched.caseStudies[0].videoUrl, undefined);

  const customAdmin = hydrateCrawlerSiteData({
    hero: {
      headlineLines: ['CUSTOM HEADLINE'],
      supportParagraph: 'Custom admin copy stays preserved.',
      primaryCta: { label: 'Book Audit', href: '#contact' },
      secondaryCta: { label: 'View Reels', href: '#our-work' },
    },
  });

  assert.deepEqual(customAdmin.hero.headlineLines, ['CUSTOM HEADLINE']);
  assert.equal(customAdmin.hero.supportParagraph, 'Custom admin copy stays preserved.');
  assert.equal(customAdmin.hero.primaryCta.label, 'Book Audit');
  assert.equal(customAdmin.hero.secondaryCta.label, 'View Reels');

  const legacyEmailData = hydrateCrawlerSiteData({
    config: { email: 'sgsaimarketing@gmail.com' },
    contact: {
      details: [
        { label: 'Email', value: 'sgsaimarketing@gmail.com', href: 'mailto:sgsaimarketing@gmail.com' },
      ],
    },
  });
  assert.equal(legacyEmailData.config.email, 'marketing@sgsaigroup.com');
  assert.equal(legacyEmailData.contact.details[0].value, 'marketing@sgsaigroup.com');
  assert.equal(legacyEmailData.contact.details[0].href, 'mailto:marketing@sgsaigroup.com');

  const showreelPlaylist = hydrateCrawlerSiteData({
    hero: {
      showreelVideos: [
        {
          id: 'manual-1',
          label: 'AI Reel',
          title: 'SGS AI Demo Film',
          subtitle: 'B2B AI Systems Preview',
          videoUrl: '/assets/work/alzara-curry-reel.mp4',
          posterUrl: '/assets/work/alzara-curry-poster.webp',
        },
        {
          id: 'manual-evil',
          label: 'Evil',
          title: 'Blocked',
          videoUrl: 'javascript:alert(1)',
        },
      ],
    },
  });
  assert.equal(showreelPlaylist.hero.showreelVideos?.length, 1);
  assert.equal(showreelPlaylist.hero.showreelVideos?.[0].label, 'AI Reel');
  assert.equal(showreelPlaylist.hero.showreelVideos?.[0].videoUrl, '/assets/work/alzara-curry-reel.mp4');

  const legacyAiMigration = hydrateCrawlerSiteData({
    caseStudies: [
      { id: 'supply-chain-network-suite', title: 'Old Fictional Suite' },
      { id: 'enterprise-workflow-automation', title: 'Old Fictional Engine' },
      { id: 'connected-intelligence-dashboard', title: 'Old Fictional Matrix' },
    ],
    seo: {
      description:
        'SGS AI Marketing helps Malaysian businesses build credible brands, websites and practical systems for field reporting, documents, workflow automation and compliance.',
    },
    expertise: {
      headlineLines: ['Good ideas need', 'great execution.'],
    },
    contact: {
      headline: "Let's build what's next.",
      brandAudit: {
        eyebrow: 'COMPLIMENTARY STRATEGIC REVIEW',
        headline: 'See what may be holding your brand back.',
        ctaLabel: 'Request My 2-Page Audit',
      },
    },
  });
  assert.deepEqual(
    legacyAiMigration.caseStudies.map((c) => c.id),
    [
      'work-completion-inspection-system',
      'tcw-mall-campaign-support',
      'business-document-operations-system',
      'project-1795967787917',
      'smart-contact-capture-directory',
    ]
  );
  assert.equal(
    legacyAiMigration.seo?.description,
    'SGS AI Marketing helps Malaysian businesses build stronger brands, websites and practical systems for campaigns, operations, documents and compliance.'
  );
  assert.deepEqual(legacyAiMigration.expertise.headlineLines, [
    'From market presence',
    'to operational',
    'progress.',
  ]);
  assert.equal(legacyAiMigration.contact.headline, 'Tell us what needs to move forward.');
  assert.equal(legacyAiMigration.contact.brandAudit?.headline, 'Start with a clearer view.');
  assert.equal(
    legacyAiMigration.contact.brandAudit?.ctaLabel,
    'Request Complimentary Audit'
  );

  const migratedPortalTitles = hydrateCrawlerSiteData({
    caseStudies: [
      { id: 'project-1795967787917', title: 'Business Document & Voucher Portal' },
      { id: 'business-document-operations-system', title: 'Business Documents & Operations System' },
      {
        id: 'mallora-wellness-packaging',
        gallery: [
          {
            id: 'm1',
            url: '/assets/work/mallora-box.webp',
            type: 'image',
            caption: 'Representative packaging and e-commerce mockup — actual client assets to follow',
          },
        ],
      },
    ],
  });
  const financePortal = migratedPortalTitles.caseStudies.find((c) => c.id === 'project-1795967787917');
  const opsPortal = migratedPortalTitles.caseStudies.find(
    (c) => c.id === 'business-document-operations-system'
  );
  const mallora = migratedPortalTitles.caseStudies.find((c) => c.id === 'mallora-wellness-packaging');
  assert.equal(financePortal?.title, 'Finance Document Portal');
  assert.equal(opsPortal?.title, 'Operations & Procurement Portal');
  assert.equal(mallora?.gallery?.[0]?.caption, 'Packaging and e-commerce launch direction');
});
