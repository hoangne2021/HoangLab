"""Reproduce the cross-project summaries in the final essay without a network connection."""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]


def data(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def rows(path):
    with (ROOT / path).open(encoding="utf-8-sig", newline="") as file:
        yield from csv.DictReader(file)


folds = [round(score * 30) for score in data("da1/iris.json")["cv"]]
print("DA1", folds, sum(folds), "/", 150)
holdout = list(rows("da2/artifacts/holdout.csv"))
print("DA2", Counter((r["actual"], r["predicted"]) for r in holdout))
print("DA2 errors", [(r["index"], round(float(r["p_malignant"]), 4))
                     for r in holdout if r["actual"] != r["predicted"]])
metrics = data("da3/artifacts/metrics.json")["test"]
print("DA3 RMSE reduction", 1 - metrics["Stacking"]["rmse"] / metrics["Persistence"]["rmse"])
replay = data("da3/artifacts/replay.json")
pairs = defaultdict(list)
for now, later in zip(replay, replay[1:]):
    for current, forecast, actual in zip(now[1], now[2], later[1]):
        if None not in (current, forecast, actual):
            change = abs(actual - current)
            pairs[change >= 20].append((change, abs(forecast - actual)))
for key, values in sorted(pairs.items()):
    print("DA3 replay |change| >= 20:", key, len(values), "MAE baseline, model", *map(mean, zip(*values)))
scores = defaultdict(lambda: defaultdict(list))
for row in rows("da4/results/evaluation_cases.csv"):
    scores[row["method"]][row["userId"]].append(int(row["hit_rate"]))
for method, users in scores.items():
    print("DA4", method, len(users), "macro", mean(map(mean, users.values())),
          "micro", mean(v for values in users.values() for v in values))
deltas = [mean(hits) - mean(scores["Popular"][u]) for u, hits in scores["MovieMatch"].items()]
print("DA4 MovieMatch better / equal / worse", Counter((d > 0) - (d < 0) for d in deltas))
