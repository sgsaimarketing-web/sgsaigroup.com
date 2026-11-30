import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowRight,
  Mail,
  CheckCircle2,
  MessageSquare,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { EditableBlock } from './editor/EditableBlock.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { getSectionPaddingClass, resolveSectionLayoutForDevice } from '../utils/responsiveMedia.ts';
import {
  captureAttributionFromUrl,
  getStoredConsent,
  trackConversionEvent,
} from '../utils/analytics.ts';
import { validateEnquiryPayload } from '../utils/enquiryValidation.ts';
import {
  getPublicTurnstileSiteKey,
  hydrateSupabaseFromRuntimeConfig,
} from '../lib/supabase.ts';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

interface ContactProps {
  preselectedObjective?: string;
  preselectedPathway?: string;
  preselectedBriefNote?: string;
}

type SubmissionState =
  | { kind: 'idle' }
  | { kind: 'persisted'; enquiryId: string | null }
  | { kind: 'fallback'; message: string };

const ENGAGEMENT_SCOPES = [
  'Start & Build',
  'Grow & Scale',
  'Transform & Lead',
  'Advisory / Not Sure Yet',
];

export const Contact: React.FC<ContactProps> = ({
  preselectedObjective,
  preselectedPathway,
  preselectedBriefNote,
}) => {
  const { siteData } = useSiteContent();
  const device = useEffectiveDevice();
  const contact = siteData.contact;

  const serviceOptions = useMemo(() => {
    const baseOptions = siteData.expertise.capabilities.map((cap) =>
      cap.title === 'Digital Marketing' ? 'Digital Marketing & Performance' : cap.title
    );
    if (preselectedObjective && !baseOptions.includes(preselectedObjective)) {
      baseOptions.unshift(preselectedObjective);
    }
    return baseOptions;
  }, [siteData.expertise.capabilities, preselectedObjective]);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phoneOrWhatsapp: '',
    engagementPathway: preselectedPathway || '',
    service: preselectedObjective || serviceOptions[0] || 'Brand Strategy & Creative',
    message: preselectedBriefNote || '',
    companyWebsite: '', // honeypot trap
  });
  const [submission, setSubmission] = useState<SubmissionState>({ kind: 'idle' });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string>(() =>
    getPublicTurnstileSiteKey()
  );
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const [turnstileScriptError, setTurnstileScriptError] = useState<boolean>(false);

  const formLoadedAtRef = useRef<number>(Date.now());
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const resetTurnstileWidget = () => {
    setTurnstileToken('');
    if (typeof window !== 'undefined' && window.turnstile && turnstileWidgetIdRef.current) {
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      } catch {
        // ignore widget reset errors
      }
    }
  };

  useEffect(() => {
    formLoadedAtRef.current = Date.now();
    let mounted = true;
    hydrateSupabaseFromRuntimeConfig().then(() => {
      if (!mounted) return;
      const key = getPublicTurnstileSiteKey();
      if (key) setTurnstileSiteKey(key);
    });
    return () => {
      mounted = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !turnstileSiteKey || submission.kind !== 'idle') {
      return;
    }

    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !turnstileContainerRef.current || !window.turnstile) return;
      if (turnstileWidgetIdRef.current) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        theme: 'light',
        callback: (token: string) => {
          setTurnstileToken(token);
          setFieldErrors((prev) => {
            if (!prev.turnstile && !prev.form) return prev;
            const next = { ...prev };
            delete next.turnstile;
            delete next.form;
            return next;
          });
        },
        'expired-callback': () => {
          setTurnstileToken('');
          if (turnstileWidgetIdRef.current && window.turnstile) {
            try {
              window.turnstile.reset(turnstileWidgetIdRef.current);
            } catch {
              // ignore
            }
          }
          setFieldErrors((prev) => ({
            ...prev,
            turnstile: 'Security verification expired. Please complete the check again.',
          }));
        },
        'error-callback': () => {
          setTurnstileToken('');
          setFieldErrors((prev) => ({
            ...prev,
            turnstile: 'Security check encountered an error. Please retry or use WhatsApp/email below.',
          }));
        },
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.getElementById('cf-turnstile-script') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      const handleLoad = () => {
        setTurnstileScriptError(false);
        renderWidget();
      };
      const handleError = () => {
        if (!cancelled) setTurnstileScriptError(true);
      };

      script.addEventListener('load', handleLoad);
      script.addEventListener('error', handleError);

      return () => {
        cancelled = true;
        script?.removeEventListener('load', handleLoad);
        script?.removeEventListener('error', handleError);
        if (turnstileWidgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(turnstileWidgetIdRef.current);
          } catch {
            // ignore
          }
          turnstileWidgetIdRef.current = null;
        }
      };
    }

    return () => {
      cancelled = true;
      if (turnstileWidgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey, submission.kind]);

  useEffect(() => {
    if (preselectedObjective) {
      setFormData((prev) => ({ ...prev, service: preselectedObjective }));
      setSubmission({ kind: 'idle' });
    }
  }, [preselectedObjective]);

  useEffect(() => {
    if (preselectedPathway) {
      setFormData((prev) => ({ ...prev, engagementPathway: preselectedPathway }));
      setSubmission({ kind: 'idle' });
    }
  }, [preselectedPathway]);

  useEffect(() => {
    if (preselectedBriefNote) {
      setFormData((prev) => ({
        ...prev,
        message: prev.message.trim() ? prev.message : preselectedBriefNote,
      }));
      setSubmission({ kind: 'idle' });
    }
  }, [preselectedBriefNote]);

  const layout = resolveSectionLayoutForDevice(device, contact.responsiveLayout, {
    mobile: { paddingY: 'compact' },
    tablet: { paddingY: 'standard' },
    laptop: { paddingY: 'standard' },
  });

  const paddingClass = getSectionPaddingClass(device, layout.paddingY);
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  const WHATSAPP_DISPLAY = siteData.config.phoneTK || '+60 11-3944 0907';
  const WHATSAPP_NUMBER = WHATSAPP_DISPLAY.replace(/\D/g, '') || '601139440907';
  const TARGET_EMAIL = contact.recipientEmail || siteData.config.email || 'marketing@sgsaigroup.com';

  const generateWhatsAppMessage = () => {
    return (
      `*New SGS AI Group Project Enquiry*\n\n` +
      `*Client Name:* ${formData.name}\n` +
      `*Business Email:* ${formData.email}\n` +
      (formData.phoneOrWhatsapp.trim()
        ? `*Phone / WhatsApp:* ${formData.phoneOrWhatsapp.trim()}\n`
        : '') +
      (formData.engagementPathway
        ? `*Engagement Scope:* ${formData.engagementPathway}\n`
        : '') +
      `*Strategic Objective:* ${formData.service}\n\n` +
      `*Project Overview & Brief:*\n${formData.message.trim() || 'Ready to discuss strategic collaboration and marketing/AI objectives.'}`
    );
  };

  const generateWhatsAppUrl = () => {
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(generateWhatsAppMessage())}`;
  };

  const generateMailtoUrl = () => {
    const subject = `SGS AI Group Enquiry — ${formData.service} (${formData.name})`;
    const body =
      `Dear SGS AI Group / SGS AI Marketing Team,\n\n` +
      `I would like to initiate a discussion regarding our marketing, creative, or AI objectives.\n\n` +
      `• Client Name: ${formData.name}\n` +
      `• Business Email: ${formData.email}\n` +
      (formData.phoneOrWhatsapp.trim()
        ? `• Phone / WhatsApp: ${formData.phoneOrWhatsapp.trim()}\n`
        : '') +
      (formData.engagementPathway
        ? `• Engagement Scope: ${formData.engagementPathway}\n`
        : '') +
      `• Strategic Objective: ${formData.service}\n\n` +
      `Project Brief & Requirements:\n` +
      `${formData.message.trim() || 'Ready to discuss strategic collaboration and marketing/AI objectives.'}\n\n` +
      `Best regards,\n${formData.name}`;
    return `mailto:${TARGET_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const consentGranted = getStoredConsent() === 'granted';
    const attribution = consentGranted ? captureAttributionFromUrl() : {};

    const payload = {
      name: formData.name,
      email: formData.email,
      phoneOrWhatsapp: formData.phoneOrWhatsapp,
      engagementPathway: formData.engagementPathway,
      service: formData.service,
      message: formData.message,
      companyWebsite: formData.companyWebsite,
      formLoadedAt: formLoadedAtRef.current,
      turnstileToken: turnstileToken || undefined,
      attributionConsent: consentGranted,
      sourcePage: consentGranted ? attribution.landing_path : undefined,
      utmSource: consentGranted ? attribution.utm_source : undefined,
      utmMedium: consentGranted ? attribution.utm_medium : undefined,
      utmCampaign: consentGranted ? attribution.utm_campaign : undefined,
      utmTerm: consentGranted ? attribution.utm_term : undefined,
      utmContent: consentGranted ? attribution.utm_content : undefined,
    };

    const validation = validateEnquiryPayload(payload);
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors || { form: validation.error });
      return;
    }

    if (turnstileSiteKey && !turnstileToken) {
      setFieldErrors({
        turnstile: 'Please complete the security verification check before submitting.',
      });
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let data: {
        success?: boolean;
        persisted?: boolean;
        enquiryId?: string;
        resetChallenge?: boolean;
        code?: string;
        error?: string;
        fieldErrors?: Record<string, string>;
      } = {};
      try {
        data = await response.json();
      } catch {
        data = {};
      }

      if (response.ok && data.success && data.persisted === true) {
        setSubmission({ kind: 'persisted', enquiryId: data.enquiryId || null });
        setTurnstileToken('');
        trackConversionEvent('generate_lead', {
          service_category: formData.service,
          engagement_pathway: formData.engagementPathway || 'unspecified',
          enquiry_id: data.enquiryId || `persisted_${Date.now()}`,
          placement: 'contact_form_persisted',
        });
        return;
      }

      // Always reset Turnstile token/widget after any unsuccessful attempt (tokens are single-use)
      resetTurnstileWidget();

      if (response.status === 400) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
          return;
        }
        if (data.code && data.code.startsWith('CHALLENGE_')) {
          setFieldErrors({
            turnstile:
              data.error ||
              'Security verification could not be confirmed. Please complete the check again.',
          });
          return;
        }
        setFieldErrors({
          form: data.error || 'Please review your project brief details and try again.',
        });
        return;
      }

      trackConversionEvent('contact_brief_prepared', {
        service_category: formData.service,
        placement: 'contact_fallback_handoff',
      });
      setSubmission({
        kind: 'fallback',
        message:
          data.error ||
          `Direct portal storage is unavailable right now (${response.status}). Send your completed brief immediately via WhatsApp or direct email below.`,
      });
    } catch {
      resetTurnstileWidget();
      trackConversionEvent('contact_brief_prepared', {
        service_category: formData.service,
        placement: 'contact_network_fallback',
      });
      setSubmission({
        kind: 'fallback',
        message:
          'Unable to reach the enquiry server from this preview or network. Your brief is formatted below for instant delivery via WhatsApp or direct email.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyBrief = async () => {
    const text = generateWhatsAppMessage();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      trackConversionEvent('contact_brief_prepared', {
        service_category: formData.service,
        placement: 'contact_copy_brief',
      });
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  const resetSubmission = () => {
    setSubmission({ kind: 'idle' });
    setTurnstileToken('');
    formLoadedAtRef.current = Date.now();
  };

  const gridClass =
    device === 'laptop' ? 'grid gap-14 grid-cols-12' : 'grid gap-10 grid-cols-1';

  return (
    <EditableBlock section="contact" label="Contact Section">
      <section
        id="contact"
        className={`relative isolate scroll-mt-20 overflow-hidden bg-[#F8FAFC] text-[#101318] ${paddingClass} border-b border-black/[0.06]`}
      >
        <div className={`relative mx-auto max-w-7xl ${horizontalPad} ${gridClass} reveal z-10`}>
          {/* Left Column: Verified Directory & Executive Channel */}
          <div className={`${device === 'laptop' ? 'col-span-5' : ''} flex flex-col justify-between min-w-0`}>
            <div>
              <p className="eyebrow tracking-[0.2em] text-[#64748B]">{contact.eyebrow}</p>

              <h2
                className={`mt-6 sm:mt-8 font-display ${
                  device === 'mobile'
                    ? 'text-3xl leading-[1.06]'
                    : device === 'tablet'
                    ? 'text-4xl leading-[1.05]'
                    : 'text-5xl leading-[1.04]'
                } font-extrabold tracking-[-0.03em] text-[#101318]`}
              >
                {contact.headline}
              </h2>

              <p className={`mt-4 sm:mt-6 ${device === 'mobile' ? 'text-sm' : 'text-base md:text-lg'} leading-relaxed text-[#64748B]`}>
                {contact.intro}
              </p>
            </div>

            <dl
              className={`${
                device === 'tablet'
                  ? 'mt-8 grid grid-cols-2 gap-6 border-t border-black/[0.08] pt-6'
                  : 'mt-8 sm:mt-12 space-y-5 sm:space-y-6 divide-y divide-black/[0.08]'
              } text-sm`}
            >
              {contact.details.map((item) => (
                <div key={item.label} className={device === 'tablet' ? '' : 'pt-5 sm:pt-6 first:pt-0'}>
                  <dt className="eyebrow text-[#64748B] text-[11px] font-semibold tracking-wider">
                    {item.label}
                  </dt>
                  <dd className="mt-1.5 sm:mt-2">
                    {item.href ? (
                      <a
                        href={item.href}
                        onClick={() => {
                          if (item.href?.startsWith('mailto:')) {
                            trackConversionEvent('email_enquiry_click', { placement: 'contact_directory' });
                          } else if (item.href?.startsWith('tel:')) {
                            trackConversionEvent('consultation_cta_click', { placement: 'contact_phone_link' });
                          }
                        }}
                        className={`font-display ${
                          device === 'mobile' ? 'text-lg min-h-[44px] inline-flex items-center' : 'text-xl inline-block py-1'
                        } font-bold text-[#101318] hover:text-[#2563EB] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2563EB] rounded-sm break-all`}
                      >
                        {item.value}
                      </a>
                    ) : (
                      <span className={`font-display ${device === 'mobile' ? 'text-lg' : 'text-xl'} font-bold text-[#101318]`}>
                        {item.value}
                      </span>
                    )}
                  </dd>
                  {item.subtext && (
                    <dd className="mt-1 text-xs text-[#64748B] font-normal leading-relaxed">
                      {item.subtext}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </div>

          {/* Right Column: Direct Conversation & Verified Form */}
          <div className={`${device === 'laptop' ? 'col-span-6 col-start-7' : ''} min-w-0`}>
            <div
              className={`contact-form-card relative w-full min-w-0 box-border rounded-sm border border-black/[0.08] bg-white ${
                device === 'mobile' ? 'p-5' : device === 'tablet' ? 'p-8' : 'p-10 lg:p-12'
              } shadow-xl`}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-5 sm:pb-6 border-b border-black/[0.08]">
                <h3 className={`font-display ${device === 'mobile' ? 'text-xl' : 'text-2xl'} font-extrabold text-[#101318]`}>
                  {contact.cardTitle}
                </h3>
                {device !== 'mobile' && (
                  <span className="text-[11px] uppercase tracking-widest text-[#64748B] font-medium">
                    Direct Enquiry
                  </span>
                )}
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#64748B]">
                {contact.cardIntro}
              </p>

              {/* Direct One-Click Enquiry Channels (Always Visible) */}
              <div
                className={`contact-channel-grid mt-5 grid ${
                  device === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 min-[641px]:grid-cols-2'
                } gap-2.5`}
              >
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    `Hello SGS AI Group / SGS AI Marketing, I would like to enquire about ${formData.service}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackConversionEvent('whatsapp_enquiry_click', {
                      placement: 'contact_quick_action',
                      service_category: formData.service,
                    })
                  }
                  className="contact-form-channel-btn w-full min-w-0 box-border inline-flex items-center justify-center gap-2 rounded-md bg-[#16A34A] hover:bg-[#15803D] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white transition-colors"
                >
                  <MessageSquare className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>WhatsApp Enquiry</span>
                </a>
                <a
                  href={`mailto:${TARGET_EMAIL}?subject=${encodeURIComponent(
                    `Consultation Request — ${formData.service} | SGS AI Group`
                  )}`}
                  onClick={() =>
                    trackConversionEvent('email_enquiry_click', {
                      placement: 'contact_quick_action',
                      service_category: formData.service,
                    })
                  }
                  className="contact-form-channel-btn w-full min-w-0 box-border inline-flex items-center justify-center gap-2 rounded-md border border-black/15 bg-[#F8FAFC] hover:border-[#2563EB] hover:text-[#2563EB] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[#101318] transition-colors"
                >
                  <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Email Directly</span>
                </a>
              </div>

              {submission.kind !== 'idle' ? (
                <div
                  className={`mt-6 sm:mt-8 p-5 sm:p-8 rounded-md border animate-in fade-in space-y-5 ${
                    submission.kind === 'persisted'
                      ? 'bg-[#F0FDF4] border-emerald-300 text-emerald-950'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    {submission.kind === 'persisted' ? (
                      <CheckCircle2 className="size-7 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="size-7 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h4 className="font-display font-extrabold text-lg">
                        {submission.kind === 'persisted'
                          ? 'Enquiry Recorded'
                          : 'Send Your Prepared Brief Directly'}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed opacity-90">
                        {submission.kind === 'persisted' ? (
                          <>
                            Thank you, <strong className="font-semibold">{formData.name}</strong>.{' '}
                            {contact.successMessage ||
                              `Your enquiry for ${formData.service} has been saved${submission.enquiryId ? ` (Ref: ${submission.enquiryId.slice(0, 8)})` : ''}. You can also follow up directly via WhatsApp or email below.`}
                          </>
                        ) : (
                          submission.message
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Direct Action Buttons */}
                  <div className="pt-2 space-y-2.5">
                    <a
                      href={generateWhatsAppUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackConversionEvent('whatsapp_enquiry_click', {
                          placement: 'contact_brief_handoff',
                          service_category: formData.service,
                        })
                      }
                      className="contact-form-channel-btn w-full min-w-0 box-border flex items-center justify-center gap-2 rounded-md bg-[#16A34A] hover:bg-[#15803D] px-5 py-3 min-h-[46px] text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      <MessageSquare className="size-4 shrink-0" aria-hidden="true" />
                      <span>Open WhatsApp Chat ({WHATSAPP_DISPLAY})</span>
                      <ExternalLink className="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
                    </a>

                    <a
                      href={generateMailtoUrl()}
                      onClick={() =>
                        trackConversionEvent('email_enquiry_click', {
                          placement: 'contact_brief_handoff',
                          service_category: formData.service,
                        })
                      }
                      className="contact-form-channel-btn w-full min-w-0 box-border flex items-center justify-center gap-2 rounded-md bg-white hover:bg-slate-50 border border-black/15 px-5 py-3 min-h-[46px] text-xs font-semibold text-[#101318] transition-colors cursor-pointer"
                    >
                      <Mail className="size-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
                      <span className="break-all">Send Direct Email ({TARGET_EMAIL})</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleCopyBrief}
                      className="w-full min-w-0 box-border flex items-center justify-center gap-2 rounded-md bg-black/5 hover:bg-black/10 px-4 py-2.5 min-h-[44px] text-xs font-medium text-[#101318] transition-colors cursor-pointer"
                    >
                      {copied ? <Check className="size-3.5 shrink-0 text-emerald-700" aria-hidden="true" /> : <Copy className="size-3.5 shrink-0" aria-hidden="true" />}
                      <span>{copied ? 'Brief Copied to Clipboard' : 'Copy Formatted Brief Text'}</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] opacity-80">
                      {submission.kind === 'persisted'
                        ? 'Enquiry saved securely with SGS AI Group.'
                        : 'Not yet stored online — please send using a direct channel above.'}
                    </span>
                    <button
                      type="button"
                      onClick={resetSubmission}
                      className="min-h-[44px] inline-flex items-center font-bold underline hover:opacity-80 cursor-pointer"
                    >
                      Edit or send another enquiry
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4 w-full min-w-0">
                  {/* Honeypot field hidden from human users */}
                  <div className="sr-only" aria-hidden="true">
                    <label htmlFor="companyWebsite">Company Website</label>
                    <input
                      id="companyWebsite"
                      name="companyWebsite"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={formData.companyWebsite}
                      onChange={(e) => setFormData({ ...formData, companyWebsite: e.target.value })}
                    />
                  </div>

                  {fieldErrors.form && (
                    <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                      {fieldErrors.form}
                    </div>
                  )}

                  <div className="min-w-0 w-full">
                    <label htmlFor="name" className="block text-xs font-semibold text-[#101318]">
                      Your Name *
                    </label>
                    <input
                      id="name"
                      type="text"
                      required
                      aria-invalid={Boolean(fieldErrors.name)}
                      value={formData.name}
                      onChange={(e) => {
                        setFormData({ ...formData, name: e.target.value });
                        if (fieldErrors.name) {
                          setFieldErrors((prev) => ({ ...prev, name: '' }));
                        }
                      }}
                      placeholder="Your name or company"
                      className={`mt-1.5 w-full min-w-0 max-w-full box-border rounded-md border px-4 py-3 min-h-[46px] text-base sm:text-sm text-[#101318] placeholder-[#94A3B8] focus:bg-white focus:outline-none focus:ring-1 ${
                        fieldErrors.name
                          ? 'border-red-500 bg-red-50/30 focus:border-red-500 focus:ring-red-500'
                          : 'border-black/[0.12] bg-[#F8FAFC] focus:border-[#2563EB] focus:ring-[#2563EB]'
                      }`}
                    />
                    {fieldErrors.name && (
                      <p role="alert" className="mt-1 text-xs text-red-600 font-medium">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>

                  <div
                    className={`contact-form-grid grid ${
                      device === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 min-[641px]:grid-cols-2'
                    } gap-3.5 min-w-0`}
                  >
                    <div className="min-w-0 w-full">
                      <label htmlFor="email" className="block text-xs font-semibold text-[#101318]">
                        Work Email *
                      </label>
                      <input
                        id="email"
                        type="email"
                        required
                        aria-invalid={Boolean(fieldErrors.email)}
                        value={formData.email}
                        onChange={(e) => {
                          setFormData({ ...formData, email: e.target.value });
                          if (fieldErrors.email) {
                            setFieldErrors((prev) => ({ ...prev, email: '' }));
                          }
                        }}
                        placeholder="name@company.com"
                        className={`mt-1.5 w-full min-w-0 max-w-full box-border rounded-md border px-4 py-3 min-h-[46px] text-base sm:text-sm text-[#101318] placeholder-[#94A3B8] focus:bg-white focus:outline-none focus:ring-1 ${
                          fieldErrors.email
                            ? 'border-red-500 bg-red-50/30 focus:border-red-500 focus:ring-red-500'
                            : 'border-black/[0.12] bg-[#F8FAFC] focus:border-[#2563EB] focus:ring-[#2563EB]'
                        }`}
                      />
                      {fieldErrors.email && (
                        <p role="alert" className="mt-1 text-xs text-red-600 font-medium">
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0 w-full">
                      <label htmlFor="phoneOrWhatsapp" className="block text-xs font-semibold text-[#101318]">
                        WhatsApp / Phone <span className="text-[#94A3B8] font-normal">(Optional)</span>
                      </label>
                      <input
                        id="phoneOrWhatsapp"
                        type="tel"
                        value={formData.phoneOrWhatsapp}
                        onChange={(e) => setFormData({ ...formData, phoneOrWhatsapp: e.target.value })}
                        placeholder="+60 12-345 6789"
                        className="mt-1.5 w-full min-w-0 max-w-full box-border rounded-md border border-black/[0.12] bg-[#F8FAFC] px-4 py-3 min-h-[46px] text-base sm:text-sm text-[#101318] placeholder-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>

                  <div
                    className={`contact-form-grid grid ${
                      device === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 min-[641px]:grid-cols-2'
                    } gap-3.5 min-w-0`}
                  >
                    <div className="min-w-0 w-full">
                      <label htmlFor="service" className="block text-xs font-semibold text-[#101318]">
                        How Can We Help?
                      </label>
                      <select
                        id="service"
                        value={formData.service}
                        onChange={(e) => setFormData({ ...formData, service: e.target.value })}
                        className="mt-1.5 w-full min-w-0 max-w-full box-border rounded-md border border-black/[0.12] bg-[#F8FAFC] px-4 py-3 min-h-[46px] text-base sm:text-sm text-[#101318] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                      >
                        {serviceOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-0 w-full">
                      <label htmlFor="engagementPathway" className="block text-xs font-semibold text-[#101318]">
                        Engagement Scope <span className="text-[#94A3B8] font-normal">(Optional)</span>
                      </label>
                      <select
                        id="engagementPathway"
                        value={formData.engagementPathway}
                        onChange={(e) => setFormData({ ...formData, engagementPathway: e.target.value })}
                        className="mt-1.5 w-full min-w-0 max-w-full box-border rounded-md border border-black/[0.12] bg-[#F8FAFC] px-4 py-3 min-h-[46px] text-base sm:text-sm text-[#101318] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                      >
                        <option value="">Select business stage</option>
                        {ENGAGEMENT_SCOPES.map((scope) => (
                          <option key={scope} value={scope}>
                            {scope}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="min-w-0 w-full">
                    <label htmlFor="message" className="block text-xs font-semibold text-[#101318]">
                      Project Brief *
                    </label>
                    <textarea
                      id="message"
                      rows={3}
                      required
                      aria-invalid={Boolean(fieldErrors.message)}
                      value={formData.message}
                      onChange={(e) => {
                        setFormData({ ...formData, message: e.target.value });
                        if (fieldErrors.message) {
                          setFieldErrors((prev) => ({ ...prev, message: '' }));
                        }
                      }}
                      placeholder="Tell us briefly what you are building, your timeline, or challenges..."
                      className={`mt-1.5 w-full min-w-0 max-w-full box-border rounded-md border px-4 py-3 min-h-[96px] text-base sm:text-sm text-[#101318] placeholder-[#94A3B8] focus:bg-white focus:outline-none focus:ring-1 leading-relaxed ${
                        fieldErrors.message
                          ? 'border-red-500 bg-red-50/30 focus:border-red-500 focus:ring-red-500'
                          : 'border-black/[0.12] bg-[#F8FAFC] focus:border-[#2563EB] focus:ring-[#2563EB]'
                      }`}
                    />
                    {fieldErrors.message && (
                      <p role="alert" className="mt-1 text-xs text-red-600 font-medium">
                        {fieldErrors.message}
                      </p>
                    )}
                  </div>

                  {turnstileSiteKey && (
                    <div className="pt-1 min-w-0 max-w-full overflow-x-auto">
                      <div ref={turnstileContainerRef} className="min-h-[65px] max-w-full" />
                      {turnstileScriptError && (
                        <p role="alert" className="mt-1 text-xs text-amber-700 font-medium">
                          Verification widget failed to load. Please refresh or use WhatsApp / email above.
                        </p>
                      )}
                      {fieldErrors.turnstile && (
                        <p role="alert" className="mt-1 text-xs text-red-600 font-medium">
                          {fieldErrors.turnstile}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-1 space-y-2 min-w-0 w-full">
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-w-0 box-border flex items-center justify-center gap-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-6 py-3.5 min-h-[48px] text-sm font-semibold text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer disabled:opacity-60"
                    >
                      <span>{loading ? 'Submitting Enquiry...' : 'Submit Project Enquiry'}</span>
                      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                    </button>
                    <p className="text-center text-[11px] text-[#64748B]">
                      Submits directly to our team or prepares your brief for instant WhatsApp &amp; email follow-up.
                    </p>
                  </div>
                </form>
              )}

              {/* Verified Privacy Note */}
              <div className="mt-6 pt-4 border-t border-black/[0.06] text-center">
                <p className="text-[11px] text-[#94A3B8]">
                  {contact.footerPrivacy}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </EditableBlock>
  );
};

