import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';

interface HeroStudioWorkbenchProps {
  onLaunchQuestion: (question: string) => void;
}

type ScenarioId = 'charts' | 'accuracy' | 'safety';

interface ScenarioTab {
  id: ScenarioId;
  label: string;
  mobileLabel: string;
  prompt: string;
}

const SCENARIOS: ScenarioTab[] = [
  {
    id: 'charts',
    label: '1. Instant Charts',
    mobileLabel: 'Instant Charts',
    prompt: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
  },
  {
    id: 'accuracy',
    label: '2. No Wrong Numbers',
    mobileLabel: 'No Wrong Math',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
  },
  {
    id: 'safety',
    label: '3. Data Stays Safe',
    mobileLabel: 'Data Safe',
    prompt: 'DROP TABLE gold.fact_orders',
  },
];

const CATEGORY_BARS = [
  { label: 'Electronics', value: 'Rp 4,5 M', widthPct: 100 },
  { label: 'Fashion', value: 'Rp 3,2 M', widthPct: 71 },
  { label: 'Home', value: 'Rp 2,6 M', widthPct: 58 },
  { label: 'Beauty', value: 'Rp 1,9 M', widthPct: 42 },
];

const CYCLE_MS = 6000;

export const HeroStudioWorkbench: React.FC<HeroStudioWorkbenchProps> = ({
  onLaunchQuestion,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isManualLocked, setIsManualLocked] = useState(false);
  const [barsExpanded, setBarsExpanded] = useState(false);

  useEffect(() => {
    if (isHovered || isManualLocked) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % SCENARIOS.length);
    }, CYCLE_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isHovered, isManualLocked]);

  useEffect(() => {
    if (activeIndex !== 0) {
      setBarsExpanded(false);
      return;
    }
    setBarsExpanded(false);
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setBarsExpanded(true);
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeIndex]);

  const handleSelectTab = (idx: number) => {
    setActiveIndex(idx);
    setIsManualLocked(true);
  };

  const activeScenario = SCENARIOS[activeIndex];

  return (
    <div
      className="max-w-5xl mx-auto border-2 border-[#09090B] bg-[#FFFFFF] shadow-[5px_5px_0_#09090B] overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-label="Interactive Aegistic Product Showcase"
    >
      {/* Simple Dark Top Tab Bar */}
      <div className="bg-[#09090B] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5 sm:gap-2"
          role="tablist"
          aria-label="Product Highlights"
        >
          {SCENARIOS.map((tab, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectTab(idx)}
                className={`relative px-3 py-1.5 text-[13px] font-bold transition-colors duration-150 focus:outline-none ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#09090B]'
                    : 'bg-[#141417] text-[#D1D5DB] hover:text-[#FFFFFF]'
                }`}
              >
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.mobileLabel}</span>
                {isActive && (
                  <span
                    key={`${tab.id}-${isManualLocked ? 'locked' : 'auto'}`}
                    className={`absolute left-0 right-0 bottom-0 h-[3px] bg-[#FF0F5B] ${
                      isManualLocked ? 'w-full' : 'animate-tab-progress'
                    }`}
                    style={{
                      animationDuration: isManualLocked ? undefined : `${CYCLE_MS}ms`,
                      animationPlayState:
                        !isManualLocked && isHovered ? 'paused' : 'running',
                    }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onLaunchQuestion(activeScenario.prompt)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#FF0F5B] hover:bg-[#DC0A4D] border border-[#FFFFFF] text-[#FFFFFF] text-[13px] font-bold transition-colors duration-100 shrink-0"
        >
          <span>Try It Live</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Spacious Interior Body */}
      <div className="p-6 lg:p-8 min-h-[290px] bg-[#FFFFFF] flex flex-col justify-center">
        {/* TAB 1: INSTANT CHARTS */}
        {activeScenario.id === 'charts' && (
          <div key="charts" className="animate-stage-fade space-y-5">
            <div className="bg-[#F9FAFB] border-[1.5px] border-[#09090B] px-4 py-3 text-[14.5px] text-[#09090B]">
              <span className="font-semibold text-[#4B5563] mr-2">You ask:</span>
              <strong className="font-bold">
                &ldquo;Compare Net Revenue by product category over the last 6 months&rdquo;
              </strong>
            </div>

            <div className="space-y-3.5">
              {CATEGORY_BARS.map((bar, idx) => (
                <div
                  key={bar.label}
                  className="grid grid-cols-[90px_1fr_72px] items-center gap-4"
                >
                  <span className="text-[14px] font-bold text-[#09090B] truncate">
                    {bar.label}
                  </span>
                  <div className="h-5 w-full bg-[#F7F8FA] border-[1.5px] border-[#09090B] overflow-hidden">
                    <div
                      className="h-full bg-[#5BC2F4] transition-[width] duration-500 ease-out"
                      style={{
                        width: barsExpanded ? `${bar.widthPct}%` : '0%',
                        transitionDelay: `${idx * 60}ms`,
                      }}
                    />
                  </div>
                  <span className="text-[14px] font-bold text-[#09090B] text-right tabular-nums whitespace-nowrap">
                    {bar.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E5E7EB] flex items-center gap-2 text-[13.5px] font-semibold text-[#4B5563]">
              <CheckCircle2 className="w-4 h-4 text-[#5BC2F4] shrink-0" />
              <span>
                Calculated using your company&apos;s official Net Revenue rule · Ready to
                verify in 1 click
              </span>
            </div>
          </div>
        )}

        {/* TAB 2: NO WRONG NUMBERS */}
        {activeScenario.id === 'accuracy' && (
          <div key="accuracy" className="animate-stage-fade space-y-5">
            <div className="bg-[#F9FAFB] border-[1.5px] border-[#09090B] px-4 py-3 text-[14.5px] text-[#09090B]">
              <span className="font-semibold text-[#4B5563] mr-2">You ask:</span>
              <strong className="font-bold">
                &ldquo;What is our total revenue this quarter?&rdquo;
              </strong>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Typical AI Tools */}
              <div className="bg-[#FFFFFF] border-[1.5px] border-[#BDC4D0] p-5 space-y-3">
                <span className="inline-block px-2.5 py-0.5 bg-[#FFF5F8] border border-[#FF0F5B] text-[#FF0F5B] text-[12px] font-bold">
                  Typical AI Tools
                </span>
                <p className="text-[15px] font-medium text-[#374151] leading-relaxed">
                  Guesses the formula and accidentally counts cancelled &amp; refunded
                  orders—inflating your revenue.
                </p>
              </div>

              {/* Aegistic Official Rule */}
              <div className="bg-[#09090B] border-2 border-[#09090B] text-[#FFFFFF] p-5 space-y-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#5BC2F4] text-[#09090B] text-[12px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Aegistic Official Rule
                </span>
                <p className="text-[15px] font-medium text-[#E5E7EB] leading-relaxed">
                  Automatically excludes cancelled orders, refunds, and
                  discounts—matching your Finance team&apos;s exact report.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DATA STAYS SAFE */}
        {activeScenario.id === 'safety' && (
          <div key="safety" className="animate-stage-fade space-y-5">
            <div className="bg-[#F9FAFB] border-[1.5px] border-[#09090B] px-4 py-3 text-[14.5px] text-[#09090B]">
              <span className="font-semibold text-[#4B5563] mr-2">
                If someone types:
              </span>
              <strong className="font-bold">
                &ldquo;Delete last year&apos;s sales records&rdquo;
              </strong>
            </div>

            <div className="bg-[#09090B] border-2 border-[#09090B] text-[#FFFFFF] p-6 space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FF0F5B] text-[#FFFFFF] text-[12.5px] font-bold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Blocked Automatically
              </span>

              <h3 className="font-display text-[22px] sm:text-[24px] font-bold text-[#FFFFFF] leading-snug">
                Your company data can never be edited or deleted.
              </h3>

              <p className="text-[15px] text-[#D1D5DB] leading-relaxed max-w-[64ch]">
                Aegistic runs in strict view-only mode. Any attempt to change, erase,
                or access unauthorized records is stopped before it touches your
                database.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <span className="px-3 py-1 bg-[#141417] border border-[#5BC2F4] text-[#5BC2F4] text-[12.5px] font-bold">
                  View-Only Access
                </span>
                <span className="px-3 py-1 bg-[#141417] border border-[#27272A] text-[#FFFFFF] text-[12.5px] font-bold tabular-nums">
                  0 Records Changed
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
