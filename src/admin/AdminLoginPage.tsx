import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Lock, AlertCircle, RefreshCw } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';

interface AdminLoginPageProps {
  onSuccessRedirect: () => void;
  onReturnToPublicSite: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onSuccessRedirect,
  onReturnToPublicSite,
}) => {
  const {
    siteData,
    storageBackend,
    serverAuthMode,
    adminAuthState,
    adminAuthError,
    sessionExpiredNotice,
    missingEnvVars,
    canUseEditor,
    adminEmail,
    clearSessionExpiredNotice,
    signInWithSupabase,
    authorizePasscode,
    setupAdminPasscode,
    deauthorize,
  } = useSiteContent();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isLocalServerReady =
    storageBackend === 'server' && serverAuthMode !== 'unknown';
  const showMissingConfigBanner =
    adminAuthState === 'authentication-error' && !isLocalServerReady;

  useEffect(() => {
    if (canUseEditor && adminAuthState === 'authenticated-admin') {
      onSuccessRedirect();
    }
  }, [canUseEditor, adminAuthState, onSuccessRedirect]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    clearSessionExpiredNotice();
    setIsSubmitting(true);

    try {
      const result =
        storageBackend === 'supabase'
          ? await signInWithSupabase(email, password)
          : serverAuthMode === 'setup_required'
          ? await setupAdminPasscode(password)
          : await authorizePasscode(password);

      if (result.success) {
        setPassword('');
        setErrorMsg(null);
        onSuccessRedirect();
      } else {
        setErrorMsg(
          result.error || 'Unable to sign in. Check your credentials and try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (
    adminAuthState === 'checking-session' ||
    adminAuthState === 'checking-role'
  ) {
    return (
      <main
        role="status"
        aria-live="polite"
        className="min-h-screen w-full bg-[#070A11] text-white flex flex-col items-center justify-center px-4 py-12"
      >
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#10141D] p-8 text-center shadow-2xl space-y-3">
          <RefreshCw className="size-6 text-[#38BDF8] animate-spin mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white">SGS AI Marketing CMS</h1>
          <p className="text-sm text-[#94A3B8]">
            Checking existing administrator session...
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#070A11] text-white flex flex-col justify-between px-4 py-8 sm:py-12">
      <div aria-hidden="true" />

      <main className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-white/10 bg-[#10141D] p-6 sm:p-8 shadow-2xl">
          {/* SGS AI Marketing Brand Logo */}
          <div className="mb-6 flex items-center justify-between gap-3">
            <img
              src={siteData.config.logoWhite || '/assets/logo-white.png'}
              alt="SGS AI Marketing"
              className="h-9 w-auto object-contain"
              width={140}
              height={36}
            />
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2563EB]/30 bg-[#2563EB]/15 px-2.5 py-1 text-xs font-semibold text-[#93C5FD]">
              <Lock className="size-3.5" aria-hidden="true" />
              <span>CMS Portal</span>
            </span>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#38BDF8] mb-2">
            SECURE WEBSITE ADMINISTRATION
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white mb-2">
            SGS AI Marketing CMS
          </h1>
          <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
            Sign in with your authorised administrator account.
          </p>

          {sessionExpiredNotice && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200"
            >
              <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
              <span>{sessionExpiredNotice}</span>
            </div>
          )}

          {adminAuthState === 'access-denied' && (
            <div
              role="alert"
              aria-live="polite"
              className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200 space-y-2"
            >
              <p className="font-semibold text-white">Access Denied</p>
              <p>
                {adminAuthError ||
                  'Your signed-in account does not have administrator permissions for this CMS.'}
              </p>
              {adminEmail && (
                <p className="text-xs text-red-300/80">Signed in as {adminEmail}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  void deauthorize();
                }}
                className="mt-1 inline-flex items-center rounded-md border border-red-400/30 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500/20 transition cursor-pointer"
              >
                Sign out and switch account
              </button>
            </div>
          )}

          {showMissingConfigBanner && (
            <div
              role="alert"
              aria-live="polite"
              className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200 space-y-2"
            >
              <p className="font-semibold text-white">Configuration Error</p>
              <p>
                {adminAuthError ||
                  'Supabase authentication environment variables are not configured.'}
              </p>
              {missingEnvVars.length > 0 && (
                <p className="text-xs text-amber-300">
                  Missing variable(s): {missingEnvVars.join(', ')}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {(storageBackend === 'supabase' || !isLocalServerReady) && (
              <div>
                <label
                  htmlFor="cms-admin-email"
                  className="block text-sm font-medium text-[#E2E8F0] mb-1.5"
                >
                  Administrator Email
                </label>
                <input
                  id="cms-admin-email"
                  type="email"
                  required
                  autoComplete="username"
                  disabled={isSubmitting || showMissingConfigBanner}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="admin@sgsaigroup.com"
                  className="w-full min-w-0 rounded-lg border border-white/15 bg-black/60 px-3.5 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 disabled:opacity-60"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="cms-admin-password"
                className="block text-sm font-medium text-[#E2E8F0] mb-1.5"
              >
                {storageBackend === 'supabase' || !isLocalServerReady
                  ? 'Password'
                  : serverAuthMode === 'setup_required'
                  ? 'Create Studio Passcode (6+ chars)'
                  : 'Password'}
              </label>
              <div className="relative flex items-center">
                <input
                  id="cms-admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  disabled={isSubmitting || showMissingConfigBanner}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={
                    storageBackend === 'supabase' || !isLocalServerReady
                      ? 'Enter administrator password'
                      : 'Enter studio passcode'
                  }
                  className="w-full min-w-0 rounded-lg border border-white/15 bg-black/60 pl-3.5 pr-12 py-2.5 min-h-[44px] type-control text-white placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 inline-flex size-9 items-center justify-center rounded-md text-[#94A3B8] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                aria-live="polite"
                className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200"
              >
                <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || showMissingConfigBanner}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-3 min-h-[44px] text-sm font-semibold text-white transition focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-2 focus:ring-offset-[#10141D] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
                  <span>Signing In...</span>
                </>
              ) : (
                <span>Sign In to CMS</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-center">
            <button
              type="button"
              onClick={onReturnToPublicSite}
              className="inline-flex items-center justify-center rounded-md px-3 py-2 min-h-[44px] text-sm font-medium text-[#CBD5E1] hover:text-white transition focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer"
            >
              Return to Public Website
            </button>
          </div>
        </div>
      </main>

      <footer className="mt-8 text-center">
        <p className="text-xs text-[#94A3B8]">
          Private administrative access · Authorised users only
        </p>
      </footer>
    </div>
  );
};
