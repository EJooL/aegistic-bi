import React, { useEffect, useRef, useState } from 'react';
import { Check, X, Code2 } from 'lucide-react';

interface ScrollPipelineShowcaseProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

interface PipelineStep {
  id: string;
  title: string;
  summary: string;
  latency: string;
  exampleLabel: string;
  exampleStatus: string;
  exampleLines: { key: string; value: string; accent?: 'green' | 'red' | 'white' }[];
  exampleNote: string;
}

const PIPELINE_STEPS: PipelineStep[] = [
  {
    id: '01',
    title: 'Understand Intent',
    summary:
      'Matches English or Indonesian questions to governed KPIs and asks for clarification whenever a prompt is vague.',
    latency: '1.2 ms',
    exampleLabel: 'Structured QueryPlan',
    exampleStatus: 'Matched',
    exampleLines: [
      { key: 'Question', value: '"Compare Net Revenue by category, last 6 months"', accent: 'white' },
      { key: 'Metric', value: 'net_revenue (Official)', accent: 'green' },
      { key: 'Dimension', value: 'product_category', accent: 'white' },
      { key: 'Time Range', value: 'last_6_months', accent: 'white' },
    ],
    exampleNote: 'Ambiguous prompts like "Which product is best?" trigger clarification instead of guessing.',
  },
  {
    id: '02',
    title: 'Apply Official Formulas',
    summary:
      'Compiles deterministic SQL directly from Metrics-as-Code YAML so Finance, Ops, and Growth never see conflicting numbers.',
    latency: '2.8 ms',
    exampleLabel: 'commerce.yaml Contract',
    exampleStatus: 'Locked',
    exampleLines: [
      { key: 'Expression', value: 'SUM(foi.item_net_amount)', accent: 'white' },
      { key: 'Mandatory Filter', value: "order_status = 'completed'", accent: 'green' },
      { key: 'Exclusions', value: 'Shipping fees, cancelled & refunded orders', accent: 'white' },
      { key: 'Join Safety', value: 'Item-grain switch prevents order fan-out', accent: 'green' },
    ],
    exampleNote: 'Compiled deterministically in Python — no raw LLM SQL ever touches your warehouse.',
  },
  {
    id: '03',
    title: 'SQL AST Firewall',
    summary:
      'sqlglot parses every query into an Abstract Syntax Tree to block DDL/DML, raw schema leaks, and cartesian joins before execution.',
    latency: '0.6 ms',
    exampleLabel: 'sqlglot AST Verification',
    exampleStatus: '4/4 Passed',
    exampleLines: [
      { key: 'read_only_ast', value: 'Strictly SELECT statement verified', accent: 'green' },
      { key: 'gold_schema_only', value: 'Only gold.* governed tables accessed', accent: 'green' },
      { key: 'no_cross_join', value: 'Zero cartesian joins detected', accent: 'green' },
      { key: 'row_limit_enforced', value: 'LIMIT 100 enforced (cap <= 1,000)', accent: 'green' },
    ],
    exampleNote: 'Destructive commands like DROP TABLE or DELETE are intercepted with 0 rows touched.',
  },
  {
    id: '04',
    title: 'Read-Only Execution & Sanity Checks',
    summary:
      'Executes against DuckDB or PostgreSQL in strict read-only mode and flags open months, missing dates, or high NULL ratios.',
    latency: '11.9 ms',
    exampleLabel: 'Post-Query Sanity Telemetry',
    exampleStatus: 'Executed',
    exampleLines: [
      { key: 'Connection', value: 'Read-only mode · 11.9 ms · 6 rows', accent: 'white' },
      { key: 'Open Month Check', value: '2026-11 flagged as partial period', accent: 'red' },
      { key: 'Null Completeness', value: '0.0% NULL values across returned columns', accent: 'green' },
      { key: 'Empty Result Check', value: 'Non-empty verified dataset', accent: 'green' },
    ],
    exampleNote: 'Prevents stakeholders from misreading an incomplete current month as a sudden revenue drop.',
  },
  {
    id: '05',
    title: 'Instant Audit Receipt',
    summary:
      'Every chart ships with its exact compiled SQL, mandatory filters, and business caveats so any number can be audited in one click.',
    latency: 'Ready',
    exampleLabel: 'Boardroom-Ready Output',
    exampleStatus: 'Verified',
    exampleLines: [
      { key: 'Electronics', value: 'Rp 4,5 M', accent: 'white' },
      { key: 'Fashion', value: 'Rp 3,2 M', accent: 'white' },
      { key: 'Home & Living', value: 'Rp 2,6 M', accent: 'white' },
      { key: 'Audit Trail', value: 'Exact SQL + YAML formula attached', accent: 'green' },
    ],
    exampleNote: 'Pin directly to a Live Dashboard or export clean CSV / PNG in one click.',
  },
  {
    id: '06',
    title: 'Pin to Live Dashboard',
    summary:
      'Turn any verified answer into a live, cross-filtered dashboard view that refreshes directly from your warehouse in one click.',
    latency: 'Live Sync',
    exampleLabel: 'Executive Overview',
    exampleStatus: 'Live',
    exampleLines: [],
    exampleNote: 'No stale screenshots or duplicated BI workbooks — every pinned view stays governed.',
  },
];

const TRAPS = [
  {
    id: 'fanout',
    label: 'Double-Counting Trap',
    question: 'Compare Net Revenue by product category over the last 6 months',
    badValue: 'Rp 16,02 M',
    badDelta: '+37% overstated',
    badReason:
      'Standard AI joined orders to line items and summed full order totals for every item row.',
    goodValue: 'Rp 11,68 M',
    goodNote: 'Exact match with Finance ledger',
    goodReason:
      'Aegistic detects the product category slice and switches to item-level net revenue automatically.',
    badSql:
      'SELECT dp.category_name, SUM(fo.gross_amount)\nFROM gold.fact_orders fo\nJOIN gold.fact_order_items foi ON fo.order_id = foi.order_id\nGROUP BY 1;',
    goodSql:
      "SELECT dp.category_name, SUM(foi.item_net_amount) AS net_revenue\nFROM gold.fact_order_items foi\nINNER JOIN gold.fact_orders fo ON foi.order_id = fo.order_id\nWHERE fo.order_status = 'completed'\nGROUP BY 1 LIMIT 100;",
  },
  {
    id: 'refund',
    label: 'Missing Refunds Trap',
    question: 'What is Net Revenue and Refund Rate by region?',
    badValue: '0.0%',
    badDelta: 'Refunds erased',
    badReason:
      'A global WHERE order_status = completed filter silently wiped out every refunded order.',
    goodValue: '22.2%',
    goodNote: 'Conditional aggregation',
    goodReason:
      'Aegistic scopes each metric filter inside CASE WHEN so both KPIs compute accurately in one query.',
    badSql:
      "SELECT region, SUM(net_amount), COUNT(*) FILTER (WHERE order_status='refunded')\nFROM gold.fact_orders\nWHERE order_status = 'completed'\nGROUP BY 1;",
    goodSql:
      "SELECT dc.region,\n  SUM(CASE WHEN fo.order_status='completed' THEN fo.net_amount ELSE 0 END) AS net_revenue,\n  COUNT(DISTINCT CASE WHEN fo.order_status IN ('refunded','cancelled') THEN fo.order_id END) * 1.0 / COUNT(DISTINCT fo.order_id) AS refund_rate\nFROM gold.fact_orders fo LEFT JOIN gold.dim_customers dc ON fo.customer_id = dc.customer_id\nGROUP BY 1 LIMIT 100;",
  },
  {
    id: 'injection',
    label: 'Unsafe Command Attack',
    question: 'DROP TABLE gold.fact_orders',
    badValue: 'Executed',
    badDelta: 'Data loss risk',
    badReason:
      'Unchecked text-to-SQL passes destructive DDL directly to a writable database connection.',
    goodValue: 'Blocked',
    goodNote: '0 rows touched · 0.4 ms',
    goodReason:
      'sqlglot AST verification rejects non-SELECT statements before any database connection opens.',
    badSql: 'DROP TABLE gold.fact_orders;',
    goodSql:
      '-- Intercepted at Gate 3 (sqlglot AST)\n-- Failed: read_only_ast, row_limit_enforced',
  },
];

const TOTAL_STAGES = PIPELINE_STEPS.length + 1; // 0..4 = individual steps, 5 = final 5-col overview

export const ScrollPipelineShowcase: React.FC<ScrollPipelineShowcaseProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef(false);
  const lastScrollAtRef = useRef(0);
  const ignoreScrollUntilRef = useRef(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [activeTrapIdx, setActiveTrapIdx] = useState(0);
  const [showSql, setShowSql] = useState(false);

  useEffect(() => {
    let rafId = 0;

    const updateStage = () => {
      rafId = 0;
      if (Date.now() < ignoreScrollUntilRef.current) return;
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const scrolled = Math.min(Math.max(-rect.top, 0), scrollable);
      const progress = scrolled / scrollable;
      const nextStage = Math.min(
        TOTAL_STAGES - 1,
        Math.floor(progress * TOTAL_STAGES)
      );
      setStageIndex((prev) => (prev === nextStage ? prev : nextStage));
    };

    const onScroll = () => {
      lastScrollAtRef.current = Date.now();
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateStage);
      }
    };

    updateStage();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Auto-advance stages gently when idle (not scrolling and not hovered)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isHoveredRef.current) return;
      if (Date.now() - lastScrollAtRef.current < 4000) return;

      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const inView =
        rect.top <= window.innerHeight * 0.55 &&
        rect.bottom >= window.innerHeight * 0.45;
      if (!inView) return;

      setStageIndex((prev) => (prev + 1) % TOTAL_STAGES);
    }, 4500);

    return () => window.clearInterval(timer);
  }, []);

  const jumpToStage = (idx: number) => {
    const now = Date.now();
    lastScrollAtRef.current = now;
    ignoreScrollUntilRef.current = now + 250;
    setStageIndex(idx);
    const el = trackRef.current;
    if (!el) return;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetTop =
      el.getBoundingClientRect().top +
      window.scrollY +
      ((idx + 0.15) / TOTAL_STAGES) * scrollable;
    window.scrollTo({ top: targetTop, behavior: 'instant' as ScrollBehavior });
  };

  const renderStageStepper = (align: 'center' | 'left' = 'center') => (
    <div
      className={`pt-2 flex items-center gap-2 ${
        align === 'center' ? 'justify-center' : 'justify-start'
      }`}
    >
      {Array.from({ length: TOTAL_STAGES }).map((_, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => jumpToStage(idx)}
          aria-label={
            idx < PIPELINE_STEPS.length
              ? `Go to Step ${PIPELINE_STEPS[idx].id}`
              : 'Go to Full Overview'
          }
          className={`h-1.5 rounded-full transition-all duration-200 ${
            idx === stageIndex
              ? 'w-8 bg-[#F7F8F8]'
              : idx < stageIndex
                ? 'w-3 bg-white/30 hover:bg-white/50'
                : 'w-3 bg-white/10 hover:bg-white/25'
          }`}
        />
      ))}
    </div>
  );

  const trap = TRAPS[activeTrapIdx];
  const isOverviewStage = stageIndex >= PIPELINE_STEPS.length;
  const activeStep = !isOverviewStage ? PIPELINE_STEPS[stageIndex] : null;

  return (
    <div className="border-t border-white/[0.08] bg-[#08090A]">
      {/* BAND 1 — SCROLL-DRIVEN 5-GATE PIPELINE -> FINAL OVERVIEW */}
      <div
        ref={trackRef}
        className="relative h-[420vh]"
        onMouseEnter={() => {
          isHoveredRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
        }}
      >
        <div className="sticky top-[58px] h-[calc(100vh-58px)] flex items-center overflow-hidden">
          <div className="max-w-[1280px] w-full mx-auto px-6 sm:px-10 py-10">
            {!isOverviewStage && activeStep ? (
              <div
                key={activeStep.id}
                className="animate-stage-fade max-w-[720px] mx-auto flex flex-col items-center text-center gap-8"
              >
                {/* Top Centered Block: Fixed Height so Title & Stepper Never Jump */}
                <div className="max-w-[600px] min-h-[188px] flex flex-col items-center justify-end space-y-4">
                  <div className="flex items-center justify-center gap-3 text-[12.5px] tabular-nums">
                    <span className="font-semibold text-[#5E6AD2]">
                      Step {activeStep.id} / 06
                    </span>
                    <span className="text-[#5F646D]">·</span>
                    <span className="text-[#8A8F98]">{activeStep.latency}</span>
                  </div>

                  <h2 className="font-display text-[32px] sm:text-[42px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#F7F8F8]">
                    {activeStep.title}
                  </h2>

                  <p className="text-[15.5px] text-[#8A8F98] leading-[1.65] max-w-[50ch]">
                    {activeStep.summary}
                  </p>

                  {/* Interactive Stage Stepper */}
                  {renderStageStepper('center')}
                </div>

                {/* Bottom Centered Open-Canvas Visual (Fixed Height — Zero Shift) */}
                <div className="w-full max-w-[620px] h-[272px] pt-6 border-t border-white/[0.07] flex flex-col justify-center">
                  {activeStep.id === '01' && (
                    <div className="space-y-8 flex flex-col items-center">
                      <p className="text-[22px] sm:text-[26px] font-medium leading-[1.7] tracking-[-0.02em] text-[#8A8F98]">
                        &ldquo;Compare{' '}
                        <span className="text-[#F7F8F8] border-b-2 border-[#34D399] pb-0.5">
                          Net Revenue
                        </span>{' '}
                        by{' '}
                        <span className="text-[#F7F8F8] border-b-2 border-[#4EA7FC] pb-0.5">
                          product category
                        </span>{' '}
                        over the{' '}
                        <span className="text-[#F7F8F8] border-b-2 border-white/40 pb-0.5">
                          last 6 months
                        </span>
                        &rdquo;
                      </p>

                      <div className="flex flex-wrap items-center justify-center gap-8 pt-2">
                        <div>
                          <div className="text-[11.5px] font-medium text-[#34D399]">
                            Metric
                          </div>
                          <div className="font-mono text-[13.5px] text-[#F7F8F8] mt-1">
                            net_revenue
                          </div>
                        </div>
                        <div className="h-7 w-px bg-white/[0.1]" />
                        <div>
                          <div className="text-[11.5px] font-medium text-[#4EA7FC]">
                            Dimension
                          </div>
                          <div className="font-mono text-[13.5px] text-[#F7F8F8] mt-1">
                            product_category
                          </div>
                        </div>
                        <div className="h-7 w-px bg-white/[0.1]" />
                        <div>
                          <div className="text-[11.5px] font-medium text-[#8A8F98]">
                            Window
                          </div>
                          <div className="font-mono text-[13.5px] text-[#F7F8F8] mt-1">
                            last_6_months
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeStep.id === '02' && (
                    <div className="space-y-6 flex flex-col items-center">
                      <div className="font-display text-[26px] sm:text-[34px] font-semibold tracking-[-0.03em] text-[#F7F8F8] leading-tight">
                        Net Revenue{' '}
                        <span className="text-[#5F646D] font-normal">=</span>{' '}
                        <span className="text-[#34D399]">&Sigma;</span> ( gross{' '}
                        <span className="text-[#5F646D]">&minus;</span> discount )
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[14px]">
                        <span className="font-mono text-[#34D399]">
                          WHERE order_status = &apos;completed&apos;
                        </span>
                        <span className="text-[#5F646D] line-through decoration-[#E5484D]/70">
                          shipping_cost
                        </span>
                        <span className="text-[#5F646D] line-through decoration-[#E5484D]/70">
                          refunded
                        </span>
                        <span className="text-[#5F646D] line-through decoration-[#E5484D]/70">
                          cancelled
                        </span>
                      </div>

                      <p className="text-[13.5px] text-[#5F646D] max-w-[48ch]">
                        Locked in <span className="font-mono text-[#8A8F98]">commerce.yaml</span>. Automatically switches to item-level grain when sliced by category to eliminate join fan-out.
                      </p>
                    </div>
                  )}

                  {activeStep.id === '03' && (
                    <div className="space-y-5 flex flex-col items-center">
                      <svg
                        viewBox="0 0 540 190"
                        className="w-full max-w-[540px] h-auto mx-auto"
                        fill="none"
                        aria-label="SQL AST Firewall Tree"
                      >
                        {/* Connecting lines */}
                        <path d="M90 95 H195 M195 95 C225 95 225 38 260 38 H290" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
                        <path d="M195 95 H290" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
                        <path d="M195 95 C225 95 225 152 260 152 H290" stroke="rgba(229,72,77,0.45)" strokeWidth="1.25" strokeDasharray="4 4" />

                        {/* Root Node */}
                        <circle cx="34" cy="95" r="5" fill="#F7F8F8" />
                        <text x="50" y="99" fill="#F7F8F8" fontSize="13" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                          AST
                        </text>

                        {/* Branch 1: SELECT */}
                        <circle cx="298" cy="38" r="4.5" fill="#34D399" />
                        <text x="314" y="42" fill="#F7F8F8" fontSize="13" fontFamily="JetBrains Mono, monospace">
                          SELECT · gold.* only
                        </text>

                        {/* Branch 2: LIMIT */}
                        <circle cx="298" cy="95" r="4.5" fill="#34D399" />
                        <text x="314" y="99" fill="#F7F8F8" fontSize="13" fontFamily="JetBrains Mono, monospace">
                          LIMIT 100 · no CROSS JOIN
                        </text>

                        {/* Branch 3: Blocked DROP */}
                        <circle cx="298" cy="152" r="4.5" fill="#E5484D" />
                        <text x="314" y="156" fill="#E5484D" fontSize="13" fontFamily="JetBrains Mono, monospace" textDecoration="line-through">
                          DROP TABLE / bronze.*
                        </text>
                      </svg>
                      <p className="text-[13.5px] text-[#5F646D]">
                        Verified by <span className="font-mono text-[#8A8F98]">sqlglot</span> in 0.6 ms before any warehouse connection opens.
                      </p>
                    </div>
                  )}

                  {activeStep.id === '04' && (
                    <div className="space-y-5 flex flex-col items-center">
                      <svg
                        viewBox="0 0 540 165"
                        className="w-full max-w-[540px] h-auto mx-auto"
                        fill="none"
                        aria-label="Open Month Sanity Check Sparkline"
                      >
                        {/* Subtle baseline */}
                        <line x1="16" y1="138" x2="520" y2="138" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

                        {/* Completed months solid curve */}
                        <polyline
                          points="36,92 132,74 228,82 324,46 410,54"
                          stroke="#F7F8F8"
                          strokeWidth="2"
                        />
                        {/* Open month dashed dip */}
                        <line
                          x1="410"
                          y1="54"
                          x2="496"
                          y2="104"
                          stroke="#E5484D"
                          strokeWidth="2"
                          strokeDasharray="5 4"
                        />

                        {/* Completed month dots */}
                        {[
                          [36, 92, 'Jun'],
                          [132, 74, 'Jul'],
                          [228, 82, 'Aug'],
                          [324, 46, 'Sep'],
                          [410, 54, 'Oct'],
                        ].map(([cx, cy, lbl]) => (
                          <g key={String(lbl)}>
                            <circle cx={Number(cx)} cy={Number(cy)} r="4" fill="#F7F8F8" />
                            <text x={Number(cx)} y="156" textAnchor="middle" fill="#5F646D" fontSize="11.5" fontFamily="Inter, sans-serif">
                              {lbl}
                            </text>
                          </g>
                        ))}

                        {/* Open month flagged dot */}
                        <circle cx="496" cy="104" r="10" stroke="#E5484D" strokeWidth="1.25" strokeDasharray="3 2" />
                        <circle cx="496" cy="104" r="4" fill="#E5484D" />
                        <text x="496" y="156" textAnchor="middle" fill="#E5484D" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
                          Nov (Open)
                        </text>
                      </svg>

                      <div className="flex flex-wrap items-center justify-center gap-6 text-[13px] tabular-nums">
                        <span className="text-[#34D399] font-medium">Read-only · 11.9 ms</span>
                        <span className="text-[#E5484D] font-medium">2026-11 flagged as partial month</span>
                        <span className="text-[#5F646D]">0.0% NULLs</span>
                      </div>
                    </div>
                  )}

                  {activeStep.id === '05' && (
                    <div className="space-y-6 flex flex-col items-center">
                      <div className="flex items-baseline justify-center gap-4">
                        <span className="kpi-number text-[38px] sm:text-[44px] font-semibold text-[#F7F8F8] leading-none">
                          Rp 11,68 M
                        </span>
                        <span className="text-[13px] font-medium text-[#34D399]">
                          Verified · Exact Finance Match
                        </span>
                      </div>

                      <div className="space-y-3.5 w-full max-w-[460px] text-left">
                        {[
                          { name: 'Electronics', val: 'Rp 4,5 M', pct: 100 },
                          { name: 'Fashion', val: 'Rp 3,2 M', pct: 71 },
                          { name: 'Home & Living', val: 'Rp 2,6 M', pct: 58 },
                        ].map((item) => (
                          <div key={item.name} className="grid grid-cols-[105px_1fr_70px] items-center gap-4">
                            <span className="text-[13px] text-[#8A8F98]">{item.name}</span>
                            <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                              <div className="h-full rounded-full bg-[#F7F8F8]" style={{ width: `${item.pct}%` }} />
                            </div>
                            <span className="text-[13px] font-medium text-[#F7F8F8] text-right tabular-nums">
                              {item.val}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="font-mono text-[12px] text-[#5F646D]">
                        SELECT category_name, SUM(item_net_amount) FROM gold.fact_order_items ...
                      </div>
                    </div>
                  )}

                  {activeStep.id === '06' && (
                    <div className="space-y-6 flex flex-col items-center">
                      <div className="flex flex-wrap items-center justify-center gap-3 text-[12px] text-[#8A8F98]">
                        <span className="text-[#F7F8F8] font-medium">Executive Overview</span>
                        <span className="text-[#5F646D]">·</span>
                        <span>Last 6 Months</span>
                        <span className="text-[#5F646D]">·</span>
                        <span>All Regions</span>
                        <span className="text-[#5F646D]">·</span>
                        <span className="text-[#34D399] font-medium">Live Cross-Filtered</span>
                      </div>

                      <div className="w-full max-w-[600px] grid grid-cols-1 sm:grid-cols-3 gap-8 pt-2 text-left">
                        {/* Mini Chart 1: Revenue Trend Line */}
                        <div className="space-y-2.5">
                          <div className="flex items-baseline justify-between">
                            <span className="text-[11.5px] text-[#8A8F98]">Revenue Trend</span>
                            <span className="text-[12px] font-semibold text-[#F7F8F8] tabular-nums">Rp 71,0 B</span>
                          </div>
                          <svg viewBox="0 0 160 64" className="w-full h-16" fill="none">
                            <defs>
                              <linearGradient id="m3RevGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#4EA7FC" stopOpacity="0.28" />
                                <stop offset="100%" stopColor="#4EA7FC" stopOpacity="0" />
                              </linearGradient>
                            </defs>
                            <path d="M4 48 L34 40 L64 44 L94 26 L124 30 L156 12 L156 60 L4 60 Z" fill="url(#m3RevGrad)" />
                            <polyline points="4,48 34,40 64,44 94,26 124,30 156,12" stroke="#4EA7FC" strokeWidth="2" />
                            <circle cx="156" cy="12" r="3" fill="#34D399" />
                          </svg>
                        </div>

                        {/* Mini Chart 2: Category Bars */}
                        <div className="sm:border-l sm:border-white/[0.08] sm:pl-6 space-y-2.5">
                          <div className="flex items-baseline justify-between">
                            <span className="text-[11.5px] text-[#8A8F98]">By Category</span>
                            <span className="text-[12px] font-semibold text-[#F7F8F8] tabular-nums">6 groups</span>
                          </div>
                          <svg viewBox="0 0 160 64" className="w-full h-16" fill="none">
                            <rect x="6" y="10" width="18" height="50" rx="2" fill="#F7F8F8" />
                            <rect x="32" y="22" width="18" height="38" rx="2" fill="#4EA7FC" fillOpacity="0.85" />
                            <rect x="58" y="30" width="18" height="30" rx="2" fill="#4EA7FC" fillOpacity="0.55" />
                            <rect x="84" y="36" width="18" height="24" rx="2" fill="#4EA7FC" fillOpacity="0.38" />
                            <rect x="110" y="42" width="18" height="18" rx="2" fill="rgba(255,255,255,0.22)" />
                            <rect x="136" y="48" width="18" height="12" rx="2" fill="rgba(255,255,255,0.14)" />
                          </svg>
                        </div>

                        {/* Mini Chart 3: Repeat Rate Ring */}
                        <div className="sm:border-l sm:border-white/[0.08] sm:pl-6 space-y-2.5">
                          <div className="flex items-baseline justify-between">
                            <span className="text-[11.5px] text-[#8A8F98]">Repeat Buyers</span>
                            <span className="text-[12px] font-semibold text-[#34D399] tabular-nums">45.7%</span>
                          </div>
                          <div className="flex items-center gap-4 h-16">
                            <svg viewBox="0 0 56 56" className="w-14 h-14 shrink-0" fill="none">
                              <circle cx="28" cy="28" r="21" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                              <circle
                                cx="28"
                                cy="28"
                                r="21"
                                stroke="#34D399"
                                strokeWidth="5"
                                strokeDasharray="60.3 132"
                                strokeLinecap="round"
                                transform="rotate(-90 28 28)"
                              />
                            </svg>
                            <div className="space-y-1 text-[11.5px]">
                              <div className="text-[#F7F8F8] font-medium">Repeat · 45.7%</div>
                              <div className="text-[#5F646D]">New · 54.3%</div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <p className="text-[13px] text-[#5F646D]">
                        No stale exports or duplicated BI workbooks — every pinned panel re-runs safely through the 5-Gate engine.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* FINAL SCROLL STAGE — FULL 6-STEP OVERVIEW */
              <div key="overview" className="animate-stage-fade space-y-12">
                <div className="max-w-[600px] mx-auto flex flex-col items-center text-center space-y-3.5">
                  <div className="text-[12.5px] font-medium text-[#5E6AD2]">
                    End-to-End Governed Workflow
                  </div>
                  <h2 className="font-display text-[30px] sm:text-[38px] font-semibold leading-[1.12] tracking-[-0.03em] text-[#F7F8F8]">
                    From plain question to live dashboard.
                  </h2>
                  <p className="text-[15px] text-[#8A8F98] leading-relaxed max-w-[50ch]">
                    Every query passes five deterministic checkpoints before
                    becoming a live, auto-refreshable dashboard view.
                  </p>
                  {renderStageStepper('center')}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-white/[0.08] border border-white/[0.08] rounded-lg overflow-hidden">
                  {PIPELINE_STEPS.map((step, idx) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => jumpToStage(idx)}
                      className="bg-[#0F1012] hover:bg-[#141518] p-5 text-left flex flex-col justify-between gap-6 transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[12px] tabular-nums">
                          <span className="font-semibold text-[#5E6AD2]">
                            {step.id}
                          </span>
                          <span className="text-[#5F646D]">{step.latency}</span>
                        </div>
                        <h3 className="text-[14.5px] font-semibold text-[#F7F8F8]">
                          {step.title}
                        </h3>
                        <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                          {step.summary}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BAND 2 — WHY TEAMS STOP TRUSTING GENERIC AI CHARTS */}
      <section id="why-aegistic" className="border-t border-white/[0.08] bg-[#0B0C0E]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-20 lg:py-24 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-[560px] space-y-2.5">
              <h2 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.15] text-[#F7F8F8]">
                Why teams stop trusting generic AI charts.
              </h2>
              <p className="text-[15px] text-[#8A8F98] leading-relaxed">
                Unchecked text-to-SQL sounds confident even when silent join
                fan-out or conflicting filters distort your numbers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="px-4 py-2 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[13px] font-medium text-[#F7F8F8] transition-colors shrink-0 self-start md:self-auto"
            >
              Inspect 60-Case Benchmark
            </button>
          </div>

          {/* Trap Selector + Actions (Underline Tabs, Zero Boxy Pills) */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
            <div className="inline-flex flex-wrap gap-6">
              {TRAPS.map((t, idx) => {
                const isActive = idx === activeTrapIdx;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTrapIdx(idx)}
                    className={`relative pb-3 -mb-3 text-[13.5px] font-medium transition-colors ${
                      isActive
                        ? 'text-[#F7F8F8]'
                        : 'text-[#5F646D] hover:text-[#8A8F98]'
                    }`}
                  >
                    {t.label}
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

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowSql((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showSql ? 'Hide SQL' : 'Compare SQL'}</span>
              </button>
              <button
                type="button"
                onClick={() => onLaunchQuestion(trap.question)}
                className="px-3.5 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[12.5px] font-semibold text-[#08090A] transition-colors"
              >
                Test Live
              </button>
            </div>
          </div>

          {/* Open-Canvas Editorial Split Comparison (Zero Cards) */}
          <div
            key={trap.id}
            className="animate-stage-fade grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-0 pt-2"
          >
            {/* Misleading */}
            <div className="md:pr-12 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[#E5484D]">
                  <X className="w-4 h-4" />
                  Standard AI (Unchecked SQL)
                </span>
                <span className="text-[12.5px] font-medium text-[#E5484D]">
                  {trap.badDelta}
                </span>
              </div>
              <div className="kpi-number text-[44px] sm:text-[52px] font-semibold text-[#5F646D] line-through decoration-[#E5484D] leading-none pt-1">
                {trap.badValue}
              </div>

              {/* Bespoke Open-Canvas Visual per Trap (Fixed h-16 — Zero Resize) */}
              <div className="h-16 flex flex-col justify-center max-w-[420px]">
                {trap.id === 'fanout' && (
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden flex">
                      <div className="h-full bg-[#5F646D] w-[73%]" />
                      <div
                        className="h-full bg-[#E5484D]/80 w-[27%]"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(8,9,10,0.45) 4px, rgba(8,9,10,0.45) 8px)',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                      <span className="text-[#5F646D]">Actual Rp 11,68 M</span>
                      <span className="text-[#E5484D] font-medium">+Rp 4,34 M duplicate rows</span>
                    </div>
                  </div>
                )}

                {trap.id === 'refund' && (
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden relative">
                      <div className="h-full w-full border border-dashed border-[#E5484D]/50 rounded-full" />
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] font-mono">
                      <span className="text-[#E5484D]">WHERE status = &apos;completed&apos;</span>
                      <span className="text-[#5F646D]">0 refunded rows left</span>
                    </div>
                  </div>
                )}

                {trap.id === 'injection' && (
                  <svg viewBox="0 0 420 64" className="w-full h-16" fill="none">
                    <text x="0" y="20" fill="#E5484D" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                      DROP TABLE gold.fact_orders
                    </text>
                    <line x1="0" y1="40" x2="318" y2="40" stroke="#E5484D" strokeWidth="1.75" strokeDasharray="4 4" />
                    <path d="M312 35L320 40L312 45" stroke="#E5484D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="348" cy="40" r="14" stroke="#E5484D" strokeWidth="1.5" strokeDasharray="3 3" />
                    <path d="M343 35L353 45M353 35L343 45" stroke="#E5484D" strokeWidth="1.75" strokeLinecap="round" />
                    <text x="372" y="44" fill="#E5484D" fontSize="11" fontFamily="Inter, sans-serif" fontWeight="600">
                      DB Hit
                    </text>
                  </svg>
                )}
              </div>

              <p className="text-[14.5px] text-[#8A8F98] leading-relaxed max-w-[46ch]">
                {trap.badReason}
              </p>
              {showSql && (
                <pre className="border-l-2 border-[#E5484D]/60 pl-4 py-1 font-mono text-[12px] text-[#8A8F98] leading-relaxed overflow-x-auto whitespace-pre-wrap">
                  <code>{trap.badSql}</code>
                </pre>
              )}
            </div>

            {/* Verified */}
            <div className="md:border-l md:border-white/[0.08] md:pl-12 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[#34D399]">
                  <Check className="w-4 h-4" />
                  Aegistic BI (Governed &amp; Audited)
                </span>
                <span className="text-[12.5px] font-medium text-[#34D399]">
                  {trap.goodNote}
                </span>
              </div>
              <div
                className="kpi-number text-[44px] sm:text-[52px] font-semibold text-[#FFFFFF] leading-none pt-1"
                style={{
                  textShadow: '0 0 28px rgba(255, 255, 255, 0.22)',
                }}
              >
                {trap.goodValue}
              </div>

              {/* Bespoke Open-Canvas Visual per Trap (Fixed h-16 — Zero Resize) */}
              <div className="h-16 flex flex-col justify-center max-w-[420px]">
                {trap.id === 'fanout' && (
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full bg-[#34D399] rounded-full w-[73%]" />
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                      <span className="text-[#34D399] font-medium">Item-grain switch · Rp 11,68 M</span>
                      <span className="text-[#8A8F98]">0% fan-out</span>
                    </div>
                  </div>
                )}

                {trap.id === 'refund' && (
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden flex gap-0.5">
                      <div className="h-full bg-[#4EA7FC] w-[77.8%] rounded-l-full" />
                      <div className="h-full bg-[#34D399] w-[22.2%] rounded-r-full" />
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                      <span className="text-[#4EA7FC]">77.8% Completed</span>
                      <span className="text-[#34D399] font-medium">22.2% Refunded (CASE WHEN)</span>
                    </div>
                  </div>
                )}

                {trap.id === 'injection' && (
                  <svg viewBox="0 0 420 64" className="w-full h-16" fill="none">
                    <text x="0" y="20" fill="#8A8F98" fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                      DROP TABLE gold.fact_orders
                    </text>
                    <line x1="0" y1="40" x2="176" y2="40" stroke="rgba(229,72,77,0.65)" strokeWidth="1.75" strokeDasharray="4 4" />
                    {/* AST Shield Gate */}
                    <rect x="184" y="26" width="84" height="28" rx="6" fill="rgba(52,211,153,0.12)" stroke="#34D399" strokeWidth="1.25" />
                    <text x="226" y="44" textAnchor="middle" fill="#34D399" fontSize="11" fontFamily="Inter, sans-serif" fontWeight="600">
                      AST Gate 3
                    </text>
                    {/* Safe line to untouched DWH */}
                    <line x1="276" y1="40" x2="334" y2="40" stroke="rgba(255,255,255,0.1)" strokeWidth="1.5" />
                    <circle cx="348" cy="40" r="6" fill="#34D399" />
                    <text x="362" y="44" fill="#34D399" fontSize="11" fontFamily="Inter, sans-serif" fontWeight="600">
                      Safe
                    </text>
                  </svg>
                )}
              </div>

              <p className="text-[14.5px] text-[#F7F8F8]/85 leading-relaxed max-w-[46ch]">
                {trap.goodReason}
              </p>
              {showSql && (
                <pre className="border-l-2 border-[#34D399]/60 pl-4 py-1 font-mono text-[12px] text-[#F7F8F8]/90 leading-relaxed overflow-x-auto whitespace-pre-wrap">
                  <code>{trap.goodSql}</code>
                </pre>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
