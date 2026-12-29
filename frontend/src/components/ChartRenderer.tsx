import React, { useId, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
  ReferenceLine,
} from 'recharts';
import { TrendingUp, TrendingDown } from 'lucide-react';
import {
  SERIES_PALETTE,
  formatAxisTick,
  formatValue,
  isNumericFormat,
  type ChartCustomization,
  type ChartSpec,
  type ChartType,
  type ColumnMeta,
  type DataRow,
  type ValueFormat,
} from '../lib/api';

interface ChartRendererProps {
  chartSpec: ChartSpec | null;
  columns: ColumnMeta[];
  data: DataRow[];
  compact?: boolean;
  hasPartialPeriod?: boolean;
  chartTypeOverride?: ChartType | null;
  customization?: ChartCustomization;
  primaryColor?: string;
  showLabels?: boolean;
  showGrid?: boolean;
  onDrillDown?: (value: string) => void;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: CustomTooltipPayloadItem[];
  formatByKey: Record<string, ValueFormat>;
  partialLabel?: string | null;
}

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  label,
  payload,
  formatByKey,
  partialLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const isPartialPoint = Boolean(partialLabel && String(label) === partialLabel);

  return (
    <div className="bg-[#141518] border border-white/[0.12] rounded-md px-3.5 py-2.5 min-w-[188px] shadow-xl">
      {label !== undefined && label !== null && (
        <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-white/[0.08]">
          <span className="text-[12px] font-semibold text-[#F7F8F8] tabular-nums">
            {String(label)}
          </span>
          {isPartialPoint && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#E5484D]/15 text-[#E5484D] text-[10.5px] font-medium">
              Open month
            </span>
          )}
        </div>
      )}
      <div className="space-y-1.5">
        {payload.map((entry, idx) => {
          const dataKey = String(entry.dataKey ?? '');
          const fmt = formatByKey[dataKey] ?? 'decimal';
          return (
            <div
              key={`${dataKey}-${idx}`}
              className="flex items-center justify-between gap-5 text-[12px]"
            >
              <span className="flex items-center gap-2 font-medium text-[#8A8F98]">
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color ?? '#4EA7FC' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-semibold text-[#F7F8F8] tabular-nums">
                {formatValue(entry.value ?? null, fmt, { compactCurrency: false })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface LineDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  color: string;
  lastIndex: number;
  hasPartialPeriod: boolean;
  multiColorPalette?: string[];
}

const renderSeriesDot = ({
  cx,
  cy,
  index,
  color,
  lastIndex,
  hasPartialPeriod,
  multiColorPalette,
}: LineDotProps) => {
  if (typeof cx !== 'number' || typeof cy !== 'number') return <g />;

  const isPartialLastPoint =
    hasPartialPeriod && typeof index === 'number' && index === lastIndex;

  if (isPartialLastPoint) {
    return (
      <g key={`partial-dot-${index}`}>
        <circle
          cx={cx}
          cy={cy}
          r={8}
          fill="none"
          stroke="#E5484D"
          strokeWidth={1.5}
          strokeDasharray="3 2"
        />
        <circle
          cx={cx}
          cy={cy}
          r={4}
          fill="#0F1012"
          stroke="#E5484D"
          strokeWidth={2}
        />
      </g>
    );
  }

  const dotColor =
    multiColorPalette && typeof index === 'number'
      ? multiColorPalette[index % multiColorPalette.length]
      : color;

  return (
    <circle
      key={`dot-${index}`}
      cx={cx}
      cy={cy}
      r={multiColorPalette ? 3.5 : 3}
      fill={multiColorPalette ? dotColor : '#0F1012'}
      stroke={dotColor}
      strokeWidth={1.75}
    />
  );
};

const EXTENDED_PALETTE = [
  '#4EA7FC',
  '#5E6AD2',
  '#34D399',
  '#26B5CE',
  '#F59E0B',
  '#E5484D',
  '#8A8F98',
] as const;

function buildPalette(primaryColor?: string): string[] {
  if (!primaryColor) return [...SERIES_PALETTE, '#34D399', '#F59E0B'];
  const normalized = primaryColor.toUpperCase();
  const rest = EXTENDED_PALETTE.filter((c) => c.toUpperCase() !== normalized);
  return [primaryColor, ...rest];
}

function resolveSeriesColor(
  index: number,
  key: string,
  primaryColor?: string
): string {
  if (index === 0 && primaryColor) {
    return primaryColor;
  }
  const lower = key.toLowerCase();
  if (
    lower.includes('refund') ||
    lower.includes('cancel') ||
    lower.includes('error')
  ) {
    return '#E5484D';
  }
  const palette = buildPalette(primaryColor);
  return palette[index % palette.length];
}

function getFormatFamily(fmt: ValueFormat): string {
  if (fmt === 'percentage') return 'percentage';
  if (fmt === 'currency_idr') return 'currency_idr';
  return 'number';
}

function formatDataLabel(value: unknown, fmt: ValueFormat): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '';
  if (fmt === 'currency_idr') {
    return formatValue(num, 'currency_idr', { compactCurrency: true });
  }
  if (fmt === 'percentage') {
    return formatValue(num, 'percentage');
  }
  return formatAxisTick(num, fmt);
}

function truncateCategoryLabel(value: unknown, maxLen: number): string {
  const str = String(value ?? '');
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

const AXIS_TICK_STYLE = {
  fill: '#8A8F98',
  fontSize: 11.5,
  fontWeight: 500,
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
  fontVariantNumeric: 'tabular-nums',
};

const DATA_LABEL_STYLE: React.CSSProperties = {
  fill: '#D1D5DB',
  fontSize: 10.5,
  fontWeight: 500,
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
};

const HEIGHT_PRESET_PX: Record<'compact' | 'standard' | 'tall', number> = {
  compact: 240,
  standard: 320,
  tall: 420,
};

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  chartSpec,
  columns,
  data,
  compact = false,
  hasPartialPeriod = false,
  chartTypeOverride = null,
  customization,
  primaryColor,
  showLabels,
  showGrid,
  onDrillDown,
}) => {
  const gradientPrefix = useId().replace(/:/g, '');

  const effectiveType: ChartType =
    chartTypeOverride ??
    customization?.chartType ??
    chartSpec?.chart_type ??
    'table';
  const yKeys = chartSpec?.y_keys ?? [];

  const effectivePrimaryColor = customization?.primaryColor ?? primaryColor;
  const effectiveShowGrid = customization?.showGrid ?? showGrid ?? true;
  const effectiveMultiColor = Boolean(customization?.multiColor);
  const effectiveBarRadius = customization?.barRadius === 'sharp' ? 0 : 4;
  const effectiveShowLegend =
    customization?.showLegend !== undefined
      ? customization.showLegend
      : yKeys.length > 1;
  const effectiveSortOrder = customization?.sortOrder ?? 'default';
  const effectiveTopN =
    typeof customization?.topN === 'number' && customization.topN > 0
      ? customization.topN
      : null;

  const refLineVal =
    typeof customization?.referenceLineValue === 'number' &&
    Number.isFinite(customization.referenceLineValue)
      ? customization.referenceLineValue
      : null;

  const resolvedLabelsPref = customization?.showLabels ?? showLabels;
  const effectiveShowLabels =
    resolvedLabelsPref !== undefined
      ? resolvedLabelsPref
      : effectiveType === 'bar' || effectiveType === 'horizontal_bar';

  const palette = useMemo(
    () => buildPalette(effectivePrimaryColor),
    [effectivePrimaryColor]
  );

  const formatByKey = useMemo(() => {
    const map: Record<string, ValueFormat> = {};
    columns.forEach((col) => {
      map[col.key] = col.format;
    });
    yKeys.forEach((y) => {
      map[y.key] = y.format;
    });
    return map;
  }, [columns, yKeys]);

  const xKey = chartSpec?.x_key ?? null;

  // Sort & slice raw rows for table consistency
  const processedRawRows = useMemo(() => {
    if (!data || data.length === 0) return [];
    let rows = [...data];
    const primaryMetricKey =
      yKeys[0]?.key ?? columns.find((c) => c.is_metric)?.key ?? null;
    const labelKey =
      xKey ?? columns.find((c) => !c.is_metric)?.key ?? columns[0]?.key ?? null;

    if (effectiveSortOrder === 'desc' && primaryMetricKey) {
      rows.sort(
        (a, b) =>
          (Number(b[primaryMetricKey]) || 0) -
          (Number(a[primaryMetricKey]) || 0)
      );
    } else if (effectiveSortOrder === 'asc' && primaryMetricKey) {
      rows.sort(
        (a, b) =>
          (Number(a[primaryMetricKey]) || 0) -
          (Number(b[primaryMetricKey]) || 0)
      );
    } else if (effectiveSortOrder === 'alpha' && labelKey) {
      rows.sort((a, b) =>
        String(a[labelKey] ?? '').localeCompare(String(b[labelKey] ?? ''))
      );
    }

    if (effectiveTopN !== null) {
      rows = rows.slice(0, effectiveTopN);
    }
    return rows;
  }, [data, yKeys, columns, xKey, effectiveSortOrder, effectiveTopN]);

  const chartData = useMemo(() => {
    if (!xKey || processedRawRows.length === 0) return [];
    return processedRawRows.map((row) => {
      const normalized: Record<string, string | number | null> = {
        [xKey]:
          row[xKey] !== null && row[xKey] !== undefined ? String(row[xKey]) : '—',
      };
      yKeys.forEach((y) => {
        const val = row[y.key];
        const num = typeof val === 'number' ? val : Number(val);
        normalized[y.key] = Number.isFinite(num) ? num : 0;
      });
      return normalized;
    });
  }, [processedRawRows, xKey, yKeys]);

  // Automatic Period-over-Period delta badge for time-series (line / area)
  const periodDelta = useMemo(() => {
    if (
      (effectiveType !== 'line' && effectiveType !== 'area') ||
      yKeys.length === 0 ||
      chartData.length < 2
    ) {
      return null;
    }
    const primaryKey = yKeys[0].key;
    const currIdx =
      hasPartialPeriod && chartData.length >= 3
        ? chartData.length - 2
        : chartData.length - 1;
    const prevIdx = currIdx - 1;
    if (prevIdx < 0) return null;

    const currVal = Number(chartData[currIdx][primaryKey]);
    const prevVal = Number(chartData[prevIdx][primaryKey]);
    if (!Number.isFinite(currVal) || !Number.isFinite(prevVal) || prevVal === 0) {
      return null;
    }

    const pct = ((currVal - prevVal) / Math.abs(prevVal)) * 100;
    const isPositive = pct >= 0;
    const formatted = `${isPositive ? '+' : ''}${pct.toFixed(1)}% vs prev`;
    const comparisonNote =
      hasPartialPeriod && chartData.length >= 3
        ? `${String(chartData[currIdx][xKey ?? ''])} vs ${String(chartData[prevIdx][xKey ?? ''])}`
        : null;
    return { pct, isPositive, formatted, comparisonNote };
  }, [effectiveType, yKeys, chartData, hasPartialPeriod, xKey]);

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-44 rounded-lg border border-dashed border-white/[0.12] bg-[#141518] text-[13px] text-[#8A8F98]">
        No data rows returned for this query.
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 1. Linear Obsidian KPI Cards
  // -------------------------------------------------------------------------
  if (effectiveType === 'kpi') {
    const firstRow = data[0];
    const metricCols =
      yKeys.length > 0
        ? yKeys.map((y) => ({ key: y.key, label: y.label, format: y.format }))
        : columns
            .filter((c) => c.is_metric)
            .map((c) => ({ key: c.key, label: c.label, format: c.format }));

    const cardsToShow =
      metricCols.length > 0
        ? metricCols
        : columns.map((c) => ({ key: c.key, label: c.label, format: c.format }));

    return (
      <div
        className={`grid gap-4 ${
          cardsToShow.length === 1
            ? 'grid-cols-1'
            : cardsToShow.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {cardsToShow.map((m, idx) => {
          const rawVal = firstRow[m.key];
          const accent = resolveSeriesColor(idx, m.key, effectivePrimaryColor);
          const primaryText = formatValue(rawVal, m.format, {
            compactCurrency: m.format === 'currency_idr' && compact,
          });
          const fullPrecision =
            m.format === 'currency_idr' && compact
              ? formatValue(rawVal, m.format, { compactCurrency: false })
              : null;

          return (
            <div
              key={m.key}
              className="bg-[#141518] border border-white/[0.08] rounded-lg p-5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[12.5px] font-medium text-[#8A8F98]">
                  {m.label}
                </span>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: accent }}
                />
              </div>
              <div
                className={`kpi-number font-semibold text-[#F7F8F8] ${
                  compact ? 'text-[26px]' : 'text-[34px]'
                } leading-none`}
              >
                {primaryText}
              </div>
              {fullPrecision && (
                <div className="mt-2 text-[12px] text-[#8A8F98] tabular-nums">
                  {fullPrecision}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. Linear Obsidian Table View
  // -------------------------------------------------------------------------
  if (effectiveType === 'table' || !xKey || yKeys.length === 0) {
    const visibleCols =
      columns.length > 0
        ? columns
        : Object.keys(processedRawRows[0] ?? data[0]).map((k) => ({
            key: k,
            label: k,
            format: typeof data[0][k] === 'number' ? 'decimal' : 'string',
            is_metric: typeof data[0][k] === 'number',
          }));

    const rowsToRender =
      effectiveTopN !== null
        ? processedRawRows
        : compact
          ? processedRawRows.slice(0, 6)
          : processedRawRows;

    return (
      <div className="overflow-x-auto border border-white/[0.08] rounded-lg">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#141518] border-b border-white/[0.08]">
              {visibleCols.map((col) => {
                const numeric = col.is_metric || isNumericFormat(col.format);
                return (
                  <th
                    key={col.key}
                    className={`px-3.5 py-2.5 text-[12px] font-medium text-[#8A8F98] whitespace-nowrap ${
                      numeric ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] bg-[#0F1012]">
            {rowsToRender.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="hover:bg-[#141518] transition-colors duration-150"
              >
                {visibleCols.map((col) => {
                  const numeric = col.is_metric || isNumericFormat(col.format);
                  return (
                    <td
                      key={col.key}
                      className={`px-3.5 py-2.5 text-[13px] whitespace-nowrap ${
                        numeric
                          ? 'text-right font-medium text-[#F7F8F8] tabular-nums'
                          : 'text-left text-[#F7F8F8]'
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
    );
  }

  // -------------------------------------------------------------------------
  // 3. Shared Height, Axis, Reference Line & Delta Computations
  // -------------------------------------------------------------------------
  const chartHeight = customization?.height
    ? HEIGHT_PRESET_PX[customization.height]
    : compact
      ? 240
      : 320;

  const primaryFamily = getFormatFamily(yKeys[0].format);
  const secondarySeries = yKeys.find(
    (y) => getFormatFamily(y.format) !== primaryFamily
  );
  const hasDualAxis = Boolean(secondarySeries);

  const refLabelText =
    refLineVal !== null
      ? customization?.referenceLineLabel?.trim() ||
        `Target: ${formatDataLabel(refLineVal, yKeys[0].format)}`
      : '';

  const lastIndex = chartData.length - 1;
  const lastXLabel =
    hasPartialPeriod && lastIndex >= 0
      ? String(chartData[lastIndex][xKey])
      : null;

  const deltaBadge = periodDelta ? (
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="inline-flex items-center gap-1.5">
        <span
          title={periodDelta.comparisonNote ?? undefined}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium tabular-nums border ${
            periodDelta.isPositive
              ? 'bg-[#34D399]/10 border-[#34D399]/25 text-[#34D399]'
              : 'bg-[#E5484D]/10 border-[#E5484D]/25 text-[#E5484D]'
          }`}
        >
          {periodDelta.isPositive ? (
            <TrendingUp className="w-3 h-3" />
          ) : (
            <TrendingDown className="w-3 h-3" />
          )}
          <span>{periodDelta.formatted}</span>
        </span>
        {periodDelta.comparisonNote && (
          <span className="text-[11px] text-[#5F646D] tabular-nums">
            ({periodDelta.comparisonNote})
          </span>
        )}
      </div>
    </div>
  ) : null;

  // -------------------------------------------------------------------------
  // 4. Donut Chart Mode
  // -------------------------------------------------------------------------
  if (effectiveType === 'donut') {
    const primarySeries = yKeys[0];
    const donutSlices = chartData
      .map((row, idx) => ({
        name: String(row[xKey] ?? '—'),
        value: Math.max(0, Number(row[primarySeries.key]) || 0),
        color: palette[idx % palette.length],
      }))
      .filter((s) => s.value > 0);

    const total = donutSlices.reduce((acc, s) => acc + s.value, 0);
    const donutHeight = customization?.height
      ? HEIGHT_PRESET_PX[customization.height]
      : compact
        ? 235
        : 320;

    return (
      <div
        className={`grid grid-cols-1 ${
          effectiveShowLegend ? 'md:grid-cols-12' : ''
        } gap-5 items-center bg-[#0F1012]`}
      >
        <div
          className={`${effectiveShowLegend ? 'md:col-span-6' : ''} relative`}
          style={{ height: donutHeight }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={donutSlices}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={compact ? '54%' : '58%'}
                outerRadius={
                  compact
                    ? effectiveShowLabels
                      ? '74%'
                      : '82%'
                    : effectiveShowLabels
                      ? '78%'
                      : '86%'
                }
                paddingAngle={2}
                stroke="#0F1012"
                strokeWidth={2}
                label={
                  effectiveShowLabels
                    ? ({ percent }: { percent?: number }) =>
                        percent && percent >= 0.05
                          ? `${(percent * 100).toFixed(0)}%`
                          : ''
                    : false
                }
                labelLine={
                  effectiveShowLabels ? { stroke: 'rgba(255,255,255,0.2)' } : false
                }
                onClick={(entry) => {
                  if (onDrillDown && entry?.name) {
                    onDrillDown(String(entry.name));
                  }
                }}
                style={onDrillDown ? { cursor: 'pointer' } : undefined}
              >
                {donutSlices.map((slice) => (
                  <Cell key={slice.name} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip
                content={
                  <CustomChartTooltip
                    formatByKey={{ value: primarySeries.format }}
                  />
                }
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className="text-[11px] font-medium text-[#8A8F98] truncate max-w-[120px]">
              {primarySeries.label}
            </span>
            <span className="kpi-number text-[18px] font-semibold text-[#F7F8F8] mt-0.5">
              {formatValue(total, primarySeries.format, { compactCurrency: true })}
            </span>
          </div>
        </div>

        {effectiveShowLegend && (
          <div className="md:col-span-6 space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {donutSlices.map((slice) => {
              const share = total > 0 ? (slice.value / total) * 100 : 0;
              return (
                <button
                  key={slice.name}
                  type="button"
                  onClick={() => onDrillDown?.(slice.name)}
                  disabled={!onDrillDown}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md border border-white/[0.06] bg-[#141518] text-left transition-colors ${
                    onDrillDown
                      ? 'hover:bg-[#1A1B1F] hover:border-white/[0.14]'
                      : ''
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-[12.5px] font-medium text-[#F7F8F8] truncate">
                      {slice.name}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 shrink-0 tabular-nums text-[12px]">
                    <span className="text-[#8A8F98]">{share.toFixed(1)}%</span>
                    <span className="font-semibold text-[#F7F8F8]">
                      {formatValue(slice.value, primarySeries.format, {
                        compactCurrency: true,
                      })}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 5. Horizontal Bar Chart Mode (Ranked Category Comparison)
  // -------------------------------------------------------------------------
  if (effectiveType === 'horizontal_bar') {
    const hHeight = customization?.height
      ? HEIGHT_PRESET_PX[customization.height]
      : Math.max(
          compact ? 240 : 310,
          Math.min(440, chartData.length * 36 + 48)
        );

    return (
      <div style={{ width: '100%', height: hHeight }} className="bg-[#0F1012]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{
              top: 8,
              right: effectiveShowLabels ? 72 : 24,
              left: 8,
              bottom: 6,
            }}
            onClick={(state) => {
              if (!onDrillDown) return;
              const rawLabel = state?.activeLabel;
              if (
                rawLabel !== undefined &&
                rawLabel !== null &&
                String(rawLabel).trim()
              ) {
                onDrillDown(String(rawLabel));
              }
            }}
            style={onDrillDown ? { cursor: 'pointer' } : undefined}
          >
            {effectiveShowGrid && (
              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
                horizontal={false}
              />
            )}
            <XAxis
              type="number"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
              tickFormatter={(v: number) => formatAxisTick(v, yKeys[0].format)}
            />
            <YAxis
              type="category"
              dataKey={xKey}
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={false}
              width={compact ? 112 : 148}
              tickFormatter={(v: unknown) =>
                truncateCategoryLabel(v, compact ? 16 : 22)
              }
            />
            <Tooltip
              content={<CustomChartTooltip formatByKey={formatByKey} />}
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            />
            {effectiveShowLegend && (
              <Legend
                wrapperStyle={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: '#8A8F98',
                  paddingTop: 8,
                  fontFamily: 'Inter, sans-serif',
                }}
              />
            )}
            {refLineVal !== null && (
              <ReferenceLine
                x={refLineVal}
                stroke="#34D399"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: refLabelText,
                  position: 'insideTopRight',
                  fill: '#34D399',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            )}
            {yKeys.map((series, idx) => {
              const color = resolveSeriesColor(
                idx,
                series.key,
                effectivePrimaryColor
              );
              return (
                <Bar
                  key={series.key}
                  dataKey={series.key}
                  name={series.label}
                  fill={color}
                  radius={[0, effectiveBarRadius, effectiveBarRadius, 0]}
                  barSize={yKeys.length > 1 ? 14 : 20}
                  cursor={onDrillDown ? 'pointer' : undefined}
                >
                  {effectiveMultiColor && idx === 0 &&
                    chartData.map((_, cIdx) => (
                      <Cell
                        key={`hbar-cell-${cIdx}`}
                        fill={palette[cIdx % palette.length]}
                      />
                    ))}
                  {effectiveShowLabels && (
                    <LabelList
                      dataKey={series.key}
                      position="right"
                      style={DATA_LABEL_STYLE}
                      formatter={(val: unknown) =>
                        formatDataLabel(val, series.format)
                      }
                    />
                  )}
                </Bar>
              );
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 6. Composed Chart Mode (Bar + Line Combo with Dual-Axis Support)
  // -------------------------------------------------------------------------
  if (effectiveType === 'composed') {
    const primarySeries = yKeys[0];
    const lineSeriesList = yKeys.slice(1);
    const barColor = resolveSeriesColor(
      0,
      primarySeries.key,
      effectivePrimaryColor
    );
    const singleOverlayColor = resolveSeriesColor(
      1,
      `${primarySeries.key}_trend`,
      effectivePrimaryColor
    );

    return (
      <div style={{ width: '100%', height: chartHeight }} className="bg-[#0F1012]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{
              top: effectiveShowLabels ? 22 : 12,
              right: hasDualAxis ? 18 : 20,
              left: 8,
              bottom: 6,
            }}
            onClick={(state) => {
              if (!onDrillDown) return;
              const rawLabel = state?.activeLabel;
              if (
                rawLabel !== undefined &&
                rawLabel !== null &&
                String(rawLabel).trim()
              ) {
                onDrillDown(String(rawLabel));
              }
            }}
            style={onDrillDown ? { cursor: 'pointer' } : undefined}
          >
            {effectiveShowGrid && (
              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
                vertical={false}
              />
            )}
            <XAxis
              dataKey={xKey}
              tick={AXIS_TICK_STYLE}
              tickLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
              interval={chartData.length > 8 ? 'preserveStartEnd' : 0}
              angle={chartData.length > 6 && chartData.length <= 10 ? -18 : 0}
              textAnchor={
                chartData.length > 6 && chartData.length <= 10
                  ? 'end'
                  : 'middle'
              }
              height={chartData.length > 6 && chartData.length <= 10 ? 52 : 30}
            />
            <YAxis
              yAxisId="left"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={false}
              width={82}
              tickFormatter={(v: number) =>
                formatAxisTick(v, primarySeries.format)
              }
            />
            {hasDualAxis && secondarySeries && (
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={AXIS_TICK_STYLE}
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={(v: number) =>
                  formatAxisTick(v, secondarySeries.format)
                }
              />
            )}
            <Tooltip
              content={
                <CustomChartTooltip
                  formatByKey={formatByKey}
                  partialLabel={lastXLabel}
                />
              }
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            />
            {effectiveShowLegend && (
              <Legend
                wrapperStyle={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: '#8A8F98',
                  paddingTop: 10,
                  fontFamily: 'Inter, sans-serif',
                }}
              />
            )}
            {refLineVal !== null && (
              <ReferenceLine
                y={refLineVal}
                yAxisId="left"
                stroke="#34D399"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: refLabelText,
                  position: 'insideTopRight',
                  fill: '#34D399',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            )}
            <Bar
              yAxisId="left"
              dataKey={primarySeries.key}
              name={primarySeries.label}
              fill={barColor}
              fillOpacity={0.85}
              radius={[effectiveBarRadius, effectiveBarRadius, 0, 0]}
              maxBarSize={42}
              cursor={onDrillDown ? 'pointer' : undefined}
            >
              {effectiveMultiColor &&
                chartData.map((_, cIdx) => (
                  <Cell
                    key={`combo-cell-${cIdx}`}
                    fill={palette[cIdx % palette.length]}
                  />
                ))}
              {effectiveShowLabels && (
                <LabelList
                  dataKey={primarySeries.key}
                  position="top"
                  style={DATA_LABEL_STYLE}
                  formatter={(val: unknown) =>
                    formatDataLabel(val, primarySeries.format)
                  }
                />
              )}
            </Bar>

            {lineSeriesList.length > 0 ? (
              lineSeriesList.map((series, sIdx) => {
                const lineColor = resolveSeriesColor(
                  sIdx + 1,
                  series.key,
                  effectivePrimaryColor
                );
                const axisId =
                  hasDualAxis && getFormatFamily(series.format) !== primaryFamily
                    ? 'right'
                    : 'left';
                return (
                  <Line
                    key={series.key}
                    yAxisId={axisId}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={lineColor}
                    strokeWidth={2.25}
                    dot={(dotProps) =>
                      renderSeriesDot({
                        cx: dotProps.cx,
                        cy: dotProps.cy,
                        index: dotProps.index,
                        color: lineColor,
                        lastIndex,
                        hasPartialPeriod,
                      })
                    }
                    activeDot={{
                      r: 5,
                      fill: lineColor,
                      stroke: '#0F1012',
                      strokeWidth: 2,
                    }}
                  >
                    {effectiveShowLabels && (
                      <LabelList
                        dataKey={series.key}
                        position="top"
                        offset={8}
                        style={{ ...DATA_LABEL_STYLE, fill: lineColor }}
                        formatter={(val: unknown) =>
                          formatDataLabel(val, series.format)
                        }
                      />
                    )}
                  </Line>
                );
              })
            ) : (
              <Line
                yAxisId="left"
                type="monotone"
                dataKey={primarySeries.key}
                name={`${primarySeries.label} Trend`}
                stroke={singleOverlayColor}
                strokeWidth={2}
                dot={{
                  r: 3,
                  fill: '#0F1012',
                  stroke: singleOverlayColor,
                  strokeWidth: 1.75,
                }}
                activeDot={{
                  r: 5,
                  fill: singleOverlayColor,
                  stroke: '#0F1012',
                  strokeWidth: 2,
                }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 7. Area Chart Mode
  // -------------------------------------------------------------------------
  if (effectiveType === 'area') {
    return (
      <div className="bg-[#0F1012]">
        {deltaBadge}
        <div style={{ width: '100%', height: chartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{
                top: effectiveShowLabels ? 22 : 12,
                right: hasDualAxis ? 18 : 20,
                left: 8,
                bottom: 6,
              }}
              onClick={(state) => {
                if (!onDrillDown) return;
                const rawLabel = state?.activeLabel;
                if (
                  rawLabel !== undefined &&
                  rawLabel !== null &&
                  String(rawLabel).trim()
                ) {
                  onDrillDown(String(rawLabel));
                }
              }}
              style={onDrillDown ? { cursor: 'pointer' } : undefined}
            >
              <defs>
                {yKeys.map((series, idx) => {
                  const color = resolveSeriesColor(
                    idx,
                    series.key,
                    effectivePrimaryColor
                  );
                  return (
                    <linearGradient
                      key={series.key}
                      id={`${gradientPrefix}-area-${idx}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                    </linearGradient>
                  );
                })}
              </defs>
              {effectiveShowGrid && (
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
              )}
              <XAxis
                dataKey={xKey}
                tick={AXIS_TICK_STYLE}
                tickLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
                minTickGap={22}
              />
              <YAxis
                yAxisId="left"
                tick={AXIS_TICK_STYLE}
                tickLine={false}
                axisLine={false}
                width={82}
                tickFormatter={(v: number) => formatAxisTick(v, yKeys[0].format)}
              />
              {hasDualAxis && secondarySeries && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={AXIS_TICK_STYLE}
                  tickLine={false}
                  axisLine={false}
                  width={54}
                  tickFormatter={(v: number) =>
                    formatAxisTick(v, secondarySeries.format)
                  }
                />
              )}
              <Tooltip
                content={
                  <CustomChartTooltip
                    formatByKey={formatByKey}
                    partialLabel={lastXLabel}
                  />
                }
                cursor={{ stroke: 'rgba(255,255,255,0.16)', strokeWidth: 1 }}
              />
              {effectiveShowLegend && (
                <Legend
                  wrapperStyle={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: '#8A8F98',
                    paddingTop: 10,
                    fontFamily: 'Inter, sans-serif',
                  }}
                />
              )}
              {refLineVal !== null && (
                <ReferenceLine
                  y={refLineVal}
                  yAxisId="left"
                  stroke="#34D399"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: refLabelText,
                    position: 'insideTopRight',
                    fill: '#34D399',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              {yKeys.map((series, idx) => {
                const color = resolveSeriesColor(
                  idx,
                  series.key,
                  effectivePrimaryColor
                );
                const axisId =
                  hasDualAxis && getFormatFamily(series.format) !== primaryFamily
                    ? 'right'
                    : 'left';
                return (
                  <Area
                    key={series.key}
                    yAxisId={axisId}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={color}
                    strokeWidth={2}
                    fill={`url(#${gradientPrefix}-area-${idx})`}
                    dot={(dotProps) =>
                      renderSeriesDot({
                        cx: dotProps.cx,
                        cy: dotProps.cy,
                        index: dotProps.index,
                        color,
                        lastIndex,
                        hasPartialPeriod,
                        multiColorPalette:
                          effectiveMultiColor && idx === 0 ? palette : undefined,
                      })
                    }
                    activeDot={{
                      r: 5,
                      fill: color,
                      stroke: '#0F1012',
                      strokeWidth: 2,
                    }}
                  >
                    {effectiveShowLabels && (
                      <LabelList
                        dataKey={series.key}
                        position="top"
                        offset={8}
                        style={DATA_LABEL_STYLE}
                        formatter={(val: unknown) =>
                          formatDataLabel(val, series.format)
                        }
                      />
                    )}
                  </Area>
                );
              })}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 8. Line Chart Mode
  // -------------------------------------------------------------------------
  if (effectiveType === 'line') {
    return (
      <div className="bg-[#0F1012]">
        {deltaBadge}
        <div style={{ width: '100%', height: chartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{
                top: effectiveShowLabels ? 22 : 12,
                right: hasDualAxis ? 18 : 20,
                left: 8,
                bottom: 6,
              }}
              onClick={(state) => {
                if (!onDrillDown) return;
                const rawLabel = state?.activeLabel;
                if (
                  rawLabel !== undefined &&
                  rawLabel !== null &&
                  String(rawLabel).trim()
                ) {
                  onDrillDown(String(rawLabel));
                }
              }}
              style={onDrillDown ? { cursor: 'pointer' } : undefined}
            >
              {effectiveShowGrid && (
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
              )}
              <XAxis
                dataKey={xKey}
                tick={AXIS_TICK_STYLE}
                tickLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
                minTickGap={22}
              />
              <YAxis
                yAxisId="left"
                tick={AXIS_TICK_STYLE}
                tickLine={false}
                axisLine={false}
                width={82}
                tickFormatter={(v: number) => formatAxisTick(v, yKeys[0].format)}
              />
              {hasDualAxis && secondarySeries && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={AXIS_TICK_STYLE}
                  tickLine={false}
                  axisLine={false}
                  width={54}
                  tickFormatter={(v: number) =>
                    formatAxisTick(v, secondarySeries.format)
                  }
                />
              )}
              <Tooltip
                content={
                  <CustomChartTooltip
                    formatByKey={formatByKey}
                    partialLabel={lastXLabel}
                  />
                }
                cursor={{ stroke: 'rgba(255,255,255,0.16)', strokeWidth: 1 }}
              />
              {effectiveShowLegend && (
                <Legend
                  wrapperStyle={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: '#8A8F98',
                    paddingTop: 10,
                    fontFamily: 'Inter, sans-serif',
                  }}
                />
              )}
              {refLineVal !== null && (
                <ReferenceLine
                  y={refLineVal}
                  yAxisId="left"
                  stroke="#34D399"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: refLabelText,
                    position: 'insideTopRight',
                    fill: '#34D399',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              {yKeys.map((series, idx) => {
                const color = resolveSeriesColor(
                  idx,
                  series.key,
                  effectivePrimaryColor
                );
                const axisId =
                  hasDualAxis && getFormatFamily(series.format) !== primaryFamily
                    ? 'right'
                    : 'left';
                return (
                  <Line
                    key={series.key}
                    yAxisId={axisId}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={color}
                    strokeWidth={2}
                    dot={(dotProps) =>
                      renderSeriesDot({
                        cx: dotProps.cx,
                        cy: dotProps.cy,
                        index: dotProps.index,
                        color,
                        lastIndex,
                        hasPartialPeriod,
                        multiColorPalette:
                          effectiveMultiColor && idx === 0 ? palette : undefined,
                      })
                    }
                    activeDot={{
                      r: 5,
                      fill: color,
                      stroke: '#0F1012',
                      strokeWidth: 2,
                    }}
                  >
                    {effectiveShowLabels && (
                      <LabelList
                        dataKey={series.key}
                        position="top"
                        offset={8}
                        style={DATA_LABEL_STYLE}
                        formatter={(val: unknown) =>
                          formatDataLabel(val, series.format)
                        }
                      />
                    )}
                  </Line>
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 9. Default: Vertical Bar Chart
  // -------------------------------------------------------------------------
  return (
    <div style={{ width: '100%', height: chartHeight }} className="bg-[#0F1012]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{
            top: effectiveShowLabels ? 22 : 12,
            right: hasDualAxis ? 16 : 18,
            left: 8,
            bottom: 6,
          }}
          onClick={(state) => {
            if (!onDrillDown) return;
            const rawLabel = state?.activeLabel;
            if (
              rawLabel !== undefined &&
              rawLabel !== null &&
              String(rawLabel).trim()
            ) {
              onDrillDown(String(rawLabel));
            }
          }}
          style={onDrillDown ? { cursor: 'pointer' } : undefined}
        >
          {effectiveShowGrid && (
            <CartesianGrid
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 3"
              vertical={false}
            />
          )}
          <XAxis
            dataKey={xKey}
            tick={AXIS_TICK_STYLE}
            tickLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
            axisLine={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
            interval={0}
            angle={chartData.length > 6 ? -18 : 0}
            textAnchor={chartData.length > 6 ? 'end' : 'middle'}
            height={chartData.length > 6 ? 54 : 30}
          />
          <YAxis
            yAxisId="left"
            tick={AXIS_TICK_STYLE}
            tickLine={false}
            axisLine={false}
            width={82}
            tickFormatter={(v: number) => formatAxisTick(v, yKeys[0].format)}
          />
          {hasDualAxis && secondarySeries && (
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={false}
              width={54}
              tickFormatter={(v: number) =>
                formatAxisTick(v, secondarySeries.format)
              }
            />
          )}
          <Tooltip
            content={<CustomChartTooltip formatByKey={formatByKey} />}
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
          />
          {effectiveShowLegend && (
            <Legend
              wrapperStyle={{
                fontSize: 12,
                fontWeight: 500,
                color: '#8A8F98',
                paddingTop: 10,
                fontFamily: 'Inter, sans-serif',
              }}
            />
          )}
          {refLineVal !== null && (
            <ReferenceLine
              y={refLineVal}
              yAxisId="left"
              stroke="#34D399"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: refLabelText,
                position: 'insideTopRight',
                fill: '#34D399',
                fontSize: 11,
                fontWeight: 600,
              }}
            />
          )}
          {yKeys.map((series, idx) => {
            const color = resolveSeriesColor(
              idx,
              series.key,
              effectivePrimaryColor
            );
            const axisId =
              hasDualAxis && getFormatFamily(series.format) !== primaryFamily
                ? 'right'
                : 'left';
            return (
              <Bar
                key={series.key}
                yAxisId={axisId}
                dataKey={series.key}
                name={series.label}
                fill={color}
                radius={[effectiveBarRadius, effectiveBarRadius, 0, 0]}
                maxBarSize={48}
                cursor={onDrillDown ? 'pointer' : undefined}
              >
                {effectiveMultiColor && idx === 0 &&
                  chartData.map((_, cIdx) => (
                    <Cell
                      key={`bar-cell-${cIdx}`}
                      fill={palette[cIdx % palette.length]}
                    />
                  ))}
                {effectiveShowLabels && (
                  <LabelList
                    dataKey={series.key}
                    position="top"
                    style={DATA_LABEL_STYLE}
                    formatter={(val: unknown) =>
                      formatDataLabel(val, series.format)
                    }
                  />
                )}
              </Bar>
            );
          })}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
