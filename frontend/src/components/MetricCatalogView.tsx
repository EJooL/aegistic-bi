import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ArrowRight, Loader2, AlertTriangle } from 'lucide-react';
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
    <div className="flex-1 min-w-0 min-h-screen bg-[#08090A] flex flex-col">
      {/* Header */}
      <header className="sticky top-[56px] lg:top-0 z-10 bg-[#0F1012]/95 backdrop-blur border-b border-white/[0.08] px-5 sm:px-8 h-[60px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-[17px] font-semibold text-[#F7F8F8] tracking-[-0.02em] leading-tight shrink-0">
            Metric Catalog
          </h1>
          {models.length > 0 && onSelectModel ? (
            <select
              value={activeModelName}
              onChange={(e) => onSelectModel(e.target.value)}
              aria-label="Select Semantic Model"
              className="hidden sm:inline px-2.5 py-1 bg-[#141518] border border-white/[0.08] hover:border-white/[0.16] rounded-md text-[12px] font-medium text-[#F7F8F8] truncate max-w-[260px] cursor-pointer focus:outline-none focus:border-white/[0.24]"
            >
              {models.map((m) => (
                <option key={m.model_name} value={m.model_name}>
                  {m.display_name} v{m.version}
                </option>
              ))}
            </select>
          ) : (
            catalog && (
              <span className="hidden sm:inline px-2.5 py-0.5 bg-[#141518] border border-white/[0.08] rounded-md text-[12px] font-medium text-[#8A8F98] truncate">
                {catalog.model_name} v{catalog.version} · {catalog.currency}
              </span>
            )
          )}
        </div>

        {catalog && (
          <div className="flex items-center gap-2 text-[12px] font-medium tabular-nums shrink-0">
            <span className="px-2.5 py-0.5 bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 rounded-md text-[#4EA7FC]">
              {catalog.metrics.length} metrics
            </span>
            <span className="px-2.5 py-0.5 bg-[#141518] border border-white/[0.08] rounded-md text-[#8A8F98]">
              {catalog.dimensions.length} dimensions
            </span>
          </div>
        )}
      </header>

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-8">
        {/* Search & Segmented Format Filter */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="relative flex-1 min-w-[240px] max-w-md bg-[#0F1012] border border-white/[0.1] focus-within:border-white/[0.24] rounded-md transition-colors">
            <Search className="w-4 h-4 text-[#8A8F98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search metrics, formulas, owners, dimensions..."
              aria-label="Search metric catalog"
              className="w-full pl-9 pr-3.5 py-2 bg-transparent text-[13px] text-[#F7F8F8] placeholder:text-[#5F646D] focus:outline-none"
            />
          </div>

          <div
            className="inline-flex flex-wrap items-center p-0.5 bg-[#141518] border border-white/[0.08] rounded-md"
            role="group"
            aria-label="Filter metrics by value format"
          >
            <button
              type="button"
              onClick={() => setFormatFilter('all')}
              aria-pressed={formatFilter === 'all'}
              className={`px-3 py-1.5 rounded text-[12px] font-medium transition-colors ${
                formatFilter === 'all'
                  ? 'bg-[#24262C] text-[#F7F8F8]'
                  : 'text-[#8A8F98] hover:text-[#F7F8F8]'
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
                className={`px-3 py-1.5 rounded text-[12px] font-medium transition-colors ${
                  formatFilter === fmt
                    ? 'bg-[#24262C] text-[#F7F8F8]'
                    : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                }`}
              >
                {FORMAT_LABELS[fmt] ?? humanizeIdentifier(fmt)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-[#E5484D]/10 border border-[#E5484D]/30 rounded-lg text-[#F7F8F8] px-4 py-3 flex items-center justify-between text-[13px]">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="font-medium text-[#FCA5A5] hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-[#0F1012] border border-white/[0.08] rounded-lg px-5 py-4 inline-flex items-center gap-3">
            <Loader2 className="w-4 h-4 text-[#4EA7FC] animate-spin" />
            <span className="text-[13.5px] font-medium text-[#F7F8F8]">
              Loading governed metrics from semantic catalog...
            </span>
          </div>
        ) : (
          <div className="space-y-10 animate-stage-fade">
            {/* Governed Metrics Grid */}
            <section className="space-y-4">
              <h2 className="font-display text-[15.5px] font-semibold text-[#F7F8F8]">
                Official governed metrics{' '}
                <span className="text-[13px] font-normal text-[#8A8F98] tabular-nums">
                  ({filteredMetrics.length})
                </span>
              </h2>

              {filteredMetrics.length === 0 ? (
                <div className="bg-[#0F1012] border border-white/[0.08] rounded-lg p-8 text-center text-[13.5px] text-[#8A8F98]">
                  No metrics match your current search filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {filteredMetrics.map((metric) => {
                    const showRawSql = Boolean(expandedSql[metric.key]);
                    return (
                      <article
                        key={metric.key}
                        className="bg-[#0F1012] border border-white/[0.08] rounded-lg p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-display text-[16px] font-semibold text-[#F7F8F8] leading-snug">
                                {metric.label}
                              </h3>
                              <div className="flex items-center flex-wrap gap-2 mt-2 text-[11.5px]">
                                <span className="px-2 py-0.5 bg-[#141518] text-[#F7F8F8] border border-white/[0.1] rounded-md font-medium">
                                  {metric.key}
                                </span>
                                <span className="px-2 py-0.5 bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 rounded-md font-medium text-[#4EA7FC]">
                                  {FORMAT_LABELS[metric.format] ??
                                    humanizeIdentifier(metric.format)}
                                </span>
                                <span className="text-[#8A8F98]">
                                  {metric.base_table} · {metric.grain} grain
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onAskMetric(
                                  `Show monthly ${metric.label} over the last 6 months`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[12px] font-medium shrink-0 transition-colors"
                            >
                              <span>Query</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                            {metric.description}
                          </p>

                          {/* Formula / SQL Code Block */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-[12px] font-medium text-[#8A8F98]">
                                {showRawSql
                                  ? 'Compiled SQL expression'
                                  : 'Business formula'}
                              </span>
                              <div
                                className="inline-flex p-0.5 bg-[#141518] border border-white/[0.08] rounded-md"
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
                                  className={`px-2 py-0.5 rounded text-[11.5px] font-medium transition-colors ${
                                    !showRawSql
                                      ? 'bg-[#24262C] text-[#F7F8F8]'
                                      : 'text-[#8A8F98] hover:text-[#F7F8F8]'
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
                                  className={`px-2 py-0.5 rounded text-[11.5px] font-medium transition-colors ${
                                    showRawSql
                                      ? 'bg-[#24262C] text-[#F7F8F8]'
                                      : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                                  }`}
                                >
                                  SQL
                                </button>
                              </div>
                            </div>
                            <pre className="bg-[#0B0C0E] border border-white/[0.08] rounded-md font-mono text-[12px] leading-relaxed text-[#D1D5DB] px-3.5 py-2.5 overflow-x-auto whitespace-pre-wrap break-words">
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
                              <div className="text-[11.5px] font-medium text-[#8A8F98] mb-1.5">
                                Mandatory filters
                              </div>
                              {metric.mandatory_filters.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {metric.mandatory_filters.map((f, idx) => (
                                    <span
                                      key={idx}
                                      className="text-[11.5px] font-medium px-2 py-0.5 bg-[#141518] border border-white/[0.08] rounded-md text-[#F7F8F8]"
                                    >
                                      {f}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[12px] text-[#5F646D]">
                                  None (all statuses included)
                                </span>
                              )}
                            </div>

                            <div>
                              <div className="text-[11.5px] font-medium text-[#8A8F98] mb-1.5">
                                Allowed dimensions
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {metric.allowed_dimensions.map((dim) => (
                                  <span
                                    key={dim}
                                    className="text-[11.5px] px-2 py-0.5 rounded-md bg-[#141518] border border-white/[0.06] text-[#D1D5DB]"
                                  >
                                    {dim}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Business Caveats Block */}
                          {metric.caveats.length > 0 && (
                            <div className="border border-[#E5484D]/25 rounded-md bg-[#E5484D]/[0.07] px-3.5 py-2.5 space-y-1">
                              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#FCA5A5]">
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[#E5484D]"
                                  aria-hidden="true"
                                />
                                <span>Business caveats</span>
                              </div>
                              {metric.caveats.map((caveat, cIdx) => (
                                <p
                                  key={cIdx}
                                  className="text-[12px] text-[#D1D5DB] leading-relaxed"
                                >
                                  {caveat}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-white/[0.06] text-[12px] text-[#5F646D]">
                          Owner:{' '}
                          <span className="font-medium text-[#D1D5DB]">
                            {metric.owner}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Official Dimensions Table */}
            <section className="space-y-3.5">
              <h2 className="font-display text-[15.5px] font-semibold text-[#F7F8F8]">
                Official dimensions{' '}
                <span className="text-[13px] font-normal text-[#8A8F98] tabular-nums">
                  ({filteredDimensions.length})
                </span>
              </h2>

              <div className="overflow-x-auto bg-[#0F1012] border border-white/[0.08] rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#141518] border-b border-white/[0.08]">
                      <th className="px-4 py-2.5 text-[12px] font-medium text-[#8A8F98]">
                        Dimension
                      </th>
                      <th className="px-4 py-2.5 text-[12px] font-medium text-[#8A8F98]">
                        Gold source
                      </th>
                      <th className="px-4 py-2.5 text-[12px] font-medium text-[#8A8F98]">
                        Type &amp; grains
                      </th>
                      <th className="px-4 py-2.5 text-[12px] font-medium text-[#8A8F98]">
                        Description
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#0F1012]">
                    {filteredDimensions.map((dim) => (
                      <tr
                        key={dim.key}
                        className="hover:bg-[#141518] transition-colors"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="text-[13px] font-medium text-[#F7F8F8]">
                            {dim.label}
                          </div>
                          <div className="text-[11.5px] text-[#4EA7FC] mt-0.5">
                            {dim.key}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="text-[12px] px-2 py-0.5 bg-[#141518] border border-white/[0.08] rounded-md text-[#D1D5DB]">
                            {dim.table}.{dim.column}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center flex-wrap gap-2 text-[12px]">
                            <span className="px-2 py-0.5 bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 rounded-md font-medium text-[#4EA7FC]">
                              {humanizeIdentifier(dim.type)}
                            </span>
                            {dim.supported_grains &&
                              dim.supported_grains.length > 0 && (
                                <span className="text-[#8A8F98]">
                                  · {dim.supported_grains.join(', ')}
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[13px] text-[#8A8F98]">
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
