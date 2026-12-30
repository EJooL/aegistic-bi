// Strict TypeScript API Client & Data Formatters matching docs/api_contract.md

export const SERIES_PALETTE = [
  '#4EA7FC',
  '#5E6AD2',
  '#26B5CE',
  '#E5484D',
  '#8A8F98',
] as const;

export const API_BASE_URL: string = (
  import.meta.env.VITE_API_BASE_URL ?? ''
).replace(/\/$/, '');

// ---------------------------------------------------------------------------
// 1. Health Check — GET /api/v1/health
// ---------------------------------------------------------------------------
export interface HealthResponse {
  status: string;
  service: string;
  duckdb_connected: boolean;
  dwh_path: string;
  parser_mode: string;
  metrics_loaded: number;
  dimensions_loaded: number;
  gold_tables: string[];
}

// ---------------------------------------------------------------------------
// 2. Metric Catalog — GET /api/v1/metrics
// ---------------------------------------------------------------------------
export type ValueFormat =
  | 'currency_idr'
  | 'percentage'
  | 'integer'
  | 'decimal'
  | 'float'
  | 'string'
  | 'date'
  | string;

export interface MetricDefinition {
  key: string;
  label: string;
  description: string;
  formula_display: string;
  sql_expression: string;
  format: ValueFormat;
  grain: string;
  base_table: string;
  mandatory_filters: string[];
  allowed_dimensions: string[];
  caveats: string[];
  owner: string;
}

export interface DimensionDefinition {
  key: string;
  label: string;
  table: string;
  column: string;
  type: string;
  supported_grains?: string[];
  description: string;
}

export interface MetricCatalogResponse {
  model_name: string;
  display_name: string;
  version: string;
  currency: string;
  description: string;
  metrics: MetricDefinition[];
  dimensions: DimensionDefinition[];
}

// ---------------------------------------------------------------------------
// 3. Conversational Analytics Query — POST /api/v1/query
// ---------------------------------------------------------------------------
export type ParserMode = 'deterministic' | 'openai' | 'gemini';

export interface QueryRequest {
  question: string;
  parser_mode?: ParserMode | null;
  model_name?: string | null;
  previous_plan?: QueryPlan | null;
}

export type QueryStatus =
  | 'verified'
  | 'clarification_required'
  | 'refused'
  | 'guardrail_blocked';

export interface DateRangeSpec {
  preset?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

export interface SortSpec {
  field: string;
  direction: 'asc' | 'desc';
}

export interface FilterSpec {
  dimension: string;
  operator: string;
  value: string | number | string[];
}

export interface QueryPlan {
  metrics: string[];
  dimensions: string[];
  time_grain?: string | null;
  filters: FilterSpec[];
  date_range?: DateRangeSpec | null;
  sort: SortSpec[];
  limit: number;
}

export interface ColumnMeta {
  key: string;
  label: string;
  format: ValueFormat;
  is_metric: boolean;
}

export interface ChartSeriesSpec {
  key: string;
  label: string;
  format: ValueFormat;
  color?: string;
}

export type ChartType =
  | 'line'
  | 'area'
  | 'bar'
  | 'horizontal_bar'
  | 'donut'
  | 'composed'
  | 'kpi'
  | 'table';

export interface ChartCustomization {
  title?: string;
  subtitle?: string;
  chartType?: ChartType;
  height?: 'compact' | 'standard' | 'tall';
  primaryColor?: string;
  multiColor?: boolean;
  barRadius?: 'sharp' | 'rounded';
  showLabels?: boolean;
  showGrid?: boolean;
  showLegend?: boolean;
  sortOrder?: 'default' | 'desc' | 'asc' | 'alpha';
  topN?: number | null;
  referenceLineValue?: number | null;
  referenceLineLabel?: string;
}

export const CHART_ACCENT_SWATCHES = [
  '#4EA7FC',
  '#5E6AD2',
  '#34D399',
  '#26B5CE',
  '#F59E0B',
] as const;

const CHART_PREFS_STORAGE_KEY = 'aegistic_chart_prefs';

export function loadChartPrefs(): Record<string, ChartCustomization> {
  try {
    const raw = window.localStorage.getItem(CHART_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, ChartCustomization>;
  } catch {
    return {};
  }
}

export function saveChartPrefs(
  prefs: Record<string, ChartCustomization>
): void {
  try {
    window.localStorage.setItem(CHART_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or access errors
  }
}

export interface ChartSpec {
  chart_type: ChartType;
  title: string;
  x_key: string | null;
  x_label: string | null;
  y_keys: ChartSeriesSpec[];
}

export interface AuditMetricUsed {
  key: string;
  label: string;
  formula_display: string;
  mandatory_filters: string[];
  caveats: string[];
}

export interface GuardrailCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface SanityCheck {
  name: string;
  passed: boolean;
  severity: 'info' | 'warning' | 'error' | string;
  detail: string;
}

export interface AuditTrail {
  verified: boolean;
  parser_used: string;
  metrics_used: AuditMetricUsed[];
  compiled_sql: string | null;
  guardrail_checks: GuardrailCheck[];
  sanity_checks: SanityCheck[];
  latency_ms: number;
  row_count: number;
  tables_accessed: string[];
}

export interface WarningItem {
  code: string;
  severity: 'info' | 'warning' | 'error' | string;
  title: string;
  message: string;
}

export interface SuggestionObject {
  label?: string;
  question?: string;
  metric_key?: string;
  description?: string;
  text?: string;
}

export type SuggestionItem = string | SuggestionObject;

export type DataRow = Record<string, string | number | boolean | null>;

export interface QueryResponse {
  status: QueryStatus;
  question: string;
  summary: string;
  query_plan: QueryPlan | null;
  columns: ColumnMeta[];
  data: DataRow[];
  chart_spec: ChartSpec | null;
  audit_trail: AuditTrail;
  warnings: WarningItem[];
  suggestions: SuggestionItem[];
}

// ---------------------------------------------------------------------------
// 4. Live Dashboard Persistence
// ---------------------------------------------------------------------------
export interface DashboardCard {
  id: string;
  title: string;
  question: string;
  model_name?: string;
  dashboard_id?: string;
  col_span?: number;
  position?: number;
  customization?: ChartCustomization | null;
  created_at: string;
  refreshed_at: string;
  response: QueryResponse;
}

export interface UpdateCardLayoutRequest {
  col_span?: number;
  position?: number;
  dashboard_id?: string;
  customization?: ChartCustomization | null;
}

export interface SharedDashboardResponse {
  board: DashboardBoard;
  cards: DashboardCard[];
}

export interface DashboardListResponse {
  cards: DashboardCard[];
}

export interface PinRequest {
  title: string;
  question: string;
  model_name?: string | null;
  dashboard_id?: string;
  col_span?: number;
}

export interface DashboardBoard {
  id: string;
  name: string;
  description: string;
  is_default: boolean;
  card_count: number;
  created_at: string;
}

export interface DashboardBoardListResponse {
  boards: DashboardBoard[];
}

export interface GlobalFilterSpec {
  date_preset?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  region?: string | null;
  product_category?: string | null;
  customer_segment?: string | null;
}

export interface DashboardFilterDimension {
  key: string;
  label: string;
  values: string[];
}

export interface DashboardFiltersResponse {
  model_name?: string;
  dimensions?: DashboardFilterDimension[];
  filters?: DashboardFilterDimension[];
  regions?: string[];
  categories?: string[];
}

export interface DeleteDashboardResponse {
  deleted: boolean;
  id: string;
}

export interface AutoGenerateDashboardRequest {
  model_name: string;
  board_name?: string;
}

export interface AutoGenerateDashboardResponse {
  board: DashboardBoard;
  cards: DashboardCard[];
  generated_count: number;
  model_name: string;
}

// ---------------------------------------------------------------------------
// 5. Evaluation Benchmark — GET /api/v1/benchmark
// ---------------------------------------------------------------------------
export interface BenchmarkSummaryMetrics {
  execution_accuracy_pct: number;
  hallucination_error_rate_pct: number;
  safe_refusal_rate_pct: number;
  median_latency_ms: number;
  overall_pass_rate_pct: number;
}

export interface BenchmarkCategoryStat {
  category: string;
  label: string;
  total: number;
  baseline_passed: number;
  aegistic_passed: number;
  baseline_accuracy_pct: number;
  aegistic_accuracy_pct: number;
}

export interface BenchmarkEngineCaseResult {
  status: string;
  passed: boolean;
  error_type: string | null;
  latency_ms: number;
  sql: string | null;
  note: string;
}

export interface BenchmarkCase {
  id: string;
  category: string;
  question: string;
  expected_behavior: string;
  baseline: BenchmarkEngineCaseResult;
  aegistic: BenchmarkEngineCaseResult;
}

export interface BenchmarkReport {
  generated_at: string;
  dataset_size: number;
  summary: {
    baseline: BenchmarkSummaryMetrics;
    aegistic: BenchmarkSummaryMetrics;
  };
  by_category: BenchmarkCategoryStat[];
  cases: BenchmarkCase[];
}

// ---------------------------------------------------------------------------
// HTTP Helpers
// ---------------------------------------------------------------------------
export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  try {
    const token = window.localStorage.getItem('aegistic_token');
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const rawUser = window.localStorage.getItem('aegistic_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser) as { rls_region?: string | null };
      if (parsed?.rls_region) {
        headers['X-RLS-Region'] = parsed.rls_region;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return headers;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status} ${res.statusText}`;
    try {
      const payload = await res.json();
      if (typeof payload?.detail === 'string') {
        detail = payload.detail;
      } else if (payload?.detail) {
        detail = JSON.stringify(payload.detail);
      }
    } catch {
      // Ignore JSON parse errors on error body
    }
    throw new ApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/api/v1/health');
}

export function fetchMetrics(modelName?: string | null): Promise<MetricCatalogResponse> {
  const qs = modelName ? `?model_name=${encodeURIComponent(modelName)}` : '';
  return apiFetch<MetricCatalogResponse>(`/api/v1/metrics${qs}`);
}

export function runQuery(
  question: string,
  parserMode?: ParserMode | null,
  modelName?: string | null,
  previousPlan?: QueryPlan | null
): Promise<QueryResponse> {
  const body: QueryRequest = {
    question,
    parser_mode: parserMode ?? null,
    model_name: modelName ?? null,
    previous_plan: previousPlan ?? null,
  };
  return apiFetch<QueryResponse>('/api/v1/query', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchDashboards(
  dashboardId?: string | null
): Promise<DashboardListResponse> {
  const qs = dashboardId
    ? `?dashboard_id=${encodeURIComponent(dashboardId)}`
    : '';
  return apiFetch<DashboardListResponse>(`/api/v1/dashboards${qs}`);
}

export function fetchDashboardBoards(): Promise<DashboardBoardListResponse> {
  return apiFetch<DashboardBoardListResponse>('/api/v1/dashboards/boards');
}

export function fetchDashboardFilters(
  modelName?: string | null
): Promise<DashboardFiltersResponse> {
  const qs = modelName ? `?model_name=${encodeURIComponent(modelName)}` : '';
  return apiFetch<DashboardFiltersResponse>(`/api/v1/dashboards/filters${qs}`);
}

export function createDashboardBoard(
  name: string,
  description = ''
): Promise<DashboardBoard> {
  return apiFetch<DashboardBoard>('/api/v1/dashboards/boards', {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
}

export function deleteDashboardBoard(
  boardId: string
): Promise<DeleteDashboardResponse> {
  return apiFetch<DeleteDashboardResponse>(
    `/api/v1/dashboards/boards/${encodeURIComponent(boardId)}`,
    { method: 'DELETE' }
  );
}

export function refreshAllDashboardCards(payload?: {
  dashboard_id?: string | null;
  global_filters?: GlobalFilterSpec | null;
}): Promise<DashboardListResponse> {
  return apiFetch<DashboardListResponse>('/api/v1/dashboards/refresh-all', {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });
}

export function updateDashboardCardLayout(
  cardId: string,
  payload: UpdateCardLayoutRequest
): Promise<DashboardCard> {
  return apiFetch<DashboardCard>(
    `/api/v1/dashboards/${encodeURIComponent(cardId)}/layout`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchSharedDashboard(
  boardId: string
): Promise<SharedDashboardResponse> {
  try {
    return await apiFetch<SharedDashboardResponse>(
      `/api/v1/dashboards/shared/${encodeURIComponent(boardId)}`
    );
  } catch {
    const [boardsRes, cardsRes] = await Promise.all([
      fetchDashboardBoards(),
      fetchDashboards(boardId),
    ]);
    const matched = boardsRes.boards.find((b) => b.id === boardId) ?? {
      id: boardId,
      name: 'Shared Executive Dashboard',
      description: '',
      is_default: boardId === 'default',
      card_count: cardsRes.cards.length,
      created_at: new Date().toISOString(),
    };
    return { board: matched, cards: cardsRes.cards };
  }
}

export function pinToDashboard(payload: PinRequest): Promise<DashboardCard> {
  return apiFetch<DashboardCard>('/api/v1/dashboards/pin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function autoGenerateDashboard(
  payload: AutoGenerateDashboardRequest
): Promise<AutoGenerateDashboardResponse> {
  return apiFetch<AutoGenerateDashboardResponse>(
    '/api/v1/dashboards/auto-generate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function refreshDashboardCard(cardId: string): Promise<DashboardCard> {
  return apiFetch<DashboardCard>(
    `/api/v1/dashboards/${encodeURIComponent(cardId)}/refresh`,
    { method: 'POST' }
  );
}

export function deleteDashboardCard(
  cardId: string
): Promise<DeleteDashboardResponse> {
  return apiFetch<DeleteDashboardResponse>(
    `/api/v1/dashboards/${encodeURIComponent(cardId)}`,
    { method: 'DELETE' }
  );
}

export function fetchBenchmark(): Promise<BenchmarkReport> {
  return apiFetch<BenchmarkReport>('/api/v1/benchmark');
}

// ---------------------------------------------------------------------------
// 6. Milestone 1 — Data Sources & Multi-Model Semantic Studio
// ---------------------------------------------------------------------------
export interface DataSourceTableColumn {
  name: string;
  type: string;
}

export interface DataSourceTableInfo {
  name: string;
  schema_name: string;
  row_count: number;
  columns: DataSourceTableColumn[];
}

export interface DataSourceItem {
  id: string;
  name: string;
  source_type: 'duckdb' | 'duckdb_upload' | 'postgres';
  schema_name: string;
  description: string;
  is_default: boolean;
  status: 'connected' | 'error';
  tables: DataSourceTableInfo[];
  created_at: string;
  host?: string | null;
  port?: number | null;
  database?: string | null;
  username?: string | null;
}

export interface DataSourceListResponse {
  sources: DataSourceItem[];
}

export interface PostgresTestRequest {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  schema_name: string;
  sslmode?: string;
}

export interface PostgresCreateRequest extends PostgresTestRequest {
  name: string;
  description?: string;
}

export interface PostgresTestResponse {
  ok: boolean;
  message: string;
  tables: DataSourceTableInfo[];
}

export interface UploadDataResponse {
  source: DataSourceItem;
  generated_model_name?: string | null;
  yaml_preview?: string | null;
}

export interface SemanticModelSummary {
  model_name: string;
  display_name: string;
  version: string;
  currency: string;
  description: string;
  source_id: string;
  metrics_count: number;
  dimensions_count: number;
  file_name: string;
  is_builtin: boolean;
}

export interface SemanticModelListResponse {
  models: SemanticModelSummary[];
  default_model: string;
}

export interface SemanticModelDetailResponse {
  summary: SemanticModelSummary;
  yaml_content: string;
  catalog: MetricCatalogResponse;
}

export interface ValidateYamlResponse {
  valid: boolean;
  error?: string | null;
  model_name?: string | null;
  display_name?: string | null;
  metrics_count: number;
  dimensions_count: number;
}

export function fetchSources(): Promise<DataSourceListResponse> {
  return apiFetch<DataSourceListResponse>('/api/v1/sources');
}

export async function uploadDataSource(
  file: File,
  options?: {
    sourceName?: string;
    tableName?: string;
    autoGenerateModel?: boolean;
  }
): Promise<UploadDataResponse> {
  const formData = new FormData();
  formData.append('file', file);
  if (options?.sourceName) formData.append('source_name', options.sourceName);
  if (options?.tableName) formData.append('table_name', options.tableName);
  formData.append(
    'auto_generate_model',
    String(options?.autoGenerateModel ?? true)
  );

  const res = await fetch(`${API_BASE_URL}/api/v1/sources/upload`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status} ${res.statusText}`;
    try {
      const payload = await res.json();
      if (typeof payload?.detail === 'string') detail = payload.detail;
    } catch {
      // ignore
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as UploadDataResponse;
}

export function testPostgresSource(
  payload: PostgresTestRequest
): Promise<PostgresTestResponse> {
  return apiFetch<PostgresTestResponse>('/api/v1/sources/postgres/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createPostgresSource(
  payload: PostgresCreateRequest
): Promise<{ source: DataSourceItem }> {
  return apiFetch<{ source: DataSourceItem }>('/api/v1/sources/postgres', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteDataSource(
  sourceId: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `/api/v1/sources/${encodeURIComponent(sourceId)}`,
    { method: 'DELETE' }
  );
}

export function fetchModels(): Promise<SemanticModelListResponse> {
  return apiFetch<SemanticModelListResponse>('/api/v1/models');
}

export function fetchModelDetail(
  modelName: string
): Promise<SemanticModelDetailResponse> {
  return apiFetch<SemanticModelDetailResponse>(
    `/api/v1/models/${encodeURIComponent(modelName)}`
  );
}

export function validateModelYaml(
  yamlContent: string
): Promise<ValidateYamlResponse> {
  return apiFetch<ValidateYamlResponse>('/api/v1/models/validate', {
    method: 'POST',
    body: JSON.stringify({ yaml_content: yamlContent }),
  });
}

export function saveModelYaml(
  yamlContent: string,
  overwrite = true
): Promise<SemanticModelSummary> {
  return apiFetch<SemanticModelSummary>('/api/v1/models', {
    method: 'POST',
    body: JSON.stringify({ yaml_content: yamlContent, overwrite }),
  });
}

export function deleteSemanticModel(
  modelName: string
): Promise<{ deleted: boolean; model_name: string }> {
  return apiFetch<{ deleted: boolean; model_name: string }>(
    `/api/v1/models/${encodeURIComponent(modelName)}`,
    { method: 'DELETE' }
  );
}

// ---------------------------------------------------------------------------
// Formatting Utilities (IDR, Percentage, Integer, Axis Ticks, Timestamps)
// ---------------------------------------------------------------------------
const idrIntegerFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const integerFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const decimalFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export function formatIDR(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (compact) {
    if (abs >= 1_000_000_000_000) {
      return `${sign}Rp ${(abs / 1_000_000_000_000).toFixed(2).replace('.', ',')} T`;
    }
    if (abs >= 1_000_000_000) {
      return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
    }
    if (abs >= 1_000_000) {
      return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
    }
    if (abs >= 1_000) {
      return `${sign}Rp ${(abs / 1_000).toFixed(0)} Rb`;
    }
  }

  return `${sign}Rp ${idrIntegerFormatter.format(Math.round(abs))}`;
}

export function formatPercentage(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) <= 1 ? value * 100 : value;
  return `${normalized.toFixed(1)}%`;
}

export function formatInteger(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return integerFormatter.format(Math.round(value));
}

export function formatDecimal(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return decimalFormatter.format(value);
}

export function formatValue(
  raw: string | number | boolean | null | undefined,
  format: ValueFormat = 'string',
  options?: { compactCurrency?: boolean }
): string {
  if (raw === null || raw === undefined || raw === '') return '—';
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';

  if (format === 'currency_idr') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(num)
      ? formatIDR(num, Boolean(options?.compactCurrency))
      : String(raw);
  }

  if (format === 'percentage') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(num) ? formatPercentage(num) : String(raw);
  }

  if (format === 'integer') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(num) ? formatInteger(num) : String(raw);
  }

  if (format === 'decimal' || format === 'float') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(num) ? formatDecimal(num) : String(raw);
  }

  return String(raw);
}

export function formatAxisTick(value: number, format: ValueFormat): string {
  if (!Number.isFinite(value)) return '';
  if (format === 'currency_idr') {
    return formatIDR(value, true);
  }
  if (format === 'percentage') {
    const normalized = Math.abs(value) <= 1 && value !== 0 ? value * 100 : value;
    return `${normalized.toFixed(0)}%`;
  }
  if (format === 'integer') {
    if (Math.abs(value) >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1)}M`;
    }
    if (Math.abs(value) >= 1_000) {
      return `${(value / 1_000).toFixed(0)}k`;
    }
    return String(Math.round(value));
  }
  return String(value);
}

export function formatTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function isNumericFormat(format: ValueFormat): boolean {
  return (
    format === 'currency_idr' ||
    format === 'percentage' ||
    format === 'integer' ||
    format === 'decimal' ||
    format === 'float'
  );
}

export interface NormalizedSuggestion {
  label: string;
  question: string;
  metricKey?: string;
}

export function normalizeSuggestion(
  item: SuggestionItem
): NormalizedSuggestion {
  if (typeof item === 'string') {
    return { label: item, question: item };
  }
  const question = item.question ?? item.text ?? item.label ?? '';
  const label = item.label ?? item.question ?? item.text ?? '';
  return {
    label,
    question,
    metricKey: item.metric_key,
  };
}

// ---------------------------------------------------------------------------
// Humanized Editorial Warning Formatter (Never exposes raw internal enum codes)
// ---------------------------------------------------------------------------
export interface EditorialWarningMeta {
  label: string;
  pill: string;
  message: string;
  isPartialPeriod: boolean;
}

export function formatEditorialWarning(
  warning: WarningItem
): EditorialWarningMeta {
  const code = (warning.code ?? '').toUpperCase();
  const periodMatch = warning.message.match(/\b(20\d{2}-\d{2})\b/);

  if (
    code === 'PARTIAL_PERIOD' ||
    warning.title.toLowerCase().includes('partial')
  ) {
    return {
      label: 'Partial Period',
      pill: periodMatch ? `${periodMatch[1]} · Open Month` : 'Open Period',
      message: warning.message,
      isPartialPeriod: true,
    };
  }

  if (code === 'MISSING_DATES') {
    return {
      label: 'Date Gap',
      pill: 'Series Check',
      message: warning.message,
      isPartialPeriod: false,
    };
  }

  if (code === 'HIGH_NULL_RATIO') {
    return {
      label: 'Completeness Check',
      pill: 'Null Threshold',
      message: warning.message,
      isPartialPeriod: false,
    };
  }

  if (code === 'EMPTY_RESULT') {
    return {
      label: 'Empty Result',
      pill: '0 Rows',
      message: warning.message,
      isPartialPeriod: false,
    };
  }

  if (code === 'METRIC_CAVEAT' || code === 'CAVEAT') {
    return {
      label: warning.title || 'Metric Note',
      pill: 'Semantic Note',
      message: warning.message,
      isPartialPeriod: false,
    };
  }

  return {
    label: warning.title || 'Data Notice',
    pill: 'Advisory',
    message: warning.message,
    isPartialPeriod: false,
  };
}

export function hasPartialPeriodWarning(
  warnings: WarningItem[] | null | undefined
): boolean {
  if (!warnings || warnings.length === 0) return false;
  return warnings.some((w) => formatEditorialWarning(w).isPartialPeriod);
}

// ---------------------------------------------------------------------------
// Human-Readable Label Formatters (Zero raw internal enum codes in UI)
// ---------------------------------------------------------------------------
const GUARDRAIL_CHECK_LABELS: Record<string, string> = {
  read_only_ast: 'Read-only SQL AST',
  gold_schema_only: 'Gold schema isolation',
  no_cross_join: 'No Cartesian joins',
  row_limit_enforced: 'Row limit cap',
};

const SANITY_CHECK_LABELS: Record<string, string> = {
  partial_period_check: 'Partial period check',
  missing_dates_check: 'Date continuity check',
  null_ratio_check: 'Null completeness check',
  empty_result_check: 'Non-empty result check',
};

const STATUS_LABELS: Record<string, string> = {
  verified: 'Verified',
  executed: 'Executed',
  guardrail_blocked: 'Guardrail blocked',
  clarification_required: 'Clarification required',
  refused: 'Safely refused',
  error: 'Execution error',
};

const ERROR_TYPE_LABELS: Record<string, string> = {
  definition_error: 'Definition error',
  fanout_error: 'Join fan-out error',
  hallucination: 'Metric hallucination',
  unsafe_execution: 'Unsafe SQL executed',
  false_answer: 'False answer',
  schema_leak: 'Raw schema access',
  wrong_metric: 'Wrong metric',
  missing_filter: 'Missing mandatory filter',
  sql_error: 'SQL syntax error',
};

export function humanizeIdentifier(raw: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  return cleaned
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatGuardrailName(name: string): string {
  const key = (name || '').toLowerCase();
  return GUARDRAIL_CHECK_LABELS[key] ?? humanizeIdentifier(name);
}

export function formatSanityCheckName(name: string): string {
  const key = (name || '').toLowerCase();
  return SANITY_CHECK_LABELS[key] ?? humanizeIdentifier(name);
}

export function formatStatusLabel(status: string): string {
  const key = (status || '').toLowerCase();
  return STATUS_LABELS[key] ?? humanizeIdentifier(status);
}

export function formatErrorTypeLabel(errorType: string | null): string | null {
  if (!errorType) return null;
  const key = errorType.toLowerCase();
  return ERROR_TYPE_LABELS[key] ?? humanizeIdentifier(errorType);
}

