import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  SiteConfig,
  HeroContent,
  ShowreelVideoItem,
  WhoWeAreContent,
  IndustriesContent,
  ExpertiseContent,
  WorkCategory,
  CaseStudy,
  ContactContent,
  SeoSettings,
  SocialProfiles,
  AnalyticsConfig,
} from '../data/siteContent.ts';
import { SiteData, generateSiteContentTs } from '../data/contentSerializer.ts';
import {
  saveToIndexedDB,
  loadFromIndexedDB,
  removeFromIndexedDB,
  saveVideoBlob,
  loadVideoBlob,
  safeSetLocalStorage,
} from '../utils/draftStorage.ts';
import { isImageAssetUrl, isVideoAssetUrl } from '../utils/responsiveMedia.ts';
import {
  hasPublishedCoverMedia,
  resolvePublicStatusLabel,
  TCW_MALL_PROJECT_ID,
} from '../utils/portfolioMedia.ts';
import { sanitizeOfficialSocialUrl } from '../utils/socialChannels.ts';
import {
  getMissingSupabaseEnvVars,
  getSupabaseClient,
  hydrateSupabaseFromRuntimeConfig,
  isSupabaseConfigured,
  SUPABASE_DRAFT_ROW_ID,
  SUPABASE_SITE_ROW_ID,
} from '../lib/supabase.ts';
import {
  createSerializedDraftQueue,
  executeSafeDraftDiscard,
  isDraftConflictRpcError,
} from '../lib/cmsPublishing.ts';
import {
  DRAFT_BASELINE_META_KEY,
  evaluateDraftPersistenceGate,
  parsePersistedDraftBaseline,
  resolveAuthorizedDraftRecovery,
  serializePersistedDraftBaseline,
  validatePersistedDraftBaseline,
  type PersistedDraftBaseline,
} from '../lib/cmsDraftRecovery.ts';

export const CODEBASE_CONTENT_VERSION = '2026-12-07-v13-portfolio-editorial';
const DRAFT_STORAGE_KEY = 'sgs_site_content_draft_v5';
const DRAFT_DIRTY_FLAG_KEY = 'sgs_site_content_dirty_v1';
const LEGACY_BASELINE_UPDATED_AT_KEY = 'sgs_site_content_baseline_at_v1';
const PUBLIC_LIVE_CACHE_KEY = 'sgs_public_live_cache_v1';

export const DEFAULT_SITE_DATA: SiteData = {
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

const DEFAULT_SITE_DATA_JSON = JSON.stringify(DEFAULT_SITE_DATA);

function isEphemeralBlobUrl(url?: string): boolean {
  return typeof url === 'string' && url.startsWith('blob:');
}

const LEGACY_NON_VIDEO_CASE_IDS = new Set([
  'nelson-trading-launch',
  'enterprise-workflow-automation',
  'connected-intelligence-dashboard',
]);

const LEGACY_HERO_EYEBROWS = new Set(['THE NEW WAY OF SEEING BUSINESS']);

const LEGACY_HERO_SUPPORT_PARAGRAPHS = new Set([
  'Blending human imagination, strategic brand craft, and AI engineering to drive meaningful growth.',
  'Combining human creativity, brand strategy and AI engineering to build stronger brands and smarter businesses.',
  'From emerging businesses to established enterprises, SGS AI Marketing delivers creative marketing, AI-powered media and intelligent business solutions across Malaysia and Singapore.',
  'SGS AI Group brings together creative strategy and practical business technology—helping Malaysian businesses strengthen their presence, reach the right customers and simplify how work gets done.',
  'We bring creative strategy and practical business technology together—helping Malaysian businesses strengthen their market presence and simplify how work gets done.',
  'We bring brand strategy, content and custom AI solutions together—helping businesses across Malaysia and Singapore build demand and reduce repetitive work.',
]);

const LEGACY_PORTFOLIO_CATEGORY_ID = 'corporate-solutions';
const NEW_PORTFOLIO_CATEGORY_IDS = new Set(['company-assets', 'websites-commerce']);
const LEGACY_MALLORA_TITLES = new Set([
  'Mallora Wellness Packaging System',
  'Mallora Wellness — Packaging & E-Commerce Foundation',
  'Mallora Wellness — E-commerce Setup & Visual Launch',
]);
const LEGACY_STOCK_WELLNESS_IMAGES = new Set([
  '/assets/work/luxury-fragrance.webp',
  '/assets/work/luxury-fragrance.jpg',
  '/assets/work/beauty-range.webp',
  '/assets/work/beauty-range.jpg',
]);

export const REMOVED_PLACEHOLDER_CASE_IDS = new Set([
  'artisanal-fmcg-packaging',
  'luxury-retail-merchandising',
  'infrastructure-digital-portal',
  'supply-chain-network-suite',
  'enterprise-workflow-automation',
  'connected-intelligence-dashboard',
]);

export const REMOVED_PLACEHOLDER_CASE_TITLES = new Set([
  'Artisanal Reserve Packaging Architecture',
  'Flagship Merchandising & POS Displays',
  'Essential Services Digital Hub & Stakeholder Platform',
  'Fleet & Distributor Communications Network',
  'Automated Multi-Channel Content & Reporting Engine',
  'Southeast Asia Cross-Border Intelligence Matrix',
]);

export const REMOVED_FICTIONAL_AI_CASE_REPLACEMENTS: Record<string, string> = {
  'supply-chain-network-suite': 'work-completion-inspection-system',
  'enterprise-workflow-automation': 'business-document-operations-system',
  'connected-intelligence-dashboard': 'project-1795967787917',
};

const LEGACY_SEO_TITLES = new Set(['SGS AI Marketing Malaysia | SGS AI Group']);
const LEGACY_SEO_DESCRIPTIONS = new Set([
  'SGS AI Marketing delivers brand strategy, AI video production, digital marketing and intelligent business solutions across Malaysia and Singapore.',
  'SGS AI Marketing helps Malaysian businesses build credible brands, websites and practical systems for field reporting, documents, workflow automation and compliance.',
]);
const LEGACY_CONTACT_SUBTEXTS = new Set([
  'AI Business Solutions Consultant · Executive Director',
  'Founder · AI Business Solutions Consultant',
]);
const LEGACY_FOOTER_TAGLINES = new Set([
  'Strategy-led. Human-led. AI-powered. Driven by NIRA™ — SGS AI Group’s commercial AI media engine.',
  "Strategy-led. Human-led. AI-powered. Driven by NIRA™ — SGS AI Group's commercial AI media engine.",
  'Strategy-led. Human-led. AI-powered. Operated by SGS AI Marketing (SSM Reg. No. SA0658351-U) alongside business technology brand NIRAE AI.',
  'We build the brand customers see—and the systems their teams use.',
  'Creative intelligence, commercial production, and custom AI engineering—built to move Malaysia and Singapore businesses forward.',
]);
const LEGACY_FOOTER_PRIVACY = new Set([
  'Information shared here is used strictly to respond to your enquiry.',
  'Details you share by email or phone are used only to respond to your enquiry.',
]);
const LEGACY_WHO_DESCRIPTIONS = new Set([
  'SGS AI Group is the public umbrella identity operated by SGS AI Marketing (SSM Registration No. SA0658351-U), a Malaysian creative and technology business. Alongside NIRAE AI, our technology and product-development brand, we pair strategic brand building with practical systems built around real operational work.',
  'SGS AI Group is the public umbrella brand operated by SGS AI Marketing, a Malaysian creative and technology business. Alongside NIRAE AI, our technology and product-development brand, we pair strategic brand building with practical systems built around real operational work.',
]);
const LEGACY_WHO_BASELINES = new Set([
  'CREATE · CONNECT · ENGINEER',
  'STRATEGY-LED · HUMAN-LED · AI-POWERED',
  'STRATEGY-LED. HUMAN-LED. AI-POWERED.',
  '— STRATEGY-LED. HUMAN-LED. AI-POWERED.',
]);
const LEGACY_WHO_CARD_SUBTITLES = new Set([
  'Brand strategy, visual identity, packaging and campaign direction crafted for lasting market trust.',
  'Websites, digital commerce and focused search visibility shaped to turn attention into enquiries.',
  'Custom applications, workflow automation and compliance systems under NIRAE AI—using AI selectively where it improves clarity and control.',
  'Brand strategy, visual identity and campaigns built for stronger recognition.',
  'Campaigns, websites and digital experiences that help your business attract attention and convert enquiries.',
  'Practical applications and automation designed around how your team works.',
]);
const LEGACY_WHO_PATHWAY_SUMMARIES = new Set([
  'Foundational identity, visual systems and an essential digital presence built to establish credibility.',
  'Coordinated campaigns, packaging design and digital commerce structured for steady commercial growth.',
  'Custom field systems, business document workflows and compliance tools developed through NIRAE AI.',
  'Establish a credible brand, digital presence and sales foundation.',
  'Strengthen campaigns, content, commerce and customer acquisition.',
  'Improve operations through custom systems, automation and NIRAE technology.',
]);
const LEGACY_INDUSTRIES_DESCRIPTIONS = new Set([
  'Different industries need different creative and technology responses. We shape the solution around the customers, workflows and priorities that matter.',
  'Every industry has different customers, workflows and growth challenges. We combine relevant creative thinking with practical digital and AI solutions suited to each business.',
]);
const LEGACY_EXPERTISE_CAPABILITY_TITLES_V11 = [
  'Brand Strategy & Creative',
  'Content & Campaigns',
  'Websites & Digital Commerce',
  'Custom Applications',
  'Workflow Automation',
  'Compliance Systems',
];
const LEGACY_EXPERTISE_CAPABILITY_TITLES_V12 = [
  'Brand Strategy & Creative',
  'Digital Marketing',
  'Content & Media Production',
  'AI Applications & Engineering',
  'Business Process Automation',
  'Websites & Digital Experiences',
];
const LEGACY_EXPERTISE_CAPABILITY_DESCS_V10 = new Set([
  'Brand positioning, visual identity and campaign systems designed to improve recognition, consistency and commercial relevance.',
  'Targeted social content, paid campaigns and conversion journeys focused on meaningful enquiries and measurable business outcomes.',
  'Commercial reels, product photography, campaign assets and sound design created for today’s digital platforms.',
  'Custom AI-powered applications, internal tools and dashboards designed around your business needs and existing workflows.',
  'Automated reporting, data entry, file handling and operational workflows that reduce repetitive work and improve visibility.',
  'Fast, mobile-first corporate websites and digital experiences designed to present your business clearly and generate enquiries.',
]);
const LEGACY_CONTACT_HEADLINES = new Set(["Let's build what's next."]);
const LEGACY_CONTACT_INTROS = new Set([
  'Begin a conversation around brand strategy, websites, or practical NIRAE AI business systems and compliance tools across Malaysia and Singapore.',
  'Share your priority—whether it is brand positioning, websites and content, or practical NIRAE AI systems—and our team will respond directly.',
  'Tell us what you want to improve—brand visibility, content, enquiries or repetitive work. We aim to respond within one business day.',
]);
const LEGACY_CONTACT_CARD_TITLES = new Set([
  'Request a consultation',
  'Choose how we can help',
]);
const LEGACY_CONTACT_CARD_INTROS = new Set([
  'Share your objectives below, or connect directly via WhatsApp or email.',
  'Send your brief below, or connect with TK directly via WhatsApp or email.',
  'Share your brief below, or contact TK directly by WhatsApp or email. Your enquiry will be reviewed, and we aim to respond within one business day.',
]);
const LEGACY_COPYRIGHTS = new Set(['© 2026 SGS AI Group. All rights reserved.']);
const LEGACY_PHILOSOPHY_SLOGANS = new Set([
  'The New Way of Seeing Business',
  'Human Thinking. Intelligent Execution.',
]);
const SSM_REGISTRATION_NUMBER = 'SA0658351-U';

function isSsmIdentifierOnly(value?: string): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.toUpperCase() === SSM_REGISTRATION_NUMBER ||
    /^SSM(\s+Registration)?(\s+No\.?)?:?\s*SA0658351-U$/i.test(trimmed)
  );
}

const SUPABASE_CASE_STUDY_ALIASES: Record<string, string> = {
  'project-1795967722404': 'rasa-dunia-packaging',
  'project-1795967683794': 'mallora-wellness-packaging',
  'project-1795967750811': 'kld-corporate-identity',
};

const BIHO_GENERIC_CAPTION_MAP: Record<string, { caption: string; alt: string }> = {
  'new 9:16 asset 04': {
    caption: 'BIHO Bihun Beras Wangi Pantry Feature',
    alt: 'BIHO Bihun Beras Wangi pantry staple visual',
  },
  'new 9:16 asset 05': {
    caption: 'From Scroll to Noodle Bowl Campaign Visual',
    alt: 'From Scroll to Noodle Bowl digital conversion campaign artwork',
  },
  'new 9:16 asset 06': {
    caption: 'BIHO Festive & Social Video Reel',
    alt: 'BIHO festive vertical video reel',
  },
};

function upgradeLegacyWorkCategories(categories?: WorkCategory[]): WorkCategory[] {
  if (!Array.isArray(categories) || categories.length === 0) {
    return DEFAULT_SITE_DATA.workCategories;
  }

  const defaultById = new Map(DEFAULT_SITE_DATA.workCategories.map((c) => [c.id, c]));
  const filteredIncoming = categories.filter((c) => c.id !== 'featured-work');
  const ids = new Set(filteredIncoming.map((category) => category.id));
  const alreadyHasDomainCategories = Array.from(NEW_PORTFOLIO_CATEGORY_IDS).every((id) =>
    ids.has(id)
  );

  if (alreadyHasDomainCategories && !ids.has(LEGACY_PORTFOLIO_CATEGORY_ID)) {
    return filteredIncoming.map((cat) => {
      const def = defaultById.get(cat.id);
      if (def?.shortLabel && !cat.shortLabel) {
        return { ...cat, shortLabel: def.shortLabel };
      }
      return cat;
    });
  }

  const existingById = new Map(filteredIncoming.map((category) => [category.id, category]));
  return DEFAULT_SITE_DATA.workCategories.map((category) => {
    const existing = existingById.get(category.id);
    if (!existing) return category;
    return {
      ...category,
      ...existing,
      shortLabel: existing.shortLabel || category.shortLabel,
    };
  });
}

function mergePortfolioMetadata(project: CaseStudy, matchedDefault?: CaseStudy): CaseStudy {
  const normalizedCategoryId =
    project.categoryId === 'featured-work'
      ? matchedDefault?.categoryId || 'brand-campaigns'
      : project.categoryId === LEGACY_PORTFOLIO_CATEGORY_ID
      ? matchedDefault?.categoryId || 'company-assets'
      : project.categoryId;

  const normalizedCategoryLabel =
    project.categoryId === 'featured-work' || project.categoryId === LEGACY_PORTFOLIO_CATEGORY_ID
      ? matchedDefault?.categoryLabel || project.categoryLabel
      : project.categoryLabel;

  const galleryDefaultsByUrl = new Map(
    (matchedDefault?.gallery || []).map((g) => [g.url, g])
  );
  const galleryDefaultsById = new Map(
    (matchedDefault?.gallery || []).filter((g) => g.id).map((g) => [g.id!, g])
  );

  const enrichedGallery = Array.isArray(project.gallery)
    ? project.gallery.map((g, idx) => {
        const defItem =
          (g.id ? galleryDefaultsById.get(g.id) : undefined) ||
          galleryDefaultsByUrl.get(g.url) ||
          matchedDefault?.gallery?.[idx];
        return {
          ...g,
          type:
            g.type === 'image' && defItem?.type && defItem.type !== 'image'
              ? defItem.type
              : g.type,
          alt: g.alt?.trim() ? g.alt : defItem?.alt || g.caption || project.title,
          published: g.published !== false,
          approvedForPublic: g.approvedForPublic !== false,
          sortOrder: typeof g.sortOrder === 'number' ? g.sortOrder : idx,
        };
      })
    : matchedDefault?.gallery;

  const normalizedStatus = resolvePublicStatusLabel({
    ...project,
    statusLabel: project.statusLabel || matchedDefault?.statusLabel,
  });

  return {
    ...project,
    categoryId: normalizedCategoryId,
    categoryLabel: normalizedCategoryLabel,
    projectType: project.projectType || matchedDefault?.projectType || 'client',
    statusLabel: normalizedStatus,
    featured: typeof project.featured === 'boolean' ? project.featured : matchedDefault?.featured,
    featuredRank:
      typeof project.featuredRank === 'number'
        ? project.featuredRank
        : matchedDefault?.featuredRank,
    projectFacts: project.projectFacts || matchedDefault?.projectFacts,
    deliverables:
      Array.isArray(project.deliverables) && project.deliverables.length > 0
        ? project.deliverables
        : matchedDefault?.deliverables,
    proofPoints:
      Array.isArray(project.proofPoints) && project.proofPoints.length > 0
        ? project.proofPoints
        : matchedDefault?.proofPoints,
    ...(enrichedGallery ? { gallery: enrichedGallery } : {}),
  };
}

function upgradeLegacyCaseStudies(
  studies: CaseStudy[] | undefined,
  shouldUpgradePortfolio: boolean
): CaseStudy[] {
  if (!Array.isArray(studies) || studies.length === 0) {
    return DEFAULT_SITE_DATA.caseStudies;
  }

  const defaultById = new Map(DEFAULT_SITE_DATA.caseStudies.map((item) => [item.id, item]));
  const hasCanonicalKld = studies.some((s) => s.id === 'kld-corporate-identity');
  const mapped: Array<CaseStudy & { _wasSupabaseAlias?: boolean }> = [];

  for (const rawProject of studies) {
    if (rawProject.id === 'project-1795967750811' && hasCanonicalKld) {
      continue;
    }

    const replacementId = REMOVED_FICTIONAL_AI_CASE_REPLACEMENTS[rawProject.id];
    if (replacementId) {
      const replacement = defaultById.get(replacementId);
      if (replacement) mapped.push(replacement);
      continue;
    }

    if (
      REMOVED_PLACEHOLDER_CASE_IDS.has(rawProject.id) ||
      REMOVED_PLACEHOLDER_CASE_TITLES.has(rawProject.title?.trim())
    ) {
      continue;
    }

    const aliasedId = SUPABASE_CASE_STUDY_ALIASES[rawProject.id];
    const project: CaseStudy = aliasedId
      ? {
          ...rawProject,
          id: aliasedId,
          projectType: 'client',
          statusLabel: 'CLIENT PROJECT',
        }
      : rawProject;

    const matchedDefault = defaultById.get(project.id);

    if (project.id === 'mallora-wellness-packaging' && matchedDefault) {
      const hasLegacyStockImage = LEGACY_STOCK_WELLNESS_IMAGES.has(project.coverImage);
      const isLegacyTitle =
        LEGACY_MALLORA_TITLES.has(project.title) || project.title === 'Mallora Wellness';
      const isLegacyMalloraSubtitle =
        isLegacyTitle ||
        hasLegacyStockImage ||
        project.subtitle ===
          'Packaging direction, e-commerce storefront setup and launch visuals for an emerging wellness brand.';
      const isLegacyMalloraExecution =
        isLegacyTitle ||
        hasLegacyStockImage ||
        project.execution ===
          'Initial packaging design, e-commerce setup, product presentation, and coordinated launch-ready visual assets.';
      const rawGallery = hasLegacyStockImage ? matchedDefault.gallery : project.gallery;
      const cleanedMalloraGallery = Array.isArray(rawGallery)
        ? rawGallery.map((g) => {
            const hasUnfinishedText =
              typeof g.caption === 'string' &&
              /actual client assets to follow|representative packaging and e-commerce mockup/i.test(
                g.caption
              );
            const hasUnfinishedAlt =
              typeof g.alt === 'string' &&
              /actual client assets to follow|representative packaging and e-commerce mockup/i.test(
                g.alt
              );
            if (!hasUnfinishedText && !hasUnfinishedAlt) return g;
            return {
              ...g,
              ...(hasUnfinishedText ? { caption: 'Packaging and e-commerce launch direction' } : {}),
              ...(hasUnfinishedAlt ? { alt: 'Mallora Wellness packaging and e-commerce launch direction' } : {}),
            };
          })
        : rawGallery;
      const upgradedMallora = mergePortfolioMetadata(
        {
          ...project,
          categoryId: 'websites-commerce',
          categoryLabel: 'Websites & Digital Commerce',
          projectType: 'client',
          statusLabel: 'CLIENT PROJECT',
          title:
            isLegacyTitle || project.title === matchedDefault.title
              ? matchedDefault.title
              : project.title,
          subtitle: isLegacyMalloraSubtitle ? matchedDefault.subtitle : project.subtitle,
          coverImage: hasLegacyStockImage ? matchedDefault.coverImage : project.coverImage,
          posterUrl: hasLegacyStockImage ? matchedDefault.posterUrl : project.posterUrl,
          thumbnails: hasLegacyStockImage ? matchedDefault.thumbnails : project.thumbnails,
          gallery: cleanedMalloraGallery,
          challenge: isLegacyTitle || hasLegacyStockImage ? matchedDefault.challenge : project.challenge,
          approach: isLegacyTitle || hasLegacyStockImage ? matchedDefault.approach : project.approach,
          execution: isLegacyMalloraExecution ? matchedDefault.execution : project.execution,
          outcome: isLegacyTitle || hasLegacyStockImage ? matchedDefault.outcome : project.outcome,
        },
        matchedDefault
      );
      mapped.push({ ...upgradedMallora, _wasSupabaseAlias: Boolean(aliasedId) });
      continue;
    }

    if (project.id === 'rasa-dunia-packaging' && matchedDefault) {
      const isLegacyRasa =
        project.title === 'Rasa Dunia Signature Packaging' ||
        project.title === 'Rasa Dunia Premium Food Packaging' ||
        LEGACY_STOCK_WELLNESS_IMAGES.has(project.coverImage);
      const isShortRasaTitle =
        project.title?.trim() === 'Rasa Dunia' ||
        project.title?.trim() === 'Rasa Dunia — Premium Food Packaging Collection';
      const isLegacyRasaSubtitle =
        project.subtitle ===
        'A coordinated premium packaging direction for nuts, dates and Grade A ikan bilis.';
      const upgradedRasa = mergePortfolioMetadata(
        isLegacyRasa
          ? matchedDefault
          : {
              ...project,
              projectType: 'client',
              statusLabel: 'CLIENT PROJECT',
              title: isShortRasaTitle ? matchedDefault.title : project.title,
              subtitle: isLegacyRasaSubtitle ? matchedDefault.subtitle : project.subtitle,
            },
        matchedDefault
      );
      mapped.push({ ...upgradedRasa, _wasSupabaseAlias: Boolean(aliasedId) });
      continue;
    }

    if (project.id === 'project-1796299705860' && matchedDefault) {
      const isUntouchedBerjayaTitle =
        project.title === 'Berjaya Sewerage — Corporate Profile & Market Credibility' ||
        project.title === 'Berjaya Sewerage Services — Company Profile & Digital Presence';
      const isLegacyBerjayaSubtitle =
        project.subtitle ===
        'A market-facing company profile translating operational experience, leadership and technical capability into a credible business asset.';
      const isLegacyBerjayaExecution =
        typeof project.execution === 'string' &&
        (project.execution.includes(';') ||
          /editorial design\.|milestone timeline\./i.test(project.execution));
      const upgradedBerjaya = mergePortfolioMetadata(
        {
          ...project,
          projectType: 'client',
          statusLabel: 'CLIENT PROJECT',
          title: isUntouchedBerjayaTitle ? matchedDefault.title : project.title,
          subtitle: isLegacyBerjayaSubtitle ? matchedDefault.subtitle : project.subtitle,
          execution: isLegacyBerjayaExecution ? matchedDefault.execution : project.execution,
        },
        matchedDefault
      );
      mapped.push(upgradedBerjaya);
      continue;
    }

    if (project.id === 'biho-festive-campaign' && matchedDefault) {
      const cleanedGallery = Array.isArray(project.gallery)
        ? project.gallery.map((g, idx) => {
            const key = (g.caption || '').trim().toLowerCase();
            const replacement = BIHO_GENERIC_CAPTION_MAP[key];
            const defItem = matchedDefault.gallery?.[idx];
            if (replacement) {
              return {
                ...g,
                caption: replacement.caption,
                alt: g.alt?.trim() || replacement.alt,
                type: defItem?.type || g.type,
              };
            }
            return g;
          })
        : matchedDefault.gallery;
      const isLegacyBihoSubtitle =
        project.subtitle ===
        'Ongoing social and festive campaigns rooted in BIHO’s Malaysian food heritage and halal-certified range.';
      mapped.push(
        mergePortfolioMetadata(
          {
            ...project,
            subtitle: isLegacyBihoSubtitle ? matchedDefault.subtitle : project.subtitle,
            gallery: cleanedGallery,
          },
          matchedDefault
        )
      );
      continue;
    }

    if (project.id === 'mykaapie-filter-coffee' && matchedDefault) {
      const isLegacyMykaapieSubtitle =
        project.subtitle ===
        'Launch content bringing South Indian filter-coffee culture to a modern Malaysian audience.';
      mapped.push(
        mergePortfolioMetadata(
          isLegacyMykaapieSubtitle
            ? { ...project, subtitle: matchedDefault.subtitle }
            : project,
          matchedDefault
        )
      );
      continue;
    }

    if (project.id === TCW_MALL_PROJECT_ID && matchedDefault) {
      const isLegacyTcwSubtitle =
        project.subtitle ===
        'Multi-brand campaign videos and promotional posters supporting Dimes, Vico, Beanies and Oatside across retail channels.';
      mapped.push(
        mergePortfolioMetadata(
          isLegacyTcwSubtitle
            ? { ...project, subtitle: matchedDefault.subtitle }
            : project,
          matchedDefault
        )
      );
      continue;
    }

    if (project.id === 'kantha-inflow-corporate-presence' && matchedDefault) {
      const isLegacyKanthaTitle =
        project.title === 'Kantha Inflow Services — Corporate Profile & Digital Presence';
      const isLegacyKanthaExecution =
        typeof project.execution === 'string' &&
        (project.execution.includes(';') ||
          project.execution.startsWith('Company-profile structure and content direction'));
      mapped.push(
        mergePortfolioMetadata(
          isLegacyKanthaTitle || isLegacyKanthaExecution
            ? {
                ...project,
                title: isLegacyKanthaTitle ? matchedDefault.title : project.title,
                subtitle: isLegacyKanthaTitle ? matchedDefault.subtitle : project.subtitle,
                execution: isLegacyKanthaExecution ? matchedDefault.execution : project.execution,
              }
            : project,
          matchedDefault
        )
      );
      continue;
    }

    if (project.id === 'kld-corporate-identity' && matchedDefault) {
      const isLegacyKldTitle =
        project.title === 'KLD Construction & Sewerage — Corporate Profile & Identity System' ||
        project.title === 'KLD Construction & Sewerage — Corporate Identity' ||
        project.title === 'KLD Construction & Sewerage Company — Corporate Identity System';
      const isLegacyKldExecution =
        project.execution ===
        'Company profile, business-card design and coordinated corporate assets for client-facing communication.';
      mapped.push(
        mergePortfolioMetadata(
          isLegacyKldTitle || isLegacyKldExecution
            ? {
                ...project,
                title: isLegacyKldTitle ? matchedDefault.title : project.title,
                subtitle: isLegacyKldTitle ? matchedDefault.subtitle : project.subtitle,
                execution: isLegacyKldExecution ? matchedDefault.execution : project.execution,
              }
            : project,
          matchedDefault
        )
      );
      continue;
    }

    if (project.id === 'work-completion-inspection-system' && matchedDefault) {
      const usesKanthaAsset =
        project.coverImage?.includes('kantha-') ||
        project.posterUrl?.includes('kantha-') ||
        project.thumbnails?.some((t) => t.includes('kantha-'));
      if (usesKanthaAsset) {
        mapped.push(matchedDefault);
        continue;
      }
      const hasLongSubtitle =
        project.subtitle ===
        'Custom web and field system for Berjaya Sewerage Services Sdn. Bhd. enabling technicians to submit completed work photos, job remarks, supervisor verification and digital inspection records.';
      mapped.push(
        mergePortfolioMetadata(
          hasLongSubtitle ? { ...project, subtitle: matchedDefault.subtitle } : project,
          matchedDefault
        )
      );
      continue;
    }

    if (project.id === 'project-1795967787917' && matchedDefault) {
      if (project.title === 'Business Document & Voucher Portal') {
        const updatedGallery = Array.isArray(project.gallery)
          ? project.gallery.map((g, idx) =>
              idx === 0 && typeof g.alt === 'string' && g.alt.includes('Business Document')
                ? { ...g, alt: matchedDefault.gallery?.[0]?.alt || g.alt }
                : g
            )
          : matchedDefault.gallery;
        mapped.push(
          mergePortfolioMetadata(
            {
              ...project,
              title: matchedDefault.title,
              gallery: updatedGallery,
            },
            matchedDefault
          )
        );
        continue;
      }
    }

    if (project.id === 'business-document-operations-system' && matchedDefault) {
      if (
        project.title === 'Business Document & Operations System' ||
        project.title === 'Business Documents & Operations System' ||
        project.subtitle ===
          'Integrated quotations, job records, purchase orders, vendor tracking and approval workflows built to keep daily operations structured and traceable.'
      ) {
        const updatedGallery = Array.isArray(project.gallery)
          ? project.gallery.map((g, idx) =>
              idx === 0 && typeof g.alt === 'string' && /Business Document/i.test(g.alt)
                ? { ...g, alt: matchedDefault.gallery?.[0]?.alt || g.alt }
                : g
            )
          : matchedDefault.gallery;
        mapped.push(
          mergePortfolioMetadata(
            {
              ...project,
              title: matchedDefault.title,
              subtitle: matchedDefault.subtitle,
              gallery: updatedGallery,
            },
            matchedDefault
          )
        );
        continue;
      }
    }

    if (project.id === 'smart-contact-capture-directory' && matchedDefault) {
      if (
        project.subtitle ===
          'Structured contact capture from business cards and direct WhatsApp workflow integration.' ||
        project.subtitle ===
          'Structured business card and contact intake system that organises supplier, client and partner details with one-tap WhatsApp follow-up.'
      ) {
        mapped.push(
          mergePortfolioMetadata(
            {
              ...project,
              subtitle: matchedDefault.subtitle,
            },
            matchedDefault
          )
        );
        continue;
      }
    }

    mapped.push(mergePortfolioMetadata(project, matchedDefault));
  }

  const indexById = new Map<string, number>();
  const upgraded: CaseStudy[] = [];
  for (const item of mapped) {
    const { _wasSupabaseAlias, ...cleanItem } = item;
    const existingIdx = indexById.get(cleanItem.id);
    if (existingIdx !== undefined) {
      // If a live Supabase aliased entry arrives alongside a legacy duplicate ID, keep its verified remote media
      if (_wasSupabaseAlias && cleanItem.coverImage?.includes('supabase.co')) {
        upgraded[existingIdx] = {
          ...upgraded[existingIdx],
          coverImage: cleanItem.coverImage,
          posterUrl: cleanItem.posterUrl || cleanItem.coverImage,
          thumbnails: cleanItem.thumbnails?.length ? cleanItem.thumbnails : upgraded[existingIdx].thumbnails,
          gallery: cleanItem.gallery?.length ? cleanItem.gallery : upgraded[existingIdx].gallery,
          projectType: 'client',
          statusLabel: 'CLIENT PROJECT',
        };
      }
      continue;
    }
    indexById.set(cleanItem.id, upgraded.length);
    upgraded.push(cleanItem);
  }

  // Ensure TCW Mall Campaign Support is present cleanly when absent from legacy Supabase payloads
  if (!upgraded.some((project) => project.id === TCW_MALL_PROJECT_ID)) {
    const tcwFallback = defaultById.get(TCW_MALL_PROJECT_ID);
    if (tcwFallback) {
      const bssIdx = upgraded.findIndex((p) => p.id === 'work-completion-inspection-system');
      if (bssIdx >= 0) {
        upgraded.splice(bssIdx + 1, 0, tcwFallback);
      } else {
        upgraded.unshift(tcwFallback);
      }
    }
  }

  if (shouldUpgradePortfolio) {
    for (const requiredId of ['kantha-inflow-corporate-presence', 'kld-corporate-identity']) {
      if (!upgraded.some((project) => project.id === requiredId)) {
        const fallback = defaultById.get(requiredId);
        if (fallback) upgraded.push(fallback);
      }
    }
  }

  const hasCoreAiSystems = upgraded.some(
    (project) =>
      project.id === 'work-completion-inspection-system' ||
      project.id === 'business-document-operations-system'
  );
  if (
    hasCoreAiSystems &&
    !upgraded.some((project) => project.id === 'smart-contact-capture-directory')
  ) {
    const contactDirFallback = defaultById.get('smart-contact-capture-directory');
    if (contactDirFallback) upgraded.push(contactDirFallback);
  }

  const totals = upgraded.reduce<Record<string, number>>((counts, project) => {
    counts[project.categoryId] = (counts[project.categoryId] || 0) + 1;
    return counts;
  }, {});
  const positions: Record<string, number> = {};

  return upgraded.map((project) => {
    positions[project.categoryId] = (positions[project.categoryId] || 0) + 1;
    return {
      ...project,
      index: String(positions[project.categoryId]).padStart(2, '0'),
      total: String(totals[project.categoryId]).padStart(2, '0'),
    };
  });
}

export function sanitizeCaseStudies(
  studies: CaseStudy[],
  activeBlobUrls?: Set<string>
): CaseStudy[] {
  return studies.map((p) => {
    const matchedDefault = CASE_STUDIES.find((item) => item.id === p.id);
    const resolvedProjectType: 'client' | 'capability' | undefined =
      p.projectType === 'client' || p.projectType === 'capability'
        ? p.projectType
        : matchedDefault?.projectType;

    const isUnpopulatedTcw = p.id === TCW_MALL_PROJECT_ID && !hasPublishedCoverMedia(p);

    const validCover = isUnpopulatedTcw
      ? ''
      : isImageAssetUrl(p.coverImage)
      ? p.coverImage
      : isImageAssetUrl(p.posterUrl)
      ? p.posterUrl!
      : matchedDefault?.coverImage || '/assets/work/nelson-trading.webp';
    const validPoster: string = isUnpopulatedTcw
      ? ''
      : isImageAssetUrl(p.posterUrl) && p.posterUrl
      ? p.posterUrl
      : validCover;

    const sanitizedGallery = p.gallery?.map((g, idx) => {
      const candidateUrl = (g.url || g.src || '').trim();
      const urlIsLiveBlob = isEphemeralBlobUrl(candidateUrl) && activeBlobUrls?.has(candidateUrl);
      const isAccidentalPlaceholderVideo =
        LEGACY_NON_VIDEO_CASE_IDS.has(p.id) && candidateUrl === '/assets/nira-loop.mp4';
      const isVid =
        !isAccidentalPlaceholderVideo &&
        isVideoAssetUrl(candidateUrl) &&
        (!isEphemeralBlobUrl(candidateUrl) || urlIsLiveBlob);
      const isImg = isImageAssetUrl(candidateUrl);
      const preserveImageKind =
        g.type === 'poster' ||
        g.type === 'website screenshot' ||
        g.type === 'application screenshot' ||
        g.type === 'document spread' ||
        g.type === 'packaging mockup';

      const safePoster = isImageAssetUrl(g.poster)
        ? g.poster
        : isImageAssetUrl(g.thumbnail)
        ? g.thumbnail
        : validPoster || undefined;

      return {
        ...g,
        id: g.id || `media-${idx}`,
        url:
          isAccidentalPlaceholderVideo || (isEphemeralBlobUrl(candidateUrl) && !urlIsLiveBlob)
            ? validPoster
            : candidateUrl,
        type: isVid
          ? ('video' as const)
          : isImg
          ? preserveImageKind
            ? g.type
            : ('image' as const)
          : g.type,
        ...(safePoster ? { poster: safePoster } : {}),
        ...(typeof g.published === 'boolean' ? { published: g.published } : { published: true }),
        ...(typeof g.approvedForPublic === 'boolean'
          ? { approvedForPublic: g.approvedForPublic }
          : { approvedForPublic: true }),
        ...(typeof g.sortOrder === 'number' ? { sortOrder: g.sortOrder } : { sortOrder: idx }),
      };
    });

    const isAccidentalTopLevelPlaceholder =
      LEGACY_NON_VIDEO_CASE_IDS.has(p.id) && p.videoUrl === '/assets/nira-loop.mp4';

    const resolvedStatusLabel = resolvePublicStatusLabel({
      ...p,
      statusLabel:
        typeof p.statusLabel === 'string' && p.statusLabel.trim().length > 0
          ? p.statusLabel.trim()
          : matchedDefault?.statusLabel,
      projectType: resolvedProjectType,
    });

    if (p.hasVideo && !isAccidentalTopLevelPlaceholder) {
      const videoIsLiveBlob = isEphemeralBlobUrl(p.videoUrl) && activeBlobUrls?.has(p.videoUrl || '');
      const hasValidVideo =
        isVideoAssetUrl(p.videoUrl) && (!isEphemeralBlobUrl(p.videoUrl) || videoIsLiveBlob);
      if (hasValidVideo) {
        return {
          ...p,
          projectType: resolvedProjectType,
          statusLabel: resolvedStatusLabel,
          videoUrl: p.videoUrl,
          coverImage: validCover,
          posterUrl: validPoster,
          gallery: sanitizedGallery,
        };
      }
      return {
        ...p,
        projectType: resolvedProjectType,
        statusLabel: resolvedStatusLabel,
        hasVideo: false,
        videoUrl: undefined,
        coverImage: validCover,
        posterUrl: validPoster,
        gallery: sanitizedGallery,
      };
    }

    return {
      ...p,
      projectType: resolvedProjectType,
      statusLabel: resolvedStatusLabel,
      hasVideo: isAccidentalTopLevelPlaceholder ? false : p.hasVideo,
      videoUrl: isAccidentalTopLevelPlaceholder ? undefined : p.videoUrl,
      coverImage: validCover,
      posterUrl: validPoster,
      gallery: sanitizedGallery,
    };
  });
}

export function hydrateSiteData(
  raw: Partial<SiteData> | null | undefined,
  activeBlobUrls?: Set<string>
): SiteData {
  const incoming = raw || {};
  const incomingWorkCategories = Array.isArray(incoming.workCategories)
    ? incoming.workCategories
    : undefined;
  const shouldUpgradeLegacyPortfolio = Boolean(
    incomingWorkCategories?.some((category) => category.id === LEGACY_PORTFOLIO_CATEGORY_ID) &&
      !incomingWorkCategories.some((category) => NEW_PORTFOLIO_CATEGORY_IDS.has(category.id))
  );
  const incomingHero = incoming.hero as (Partial<HeroContent> & { backgroundVideo?: string | null }) | undefined;
  const rawHero: HeroContent = { ...DEFAULT_SITE_DATA.hero, ...(incomingHero || {}) };
  const hasCustomHeroImage =
    typeof incomingHero?.backgroundImage === 'string' &&
    incomingHero.backgroundImage.trim().length > 0 &&
    incomingHero.backgroundImage !== DEFAULT_SITE_DATA.hero.backgroundImage;

  if (
    incomingHero?.backgroundVideo === '' ||
    incomingHero?.backgroundVideo === null ||
    (incomingHero?.backgroundVideo === undefined && hasCustomHeroImage)
  ) {
    rawHero.backgroundVideo = '';
  }

  if (isEphemeralBlobUrl(rawHero.backgroundVideo) && !activeBlobUrls?.has(rawHero.backgroundVideo || '')) {
    rawHero.backgroundVideo = DEFAULT_SITE_DATA.hero.backgroundVideo;
  }

  if (isEphemeralBlobUrl(rawHero.showreelVideo) && !activeBlobUrls?.has(rawHero.showreelVideo || '')) {
    rawHero.showreelVideo = DEFAULT_SITE_DATA.hero.showreelVideo;
  }

  rawHero.showreelVideos = Array.isArray(rawHero.showreelVideos)
    ? rawHero.showreelVideos
        .filter((item): item is ShowreelVideoItem => Boolean(item && typeof item === 'object'))
        .map((item, idx) => {
          const videoUrl = typeof item.videoUrl === 'string' ? item.videoUrl.trim() : '';
          const posterUrl = typeof item.posterUrl === 'string' ? item.posterUrl.trim() : '';
          const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : `Showreel Video ${idx + 1}`;
          const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim() : title.split(' ')[0] || `Reel ${idx + 1}`;
          const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `showreel-custom-${idx + 1}`,
            label,
            title,
            ...(subtitle ? { subtitle } : {}),
            videoUrl,
            ...(posterUrl && isImageAssetUrl(posterUrl) ? { posterUrl } : {}),
            ...(typeof item.published === 'boolean' ? { published: item.published } : {}),
          };
        })
        .filter(
          (item) =>
            isVideoAssetUrl(item.videoUrl) &&
            (!isEphemeralBlobUrl(item.videoUrl) || activeBlobUrls?.has(item.videoUrl))
        )
    : [];

  // Upgrade only exact untouched legacy Hero / WhoWeAre / Industries / Expertise defaults; custom admin values remain untouched
  if (typeof rawHero.eyebrow === 'string' && LEGACY_HERO_EYEBROWS.has(rawHero.eyebrow.trim())) {
    rawHero.eyebrow = DEFAULT_SITE_DATA.hero.eyebrow;
  }
  if (
    Array.isArray(rawHero.headlineLines) &&
    rawHero.headlineLines.join(' ').trim() === 'WE BUILD WHAT MOVES BUSINESS FORWARD.'
  ) {
    rawHero.headlineLines = [...DEFAULT_SITE_DATA.hero.headlineLines];
  }
  if (
    typeof rawHero.supportParagraph === 'string' &&
    (LEGACY_HERO_SUPPORT_PARAGRAPHS.has(rawHero.supportParagraph.trim()) ||
      rawHero.supportParagraph.trim().startsWith('From startups to established enterprises,'))
  ) {
    rawHero.supportParagraph = DEFAULT_SITE_DATA.hero.supportParagraph;
  }
  if (
    rawHero.primaryCta?.label?.trim() === 'Explore Our Work' &&
    rawHero.primaryCta?.href?.trim() === '#our-work'
  ) {
    rawHero.primaryCta = { ...DEFAULT_SITE_DATA.hero.primaryCta };
  }
  if (
    (rawHero.secondaryCta?.label?.trim() === 'Watch Showreel' &&
      rawHero.secondaryCta?.href?.trim() === '#showreel') ||
    (rawHero.secondaryCta?.label?.trim() === 'Explore Our Work' &&
      rawHero.secondaryCta?.href?.trim() === '#our-work')
  ) {
    rawHero.secondaryCta = { ...DEFAULT_SITE_DATA.hero.secondaryCta };
  }

  if (
    rawHero.niraBadge?.title?.trim() === 'NIRA' &&
    rawHero.niraBadge?.subtitle?.trim() === 'PEOPLE. IDEAS. A SMARTER TOMORROW.'
  ) {
    rawHero.niraBadge = { ...DEFAULT_SITE_DATA.hero.niraBadge };
  }

  const incomingWho = incoming.whoWeAre;
  const isUntouchedLegacyWhoHeadline =
    incomingWho?.headlineMain?.trim() === 'Creative by instinct.' ||
    incomingWho?.headlineAccent?.trim() === 'Intelligent by design.' ||
    (incomingWho?.headlineMain?.trim() === 'One partner for brand growth.' &&
      incomingWho?.headlineAccent?.trim() === 'And business technology.');
  const isLegacyWhoDescription =
    !incomingWho?.description?.trim() ||
    LEGACY_WHO_DESCRIPTIONS.has(incomingWho.description.trim());
  const isLegacyWhoCards =
    Array.isArray(incomingWho?.cards) &&
    incomingWho.cards.length > 0 &&
    incomingWho.cards.every((c) => LEGACY_WHO_CARD_SUBTITLES.has(c.subtitle?.trim() || ''));
  const isLegacyWhoPathways =
    Array.isArray(incomingWho?.pathways) &&
    incomingWho.pathways.length > 0 &&
    incomingWho.pathways.every((p) => LEGACY_WHO_PATHWAY_SUMMARIES.has(p.summary?.trim() || ''));
  const mergedWhoWeAre: WhoWeAreContent = {
    ...DEFAULT_SITE_DATA.whoWeAre,
    ...(incomingWho || {}),
    headlineMain: isUntouchedLegacyWhoHeadline
      ? DEFAULT_SITE_DATA.whoWeAre.headlineMain
      : incomingWho?.headlineMain || DEFAULT_SITE_DATA.whoWeAre.headlineMain,
    headlineAccent: isUntouchedLegacyWhoHeadline
      ? DEFAULT_SITE_DATA.whoWeAre.headlineAccent
      : incomingWho?.headlineAccent || DEFAULT_SITE_DATA.whoWeAre.headlineAccent,
    description:
      isUntouchedLegacyWhoHeadline || isLegacyWhoDescription
        ? DEFAULT_SITE_DATA.whoWeAre.description
        : incomingWho?.description || DEFAULT_SITE_DATA.whoWeAre.description,
    baseline:
      !incomingWho?.baseline?.trim() || LEGACY_WHO_BASELINES.has(incomingWho.baseline.trim())
        ? DEFAULT_SITE_DATA.whoWeAre.baseline
        : incomingWho.baseline,
    cards:
      isUntouchedLegacyWhoHeadline ||
      isLegacyWhoCards ||
      !Array.isArray(incomingWho?.cards) ||
      incomingWho.cards.length === 0
        ? DEFAULT_SITE_DATA.whoWeAre.cards
        : incomingWho.cards,
    pathways:
      !isUntouchedLegacyWhoHeadline &&
      !isLegacyWhoPathways &&
      Array.isArray(incomingWho?.pathways) &&
      incomingWho.pathways.length > 0
        ? incomingWho.pathways
        : DEFAULT_SITE_DATA.whoWeAre.pathways,
  };

  const incomingIndustries = incoming.industries;
  const isLegacyIndustriesCopy =
    incomingIndustries?.headlineMain?.trim() === 'Different industries.' &&
    incomingIndustries?.headlineAccent?.trim() === 'A smarter tomorrow.';
  const isLegacyIndustriesEyebrow = incomingIndustries?.eyebrow?.trim() === 'INDUSTRIES';
  const isLegacyIndustriesDescription =
    typeof incomingIndustries?.description === 'string' &&
    LEGACY_INDUSTRIES_DESCRIPTIONS.has(incomingIndustries.description.trim());
  const defaultIndustryById = new Map(DEFAULT_SITE_DATA.industries.items.map((item) => [item.id, item]));
  const mergedIndustriesItems =
    Array.isArray(incomingIndustries?.items) && incomingIndustries.items.length > 0
      ? incomingIndustries.items.map((item) => {
          const defItem = defaultIndustryById.get(item.id);
          if (defItem && isLegacyIndustriesDescription) {
            return {
              ...item,
              title:
                item.id === 'retail' && item.title?.trim() === 'Retail & Commerce'
                  ? defItem.title
                  : item.title,
              description: defItem.description,
            };
          }
          return item;
        })
      : DEFAULT_SITE_DATA.industries.items;
  const mergedIndustries: IndustriesContent = {
    ...DEFAULT_SITE_DATA.industries,
    ...(incomingIndustries || {}),
    eyebrow:
      !incomingIndustries?.eyebrow?.trim() || isLegacyIndustriesEyebrow
        ? DEFAULT_SITE_DATA.industries.eyebrow
        : incomingIndustries.eyebrow,
    ...(isLegacyIndustriesCopy
      ? {
          headlineMain: DEFAULT_SITE_DATA.industries.headlineMain,
          headlineAccent: DEFAULT_SITE_DATA.industries.headlineAccent,
          description: DEFAULT_SITE_DATA.industries.description,
        }
      : isLegacyIndustriesDescription
      ? { description: DEFAULT_SITE_DATA.industries.description }
      : {}),
    items: mergedIndustriesItems,
  };

  const incomingExpertise = incoming.expertise;
  const isLegacyExpertiseHeadline =
    Array.isArray(incomingExpertise?.headlineLines) &&
    incomingExpertise.headlineLines.join(' ').trim() === 'Good ideas need great execution.';
  const isUntouchedV11ExpertiseCaps =
    Array.isArray(incomingExpertise?.capabilities) &&
    ((incomingExpertise.capabilities.length === LEGACY_EXPERTISE_CAPABILITY_TITLES_V11.length &&
      incomingExpertise.capabilities.every(
        (cap, idx) => cap.title?.trim() === LEGACY_EXPERTISE_CAPABILITY_TITLES_V11[idx]
      )) ||
      (incomingExpertise.capabilities.length === LEGACY_EXPERTISE_CAPABILITY_TITLES_V12.length &&
        incomingExpertise.capabilities.every(
          (cap, idx) => cap.title?.trim() === LEGACY_EXPERTISE_CAPABILITY_TITLES_V12[idx]
        )) ||
      (incomingExpertise.capabilities.length === DEFAULT_SITE_DATA.expertise.capabilities.length &&
        incomingExpertise.capabilities.every((cap) =>
          LEGACY_EXPERTISE_CAPABILITY_DESCS_V10.has(cap.description?.trim() || '')
        )));
  const mergedExpertise: ExpertiseContent = {
    ...DEFAULT_SITE_DATA.expertise,
    ...(incomingExpertise || {}),
    ...(isLegacyExpertiseHeadline
      ? { headlineLines: [...DEFAULT_SITE_DATA.expertise.headlineLines] }
      : {}),
    ...(isUntouchedV11ExpertiseCaps
      ? { capabilities: [...DEFAULT_SITE_DATA.expertise.capabilities] }
      : {}),
  };

  const LEGACY_PUBLIC_EMAIL = 'sgsaimarketing@gmail.com';
  const OFFICIAL_PUBLIC_EMAIL = DEFAULT_SITE_DATA.config.email || 'marketing@sgsaigroup.com';

  const mergedConfig = {
    ...DEFAULT_SITE_DATA.config,
    ...(incoming.config || {}),
  };
  if (isSsmIdentifierOnly(mergedConfig.brandName)) {
    mergedConfig.brandName = DEFAULT_SITE_DATA.config.brandName;
  }
  if (isSsmIdentifierOnly(mergedConfig.marketingBrandName)) {
    mergedConfig.marketingBrandName = DEFAULT_SITE_DATA.config.marketingBrandName;
  }
  if (
    !mergedConfig.philosophy?.trim() ||
    LEGACY_PHILOSOPHY_SLOGANS.has(mergedConfig.philosophy.trim())
  ) {
    mergedConfig.philosophy = DEFAULT_SITE_DATA.config.philosophy;
  }
  if (mergedConfig.email?.trim().toLowerCase() === LEGACY_PUBLIC_EMAIL) {
    mergedConfig.email = OFFICIAL_PUBLIC_EMAIL;
  }
  if (
    typeof mergedConfig.copyright === 'string' &&
    LEGACY_COPYRIGHTS.has(mergedConfig.copyright.trim())
  ) {
    mergedConfig.copyright = DEFAULT_SITE_DATA.config.copyright;
  }

  const mergedContact = {
    ...DEFAULT_SITE_DATA.contact,
    ...(incoming.contact || {}),
  };
  if (mergedContact.recipientEmail?.trim().toLowerCase() === LEGACY_PUBLIC_EMAIL) {
    mergedContact.recipientEmail = OFFICIAL_PUBLIC_EMAIL;
  }
  if (LEGACY_CONTACT_HEADLINES.has(mergedContact.headline?.trim() || '')) {
    mergedContact.headline = DEFAULT_SITE_DATA.contact.headline;
  }
  if (LEGACY_CONTACT_INTROS.has(mergedContact.intro?.trim() || '')) {
    mergedContact.intro = DEFAULT_SITE_DATA.contact.intro;
  }
  if (LEGACY_CONTACT_CARD_TITLES.has(mergedContact.cardTitle?.trim() || '')) {
    mergedContact.cardTitle = DEFAULT_SITE_DATA.contact.cardTitle;
  }
  if (LEGACY_CONTACT_CARD_INTROS.has(mergedContact.cardIntro?.trim() || '')) {
    mergedContact.cardIntro = DEFAULT_SITE_DATA.contact.cardIntro;
  }
  if (Array.isArray(mergedContact.details)) {
    mergedContact.details = mergedContact.details.map((detail) => {
      const isLegacyVal = detail.value?.trim().toLowerCase() === LEGACY_PUBLIC_EMAIL;
      const isLegacyHref = detail.href?.trim().toLowerCase() === `mailto:${LEGACY_PUBLIC_EMAIL}`;
      const isLegacySubtext =
        typeof detail.subtext === 'string' &&
        LEGACY_CONTACT_SUBTEXTS.has(detail.subtext.trim());
      if (!isLegacyVal && !isLegacyHref && !isLegacySubtext) return detail;
      return {
        ...detail,
        value: isLegacyVal ? OFFICIAL_PUBLIC_EMAIL : detail.value,
        href: isLegacyHref ? `mailto:${OFFICIAL_PUBLIC_EMAIL}` : detail.href,
        subtext: isLegacySubtext ? DEFAULT_SITE_DATA.contact.details[0]?.subtext : detail.subtext,
      };
    });
  }
  if (
    typeof mergedContact.footerTagline === 'string' &&
    LEGACY_FOOTER_TAGLINES.has(mergedContact.footerTagline.trim())
  ) {
    mergedContact.footerTagline = DEFAULT_SITE_DATA.contact.footerTagline;
  }
  if (
    typeof mergedContact.footerPrivacy === 'string' &&
    LEGACY_FOOTER_PRIVACY.has(mergedContact.footerPrivacy.trim())
  ) {
    mergedContact.footerPrivacy = DEFAULT_SITE_DATA.contact.footerPrivacy;
  }

  const defaultBrandAudit = DEFAULT_SITE_DATA.contact.brandAudit!;
  const incomingAudit = incoming.contact?.brandAudit;
  const cleanAuditText = (val: unknown, fallback: string, maxLen = 400): string =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim().slice(0, maxLen) : fallback;
  const isLegacyAudit =
    incomingAudit?.eyebrow?.trim() === 'COMPLIMENTARY STRATEGIC REVIEW' ||
    incomingAudit?.headline?.trim() === 'See what may be holding your brand back.' ||
    incomingAudit?.ctaLabel?.trim() === 'Request My 2-Page Audit';

  const incomingAuditDesc = incomingAudit?.description?.trim();
  const isV11AuditDesc =
    incomingAuditDesc ===
    'Request a complimentary two-page Brand & Digital Presence Audit. We will review how your business currently appears, identify priority gaps and outline practical next steps.';
  const isV12AuditDesc =
    incomingAuditDesc ===
    'Request a complimentary two-page Brand & Digital Presence Audit highlighting priority gaps and practical next steps.';
  const incomingAuditCta = incomingAudit?.ctaLabel?.trim();
  const isV11AuditCta = incomingAuditCta === 'Request My Complimentary Audit';

  mergedContact.brandAudit = isLegacyAudit
    ? { ...defaultBrandAudit }
    : {
        eyebrow: cleanAuditText(incomingAudit?.eyebrow, defaultBrandAudit.eyebrow, 100),
        headline: cleanAuditText(incomingAudit?.headline, defaultBrandAudit.headline, 180),
        description: isV11AuditDesc || isV12AuditDesc
          ? defaultBrandAudit.description
          : cleanAuditText(incomingAudit?.description, defaultBrandAudit.description, 500),
        deliverables: Array.isArray(incomingAudit?.deliverables) && incomingAudit.deliverables.length > 0
          ? incomingAudit.deliverables
          : defaultBrandAudit.deliverables,
        ctaLabel: isV11AuditCta
          ? defaultBrandAudit.ctaLabel
          : cleanAuditText(incomingAudit?.ctaLabel, defaultBrandAudit.ctaLabel, 80),
        qualificationNote: cleanAuditText(
          incomingAudit?.qualificationNote,
          defaultBrandAudit.qualificationNote,
          300
        ),
      };

  const mergedSeo: SeoSettings = {
    ...SEO_SETTINGS,
    ...(incoming.seo || {}),
  };
  if (LEGACY_SEO_TITLES.has(mergedSeo.title.trim())) {
    mergedSeo.title = SEO_SETTINGS.title;
  }
  if (LEGACY_SEO_DESCRIPTIONS.has(mergedSeo.description.trim())) {
    mergedSeo.description = SEO_SETTINGS.description;
  }
  if (
    !mergedSeo.legalName ||
    !mergedSeo.legalName.trim() ||
    isSsmIdentifierOnly(mergedSeo.legalName)
  ) {
    mergedSeo.legalName = SEO_SETTINGS.legalName;
  }
  if (!mergedSeo.googleSiteVerification?.trim()) {
    try {
      const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
      const envToken = metaEnv?.VITE_GOOGLE_SITE_VERIFICATION?.trim() || '';
      if (/^[a-zA-Z0-9_-]{8,128}$/.test(envToken)) {
        mergedSeo.googleSiteVerification = envToken;
      }
    } catch {
      // ignore in non-Vite runtimes
    }
  }

  return {
    ...DEFAULT_SITE_DATA,
    ...incoming,
    config: mergedConfig,
    hero: rawHero,
    whoWeAre: mergedWhoWeAre,
    industries: mergedIndustries,
    expertise: mergedExpertise,
    contact: mergedContact,
    seo: mergedSeo,
    social: {
      linkedin:
        sanitizeOfficialSocialUrl(incoming.social?.linkedin, 'linkedin') ||
        SOCIAL_PROFILES.linkedin ||
        '',
      facebook:
        sanitizeOfficialSocialUrl(incoming.social?.facebook, 'facebook') ||
        SOCIAL_PROFILES.facebook ||
        '',
      tiktok:
        sanitizeOfficialSocialUrl(incoming.social?.tiktok, 'tiktok') ||
        SOCIAL_PROFILES.tiktok ||
        '',
      instagram: sanitizeOfficialSocialUrl(incoming.social?.instagram, 'instagram'),
      youtube: sanitizeOfficialSocialUrl(incoming.social?.youtube, 'youtube'),
    },
    analytics: { ...ANALYTICS_CONFIG, ...(incoming.analytics || {}) },
    workCategories: upgradeLegacyWorkCategories(incomingWorkCategories),
    caseStudies: sanitizeCaseStudies(
      upgradeLegacyCaseStudies(incoming.caseStudies, shouldUpgradeLegacyPortfolio),
      activeBlobUrls
    ),
  };
}

/**
 * Strips any ephemeral browser-local blob: URLs before persisting to cloud or server storage.
 */
function sanitizeForRemotePersistence(data: SiteData): SiteData {
  return hydrateSiteData(data, new Set<string>());
}

function readPublicLiveCache(): SiteData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUBLIC_LIVE_CACHE_KEY);
    if (!raw || !raw.trim().startsWith('{')) return null;
    const parsed = JSON.parse(raw) as Partial<SiteData>;
    if (!parsed?.hero || !Array.isArray(parsed?.caseStudies)) return null;
    return hydrateSiteData(parsed);
  } catch {
    return null;
  }
}

function writePublicLiveCache(data: SiteData): void {
  if (typeof window === 'undefined') return;
  try {
    safeSetLocalStorage(PUBLIC_LIVE_CACHE_KEY, JSON.stringify(sanitizeForRemotePersistence(data)));
  } catch {
    // ignore storage failures
  }
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
export type StorageBackend = 'supabase' | 'server';
export type ServerAuthMode = 'env' | 'claimed' | 'setup_required' | 'unknown';
export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
export type AdminAuthState =
  | 'checking-session'
  | 'unauthenticated'
  | 'checking-role'
  | 'access-denied'
  | 'authenticated-admin'
  | 'authentication-error';
export type UserRole = 'public' | 'admin';

export type EditorTab =
  | 'hero'
  | 'whoweare'
  | 'industries'
  | 'expertise'
  | 'work'
  | 'contact'
  | 'growth'
  | 'config'
  | 'media'
  | 'export';

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';

interface AuthResult {
  success: boolean;
  error?: string;
}

export interface DraftConflictState {
  message: string;
  remoteUpdatedAt: string | null;
  detectedAt: string;
}

interface ContentContextType {
  siteData: SiteData;
  storageBackend: StorageBackend;
  serverAuthMode: ServerAuthMode;
  adminEmail: string | null;
  authStatus: AuthStatus;
  adminAuthState: AdminAuthState;
  adminAuthError: string | null;
  sessionExpiredNotice: string | null;
  missingEnvVars: string[];
  userRole: UserRole;
  canUseEditor: boolean;
  isAuthorized: boolean;
  isInitialContentReady: boolean;
  isEditorOpen: boolean;
  isPasscodeModalOpen: boolean;
  isClickToEditActive: boolean;
  activeTab: EditorTab;
  previewDevice: PreviewDevice;
  editingProjectId: string | null;
  isDraft: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
  saveErrorMessage: string | null;
  draftConflict: DraftConflictState | null;
  lastSavedAt: Date | null;
  clearSessionExpiredNotice: () => void;
  dismissDraftConflict: () => void;
  reloadLatestDraft: () => Promise<{ success: boolean; message: string }>;
  overwriteRemoteDraftWithMine: () => Promise<{ success: boolean; message: string }>;
  // Controls
  openEditor: (tab?: EditorTab, projectId?: string | null) => void;
  closeEditor: () => void;
  toggleEditor: () => void;
  openPasscodeModal: () => void;
  closePasscodeModal: () => void;
  toggleClickToEdit: () => void;
  setActiveTab: (tab: EditorTab) => void;
  setPreviewDevice: (device: PreviewDevice) => void;
  setEditingProjectId: (id: string | null) => void;
  signInWithSupabase: (email: string, password: string) => Promise<AuthResult>;
  authorizePasscode: (passcode: string) => Promise<AuthResult>;
  setupAdminPasscode: (passcode: string) => Promise<AuthResult>;
  deauthorize: () => Promise<void>;
  getCmsAuthHeaders: () => Record<string, string>;
  // Updaters
  updateConfig: (patch: Partial<SiteConfig>) => void;
  updateHero: (patch: Partial<HeroContent>) => void;
  updateWhoWeAre: (patch: Partial<WhoWeAreContent>) => void;
  updateIndustries: (patch: Partial<IndustriesContent>) => void;
  updateExpertise: (patch: Partial<ExpertiseContent>) => void;
  updateWorkCategories: (categories: WorkCategory[]) => void;
  updateCaseStudies: (studies: CaseStudy[]) => void;
  updateSingleCaseStudy: (id: string, patch: Partial<CaseStudy>) => void;
  addCaseStudy: (study: CaseStudy) => void;
  deleteCaseStudy: (id: string) => void;
  duplicateCaseStudy: (id: string) => void;
  updateContact: (patch: Partial<ContactContent>) => void;
  updateSeo: (patch: Partial<SeoSettings>) => void;
  updateSocial: (patch: Partial<SocialProfiles>) => void;
  updateAnalytics: (patch: Partial<AnalyticsConfig>) => void;
  // History & Storage
  undo: () => void;
  redo: () => void;
  saveDraft: () => Promise<{ success: boolean; message: string }>;
  saveToServer: () => Promise<{ success: boolean; message: string }>;
  resetToDefaults: () => void;
  discardDraft: () => Promise<{ success: boolean; message: string }>;
  exportTypeScriptCode: () => string;
  exportJsonCode: () => string;
  importJsonCode: (jsonStr: string) => { success: boolean; error?: string };
  publishToCodebase: () => Promise<{ success: boolean; message: string; bytes?: number }>;
  saveProjectVideoBlob: (projectId: string, blob: Blob) => Promise<string>;
  syncWithCodebase: () => Promise<{ success: boolean; message: string }>;
}

const ContentContext = createContext<ContentContextType | null>(null);

export const ContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [storageBackend, setStorageBackend] = useState<StorageBackend>(() =>
    isSupabaseConfigured() ? 'supabase' : 'server'
  );

  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    isSupabaseConfigured() ? 'loading' : 'unauthenticated'
  );
  const [adminAuthState, setAdminAuthState] = useState<AdminAuthState>(() =>
    typeof window === 'undefined' ? 'unauthenticated' : 'checking-session'
  );
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>(() =>
    getMissingSupabaseEnvVars()
  );
  const [userRole, setUserRole] = useState<UserRole>('public');
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [serverAuthMode, setServerAuthMode] = useState<ServerAuthMode>('unknown');

  const clearSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  const canUseEditor =
    authStatus === 'authenticated' &&
    userRole === 'admin' &&
    adminAuthState === 'authenticated-admin';
  const isAuthorized = canUseEditor;

  const [initialCachedPublic] = useState<SiteData | null>(() => readPublicLiveCache());
  const [siteData, setSiteDataState] = useState<SiteData>(
    () => initialCachedPublic || DEFAULT_SITE_DATA
  );
  const [isInitialContentReady, setIsInitialContentReady] = useState<boolean>(
    () => Boolean(initialCachedPublic) || !isSupabaseConfigured()
  );
  const [publishedBaselineJson, setPublishedBaselineJson] = useState<string>(() =>
    initialCachedPublic ? JSON.stringify(initialCachedPublic) : DEFAULT_SITE_DATA_JSON
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [draftConflict, setDraftConflict] = useState<DraftConflictState | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const dismissDraftConflict = useCallback(() => {
    setDraftConflict(null);
  }, []);

  const [undoStack, setUndoStack] = useState<SiteData[]>([]);
  const [redoStack, setRedoStack] = useState<SiteData[]>([]);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
    return cleanPath === '/admin';
  });
  const [isClickToEditActive, setIsClickToEditActive] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<EditorTab>('hero');
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  const latestSiteDataRef = useRef<SiteData>(siteData);
  latestSiteDataRef.current = siteData;

  const isAuthorizedRef = useRef<boolean>(isAuthorized);
  isAuthorizedRef.current = isAuthorized;

  // Held strictly in JS memory — never persisted to localStorage
  const cmsSessionTokenRef = useRef<string | null>(null);
  const hasAuthoritativeRemoteRef = useRef<boolean>(false);
  const lastLocalEditTimestampRef = useRef<number>(0);
  const draftEditEpochRef = useRef<number>(0);
  const lastPublishedEpochRef = useRef<number>(-1);
  const remoteDraftUpdatedAtRef = useRef<string | null>(null);
  const remoteDraftHashRef = useRef<string | null>(null);
  const authoritativeLiveUpdatedAtRef = useRef<string | null>(null);
  const persistedDirtyBaselineRef = useRef<PersistedDraftBaseline | null>(null);
  const unresolvedConflictReasonRef = useRef<string | null>(null);
  const draftSaveQueueRef = useRef(createSerializedDraftQueue());
  const inFlightDraftSaveRef = useRef<Promise<{
    success: boolean;
    message: string;
    conflict?: boolean;
    draftUpdatedAt?: string | null;
    draftHash?: string | null;
  }> | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const createdBlobUrlsRef = useRef<Map<string, string>>(new Map());

  const clearDirtyBaselineStorage = useCallback(() => {
    persistedDirtyBaselineRef.current = null;
    try {
      localStorage.removeItem(DRAFT_BASELINE_META_KEY);
      localStorage.removeItem(LEGACY_BASELINE_UPDATED_AT_KEY);
    } catch {
      // ignore
    }
    void removeFromIndexedDB(DRAFT_BASELINE_META_KEY);
  }, []);

  const replaceDirtyBaseline = useCallback((baseline: PersistedDraftBaseline | null) => {
    const validated = validatePersistedDraftBaseline(baseline);
    persistedDirtyBaselineRef.current = validated;
    if (!validated) {
      try {
        localStorage.removeItem(DRAFT_BASELINE_META_KEY);
        localStorage.removeItem(LEGACY_BASELINE_UPDATED_AT_KEY);
      } catch {
        // ignore
      }
      void removeFromIndexedDB(DRAFT_BASELINE_META_KEY);
      return;
    }
    try {
      safeSetLocalStorage(DRAFT_BASELINE_META_KEY, serializePersistedDraftBaseline(validated));
      localStorage.removeItem(LEGACY_BASELINE_UPDATED_AT_KEY);
    } catch {
      // ignore
    }
    saveToIndexedDB(DRAFT_BASELINE_META_KEY, validated);
  }, []);

  const readPersistedDirtyBaseline = useCallback(async (): Promise<PersistedDraftBaseline | null> => {
    try {
      const fromLs = parsePersistedDraftBaseline(localStorage.getItem(DRAFT_BASELINE_META_KEY));
      if (fromLs) {
        return fromLs;
      }
    } catch {
      // ignore localStorage read errors
    }
    const fromIdb = await loadFromIndexedDB<unknown>(DRAFT_BASELINE_META_KEY);
    return validatePersistedDraftBaseline(fromIdb);
  }, []);

  const captureDirtyBaselineIfNeeded = useCallback(() => {
    if (persistedDirtyBaselineRef.current) {
      return;
    }
    try {
      const existingLs = parsePersistedDraftBaseline(localStorage.getItem(DRAFT_BASELINE_META_KEY));
      if (existingLs) {
        persistedDirtyBaselineRef.current = existingLs;
        return;
      }
    } catch {
      // ignore
    }

    if (remoteDraftUpdatedAtRef.current && remoteDraftHashRef.current) {
      replaceDirtyBaseline({
        origin: 'remote_draft',
        updatedAt: remoteDraftUpdatedAtRef.current,
        draftHash: remoteDraftHashRef.current,
      });
      return;
    }

    if (authoritativeLiveUpdatedAtRef.current) {
      replaceDirtyBaseline({
        origin: 'remote_live',
        updatedAt: authoritativeLiveUpdatedAtRef.current,
        draftHash: null,
      });
    }
  }, [replaceDirtyBaseline]);

  const blockIfUnresolvedConflict = useCallback((forceOverwrite = false): string | null => {
    const gate = evaluateDraftPersistenceGate({
      unresolvedConflictReason: unresolvedConflictReasonRef.current,
      forceOverwrite,
    });
    if (!gate.allowed) {
      setDraftConflict((prev) =>
        prev || {
          message: gate.message,
          remoteUpdatedAt: null,
          detectedAt: new Date().toISOString(),
        }
      );
      setSaveStatus('error');
      setSaveErrorMessage(gate.message);
      return gate.message;
    }
    return null;
  }, []);

  const getActiveBlobUrlSet = useCallback(() => {
    return new Set<string>(createdBlobUrlsRef.current.values());
  }, []);

  const cancelPendingAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingAutoSave();
      for (const blobUrl of createdBlobUrlsRef.current.values()) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      }
      createdBlobUrlsRef.current.clear();
    };
  }, [cancelPendingAutoSave]);

  const getCmsAuthHeaders = useCallback((): Record<string, string> => {
    if (!cmsSessionTokenRef.current) return {};
    return {
      Authorization: `Bearer ${cmsSessionTokenRef.current}`,
    };
  }, []);

  const isDraft = useMemo(() => {
    try {
      return JSON.stringify(siteData) !== publishedBaselineJson;
    } catch {
      return false;
    }
  }, [siteData, publishedBaselineJson]);

  const isDraftRef = useRef<boolean>(isDraft);
  isDraftRef.current = isDraft;

  // Verify whether current Supabase user holds admin role in public.profiles or public.cms_admins
  const verifySupabaseAdminUser = useCallback(
    async (
      email?: string | null,
      userId?: string | null
    ): Promise<{ authorized: boolean; error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase || (!email && !userId)) {
        return { authorized: false, error: 'Missing authenticated administrator session.' };
      }

      try {
        // Primary check: SECURITY DEFINER function is_cms_admin() (covers public.profiles + public.cms_admins)
        const { data: rpcIsAdmin, error: rpcError } = await supabase.rpc('is_cms_admin');
        if (!rpcError && typeof rpcIsAdmin === 'boolean') {
          if (rpcIsAdmin) {
            return { authorized: true };
          }
          return {
            authorized: false,
            error: 'Your account does not have administrator permissions for this CMS.',
          };
        }

        // Secondary check: public.profiles role = 'admin'
        if (userId) {
          const { data: profileData, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', userId)
            .maybeSingle();

          if (!profileError && profileData?.role === 'admin') {
            return { authorized: true };
          }
        }

        // Fallback check: exact lowercase match in public.cms_admins (never wildcard ilike)
        if (email) {
          const { data, error } = await supabase
            .from('cms_admins')
            .select('email')
            .eq('email', email.trim().toLowerCase())
            .maybeSingle();

          if (!error && data?.email) {
            return { authorized: true };
          }
          if (error && error.code === '42501') {
            return {
              authorized: false,
              error: 'Database security policies need to be applied before verification.',
            };
          }
        }

        return {
          authorized: false,
          error: 'Your account does not have administrator permissions for this CMS.',
        };
      } catch {
        return {
          authorized: false,
          error: 'Unable to verify administrator privileges.',
        };
      }
    },
    []
  );

  const intentionalSignOutRef = useRef<boolean>(false);

  const refreshRuntimeConfigAndAuth = useCallback(async () => {
    const hasSupabase = await hydrateSupabaseFromRuntimeConfig();
    setMissingEnvVars(getMissingSupabaseEnvVars());
    if (hasSupabase) {
      setStorageBackend('supabase');
      setAdminAuthError(null);
      return;
    }

    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error('Auth API unavailable');
      }
      const json = await res.json();
      if (json?.mode === 'env' || json?.mode === 'claimed' || json?.mode === 'setup_required') {
        setServerAuthMode(json.mode);
      }
      setAdminAuthError(null);
      if (cmsSessionTokenRef.current && isAuthorizedRef.current) {
        setAdminAuthState('authenticated-admin');
      } else {
        isAuthorizedRef.current = false;
        setAuthStatus('unauthenticated');
        setAdminAuthState('unauthenticated');
        setUserRole('public');
        setAdminEmail(null);
      }
    } catch {
      setServerAuthMode('unknown');
      if (!cmsSessionTokenRef.current) {
        isAuthorizedRef.current = false;
        setAuthStatus('unauthenticated');
        setUserRole('public');
        setAdminEmail(null);
        const missing = getMissingSupabaseEnvVars();
        setMissingEnvVars(missing);
        setAdminAuthState('authentication-error');
        setAdminAuthError(
          missing.length > 0
            ? `Required configuration missing: ${missing.join(', ')}`
            : 'Unable to reach authentication service.'
        );
      }
    }
  }, []);

  // Hydrate runtime Supabase config on mount (for AI Studio Secrets)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    void refreshRuntimeConfigAndAuth();
  }, [refreshRuntimeConfigAndAuth]);

  // Re-check auth mode & config whenever login gate is active
  useEffect(() => {
    if (typeof window === 'undefined' || !isPasscodeModalOpen) return;
    void refreshRuntimeConfigAndAuth();
  }, [isPasscodeModalOpen, refreshRuntimeConfigAndAuth]);

  // Auth initialization (Supabase Auth listener or Local Server /api/auth/status)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let isMounted = true;

    if (storageBackend === 'supabase') {
      const supabase = getSupabaseClient();
      if (!supabase) {
        isAuthorizedRef.current = false;
        setAuthStatus('unauthenticated');
        setAdminAuthState('authentication-error');
        setAdminAuthError('Supabase configuration unavailable.');
        setUserRole('public');
        return;
      }

      const syncSession = async (session: any, authEvent?: string) => {
        if (!isMounted) return;
        const wasAuthorized = isAuthorizedRef.current;
        const email = session?.user?.email || null;
        const userId = session?.user?.id || null;

        if (session && (email || userId)) {
          setAdminAuthState('checking-role');
          setAdminAuthError(null);
          const check = await verifySupabaseAdminUser(email, userId);
          if (!isMounted) return;
          if (check.authorized) {
            intentionalSignOutRef.current = false;
            setSessionExpiredNotice(null);
            isAuthorizedRef.current = true;
            setAuthStatus('authenticated');
            setAdminAuthState('authenticated-admin');
            setUserRole('admin');
            setAdminEmail(email);
          } else {
            isAuthorizedRef.current = false;
            setAuthStatus('unauthenticated');
            setAdminAuthState('access-denied');
            setAdminAuthError(
              check.error || 'Access Denied: administrator privileges required.'
            );
            setUserRole('public');
            setAdminEmail(email);
            setIsEditorOpen(false);
            setIsClickToEditActive(false);
            setEditingProjectId(null);
            cancelPendingAutoSave();
          }
        } else {
          if (
            wasAuthorized &&
            !intentionalSignOutRef.current &&
            (authEvent === 'SIGNED_OUT' || authEvent === 'TOKEN_REFRESHED' || !session)
          ) {
            setSessionExpiredNotice(
              'Your administrator session has expired. Please sign in again.'
            );
          }
          intentionalSignOutRef.current = false;
          isAuthorizedRef.current = false;
          setAuthStatus('unauthenticated');
          setAdminAuthState('unauthenticated');
          setAdminAuthError(null);
          setUserRole('public');
          setAdminEmail(null);
          setIsEditorOpen(false);
          setIsClickToEditActive(false);
          setEditingProjectId(null);
          cancelPendingAutoSave();
        }
      };

      setAdminAuthState('checking-session');
      supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (!isMounted) return;
          if (error) {
            isAuthorizedRef.current = false;
            setAuthStatus('unauthenticated');
            setAdminAuthState('authentication-error');
            setAdminAuthError('Unable to verify administrator session.');
            setUserRole('public');
            return;
          }
          void syncSession(data.session);
        })
        .catch(() => {
          if (!isMounted) return;
          isAuthorizedRef.current = false;
          setAuthStatus('unauthenticated');
          setAdminAuthState('authentication-error');
          setAdminAuthError('Network error while checking administrator session.');
          setUserRole('public');
        });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        void syncSession(session, event);
      });

      return () => {
        isMounted = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      isMounted = false;
    };
  }, [storageBackend, verifySupabaseAdminUser, cancelPendingAutoSave]);

  // Recover any offline IndexedDB video blobs for local unsaved drafts
  const rehydrateOfflineVideoBlobs = useCallback(async (candidate: SiteData): Promise<SiteData> => {
    let changed = false;
    const updatedStudies = await Promise.all(
      candidate.caseStudies.map(async (proj) => {
        if (proj.hasVideo && isEphemeralBlobUrl(proj.videoUrl)) {
          const blob = await loadVideoBlob(`video_blob_${proj.id}`);
          if (blob) {
            const freshUrl = URL.createObjectURL(blob);
            createdBlobUrlsRef.current.set(proj.id, freshUrl);
            changed = true;
            return { ...proj, videoUrl: freshUrl };
          }
        }
        return proj;
      })
    );
    if (!changed) return candidate;
    return { ...candidate, caseStudies: updatedStudies };
  }, []);

  // 1. Authoritative Initial Hydration (Supabase Postgres -> Local Express -> Built-in Defaults)
  // Public visitors never hydrate unpublished local IndexedDB/localStorage drafts.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let isMounted = true;

    const failsafeTimer = setTimeout(() => {
      if (isMounted) setIsInitialContentReady(true);
    }, 1800);

    async function hydrateInitialContent() {
      try {
        // Path A: Supabase Postgres (Production Cloudflare Pages & multi-device)
        if (storageBackend === 'supabase') {
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              const { data: row, error } = await supabase
                .from('site_content')
                .select('data, updated_at')
                .eq('id', SUPABASE_SITE_ROW_ID)
                .maybeSingle();

              if (error) {
                console.warn('Supabase site_content hydration warning:', error.code, error.message);
                if (error.code === '42501' && isMounted) {
                  setSaveErrorMessage(
                    'Supabase table permissions missing (42501). Run updated supabase/schema.sql in Supabase SQL Editor.'
                  );
                }
              } else if (row?.data && isMounted) {
                const hydrated = hydrateSiteData(row.data as Partial<SiteData>);
                hasAuthoritativeRemoteRef.current = true;
                writePublicLiveCache(hydrated);
                if (typeof row.updated_at === 'string' && row.updated_at.trim()) {
                  authoritativeLiveUpdatedAtRef.current = row.updated_at.trim();
                }
                setSiteDataState(hydrated);
                setPublishedBaselineJson(JSON.stringify(hydrated));
                setSaveStatus('saved');
                setLastSavedAt(row.updated_at ? new Date(row.updated_at) : new Date());
                return;
              }
            } catch (err) {
              console.warn('Supabase content hydration unavailable:', err);
            }
          }
        } else {
          // Path B: Local Express Server
          try {
            const res = await fetch('/api/content');
            if (res.ok) {
              const json = await res.json();
              if (json && json.data && isMounted) {
                const hydrated = hydrateSiteData(json.data);
                hasAuthoritativeRemoteRef.current = true;
                writePublicLiveCache(hydrated);
                const liveUpdatedAt =
                  typeof json.updatedAt === 'string' && json.updatedAt.trim()
                    ? json.updatedAt.trim()
                    : typeof json.savedAt === 'string' && json.savedAt.trim()
                      ? json.savedAt.trim()
                      : null;
                if (liveUpdatedAt) {
                  authoritativeLiveUpdatedAtRef.current = liveUpdatedAt;
                }
                setSiteDataState(hydrated);
                setPublishedBaselineJson(JSON.stringify(hydrated));
                setSaveStatus('saved');
                setLastSavedAt(liveUpdatedAt ? new Date(liveUpdatedAt) : new Date());
                return;
              }
            }
          } catch (err) {
            console.warn('Initial server fetch not available:', err);
          }
        }

        if (isMounted && !hasAuthoritativeRemoteRef.current && !initialCachedPublic) {
          hasAuthoritativeRemoteRef.current = false;
          setSiteDataState(DEFAULT_SITE_DATA);
          setPublishedBaselineJson(DEFAULT_SITE_DATA_JSON);
        }
      } finally {
        clearTimeout(failsafeTimer);
        if (isMounted) {
          setIsInitialContentReady(true);
        }
      }
    }

    hydrateInitialContent();

    return () => {
      isMounted = false;
      clearTimeout(failsafeTimer);
    };
  }, [storageBackend, initialCachedPublic]);

  // 1b. Authorized Admin Draft Recovery (local unsaved draft OR remote Supabase/Express draft)
  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthorized) return;
    let isMounted = true;

    async function recoverAuthorizedAdminDraft() {
      try {
        let hasDirtyLocalDraft = false;
        try {
          hasDirtyLocalDraft = localStorage.getItem(DRAFT_DIRTY_FLAG_KEY) === 'true';
        } catch {
          hasDirtyLocalDraft = false;
        }

        const [idbDraft, localBaseline] = await Promise.all([
          loadFromIndexedDB<SiteData>(DRAFT_STORAGE_KEY),
          hasDirtyLocalDraft ? readPersistedDirtyBaseline() : Promise.resolve(null),
        ]);
        const recoveredLocal =
          idbDraft && idbDraft.caseStudies ? await rehydrateOfflineVideoBlobs(idbDraft) : null;

        let rpcSucceeded = false;
        let rpcErrorMessage: string | null = null;
        let remoteState: {
          has_draft?: boolean;
          data?: Partial<SiteData> | null;
          updated_at?: string | null;
          draft_hash?: string | null;
        } | null = null;
        let remoteLiveUpdatedAt: string | null = null;

        if (storageBackend === 'supabase') {
          const supabase = getSupabaseClient();
          if (supabase) {
            const [{ data: statePayload, error: stateErr }, { data: liveRow }] = await Promise.all([
              supabase.rpc('get_site_content_draft_state'),
              supabase
                .from('site_content')
                .select('updated_at')
                .eq('id', SUPABASE_SITE_ROW_ID)
                .maybeSingle(),
            ]);

            remoteLiveUpdatedAt =
              typeof liveRow?.updated_at === 'string' && liveRow.updated_at.trim()
                ? liveRow.updated_at.trim()
                : null;
            if (remoteLiveUpdatedAt) {
              authoritativeLiveUpdatedAtRef.current = remoteLiveUpdatedAt;
            }

            if (!stateErr && statePayload && typeof statePayload === 'object') {
              rpcSucceeded = true;
              remoteState = statePayload as typeof remoteState;
            } else {
              rpcSucceeded = false;
              rpcErrorMessage =
                stateErr?.message ||
                'Authoritative draft concurrency metadata could not be verified.';
            }
          }
        } else {
          const [draftRes, liveRes] = await Promise.all([
            fetch('/api/draft', {
              cache: 'no-store',
              headers: { ...getCmsAuthHeaders() },
            }),
            fetch('/api/content', { cache: 'no-store' }).catch(() => null),
          ]);

          if (liveRes && liveRes.ok) {
            const liveJson = await liveRes.json().catch(() => null);
            const liveTs =
              typeof liveJson?.updatedAt === 'string' && liveJson.updatedAt.trim()
                ? liveJson.updatedAt.trim()
                : null;
            if (liveTs) {
              remoteLiveUpdatedAt = liveTs;
              authoritativeLiveUpdatedAtRef.current = liveTs;
            }
          }

          if (draftRes.ok) {
            const json = await draftRes.json();
            rpcSucceeded = true;
            remoteState = {
              has_draft: Boolean(json?.hasDraft && json?.data),
              data: json?.data || null,
              updated_at: json?.updatedAt || null,
              draft_hash: json?.draftHash || null,
            };
          } else {
            rpcSucceeded = false;
            rpcErrorMessage = `Unable to load draft metadata (HTTP ${draftRes.status}).`;
          }
        }

        if (!isMounted) return;

        const resolution = resolveAuthorizedDraftRecovery<Partial<SiteData>>({
          storageBackend,
          rpcSucceeded,
          rpcErrorMessage,
          remoteState,
          remoteLiveUpdatedAt,
          local: {
            hasDirtyLocalDraft: Boolean(hasDirtyLocalDraft && recoveredLocal),
            localData: recoveredLocal,
            baseline: localBaseline,
          },
        });

        if (resolution.action === 'error') {
          remoteDraftUpdatedAtRef.current = null;
          remoteDraftHashRef.current = null;
          persistedDirtyBaselineRef.current = localBaseline;
          if (hasDirtyLocalDraft && recoveredLocal) {
            unresolvedConflictReasonRef.current = resolution.reason;
          }
          setSaveStatus('error');
          setSaveErrorMessage(resolution.reason);
          return;
        }

        if (resolution.action === 'conflict') {
          // Preserve ONLY the local draft's original OCC baseline if it came from remote_draft;
          // NEVER adopt the conflicting remote revision's hash/timestamp onto stale local content.
          if (localBaseline?.origin === 'remote_draft') {
            remoteDraftUpdatedAtRef.current = localBaseline.updatedAt;
            remoteDraftHashRef.current = localBaseline.draftHash;
          } else {
            remoteDraftUpdatedAtRef.current = null;
            remoteDraftHashRef.current = null;
          }
          persistedDirtyBaselineRef.current = localBaseline;
          unresolvedConflictReasonRef.current = resolution.reason;
          setDraftConflict({
            message: resolution.reason,
            remoteUpdatedAt: resolution.conflictRemoteUpdatedAt,
            detectedAt: new Date().toISOString(),
          });
          setSaveStatus('error');
          setSaveErrorMessage(resolution.reason);
          if (recoveredLocal) {
            setSiteDataState(hydrateSiteData(recoveredLocal, getActiveBlobUrlSet()));
          }
          return;
        }

        if (resolution.action === 'restore_local_dirty') {
          unresolvedConflictReasonRef.current = null;
          replaceDirtyBaseline(resolution.baseline);
          remoteDraftUpdatedAtRef.current = resolution.remoteUpdatedAt;
          remoteDraftHashRef.current = resolution.remoteDraftHash;
          setDraftConflict(null);
          setSaveErrorMessage(null);
          setSiteDataState(
            hydrateSiteData(resolution.data as Partial<SiteData>, getActiveBlobUrlSet())
          );
          setSaveStatus('saved');
          return;
        }

        if (resolution.action === 'restore_remote_draft') {
          const hydratedDraft = hydrateSiteData(resolution.data as Partial<SiteData>);
          unresolvedConflictReasonRef.current = null;
          clearDirtyBaselineStorage();
          try {
            localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
          } catch {
            // ignore
          }
          remoteDraftUpdatedAtRef.current = resolution.remoteUpdatedAt;
          remoteDraftHashRef.current = resolution.remoteDraftHash;
          setSiteDataState(hydratedDraft);
          setSaveStatus('saved');
          setSaveErrorMessage(null);
          setDraftConflict(null);
          setLastSavedAt(new Date(resolution.remoteUpdatedAt));
          return;
        }

        unresolvedConflictReasonRef.current = null;
        remoteDraftUpdatedAtRef.current = null;
        remoteDraftHashRef.current = null;
        setDraftConflict(null);
        if (!hasDirtyLocalDraft) {
          clearDirtyBaselineStorage();
        }
        if (!hasAuthoritativeRemoteRef.current && recoveredLocal) {
          setSiteDataState(hydrateSiteData(recoveredLocal, getActiveBlobUrlSet()));
        }
      } catch (e) {
        console.warn('Authorized admin draft recovery error:', e);
      }
    }

    void recoverAuthorizedAdminDraft();

    return () => {
      isMounted = false;
    };
  }, [
    isAuthorized,
    storageBackend,
    rehydrateOfflineVideoBlobs,
    getActiveBlobUrlSet,
    getCmsAuthHeaders,
    readPersistedDirtyBaseline,
    replaceDirtyBaseline,
    clearDirtyBaselineStorage,
  ]);

  // 2. Real-Time Cross-Device Sync (Supabase Realtime or Local Server SSE)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (storageBackend === 'supabase') {
      const supabase = getSupabaseClient();
      if (!supabase) return;

      const channel = supabase
        .channel('sgs-site-content-live')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'site_content',
            filter: `id=eq.${SUPABASE_SITE_ROW_ID}`,
          },
          (payload) => {
            const nextRow = payload.new as { data?: Partial<SiteData>; updated_at?: string } | null;
            if (!nextRow?.data) return;
            const incomingTs = nextRow.updated_at ? Date.parse(nextRow.updated_at) : Date.now();
            if (
              autoSaveTimerRef.current === null &&
              !isDraftRef.current &&
              incomingTs > lastLocalEditTimestampRef.current + 2000
            ) {
              const synced = hydrateSiteData(nextRow.data);
              hasAuthoritativeRemoteRef.current = true;
              latestSiteDataRef.current = synced;
              writePublicLiveCache(synced);
              setSiteDataState(synced);
              setPublishedBaselineJson(JSON.stringify(synced));
              setSaveStatus('saved');
              setLastSavedAt(new Date(incomingTs));
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }

    // Local Express SSE stream
    let evtSource: EventSource | null = null;
    try {
      evtSource = new EventSource('/api/content/stream');
      evtSource.onmessage = (event) => {
        try {
          if (!event.data || typeof event.data !== 'string') return;
          const trimmed = event.data.trim();
          if (!trimmed.startsWith('{')) return;
          const parsed = JSON.parse(trimmed);
          if ((parsed.type === 'init' || parsed.type === 'content_update') && parsed.data) {
            const incomingTimestamp = parsed.timestamp || 0;
            if (
              autoSaveTimerRef.current === null &&
              !isDraftRef.current &&
              incomingTimestamp > lastLocalEditTimestampRef.current + 2000
            ) {
              const synced = hydrateSiteData(parsed.data);
              hasAuthoritativeRemoteRef.current = true;
              latestSiteDataRef.current = synced;
              writePublicLiveCache(synced);
              setSiteDataState(synced);
              setPublishedBaselineJson(JSON.stringify(synced));
              setSaveStatus('saved');
              setLastSavedAt(new Date(incomingTimestamp));
            }
          }
        } catch (e) {
          console.warn('SSE message parse error:', e);
        }
      };
    } catch (err) {
      console.warn('SSE connection unavailable:', err);
    }

    return () => {
      if (evtSource) {
        evtSource.close();
      }
    };
  }, [storageBackend]);

  // 3. Authoritative Remote Persistence (Supabase Postgres or Local Express)
  const saveToServer = useCallback(
    async (
      overrideData?: SiteData
    ): Promise<{ success: boolean; message: string; liveUpdatedAt?: string | null }> => {
      if (!isAuthorizedRef.current) {
        return { success: false, message: 'Administrator authentication required.' };
      }

      const conflictMessage = blockIfUnresolvedConflict(false);
      if (conflictMessage) {
        return { success: false, message: conflictMessage };
      }

      const rawSnapshot = overrideData || latestSiteDataRef.current;
      const cleanSnapshot = sanitizeForRemotePersistence(rawSnapshot);
      setSaveStatus('saving');
      setSaveErrorMessage(null);

      // Path A: Supabase Postgres Persistence
      // Production & Supabase mode must NEVER write directly to site_content('live'),
      // bypassing publish_site_content_draft (draft locking, hash verification & version archive).
      if (storageBackend === 'supabase') {
        setSaveStatus('error');
        const blockedMsg =
          'Direct live table writes are disabled in Supabase mode. Use Publish Live (publish_site_content_draft) instead.';
        setSaveErrorMessage(blockedMsg);
        return { success: false, message: blockedMsg };
      }

      // Path B: Local Express Server
      try {
        lastLocalEditTimestampRef.current = Date.now();
        const res = await fetch('/api/content', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getCmsAuthHeaders(),
          },
          body: JSON.stringify({ content: cleanSnapshot }),
        });

        if (res.ok) {
          const json = await res.json().catch(() => null);
          const nowIso =
            (typeof json?.updatedAt === 'string' && json.updatedAt.trim()) ||
            (typeof json?.savedAt === 'string' && json.savedAt.trim()) ||
            new Date().toISOString();
          lastLocalEditTimestampRef.current = Date.now();
          hasAuthoritativeRemoteRef.current = true;
          authoritativeLiveUpdatedAtRef.current = nowIso;
          unresolvedConflictReasonRef.current = null;
          clearDirtyBaselineStorage();
          setDraftConflict(null);
          writePublicLiveCache(cleanSnapshot);
          setPublishedBaselineJson(JSON.stringify(cleanSnapshot));
          setSaveStatus('saved');
          setLastSavedAt(new Date(nowIso));
          try {
            localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
          } catch {
            // ignore
          }
          safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(cleanSnapshot));
          saveToIndexedDB(DRAFT_STORAGE_KEY, cleanSnapshot);
          return { success: true, message: 'Saved to local Express server', liveUpdatedAt: nowIso };
        }

        const errData = await res.json().catch(() => null);
        const msg =
          errData?.error ||
          (res.status === 404
            ? 'Static host detected — connect Supabase to persist changes globally.'
            : `Save failed (HTTP ${res.status})`);
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
        return { success: false, message: msg };
      } catch (err: any) {
        const msg = err?.message || 'Network error saving content';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
        return { success: false, message: msg };
      }
    },
    [storageBackend, getCmsAuthHeaders, blockIfUnresolvedConflict, clearDirtyBaselineStorage]
  );

  const isPublishingRef = useRef<boolean>(false);

  // 3b. Serialized Draft Persistence (saves working draft privately without altering public live visitors)
  const saveDraftToRemote = useCallback(
    async (
      overrideData?: SiteData,
      options?: { fromPublish?: boolean; epoch?: number; forceOverwrite?: boolean }
    ): Promise<{
      success: boolean;
      message: string;
      conflict?: boolean;
      draftUpdatedAt?: string | null;
      draftHash?: string | null;
    }> => {
      if (!isAuthorizedRef.current) {
        return { success: false, message: 'Administrator authentication required.' };
      }

      const preQueueConflict = blockIfUnresolvedConflict(Boolean(options?.forceOverwrite));
      if (preQueueConflict) {
        return { success: false, conflict: true, message: preQueueConflict };
      }

      const callEpoch = options?.epoch ?? draftEditEpochRef.current;
      if (
        !options?.fromPublish &&
        !options?.forceOverwrite &&
        (isPublishingRef.current || callEpoch <= lastPublishedEpochRef.current)
      ) {
        return {
          success: true,
          message: 'Skipped superseded background autosave.',
          draftUpdatedAt: remoteDraftUpdatedAtRef.current,
          draftHash: remoteDraftHashRef.current,
        };
      }

      const runSave = async (): Promise<{
        success: boolean;
        message: string;
        conflict?: boolean;
        draftUpdatedAt?: string | null;
        draftHash?: string | null;
      }> => {
        const inQueueConflict = blockIfUnresolvedConflict(Boolean(options?.forceOverwrite));
        if (inQueueConflict) {
          return { success: false, conflict: true, message: inQueueConflict };
        }

        // Re-check queue ordering inside serialized execution so stale autosaves never overwrite newer edits or published live snapshots
        if (
          !options?.fromPublish &&
          !options?.forceOverwrite &&
          (isPublishingRef.current ||
            callEpoch <= lastPublishedEpochRef.current ||
            callEpoch < draftEditEpochRef.current)
        ) {
          return {
            success: true,
            message: 'Skipped superseded background autosave.',
            draftUpdatedAt: remoteDraftUpdatedAtRef.current,
            draftHash: remoteDraftHashRef.current,
          };
        }

        const rawSnapshot = overrideData || latestSiteDataRef.current;
        const cleanSnapshot = sanitizeForRemotePersistence(rawSnapshot);
        setSaveStatus('saving');
        setSaveErrorMessage(null);

        captureDirtyBaselineIfNeeded();
        safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
        saveToIndexedDB(DRAFT_STORAGE_KEY, rawSnapshot);
        safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(cleanSnapshot));

        if (storageBackend === 'supabase') {
          const supabase = getSupabaseClient();
          if (!supabase) {
            setSaveStatus('error');
            setSaveErrorMessage('Supabase client not configured.');
            return { success: false, message: 'Supabase client not configured.' };
          }

          const { data: sessionData } = await supabase.auth.getSession();
          const sessionEmail = sessionData.session?.user?.email || null;
          const sessionUserId = sessionData.session?.user?.id || null;
          if (!sessionData.session || (!sessionEmail && !sessionUserId)) {
            setSaveStatus('error');
            setSaveErrorMessage('Session expired. Sign in again to save draft.');
            return { success: false, message: 'Session expired. Please sign in again.' };
          }

          if (
            !options?.fromPublish &&
            !options?.forceOverwrite &&
            (isPublishingRef.current ||
              callEpoch <= lastPublishedEpochRef.current ||
              callEpoch < draftEditEpochRef.current)
          ) {
            return {
              success: true,
              message: 'Skipped superseded background autosave.',
              draftUpdatedAt: remoteDraftUpdatedAtRef.current,
              draftHash: remoteDraftHashRef.current,
            };
          }

          let authoritativeUpdatedAt: string | null = null;
          let authoritativeDraftHash: string | null = null;
          let draftRpcMissing = false;

          let { data: rpcPayload, error: rpcError } = await supabase.rpc('save_site_content_draft', {
            next_data: cleanSnapshot,
            expected_draft_updated_at: remoteDraftUpdatedAtRef.current,
            expected_draft_hash: remoteDraftHashRef.current,
            force_overwrite: Boolean(options?.forceOverwrite),
          });

          // Controlled rolling fallback ONLY in non-production environments if 4-arg Phase 3 OCC signature is not yet applied on DB
          if (
            !import.meta.env.PROD &&
            rpcError &&
            !isDraftConflictRpcError(rpcError) &&
            (rpcError.code === 'PGRST202' ||
              rpcError.code === '42883' ||
              ((rpcError.message || '').toLowerCase().includes('save_site_content_draft') &&
                (rpcError.message || '').toLowerCase().includes('could not find')))
          ) {
            const legacySave = await supabase.rpc('save_site_content_draft', {
              next_data: cleanSnapshot,
            });
            rpcPayload = legacySave.data;
            rpcError = legacySave.error;
          }

          if (!rpcError && rpcPayload && typeof rpcPayload === 'object') {
            const parsed = rpcPayload as { updated_at?: string; draft_hash?: string | null };
            authoritativeUpdatedAt = parsed.updated_at || null;
            authoritativeDraftHash = parsed.draft_hash ?? null;
          } else if (rpcError) {
            if (isDraftConflictRpcError(rpcError)) {
              const conflictMsg =
                rpcError.message ||
                'Another administrator session saved a newer remote draft. Your local draft is preserved safely.';
              unresolvedConflictReasonRef.current = conflictMsg;
              setDraftConflict({
                message: conflictMsg,
                remoteUpdatedAt: null,
                detectedAt: new Date().toISOString(),
              });
              setSaveStatus('error');
              setSaveErrorMessage(conflictMsg);
              return { success: false, conflict: true, message: conflictMsg };
            }

            const msg = (rpcError.message || '').toLowerCase();
            if (
              rpcError.code === 'PGRST202' ||
              rpcError.code === '42883' ||
              (msg.includes('save_site_content_draft') && msg.includes('could not find'))
            ) {
              draftRpcMissing = true;
            } else {
              const friendlyError =
                rpcError.code === '42501'
                  ? 'Database permission denied (42501). Run updated supabase/schema.sql in Supabase SQL Editor.'
                  : rpcError.message;
              setSaveStatus('error');
              setSaveErrorMessage(friendlyError);
              return { success: false, message: `Draft save failed: ${friendlyError}` };
            }
          } else {
            draftRpcMissing = true;
          }

          if (draftRpcMissing) {
            setSaveStatus('error');
            const missingRpcMsg =
              'Authoritative save_site_content_draft RPC is missing on Supabase. Apply the latest SQL migration before saving or publishing.';
            setSaveErrorMessage(missingRpcMsg);
            return { success: false, message: missingRpcMsg };
          }

          unresolvedConflictReasonRef.current = null;
          remoteDraftUpdatedAtRef.current = authoritativeUpdatedAt;
          remoteDraftHashRef.current = authoritativeDraftHash;
          setDraftConflict(null);

          // If a newer local edit happened while this save was in flight, anchor the dirty local baseline to the newly saved remote revision
          if (callEpoch >= draftEditEpochRef.current || options?.forceOverwrite) {
            clearDirtyBaselineStorage();
            try {
              localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
            } catch {
              // ignore
            }
            setSaveStatus('saved');
            if (authoritativeUpdatedAt) {
              setLastSavedAt(new Date(authoritativeUpdatedAt));
            }
          } else if (authoritativeUpdatedAt && authoritativeDraftHash) {
            replaceDirtyBaseline({
              origin: 'remote_draft',
              updatedAt: authoritativeUpdatedAt,
              draftHash: authoritativeDraftHash,
            });
          }
          return {
            success: true,
            message: 'Draft saved privately (live site unchanged until published)',
            draftUpdatedAt: authoritativeUpdatedAt,
            draftHash: authoritativeDraftHash,
          };
        }

        try {
          if (
            !options?.fromPublish &&
            !options?.forceOverwrite &&
            (isPublishingRef.current ||
              callEpoch <= lastPublishedEpochRef.current ||
              callEpoch < draftEditEpochRef.current)
          ) {
            return {
              success: true,
              message: 'Skipped superseded background autosave.',
              draftUpdatedAt: remoteDraftUpdatedAtRef.current,
              draftHash: remoteDraftHashRef.current,
            };
          }

          const res = await fetch('/api/draft', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getCmsAuthHeaders(),
            },
            body: JSON.stringify({
              data: cleanSnapshot,
              expectedUpdatedAt: remoteDraftUpdatedAtRef.current,
              expectedDraftHash: remoteDraftHashRef.current,
              forceOverwrite: Boolean(options?.forceOverwrite),
            }),
          });

          if (res.ok) {
            const json = await res.json().catch(() => null);
            const updatedAt = json?.updatedAt || new Date().toISOString();
            const draftHash = typeof json?.draftHash === 'string' ? json.draftHash : null;
            unresolvedConflictReasonRef.current = null;
            remoteDraftUpdatedAtRef.current = updatedAt;
            remoteDraftHashRef.current = draftHash;
            setDraftConflict(null);

            if (callEpoch >= draftEditEpochRef.current || options?.forceOverwrite) {
              clearDirtyBaselineStorage();
              try {
                localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
              } catch {
                // ignore
              }
              setSaveStatus('saved');
              setLastSavedAt(new Date(updatedAt));
            } else if (updatedAt && draftHash) {
              replaceDirtyBaseline({
                origin: 'remote_draft',
                updatedAt,
                draftHash,
              });
            }
            return {
              success: true,
              message: 'Draft saved privately (live site unchanged until published)',
              draftUpdatedAt: updatedAt,
              draftHash,
            };
          }

          const errData = await res.json().catch(() => null);
          const msg = errData?.error || `Draft save failed (HTTP ${res.status})`;
          if (res.status === 409) {
            unresolvedConflictReasonRef.current = msg;
            setDraftConflict({
              message: msg,
              remoteUpdatedAt:
                typeof errData?.remoteUpdatedAt === 'string' ? errData.remoteUpdatedAt : null,
              detectedAt: new Date().toISOString(),
            });
          }
          setSaveStatus('error');
          setSaveErrorMessage(msg);
          return { success: false, conflict: res.status === 409, message: msg };
        } catch (err: any) {
          const msg = err?.message || 'Network error saving draft';
          setSaveStatus('error');
          setSaveErrorMessage(msg);
          return { success: false, message: msg };
        }
      };

      const queuedPromise = draftSaveQueueRef.current.enqueue(runSave);
      inFlightDraftSaveRef.current = queuedPromise;
      try {
        return await queuedPromise;
      } finally {
        if (inFlightDraftSaveRef.current === queuedPromise) {
          inFlightDraftSaveRef.current = null;
        }
      }
    },
    [
      storageBackend,
      getCmsAuthHeaders,
      blockIfUnresolvedConflict,
      captureDirtyBaselineIfNeeded,
      clearDirtyBaselineStorage,
      replaceDirtyBaseline,
    ]
  );

  const persistSnapshot = useCallback(
    (snapshot: SiteData) => {
      if (!isAuthorizedRef.current) return;
      cancelPendingAutoSave();
      captureDirtyBaselineIfNeeded();
      draftEditEpochRef.current += 1;
      const editEpoch = draftEditEpochRef.current;
      lastLocalEditTimestampRef.current = Date.now();
      latestSiteDataRef.current = snapshot;
      setSiteDataState(snapshot);
      safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
      saveToIndexedDB(DRAFT_STORAGE_KEY, snapshot);
      safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
      if (blockIfUnresolvedConflict(false)) {
        return;
      }
      void saveDraftToRemote(snapshot, { epoch: editEpoch });
    },
    [
      cancelPendingAutoSave,
      captureDirtyBaselineIfNeeded,
      blockIfUnresolvedConflict,
      saveDraftToRemote,
    ]
  );

  // 4. State mutation handler with Undo/Redo & Debounced Private Draft Auto-Save
  const pushState = useCallback(
    (newState: SiteData) => {
      if (!isAuthorizedRef.current) return;
      captureDirtyBaselineIfNeeded();
      const previous = latestSiteDataRef.current;
      draftEditEpochRef.current += 1;
      const editEpoch = draftEditEpochRef.current;
      lastLocalEditTimestampRef.current = Date.now();
      latestSiteDataRef.current = newState;
      setUndoStack((prev) => [...prev.slice(-25), previous]);
      setRedoStack([]);
      setSiteDataState(newState);

      safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
      saveToIndexedDB(DRAFT_STORAGE_KEY, newState);
      safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(newState));

      cancelPendingAutoSave();
      if (unresolvedConflictReasonRef.current) {
        blockIfUnresolvedConflict(false);
        return;
      }

      setSaveStatus('saving');
      autoSaveTimerRef.current = setTimeout(() => {
        autoSaveTimerRef.current = null;
        if (
          isAuthorizedRef.current &&
          !isPublishingRef.current &&
          !unresolvedConflictReasonRef.current
        ) {
          void saveDraftToRemote(newState, { epoch: editEpoch });
        }
      }, 600);
    },
    [
      cancelPendingAutoSave,
      captureDirtyBaselineIfNeeded,
      blockIfUnresolvedConflict,
      saveDraftToRemote,
    ]
  );

  const undo = useCallback(() => {
    if (!isAuthorizedRef.current || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    const current = latestSiteDataRef.current;
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
    setRedoStack((prev) => [...prev, current]);
    persistSnapshot(previous);
  }, [undoStack, persistSnapshot]);

  const redo = useCallback(() => {
    if (!isAuthorizedRef.current || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const current = latestSiteDataRef.current;
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
    setUndoStack((prev) => [...prev, current]);
    persistSnapshot(next);
  }, [redoStack, persistSnapshot]);

  // Supabase Email + Password Sign-In (generic error copy; never reveals email existence)
  const signInWithSupabase = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          success: false,
          error: 'Authentication service is not configured. Check Supabase environment settings.',
        };
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        return {
          success: false,
          error: 'Unable to sign in. Check your credentials and try again.',
        };
      }

      setSessionExpiredNotice(null);
      setAdminAuthError(null);

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error || !data.user) {
          return {
            success: false,
            error: 'Unable to sign in. Check your credentials and try again.',
          };
        }

        const signedEmail = data.user.email || trimmedEmail;
        const check = await verifySupabaseAdminUser(signedEmail, data.user.id);
        if (!check.authorized) {
          isAuthorizedRef.current = false;
          setAuthStatus('unauthenticated');
          setAdminAuthState('access-denied');
          setAdminAuthError(check.error || 'Access Denied: administrator privileges required.');
          setUserRole('public');
          setAdminEmail(signedEmail);
          return {
            success: false,
            error: check.error || 'Access Denied: administrator privileges required.',
          };
        }

        intentionalSignOutRef.current = false;
        isAuthorizedRef.current = true;
        setAuthStatus('authenticated');
        setAdminAuthState('authenticated-admin');
        setUserRole('admin');
        setAdminEmail(signedEmail);
        return { success: true };
      } catch {
        return {
          success: false,
          error: 'Unable to reach authentication service. Please check your connection and try again.',
        };
      }
    },
    [verifySupabaseAdminUser]
  );

  // Local Express Server Passcode Login
  const authorizePasscode = useCallback(async (passcode: string): Promise<AuthResult> => {
    const cleaned = passcode.trim();
    if (!cleaned) {
      return { success: false, error: 'Unable to sign in. Check your credentials and try again.' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: cleaned }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token) {
        if (data?.mode === 'setup_required') {
          setServerAuthMode('setup_required');
        }
        return {
          success: false,
          error: data?.error || 'Unable to sign in. Check your credentials and try again.',
        };
      }
      setSessionExpiredNotice(null);
      setAdminAuthError(null);
      cmsSessionTokenRef.current = data.token;
      isAuthorizedRef.current = true;
      setAuthStatus('authenticated');
      setAdminAuthState('authenticated-admin');
      setUserRole('admin');
      setAdminEmail('Studio Administrator');
      return { success: true };
    } catch {
      return {
        success: false,
        error: 'Unable to reach authentication service. Check your configuration.',
      };
    }
  }, []);

  // Local Express Server First-Time Passcode Setup
  const setupAdminPasscode = useCallback(
    async (passcode: string): Promise<AuthResult> => {
      const cleaned = passcode.trim();
      if (cleaned.length < 6) {
        return { success: false, error: 'Passcode must be at least 6 characters.' };
      }

      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: cleaned }),
        });
        const data = await res.json().catch(() => null);
        if (res.status === 409) {
          const nextMode: ServerAuthMode =
            data?.mode === 'env' || data?.mode === 'claimed' ? data.mode : 'claimed';
          setServerAuthMode(nextMode);
          return authorizePasscode(cleaned);
        }
        if (!res.ok || !data?.token) {
          return { success: false, error: data?.error || 'Failed to save admin passcode.' };
        }
        setSessionExpiredNotice(null);
        setAdminAuthError(null);
        cmsSessionTokenRef.current = data.token;
        setServerAuthMode('claimed');
        isAuthorizedRef.current = true;
        setAuthStatus('authenticated');
        setAdminAuthState('authenticated-admin');
        setUserRole('admin');
        setAdminEmail('Studio Administrator');
        return { success: true };
      } catch {
        return {
          success: false,
          error: 'Unable to reach authentication service. Check Supabase configuration.',
        };
      }
    },
    [authorizePasscode]
  );

  const deauthorize = useCallback(async () => {
    intentionalSignOutRef.current = true;
    cancelPendingAutoSave();
    cmsSessionTokenRef.current = null;
    isAuthorizedRef.current = false;
    setAuthStatus('unauthenticated');
    setAdminAuthState('unauthenticated');
    setAdminAuthError(null);
    setSessionExpiredNotice(null);
    setUserRole('public');
    setAdminEmail(null);
    setIsEditorOpen(false);
    setIsClickToEditActive(false);
    setEditingProjectId(null);
    setIsPasscodeModalOpen(false);
    setUndoStack([]);
    setRedoStack([]);
    unresolvedConflictReasonRef.current = null;
    remoteDraftUpdatedAtRef.current = null;
    remoteDraftHashRef.current = null;
    setDraftConflict(null);
    clearDirtyBaselineStorage();
    try {
      localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    void removeFromIndexedDB(DRAFT_STORAGE_KEY);

    if (storageBackend === 'supabase') {
      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.auth.signOut().catch(() => {});
        try {
          const { data: row, error } = await supabase
            .from('site_content')
            .select('data, updated_at')
            .eq('id', SUPABASE_SITE_ROW_ID)
            .maybeSingle();
          if (!error && row?.data) {
            const live = hydrateSiteData(row.data as Partial<SiteData>);
            hasAuthoritativeRemoteRef.current = true;
            if (typeof row.updated_at === 'string' && row.updated_at.trim()) {
              authoritativeLiveUpdatedAtRef.current = row.updated_at.trim();
            }
            setSiteDataState(live);
            setPublishedBaselineJson(JSON.stringify(live));
            return;
          }
        } catch {
          // fallback below
        }
      }
    } else {
      try {
        const res = await fetch('/api/content');
        if (res.ok) {
          const json = await res.json();
          if (json?.data) {
            const live = hydrateSiteData(json.data);
            hasAuthoritativeRemoteRef.current = true;
            if (typeof json.updatedAt === 'string' && json.updatedAt.trim()) {
              authoritativeLiveUpdatedAtRef.current = json.updatedAt.trim();
            }
            setSiteDataState(live);
            setPublishedBaselineJson(JSON.stringify(live));
            return;
          }
        }
      } catch {
        // fallback below
      }
    }

    hasAuthoritativeRemoteRef.current = false;
    setSiteDataState(DEFAULT_SITE_DATA);
    setPublishedBaselineJson(DEFAULT_SITE_DATA_JSON);
  }, [storageBackend, cancelPendingAutoSave, clearDirtyBaselineStorage]);

  const openPasscodeModal = useCallback(() => {
    if (typeof window === 'undefined') return;
    const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (cleanPath === '/admin') {
      setIsPasscodeModalOpen(true);
    }
  }, []);

  const closePasscodeModal = useCallback(() => {
    setIsPasscodeModalOpen(false);
  }, []);

  // Register keyboard shortcut Ctrl/Cmd + Shift + E ONLY when verified administrator is on /admin
  useEffect(() => {
    if (!canUseEditor) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (cleanPath !== '/admin') return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        setIsEditorOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUseEditor]);

  const updateConfig = useCallback(
    (patch: Partial<SiteConfig>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, config: { ...curr.config, ...patch } });
    },
    [pushState]
  );

  const updateHero = useCallback(
    (patch: Partial<HeroContent>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, hero: { ...curr.hero, ...patch } });
    },
    [pushState]
  );

  const updateWhoWeAre = useCallback(
    (patch: Partial<WhoWeAreContent>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, whoWeAre: { ...curr.whoWeAre, ...patch } });
    },
    [pushState]
  );

  const updateIndustries = useCallback(
    (patch: Partial<IndustriesContent>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, industries: { ...curr.industries, ...patch } });
    },
    [pushState]
  );

  const updateExpertise = useCallback(
    (patch: Partial<ExpertiseContent>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, expertise: { ...curr.expertise, ...patch } });
    },
    [pushState]
  );

  const updateWorkCategories = useCallback(
    (categories: WorkCategory[]) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, workCategories: categories });
    },
    [pushState]
  );

  const updateCaseStudies = useCallback(
    (studies: CaseStudy[]) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, caseStudies: studies });
    },
    [pushState]
  );

  const updateSingleCaseStudy = useCallback(
    (id: string, patch: Partial<CaseStudy>) => {
      const curr = latestSiteDataRef.current;
      const updated = curr.caseStudies.map((cs) => (cs.id === id ? { ...cs, ...patch } : cs));
      pushState({ ...curr, caseStudies: updated });
    },
    [pushState]
  );

  const addCaseStudy = useCallback(
    (study: CaseStudy) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, caseStudies: [study, ...curr.caseStudies] });
    },
    [pushState]
  );

  const deleteCaseStudy = useCallback(
    (id: string) => {
      const curr = latestSiteDataRef.current;
      const updated = curr.caseStudies.filter((cs) => cs.id !== id);
      pushState({ ...curr, caseStudies: updated });
    },
    [pushState]
  );

  const duplicateCaseStudy = useCallback(
    (id: string) => {
      const curr = latestSiteDataRef.current;
      const target = curr.caseStudies.find((cs) => cs.id === id);
      if (!target) return;
      const clone: CaseStudy = {
        ...target,
        id: `${target.id}-copy-${Date.now().toString().slice(-4)}`,
        title: `${target.title} (Copy)`,
      };
      pushState({ ...curr, caseStudies: [...curr.caseStudies, clone] });
    },
    [pushState]
  );

  const updateContact = useCallback(
    (patch: Partial<ContactContent>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, contact: { ...curr.contact, ...patch } });
    },
    [pushState]
  );

  const updateSeo = useCallback(
    (patch: Partial<SeoSettings>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, seo: { ...SEO_SETTINGS, ...(curr.seo || {}), ...patch } });
    },
    [pushState]
  );

  const updateSocial = useCallback(
    (patch: Partial<SocialProfiles>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, social: { ...SOCIAL_PROFILES, ...(curr.social || {}), ...patch } });
    },
    [pushState]
  );

  const updateAnalytics = useCallback(
    (patch: Partial<AnalyticsConfig>) => {
      const curr = latestSiteDataRef.current;
      pushState({ ...curr, analytics: { ...ANALYTICS_CONFIG, ...(curr.analytics || {}), ...patch } });
    },
    [pushState]
  );

  const saveDraft = useCallback(async () => {
    if (!isAuthorizedRef.current) {
      return { success: false, message: 'Administrator authentication required.' };
    }
    cancelPendingAutoSave();
    return saveDraftToRemote(latestSiteDataRef.current);
  }, [cancelPendingAutoSave, saveDraftToRemote]);

  const resetToDefaults = useCallback(() => {
    if (!isAuthorizedRef.current) return;
    captureDirtyBaselineIfNeeded();
    removeFromIndexedDB(DRAFT_STORAGE_KEY);
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
    } catch {
      // ignore
    }
    setUndoStack((prev) => [...prev, latestSiteDataRef.current]);
    setRedoStack([]);
    persistSnapshot(DEFAULT_SITE_DATA);
  }, [captureDirtyBaselineIfNeeded, persistSnapshot]);

  const reloadLatestDraft = useCallback(async (): Promise<{
    success: boolean;
    message: string;
  }> => {
    if (!isAuthorizedRef.current) {
      return { success: false, message: 'Administrator authentication required.' };
    }
    cancelPendingAutoSave();
    setSaveStatus('saving');

    try {
      if (storageBackend === 'supabase') {
        const supabase = getSupabaseClient();
        if (!supabase) {
          setSaveStatus('error');
          return { success: false, message: 'Supabase client is unavailable.' };
        }

        let loadedDraftData: Partial<SiteData> | null = null;
        let loadedUpdatedAt: string | null = null;
        let loadedHash: string | null = null;

        const { data: statePayload, error: stateErr } = await supabase.rpc(
          'get_site_content_draft_state'
        );
        if (stateErr || !statePayload || typeof statePayload !== 'object') {
          const errMsg =
            stateErr?.message ||
            'Authoritative get_site_content_draft_state RPC failed. Reload aborted to preserve draft hash guarantees.';
          setSaveStatus('error');
          setSaveErrorMessage(errMsg);
          return { success: false, message: errMsg };
        }

        const parsed = statePayload as {
          has_draft?: boolean;
          data?: Partial<SiteData> | null;
          updated_at?: string | null;
          draft_hash?: string | null;
        };
        if (parsed.has_draft && parsed.data) {
          if (!parsed.updated_at || !parsed.draft_hash) {
            const missingHashMsg =
              'Remote draft exists without an authoritative timestamp or hash. Apply Phase 3 SQL migration before reloading.';
            setSaveStatus('error');
            setSaveErrorMessage(missingHashMsg);
            return { success: false, message: missingHashMsg };
          }
          loadedDraftData = parsed.data;
          loadedUpdatedAt = parsed.updated_at;
          loadedHash = parsed.draft_hash;
        }

        if (loadedDraftData) {
          const hydratedDraft = hydrateSiteData(loadedDraftData);
          unresolvedConflictReasonRef.current = null;
          clearDirtyBaselineStorage();
          remoteDraftUpdatedAtRef.current = loadedUpdatedAt;
          remoteDraftHashRef.current = loadedHash;
          latestSiteDataRef.current = hydratedDraft;
          setSiteDataState(hydratedDraft);
          setUndoStack([]);
          setRedoStack([]);
          setDraftConflict(null);
          setSaveErrorMessage(null);
          setSaveStatus('saved');
          setLastSavedAt(loadedUpdatedAt ? new Date(loadedUpdatedAt) : new Date());
          try {
            localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
          } catch {
            // ignore
          }
          safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(hydratedDraft));
          saveToIndexedDB(DRAFT_STORAGE_KEY, hydratedDraft);
          return { success: true, message: 'Reloaded latest remote draft safely.' };
        }

        const { data: liveRow, error: liveErr } = await supabase
          .from('site_content')
          .select('data, updated_at')
          .eq('id', SUPABASE_SITE_ROW_ID)
          .maybeSingle();
        if (liveErr) {
          setSaveStatus('error');
          setSaveErrorMessage(liveErr.message);
          return { success: false, message: liveErr.message };
        }
        const hydratedLive = liveRow?.data
          ? hydrateSiteData(liveRow.data as Partial<SiteData>)
          : DEFAULT_SITE_DATA;
        if (typeof liveRow?.updated_at === 'string' && liveRow.updated_at.trim()) {
          authoritativeLiveUpdatedAtRef.current = liveRow.updated_at.trim();
        }
        unresolvedConflictReasonRef.current = null;
        clearDirtyBaselineStorage();
        remoteDraftUpdatedAtRef.current = null;
        remoteDraftHashRef.current = null;
        latestSiteDataRef.current = hydratedLive;
        setSiteDataState(hydratedLive);
        setPublishedBaselineJson(JSON.stringify(hydratedLive));
        setUndoStack([]);
        setRedoStack([]);
        setDraftConflict(null);
        setSaveErrorMessage(null);
        setSaveStatus('saved');
        try {
          localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
        } catch {
          // ignore
        }
        safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(hydratedLive));
        saveToIndexedDB(DRAFT_STORAGE_KEY, hydratedLive);
        return { success: true, message: 'No active remote draft; loaded latest live snapshot.' };
      }

      const [res, liveRes] = await Promise.all([
        fetch('/api/draft', {
          cache: 'no-store',
          headers: { ...getCmsAuthHeaders() },
        }),
        fetch('/api/content', { cache: 'no-store' }).catch(() => null),
      ]);
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        const msg = errData?.error || `Unable to reload draft (HTTP ${res.status})`;
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        return { success: false, message: msg };
      }
      const json = await res.json();
      if (json?.hasDraft && json?.data) {
        const hydratedDraft = hydrateSiteData(json.data);
        unresolvedConflictReasonRef.current = null;
        clearDirtyBaselineStorage();
        remoteDraftUpdatedAtRef.current = json.updatedAt || null;
        remoteDraftHashRef.current = json.draftHash || null;
        latestSiteDataRef.current = hydratedDraft;
        setSiteDataState(hydratedDraft);
        setUndoStack([]);
        setRedoStack([]);
        setDraftConflict(null);
        setSaveErrorMessage(null);
        setSaveStatus('saved');
        if (json.updatedAt) setLastSavedAt(new Date(json.updatedAt));
        try {
          localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
        } catch {
          // ignore
        }
        safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(hydratedDraft));
        saveToIndexedDB(DRAFT_STORAGE_KEY, hydratedDraft);
        return { success: true, message: 'Reloaded latest remote draft safely.' };
      }

      if (liveRes && liveRes.ok) {
        const liveJson = await liveRes.json().catch(() => null);
        if (liveJson?.data) {
          const hydratedLive = hydrateSiteData(liveJson.data);
          if (typeof liveJson.updatedAt === 'string' && liveJson.updatedAt.trim()) {
            authoritativeLiveUpdatedAtRef.current = liveJson.updatedAt.trim();
          }
          latestSiteDataRef.current = hydratedLive;
          setSiteDataState(hydratedLive);
          setPublishedBaselineJson(JSON.stringify(hydratedLive));
          safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(hydratedLive));
          saveToIndexedDB(DRAFT_STORAGE_KEY, hydratedLive);
        }
      }

      unresolvedConflictReasonRef.current = null;
      clearDirtyBaselineStorage();
      remoteDraftUpdatedAtRef.current = null;
      remoteDraftHashRef.current = null;
      try {
        localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
      } catch {
        // ignore
      }
      setDraftConflict(null);
      setSaveErrorMessage(null);
      setSaveStatus('saved');
      return { success: true, message: 'No active remote draft; loaded latest live snapshot.' };
    } catch (err: any) {
      const msg = err?.message || 'Unable to reload latest remote draft.';
      setSaveStatus('error');
      setSaveErrorMessage(msg);
      return { success: false, message: msg };
    }
  }, [cancelPendingAutoSave, storageBackend, getCmsAuthHeaders, clearDirtyBaselineStorage]);

  const overwriteRemoteDraftWithMine = useCallback(async () => {
    if (!isAuthorizedRef.current) {
      return { success: false, message: 'Administrator authentication required.' };
    }
    cancelPendingAutoSave();
    return saveDraftToRemote(latestSiteDataRef.current, { forceOverwrite: true });
  }, [cancelPendingAutoSave, saveDraftToRemote]);

  const syncWithCodebase = useCallback(async (): Promise<{
    success: boolean;
    message: string;
  }> => {
    cancelPendingAutoSave();

    const clearLocalDraftStorage = async () => {
      unresolvedConflictReasonRef.current = null;
      clearDirtyBaselineStorage();
      await removeFromIndexedDB(DRAFT_STORAGE_KEY);
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
      } catch {
        // ignore
      }
    };

    if (storageBackend === 'supabase') {
      const supabase = getSupabaseClient();
      if (!supabase) {
        const msg = 'Supabase client unavailable; local draft changes were preserved.';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        return { success: false, message: msg };
      }

      let fetchedLiveUpdatedAt: string | null = null;
      const discardResult = await executeSafeDraftDiscard({
        storageBackend: 'supabase',
        isAuthorized: isAuthorizedRef.current,
        discardRemote: async () => {
          const { error: discardErr } = await supabase.rpc('discard_site_content_draft', {
            expected_draft_updated_at: remoteDraftUpdatedAtRef.current,
            expected_draft_hash: remoteDraftHashRef.current,
          });
          if (discardErr) {
            return {
              ok: false,
              error: `Discard draft failed (${discardErr.code || 'RPC'}): ${discardErr.message}`,
            };
          }
          return { ok: true };
        },
        fetchAuthoritativeLive: async () => {
          const { data: row, error } = await supabase
            .from('site_content')
            .select('data, updated_at')
            .eq('id', SUPABASE_SITE_ROW_ID)
            .maybeSingle();
          if (error) {
            return { found: false, error: error.message };
          }
          if (typeof row?.updated_at === 'string' && row.updated_at.trim()) {
            fetchedLiveUpdatedAt = row.updated_at.trim();
          }
          return { found: Boolean(row?.data), data: (row?.data as Partial<SiteData>) || null };
        },
        clearLocalDraftStorage,
      });

      if (!discardResult.success) {
        safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
        setSaveStatus('error');
        setSaveErrorMessage(discardResult.message);
        return { success: false, message: discardResult.message };
      }

      unresolvedConflictReasonRef.current = null;
      remoteDraftUpdatedAtRef.current = null;
      remoteDraftHashRef.current = null;
      if (fetchedLiveUpdatedAt) {
        authoritativeLiveUpdatedAtRef.current = fetchedLiveUpdatedAt;
      }
      setDraftConflict(null);
      setSaveErrorMessage(null);

      if (discardResult.liveData) {
        const fresh = hydrateSiteData(discardResult.liveData);
        hasAuthoritativeRemoteRef.current = true;
        latestSiteDataRef.current = fresh;
        setUndoStack([]);
        setRedoStack([]);
        setSiteDataState(fresh);
        setPublishedBaselineJson(JSON.stringify(fresh));
        setSaveStatus('saved');
        return { success: true, message: discardResult.message };
      }

      hasAuthoritativeRemoteRef.current = false;
      latestSiteDataRef.current = DEFAULT_SITE_DATA;
      setUndoStack([]);
      setRedoStack([]);
      setSiteDataState(DEFAULT_SITE_DATA);
      setPublishedBaselineJson(DEFAULT_SITE_DATA_JSON);
      setSaveStatus('saved');
      return { success: true, message: discardResult.message };
    }

    let fetchedExpressLiveUpdatedAt: string | null = null;
    const discardResult = await executeSafeDraftDiscard({
      storageBackend: 'server',
      isAuthorized: isAuthorizedRef.current,
      discardRemote: async () => {
        const res = await fetch('/api/draft', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...getCmsAuthHeaders(),
          },
          body: JSON.stringify({
            expectedUpdatedAt: remoteDraftUpdatedAtRef.current,
            expectedDraftHash: remoteDraftHashRef.current,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          return {
            ok: false,
            error: errData?.error || `Discard draft failed (HTTP ${res.status}).`,
          };
        }
        return { ok: true };
      },
      fetchAuthoritativeLive: async () => {
        const res = await fetch('/api/content', { cache: 'no-store' });
        if (!res.ok) {
          return { found: false, error: `HTTP ${res.status}` };
        }
        const json = await res.json();
        if (typeof json?.updatedAt === 'string' && json.updatedAt.trim()) {
          fetchedExpressLiveUpdatedAt = json.updatedAt.trim();
        }
        return { found: Boolean(json?.data), data: json?.data || null };
      },
      clearLocalDraftStorage,
    });

    if (!discardResult.success) {
      safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
      setSaveStatus('error');
      setSaveErrorMessage(discardResult.message);
      return { success: false, message: discardResult.message };
    }

    unresolvedConflictReasonRef.current = null;
    remoteDraftUpdatedAtRef.current = null;
    remoteDraftHashRef.current = null;
    if (fetchedExpressLiveUpdatedAt) {
      authoritativeLiveUpdatedAtRef.current = fetchedExpressLiveUpdatedAt;
    }
    setDraftConflict(null);
    setSaveErrorMessage(null);

    if (discardResult.liveData) {
      const fresh = hydrateSiteData(discardResult.liveData);
      hasAuthoritativeRemoteRef.current = true;
      latestSiteDataRef.current = fresh;
      setUndoStack([]);
      setRedoStack([]);
      setSiteDataState(fresh);
      setPublishedBaselineJson(JSON.stringify(fresh));
      setSaveStatus('saved');
      return { success: true, message: discardResult.message };
    }

    hasAuthoritativeRemoteRef.current = false;
    latestSiteDataRef.current = DEFAULT_SITE_DATA;
    setUndoStack([]);
    setRedoStack([]);
    setSiteDataState(DEFAULT_SITE_DATA);
    setPublishedBaselineJson(DEFAULT_SITE_DATA_JSON);
    setSaveStatus('saved');
    return { success: true, message: discardResult.message };
  }, [cancelPendingAutoSave, storageBackend, getCmsAuthHeaders, clearDirtyBaselineStorage]);

  const discardDraft = useCallback(() => {
    return syncWithCodebase();
  }, [syncWithCodebase]);

  const exportTypeScriptCode = useCallback(() => {
    return generateSiteContentTs(sanitizeForRemotePersistence(latestSiteDataRef.current));
  }, []);

  const exportJsonCode = useCallback(() => {
    return JSON.stringify(sanitizeForRemotePersistence(latestSiteDataRef.current), null, 2);
  }, []);

  const importJsonCode = useCallback(
    (jsonStr: string) => {
      if (!isAuthorizedRef.current) {
        return { success: false, error: 'Administrator authentication required.' };
      }
      try {
        const parsed = JSON.parse(jsonStr);
        if (!parsed.hero || !parsed.whoWeAre || !parsed.caseStudies) {
          return { success: false, error: 'Invalid configuration format' };
        }
        pushState(hydrateSiteData(parsed));
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'JSON parsing failed' };
      }
    },
    [pushState]
  );

  // Publish Live: lazily loads publishing helpers only when authenticated admin publishes
  const publishToCodebase = useCallback(async () => {
    if (!isAuthorizedRef.current) {
      return { success: false, message: 'Administrator authentication required.' };
    }
    const entryConflict = blockIfUnresolvedConflict(false);
    if (entryConflict) {
      return { success: false, message: entryConflict };
    }
    if (isPublishingRef.current) {
      return {
        success: false,
        message: 'A publish request is already in progress. Please wait for it to finish.',
      };
    }

    isPublishingRef.current = true;
    cancelPendingAutoSave();
    let preserveNewerEditsAfterPublish = false;

    try {
      // Wait for all serialized draft queue saves to settle before freezing the publish snapshot
      await draftSaveQueueRef.current.waitIdle();
      if (inFlightDraftSaveRef.current) {
        await inFlightDraftSaveRef.current.catch(() => null);
      }

      const settledConflict = blockIfUnresolvedConflict(false);
      if (settledConflict) {
        return { success: false, message: settledConflict };
      }

      const publishStartEpoch = draftEditEpochRef.current;
      const cleanSnapshot = sanitizeForRemotePersistence(latestSiteDataRef.current);
      const { publishLiveCmsSnapshot } = await import('../lib/cmsPublishing.ts');
      const result = await publishLiveCmsSnapshot({
        cleanSnapshot,
        storageBackend,
        adminEmail,
        saveDraftToServer: (snapshot) =>
          saveDraftToRemote(snapshot, { fromPublish: true, epoch: publishStartEpoch }),
        saveLiveToServer: saveToServer,
        getCmsAuthHeaders,
      });

      const hasNewerLocalEdits = draftEditEpochRef.current !== publishStartEpoch;

      if (result.success) {
        const publishedAtDate = result.publishedAt ? new Date(result.publishedAt) : new Date();
        const publishedAtIso =
          typeof result.publishedAt === 'string' && result.publishedAt.trim()
            ? result.publishedAt.trim()
            : publishedAtDate.toISOString();
        lastLocalEditTimestampRef.current = Date.now();
        hasAuthoritativeRemoteRef.current = true;
        authoritativeLiveUpdatedAtRef.current = publishedAtIso;
        unresolvedConflictReasonRef.current = null;
        setDraftConflict(null);
        writePublicLiveCache(cleanSnapshot);
        setPublishedBaselineJson(JSON.stringify(cleanSnapshot));
        lastPublishedEpochRef.current = publishStartEpoch;

        const isDraftConfirmedCleared =
          storageBackend !== 'supabase' || result.draftConsumed === true;

        if (!hasNewerLocalEdits && isDraftConfirmedCleared) {
          remoteDraftUpdatedAtRef.current = null;
          remoteDraftHashRef.current = null;
          clearDirtyBaselineStorage();
          latestSiteDataRef.current = cleanSnapshot;
          setSiteDataState(cleanSnapshot);
          setUndoStack([]);
          setRedoStack([]);
          setSaveStatus('saved');
          setSaveErrorMessage(null);
          setLastSavedAt(publishedAtDate);
          try {
            localStorage.removeItem(DRAFT_DIRTY_FLAG_KEY);
          } catch {
            // ignore
          }
          safeSetLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(cleanSnapshot));
          saveToIndexedDB(DRAFT_STORAGE_KEY, cleanSnapshot);
        } else if (!hasNewerLocalEdits) {
          // Live succeeded, but draft consumption was not explicitly confirmed — keep draft flags intact
          latestSiteDataRef.current = cleanSnapshot;
          setSiteDataState(cleanSnapshot);
          setSaveStatus('saved');
          setSaveErrorMessage(null);
          setLastSavedAt(publishedAtDate);
        } else {
          // Newer edits arrived while publish was in flight — preserve them in React state & remote draft
          preserveNewerEditsAfterPublish = true;
          safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
          setSaveStatus('saving');
          setSaveErrorMessage(null);
          setLastSavedAt(publishedAtDate);
        }
      } else {
        // Publish failed — preserve local React state, IndexedDB, dirty draft flag, and any newer edits
        safeSetLocalStorage(DRAFT_DIRTY_FLAG_KEY, 'true');
        saveToIndexedDB(DRAFT_STORAGE_KEY, latestSiteDataRef.current);
        safeSetLocalStorage(
          DRAFT_STORAGE_KEY,
          JSON.stringify(sanitizeForRemotePersistence(latestSiteDataRef.current))
        );
        if (hasNewerLocalEdits) {
          preserveNewerEditsAfterPublish = true;
        }
        setSaveStatus('error');
        setSaveErrorMessage(result.message || 'Publishing failed. Your draft changes are preserved.');
      }

      return result;
    } finally {
      isPublishingRef.current = false;
      if (
        preserveNewerEditsAfterPublish &&
        isAuthorizedRef.current &&
        !unresolvedConflictReasonRef.current
      ) {
        void saveDraftToRemote(latestSiteDataRef.current, {
          fromPublish: true,
          epoch: draftEditEpochRef.current,
        });
      }
    }
  }, [
    storageBackend,
    adminEmail,
    cancelPendingAutoSave,
    saveDraftToRemote,
    saveToServer,
    getCmsAuthHeaders,
    blockIfUnresolvedConflict,
    clearDirtyBaselineStorage,
  ]);

  const openEditor = useCallback(
    (tab?: EditorTab, projectId?: string | null) => {
      if (!isAuthorizedRef.current) {
        return;
      }
      setIsEditorOpen(true);
      setIsPasscodeModalOpen(false);
      if (tab) setActiveTab(tab);
      if (projectId !== undefined) setEditingProjectId(projectId);
    },
    []
  );

  const closeEditor = useCallback(() => {
    setIsEditorOpen(false);
  }, []);

  const toggleEditor = useCallback(() => {
    if (!isAuthorizedRef.current) {
      return;
    }
    setIsEditorOpen((prev) => !prev);
  }, []);

  const toggleClickToEdit = useCallback(() => {
    if (!isAuthorizedRef.current) return;
    setIsClickToEditActive((prev) => !prev);
  }, []);

  // Offline IndexedDB blob backup only (returns preview ObjectURL; never writes over cloud URLs)
  const saveProjectVideoBlob = useCallback(async (projectId: string, blob: Blob): Promise<string> => {
    if (!isAuthorizedRef.current) {
      throw new Error('Administrator authentication required.');
    }
    await saveVideoBlob(`video_blob_${projectId}`, blob);
    const existingUrl = createdBlobUrlsRef.current.get(projectId);
    if (existingUrl) {
      try {
        URL.revokeObjectURL(existingUrl);
      } catch {
        // ignore
      }
    }
    const liveUrl = URL.createObjectURL(blob);
    createdBlobUrlsRef.current.set(projectId, liveUrl);
    return liveUrl;
  }, []);

  return (
    <ContentContext.Provider
      value={{
        siteData,
        storageBackend,
        serverAuthMode,
        adminEmail,
        authStatus,
        adminAuthState,
        adminAuthError,
        sessionExpiredNotice,
        missingEnvVars,
        userRole,
        canUseEditor,
        isAuthorized,
        clearSessionExpiredNotice,
        isInitialContentReady,
        isEditorOpen,
        isPasscodeModalOpen,
        isClickToEditActive,
        activeTab,
        previewDevice,
        editingProjectId,
        isDraft,
        canUndo: undoStack.length > 0,
        canRedo: redoStack.length > 0,
        saveStatus,
        saveErrorMessage,
        draftConflict,
        lastSavedAt,
        dismissDraftConflict,
        reloadLatestDraft,
        overwriteRemoteDraftWithMine,
        openEditor,
        closeEditor,
        toggleEditor,
        openPasscodeModal,
        closePasscodeModal,
        toggleClickToEdit,
        setActiveTab,
        setPreviewDevice,
        setEditingProjectId,
        signInWithSupabase,
        authorizePasscode,
        setupAdminPasscode,
        deauthorize,
        getCmsAuthHeaders,
        updateConfig,
        updateHero,
        updateWhoWeAre,
        updateIndustries,
        updateExpertise,
        updateWorkCategories,
        updateCaseStudies,
        updateSingleCaseStudy,
        addCaseStudy,
        deleteCaseStudy,
        duplicateCaseStudy,
        updateContact,
        updateSeo,
        updateSocial,
        updateAnalytics,
        undo,
        redo,
        saveDraft,
        saveToServer: () => saveToServer(latestSiteDataRef.current),
        resetToDefaults,
        discardDraft,
        exportTypeScriptCode,
        exportJsonCode,
        importJsonCode,
        publishToCodebase,
        saveProjectVideoBlob,
        syncWithCodebase,
      }}
    >
      {children}
    </ContentContext.Provider>
  );
};

export const useSiteContent = (): ContentContextType => {
  const context = useContext(ContentContext);
  if (!context) {
    throw new Error('useSiteContent must be used within a ContentProvider');
  }
  return context;
};
