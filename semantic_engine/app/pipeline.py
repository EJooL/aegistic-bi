"""End-to-end 5-Gate Aegistic Semantic & SQL Guardrail Pipeline."""

from __future__ import annotations

from datetime import timedelta
from typing import Optional

from semantic_engine.app.chart_recommender import PRESET_LABELS, recommend_chart
from semantic_engine.app.config import Settings, get_settings
from semantic_engine.app.data_sources import DataSourceStore
from semantic_engine.app.executor import execute_postgres_safe_sql, execute_safe_sql
from semantic_engine.app.intent_parser import parse_intent
from semantic_engine.app.model_registry import SemanticModelRegistry
from semantic_engine.app.schemas import (
    AuditMetricUsed,
    AuditTrail,
    DateRangeSpec,
    FilterSpec,
    GlobalFilterSpec,
    QueryPlan,
    QueryResponse,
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
        dim_part = f" berdasarkan {dim_labels}"

    date_part = ""
    if plan.date_range:
        if plan.date_range.quarters:
            date_part = f" untuk periode {', '.join(plan.date_range.quarters)}"
        elif plan.date_range.preset and plan.date_range.preset in PRESET_LABELS:
            date_part = f" untuk {PRESET_LABELS[plan.date_range.preset]}"
        elif plan.date_range.start_date and plan.date_range.end_date:
            date_part = (
                f" periode {plan.date_range.start_date} s/d {plan.date_range.end_date}"
            )

    return f"Menampilkan {metric_labels}{dim_part}{date_part} ({row_count} baris data)."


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

    def run_query(
        self,
        question: str,
        parser_mode: Optional[str] = None,
        model_name: Optional[str] = None,
        previous_plan: Optional[QueryPlan] = None,
        global_filters: Optional[GlobalFilterSpec] = None,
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
                    "SQL hasil kompilasi diblokir oleh AST SQL Guardrails: "
                    f"{guardrail_res.blocked_reason}"
                ),
                query_plan=plan,
                columns=[],
                data=[],
                chart_spec=None,
                audit_trail=AuditTrail(
                    verified=False,
                    parser_used=parse_res.parser_used,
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
                parser_used=parse_res.parser_used,
                metrics_used=metrics_used,
                compiled_sql=guardrail_res.safe_sql,
                guardrail_checks=guardrail_res.checks,
                sanity_checks=exec_res.sanity_checks,
                latency_ms=exec_res.latency_ms,
                row_count=exec_res.row_count,
                tables_accessed=guardrail_res.tables_accessed,
            ),
            warnings=exec_res.warnings,
            suggestions=[],
        )
