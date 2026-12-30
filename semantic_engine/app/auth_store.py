"""Fase C — Lightweight Auth Store (Supabase PostgreSQL via DATABASE_URL + SQLite fallback)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import sqlite3
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal, Optional

import psycopg
from psycopg.rows import dict_row

from semantic_engine.app.schemas import AuthUser

RoleType = Literal["admin", "analyst", "viewer"]
TOKEN_TTL_SECONDS = 7 * 24 * 3600  # 7 days
PBKDF2_ITERATIONS = 100_000


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_postgres_url(url: Optional[str]) -> bool:
    return bool(url and url.strip().lower().startswith(("postgres://", "postgresql://")))


def _normalize_pg_url(url: str) -> str:
    stripped = url.strip()
    if stripped.lower().startswith("postgres://"):
        return "postgresql://" + stripped[len("postgres://") :]
    return stripped


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _hash_password(password: str, salt: Optional[bytes] = None) -> str:
    raw_salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), raw_salt, PBKDF2_ITERATIONS
    )
    return f"{raw_salt.hex()}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, expected_hex = stored_hash.split("$", 1)
        salt = bytes.fromhex(salt_hex)
    except ValueError:
        return False
    computed = _hash_password(password, salt=salt)
    return hmac.compare_digest(computed, stored_hash)


class AuthStore:
    """PostgreSQL (Supabase) or SQLite-backed workspace auth and HMAC-SHA256 bearer token manager."""

    def __init__(
        self,
        db_path: Path | str,
        secret_key: str,
        database_url: Optional[str] = None,
    ) -> None:
        self.db_path = Path(db_path)
        self._use_pg = _is_postgres_url(database_url)
        self.database_url = _normalize_pg_url(database_url) if self._use_pg and database_url else None
        self._table = "aegistic_users" if self._use_pg else "users"
        self._ph = "%s" if self._use_pg else "?"
        self.secret_key = (secret_key or "aegistic-local-dev-secret-v1").encode("utf-8")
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
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    workspace TEXT NOT NULL DEFAULT 'Nusantara Commerce',
                    role TEXT NOT NULL DEFAULT 'analyst',
                    rls_region TEXT,
                    plan TEXT NOT NULL DEFAULT 'free',
                    plan_expires_at TEXT,
                    created_at TEXT NOT NULL
                )
                """
            )
            if self._use_pg:
                conn.execute(
                    f"ALTER TABLE {self._table} ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free'"
                )
                conn.execute(
                    f"ALTER TABLE {self._table} ADD COLUMN IF NOT EXISTS plan_expires_at TEXT"
                )
            else:
                cols = {
                    r["name"]
                    for r in conn.execute(f"PRAGMA table_info({self._table})").fetchall()
                }
                if "plan" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._table} ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'"
                    )
                if "plan_expires_at" not in cols:
                    conn.execute(
                        f"ALTER TABLE {self._table} ADD COLUMN plan_expires_at TEXT"
                    )
                conn.commit()

    def _row_to_user(self, row: Any) -> AuthUser:
        keys = set(row.keys())
        role_val = row["role"] if row["role"] in {"admin", "analyst", "viewer"} else "analyst"
        plan_val = (row["plan"] if "plan" in keys and row["plan"] else "free")
        expires_val = row["plan_expires_at"] if "plan_expires_at" in keys else None
        return AuthUser(
            id=row["id"],
            name=row["name"],
            email=row["email"],
            workspace=row["workspace"],
            role=role_val,
            rls_region=row["rls_region"],
            plan=plan_val,
            plan_expires_at=expires_val,
            created_at=row["created_at"],
        )

    def create_token(self, user: AuthUser) -> str:
        now = int(time.time())
        payload = {
            "sub": user.id,
            "email": user.email,
            "workspace": user.workspace,
            "role": user.role,
            "rls_region": user.rls_region,
            "iat": now,
            "exp": now + TOKEN_TTL_SECONDS,
        }
        payload_b64 = _b64url_encode(
            json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
        )
        sig = hmac.new(self.secret_key, payload_b64.encode("ascii"), hashlib.sha256).digest()
        sig_b64 = _b64url_encode(sig)
        return f"{payload_b64}.{sig_b64}"

    def verify_token(self, token: str) -> Optional[AuthUser]:
        if not token or "." not in token:
            return None
        try:
            payload_b64, sig_b64 = token.strip().split(".", 1)
            expected_sig = hmac.new(
                self.secret_key, payload_b64.encode("ascii"), hashlib.sha256
            ).digest()
            provided_sig = _b64url_decode(sig_b64)
            if not hmac.compare_digest(expected_sig, provided_sig):
                return None
            payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        except Exception:
            return None

        exp = payload.get("exp")
        if not isinstance(exp, int) or exp < int(time.time()):
            return None

        user_id = payload.get("sub")
        if not isinstance(user_id, str):
            return None
        return self.get_user_by_id(user_id)

    def get_user_by_id(self, user_id: str) -> Optional[AuthUser]:
        with self._connect() as conn:
            row = conn.execute(
                f"SELECT * FROM {self._table} WHERE id = {self._ph}", (user_id,)
            ).fetchone()
        return self._row_to_user(row) if row is not None else None

    def get_user_by_email(self, email: str) -> Optional[AuthUser]:
        normalized = email.strip().lower()
        with self._connect() as conn:
            row = conn.execute(
                f"SELECT * FROM {self._table} WHERE email = {self._ph}", (normalized,)
            ).fetchone()
        return self._row_to_user(row) if row is not None else None

    def signup(
        self,
        name: str,
        email: str,
        password: str,
        workspace: str = "Nusantara Commerce",
        role: RoleType = "analyst",
        rls_region: Optional[str] = None,
    ) -> tuple[AuthUser, str]:
        normalized_email = email.strip().lower()
        clean_name = name.strip()
        clean_workspace = (workspace or "Nusantara Commerce").strip() or "Nusantara Commerce"
        clean_region = rls_region.strip() if rls_region and rls_region.strip() else None
        if clean_region and clean_region.lower() == "all":
            clean_region = None

        user_id = f"usr_{uuid.uuid4().hex[:12]}"
        now = _utc_now_iso()
        pw_hash = _hash_password(password)
        ph = self._ph

        with self._connect() as conn:
            existing = conn.execute(
                f"SELECT id FROM {self._table} WHERE email = {ph}", (normalized_email,)
            ).fetchone()
            if existing is not None:
                raise ValueError(f"An account with email '{normalized_email}' already exists.")

            conn.execute(
                f"""
                INSERT INTO {self._table} (id, name, email, password_hash, workspace, role, rls_region, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (
                    user_id,
                    clean_name,
                    normalized_email,
                    pw_hash,
                    clean_workspace,
                    role,
                    clean_region,
                    now,
                ),
            )
            if not self._use_pg:
                conn.commit()

        user = AuthUser(
            id=user_id,
            name=clean_name,
            email=normalized_email,
            workspace=clean_workspace,
            role=role,
            rls_region=clean_region,
            created_at=now,
        )
        return user, self.create_token(user)

    def login(self, email: str, password: str) -> Optional[tuple[AuthUser, str]]:
        normalized_email = email.strip().lower()
        with self._connect() as conn:
            row = conn.execute(
                f"SELECT * FROM {self._table} WHERE email = {self._ph}", (normalized_email,)
            ).fetchone()
        if row is None:
            return None
        if not _verify_password(password, row["password_hash"]):
            return None
        user = self._row_to_user(row)
        return user, self.create_token(user)

    def upsert_google_user(
        self,
        email: str,
        name: str,
        workspace: Optional[str] = None,
    ) -> tuple[dict, str]:
        """Find an existing user by email or create a new analyst user for Google OAuth."""
        normalized_email = email.strip().lower()
        clean_name = (name or "").strip() or normalized_email.split("@")[0]
        clean_workspace = (workspace or "").strip() or "Nusantara Commerce"

        existing = self.get_user_by_email(normalized_email)
        if existing is not None:
            return existing.model_dump(), self.create_token(existing)

        user_id = f"usr_{uuid.uuid4().hex[:12]}"
        now = _utc_now_iso()
        # Unguessable random password hash since account authenticates via Google OAuth
        pw_hash = _hash_password(secrets.token_urlsafe(32))
        ph = self._ph

        with self._connect() as conn:
            conn.execute(
                f"""
                INSERT INTO {self._table} (id, name, email, password_hash, workspace, role, rls_region, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (
                    user_id,
                    clean_name,
                    normalized_email,
                    pw_hash,
                    clean_workspace,
                    "analyst",
                    None,
                    now,
                ),
            )
            if not self._use_pg:
                conn.commit()

        user = AuthUser(
            id=user_id,
            name=clean_name,
            email=normalized_email,
            workspace=clean_workspace,
            role="analyst",
            rls_region=None,
            plan="free",
            plan_expires_at=None,
            created_at=now,
        )
        return user.model_dump(), self.create_token(user)

    def update_user_plan(
        self,
        email: str,
        plan: str,
        expires_at: Optional[str],
    ) -> Optional[AuthUser]:
        """Update a user's subscription plan tier and expiration timestamp."""
        normalized_email = email.strip().lower()
        clean_plan = (plan or "free").strip().lower()
        ph = self._ph
        with self._connect() as conn:
            conn.execute(
                f"""
                UPDATE {self._table}
                SET plan = {ph}, plan_expires_at = {ph}
                WHERE email = {ph}
                """,
                (clean_plan, expires_at, normalized_email),
            )
            if not self._use_pg:
                conn.commit()
        return self.get_user_by_email(normalized_email)
