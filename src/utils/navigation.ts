/**
 * Central internal navigation & hash/route management utility.
 * Accounts dynamically for sticky header height, respects prefers-reduced-motion,
 * avoids page reloads, and prevents competing browser scroll-smooth overrides.
 */

export type AdminRoute =
  | '/admin'
  | '/admin/dashboard'
  | '/admin/enquiries'
  | '/admin/content'
  | '/admin/portfolio'
  | '/admin/showreel'
  | '/admin/media';

export type PublicRoute =
  | '/'
  | '/privacy'
  | '/services/brand-strategy-malaysia'
  | '/services/ai-business-applications-malaysia'
  | '/industries/sewerage-engineering'
  | '/insights/practical-ai-systems-for-malaysian-smes'
  | `/work/${string}`;

export type SupportedRoute = PublicRoute | AdminRoute;

const ADMIN_ROUTE_SET = new Set<string>([
  '/admin',
  '/admin/dashboard',
  '/admin/enquiries',
  '/admin/content',
  '/admin/portfolio',
  '/admin/showreel',
  '/admin/media',
]);

export function isAdminRoutePath(pathname?: string): boolean {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  return clean === '/admin' || clean.startsWith('/admin/');
}

const SECTION_TOP_TARGETS = new Set(['home', 'top', '#home', '#top', '']);

export function normalizeAppRoute(pathname?: string): SupportedRoute {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/privacy') return '/privacy';
  if (
    clean === '/services/brand-strategy-malaysia' ||
    clean === '/services/ai-business-applications-malaysia' ||
    clean === '/industries/sewerage-engineering' ||
    clean === '/insights/practical-ai-systems-for-malaysian-smes' ||
    /^\/work\/[a-z0-9-]+$/.test(clean)
  ) {
    return clean as PublicRoute;
  }
  if (ADMIN_ROUTE_SET.has(clean)) return clean as AdminRoute;
  if (clean.startsWith('/admin/')) return '/admin/dashboard';
  return '/';
}

export function normalizeSectionTarget(hrefOrId: string): string {
  const trimmed = (hrefOrId || '').trim();
  if (!trimmed || trimmed === '/' || trimmed === '/#top' || trimmed === '/#home') {
    return 'top';
  }
  const hashIdx = trimmed.indexOf('#');
  const raw = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : trimmed;
  if (!raw || raw === 'top' || raw === 'home') {
    return 'top';
  }
  return raw;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getStickyHeaderOffset(): number {
  if (typeof document === 'undefined') return 96;
  const header = document.querySelector('header');
  if (header) {
    const rect = header.getBoundingClientRect();
    if (rect.height > 0) {
      // Sticky header height + clean breathing clearance so headings never touch the nav border
      return Math.ceil(rect.height) + 12;
    }
  }
  return 96;
}

export interface ScrollToSectionOptions {
  /** Whether to push or replace browser URL history state */
  historyMode?: 'push' | 'replace' | 'none';
  /** Custom extra pixel clearance below sticky header */
  extraOffset?: number;
  /** Optional explicit smooth override (respects prefers-reduced-motion) */
  instant?: boolean;
}

export function updateUrlWithoutReload(
  nextUrl: string,
  historyMode: 'push' | 'replace' | 'none' = 'push'
): void {
  if (typeof window === 'undefined' || historyMode === 'none') return;
  try {
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (current === nextUrl) return;
    if (historyMode === 'replace') {
      window.history.replaceState(null, '', nextUrl);
    } else {
      window.history.pushState(null, '', nextUrl);
    }
  } catch {
    // Ignore history API restrictions in sandboxed iframes
  }
}

/**
 * Scrolls accurately to any supported homepage target (`#home`, `#top`, `#about`,
 * `#industries`, `#expertise`, `#nirae-ai`, `#our-work`, `#contact`, `#contact-enquiry-form`).
 * Returns true if the target was resolved and scrolled.
 */
export function scrollToSection(
  targetHrefOrId: string,
  options: ScrollToSectionOptions = {}
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const normalizedId = normalizeSectionTarget(targetHrefOrId);
  const behavior: ScrollBehavior =
    options.instant || prefersReducedMotion() ? 'auto' : 'smooth';
  const historyMode = options.historyMode ?? 'push';

  if (SECTION_TOP_TARGETS.has(normalizedId)) {
    const baseSearch = window.location.search || '';
    updateUrlWithoutReload(`/${baseSearch}`, historyMode);
    window.scrollTo({ top: 0, behavior });
    return true;
  }

  // Fallback support: #contact-enquiry-form falls back cleanly to #contact if not mounted yet
  let targetEl = document.getElementById(normalizedId);
  if (!targetEl && normalizedId === 'contact-enquiry-form') {
    targetEl = document.getElementById('contact');
  }

  if (!targetEl) {
    return false;
  }

  const headerOffset = getStickyHeaderOffset() + (options.extraOffset ?? 0);
  const rect = targetEl.getBoundingClientRect();
  const absoluteTop = Math.max(0, window.scrollY + rect.top - headerOffset);

  const hashFragment = `#${normalizedId}`;
  const baseSearch = window.location.search || '';
  updateUrlWithoutReload(`/${baseSearch}${hashFragment}`, historyMode);

  window.scrollTo({
    top: absoluteTop,
    behavior,
  });

  return true;
}
