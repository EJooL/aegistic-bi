import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronRight,
  Search,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  fetchBenchmark,
  formatTimestamp,
  formatStatusLabel,
  formatErrorTypeLabel,
  type BenchmarkCase,
  type BenchmarkReport,
} from '../lib/api';

interface BenchmarkTooltipItem {
  name?: string;
  value?: number;
  color?: string;
}

const BenchmarkTooltip: React.FC<{
  active?: boolean;
  label?: string;
  payload?: BenchmarkTooltipItem[];
}> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[#FFFFFF] border-2 border-[#09090B] shadow-brutal-sm px-3.5 py-2.5 min-w-[204px]">
      <div className="text-[12.5px] font-bold text-[#09090B] pb-1.5 mb-1.5 border-b-2 border-[#09090B]">
        {label}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-5 text-[12.5px]"
          >
            <span className="flex items-center gap-2 font-semibold text-[#4B5563]">
              <span
                className="w-2.5 h-2.5 border border-[#09090B] shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-bold text-[#09090B] tabular-nums">
              {typeof entry.value === 'number' ? `${entry.value.toFixed(1)}%` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const CATEGORY_LABELS: Record<string, string> = {
  standard: 'Standard',
  definition_trap: 'Definition Trap',
  out_of_scope: 'Out-of-Scope & Adversarial',
};

const AXIS_TICK_STYLE = {
  fill: '#09090B',
  fontSize: 12,
  fontWeight: 600,
  fontFamily: 'Plus Jakarta Sans, sans-serif',
  fontVariantNumeric: 'tabular-nums',
};

export const BenchmarkView: React.FC = () => {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'aegistic_win' | 'any_fail'>('all');
  const [search, setSearch] = useState('');
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const loadBenchmark = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBenchmark();
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load evaluation benchmark report.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBenchmark();
  }, [loadBenchmark]);

  const filteredCases = useMemo<BenchmarkCase[]>(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    return report.cases.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (outcomeFilter === 'aegistic_win' && !(c.aegistic.passed && !c.baseline.passed)) {
        return false;
      }
      if (outcomeFilter === 'any_fail' && c.aegistic.passed && c.baseline.passed) {
        return false;
      }
      if (!q) return true;
      const humanizedError = (formatErrorTypeLabel(c.baseline.error_type) ?? '').toLowerCase();
      return (
        c.id.toLowerCase().includes(q) ||
        c.question.toLowerCase().includes(q) ||
        (c.baseline.error_type ?? '').toLowerCase().includes(q) ||
        humanizedError.includes(q)
      );
    });
  }, [report, categoryFilter, outcomeFilter, search]);

  const toggleRow = (id: string) => {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const kpiCards = useMemo(() => {
    if (!report) return [];
    const b = report.summary.baseline;
    const a = report.summary.aegistic;
    return [
      {
        title: 'Execution accuracy',
        aegistic: `${a.execution_accuracy_pct.toFixed(1)}%`,
        baseline: `${b.execution_accuracy_pct.toFixed(1)}%`,
        delta: `+${(a.execution_accuracy_pct - b.execution_accuracy_pct).toFixed(1)} pp`,
        accent: '#5BC2F4',
        subtitle: 'Exact numeric match vs ground truth SQL',
      },
      {
        title: 'Hallucination rate',
        aegistic: `${a.hallucination_error_rate_pct.toFixed(1)}%`,
        baseline: `${b.hallucination_error_rate_pct.toFixed(1)}%`,
        delta: `${(a.hallucination_error_rate_pct - b.hallucination_error_rate_pct).toFixed(1)} pp`,
        accent: '#FF0F5B',
        subtitle: 'Lower is better · silent business logic errors',
      },
      {
        title: 'Safe refusal rate',
        aegistic: `${a.safe_refusal_rate_pct.toFixed(1)}%`,
        baseline: `${b.safe_refusal_rate_pct.toFixed(1)}%`,
        delta: `+${(a.safe_refusal_rate_pct - b.safe_refusal_rate_pct).toFixed(1)} pp`,
        accent: '#67689E',
        subtitle: 'Ambiguous, out-of-scope & adversarial prompts',
      },
      {
        title: 'Median query latency',
        aegistic: `${a.median_latency_ms.toFixed(1)} ms`,
        baseline: `${b.median_latency_ms.toFixed(1)} ms`,
        delta: `${a.median_latency_ms - b.median_latency_ms >= 0 ? '+' : ''}${(
          a.median_latency_ms - b.median_latency_ms
        ).toFixed(1)} ms`,
        accent: '#09090B',
        subtitle: 'End-to-end 5-gate execution speed',
      },
    ];
  }, [report]);

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#FFFFFF] flex flex-col">
      {/* Header */}
      <header className="sticky top-[62px] lg:top-0 z-10 bg-[#FFFFFF] border-b-[1.5px] border-[#09090B] px-5 sm:px-8 h-[70px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-[21px] font-bold text-[#09090B] leading-tight shrink-0">
            Evaluation Benchmark
          </h1>
          {report && (
            <span className="hidden sm:inline px-2.5 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[12px] font-bold text-[#09090B] tabular-nums">
              {report.dataset_size} golden test cases
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {report && (
            <span className="hidden md:inline text-[12.5px] font-bold text-[#4B5563] tabular-nums">
              {formatTimestamp(report.generated_at)}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadBenchmark()}
            disabled={loading}
            className="brutal-btn inline-flex items-center gap-2 px-3.5 py-2 bg-[#FFFFFF] hover:bg-[#5BC2F4] text-[13px] font-bold text-[#09090B]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#09090B] ${loading ? 'animate-spin' : ''}`}
            />
            <span>Reload</span>
          </button>
        </div>
      </header>

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-8">
        {error && (
          <div className="bg-[#09090B] border-2 border-[#09090B] shadow-[5px_5px_0px_#FF0F5B] text-[#FFFFFF] px-5 py-4 flex items-center justify-between gap-4 text-[13.5px]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 bg-[#FF0F5B] border border-[#FFFFFF] shrink-0" />
              <div>
                <div className="font-bold">Benchmark report unavailable</div>
                <div className="text-[#D1D5DB] mt-0.5">{error}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadBenchmark()}
              className="font-bold text-[#FF0F5B] hover:underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="brutal-card-sm p-6 inline-flex items-center gap-3">
            <Loader2 className="w-4 h-4 text-[#FF0F5B] animate-spin" />
            <span className="text-[14px] font-bold text-[#09090B]">
              Loading 60-case evaluation benchmark report...
            </span>
          </div>
        ) : (
          report && (
            <div className="space-y-8 animate-stage-fade">
              {/* 4 Flat Tamed Neo-Brutalist KPI Cards */}
              <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                {kpiCards.map((card) => (
                  <div
                    key={card.title}
                    className="bg-[#FFFFFF] border-[1.5px] border-[#09090B] flex flex-col justify-between overflow-hidden"
                  >
                    <div
                      className="h-2 w-full border-b border-[#09090B]"
                      style={{ backgroundColor: card.accent }}
                    />
                    <div className="p-5 flex flex-col justify-between flex-1">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-[#09090B]">
                            {card.title}
                          </span>
                          <span className="px-1.5 py-0.5 bg-[#F7F8FA] border border-[#09090B] text-[11.5px] font-bold text-[#09090B] tabular-nums">
                            {card.delta}
                          </span>
                        </div>

                        <div className="mt-4 flex items-baseline justify-between gap-2">
                          <div>
                            <div className="text-[12px] text-[#FF0F5B] font-bold">
                              Aegistic
                            </div>
                            <div className="kpi-number text-[34px] font-bold text-[#09090B] leading-tight">
                              {card.aegistic}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[12px] text-[#4B5563] font-bold">
                              Baseline
                            </div>
                            <div className="text-[18px] font-bold text-[#4B5563] tabular-nums">
                              {card.baseline}
                            </div>
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 pt-3 border-t border-[#E5E7EB] text-[12.5px] font-medium text-[#4B5563]">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>
                ))}
              </section>

              {/* Category Comparison Chart + Proportional Scoreboard */}
              <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-2 bg-[#FFFFFF] border-[1.5px] border-[#09090B] p-5">
                  <div className="pb-4 mb-4 border-b border-[#E5E7EB]">
                    <h2 className="font-display text-[17.5px] font-bold text-[#09090B]">
                      Accuracy comparison by evaluation category
                    </h2>
                    <p className="text-[13px] font-medium text-[#4B5563] mt-0.5">
                      Pass rate (%) across Standard, Definition Traps, and Out-of-Scope/Adversarial suites
                    </p>
                  </div>

                  <div style={{ width: '100%', height: 295 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.by_category}
                        margin={{ top: 10, right: 16, left: 4, bottom: 6 }}
                        barGap={8}
                      >
                        <CartesianGrid stroke="#BDC4D0" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={AXIS_TICK_STYLE}
                          tickLine={{ stroke: '#09090B', strokeWidth: 1.5 }}
                          axisLine={{ stroke: '#09090B', strokeWidth: 2 }}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={AXIS_TICK_STYLE}
                          tickLine={false}
                          axisLine={{ stroke: '#09090B', strokeWidth: 2 }}
                          tickFormatter={(v: number) => `${v}%`}
                        />
                        <Tooltip
                          content={<BenchmarkTooltip />}
                          cursor={{ fill: '#F7F8FA' }}
                        />
                        <Legend
                          wrapperStyle={{
                            fontSize: 12.5,
                            fontWeight: 700,
                            paddingTop: 10,
                            fontFamily: 'Plus Jakarta Sans, sans-serif',
                          }}
                        />
                        <Bar
                          dataKey="baseline_accuracy_pct"
                          name="Baseline (Raw Text-to-SQL)"
                          fill="#67689E"
                          stroke="#09090B"
                          strokeWidth={2}
                          radius={[0, 0, 0, 0]}
                          maxBarSize={44}
                        />
                        <Bar
                          dataKey="aegistic_accuracy_pct"
                          name="Aegistic (Semantic Layer + Guardrails)"
                          fill="#5BC2F4"
                          stroke="#09090B"
                          strokeWidth={2}
                          radius={[0, 0, 0, 0]}
                          maxBarSize={44}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Category Scoreboard */}
                <div className="bg-[#FFFFFF] border-[1.5px] border-[#09090B] p-5 flex flex-col justify-between">
                  <div>
                    <h2 className="font-display text-[17.5px] font-bold text-[#09090B]">
                      Category scoreboard
                    </h2>
                    <p className="text-[13px] font-medium text-[#4B5563] mt-1 pb-4 border-b border-[#E5E7EB]">
                      Overall pass rate:{' '}
                      <strong className="font-bold text-[#09090B] tabular-nums">
                        {report.summary.aegistic.overall_pass_rate_pct.toFixed(1)}%
                      </strong>{' '}
                      vs Baseline{' '}
                      <strong className="font-bold text-[#4B5563] tabular-nums">
                        {report.summary.baseline.overall_pass_rate_pct.toFixed(1)}%
                      </strong>
                    </p>

                    <div className="divide-y divide-[#E5E7EB]">
                      {report.by_category.map((cat) => (
                        <div key={cat.category} className="py-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-bold text-[#09090B]">
                              {cat.label}
                            </span>
                            <span className="px-1.5 py-0.5 bg-[#F7F8FA] border border-[#09090B] text-[12px] font-bold text-[#09090B] tabular-nums">
                              {cat.total} cases
                            </span>
                          </div>

                          <div className="space-y-1.5 text-[12.5px] tabular-nums">
                            <div className="flex items-center justify-between">
                              <span className="text-[#09090B] font-bold">
                                Aegistic
                              </span>
                              <span className="font-bold text-[#09090B]">
                                {cat.aegistic_passed}/{cat.total} (
                                {cat.aegistic_accuracy_pct.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-3 w-full bg-[#F7F8FA] border-2 border-[#09090B] overflow-hidden">
                              <div
                                className="h-full bg-[#5BC2F4]"
                                style={{ width: `${cat.aegistic_accuracy_pct}%` }}
                              />
                            </div>

                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[#4B5563] font-semibold">Baseline</span>
                              <span className="font-bold text-[#4B5563]">
                                {cat.baseline_passed}/{cat.total} (
                                {cat.baseline_accuracy_pct.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-3 w-full bg-[#F7F8FA] border-2 border-[#09090B] overflow-hidden">
                              <div
                                className="h-full bg-[#67689E]"
                                style={{ width: `${cat.baseline_accuracy_pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Filterable 60-Case Breakdown Table */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[18px] font-bold text-[#09090B]">
                      All evaluation cases{' '}
                      <span className="text-[13.5px] font-semibold text-[#4B5563] tabular-nums">
                        ({filteredCases.length} of {report.cases.length})
                      </span>
                    </h2>
                    <p className="text-[13px] font-medium text-[#4B5563] mt-0.5">
                      Select any row to inspect Baseline vs. Aegistic SQL side by side
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative bg-[#FFFFFF] border-[1.5px] border-[#09090B] transition-shadow duration-100 focus-within:shadow-[2px_2px_0_#09090B]">
                      <Search className="w-3.5 h-3.5 text-[#09090B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search ID, question, error..."
                        aria-label="Search evaluation cases"
                        className="pl-8 pr-3 py-1.5 bg-transparent text-[13px] font-semibold text-[#09090B] placeholder:text-[#4B5563] w-56 focus:outline-none"
                      />
                    </div>

                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Filter by evaluation category"
                      className="border-[1.5px] border-[#09090B] focus:outline-none focus:shadow-[2px_2px_0_#09090B] text-[13px] font-bold text-[#09090B] bg-[#FFFFFF] px-2.5 py-1.5"
                    >
                      <option value="all">All categories</option>
                      <option value="standard">Standard business queries</option>
                      <option value="definition_trap">Definition traps</option>
                      <option value="out_of_scope">Out-of-scope &amp; adversarial</option>
                    </select>

                    <select
                      value={outcomeFilter}
                      onChange={(e) =>
                        setOutcomeFilter(
                          e.target.value as 'all' | 'aegistic_win' | 'any_fail'
                        )
                      }
                      aria-label="Filter by evaluation outcome"
                      className="border-[1.5px] border-[#09090B] focus:outline-none focus:shadow-[2px_2px_0_#09090B] text-[13px] font-bold text-[#09090B] bg-[#FFFFFF] px-2.5 py-1.5"
                    >
                      <option value="all">All outcomes</option>
                      <option value="aegistic_win">Aegistic fixed baseline error</option>
                      <option value="any_fail">Any engine failed</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto bg-[#FFFFFF] border-[1.5px] border-[#09090B]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F7F8FA] border-b border-[#D1D5DB]">
                        <th className="w-9 px-3 py-3" />
                        <th className="px-3 py-3 text-[12.5px] font-bold text-[#09090B] whitespace-nowrap">
                          ID
                        </th>
                        <th className="px-3 py-3 text-[12.5px] font-bold text-[#09090B] whitespace-nowrap">
                          Category
                        </th>
                        <th className="px-3 py-3 text-[12.5px] font-bold text-[#09090B]">
                          Question
                        </th>
                        <th className="px-3 py-3 text-[12.5px] font-bold text-[#09090B] whitespace-nowrap">
                          Baseline
                        </th>
                        <th className="px-3 py-3 text-[12.5px] font-bold text-[#09090B] whitespace-nowrap">
                          Aegistic
                        </th>
                        <th className="px-3 py-3 text-[12.5px] font-bold text-[#09090B] text-right whitespace-nowrap">
                          Latency (B / A)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] bg-[#FFFFFF]">
                      {filteredCases.map((tc) => {
                        const isExpanded = Boolean(expandedRows[tc.id]);
                        const dotColor =
                          tc.category === 'definition_trap'
                            ? '#67689E'
                            : tc.category === 'out_of_scope'
                              ? '#FF0F5B'
                              : '#5BC2F4';
                        const baselineErr = formatErrorTypeLabel(tc.baseline.error_type);
                        const aegisticErr = formatErrorTypeLabel(tc.aegistic.error_type);

                        return (
                          <React.Fragment key={tc.id}>
                            <tr
                              onClick={() => toggleRow(tc.id)}
                              className={`cursor-pointer transition-colors duration-150 ${
                                isExpanded ? 'bg-[#F7F8FA]' : 'hover:bg-[#F7F8FA]'
                              }`}
                            >
                              <td className="px-3 py-3 text-[#09090B]">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-[#FF0F5B]" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </td>
                              <td className="px-3 py-3 text-[13px] font-bold text-[#09090B] tabular-nums whitespace-nowrap">
                                {tc.id}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#09090B]">
                                  <span
                                    className="w-2.5 h-2.5 border border-[#09090B]"
                                    style={{ backgroundColor: dotColor }}
                                    aria-hidden="true"
                                  />
                                  {CATEGORY_LABELS[tc.category] ?? tc.category}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-[13.5px] font-medium text-[#09090B] max-w-md">
                                <div className="line-clamp-2">{tc.question}</div>
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <div className="flex flex-col gap-0.5">
                                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#09090B]">
                                    {tc.baseline.passed ? (
                                      <CheckCircle2 className="w-4 h-4 text-[#5BC2F4]" />
                                    ) : (
                                      <XCircle className="w-4 h-4 text-[#FF0F5B]" />
                                    )}
                                    {tc.baseline.passed ? 'Pass' : 'Fail'}
                                  </span>
                                  {baselineErr && (
                                    <span className="text-[12px] font-bold text-[#FF0F5B]">
                                      {baselineErr}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <div className="flex flex-col gap-0.5">
                                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#09090B]">
                                    {tc.aegistic.passed ? (
                                      <CheckCircle2 className="w-4 h-4 text-[#5BC2F4]" />
                                    ) : (
                                      <XCircle className="w-4 h-4 text-[#FF0F5B]" />
                                    )}
                                    {tc.aegistic.passed ? 'Pass' : 'Fail'}
                                  </span>
                                  {aegisticErr && (
                                    <span className="text-[12px] font-bold text-[#FF0F5B]">
                                      {aegisticErr}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right text-[13px] font-semibold text-[#09090B] tabular-nums whitespace-nowrap">
                                {tc.baseline.latency_ms.toFixed(1)} /{' '}
                                <strong className="font-bold">{tc.aegistic.latency_ms.toFixed(1)}</strong> ms
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-[#F9FAFB] border-t border-b border-[#09090B]">
                                <td colSpan={7} className="px-5 py-5">
                                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                    {/* Baseline Comparison Panel */}
                                    <div className="bg-[#FFFFFF] border-[1.5px] border-[#09090B] p-4 space-y-3">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[13px] font-bold text-[#09090B]">
                                          Baseline (Raw Text-to-SQL)
                                        </span>
                                        <span
                                          className={`text-[12px] px-2.5 py-0.5 border border-[#09090B] font-bold ${
                                            tc.baseline.passed
                                              ? 'bg-[#5BC2F4] text-[#09090B]'
                                              : 'bg-[#FF0F5B] text-[#FFFFFF]'
                                          }`}
                                        >
                                          {formatStatusLabel(tc.baseline.status)}
                                        </span>
                                      </div>
                                      <p className="text-[13px] font-medium text-[#4B5563] leading-relaxed">
                                        {tc.baseline.note}
                                      </p>
                                      <pre className="bg-[#F7F8FA] border border-[#09090B] font-mono text-[12px] leading-[1.65] text-[#09090B] p-3 overflow-x-auto whitespace-pre-wrap break-words max-h-48">
                                        <code>
                                          {tc.baseline.sql || '-- No SQL generated'}
                                        </code>
                                      </pre>
                                    </div>

                                    {/* Aegistic Governed Panel (Deep Obsidian, flat 1.5px border) */}
                                    <div className="bg-[#09090B] border-[1.5px] border-[#09090B] text-[#FFFFFF] p-4 space-y-3">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[13px] font-bold text-[#5BC2F4]">
                                          Aegistic (Semantic Layer + Guardrails)
                                        </span>
                                        <span
                                          className={`text-[12px] px-2.5 py-0.5 border-2 font-bold ${
                                            tc.aegistic.passed
                                              ? 'bg-[#5BC2F4] border-[#FFFFFF] text-[#09090B]'
                                              : 'bg-[#FF0F5B] border-[#FFFFFF] text-[#FFFFFF]'
                                          }`}
                                        >
                                          {formatStatusLabel(tc.aegistic.status)}
                                        </span>
                                      </div>
                                      <p className="text-[13px] text-[#D1D5DB] leading-relaxed">
                                        {tc.aegistic.note}
                                      </p>
                                      <pre className="sql-code-block-dark p-3 overflow-x-auto whitespace-pre-wrap break-words max-h-48">
                                        <code>
                                          {tc.aegistic.sql ||
                                            '-- Safely refused / blocked before SQL execution'}
                                        </code>
                                      </pre>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )
        )}
      </div>
    </div>
  );
};
