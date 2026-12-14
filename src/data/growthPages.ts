import type { SiteData } from './contentSerializer.ts';

export interface GrowthPageDefinition {
  path: string;
  eyebrow: string;
  title: string;
  description: string;
  intro: string;
  audience: string;
  outcomes: string[];
  capabilities: Array<{ title: string; description: string }>;
  ctaLabel: string;
  ctaObjective: string;
  type: 'service' | 'industry' | 'insight';
}

export const GROWTH_PAGES: readonly GrowthPageDefinition[] = [
  {
    path: '/services/brand-strategy-malaysia',
    eyebrow: 'BRAND STRATEGY · MALAYSIA',
    title: 'Build a brand people can understand, trust and remember.',
    description:
      'Brand strategy, identity, company profiles, campaigns and practical launch systems for Malaysian SMEs and growing regional brands.',
    intro:
      'SGS AI Marketing connects positioning, visual identity and commercial content so every customer-facing asset communicates one clear business story.',
    audience: 'New ventures, established SMEs, FMCG brands, industrial services and regional businesses entering Malaysia.',
    outcomes: [
      'A clearer market position and customer promise',
      'Consistent identity across sales, digital and campaign assets',
      'Stronger credibility in proposals, retail and online discovery',
    ],
    capabilities: [
      { title: 'Positioning', description: 'Audience, category, value proposition and message hierarchy.' },
      { title: 'Identity Systems', description: 'Visual language, campaign direction and reusable brand standards.' },
      { title: 'Commercial Assets', description: 'Company profiles, catalogues, business cards, launch campaigns and content.' },
    ],
    ctaLabel: 'Discuss Your Brand',
    ctaObjective: 'Brand Strategy & Creative',
    type: 'service',
  },
  {
    path: '/services/ai-business-applications-malaysia',
    eyebrow: 'NIRAE AI · BUSINESS APPLICATIONS',
    title: 'Practical business systems designed around real work.',
    description:
      'Custom portals, reporting workflows, document tools and responsible AI applications for Malaysian operations teams.',
    intro:
      'We begin with the operational problem—not the technology label. NIRAE AI systems are designed to organise information, reduce repetitive work and keep human review visible.',
    audience: 'Engineering, construction, environmental services, professional operations and growing SMEs.',
    outcomes: [
      'Fewer fragmented spreadsheets, messages and paper records',
      'Clearer accountability, evidence and approval workflows',
      'A system matched to the team instead of unnecessary software complexity',
    ],
    capabilities: [
      { title: 'Operational Portals', description: 'Role-based workflows, dashboards and structured records.' },
      { title: 'Document Systems', description: 'Quotations, invoices, purchase documents, vouchers and controlled outputs.' },
      { title: 'Responsible Automation', description: 'Focused AI assistance with human review, access controls and traceability.' },
    ],
    ctaLabel: 'Request a System Consultation',
    ctaObjective: 'Business Applications & AI Engineering',
    type: 'service',
  },
  {
    path: '/industries/sewerage-engineering',
    eyebrow: 'SEWERAGE · CONSTRUCTION · ENGINEERING',
    title: 'Clearer field reporting and stronger technical credibility.',
    description:
      'Digital reporting systems, company profiles, websites and business assets for sewerage, construction and engineering companies in Malaysia.',
    intro:
      'Technical businesses need both operational clarity and market credibility. SGS AI Marketing brings these together through practical field systems and decision-maker-ready communication.',
    audience: 'Sewerage operators, STP maintenance teams, contractors, engineering firms and essential-service providers.',
    outcomes: [
      'Photo-verified completion and inspection records',
      'More professional tender, proposal and company presentation assets',
      'Consistent business visibility across website, Google and client communications',
    ],
    capabilities: [
      { title: 'Field Systems', description: 'Mobile reporting, photo evidence, review queues and exportable records.' },
      { title: 'Corporate Credentials', description: 'Technical company profiles, capability statements and proposal assets.' },
      { title: 'Digital Presence', description: 'Websites and local presence built for commercial decision-makers.' },
    ],
    ctaLabel: 'Discuss an Engineering Project',
    ctaObjective: 'Business Applications & AI Engineering',
    type: 'industry',
  },
  {
    path: '/insights/practical-ai-systems-for-malaysian-smes',
    eyebrow: 'PRACTICAL INSIGHT',
    title: 'Where an SME should—and should not—use AI automation.',
    description:
      'A practical decision framework for Malaysian SMEs considering AI, workflow automation and custom business applications.',
    intro:
      'The best first automation is rarely the most impressive demonstration. It is usually a repeated task with clear inputs, a visible review step and a measurable operational cost.',
    audience: 'Owners and operations leaders evaluating their first practical AI or workflow project.',
    outcomes: [
      'Start with a repeated, rules-based task that already causes delay or errors',
      'Keep approvals and sensitive decisions under accountable human review',
      'Measure time saved, error reduction and adoption before expanding the system',
    ],
    capabilities: [
      { title: 'Good First Use', description: 'Document preparation, structured reporting, retrieval and status follow-up.' },
      { title: 'Use With Care', description: 'Compliance interpretation, financial decisions and high-impact customer actions.' },
      { title: 'Avoid Automating', description: 'Broken processes with unclear ownership, inconsistent data or no review standard.' },
    ],
    ctaLabel: 'Discuss a Practical Use Case',
    ctaObjective: 'Workflow Automation',
    type: 'insight',
  },
];

export function getGrowthPage(pathname: string): GrowthPageDefinition | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return GROWTH_PAGES.find((page) => page.path === clean) || null;
}

export function getCaseStudySlug(pathname: string): string | null {
  const match = pathname.replace(/\/+$/, '').match(/^\/work\/([a-z0-9-]+)$/);
  return match?.[1] || null;
}

export function isPublishedGrowthPath(pathname: string, siteData?: SiteData): boolean {
  if (getGrowthPage(pathname)) return true;
  const slug = getCaseStudySlug(pathname);
  return Boolean(slug && siteData?.caseStudies.some((study) => study.id === slug));
}
