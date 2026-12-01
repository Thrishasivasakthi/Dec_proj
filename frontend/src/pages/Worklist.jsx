import React, { useCallback, useEffect, useState } from "react";
import { Bell, Gauge, Users } from "lucide-react";
import { api, pct } from "../api.js";
import {
  AssumptionTag,
  Card,
  Delta,
  ErrorBox,
  Hero,
  MetricCard,
  Spinner,
  StatusChip,
} from "../components/bits.jsx";

export default function Worklist({ role, onOpenPatient, onSwitchRole }) {
  const [hours, setHours] = useState(4);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busyPlan, setBusyPlan] = useState(null);
  const [flash, setFlash] = useState(null);

  const load = useCallback((h) => {
    api(`/worklist?hours=${h}`)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load(hours);
  }, [hours, load]);

  /** clinician decision on a pending flag — reuses /plan/{id}/decision */
  const decide = async (planId, action) => {
    setBusyPlan(planId);
    try {
      await api(`/plan/${planId}/decision`, { method: "POST", body: { action } });
      setFlash(
        action === "approve"
          ? "Plan approved — tasks created and audit log updated"
          : "Plan rejected — the optimizer will not re-pitch it"
      );
      load(hours);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyPlan(null);
    }
  };

  const pending = data
    ? data.ranking.filter((r) => r.status === "Pending" && r.plan_id)
    : [];

  return (
    <div className="space-y-4">
      <ErrorBox message={error} />

      {flash && (
        <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 w-fit font-medium">
          ✓ {flash}
        </div>
      )}

      {/* ---------------------------------------- role banner */}
      {role === "clinician" ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex flex-wrap items-center justify-between gap-2 card-shadow">
          <span>
            <b>{data?.unreviewed_flags ?? 0} high-risk flags</b> await your
            review — approve, edit or reject them in the queue below (or on the
            patient page).
          </span>
          <span className="text-[10px] uppercase tracking-wide font-bold bg-emerald-600 text-white px-2 py-1 rounded-full">
            clinician mode
          </span>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2 card-shadow">
          <span>
            View-only for approvals —{" "}
            <b>{data?.unreviewed_flags ?? 0} flags</b> need a clinician before
            any plan is final.{" "}
            <button
              onClick={onSwitchRole}
              className="text-primary-600 font-medium hover:underline"
            >
              Switch to Clinician
            </button>
          </span>
          <span className="text-[10px] uppercase tracking-wide font-bold text-slate-400">
            coordinator mode
          </span>
        </div>
      )}

      <Hero
        eyebrow="Live worklist · seeded 60-patient cohort"
        title={`Who to call first — ${hours} h of coordinator time`}
        description="Risk alone orders the list by sickness. CareTrace orders it by how much a call can change, under the same time budget. Click any row for the full record."
        tiles={[
          { value: data ? data.selection.length : "…", label: "calls today" },
          { value: data ? data.unreviewed_flags : "…", label: "unreviewed flags" },
          { value: `${hours * 60}`, label: "budget (min)" },
          {
            value: data ? `${Math.round(data.elapsed_ms)} ms` : "…",
            label: "plan computed in",
          },
        ]}
      />

      {!data ? (
        <Spinner label="Loading worklist…" rows={6} />
      ) : (
        <>
          {/* ---------------------------------------- budget control + KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl bg-white card-shadow px-5 py-4 flex items-center gap-3">
              <Gauge className="h-5 w-5 text-primary-600 shrink-0" />
              <label
                className="text-sm font-medium text-slate-700"
                htmlFor="hours"
              >
                Hours today
              </label>
              <input
                id="hours"
                type="range"
                min="1"
                max="8"
                step="1"
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="w-32 accent-primary"
              />
              <span className="text-sm font-bold text-primary-700 w-16">
                {hours} h
              </span>
            </div>

            <MetricCard
              title="Unreviewed flags"
              value={data.unreviewed_flags}
              icon={Bell}
              variant={data.unreviewed_flags ? "warning" : "success"}
              subtitle="high-risk flags awaiting clinician review"
            />

            <MetricCard
              title="Cohort"
              value={data.cohort_size}
              icon={Users}
              subtitle={`budget ${data.budget_minutes} min · planned in ${Math.round(
                data.elapsed_ms
              )} ms`}
            />
          </div>

          {/* ---------------------------------------- clinician review queue */}
          {pending.length > 0 && (
            <Card
              title={`Review queue — ${pending.length} pending flag${
                pending.length > 1 ? "s" : ""
              }`}
              description={
                role === "clinician"
                  ? "Every decision is written to the audit log"
                  : "Read-only: switching roles unlocks the decision buttons"
              }
              right={
                <span
                  className={`text-[10px] uppercase tracking-wide font-bold px-2 py-1 rounded-full ${
                    role === "clinician"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {role === "clinician" ? "you can decide" : "clinician only"}
                </span>
              }
            >
              <div className="overflow-x-auto">
                <table className="compact w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50 border-b border-slate-200">
                      <th className="py-2.5 px-2">Patient</th>
                      <th>Risk</th>
                      <th>Proposed action</th>
                      <th className="text-right">Min</th>
                      <th className="text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((r) => (
                      <tr
                        key={r.patient_id}
                        className="border-b border-slate-100 hover:bg-slate-50"
                      >
                        <td className="px-2">
                          <button
                            onClick={() => onOpenPatient(r.patient_id)}
                            className="font-mono text-xs text-primary-700 hover:underline"
                          >
                            #{r.patient_nbr}
                          </button>
                        </td>
                        <td className="font-semibold">{pct(r.risk, 1)}</td>
                        <td className="text-slate-700">
                          {r.action ? r.action.name : "—"}
                          {r.action && (
                            <span className="ml-1 text-[10px] text-slate-400">
                              {r.action.effect_label}
                            </span>
                          )}
                        </td>
                        <td className="text-right text-slate-600">
                          {r.minutes ?? "—"}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              disabled={role !== "clinician" || busyPlan === r.plan_id}
                              onClick={() => decide(r.plan_id, "approve")}
                              className="px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-600 text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-emerald-700 transition-colors"
                            >
                              {busyPlan === r.plan_id ? "…" : "Approve"}
                            </button>
                            <button
                              disabled={role !== "clinician" || busyPlan === r.plan_id}
                              onClick={() => decide(r.plan_id, "reject")}
                              className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-300 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition-colors"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() => onOpenPatient(r.patient_id)}
                              className="px-2.5 py-1 rounded-md text-xs font-medium text-primary-700 hover:bg-primary-50 transition-colors"
                            >
                              Open
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {role !== "clinician" && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
                  Approve / Reject are disabled for coordinators — a clinician
                  must sign off (the API returns 403 otherwise).
                </p>
              )}
            </Card>
          )}

          {/* ---------------------------------------- why not just call the sickest */}
          <Card
            title="Why not just call the sickest?"
            description="Same patients, same budget, three orderings"
          >
            <div className="grid md:grid-cols-2 gap-4">
              {data.comparison.map((c) => (
                <div
                  key={c.policy}
                  className={`rounded-xl border p-4 ${
                    c.policy.startsWith("CareTrace")
                      ? "border-primary-300 bg-primary-50/60"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="text-sm font-semibold mb-3 flex items-center justify-between">
                    {c.policy}
                    {c.policy.startsWith("CareTrace") && (
                      <span className="text-[10px] uppercase tracking-wide font-bold text-primary-600">
                        recommended
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <dt className="text-[11px] text-slate-500">calls made</dt>
                      <dd className="text-2xl font-bold text-slate-900">
                        {c.calls_made}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-500">
                        readmissions reached
                      </dt>
                      <dd className="text-2xl font-bold text-slate-900">
                        {c.readmissions_reached}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-500">
                        avoided / hour
                      </dt>
                      <dd className="text-2xl font-bold text-primary-700">
                        {c.expected_avoided_per_hour.toFixed(3)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex items-center gap-2">
                    <AssumptionTag />
                    <span className="text-[11px] text-slate-500">
                      expected avoided {c.expected_avoided_readmissions.toFixed(3)}{" "}
                      (held-out labels × assumed effect)
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              "Readmissions reached" uses true held-out outcomes only. "Avoided"
              multiplies those outcomes by assumed effect sizes — an assumption,
              not a prediction. See Ops for the 200-day replay with ranges.
            </p>
          </Card>

          {/* ---------------------------------------- main table */}
          <Card
            title={`Optimizer selection — ${data.selection.length} patients in ${hours} h`}
            right={
              <span className="text-xs text-slate-500">
                Δ = position vs risk-only · effect ranges are assumptions, not
                predictions
              </span>
            }
          >
            <div className="overflow-x-auto">
              <table className="compact w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50 border-b border-slate-200">
                    <th className="py-2.5 px-2">#</th>
                    <th>Patient</th>
                    <th>Risk</th>
                    <th>Top modifiable driver</th>
                    <th>Matched action</th>
                    <th className="text-right">Min</th>
                    <th>Status</th>
                    <th className="text-right">vs risk-only</th>
                  </tr>
                </thead>
                <tbody>
                  {data.selection.map((r) => (
                    <tr
                      key={r.patient_id}
                      className="border-b border-slate-100 hover:bg-primary-50/60 cursor-pointer transition-colors"
                      onClick={() => onOpenPatient(r.patient_id)}
                    >
                      <td className="font-medium text-slate-500 px-2">
                        {r.rank}
                      </td>
                      <td className="font-mono text-xs">#{r.patient_nbr}</td>
                      <td className="font-semibold">{pct(r.risk, 1)}</td>
                      <td className="text-slate-700">{r.driver || "—"}</td>
                      <td>
                        {r.action ? (
                          <span className="text-primary-700 font-medium">
                            {r.action.name}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {r.action && (
                          <span
                            className="ml-1 text-[10px] text-slate-400"
                            title="Assumed relative risk reduction — assumption, not a prediction"
                          >
                            {r.action.effect_label}
                          </span>
                        )}
                      </td>
                      <td className="text-right text-slate-600">
                        {r.minutes ?? "—"}
                      </td>
                      <td>
                        <StatusChip status={r.status} />
                      </td>
                      <td className="text-right">
                        <Delta value={r.delta} />
                      </td>
                    </tr>
                  ))}
                  {data.selection.length === 0 && (
                    <tr>
                      <td colSpan="8" className="py-6 text-center text-slate-500">
                        No eligible actions for this budget.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-3 text-[11px] text-slate-500 space-y-1">
              <div>
                <span className="font-medium text-slate-600">Status:</span>{" "}
                <b>Pending</b> = a high-risk flag a clinician still has to review ·{" "}
                <b>Below cutoff</b> = under the high-risk cutoff, but the
                optimizer still calls because a modifiable driver makes the
                intervention worth it.
              </div>
              <div>
                Rows promoted (▲) by CareTrace are patients whose modifiable
                drivers make the call more worthwhile than raw risk suggests;
                demoted (▼) rows are sicker but have little an intervention can
                change.{" "}
                {role === "coordinator" && (
                  <span className="text-amber-700">
                    Switch to Clinician to approve, edit or reject flags.
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* ---------------------------------------- below the line */}
          <Card
            title={`Below the line — no modifiable driver (${data.no_modifiable_driver.length})`}
            description="No positive modifiable SHAP driver, so nothing in the catalog targets them"
          >
            <div className="flex flex-wrap gap-2">
              {data.no_modifiable_driver.map((r) => (
                <button
                  key={r.patient_id}
                  onClick={() => onOpenPatient(r.patient_id)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 hover:bg-slate-50 hover:border-primary-300 flex items-center gap-2 transition-colors"
                >
                  <span className="font-mono">#{r.patient_nbr}</span>
                  <span className="text-slate-500">{pct(r.risk, 1)}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-3">
              These patients are not "safe" — they simply have nothing this
              catalog can act on.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
