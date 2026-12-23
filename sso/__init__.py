"""One first-party login session shared by the four HoangLab applications."""

import asyncio
import time
from collections import deque

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import Field

from common import Payload
import storage

router = APIRouter(tags=["SSO"])
recent = deque(maxlen=1500)


class Account(Payload):
    name: str = Field(pattern=r"^[A-Za-z0-9_.-]{3,32}$")
    password: str = Field(min_length=10, max_length=128)


class PasswordUpdate(Payload):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


@router.post("/api/login")
@router.post("/api/register")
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


@router.post("/api/change-password")
async def update_password(body: PasswordUpdate, request: Request):
    user = await asyncio.to_thread(storage.current, request)
    if not user:
        raise HTTPException(401, "Hãy đăng nhập để đổi mật khẩu.")
    return await asyncio.to_thread(
        storage.change_password, user[0], body.current_password, body.new_password
    )


@router.post("/api/logout")
def logout(request: Request, response: Response):
    return storage.logout(request, response)


@router.get("/api/session")
def session(request: Request):
    user = storage.current(request)
    return {
        "name": user[1] if user else None,
        "role": user[2] if user else None,
        "mode": "local",
        "db": storage.engine_info(),
    }


async def require_admin(request: Request):
    user = await asyncio.to_thread(storage.current, request)
    if not user or user[2] != "admin":
        raise HTTPException(403, "Chỉ tài khoản Admin mới có quyền truy cập Database.")
    return user
