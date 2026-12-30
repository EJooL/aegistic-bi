"""Persistence layer for named Live Dashboards and pinned cards (PostgreSQL + SQLite)."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import psycopg
from psycopg.rows import dict_row

from semantic_engine.app.schemas import DashboardBoard, DashboardCard, QueryResponse

DEFAULT_BOARD_ID = "default"
DEFAULT_WORKSPACE = "default"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_postgres_url(url: Optional[str]) -> bool:
    return bool(url and url.strip().lower().startswith(("postgres://", "postgresql://")))


def _normalize_pg_url(url: str) -> str:
    stripped = url.strip()
    if stripped.lower().startswith("postgres://"):
        return "postgresql://" + stripped[len("postgres://") :]
    return stripped


def _normalize_workspace(workspace: Optional[str]) -> str:
    clean = (workspace or "").strip()
    return clean if clean else DEFAULT_WORKSPACE


def _default_board_id_for_workspace(workspace: str) -> str:
    ws = _normalize_workspace(workspace)
    if ws == DEFAULT_WORKSPACE:
        return DEFAULT_BOARD_ID
    digest = hashlib.sha1(ws.lower().encode("utf-8")).hexdigest()[:10]
    return f"default-{digest}"


class DashboardStore:
    """Manages multi-workspace named dashboards and pinned cards in PostgreSQL or SQLite."""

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
        self._boards_table = "aegistic_boards" if self._use_pg else "dashboard_boards"
        self._cards_table = (
            "aegistic_dashboard_cards" if self._use_pg else "dashboard_cards"
        )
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
        ph = self._ph
        with self._connect() as conn:
            if self._use_pg:
                conn.execute(
                    f"""
                    CREATE TABLE IF NOT EXISTS {self._boards_table} (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        description TEXT NOT NULL DEFAULT '',
                        is_default BOOLEAN NOT NULL DEFAULT FALSE,
                        workspace TEXT NOT NULL DEFAULT 'default',
                        created_at TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    f"ALTER TABLE {self._boards_table} ADD COLUMN IF NOT EXISTS workspace TEXT NOT NULL DEFAULT 'default'"
                )
                conn.execute(
                    f"""
                    INSERT INTO {self._boards_table} (id, name, description, is_default, workspace, created_at)
                    VALUES ({ph}, {ph}, {ph}, TRUE, {ph}, {ph})
                    ON CONFLICT (id) DO NOTHING
                    """,
                    (
                        DEFAULT_BOARD_ID,
                        "Executive Overview",
                        "Primary governed KPI dashboard for Nusantara Commerce & BYO models.",
                        DEFAULT_WORKSPACE,
                        _utc_now_iso(),
                    ),
                )
                conn.execute(
                    f"""
                    CREATE TABLE IF NOT EXISTS {self._cards_table} (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        question TEXT NOT NULL,
                        model_name TEXT NOT NULL DEFAULT 'nusantara_commerce',
                        dashboard_id TEXT NOT NULL DEFAULT 'default',
                        workspace TEXT NOT NULL DEFAULT 'default',
                        col_span INTEGER NOT NULL DEFAULT 1,
                        position INTEGER NOT NULL DEFAULT 0,
                        customization_json TEXT NOT NULL DEFAULT '{{}}',
                        created_at TEXT NOT NULL,
                        refreshed_at TEXT NOT NULL,
                        response_json TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    f"ALTER TABLE {self._cards_table} ADD COLUMN IF NOT EXISTS workspace TEXT NOT NULL DEFAULT 'default'"
                )
                conn.execute(
                    f"ALTER TABLE {self._cards_table} ADD COLUMN IF NOT EXISTS customization_json TEXT NOT NULL DEFAULT '{{}}'"
                )
            else:
                conn.execute(
                    f"""
                    CREATE TABLE IF NOT EXISTS {self._boards_table} (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        description TEXT NOT NULL DEFAULT '',
                        is_default INTEGER NOT NULL DEFAULT 0,
                        workspace TEXT NOT NULL DEFAULT 'default',
                        created_at TEXT NOT NULL
                    )
                    """
                )
                board_cols = {
                    r["name"]
                    for r in conn.execute(
                        f"PRAGMA table_info({self._boards_table})"
                    ).fetchall()
                }
                if "workspace" not in board_cols:
                    conn.execute(
                        f"ALTER TABLE {self._boards_table} ADD COLUMN workspace TEXT NOT NULL DEFAULT 'default'"
                    )
                conn.execute(
                    f"""
                    INSERT OR IGNORE INTO {self._boards_table} (id, name, description, is_default, workspace, created_at)
                    VALUES ({ph}, {ph}, {ph}, 1, {ph}, {ph})
                    """,
                    (
                        DEFAULT_BOARD_ID,
                        "Executive Overview",
                        "Primary governed KPI dashboard for Nusantara Commerce & BYO models.",
                        DEFAULT_WORKSPACE,
                        _utc_now_iso(),
                    ),
                )
                conn.execute(
                    f"""
                    CREATE TABLE IF NOT EXISTS {self._cards_table} (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        question TEXT NOT NULL,
                        model_name TEXT NOT NULL DEFAULT 'nusantara_commerce',
                        dashboard_id TEXT NOT NULL DEFAULT 'default',
                        workspace TEXT NOT NULL DEFAULT 'default',
                        col_span INTEGER NOT NULL DEFAULT 1,
                        position INTEGER NOT NULL DEFAULT 0,
                        customization_json TEXT NOT NULL DEFAULT '{{}}',
                        created_at TEXT NOT NULL,
                        refreshed_at TEXT NOT NULL,
                        response_json TEXT NOT NULL
                    )
                    """
                )
                cols = {
                    r["name"]
                    for r in conn.execute(
                        f"PRAGMA table_info({self._cards_table})"
                    ).fetchall()
                }
                if "model_name" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._cards_table} ADD COLUMN model_name TEXT NOT NULL DEFAULT 'nusantara_commerce'"
                    )
                if "dashboard_id" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._cards_table} ADD COLUMN dashboard_id TEXT NOT NULL DEFAULT 'default'"
                    )
                if "workspace" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._cards_table} ADD COLUMN workspace TEXT NOT NULL DEFAULT 'default'"
                    )
                if "col_span" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._cards_table} ADD COLUMN col_span INTEGER NOT NULL DEFAULT 1"
                    )
                if "position" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._cards_table} ADD COLUMN position INTEGER NOT NULL DEFAULT 0"
                    )
                if "customization_json" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._cards_table} ADD COLUMN customization_json TEXT NOT NULL DEFAULT '{{}}'"
                    )
                conn.commit()

    def _ensure_workspace_default_board(self, conn: Any, workspace: str) -> str:
        ws = _normalize_workspace(workspace)
        board_id = _default_board_id_for_workspace(ws)
        ph = self._ph
        if self._use_pg:
            conn.execute(
                f"""
                INSERT INTO {self._boards_table} (id, name, description, is_default, workspace, created_at)
                VALUES ({ph}, {ph}, {ph}, TRUE, {ph}, {ph})
                ON CONFLICT (id) DO NOTHING
                """,
                (
                    board_id,
                    "Executive Overview",
                    "Primary governed KPI dashboard for Nusantara Commerce & BYO models.",
                    ws,
                    _utc_now_iso(),
                ),
            )
        else:
            conn.execute(
                f"""
                INSERT OR IGNORE INTO {self._boards_table} (id, name, description, is_default, workspace, created_at)
                VALUES ({ph}, {ph}, {ph}, 1, {ph}, {ph})
                """,
                (
                    board_id,
                    "Executive Overview",
                    "Primary governed KPI dashboard for Nusantara Commerce & BYO models.",
                    ws,
                    _utc_now_iso(),
                ),
            )
        return board_id

    def _resolve_board_id(self, conn: Any, dashboard_id: Optional[str], workspace: str) -> str:
        ws = _normalize_workspace(workspace)
        raw_id = (dashboard_id or DEFAULT_BOARD_ID).strip() or DEFAULT_BOARD_ID
        if raw_id == DEFAULT_BOARD_ID:
            return self._ensure_workspace_default_board(conn, ws)
        return raw_id

    def _row_to_card(self, row: Any) -> DashboardCard:
        keys = set(row.keys())
        customization: Optional[dict[str, Any]] = None
        if "customization_json" in keys and row["customization_json"]:
            try:
                parsed = json.loads(row["customization_json"])
                if isinstance(parsed, dict) and parsed:
                    customization = parsed
            except Exception:
                customization = None
        return DashboardCard(
            id=row["id"],
            title=row["title"],
            question=row["question"],
            model_name=row["model_name"] if "model_name" in keys else "nusantara_commerce",
            dashboard_id=row["dashboard_id"] if "dashboard_id" in keys else DEFAULT_BOARD_ID,
            col_span=int(row["col_span"]) if "col_span" in keys and row["col_span"] else 1,
            position=int(row["position"]) if "position" in keys and row["position"] is not None else 0,
            customization=customization,
            created_at=row["created_at"],
            refreshed_at=row["refreshed_at"],
            response=QueryResponse.model_validate_json(row["response_json"]),
        )

    # ------------------------------------------------------------------
    # Named Dashboards (Boards)
    # ------------------------------------------------------------------
    def list_boards(self, workspace: str = DEFAULT_WORKSPACE) -> list[DashboardBoard]:
        ws = _normalize_workspace(workspace)
        ph = self._ph
        with self._connect() as conn:
            self._ensure_workspace_default_board(conn, ws)
            if not self._use_pg:
                conn.commit()
            rows = conn.execute(
                f"""
                SELECT
                    b.id,
                    b.name,
                    b.description,
                    b.is_default,
                    b.created_at,
                    COUNT(c.id) AS card_count
                FROM {self._boards_table} b
                LEFT JOIN {self._cards_table} c
                    ON c.dashboard_id = b.id AND c.workspace = b.workspace
                WHERE b.workspace = {ph}
                GROUP BY b.id, b.name, b.description, b.is_default, b.created_at
                ORDER BY b.is_default DESC, b.created_at ASC
                """,
                (ws,),
            ).fetchall()
        return [
            DashboardBoard(
                id=row["id"],
                name=row["name"],
                description=row["description"] or "",
                is_default=bool(row["is_default"]),
                card_count=int(row["card_count"] or 0),
                created_at=row["created_at"],
            )
            for row in rows
        ]

    def create_board(
        self,
        name: str,
        description: str = "",
        workspace: str = DEFAULT_WORKSPACE,
    ) -> DashboardBoard:
        ws = _normalize_workspace(workspace)
        board_id = f"board-{uuid.uuid4().hex[:8]}"
        now = _utc_now_iso()
        ph = self._ph
        is_default_val: Any = False if self._use_pg else 0
        with self._connect() as conn:
            conn.execute(
                f"""
                INSERT INTO {self._boards_table} (id, name, description, is_default, workspace, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (board_id, name.strip(), description.strip(), is_default_val, ws, now),
            )
            if not self._use_pg:
                conn.commit()
        return DashboardBoard(
            id=board_id,
            name=name.strip(),
            description=description.strip(),
            is_default=False,
            card_count=0,
            created_at=now,
        )

    def delete_board(self, board_id: str, workspace: str = DEFAULT_WORKSPACE) -> bool:
        ws = _normalize_workspace(workspace)
        default_id = _default_board_id_for_workspace(ws)
        if board_id in {DEFAULT_BOARD_ID, default_id}:
            raise ValueError("Default 'Executive Overview' dashboard cannot be deleted.")
        ph = self._ph
        with self._connect() as conn:
            row = conn.execute(
                f"SELECT is_default FROM {self._boards_table} WHERE id = {ph} AND workspace = {ph}",
                (board_id, ws),
            ).fetchone()
            if row is None:
                return False
            if bool(row["is_default"]):
                raise ValueError("Default 'Executive Overview' dashboard cannot be deleted.")
            target_default = self._ensure_workspace_default_board(conn, ws)
            conn.execute(
                f"UPDATE {self._cards_table} SET dashboard_id = {ph} WHERE dashboard_id = {ph} AND workspace = {ph}",
                (target_default, board_id, ws),
            )
            cur = conn.execute(
                f"DELETE FROM {self._boards_table} WHERE id = {ph} AND workspace = {ph}",
                (board_id, ws),
            )
            if not self._use_pg:
                conn.commit()
            return cur.rowcount > 0

    def get_shared_board(
        self, board_id: str
    ) -> Optional[tuple[DashboardBoard, list[DashboardCard]]]:
        """Public read-only lookup for any board_id across all workspaces (for /share/:boardId)."""
        ph = self._ph
        with self._connect() as conn:
            board_row = conn.execute(
                f"""
                SELECT id, name, description, is_default, created_at
                FROM {self._boards_table}
                WHERE id = {ph}
                """,
                (board_id,),
            ).fetchone()
            if board_row is None:
                return None
            card_rows = conn.execute(
                f"""
                SELECT id, title, question, model_name, dashboard_id, col_span, position,
                       customization_json, created_at, refreshed_at, response_json
                FROM {self._cards_table}
                WHERE dashboard_id = {ph}
                ORDER BY position ASC, created_at DESC
                """,
                (board_id,),
            ).fetchall()
        cards = [self._row_to_card(r) for r in card_rows]
        board = DashboardBoard(
            id=board_row["id"],
            name=board_row["name"],
            description=board_row["description"] or "",
            is_default=bool(board_row["is_default"]),
            card_count=len(cards),
            created_at=board_row["created_at"],
        )
        return board, cards

    # ------------------------------------------------------------------
    # Pinned Cards
    # ------------------------------------------------------------------
    def list_cards(
        self,
        dashboard_id: Optional[str] = None,
        workspace: str = DEFAULT_WORKSPACE,
    ) -> list[DashboardCard]:
        ws = _normalize_workspace(workspace)
        ph = self._ph
        with self._connect() as conn:
            if dashboard_id:
                resolved_board = self._resolve_board_id(conn, dashboard_id, ws)
                rows = conn.execute(
                    f"""
                    SELECT id, title, question, model_name, dashboard_id, col_span, position,
                           customization_json, created_at, refreshed_at, response_json
                    FROM {self._cards_table}
                    WHERE dashboard_id = {ph} AND workspace = {ph}
                    ORDER BY position ASC, created_at DESC
                    """,
                    (resolved_board, ws),
                ).fetchall()
            else:
                rows = conn.execute(
                    f"""
                    SELECT id, title, question, model_name, dashboard_id, col_span, position,
                           customization_json, created_at, refreshed_at, response_json
                    FROM {self._cards_table}
                    WHERE workspace = {ph}
                    ORDER BY position ASC, created_at DESC
                    """,
                    (ws,),
                ).fetchall()
        return [self._row_to_card(row) for row in rows]

    def get_card(
        self, card_id: str, workspace: Optional[str] = None
    ) -> Optional[DashboardCard]:
        ph = self._ph
        with self._connect() as conn:
            if workspace is not None:
                ws = _normalize_workspace(workspace)
                row = conn.execute(
                    f"""
                    SELECT id, title, question, model_name, dashboard_id, col_span, position,
                           customization_json, created_at, refreshed_at, response_json
                    FROM {self._cards_table}
                    WHERE id = {ph} AND workspace = {ph}
                    """,
                    (card_id, ws),
                ).fetchone()
            else:
                row = conn.execute(
                    f"""
                    SELECT id, title, question, model_name, dashboard_id, col_span, position,
                           customization_json, created_at, refreshed_at, response_json
                    FROM {self._cards_table}
                    WHERE id = {ph}
                    """,
                    (card_id,),
                ).fetchone()
        if row is None:
            return None
        return self._row_to_card(row)

    def create_card(
        self,
        title: str,
        question: str,
        response: QueryResponse,
        model_name: str = "nusantara_commerce",
        dashboard_id: str = DEFAULT_BOARD_ID,
        col_span: int = 1,
        workspace: str = DEFAULT_WORKSPACE,
        customization: Optional[dict[str, Any]] = None,
    ) -> DashboardCard:
        ws = _normalize_workspace(workspace)
        card_id = f"card-{uuid.uuid4().hex[:12]}"
        now = _utc_now_iso()
        response_json = response.model_dump_json()
        cust_json = json.dumps(customization or {})
        span = 2 if col_span == 2 else 1
        ph = self._ph
        with self._connect() as conn:
            resolved_board = self._resolve_board_id(conn, dashboard_id, ws)
            max_pos_row = conn.execute(
                f"SELECT COALESCE(MAX(position), -1) AS max_pos FROM {self._cards_table} WHERE dashboard_id = {ph} AND workspace = {ph}",
                (resolved_board, ws),
            ).fetchone()
            next_pos = int(max_pos_row["max_pos"]) + 1 if max_pos_row else 0
            conn.execute(
                f"""
                INSERT INTO {self._cards_table} (
                    id, title, question, model_name, dashboard_id, workspace, col_span, position,
                    customization_json, created_at, refreshed_at, response_json
                ) VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (
                    card_id,
                    title.strip(),
                    question.strip(),
                    model_name,
                    resolved_board,
                    ws,
                    span,
                    next_pos,
                    cust_json,
                    now,
                    now,
                    response_json,
                ),
            )
            if not self._use_pg:
                conn.commit()
        return DashboardCard(
            id=card_id,
            title=title.strip(),
            question=question.strip(),
            model_name=model_name,
            dashboard_id=resolved_board,
            col_span=span,
            position=next_pos,
            customization=customization if customization else None,
            created_at=now,
            refreshed_at=now,
            response=response,
        )

    def update_card(
        self,
        card_id: str,
        response: QueryResponse,
        workspace: Optional[str] = None,
    ) -> Optional[DashboardCard]:
        existing = self.get_card(card_id, workspace=workspace)
        if existing is None:
            return None
        now = _utc_now_iso()
        response_json = response.model_dump_json()
        ph = self._ph
        with self._connect() as conn:
            conn.execute(
                f"""
                UPDATE {self._cards_table}
                SET refreshed_at = {ph}, response_json = {ph}
                WHERE id = {ph}
                """,
                (now, response_json, card_id),
            )
            if not self._use_pg:
                conn.commit()
        return DashboardCard(
            id=existing.id,
            title=existing.title,
            question=existing.question,
            model_name=existing.model_name,
            dashboard_id=existing.dashboard_id,
            col_span=existing.col_span,
            position=existing.position,
            customization=existing.customization,
            created_at=existing.created_at,
            refreshed_at=now,
            response=response,
        )

    def update_card_layout(
        self,
        card_id: str,
        col_span: Optional[int] = None,
        position: Optional[int] = None,
        dashboard_id: Optional[str] = None,
        customization: Optional[dict[str, Any]] = None,
        customization_provided: bool = False,
        workspace: Optional[str] = None,
    ) -> Optional[DashboardCard]:
        existing = self.get_card(card_id, workspace=workspace)
        if existing is None:
            return None
        new_span = col_span if col_span in {1, 2} else existing.col_span
        new_pos = position if position is not None and position >= 0 else existing.position
        if customization_provided:
            new_cust_json = json.dumps(customization or {})
        else:
            new_cust_json = json.dumps(existing.customization or {})

        ph = self._ph
        with self._connect() as conn:
            new_board = (
                self._resolve_board_id(conn, dashboard_id, workspace or DEFAULT_WORKSPACE)
                if dashboard_id
                else existing.dashboard_id
            )
            conn.execute(
                f"""
                UPDATE {self._cards_table}
                SET col_span = {ph}, position = {ph}, dashboard_id = {ph}, customization_json = {ph}
                WHERE id = {ph}
                """,
                (new_span, new_pos, new_board, new_cust_json, card_id),
            )
            if not self._use_pg:
                conn.commit()
        return self.get_card(card_id, workspace=workspace)

    def delete_card(
        self, card_id: str, workspace: Optional[str] = None
    ) -> bool:
        ph = self._ph
        with self._connect() as conn:
            if workspace is not None:
                ws = _normalize_workspace(workspace)
                cursor = conn.execute(
                    f"DELETE FROM {self._cards_table} WHERE id = {ph} AND workspace = {ph}",
                    (card_id, ws),
                )
            else:
                cursor = conn.execute(
                    f"DELETE FROM {self._cards_table} WHERE id = {ph}", (card_id,)
                )
            if not self._use_pg:
                conn.commit()
            return cursor.rowcount > 0
