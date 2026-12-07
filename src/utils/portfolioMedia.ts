import type { CaseStudy, GalleryMediaItem, GalleryMediaKind } from '../data/siteContent.ts';
import { isImageAssetUrl, isVideoAssetUrl } from './responsiveMedia.ts';

export const CONTROLLED_PROJECT_STATUSES = [
  'CLIENT PROJECT',
  'DEPLOYED SYSTEM',
  'CUSTOM SYSTEM',
  'SGS PRODUCT · IN DEVELOPMENT',
] as const;

export type ControlledProjectStatus = (typeof CONTROLLED_PROJECT_STATUSES)[number];

export const GALLERY_MEDIA_KIND_OPTIONS: Array<{ value: GalleryMediaKind; label: string }> = [
  { value: 'image', label: 'Image' },
  { value: 'poster', label: 'Poster' },
  { value: 'video', label: 'Video' },
  { value: 'website screenshot', label: 'Website Screenshot' },
  { value: 'application screenshot', label: 'Application Screenshot' },
  { value: 'document spread', label: 'Document Spread' },
  { value: 'packaging mockup', label: 'Packaging Mockup' },
];

export const PLACEHOLDER_FACT_VALUES = new Set([
  'n/a',
  'na',
  'tbc',
  'coming soon',
  'not available',
  'none',
  '-',
  '--',
]);

export const TCW_MALL_PROJECT_ID = 'tcw-mall-campaign-support';

export function getGalleryItemSrc(item?: Pick<GalleryMediaItem, 'url' | 'src'> | null): string {
  if (!item) return '';
  const raw = typeof item.url === 'string' && item.url.trim() ? item.url : item.src || '';
  return raw.trim();
}

export function isGalleryItemPublic(item?: GalleryMediaItem | null): boolean {
  if (!item) return false;
  if (item.published === false) return false;
  if (item.approvedForPublic === false) return false;
  return true;
}

export function isVideoMediaItem(item?: GalleryMediaItem | null): boolean {
  if (!item) return false;
  if (item.type === 'video') return true;
  if (
    item.type === 'poster' ||
    item.type === 'website screenshot' ||
    item.type === 'application screenshot' ||
    item.type === 'document spread' ||
    item.type === 'packaging mockup'
  ) {
    return false;
  }
  return isVideoAssetUrl(getGalleryItemSrc(item));
}

export function hasPublishedCoverMedia(project?: CaseStudy | null): boolean {
  if (!project) return false;
  if (project.posterUrl && isImageAssetUrl(project.posterUrl)) return true;
  if (project.coverImage && isImageAssetUrl(project.coverImage)) return true;
  const publicGallery = (project.gallery || []).filter(isGalleryItemPublic);
  return publicGallery.some(
    (item) =>
      isImageAssetUrl(getGalleryItemSrc(item)) ||
      isImageAssetUrl(item.poster) ||
      isImageAssetUrl(item.thumbnail)
  );
}

export function isTcwPlaceholderCover(project?: CaseStudy | null): boolean {
  if (!project) return false;
  return project.id === TCW_MALL_PROJECT_ID && !hasPublishedCoverMedia(project);
}

export function getResolvedCardCoverUrl(project?: CaseStudy | null): string {
  if (!project) return '';
  if (project.posterUrl && isImageAssetUrl(project.posterUrl)) return project.posterUrl;
  if (project.coverImage && isImageAssetUrl(project.coverImage)) return project.coverImage;
  const publicGallery = (project.gallery || []).filter(isGalleryItemPublic);
  for (const item of publicGallery) {
    const src = getGalleryItemSrc(item);
    if (isImageAssetUrl(src)) return src;
    if (isImageAssetUrl(item.poster)) return item.poster!;
    if (isImageAssetUrl(item.thumbnail)) return item.thumbnail!;
  }
  return '';
}

export function getSortedGalleryItems(gallery?: GalleryMediaItem[]): GalleryMediaItem[] {
  if (!Array.isArray(gallery) || gallery.length === 0) return [];
  return gallery
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const orderA = typeof a.item.sortOrder === 'number' ? a.item.sortOrder : a.idx;
      const orderB = typeof b.item.sortOrder === 'number' ? b.item.sortOrder : b.idx;
      return orderA - orderB || a.idx - b.idx;
    })
    .map(({ item }) => item);
}

export function getPublicGalleryItems(project?: CaseStudy | null): GalleryMediaItem[] {
  if (!project) return [];

  if (Array.isArray(project.gallery) && project.gallery.length > 0) {
    const sorted = getSortedGalleryItems(project.gallery);
    const filtered = sorted.filter((item) => {
      if (!isGalleryItemPublic(item)) return false;
      const src = getGalleryItemSrc(item);
      return Boolean(src) && (isImageAssetUrl(src) || isVideoAssetUrl(src) || isImageAssetUrl(item.poster));
    });

    if (filtered.length > 0) {
      return filtered.map((item, idx) => {
        const src = getGalleryItemSrc(item);
        const isVid = isVideoMediaItem(item) && isVideoAssetUrl(src);
        const fallbackImg =
          (isImageAssetUrl(item.poster) ? item.poster : undefined) ||
          (isImageAssetUrl(item.thumbnail) ? item.thumbnail : undefined) ||
          (isImageAssetUrl(project.posterUrl) ? project.posterUrl : undefined) ||
          (isImageAssetUrl(project.coverImage) ? project.coverImage : '');
        return {
          ...item,
          id: item.id || `media-${idx}`,
          url: isVid ? src : isImageAssetUrl(src) ? src : fallbackImg || src,
          type: isVid ? 'video' : item.type || 'image',
          poster: isVid ? fallbackImg : isImageAssetUrl(item.poster) ? item.poster : src,
        };
      });
    }

    if (project.id === TCW_MALL_PROJECT_ID) {
      return [];
    }
  }

  if (Array.isArray(project.thumbnails) && project.thumbnails.length > 0) {
    const validThumbs = project.thumbnails.filter((u) => isImageAssetUrl(u) || isVideoAssetUrl(u));
    if (validThumbs.length > 0) {
      const fallbackPoster =
        (isImageAssetUrl(project.posterUrl) ? project.posterUrl : undefined) ||
        (isImageAssetUrl(project.coverImage) ? project.coverImage : '');
      return validThumbs.map((url, idx) => {
        const isFirstVideo = Boolean(project.hasVideo && project.videoUrl && isVideoAssetUrl(project.videoUrl) && idx === 0);
        return {
          id: `media-${idx}`,
          url: isFirstVideo ? project.videoUrl! : url,
          type: isFirstVideo ? 'video' : 'image',
          aspectRatio: '9:16',
          fit: project.coverFit || 'cover',
          focalPoint: project.coverFocalPoint || 'center',
          poster: isImageAssetUrl(url) ? url : fallbackPoster,
        };
      });
    }
  }

  if (isTcwPlaceholderCover(project)) {
    return [];
  }

  const coverImg = isImageAssetUrl(project.posterUrl)
    ? project.posterUrl!
    : isImageAssetUrl(project.coverImage)
    ? project.coverImage
    : '';
  const hasVid = Boolean(project.hasVideo && project.videoUrl && isVideoAssetUrl(project.videoUrl));

  if (!coverImg && !hasVid) return [];

  return [
    {
      id: 'fallback-media',
      url: hasVid ? project.videoUrl! : coverImg,
      type: hasVid ? 'video' : 'image',
      aspectRatio: '9:16',
      fit: project.coverFit || 'cover',
      focalPoint: project.coverFocalPoint || 'center',
      poster: coverImg,
    },
  ];
}

export function getTcwCollapsedGallery(
  items: GalleryMediaItem[],
  expanded: boolean
): {
  visibleItems: GalleryMediaItem[];
  isCollapsible: boolean;
  totalCount: number;
} {
  if (items.length <= 8 || expanded) {
    return {
      visibleItems: items,
      isCollapsible: items.length > 8,
      totalCount: items.length,
    };
  }

  const videos = items.filter((item) => isVideoMediaItem(item));
  const stills = items.filter((item) => !isVideoMediaItem(item));

  // Hero video + up to 3 supporting videos (max 4 videos) + up to 4 posters/stills
  const heroVideo = videos.find((v) => v.featured) || videos[0];
  const selectedVideos = heroVideo
    ? [heroVideo, ...videos.filter((v) => v !== heroVideo).slice(0, 3)]
    : [];
  const selectedStills = stills.slice(0, 4);

  const chosenSet = new Set<GalleryMediaItem>([...selectedVideos, ...selectedStills]);
  // Fill remaining up to 8 if one bucket had fewer than 4
  if (chosenSet.size < 8) {
    for (const item of items) {
      if (chosenSet.size >= 8) break;
      chosenSet.add(item);
    }
  }

  // Keep hero video first, then original order for smooth browsing
  const remainingInOrder = items.filter((item) => chosenSet.has(item) && item !== heroVideo);
  const visibleItems = heroVideo ? [heroVideo, ...remainingInOrder] : remainingInOrder;

  return {
    visibleItems,
    isCollapsible: true,
    totalCount: items.length,
  };
}

export function resolvePublicStatusLabel(
  project?: Pick<CaseStudy, 'statusLabel' | 'projectType'> | null
): ControlledProjectStatus {
  if (!project) return 'CLIENT PROJECT';
  const raw = (project.statusLabel || '').trim().toUpperCase();

  if (
    raw === 'CLIENT PROJECT' ||
    raw === 'DEPLOYED SYSTEM' ||
    raw === 'CUSTOM SYSTEM' ||
    raw === 'SGS PRODUCT · IN DEVELOPMENT'
  ) {
    return raw;
  }

  if (raw === 'DEPLOYED CUSTOM SYSTEM' || raw === 'DEPLOYED') {
    return 'DEPLOYED SYSTEM';
  }

  if (raw === 'CUSTOM-BUILT' || raw === 'CUSTOM BUILT') {
    return 'CUSTOM SYSTEM';
  }

  if (raw.includes('DEVELOPMENT')) {
    return 'SGS PRODUCT · IN DEVELOPMENT';
  }

  if (project.projectType === 'capability') {
    return 'CUSTOM SYSTEM';
  }

  return 'CLIENT PROJECT';
}

export function getFeaturedProjects(projects: CaseStudy[]): CaseStudy[] {
  return projects
    .filter((p) => p.featured === true)
    .map((p, idx) => ({ p, idx }))
    .sort((a, b) => {
      const rankA = typeof a.p.featuredRank === 'number' ? a.p.featuredRank : 999;
      const rankB = typeof b.p.featuredRank === 'number' ? b.p.featuredRank : 999;
      return rankA - rankB || a.idx - b.idx;
    })
    .map(({ p }) => p);
}

export function getCleanProjectFacts(
  project?: CaseStudy | null
): Array<{ label: string; value: string }> {
  if (!project) return [];
  const facts = project.projectFacts || {};
  const entries: Array<{ label: string; value?: string }> = [
    { label: 'Client', value: facts.client },
    { label: 'Sector', value: facts.sector || project.sector },
    { label: 'Scope', value: facts.scope },
    { label: 'Status', value: facts.status || resolvePublicStatusLabel(project) },
    { label: 'Region', value: facts.region },
    { label: 'Year', value: facts.year },
  ];

  return entries
    .map((entry) => ({
      label: entry.label,
      value: typeof entry.value === 'string' ? entry.value.trim() : '',
    }))
    .filter(
      (entry) =>
        entry.value.length > 0 && !PLACEHOLDER_FACT_VALUES.has(entry.value.toLowerCase())
    );
}

export function getCleanDeliverables(project?: CaseStudy | null): string[] {
  if (!project) return [];
  if (Array.isArray(project.deliverables) && project.deliverables.length > 0) {
    return project.deliverables
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && !PLACEHOLDER_FACT_VALUES.has(item.toLowerCase()));
  }
  if (typeof project.execution === 'string' && project.execution.trim().length > 0) {
    const parts = project.execution
      .split(/[;\n]+/)
      .map((s) => s.trim().replace(/\.$/, ''))
      .filter(Boolean);
    if (parts.length > 1) return parts;
  }
  return [];
}

export function getCleanProofPoints(project?: CaseStudy | null): string[] {
  if (!project || !Array.isArray(project.proofPoints)) return [];
  return project.proofPoints
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && !PLACEHOLDER_FACT_VALUES.has(item.toLowerCase()));
}
