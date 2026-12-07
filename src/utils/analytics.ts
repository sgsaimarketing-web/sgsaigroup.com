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

export function isValidGa4Id(val?: string): boolean {
  return typeof val === 'string' && /^G-[A-Z0-9]{6,14}$/i.test(val.trim());
}

export function isValidGtmId(val?: string): boolean {
  return typeof val === 'string' && /^GTM-[A-Z0-9]{5,12}$/i.test(val.trim());
}

export function isValidGoogleAdsId(val?: string): boolean {
  return typeof val === 'string' && /^AW-[0-9]{6,14}$/i.test(val.trim());
}

function readViteGaMeasurementId(): string {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
    const rawMeta = metaEnv?.VITE_GA_MEASUREMENT_ID;
    if (typeof rawMeta === 'string' && isValidGa4Id(rawMeta)) {
      return rawMeta.trim();
    }
  } catch {
    // ignore in non-Vite runtimes
  }
  try {
    if (typeof process !== 'undefined') {
      const rawProc = process.env?.VITE_GA_MEASUREMENT_ID;
      if (typeof rawProc === 'string' && isValidGa4Id(rawProc)) {
        return rawProc.trim();
      }
    }
  } catch {
    // ignore
  }
  return '';
}

export function resolveAnalyticsConfigWithEnv(config?: AnalyticsConfig): AnalyticsConfig {
  const base: AnalyticsConfig = config ? { ...config } : {};
  if (!isValidGa4Id(base.ga4MeasurementId)) {
    const envGaId = readViteGaMeasurementId();
    if (envGaId) {
      base.ga4MeasurementId = envGaId;
    }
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
  if (typeof document === 'undefined') return;
  if (document.getElementById(id)) return;
  const script = document.createElement('script');
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

/**
 * Lazily initializes Google Tag Manager / GA4 / Google Ads tags only when configured
 * and aligned with Google Consent Mode v2.
 */
export function initializeAnalyticsTags(config?: AnalyticsConfig): void {
  if (typeof window === 'undefined') return;
  const resolved = resolveAnalyticsConfigWithEnv(config);
  activeConfigSnapshot = resolved;
  captureAttributionFromUrl();

  if (!hasConfiguredTrackingTags(resolved)) return;

  const consentRequired = resolved.consentBannerEnabled !== false;
  const storedConsent = getStoredConsent();
  const effectiveConsent: ConsentChoice = consentRequired
    ? storedConsent || 'denied'
    : 'granted';

  ensureGtagStub();
  window.gtag?.('consent', 'default', {
    analytics_storage: effectiveConsent,
    ad_storage: effectiveConsent,
    ad_user_data: effectiveConsent,
    ad_personalization: effectiveConsent,
  });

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
  }

  const primaryGtagId = ga4Id || adsId;
  if (primaryGtagId) {
    window.gtag?.('js', new Date());
    appendScriptOnce(
      'sgs-gtag-script',
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGtagId)}`
    );
    if (ga4Id) {
      window.gtag?.('config', ga4Id, { send_page_view: true });
    }
    if (adsId) {
      window.gtag?.('config', adsId);
    }
  }
}

const committedLeadKeys = new Set<string>();
const BLOCKED_PII_KEYS = new Set<string>([
  'name',
  'full_name',
  'company',
  'companyname',
  'company_name',
  'brandname',
  'brand_name',
  'email',
  'phone',
  'phoneorwhatsapp',
  'phone_or_whatsapp',
  'whatsapp',
  'message',
  'brief',
  'notes',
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
  if (typeof window === 'undefined') return false;

  if (!hasConfiguredTrackingTags(activeConfigSnapshot)) {
    return false;
  }

  const consentRequired = activeConfigSnapshot.consentBannerEnabled !== false;
  if (consentRequired && getStoredConsent() !== 'granted') {
    return false;
  }

  const cleanParams = sanitizeAnalyticsParams(params);
  const leadKey =
    eventName === 'generate_lead'
      ? String(cleanParams.enquiry_id || cleanParams.submission_ref || 'lead')
      : '';

  if (eventName === 'generate_lead' && committedLeadKeys.has(leadKey)) {
    return false;
  }

  const dedupeKey = `${eventName}:${cleanParams.enquiry_id || cleanParams.placement || cleanParams.project_id || cleanParams.project_name || cleanParams.category_name || cleanParams.media_title || cleanParams.service_category || 'global'}`;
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
}

export function resetAnalyticsDedupeForTests(): void {
  recentEvents.clear();
  committedLeadKeys.clear();
}

