"""Probe: how does the real model respond to candidate what-if knobs?"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import joblib
import pandas as pd
from backend.ml import features as F

art = pathlib.Path(__file__).resolve().parents[1] / "artifacts"
model = joblib.load(art / "model.joblib")
cal = joblib.load(art / "calibrator.joblib")

raw = F.load_raw()
df = F.prepare(raw)
X = F.build_features(df)

# pick a high-risk-looking demo patient: max num_medications among first 200
row_idx = df.index[df["num_medications"] >= 15][0]
pn = int(df.loc[row_idx, "patient_nbr"])
base = X.loc[[row_idx]].copy()


def score(x):
    p = model.predict_proba(x)[:, 1][0]
    return float(p), float(cal.predict([p])[0])


def set_cat(x, col, value):
    x = x.copy()
    for c in x.columns:
        if c.startswith(col + "__"):
            x[c] = 0.0
    target = f"{col}__{value}"
    if target in x.columns:
        x[target] = 1.0
    else:
        print(f"  !! column {target} missing")
    return x


print(f"patient_nbr={pn} base raw/calibrated = {score(base)}")

# 1) num_medications
for v in [0, 5, 10, 15, 20]:
    x = base.copy()
    x["num_medications"] = v
    print(f"num_medications={v:2d} -> {score(x)}")

# 2) number_outpatient
for v in [0, 1, 2, 3, 5]:
    x = base.copy()
    x["number_outpatient"] = v
    print(f"number_outpatient={v} -> {score(x)}")

# 3) change
for v in ["Ch", "No"]:
    print(f"change={v} -> {score(set_cat(base, 'change', v))}")

# 4) insulin
for v in ["No", "Steady", "Up", "Down"]:
    print(f"insulin={v} -> {score(set_cat(base, 'insulin', v))}")

# 5) discharge_disposition available values for this patient
dd_cols = [c for c in X.columns if c.startswith("discharge_disposition_id__")]
print("disposition columns:", sorted(dd_cols))
cur = [c for c in dd_cols if base[c].iloc[0] == 1.0]
print("current:", cur)
for v in ["1", "2", "6", "7", "22"]:
    tgt = f"discharge_disposition_id__{v}"
    if tgt in X.columns:
        print(f"disposition={v} -> {score(set_cat(base, 'discharge_disposition_id', v))}")

# 6) time_in_hospital
for v in [1, 4, 8, 14]:
    x = base.copy()
    x["time_in_hospital"] = v
    print(f"time_in_hospital={v} -> {score(x)}")
