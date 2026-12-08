import React from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { Header } from './Header.tsx';
import { Footer } from './Footer.tsx';
import { useEffectiveDevice } from '../hooks/useEffectiveDevice.ts';

interface PrivacyNoticeProps {
  onNavigateHome: (sectionHref?: string) => void;
}

export const PrivacyNotice: React.FC<PrivacyNoticeProps> = ({ onNavigateHome }) => {
  const device = useEffectiveDevice();
  const horizontalPad = device === 'mobile' ? 'px-5' : 'px-6 lg:px-8';

  return (
    <div className="relative min-h-screen bg-white text-[#101318] flex flex-col">
      <Header
        onNavigateSection={(href) => {
          onNavigateHome(href);
        }}
      />

      <main className="flex-1 bg-white text-[#101318] pt-[68px] md:pt-[76px] lg:pt-[84px]">
        <section className="border-b border-black/[0.06] py-14 sm:py-20">
          <div className={`mx-auto max-w-4xl ${horizontalPad}`}>
            <button
              type="button"
              onClick={() => onNavigateHome('#top')}
              className="inline-flex items-center gap-2 min-h-[44px] type-btn text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm"
            >
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
              <span>Back to Homepage</span>
            </button>

            <div className="mt-6 flex items-center gap-2.5">
              <ShieldCheck className="size-4 text-[#2563EB] shrink-0" aria-hidden="true" />
              <p className="type-eyebrow text-[#64748B]">TRANSPARENCY &amp; ENQUIRY HANDLING</p>
            </div>

            <h1 className="mt-4 type-h2 text-[#101318]">Privacy Notice</h1>

            <p className="mt-5 type-lead text-[#64748B]">
              SGS AI Marketing respects your privacy. This notice explains how information submitted through our website, email, telephone and WhatsApp enquiry channels may be collected and used.
            </p>

            <div className="mt-10 sm:mt-12 space-y-8 border-t border-black/[0.08] pt-8 sm:pt-10">
              <article className="space-y-3">
                <h2 className="type-h3 text-[#101318]">Information We May Receive</h2>
                <ul className="list-disc pl-5 space-y-2 type-body text-[#475569]">
                  <li>Name</li>
                  <li>Business or organisation name</li>
                  <li>Work email address</li>
                  <li>Telephone or WhatsApp number</li>
                  <li>Website and social media links</li>
                  <li>Project or business requirements</li>
                  <li>Information voluntarily included in an enquiry</li>
                </ul>
              </article>

              <article className="space-y-3 pt-6 border-t border-black/[0.06]">
                <h2 className="type-h3 text-[#101318]">Purposes</h2>
                <ul className="list-disc pl-5 space-y-2 type-body text-[#475569]">
                  <li>Responding to enquiries</li>
                  <li>Preparing requested consultations or audits</li>
                  <li>Assessing project requirements</li>
                  <li>Communicating about relevant SGS AI Marketing or NIRAE services</li>
                  <li>Maintaining appropriate business and enquiry records</li>
                  <li>Protecting the website against misuse</li>
                </ul>
              </article>

              <article className="space-y-3 pt-6 border-t border-black/[0.06]">
                <h2 className="type-h3 text-[#101318]">Sharing</h2>
                <p className="type-body text-[#475569]">
                  Information is not sold. It may be processed through service providers used for website hosting, email, enquiry management, analytics or secure business operations, subject to appropriate controls.
                </p>
              </article>

              <article className="space-y-3 pt-6 border-t border-black/[0.06]">
                <h2 className="type-h3 text-[#101318]">Retention</h2>
                <p className="type-body text-[#475569]">
                  Information is retained only for as long as reasonably required for the enquiry, business relationship, record-keeping or applicable legal requirements.
                </p>
              </article>

              <article className="space-y-3 pt-6 border-t border-black/[0.06]">
                <h2 className="type-h3 text-[#101318]">Contact</h2>
                <p className="type-body text-[#475569]">
                  For privacy-related questions:{' '}
                  <a
                    href="mailto:marketing@sgsaigroup.com"
                    className="font-medium text-[#2563EB] hover:text-[#1D4ED8] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm"
                  >
                    marketing@sgsaigroup.com
                  </a>
                </p>
              </article>

              <article className="rounded-md border border-black/[0.08] bg-[#F8FAFC] p-5 sm:p-6 space-y-2">
                <h2 className="type-eyebrow text-[#64748B]">Business Identity</h2>
                <p className="type-body font-semibold text-[#101318]">SGS AI Marketing</p>
                <p className="type-body text-[#475569]">SSM Registration No. SA0658351-U</p>
                <p className="type-body text-[#475569]">Malaysia</p>
                <p className="pt-3 border-t border-black/[0.06] type-meta text-[#64748B]">
                  This Privacy Notice is provided for general website transparency and may be updated as our services and systems develop.
                </p>
              </article>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateHome('#contact-enquiry-form')}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-6 py-3 min-h-[44px] type-btn text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  <span>Return to Contact Form</span>
                  <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer onNavigatePrivacy={() => {}} onNavigateSection={onNavigateHome} />
    </div>
  );
};
