import type {
  SiteConfig,
  NavItem,
  HeroContent,
  WhoWeAreContent,
  IndustriesContent,
  ExpertiseContent,
  WorkCategory,
  CaseStudy,
  ContactContent,
  SeoSettings,
  SocialProfiles,
  AnalyticsConfig,
} from './siteContent.ts';

export interface SiteData {
  config: SiteConfig;
  navLinks: NavItem[];
  hero: HeroContent;
  whoWeAre: WhoWeAreContent;
  industries: IndustriesContent;
  expertise: ExpertiseContent;
  workCategories: WorkCategory[];
  caseStudies: CaseStudy[];
  contact: ContactContent;
  seo?: SeoSettings;
  social?: SocialProfiles;
  analytics?: AnalyticsConfig;
}

/**
 * Serializes the complete SiteData structure back into a pristine TypeScript source file
 * that can replace src/data/siteContent.ts directly for 100% static & permanent deployment.
 */
export function generateSiteContentTs(data: SiteData): string {
  return `/**
 * SGS AI Group - Site Content & Brand Configuration
 * Visual Master: /public/assets/aistudio/SGS_AI_Group_Portfolio_Showcase_e406d3e2.png
 * Master Company: SGS AI Group (Creative Intelligence × AI Engineering)
 * Division: SGS AI Marketing (Creative and digital marketing company serving Malaysia and Singapore)
 * Brand Philosophy: A New Way of Seeing Business
 * Brand Positioning: Strategy-led. Human-led. AI-powered.
 * Generated via SGS AI Group Visual Content & Design Editor
 */

export type DeviceBreakpoint = 'laptop' | 'tablet' | 'mobile';
export type MediaAspectRatio =
  | 'original'
  | 'auto'
  | '16:9'
  | '16:10'
  | '4:3'
  | '3:2'
  | '4:5'
  | '3:4'
  | '9:16'
  | '1:1'
  | '21:9'
  | 'custom';
export type MediaFitMode = 'cover' | 'contain';
export type MediaFocalPoint = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type DeviceHeightScale = 'compact' | 'standard' | 'tall';

export interface MediaCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MediaCustomAspectRatio {
  width: number;
  height: number;
}

export interface DeviceMediaOverride {
  mediaUrl?: string;
  aspectRatio?: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
  focalX?: number;
  focalY?: number;
  zoom?: number;
  crop?: MediaCropRect;
  heightScale?: DeviceHeightScale;
}

export interface ResponsiveMediaOverrides {
  laptop?: DeviceMediaOverride;
  tablet?: DeviceMediaOverride;
  mobile?: DeviceMediaOverride;
}

export interface SectionLayoutOverride {
  paddingY?: 'compact' | 'standard' | 'spacious';
  mobileLayout?: 'carousel' | 'stack' | 'grid-2';
  columnsTablet?: 2 | 3;
  columnsLaptop?: 2 | 3 | 4;
}

export interface ResponsiveSectionOverrides {
  laptop?: SectionLayoutOverride;
  tablet?: SectionLayoutOverride;
  mobile?: SectionLayoutOverride;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface IndustryItem {
  id: string;
  num: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  cropAspect?: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
  focalX?: number;
  focalY?: number;
  zoom?: number;
  crop?: MediaCropRect;
  responsiveMedia?: ResponsiveMediaOverrides;
}

export interface CapabilityItem {
  num: string;
  title: string;
  description: string;
  iconName: 'lightbulb' | 'chart' | 'video' | 'cpu' | 'settings' | 'monitor' | 'layers' | 'shield' | 'sparkles' | 'globe';
}

export interface WhoWeAreCard {
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  aspectRatio?: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
  focalX?: number;
  focalY?: number;
  zoom?: number;
  crop?: MediaCropRect;
  responsiveMedia?: ResponsiveMediaOverrides;
}

export type GalleryMediaKind =
  | 'image'
  | 'poster'
  | 'video'
  | 'website screenshot'
  | 'application screenshot'
  | 'document spread'
  | 'packaging mockup';

export interface ProjectFacts {
  client?: string;
  sector?: string;
  scope?: string;
  status?: string;
  region?: string;
  year?: string;
}

export interface GalleryMediaItem {
  id?: string;
  url: string;
  src?: string;
  type: GalleryMediaKind;
  title?: string;
  alt?: string;
  caption?: string;
  aspectRatio?: MediaAspectRatio;
  customAspectRatio?: MediaCustomAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
  focalX?: number;
  focalY?: number;
  zoom?: number;
  crop?: MediaCropRect;
  poster?: string;
  thumbnail?: string;
  featured?: boolean;
  published?: boolean;
  approvedForPublic?: boolean;
  sortOrder?: number;
  responsiveMedia?: ResponsiveMediaOverrides;
}

export interface CaseStudy {
  id: string;
  categoryId: string;
  categoryLabel: string;
  sector: string;
  projectType?: 'client' | 'capability';
  statusLabel?: string;
  featured?: boolean;
  featuredRank?: number;
  projectFacts?: ProjectFacts;
  deliverables?: string[];
  proofPoints?: string[];
  testimonial?: {
    quote: string;
    author: string;
    role?: string;
    approvedForPublic: boolean;
  };
  index: string;
  total: string;
  title: string;
  subtitle: string;
  coverImage: string;
  posterUrl?: string;
  coverAspectRatio?: MediaAspectRatio;
  coverCustomAspectRatio?: MediaCustomAspectRatio;
  coverFit?: MediaFitMode;
  coverFocalPoint?: MediaFocalPoint;
  coverFocalX?: number;
  coverFocalY?: number;
  coverZoom?: number;
  coverCrop?: MediaCropRect;
  responsiveMedia?: ResponsiveMediaOverrides;
  thumbnails: string[];
  gallery?: GalleryMediaItem[];
  challenge: string;
  approach: string;
  execution: string;
  outcome: string;
  tags: string[];
  hasVideo?: boolean;
  videoUrl?: string;
}

export interface WorkCategory {
  id: string;
  label: string;
  shortLabel?: string;
}

export interface ContactDetail {
  label: string;
  value: string;
  subtext?: string;
  href?: string;
  type?: 'tel' | 'mailto' | 'text';
}

export interface SiteConfig {
  brandName: string;
  marketingBrandName: string;
  philosophy: string;
  positioning: string;
  logoWhite: string;
  logoDark: string;
  heroImage: string;
  earthImage: string;
  email: string;
  phoneTK: string;
  phoneAppointments: string;
  regions: string;
  copyright: string;
  selectedWorkLayout?: ResponsiveSectionOverrides;
}

export interface ShowreelVideoItem {
  id: string;
  label: string;
  title: string;
  subtitle?: string;
  videoUrl: string;
  posterUrl?: string;
  published?: boolean;
}

export interface HeroContent {
  eyebrow: string;
  headlineLines: string[];
  supportParagraph: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  niraBadge: {
    title: string;
    subtitle: string;
  };
  backgroundImage?: string;
  backgroundVideo?: string;
  showreelVideo?: string;
  showreelVideos?: ShowreelVideoItem[];
  backgroundAspectRatio?: MediaAspectRatio;
  backgroundCustomAspectRatio?: MediaCustomAspectRatio;
  backgroundFit?: MediaFitMode;
  backgroundFocalPoint?: MediaFocalPoint;
  backgroundFocalX?: number;
  backgroundFocalY?: number;
  backgroundZoom?: number;
  backgroundCrop?: MediaCropRect;
  animationSpeed?: 'subtle' | 'standard' | 'dynamic';
  responsiveMedia?: ResponsiveMediaOverrides;
  responsiveLayout?: ResponsiveSectionOverrides;
}

export interface EngagementPathway {
  id: string;
  title: string;
  audience: string;
  summary: string;
}

export interface WhoWeAreContent {
  num: string;
  eyebrow: string;
  headlineMain: string;
  headlineAccent: string;
  description: string;
  baseline: string;
  cards: WhoWeAreCard[];
  pathways?: EngagementPathway[];
  responsiveLayout?: ResponsiveSectionOverrides;
}

export interface IndustriesContent {
  num: string;
  eyebrow: string;
  headlineMain: string;
  headlineAccent: string;
  description: string;
  items: IndustryItem[];
  responsiveLayout?: ResponsiveSectionOverrides;
}

export interface ExpertiseContent {
  num: string;
  eyebrow: string;
  headlineLines: string[];
  capabilities: CapabilityItem[];
  responsiveLayout?: ResponsiveSectionOverrides;
}

export interface BrandAuditDeliverable {
  num: string;
  title: string;
  description: string;
}

export interface BrandAuditConfig {
  eyebrow: string;
  headline: string;
  description: string;
  supportingLine?: string;
  deliverables?: BrandAuditDeliverable[];
  ctaLabel: string;
  qualificationNote: string;
}

export interface ContactContent {
  num: string;
  eyebrow: string;
  headline: string;
  intro: string;
  details: ContactDetail[];
  cardTitle: string;
  cardIntro: string;
  footerTagline: string;
  footerPrivacy: string;
  recipientEmail?: string;
  successMessage?: string;
  brandAudit?: BrandAuditConfig;
  responsiveLayout?: ResponsiveSectionOverrides;
}

export interface SeoSettings {
  title: string;
  description: string;
  ogImage: string;
  legalName?: string;
  googleSiteVerification?: string;
  bingSiteVerification?: string;
}

export interface SocialProfiles {
  tiktok?: string;
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  youtube?: string;
}

export interface AnalyticsConfig {
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  googleAdsId?: string;
  googleAdsConversionLabel?: string;
  indexNowKey?: string;
  consentBannerEnabled?: boolean;
}

export const SEO_SETTINGS: SeoSettings = ${JSON.stringify(data.seo || {}, null, 2)};

export const SOCIAL_PROFILES: SocialProfiles = ${JSON.stringify(data.social || {}, null, 2)};

export const ANALYTICS_CONFIG: AnalyticsConfig = ${JSON.stringify(data.analytics || {}, null, 2)};

export const SITE_CONFIG: SiteConfig = ${JSON.stringify(data.config, null, 2)};

export const NAV_LINKS: NavItem[] = ${JSON.stringify(data.navLinks, null, 2)};

export const HERO_CONTENT: HeroContent = ${JSON.stringify(data.hero, null, 2)};

export const WHO_WE_ARE_CONTENT: WhoWeAreContent = ${JSON.stringify(data.whoWeAre, null, 2)};

export const INDUSTRIES_CONTENT: IndustriesContent = ${JSON.stringify(data.industries, null, 2)};

export const EXPERTISE_CONTENT: ExpertiseContent = ${JSON.stringify(data.expertise, null, 2)};

export const WORK_CATEGORIES: WorkCategory[] = ${JSON.stringify(data.workCategories, null, 2)};

export const CASE_STUDIES: CaseStudy[] = ${JSON.stringify(data.caseStudies, null, 2)};

export const CONTACT_CONTENT: ContactContent = ${JSON.stringify(data.contact, null, 2)};
`;
}
