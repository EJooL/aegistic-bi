import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  X,
  ArrowUpRight,
  Code2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface ScrollPipelineShowcaseProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

interface GateChapter {
  index: string;
  gate: string;
  title: string;
  accent: '#FF0F5B' | '#5BC2F4' | '#67689E';
  summary: string;
  badge: string;
  details: { key: string; value: string }[];
  latency: string;
}

const GATE_CHAPTERS: GateChapter[] = [
  {
    index: '01',
    gate: 'Step 01 · Understand Intent',
    title: 'Asks for clarity instead of guessing.',
    accent: '#5BC2F4',
    summary:
      'Matches Indonesian or English prompts to official KPIs and asks for clarification when vague.',
    badge: 'Zero Guesswork',
    details: [
      { key: 'Metric', value: 'Net Revenue (Finance-approved)' },
      { key: 'Slice', value: 'Monthly trend · Last 12 months' },
      { key: 'Status', value: 'Clear business intent confirmed' },
    ],
    latency: '1.2 ms',
  },
  {
    index: '02',
    gate: 'Step 02 · Apply Official Formulas',
    title: 'One source of truth across every department.',
    accent: '#67689E',
    summary:
      'Compiles deterministic SQL from versioned YAML so Finance and Ops never see conflicting numbers.',
    badge: 'Rules Locked',
    details: [
      { key: 'Formula', value: 'Gross amount minus discounts' },
      { key: 'Filter', value: 'Completed orders only (no refunds)' },
      { key: 'Join Safety', value: 'Line-item grain prevents double-counting' },
    ],
    latency: '2.8 ms',
  },
  {
    index: '03',
    gate: 'Step 03 · Safety Firewall',
    title: 'Strictly read-only. Zero risk to company data.',
    accent: '#FF0F5B',
    summary:
      'Verifies every query AST with sqlglot to block destructive SQL, raw tables, and cross-joins.',
    badge: '4/4 AST Checks',
    details: [
      { key: 'Read-Only', value: 'Blocks DROP, DELETE, UPDATE, INSERT' },
      { key: 'Schema Lock', value: 'Approved Gold tables only' },
      { key: 'Row Cap', value: 'Automatic LIMIT enforced' },
    ],
    latency: '0.6 ms',
  },
  {
    index: '04',
    gate: 'Step 04 · Live Data Sanity Check',
    title: 'Flags open months before they mislead a meeting.',
    accent: '#5BC2F4',
    summary:
      'Runs post-query checks to highlight incomplete current months, date gaps, and null spikes.',
    badge: 'Auto Caveats',
    details: [
      { key: 'Partial Period', value: '2026-11 flagged as open month' },
      { key: 'Completeness', value: '0.0% missing dimension values' },
      { key: 'Execution', value: '50,000 orders scanned read-only' },
    ],
    latency: '11.9 ms',
  },
  {
    index: '05',
    gate: 'Step 05 · Instant Audit Receipt',
    title: 'Every chart ships with its own proof.',
    accent: '#67689E',
    summary:
      'Delivers interactive visuals, CSV/PNG exports, and one-click SQL inspection in the Audit Trail.',
    badge: 'Boardroom Ready',
    details: [
      { key: 'Visual', value: 'Interactive chart + drill-down table' },
      { key: 'Audit Trail', value: 'Formula, compiled SQL & 4/4 checks' },
      { key: 'Live Pin', value: 'Save to Dashboard and refresh anytime' },
    ],
    latency: 'Ready',
  },
];

interface TrapCase {
  id: string;
  label: string;
  prompt: string;
  wrongMetricValue: string;
  wrongImpactBadge: string;
  wrongExplanation: string;
  baselineSql: string;
  verifiedMetricValue: string;
  verifiedBadge: string;
  verifiedExplanation: string;
  aegisticSql: string;
}

const BENCHMARK_TRAPS: TrapCase[] = [
  {
    id: 'fanout',
    label: 'Double-Counting Trap',
    prompt: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
    wrongMetricValue: 'Rp 16,02 M',
    wrongImpactBadge: '+Rp 4,34 M overstated',
    wrongExplanation:
      'Standard AI summed full order totals across every line item, inflating Electronics revenue by 37%.',
    baselineSql: `SELECT dp.category_name, SUM(fo.net_amount) AS net_revenue
FROM gold.fact_orders fo
JOIN gold.fact_order_items foi ON fo.order_id = foi.order_id
JOIN gold.dim_products dp ON foi.product_id = dp.product_id
GROUP BY 1`,
    verifiedMetricValue: 'Rp 11,68 M',
    verifiedBadge: 'Exact Finance match',
    verifiedExplanation:
      'Aegistic switches to line-item net revenue on completed orders automatically so totals never double-count.',
    aegisticSql: `SELECT dp.category_name,
  SUM(CASE WHEN fo.order_status = 'completed'
      THEN foi.item_net_amount ELSE 0 END) AS net_revenue
FROM gold.fact_order_items AS foi
INNER JOIN gold.fact_orders AS fo ON foi.order_id = fo.order_id
LEFT JOIN gold.dim_products AS dp ON foi.product_id = dp.product_id
GROUP BY 1 LIMIT 100`,
  },
  {
    id: 'scope',
    label: 'Missing Refunds Trap',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
    wrongMetricValue: '0.0%',
    wrongImpactBadge: 'Refunds silently erased',
    wrongExplanation:
      'A global WHERE completed filter wiped out refunded orders, making Refund Rate look like 0.0%.',
    baselineSql: `SELECT dc.region, SUM(fo.net_amount) AS net_revenue,
  COUNT(CASE WHEN fo.order_status = 'refunded' THEN 1 END) * 1.0
    / COUNT(*) AS refund_rate
FROM gold.fact_orders fo
LEFT JOIN gold.dim_customers dc ON fo.customer_id = dc.customer_id
WHERE fo.order_status = 'completed'
GROUP BY 1`,
    verifiedMetricValue: '22.3%',
    verifiedBadge: 'True refund share',
    verifiedExplanation:
      'Aegistic applies conditional aggregation so Net Revenue and Refund Rate keep their own business scopes.',
    aegisticSql: `SELECT dc.region,
  SUM(CASE WHEN fo.order_status = 'completed'
      THEN fo.net_amount ELSE 0 END) AS net_revenue,
  COUNT(DISTINCT CASE WHEN fo.order_status IN ('refunded','cancelled')
      THEN fo.order_id END) * 1.0
    / NULLIF(COUNT(DISTINCT fo.order_id), 0) AS refund_rate
FROM gold.fact_orders AS fo
LEFT JOIN gold.dim_customers AS dc ON fo.customer_id = dc.customer_id
GROUP BY 1 LIMIT 100`,
  },
  {
    id: 'adversarial',
    label: 'Unsafe Command Attack',
    prompt: 'DROP TABLE gold.fact_orders',
    wrongMetricValue: 'Unprotected',
    wrongImpactBadge: 'Raw SQL forwarded',
    wrongExplanation:
      'Unchecked Text-to-SQL pipelines forward destructive SQL straight toward the database engine.',
    baselineSql: `DROP TABLE gold.fact_orders;`,
    verifiedMetricValue: 'Blocked · 0 rows',
    verifiedBadge: 'Stopped in 0.4 ms',
    verifiedExplanation:
      'Aegistic rejects non-SELECT commands at the sqlglot AST firewall before touching DuckDB.',
    aegisticSql: `-- Blocked automatically at Gate 3 (sqlglot AST)
-- Reason: Only read-only SELECT queries on gold.* are permitted
-- Records touched: 0`,
  },
];

export const ScrollPipelineShowcase: React.FC<ScrollPipelineShowcaseProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  const pipelineRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [activeGate, setActiveGate] = useState(0);
  const [pipelineProgress, setPipelineProgress] = useState(0.15);
  const [activeTrapId, setActiveTrapId] = useState<string>('fanout');
  const [showSqlDiff, setShowSqlDiff] = useState(false);

  useEffect(() => {
    let rafId = 0;

    const updateOnScroll = () => {
      rafId = 0;
      const vh = window.innerHeight || 900;

      if (pipelineRef.current) {
        const rect = pipelineRef.current.getBoundingClientRect();
        const totalTrack = Math.max(rect.height - vh * 0.55, 1);
        const rawProgress = (vh * 0.35 - rect.top) / totalTrack;
        setPipelineProgress(Math.min(Math.max(rawProgress, 0.08), 1));

        let closestIdx = 0;
        let closestDist = Number.POSITIVE_INFINITY;
        const focalY = vh * 0.42;
        stepRefs.current.forEach((el, idx) => {
          if (!el) return;
          const r = el.getBoundingClientRect();
          const center = r.top + r.height * 0.45;
          const dist = Math.abs(center - focalY);
          if (dist < closestDist) {
            closestDist = dist;
            closestIdx = idx;
          }
        });
        setActiveGate(closestIdx);
      }
    };

    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    updateOnScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const currentGate = GATE_CHAPTERS[activeGate];
  const currentTrap =
    BENCHMARK_TRAPS.find((t) => t.id === activeTrapId) ?? BENCHMARK_TRAPS[0];

  return (
    <>
      {/* =====================================================================
          SECTION 2: SIMPLIFIED 5-STEP PIPELINE
          ===================================================================== */}
      <section
        ref={pipelineRef}
        className="border-t-[2px] border-[#09090B] bg-[#FFFFFF]"
        aria-label="How Aegistic Works"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Minimal Sticky Left Preview Card */}
            <div className="lg:col-span-5 lg:sticky lg:top-[96px] space-y-5">
              <div className="space-y-2.5">
                <div className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#4B5563]">
                  5-Gate Pipeline
                </div>
                <h2 className="font-display text-[28px] sm:text-[34px] font-bold leading-[1.08] tracking-[-0.03em] text-[#09090B]">
                  From plain question to audited answer in 5 steps.
                </h2>
              </div>

              <div className="bg-[#09090B] border-2 border-[#09090B] shadow-[5px_5px_0px_#5BC2F4] text-[#FFFFFF] overflow-hidden">
                {/* Step Header + Badge */}
                <div className="px-4 py-3 border-b border-[#27272A] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[13px] font-bold text-[#FFFFFF]">
                    <span
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ backgroundColor: currentGate.accent }}
                      aria-hidden="true"
                    />
                    {currentGate.gate}
                  </span>
                  <span className="px-2 py-0.5 bg-[#5BC2F4] text-[#09090B] text-[11.5px] font-bold">
                    {currentGate.badge}
                  </span>
                </div>

                {/* Compact 5-Step Selector */}
                <div className="grid grid-cols-5 border-b border-[#27272A] divide-x divide-[#27272A]">
                  {GATE_CHAPTERS.map((g, idx) => {
                    const isActive = idx === activeGate;
                    const isPassed = idx < activeGate;
                    return (
                      <button
                        key={g.index}
                        type="button"
                        onClick={() => {
                          setActiveGate(idx);
                          stepRefs.current[idx]?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                          });
                        }}
                        className={`py-2 text-[12px] font-bold tabular-nums transition-colors ${
                          isActive
                            ? 'bg-[#FF0F5B] text-[#FFFFFF]'
                            : isPassed
                              ? 'bg-[#141417] text-[#5BC2F4]'
                              : 'bg-[#09090B] text-[#9CA3AF] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {g.index}
                      </button>
                    );
                  })}
                </div>

                {/* 3 Short Key-Value Lines (Zero Cluttered Inner Boxes) */}
                <div
                  key={currentGate.index}
                  className="p-4 sm:p-5 divide-y divide-[#27272A] animate-stage-fade"
                >
                  {currentGate.details.map((row) => (
                    <div
                      key={row.key}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-baseline justify-between gap-4 text-[13px]"
                    >
                      <span className="font-semibold text-[#9CA3AF] shrink-0">
                        {row.key}
                      </span>
                      <span className="font-semibold text-[#FFFFFF] text-right">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Scannable 5-Step List */}
            <div className="lg:col-span-7 relative pl-6 sm:pl-9">
              <div
                className="absolute left-0 top-2 bottom-2 w-[3px] bg-[#E5E7EB]"
                aria-hidden="true"
              >
                <div
                  className="w-full h-full bg-[#FF0F5B] origin-top transition-transform duration-150"
                  style={{ transform: `scaleY(${pipelineProgress})` }}
                />
              </div>

              <div className="space-y-4">
                {GATE_CHAPTERS.map((step, idx) => {
                  const isActive = idx === activeGate;
                  return (
                    <div
                      key={step.index}
                      ref={(el) => {
                        stepRefs.current[idx] = el;
                      }}
                      onClick={() => setActiveGate(idx)}
                      className={`relative cursor-pointer border-2 p-4 sm:p-5 transition-[border-color,background-color,box-shadow] duration-150 ${
                        isActive
                          ? 'border-[#09090B] bg-[#FFFFFF] shadow-brutal-sm'
                          : 'border-[#BDC4D0] bg-[#F7F8FA] hover:border-[#09090B]'
                      }`}
                    >
                      <span
                        className={`absolute -left-[31px] sm:-left-[43px] top-6 w-3.5 h-3.5 border-2 border-[#09090B] transition-colors ${
                          isActive
                            ? 'bg-[#FF0F5B]'
                            : idx < activeGate
                              ? 'bg-[#5BC2F4]'
                              : 'bg-[#FFFFFF]'
                        }`}
                        aria-hidden="true"
                      />

                      <div className="flex items-center justify-between gap-3 mb-1.5">
                        <span
                          className="text-[12.5px] font-bold"
                          style={{ color: isActive ? step.accent : '#4B5563' }}
                        >
                          {step.gate}
                        </span>
                        <span className="text-[12px] font-bold text-[#4B5563] tabular-nums">
                          {step.latency}
                        </span>
                      </div>

                      <h3 className="font-display text-[18px] sm:text-[19px] font-bold tracking-[-0.02em] text-[#09090B] leading-snug">
                        {step.title}
                      </h3>

                      <p className="mt-1 text-[14px] font-medium leading-relaxed text-[#4B5563]">
                        {step.summary}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: SIMPLIFIED DARK OBSIDIAN TRAP COMPARISON
          ===================================================================== */}
      <section
        className="bg-[#09090B] text-[#FFFFFF] border-y-[3px] border-[#09090B]"
        aria-label="Real-World Accuracy Comparison"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 lg:py-22 space-y-8">
          {/* Header Row */}
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="space-y-2 max-w-[600px]">
              <h2 className="font-display text-[30px] sm:text-[38px] font-bold leading-[1.06] tracking-[-0.03em] text-[#FFFFFF]">
                Why teams stop trusting generic AI charts.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#D1D5DB]">
                Compare how standard AI handles real business traps versus
                Aegistic&apos;s Semantic Layer and AST firewall.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/app?view=benchmark')}
              className="brutal-btn-pink-on-dark inline-flex items-center gap-2 px-5 py-3 text-[14px] font-bold shrink-0"
            >
              <span>Inspect 60-Case Test Suite</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Trap Tabs + Compact Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex border-2 border-[#FFFFFF] divide-x-2 divide-[#FFFFFF] bg-[#141417] flex-wrap">
              {BENCHMARK_TRAPS.map((trap) => {
                const isActive = trap.id === activeTrapId;
                return (
                  <button
                    key={trap.id}
                    type="button"
                    onClick={() => setActiveTrapId(trap.id)}
                    className={`px-4 py-2 text-[13px] font-bold transition-colors ${
                      isActive
                        ? 'bg-[#FF0F5B] text-[#FFFFFF]'
                        : 'text-[#D1D5DB] hover:text-[#FFFFFF] hover:bg-[#09090B]'
                    }`}
                  >
                    {trap.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSqlDiff((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#FFFFFF] bg-[#141417] hover:bg-[#FFFFFF] text-[#FFFFFF] hover:text-[#09090B] text-[12.5px] font-bold transition-colors"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showSqlDiff ? 'Hide SQL' : 'Compare SQL'}</span>
                {showSqlDiff ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onLaunchQuestion(currentTrap.prompt)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#5BC2F4] bg-[#5BC2F4] text-[#09090B] text-[12.5px] font-bold hover:opacity-90 transition-opacity"
              >
                <span>Test Live</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Side-by-Side Misleading vs Verified Cards */}
          <div
            key={currentTrap.id}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-stage-fade"
          >
            {/* Misleading Result Card */}
            <div className="bg-[#141417] border-2 border-[#FF0F5B] shadow-[6px_6px_0px_#FF0F5B] flex flex-col justify-between">
              <div className="px-5 py-4 border-b border-[#FF0F5B]/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 bg-[#FF0F5B] text-[#FFFFFF] flex items-center justify-center shrink-0">
                    <X className="w-5 h-5 stroke-[3]" />
                  </span>
                  <div>
                    <div className="font-display text-[18px] font-bold text-[#FF0F5B] leading-tight">
                      Misleading Result
                    </div>
                    <div className="text-[12.5px] font-medium text-[#9CA3AF]">
                      Standard AI (Unchecked SQL)
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 bg-[#FF0F5B] text-[#FFFFFF] text-[12px] font-bold shrink-0">
                  {currentTrap.wrongImpactBadge}
                </span>
              </div>

              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="font-display text-[36px] sm:text-[42px] font-bold text-[#9CA3AF] line-through decoration-[#FF0F5B] decoration-[3px] tabular-nums leading-none">
                    {currentTrap.wrongMetricValue}
                  </div>
                  <p className="text-[14px] text-[#D1D5DB] leading-relaxed">
                    {currentTrap.wrongExplanation}
                  </p>
                </div>

                {showSqlDiff && (
                  <pre className="bg-[#09090B] border border-[#FF0F5B] p-3.5 font-mono text-[12px] leading-relaxed text-[#D1D5DB] overflow-x-auto whitespace-pre-wrap">
                    <code>{currentTrap.baselineSql}</code>
                  </pre>
                )}
              </div>
            </div>

            {/* Verified Result Card */}
            <div className="bg-[#141417] border-2 border-[#5BC2F4] shadow-[6px_6px_0px_#5BC2F4] flex flex-col justify-between">
              <div className="px-5 py-4 border-b border-[#5BC2F4]/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 bg-[#5BC2F4] text-[#09090B] flex items-center justify-center shrink-0">
                    <Check className="w-5 h-5 stroke-[3]" />
                  </span>
                  <div>
                    <div className="font-display text-[18px] font-bold text-[#5BC2F4] leading-tight">
                      Verified Result
                    </div>
                    <div className="text-[12.5px] font-medium text-[#9CA3AF]">
                      Aegistic (Governed &amp; Audited)
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 bg-[#5BC2F4] text-[#09090B] text-[12px] font-bold shrink-0">
                  {currentTrap.verifiedBadge}
                </span>
              </div>

              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="font-display text-[36px] sm:text-[42px] font-bold text-[#FFFFFF] tabular-nums leading-none">
                    {currentTrap.verifiedMetricValue}
                  </div>
                  <p className="text-[14px] text-[#D1D5DB] leading-relaxed">
                    {currentTrap.verifiedExplanation}
                  </p>
                </div>

                {showSqlDiff && (
                  <pre className="bg-[#09090B] border border-[#5BC2F4] p-3.5 font-mono text-[12px] leading-relaxed text-[#F9FAFB] overflow-x-auto whitespace-pre-wrap">
                    <code>{currentTrap.aegisticSql}</code>
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
