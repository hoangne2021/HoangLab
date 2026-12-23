"""Validated model contracts. No inputs or personal identifiers in the model logs."""

from functools import lru_cache
from hashlib import sha256
from pathlib import Path
import json
from fastapi import Response
from pydantic import BaseModel, ConfigDict


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


@lru_cache(maxsize=4)
def load_model(path, expected=None):
    import joblib

    if expected and sha256(path.read_bytes()).hexdigest() != expected:
        raise RuntimeError("Model checksum mismatch. Rebuild the artifact.")
    return joblib.load(path)


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


def info_response(data):
    payload = json.dumps(
        data, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode()

    def get_info():
        return Response(
            payload,
            media_type="application/json",
            headers={"Cache-Control": "public, max-age=300"},
        )

    return get_info
