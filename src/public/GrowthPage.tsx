import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink } from 'lucide-react';
import type { SiteData } from '../data/contentSerializer.ts';
import { getCaseStudySlug, getGrowthPage } from '../data/growthPages.ts';
import { isVideoAssetUrl } from '../utils/responsiveMedia.ts';
import { trackConversionEvent } from '../utils/analytics.ts';

interface GrowthPageProps {
  pathname: string;
  siteData: SiteData;
  onNavigateHomeSection: (href?: string) => void;
}

export const GrowthPage: React.FC<GrowthPageProps> = ({
  pathname,
  siteData,
  onNavigateHomeSection,
}) => {
  const definition = getGrowthPage(pathname);
  const slug = getCaseStudySlug(pathname);
  const project = slug ? siteData.caseStudies.find((item) => item.id === slug) : null;

  const goToContact = (objective: string, placement: string) => {
    trackConversionEvent('consultation_cta_click', {
      placement,
      service_category: objective,
      ...(project ? { project_id: project.id } : {}),
    });
    onNavigateHomeSection('#contact-enquiry-form');
  };

  if (!definition && !project) {
    return (
      <main className="min-h-screen bg-[#070A11] px-6 py-24 text-white">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm text-sky-300">PAGE NOT FOUND</p>
          <h1 className="mt-4 text-4xl font-bold">The requested page is unavailable.</h1>
          <button onClick={() => onNavigateHomeSection('#top')} className="mt-8 rounded-lg bg-blue-600 px-5 py-3 font-semibold">
            Return to SGS AI Group
          </button>
        </div>
      </main>
    );
  }

  const title = project?.title || definition!.title;
  const description = project?.subtitle || definition!.description;
  const eyebrow = project
    ? `${project.categoryLabel} · ${project.statusLabel || 'SELECTED WORK'}`
    : definition!.eyebrow;

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#101318]">
      <header className="border-b border-white/10 bg-[#0B0F17] px-5 py-4 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <button type="button" onClick={() => onNavigateHomeSection('#top')} aria-label="SGS AI Group home">
            <img src={siteData.config.logoWhite || '/assets/sgs-logo-white.png'} alt="SGS AI Marketing" className="h-8 w-auto" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateHomeSection(project ? '#our-work' : '#expertise')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/10"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to website
          </button>
        </div>
      </header>

      <main>
        <section className="bg-[#0B0F17] px-5 py-16 text-white sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">{eyebrow}</p>
            <h1 className="mt-5 max-w-5xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">{title}</h1>
            <p className="mt-6 max-w-3xl text-lg leading-relaxed text-slate-300">{description}</p>
            {project?.projectFacts && (
              <dl className="mt-10 grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(project.projectFacts).filter(([, value]) => value).map(([key, value]) => (
                  <div key={key} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">{key}</dt>
                    <dd className="mt-1 text-sm font-semibold text-white">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>

        {project ? (
          <>
            <section className="px-5 py-14 sm:px-8 sm:py-20">
              <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1.05fr_.95fr]">
                <div className="space-y-8">
                  {[
                    ['The challenge', project.challenge],
                    ['Our approach', project.approach],
                    ['What we delivered', project.execution],
                    ['Verified outcome', project.outcome],
                  ].map(([heading, copy]) => (
                    <article key={heading}>
                      <h2 className="text-2xl font-bold tracking-tight">{heading}</h2>
                      <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-600">{copy}</p>
                    </article>
                  ))}
                </div>
                <aside className="space-y-5">
                  {(project.posterUrl || project.coverImage) && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <img src={project.posterUrl || project.coverImage} alt={`${project.title} project cover`} className="aspect-[4/3] h-full w-full object-contain" />
                    </div>
                  )}
                  {(project.proofPoints || []).length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h2 className="text-lg font-bold">Project evidence</h2>
                      <ul className="mt-4 space-y-3">
                        {project.proofPoints!.map((point) => (
                          <li key={point} className="flex gap-3 text-sm leading-relaxed text-slate-600">
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                            {point}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {project.testimonial?.approvedForPublic && project.testimonial.quote.trim() && project.testimonial.author.trim() && (
                    <figure className="rounded-2xl border border-slate-200 bg-white p-6">
                      <blockquote className="text-base leading-relaxed text-slate-700">“{project.testimonial.quote}”</blockquote>
                      <figcaption className="mt-4 text-sm font-semibold text-slate-900">
                        {project.testimonial.author}
                        {project.testimonial.role ? <span className="block font-normal text-slate-500">{project.testimonial.role}</span> : null}
                      </figcaption>
                    </figure>
                  )}
                </aside>
              </div>
            </section>
            {(project.gallery || []).filter((item) => item.published !== false && item.approvedForPublic !== false).length > 0 && (
              <section className="border-y border-slate-200 bg-white px-5 py-14 sm:px-8 sm:py-20">
                <div className="mx-auto max-w-7xl">
                  <h2 className="text-3xl font-bold tracking-tight">Selected project media</h2>
                  <div className="mt-8 grid gap-5 md:grid-cols-2">
                    {project.gallery!.filter((item) => item.published !== false && item.approvedForPublic !== false).map((item) => (
                      <figure key={item.id || item.url} className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]">
                        {item.type === 'video' && isVideoAssetUrl(item.url) ? (
                          <video src={item.url} poster={item.poster} controls playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" />
                        ) : (
                          <img src={item.url} alt={item.alt || item.caption || project.title} loading="lazy" className="aspect-video w-full object-contain" />
                        )}
                        {item.caption && <figcaption className="p-4 text-sm text-slate-600">{item.caption}</figcaption>}
                      </figure>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        ) : (
          <section className="px-5 py-14 sm:px-8 sm:py-20">
            <div className="mx-auto max-w-7xl">
              <div className="grid gap-10 lg:grid-cols-[.85fr_1.15fr]">
                <div>
                  <h2 className="text-3xl font-bold tracking-tight">Built for the business stage you are in.</h2>
                  <p className="mt-5 leading-relaxed text-slate-600">{definition!.intro}</p>
                  <div className="mt-7 rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Best suited for</p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{definition!.audience}</p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {definition!.capabilities.map((item) => (
                    <article key={item.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                      <h3 className="text-lg font-bold">{item.title}</h3>
                      <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.description}</p>
                    </article>
                  ))}
                </div>
              </div>
              <div className="mt-14 rounded-2xl bg-[#0B0F17] p-7 text-white sm:p-10">
                <h2 className="text-2xl font-bold">What progress should look like</h2>
                <ul className="mt-6 grid gap-4 md:grid-cols-3">
                  {definition!.outcomes.map((outcome) => (
                    <li key={outcome} className="flex gap-3 text-sm leading-relaxed text-slate-300">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-sky-300" aria-hidden="true" />
                      {outcome}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        <section className="bg-[#2563EB] px-5 py-12 text-white sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-100">A NEW WAY OF SEEING BUSINESS</p>
              <h2 className="mt-2 text-2xl font-bold">Ready to discuss the next practical step?</h2>
            </div>
            <button
              type="button"
              onClick={() => goToContact(project?.title || definition!.ctaObjective, project ? 'case_study_page' : `${definition!.type}_page`)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-white px-5 py-3 font-bold text-[#1746A2] shadow-sm"
            >
              {project ? 'Discuss a Similar Project' : definition!.ctaLabel}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </main>

      <footer className="bg-[#070A11] px-5 py-8 text-sm text-slate-400 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <p>© 2026 SGS AI Marketing · SSM Registration No. SA0658351-U</p>
          <a href="mailto:marketing@sgsaigroup.com" className="inline-flex items-center gap-2 text-white">
            marketing@sgsaigroup.com <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
};
