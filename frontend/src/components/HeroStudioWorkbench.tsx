import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Layers,
  ArrowUpRight,
} from 'lucide-react';

interface HeroStudioWorkbenchProps {
  scrollY?: number;
  onLaunchQuestion: (question: string) => void;
  onNavigate: (path: string) => void;
}

type ScenarioId = 'verified' | 'trap' | 'blocked';

interface ScenarioConfig {
  id: ScenarioId;
  index: string;
  label: string;
  mobileLabel: string;
  prompt: string;
  auditStrip: string;
  astStatus: 'verified' | 'blocked';
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'verified',
    index: '01',
    label: 'Verified Answer',
    mobileLabel: 'Verified',
    prompt: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
    auditStrip: '4/4 Safety Checks · Read-Only · 11.9 ms',
    astStatus: 'verified',
  },
  {
    id: 'trap',
    index: '02',
    label: 'Trap Caught',
    mobileLabel: 'Trap Caught',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
    auditStrip: '4/4 Safety Checks · Finance Rules Locked · 16.4 ms',
    astStatus: 'verified',
  },
  {
    id: 'blocked',
    index: '03',
    label: 'SQL Blocked',
    mobileLabel: 'SQL Blocked',
    prompt: 'DROP TABLE gold.fact_orders',
    auditStrip: 'Blocked at Gate 3 · 0 Rows Touched · 0.4 ms',
    astStatus: 'blocked',
  },
];

const METRIC_LIST = [
  {
    key: 'net_revenue',
    label: 'Net Revenue',
    format: 'IDR',
    prompt: 'Tampilkan tren Net Revenue bulanan selama 12 bulan terakhir',
  },
  {
    key: 'gross_revenue',
    label: 'Gross Revenue (GMV)',
    format: 'IDR',
    prompt: 'Show GMV by customer segment',
  },
  {
    key: 'total_orders',
    label: 'Completed Orders',
    format: 'COUNT',
    prompt: 'Show monthly Completed Orders for the last 6 months',
  },
  {
    key: 'aov',
    label: 'Average Order Value',
    format: 'IDR',
    prompt: 'What is the Average Order Value (AOV) by region?',
  },
  {
    key: 'gross_margin_pct',
    label: 'Gross Margin (%)',
    format: 'PCT',
    prompt: 'Tampilkan Gross Margin (%) per kategori produk',
  },
  {
    key: 'repeat_purchase_rate',
    label: 'Repeat Purchase Rate',
    format: 'PCT',
    prompt: 'Berapa Repeat Purchase Rate per segmen pelanggan?',
  },
  {
    key: 'refund_rate',
    label: 'Refund & Cancel Rate',
    format: 'PCT',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
  },
];

const VERIFIED_BARS = [
  { label: 'Electronics', value: 'Rp 4,5 M', widthPct: 100 },
  { label: 'Fashion', value: 'Rp 3,2 M', widthPct: 71 },
  { label: 'Home & Living', value: 'Rp 2,6 M', widthPct: 58 },
  { label: 'Beauty', value: 'Rp 1,9 M', widthPct: 42 },
];

const CYCLE_MS = 5500;

export const HeroStudioWorkbench: React.FC<HeroStudioWorkbenchProps> = ({
  onLaunchQuestion,
  onNavigate,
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

  const handleSelectScenario = (idx: number) => {
    setActiveIndex(idx);
    setIsManualLocked(true);
  };

  const scenario = SCENARIOS[activeIndex];

  return (
    <div
      className="brutal-card-lg w-full bg-[#09090B] text-[#FFFFFF] overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-label="Interactive Aegistic BI Studio Preview"
    >
      {/* Top Toolbar: 3 Scenario Tabs + Try Live CTA */}
      <div className="bg-[#09090B] border-b-2 border-[#27272A]">
        <div className="px-4 h-12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 pr-3 border-r-2 border-[#27272A] shrink-0">
              <span className="w-2.5 h-2.5 bg-[#FF0F5B]" />
              <span className="w-2.5 h-2.5 bg-[#5BC2F4]" />
              <span className="w-2.5 h-2.5 bg-[#67689E]" />
            </div>

            <div
              className="hidden sm:flex items-center gap-1.5"
              role="tablist"
              aria-label="Live Product Scenarios"
            >
              {SCENARIOS.map((tab, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectScenario(idx)}
                    className={`relative px-3 py-1.5 text-[13px] font-bold transition-colors duration-150 whitespace-nowrap border-2 focus:outline-none ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#09090B] border-[#FFFFFF]'
                        : 'bg-[#141417] text-[#D1D5DB] border-[#27272A] hover:border-[#FFFFFF] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span
                      className={`mr-1.5 tabular-nums ${
                        isActive ? 'text-[#FF0F5B]' : 'text-[#5BC2F4]'
                      }`}
                    >
                      {tab.index}
                    </span>
                    <span>{tab.label}</span>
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
            <span className="sm:hidden text-[13px] font-bold text-[#FFFFFF]">
              Aegistic Preview
            </span>
          </div>

          <button
            type="button"
            onClick={() => onLaunchQuestion(scenario.prompt)}
            className="brutal-btn-pink-on-dark inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-bold shrink-0"
          >
            <span>Try Live</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Mobile 3-Tab Sub-Bar */}
        <div
          className="sm:hidden grid grid-cols-3 border-t-2 border-[#27272A] divide-x-2 divide-[#27272A]"
          role="tablist"
          aria-label="Mobile Product Scenarios"
        >
          {SCENARIOS.map((tab, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={`mobile-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectScenario(idx)}
                className={`relative px-2 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#09090B]'
                    : 'bg-[#09090B] text-[#9CA3AF]'
                }`}
              >
                <div className="flex flex-col gap-0.5 text-[11.5px] font-bold leading-tight">
                  <span
                    className={`tabular-nums ${
                      isActive ? 'text-[#FF0F5B]' : 'text-[#5BC2F4]'
                    }`}
                  >
                    {tab.index}
                  </span>
                  <span className="whitespace-nowrap">{tab.mobileLabel}</span>
                </div>
                {isActive && (
                  <span
                    key={`m-${tab.id}-${isManualLocked ? 'locked' : 'auto'}`}
                    className={`absolute left-0 right-0 bottom-0 h-[3px] bg-[#FF0F5B] ${
                      isManualLocked ? 'w-full' : 'animate-tab-progress'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean Single-Focus Canvas (Fits cleanly in right Hero column) */}
      <div className="grid grid-cols-1">
        {/* Compact Left KPI List hidden in side-by-side hero to keep preview crisp */}
        <div className="hidden">
          <div className="px-4 py-2 border-b border-[#27272A] flex items-center justify-between text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#FFFFFF]">
              <Layers className="w-3.5 h-3.5 text-[#5BC2F4]" />
              Approved KPIs
            </span>
            <span className="tabular-nums font-bold text-[#5BC2F4]">7</span>
          </div>

          <div className="flex-1 p-1.5 space-y-0.5">
            {METRIC_LIST.map((m) => {
              const isSelected =
                (scenario.id === 'verified' && m.key === 'net_revenue') ||
                (scenario.id === 'trap' &&
                  (m.key === 'net_revenue' || m.key === 'refund_rate'));
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => onLaunchQuestion(m.prompt)}
                  className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[12px] transition-colors ${
                    isSelected
                      ? 'bg-[#5BC2F4] text-[#09090B] font-bold'
                      : 'text-[#D1D5DB] hover:bg-[#141417] hover:text-[#FFFFFF] font-medium'
                  }`}
                >
                  <span className="truncate">{m.label}</span>
                  <span
                    className={`text-[11px] shrink-0 font-bold ${
                      isSelected ? 'text-[#09090B]' : 'text-[#9CA3AF]'
                    }`}
                  >
                    {m.format}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-2 border-t border-[#27272A]">
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="w-full py-1.5 px-2.5 border border-[#27272A] hover:border-[#FFFFFF] bg-[#141417] text-[#FFFFFF] text-[12px] font-bold flex items-center justify-between transition-colors"
            >
              <span>Metric Catalog</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Uncluttered White Canvas */}
        <div className="bg-[#FFFFFF] text-[#09090B] flex flex-col justify-between min-h-[300px]">
          {/* Prompt Strip */}
          <div className="px-5 py-3 bg-[#F7F8FA] border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.05em] text-[#4B5563]">
                Prompt
              </div>
              <div className="text-[15px] font-bold text-[#09090B] truncate mt-0.5">
                &ldquo;{scenario.prompt}&rdquo;
              </div>
            </div>
            {scenario.astStatus === 'verified' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#5BC2F4] border border-[#09090B] text-[12px] font-bold text-[#09090B] shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verified by Semantic Layer
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FF0F5B] border border-[#09090B] text-[12px] font-bold text-[#FFFFFF] shrink-0">
                <ShieldAlert className="w-3.5 h-3.5" />
                AST Guardrail Blocked
              </span>
            )}
          </div>

          {/* Primary Content Body (Zero Overlapping Cards) */}
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
            {scenario.id === 'verified' && (
              <div key="studio-verified" className="animate-stage-fade space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E5E7EB]">
                  <span className="text-[14px] font-bold text-[#09090B]">
                    Net Revenue by Product Category (Last 6 Months)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#FFF5F8] border border-[#BDC4D0] text-[11.5px] font-bold text-[#09090B] tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF0F5B]" />
                    2026-11 · Open Month
                  </span>
                </div>

                <div className="space-y-3.5">
                  {VERIFIED_BARS.map((bar, idx) => (
                    <div
                      key={bar.label}
                      className="grid grid-cols-[105px_1fr_72px] items-center gap-3"
                    >
                      <span className="text-[13px] font-bold text-[#09090B] truncate">
                        {bar.label}
                      </span>
                      <div className="h-4 w-full bg-[#F7F8FA] border border-[#BDC4D0] overflow-hidden">
                        <div
                          className="h-full bg-[#5BC2F4] transition-[width] duration-500 ease-out"
                          style={{
                            width: barsExpanded ? `${bar.widthPct}%` : '0%',
                            transitionDelay: `${idx * 60}ms`,
                          }}
                        />
                      </div>
                      <span className="text-[13px] font-bold text-[#09090B] text-right tabular-nums whitespace-nowrap">
                        {bar.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {scenario.id === 'trap' && (
              <div key="studio-trap" className="animate-stage-fade space-y-4">
                <div className="border border-[#BDC4D0] bg-[#F7F8FA] px-4 py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-bold text-[#4B5563]">
                      Typical AI Guess
                    </span>
                    <span className="font-bold text-[#FF0F5B]">Rejected</span>
                  </div>
                  <div className="text-[13.5px] font-bold text-[#4B5563] line-through decoration-[#FF0F5B] decoration-2">
                    Filters all orders to &ldquo;completed&rdquo; first, silently reporting Refund Rate as 0.0%.
                  </div>
                </div>

                <div className="bg-[#09090B] text-[#FFFFFF] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#5BC2F4]">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      Official Company Definitions Enforced
                    </span>
                    <span className="text-[12px] font-semibold text-[#9CA3AF]">
                      20/20 traps passed
                    </span>
                  </div>
                  <pre className="sql-code-block-dark px-3.5 py-2.5 overflow-x-auto whitespace-pre-wrap text-[12px]">
                    <code>
                      <span className="text-[#F9FAFB]">
                        Net Revenue  = completed orders after discount{'\n'}
                      </span>
                      <span className="text-[#5BC2F4] font-semibold">
                        Refund Rate  = (refunded + cancelled) / all orders
                      </span>
                    </code>
                  </pre>
                </div>
              </div>
            )}

            {scenario.id === 'blocked' && (
              <div key="studio-blocked" className="animate-stage-fade">
                <div className="bg-[#09090B] text-[#FFFFFF] p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FF0F5B] text-[#FFFFFF] text-[12.5px] font-bold">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      Blocked Before Reaching Data
                    </span>
                    <span className="text-[12.5px] font-semibold text-[#D1D5DB] tabular-nums">
                      0 records touched · 0.4 ms
                    </span>
                  </div>

                  <pre className="sql-code-block-dark px-4 py-3 overflow-x-auto whitespace-pre-wrap">
                    <code>
                      <span className="px-2 py-0.5 bg-[#FF0F5B] text-[#FFFFFF] font-bold">
                        DROP TABLE
                      </span>
                      <span className="text-[#D1D5DB]"> gold.fact_orders</span>
                    </code>
                  </pre>

                  <p className="text-[13.5px] text-[#D1D5DB] leading-relaxed">
                    Non-SELECT DDL statements are intercepted at Gate 3 by the
                    sqlglot AST firewall before opening a database connection.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Clean 1-Line Bottom Audit Strip */}
          <div className="px-5 py-2.5 bg-[#F7F8FA] border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-2 font-bold text-[#09090B] tabular-nums">
              <span
                className={`w-2 h-2 ${
                  scenario.astStatus === 'verified' ? 'bg-[#5BC2F4]' : 'bg-[#FF0F5B]'
                }`}
                aria-hidden="true"
              />
              <span>{scenario.auditStrip}</span>
            </span>
            <button
              type="button"
              onClick={() => onLaunchQuestion(scenario.prompt)}
              className="font-bold text-[#09090B] hover:text-[#FF0F5B] inline-flex items-center gap-1 transition-colors"
            >
              <span>Inspect full SQL in workspace</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
