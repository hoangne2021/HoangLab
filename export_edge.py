"""Generate compact inference bundles from trusted, locally trained artifacts."""

import sys, csv, json, io, base64, struct, gzip, shutil
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "export"
out.mkdir(exist_ok=True, parents=True)


def write(name, obj):
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (out / name).write_text(data)


def js(name, data):
    b64 = base64.b64encode(gzip.compress(data, compresslevel=6, mtime=0)).decode()
    (out / name).write_text("export default '" + b64 + "'\n")


def movies():
    results = root / "da4/results"
    graph = defaultdict(list)
    with open(results / "similarities_ready.csv") as f:
        for e in csv.DictReader(f):
            graph[e["movie_id"]].append(
                [
                    int(e["similar_movie_id"]),
                    float(e["similarity"]),
                    int(e["common_raters"]),
                ]
            )
    with open(results / "movies_ready.csv") as f:
        movies = [
            [int(i), t, g, float(a) if a else None, int(n)]
            for i, t, g, a, n in list(csv.reader(f))[1:]
        ]
    movies.sort(key=lambda r: (-r[4], -(r[3] or 0), r[0]))
    js(
        "movie.mjs",
        json.dumps([movies, graph], ensure_ascii=False, separators=(",", ":")).encode(),
    )
    shutil.copy(results / "metrics.json", out / "movie.json")


def air():
    import joblib, numpy as np
    from datetime import datetime
    from da3.app.features import build, predict_all

    ar = root / "da3/artifacts"
    m = joblib.load(ar / "model.joblib")
    history = json.loads((ar / "sample.json").read_text())
    data = np.array([v for t, v in history], dtype=float)
    X = build(data, [datetime.fromisoformat(t) for t, v in history])
    ok = np.isfinite(X).all(2) & np.isfinite(data[24:, :, 0])
    preds = np.full(ok.shape, np.nan)
    preds[ok] = predict_all(m, X[ok])[:, m["index"]]
    write(
        "replay.json",
        [
            [t, [s[0] for s in v], [round(y, 4) if np.isfinite(y) else None for y in p]]
            for (t, v), p in zip(history[24:], preds)
        ],
    )
    # Preorder tree nodes [feature or 255 for leaf, right jump, threshold or leaf value].
    # In a non-leaf the left child is always the next record.
    raw = io.BytesIO()
    forest = []

    def append(nodes):
        forest.append(raw.tell() // 11)
        for ix, (feature, left, right, value) in enumerate(nodes):
            leaf = left < 0
            assert leaf or left == ix + 1
            raw.write(
                struct.pack(
                    "<BHd", 255 if leaf else feature, 0 if leaf else right - ix, value
                )
            )

    rf, et, hgb = m["base"]
    for f in (rf, et):
        for est in f.estimators_:
            t = est.tree_
            append(
                zip(
                    t.feature,
                    t.children_left,
                    t.children_right,
                    np.where(t.children_left < 0, t.value[:, 0, 0], t.threshold),
                )
            )
    for p in hgb._predictors:
        append(
            (
                int(n["feature_idx"]),
                -1 if n["is_leaf"] else int(n["left"]),
                int(n["right"]),
                float(n["value"] if n["is_leaf"] else n["num_threshold"]),
            )
            for n in p[0].nodes
        )
    write(
        "trees.json",
        dict(
            roots=forest,
            n1=len(rf.estimators_),
            n2=len(et.estimators_),
            bias=float(hgb._baseline_prediction[0, 0]),
            coef=m["meta"].coef_.tolist(),
            intercept=float(m["meta"].intercept_),
            index=m["index"],
        ),
    )
    js("forest.mjs", raw.getvalue())
    shutil.copy(ar / "metrics.json", out / "air.json")
    shutil.copy(ar / "sample.json", out / "raw.json")


def iris():
    shutil.copy(root / "da1/iris.json", out / "iris.json")


def cells():
    for name in ["parameters", "metadata", "cases"]:
        shutil.copy(root / "da2/artifacts" / f"{name}.json", out / f"{name}.json")


for name, fn in dict(da1=iris, da2=cells, da3=air, da4=movies).items():
    if len(sys.argv) < 3 or name in sys.argv[2:]:
        fn()
