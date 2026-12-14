/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Supabase Client Configuration for SGS AI Group CMS
 * Supports both Vite build-time env vars (Cloudflare Pages: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
 * and runtime config hydration from /api/public-config (AI Studio Secrets).
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { setRuntimeAnalyticsEnvConfig } from '../utils/analytics.ts';

export const SUPABASE_SITE_ROW_ID = 'live';
export const SUPABASE_DRAFT_ROW_ID = 'draft';
export const SUPABASE_MEDIA_BUCKET = 'cms-media';

export function normalizeSupabaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      /^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(parsed.hostname)
    ) {
      return parsed.origin;
    }
    if (parsed.protocol === 'https:' && parsed.hostname === 'supabase.com') {
      const match = parsed.pathname.match(/^\/dashboard\/project\/([a-z0-9-]+)/i);
      if (match?.[1]) {
        return `https://${match[1]}.supabase.co`;
      }
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

let runtimeUrl = normalizeSupabaseUrl(import.meta.env?.VITE_SUPABASE_URL as string | undefined);
let runtimeAnonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
let runtimeTurnstileSiteKey =
  (import.meta.env?.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';
let runtimeAnalyticsHydrated = Boolean(
  (import.meta.env?.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim() ||
    (import.meta.env?.VITE_GTM_CONTAINER_ID as string | undefined)?.trim()
);
let cachedClient: SupabaseClient | null = null;
let runtimeFetchPromise: Promise<boolean> | null = null;

function isValidSupabaseConfig(url: string, key: string): boolean {
  return Boolean(normalizeSupabaseUrl(url) && key);
}

export function isSupabaseConfigured(): boolean {
  return isValidSupabaseConfig(runtimeUrl, runtimeAnonKey);
}

export function getMissingSupabaseEnvVars(): string[] {
  const missing: string[] = [];
  if (!normalizeSupabaseUrl(runtimeUrl)) {
    missing.push('VITE_SUPABASE_URL');
  }
  if (!runtimeAnonKey) {
    missing.push('VITE_SUPABASE_ANON_KEY');
  }
  return missing;
}

export function getPublicTurnstileSiteKey(): string {
  return runtimeTurnstileSiteKey;
}

export function getSupabaseConfig(): { url: string; anonKey: string } {
  return { url: runtimeUrl, anonKey: runtimeAnonKey };
}

export async function hydrateSupabaseFromRuntimeConfig(): Promise<boolean> {
  if (isSupabaseConfigured() && runtimeTurnstileSiteKey && runtimeAnalyticsHydrated) {
    return true;
  }
  if (typeof window === 'undefined') {
    return isSupabaseConfigured();
  }
  if (runtimeFetchPromise) {
    return runtimeFetchPromise;
  }

  runtimeFetchPromise = (async () => {
    try {
      const res = await fetch('/api/public-config', { cache: 'no-store' });
      if (!res.ok) return isSupabaseConfigured();
      const json = await res.json();
      const url = normalizeSupabaseUrl(typeof json?.supabaseUrl === 'string' ? json.supabaseUrl : '');
      const key = typeof json?.supabaseAnonKey === 'string' ? json.supabaseAnonKey.trim() : '';
      const siteKey =
        typeof json?.turnstileSiteKey === 'string' ? json.turnstileSiteKey.trim() : '';
      const gaMeasurementId =
        typeof json?.gaMeasurementId === 'string' ? json.gaMeasurementId.trim() : '';
      const gtmContainerId =
        typeof json?.gtmContainerId === 'string' ? json.gtmContainerId.trim() : '';

      if (gaMeasurementId || gtmContainerId) {
        setRuntimeAnalyticsEnvConfig({ gaMeasurementId, gtmContainerId });
      }
      runtimeAnalyticsHydrated = true;

      if (siteKey && !runtimeTurnstileSiteKey) {
        runtimeTurnstileSiteKey = siteKey;
      }
      if (!isSupabaseConfigured() && isValidSupabaseConfig(url, key)) {
        runtimeUrl = url;
        runtimeAnonKey = key;
        cachedClient = null;
      }
      return isSupabaseConfigured();
    } catch {
      // Static host without /api/public-config
    }
    return isSupabaseConfigured();
  })();

  return runtimeFetchPromise;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(runtimeUrl, runtimeAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
