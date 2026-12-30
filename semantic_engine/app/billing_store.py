"""Tahap 2 — Billing & Midtrans Payment Store (Supabase PostgreSQL + SQLite fallback)."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import psycopg
from psycopg.rows import dict_row

from semantic_engine.app.schemas import PaymentRecord


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_postgres_url(url: Optional[str]) -> bool:
    return bool(url and url.strip().lower().startswith(("postgres://", "postgresql://")))


def _normalize_pg_url(url: str) -> str:
    stripped = url.strip()
    if stripped.lower().startswith("postgres://"):
        return "postgresql://" + stripped[len("postgres://") :]
    return stripped


class BillingStore:
    """Persists Midtrans Snap payment transactions in Supabase PostgreSQL or local SQLite."""

    def __init__(
        self,
        db_path: Path | str,
        database_url: Optional[str] = None,
    ) -> None:
        self.db_path = Path(db_path)
        self._use_pg = _is_postgres_url(database_url)
        self.database_url = (
            _normalize_pg_url(database_url) if self._use_pg and database_url else None
        )
        self._table = "aegistic_payments"
        self._ph = "%s" if self._use_pg else "?"
        if not self._use_pg:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> Any:
        if self._use_pg and self.database_url:
            return psycopg.connect(
                self.database_url,
                autocommit=True,
                row_factory=dict_row,
                prepare_threshold=None,
            )
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                f"""
                CREATE TABLE IF NOT EXISTS {self._table} (
                    order_id TEXT PRIMARY KEY,
                    user_email TEXT NOT NULL,
                    workspace TEXT NOT NULL,
                    plan TEXT NOT NULL,
                    amount_idr INTEGER NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending',
                    snap_token TEXT,
                    redirect_url TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                f"CREATE INDEX IF NOT EXISTS idx_aegistic_payments_email ON {self._table} (user_email)"
            )
            if not self._use_pg:
                conn.commit()

    def _row_to_payment(self, row: Any) -> PaymentRecord:
        return PaymentRecord(
            order_id=row["order_id"],
            user_email=row["user_email"],
            workspace=row["workspace"],
            plan=row["plan"],
            amount_idr=int(row["amount_idr"]),
            status=row["status"],
            snap_token=row["snap_token"],
            redirect_url=row["redirect_url"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    def create_payment(
        self,
        *,
        order_id: str,
        user_email: str,
        workspace: str,
        plan: str,
        amount_idr: int,
        status: str = "pending",
        snap_token: Optional[str] = None,
        redirect_url: Optional[str] = None,
    ) -> PaymentRecord:
        now = _utc_now_iso()
        ph = self._ph
        normalized_email = user_email.strip().lower()
        with self._connect() as conn:
            conn.execute(
                f"""
                INSERT INTO {self._table} (
                    order_id, user_email, workspace, plan, amount_idr,
                    status, snap_token, redirect_url, created_at, updated_at
                ) VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (
                    order_id,
                    normalized_email,
                    workspace.strip() or "default",
                    plan.strip().lower(),
                    int(amount_idr),
                    status,
                    snap_token,
                    redirect_url,
                    now,
                    now,
                ),
            )
            if not self._use_pg:
                conn.commit()
        return PaymentRecord(
            order_id=order_id,
            user_email=normalized_email,
            workspace=workspace.strip() or "default",
            plan=plan.strip().lower(),
            amount_idr=int(amount_idr),
            status=status,
            snap_token=snap_token,
            redirect_url=redirect_url,
            created_at=now,
            updated_at=now,
        )

    def get_payment(self, order_id: str) -> Optional[PaymentRecord]:
        ph = self._ph
        with self._connect() as conn:
            row = conn.execute(
                f"SELECT * FROM {self._table} WHERE order_id = {ph}",
                (order_id,),
            ).fetchone()
        return self._row_to_payment(row) if row is not None else None

    def update_payment_status(
        self, order_id: str, status: str
    ) -> Optional[PaymentRecord]:
        now = _utc_now_iso()
        ph = self._ph
        with self._connect() as conn:
            conn.execute(
                f"""
                UPDATE {self._table}
                SET status = {ph}, updated_at = {ph}
                WHERE order_id = {ph}
                """,
                (status, now, order_id),
            )
            if not self._use_pg:
                conn.commit()
        return self.get_payment(order_id)

    def list_payments_for_user(
        self, user_email: str, limit: int = 50
    ) -> list[PaymentRecord]:
        normalized_email = user_email.strip().lower()
        clamped_limit = max(1, min(int(limit), 200))
        ph = self._ph
        with self._connect() as conn:
            rows = conn.execute(
                f"""
                SELECT * FROM {self._table}
                WHERE user_email = {ph}
                ORDER BY created_at DESC
                LIMIT {ph}
                """,
                (normalized_email, clamped_limit),
            ).fetchall()
        return [self._row_to_payment(r) for r in rows]
