from datetime import datetime, timedelta, timezone
from pathlib import Path
import asyncio, httpx, numpy as np
from fastapi import APIRouter, HTTPException, Query
from pydantic import Field, FiniteFloat
from common import read, load_model, Payload, info_response
from .app.features import STATIONS, FIELDS, build, predict_all

ar = Path(__file__).parent / "artifacts"
meta = read(ar / "metrics.json")
raw = read(ar / "sample.json")
router = APIRouter()
MODEL_NAMES = ["Random Forest", "Extra Trees", "HistGradientBoosting", "Voting", "Stacking"]


def model():
    return load_model(ar / "model.joblib", meta["model_sha256"])


def data(rows):
    return np.array([v for t, v in rows], dtype=float), [
        datetime.fromisoformat(t) for t, v in rows
    ]


def aqi_band(pm: float) -> str:
    if pm <= 35:
        return "good"
    if pm <= 75:
        return "moderate"
    if pm <= 115:
        return "sensitive"
    if pm <= 150:
        return "unhealthy"
    if pm <= 250:
        return "very_unhealthy"
    return "hazardous"


def as_rows(rows):
    m = model()
    a, ts = data(rows)
    x = build(a, ts)
    valid = np.isfinite(x).all(2) & np.isfinite(a[24:, :, 0])
    out = np.full(valid.shape, np.nan)
    if valid.any():
        out[valid] = predict_all(m, x[valid])[:, m["index"]]
    return [
        [
            t,
            [c[0] for c in values],
            [round(float(f), 4) if np.isfinite(f) else None for f in preds],
        ]
        for (t, values), preds in zip(rows[24:], out)
    ]


def prepare():
    (ar / "replay.json").write_text(
        __import__("json").dumps(as_rows(raw), allow_nan=False)
    )


if __name__ == "__main__":
    prepare()
else:
    router.get("/info")(
        info_response(
            dict(
                name="AirScope",
                model=meta["selected"],
                names=STATIONS,
                rows=read(ar / "replay.json"),
                test=meta["test"],
                validation=meta.get("validation", {}),
                importance=meta.get("importance", {}),
            )
        )
    )


class Scenario(Payload):
    station: int = Field(ge=0, le=11)
    hour: int = Field(ge=0, le=167)
    value: FiniteFloat | None = Field(default=None, ge=0, le=1000)


@router.post("/predict")
def forecast(body: Scenario):
    i, h = body.station, body.hour + 24
    a, t = data(raw[max(0, h - 27) : h + 1])
    if body.value is not None:
        a[-1, i, 0] = body.value
    x = build(a, t)[-1, i, :]
    if not np.isfinite(x).all() or not np.isfinite(a[-1, i, 0]):
        return {"forecast": None}
    m = model()
    preds = predict_all(m, x[None, :])[0]
    val = round(float(preds[m["index"]]), 4)
    current = round(float(a[-1, i, 0]), 4)
    window = a[-24:, i, 0]
    finite_w = window[np.isfinite(window)]
    return {
        "forecast": val,
        "current": current,
        "delta": round(val - current, 4),
        "aqi_band": aqi_band(val),
        "models": {
            name: round(float(v), 2) for name, v in zip(MODEL_NAMES, preds)
        },
        "window_stats": {
            "station": STATIONS[i],
            "min": round(float(finite_w.min()), 2) if finite_w.size else None,
            "max": round(float(finite_w.max()), 2) if finite_w.size else None,
            "mean": round(float(finite_w.mean()), 2) if finite_w.size else None,
        },
    }


def from_events(events):
    rows = []
    last = None
    for e in events:
        dt = datetime.fromisoformat(e["source_datetime"]).astimezone(
            timezone(timedelta(hours=8))
        )
        if last and (
            last[0] != e["session_id"]
            or last[1] + 1 != e["sequence"]
            or dt - last[2] != timedelta(hours=1)
            or last[3] != e.get("cycle")
        ):
            rows = []
        last = (e["session_id"], e["sequence"], dt, e.get("cycle"))
        obs = {o["station"]: o for o in e["observations"]}
        rows.append(
            [
                dt.isoformat(),
                [[obs.get(s, {}).get(k) for k in FIELDS] for s in STATIONS],
            ]
        )
    if len(rows) < 25:
        raise ValueError("warmup")
    return as_rows(rows)[-49:]


@router.get("/live")
async def live(station: int = Query(ge=0, le=11)):
    url = "https://beijing-observation-simulator.onrender.com/api/v1/live"
    try:
        async with httpx.AsyncClient(timeout=4) as client:
            latest = (
                (await client.get(url)).raise_for_status().json()["current_sequence"]
            )
            events = (
                (
                    await client.get(
                        url + "/events",
                        params={"after_sequence": max(latest - 76, -1), "limit": 100},
                    )
                )
                .raise_for_status()
                .json()["events"]
            )
        return await asyncio.to_thread(from_events, events)
    except (httpx.HTTPError, KeyError, ValueError, TypeError) as error:
        raise HTTPException(
            503,
            "Nguồn phát chưa đủ 25 giờ hoặc không phản hồi. Bạn có thể chuyển sang Phát lại.",
        ) from error
