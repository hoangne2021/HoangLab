"""Tạo mô hình item-item và đánh giá trên người dùng độc lập."""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from sklearn.neighbors import NearestNeighbors

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "ml-latest-small"
OUT = ROOT / "results"
MIN_RATINGS, MIN_COMMON, FULL_WEIGHT, CANDIDATES, TOP = 10, 3, 10, 60, 20
SEED = 42


def fit(ratings):
    # Lọc phim trước khi tính trung bình của từng người, theo mục 8.2.
    f = ratings[ratings.groupby("movieId").rating.transform("size") >= MIN_RATINGS]
    x = f.rating - f.groupby("userId").rating.transform("mean")
    i, ids = pd.factorize(f.movieId, sort=True)
    u, users = pd.factorize(f.userId, sort=True)
    shape = len(ids), len(users)
    a = csr_matrix((x.to_numpy(), (i, u)), shape=shape)
    # Giữ mặt nạ riêng vì độ lệch bằng 0 vẫn là một đánh giá có thật.
    mask = csr_matrix((np.ones(len(i), dtype=np.int32), (i, u)), shape=shape)
    shared = (mask @ mask.T).toarray()
    knn = NearestNeighbors(
        metric="cosine", algorithm="brute", n_neighbors=min(len(ids), CANDIDATES + 1)
    ).fit(a)
    distances, indices = knn.kneighbors(a)
    rows = []
    for p, movie in enumerate(ids):
        candidates = []
        for q, dist in zip(indices[p], distances[p]):
            n, raw = int(shared[p, q]), float(1 - dist)
            if p == q or n < MIN_COMMON or not np.isfinite(raw) or raw <= 0:
                continue
            score = raw * min(n / FULL_WEIGHT, 1)
            candidates.append((int(ids[q]), score, n, raw))
        candidates.sort(key=lambda v: (-v[1], -v[2], v[0]))
        for rank, values in enumerate(candidates[:TOP], 1):
            rows.append((movie, *values, rank))
    graph = pd.DataFrame(
        rows,
        columns=[
            "movie_id",
            "similar_movie_id",
            "similarity",
            "common_raters",
            "raw_similarity",
            "rank",
        ],
    )
    return graph, {
        "eligible": len(ids),
        "ratings_kept": len(f),
        "users_kept": len(users),
        "with_results": int(graph.movie_id.nunique()),
        "edges": len(graph),
        "full_lists": int((graph["rank"] == TOP).sum()),
    }


def evaluate(ratings):
    test_users = np.random.default_rng(SEED).permutation(
        sorted(ratings.userId.unique())
    )[:122]
    test_mask = ratings.userId.isin(test_users)
    train, test = ratings[~test_mask], ratings[test_mask]
    graph, stats = fit(train)
    recs = graph.groupby("movie_id").similar_movie_id.agg(list).to_dict()
    counts = train.groupby("movieId").size().sort_values(ascending=False, kind="stable")
    popular = counts[counts >= MIN_RATINGS].index[:11].tolist()
    cases = []
    reached = {"MovieMatch": set(), "Popular": set()}
    for user, history in test[test.rating >= 4].groupby("userId"):
        likes = set(history.movieId)
        if len(likes) < 2:
            continue
        for seed in sorted(likes.intersection(recs)):
            target = likes - {seed}
            top_pop = [m for m in popular if m != seed][:10]
            for method, top in [("MovieMatch", recs[seed][:10]), ("Popular", top_pop)]:
                reached[method].update(top)
                hits = len(target.intersection(top))
                cases.append(
                    (
                        user,
                        seed,
                        method,
                        len(target),
                        hits,
                        hits / 10,
                        hits / len(target),
                        int(hits > 0),
                    )
                )
    cases = pd.DataFrame(
        cases,
        columns=[
            "userId",
            "seed",
            "method",
            "targets",
            "hits",
            "precision",
            "recall",
            "hit_rate",
        ],
    )
    cases.to_csv(OUT / "evaluation_cases.csv", index=False)
    per_user = cases.groupby(["method", "userId"])[
        ["precision", "recall", "hit_rate"]
    ].mean()
    return {
        "training_users": train.userId.nunique(),
        "training_ratings": len(train),
        "test_users": len(test_users),
        "test_ratings": len(test),
        "evaluated": cases.userId.nunique(),
        "queries": len(cases) // 2,
        "seed": SEED,
        "k": 10,
        "train_model": stats,
        "distinct_recommended": {k: len(v) for k, v in reached.items()},
        "metrics": per_user.groupby(level=0).mean().to_dict("index"),
    }


def main():
    OUT.mkdir(exist_ok=True)
    r = pd.read_csv(DATA / "ratings.csv")
    movies = pd.read_csv(DATA / "movies.csv").rename(columns={"movieId": "movie_id"})
    assert (
        not movies.movie_id.duplicated().any()
        and not r.duplicated(["movieId", "userId"]).any()
    )
    assert not r.isna().any().any() and r.rating.between(0.5, 5).all()
    assert r.movieId.isin(movies.movie_id).all()
    stats = r.groupby("movieId").rating.agg(average_rating="mean", rating_count="size")
    movies = movies.join(stats, on="movie_id")
    movies.rating_count = movies.rating_count.fillna(0).astype(int)
    movies.average_rating = movies.average_rating.round(4)
    movies.to_csv(OUT / "movies_ready.csv", index=False)
    evaluation = evaluate(r)
    graph, report = fit(r)
    graph.to_csv(OUT / "similarities_ready.csv", index=False, float_format="%.12g")
    # 10 phim, 10 kết quả đầu mỗi phim, kèm thông tin để kiểm tra định tính.
    examples = [1, 2571, 260, 318, 296, 356, 593, 364, 1721, 1198]
    audit = graph[graph.movie_id.isin(examples) & (graph["rank"] <= 10)].copy()
    m = movies.set_index("movie_id")
    audit["source"] = audit.movie_id.map(m.title)
    audit["target"] = audit.similar_movie_id.map(m.title)
    genres = m.genres.map(lambda s: set(s.split("|")) - {"(no genres listed)"})
    audit["shared_genre"] = [
        bool(genres[a] & genres[b])
        for a, b in zip(audit.movie_id, audit.similar_movie_id)
    ]
    audit.to_csv(OUT / "sample_top10.csv", index=False, encoding="utf-8-sig")
    report.update(
        movies=len(movies),
        ratings=len(r),
        users=r.userId.nunique(),
        tags=len(pd.read_csv(DATA / "tags.csv")),
        no_rating=int((movies.rating_count == 0).sum()),
        genre_matches=int(audit.shared_genre.sum()),
        evaluation=evaluation,
    )
    out = json.dumps(report, indent=2, default=int)
    (OUT / "metrics.json").write_text(out, encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main()
