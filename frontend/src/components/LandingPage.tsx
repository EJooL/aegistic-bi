import React from 'react';
import { AegisticLogo } from './AegisticLogo';
import { HeroStudioWorkbench } from './HeroStudioWorkbench';

interface LandingPageProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

const VALUE_STRIP = [
  {
    value: '100%',
    title: 'Official Formulas',
    subtitle: 'Matches Finance & leadership reports',
    accentClass: 'text-[#FFFFFF]',
  },
  {
    value: '0%',
    title: 'AI Guesswork',
    subtitle: 'Never invents numbers or double-counts',
    accentClass: 'text-[#5BC2F4]',
  },
  {
    value: 'View-Only',
    title: 'Protected Data',
    subtitle: 'Impossible to edit or delete records',
    accentClass: 'text-[#FF0F5B]',
  },
  {
    value: '1-Click',
    title: 'Full Transparency',
    subtitle: 'See how every chart is calculated',
    accentClass: 'text-[#FFFFFF]',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    index: '01',
    badgeClass: 'bg-[#FF0F5B] text-[#FFFFFF]',
    title: 'Ask in Plain Language',
    description:
      'Type any business question in English or Indonesian—no spreadsheets, filters, or coding required.',
  },
  {
    index: '02',
    badgeClass: 'bg-[#5BC2F4] text-[#09090B]',
    title: 'Checked Against Company Rules',
    description:
      "Before showing a single number, Aegistic applies your company's approved definitions for revenue, margins, and refunds.",
  },
  {
    index: '03',
    badgeClass: 'bg-[#09090B] text-[#FFFFFF]',
    title: 'Share & Verify with Confidence',
    description:
      'Pin any chart to your live dashboard and inspect the exact calculation rule in one click whenever leadership asks.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#09090B] flex flex-col">
      {/* Clean & Approachable Sticky Navbar */}
      <header className="sticky top-0 z-30 w-full bg-[#FFFFFF] border-b-2 border-[#09090B]">
        <div className="max-w-6xl mx-auto px-6 h-[64px] flex items-center justify-between gap-4">
          <AegisticLogo onClick={() => onNavigate('/')} />

          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Primary Navigation"
          >
            <a
              href="#how-it-works"
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors"
            >
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors"
            >
              Official Metrics
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors"
            >
              Accuracy Proof
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('/app')}
            className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 bg-[#FF0F5B] hover:bg-[#DC0A4D] border-2 border-[#09090B] shadow-[3px_3px_0_#09090B] hover:-translate-x-[1px] hover:-translate-y-[1px] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[transform,box-shadow,background-color] duration-100 text-[#FFFFFF] text-[14px] font-bold whitespace-nowrap shrink-0"
          >
            Launch Workspace
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* =================================================================
            HERO: Calm Grid Surface + 12-Col Header + Focused Interactive Showcase
            ================================================================= */}
        <section
          className="w-full bg-[#FFFFFF]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(9, 9, 11, 0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(9, 9, 11, 0.03) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        >
          <div className="max-w-6xl mx-auto px-6 pt-10 pb-12">
            {/* Clean 12-Column Top Header */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-8">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 border-[1.5px] border-[#09090B] bg-[#FFFFFF] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#09090B] mb-4">
                  <span
                    className="w-2 h-2 bg-[#FF0F5B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Trusted AI Analytics for Business Teams</span>
                </div>

                <h1 className="font-display text-4xl lg:text-[58px] font-extrabold tracking-[-0.03em] leading-[1.06] text-[#09090B]">
                  <span className="block">Ask your data anything.</span>
                  <span className="block text-[#FF0F5B] mt-1">
                    Audit every number.
                  </span>
                </h1>
              </div>

              <div className="lg:col-span-5">
                <p className="text-base text-[#374151] leading-relaxed mb-5 font-medium">
                  Get instant charts and business answers just by typing a question.
                  Every figure follows your company&apos;s official rules—so you
                  never have to double-check AI math.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/app')}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#FF0F5B] hover:bg-[#DC0A4D] border-2 border-[#09090B] shadow-[3px_3px_0_#09090B] hover:-translate-x-[1px] hover:-translate-y-[1px] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[transform,box-shadow,background-color] duration-100 font-bold text-[#FFFFFF] text-[15px]"
                  >
                    <span>Launch Workspace</span>
                    <span aria-hidden="true">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/app?view=benchmark')}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-[#FFFFFF] hover:bg-[#F9FAFB] border-2 border-[#09090B] shadow-[3px_3px_0_#09090B] hover:-translate-x-[1px] hover:-translate-y-[1px] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[transform,box-shadow,background-color] duration-100 font-bold text-[#09090B] text-[15px]"
                  >
                    See Accuracy Proof
                  </button>
                </div>
              </div>
            </div>

            {/* Single-Focus Interactive Showcase */}
            <HeroStudioWorkbench onLaunchQuestion={onLaunchQuestion} />
          </div>
        </section>

        {/* =================================================================
            FULL-BLEED OBSIDIAN VALUE STRIP (Plain Business Promises)
            ================================================================= */}
        <section
          className="w-full bg-[#09090B] text-[#FFFFFF] border-y-2 border-[#09090B]"
          aria-label="Business Guarantees"
        >
          <div className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#27272A]">
            {VALUE_STRIP.map((item) => (
              <div key={item.title} className="px-6 py-6 flex flex-col gap-1">
                <div
                  className={`font-display text-3xl font-extrabold tabular-nums leading-none ${item.accentClass}`}
                >
                  {item.value}
                </div>
                <div className="text-[14.5px] font-bold text-[#FFFFFF] mt-1.5">
                  {item.title}
                </div>
                <div className="text-[13px] font-medium text-[#9CA3AF]">
                  {item.subtitle}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* =================================================================
            BELOW THE FOLD: "HOW IT WORKS" (3 Simple Steps)
            ================================================================= */}
        <section
          id="how-it-works"
          className="w-full bg-[#FFFFFF] py-14"
        >
          <div className="max-w-6xl mx-auto px-6 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#09090B]">
                  Reliable answers in three simple steps
                </h2>
                <p className="text-[15.5px] font-medium text-[#4B5563]">
                  Built so business leaders move fast without compromising accuracy.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/app?view=metrics')}
                className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors inline-flex items-center gap-1"
              >
                <span>Browse Official Metrics</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div
                  key={step.index}
                  className="bg-[#FFFFFF] border-2 border-[#09090B] p-6 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-0.5 border border-[#09090B] text-[13px] font-bold tabular-nums ${step.badgeClass}`}
                    >
                      {step.index}
                    </span>
                    <h3 className="font-display text-[19px] font-bold text-[#09090B]">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-[14.5px] font-medium leading-relaxed text-[#4B5563]">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Plain-English Footer */}
      <footer className="bg-[#FFFFFF] border-t-2 border-[#09090B]">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#4B5563]">
          <span className="font-bold text-[#09090B]">
            Aegistic · Trusted Business Intelligence
          </span>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="md:hidden font-bold text-[#09090B] hover:text-[#FF0F5B]"
            >
              Official Metrics
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="md:hidden font-bold text-[#09090B] hover:text-[#FF0F5B]"
            >
              Accuracy Proof
            </button>
            <span className="font-semibold">
              Official Company Formulas · View-Only Protection · 1-Click Verification
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
