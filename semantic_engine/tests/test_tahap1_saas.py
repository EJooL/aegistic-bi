"""Tahap 1 SaaS Hardening Tests — Multi-Workspace Isolation, Customization Persistence, Shared Boards, Excel (.xlsx) Upload, and Smart Diagnostics."""

from __future__ import annotations

import io
import shutil
from pathlib import Path

import openpyxl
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
        auth_secret="test-secret-tahap1",
    )
    return TestClient(create_app(settings_override=settings))


def test_multi_workspace_isolation_customization_and_public_shared_board(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    # Sign up two users in separate workspaces
    u_a = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Alice Alpha",
            "email": "alice@alpha.io",
            "password": "alpha-password",
            "workspace": "Alpha Corp",
            "role": "admin",
        },
    ).json()
    u_b = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Bob Beta",
            "email": "bob@beta.io",
            "password": "beta-password",
            "workspace": "Beta Labs",
            "role": "analyst",
        },
    ).json()

    hdr_a = {"Authorization": f"Bearer {u_a['access_token']}"}
    hdr_b = {"Authorization": f"Bearer {u_b['access_token']}"}

    # Alpha creates a named board & pins a card
    board_a = client.post(
        "/api/v1/dashboards/boards",
        json={"name": "Alpha Q4 Board", "description": "Alpha KPIs"},
        headers=hdr_a,
    )
    assert board_a.status_code == 201
    board_a_id = board_a.json()["id"]

    pin_a = client.post(
        "/api/v1/dashboards/pin",
        json={
            "title": "Alpha Revenue",
            "question": "Compare Net Revenue by region",
            "dashboard_id": board_a_id,
        },
        headers=hdr_a,
    )
    assert pin_a.status_code == 201
    card_a_id = pin_a.json()["id"]

    # Persist chart customization on Alpha's card via PATCH /layout
    custom_payload = {
        "title": "Alpha Regional Net Revenue",
        "subtitle": "Executive FY26 view",
        "chartType": "horizontal_bar",
        "primaryColor": "#34D399",
        "showLabels": True,
        "referenceLineValue": 10000000000,
    }
    patch_res = client.patch(
        f"/api/v1/dashboards/{card_a_id}/layout",
        json={"col_span": 2, "customization": custom_payload},
        headers=hdr_a,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["col_span"] == 2
    assert patch_res.json()["customization"] == custom_payload

    # Updating only position preserves customization
    patch_pos = client.patch(
        f"/api/v1/dashboards/{card_a_id}/layout",
        json={"position": 3},
        headers=hdr_a,
    )
    assert patch_pos.status_code == 200
    assert patch_pos.json()["position"] == 3
    assert patch_pos.json()["customization"] == custom_payload

    # Beta CANNOT see Alpha's board, cards, or mutate Alpha's card
    boards_b = client.get("/api/v1/dashboards/boards", headers=hdr_b).json()["boards"]
    assert all(b["id"] != board_a_id for b in boards_b)
    cards_b = client.get("/api/v1/dashboards", headers=hdr_b).json()["cards"]
    assert cards_b == []
    assert (
        client.delete(f"/api/v1/dashboards/{card_a_id}", headers=hdr_b).status_code == 404
    )

    # Public read-only shared endpoint works WITHOUT auth and includes persisted customization
    shared = client.get(f"/api/v1/dashboards/shared/{board_a_id}")
    assert shared.status_code == 200
    s_body = shared.json()
    assert s_body["board"]["id"] == board_a_id
    assert s_body["board"]["name"] == "Alpha Q4 Board"
    assert len(s_body["cards"]) == 1
    assert s_body["cards"][0]["customization"] == custom_payload

    assert client.get("/api/v1/dashboards/shared/board-nonexistent").status_code == 404

    # Audit log workspace isolation
    client.post("/api/v1/query", json={"question": "Show Net Revenue by region"}, headers=hdr_a)
    client.post("/api/v1/query", json={"question": "Show GMV by payment method"}, headers=hdr_b)

    logs_a = client.get("/api/v1/audit/logs", headers=hdr_a).json()
    logs_b = client.get("/api/v1/audit/logs", headers=hdr_b).json()
    assert logs_a["total"] == 1
    assert logs_a["logs"][0]["workspace"] == "Alpha Corp"
    assert logs_b["total"] == 1
    assert logs_b["logs"][0]["workspace"] == "Beta Labs"


def test_excel_xlsx_upload_preview_and_query(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Regional Sales"
    ws.append(["order_date", "region", "product_line", "revenue", "units"])
    ws.append(["2026-09-01", "Jakarta", "Cloud", 2500000, 10])
    ws.append(["2026-10-01", "Bandung", "Cloud", 1800000, 7])
    ws.append(["2026-11-01", "Jakarta", "Analytics", 3200000, 12])
    buf = io.BytesIO()
    wb.save(buf)
    xlsx_bytes = buf.getvalue()

    up = client.post(
        "/api/v1/sources/upload",
        files={
            "file": (
                "regional_sales.xlsx",
                xlsx_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        data={
            "source_name": "Regional Excel",
            "table_name": "regional_sales",
            "auto_generate_model": "true",
        },
    )
    assert up.status_code == 201
    payload = up.json()
    source_id = payload["source"]["id"]
    model_name = payload["generated_model_name"]
    assert model_name == "regional_sales_model"
    assert payload["source"]["tables"][0]["row_count"] == 3

    # Preview returns all 3 rows from ingested Excel sheet
    prev = client.get(f"/api/v1/sources/{source_id}/preview?limit=15")
    assert prev.status_code == 200
    assert len(prev.json()["rows"]) == 3

    # Query the Excel-backed semantic model
    q = client.post(
        "/api/v1/query",
        json={"question": "Show Total Revenue by Region", "model_name": model_name},
    )
    assert q.status_code == 200
    q_body = q.json()
    assert q_body["status"] == "verified"
    by_region = {r["region"]: r["total_revenue"] for r in q_body["data"]}
    assert by_region["Jakarta"] == 5700000
    assert by_region["Bandung"] == 1800000


def test_smart_diagnostic_why_drop_queries_auto_group_by_month(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    for question in [
        "Why did revenue change?",
        "Why did Net Revenue drop?",
        "Kenapa pendapatan turun?",
        "Why did Completed Orders decline?",
    ]:
        res = client.post("/api/v1/query", json={"question": question})
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "verified", f"Expected verified for: {question}"
        assert body["query_plan"]["dimensions"] == ["order_date"]
        assert body["query_plan"]["time_grain"] == "month"
        assert body["chart_spec"]["chart_type"] == "line"
        assert len(body["data"]) > 1
