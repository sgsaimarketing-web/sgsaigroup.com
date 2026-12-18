/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * SGS AI Group / SGS AI Marketing — Application Router
 * Strictly isolates Public Website routes (/, /privacy) from Lazy Admin CMS routes (/admin, /admin/*).
 */

import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { ContentProvider, useSiteContent } from './context/ContentContext.tsx';
import { PublicWebsite } from './public/PublicWebsite.tsx';
import { SEO_SETTINGS } from './data/siteContent.ts';
import {
  buildStructuredDataGraph,
  CANONICAL_ORIGIN,
  serializeJsonLd,
} from './utils/crawlerRenderer.ts';
import { initializeAnalyticsTags, trackPageView } from './utils/analytics.ts';
import { hydrateSupabaseFromRuntimeConfig } from './lib/supabase.ts';
import { getCaseStudySlug, getGrowthPage } from './data/growthPages.ts';
import {
  AdminRoute,
  isAdminRoutePath,
  normalizeAppRoute,
  scrollToSection,
  SupportedRoute,
  updateUrlWithoutReload,
} from './utils/navigation.ts';

const AdminPortalRouter = lazy(() =>
  import('./admin/AdminPortalRouter.tsx').then((m) => ({
    default: m.AdminPortalRouter,
  }))
);

function AppRouter() {
  const { siteData, closeEditor } = useSiteContent();

  const [currentRoute, setCurrentRoute] = useState<SupportedRoute>(() =>
    typeof window !== 'undefined' ? normalizeAppRoute(window.location.pathname) : '/'
  );
  const [analyticsRuntimeTick, setAnalyticsRuntimeTick] = useState(0);

  const navigateToHomeSection = useCallback(
    (href: string = '#top') => {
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
    },
    [currentRoute]
  );

  const handleNavigatePrivacy = useCallback(() => {
    setCurrentRoute('/privacy');
    updateUrlWithoutReload('/privacy', 'push');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleNavigateAdmin = useCallback(
    (route: AdminRoute, options?: { replace?: boolean; search?: string }) => {
      setCurrentRoute(route);
      const searchSuffix = options?.search || '';
      updateUrlWithoutReload(`${route}${searchSuffix}`, options?.replace ? 'replace' : 'push');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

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
      if (!isAdminRoutePath(nextRoute)) {
        trackPageView(window.location.pathname || '/', window.location.hash || '');
      }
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
    if (isAdminRoutePath(currentRoute)) return;
    initializeAnalyticsTags(siteData.analytics);
    if (typeof window !== 'undefined') {
      trackPageView(window.location.pathname || '/', window.location.hash || '');
    }
  }, [siteData.analytics, currentRoute, analyticsRuntimeTick]);

  // Keep CMS closed automatically whenever outside /admin* routes
  useEffect(() => {
    if (!isAdminRoutePath(currentRoute)) {
      closeEditor();
    }
  }, [currentRoute, closeEditor]);

  useEffect(() => {
    const isAdminRoute = isAdminRoutePath(currentRoute);
    const isPrivacyRoute = currentRoute === '/privacy';
    const growthPage = getGrowthPage(currentRoute);
    const caseStudySlug = getCaseStudySlug(currentRoute);
    const routeCaseStudy = caseStudySlug
      ? siteData.caseStudies.find((study) => study.id === caseStudySlug)
      : null;

    const homeTitle = siteData.seo?.title?.trim() || SEO_SETTINGS.title;
    const homeDescription = siteData.seo?.description?.trim() || SEO_SETTINGS.description;
    const title = isAdminRoute
      ? 'Private CMS Admin | SGS AI Marketing'
      : isPrivacyRoute
      ? 'Privacy Notice | SGS AI Marketing'
      : routeCaseStudy
      ? `${routeCaseStudy.title} | SGS AI Marketing Case Study`
      : growthPage
      ? `${growthPage.title} | SGS AI Marketing`
      : homeTitle;
    const description = isPrivacyRoute
      ? 'Privacy Notice for SGS AI Marketing (SA0658351-U) and SGS AI Group explaining how contact enquiry, WhatsApp, and email communications are handled.'
      : routeCaseStudy
      ? routeCaseStudy.subtitle
      : growthPage
      ? growthPage.description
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
    setMeta(
      'meta[name="robots"]',
      isAdminRoute ? 'noindex, nofollow, noarchive, nosnippet' : 'index, follow'
    );

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) {
      if (isAdminRoute) {
        canonicalEl.remove();
      } else {
        canonicalEl.setAttribute(
          'href',
          isPrivacyRoute
            ? `${CANONICAL_ORIGIN}/privacy`
            : currentRoute === '/'
            ? `${CANONICAL_ORIGIN}/`
            : `${CANONICAL_ORIGIN}${currentRoute}`
        );
      }
    } else if (!isAdminRoute) {
      const link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      link.setAttribute(
        'href',
        isPrivacyRoute
          ? `${CANONICAL_ORIGIN}/privacy`
          : currentRoute === '/'
          ? `${CANONICAL_ORIGIN}/`
          : `${CANONICAL_ORIGIN}${currentRoute}`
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
    if (isAdminRoutePath(currentRoute)) return;
    const revealElements = Array.from(document.querySelectorAll('.reveal')) as HTMLElement[];
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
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
  }, [currentRoute]);

  if (isAdminRoutePath(currentRoute)) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#070A11] text-white flex items-center justify-center px-4">
            <p className="text-sm text-[#94A3B8]">Loading administration workspace...</p>
          </div>
        }
      >
        <AdminPortalRouter
          currentRoute={currentRoute as AdminRoute}
          onNavigateAdmin={handleNavigateAdmin}
          onReturnToPublicSite={() => navigateToHomeSection('#top')}
        />
      </Suspense>
    );
  }

  return (
    <PublicWebsite
      currentRoute={currentRoute as import('./utils/navigation.ts').PublicRoute}
      onNavigateHomeSection={navigateToHomeSection}
      onNavigatePrivacy={handleNavigatePrivacy}
    />
  );
}

export default function App() {
  return (
    <ContentProvider>
      <AppRouter />
    </ContentProvider>
  );
}
