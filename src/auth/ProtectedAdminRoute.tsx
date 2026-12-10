import React, { useEffect } from 'react';
import { ShieldAlert, Lock, RefreshCw } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import type { AdminRoute } from '../utils/navigation.ts';

interface ProtectedAdminRouteProps {
  currentRoute: AdminRoute;
  onRedirectToLogin: (intendedRoute: AdminRoute) => void;
  onNavigateHome: () => void;
  children: React.ReactNode;
}

export const ProtectedAdminRoute: React.FC<ProtectedAdminRouteProps> = ({
  currentRoute,
  onRedirectToLogin,
  onNavigateHome,
  children,
}) => {
  const {
    storageBackend,
    serverAuthMode,
    adminAuthState,
    adminAuthError,
    missingEnvVars,
    adminEmail,
    canUseEditor,
    deauthorize,
  } = useSiteContent();

  const isLocalServerConfigured =
    storageBackend === 'server' && serverAuthMode !== 'unknown';

  const isEffectiveMissingConfig =
    adminAuthState === 'authentication-error' && !isLocalServerConfigured;

  useEffect(() => {
    if (
      adminAuthState === 'unauthenticated' ||
      (isEffectiveMissingConfig && currentRoute !== '/admin')
    ) {
      onRedirectToLogin(currentRoute);
    }
  }, [adminAuthState, isEffectiveMissingConfig, currentRoute, onRedirectToLogin]);

  if (
    adminAuthState === 'checking-session' ||
    adminAuthState === 'checking-role'
  ) {
    return (
      <main
        role="status"
        aria-live="polite"
        className="min-h-screen w-full bg-[#070A11] text-white flex flex-col items-center justify-center px-4"
      >
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-[#10141D] px-8 py-7 text-center shadow-2xl">
          <RefreshCw className="size-6 text-[#38BDF8] animate-spin" aria-hidden="true" />
          <h1 className="text-base font-semibold text-white">
            Verifying Administrator Session
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Checking authentication and role permissions...
          </p>
        </div>
      </main>
    );
  }

  if (adminAuthState === 'access-denied') {
    return (
      <main className="min-h-screen w-full bg-[#070A11] text-white flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-[#10141D] p-7 text-center shadow-2xl space-y-4">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
            <ShieldAlert className="size-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-white">Access Denied</h1>
          <p role="alert" aria-live="polite" className="text-sm text-[#CBD5E1] leading-relaxed">
            {adminAuthError ||
              'This account is signed in, but does not hold administrator privileges for SGS AI Marketing CMS.'}
          </p>
          {adminEmail && (
            <p className="text-xs text-[#94A3B8]">Signed in as {adminEmail}</p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="rounded-lg border border-white/15 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#CBD5E1] hover:text-white hover:border-white/30 transition cursor-pointer"
            >
              Return to Public Website
            </button>
            <button
              type="button"
              onClick={() => {
                void deauthorize();
              }}
              className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white transition cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (adminAuthState === 'authentication-error' && !isLocalServerConfigured) {
    return (
      <main className="min-h-screen w-full bg-[#070A11] text-white flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-[#10141D] p-7 shadow-2xl space-y-4">
          <div className="flex items-center gap-2.5 text-amber-400">
            <Lock className="size-5 shrink-0" aria-hidden="true" />
            <h1 className="text-lg font-bold text-white">Administration Configuration Required</h1>
          </div>
          <p role="alert" aria-live="polite" className="text-sm text-[#CBD5E1] leading-relaxed">
            {adminAuthError ||
              'Authentication service is currently unavailable. Verify your deployment environment variables.'}
          </p>
          {missingEnvVars.length > 0 && (
            <div className="rounded-lg border border-white/10 bg-black/50 p-3 text-xs text-[#94A3B8]">
              <p className="font-semibold text-white mb-1">Missing environment variables:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {missingEnvVars.map((envName) => (
                  <li key={envName}>{envName}</li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            onClick={onNavigateHome}
            className="w-full rounded-lg border border-white/15 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#CBD5E1] hover:text-white hover:border-white/30 transition cursor-pointer"
          >
            Return to Public Website
          </button>
        </div>
      </main>
    );
  }

  if (!canUseEditor || adminAuthState !== 'authenticated-admin') {
    return (
      <main
        role="status"
        aria-live="polite"
        className="min-h-screen w-full bg-[#070A11] text-white flex items-center justify-center px-4"
      >
        <p className="text-sm text-[#94A3B8]">Redirecting to administrator login...</p>
      </main>
    );
  }

  return <>{children}</>;
};
