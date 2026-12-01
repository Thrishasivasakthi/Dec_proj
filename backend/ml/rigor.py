"""Model rigor: compare the deployed XGBoost against simple baselines on the
same held-out test split.

Everything is evaluated out-of-sample:
  * majority  - constant prediction = train base rate (AUC is 0.5 by
                definition; PR-AUC equals the test base rate)
  * logistic  - class-weighted logistic regression fit on the train split
                once, then cached
  * xgboost   - the raw saved model
  * calibrated - the isotonic-calibrated risk (ranking is unchanged because
                isotonic is monotonic; Brier improves — that is the point)

Honest framing lives in `notes`: calibration fixes probabilities, not ranking.
"""

from __future__ import annotations

import threading

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from backend.ml import features as F

_ctx: dict = {}
_lock = threading.Lock()

NOTES = [
    "All numbers are out-of-sample on the held-out test split (20% of patients).",
    "No hyperparameter tuning was done to inflate AUC — the XGBoost uses fixed "
    "conservative params (depth 4, lr 0.05, 400 trees).",
    "Isotonic calibration changes the probability scale, not the ranking: AUC is "
    "essentially identical, Brier score improves.",
    "PR-AUC must be read against the base rate (a classifier that flags nobody "
    "scores PR-AUC = base rate).",
    "Logistic regression is fit once on the train split with class_weight="
    "'balanced' and cached for the process lifetime.",
]


def _build() -> dict:
    if _ctx:
        return _ctx
    with _lock:
        if _ctx:
            return _ctx

        raw = F.load_raw()
        df = F.prepare(raw)
        X = F.build_features(df)
        parts = F.patient_split(df)
        y = df["y"].to_numpy()

        train_m = df["patient_nbr"].isin(parts["train"]).to_numpy()
        test_m = df["patient_nbr"].isin(parts["test"]).to_numpy()
        y_tr, y_te = y[train_m], y[test_m]

        model = joblib.load(F.REPO_ROOT / "artifacts" / "model.joblib")
        calibrator = joblib.load(F.REPO_ROOT / "artifacts" / "calibrator.joblib")

        base_rate = float(y_tr.mean())
        xgb_raw = model.predict_proba(X[test_m])[:, 1]
        xgb_cal = calibrator.predict(xgb_raw)

        lr = LogisticRegression(max_iter=1000, class_weight="balanced", n_jobs=-1)
        lr.fit(X[train_m], y_tr)
        lr_prob = lr.predict_proba(X[test_m])[:, 1]

        def row(name: str, prob: np.ndarray, note: str) -> dict:
            return {
                "name": name,
                "roc_auc": float(roc_auc_score(y_te, prob)),
                "pr_auc": float(average_precision_score(y_te, prob)),
                "brier": float(brier_score_loss(y_te, prob)),
                "note": note,
            }

        rows = [
            row("Majority baseline", np.full_like(xgb_raw, base_rate),
                "constant = train base rate"),
            row("Logistic regression", lr_prob,
                "linear, class-weighted — what a simple baseline gets"),
            row("XGBoost (raw)", xgb_raw,
                "the saved model, uncalibrated probabilities"),
            row("XGBoost + isotonic", xgb_cal,
                "same ranking, calibrated probabilities"),
        ]

        _ctx.update(
            rows=rows,
            base_rate=base_rate,
            n_test=int(test_m.sum()),
            n_train=int(train_m.sum()),
            notes=NOTES,
        )
        return _ctx


def rigor() -> dict:
    try:
        return dict(_build())
    except Exception as exc:                  # degrade, never 500 the UI
        return {
            "rows": [], "base_rate": None, "n_test": 0, "n_train": 0,
            "notes": [f"comparison unavailable: {exc}"],
        }


def warm() -> None:
    try:
        _build()
    except Exception:                          # never block startup
        pass
