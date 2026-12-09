import type { AnalyticsConfig } from '../data/siteContent.ts';

export type ConsentChoice = 'granted' | 'denied';

export interface AttributionParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  gclid?: string;
  fbclid?: string;
  ttclid?: string;
  landing_path?: string;
}

const ATTRIBUTION_STORAGE_KEY = 'sgs_utm_attribution_v1';
const CONSENT_STORAGE_KEY = 'sgs_analytics_consent_v1';

const UTM_KEYS: Array<keyof AttributionParams> = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
  'ttclid',
];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const recentEvents = new Map<string, number>();
let initializedTagSignature = '';
let activeConfigSnapshot: AnalyticsConfig = {};
let lastTrackedPageLocation = '';
let runtimeGaMeasurementId = '';
let runtimeGtmContainerId = '';
let hasDispatchedConsentDefault = false;

export function isValidGa4Id(val?: string): boolean {
  return typeof val === 'string' && /^G-[A-Z0-9]{6,14}$/i.test(val.trim());
}

export function isValidGtmId(val?: string): boolean {
  return typeof val === 'string' && /^GTM-[A-Z0-9]{5,12}$/i.test(val.trim());
}

export function isValidGoogleAdsId(val?: string): boolean {
  return typeof val === 'string' && /^AW-[0-9]{6,14}$/i.test(val.trim());
}

function readEnvValue(key: string): string {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | boolean | undefined> }).env;
    const rawMeta = metaEnv?.[key];
    if (typeof rawMeta === 'string' && rawMeta.trim().length > 0) {
      return rawMeta.trim();
    }
  } catch {
    // ignore in non-Vite runtimes
  }
  try {
    if (typeof process !== 'undefined') {
      const rawProc = process.env?.[key];
      if (typeof rawProc === 'string' && rawProc.trim().length > 0) {
        return rawProc.trim();
      }
    }
  } catch {
    // ignore
  }
  return '';
}

function isProductionRuntime(): boolean {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | boolean | undefined> }).env;
    if (metaEnv) {
      if (metaEnv.MODE === 'production') {
        return true;
      }
      if (typeof metaEnv.PROD === 'boolean') {
        return metaEnv.PROD;
      }
    }
  } catch {
    // ignore
  }
  if (typeof process !== 'undefined' && process.env?.NODE_ENV) {
    return process.env.NODE_ENV !== 'development';
  }
  return true;
}

export function setRuntimeAnalyticsEnvConfig(config: {
  gaMeasurementId?: string;
  gtmContainerId?: string;
}): void {
  const ga = typeof config.gaMeasurementId === 'string' ? config.gaMeasurementId.trim() : '';
  const gtm = typeof config.gtmContainerId === 'string' ? config.gtmContainerId.trim() : '';
  runtimeGaMeasurementId = isValidGa4Id(ga) ? ga : '';
  runtimeGtmContainerId = isValidGtmId(gtm) ? gtm : '';
}

export function getRuntimeAnalyticsEnvConfig(): {
  gaMeasurementId: string;
  gtmContainerId: string;
} {
  return {
    gaMeasurementId: runtimeGaMeasurementId,
    gtmContainerId: runtimeGtmContainerId,
  };
}

function readViteGaMeasurementId(): string {
  const val =
    readEnvValue('VITE_GA_MEASUREMENT_ID') ||
    readEnvValue('GA_MEASUREMENT_ID') ||
    runtimeGaMeasurementId;
  return isValidGa4Id(val) ? val : '';
}

function readViteGtmContainerId(): string {
  const val =
    readEnvValue('VITE_GTM_CONTAINER_ID') ||
    readEnvValue('GTM_CONTAINER_ID') ||
    runtimeGtmContainerId;
  return isValidGtmId(val) ? val : '';
}

export function resolveAnalyticsConfigWithEnv(config?: AnalyticsConfig): AnalyticsConfig {
  const base: AnalyticsConfig = config ? { ...config } : {};

  // Strictly reject misconfigured GTM IDs supplied in ga4MeasurementId or vice versa
  if (!isValidGa4Id(base.ga4MeasurementId)) {
    const envGaId = readViteGaMeasurementId();
    base.ga4MeasurementId = envGaId;
  } else {
    base.ga4MeasurementId = base.ga4MeasurementId!.trim();
  }

  if (!isValidGtmId(base.gtmContainerId)) {
    const envGtmId = readViteGtmContainerId();
    base.gtmContainerId = envGtmId;
  } else {
    base.gtmContainerId = base.gtmContainerId!.trim();
  }

  if (!isValidGoogleAdsId(base.googleAdsId)) {
    base.googleAdsId = '';
  } else {
    base.googleAdsId = base.googleAdsId!.trim();
  }

  return base;
}

export function hasConfiguredTrackingTags(config?: AnalyticsConfig): boolean {
  const resolved = resolveAnalyticsConfigWithEnv(config);
  return (
    isValidGa4Id(resolved.ga4MeasurementId) ||
    isValidGtmId(resolved.gtmContainerId) ||
    isValidGoogleAdsId(resolved.googleAdsId)
  );
}

/**
 * Captures UTM parameters and ad click IDs into sessionStorage without storing any PII.
 */
export function captureAttributionFromUrl(): AttributionParams {
  if (typeof window === 'undefined') return {};

  let existing: AttributionParams = {};
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (raw) {
      existing = JSON.parse(raw) as AttributionParams;
    }
  } catch {
    existing = {};
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const next: AttributionParams = { ...existing };
    let updated = false;

    for (const key of UTM_KEYS) {
      const val = params.get(key)?.trim();
      if (val && val.length <= 120) {
        next[key] = val;
        updated = true;
      }
    }

    if (!next.landing_path) {
      next.landing_path = window.location.pathname || '/';
      updated = true;
    }

    if (updated) {
      window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return existing;
  }
}

export function getStoredAttribution(): AttributionParams {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AttributionParams) : {};
  } catch {
    return {};
  }
}

export function getStoredConsent(): ConsentChoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw === 'granted' || raw === 'denied') return raw;
  } catch {
    // ignore
  }
  return null;
}

function ensureGtagStub(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtagProxy(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
}

export function updateConsentState(choice: ConsentChoice): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    // ignore
  }

  ensureGtagStub();
  if (!hasDispatchedConsentDefault) {
    window.gtag?.('consent', 'default', {
      analytics_storage: choice,
      ad_storage: choice,
      ad_user_data: choice,
      ad_personalization: choice,
    });
    hasDispatchedConsentDefault = true;
  }
  window.gtag?.('consent', 'update', {
    analytics_storage: choice,
    ad_storage: choice,
    ad_user_data: choice,
    ad_personalization: choice,
  });

  if (choice === 'granted' && hasConfiguredTrackingTags(activeConfigSnapshot)) {
    initializeAnalyticsTags(activeConfigSnapshot);
  }
}

function appendScriptOnce(id: string, src: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(id)) return;
  const script = document.createElement('script');
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function prependGtmNoscriptOnce(gtmId: string): void {
  if (typeof document === 'undefined' || !document.body) return;
  const id = 'sgs-gtm-noscript';
  if (document.getElementById(id)) return;
  if (typeof document.createElement !== 'function') return;
  const noscript = document.createElement('noscript');
  noscript.id = id;
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`;
  iframe.height = '0';
  iframe.width = '0';
  iframe.style.display = 'none';
  iframe.style.visibility = 'hidden';
  noscript.appendChild(iframe);
  if (typeof document.body.prepend === 'function') {
    document.body.prepend(noscript);
  } else if (typeof document.body.appendChild === 'function') {
    document.body.appendChild(noscript);
  }
}

/**
 * Lazily initializes Google Tag Manager or GA4/Google Ads tags strictly in production
 * when valid measurement IDs exist, preferring GTM if both GTM and GA4 are present
 * to avoid duplicate page views.
 */
export function initializeAnalyticsTags(config?: AnalyticsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const resolved = resolveAnalyticsConfigWithEnv(config);
    activeConfigSnapshot = resolved;
    captureAttributionFromUrl();

    if (!hasConfiguredTrackingTags(resolved)) return;
    if (!isProductionRuntime()) return;

    const consentRequired = resolved.consentBannerEnabled !== false;
    const storedConsent = getStoredConsent();
    const effectiveConsent: ConsentChoice = consentRequired
      ? storedConsent || 'denied'
      : 'granted';

    ensureGtagStub();
    if (!hasDispatchedConsentDefault) {
      window.gtag?.('consent', 'default', {
        analytics_storage: effectiveConsent,
        ad_storage: effectiveConsent,
        ad_user_data: effectiveConsent,
        ad_personalization: effectiveConsent,
      });
      hasDispatchedConsentDefault = true;
    }

    const ga4Id = isValidGa4Id(resolved.ga4MeasurementId) ? resolved.ga4MeasurementId!.trim() : '';
    const adsId = isValidGoogleAdsId(resolved.googleAdsId) ? resolved.googleAdsId!.trim() : '';
    const gtmId = isValidGtmId(resolved.gtmContainerId) ? resolved.gtmContainerId!.trim() : '';

    const signature = `${ga4Id}|${adsId}|${gtmId}|${effectiveConsent}`;
    if (signature === initializedTagSignature) return;
    initializedTagSignature = signature;

    // Respect explicit denial or unconsented mode when consent banner is enabled
    if (consentRequired && effectiveConsent !== 'granted') {
      return;
    }

    if (gtmId) {
      window.dataLayer?.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      appendScriptOnce(
        'sgs-gtm-script',
        `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`
      );
      prependGtmNoscriptOnce(gtmId);
      // GTM manages downstream tags; do not also inject gtag.js for GA4 to prevent double page views.
      if (adsId) {
        window.gtag?.('config', adsId);
      }
      return;
    }

    const primaryGtagId = ga4Id || adsId;
    if (primaryGtagId) {
      window.gtag?.('js', new Date());
      appendScriptOnce(
        'sgs-gtag-script',
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGtagId)}`
      );
      if (ga4Id) {
        // Defer page_view to controlled deduplicated tracker so SPA route/hash changes stay accurate
        window.gtag?.('config', ga4Id, { send_page_view: false });
        trackPageView(window.location.pathname || '/', window.location.hash || '');
      }
      if (adsId) {
        window.gtag?.('config', adsId);
      }
    }
  } catch {
    // Analytics failure must never block website rendering
  }
}

export function trackPageView(pathname: string, hash = ''): boolean {
  if (typeof window === 'undefined' || !isProductionRuntime()) return false;
  if (!hasConfiguredTrackingTags(activeConfigSnapshot)) return false;

  const consentRequired = activeConfigSnapshot.consentBannerEnabled !== false;
  if (consentRequired && getStoredConsent() !== 'granted') {
    return false;
  }

  const normalizedPath = pathname || '/';
  const normalizedHash = hash || '';
  const fullLocation = `${normalizedPath}${normalizedHash}`;
  if (fullLocation === lastTrackedPageLocation) {
    return false;
  }
  lastTrackedPageLocation = fullLocation;

  try {
    ensureGtagStub();
    const payload = {
      page_path: normalizedPath,
      page_location: `${window.location.origin || ''}${fullLocation}`,
      page_title: typeof document !== 'undefined' ? document.title : '',
    };

    if (isValidGtmId(activeConfigSnapshot.gtmContainerId)) {
      window.dataLayer?.push({ event: 'virtual_page_view', ...payload });
    } else if (isValidGa4Id(activeConfigSnapshot.ga4MeasurementId)) {
      window.gtag?.('event', 'page_view', payload);
    }
    return true;
  } catch {
    return false;
  }
}

const committedLeadKeys = new Set<string>();
const BLOCKED_PII_KEYS = new Set<string>([
  'name',
  'full_name',
  'client_name',
  'company',
  'companyname',
  'company_name',
  'brandname',
  'brand_name',
  'email',
  'email_address',
  'phone',
  'telephone',
  'mobile',
  'phone_number',
  'phoneorwhatsapp',
  'phone_or_whatsapp',
  'whatsapp',
  'message',
  'enquiry_message',
  'brief',
  'service_brief',
  'notes',
  'project_brief',
  'companywebsite',
  'website',
  'url',
  'websiteurl',
  'website_url',
  'publicbrandurl',
  'public_brand_url',
  'challenge',
  'auditchallenge',
  'audit_challenge',
  'main_challenge',
  'outcome',
  'auditoutcome',
  'audit_outcome',
  'desiredoutcome',
  'desired_outcome',
  'desired_improvement',
]);

export type ConversionEventName =
  | 'discuss_project_click'
  | 'discover_nirae_click'
  | 'showreel_open'
  | 'showreel_video_select'
  | 'portfolio_tab_select'
  | 'case_study_open'
  | 'nirae_compliance_click'
  | 'enquiry_form_start'
  | 'enquiry_form_success'
  | 'enquiry_form_error'
  | 'hero_cta_click'
  | 'nirae_cta_click'
  | 'portfolio_tab_view'
  | 'portfolio_case_open'
  | 'portfolio_video_play'
  | 'whatsapp_click'
  | 'email_click'
  | 'complimentary_audit_click'
  | 'contact_form_submit_success'
  | 'contact_form_submit_error'
  | 'generate_lead'
  | 'brand_audit_cta_click'
  | 'brand_audit_form_started'
  | 'consultation_cta_click'
  | 'contact_brief_prepared'
  | 'whatsapp_enquiry_click'
  | 'email_enquiry_click'
  | 'showreel_play'
  | 'case_study_view'
  | 'select_work_category'
  | 'open_case_study'
  | 'play_portfolio_video'
  | 'click_similar_project';

/**
 * Strips any accidental PII keys from analytics payloads before dispatching.
 */
export function sanitizeAnalyticsParams(
  params: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params)) {
    if (BLOCKED_PII_KEYS.has(k.toLowerCase())) continue;
    clean[k] = v;
  }
  return clean;
}

/**
 * Tracks a deduplicated, strictly non-PII conversion or engagement event to dataLayer / GA4 / Ads.
 * Only `generate_lead` triggers Google Ads primary lead conversion firing.
 */
export function trackConversionEvent(
  eventName: ConversionEventName,
  params: Record<string, string | number | boolean> = {}
): boolean {
  if (typeof window === 'undefined' || !isProductionRuntime()) return false;

  if (!hasConfiguredTrackingTags(activeConfigSnapshot)) {
    return false;
  }

  const consentRequired = activeConfigSnapshot.consentBannerEnabled !== false;
  if (consentRequired && getStoredConsent() !== 'granted') {
    return false;
  }

  try {
    const cleanParams = sanitizeAnalyticsParams(params);
    const leadKey =
      eventName === 'generate_lead'
        ? String(cleanParams.enquiry_id || cleanParams.submission_ref || 'lead')
        : '';

    if (eventName === 'generate_lead' && committedLeadKeys.has(leadKey)) {
      return false;
    }

    const dedupeKey = `${eventName}:${
      cleanParams.enquiry_id ||
      cleanParams.cta_name ||
      cleanParams.placement ||
      cleanParams.project_slug ||
      cleanParams.project_id ||
      cleanParams.project_name ||
      cleanParams.portfolio_category ||
      cleanParams.category_name ||
      cleanParams.media_title ||
      cleanParams.service_category ||
      'global'
    }`;
    const now = Date.now();
    const prev = recentEvents.get(dedupeKey);
    if (prev && now - prev < 1500) {
      return false;
    }
    recentEvents.set(dedupeKey, now);
    if (eventName === 'generate_lead') {
      committedLeadKeys.add(leadKey);
    }

    const attribution = getStoredAttribution();
    const safePayload: Record<string, string | number | boolean> = {
      ...cleanParams,
      ...Object.fromEntries(
        Object.entries(attribution).filter(
          ([k, v]) => !BLOCKED_PII_KEYS.has(k.toLowerCase()) && typeof v === 'string' && v.length > 0
        )
      ),
    };

    ensureGtagStub();
    window.dataLayer?.push({ event: eventName, ...safePayload });
    window.gtag?.('event', eventName, safePayload);

    if (
      eventName === 'generate_lead' &&
      isValidGoogleAdsId(activeConfigSnapshot.googleAdsId) &&
      activeConfigSnapshot.googleAdsConversionLabel?.trim()
    ) {
      window.gtag?.('event', 'conversion', {
        send_to: `${activeConfigSnapshot.googleAdsId!.trim()}/${activeConfigSnapshot.googleAdsConversionLabel.trim()}`,
      });
    }

    return true;
  } catch {
    return false;
  }
}

export function resetAnalyticsDedupeForTests(): void {
  recentEvents.clear();
  committedLeadKeys.clear();
  initializedTagSignature = '';
  lastTrackedPageLocation = '';
  activeConfigSnapshot = {};
  runtimeGaMeasurementId = '';
  runtimeGtmContainerId = '';
  hasDispatchedConsentDefault = false;
}
