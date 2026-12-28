import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Trash2,
  ArrowUpRight,
  ArrowRight,
  Loader2,
  Plus,
  Filter,
  Maximize2,
  Minimize2,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import {
  fetchDashboards,
  fetchDashboardBoards,
  createDashboardBoard,
  deleteDashboardBoard,
  refreshDashboardCard,
  refreshAllDashboardCards,
  updateDashboardCardLayout,
  deleteDashboardCard,
  formatTimestamp,
  formatEditorialWarning,
  hasPartialPeriodWarning,
  type DashboardBoard,
  type DashboardCard,
  type GlobalFilterSpec,
} from '../lib/api';
import { ChartRenderer } from './ChartRenderer';

interface PinnedDashboardViewProps {
  onCardsChanged: (count: number) => void;
  onAskQuestion: (question: string) => void;
}

const DATE_PRESETS = [
  { value: 'default', label: 'Card Default Period' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'last_12_months', label: 'Last 12 Months' },
  { value: 'ytd', label: 'Year to Date (YTD)' },
  { value: 'all_time', label: 'All Time' },
];

const REGIONS = [
  'Jabodetabek',
  'Jawa Barat',
  'Jawa Tengah & DIY',
  'Jawa Timur',
  'Sumatera',
  'Kalimantan & Sulawesi',
];

const CATEGORIES = [
  'Electronics',
  'Fashion',
  'Home & Living',
  'Beauty & Personal Care',
  'Groceries',
  'Sports & Outdoors',
];

export const PinnedDashboardView: React.FC<PinnedDashboardViewProps> = ({
  onCardsChanged,
  onAskQuestion,
}) => {
  const [boards, setBoards] = useState<DashboardBoard[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string>('default');
  const [cards, setCards] = useState<DashboardCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create new named dashboard state
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  // Global Cross-Filters
  const [datePreset, setDatePreset] = useState<string>('default');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [filtersApplied, setFiltersApplied] = useState(false);

  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [refreshingAll, setRefreshingAll] = useState(false);

  const hasActiveFilterSelection =
    datePreset !== 'default' || regionFilter !== 'all' || categoryFilter !== 'all';

  const buildFilterSpec = useCallback((): GlobalFilterSpec | null => {
    if (!hasActiveFilterSelection) return null;
    return {
      date_preset: datePreset !== 'default' ? datePreset : null,
      region: regionFilter !== 'all' ? regionFilter : null,
      product_category: categoryFilter !== 'all' ? categoryFilter : null,
    };
  }, [datePreset, regionFilter, categoryFilter, hasActiveFilterSelection]);

  const loadBoardsAndCards = useCallback(
    async (boardId: string) => {
      setLoading(true);
      setError(null);
      try {
        const [boardsRes, cardsRes, allCardsRes] = await Promise.all([
          fetchDashboardBoards(),
          fetchDashboards(boardId),
          fetchDashboards(),
        ]);
        setBoards(boardsRes.boards);
        setCards(cardsRes.cards);
        onCardsChanged(allCardsRes.cards.length);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to fetch live dashboard data.'
        );
      } finally {
        setLoading(false);
      }
    },
    [onCardsChanged]
  );

  useEffect(() => {
    void loadBoardsAndCards(activeBoardId);
  }, [activeBoardId, loadBoardsAndCards]);

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;
    setError(null);
    try {
      const created = await createDashboardBoard(newBoardName.trim());
      setNewBoardName('');
      setCreatingBoard(false);
      setActiveBoardId(created.id);
      setFiltersApplied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create dashboard.');
    }
  };

  const handleDeleteBoard = async (boardId: string) => {
    setError(null);
    try {
      await deleteDashboardBoard(boardId);
      setActiveBoardId('default');
      setFiltersApplied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete dashboard.');
    }
  };

  const handleApplyFilters = async () => {
    if (cards.length === 0) return;
    const spec = buildFilterSpec();
    setRefreshingAll(true);
    setError(null);
    try {
      const res = await refreshAllDashboardCards({
        dashboard_id: activeBoardId,
        global_filters: spec,
      });
      setCards(res.cards);
      setFiltersApplied(Boolean(spec));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to apply global dashboard cross-filters.'
      );
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleResetFilters = async () => {
    setDatePreset('default');
    setRegionFilter('all');
    setCategoryFilter('all');
    setFiltersApplied(false);
    await loadBoardsAndCards(activeBoardId);
  };

  const handleRefreshAll = async () => {
    if (cards.length === 0) return;
    setRefreshingAll(true);
    setError(null);
    try {
      const res = await refreshAllDashboardCards({
        dashboard_id: activeBoardId,
        global_filters: filtersApplied ? buildFilterSpec() : null,
      });
      setCards(res.cards);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to refresh all dashboard cards.'
      );
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleRefreshCard = async (cardId: string) => {
    setRefreshingIds((prev) => ({ ...prev, [cardId]: true }));
    setError(null);
    try {
      const updated = await refreshDashboardCard(cardId);
      setCards((prev) => prev.map((c) => (c.id === cardId ? updated : c)));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to refresh dashboard card.'
      );
    } finally {
      setRefreshingIds((prev) => ({ ...prev, [cardId]: false }));
    }
  };

  const handleToggleSpan = async (card: DashboardCard) => {
    const nextSpan = card.col_span === 2 ? 1 : 2;
    try {
      const updated = await updateDashboardCardLayout(card.id, {
        col_span: nextSpan,
      });
      setCards((prev) => prev.map((c) => (c.id === card.id ? updated : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resize card.');
    }
  };

  const handleMoveCard = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= cards.length) return;
    const reordered = [...cards];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setCards(reordered);
    try {
      await Promise.all(
        reordered.map((c, idx) =>
          updateDashboardCardLayout(c.id, { position: idx })
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder cards.');
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    setDeletingIds((prev) => ({ ...prev, [cardId]: true }));
    setError(null);
    try {
      await deleteDashboardCard(cardId);
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      const allCards = await fetchDashboards();
      onCardsChanged(allCards.cards.length);
      const boardsRes = await fetchDashboardBoards();
      setBoards(boardsRes.boards);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete dashboard card.'
      );
    } finally {
      setDeletingIds((prev) => ({ ...prev, [cardId]: false }));
    }
  };

  const latestRefreshed = useMemo(() => {
    if (cards.length === 0) return null;
    return cards
      .map((c) => c.refreshed_at)
      .sort()
      .reverse()[0];
  }, [cards]);

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#FFFFFF] flex flex-col">
      {/* Header */}
      <header className="sticky top-[62px] lg:top-0 z-10 bg-[#FFFFFF] border-b-[1.5px] border-[#09090B] px-5 sm:px-8 h-[70px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-[21px] font-bold text-[#09090B] leading-tight">
            Live Dashboard
          </h1>
          {!loading && cards.length > 0 && (
            <span className="px-2.5 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[12px] font-bold text-[#09090B] tabular-nums">
              {cards.length} {cards.length === 1 ? 'view' : 'views'}
            </span>
          )}
          {latestRefreshed && (
            <span className="hidden md:inline text-[12px] font-semibold text-[#4B5563] tabular-nums">
              Last refreshed {formatTimestamp(latestRefreshed)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {cards.length > 0 && (
            <button
              type="button"
              onClick={() => void handleRefreshAll()}
              disabled={refreshingAll || loading}
              className="brutal-btn inline-flex items-center gap-2 px-3.5 py-2 bg-[#FFFFFF] hover:bg-[#F7F8FA] text-[13px] font-bold text-[#09090B] disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#09090B] ${
                  refreshingAll ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">Refresh All</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onAskQuestion('')}
            className="brutal-btn-primary inline-flex items-center gap-2 px-4 py-2 text-[13px] font-bold"
          >
            <span>New Query</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-5">
        {/* Named Dashboards Tab Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {boards.map((board) => {
              const isActive = board.id === activeBoardId;
              return (
                <div key={board.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveBoardId(board.id);
                      setFiltersApplied(false);
                    }}
                    className={`px-3.5 py-1.5 text-[13px] font-bold border-[1.5px] transition-colors inline-flex items-center gap-2 ${
                      isActive
                        ? 'bg-[#09090B] text-[#FFFFFF] border-[#09090B]'
                        : 'bg-[#FFFFFF] text-[#09090B] border-[#BDC4D0] hover:border-[#09090B]'
                    }`}
                  >
                    <span>{board.name}</span>
                    <span
                      className={`px-1.5 py-0.2 text-[11px] tabular-nums ${
                        isActive
                          ? 'bg-[#5BC2F4] text-[#09090B]'
                          : 'bg-[#F7F8FA] text-[#4B5563]'
                      }`}
                    >
                      {board.card_count}
                    </span>
                  </button>
                  {!board.is_default && isActive && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteBoard(board.id)}
                      title="Delete dashboard (moves cards to Executive Overview)"
                      className="ml-1 p-1.5 border border-[#BDC4D0] hover:border-[#FF0F5B] text-[#4B5563] hover:text-[#FF0F5B]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}

            {creatingBoard ? (
              <form
                onSubmit={handleCreateBoard}
                className="inline-flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  placeholder="Dashboard name..."
                  autoFocus
                  className="px-2.5 py-1 text-[12.5px] font-semibold border-[1.5px] border-[#09090B] focus:outline-none w-44"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 bg-[#FF0F5B] text-[#FFFFFF] text-[12px] font-bold border border-[#09090B]"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingBoard(false)}
                  className="px-2 py-1 text-[12px] font-bold text-[#4B5563] hover:text-[#09090B]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreatingBoard(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-[12.5px] font-bold text-[#09090B] border border-dashed border-[#09090B] hover:bg-[#F7F8FA]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Dashboard</span>
              </button>
            )}
          </div>
        </div>

        {/* Global Cross-Filter Bar (Re-compiles all cards through 5-Gate Engine) */}
        {cards.length > 0 && (
          <div className="bg-[#F7F8FA] border border-[#BDC4D0] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#09090B]">
                <Filter className="w-3.5 h-3.5 text-[#FF0F5B]" />
                Cross-Filters
              </span>

              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value)}
                aria-label="Global Date Range"
                className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#09090B] text-[12.5px] font-semibold text-[#09090B]"
              >
                {DATE_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>

              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                aria-label="Global Region Filter"
                className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#09090B] text-[12.5px] font-semibold text-[#09090B]"
              >
                <option value="all">All Regions</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Global Category Filter"
                className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#09090B] text-[12.5px] font-semibold text-[#09090B]"
              >
                <option value="all">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {filtersApplied && (
                <span className="px-2 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[11px] font-bold text-[#09090B]">
                  Live Filtered
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleApplyFilters()}
                disabled={refreshingAll || !hasActiveFilterSelection}
                className="px-3.5 py-1.5 bg-[#FF0F5B] hover:bg-[#DC0A4D] disabled:opacity-40 text-[#FFFFFF] text-[12.5px] font-bold border border-[#09090B]"
              >
                Apply Filters
              </button>
              {(filtersApplied || hasActiveFilterSelection) && (
                <button
                  type="button"
                  onClick={() => void handleResetFilters()}
                  disabled={refreshingAll}
                  className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F7F8FA] text-[#09090B] text-[12.5px] font-bold border border-[#09090B]"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="bg-[#09090B] border-2 border-[#09090B] shadow-[5px_5px_0px_#FF0F5B] text-[#FFFFFF] px-4 py-3.5 flex items-center justify-between gap-3 text-[13.5px]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 bg-[#FF0F5B] border border-[#FFFFFF] shrink-0" />
              <span className="font-semibold">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadBoardsAndCards(activeBoardId)}
              className="font-bold text-[#FF0F5B] hover:underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-[#F9FAFB] border-[1.5px] border-[#09090B] p-6 inline-flex items-center gap-3">
            <Loader2 className="w-4 h-4 text-[#FF0F5B] animate-spin" />
            <span className="text-[14px] font-bold text-[#09090B]">
              Loading live dashboard panels...
            </span>
          </div>
        ) : cards.length === 0 ? (
          <div className="bg-[#FFFFFF] border-[1.5px] border-[#09090B] max-w-lg mt-4 overflow-hidden">
            <div className="h-2 w-full bg-[#FF0F5B] border-b border-[#09090B]" />
            <div className="p-6 space-y-3">
              <h2 className="font-display text-[17px] font-bold text-[#09090B]">
                No pinned views on this dashboard yet
              </h2>
              <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
                Run any governed question in Ask Aegistic and click{' '}
                <strong className="text-[#09090B]">Pin to Dashboard</strong> to
                save live, auto-refreshable charts here.
              </p>
              <button
                type="button"
                onClick={() => onAskQuestion('')}
                className="brutal-btn-primary inline-flex items-center gap-2 px-4 py-2 text-[13px] font-bold mt-2"
              >
                <span>Open Ask Aegistic</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {cards.map((card, index) => {
              const isRefreshing = Boolean(refreshingIds[card.id]);
              const isDeleting = Boolean(deletingIds[card.id]);
              const warnings = (card.response.warnings ?? []).map((w) =>
                formatEditorialWarning(w)
              );
              const partialActive = hasPartialPeriodWarning(
                card.response.warnings
              );
              const isFullWidth = card.col_span === 2;

              return (
                <article
                  key={card.id}
                  className={`bg-[#FFFFFF] border border-[#BDC4D0] flex flex-col overflow-hidden ${
                    isFullWidth ? 'xl:col-span-2' : ''
                  }`}
                >
                  {/* Card Header */}
                  <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-[16px] font-bold text-[#09090B] truncate">
                          {card.title}
                        </h2>
                        {card.model_name &&
                          card.model_name !== 'nusantara_commerce' && (
                            <span className="px-1.5 py-0.5 bg-[#F7F8FA] border border-[#BDC4D0] text-[10.5px] font-bold text-[#4B5563]">
                              {card.model_name}
                            </span>
                          )}
                      </div>
                      <p className="text-[12.5px] text-[#4B5563] truncate mt-0.5">
                        {card.question}
                      </p>
                    </div>

                    {/* Layout & Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleMoveCard(index, -1)}
                        disabled={index === 0}
                        title="Move earlier"
                        className="p-1.5 border border-[#BDC4D0] hover:border-[#09090B] disabled:opacity-30 text-[#09090B]"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMoveCard(index, 1)}
                        disabled={index === cards.length - 1}
                        title="Move later"
                        className="p-1.5 border border-[#BDC4D0] hover:border-[#09090B] disabled:opacity-30 text-[#09090B]"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleSpan(card)}
                        title={
                          isFullWidth
                            ? 'Switch to half width'
                            : 'Expand to full width'
                        }
                        className="hidden xl:inline-flex p-1.5 border border-[#BDC4D0] hover:border-[#09090B] text-[#09090B]"
                      >
                        {isFullWidth ? (
                          <Minimize2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRefreshCard(card.id)}
                        disabled={isRefreshing || refreshingAll}
                        title="Refresh live from DWH"
                        className="p-1.5 border border-[#BDC4D0] hover:border-[#09090B] text-[#09090B]"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            isRefreshing ? 'animate-spin' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAskQuestion(card.question)}
                        title="Open in Ask Aegistic"
                        className="p-1.5 border border-[#BDC4D0] hover:border-[#09090B] text-[#09090B]"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCard(card.id)}
                        disabled={isDeleting}
                        title="Remove pinned card"
                        className="p-1.5 border border-[#BDC4D0] hover:border-[#FF0F5B] text-[#4B5563] hover:text-[#FF0F5B]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Docked Tier-A Warnings */}
                  {warnings.length > 0 && (
                    <div className="bg-[#FFF5F8] border-b border-[#E5E7EB] px-5 py-2 flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="w-2 h-2 rounded-full bg-[#FF0F5B]" />
                      <span className="font-bold text-[#09090B]">
                        {warnings[0].label}
                      </span>
                      <span className="px-1.5 py-0.5 bg-[#FFFFFF] border border-[#09090B] text-[11px] font-bold text-[#09090B] tabular-nums">
                        {warnings[0].pill}
                      </span>
                    </div>
                  )}

                  {/* Live Chart Body */}
                  <div className="p-4 flex-1">
                    <ChartRenderer
                      chartSpec={card.response.chart_spec}
                      columns={card.response.columns}
                      data={card.response.data}
                      compact={!isFullWidth}
                      hasPartialPeriod={partialActive}
                    />
                  </div>

                  {/* Card Footer */}
                  <div className="px-5 py-2.5 bg-[#F7F8FA] border-t border-[#E5E7EB] flex items-center justify-between gap-2 text-[11.5px] text-[#4B5563] tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#09090B]">
                      <span className="w-1.5 h-1.5 bg-[#5BC2F4]" />
                      {card.response.audit_trail.row_count} rows ·{' '}
                      {card.response.audit_trail.latency_ms.toFixed(1)} ms
                    </span>
                    <span>Refreshed {formatTimestamp(card.refreshed_at)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
