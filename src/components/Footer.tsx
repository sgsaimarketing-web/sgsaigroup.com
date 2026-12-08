import React, { useState, useEffect, useRef } from 'react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { Lock, Sliders } from 'lucide-react';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import { trackConversionEvent } from '../utils/analytics.ts';
import { getActiveSocialChannels, OfficialSocialPlatform } from '../utils/socialChannels.ts';
import { scrollToSection } from '../utils/navigation.ts';

interface FooterProps {
  onNavigatePrivacy?: () => void;
  onNavigateSection?: (href: string) => void;
}

const SocialPlatformIcon: React.FC<{ platform: OfficialSocialPlatform }> = ({ platform }) => {
  switch (platform) {
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden="true">
          <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden="true">
          <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]" aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden="true">
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.19C1.96 8.9 1.96 12 1.96 12s0 3.1.46 4.81a2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95c.46-1.71.46-4.81.46-4.81s0-3.1-.46-4.81zM9.98 15.1V8.9L15.4 12l-5.42 3.1z" />
        </svg>
      );
  }
};

export const Footer: React.FC<FooterProps> = ({
  onNavigatePrivacy,
  onNavigateSection,
}) => {
  const {
    siteData,
    storageBackend,
    serverAuthMode,
    isAuthorized,
    isPasscodeModalOpen,
    openPasscodeModal,
    closePasscodeModal,
    toggleEditor,
    openEditor,
    signInWithSupabase,
    authorizePasscode,
    setupAdminPasscode,
  } = useSiteContent();
  const device = useEffectiveDevice();
  const config = siteData.config;
  const navLinks = siteData.navLinks;
  const contact = siteData.contact;
  const activeSocialLinks = getActiveSocialChannels(siteData.social);

  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const authModalRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(isPasscodeModalOpen, authModalRef);

  useEffect(() => {
    if (!isPasscodeModalOpen) {
      setPasscode('');
      setErrorMsg(null);
      setIsSubmitting(false);
      return;
    }
    authModalRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePasscodeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPasscodeModalOpen, closePasscodeModal]);

  const handleAdminClick = () => {
    if (isAuthorized) {
      toggleEditor();
    } else {
      openPasscodeModal();
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const result =
        storageBackend === 'supabase'
          ? await signInWithSupabase(email, passcode)
          : serverAuthMode === 'setup_required'
          ? await setupAdminPasscode(passcode)
          : await authorizePasscode(passcode);

      if (result.success) {
        closePasscodeModal();
        openEditor('hero');
        setPasscode('');
        setErrorMsg(null);
      } else {
        setErrorMsg(result.error || 'Authentication failed. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const gridClass =
    device === 'laptop'
      ? 'grid-cols-12 gap-12 py-16 px-6 lg:px-8'
      : device === 'tablet'
      ? 'grid-cols-2 gap-10 py-14 px-6'
      : 'grid-cols-1 gap-8 py-12 px-5';

  return (
    <footer className="relative bg-[#101318] text-white border-t border-white/[0.08]">
      <div className={`mx-auto grid max-w-7xl ${gridClass}`}>
        {/* Brand Architecture Column */}
        <div
          className={`${
            device === 'laptop' ? 'col-span-5' : device === 'tablet' ? 'col-span-2' : ''
          } flex flex-col justify-between`}
        >
          <div>
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateSection) {
                  onNavigateSection('#top');
                } else {
                  scrollToSection('#top', { historyMode: 'push' });
                }
              }}
              className="inline-flex items-center gap-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2563EB] rounded-sm"
              aria-label="SGS AI Group home"
            >
              <img
                src={config.logoWhite}
                alt={config.brandName}
                className="h-10 sm:h-12 w-auto object-contain"
                width={180}
                height={48}
              />
            </a>
          </div>

          <div className="mt-5 sm:mt-6 pt-5 border-t border-white/[0.06]">
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              <strong className="text-white font-semibold">{config.brandName}</strong> is the public umbrella brand of{' '}
              <strong className="text-white font-semibold">{config.marketingBrandName}</strong>.{' '}
              <strong className="text-white font-semibold">NIRAE AI</strong> is the technology and product-development brand.
            </p>
          </div>
        </div>

        {/* Footer Navigation matching Mockup */}
        <nav
          className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${
            device === 'laptop' ? 'col-span-4' : ''
          }`}
          aria-label="Footer Navigation"
        >
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateSection) {
                  onNavigateSection(item.href);
                } else {
                  scrollToSection(item.href, { historyMode: 'push' });
                }
              }}
              className="type-btn text-[#94A3B8] hover:text-white transition-colors py-2 min-h-[44px] sm:min-h-[40px] flex items-center"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Contact Quick Information & Official Social Channels */}
        <div
          className={`text-[#94A3B8] ${
            device === 'laptop' ? 'col-span-3' : ''
          } space-y-2.5`}
        >
          <p className="type-eyebrow text-white mb-3">
            Regional Presence
          </p>
          <a
            href={`mailto:${config.email}`}
            onClick={() => {
              trackConversionEvent('email_click', { placement: 'footer' });
              trackConversionEvent('email_enquiry_click', { placement: 'footer' });
            }}
            className="type-btn text-white hover:text-[#2563EB] transition-colors min-h-[44px] sm:min-h-0 inline-flex items-center break-all"
          >
            {config.email}
          </a>
          <p className="type-meta text-[#94A3B8]">
            {config.regions}
          </p>
          <div className="pt-1 flex flex-col items-start gap-1">
            <a
              href={`https://wa.me/${(config.phoneTK || '+601139440907').replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                trackConversionEvent('whatsapp_click', { placement: 'footer' });
                trackConversionEvent('whatsapp_enquiry_click', { placement: 'footer' });
              }}
              className="min-h-[44px] sm:min-h-0 py-1 sm:py-0 inline-flex items-center text-sm font-medium text-[#94A3B8] hover:text-white transition-colors"
            >
              WhatsApp / TK: {config.phoneTK}
            </a>
            {config.phoneAppointments && (
              <a
                href={`tel:${config.phoneAppointments.replace(/[^+\d]/g, '')}`}
                onClick={() => trackConversionEvent('consultation_cta_click', { placement: 'footer_appointments' })}
                className="min-h-[44px] sm:min-h-0 py-1 sm:py-0 inline-flex items-center text-sm font-medium text-[#94A3B8] hover:text-white transition-colors"
              >
                Appointments: {config.phoneAppointments}
              </a>
            )}
          </div>
          {activeSocialLinks.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06]">
              <p className="type-eyebrow text-white/90 mb-2.5">
                Official Social Channels
              </p>
              <div
                className="flex flex-wrap items-center gap-2.5"
                role="group"
                aria-label="Official Social Channels"
              >
                {activeSocialLinks.map((item) => (
                  <a
                    key={item.key}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`SGS AI Marketing on ${item.label}`}
                    title={item.label}
                    className="inline-flex size-11 sm:size-10 min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-white/15 bg-white/[0.02] text-[#CBD5E1] transition-colors hover:border-white/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101318]"
                  >
                    <SocialPlatformIcon platform={item.key} />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Copyright Bar & Discreet Private CMS Trigger */}
      <div className="border-t border-white/[0.06] bg-[#0C0E12] py-5 sm:py-6 text-[#94A3B8]">
        <div
          className={`mx-auto max-w-7xl ${
            device === 'mobile' ? 'px-5 flex-col items-start' : 'px-6 lg:px-8 flex-row items-center justify-between'
          } flex gap-3`}
        >
          <div>
            <p className="type-meta text-[#94A3B8]">
              {config.copyright && config.copyright.includes('SA0658351-U')
                ? config.copyright
                : `${config.copyright || '© 2026 SGS AI Marketing. All rights reserved.'} · SSM Registration No. SA0658351-U`}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="/privacy"
              onClick={(e) => {
                if (onNavigatePrivacy) {
                  e.preventDefault();
                  onNavigatePrivacy();
                }
              }}
              className="type-meta text-[#CBD5E1] hover:text-white underline underline-offset-4 transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm"
            >
              Privacy Notice
            </a>

            {isAuthorized && (
              <button
                type="button"
                onClick={handleAdminClick}
                title="Private Website Content & Design Editor (Ctrl+Shift+E)"
                aria-label="Private Website Content & Design Editor"
                className="p-2 rounded text-[#475569] hover:text-[#94A3B8] transition cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
              >
                <Sliders className="size-3.5 text-[#2563EB]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Unified Accessible Admin Sign-In Modal (Supabase Auth or Local Server Setup/Login) */}
      {isPasscodeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cms-passcode-title"
          onClick={closePasscodeModal}
          className="fixed inset-0 z-[250] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div
            ref={authModalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-white/10 bg-[#161B22] p-6 text-white shadow-2xl focus:outline-none"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 id="cms-passcode-title" className="type-card-title text-white">
                SGS Studio Access
              </h3>
              <span className="rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wider bg-[#2563EB]/20 text-[#38BDF8] border border-[#2563EB]/30">
                {storageBackend === 'supabase' ? 'Supabase Auth' : 'Local Server'}
              </span>
            </div>

            <p className="text-sm text-[#94A3B8] mb-4 leading-relaxed">
              {storageBackend === 'supabase'
                ? 'Sign in with your authorized Supabase Admin email & password to edit and publish live.'
                : serverAuthMode === 'setup_required'
                ? 'First-run studio setup: choose an administrator passcode (minimum 6 characters).'
                : serverAuthMode === 'env'
                ? 'Enter the CMS_PASSCODE configured in environment secrets (or add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY for Supabase Auth).'
                : 'Enter your administrator passcode to open the visual CMS editor.'}
            </p>

            <form onSubmit={handlePasscodeSubmit} className="space-y-3">
              {storageBackend === 'supabase' && (
                <div>
                  <label htmlFor="cms-admin-email" className="sr-only">
                    Admin Email
                  </label>
                  <input
                    id="cms-admin-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Admin email"
                    aria-label="Administrator email"
                    className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-2.5 min-h-[44px] type-control text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="cms-admin-password" className="sr-only">
                  {storageBackend === 'supabase' ? 'Password' : 'Passcode'}
                </label>
                <input
                  id="cms-admin-password"
                  type="password"
                  required
                  autoFocus={storageBackend !== 'supabase'}
                  autoComplete="current-password"
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={
                    storageBackend === 'supabase'
                      ? 'Enter Supabase admin password'
                      : serverAuthMode === 'setup_required'
                      ? 'Create studio passcode (6+ chars)'
                      : 'Enter studio passcode'
                  }
                  aria-label="Administrator password or passcode"
                  className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-2.5 min-h-[44px] type-control text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              {errorMsg && (
                <p role="alert" className="text-sm text-red-400 leading-relaxed">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closePasscodeModal}
                  className="rounded-lg px-3 py-2 min-h-[40px] type-btn text-white/70 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 min-h-[40px] type-btn text-white cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Verifying...'
                    : storageBackend === 'supabase'
                    ? 'Sign In & Unlock'
                    : serverAuthMode === 'setup_required'
                    ? 'Save & Unlock'
                    : 'Unlock CMS'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </footer>
  );
};
