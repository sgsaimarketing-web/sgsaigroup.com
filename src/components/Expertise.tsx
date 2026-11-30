import React from 'react';
import {
  ArrowRight,
  Lightbulb,
  BarChart3,
  Video,
  Cpu,
  Settings,
  Monitor,
  Layers,
  Shield,
  Sparkles,
  Globe,
} from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { EditableBlock } from './editor/EditableBlock.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { getSectionPaddingClass, resolveSectionLayoutForDevice } from '../utils/responsiveMedia.ts';

const iconMap: Record<string, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  lightbulb: Lightbulb,
  chart: BarChart3,
  video: Video,
  cpu: Cpu,
  settings: Settings,
  monitor: Monitor,
  layers: Layers,
  shield: Shield,
  sparkles: Sparkles,
  globe: Globe,
};

interface ExpertiseProps {
  onExploreCategory?: (categoryId?: string) => void;
  onScopeObjective?: (objective?: string) => void;
}

const CAPABILITY_ROUTING: Record<string, { categoryId: string; objective: string }> = {
  'Brand Strategy & Creative': {
    categoryId: 'brand-campaigns',
    objective: 'Brand Strategy & Creative',
  },
  'Digital Marketing': {
    categoryId: 'brand-campaigns',
    objective: 'Digital Marketing & Performance',
  },
  'Content & Media Production': {
    categoryId: 'packaging-experience',
    objective: 'Content & Media Production',
  },
  'AI Applications & Engineering': {
    categoryId: 'ai-systems',
    objective: 'AI Applications & Engineering',
  },
  'Business Process Automation': {
    categoryId: 'ai-systems',
    objective: 'Business Process Automation',
  },
  'Websites & Digital Experiences': {
    categoryId: 'corporate-solutions',
    objective: 'Websites & Digital Experiences',
  },
};

const ICON_CATEGORY_MAP: Record<string, string> = {
  lightbulb: 'brand-campaigns',
  chart: 'brand-campaigns',
  video: 'packaging-experience',
  cpu: 'ai-systems',
  settings: 'ai-systems',
  monitor: 'corporate-solutions',
};

export const Expertise: React.FC<ExpertiseProps> = ({
  onExploreCategory,
  onScopeObjective,
}) => {
  const { siteData } = useSiteContent();
  const device = useEffectiveDevice();
  const expertise = siteData.expertise;

  const layout = resolveSectionLayoutForDevice(device, expertise.responsiveLayout, {
    mobile: { paddingY: 'compact' },
    tablet: { paddingY: 'standard', columnsTablet: 2 },
    laptop: { paddingY: 'standard' },
  });

  const paddingClass = getSectionPaddingClass(device, layout.paddingY);
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  const gridColsClass =
    device === 'laptop'
      ? 'col-span-7 grid gap-5 grid-cols-2'
      : device === 'tablet'
      ? `grid gap-4 ${layout.columnsTablet === 3 ? 'grid-cols-3' : 'grid-cols-2'}`
      : 'grid gap-4 grid-cols-1';

  return (
    <EditableBlock section="expertise" label="Our Expertise Section">
      <section
        id="expertise"
        className={`bg-[#101318] text-white scroll-mt-20 ${paddingClass} border-b border-white/[0.08]`}
      >
        <div className={`mx-auto max-w-7xl ${horizontalPad} reveal`}>
          <div
            className={`grid ${
              device === 'laptop' ? 'gap-12 grid-cols-12 items-start' : 'gap-8 sm:gap-10 grid-cols-1'
            }`}
          >
            {/* Left Column: Heading */}
            <div className={device === 'laptop' ? 'col-span-5 sticky top-28' : ''}>
              <p className="eyebrow tracking-[0.2em] text-[#94A3B8]">{expertise.eyebrow}</p>

              <h2
                className={`mt-5 sm:mt-6 font-display ${
                  device === 'mobile'
                    ? 'text-3xl leading-[1.05]'
                    : device === 'tablet'
                    ? 'text-4xl leading-[1.04]'
                    : 'text-5xl lg:text-6xl leading-[1.02]'
                } font-extrabold tracking-[-0.035em] text-white`}
              >
                <span className="block">{expertise.headlineLines[0] || 'Good ideas'}</span>
                <span className="block">{expertise.headlineLines[1] || 'need great'}</span>
                <span className="block">{expertise.headlineLines[2] || 'execution.'}</span>
              </h2>
            </div>

            {/* Right Column: Capabilities in a Clean Bento Grid */}
            <div className={gridColsClass}>
              {expertise.capabilities.map((item, idx) => {
                const Icon = iconMap[item.iconName] || Lightbulb;
                const isMarquee = idx === 0 || idx === 3;
                const spanMarquee =
                  isMarquee && (device === 'laptop' || (device === 'tablet' && layout.columnsTablet === 2));
                const routing = CAPABILITY_ROUTING[item.title] || {
                  categoryId:
                    ICON_CATEGORY_MAP[item.iconName] ||
                    (idx >= 3 ? 'ai-systems' : 'brand-campaigns'),
                  objective: item.title,
                };
                const titleId = `expertise-capability-title-${idx}`;
                const descId = `expertise-capability-desc-${idx}`;

                return (
                  <article
                    key={item.num || idx}
                    className={spanMarquee ? 'col-span-2' : ''}
                  >
                    <button
                      type="button"
                      onClick={() => onExploreCategory?.(routing.categoryId)}
                      aria-labelledby={titleId}
                      aria-describedby={descId}
                      className={`group relative w-full h-full text-left ${
                        device === 'mobile' ? 'p-5' : spanMarquee ? 'p-7' : 'p-6 sm:p-7'
                      } rounded-md border border-white/[0.08] ${
                        spanMarquee ? 'bg-[#151922]' : 'bg-[#151922]/75'
                      } hover:border-white/25 hover:bg-[#151922] transition-colors duration-200 flex flex-col justify-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101318]`}
                    >
                      <div className="pb-3.5 sm:pb-4 border-b border-white/[0.06] w-full">
                        <span className="inline-flex size-10 items-center justify-center rounded-md bg-white/[0.04] border border-white/10 group-hover:border-[#2563EB]/40 group-hover:bg-[#2563EB]/10 transition-colors shrink-0">
                          <Icon
                            className="size-5 text-white/90 group-hover:text-[#60A5FA] transition-colors duration-200"
                            aria-hidden={true}
                          />
                        </span>
                      </div>

                      <h3
                        id={titleId}
                        className={`mt-4 font-display ${device === 'mobile' ? 'text-lg' : 'text-lg sm:text-xl'} font-bold text-white transition-colors group-hover:text-[#93C5FD]`}
                      >
                        {item.title}
                      </h3>

                      <p
                        id={descId}
                        className="mt-2 text-xs md:text-sm text-[#94A3B8] leading-relaxed [text-wrap:pretty]"
                      >
                        {item.description}
                      </p>
                    </button>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Restrained Shared CTA Row below the full expertise grid */}
          <div
            className="mt-7 sm:mt-8 pt-5 sm:pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3"
            role="group"
            aria-label="Expertise section actions"
          >
            <a
              href="#our-work"
              onClick={(e) => {
                if (onExploreCategory) {
                  e.preventDefault();
                  onExploreCategory();
                }
              }}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 bg-white/[0.03] hover:border-white/45 hover:bg-white/[0.08] px-5 py-2.5 min-h-[44px] w-full sm:w-auto text-sm font-medium text-white/90 hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101318] whitespace-nowrap"
            >
              <span>View Selected Work</span>
              <ArrowRight className="size-4 shrink-0 opacity-75" aria-hidden="true" />
            </a>

            <a
              href="#contact"
              onClick={(e) => {
                if (onScopeObjective) {
                  e.preventDefault();
                  onScopeObjective();
                }
              }}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 min-h-[44px] w-full sm:w-auto text-sm font-semibold text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101318] whitespace-nowrap"
            >
              <span>Discuss Your Project</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </EditableBlock>
  );
};
