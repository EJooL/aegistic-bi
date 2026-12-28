import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';

interface HeroStudioWorkbenchProps {
  onLaunchQuestion: (question: string) => void;
  onNavigate: (path: string) => void;
}

type ScenarioId = 'verified' | 'trap' | 'blocked';

interface Scenario {
  id: ScenarioId;
  index: string;
  label: string;
  prompt: string;
  status: 'verified' | 'blocked';
  auditLine: string;
}

const SCENARIOS: Scenario[] = [
  {
    id: 'verified',
    index: '01',
    label: 'Verified Answer',
    prompt: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
    status: 'verified',
    auditLine: '4/4 AST Checks · Read-Only · 11.9 ms',
  },
  {
    id: 'trap',
    index: '02',
    label: 'Trap Caught',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
    status: 'verified',
    auditLine: '4/4 AST Checks · Finance Rules Locked · 16.4 ms',
  },
  {
    id: 'blocked',
    index: '03',
    label: 'SQL Blocked',
    prompt: 'DROP TABLE gold.fact_orders',
    status: 'blocked',
    auditLine: 'Blocked at Gate 3 · 0 Rows Touched · 0.4 ms',
  },
];

const VERIFIED_BARS = [
  { label: 'Electronics', value: 'Rp 4,5 M', widthPct: 100 },
  { label: 'Fashion', value: 'Rp 3,2 M', widthPct: 71 },
  { label: 'Home & Living', value: 'Rp 2,6 M', widthPct: 58 },
  { label: 'Beauty', value: 'Rp 1,9 M', widthPct: 42 },
];

export const HeroStudioWorkbench: React.FC<HeroStudioWorkbenchProps> = ({
  onLaunchQuestion,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [barsExpanded, setBarsExpanded] = useState(false);

  useEffect(() => {
    if (activeIndex !== 0) {
      setBarsExpanded(false);
      return;
    }
    setBarsExpanded(false);
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setBarsExpanded(true));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeIndex]);

  const scenario = SCENARIOS[activeIndex];

  return (
    <div
      className="w-full rounded-lg bg-[#0F1012] border border-white/[0.1] overflow-hidden"
      aria-label="Interactive Aegistic Preview"
    >
      {/* Clean Linear Tab Bar */}
      <div className="px-4 h-12 border-b border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1" role="tablist">
          {SCENARIOS.map((tab, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIndex(idx)}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1A1B1F] text-[#F7F8F8] border border-white/[0.12]'
                    : 'text-[#8A8F98] hover:text-[#F7F8F8] border border-transparent'
                }`}
              >
                <span className="mr-1.5 text-[#5F646D] tabular-nums">
                  {tab.index}
                </span>
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onLaunchQuestion(scenario.prompt)}
          className="px-3 py-1 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[12px] font-medium text-[#F7F8F8] transition-colors shrink-0"
        >
          Try Live
        </button>
      </div>

      {/* Prompt Strip */}
      <div className="px-5 py-3.5 bg-[#0B0C0E] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11.5px] font-medium text-[#5F646D]">Query</div>
          <div className="text-[14px] font-medium text-[#F7F8F8] truncate mt-0.5">
            &ldquo;{scenario.prompt}&rdquo;
          </div>
        </div>
        {scenario.status === 'verified' ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 text-[12px] font-medium text-[#4EA7FC] shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#E5484D]/10 border border-[#E5484D]/30 text-[12px] font-medium text-[#E5484D] shrink-0">
            <ShieldAlert className="w-3.5 h-3.5" />
            Blocked
          </span>
        )}
      </div>

      {/* Main Preview Body */}
      <div className="p-5 min-h-[250px] flex flex-col justify-center">
        {scenario.id === 'verified' && (
          <div key="v" className="animate-stage-fade space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
              <span className="text-[13.5px] font-medium text-[#F7F8F8]">
                Net Revenue by Product Category (Last 6 Months)
              </span>
              <span className="text-[11.5px] font-medium text-[#E5484D] tabular-nums">
                2026-11 · Open Month
              </span>
            </div>

            <div className="space-y-3.5">
              {VERIFIED_BARS.map((bar, idx) => (
                <div
                  key={bar.label}
                  className="grid grid-cols-[105px_1fr_70px] items-center gap-3"
                >
                  <span className="text-[13px] font-medium text-[#8A8F98] truncate">
                    {bar.label}
                  </span>
                  <div className="h-3 w-full rounded-sm bg-[#141518] overflow-hidden">
                    <div
                      className="h-full bg-[#4EA7FC] rounded-sm transition-[width] duration-500 ease-out"
                      style={{
                        width: barsExpanded ? `${bar.widthPct}%` : '0%',
                        transitionDelay: `${idx * 50}ms`,
                      }}
                    />
                  </div>
                  <span className="text-[13px] font-medium text-[#F7F8F8] text-right tabular-nums">
                    {bar.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {scenario.id === 'trap' && (
          <div key="t" className="animate-stage-fade space-y-3.5">
            <div className="rounded-md bg-[#141518] border border-white/[0.06] px-4 py-3 space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#8A8F98]">Typical AI Guess</span>
                <span className="text-[#E5484D] font-medium">Rejected</span>
              </div>
              <div className="text-[13px] text-[#5F646D] line-through decoration-[#E5484D]">
                Applies WHERE order_status = &apos;completed&apos; globally, reporting Refund Rate as 0.0%.
              </div>
            </div>

            <div className="rounded-md bg-[#0B0C0E] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#4EA7FC]">
                  <ShieldCheck className="w-4 h-4" />
                  Official Definitions Enforced
                </span>
                <span className="text-[#5F646D] tabular-nums">20/20 traps passed</span>
              </div>
              <pre className="sql-code-block px-3.5 py-2.5 overflow-x-auto whitespace-pre-wrap">
                <code>
                  <span className="text-[#F7F8F8]">
                    Net Revenue  = completed orders after discount{'\n'}
                  </span>
                  <span className="text-[#4EA7FC]">
                    Refund Rate  = (refunded + cancelled) / all orders
                  </span>
                </code>
              </pre>
            </div>
          </div>
        )}

        {scenario.id === 'blocked' && (
          <div key="b" className="animate-stage-fade rounded-md bg-[#0B0C0E] border border-[#E5484D]/25 p-4 space-y-3">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-medium text-[#E5484D]">
                Intercepted at Gate 3 · sqlglot AST Firewall
              </span>
              <span className="text-[#8A8F98] tabular-nums">0 rows touched · 0.4 ms</span>
            </div>
            <pre className="sql-code-block px-3.5 py-2.5 overflow-x-auto">
              <code>
                <span className="px-1.5 py-0.5 rounded bg-[#E5484D]/20 text-[#E5484D] font-semibold">
                  DROP TABLE
                </span>
                <span className="text-[#8A8F98]"> gold.fact_orders</span>
              </code>
            </pre>
            <p className="text-[13px] text-[#8A8F98] leading-relaxed">
              Non-SELECT DDL statements are rejected before opening a read-only database connection.
            </p>
          </div>
        )}
      </div>

      {/* Footer Strip */}
      <div className="px-5 py-3 bg-[#0B0C0E] border-t border-white/[0.08] flex items-center justify-between gap-2 text-[12px] text-[#8A8F98]">
        <span className="inline-flex items-center gap-2 tabular-nums">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              scenario.status === 'verified' ? 'bg-[#4EA7FC]' : 'bg-[#E5484D]'
            }`}
          />
          {scenario.auditLine}
        </span>
        <button
          type="button"
          onClick={() => onLaunchQuestion(scenario.prompt)}
          className="text-[#F7F8F8] hover:text-[#5E6AD2] font-medium transition-colors"
        >
          Inspect in workspace
        </button>
      </div>
    </div>
  );
};
