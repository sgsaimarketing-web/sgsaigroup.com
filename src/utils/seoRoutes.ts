/**
 * Phase 2 SEO Route Registry & Sitemap Planning Architecture
 *
 * All planned standalone service, product, and case-study URLs remain marked
 * `published: false` in Version 1 so zero empty, thin, or duplicate pages are
 * exposed or added to sitemap.xml until full editorial content is approved.
 */
import { CASE_STUDIES } from '../data/siteContent.ts';
import { GROWTH_PAGES } from '../data/growthPages.ts';

export interface PlannedSeoRoute {
  path: string;
  title: string;
  sectionAnchor: string;
  category: 'service' | 'product' | 'case-study-hub';
  changefreq: 'weekly' | 'monthly';
  priority: number;
  published: boolean;
}

export const PLANNED_SEO_ROUTES: readonly PlannedSeoRoute[] = [
  {
    path: '/brand-strategy-creative-malaysia',
    title: 'Brand Strategy & Creative Services in Malaysia | SGS AI Marketing',
    sectionAnchor: '#expertise',
    category: 'service',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/digital-marketing-content-malaysia',
    title: 'Digital Marketing & Content Production in Malaysia | SGS AI Marketing',
    sectionAnchor: '#expertise',
    category: 'service',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/website-development-malaysia',
    title: 'Website Development & Digital Experiences in Malaysia | SGS AI Marketing',
    sectionAnchor: '#expertise',
    category: 'service',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/ai-applications-business-automation',
    title: 'AI Applications & Business Automation | SGS AI Marketing',
    sectionAnchor: '#expertise',
    category: 'service',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/company-profile-design-malaysia',
    title: 'Company Profile Design & Corporate Assets in Malaysia | SGS AI Marketing',
    sectionAnchor: '#our-work',
    category: 'service',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/nirae-ai',
    title: 'NIRAE AI — Practical Business Systems | SGS AI Group',
    sectionAnchor: '#nirae-ai',
    category: 'product',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/nirae-compliance',
    title: 'NIRAE Compliance — Early Access Workspace | NIRAE AI',
    sectionAnchor: '#nirae-ai',
    category: 'product',
    changefreq: 'monthly',
    priority: 0.7,
    published: false,
  },
  {
    path: '/brand-digital-audit',
    title: 'Complimentary 2-Page Brand & Digital Presence Audit | SGS AI Marketing',
    sectionAnchor: '#contact',
    category: 'service',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
  {
    path: '/work',
    title: 'Selected Work & Case Studies | SGS AI Marketing',
    sectionAnchor: '#our-work',
    category: 'case-study-hub',
    changefreq: 'monthly',
    priority: 0.8,
    published: false,
  },
];

export interface PublishedSitemapEntry {
  path: string;
  changefreq: 'weekly' | 'monthly';
  priority: string;
}

/**
 * Returns only live, published canonical URL paths for sitemap.xml generation.
 * Publishes core pages, built growth pages and one canonical URL per case study.
 */
export function getPublishedSitemapEntries(): PublishedSitemapEntry[] {
  const entries: PublishedSitemapEntry[] = [
    {
      path: '/',
      changefreq: 'weekly',
      priority: '1.0',
    },
    {
      path: '/privacy',
      changefreq: 'monthly',
      priority: '0.4',
    },
  ];

  for (const route of PLANNED_SEO_ROUTES) {
    if (route.published) {
      entries.push({
        path: route.path,
        changefreq: route.changefreq,
        priority: route.priority.toFixed(1),
      });
    }
  }

  for (const page of GROWTH_PAGES) {
    entries.push({
      path: page.path,
      changefreq: page.type === 'insight' ? 'monthly' : 'monthly',
      priority: page.type === 'insight' ? '0.6' : '0.8',
    });
  }

  for (const study of CASE_STUDIES) {
    entries.push({
      path: `/work/${study.id}`,
      changefreq: 'monthly',
      priority: study.featured ? '0.8' : '0.7',
    });
  }

  return entries;
}
