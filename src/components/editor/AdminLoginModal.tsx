import React, { useState, useEffect, useRef } from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.ts';

export const AdminLoginModal: React.FC = () => {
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePasscodeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPasscodeModalOpen, canUseEditor, closePasscodeModal]);

  if (!isPasscodeModalOpen || canUseEditor) {
    return null;
  }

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
  );
};
