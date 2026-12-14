import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { getSectionPaddingClass } from '../utils/responsiveMedia.ts';
import { trackConversionEvent } from '../utils/analytics.ts';

interface NiraeAiProps {
  onExploreSystems: () => void;
  onRequestEarlyAccess: () => void;
}

const PROOF_PANELS = [
  {
    eyebrow: 'DEPLOYED SYSTEM',
    title: 'Work Completion & Inspection',
    description:
      'Photo-verified reporting and structured inspection records for field teams.',
  },
  {
    eyebrow: 'CUSTOM BUSINESS TOOLS',
    title: 'Documents & Operations',
    description:
      'Quotations, job documents, purchase controls and budget tools.',
  },
  {
    eyebrow: 'IN DEVELOPMENT · EARLY ACCESS',
    title: 'NIRAE Compliance',
    description:
      'Organise obligations, evidence, reviews and follow-up actions.',
  },
] as const;

export const NiraeAi: React.FC<NiraeAiProps> = ({
  onExploreSystems,
  onRequestEarlyAccess,
}) => {
  const { siteData } = useSiteContent();
  const device = useEffectiveDevice();
  const paddingClass = getSectionPaddingClass(device, 'standard');
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isNearOrInView, setIsNearOrInView] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsNearOrInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsNearOrInView(entry.isIntersecting);
        }
      },
      { rootMargin: '200px 0px', threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const shouldRenderStaticPosterOnly = device === 'mobile' || prefersReducedMotion;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || shouldRenderStaticPosterOnly) return;

    video.muted = true;
    video.defaultMuted = true;

    if (isNearOrInView) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [isNearOrInView, shouldRenderStaticPosterOnly]);

  return (
    <section
      ref={sectionRef}
      id="nirae-ai"
      aria-labelledby="nirae-ai-heading"
      className={`relative bg-[#070A11] text-white scroll-mt-24 ${paddingClass} border-b border-white/[0.08] overflow-hidden`}
    >
      {/* Full-bleed atmospheric right-aligned optical camera-aperture layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 overflow-hidden"
      >
        {shouldRenderStaticPosterOnly ? (
          <img
            src="/assets/nirae-bg-poster.webp"
            alt=""
            loading="lazy"
            decoding="async"
            width={1280}
            height={720}
            className="h-full w-full object-cover object-right opacity-85"
          />
        ) : (
          <video
            ref={videoRef}
            poster="/assets/nirae-bg-poster.webp"
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            className="h-full w-full object-cover object-right opacity-95"
          >
            <source src="/assets/nirae-bg.webm" type="video/webm" />
            <source src="/assets/nirae-bg.mp4" type="video/mp4" />
          </video>
        )}

        {/* Crisp horizontal & vertical contrast scrim keeping left typography sharp while framing the lens loop */}
        <div
          className={`absolute inset-0 ${
            device === 'mobile'
              ? 'bg-gradient-to-b from-[#070A11]/92 via-[#070A11]/78 to-[#070A11]'
              : 'bg-gradient-to-r from-[#070A11] via-[#070A11]/88 via-45% to-[#070A11]/15'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070A11] via-transparent to-[#070A11]/55" />
      </div>

      {/* Foreground Content Container */}
      <div className={`relative z-10 mx-auto max-w-7xl ${horizontalPad} reveal`}>
        <div className="max-w-2xl">
          <p className="type-eyebrow text-[#38BDF8]">
            {`NIRAE AI · TECHNOLOGY BY ${siteData.config.brandName.trim().toUpperCase()}`}
          </p>

          <h2
            id="nirae-ai-heading"
            className="mt-4 sm:mt-5 type-h2 text-white [text-wrap:balance]"
          >
            Intelligence that brings business into focus.
          </h2>

          <p className="mt-4 sm:mt-5 type-lead text-[#CBD5E1] [text-wrap:pretty]">
            Practical systems that help teams organise operational information and act with greater clarity.
          </p>

          <p className="mt-2 type-meta text-[#94A3B8]">
            Designed around Malaysian operational and compliance workflows.
          </p>

          <p className="mt-4 type-label text-white/95 tracking-[0.01em] border-l-2 border-[#2563EB] pl-3.5">
            Observe. Organise. Act.
          </p>

          <div
            className={`mt-7 sm:mt-8 flex ${
              device === 'mobile' ? 'flex-col items-stretch' : 'flex-wrap items-center'
            } gap-3`}
          >
            <a
              href="#our-work"
              onClick={(e) => {
                e.preventDefault();
                trackConversionEvent('nirae_cta_click', {
                  cta_name: 'explore_nirae_systems',
                  placement: 'nirae_section',
                });
                onExploreSystems();
              }}
              className="group inline-flex items-center justify-center gap-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-3 min-h-[44px] type-btn text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070A11] whitespace-nowrap"
            >
              <span>Explore NIRAE Systems</span>
              <ArrowRight
                className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>

            <a
              href="/work/work-completion-inspection-system"
              onClick={() => {
                trackConversionEvent('case_study_view', {
                  placement: 'nirae_section',
                  project_id: 'work-completion-inspection-system',
                });
              }}
              className="group inline-flex items-center justify-center gap-2 rounded-md border border-emerald-300/30 bg-emerald-400/[0.08] hover:bg-emerald-400/[0.14] px-5 py-3 min-h-[44px] type-btn text-emerald-100 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 whitespace-nowrap"
            >
              <span>View Deployed System Demo</span>
              <ArrowRight className="size-4 shrink-0 opacity-80" aria-hidden="true" />
            </a>

            <a
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                trackConversionEvent('nirae_compliance_click', {
                  cta_name: 'request_compliance_early_access',
                  placement: 'nirae_section',
                });
                trackConversionEvent('nirae_cta_click', {
                  cta_name: 'request_compliance_early_access',
                  placement: 'nirae_section',
                });
                onRequestEarlyAccess();
              }}
              className="group inline-flex items-center justify-center gap-2 rounded-md border border-white/25 bg-[#070A11]/70 hover:border-[#38BDF8]/65 hover:bg-white/[0.08] px-5 py-3 min-h-[44px] type-btn text-white/95 hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070A11] whitespace-nowrap"
            >
              <span>Request Compliance Early Access</span>
              <ArrowRight className="size-4 shrink-0 opacity-80" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* 3 Concise Factual Proof Panels */}
        <div className="mt-10 sm:mt-14 pt-8 sm:pt-10 border-t border-white/[0.1] grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {PROOF_PANELS.map((panel) => {
            const isEarlyAccess = panel.title === 'NIRAE Compliance';
            return (
              <article
                key={panel.title}
                className={`rounded-md border p-5 sm:p-6 flex flex-col justify-start transition-colors ${
                  isEarlyAccess
                    ? 'border-[#38BDF8]/35 bg-[#0B1424]/95'
                    : 'border-white/[0.1] bg-[#0B101B]/90 hover:border-white/20'
                }`}
              >
                <p
                  className={`type-eyebrow ${
                    isEarlyAccess ? 'text-[#38BDF8]' : 'text-[#60A5FA]'
                  }`}
                >
                  {panel.eyebrow}
                </p>
                <h3 className="mt-3 type-card-title text-white">
                  {panel.title}
                </h3>
                <p className="mt-2 type-body text-[#94A3B8] [text-wrap:pretty]">
                  {panel.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
