import React from 'react';
import { useSiteContent } from '../../context/ContentContext.tsx';
import { CoverImageEditor } from './CoverImageEditor.tsx';
import { DeviceLayoutControl } from './DeviceLayoutControl.tsx';
import { Layers } from 'lucide-react';

import { WHO_WE_ARE_CONTENT, type EngagementPathway } from '../../data/siteContent.ts';

export const WhoWeAreEditor: React.FC = () => {
  const { siteData, updateWhoWeAre } = useSiteContent();
  const whoWeAre = siteData.whoWeAre;
  const pathways: EngagementPathway[] =
    whoWeAre.pathways && whoWeAre.pathways.length > 0
      ? whoWeAre.pathways
      : WHO_WE_ARE_CONTENT.pathways || [];

  const updateCard = (index: number, patch: any) => {
    const cards = [...whoWeAre.cards];
    cards[index] = { ...cards[index], ...patch };
    updateWhoWeAre({ cards });
  };

  const updatePathway = (index: number, patch: Partial<EngagementPathway>) => {
    const next = [...pathways];
    next[index] = { ...next[index], ...patch };
    updateWhoWeAre({ pathways: next });
  };

  return (
    <div className="space-y-6 text-sm">
      <div className="rounded-xl border border-white/10 bg-[#161B22] p-4">
        <h3 className="font-display text-base font-bold text-white flex items-center gap-2 mb-4">
          <Layers className="size-4 text-[#2563EB]" />
          Section 02 · Who We Are Editorial Statement
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Index Number
            </label>
            <input
              type="text"
              value={whoWeAre.num}
              onChange={(e) => updateWhoWeAre({ num: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Eyebrow Label
            </label>
            <input
              type="text"
              value={whoWeAre.eyebrow}
              onChange={(e) => updateWhoWeAre({ eyebrow: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Headline Main
            </label>
            <input
              type="text"
              value={whoWeAre.headlineMain}
              onChange={(e) => updateWhoWeAre({ headlineMain: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              Headline Accent (Electric Blue)
            </label>
            <input
              type="text"
              value={whoWeAre.headlineAccent}
              onChange={(e) => updateWhoWeAre({ headlineAccent: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Narrative Statement
          </label>
          <textarea
            rows={3}
            value={whoWeAre.description}
            onChange={(e) => updateWhoWeAre({ description: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
            Brand Baseline Motto
          </label>
          <input
            type="text"
            value={whoWeAre.baseline}
            onChange={(e) => updateWhoWeAre({ baseline: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Per-Device Layout Controls */}
      <DeviceLayoutControl
        title="Section 02 Layout by Device"
        value={whoWeAre.responsiveLayout}
        onChange={(next) => updateWhoWeAre({ responsiveLayout: next })}
        showMobileLayout={true}
        showTabletColumns={true}
      />

      {/* 3 Discipline Cards */}
      <div className="space-y-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
          Core Discipline Cards (Create · Connect · Engineer)
        </h4>

        {whoWeAre.cards.map((card, idx) => (
          <div key={idx} className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-white text-sm">
                0{idx + 1} · {card.title}
              </span>
              <span className="text-[10px] text-[#2563EB] font-mono">Discipline Card</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/60 mb-1">Title</label>
                <input
                  type="text"
                  value={card.title}
                  onChange={(e) => updateCard(idx, { title: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={card.subtitle}
                  onChange={(e) => updateCard(idx, { subtitle: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <CoverImageEditor
              label={`${card.title} Card Visual & Responsive Framing`}
              defaultAspectRatios={{ laptop: '4:5', tablet: '4:5', mobile: '4:3' }}
              value={{
                mediaUrl: card.image,
                aspectRatio: card.aspectRatio || 'auto',
                customAspectRatio: card.customAspectRatio,
                fit: card.fit || 'cover',
                focalPoint: card.focalPoint || 'center',
                focalX: card.focalX,
                focalY: card.focalY,
                zoom: card.zoom,
                crop: card.crop,
                responsiveMedia: card.responsiveMedia,
              }}
              onChange={(next) => {
                updateCard(idx, {
                  image: next.mediaUrl || card.image,
                  aspectRatio: next.aspectRatio,
                  customAspectRatio: next.customAspectRatio,
                  fit: next.fit,
                  focalPoint: next.focalPoint,
                  focalX: next.focalX,
                  focalY: next.focalY,
                  zoom: next.zoom,
                  crop: next.crop,
                  responsiveMedia: next.responsiveMedia,
                });
              }}
            />
          </div>
        ))}
      </div>

      {/* 3 Tailored Engagement Pathways */}
      <div className="space-y-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
          Engagement Pathways (Start &amp; Build · Grow &amp; Scale · Transform &amp; Lead)
        </h4>

        {pathways.map((pathway, idx) => (
          <div key={pathway.id || idx} className="rounded-xl border border-white/10 bg-[#161B22] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-white text-sm">
                Pathway {idx + 1} · {pathway.title}
              </span>
              <span className="text-[10px] text-[#2563EB] font-mono">{pathway.id}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/60 mb-1">Pathway Title</label>
                <input
                  type="text"
                  value={pathway.title}
                  onChange={(e) => updatePathway(idx, { title: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1">Target Audience</label>
                <input
                  type="text"
                  value={pathway.audience}
                  onChange={(e) => updatePathway(idx, { audience: e.target.value })}
                  className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-white/60 mb-1">Summary</label>
              <textarea
                rows={2}
                value={pathway.summary}
                onChange={(e) => updatePathway(idx, { summary: e.target.value })}
                className="w-full rounded bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none leading-relaxed"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
