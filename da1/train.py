"""Fit the Iris linear SVM. Cross-validation evaluates unseen folds."""

import json
import joblib
from pathlib import Path
from sklearn.datasets import load_iris
from sklearn.svm import SVC
from sklearn.model_selection import StratifiedKFold, cross_val_score

x, y = load_iris(return_X_y=True)
m = SVC(kernel="linear", probability=True, random_state=42)
scores = cross_val_score(m, x, y, cv=StratifiedKFold(5, shuffle=True, random_state=42))
m.fit(x, y)

root = Path(__file__).resolve().parent
joblib.dump(m, root / "model.joblib")
raw = dict(
    w=m.coef_.tolist(),
    b=m.intercept_.tolist(),
    A=m.probA_.tolist(),
    B=m.probB_.tolist(),
    cv=scores.tolist(),
    mean=float(scores.mean()),
)
(root / "iris.json").write_text(json.dumps(raw))
print("CV", raw["mean"])
