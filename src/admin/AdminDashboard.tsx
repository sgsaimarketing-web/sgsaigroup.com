import React, { useEffect, useMemo, useState, Suspense, lazy } from 'react';
import {
  FolderKanban,
  FileEdit,
  Film,
  Images,
  ArrowRight,
  RotateCcw,
  Download,
  History,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useSiteContent, type CmsVersionSummary } from '../context/ContentContext.tsx';
import { getSupabaseClient } from '../lib/supabase.ts';
import { isImageAssetUrl, isVideoAssetUrl } from '../utils/responsiveMedia.ts';
import type { AdminRoute } from '../utils/navigation.ts';
import type { AdminNavView } from './AdminLayout.tsx';

const ExportModal = lazy(() =>
  import('../components/editor/ExportModal.tsx').then((m) => ({ default: m.ExportModal }))
);

interface AdminDashboardProps {
  onNavigateAdmin: (route: AdminRoute, options?: { view?: AdminNavView }) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigateAdmin }) => {
  const {
    siteData,
    isDraft,
    lastSavedAt,
    storageBackend,
    syncWithCodebase,
    getVersionHistory,
    restoreVersionAsDraft,
  } = useSiteContent();
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [versions, setVersions] = useState<CmsVersionSummary[]>([]);
  const [versionNotice, setVersionNotice] = useState<string>('');
  const [restoringVersionId, setRestoringVersionId] = useState<number | null>(null);
  const [productionChecks, setProductionChecks] = useState<Record<string, boolean> | null>(null);
  const [productionCheckError, setProductionCheckError] = useState('');

  useEffect(() => {
    if (storageBackend !== 'supabase') return;
    void getVersionHistory().then(setVersions);
  }, [storageBackend, getVersionHistory]);

  useEffect(() => {
    if (storageBackend !== 'supabase') return;
    let cancelled = false;
    void (async () => {
      const supabase = getSupabaseClient();
      const { data } = await supabase?.auth.getSession() || { data: { session: null } };
      const token = data.session?.access_token;
      if (!token) return;
      try {
        const response = await fetch('/api/admin/diagnostics', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const payload = await response.json() as {
          checks?: Record<string, boolean>;
          error?: string;
        };
        if (cancelled) return;
        if (!response.ok || !payload.checks) {
          setProductionCheckError(payload.error || 'Production diagnostics are unavailable.');
          return;
        }
        setProductionChecks(payload.checks);
      } catch {
        if (!cancelled) setProductionCheckError('Production diagnostics are unavailable.');
      }
    })();
    return () => { cancelled = true; };
  }, [storageBackend]);

  const showreelVideoCount = useMemo(() => {
    const urls = new Set<string>();
    const heroVideo = siteData.hero.showreelVideo || siteData.hero.backgroundVideo;
    if (heroVideo && isVideoAssetUrl(heroVideo)) urls.add(heroVideo);
    (siteData.hero.showreelVideos || []).forEach((v) => {
      if (v.videoUrl && isVideoAssetUrl(v.videoUrl)) urls.add(v.videoUrl);
    });
    siteData.caseStudies.forEach((cs) => {
      if (cs.hasVideo && cs.videoUrl && isVideoAssetUrl(cs.videoUrl)) urls.add(cs.videoUrl);
    });
    return urls.size;
  }, [siteData]);

  const mediaAssetCount = useMemo(() => {
    const urls = new Set<string>();
    const collect = (val?: string) => {
      if (val && (isImageAssetUrl(val) || isVideoAssetUrl(val))) {
        urls.add(val.trim());
      }
    };
    collect(siteData.config.logoWhite);
    collect(siteData.config.logoDark);
    collect(siteData.config.heroImage);
    collect(siteData.hero.backgroundImage);
    collect(siteData.hero.backgroundVideo);
    collect(siteData.hero.showreelVideo);
    (siteData.hero.showreelVideos || []).forEach((v) => {
      collect(v.videoUrl);
      collect(v.posterUrl);
    });
    siteData.whoWeAre.cards.forEach((c) => collect(c.image));
    siteData.industries.items.forEach((i) => collect(i.image));
    siteData.caseStudies.forEach((cs) => {
      collect(cs.coverImage);
      collect(cs.posterUrl);
      collect(cs.videoUrl);
      (cs.thumbnails || []).forEach(collect);
      (cs.gallery || []).forEach((g) => {
        collect(g.url);
        collect(g.poster);
      });
    });
    return urls.size;
  }, [siteData]);

  const formattedLastPublished = lastSavedAt
    ? lastSavedAt.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Live codebase baseline';

  const statusCards = [
    {
      label: 'Published Portfolio Entries',
      value: String(siteData.caseStudies.length),
      detail: `${siteData.workCategories.filter((c) => c.id !== 'featured-work').length} portfolio categories`,
    },
    {
      label: 'Draft Changes',
      value: isDraft ? 'Unpublished Draft' : 'In Sync',
      detail: isDraft
        ? 'Local edits pending live publish'
        : 'All edits match published baseline',
    },
    {
      label: 'Showreel Videos',
      value: String(showreelVideoCount),
      detail: `${(siteData.hero.showreelVideos || []).length} custom reel entries`,
    },
    {
      label: 'Media Assets',
      value: String(mediaAssetCount),
      detail: 'Tracked images, posters, and videos',
    },
    {
      label: 'Last Published',
      value: formattedLastPublished,
      detail:
        storageBackend === 'supabase'
          ? 'Cloud database timestamp'
          : 'Local server persistence',
    },
    {
      label: 'Website Status',
      value: 'Public Online',
      detail:
        storageBackend === 'supabase'
          ? 'Supabase database & CDN active'
          : 'Local Node server persistence active',
    },
  ];

  const quickActions = [
    {
      title: 'Website Content',
      description: 'Edit Hero messaging, Who We Are, Industries, Expertise, Contact, and SEO settings.',
      route: '/admin/content' as AdminRoute,
      view: 'content' as AdminNavView,
      icon: FileEdit,
    },
    {
      title: 'Selected Work & Case Studies',
      description: 'Update portfolio cards, deliverables, project stories, posters, and case-study galleries.',
      route: '/admin/portfolio' as AdminRoute,
      view: 'work' as AdminNavView,
      icon: FolderKanban,
    },
    {
      title: 'Showreel Management',
      description: 'Upload reel videos, assign cover posters, reorder playlist tracks, and toggle visibility.',
      route: '/admin/showreel' as AdminRoute,
      view: 'showreel' as AdminNavView,
      icon: Film,
    },
    {
      title: 'Media Library',
      description: 'Browse existing assets, copy verified URLs, and upload validated images or videos.',
      route: '/admin/media' as AdminRoute,
      view: 'media' as AdminNavView,
      icon: Images,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
            CMS Overview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Dashboard
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8] max-w-2xl">
            Manage public website copy, portfolio projects, case studies, showreel videos, and media assets for SGS AI Marketing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isDraft && (
            <button
              type="button"
              onClick={() => {
                void syncWithCodebase();
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-3.5 py-2 min-h-[44px] text-sm font-medium text-amber-200 transition cursor-pointer"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Discard Draft &amp; Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 min-h-[44px] text-sm font-medium text-white transition cursor-pointer"
          >
            <Download className="size-4" aria-hidden="true" />
            <span>Export Backup</span>
          </button>
        </div>
      </div>

      {/* Status Summary Cards */}
      <section aria-label="Website status summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {statusCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-white/10 bg-[#10141D] p-5 space-y-1.5 min-w-0"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                {card.label}
              </p>
              <p className="text-xl font-bold text-white truncate">{card.value}</p>
              <p className="text-xs text-[#94A3B8]">{card.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Sections Navigation */}
      <section aria-label="Manage website sections" className="space-y-4">
        <h2 className="text-lg font-bold text-white">CMS Sections</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.title}
                type="button"
                onClick={() => onNavigateAdmin(action.route, { view: action.view })}
                className="group text-left rounded-xl border border-white/10 bg-[#10141D] hover:border-[#2563EB]/60 hover:bg-[#131926] p-5 transition flex items-start justify-between gap-4 cursor-pointer min-w-0"
              >
                <div className="space-y-2 min-w-0">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-white">
                    <Icon className="size-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
                    <span>{action.title}</span>
                  </div>
                  <p className="text-sm text-[#94A3B8] leading-relaxed">
                    {action.description}
                  </p>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 mt-1 text-[#94A3B8] group-hover:text-white group-hover:translate-x-0.5 transition"
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </section>

      {storageBackend === 'supabase' && (
        <section aria-label="Production readiness" className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">Production Readiness</h2>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10141D] p-5">
            {productionChecks ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {([
                  ['supabasePublic', 'Supabase public client'],
                  ['supabaseServer', 'Supabase server access'],
                  ['enquiryStore', 'Enquiry database'],
                  ['turnstile', 'Cloudflare Turnstile'],
                  ['resend', 'Resend notification'],
                  ['gtmEnvironment', 'GTM environment variable'],
                ] as Array<[string, string]>).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2.5">
                    <span className="text-sm text-[#CBD5E1]">{label}</span>
                    <span className={`text-xs font-bold ${productionChecks[key] ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {productionChecks[key] ? 'READY' : 'ACTION NEEDED'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#94A3B8]">{productionCheckError || 'Checking protected production services…'}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#93C5FD] hover:text-white">
                Search Console <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
              <a href="https://analytics.google.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#93C5FD] hover:text-white">
                Google Analytics <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      )}

      {storageBackend === 'supabase' && (
        <section aria-label="Publishing rollback history" className="space-y-4">
          <div className="flex items-center gap-2">
            <History className="size-4 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">Rollback History</h2>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10141D] overflow-hidden">
            {versions.length === 0 ? (
              <p className="p-5 text-sm text-[#94A3B8]">
                Rollback snapshots will appear here after the next live publish.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {versions.slice(0, 5).map((version) => (
                  <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {new Date(version.createdAt).toLocaleString()}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate">Saved by {version.createdBy}</p>
                    </div>
                    <button
                      type="button"
                      disabled={restoringVersionId !== null}
                      onClick={async () => {
                        setRestoringVersionId(version.id);
                        const result = await restoreVersionAsDraft(version.id);
                        setVersionNotice(result.message);
                        setRestoringVersionId(null);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 px-3.5 py-2 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      {restoringVersionId === version.id ? 'Restoring…' : 'Restore as Draft'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {versionNotice && (
            <p role="status" className="text-sm text-emerald-300">{versionNotice}</p>
          )}
        </section>
      )}

      {isExportOpen && (
        <Suspense fallback={null}>
          <ExportModal isOpen={isExportOpen} onClose={() => setIsExportOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
