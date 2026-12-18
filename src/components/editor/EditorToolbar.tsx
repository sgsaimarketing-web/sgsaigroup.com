import React, { useState, useRef, useEffect, Suspense, lazy } from 'react';
import { useSiteContent, EditorTab } from '../../context/ContentContext.tsx';
import {
  Monitor,
  Tablet,
  Smartphone,
  MousePointerClick,
  Undo2,
  Redo2,
  Save,
  Download,
  X,
  Sparkles,
  RotateCcw,
  SlidersHorizontal,
  Check,
  RefreshCw,
  LogOut,
} from 'lucide-react';

const ExportModal = lazy(() =>
  import('./ExportModal.tsx').then((m) => ({ default: m.ExportModal }))
);

interface EditorToolbarProps {
  onToggleDrawer: () => void;
  isDrawerOpen: boolean;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  onToggleDrawer,
  isDrawerOpen,
}) => {
  const {
    storageBackend,
    adminEmail,
    isAuthorized,
    isEditorOpen,
    isClickToEditActive,
    toggleClickToEdit,
    closeEditor,
    deauthorize,
    activeTab,
    setActiveTab,
    previewDevice,
    setPreviewDevice,
    isDraft,
    canUndo,
    canRedo,
    undo,
    redo,
    saveDraft,
    saveStatus,
    saveErrorMessage,
    draftConflict,
    reloadLatestDraft,
    overwriteRemoteDraftWithMine,
    dismissDraftConflict,
    publishToCodebase,
    syncWithCodebase,
  } = useSiteContent();

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    detail?: string;
  } | null>(null);
  const [isPublishingLive, setIsPublishingLive] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    detail?: string;
  } | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const publishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (publishTimerRef.current) clearTimeout(publishTimerRef.current);
    };
  }, []);

  if (!isAuthorized || !isEditorOpen) return null;

  const handleManualSave = async () => {
    if (isSavingDraft) return;
    setIsSavingDraft(true);
    setSaveFeedback(null);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    try {
      const res = await saveDraft();
      if (res.success) {
        setSaveFeedback({ type: 'success', text: 'Saved!', detail: res.message });
      } else {
        setSaveFeedback({
          type: 'error',
          text: 'Save Failed',
          detail: res.message || 'Unable to save draft.',
        });
      }
    } catch {
      setSaveFeedback({
        type: 'error',
        text: 'Save Failed',
        detail: 'Network error while saving draft.',
      });
    } finally {
      setIsSavingDraft(false);
      saveTimerRef.current = setTimeout(() => setSaveFeedback(null), 3000);
    }
  };

  const handleDirectPublishLive = async () => {
    if (isPublishingLive) return;
    setIsPublishingLive(true);
    setPublishFeedback(null);
    if (publishTimerRef.current) clearTimeout(publishTimerRef.current);

    try {
      const res = await publishToCodebase();
      if (res.success) {
        setPublishFeedback({
          type: 'success',
          text: storageBackend === 'supabase' ? 'Published Live!' : 'Live on Server!',
          detail: res.message,
        });
      } else {
        setPublishFeedback({
          type: 'error',
          text: 'Publish Failed',
          detail: res.message || 'Unable to publish live.',
        });
      }
      publishTimerRef.current = setTimeout(() => setPublishFeedback(null), 4000);
    } catch {
      setPublishFeedback({
        type: 'error',
        text: 'Publish Failed',
        detail: 'Network error while publishing live.',
      });
      publishTimerRef.current = setTimeout(() => setPublishFeedback(null), 4000);
    } finally {
      setIsPublishingLive(false);
    }
  };

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'hero', label: '01 Hero' },
    { id: 'whoweare', label: '02 Who We Are' },
    { id: 'industries', label: '03 Industries' },
    { id: 'expertise', label: '04 Expertise' },
    { id: 'work', label: '05 Work' },
    { id: 'contact', label: '06 Contact' },
    { id: 'growth', label: '07 SEO & Ads' },
  ];

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-[150] h-14 bg-[#0F1218]/95 backdrop-blur-md border-b border-white/10 text-white flex items-center justify-between px-4 select-none shadow-2xl">
        {/* Left: Brand & Status Badge */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display font-extrabold tracking-tight text-xs uppercase bg-white/10 px-2 py-0.5 rounded text-white border border-white/10">
              SGS Studio
            </span>
            <span className="text-xs font-semibold text-white/80 hidden sm:inline">
              Visual CMS
            </span>
          </div>

          <div className="h-4 w-[1px] bg-white/10 hidden sm:block" />

          {/* Persistent Storage Status Indicator */}
          <div
            className="flex items-center gap-1.5 text-[11px] font-mono"
            title={saveErrorMessage || (adminEmail ? `Signed in as ${adminEmail}` : undefined)}
          >
            {saveStatus === 'saving' ? (
              <>
                <RefreshCw className="size-3 text-sky-400 animate-spin" />
                <span className="text-sky-300 hidden md:inline">
                  {storageBackend === 'supabase' ? 'Syncing Supabase...' : 'Syncing Server...'}
                </span>
              </>
            ) : saveStatus === 'error' ? (
              <>
                <span className="size-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-rose-300 hidden md:inline">Save Error</span>
              </>
            ) : (
              <>
                <span className="size-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <span className="text-emerald-300 hidden md:inline">
                  {storageBackend === 'supabase' ? 'Supabase Live' : 'Local Server Saved'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Device Preview Switcher & Section Tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Device Switcher */}
          <div className="flex items-center rounded-lg bg-black/50 p-0.5 border border-white/10" role="group" aria-label="Device preview">
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              title="Laptop Preview (100%)"
              aria-label="Laptop preview"
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                previewDevice === 'desktop'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <Monitor className="size-3.5" />
              <span className="hidden md:inline">Laptop</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('tablet')}
              title="Tablet Preview (768px)"
              aria-label="Tablet preview"
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                previewDevice === 'tablet'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <Tablet className="size-3.5" />
              <span className="hidden md:inline">Tablet</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              title="Mobile Preview (390px)"
              aria-label="Mobile preview"
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                previewDevice === 'mobile'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <Smartphone className="size-3.5" />
              <span className="hidden md:inline">Mobile</span>
            </button>
          </div>

          {/* Click to Edit Toggle */}
          <button
            type="button"
            onClick={toggleClickToEdit}
            title="Toggle Visual Click-to-Edit outlines"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              isClickToEditActive
                ? 'bg-[#2563EB] text-white shadow'
                : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white'
            }`}
          >
            <MousePointerClick className="size-3.5" />
            <span className="hidden lg:inline">
              {isClickToEditActive ? 'Click-to-Edit ON' : 'Click-to-Edit'}
            </span>
          </button>

          {/* Section Fast Jumper */}
          <div className="hidden xl:flex items-center gap-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  if (!isDrawerOpen) onToggleDrawer();
                }}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition ${
                  activeTab === t.id && isDrawerOpen
                    ? 'bg-white/20 text-white'
                    : 'text-white/50 hover:text-white hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: History, Save & Publish */}
        <div className="flex items-center gap-2">
          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white disabled:opacity-20 transition"
            >
              <Undo2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white disabled:opacity-20 transition"
            >
              <Redo2 className="size-3.5" />
            </button>
          </div>

          {/* Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleDrawer}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              isDrawerOpen
                ? 'bg-white/20 text-white'
                : 'bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="size-3.5" />
            <span className="hidden sm:inline">{isDrawerOpen ? 'Hide Editor' : 'Edit Section'}</span>
          </button>

          {/* Sync to Codebase Default if Draft is Active */}
          {isDraft && (
            <button
              type="button"
              onClick={async () => {
                const res = await syncWithCodebase();
                if (!res.success) {
                  setSaveFeedback({
                    type: 'error',
                    text: 'Discard Failed',
                    detail: res.message,
                  });
                }
              }}
              title="Discard private draft and sync back to published live site"
              className="hidden lg:flex items-center gap-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 px-2 py-1 text-[11px] font-semibold text-amber-300 transition cursor-pointer"
            >
              <RotateCcw className="size-3" />
              <span>Sync Live Site</span>
            </button>
          )}

          {/* Save Draft */}
          <button
            type="button"
            disabled={isSavingDraft}
            onClick={() => {
              void handleManualSave();
            }}
            title={saveFeedback?.detail || 'Save private draft'}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50 ${
              saveFeedback?.type === 'error'
                ? 'bg-rose-600 hover:bg-rose-500'
                : saveFeedback?.type === 'success'
                ? 'bg-emerald-600/80'
                : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            {isSavingDraft ? (
              <RefreshCw className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            <span className="hidden sm:inline">
              {isSavingDraft ? 'Saving...' : saveFeedback?.text || 'Save'}
            </span>
          </button>

          {/* Direct 1-Click Publish Live to Codebase */}
          <button
            type="button"
            onClick={() => {
              void handleDirectPublishLive();
            }}
            disabled={isPublishingLive}
            title={
              publishFeedback?.detail ||
              'Publish all active edits live (all visitors & devices will see it immediately)'
            }
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white shadow-lg transition cursor-pointer disabled:opacity-50 ${
              publishFeedback?.type === 'error'
                ? 'bg-rose-600 shadow-rose-500/25'
                : publishFeedback?.type === 'success'
                ? 'bg-emerald-600 shadow-emerald-500/25'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] shadow-[#2563EB]/25'
            }`}
          >
            {isPublishingLive ? (
              <RefreshCw className="size-3.5 animate-spin" />
            ) : publishFeedback?.type === 'success' ? (
              <Check className="size-3.5 text-white" />
            ) : (
              <Sparkles className="size-3.5 text-sky-200" />
            )}
            <span>
              {isPublishingLive
                ? 'Publishing...'
                : publishFeedback?.text || 'Publish Live'}
            </span>
          </button>

          {/* More Export Options */}
          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            title="More export & backup options (.ts / .json)"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition cursor-pointer"
          >
            <Download className="size-3.5" />
          </button>

          {/* Sign Out */}
          <button
            type="button"
            onClick={() => {
              void deauthorize();
            }}
            title={adminEmail ? `Sign out (${adminEmail})` : 'Lock & Sign Out'}
            aria-label="Sign out of CMS"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-white/50 hover:text-rose-300 transition cursor-pointer"
          >
            <LogOut className="size-4" />
          </button>

          {/* Exit / Close */}
          <button
            type="button"
            onClick={closeEditor}
            title="Close Visual Editor"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition"
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      {draftConflict && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-14 inset-x-0 z-[149] bg-amber-950/95 border-b border-amber-500/40 px-4 py-2 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md shadow-lg"
        >
          <p className="font-medium truncate">
            Draft conflict: {draftConflict.message} (local edits preserved)
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void reloadLatestDraft();
              }}
              className="rounded border border-amber-300/40 bg-black/30 hover:bg-black/50 px-2.5 py-1 font-semibold text-white cursor-pointer"
            >
              Reload Remote
            </button>
            <button
              type="button"
              onClick={() => {
                void overwriteRemoteDraftWithMine();
              }}
              className="rounded bg-amber-500 hover:bg-amber-400 px-2.5 py-1 font-semibold text-black cursor-pointer"
            >
              Keep Mine &amp; Overwrite
            </button>
            <button
              type="button"
              onClick={dismissDraftConflict}
              aria-label="Dismiss conflict banner"
              className="p-1 text-amber-200 hover:text-white cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Export / Publish Modal */}
      {isExportOpen && (
        <Suspense fallback={null}>
          <ExportModal isOpen={isExportOpen} onClose={() => setIsExportOpen(false)} />
        </Suspense>
      )}
    </>
  );
};
