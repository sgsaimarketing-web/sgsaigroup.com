import type { SiteData } from './src/data/contentSerializer.ts';
import {
  DEFAULT_CRAWLER_SITE_DATA,
  hydrateCrawlerSiteData,
  injectPrerenderedRootHtml,
  renderLlmsMarkdown,
  renderSitemapXml,
} from './src/utils/crawlerRenderer.ts';

interface AssetsBinding {
  fetch(input: Request | URL | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface LiveContentResult {
  siteData: SiteData;
  updatedAt: string | null;
  source: 'supabase' | 'default';
}

interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

const SUPABASE_FETCH_TIMEOUT_MS = 2500;
let cachedExtractedSupabaseConfig: PublicSupabaseConfig | null | undefined;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

function getDefaultEdgeCache(): Cache | null {
  try {
    const cfCaches = caches as unknown as { default?: Cache };
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}

function normalizeValidSupabaseOrigin(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      /^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(parsed.hostname)
    ) {
      return parsed.origin;
    }
  } catch {
    return '';
  }
  return '';
}

function isValidSupabaseJwt(rawKey: string | undefined): string {
  if (!rawKey) return '';
  const trimmed = rawKey.trim();
  if (/^eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function fetchTemplateIndexHtml(env: WorkerEnv, origin: string): Promise<string> {
  const res = await env.ASSETS.fetch(new Request(`${origin}/index.html`, { method: 'GET' }));
  if (!res.ok) {
    throw new Error(`Unable to load index.html template from ASSETS (${res.status})`);
  }
  return res.text();
}

async function resolvePublicSupabaseConfig(
  env: WorkerEnv,
  origin: string,
  templateHtml?: string
): Promise<PublicSupabaseConfig | null> {
  const envUrl = normalizeValidSupabaseOrigin(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
  const envKey = isValidSupabaseJwt(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY);
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }

  if (cachedExtractedSupabaseConfig !== undefined) {
    return cachedExtractedSupabaseConfig;
  }

  try {
    const html = templateHtml ?? (await fetchTemplateIndexHtml(env, origin));
    const scriptMatch = html.match(/<script[^>]+src=["'](\/assets\/index-[^"']+\.js)["'][^>]*>/i);
    if (!scriptMatch?.[1]) {
      cachedExtractedSupabaseConfig = null;
      return null;
    }

    const bundleRes = await env.ASSETS.fetch(new Request(`${origin}${scriptMatch[1]}`, { method: 'GET' }));
    if (!bundleRes.ok) {
      cachedExtractedSupabaseConfig = null;
      return null;
    }

    const bundleText = await bundleRes.text();
    const urlMatch = bundleText.match(/https:\/\/[a-z0-9-]+\.supabase\.co/);
    const keyMatch = bundleText.match(/eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}/);

    const extractedUrl = normalizeValidSupabaseOrigin(urlMatch?.[0]);
    const extractedKey = isValidSupabaseJwt(keyMatch?.[0]);

    if (extractedUrl && extractedKey) {
      cachedExtractedSupabaseConfig = { url: extractedUrl, anonKey: extractedKey };
      return cachedExtractedSupabaseConfig;
    }
  } catch {
    // Non-fatal: fall back cleanly to bundled defaults
  }

  cachedExtractedSupabaseConfig = null;
  return null;
}

async function loadLiveSiteContent(
  env: WorkerEnv,
  origin: string,
  templateHtml?: string
): Promise<LiveContentResult> {
  const config = await resolvePublicSupabaseConfig(env, origin, templateHtml);
  if (!config) {
    return { siteData: DEFAULT_CRAWLER_SITE_DATA, updatedAt: null, source: 'default' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);

  try {
    const endpoint = `${config.url}/rest/v1/site_content?id=eq.live&select=data,updated_at`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return { siteData: DEFAULT_CRAWLER_SITE_DATA, updatedAt: null, source: 'default' };
    }

    const rows = (await response.json()) as Array<{ data?: unknown; updated_at?: string | null }>;
    const liveRow = Array.isArray(rows) ? rows[0] : null;
    if (!liveRow?.data) {
      return { siteData: DEFAULT_CRAWLER_SITE_DATA, updatedAt: null, source: 'default' };
    }

    return {
      siteData: hydrateCrawlerSiteData(liveRow.data),
      updatedAt: typeof liveRow.updated_at === 'string' ? liveRow.updated_at : null,
      source: 'supabase',
    };
  } catch {
    return { siteData: DEFAULT_CRAWLER_SITE_DATA, updatedAt: null, source: 'default' };
  } finally {
    clearTimeout(timeout);
  }
}

function buildResponse(
  body: string | null,
  status: number,
  contentType: string,
  cacheControl: string,
  method: string,
  noIndex = false
): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set('Content-Type', contentType);
  headers.set('Cache-Control', cacheControl);
  if (noIndex) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return new Response(method === 'HEAD' ? null : body, { status, headers });
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();

    // Enforce canonical apex host (https://sgsaigroup.com) via permanent 301 redirect
    if (
      url.hostname.toLowerCase() === 'www.sgsaigroup.com' ||
      (url.protocol === 'http:' && url.hostname.toLowerCase() === 'sgsaigroup.com')
    ) {
      const targetUrl = new URL(url.toString());
      targetUrl.protocol = 'https:';
      targetUrl.hostname = 'sgsaigroup.com';
      return Response.redirect(targetUrl.toString(), 301);
    }

    const isPotentialIndexNow =
      /^\/[a-zA-Z0-9_-]{8,128}\.txt$/.test(pathname) &&
      pathname !== '/robots.txt' &&
      pathname !== '/llms.txt';

    if (isPotentialIndexNow && (method === 'GET' || method === 'HEAD')) {
      const { siteData } = await loadLiveSiteContent(env, url.origin);
      const configuredKey = siteData.analytics?.indexNowKey;
      if (configuredKey && pathname === `/${configuredKey}.txt`) {
        return buildResponse(
          configuredKey,
          200,
          'text/plain; charset=utf-8',
          'public, max-age=300',
          method
        );
      }
    }

    const isHandledRoute =
      pathname === '/' ||
      pathname === '/index.html' ||
      pathname === '/llms.txt' ||
      pathname === '/sitemap.xml';

    if (!isHandledRoute || (method !== 'GET' && method !== 'HEAD')) {
      return env.ASSETS.fetch(request);
    }

    const isCmsAdminUrl =
      url.searchParams.has('edit') ||
      url.searchParams.has('editor') ||
      url.searchParams.has('cms');

    const edgeCache = !isCmsAdminUrl ? getDefaultEdgeCache() : null;
    const cacheKeyUrl = new URL(url.origin + (pathname === '/index.html' ? '/' : pathname));
    const cacheKey = new Request(cacheKeyUrl.toString(), { method: 'GET' });

    if (edgeCache) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        if (method === 'HEAD') {
          return new Response(null, { status: cached.status, headers: cached.headers });
        }
        return cached;
      }
    }

    let response: Response;

    if (pathname === '/' || pathname === '/index.html') {
      const templateHtml = await fetchTemplateIndexHtml(env, url.origin);
      const { siteData } = await loadLiveSiteContent(env, url.origin, templateHtml);
      const renderedHtml = injectPrerenderedRootHtml(templateHtml, siteData);
      response = buildResponse(
        renderedHtml,
        200,
        'text/html; charset=utf-8',
        isCmsAdminUrl ? 'private, no-store' : 'public, max-age=60, stale-while-revalidate=300',
        method,
        isCmsAdminUrl
      );
    } else if (pathname === '/llms.txt') {
      const { siteData } = await loadLiveSiteContent(env, url.origin);
      const markdown = renderLlmsMarkdown(siteData);
      response = buildResponse(
        markdown,
        200,
        'text/plain; charset=utf-8',
        'public, max-age=300, stale-while-revalidate=600',
        method
      );
    } else {
      const { updatedAt } = await loadLiveSiteContent(env, url.origin);
      const sitemapXml = renderSitemapXml(updatedAt);
      response = buildResponse(
        sitemapXml,
        200,
        'application/xml; charset=utf-8',
        'public, max-age=300, stale-while-revalidate=600',
        method
      );
    }

    if (edgeCache && method === 'GET' && response.ok) {
      ctx.waitUntil(edgeCache.put(cacheKey, response.clone()));
    }

    return response;
  },
};
