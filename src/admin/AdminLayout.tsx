import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Inbox,
  FileEdit,
  FolderKanban,
  Briefcase,
  Film,
  Images,
  ExternalLink,
  LogOut,
  Menu,
  X,
  Save,
  Sparkles,
  Check,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useSiteContent } from '../context/ContentContext.tsx';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import type { AdminRoute } from '../utils/navigation.ts';

export type AdminNavView =
  | 'dashboard'
  | 'enquiries'
  | 'content'
  | 'work'
  | 'case-studies'
  | 'showreel'
  | 'media';

interface AdminLayoutProps {
  currentRoute: AdminRoute;
  activeView: AdminNavView;
  onNavigateAdmin: (route: AdminRoute, options?: { view?: AdminNavView }) => void;
  onNavigatePublic: () => void;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeView,
  onNavigateAdmin,
  onNavigatePublic,
  children,
}) => {
  const {
    siteData,
    storageBackend,
    adminEmail,
    isDraft,
    saveStatus,
    saveErrorMessage,
    draftConflict,
    saveDraft,
    reloadLatestDraft,
    overwriteRemoteDraftWithMine,
    dismissDraftConflict,
    publishToCodebase,
    deauthorize,
  } = useSiteContent();

  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isActionBusy, setIsActionBusy] = useState(false);
  const [actionToast, setActionToast] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const hamburgerButtonRef = useRef<HTMLButtonElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusTrap(isMobileDrawerOpen, mobileDrawerRef);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileDrawerOpen(false);
        hamburgerButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setActionToast({ type, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setActionToast(null), 4000);
  };

  const handleSaveDraft = async () => {
    if (isActionBusy) return;
    setIsActionBusy(true);
    try {
      const res = await saveDraft();
      if (res.success) {
        showToast(
          'success',
          res.message || 'Draft saved (live site remains unchanged until Publish Live)'
        );
      } else {
        showToast('error', res.message || 'Unable to save draft.');
      }
    } catch {
      showToast('error', 'Network error while saving draft.');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handlePublishLive = async () => {
    if (isActionBusy) return;
    setIsActionBusy(true);
    try {
      const res = await publishToCodebase();
      if (res.success) {
        showToast('success', res.message || 'Published live successfully.');
      } else {
        showToast('error', res.message || 'Unable to publish live.');
      }
    } catch {
      showToast('error', 'Network error while publishing live.');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleLogout = async () => {
    setIsMobileDrawerOpen(false);
    await deauthorize();
    onNavigateAdmin('/admin');
  };

  const navItems: Array<{
    id: AdminNavView;
    label: string;
    route: AdminRoute;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', route: '/admin/dashboard', icon: LayoutDashboard },
    { id: 'enquiries', label: 'Enquiries', route: '/admin/enquiries', icon: Inbox },
    { id: 'content', label: 'Website Content', route: '/admin/content', icon: FileEdit },
    { id: 'work', label: 'Selected Work', route: '/admin/portfolio', icon: FolderKanban },
    { id: 'case-studies', label: 'Case Studies', route: '/admin/portfolio', icon: Briefcase },
    { id: 'showreel', label: 'Showreel', route: '/admin/showreel', icon: Film },
    { id: 'media', label: 'Media Library', route: '/admin/media', icon: Images },
  ];

  const renderSidebarNav = (onSelectClose?: () => void) => (
    <div className="flex h-full flex-col justify-between bg-[#0B0F17] text-white">
      <div>
        <div className="border-b border-white/10 px-5 py-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <img
              src={siteData.config.logoWhite || '/assets/logo-white.png'}
              alt="SGS AI Marketing"
              className="h-7 w-auto object-contain mb-1.5"
              width={116}
              height={28}
            />
            <p className="text-xs font-semibold text-[#94A3B8] truncate">
              SGS AI Marketing CMS
            </p>
          </div>
          {onSelectClose && (
            <button
              type="button"
              onClick={onSelectClose}
              aria-label="Close admin navigation menu"
              className="inline-flex size-11 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav aria-label="CMS Administration" className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onNavigateAdmin(item.route, { view: item.id });
                  onSelectClose?.();
                }}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 min-h-[44px] text-sm font-medium transition cursor-pointer ${
                  isActive
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/10 p-3 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            onSelectClose?.();
            onNavigatePublic();
          }}
          className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-[#CBD5E1] hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          <span>View Public Website</span>
          <ExternalLink className="size-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            void handleLogout();
          }}
          className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-red-300 hover:bg-red-500/15 hover:text-red-200 transition cursor-pointer"
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#070A11] text-white flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block lg:w-[260px] lg:shrink-0 border-r border-white/10 sticky top-0 h-screen">
        {renderSidebarNav()}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer (<1024px) */}
      {isMobileDrawerOpen && (
        <div
          className="fixed inset-0 z-[160] lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => {
              setIsMobileDrawerOpen(false);
              hamburgerButtonRef.current?.focus();
            }}
          />
          <div
            ref={mobileDrawerRef}
            tabIndex={-1}
            className="relative z-10 w-[280px] max-w-[85vw] h-full border-r border-white/10 shadow-2xl overflow-y-auto focus:outline-none"
          >
            {renderSidebarNav(() => {
              setIsMobileDrawerOpen(false);
              hamburgerButtonRef.current?.focus();
            })}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Admin Header */}
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0D1119]/95 backdrop-blur-md px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                ref={hamburgerButtonRef}
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                aria-label="Open admin navigation menu"
                aria-expanded={isMobileDrawerOpen}
                className="lg:hidden inline-flex size-11 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  SGS AI Marketing CMS
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                  <span className="truncate max-w-[200px]">
                    {adminEmail || 'Verified Administrator'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      saveStatus === 'error'
                        ? 'text-red-300'
                        : isDraft
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    <span
                      className={`size-2 rounded-full ${
                        saveStatus === 'error'
                          ? 'bg-red-400'
                          : isDraft
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                    />
                    {saveStatus === 'saving'
                      ? 'Saving...'
                      : saveStatus === 'error'
                      ? 'Error'
                      : isDraft
                      ? 'Draft Active'
                      : storageBackend === 'supabase'
                      ? 'Published Live'
                      : 'Server Synced'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void handleSaveDraft();
                }}
                disabled={isActionBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 min-h-[44px] text-sm font-semibold text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isActionBusy ? (
                  <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                <span>Save Draft</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handlePublishLive();
                }}
                disabled={isActionBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 min-h-[44px] text-sm font-semibold text-white shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isActionBusy ? (
                  <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-4" aria-hidden="true" />
                )}
                <span>Publish Live</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleLogout();
                }}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 min-h-[44px] text-sm font-medium text-[#CBD5E1] hover:text-white hover:bg-white/5 transition cursor-pointer"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>

          {draftConflict && (
            <div
              role="alert"
              aria-live="assertive"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-sm text-amber-100"
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold text-amber-200">
                    Draft conflict detected — local changes are preserved
                  </p>
                  <p className="text-xs text-amber-100/85 break-words">
                    {draftConflict.message}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isActionBusy}
                  onClick={async () => {
                    if (isActionBusy) return;
                    setIsActionBusy(true);
                    try {
                      const res = await reloadLatestDraft();
                      showToast(res.success ? 'success' : 'error', res.message);
                    } finally {
                      setIsActionBusy(false);
                    }
                  }}
                  className="inline-flex items-center rounded-md border border-amber-300/40 bg-black/30 hover:bg-black/50 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                >
                  Reload Remote Draft
                </button>
                <button
                  type="button"
                  disabled={isActionBusy}
                  onClick={async () => {
                    if (isActionBusy) return;
                    setIsActionBusy(true);
                    try {
                      const res = await overwriteRemoteDraftWithMine();
                      showToast(res.success ? 'success' : 'error', res.message);
                    } finally {
                      setIsActionBusy(false);
                    }
                  }}
                  className="inline-flex items-center rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-black transition cursor-pointer disabled:opacity-50"
                >
                  Keep Mine &amp; Overwrite
                </button>
                <button
                  type="button"
                  onClick={dismissDraftConflict}
                  aria-label="Dismiss draft conflict notice"
                  className="inline-flex size-8 items-center justify-center rounded-md text-amber-200/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {(actionToast || (saveStatus === 'error' && saveErrorMessage && !draftConflict)) && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-3 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm ${
                actionToast?.type === 'error' || (!actionToast && saveStatus === 'error')
                  ? 'border-red-500/30 bg-red-500/10 text-red-200'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {actionToast?.type === 'error' || (!actionToast && saveStatus === 'error') ? (
                <AlertCircle className="size-4 shrink-0 text-red-400" aria-hidden="true" />
              ) : (
                <Check className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />
              )}
              <span>{actionToast?.text || saveErrorMessage}</span>
            </div>
          )}
        </header>

        {/* Active Workspace Page */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
