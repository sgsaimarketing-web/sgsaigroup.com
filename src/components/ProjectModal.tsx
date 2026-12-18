import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CaseStudy, GalleryMediaItem } from '../data/siteContent.ts';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import { useMediaNaturalDimensions } from '../hooks/useMediaNaturalDimensions.ts';
import {
  getAspectRatioClass,
  getAspectRatioStyle,
  getFocalClass,
  getMediaFramingStyle,
  isImageAssetUrl,
  resolveMediaForDevice,
} from '../utils/responsiveMedia.ts';
import {
  getCleanDeliverables,
  getCleanProjectFacts,
  getCleanProofPoints,
  getGalleryItemSrc,
  getPublicGalleryItems,
  getResolvedCardCoverUrl,
  getTcwCollapsedGallery,
  isTcwPlaceholderCover,
  isVideoMediaItem,
  resolvePublicStatusLabel,
} from '../utils/portfolioMedia.ts';
import { trackConversionEvent } from '../utils/analytics.ts';

interface ProjectModalProps {
  project: CaseStudy | null;
  allProjects: CaseStudy[];
  activeCategory?: string;
  onClose: () => void;
  onSelectProject: (project: CaseStudy) => void;
  onDiscussSimilar?: (project: CaseStudy) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  project,
  allProjects,
  activeCategory,
  onClose,
  onSelectProject,
  onDiscussSimilar,
}) => {
  const device = useEffectiveDevice();
  const { getDimensions, recordDimensions } = useMediaNaturalDimensions();
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [showAllMedia, setShowAllMedia] = useState(false);
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(Boolean(project), containerRef);

  const stopActiveVideo = useCallback(() => {
    setIsPlayingVideo(false);
    setVideoProgress(0);
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      } catch {
        // ignore media element cleanup failures
      }
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    stopActiveVideo();
    onClose();
  }, [onClose, stopActiveVideo]);

  useEffect(() => {
    if (!project) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    containerRef.current?.focus();
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [project]);

  useEffect(() => {
    setActiveMediaIndex(0);
    setShowAllMedia(false);
    setVideoProgress(0);
    setVideoError(false);
    setIsMuted(true);
    setIsPlayingVideo(false);
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    return () => {
      if (videoRef.current) {
        try {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
        } catch {
          // ignore
        }
      }
    };
  }, [project?.id]);

  const navigationProjects = useMemo(() => {
    if (!project) return [];
    const categoryMatches = allProjects.filter((p) => p.categoryId === project.categoryId);
    return categoryMatches.length > 0 ? categoryMatches : [project];
  }, [allProjects, project]);

  const currentProjectIdx = project
    ? Math.max(0, navigationProjects.findIndex((p) => p.id === project.id))
    : 0;

  const hasMultipleProjects = navigationProjects.length > 1;
  const usesDeliverableDossier = Boolean(
    project && ['company-assets', 'websites-commerce'].includes(project.categoryId)
  );

  const handleNextProject = useCallback(() => {
    if (!hasMultipleProjects) return;
    stopActiveVideo();
    const nextIdx = (currentProjectIdx + 1) % navigationProjects.length;
    onSelectProject(navigationProjects[nextIdx]);
  }, [hasMultipleProjects, navigationProjects, currentProjectIdx, onSelectProject, stopActiveVideo]);

  const handlePrevProject = useCallback(() => {
    if (!hasMultipleProjects) return;
    stopActiveVideo();
    const prevIdx =
      (currentProjectIdx - 1 + navigationProjects.length) % navigationProjects.length;
    onSelectProject(navigationProjects[prevIdx]);
  }, [hasMultipleProjects, navigationProjects, currentProjectIdx, onSelectProject, stopActiveVideo]);

  const publicGalleryItems = useMemo(() => getPublicGalleryItems(project), [project]);
  const { visibleItems: galleryItems, isCollapsible, totalCount } = useMemo(
    () => getTcwCollapsedGallery(publicGalleryItems, showAllMedia),
    [publicGalleryItems, showAllMedia]
  );

  const safeMediaIndex =
    activeMediaIndex >= 0 && activeMediaIndex < galleryItems.length ? activeMediaIndex : 0;

  const tcwCssCover = isTcwPlaceholderCover(project) && galleryItems.length === 0;
  const fallbackPosterUrl =
    getResolvedCardCoverUrl(project) || '/assets/work/nelson-diamond.webp';

  const getMediaDisplaySrc = useCallback(
    (item?: GalleryMediaItem): string => {
      if (!item) return fallbackPosterUrl;
      if (isVideoMediaItem(item)) {
        if (item.poster && isImageAssetUrl(item.poster)) return item.poster;
        if (item.thumbnail && isImageAssetUrl(item.thumbnail)) return item.thumbnail;
        return fallbackPosterUrl;
      }
      const src = getGalleryItemSrc(item);
      if (src && isImageAssetUrl(src)) return src;
      if (item.poster && isImageAssetUrl(item.poster)) return item.poster;
      return fallbackPosterUrl;
    },
    [fallbackPosterUrl]
  );

  const handleNextMedia = useCallback(() => {
    if (galleryItems.length <= 1) return;
    stopActiveVideo();
    setVideoError(false);
    setActiveMediaIndex((prev) => (prev + 1) % galleryItems.length);
  }, [galleryItems.length, stopActiveVideo]);

  const handlePrevMedia = useCallback(() => {
    if (galleryItems.length <= 1) return;
    stopActiveVideo();
    setVideoError(false);
    setActiveMediaIndex((prev) => (prev - 1 + galleryItems.length) % galleryItems.length);
  }, [galleryItems.length, stopActiveVideo]);

  const currentMedia = galleryItems[safeMediaIndex];

  const toggleVideoPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || !project) return;
    if (!video.paused) {
      video.pause();
      setIsPlayingVideo(false);
    } else {
      video
        .play()
        .then(() => {
          setIsPlayingVideo(true);
          setVideoError(false);
          trackConversionEvent('portfolio_video_play', {
            project_slug: project.id,
            project_name: project.title,
            category_id: project.categoryId,
            media_title: currentMedia?.caption || currentMedia?.title || project.title,
          });
          trackConversionEvent('play_portfolio_video', {
            project_id: project.id,
            project_name: project.title,
            category_id: project.categoryId,
            media_title: currentMedia?.caption || currentMedia?.title || project.title,
          });
        })
        .catch(() => {
          if (videoRef.current) {
            videoRef.current.muted = true;
            setIsMuted(true);
            videoRef.current
              .play()
              .then(() => {
                setIsPlayingVideo(true);
                setVideoError(false);
                trackConversionEvent('portfolio_video_play', {
                  project_slug: project.id,
                  project_name: project.title,
                  category_id: project.categoryId,
                  media_title: currentMedia?.caption || currentMedia?.title || project.title,
                });
                trackConversionEvent('play_portfolio_video', {
                  project_id: project.id,
                  project_name: project.title,
                  category_id: project.categoryId,
                  media_title: currentMedia?.caption || currentMedia?.title || project.title,
                });
              })
              .catch(() => setVideoError(true));
          } else {
            setVideoError(true);
          }
        });
    }
  }, [project, currentMedia]);

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(targetEl?.tagName || '')) {
        return;
      }

      const isInteractiveElement = Boolean(
        targetEl?.closest('button, a, [role="button"], summary')
      );

      if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          handleCloseModal();
        }
      } else if (e.key === 'ArrowRight' && !e.shiftKey) {
        handleNextMedia();
      } else if (e.key === 'ArrowLeft' && !e.shiftKey) {
        handlePrevMedia();
      } else if ((e.key === 'ArrowRight' && e.shiftKey) || e.key.toLowerCase() === 'n') {
        handleNextProject();
      } else if ((e.key === 'ArrowLeft' && e.shiftKey) || e.key.toLowerCase() === 'p') {
        handlePrevProject();
      } else if (
        ((e.key === ' ' && !isInteractiveElement) || e.key.toLowerCase() === 'k') &&
        currentMedia &&
        isVideoMediaItem(currentMedia)
      ) {
        e.preventDefault();
        toggleVideoPlayback();
      } else if (e.key.toLowerCase() === 'm') {
        if (videoRef.current) {
          const nextMuted = !videoRef.current.muted;
          videoRef.current.muted = nextMuted;
          setIsMuted(nextMuted);
        }
      } else if (e.key.toLowerCase() === 'f') {
        setIsFullscreen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    project,
    isFullscreen,
    currentMedia,
    handleCloseModal,
    handleNextMedia,
    handlePrevMedia,
    handleNextProject,
    handlePrevProject,
    toggleVideoPlayback,
  ]);

  if (!project) return null;

  const fallbackStageRatio = device === 'laptop' ? '16:9' : '4:3';
  const resolvedMedia = resolveMediaForDevice(
    device,
    {
      mediaUrl: currentMedia ? getGalleryItemSrc(currentMedia) : fallbackPosterUrl,
      aspectRatio: currentMedia?.aspectRatio,
      customAspectRatio: currentMedia?.customAspectRatio,
      fit:
        currentMedia?.fit ||
        (currentMedia &&
        [
          'poster',
          'document spread',
          'website screenshot',
          'application screenshot',
          'packaging mockup',
        ].includes(currentMedia.type)
          ? 'contain'
          : project.coverFit || 'cover'),
      focalPoint: currentMedia?.focalPoint || project.coverFocalPoint || 'center',
      focalX: currentMedia?.focalX ?? project.coverFocalX,
      focalY: currentMedia?.focalY ?? project.coverFocalY,
      zoom: currentMedia?.zoom ?? project.coverZoom,
      crop: currentMedia?.crop ?? project.coverCrop,
    },
    currentMedia?.responsiveMedia,
    {
      mobile: { aspectRatio: '4:3' },
      tablet: { aspectRatio: '4:3' },
      laptop: { aspectRatio: '16:9' },
    }
  );

  const activeTheaterSrc = resolvedMedia.mediaUrl || (currentMedia ? getGalleryItemSrc(currentMedia) : fallbackPosterUrl);
  const theaterDims = getDimensions(activeTheaterSrc);
  const isOriginalAspect = resolvedMedia.aspectRatio === 'original';
  const originalRatioNumeric =
    isOriginalAspect && theaterDims
      ? theaterDims.width / theaterDims.height
      : null;

  const isSquareAspect = resolvedMedia.aspectRatio === '1:1';
  const isLandscapeAspect =
    ['21:9', '16:9', '16:10', '3:2', '4:3', 'custom'].includes(resolvedMedia.aspectRatio) ||
    (originalRatioNumeric !== null ? originalRatioNumeric >= 1.05 : true);
  const theaterViewportClass = getAspectRatioClass(resolvedMedia.aspectRatio);
  const theaterAspectStyle = getAspectRatioStyle(
    resolvedMedia.aspectRatio,
    resolvedMedia.customAspectRatio,
    theaterDims?.width,
    theaterDims?.height,
    fallbackStageRatio
  );
  const framingStyle = getMediaFramingStyle(resolvedMedia);
  const explicitFitChosen = Boolean(
    currentMedia?.fit || currentMedia?.responsiveMedia?.[device]?.fit
  );
  const effectiveFit =
    isSquareAspect && !explicitFitChosen ? 'contain' : resolvedMedia.fit;
  const fitClass = effectiveFit === 'contain' ? 'object-contain bg-[#0B0E14]' : 'object-cover';
  const focalClass = getFocalClass(resolvedMedia.focalPoint);

  const viewportWidthLimit = isSquareAspect
    ? 'w-full max-w-[440px] max-h-[64vh]'
    : isLandscapeAspect
    ? 'w-full max-w-[680px]'
    : device === 'mobile'
    ? 'w-full max-w-[300px] max-h-[48dvh]'
    : 'w-full max-w-[360px] max-h-[68vh]';

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const progress = (videoRef.current.currentTime / videoRef.current.duration) * 100;
      setVideoProgress(isNaN(progress) ? 0 : progress);
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!videoRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = pos * (videoRef.current.duration || 1);
  };

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    target.onerror = null;
    target.src = '/assets/work/nelson-diamond.webp';
  };

  const handleVideoError = () => {
    setIsPlayingVideo(false);
    setVideoError(true);
  };

  const activePoster = currentMedia ? getMediaDisplaySrc(currentMedia) : '';
  const statusLabel = resolvePublicStatusLabel(project);
  const cleanFacts = getCleanProjectFacts(project);
  const cleanDeliverables = getCleanDeliverables(project);
  const cleanProofPoints = getCleanProofPoints(project);

  const renderFactsPanel = () => {
    if (cleanFacts.length === 0) return null;
    return (
      <aside className="rounded-xl border border-white/10 bg-[#0B0E14] p-5 space-y-4">
        <h4 className="type-eyebrow text-[#93C5FD] border-b border-white/[0.08] pb-3">
          PROJECT FACTS
        </h4>
        <dl className="space-y-3.5">
          {cleanFacts.map((fact) => (
            <div key={fact.label} className="border-b border-white/[0.05] pb-2.5 last:border-b-0 last:pb-0">
              <dt className="type-meta text-[#94A3B8] uppercase tracking-wider">{fact.label}</dt>
              <dd className="mt-1 type-body text-white font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    );
  };

  const renderDossierBlock = (heading: string, text?: string) => {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const explicitLines = raw
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    const semicolonParts =
      explicitLines.length === 1 && raw.includes('; ')
        ? raw
            .split(/;\s+/)
            .map((part) => part.trim())
            .filter(Boolean)
        : [];
    const bulletCandidates =
      explicitLines.length > 1 ? explicitLines : semicolonParts.length > 1 ? semicolonParts : [];

    if (bulletCandidates.length > 1) {
      const cleanBullets = bulletCandidates.map((item) => {
        const stripped = item.replace(/^[-•]\s*/, '').replace(/\.\s*$/, '').trim();
        return stripped.charAt(0).toUpperCase() + stripped.slice(1);
      });
      return (
        <div>
          <h4 className="type-eyebrow text-white mb-2.5">{heading}</h4>
          <ul className="list-disc pl-5 space-y-1.5 type-body text-[#94A3B8] leading-relaxed">
            {cleanBullets.map((bullet, bIdx) => (
              <li key={bIdx}>{bullet}</li>
            ))}
          </ul>
        </div>
      );
    }

    return (
      <div>
        <h4 className="type-eyebrow text-white mb-2">{heading}</h4>
        <div className="space-y-2">
          {explicitLines.map((paragraph, pIdx) => (
            <p key={pIdx} className="type-body text-[#94A3B8] leading-relaxed">
              {paragraph}
            </p>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className={`fixed inset-0 z-[100] flex ${
        device === 'mobile' ? 'items-end justify-center p-0' : 'items-center justify-center p-3 sm:p-6'
      } bg-black/90 backdrop-blur-md animate-in fade-in duration-200`}
      onClick={handleCloseModal}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className={`relative w-full border border-white/10 bg-[#101318] text-white shadow-2xl transition-all focus:outline-none overflow-y-auto ${
          isFullscreen
            ? 'fixed inset-0 max-w-none max-h-none h-full rounded-none'
            : device === 'mobile'
            ? 'max-h-[92dvh] rounded-t-2xl'
            : 'max-w-5xl max-h-[92vh] rounded-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Sticky Top Breadcrumb + Utility Bar */}
        <div
          className={`flex items-center justify-between border-b border-white/[0.08] ${
            device === 'mobile' ? 'px-4 py-3' : 'px-6 py-4'
          } bg-[#0F1218] sticky top-0 z-30`}
        >
          <div className="flex items-center gap-2 type-eyebrow text-[#94A3B8] min-w-0 truncate">
            <span className="text-white shrink-0">SGS AI GROUP</span>
            <span>/</span>
            <span className="truncate">SELECTED WORK</span>
            {device !== 'mobile' && (
              <>
                <span>/</span>
                <span className="text-white/70 truncate">{project.categoryLabel}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen View (F)'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen View'}
              className="flex size-11 sm:size-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close case study modal (Esc)"
              className="flex size-11 sm:size-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Main Content Stack */}
        <div className={`${device === 'mobile' ? 'p-4 space-y-5' : 'p-6 lg:p-8 space-y-7'}`}>
          {/* 2. High-Craft Adaptive Media Theater */}
          <div className="flex flex-col items-center">
            <div
              className={`relative w-full overflow-hidden rounded-2xl bg-[#070A10] border border-white/10 shadow-xl flex items-center justify-center ${
                device === 'mobile' ? 'p-3 min-h-[260px]' : 'p-5 min-h-[340px] sm:min-h-[420px]'
              }`}
            >
              {tcwCssCover ? (
                <div className="relative w-full max-w-2xl py-10 px-6 sm:px-10 rounded-xl bg-[#0B0E14] border border-white/10 overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 opacity-20 pointer-events-none"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
                      backgroundSize: '32px 32px',
                    }}
                  />
                  <div className="relative z-10 border-l-2 border-[#F97316] pl-5">
                    <p className="type-eyebrow text-[#F97316]">TCW MALL</p>
                    <p className="mt-2 type-h3 text-white">MULTI-BRAND CAMPAIGN SUPPORT</p>
                    <p className="mt-3 type-meta-medium text-white/85">8 VIDEOS · 4 POSTERS</p>
                    <p className="mt-1.5 type-meta text-[#94A3B8]">
                      DIMES · VICO · BEANIES · OATSIDE
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {activePoster && (
                    <div
                      className="absolute inset-0 scale-150 opacity-20 blur-3xl pointer-events-none select-none bg-cover bg-center"
                      style={{ backgroundImage: `url("${activePoster}")` }}
                      aria-hidden="true"
                    />
                  )}

                  <div
                    className={`relative ${theaterViewportClass} ${viewportWidthLimit} overflow-hidden rounded-xl bg-black border border-white/15 shadow-2xl group/media`}
                    style={theaterAspectStyle}
                  >
                    {currentMedia && isVideoMediaItem(currentMedia) ? (
                      <div className="relative h-full w-full flex items-center justify-center bg-black">
                        {videoError ? (
                          <div className="relative h-full w-full bg-black">
                            <img
                              src={activePoster}
                              alt={currentMedia.alt || `${project.title} — ${project.categoryLabel}`}
                              width={1200}
                              height={900}
                              decoding="async"
                              style={framingStyle}
                              onError={handleImageError}
                              className={`h-full w-full select-none ${fitClass} ${focalClass}`}
                            />
                            <div className="absolute bottom-3 inset-x-3 rounded-lg bg-black/80 px-3 py-2 type-meta text-[#CBD5E1] border border-white/10 text-center">
                              Showing project visual (video stream unavailable).
                            </div>
                          </div>
                        ) : (
                          <>
                            <video
                              key={`modal-video-${currentMedia.id || safeMediaIndex}-${getGalleryItemSrc(currentMedia)}`}
                              ref={videoRef}
                              src={
                                resolvedMedia.mediaUrl && !isImageAssetUrl(resolvedMedia.mediaUrl)
                                  ? resolvedMedia.mediaUrl
                                  : getGalleryItemSrc(currentMedia)
                              }
                              poster={activePoster}
                              preload="metadata"
                              style={framingStyle}
                              className={`h-full w-full ${fitClass} ${focalClass}`}
                              muted={isMuted}
                              playsInline
                              onLoadedMetadata={(e) => {
                                const vid = e.currentTarget;
                                const vidUrl =
                                  resolvedMedia.mediaUrl && !isImageAssetUrl(resolvedMedia.mediaUrl)
                                    ? resolvedMedia.mediaUrl
                                    : getGalleryItemSrc(currentMedia);
                                recordDimensions(vidUrl, vid.videoWidth, vid.videoHeight);
                              }}
                              onTimeUpdate={handleTimeUpdate}
                              onEnded={() => {
                                setIsPlayingVideo(false);
                                setVideoProgress(100);
                              }}
                              onError={handleVideoError}
                              onClick={toggleVideoPlayback}
                            />

                            {isPlayingVideo && isMuted && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (videoRef.current) {
                                    videoRef.current.muted = false;
                                    setIsMuted(false);
                                  }
                                }}
                                className="absolute top-3 right-3 z-30 flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-black/80 hover:bg-black text-white text-xs font-semibold border border-white/20 backdrop-blur shadow cursor-pointer transition"
                              >
                                <VolumeX className="size-3.5 text-amber-400" />
                                <span>Tap for sound</span>
                              </button>
                            )}

                            {!isPlayingVideo && (
                              <button
                                type="button"
                                onClick={toggleVideoPlayback}
                                aria-label="Play video (Space / K)"
                                className="absolute inset-0 m-auto size-16 rounded-full bg-black/65 border border-white/40 backdrop-blur-md flex items-center justify-center hover:bg-[#2563EB] hover:border-[#2563EB] transition-all cursor-pointer group/play shadow-2xl z-20"
                              >
                                <Play className="size-7 fill-white text-white ml-1 transition-transform group-hover/play:scale-110" />
                              </button>
                            )}

                            <div
                              className={`absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent p-3 flex items-center gap-3 z-20 transition-opacity duration-200 ${
                                device === 'laptop'
                                  ? 'opacity-0 group-hover/media:opacity-100'
                                  : 'opacity-100'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={toggleVideoPlayback}
                                aria-label={isPlayingVideo ? 'Pause' : 'Play'}
                                className="text-white hover:text-[#38BDF8] transition cursor-pointer p-1"
                              >
                                {isPlayingVideo ? (
                                  <Pause className="size-4" />
                                ) : (
                                  <Play className="size-4" />
                                )}
                              </button>

                              <div
                                onClick={handleScrub}
                                className="flex-1 h-2 bg-white/20 rounded-full overflow-hidden cursor-pointer relative"
                              >
                                <div
                                  className="h-full bg-[#2563EB] transition-all"
                                  style={{ width: `${videoProgress}%` }}
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (videoRef.current) {
                                    videoRef.current.muted = !isMuted;
                                    setIsMuted(!isMuted);
                                  }
                                }}
                                aria-label={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                                className="text-white hover:text-[#38BDF8] transition cursor-pointer p-1"
                              >
                                {isMuted ? (
                                  <VolumeX className="size-4" />
                                ) : (
                                  <Volume2 className="size-4" />
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="relative h-full w-full flex items-center justify-center bg-[#0B0E14]">
                        <img
                          key={`modal-img-${currentMedia?.id || safeMediaIndex}-${activePoster}`}
                          src={
                            resolvedMedia.mediaUrl && isImageAssetUrl(resolvedMedia.mediaUrl)
                              ? resolvedMedia.mediaUrl
                              : activePoster
                          }
                          alt={
                            currentMedia?.alt ||
                            `${project.title} — ${currentMedia?.caption || `Visual 0${safeMediaIndex + 1}`} (${project.categoryLabel})`
                          }
                          width={1200}
                          height={900}
                          decoding="async"
                          style={framingStyle}
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            const imgSrc =
                              resolvedMedia.mediaUrl && isImageAssetUrl(resolvedMedia.mediaUrl)
                                ? resolvedMedia.mediaUrl
                                : activePoster;
                            recordDimensions(imgSrc, img.naturalWidth, img.naturalHeight);
                          }}
                          onError={handleImageError}
                          className={`h-full w-full select-none ${fitClass} ${focalClass}`}
                        />
                      </div>
                    )}

                    {/* Prev / Next Overlay Controls strictly when multiple assets exist */}
                    {galleryItems.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrevMedia}
                          aria-label="Previous gallery asset (Left Arrow)"
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 flex size-11 sm:size-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-[#2563EB] transition-colors border border-white/20 cursor-pointer z-20"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextMedia}
                          aria-label="Next gallery asset (Right Arrow)"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 flex size-11 sm:size-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-[#2563EB] transition-colors border border-white/20 cursor-pointer z-20"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Single Clean Caption Strip (zero technical ratio badge, zero duplicate caption) */}
            {tcwCssCover ? (
              <p className="mt-3 text-center type-meta text-[#94A3B8] max-w-xl px-2">
                Multi-brand social reels &amp; promotional posters
              </p>
            ) : currentMedia?.caption ? (
              <p className="mt-3 text-center type-meta text-[#94A3B8] max-w-xl px-2">
                {currentMedia.caption}
              </p>
            ) : null}

            {/* Filmstrip Thumbnails & Optional Collapsible Toggle strictly when > 1 asset */}
            {galleryItems.length > 1 && (
              <div className="mt-3 flex flex-col items-center gap-2.5 w-full">
                <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 no-scrollbar justify-start sm:justify-center">
                  {galleryItems.map((thumb, idx) => {
                    const isSelected = safeMediaIndex === idx;
                    const thumbImg = getMediaDisplaySrc(thumb);
                    const isSquareThumb = thumb.aspectRatio === '1:1';
                    return (
                      <button
                        key={thumb.id || idx}
                        type="button"
                        onClick={() => {
                          stopActiveVideo();
                          setVideoError(false);
                          setActiveMediaIndex(idx);
                        }}
                        aria-label={`View media ${idx + 1}: ${thumb.caption || project.title}`}
                        className={`relative ${
                          isSquareThumb ? 'aspect-square w-12 sm:w-14' : 'aspect-[4/3] w-14 sm:w-16'
                        } shrink-0 overflow-hidden rounded-lg border transition-all cursor-pointer bg-black ${
                          isSelected
                            ? 'border-[#2563EB] ring-2 ring-[#2563EB]/50'
                            : 'border-white/15 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          key={`thumb-img-${thumb.id || idx}-${thumbImg}`}
                          src={thumbImg}
                          alt={thumb.alt || `${project.title} — ${thumb.caption || `Thumbnail 0${idx + 1}`}`}
                          width={112}
                          height={84}
                          loading="lazy"
                          decoding="async"
                          onError={handleImageError}
                          className="h-full w-full object-cover"
                        />
                        {isVideoMediaItem(thumb) && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <Play className="size-3.5 fill-white text-white" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {isCollapsible && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllMedia((prev) => !prev);
                      setActiveMediaIndex(0);
                    }}
                    className="px-3.5 py-2 min-h-[44px] rounded-md border border-white/15 bg-white/5 hover:bg-white/10 type-btn text-white/90 transition cursor-pointer"
                  >
                    {showAllMedia ? 'Show highlights' : `View all media (${totalCount})`}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3. Case Study Header */}
          <div className="border-t border-white/[0.08] pt-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span
                  className={`rounded-md border px-2.5 py-1 type-meta-medium uppercase tracking-wider ${
                    statusLabel === 'DEPLOYED SYSTEM'
                      ? 'border-emerald-400/35 bg-[#081C18] text-emerald-200'
                      : statusLabel === 'CUSTOM SYSTEM' ||
                        statusLabel === 'SGS PRODUCT · IN DEVELOPMENT'
                      ? 'border-amber-300/35 bg-[#1C1408] text-amber-200'
                      : 'border-sky-300/35 bg-[#0B1526] text-sky-100'
                  }`}
                >
                  {statusLabel}
                </span>
                {project.sector && (
                  <span className="type-eyebrow text-[#93C5FD] truncate">{project.sector}</span>
                )}
              </div>

              {hasMultipleProjects && (
                <span className="type-meta-medium text-white/75 tabular-nums shrink-0">
                  {currentProjectIdx + 1} / {navigationProjects.length}
                </span>
              )}
            </div>

            <h3 id="modal-title" className="mt-3 type-h3 text-white">
              {project.title}
            </h3>
            <p className="mt-2 type-body text-[#CBD5E1] max-w-3xl">{project.subtitle}</p>
          </div>

          {/* Mobile Project Facts placed right after summary */}
          {device === 'mobile' && renderFactsPanel()}

          {/* 4. Desktop/Tablet 2-Column Editorial Dossier & Project Facts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 pt-2">
            {/* Left Narrative Column */}
            <div className={`${device !== 'mobile' && cleanFacts.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-6`}>
              {renderDossierBlock(
                usesDeliverableDossier ? 'Overview / Challenge' : 'The Challenge',
                project.challenge
              )}

              {renderDossierBlock(
                usesDeliverableDossier ? 'Our Direction' : 'Our Approach',
                project.approach
              )}

              {cleanDeliverables.length > 0 && (
                <div>
                  <h4 className="type-eyebrow text-white mb-2.5">WHAT WE DELIVERED</h4>
                  <ul className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                    {cleanDeliverables.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 type-body text-[#CBD5E1]">
                        <Check className="size-4 text-[#38BDF8] shrink-0 mt-1" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {renderDossierBlock(
                usesDeliverableDossier ? 'Scope Execution' : 'The Execution',
                project.execution
              )}

              {renderDossierBlock(
                usesDeliverableDossier ? 'Business Value' : 'The Outcome',
                project.outcome
              )}

              {cleanProofPoints.length > 0 && (
                <div>
                  <h4 className="type-eyebrow text-white mb-2.5">KEY CONTEXT &amp; PROOF</h4>
                  <ul className="space-y-2">
                    {cleanProofPoints.map((point, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-sky-400/20 bg-sky-950/20 px-4 py-2.5 type-body text-[#CBD5E1]"
                      >
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {project.testimonial?.approvedForPublic && project.testimonial.quote.trim() && project.testimonial.author.trim() && (
                <figure className="rounded-xl border border-white/[0.1] bg-white/[0.04] p-5">
                  <blockquote className="type-body text-[#E2E8F0]">“{project.testimonial.quote}”</blockquote>
                  <figcaption className="mt-3 type-meta-medium text-[#93C5FD]">
                    {project.testimonial.author}
                    {project.testimonial.role ? ` · ${project.testimonial.role}` : ''}
                  </figcaption>
                </figure>
              )}

              {project.tags.length > 0 && (
                <div className="pt-2">
                  <h4 className="type-eyebrow text-white mb-2.5">
                    {usesDeliverableDossier ? 'Services & Scope' : 'Capabilities'}
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {project.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-white/5 px-3 py-1 type-meta-medium text-white/85 border border-white/10"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Sticky Facts Sidebar (Tablet / Desktop) */}
            {device !== 'mobile' && cleanFacts.length > 0 && (
              <div className="lg:col-span-4 lg:sticky lg:top-20 self-start">
                {renderFactsPanel()}
              </div>
            )}
          </div>

          {/* 5. Footer Actions & Pagination */}
          <div className="pt-5 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {hasMultipleProjects && (
              <button
                type="button"
                onClick={handlePrevProject}
                className="flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2 min-h-[44px] type-btn text-[#94A3B8] hover:text-white transition cursor-pointer"
              >
                <ArrowLeft className="size-4" />
                <span>Previous</span>
              </button>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center sm:ml-auto gap-2.5">
              {onDiscussSimilar && (
                <button
                  type="button"
                  onClick={() => {
                    stopActiveVideo();
                    onDiscussSimilar(project);
                  }}
                  className="flex items-center justify-center gap-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 min-h-[44px] type-btn text-white transition-colors cursor-pointer"
                >
                  <span>Discuss a Similar Project</span>
                  <ArrowRight className="size-4" />
                </button>
              )}

              {hasMultipleProjects && (
                <button
                  type="button"
                  onClick={handleNextProject}
                  className="flex items-center justify-center gap-2 rounded-md bg-white hover:bg-slate-200 px-5 py-2.5 min-h-[44px] type-btn text-[#0F1218] transition-colors cursor-pointer"
                >
                  <span>Next Project</span>
                  <ArrowRight className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
