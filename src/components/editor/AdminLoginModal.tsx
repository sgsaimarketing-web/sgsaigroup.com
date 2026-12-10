import React, { useState, useEffect, useRef } from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.ts';

interface AdminLoginModalProps {
  onReturnHome?: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({ onReturnHome }) => {
  const {
    storageBackend,
    serverAuthMode,
    canUseEditor,
    isPasscodeModalOpen,
    closePasscodeModal,
    openEditor,
    signInWithSupabase,
    authorizePasscode,
    setupAdminPasscode,
  } = useSiteContent();

  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const authModalRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(isPasscodeModalOpen && !canUseEditor, authModalRef);

  useEffect(() => {
    if (!isPasscodeModalOpen || canUseEditor) {
      setPasscode('');
      setErrorMsg(null);
      setIsSubmitting(false);
      return;
    }
    authModalRef.current?.focus();
  }, [isPasscodeModalOpen, canUseEditor]);

  if (!isPasscodeModalOpen || canUseEditor) {
    return null;
  }

  const handleReturnToPublicSite = () => {
    closePasscodeModal();
    if (onReturnHome) {
      onReturnHome();
    } else if (typeof window !== 'undefined') {
      window.location.href = '/';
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

  return (
    <main
      aria-labelledby="cms-passcode-title"
      className="min-h-screen w-full flex flex-col items-center justify-center bg-[#070A11] px-4 py-12 text-white"
    >
      <div
        ref={authModalRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#10141D] p-7 sm:p-8 text-white shadow-2xl focus:outline-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#38BDF8]">
            Private Studio Admin
          </p>
          <span className="rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wider bg-[#2563EB]/20 text-[#38BDF8] border border-[#2563EB]/30">
            {storageBackend === 'supabase' ? 'Supabase Auth' : 'Server Auth'}
          </span>
        </div>

        <h1 id="cms-passcode-title" className="text-xl font-bold tracking-tight text-white mb-2">
          SGS Studio CMS Dashboard
        </h1>

        <p className="text-sm text-[#94A3B8] mb-5 leading-relaxed">
          {storageBackend === 'supabase'
            ? 'Sign in with your authorized Supabase Admin email & password to edit content and publish live.'
            : serverAuthMode === 'setup_required'
            ? 'First-run studio setup: choose an administrator passcode (minimum 6 characters).'
            : serverAuthMode === 'env'
            ? 'Enter the CMS_PASSCODE configured in environment secrets (or configure Supabase Auth for multi-admin login).'
            : 'Enter your administrator passcode to open the visual CMS dashboard.'}
        </p>

        <form onSubmit={handlePasscodeSubmit} className="space-y-3.5">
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
                className="w-full rounded-lg border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white focus:border-[#2563EB] focus:outline-none"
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
              className="w-full rounded-lg border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-sm text-red-400 leading-relaxed">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleReturnToPublicSite}
              className="rounded-lg px-2 py-2 min-h-[40px] text-sm text-[#94A3B8] hover:text-white transition cursor-pointer"
            >
              ← Return to Public Site
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 min-h-[44px] type-btn text-white cursor-pointer disabled:opacity-50"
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
    </main>
  );
};

