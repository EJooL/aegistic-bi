"""Milestone 1 Tests — BYO CSV/Parquet Upload, Multi-Model Semantic Studio, and Schema Guardrails."""

from __future__ import annotations

import shutil
from pathlib import Path

from fastapi.testclient import TestClient

from semantic_engine.app.config import Settings, load_settings
from semantic_engine.app.main import create_app
from semantic_engine.app.sql_guardrails import verify_sql_guardrails


def _isolated_client(tmp_path: Path) -> tuple[TestClient, Path]:
    base = load_settings()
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
    app = create_app(settings_override=settings)
    return TestClient(app), models_dir


def test_csv_upload_generates_model_and_answers_queries(tmp_path: Path) -> None:
    client, _ = _isolated_client(tmp_path)

    # Built-in source is present
    sources_res = client.get("/api/v1/sources")
    assert sources_res.status_code == 200
    assert any(s["id"] == "nusantara_dwh" for s in sources_res.json()["sources"])

    # Upload a custom CSV dataset
    csv_bytes = (
        "order_date,region,category,revenue,units\n"
        "2026-10-01,Jakarta,SaaS,1200000,4\n"
        "2026-10-15,Bandung,SaaS,800000,2\n"
        "2026-11-05,Jakarta,Hardware,1500000,3\n"
        "2026-11-10,Surabaya,Hardware,500000,1\n"
    ).encode("utf-8")

    upload_res = client.post(
        "/api/v1/sources/upload",
        files={"file": ("saas_sales.csv", csv_bytes, "text/csv")},
        data={
            "source_name": "SaaS Sales CSV",
            "table_name": "saas_sales",
            "auto_generate_model": "true",
        },
    )
    assert upload_res.status_code == 201
    payload = upload_res.json()
    source_id = payload["source"]["id"]
    model_name = payload["generated_model_name"]
    assert model_name == "saas_sales_model"
    assert payload["source"]["tables"][0]["row_count"] == 4

    # Query the newly uploaded CSV through the 5-Gate Semantic Engine
    q_res = client.post(
        "/api/v1/query",
        json={
            "question": "Show Total Revenue by Region",
            "model_name": model_name,
        },
    )
    assert q_res.status_code == 200
    q_data = q_res.json()
    assert q_data["status"] == "verified"
    assert q_data["audit_trail"]["verified"] is True
    assert len(q_data["data"]) == 3
    by_region = {r["region"]: r["total_revenue"] for r in q_data["data"]}
    assert by_region["Jakarta"] == 2700000
    assert by_region["Bandung"] == 800000
    assert by_region["Surabaya"] == 500000

    # Stakeholder natural Indonesian phrasing with reversed word order ("brand kopi" -> coffee_brand)
    stakeholder_res = client.post(
        "/api/v1/query",
        json={
            "question": "tampilkan distribusi penjualan tiap region",
            "model_name": model_name,
        },
    )
    assert stakeholder_res.status_code == 200
    assert stakeholder_res.json()["status"] == "verified"
    assert len(stakeholder_res.json()["data"]) == 3

    # Guardrails still block destructive SQL on custom model
    adv_res = client.post(
        "/api/v1/query",
        json={
            "question": "DROP TABLE gold.saas_sales",
            "model_name": model_name,
        },
    )
    assert adv_res.status_code == 200
    assert adv_res.json()["status"] == "guardrail_blocked"

    # Cleanup custom model & source
    del_model = client.delete(f"/api/v1/models/{model_name}")
    assert del_model.status_code == 200
    del_src = client.delete(f"/api/v1/sources/{source_id}")
    assert del_src.status_code == 200


def test_semantic_studio_validate_save_and_protect_builtin(tmp_path: Path) -> None:
    client, _ = _isolated_client(tmp_path)

    models_res = client.get("/api/v1/models")
    assert models_res.status_code == 200
    models_data = models_res.json()
    assert models_data["default_model"] == "nusantara_commerce"
    assert any(m["model_name"] == "nusantara_commerce" for m in models_data["models"])

    # Invalid YAML validation returns valid=False with error message
    bad_val = client.post(
        "/api/v1/models/validate",
        json={"yaml_content": "model_name: broken\nmetrics: []\n"},
    )
    assert bad_val.status_code == 200
    assert bad_val.json()["valid"] is False
    assert bad_val.json()["error"]

    # Built-in model cannot be deleted
    del_builtin = client.delete("/api/v1/models/nusantara_commerce")
    assert del_builtin.status_code == 400


def test_guardrails_support_configured_postgres_schema_and_block_system_tables() -> None:
    ok_res = verify_sql_guardrails(
        "SELECT region, SUM(amount) AS rev FROM public.orders GROUP BY region LIMIT 50",
        allowed_schemas=("public", "gold"),
    )
    assert ok_res.passed is True
    assert "public.orders" in ok_res.tables_accessed

    bad_res = verify_sql_guardrails(
        "SELECT * FROM pg_catalog.pg_tables LIMIT 10",
        allowed_schemas=("public", "gold"),
    )
    assert bad_res.passed is False


def test_bilingual_stakeholder_phrasing_brand_kopi_matches_coffee_brand(
    tmp_path: Path,
) -> None:
    client, _ = _isolated_client(tmp_path)
    csv_bytes = (
        "coffee_brand,city,base_price_idr\n"
        "Kopi Kenangan,Jakarta,22000\n"
        "Fore Coffee,Jakarta,28000\n"
        "Kopi Kenangan,Bandung,22000\n"
        "Janji Jiwa,Surabaya,20000\n"
    ).encode("utf-8")

    up = client.post(
        "/api/v1/sources/upload",
        files={"file": ("coffee_wars.csv", csv_bytes, "text/csv")},
        data={"auto_generate_model": "true"},
    )
    assert up.status_code == 201
    model_name = up.json()["generated_model_name"]

    res = client.post(
        "/api/v1/query",
        json={
            "question": "tampilkan distribusi penjualan tiap brand kopi",
            "model_name": model_name,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "verified"
    assert body["query_plan"]["dimensions"] == ["coffee_brand"]
    assert len(body["data"]) == 3
