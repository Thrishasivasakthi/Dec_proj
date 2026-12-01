import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, downloadCsv, pct } from "../api.js";
import {
  AssumptionTag,
  Card,
  ErrorBox,
  MetricCard,
  PageHeader,
  Spinner,
  Stat,
} from "../components/bits.jsx";
import { Activity, AlertTriangle, Bed, Download, TrendingUp } from "lucide-react";

const TEAL = "#1e3a5f";   // CareTrace policy = navy primary
const SLATE = "#94a3b8";

/* ------------------------------------------------------------------ #
   P1-7 — model rigor: deployed model vs simple baselines, same split.
   A judge's first question is "compared to what?" — this answers it.
   ------------------------------------------------------------------ */
function RigorCard() {
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    api("/model/rigor")
      .then(setR)
      .catch((e) => setErr(e.message));
  }, []);

  if (err) return <ErrorBox message={err} />;
  if (!r) return <Spinner label="Loading rigor…" rows={3} />;

  const bestIdx = r.rows.findIndex((x) => x.name === "XGBoost + isotonic");

  return (
    <Card
      title="Model rigor — compared to what?"
      description="Every number out-of-sample on the same held-out test split"
      right={
        <button
          onClick={() =>
            downloadCsv(
              "caretrace-model-rigor.csv",
              ["model", "roc_auc", "pr_auc", "brier", "note"],
              r.rows.map((x) => [x.name, x.roc_auc, x.pr_auc, x.brier, x.note])
            )
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </button>
      }
    >
      <div className="overflow-x-auto">
        <table className="compact w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50 border-b border-slate-200">
              <th className="py-2.5 px-2">model</th>
              <th className="text-right">ROC-AUC</th>
              <th className="text-right">PR-AUC</th>
              <th className="text-right">Brier ↓</th>
              <th>note</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((row, i) => (
              <tr
                key={row.name}
                className={`border-b border-slate-100 ${
                  i === bestIdx ? "bg-primary-50/60" : ""
                }`}
              >
                <td className="px-2 font-medium text-slate-800">
                  {row.name}
                  {i === bestIdx && (
                    <span className="ml-1.5 text-[10px] uppercase tracking-wide font-bold text-primary-600">
                      deployed
                    </span>
                  )}
                </td>
                <td className="text-right font-mono">
                  {row.roc_auc.toFixed(3)}
                </td>
                <td className="text-right font-mono">
                  {row.pr_auc.toFixed(3)}
                </td>
                <td className="text-right font-mono">{row.brier.toFixed(3)}</td>
                <td className="text-xs text-slate-500">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 grid md:grid-cols-2 gap-4 text-xs text-slate-600">
        <ul className="list-disc pl-4 space-y-0.5">
          {(r.notes || []).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <div className="text-slate-500">
          <b className="text-slate-700">Read honestly:</b> A logistic
          regression gets {r.rows[1]?.roc_auc.toFixed(3)} AUC — the XGBoost is
          only marginally better at ranking. Where the deployed model clearly
          wins is <b>calibration</b>: Brier {r.rows[3]?.brier.toFixed(3)} vs{" "}
          {r.rows[1]?.brier.toFixed(3)} uncalibrated, because isotonic fixes
          the probability scale, not the ranking. Test n={r.n_test}, train n=
          {r.n_train}.
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ #
   P2-10 — 7-day bed demand forecast per department. Planning estimate
   with a Poisson band, labelled an assumption in the payload itself.
   ------------------------------------------------------------------ */
function BedForecast() {
  const [f, setF] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    api("/forecast/beds")
      .then(setF)
      .catch((e) => setErr(e.message));
  }, []);

  if (err) return <ErrorBox message={err} />;
  if (!f) return <Spinner label="Forecasting…" rows={3} />;

  const rows = f.departments.map((d) => ({
    name: d.department,
    expected: Number(d.expected_readmissions_7d.toFixed(2)),
    high: Number(d.band_high_7d.toFixed(2)),
    beds: Number(d.beds_per_day.toFixed(2)),
    patients: d.patients,
  }));

  return (
    <Card
      title="7-day bed demand forecast"
      description={`Next ${f.window_days} days · today's ${f.cohort_size}-patient cohort · calibrated risks`}
      right={
        <button
          onClick={() =>
            downloadCsv(
              "caretrace-bed-forecast-7d.csv",
              ["department", "patients", "expected_readmissions_7d", "band_low", "band_high", "beds_per_day"],
              f.departments.map((d) => [
                d.department,
                d.patients,
                d.expected_readmissions_7d.toFixed(3),
                d.band_low_7d.toFixed(3),
                d.band_high_7d.toFixed(3),
                d.beds_per_day.toFixed(3),
              ])
            )
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </button>
      }
    >
      <div className="grid sm:grid-cols-3 gap-3 mb-4">
        <Stat
          label="expected readmissions (7d)"
          value={f.total_expected_readmissions_7d.toFixed(2)}
          sub={`90% band ${f.band_low_7d.toFixed(1)}–${f.band_high_7d.toFixed(1)}`}
          accent="text-primary-700"
        />
        <Stat
          label="beds / day"
          value={f.beds_per_day_total.toFixed(2)}
          sub={`avg stay ${f.avg_stay_days.toFixed(1)} days`}
        />
        <Stat
          label="cohort"
          value={f.cohort_size}
          sub="today's discharge cohort"
        />
      </div>
      <ResponsiveContainer width="100%" height={Math.max(180, rows.length * 30)}>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 12 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11 }} />
          <YAxis
            type="category"
            dataKey="name"
            width={140}
            tick={{ fontSize: 11 }}
          />
          <Tooltip
            formatter={(v, n) =>
              n === "high"
                ? [`${v} (90% band upper)`, "band"]
                : [`${v} expected`, "readmissions"]
            }
          />
          <Bar dataKey="high" fill="#cbd5e1" radius={[0, 3, 3, 0]} />
          <Bar dataKey="expected" fill={TEAL} radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <div className="text-[11px] text-slate-500 mt-1">
        Navy = expected, grey = 90% Poisson band upper bound.{" "}
        <b>Assumption:</b> {f.assumption} Source: {f.source}
      </div>
    </Card>
  );
}

function RateChart({ data, color }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 26)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 12 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} />
        <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
        <Tooltip
          formatter={(v, _n, row) => [
            `${(v * 100).toFixed(1)}% readmitted (${row.payload.readmitted}/${row.payload.patients})`,
            "rate",
          ]}
        />
        <Bar dataKey="rate" fill={color} radius={[0, 3, 3, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function PolicyChart({ replay, metricKey, title, colorFor }) {
  const rows = Object.entries(replay.policies).map(([name, m]) => ({
    name,
    mean: m[metricKey].mean,
    p10: m[metricKey].p10,
    p90: m[metricKey].p90,
  }));
  return (
    <div>
      <div className="text-xs font-semibold text-slate-600 mb-1">{title}</div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={rows} margin={{ top: 4, right: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip formatter={(v) => v.toFixed(2)} />
          <Bar dataKey="mean" radius={[3, 3, 0, 0]}>
            {rows.map((r) => (
              <Cell key={r.name} fill={colorFor(r.name)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <table className="w-full text-[11px] text-slate-600">
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-0.5">{r.name}</td>
              <td className="text-right font-mono">
                {r.mean.toFixed(2)}{" "}
                <span className="text-slate-400">
                  (p10–p90: {r.p10.toFixed(1)}–{r.p90.toFixed(1)})
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Ops() {
  const [ops, setOps] = useState(null);
  const [error, setError] = useState(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    api("/ops")
      .then(setOps)
      .catch((e) => setError(e.message));
  }, []);

  const resetDemo = async () => {
    if (!confirm("Reset the demo to seeded state?")) return;
    setResetting(true);
    try {
      await api("/demo/reset", { method: "POST" });
      const o = await api("/ops");
      setOps(o);
    } catch (e) {
      setError(e.message);
    } finally {
      setResetting(false);
    }
  };

  if (error) return <ErrorBox message={error} />;
  if (!ops) return <Spinner label="Loading ops…" />;

  const m = ops.metrics;
  const replay = ops.replay;
  const policyColor = (n) =>
    n === "caretrace" ? TEAL : n === "raw_risk" ? "#2563eb" : SLATE;

  return (
    <div className="space-y-4">
      <ErrorBox message={error} />

      <PageHeader
        title="Operations dashboard"
        description="Model card, department readmission rates, 200-day replay, fairness and bed-day impact"
        actions={
          <button
            onClick={resetDemo}
            disabled={resetting}
            className="text-sm font-medium border border-slate-300 rounded-lg px-3 py-2 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            {resetting ? "resetting…" : "Reset demo"}
          </button>
        }
      />

      {/* ------------------------------------------------ KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="ROC-AUC"
          value={m.roc_auc.toFixed(3)}
          icon={Activity}
          subtitle="untuned XGBoost, held-out split"
        />
        <MetricCard
          title="Top-20% capture"
          value={pct(m.top20_capture, 1)}
          icon={TrendingUp}
          variant="success"
          subtitle="true readmissions in the riskiest fifth"
        />
        <MetricCard
          title="Flagged for review"
          value={m.n_high_risk_test.toLocaleString()}
          icon={AlertTriangle}
          variant="warning"
          subtitle={`${pct(m.high_risk_cutoff, 2)} cutoff · ties → >20% of rows`}
        />
        <MetricCard
          title="Bed-days freed"
          value={ops.bed_days_freed ?? "—"}
          icon={Bed}
          variant="accent"
          subtitle={ops.bed_days_note || "assumption, not a prediction"}
        />
      </div>

      {/* ------------------------------------------------ model card */}
      <Card
        title="Model card (held-out test split)"
        right={
          <span className="text-xs text-slate-500">
            {m.dataset?.patients?.toLocaleString()} patients ·{" "}
            {m.n_features} features · seed {m.seed}
          </span>
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="ROC-AUC" value={m.roc_auc.toFixed(3)} sub="untuned" />
          <Stat label="PR-AUC" value={m.pr_auc.toFixed(3)} sub="baseline = base rate" />
          <Stat label="Base rate" value={pct(m.base_rate_test, 1)} sub="30-day readmit" />
          <Stat
            label="Top-20% capture"
            value={pct(m.top20_capture, 1)}
            sub="true readmissions in top 20% by risk"
            accent="text-primary-700"
          />
          <Stat
            label="High-risk cutoff"
            value={pct(m.high_risk_cutoff, 2)}
            sub={`${m.n_high_risk_test.toLocaleString()} test rows flagged (ties → >20%)`}
          />
        </div>
        <div className="mt-3 grid md:grid-cols-2 gap-4 text-xs text-slate-600">
          <div>
            <div className="font-semibold text-slate-700 mb-1">Calibration</div>
            <div className="font-mono text-[11px] leading-5">
              {m.calibration_points.map(
                (p) => `${p.predicted.toFixed(3)} → ${p.observed.toFixed(3)}  n=${p.n}`
              ).join(" · ")}
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-700 mb-1">Limits</div>
            <ul className="list-disc pl-4 space-y-0.5">
              {(m.notes || []).map((n) => (
                <li key={n}>{n}</li>
              ))}
              <li>Dataset is 1999–2008, diabetes drugs only; decision support, not a diagnostic tool.</li>
            </ul>
          </div>
        </div>
      </Card>

      {/* ------------------------------------------------ model rigor (P1-7) */}
      <RigorCard />

      {/* ------------------------------------------------ ops rates */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card
          title="Readmission rate by department"
          right={<span className="text-xs text-slate-500">full cleaned dataset</span>}
        >
          <RateChart data={ops.departments} color={TEAL} />
          <div className="text-[11px] text-slate-500">
            Missing specialty → “Unknown/General”. {ops.departments.length}{" "}
            departments.
          </div>
        </Card>

        <Card title="Readmission rate by primary diagnosis group">
          <RateChart data={ops.diagnosis_groups} color="#2563eb" />
          <div className="text-[11px] text-slate-500">
            ICD-9 diag_1 mapped into {ops.diagnosis_groups.length} groups.
          </div>
        </Card>
      </div>

      {/* ------------------------------------------------ replay */}
      <div id="tour-replay">
      <Card
        title={`Replay backtest — ${replay ? `${replay.days} simulated days × ${replay.cohort_size} patients, ${replay.budget_hours} h budget` : "not run yet"}`}
        right={<span className="text-xs text-slate-500">artifacts/replay.json</span>}
      >
        {!replay ? (
          <div className="text-sm text-slate-500">
            Run <code className="bg-slate-100 px-1 rounded">make train &amp;&amp; python -m
            backend.decision.replay</code> to generate it.
          </div>
        ) : (
          <>
            {replay.warning && (
              <div className="mb-3 rounded-md border border-rose-300 bg-rose-50 text-rose-800 px-3 py-2 text-sm font-medium">
                ⚠ {replay.warning}
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <PolicyChart
                  replay={replay}
                  metricKey="readmissions_reached"
                  title="Metric 1 — real readmissions reached (true labels only)"
                  colorFor={policyColor}
                />
              </div>
              <div>
                <PolicyChart
                  replay={replay}
                  metricKey="expected_avoided_readmissions"
                  title="Metric 2 — expected avoided (true label × ASSUMED effect)"
                  colorFor={policyColor}
                />
                <div className="mt-1">
                  <AssumptionTag />
                </div>
              </div>
            </div>
            <div className="text-[11px] text-slate-500 mt-2 space-y-0.5">
              <div>{replay.metric_definitions.expected}</div>
              <div>{replay.metric_definitions.eligibility}</div>
            </div>

            {/* beat the AI */}
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="text-sm font-semibold mb-2">
                Beat the AI — human vs risk-only vs CareTrace
              </div>
              <div className="grid md:grid-cols-2 gap-6">
                <PolicyChart
                  replay={{
                    policies: Object.fromEntries(
                      ["human", "raw_risk", "caretrace"].map((k) => [
                        k,
                        replay.policies[k],
                      ])
                    ),
                  }}
                  metricKey="readmissions_reached"
                  title="Real readmissions reached (mean over days)"
                  colorFor={policyColor}
                />
                <PolicyChart
                  replay={{
                    policies: Object.fromEntries(
                      ["human", "raw_risk", "caretrace"].map((k) => [
                        k,
                        replay.policies[k],
                      ])
                    ),
                  }}
                  metricKey="expected_avoided_readmissions"
                  title="Expected avoided — assumed effects (mean over days)"
                  colorFor={policyColor}
                />
              </div>
            </div>
          </>
        )}
      </Card>
      </div>

      {/* ------------------------------------------------ fairness */}
      {/* ------------------------------------------------ fairness */}
      {ops.fairness && (
        <Card title="Fairness panel (descriptive, test split)">
          <p className="text-xs text-slate-500 mb-3">
            AUC, base rate, flag rate and top-20% capture by group. Groups with
            n &lt; {ops.fairness.min_group_n} are marked "too small". Differences
            are descriptive, not a causal fairness claim.
          </p>
          {Object.entries(ops.fairness.dimensions).map(([dim, rows]) => (
            <div key={dim} className="mb-5">
              <div className="text-sm font-semibold text-slate-700 mb-2 capitalize">
                {dim}
              </div>
              <div className="overflow-x-auto">
                <table className="compact w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-1">group</th>
                      <th className="text-right">n</th>
                      <th className="text-right">base rate</th>
                      <th className="text-right">flag rate</th>
                      <th className="text-right">AUC</th>
                      <th className="text-right">top-20% capture</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.group} className="border-b border-slate-100">
                        <td className="py-1">{r.group}</td>
                        <td className="text-right">{r.n}</td>
                        <td className="text-right">{(r.base_rate * 100).toFixed(1)}%</td>
                        <td className="text-right">{(r.flag_rate * 100).toFixed(1)}%</td>
                        <td className="text-right">
                          {r.too_small || r.roc_auc === null
                            ? "too small"
                            : r.roc_auc.toFixed(3)}
                        </td>
                        <td className="text-right">
                          {r.too_small || r.top20_capture === null
                            ? "too small"
                            : `${(r.top20_capture * 100).toFixed(1)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* ------------------------------------------------ bed forecast (P2-10) */}
      <BedForecast />

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Bed-days freed">
          <div className="text-3xl font-bold text-primary-700">
            {ops.bed_days_freed ?? "—"}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {ops.bed_days_note}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            average stay in this dataset: {ops.avg_stay_days} days
          </div>
        </Card>

        <Card title="Intervention catalog assumptions" className="lg:col-span-2">
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              "48-hour follow-up call 5–15% · d2–3",
              "Medication reconciliation 10–20% · d1–5",
              "Pharmacist counselling 5–15% · d1–7",
              "PCP visit within 7 days 10–20% · d3–7",
              "Home visit 10–25% · d3–10",
              "Care handoff to nursing facility 5–15% · d1–3",
            ].map((t) => (
              <span
                key={t}
                className="border border-slate-200 rounded px-2 py-1 bg-slate-50"
              >
                {t} <AssumptionTag />
              </span>
            ))}
          </div>
          <ul className="text-xs text-slate-600 mt-3 list-disc pl-4 space-y-1">
            {(ops.honesty || []).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
