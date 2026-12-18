import React, { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { EditableBlock } from './editor/EditableBlock.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { useMediaNaturalDimensions } from '../hooks/useMediaNaturalDimensions.ts';
import {
  getAspectRatioClass,
  getAspectRatioStyle,
  getFocalClass,
  getMediaFramingStyle,
  getSectionPaddingClass,
  resolveMediaForDevice,
  resolveSectionLayoutForDevice,
} from '../utils/responsiveMedia.ts';

interface IndustriesProps {
  onSelectCategory?: (categoryId: string) => void;
}

const INDUSTRY_TO_WORK_CATEGORY: Record<string, string> = {
  fmcg: 'brand-campaigns',
  industrial: 'company-assets',
  retail: 'websites-commerce',
  sme: 'ai-systems',
  distribution: 'ai-systems',
};

export const Industries: React.FC<IndustriesProps> = ({ onSelectCategory }) => {
  const { siteData } = useSiteContent();
  const device = useEffectiveDevice();
  const { getDimensions, recordDimensions } = useMediaNaturalDimensions();
  const industries = siteData.industries;
  const [startIndex, setStartIndex] = useState(0);
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);

  const items = industries.items;

  const layout = resolveSectionLayoutForDevice(device, industries.responsiveLayout, {
    mobile: { paddingY: 'compact' },
    tablet: { paddingY: 'standard' },
    laptop: { paddingY: 'standard' },
  });

  const paddingClass = getSectionPaddingClass(device, layout.paddingY);
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  const scrollToIndex = (idx: number) => {
    const nextIdx = Math.max(0, Math.min(idx, items.length - 1));
    setStartIndex(nextIdx);
    const container = scrollContainerRef.current;
    if (container) {
      const card = container.children[nextIdx] as HTMLElement | undefined;
      if (card) {
        container.scrollTo({
          left: Math.max(0, card.offsetLeft - container.offsetLeft),
          behavior: 'smooth',
        });
      }
    }
  };

  const handlePrev = () => {
    scrollToIndex(startIndex > 0 ? startIndex - 1 : items.length - 1);
  };

  const handleNext = () => {
    scrollToIndex(startIndex < items.length - 1 ? startIndex + 1 : 0);
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    const children = Array.from(container.children) as HTMLElement[];
    if (children.length === 0) return;

    const scrollLeft = container.scrollLeft;
    let closestIdx = 0;
    let minDistance = Infinity;

    children.forEach((child, idx) => {
      const dist = Math.abs(child.offsetLeft - container.offsetLeft - scrollLeft);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = idx;
      }
    });

    if (closestIdx !== startIndex) {
      setStartIndex(closestIdx);
    }
  };

  const cardWidthClass =
    device === 'mobile'
      ? 'w-[80vw] max-w-[300px]'
      : device === 'tablet'
      ? 'w-[46%] min-w-[280px]'
      : 'w-[31%] min-w-[300px] max-w-[360px]';

  return (
    <EditableBlock section="industries" label="Industries Section">
      <section
        id="industries"
        className={`bg-[#F8FAFC] text-[#101318] scroll-mt-24 ${paddingClass} overflow-hidden border-b border-black/[0.06]`}
      >
        <div className={`mx-auto max-w-7xl ${horizontalPad} reveal`}>
          {/* Header Block */}
          <div className={`grid gap-6 sm:gap-8 ${device === 'laptop' ? 'grid-cols-12 items-end' : 'grid-cols-1'}`}>
            <div className={device === 'laptop' ? 'col-span-6' : ''}>
              <p className="type-eyebrow text-[#64748B]">{industries.eyebrow}</p>

              <h2 className="mt-4 sm:mt-5 type-h2 text-[#101318] [text-wrap:balance]">
                {industries.headlineMain}{' '}
                <span className="text-[#475569] block sm:inline">
                  {industries.headlineAccent}
                </span>
              </h2>
            </div>

            <div
              className={`${
                device === 'laptop' ? 'col-span-6' : ''
              } flex flex-col sm:flex-row items-start sm:items-end ${
                industries.description?.trim() ? 'justify-between' : 'sm:justify-end'
              } gap-5 sm:gap-6`}
            >
              {Boolean(industries.description?.trim()) && (
                <p className="type-lead text-[#64748B] [text-wrap:pretty]">
                  {industries.description}
                </p>
              )}

              {/* Slider Navigation Buttons */}
              <div className="flex items-center gap-3 shrink-0">
                <span className="type-meta-medium text-[#64748B] tabular-nums">
                  {startIndex + 1} / {items.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous industry"
                    className={`flex ${
                      device === 'laptop' ? 'size-10' : 'size-11'
                    } items-center justify-center rounded-md border border-black/15 bg-white text-[#101318] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer shadow-sm active:scale-95`}
                  >
                    <ArrowLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next industry"
                    className={`flex ${
                      device === 'laptop' ? 'size-10' : 'size-11'
                    } items-center justify-center rounded-md border border-black/15 bg-white text-[#101318] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer shadow-sm active:scale-95`}
                  >
                    <ArrowRight className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Horizontal Slider Tracks with Native Touch Scroll-Snap */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className={`mt-8 sm:mt-12 flex ${
              device === 'mobile' ? 'gap-4 -mx-5 px-5' : 'gap-6 -mx-6 px-6'
            } overflow-x-auto pb-4 pt-2 no-scrollbar snap-x snap-mandatory scroll-smooth`}
          >
            {items.map((item, idx) => {
              const fallbackAspect = device === 'mobile' ? '4:3' : '16:10';
              const resolvedMedia = resolveMediaForDevice(
                device,
                {
                  mediaUrl: item.image,
                  aspectRatio: item.cropAspect,
                  customAspectRatio: item.customAspectRatio,
                  fit: item.fit,
                  focalPoint: item.focalPoint,
                  focalX: item.focalX,
                  focalY: item.focalY,
                  zoom: item.zoom,
                  crop: item.crop,
                },
                item.responsiveMedia,
                {
                  mobile: { aspectRatio: '4:3', fit: 'cover', focalPoint: 'center' },
                  tablet: { aspectRatio: '16:10', fit: 'cover', focalPoint: 'center' },
                  laptop: { aspectRatio: '16:10', fit: 'cover', focalPoint: 'center' },
                }
              );

              const activeSrc = resolvedMedia.mediaUrl || item.image;
              const dims = getDimensions(activeSrc);
              const framingStyle = getMediaFramingStyle(resolvedMedia);
              const aspectStyle = getAspectRatioStyle(
                resolvedMedia.aspectRatio,
                resolvedMedia.customAspectRatio,
                dims?.width,
                dims?.height,
                fallbackAspect
              );
              const targetCategory = INDUSTRY_TO_WORK_CATEGORY[item.id] || 'brand-campaigns';

              return (
                <button
                  key={item.id || idx}
                  type="button"
                  onClick={() => onSelectCategory?.(targetCategory)}
                  aria-label={`Explore case studies for ${item.title}`}
                  className={`group relative flex-none ${cardWidthClass} overflow-hidden rounded-md bg-white border border-black/[0.08] shadow-sm hover:shadow-xl hover:border-[#2563EB]/40 transition-all duration-300 snap-start flex flex-col justify-between text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]`}
                >
                  {/* Photo Container */}
                  <div
                    className={`${getAspectRatioClass(resolvedMedia.aspectRatio)} w-full overflow-hidden bg-black/5 relative`}
                    style={aspectStyle}
                  >
                    <div className="h-full w-full transition-transform duration-700 ease-out group-hover:scale-105 will-change-transform">
                      <img
                        src={activeSrc}
                        alt={item.imageAlt || item.title}
                        loading="lazy"
                        decoding="async"
                        width={480}
                        height={300}
                        style={framingStyle}
                        onLoad={(e) => {
                          const img = e.currentTarget;
                          recordDimensions(activeSrc, img.naturalWidth, img.naturalHeight);
                        }}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/nira-connected-earth.webp';
                        }}
                        className={`h-full w-full ${
                          resolvedMedia.fit === 'contain' ? 'object-contain bg-black' : 'object-cover'
                        } ${getFocalClass(resolvedMedia.focalPoint)}`}
                      />
                    </div>
                  </div>

                  {/* Card Content */}
                  <div className={`${device === 'mobile' ? 'p-4' : 'p-5 sm:p-6'} flex flex-col justify-start flex-1 w-full`}>
                    <h3 className="type-card-title text-[#101318] group-hover:text-[#2563EB] transition-colors">
                      {item.title}
                    </h3>
                    <p className="mt-2 type-body text-[#64748B] [text-wrap:pretty]">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </EditableBlock>
  );
};
