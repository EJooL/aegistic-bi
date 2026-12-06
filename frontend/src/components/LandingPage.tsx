import React, { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { AegisticLogo } from './AegisticLogo';
import { HeroStudioWorkbench } from './HeroStudioWorkbench';
import { ScrollPipelineShowcase } from './ScrollPipelineShowcase';

interface LandingPageProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

const EDITORIAL_PILLARS = [
  {
    index: '01',
    accent: '#FF0F5B',
    title: 'One Official Definition',
    description:
      'Lock how your company calculates Revenue, Margin, and AOV once. Every department sees the exact same verified number with zero spreadsheet drift.',
  },
  {
    index: '02',
    accent: '#5BC2F4',
    title: 'Built-In Safety Guardrails',
    description:
      'Business teams explore freely while automated read-only guardrails stop broken math, uncleaned data, and unsafe commands before they ever run.',
  },
  {
    index: '03',
    accent: '#67689E',
    title: 'Click-to-Audit Transparency',
    description:
      'Never question where a presentation number came from. Every chart ships with its plain-English formula, open-month caveats, and verifiable SQL.',
  },
];

const QUICK_LAUNCH_PROMPTS: {
  label: string;
  dotColor: '#5BC2F4' | '#67689E' | '#FF0F5B';
  question: string;
}[] = [
  {
    label: '12-Month Net Revenue Trend',
    dotColor: '#5BC2F4',
    question: 'Tampilkan tren Net Revenue bulanan selama 12 bulan terakhir',
  },
  {
    label: 'Net Revenue & Refund Rate by Region',
    dotColor: '#67689E',
    question: 'Berapa Net Revenue dan Refund Rate per region?',
  },
  {
    label: 'See Safety Guardrail Block an Unsafe Request',
    dotColor: '#FF0F5B',
    question: 'DROP TABLE gold.fact_orders',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  const [scrollY, setScrollY] = useState(0);
  const [quickPrompt, setQuickPrompt] = useState('');

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setScrollY(window.scrollY || 0);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (trimmed) {
      onLaunchQuestion(trimmed);
    } else {
      onNavigate('/app');
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#09090B] flex flex-col">
      {/* Neo-Brutalist Sticky Navbar */}
      <header className="sticky top-0 z-30 w-full bg-[#FFFFFF] border-b-[2px] border-[#09090B]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-[74px] flex items-center justify-between gap-4">
          <AegisticLogo onClick={() => onNavigate('/')} />

          {/* Centered Navigation */}
          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Primary Navigation"
          >
            <a
              href="#how-it-works"
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors duration-150"
            >
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors duration-150 focus:outline-none focus-visible:underline"
            >
              Metric Catalog
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors duration-150 focus:outline-none focus-visible:underline"
            >
              Accuracy Proof
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=dashboard')}
              className="text-[14px] font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors duration-150 focus:outline-none focus-visible:underline"
            >
              Live Dashboard
            </button>
          </nav>

          {/* Tactile Neo-Brutalist CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/app')}
              className="brutal-btn-primary inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-[14px] font-bold whitespace-nowrap"
            >
              Launch Workspace
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* ===================================================================
            HERO: Neo-Brutalist Headline + Full-Width Live Studio Frame
            =================================================================== */}
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 pb-16 lg:pt-14 lg:pb-24">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 lg:gap-10 mb-10 lg:mb-12">
            <div className="max-w-[780px] space-y-5">
              <h1 className="font-display text-[40px] sm:text-[54px] lg:text-[62px] font-bold leading-[1.06] tracking-[-0.04em] text-[#09090B]">
                Ask your data anything.{' '}
                <span className="inline-block bg-[#FF0F5B] text-[#FFFFFF] px-3 py-0.5 mt-1 border-[3px] border-[#09090B] shadow-brutal-md">
                  Audit every number.
                </span>
              </h1>
              <p className="text-[16px] font-medium leading-[1.6] text-[#4B5563] max-w-[58ch]">
                Give every team instant self-service answers in plain language without
                risking bad math. Every chart follows your official company definitions
                and comes ready to verify in one click.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 shrink-0 lg:pb-1">
              <button
                type="button"
                onClick={() => onNavigate('/app')}
                className="brutal-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14.5px] font-bold"
              >
                <span>Launch Workspace</span>
                <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/app?view=benchmark')}
                className="brutal-btn inline-flex items-center gap-2 px-5 py-3 bg-[#FFFFFF] hover:bg-[#5BC2F4] text-[#09090B] text-[14.5px] font-bold"
              >
                See Accuracy Proof
              </button>
            </div>
          </div>

          {/* Full-Width 3-Pane Interactive Studio Preview */}
          <HeroStudioWorkbench
            scrollY={scrollY}
            onLaunchQuestion={onLaunchQuestion}
            onNavigate={onNavigate}
          />

          {/* Neo-Brutalist 3-Block Executive Proof Strip */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="brutal-card-sm p-5 flex items-center gap-4">
              <span className="w-3.5 h-10 bg-[#5BC2F4] border-2 border-[#09090B] shrink-0" aria-hidden="true" />
              <div>
                <div className="kpi-number text-[28px] font-bold text-[#09090B] leading-none">
                  7
                </div>
                <div className="text-[13.5px] font-semibold text-[#4B5563] mt-1">
                  Finance-Approved Business Metrics
                </div>
              </div>
            </div>
            <div className="brutal-card-sm p-5 flex items-center gap-4">
              <span className="w-3.5 h-10 bg-[#FF0F5B] border-2 border-[#09090B] shrink-0" aria-hidden="true" />
              <div>
                <div className="kpi-number text-[28px] font-bold text-[#09090B] leading-none">
                  &lt; 1 sec
                </div>
                <div className="text-[13.5px] font-semibold text-[#4B5563] mt-1">
                  Verified Answers with Audit Receipts
                </div>
              </div>
            </div>
            <div className="brutal-card-sm p-5 flex items-center gap-4">
              <span className="w-3.5 h-10 bg-[#67689E] border-2 border-[#09090B] shrink-0" aria-hidden="true" />
              <div>
                <div className="kpi-number text-[28px] font-bold text-[#09090B] leading-none">
                  Read-Only
                </div>
                <div className="text-[13.5px] font-semibold text-[#4B5563] mt-1">
                  Protected Access to Approved Data
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================================================================
            SCROLL-DRIVEN DYNAMIC STORYTELLING
            =================================================================== */}
        <div id="how-it-works">
          <ScrollPipelineShowcase
            onNavigate={onNavigate}
            onLaunchQuestion={onLaunchQuestion}
          />
        </div>

        {/* ===================================================================
            3-COLUMN NEO-BRUTALIST VALUE PROPOSITION CARDS
            =================================================================== */}
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[28px] sm:text-[36px] font-bold tracking-[-0.03em] text-[#09090B]">
              Built for business speed. Engineered for finance-grade trust.
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="brutal-btn bg-[#FFFFFF] hover:bg-[#5BC2F4] text-[#09090B] px-4 py-2 text-[13.5px] font-bold inline-flex items-center gap-1.5"
            >
              <span>Browse Metric Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {EDITORIAL_PILLARS.map((pillar) => (
              <div
                key={pillar.index}
                className="brutal-card flex flex-col overflow-hidden"
              >
                <div
                  className="h-2.5 w-full border-b-2 border-[#09090B]"
                  style={{ backgroundColor: pillar.accent }}
                  aria-hidden="true"
                />
                <div className="p-6 flex flex-col gap-3 flex-1">
                  <div className="flex items-center gap-3">
                    <span
                      style={{ backgroundColor: pillar.accent }}
                      className="px-2 py-0.5 border-2 border-[#09090B] text-[13px] font-bold text-[#FFFFFF] tabular-nums"
                    >
                      {pillar.index}
                    </span>
                    <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[#09090B]">
                      {pillar.title}
                    </h3>
                  </div>
                  <p className="text-[15px] leading-[1.65] text-[#4B5563]">
                    {pillar.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ===================================================================
            FINALE INTERACTIVE NEO-BRUTALIST LAUNCHPAD
            =================================================================== */}
        <section className="dot-grid-canvas border-t-[2px] border-[#09090B]">
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
            <div className="bg-[#09090B] border-[3px] border-[#09090B] shadow-[8px_8px_0px_#FF0F5B] text-[#FFFFFF] p-6 sm:p-10 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2 max-w-[640px]">
                  <h2 className="font-display text-[28px] sm:text-[38px] font-bold leading-[1.08] tracking-[-0.035em] text-[#FFFFFF]">
                    See verified answers on live business data in seconds.
                  </h2>
                  <p className="text-[15px] text-[#D1D5DB] leading-relaxed">
                    Type any question in Indonesian or English below, or pick an
                    example to test boardroom-ready self-service BI right now.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleQuickSubmit}
                className="flex flex-col sm:flex-row items-stretch gap-3.5"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={quickPrompt}
                    onChange={(e) => setQuickPrompt(e.target.value)}
                    placeholder="Try: Tampilkan tren Net Revenue bulanan selama 12 bulan terakhir"
                    aria-label="Ask Aegistic directly from home page"
                    className="w-full pl-11 pr-4 py-3.5 bg-[#141417] border-2 border-[#FFFFFF] text-[14.5px] font-medium text-[#FFFFFF] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5BC2F4] shadow-[4px_4px_0px_#5BC2F4] transition-colors duration-150"
                  />
                </div>
                <button
                  type="submit"
                  className="brutal-btn-pink-on-dark inline-flex items-center justify-center gap-2 px-6 py-3.5 text-[14.5px] font-bold shrink-0"
                >
                  <span>Try It Live</span>
                  <span aria-hidden="true">→</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {QUICK_LAUNCH_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onLaunchQuestion(item.question)}
                    className="brutal-btn-on-dark inline-flex items-center gap-2.5 px-3.5 py-2 bg-[#141417] hover:bg-[#FFFFFF] text-[#FFFFFF] hover:text-[#09090B] text-[13px] font-bold"
                  >
                    <span
                      className="w-2.5 h-2.5 border border-[#09090B] shrink-0"
                      style={{ backgroundColor: item.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Bold Neo-Brutalist Footer */}
      <footer className="border-t-[2px] border-[#09090B] bg-[#FFFFFF]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-[13.5px] text-[#4B5563]">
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
              Accuracy Proof
            </button>
            <span className="font-semibold">
              Approved Business Metrics · Read-Only Security · Full Audit Trail
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
