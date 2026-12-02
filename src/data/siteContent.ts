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
  "eyebrow": "THE NEW WAY OF SEEING BUSINESS",
  "headlineLines": [
    "WE BUILD WHAT",
    "MOVES BUSINESS",
    "FORWARD."
  ],
  "supportParagraph": "Strategy-led. Human-led. AI-powered. We unite creative intelligence, commercial storytelling, and bespoke AI engineering for ambitious organisations across Malaysia and Singapore.",
  "primaryCta": {
    "label": "Discuss Your Project",
    "href": "#contact"
  },
  "secondaryCta": {
    "label": "Explore Our Work",
    "href": "#our-work"
  },
  "niraBadge": {
    "title": "NIRA",
    "subtitle": "PEOPLE. IDEAS. A SMARTER TOMORROW."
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
  "headlineMain": "Creative by instinct.",
  "headlineAccent": "Intelligent by design.",
  "description": "SGS AI Group pairs human creative direction with practical AI engineering. Together with SGS AI Marketing, our brand strategy and commercial media practice, we turn clarity of thought into lasting advantage.",
  "baseline": "CREATE · CONNECT · ENGINEER",
  "cards": [
    {
      "title": "CREATE",
      "subtitle": "Brand architecture, visual systems, and commercial direction crafted to command lasting market distinction.",
      "image": "/assets/who-we-are/create.webp",
      "imageAlt": "Creative director evaluating visual brand systems and production direction at SGS AI Group"
    },
    {
      "title": "CONNECT",
      "subtitle": "Digital platforms and regional narratives shaped to turn market attention into enduring commercial trust.",
      "image": "/assets/who-we-are/connect.webp",
      "imageAlt": "Business leaders connecting regional strategy across Malaysia and Singapore"
    },
    {
      "title": "ENGINEER",
      "subtitle": "Bespoke AI systems and intelligent workflows built to remove operational friction and sharpen leadership decisions.",
      "image": "/assets/who-we-are/engineer.webp",
      "imageAlt": "Custom AI systems and workflow engineering architecture by SGS AI Group"
    }
  ],
  "pathways": [
    {
      "id": "Start & Build",
      "title": "START & BUILD",
      "audience": "Founders · Emerging Ventures · Specialist Brands",
      "summary": "Foundational identity, visual systems, and a focused digital presence built to establish immediate credibility."
    },
    {
      "id": "Grow & Scale",
      "title": "GROW & SCALE",
      "audience": "Established SMEs · Regional B2B & Consumer Brands",
      "summary": "Coordinated brand campaigns, packaging architecture, and digital platforms structured for sustained regional expansion."
    },
    {
      "id": "Transform & Lead",
      "title": "TRANSFORM & LEAD",
      "audience": "Enterprises · Manufacturers · Industry Leaders",
      "summary": "Custom AI systems, operational automation, and decision interfaces built for complex regional operations."
    }
  ]
};

export const INDUSTRIES_CONTENT: IndustriesContent = {
  "num": "03",
  "eyebrow": "INDUSTRIES",
  "headlineMain": "Different industries.",
  "headlineAccent": "A smarter tomorrow.",
  "description": "Every sector carries distinct commercial pressures. We apply strategic brand thinking and purposeful engineering across five core industries.",
  "items": [
    {
      "id": "fmcg",
      "num": "01",
      "title": "FMCG & Consumer Brands",
      "description": "Distinctive packaging architecture, seasonal campaigns, and commercial storytelling built for shelf authority.",
      "image": "/assets/industry-fmcg.webp",
      "imageAlt": "FMCG consumer packaged goods and artisanal food bottles showcased on retail shelves"
    },
    {
      "id": "industrial",
      "num": "02",
      "title": "Industrial & Engineering",
      "description": "Translating technical depth and governance standards into clear corporate platforms and stakeholder clarity.",
      "image": "/assets/industry-industrial.webp",
      "imageAlt": "Industrial and essential services facility illuminated at dusk"
    },
    {
      "id": "retail",
      "num": "03",
      "title": "Retail & Consumer Experience",
      "description": "Uniting spatial merchandising, product direction, and digital touchpoints to elevate customer experience.",
      "image": "/assets/industry-retail.webp",
      "imageAlt": "Modern luxury retail store and merchandising lighting experience"
    },
    {
      "id": "sme",
      "num": "04",
      "title": "Corporate & Professional Services",
      "description": "Positioning leadership firms with authoritative identity systems, executive media, and streamlined workflows.",
      "image": "/assets/industry-sme.webp",
      "imageAlt": "Corporate and professional services executives reviewing strategic direction"
    },
    {
      "id": "distribution",
      "num": "05",
      "title": "Trading & Distribution",
      "description": "Connecting regional operations, trade partners, and commercial teams through unified digital systems.",
      "image": "/assets/industry-logistics.webp",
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
      "description": "Positioning, visual identity, and packaging architecture crafted for unmistakable market presence.",
      "iconName": "lightbulb"
    },
    {
      "num": "02",
      "title": "Digital Marketing",
      "description": "Search visibility, regional market reach, and structured demand channels built for qualified enquiries.",
      "iconName": "chart"
    },
    {
      "num": "03",
      "title": "Content & Media Production",
      "description": "Commercial film direction, AI-assisted visual production, and product photography crafted for brand storytelling.",
      "iconName": "video"
    },
    {
      "num": "04",
      "title": "AI Applications & Engineering",
      "description": "Bespoke AI software, decision interfaces, and internal knowledge systems built around real operational needs.",
      "iconName": "cpu"
    },
    {
      "num": "05",
      "title": "Business Process Automation",
      "description": "Reliable workflow automation connecting enquiries, reporting, and operations without administrative drag.",
      "iconName": "settings"
    },
    {
      "num": "06",
      "title": "Websites & Digital Experiences",
      "description": "High-clarity corporate platforms and product showcases engineered for speed, discoverability, and trust.",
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
      "id": "artisanal-fmcg-packaging",
      "categoryId": "packaging-experience",
      "categoryLabel": "Packaging & Product Experience",
      "sector": "FMCG & Retail",
      "projectType": "capability",
      "index": "01",
      "total": "03",
      "title": "Artisanal Reserve Packaging Architecture",
      "subtitle": "Structural packaging engineering, embossed labelling, and tactile sustainable substrates for consumer goods.",
      "coverImage": "/assets/industry-fmcg.webp",
      "thumbnails": [
        "/assets/industry-fmcg.webp",
        "/assets/work/city-ooh.webp"
      ],
      "gallery": [
        {
          "id": "artisanal-img-0",
          "url": "/assets/industry-fmcg.webp",
          "type": "image",
          "aspectRatio": "4:3",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Artisanal Reserve Packaging Architecture",
          "poster": "/assets/industry-fmcg.webp"
        },
        {
          "id": "artisanal-img-1",
          "url": "/assets/work/city-ooh.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Retail Launch & Outdoor Adaptation",
          "poster": "/assets/work/city-ooh.webp"
        }
      ],
      "challenge": "Elevate legacy product packaging into a tactile, sustainable format suited to higher retail positioning.",
      "approach": "Developed unboxing touchpoints using recycled paperboard, gold foil accents, and natural cork closures.",
      "execution": "Structural prototypes, precision dielines, print vendor press checks, and compliance verification.",
      "outcome": "Production-ready packaging specifications and print documentation built for specialty retail.",
      "tags": [
        "Capability Showcase",
        "Packaging Design",
        "Structural Engineering",
        "Print Production"
      ],
      "hasVideo": false
    },
    {
      "id": "luxury-retail-merchandising",
      "categoryId": "packaging-experience",
      "categoryLabel": "Packaging & Product Experience",
      "sector": "Retail & Commerce",
      "projectType": "capability",
      "index": "02",
      "total": "03",
      "title": "Flagship Merchandising & POS Displays",
      "subtitle": "Modular floor displays and illuminated vitrines built for contemporary retail environments.",
      "coverImage": "/assets/industry-retail.webp",
      "thumbnails": [
        "/assets/industry-retail.webp",
        "/assets/who-we-are/create.webp"
      ],
      "gallery": [
        {
          "id": "merch-img-0",
          "url": "/assets/industry-retail.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Modular Retail Lighting & Fixture Architecture",
          "poster": "/assets/industry-retail.webp"
        },
        {
          "id": "merch-img-1",
          "url": "/assets/who-we-are/create.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Spatial Retail Direction & Brand Staging",
          "poster": "/assets/who-we-are/create.webp"
        }
      ],
      "challenge": "Design interactive retail fixtures that invite product discovery without adding floor staffing overhead.",
      "approach": "Specified illuminated magnetic pedestals linked with tap-ready product information displays.",
      "execution": "Fabrication drawings, material finish testing, deployment planning, and store installation guides.",
      "outcome": "Turnkey display specifications and spatial rollout documentation prepared for retail environments.",
      "tags": [
        "Capability Showcase",
        "Retail Displays",
        "POS Merchandising",
        "Spatial Design"
      ],
      "hasVideo": false
    },
    {
      "id": "mallora-wellness-packaging",
      "categoryId": "websites-commerce",
      "categoryLabel": "Websites & Digital Commerce",
      "sector": "Wellness & Botanical Care",
      "projectType": "client",
      "index": "01",
      "total": "02",
      "title": "Mallora Wellness — E-commerce Setup & Visual Launch",
      "subtitle": "Initial packaging design, e-commerce setup, and coordinated launch visuals for an emerging wellness brand.",
      "coverImage": "/assets/work/beauty-range.webp",
      "posterUrl": "/assets/work/beauty-range.webp",
      "thumbnails": [
        "/assets/work/beauty-range.webp",
        "/assets/work/luxury-fragrance.webp"
      ],
      "gallery": [
        {
          "id": "mallora-img-0",
          "url": "/assets/work/beauty-range.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Botanical Bottle & Care Packaging Lineup",
          "poster": "/assets/work/beauty-range.webp"
        },
        {
          "id": "mallora-img-1",
          "url": "/assets/work/luxury-fragrance.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Signature Essence Vessel & Foil Detailing",
          "poster": "/assets/work/luxury-fragrance.webp"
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
      "sector": "FMCG · Culinary & Artisanal Food",
      "projectType": "client",
      "index": "03",
      "total": "03",
      "title": "Rasa Dunia Signature Packaging",
      "subtitle": "Heritage culinary pouch and jar packaging system designed for shelf clarity and effortless SKU recognition.",
      "coverImage": "/assets/industry-fmcg.webp",
      "posterUrl": "/assets/industry-fmcg.webp",
      "thumbnails": [
        "/assets/industry-fmcg.webp",
        "/assets/industry-retail.webp"
      ],
      "gallery": [
        {
          "id": "rasadunia-img-0",
          "url": "/assets/industry-fmcg.webp",
          "type": "image",
          "aspectRatio": "4:3",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Rasa Dunia Culinary Jar & Shelf Packaging",
          "poster": "/assets/industry-fmcg.webp"
        },
        {
          "id": "rasadunia-img-1",
          "url": "/assets/industry-retail.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Grocery & Specialty Retail Presentation",
          "poster": "/assets/industry-retail.webp"
        }
      ],
      "challenge": "Consolidate diverse culinary SKUs under one recognisable visual grid across crowded grocery aisles.",
      "approach": "Built a heritage-modern layout combining tactile pouches, jar labels, and colour-coded flavour identifiers.",
      "execution": "Pouch and jar dielines, compliance-ready label systems, press checks, and retail display guidelines.",
      "outcome": "Standardised packaging grid and production templates spanning the full Rasa Dunia culinary range.",
      "tags": [
        "Rasa Dunia",
        "Food Packaging",
        "FMCG Retail",
        "Pouch Design"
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
      "id": "infrastructure-digital-portal",
      "categoryId": "websites-commerce",
      "categoryLabel": "Websites & Digital Commerce",
      "sector": "Industrial & Engineering",
      "projectType": "capability",
      "index": "02",
      "total": "02",
      "title": "Essential Services Digital Hub & Stakeholder Platform",
      "subtitle": "Enterprise portal architecture uniting environmental governance, operational visibility, and investor reporting.",
      "coverImage": "/assets/industry-industrial.webp",
      "thumbnails": [
        "/assets/industry-industrial.webp",
        "/assets/who-we-are/connect.webp",
        "/assets/nira-connected-earth.webp"
      ],
      "gallery": [
        {
          "id": "infra-img-0",
          "url": "/assets/industry-industrial.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Industrial Corporate Portal Architecture",
          "poster": "/assets/industry-industrial.webp"
        },
        {
          "id": "infra-img-1",
          "url": "/assets/who-we-are/connect.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Regional Stakeholder & ESG Communications",
          "poster": "/assets/who-we-are/connect.webp"
        }
      ],
      "challenge": "Present complex engineering operations and governance standards clearly to regulators, partners, and the public.",
      "approach": "Designed a structured corporate hub pairing accessible compliance documents with clear operational context.",
      "execution": "Modular web architecture, accessibility verification, structured document libraries, and newsroom tools.",
      "outcome": "Reference corporate portal unifying governance reporting, investor updates, and stakeholder communications.",
      "tags": [
        "Capability Showcase",
        "Corporate Platforms",
        "Governance",
        "Enterprise Web"
      ],
      "hasVideo": false
    },
    {
      "id": "supply-chain-network-suite",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Trading & Distribution",
      "projectType": "capability",
      "index": "03",
      "total": "03",
      "title": "Fleet & Distributor Communications Network",
      "subtitle": "Trade communications and dispatch coordination connecting warehouse hubs with regional retail partners.",
      "coverImage": "/assets/industry-logistics.webp",
      "thumbnails": [
        "/assets/industry-logistics.webp",
        "/assets/industry-sme.webp"
      ],
      "gallery": [
        {
          "id": "fleet-img-0",
          "url": "/assets/industry-logistics.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Distributor Dispatch & Fleet Coordination",
          "poster": "/assets/industry-logistics.webp"
        },
        {
          "id": "fleet-img-1",
          "url": "/assets/industry-sme.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Regional Trade Partner Interface",
          "poster": "/assets/industry-sme.webp"
        }
      ],
      "challenge": "Eliminate fragmented coordination between warehouse dispatch teams and independent trade dealers.",
      "approach": "Engineered a lightweight operational hub covering order confirmation, delivery scheduling, and stock visibility.",
      "execution": "Mobile-ready driver consoles, automated WhatsApp dispatch alerts, and management overview screens.",
      "outcome": "Structured B2B dispatch and dealer communication architecture ready for regional rollout.",
      "tags": [
        "Capability Showcase",
        "Supply Chain",
        "Operations UX",
        "Trade Systems"
      ],
      "hasVideo": false
    },
    {
      "id": "enterprise-workflow-automation",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Enterprise AI",
      "projectType": "capability",
      "index": "01",
      "total": "03",
      "title": "Automated Multi-Channel Content & Reporting Engine",
      "subtitle": "Intelligent production pipeline turning business data into brand-consistent executive reports and campaign assets.",
      "coverImage": "/assets/who-we-are/engineer.webp",
      "posterUrl": "/assets/who-we-are/engineer.webp",
      "thumbnails": [
        "/assets/who-we-are/engineer.webp",
        "/assets/work/cinema-camera.webp",
        "/assets/industry-sme.webp"
      ],
      "gallery": [
        {
          "id": "workflow-img-0",
          "url": "/assets/who-we-are/engineer.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Content & Executive Reporting Architecture",
          "poster": "/assets/who-we-are/engineer.webp"
        },
        {
          "id": "workflow-img-1",
          "url": "/assets/work/cinema-camera.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Multi-Market Asset Adaptation",
          "poster": "/assets/work/cinema-camera.webp"
        }
      ],
      "challenge": "Commercial teams spent hours consolidating regional figures and formatting repetitive market materials.",
      "approach": "Built a structured workflow pipeline automating executive summaries and branded layout generation.",
      "execution": "Data connectors, brand-governed template engines, draft assistance, and automated document exports.",
      "outcome": "Cohesive reporting and content system aligning operational data directly with brand standards.",
      "tags": [
        "Capability Showcase",
        "AI Systems",
        "Workflow Design",
        "Brand Governance"
      ],
      "hasVideo": false
    },
    {
      "id": "connected-intelligence-dashboard",
      "categoryId": "ai-systems",
      "categoryLabel": "AI Systems & Business Automation",
      "sector": "Regional Intelligence",
      "projectType": "capability",
      "index": "02",
      "total": "03",
      "title": "Southeast Asia Cross-Border Intelligence Matrix",
      "subtitle": "Executive decision interface connecting regional market signals and commercial visibility across ASEAN hubs.",
      "coverImage": "/assets/nira-connected-earth.webp",
      "posterUrl": "/assets/nira-connected-earth.webp",
      "thumbnails": [
        "/assets/nira-connected-earth.webp",
        "/assets/nira-official.webp",
        "/assets/who-we-are/connect.webp"
      ],
      "gallery": [
        {
          "id": "matrix-img-0",
          "url": "/assets/nira-connected-earth.webp",
          "type": "image",
          "aspectRatio": "16:9",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "ASEAN Regional Intelligence Topology",
          "poster": "/assets/nira-connected-earth.webp"
        },
        {
          "id": "matrix-img-1",
          "url": "/assets/who-we-are/connect.webp",
          "type": "image",
          "aspectRatio": "4:5",
          "fit": "cover",
          "focalPoint": "center",
          "caption": "Malaysia & Singapore Executive View",
          "poster": "/assets/who-we-are/connect.webp"
        }
      ],
      "challenge": "Leadership lacked one clear executive view of commercial activity across multi-market boundaries.",
      "approach": "Designed an intuitive geographic interface pairing automated exception alerts with role-based clarity.",
      "execution": "Interactive regional mapping, live cloud synchronisation, multi-currency normalisation, and audit logs.",
      "outcome": "Unified leadership view consolidating cross-border brand tracking across Malaysia and Singapore.",
      "tags": [
        "Capability Showcase",
        "Decision Interface",
        "Executive Visibility",
        "Regional Systems"
      ],
      "hasVideo": false
    }
  ];

export const CONTACT_CONTENT: ContactContent = {
  "num": "06",
  "eyebrow": "CONTACT",
  "headline": "Let's build what's next.",
  "intro": "Begin a conversation around brand direction, commercial production, or bespoke AI systems across Malaysia and Singapore.",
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
  "cardTitle": "Request a consultation",
  "cardIntro": "Share your objectives below, or connect directly via WhatsApp or email.",
  "successMessage": "Your enquiry has been received. Our team will review your brief and follow up via email or WhatsApp.",
  "footerTagline": "Strategy-led. Human-led. AI-powered. Creative intelligence and AI engineering for ambitious organisations.",
  "footerPrivacy": "Information shared here is used strictly to respond to your enquiry."
};
