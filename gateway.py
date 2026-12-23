"""HoangLab API Gateway: unified ML inference, auth, password change, starred history, and admin DB inspection."""

import os, time, asyncio, json, logging
from pathlib import Path
from contextlib import asynccontextmanager
from collections import deque
from functools import lru_cache
import httpx
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import Field
from service import PROJECTS, create
from common import Payload
import storage

root = Path(__file__).parent
web = root / "web"
MODULE_URLS = {p: os.getenv(p.upper() + "_URL", "").rstrip("/") for p in PROJECTS}
recent = deque(maxlen=1500)


@asynccontextmanager
async def lifespan(app):
    storage.initialize()
    async with httpx.AsyncClient(
        timeout=12,
        trust_env=False,
        limits=httpx.Limits(max_connections=32, max_keepalive_connections=8),
    ) as pool:
        app.state.http = pool
        app.state.slots = asyncio.Semaphore(3)
        yield


app = FastAPI(title="HoangLab · API Gateway", version="2.1", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.mount("/assets", StaticFiles(directory=web / "assets"), name="assets")


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return JSONResponse(
        {
            "error": "Tên gồm 3–32 ký tự, dùng chữ không dấu, số, dấu gạch hoặc dấu chấm. Mật khẩu 10–128 ký tự."
        },
        status_code=422,
    )


def _trusted_header(request: Request) -> bool:
    return (
        request.headers.get("x-hoanglab-request") == "1"
        or request.headers.get("x-rhum-request") == "1"
    )


@app.middleware("http")
async def limits(request, call_next):
    path = request.url.path
    if request.method not in ("GET", "HEAD"):
        protected = (
            path
            in [
                "/api/login",
                "/api/register",
                "/api/logout",
                "/api/change-password",
                "/api/db/logs",
            ]
            or path.endswith("/saved")
            or "/stars" in path
            or "/history" in path
        )
        if protected and (
            not _trusted_header(request)
            or request.headers.get("sec-fetch-site") == "cross-site"
        ):
            return JSONResponse({"error": "Yêu cầu bị từ chối."}, status_code=403)
        length = request.headers.get(
            "content-length", "0" if request.method == "DELETE" else ""
        )
        if not length.isdigit() or int(length) > 16384:
            return JSONResponse({"error": "Dữ liệu vượt giới hạn."}, status_code=413)
    expected = request.headers.get("x-hoanglab-account")
    if expected is not None and path.startswith("/api/"):
        session = await asyncio.to_thread(storage.current, request)
        if expected != (session[1] if session else ""):
            return JSONResponse({"error": "Tài khoản đã thay đổi. Hãy tải lại trang."}, status_code=409)
    resp = await call_next(request)
    if path.startswith("/api/") and not path.endswith("/info"):
        resp.headers["Cache-Control"] = "private, no-store"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


class Account(Payload):
    name: str = Field(pattern=r"^[A-Za-z0-9_.-]{3,32}$")
    password: str = Field(min_length=10, max_length=128)


class PasswordUpdate(Payload):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class StarPayload(Payload):
    label: str = Field(min_length=1, max_length=120)
    input: dict
    output: dict


@app.post("/api/login")
@app.post("/api/register")
async def identify(body: Account, request: Request, response: Response):
    peer = request.client.host if request.client else "unknown"
    now = time.monotonic()
    while recent and recent[0][1] < now - 60:
        recent.popleft()
    if sum(p == peer for p, t in recent) >= 12:
        raise HTTPException(429, "Vui lòng thử lại sau một phút.")
    recent.append((peer, now))
    async with request.app.state.slots:
        return await asyncio.to_thread(
            storage.auth,
            body.name,
            body.password,
            request.url.path.endswith("register"),
            response,
            storage._cookie_token(request),
        )


@app.post("/api/change-password")
async def update_password(body: PasswordUpdate, request: Request):
    user = await asyncio.to_thread(storage.current, request)
    if not user:
        raise HTTPException(401, "Hãy đăng nhập để đổi mật khẩu.")
    return await asyncio.to_thread(
        storage.change_password, user[0], body.current_password, body.new_password
    )


@app.post("/api/logout")
def logout(request: Request, response: Response):
    return storage.logout(request, response)


@app.get("/api/session")
def session(request: Request):
    user = storage.current(request)
    return {
        "name": user[1] if user else None,
        "role": user[2] if user else None,
        "mode": "local",
        "db": storage.engine_info(),
    }


@app.get("/api/health")
def health():
    return dict(
        ok=True,
        app="HoangLab",
        db=storage.engine_info(),
        modules={k: "http" if v else "asgi" for k, v in MODULE_URLS.items()},
    )


async def _require_admin(request: Request):
    user = await asyncio.to_thread(storage.current, request)
    if not user or user[2] != "admin":
        raise HTTPException(403, "Chỉ tài khoản Admin mới có quyền truy cập Database.")
    return user


@app.get("/api/db/overview")
async def db_overview(request: Request):
    await _require_admin(request)
    return await asyncio.to_thread(storage.db_overview)


@app.get("/api/db/table/{table}")
async def db_table(
    table: str,
    request: Request,
    limit: int = Query(default=40, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    q: str = Query(default="", max_length=100),
    project: str = Query(default="", max_length=10),
):
    await _require_admin(request)
    return await asyncio.to_thread(storage.db_table, table, limit, offset, q, project)


@app.get("/api/db/export/{table}")
async def db_export(
    table: str,
    request: Request,
    format: str = Query(default="csv"),
    q: str = Query(default="", max_length=100),
    project: str = Query(default="", max_length=10),
):
    await _require_admin(request)
    if format == "json":
        data = await asyncio.to_thread(storage.db_table, table, 200, 0, q, project)
        return Response(
            json.dumps(data, ensure_ascii=False, indent=2),
            media_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="hoanglab_{table}.json"'
            },
        )
    csv_text = await asyncio.to_thread(storage.export_table_csv, table, q, project)
    return PlainTextResponse(
        csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="hoanglab_{table}.csv"'
        },
    )


@app.delete("/api/db/logs")
async def clear_logs(request: Request):
    await _require_admin(request)
    deleted = await asyncio.to_thread(storage.clear_prediction_logs)
    return {"ok": True, "deleted": deleted}


def valid(p, obj):
    if not isinstance(obj, dict):
        return False

    def integer(k, n):
        return type(obj.get(k)) is int and 0 <= obj[k] < n

    if p == "da1":
        x = obj.get("x")
        return (
            set(obj) == {"x"}
            and type(x) is list
            and len(x) == 4
            and all(
                type(v) in (int, float) and 0.1 <= v <= u
                for v, u in zip(x, [10, 6, 9, 4])
            )
        )
    if p == "da3":
        return (
            set(obj) == {"hour", "station"}
            and integer("hour", 168)
            and integer("station", 12)
        )
    return set(obj) == {"id"} and integer("id", 569 if p == "da2" else 1000000)


@app.api_route("/api/{project}/saved", methods=["GET", "POST", "DELETE"])
async def saved(project: str, request: Request):
    if project not in PROJECTS:
        raise HTTPException(404)
    user = await asyncio.to_thread(storage.current, request)
    if not user:
        raise HTTPException(401, "Hãy đăng nhập để lưu.")
    item = None
    if request.method == "POST":
        try:
            item = await request.json()
        except ValueError:
            raise HTTPException(400, "Cần gửi JSON.")
        if not valid(project, item):
            raise HTTPException(422, "Mẫu không hợp lệ.")
    return await asyncio.to_thread(
        storage.bookmark, project, user[0], request.method, item
    )


async def history_owner(request: Request, project: str | None = None):
    if project is not None and project not in PROJECTS:
        raise HTTPException(404)
    user = await asyncio.to_thread(storage.current, request)
    if not user:
        raise HTTPException(401, "Hãy đăng nhập lại để quản lý lịch sử.")
    return user[0]


@app.get("/api/{project}/history")
async def get_history(project: str, request: Request, limit: int = Query(30, ge=1, le=2000)):
    uid = await history_owner(request, project)
    stars = await asyncio.to_thread(storage.list_stars, uid, project)
    history, total = await asyncio.to_thread(storage.project_history, uid, project, limit)
    return {"stars": stars, "history": history, "total": total}


@app.delete("/api/history")
async def clear_account_history(request: Request):
    uid = await history_owner(request)
    return {"deleted": await asyncio.to_thread(storage.delete_history, uid)}


@app.delete("/api/{project}/history")
async def clear_project_history(project: str, request: Request):
    uid = await history_owner(request, project)
    return {"deleted": await asyncio.to_thread(storage.delete_history, uid, project)}


@app.delete("/api/{project}/history/{entry_id}")
async def delete_prediction(project: str, entry_id: int, request: Request):
    uid = await history_owner(request, project)
    if not 0 < entry_id < 2**63 or not await asyncio.to_thread(
        storage.delete_history, uid, project, entry_id
    ):
        raise HTTPException(404, "Không tìm thấy phiên dự đoán.")
    return {"deleted": 1}


@app.post("/api/{project}/stars")
async def create_star(project: str, body: StarPayload, request: Request):
    if project not in PROJECTS:
        raise HTTPException(404)
    user = await asyncio.to_thread(storage.current, request)
    if not user:
        raise HTTPException(401, "Hãy đăng nhập để đánh dấu sao.")
    return await asyncio.to_thread(
        storage.add_star, user[0], project, body.label, body.input, body.output
    )


@app.delete("/api/{project}/stars/{star_id}")
async def remove_star(project: str, star_id: int, request: Request):
    if project not in PROJECTS:
        raise HTTPException(404)
    user = await asyncio.to_thread(storage.current, request)
    if not user:
        raise HTTPException(401, "Hãy đăng nhập.")
    return await asyncio.to_thread(storage.delete_star, user[0], project, star_id)


@lru_cache(maxsize=4)
def local(project):
    return create(project)


@app.api_route("/api/{project}/{action}", methods=["GET", "POST"])
async def forward(project: str, action: str, request: Request):
    allowed = {"GET": {"info", "health", "live", "search"}, "POST": {"predict"}}
    if project not in PROJECTS or action not in allowed[request.method]:
        raise HTTPException(404)
    path = "/api/" + project + "/" + action
    raw_body = await request.body()
    config = dict(
        method=request.method,
        params=request.query_params,
        content=raw_body,
        headers={"Content-Type": "application/json"},
    )
    t0 = time.perf_counter()
    try:
        if base := MODULE_URLS[project]:
            out = await request.app.state.http.request(url=base + path, **config)
        else:
            mod = await asyncio.to_thread(local, project)
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=mod), base_url="http://service"
            ) as client:
                out = await client.request(url=path, **config)

        if action == "predict" and out.status_code == 200 and not (
            project == "da4" and request.query_params.get("preview") == "1"
        ):
            latency_ms = (time.perf_counter() - t0) * 1000
            try:
                in_obj = json.loads(raw_body) if raw_body else {}
                out_obj = json.loads(out.content)
                user = await asyncio.to_thread(storage.current, request)
                if user:
                    await asyncio.to_thread(
                        storage.log_prediction,
                        project, user[1], user[0], in_obj, out_obj, latency_ms,
                    )
            except Exception:
                logging.exception("Failed to record %s prediction", project)
                raise HTTPException(503, "Không lưu được lịch sử. Hãy thử lại.")

        return Response(
            out.content,
            status_code=out.status_code,
            media_type="application/json",
            headers={"Cache-Control": out.headers.get("Cache-Control", "no-store")},
        )
    except (httpx.HTTPError, OSError, ImportError, RuntimeError):
        raise HTTPException(503, "Dịch vụ mô hình đang tạm ngừng.")


@app.get("/favicon.svg", include_in_schema=False)
def icon():
    return FileResponse(web / "favicon.svg")


@app.get("/", include_in_schema=False)
@app.get("/{tab}", include_in_schema=False)
def page(tab: str = ""):
    if tab and tab not in (*PROJECTS, "db", "cover"):
        raise HTTPException(404)
    return FileResponse(web / "index.html", headers={"Cache-Control": "no-cache"})
