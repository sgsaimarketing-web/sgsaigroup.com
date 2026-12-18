import React, { useEffect, useMemo, useState } from 'react';
import { Check, Film, Image as ImageIcon, Loader2, Search, X } from 'lucide-react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import {
  loadMediaLibraryCatalog,
  type CmsMediaCatalogItem,
} from '../../lib/cmsMediaLibrary.ts';
import { formatBytesCompact } from '../../lib/mediaUpload.ts';

interface MediaAssetPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAsset: (asset: CmsMediaCatalogItem) => void;
  allowedKinds?: Array<'image' | 'video'>;
  title?: string;
}

export const MediaAssetPickerModal: React.FC<MediaAssetPickerModalProps> = ({
  isOpen,
  onClose,
  onSelectAsset,
  allowedKinds = ['image', 'video'],
  title = 'Select from Media Library',
}) => {
  const { siteData, getCmsAuthHeaders } = useSiteContent();
  const [items, setItems] = useState<CmsMediaCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'image' | 'video' | 'cover'>(
    allowedKinds.length === 1 ? allowedKinds[0] : 'all'
  );

  useEffect(() => {
    if (!isOpen) return;
    setKindFilter(allowedKinds.length === 1 ? allowedKinds[0] : 'all');
    let cancelled = false;
    setLoading(true);
    setError(null);

    loadMediaLibraryCatalog({
      usageContext: {
        draftData: siteData,
      },
      authHeaders: getCmsAuthHeaders(),
      includeVersionHistory: false,
    })
      .then((res) => {
        if (!cancelled) {
          setItems(res.items.filter((i) => !i.trashedAt));
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Unable to load Media Library assets.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (!allowedKinds.includes(item.mediaKind)) return false;
      if (kindFilter === 'image' && item.mediaKind !== 'image') return false;
      if (kindFilter === 'video' && item.mediaKind !== 'video') return false;
      if (kindFilter === 'cover' && !item.isCoverAsset) return false;
      if (!q) return true;
      return (
        item.displayName.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.publicUrl.toLowerCase().includes(q) ||
        item.usages.some((u) => u.location.toLowerCase().includes(q))
      );
    });
  }, [items, allowedKinds, kindFilter, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-white/15 bg-[#0F131B] text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 bg-[#121722]">
          <div>
            <h3 className="font-display text-sm font-bold text-white">{title}</h3>
            <p className="text-xs text-[#94A3B8]">
              Reuse existing uploaded assets cleanly without duplicating files in storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close asset picker"
            className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3 bg-[#0B0E14]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="size-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search filename, title, or project..."
              className="w-full rounded-lg border border-white/10 bg-[#121722] pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-white/40 outline-none focus:border-[#2563EB]"
            />
          </div>

          {allowedKinds.length > 1 && (
            <div className="flex items-center gap-1 rounded-lg bg-[#121722] p-1 border border-white/10 text-xs">
              {(['all', 'image', 'video', 'cover'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setKindFilter(tab)}
                  className={`px-2.5 py-1 rounded-md capitalize transition cursor-pointer ${
                    kindFilter === tab
                      ? 'bg-[#2563EB] text-white font-medium'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {tab === 'cover' ? 'Covers' : tab}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-xs text-[#94A3B8] gap-2">
              <Loader2 className="size-6 animate-spin text-[#2563EB]" />
              <span>Loading persistent media catalog...</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
              {error}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-10 text-center text-xs text-[#94A3B8]">
              No matching active media assets found. Upload a new file or adjust your filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectAsset(item);
                    onClose();
                  }}
                  className="group text-left rounded-xl border border-white/10 bg-[#141923] hover:border-[#2563EB] overflow-hidden transition flex flex-col cursor-pointer"
                >
                  <div className="relative aspect-[4/3] w-full bg-black overflow-hidden">
                    {item.mediaKind === 'video' ? (
                      <div className="relative h-full w-full flex items-center justify-center bg-black">
                        <video
                          src={item.publicUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover opacity-85 group-hover:opacity-100 transition"
                        />
                        <span className="absolute top-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-mono text-[#38BDF8] flex items-center gap-1">
                          <Film className="size-3" /> Video
                        </span>
                      </div>
                    ) : (
                      <img
                        src={item.publicUrl}
                        alt={item.displayName}
                        loading="lazy"
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <span className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition rounded-full bg-[#2563EB] p-1 text-white shadow">
                      <Check className="size-3" />
                    </span>
                  </div>
                  <div className="p-2.5 space-y-1 flex-1">
                    <p className="text-xs font-medium text-white truncate" title={item.displayName}>
                      {item.displayName}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[#94A3B8] font-mono">
                      <span className="flex items-center gap-1">
                        {item.mediaKind === 'image' ? (
                          <ImageIcon className="size-2.5" />
                        ) : (
                          <Film className="size-2.5" />
                        )}
                        {item.aspectRatio || (item.width && item.height ? `${item.width}×${item.height}` : item.mediaKind)}
                      </span>
                      {item.sizeBytes > 0 && <span>{formatBytesCompact(item.sizeBytes)}</span>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
