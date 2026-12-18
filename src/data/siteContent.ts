/**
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

export const SEO_SETTINGS: SeoSettings = {
  "title": "SGS AI Marketing Malaysia | Branding, Websites & Business Systems",
  "description": "SGS AI Marketing helps Malaysian businesses build stronger brands, websites and practical systems for campaigns, operations, documents and compliance.",
  "ogImage": "https://sgsaigroup.com/assets/og-share.jpg",
  "legalName": "SGS AI Marketing",
  "googleSiteVerification": "",
  "bingSiteVerification": ""
};

export const SOCIAL_PROFILES: SocialProfiles = {
  "linkedin": "https://www.linkedin.com/company/sgs-ai-marketing",
  "facebook": "https://www.facebook.com/sgsaimarketing",
  "tiktok": "https://www.tiktok.com/@sgsaimarketing",
  "instagram": "",
  "youtube": ""
};

export const ANALYTICS_CONFIG: AnalyticsConfig = {
  "ga4MeasurementId": "",
  "gtmContainerId": "GTM-WM4RT2KF",
  "googleAdsId": "",
  "googleAdsConversionLabel": "",
  "indexNowKey": "",
  "consentBannerEnabled": true
};

export const SITE_CONFIG: SiteConfig = {
  "brandName": "SGS AI Group",
  "marketingBrandName": "SGS AI Marketing",
  "philosophy": "A New Way of Seeing Business",
  "positioning": "Creative Intelligence × AI Engineering",
  "logoWhite": "/assets/sgs-logo-white.png",
  "logoDark": "/assets/sgs-logo.png",
  "heroImage": "/assets/nira-official.webp",
  "earthImage": "/assets/nira-connected-earth.webp",
  "email": "marketing@sgsaigroup.com",
  "phoneTK": "+60 11-3944 0907",
  "phoneAppointments": "+60 17-270 8575",
  "regions": "Malaysia · Singapore",
  "copyright": "© 2026 SGS AI Marketing. All rights reserved. · SSM Registration No. SA0658351-U"
};

export const NAV_LINKS: NavItem[] = [
  {
    "label": "About",
    "href": "#about"
  },
  {
    "label": "Industries",
    "href": "#industries"
  },
  {
    "label": "Expertise",
    "href": "#expertise"
  },
  {
    "label": "Our Work",
    "href": "#our-work"
  },
  {
    "label": "Contact",
    "href": "#contact"
  }
];

export const HERO_CONTENT: HeroContent = {
  "eyebrow": "A NEW WAY OF SEEING BUSINESS",
  "headlineLines": [
    "WE BUILD BRANDS,",
    "CAMPAIGNS AND",
    "INTELLIGENT SYSTEMS."
  ],
  "supportParagraph": "We combine brand strategy, content and practical AI systems to help businesses across Malaysia and Singapore build demand and reduce repetitive work.",
  "primaryCta": {
    "label": "Discuss Your Project",
    "href": "#contact"
  },
  "secondaryCta": {
    "label": "Discover NIRAE AI",
    "href": "#nirae-ai"
  },
  "niraBadge": {
    "title": "NIRAE AI",
    "subtitle": "HUMAN-GUIDED BUSINESS TECHNOLOGY."
  },
  "backgroundVideo": "/assets/nira-loop.mp4",
  "showreelVideo": "/assets/nira-loop.mp4",
  "showreelVideos": [],
  "backgroundImage": "/assets/nira-official.webp",
  "backgroundFit": "cover",
  "backgroundFocalPoint": "center",
  "responsiveMedia": {
    "laptop": {
      "aspectRatio": "16:9",
      "fit": "cover",
      "focalPoint": "center",
      "heightScale": "standard"
    },
    "tablet": {
      "aspectRatio": "16:9",
      "fit": "cover",
      "focalPoint": "center",
      "heightScale": "standard"
    },
    "mobile": {
      "aspectRatio": "16:9",
      "fit": "cover",
      "focalPoint": "center",
      "heightScale": "standard"
    }
  }
};

export const WHO_WE_ARE_CONTENT: WhoWeAreContent = {
  "num": "02",
  "eyebrow": "WHO WE ARE",
  "headlineMain": "One partner for brand growth",
  "headlineAccent": "and business technology.",
  "description": "We build the brand customers see and the systems their teams use—connecting strategy, content, websites and practical technology through one accountable partner.",
  "baseline": "",
  "cards": [
    {
      "title": "CREATE",
      "subtitle": "Brand strategy, visual identity and campaigns built for stronger recognition.",
      "image": "/assets/who-we-are/create.webp",
      "imageAlt": "Creative director evaluating visual brand systems and production direction at SGS AI Marketing"
    },
    {
      "title": "CONNECT",
      "subtitle": "Content and digital experiences that turn attention into meaningful enquiries.",
      "image": "/assets/who-we-are/connect.webp",
      "imageAlt": "Business leaders connecting regional strategy across Malaysia and Singapore"
    },
    {
      "title": "ENGINEER",
      "subtitle": "Practical applications and automation designed around how your team works.",
      "image": "/assets/who-we-are/engineer.webp",
      "imageAlt": "Practical business software and workflow engineering under NIRAE AI by SGS AI Marketing"
    }
  ],
  "pathways": [
    {
      "id": "Start & Build",
      "title": "START & BUILD",
      "audience": "New Ventures · Specialist Brands",
      "summary": "Establish your brand and digital foundation."
    },
    {
      "id": "Grow & Scale",
      "title": "GROW & SCALE",
      "audience": "SMEs · Regional Brands",
      "summary": "Strengthen campaigns, commerce and enquiries."
    },
    {
      "id": "Transform & Lead",
      "title": "TRANSFORM & LEAD",
      "audience": "Operations · Growing Organisations",
      "summary": "Improve operations through systems and automation."
    }
  ]
};

export const INDUSTRIES_CONTENT: IndustriesContent = {
  "num": "03",
  "eyebrow": "INDUSTRIES WE SERVE",
  "headlineMain": "Built around how your",
  "headlineAccent": "business actually works.",
  "description": "",
  "items": [
    {
      "id": "fmcg",
      "num": "01",
      "title": "FMCG & Consumer Brands",
      "description": "Strengthen shelf presence through packaging, product storytelling and focused campaigns.",
      "image": "/assets/industry-fmcg.webp",
      "imageAlt": "FMCG consumer packaged goods and artisanal food bottles showcased on retail shelves"
    },
    {
      "id": "industrial",
      "num": "02",
      "title": "Industrial & Essential Services",
      "description": "Clarify complex services and improve reporting, communication and field workflows.",
      "image": "/assets/industry-industrial.webp",
      "imageAlt": "Industrial and essential services facility illuminated at dusk"
    },
    {
      "id": "retail",
      "num": "03",
      "title": "Retail & Digital Commerce",
      "description": "Improve digital and in-store experiences that drive enquiries and repeat purchases.",
      "image": "/assets/industry-retail.webp",
      "imageAlt": "Modern luxury retail store and merchandising lighting experience"
    },
    {
      "id": "sme",
      "num": "04",
      "title": "SMEs & Professional Services",
      "description": "Build credibility, improve lead handling and adopt practical business tools.",
      "image": "/assets/industry-sme.webp",
      "imageAlt": "Corporate and professional services executives reviewing strategic direction"
    },
    {
      "id": "distribution",
      "num": "05",
      "title": "Distribution & Supply Chain",
      "description": "Simplify sales, stock, dispatch and dealer communication.",
      "image": "/assets/industry-logistics.webp",
      "imageAlt": "Commercial trading fleet and distribution operations terminal"
    }
  ]
};

export const EXPERTISE_CONTENT: ExpertiseContent = {
  "num": "04",
  "eyebrow": "OUR EXPERTISE",
  "headlineLines": [
    "From market presence",
    "to operational",
    "progress."
  ],
  "capabilities": [
    {
      "num": "01",
      "title": "Brand Strategy & Creative",
      "description": "Positioning, identity and campaign systems built for recognition and consistency.",
      "iconName": "lightbulb"
    },
    {
      "num": "02",
      "title": "Digital Marketing",
      "description": "Social content, paid campaigns and conversion journeys focused on qualified enquiries.",
      "iconName": "chart"
    },
    {
      "num": "03",
      "title": "Content & Media Production",
      "description": "Commercial reels, product photography and campaign assets for digital platforms.",
      "iconName": "video"
    },
    {
      "num": "04",
      "title": "Business Applications & AI Engineering",
      "description": "Custom portals, dashboards and intelligent tools designed around real workflows.",
      "iconName": "cpu"
    },
    {
      "num": "05",
      "title": "Workflow Automation",
      "description": "Automated reporting, document handling and routine processes that reduce repetitive work.",
      "iconName": "settings"
    },
    {
      "num": "06",
      "title": "Websites & Digital Experiences",
      "description": "Fast, mobile-first websites that explain your business and generate enquiries.",
      "iconName": "monitor"
    }
  ]
};

export const WORK_CATEGORIES: WorkCategory[] = [
  {
    "id": "brand-campaigns",
    "label": "Brand & Campaigns",
    "shortLabel": "Brand & Campaigns"
  },
  {
    "id": "packaging-experience",
    "label": "Packaging & Product Experience",
    "shortLabel": "Packaging"
  },
  {
    "id": "company-assets",
    "label": "Company Assets & Digital Presence",
    "shortLabel": "Company Assets"
  },
  {
    "id": "websites-commerce",
    "label": "Websites & Digital Commerce",
    "shortLabel": "Websites & Commerce"
  },
  {
    "id": "ai-systems",
    "label": "AI Systems & Business Automation",
    "shortLabel": "AI Systems"
  }
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    "id": "work-completion-inspection-system",
    "categoryId": "ai-systems",
    "categoryLabel": "AI Systems & Business Automation",
    "sector": "Industrial & Essential Services",
    "projectType": "client",
    "statusLabel": "DEPLOYED SYSTEM",
    "featured": true,
    "featuredRank": 1,
    "projectFacts": {
      "client": "Berjaya Sewerage Services Sdn. Bhd.",
      "sector": "Sewerage & Environmental Engineering",
      "scope": "Custom Field Reporting & Inspection System (NIRAE AI)",
      "status": "Deployed System",
      "region": "Malaysia",
      "year": "2026"
    },
    "deliverables": [
      "Role-based technician submission workflow",
      "Timestamped site photo verification logs",
      "Structured inspection checklists & remarks",
      "Supervisor review queue & digital sign-off",
      "Exportable work completion records"
    ],
    "proofPoints": [
      "Deployed under NIRAE AI for daily sewerage field maintenance verification",
      "Centralises mobile technician evidence and supervisor sign-off without paper chasing"
    ],
    "index": "01",
    "total": "04",
    "title": "Work Completion & Inspection System",
    "subtitle": "Photo-verified field reporting, supervisor approval and digital inspection records built for live sewerage operations.",
    "coverImage": "/assets/industry-industrial.webp",
    "posterUrl": "/assets/industry-industrial.webp",
    "thumbnails": [
      "/assets/industry-industrial.webp",
      "/assets/who-we-are/engineer.webp"
    ],
    "gallery": [
      {
        "id": "bss-work-0",
        "url": "/assets/industry-industrial.webp",
        "type": "image",
        "aspectRatio": "16:9",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Field operations and sewerage infrastructure service context for Berjaya Sewerage Services",
        "caption": "Field operations & sewerage infrastructure reporting context",
        "poster": "/assets/industry-industrial.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "bss-work-1",
        "url": "/assets/who-we-are/engineer.webp",
        "type": "image",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Supervisor verification and completion sign-off workflow architecture under NIRAE AI",
        "caption": "Supervisor review & completion sign-off workflow",
        "poster": "/assets/who-we-are/engineer.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      }
    ],
    "challenge": "Field teams and supervisors needed a verifiable digital workflow to document sewerage maintenance, capture completion photos on site and issue clear client records.",
    "approach": "SGS AI Marketing designed a structured job completion and inspection workflow under NIRAE AI focused on fast mobile photo capture, clear status traceability and human supervisor sign-off.",
    "execution": "Role-based technician submission portal; time-stamped job photo logs; structured inspection checklists; supervisor review queue; and exportable work completion records.",
    "outcome": "Deployed custom field reporting system giving supervisors and operations staff a central, audit-ready record of completed work without paper chasing.",
    "tags": [
      "Field Reporting",
      "Photo Verification",
      "Supervisor Approval",
      "NIRAE AI"
    ],
    "hasVideo": false
  },
  {
    "id": "tcw-mall-campaign-support",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Multi-Brand Retail",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": true,
    "featuredRank": 2,
    "projectFacts": {
      "client": "TCW Mall",
      "sector": "FMCG & Multi-Brand Online Retail",
      "scope": "8 Campaign Videos (1:1) · 4 Promotional Posters (1:1)",
      "status": "Client Project",
      "region": "Malaysia",
      "year": "2026"
    },
    "deliverables": [
      "8 square promotional & product videos (1:1)",
      "4 square promotional campaign posters (1:1)",
      "Multi-brand campaign coordination for Dimes, Vico, Beanies & Oatside",
      "Feed-ready social & marketplace visual rollouts"
    ],
    "proofPoints": [
      "Coordinated campaign suite across four FMCG product lines: Dimes, Vico, Beanies and Oatside",
      "Structured 1:1 uncropped square format suited to marketplace and social placements"
    ],
    "index": "01",
    "total": "05",
    "title": "TCW Mall — Multi-Brand Campaign Support",
    "subtitle": "Videos and promotional posters supporting Dimes, Vico, Beanies and Oatside.",
    "coverImage": "",
    "posterUrl": "",
    "thumbnails": [],
    "gallery": [],
    "challenge": "TCW Mall required consistent, high-frequency campaign visuals across multiple distributed FMCG beverage and pantry brands without diluting individual brand recognition.",
    "approach": "Structured a cohesive 1:1 square campaign production system pairing short-form product video reels with coordinated promotional posters tailored for each participating brand.",
    "execution": "8 square campaign videos and 4 square promotional posters supporting Dimes, Vico, Beanies and Oatside retail promotions.",
    "outcome": "Delivered a coordinated multi-brand campaign toolkit enabling TCW Mall to run timely digital and marketplace promotions across multiple consumer product lines.",
    "tags": [
      "Multi-Brand Campaign",
      "Campaign Videos",
      "Promotional Posters",
      "FMCG Retail"
    ],
    "hasVideo": false
  },
  {
    "id": "project-1796299705860",
    "categoryId": "company-assets",
    "categoryLabel": "Company Assets & Digital Presence",
    "sector": "Industrial & Essential Services",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": true,
    "featuredRank": 3,
    "projectFacts": {
      "client": "Berjaya Sewerage Services Sdn. Bhd.",
      "sector": "Sewerage & Essential Infrastructure Services",
      "scope": "Company Profile Strategy, Copywriting & Editorial Design",
      "status": "Client Project",
      "region": "Malaysia",
      "year": "2026"
    },
    "deliverables": [
      "Corporate narrative and content hierarchy",
      "Teal, white and yellow editorial design system",
      "Company milestone timeline",
      "Vision and mission presentation",
      "Leadership and organisational pages",
      "Industry-specific visual direction",
      "Print-ready and digital presentation assets"
    ],
    "proofPoints": [
      "Built to support commercial tenders, property operator introductions and partner discussions",
      "Aligns operational track record and environmental compliance under a unified visual identity"
    ],
    "index": "01",
    "total": "03",
    "title": "Berjaya Sewerage Corporate Profile",
    "subtitle": "A credible company profile presenting operational experience, leadership and technical capability.",
    "coverImage": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299746803-img-berjaya-profile-01.webp",
    "posterUrl": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299746803-img-berjaya-profile-01.webp",
    "coverFit": "contain",
    "coverFocalPoint": "center",
    "thumbnails": [
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299774793-img-berjaya-profile-01.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299779977-img-berjaya-profile-02.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299788126-img-berjaya-profile-03.webp"
    ],
    "gallery": [
      {
        "id": "media-0",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299774793-img-berjaya-profile-01.webp",
        "type": "document spread",
        "aspectRatio": "3:2",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Berjaya Sewerage corporate profile spread showing company overview and leadership message",
        "caption": "Company overview and leadership message",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299774793-img-berjaya-profile-01.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "media-1",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299779977-img-berjaya-profile-02.webp",
        "type": "document spread",
        "aspectRatio": "3:2",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Berjaya Sewerage vision and mission editorial spread",
        "caption": "Vision and mission presentation",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299779977-img-berjaya-profile-02.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      },
      {
        "id": "media-1796299783941",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299788126-img-berjaya-profile-03.webp",
        "type": "document spread",
        "aspectRatio": "3:2",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Berjaya Sewerage milestones and organisational structure profile spread",
        "caption": "Milestones and organisational structure",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1796299788126-img-berjaya-profile-03.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 2
      }
    ],
    "challenge": "Berjaya Sewerage needed a professional credential document that could communicate its history, operational strength and environmental-service expertise to commercial clients, property operators and potential partners.",
    "approach": "Structured the company story around trust—business history, leadership, operational capability and environmental responsibility—then built a distinctive teal, white and yellow editorial system for clear print and digital presentation.",
    "execution": "Audited company credentials, leadership background and technical capabilities\nStructured narrative flow supporting commercial proposals and operator introductions\nProduced coordinated print-ready and digital presentation assets",
    "outcome": "A professional credential document that strengthens first impressions, supports proposals and introductions, and helps decision-makers recognise Berjaya Sewerage as an established operational partner.",
    "tags": [
      "Company Profile",
      "Editorial Design",
      "Corporate Copywriting",
      "Brand Presentation"
    ],
    "hasVideo": false
  },
  {
    "id": "biho-festive-campaign",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Food Heritage",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": true,
    "featuredRank": 4,
    "projectFacts": {
      "client": "BIHO Food",
      "sector": "FMCG · Heritage Food & Noodles",
      "scope": "Brand Strategy, Social Content & Festive Campaigns",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "Ongoing social media campaign artwork",
      "Seasonal & Deepavali festive campaign direction",
      "Vertical video reels for social distribution",
      "Product-focused pantry & meal storytelling"
    ],
    "proofPoints": [
      "Built around halal trust, family meal culture and Malaysian festive hospitality",
      "Coordinated series spanning static social creatives and 9:16 video reels"
    ],
    "index": "02",
    "total": "05",
    "title": "BIHO Food Brand & Festive Campaigns",
    "subtitle": "Brand and festive campaigns grounded in Malaysian food heritage and halal-certified products.",
    "coverImage": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/posters/1795961448998-poster-scrub-17s.webp",
    "posterUrl": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/posters/1795961448998-poster-scrub-17s.webp",
    "videoUrl": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/videos/1795961417707-BIHO_DEEPAVALI_AD_FINAL.mp4",
    "thumbnails": [
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961177494-img-Biho_18112026.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961206912-img-Payday_Noodle_Bliss.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961225008-img-11_11_PM__Lapar_Lagi_01.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961238683-img-BIHO_Bihun_Beras_Wangi_Pantry_Ad.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961250575-img-From_Scroll_to_Noodle_Bowl.webp",
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/posters/1795961167373-poster-scrub-1s.webp"
    ],
    "gallery": [
      {
        "id": "biho-img-0",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961177494-img-Biho_18112026.webp",
        "type": "poster",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "BIHO heritage social campaign visual showcasing family meals",
        "caption": "BIHO Festive Open House & Neighbourly Gifting",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/posters/1795961448998-poster-scrub-17s.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "biho-img-1",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961206912-img-Payday_Noodle_Bliss.webp",
        "type": "poster",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Payday Noodle Bliss promotional campaign visual for BIHO",
        "caption": "Payday Noodle Bliss Campaign Visual",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961206912-img-Payday_Noodle_Bliss.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      },
      {
        "id": "biho-img-2",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961225008-img-11_11_PM__Lapar_Lagi_01.webp",
        "type": "poster",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Late night supper social series artwork for BIHO noodles",
        "caption": "11:11 PM Lapar Lagi Social Series",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961225008-img-11_11_PM__Lapar_Lagi_01.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 2
      },
      {
        "id": "media-1795961000979",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961238683-img-BIHO_Bihun_Beras_Wangi_Pantry_Ad.webp",
        "type": "poster",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "BIHO Bihun Beras Wangi pantry staple visual",
        "caption": "BIHO Bihun Beras Wangi Pantry Feature",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961238683-img-BIHO_Bihun_Beras_Wangi_Pantry_Ad.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 3
      },
      {
        "id": "media-1795961003603",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961250575-img-From_Scroll_to_Noodle_Bowl.webp",
        "type": "poster",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "From Scroll to Noodle Bowl digital conversion campaign artwork",
        "caption": "From Scroll to Noodle Bowl Campaign Visual",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795961250575-img-From_Scroll_to_Noodle_Bowl.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 4
      },
      {
        "id": "media-1795961293297",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/videos/1795961302334-BIHO_3RD_REEL.mp4",
        "type": "video",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "BIHO festive vertical video reel",
        "caption": "BIHO Festive & Social Video Reel",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/posters/1795961167373-poster-scrub-1s.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 5
      }
    ],
    "challenge": "Stay relevant to modern consumers while protecting a long-established heritage food identity across seasonal retail moments.",
    "approach": "Built human-centred themes around family meals, festive sharing, Malaysian food heritage and halal trust.",
    "execution": "Social content; seasonal and festive campaigns; vertical commercial reels; and pantry product artwork.",
    "outcome": "Established a consistent content direction that presents BIHO as familiar, trusted and relevant to today’s Malaysian audience.",
    "tags": [
      "Festive Campaigns",
      "Social Content",
      "FMCG Heritage",
      "Video Production"
    ],
    "hasVideo": true
  },
  {
    "id": "kantha-inflow-corporate-presence",
    "categoryId": "company-assets",
    "categoryLabel": "Company Assets & Digital Presence",
    "sector": "Environmental Engineering · Sewerage & STP",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": true,
    "featuredRank": 5,
    "projectFacts": {
      "client": "Kantha Inflow Services",
      "sector": "Environmental Engineering · Sewerage & STP",
      "scope": "Company Profile & Google Business Presence",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "Company profile structure & technical copywriting",
      "Corporate editorial layout & trust messaging",
      "Google Business Profile setup & local presence artwork",
      "Coordinated print & digital client presentation assets"
    ],
    "proofPoints": [
      "Unifies B2B engineering capability statements and local Google discovery under one identity"
    ],
    "index": "02",
    "total": "03",
    "title": "Kantha Inflow Services",
    "subtitle": "Company profile and Google Business presence built for commercial clarity and local search credibility.",
    "coverImage": "/assets/work/kantha-corporate-profile-cover.webp",
    "posterUrl": "/assets/work/kantha-corporate-profile-cover.webp",
    "coverFit": "cover",
    "coverFocalPoint": "center",
    "thumbnails": [
      "/assets/work/kantha-corporate-profile-cover.webp",
      "/assets/work/kantha-brand-philosophy-trust.webp",
      "/assets/work/kantha-google-business-presence.webp"
    ],
    "gallery": [
      {
        "id": "kantha-profile-cover",
        "url": "/assets/work/kantha-corporate-profile-cover.webp",
        "type": "document spread",
        "aspectRatio": "16:9",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Kantha Inflow Services corporate profile cover and mission spread",
        "caption": "Corporate profile cover, vision and mission presentation",
        "poster": "/assets/work/kantha-corporate-profile-cover.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "kantha-philosophy-trust",
        "url": "/assets/work/kantha-brand-philosophy-trust.webp",
        "type": "document spread",
        "aspectRatio": "16:9",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Kantha Inflow Services brand philosophy and industry trust spread",
        "caption": "Brand philosophy and industry trust presentation",
        "poster": "/assets/work/kantha-brand-philosophy-trust.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      },
      {
        "id": "kantha-google-presence",
        "url": "/assets/work/kantha-google-business-presence.webp",
        "type": "website screenshot",
        "aspectRatio": "3:2",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Kantha Inflow Services Google Business Profile presence",
        "caption": "Google Business presence presentation",
        "poster": "/assets/work/kantha-google-business-presence.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 2
      }
    ],
    "challenge": "Kantha Inflow Services required a clearer and more professional way to present its sewerage, grease-trap and STP maintenance capabilities to commercial and industrial decision-makers.",
    "approach": "Developed a coordinated company-profile and digital-presence system that communicates technical expertise, service philosophy and operational value across client introductions and local discovery.",
    "execution": "Consolidated sewerage, grease-trap and STP service capabilities into clear commercial messaging\nAligned corporate profile spreads with local Google Business search positioning\nPrepared cohesive client-facing materials for procurement and proposal use",
    "outcome": "A unified corporate credential toolkit for procurement discussions, customer presentations and local online discovery.",
    "tags": [
      "Company Profile",
      "Google Business Profile",
      "Corporate Design",
      "B2B Credibility"
    ],
    "hasVideo": false
  },
  {
    "id": "rasa-dunia-packaging",
    "categoryId": "packaging-experience",
    "categoryLabel": "Packaging & Product Experience",
    "sector": "FMCG · Specialty Pantry & Dried Foods",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": true,
    "featuredRank": 6,
    "projectFacts": {
      "client": "Rasa Dunia",
      "sector": "FMCG · Specialty Pantry & Dried Foods",
      "scope": "Packaging Direction & Product Range Presentation",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "Coordinated packaging architecture across nuts, dates & Grade A ikan bilis",
      "Pouch & jar hierarchy layouts",
      "Origin & grade legibility system",
      "Retail product presentation shots"
    ],
    "proofPoints": [
      "Establishes a cohesive visual system spanning three distinct pantry categories under one brand"
    ],
    "index": "01",
    "total": "01",
    "title": "Rasa Dunia Packaging Collection",
    "subtitle": "Premium packaging direction for nuts, dates and Grade A ikan bilis.",
    "coverImage": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967741740-img-rasa-dunia-packaging.webp",
    "posterUrl": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967741740-img-rasa-dunia-packaging.webp",
    "coverFit": "contain",
    "coverFocalPoint": "center",
    "thumbnails": [
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967741740-img-rasa-dunia-packaging.webp"
    ],
    "gallery": [
      {
        "id": "rasadunia-img-0",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967741740-img-rasa-dunia-packaging.webp",
        "type": "packaging mockup",
        "aspectRatio": "4:3",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Rasa Dunia packaging collection featuring Uzbekistan nuts, dates and Grade A ikan bilis",
        "caption": "Coordinated packaging presentation across nuts, dates and Grade A ikan bilis",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967741740-img-rasa-dunia-packaging.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      }
    ],
    "challenge": "Present three diverse pantry offerings—Uzbekistan premium nuts, dates and Grade A ikan bilis—under one coherent, retail-ready brand.",
    "approach": "Built a shared packaging language using structured label hierarchy, origin clarity and clean product-led visuals with room for category differentiation.",
    "execution": "Packaging direction across Uzbekistan premium nuts, premium dates and Grade A ikan bilis formats.",
    "outcome": "Unified packaging direction supporting consistent consumer and retail presentation across future product extensions.",
    "tags": [
      "Packaging Design",
      "Food Retail",
      "Product Hierarchy",
      "Visual Direction"
    ],
    "hasVideo": false
  },
  {
    "id": "nelson-trading-launch",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Premium Imports",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": false,
    "projectFacts": {
      "client": "Nelson Trading",
      "sector": "FMCG · Imported Goods",
      "scope": "Brand Launch Positioning, Key Visuals & Announcement Film",
      "status": "Client Project",
      "region": "Malaysia & Regional Trade"
    },
    "deliverables": [
      "Launch brand positioning & visual direction",
      "Campaign announcement key visuals",
      "Trade & distributor introduction assets",
      "Cinematic 9:16 brand launch film"
    ],
    "index": "03",
    "total": "05",
    "title": "Nelson Trading Brand Launch",
    "subtitle": "Brand positioning and launch content for a premium imported-goods business entering regional trade.",
    "coverImage": "/assets/work/nelson-trading.webp",
    "posterUrl": "/assets/work/nelson-trading.webp",
    "thumbnails": [
      "/assets/work/nelson-trading.webp",
      "/assets/work/nelson-diamond.webp",
      "/assets/work/city-ooh.webp"
    ],
    "gallery": [
      {
        "id": "nelson-img-1",
        "url": "/assets/work/nelson-trading.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Nelson Trading brand identity and celestial launch visual",
        "caption": "Master Identity & Campaign Launch Visual",
        "poster": "/assets/work/nelson-trading.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "nelson-img-2",
        "url": "/assets/work/nelson-diamond.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Nelson Trading quality verification key visual",
        "caption": "Precision Inspection Key Visual",
        "poster": "/assets/work/nelson-diamond.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      },
      {
        "id": "nelson-img-3",
        "url": "/assets/work/city-ooh.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Out-of-home campaign placement concept for Nelson Trading",
        "caption": "Out-of-Home & Digital Adaptation",
        "poster": "/assets/work/city-ooh.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 2
      }
    ],
    "challenge": "Introduce a new imported-goods trading company with immediate credibility across multiple consumer product categories.",
    "approach": "Developed a launch direction centred on global sourcing standards, sharp presentation and regional trade relevance.",
    "execution": "Brand messaging; campaign art direction; master launch visuals; and distributor introduction collateral.",
    "outcome": "Created a consistent visual and strategic foundation for Nelson Trading’s market introduction and ongoing product rollouts.",
    "tags": [
      "Brand Launch",
      "Campaign Direction",
      "Key Visuals",
      "FMCG Trade"
    ],
    "hasVideo": false
  },
  {
    "id": "alzara-curry-powder",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Spices & Culinary",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": false,
    "projectFacts": {
      "client": "Alzara",
      "sector": "FMCG · Spices & Culinary",
      "scope": "Culinary Commercial Film & Campaign Visuals",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "9:16 culinary commercial video reel",
      "Product-led kitchen key visuals",
      "Social campaign cutdowns & posters",
      "Natural acoustic sound design"
    ],
    "index": "04",
    "total": "05",
    "title": "Alzara Selera Terangkat",
    "subtitle": "Culinary commercial film and appetite-led campaign content built around Alzara’s spice range.",
    "coverImage": "/assets/work/alzara-curry-poster.webp",
    "posterUrl": "/assets/work/alzara-curry-poster.webp",
    "videoUrl": "/assets/work/alzara-curry-reel.mp4",
    "thumbnails": [
      "/assets/work/alzara-curry-poster.webp",
      "/assets/work/alzara-curry-chef.webp"
    ],
    "gallery": [
      {
        "id": "alzara-vid-0",
        "url": "/assets/work/alzara-curry-reel.mp4",
        "type": "video",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Alzara Selera Terangkat 9:16 culinary commercial video reel",
        "caption": "Alzara Selera Terangkat 9:16 Culinary Reel",
        "poster": "/assets/work/alzara-curry-poster.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "alzara-img-1",
        "url": "/assets/work/alzara-curry-poster.webp",
        "type": "poster",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Master Chef presenting Alzara Serbuk Kari Daging with simmering dish",
        "caption": "Master Chef with Serbuk Kari Daging",
        "poster": "/assets/work/alzara-curry-poster.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      },
      {
        "id": "alzara-img-2",
        "url": "/assets/work/alzara-curry-chef.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Chef culinary preparation featuring fresh Alzara spices",
        "caption": "Chef Endorsement & Fresh Spices",
        "poster": "/assets/work/alzara-curry-chef.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 2
      }
    ],
    "challenge": "Turn everyday spice products into memorable, appetising brand content inside Malaysia’s competitive food category.",
    "approach": "Paired real culinary demonstration and close-up dish visuals with a confident campaign line built for social engagement.",
    "execution": "Commercial 9:16 video reel; colour grading; natural sound design; and social campaign posters.",
    "outcome": "Delivered a repeatable creative platform supporting product education and ongoing digital retail promotion.",
    "tags": [
      "Culinary Film",
      "Brand Campaign",
      "Video Production",
      "FMCG Spices"
    ],
    "hasVideo": true
  },
  {
    "id": "mykaapie-filter-coffee",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Specialty Beverages",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": false,
    "projectFacts": {
      "client": "MyKaapie by Enricos",
      "sector": "FMCG · Specialty Beverages",
      "scope": "Sensory Launch Film & Product Visual Toolkit",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "Sensory 9:16 beverage launch video",
      "Hero coffee & brass dabara product photography",
      "Title motion direction & acoustic sound design",
      "Social & cafe launch visuals"
    ],
    "index": "05",
    "total": "05",
    "title": "MyKaapie by Enricos",
    "subtitle": "Launch storytelling introducing South Indian filter-coffee culture to Malaysian consumers.",
    "coverImage": "/assets/work/mykaapie-coffee-poster.webp",
    "posterUrl": "/assets/work/mykaapie-coffee-poster.webp",
    "videoUrl": "/assets/work/mykaapie-coffee-reel.mp4",
    "thumbnails": [
      "/assets/work/mykaapie-coffee-poster.webp",
      "/assets/work/mykaapie-pour.webp",
      "/assets/work/mykaapie-cup.webp"
    ],
    "gallery": [
      {
        "id": "mykaapie-vid-0",
        "url": "/assets/work/mykaapie-coffee-reel.mp4",
        "type": "video",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "MyKaapie by Enricos slow-pour sensory launch video reel",
        "caption": "MyKaapie Slow-Pour Sensory Film",
        "poster": "/assets/work/mykaapie-coffee-poster.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "mykaapie-img-1",
        "url": "/assets/work/mykaapie-coffee-poster.webp",
        "type": "poster",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Steaming brass tumbler and roasted coffee beans for MyKaapie",
        "caption": "Brass Tumbler & Roasted Coffee Craft",
        "poster": "/assets/work/mykaapie-coffee-poster.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      },
      {
        "id": "mykaapie-img-2",
        "url": "/assets/work/mykaapie-pour.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Micro-crema pour detail of MyKaapie filter coffee",
        "caption": "Rich Micro-Crema Pour Detail",
        "poster": "/assets/work/mykaapie-pour.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 2
      },
      {
        "id": "mykaapie-img-3",
        "url": "/assets/work/mykaapie-cup.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "MyKaapie packaged South Indian coffee cup launch visual",
        "caption": "Authentic South Indian Coffee Launch Visual",
        "poster": "/assets/work/mykaapie-cup.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 3
      }
    ],
    "challenge": "Introduce traditional filter coffee craft in a way that feels authentic, accessible and distinctive to modern packaged-beverage buyers.",
    "approach": "Built the visual story around preparation, aroma, cultural familiarity and the tactile brass dabara serving ritual.",
    "execution": "Sensory vertical launch reel; product key visuals; custom sound mix; and launch campaign artwork.",
    "outcome": "Created a cohesive content direction connecting heritage coffee craft with contemporary packaged beverage retail.",
    "tags": [
      "Beverage Launch",
      "Sensory Film",
      "Product Storytelling",
      "FMCG"
    ],
    "hasVideo": true
  },
  {
    "id": "kld-corporate-identity",
    "categoryId": "company-assets",
    "categoryLabel": "Company Assets & Digital Presence",
    "sector": "Construction & Sewerage Services",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": false,
    "projectFacts": {
      "client": "KLD Construction & Sewerage",
      "sector": "Construction & Sewerage Services",
      "scope": "Company Profile, Business Cards & Corporate Identity",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "Company profile structure & layout",
      "Executive business card system",
      "Coordinated corporate identity assets",
      "Client introduction & site presentation materials"
    ],
    "index": "03",
    "total": "03",
    "title": "KLD Corporate Identity",
    "subtitle": "Company profile, business cards and essential presentation assets built for industrial introductions.",
    "coverImage": "/assets/work/kld-corporate-identity.webp",
    "posterUrl": "/assets/work/kld-corporate-identity.webp",
    "coverFit": "cover",
    "coverFocalPoint": "center",
    "thumbnails": [
      "/assets/work/kld-corporate-identity.webp"
    ],
    "gallery": [
      {
        "id": "kld-corporate-system",
        "url": "/assets/work/kld-corporate-identity.webp",
        "type": "document spread",
        "aspectRatio": "16:9",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "KLD Construction and Sewerage corporate profile and identity presentation",
        "caption": "Corporate profile and identity system presentation",
        "poster": "/assets/work/kld-corporate-identity.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      }
    ],
    "challenge": "Bring KLD’s construction and sewerage capabilities into a clearer, more consistent format for business introductions, site discussions and formal communication.",
    "approach": "Structured the company story and service capabilities into a practical corporate identity system suited to daily commercial use.",
    "execution": "Organised construction and sewerage capabilities into an accessible company narrative\nUnified colour and typography across corporate profile spreads and business cards\nPrepared practical presentation materials for commercial and site discussions",
    "outcome": "A consistent set of practical presentation materials helping KLD communicate its services with greater clarity and professionalism.",
    "tags": [
      "Company Profile",
      "Business Cards",
      "Corporate Identity",
      "Industrial B2B"
    ],
    "hasVideo": false
  },
  {
    "id": "mallora-wellness-packaging",
    "categoryId": "websites-commerce",
    "categoryLabel": "Websites & Digital Commerce",
    "sector": "Wellness & Consumer Retail",
    "projectType": "client",
    "statusLabel": "CLIENT PROJECT",
    "featured": false,
    "projectFacts": {
      "client": "Mallora Wellness",
      "sector": "Wellness & Consumer Retail",
      "scope": "E-commerce Storefront Setup & Launch Visuals",
      "status": "Client Project",
      "region": "Malaysia"
    },
    "deliverables": [
      "Digital storefront structure & product pages",
      "Initial packaging visual direction",
      "Coordinated product & lifestyle launch graphics",
      "Online merchandising presentation"
    ],
    "index": "01",
    "total": "01",
    "title": "Mallora Wellness E-commerce Launch",
    "subtitle": "Packaging, e-commerce setup and launch visuals for an emerging wellness brand.",
    "coverImage": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967714545-img-mallora-wellness-launch.webp",
    "posterUrl": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967714545-img-mallora-wellness-launch.webp",
    "coverFit": "contain",
    "coverFocalPoint": "center",
    "thumbnails": [
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967714545-img-mallora-wellness-launch.webp"
    ],
    "gallery": [
      {
        "id": "mallora-img-0",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967714545-img-mallora-wellness-launch.webp",
        "type": "website screenshot",
        "aspectRatio": "4:3",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Mallora Wellness packaging and e-commerce launch direction",
        "caption": "Packaging and e-commerce launch direction",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967714545-img-mallora-wellness-launch.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      }
    ],
    "challenge": "Build consumer trust across physical packaging and online shopping touchpoints while establishing Mallora Wellness’s commercial foundation.",
    "approach": "Developed a calm, consistent visual direction connecting the initial packaging aesthetic with clear e-commerce product presentation.",
    "execution": "Translated wellness brand positioning into unified packaging and storefront layouts\nStructured product category architecture and online merchandising pages\nProduced launch visuals for consistent digital retail presentation",
    "outcome": "A unified launch foundation that presents products consistently across packaging and digital selling channels.",
    "tags": [
      "E-commerce Setup",
      "Wellness Brand",
      "Launch Visuals",
      "Digital Commerce"
    ],
    "hasVideo": false
  },
  {
    "id": "project-1795967787917",
    "categoryId": "ai-systems",
    "categoryLabel": "AI Systems & Business Automation",
    "sector": "SME Operations · Finance Administration",
    "projectType": "capability",
    "statusLabel": "CUSTOM SYSTEM",
    "featured": false,
    "projectFacts": {
      "sector": "SME Operations & Finance Administration",
      "scope": "Custom Invoicing, Quotation & Voucher Web Portal",
      "status": "Custom System · NIRAE AI",
      "region": "Malaysia"
    },
    "deliverables": [
      "Unified portal for invoices & quotations",
      "Payment voucher & cash voucher generation",
      "Reusable client & business detail profiles",
      "Standardised print-ready document outputs"
    ],
    "index": "02",
    "total": "04",
    "title": "Finance Document Portal",
    "subtitle": "One structured portal for invoices, quotations, payment vouchers and cash vouchers.",
    "coverImage": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967792925-img-business-documents-portal.webp",
    "posterUrl": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967792925-img-business-documents-portal.webp",
    "coverFit": "contain",
    "coverFocalPoint": "center",
    "thumbnails": [
      "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967792925-img-business-documents-portal.webp"
    ],
    "gallery": [
      {
        "id": "media-0",
        "url": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967792925-img-business-documents-portal.webp",
        "type": "application screenshot",
        "aspectRatio": "4:3",
        "fit": "contain",
        "focalPoint": "center",
        "alt": "Redacted interface overview of the Finance Document Portal",
        "caption": "Unified document portal supporting invoices, quotations and vouchers",
        "poster": "https://bhnrghkqxhqpvahuidfd.supabase.co/storage/v1/object/public/cms-media/images/1795967792925-img-business-documents-portal.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      }
    ],
    "challenge": "Reduce repetitive document preparation and prevent formatting inconsistencies across everyday invoices, quotations and vouchers.",
    "approach": "Consolidated all four commercial document types into one focused interface with reusable business profiles, structured forms and consistent formatting.",
    "execution": "Custom web application generating invoices, quotations, payment vouchers and cash vouchers from a shared operational workflow.",
    "outcome": "Simplified recurring document preparation and improved administrative consistency for small-business finance workflows.",
    "tags": [
      "Custom System",
      "Invoicing & Quotations",
      "Voucher Control",
      "NIRAE AI"
    ],
    "hasVideo": false
  },
  {
    "id": "business-document-operations-system",
    "categoryId": "ai-systems",
    "categoryLabel": "AI Systems & Business Automation",
    "sector": "Operations & Commercial Control",
    "projectType": "capability",
    "statusLabel": "CUSTOM SYSTEM",
    "featured": false,
    "projectFacts": {
      "sector": "SME Commercial & Purchasing Operations",
      "scope": "Quotations, Job Tracking & PO Approval Architecture",
      "status": "Custom System · NIRAE AI",
      "region": "Malaysia"
    },
    "deliverables": [
      "Standardised quotation & PO generation",
      "Linked job-number operational tracking",
      "Role-based purchasing approval routing",
      "Searchable document & vendor history"
    ],
    "index": "03",
    "total": "04",
    "title": "Operations & Procurement Portal",
    "subtitle": "Quotations, job records, purchase orders, vendor tracking and approvals in one structured system.",
    "coverImage": "/assets/who-we-are/engineer.webp",
    "posterUrl": "/assets/who-we-are/engineer.webp",
    "thumbnails": [
      "/assets/who-we-are/engineer.webp",
      "/assets/industry-sme.webp"
    ],
    "gallery": [
      {
        "id": "doc-ops-0",
        "url": "/assets/who-we-are/engineer.webp",
        "type": "image",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "NIRAE AI operational control architecture for operations and procurement approvals",
        "caption": "Structured quotation, PO and approval architecture",
        "poster": "/assets/who-we-are/engineer.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "doc-ops-1",
        "url": "/assets/industry-sme.webp",
        "type": "image",
        "aspectRatio": "16:9",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Commercial management team reviewing integrated operations workflows",
        "caption": "Operational & commercial control for growing teams",
        "poster": "/assets/industry-sme.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      }
    ],
    "challenge": "Growing service and trading businesses often juggle scattered spreadsheets, manual quotation templates and unlinked purchase approvals across teams.",
    "approach": "Built a modular document and operations architecture connecting commercial quotations, job references, purchasing requests and team sign-offs under one consistent workflow.",
    "execution": "Standardised quotation and PO generation; linked job-number tracking; role-based approval routing; and searchable document history.",
    "outcome": "Custom document operations system reducing manual re-keying and giving business owners clearer visibility over commercial commitments.",
    "tags": [
      "Custom System",
      "Quotations & POs",
      "Approval Workflow",
      "NIRAE AI"
    ],
    "hasVideo": false
  },
  {
    "id": "smart-contact-capture-directory",
    "categoryId": "ai-systems",
    "categoryLabel": "AI Systems & Business Automation",
    "sector": "Sales & Partner Operations",
    "projectType": "capability",
    "statusLabel": "CUSTOM SYSTEM",
    "featured": false,
    "projectFacts": {
      "sector": "B2B Sales & Partner Administration",
      "scope": "Contact Intake Validation & WhatsApp Directory",
      "status": "Custom System · NIRAE AI",
      "region": "Malaysia & Singapore"
    },
    "deliverables": [
      "Structured contact & business-card intake",
      "Duplicate prevention & regional phone validation",
      "Searchable supplier & client categories",
      "One-tap WhatsApp follow-up routing"
    ],
    "index": "04",
    "total": "04",
    "title": "Smart Contact Capture & WhatsApp Directory",
    "subtitle": "Captures business-card contacts cleanly and enables one-tap WhatsApp follow-up across teams.",
    "coverImage": "/assets/who-we-are/connect.webp",
    "posterUrl": "/assets/who-we-are/connect.webp",
    "thumbnails": [
      "/assets/who-we-are/connect.webp",
      "/assets/who-we-are/engineer.webp"
    ],
    "gallery": [
      {
        "id": "contact-dir-0",
        "url": "/assets/who-we-are/connect.webp",
        "type": "image",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "B2B partner and client contact directory workflow",
        "caption": "Organised B2B partner & client directory intake",
        "poster": "/assets/who-we-are/connect.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 0
      },
      {
        "id": "contact-dir-1",
        "url": "/assets/who-we-are/engineer.webp",
        "type": "image",
        "aspectRatio": "4:5",
        "fit": "cover",
        "focalPoint": "center",
        "alt": "Validated regional phone fields and direct WhatsApp handoff",
        "caption": "Validated contact fields & direct WhatsApp follow-up",
        "poster": "/assets/who-we-are/engineer.webp",
        "published": true,
        "approvedForPublic": true,
        "sortOrder": 1
      }
    ],
    "challenge": "Sales teams and business owners routinely collect physical business cards and ad-hoc enquiries that remain scattered across personal phones without consistent categorisation.",
    "approach": "Designed under NIRAE AI as a focused contact capture and directory system validating company names, roles, categories and Malaysian or regional phone formats in one shared database.",
    "execution": "Structured contact intake views; duplicate prevention checks; searchable supplier and client categories; and direct WhatsApp follow-up links.",
    "outcome": "Custom contact directory workflow keeping partner and prospect records organised, searchable and ready for timely follow-up.",
    "tags": [
      "Custom System",
      "Contact Directory",
      "WhatsApp Workflow",
      "NIRAE AI"
    ],
    "hasVideo": false
  }
];

export const CONTACT_CONTENT: ContactContent = {
  "num": "06",
  "eyebrow": "CONTACT",
  "headline": "Tell us what needs to move forward.",
  "intro": "Share the priority—brand visibility, content, enquiries or repetitive work. We respond within one business day.",
  "details": [
    {
      "label": "Phone & WhatsApp · TK",
      "value": "+60 11-3944 0907",
      "subtext": "Founder · Strategy & AI Solutions",
      "href": "tel:+601139440907",
      "type": "tel"
    },
    {
      "label": "Consultations & Appointments",
      "value": "+60 17-270 8575",
      "href": "tel:+60172708575",
      "type": "tel"
    },
    {
      "label": "Email",
      "value": "marketing@sgsaigroup.com",
      "href": "mailto:marketing@sgsaigroup.com",
      "type": "mailto"
    },
    {
      "label": "Regional coverage",
      "value": "Malaysia · Singapore",
      "type": "text"
    }
  ],
  "cardTitle": "Start a conversation",
  "cardIntro": "Share a short brief below, or contact TK by WhatsApp or email.",
  "successMessage": "Your enquiry has been received. Our team will review your brief and follow up via email or WhatsApp.",
  "footerTagline": "",
  "footerPrivacy": "Information submitted is used to respond to your enquiry. By submitting this form, you acknowledge our Privacy Notice.",
  "brandAudit": {
    "eyebrow": "COMPLIMENTARY REVIEW",
    "headline": "Start with a clearer view.",
    "description": "Receive a focused two-page Brand & Digital Presence Audit covering three priority gaps, practical improvements and recommended next steps.",
    "deliverables": [
      {
        "num": "01",
        "title": "Priority gaps",
        "description": "The three issues most likely to weaken clarity, credibility or conversion."
      },
      {
        "num": "02",
        "title": "Practical improvements",
        "description": "Focused changes suited to your current business stage and resources."
      },
      {
        "num": "03",
        "title": "Recommended next steps",
        "description": "A clear sequence for improving your brand and digital presence."
      }
    ],
    "ctaLabel": "Request Complimentary Audit",
    "qualificationNote": "Available to selected Malaysian SMEs and growing brands. No obligation."
  }
};
