"""SQLite persistence layer for named Live Dashboards and pinned cards."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from semantic_engine.app.schemas import DashboardBoard, DashboardCard, QueryResponse

DEFAULT_BOARD_ID = "default"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class DashboardStore:
    """Manages named dashboards and pinned cards in a lightweight local SQLite database."""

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
                CREATE TABLE IF NOT EXISTS dashboard_boards (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    is_default INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO dashboard_boards (id, name, description, is_default, created_at)
                VALUES (?, ?, ?, 1, ?)
                """,
                (
                    DEFAULT_BOARD_ID,
                    "Executive Overview",
                    "Primary governed KPI dashboard for Nusantara Commerce & BYO models.",
                    _utc_now_iso(),
                ),
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS dashboard_cards (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    question TEXT NOT NULL,
                    model_name TEXT NOT NULL DEFAULT 'nusantara_commerce',
                    dashboard_id TEXT NOT NULL DEFAULT 'default',
                    col_span INTEGER NOT NULL DEFAULT 1,
                    position INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    refreshed_at TEXT NOT NULL,
                    response_json TEXT NOT NULL
                )
                """
            )
            cols = {
                r["name"]
                for r in conn.execute("PRAGMA table_info(dashboard_cards)").fetchall()
            }
            if "model_name" not in cols:
                conn.execute(
                    "ALTER TABLE dashboard_cards ADD COLUMN model_name TEXT NOT NULL DEFAULT 'nusantara_commerce'"
                )
            if "dashboard_id" not in cols:
                conn.execute(
                    "ALTER TABLE dashboard_cards ADD COLUMN dashboard_id TEXT NOT NULL DEFAULT 'default'"
                )
            if "col_span" not in cols:
                conn.execute(
                    "ALTER TABLE dashboard_cards ADD COLUMN col_span INTEGER NOT NULL DEFAULT 1"
                )
            if "position" not in cols:
                conn.execute(
                    "ALTER TABLE dashboard_cards ADD COLUMN position INTEGER NOT NULL DEFAULT 0"
                )
            conn.commit()

    def _row_to_card(self, row: sqlite3.Row) -> DashboardCard:
        keys = set(row.keys())
        return DashboardCard(
            id=row["id"],
            title=row["title"],
            question=row["question"],
            model_name=row["model_name"] if "model_name" in keys else "nusantara_commerce",
            dashboard_id=row["dashboard_id"] if "dashboard_id" in keys else DEFAULT_BOARD_ID,
            col_span=int(row["col_span"]) if "col_span" in keys and row["col_span"] else 1,
            position=int(row["position"]) if "position" in keys and row["position"] is not None else 0,
            created_at=row["created_at"],
            refreshed_at=row["refreshed_at"],
            response=QueryResponse.model_validate_json(row["response_json"]),
        )

    # ------------------------------------------------------------------
    # Named Dashboards (Boards)
    # ------------------------------------------------------------------
    def list_boards(self) -> list[DashboardBoard]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT
                    b.id,
                    b.name,
                    b.description,
                    b.is_default,
                    b.created_at,
                    COUNT(c.id) AS card_count
                FROM dashboard_boards b
                LEFT JOIN dashboard_cards c ON c.dashboard_id = b.id
                GROUP BY b.id, b.name, b.description, b.is_default, b.created_at
                ORDER BY b.is_default DESC, b.created_at ASC
                """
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

    def create_board(self, name: str, description: str = "") -> DashboardBoard:
        board_id = f"board-{uuid.uuid4().hex[:8]}"
        now = _utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO dashboard_boards (id, name, description, is_default, created_at)
                VALUES (?, ?, ?, 0, ?)
                """,
                (board_id, name.strip(), description.strip(), now),
            )
            conn.commit()
        return DashboardBoard(
            id=board_id,
            name=name.strip(),
            description=description.strip(),
            is_default=False,
            card_count=0,
            created_at=now,
        )

    def delete_board(self, board_id: str) -> bool:
        if board_id == DEFAULT_BOARD_ID:
            raise ValueError("Default 'Executive Overview' dashboard cannot be deleted.")
        with self._connect() as conn:
            conn.execute(
                "UPDATE dashboard_cards SET dashboard_id = ? WHERE dashboard_id = ?",
                (DEFAULT_BOARD_ID, board_id),
            )
            cur = conn.execute("DELETE FROM dashboard_boards WHERE id = ?", (board_id,))
            conn.commit()
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Pinned Cards
    # ------------------------------------------------------------------
    def list_cards(self, dashboard_id: Optional[str] = None) -> list[DashboardCard]:
        with self._connect() as conn:
            if dashboard_id:
                rows = conn.execute(
                    """
                    SELECT id, title, question, model_name, dashboard_id, col_span, position,
                           created_at, refreshed_at, response_json
                    FROM dashboard_cards
                    WHERE dashboard_id = ?
                    ORDER BY position ASC, created_at DESC
                    """,
                    (dashboard_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT id, title, question, model_name, dashboard_id, col_span, position,
                           created_at, refreshed_at, response_json
                    FROM dashboard_cards
                    ORDER BY position ASC, created_at DESC
                    """
                ).fetchall()
        return [self._row_to_card(row) for row in rows]

    def get_card(self, card_id: str) -> Optional[DashboardCard]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT id, title, question, model_name, dashboard_id, col_span, position,
                       created_at, refreshed_at, response_json
                FROM dashboard_cards
                WHERE id = ?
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
    ) -> DashboardCard:
        card_id = f"card-{uuid.uuid4().hex[:12]}"
        now = _utc_now_iso()
        response_json = response.model_dump_json()
        span = 2 if col_span == 2 else 1
        with self._connect() as conn:
            max_pos_row = conn.execute(
                "SELECT COALESCE(MAX(position), -1) FROM dashboard_cards WHERE dashboard_id = ?",
                (dashboard_id,),
            ).fetchone()
            next_pos = int(max_pos_row[0]) + 1 if max_pos_row else 0
            conn.execute(
                """
                INSERT INTO dashboard_cards (
                    id, title, question, model_name, dashboard_id, col_span, position,
                    created_at, refreshed_at, response_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    card_id,
                    title.strip(),
                    question.strip(),
                    model_name,
                    dashboard_id,
                    span,
                    next_pos,
                    now,
                    now,
                    response_json,
                ),
            )
            conn.commit()
        return DashboardCard(
            id=card_id,
            title=title.strip(),
            question=question.strip(),
            model_name=model_name,
            dashboard_id=dashboard_id,
            col_span=span,
            position=next_pos,
            created_at=now,
            refreshed_at=now,
            response=response,
        )

    def update_card(
        self, card_id: str, response: QueryResponse
    ) -> Optional[DashboardCard]:
        existing = self.get_card(card_id)
        if existing is None:
            return None
        now = _utc_now_iso()
        response_json = response.model_dump_json()
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE dashboard_cards
                SET refreshed_at = ?, response_json = ?
                WHERE id = ?
                """,
                (now, response_json, card_id),
            )
            conn.commit()
        return DashboardCard(
            id=existing.id,
            title=existing.title,
            question=existing.question,
            model_name=existing.model_name,
            dashboard_id=existing.dashboard_id,
            col_span=existing.col_span,
            position=existing.position,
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
    ) -> Optional[DashboardCard]:
        existing = self.get_card(card_id)
        if existing is None:
            return None
        new_span = col_span if col_span in {1, 2} else existing.col_span
        new_pos = position if position is not None and position >= 0 else existing.position
        new_board = dashboard_id or existing.dashboard_id
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE dashboard_cards
                SET col_span = ?, position = ?, dashboard_id = ?
                WHERE id = ?
                """,
                (new_span, new_pos, new_board, card_id),
            )
            conn.commit()
        return self.get_card(card_id)

    def delete_card(self, card_id: str) -> bool:
        with self._connect() as conn:
            cursor = conn.execute(
                "DELETE FROM dashboard_cards WHERE id = ?", (card_id,)
            )
            conn.commit()
            return cursor.rowcount > 0
