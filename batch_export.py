"""External batch export utility for HoangLab: generates CSV & JSON model outputs outside the web UI."""

import csv
import json
from pathlib import Path
from fastapi.testclient import TestClient
from gateway import app

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "exports"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    summary = {}
    with TestClient(app, headers={"X-HoangLab-Request": "1"}) as client:
        # 1. DA1 Iris batch export
        iris_samples = [
            ("Setosa sample", [5.1, 3.5, 1.4, 0.2]),
            ("Versicolor sample", [6.4, 3.2, 4.5, 1.5]),
            ("Virginica sample", [6.3, 3.3, 6.0, 2.5]),
            ("Boundary sample", [5.9, 3.0, 4.8, 1.8]),
        ]
        iris_rows = []
        for name, x in iris_samples:
            res = client.post("/api/da1/predict", json={"x": x}).json()
            iris_rows.append(
                {
                    "sample": name,
                    "sepal_len": x[0],
                    "sepal_wid": x[1],
                    "petal_len": x[2],
                    "petal_wid": x[3],
                    "predicted_species": res["species"],
                    "confidence": round(res["confidence"], 4),
                    "margin": round(res["margin"], 4),
                }
            )
        _write_csv(OUT / "da1_iris_predictions.csv", iris_rows)
        summary["da1"] = iris_rows

        # 2. DA2 Wisconsin batch export (first 15 holdout cases + missed #73 + false_alarm #541)
        info2 = client.get("/api/da2/info").json()
        cases_by_id = {c["id"]: c for c in info2["cases"]}
        picked_ids = [73, 541] + [c["id"] for c in info2["cases"][:15] if c["id"] not in (73, 541)]
        cell_rows = []
        for cid in picked_ids:
            c = cases_by_id[cid]
            res = client.post("/api/da2/predict", json={"x": c["x"]}).json()
            cell_rows.append(
                {
                    "case_id": cid,
                    "actual": "malignant" if c["actual"] == 0 else "benign",
                    "predicted": res["diagnosis"],
                    "correct": c["actual"] == res["label"],
                    "p_malignant": round(res["p"][0], 4),
                    "p_benign": round(res["p"][1], 4),
                    "decision_margin": res["decision_margin"],
                    "top_feature": res["top_features"][0]["name"],
                    "top_z": res["top_features"][0]["z"],
                }
            )
        _write_csv(OUT / "da2_wisconsin_predictions.csv", cell_rows)
        summary["da2"] = cell_rows

        # 3. DA3 AirScope batch export across all 12 stations at hour 74
        info3 = client.get("/api/da3/info").json()
        air_rows = []
        for idx, station_name in enumerate(info3["names"]):
            res = client.post("/api/da3/predict", json={"station": idx, "hour": 74}).json()
            air_rows.append(
                {
                    "station": station_name,
                    "hour_index": 74,
                    "current_pm25": res.get("current"),
                    "forecast_pm25": res.get("forecast"),
                    "delta": res.get("delta"),
                    "aqi_band": res.get("aqi_band"),
                    "rf": res.get("models", {}).get("Random Forest"),
                    "hgb": res.get("models", {}).get("HistGradientBoosting"),
                }
            )
        _write_csv(OUT / "da3_airscope_stations.csv", air_rows)
        summary["da3"] = air_rows

        # 4. DA4 MovieMatch batch export for benchmark titles
        movie_rows = []
        for mid in [1, 2571, 318, 296]:
            res = client.post("/api/da4/predict", json={"id": mid, "limit": 5}).json()
            src_title = res["movie"][1]
            for rank, item in enumerate(res["items"], 1):
                movie_rows.append(
                    {
                        "source_id": mid,
                        "source_title": src_title,
                        "rank": rank,
                        "rec_id": item[0],
                        "rec_title": item[1],
                        "genres": item[2],
                        "similarity_score": round(item[5], 4),
                        "common_raters": item[6],
                    }
                )
        _write_csv(OUT / "da4_moviematch_top5.csv", movie_rows)
        summary["da4"] = movie_rows

    (OUT / "hoanglab_batch_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Exported external results to {OUT}")


def _write_csv(path: Path, rows: list[dict]):
    if not rows:
        return
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    main()
