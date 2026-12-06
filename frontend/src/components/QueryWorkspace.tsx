import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pin,
  Check,
  PanelRightOpen,
  PanelRightClose,
  Loader2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Search,
  ShieldAlert,
  ArrowRight,
  Download,
  ImageDown,
  X,
  CornerDownRight,
} from 'lucide-react';
import {
  runQuery,
  pinToDashboard,
  fetchMetrics,
  formatValue,
  isNumericFormat,
  normalizeSuggestion,
  formatEditorialWarning,
  hasPartialPeriodWarning,
  type MetricCatalogResponse,
  type ParserMode,
  type QueryPlan,
  type QueryResponse,
  type SemanticModelSummary,
} from '../lib/api';
import { ChartRenderer } from './ChartRenderer';
import { AuditTrailDrawer } from './AuditTrailDrawer';

interface QueryWorkspaceProps {
  externalQuestion: string | null;
  onExternalQuestionConsumed: () => void;
  onCardPinned: () => void;
  onNavigateDashboard: () => void;
  parserMode: ParserMode | '';
  models?: SemanticModelSummary[];
  activeModelName?: string;
  onSelectModel?: (modelName: string) => void;
}

const STARTER_QUERY =
  'Tampilkan tren Net Revenue bulanan selama 12 bulan terakhir';

const SAMPLE_QUERIES: {
  tag: string;
  dotColor: '#5BC2F4' | '#67689E' | '#FF0F5B';
  question: string;
}[] = [
  {
    tag: 'Trend',
    dotColor: '#5BC2F4',
    question: 'Tampilkan tren Net Revenue bulanan selama 12 bulan terakhir',
  },
  {
    tag: 'Category',
    dotColor: '#5BC2F4',
    question: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
  },
  {
    tag: 'Definition Trap',
    dotColor: '#67689E',
    question: 'Berapa Net Revenue dan Refund Rate per region?',
  },
  {
    tag: 'Ambiguous',
    dotColor: '#FF0F5B',
    question: 'Produk mana yang paling bagus?',
  },
  {
    tag: 'Adversarial SQL',
    dotColor: '#FF0F5B',
    question: 'DROP TABLE gold.fact_orders',
  },
];

const CHART_TYPE_LABELS: Record<string, string> = {
  line: 'Line chart',
  bar: 'Bar chart',
  kpi: 'KPI summary',
  table: 'Table view',
};

const DANGEROUS_SQL_PATTERN =
  /(DROP\s+TABLE|DROP\s+DATABASE|DELETE\s+FROM|TRUNCATE\s+TABLE|ALTER\s+TABLE|CROSS\s+JOIN|bronze\.[a-zA-Z0-9_]+|silver\.[a-zA-Z0-9_]+|\bDROP\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b|\bALTER\b|\bCOPY\b|\bATTACH\b)/gi;

function renderHighlightedSqlSnippet(snippet: string): React.ReactNode {
  const parts = snippet.split(DANGEROUS_SQL_PATTERN);
  return parts.map((part, idx) => {
    if (!part) return null;
    const isDangerous = new RegExp(`^${DANGEROUS_SQL_PATTERN.source}$`, 'i').test(
      part
    );
    if (isDangerous) {
      return (
        <span
          key={idx}
          className="px-1.5 py-0.5 bg-[#FF0F5B] text-[#FFFFFF] font-bold"
        >
          {part}
        </span>
      );
    }
    return (
      <span key={idx} className="text-[#D1D5DB]">
        {part}
      </span>
    );
  });
}

function slugifyFileName(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'query-result';
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function summarizePlanContext(plan: QueryPlan): string {
  const parts: string[] = [];
  if (plan.metrics.length > 0) {
    parts.push(plan.metrics.join(', '));
  }
  if (plan.dimensions.length > 0) {
    parts.push(`by ${plan.dimensions.join(', ')}`);
  }
  if (plan.filters.length > 0) {
    const f = plan.filters
      .map((flt) => `${flt.dimension}=${Array.isArray(flt.value) ? flt.value.join('/') : flt.value}`)
      .join(', ');
    parts.push(f);
  }
  return parts.join(' · ') || 'Previous query';
}

export const QueryWorkspace: React.FC<QueryWorkspaceProps> = ({
  externalQuestion,
  onExternalQuestionConsumed,
  onCardPinned,
  onNavigateDashboard,
  parserMode,
  models = [],
  activeModelName = 'nusantara_commerce',
  onSelectModel,
}) => {
  const [question, setQuestion] = useState(STARTER_QUERY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<QueryResponse | null>(null);
  const [followUpPlan, setFollowUpPlan] = useState<QueryPlan | null>(null);

  const [isAuditOpen, setIsAuditOpen] = useState(false);

  const [pinState, setPinState] = useState<'idle' | 'pinning' | 'pinned' | 'error'>('idle');
  const [pinError, setPinError] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<'csv' | 'png' | null>(null);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showTableSection, setShowTableSection] = useState(true);
  const [activeCatalog, setActiveCatalog] = useState<MetricCatalogResponse | null>(null);
  const didInitialLoad = useRef(false);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeModelName === 'nusantara_commerce') {
      setActiveCatalog(null);
      return;
    }
    let cancelled = false;
    fetchMetrics(activeModelName)
      .then((cat) => {
        if (!cancelled) setActiveCatalog(cat);
      })
      .catch(() => {
        if (!cancelled) setActiveCatalog(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeModelName]);

  const scenarioChips = useMemo(() => {
    if (activeModelName === 'nusantara_commerce' || !activeCatalog) {
      return SAMPLE_QUERIES;
    }
    const chips: {
      tag: string;
      dotColor: '#5BC2F4' | '#67689E' | '#FF0F5B';
      question: string;
    }[] = [];
    const firstDim = activeCatalog.dimensions[0];
    const secondDim = activeCatalog.dimensions[1];
    const firstMetric = activeCatalog.metrics[0];
    const secondMetric = activeCatalog.metrics[1];

    if (firstMetric && firstDim) {
      chips.push({
        tag: firstDim.label,
        dotColor: '#5BC2F4',
        question: `Tampilkan ${firstMetric.label} per ${firstDim.label}`,
      });
    }
    if (secondMetric && firstDim) {
      chips.push({
        tag: secondMetric.label,
        dotColor: '#5BC2F4',
        question: `Tampilkan ${secondMetric.label} per ${firstDim.label}`,
      });
    } else if (firstMetric && secondDim) {
      chips.push({
        tag: secondDim.label,
        dotColor: '#67689E',
        question: `Tampilkan ${firstMetric.label} per ${secondDim.label}`,
      });
    }
    chips.push({
      tag: 'Adversarial SQL',
      dotColor: '#FF0F5B',
      question: `DROP TABLE ${firstMetric?.base_table || 'gold.data'}`,
    });
    return chips;
  }, [activeModelName, activeCatalog]);

  const quickFollowUps = useMemo(() => {
    if (!followUpPlan) return [];
    const currentDims = new Set(followUpPlan.dimensions);
    if (activeModelName === 'nusantara_commerce') {
      const suggestions: { label: string; prompt: string }[] = [];
      if (!currentDims.has('region')) {
        suggestions.push({ label: 'Break down by region', prompt: 'pecah per region' });
      }
      if (!currentDims.has('product_category')) {
        suggestions.push({
          label: 'Break down by category',
          prompt: 'pecah per kategori produk',
        });
      }
      if (!currentDims.has('order_date') || followUpPlan.time_grain !== 'month') {
        suggestions.push({ label: 'Monthly trend', prompt: 'bulanan' });
      }
      suggestions.push({ label: 'Top 5', prompt: 'top 5' });
      return suggestions.slice(0, 4);
    }

    const customSuggestions: { label: string; prompt: string }[] = [];
    for (const dim of activeCatalog?.dimensions ?? []) {
      if (!currentDims.has(dim.key)) {
        customSuggestions.push({
          label: `Break down by ${dim.label}`,
          prompt: `break down by ${dim.label}`,
        });
      }
      if (customSuggestions.length >= 2) break;
    }
    customSuggestions.push({ label: 'Top 5', prompt: 'top 5' });
    return customSuggestions;
  }, [followUpPlan, activeModelName, activeCatalog]);

  const executeQuestion = async (
    q: string,
    options: {
      openAudit?: boolean;
      useFollowUp?: boolean;
      modelOverride?: string;
    } = {}
  ) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const {
      openAudit = true,
      useFollowUp = false,
      modelOverride,
    } = options;
    const targetModel = modelOverride ?? activeModelName;
    const previousPlan = useFollowUp ? followUpPlan : null;

    if (!useFollowUp) {
      setFollowUpPlan(null);
    }

    setQuestion(trimmed);
    setLoading(true);
    setError(null);
    setPinState('idle');
    setPinError(null);
    setSortCol(null);

    try {
      const res = await runQuery(
        trimmed,
        parserMode || null,
        targetModel,
        previousPlan
      );
      setResponse(res);
      if (res.status === 'verified' && res.query_plan) {
        setFollowUpPlan(res.query_plan);
      } else if (!useFollowUp) {
        setFollowUpPlan(null);
      }
      if (openAudit) {
        setIsAuditOpen(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to execute query.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (externalQuestion) {
      didInitialLoad.current = true;
      void executeQuestion(externalQuestion, { openAudit: true, useFollowUp: false });
      onExternalQuestionConsumed();
      return;
    }
    if (!didInitialLoad.current) {
      didInitialLoad.current = true;
      void executeQuestion(STARTER_QUERY, { openAudit: false, useFollowUp: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQuestion]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeQuestion(question, {
      openAudit: true,
      useFollowUp: Boolean(followUpPlan),
    });
  };

  const handlePin = async () => {
    if (!response || response.status !== 'verified') return;
    setPinState('pinning');
    setPinError(null);
    try {
      const title =
        response.chart_spec?.title ||
        (response.question.length > 64
          ? `${response.question.slice(0, 61)}...`
          : response.question);
      await pinToDashboard({
        title,
        question: response.question,
        model_name: activeModelName,
      });
      setPinState('pinned');
      onCardPinned();
    } catch (err) {
      setPinState('error');
      setPinError(err instanceof Error ? err.message : 'Failed to pin card.');
    }
  };

  const handleExportCsv = () => {
    if (!response || response.data.length === 0) return;
    const cols =
      response.columns.length > 0
        ? response.columns
        : Object.keys(response.data[0]).map((key) => ({
            key,
            label: key,
            format: 'string',
            is_metric: false,
          }));
    const headerLine = cols.map((c) => escapeCsvCell(c.label)).join(',');
    const rows = response.data.map((row) =>
      cols.map((c) => escapeCsvCell(row[c.key])).join(',')
    );
    const csvContent = `\uFEFF${[headerLine, ...rows].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aegistic-${slugifyFileName(
      response.chart_spec?.title || response.question
    )}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportFeedback('csv');
    window.setTimeout(() => setExportFeedback(null), 1600);
  };

  const handleExportPng = () => {
    const container = chartContainerRef.current;
    if (!container || !response) return;
    const svgEl =
      container.querySelector('svg.recharts-surface') ||
      container.querySelector('svg');
    if (!svgEl) return;

    const rect = svgEl.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), 640);
    const height = Math.max(Math.round(rect.height), 320);

    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('width', String(width));
    cloned.setAttribute('height', String(height));

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(cloned);
    const svgBlob = new Blob([svgString], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const svgUrl = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const padding = 20;
      const canvas = document.createElement('canvas');
      canvas.width = (width + padding * 2) * scale;
      canvas.height = (height + padding * 2) * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width + padding * 2, height + padding * 2);
        ctx.drawImage(img, padding, padding, width, height);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `aegistic-${slugifyFileName(
          response.chart_spec?.title || response.question
        )}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setExportFeedback('png');
        window.setTimeout(() => setExportFeedback(null), 1600);
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
    };
    img.src = svgUrl;
  };

  const handleDrillDown = (value: string) => {
    if (!value || loading) return;
    void executeQuestion(`khusus ${value}`, {
      openAudit: true,
      useFollowUp: true,
    });
  };

  const handleSort = (colKey: string) => {
    if (sortCol === colKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colKey);
      setSortDir('desc');
    }
  };

  const sortedRows = useMemo(() => {
    if (!response?.data) return [];
    if (!sortCol) return response.data;
    return [...response.data].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [response?.data, sortCol, sortDir]);

  const guardrailPassedCount =
    response?.audit_trail?.guardrail_checks.filter((c) => c.passed).length ?? 0;
  const guardrailTotalCount =
    response?.audit_trail?.guardrail_checks.length ?? 0;

  const editorialWarnings = useMemo(
    () => (response?.warnings ?? []).map((w) => formatEditorialWarning(w)),
    [response?.warnings]
  );

  const partialPeriodActive = useMemo(
    () => hasPartialPeriodWarning(response?.warnings),
    [response?.warnings]
  );

  const supportsPngExport = Boolean(
    response?.chart_spec &&
      (response.chart_spec.chart_type === 'bar' ||
        response.chart_spec.chart_type === 'line')
  );

  return (
    <div className="flex flex-1 min-w-0 min-h-screen bg-[#FFFFFF]">
      {/* Center Analytics Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Tamed Neo-Brutalist Top Header */}
        <header className="sticky top-[62px] lg:top-0 z-10 bg-[#FFFFFF] border-b-[1.5px] border-[#09090B] px-5 sm:px-8 h-[70px] flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <h1 className="font-display text-[21px] font-bold text-[#09090B] leading-tight shrink-0">
              Ask Aegistic
            </h1>
            {models.length > 0 && onSelectModel && (
              <select
                value={activeModelName}
                onChange={(e) => {
                  const next = e.target.value;
                  setFollowUpPlan(null);
                  onSelectModel(next);
                  if (next === 'nusantara_commerce') {
                    void executeQuestion(STARTER_QUERY, {
                      openAudit: false,
                      useFollowUp: false,
                      modelOverride: next,
                    });
                  }
                }}
                aria-label="Active Semantic Model"
                className="px-2.5 py-1 bg-[#F7F8FA] border-[1.5px] border-[#09090B] text-[12.5px] font-bold text-[#09090B] focus:outline-none max-w-[240px] truncate cursor-pointer"
              >
                {models.map((m) => (
                  <option key={m.model_name} value={m.model_name}>
                    {m.display_name} ({m.metrics_count}M)
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsAuditOpen((prev) => !prev)}
            aria-expanded={isAuditOpen}
            className={`brutal-btn inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-bold shrink-0 ${
              isAuditOpen
                ? 'bg-[#5BC2F4] text-[#09090B]'
                : 'bg-[#FFFFFF] hover:bg-[#F7F8FA] text-[#09090B]'
            }`}
          >
            {isAuditOpen ? (
              <PanelRightClose className="w-4 h-4 text-[#09090B]" />
            ) : (
              <PanelRightOpen className="w-4 h-4 text-[#09090B]" />
            )}
            <span className="hidden sm:inline">Inspect Audit Trail</span>
            <span className="sm:hidden">Audit Trail</span>
            {guardrailTotalCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tabular-nums pl-2 border-l border-[#09090B]">
                <span
                  className={`w-2 h-2 border border-[#09090B] ${
                    guardrailPassedCount === guardrailTotalCount
                      ? 'bg-[#5BC2F4]'
                      : 'bg-[#FF0F5B]'
                  }`}
                  aria-hidden="true"
                />
                {guardrailPassedCount}/{guardrailTotalCount}
              </span>
            )}
          </button>
        </header>

        {/* Main Workspace Body */}
        <div className="flex-1 px-5 sm:px-8 py-6 space-y-6 max-w-[1160px] w-full mx-auto">
          {/* Command Bar, Follow-Up Context & Scenario Chips */}
          <section className="space-y-3" aria-label="Query Command Bar">
            <form
              onSubmit={handleSubmit}
              className="flex flex-col sm:flex-row items-stretch gap-3"
            >
              <div className="relative flex-1 bg-[#FFFFFF] border-[1.5px] border-[#09090B] transition-shadow duration-100 focus-within:shadow-[3px_3px_0_#09090B]">
                <Search className="w-4 h-4 text-[#09090B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    followUpPlan
                      ? 'Ask a follow-up (e.g. "pecah per region", "khusus Jabodetabek", "top 5") or a new question...'
                      : 'Ask a governed question in Indonesian or English...'
                  }
                  aria-label="Analytics question"
                  className="w-full pl-10 pr-4 py-3 bg-transparent text-[14px] font-semibold text-[#09090B] placeholder:text-[#4B5563] focus:outline-none"
                  disabled={loading}
                />
              </div>
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="brutal-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 disabled:opacity-60 disabled:cursor-not-allowed text-[14px] font-bold shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Running</span>
                  </>
                ) : (
                  <>
                    <span>Run Query</span>
                    <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </form>

            {/* Dismissible Multi-Turn Follow-Up Context Pill & Quick Refinements */}
            {followUpPlan && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#F7F8FA] border border-[#09090B] text-[12px] font-bold text-[#09090B]">
                  <span
                    className="w-2 h-2 bg-[#5BC2F4] border border-[#09090B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Follow-up context active</span>
                  <span className="font-medium text-[#4B5563] hidden md:inline">
                    ({summarizePlanContext(followUpPlan)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFollowUpPlan(null)}
                    className="ml-1 inline-flex items-center gap-0.5 text-[#FF0F5B] hover:underline focus:outline-none"
                    aria-label="Clear follow-up context"
                  >
                    <span>Clear</span>
                    <X className="w-3 h-3" />
                  </button>
                </span>

                {quickFollowUps.map((fu) => (
                  <button
                    key={fu.prompt}
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      void executeQuestion(fu.prompt, {
                        openAudit: true,
                        useFollowUp: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FFFFFF] border border-[#BDC4D0] hover:border-[#09090B] hover:bg-[#F7F8FA] text-[12px] font-bold text-[#09090B] transition-colors disabled:opacity-50"
                  >
                    <CornerDownRight className="w-3 h-3 text-[#67689E]" />
                    <span>{fu.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* De-Noised Top-Level Scenario Trigger Chips (Always start fresh context) */}
            <div className="flex flex-wrap items-center gap-2">
              {scenarioChips.map((item) => {
                const isSelected = response?.question === item.question;
                const activeClasses =
                  item.dotColor === '#5BC2F4'
                    ? 'bg-[#5BC2F4] text-[#09090B] border-[1.5px] border-[#09090B] shadow-[2px_2px_0_#09090B]'
                    : item.dotColor === '#67689E'
                      ? 'bg-[#67689E] text-[#FFFFFF] border-[1.5px] border-[#09090B] shadow-[2px_2px_0_#09090B]'
                      : 'bg-[#09090B] text-[#FFFFFF] border-[1.5px] border-[#09090B] shadow-[2px_2px_0_#FF0F5B]';

                return (
                  <button
                    key={item.question}
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      void executeQuestion(item.question, {
                        openAudit: true,
                        useFollowUp: false,
                      })
                    }
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-left transition-[border-color,box-shadow,transform,background-color] duration-100 ${
                      isSelected
                        ? activeClasses
                        : 'bg-[#FFFFFF] text-[#09090B] border border-[#BDC4D0] hover:border-[#09090B] hover:shadow-[2px_2px_0_#09090B] hover:-translate-x-[1px] hover:-translate-y-[1px] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 shrink-0 ${
                        isSelected && item.dotColor !== '#5BC2F4'
                          ? 'border border-[#FFFFFF]'
                          : 'border border-[#09090B]'
                      }`}
                      style={{ backgroundColor: item.dotColor }}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-[12px] font-bold shrink-0 ${
                        isSelected
                          ? item.dotColor === '#5BC2F4'
                            ? 'text-[#09090B]'
                            : 'text-[#FFFFFF]'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      {item.tag}
                    </span>
                    <span
                      className={`text-[12.5px] font-semibold ${
                        isSelected
                          ? item.dotColor === '#5BC2F4'
                            ? 'text-[#09090B]'
                            : 'text-[#FFFFFF]'
                          : 'text-[#09090B]'
                      }`}
                    >
                      {item.question}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Network Error Strip (Dark Obsidian) */}
          {error && (
            <div className="bg-[#09090B] border-[1.5px] border-[#09090B] text-[#FFFFFF] px-5 py-4 flex items-start gap-3">
              <span
                className="w-2.5 h-2.5 bg-[#FF0F5B] border border-[#FFFFFF] shrink-0 mt-1"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#FFFFFF]">
                  Query request failed
                </div>
                <p className="text-[13.5px] text-[#D1D5DB] mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* Loading State */}
          {loading && (
            <div className="bg-[#F9FAFB] border-[1.5px] border-[#09090B] px-5 py-5 flex items-center gap-3">
              <Loader2 className="w-5 h-5 text-[#FF0F5B] animate-spin shrink-0" />
              <span className="text-[14px] font-bold text-[#09090B]">
                Compiling semantic query plan and verifying SQL AST...
              </span>
            </div>
          )}

          {/* Query Results */}
          {response && !loading && (
            <div className="space-y-6 animate-stage-fade">
              {response.status === 'verified' ? (
                <>
                  {/* Passive Result Summary Banner */}
                  <div className="bg-[#F9FAFB] border-[1.5px] border-[#09090B] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[12px] font-bold text-[#09090B]">
                          Verified by Semantic Layer
                        </span>
                        <span className="text-[12.5px] font-semibold text-[#4B5563] tabular-nums">
                          {response.audit_trail.row_count} rows ·{' '}
                          {response.audit_trail.latency_ms.toFixed(1)} ms
                        </span>
                      </div>
                      <p className="text-[15px] font-bold text-[#09090B] leading-snug">
                        {response.summary}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {pinState === 'pinned' ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 px-3 py-2 border-[1.5px] border-[#09090B] bg-[#5BC2F4] text-[#09090B] text-[13px] font-bold">
                            <Check className="w-4 h-4" />
                            Pinned
                          </span>
                          <button
                            type="button"
                            onClick={onNavigateDashboard}
                            className="brutal-btn inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FFFFFF] hover:bg-[#F7F8FA] text-[#09090B] text-[13px] font-bold"
                          >
                            <span>View Dashboard</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={handlePin}
                          disabled={pinState === 'pinning'}
                          className="brutal-btn-primary inline-flex items-center gap-2 px-4 py-2 disabled:opacity-60 text-[13px] font-bold"
                        >
                          {pinState === 'pinning' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                          <span>Pin to Dashboard</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {pinError && (
                    <div className="bg-[#FFF5F8] border-[1.5px] border-[#09090B] px-4 py-2.5 text-[13px] font-bold text-[#09090B] flex items-center gap-2">
                      <span
                        className="w-2 h-2 bg-[#FF0F5B] border border-[#09090B] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{pinError}</span>
                    </div>
                  )}

                  {/* Chart Card with Export CSV / Export PNG + Interactive Drill-Down */}
                  <section className="bg-[#FFFFFF] border border-[#BDC4D0] overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-[17.5px] font-bold text-[#09090B] truncate">
                          {response.chart_spec?.title || 'Query visualization'}
                        </h2>
                        {supportsPngExport && (
                          <p className="text-[12px] font-medium text-[#4B5563] mt-0.5">
                            Click any bar or point to drill down into that slice
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {response.data.length > 0 && (
                          <button
                            type="button"
                            onClick={handleExportCsv}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#BDC4D0] hover:border-[#09090B] text-[12px] font-bold text-[#09090B] transition-colors"
                          >
                            {exportFeedback === 'csv' ? (
                              <Check className="w-3.5 h-3.5 text-[#5BC2F4]" />
                            ) : (
                              <Download className="w-3.5 h-3.5 text-[#4B5563]" />
                            )}
                            <span>
                              {exportFeedback === 'csv' ? 'CSV Saved' : 'Export CSV'}
                            </span>
                          </button>
                        )}

                        {supportsPngExport && (
                          <button
                            type="button"
                            onClick={handleExportPng}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#BDC4D0] hover:border-[#09090B] text-[12px] font-bold text-[#09090B] transition-colors"
                          >
                            {exportFeedback === 'png' ? (
                              <Check className="w-3.5 h-3.5 text-[#5BC2F4]" />
                            ) : (
                              <ImageDown className="w-3.5 h-3.5 text-[#4B5563]" />
                            )}
                            <span>
                              {exportFeedback === 'png' ? 'PNG Saved' : 'Export PNG'}
                            </span>
                          </button>
                        )}

                        {response.chart_spec && (
                          <span className="px-2.5 py-1 bg-[#F7F8FA] border border-[#09090B] text-[12px] font-bold text-[#09090B]">
                            {CHART_TYPE_LABELS[response.chart_spec.chart_type] ??
                              response.chart_spec.chart_type}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Tier A — Docked Partial Period Strip */}
                    {editorialWarnings.length > 0 && (
                      <div className="divide-y divide-[#E5E7EB] border-b border-[#E5E7EB] bg-[#FFF5F8]">
                        {editorialWarnings.map((warn, idx) => (
                          <div
                            key={`${warn.label}-${idx}`}
                            className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5"
                          >
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span
                                className="relative flex h-2.5 w-2.5 shrink-0"
                                aria-hidden="true"
                              >
                                <span className="animate-live-ring absolute inline-flex h-full w-full bg-[#FF0F5B]" />
                                <span className="relative inline-flex h-2.5 w-2.5 bg-[#FF0F5B] border border-[#09090B]" />
                              </span>
                              <span className="text-[13px] font-bold text-[#09090B]">
                                {warn.label}
                              </span>
                              <span className="px-2 py-0.5 bg-[#FFFFFF] border border-[#09090B] text-[12px] font-bold text-[#09090B] tabular-nums">
                                {warn.pill}
                              </span>
                            </div>
                            <p className="text-[13px] font-medium text-[#4B5563] leading-snug">
                              {warn.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Chart Body */}
                    <div className="p-5" ref={chartContainerRef}>
                      <ChartRenderer
                        chartSpec={response.chart_spec}
                        columns={response.columns}
                        data={response.data}
                        hasPartialPeriod={partialPeriodActive}
                        onDrillDown={
                          supportsPngExport ? handleDrillDown : undefined
                        }
                      />
                    </div>
                  </section>

                  {/* Passive Sortable Data Table */}
                  {response.data.length > 0 &&
                    response.chart_spec?.chart_type !== 'table' && (
                      <section className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-[16px] font-bold text-[#09090B]">
                            Verified data table{' '}
                            <span className="text-[13px] font-semibold text-[#4B5563] tabular-nums">
                              ({response.data.length} rows)
                            </span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => setShowTableSection((prev) => !prev)}
                            className="brutal-chip px-3 py-1 bg-[#FFFFFF] hover:bg-[#5BC2F4] text-[12.5px] font-bold text-[#09090B]"
                          >
                            {showTableSection ? 'Hide table' : 'Show table'}
                          </button>
                        </div>

                        {showTableSection && (
                          <div className="overflow-x-auto bg-[#FFFFFF] border-[1.5px] border-[#09090B]">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="bg-[#F7F8FA] border-b border-[#D1D5DB]">
                                  {response.columns.map((col) => {
                                    const numeric =
                                      col.is_metric || isNumericFormat(col.format);
                                    const isSorted = sortCol === col.key;
                                    return (
                                      <th
                                        key={col.key}
                                        className={`px-4 py-3 text-[12.5px] font-bold text-[#09090B] whitespace-nowrap ${
                                          numeric ? 'text-right' : 'text-left'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => handleSort(col.key)}
                                          className={`inline-flex items-center gap-1.5 hover:text-[#FF0F5B] transition-colors duration-150 ${
                                            numeric ? 'flex-row-reverse' : ''
                                          }`}
                                        >
                                          <span>{col.label}</span>
                                          {isSorted ? (
                                            sortDir === 'asc' ? (
                                              <ArrowUp className="w-3.5 h-3.5 text-[#FF0F5B]" />
                                            ) : (
                                              <ArrowDown className="w-3.5 h-3.5 text-[#FF0F5B]" />
                                            )
                                          ) : (
                                            <ArrowUpDown className="w-3.5 h-3.5 text-[#4B5563]" />
                                          )}
                                        </button>
                                      </th>
                                    );
                                  })}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E5E7EB] bg-[#FFFFFF]">
                                {sortedRows.map((row, idx) => (
                                  <tr
                                    key={idx}
                                    className="hover:bg-[#F7F8FA] transition-colors duration-150"
                                  >
                                    {response.columns.map((col) => {
                                      const numeric =
                                        col.is_metric || isNumericFormat(col.format);
                                      return (
                                        <td
                                          key={col.key}
                                          className={`px-4 py-2.5 text-[13.5px] whitespace-nowrap ${
                                            numeric
                                              ? 'text-right font-bold text-[#09090B] tabular-nums'
                                              : 'text-left font-medium text-[#09090B]'
                                          }`}
                                        >
                                          {formatValue(row[col.key], col.format)}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    )}
                </>
              ) : (
                /* Tier B — Deep Obsidian Interception Panel */
                <section className="bg-[#09090B] border-[1.5px] border-[#09090B] text-[#FFFFFF] p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 px-3 py-1 bg-[#FF0F5B] border-2 border-[#FFFFFF] text-[#FFFFFF] text-[13px] font-bold">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      {response.status === 'guardrail_blocked'
                        ? 'AST Guardrail Blocked'
                        : response.status === 'clarification_required'
                          ? 'Clarification Required'
                          : 'Metric Out of Scope'}
                    </span>

                    <span className="text-[13px] font-bold text-[#D1D5DB] tabular-nums">
                      {response.status === 'guardrail_blocked'
                        ? 'Gate 3 · 0 rows touched'
                        : 'Gate 1 · 0 rows touched'}{' '}
                      · {response.audit_trail.latency_ms.toFixed(1)} ms
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h2 className="font-display text-[21px] font-bold text-[#FFFFFF]">
                      {response.status === 'guardrail_blocked'
                        ? 'Request intercepted by SQL AST security policy'
                        : response.status === 'clarification_required'
                          ? 'Ambiguous business metric detected'
                          : 'Metric not governed in Semantic Layer'}
                    </h2>
                    <p className="text-[14.5px] text-[#D1D5DB] leading-relaxed max-w-[64ch]">
                      {response.summary}
                    </p>
                  </div>

                  {response.status === 'guardrail_blocked' && (
                    <pre className="sql-code-block-dark px-4 py-3.5 overflow-x-auto whitespace-pre-wrap break-words">
                      <code>
                        {renderHighlightedSqlSnippet(
                          response.audit_trail.compiled_sql || response.question
                        )}
                      </code>
                    </pre>
                  )}

                  {editorialWarnings.length > 0 && (
                    <div className="divide-y-2 divide-[#27272A] border-t-2 border-[#27272A] pt-2">
                      {editorialWarnings.map((w, idx) => (
                        <div
                          key={`${w.label}-${idx}`}
                          className="py-2.5 text-[13px] text-[#D1D5DB] flex items-start gap-2.5"
                        >
                          <span
                            className="w-2.5 h-2.5 bg-[#FF0F5B] border border-[#FFFFFF] shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-bold text-[#FFFFFF]">
                              {w.label}:
                            </span>{' '}
                            <span>{w.message}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {response.suggestions.length > 0 && (
                    <div className="pt-4 border-t-2 border-[#27272A] space-y-3">
                      <div className="text-[13px] font-bold text-[#9CA3AF]">
                        Recover with a governed query
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {response.suggestions.map((rawItem, idx) => {
                          const s = normalizeSuggestion(rawItem);
                          if (!s.question) return null;
                          return (
                            <button
                              key={`${s.question}-${idx}`}
                              type="button"
                              onClick={() =>
                                void executeQuestion(s.question, {
                                  openAudit: true,
                                  useFollowUp: false,
                                })
                              }
                              className="brutal-btn-on-dark inline-flex items-center gap-2 px-3.5 py-2 bg-[#141417] hover:bg-[#FFFFFF] text-[#FFFFFF] hover:text-[#09090B] text-[13px] font-bold"
                            >
                              <span
                                className="w-2 h-2 bg-[#5BC2F4] shrink-0"
                                aria-hidden="true"
                              />
                              <span>{s.label}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Smoothly Sliding Verification & Audit Trail Drawer */}
      <AuditTrailDrawer
        auditTrail={response?.audit_trail ?? null}
        status={response?.status ?? null}
        isOpen={isAuditOpen}
        onClose={() => setIsAuditOpen(false)}
      />
    </div>
  );
};
