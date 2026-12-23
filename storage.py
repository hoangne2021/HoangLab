"""Unified database layer for HoangLab: PostgreSQL via DATABASE_URL (Render) with SQLite fallback."""

import csv
import hashlib
import io
import json
import os
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from pathlib import Path
from fastapi import HTTPException
from service import PROJECTS

BASE = Path(os.getenv("DATA_DIR", Path(__file__).parent / "state"))
ROOT = Path(__file__).resolve().parent
CATALOG_DB = Path(os.getenv("DA4_CATALOG", ROOT / "da4" / "results" / "catalog.sqlite")).resolve()
MAX_LOGS = 2000


def _pg_dsn() -> str:
    dsn = os.getenv("DATABASE_URL", "").strip()
    if dsn.startswith("postgres://"):
        dsn = "postgresql://" + dsn[len("postgres://") :]
    return dsn


def is_postgres() -> bool:
    return bool(_pg_dsn())


def engine_info() -> dict:
    if is_postgres():
        return {"engine": "postgresql", "label": "Render PostgreSQL (DATABASE_URL)"}
    path = Path(os.getenv("HOANGLAB_DB", BASE / "hoanglab.sqlite"))
    return {"engine": "sqlite", "label": path.name}


def _sqlite_path() -> Path:
    return Path(os.getenv("HOANGLAB_DB", BASE / "hoanglab.sqlite"))


@contextmanager
def connect():
    dsn = _pg_dsn()
    if dsn:
        import psycopg

        conn = psycopg.connect(dsn, connect_timeout=8)
        try:
            with conn:
                yield conn, "pg"
        finally:
            conn.close()
    else:
        path = _sqlite_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(path, timeout=8)
        try:
            conn.execute("PRAGMA foreign_keys = ON")
            with conn:
                yield conn, "sqlite"
        finally:
            conn.close()


def _q(sql: str, mode: str) -> str:
    return sql.replace("?", "%s") if mode == "pg" else sql


def _ensure_admin(db, mode: str):
    """Bootstrap an admin only when explicitly configured on this installation."""
    admin_user = os.getenv("ADMIN_USER", "admin").strip() or "admin"
    admin_pw = os.getenv("ADMIN_PASSWORD")
    if not admin_pw:
        return
    row = db.execute(
        _q("SELECT uid, role FROM users WHERE LOWER(name) = LOWER(?)", mode),
        (admin_user,),
    ).fetchone()
    if row:
        # Never promote an existing self-registered account by name.
        return
    salt = secrets.token_bytes(16)
    uid = secrets.token_hex(16)
    pw_hash = derive(admin_pw, salt)
    now = int(time.time())
    db.execute(
        _q(
            "INSERT INTO users(uid, name, role, salt, password_hash, created_at) VALUES(?,?,?,?,?,?)",
            mode,
        ),
        (uid, admin_user, "admin", salt, pw_hash, now),
    )


def _migrate_legacy_sqlite(conn):
    """If upgrading from old split *.sqlite files, import them once into hoanglab.sqlite."""
    has_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if has_users:
        return
    legacy_id = BASE / "identity.sqlite"
    if legacy_id.exists():
        try:
            with closing(sqlite3.connect(legacy_id)) as old:
                rows = old.execute("SELECT uid, name, salt, password_hash FROM users").fetchall()
                now = int(time.time())
                for uid, name, salt, pw in rows:
                    conn.execute(
                        "INSERT OR IGNORE INTO users(uid, name, role, salt, password_hash, created_at) VALUES(?,?,?,?,?,?)",
                        (uid, name, "user", bytes(salt), bytes(pw), now),
                    )
        except sqlite3.Error:
            pass
    for project in PROJECTS:
        pfile = BASE / f"{project}.sqlite"
        if pfile.exists():
            try:
                with closing(sqlite3.connect(pfile)) as old:
                    rows = old.execute("SELECT uid, payload, changed FROM saved").fetchall()
                    for uid, payload, changed in rows:
                        conn.execute(
                            "INSERT OR IGNORE INTO saved_samples(uid, project, payload, changed) VALUES(?,?,?,?)",
                            (uid, project, payload, changed),
                        )
            except sqlite3.Error:
                pass


def initialize():
    with connect() as (db, mode):
        if mode == "pg":
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    uid TEXT PRIMARY KEY,
                    name TEXT UNIQUE NOT NULL,
                    role TEXT NOT NULL DEFAULT 'user',
                    salt BYTEA NOT NULL,
                    password_hash BYTEA NOT NULL,
                    created_at BIGINT NOT NULL
                );
                """
            )
            db.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';")
            db.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_name_ci ON users (LOWER(name));"
            )
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
                    expires BIGINT NOT NULL,
                    created_at BIGINT NOT NULL
                );
                """
            )
            db.execute("CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires);")
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS saved_samples (
                    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
                    project TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    changed BIGINT NOT NULL,
                    PRIMARY KEY (uid, project)
                );
                """
            )
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS starred_items (
                    id BIGSERIAL PRIMARY KEY,
                    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
                    project TEXT NOT NULL,
                    label TEXT NOT NULL,
                    input_json TEXT NOT NULL,
                    output_json TEXT NOT NULL,
                    created_at BIGINT NOT NULL
                );
                """
            )
            db.execute("CREATE INDEX IF NOT EXISTS idx_stars_user_proj ON starred_items(uid, project, created_at DESC);")
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS prediction_logs (
                    id BIGSERIAL PRIMARY KEY,
                    project TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    uid TEXT,
                    input_json TEXT NOT NULL,
                    output_json TEXT NOT NULL,
                    latency_ms DOUBLE PRECISION NOT NULL,
                    created_at BIGINT NOT NULL
                );
                """
            )
            db.execute(
                "CREATE INDEX IF NOT EXISTS idx_logs_project_time ON prediction_logs(project, created_at DESC);"
            )
        else:
            db.executescript(
                """
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS users (
                    uid TEXT PRIMARY KEY,
                    name TEXT UNIQUE COLLATE NOCASE NOT NULL,
                    role TEXT NOT NULL DEFAULT 'user',
                    salt BLOB NOT NULL,
                    password_hash BLOB NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
                    expires INTEGER NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires);
                CREATE TABLE IF NOT EXISTS saved_samples (
                    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
                    project TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    changed INTEGER NOT NULL,
                    PRIMARY KEY (uid, project)
                );
                CREATE TABLE IF NOT EXISTS starred_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
                    project TEXT NOT NULL,
                    label TEXT NOT NULL,
                    input_json TEXT NOT NULL,
                    output_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_stars_user_proj ON starred_items(uid, project, created_at DESC);
                CREATE TABLE IF NOT EXISTS prediction_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    project TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    uid TEXT,
                    input_json TEXT NOT NULL,
                    output_json TEXT NOT NULL,
                    latency_ms REAL NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_logs_project_time ON prediction_logs(project, created_at DESC);
                """
            )
            cols = [r[1] for r in db.execute("PRAGMA table_info(users)").fetchall()]
            if "role" not in cols:
                db.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
            _migrate_legacy_sqlite(db)
        db.execute("CREATE INDEX IF NOT EXISTS idx_logs_user_project ON prediction_logs(uid, project, id DESC)")
        _ensure_admin(db, mode)


def derive(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.encode(),
        salt=salt,
        n=32768,
        r=8,
        p=3,
        dklen=32,
        maxmem=64 * 1024 * 1024,
    )


def fingerprint(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _cookie_token(request) -> str:
    return request.cookies.get("hoanglab") or request.cookies.get("rhum") or ""


def current(request):
    token = _cookie_token(request)
    if not token:
        return None
    with connect() as (db, mode):
        row = db.execute(
            _q(
                "SELECT u.uid, u.name, u.role FROM sessions s JOIN users u ON s.uid = u.uid WHERE s.token = ? AND s.expires > ?",
                mode,
            ),
            (fingerprint(token), int(time.time())),
        ).fetchone()
        return row


def auth(name: str, password: str, register: bool, response, old: str):
    now = int(time.time())
    with connect() as (db, mode):
        if register:
            salt = secrets.token_bytes(16)
            uid = secrets.token_hex(16)
            pw_hash = derive(password, salt)
            existing = db.execute(
                _q("SELECT 1 FROM users WHERE LOWER(name) = LOWER(?)", mode), (name,)
            ).fetchone()
            if existing:
                raise HTTPException(409, "Tên đã có người dùng.")
            try:
                db.execute(
                    _q(
                        "INSERT INTO users(uid, name, role, salt, password_hash, created_at) VALUES(?,?,?,?,?,?)",
                        mode,
                    ),
                    (uid, name, "user", salt, pw_hash, now),
                )
            except Exception as exc:
                if "unique" in str(exc).lower() or "integrity" in type(exc).__name__.lower():
                    raise HTTPException(409, "Tên đã có người dùng.") from exc
                raise
        else:
            row = db.execute(
                _q(
                    "SELECT uid, salt, password_hash FROM users WHERE LOWER(name) = LOWER(?)",
                    mode,
                ),
                (name,),
            ).fetchone()
            salt_val = bytes(row[1]) if row else bytes(16)
            key = derive(password, salt_val)
            if not row or not secrets.compare_digest(key, bytes(row[2])):
                raise HTTPException(401, "Sai tài khoản hoặc mật khẩu.")
            uid = row[0]

        token = secrets.token_urlsafe(32)
        if old:
            db.execute(
                _q("DELETE FROM sessions WHERE expires <= ? OR token = ?", mode),
                (now, fingerprint(old)),
            )
        else:
            db.execute(_q("DELETE FROM sessions WHERE expires <= ?", mode), (now,))
        db.execute(
            _q(
                "INSERT INTO sessions(token, uid, expires, created_at) VALUES(?,?,?,?)",
                mode,
            ),
            (fingerprint(token), uid, now + 86400, now),
        )

    is_secure = os.getenv("SECURE_COOKIE") == "1" or os.getenv("RENDER") == "true"
    response.set_cookie(
        "hoanglab",
        token,
        max_age=86400,
        httponly=True,
        samesite="lax",
        secure=is_secure,
    )
    return {"ok": True}


def change_password(uid: str, current_password: str, new_password: str):
    with connect() as (db, mode):
        row = db.execute(
            _q("SELECT salt, password_hash FROM users WHERE uid = ?", mode), (uid,)
        ).fetchone()
        if not row:
            raise HTTPException(404, "Không tìm thấy tài khoản.")
        if not secrets.compare_digest(derive(current_password, bytes(row[0])), bytes(row[1])):
            raise HTTPException(401, "Mật khẩu hiện tại không đúng.")
        new_salt = secrets.token_bytes(16)
        new_hash = derive(new_password, new_salt)
        db.execute(
            _q("UPDATE users SET salt = ?, password_hash = ? WHERE uid = ?", mode),
            (new_salt, new_hash, uid),
        )
    return {"ok": True}


def logout(request, response):
    token = _cookie_token(request)
    if token:
        with connect() as (db, mode):
            db.execute(
                _q("DELETE FROM sessions WHERE token = ?", mode),
                (fingerprint(token),),
            )
    response.delete_cookie("hoanglab")
    response.delete_cookie("rhum")
    return {"ok": True}


def bookmark(project: str, uid: str, method: str, item=None):
    now = int(time.time())
    with connect() as (db, mode):
        if method == "POST":
            db.execute(
                _q(
                    """
                    INSERT INTO saved_samples(uid, project, payload, changed)
                    VALUES(?,?,?,?)
                    ON CONFLICT(uid, project) DO UPDATE SET
                        payload = excluded.payload,
                        changed = excluded.changed
                    """,
                    mode,
                ),
                (uid, project, json.dumps(item, ensure_ascii=False), now),
            )
        elif method == "DELETE":
            db.execute(
                _q("DELETE FROM saved_samples WHERE uid = ? AND project = ?", mode),
                (uid, project),
            )
        row = db.execute(
            _q("SELECT payload FROM saved_samples WHERE uid = ? AND project = ?", mode),
            (uid, project),
        ).fetchone()
        return {"item": json.loads(row[0]) if row else None}


def list_stars(uid: str, project: str) -> list[dict]:
    with connect() as (db, mode):
        rows = db.execute(
            _q(
                "SELECT id, label, input_json, output_json, created_at FROM starred_items WHERE uid = ? AND project = ? ORDER BY id DESC LIMIT 100",
                mode,
            ),
            (uid, project),
        ).fetchall()
        return [
            {
                "id": r[0],
                "label": r[1],
                "input": json.loads(r[2]),
                "output": json.loads(r[3]),
                "created_at": r[4],
            }
            for r in rows
        ]


def add_star(uid: str, project: str, label: str, input_obj: dict, output_obj: dict) -> dict:
    now = int(time.time())
    in_str = json.dumps(input_obj, ensure_ascii=False)
    out_str = json.dumps(output_obj, ensure_ascii=False)
    with connect() as (db, mode):
        existing = db.execute(
            _q(
                "SELECT id, label, input_json, output_json, created_at FROM starred_items WHERE uid = ? AND project = ? AND input_json = ?",
                mode,
            ),
            (uid, project, in_str),
        ).fetchone()
        if existing:
            return {
                "id": existing[0],
                "label": existing[1],
                "input": json.loads(existing[2]),
                "output": json.loads(existing[3]),
                "created_at": existing[4],
            }
        if mode == "pg":
            row = db.execute(
                "INSERT INTO starred_items(uid, project, label, input_json, output_json, created_at) VALUES(%s,%s,%s,%s,%s,%s) RETURNING id",
                (uid, project, label[:120], in_str, out_str, now),
            ).fetchone()
            sid = row[0]
        else:
            cur = db.execute(
                "INSERT INTO starred_items(uid, project, label, input_json, output_json, created_at) VALUES(?,?,?,?,?,?)",
                (uid, project, label[:120], in_str, out_str, now),
            )
            sid = cur.lastrowid
    return {
        "id": sid,
        "label": label[:120],
        "input": input_obj,
        "output": output_obj,
        "created_at": now,
    }


def delete_star(uid: str, project: str, star_id: int) -> dict:
    with connect() as (db, mode):
        cur = db.execute(
            _q("DELETE FROM starred_items WHERE id = ? AND uid = ? AND project = ?", mode),
            (star_id, uid, project),
        )
        return {"ok": True, "deleted": cur.rowcount or 0}


def project_history(uid: str, project: str, limit: int = 30) -> tuple[list[dict], int]:
    with connect() as (db, mode):
        rows = db.execute(
            _q(
                "SELECT id, input_json, output_json, latency_ms, created_at, COUNT(*) OVER() FROM prediction_logs WHERE uid = ? AND project = ? ORDER BY id DESC LIMIT ?",
                mode,
            ),
            (uid, project, limit),
        ).fetchall()
        return [
            {
                "id": r[0],
                "input": json.loads(r[1]),
                "output": json.loads(r[2]),
                "latency_ms": r[3],
                "created_at": r[4],
            }
            for r in rows
        ], rows[0][5] if rows else 0


def delete_history(uid: str, project: str | None = None, entry_id: int | None = None) -> int:
    if not uid or (entry_id is not None and not project):
        raise ValueError("Missing history scope")
    sql = "DELETE FROM prediction_logs WHERE uid = ?"
    args = [uid]
    if project is not None:
        sql += " AND project = ?"
        args.append(project)
    if entry_id is not None:
        sql += " AND id = ?"
        args.append(entry_id)
    with connect() as (db, mode):
        return db.execute(_q(sql, mode), tuple(args)).rowcount


def log_prediction(
    project: str,
    actor: str,
    uid: str | None,
    input_obj: dict,
    output_obj: dict,
    latency_ms: float,
):
    """Persist prediction history for Database Viewer and user project history."""
    now = int(time.time())
    compact_in = dict(input_obj)

    compact_out = dict(output_obj)
    if project == "da4" and isinstance(compact_out.get("items"), list):
        movie = compact_out.get("movie") or []
        items = compact_out["items"]
        compact_out = {
            "movie": movie[1] if len(movie) > 1 else None,
            "count": len(items),
            "top_match": items[0][1] if items and len(items[0]) > 1 else None,
            "top_score": round(float(items[0][5]), 3) if items and len(items[0]) > 5 else None,
        }
    elif project == "da2":
        compact_out = {
            "label": compact_out.get("label"),
            "diagnosis": compact_out.get("diagnosis"),
            "p": [round(float(v), 4) for v in compact_out.get("p", [])],
        }
    elif project == "da1":
        compact_out = {
            "label": compact_out.get("label"),
            "species": compact_out.get("species"),
            "p": [round(float(v), 4) for v in compact_out.get("p", [])],
        }
    elif project == "da3":
        compact_out = {
            "forecast": compact_out.get("forecast"),
            "current": compact_out.get("current"),
            "aqi_band": compact_out.get("aqi_band"),
        }

    with connect() as (db, mode):
        db.execute(
            _q(
                """
                INSERT INTO prediction_logs(project, actor, uid, input_json, output_json, latency_ms, created_at)
                VALUES(?,?,?,?,?,?,?)
                """,
                mode,
            ),
            (
                project,
                actor or "guest",
                uid,
                json.dumps(compact_in, ensure_ascii=False),
                json.dumps(compact_out, ensure_ascii=False),
                round(float(latency_ms), 2),
                now,
            ),
        )
        # A busy model or another user must never evict this user's predictions.
        scope = "uid = ? AND project = ?" if uid else "uid IS NULL AND project = ?"
        params = (uid, project) if uid else (project,)
        db.execute(
            _q(f"""DELETE FROM prediction_logs WHERE {scope} AND id <= (
                SELECT id FROM prediction_logs WHERE {scope} ORDER BY id DESC LIMIT 1 OFFSET ?
            )""", mode),
            (*params, *params, MAX_LOGS),
        )


def clear_prediction_logs() -> int:
    """Admin-only system-wide operation."""
    with connect() as (db, mode):
        return db.execute("DELETE FROM prediction_logs").rowcount


def _catalog_conn():
    if not CATALOG_DB.exists():
        return None
    return closing(sqlite3.connect(CATALOG_DB.as_uri() + "?mode=ro", uri=True))


def db_overview() -> dict:
    info = engine_info()
    now = int(time.time())
    with connect() as (db, mode):
        users_cnt = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        active_sessions = db.execute(
            _q("SELECT COUNT(*) FROM sessions WHERE expires > ?", mode), (now,)
        ).fetchone()[0]
        saved_cnt = db.execute("SELECT COUNT(*) FROM saved_samples").fetchone()[0]
        stars_cnt = db.execute("SELECT COUNT(*) FROM starred_items").fetchone()[0]
        logs_cnt = db.execute("SELECT COUNT(*) FROM prediction_logs").fetchone()[0]
        by_project = {p: 0 for p in PROJECTS}
        for proj, cnt in db.execute(
            "SELECT project, COUNT(*) FROM prediction_logs GROUP BY project"
        ).fetchall():
            if proj in by_project:
                by_project[proj] = cnt

    movies_cnt = 0
    neighbors_cnt = 0
    catalog_size_kb = 0
    c = _catalog_conn()
    if c is not None:
        with c as cat:
            movies_cnt = cat.execute("SELECT COUNT(*) FROM movie").fetchone()[0]
            neighbors_cnt = cat.execute("SELECT COUNT(*) FROM neighbor").fetchone()[0]
        catalog_size_kb = round(CATALOG_DB.stat().st_size / 1024, 1)

    return {
        "engine": info["engine"],
        "label": info["label"],
        "tables": [
            {
                "name": "prediction_logs",
                "source": info["engine"],
                "rows": logs_cnt,
                "columns": ["id", "project", "actor", "input_json", "output_json", "latency_ms", "created_at"],
                "by_project": by_project,
            },
            {
                "name": "starred_items",
                "source": info["engine"],
                "rows": stars_cnt,
                "columns": ["id", "user_name", "project", "label", "input_json", "created_at"],
            },
            {
                "name": "saved_samples",
                "source": info["engine"],
                "rows": saved_cnt,
                "columns": ["user_name", "project", "payload", "changed"],
            },
            {
                "name": "users",
                "source": info["engine"],
                "rows": users_cnt,
                "columns": ["uid_masked", "name", "role", "saved_count", "created_at"],
                "active_sessions": active_sessions,
            },
            {
                "name": "catalog_movies",
                "source": "sqlite_ro",
                "rows": movies_cnt,
                "columns": ["id", "title", "genres", "mean", "n"],
                "size_kb": catalog_size_kb,
            },
            {
                "name": "catalog_neighbors",
                "source": "sqlite_ro",
                "rows": neighbors_cnt,
                "columns": ["src_title", "rank", "dst_title", "score", "common_raters"],
                "size_kb": catalog_size_kb,
            },
        ],
    }


VALID_TABLES = {
    "users",
    "saved_samples",
    "starred_items",
    "prediction_logs",
    "catalog_movies",
    "catalog_neighbors",
}


def db_table(
    table: str,
    limit: int = 40,
    offset: int = 0,
    q: str = "",
    project: str = "",
) -> dict:
    if table not in VALID_TABLES:
        raise HTTPException(404, "Bảng dữ liệu không tồn tại.")
    limit = max(1, min(limit, 200))
    offset = max(0, offset)
    term = q.strip().lower()
    proj = project.strip().lower()

    if table in ("catalog_movies", "catalog_neighbors"):
        c = _catalog_conn()
        if c is None:
            return {"table": table, "columns": [], "rows": [], "total": 0}
        with c as cat:
            if table == "catalog_movies":
                cols = ["id", "title", "genres", "mean", "n"]
                if term:
                    total = cat.execute(
                        "SELECT COUNT(*) FROM movie WHERE instr(normalized, ?) > 0",
                        (term,),
                    ).fetchone()[0]
                    rows = cat.execute(
                        "SELECT id, title, genres, ROUND(mean, 2), n FROM movie WHERE instr(normalized, ?) > 0 ORDER BY n DESC, mean DESC, id LIMIT ? OFFSET ?",
                        (term, limit, offset),
                    ).fetchall()
                else:
                    total = cat.execute("SELECT COUNT(*) FROM movie").fetchone()[0]
                    rows = cat.execute(
                        "SELECT id, title, genres, ROUND(mean, 2), n FROM movie ORDER BY n DESC, mean DESC, id LIMIT ? OFFSET ?",
                        (limit, offset),
                    ).fetchall()
            else:
                cols = ["src_title", "rank", "dst_title", "score", "common_raters"]
                if term:
                    total = cat.execute(
                        """
                        SELECT COUNT(*) FROM neighbor g
                        JOIN movie m1 ON g.src = m1.id
                        JOIN movie m2 ON g.dst = m2.id
                        WHERE instr(m1.normalized, ?) > 0 OR instr(m2.normalized, ?) > 0
                        """,
                        (term, term),
                    ).fetchone()[0]
                    rows = cat.execute(
                        """
                        SELECT m1.title, g.rank, m2.title, ROUND(g.score, 4), g.n
                        FROM neighbor g
                        JOIN movie m1 ON g.src = m1.id
                        JOIN movie m2 ON g.dst = m2.id
                        WHERE instr(m1.normalized, ?) > 0 OR instr(m2.normalized, ?) > 0
                        ORDER BY g.n DESC, g.score DESC LIMIT ? OFFSET ?
                        """,
                        (term, term, limit, offset),
                    ).fetchall()
                else:
                    total = cat.execute("SELECT COUNT(*) FROM neighbor").fetchone()[0]
                    rows = cat.execute(
                        """
                        SELECT m1.title, g.rank, m2.title, ROUND(g.score, 4), g.n
                        FROM neighbor g
                        JOIN movie m1 ON g.src = m1.id
                        JOIN movie m2 ON g.dst = m2.id
                        ORDER BY g.n DESC, g.score DESC LIMIT ? OFFSET ?
                        """,
                        (limit, offset),
                    ).fetchall()
        return {
            "table": table,
            "columns": cols,
            "rows": [list(r) for r in rows],
            "total": total,
        }

    with connect() as (db, mode):
        if table == "users":
            cols = ["uid_masked", "name", "role", "saved_count", "created_at"]
            where = "WHERE LOWER(u.name) LIKE ?" if term else ""
            params = [f"%{term}%"] if term else []
            total = db.execute(
                _q(f"SELECT COUNT(*) FROM users u {where}", mode), tuple(params)
            ).fetchone()[0]
            rows = db.execute(
                _q(
                    f"""
                    SELECT SUBSTR(u.uid, 1, 8), u.name, u.role, COUNT(s.project), u.created_at
                    FROM users u
                    LEFT JOIN saved_samples s ON s.uid = u.uid
                    {where}
                    GROUP BY u.uid, u.name, u.role, u.created_at
                    ORDER BY u.created_at DESC
                    LIMIT ? OFFSET ?
                    """,
                    mode,
                ),
                tuple(params + [limit, offset]),
            ).fetchall()
            rows = [[f"{r[0]}...", r[1], r[2], r[3], r[4]] for r in rows]

        elif table == "starred_items":
            cols = ["id", "user_name", "project", "label", "input_json", "created_at"]
            clauses = []
            params = []
            if proj in PROJECTS:
                clauses.append("st.project = ?")
                params.append(proj)
            if term:
                clauses.append("(LOWER(u.name) LIKE ? OR LOWER(st.label) LIKE ?)")
                params.extend([f"%{term}%", f"%{term}%"])
            where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
            total = db.execute(
                _q(
                    f"SELECT COUNT(*) FROM starred_items st JOIN users u ON st.uid = u.uid {where}",
                    mode,
                ),
                tuple(params),
            ).fetchone()[0]
            rows = db.execute(
                _q(
                    f"""
                    SELECT st.id, u.name, st.project, st.label, st.input_json, st.created_at
                    FROM starred_items st
                    JOIN users u ON st.uid = u.uid
                    {where}
                    ORDER BY st.id DESC
                    LIMIT ? OFFSET ?
                    """,
                    mode,
                ),
                tuple(params + [limit, offset]),
            ).fetchall()
            rows = [list(r) for r in rows]

        elif table == "saved_samples":
            cols = ["user_name", "project", "payload", "changed"]
            clauses = []
            params = []
            if proj in PROJECTS:
                clauses.append("s.project = ?")
                params.append(proj)
            if term:
                clauses.append("(LOWER(u.name) LIKE ? OR LOWER(s.payload) LIKE ?)")
                params.extend([f"%{term}%", f"%{term}%"])
            where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
            total = db.execute(
                _q(
                    f"SELECT COUNT(*) FROM saved_samples s JOIN users u ON s.uid = u.uid {where}",
                    mode,
                ),
                tuple(params),
            ).fetchone()[0]
            rows = db.execute(
                _q(
                    f"""
                    SELECT u.name, s.project, s.payload, s.changed
                    FROM saved_samples s
                    JOIN users u ON s.uid = u.uid
                    {where}
                    ORDER BY s.changed DESC
                    LIMIT ? OFFSET ?
                    """,
                    mode,
                ),
                tuple(params + [limit, offset]),
            ).fetchall()
            rows = [list(r) for r in rows]

        else:  # prediction_logs
            cols = ["id", "project", "actor", "input_json", "output_json", "latency_ms", "created_at"]
            clauses = []
            params = []
            if proj in PROJECTS:
                clauses.append("project = ?")
                params.append(proj)
            if term:
                clauses.append(
                    "(LOWER(actor) LIKE ? OR LOWER(input_json) LIKE ? OR LOWER(output_json) LIKE ?)"
                )
                params.extend([f"%{term}%", f"%{term}%", f"%{term}%"])
            where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
            total = db.execute(
                _q(f"SELECT COUNT(*) FROM prediction_logs {where}", mode),
                tuple(params),
            ).fetchone()[0]
            rows = db.execute(
                _q(
                    f"""
                    SELECT id, project, actor, input_json, output_json, latency_ms, created_at
                    FROM prediction_logs
                    {where}
                    ORDER BY id DESC
                    LIMIT ? OFFSET ?
                    """,
                    mode,
                ),
                tuple(params + [limit, offset]),
            ).fetchall()
            rows = [list(r) for r in rows]

        return {"table": table, "columns": cols, "rows": rows, "total": total}


def export_table_csv(table: str, q: str = "", project: str = "") -> str:
    data = db_table(table, limit=200, offset=0, q=q, project=project)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(data["columns"])
    for row in data["rows"]:
        writer.writerow(row)
    return "\ufeff" + buf.getvalue()
