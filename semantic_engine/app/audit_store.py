"""Fase C — SQLite Query Audit Log Store for Governance & Security Compliance."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from semantic_engine.app.schemas import AuditLogEntry


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class AuditLogStore:
    """Persists every conversational query and blocked SQL attempt to local SQLite."""

    def __init__(self, db_path: Path | str) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id TEXT PRIMARY KEY,
                    seq INTEGER,
                    timestamp TEXT NOT NULL,
                    user_email TEXT NOT NULL,
                    workspace TEXT NOT NULL,
                    model_name TEXT NOT NULL DEFAULT 'nusantara_commerce',
                    question TEXT NOT NULL,
                    status TEXT NOT NULL,
                    latency_ms REAL NOT NULL DEFAULT 0.0,
                    metrics_json TEXT NOT NULL DEFAULT '[]',
                    compiled_sql TEXT,
                    rls_region TEXT
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_audit_logs_status ON audit_logs (status)"
            )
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
        with self._connect() as conn:
            seq_row = conn.execute(
                "SELECT COALESCE(MAX(seq), 0) + 1 FROM audit_logs"
            ).fetchone()
            next_seq = int(seq_row[0]) if seq_row else 1
            conn.execute(
                """
                INSERT INTO audit_logs (
                    id, seq, timestamp, user_email, workspace, model_name,
                    question, status, latency_ms, metrics_json, compiled_sql, rls_region
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    ) -> tuple[list[AuditLogEntry], int]:
        clamped_limit = max(1, min(int(limit), 500))
        where_parts: list[str] = []
        params: list[object] = []

        if status and status.lower() != "all":
            where_parts.append("status = ?")
            params.append(status.strip())
        if search and search.strip():
            like_term = f"%{search.strip()}%"
            where_parts.append(
                "(question LIKE ? OR user_email LIKE ? OR workspace LIKE ? OR COALESCE(compiled_sql, '') LIKE ?)"
            )
            params.extend([like_term, like_term, like_term, like_term])

        where_sql = f"WHERE {' AND '.join(where_parts)}" if where_parts else ""
        with self._connect() as conn:
            total_row = conn.execute(
                f"SELECT COUNT(*) FROM audit_logs {where_sql}", params
            ).fetchone()
            total = int(total_row[0]) if total_row else 0
            rows = conn.execute(
                f"""
                SELECT id, timestamp, user_email, workspace, model_name, question,
                       status, latency_ms, metrics_json, compiled_sql, rls_region
                FROM audit_logs
                {where_sql}
                ORDER BY timestamp DESC, seq DESC
                LIMIT ?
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
