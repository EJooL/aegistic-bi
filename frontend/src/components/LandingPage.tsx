import React from 'react';
import { AegisticLogo } from './AegisticLogo';
import { InteractiveGridBackdrop } from './InteractiveGridBackdrop';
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
    <div className="relative min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      <InteractiveGridBackdrop />

      {/* Linear-Style Minimal Sticky Navbar */}
      <header className="sticky top-0 z-30 w-full bg-[#08090A]/95 border-b border-white/[0.08]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 h-[58px] flex items-center justify-between gap-4">
          <AegisticLogo onClick={() => onNavigate('/')} />

          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Primary Navigation"
          >
            <a
              href="#overview"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              Overview
            </a>
            <a
              href="#how-it-works"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              How It Works
            </a>
            <a
              href="#why-aegistic"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              Why AegisticBI
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('/app')}
            className="px-3.5 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Launch Workspace
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* SECTION 1 — FULL-VIEWPORT 2-COLUMN LINEAR HERO */}
        <section id="overview" className="max-w-[1280px] w-full mx-auto px-6 sm:px-10 py-12 lg:py-16 lg:min-h-[calc(100vh-58px)] flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Left Column */}
            <div className="lg:col-span-5 space-y-6">
              <h1 className="font-display text-[36px] sm:text-[44px] lg:text-[48px] font-semibold leading-[1.08] tracking-[-0.035em] text-[#F7F8F8]">
                <span className="block">Ask your data anything.</span>
                <span
                  className="block text-[#FFFFFF]"
                  style={{
                    textShadow:
                      '0 0 28px rgba(255, 255, 255, 0.45), 0 0 10px rgba(255, 255, 255, 0.25)',
                  }}
                >
                  Audit every number.
                </span>
              </h1>

              <p className="text-[15.5px] font-normal leading-[1.65] text-[#8A8F98] max-w-[44ch]">
                Self-service analytics backed by a governed Semantic Layer and
                SQL AST guardrails. Fast answers for business teams, zero
                hallucinated math for Finance.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/app')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[14px] font-semibold transition-colors"
                >
                  <span>Launch Workspace</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/app?view=benchmark')}
                  className="px-4 py-2.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[#F7F8F8] text-[14px] font-medium transition-colors"
                >
                  Inspect Benchmark
                </button>
              </div>

              {/* Outcome-Driven Stat Strip (Measured from 60-Case Benchmark) */}
              <div className="pt-6 border-t border-white/[0.08] grid grid-cols-3 gap-6">
                <div>
                  <div className="kpi-number text-[22px] font-semibold text-[#F7F8F8] leading-none">
                    100%
                  </div>
                  <div className="text-[12px] text-[#8A8F98] mt-1.5">
                    Verified Accuracy
                  </div>
                </div>
                <div className="border-l border-white/[0.08] pl-5">
                  <div className="kpi-number text-[22px] font-semibold text-[#F7F8F8] leading-none">
                    0%
                  </div>
                  <div className="text-[12px] text-[#8A8F98] mt-1.5">
                    Hallucinated Math
                  </div>
                </div>
                <div className="border-l border-white/[0.08] pl-5">
                  <div className="kpi-number text-[22px] font-semibold text-[#F7F8F8] leading-none">
                    &lt; 20 ms
                  </div>
                  <div className="text-[12px] text-[#8A8F98] mt-1.5">
                    Live Answer Speed
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Interactive Product Preview */}
            <div className="lg:col-span-7 min-w-0">
              <HeroStudioWorkbench
                onLaunchQuestion={onLaunchQuestion}
                onNavigate={onNavigate}
              />
            </div>
          </div>
        </section>

        {/* SECTION 2 (5-Step Pipeline) + SECTION 3 (Trap Comparison) */}
        <div id="how-it-works">
          <ScrollPipelineShowcase
            onNavigate={onNavigate}
            onLaunchQuestion={onLaunchQuestion}
          />
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#08090A]/90">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-6 flex flex-wrap items-center justify-between gap-4 text-[12.5px] text-[#5F646D]">
          <span className="font-medium text-[#8A8F98]">
            Aegistic · Verified Self-Service BI
          </span>
          <span>
            Metrics-as-Code YAML · Read-Only SQL AST · Full Audit Trail
          </span>
        </div>
      </footer>
    </div>
  );
};
