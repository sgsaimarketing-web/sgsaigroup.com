import React, { useState, useMemo } from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import { MediaControl } from './MediaControl.tsx';
import { CoverImageEditor } from './CoverImageEditor.tsx';
import { DeviceLayoutControl } from './DeviceLayoutControl.tsx';
import { VideoThumbnailPicker } from './VideoThumbnailPicker.tsx';
import {
  FolderKanban,
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Video,
  Image as ImageIcon,
  CheckCircle,
  FileText,
  ArrowLeft,
  AlertTriangle,
  ShieldCheck,
  Search,
  Star,
  Sliders,
} from 'lucide-react';
import {
  CASE_STUDIES,
  CaseStudy,
  GalleryMediaItem,
  GalleryMediaKind,
  ProjectFacts,
} from '../../data/siteContent.ts';
import {
  CONTROLLED_PROJECT_STATUSES,
  GALLERY_MEDIA_KIND_OPTIONS,
  getResolvedCardCoverUrl,
  getSortedGalleryItems,
  isGalleryItemPublic,
  isVideoMediaItem,
  resolvePublicStatusLabel,
} from '../../utils/portfolioMedia.ts';
import { isImageAssetUrl } from '../../utils/responsiveMedia.ts';
import { MAX_VIDEO_UPLOAD_MB } from '../../lib/mediaUpload.ts';

type ProjectSubTab = 'media' | 'story' | 'dossier';

interface SelectedWorkEditorProps {
  mode?: 'work' | 'case-studies';
}

export const SelectedWorkEditor: React.FC<SelectedWorkEditorProps> = ({ mode = 'work' }) => {
  const {
    siteData,
    updateConfig,
    updateCaseStudies,
    updateSingleCaseStudy,
    addCaseStudy,
    deleteCaseStudy,
    duplicateCaseStudy,
    saveProjectVideoBlob,
  } = useSiteContent();

  const domainCategories = siteData.workCategories.filter((c) => c.id !== 'featured-work');
  const [activeCatId, setActiveCatId] = useState<string>(
    domainCategories[0]?.id || 'brand-campaigns'
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectSubTab, setProjectSubTab] = useState<ProjectSubTab>(
    mode === 'case-studies' ? 'story' : 'media'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<'all' | 'video' | 'featured' | 'needs-media'>('all');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);
  const [expandedGalleryFramingId, setExpandedGalleryFramingId] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? siteData.caseStudies
      : siteData.caseStudies.filter((p) => p.categoryId === activeCatId);
    return base.filter((proj) => {
      if (quickFilter === 'video' && !proj.hasVideo) return false;
      if (quickFilter === 'featured' && !proj.featured) return false;
      if (quickFilter === 'needs-media' && getResolvedCardCoverUrl(proj)) return false;
      if (!q) return true;
      return (
        proj.title.toLowerCase().includes(q) ||
        proj.sector.toLowerCase().includes(q) ||
        proj.categoryLabel.toLowerCase().includes(q) ||
        proj.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [siteData.caseStudies, activeCatId, searchQuery, quickFilter]);

  const activeProject = siteData.caseStudies.find((p) => p.id === selectedProjectId);

  // Gallery Helpers for active project
  const getProjectGallery = (project: CaseStudy): GalleryMediaItem[] => {
    if (project.gallery && project.gallery.length > 0) {
      return getSortedGalleryItems(project.gallery);
    }
    return project.thumbnails.map((url, i) => ({
      id: `media-${i}`,
      url,
      type: project.hasVideo && i === 0 ? 'video' : 'image',
      aspectRatio: i % 2 === 0 ? '16:9' : '4:5',
      fit: 'cover',
      focalPoint: 'center',
      caption: `Gallery Asset 0${i + 1}`,
      published: true,
      approvedForPublic: true,
      sortOrder: i,
    }));
  };

  const updateGallery = (project: CaseStudy, newGallery: GalleryMediaItem[]) => {
    const normalized = newGallery.map((item, idx) => ({
      ...item,
      sortOrder: idx,
    }));
    updateSingleCaseStudy(project.id, {
      gallery: normalized,
      thumbnails: normalized
        .map((g) => (isVideoMediaItem(g) ? g.poster || g.url : g.url))
        .filter(Boolean),
    });
  };

  const addGalleryItem = (project: CaseStudy) => {
    const current = getProjectGallery(project);
    const defaultVisual = getResolvedCardCoverUrl(project) || '/assets/work/nelson-diamond.webp';
    const newItem: GalleryMediaItem = {
      id: `media-${Date.now()}`,
      url: defaultVisual,
      type: 'image',
      aspectRatio: '4:3',
      fit: 'cover',
      focalPoint: 'center',
      alt: `${project.title} — Media 0${current.length + 1}`,
      caption: `Gallery Asset 0${current.length + 1}`,
      poster: defaultVisual,
      published: true,
      approvedForPublic: true,
      sortOrder: current.length,
    };
    updateGallery(project, [...current, newItem]);
    setEditorNotice(null);
  };

  const removeGalleryItem = (project: CaseStudy, index: number) => {
    const current = getProjectGallery(project);
    if (current.length <= 1) {
      setEditorNotice('A project profile must have at least one media asset in its gallery.');
      return;
    }
    setEditorNotice(null);
    updateGallery(
      project,
      current.filter((_, i) => i !== index)
    );
  };

  const moveGalleryItem = (project: CaseStudy, index: number, direction: 'up' | 'down') => {
    const current = getProjectGallery(project);
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const cloned = [...current];
    const temp = cloned[index];
    cloned[index] = cloned[targetIdx];
    cloned[targetIdx] = temp;
    updateGallery(project, cloned);
  };

  const handleSetAsCover = (project: CaseStudy, item: GalleryMediaItem) => {
    if (isVideoMediaItem(item)) {
      const candidatePoster =
        (item.poster && isImageAssetUrl(item.poster) ? item.poster : undefined) ||
        (item.thumbnail && isImageAssetUrl(item.thumbnail) ? item.thumbnail : undefined);
      if (!candidatePoster) {
        setEditorNotice('Add a poster image to this video asset before setting it as the project cover.');
        return;
      }
      updateSingleCaseStudy(project.id, {
        coverImage: candidatePoster,
        posterUrl: candidatePoster,
      });
      setEditorNotice('Updated draft cover image from video poster (Save Draft or Publish Live to publish).');
      return;
    }

    if (!isImageAssetUrl(item.url)) {
      setEditorNotice('Select a valid image asset before setting it as the project cover.');
      return;
    }

    updateSingleCaseStudy(project.id, {
      coverImage: item.url,
      posterUrl: item.url,
      coverAspectRatio: item.aspectRatio || project.coverAspectRatio,
      coverCustomAspectRatio: item.customAspectRatio || project.coverCustomAspectRatio,
      coverFit: item.fit || project.coverFit,
      coverFocalPoint: item.focalPoint || project.coverFocalPoint,
      coverFocalX: item.focalX ?? project.coverFocalX,
      coverFocalY: item.focalY ?? project.coverFocalY,
      coverZoom: item.zoom ?? project.coverZoom,
      coverCrop: item.crop ?? project.coverCrop,
    });
    setEditorNotice('Updated draft cover image & framing from gallery asset (Save Draft or Publish Live to publish).');
  };

  const handleAddNewProject = () => {
    const targetDomainId = activeCatId || domainCategories[0]?.id || 'brand-campaigns';
    const cat = domainCategories.find((c) => c.id === targetDomainId);
    const count = siteData.caseStudies.filter((p) => p.categoryId === targetDomainId).length + 1;
    const newId = `project-${Date.now()}`;
    const newProj: CaseStudy = {
      id: newId,
      categoryId: targetDomainId,
      categoryLabel: cat?.label || 'Brand & Campaigns',
      sector: 'Strategic Innovation',
      projectType: 'client',
      statusLabel: 'CLIENT PROJECT',
      featured: false,
      projectFacts: {
        sector: 'Strategic Innovation',
        status: 'CLIENT PROJECT',
        region: 'Malaysia',
      },
      deliverables: [],
      proofPoints: [],
      index: count < 10 ? `0${count}` : `${count}`,
      total: count < 10 ? `0${count}` : `${count}`,
      title: 'New Client Engagement',
      subtitle:
        'End-to-end brand strategy, creative production and practical business execution.',
      coverImage: '/assets/work/luxury-fragrance.webp',
      posterUrl: '/assets/work/luxury-fragrance.webp',
      coverFit: 'cover',
      coverFocalPoint: 'center',
      thumbnails: ['/assets/work/luxury-fragrance.webp'],
      gallery: [
        {
          id: 'media-0',
          url: '/assets/work/luxury-fragrance.webp',
          type: 'image',
          aspectRatio: '4:3',
          fit: 'cover',
          focalPoint: 'center',
          alt: 'Campaign visual',
          caption: 'Hero campaign visual',
          poster: '/assets/work/luxury-fragrance.webp',
          published: true,
          approvedForPublic: true,
          sortOrder: 0,
        },
      ],
      challenge:
        'Clarify positioning and strengthen customer confidence across key digital touchpoints.',
      approach:
        'Unite strategy-led brand messaging with disciplined creative and operational execution.',
      execution:
        'Multi-platform campaign kit, editorial collateral and digital presentation assets.',
      outcome:
        'Stronger commercial credibility and a clearer customer pathway from discovery to enquiry.',
      tags: ['Brand Strategy', 'Creative Direction'],
      hasVideo: false,
    };
    addCaseStudy(newProj);
    setSelectedProjectId(newId);
    setProjectSubTab('media');
  };

  const moveProject = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= filteredProjects.length) return;

    const all = [...siteData.caseStudies];
    const itemA = filteredProjects[index];
    const itemB = filteredProjects[targetIdx];
    const posA = all.findIndex((p) => p.id === itemA.id);
    const posB = all.findIndex((p) => p.id === itemB.id);
    if (posA !== -1 && posB !== -1) {
      all[posA] = itemB;
      all[posB] = itemA;
      updateCaseStudies(all);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {/* Category Tabs Pill Bar */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-3">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <FolderKanban className="size-3.5 text-[#2563EB]" />
            <span>
              {mode === 'case-studies' ? 'Case Studies & Dossiers' : '05 · Selected Work Manager'}
            </span>
          </h3>
          <span className="text-[10px] text-[#94A3B8] font-mono">
            {siteData.caseStudies.length} Projects Total
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
          {domainCategories.map((cat) => {
            const count = siteData.caseStudies.filter((p) => p.categoryId === cat.id).length;
            const isSelected = activeCatId === cat.id && !searchQuery.trim();
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCatId(cat.id);
                  setSearchQuery('');
                  setSelectedProjectId(null);
                  setDeleteConfirmId(null);
                  setEditorNotice(null);
                }}
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'bg-black/30 text-white/60 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="truncate">{cat.shortLabel || cat.label}</span>
                <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[9px] font-mono ml-1 shrink-0">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main View: Projects List vs Selected Project 3-Tab Editor */}
      {!activeProject ? (
        <div className="space-y-4">
          <DeviceLayoutControl
            title="Section 05 Selected Work Layout by Device"
            value={siteData.config.selectedWorkLayout}
            onChange={(next) => updateConfig({ selectedWorkLayout: next })}
            showMobileLayout={true}
            showTabletColumns={true}
            showLaptopColumns={true}
          />

          {(() => {
            const existingIds = new Set(siteData.caseStudies.map((cs) => cs.id));
            const missingInCategory = CASE_STUDIES.filter(
              (cs) => cs.categoryId === activeCatId && !existingIds.has(cs.id)
            );
            const missingAll = CASE_STUDIES.filter((cs) => !existingIds.has(cs.id));
            if (missingAll.length === 0) return null;
            return (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-200 leading-snug">
                  {missingInCategory.length > 0
                    ? `${missingInCategory.length} new client(s) ready in this category (${missingInCategory.map((m) => m.title).join(', ')}).`
                    : `${missingAll.length} new client(s) added in codebase.`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    updateCaseStudies([...siteData.caseStudies, ...missingAll]);
                    setEditorNotice(`Added ${missingAll.length} new client project(s). Click "Publish Live" to save.`);
                  }}
                  className="shrink-0 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-black transition cursor-pointer"
                >
                  Import +{missingAll.length}
                </button>
              </div>
            );
          })()}

          {/* Search & Quick Filters */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
            <div className="relative flex-1 min-w-0 max-w-sm">
              <Search className="size-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search across all client profiles..."
                aria-label="Search client projects"
                className="w-full rounded-lg border border-white/10 bg-[#161B22] pl-8 pr-3 py-2 min-h-[38px] text-xs text-white placeholder-white/35 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'video', label: 'Video' },
                  { id: 'featured', label: 'Featured' },
                  { id: 'needs-media', label: 'Missing Cover' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQuickFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    quickFilter === f.id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#161B22] text-white/60 hover:text-white border border-white/10'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              {searchQuery.trim()
                ? `Search Results (${filteredProjects.length})`
                : `${siteData.workCategories.find((c) => c.id === activeCatId)?.label || 'Projects'} (${filteredProjects.length})`}
            </h4>
            <button
              type="button"
              onClick={handleAddNewProject}
              className="flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
            >
              <Plus className="size-3.5" />
              Add Project
            </button>
          </div>

          <div className="space-y-2.5">
            {filteredProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#161B22]/60 p-6 text-center text-xs text-[#94A3B8]">
                No client profiles match your current filter.
              </div>
            ) : (
              filteredProjects.map((proj, idx) => {
                const listCoverUrl = getResolvedCardCoverUrl(proj);
                const hasCompleteDossier = Boolean(
                  proj.challenge?.trim() &&
                    proj.approach?.trim() &&
                    proj.execution?.trim() &&
                    proj.outcome?.trim()
                );
                const isSearchActive = Boolean(searchQuery.trim());
                return (
                  <div
                    key={proj.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#161B22] p-2.5 hover:border-white/20 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {listCoverUrl ? (
                        <img
                          src={listCoverUrl}
                          alt=""
                          className="size-12 rounded-lg object-cover border border-white/10 shrink-0 bg-black/40"
                        />
                      ) : (
                        <div className="size-12 rounded-lg border border-white/10 shrink-0 bg-[#0B0E14] flex items-center justify-center font-mono text-[9px] font-bold text-[#F97316]">
                          COVER
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-[#2563EB]">
                            {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                          </span>
                          <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded bg-white/5 text-[#94A3B8] truncate max-w-[110px]">
                            {resolvePublicStatusLabel(proj)}
                          </span>
                          {proj.featured && (
                            <span className="flex items-center gap-0.5 text-[9px] text-amber-300 bg-amber-500/10 px-1.5 py-0.2 rounded font-mono shrink-0">
                              <Star className="size-2.5" /> Featured
                            </span>
                          )}
                          {proj.hasVideo && (
                            <span className="flex items-center gap-0.5 text-[9px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded font-mono shrink-0">
                              <Video className="size-2.5" /> Video
                            </span>
                          )}
                          {hasCompleteDossier && (
                            <span className="hidden sm:inline-flex items-center gap-0.5 text-[9px] text-[#38BDF8] bg-[#2563EB]/15 px-1.5 py-0.2 rounded font-mono shrink-0">
                              Dossier Ready
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-white text-xs truncate mt-0.5">
                          {proj.title}
                        </p>
                        {isSearchActive && (
                          <p className="text-[10px] text-[#94A3B8] truncate">
                            {proj.categoryLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 ml-auto">
                      {!isSearchActive && quickFilter === 'all' && (
                        <>
                          <button
                            type="button"
                            title="Move Up"
                            disabled={idx === 0}
                            onClick={() => moveProject(idx, 'up')}
                            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-20 cursor-pointer"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Move Down"
                            disabled={idx === filteredProjects.length - 1}
                            onClick={() => moveProject(idx, 'down')}
                            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-20 cursor-pointer"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        title="Duplicate Project"
                        onClick={() => duplicateCaseStudy(proj.id)}
                        className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white cursor-pointer"
                      >
                        <Copy className="size-3.5" />
                      </button>

                      {deleteConfirmId === proj.id ? (
                        <div className="flex items-center gap-1 bg-red-950/80 border border-red-500/40 rounded px-1.5 py-0.5">
                          <span className="text-[10px] text-red-300">Delete?</span>
                          <button
                            type="button"
                            onClick={() => {
                              deleteCaseStudy(proj.id);
                              setDeleteConfirmId(null);
                            }}
                            className="text-[10px] bg-red-600 hover:bg-red-500 text-white font-bold px-1.5 py-0.5 rounded cursor-pointer"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(null)}
                            className="text-[10px] text-white/60 hover:text-white px-1 cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          title="Delete Project"
                          onClick={() => setDeleteConfirmId(proj.id)}
                          className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProjectId(proj.id);
                          setProjectSubTab(mode === 'case-studies' ? 'story' : 'media');
                          setDeleteConfirmId(null);
                          setEditorNotice(null);
                        }}
                        className="flex items-center gap-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white ml-1 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* Streamlined 3-Tab Project Profile Editor */
        <div className="space-y-4">
          {/* Top Bar with Back Link */}
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <button
              type="button"
              onClick={() => setSelectedProjectId(null)}
              className="text-xs text-[#38BDF8] hover:underline flex items-center gap-1 cursor-pointer font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to Projects</span>
            </button>
            <span className="font-mono text-[11px] text-[#94A3B8] truncate max-w-[200px]">
              {activeProject.title}
            </span>
          </div>

          {/* Clean 3-Tab Navigation Bar */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/60 border border-white/10">
            <button
              type="button"
              onClick={() => setProjectSubTab('media')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                projectSubTab === 'media'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <ImageIcon className="size-3.5" />
              <span>Media</span>
            </button>

            <button
              type="button"
              onClick={() => setProjectSubTab('story')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                projectSubTab === 'story'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <FileText className="size-3.5" />
              <span>Story</span>
            </button>

            <button
              type="button"
              onClick={() => setProjectSubTab('dossier')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                projectSubTab === 'dossier'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <CheckCircle className="size-3.5" />
              <span>Dossier</span>
            </button>
          </div>

          {/* TAB 1: MEDIA & VISUALS */}
          {projectSubTab === 'media' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* 1. Dedicated Cover Visual with Interactive Focal Point, Zoom, Crop & Per-Device Overrides */}
              <CoverImageEditor
                label="Card Cover & Poster Visual (Desktop / Tablet / Mobile)"
                videoUrl={activeProject.videoUrl}
                defaultAspectRatios={{ laptop: '16:10', tablet: '16:10', mobile: '4:3' }}
                value={{
                  mediaUrl: activeProject.posterUrl || activeProject.coverImage || '',
                  aspectRatio: activeProject.coverAspectRatio || 'auto',
                  customAspectRatio: activeProject.coverCustomAspectRatio,
                  fit: activeProject.coverFit || 'cover',
                  focalPoint: activeProject.coverFocalPoint || 'center',
                  focalX: activeProject.coverFocalX,
                  focalY: activeProject.coverFocalY,
                  zoom: activeProject.coverZoom,
                  crop: activeProject.coverCrop,
                  responsiveMedia: activeProject.responsiveMedia,
                }}
                onChange={(next) => {
                  updateSingleCaseStudy(activeProject.id, {
                    coverImage: next.mediaUrl || activeProject.coverImage,
                    posterUrl: next.mediaUrl || activeProject.posterUrl,
                    coverAspectRatio: next.aspectRatio,
                    coverCustomAspectRatio: next.customAspectRatio,
                    coverFit: next.fit,
                    coverFocalPoint: next.focalPoint,
                    coverFocalX: next.focalX,
                    coverFocalY: next.focalY,
                    coverZoom: next.zoom,
                    coverCrop: next.crop,
                    responsiveMedia: next.responsiveMedia,
                  });
                }}
              />

              {/* 2. Video Playback Badge & Switch */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-3 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-white text-xs block">Video Playback Badge</span>
                  <span className="text-[11px] text-white/50">
                    Shows center play badge on 9:16 cards and opens video stream in theater modal
                  </span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs text-white shrink-0">
                  <input
                    type="checkbox"
                    checked={!!activeProject.hasVideo}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, {
                        hasVideo: e.target.checked,
                      })
                    }
                    className="size-4 rounded border-white/20 bg-black/50 text-[#2563EB] focus:ring-0 cursor-pointer"
                  />
                  <span>Active</span>
                </label>
              </div>

              {/* 3. Dedicated Project Showcase Video Stream */}
              {activeProject.hasVideo && (
                <div className="space-y-2 rounded-xl border border-[#2563EB]/40 bg-[#161B22] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                      <Video className="size-3.5" />
                      Showcase Video Stream (MP4, MOV, M4V, WebM, MKV · up to {MAX_VIDEO_UPLOAD_MB} MB)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateSingleCaseStudy(activeProject.id, {
                            videoUrl: '/assets/work/alzara-curry-reel.mp4',
                            hasVideo: true,
                          })
                        }
                        className="px-2 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-[10px] text-white font-medium transition cursor-pointer"
                      >
                        Alzara Reel
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSingleCaseStudy(activeProject.id, {
                            videoUrl: '/assets/nira-loop.mp4',
                            hasVideo: true,
                          })
                        }
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white/80 font-medium transition cursor-pointer"
                      >
                        SGS Reel
                      </button>
                      {activeProject.videoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSingleCaseStudy(activeProject.id, {
                              videoUrl: '',
                              hasVideo: false,
                            })
                          }
                          className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/30 text-[10px] text-red-300 font-medium transition cursor-pointer"
                        >
                          Remove Video
                        </button>
                      )}
                    </div>
                  </div>

                  <MediaControl
                    label="Showcase Video File or URL"
                    url={activeProject.videoUrl || ''}
                    mediaType="video"
                    fit="cover"
                    focalPoint="center"
                    aspectRatio="9:16"
                    posterUrl={activeProject.posterUrl || activeProject.coverImage}
                    allowVideo={true}
                    onVideoFileSelect={async (file) => {
                      // Skip cloning huge >20MB video files into browser IndexedDB memory
                      if (file.size <= 20 * 1024 * 1024) {
                        await saveProjectVideoBlob(activeProject.id, file).catch(() => {});
                      }
                    }}
                    onPosterChange={(posterUrl) =>
                      updateSingleCaseStudy(activeProject.id, {
                        posterUrl,
                        coverImage: posterUrl || activeProject.coverImage,
                      })
                    }
                    onChange={(patch) => {
                      const nextUrl = patch.url !== undefined ? patch.url : activeProject.videoUrl || '';
                      updateSingleCaseStudy(activeProject.id, {
                        videoUrl: nextUrl,
                        hasVideo: patch.url === '' ? false : true,
                      });
                    }}
                  />

                  {/* Interactive Video Frame Grabber & Thumbnail Picker */}
                  {activeProject.videoUrl && (
                    <div className="pt-2">
                      <VideoThumbnailPicker
                        videoUrl={activeProject.videoUrl}
                        currentPosterUrl={activeProject.posterUrl || activeProject.coverImage}
                        defaultAspectRatio={
                          !activeProject.coverAspectRatio || activeProject.coverAspectRatio === 'auto'
                            ? '9:16'
                            : activeProject.coverAspectRatio
                        }
                        customAspectRatio={activeProject.coverCustomAspectRatio}
                        onSelectPoster={(posterDataUrl) => {
                          const currentGall = getProjectGallery(activeProject);
                          const updatedGall = currentGall.map((item, idx) => {
                            if (idx === 0 && (item.type === 'video' || activeProject.hasVideo)) {
                              return { ...item, poster: posterDataUrl };
                            }
                            return item;
                          });
                          updateSingleCaseStudy(activeProject.id, {
                            posterUrl: posterDataUrl,
                            coverImage: posterDataUrl,
                            gallery: updatedGall,
                            thumbnails: updatedGall.map((g) => (g.type === 'video' ? (g.poster || g.url) : g.url)),
                          });
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Gallery Media Items */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                      Modal Gallery Assets ({getProjectGallery(activeProject).length})
                    </h4>
                    <p className="text-[11px] text-[#94A3B8]">
                      Configure media type, alt text, approval status, order and cover image.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addGalleryItem(activeProject)}
                    className="flex items-center gap-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    Add Media
                  </button>
                </div>

                {editorNotice && (
                  <div className="rounded bg-amber-500/10 border border-amber-500/30 p-2 text-xs text-amber-300 flex items-center justify-between">
                    <span>{editorNotice}</span>
                    <button
                      type="button"
                      onClick={() => setEditorNotice(null)}
                      className="text-amber-300 hover:text-white text-xs underline ml-2 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  {getProjectGallery(activeProject).map((item, gIdx) => {
                    const isAppScreenshot = item.type === 'application screenshot';
                    const isPublicItem = isGalleryItemPublic(item);
                    const isVideoKind = isVideoMediaItem(item);
                    return (
                      <div
                        key={item.id || gIdx}
                        className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-xs font-bold text-[#2563EB]">
                              Asset 0{gIdx + 1} · {item.type} ({item.aspectRatio || '16:9'})
                            </span>
                            {!isPublicItem && (
                              <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                                Hidden from Public
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSetAsCover(activeProject, item)}
                              className="px-2 py-1 rounded bg-white/10 hover:bg-[#2563EB] text-[10px] font-semibold text-white/90 hover:text-white transition cursor-pointer"
                            >
                              Set as Cover
                            </button>
                            <button
                              type="button"
                              title="Move Up"
                              disabled={gIdx === 0}
                              onClick={() => moveGalleryItem(activeProject, gIdx, 'up')}
                              className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-20 cursor-pointer"
                            >
                              <ArrowUp className="size-3" />
                            </button>
                            <button
                              type="button"
                              title="Move Down"
                              disabled={gIdx === getProjectGallery(activeProject).length - 1}
                              onClick={() => moveGalleryItem(activeProject, gIdx, 'down')}
                              className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-20 cursor-pointer"
                            >
                              <ArrowDown className="size-3" />
                            </button>
                            <button
                              type="button"
                              title="Delete Asset"
                              onClick={() => removeGalleryItem(activeProject, gIdx)}
                              className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 ml-1 cursor-pointer"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </div>

                        {/* Application Screenshot Redaction Warning */}
                        {isAppScreenshot && (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 flex items-start gap-2 text-[11px] text-amber-200 leading-snug">
                            <AlertTriangle className="size-4 text-amber-400 shrink-0 mt-0.5" />
                            <span>
                              Before publishing application screenshots, remove or redact credentials,
                              licence information, private contact details and confidential client data.
                            </span>
                          </div>
                        )}

                        {/* Media Kind, Alt Text & Approval Flags */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] text-white/60 mb-1">Media Type</label>
                            <select
                              value={item.type}
                              onChange={(e) => {
                                const nextType = e.target.value as GalleryMediaKind;
                                const gallery = [...getProjectGallery(activeProject)];
                                const switchingToApp =
                                  nextType === 'application screenshot' &&
                                  gallery[gIdx].type !== 'application screenshot';
                                gallery[gIdx] = {
                                  ...gallery[gIdx],
                                  type: nextType,
                                  ...(switchingToApp
                                    ? { published: false, approvedForPublic: false }
                                    : {}),
                                };
                                updateGallery(activeProject, gallery);
                              }}
                              className="w-full rounded bg-black/60 border border-white/10 px-2 py-1.5 text-xs text-white focus:outline-none cursor-pointer"
                            >
                              {GALLERY_MEDIA_KIND_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-white/60 mb-1">
                              Alt Text (SEO &amp; Screen Readers)
                            </label>
                            <input
                              type="text"
                              value={item.alt || ''}
                              onChange={(e) => {
                                const gallery = [...getProjectGallery(activeProject)];
                                gallery[gIdx] = {
                                  ...gallery[gIdx],
                                  alt: e.target.value,
                                };
                                updateGallery(activeProject, gallery);
                              }}
                              placeholder={`${activeProject.title} — Visual 0${gIdx + 1}`}
                              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[11px]">
                          <label className="flex items-center gap-2 cursor-pointer text-white/90">
                            <input
                              type="checkbox"
                              checked={item.published !== false}
                              onChange={(e) => {
                                const gallery = [...getProjectGallery(activeProject)];
                                gallery[gIdx] = {
                                  ...gallery[gIdx],
                                  published: e.target.checked,
                                };
                                updateGallery(activeProject, gallery);
                              }}
                              className="size-3.5 rounded border-white/20 bg-black/50 text-[#2563EB] cursor-pointer"
                            />
                            <span>Published</span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer text-white/90">
                            <input
                              type="checkbox"
                              checked={item.approvedForPublic !== false}
                              onChange={(e) => {
                                const gallery = [...getProjectGallery(activeProject)];
                                gallery[gIdx] = {
                                  ...gallery[gIdx],
                                  approvedForPublic: e.target.checked,
                                };
                                updateGallery(activeProject, gallery);
                              }}
                              className="size-3.5 rounded border-white/20 bg-black/50 text-emerald-500 cursor-pointer"
                            />
                            <span className="flex items-center gap-1">
                              <ShieldCheck className="size-3 text-emerald-400" />
                              Approved for Public
                            </span>
                          </label>
                        </div>

                        <MediaControl
                          label={`Gallery Asset 0${gIdx + 1}`}
                          url={item.url}
                          mediaType={item.type}
                          fit={item.fit || 'cover'}
                          focalPoint={item.focalPoint || 'center'}
                          aspectRatio={item.aspectRatio || '16:9'}
                          title={item.title ?? ''}
                          caption={item.caption ?? ''}
                          posterUrl={
                            item.poster || activeProject.posterUrl || getResolvedCardCoverUrl(activeProject)
                          }
                          responsiveMedia={item.responsiveMedia}
                          onResponsiveChange={(next) => {
                            const gallery = [...getProjectGallery(activeProject)];
                            gallery[gIdx] = {
                              ...gallery[gIdx],
                              responsiveMedia: next,
                            };
                            updateGallery(activeProject, gallery);
                          }}
                          onPosterChange={(poster) => {
                            const gallery = [...getProjectGallery(activeProject)];
                            gallery[gIdx] = {
                              ...gallery[gIdx],
                              poster,
                            };
                            updateGallery(activeProject, gallery);
                          }}
                          allowVideo={true}
                          onChange={(patch) => {
                            const gallery = [...getProjectGallery(activeProject)];
                            const nextType: GalleryMediaKind = patch.type || gallery[gIdx].type;
                            const updatedUrl = patch.url ?? gallery[gIdx].url;
                            const nextItem: GalleryMediaItem = {
                              ...gallery[gIdx],
                              ...patch,
                              type: nextType,
                              url: updatedUrl,
                              poster: nextType !== 'video'
                                ? updatedUrl
                                : gallery[gIdx].poster ||
                                  activeProject.posterUrl ||
                                  getResolvedCardCoverUrl(activeProject),
                            };
                            if (
                              nextType === 'application screenshot' &&
                              gallery[gIdx].type !== 'application screenshot'
                            ) {
                              nextItem.published = false;
                              nextItem.approvedForPublic = false;
                            }
                            gallery[gIdx] = nextItem;
                            updateGallery(activeProject, gallery);
                          }}
                        />

                        {/* Progressive Disclosure: Exact Crop, Zoom, Focal & Per-Device Image Override */}
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              const rowKey = item.id || `g-${gIdx}`;
                              setExpandedGalleryFramingId((curr) => (curr === rowKey ? null : rowKey));
                            }}
                            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            <Sliders className="size-3" />
                            <span>
                              {expandedGalleryFramingId === (item.id || `g-${gIdx}`)
                                ? 'Hide Advanced Crop, Zoom & Device Framing'
                                : 'Advanced Crop, Zoom & Device Framing'}
                            </span>
                          </button>

                          {expandedGalleryFramingId === (item.id || `g-${gIdx}`) && (
                            <div className="mt-2">
                              <CoverImageEditor
                                label={`Asset 0${gIdx + 1} Responsive Crop & Framing`}
                                videoUrl={isVideoKind ? item.url : undefined}
                                defaultAspectRatios={{ laptop: '16:9', tablet: '4:3', mobile: '4:3' }}
                                value={{
                                  mediaUrl: isVideoKind ? item.poster || '' : item.url,
                                  aspectRatio: item.aspectRatio || 'auto',
                                  customAspectRatio: item.customAspectRatio,
                                  fit: item.fit || 'cover',
                                  focalPoint: item.focalPoint || 'center',
                                  focalX: item.focalX,
                                  focalY: item.focalY,
                                  zoom: item.zoom,
                                  crop: item.crop,
                                  responsiveMedia: item.responsiveMedia,
                                }}
                                onChange={(next) => {
                                  const gallery = [...getProjectGallery(activeProject)];
                                  gallery[gIdx] = {
                                    ...gallery[gIdx],
                                    ...(isVideoKind
                                      ? { poster: next.mediaUrl }
                                      : { url: next.mediaUrl || gallery[gIdx].url, poster: next.mediaUrl }),
                                    aspectRatio: next.aspectRatio || gallery[gIdx].aspectRatio,
                                    customAspectRatio: next.customAspectRatio,
                                    fit: next.fit || gallery[gIdx].fit,
                                    focalPoint: next.focalPoint || gallery[gIdx].focalPoint,
                                    focalX: next.focalX,
                                    focalY: next.focalY,
                                    zoom: next.zoom,
                                    crop: next.crop,
                                    responsiveMedia: next.responsiveMedia,
                                  };
                                  updateGallery(activeProject, gallery);
                                }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PROJECT STORY */}
          {projectSubTab === 'story' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3.5">
                <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                  Project Identity & Overview
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Project Title</label>
                    <input
                      type="text"
                      value={activeProject.title}
                      onChange={(e) =>
                        updateSingleCaseStudy(activeProject.id, { title: e.target.value })
                      }
                      className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Industry Sector</label>
                    <input
                      type="text"
                      value={activeProject.sector}
                      onChange={(e) =>
                        updateSingleCaseStudy(activeProject.id, { sector: e.target.value })
                      }
                      placeholder="e.g. FMCG, Retail, Enterprise AI"
                      className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Domain Category</label>
                    <select
                      value={activeProject.categoryId}
                      onChange={(e) => {
                        const cat = domainCategories.find((c) => c.id === e.target.value);
                        updateSingleCaseStudy(activeProject.id, {
                          categoryId: e.target.value,
                          categoryLabel: cat?.label || activeProject.categoryLabel,
                        });
                      }}
                      className="w-full rounded bg-black/60 border border-white/10 px-2 py-1.5 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      {domainCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1">Work Type</label>
                    <select
                      value={activeProject.projectType || 'client'}
                      onChange={(e) =>
                        updateSingleCaseStudy(activeProject.id, {
                          projectType: e.target.value === 'capability' ? 'capability' : 'client',
                        })
                      }
                      className="w-full rounded bg-black/60 border border-white/10 px-2 py-1.5 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="client">Client Engagement</option>
                      <option value="capability">Capability Showcase</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-white/60 mb-1">Controlled Status Label</label>
                  <select
                    value={resolvePublicStatusLabel(activeProject)}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, {
                        statusLabel: e.target.value,
                      })
                    }
                    className="w-full rounded bg-black/60 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {CONTROLLED_PROJECT_STATUSES.map((statusOption) => (
                      <option key={statusOption} value={statusOption}>
                        {statusOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-white/60 mb-1">Subtitle / Strategic Brief</label>
                  <textarea
                    rows={2}
                    value={activeProject.subtitle}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, { subtitle: e.target.value })
                    }
                    placeholder="Short summary displayed under title..."
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {/* Challenge & Approach */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3.5">
                <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                  Strategic Case Study Foundations
                </h4>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    The Challenge
                  </label>
                  <textarea
                    rows={3}
                    value={activeProject.challenge}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, { challenge: e.target.value })
                    }
                    placeholder="Client's commercial hurdle or market barrier..."
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    Our Approach
                  </label>
                  <textarea
                    rows={3}
                    value={activeProject.approach}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, { approach: e.target.value })
                    }
                    placeholder="SGS strategic angle, methodology, and creative intelligence..."
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DELIVERABLES & DOSSIER */}
          {projectSubTab === 'dossier' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3.5">
                <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                  Execution & Commercial Results
                </h4>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    The Execution
                  </label>
                  <textarea
                    rows={3}
                    value={activeProject.execution}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, { execution: e.target.value })
                    }
                    placeholder="Deliverables produced: media kits, packaging, AI systems, OOH..."
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    The Outcome
                  </label>
                  <textarea
                    rows={3}
                    value={activeProject.outcome}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, { outcome: e.target.value })
                    }
                    placeholder="Documented business value and practical outcomes..."
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {/* Project Facts Sidebar Fields */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
                <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                  Project Facts (Modal Sidebar)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      { key: 'client', label: 'Client', placeholder: 'e.g. Biho Food' },
                      { key: 'sector', label: 'Sector', placeholder: 'e.g. FMCG' },
                      { key: 'scope', label: 'Scope', placeholder: 'e.g. Festive Campaigns' },
                      { key: 'status', label: 'Status', placeholder: 'e.g. Client Project' },
                      { key: 'region', label: 'Region', placeholder: 'e.g. Malaysia' },
                      { key: 'year', label: 'Year', placeholder: 'e.g. 2025' },
                    ] as Array<{ key: keyof ProjectFacts; label: string; placeholder: string }>
                  ).map((field) => (
                    <div key={field.key}>
                      <label className="block text-[11px] text-white/60 mb-1">{field.label}</label>
                      <input
                        type="text"
                        value={activeProject.projectFacts?.[field.key] || ''}
                        onChange={(e) =>
                          updateSingleCaseStudy(activeProject.id, {
                            projectFacts: {
                              ...(activeProject.projectFacts || {}),
                              [field.key]: e.target.value,
                            },
                          })
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* What We Delivered Checklist */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                    What We Delivered ({(activeProject.deliverables || []).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateSingleCaseStudy(activeProject.id, {
                        deliverables: [...(activeProject.deliverables || []), ''],
                      })
                    }
                    className="flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    <Plus className="size-3" />
                    Add Deliverable
                  </button>
                </div>
                <div className="space-y-2">
                  {(activeProject.deliverables || []).map((deliv, dIdx) => (
                    <div key={dIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={deliv}
                        onChange={(e) => {
                          const next = [...(activeProject.deliverables || [])];
                          next[dIdx] = e.target.value;
                          updateSingleCaseStudy(activeProject.id, { deliverables: next });
                        }}
                        placeholder={`Deliverable ${dIdx + 1}`}
                        className="flex-1 rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={`Remove deliverable ${dIdx + 1}`}
                        onClick={() =>
                          updateSingleCaseStudy(activeProject.id, {
                            deliverables: (activeProject.deliverables || []).filter(
                              (_, i) => i !== dIdx
                            ),
                          })
                        }
                        className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Context & Proof Points */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                    Key Context &amp; Proof ({(activeProject.proofPoints || []).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateSingleCaseStudy(activeProject.id, {
                        proofPoints: [...(activeProject.proofPoints || []), ''],
                      })
                    }
                    className="flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    <Plus className="size-3" />
                    Add Proof Point
                  </button>
                </div>
                <div className="space-y-2">
                  {(activeProject.proofPoints || []).map((point, pIdx) => (
                    <div key={pIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={point}
                        onChange={(e) => {
                          const next = [...(activeProject.proofPoints || [])];
                          next[pIdx] = e.target.value;
                          updateSingleCaseStudy(activeProject.id, { proofPoints: next });
                        }}
                        placeholder={`Factual context note ${pIdx + 1}`}
                        className="flex-1 rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={`Remove proof point ${pIdx + 1}`}
                        onClick={() =>
                          updateSingleCaseStudy(activeProject.id, {
                            proofPoints: (activeProject.proofPoints || []).filter(
                              (_, i) => i !== pIdx
                            ),
                          })
                        }
                        className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Approved Client Testimonial */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                      Approved Client Testimonial
                    </h4>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">Only publish a quotation with the client’s explicit approval.</p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-white/80">
                    <input
                      type="checkbox"
                      checked={Boolean(activeProject.testimonial?.approvedForPublic)}
                      onChange={(e) => updateSingleCaseStudy(activeProject.id, {
                        testimonial: {
                          quote: activeProject.testimonial?.quote || '',
                          author: activeProject.testimonial?.author || '',
                          role: activeProject.testimonial?.role || '',
                          approvedForPublic: e.target.checked,
                        },
                      })}
                    />
                    Approved for public use
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={activeProject.testimonial?.quote || ''}
                  onChange={(e) => updateSingleCaseStudy(activeProject.id, {
                    testimonial: {
                      quote: e.target.value,
                      author: activeProject.testimonial?.author || '',
                      role: activeProject.testimonial?.role || '',
                      approvedForPublic: Boolean(activeProject.testimonial?.approvedForPublic),
                    },
                  })}
                  placeholder="Exact client-approved quotation"
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={activeProject.testimonial?.author || ''}
                    onChange={(e) => updateSingleCaseStudy(activeProject.id, {
                      testimonial: {
                        quote: activeProject.testimonial?.quote || '',
                        author: e.target.value,
                        role: activeProject.testimonial?.role || '',
                        approvedForPublic: Boolean(activeProject.testimonial?.approvedForPublic),
                      },
                    })}
                    placeholder="Client name"
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={activeProject.testimonial?.role || ''}
                    onChange={(e) => updateSingleCaseStudy(activeProject.id, {
                      testimonial: {
                        quote: activeProject.testimonial?.quote || '',
                        author: activeProject.testimonial?.author || '',
                        role: e.target.value,
                        approvedForPublic: Boolean(activeProject.testimonial?.approvedForPublic),
                      },
                    })}
                    placeholder="Role / Company"
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {/* Tags & Meta */}
              <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3.5">
                <h4 className="font-display font-bold text-white text-xs uppercase tracking-wider">
                  Strategic Tags & Navigation Index
                </h4>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    Tags (Comma Separated)
                  </label>
                  <input
                    type="text"
                    value={activeProject.tags.join(', ')}
                    onChange={(e) =>
                      updateSingleCaseStudy(activeProject.id, {
                        tags: e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Brand Strategy, Video Production, AI Systems"
                    className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                  {/* Live Chips Preview */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {activeProject.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-white/80"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/5">
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Index String</label>
                    <input
                      type="text"
                      value={activeProject.index}
                      onChange={(e) =>
                        updateSingleCaseStudy(activeProject.id, { index: e.target.value })
                      }
                      className="w-full rounded bg-black/50 border border-white/10 px-2 py-1 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Total String</label>
                    <input
                      type="text"
                      value={activeProject.total}
                      onChange={(e) =>
                        updateSingleCaseStudy(activeProject.id, { total: e.target.value })
                      }
                      className="w-full rounded bg-black/50 border border-white/10 px-2 py-1 text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Finalize Button */}
          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setSelectedProjectId(null)}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-bold text-white shadow-md transition cursor-pointer ml-auto"
            >
              <CheckCircle className="size-3.5" />
              <span>Finalize & Close Profile</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
