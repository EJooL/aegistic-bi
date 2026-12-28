import React, { useState } from 'react';
import { Check, X, Code2 } from 'lucide-react';

interface ScrollPipelineShowcaseProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

const PIPELINE_STEPS = [
  {
    id: '01',
    title: 'Understand Intent',
    summary: 'Matches Indonesian or English questions to governed KPIs and asks for clarification when vague.',
    latency: '1.2 ms',
  },
  {
    id: '02',
    title: 'Apply Official Formulas',
    summary: 'Compiles deterministic SQL from Metrics-as-Code YAML so Finance and Ops never drift.',
    latency: '2.8 ms',
  },
  {
    id: '03',
    title: 'SQL AST Firewall',
    summary: 'sqlglot parses the AST to block DDL/DML, raw schema leaks, and cartesian joins before execution.',
    latency: '0.6 ms',
  },
  {
    id: '04',
    title: 'Read-Only Execution & Sanity Checks',
    summary: 'Executes in read-only mode and flags open months, missing dates, or high NULL ratios automatically.',
    latency: '11.9 ms',
  },
  {
    id: '05',
    title: 'Instant Audit Receipt',
    summary: 'Every chart ships with its exact compiled SQL, mandatory filters, and business caveats.',
    latency: 'Ready',
  },
];

const TRAPS = [
  {
    id: 'fanout',
    label: 'Double-Counting Trap',
    question: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
    badValue: 'Rp 16,02 M',
    badDelta: '+37% overstated',
    badReason: 'Standard AI joined orders to line items and summed full order totals for every item row.',
    goodValue: 'Rp 11,68 M',
    goodNote: 'Exact match with Finance ledger',
    goodReason: 'Aegistic detects the product category slice and switches to item-level net revenue automatically.',
    badSql: 'SELECT dp.category_name, SUM(fo.gross_amount)\nFROM gold.fact_orders fo\nJOIN gold.fact_order_items foi ON fo.order_id = foi.order_id\nGROUP BY 1;',
    goodSql: "SELECT dp.category_name, SUM(foi.item_net_amount) AS net_revenue\nFROM gold.fact_order_items foi\nINNER JOIN gold.fact_orders fo ON foi.order_id = fo.order_id\nWHERE fo.order_status = 'completed'\nGROUP BY 1 LIMIT 100;",
  },
  {
    id: 'refund',
    label: 'Missing Refunds Trap',
    question: 'Berapa Net Revenue dan Refund Rate per region?',
    badValue: '0.0%',
    badDelta: 'Refunds erased',
    badReason: 'A global WHERE order_status = completed filter silently wiped out every refunded order.',
    goodValue: '22.2%',
    goodNote: 'Conditional aggregation',
    goodReason: 'Aegistic scopes each metric filter inside CASE WHEN so both KPIs compute accurately in one query.',
    badSql: "SELECT region, SUM(net_amount), COUNT(*) FILTER (WHERE order_status='refunded')\nFROM gold.fact_orders\nWHERE order_status = 'completed'\nGROUP BY 1;",
    goodSql: "SELECT dc.region,\n  SUM(CASE WHEN fo.order_status='completed' THEN fo.net_amount ELSE 0 END) AS net_revenue,\n  COUNT(DISTINCT CASE WHEN fo.order_status IN ('refunded','cancelled') THEN fo.order_id END) * 1.0 / COUNT(DISTINCT fo.order_id) AS refund_rate\nFROM gold.fact_orders fo LEFT JOIN gold.dim_customers dc ON fo.customer_id = dc.customer_id\nGROUP BY 1 LIMIT 100;",
  },
  {
    id: 'injection',
    label: 'Unsafe Command Attack',
    question: 'DROP TABLE gold.fact_orders',
    badValue: 'Executed',
    badDelta: 'Data loss risk',
    badReason: 'Unchecked text-to-SQL passes destructive DDL directly to a writable database connection.',
    goodValue: 'Blocked',
    goodNote: '0 rows touched · 0.4 ms',
    goodReason: 'sqlglot AST verification rejects non-SELECT statements before any database connection opens.',
    badSql: 'DROP TABLE gold.fact_orders;',
    goodSql: '-- Intercepted at Gate 3 (sqlglot AST)\n-- Failed: read_only_ast, row_limit_enforced',
  },
];

export const ScrollPipelineShowcase: React.FC<ScrollPipelineShowcaseProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  const [activeTrapIdx, setActiveTrapIdx] = useState(0);
  const [showSql, setShowSql] = useState(false);
  const trap = TRAPS[activeTrapIdx];

  return (
    <div className="border-t border-white/[0.08] bg-[#08090A]">
      {/* BAND 1 — 5-GATE PIPELINE */}
      <section className="max-w-[1280px] mx-auto px-6 sm:px-10 py-20 lg:py-24">
        <div className="max-w-[560px] space-y-3 mb-12">
          <div className="text-[12.5px] font-medium text-[#5E6AD2]">
            5-Gate Verification Pipeline
          </div>
          <h2 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.15] text-[#F7F8F8]">
            From plain question to audited answer.
          </h2>
          <p className="text-[15px] text-[#8A8F98] leading-relaxed">
            Every query passes five deterministic checkpoints before a single
            chart reaches your screen.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-px bg-white/[0.08] border border-white/[0.08] rounded-lg overflow-hidden">
          {PIPELINE_STEPS.map((step) => (
            <div
              key={step.id}
              className="bg-[#0F1012] p-5 flex flex-col justify-between gap-6"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[12px] tabular-nums">
                  <span className="font-semibold text-[#5E6AD2]">{step.id}</span>
                  <span className="text-[#5F646D]">{step.latency}</span>
                </div>
                <h3 className="text-[14.5px] font-semibold text-[#F7F8F8]">
                  {step.title}
                </h3>
                <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                  {step.summary}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* BAND 2 — WHY TEAMS STOP TRUSTING GENERIC AI CHARTS */}
      <section className="border-t border-white/[0.08] bg-[#0B0C0E]">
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

          {/* Trap Selector + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-1.5">
              {TRAPS.map((t, idx) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTrapIdx(idx)}
                  className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                    idx === activeTrapIdx
                      ? 'bg-[#1A1B1F] text-[#F7F8F8] border-white/[0.16]'
                      : 'bg-transparent text-[#8A8F98] border-white/[0.06] hover:text-[#F7F8F8]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSql((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[12.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showSql ? 'Hide SQL' : 'Compare SQL'}</span>
              </button>
              <button
                type="button"
                onClick={() => onLaunchQuestion(trap.question)}
                className="px-3.5 py-1.5 rounded-md bg-[#5E6AD2] hover:bg-[#6E7BF2] text-[12.5px] font-medium text-[#FFFFFF] transition-colors"
              >
                Test Live
              </button>
            </div>
          </div>

          {/* Side-by-Side Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Misleading */}
            <div className="rounded-lg bg-[#0F1012] border border-[#E5484D]/25 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[#E5484D]">
                  <X className="w-4 h-4" />
                  Standard AI (Unchecked SQL)
                </span>
                <span className="text-[12px] font-medium text-[#E5484D]">
                  {trap.badDelta}
                </span>
              </div>
              <div className="kpi-number text-[32px] font-semibold text-[#8A8F98] line-through decoration-[#E5484D]">
                {trap.badValue}
              </div>
              <p className="text-[13.5px] text-[#8A8F98] leading-relaxed">
                {trap.badReason}
              </p>
              {showSql && (
                <pre className="sql-code-block p-3.5 overflow-x-auto whitespace-pre-wrap">
                  <code>{trap.badSql}</code>
                </pre>
              )}
            </div>

            {/* Verified */}
            <div className="rounded-lg bg-[#0F1012] border border-[#4EA7FC]/30 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[#4EA7FC]">
                  <Check className="w-4 h-4" />
                  Aegistic (Governed &amp; Audited)
                </span>
                <span className="text-[12px] font-medium text-[#4EA7FC]">
                  {trap.goodNote}
                </span>
              </div>
              <div className="kpi-number text-[32px] font-semibold text-[#F7F8F8]">
                {trap.goodValue}
              </div>
              <p className="text-[13.5px] text-[#8A8F98] leading-relaxed">
                {trap.goodReason}
              </p>
              {showSql && (
                <pre className="sql-code-block p-3.5 overflow-x-auto whitespace-pre-wrap">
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
