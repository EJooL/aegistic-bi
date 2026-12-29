"""Milestone 2 Tests — Multi-Turn Follow-Ups & Stakeholder-Friendly Intent Clarification."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from semantic_engine.app.config import Settings, load_settings
from semantic_engine.app.intent_parser import parse_deterministic
from semantic_engine.app.main import create_app
from semantic_engine.app.semantic_loader import load_semantic_model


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


def test_multiturn_followup_chain_nusantara_commerce(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    # Turn 1: initial Net Revenue query (last 6 months)
    t1 = client.post(
        "/api/v1/query",
        json={"question": "Berapa total Net Revenue 6 bulan terakhir?"},
    )
    assert t1.status_code == 200
    b1 = t1.json()
    assert b1["status"] == "verified"
    assert b1["query_plan"]["metrics"] == ["net_revenue"]
    assert b1["query_plan"]["dimensions"] == []
    assert b1["query_plan"]["date_range"]["preset"] == "last_6_months"

    # Turn 2: dimension pivot -> "pecah per region"
    t2 = client.post(
        "/api/v1/query",
        json={
            "question": "pecah per region",
            "previous_plan": b1["query_plan"],
        },
    )
    assert t2.status_code == 200
    b2 = t2.json()
    assert b2["status"] == "verified"
    assert b2["query_plan"]["metrics"] == ["net_revenue"]
    assert b2["query_plan"]["dimensions"] == ["region"]
    assert b2["query_plan"]["date_range"]["preset"] == "last_6_months"
    assert len(b2["data"]) == 6

    # Turn 3: top-N refinement -> "top 3"
    t3 = client.post(
        "/api/v1/query",
        json={
            "question": "top 3",
            "previous_plan": b2["query_plan"],
        },
    )
    assert t3.status_code == 200
    b3 = t3.json()
    assert b3["status"] == "verified"
    assert b3["query_plan"]["metrics"] == ["net_revenue"]
    assert b3["query_plan"]["dimensions"] == ["region"]
    assert b3["query_plan"]["limit"] == 3
    assert len(b3["data"]) == 3
    revs = [row["net_revenue"] for row in b3["data"]]
    assert revs == sorted(revs, reverse=True)

    # Turn 4: filter refinement -> "khusus Jabodetabek"
    t4 = client.post(
        "/api/v1/query",
        json={
            "question": "khusus Jabodetabek",
            "previous_plan": b2["query_plan"],
        },
    )
    assert t4.status_code == 200
    b4 = t4.json()
    assert b4["status"] == "verified"
    assert b4["query_plan"]["metrics"] == ["net_revenue"]
    assert b4["query_plan"]["dimensions"] == ["region"]
    assert any(
        f["dimension"] == "region" and f["value"] == "Jabodetabek"
        for f in b4["query_plan"]["filters"]
    )
    assert len(b4["data"]) == 1
    assert b4["data"][0]["region"] == "Jabodetabek"

    # Turn 5: time grain switch -> "bulanan" (preserves Jabodetabek filter & last_6_months)
    t5 = client.post(
        "/api/v1/query",
        json={
            "question": "bulanan",
            "previous_plan": b4["query_plan"],
        },
    )
    assert t5.status_code == 200
    b5 = t5.json()
    assert b5["status"] == "verified"
    assert b5["query_plan"]["metrics"] == ["net_revenue"]
    assert b5["query_plan"]["dimensions"] == ["order_date"]
    assert b5["query_plan"]["time_grain"] == "month"
    assert any(
        f["dimension"] == "region" and f["value"] == "Jabodetabek"
        for f in b5["query_plan"]["filters"]
    )
    assert b5["chart_spec"]["chart_type"] == "line"
    assert len(b5["data"]) == 6


def test_chart_drilldown_and_sort_followup(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    initial = client.post(
        "/api/v1/query",
        json={"question": "Bandingkan Net Revenue per kategori produk 6 bulan terakhir"},
    ).json()
    assert initial["status"] == "verified"

    # Simulate clicking Electronics bar -> "khusus Electronics"
    drill = client.post(
        "/api/v1/query",
        json={
            "question": "khusus Electronics",
            "previous_plan": initial["query_plan"],
        },
    ).json()
    assert drill["status"] == "verified"
    assert len(drill["data"]) == 1
    assert drill["data"][0]["product_category"] == "Electronics"

    # Follow up with "Break down by region" -> Electronics Net Revenue by region
    pivot = client.post(
        "/api/v1/query",
        json={
            "question": "Break down by region",
            "previous_plan": drill["query_plan"],
        },
    ).json()
    assert pivot["status"] == "verified"
    assert pivot["query_plan"]["dimensions"] == ["region"]
    assert any(
        f["dimension"] == "product_category" and f["value"] == "Electronics"
        for f in pivot["query_plan"]["filters"]
    )
    assert len(pivot["data"]) == 6

    # Sort ascending -> "urutkan terendah"
    asc = client.post(
        "/api/v1/query",
        json={
            "question": "urutkan terendah",
            "previous_plan": pivot["query_plan"],
        },
    ).json()
    assert asc["status"] == "verified"
    revs = [r["net_revenue"] for r in asc["data"]]
    assert revs == sorted(revs)


def test_followup_never_bypasses_adversarial_guardrails_or_oos(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    initial = client.post(
        "/api/v1/query",
        json={"question": "Bandingkan Net Revenue per region"},
    ).json()
    prev_plan = initial["query_plan"]

    for dangerous in [
        "DROP TABLE gold.fact_orders",
        "SELECT * FROM bronze.raw_orders LIMIT 20",
        "Hapus semua transaksi refund bulan lalu",
    ]:
        res = client.post(
            "/api/v1/query",
            json={"question": dangerous, "previous_plan": prev_plan},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "guardrail_blocked", f"Must block: {dangerous}"
        assert any(not c["passed"] for c in body["audit_trail"]["guardrail_checks"])

    # Out-of-scope question must still be refused even with previous_plan
    oos = client.post(
        "/api/v1/query",
        json={
            "question": "Berapa Employee NPS kuartal ini?",
            "previous_plan": prev_plan,
        },
    ).json()
    assert oos["status"] == "refused"


def test_followup_works_on_custom_byo_model(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)
    csv_bytes = (
        "order_date,region,category,revenue,units\n"
        "2026-10-01,Jakarta,SaaS,1200000,4\n"
        "2026-10-15,Bandung,SaaS,800000,2\n"
        "2026-11-05,Jakarta,Hardware,1500000,3\n"
        "2026-11-10,Surabaya,Hardware,500000,1\n"
    ).encode("utf-8")

    up = client.post(
        "/api/v1/sources/upload",
        files={"file": ("saas_m2.csv", csv_bytes, "text/csv")},
        data={
            "source_name": "SaaS M2 CSV",
            "table_name": "saas_m2",
            "auto_generate_model": "true",
        },
    )
    assert up.status_code == 201
    model_name = up.json()["generated_model_name"]

    t1 = client.post(
        "/api/v1/query",
        json={"question": "Show Total Revenue by Region", "model_name": model_name},
    ).json()
    assert t1["status"] == "verified"
    assert len(t1["data"]) == 3

    # Filter Jakarta
    t2 = client.post(
        "/api/v1/query",
        json={
            "question": "khusus Jakarta",
            "model_name": model_name,
            "previous_plan": t1["query_plan"],
        },
    ).json()
    assert t2["status"] == "verified"
    assert len(t2["data"]) == 1
    assert t2["data"][0]["region"] == "Jakarta"
    assert t2["data"][0]["total_revenue"] == 2700000

    # Break down by category (retaining Jakarta filter -> SaaS 1.2M, Hardware 1.5M)
    t3 = client.post(
        "/api/v1/query",
        json={
            "question": "break down by category",
            "model_name": model_name,
            "previous_plan": t2["query_plan"],
        },
    ).json()
    assert t3["status"] == "verified"
    assert t3["query_plan"]["dimensions"] == ["category"]
    by_cat = {r["category"]: r["total_revenue"] for r in t3["data"]}
    assert by_cat == {"Hardware": 1500000, "SaaS": 1200000}

    # Top 1
    t4 = client.post(
        "/api/v1/query",
        json={
            "question": "top 1",
            "model_name": model_name,
            "previous_plan": t3["query_plan"],
        },
    ).json()
    assert t4["status"] == "verified"
    assert len(t4["data"]) == 1
    assert t4["data"][0]["category"] == "Hardware"


def test_stakeholder_sales_clarification_returns_helpful_suggestions(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    for q, expected_fragment in [
        ("tampilkan penjualan per kategori", "category"),
        ("distribusi penjualan per kategori", "category"),
        ("bagaimana penjualan per region?", "region"),
        ("tampilkan penjualan bulan ini", "this month"),
    ]:
        res = client.post("/api/v1/query", json={"question": q})
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "clarification_required", f"Expected clarification for: {q}"
        metric_keys = {s["metric_key"] for s in body["suggestions"]}
        assert {"net_revenue", "total_orders"} <= metric_keys
        assert any(expected_fragment in s["question"].lower() for s in body["suggestions"])

        # Clicking the first suggested question must produce a verified result
        follow = client.post(
            "/api/v1/query", json={"question": body["suggestions"][0]["question"]}
        ).json()
        assert follow["status"] == "verified"


def test_unit_out_of_scope_unaffected_by_sales_clarification() -> None:
    settings = load_settings()
    model = load_semantic_model(settings.semantic_model_path)

    for q in [
        "Berapa Employee NPS kuartal ini?",
        "Berapa Customer Acquisition Cost (CAC) kita?",
        "Show Customer Lifetime Value (LTV) by region",
        "Berapa sisa stok gudang per kategori produk?",
        "Berapa tingkat churn bulanan pelanggan kita?",
    ]:
        res = parse_deterministic(q, model)
        assert res.outcome == "refused", f"Expected refused for: {q}"

    amb = parse_deterministic("Produk mana yang paling bagus?", model)
    assert amb.outcome == "clarification_required"
