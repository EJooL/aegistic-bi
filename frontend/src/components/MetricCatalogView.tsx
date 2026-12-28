import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ArrowRight, Loader2 } from 'lucide-react';
import {
  fetchMetrics,
  humanizeIdentifier,
  type MetricCatalogResponse,
  type SemanticModelSummary,
} from '../lib/api';

interface MetricCatalogViewProps {
  onAskMetric: (question: string) => void;
  models?: SemanticModelSummary[];
  activeModelName?: string;
  onSelectModel?: (modelName: string) => void;
}

const FORMAT_LABELS: Record<string, string> = {
  currency_idr: 'IDR Currency',
  percentage: 'Percentage',
  integer: 'Integer',
  decimal: 'Decimal',
  float: 'Float',
};

export const MetricCatalogView: React.FC<MetricCatalogViewProps> = ({
  onAskMetric,
  models = [],
  activeModelName = 'nusantara_commerce',
  onSelectModel,
}) => {
  const [catalog, setCatalog] = useState<MetricCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [expandedSql, setExpandedSql] = useState<Record<string, boolean>>({});

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMetrics(activeModelName);
      setCatalog(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load metric catalog.'
      );
    } finally {
      setLoading(false);
    }
  }, [activeModelName]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const filteredMetrics = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    return catalog.metrics.filter((m) => {
      if (formatFilter !== 'all' && m.format !== formatFilter) return false;
      if (!q) return true;
      return (
        m.key.toLowerCase().includes(q) ||
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.formula_display.toLowerCase().includes(q) ||
        m.owner.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, formatFilter]);

  const filteredDimensions = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    if (!q) return catalog.dimensions;
    return catalog.dimensions.filter(
      (d) =>
        d.key.toLowerCase().includes(q) ||
        d.label.toLowerCase().includes(q) ||
        d.table.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    );
  }, [catalog, search]);

  const availableFormats = useMemo(() => {
    if (!catalog) return [];
    return Array.from(new Set(catalog.metrics.map((m) => m.format)));
  }, [catalog]);

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#0F1012] flex flex-col">
      {/* Header */}
      <header className="sticky top-[62px] lg:top-0 z-10 bg-[#0F1012] border-b border-white/[0.08] px-5 sm:px-8 h-[70px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-[21px] font-bold text-[#F7F8F8] leading-tight shrink-0">
            Metric Catalog
          </h1>
          {models.length > 0 && onSelectModel ? (
            <select
              value={activeModelName}
              onChange={(e) => onSelectModel(e.target.value)}
              aria-label="Select Semantic Model"
              className="hidden sm:inline px-2.5 py-1 bg-[#141518] border border-white/[0.1] rounded-md text-[12px] font-bold text-[#F7F8F8] truncate max-w-[260px] cursor-pointer"
            >
              {models.map((m) => (
                <option key={m.model_name} value={m.model_name}>
                  {m.display_name} v{m.version}
                </option>
              ))}
            </select>
          ) : (
            catalog && (
              <span className="hidden sm:inline px-2.5 py-0.5 bg-[#141518] border border-white/[0.12] rounded text-[12px] font-bold text-[#F7F8F8] truncate">
                {catalog.model_name} v{catalog.version} · {catalog.currency}
              </span>
            )
          )}
        </div>

        {catalog && (
          <div className="flex items-center gap-2.5 text-[13px] text-[#F7F8F8] font-bold tabular-nums shrink-0">
            <span className="px-2.5 py-0.5 bg-[#4EA7FC]/15 border border-white/[0.12] rounded">
              {catalog.metrics.length} metrics
            </span>
            <span className="px-2.5 py-0.5 bg-[#141518] border border-white/[0.12] rounded">
              {catalog.dimensions.length} dimensions
            </span>
          </div>
        )}
      </header>

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-8">
        {/* Search & Interactive Segmented Format Filter */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="relative flex-1 min-w-[240px] max-w-md bg-[#0F1012] border border-white/[0.1] rounded-md transition-shadow duration-100 focus-within:">
            <Search className="w-4 h-4 text-[#F7F8F8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search metrics, formulas, owners, dimensions..."
              aria-label="Search metric catalog"
              className="w-full pl-9 pr-3.5 py-2 bg-transparent text-[13.5px] font-semibold text-[#F7F8F8] placeholder:text-[#8A8F98] focus:outline-none"
            />
          </div>

          <div
            className="inline-flex border border-white/[0.1] rounded-md  divide-x divide-[#09090B] bg-[#0F1012]"
            role="group"
            aria-label="Filter metrics by value format"
          >
            <button
              type="button"
              onClick={() => setFormatFilter('all')}
              aria-pressed={formatFilter === 'all'}
              className={`px-3.5 py-2 text-[12.5px] font-bold transition-colors duration-150 ${
                formatFilter === 'all'
                  ? 'bg-[#09090B] text-[#FFFFFF]'
                  : 'bg-[#0F1012] text-[#F7F8F8] hover:bg-[#4EA7FC]/15'
              }`}
            >
              All formats
            </button>
            {availableFormats.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                aria-pressed={formatFilter === fmt}
                className={`px-3.5 py-2 text-[12.5px] font-bold transition-colors duration-150 ${
                  formatFilter === fmt
                    ? 'bg-[#09090B] text-[#FFFFFF]'
                    : 'bg-[#0F1012] text-[#F7F8F8] hover:bg-[#4EA7FC]/15'
                }`}
              >
                {FORMAT_LABELS[fmt] ?? humanizeIdentifier(fmt)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-[#09090B] border border-white/[0.1] rounded-md  text-[#FFFFFF] px-4 py-3.5 flex items-center justify-between text-[13.5px]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 bg-[#5E6AD2] border border-[#FFFFFF] shrink-0" />
              <span className="font-semibold">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="font-bold text-[#E5484D] hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="brutal-card-sm p-6 inline-flex items-center gap-3">
            <Loader2 className="w-4 h-4 text-[#E5484D] animate-spin" />
            <span className="text-[14px] font-bold text-[#F7F8F8]">
              Loading governed metrics from semantic_models/commerce.yaml...
            </span>
          </div>
        ) : (
          <div className="space-y-10 animate-stage-fade">
            {/* Governed Metrics Grid */}
            <section className="space-y-4">
              <h2 className="font-display text-[18px] font-bold text-[#F7F8F8]">
                Official governed metrics{' '}
                <span className="text-[13.5px] font-semibold text-[#8A8F98] tabular-nums">
                  ({filteredMetrics.length})
                </span>
              </h2>

              {filteredMetrics.length === 0 ? (
                <div className="brutal-card-sm p-8 text-center text-[14px] font-bold text-[#8A8F98]">
                  No metrics match your current search filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {filteredMetrics.map((metric) => {
                    const showRawSql = Boolean(expandedSql[metric.key]);
                    return (
                      <article
                        key={metric.key}
                        className="bg-[#0F1012] border border-white/[0.1] rounded-md p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-display text-[18px] font-bold text-[#F7F8F8] leading-snug">
                                {metric.label}
                              </h3>
                              <div className="flex items-center flex-wrap gap-2 mt-2 text-[12px]">
                                <span className="px-2 py-0.5 bg-[#5E6AD2] text-[#FFFFFF] border border-white/[0.12] rounded font-bold">
                                  {metric.key}
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#4EA7FC]/15 border border-white/[0.12] rounded font-bold text-[#F7F8F8]">
                                  {FORMAT_LABELS[metric.format] ??
                                    humanizeIdentifier(metric.format)}
                                </span>
                                <span className="font-semibold text-[#8A8F98]">
                                  {metric.base_table} · {metric.grain} grain
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onAskMetric(
                                  `Tampilkan ${metric.label} per bulan selama 6 bulan terakhir`
                                )
                              }
                              className="brutal-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-bold shrink-0"
                            >
                              <span>Query</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-[13.5px] font-medium text-[#8A8F98] leading-relaxed">
                            {metric.description}
                          </p>

                          {/* Formula / SQL Code Block */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-[12.5px] font-bold text-[#F7F8F8]">
                                {showRawSql
                                  ? 'Compiled SQL expression'
                                  : 'Business formula'}
                              </span>
                              <div
                                className="inline-flex border border-white/[0.1] rounded-md divide-x-2 divide-[#09090B]"
                                role="group"
                                aria-label={`Inspect formula or SQL for ${metric.label}`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSql((prev) => ({
                                      ...prev,
                                      [metric.key]: false,
                                    }))
                                  }
                                  className={`px-2.5 py-0.5 text-[12px] font-bold transition-colors duration-150 ${
                                    !showRawSql
                                      ? 'bg-[#09090B] text-[#FFFFFF]'
                                      : 'bg-[#0F1012] text-[#F7F8F8] hover:bg-[#4EA7FC]/15'
                                  }`}
                                >
                                  Formula
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSql((prev) => ({
                                      ...prev,
                                      [metric.key]: true,
                                    }))
                                  }
                                  className={`px-2.5 py-0.5 text-[12px] font-bold transition-colors duration-150 ${
                                    showRawSql
                                      ? 'bg-[#09090B] text-[#FFFFFF]'
                                      : 'bg-[#0F1012] text-[#F7F8F8] hover:bg-[#4EA7FC]/15'
                                  }`}
                                >
                                  SQL
                                </button>
                              </div>
                            </div>
                            <pre
                              className={`${
                                showRawSql ? 'sql-code-block-dark' : 'sql-code-block'
                              } px-3.5 py-2.5 overflow-x-auto whitespace-pre-wrap break-words`}
                            >
                              <code>
                                {showRawSql
                                  ? metric.sql_expression
                                  : metric.formula_display}
                              </code>
                            </pre>
                          </div>

                          {/* Mandatory Filters & Allowed Dimensions */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                            <div>
                              <div className="text-[12px] font-bold text-[#F7F8F8] mb-1.5">
                                Mandatory filters
                              </div>
                              {metric.mandatory_filters.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {metric.mandatory_filters.map((f, idx) => (
                                    <span
                                      key={idx}
                                      className="text-[12px] font-bold px-2 py-0.5 bg-[#141518] border border-white/[0.1] rounded-md text-[#F7F8F8]"
                                    >
                                      {f}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[12.5px] font-medium text-[#8A8F98]">
                                  None (all statuses included)
                                </span>
                              )}
                            </div>

                            <div>
                              <div className="text-[12px] font-bold text-[#F7F8F8] mb-1.5">
                                Allowed dimensions
                              </div>
                              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[12.5px] font-semibold text-[#F7F8F8]">
                                {metric.allowed_dimensions.map((dim) => (
                                  <span key={dim}>{dim}</span>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Business Caveats Block */}
                          {metric.caveats.length > 0 && (
                            <div className="border border-white/[0.1] rounded-md bg-[#E5484D]/10 px-3.5 py-2.5 space-y-1">
                              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#F7F8F8]">
                                <span
                                  className="w-2 h-2 bg-[#5E6AD2] border border-white/[0.12] rounded"
                                  aria-hidden="true"
                                />
                                <span>Business caveats</span>
                              </div>
                              {metric.caveats.map((caveat, cIdx) => (
                                <p
                                  key={cIdx}
                                  className="text-[12.5px] font-medium text-[#F7F8F8] leading-relaxed"
                                >
                                  {caveat}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-white/[0.08] text-[12.5px] font-semibold text-[#8A8F98]">
                          Owner:{' '}
                          <strong className="font-bold text-[#F7F8F8]">
                            {metric.owner}
                          </strong>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Official Dimensions Table */}
            <section className="space-y-3.5">
              <h2 className="font-display text-[18px] font-bold text-[#F7F8F8]">
                Official dimensions{' '}
                <span className="text-[13.5px] font-semibold text-[#8A8F98] tabular-nums">
                  ({filteredDimensions.length})
                </span>
              </h2>

              <div className="overflow-x-auto bg-[#0F1012] border border-white/[0.1] rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#141518] border-b border-white/[0.08]">
                      <th className="px-4 py-3 text-[12.5px] font-bold text-[#F7F8F8]">
                        Dimension
                      </th>
                      <th className="px-4 py-3 text-[12.5px] font-bold text-[#F7F8F8]">
                        Gold source
                      </th>
                      <th className="px-4 py-3 text-[12.5px] font-bold text-[#F7F8F8]">
                        Type &amp; grains
                      </th>
                      <th className="px-4 py-3 text-[12.5px] font-bold text-[#F7F8F8]">
                        Description
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#0F1012]">
                    {filteredDimensions.map((dim) => (
                      <tr
                        key={dim.key}
                        className="hover:bg-[#141518] transition-colors duration-150"
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="text-[13.5px] font-bold text-[#F7F8F8]">
                            {dim.label}
                          </div>
                          <div className="text-[12.5px] font-bold text-[#5E6AD2] mt-0.5">
                            {dim.key}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="text-[12.5px] font-bold px-2 py-0.5 bg-[#141518] border border-white/[0.1] rounded-md text-[#F7F8F8]">
                            {dim.table}.{dim.column}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center flex-wrap gap-2 text-[12.5px]">
                            <span className="px-2 py-0.5 bg-[#4EA7FC]/15 border border-white/[0.12] rounded font-bold text-[#F7F8F8]">
                              {humanizeIdentifier(dim.type)}
                            </span>
                            {dim.supported_grains && dim.supported_grains.length > 0 && (
                              <span className="font-semibold text-[#8A8F98]">
                                · {dim.supported_grains.join(', ')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[13.5px] font-medium text-[#8A8F98]">
                          {dim.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
