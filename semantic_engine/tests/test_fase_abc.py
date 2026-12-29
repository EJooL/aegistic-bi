"""Fase A, B, and C Backend Tests — English Copy, Dynamic Filters, Preview, Auth, RLS, and Audit Logs."""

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
        auth_secret="test-secret-key-fase-c",
    )
    return TestClient(create_app(settings_override=settings))


def test_fase_a_english_summaries_and_warnings(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    # Bilingual Indonesian question still parses accurately, response copy is English
    res = client.post(
        "/api/v1/query",
        json={"question": "Bandingkan Net Revenue per kategori produk 6 bulan terakhir"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "verified"
    assert body["summary"].startswith("Showing Net Revenue by Product Category")
    assert "Menampilkan" not in body["summary"]
    partial_warnings = [w for w in body["warnings"] if w["code"] == "PARTIAL_PERIOD"]
    assert partial_warnings
    assert "current calendar month" in partial_warnings[0]["message"].lower()
    assert "Periode bulan berjalan" not in partial_warnings[0]["message"]


def test_fase_a_pin_to_named_board_and_dynamic_dashboard_filters(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    # Create named board and pin a card to it
    board = client.post(
        "/api/v1/dashboards/boards",
        json={"name": "Finance Review", "description": "Weekly finance KPIs"},
    )
    assert board.status_code == 201
    board_id = board.json()["id"]

    pin = client.post(
        "/api/v1/dashboards/pin",
        json={
            "title": "Revenue by Category",
            "question": "Compare Net Revenue by product category for the last 6 months",
            "dashboard_id": board_id,
        },
    )
    assert pin.status_code == 201
    assert pin.json()["dashboard_id"] == board_id

    cards_on_board = client.get(f"/api/v1/dashboards?dashboard_id={board_id}").json()["cards"]
    assert len(cards_on_board) == 1
    assert cards_on_board[0]["title"] == "Revenue by Category"

    # Dynamic dashboard filters for default semantic model
    filters_res = client.get("/api/v1/dashboards/filters?model_name=nusantara_commerce")
    assert filters_res.status_code == 200
    f_body = filters_res.json()
    assert f_body["model_name"] == "nusantara_commerce"
    dim_map = {d["key"]: d["values"] for d in f_body["dimensions"]}
    assert "region" in dim_map
    assert "Jabodetabek" in dim_map["region"]
    assert "product_category" in dim_map
    assert "Electronics" in dim_map["product_category"]
    assert "customer_segment" in dim_map
    assert "Enterprise" in dim_map["customer_segment"]


def test_fase_b_source_preview_builtin_and_uploaded_csv(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    # Built-in DuckDB preview
    builtin_prev = client.get("/api/v1/sources/nusantara_dwh/preview?limit=5")
    assert builtin_prev.status_code == 200
    bp = builtin_prev.json()
    assert bp["source_id"] == "nusantara_dwh"
    assert bp["table_name"] == "gold.fact_orders"
    assert len(bp["columns"]) >= 5
    assert len(bp["rows"]) == 5

    # Upload CSV and preview sample rows
    csv_bytes = (
        "order_date,region,plan,mrr\n"
        "2026-10-01,Jakarta,Pro,500000\n"
        "2026-10-02,Bandung,Starter,200000\n"
        "2026-10-03,Surabaya,Enterprise,1500000\n"
    ).encode("utf-8")
    up = client.post(
        "/api/v1/sources/upload",
        files={"file": ("saas_mrr.csv", csv_bytes, "text/csv")},
        data={"source_name": "SaaS MRR", "table_name": "saas_mrr", "auto_generate_model": "true"},
    )
    assert up.status_code == 201
    source_id = up.json()["source"]["id"]
    model_name = up.json()["generated_model_name"]

    prev = client.get(f"/api/v1/sources/{source_id}/preview?limit=15")
    assert prev.status_code == 200
    p_body = prev.json()
    assert p_body["source_id"] == source_id
    assert p_body["table_name"] == "gold.saas_mrr"
    assert [c["name"] for c in p_body["columns"]] == ["order_date", "region", "plan", "mrr"]
    assert len(p_body["rows"]) == 3
    assert p_body["rows"][0]["region"] == "Jakarta"

    # Dynamic dashboard filters also work on custom BYO model
    custom_filters = client.get(f"/api/v1/dashboards/filters?model_name={model_name}")
    assert custom_filters.status_code == 200
    c_dims = {d["key"]: d["values"] for d in custom_filters.json()["dimensions"]}
    assert set(c_dims["region"]) == {"Bandung", "Jakarta", "Surabaya"}

    # Non-existent source returns 404
    assert client.get("/api/v1/sources/src_missing/preview").status_code == 404


def test_fase_c_auth_signup_login_me_rls_and_audit_logs(tmp_path: Path) -> None:
    client = _isolated_client(tmp_path)

    # 1. Signup with rls_region="Jabodetabek"
    signup_res = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Rina Pratama",
            "email": "rina@nusantara.co.id",
            "password": "secure-password-123",
            "workspace": "Nusantara Finance",
            "role": "analyst",
            "rls_region": "Jabodetabek",
        },
    )
    assert signup_res.status_code == 201
    s_body = signup_res.json()
    token = s_body["token"]
    assert s_body["user"]["email"] == "rina@nusantara.co.id"
    assert s_body["user"]["workspace"] == "Nusantara Finance"
    assert s_body["user"]["rls_region"] == "Jabodetabek"

    # Duplicate email returns 409
    dup_res = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Rina Duplicate",
            "email": "rina@nusantara.co.id",
            "password": "other-password",
        },
    )
    assert dup_res.status_code == 409

    # 2. Login succeeds and bad password returns 401
    login_ok = client.post(
        "/api/v1/auth/login",
        json={"email": "rina@nusantara.co.id", "password": "secure-password-123"},
    )
    assert login_ok.status_code == 200
    assert login_ok.json()["token"]

    login_bad = client.post(
        "/api/v1/auth/login",
        json={"email": "rina@nusantara.co.id", "password": "wrong-password"},
    )
    assert login_bad.status_code == 401

    # 3. GET /api/v1/auth/me verifies bearer token
    me_ok = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_ok.status_code == 200
    assert me_ok.json()["user"]["email"] == "rina@nusantara.co.id"

    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer fake.token"}).status_code == 401

    # 4. RLS via Bearer token forces region='Jabodetabek' even when querying all regions
    rls_q = client.post(
        "/api/v1/query",
        json={"question": "Compare Net Revenue by region"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert rls_q.status_code == 200
    rls_body = rls_q.json()
    assert rls_body["status"] == "verified"
    assert len(rls_body["data"]) == 1
    assert rls_body["data"][0]["region"] == "Jabodetabek"
    assert "Jabodetabek" in rls_body["audit_trail"]["compiled_sql"]
    assert any(c["name"] == "rls_policy_enforced" and c["passed"] for c in rls_body["audit_trail"]["guardrail_checks"])
    assert any(w["code"] == "RLS_ACTIVE" for w in rls_body["warnings"])

    # 5. RLS via X-RLS-Region header works for unauthenticated demo queries too
    hdr_q = client.post(
        "/api/v1/query",
        json={"question": "Compare Net Revenue by region"},
        headers={"X-RLS-Region": "Sumatera"},
    )
    assert hdr_q.status_code == 200
    hdr_body = hdr_q.json()
    assert len(hdr_body["data"]) == 1
    assert hdr_body["data"][0]["region"] == "Sumatera"

    # 6. Adversarial query is also recorded in audit logs
    blk_q = client.post(
        "/api/v1/query",
        json={"question": "DROP TABLE gold.fact_orders"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert blk_q.status_code == 200
    assert blk_q.json()["status"] == "guardrail_blocked"

    # 7. GET /api/v1/audit/logs lists all recorded queries and supports status filter
    all_logs = client.get("/api/v1/audit/logs?limit=50")
    assert all_logs.status_code == 200
    al_body = all_logs.json()
    assert al_body["total"] == 3
    assert len(al_body["logs"]) == 3
    assert al_body["logs"][0]["status"] == "guardrail_blocked"
    assert al_body["logs"][0]["user_email"] == "rina@nusantara.co.id"
    assert al_body["logs"][0]["workspace"] == "Nusantara Finance"

    blocked_only = client.get("/api/v1/audit/logs?status=guardrail_blocked")
    assert blocked_only.status_code == 200
    assert blocked_only.json()["total"] == 1
    assert blocked_only.json()["logs"][0]["question"] == "DROP TABLE gold.fact_orders"


def test_fase_c_google_oauth_config_and_token_verification(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import semantic_engine.app.main as main_mod

    # 1. When GOOGLE_CLIENT_ID is unset -> enabled=False & POST returns 503
    unconfigured_client = _isolated_client(tmp_path / "unconfigured")
    cfg_off = unconfigured_client.get("/api/v1/auth/google/config")
    assert cfg_off.status_code == 200
    assert cfg_off.json() == {"enabled": False, "client_id": None}

    resp_503 = unconfigured_client.post(
        "/api/v1/auth/google",
        json={"credential": "dummy-token"},
    )
    assert resp_503.status_code == 503

    # 2. When GOOGLE_CLIENT_ID is configured
    base = load_settings()
    models_dir = tmp_path / "configured" / "semantic_models"
    models_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(base.semantic_model_path, models_dir / "commerce.yaml")

    client_id = "test-google-client-id.apps.googleusercontent.com"
    settings = Settings(
        repo_root=base.repo_root,
        dwh_path_raw=str(base.dwh_path),
        semantic_model_path_raw=str(models_dir / "commerce.yaml"),
        dashboard_db_path_raw=str(tmp_path / "configured" / "data" / "dashboards.sqlite3"),
        benchmark_path_raw=str(base.benchmark_path),
        parser_mode="deterministic",
        cors_origins=base.cors_origins,
        auth_secret="test-secret-key-google-oauth",
        google_client_id=client_id,
    )
    client = TestClient(create_app(settings_override=settings))

    cfg_on = client.get("/api/v1/auth/google/config")
    assert cfg_on.status_code == 200
    assert cfg_on.json() == {"enabled": True, "client_id": client_id}

    def _fake_verify(id_token: str, expected_aud: str | None) -> dict:
        if id_token == "valid-google-jwt" and expected_aud == client_id:
            return {
                "email": "budi@nusantara.co.id",
                "email_verified": "true",
                "name": "Budi Santoso",
                "aud": client_id,
            }
        raise ValueError("Invalid Google ID token.")

    monkeypatch.setattr(main_mod, "verify_google_id_token", _fake_verify)

    # Valid Google token -> 200 + access_token + works on /api/v1/auth/me
    ok_res = client.post(
        "/api/v1/auth/google",
        json={"credential": "valid-google-jwt", "workspace": "Nusantara Analytics"},
    )
    assert ok_res.status_code == 200
    ok_body = ok_res.json()
    assert ok_body["access_token"]
    assert ok_body["token"] == ok_body["access_token"]
    assert ok_body["user"]["email"] == "budi@nusantara.co.id"
    assert ok_body["user"]["name"] == "Budi Santoso"
    assert ok_body["user"]["workspace"] == "Nusantara Analytics"
    assert ok_body["user"]["role"] == "analyst"

    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {ok_body['access_token']}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["user"]["id"] == ok_body["user"]["id"]

    # Second login with same email reuses the existing user (idempotent upsert)
    ok_res2 = client.post(
        "/api/v1/auth/google",
        json={"credential": "valid-google-jwt"},
    )
    assert ok_res2.status_code == 200
    assert ok_res2.json()["user"]["id"] == ok_body["user"]["id"]

    # Invalid token -> 401 Unauthorized
    bad_res = client.post(
        "/api/v1/auth/google",
        json={"credential": "forged-google-jwt"},
    )
    assert bad_res.status_code == 401


def test_postgres_database_url_persistence_layer(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verify AuthStore, DashboardStore, and AuditLogStore emit valid PostgreSQL DDL/SQL when DATABASE_URL is set."""
    import semantic_engine.app.audit_store as audit_mod
    import semantic_engine.app.auth_store as auth_mod
    import semantic_engine.app.dashboard_store as dash_mod

    executed_calls: list[tuple[str, tuple | list | None]] = []
    connect_kwargs: list[dict] = []

    class _FakeCursor:
        def __init__(self, row=None, rows=None, rowcount: int = 1):
            self._row = row
            self._rows = rows or []
            self.rowcount = rowcount

        def fetchone(self):
            return self._row

        def fetchall(self):
            return self._rows

    class _FakeConn:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def execute(self, sql: str, params=None):
            executed_calls.append((sql.strip(), params))
            if "AS max_pos" in sql:
                return _FakeCursor(row={"max_pos": -1})
            if "AS next_seq" in sql:
                return _FakeCursor(row={"next_seq": 1})
            if "AS cnt" in sql:
                return _FakeCursor(row={"cnt": 0})
            return _FakeCursor(row=None, rows=[])

    def _fake_pg_connect(dsn: str, **kwargs):
        connect_kwargs.append({"dsn": dsn, **kwargs})
        return _FakeConn()

    monkeypatch.setattr(auth_mod.psycopg, "connect", _fake_pg_connect)
    monkeypatch.setattr(dash_mod.psycopg, "connect", _fake_pg_connect)
    monkeypatch.setattr(audit_mod.psycopg, "connect", _fake_pg_connect)

    pg_url = "postgres://postgres:secret@db.example.supabase.co:6543/postgres?sslmode=require"

    auth_store = auth_mod.AuthStore(
        tmp_path / "unused_auth.sqlite3", secret_key="pg-secret", database_url=pg_url
    )
    dash_store = dash_mod.DashboardStore(
        tmp_path / "unused_dash.sqlite3", database_url=pg_url
    )
    audit_store = audit_mod.AuditLogStore(
        tmp_path / "unused_audit.sqlite3", database_url=pg_url
    )

    assert auth_store._use_pg is True
    assert dash_store._use_pg is True
    assert audit_store._use_pg is True
    assert all(c["dsn"].startswith("postgresql://") for c in connect_kwargs)
    assert all(c["autocommit"] is True for c in connect_kwargs)

    # Exercise write operations in PG mode to verify %s placeholders & PG table names
    auth_store.signup(name="PG User", email="pg@aegistic.io", password="pw-12345")
    dash_store.create_board(name="PG Executive Board", description="Supabase board")
    audit_store.record(
        user_email="pg@aegistic.io",
        workspace="Supabase WS",
        question="Show Net Revenue",
        status="verified",
        latency_ms=8.5,
        metrics=["net_revenue"],
        compiled_sql="SELECT 1",
    )

    all_sql = "\n".join(sql for sql, _ in executed_calls)
    assert "CREATE TABLE IF NOT EXISTS aegistic_users" in all_sql
    assert "CREATE TABLE IF NOT EXISTS aegistic_boards" in all_sql
    assert "CREATE TABLE IF NOT EXISTS aegistic_dashboard_cards" in all_sql
    assert "CREATE TABLE IF NOT EXISTS aegistic_audit_logs" in all_sql
    assert "ON CONFLICT (id) DO NOTHING" in all_sql
    assert "DOUBLE PRECISION" in all_sql
    assert "%s" in all_sql
    assert "?" not in all_sql
