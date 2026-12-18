import React from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import { MediaControl } from './MediaControl.tsx';
import { CoverImageEditor } from './CoverImageEditor.tsx';
import { DeviceLayoutControl } from './DeviceLayoutControl.tsx';
import { Sparkles, Type, Film, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import type { ShowreelVideoItem } from '../../data/siteContent.ts';

export const HeroEditor: React.FC = () => {
  const { siteData, updateHero } = useSiteContent();
  const hero = siteData.hero;
  const showreelVideos = Array.isArray(hero.showreelVideos) ? hero.showreelVideos : [];

  const handleAddShowreelVideo = () => {
    const nextIndex = showreelVideos.length + 1;
    const nextItem: ShowreelVideoItem = {
      id: `showreel-${Date.now()}`,
      label: `Reel ${nextIndex}`,
      title: `${siteData.config.brandName} · Showreel ${nextIndex}`,
      subtitle: siteData.config.philosophy,
      videoUrl: '/assets/work/alzara-curry-reel.mp4',
      posterUrl: hero.backgroundImage || siteData.config.heroImage,
    };
    updateHero({ showreelVideos: [...showreelVideos, nextItem] });
  };

  const handleUpdateShowreelVideo = (id: string, patch: Partial<ShowreelVideoItem>) => {
    updateHero({
      showreelVideos: showreelVideos.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const handleMoveShowreelVideo = (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= showreelVideos.length) return;
    const next = [...showreelVideos];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    updateHero({ showreelVideos: next });
  };

  const handleRemoveShowreelVideo = (id: string) => {
    updateHero({
      showreelVideos: showreelVideos.filter((item) => item.id !== id),
    });
  };

  return (
    <div className="space-y-6 text-sm">
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4">
        <h3 className="font-display text-base font-bold text-white flex items-center gap-2 mb-4">
          <Type className="size-4 text-[#2563EB]" />
          Section 01 · Hero Copy & Messaging
        </h3>

        {/* Eyebrow */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Eyebrow Philosophy Line
          </label>
          <input
            type="text"
            value={hero.eyebrow}
            onChange={(e) => updateHero({ eyebrow: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        {/* 3 Headline Lines */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Master Headline (3 Lines)
          </label>
          <div className="grid gap-2">
            <input
              type="text"
              value={hero.headlineLines[0] || ''}
              onChange={(e) => {
                const lines = [...hero.headlineLines];
                lines[0] = e.target.value;
                updateHero({ headlineLines: lines });
              }}
              placeholder="Line 1 (e.g. WE BUILD WHAT)"
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="text"
              value={hero.headlineLines[1] || ''}
              onChange={(e) => {
                const lines = [...hero.headlineLines];
                lines[1] = e.target.value;
                updateHero({ headlineLines: lines });
              }}
              placeholder="Line 2 (e.g. MOVES BUSINESS)"
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="text"
              value={hero.headlineLines[2] || ''}
              onChange={(e) => {
                const lines = [...hero.headlineLines];
                lines[2] = e.target.value;
                updateHero({ headlineLines: lines });
              }}
              placeholder="Line 3 (e.g. FORWARD.)"
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {/* Support Paragraph */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Support Paragraph
          </label>
          <textarea
            rows={3}
            value={hero.supportParagraph}
            onChange={(e) => updateHero({ supportParagraph: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none leading-relaxed"
          />
        </div>

        {/* CTA Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Primary CTA Label
            </label>
            <input
              type="text"
              value={hero.primaryCta.label}
              onChange={(e) =>
                updateHero({ primaryCta: { ...hero.primaryCta, label: e.target.value } })
              }
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Secondary CTA Label
            </label>
            <input
              type="text"
              value={hero.secondaryCta.label}
              onChange={(e) =>
                updateHero({ secondaryCta: { ...hero.secondaryCta, label: e.target.value } })
              }
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {/* NIRAE AI Badge */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/5">
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              NIRAE AI Badge Title
            </label>
            <input
              type="text"
              value={hero.niraBadge.title}
              onChange={(e) =>
                updateHero({ niraBadge: { ...hero.niraBadge, title: e.target.value } })
              }
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              NIRAE AI Subtitle Stamp
            </label>
            <input
              type="text"
              value={hero.niraBadge.subtitle}
              onChange={(e) =>
                updateHero({ niraBadge: { ...hero.niraBadge, subtitle: e.target.value } })
              }
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Hero Background Media (Image or Ambient Video) */}
      <MediaControl
        label="Hero Background Visual or Video"
        url={hero.backgroundVideo ? hero.backgroundVideo : (hero.backgroundImage || siteData.config.heroImage)}
        mediaType={hero.backgroundVideo ? 'video' : 'image'}
        fit={hero.backgroundFit || 'cover'}
        focalPoint={hero.backgroundFocalPoint || 'center'}
        aspectRatio={hero.backgroundAspectRatio || 'auto'}
        responsiveMedia={hero.responsiveMedia}
        onResponsiveChange={(next) => updateHero({ responsiveMedia: next })}
        showHeightScale={true}
        onChange={(patch) => {
          const nextType = patch.type ?? (hero.backgroundVideo ? 'video' : 'image');
          updateHero({
            backgroundImage: nextType === 'video' ? hero.backgroundImage : (patch.url ?? hero.backgroundImage),
            backgroundVideo: nextType === 'video' ? (patch.url ?? hero.backgroundVideo) : '',
            backgroundAspectRatio: patch.aspectRatio ?? hero.backgroundAspectRatio,
            backgroundFit: patch.fit ?? hero.backgroundFit,
            backgroundFocalPoint: patch.focalPoint ?? hero.backgroundFocalPoint,
          });
        }}
      />

      {/* Responsive Framing, Zoom, Focal & Device Image Overrides for Hero Backdrop */}
      <CoverImageEditor
        label="Hero Backdrop Focal Point, Zoom & Device Overrides"
        videoUrl={hero.backgroundVideo || hero.showreelVideo}
        allowVideoForDeviceOverride={true}
        defaultAspectRatios={{ laptop: '16:9', tablet: '16:9', mobile: '16:9' }}
        value={{
          mediaUrl: hero.backgroundImage || siteData.config.heroImage || '',
          aspectRatio: hero.backgroundAspectRatio || 'auto',
          customAspectRatio: hero.backgroundCustomAspectRatio,
          fit: hero.backgroundFit || 'cover',
          focalPoint: hero.backgroundFocalPoint || 'center',
          focalX: hero.backgroundFocalX,
          focalY: hero.backgroundFocalY,
          zoom: hero.backgroundZoom,
          crop: hero.backgroundCrop,
          responsiveMedia: hero.responsiveMedia,
        }}
        onChange={(next) => {
          updateHero({
            backgroundImage: next.mediaUrl || hero.backgroundImage,
            backgroundAspectRatio: next.aspectRatio,
            backgroundCustomAspectRatio: next.customAspectRatio,
            backgroundFit: next.fit ?? hero.backgroundFit,
            backgroundFocalPoint: next.focalPoint ?? hero.backgroundFocalPoint,
            backgroundFocalX: next.focalX,
            backgroundFocalY: next.focalY,
            backgroundZoom: next.zoom,
            backgroundCrop: next.crop,
            responsiveMedia: next.responsiveMedia,
          });
        }}
      />

      {/* Dedicated Watch Showreel Button Video */}
      <MediaControl
        label="Watch Showreel Video (Popup Button)"
        url={hero.showreelVideo || hero.backgroundVideo || '/assets/nira-loop.mp4'}
        mediaType="video"
        aspectRatio="16:9"
        allowVideo={true}
        onChange={(patch) => {
          if (patch.url !== undefined) {
            updateHero({ showreelVideo: patch.url });
          }
        }}
      />

      {/* Additional Showreel Playlist Videos */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-white flex items-center gap-2 text-xs">
              <Film className="size-4 text-[#2563EB]" />
              <span>Additional Showreel Videos ({showreelVideos.length})</span>
            </h4>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Manually add extra videos to the Showreel popup switcher.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddShowreelVideo}
            className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer shrink-0"
          >
            <Plus className="size-3.5" />
            <span>Add Video</span>
          </button>
        </div>

        {showreelVideos.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/15 bg-black/30 p-3 text-[11px] text-[#94A3B8]">
            No extra showreel videos added yet. Click &ldquo;Add Video&rdquo; to add reels manually alongside the master NIRAE AI showreel.
          </div>
        ) : (
          <div className="space-y-3">
            {showreelVideos.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#38BDF8]">
                    Video #{idx + 1} · {item.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveShowreelVideo(idx, 'up')}
                      disabled={idx === 0}
                      title="Move up"
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/70 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveShowreelVideo(idx, 'down')}
                      disabled={idx === showreelVideos.length - 1}
                      title="Move down"
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/70 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveShowreelVideo(item.id)}
                      title="Remove video"
                      className="p-1 rounded bg-red-500/15 hover:bg-red-500/30 text-red-300 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Switcher Button Label
                    </label>
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) =>
                        handleUpdateShowreelVideo(item.id, { label: e.target.value })
                      }
                      placeholder="e.g. Brand Reel"
                      className="w-full rounded border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Video Title
                    </label>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        handleUpdateShowreelVideo(item.id, { title: e.target.value })
                      }
                      placeholder="Showreel Video Title"
                      className="w-full rounded border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    value={item.subtitle || ''}
                    onChange={(e) =>
                      handleUpdateShowreelVideo(item.id, { subtitle: e.target.value })
                    }
                    placeholder="Short campaign or solution description"
                    className="w-full rounded border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <MediaControl
                  label={`Showreel Clip #${idx + 1}`}
                  url={item.videoUrl}
                  mediaType="video"
                  aspectRatio="16:9"
                  posterUrl={item.posterUrl}
                  allowVideo={true}
                  onPosterChange={(posterUrl) =>
                    handleUpdateShowreelVideo(item.id, { posterUrl })
                  }
                  onChange={(patch) => {
                    if (patch.url !== undefined) {
                      handleUpdateShowreelVideo(item.id, { videoUrl: patch.url });
                    }
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Device Layout & Spacing Controls */}
      <DeviceLayoutControl
        title="Hero Layout & Spacing by Device"
        value={hero.responsiveLayout}
        onChange={(next) => updateHero({ responsiveLayout: next })}
      />

      {/* Animation Dynamics */}
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4">
        <h4 className="font-semibold text-white flex items-center gap-2 mb-2 text-xs">
          <Sparkles className="size-4 text-[#2563EB]" />
          Cinematic Animation & Speed Controls
        </h4>
        <div className="grid grid-cols-3 gap-2">
          {(['subtle', 'standard', 'dynamic'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateHero({ animationSpeed: mode })}
              className={`rounded-lg py-2 px-3 text-xs font-semibold capitalize transition ${
                (hero.animationSpeed || 'standard') === mode
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-black/40 text-white/60 hover:bg-white/5 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
