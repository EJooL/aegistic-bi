"""Pydantic v2 request and response schemas matching docs/api_contract.md."""

from __future__ import annotations

from typing import Any, Literal, Optional, Union

from pydantic import BaseModel, Field, model_validator


# ----------------------------------------------------------------------------
# 1. Health Check
# ----------------------------------------------------------------------------
class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str = "aegistic-semantic-engine"
    duckdb_connected: bool
    dwh_path: str
    parser_mode: str
    metrics_loaded: int
    dimensions_loaded: int
    gold_tables: list[str] = Field(default_factory=list)


# ----------------------------------------------------------------------------
# 2. Metric Catalog
# ----------------------------------------------------------------------------
class MetricCatalogItem(BaseModel):
    key: str
    label: str
    description: str
    formula_display: str
    sql_expression: str
    format: Literal["currency_idr", "currency_usd", "percentage", "integer", "float", "decimal"]
    grain: str
    base_table: str
    mandatory_filters: list[str] = Field(default_factory=list)
    allowed_dimensions: list[str] = Field(default_factory=list)
    caveats: list[str] = Field(default_factory=list)
    owner: str


class DimensionCatalogItem(BaseModel):
    key: str
    label: str
    table: str
    column: str
    type: Literal["time", "categorical"]
    supported_grains: list[str] = Field(default_factory=list)
    description: str


class MetricCatalogResponse(BaseModel):
    model_name: str
    display_name: str
    version: str
    currency: str
    description: str
    metrics: list[MetricCatalogItem]
    dimensions: list[DimensionCatalogItem]


# ----------------------------------------------------------------------------
# 3. Conversational Analytics Query (5-Gate Pipeline)
# ----------------------------------------------------------------------------
class FilterSpec(BaseModel):
    dimension: str
    operator: Literal["=", "!=", "in", "not_in"] = "="
    value: Union[str, int, float, list[Union[str, int, float]]]


class DateRangeSpec(BaseModel):
    preset: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    quarters: Optional[list[str]] = None


class SortSpec(BaseModel):
    field: str
    direction: Literal["asc", "desc"] = "desc"


class QueryPlan(BaseModel):
    metrics: list[str] = Field(default_factory=list)
    dimensions: list[str] = Field(default_factory=list)
    time_grain: Optional[Literal["day", "week", "month", "quarter"]] = None
    filters: list[FilterSpec] = Field(default_factory=list)
    date_range: Optional[DateRangeSpec] = None
    sort: list[SortSpec] = Field(default_factory=list)
    limit: int = Field(default=100, ge=1, le=1000)


class QueryRequest(BaseModel):
    question: str = Field(..., min_length=1, description="Natural language question in ID or EN.")
    parser_mode: Optional[Literal["deterministic", "openai", "gemini"]] = None
    model_name: Optional[str] = None
    previous_plan: Optional[QueryPlan] = None


class ColumnMeta(BaseModel):
    key: str
    label: str
    format: str
    is_metric: bool


class ChartYSeries(BaseModel):
    key: str
    label: str
    format: str
    color: str


class ChartSpec(BaseModel):
    chart_type: Literal[
        "line",
        "area",
        "bar",
        "horizontal_bar",
        "donut",
        "composed",
        "kpi",
        "table",
    ]
    title: str
    x_key: Optional[str] = None
    x_label: Optional[str] = None
    y_keys: list[ChartYSeries] = Field(default_factory=list)


class AuditMetricUsed(BaseModel):
    key: str
    label: str
    formula_display: str
    mandatory_filters: list[str] = Field(default_factory=list)
    caveats: list[str] = Field(default_factory=list)


class GuardrailCheck(BaseModel):
    name: str
    passed: bool
    detail: str


class SanityCheck(BaseModel):
    name: str
    passed: bool
    severity: Literal["info", "warning", "error"] = "info"
    detail: str


class AuditTrail(BaseModel):
    verified: bool
    parser_used: str
    metrics_used: list[AuditMetricUsed] = Field(default_factory=list)
    compiled_sql: Optional[str] = None
    guardrail_checks: list[GuardrailCheck] = Field(default_factory=list)
    sanity_checks: list[SanityCheck] = Field(default_factory=list)
    latency_ms: float = 0.0
    row_count: int = 0
    tables_accessed: list[str] = Field(default_factory=list)


class WarningItem(BaseModel):
    code: str
    severity: Literal["info", "warning", "error"]
    title: str
    message: str


class SuggestionItem(BaseModel):
    label: str
    question: str
    metric_key: Optional[str] = None
    reason: Optional[str] = None


class QueryResponse(BaseModel):
    status: Literal["verified", "clarification_required", "refused", "guardrail_blocked"]
    question: str
    summary: str
    query_plan: Optional[QueryPlan] = None
    columns: list[ColumnMeta] = Field(default_factory=list)
    data: list[dict[str, Any]] = Field(default_factory=list)
    chart_spec: Optional[ChartSpec] = None
    audit_trail: AuditTrail
    warnings: list[WarningItem] = Field(default_factory=list)
    suggestions: list[SuggestionItem] = Field(default_factory=list)


# ----------------------------------------------------------------------------
# 4. Live Dashboard Persistence
# ----------------------------------------------------------------------------
class PinRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    question: str = Field(..., min_length=1)
    model_name: Optional[str] = None
    dashboard_id: Optional[str] = "default"
    col_span: int = Field(default=1, ge=1, le=2)


class DashboardCard(BaseModel):
    id: str
    title: str
    question: str
    model_name: str = "nusantara_commerce"
    dashboard_id: str = "default"
    col_span: int = 1
    position: int = 0
    customization: Optional[dict[str, Any]] = None
    created_at: str
    refreshed_at: str
    response: QueryResponse


class DashboardListResponse(BaseModel):
    cards: list[DashboardCard] = Field(default_factory=list)


class DeleteDashboardResponse(BaseModel):
    deleted: bool
    id: str


class DashboardBoard(BaseModel):
    id: str
    name: str
    description: str = ""
    is_default: bool = False
    card_count: int = 0
    created_at: str


class CreateBoardRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: str = ""


class DashboardBoardListResponse(BaseModel):
    boards: list[DashboardBoard] = Field(default_factory=list)


class GlobalFilterSpec(BaseModel):
    date_preset: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    region: Optional[str] = None
    product_category: Optional[str] = None
    customer_segment: Optional[str] = None


class RefreshAllRequest(BaseModel):
    dashboard_id: Optional[str] = None
    global_filters: Optional[GlobalFilterSpec] = None


class UpdateCardLayoutRequest(BaseModel):
    col_span: Optional[int] = Field(default=None, ge=1, le=2)
    position: Optional[int] = Field(default=None, ge=0)
    dashboard_id: Optional[str] = None
    customization: Optional[dict[str, Any]] = None


class SharedDashboardResponse(BaseModel):
    board: DashboardBoard
    cards: list[DashboardCard] = Field(default_factory=list)


class DashboardFilterDimension(BaseModel):
    key: str
    label: str
    values: list[str] = Field(default_factory=list)


class DashboardFiltersResponse(BaseModel):
    model_name: str
    dimensions: list[DashboardFilterDimension] = Field(default_factory=list)


class AutoGenerateDashboardRequest(BaseModel):
    model_name: str = Field(..., min_length=1)
    board_name: Optional[str] = None


class AutoGenerateDashboardResponse(BaseModel):
    board: DashboardBoard
    cards: list[DashboardCard] = Field(default_factory=list)
    generated_count: int
    model_name: str


# ----------------------------------------------------------------------------
# 5. Milestone 1 — Data Sources (BYO CSV/Parquet & PostgreSQL)
# ----------------------------------------------------------------------------
class DataSourceTableColumn(BaseModel):
    name: str
    type: str


class DataSourceTableInfo(BaseModel):
    name: str
    schema_name: str = "gold"
    row_count: int = 0
    columns: list[DataSourceTableColumn] = Field(default_factory=list)


class DataSourceItem(BaseModel):
    id: str
    name: str
    source_type: Literal["duckdb", "duckdb_upload", "postgres"]
    schema_name: str = "gold"
    description: str = ""
    is_default: bool = False
    status: Literal["connected", "error"] = "connected"
    tables: list[DataSourceTableInfo] = Field(default_factory=list)
    created_at: str
    host: Optional[str] = None
    port: Optional[int] = None
    database: Optional[str] = None
    username: Optional[str] = None


class DataSourceListResponse(BaseModel):
    sources: list[DataSourceItem] = Field(default_factory=list)


class DeleteDataSourceResponse(BaseModel):
    deleted: bool
    id: str


class PostgresTestRequest(BaseModel):
    host: str = Field(..., min_length=1)
    port: int = Field(default=5432, ge=1, le=65535)
    database: str = Field(..., min_length=1)
    username: str = Field(..., min_length=1)
    password: str = ""
    schema_name: str = Field(default="public", min_length=1)
    sslmode: str = Field(default="prefer")


class PostgresCreateRequest(PostgresTestRequest):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = ""


class PostgresTestResponse(BaseModel):
    ok: bool
    message: str
    tables: list[DataSourceTableInfo] = Field(default_factory=list)


class UploadDataResponse(BaseModel):
    source: DataSourceItem
    generated_model_name: Optional[str] = None
    yaml_preview: Optional[str] = None


# ----------------------------------------------------------------------------
# 6. Milestone 1 — Multi-Model Semantic Studio
# ----------------------------------------------------------------------------
class SemanticModelSummary(BaseModel):
    model_name: str
    display_name: str
    version: str
    currency: str
    description: str
    source_id: str = "nusantara_dwh"
    metrics_count: int
    dimensions_count: int
    file_name: str
    is_builtin: bool = False


class SemanticModelListResponse(BaseModel):
    models: list[SemanticModelSummary] = Field(default_factory=list)
    default_model: str = "nusantara_commerce"


class SemanticModelDetailResponse(BaseModel):
    summary: SemanticModelSummary
    yaml_content: str
    catalog: MetricCatalogResponse


class ValidateYamlRequest(BaseModel):
    yaml_content: str = Field(..., min_length=1)


class ValidateYamlResponse(BaseModel):
    valid: bool
    error: Optional[str] = None
    model_name: Optional[str] = None
    display_name: Optional[str] = None
    metrics_count: int = 0
    dimensions_count: int = 0


class SaveModelRequest(BaseModel):
    yaml_content: str = Field(..., min_length=1)
    overwrite: bool = True


class DeleteModelResponse(BaseModel):
    deleted: bool
    model_name: str


# ----------------------------------------------------------------------------
# 7. Fase B — Data Source Schema & Sample Row Preview
# ----------------------------------------------------------------------------
class DataSourcePreviewResponse(BaseModel):
    source_id: str
    table_name: str
    columns: list[DataSourceTableColumn] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)


# ----------------------------------------------------------------------------
# 8. Fase C — Workspace Authentication & Audit Logs
# ----------------------------------------------------------------------------
class AuthUser(BaseModel):
    id: str
    name: str
    email: str
    workspace: str
    role: Literal["admin", "analyst", "viewer"] = "analyst"
    rls_region: Optional[str] = None
    plan: str = "free"
    plan_expires_at: Optional[str] = None
    created_at: str


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=4, max_length=200)
    workspace: str = Field(default="Nusantara Commerce", max_length=120)
    role: Literal["admin", "analyst", "viewer"] = "analyst"
    rls_region: Optional[str] = None


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=1, max_length=200)


class AuthResponse(BaseModel):
    token: str
    access_token: str
    user: AuthUser

    @model_validator(mode="before")
    @classmethod
    def _sync_token_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            normalized = dict(data)
            if "token" in normalized and "access_token" not in normalized:
                normalized["access_token"] = normalized["token"]
            elif "access_token" in normalized and "token" not in normalized:
                normalized["token"] = normalized["access_token"]
            return normalized
        return data


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=1)
    workspace: Optional[str] = None


class GoogleAuthConfigResponse(BaseModel):
    enabled: bool
    client_id: Optional[str] = None


class AuthMeResponse(BaseModel):
    user: AuthUser


class AuditLogEntry(BaseModel):
    id: str
    timestamp: str
    user_email: str
    workspace: str
    model_name: str
    question: str
    status: str
    latency_ms: float
    metrics: list[str] = Field(default_factory=list)
    compiled_sql: Optional[str] = None
    rls_region: Optional[str] = None


class AuditLogListResponse(BaseModel):
    logs: list[AuditLogEntry] = Field(default_factory=list)
    total: int = 0


# ----------------------------------------------------------------------------
# 9. Tahap 2 — Midtrans Snap Billing & Plan Tiering
# ----------------------------------------------------------------------------
class PaymentRecord(BaseModel):
    order_id: str
    user_email: str
    workspace: str
    plan: str
    amount_idr: int
    status: str
    snap_token: Optional[str] = None
    redirect_url: Optional[str] = None
    created_at: str
    updated_at: str


class BillingStatusResponse(BaseModel):
    plan: str = "free"
    plan_expires_at: Optional[str] = None
    midtrans_enabled: bool = False
    midtrans_client_key: Optional[str] = None
    is_production: bool = False
    pro_price_idr: int = 149000
    payments: list[PaymentRecord] = Field(default_factory=list)


class BillingCheckoutRequest(BaseModel):
    plan: Literal["pro"] = "pro"


class BillingCheckoutResponse(BaseModel):
    order_id: str
    snap_token: str
    redirect_url: Optional[str] = None
    client_key: Optional[str] = None
    is_production: bool = False
    amount_idr: int = 149000


class BillingVerifyResponse(BaseModel):
    order_id: str
    status: str
    plan: str
    plan_expires_at: Optional[str] = None
    upgraded: bool = False


class BillingWebhookResponse(BaseModel):
    received: bool = True
    order_id: str
    status: str
    upgraded: bool = False
