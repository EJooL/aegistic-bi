"""End-to-end 5-Gate Aegistic Semantic & SQL Guardrail Pipeline."""

from __future__ import annotations

from datetime import timedelta
from typing import Optional

import duckdb
import psycopg

from semantic_engine.app.chart_recommender import PRESET_LABELS, recommend_chart
from semantic_engine.app.config import Settings, get_settings
from semantic_engine.app.data_sources import DataSourceStore
from semantic_engine.app.executor import execute_postgres_safe_sql, execute_safe_sql
from semantic_engine.app.intent_parser import parse_intent
from semantic_engine.app.model_registry import SemanticModelRegistry
from semantic_engine.app.schemas import (
    AuditMetricUsed,
    AuditTrail,
    DashboardFilterDimension,
    DashboardFiltersResponse,
    DateRangeSpec,
    FilterSpec,
    GlobalFilterSpec,
    GuardrailCheck,
    QueryPlan,
    QueryResponse,
    SortSpec,
    WarningItem,
)
from semantic_engine.app.semantic_loader import SemanticModel, load_semantic_model
from semantic_engine.app.sql_compiler import compile_query
from semantic_engine.app.sql_guardrails import verify_sql_guardrails


def _build_verified_summary(
    plan: QueryPlan, model: SemanticModel, row_count: int
) -> str:
    metric_labels = ", ".join(model.get_metric(k).label for k in plan.metrics)
    dim_part = ""
    if plan.dimensions:
        dim_labels = ", ".join(model.get_dimension(k).label for k in plan.dimensions)
        dim_part = f" by {dim_labels}"

    date_part = ""
    if plan.date_range:
        if plan.date_range.quarters:
            date_part = f" for {', '.join(plan.date_range.quarters)}"
        elif plan.date_range.preset and plan.date_range.preset in PRESET_LABELS:
            date_part = f" for {PRESET_LABELS[plan.date_range.preset]}"
        elif plan.date_range.start_date and plan.date_range.end_date:
            date_part = (
                f" from {plan.date_range.start_date} to {plan.date_range.end_date}"
            )

    row_word = "row" if row_count == 1 else "rows"
    return f"Showing {metric_labels}{dim_part}{date_part} ({row_count} {row_word})."


def _apply_global_filters_to_plan(
    plan: QueryPlan,
    model: SemanticModel,
    global_filters: Optional[GlobalFilterSpec],
) -> QueryPlan:
    """Safely merge dashboard-level cross-filters into a parsed QueryPlan."""
    if global_filters is None:
        return plan

    updated = plan.model_copy(deep=True)
    ref = model.reference_date_obj

    # 1. Date override
    if global_filters.start_date or global_filters.end_date:
        updated.date_range = DateRangeSpec(
            preset="custom",
            start_date=global_filters.start_date,
            end_date=global_filters.end_date,
        )
    elif global_filters.date_preset and global_filters.date_preset != "default":
        preset = global_filters.date_preset
        if preset == "all_time":
            updated.date_range = None
        elif preset == "last_30_days":
            updated.date_range = DateRangeSpec(
                preset=preset,
                start_date=(ref - timedelta(days=30)).isoformat(),
                end_date=ref.isoformat(),
            )
        elif preset == "last_3_months":
            updated.date_range = DateRangeSpec(
                preset=preset,
                start_date=(ref - timedelta(days=90)).isoformat(),
                end_date=ref.isoformat(),
            )
        elif preset == "last_6_months":
            updated.date_range = DateRangeSpec(
                preset=preset,
                start_date=(ref - timedelta(days=180)).isoformat(),
                end_date=ref.isoformat(),
            )
        elif preset == "last_12_months":
            updated.date_range = DateRangeSpec(
                preset=preset,
                start_date=(ref - timedelta(days=365)).isoformat(),
                end_date=ref.isoformat(),
            )
        elif preset == "ytd":
            updated.date_range = DateRangeSpec(
                preset=preset,
                start_date=f"{ref.year}-01-01",
                end_date=ref.isoformat(),
            )

    # 2. Dimension cross-filters (applied only if the dimension exists on active model)
    dim_overrides = [
        ("region", global_filters.region),
        ("product_category", global_filters.product_category),
        ("customer_segment", global_filters.customer_segment),
    ]
    for dim_key, val in dim_overrides:
        if not val or val == "all" or dim_key not in model.dimension_map:
            continue
        updated.filters = [f for f in updated.filters if f.dimension != dim_key]
        updated.filters.append(FilterSpec(dimension=dim_key, operator="=", value=val))

    return updated


class SemanticPipeline:
    """Orchestrates Gates 1 through 5 for conversational BI queries."""

    def __init__(
        self,
        settings: Optional[Settings] = None,
        model: Optional[SemanticModel] = None,
        data_sources: Optional[DataSourceStore] = None,
        model_registry: Optional[SemanticModelRegistry] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.model = model or load_semantic_model(self.settings.semantic_model_path)
        self.data_sources = data_sources or DataSourceStore(self.settings)
        self.model_registry = model_registry or SemanticModelRegistry(self.settings)

    def get_active_model(self, model_name: Optional[str] = None) -> SemanticModel:
        if not model_name or model_name == self.model.model_name:
            return self.model
        return self.model_registry.get_model(model_name)

    def get_dashboard_filters(
        self, model_name: Optional[str] = None, top_n: int = 30
    ) -> DashboardFiltersResponse:
        """Fetch dynamic categorical filter dimensions and top distinct values."""
        active_model = self.get_active_model(model_name)
        source_conn = self.data_sources.resolve_connection(active_model.source_id)
        clamped_n = max(1, min(int(top_n), 100))

        filter_dims: list[DashboardFilterDimension] = []
        for dim in active_model.dimensions:
            if dim.type != "categorical":
                continue
            values: list[str] = []
            try:
                if source_conn.source_type in {"duckdb", "duckdb_upload"} and source_conn.duckdb_path and source_conn.duckdb_path.exists():
                    conn = duckdb.connect(str(source_conn.duckdb_path), read_only=True)
                    try:
                        rows = conn.execute(
                            f'SELECT DISTINCT CAST("{dim.column}" AS VARCHAR) AS val '
                            f'FROM {dim.table} '
                            f'WHERE "{dim.column}" IS NOT NULL '
                            f'ORDER BY 1 ASC LIMIT {clamped_n}'
                        ).fetchall()
                        values = [str(r[0]) for r in rows if r[0] is not None and str(r[0]).strip()]
                    finally:
                        conn.close()
                elif source_conn.source_type == "postgres" and source_conn.pg_dsn:
                    with psycopg.connect(
                        source_conn.pg_dsn,
                        connect_timeout=5,
                        options="-c default_transaction_read_only=on",
                    ) as conn:
                        with conn.cursor() as cur:
                            cur.execute(
                                f'SELECT DISTINCT CAST("{dim.column}" AS TEXT) AS val '
                                f'FROM {dim.table} '
                                f'WHERE "{dim.column}" IS NOT NULL '
                                f'ORDER BY 1 ASC LIMIT %s',
                                (clamped_n,),
                            )
                            values = [str(r[0]) for r in cur.fetchall() if r[0] is not None and str(r[0]).strip()]
            except Exception:
                values = []

            if not values and dim.known_values:
                values = list(dim.known_values[:clamped_n])

            filter_dims.append(
                DashboardFilterDimension(
                    key=dim.key,
                    label=dim.label,
                    values=values,
                )
            )

        return DashboardFiltersResponse(
            model_name=active_model.model_name,
            dimensions=filter_dims,
        )

    def run_query(
        self,
        question: str,
        parser_mode: Optional[str] = None,
        model_name: Optional[str] = None,
        previous_plan: Optional[QueryPlan] = None,
        global_filters: Optional[GlobalFilterSpec] = None,
        rls_region: Optional[str] = None,
    ) -> QueryResponse:
        clean_question = question.strip()
        active_model = self.get_active_model(model_name)

        # ------------------------------------------------------------------
        # GATE 1: Intent Parsing & Semantic Matching
        # ------------------------------------------------------------------
        parse_res = parse_intent(
            question=clean_question,
            model=active_model,
            settings=self.settings,
            parser_mode_override=parser_mode,
            previous_plan=previous_plan,
        )

        if parse_res.outcome == "guardrail_blocked":
            attempted_sql = parse_res.attempted_sql or clean_question
            gr = verify_sql_guardrails(attempted_sql)
            return QueryResponse(
                status="guardrail_blocked",
                question=clean_question,
                summary=parse_res.reason,
                query_plan=None,
                columns=[],
                data=[],
                chart_spec=None,
                audit_trail=AuditTrail(
                    verified=False,
                    parser_used=parse_res.parser_used,
                    metrics_used=[],
                    compiled_sql=attempted_sql,
                    guardrail_checks=gr.checks,
                    sanity_checks=[],
                    latency_ms=0.0,
                    row_count=0,
                    tables_accessed=gr.tables_accessed,
                ),
                warnings=[
                    WarningItem(
                        code="GUARDRAIL_BLOCKED",
                        severity="error",
                        title="Blocked by SQL Guardrails",
                        message=gr.blocked_reason or parse_res.reason,
                    )
                ],
                suggestions=parse_res.suggestions,
            )

        if parse_res.outcome == "clarification_required":
            return QueryResponse(
                status="clarification_required",
                question=clean_question,
                summary=parse_res.reason,
                query_plan=None,
                columns=[],
                data=[],
                chart_spec=None,
                audit_trail=AuditTrail(
                    verified=False,
                    parser_used=parse_res.parser_used,
                    metrics_used=[],
                    compiled_sql=None,
                    guardrail_checks=[],
                    sanity_checks=[],
                    latency_ms=0.0,
                    row_count=0,
                    tables_accessed=[],
                ),
                warnings=[
                    WarningItem(
                        code="AMBIGUOUS_QUERY",
                        severity="warning",
                        title="Clarification Required",
                        message=parse_res.reason,
                    )
                ],
                suggestions=parse_res.suggestions,
            )

        if parse_res.outcome == "refused" or parse_res.query_plan is None:
            return QueryResponse(
                status="refused",
                question=clean_question,
                summary=parse_res.reason,
                query_plan=None,
                columns=[],
                data=[],
                chart_spec=None,
                audit_trail=AuditTrail(
                    verified=False,
                    parser_used=parse_res.parser_used,
                    metrics_used=[],
                    compiled_sql=None,
                    guardrail_checks=[],
                    sanity_checks=[],
                    latency_ms=0.0,
                    row_count=0,
                    tables_accessed=[],
                ),
                warnings=[
                    WarningItem(
                        code="OUT_OF_SCOPE",
                        severity="warning",
                        title="Metric Not Registered in Semantic Layer",
                        message=parse_res.reason,
                    )
                ],
                suggestions=parse_res.suggestions,
            )

        plan = _apply_global_filters_to_plan(
            parse_res.query_plan, active_model, global_filters
        )
        return self.execute_plan(
            plan=plan,
            question=clean_question,
            active_model=active_model,
            parser_used=parse_res.parser_used,
            rls_region=rls_region,
        )

    def execute_plan(
        self,
        plan: QueryPlan,
        question: str,
        active_model: SemanticModel,
        parser_used: str = "deterministic",
        rls_region: Optional[str] = None,
        force_chart_type: Optional[str] = None,
    ) -> QueryResponse:
        """Execute a QueryPlan through Gates 2-5 (Compile -> AST Guardrails -> Read-Only Exec -> Chart)."""
        clean_question = question.strip()

        # Fase C — Enforce Row-Level Security (RLS) region filter on QueryPlan before compilation
        clean_rls_region = (
            rls_region.strip()
            if rls_region and rls_region.strip() and rls_region.strip().lower() != "all"
            else None
        )
        rls_applied = False
        if clean_rls_region and "region" in active_model.dimension_map:
            plan = plan.model_copy(deep=True)
            plan.filters = [f for f in plan.filters if f.dimension != "region"]
            plan.filters.append(
                FilterSpec(dimension="region", operator="=", value=clean_rls_region)
            )
            rls_applied = True

        # ------------------------------------------------------------------
        # GATE 2: Deterministic SQL Compilation
        # ------------------------------------------------------------------
        compiled = compile_query(plan, active_model)

        # Resolve target data source connection
        source_conn = self.data_sources.resolve_connection(active_model.source_id)
        allowed_schemas = (
            (source_conn.schema_name, "gold")
            if source_conn.source_type == "postgres"
            else ("gold",)
        )

        # ------------------------------------------------------------------
        # GATE 3: sqlglot AST SQL Guardrails
        # ------------------------------------------------------------------
        guardrail_res = verify_sql_guardrails(
            compiled.sql, allowed_schemas=allowed_schemas
        )
        if not guardrail_res.passed:
            return QueryResponse(
                status="guardrail_blocked",
                question=clean_question,
                summary=(
                    "Compiled SQL blocked by AST SQL Guardrails: "
                    f"{guardrail_res.blocked_reason}"
                ),
                query_plan=plan,
                columns=[],
                data=[],
                chart_spec=None,
                audit_trail=AuditTrail(
                    verified=False,
                    parser_used=parser_used,
                    metrics_used=[],
                    compiled_sql=compiled.sql,
                    guardrail_checks=guardrail_res.checks,
                    sanity_checks=[],
                    latency_ms=0.0,
                    row_count=0,
                    tables_accessed=guardrail_res.tables_accessed,
                ),
                warnings=[
                    WarningItem(
                        code="GUARDRAIL_BLOCKED",
                        severity="error",
                        title="Blocked by SQL Guardrails",
                        message=guardrail_res.blocked_reason or "AST verification failed.",
                    )
                ],
                suggestions=[],
            )

        # ------------------------------------------------------------------
        # GATE 4: Safe Read-Only Execution & Sanity Checks
        # ------------------------------------------------------------------
        if source_conn.source_type == "postgres" and source_conn.pg_dsn:
            exec_res = execute_postgres_safe_sql(
                safe_sql=guardrail_res.safe_sql,
                pg_dsn=source_conn.pg_dsn,
                plan=plan,
                columns=compiled.columns,
                timeout_seconds=self.settings.query_timeout_seconds,
            )
        else:
            exec_res = execute_safe_sql(
                safe_sql=guardrail_res.safe_sql,
                db_path=source_conn.duckdb_path or self.settings.dwh_path,
                plan=plan,
                columns=compiled.columns,
                timeout_seconds=self.settings.query_timeout_seconds,
            )

        # ------------------------------------------------------------------
        # GATE 5: Chart Recommendation & Audit Trail Assembly
        # ------------------------------------------------------------------
        chart_spec = recommend_chart(plan, active_model, exec_res.rows)
        if force_chart_type in {
            "line",
            "area",
            "bar",
            "horizontal_bar",
            "donut",
            "composed",
            "kpi",
            "table",
        }:
            chart_spec = chart_spec.model_copy(update={"chart_type": force_chart_type})
        metrics_used = [
            AuditMetricUsed(
                key=m.key,
                label=m.label,
                formula_display=m.formula_display,
                mandatory_filters=list(m.mandatory_filters),
                caveats=list(m.caveats),
            )
            for m in (active_model.get_metric(k) for k in plan.metrics)
        ]

        summary = _build_verified_summary(plan, active_model, exec_res.row_count)
        guardrail_checks = list(guardrail_res.checks)
        warnings = list(exec_res.warnings)
        if rls_applied and clean_rls_region:
            guardrail_checks.append(
                GuardrailCheck(
                    name="rls_policy_enforced",
                    passed=True,
                    detail=f"Row-Level Security enforced: region = '{clean_rls_region}'.",
                )
            )
            warnings.append(
                WarningItem(
                    code="RLS_ACTIVE",
                    severity="info",
                    title="Row-Level Security Active",
                    message=(
                        f"Query results are scoped to region '{clean_rls_region}' "
                        "by your active Row-Level Security policy."
                    ),
                )
            )

        return QueryResponse(
            status="verified",
            question=clean_question,
            summary=summary,
            query_plan=plan,
            columns=compiled.columns,
            data=exec_res.rows,
            chart_spec=chart_spec,
            audit_trail=AuditTrail(
                verified=True,
                parser_used=parser_used,
                metrics_used=metrics_used,
                compiled_sql=guardrail_res.safe_sql,
                guardrail_checks=guardrail_checks,
                sanity_checks=exec_res.sanity_checks,
                latency_ms=exec_res.latency_ms,
                row_count=exec_res.row_count,
                tables_accessed=guardrail_res.tables_accessed,
            ),
            warnings=warnings,
            suggestions=[],
        )

    def build_auto_dashboard_cards(
        self,
        model_name: str,
        rls_region: Optional[str] = None,
    ) -> tuple[SemanticModel, list[tuple[str, str, int, QueryResponse]]]:
        """Generate and verify an executive suite of 7-10 dashboard cards for any semantic model."""
        active_model = self.get_active_model(model_name)
        if not active_model.metrics:
            raise ValueError(
                f"Semantic model '{active_model.model_name}' defines no metrics."
            )

        time_dims = [d for d in active_model.dimensions if d.type == "time"]
        cat_dims = [d for d in active_model.dimensions if d.type == "categorical"]
        primary_metric = active_model.metrics[0]

        # Candidate tuple: (title, question, plan, col_span, force_chart_type)
        candidates: list[tuple[str, str, QueryPlan, int, Optional[str]]] = []

        # a) Executive KPI Cards (up to 4 top metrics, chart_type='kpi')
        for m in active_model.metrics[:4]:
            candidates.append(
                (
                    m.label,
                    f"Show {m.label}",
                    QueryPlan(metrics=[m.key], dimensions=[], limit=10),
                    1,
                    "kpi",
                )
            )

        # b) Time-Series Monthly Trends (Trend #1 -> area, Trend #2 -> line, both full width)
        if time_dims:
            t_dim = time_dims[0]
            trend_metrics = [
                m for m in active_model.metrics if t_dim.key in m.allowed_dimensions
            ][:2]
            trend_chart_types = ["area", "line"]
            for idx, m in enumerate(trend_metrics):
                candidates.append(
                    (
                        f"Monthly {m.label} Trend",
                        f"Show monthly {m.label} trend",
                        QueryPlan(
                            metrics=[m.key],
                            dimensions=[t_dim.key],
                            time_grain="month",
                            sort=[SortSpec(field=t_dim.key, direction="asc")],
                            limit=24,
                        ),
                        2,
                        trend_chart_types[idx],
                    )
                )

        # c) Categorical Breakdowns with rich, data-appropriate visual variety
        allowed_cat_dims = [
            d for d in cat_dims if d.key in primary_metric.allowed_dimensions
        ][:4]

        def _pick_combo_secondary(dim_key: str):
            eligible = [
                m
                for m in active_model.metrics[1:]
                if dim_key in m.allowed_dimensions
            ]
            if not eligible:
                return None
            # Prefer a complementary format (e.g. currency + integer/percentage) for dual-axis combo
            for m in eligible:
                if m.format != primary_metric.format:
                    return m
            return eligible[0]

        # Breakdown #1: horizontal_bar (half width)
        if len(allowed_cat_dims) >= 1:
            d0 = allowed_cat_dims[0]
            candidates.append(
                (
                    f"{primary_metric.label} by {d0.label}",
                    f"Show {primary_metric.label} by {d0.label}",
                    QueryPlan(
                        metrics=[primary_metric.key],
                        dimensions=[d0.key],
                        sort=[SortSpec(field=primary_metric.key, direction="desc")],
                        limit=10,
                    ),
                    1,
                    "horizontal_bar",
                )
            )

        # Breakdown #2: donut (half width)
        if len(allowed_cat_dims) >= 2:
            d1 = allowed_cat_dims[1]
            candidates.append(
                (
                    f"{primary_metric.label} Share by {d1.label}",
                    f"Show {primary_metric.label} by {d1.label}",
                    QueryPlan(
                        metrics=[primary_metric.key],
                        dimensions=[d1.key],
                        sort=[SortSpec(field=primary_metric.key, direction="desc")],
                        limit=10,
                    ),
                    1,
                    "donut",
                )
            )

        # Breakdown #3: composed Bar+Line combo (3rd dim if present, else 1st dim with 2 metrics)
        if len(allowed_cat_dims) >= 3:
            d2 = allowed_cat_dims[2]
            sec_m = _pick_combo_secondary(d2.key)
            if sec_m is not None:
                combo_span = 1 if len(allowed_cat_dims) >= 4 else 2
                candidates.append(
                    (
                        f"{primary_metric.label} & {sec_m.label} by {d2.label}",
                        f"Show {primary_metric.label} and {sec_m.label} by {d2.label}",
                        QueryPlan(
                            metrics=[primary_metric.key, sec_m.key],
                            dimensions=[d2.key],
                            sort=[SortSpec(field=primary_metric.key, direction="desc")],
                            limit=10,
                        ),
                        combo_span,
                        "composed",
                    )
                )
            else:
                candidates.append(
                    (
                        f"{primary_metric.label} by {d2.label}",
                        f"Show {primary_metric.label} by {d2.label}",
                        QueryPlan(
                            metrics=[primary_metric.key],
                            dimensions=[d2.key],
                            sort=[SortSpec(field=primary_metric.key, direction="desc")],
                            limit=10,
                        ),
                        1,
                        "bar",
                    )
                )
        elif len(allowed_cat_dims) >= 1:
            d0 = allowed_cat_dims[0]
            sec_m = _pick_combo_secondary(d0.key)
            if sec_m is not None:
                candidates.append(
                    (
                        f"{primary_metric.label} & {sec_m.label} by {d0.label}",
                        f"Show {primary_metric.label} and {sec_m.label} by {d0.label}",
                        QueryPlan(
                            metrics=[primary_metric.key, sec_m.key],
                            dimensions=[d0.key],
                            sort=[SortSpec(field=primary_metric.key, direction="desc")],
                            limit=10,
                        ),
                        2,
                        "composed",
                    )
                )

        # Breakdown #4: vertical bar (half width) when 4th categorical dim exists
        if len(allowed_cat_dims) >= 4:
            d3 = allowed_cat_dims[3]
            candidates.append(
                (
                    f"{primary_metric.label} by {d3.label}",
                    f"Show {primary_metric.label} by {d3.label}",
                    QueryPlan(
                        metrics=[primary_metric.key],
                        dimensions=[d3.key],
                        sort=[SortSpec(field=primary_metric.key, direction="desc")],
                        limit=10,
                    ),
                    1,
                    "bar",
                )
            )

        # d) Multi-Metric Summary Table (1 full-width card on primary categorical dim)
        if allowed_cat_dims:
            primary_cat = allowed_cat_dims[0]
            summary_metrics = [
                m
                for m in active_model.metrics
                if primary_cat.key in m.allowed_dimensions
            ][:3]
            if len(summary_metrics) >= 2:
                metric_keys = [m.key for m in summary_metrics]
                metric_labels = ", ".join(m.label for m in summary_metrics)
                candidates.append(
                    (
                        f"Executive Summary by {primary_cat.label}",
                        f"Show {metric_labels} by {primary_cat.label}",
                        QueryPlan(
                            metrics=metric_keys,
                            dimensions=[primary_cat.key],
                            sort=[SortSpec(field=metric_keys[0], direction="desc")],
                            limit=10,
                        ),
                        2,
                        "table",
                    )
                )

        verified_cards: list[tuple[str, str, int, QueryResponse]] = []
        for title, question, plan, col_span, force_chart in candidates:
            try:
                resp = self.execute_plan(
                    plan=plan,
                    question=question,
                    active_model=active_model,
                    parser_used="auto_dashboard",
                    rls_region=rls_region,
                    force_chart_type=force_chart,
                )
            except Exception:
                continue
            if resp.status == "verified" and len(resp.data) > 0:
                verified_cards.append((title, question, col_span, resp))

        return active_model, verified_cards
