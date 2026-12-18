import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, ArrowRight, Play, Pause, Volume2, VolumeX } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { CaseStudy } from '../data/siteContent.ts';
import { EditableBlock } from './editor/EditableBlock.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { useMediaNaturalDimensions } from '../hooks/useMediaNaturalDimensions.ts';
import {
  getAspectRatioClass,
  getAspectRatioStyle,
  getFocalClass,
  getMediaFramingStyle,
  getSectionPaddingClass,
  isVideoAssetUrl,
  resolveMediaForDevice,
  resolveSectionLayoutForDevice,
} from '../utils/responsiveMedia.ts';
import {
  getResolvedCardCoverUrl,
  isTcwPlaceholderCover,
  resolvePublicStatusLabel,
} from '../utils/portfolioMedia.ts';
import { trackConversionEvent } from '../utils/analytics.ts';

interface SelectedWorkProps {
  onSelectProject: (project: CaseStudy, triggerEl?: HTMLElement | null) => void;
  activeCategory?: string;
  onCategoryChange?: (categoryId: string) => void;
  shouldPauseVideos?: boolean;
}

export const SelectedWork: React.FC<SelectedWorkProps> = ({
  onSelectProject,
  activeCategory: controlledCategory,
  onCategoryChange,
  shouldPauseVideos = false,
}) => {
  const { siteData } = useSiteContent();
  const device = useEffectiveDevice();
  const { getDimensions, recordDimensions } = useMediaNaturalDimensions();
  const workCategories = siteData.workCategories;
  const caseStudies = siteData.caseStudies;

  const [internalCategory, setInternalCategory] = useState<string>(
    workCategories[0]?.id || 'brand-campaigns'
  );
  const requestedCategory = controlledCategory || internalCategory;
  const activeCategory = workCategories.some((c) => c.id === requestedCategory)
    ? requestedCategory
    : workCategories[0]?.id || 'brand-campaigns';

  const setCategory = (categoryId: string) => {
    setInternalCategory(categoryId);
    onCategoryChange?.(categoryId);
    const cat = workCategories.find((c) => c.id === categoryId);
    trackConversionEvent('portfolio_tab_select', {
      portfolio_category: cat?.label || categoryId,
      category_id: categoryId,
    });
    trackConversionEvent('portfolio_tab_view', {
      portfolio_category: cat?.label || categoryId,
      category_id: categoryId,
    });
    trackConversionEvent('select_work_category', {
      category_id: categoryId,
      category_name: cat?.label || categoryId,
    });
  };

  const [carouselIndex, setCarouselIndex] = useState<number>(0);
  const [playingCardId, setPlayingCardId] = useState<string | null>(null);
  const [mutedCards, setMutedCards] = useState<Record<string, boolean>>({});
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const filteredProjects = caseStudies.filter((p) => p.categoryId === activeCategory);

  const layout = resolveSectionLayoutForDevice(device, siteData.config.selectedWorkLayout, {
    mobile: { paddingY: 'compact', mobileLayout: 'carousel' },
    tablet: { paddingY: 'standard', columnsTablet: 2 },
    laptop: { paddingY: 'standard', columnsLaptop: 3 },
  });

  const paddingClass = getSectionPaddingClass(device, layout.paddingY);
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  useEffect(() => {
    setCarouselIndex(0);
    setPlayingCardId(null);
    if (trackRef.current) {
      trackRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [activeCategory]);

  useEffect(() => {
    if (shouldPauseVideos) {
      setPlayingCardId(null);
    }
  }, [shouldPauseVideos]);

  const scrollToCard = (index: number) => {
    const container = trackRef.current;
    if (!container) return;
    const card = container.children[index] as HTMLElement | undefined;
    if (card) {
      container.scrollTo({
        left: Math.max(0, card.offsetLeft - container.offsetLeft),
        behavior: 'smooth',
      });
    }
  };

  const handleTrackScroll = (e: React.UIEvent<HTMLDivElement>) => {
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

    if (closestIdx !== carouselIndex) {
      setCarouselIndex(closestIdx);
    }
  };

  const handlePrev = () => {
    const nextIdx = carouselIndex > 0 ? carouselIndex - 1 : Math.max(0, filteredProjects.length - 1);
    setCarouselIndex(nextIdx);
    scrollToCard(nextIdx);
  };

  const handleNext = () => {
    const nextIdx = carouselIndex < filteredProjects.length - 1 ? carouselIndex + 1 : 0;
    setCarouselIndex(nextIdx);
    scrollToCard(nextIdx);
  };

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    target.onerror = null;
    target.src = '/assets/work/nelson-diamond.webp';
  };

  const getVideoSrc = (project: CaseStudy): string => {
    if (project.videoUrl && isVideoAssetUrl(project.videoUrl)) {
      return project.videoUrl;
    }
    const pubVideo = project.gallery?.find(
      (item) => item.type === 'video' && item.published !== false && item.approvedForPublic !== false
    );
    if (pubVideo && isVideoAssetUrl(pubVideo.url)) {
      return pubVideo.url;
    }
    return '';
  };

  const handleToggleCardPlay = (e: React.MouseEvent, project: CaseStudy) => {
    e.stopPropagation();
    const isStarting = playingCardId !== project.id;
    setPlayingCardId(isStarting ? project.id : null);
    if (isStarting) {
      trackConversionEvent('portfolio_video_play', {
        project_slug: project.id,
        project_name: project.title,
        category_id: project.categoryId,
      });
      trackConversionEvent('play_portfolio_video', {
        project_id: project.id,
        project_name: project.title,
        category_id: project.categoryId,
      });
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    if (workCategories.length === 0) return;
    let targetIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      targetIdx = (currentIdx + 1) % workCategories.length;
    } else if (e.key === 'ArrowLeft') {
      targetIdx = (currentIdx - 1 + workCategories.length) % workCategories.length;
    } else if (e.key === 'Home') {
      targetIdx = 0;
    } else if (e.key === 'End') {
      targetIdx = workCategories.length - 1;
    }
    if (targetIdx === null) return;
    e.preventDefault();
    const targetCat = workCategories[targetIdx];
    if (targetCat) {
      setCategory(targetCat.id);
      setCarouselIndex(0);
      tabButtonRefs.current[targetCat.id]?.focus();
    }
  };

  const isMobileCarousel =
    device === 'mobile' &&
    layout.mobileLayout === 'carousel' &&
    filteredProjects.length > 1;
  const showCarouselControls = isMobileCarousel && filteredProjects.length > 1;

  const getStatusBadgeClasses = (statusLabel: string): string => {
    if (statusLabel === 'DEPLOYED SYSTEM') {
      return 'border-emerald-400/35 bg-[#081C18]/90 text-emerald-200';
    }
    if (statusLabel === 'CUSTOM SYSTEM' || statusLabel === 'SGS PRODUCT · IN DEVELOPMENT') {
      return 'border-amber-300/35 bg-[#1C1408]/90 text-amber-200';
    }
    return 'border-sky-300/35 bg-[#0B1526]/90 text-sky-100';
  };

  const renderProjectCard = (
    project: CaseStudy,
    variant: 'hero' | 'stacked' | 'standard' | 'single-spotlight' | 'carousel' = 'standard'
  ) => {
    const tcwPlaceholder = isTcwPlaceholderCover(project);
    const coverUrl = getResolvedCardCoverUrl(project);
    const playableVideoSrc = getVideoSrc(project);
    const hasPlayableVideo = Boolean(
      !tcwPlaceholder && project.hasVideo && playableVideoSrc && device !== 'mobile'
    );
    const isCardPlaying = hasPlayableVideo && playingCardId === project.id;
    const isCardMuted = mutedCards[project.id] !== false;
    const statusLabel = resolvePublicStatusLabel(project);
    const statusClasses = getStatusBadgeClasses(statusLabel);

    const isEditorialAsset =
      project.coverFit === 'contain' ||
      ['company-assets', 'packaging-experience', 'websites-commerce'].includes(project.categoryId) ||
      project.gallery?.some((g) =>
        ['document spread', 'packaging mockup', 'website screenshot', 'application screenshot'].includes(
          g.type
        )
      );

    const resolvedMedia = resolveMediaForDevice(
      device,
      {
        mediaUrl: coverUrl,
        aspectRatio: project.coverAspectRatio,
        customAspectRatio: project.coverCustomAspectRatio,
        fit: project.coverFit || (isEditorialAsset ? 'contain' : 'cover'),
        focalPoint: project.coverFocalPoint || 'center',
        focalX: project.coverFocalX,
        focalY: project.coverFocalY,
        zoom: project.coverZoom,
        crop: project.coverCrop,
      },
      project.responsiveMedia
    );

    const framingStyle = getMediaFramingStyle(resolvedMedia);
    const hasCustomAspect =
      resolvedMedia.aspectRatio !== undefined && resolvedMedia.aspectRatio !== 'auto';
    const effectiveCoverUrl =
      resolvedMedia.mediaUrl && !isVideoAssetUrl(resolvedMedia.mediaUrl)
        ? resolvedMedia.mediaUrl
        : coverUrl;
    const activeDims = getDimensions(effectiveCoverUrl || coverUrl);
    const safeVariantFallback =
      variant === 'hero'
        ? '16:10'
        : variant === 'stacked'
        ? '16:9'
        : '4:3';

    const fitClass =
      resolvedMedia.fit === 'contain' ? 'object-contain bg-[#0B0E14] p-2 sm:p-3' : 'object-cover';
    const focalClass = getFocalClass(resolvedMedia.focalPoint);

    const mediaAspectClass = hasCustomAspect
      ? getAspectRatioClass(resolvedMedia.aspectRatio)
      : variant === 'hero'
      ? device === 'laptop'
        ? 'aspect-[16/10] lg:min-h-[340px]'
        : 'aspect-[16/10]'
      : variant === 'stacked'
      ? 'aspect-[16/9]'
      : variant === 'single-spotlight'
      ? device === 'mobile'
        ? 'aspect-[4/3]'
        : 'aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[320px]'
      : 'aspect-[4/3]';
    const mediaAspectStyle = hasCustomAspect
      ? getAspectRatioStyle(
          resolvedMedia.aspectRatio,
          resolvedMedia.customAspectRatio,
          activeDims?.width,
          activeDims?.height,
          safeVariantFallback
        )
      : undefined;

    const cardWidthClass =
      variant === 'carousel'
        ? 'flex-none w-[80vw] max-w-[300px] snap-start'
        : 'w-full';

    const isSpotlightHorizontal = variant === 'single-spotlight' && device !== 'mobile';

    return (
      <article
        key={project.id}
        className={`group relative ${cardWidthClass} rounded-xl bg-[#0F1218] border border-black/[0.08] shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden ${
          isSpotlightHorizontal
            ? 'grid grid-cols-12 items-stretch'
            : variant === 'stacked'
            ? 'flex flex-col justify-between flex-1'
            : 'flex flex-col justify-between h-full'
        }`}
      >
        {/* Architectural Media Stage */}
        <div
          className={`relative overflow-hidden bg-[#0B0E14] border-b border-white/[0.07] ${
            isSpotlightHorizontal ? 'col-span-7 border-b-0 border-r border-white/[0.07]' : ''
          } ${mediaAspectClass}`}
          style={mediaAspectStyle}
        >
          {tcwPlaceholder ? (
            <div className="relative h-full w-full flex flex-col justify-center px-5 py-6 sm:px-7 bg-[#0B0E14]">
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }}
              />
              <div className="relative z-10 max-w-md border-l-2 border-[#F97316] pl-4">
                <p className="type-eyebrow text-[#F97316]">TCW MALL</p>
                <p className="mt-1.5 type-card-title text-white">
                  MULTI-BRAND CAMPAIGN SUPPORT
                </p>
                <p className="mt-2 type-meta-medium text-white/80">
                  8 VIDEOS · 4 POSTERS
                </p>
                <p className="mt-1 type-meta text-[#94A3B8]">
                  DIMES · VICO · BEANIES · OATSIDE
                </p>
              </div>
            </div>
          ) : hasPlayableVideo && isCardPlaying ? (
            <video
              key={`vid-${project.id}`}
              src={playableVideoSrc}
              poster={effectiveCoverUrl}
              preload="metadata"
              autoPlay
              playsInline
              loop
              muted={isCardMuted}
              style={framingStyle}
              onError={() => setPlayingCardId(null)}
              className={`h-full w-full ${fitClass} ${focalClass}`}
            />
          ) : (
            <div className="h-full w-full transition-transform duration-700 ease-out group-hover:scale-[1.03] will-change-transform">
              <img
                src={effectiveCoverUrl || '/assets/work/nelson-diamond.webp'}
                alt={`${project.title} — ${project.categoryLabel} (${project.sector}) by ${siteData.config.marketingBrandName}`}
                loading="lazy"
                decoding="async"
                width={640}
                height={480}
                style={framingStyle}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  recordDimensions(
                    effectiveCoverUrl || '/assets/work/nelson-diamond.webp',
                    img.naturalWidth,
                    img.naturalHeight
                  );
                }}
                onError={handleImageError}
                className={`h-full w-full ${fitClass} ${focalClass}`}
              />
            </div>
          )}

          {/* Top-Left Controlled Status Badge */}
          <div
            className={`absolute top-3 left-3 z-20 rounded-md border px-2.5 py-1 type-meta-medium uppercase tracking-wider backdrop-blur-sm ${statusClasses}`}
          >
            {statusLabel}
          </div>

          {/* Top-Right Video Controls (Desktop/Tablet Explicit Opt-In Only) */}
          {hasPlayableVideo && (
            <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
              {isCardPlaying && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMutedCards((prev) => ({ ...prev, [project.id]: !prev[project.id] }));
                  }}
                  aria-label={isCardMuted ? 'Unmute video audio' : 'Mute video audio'}
                  className="flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-md bg-black/80 hover:bg-black text-white backdrop-blur-sm border border-white/20 text-xs font-medium cursor-pointer transition"
                >
                  {isCardMuted ? (
                    <>
                      <VolumeX className="size-3.5 text-white/75" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="size-3.5 text-emerald-400" />
                      <span>Sound On</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => handleToggleCardPlay(e, project)}
                aria-label={isCardPlaying ? 'Pause video reel' : 'Play video reel'}
                className="flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow cursor-pointer transition"
              >
                {isCardPlaying ? (
                  <>
                    <Pause className="size-3.5 fill-white text-white" />
                    <span>Playing</span>
                  </>
                ) : (
                  <>
                    <Play className="size-3.5 fill-white text-white" />
                    <span>Video Reel</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Clean Unobscured Architectural Editorial Body */}
        <div
          className={`flex flex-col justify-between bg-[#0F1218] p-5 sm:p-6 ${
            isSpotlightHorizontal ? 'col-span-5' : 'flex-1'
          }`}
        >
          <div>
            <p className="type-meta-medium uppercase tracking-[0.08em] text-[#38BDF8] truncate">
              {project.sector}
            </p>

            <h3 className="mt-1.5 type-card-title text-white group-hover:text-[#38BDF8] transition-colors line-clamp-2">
              {project.title}
            </h3>

            <p className="mt-2 type-body text-[#CBD5E1]">
              {project.subtitle}
            </p>

            {project.tags.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-1.5">
                {project.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-white/10 bg-white/[0.04] px-2.5 py-0.5 type-meta text-[#94A3B8]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={(e) => onSelectProject(project, e.currentTarget)}
              aria-label={`View case study: ${project.title}`}
              className="w-full min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-between type-btn text-white/90 hover:text-[#38BDF8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-sm"
            >
              <span>View Case Study</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <EditableBlock section="work" label="Selected Work Section">
      <section
        id="our-work"
        className={`bg-white text-[#101318] scroll-mt-24 ${paddingClass} border-b border-black/[0.06] overflow-hidden`}
      >
        <div className={`mx-auto max-w-7xl ${horizontalPad} reveal`}>
          {/* Header Block */}
          <div
            className={`flex ${
              device === 'laptop' ? 'flex-row items-end justify-between' : 'flex-col'
            } gap-6 pb-8 sm:pb-10 border-b border-black/[0.08]`}
          >
            <div>
              <p className="type-eyebrow text-[#64748B]">SELECTED WORK</p>

              <h2 className="mt-4 sm:mt-5 type-h2 text-[#101318]">
                Work built around <span className="block">real business needs.</span>
              </h2>

              <p className="mt-3 type-body text-[#475569] max-w-2xl">
                Selected brand campaigns, packaging, corporate assets, websites and NIRAE business systems across Malaysia and Singapore.
              </p>
            </div>

            {/* Accessible Tablist Filters */}
            <div
              role="tablist"
              aria-label="Portfolio categories"
              className={
                device === 'mobile'
                  ? 'flex items-center gap-2 overflow-x-auto flex-nowrap no-scrollbar -mx-5 px-5 pb-1 snap-x'
                  : 'flex flex-wrap items-center gap-2'
              }
            >
              {workCategories.map((cat, idx) => {
                const isActive = activeCategory === cat.id;
                const tabText = cat.shortLabel || cat.label;
                return (
                  <button
                    key={cat.id}
                    ref={(el) => {
                      tabButtonRefs.current[cat.id] = el;
                    }}
                    id={`work-tab-${cat.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls="selected-work-panel"
                    tabIndex={isActive ? 0 : -1}
                    title={cat.label}
                    onClick={() => {
                      setCategory(cat.id);
                      setCarouselIndex(0);
                    }}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`px-4 py-2.5 min-h-[44px] type-btn rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 snap-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      isActive
                        ? 'bg-[#101318] text-white'
                        : 'bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#101318]'
                    }`}
                  >
                    {tabText}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Category Meta Row & Optional Mobile Carousel Controls */}
          <div className="flex items-center justify-between pt-6 sm:pt-8 pb-4 gap-3">
            <p className="type-eyebrow text-[#64748B] truncate">
              {workCategories.find((c) => c.id === activeCategory)?.label} · {filteredProjects.length}{' '}
              {filteredProjects.length === 1 ? 'Project' : 'Projects'}
            </p>

            {showCarouselControls && (
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="type-meta-medium text-[#64748B] tabular-nums">
                  {carouselIndex + 1} / {filteredProjects.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous case studies"
                    className="flex size-11 items-center justify-center rounded-md border border-black/15 bg-white text-[#101318] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer shadow-sm active:scale-95"
                  >
                    <ArrowLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next case studies"
                    className="flex size-11 items-center justify-center rounded-md border border-black/15 bg-white text-[#101318] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer shadow-sm active:scale-95"
                  >
                    <ArrowRight className="size-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Tabpanel Showcase */}
          <div
            id="selected-work-panel"
            role="tabpanel"
            aria-labelledby={`work-tab-${activeCategory}`}
          >
            {filteredProjects.length === 1 ? (
              <div className="mt-2 max-w-4xl">
                {renderProjectCard(filteredProjects[0], 'single-spotlight')}
              </div>
            ) : isMobileCarousel ? (
              <div
                ref={trackRef}
                onScroll={handleTrackScroll}
                className="mt-2 flex gap-4 overflow-x-auto pb-5 pt-1 -mx-5 px-5 no-scrollbar scroll-smooth snap-x snap-mandatory"
              >
                {filteredProjects.map((proj) => renderProjectCard(proj, 'carousel'))}
              </div>
            ) : (
              <div
                className={`mt-2 grid gap-6 ${
                  device === 'mobile'
                    ? 'grid-cols-1'
                    : device === 'tablet'
                    ? 'grid-cols-2'
                    : filteredProjects.length === 4
                    ? 'grid-cols-2'
                    : 'grid-cols-3'
                }`}
              >
                {filteredProjects.map((proj) => renderProjectCard(proj, 'standard'))}
              </div>
            )}
          </div>
        </div>
      </section>
    </EditableBlock>
  );
};
