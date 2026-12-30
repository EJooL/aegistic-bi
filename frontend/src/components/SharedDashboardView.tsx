import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ArrowUpRight, Loader2, ShieldCheck, Check, Share2, Printer } from 'lucide-react';
import {
  fetchSharedDashboard,
  loadChartPrefs,
  formatTimestamp,
  formatValue,
  type ChartCustomization,
  type ChartType,
  type DashboardBoard,
  type DashboardCard,
} from '../lib/api';
import { AegisticLogo } from './AegisticLogo';
import { ChartRenderer } from './ChartRenderer';

interface SharedDashboardViewProps {
  boardId: string;
  onNavigate: (path: string) => void;
}

const CHART_MODES: { id: ChartType; label: string }[] = [
  { id: 'area', label: 'Area' },
  { id: 'line', label: 'Line' },
  { id: 'bar', label: 'Bar' },
  { id: 'horizontal_bar', label: 'Horizontal' },
  { id: 'donut', label: 'Donut' },
  { id: 'composed', label: 'Combo' },
  { id: 'table', label: 'Table' },
];

export const SharedDashboardView: React.FC<SharedDashboardViewProps> = ({
  boardId,
  onNavigate,
}) => {
  const [board, setBoard] = useState<DashboardBoard | null>(null);
  const [cards, setCards] = useState<DashboardCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [chartOverrides, setChartOverrides] = useState<Record<string, ChartType>>({});
  const [savedPrefs] = useState<Record<string, ChartCustomization>>(() =>
    loadChartPrefs()
  );

  const loadSharedBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSharedDashboard(boardId);
      setBoard(res.board);
      setCards(res.cards);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load shared dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    void loadSharedBoard();
  }, [loadSharedBoard]);

  const kpiCards = useMemo(
    () => cards.filter((c) => c.response.chart_spec?.chart_type === 'kpi'),
    [cards]
  );

  const visualCards = useMemo(
    () => cards.filter((c) => c.response.chart_spec?.chart_type !== 'kpi'),
    [cards]
  );

  const latestRefreshed = useMemo(() => {
    if (cards.length === 0) return null;
    return cards.map((c) => c.refreshed_at).sort().reverse()[0];
  }, [cards]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const kpiGridCols =
    kpiCards.length === 1
      ? 'grid-cols-1 max-w-sm'
      : kpiCards.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : kpiCards.length === 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  return (
    <div className="min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      {/* Minimal Read-Only Executive Top Bar */}
      <header className="sticky top-0 z-20 bg-[#0F1012]/95 backdrop-blur border-b border-white/[0.08]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-[60px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <AegisticLogo onClick={() => onNavigate('/')} size="sm" />
            <div className="h-4 w-px bg-white/[0.1] hidden sm:block" />
            <div className="min-w-0 hidden sm:block">
              <div className="text-[14px] font-semibold text-[#F7F8F8] truncate">
                {board?.name || 'Shared Executive Dashboard'}
              </div>
              {latestRefreshed && (
                <div className="text-[11px] text-[#5F646D] tabular-nums">
                  Read-only · Updated {formatTimestamp(latestRefreshed)}
                </div>
              )}
            </div>
          </div>

          <div className="no-print flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#34D399]/10 border border-[#34D399]/25 text-[11.5px] font-medium text-[#34D399]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Verified by Aegistic BI</span>
            </span>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12.5px] font-medium text-[#F7F8F8] transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-[#8A8F98]" />
              <span className="hidden sm:inline">Export PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12.5px] font-medium text-[#F7F8F8] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#34D399]" />
                  <span className="text-[#34D399]">Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-[#8A8F98]" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void loadSharedBoard()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12.5px] font-medium text-[#F7F8F8] disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#8A8F98] ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/app?view=dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[12.5px] font-semibold transition-colors"
            >
              <span>Open in App</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8 py-8 space-y-8">
        {loading && (
          <div className="py-24 flex items-center justify-center gap-3 text-[#8A8F98]">
            <Loader2 className="w-5 h-5 animate-spin text-[#4EA7FC]" />
            <span className="text-[14px]">Loading shared dashboard...</span>
          </div>
        )}

        {error && !loading && (
          <div className="p-5 rounded-lg bg-[#0F1012] border border-[#E5484D]/30 text-[13.5px] text-[#E5484D]">
            {error}
          </div>
        )}

        {!loading && !error && cards.length === 0 && (
          <div className="py-20 text-center space-y-3">
            <h2 className="text-[18px] font-semibold text-[#F7F8F8]">
              No views found on this shared dashboard
            </h2>
            <p className="text-[14px] text-[#8A8F98]">
              This board may be empty or removed.
            </p>
          </div>
        )}

        {!loading && !error && cards.length > 0 && (
          <>
            {/* Executive KPI Strip */}
            {kpiCards.length > 0 && (
              <section className={`grid ${kpiGridCols} gap-4`}>
                {kpiCards.map((card) => {
                  const firstRow = card.response.data[0];
                  const firstY = card.response.chart_spec?.y_keys[0];
                  const rawVal = firstRow && firstY ? firstRow[firstY.key] : null;
                  const formatted =
                    rawVal !== null && rawVal !== undefined && firstY
                      ? formatValue(rawVal, firstY.format, { compactCurrency: true })
                      : '—';

                  return (
                    <div
                      key={card.id}
                      className="rounded-lg bg-[#0F1012] border border-white/[0.08] p-5 space-y-2"
                    >
                      <div className="text-[12px] font-medium text-[#8A8F98] truncate">
                        {card.title}
                      </div>
                      <div className="kpi-number text-[30px] font-semibold text-[#F7F8F8] leading-none">
                        {formatted}
                      </div>
                      <div className="text-[11px] text-[#34D399] font-medium">
                        Verified · {card.response.audit_trail.latency_ms.toFixed(1)} ms
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Charts & Summary Tables */}
            {visualCards.length > 0 && (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {visualCards.map((card) => {
                  const dbPref =
                    card.customization &&
                    Object.keys(card.customization).length > 0
                      ? card.customization
                      : undefined;
                  const pref = dbPref ?? savedPrefs[card.id];
                  const defaultType = card.response.chart_spec?.chart_type ?? 'bar';
                  const activeType =
                    chartOverrides[card.id] ?? pref?.chartType ?? defaultType;
                  const displayTitle = pref?.title?.trim()
                    ? pref.title
                    : card.title;
                  const displaySubtitle = pref?.subtitle?.trim()
                    ? pref.subtitle
                    : card.question;
                  const isFull = card.col_span === 2;

                  return (
                    <article
                      key={card.id}
                      className={`rounded-lg bg-[#0F1012] border border-white/[0.08] p-5 flex flex-col gap-4 ${
                        isFull ? 'lg:col-span-2' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-[14.5px] font-semibold text-[#F7F8F8] truncate">
                            {displayTitle}
                          </h2>
                          <p className="text-[12px] text-[#5F646D] truncate mt-0.5">
                            {displaySubtitle}
                          </p>
                        </div>

                        <div className="no-print inline-flex flex-wrap items-center p-0.5 rounded-md bg-[#141518] border border-white/[0.08]">
                          {CHART_MODES.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                setChartOverrides((prev) => ({
                                  ...prev,
                                  [card.id]: m.id,
                                }))
                              }
                              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                                activeType === m.id
                                  ? 'bg-[#24262C] text-[#F7F8F8]'
                                  : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {card.response.chart_spec && (
                        <ChartRenderer
                          chartSpec={card.response.chart_spec}
                          data={card.response.data}
                          columns={card.response.columns}
                          chartTypeOverride={activeType}
                          customization={pref}
                        />
                      )}
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-white/[0.08] py-5 px-5 sm:px-8 text-center text-[12px] text-[#5F646D]">
        Read-only executive view · Every number compiled through Aegistic BI Semantic Layer &amp; 5-Gate SQL AST Guardrails.
      </footer>
    </div>
  );
};
