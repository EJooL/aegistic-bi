import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

interface HeroStudioWorkbenchProps {
  onLaunchQuestion: (question: string) => void;
  onNavigate: (path: string) => void;
}

type TabId = 'revenue' | 'governance' | 'firewall';

const TABS: { id: TabId; label: string; prompt: string }[] = [
  {
    id: 'revenue',
    label: 'Revenue',
    prompt: 'Compare Net Revenue by product category over the last 6 months',
  },
  {
    id: 'governance',
    label: 'Governance',
    prompt: 'What is Net Revenue and Refund Rate by region?',
  },
  {
    id: 'firewall',
    label: 'Firewall',
    prompt: 'DROP TABLE gold.fact_orders',
  },
];

const REVENUE_ROWS = [
  { label: 'Electronics', value: 'Rp 4,5 M', pct: 100 },
  { label: 'Fashion', value: 'Rp 3,2 M', pct: 71 },
  { label: 'Home & Living', value: 'Rp 2,6 M', pct: 58 },
  { label: 'Beauty', value: 'Rp 1,9 M', pct: 42 },
];

export const HeroStudioWorkbench: React.FC<HeroStudioWorkbenchProps> = ({
  onLaunchQuestion,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('revenue');
  const [barsReady, setBarsReady] = useState(false);
  const isHoveredRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isHoveredRef.current) return;
      setActiveTab((prev) => {
        const idx = TABS.findIndex((t) => t.id === prev);
        return TABS[(idx + 1) % TABS.length].id;
      });
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeTab !== 'revenue') {
      setBarsReady(false);
      return;
    }
    setBarsReady(false);
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setBarsReady(true));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab]);

  const current = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div
      className="w-full py-2"
      aria-label="Aegistic Live Preview"
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
    >
      {/* Borderless Underline Tab Strip */}
      <div className="pb-3 border-b border-white/[0.08] flex items-center justify-between gap-4">
        <div className="flex items-center gap-6" role="tablist">
          {TABS.map((tab) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative pb-3 -mb-3 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'text-[#F7F8F8]'
                    : 'text-[#5F646D] hover:text-[#8A8F98]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#F7F8F8]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onLaunchQuestion(current.prompt)}
          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
        >
          <span>Open in app</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Open-Canvas Stage (Fixed Height — Zero Layout Shift Across Tabs) */}
      <div className="pt-7 h-[348px] flex flex-col justify-between">
        {/* Prompt + Status */}
        <div className="flex items-baseline justify-between gap-4 shrink-0">
          <p className="text-[16px] font-medium text-[#F7F8F8] leading-snug tracking-[-0.01em] truncate">
            {current.prompt}
          </p>
          <span
            className={`text-[12.5px] font-medium shrink-0 ${
              activeTab === 'firewall' ? 'text-[#E5484D]' : 'text-[#34D399]'
            }`}
          >
            {activeTab === 'firewall' ? 'Blocked' : 'Verified'}
          </span>
        </div>

        {/* Fixed-Height Middle Body */}
        <div className="flex-1 flex flex-col justify-center py-4">

        {/* TAB 1: REVENUE — Editorial Headline Figure + Animated Bars */}
        {activeTab === 'revenue' && (
          <div key="rev" className="animate-stage-fade space-y-6">
            <div className="flex items-baseline gap-3">
              <span className="kpi-number text-[36px] sm:text-[42px] font-semibold text-[#F7F8F8] leading-none">
                Rp 12,2 M
              </span>
              <span className="text-[13px] text-[#34D399] font-medium">
                +14.2% vs prior 6M
              </span>
            </div>

            <div className="space-y-3.5">
              {REVENUE_ROWS.map((row, idx) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[108px_1fr_72px] items-center gap-4"
                >
                  <span className="text-[13px] text-[#8A8F98] truncate">
                    {row.label}
                  </span>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F7F8F8] transition-[width] duration-500 ease-out"
                      style={{
                        width: barsReady ? `${row.pct}%` : '0%',
                        transitionDelay: `${idx * 45}ms`,
                      }}
                    />
                  </div>
                  <span className="text-[13px] font-medium text-[#F7F8F8] text-right tabular-nums">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: GOVERNANCE — Typographic Metric Contrast */}
        {activeTab === 'governance' && (
          <div key="gov" className="animate-stage-fade space-y-6">
            <div className="grid grid-cols-2 gap-8 items-start">
              <div className="space-y-1.5">
                <div className="text-[12px] text-[#5F646D]">
                  Unchecked AI Guess
                </div>
                <div className="kpi-number text-[34px] font-semibold text-[#5F646D] line-through decoration-[#E5484D]/80 leading-none">
                  0.0%
                </div>
                <p className="text-[13px] text-[#5F646D] leading-relaxed pt-1">
                  Global <span className="font-mono">completed</span> filter
                  silently wipes out refunded orders.
                </p>
              </div>

              <div className="border-l border-white/[0.08] pl-7 space-y-1.5">
                <div className="text-[12px] text-[#34D399] font-medium">
                  Aegistic Semantic Contract
                </div>
                <div className="kpi-number text-[34px] font-semibold text-[#F7F8F8] leading-none">
                  22.2%
                </div>
                <p className="text-[13px] text-[#8A8F98] leading-relaxed pt-1">
                  Scoped <span className="font-mono text-[#F7F8F8]">CASE WHEN</span>{' '}
                  computes both KPIs accurately in one pass.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FIREWALL — Open-Canvas AST Interception Flow */}
        {activeTab === 'firewall' && (
          <div key="fw" className="animate-stage-fade space-y-5">
            <svg
              viewBox="0 0 520 120"
              className="w-full h-auto"
              fill="none"
              aria-label="SQL AST Firewall Interception"
            >
              {/* Incoming query line */}
              <line
                x1="12"
                y1="56"
                x2="235"
                y2="56"
                stroke="rgba(229,72,77,0.55)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              {/* Blocked database path */}
              <line
                x1="285"
                y1="56"
                x2="460"
                y2="56"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1.5"
              />

              {/* Incoming statement label */}
              <text
                x="12"
                y="34"
                fill="#E5484D"
                fontSize="13.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                DROP TABLE
              </text>
              <text
                x="104"
                y="34"
                fill="#8A8F98"
                fontSize="13.5"
                fontFamily="JetBrains Mono, monospace"
              >
                gold.fact_orders
              </text>

              {/* AST Firewall Shield Node */}
              <circle
                cx="260"
                cy="56"
                r="22"
                stroke="#E5484D"
                strokeWidth="1.5"
                strokeOpacity="0.6"
              />
              <circle cx="260" cy="56" r="5" fill="#E5484D" />
              <text
                x="260"
                y="98"
                textAnchor="middle"
                fill="#E5484D"
                fontSize="11.5"
                fontFamily="Inter, sans-serif"
                fontWeight="600"
              >
                sqlglot AST · Blocked
              </text>

              {/* Protected Warehouse Node */}
              <circle
                cx="472"
                cy="56"
                r="6"
                fill="#34D399"
                fillOpacity="0.85"
              />
              <text
                x="472"
                y="98"
                textAnchor="middle"
                fill="#8A8F98"
                fontSize="11.5"
                fontFamily="Inter, sans-serif"
              >
                Gold DWH
              </text>
              <text
                x="472"
                y="34"
                textAnchor="middle"
                fill="#34D399"
                fontSize="11.5"
                fontFamily="Inter, sans-serif"
                fontWeight="500"
              >
                Untouched
              </text>
            </svg>

            <p className="text-[13.5px] text-[#8A8F98] leading-relaxed">
              Non-SELECT DDL statements are intercepted in the AST layer before
              any database connection opens.
            </p>
          </div>
        )}
        </div>

        {/* Quiet Footer Metadata Line */}
        <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between text-[12px] text-[#5F646D] tabular-nums shrink-0">
          <span>
            {activeTab === 'revenue' &&
              'Completed orders only · Excludes shipping & refunds'}
            {activeTab === 'governance' && '20/20 definition traps passed'}
            {activeTab === 'firewall' &&
              'Gate 3 · Read-only enforced · 0 rows touched'}
          </span>
          <span>
            {activeTab === 'revenue' && '11.9 ms'}
            {activeTab === 'governance' && '16.4 ms'}
            {activeTab === 'firewall' && '0.4 ms'}
          </span>
        </div>
      </div>
    </div>
  );
};
