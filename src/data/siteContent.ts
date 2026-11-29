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
  backgroundFit?: MediaFitMode;
  backgroundFocalPoint?: MediaFocalPoint;
  animationSpeed?: 'subtle' | 'standard' | 'dynamic';
  responsiveMedia?: ResponsiveMediaOverrides;
  responsiveLayout?: ResponsiveSectionOverrides;
}

export interface WhoWeAreContent {
  num: string;
  eyebrow: string;
  headlineMain: string;
  headlineAccent: string;
  description: string;
  baseline: string;
  cards: WhoWeAreCard[];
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
  "title": "SGS AI Marketing Malaysia | SGS AI Group",
  "description": "SGS AI Marketing delivers brand strategy, AI video production, digital marketing and intelligent business solutions across Malaysia and Singapore.",
  "ogImage": "https://sgsaigroup.com/assets/og-share.jpg",
  "legalName": "",
  "googleSiteVerification": "",
  "bingSiteVerification": ""
};

export const SOCIAL_PROFILES: SocialProfiles = {
  "tiktok": "",
  "facebook": "",
  "instagram": "",
  "linkedin": "",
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
  "philosophy": "Human Thinking. Intelligent Execution.",
  "positioning": "Creative Intelligence × AI Engineering",
  "logoWhite": "/assets/sgs-logo-white.png",
  "logoDark": "/assets/sgs-logo.png",
  "heroImage": "/assets/nira-official.webp",
  "earthImage": "/assets/nira-connected-earth.webp",
  "email": "sgsaimarketing@gmail.com",
  "phoneTK": "+60 11-3944 0907",
  "phoneAppointments": "+60 17-270 8575",
  "regions": "Malaysia · Singapore",
  "copyright": "© 2026 SGS AI Group. All rights reserved."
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
  "eyebrow": "HUMAN THINKING. INTELLIGENT EXECUTION.",
  "headlineLines": [
    "WE BUILD WHAT",
    "MOVES BUSINESS",
    "FORWARD."
  ],
  "supportParagraph": "Combining human creativity, brand strategy and AI engineering to build stronger brands and smarter businesses—delivered across Malaysia and Singapore through SGS AI Marketing.",
  "primaryCta": {
    "label": "Explore Our Work",
    "href": "#our-work"
  },
  "secondaryCta": {
    "label": "Watch Showreel",
    "href": "#showreel"
  },
  "niraBadge": {
    "title": "NIRA",
    "subtitle": "PEOPLE. IDEAS. A SMARTER TOMORROW."
  },
  "backgroundVideo": "/assets/nira-loop.mp4",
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
  "eyebrow": "WHO WE ARE & OUR PROCESS",
  "headlineMain": "Creative by instinct.",
  "headlineAccent": "Intelligent by design.",
  "description": "SGS AI Group is a creative intelligence and AI engineering company. Through SGS AI Marketing, our Malaysia and Singapore operating brand, we deliver strategy-led, human-led, AI-powered solutions uniting brand strategy, commercial production, digital marketing, and business automation.",
  "baseline": "— 01 CREATE. 02 CONNECT. 03 ENGINEER.",
  "cards": [
    {
      "title": "CREATE",
      "subtitle": "Brand strategy, packaging architecture, product photography, and cinematic AI commercial video crafted to establish clear category authority.",
      "image": "/assets/who-we-are/create.jpg",
      "imageAlt": "Creative director evaluating holographic brand strategy and visual production systems at SGS AI Marketing"
    },
    {
      "title": "CONNECT",
      "subtitle": "Targeted digital marketing, social media campaigns, and search-ready web platforms designed to convert regional demand into qualified B2B enquiries.",
      "image": "/assets/who-we-are/connect.jpg",
      "imageAlt": "Business leaders connecting regional market strategy across Malaysia and Singapore skylines"
    },
    {
      "title": "ENGINEER",
      "subtitle": "Custom AI business applications and automated operational workflows built to eliminate manual bottlenecks and accelerate leadership decisions.",
      "image": "/assets/who-we-are/engineer.jpg",
      "imageAlt": "Custom AI business application and workflow engineering architecture by SGS AI Group"
    }
  ]
};

export const INDUSTRIES_CONTENT: IndustriesContent = {
  "num": "03",
  "eyebrow": "INDUSTRIES WE SERVE",
  "headlineMain": "Different industries.",
  "headlineAccent": "A smarter tomorrow.",
  "description": "Every sector faces distinct commercial and operational demands. We unite regional brand experience across Malaysia and Singapore with practical creative production and AI systems.",
  "items": [
    {
      "id": "fmcg",
      "num": "01",
      "title": "FMCG & Consumer Brands",
      "description": "Stand out on crowded Malaysia and Singapore retail shelves with strategic packaging, festive campaigns, and commercial AI video.",
      "image": "/assets/industry-fmcg.jpg",
      "imageAlt": "FMCG consumer packaged goods and artisanal food bottles showcased on retail shelves"
    },
    {
      "id": "industrial",
      "num": "02",
      "title": "Industrial & Engineering",
      "description": "Translate complex engineering, infrastructure, and ESG capabilities into credible corporate platforms and structured stakeholder communications.",
      "image": "/assets/industry-industrial.jpg",
      "imageAlt": "Industrial and essential services facility illuminated at dusk"
    },
    {
      "id": "retail",
      "num": "03",
      "title": "Retail & Consumer Experience",
      "description": "Connect experiential POS merchandising, commercial product photography, and digital campaigns to strengthen shopper engagement.",
      "image": "/assets/industry-retail.jpg",
      "imageAlt": "Modern luxury retail store and merchandising lighting experience"
    },
    {
      "id": "sme",
      "num": "04",
      "title": "Corporate & Professional Services",
      "description": "Strengthen enterprise trust across Malaysia and Singapore through clear brand positioning, corporate video production, and automated enquiry workflows.",
      "image": "/assets/industry-sme.jpg",
      "imageAlt": "Corporate and professional services executives reviewing digital growth strategy"
    },
    {
      "id": "distribution",
      "num": "05",
      "title": "Trading & Distribution",
      "description": "Align warehouse operations, trade dealers, and regional sales teams with commercial rollout campaigns and streamlined B2B communication tools.",
      "image": "/assets/industry-logistics.jpg",
      "imageAlt": "Commercial trading fleet and distribution operations terminal"
    }
  ]
};

export const EXPERTISE_CONTENT: ExpertiseContent = {
  "num": "04",
  "eyebrow": "OUR EXPERTISE",
  "headlineLines": [
    "Good ideas",
    "need great",
    "execution."
  ],
  "capabilities": [
    {
      "num": "01",
      "title": "Brand Strategy & Creative",
      "description": "Brand positioning, visual identity systems, and packaging design engineered for stronger shelf authority and buyer recall across Malaysia and Singapore.",
      "iconName": "lightbulb"
    },
    {
      "num": "02",
      "title": "Digital Marketing",
      "description": "Organic SEO, social media marketing, and structured B2B acquisition funnels built to generate qualified business enquiries rather than vanity impressions.",
      "iconName": "chart"
    },
    {
      "num": "03",
      "title": "Content & Media Production",
      "description": "Cinematic AI video production, commercial reels, and studio product photography tailored for social channels, retail launches, and brand storytelling.",
      "iconName": "video"
    },
    {
      "num": "04",
      "title": "AI Applications & Engineering",
      "description": "Custom AI business applications, internal copilots, and executive intelligence dashboards tailored around your workflows across Malaysia and Singapore.",
      "iconName": "cpu"
    },
    {
      "num": "05",
      "title": "Business Process Automation",
      "description": "Practical business automation connecting enquiries, CRM updates, reporting, and dealer communications to reduce manual administrative drag.",
      "iconName": "settings"
    },
    {
      "num": "06",
      "title": "Websites & Digital Experiences",
      "description": "Fast, mobile-first corporate websites and interactive product showcases structured for search visibility and direct consultation conversions.",
      "iconName": "monitor"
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
    "id": "corporate-solutions",
    "label": "Corporate & Industrial Solutions"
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
    "index": "01",
    "total": "04",
    "title": "Nelson Trading Launch",
    "subtitle": "A strategic campaign, cinema-grade content production, and digital rollout to build a stronger brand presence and drive regional sales impact.",
    "coverImage": "/assets/work/nelson-diamond.png",
    "posterUrl": "/assets/work/nelson-diamond.png",
    "videoUrl": "/assets/nira-loop.mp4",
    "thumbnails": [
      "/assets/work/nelson-diamond.png",
      "/assets/work/nelson-trading.png",
      "/assets/work/city-ooh.jpg",
      "/assets/industry-retail.jpg"
    ],
    "gallery": [
      {
        "id": "nelson-video-0",
        "url": "/assets/nira-loop.mp4",
        "type": "video",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Nelson Trading Launch 9:16 Video Reel",
        "poster": "/assets/work/nelson-diamond.png"
      },
      {
        "id": "nelson-img-1",
        "url": "/assets/work/nelson-diamond.png",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Gemological Precision & Diamond Inspection",
        "poster": "/assets/work/nelson-diamond.png"
      },
      {
        "id": "nelson-img-2",
        "url": "/assets/work/nelson-trading.png",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Brand Identity & Celestial Horizon",
        "poster": "/assets/work/nelson-trading.png"
      }
    ],
    "challenge": "Establish immediate market presence, distributor trust, and brand differentiation in a highly competitive commodities landscape.",
    "approach": "Engineered a high-impact visual identity, digital-first campaign assets, and cinema-grade vertical video to drive regional awareness.",
    "execution": "Master brand identity, 9:16 vertical video reel, digital and retail rollout assets, and executive storytelling.",
    "outcome": "Successful regional market rollout, enhanced consumer recall, and robust retail distribution traction.",
    "tags": [
      "Brand Strategy",
      "FMCG Rollout",
      "9:16 Video Reel",
      "Digital Campaign",
      "OOH Display"
    ],
    "hasVideo": true
  },
  {
    "id": "biho-festive-campaign",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Food & Confectionery",
    "index": "02",
    "total": "04",
    "title": "Biho Food Festive Campaign",
    "subtitle": "Multicultural festive campaign uniting celebratory gift-giving rituals, packaging merchandising, and heartfelt community connection across Malaysia.",
    "coverImage": "/assets/work/biho-festive-poster.webp",
    "posterUrl": "/assets/work/biho-festive-poster.webp",
    "thumbnails": [
      "/assets/work/biho-festive-poster.webp",
      "/assets/work/biho-gift-bag.webp",
      "/assets/work/biho-festive-door.png"
    ],
    "gallery": [
      {
        "id": "biho-img-0",
        "url": "/assets/work/biho-festive-poster.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Biho Festive Open House & Neighbourly Gifting",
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
        "url": "/assets/work/biho-festive-door.png",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Traditional Welcome & Cultural Unity",
        "poster": "/assets/work/biho-festive-door.png"
      }
    ],
    "challenge": "Differentiating Biho festive confectionery in a competitive holiday retail season while forging deep cross-cultural emotional affinity.",
    "approach": "Crafted an authentic Malaysian festive open-house narrative celebrating shared cultural harmony, family traditions, and warm hospitality.",
    "execution": "Commercial visual direction, branded gift packaging, festive POS displays, and digital campaign creative across social channels.",
    "outcome": "Delivered multicultural festive key visuals, gift hamper packaging artwork, and coordinated retail and social campaign assets across Malaysia.",
    "tags": [
      "Festive Campaign",
      "FMCG Food",
      "Packaging Design",
      "Community Storytelling"
    ],
    "hasVideo": false
  },
  {
    "id": "alzara-curry-powder",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Spices & Culinary",
    "index": "03",
    "total": "04",
    "title": "Alzara Selera Terangkat",
    "subtitle": "Dynamic commercial campaign featuring master chef culinary demonstration, aromatic spice sensory visuals, and omnichannel retail launch.",
    "coverImage": "/assets/work/alzara-curry-poster.webp",
    "posterUrl": "/assets/work/alzara-curry-poster.webp",
    "videoUrl": "/assets/work/alzara-curry-reel.mp4",
    "thumbnails": [
      "/assets/work/alzara-curry-poster.webp",
      "/assets/work/alzara-curry-chef.webp",
      "/assets/industry-fmcg.jpg",
      "/assets/work/city-ooh.jpg"
    ],
    "gallery": [
      {
        "id": "alzara-vid-0",
        "url": "/assets/work/alzara-curry-reel.mp4",
        "type": "video",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Alzara Selera Terangkat 9:16 Culinary Reel",
        "poster": "/assets/work/alzara-curry-poster.webp"
      },
      {
        "id": "alzara-img-1",
        "url": "/assets/work/alzara-curry-poster.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Master Chef with Serbuk Kari Daging & Simmering Dish",
        "poster": "/assets/work/alzara-curry-poster.webp"
      },
      {
        "id": "alzara-img-2",
        "url": "/assets/work/alzara-curry-chef.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Culinary Master Endorsement & Fresh Spices",
        "poster": "/assets/work/alzara-curry-chef.webp"
      }
    ],
    "challenge": "Establishing immediate credibility and consumer appetite against well-entrenched legacy curry powder brands in Malaysia.",
    "approach": "Leveraged high-energy kitchen cinematography with live sizzling wok action, highlighting authentic aromatic flavor (\"Selera Terangkat\").",
    "execution": "Full 9:16 vertical commercial video production, color grading, sound design with authentic wok acoustic sizzle, and digital retail assets.",
    "outcome": "Delivered a complete 9:16 culinary video reel, sound-designed commercial edits, and retail launch assets supporting West Malaysia supermarket distribution.",
    "tags": [
      "Culinary Campaign",
      "9:16 Video Reel",
      "FMCG Spices",
      "Chef Commercial"
    ],
    "hasVideo": true
  },
  {
    "id": "mykaapie-filter-coffee",
    "categoryId": "brand-campaigns",
    "categoryLabel": "Brand & Campaigns",
    "sector": "FMCG · Specialty Beverages",
    "index": "04",
    "total": "04",
    "title": "My Kaapie Filter Coffee",
    "subtitle": "Sensorial beverage brand launch celebrating authentic South Indian filter coffee brewing, traditional brass dabara rituals, and modern packaging.",
    "coverImage": "/assets/work/mykaapie-coffee-poster.webp",
    "posterUrl": "/assets/work/mykaapie-coffee-poster.webp",
    "videoUrl": "/assets/work/mykaapie-coffee-reel.mp4",
    "thumbnails": [
      "/assets/work/mykaapie-coffee-poster.webp",
      "/assets/work/mykaapie-pour.webp",
      "/assets/work/mykaapie-cup.png",
      "/assets/industry-retail.jpg"
    ],
    "gallery": [
      {
        "id": "mykaapie-vid-0",
        "url": "/assets/work/mykaapie-coffee-reel.mp4",
        "type": "video",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "My Kaapie Slow-Pour Sensory 9:16 Reel",
        "poster": "/assets/work/mykaapie-coffee-poster.webp"
      },
      {
        "id": "mykaapie-img-1",
        "url": "/assets/work/mykaapie-coffee-poster.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Steaming Brass Tumbler & Roasted Coffee Beans",
        "poster": "/assets/work/mykaapie-coffee-poster.webp"
      },
      {
        "id": "mykaapie-img-2",
        "url": "/assets/work/mykaapie-pour.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Rich Frothy Micro-Crema Stream",
        "poster": "/assets/work/mykaapie-pour.webp"
      },
      {
        "id": "mykaapie-img-3",
        "url": "/assets/work/mykaapie-cup.png",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Introducing My Kaapie Authentic South Indian Coffee",
        "poster": "/assets/work/mykaapie-cup.png"
      }
    ],
    "challenge": "Introducing traditional South Indian filter coffee to contemporary specialty coffee drinkers while preserving generational ritual authenticity.",
    "approach": "Combined macro cinematography and slow-motion liquid dynamics with warm acoustic sound design capturing the soothing coffee brewing ritual.",
    "execution": "Cinema-grade 9:16 vertical video reel, typography animation, acoustic foley sound mixing, and high-contrast digital marketing kits.",
    "outcome": "Delivered a cinema-grade 9:16 sensory video reel, motion typography, and digital launch assets for specialty coffee retail and cafe channels.",
    "tags": [
      "Beverage Launch",
      "9:16 Video Reel",
      "Artisanal Coffee",
      "Sensory Cinematography"
    ],
    "hasVideo": true
  },
  {
    "id": "artisanal-fmcg-packaging",
    "categoryId": "packaging-experience",
    "categoryLabel": "Packaging & Product Experience",
    "sector": "FMCG & Retail",
    "index": "01",
    "total": "04",
    "title": "Artisanal Reserve Packaging Architecture",
    "subtitle": "Structural box engineering, custom embossed labeling, and tactile sustainable materials for luxury consumer goods.",
    "coverImage": "/assets/industry-fmcg.jpg",
    "thumbnails": [
      "/assets/industry-fmcg.jpg",
      "/assets/work/luxury-fragrance.jpg",
      "/assets/work/beauty-range.jpg",
      "/assets/industry-retail.jpg",
      "/assets/work/city-ooh.jpg"
    ],
    "challenge": "Re-engineering legacy product packaging into a sustainable premium format that justifies luxury price positioning.",
    "approach": "Designed unboxing touchpoints utilizing post-consumer recycled paperboard, gold foil stampings, and airtight cork seals.",
    "execution": "Structural packaging prototypes, dieline engineering, print vendor press checks, and barcode compliance testing.",
    "outcome": "Delivered production-ready dielines, foil-stamped packaging specifications, and print press-check documentation prepared for specialty retail.",
    "tags": [
      "Packaging Design",
      "Structural Engineering",
      "Print Production",
      "FMCG"
    ],
    "hasVideo": false
  },
  {
    "id": "luxury-retail-merchandising",
    "categoryId": "packaging-experience",
    "categoryLabel": "Packaging & Product Experience",
    "sector": "Retail & Commerce",
    "index": "02",
    "total": "04",
    "title": "Flagship Merchandising & POS Displays",
    "subtitle": "Modular experiential floor displays and lighted acrylic vitrines engineered for prime department store environments.",
    "coverImage": "/assets/industry-retail.jpg",
    "thumbnails": [
      "/assets/industry-retail.jpg",
      "/assets/work/beauty-range.jpg",
      "/assets/work/luxury-fragrance.jpg",
      "/assets/who-we-are/create.jpg",
      "/assets/work/city-ooh.jpg"
    ],
    "challenge": "Creating high-touch interactive display fixtures that entice tactile customer sampling without staff intervention.",
    "approach": "Engineered illuminated magnetic product pedestals with embedded NFC chips that trigger interactive tablet specs.",
    "execution": "CAD fabrication drawings, prototype material stress tests, nationwide rollout logistics, and installation guides.",
    "outcome": "Delivered CAD display specifications, NFC-enabled showcase concepts, and nationwide installation documentation for retail rollout.",
    "tags": [
      "Retail Displays",
      "POS Merchandising",
      "Spatial Design",
      "Customer Experience"
    ],
    "hasVideo": false
  },
  {
    "id": "mallora-wellness-packaging",
    "categoryId": "packaging-experience",
    "categoryLabel": "Packaging & Product Experience",
    "sector": "Wellness & Botanical Care",
    "index": "03",
    "total": "04",
    "title": "Mallora Wellness Packaging System",
    "subtitle": "Holistic botanical wellness packaging architecture blending tactile matte cartons, apothecary bottle hierarchy, and refined retail presence.",
    "coverImage": "/assets/work/beauty-range.jpg",
    "posterUrl": "/assets/work/beauty-range.jpg",
    "thumbnails": [
      "/assets/work/beauty-range.jpg",
      "/assets/work/luxury-fragrance.jpg",
      "/assets/industry-fmcg.jpg",
      "/assets/industry-retail.jpg"
    ],
    "gallery": [
      {
        "id": "mallora-img-0",
        "url": "/assets/work/beauty-range.jpg",
        "type": "image",
        "aspectRatio": "16:9",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Mallora Wellness Botanical Bottle & Skincare Packaging Lineup",
        "poster": "/assets/work/beauty-range.jpg"
      },
      {
        "id": "mallora-img-1",
        "url": "/assets/work/luxury-fragrance.jpg",
        "type": "image",
        "aspectRatio": "16:9",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Mallora Wellness Signature Essence Vessel & Gold Foil Detailing",
        "poster": "/assets/work/luxury-fragrance.jpg"
      }
    ],
    "challenge": "Elevating Mallora Wellness from an emerging botanical wellness label into a cohesive, shelf-commanding retail range across pharmacies and lifestyle boutiques.",
    "approach": "Unified bottle silhouettes, serene botanical color coding, embossed carton finishes, and clear ingredient typography tailored for health-conscious buyers.",
    "execution": "Complete SKU packaging architecture, label compliance hierarchy, metallic accent specifications, and commercial product photography direction.",
    "outcome": "Delivered unified bottle hierarchy, embossed carton specifications, and commercial product photography assets prepared for retail and pharmacy placement.",
    "tags": [
      "Mallora Wellness",
      "Wellness Packaging",
      "Brand Identity",
      "Retail Shelf Presence"
    ],
    "hasVideo": false
  },
  {
    "id": "rasa-dunia-packaging",
    "categoryId": "packaging-experience",
    "categoryLabel": "Packaging & Product Experience",
    "sector": "FMCG · Culinary & Artisanal Food",
    "index": "04",
    "total": "04",
    "title": "Rasa Dunia Signature Packaging",
    "subtitle": "Heritage-inspired artisanal food and culinary pouch packaging engineered for modern supermarket velocity and gift-ready presentation.",
    "coverImage": "/assets/industry-fmcg.jpg",
    "posterUrl": "/assets/industry-fmcg.jpg",
    "thumbnails": [
      "/assets/industry-fmcg.jpg",
      "/assets/work/biho-gift-bag.webp",
      "/assets/work/alzara-curry-poster.webp",
      "/assets/industry-retail.jpg"
    ],
    "gallery": [
      {
        "id": "rasadunia-img-0",
        "url": "/assets/industry-fmcg.jpg",
        "type": "image",
        "aspectRatio": "4:3",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Rasa Dunia Artisanal Pouch, Jar & Gift Box Range",
        "poster": "/assets/industry-fmcg.jpg"
      },
      {
        "id": "rasadunia-img-1",
        "url": "/assets/work/biho-gift-bag.webp",
        "type": "image",
        "aspectRatio": "9:16",
        "fit": "cover",
        "focalPoint": "center",
        "caption": "Festive Gift & Retail Counter Presentation",
        "poster": "/assets/work/biho-gift-bag.webp"
      }
    ],
    "challenge": "Standardising multiple regional culinary SKUs under the Rasa Dunia name with airtight barrier pouches and stronger visual distinction in crowded grocery aisles.",
    "approach": "Created a warm heritage-modern packaging grid combining tactile matte pouches, glass jar labels, and colour-coded flavour seals for instant SKU recognition.",
    "execution": "Stand-up pouch and jar dielines, nutrition & halal-ready label layouts, print production press checks, and retail display guidelines.",
    "outcome": "Delivered standardized stand-up pouch dielines, label systems, and retail display guidelines across the Rasa Dunia culinary SKU range.",
    "tags": [
      "Rasa Dunia",
      "Food Packaging",
      "FMCG Retail",
      "Structural Pouches"
    ],
    "hasVideo": false
  },
  {
    "id": "infrastructure-digital-portal",
    "categoryId": "corporate-solutions",
    "categoryLabel": "Corporate & Industrial Solutions",
    "sector": "Industrial & Engineering",
    "index": "01",
    "total": "02",
    "title": "Essential Services Digital Hub & Stakeholder Platform",
    "subtitle": "Unified enterprise portal communicating environmental governance, real-time facility telemetry, and investor reporting.",
    "coverImage": "/assets/industry-industrial.jpg",
    "thumbnails": [
      "/assets/industry-industrial.jpg",
      "/assets/who-we-are/engineer.jpg",
      "/assets/industry-logistics.jpg",
      "/assets/who-we-are/connect.jpg",
      "/assets/nira-connected-earth.webp"
    ],
    "challenge": "Modernizing corporate and utility communication to satisfy structured ESG reporting requirements and stakeholder transparency expectations.",
    "approach": "Engineered an intuitive corporate storytelling experience paired with live operational views and accessible compliance documentation.",
    "execution": "Enterprise React architecture, WCAG AA accessibility audits, structured stakeholder document vaults, and press distribution tools.",
    "outcome": "Delivered an accessible corporate stakeholder portal unifying ESG documentation, investor updates, and digital press communications.",
    "tags": [
      "Corporate Platforms",
      "ESG Reporting",
      "Enterprise Web",
      "Industrial Tech"
    ],
    "hasVideo": false
  },
  {
    "id": "supply-chain-network-suite",
    "categoryId": "corporate-solutions",
    "categoryLabel": "Corporate & Industrial Solutions",
    "sector": "Trading & Distribution",
    "index": "02",
    "total": "02",
    "title": "Fleet & Distributor Communications Network",
    "subtitle": "Integrated trade communications and digital dispatch tools connecting warehouse logistics hubs with regional retail partners.",
    "coverImage": "/assets/industry-logistics.jpg",
    "thumbnails": [
      "/assets/industry-logistics.jpg",
      "/assets/industry-industrial.jpg",
      "/assets/who-we-are/engineer.jpg",
      "/assets/who-we-are/connect.jpg",
      "/assets/industry-sme.jpg"
    ],
    "challenge": "Bridging fragmented communication gaps between warehouse logistics operators and independent trade retail dealers.",
    "approach": "Built a low-latency web application streamlining order acknowledgments, delivery window tracking, and inventory visibility.",
    "execution": "Mobile-optimized driver web consoles, automated SMS/WhatsApp dispatch triggers, and executive logistics dashboards.",
    "outcome": "Delivered mobile-ready dealer communication workflows, structured dispatch triggers, and a unified trade order status interface.",
    "tags": [
      "Supply Chain",
      "Logistics UX",
      "Operational Systems",
      "B2B Communication"
    ],
    "hasVideo": false
  },
  {
    "id": "enterprise-workflow-automation",
    "categoryId": "ai-systems",
    "categoryLabel": "AI Systems & Business Automation",
    "sector": "Enterprise AI",
    "index": "01",
    "total": "02",
    "title": "Automated Multi-Channel Content & Reporting Engine",
    "subtitle": "Custom machine intelligence pipeline turning raw business data into branded executive presentations and campaign assets.",
    "coverImage": "/assets/who-we-are/engineer.jpg",
    "thumbnails": [
      "/assets/who-we-are/engineer.jpg",
      "/assets/nira-connected-earth.webp",
      "/assets/industry-sme.jpg",
      "/assets/work/cinema-camera.jpg",
      "/assets/who-we-are/create.jpg"
    ],
    "challenge": "Marketing teams faced repetitive manual effort consolidating regional sales reports and producing localized social graphics.",
    "approach": "Architected a proprietary node-based generative pipeline automating report summarization and localized graphic generation.",
    "execution": "Internal REST API connectors, automated template styling engines, LLM-based commercial copy generation, and PDF export workers.",
    "outcome": "Delivered an automated reporting and creative production workflow aligning raw inputs with brand-compliant presentation outputs.",
    "tags": [
      "AI Automation",
      "Workflow Orchestration",
      "Generative Tooling",
      "Internal Systems"
    ],
    "hasVideo": true,
    "videoUrl": "/assets/nira-loop.mp4",
    "posterUrl": "/assets/who-we-are/engineer.jpg"
  },
  {
    "id": "connected-intelligence-dashboard",
    "categoryId": "ai-systems",
    "categoryLabel": "AI Systems & Business Automation",
    "sector": "Regional Intelligence",
    "index": "02",
    "total": "02",
    "title": "Southeast Asia Cross-Border Intelligence Matrix",
    "subtitle": "Real-time data visualization connecting market signals, competitor sentiment, and campaign performance across ASEAN hubs.",
    "coverImage": "/assets/nira-connected-earth.webp",
    "thumbnails": [
      "/assets/nira-connected-earth.webp",
      "/assets/who-we-are/engineer.jpg",
      "/assets/who-we-are/connect.jpg",
      "/assets/nira-official.webp",
      "/assets/industry-industrial.jpg"
    ],
    "challenge": "Executive leadership required a unified cockpit to monitor regional digital campaign activity across currency boundaries.",
    "approach": "Developed an animated geographic mapping interface with automated anomaly alerts and multi-tier role permissions.",
    "execution": "WebGL particle trajectory maps, real-time cloud synchronization, multi-currency normalization, and audit trails.",
    "outcome": "Delivered a unified ASEAN visibility dashboard consolidating regional campaign tracking and currency-normalized reporting across Malaysia and Singapore.",
    "tags": [
      "Data Visualization",
      "Executive Cockpit",
      "Enterprise AI",
      "ASEAN Tech"
    ],
    "hasVideo": true,
    "videoUrl": "/assets/nira-loop.mp4",
    "posterUrl": "/assets/nira-connected-earth.webp"
  }
];

export const CONTACT_CONTENT: ContactContent = {
  "num": "06",
  "eyebrow": "CONTACT & CONSULTATION",
  "headline": "Let's build what's next.",
  "intro": "Looking to elevate your brand through SGS AI Marketing or deploy custom AI systems under SGS AI Group? Connect via WhatsApp, email, or our consultation form across Malaysia and Singapore.",
  "details": [
    {
      "label": "Phone & WhatsApp · TK",
      "value": "+60 11-3944 0907",
      "subtext": "AI Business Solutions Consultant · Executive Director",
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
      "value": "sgsaimarketing@gmail.com",
      "href": "mailto:sgsaimarketing@gmail.com",
      "type": "mailto"
    },
    {
      "label": "Regional coverage",
      "value": "Malaysia · Singapore",
      "type": "text"
    }
  ],
  "cardTitle": "Request a consultation",
  "cardIntro": "Start a direct WhatsApp or email enquiry with TK right away, or prepare a structured project brief below.",
  "successMessage": "Your structured project brief is ready. Choose WhatsApp or Email below to send it directly to our leadership team—typical response within 2–4 business hours.",
  "footerTagline": "SGS AI Group is the umbrella brand of SGS AI Marketing—combining human creativity, brand strategy, AI video production, digital marketing, and business automation across Malaysia and Singapore.",
  "footerPrivacy": "Details you share by email, WhatsApp, or phone are used only to respond to your enquiry."
};
