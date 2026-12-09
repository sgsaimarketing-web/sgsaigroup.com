/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * SGS AI Group - Official Single-Page Experience
 * Recreating Approved Visual Master Mockup:
 * /public/assets/aistudio/SGS_AI_Group_Portfolio_Showcase_e406d3e2.png
 * With Private Visual Website Content & Design Editor (CMS)
 */

import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Header } from './components/Header.tsx';
import { Hero } from './components/Hero.tsx';
import { WhoWeAre } from './components/WhoWeAre.tsx';
import { Industries } from './components/Industries.tsx';
import { Expertise } from './components/Expertise.tsx';
import { SelectedWork } from './components/SelectedWork.tsx';
import { NiraeAi } from './components/NiraeAi.tsx';
import { Contact } from './components/Contact.tsx';
import { Footer } from './components/Footer.tsx';
import { ProjectModal } from './components/ProjectModal.tsx';
import { ShowreelModal } from './components/ShowreelModal.tsx';
import { ConsentBanner } from './components/ConsentBanner.tsx';
import { PrivacyNotice } from './components/PrivacyNotice.tsx';
import { ContentProvider, useSiteContent } from './context/ContentContext.tsx';
import { CaseStudy, SEO_SETTINGS } from './data/siteContent.ts';
import {
  buildStructuredDataGraph,
  CANONICAL_ORIGIN,
  serializeJsonLd,
} from './utils/crawlerRenderer.ts';
import {
  initializeAnalyticsTags,
  trackConversionEvent,
  trackPageView,
} from './utils/analytics.ts';
import { hydrateSupabaseFromRuntimeConfig } from './lib/supabase.ts';
import {
  normalizeAppRoute,
  scrollToSection,
  SupportedRoute,
  updateUrlWithoutReload,
} from './utils/navigation.ts';

const EditorToolbar = lazy(() =>
  import('./components/editor/EditorToolbar.tsx').then((m) => ({ default: m.EditorToolbar }))
);
const EditorDrawer = lazy(() =>
  import('./components/editor/EditorDrawer.tsx').then((m) => ({ default: m.EditorDrawer }))
);
const AdminLoginModal = lazy(() =>
  import('./components/editor/AdminLoginModal.tsx').then((m) => ({ default: m.AdminLoginModal }))
);

function WebsiteContent() {
  const {
    siteData,
    canUseEditor,
    isAuthorized,
    isEditorOpen,
    isPasscodeModalOpen,
    previewDevice,
    isDraft,
    syncWithCodebase,
    openEditor,
  } = useSiteContent();
  const [selectedProject, setSelectedProject] = useState<CaseStudy | null>(null);
  const [showShowreel, setShowShowreel] = useState<boolean>(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(true);
  const [activeWorkCategory, setActiveWorkCategory] = useState<string>('brand-campaigns');
  const [preselectedObjective, setPreselectedObjective] = useState<string>('Brand Strategy & Creative');
  const [preselectedBriefNote, setPreselectedBriefNote] = useState<string>('');
  const [preselectionVersion, setPreselectionVersion] = useState<number>(0);
  const [currentRoute, setCurrentRoute] = useState<SupportedRoute>(() =>
    typeof window !== 'undefined' ? normalizeAppRoute(window.location.pathname) : '/'
  );
  const [analyticsRuntimeTick, setAnalyticsRuntimeTick] = useState(0);
  const lastWorkTriggerRef = useRef<HTMLElement | null>(null);

  const navigateToHomeSection = (href: string = '#top') => {
    if (currentRoute !== '/') {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const normalizedHash =
        !href || href === '#top' || href === '#home' || href === '/' ? '' : href;
      setCurrentRoute('/');
      updateUrlWithoutReload(`/${search}${normalizedHash}`, 'push');
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            scrollToSection(href, { historyMode: 'none' });
          });
        });
      }
      return;
    }

    scrollToSection(href, { historyMode: 'push' });
  };

  const handleNavigatePrivacy = () => {
    setSelectedProject(null);
    setShowShowreel(false);
    setCurrentRoute('/privacy');
    updateUrlWithoutReload('/privacy', 'push');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleNavigateToWork = (categoryId?: string) => {
    if (categoryId) {
      setActiveWorkCategory(categoryId);
    }
    navigateToHomeSection('#our-work');
  };

  const handleNavigateToContact = (objective?: string, briefNote?: string) => {
    trackConversionEvent('consultation_cta_click', {
      placement: objective ? 'expertise_scope' : 'page_cta',
      service_category: objective || 'General Inquiry',
    });
    if (objective) {
      setPreselectedObjective(objective);
    }
    if (briefNote !== undefined) {
      setPreselectedBriefNote(briefNote);
    }
    if (objective || briefNote !== undefined) {
      setPreselectionVersion((prev) => prev + 1);
    }
    navigateToHomeSection('#contact-enquiry-form');
  };

  const handleDiscussSimilarProject = (project: CaseStudy) => {
    const categoryObjectiveMap: Record<string, string> = {
      'brand-campaigns': 'Brand Strategy & Creative',
      'packaging-experience': 'Brand Strategy & Creative',
      'company-assets': 'Brand Strategy & Creative',
      'websites-commerce': 'Websites & Digital Experiences',
      'ai-systems': 'AI Applications & Engineering',
    };
    const objective = categoryObjectiveMap[project.categoryId] || 'Brand Strategy & Creative';
    trackConversionEvent('click_similar_project', {
      placement: 'project_modal_cta',
      service_category: objective,
      project_id: project.id,
      project_name: project.title,
      project_category: project.categoryLabel,
    });
    trackConversionEvent('consultation_cta_click', {
      placement: 'project_modal_cta',
      service_category: objective,
      project_id: project.id,
    });
    lastWorkTriggerRef.current = null;
    setSelectedProject(null);
    setPreselectedObjective(objective);
    setPreselectedBriefNote(`Enquiring about a project similar to: ${project.title}`);
    setPreselectionVersion((prev) => prev + 1);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        navigateToHomeSection('#contact-enquiry-form');
      });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const nextRoute = normalizeAppRoute(window.location.pathname);
      setCurrentRoute(nextRoute);
      if (nextRoute === '/' && window.location.hash) {
        window.requestAnimationFrame(() => {
          scrollToSection(window.location.hash, { historyMode: 'none' });
        });
      }
      trackPageView(window.location.pathname || '/', window.location.hash || '');
    };

    const handleHashChange = () => {
      if (normalizeAppRoute(window.location.pathname) === '/' && window.location.hash) {
        scrollToSection(window.location.hash, { historyMode: 'none' });
        trackPageView('/', window.location.hash);
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);

    if (currentRoute === '/' && window.location.hash) {
      window.requestAnimationFrame(() => {
        scrollToSection(window.location.hash, { historyMode: 'none' });
      });
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [currentRoute]);

  useEffect(() => {
    let active = true;
    hydrateSupabaseFromRuntimeConfig()
      .then(() => {
        if (active) setAnalyticsRuntimeTick((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    initializeAnalyticsTags(siteData.analytics);
    if (typeof window !== 'undefined') {
      trackPageView(window.location.pathname || '/', window.location.hash || '');
    }
  }, [siteData.analytics, currentRoute, analyticsRuntimeTick]);

  useEffect(() => {
    const isAdminRoute = currentRoute === '/admin';
    const isPrivacyRoute = currentRoute === '/privacy';

    const homeTitle = siteData.seo?.title?.trim() || SEO_SETTINGS.title;
    const homeDescription = siteData.seo?.description?.trim() || SEO_SETTINGS.description;
    const title = isAdminRoute
      ? 'Private CMS Admin | SGS AI Marketing'
      : isPrivacyRoute
      ? 'Privacy Notice | SGS AI Marketing'
      : homeTitle;
    const description = isPrivacyRoute
      ? 'Privacy Notice for SGS AI Marketing (SA0658351-U) and SGS AI Group explaining how contact enquiry, WhatsApp, and email communications are handled.'
      : homeDescription;
    document.title = title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el && content) {
        el.setAttribute('content', content);
      }
    };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    setMeta('meta[name="robots"]', isAdminRoute ? 'noindex, nofollow' : 'index, follow');

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) {
      if (isAdminRoute) {
        canonicalEl.remove();
      } else {
        canonicalEl.setAttribute(
          'href',
          isPrivacyRoute ? `${CANONICAL_ORIGIN}/privacy` : `${CANONICAL_ORIGIN}/`
        );
      }
    } else if (!isAdminRoute) {
      const link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      link.setAttribute(
        'href',
        isPrivacyRoute ? `${CANONICAL_ORIGIN}/privacy` : `${CANONICAL_ORIGIN}/`
      );
      document.head.appendChild(link);
    }

    if (siteData.seo?.ogImage) {
      setMeta('meta[property="og:image"]', siteData.seo.ogImage);
      setMeta('meta[name="twitter:image"]', siteData.seo.ogImage);
    }

    let envVerification = '';
    try {
      const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
      envVerification = metaEnv?.VITE_GOOGLE_SITE_VERIFICATION?.trim() || '';
    } catch {
      envVerification = '';
    }
    const verificationCode =
      siteData.seo?.googleSiteVerification?.trim() || envVerification;
    if (verificationCode) {
      let verificationMeta = document.querySelector('meta[name="google-site-verification"]');
      if (!verificationMeta) {
        verificationMeta = document.createElement('meta');
        verificationMeta.setAttribute('name', 'google-site-verification');
        document.head.appendChild(verificationMeta);
      }
      verificationMeta.setAttribute('content', verificationCode);
    }

    const ldScript = document.querySelector('script[type="application/ld+json"]');
    if (ldScript && !isPrivacyRoute && !isAdminRoute) {
      ldScript.textContent = serializeJsonLd(buildStructuredDataGraph(siteData));
    }
  }, [siteData, currentRoute]);

  useEffect(() => {
    const revealElements = Array.from(document.querySelectorAll('.reveal')) as HTMLElement[];
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || isEditorOpen) {
      revealElements.forEach((el) => {
        el.dataset.revealed = 'true';
        el.classList.add('opacity-100', 'translate-y-0');
        el.classList.remove('opacity-0', 'translate-y-6');
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const targetEl = entry.target as HTMLElement;
            targetEl.dataset.revealed = 'true';
            targetEl.classList.add('opacity-100', 'translate-y-0');
            targetEl.classList.remove('opacity-0', 'translate-y-6');
            observer.unobserve(targetEl);
          }
        });
      },
      {
        threshold: 0.08,
        rootMargin: '0px 0px -40px 0px',
      }
    );

    revealElements.forEach((el) => {
      if (el.dataset.revealed === 'true') {
        el.classList.add('opacity-100', 'translate-y-0');
        el.classList.remove('opacity-0', 'translate-y-6');
        return;
      }
      el.classList.add('transition-all', 'duration-700', 'ease-out', 'opacity-0', 'translate-y-6');
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, [isEditorOpen, currentRoute]);

  const isSimulatedDevice =
    canUseEditor && isEditorOpen && (previewDevice === 'tablet' || previewDevice === 'mobile');

  return (
    <div
      className={`min-h-screen bg-white text-[#101318] antialiased selection:bg-[#2563EB]/20 selection:text-[#2563EB] ${
        canUseEditor && isEditorOpen ? 'pt-14' : ''
      }`}
    >
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 z-[120] rounded-full bg-[#2563EB] px-4 py-2 text-sm font-bold text-white shadow-xl focus:outline-none"
      >
        Skip to content
      </a>

      {/* Private Visual CMS Top Command Toolbar & Slide-out Drawer (Lazy-loaded for verified admins only) */}
      {canUseEditor && isEditorOpen && (
        <Suspense fallback={null}>
          <EditorToolbar
            onToggleDrawer={() => setIsDrawerOpen(!isDrawerOpen)}
            isDrawerOpen={isDrawerOpen}
          />
          <EditorDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
        </Suspense>
      )}

      {/* Lazy-loaded Admin Login Dialog (mounted strictly on /admin only) */}
      {isPasscodeModalOpen && currentRoute === '/admin' && !canUseEditor && (
        <Suspense fallback={null}>
          <AdminLoginModal />
        </Suspense>
      )}

      {/* Simulated Device Frame Container for Tablet & Mobile Previews */}
      <div
        className={
          isSimulatedDevice
            ? previewDevice === 'tablet'
              ? 'w-full max-w-[768px] mx-auto my-8 border-[10px] border-[#1E2430] rounded-[32px] shadow-2xl overflow-hidden bg-white ring-1 ring-white/10 transition-all duration-300'
              : 'w-full max-w-[390px] mx-auto my-8 border-[10px] border-[#1E2430] rounded-[40px] shadow-2xl overflow-hidden bg-white ring-1 ring-white/10 transition-all duration-300'
            : 'w-full'
        }
      >
        {/* Device Notch / Camera Indicator */}
        {isSimulatedDevice && (
          <div className="bg-[#1E2430] px-4 py-1.5 flex justify-between items-center text-[10px] font-mono text-white/50">
            <span>{previewDevice === 'tablet' ? 'Tablet Preview' : 'Mobile Preview'}</span>
            <div className="h-3 w-20 bg-black/60 rounded-full flex items-center justify-center">
              <div className="size-1.5 rounded-full bg-[#2563EB]/60 mr-1.5" />
              <div className="size-1 rounded-full bg-white/20" />
            </div>
            <span>{previewDevice === 'tablet' ? '768px' : '390px'}</span>
          </div>
        )}

        {currentRoute === '/privacy' ? (
          <PrivacyNotice onNavigateHome={navigateToHomeSection} />
        ) : (
          <>
            {/* Global Header */}
            <Header onNavigateSection={navigateToHomeSection} />

            {/* Main Content Area matching Approved Mockup Layout */}
            <main id="main-content">
              {/* 01 — Hero: Cinematic NIRAE AI Widescreen Teaser & Headlines */}
              <Hero
                onOpenShowreel={() => {
                  trackConversionEvent('showreel_open', { placement: 'hero_cta' });
                  trackConversionEvent('showreel_play', { placement: 'hero_cta' });
                  setShowShowreel(true);
                }}
                onNavigateSection={navigateToHomeSection}
                shouldPauseBackground={Boolean(showShowreel || selectedProject)}
              />

              {/* 02 — Who We Are: Master Company & Marketing Arm, 3 Disciplines + 3 Engagement Pathways */}
              <WhoWeAre />

              {/* 03 — Industries: Five Essential Sector Tracks with Horizontal Slider */}
              <Industries onSelectCategory={handleNavigateToWork} />

              {/* 04 — Our Expertise: All Six Core Categories in Clean Bento Grid */}
              <Expertise onExploreCategory={handleNavigateToWork} />

              {/* 05 — NIRAE AI: Practical Business Technology & Optical Clarity */}
              <NiraeAi
                onExploreSystems={() => handleNavigateToWork('ai-systems')}
                onRequestEarlyAccess={() =>
                  handleNavigateToContact(
                    'NIRAE Compliance',
                    'Requesting early-access information for NIRAE Compliance.'
                  )
                }
              />

              {/* 06 — Selected Work: Curated Editorial Showcase & Case Studies */}
              <SelectedWork
                activeCategory={activeWorkCategory}
                onCategoryChange={setActiveWorkCategory}
                onSelectProject={(project, triggerEl) => {
                  if (triggerEl) {
                    lastWorkTriggerRef.current = triggerEl;
                  } else if (
                    typeof document !== 'undefined' &&
                    document.activeElement instanceof HTMLElement
                  ) {
                    lastWorkTriggerRef.current = document.activeElement;
                  }
                  trackConversionEvent('case_study_open', {
                    project_id: project.id,
                    project_name: project.title,
                    project_category: project.categoryLabel,
                    project_status:
                      project.statusLabel ||
                      (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
                  });
                  trackConversionEvent('open_case_study', {
                    project_id: project.id,
                    project_name: project.title,
                    project_category: project.categoryLabel,
                    project_status:
                      project.statusLabel ||
                      (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
                  });
                  trackConversionEvent('portfolio_case_open', {
                    project_slug: project.id,
                    project_category: project.categoryId,
                  });
                  trackConversionEvent('case_study_view', {
                    project_id: project.id,
                    category_id: project.categoryId,
                  });
                  setSelectedProject(project);
                }}
                shouldPauseVideos={Boolean(selectedProject || showShowreel)}
              />

              {/* 07 — Contact: Verified Business Details & Direct Action Enquiry Form */}
              <Contact
                preselectedObjective={preselectedObjective}
                preselectedBriefNote={preselectedBriefNote}
                preselectionVersion={preselectionVersion}
                onNavigatePrivacy={handleNavigatePrivacy}
              />
            </main>

            {/* Footer */}
            <Footer
              onNavigatePrivacy={handleNavigatePrivacy}
              onNavigateSection={navigateToHomeSection}
            />
          </>
        )}
      </div>

      {/* Case Study Modal Popup matching Mockup Bottom Showcase Overlay */}
      <ProjectModal
        project={selectedProject}
        allProjects={siteData.caseStudies}
        activeCategory={activeWorkCategory}
        onClose={() => {
          setSelectedProject(null);
          const triggerEl = lastWorkTriggerRef.current;
          lastWorkTriggerRef.current = null;
          if (triggerEl && typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => triggerEl.focus());
          }
        }}
        onSelectProject={(project) => {
          trackConversionEvent('case_study_open', {
            project_id: project.id,
            project_name: project.title,
            project_category: project.categoryLabel,
            project_status: project.statusLabel || (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
          });
          trackConversionEvent('open_case_study', {
            project_id: project.id,
            project_name: project.title,
            project_category: project.categoryLabel,
            project_status: project.statusLabel || (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
          });
          trackConversionEvent('portfolio_case_open', {
            project_slug: project.id,
            project_category: project.categoryId,
          });
          setSelectedProject(project);
        }}
        onDiscussSimilar={handleDiscussSimilarProject}
      />

      {/* AI Showreel Teaser Modal */}
      <ShowreelModal
        isOpen={showShowreel}
        onClose={() => setShowShowreel(false)}
        onExploreWork={() => handleNavigateToWork()}
        onStartProject={() => handleNavigateToContact()}
      />

      {/* Floating Draft Indicator & 1-Click Sync to Live Site (Authorized Admins Only) */}
      {canUseEditor && isDraft && !isEditorOpen && (
        <aside
          aria-label="Draft mode notification"
          className="fixed bottom-5 right-5 z-[100] flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#0F1218]/95 px-3.5 py-2.5 text-xs text-white shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-amber-300">
            <span className="size-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="font-semibold">Unpublished Draft Active</span>
          </div>
          <button
            type="button"
            onClick={syncWithCodebase}
            className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-200 transition cursor-pointer"
            title="Discard local draft and reload official live site"
          >
            Sync to Live Site
          </button>
          <button
            type="button"
            onClick={() => openEditor('work')}
            className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-bold text-white transition cursor-pointer"
          >
            Open CMS
          </button>
        </aside>
      )}
      {/* Privacy-first Analytics Consent Bar (only shown if tracking tags are configured) */}
      <ConsentBanner />
    </div>
  );
}

export default function App() {
  return (
    <ContentProvider>
      <WebsiteContent />
    </ContentProvider>
  );
}
