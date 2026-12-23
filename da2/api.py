from pathlib import Path
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import Field, FiniteFloat
from common import Payload, load_model, read, info_response

root = Path(__file__).parent / "artifacts"
meta = read(root / "metadata.json")
keys = meta["feature_names"]
bounds = [meta["bounds"][key] for key in keys]
cases = [
    dict(id=c["id"], actual=c["actual"], x=[c["features"][key] for key in keys])
    for c in read(root / "cases.json")
]
router = APIRouter()
router.get("/info")(
    info_response(
        dict(
            name="Wisconsin",
            model="SVM RBF",
            keys=keys,
            bounds=bounds,
            cases=cases,
            metrics=meta["metrics"],
            best_params=meta.get("best_params", {}),
            support=meta.get("support", []),
        )
    )
)


class Cells(Payload):
    x: list[FiniteFloat] = Field(min_length=30, max_length=30, examples=[cases[0]["x"]])


@router.post("/predict")
def predict(body: Cells):
    if not all(lo <= v <= hi for (lo, hi), v in zip(bounds, body.x)):
        raise HTTPException(422, "Đặc trưng ngoài giới hạn của bộ mẫu.")
    m = load_model(root / "breast_cancer_svm.joblib", meta["model_sha256"])
    x = pd.DataFrame([body.x], columns=keys)
    label = int(m.predict(x)[0])
    probs = m.predict_proba(x)[0].tolist()
    decision_margin = round(float(m.decision_function(x)[0]), 4)

    scaler = m["scaler"]
    deviations = []
    for key, val, mu, sd in zip(keys, body.x, scaler.mean_, scaler.scale_):
        z = float((val - mu) / sd) if sd else 0.0
        deviations.append(
            {
                "name": key,
                "value": round(float(val), 4),
                "mean": round(float(mu), 4),
                "z": round(z, 3),
            }
        )
    deviations.sort(key=lambda d: abs(d["z"]), reverse=True)

    p_mal = probs[0]
    risk_level = "high" if p_mal >= 0.7 else "moderate" if p_mal >= 0.3 else "low"
    return dict(
        label=label,
        p=probs,
        diagnosis="malignant" if label == 0 else "benign",
        confidence=round(float(max(probs)), 6),
        decision_margin=decision_margin,
        risk_level=risk_level,
        top_features=deviations[:6],
    )
