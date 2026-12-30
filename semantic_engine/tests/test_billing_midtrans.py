"""Tahap 2 Tests — Midtrans Snap Payment Gateway, SHA-512 Webhook Verification & Plan Tiering."""

from __future__ import annotations

import hashlib
import shutil
from pathlib import Path
from typing import Optional

import pytest
from fastapi.testclient import TestClient

from semantic_engine.app.config import Settings, load_settings
from semantic_engine.app.main import PRO_PRICE_IDR, create_app


def _billing_client(
    tmp_path: Path,
    *,
    server_key: Optional[str] = "SB-Mid-server-test-key-123",
    client_key: Optional[str] = "SB-Mid-client-test-key-456",
    is_production: bool = False,
) -> TestClient:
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
        auth_secret="test-secret-billing",
        midtrans_server_key=server_key,
        midtrans_client_key=client_key,
        midtrans_is_production=is_production,
    )
    return TestClient(create_app(settings_override=settings))


def _signup_user(client: TestClient, email: str = "founder@nusantara.co.id") -> tuple[str, dict]:
    res = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Nadia Kusuma",
            "email": email,
            "password": "strong-password-123",
            "workspace": "Nusantara HQ",
            "role": "admin",
        },
    )
    assert res.status_code == 201
    body = res.json()
    return body["access_token"], body["user"]


def test_billing_status_and_checkout_guards(tmp_path: Path) -> None:
    # Unconfigured Midtrans returns midtrans_enabled=False and 503 on checkout
    client_off = _billing_client(tmp_path / "off", server_key=None, client_key=None)
    st_off = client_off.get("/api/v1/billing/status")
    assert st_off.status_code == 200
    assert st_off.json()["plan"] == "free"
    assert st_off.json()["midtrans_enabled"] is False
    assert st_off.json()["pro_price_idr"] == PRO_PRICE_IDR

    # Checkout requires authentication
    assert client_off.post("/api/v1/billing/checkout").status_code == 401

    token, user = _signup_user(client_off)
    assert user["plan"] == "free"
    assert user["plan_expires_at"] is None

    # Authenticated checkout when unconfigured returns 503
    res_503 = client_off.post(
        "/api/v1/billing/checkout",
        json={"plan": "pro"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_503.status_code == 503


def test_midtrans_checkout_and_sha512_webhook_upgrades_plan_to_pro(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import semantic_engine.app.main as main_mod

    server_key = "SB-Mid-server-secret-xyz"
    client_key = "SB-Mid-client-public-abc"
    client = _billing_client(
        tmp_path, server_key=server_key, client_key=client_key, is_production=False
    )
    token, _ = _signup_user(client, email="pro-webhook@nusantara.co.id")
    headers = {"Authorization": f"Bearer {token}"}

    def _fake_snap(**kwargs) -> dict:
        assert kwargs["server_key"] == server_key
        assert kwargs["amount_idr"] == PRO_PRICE_IDR
        assert kwargs["order_id"].startswith("AEG-PRO-")
        return {
            "token": "snap-token-mock-12345",
            "redirect_url": f"https://app.sandbox.midtrans.com/snap/v4/redirection/{kwargs['order_id']}",
        }

    monkeypatch.setattr(main_mod, "create_midtrans_snap_transaction", _fake_snap)

    checkout = client.post("/api/v1/billing/checkout", json={"plan": "pro"}, headers=headers)
    assert checkout.status_code == 200
    ck_body = checkout.json()
    order_id = ck_body["order_id"]
    assert order_id.startswith("AEG-PRO-")
    assert ck_body["snap_token"] == "snap-token-mock-12345"
    assert ck_body["client_key"] == client_key
    assert ck_body["is_production"] is False
    assert ck_body["amount_idr"] == PRO_PRICE_IDR

    # Forged webhook signature must return 403 Forbidden
    bad_wh = client.post(
        "/api/v1/billing/webhook",
        json={
            "order_id": order_id,
            "status_code": "200",
            "gross_amount": "149000.00",
            "transaction_status": "settlement",
            "signature_key": "forged-sha512-signature",
        },
    )
    assert bad_wh.status_code == 403

    # Valid SHA-512 signature with settlement upgrades user to pro for 30 days
    gross_amount = "149000.00"
    status_code = "200"
    valid_sig = hashlib.sha512(
        f"{order_id}{status_code}{gross_amount}{server_key}".encode("utf-8")
    ).hexdigest()

    ok_wh = client.post(
        "/api/v1/billing/webhook",
        json={
            "order_id": order_id,
            "status_code": status_code,
            "gross_amount": gross_amount,
            "transaction_status": "settlement",
            "signature_key": valid_sig,
        },
    )
    assert ok_wh.status_code == 200
    assert ok_wh.json() == {
        "received": True,
        "order_id": order_id,
        "status": "paid",
        "upgraded": True,
    }

    # Both /api/v1/auth/me and /api/v1/billing/status now report plan='pro'
    me = client.get("/api/v1/auth/me", headers=headers).json()["user"]
    assert me["plan"] == "pro"
    assert me["plan_expires_at"] is not None

    status_body = client.get("/api/v1/billing/status", headers=headers).json()
    assert status_body["plan"] == "pro"
    assert status_body["plan_expires_at"] is not None
    assert status_body["midtrans_enabled"] is True
    assert len(status_body["payments"]) == 1
    assert status_body["payments"][0]["order_id"] == order_id
    assert status_body["payments"][0]["status"] == "paid"


def test_midtrans_active_verify_upgrades_user_on_localhost(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import semantic_engine.app.main as main_mod

    server_key = "SB-Mid-server-local-verify"
    client = _billing_client(tmp_path, server_key=server_key)
    token, _ = _signup_user(client, email="pro-verify@nusantara.co.id")
    headers = {"Authorization": f"Bearer {token}"}

    monkeypatch.setattr(
        main_mod,
        "create_midtrans_snap_transaction",
        lambda **kwargs: {
            "token": "snap-verify-token",
            "redirect_url": "https://app.sandbox.midtrans.com/snap/v4/redirection/verify",
        },
    )
    monkeypatch.setattr(
        main_mod,
        "fetch_midtrans_order_status",
        lambda **kwargs: {
            "order_id": kwargs["order_id"],
            "transaction_status": "capture",
            "fraud_status": "accept",
            "status_code": "200",
        },
    )

    ck = client.post("/api/v1/billing/checkout", json={"plan": "pro"}, headers=headers).json()
    order_id = ck["order_id"]

    verify_res = client.post(f"/api/v1/billing/verify/{order_id}", headers=headers)
    assert verify_res.status_code == 200
    v_body = verify_res.json()
    assert v_body["order_id"] == order_id
    assert v_body["status"] == "paid"
    assert v_body["plan"] == "pro"
    assert v_body["plan_expires_at"] is not None
    assert v_body["upgraded"] is True

    # Unknown order returns 404
    assert client.post("/api/v1/billing/verify/AEG-PRO-NOPE0000", headers=headers).status_code == 404


def test_billing_store_postgres_mode(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import semantic_engine.app.billing_store as bill_mod

    executed_sql: list[str] = []

    class _FakeCursor:
        def fetchone(self):
            return None

        def fetchall(self):
            return []

    class _FakeConn:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def execute(self, sql: str, params=None):
            executed_sql.append(sql)
            return _FakeCursor()

    monkeypatch.setattr(bill_mod.psycopg, "connect", lambda *a, **kw: _FakeConn())
    store = bill_mod.BillingStore(
        tmp_path / "unused_billing.sqlite3",
        database_url="postgresql://postgres:secret@db.supabase.co:6543/postgres",
    )
    assert store._use_pg is True
    store.create_payment(
        order_id="AEG-PRO-TEST0001",
        user_email="pg@nusantara.co.id",
        workspace="PG Workspace",
        plan="pro",
        amount_idr=PRO_PRICE_IDR,
        snap_token="tok-123",
    )
    combined = "\n".join(executed_sql)
    assert "CREATE TABLE IF NOT EXISTS aegistic_payments" in combined
    assert "%s" in combined
    assert "?" not in combined
