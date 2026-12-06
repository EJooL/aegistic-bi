import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';

interface HeroGuardrailStageProps {
  onTryQuestion?: (question: string) => void;
}

interface ScenarioTab {
  id: 'verified' | 'trap' | 'blocked';
  index: string;
  label: string;
  livePrompt: string;
}

const SCENARIOS: ScenarioTab[] = [
  {
    id: 'verified',
    index: '01',
    label: 'Verified Answer',
    livePrompt: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
  },
  {
    id: 'trap',
    index: '02',
    label: 'Trap Caught',
    livePrompt: 'Berapa Net Revenue dan Refund Rate per region?',
  },
  {
    id: 'blocked',
    index: '03',
    label: 'SQL Blocked',
    livePrompt: 'DROP TABLE gold.fact_orders',
  },
];

const VERIFIED_BARS = [
  { label: 'Electronics', value: 'Rp 4,5 M', widthPct: 100 },
  { label: 'Fashion', value: 'Rp 3,2 M', widthPct: 71 },
  { label: 'Home & Living', value: 'Rp 2,6 M', widthPct: 58 },
  { label: 'Beauty', value: 'Rp 1,9 M', widthPct: 42 },
];

const CYCLE_MS = 5500;

export const HeroGuardrailStage: React.FC<HeroGuardrailStageProps> = ({
  onTryQuestion,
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
      className="w-full max-w-[520px] mx-auto lg:ml-auto bg-[#FFFFFF] border-2 border-[#09090B] shadow-brutal-md overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-label="Interactive Aegistic Proof Card"
    >
      {/* 3-Tab Switcher */}
      <div
        className="grid grid-cols-3 bg-[#F7F8FA] border-b-2 border-[#09090B]"
        role="tablist"
        aria-label="Proof scenarios"
      >
        {SCENARIOS.map((tab, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`proof-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`proof-panel-${tab.id}`}
              onClick={() => handleSelectTab(idx)}
              className={`relative px-3 py-3 text-left transition-colors duration-150 focus:outline-none ${
                idx > 0 ? 'border-l border-[#BDC4D0]' : ''
              } ${
                isActive
                  ? 'bg-[#FFFFFF] text-[#09090B]'
                  : 'bg-[#F7F8FA] text-[#4B5563] hover:bg-[#FFFFFF] hover:text-[#09090B]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold leading-tight">
                <span
                  className={`tabular-nums shrink-0 ${
                    isActive ? 'text-[#FF0F5B]' : 'text-[#4B5563]'
                  }`}
                >
                  {tab.index}
                </span>
                <span className="truncate">{tab.label}</span>
              </div>

              {isActive && (
                <span
                  key={`${tab.id}-${isManualLocked ? 'locked' : 'auto'}`}
                  className={`absolute left-0 right-0 bottom-0 h-[3px] bg-[#FF0F5B] ${
                    isManualLocked ? 'w-full' : 'animate-tab-progress'
                  }`}
                  style={
                    !isManualLocked && isHovered
                      ? { animationPlayState: 'paused' }
                      : undefined
                  }
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Single-Focus Proof Panel */}
      <div
        role="tabpanel"
        id={`proof-panel-${activeScenario.id}`}
        aria-labelledby={`proof-tab-${activeScenario.id}`}
        className="p-5 sm:p-6 min-h-[340px] flex flex-col justify-between gap-4 bg-[#FFFFFF]"
      >
        {/* SCENARIO 01: VERIFIED ANSWER */}
        {activeScenario.id === 'verified' && (
          <div key="verified" className="space-y-4 animate-stage-fade">
            <div className="bg-[#F7F8FA] border border-[#BDC4D0] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[#4B5563]">
                  Prompt
                </div>
                <div className="text-[14px] font-bold text-[#09090B] truncate mt-0.5">
                  &ldquo;Net Revenue by category, last 6 months&rdquo;
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[11.5px] font-bold text-[#09090B] shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verified
              </span>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between text-[12px] text-[#4B5563] pb-2 border-b border-[#E5E7EB]">
                <span className="font-semibold text-[#09090B]">
                  Completed orders only · Net of discounts
                </span>
                <span className="font-bold text-[#09090B] tabular-nums">
                  11.9 ms
                </span>
              </div>

              {VERIFIED_BARS.map((bar, idx) => (
                <div
                  key={bar.label}
                  className="grid grid-cols-[100px_1fr_64px] items-center gap-3"
                >
                  <span className="text-[13px] font-semibold text-[#4B5563] truncate">
                    {bar.label}
                  </span>
                  <div className="h-3.5 w-full bg-[#F7F8FA] border border-[#E5E7EB] overflow-hidden">
                    <div
                      className="h-full bg-[#5BC2F4] transition-[width] duration-500 ease-out"
                      style={{
                        width: barsExpanded ? `${bar.widthPct}%` : '0%',
                        transitionDelay: `${idx * 55}ms`,
                      }}
                    />
                  </div>
                  <span className="text-[13px] font-bold text-[#09090B] text-right tabular-nums">
                    {bar.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SCENARIO 02: TRAP CAUGHT */}
        {activeScenario.id === 'trap' && (
          <div key="trap" className="space-y-4 animate-stage-fade">
            <div className="bg-[#F7F8FA] border border-[#BDC4D0] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[#4B5563]">
                  Definition trap
                </div>
                <div className="text-[14px] font-bold text-[#09090B] truncate mt-0.5">
                  &ldquo;Total revenue including all orders?&rdquo;
                </div>
              </div>
              <span className="w-2.5 h-2.5 bg-[#67689E] border border-[#09090B] shrink-0" />
            </div>

            <div className="border border-[#BDC4D0] overflow-hidden">
              <div className="bg-[#FFFFFF] px-4 py-3 border-b border-[#E5E7EB] space-y-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[#4B5563]">
                    Raw LLM guess
                  </span>
                  <span className="font-bold text-[#FF0F5B]">Rejected</span>
                </div>
                <pre className="font-mono text-[12px] text-[#4B5563] line-through decoration-[#FF0F5B] decoration-2 overflow-x-auto whitespace-pre-wrap">
                  <code>SUM(total_amount) -- includes refunded &amp; cancelled</code>
                </pre>
              </div>

              <div className="bg-[#09090B] text-[#FFFFFF] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#5BC2F4]">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Official Semantic Contract
                  </span>
                  <span className="text-[#9CA3AF] font-semibold">0% drift</span>
                </div>
                <pre className="sql-code-block-dark px-3 py-2.5 overflow-x-auto whitespace-pre-wrap">
                  <code>
                    <span className="text-[#F9FAFB]">SUM(gross - discount) </span>
                    <span className="text-[#5BC2F4] font-semibold">
                      WHERE status = &apos;completed&apos;
                    </span>
                  </code>
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* SCENARIO 03: SQL BLOCKED */}
        {activeScenario.id === 'blocked' && (
          <div key="blocked" className="space-y-4 animate-stage-fade">
            <div className="bg-[#F7F8FA] border border-[#BDC4D0] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[#4B5563]">
                  Unsafe command
                </div>
                <div className="text-[14px] font-bold text-[#09090B] truncate mt-0.5">
                  DROP TABLE gold.fact_orders
                </div>
              </div>
              <span className="w-2.5 h-2.5 bg-[#FF0F5B] border border-[#09090B] shrink-0" />
            </div>

            <div className="bg-[#09090B] text-[#FFFFFF] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FF0F5B] text-[#FFFFFF] text-[12px] font-bold">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  Blocked at Gate 3 · AST Firewall
                </span>
                <span className="text-[12px] font-semibold text-[#D1D5DB] tabular-nums">
                  0 rows touched
                </span>
              </div>

              <pre className="sql-code-block-dark px-3.5 py-2.5 overflow-x-auto whitespace-pre-wrap">
                <code>
                  <span className="px-1.5 py-0.5 bg-[#FF0F5B] text-[#FFFFFF] font-bold">
                    DROP TABLE
                  </span>
                  <span className="text-[#D1D5DB]"> gold.fact_orders</span>
                </code>
              </pre>

              <p className="text-[13px] text-[#D1D5DB] leading-relaxed">
                Non-SELECT DDL statement intercepted by sqlglot AST verification
                before reaching the read-only warehouse.
              </p>
            </div>
          </div>
        )}

        {/* Compact Interactive Footer */}
        <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-3 text-[12.5px]">
          <span className="font-medium text-[#4B5563]">
            5-gate read-only verification
          </span>
          {onTryQuestion && (
            <button
              type="button"
              onClick={() => onTryQuestion(activeScenario.livePrompt)}
              className="inline-flex items-center gap-1 font-bold text-[#09090B] hover:text-[#FF0F5B] transition-colors"
            >
              <span>Run live in workspace</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
