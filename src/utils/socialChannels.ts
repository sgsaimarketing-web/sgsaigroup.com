import type { SocialProfiles } from '../data/siteContent.ts';

export type OfficialSocialPlatform = 'linkedin' | 'facebook' | 'tiktok' | 'instagram';

export interface SocialChannelConfig {
  key: OfficialSocialPlatform;
  label: string;
  defaultUrl: string;
  enabled: boolean;
}

/**
 * Confirmed unavailable social URLs that must never be rendered or emitted.
 */
export const UNAVAILABLE_SOCIAL_URLS = new Set<string>([
  'https://www.instagram.com/sgsaimarketing',
  'https://www.instagram.com/sgsaimarketing/',
]);

/**
 * Central ordered definition of official SGS AI Group / SGS AI Marketing social channels.
 * Instagram is prepared as an optional entry and stays hidden/inactive until a valid URL is supplied.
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
    enabled: false,
  },
] as const;

export interface ResolvedSocialChannel {
  key: OfficialSocialPlatform;
  label: string;
  url: string;
}

export function sanitizeOfficialSocialUrl(rawUrl?: string | null): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.startsWith('https://')) return '';
  const normalized = trimmed.replace(/\/+$/, '').toLowerCase();
  if (UNAVAILABLE_SOCIAL_URLS.has(normalized) || UNAVAILABLE_SOCIAL_URLS.has(`${normalized}/`)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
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
    const safeUrl = sanitizeOfficialSocialUrl(candidate);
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
