import React, { useState, useRef } from 'react';
import { Header } from '../components/Header.tsx';
import { Hero } from '../components/Hero.tsx';
import { WhoWeAre } from '../components/WhoWeAre.tsx';
import { Industries } from '../components/Industries.tsx';
import { Expertise } from '../components/Expertise.tsx';
import { SelectedWork } from '../components/SelectedWork.tsx';
import { NiraeAi } from '../components/NiraeAi.tsx';
import { Contact } from '../components/Contact.tsx';
import { Footer } from '../components/Footer.tsx';
import { ProjectModal } from '../components/ProjectModal.tsx';
import { ShowreelModal } from '../components/ShowreelModal.tsx';
import { ConsentBanner } from '../components/ConsentBanner.tsx';
import { PrivacyNotice } from '../components/PrivacyNotice.tsx';
import { useSiteContent } from '../context/ContentContext.tsx';
import { CaseStudy } from '../data/siteContent.ts';
import { trackConversionEvent } from '../utils/analytics.ts';
import { GrowthPage } from './GrowthPage.tsx';
import type { PublicRoute } from '../utils/navigation.ts';

interface PublicWebsiteProps {
  currentRoute: PublicRoute;
  onNavigateHomeSection: (href?: string) => void;
  onNavigatePrivacy: () => void;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  currentRoute,
  onNavigateHomeSection,
  onNavigatePrivacy,
}) => {
  const { siteData } = useSiteContent();
  const [selectedProject, setSelectedProject] = useState<CaseStudy | null>(null);
  const [showShowreel, setShowShowreel] = useState<boolean>(false);
  const [activeWorkCategory, setActiveWorkCategory] = useState<string>('brand-campaigns');
  const [preselectedObjective, setPreselectedObjective] = useState<string>(
    'Brand Strategy & Creative'
  );
  const [preselectedBriefNote, setPreselectedBriefNote] = useState<string>('');
  const [preselectionVersion, setPreselectionVersion] = useState<number>(0);
  const lastWorkTriggerRef = useRef<HTMLElement | null>(null);

  if (currentRoute !== '/' && currentRoute !== '/privacy') {
    return (
      <GrowthPage
        pathname={currentRoute}
        siteData={siteData}
        onNavigateHomeSection={onNavigateHomeSection}
      />
    );
  }

  const handleNavigateToWork = (categoryId?: string) => {
    if (categoryId) {
      setActiveWorkCategory(categoryId);
    }
    onNavigateHomeSection('#our-work');
  };

  const handleNavigateToContact = (objective?: string, briefNote?: string) => {
    trackConversionEvent('consultation_cta_click', {
      placement: objective ? 'expertise_scope' : 'page_cta',
      service_category: objective || 'General Inquiry',
    });
    if (objective) {
      setPreselectedObjective(objective);
    }
    if (briefNote !== undefined) {
      setPreselectedBriefNote(briefNote);
    }
    if (objective || briefNote !== undefined) {
      setPreselectionVersion((prev) => prev + 1);
    }
    onNavigateHomeSection('#contact-enquiry-form');
  };

  const handleDiscussSimilarProject = (project: CaseStudy) => {
    const categoryObjectiveMap: Record<string, string> = {
      'brand-campaigns': 'Brand Strategy & Creative',
      'packaging-experience': 'Brand Strategy & Creative',
      'company-assets': 'Brand Strategy & Creative',
      'websites-commerce': 'Websites & Digital Experiences',
      'ai-systems': 'AI Applications & Engineering',
    };
    const objective = categoryObjectiveMap[project.categoryId] || 'Brand Strategy & Creative';
    trackConversionEvent('click_similar_project', {
      placement: 'project_modal_cta',
      service_category: objective,
      project_id: project.id,
      project_name: project.title,
      project_category: project.categoryLabel,
    });
    trackConversionEvent('consultation_cta_click', {
      placement: 'project_modal_cta',
      service_category: objective,
      project_id: project.id,
    });
    lastWorkTriggerRef.current = null;
    setSelectedProject(null);
    setPreselectedObjective(objective);
    setPreselectedBriefNote(`Enquiring about a project similar to: ${project.title}`);
    setPreselectionVersion((prev) => prev + 1);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        onNavigateHomeSection('#contact-enquiry-form');
      });
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#101318] antialiased selection:bg-[#2563EB]/20 selection:text-[#2563EB]">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 z-[120] rounded-full bg-[#2563EB] px-4 py-2 text-sm font-bold text-white shadow-xl focus:outline-none"
      >
        Skip to content
      </a>

      <div className="w-full">
        {currentRoute === '/privacy' ? (
          <PrivacyNotice
            onNavigateHome={(href?: string) => {
              setSelectedProject(null);
              setShowShowreel(false);
              onNavigateHomeSection(href);
            }}
          />
        ) : (
          <>
            {/* Global Header */}
            <Header onNavigateSection={onNavigateHomeSection} />

            {/* Main Content Area matching Approved Mockup Layout */}
            <main id="main-content">
              {/* 01 — Hero: Cinematic NIRAE AI Widescreen Teaser & Headlines */}
              <Hero
                onOpenShowreel={() => {
                  trackConversionEvent('showreel_open', { placement: 'hero_cta' });
                  trackConversionEvent('showreel_play', { placement: 'hero_cta' });
                  setShowShowreel(true);
                }}
                onNavigateSection={onNavigateHomeSection}
                shouldPauseBackground={Boolean(showShowreel || selectedProject)}
              />

              {/* 02 — Who We Are: Master Company & Marketing Arm, 3 Disciplines + 3 Engagement Pathways */}
              <WhoWeAre />

              {/* 03 — Industries: Five Essential Sector Tracks with Horizontal Slider */}
              <Industries onSelectCategory={handleNavigateToWork} />

              {/* 04 — Our Expertise: All Six Core Categories in Clean Bento Grid */}
              <Expertise onExploreCategory={handleNavigateToWork} />

              {/* 05 — NIRAE AI: Practical Business Technology & Optical Clarity */}
              <NiraeAi
                onExploreSystems={() => handleNavigateToWork('ai-systems')}
                onRequestEarlyAccess={() =>
                  handleNavigateToContact(
                    'NIRAE Compliance',
                    'Requesting early-access information for NIRAE Compliance.'
                  )
                }
              />

              {/* 06 — Selected Work: Curated Editorial Showcase & Case Studies */}
              <SelectedWork
                activeCategory={activeWorkCategory}
                onCategoryChange={setActiveWorkCategory}
                onSelectProject={(project, triggerEl) => {
                  if (triggerEl) {
                    lastWorkTriggerRef.current = triggerEl;
                  } else if (
                    typeof document !== 'undefined' &&
                    document.activeElement instanceof HTMLElement
                  ) {
                    lastWorkTriggerRef.current = document.activeElement;
                  }
                  trackConversionEvent('case_study_open', {
                    project_id: project.id,
                    project_name: project.title,
                    project_category: project.categoryLabel,
                    project_status:
                      project.statusLabel ||
                      (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
                  });
                  trackConversionEvent('open_case_study', {
                    project_id: project.id,
                    project_name: project.title,
                    project_category: project.categoryLabel,
                    project_status:
                      project.statusLabel ||
                      (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
                  });
                  trackConversionEvent('portfolio_case_open', {
                    project_slug: project.id,
                    project_category: project.categoryId,
                  });
                  trackConversionEvent('case_study_view', {
                    project_id: project.id,
                    category_id: project.categoryId,
                  });
                  setSelectedProject(project);
                }}
                shouldPauseVideos={Boolean(selectedProject || showShowreel)}
              />

              {/* 07 — Contact: Verified Business Details & Direct Action Enquiry Form */}
              <Contact
                preselectedObjective={preselectedObjective}
                preselectedBriefNote={preselectedBriefNote}
                preselectionVersion={preselectionVersion}
                onNavigatePrivacy={onNavigatePrivacy}
              />
            </main>

            {/* Footer */}
            <Footer
              onNavigatePrivacy={onNavigatePrivacy}
              onNavigateSection={onNavigateHomeSection}
            />
          </>
        )}
      </div>

      {/* Case Study Modal Popup */}
      <ProjectModal
        project={selectedProject}
        allProjects={siteData.caseStudies}
        activeCategory={activeWorkCategory}
        onClose={() => {
          setSelectedProject(null);
          const triggerEl = lastWorkTriggerRef.current;
          lastWorkTriggerRef.current = null;
          if (triggerEl && typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => triggerEl.focus());
          }
        }}
        onSelectProject={(project) => {
          trackConversionEvent('case_study_open', {
            project_id: project.id,
            project_name: project.title,
            project_category: project.categoryLabel,
            project_status:
              project.statusLabel ||
              (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
          });
          trackConversionEvent('open_case_study', {
            project_id: project.id,
            project_name: project.title,
            project_category: project.categoryLabel,
            project_status:
              project.statusLabel ||
              (project.projectType === 'client' ? 'CLIENT PROJECT' : 'CUSTOM SYSTEM'),
          });
          trackConversionEvent('portfolio_case_open', {
            project_slug: project.id,
            project_category: project.categoryId,
          });
          setSelectedProject(project);
        }}
        onDiscussSimilar={handleDiscussSimilarProject}
      />

      {/* Public Showreel Player Modal */}
      <ShowreelModal
        isOpen={showShowreel}
        onClose={() => setShowShowreel(false)}
        onExploreWork={() => handleNavigateToWork()}
        onStartProject={() => handleNavigateToContact()}
      />

      {/* Privacy-first Analytics Consent Bar */}
      <ConsentBanner />
    </div>
  );
};
