"""Milestone 3 Tests — Named Dashboards, Card Layout, and Global Cross-Filters."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from semantic_engine.app.config import Settings, load_settings
from semantic_engine.app.main import create_app


def _client(tmp_path: Path) -> TestClient:
    base = load_settings()
    settings = Settings(
        repo_root=base.repo_root,
        dwh_path_raw=str(base.dwh_path),
        semantic_model_path_raw=str(base.semantic_model_path),
        dashboard_db_path_raw=str(tmp_path / "dashboards.sqlite3"),
        benchmark_path_raw=str(base.benchmark_path),
        parser_mode="deterministic",
        cors_origins=base.cors_origins,
    )
    return TestClient(create_app(settings_override=settings))


def test_named_dashboards_layout_and_global_cross_filters(tmp_path: Path) -> None:
    client = _client(tmp_path)

    # Default Executive Overview board exists
    boards_res = client.get("/api/v1/dashboards/boards")
    assert boards_res.status_code == 200
    assert any(b["id"] == "default" for b in boards_res.json()["boards"])

    # Create a custom named dashboard
    create_res = client.post(
        "/api/v1/dashboards/boards",
        json={"name": "Regional Ops", "description": "Regional performance tracking"},
    )
    assert create_res.status_code == 201
    board_id = create_res.json()["id"]

    # Pin a card into Regional Ops
    pin_res = client.post(
        "/api/v1/dashboards/pin",
        json={
            "title": "Net Revenue by Category",
            "question": "Bandingkan Net Revenue per kategori produk 6 bulan terakhir",
            "dashboard_id": board_id,
            "col_span": 1,
        },
    )
    assert pin_res.status_code == 201
    card = pin_res.json()
    card_id = card["id"]
    assert card["dashboard_id"] == board_id
    assert card["col_span"] == 1

    # Resize card to full-width (col_span=2)
    layout_res = client.patch(
        f"/api/v1/dashboards/{card_id}/layout",
        json={"col_span": 2, "position": 0},
    )
    assert layout_res.status_code == 200
    assert layout_res.json()["col_span"] == 2

    # Apply global cross-filter (region = Jabodetabek, date_preset = last_3_months)
    filter_res = client.post(
        "/api/v1/dashboards/refresh-all",
        json={
            "dashboard_id": board_id,
            "global_filters": {
                "date_preset": "last_3_months",
                "region": "Jabodetabek",
            },
        },
    )
    assert filter_res.status_code == 200
    filtered_cards = filter_res.json()["cards"]
    assert len(filtered_cards) == 1
    filtered_sql = filtered_cards[0]["response"]["audit_trail"]["compiled_sql"]
    assert "Jabodetabek" in filtered_sql
    assert filtered_cards[0]["response"]["status"] == "verified"

    # Cannot delete default board
    del_default = client.delete("/api/v1/dashboards/boards/default")
    assert del_default.status_code == 400

    # Delete custom board moves cards back to default cleanly
    del_custom = client.delete(f"/api/v1/dashboards/boards/{board_id}")
    assert del_custom.status_code == 200
