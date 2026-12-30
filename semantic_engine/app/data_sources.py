"""Milestone 1 — Data Source Registry (Built-in DuckDB, CSV/Parquet Uploads, Live PostgreSQL)."""

from __future__ import annotations

import csv
import io
import json
import re
import sqlite3
import tempfile
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Optional

import duckdb
import openpyxl
import psycopg
import yaml

from semantic_engine.app.config import Settings
from semantic_engine.app.executor import _serialize_cell
from semantic_engine.app.schemas import (
    DataSourceItem,
    DataSourcePreviewResponse,
    DataSourceTableColumn,
    DataSourceTableInfo,
    PostgresCreateRequest,
    PostgresTestRequest,
    PostgresTestResponse,
)

BUILTIN_SOURCE_ID = "nusantara_dwh"
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB
_IDENT_RE = re.compile(r"[^a-z0-9_]+")
_NUMERIC_TYPES = {
    "BIGINT",
    "HUGEINT",
    "INTEGER",
    "INT",
    "INT4",
    "INT8",
    "SMALLINT",
    "TINYINT",
    "DOUBLE",
    "FLOAT",
    "REAL",
    "DECIMAL",
    "NUMERIC",
    "UBIGINT",
    "UINTEGER",
}
_DATE_TYPES = {"DATE", "TIMESTAMP", "TIMESTAMP WITH TIME ZONE", "TIMESTAMPTZ", "DATETIME"}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sanitize_identifier(raw: str, fallback: str = "uploaded_table") -> str:
    cleaned = _IDENT_RE.sub("_", (raw or "").strip().lower()).strip("_")
    if not cleaned or cleaned[0].isdigit():
        cleaned = f"t_{cleaned}" if cleaned else fallback
    return cleaned[:48]


def _humanize_label(raw: str) -> str:
    return " ".join(part.capitalize() for part in raw.replace("-", "_").split("_") if part)


def _base_type_name(raw_type: str) -> str:
    return raw_type.split("(")[0].strip().upper()


@dataclass
class ResolvedSourceConnection:
    source_id: str
    source_type: str
    schema_name: str
    duckdb_path: Optional[Path] = None
    pg_dsn: Optional[str] = None


def build_pg_dsn(
    host: str,
    port: int,
    database: str,
    username: str,
    password: str,
    sslmode: str = "prefer",
) -> str:
    return (
        f"host={host} port={port} dbname={database} "
        f"user={username} password={password} sslmode={sslmode}"
    )


def _profile_duckdb_tables(db_path: Path, schema_name: str = "gold") -> list[DataSourceTableInfo]:
    if not db_path.exists():
        return []
    conn = duckdb.connect(str(db_path), read_only=True)
    try:
        rows = conn.execute(
            """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = ?
            ORDER BY table_name
            """,
            [schema_name],
        ).fetchall()
        tables: list[DataSourceTableInfo] = []
        for (tbl_name,) in rows:
            col_rows = conn.execute(f'DESCRIBE "{schema_name}"."{tbl_name}"').fetchall()
            cols = [
                DataSourceTableColumn(name=str(c[0]), type=str(c[1]))
                for c in col_rows
            ]
            cnt_row = conn.execute(
                f'SELECT COUNT(*) FROM "{schema_name}"."{tbl_name}"'
            ).fetchone()
            row_count = int(cnt_row[0]) if cnt_row else 0
            tables.append(
                DataSourceTableInfo(
                    name=str(tbl_name),
                    schema_name=schema_name,
                    row_count=row_count,
                    columns=cols,
                )
            )
        return tables
    finally:
        conn.close()


def _profile_postgres_tables(dsn: str, schema_name: str) -> list[DataSourceTableInfo]:
    with psycopg.connect(
        dsn,
        connect_timeout=5,
        options="-c default_transaction_read_only=on",
    ) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT table_name, column_name, data_type
                FROM information_schema.columns
                WHERE table_schema = %s
                ORDER BY table_name, ordinal_position
                """,
                (schema_name,),
            )
            grouped: dict[str, list[DataSourceTableColumn]] = {}
            for tbl, col, dtype in cur.fetchall():
                grouped.setdefault(str(tbl), []).append(
                    DataSourceTableColumn(name=str(col), type=str(dtype))
                )

            tables: list[DataSourceTableInfo] = []
            for tbl_name, cols in grouped.items():
                cur.execute(
                    f'SELECT COALESCE(reltuples::bigint, 0) FROM pg_class c '
                    f'JOIN pg_namespace n ON n.oid = c.relnamespace '
                    f'WHERE n.nspname = %s AND c.relname = %s',
                    (schema_name, tbl_name),
                )
                est = cur.fetchone()
                row_count = max(0, int(est[0])) if est and est[0] is not None else 0
                tables.append(
                    DataSourceTableInfo(
                        name=tbl_name,
                        schema_name=schema_name,
                        row_count=row_count,
                        columns=cols,
                    )
                )
            return tables


def generate_semantic_yaml_for_table(
    source_id: str,
    source_name: str,
    table_info: DataSourceTableInfo,
    duckdb_path: Optional[Path] = None,
) -> tuple[str, str]:
    """Auto-generate a clean Metrics-as-Code YAML for an uploaded or introspected table."""
    schema_tbl = f"{table_info.schema_name}.{table_info.name}"
    model_slug = sanitize_identifier(f"{table_info.name}_model")
    alias = "t0"

    numeric_cols: list[DataSourceTableColumn] = []
    date_cols: list[DataSourceTableColumn] = []
    cat_cols: list[DataSourceTableColumn] = []

    for col in table_info.columns:
        base_t = _base_type_name(col.type)
        lower_name = col.name.lower()
        if any(tok in base_t for tok in _DATE_TYPES):
            date_cols.append(col)
        elif any(tok in base_t for tok in _NUMERIC_TYPES) and not lower_name.endswith("_id") and lower_name != "id":
            numeric_cols.append(col)
        elif not lower_name.endswith("_id") and lower_name != "id":
            cat_cols.append(col)

    dimensions: list[dict] = []
    allowed_dim_keys: list[str] = []
    reference_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    for dcol in date_cols[:2]:
        dim_key = sanitize_identifier(dcol.name)
        allowed_dim_keys.append(dim_key)
        dimensions.append(
            {
                "key": dim_key,
                "label": _humanize_label(dcol.name),
                "table": schema_tbl,
                "alias": alias,
                "column": dcol.name,
                "type": "time",
                "supported_grains": ["day", "week", "month", "quarter"],
                "grain_columns": {
                    "day": f"CAST({alias}.{dcol.name} AS DATE)",
                    "week": f"DATE_TRUNC('week', CAST({alias}.{dcol.name} AS DATE))::DATE",
                    "month": f"DATE_TRUNC('month', CAST({alias}.{dcol.name} AS DATE))::DATE",
                    "quarter": f"STRFTIME(CAST({alias}.{dcol.name} AS DATE), '%Y') || '-Q' || CAST(EXTRACT(QUARTER FROM CAST({alias}.{dcol.name} AS DATE)) AS VARCHAR)",
                },
                "description": f"Time dimension derived from {dcol.name}.",
                "synonyms": [dcol.name.replace("_", " "), "date", "tanggal", "trend", "tren", "monthly", "bulanan"],
                "known_values": [],
            }
        )

    if duckdb_path and duckdb_path.exists() and date_cols:
        try:
            conn = duckdb.connect(str(duckdb_path), read_only=True)
            max_row = conn.execute(
                f'SELECT MAX(CAST("{date_cols[0].name}" AS DATE)) FROM "{table_info.schema_name}"."{table_info.name}"'
            ).fetchone()
            conn.close()
            if max_row and max_row[0] is not None:
                reference_date = str(max_row[0])[:10]
        except Exception:
            pass

    for ccol in cat_cols[:6]:
        dim_key = sanitize_identifier(ccol.name)
        if dim_key in allowed_dim_keys:
            continue
        allowed_dim_keys.append(dim_key)
        known_vals: list[str] = []
        if duckdb_path and duckdb_path.exists():
            try:
                conn = duckdb.connect(str(duckdb_path), read_only=True)
                vals = conn.execute(
                    f'SELECT DISTINCT CAST("{ccol.name}" AS VARCHAR) FROM "{table_info.schema_name}"."{table_info.name}" WHERE "{ccol.name}" IS NOT NULL LIMIT 25'
                ).fetchall()
                conn.close()
                known_vals = [str(v[0]) for v in vals if v[0] is not None]
            except Exception:
                known_vals = []

        dimensions.append(
            {
                "key": dim_key,
                "label": _humanize_label(ccol.name),
                "table": schema_tbl,
                "alias": alias,
                "column": ccol.name,
                "type": "categorical",
                "supported_grains": [],
                "description": f"Categorical breakdown by {ccol.name}.",
                "synonyms": [ccol.name.replace("_", " "), _humanize_label(ccol.name).lower()],
                "known_values": known_vals,
            }
        )

    metrics: list[dict] = []
    for ncol in numeric_cols[:5]:
        lower_n = ncol.name.lower()
        is_avg = any(tok in lower_n for tok in ("price", "rate", "score", "margin", "pct", "ratio", "avg"))
        agg_fn = "AVG" if is_avg else "SUM"
        metric_key = sanitize_identifier(f"{'avg_' if is_avg else 'total_'}{ncol.name}")
        fmt = "percentage" if any(tok in lower_n for tok in ("pct", "rate", "ratio", "margin")) else (
            "decimal" if is_avg else "integer"
        )
        if any(tok in lower_n for tok in ("revenue", "amount", "sales", "cost", "profit", "gmv", "idr")):
            fmt = "currency_idr"
        elif any(tok in lower_n for tok in ("usd", "dollar")):
            fmt = "currency_usd"

        metrics.append(
            {
                "key": metric_key,
                "label": f"{'Avg ' if is_avg else 'Total '}{_humanize_label(ncol.name)}",
                "description": f"{agg_fn} of {ncol.name} from {schema_tbl}.",
                "formula_display": f"{agg_fn}({ncol.name})",
                "sql_expression": f"{agg_fn}({alias}.{ncol.name})",
                "format": fmt,
                "grain": "row",
                "base_table": schema_tbl,
                "mandatory_filters": [],
                "allowed_dimensions": allowed_dim_keys,
                "caveats": [f"Auto-generated from {source_name} ({schema_tbl}). Review formula in Semantic Studio."],
                "synonyms": [ncol.name.replace("_", " "), _humanize_label(ncol.name).lower(), metric_key.replace("_", " ")],
                "owner": "Self-Service BYO Data",
            }
        )

    metrics.append(
        {
            "key": "total_records",
            "label": "Total Records",
            "description": f"Total row count in {schema_tbl}.",
            "formula_display": "COUNT(*)",
            "sql_expression": "COUNT(*)",
            "format": "integer",
            "grain": "row",
            "base_table": schema_tbl,
            "mandatory_filters": [],
            "allowed_dimensions": allowed_dim_keys,
            "caveats": [],
            "synonyms": ["total records", "row count", "jumlah baris", "jumlah data", "count", "total", "distribusi", "sebaran", "penjualan"],
            "owner": "Self-Service BYO Data",
        }
    )

    model_dict = {
        "model_name": model_slug,
        "display_name": f"{source_name} ({_humanize_label(table_info.name)})",
        "version": "1.0.0",
        "currency": "IDR",
        "description": f"Auto-generated Semantic Model for {schema_tbl} on {source_name}.",
        "reference_date": reference_date,
        "source_id": source_id,
        "tables": {
            schema_tbl: {
                "alias": alias,
                "role": "fact",
                "grain": "row",
                "primary_key": table_info.columns[0].name if table_info.columns else "id",
                "description": f"Uploaded/connected table {schema_tbl}.",
            }
        },
        "joins": [],
        "metrics": metrics,
        "dimensions": dimensions,
    }
    return model_slug, yaml.safe_dump(model_dict, sort_keys=False, allow_unicode=True)


class DataSourceStore:
    """SQLite-backed registry for DuckDB uploads and live PostgreSQL connectors."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.db_path = settings.sources_db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        settings.sources_dir.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS data_sources (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    schema_name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    duckdb_path TEXT,
                    pg_host TEXT,
                    pg_port INTEGER,
                    pg_database TEXT,
                    pg_username TEXT,
                    pg_password TEXT,
                    pg_sslmode TEXT DEFAULT 'prefer',
                    tables_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def _builtin_source(self) -> DataSourceItem:
        tables = _profile_duckdb_tables(self.settings.dwh_path, "gold")
        return DataSourceItem(
            id=BUILTIN_SOURCE_ID,
            name="Nusantara Commerce DWH",
            source_type="duckdb",
            schema_name="gold",
            description="Built-in Medallion Star Schema DuckDB warehouse (50,034 orders).",
            is_default=True,
            status="connected" if self.settings.dwh_path.exists() else "error",
            tables=tables,
            created_at="2026-11-24T00:00:00Z",
        )

    def list_sources(self) -> list[DataSourceItem]:
        items = [self._builtin_source()]
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM data_sources ORDER BY created_at DESC"
            ).fetchall()
        for row in rows:
            raw_tables = json.loads(row["tables_json"] or "[]")
            tables = [DataSourceTableInfo.model_validate(t) for t in raw_tables]
            items.append(
                DataSourceItem(
                    id=row["id"],
                    name=row["name"],
                    source_type=row["source_type"],
                    schema_name=row["schema_name"],
                    description=row["description"] or "",
                    is_default=False,
                    status="connected",
                    tables=tables,
                    created_at=row["created_at"],
                    host=row["pg_host"],
                    port=row["pg_port"],
                    database=row["pg_database"],
                    username=row["pg_username"],
                )
            )
        return items

    def resolve_connection(self, source_id: str) -> ResolvedSourceConnection:
        if not source_id or source_id == BUILTIN_SOURCE_ID:
            return ResolvedSourceConnection(
                source_id=BUILTIN_SOURCE_ID,
                source_type="duckdb",
                schema_name="gold",
                duckdb_path=self.settings.dwh_path,
            )
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM data_sources WHERE id = ?", (source_id,)
            ).fetchone()
        if row is None:
            raise FileNotFoundError(f"Data source '{source_id}' not found.")
        if row["source_type"] == "postgres":
            dsn = build_pg_dsn(
                host=row["pg_host"],
                port=int(row["pg_port"] or 5432),
                database=row["pg_database"],
                username=row["pg_username"],
                password=row["pg_password"] or "",
                sslmode=row["pg_sslmode"] or "prefer",
            )
            return ResolvedSourceConnection(
                source_id=row["id"],
                source_type="postgres",
                schema_name=row["schema_name"],
                pg_dsn=dsn,
            )
        return ResolvedSourceConnection(
            source_id=row["id"],
            source_type="duckdb_upload",
            schema_name=row["schema_name"],
            duckdb_path=Path(row["duckdb_path"]),
        )

    def _convert_xlsx_to_csv(self, file_bytes: bytes, dest_csv: Path) -> None:
        """Read the first worksheet of an .xlsx workbook and write a clean UTF-8 CSV."""
        try:
            wb = openpyxl.load_workbook(
                io.BytesIO(file_bytes), read_only=True, data_only=True
            )
        except Exception as exc:
            raise ValueError(f"Invalid Excel (.xlsx) workbook: {exc}") from exc

        try:
            ws = wb.active or (wb.worksheets[0] if wb.worksheets else None)
            if ws is None:
                raise ValueError("Uploaded Excel workbook contains no worksheets.")

            header: Optional[list[str]] = None
            data_rows = 0

            def _cell_to_str(val: Any) -> str:
                if val is None:
                    return ""
                if isinstance(val, datetime):
                    if val.hour == 0 and val.minute == 0 and val.second == 0:
                        return val.date().isoformat()
                    return val.isoformat()
                if isinstance(val, date):
                    return val.isoformat()
                return str(val)

            with dest_csv.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.writer(fh)
                for raw_row in ws.iter_rows(values_only=True):
                    if raw_row is None or all(
                        c is None or str(c).strip() == "" for c in raw_row
                    ):
                        continue
                    if header is None:
                        seen: dict[str, int] = {}
                        cleaned_header: list[str] = []
                        for idx, cell in enumerate(raw_row):
                            base = str(cell).strip() if cell is not None and str(cell).strip() else f"col_{idx + 1}"
                            count = seen.get(base.lower(), 0)
                            seen[base.lower()] = count + 1
                            cleaned_header.append(f"{base}_{count + 1}" if count > 0 else base)
                        header = cleaned_header
                        writer.writerow(header)
                    else:
                        padded = list(raw_row[: len(header)])
                        if len(padded) < len(header):
                            padded.extend([None] * (len(header) - len(padded)))
                        writer.writerow([_cell_to_str(c) for c in padded])
                        data_rows += 1

            if header is None or data_rows == 0:
                raise ValueError("Uploaded Excel workbook contains no data rows.")
        finally:
            wb.close()

    def upload_tabular_file(
        self,
        file_bytes: bytes,
        filename: str,
        source_name: Optional[str] = None,
        table_name: Optional[str] = None,
    ) -> tuple[DataSourceItem, Path]:
        ext = Path(filename).suffix.lower()
        if ext not in {".csv", ".parquet", ".xlsx"}:
            raise ValueError("Only .csv, .parquet, and .xlsx files are supported.")
        if not file_bytes:
            raise ValueError("Uploaded file is empty.")
        if len(file_bytes) > MAX_UPLOAD_BYTES:
            raise ValueError("File exceeds 50 MB MVP upload limit.")

        stem = Path(filename).stem
        clean_table = sanitize_identifier(table_name or stem, fallback="uploaded_table")
        clean_name = (source_name or _humanize_label(stem) or "Uploaded Dataset").strip()
        source_id = f"src_{uuid.uuid4().hex[:10]}"
        db_file = self.settings.sources_dir / f"{source_id}.duckdb"

        if ext == ".xlsx":
            with tempfile.NamedTemporaryFile(suffix=".csv", delete=False) as tmp:
                tmp_path = Path(tmp.name)
            try:
                self._convert_xlsx_to_csv(file_bytes, tmp_path)
            except Exception:
                tmp_path.unlink(missing_ok=True)
                raise
            ingest_ext = ".csv"
        else:
            with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
                tmp.write(file_bytes)
                tmp_path = Path(tmp.name)
            ingest_ext = ext

        try:
            conn = duckdb.connect(str(db_file))
            try:
                conn.execute("CREATE SCHEMA IF NOT EXISTS gold;")
                reader_sql = (
                    "read_csv_auto(?, header=true)"
                    if ingest_ext == ".csv"
                    else "read_parquet(?)"
                )
                conn.execute(
                    f'CREATE OR REPLACE TABLE gold."{clean_table}" AS SELECT * FROM {reader_sql}',
                    [str(tmp_path)],
                )
            finally:
                conn.close()
        finally:
            tmp_path.unlink(missing_ok=True)

        tables = _profile_duckdb_tables(db_file, "gold")
        now = _utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO data_sources (
                    id, name, source_type, schema_name, description,
                    duckdb_path, tables_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    source_id,
                    clean_name,
                    "duckdb_upload",
                    "gold",
                    f"Uploaded {ext.upper().lstrip('.')} dataset ({filename}).",
                    str(db_file),
                    json.dumps([t.model_dump() for t in tables]),
                    now,
                ),
            )
            conn.commit()

        item = DataSourceItem(
            id=source_id,
            name=clean_name,
            source_type="duckdb_upload",
            schema_name="gold",
            description=f"Uploaded {ext.upper().lstrip('.')} dataset ({filename}).",
            is_default=False,
            status="connected",
            tables=tables,
            created_at=now,
        )
        return item, db_file

    def test_postgres(self, req: PostgresTestRequest) -> PostgresTestResponse:
        dsn = build_pg_dsn(
            host=req.host,
            port=req.port,
            database=req.database,
            username=req.username,
            password=req.password,
            sslmode=req.sslmode,
        )
        try:
            tables = _profile_postgres_tables(dsn, req.schema_name)
            return PostgresTestResponse(
                ok=True,
                message=(
                    f"Connected to PostgreSQL '{req.database}' ({req.schema_name}). "
                    f"Discovered {len(tables)} table(s)."
                ),
                tables=tables,
            )
        except Exception as exc:
            return PostgresTestResponse(
                ok=False,
                message=f"PostgreSQL connection failed: {exc}",
                tables=[],
            )

    def create_postgres_source(self, req: PostgresCreateRequest) -> DataSourceItem:
        test_res = self.test_postgres(req)
        if not test_res.ok:
            raise ConnectionError(test_res.message)

        source_id = f"pg_{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO data_sources (
                    id, name, source_type, schema_name, description,
                    pg_host, pg_port, pg_database, pg_username, pg_password, pg_sslmode,
                    tables_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    source_id,
                    req.name.strip(),
                    "postgres",
                    req.schema_name.strip(),
                    req.description.strip() or f"Live PostgreSQL ({req.host}:{req.port}/{req.database})",
                    req.host.strip(),
                    req.port,
                    req.database.strip(),
                    req.username.strip(),
                    req.password,
                    req.sslmode,
                    json.dumps([t.model_dump() for t in test_res.tables]),
                    now,
                ),
            )
            conn.commit()

        return DataSourceItem(
            id=source_id,
            name=req.name.strip(),
            source_type="postgres",
            schema_name=req.schema_name.strip(),
            description=req.description.strip() or f"Live PostgreSQL ({req.host}:{req.port}/{req.database})",
            is_default=False,
            status="connected",
            tables=test_res.tables,
            created_at=now,
            host=req.host.strip(),
            port=req.port,
            database=req.database.strip(),
            username=req.username.strip(),
        )

    def delete_source(self, source_id: str) -> bool:
        if source_id == BUILTIN_SOURCE_ID:
            raise ValueError("Built-in Nusantara Commerce DWH cannot be deleted.")
        with self._connect() as conn:
            row = conn.execute(
                "SELECT duckdb_path FROM data_sources WHERE id = ?", (source_id,)
            ).fetchone()
            if row is None:
                return False
            conn.execute("DELETE FROM data_sources WHERE id = ?", (source_id,))
            conn.commit()
        if row["duckdb_path"]:
            Path(row["duckdb_path"]).unlink(missing_ok=True)
        return True

    def preview_source(
        self,
        source_id: str,
        limit: int = 15,
        table_name: Optional[str] = None,
    ) -> DataSourcePreviewResponse:
        """Return table schema and up to `limit` sample rows for a registered source."""
        clamped_limit = max(1, min(int(limit), 100))
        resolved = self.resolve_connection(source_id)

        if resolved.source_type in {"duckdb", "duckdb_upload"}:
            db_path = resolved.duckdb_path
            if db_path is None or not db_path.exists():
                raise FileNotFoundError(f"DuckDB file for source '{source_id}' not found.")
            tables = _profile_duckdb_tables(db_path, resolved.schema_name)
            if not tables:
                raise FileNotFoundError(
                    f"No tables found in schema '{resolved.schema_name}' for source '{source_id}'."
                )

            selected = self._select_preview_table(tables, table_name, resolved.schema_name)
            conn = duckdb.connect(str(db_path), read_only=True)
            try:
                cur = conn.execute(
                    f'SELECT * FROM "{selected.schema_name}"."{selected.name}" LIMIT {clamped_limit}'
                )
                col_names = [d[0] for d in (cur.description or [])]
                raw_rows = cur.fetchall()
            finally:
                conn.close()

            rows = [
                {col_names[i]: _serialize_cell(val) for i, val in enumerate(r)}
                for r in raw_rows
            ]
            return DataSourcePreviewResponse(
                source_id=source_id,
                table_name=f"{selected.schema_name}.{selected.name}",
                columns=selected.columns,
                rows=rows,
            )

        if resolved.source_type == "postgres" and resolved.pg_dsn:
            tables = _profile_postgres_tables(resolved.pg_dsn, resolved.schema_name)
            if not tables:
                raise FileNotFoundError(
                    f"No tables found in schema '{resolved.schema_name}' for PostgreSQL source '{source_id}'."
                )
            selected = self._select_preview_table(tables, table_name, resolved.schema_name)
            with psycopg.connect(
                resolved.pg_dsn,
                connect_timeout=5,
                options="-c default_transaction_read_only=on",
            ) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f'SELECT * FROM "{selected.schema_name}"."{selected.name}" LIMIT %s',
                        (clamped_limit,),
                    )
                    col_names = [d.name for d in (cur.description or [])]
                    raw_rows = cur.fetchall()
            rows = [
                {col_names[i]: _serialize_cell(val) for i, val in enumerate(r)}
                for r in raw_rows
            ]
            return DataSourcePreviewResponse(
                source_id=source_id,
                table_name=f"{selected.schema_name}.{selected.name}",
                columns=selected.columns,
                rows=rows,
            )

        raise FileNotFoundError(f"Unsupported or unconfigured data source '{source_id}'.")

    @staticmethod
    def _select_preview_table(
        tables: list[DataSourceTableInfo],
        requested: Optional[str],
        default_schema: str,
    ) -> DataSourceTableInfo:
        if requested and requested.strip():
            req_clean = requested.strip().lower()
            for t in tables:
                full = f"{t.schema_name}.{t.name}".lower()
                if req_clean in {t.name.lower(), full}:
                    return t
            raise FileNotFoundError(
                f"Table '{requested}' not found in schema '{default_schema}'."
            )
        # Prefer fact_orders on built-in DWH if present
        for t in tables:
            if t.name == "fact_orders":
                return t
        return tables[0]
