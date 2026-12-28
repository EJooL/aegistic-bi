import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  SERIES_PALETTE,
  formatAxisTick,
  formatValue,
  isNumericFormat,
  type ChartSpec,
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
    <div className="bg-[#0F1012] border border-white/[0.1] rounded-md  px-3.5 py-2.5 min-w-[188px]">
      {label !== undefined && label !== null && (
        <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b-2 border-[#09090B]">
          <span className="text-[12.5px] font-bold text-[#F7F8F8] tabular-nums">
            {String(label)}
          </span>
          {isPartialPoint && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#5E6AD2] text-[#FFFFFF] text-[11px] font-bold">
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
              className="flex items-center justify-between gap-5 text-[12.5px]"
            >
              <span className="flex items-center gap-2 font-semibold text-[#8A8F98]">
                <span
                  className="w-2.5 h-2.5 border border-white/[0.12] rounded shrink-0"
                  style={{ backgroundColor: entry.color ?? '#4EA7FC' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-bold text-[#F7F8F8] tabular-nums">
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
}

const renderSeriesDot = ({
  cx,
  cy,
  index,
  color,
  lastIndex,
  hasPartialPeriod,
}: LineDotProps) => {
  if (typeof cx !== 'number' || typeof cy !== 'number') return <g />;

  const isPartialLastPoint =
    hasPartialPeriod && typeof index === 'number' && index === lastIndex;

  if (isPartialLastPoint) {
    return (
      <g key={`partial-dot-${index}`}>
        <rect
          x={cx - 8}
          y={cy - 8}
          width={16}
          height={16}
          fill="#FFF5F8"
          stroke="#E5484D"
          strokeWidth={2}
          strokeDasharray="3 2"
        />
        <rect
          x={cx - 4}
          y={cy - 4}
          width={8}
          height={8}
          fill="#E5484D"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={1.8}
        />
      </g>
    );
  }

  return (
    <rect
      key={`dot-${index}`}
      x={cx - 3.5}
      y={cy - 3.5}
      width={7}
      height={7}
      fill={color}
      stroke="rgba(255,255,255,0.12)"
      strokeWidth={1}
    />
  );
};

function resolveSwissSeriesColor(index: number, key: string): string {
  const lower = key.toLowerCase();
  if (lower.includes('refund') || lower.includes('cancel') || lower.includes('error')) {
    return '#E5484D';
  }
  return SERIES_PALETTE[index % SERIES_PALETTE.length];
}

function getFormatFamily(fmt: ValueFormat): string {
  if (fmt === 'percentage') return 'percentage';
  if (fmt === 'currency_idr') return 'currency_idr';
  return 'number';
}

const AXIS_TICK_STYLE = {
  fill: '#8A8F98',
  fontSize: 12,
  fontWeight: 600,
  fontFamily: 'Plus Jakarta Sans, sans-serif',
  fontVariantNumeric: 'tabular-nums',
};

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  chartSpec,
  columns,
  data,
  compact = false,
  hasPartialPeriod = false,
  onDrillDown,
}) => {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-44 border-2 border-dashed border-[#09090B] bg-[#141518] text-[13.5px] font-bold text-[#8A8F98]">
        No data rows returned for this query.
      </div>
    );
  }

  const effectiveType = chartSpec?.chart_type ?? 'table';
  const yKeys = chartSpec?.y_keys ?? [];
  const formatByKey: Record<string, ValueFormat> = {};
  columns.forEach((col) => {
    formatByKey[col.key] = col.format;
  });
  yKeys.forEach((y) => {
    formatByKey[y.key] = y.format;
  });

  // -------------------------------------------------------------------------
  // 1. Neo-Brutalist KPI Cards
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
        className={`grid gap-5 ${
          cardsToShow.length === 1
            ? 'grid-cols-1'
            : cardsToShow.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {cardsToShow.map((m, idx) => {
          const rawVal = firstRow[m.key];
          const accent = resolveSwissSeriesColor(idx, m.key);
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
              className="bg-[#0F1012] border border-white/[0.1] rounded-md overflow-hidden flex flex-col justify-between"
            >
              <div
                className="h-1.5 w-full border-b border-[#09090B]"
                style={{ backgroundColor: accent }}
              />
              <div className="p-4">
                <div className="text-[13px] font-bold text-[#8A8F98] mb-2">
                  {m.label}
                </div>
                <div
                  className={`kpi-number font-bold text-[#F7F8F8] ${
                    compact ? 'text-[28px]' : 'text-[38px]'
                  } leading-none`}
                >
                  {primaryText}
                </div>
                {fullPrecision && (
                  <div className="mt-2 text-[12.5px] font-semibold text-[#8A8F98] tabular-nums">
                    {fullPrecision}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. Neo-Brutalist Table View
  // -------------------------------------------------------------------------
  if (effectiveType === 'table' || !chartSpec?.x_key || yKeys.length === 0) {
    const visibleCols =
      columns.length > 0
        ? columns
        : Object.keys(data[0]).map((k) => ({
            key: k,
            label: k,
            format: typeof data[0][k] === 'number' ? 'decimal' : 'string',
            is_metric: typeof data[0][k] === 'number',
          }));

    const rowsToRender = compact ? data.slice(0, 6) : data;

    return (
      <div className="overflow-x-auto border border-white/[0.1] rounded-md">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#141518] border-b border-white/[0.08]">
              {visibleCols.map((col) => {
                const numeric = col.is_metric || isNumericFormat(col.format);
                return (
                  <th
                    key={col.key}
                    className={`px-3.5 py-2.5 text-[12.5px] font-bold text-[#F7F8F8] whitespace-nowrap ${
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
              <tr key={rIdx} className="hover:bg-[#141518] transition-colors duration-150">
                {visibleCols.map((col) => {
                  const numeric = col.is_metric || isNumericFormat(col.format);
                  return (
                    <td
                      key={col.key}
                      className={`px-3.5 py-2.5 text-[13.5px] whitespace-nowrap ${
                        numeric
                          ? 'text-right font-bold text-[#F7F8F8] tabular-nums'
                          : 'text-left font-medium text-[#F7F8F8]'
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
  // 3. Recharts Line & Bar Charts (Neo-Brutalist Hard Ink Framing)
  // -------------------------------------------------------------------------
  const xKey = chartSpec.x_key;
  const chartHeight = compact ? 240 : 340;

  const primaryFamily = getFormatFamily(yKeys[0].format);
  const secondarySeries = yKeys.find(
    (y) => getFormatFamily(y.format) !== primaryFamily
  );
  const hasDualAxis = Boolean(secondarySeries);

  const chartData = data.map((row) => {
    const normalized: Record<string, string | number | null> = {
      [xKey]: row[xKey] !== null && row[xKey] !== undefined ? String(row[xKey]) : '—',
    };
    yKeys.forEach((y) => {
      const val = row[y.key];
      const num = typeof val === 'number' ? val : Number(val);
      normalized[y.key] = Number.isFinite(num) ? num : 0;
    });
    return normalized;
  });

  const lastIndex = chartData.length - 1;
  const lastXLabel =
    hasPartialPeriod && lastIndex >= 0 ? String(chartData[lastIndex][xKey]) : null;

  if (effectiveType === 'line') {
    return (
      <div style={{ width: '100%', height: chartHeight }} className="bg-[#0F1012]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{
              top: 14,
              right: hasDualAxis ? 18 : 22,
              left: 8,
              bottom: 6,
            }}
            onClick={(state) => {
              if (!onDrillDown) return;
              const rawLabel = state?.activeLabel;
              if (rawLabel !== undefined && rawLabel !== null && String(rawLabel).trim()) {
                onDrillDown(String(rawLabel));
              }
            }}
            style={onDrillDown ? { cursor: 'pointer' } : undefined}
          >
            <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey={xKey}
              tick={AXIS_TICK_STYLE}
              tickLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
              minTickGap={22}
            />
            <YAxis
              yAxisId="left"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
              width={82}
              tickFormatter={(v: number) => formatAxisTick(v, yKeys[0].format)}
            />
            {hasDualAxis && secondarySeries && (
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={AXIS_TICK_STYLE}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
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
              cursor={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1.5 }}
            />
            {yKeys.length > 1 && (
              <Legend
                wrapperStyle={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#09090B',
                  paddingTop: 10,
                  fontFamily: 'Plus Jakarta Sans, sans-serif',
                }}
              />
            )}
            {yKeys.map((series, idx) => {
              const color = resolveSwissSeriesColor(idx, series.key);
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
                  strokeWidth={2.25}
                  dot={(dotProps) =>
                    renderSeriesDot({
                      cx: dotProps.cx,
                      cy: dotProps.cy,
                      index: dotProps.index,
                      color,
                      lastIndex,
                      hasPartialPeriod,
                    })
                  }
                  activeDot={{ r: 5.5, fill: color, stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1.25 }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: chartHeight }} className="bg-[#0F1012]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{
            top: 12,
            right: hasDualAxis ? 16 : 18,
            left: 8,
            bottom: 6,
          }}
          onClick={(state) => {
            if (!onDrillDown) return;
            const rawLabel = state?.activeLabel;
            if (rawLabel !== undefined && rawLabel !== null && String(rawLabel).trim()) {
              onDrillDown(String(rawLabel));
            }
          }}
          style={onDrillDown ? { cursor: 'pointer' } : undefined}
        >
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey={xKey}
            tick={AXIS_TICK_STYLE}
            tickLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
            axisLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
            interval={0}
            angle={chartData.length > 6 ? -18 : 0}
            textAnchor={chartData.length > 6 ? 'end' : 'middle'}
            height={chartData.length > 6 ? 54 : 30}
          />
          <YAxis
            yAxisId="left"
            tick={AXIS_TICK_STYLE}
            tickLine={false}
            axisLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
            width={82}
            tickFormatter={(v: number) => formatAxisTick(v, yKeys[0].format)}
          />
          {hasDualAxis && secondarySeries && (
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
              width={54}
              tickFormatter={(v: number) => formatAxisTick(v, secondarySeries.format)}
            />
          )}
          <Tooltip
            content={<CustomChartTooltip formatByKey={formatByKey} />}
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
          />
          {yKeys.length > 1 && (
            <Legend
              wrapperStyle={{
                fontSize: 12.5,
                fontWeight: 700,
                color: '#09090B',
                paddingTop: 10,
                fontFamily: 'Plus Jakarta Sans, sans-serif',
              }}
            />
          )}
          {yKeys.map((series, idx) => {
            const color = resolveSwissSeriesColor(idx, series.key);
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
                stroke="rgba(255,255,255,0.12)"
                strokeWidth={1}
                radius={[0, 0, 0, 0]}
                maxBarSize={52}
                cursor={onDrillDown ? 'pointer' : undefined}
              />
            );
          })}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
