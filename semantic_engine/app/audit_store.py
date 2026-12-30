"""Fase C — Query Audit Log Store (Supabase PostgreSQL via DATABASE_URL + SQLite fallback)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import psycopg
from psycopg.rows import dict_row

from semantic_engine.app.schemas import AuditLogEntry


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_postgres_url(url: Optional[str]) -> bool:
    return bool(url and url.strip().lower().startswith(("postgres://", "postgresql://")))


def _normalize_pg_url(url: str) -> str:
    stripped = url.strip()
    if stripped.lower().startswith("postgres://"):
        return "postgresql://" + stripped[len("postgres://") :]
    return stripped


class AuditLogStore:
    """Persists every conversational query and blocked SQL attempt to PostgreSQL or SQLite."""

    def __init__(
        self,
        db_path: Path | str,
        database_url: Optional[str] = None,
    ) -> None:
        self.db_path = Path(db_path)
        self._use_pg = _is_postgres_url(database_url)
        self.database_url = _normalize_pg_url(database_url) if self._use_pg and database_url else None
        self._table = "aegistic_audit_logs" if self._use_pg else "audit_logs"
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
        float_type = "DOUBLE PRECISION" if self._use_pg else "REAL"
        idx_prefix = "idx_aegistic_audit_logs" if self._use_pg else "idx_audit_logs"
        with self._connect() as conn:
            conn.execute(
                f"""
                CREATE TABLE IF NOT EXISTS {self._table} (
                    id TEXT PRIMARY KEY,
                    seq INTEGER,
                    timestamp TEXT NOT NULL,
                    user_email TEXT NOT NULL,
                    workspace TEXT NOT NULL DEFAULT 'default',
                    model_name TEXT NOT NULL DEFAULT 'nusantara_commerce',
                    question TEXT NOT NULL,
                    status TEXT NOT NULL,
                    latency_ms {float_type} NOT NULL DEFAULT 0.0,
                    metrics_json TEXT NOT NULL DEFAULT '[]',
                    compiled_sql TEXT,
                    rls_region TEXT
                )
                """
            )
            if self._use_pg:
                conn.execute(
                    f"ALTER TABLE {self._table} ADD COLUMN IF NOT EXISTS workspace TEXT NOT NULL DEFAULT 'default'"
                )
            else:
                cols = {
                    r["name"]
                    for r in conn.execute(f"PRAGMA table_info({self._table})").fetchall()
                }
                if "workspace" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._table} ADD COLUMN workspace TEXT NOT NULL DEFAULT 'default'"
                    )
            conn.execute(
                f"CREATE INDEX IF NOT EXISTS {idx_prefix}_timestamp ON {self._table} (timestamp DESC)"
            )
            conn.execute(
                f"CREATE INDEX IF NOT EXISTS {idx_prefix}_status ON {self._table} (status)"
            )
            if not self._use_pg:
                conn.commit()

    def record(
        self,
        *,
        user_email: str,
        workspace: str,
        question: str,
        status: str,
        latency_ms: float,
        metrics: list[str],
        compiled_sql: Optional[str],
        model_name: str = "nusantara_commerce",
        rls_region: Optional[str] = None,
    ) -> AuditLogEntry:
        entry_id = f"log_{uuid.uuid4().hex[:12]}"
        now = _utc_now_iso()
        ph = self._ph
        with self._connect() as conn:
            seq_row = conn.execute(
                f"SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM {self._table}"
            ).fetchone()
            next_seq = int(seq_row["next_seq"]) if seq_row else 1
            conn.execute(
                f"""
                INSERT INTO {self._table} (
                    id, seq, timestamp, user_email, workspace, model_name,
                    question, status, latency_ms, metrics_json, compiled_sql, rls_region
                ) VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (
                    entry_id,
                    next_seq,
                    now,
                    user_email,
                    workspace,
                    model_name,
                    question,
                    status,
                    round(float(latency_ms), 2),
                    json.dumps(metrics),
                    compiled_sql,
                    rls_region,
                ),
            )
            if not self._use_pg:
                conn.commit()
        return AuditLogEntry(
            id=entry_id,
            timestamp=now,
            user_email=user_email,
            workspace=workspace,
            model_name=model_name,
            question=question,
            status=status,
            latency_ms=round(float(latency_ms), 2),
            metrics=list(metrics),
            compiled_sql=compiled_sql,
            rls_region=rls_region,
        )

    def list_logs(
        self,
        *,
        limit: int = 100,
        status: Optional[str] = None,
        search: Optional[str] = None,
        workspace: Optional[str] = None,
    ) -> tuple[list[AuditLogEntry], int]:
        clamped_limit = max(1, min(int(limit), 500))
        where_parts: list[str] = []
        params: list[object] = []
        ph = self._ph
        like_op = "ILIKE" if self._use_pg else "LIKE"

        if workspace and workspace.strip():
            where_parts.append(f"workspace = {ph}")
            params.append(workspace.strip())
        if status and status.lower() != "all":
            where_parts.append(f"status = {ph}")
            params.append(status.strip())
        if search and search.strip():
            like_term = f"%{search.strip()}%"
            where_parts.append(
                f"(question {like_op} {ph} OR user_email {like_op} {ph} OR workspace {like_op} {ph} OR COALESCE(compiled_sql, '') {like_op} {ph})"
            )
            params.extend([like_term, like_term, like_term, like_term])

        where_sql = f"WHERE {' AND '.join(where_parts)}" if where_parts else ""
        with self._connect() as conn:
            total_row = conn.execute(
                f"SELECT COUNT(*) AS cnt FROM {self._table} {where_sql}", params
            ).fetchone()
            total = int(total_row["cnt"]) if total_row else 0
            rows = conn.execute(
                f"""
                SELECT id, timestamp, user_email, workspace, model_name, question,
                       status, latency_ms, metrics_json, compiled_sql, rls_region
                FROM {self._table}
                {where_sql}
                ORDER BY timestamp DESC, seq DESC
                LIMIT {ph}
                """,
                [*params, clamped_limit],
            ).fetchall()

        entries = [
            AuditLogEntry(
                id=row["id"],
                timestamp=row["timestamp"],
                user_email=row["user_email"],
                workspace=row["workspace"],
                model_name=row["model_name"] or "nusantara_commerce",
                question=row["question"],
                status=row["status"],
                latency_ms=float(row["latency_ms"] or 0.0),
                metrics=json.loads(row["metrics_json"] or "[]"),
                compiled_sql=row["compiled_sql"],
                rls_region=row["rls_region"],
            )
            for row in rows
        ]
        return entries, total
