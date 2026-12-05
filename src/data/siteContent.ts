/**
 * SGS AI Group - Site Content & Brand Configuration
 * Visual Master: /public/assets/aistudio/SGS_AI_Group_Portfolio_Showcase_e406d3e2.png
 * Master Company: SGS AI Group (Creative Intelligence × AI Engineering)
 * Division: SGS AI Marketing (Creative and digital marketing company serving Malaysia and Singapore)
 * Brand Philosophy: Human Thinking. Intelligent Execution.
 * Generated via SGS AI Group Visual Content & Design Editor
 */

export type DeviceBreakpoint = 'laptop' | 'tablet' | 'mobile';
export type MediaAspectRatio = 'auto' | '16:9' | '16:10' | '4:3' | '3:2' | '4:5' | '3:4' | '9:16' | '1:1';
export type MediaFitMode = 'cover' | 'contain';
export type MediaFocalPoint = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type DeviceHeightScale = 'compact' | 'standard' | 'tall';

export interface DeviceMediaOverride {
  aspectRatio?: MediaAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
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
  cropAspect?: '16:9' | '4:3' | '1:1' | 'auto';
  focalPoint?: MediaFocalPoint;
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
  focalPoint?: MediaFocalPoint;
  responsiveMedia?: ResponsiveMediaOverrides;
}

export interface GalleryMediaItem {
  id?: string;
  url: string;
  type: 'image' | 'video';
  title?: string;
  caption?: string;
  aspectRatio?: MediaAspectRatio;
  fit?: MediaFitMode;
  focalPoint?: MediaFocalPoint;
  poster?: string;
  responsiveMedia?: ResponsiveMediaOverrides;
}

export interface CaseStudy {
  id: string;
  categoryId: string;
  categoryLabel: string;
  sector: string;
  projectType?: 'client' | 'capability';
  statusLabel?: string;
  index: string;
  total: string;
  title: string;
  subtitle: string;
  coverImage: string;
  posterUrl?: string;
  coverFit?: MediaFitMode;
  coverFocalPoint?: MediaFocalPoint;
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
  backgroundFit?: MediaFitMode;
  backgroundFocalPoint?: MediaFocalPoint;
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
  "gtmContainerId": "",
  "googleAdsId": "",
  "googleAdsConversionLabel": "",
  "indexNowKey": "",
  "consentBannerEnabled": true
};

export const SITE_CONFIG: SiteConfig = {
  "brandName": "SGS AI Group",
  "marketingBrandName": "SGS AI Marketing",
  "philosophy": "The New Way of Seeing Business",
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
  "eyebrow": "THE NEW WAY OF SEEING BUSINESS",
  "headlineLines": [
    "WE BUILD BRANDS,",
    "CAMPAIGNS AND",
    "INTELLIGENT SYSTEMS."
  ],
  "supportParagraph": "We bring creative strategy and practical business technology together—helping Malaysian businesses strengthen their market presence and simplify how work gets done.",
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
  "headlineMain": "One partner for brand growth.",
  "headlineAccent": "And business technology.",
  "description": "SGS AI Marketing helps growing businesses build the brand customers see and the systems their teams use. Through SGS AI Group and NIRAE AI, we connect strategy, content, websites and practical technology in one accountable partnership.",
  "baseline": "STRATEGY-LED · HUMAN-LED · AI-POWERED",
  "cards": [
    {
      "title": "CREATE",
      "subtitle": "Brand strategy, visual identity and campaigns built for stronger recognition.",
      "image": "/assets/who-we-are/create.webp",
      "imageAlt": "Creative director evaluating visual brand systems and production direction at SGS AI Marketing"
    },
    {
      "title": "CONNECT",
      "subtitle": "Content, websites and campaigns that turn attention into meaningful enquiries.",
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
      "audience": "Founders · Emerging Ventures · Specialist Brands",
      "summary": "Establish a credible brand, digital presence and sales foundation."
    },
    {
      "id": "Grow & Scale",
      "title": "GROW & SCALE",
      "audience": "Established SMEs · Regional B2B & Consumer Brands",
      "summary": "Strengthen campaigns, content, commerce and customer acquisition."
    },
    {
      "id": "Transform & Lead",
      "title": "TRANSFORM & LEAD",
      "audience": "Service Operations · Growing Organisations",
      "summary": "Improve operations through custom systems, automation and NIRAE technology."
    }
  ]
};

export const INDUSTRIES_CONTENT: IndustriesContent = {
  "num": "03",
  "eyebrow": "INDUSTRIES",
  "headlineMain": "Built around how your",
  "headlineAccent": "business actually works.",
  "description": "Different industries need different creative and technology responses. We shape the solution around the customers, workflows and priorities that matter.",
  "items": [
    {
      "id": "fmcg",
      "num": "01",
      "title": "FMCG & Consumer Brands",
      "description": "Packaging systems, festive campaigns and retail launch assets built for everyday shelf visibility.",
      "image": "/assets/industry-fmcg.webp",
      "imageAlt": "FMCG consumer packaged goods and artisanal food bottles showcased on retail shelves"
    },
    {
      "id": "industrial",
      "num": "02",
      "title": "Industrial & Essential Services",
      "description": "Company profiles, tender credentials and field completion systems tailored for engineering and sewerage teams.",
      "image": "/assets/industry-industrial.webp",
      "imageAlt": "Industrial and essential services facility illuminated at dusk"
    },
    {
      "id": "retail",
      "num": "03",
      "title": "Retail & Digital Commerce",
      "description": "Product presentation, campaign visuals and practical e-commerce foundations designed for modern buyers.",
      "image": "/assets/industry-retail.webp",
      "imageAlt": "Modern luxury retail store and merchandising lighting experience"
    },
    {
      "id": "sme",
      "num": "04",
      "title": "SMEs & Professional Services",
      "description": "Clear corporate websites, identity systems and document workflows that simplify how growing teams operate.",
      "image": "/assets/industry-sme.webp",
      "imageAlt": "Corporate and professional services executives reviewing strategic direction"
    },
    {
      "id": "distribution",
      "num": "05",
      "title": "Distribution & Supply Chain",
      "description": "Structured contact directories, trade communications and operational tools built for multi-site coordination.",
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
      "description": "Brand positioning, corporate identity, company profiles and packaging design built for commercial credibility.",
      "iconName": "lightbulb"
    },
    {
      "num": "02",
      "title": "Content & Campaigns",
      "description": "Commercial reels, festive campaigns, product visuals and search visibility designed to earn qualified enquiries.",
      "iconName": "video"
    },
    {
      "num": "03",
      "title": "Websites & Digital Commerce",
      "description": "Fast, structured corporate websites and focused e-commerce storefronts built for trust and discoverability.",
      "iconName": "monitor"
    },
    {
      "num": "04",
      "title": "Custom Applications",
      "description": "Practical web and field applications under NIRAE AI tailored around real operational reporting and team oversight.",
      "iconName": "cpu"
    },
    {
      "num": "05",
      "title": "Workflow Automation",
      "description": "Quotations, job records, budget tools and structured directories built to cut manual re-keying without unnecessary complexity.",
      "iconName": "settings"
    },
    {
      "num": "06",
      "title": "Compliance Systems",
      "description": "Structured obligations tracking, inspection logs and human-reviewed audit trails led by NIRAE Compliance.",
      "iconName": "shield"
    }
  ]
};

export const WORK_CATEGORIES: WorkCategory[] = [
  {
    "id": "brand-campaigns",
    "label": "Brand & Campaigns"
  },
  {
    "id": "packaging-experience",
    "label": "Packaging & Product Experience"
  },
  {
    "id": "company-assets",
    "label": "Company Assets & Digital Presence"
  },
  {
    "id": "websites-commerce",
    "label": "Websites & Digital Commerce"
  },
  {
    "id": "ai-systems",
    "label": "AI Systems & Business Automation"
  }
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    "id": "nelson-trading-launch",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG",
    "projectType": "client",
    "index": "01",
    "total": "04",
    "title": "Nelson Trading Launch",
      "subtitle": "Brand launch direction, campaign visuals, and regional rollout built to earn distributor and market trust.",
      "coverImage": "/assets/work/nelson-diamond.webp",
      "posterUrl": "/assets/work/nelson-diamond.webp",
      "thumbnails": [
        "/assets/work/nelson-diamond.webp",
        "/assets/work/nelson-trading.webp",
        "/assets/work/city-ooh.webp"
      ],
      "gallery": [
        {
          "id": "nelson-img-1",
          "url": "/assets/work/nelson-diamond.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Precision Inspection Key Visual",
          "poster": "/assets/work/nelson-diamond.webp"
        },
        {
          "id": "nelson-img-2",
          "url": "/assets/work/nelson-trading.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Master Identity & Campaign Visual",
          "poster": "/assets/work/nelson-trading.webp"
        },
        {
          "id": "nelson-img-3",
          "url": "/assets/work/city-ooh.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Out-of-Home & Digital Adaptation",
          "poster": "/assets/work/city-ooh.webp"
        }
      ],
      "challenge": "Establish immediate market presence and distributor confidence within a crowded trading category.",
      "approach": "Created a sharp visual identity paired with high-contrast campaign visuals tailored for regional trade buyers.",
      "execution": "Master identity system, key campaign photography, outdoor formats, and distributor launch materials.",
      "outcome": "Unified brand launch architecture and regional trade collateral supporting distribution expansion.",
      "tags": [
        "Brand Strategy",
        "FMCG Rollout",
        "Key Visuals",
        "Campaign Direction",
        "OOH Display"
      ],
      "hasVideo": false
    },
    {
      "id": "biho-festive-campaign",
      "categoryId": "brand-campaigns",
      "categoryLabel": "Brand & Campaigns",
      "sector": "FMCG · Food & Confectionery",
      "projectType": "client",
      "index": "02",
      "total": "04",
      "title": "Biho Food Festive Campaign",
      "subtitle": "Multicultural festive campaign uniting gifting rituals, packaging display, and warm community storytelling.",
      "coverImage": "/assets/work/biho-festive-poster.webp",
      "posterUrl": "/assets/work/biho-festive-poster.webp",
      "thumbnails": [
        "/assets/work/biho-festive-poster.webp",
        "/assets/work/biho-gift-bag.webp",
        "/assets/work/biho-festive-door.webp"
      ],
      "gallery": [
        {
          "id": "biho-img-0",
          "url": "/assets/work/biho-festive-poster.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Festive Open House & Neighbourly Gifting",
          "poster": "/assets/work/biho-festive-poster.webp"
        },
        {
          "id": "biho-img-1",
          "url": "/assets/work/biho-gift-bag.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Signature Biho Gift Hamper Presentation",
          "poster": "/assets/work/biho-gift-bag.webp"
        },
        {
          "id": "biho-img-2",
          "url": "/assets/work/biho-festive-door.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Hospitality & Cultural Continuity",
          "poster": "/assets/work/biho-festive-door.webp"
        }
      ],
      "challenge": "Distinguish Biho festive confectionery during peak seasonal retail competition across Malaysia.",
      "approach": "Grounded the campaign in authentic Malaysian open-house hospitality, shared traditions, and thoughtful gifting.",
      "execution": "Visual campaign direction, festive hamper artwork, retail display pieces, and social adaptations.",
      "outcome": "Cohesive seasonal identity across retail merchandising, gifting packaging, and digital storytelling.",
      "tags": [
        "Festive Campaign",
        "FMCG Food",
        "Packaging Design",
        "Visual Storytelling"
      ],
      "hasVideo": false
    },
    {
      "id": "alzara-curry-powder",
      "categoryId": "brand-campaigns",
      "categoryLabel": "Brand & Campaigns",
      "sector": "FMCG · Spices & Culinary",
      "projectType": "client",
      "index": "03",
      "total": "04",
      "title": "Alzara Selera Terangkat",
      "subtitle": "Culinary commercial film and retail launch built around authentic aroma, live craft, and appetite appeal.",
      "coverImage": "/assets/work/alzara-curry-poster.webp",
      "posterUrl": "/assets/work/alzara-curry-poster.webp",
      "videoUrl": "/assets/work/alzara-curry-reel.mp4",
      "thumbnails": [
        "/assets/work/alzara-curry-poster.webp",
        "/assets/work/alzara-curry-chef.webp",
        "/assets/industry-fmcg.webp"
      ],
      "gallery": [
        {
          "id": "alzara-vid-0",
          "url": "/assets/work/alzara-curry-reel.mp4",
          "type": "video",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Alzara Selera Terangkat 9:16 Culinary Film",
          "poster": "/assets/work/alzara-curry-poster.webp"
        },
        {
          "id": "alzara-img-1",
          "url": "/assets/work/alzara-curry-poster.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Master Chef with Serbuk Kari Daging",
          "poster": "/assets/work/alzara-curry-poster.webp"
        },
        {
          "id": "alzara-img-2",
          "url": "/assets/work/alzara-curry-chef.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Chef Endorsement & Fresh Spices",
          "poster": "/assets/work/alzara-curry-chef.webp"
        }
      ],
      "challenge": "Build immediate shelf credibility and consumer appetite alongside long-established spice brands.",
      "approach": "Directed high-energy kitchen cinematography highlighting aromatic craft and real culinary preparation.",
      "execution": "Vertical commercial film production, colour grading, natural acoustic sound design, and retail visuals.",
      "outcome": "Complete launch reel, sound-designed commercial edits, and supermarket activation collateral.",
      "tags": [
        "Culinary Campaign",
        "9:16 Commercial Film",
        "FMCG Spices",
        "Chef Direction"
      ],
      "hasVideo": true
    },
    {
      "id": "mykaapie-filter-coffee",
      "categoryId": "brand-campaigns",
      "categoryLabel": "Brand & Campaigns",
      "sector": "FMCG · Specialty Beverages",
      "projectType": "client",
      "index": "04",
      "total": "04",
      "title": "My Kaapie Filter Coffee",
      "subtitle": "Sensory beverage launch celebrating South Indian filter coffee craft, brass dabara ritual, and modern presentation.",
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
          "caption": "My Kaapie Slow-Pour Sensory Film",
          "poster": "/assets/work/mykaapie-coffee-poster.webp"
        },
        {
          "id": "mykaapie-img-1",
          "url": "/assets/work/mykaapie-coffee-poster.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Brass Tumbler & Roasted Coffee Craft",
          "poster": "/assets/work/mykaapie-coffee-poster.webp"
        },
        {
          "id": "mykaapie-img-2",
          "url": "/assets/work/mykaapie-pour.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Rich Micro-Crema Pour Detail",
          "poster": "/assets/work/mykaapie-pour.webp"
        },
        {
          "id": "mykaapie-img-3",
          "url": "/assets/work/mykaapie-cup.webp",
          "type": "image",
          "aspectRatio": "9:16",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Authentic South Indian Coffee Launch Visual",
          "poster": "/assets/work/mykaapie-cup.webp"
        }
      ],
      "challenge": "Introduce traditional filter coffee craft to modern specialty drinkers without losing heritage authenticity.",
      "approach": "Paired tactile macro cinematography and slow-motion pour sequences with warm acoustic sound design.",
      "execution": "Vertical sensory film, title motion direction, custom audio mix, and retail launch assets.",
      "outcome": "Editorial launch film and visual toolkit supporting specialty cafe and retail introduction.",
      "tags": [
        "Beverage Launch",
        "9:16 Commercial Film",
        "Artisanal Coffee",
        "Sensory Direction"
      ],
      "hasVideo": true
    },
    {
      "id": "mallora-wellness-packaging",
      "categoryId": "websites-commerce",
      "categoryLabel": "Websites & Digital Commerce",
      "sector": "Wellness & Consumer Retail",
      "projectType": "client",
      "index": "01",
      "total": "01",
      "title": "Mallora Wellness — E-commerce Setup & Visual Launch",
      "subtitle": "Initial packaging design direction, e-commerce storefront setup and coordinated visual launch foundations for an emerging wellness brand.",
      "coverImage": "/assets/who-we-are/create.webp",
      "posterUrl": "/assets/who-we-are/create.webp",
      "thumbnails": [
        "/assets/who-we-are/create.webp",
        "/assets/industry-retail.webp"
      ],
      "gallery": [
        {
          "id": "mallora-img-0",
          "url": "/assets/who-we-are/create.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Initial brand direction and digital storefront planning stage",
          "poster": "/assets/who-we-are/create.webp"
        },
        {
          "id": "mallora-img-1",
          "url": "/assets/industry-retail.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Structured retail presentation and e-commerce launch layout",
          "poster": "/assets/industry-retail.webp"
        }
      ],
      "challenge": "Create a credible first-stage digital retail presence while establishing a coherent packaging direction for an emerging wellness offer.",
      "approach": "Connected the initial packaging language with a simple e-commerce structure and consistent visual assets for online discovery.",
      "execution": "Initial packaging design, e-commerce setup, product presentation, and coordinated launch-ready visual assets.",
      "outcome": "A unified launch foundation that allows Mallora Wellness to present products consistently across packaging and digital commerce.",
      "tags": [
        "Mallora Wellness",
        "Wellness Packaging",
        "Brand Identity",
        "E-commerce Setup",
        "Visual Launch"
      ],
      "hasVideo": false
    },
    {
      "id": "rasa-dunia-packaging",
      "categoryId": "packaging-experience",
      "categoryLabel": "Packaging & Product Experience",
      "sector": "FMCG · Specialty Pantry & Dried Foods",
      "projectType": "client",
      "index": "01",
      "total": "01",
      "title": "Rasa Dunia Premium Food Packaging",
      "subtitle": "Packaging concepts and product presentation for Uzbekistan premium nuts, dates and Grade A ikan bilis.",
      "coverImage": "/assets/industry-fmcg.webp",
      "posterUrl": "/assets/industry-fmcg.webp",
      "thumbnails": [
        "/assets/industry-fmcg.webp",
        "/assets/who-we-are/create.webp"
      ],
      "gallery": [
        {
          "id": "rasadunia-img-0",
          "url": "/assets/industry-fmcg.webp",
          "type": "image",
          "aspectRatio": "4:3",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Specialty jar and matte pouch packaging direction concept",
          "poster": "/assets/industry-fmcg.webp"
        },
        {
          "id": "rasadunia-img-1",
          "url": "/assets/who-we-are/create.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Product presentation and label hierarchy study",
          "poster": "/assets/who-we-are/create.webp"
        }
      ],
      "challenge": "Present diverse specialty pantry offerings—including Uzbekistan premium nuts, dates and Grade A ikan bilis—with a cohesive, gift-ready visual language.",
      "approach": "Developed clean packaging concepts and structured visual hierarchy highlighting product origin, grade clarity and shelf legibility without clutter.",
      "execution": "Concept pouch and jar visual direction, label hierarchy layouts and retail product presentation studies tailored to each ingredient line.",
      "outcome": "Unified packaging concept direction preparing Rasa Dunia for consistent brand presentation across consumer and gifting formats.",
      "tags": [
        "Rasa Dunia",
        "Food Packaging",
        "Product Presentation",
        "Visual Direction"
      ],
      "hasVideo": false
    },
    {
      "id": "kantha-inflow-corporate-presence",
      "categoryId": "company-assets",
      "categoryLabel": "Company Assets & Digital Presence",
      "sector": "Environmental Engineering · Sewerage & STP Services",
      "projectType": "client",
      "index": "01",
      "total": "02",
      "title": "Kantha Inflow Services — Corporate Profile & Digital Presence",
      "subtitle": "A structured company profile and Google Business presence that presents specialist services with greater clarity and corporate credibility.",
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
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "contain",
          "focalPoint": "center",
          "caption": "Corporate profile cover, vision and mission presentation",
          "poster": "/assets/work/kantha-corporate-profile-cover.webp"
        },
        {
          "id": "kantha-philosophy-trust",
          "url": "/assets/work/kantha-brand-philosophy-trust.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "contain",
          "focalPoint": "center",
          "caption": "Brand philosophy and industry trust presentation",
          "poster": "/assets/work/kantha-brand-philosophy-trust.webp"
        },
        {
          "id": "kantha-google-presence",
          "url": "/assets/work/kantha-google-business-presence.webp",
          "type": "image",
          "aspectRatio": "3:2",
          "fit": "contain",
          "focalPoint": "center",
          "caption": "Google Business presence presentation",
          "poster": "/assets/work/kantha-google-business-presence.webp"
        }
      ],
      "challenge": "Kantha Inflow Services required a clearer and more professional way to present its sewerage, grease-trap and STP maintenance capabilities to commercial and industrial decision-makers.",
      "approach": "SGS AI Marketing developed a coordinated company-profile and digital-presence system that communicates the company’s expertise, service philosophy and operational value across client presentations and online discovery.",
      "execution": "Company-profile structure and content direction; corporate editorial layout; service, capability and trust messaging; Google Business Profile presentation; and consistent physical and digital assets.",
      "outcome": "The completed assets give Kantha a more unified and credible presence for procurement discussions, customer presentations and local online discovery, making its specialist capabilities easier to understand.",
      "tags": [
        "Corporate Profile",
        "Content Structuring",
        "Corporate Design",
        "Google Business Presence",
        "Digital Brand Assets"
      ],
      "hasVideo": false
    },
    {
      "id": "kld-corporate-identity",
      "categoryId": "company-assets",
      "categoryLabel": "Company Assets & Digital Presence",
      "sector": "Construction & Sewerage Services",
      "projectType": "client",
      "index": "02",
      "total": "02",
      "title": "KLD Construction & Sewerage Company — Corporate Identity System",
      "subtitle": "A practical corporate toolkit covering the company profile, business cards and essential presentation assets.",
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
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "contain",
          "focalPoint": "center",
          "caption": "Corporate profile and identity system presentation",
          "poster": "/assets/work/kld-corporate-identity.webp"
        }
      ],
      "challenge": "Bring KLD’s construction and sewerage capabilities into a clearer, more consistent format for business introductions and client discussions.",
      "approach": "Structured the company story and key service information into a professional identity system suited to day-to-day commercial use.",
      "execution": "Company profile, business-card design and coordinated corporate assets for client-facing communication.",
      "outcome": "A consistent set of practical materials that helps KLD present its services with greater clarity and professionalism.",
      "tags": [
        "Company Profile",
        "Business Cards",
        "Corporate Identity",
        "Client Presentation Assets"
      ],
      "hasVideo": false
    },
    {
      "id": "work-completion-inspection-system",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Sewerage & Environmental Engineering",
      "projectType": "client",
      "statusLabel": "Deployed Custom System",
      "index": "01",
      "total": "04",
      "title": "Work Completion & Inspection System",
      "subtitle": "Custom web and field system for Berjaya Sewerage Services Sdn. Bhd. enabling technicians to submit completed work photos, job remarks, supervisor verification and digital inspection records.",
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
          "caption": "Field Operations & Sewerage Infrastructure Context",
          "poster": "/assets/industry-industrial.webp"
        },
        {
          "id": "bss-work-1",
          "url": "/assets/who-we-are/engineer.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Structured Supervisor Review & Completion Sign-Off Architecture",
          "poster": "/assets/who-we-are/engineer.webp"
        }
      ],
      "challenge": "Field teams and supervisors needed a consistent, verifiable digital workflow to document sewerage maintenance, capture completion photos on site and issue clear client records.",
      "approach": "SGS AI Marketing designed a structured job completion and inspection workflow under NIRAE AI focused on fast mobile photo capture, clear status traceability and human supervisor sign-off.",
      "execution": "Role-based technician submission portal, time-stamped job photo logs, structured inspection checklists, supervisor review queue and exportable work completion records.",
      "outcome": "Deployed custom field reporting system giving Berjaya Sewerage Services Sdn. Bhd. supervisors and operations staff a central, audit-ready record of completed work without paper chasing.",
      "tags": [
        "Deployed Custom System",
        "Field Reporting",
        "Photo Verification",
        "NIRAE AI",
        "Sewerage Operations"
      ],
      "hasVideo": false
    },
    {
      "id": "business-document-operations-system",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Custom Business System",
      "projectType": "capability",
      "statusLabel": "Custom-Built",
      "index": "02",
      "total": "04",
      "title": "Business Documents & Operations System",
      "subtitle": "Integrated quotations, job records, purchase orders, vendor tracking and approval workflows built to keep daily operations structured and traceable.",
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
          "caption": "Structured Quotation, PO & Approval Architecture",
          "poster": "/assets/who-we-are/engineer.webp"
        },
        {
          "id": "doc-ops-1",
          "url": "/assets/industry-sme.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Operational & Commercial Control for Growing Teams",
          "poster": "/assets/industry-sme.webp"
        }
      ],
      "challenge": "Growing service and trading businesses often juggle scattered spreadsheets, manual quotation templates and unlinked purchase approvals across teams.",
      "approach": "Built a modular document and operations architecture connecting commercial quotations, job references, purchasing requests and team sign-offs under one consistent interface.",
      "execution": "Standardised quotation and PO generation, linked job-number tracking, role-based approval routing and searchable document history tailored to Malaysian SME workflows.",
      "outcome": "Custom-built document operations system reducing manual re-keying and giving business owners clear control over commercial commitments.",
      "tags": [
        "Custom-Built",
        "Quotations & POs",
        "Operations Workflow",
        "Document Control",
        "NIRAE AI"
      ],
      "hasVideo": false
    },
    {
      "id": "budget-planning-tools",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Custom Small-Business Tools",
      "projectType": "capability",
      "statusLabel": "Custom-Built",
      "index": "03",
      "total": "04",
      "title": "Budget & Planning Tools",
      "subtitle": "Practical job costing, operating budget allocation and cashflow planning utilities tailored for small-business visibility.",
      "coverImage": "/assets/industry-sme.webp",
      "posterUrl": "/assets/industry-sme.webp",
      "thumbnails": [
        "/assets/industry-sme.webp",
        "/assets/who-we-are/connect.webp"
      ],
      "gallery": [
        {
          "id": "budget-tools-0",
          "url": "/assets/industry-sme.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Small-Business Cost Allocation & Cashflow Clarity",
          "poster": "/assets/industry-sme.webp"
        },
        {
          "id": "budget-tools-1",
          "url": "/assets/who-we-are/connect.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Executive & Owner Planning Reviews",
          "poster": "/assets/who-we-are/connect.webp"
        }
      ],
      "challenge": "Small-business founders frequently lack a straightforward, day-to-day view of project budgets, recurring overhead commitments and supplier cost variances.",
      "approach": "Developed focused budget planning tools prioritising simple cost entry, project-level allocation and clear variance visibility without heavy ERP overhead.",
      "execution": "Structured budget allocation sheets, category spend trackers, job margin summaries and clean exportable owner views designed for regular operational reviews.",
      "outcome": "Custom-built small-business planning tools helping owners track planned versus actual project spending with clarity.",
      "tags": [
        "Custom-Built",
        "Budget Planning",
        "Small Business Tools",
        "Cost Visibility",
        "NIRAE AI"
      ],
      "hasVideo": false
    },
    {
      "id": "smart-contact-capture-directory",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Custom Business System",
      "projectType": "capability",
      "statusLabel": "Custom-Built",
      "index": "04",
      "total": "04",
      "title": "Smart Contact Capture & WhatsApp Directory",
      "subtitle": "Structured business card and contact intake system that organises supplier, client and partner details with one-tap WhatsApp follow-up.",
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
          "caption": "Organised B2B Partner & Client Directory Intake",
          "poster": "/assets/who-we-are/connect.webp"
        },
        {
          "id": "contact-dir-1",
          "url": "/assets/who-we-are/engineer.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Validated Contact Fields & Direct WhatsApp Follow-Up",
          "poster": "/assets/who-we-are/engineer.webp"
        }
      ],
      "challenge": "Sales teams and business owners routinely collect physical business cards and ad-hoc enquiries that stay scattered across personal phones without consistent categorisation.",
      "approach": "Designed under NIRAE AI as a focused contact capture and directory system that validates company names, roles, categories and Malaysian or regional phone formats in one structured database.",
      "execution": "Structured contact intake views, duplicate prevention checks, searchable supplier and client categories, and direct WhatsApp follow-up links for everyday team use.",
      "outcome": "Custom-built contact directory workflow that keeps partner and prospect records organised, searchable and ready for timely team follow-up.",
      "tags": [
        "Custom-Built",
        "Contact Directory",
        "WhatsApp Workflow",
        "Operations Tools",
        "NIRAE AI"
      ],
      "hasVideo": false
    }
  ];

export const CONTACT_CONTENT: ContactContent = {
  "num": "06",
  "eyebrow": "CONTACT",
  "headline": "Tell us what needs to move forward.",
  "intro": "Whether you need a stronger brand, a better digital presence or a practical business system, tell us what you are trying to improve.",
  "details": [
    {
      "label": "Phone & WhatsApp · TK",
      "value": "+60 11-3944 0907",
      "subtext": "Founder · AI Business Solutions Consultant",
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
  "cardTitle": "Choose how we can help",
  "cardIntro": "Request a project consultation, complimentary audit or NIRAE Compliance early access, then share a short brief.",
  "successMessage": "Your enquiry has been received. Our team will review your brief and follow up via email or WhatsApp.",
  "footerTagline": "We build the brand customers see—and the systems their teams use.",
  "footerPrivacy": "Information shared here is used strictly to respond to your enquiry.",
  "brandAudit": {
    "eyebrow": "COMPLIMENTARY REVIEW",
    "headline": "Start with a clearer view.",
    "description": "Request a complimentary two-page Brand & Digital Presence Audit. We will review how your business currently appears, identify priority gaps and outline practical next steps.",
    "deliverables": [],
    "ctaLabel": "Request My Complimentary Audit",
    "qualificationNote": "Available to selected Malaysian SMEs and growing brands. No obligation."
  }
};
