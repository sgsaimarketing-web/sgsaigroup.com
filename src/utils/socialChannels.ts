import type { SocialProfiles } from '../data/siteContent.ts';

export type OfficialSocialPlatform =
  | 'linkedin'
  | 'facebook'
  | 'tiktok'
  | 'instagram'
  | 'youtube';

export interface SocialChannelConfig {
  key: OfficialSocialPlatform;
  label: string;
  defaultUrl: string;
  enabled: boolean;
}

/**
 * Explicitly blocked invalid/unavailable social URLs (empty unless confirmed broken).
 */
export const UNAVAILABLE_SOCIAL_URLS = new Set<string>();

/**
 * Central ordered definition of official SGS AI Group / SGS AI Marketing social channels.
 * Instagram and YouTube stay hidden in the public Footer and Schema.org sameAs until a URL is saved.
 */
export const OFFICIAL_SOCIAL_CHANNELS: readonly SocialChannelConfig[] = [
  {
    key: 'linkedin',
    label: 'LinkedIn',
    defaultUrl: 'https://www.linkedin.com/company/sgs-ai-marketing',
    enabled: true,
  },
  {
    key: 'facebook',
    label: 'Facebook',
    defaultUrl: 'https://www.facebook.com/sgsaimarketing',
    enabled: true,
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    defaultUrl: 'https://www.tiktok.com/@sgsaimarketing',
    enabled: true,
  },
  {
    key: 'instagram',
    label: 'Instagram',
    defaultUrl: '',
    enabled: true,
  },
  {
    key: 'youtube',
    label: 'YouTube',
    defaultUrl: '',
    enabled: true,
  },
] as const;

export interface ResolvedSocialChannel {
  key: OfficialSocialPlatform;
  label: string;
  url: string;
}

const VALID_HOSTNAME_PATTERN = /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/;
const VALID_HANDLE_PATTERN = /^[a-zA-Z0-9._-]{1,100}$/;

function buildHandleUrl(platform: OfficialSocialPlatform, rawHandle: string): string {
  const handle = rawHandle.replace(/^@+/, '').replace(/^\/+|\/+$/g, '').trim();
  if (!handle || !VALID_HANDLE_PATTERN.test(handle)) return '';
  switch (platform) {
    case 'instagram':
      return `https://www.instagram.com/${handle}`;
    case 'tiktok':
      return `https://www.tiktok.com/@${handle}`;
    case 'youtube':
      return `https://www.youtube.com/@${handle}`;
    case 'facebook':
      return `https://www.facebook.com/${handle}`;
    case 'linkedin':
      return `https://www.linkedin.com/company/${handle}`;
  }
}

/**
 * Normalizes user-entered social profile values (full https:// URL, http:// URL,
 * scheme-less domain such as instagram.com/brand, or @handle when platform is known)
 * into a safe canonical HTTPS URL. Rejects unsafe schemes and malformed hosts.
 */
export function normalizeOfficialSocialUrl(
  rawUrl?: string | null,
  platform?: OfficialSocialPlatform
): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // Reject whitespace or control characters inside URLs
  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) return '';

  let candidate = '';
  if (trimmed.startsWith('@')) {
    if (!platform) return '';
    candidate = buildHandleUrl(platform, trimmed);
    if (!candidate) return '';
  } else if (/^https?:\/\//i.test(trimmed)) {
    candidate = `https://${trimmed.replace(/^https?:\/\//i, '')}`;
  } else if (trimmed.startsWith('//')) {
    candidate = `https:${trimmed}`;
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    // Reject non-HTTP(S) schemes such as javascript:, data:, vbscript:, file:, etc.
    return '';
  } else {
    candidate = `https://${trimmed}`;
  }

  const normalizedKey = candidate.replace(/\/+$/, '').toLowerCase();
  if (UNAVAILABLE_SOCIAL_URLS.has(normalizedKey) || UNAVAILABLE_SOCIAL_URLS.has(`${normalizedKey}/`)) {
    return '';
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    if (!VALID_HOSTNAME_PATTERN.test(parsed.hostname)) return '';
    return parsed.href;
  } catch {
    return '';
  }
}

export function sanitizeOfficialSocialUrl(
  rawUrl?: string | null,
  platform?: OfficialSocialPlatform
): string {
  return normalizeOfficialSocialUrl(rawUrl, platform);
}

export function getActiveSocialChannels(social?: SocialProfiles | null): ResolvedSocialChannel[] {
  const result: ResolvedSocialChannel[] = [];
  for (const channel of OFFICIAL_SOCIAL_CHANNELS) {
    if (!channel.enabled) {
      continue;
    }
    const candidate =
      social && typeof social[channel.key] === 'string' && social[channel.key]!.trim() !== ''
        ? social[channel.key]
        : channel.defaultUrl;
    const safeUrl = sanitizeOfficialSocialUrl(candidate, channel.key);
    if (safeUrl) {
      result.push({
        key: channel.key,
        label: channel.label,
        url: safeUrl,
      });
    }
  }
  return result;
}

