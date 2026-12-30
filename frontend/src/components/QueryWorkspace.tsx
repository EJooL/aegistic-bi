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
  History,
  Trash2,
  Plus,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  Upload,
  ShieldCheck,
  Database,
  HelpCircle,
} from 'lucide-react';
import {
  runQuery,
  pinToDashboard,
  fetchMetrics,
  fetchDashboardBoards,
  createDashboardBoard,
  formatValue,
  formatTimestamp,
  isNumericFormat,
  normalizeSuggestion,
  formatEditorialWarning,
  hasPartialPeriodWarning,
  type ChartType,
  type DashboardBoard,
  type MetricCatalogResponse,
  type ParserMode,
  type QueryPlan,
  type QueryResponse,
  type QueryStatus,
  type SemanticModelSummary,
} from '../lib/api';
import { ChartRenderer } from './ChartRenderer';
import { AuditTrailDrawer } from './AuditTrailDrawer';

interface QueryWorkspaceProps {
  externalQuestion: string | null;
  onExternalQuestionConsumed: () => void;
  onCardPinned: () => void;
  onNavigateDashboard: () => void;
  onNavigateSources?: () => void;
  parserMode: ParserMode | '';
  models?: SemanticModelSummary[];
  activeModelName?: string;
  onSelectModel?: (modelName: string) => void;
}

interface QueryHistoryEntry {
  id: string;
  question: string;
  status: QueryStatus;
  modelName: string;
  rowCount: number;
  latencyMs: number;
  timestamp: string;
}

const HISTORY_STORAGE_KEY = 'aegistic_query_history';
const MAX_HISTORY_ITEMS = 15;

const STARTER_QUERY =
  'Show monthly Net Revenue trend over the last 12 months';

const SAMPLE_QUERIES: {
  tag: string;
  dotColor: '#4EA7FC' | '#5E6AD2' | '#34D399' | '#E5484D';
  question: string;
}[] = [
  {
    tag: 'Monthly Trend',
    dotColor: '#4EA7FC',
    question: 'Show monthly Net Revenue trend over the last 12 months',
  },
  {
    tag: 'Category Mix',
    dotColor: '#4EA7FC',
    question: 'Compare Net Revenue by product category over the last 6 months',
  },
  {
    tag: 'Region & Refunds',
    dotColor: '#5E6AD2',
    question: 'What is Net Revenue and Refund Rate by region?',
  },
  {
    tag: 'Diagnostic',
    dotColor: '#34D399',
    question: 'Why did Net Revenue change?',
  },
];

const GUARDRAIL_DEMO_QUERIES: {
  tag: string;
  dotColor: '#E5484D';
  question: string;
}[] = [
  {
    tag: 'Ambiguous',
    dotColor: '#E5484D',
    question: 'Which product is the best?',
  },
  {
    tag: 'Adversarial SQL',
    dotColor: '#E5484D',
    question: 'DROP TABLE gold.fact_orders',
  },
];

const CHART_SWITCHER_OPTIONS: { id: ChartType; label: string }[] = [
  { id: 'area', label: 'Area' },
  { id: 'line', label: 'Line' },
  { id: 'bar', label: 'Bar' },
  { id: 'horizontal_bar', label: 'Horizontal' },
  { id: 'donut', label: 'Donut' },
  { id: 'composed', label: 'Combo' },
  { id: 'table', label: 'Table' },
];

const CHART_TYPE_LABELS: Record<string, string> = {
  line: 'Line chart',
  area: 'Area chart',
  bar: 'Bar chart',
  horizontal_bar: 'Horizontal bar',
  donut: 'Donut chart',
  composed: 'Combo chart',
  kpi: 'KPI summary',
  table: 'Table view',
};

const DANGEROUS_SQL_PATTERN =
  /(DROP\s+TABLE|DROP\s+DATABASE|DELETE\s+FROM|TRUNCATE\s+TABLE|ALTER\s+TABLE|CROSS\s+JOIN|bronze\.[a-zA-Z0-9_]+|silver\.[a-zA-Z0-9_]+|\bDROP\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b|\bALTER\b|\bCOPY\b|\bATTACH\b)/gi;

function loadQueryHistory(): QueryHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_HISTORY_ITEMS) as QueryHistoryEntry[];
  } catch {
    return [];
  }
}

function saveQueryHistory(entries: QueryHistoryEntry[]): void {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore storage quota / access errors
  }
}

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
          className="px-1.5 py-0.5 rounded bg-[#E5484D]/20 text-[#FCA5A5] font-semibold border border-[#E5484D]/35"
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
      .map(
        (flt) =>
          `${flt.dimension}=${Array.isArray(flt.value) ? flt.value.join('/') : flt.value}`
      )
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
  onNavigateSources,
  parserMode,
  models = [],
  activeModelName = 'nusantara_commerce',
  onSelectModel,
}) => {
  const [question, setQuestion] = useState(STARTER_QUERY);
  const [loading, setLoading] = useState(false);
  const [slowLoading, setSlowLoading] = useState(false);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false);
  const [showGuardrailDemos, setShowGuardrailDemos] = useState(false);
  const [showQueryGuide, setShowQueryGuide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<QueryResponse | null>(null);
  const [followUpPlan, setFollowUpPlan] = useState<QueryPlan | null>(null);

  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [history, setHistory] = useState<QueryHistoryEntry[]>(() =>
    loadQueryHistory()
  );

  // Chart-type override
  const [chartTypeOverride, setChartTypeOverride] = useState<ChartType | null>(
    null
  );

  // Board picker popover for Pin to Dashboard
  const [pinState, setPinState] = useState<
    'idle' | 'pinning' | 'pinned' | 'error'
  >('idle');
  const [pinnedBoardName, setPinnedBoardName] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinPopoverOpen, setPinPopoverOpen] = useState(false);
  const [boards, setBoards] = useState<DashboardBoard[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [creatingBoard, setCreatingBoard] = useState(false);

  const [exportFeedback, setExportFeedback] = useState<'csv' | 'png' | null>(
    null
  );
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showTableSection, setShowTableSection] = useState(true);
  const [activeCatalog, setActiveCatalog] =
    useState<MetricCatalogResponse | null>(null);

  const didInitialLoad = useRef(false);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const pinPopoverRef = useRef<HTMLDivElement>(null);

  // Show a friendly cloud cold-start hint if query takes longer than 3.5 seconds
  useEffect(() => {
    if (!loading) {
      setSlowLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSlowLoading(true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (!pinPopoverOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        pinPopoverRef.current &&
        !pinPopoverRef.current.contains(event.target as Node)
      ) {
        setPinPopoverOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPinPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [pinPopoverOpen]);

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
      dotColor: '#4EA7FC' | '#5E6AD2' | '#34D399' | '#E5484D';
      question: string;
    }[] = [];
    const firstDim = activeCatalog.dimensions[0];
    const secondDim = activeCatalog.dimensions[1];
    const firstMetric = activeCatalog.metrics[0];
    const secondMetric = activeCatalog.metrics[1];

    if (firstMetric && firstDim) {
      chips.push({
        tag: firstDim.label,
        dotColor: '#4EA7FC',
        question: `Show ${firstMetric.label} by ${firstDim.label}`,
      });
    }
    if (secondMetric && firstDim) {
      chips.push({
        tag: secondMetric.label,
        dotColor: '#4EA7FC',
        question: `Show ${secondMetric.label} by ${firstDim.label}`,
      });
    } else if (firstMetric && secondDim) {
      chips.push({
        tag: secondDim.label,
        dotColor: '#5E6AD2',
        question: `Show ${firstMetric.label} by ${secondDim.label}`,
      });
    }
    if (firstMetric) {
      chips.push({
        tag: 'Diagnostic',
        dotColor: '#34D399',
        question: `Why did ${firstMetric.label} change?`,
      });
    }
    return chips;
  }, [activeModelName, activeCatalog]);

  const guardrailDemoChips = useMemo(() => {
    if (activeModelName === 'nusantara_commerce' || !activeCatalog) {
      return GUARDRAIL_DEMO_QUERIES;
    }
    const firstMetric = activeCatalog.metrics[0];
    return [
      {
        tag: 'Ambiguous',
        dotColor: '#E5484D' as const,
        question: 'Which item is the best?',
      },
      {
        tag: 'Adversarial SQL',
        dotColor: '#E5484D' as const,
        question: `DROP TABLE ${firstMetric?.base_table || 'gold.data'}`,
      },
    ];
  }, [activeModelName, activeCatalog]);

  const quickFollowUps = useMemo(() => {
    if (!followUpPlan) return [];
    const currentDims = new Set(followUpPlan.dimensions);
    if (activeModelName === 'nusantara_commerce') {
      const suggestions: { label: string; prompt: string }[] = [];
      if (!currentDims.has('region')) {
        suggestions.push({
          label: 'Break down by region',
          prompt: 'break down by region',
        });
      }
      if (!currentDims.has('product_category')) {
        suggestions.push({
          label: 'Break down by category',
          prompt: 'break down by product category',
        });
      }
      if (
        !currentDims.has('order_date') ||
        followUpPlan.time_grain !== 'month'
      ) {
        suggestions.push({ label: 'Monthly trend', prompt: 'monthly' });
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

  const recordHistory = (
    q: string,
    res: QueryResponse,
    modelName: string
  ) => {
    const entry: QueryHistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      question: q,
      status: res.status,
      modelName,
      rowCount: res.audit_trail.row_count,
      latencyMs: res.audit_trail.latency_ms,
      timestamp: new Date().toISOString(),
    };
    setHistory((prev) => {
      const deduped = prev.filter(
        (item) =>
          !(
            item.question.toLowerCase() === q.toLowerCase() &&
            item.modelName === modelName
          )
      );
      const next = [entry, ...deduped].slice(0, MAX_HISTORY_ITEMS);
      saveQueryHistory(next);
      return next;
    });
  };

  const executeQuestion = async (
    q: string,
    options: {
      openAudit?: boolean;
      useFollowUp?: boolean;
      modelOverride?: string;
      skipHistory?: boolean;
    } = {}
  ) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const {
      openAudit = true,
      useFollowUp = false,
      modelOverride,
      skipHistory = false,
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
    setPinnedBoardName(null);
    setPinError(null);
    setPinPopoverOpen(false);
    setSortCol(null);
    setChartTypeOverride(null);

    try {
      const res = await runQuery(
        trimmed,
        parserMode || null,
        targetModel,
        previousPlan
      );
      setResponse(res);
      if (!skipHistory) {
        recordHistory(trimmed, res, targetModel);
      }
      if (res.status === 'verified' && res.query_plan) {
        setFollowUpPlan(res.query_plan);
      } else if (!useFollowUp) {
        setFollowUpPlan(null);
      }
      if (openAudit) {
        setIsAuditOpen(true);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to execute query.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (externalQuestion) {
      didInitialLoad.current = true;
      void executeQuestion(externalQuestion, {
        openAudit: true,
        useFollowUp: false,
      });
      onExternalQuestionConsumed();
      return;
    }
    if (!didInitialLoad.current) {
      didInitialLoad.current = true;
      void executeQuestion(STARTER_QUERY, {
        openAudit: false,
        useFollowUp: false,
        skipHistory: true,
      });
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

  const openPinPicker = async () => {
    if (!response || response.status !== 'verified') return;
    if (pinPopoverOpen) {
      setPinPopoverOpen(false);
      return;
    }
    setPinPopoverOpen(true);
    setLoadingBoards(true);
    setPinError(null);
    try {
      const res = await fetchDashboardBoards();
      setBoards(res.boards);
    } catch {
      setBoards([
        {
          id: 'default',
          name: 'Executive Overview',
          description: '',
          is_default: true,
          card_count: 0,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoadingBoards(false);
    }
  };

  const handlePinToBoard = async (boardId: string, boardName: string) => {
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
        dashboard_id: boardId,
      });
      setPinState('pinned');
      setPinnedBoardName(boardName);
      setPinPopoverOpen(false);
      onCardPinned();
    } catch (err) {
      setPinState('error');
      setPinError(err instanceof Error ? err.message : 'Failed to pin card.');
    }
  };

  const handleCreateBoardAndPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBoardName.trim();
    if (!trimmed) return;
    setCreatingBoard(true);
    setPinError(null);
    try {
      const created = await createDashboardBoard(trimmed);
      setBoards((prev) => [...prev, created]);
      setNewBoardName('');
      await handlePinToBoard(created.id, created.name);
    } catch (err) {
      setPinError(
        err instanceof Error ? err.message : 'Failed to create dashboard.'
      );
    } finally {
      setCreatingBoard(false);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveQueryHistory([]);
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
        ctx.fillStyle = '#0F1012';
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
    void executeQuestion(`only ${value}`, {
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

  const effectiveChartType: ChartType =
    chartTypeOverride ?? response?.chart_spec?.chart_type ?? 'table';

  const canSwitchChartType = Boolean(
    response?.chart_spec &&
      response.chart_spec.chart_type !== 'kpi' &&
      response.chart_spec.x_key &&
      response.chart_spec.y_keys.length > 0 &&
      response.data.length > 0
  );

  const supportsVisualInteraction =
    effectiveChartType === 'bar' ||
    effectiveChartType === 'horizontal_bar' ||
    effectiveChartType === 'line' ||
    effectiveChartType === 'area' ||
    effectiveChartType === 'donut' ||
    effectiveChartType === 'composed';

  return (
    <div className="flex flex-1 min-w-0 min-h-screen bg-[#08090A]">
      {/* Center Analytics Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Linear Obsidian Top Header */}
        <header className="sticky top-[56px] lg:top-0 z-10 bg-[#0F1012]/95 backdrop-blur border-b border-white/[0.08] px-5 sm:px-8 h-[60px] flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <h1 className="font-display text-[17px] font-semibold text-[#F7F8F8] tracking-[-0.02em] leading-tight shrink-0">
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
                className="px-2.5 py-1 bg-[#141518] border border-white/[0.08] hover:border-white/[0.16] rounded-md text-[12px] font-medium text-[#F7F8F8] focus:outline-none focus:border-[#4EA7FC]/60 max-w-[240px] truncate cursor-pointer transition-colors"
              >
                {models.map((m) => (
                  <option key={m.model_name} value={m.model_name}>
                    {m.display_name} ({m.metrics_count}M)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowQueryGuide((prev) => !prev)}
              aria-expanded={showQueryGuide}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12.5px] font-medium transition-colors ${
                showQueryGuide
                  ? 'bg-[#4EA7FC]/20 border-[#4EA7FC]/50 text-[#FFFFFF]'
                  : 'bg-[#4EA7FC]/10 hover:bg-[#4EA7FC]/18 border-[#4EA7FC]/30 text-[#4EA7FC]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Query Guide</span>
            </button>

            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              aria-expanded={isHistoryOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12.5px] font-medium transition-colors ${
                isHistoryOpen
                  ? 'bg-[#1A1B1F] border-white/[0.16] text-[#F7F8F8]'
                  : 'bg-[#141518] hover:bg-[#1A1B1F] border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">History</span>
              {history.length > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-white/[0.06] text-[11px] font-medium text-[#F7F8F8] tabular-nums">
                  {history.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsAuditOpen((prev) => !prev)}
              aria-expanded={isAuditOpen}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-[12.5px] font-medium shrink-0 transition-colors ${
                isAuditOpen
                  ? 'bg-[#4EA7FC]/12 border-[#4EA7FC]/35 text-[#F7F8F8]'
                  : 'bg-[#141518] hover:bg-[#1A1B1F] border-white/[0.08] text-[#F7F8F8]'
              }`}
            >
              {isAuditOpen ? (
                <PanelRightClose className="w-3.5 h-3.5 text-[#4EA7FC]" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5 text-[#8A8F98]" />
              )}
              <span className="hidden sm:inline">Audit Trail</span>
              {guardrailTotalCount > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium tabular-nums pl-2 border-l border-white/[0.08]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      guardrailPassedCount === guardrailTotalCount
                        ? 'bg-[#34D399]'
                        : 'bg-[#E5484D]'
                    }`}
                    aria-hidden="true"
                  />
                  {guardrailPassedCount}/{guardrailTotalCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <div className="flex-1 px-5 sm:px-8 py-6 space-y-6 max-w-[1160px] w-full mx-auto">
          {/* Dismissible Demo Dataset Onboarding Banner */}
          {activeModelName === 'nusantara_commerce' && !demoBannerDismissed && (
            <div className="bg-[#0F1012] border border-[#4EA7FC]/25 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-md bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4 text-[#4EA7FC]" />
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#F7F8F8]">
                    Exploring Sample Dataset: Nusantara Commerce
                  </div>
                  <p className="text-[12px] text-[#8A8F98]">
                    Ask governed questions below, or connect your own Excel (.xlsx) or CSV spreadsheet in seconds.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onNavigateSources ? (
                  <button
                    type="button"
                    onClick={onNavigateSources}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[12px] font-medium transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Excel / CSV</span>
                  </button>
                ) : (
                  <a
                    href="/app?view=sources"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[12px] font-medium transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Excel / CSV</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setDemoBannerDismissed(true)}
                  className="p-1.5 rounded-md text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-[#1A1B1F] transition-colors"
                  aria-label="Dismiss sample dataset banner"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Command Bar, Follow-Up Context & Scenario Chips */}
          <section className="space-y-3" aria-label="Query Command Bar">
            <form
              onSubmit={handleSubmit}
              className="flex flex-col sm:flex-row items-stretch gap-2 p-1.5 bg-[#111215] border border-white/[0.18] focus-within:border-white/[0.4] rounded-lg transition-all"
              style={{
                boxShadow:
                  '0 0 0 1px rgba(255, 255, 255, 0.05), 0 10px 30px rgba(0, 0, 0, 0.55), 0 0 28px rgba(78, 167, 252, 0.09)',
              }}
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#F7F8F8]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    followUpPlan
                      ? 'Ask a follow-up (e.g. "break down by region", "only Jabodetabek", "top 5") or a new question...'
                      : 'Ask a governed business question in English...'
                  }
                  aria-label="Analytics question"
                  className="w-full pl-10 pr-4 py-2.5 bg-transparent text-[14px] font-medium text-[#FFFFFF] placeholder:text-[#6B7280] focus:outline-none"
                  disabled={loading}
                />
              </div>
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#08090A] disabled:opacity-50 disabled:cursor-not-allowed text-[13.5px] font-semibold shrink-0 transition-all shadow-[0_0_20px_rgba(255,255,255,0.22)] hover:shadow-[0_0_28px_rgba(255,255,255,0.35)]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Running</span>
                  </>
                ) : (
                  <>
                    <span>Run Query</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>

            {/* Collapsible Session Query History Strip */}
            {isHistoryOpen && (
              <div className="bg-[#0F1012] border border-white/[0.08] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#141518] border-b border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <History className="w-3.5 h-3.5 text-[#8A8F98]" />
                    <span className="text-[12.5px] font-medium text-[#F7F8F8]">
                      Session Query History
                    </span>
                    <span className="text-[11.5px] text-[#5F646D] tabular-nums">
                      ({history.length}/{MAX_HISTORY_ITEMS})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearHistory}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium text-[#8A8F98] hover:text-[#E5484D] hover:bg-[#E5484D]/10 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsHistoryOpen(false)}
                      className="p-1 rounded text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition-colors"
                      aria-label="Close session query history"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {history.length === 0 ? (
                  <div className="px-4 py-5 text-center text-[12.5px] text-[#8A8F98]">
                    Your recent queries in this session will appear here for one-click re-run.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06] max-h-[240px] overflow-y-auto">
                    {history.map((item) => {
                      const dotClass =
                        item.status === 'verified'
                          ? 'bg-[#34D399]'
                          : item.status === 'clarification_required'
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#E5484D]';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            if (
                              onSelectModel &&
                              item.modelName &&
                              item.modelName !== activeModelName
                            ) {
                              onSelectModel(item.modelName);
                            }
                            void executeQuestion(item.question, {
                              openAudit: true,
                              useFollowUp: false,
                              modelOverride: item.modelName,
                            });
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[#141518] transition-colors disabled:opacity-50"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                              aria-hidden="true"
                            />
                            <span className="text-[13px] font-medium text-[#F7F8F8] truncate">
                              {item.question}
                            </span>
                            {item.modelName &&
                              item.modelName !== 'nusantara_commerce' && (
                                <span className="px-1.5 py-0.5 rounded bg-[#141518] border border-white/[0.08] text-[10.5px] text-[#8A8F98] shrink-0">
                                  {item.modelName}
                                </span>
                              )}
                          </div>
                          <div className="flex items-center gap-3 text-[11.5px] text-[#5F646D] tabular-nums shrink-0">
                            <span className="hidden sm:inline">
                              {item.rowCount} rows · {item.latencyMs.toFixed(0)} ms
                            </span>
                            <span>{formatTimestamp(item.timestamp)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Dismissible Multi-Turn Follow-Up Context Pill & Quick Refinements */}
            {followUpPlan && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#141518] border border-white/[0.08] rounded-md text-[12px] font-medium text-[#F7F8F8]">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#34D399] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Follow-up context</span>
                  <span className="text-[#8A8F98] hidden md:inline">
                    ({summarizePlanContext(followUpPlan)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFollowUpPlan(null)}
                    className="ml-1 inline-flex items-center gap-0.5 text-[#8A8F98] hover:text-[#E5484D] transition-colors focus:outline-none"
                    aria-label="Clear follow-up context"
                  >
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
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0F1012] border border-white/[0.08] hover:border-white/[0.18] hover:bg-[#141518] text-[12px] font-medium text-[#F7F8F8] transition-colors disabled:opacity-50"
                  >
                    <CornerDownRight className="w-3 h-3 text-[#4EA7FC]" />
                    <span>{fu.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Friendly Business Scenario Chips + Collapsible Security & Guardrail Demos */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {scenarioChips.map((item) => {
                  const isSelected = response?.question === item.question;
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
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-left transition-colors ${
                        isSelected
                          ? 'bg-[#1A1B1F] border-white/[0.2] text-[#F7F8F8]'
                          : 'bg-[#0F1012] border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-white/[0.16] hover:bg-[#141518]'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.dotColor }}
                        aria-hidden="true"
                      />
                      <span className="text-[11.5px] font-medium text-[#8A8F98] shrink-0">
                        {item.tag}
                      </span>
                      <span className="text-[12.5px] font-medium text-[#F7F8F8]">
                        {item.question}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowGuardrailDemos((prev) => !prev)}
                  aria-expanded={showGuardrailDemos}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors ${
                    showGuardrailDemos
                      ? 'bg-[#1A1B1F] border-[#E5484D]/35 text-[#F7F8F8]'
                      : 'bg-[#0F1012] border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-white/[0.16]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E5484D]" />
                  <span>Security &amp; Guardrail Demos</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showGuardrailDemos ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {showQueryGuide && (
                <div className="bg-[#0F1012] border border-white/[0.08] rounded-lg p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                      <span className="font-semibold text-[#F7F8F8]">
                        Sentence Formula:
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#34D399]/10 border border-[#34D399]/25 text-[#34D399] font-medium">
                        Metric
                      </span>
                      <span className="text-[#5F646D]">+</span>
                      <span className="px-2 py-0.5 rounded bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 text-[#4EA7FC] font-medium">
                        by Dimension
                      </span>
                      <span className="text-[#5F646D]">+</span>
                      <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-[#D1D5DB] font-medium">
                        Time Range / Filter
                      </span>
                    </div>
                    <span className="text-[11.5px] text-[#8A8F98]">
                      Supports English &amp; Indonesian · Follow-ups enabled
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12px]">
                    <div className="space-y-1.5">
                      <div className="font-medium text-[#34D399]">
                        1. Available Metrics (click to insert)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(activeCatalog?.metrics ?? []).slice(0, 8).map((m) => (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() =>
                              setQuestion((prev) =>
                                prev.trim()
                                  ? `${prev.trim()} ${m.label}`
                                  : `Show ${m.label}`
                              )
                            }
                            className="px-2 py-0.5 rounded bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[#F7F8F8] transition-colors"
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-medium text-[#4EA7FC]">
                        2. Slice by Dimension
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(activeCatalog?.dimensions ?? []).slice(0, 8).map((d) => (
                          <button
                            key={d.key}
                            type="button"
                            onClick={() =>
                              setQuestion((prev) =>
                                prev.trim()
                                  ? `${prev.trim()} by ${d.label}`
                                  : `Show by ${d.label}`
                              )
                            }
                            className="px-2 py-0.5 rounded bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[#D1D5DB] transition-colors"
                          >
                            by {d.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-medium text-[#8A8F98]">
                        3. Time Range &amp; Modifiers
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          'last 30 days',
                          'last 6 months',
                          'last 12 months',
                          'YTD',
                          'top 5',
                          'why did it drop?',
                        ].map((mod) => (
                          <button
                            key={mod}
                            type="button"
                            onClick={() =>
                              setQuestion((prev) =>
                                prev.trim() ? `${prev.trim()} ${mod}` : mod
                              )
                            }
                            className="px-2 py-0.5 rounded bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
                          >
                            {mod}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showGuardrailDemos && (
                <div className="flex flex-wrap items-center gap-2 pl-2 border-l-2 border-[#E5484D]/35">
                  {guardrailDemoChips.map((item) => {
                    const isSelected = response?.question === item.question;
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
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-left transition-colors ${
                          isSelected
                            ? 'bg-[#1A1B1F] border-[#E5484D]/40 text-[#F7F8F8]'
                            : 'bg-[#0F1012] border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] hover:border-[#E5484D]/35 hover:bg-[#141518]'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.dotColor }}
                          aria-hidden="true"
                        />
                        <span className="text-[11.5px] font-medium text-[#FCA5A5] shrink-0">
                          {item.tag}
                        </span>
                        <span className="text-[12.5px] font-medium text-[#F7F8F8]">
                          {item.question}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Network Error Strip */}
          {error && (
            <div className="bg-[#E5484D]/10 border border-[#E5484D]/30 rounded-lg text-[#F7F8F8] px-4 py-3.5 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[#F7F8F8]">
                  Query request failed
                </div>
                <p className="text-[13px] text-[#8A8F98] mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* Loading State with Cloud Cold-Start Hint */}
          {loading && (
            <div className="bg-[#0F1012] border border-white/[0.08] rounded-lg px-5 py-4 flex items-center gap-3">
              <Loader2 className="w-4 h-4 text-[#4EA7FC] animate-spin shrink-0" />
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[#F7F8F8]">
                  Compiling semantic query plan and verifying SQL AST...
                </div>
                {slowLoading && (
                  <p className="text-[12px] text-[#8A8F98] mt-0.5">
                    Waking up cloud analytics engine (~15–30s on first load)...
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Query Results */}
          {response && !loading && (
            <div className="space-y-5 animate-stage-fade">
              {response.status === 'verified' ? (
                <>
                  {/* Verified Summary Banner */}
                  <div className="bg-[#0F1012] border border-white/[0.08] rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#34D399]/10 border border-[#34D399]/25 rounded-md text-[11.5px] font-medium text-[#34D399]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified by Semantic Layer
                        </span>
                        <span className="text-[12px] text-[#8A8F98] tabular-nums">
                          {response.audit_trail.row_count} rows ·{' '}
                          {response.audit_trail.latency_ms.toFixed(1)} ms
                        </span>
                      </div>
                      <p className="text-[14.5px] font-medium text-[#F7F8F8] leading-snug">
                        {response.summary}
                      </p>
                    </div>

                    <div
                      className="relative flex items-center gap-2 shrink-0"
                      ref={pinPopoverRef}
                    >
                      {pinState === 'pinned' ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#34D399]/25 bg-[#34D399]/10 text-[#34D399] text-[12.5px] font-medium">
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {pinnedBoardName
                                ? `Pinned to ${pinnedBoardName}`
                                : 'Pinned'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={onNavigateDashboard}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[#F7F8F8] text-[12.5px] font-medium transition-colors"
                          >
                            <span>View Dashboard</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void openPinPicker()}
                          disabled={pinState === 'pinning'}
                          aria-expanded={pinPopoverOpen}
                          aria-haspopup="dialog"
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] disabled:opacity-60 text-[13px] font-medium transition-colors"
                        >
                          {pinState === 'pinning' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                          <span>Pin to Dashboard</span>
                          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                        </button>
                      )}

                      {/* Board Picker Popover */}
                      {pinPopoverOpen && (
                        <div
                          role="dialog"
                          aria-label="Choose dashboard board"
                          className="absolute right-0 top-full mt-2 w-72 bg-[#0F1012] border border-white/[0.12] rounded-lg shadow-2xl z-30 overflow-hidden"
                        >
                          <div className="px-3.5 py-2.5 bg-[#141518] border-b border-white/[0.08] flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[#F7F8F8]">
                              Pin to dashboard board
                            </span>
                            <button
                              type="button"
                              onClick={() => setPinPopoverOpen(false)}
                              className="p-0.5 text-[#8A8F98] hover:text-[#F7F8F8]"
                              aria-label="Close board picker"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="p-1.5 max-h-52 overflow-y-auto space-y-0.5">
                            {loadingBoards ? (
                              <div className="px-3 py-4 flex items-center justify-center gap-2 text-[12px] text-[#8A8F98]">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4EA7FC]" />
                                <span>Loading boards...</span>
                              </div>
                            ) : (
                              boards.map((board) => (
                                <button
                                  key={board.id}
                                  type="button"
                                  disabled={pinState === 'pinning'}
                                  onClick={() =>
                                    void handlePinToBoard(board.id, board.name)
                                  }
                                  className="w-full px-2.5 py-2 rounded-md text-left hover:bg-[#1A1B1F] flex items-center justify-between gap-2 transition-colors disabled:opacity-50"
                                >
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-medium text-[#F7F8F8] truncate">
                                      {board.name}
                                    </div>
                                    {board.is_default && (
                                      <div className="text-[10.5px] text-[#5F646D]">
                                        Default board
                                      </div>
                                    )}
                                  </div>
                                  <span className="px-1.5 py-0.5 rounded bg-[#141518] border border-white/[0.06] text-[11px] text-[#8A8F98] tabular-nums shrink-0">
                                    {board.card_count}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>

                          <form
                            onSubmit={handleCreateBoardAndPin}
                            className="p-2 border-t border-white/[0.08] bg-[#141518]/60 flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={newBoardName}
                              onChange={(e) => setNewBoardName(e.target.value)}
                              placeholder="New board name..."
                              className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#0F1012] border border-white/[0.08] focus:border-white/[0.2] rounded-md text-[12px] text-[#F7F8F8] placeholder:text-[#5F646D] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={
                                creatingBoard || !newBoardName.trim()
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] disabled:opacity-40 text-[12px] font-medium shrink-0 transition-colors"
                            >
                              {creatingBoard ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Plus className="w-3 h-3" />
                              )}
                              <span>Create</span>
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>

                  {pinError && (
                    <div className="bg-[#E5484D]/10 border border-[#E5484D]/25 rounded-lg px-4 py-2.5 text-[12.5px] font-medium text-[#FCA5A5] flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#E5484D] shrink-0" />
                      <span>{pinError}</span>
                    </div>
                  )}

                  {/* Chart Card with Chart-Type Switcher, Export CSV/PNG + Interactive Drill-Down */}
                  <section className="bg-[#0F1012] border border-white/[0.08] rounded-lg overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-[15.5px] font-semibold text-[#F7F8F8] tracking-[-0.015em] truncate">
                          {response.chart_spec?.title || 'Query visualization'}
                        </h2>
                        {supportsVisualInteraction && (
                          <p className="text-[12px] text-[#5F646D] mt-0.5">
                            Click any data point or slice to drill down
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {/* Segmented Chart-Type Switcher */}
                        {canSwitchChartType && (
                          <div
                            className="inline-flex items-center p-0.5 bg-[#141518] border border-white/[0.08] rounded-md"
                            role="group"
                            aria-label="Visualization type"
                          >
                            {CHART_SWITCHER_OPTIONS.map((opt) => {
                              const active = effectiveChartType === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setChartTypeOverride(opt.id)}
                                  aria-pressed={active}
                                  className={`px-2.5 py-1 rounded text-[11.5px] font-medium transition-colors ${
                                    active
                                      ? 'bg-[#24262C] text-[#F7F8F8]'
                                      : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {response.data.length > 0 && (
                          <button
                            type="button"
                            onClick={handleExportCsv}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12px] font-medium text-[#F7F8F8] transition-colors"
                          >
                            {exportFeedback === 'csv' ? (
                              <Check className="w-3.5 h-3.5 text-[#34D399]" />
                            ) : (
                              <Download className="w-3.5 h-3.5 text-[#8A8F98]" />
                            )}
                            <span>
                              {exportFeedback === 'csv' ? 'Saved' : 'CSV'}
                            </span>
                          </button>
                        )}

                        {supportsVisualInteraction && (
                          <button
                            type="button"
                            onClick={handleExportPng}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12px] font-medium text-[#F7F8F8] transition-colors"
                          >
                            {exportFeedback === 'png' ? (
                              <Check className="w-3.5 h-3.5 text-[#34D399]" />
                            ) : (
                              <ImageDown className="w-3.5 h-3.5 text-[#8A8F98]" />
                            )}
                            <span>
                              {exportFeedback === 'png' ? 'Saved' : 'PNG'}
                            </span>
                          </button>
                        )}

                        {!canSwitchChartType && response.chart_spec && (
                          <span className="px-2.5 py-1 rounded-md bg-[#141518] border border-white/[0.08] text-[11.5px] font-medium text-[#8A8F98]">
                            {CHART_TYPE_LABELS[effectiveChartType] ??
                              effectiveChartType}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Docked Sanity / Partial Period Warnings */}
                    {editorialWarnings.length > 0 && (
                      <div className="divide-y divide-white/[0.06] border-b border-white/[0.08] bg-[#E5484D]/[0.07]">
                        {editorialWarnings.map((warn, idx) => (
                          <div
                            key={`${warn.label}-${idx}`}
                            className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5"
                          >
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className="inline-flex h-1.5 w-1.5 rounded-full bg-[#E5484D] shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-[12.5px] font-medium text-[#F7F8F8]">
                                {warn.label}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#0F1012] border border-[#E5484D]/25 text-[11.5px] font-medium text-[#FCA5A5] tabular-nums">
                                {warn.pill}
                              </span>
                            </div>
                            <p className="text-[12.5px] text-[#8A8F98] leading-snug">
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
                        chartTypeOverride={chartTypeOverride}
                        onDrillDown={
                          supportsVisualInteraction ? handleDrillDown : undefined
                        }
                      />
                    </div>
                  </section>

                  {/* Sortable Data Table */}
                  {response.data.length > 0 &&
                    effectiveChartType !== 'table' && (
                      <section className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-[14.5px] font-semibold text-[#F7F8F8]">
                            Verified data table{' '}
                            <span className="text-[12.5px] font-normal text-[#8A8F98] tabular-nums">
                              ({response.data.length} rows)
                            </span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => setShowTableSection((prev) => !prev)}
                            className="px-2.5 py-1 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
                          >
                            {showTableSection ? 'Hide table' : 'Show table'}
                          </button>
                        </div>

                        {showTableSection && (
                          <div className="overflow-x-auto bg-[#0F1012] border border-white/[0.08] rounded-lg">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="bg-[#141518] border-b border-white/[0.08]">
                                  {response.columns.map((col) => {
                                    const numeric =
                                      col.is_metric ||
                                      isNumericFormat(col.format);
                                    const isSorted = sortCol === col.key;
                                    return (
                                      <th
                                        key={col.key}
                                        className={`px-4 py-2.5 text-[12px] font-medium text-[#8A8F98] whitespace-nowrap ${
                                          numeric ? 'text-right' : 'text-left'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => handleSort(col.key)}
                                          className={`inline-flex items-center gap-1.5 hover:text-[#F7F8F8] transition-colors ${
                                            numeric ? 'flex-row-reverse' : ''
                                          }`}
                                        >
                                          <span>{col.label}</span>
                                          {isSorted ? (
                                            sortDir === 'asc' ? (
                                              <ArrowUp className="w-3.5 h-3.5 text-[#4EA7FC]" />
                                            ) : (
                                              <ArrowDown className="w-3.5 h-3.5 text-[#4EA7FC]" />
                                            )
                                          ) : (
                                            <ArrowUpDown className="w-3 h-3 text-[#5F646D]" />
                                          )}
                                        </button>
                                      </th>
                                    );
                                  })}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.06] bg-[#0F1012]">
                                {sortedRows.map((row, idx) => (
                                  <tr
                                    key={idx}
                                    className="hover:bg-[#141518] transition-colors"
                                  >
                                    {response.columns.map((col) => {
                                      const numeric =
                                        col.is_metric ||
                                        isNumericFormat(col.format);
                                      return (
                                        <td
                                          key={col.key}
                                          className={`px-4 py-2.5 text-[13px] whitespace-nowrap ${
                                            numeric
                                              ? 'text-right font-medium text-[#F7F8F8] tabular-nums'
                                              : 'text-left text-[#D1D5DB]'
                                          }`}
                                        >
                                          {formatValue(
                                            row[col.key],
                                            col.format
                                          )}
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
                /* Interception / Graceful Refusal Panel */
                <section className="bg-[#0F1012] border border-[#E5484D]/30 rounded-lg text-[#F7F8F8] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#E5484D]/15 border border-[#E5484D]/30 text-[#FCA5A5] text-[12.5px] font-medium">
                      <ShieldAlert className="w-4 h-4 shrink-0 text-[#E5484D]" />
                      {response.status === 'guardrail_blocked'
                        ? 'AST Guardrail Blocked'
                        : response.status === 'clarification_required'
                          ? 'Clarification Required'
                          : 'Metric Out of Scope'}
                    </span>

                    <span className="text-[12px] text-[#8A8F98] tabular-nums">
                      {response.status === 'guardrail_blocked'
                        ? 'Gate 3 · 0 rows touched'
                        : 'Gate 1 · 0 rows touched'}{' '}
                      · {response.audit_trail.latency_ms.toFixed(1)} ms
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="font-display text-[18px] font-semibold text-[#F7F8F8] tracking-[-0.015em]">
                      {response.status === 'guardrail_blocked'
                        ? 'Request intercepted by SQL AST security policy'
                        : response.status === 'clarification_required'
                          ? 'Ambiguous business metric detected'
                          : 'Metric not governed in Semantic Layer'}
                    </h2>
                    <p className="text-[13.5px] text-[#8A8F98] leading-relaxed max-w-[66ch]">
                      {response.summary}
                    </p>
                  </div>

                  {response.status === 'guardrail_blocked' && (
                    <pre className="bg-[#0B0C0E] border border-white/[0.08] rounded-md font-mono text-[12px] leading-relaxed px-4 py-3.5 overflow-x-auto whitespace-pre-wrap break-words">
                      <code>
                        {renderHighlightedSqlSnippet(
                          response.audit_trail.compiled_sql || response.question
                        )}
                      </code>
                    </pre>
                  )}

                  {editorialWarnings.length > 0 && (
                    <div className="divide-y divide-white/[0.06] border-t border-white/[0.08] pt-2">
                      {editorialWarnings.map((w, idx) => (
                        <div
                          key={`${w.label}-${idx}`}
                          className="py-2.5 text-[12.5px] text-[#8A8F98] flex items-start gap-2.5"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#E5484D] shrink-0 mt-1.5"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-medium text-[#F7F8F8]">
                              {w.label}:
                            </span>{' '}
                            <span>{w.message}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {response.suggestions.length > 0 && (
                    <div className="pt-4 border-t border-white/[0.08] space-y-3">
                      <div className="text-[12px] font-medium text-[#8A8F98]">
                        Recover with a governed query
                      </div>
                      <div className="flex flex-wrap gap-2">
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
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] hover:border-white/[0.2] text-[#F7F8F8] text-[12.5px] font-medium transition-colors"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[#4EA7FC] shrink-0"
                                aria-hidden="true"
                              />
                              <span>{s.label}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#8A8F98]" />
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

      {/* Verification & Audit Trail Drawer */}
      <AuditTrailDrawer
        auditTrail={response?.audit_trail ?? null}
        status={response?.status ?? null}
        isOpen={isAuditOpen}
        onClose={() => setIsAuditOpen(false)}
      />
    </div>
  );
};
