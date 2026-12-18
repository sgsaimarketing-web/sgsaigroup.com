import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight, Play, Pause, Volume2, VolumeX, ImageOff } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { EditableBlock } from './editor/EditableBlock.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { useMediaNaturalDimensions } from '../hooks/useMediaNaturalDimensions.ts';
import {
  getAspectRatioClass,
  getAspectRatioStyle,
  getFocalClass,
  getMediaFramingStyle,
  isVideoAssetUrl,
  resolveMediaForDevice,
  resolveSectionLayoutForDevice,
} from '../utils/responsiveMedia.ts';
import { trackConversionEvent } from '../utils/analytics.ts';
import { scrollToSection } from '../utils/navigation.ts';

interface HeroProps {
  onOpenShowreel: () => void;
  onNavigateSection?: (href: string) => void;
  shouldPauseBackground?: boolean;
}

export const Hero: React.FC<HeroProps> = ({
  onOpenShowreel,
  onNavigateSection,
  shouldPauseBackground = false,
}) => {
  const { siteData, isAuthorized, isInitialContentReady, isEditorOpen, previewDevice } = useSiteContent();
  const device = useEffectiveDevice();
  const hero = siteData.hero;
  const config = siteData.config;

  const [imageError, setImageError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoActivated, setVideoActivated] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const userPausedRef = useRef(false);

  const isSimulatedDevice =
    isAuthorized && isEditorOpen && (previewDevice === 'tablet' || previewDevice === 'mobile');

  const baseHeroImage = hero.backgroundImage || config.heroImage || '/assets/nira-official.webp';
  const baseHeroVideo = typeof hero.backgroundVideo === 'string' ? hero.backgroundVideo.trim() : '';
  const secondaryHref = hero.secondaryCta?.href?.trim() || '#our-work';
  const isSecondaryShowreel = secondaryHref === '#showreel';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const { getDimensions, recordDimensions } = useMediaNaturalDimensions();

  const resolvedMedia = resolveMediaForDevice(
    device,
    {
      mediaUrl: baseHeroImage,
      aspectRatio: hero.backgroundAspectRatio,
      customAspectRatio: hero.backgroundCustomAspectRatio,
      fit: hero.backgroundFit,
      focalPoint: hero.backgroundFocalPoint,
      focalX: hero.backgroundFocalX,
      focalY: hero.backgroundFocalY,
      zoom: hero.backgroundZoom,
      crop: hero.backgroundCrop,
      heightScale: 'standard',
    },
    hero.responsiveMedia,
    {
      mobile: { aspectRatio: '16:9', focalPoint: 'center', heightScale: 'standard', fit: 'cover' },
      tablet: { aspectRatio: '16:9', focalPoint: 'center', heightScale: 'standard', fit: 'cover' },
      laptop: { aspectRatio: '16:9', focalPoint: 'center', heightScale: 'standard', fit: 'cover' },
    }
  );

  const overrideUrl = hero.responsiveMedia?.[device]?.mediaUrl?.trim();
  const heroImage =
    overrideUrl && !isVideoAssetUrl(overrideUrl) ? overrideUrl : baseHeroImage;
  const activeVideoSrc =
    overrideUrl && isVideoAssetUrl(overrideUrl) ? overrideUrl : baseHeroVideo;
  const isVideo =
    device !== 'mobile' && isInitialContentReady && Boolean(activeVideoSrc) && !videoError;
  const framingStyle = getMediaFramingStyle(resolvedMedia);

  useEffect(() => {
    setImageError(false);
  }, [heroImage]);

  useEffect(() => {
    setVideoError(false);
    setVideoActivated(false);
    setIsPlaying(false);
  }, [activeVideoSrc]);

  // Defer ambient video mounting until after initial LCP poster paint / idle
  useEffect(() => {
    if (!isVideo || shouldPauseBackground || prefersReducedMotion) return;

    let cancelled = false;
    let idleHandle: number | undefined;
    const activate = () => {
      if (!cancelled) setVideoActivated(true);
    };

    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(activate, { timeout: 600 });
      } else {
        activate();
      }
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleHandle !== undefined && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
    };
  }, [isVideo, shouldPauseBackground, prefersReducedMotion, activeVideoSrc]);

  // Manage muted autoplay, reduced-motion respect, and automatic modal audio handoff
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideo || !videoActivated) return;

    if (shouldPauseBackground) {
      video.pause();
      if (!video.muted) {
        video.muted = true;
        setIsMuted(true);
      }
      setIsPlaying(false);
      return;
    }

    if (prefersReducedMotion || userPausedRef.current) {
      video.pause();
      setIsPlaying(false);
      return;
    }

    video.muted = isMuted;
    video
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        video.muted = true;
        setIsMuted(true);
        video
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      });
  }, [isVideo, videoActivated, shouldPauseBackground, prefersReducedMotion, activeVideoSrc, isMuted]);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      userPausedRef.current = false;
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          video.muted = true;
          setIsMuted(true);
          video
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setVideoError(true));
        });
    } else {
      userPausedRef.current = true;
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const video = videoRef.current;
    const nextMuted = !isMuted;
    if (video) {
      video.muted = nextMuted;
      if (!nextMuted && video.paused) {
        userPausedRef.current = false;
        video
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            video.muted = true;
            setIsMuted(true);
          });
      }
    }
    setIsMuted(nextMuted);
  }, [isMuted]);

  const resolvedLayout = resolveSectionLayoutForDevice(device, hero.responsiveLayout, {
    mobile: { paddingY: 'compact' },
    tablet: { paddingY: 'standard' },
    laptop: { paddingY: 'standard' },
  });

  const isMobile = device === 'mobile';
  const fitClass =
    !isMobile && resolvedMedia.fit === 'contain' ? 'object-contain bg-black' : 'object-cover';
  const focalClass = getFocalClass(resolvedMedia.focalPoint);

  const sectionMinHeight =
    isMobile
      ? 'min-h-[auto]'
      : device === 'tablet'
      ? resolvedMedia.heightScale === 'compact'
        ? 'min-h-[560px]'
        : resolvedMedia.heightScale === 'tall'
        ? 'min-h-[760px]'
        : 'min-h-[650px]'
      : resolvedMedia.heightScale === 'compact'
      ? 'min-h-[640px]'
      : resolvedMedia.heightScale === 'tall'
      ? 'min-h-screen'
      : 'min-h-[88svh]';

  const heroDims = getDimensions(heroImage);
  const mobileTeaserStyle = getAspectRatioStyle(
    resolvedMedia.aspectRatio,
    resolvedMedia.customAspectRatio,
    heroDims?.width,
    heroDims?.height,
    '16:9'
  );
  // Mobile teaser stage keeps explicit/Base aspect ratio when configured; defaults to widescreen above-the-fold ratio
  const mobileAspectClass =
    resolvedMedia.aspectRatio === 'original' || resolvedMedia.aspectRatio === 'custom'
      ? ''
      : resolvedMedia.aspectRatio !== '16:9' && resolvedMedia.aspectRatio !== 'auto'
      ? getAspectRatioClass(resolvedMedia.aspectRatio)
      : resolvedMedia.heightScale === 'tall'
      ? 'aspect-[4/3]'
      : 'aspect-video';

  const contentPaddingTop =
    isMobile
      ? 'pt-4'
      : device === 'tablet'
      ? resolvedLayout.paddingY === 'compact'
        ? 'pt-10'
        : resolvedLayout.paddingY === 'spacious'
        ? 'pt-20'
        : 'pt-14'
      : resolvedLayout.paddingY === 'compact'
      ? 'pt-10'
      : resolvedLayout.paddingY === 'spacious'
      ? 'pt-24'
      : 'pt-16';

  const contentPaddingBottom =
    isMobile
      ? resolvedLayout.paddingY === 'spacious'
        ? 'pb-10'
        : 'pb-7'
      : 'pb-8';

  const motionTimingClass =
    hero.animationSpeed === 'subtle'
      ? 'transition-all duration-1000 ease-out'
      : hero.animationSpeed === 'dynamic'
      ? 'transition-all duration-200 ease-out'
      : 'transition-all duration-500 ease-out';

  const renderTeaserMedia = () => {
    if (!isInitialContentReady) {
      return <div className="h-full w-full bg-[#101318]" aria-hidden="true" />;
    }

    if (imageError && !isVideo) {
      return (
        <div
          className="flex h-full w-full flex-col items-center justify-center bg-[#151922] p-8 text-center text-[#94A3B8]"
          aria-label="NIRAE AI visual fallback"
        >
          <ImageOff className="size-12 text-[#2563EB]/50 mb-3" />
          <p className="type-label text-white">NIRAE AI Showcase Reel</p>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full bg-[#101318]">
        {!imageError && (
          <img
            src={heroImage}
            alt="NIRAE AI optical visual representing SGS AI Group creative and automation capabilities"
            referrerPolicy="no-referrer"
            width={1920}
            height={1080}
            fetchPriority="high"
            loading="eager"
            decoding="async"
            style={framingStyle}
            className={`h-full w-full ${fitClass} ${focalClass}`}
            onLoad={(e) => {
              const img = e.currentTarget;
              recordDimensions(heroImage, img.naturalWidth, img.naturalHeight);
            }}
            onError={() => setImageError(true)}
          />
        )}
        {isVideo && videoActivated && (
          <video
            ref={videoRef}
            src={activeVideoSrc}
            poster={heroImage}
            autoPlay={!prefersReducedMotion}
            loop
            muted={isMuted}
            playsInline
            preload="none"
            style={framingStyle}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onError={() => setVideoError(true)}
            className={`absolute inset-0 h-full w-full ${fitClass} ${focalClass} transition-opacity duration-700 ${
              isPlaying ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>
    );
  };

  const renderVideoControls = (compactMobile = false) => {
    if (!isVideo) return null;
    return (
      <div
        className="flex items-center gap-2"
        role="group"
        aria-label="Hero teaser video controls"
      >
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isPlaying ? 'Pause teaser video' : 'Play teaser video'}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-white/25 bg-[#101318]/80 px-3.5 ${
            compactMobile ? 'min-h-[44px]' : 'min-h-[40px]'
          } type-btn text-white backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:bg-[#101318] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer whitespace-nowrap shrink-0`}
        >
          {isPlaying ? (
            <>
              <Pause className="size-3.5 shrink-0" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="size-3.5 fill-white shrink-0" />
              <span>Play</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          aria-pressed={!isMuted}
          aria-label={isMuted ? 'Unmute teaser video audio' : 'Mute teaser video audio'}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 ${
            compactMobile ? 'min-h-[44px]' : 'min-h-[40px]'
          } type-btn backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer whitespace-nowrap shrink-0 ${
            isMuted
              ? 'border-white/25 bg-[#101318]/80 text-white hover:border-[#38BDF8] hover:bg-[#101318]'
              : 'border-[#2563EB] bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
          }`}
        >
          {isMuted ? (
            <>
              <VolumeX className="size-3.5 text-[#CBD5E1] shrink-0" />
              <span>Unmute</span>
            </>
          ) : (
            <>
              <Volume2 className="size-3.5 text-white shrink-0" />
              <span>Sound On</span>
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <EditableBlock section="hero" label="Hero Section">
      <section
        id="home"
        className={`hero relative overflow-hidden bg-[#101318] ${
          isSimulatedDevice
            ? 'pt-0'
            : device === 'mobile'
            ? 'pt-[68px]'
            : device === 'tablet'
            ? 'pt-[76px]'
            : 'pt-[84px]'
        } text-white ${sectionMinHeight} flex flex-col justify-between`}
      >
        {/* Mobile: Dedicated clean edge-to-edge widescreen teaser stage above editorial copy */}
        {device === 'mobile' ? (
          <div
            className={`relative w-full ${mobileAspectClass} max-h-[42svh] overflow-hidden bg-[#101318]`}
            style={mobileTeaserStyle}
          >
            <div className="absolute inset-0 pointer-events-none select-none">
              {renderTeaserMedia()}
            </div>
            <div className="hero-shade-mobile absolute inset-0 pointer-events-none" aria-hidden="true" />
            <div className="absolute bottom-3 right-4 z-20">{renderVideoControls(true)}</div>
          </div>
        ) : (
          /* Laptop & Tablet: Full-bleed widescreen cinema backdrop + directional contrast scrim */
          <>
            <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none">
              {renderTeaserMedia()}
            </div>
            <div
              className={`${device === 'tablet' ? 'hero-shade-tablet' : 'hero-shade'} absolute inset-0 pointer-events-none`}
              aria-hidden="true"
            />
          </>
        )}

        {/* Hero Content Grid matching Section 01 */}
        <div
          className={`relative mx-auto grid w-full max-w-7xl grid-rows-[1fr_auto] ${
            device === 'mobile' ? 'px-5' : 'px-6 lg:px-8'
          } z-10 flex-1`}
        >
          <div
            className={`flex flex-col justify-center ${contentPaddingTop} ${contentPaddingBottom} ${
              device === 'tablet' ? 'max-w-xl' : 'max-w-2xl'
            }`}
          >
            {/* Editorial Eyebrow / Agency Slogan */}
            <div className={`animate-rise ${motionTimingClass}`}>
              <p className="hero-eyebrow type-eyebrow text-[#CBD5E1]">
                {hero.eyebrow}
              </p>
            </div>

            {/* Master Headline with Unified H1 Scale */}
            <h1
              className={`mt-4 sm:mt-6 type-h1 uppercase ${motionTimingClass} text-white [text-wrap:balance] max-w-full break-words`}
            >
              {(hero.headlineLines && hero.headlineLines.length > 0
                ? hero.headlineLines
                : ['WE BUILD BRANDS,', 'CAMPAIGNS AND', 'INTELLIGENT SYSTEMS.']
              ).map((line, idx, arr) => (
                <span
                  key={`${idx}-${line}`}
                  className={`block hero-line ${motionTimingClass} ${
                    idx === arr.length - 1 ? 'text-[#E2E8F0]' : 'text-white'
                  }`}
                >
                  {line}
                </span>
              ))}
            </h1>

            {/* Subtitle Paragraph & Primary CTAs */}
            <div className={`hero-support animate-rise mt-4 sm:mt-6 ${motionTimingClass}`}>
              <p className="type-lead text-[#E2E8F0] [text-wrap:pretty]">
                {hero.supportParagraph}
              </p>

              <div
                className={`mt-6 sm:mt-8 flex ${
                  device === 'mobile' ? 'flex-col items-stretch gap-3' : 'flex-wrap items-center gap-3.5'
                }`}
              >
                <a
                  href={hero.primaryCta.href || '#contact'}
                  onClick={(e) => {
                    e.preventDefault();
                    const rawHref = hero.primaryCta.href || '#contact';
                    const scrollTarget =
                      rawHref === '#contact' ? '#contact-enquiry-form' : rawHref;
                    trackConversionEvent('discuss_project_click', {
                      cta_name: hero.primaryCta.label || 'Discuss Your Project',
                      placement: 'hero_primary',
                    });
                    trackConversionEvent('hero_cta_click', {
                      cta_name: hero.primaryCta.label || 'Discuss Your Project',
                      placement: 'hero_primary',
                    });
                    trackConversionEvent('consultation_cta_click', { placement: 'hero_primary' });
                    if (onNavigateSection) {
                      onNavigateSection(scrollTarget);
                    } else {
                      scrollToSection(scrollTarget, { historyMode: 'push' });
                    }
                  }}
                  className="group relative inline-flex items-center justify-center gap-3 rounded-md bg-[#2563EB] px-6 sm:px-7 py-3.5 min-h-[48px] type-btn text-white transition-colors duration-200 hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] whitespace-nowrap"
                >
                  <span>{hero.primaryCta.label}</span>
                  <ArrowRight className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                </a>

                {isSecondaryShowreel ? (
                  <button
                    type="button"
                    onClick={() => {
                      trackConversionEvent('showreel_open', { placement: 'hero_cta' });
                      trackConversionEvent('hero_cta_click', {
                        cta_name: hero.secondaryCta.label || 'Watch Showreel',
                        placement: 'hero_secondary',
                      });
                      trackConversionEvent('showreel_play', { placement: 'hero_cta' });
                      onOpenShowreel();
                    }}
                    className="group inline-flex items-center justify-center gap-2.5 rounded-md border border-white/25 bg-[#101318]/60 px-5 py-3 min-h-[48px] type-btn text-white/90 backdrop-blur-md transition-colors duration-200 hover:border-white/55 hover:bg-white/[0.1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex size-5 items-center justify-center rounded-full bg-white/15 group-hover:bg-[#2563EB] transition-colors shrink-0">
                      <Play className="size-2.5 fill-white text-white ml-0.5" />
                    </span>
                    <span>{hero.secondaryCta.label}</span>
                  </button>
                ) : (
                  <a
                    href={secondaryHref}
                    onClick={(e) => {
                      e.preventDefault();
                      const scrollTarget =
                        secondaryHref === '#contact' ? '#contact-enquiry-form' : secondaryHref;
                      trackConversionEvent('discover_nirae_click', {
                        cta_name: hero.secondaryCta.label || 'Discover NIRAE AI',
                        placement: 'hero_secondary',
                      });
                      trackConversionEvent('hero_cta_click', {
                        cta_name: hero.secondaryCta.label || 'Discover NIRAE AI',
                        placement: 'hero_secondary',
                      });
                      trackConversionEvent('consultation_cta_click', { placement: 'hero_secondary' });
                      if (onNavigateSection) {
                        onNavigateSection(scrollTarget);
                      } else {
                        scrollToSection(scrollTarget, { historyMode: 'push' });
                      }
                    }}
                    className="group inline-flex items-center justify-center gap-2.5 rounded-md border border-white/25 bg-[#101318]/60 px-5 py-3 min-h-[48px] type-btn text-white/90 backdrop-blur-md transition-colors duration-200 hover:border-white/55 hover:bg-white/[0.1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] whitespace-nowrap"
                  >
                    <span>{hero.secondaryCta.label}</span>
                    <ArrowRight className="size-4 shrink-0 opacity-75 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Signature Row + Showreel Access + Widescreen Video Controls */}
          <div
            className={`${
              device === 'mobile'
                ? 'mt-4 pt-4 pb-5 flex-col items-start gap-3'
                : 'mt-6 pt-5 pb-5 items-center justify-between gap-4'
            } flex border-t border-white/[0.1]`}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 type-eyebrow text-[#CBD5E1]">
              <span>STRATEGY-LED. HUMAN-LED. AI-POWERED.</span>
              {!isSecondaryShowreel && (
                <button
                  type="button"
                  onClick={() => {
                    trackConversionEvent('showreel_open', { placement: 'hero_signature_bar' });
                    trackConversionEvent('showreel_play', { placement: 'hero_signature_bar' });
                    onOpenShowreel();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 py-1 sm:py-0 type-eyebrow text-white hover:text-[#38BDF8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8] rounded-sm"
                >
                  <Play className="size-3 fill-current" />
                  <span>Watch Showreel</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-5">
              {device !== 'mobile' && videoActivated && renderVideoControls(false)}

              <div className={device === 'mobile' ? 'text-left' : 'text-right'}>
                <p className="type-label uppercase tracking-[0.08em] text-white">
                  {hero.niraBadge.title}
                </p>
                <p className="type-meta-medium uppercase tracking-[0.12em] text-[#CBD5E1]">
                  {hero.niraBadge.subtitle}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </EditableBlock>
  );
};
