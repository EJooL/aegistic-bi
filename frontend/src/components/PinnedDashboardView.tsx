import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Trash2,
  ArrowUpRight,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import {
  fetchDashboards,
  refreshDashboardCard,
  deleteDashboardCard,
  formatTimestamp,
  formatEditorialWarning,
  hasPartialPeriodWarning,
  type DashboardCard,
} from '../lib/api';
import { ChartRenderer } from './ChartRenderer';

interface PinnedDashboardViewProps {
  onCardsChanged: (count: number) => void;
  onAskQuestion: (question: string) => void;
}

export const PinnedDashboardView: React.FC<PinnedDashboardViewProps> = ({
  onCardsChanged,
  onAskQuestion,
}) => {
  const [cards, setCards] = useState<DashboardCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [refreshingAll, setRefreshingAll] = useState(false);

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboards();
      setCards(res.cards);
      onCardsChanged(res.cards.length);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to fetch pinned dashboard cards.'
      );
    } finally {
      setLoading(false);
    }
  }, [onCardsChanged]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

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

  const handleRefreshAll = async () => {
    if (cards.length === 0) return;
    setRefreshingAll(true);
    setError(null);
    try {
      const updated = await Promise.all(
        cards.map((card) => refreshDashboardCard(card.id))
      );
      setCards(updated);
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

  const handleDeleteCard = async (cardId: string) => {
    setDeletingIds((prev) => ({ ...prev, [cardId]: true }));
    setError(null);
    try {
      await deleteDashboardCard(cardId);
      setCards((prev) => {
        const next = prev.filter((c) => c.id !== cardId);
        onCardsChanged(next.length);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete dashboard card.'
      );
    } finally {
      setDeletingIds((prev) => ({ ...prev, [cardId]: false }));
    }
  };

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#FFFFFF] flex flex-col">
      {/* Tamed Neo-Brutalist Header */}
      <header className="sticky top-[62px] lg:top-0 z-10 bg-[#FFFFFF] border-b-[1.5px] border-[#09090B] px-5 sm:px-8 h-[70px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-[21px] font-bold text-[#09090B] leading-tight">
            Live Dashboard
          </h1>
          {!loading && cards.length > 0 && (
            <span className="px-2.5 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[12px] font-bold text-[#09090B] tabular-nums">
              {cards.length} pinned {cards.length === 1 ? 'view' : 'views'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {cards.length > 0 && (
            <button
              type="button"
              onClick={handleRefreshAll}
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

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-6">
        {error && (
          <div className="bg-[#09090B] border-2 border-[#09090B] shadow-[5px_5px_0px_#FF0F5B] text-[#FFFFFF] px-4 py-3.5 flex items-center justify-between gap-3 text-[13.5px]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 bg-[#FF0F5B] border border-[#FFFFFF] shrink-0" />
              <span className="font-semibold">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCards()}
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
            <div className="p-8 space-y-4">
              <h2 className="font-display text-[22px] font-bold text-[#09090B]">
                No pinned views yet
              </h2>
              <p className="text-[14.5px] font-medium text-[#4B5563] leading-relaxed">
                Run any verified query in Ask Aegistic and select{' '}
                <strong className="font-bold text-[#09090B]">
                  Pin to Dashboard
                </strong>{' '}
                to track live Gold warehouse metrics with one-click refresh.
              </p>
              <button
                type="button"
                onClick={() => onAskQuestion('')}
                className="brutal-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-bold"
              >
                <span>Ask Aegistic</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 animate-stage-fade">
            {cards.map((card) => {
              const isRefreshing = Boolean(refreshingIds[card.id]);
              const isDeleting = Boolean(deletingIds[card.id]);
              const res = card.response;
              const primaryWarning =
                res.warnings && res.warnings.length > 0
                  ? formatEditorialWarning(res.warnings[0])
                  : null;
              const partialActive = hasPartialPeriodWarning(res.warnings);

              return (
                <article
                  key={card.id}
                  className="bg-[#FFFFFF] border-[1.5px] border-[#09090B] flex flex-col overflow-hidden"
                >
                  {/* Panel Header */}
                  <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="w-2.5 h-2.5 bg-[#5BC2F4] border border-[#09090B] shrink-0"
                          aria-hidden="true"
                        />
                        <h2 className="font-display text-[16.5px] font-bold text-[#09090B] leading-snug">
                          {card.title}
                        </h2>
                      </div>
                      <p
                        className="text-[13px] font-medium text-[#4B5563] mt-1 truncate"
                        title={card.question}
                      >
                        {card.question}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        title="Open in Ask Aegistic"
                        aria-label={`Open ${card.title} in Ask Aegistic`}
                        onClick={() => onAskQuestion(card.question)}
                        className="brutal-chip p-1.5 bg-[#FFFFFF] hover:bg-[#5BC2F4] text-[#09090B]"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Refresh live from DuckDB"
                        aria-label={`Refresh ${card.title}`}
                        disabled={isRefreshing || isDeleting}
                        onClick={() => void handleRefreshCard(card.id)}
                        className="brutal-chip p-1.5 bg-[#FFFFFF] hover:bg-[#F7F8FA] text-[#09090B] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${
                            isRefreshing ? 'animate-spin text-[#FF0F5B]' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        title="Remove pinned view"
                        aria-label={`Remove ${card.title}`}
                        disabled={isDeleting}
                        onClick={() => void handleDeleteCard(card.id)}
                        className="brutal-chip p-1.5 bg-[#FFFFFF] hover:bg-[#FF0F5B] text-[#09090B] hover:text-[#FFFFFF] disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Seamless Docked Tier-A Caveat Band */}
                  {primaryWarning && (
                    <div className="px-5 py-2.5 border-b border-[#E5E7EB] bg-[#FFF5F8] flex flex-wrap items-center gap-2 text-[12.5px]">
                      <span
                        className="relative flex h-2.5 w-2.5 shrink-0"
                        aria-hidden="true"
                      >
                        <span className="animate-live-ring absolute inline-flex h-full w-full bg-[#FF0F5B]" />
                        <span className="relative inline-flex h-2.5 w-2.5 bg-[#FF0F5B] border border-[#09090B]" />
                      </span>
                      <span className="font-bold text-[#09090B]">
                        {primaryWarning.label}
                      </span>
                      <span className="px-2 py-0.5 bg-[#FFFFFF] border border-[#09090B] text-[11.5px] font-bold text-[#09090B] tabular-nums">
                        {primaryWarning.pill}
                      </span>
                      <span className="text-[#4B5563] font-medium truncate flex-1 min-w-[160px]">
                        {primaryWarning.message}
                      </span>
                    </div>
                  )}

                  {/* Chart Body */}
                  <div className="p-5 flex-1">
                    <ChartRenderer
                      chartSpec={res.chart_spec}
                      columns={res.columns}
                      data={res.data}
                      compact
                      hasPartialPeriod={partialActive}
                    />
                  </div>

                  {/* Footer Telemetry */}
                  <div className="px-5 py-2.5 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-between text-[12.5px] font-semibold text-[#4B5563] tabular-nums">
                    <span>Refreshed {formatTimestamp(card.refreshed_at)}</span>
                    <span>
                      {res.audit_trail.row_count} rows ·{' '}
                      {res.audit_trail.latency_ms.toFixed(1)} ms
                    </span>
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
