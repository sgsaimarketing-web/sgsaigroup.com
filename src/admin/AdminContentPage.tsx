import React, { useState } from 'react';
import { HeroEditor } from '../components/editor/HeroEditor.tsx';
import { WhoWeAreEditor } from '../components/editor/WhoWeAreEditor.tsx';
import { IndustriesEditor } from '../components/editor/IndustriesEditor.tsx';
import { ExpertiseEditor } from '../components/editor/ExpertiseEditor.tsx';
import { ContactEditor } from '../components/editor/ContactEditor.tsx';
import { GrowthSeoEditor } from '../components/editor/GrowthSeoEditor.tsx';

type ContentSectionTab =
  | 'hero'
  | 'whoweare'
  | 'industries'
  | 'expertise'
  | 'contact'
  | 'growth';

const SECTION_TABS: Array<{ id: ContentSectionTab; label: string }> = [
  { id: 'hero', label: 'Hero & Headlines' },
  { id: 'whoweare', label: 'Who We Are' },
  { id: 'industries', label: 'Industries' },
  { id: 'expertise', label: 'Expertise' },
  { id: 'contact', label: 'Contact & Audit' },
  { id: 'growth', label: 'SEO, Social & Analytics' },
];

export const AdminContentPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ContentSectionTab>('hero');

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
          Site Copy &amp; Configuration
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Website Content
        </h1>
        <p className="mt-1.5 text-sm text-[#94A3B8]">
          Update homepage headlines, section messaging, social channels (including Instagram), SEO metadata, and analytics settings.
        </p>
      </div>

      {/* Section Switcher */}
      <div
        role="tablist"
        aria-label="Website content sections"
        className="flex flex-wrap gap-2"
      >
        {SECTION_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-4 py-2 min-h-[44px] text-sm font-semibold transition cursor-pointer ${
                isActive
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'border border-white/10 bg-[#10141D] text-[#CBD5E1] hover:bg-white/5 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Selected Section Editor */}
      <div className="rounded-xl border border-white/10 bg-[#0D1119] p-4 sm:p-6">
        {activeTab === 'hero' && <HeroEditor />}
        {activeTab === 'whoweare' && <WhoWeAreEditor />}
        {activeTab === 'industries' && <IndustriesEditor />}
        {activeTab === 'expertise' && <ExpertiseEditor />}
        {activeTab === 'contact' && <ContactEditor />}
        {activeTab === 'growth' && <GrowthSeoEditor />}
      </div>
    </div>
  );
};
