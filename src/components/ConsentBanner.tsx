import React, { useState, useEffect } from 'react';
import { Shield, X } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import {
  getStoredConsent,
  hasConfiguredTrackingTags,
  updateConsentState,
} from '../utils/analytics.ts';

import { hydrateSupabaseFromRuntimeConfig } from '../lib/supabase.ts';

export const ConsentBanner: React.FC = () => {
  const { siteData, isEditorOpen } = useSiteContent();
  const analytics = siteData.analytics;
  const [visible, setVisible] = useState(false);
  const [runtimeConfigTick, setRuntimeConfigTick] = useState(0);

  useEffect(() => {
    let active = true;
    hydrateSupabaseFromRuntimeConfig()
      .then(() => {
        if (active) setRuntimeConfigTick((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!analytics || analytics.consentBannerEnabled === false) {
      setVisible(false);
      return;
    }
    if (!hasConfiguredTrackingTags(analytics)) {
      setVisible(false);
      return;
    }
    const choice = getStoredConsent();
    setVisible(choice === null);
  }, [analytics, runtimeConfigTick]);

  if (!visible || isEditorOpen) return null;

  const handleDecision = (choice: 'granted' | 'denied') => {
    updateConsentState(choice);
    setVisible(false);
  };

  return (
    <aside
      role="region"
      aria-label="Cookie and analytics privacy preferences"
      className="fixed bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-auto z-[95] sm:max-w-sm rounded-xl border border-white/15 bg-[#101318]/95 p-4 text-xs text-white shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 font-display font-bold text-white">
          <Shield className="size-4 text-[#38BDF8] shrink-0" />
          <span>Privacy &amp; Analytics</span>
        </div>
        <button
          type="button"
          onClick={() => handleDecision('denied')}
          aria-label="Decline optional analytics"
          className="text-white/50 hover:text-white transition cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 -mr-2 -mt-2 sm:m-0 flex items-center justify-center rounded-md"
        >
          <X className="size-4 sm:size-3.5" />
        </button>
      </div>
      <p className="mt-1.5 sm:mt-2 type-meta text-[#CBD5E1]">
        We use privacy-safe analytics to measure website performance and enquiry channels. No personal form inputs are shared in analytics events.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleDecision('granted')}
          className="flex-1 sm:flex-none rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] type-btn text-white transition cursor-pointer text-center"
        >
          Accept Analytics
        </button>
        <button
          type="button"
          onClick={() => handleDecision('denied')}
          className="flex-1 sm:flex-none rounded-full border border-white/20 hover:border-white/40 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] type-btn text-[#CBD5E1] hover:text-white transition cursor-pointer text-center"
        >
          Essential Only
        </button>
      </div>
    </aside>
  );
};
