"""FastAPI entrypoint for the Aegistic Semantic Engine."""

from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from semantic_engine.app.config import Settings, get_settings
from semantic_engine.app.dashboard_store import DashboardStore
from semantic_engine.app.data_sources import generate_semantic_yaml_for_table
from semantic_engine.app.executor import check_duckdb_health
from semantic_engine.app.pipeline import SemanticPipeline
from semantic_engine.app.schemas import (
    CreateBoardRequest,
    DashboardBoard,
    DashboardBoardListResponse,
    DashboardCard,
    DashboardListResponse,
    DataSourceListResponse,
    DeleteDashboardResponse,
    DeleteDataSourceResponse,
    DeleteModelResponse,
    HealthResponse,
    MetricCatalogResponse,
    PinRequest,
    PostgresCreateRequest,
    PostgresTestRequest,
    PostgresTestResponse,
    QueryRequest,
    QueryResponse,
    RefreshAllRequest,
    SaveModelRequest,
    SemanticModelDetailResponse,
    SemanticModelListResponse,
    SemanticModelSummary,
    UpdateCardLayoutRequest,
    UploadDataResponse,
    ValidateYamlRequest,
    ValidateYamlResponse,
)


def create_app(settings_override: Optional[Settings] = None) -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = settings_override or get_settings()
    pipeline = SemanticPipeline(settings=settings)
    dashboard_store = DashboardStore(settings.dashboard_db_path)

    app = FastAPI(
        title="Aegistic Semantic & SQL Guardrail Engine",
        version=pipeline.model.version,
        description=(
            "Verified Self-Service BI backend powered by a Metrics-as-Code Semantic Layer "
            "and sqlglot AST SQL Guardrails."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Expose internals on app.state for programmatic inspection/testing
    app.state.settings = settings
    app.state.pipeline = pipeline
    app.state.dashboard_store = dashboard_store

    @app.get("/api/v1/health", response_model=HealthResponse, tags=["Health"])
    def get_health() -> HealthResponse:
        connected, gold_tables = check_duckdb_health(settings.dwh_path)
        return HealthResponse(
            status="ok" if connected else "degraded",
            service="aegistic-semantic-engine",
            duckdb_connected=connected,
            dwh_path=settings.dwh_path_raw,
            parser_mode=settings.parser_mode,
            metrics_loaded=len(pipeline.model.metrics),
            dimensions_loaded=len(pipeline.model.dimensions),
            gold_tables=gold_tables,
        )

    @app.get("/api/v1/metrics", response_model=MetricCatalogResponse, tags=["Semantic Layer"])
    def get_metrics(
        model_name: Optional[str] = Query(default=None),
    ) -> MetricCatalogResponse:
        try:
            active_model = pipeline.get_active_model(model_name)
        except FileNotFoundError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc
        return active_model.to_catalog_response()

    @app.post("/api/v1/query", response_model=QueryResponse, tags=["Analytics"])
    def post_query(request: QueryRequest) -> QueryResponse:
        try:
            return pipeline.run_query(
                question=request.question,
                parser_mode=request.parser_mode,
                model_name=request.model_name,
                previous_plan=request.previous_plan,
            )
        except FileNotFoundError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        except TimeoutError as exc:
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail=str(exc),
            ) from exc

    @app.get("/api/v1/dashboards", response_model=DashboardListResponse, tags=["Dashboards"])
    def list_dashboards(
        dashboard_id: Optional[str] = Query(default=None),
    ) -> DashboardListResponse:
        return DashboardListResponse(
            cards=dashboard_store.list_cards(dashboard_id=dashboard_id)
        )

    @app.get(
        "/api/v1/dashboards/boards",
        response_model=DashboardBoardListResponse,
        tags=["Dashboards"],
    )
    def list_dashboard_boards() -> DashboardBoardListResponse:
        return DashboardBoardListResponse(boards=dashboard_store.list_boards())

    @app.post(
        "/api/v1/dashboards/boards",
        response_model=DashboardBoard,
        status_code=status.HTTP_201_CREATED,
        tags=["Dashboards"],
    )
    def create_dashboard_board(request: CreateBoardRequest) -> DashboardBoard:
        return dashboard_store.create_board(
            name=request.name,
            description=request.description,
        )

    @app.delete(
        "/api/v1/dashboards/boards/{board_id}",
        response_model=DeleteDashboardResponse,
        tags=["Dashboards"],
    )
    def delete_dashboard_board(board_id: str) -> DeleteDashboardResponse:
        try:
            deleted = dashboard_store.delete_board(board_id)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dashboard board '{board_id}' not found.",
            )
        return DeleteDashboardResponse(deleted=True, id=board_id)

    @app.post(
        "/api/v1/dashboards/refresh-all",
        response_model=DashboardListResponse,
        tags=["Dashboards"],
    )
    def refresh_all_dashboard_cards(
        request: Optional[RefreshAllRequest] = None,
    ) -> DashboardListResponse:
        board_id = request.dashboard_id if request else None
        g_filters = request.global_filters if request else None
        cards = dashboard_store.list_cards(dashboard_id=board_id)
        refreshed_cards: list[DashboardCard] = []
        for card in cards:
            fresh_response = pipeline.run_query(
                question=card.question,
                model_name=card.model_name,
                global_filters=g_filters,
            )
            if g_filters is None:
                updated = dashboard_store.update_card(card.id, fresh_response)
                refreshed_cards.append(updated or card)
            else:
                # Cross-filtered preview: return live filtered results without overwriting base snapshot
                refreshed_cards.append(
                    card.model_copy(update={"response": fresh_response})
                )
        return DashboardListResponse(cards=refreshed_cards)

    @app.post(
        "/api/v1/dashboards/pin",
        response_model=DashboardCard,
        status_code=status.HTTP_201_CREATED,
        tags=["Dashboards"],
    )
    def pin_dashboard_card(request: PinRequest) -> DashboardCard:
        resolved_model = request.model_name or pipeline.model.model_name
        response = pipeline.run_query(
            question=request.question,
            model_name=resolved_model,
        )
        if response.status != "verified":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Only verified queries can be pinned to Live Dashboard "
                    f"(received status='{response.status}')."
                ),
            )
        return dashboard_store.create_card(
            title=request.title,
            question=request.question,
            response=response,
            model_name=resolved_model,
            dashboard_id=request.dashboard_id,
            col_span=request.col_span,
        )

    @app.patch(
        "/api/v1/dashboards/{card_id}/layout",
        response_model=DashboardCard,
        tags=["Dashboards"],
    )
    def update_dashboard_card_layout(
        card_id: str, request: UpdateCardLayoutRequest
    ) -> DashboardCard:
        updated = dashboard_store.update_card_layout(
            card_id=card_id,
            col_span=request.col_span,
            position=request.position,
            dashboard_id=request.dashboard_id,
        )
        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dashboard card '{card_id}' not found.",
            )
        return updated

    @app.post(
        "/api/v1/dashboards/{card_id}/refresh",
        response_model=DashboardCard,
        tags=["Dashboards"],
    )
    def refresh_dashboard_card(card_id: str) -> DashboardCard:
        existing = dashboard_store.get_card(card_id)
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dashboard card '{card_id}' not found.",
            )
        fresh_response = pipeline.run_query(
            question=existing.question,
            model_name=existing.model_name,
        )
        updated = dashboard_store.update_card(card_id, fresh_response)
        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dashboard card '{card_id}' not found.",
            )
        return updated

    @app.delete(
        "/api/v1/dashboards/{card_id}",
        response_model=DeleteDashboardResponse,
        tags=["Dashboards"],
    )
    def delete_dashboard_card(card_id: str) -> DeleteDashboardResponse:
        deleted = dashboard_store.delete_card(card_id)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dashboard card '{card_id}' not found.",
            )
        return DeleteDashboardResponse(deleted=True, id=card_id)

    @app.get("/api/v1/benchmark", tags=["Benchmark"])
    def get_benchmark() -> dict[str, Any]:
        benchmark_path = settings.benchmark_path
        if not benchmark_path.exists():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=(
                    f"Benchmark report not found at '{settings.benchmark_path_raw}'. "
                    "Run evaluation/run_benchmark.py first."
                ),
            )
        with benchmark_path.open("r", encoding="utf-8") as fh:
            return json.load(fh)

    # ------------------------------------------------------------------
    # Milestone 1 — Data Sources (CSV/Parquet Upload & Live PostgreSQL)
    # ------------------------------------------------------------------
    @app.get(
        "/api/v1/sources",
        response_model=DataSourceListResponse,
        tags=["Data Sources"],
    )
    def list_data_sources() -> DataSourceListResponse:
        return DataSourceListResponse(sources=pipeline.data_sources.list_sources())

    @app.post(
        "/api/v1/sources/upload",
        response_model=UploadDataResponse,
        status_code=status.HTTP_201_CREATED,
        tags=["Data Sources"],
    )
    async def upload_data_source(
        file: UploadFile = File(...),
        source_name: Optional[str] = Form(default=None),
        table_name: Optional[str] = Form(default=None),
        auto_generate_model: bool = Form(default=True),
    ) -> UploadDataResponse:
        raw_bytes = await file.read()
        try:
            source_item, db_file = pipeline.data_sources.upload_tabular_file(
                file_bytes=raw_bytes,
                filename=file.filename or "dataset.csv",
                source_name=source_name,
                table_name=table_name,
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

        generated_model_name: Optional[str] = None
        yaml_preview: Optional[str] = None
        if auto_generate_model and source_item.tables:
            _, yaml_text = generate_semantic_yaml_for_table(
                source_id=source_item.id,
                source_name=source_item.name,
                table_info=source_item.tables[0],
                duckdb_path=db_file,
            )
            summary = pipeline.model_registry.save_model(yaml_text, overwrite=True)
            generated_model_name = summary.model_name
            yaml_preview = yaml_text

        return UploadDataResponse(
            source=source_item,
            generated_model_name=generated_model_name,
            yaml_preview=yaml_preview,
        )

    @app.post(
        "/api/v1/sources/postgres/test",
        response_model=PostgresTestResponse,
        tags=["Data Sources"],
    )
    def test_postgres_source(request: PostgresTestRequest) -> PostgresTestResponse:
        return pipeline.data_sources.test_postgres(request)

    @app.post(
        "/api/v1/sources/postgres",
        status_code=status.HTTP_201_CREATED,
        tags=["Data Sources"],
    )
    def create_postgres_source(request: PostgresCreateRequest) -> dict[str, Any]:
        try:
            source_item = pipeline.data_sources.create_postgres_source(request)
        except ConnectionError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        return {"source": source_item.model_dump()}

    @app.delete(
        "/api/v1/sources/{source_id}",
        response_model=DeleteDataSourceResponse,
        tags=["Data Sources"],
    )
    def delete_data_source(source_id: str) -> DeleteDataSourceResponse:
        try:
            deleted = pipeline.data_sources.delete_source(source_id)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Data source '{source_id}' not found.",
            )
        return DeleteDataSourceResponse(deleted=True, id=source_id)

    # ------------------------------------------------------------------
    # Milestone 1 — Multi-Model Semantic Studio
    # ------------------------------------------------------------------
    @app.get(
        "/api/v1/models",
        response_model=SemanticModelListResponse,
        tags=["Semantic Studio"],
    )
    def list_semantic_models() -> SemanticModelListResponse:
        return SemanticModelListResponse(
            models=pipeline.model_registry.list_models(),
            default_model=pipeline.model.model_name,
        )

    @app.get(
        "/api/v1/models/{model_name}",
        response_model=SemanticModelDetailResponse,
        tags=["Semantic Studio"],
    )
    def get_semantic_model_detail(model_name: str) -> SemanticModelDetailResponse:
        try:
            return pipeline.model_registry.get_model_detail(model_name)
        except FileNotFoundError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc

    @app.post(
        "/api/v1/models/validate",
        response_model=ValidateYamlResponse,
        tags=["Semantic Studio"],
    )
    def validate_semantic_yaml(request: ValidateYamlRequest) -> ValidateYamlResponse:
        return pipeline.model_registry.validate_yaml(request.yaml_content)

    @app.post(
        "/api/v1/models",
        response_model=SemanticModelSummary,
        status_code=status.HTTP_201_CREATED,
        tags=["Semantic Studio"],
    )
    def save_semantic_model(request: SaveModelRequest) -> SemanticModelSummary:
        try:
            return pipeline.model_registry.save_model(
                yaml_content=request.yaml_content,
                overwrite=request.overwrite,
            )
        except FileExistsError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(exc),
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid semantic model YAML: {exc}",
            ) from exc

    @app.delete(
        "/api/v1/models/{model_name}",
        response_model=DeleteModelResponse,
        tags=["Semantic Studio"],
    )
    def delete_semantic_model(model_name: str) -> DeleteModelResponse:
        try:
            deleted = pipeline.model_registry.delete_model(model_name)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Semantic model '{model_name}' not found.",
            )
        return DeleteModelResponse(deleted=True, model_name=model_name)

    return app


app = create_app()
