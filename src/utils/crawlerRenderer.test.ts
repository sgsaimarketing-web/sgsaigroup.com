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
  renderLlmsMarkdown,
  renderSitemapXml,
} from './crawlerRenderer.ts';

const SAMPLE_INDEX_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Placeholder Title</title>
    <meta name="description" content="Placeholder Description" />
    <meta property="og:title" content="Placeholder OG Title" />
    <meta property="og:description" content="Placeholder OG Description" />
    <meta property="og:image" content="https://sgsaigroup.com/assets/placeholder.jpg" />
    <meta name="twitter:title" content="Placeholder Twitter Title" />
    <meta name="twitter:description" content="Placeholder Twitter Description" />
    <meta name="twitter:image" content="https://sgsaigroup.com/assets/placeholder.jpg" />
    <script type="application/ld+json">{}</script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/index-test.js"></script>
  </body>
</html>`;

test('renderCrawlerSemanticHtml includes all core sections, 5 industries, 6 capabilities, and 10 case studies', () => {
  const html = renderCrawlerSemanticHtml(DEFAULT_CRAWLER_SITE_DATA);

  assert.ok(html.includes('WE BUILD WHAT MOVES BUSINESS FORWARD.'));
  assert.ok(html.includes('THE NEW WAY OF SEEING BUSINESS'));
  assert.ok(html.includes('The New Way of Seeing Business'));
  assert.equal(html.includes('01 | '), false);
  assert.equal(html.includes('02 · '), false);
  assert.equal(html.includes('05 · '), false);
  assert.ok(html.includes('Creative by instinct.'));
  assert.ok(html.includes('Different industries.'));
  assert.ok(html.includes('Good ideas need great execution.'));
  assert.ok(html.includes('Let&#39;s build what&#39;s next.'));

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
  assert.ok(html.includes('Mallora Wellness — E-commerce Setup &amp; Visual Launch'));
  assert.ok(html.includes('Kantha Inflow Services — Corporate Profile &amp; Digital Presence'));
  assert.ok(html.includes('Rasa Dunia Signature Packaging'));
  assert.ok(html.includes('START &amp; BUILD'));
  assert.ok(html.includes('GROW &amp; SCALE'));
  assert.ok(html.includes('TRANSFORM &amp; LEAD'));
  assert.ok(html.includes('Capability Showcase'));

  assert.ok(html.includes('+60 11-3944 0907'));
  assert.ok(html.includes('marketing@sgsaigroup.com'));
  assert.ok(html.includes('https://wa.me/601139440907'));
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

test('injectPrerenderedRootHtml populates #root and syncs title and description metadata while preserving script tags', () => {
  const rendered = injectPrerenderedRootHtml(SAMPLE_INDEX_TEMPLATE, DEFAULT_CRAWLER_SITE_DATA);

  assert.ok(rendered.includes('<div id="root">\n<div data-sgs-prerender="true"'));
  assert.ok(rendered.includes('<title>SGS AI Marketing Malaysia | SGS AI Group</title>'));
  assert.ok(
    rendered.includes(
      'content="SGS AI Marketing delivers brand strategy, AI video production, digital marketing and intelligent business solutions across Malaysia and Singapore."'
    )
  );
  assert.ok(rendered.includes('<script type="module" src="/assets/index-test.js"></script>'));
  assert.ok(rendered.includes('WE BUILD WHAT MOVES BUSINESS FORWARD.'));
  assert.ok(rendered.includes('Operating Brand: SGS AI Marketing (SGS AI Group)'));
  assert.ok(rendered.includes('SGS AI Group is the umbrella brand behind SGS AI Marketing'));
});

test('buildStructuredDataGraph emits valid Schema.org graph, verified sameAs URLs, and rejects unavailable/unsafe URLs', () => {
  const graph = buildStructuredDataGraph(DEFAULT_CRAWLER_SITE_DATA) as {
    '@context': string;
    '@graph': Array<Record<string, unknown>>;
  };

  assert.equal(graph['@context'], 'https://schema.org');
  const org = graph['@graph'].find((n) => n['@type'] === 'Organization');
  const website = graph['@graph'].find((n) => n['@type'] === 'WebSite');
  const videos = graph['@graph'].filter((n) => n['@type'] === 'VideoObject');
  const images = graph['@graph'].filter((n) => n['@type'] === 'ImageObject');

  assert.ok(org);
  assert.equal(org.name, 'SGS AI Group');
  assert.equal(org.alternateName, 'SGS AI Marketing');
  assert.equal(org.slogan, 'The New Way of Seeing Business');
  assert.equal(org.legalName, undefined);
  assert.deepEqual(org.sameAs, [
    'https://www.linkedin.com/company/sgs-ai-marketing',
    'https://www.facebook.com/sgsaimarketing',
    'https://www.tiktok.com/@sgsaimarketing',
  ]);
  assert.ok(org.hasOfferCatalog);

  assert.ok(website);
  assert.equal(website.url, 'https://sgsaigroup.com/');
  assert.ok(images.length >= 1);
  assert.ok(videos.length >= 1);

  const customized = hydrateCrawlerSiteData({
    seo: {
      legalName: 'SGS AI Group Sdn. Bhd.',
      googleSiteVerification: 'abcDEF_123456',
      bingSiteVerification: 'BING987654321',
    },
    social: {
      tiktok: 'https://www.tiktok.com/@sgsaimarketing',
      linkedin: 'javascript:alert(1)',
      instagram: 'https://www.instagram.com/sgsaimarketing/',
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
  ]);
  assert.equal(
    (customOrg?.sameAs as string[] | undefined)?.includes('https://www.instagram.com/sgsaimarketing/'),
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
  assert.ok(md.includes('The New Way of Seeing Business'));
  assert.ok(md.includes('## THE NEW WAY OF SEEING BUSINESS'));
  assert.equal(md.includes('**01. '), false);
  assert.ok(md.includes('## WHO WE ARE'));
  assert.ok(md.includes('## INDUSTRIES'));
  assert.ok(md.includes('## OUR EXPERTISE'));
  assert.ok(md.includes('## Selected Work & Case Studies'));
  assert.ok(md.includes('### Nelson Trading Launch'));
  assert.ok(md.includes('START & BUILD'));
  assert.ok(md.includes('Capability Showcase'));
  assert.ok(md.includes('https://sgsaigroup.com/assets/work/nelson-diamond.webp'));
  assert.ok(md.includes('## Contact & Inquiries'));
});

test('renderSitemapXml formats valid ISO timestamps and falls back safely on invalid dates', () => {
  const xmlLive = renderSitemapXml('2026-11-28T14:20:00.000Z');
  assert.ok(xmlLive.includes('<loc>https://sgsaigroup.com/</loc>'));
  assert.ok(xmlLive.includes('<lastmod>2026-11-28</lastmod>'));

  const xmlInvalid = renderSitemapXml('not-a-valid-date');
  assert.ok(xmlInvalid.includes('<lastmod>2026-11-26</lastmod>'));
});

test('hydrateCrawlerSiteData upgrades untouched pre-Phase-2 defaults and strips accidental placeholder videos while keeping custom admin edits', () => {
  const legacyUntouched = hydrateCrawlerSiteData({
    hero: {
      supportParagraph:
        'Blending human imagination, strategic brand craft, and AI engineering to drive meaningful growth.',
      primaryCta: { label: 'Explore Our Work', href: '#our-work' },
      secondaryCta: { label: 'Watch Showreel', href: '#showreel' },
    },
    whoWeAre: {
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
    ],
  });

  assert.equal(legacyUntouched.hero.primaryCta.label, 'Discuss Your Project');
  assert.equal(legacyUntouched.hero.primaryCta.href, '#contact');
  assert.equal(legacyUntouched.hero.secondaryCta.label, 'Explore Our Work');
  assert.equal(legacyUntouched.hero.secondaryCta.href, '#our-work');
  assert.ok(legacyUntouched.hero.supportParagraph.includes('Strategy-led. Human-led. AI-powered.'));
  assert.equal(legacyUntouched.whoWeAre.pathways?.length, 3);
  assert.equal(legacyUntouched.caseStudies[0].hasVideo, false);
  assert.equal(legacyUntouched.caseStudies[0].videoUrl, undefined);
  assert.equal(legacyUntouched.caseStudies[0].projectType, 'client');
  assert.equal(legacyUntouched.caseStudies[1].projectType, 'capability');

  const customAdmin = hydrateCrawlerSiteData({
    hero: {
      supportParagraph: 'Custom admin copy stays preserved.',
      primaryCta: { label: 'Book Audit', href: '#contact' },
      secondaryCta: { label: 'View Reels', href: '#our-work' },
    },
  });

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
});
