import type { SiteData } from '../data/contentSerializer.ts';
import type {
  CaseStudy,
  GalleryMediaItem,
  GalleryMediaKind,
  ProjectFacts,
} from '../data/siteContent.ts';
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
  SEO_SETTINGS,
  SOCIAL_PROFILES,
  ANALYTICS_CONFIG,
} from '../data/siteContent.ts';
import {
  sanitizeOfficialSocialUrl,
  type OfficialSocialPlatform,
} from './socialChannels.ts';
import {
  COMPLIMENTARY_AUDIT_PUBLIC_NAME,
  DEFAULT_BRAND_AUDIT_CONTENT,
} from './brandAudit.ts';
import { getPublishedSitemapEntries } from './seoRoutes.ts';
import { getCaseStudySlug, getGrowthPage } from '../data/growthPages.ts';
import {
  getResolvedCardCoverUrl,
  hasPublishedCoverMedia,
  isGalleryItemPublic,
  resolvePublicStatusLabel,
  TCW_MALL_PROJECT_ID,
} from './portfolioMedia.ts';

export const CANONICAL_ORIGIN = 'https://sgsaigroup.com';
export const SEO_PAGE_TITLE = 'SGS AI Marketing Malaysia | Branding, Websites & Business Systems';
export const SEO_META_DESCRIPTION =
  'SGS AI Marketing helps Malaysian businesses build stronger brands, websites and practical systems for campaigns, operations, documents and compliance.';
export const DEFAULT_OG_IMAGE = 'https://sgsaigroup.com/assets/og-share.jpg';
export const DEFAULT_OG_IMAGE_ALT =
  'SGS AI Marketing — Brand Strategy, Creative Production and Practical Business Systems';
const DEFAULT_SITEMAP_LASTMOD = '2026-12-09';
const SSM_REGISTRATION_NUMBER = 'SA0658351-U';

function readEnvVar(key: string): string {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
    if (metaEnv && typeof metaEnv[key] === 'string' && metaEnv[key]!.trim().length > 0) {
      return metaEnv[key]!.trim();
    }
  } catch {
    // ignore in non-Vite runtimes
  }
  try {
    if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
      return process.env[key]!.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

function sanitizeLegalEntityName(candidate: unknown, fallback: string): string {
  if (typeof candidate !== 'string') return fallback;
  const trimmed = candidate.trim();
  if (!trimmed) return fallback;
  if (
    trimmed.toUpperCase() === SSM_REGISTRATION_NUMBER ||
    /^SSM(\s+Registration)?(\s+No\.?)?:?\s*SA0658351-U$/i.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

const REMOVED_PLACEHOLDER_CASE_IDS = new Set([
  'artisanal-fmcg-packaging',
  'luxury-retail-merchandising',
  'infrastructure-digital-portal',
  'supply-chain-network-suite',
  'enterprise-workflow-automation',
  'connected-intelligence-dashboard',
]);

const REMOVED_FICTIONAL_AI_CASE_REPLACEMENTS: Record<string, string> = {
  'supply-chain-network-suite': 'work-completion-inspection-system',
  'enterprise-workflow-automation': 'business-document-operations-system',
  'connected-intelligence-dashboard': 'project-1795967787917',
};

const CRAWLER_SUPABASE_ALIASES: Record<string, string> = {
  'project-1795967722404': 'rasa-dunia-packaging',
  'project-1795967683794': 'mallora-wellness-packaging',
  'project-1795967750811': 'kld-corporate-identity',
};

const VALID_CRAWLER_MEDIA_KINDS = new Set<GalleryMediaKind>([
  'image',
  'poster',
  'video',
  'website screenshot',
  'application screenshot',
  'document spread',
  'packaging mockup',
]);

const LEGACY_SEO_TITLES = new Set(['SGS AI Marketing Malaysia | SGS AI Group']);
const LEGACY_SEO_DESCRIPTIONS = new Set([
  'SGS AI Marketing delivers brand strategy, AI video production, digital marketing and intelligent business solutions across Malaysia and Singapore.',
  'SGS AI Marketing helps Malaysian businesses build credible brands, websites and practical systems for field reporting, documents, workflow automation and compliance.',
]);
const LEGACY_PHILOSOPHY_SLOGANS = new Set([
  'The New Way of Seeing Business',
  'Human Thinking. Intelligent Execution.',
]);

export const DEFAULT_CRAWLER_SITE_DATA: SiteData = {
  config: SITE_CONFIG,
  navLinks: NAV_LINKS,
  hero: HERO_CONTENT,
  whoWeAre: WHO_WE_ARE_CONTENT,
  industries: INDUSTRIES_CONTENT,
  expertise: EXPERTISE_CONTENT,
  workCategories: WORK_CATEGORIES,
  caseStudies: CASE_STUDIES,
  contact: CONTACT_CONTENT,
  seo: SEO_SETTINGS,
  social: SOCIAL_PROFILES,
  analytics: ANALYTICS_CONFIG,
};

export function escapeHtml(value: unknown): string {
  const str = typeof value === 'string' ? value : value == null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizePublicUrl(
  rawUrl: unknown,
  options: { allowHash?: boolean; allowMailtoTel?: boolean; absoluteBase?: string } = {}
): string {
  if (typeof rawUrl !== 'string') return '';
  // Reject ASCII control chars or embedded newlines/tabs before trimming
  if (/[\u0000-\u001F\u007F]/.test(rawUrl)) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('#')) {
    if (!options.allowHash) return '';
    return /^#[a-zA-Z0-9_-]+$/.test(trimmed) ? trimmed : '';
  }

  // Allow root-relative paths (/assets/...) but block protocol-relative URLs (//evil.com)
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return '';
    return options.absoluteBase ? `${options.absoluteBase}${trimmed}` : trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'https:' || protocol === 'http:') {
      return parsed.href;
    }
    if (options.allowMailtoTel && (protocol === 'mailto:' || protocol === 'tel:')) {
      return parsed.href;
    }
  } catch {
    return '';
  }

  return '';
}

function asNonEmptyString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function asStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const filtered = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  return filtered.length > 0 ? filtered : fallback;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Safely merges partial/untrusted Supabase `site_content.data` with bundled baseline defaults.
 * Never propagates unexpected admin/credential fields.
 */
export function hydrateCrawlerSiteData(raw: unknown): SiteData {
  if (!isPlainObject(raw)) {
    return DEFAULT_CRAWLER_SITE_DATA;
  }

  const rawConfig = isPlainObject(raw.config) ? raw.config : {};
  const rawHero = isPlainObject(raw.hero) ? raw.hero : {};
  const rawWho = isPlainObject(raw.whoWeAre) ? raw.whoWeAre : {};
  const rawIndustries = isPlainObject(raw.industries) ? raw.industries : {};
  const rawExpertise = isPlainObject(raw.expertise) ? raw.expertise : {};
  const rawContact = isPlainObject(raw.contact) ? raw.contact : {};
  const rawSeo = isPlainObject(raw.seo) ? raw.seo : {};
  const rawSocial = isPlainObject(raw.social) ? raw.social : {};
  const rawAnalytics = isPlainObject(raw.analytics) ? raw.analytics : {};

  const rawEmail = asNonEmptyString(rawConfig.email, SITE_CONFIG.email);
  const upgradedEmail =
    rawEmail.toLowerCase() === 'sgsaimarketing@gmail.com'
      ? SITE_CONFIG.email
      : rawEmail;

  const rawCopyright = asNonEmptyString(rawConfig.copyright, SITE_CONFIG.copyright);
  const upgradedCopyright =
    rawCopyright === '© 2026 SGS AI Group. All rights reserved.'
      ? SITE_CONFIG.copyright
      : rawCopyright;

  const rawPhilosophy = asNonEmptyString(rawConfig.philosophy, SITE_CONFIG.philosophy);
  const upgradedPhilosophy = LEGACY_PHILOSOPHY_SLOGANS.has(rawPhilosophy)
    ? SITE_CONFIG.philosophy
    : rawPhilosophy;

  const config = {
    ...DEFAULT_CRAWLER_SITE_DATA.config,
    brandName: sanitizeLegalEntityName(rawConfig.brandName, SITE_CONFIG.brandName),
    marketingBrandName: sanitizeLegalEntityName(
      rawConfig.marketingBrandName,
      SITE_CONFIG.marketingBrandName
    ),
    philosophy: upgradedPhilosophy,
    positioning: asNonEmptyString(rawConfig.positioning, SITE_CONFIG.positioning),
    logoWhite: sanitizePublicUrl(rawConfig.logoWhite) || SITE_CONFIG.logoWhite,
    logoDark: sanitizePublicUrl(rawConfig.logoDark) || SITE_CONFIG.logoDark,
    heroImage: sanitizePublicUrl(rawConfig.heroImage) || SITE_CONFIG.heroImage,
    earthImage: sanitizePublicUrl(rawConfig.earthImage) || SITE_CONFIG.earthImage,
    email: upgradedEmail,
    phoneTK: asNonEmptyString(rawConfig.phoneTK, SITE_CONFIG.phoneTK),
    phoneAppointments: asNonEmptyString(rawConfig.phoneAppointments, SITE_CONFIG.phoneAppointments),
    regions: asNonEmptyString(rawConfig.regions, SITE_CONFIG.regions),
    copyright: upgradedCopyright,
  };

  const navLinks =
    Array.isArray(raw.navLinks) && raw.navLinks.length > 0
      ? raw.navLinks
          .filter(isPlainObject)
          .map((item) => ({
            label: asNonEmptyString(item.label, ''),
            href: sanitizePublicUrl(item.href, { allowHash: true }),
          }))
          .filter((item) => item.label && item.href)
      : NAV_LINKS;

  const rawPrimaryCta = isPlainObject(rawHero.primaryCta) ? rawHero.primaryCta : {};
  const rawSecondaryCta = isPlainObject(rawHero.secondaryCta) ? rawHero.secondaryCta : {};
  const rawNiraBadge = isPlainObject(rawHero.niraBadge) ? rawHero.niraBadge : {};

  const hasExplicitEmptyHeroVideo =
    rawHero.backgroundVideo === '' || rawHero.backgroundVideo === null;
  const hasCustomHeroImageWithoutVideo =
    typeof rawHero.backgroundImage === 'string' &&
    rawHero.backgroundImage.trim() !== '' &&
    rawHero.backgroundImage.trim() !== HERO_CONTENT.backgroundImage &&
    rawHero.backgroundVideo === undefined;

  const rawSupportParagraph = asNonEmptyString(
    rawHero.supportParagraph,
    HERO_CONTENT.supportParagraph
  );
  const LEGACY_SUPPORT_PARAGRAPHS = new Set([
    'Blending human imagination, strategic brand craft, and AI engineering to drive meaningful growth.',
    'Combining human creativity, brand strategy and AI engineering to build stronger brands and smarter businesses.',
    'From emerging businesses to established enterprises, SGS AI Marketing delivers creative marketing, AI-powered media and intelligent business solutions across Malaysia and Singapore.',
    'SGS AI Group brings together creative strategy and practical business technology—helping Malaysian businesses strengthen their presence, reach the right customers and simplify how work gets done.',
    'We bring creative strategy and practical business technology together—helping Malaysian businesses strengthen their market presence and simplify how work gets done.',
    'We bring brand strategy, content and custom AI solutions together—helping businesses across Malaysia and Singapore build demand and reduce repetitive work.',
  ]);
  const rawHeroEyebrow = asNonEmptyString(rawHero.eyebrow, HERO_CONTENT.eyebrow);
  const rawPrimaryLabel = asNonEmptyString(rawPrimaryCta.label, HERO_CONTENT.primaryCta.label);
  const rawPrimaryHref =
    sanitizePublicUrl(rawPrimaryCta.href, { allowHash: true }) || HERO_CONTENT.primaryCta.href;
  const rawSecondaryLabel = asNonEmptyString(
    rawSecondaryCta.label,
    HERO_CONTENT.secondaryCta.label
  );
  const rawSecondaryHref =
    sanitizePublicUrl(rawSecondaryCta.href, { allowHash: true }) || HERO_CONTENT.secondaryCta.href;

  const rawHeadlineLines = asStringArray(rawHero.headlineLines, HERO_CONTENT.headlineLines);
  const upgradedHeadlineLines =
    rawHeadlineLines.join(' ').trim() === 'WE BUILD WHAT MOVES BUSINESS FORWARD.'
      ? HERO_CONTENT.headlineLines
      : rawHeadlineLines;

  const isLegacyPrimary = rawPrimaryLabel === 'Explore Our Work' && rawPrimaryHref === '#our-work';
  const isLegacySecondary =
    (rawSecondaryLabel === 'Watch Showreel' && rawSecondaryHref === '#showreel') ||
    (rawSecondaryLabel === 'Explore Our Work' && rawSecondaryHref === '#our-work');
  const rawNiraTitle = asNonEmptyString(rawNiraBadge.title, HERO_CONTENT.niraBadge.title);
  const rawNiraSubtitle = asNonEmptyString(rawNiraBadge.subtitle, HERO_CONTENT.niraBadge.subtitle);
  const isLegacyNiraBadge =
    rawNiraTitle === 'NIRA' && rawNiraSubtitle === 'PEOPLE. IDEAS. A SMARTER TOMORROW.';

  const hero = {
    ...HERO_CONTENT,
    eyebrow: rawHeroEyebrow === 'THE NEW WAY OF SEEING BUSINESS' ? HERO_CONTENT.eyebrow : rawHeroEyebrow,
    headlineLines: upgradedHeadlineLines,
    supportParagraph:
      LEGACY_SUPPORT_PARAGRAPHS.has(rawSupportParagraph) ||
      rawSupportParagraph.startsWith('From startups to established enterprises,')
        ? HERO_CONTENT.supportParagraph
        : rawSupportParagraph,
    primaryCta: isLegacyPrimary
      ? { ...HERO_CONTENT.primaryCta }
      : { label: rawPrimaryLabel, href: rawPrimaryHref },
    secondaryCta: isLegacySecondary
      ? { ...HERO_CONTENT.secondaryCta }
      : { label: rawSecondaryLabel, href: rawSecondaryHref },
    niraBadge: isLegacyNiraBadge
      ? { ...HERO_CONTENT.niraBadge }
      : {
          title: rawNiraTitle,
          subtitle: rawNiraSubtitle,
        },
    backgroundImage: sanitizePublicUrl(rawHero.backgroundImage) || HERO_CONTENT.backgroundImage,
    backgroundVideo:
      hasExplicitEmptyHeroVideo || hasCustomHeroImageWithoutVideo
        ? ''
        : sanitizePublicUrl(rawHero.backgroundVideo) || HERO_CONTENT.backgroundVideo,
    showreelVideo: sanitizePublicUrl(rawHero.showreelVideo) || HERO_CONTENT.showreelVideo || '',
    showreelVideos: Array.isArray(rawHero.showreelVideos)
      ? rawHero.showreelVideos
          .filter(isPlainObject)
          .map((item, idx) => {
            const videoUrl = sanitizePublicUrl(item.videoUrl);
            if (!videoUrl) return null;
            const posterUrl = sanitizePublicUrl(item.posterUrl);
            const title = asNonEmptyString(item.title, `Showreel Video ${idx + 1}`);
            const label = asNonEmptyString(item.label, title.split(' ')[0] || `Reel ${idx + 1}`);
            const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';
            return {
              id: asNonEmptyString(item.id, `showreel-custom-${idx + 1}`),
              label,
              title,
              ...(subtitle ? { subtitle } : {}),
              videoUrl,
              ...(posterUrl ? { posterUrl } : {}),
              ...(typeof item.published === 'boolean' ? { published: item.published } : {}),
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [],
  };

  const whoCards =
    Array.isArray(rawWho.cards) && rawWho.cards.length > 0
      ? rawWho.cards
          .filter(isPlainObject)
          .map((card, idx) => {
            const fallbackCard = WHO_WE_ARE_CONTENT.cards[idx];
            return {
              title: asNonEmptyString(card.title, fallbackCard?.title || ''),
              subtitle: asNonEmptyString(card.subtitle, fallbackCard?.subtitle || ''),
              image: sanitizePublicUrl(card.image) || fallbackCard?.image || '',
              imageAlt: asNonEmptyString(card.imageAlt, fallbackCard?.imageAlt || ''),
            };
          })
          .filter((card) => card.title && card.subtitle)
      : WHO_WE_ARE_CONTENT.cards;

  const whoPathways =
    Array.isArray(rawWho.pathways) && rawWho.pathways.length > 0
      ? rawWho.pathways
          .filter(isPlainObject)
          .map((pathway, idx) => {
            const fallbackPathway = WHO_WE_ARE_CONTENT.pathways?.[idx];
            return {
              id: asNonEmptyString(pathway.id, fallbackPathway?.id || `pathway-${idx + 1}`),
              title: asNonEmptyString(pathway.title, fallbackPathway?.title || ''),
              audience: asNonEmptyString(pathway.audience, fallbackPathway?.audience || ''),
              summary: asNonEmptyString(pathway.summary, fallbackPathway?.summary || ''),
            };
          })
          .filter((pathway) => pathway.title && pathway.summary)
      : WHO_WE_ARE_CONTENT.pathways || [];

  const rawWhoHeadlineMain = asNonEmptyString(rawWho.headlineMain, WHO_WE_ARE_CONTENT.headlineMain);
  const rawWhoHeadlineAccent = asNonEmptyString(rawWho.headlineAccent, WHO_WE_ARE_CONTENT.headlineAccent);
  const rawWhoDescription = asNonEmptyString(rawWho.description, WHO_WE_ARE_CONTENT.description);
  const rawWhoBaseline = asNonEmptyString(rawWho.baseline, WHO_WE_ARE_CONTENT.baseline);
  const isUntouchedLegacyWhoHeadline =
    rawWhoHeadlineMain === 'Creative by instinct.' ||
    rawWhoHeadlineAccent === 'Intelligent by design.' ||
    (rawWhoHeadlineMain === 'One partner for brand growth.' &&
      rawWhoHeadlineAccent === 'And business technology.');
  const LEGACY_WHO_DESCS = new Set([
    'SGS AI Group is the public umbrella identity operated by SGS AI Marketing (SSM Registration No. SA0658351-U), a Malaysian creative and technology business. Alongside NIRAE AI, our technology and product-development brand, we pair strategic brand building with practical systems built around real operational work.',
    'SGS AI Group is the public umbrella brand operated by SGS AI Marketing, a Malaysian creative and technology business. Alongside NIRAE AI, our technology and product-development brand, we pair strategic brand building with practical systems built around real operational work.',
  ]);
  const isLegacyWhoDesc = LEGACY_WHO_DESCS.has(rawWhoDescription);
  const LEGACY_WHO_CARD_SUBS = new Set([
    'Brand strategy, visual identity, packaging and campaign direction crafted for lasting market trust.',
    'Websites, digital commerce and focused search visibility shaped to turn attention into enquiries.',
    'Custom applications, workflow automation and compliance systems under NIRAE AI—using AI selectively where it improves clarity and control.',
    'Brand strategy, visual identity and campaigns built for stronger recognition.',
    'Campaigns, websites and digital experiences that help your business attract attention and convert enquiries.',
    'Practical applications and automation designed around how your team works.',
  ]);
  const LEGACY_WHO_PATHWAY_SUMS = new Set([
    'Foundational identity, visual systems and an essential digital presence built to establish credibility.',
    'Coordinated campaigns, packaging design and digital commerce structured for steady commercial growth.',
    'Custom field systems, business document workflows and compliance tools developed through NIRAE AI.',
    'Establish a credible brand, digital presence and sales foundation.',
    'Strengthen campaigns, content, commerce and customer acquisition.',
    'Improve operations through custom systems, automation and NIRAE technology.',
  ]);
  const isLegacyWhoCards =
    whoCards.length > 0 && whoCards.every((c) => LEGACY_WHO_CARD_SUBS.has(c.subtitle));
  const isLegacyWhoPathways =
    whoPathways.length > 0 && whoPathways.every((p) => LEGACY_WHO_PATHWAY_SUMS.has(p.summary));
  const LEGACY_WHO_BASELINES_SET = new Set([
    'CREATE · CONNECT · ENGINEER',
    'STRATEGY-LED · HUMAN-LED · AI-POWERED',
    'STRATEGY-LED. HUMAN-LED. AI-POWERED.',
    '— STRATEGY-LED. HUMAN-LED. AI-POWERED.',
  ]);

  const whoWeAre = {
    ...WHO_WE_ARE_CONTENT,
    num: asNonEmptyString(rawWho.num, WHO_WE_ARE_CONTENT.num),
    eyebrow: asNonEmptyString(rawWho.eyebrow, WHO_WE_ARE_CONTENT.eyebrow),
    headlineMain: isUntouchedLegacyWhoHeadline ? WHO_WE_ARE_CONTENT.headlineMain : rawWhoHeadlineMain,
    headlineAccent: isUntouchedLegacyWhoHeadline ? WHO_WE_ARE_CONTENT.headlineAccent : rawWhoHeadlineAccent,
    description:
      isUntouchedLegacyWhoHeadline || isLegacyWhoDesc
        ? WHO_WE_ARE_CONTENT.description
        : rawWhoDescription,
    baseline: LEGACY_WHO_BASELINES_SET.has(rawWhoBaseline)
      ? WHO_WE_ARE_CONTENT.baseline
      : rawWhoBaseline,
    cards:
      isUntouchedLegacyWhoHeadline || isLegacyWhoCards || whoCards.length === 0
        ? WHO_WE_ARE_CONTENT.cards
        : whoCards,
    pathways:
      !isUntouchedLegacyWhoHeadline && !isLegacyWhoPathways && whoPathways.length > 0
        ? whoPathways
        : WHO_WE_ARE_CONTENT.pathways,
  };

  const LEGACY_INDUSTRY_DESCS_SET = new Set([
    'Different industries need different creative and technology responses. We shape the solution around the customers, workflows and priorities that matter.',
    'Every industry has different customers, workflows and growth challenges. We combine relevant creative thinking with practical digital and AI solutions suited to each business.',
  ]);
  const isLegacyIndustryDescription =
    typeof rawIndustries.description === 'string' &&
    LEGACY_INDUSTRY_DESCS_SET.has(rawIndustries.description.trim());
  const defaultCrawlerIndustryById = new Map(INDUSTRIES_CONTENT.items.map((item) => [item.id, item]));

  const industryItems =
    Array.isArray(rawIndustries.items) && rawIndustries.items.length > 0
      ? rawIndustries.items
          .filter(isPlainObject)
          .map((item, idx) => {
            const fallbackItem = INDUSTRIES_CONTENT.items[idx];
            const id = asNonEmptyString(item.id, fallbackItem?.id || `industry-${idx + 1}`);
            const defById = defaultCrawlerIndustryById.get(id);
            const rawTitle = asNonEmptyString(item.title, fallbackItem?.title || '');
            return {
              id,
              num: asNonEmptyString(item.num, fallbackItem?.num || String(idx + 1).padStart(2, '0')),
              title:
                isLegacyIndustryDescription && defById && id === 'retail' && rawTitle === 'Retail & Commerce'
                  ? defById.title
                  : rawTitle,
              description:
                isLegacyIndustryDescription && defById
                  ? defById.description
                  : asNonEmptyString(item.description, fallbackItem?.description || ''),
              image: sanitizePublicUrl(item.image) || fallbackItem?.image || '',
              imageAlt: asNonEmptyString(item.imageAlt, fallbackItem?.imageAlt || ''),
            };
          })
          .filter((item) => item.title && item.description)
      : INDUSTRIES_CONTENT.items;

  const rawIndustriesMain = asNonEmptyString(rawIndustries.headlineMain, INDUSTRIES_CONTENT.headlineMain);
  const rawIndustriesAccent = asNonEmptyString(rawIndustries.headlineAccent, INDUSTRIES_CONTENT.headlineAccent);
  const rawIndustriesEyebrow = asNonEmptyString(rawIndustries.eyebrow, INDUSTRIES_CONTENT.eyebrow);
  const isLegacyIndustriesCopy =
    rawIndustriesMain === 'Different industries.' && rawIndustriesAccent === 'A smarter tomorrow.';

  const industries = {
    ...INDUSTRIES_CONTENT,
    num: asNonEmptyString(rawIndustries.num, INDUSTRIES_CONTENT.num),
    eyebrow:
      rawIndustriesEyebrow === 'INDUSTRIES' ? INDUSTRIES_CONTENT.eyebrow : rawIndustriesEyebrow,
    headlineMain: isLegacyIndustriesCopy ? INDUSTRIES_CONTENT.headlineMain : rawIndustriesMain,
    headlineAccent: isLegacyIndustriesCopy ? INDUSTRIES_CONTENT.headlineAccent : rawIndustriesAccent,
    description:
      isLegacyIndustriesCopy || isLegacyIndustryDescription
        ? INDUSTRIES_CONTENT.description
        : asNonEmptyString(rawIndustries.description, INDUSTRIES_CONTENT.description),
    items: industryItems.length > 0 ? industryItems : INDUSTRIES_CONTENT.items,
  };

  const LEGACY_V11_EXPERTISE_TITLES = [
    'Brand Strategy & Creative',
    'Content & Campaigns',
    'Websites & Digital Commerce',
    'Custom Applications',
    'Workflow Automation',
    'Compliance Systems',
  ];
  const LEGACY_V12_EXPERTISE_TITLES = [
    'Brand Strategy & Creative',
    'Digital Marketing',
    'Content & Media Production',
    'AI Applications & Engineering',
    'Business Process Automation',
    'Websites & Digital Experiences',
  ];
  const LEGACY_V10_EXPERTISE_DESCS = new Set([
    'Brand positioning, visual identity and campaign systems designed to improve recognition, consistency and commercial relevance.',
    'Targeted social content, paid campaigns and conversion journeys focused on meaningful enquiries and measurable business outcomes.',
    'Commercial reels, product photography, campaign assets and sound design created for today’s digital platforms.',
    'Custom AI-powered applications, internal tools and dashboards designed around your business needs and existing workflows.',
    'Automated reporting, data entry, file handling and operational workflows that reduce repetitive work and improve visibility.',
    'Fast, mobile-first corporate websites and digital experiences designed to present your business clearly and generate enquiries.',
  ]);
  const rawCapabilities =
    Array.isArray(rawExpertise.capabilities) && rawExpertise.capabilities.length > 0
      ? rawExpertise.capabilities
          .filter(isPlainObject)
          .map((cap, idx) => {
            const fallbackCap = EXPERTISE_CONTENT.capabilities[idx];
            return {
              num: asNonEmptyString(cap.num, fallbackCap?.num || String(idx + 1).padStart(2, '0')),
              title: asNonEmptyString(cap.title, fallbackCap?.title || ''),
              description: asNonEmptyString(cap.description, fallbackCap?.description || ''),
              iconName: fallbackCap?.iconName || 'cpu',
            };
          })
          .filter((cap) => cap.title && cap.description)
      : EXPERTISE_CONTENT.capabilities;
  const isUntouchedV11Caps =
    (rawCapabilities.length === LEGACY_V11_EXPERTISE_TITLES.length &&
      rawCapabilities.every((cap, idx) => cap.title === LEGACY_V11_EXPERTISE_TITLES[idx])) ||
    (rawCapabilities.length === LEGACY_V12_EXPERTISE_TITLES.length &&
      rawCapabilities.every((cap, idx) => cap.title === LEGACY_V12_EXPERTISE_TITLES[idx])) ||
    (rawCapabilities.length === EXPERTISE_CONTENT.capabilities.length &&
      rawCapabilities.every((cap) => LEGACY_V10_EXPERTISE_DESCS.has(cap.description)));
  const capabilities = isUntouchedV11Caps ? EXPERTISE_CONTENT.capabilities : rawCapabilities;

  const rawExpertiseLines = asStringArray(rawExpertise.headlineLines, EXPERTISE_CONTENT.headlineLines);
  const upgradedExpertiseLines =
    rawExpertiseLines.join(' ').trim() === 'Good ideas need great execution.'
      ? EXPERTISE_CONTENT.headlineLines
      : rawExpertiseLines;

  const expertise = {
    ...EXPERTISE_CONTENT,
    num: asNonEmptyString(rawExpertise.num, EXPERTISE_CONTENT.num),
    eyebrow: asNonEmptyString(rawExpertise.eyebrow, EXPERTISE_CONTENT.eyebrow),
    headlineLines: upgradedExpertiseLines,
    capabilities: capabilities.length > 0 ? capabilities : EXPERTISE_CONTENT.capabilities,
  };

  const defaultCategoryById = new Map(WORK_CATEGORIES.map((c) => [c.id, c]));
  const parsedWorkCategories =
    Array.isArray(raw.workCategories) && raw.workCategories.length > 0
      ? raw.workCategories
          .filter(isPlainObject)
          .filter((cat) => {
            const catId = asNonEmptyString(cat.id, '');
            return catId !== 'corporate-solutions' && catId !== 'featured-work';
          })
          .map((cat, idx) => {
            const id = asNonEmptyString(cat.id, `category-${idx + 1}`);
            const defCat = defaultCategoryById.get(id);
            const shortLabel =
              typeof cat.shortLabel === 'string' && cat.shortLabel.trim()
                ? cat.shortLabel.trim()
                : defCat?.shortLabel;
            return {
              id,
              label: asNonEmptyString(cat.label, defCat?.label || ''),
              ...(shortLabel ? { shortLabel } : {}),
            };
          })
          .filter((cat) => cat.label)
      : WORK_CATEGORIES;

  const hasCorporateUpgrade =
    Array.isArray(raw.workCategories) &&
    raw.workCategories.some(
      (cat) => isPlainObject(cat) && asNonEmptyString(cat.id, '') === 'corporate-solutions'
    );
  const parsedIds = new Set(parsedWorkCategories.map((c) => c.id));
  const missingCanonical = WORK_CATEGORIES.some((c) => !parsedIds.has(c.id));
  const workCategories =
    hasCorporateUpgrade || missingCanonical || parsedWorkCategories.length === 0
      ? WORK_CATEGORIES.map((defCat) => {
          const match = parsedWorkCategories.find((c) => c.id === defCat.id);
          return match || defCat;
        })
      : parsedWorkCategories;

  const hasCanonicalKld =
    Array.isArray(raw.caseStudies) &&
    raw.caseStudies.some(
      (cs) => isPlainObject(cs) && typeof cs.id === 'string' && cs.id.trim() === 'kld-corporate-identity'
    );

  const rawCaseStudies =
    Array.isArray(raw.caseStudies) && raw.caseStudies.length > 0
      ? raw.caseStudies
          .filter(isPlainObject)
          .map((cs, idx): (CaseStudy & { _wasAlias?: boolean }) | null => {
            const incomingId = typeof cs.id === 'string' ? cs.id.trim() : '';
            if (incomingId === 'project-1795967750811' && hasCanonicalKld) {
              return null;
            }
            const mappedReplacementId = REMOVED_FICTIONAL_AI_CASE_REPLACEMENTS[incomingId];
            if (mappedReplacementId) {
              const replacement = CASE_STUDIES.find((item) => item.id === mappedReplacementId);
              if (replacement) return replacement;
            }
            if (REMOVED_PLACEHOLDER_CASE_IDS.has(incomingId)) {
              return null;
            }

            const aliasedId = CRAWLER_SUPABASE_ALIASES[incomingId];
            const resolvedId = aliasedId || asNonEmptyString(cs.id, CASE_STUDIES[idx]?.id || `case-${idx + 1}`);
            const matchedFallback =
              CASE_STUDIES.find((item) => item.id === resolvedId) || CASE_STUDIES[idx];
            const rawThumbnails = Array.isArray(cs.thumbnails)
              ? cs.thumbnails.map((u) => sanitizePublicUrl(u)).filter(Boolean)
              : matchedFallback?.thumbnails || [];
            const resolvedProjectType: 'client' | 'capability' = aliasedId
              ? 'client'
              : cs.projectType === 'capability' || cs.projectType === 'client'
              ? cs.projectType
              : matchedFallback?.projectType || 'client';
            const rawStatusStr =
              aliasedId
                ? 'CLIENT PROJECT'
                : typeof cs.statusLabel === 'string' && cs.statusLabel.trim().length > 0
                ? cs.statusLabel.trim()
                : matchedFallback?.statusLabel;

            const LEGACY_NON_VIDEO_IDS = new Set([
              'nelson-trading-launch',
              'enterprise-workflow-automation',
              'connected-intelligence-dashboard',
            ]);
            const rawVid = sanitizePublicUrl(cs.videoUrl);
            const isAccidentalPlaceholderVideo =
              LEGACY_NON_VIDEO_IDS.has(resolvedId) && rawVid === '/assets/nira-loop.mp4';
            const resolvedVideoUrl = isAccidentalPlaceholderVideo
              ? undefined
              : rawVid || matchedFallback?.videoUrl;
            const resolvedHasVideo = Boolean(
              !isAccidentalPlaceholderVideo &&
                (typeof cs.hasVideo === 'boolean' ? cs.hasVideo : matchedFallback?.hasVideo) &&
                resolvedVideoUrl
            );
            const LEGACY_MALLORA_CASE_TITLES = new Set([
              'Mallora Wellness',
              'Mallora Wellness — Packaging & E-Commerce Foundation',
              'Mallora Wellness — E-commerce Setup & Visual Launch',
            ]);
            const LEGACY_RASA_CASE_TITLES = new Set([
              'Rasa Dunia',
              'Rasa Dunia Signature Packaging',
              'Rasa Dunia Premium Food Packaging',
              'Rasa Dunia — Premium Food Packaging Collection',
            ]);
            const LEGACY_KANTHA_CASE_TITLES = new Set([
              'Kantha Inflow Services — Corporate Profile & Digital Presence',
            ]);
            const LEGACY_KLD_CASE_TITLES = new Set([
              'KLD Construction & Sewerage — Corporate Profile & Identity System',
              'KLD Construction & Sewerage — Corporate Identity',
              'KLD Construction & Sewerage Company — Corporate Identity System',
            ]);
            const LEGACY_BERJAYA_PROFILE_TITLES = new Set([
              'Berjaya Sewerage — Corporate Profile & Market Credibility',
              'Berjaya Sewerage Services — Company Profile & Digital Presence',
            ]);

            const rawTitle = asNonEmptyString(cs.title, matchedFallback?.title || '');
            const rawSubtitle = asNonEmptyString(cs.subtitle, matchedFallback?.subtitle || '');
            let resolvedTitle = rawTitle;
            let resolvedSubtitle = rawSubtitle;

            if (resolvedId === 'mallora-wellness-packaging' && matchedFallback && LEGACY_MALLORA_CASE_TITLES.has(rawTitle)) {
              resolvedTitle = matchedFallback.title;
            } else if (resolvedId === 'rasa-dunia-packaging' && matchedFallback && LEGACY_RASA_CASE_TITLES.has(rawTitle)) {
              resolvedTitle = matchedFallback.title;
            } else if (resolvedId === 'project-1796299705860' && matchedFallback && LEGACY_BERJAYA_PROFILE_TITLES.has(rawTitle)) {
              resolvedTitle = matchedFallback.title;
            } else if (resolvedId === 'kantha-inflow-corporate-presence' && matchedFallback && LEGACY_KANTHA_CASE_TITLES.has(rawTitle)) {
              resolvedTitle = matchedFallback.title;
            } else if (resolvedId === 'kld-corporate-identity' && matchedFallback && LEGACY_KLD_CASE_TITLES.has(rawTitle)) {
              resolvedTitle = matchedFallback.title;
            } else if (
              resolvedId === 'project-1795967787917' &&
              matchedFallback &&
              rawTitle === 'Business Document & Voucher Portal'
            ) {
              resolvedTitle = matchedFallback.title;
            } else if (
              resolvedId === 'business-document-operations-system' &&
              matchedFallback &&
              (rawTitle === 'Business Document & Operations System' ||
                rawTitle === 'Business Documents & Operations System')
            ) {
              resolvedTitle = matchedFallback.title;
            }

            if (resolvedId === 'mallora-wellness-packaging' && matchedFallback) {
              if (
                LEGACY_MALLORA_CASE_TITLES.has(rawTitle) ||
                rawSubtitle ===
                  'Packaging direction, e-commerce storefront setup and launch visuals for an emerging wellness brand.'
              ) {
                resolvedSubtitle = matchedFallback.subtitle;
              }
            } else if (resolvedId === 'rasa-dunia-packaging' && matchedFallback) {
              if (
                LEGACY_RASA_CASE_TITLES.has(rawTitle) ||
                rawSubtitle ===
                  'A coordinated premium packaging direction for nuts, dates and Grade A ikan bilis.'
              ) {
                resolvedSubtitle = matchedFallback.subtitle;
              }
            } else if (resolvedId === 'project-1796299705860' && matchedFallback) {
              if (
                LEGACY_BERJAYA_PROFILE_TITLES.has(rawTitle) ||
                rawSubtitle ===
                  'A market-facing company profile translating operational experience, leadership and technical capability into a credible business asset.'
              ) {
                resolvedSubtitle = matchedFallback.subtitle;
              }
            } else if (resolvedId === 'kantha-inflow-corporate-presence' && matchedFallback && LEGACY_KANTHA_CASE_TITLES.has(rawTitle)) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (resolvedId === 'kld-corporate-identity' && matchedFallback && LEGACY_KLD_CASE_TITLES.has(rawTitle)) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (
              resolvedId === 'biho-festive-campaign' &&
              matchedFallback &&
              rawSubtitle ===
                'Ongoing social and festive campaigns rooted in BIHO’s Malaysian food heritage and halal-certified range.'
            ) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (
              resolvedId === 'mykaapie-filter-coffee' &&
              matchedFallback &&
              rawSubtitle ===
                'Launch content bringing South Indian filter-coffee culture to a modern Malaysian audience.'
            ) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (
              resolvedId === TCW_MALL_PROJECT_ID &&
              matchedFallback &&
              rawSubtitle ===
                'Multi-brand campaign videos and promotional posters supporting Dimes, Vico, Beanies and Oatside across retail channels.'
            ) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (
              resolvedId === 'work-completion-inspection-system' &&
              matchedFallback &&
              rawSubtitle ===
                'Custom web and field system for Berjaya Sewerage Services Sdn. Bhd. enabling technicians to submit completed work photos, job remarks, supervisor verification and digital inspection records.'
            ) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (
              resolvedId === 'business-document-operations-system' &&
              matchedFallback &&
              (rawTitle === 'Business Document & Operations System' ||
                rawTitle === 'Business Documents & Operations System' ||
                rawSubtitle ===
                  'Integrated quotations, job records, purchase orders, vendor tracking and approval workflows built to keep daily operations structured and traceable.')
            ) {
              resolvedSubtitle = matchedFallback.subtitle;
            } else if (
              resolvedId === 'smart-contact-capture-directory' &&
              matchedFallback &&
              (rawSubtitle ===
                'Structured contact capture from business cards and direct WhatsApp workflow integration.' ||
                rawSubtitle ===
                  'Structured business card and contact intake system that organises supplier, client and partner details with one-tap WhatsApp follow-up.')
            ) {
              resolvedSubtitle = matchedFallback.subtitle;
            }

            let resolvedExecution = asNonEmptyString(cs.execution, matchedFallback?.execution || '');
            if (resolvedId === 'project-1796299705860' && matchedFallback) {
              if (
                resolvedExecution.includes(';') ||
                /editorial design\.|milestone timeline\./i.test(resolvedExecution)
              ) {
                resolvedExecution = matchedFallback.execution;
              }
            } else if (resolvedId === 'kantha-inflow-corporate-presence' && matchedFallback) {
              if (
                resolvedExecution.includes(';') ||
                resolvedExecution.startsWith('Company-profile structure and content direction')
              ) {
                resolvedExecution = matchedFallback.execution;
              }
            } else if (resolvedId === 'kld-corporate-identity' && matchedFallback) {
              if (
                resolvedExecution ===
                'Company profile, business-card design and coordinated corporate assets for client-facing communication.'
              ) {
                resolvedExecution = matchedFallback.execution;
              }
            } else if (resolvedId === 'mallora-wellness-packaging' && matchedFallback) {
              if (
                resolvedExecution ===
                'Initial packaging design, e-commerce setup, product presentation, and coordinated launch-ready visual assets.'
              ) {
                resolvedExecution = matchedFallback.execution;
              }
            }

            const rawCategoryId = asNonEmptyString(
              cs.categoryId,
              matchedFallback?.categoryId || 'brand-campaigns'
            );
            const normalizedCategoryId =
              rawCategoryId === 'featured-work' || rawCategoryId === 'corporate-solutions'
                ? matchedFallback?.categoryId || 'brand-campaigns'
                : rawCategoryId;
            const normalizedCategoryLabel =
              rawCategoryId === 'featured-work' || rawCategoryId === 'corporate-solutions'
                ? matchedFallback?.categoryLabel || 'Selected Work'
                : asNonEmptyString(
                    cs.categoryLabel,
                    matchedFallback?.categoryLabel || 'Selected Work'
                  );

            const sanitizedGallery: GalleryMediaItem[] | undefined = Array.isArray(cs.gallery)
              ? cs.gallery
                  .filter(isPlainObject)
                  .map((g, gIdx): GalleryMediaItem | null => {
                    const gUrl = sanitizePublicUrl(g.url || g.src);
                    if (!gUrl) return null;
                    const gType =
                      typeof g.type === 'string' && VALID_CRAWLER_MEDIA_KINDS.has(g.type as GalleryMediaKind)
                        ? (g.type as GalleryMediaKind)
                        : matchedFallback?.gallery?.[gIdx]?.type || 'image';
                    const rawCaption = typeof g.caption === 'string' ? g.caption.trim() : '';
                    const bihoCapFallback =
                      resolvedId === 'biho-festive-campaign' && /^New\s+9:16\s+Asset/i.test(rawCaption)
                        ? matchedFallback?.gallery?.[gIdx]?.caption
                        : undefined;
                    const cleanedMalloraCaption =
                      resolvedId === 'mallora-wellness-packaging' &&
                      /actual client assets to follow|representative packaging and e-commerce mockup/i.test(rawCaption)
                        ? 'Packaging and e-commerce launch direction'
                        : undefined;
                    const rawAlt = typeof g.alt === 'string' ? g.alt.trim() : '';
                    const cleanedMalloraAlt =
                      resolvedId === 'mallora-wellness-packaging' &&
                      /actual client assets to follow|representative packaging and e-commerce mockup/i.test(rawAlt)
                        ? 'Mallora Wellness packaging and e-commerce launch direction'
                        : rawAlt;
                    return {
                      id: asNonEmptyString(g.id, `media-${gIdx}`),
                      url: gUrl,
                      type: gType,
                      ...(typeof g.title === 'string' && g.title.trim() ? { title: g.title.trim() } : {}),
                      ...(cleanedMalloraAlt ? { alt: cleanedMalloraAlt } : {}),
                      ...(bihoCapFallback || cleanedMalloraCaption || rawCaption
                        ? { caption: bihoCapFallback || cleanedMalloraCaption || rawCaption }
                        : {}),
                      ...(typeof g.aspectRatio === 'string' ? { aspectRatio: g.aspectRatio as GalleryMediaItem['aspectRatio'] } : {}),
                      ...(typeof g.fit === 'string' ? { fit: g.fit as GalleryMediaItem['fit'] } : {}),
                      ...(typeof g.focalPoint === 'string' ? { focalPoint: g.focalPoint as GalleryMediaItem['focalPoint'] } : {}),
                      ...(sanitizePublicUrl(g.poster) ? { poster: sanitizePublicUrl(g.poster) } : {}),
                      ...(sanitizePublicUrl(g.thumbnail) ? { thumbnail: sanitizePublicUrl(g.thumbnail) } : {}),
                      ...(typeof g.featured === 'boolean' ? { featured: g.featured } : {}),
                      published: g.published !== false,
                      approvedForPublic: g.approvedForPublic !== false,
                      sortOrder: typeof g.sortOrder === 'number' ? g.sortOrder : gIdx,
                    };
                  })
                  .filter((item): item is GalleryMediaItem => item !== null)
              : matchedFallback?.gallery;

            const rawFacts = isPlainObject(cs.projectFacts)
              ? ({
                  ...(typeof cs.projectFacts.client === 'string' ? { client: cs.projectFacts.client } : {}),
                  ...(typeof cs.projectFacts.sector === 'string' ? { sector: cs.projectFacts.sector } : {}),
                  ...(typeof cs.projectFacts.scope === 'string' ? { scope: cs.projectFacts.scope } : {}),
                  ...(typeof cs.projectFacts.status === 'string' ? { status: cs.projectFacts.status } : {}),
                  ...(typeof cs.projectFacts.region === 'string' ? { region: cs.projectFacts.region } : {}),
                  ...(typeof cs.projectFacts.year === 'string' ? { year: cs.projectFacts.year } : {}),
                } as ProjectFacts)
              : matchedFallback?.projectFacts;

            const safeCover =
              resolvedId === TCW_MALL_PROJECT_ID
                ? sanitizePublicUrl(cs.coverImage) || ''
                : sanitizePublicUrl(cs.coverImage) || matchedFallback?.coverImage || '';
            const safePoster =
              resolvedId === TCW_MALL_PROJECT_ID
                ? sanitizePublicUrl(cs.posterUrl) || ''
                : sanitizePublicUrl(cs.posterUrl) || matchedFallback?.posterUrl;

            return {
              id: resolvedId,
              categoryId: normalizedCategoryId,
              categoryLabel: normalizedCategoryLabel,
              sector: asNonEmptyString(cs.sector, matchedFallback?.sector || ''),
              projectType: resolvedProjectType,
              statusLabel: resolvePublicStatusLabel({
                statusLabel: rawStatusStr,
                projectType: resolvedProjectType,
              }),
              featured:
                typeof cs.featured === 'boolean' ? cs.featured : matchedFallback?.featured,
              featuredRank:
                typeof cs.featuredRank === 'number'
                  ? cs.featuredRank
                  : matchedFallback?.featuredRank,
              projectFacts: rawFacts,
              deliverables: asStringArray(cs.deliverables, matchedFallback?.deliverables || []),
              proofPoints: asStringArray(cs.proofPoints, matchedFallback?.proofPoints || []),
              index: asNonEmptyString(cs.index, matchedFallback?.index || String(idx + 1).padStart(2, '0')),
              total: asNonEmptyString(cs.total, matchedFallback?.total || ''),
              title: resolvedTitle,
              subtitle: resolvedSubtitle,
              coverImage: safeCover,
              posterUrl: safePoster,
              videoUrl: resolvedHasVideo ? resolvedVideoUrl : undefined,
              hasVideo: resolvedHasVideo,
              thumbnails: rawThumbnails,
              ...(sanitizedGallery ? { gallery: sanitizedGallery } : {}),
              challenge: asNonEmptyString(cs.challenge, matchedFallback?.challenge || ''),
              approach: asNonEmptyString(cs.approach, matchedFallback?.approach || ''),
              execution: resolvedExecution,
              outcome: asNonEmptyString(cs.outcome, matchedFallback?.outcome || ''),
              tags: asStringArray(cs.tags, matchedFallback?.tags || []),
              _wasAlias: Boolean(aliasedId),
            };
          })
          .filter((cs): cs is NonNullable<typeof cs> => cs !== null && Boolean(cs.title))
      : CASE_STUDIES;

  const caseIndexById = new Map<string, number>();
  const caseStudies: CaseStudy[] = [];
  for (const item of rawCaseStudies) {
    const { _wasAlias, ...cleanCs } = item as CaseStudy & { _wasAlias?: boolean };
    const existingIdx = caseIndexById.get(cleanCs.id);
    if (existingIdx !== undefined) {
      if (_wasAlias && cleanCs.coverImage?.includes('supabase.co')) {
        caseStudies[existingIdx] = {
          ...caseStudies[existingIdx],
          coverImage: cleanCs.coverImage,
          posterUrl: cleanCs.posterUrl || cleanCs.coverImage,
          thumbnails: cleanCs.thumbnails?.length ? cleanCs.thumbnails : caseStudies[existingIdx].thumbnails,
          gallery: cleanCs.gallery?.length ? cleanCs.gallery : caseStudies[existingIdx].gallery,
          projectType: 'client',
          statusLabel: 'CLIENT PROJECT',
        };
      }
      continue;
    }
    caseIndexById.set(cleanCs.id, caseStudies.length);
    caseStudies.push(cleanCs);
  }

  if (!caseStudies.some((cs) => cs.id === TCW_MALL_PROJECT_ID)) {
    const tcwFallback = CASE_STUDIES.find((cs) => cs.id === TCW_MALL_PROJECT_ID);
    if (tcwFallback) {
      const bssIdx = caseStudies.findIndex((cs) => cs.id === 'work-completion-inspection-system');
      if (bssIdx >= 0) {
        caseStudies.splice(bssIdx + 1, 0, tcwFallback);
      } else {
        caseStudies.unshift(tcwFallback);
      }
    }
  }

  if (
    caseStudies.some(
      (cs) =>
        cs.id === 'work-completion-inspection-system' ||
        cs.id === 'business-document-operations-system'
    ) &&
    !caseStudies.some((cs) => cs.id === 'smart-contact-capture-directory')
  ) {
    const contactDirFallback = CASE_STUDIES.find((cs) => cs.id === 'smart-contact-capture-directory');
    if (contactDirFallback) caseStudies.push(contactDirFallback);
  }

  const contactDetails =
    Array.isArray(rawContact.details) && rawContact.details.length > 0
      ? rawContact.details
          .filter(isPlainObject)
          .map((detail, idx) => {
            const fallbackDetail = CONTACT_CONTENT.details[idx];
            const rawDetailValue = asNonEmptyString(detail.value, fallbackDetail?.value || '');
            const safeHref = sanitizePublicUrl(detail.href, { allowMailtoTel: true });
            const isLegacyVal = rawDetailValue.toLowerCase() === 'sgsaimarketing@gmail.com';
            const isLegacyHref = safeHref.toLowerCase() === 'mailto:sgsaimarketing@gmail.com';
            const rawSubtext = typeof detail.subtext === 'string' ? detail.subtext.trim() : fallbackDetail?.subtext;
            const upgradedSubtext =
              rawSubtext === 'AI Business Solutions Consultant · Executive Director' ||
              rawSubtext === 'Founder · AI Business Solutions Consultant'
                ? CONTACT_CONTENT.details[0]?.subtext
                : rawSubtext;
            return {
              label: asNonEmptyString(detail.label, fallbackDetail?.label || ''),
              value: isLegacyVal ? SITE_CONFIG.email : rawDetailValue,
              subtext: upgradedSubtext,
              href: (isLegacyHref ? `mailto:${SITE_CONFIG.email}` : safeHref) || undefined,
              type: fallbackDetail?.type || 'text',
            };
          })
          .filter((detail) => detail.label && detail.value)
      : CONTACT_CONTENT.details;

  const rawBrandAudit = isPlainObject(rawContact.brandAudit) ? rawContact.brandAudit : {};
  const isLegacyBrandAudit =
    rawBrandAudit.eyebrow === 'COMPLIMENTARY STRATEGIC REVIEW' ||
    rawBrandAudit.headline === 'See what may be holding your brand back.' ||
    rawBrandAudit.ctaLabel === 'Request My 2-Page Audit';

  const rawContactHeadline = asNonEmptyString(rawContact.headline, CONTACT_CONTENT.headline);
  const rawContactIntro = asNonEmptyString(rawContact.intro, CONTACT_CONTENT.intro);
  const rawCardTitle = asNonEmptyString(rawContact.cardTitle, CONTACT_CONTENT.cardTitle);
  const rawCardIntro = asNonEmptyString(rawContact.cardIntro, CONTACT_CONTENT.cardIntro);
  const rawFooterTagline = asNonEmptyString(rawContact.footerTagline, CONTACT_CONTENT.footerTagline);
  const rawFooterPrivacy = asNonEmptyString(rawContact.footerPrivacy, CONTACT_CONTENT.footerPrivacy);

  const LEGACY_CONTACT_INTROS_SET = new Set([
    'Begin a conversation around brand strategy, websites, or practical NIRAE AI business systems and compliance tools across Malaysia and Singapore.',
    'Share your priority—whether it is brand positioning, websites and content, or practical NIRAE AI systems—and our team will respond directly.',
    'Tell us what you want to improve—brand visibility, content, enquiries or repetitive work. We aim to respond within one business day.',
  ]);
  const LEGACY_CARD_TITLES_SET = new Set(['Request a consultation', 'Choose how we can help']);
  const LEGACY_CARD_INTROS_SET = new Set([
    'Share your objectives below, or connect directly via WhatsApp or email.',
    'Send your brief below, or connect with TK directly via WhatsApp or email.',
    'Share your brief below, or contact TK directly by WhatsApp or email. Your enquiry will be reviewed, and we aim to respond within one business day.',
  ]);
  const LEGACY_FOOTER_TAGLINES_SET = new Set([
    'Strategy-led. Human-led. AI-powered. Operated by SGS AI Marketing (SSM Reg. No. SA0658351-U) alongside business technology brand NIRAE AI.',
    'We build the brand customers see—and the systems their teams use.',
    'Creative intelligence, commercial production, and custom AI engineering—built to move Malaysia and Singapore businesses forward.',
  ]);

  const rawBrandAuditDesc = asNonEmptyString(
    rawBrandAudit.description,
    DEFAULT_BRAND_AUDIT_CONTENT.description
  );
  const rawBrandAuditCta = asNonEmptyString(
    rawBrandAudit.ctaLabel,
    DEFAULT_BRAND_AUDIT_CONTENT.ctaLabel
  );

  // Deliberately omit recipientEmail from public pre-rendered output
  const contact = {
    num: asNonEmptyString(rawContact.num, CONTACT_CONTENT.num),
    eyebrow: asNonEmptyString(rawContact.eyebrow, CONTACT_CONTENT.eyebrow),
    headline: rawContactHeadline === "Let's build what's next." ? CONTACT_CONTENT.headline : rawContactHeadline,
    intro: LEGACY_CONTACT_INTROS_SET.has(rawContactIntro)
      ? CONTACT_CONTENT.intro
      : rawContactIntro,
    details: contactDetails.length > 0 ? contactDetails : CONTACT_CONTENT.details,
    cardTitle: LEGACY_CARD_TITLES_SET.has(rawCardTitle) ? CONTACT_CONTENT.cardTitle : rawCardTitle,
    cardIntro: LEGACY_CARD_INTROS_SET.has(rawCardIntro)
      ? CONTACT_CONTENT.cardIntro
      : rawCardIntro,
    footerTagline: LEGACY_FOOTER_TAGLINES_SET.has(rawFooterTagline)
      ? CONTACT_CONTENT.footerTagline
      : rawFooterTagline,
    footerPrivacy:
      rawFooterPrivacy === 'Information shared here is used strictly to respond to your enquiry.' ||
      rawFooterPrivacy === 'Details you share by email or phone are used only to respond to your enquiry.'
        ? CONTACT_CONTENT.footerPrivacy
        : rawFooterPrivacy,
    brandAudit: isLegacyBrandAudit
      ? { ...DEFAULT_BRAND_AUDIT_CONTENT }
      : {
          eyebrow: asNonEmptyString(rawBrandAudit.eyebrow, DEFAULT_BRAND_AUDIT_CONTENT.eyebrow),
          headline: asNonEmptyString(rawBrandAudit.headline, DEFAULT_BRAND_AUDIT_CONTENT.headline),
          description:
            rawBrandAuditDesc ===
              'Request a complimentary two-page Brand & Digital Presence Audit. We will review how your business currently appears, identify priority gaps and outline practical next steps.' ||
            rawBrandAuditDesc ===
              'Request a complimentary two-page Brand & Digital Presence Audit highlighting priority gaps and practical next steps.'
              ? DEFAULT_BRAND_AUDIT_CONTENT.description
              : rawBrandAuditDesc,
          deliverables:
            Array.isArray(rawBrandAudit.deliverables) && rawBrandAudit.deliverables.length > 0
              ? rawBrandAudit.deliverables
                  .filter(isPlainObject)
                  .slice(0, 3)
                  .map((item, idx) => ({
                    num: asNonEmptyString(item.num, String(idx + 1).padStart(2, '0')),
                    title: asNonEmptyString(item.title, ''),
                    description: asNonEmptyString(item.description, ''),
                  }))
                  .filter((item) => item.title && item.description)
              : DEFAULT_BRAND_AUDIT_CONTENT.deliverables,
          ctaLabel:
            rawBrandAuditCta === 'Request My Complimentary Audit'
              ? DEFAULT_BRAND_AUDIT_CONTENT.ctaLabel
              : rawBrandAuditCta,
          qualificationNote: asNonEmptyString(
            rawBrandAudit.qualificationNote,
            DEFAULT_BRAND_AUDIT_CONTENT.qualificationNote
          ),
        },
  };

  const sanitizeVerificationToken = (val: unknown): string => {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    return /^[a-zA-Z0-9_-]{8,128}$/.test(trimmed) ? trimmed : '';
  };

  const sanitizeHttpsProfileUrl = (
    val: unknown,
    platform: OfficialSocialPlatform,
    fallback = ''
  ): string => {
    if (typeof val === 'string' && val.trim().length > 0) {
      return sanitizeOfficialSocialUrl(val, platform);
    }
    return sanitizeOfficialSocialUrl(fallback, platform);
  };

  const rawSeoTitle = asNonEmptyString(rawSeo.title, SEO_SETTINGS.title);
  const rawSeoDescription = asNonEmptyString(rawSeo.description, SEO_SETTINGS.description);

  const seo = {
    title: LEGACY_SEO_TITLES.has(rawSeoTitle) ? SEO_SETTINGS.title : rawSeoTitle,
    description: LEGACY_SEO_DESCRIPTIONS.has(rawSeoDescription)
      ? SEO_SETTINGS.description
      : rawSeoDescription,
    ogImage: sanitizePublicUrl(rawSeo.ogImage) || SEO_SETTINGS.ogImage,
    legalName: sanitizeLegalEntityName(
      rawSeo.legalName,
      SEO_SETTINGS.legalName || 'SGS AI Marketing'
    ),
    googleSiteVerification:
      sanitizeVerificationToken(rawSeo.googleSiteVerification) ||
      sanitizeVerificationToken(readEnvVar('VITE_GOOGLE_SITE_VERIFICATION')),
    bingSiteVerification: sanitizeVerificationToken(rawSeo.bingSiteVerification),
  };

  const social = {
    linkedin: sanitizeHttpsProfileUrl(rawSocial.linkedin, 'linkedin', SOCIAL_PROFILES.linkedin),
    facebook: sanitizeHttpsProfileUrl(rawSocial.facebook, 'facebook', SOCIAL_PROFILES.facebook),
    tiktok: sanitizeHttpsProfileUrl(rawSocial.tiktok, 'tiktok', SOCIAL_PROFILES.tiktok),
    instagram: sanitizeHttpsProfileUrl(rawSocial.instagram, 'instagram'),
    youtube: sanitizeHttpsProfileUrl(rawSocial.youtube, 'youtube'),
  };

  const indexNowKey = sanitizeVerificationToken(rawAnalytics.indexNowKey);

  return {
    config,
    navLinks: navLinks.length > 0 ? navLinks : NAV_LINKS,
    hero,
    whoWeAre,
    industries,
    expertise,
    workCategories: workCategories.length > 0 ? workCategories : WORK_CATEGORIES,
    caseStudies: caseStudies.length > 0 ? caseStudies : CASE_STUDIES,
    contact,
    seo,
    social,
    analytics: {
      ...ANALYTICS_CONFIG,
      indexNowKey,
    },
  };
}

function buildWhatsAppUrl(phoneRaw: string): string {
  const digits = phoneRaw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits}`;
}

function toAbsolutePublicUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/')) return `${CANONICAL_ORIGIN}${url}`;
  return url;
}

/**
 * Generates visible, semantic HTML representing all public sections of SGS AI Group
 * for non-JS crawlers (ChatGPT-User, OAI-SearchBot, Googlebot) and instant SSR-style paint.
 */
export function renderCrawlerSemanticHtml(data: SiteData): string {
  const safeHeroLines = data.hero.headlineLines.map(escapeHtml).join(' ');
  const heroPoster = sanitizePublicUrl(data.hero.backgroundImage || data.config.heroImage);
  const heroVideo = sanitizePublicUrl(data.hero.showreelVideo) || sanitizePublicUrl(data.hero.backgroundVideo);
  const logoWhite = sanitizePublicUrl(data.config.logoWhite);
  const whatsappUrl = buildWhatsAppUrl(data.config.phoneTK);
  const emailHref = data.config.email ? sanitizePublicUrl(`mailto:${data.config.email}`, { allowMailtoTel: true }) : '';

  const navHtml = data.navLinks
    .map((item) => {
      const href = sanitizePublicUrl(item.href, { allowHash: true }) || '#top';
      return `<a href="${escapeHtml(href)}" class="text-sm font-medium text-white/85 hover:text-white transition-colors">${escapeHtml(item.label)}</a>`;
    })
    .join('\n          ');

  const whoCardsHtml = data.whoWeAre.cards
    .map((card) => {
      const imgUrl = sanitizePublicUrl(card.image);
      return `<article class="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            ${imgUrl ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(card.imageAlt || card.title)}" width="600" height="750" class="w-full h-56 object-cover" loading="lazy" />` : ''}
            <div class="p-6">
              <h3 class="text-xl font-bold text-slate-900 mb-2">${escapeHtml(card.title)}</h3>
              <p class="text-slate-600 text-sm leading-relaxed">${escapeHtml(card.subtitle)}</p>
            </div>
          </article>`;
    })
    .join('\n          ');

  const whoPathwaysHtml = (data.whoWeAre.pathways || [])
    .map(
      (pathway) => `<article class="rounded-xl border border-slate-200 bg-white p-6">
            <p class="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">${escapeHtml(pathway.title)}</p>
            <p class="text-xs font-semibold text-slate-900 mt-1">${escapeHtml(pathway.audience)}</p>
            <p class="text-sm text-slate-600 mt-2 leading-relaxed">${escapeHtml(pathway.summary)}</p>
          </article>`
    )
    .join('\n          ');

  const industriesHtml = data.industries.items
    .map((item) => {
      const imgUrl = sanitizePublicUrl(item.image);
      return `<article class="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            ${imgUrl ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.imageAlt || item.title)}" width="480" height="300" class="w-full h-48 object-cover" loading="lazy" />` : ''}
            <div class="p-6">
              <h3 class="text-lg font-bold text-slate-900 mb-2">${escapeHtml(item.title)}</h3>
              <p class="text-slate-600 text-sm leading-relaxed">${escapeHtml(item.description)}</p>
            </div>
          </article>`;
    })
    .join('\n          ');

  const capabilitiesHtml = data.expertise.capabilities
    .map(
      (cap) => `<article class="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h3 class="text-lg font-bold text-white mb-2">${escapeHtml(cap.title)}</h3>
            <p class="text-slate-300 text-sm leading-relaxed">${escapeHtml(cap.description)}</p>
          </article>`
    )
    .join('\n          ');

  const categoriesHtml = data.workCategories
    .map(
      (cat) =>
        `<span class="inline-block rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800">${escapeHtml(cat.label)}</span>`
    )
    .join('\n          ');

  const caseStudiesHtml = data.caseStudies
    .map((cs) => {
      const coverUrl = sanitizePublicUrl(getResolvedCardCoverUrl(cs));
      const safeVideoUrl = cs.hasVideo ? sanitizePublicUrl(cs.videoUrl) : '';
      const usesDeliverableDossier = ['company-assets', 'websites-commerce'].includes(cs.categoryId);
      const statusText = resolvePublicStatusLabel(cs);
      const tagsHtml = cs.tags
        .map(
          (tag) =>
            `<span class="inline-block rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">${escapeHtml(tag)}</span>`
        )
        .join(' ');
      return `<article id="case-${escapeHtml(cs.id)}" class="rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-sm">
            <div class="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 mb-2">
              <span>${escapeHtml(cs.categoryLabel)}</span>
              ${cs.sector ? `<span>·</span><span>${escapeHtml(cs.sector)}</span>` : ''}
              <span>·</span><span class="${cs.projectType === 'client' ? 'text-blue-700' : 'text-amber-700'}">${escapeHtml(statusText)}</span>
            </div>
            <h3 class="text-2xl font-bold text-slate-900 mb-2">${escapeHtml(cs.title)}</h3>
            <p class="text-slate-600 mb-5 leading-relaxed">${escapeHtml(cs.subtitle)}</p>
            ${coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(cs.title)} — ${escapeHtml(cs.categoryLabel)} (${escapeHtml(cs.sector)}) by ${escapeHtml(data.config.marketingBrandName)}" width="540" height="960" class="w-full max-h-96 object-cover rounded-xl mb-5" loading="lazy" />` : ''}
            <dl class="grid md:grid-cols-2 gap-4 text-sm">
              <div><dt class="font-semibold text-slate-900">${usesDeliverableDossier ? 'Overview / Challenge' : 'Challenge'}</dt><dd class="text-slate-600 mt-1">${escapeHtml(cs.challenge)}</dd></div>
              <div><dt class="font-semibold text-slate-900">${usesDeliverableDossier ? 'Our Direction' : 'Approach'}</dt><dd class="text-slate-600 mt-1">${escapeHtml(cs.approach)}</dd></div>
              <div><dt class="font-semibold text-slate-900">${usesDeliverableDossier ? 'Delivered' : 'Execution'}</dt>${
                cs.execution.includes('\n')
                  ? `<dd class="text-slate-600 mt-1"><ul class="list-disc pl-4 space-y-1">${cs.execution
                      .split(/\r?\n/)
                      .map((line) => line.replace(/^[-•]\s*/, '').replace(/\.\s*$/, '').trim())
                      .filter(Boolean)
                      .map((line) => `<li>${escapeHtml(line)}</li>`)
                      .join('')}</ul></dd>`
                  : `<dd class="text-slate-600 mt-1">${escapeHtml(cs.execution)}</dd>`
              }</div>
              <div><dt class="font-semibold text-slate-900">${usesDeliverableDossier ? 'Business Value' : 'Outcome'}</dt><dd class="text-slate-600 mt-1">${escapeHtml(cs.outcome)}</dd></div>
            </dl>
            ${tagsHtml ? `<div class="mt-4 flex flex-wrap gap-2">${tagsHtml}</div>` : ''}
            ${safeVideoUrl ? `<p class="mt-4 text-xs text-slate-500">Showreel video: <a href="${escapeHtml(safeVideoUrl)}" class="text-blue-600 underline">${escapeHtml(toAbsolutePublicUrl(safeVideoUrl))}</a></p>` : ''}
          </article>`;
    })
    .join('\n          ');

  const contactDetailsHtml = data.contact.details
    .map((detail) => {
      const href = sanitizePublicUrl(detail.href, { allowMailtoTel: true });
      const valueHtml = href
        ? `<a href="${escapeHtml(href)}" class="text-base font-semibold text-white underline decoration-white/30 hover:decoration-white">${escapeHtml(detail.value)}</a>`
        : `<span class="text-base font-semibold text-white">${escapeHtml(detail.value)}</span>`;
      return `<div class="rounded-xl border border-white/10 bg-white/5 p-4">
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">${escapeHtml(detail.label)}</p>
              <div class="mt-1">${valueHtml}</div>
              ${detail.subtext ? `<p class="text-xs text-slate-300 mt-1">${escapeHtml(detail.subtext)}</p>` : ''}
            </div>`;
    })
    .join('\n          ');

  const auditDeliverablesHtml = (data.contact.brandAudit?.deliverables || [])
    .slice(0, 3)
    .map(
      (item) => `<li class="rounded-lg border border-white/10 bg-white/5 p-4">
                <p class="text-xs font-semibold text-sky-400">${escapeHtml(item.num)}</p>
                <p class="mt-1 text-sm font-semibold text-white">${escapeHtml(item.title)}</p>
                <p class="mt-1 text-xs leading-relaxed text-slate-400">${escapeHtml(item.description)}</p>
              </li>`
    )
    .join('\n              ');

  const primaryCtaHref = sanitizePublicUrl(data.hero.primaryCta.href, { allowHash: true }) || '#our-work';
  const secondaryCtaHref = sanitizePublicUrl(data.hero.secondaryCta.href, { allowHash: true }) || '#showreel';

  return `<div data-sgs-prerender="true" class="min-h-screen bg-[#0F1218] text-white">
      <header class="sticky top-0 z-40 border-b border-white/10 bg-[#0F1218]/95 backdrop-blur">
        <div class="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <a href="${CANONICAL_ORIGIN}/" class="flex items-center gap-3">
            ${logoWhite ? `<img src="${escapeHtml(logoWhite)}" alt="${escapeHtml(data.config.brandName)}" width="196" height="52" class="h-8 w-auto" />` : ''}
            <span class="font-bold tracking-tight text-white">${escapeHtml(data.config.brandName)}</span>
          </a>
          <nav aria-label="Primary Navigation" class="hidden md:flex items-center gap-6">
          ${navHtml}
          </nav>
          <a href="#contact" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">Let's Talk</a>
        </div>
      </header>

      <main>
        <section id="hero" class="relative overflow-hidden bg-[#0F1218] px-6 py-20 md:py-28">
          <div class="mx-auto max-w-7xl grid lg:grid-cols-12 gap-10 items-center">
            <div class="lg:col-span-7">
              <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400 mb-4">${escapeHtml(data.hero.eyebrow)}</p>
              <h1 class="text-4xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.06] mb-6">${safeHeroLines}</h1>
              <p class="text-lg text-slate-300 max-w-2xl mb-8 leading-relaxed">${escapeHtml(data.hero.supportParagraph)}</p>
              <div class="flex flex-wrap gap-4 mb-8">
                <a href="${escapeHtml(primaryCtaHref)}" class="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white">${escapeHtml(data.hero.primaryCta.label)}</a>
                <a href="${escapeHtml(secondaryCtaHref)}" class="rounded-lg border border-white/25 px-6 py-3 text-sm font-semibold text-white">${escapeHtml(data.hero.secondaryCta.label)}</a>
              </div>
              <div class="text-xs tracking-wider text-slate-300">
                <strong class="text-white">${escapeHtml(data.hero.niraBadge.title)}</strong> — ${escapeHtml(data.hero.niraBadge.subtitle)} · STRATEGY-LED. HUMAN-LED. AI-POWERED.
              </div>
            </div>
            <div class="lg:col-span-5">
              ${heroPoster ? `<img src="${escapeHtml(heroPoster)}" alt="${escapeHtml(data.config.brandName)} — ${escapeHtml(data.config.positioning)}" width="1920" height="1080" class="w-full rounded-2xl border border-white/10 object-cover" />` : ''}
              ${heroVideo ? `<p class="mt-2 text-xs text-slate-400">Featured showreel: <a href="${escapeHtml(heroVideo)}" class="underline">${escapeHtml(toAbsolutePublicUrl(heroVideo))}</a></p>` : ''}
            </div>
          </div>
        </section>

        <section id="about" class="bg-slate-50 text-slate-900 px-6 py-20">
          <div class="mx-auto max-w-7xl">
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600 mb-3">${escapeHtml(data.whoWeAre.eyebrow)}</p>
            <h2 class="text-3xl md:text-5xl font-extrabold tracking-tight mb-4">${escapeHtml(data.whoWeAre.headlineMain)} <span class="text-blue-600">${escapeHtml(data.whoWeAre.headlineAccent)}</span></h2>
            <p class="text-lg text-slate-600 max-w-3xl mb-10 leading-relaxed">${escapeHtml(data.whoWeAre.description)}</p>
            ${data.whoWeAre.baseline?.trim() ? `<p class="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 mb-10">${escapeHtml(data.whoWeAre.baseline)}</p>` : ''}
            <div class="grid md:grid-cols-3 gap-6">
          ${whoCardsHtml}
            </div>
            ${whoPathwaysHtml ? `<div class="mt-10 pt-8 border-t border-slate-200"><h3 class="text-xl font-bold text-slate-900 mb-4">Support matched to your next stage.</h3><div class="grid md:grid-cols-3 gap-6">${whoPathwaysHtml}</div></div>` : ''}
          </div>
        </section>

        <section id="industries" class="bg-white text-slate-900 px-6 py-20 border-t border-slate-200">
          <div class="mx-auto max-w-7xl">
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600 mb-3">${escapeHtml(data.industries.eyebrow)}</p>
            <h2 class="text-3xl md:text-5xl font-extrabold tracking-tight ${data.industries.description?.trim() ? 'mb-4' : 'mb-10'}">${escapeHtml(data.industries.headlineMain)} <span class="text-blue-600">${escapeHtml(data.industries.headlineAccent)}</span></h2>
            ${data.industries.description?.trim() ? `<p class="text-lg text-slate-600 max-w-3xl mb-10 leading-relaxed">${escapeHtml(data.industries.description)}</p>` : ''}
            <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          ${industriesHtml}
            </div>
          </div>
        </section>

        <section id="expertise" class="bg-[#0F1218] text-white px-6 py-20">
          <div class="mx-auto max-w-7xl">
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400 mb-3">${escapeHtml(data.expertise.eyebrow)}</p>
            <h2 class="text-3xl md:text-5xl font-extrabold tracking-tight mb-10">${escapeHtml(data.expertise.headlineLines.join(' '))}</h2>
            <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          ${capabilitiesHtml}
            </div>
          </div>
        </section>

        <section id="nirae-ai" class="bg-[#070A11] text-white px-6 py-20 border-t border-white/10">
          <div class="mx-auto max-w-7xl">
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400 mb-3">NIRAE AI · TECHNOLOGY BY ${escapeHtml(data.config.brandName.trim().toUpperCase())}</p>
            <h2 class="text-3xl md:text-5xl font-extrabold tracking-tight mb-4">Intelligence that brings business into focus.</h2>
            <p class="text-lg text-slate-300 max-w-3xl mb-3 leading-relaxed">Practical systems that help teams organise operational information and act with greater clarity.</p>
            <p class="text-sm text-slate-400 max-w-3xl mb-3 leading-relaxed">Designed around Malaysian operational and compliance workflows.</p>
            <p class="text-sm font-semibold text-white/90 mb-8">Observe. Organise. Act.</p>
            <div class="flex flex-wrap gap-3 mb-10">
              <a href="#our-work" class="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white">Explore NIRAE Systems</a>
              <a href="#contact" class="rounded-lg border border-white/25 px-5 py-2.5 text-sm font-semibold text-white">Request Compliance Early Access</a>
            </div>
            <div class="grid md:grid-cols-3 gap-6">
              <article class="rounded-xl border border-white/10 bg-white/5 p-6">
                <p class="text-xs font-semibold uppercase tracking-wider text-blue-400">DEPLOYED SYSTEM</p>
                <h3 class="text-lg font-bold text-white mt-2">Work Completion &amp; Inspection</h3>
                <p class="text-sm text-slate-300 mt-2 leading-relaxed">Photo-verified reporting and structured inspection records for field teams.</p>
              </article>
              <article class="rounded-xl border border-white/10 bg-white/5 p-6">
                <p class="text-xs font-semibold uppercase tracking-wider text-blue-400">CUSTOM BUSINESS TOOLS</p>
                <h3 class="text-lg font-bold text-white mt-2">Documents &amp; Operations</h3>
                <p class="text-sm text-slate-300 mt-2 leading-relaxed">Quotations, job documents, purchase controls and budget tools.</p>
              </article>
              <article class="rounded-xl border border-sky-400/30 bg-[#0B1424] p-6">
                <p class="text-xs font-semibold uppercase tracking-wider text-sky-400">IN DEVELOPMENT · EARLY ACCESS</p>
                <h3 class="text-lg font-bold text-white mt-2">NIRAE Compliance</h3>
                <p class="text-sm text-slate-300 mt-2 leading-relaxed">Organise obligations, evidence, reviews and follow-up actions.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="our-work" class="bg-slate-50 text-slate-900 px-6 py-20">
          <div class="mx-auto max-w-7xl">
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600 mb-3">SELECTED WORK</p>
            <h2 class="text-3xl md:text-5xl font-extrabold tracking-tight mb-6">Work built around real business needs.</h2>
            <div class="flex flex-wrap gap-2 mb-10">
          ${categoriesHtml}
            </div>
            <div class="grid gap-8">
          ${caseStudiesHtml}
            </div>
          </div>
        </section>

        <section id="contact" class="bg-[#0F1218] text-white px-6 py-20">
          <div class="mx-auto max-w-7xl space-y-10">
            <div class="rounded-2xl border border-sky-400/20 bg-[#101318] p-8">
              <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400 mb-2">${escapeHtml(data.contact.brandAudit?.eyebrow || DEFAULT_BRAND_AUDIT_CONTENT.eyebrow)}</p>
              <h3 class="text-2xl md:text-3xl font-extrabold text-white mb-2">${escapeHtml(COMPLIMENTARY_AUDIT_PUBLIC_NAME)}</h3>
              <p class="text-base font-semibold text-white/95 mb-2">${escapeHtml(data.contact.brandAudit?.headline || DEFAULT_BRAND_AUDIT_CONTENT.headline)}</p>
              <p class="text-slate-300 text-sm leading-relaxed max-w-3xl mb-3">${escapeHtml(data.contact.brandAudit?.description || DEFAULT_BRAND_AUDIT_CONTENT.description)}</p>
              ${auditDeliverablesHtml ? `<ul class="grid gap-3 md:grid-cols-3 my-5">${auditDeliverablesHtml}</ul>` : ''}
              <p class="text-xs text-slate-400">${escapeHtml(data.contact.brandAudit?.qualificationNote || DEFAULT_BRAND_AUDIT_CONTENT.qualificationNote)}</p>
            </div>
            <div class="grid lg:grid-cols-12 gap-10">
              <div class="lg:col-span-6">
                <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400 mb-3">${escapeHtml(data.contact.eyebrow)}</p>
                <h2 class="text-3xl md:text-5xl font-extrabold tracking-tight mb-4">${escapeHtml(data.contact.headline)}</h2>
                <p class="text-slate-300 mb-8 leading-relaxed">${escapeHtml(data.contact.intro)}</p>
                <div class="grid sm:grid-cols-2 gap-4">
          ${contactDetailsHtml}
                </div>
              </div>
              <div class="lg:col-span-6 rounded-2xl border border-white/10 bg-white/5 p-8">
                <h3 class="text-2xl font-bold text-white mb-3">${escapeHtml(data.contact.cardTitle)}</h3>
                <p class="text-slate-300 text-sm leading-relaxed mb-6">${escapeHtml(data.contact.cardIntro)}</p>
                <div class="flex flex-wrap gap-3">
                  ${whatsappUrl ? `<a href="${escapeHtml(whatsappUrl)}" class="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">Chat on WhatsApp (${escapeHtml(data.config.phoneTK)})</a>` : ''}
                  ${emailHref ? `<a href="${escapeHtml(emailHref)}" class="rounded-lg border border-white/25 px-5 py-2.5 text-sm font-semibold text-white">Email ${escapeHtml(data.config.email)}</a>` : ''}
                </div>
                ${data.contact.footerPrivacy?.trim() ? `<p class="text-xs text-slate-400 mt-4">${escapeHtml(data.contact.footerPrivacy)}</p>` : ''}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer class="border-t border-white/10 bg-[#0B0E14] text-slate-300 px-6 py-10">
        <div class="mx-auto max-w-7xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p class="font-bold text-white">${escapeHtml(data.config.brandName)} is the public umbrella brand of ${escapeHtml(data.config.marketingBrandName)}. NIRAE AI is the technology and product-development brand.</p>
          </div>
          <div class="text-xs text-slate-400">
            <p>${escapeHtml(data.config.regions)}</p>
            <p class="mt-1">WhatsApp / TK: ${escapeHtml(data.config.phoneTK)}${data.config.phoneAppointments ? ` · Appointments: ${escapeHtml(data.config.phoneAppointments)}` : ''}</p>
            <p class="mt-1">${escapeHtml(data.config.copyright && data.config.copyright.includes('SA0658351-U') ? data.config.copyright : `${data.config.copyright || '© 2026 SGS AI Marketing. All rights reserved.'} · SSM Registration No. SA0658351-U`)} · <a href="/privacy" class="underline hover:text-white">Privacy Notice</a></p>
          </div>
        </div>
      </footer>
    </div>`;
}

/**
 * Builds validated Schema.org JSON-LD structured data covering Organization, WebSite,
 * Service capabilities, verified VideoObject reels, and ImageObject visuals.
 */
export function buildStructuredDataGraph(data: SiteData): Record<string, unknown> {
  const seoTitle = asNonEmptyString(data.seo?.title, SEO_PAGE_TITLE);
  const seoDescription = asNonEmptyString(data.seo?.description, SEO_META_DESCRIPTION);
  const ogImageUrl = toAbsolutePublicUrl(
    sanitizePublicUrl(data.seo?.ogImage) || DEFAULT_OG_IMAGE
  );
  const logoUrl = toAbsolutePublicUrl(
    sanitizePublicUrl(data.config.logoDark) || '/assets/sgs-logo.png'
  );
  const sameAsEntries: Array<[OfficialSocialPlatform, string | undefined]> = [
    ['linkedin', data.social?.linkedin],
    ['facebook', data.social?.facebook],
    ['tiktok', data.social?.tiktok],
    ['instagram', data.social?.instagram],
    ['youtube', data.social?.youtube],
  ];
  const sameAs = sameAsEntries
    .map(([platform, url]) => sanitizeOfficialSocialUrl(url, platform))
    .filter((url) => url.startsWith('https://'));

  const registeredOperatorName = sanitizeLegalEntityName(
    data.seo?.legalName || data.config.marketingBrandName,
    'SGS AI Marketing'
  );
  const publicUmbrellaName = sanitizeLegalEntityName(data.config.brandName, 'SGS AI Group');
  const serviceAreaCountries = [
    { '@type': 'Country', name: 'Malaysia' },
    { '@type': 'Country', name: 'Singapore' },
  ];

  const organizationNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': `${CANONICAL_ORIGIN}/#organization`,
    name: registeredOperatorName,
    legalName: registeredOperatorName,
    alternateName: publicUmbrellaName,
    identifier: {
      '@type': 'PropertyValue',
      propertyID: 'SSM Registration No.',
      value: SSM_REGISTRATION_NUMBER,
    },
    url: `${CANONICAL_ORIGIN}/`,
    logo: {
      '@type': 'ImageObject',
      '@id': `${CANONICAL_ORIGIN}/#logo`,
      url: logoUrl,
      contentUrl: logoUrl,
      width: 1920,
      height: 509,
      caption: `${publicUmbrellaName} · ${registeredOperatorName} Official Logo`,
    },
    image: ogImageUrl,
    slogan: LEGACY_PHILOSOPHY_SLOGANS.has(data.config.philosophy)
      ? 'A New Way of Seeing Business'
      : data.config.philosophy || 'A New Way of Seeing Business',
    description: seoDescription,
    email: data.config.email || 'marketing@sgsaigroup.com',
    telephone: data.config.phoneTK || '+60 11-3944 0907',
    areaServed: serviceAreaCountries,
    brand: { '@id': `${CANONICAL_ORIGIN}/#nirae-ai` },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: '+60-11-3944-0907',
        contactType: 'sales',
        email: data.config.email || 'marketing@sgsaigroup.com',
        areaServed: ['MY', 'SG'],
      },
      {
        '@type': 'ContactPoint',
        telephone: '+60-17-270-8575',
        contactType: 'appointments',
        areaServed: ['MY', 'SG'],
      },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: `${registeredOperatorName} Capabilities`,
      itemListElement: [
        ...data.expertise.capabilities.map((cap, idx) => ({
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            '@id': `${CANONICAL_ORIGIN}/#service-${cap.num || idx + 1}`,
            name: cap.title,
            serviceType: cap.title,
            description: cap.description,
            provider: { '@id': `${CANONICAL_ORIGIN}/#organization` },
            areaServed: serviceAreaCountries,
          },
        })),
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            '@id': `${CANONICAL_ORIGIN}/#service-brand-audit`,
            name: COMPLIMENTARY_AUDIT_PUBLIC_NAME,
            serviceType: 'Brand and Digital Presence Audit',
            description:
              'A complimentary strategic review available to selected businesses after an initial assessment.',
            provider: { '@id': `${CANONICAL_ORIGIN}/#organization` },
            areaServed: serviceAreaCountries,
          },
        },
      ],
    },
  };

  if (sameAs.length > 0) {
    organizationNode.sameAs = sameAs;
  }

  const niraeBrandNode: Record<string, unknown> = {
    '@type': 'Brand',
    '@id': `${CANONICAL_ORIGIN}/#nirae-ai`,
    name: 'NIRAE AI',
    alternateName: 'NIRAE',
    slogan: 'Observe. Organise. Act.',
    url: `${CANONICAL_ORIGIN}/#nirae-ai`,
    description:
      'NIRAE AI is the technology and product-development brand of SGS AI Group, focused on practical business systems for field operations, documents, automation and compliance.',
  };

  const niraeComplianceNode: Record<string, unknown> = {
    '@type': 'SoftwareApplication',
    '@id': `${CANONICAL_ORIGIN}/#nirae-compliance`,
    name: 'NIRAE Compliance',
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Compliance Management',
    operatingSystem: 'Web',
    description:
      'An in-development compliance workspace for organising obligations, evidence, reviews and follow-up actions.',
    brand: { '@id': `${CANONICAL_ORIGIN}/#nirae-ai` },
    creator: { '@id': `${CANONICAL_ORIGIN}/#organization` },
    url: `${CANONICAL_ORIGIN}/#nirae-ai`,
    additionalProperty: [
      {
        '@type': 'PropertyValue',
        name: 'Development Status',
        value: 'In Development · Early Access',
      },
    ],
  };

  const websiteNode: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': `${CANONICAL_ORIGIN}/#website`,
    url: `${CANONICAL_ORIGIN}/`,
    name: registeredOperatorName,
    alternateName: publicUmbrellaName,
    description: seoDescription,
    headline: seoTitle,
    inLanguage: 'en-MY',
    publisher: { '@id': `${CANONICAL_ORIGIN}/#organization` },
  };

  const imageNodes: Record<string, unknown>[] = [];
  const seenImages = new Set<string>();
  const heroVisual = toAbsolutePublicUrl(
    sanitizePublicUrl(data.hero.backgroundImage || data.config.heroImage)
  );
  if (heroVisual) {
    seenImages.add(heroVisual);
    imageNodes.push({
      '@type': 'ImageObject',
      '@id': `${CANONICAL_ORIGIN}/#hero-visual`,
      url: heroVisual,
      contentUrl: heroVisual,
      name: `NIRAE AI visual for ${registeredOperatorName}`,
      caption:
        'NIRAE AI visual representing SGS AI Group brand strategy, creative production and practical business technology.',
    });
  }

  for (const cs of data.caseStudies) {
    if (!hasPublishedCoverMedia(cs)) continue;
    const resolvedCover = getResolvedCardCoverUrl(cs);
    const imgAbs = toAbsolutePublicUrl(sanitizePublicUrl(resolvedCover));
    if (!imgAbs || seenImages.has(imgAbs)) continue;
    seenImages.add(imgAbs);
    imageNodes.push({
      '@type': 'ImageObject',
      '@id': `${CANONICAL_ORIGIN}/#image-${cs.id}`,
      url: imgAbs,
      contentUrl: imgAbs,
      name: cs.title,
      caption: `${cs.title} — ${cs.categoryLabel} (${cs.sector}) by ${registeredOperatorName}`,
    });
  }

  const videoNodes: Record<string, unknown>[] = [];
  const seenVideos = new Set<string>();
  const primaryShowreel = toAbsolutePublicUrl(
    sanitizePublicUrl(data.hero.showreelVideo) || sanitizePublicUrl(data.hero.backgroundVideo)
  );
  if (primaryShowreel) {
    seenVideos.add(primaryShowreel);
    videoNodes.push({
      '@type': 'VideoObject',
      '@id': `${CANONICAL_ORIGIN}/#showreel-video`,
      name: `${data.config.brandName} · ${data.config.marketingBrandName} Showreel`,
      description:
        'Agency showreel showcasing commercial AI video production, brand strategy, and digital solutions in Malaysia and Singapore.',
      thumbnailUrl: heroVisual || ogImageUrl,
      contentUrl: primaryShowreel,
      uploadDate: '2026-11-26T00:00:00+08:00',
      publisher: { '@id': `${CANONICAL_ORIGIN}/#organization` },
    });
  }

  for (const cs of data.caseStudies) {
    if (!cs.hasVideo) continue;
    const hasGalleryEntries = Array.isArray(cs.gallery) && cs.gallery.length > 0;
    const publicVideo = hasGalleryEntries
      ? cs.gallery!.find((item) => item.type === 'video' && isGalleryItemPublic(item))
      : undefined;
    if (hasGalleryEntries && !publicVideo && !cs.videoUrl) continue;
    const vidAbs = toAbsolutePublicUrl(
      sanitizePublicUrl((publicVideo?.url || cs.videoUrl) ?? '')
    );
    if (!vidAbs || seenVideos.has(vidAbs)) continue;
    seenVideos.add(vidAbs);
    const thumbAbs =
      toAbsolutePublicUrl(
        sanitizePublicUrl(publicVideo?.poster || getResolvedCardCoverUrl(cs))
      ) || ogImageUrl;
    videoNodes.push({
      '@type': 'VideoObject',
      '@id': `${CANONICAL_ORIGIN}/#video-${cs.id}`,
      name: `${cs.title} — ${cs.categoryLabel}`,
      description: cs.subtitle,
      thumbnailUrl: thumbAbs,
      contentUrl: vidAbs,
      uploadDate: '2026-11-26T00:00:00+08:00',
      publisher: { '@id': `${CANONICAL_ORIGIN}/#organization` },
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationNode,
      niraeBrandNode,
      niraeComplianceNode,
      websiteNode,
      ...imageNodes,
      ...videoNodes,
    ],
  };
}

export function serializeJsonLd(payload: Record<string, unknown>): string {
  return JSON.stringify(payload, null, 2).replace(/</g, '\\u003c');
}

/**
 * Injects pre-rendered semantic HTML into the Vite `index.html` `#root` mount point
 * while synchronizing SEO metadata, webmaster verification tags, and Schema.org JSON-LD.
 */
export function injectPrerenderedRootHtml(templateHtml: string, data: SiteData): string {
  const semanticHtml = renderCrawlerSemanticHtml(data);
  const titleText = escapeHtml(asNonEmptyString(data.seo?.title, SEO_PAGE_TITLE));
  const descriptionText = escapeHtml(asNonEmptyString(data.seo?.description, SEO_META_DESCRIPTION));
  const ogImageText = escapeHtml(
    toAbsolutePublicUrl(sanitizePublicUrl(data.seo?.ogImage) || DEFAULT_OG_IMAGE)
  );
  const jsonLdScript = `<script type="application/ld+json">\n${serializeJsonLd(
    buildStructuredDataGraph(data)
  )}\n</script>`;

  let output = templateHtml;

  output = output.replace(/<html(\s+[^>]*)lang=["']en["']/i, '<html$1lang="en-MY"');
  output = output.replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleText}</title>`);
  output = output.replace(
    /<meta\s+name=["']description["'][\s\S]*?\/?>/i,
    `<meta name="description" content="${descriptionText}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:title["'][\s\S]*?\/?>/i,
    `<meta property="og:title" content="${titleText}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:description["'][\s\S]*?\/?>/i,
    `<meta property="og:description" content="${descriptionText}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:image["'][\s\S]*?\/?>/i,
    `<meta property="og:image" content="${ogImageText}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:image:alt["'][\s\S]*?\/?>/i,
    `<meta property="og:image:alt" content="${escapeHtml(DEFAULT_OG_IMAGE_ALT)}" />`
  );
  output = output.replace(
    /<meta\s+name=["']twitter:title["'][\s\S]*?\/?>/i,
    `<meta name="twitter:title" content="${titleText}" />`
  );
  output = output.replace(
    /<meta\s+name=["']twitter:description["'][\s\S]*?\/?>/i,
    `<meta name="twitter:description" content="${descriptionText}" />`
  );
  output = output.replace(
    /<meta\s+name=["']twitter:image["'][\s\S]*?\/?>/i,
    `<meta name="twitter:image" content="${ogImageText}" />`
  );
  output = output.replace(
    /<meta\s+name=["']twitter:image:alt["'][\s\S]*?\/?>/i,
    `<meta name="twitter:image:alt" content="${escapeHtml(DEFAULT_OG_IMAGE_ALT)}" />`
  );

  const jsonLdPattern = /<script\s+type=["']application\/ld\+json["'][\s\S]*?<\/script>/i;
  if (jsonLdPattern.test(output)) {
    output = output.replace(jsonLdPattern, jsonLdScript);
  } else {
    output = output.replace(/<\/head>/i, `  ${jsonLdScript}\n  </head>`);
  }

  const verificationTags: string[] = [];
  if (
    data.seo?.googleSiteVerification &&
    !/<meta\s+name=["']google-site-verification["']/i.test(output)
  ) {
    verificationTags.push(
      `<meta name="google-site-verification" content="${escapeHtml(data.seo.googleSiteVerification)}" />`
    );
  }
  if (
    data.seo?.bingSiteVerification &&
    !/<meta\s+name=["']msvalidate\.01["']/i.test(output)
  ) {
    verificationTags.push(
      `<meta name="msvalidate.01" content="${escapeHtml(data.seo.bingSiteVerification)}" />`
    );
  }
  if (verificationTags.length > 0) {
    output = output.replace(/<\/head>/i, `  ${verificationTags.join('\n  ')}\n  </head>`);
  }

  const rootDivPattern = /<div\s+id=["']root["']\s*>\s*<\/div>/i;
  if (rootDivPattern.test(output)) {
    output = output.replace(rootDivPattern, `<div id="root">\n${semanticHtml}\n</div>`);
  }

  return output;
}

/**
 * Semantic HTML fallback for `/privacy` so crawlers and non-JS requests
 * receive a complete, well-structured Privacy Notice document.
 */
export function renderPrivacyCrawlerHtml(data: SiteData): string {
  const brandName = escapeHtml(data.config.brandName || 'SGS AI Group');
  const marketingName = escapeHtml(data.config.marketingBrandName || 'SGS AI Marketing');
  const email = escapeHtml(data.config.email || 'marketing@sgsaigroup.com');
  const phoneTK = escapeHtml(data.config.phoneTK || '+60 11-3944 0907');

  return `<div data-sgs-prerender="privacy" class="min-h-screen bg-[#0F1218] text-white">
      <header class="sticky top-0 z-40 border-b border-white/10 bg-[#0F1218]/95">
        <div class="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <a href="${CANONICAL_ORIGIN}/" class="font-bold tracking-tight text-white">${brandName}</a>
          <a href="${CANONICAL_ORIGIN}/#contact" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Contact Us</a>
        </div>
      </header>
      <main class="mx-auto max-w-4xl px-6 py-16 space-y-8">
        <header class="space-y-3 border-b border-white/10 pb-8">
          <p class="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">PRIVACY NOTICE</p>
          <h1 class="text-3xl md:text-5xl font-extrabold tracking-tight text-white">Privacy Notice — ${marketingName}</h1>
          <p class="text-sm text-slate-300">${marketingName} (SSM Registration No. ${SSM_REGISTRATION_NUMBER}), operating under ${brandName}, Malaysia &amp; Singapore.</p>
        </header>
        <section class="space-y-2">
          <h2 class="text-xl font-bold text-white">Information We Collect</h2>
          <p class="text-slate-300 text-sm leading-relaxed">When you submit our contact enquiry form, request a Complimentary 2-Page Brand &amp; Digital Presence Audit, or contact us via WhatsApp, email, or phone, we collect your name, email address, company name, service selection, project summary, and details you voluntarily share.</p>
        </section>
        <section class="space-y-2">
          <h2 class="text-xl font-bold text-white">How We Use Information</h2>
          <p class="text-slate-300 text-sm leading-relaxed">Details submitted are used solely to review your enquiry, prepare relevant follow-up information, communicate with you regarding brand strategy, digital marketing, website, or NIRAE AI system requests, and maintain internal communication records.</p>
        </section>
        <section class="space-y-2">
          <h2 class="text-xl font-bold text-white">Analytics &amp; Measurement</h2>
          <p class="text-slate-300 text-sm leading-relaxed">Aggregate analytics measurement helps understand public page views and engagement without sending names, email addresses, or enquiry message contents into analytics payloads.</p>
        </section>
        <section class="space-y-2">
          <h2 class="text-xl font-bold text-white">Your Rights &amp; Contact</h2>
          <p class="text-slate-300 text-sm leading-relaxed">You may request access to, correction of, or deletion of personal information you submitted by emailing <a href="mailto:${email}" class="underline text-sky-400">${email}</a> or calling ${phoneTK}.</p>
        </section>
        <p class="text-xs text-slate-400 border-t border-white/10 pt-6">General privacy notice provided for website transparency and enquiry communication; obtain formal Malaysian PDPA legal advice if formal regulatory review is required.</p>
      </main>
    </div>`;
}

export function injectPrerenderedPrivacyHtml(templateHtml: string, data: SiteData): string {
  const privacyTitle = `Privacy Notice | ${escapeHtml(asNonEmptyString(data.config.marketingBrandName, 'SGS AI Marketing'))}`;
  const privacyDesc =
    'Privacy Notice for SGS AI Marketing (SA0658351-U) and SGS AI Group explaining how contact enquiry, WhatsApp, and email communications are handled.';
  const privacyUrl = `${CANONICAL_ORIGIN}/privacy`;
  const privacyHtml = renderPrivacyCrawlerHtml(data);

  let output = templateHtml;
  output = output.replace(/<html(\s+[^>]*)lang=["']en["']/i, '<html$1lang="en-MY"');
  output = output.replace(/<title>[\s\S]*?<\/title>/i, `<title>${privacyTitle}</title>`);
  output = output.replace(
    /<meta\s+name=["']description["'][\s\S]*?\/?>/i,
    `<meta name="description" content="${escapeHtml(privacyDesc)}" />`
  );
  output = output.replace(
    /<meta\s+name=["']robots["'][\s\S]*?\/?>/i,
    `<meta name="robots" content="index, follow" />`
  );
  output = output.replace(
    /<link\s+rel=["']canonical["'][\s\S]*?\/?>/i,
    `<link rel="canonical" href="${privacyUrl}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:url["'][\s\S]*?\/?>/i,
    `<meta property="og:url" content="${privacyUrl}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:title["'][\s\S]*?\/?>/i,
    `<meta property="og:title" content="${privacyTitle}" />`
  );
  output = output.replace(
    /<meta\s+property=["']og:description["'][\s\S]*?\/?>/i,
    `<meta property="og:description" content="${escapeHtml(privacyDesc)}" />`
  );
  output = output.replace(
    /<meta\s+name=["']twitter:title["'][\s\S]*?\/?>/i,
    `<meta name="twitter:title" content="${privacyTitle}" />`
  );
  output = output.replace(
    /<meta\s+name=["']twitter:description["'][\s\S]*?\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(privacyDesc)}" />`
  );

  const webPageSchema = `<script type="application/ld+json">\n${serializeJsonLd({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${privacyUrl}#webpage`,
    url: privacyUrl,
    name: 'Privacy Notice | SGS AI Marketing',
    description: privacyDesc,
    inLanguage: 'en-MY',
    isPartOf: { '@id': `${CANONICAL_ORIGIN}/#website` },
  })}\n</script>`;
  output = output.replace(
    /<script\s+type=["']application\/ld\+json["'][\s\S]*?<\/script>/i,
    webPageSchema
  );

  const rootDivPattern = /<div\s+id=["']root["']\s*>\s*<\/div>/i;
  if (rootDivPattern.test(output)) {
    output = output.replace(rootDivPattern, `<div id="root">\n${privacyHtml}\n</div>`);
  }

  return output;
}

/** Pre-renders published service, industry, insight and case-study routes. */
export function injectPrerenderedGrowthHtml(
  templateHtml: string,
  data: SiteData,
  pathname: string
): string {
  const definition = getGrowthPage(pathname);
  const slug = getCaseStudySlug(pathname);
  const project = slug ? data.caseStudies.find((item) => item.id === slug) : null;
  if (!definition && !project) return templateHtml;

  const pageTitle = project
    ? `${project.title} | SGS AI Marketing Case Study`
    : `${definition!.title} | SGS AI Marketing`;
  const pageDescription = project?.subtitle || definition!.description;
  const canonicalUrl = `${CANONICAL_ORIGIN}${pathname}`;
  const pageHeading = project?.title || definition!.title;
  const eyebrow = project
    ? `${project.categoryLabel} · ${project.statusLabel || 'SELECTED WORK'}`
    : definition!.eyebrow;

  const detailsHtml = project
    ? `<section>
        <h2>The challenge</h2><p>${escapeHtml(project.challenge)}</p>
        <h2>Our approach</h2><p>${escapeHtml(project.approach)}</p>
        <h2>What we delivered</h2><p>${escapeHtml(project.execution)}</p>
        <h2>Verified outcome</h2><p>${escapeHtml(project.outcome)}</p>
        ${(project.proofPoints || []).length > 0 ? `<h2>Project evidence</h2><ul>${project.proofPoints!.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
        ${(project.deliverables || []).length > 0 ? `<h2>Deliverables</h2><ul>${project.deliverables!.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
      </section>`
    : `<section>
        <h2>Built for the business stage you are in</h2>
        <p>${escapeHtml(definition!.intro)}</p>
        <p><strong>Best suited for:</strong> ${escapeHtml(definition!.audience)}</p>
        <h2>Capabilities</h2>
        ${definition!.capabilities.map((item) => `<article><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></article>`).join('')}
        <h2>What progress should look like</h2>
        <ul>${definition!.outcomes.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </section>`;

  const semanticHtml = `<div data-sgs-prerender="growth-page">
    <header><a href="${CANONICAL_ORIGIN}/">SGS AI Group</a></header>
    <main>
      <p>${escapeHtml(eyebrow)}</p>
      <h1>${escapeHtml(pageHeading)}</h1>
      <p>${escapeHtml(pageDescription)}</p>
      ${detailsHtml}
      <p><a href="${CANONICAL_ORIGIN}/#contact">Discuss your project with SGS AI Marketing</a></p>
    </main>
  </div>`;

  const schema = serializeJsonLd({
    '@context': 'https://schema.org',
    '@type': project ? 'CreativeWork' : definition!.type === 'insight' ? 'Article' : 'Service',
    name: pageHeading,
    description: pageDescription,
    url: canonicalUrl,
    inLanguage: 'en-MY',
    provider: { '@id': `${CANONICAL_ORIGIN}/#organization` },
  });

  let output = templateHtml;
  output = output.replace(/<html(\s+[^>]*)lang=["']en["']/i, '<html$1lang="en-MY"');
  output = output.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(pageTitle)}</title>`);
  output = output.replace(/<meta\s+name=["']description["'][\s\S]*?\/?>/i, `<meta name="description" content="${escapeHtml(pageDescription)}" />`);
  output = output.replace(/<link\s+rel=["']canonical["'][\s\S]*?\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`);
  output = output.replace(/<meta\s+property=["']og:url["'][\s\S]*?\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`);
  output = output.replace(/<meta\s+property=["']og:title["'][\s\S]*?\/?>/i, `<meta property="og:title" content="${escapeHtml(pageTitle)}" />`);
  output = output.replace(/<meta\s+property=["']og:description["'][\s\S]*?\/?>/i, `<meta property="og:description" content="${escapeHtml(pageDescription)}" />`);
  output = output.replace(/<meta\s+name=["']twitter:title["'][\s\S]*?\/?>/i, `<meta name="twitter:title" content="${escapeHtml(pageTitle)}" />`);
  output = output.replace(/<meta\s+name=["']twitter:description["'][\s\S]*?\/?>/i, `<meta name="twitter:description" content="${escapeHtml(pageDescription)}" />`);
  output = output.replace(/<script\s+type=["']application\/ld\+json["'][\s\S]*?<\/script>/i, `<script type="application/ld+json">${schema}</script>`);
  output = output.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, `<div id="root">${semanticHtml}</div>`);
  return output;
}

/**
 * Ensures private CMS routes (/admin or ?edit/?editor/?cms) emit strict noindex directives.
 */
export function applyAdminNoIndexMeta(templateHtml: string): string {
  let output = templateHtml;
  output = output.replace(/<html(\s+[^>]*)lang=["']en["']/i, '<html$1lang="en-MY"');
  output = output.replace(
    /<title>[\s\S]*?<\/title>/i,
    '<title>Private CMS Admin | SGS AI Marketing</title>'
  );
  if (/<meta\s+name=["']robots["']/i.test(output)) {
    output = output.replace(
      /<meta\s+name=["']robots["'][\s\S]*?\/?>/i,
      '<meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />'
    );
  } else {
    output = output.replace(
      /<\/head>/i,
      '  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />\n  </head>'
    );
  }
  output = output.replace(/<link\s+rel=["']canonical["'][\s\S]*?\/?>\s*/i, '');
  return output;
}

/**
 * Generates clean, live Markdown for `/llms.txt` following llmstxt.org conventions.
 */
export function renderLlmsMarkdown(data: SiteData): string {
  const lines: string[] = [];
  const headline = data.hero.headlineLines.join(' ');
  const whatsappUrl = buildWhatsAppUrl(data.config.phoneTK);

  lines.push(`# ${data.config.brandName} (${data.config.marketingBrandName})`);
  lines.push('');
  lines.push(
    `> ${data.config.philosophy || 'A New Way of Seeing Business'}. ${SEO_META_DESCRIPTION}`
  );
  lines.push('');
  lines.push(`- Official Website: ${CANONICAL_ORIGIN}/`);
  lines.push(`- Umbrella Brand: ${data.config.brandName}`);
  lines.push(`- Registered Operating Business: ${data.config.marketingBrandName} (SSM Reg. No. SA0658351-U)`);
  lines.push(`- Technology & Product-Development Brand: NIRAE AI`);
  lines.push(`- Service Regions: ${data.config.regions}`);
  lines.push(`- Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`);
  lines.push('');

  lines.push(`## ${data.hero.eyebrow}`);
  lines.push(`**${headline}**`);
  lines.push('');
  lines.push(data.hero.supportParagraph);
  lines.push('');

  lines.push(`## ${data.whoWeAre.eyebrow}`);
  lines.push(`**${data.whoWeAre.headlineMain} ${data.whoWeAre.headlineAccent}**`);
  lines.push('');
  lines.push(data.whoWeAre.description);
  lines.push('');
  for (const card of data.whoWeAre.cards) {
    lines.push(`- **${card.title}**: ${card.subtitle}`);
  }
  if (data.whoWeAre.pathways && data.whoWeAre.pathways.length > 0) {
    lines.push('');
    lines.push('### Engagement Pathways');
    for (const pathway of data.whoWeAre.pathways) {
      lines.push(`- **${pathway.title}** (${pathway.audience}): ${pathway.summary}`);
    }
  }
  lines.push('');

  lines.push(`## ${data.industries.eyebrow}`);
  if (data.industries.description?.trim()) {
    lines.push(data.industries.description);
    lines.push('');
  }
  for (const item of data.industries.items) {
    lines.push(`- **${item.title}**: ${item.description}`);
  }
  lines.push('');

  lines.push(`## ${data.expertise.eyebrow}`);
  for (const cap of data.expertise.capabilities) {
    lines.push(`- **${cap.title}**: ${cap.description}`);
  }
  lines.push('');

  lines.push(`## NIRAE AI`);
  lines.push('**Intelligence that brings business into focus.**');
  lines.push('');
  lines.push(
    'Practical systems that help teams organise operational information and act with greater clarity. Observe. Organise. Act.'
  );
  lines.push('');
  lines.push(
    '- **Work Completion & Inspection (Deployed System)**: Photo-verified reporting and structured inspection records for field teams.'
  );
  lines.push(
    '- **Documents & Operations (Custom Business Tools)**: Quotations, job documents, purchase controls and budget tools.'
  );
  lines.push(
    '- **NIRAE Compliance (In Development · Early Access)**: Organise obligations, evidence, reviews and follow-up actions.'
  );
  lines.push('');

  lines.push('## Selected Work & Case Studies');
  lines.push(
    `Categories: ${data.workCategories.map((cat) => cat.label).join(' · ')}`
  );
  lines.push('');

  for (const cs of data.caseStudies) {
    const typeLabel = ` · ${resolvePublicStatusLabel(cs)}`;
    const usesDeliverableDossier = ['company-assets', 'websites-commerce'].includes(cs.categoryId);
    lines.push(`### ${cs.title} (${cs.categoryLabel} · ${cs.sector}${typeLabel})`);
    lines.push(cs.subtitle);
    lines.push(`- **${usesDeliverableDossier ? 'Overview / Challenge' : 'Challenge'}**: ${cs.challenge}`);
    lines.push(`- **${usesDeliverableDossier ? 'Our Direction' : 'Approach'}**: ${cs.approach}`);
    lines.push(`- **${usesDeliverableDossier ? 'Delivered' : 'Execution'}**: ${cs.execution}`);
    lines.push(`- **${usesDeliverableDossier ? 'Business Value' : 'Outcome'}**: ${cs.outcome}`);
    if (cs.tags.length > 0) {
      lines.push(`- **Tags**: ${cs.tags.join(', ')}`);
    }
    const coverAbs = hasPublishedCoverMedia(cs)
      ? toAbsolutePublicUrl(sanitizePublicUrl(getResolvedCardCoverUrl(cs)))
      : '';
    if (coverAbs) {
      lines.push(`- **Visual Asset**: ${coverAbs}`);
    }
    const videoAbs = cs.hasVideo ? toAbsolutePublicUrl(sanitizePublicUrl(cs.videoUrl)) : '';
    if (videoAbs) {
      lines.push(`- **Showreel Video**: ${videoAbs}`);
    }
    lines.push('');
  }

  lines.push('## Contact & Inquiries');
  lines.push(data.contact.intro);
  lines.push('');
  lines.push(
    `- **${COMPLIMENTARY_AUDIT_PUBLIC_NAME}**: ${data.contact.brandAudit?.description || DEFAULT_BRAND_AUDIT_CONTENT.description} (${data.contact.brandAudit?.qualificationNote || DEFAULT_BRAND_AUDIT_CONTENT.qualificationNote})`
  );
  for (const detail of data.contact.details) {
    const sub = detail.subtext ? ` (${detail.subtext})` : '';
    lines.push(`- **${detail.label}**: ${detail.value}${sub}`);
  }
  if (whatsappUrl) {
    lines.push(`- **Direct WhatsApp**: ${whatsappUrl}`);
  }
  lines.push('');

  return lines.join('\n');
}

/**
 * Formats an accurate ISO date (`YYYY-MM-DD`) `<lastmod>` sitemap.xml document.
 */
export function renderSitemapXml(updatedAtIso?: string | null): string {
  let lastMod = new Date().toISOString().slice(0, 10);
  if (typeof updatedAtIso === 'string') {
    const trimmed = updatedAtIso.trim();
    if (trimmed.length > 0) {
      const parsedMs = Date.parse(trimmed);
      lastMod = !Number.isNaN(parsedMs)
        ? new Date(parsedMs).toISOString().slice(0, 10)
        : DEFAULT_SITEMAP_LASTMOD;
    }
  }

  const urlNodes = getPublishedSitemapEntries()
    .map((entry) => {
      const loc = `${CANONICAL_ORIGIN}${entry.path === '/' ? '/' : entry.path}`;
      return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastMod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>
`;
}
