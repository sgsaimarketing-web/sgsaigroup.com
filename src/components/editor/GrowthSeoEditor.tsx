import React from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import { SEO_SETTINGS, SOCIAL_PROFILES, ANALYTICS_CONFIG } from '../../data/siteContent.ts';
import { normalizeOfficialSocialUrl, OfficialSocialPlatform } from '../../utils/socialChannels.ts';
import { Globe, Share2, BarChart3, ShieldCheck } from 'lucide-react';

export const GrowthSeoEditor: React.FC = () => {
  const { siteData, updateSeo, updateSocial, updateAnalytics } = useSiteContent();

  const seo = { ...SEO_SETTINGS, ...(siteData.seo || {}) };
  const social = { ...SOCIAL_PROFILES, ...(siteData.social || {}) };
  const analytics = { ...ANALYTICS_CONFIG, ...(siteData.analytics || {}) };

  const titleLength = seo.title.trim().length;
  const descLength = seo.description.trim().length;

  return (
    <div className="space-y-6 text-sm">
      {/* Search Identity & Meta Tags */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-4">
        <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
          <Globe className="size-4 text-[#2563EB]" />
          Search Identity &amp; Open Graph
        </h3>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-[#94A3B8]">
              Homepage SEO Title
            </label>
            <span
              className={`text-[10px] font-mono ${
                titleLength >= 30 && titleLength <= 65 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {titleLength} chars (target 30–60)
            </span>
          </div>
          <input
            type="text"
            value={seo.title}
            onChange={(e) => updateSeo({ title: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-[#94A3B8]">
              Meta Description
            </label>
            <span
              className={`text-[10px] font-mono ${
                descLength >= 110 && descLength <= 165 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {descLength} chars (target 120–160)
            </span>
          </div>
          <textarea
            rows={3}
            value={seo.description}
            onChange={(e) => updateSeo({ description: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Social Share Card Image URL (1200×630)
          </label>
          <input
            type="text"
            value={seo.ogImage}
            onChange={(e) => updateSeo({ ogImage: e.target.value })}
            placeholder="https://sgsaigroup.com/assets/og-share.jpg"
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Registered Legal Business Name (Schema.org legalName — optional)
          </label>
          <input
            type="text"
            value={seo.legalName || ''}
            onChange={(e) => updateSeo({ legalName: e.target.value })}
            placeholder="Leave blank until exact SSM / ACRA registered name is confirmed"
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Verified Social Media Profiles */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
        <h4 className="font-display font-bold text-white text-sm flex items-center gap-2">
          <Share2 className="size-4 text-[#2563EB]" />
          Official Social Profiles (Footer &amp; Schema.org sameAs)
        </h4>
        <p className="text-[11px] text-[#94A3B8] leading-relaxed">
          Enter verified official SGS AI Marketing profile URLs. Blank channels remain hidden until added.
        </p>

        {(
          [
            {
              key: 'tiktok',
              label: 'TikTok URL',
              placeholder: 'https://www.tiktok.com/@sgsaimarketing or @handle',
            },
            {
              key: 'facebook',
              label: 'Facebook Page URL',
              placeholder: 'https://www.facebook.com/...',
            },
            {
              key: 'instagram',
              label: 'Instagram URL',
              placeholder: 'https://www.instagram.com/yourhandle or @yourhandle',
            },
            {
              key: 'linkedin',
              label: 'LinkedIn Company URL',
              placeholder: 'https://www.linkedin.com/company/...',
            },
            {
              key: 'youtube',
              label: 'YouTube Channel URL (optional)',
              placeholder: 'https://www.youtube.com/@...',
            },
          ] as ReadonlyArray<{ key: OfficialSocialPlatform; label: string; placeholder: string }>
        ).map((item) => {
          const rawValue = social[item.key] || '';
          const trimmed = rawValue.trim();
          const normalized = trimmed ? normalizeOfficialSocialUrl(trimmed, item.key) : '';
          const hasInvalidInput = trimmed.length > 0 && !normalized;
          return (
            <div key={item.key}>
              <label htmlFor={`social-input-${item.key}`} className="block text-xs text-white/60 mb-1">
                {item.label}
              </label>
              <input
                id={`social-input-${item.key}`}
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={rawValue}
                onChange={(e) => updateSocial({ [item.key]: e.target.value })}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (!val) {
                    if (e.target.value !== '') updateSocial({ [item.key]: '' });
                    return;
                  }
                  const canonical = normalizeOfficialSocialUrl(val, item.key);
                  if (canonical && canonical !== e.target.value) {
                    updateSocial({ [item.key]: canonical });
                  }
                }}
                placeholder={item.placeholder}
                aria-invalid={hasInvalidInput}
                className={`w-full rounded bg-black/50 border px-2.5 py-1.5 text-xs text-white focus:outline-none ${
                  hasInvalidInput
                    ? 'border-amber-400/80 focus:border-amber-400'
                    : 'border-white/10 focus:border-[#2563EB]'
                }`}
              />
              {hasInvalidInput && (
                <p className="mt-1 text-[11px] text-amber-300">
                  Enter a valid HTTPS URL (e.g. {item.placeholder.split(' or ')[0]}) or @handle.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Search Console, Bing & IndexNow */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
        <h4 className="font-display font-bold text-white text-sm flex items-center gap-2">
          <ShieldCheck className="size-4 text-[#2563EB]" />
          Search Console &amp; Webmaster Verification
        </h4>

        <div>
          <label className="block text-xs text-white/60 mb-1">
            Google Search Console Meta Content Token
          </label>
          <input
            type="text"
            value={seo.googleSiteVerification || ''}
            onChange={(e) => updateSeo({ googleSiteVerification: e.target.value })}
            placeholder="Paste verification content token (or verify via Cloudflare DNS)"
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-white/60 mb-1">
            Bing Webmaster Meta Token (msvalidate.01)
          </label>
          <input
            type="text"
            value={seo.bingSiteVerification || ''}
            onChange={(e) => updateSeo({ bingSiteVerification: e.target.value })}
            placeholder="Paste Bing XML/meta verification token"
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs text-white/60 mb-1">
            IndexNow Verification Key (served at /{analytics.indexNowKey || '<key>'}.txt)
          </label>
          <input
            type="text"
            value={analytics.indexNowKey || ''}
            onChange={(e) => updateAnalytics({ indexNowKey: e.target.value })}
            placeholder="32-char alphanumeric key from Bing IndexNow"
            className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* GA4, GTM & Google Ads Readiness */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
        <h4 className="font-display font-bold text-white text-sm flex items-center gap-2">
          <BarChart3 className="size-4 text-[#2563EB]" />
          GA4, GTM &amp; Google Ads Conversion Readiness
        </h4>
        <p className="text-[11px] text-[#94A3B8] leading-relaxed">
          Scripts stay dormant until you enter a valid ID. Zero personal contact details are sent in analytics events.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-white/60 mb-1">GA4 Measurement ID</label>
            <input
              type="text"
              value={analytics.ga4MeasurementId || ''}
              onChange={(e) => updateAnalytics({ ga4MeasurementId: e.target.value })}
              placeholder="G-XXXXXXXXXX"
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-white/60 mb-1">GTM Container ID</label>
            <input
              type="text"
              value={analytics.gtmContainerId || ''}
              onChange={(e) => updateAnalytics({ gtmContainerId: e.target.value })}
              placeholder="GTM-XXXXXXX"
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-white/60 mb-1">Google Ads Tag ID</label>
            <input
              type="text"
              value={analytics.googleAdsId || ''}
              onChange={(e) => updateAnalytics({ googleAdsId: e.target.value })}
              placeholder="AW-XXXXXXXXXX"
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-white/60 mb-1">Ads Conversion Label</label>
            <input
              type="text"
              value={analytics.googleAdsConversionLabel || ''}
              onChange={(e) => updateAnalytics({ googleAdsConversionLabel: e.target.value })}
              placeholder="AbCdEfGhIjKlMnOpQr"
              className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
          <span className="text-xs text-white/80">
            Require Consent Banner before loading Analytics / Ads tags
          </span>
          <input
            type="checkbox"
            checked={analytics.consentBannerEnabled !== false}
            onChange={(e) => updateAnalytics({ consentBannerEnabled: e.target.checked })}
            className="size-4 accent-[#2563EB]"
          />
        </label>
      </div>
    </div>
  );
};
