import React from 'react';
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

export const WhoWeAre: React.FC = () => {
  const { siteData } = useSiteContent();
  const device = useEffectiveDevice();
  const { getDimensions, recordDimensions } = useMediaNaturalDimensions();
  const whoWeAre = siteData.whoWeAre;
  const pathways = whoWeAre.pathways || [];

  const layout = resolveSectionLayoutForDevice(device, whoWeAre.responsiveLayout, {
    mobile: { paddingY: 'compact', mobileLayout: 'carousel' },
    tablet: { paddingY: 'standard', columnsTablet: 2 },
    laptop: { paddingY: 'standard' },
  });

  const paddingClass = getSectionPaddingClass(device, layout.paddingY);
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  const cardsContainerClass =
    device === 'laptop'
      ? 'col-span-7 grid gap-4 grid-cols-3'
      : device === 'tablet'
      ? `grid gap-4 ${layout.columnsTablet === 3 ? 'grid-cols-3' : 'grid-cols-2'}`
      : layout.mobileLayout === 'stack'
      ? 'grid grid-cols-1 gap-4'
      : layout.mobileLayout === 'grid-2'
      ? 'grid grid-cols-2 gap-3'
      : 'flex gap-3.5 overflow-x-auto pb-2 -mx-5 px-5 no-scrollbar snap-x snap-mandatory';

  return (
    <EditableBlock section="whoweare" label="Who We Are Section">
      <section id="about" className="bg-white text-[#101318] scroll-mt-24 border-b border-black/[0.06] overflow-hidden">
        <div className={`mx-auto max-w-7xl ${horizontalPad} ${paddingClass}`}>
          <div
            className={`grid ${
              device === 'laptop'
                ? 'gap-12 grid-cols-12 items-center'
                : device === 'tablet'
                ? 'gap-10 grid-cols-1'
                : 'gap-8 grid-cols-1'
            }`}
          >
            {/* Left Column: Editorial Statement */}
            <div className={`${device === 'laptop' ? 'col-span-5' : ''} reveal`}>
              <p className="type-eyebrow text-[#64748B]">{whoWeAre.eyebrow}</p>

              <h2 className="mt-5 sm:mt-6 type-h2 text-[#101318]">
                {whoWeAre.headlineMain}{' '}
                <span className="text-[#475569] block">
                  {whoWeAre.headlineAccent}
                </span>
              </h2>

              <p className="mt-4 sm:mt-6 type-lead text-[#64748B]">
                {whoWeAre.description}
              </p>

              {Boolean(whoWeAre.baseline?.trim()) && (
                <div className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-black/[0.08]">
                  <p className="type-eyebrow text-[#101318]">
                    {whoWeAre.baseline}
                  </p>
                </div>
              )}
            </div>

            {/* Right Column: 3 Discipline Photo Cards adapted per device */}
            <div className={`${cardsContainerClass} reveal`}>
              {whoWeAre.cards.map((card, idx) => {
                const isTabletThirdFull =
                  device === 'tablet' && layout.columnsTablet === 2 && idx === 2 && whoWeAre.cards.length === 3;

                const fallbackAspect =
                  device === 'mobile'
                    ? layout.mobileLayout === 'grid-2'
                      ? '3:4'
                      : '4:3'
                    : isTabletThirdFull
                    ? '16:9'
                    : '4:5';

                const resolvedMedia = resolveMediaForDevice(
                  device,
                  {
                    mediaUrl: card.image,
                    aspectRatio: card.aspectRatio,
                    customAspectRatio: card.customAspectRatio,
                    fit: card.fit,
                    focalPoint: card.focalPoint,
                    focalX: card.focalX,
                    focalY: card.focalY,
                    zoom: card.zoom,
                    crop: card.crop,
                  },
                  card.responsiveMedia,
                  {
                    mobile: {
                      aspectRatio: layout.mobileLayout === 'grid-2' ? '3:4' : '4:3',
                      fit: 'cover',
                      focalPoint: 'center',
                    },
                    tablet: {
                      aspectRatio: isTabletThirdFull ? '16:9' : '4:5',
                      fit: 'cover',
                      focalPoint: 'center',
                    },
                    laptop: {
                      aspectRatio: '4:5',
                      fit: 'cover',
                      focalPoint: 'center',
                    },
                  }
                );

                const activeSrc = resolvedMedia.mediaUrl || card.image;
                const dims = getDimensions(activeSrc);
                const framingStyle = getMediaFramingStyle(resolvedMedia);
                const aspectStyle = getAspectRatioStyle(
                  resolvedMedia.aspectRatio,
                  resolvedMedia.customAspectRatio,
                  dims?.width,
                  dims?.height,
                  fallbackAspect
                );

                const mobileCardWidthClass =
                  device === 'mobile' && layout.mobileLayout === 'carousel'
                    ? 'flex-none w-[80vw] max-w-[300px] snap-start'
                    : isTabletThirdFull
                    ? 'col-span-2'
                    : '';

                return (
                  <div
                    key={card.title || idx}
                    className={`group relative overflow-hidden rounded-md bg-[#101318] border border-black/[0.08] shadow-md transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 ${mobileCardWidthClass}`}
                  >
                    <div
                      className={`${getAspectRatioClass(resolvedMedia.aspectRatio)} w-full overflow-hidden relative`}
                      style={aspectStyle}
                    >
                      <div className="h-full w-full transition-transform duration-700 ease-out group-hover:scale-105 will-change-transform">
                        <img
                          src={activeSrc}
                          alt={card.imageAlt || card.title}
                          loading="lazy"
                          decoding="async"
                          width={600}
                          height={750}
                          style={framingStyle}
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            recordDimensions(activeSrc, img.naturalWidth, img.naturalHeight);
                          }}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/assets/nira-official.webp';
                          }}
                          className={`h-full w-full ${
                            resolvedMedia.fit === 'contain' ? 'object-contain bg-black' : 'object-cover'
                          } opacity-90 group-hover:opacity-100 ${getFocalClass(
                            resolvedMedia.focalPoint
                          )}`}
                        />
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-[#101318] via-[#101318]/55 to-transparent pointer-events-none" />
                    </div>

                    <div className={`absolute inset-x-0 bottom-0 ${device === 'mobile' ? 'p-4' : 'p-5'} text-white`}>
                      <h3 className="type-h3 uppercase text-white">
                        {card.title}
                      </h3>
                      <p className="mt-1.5 type-body text-[#CBD5E1] [text-wrap:pretty]">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {pathways.length > 0 && (
            <div className="mt-12 sm:mt-14 pt-8 sm:pt-10 border-t border-black/[0.08] reveal">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
                <div>
                  <p className="type-eyebrow text-[#64748B]">HOW WE ENGAGE</p>
                  <h3 className="mt-2 type-h3 text-[#101318]">
                    Support matched to your next stage.
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                {pathways.map((pathway) => (
                  <div
                    key={pathway.id}
                    className="flex flex-col justify-start rounded-md border border-black/[0.08] bg-[#F8FAFC] p-5 sm:p-6 transition-colors hover:border-[#2563EB]/40"
                  >
                    <p className="type-eyebrow text-[#2563EB]">
                      {pathway.title}
                    </p>
                    <p className="mt-1.5 type-label text-[#101318]">
                      {pathway.audience}
                    </p>
                    <p className="mt-2.5 type-body text-[#64748B]">
                      {pathway.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </EditableBlock>
  );
};
