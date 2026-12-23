from pathlib import Path
from contextlib import closing
from functools import lru_cache
import sqlite3, os
from fastapi import APIRouter, Query, HTTPException
from pydantic import Field
from common import Payload, read, info_response

root = Path(__file__).resolve().parent / "results"
router = APIRouter()
dbpath = Path(os.getenv("DA4_CATALOG", root / "catalog.sqlite")).resolve()
router.get("/info")(
    info_response(
        dict(
            name="MovieMatch",
            model="Item-based kNN",
            metrics=read(root / "metrics.json"),
        )
    )
)


def connect():
    return closing(sqlite3.connect(dbpath.as_uri() + "?mode=ro", uri=True))


@router.get("/search")
def search(q: str = Query(min_length=1, max_length=100)):
    term = q.lower().strip()
    if not term:
        raise HTTPException(422, "Cần nhập tên phim.")
    with connect() as db:
        return db.execute(
            "SELECT id,title,genres,mean,n FROM movie WHERE instr(normalized,?)>0 ORDER BY n DESC,mean DESC,id LIMIT 12",
            (term,),
        ).fetchall()


class Movie(Payload):
    id: int = Field(ge=1, le=999999)
    limit: int = Field(ge=1, le=20, default=10)


def _genres(raw: str | None) -> set[str]:
    if not raw:
        return set()
    return {g for g in raw.split("|") if g and g != "(no genres listed)"}


@lru_cache(maxsize=512)
def neighbors(mid, limit):
    with connect() as db:
        movie = db.execute(
            "SELECT id,title,genres,mean,n FROM movie WHERE id=?", (mid,)
        ).fetchone()
        if movie is None:
            raise HTTPException(404, "Không tìm thấy phim.")
        items = db.execute(
            """SELECT m.id,m.title,m.genres,m.mean,m.n,g.score,g.n
          FROM neighbor g JOIN movie m ON g.dst=m.id WHERE g.src=? ORDER BY g.rank LIMIT ?""",
            (mid, limit),
        ).fetchall()

    src_genres = _genres(movie[2])
    shared_genres = []
    for item in items:
        overlap = sorted(src_genres & _genres(item[2]))
        shared_genres.append({"id": item[0], "genres": overlap})

    analytics = {
        "source_genres": sorted(src_genres),
        "avg_similarity": round(sum(it[5] for it in items) / len(items), 4) if items else 0,
        "max_common_raters": max((it[6] for it in items), default=0),
        "avg_rec_rating": round(
            sum(it[3] for it in items if it[3] is not None) / max(1, sum(1 for it in items if it[3] is not None)),
            2,
        )
        if items
        else 0,
        "shared_genres": shared_genres,
    }
    return dict(movie=movie, items=items, analytics=analytics)


@router.post("/predict")
def predict(body: Movie):
    return neighbors(body.id, body.limit)
