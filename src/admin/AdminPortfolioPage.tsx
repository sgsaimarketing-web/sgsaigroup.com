import React from 'react';
import { SelectedWorkEditor } from '../components/editor/SelectedWorkEditor.tsx';
import { MAX_VIDEO_UPLOAD_MB } from '../lib/mediaUpload.ts';

interface AdminPortfolioPageProps {
  mode: 'work' | 'case-studies';
}

export const AdminPortfolioPage: React.FC<AdminPortfolioPageProps> = ({ mode }) => {
  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8] mb-1.5">
          Portfolio &amp; Dossiers
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          {mode === 'case-studies' ? 'Case Studies & Dossiers' : 'Selected Work'}
        </h1>
        <p className="mt-1.5 text-sm text-[#94A3B8]">
          {mode === 'case-studies'
            ? 'Edit case-study narratives, challenge/approach copy, deliverables, project facts, and showcase videos across all client profiles.'
            : `Manage all five portfolio categories, project cards, cover posters, showcase videos (up to ${MAX_VIDEO_UPLOAD_MB} MB), and modal galleries.`}
        </p>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#0D1119] p-4 sm:p-6">
        <SelectedWorkEditor mode={mode} />
      </div>
    </div>
  );
};
