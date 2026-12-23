"""Compile rated titles and pre-ranked graph to a read-only indexed database."""

import sqlite3, csv, os
from pathlib import Path
from contextlib import closing

root = Path(__file__).resolve().parent / "results"


def make():
    tmp = root / "catalog.tmp"
    tmp.unlink(missing_ok=True)
    with closing(sqlite3.connect(tmp)) as db, db:
        db.executescript("""
        CREATE TABLE movie (id INTEGER PRIMARY KEY,title TEXT,genres TEXT,mean REAL,n INTEGER,normalized TEXT);
        CREATE TABLE neighbor (src INTEGER,rank INTEGER,dst INTEGER,score REAL,n INTEGER,PRIMARY KEY(src,rank)) WITHOUT ROWID;
        """)
        with open(root / "movies_ready.csv", encoding="utf8") as f:
            reader = csv.reader(f)
            next(reader)
            db.executemany(
                "INSERT INTO movie VALUES(?,?,?,?,?,?)",
                ((i, t, g, a or None, n, t.lower()) for i, t, g, a, n in reader),
            )
        with open(root / "similarities_ready.csv", encoding="utf8") as f:
            reader = csv.reader(f)
            next(reader)
            db.executemany(
                "INSERT INTO neighbor VALUES(?,?,?,?,?)",
                ((i, r, j, s, n) for i, j, s, n, raw, r in reader),
            )
        db.execute("CREATE INDEX popularity ON movie(n DESC,mean DESC,id)")
        assert db.execute("pragma integrity_check").fetchone()[0] == "ok"
    os.replace(tmp, root / "catalog.sqlite")


if __name__ == "__main__":
    make()
