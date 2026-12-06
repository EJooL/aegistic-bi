import React from 'react';
import { AegisticLogo } from './AegisticLogo';
import { FloatingDataBackdrop } from './FloatingDataBackdrop';
import { HeroStudioWorkbench } from './HeroStudioWorkbench';
import { ScrollPipelineShowcase } from './ScrollPipelineShowcase';

interface LandingPageProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#09090B] flex flex-col">
      {/* Minimalist Sticky Navbar */}
      <header className="sticky top-0 z-30 w-full bg-[#FFFFFF] border-b-[2px] border-[#09090B]">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 h-[62px] flex items-center justify-between gap-4">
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
              Metric Catalog
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors"
            >
              Benchmark
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('/app')}
            className="brutal-btn-primary inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-[14px] font-bold whitespace-nowrap shrink-0"
          >
            Launch Workspace
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* =================================================================
            SECTION 1 — 2-COLUMN SPLIT HERO (FULL-VIEWPORT ABOVE THE FOLD)
            ================================================================= */}
        <section className="relative overflow-hidden">
          <FloatingDataBackdrop />
          <div className="relative z-10 max-w-[1440px] w-full mx-auto px-6 sm:px-10 lg:px-14 py-10 lg:py-16 lg:min-h-[calc(100vh-64px)] flex items-center">
            <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 xl:gap-24 items-center">
            {/* Left Column: Pitch, CTAs & Stats */}
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#F7F8FA] border border-[#BDC4D0] text-[12px] font-bold text-[#09090B]">
                <span className="px-1.5 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[10.5px] font-bold text-[#09090B]">
                  New
                </span>
                <span>BYO Data + Multi-Turn Exploration</span>
              </div>

              <h1 className="font-display text-[32px] sm:text-[38px] lg:text-[42px] font-bold leading-[1.08] tracking-[-0.035em] text-[#09090B]">
                <span className="block">Ask your data anything.</span>
                <span className="block text-[#FF0F5B]">Audit every number.</span>
              </h1>

              <p className="text-[15.5px] font-medium leading-[1.6] text-[#4B5563] max-w-[46ch]">
                Turn plain-language questions into boardroom-ready charts backed by
                a governed Semantic Layer and SQL AST Guardrails—zero bad math,
                zero guesswork.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/app')}
                  className="brutal-btn-primary inline-flex items-center gap-2 px-5 py-3 text-[14px] font-bold"
                >
                  <span>Launch Workspace</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/app?view=benchmark')}
                  className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors py-2"
                >
                  <span>Inspect Benchmark</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              {/* Compact 3-Stat Strip */}
              <div className="pt-5 border-t border-[#BDC4D0] grid grid-cols-3 gap-4">
                <div>
                  <div className="kpi-number text-[22px] sm:text-[24px] font-bold text-[#09090B] leading-none">
                    7
                  </div>
                  <div className="text-[12px] font-semibold text-[#4B5563] mt-1">
                    Governed Metrics
                  </div>
                </div>
                <div className="border-l border-[#E5E7EB] pl-4">
                  <div className="kpi-number text-[22px] sm:text-[24px] font-bold text-[#09090B] leading-none">
                    5-Gate
                  </div>
                  <div className="text-[12px] font-semibold text-[#4B5563] mt-1">
                    AST Guardrails
                  </div>
                </div>
                <div className="border-l border-[#E5E7EB] pl-4">
                  <div className="kpi-number text-[22px] sm:text-[24px] font-bold text-[#09090B] leading-none">
                    100%
                  </div>
                  <div className="text-[12px] font-semibold text-[#4B5563] mt-1">
                    Read-Only &amp; Audited
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Interactive Product Preview */}
            <div className="lg:col-span-7 min-w-0 xl:pl-4">
              <HeroStudioWorkbench
                onLaunchQuestion={onLaunchQuestion}
                onNavigate={onNavigate}
              />
            </div>
            </div>
          </div>
        </section>

        {/* =================================================================
            SECTION 2 (5-Step Pipeline) + SECTION 3 (Dark Trap Comparison)
            ================================================================= */}
        <div id="how-it-works">
          <ScrollPipelineShowcase
            onNavigate={onNavigate}
            onLaunchQuestion={onLaunchQuestion}
          />
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="bg-[#FFFFFF]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#4B5563]">
          <span className="font-bold text-[#09090B]">
            Aegistic · Verified Self-Service BI
          </span>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="md:hidden font-bold text-[#09090B] hover:text-[#FF0F5B]"
            >
              Metric Catalog
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="md:hidden font-bold text-[#09090B] hover:text-[#FF0F5B]"
            >
              Benchmark
            </button>
            <span className="font-medium">
              Approved Business Metrics · Read-Only Security · Full Audit Trail
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
