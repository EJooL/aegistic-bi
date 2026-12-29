"""Tests for 1-Click Auto-Generate Complete Executive Dashboard (POST /api/v1/dashboards/auto-generate)."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from semantic_engine.app.config import Settings, load_settings
from semantic_engine.app.main import create_app


def _isolated_client(tmp_path: Path) -> TestClient:
    base = load_settings()
    if not base.dwh_path.exists():
        pytest.skip("aegistic.duckdb not built yet")

    models_dir = tmp_path / "semantic_models"
    models_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(base.semantic_model_path, models_dir / "commerce.yaml")

    settings = Settings(
        repo_root=base.repo_root,
        dwh_path_raw=str(base.dwh_path),
        semantic_model_path_raw=str(models_dir / "commerce.yaml"),
        dashboard_db_path_raw=str(tmp_path / "data" / "dashboards.sqlite3"),
        benchmark_path_raw=str(base.benchmark_path),
        parser_mode="deterministic",
        cors_origins=base.cors_origins,
    )
    return TestClient(create_app(settings_override=settings))


def test_auto_generate_dashboard_for_nusantara_commerce(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    res = client.post(
        "/api/v1/dashboards/auto-generate",
        json={"model_name": "nusantara_commerce"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["model_name"] == "nusantara_commerce"
    assert body["generated_count"] >= 6
    assert body["generated_count"] == len(body["cards"])
    assert body["board"]["card_count"] == body["generated_count"]
    assert "Executive Overview" in body["board"]["name"]

    chart_types = {c["response"]["chart_spec"]["chart_type"] for c in body["cards"]}
    assert len(chart_types) >= 6
    assert {"kpi", "area", "line", "horizontal_bar", "donut", "composed", "bar", "table"} <= chart_types

    # Verify the composed card carries 2 metrics for Bar+Line combo rendering
    composed_cards = [
        c for c in body["cards"] if c["response"]["chart_spec"]["chart_type"] == "composed"
    ]
    assert len(composed_cards) == 1
    assert len(composed_cards[0]["response"]["chart_spec"]["y_keys"]) == 2

    # Every card must be verified, pass all AST guardrails, and belong to the new board
    board_id = body["board"]["id"]
    for idx, card in enumerate(body["cards"]):
        assert card["dashboard_id"] == board_id
        assert card["position"] == idx
        assert card["response"]["status"] == "verified"
        assert card["response"]["audit_trail"]["verified"] is True
        assert all(c["passed"] for c in card["response"]["audit_trail"]["guardrail_checks"])
        assert len(card["response"]["data"]) > 0

    # Verify persistence via GET /api/v1/dashboards/boards and GET /api/v1/dashboards?dashboard_id=...
    boards = client.get("/api/v1/dashboards/boards").json()["boards"]
    assert any(b["id"] == board_id and b["card_count"] == body["generated_count"] for b in boards)
    fetched_cards = client.get(f"/api/v1/dashboards?dashboard_id={board_id}").json()["cards"]
    assert len(fetched_cards) == body["generated_count"]


def test_auto_generate_dashboard_for_uploaded_csv_model(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    csv_bytes = (
        "order_date,region,category,revenue,units,profit\n"
        "2026-08-05,Jakarta,SaaS,1200000,4,720000\n"
        "2026-08-18,Bandung,Hardware,800000,2,320000\n"
        "2026-09-10,Jakarta,SaaS,1500000,5,900000\n"
        "2026-09-22,Surabaya,Services,600000,3,420000\n"
        "2026-10-04,Bandung,SaaS,1100000,4,660000\n"
        "2026-10-19,Surabaya,Hardware,950000,3,380000\n"
    ).encode("utf-8")

    up = client.post(
        "/api/v1/sources/upload",
        files={"file": ("quarterly_saas.csv", csv_bytes, "text/csv")},
        data={
            "source_name": "Quarterly SaaS",
            "table_name": "quarterly_saas",
            "auto_generate_model": "true",
        },
    )
    assert up.status_code == 201
    model_name = up.json()["generated_model_name"]
    assert model_name == "quarterly_saas_model"

    gen = client.post(
        "/api/v1/dashboards/auto-generate",
        json={
            "model_name": model_name,
            "board_name": "Quarterly SaaS Executive Board",
        },
    )
    assert gen.status_code == 201
    body = gen.json()
    assert body["model_name"] == model_name
    assert body["board"]["name"] == "Quarterly SaaS Executive Board"
    assert body["generated_count"] >= 4
    assert body["generated_count"] == len(body["cards"])

    chart_types = {c["response"]["chart_spec"]["chart_type"] for c in body["cards"]}
    assert len(chart_types) >= 5
    assert {"kpi", "area", "horizontal_bar", "donut", "composed", "table"} <= chart_types

    for card in body["cards"]:
        assert card["response"]["status"] == "verified"
        assert card["response"]["audit_trail"]["verified"] is True
        assert len(card["response"]["data"]) > 0

    # Non-existent model returns 404
    missing = client.post(
        "/api/v1/dashboards/auto-generate",
        json={"model_name": "does_not_exist_model"},
    )
    assert missing.status_code == 404
