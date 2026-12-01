"""What-if re-scoring: re-run the REAL saved model + isotonic calibrator on a
modified copy of the patient's feature row.

Scope rule (matches the spec's modifiable concepts): only the three
modifiable concepts can be changed —
    Medication complexity  (num_medications, insulin, change)
    Follow-up access       (number_outpatient)
    Discharge setting      (discharge_disposition_id)
Everything else (demographics, prior use, stay severity, admission context)
is locked to the recorded values: fixed context stays fixed.

Honest label everywhere: this is a model re-score of a hypothetical record,
NOT a causal claim. Isotonic calibration makes the risk move in steps.
"""

from __future__ import annotations

import threading

import joblib
import pandas as pd

from backend.ml import features as F
from backend.ml import lookalike

# knob metadata consumed by the UI (label, bounds, options)
KNOBS: list[dict] = [
    {
        "feature": "num_medications", "concept": "Medication complexity",
        "label": "Medications at discharge", "kind": "int",
        "min": 0, "max": 25, "step": 1, "unit": "drugs",
    },
    {
        "feature": "insulin", "concept": "Medication complexity",
        "label": "Insulin regimen", "kind": "choice",
        "options": ["No", "Steady", "Up", "Down"],
    },
    {
        "feature": "change", "concept": "Medication complexity",
        "label": "Regimen change recorded", "kind": "choice",
        "options": ["Ch", "No"],
    },
    {
        "feature": "number_outpatient", "concept": "Follow-up access",
        "label": "Outpatient visits before admission", "kind": "int",
        "min": 0, "max": 10, "step": 1, "unit": "visits",
    },
    {
        "feature": "discharge_disposition_id", "concept": "Discharge setting",
        "label": "Discharge destination (code)", "kind": "disposition",
        # only code 1 has a verified label in this dataset (see language/slots)
        "label_map": {1: "home"},
    },
]

_INT_LIMITS = {k["feature"]: (k["min"], k["max"]) for k in KNOBS if k["kind"] == "int"}
_CHOICES = {k["feature"]: set(k["options"]) for k in KNOBS if k["kind"] == "choice"}
_MODIFIABLE_CONCEPTS = {k["concept"] for k in KNOBS}

_ctx: dict = {}
_lock = threading.Lock()


def _ensure() -> dict:
    """Warm: feature frame (shared with lookalike) + model + calibrator."""
    if _ctx:
        return _ctx
    with _lock:
        if _ctx:
            return _ctx
        base = lookalike._build()          # df + X, cached process-wide
        model = joblib.load(F.REPO_ROOT / "artifacts" / "model.joblib")
        calibrator = joblib.load(F.REPO_ROOT / "artifacts" / "calibrator.joblib")
        _ctx.update(
            df=base["df"], X=base["X"], model=model, calibrator=calibrator,
            feature_names=base["feature_names"],
        )
        return _ctx


def _score_row(ctx: dict, row: pd.DataFrame) -> tuple[float, float]:
    raw = float(ctx["model"].predict_proba(row)[:, 1][0])
    cal = float(ctx["calibrator"].predict([raw])[0])
    return raw, cal


def _disposition_options(ctx: dict, current: int) -> list[dict]:
    """Codes that actually exist as one-hot columns, labelled honestly."""
    opts = []
    for col in ctx["feature_names"]:
        if col.startswith("discharge_disposition_id__"):
            code = int(col.split("__", 1)[1])
            label = "home" if code == 1 else None
            opts.append({
                "value": code,
                "label": f"{label} (code {code})" if label else f"code {code}",
                "verified_label": bool(label),
            })
    opts.sort(key=lambda o: o["value"])
    _ = current
    return opts


def describe(patient_nbr: int) -> dict:
    """Baseline row + knob metadata (current values, ranges, options)."""
    ctx = _ensure()
    mask = ctx["df"]["patient_nbr"].to_numpy() == patient_nbr
    if not mask.any():
        raise KeyError(patient_nbr)
    idx = ctx["df"].index[mask][0]
    row = ctx["X"].loc[[idx]]
    raw, cal = _score_row(ctx, row)

    knobs = []
    for k in KNOBS:
        item = dict(k)
        f = k["feature"]
        if k["kind"] == "disposition":
            current = int(ctx["df"].loc[idx, f])
            item["options"] = _disposition_options(ctx, current)
            item["current"] = current
        elif k["kind"] == "choice":
            item["current"] = str(ctx["df"].loc[idx, f])
        else:
            item["current"] = float(ctx["df"].loc[idx, f])
        knobs.append(item)

    return {
        "patient_nbr": int(patient_nbr),
        "baseline": {"risk_raw": raw, "risk": cal},
        "knobs": knobs,
        "locked_concepts": [
            "Prior use", "Demographics", "Stay severity", "Admission context",
        ],
        "modifiable_concepts": sorted(_MODIFIABLE_CONCEPTS),
        "note": "Model re-score of a hypothetical record — not a causal claim.",
    }


def rescore(patient_nbr: int, changes: dict) -> dict:
    """Apply validated changes to the real row and re-score with the real model."""
    ctx = _ensure()
    mask = ctx["df"]["patient_nbr"].to_numpy() == patient_nbr
    if not mask.any():
        raise KeyError(patient_nbr)
    idx = ctx["df"].index[mask][0]

    row = ctx["X"].loc[[idx]].copy()
    applied: list[dict] = []
    rejected: list[dict] = []

    for feature, value in (changes or {}).items():
        knob = next((k for k in KNOBS if k["feature"] == feature), None)
        if knob is None:
            rejected.append({"feature": feature, "reason": "not a modifiable knob"})
            continue

        if knob["kind"] == "int":
            lo, hi = _INT_LIMITS[feature]
            try:
                iv = int(value)
            except (TypeError, ValueError):
                rejected.append({"feature": feature, "reason": "not an integer"})
                continue
            if not (lo <= iv <= hi):
                rejected.append({"feature": feature, "reason": f"outside {lo}..{hi}"})
                continue
            before = float(row[feature].iloc[0])
            row[feature] = float(iv)
            applied.append({"feature": feature, "before": before, "after": float(iv)})

        elif knob["kind"] == "choice":
            sv = str(value)
            if sv not in _CHOICES[feature]:
                rejected.append({"feature": feature, "reason": "unknown option"})
                continue
            prefix = feature + "__"
            before_opt = None
            for col in row.columns:
                if col.startswith(prefix) and row[col].iloc[0] == 1.0:
                    before_opt = col[len(prefix):]
            target = f"{prefix}{sv}"
            if target not in row.columns:
                rejected.append({"feature": feature, "reason": "option not in model"})
                continue
            for col in row.columns:
                if col.startswith(prefix):
                    row[col] = 0.0
            row[target] = 1.0
            applied.append({"feature": feature, "before": before_opt, "after": sv})

        elif knob["kind"] == "disposition":
            try:
                code = int(value)
            except (TypeError, ValueError):
                rejected.append({"feature": feature, "reason": "not an integer code"})
                continue
            target = f"{feature}__{code}"
            if target not in row.columns:
                rejected.append({"feature": feature, "reason": "code not in model"})
                continue
            before_code = None
            for col in row.columns:
                if col.startswith(feature + "__") and row[col].iloc[0] == 1.0:
                    before_code = int(col.split("__", 1)[1])
            for col in row.columns:
                if col.startswith(feature + "__"):
                    row[col] = 0.0
            row[target] = 1.0
            applied.append({"feature": feature, "before": before_code, "after": code})

    raw0, cal0 = _score_row(ctx, ctx["X"].loc[[idx]])
    raw1, cal1 = _score_row(ctx, row)

    return {
        "patient_nbr": int(patient_nbr),
        "baseline": {"risk_raw": raw0, "risk": cal0},
        "scenario": {"risk_raw": raw1, "risk": cal1},
        "delta": cal1 - cal0,
        "applied": applied,
        "rejected": rejected,
        "note": (
            "Re-scored by the actual XGBoost model + isotonic calibrator on the "
            "modified record. A scenario, not a promise — isotonic calibration "
            "moves risk in steps."
        ),
    }


def warm() -> None:
    """Preload at startup so the first judge click is instant."""
    try:
        _ensure()
    except Exception:                          # never block startup
        pass
