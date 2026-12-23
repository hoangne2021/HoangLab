"""One model per process. No routes for training or updating model files."""

import os
from importlib import import_module
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError

PROJECTS = ("da1", "da2", "da3", "da4")


def create(project):
    if project not in PROJECTS:
        raise ValueError("Invalid project")
    api = FastAPI(title=f"HoangLab · {project.upper()}", version="1.0")
    name = "/api/" + project
    api.include_router(import_module(project + ".api").router, prefix=name)

    @api.get(name + "/health")
    def health():
        return {"ok": True, "module": project}

    @api.exception_handler(RequestValidationError)
    async def invalid(req, exc):
        return JSONResponse(
            {"error": "Dữ liệu không đúng định dạng. Kiểm tra lại các trường."},
            status_code=422,
        )

    return api


def create_app():
    return create(os.environ["MODULE"])
