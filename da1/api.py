from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import Field, FiniteFloat
from common import Payload, load_model, read, info_response

root = Path(__file__).parent
metrics = read(root / "iris.json")
SPECIES = ["Setosa", "Versicolor", "Virginica"]
CENTROIDS = [
    [5.006, 3.428, 1.462, 0.246],
    [5.936, 2.770, 4.260, 1.326],
    [6.588, 2.974, 5.552, 2.026],
]

router = APIRouter()
router.get("/info")(
    info_response(
        dict(
            name="Iris",
            model="SVM Linear",
            cv=metrics["cv"],
            accuracy=metrics["mean"],
            count=150,
            centroids=CENTROIDS,
        )
    )
)


class Flower(Payload):
    x: list[FiniteFloat] = Field(
        min_length=4, max_length=4, examples=[[5.1, 3.5, 1.4, 0.2]]
    )


@router.post("/predict")
def predict(body: Flower):
    if not all(0.1 <= x <= u for x, u in zip(body.x, [10, 6, 9, 4])):
        raise HTTPException(422, "Kiểm tra số đo theo cm.")
    m = load_model(root / "model.joblib")
    label = int(m.predict([body.x])[0])
    probs = m.predict_proba([body.x])[0].tolist()
    sorted_p = sorted(probs, reverse=True)
    decision_scores = [round(float(v), 4) for v in m.decision_function([body.x])[0].tolist()]
    distances = [
        round(sum((a - b) ** 2 for a, b in zip(body.x, c)) ** 0.5, 3)
        for c in CENTROIDS
    ]
    return dict(
        label=label,
        p=probs,
        species=SPECIES[label],
        confidence=round(float(max(probs)), 6),
        margin=round(float(sorted_p[0] - sorted_p[1]), 6),
        decision_scores=decision_scores,
        centroid_distances=distances,
    )
