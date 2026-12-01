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
import { api } from "../api.js";
import { Copy } from "lucide-react";
import {
  AssumptionTag,
  Card,
  ErrorBox,
  PageHeader,
  Spinner,
  Stat,
} from "../components/bits.jsx";

const COLORS = {
  human: "#64748b",
  risk_only: "#2563eb",
  caretrace: "#1e3a5f",
};

/* ------------------------------------------------------------------ #
   P2-12 — leaderboard (localStorage, survives reloads) + a shareable
   result card the judge can copy as text and paste anywhere.
   ------------------------------------------------------------------ */
const LB_KEY = "caretrace_duel_leaderboard";

function loadBoard() {
  try {
    return JSON.parse(localStorage.getItem(LB_KEY)) || [];
  } catch {
    return [];
  }
}

function Leaderboard({ latest }) {
  const [entries, setEntries] = useState(() => loadBoard());

  useEffect(() => {
    if (!latest) return;
    const entry = {
      ts: Date.now(),
      budget: latest.budget_hours,
      human_reached: latest.strategies.human.readmissions_reached,
      caretrace_reached: latest.strategies.caretrace.readmissions_reached,
      human_avoided: Number(
        latest.strategies.human.expected_avoided_readmissions.toFixed(3)
      ),
      caretrace_avoided: Number(
        latest.strategies.caretrace.expected_avoided_readmissions.toFixed(3)
      ),
      beat: latest.human_wins.length > 0,
    };
    const board = [entry, ...loadBoard()].slice(0, 10);
    localStorage.setItem(LB_KEY, JSON.stringify(board));
    setEntries(board);
  }, [latest]);

  if (!entries.length)
    return (
      <Card title="Leaderboard">
        <div className="text-sm text-slate-500">
          No runs yet — play a round and your score lands here (stored in
          this browser).
        </div>
      </Card>
    );

  const best = entries.reduce((a, b) =>
    b.human_reached > a.human_reached ? b : a
  );

  return (
    <Card
      title="Leaderboard — best human scores (this browser)"
      right={
        <span className="text-xs text-slate-500">
          best: <b>{best.human_reached}</b> reached · beat CareTrace{" "}
          <b>{entries.filter((e) => e.beat).length}</b>×
        </span>
      }
    >
      <div className="overflow-x-auto">
        <table className="compact w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50 border-b border-slate-200">
              <th className="py-2.5 px-2">#</th>
              <th>when</th>
              <th className="text-right">budget</th>
              <th className="text-right">you reached</th>
              <th className="text-right">CareTrace</th>
              <th className="text-right">you avoided</th>
              <th className="text-right">CareTrace</th>
              <th className="text-right">verdict</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => (
              <tr key={e.ts} className="border-b border-slate-100">
                <td className="px-2 font-medium text-slate-500">{i + 1}</td>
                <td className="text-xs text-slate-500">
                  {new Date(e.ts).toLocaleTimeString()}
                </td>
                <td className="text-right text-slate-600">{e.budget} h</td>
                <td className="text-right font-semibold">
                  {e.human_reached}
                </td>
                <td className="text-right font-semibold text-primary-700">
                  {e.caretrace_reached}
                </td>
                <td className="text-right">{e.human_avoided}</td>
                <td className="text-right text-primary-700">
                  {e.caretrace_avoided}
                </td>
                <td className="text-right">
                  {e.beat ? (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      YOU WON
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      CareTrace
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        onClick={() => {
          localStorage.removeItem(LB_KEY);
          setEntries([]);
        }}
        className="text-xs text-slate-400 hover:text-slate-600 mt-2"
      >
        clear leaderboard
      </button>
    </Card>
  );
}

function ShareCard({ result, hours }) {
  const [copied, setCopied] = useState(false);
  if (!result) return null;

  const h = result.strategies.human;
  const c = result.strategies.caretrace;
  const won = result.human_wins.length > 0;

  const text = [
    `CareTrace Duel — ${hours}h budget, 15 patients`,
    `Me: ${h.readmissions_reached} real readmissions reached, ${h.expected_avoided_readmissions.toFixed(3)} expected avoided`,
    `CareTrace: ${c.readmissions_reached} reached, ${c.expected_avoided_readmissions.toFixed(3)} avoided`,
    won ? "Result: I beat the optimizer 🏆" : "Result: the optimizer won this round",
    "Same patients, same budget, nothing rigged — try it yourself.",
  ].join("\n");

  return (
    <Card
      title="Share your result"
      description="Copy the card below and paste it anywhere — the numbers are exactly what the scorer computed"
      right={
        <button
          onClick={() => {
            navigator.clipboard?.writeText(text).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              },
              () => setCopied(false)
            );
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-slate-50"
        >
          <Copy className="h-3.5 w-3.5" /> {copied ? "copied!" : "copy card"}
        </button>
      }
    >
      <div className="rounded-xl hero-gradient text-white p-4 text-sm space-y-1.5">
        <div className="text-[10px] uppercase tracking-wide text-indigo-200 font-bold">
          CareTrace Duel · {hours} h budget · 15 patients
        </div>
        <div className="text-lg font-bold">
          {won ? "🏆 I beat the optimizer" : "⚖️ The optimizer won this round"}
        </div>
        <div className="text-indigo-100/90">
          Me: <b>{h.readmissions_reached}</b> reached · CareTrace:{" "}
          <b>{c.readmissions_reached}</b> reached
        </div>
        <div className="text-indigo-100/90">
          Expected avoided — me {h.expected_avoided_readmissions.toFixed(3)}{" "}
          vs CareTrace{" "}
          {c.expected_avoided_readmissions.toFixed(3)}{" "}
          <span className="text-[10px] uppercase">(assumed effects)</span>
        </div>
        <div className="text-[11px] text-indigo-200 pt-1">
          Same patients, same budget, nothing rigged.
        </div>
      </div>
    </Card>
  );
}

export default function Duel() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState([]);
  const [hours, setHours] = useState(4);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    api("/duel/session")
      .then((s) => {
        setSession(s);
        setPicked([]);
        setResult(null);
        setError(null);
      })
      .catch((e) => setError(e.message));
  };

  useEffect(load, []);

  if (error) return <ErrorBox message={error} />;
  if (!session) return <Spinner label="Loading duel…" />;

  const budget = hours * 60;
  const used = picked.reduce(
    (s, n) => s + session.patients.find((p) => p.patient_nbr === n).minutes,
    0
  );

  const toggle = (nbr) => {
    if (result) return;
    const p = session.patients.find((x) => x.patient_nbr === nbr);
    if (picked.includes(nbr)) {
      setPicked(picked.filter((x) => x !== nbr));
      return;
    }
    if (used + p.minutes > budget) return; // block over-budget
    setPicked([...picked, nbr]);
  };

  const reveal = async () => {
    setBusy(true);
    try {
      const r = await api("/duel/score", {
        method: "POST",
        body: { hours, picked_patient_nbrs: picked },
      });
      setResult(r);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const chartData = result
    ? [
        {
          name: "readmissions reached",
          human: result.strategies.human.readmissions_reached,
          risk_only: result.strategies.risk_only.readmissions_reached,
          caretrace: result.strategies.caretrace.readmissions_reached,
        },
        {
          name: "expected avoided",
          human: result.strategies.human.expected_avoided_readmissions,
          risk_only: result.strategies.risk_only.expected_avoided_readmissions,
          caretrace: result.strategies.caretrace.expected_avoided_readmissions,
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <ErrorBox message={error} />

      <PageHeader
        title="Beat the AI — 15 patients, your budget vs two strategies"
        description="Risk stays hidden until you commit. Every judge gets the same 15 patients (seed 2042)."
      />

      <div id="tour-duel">
      <Card title="Pick your call list">
        <p className="text-sm text-slate-600 mb-3">
          Risk is hidden. Each patient shows the <b>modifiable</b> drivers (the
          factors an intervention can act on), greyed-out fixed context, and the
          matched intervention + minutes. Pick the patients you would call,
          staying inside the budget. Then press <b>Reveal</b> to score your picks
          against risk-only and CareTrace on both metrics. Nothing is rigged.
        </p>

        <div className="flex flex-wrap items-center gap-4 mb-3">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-700">Budget</label>
            <select
              value={hours}
              onChange={(e) => {
                setHours(Number(e.target.value));
                setPicked([]);
                setResult(null);
              }}
              className="text-sm border border-slate-300 rounded px-2 py-1.5"
              disabled={!!result}
            >
              {[1, 2, 3, 4, 6, 8].map((h) => (
                <option key={h} value={h}>
                  {h} h ({h * 60} min)
                </option>
              ))}
            </select>
          </div>
          <div className="text-sm">
            <span className="text-slate-500">minutes used</span>{" "}
            <span
              className={`font-semibold ${
                used >= budget ? "text-rose-700" : "text-primary-700"
              }`}
            >
              {used} / {budget}
            </span>
          </div>
          <div className="text-sm text-slate-500">
            picked {picked.length} of {session.patients.length}
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-2">
          {session.patients.map((p) => {
            const isPicked = picked.includes(p.patient_nbr);
            const overBudget = !isPicked && used + p.minutes > budget;
            return (
              <button
                key={p.patient_nbr}
                disabled={!!result || overBudget}
                onClick={() => toggle(p.patient_nbr)}
                className={`text-left border rounded-lg p-3 transition ${
                  isPicked
                    ? "border-primary-400 bg-primary-50"
                    : overBudget
                    ? "border-slate-200 bg-slate-50 opacity-50 cursor-not-allowed"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-mono text-xs text-slate-500">
                    #{p.patient_nbr}
                  </span>
                  <span className="text-xs text-slate-500">{p.age}</span>
                </div>
                <div className="text-xs text-primary-700 font-medium mt-1">
                  {p.action}{" "}
                  <span className="text-slate-400">({p.minutes} min)</span>
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  <span className="text-slate-400">modifiable:</span>{" "}
                  {p.top_drivers.join(", ") || "—"}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  fixed: {(p.fixed_drivers || []).join(", ") || "—"}
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Fixed context (age, prior use, admission type, stay severity) is what
          makes a patient eligible at all — it never ranks one call above
          another, so only modifiable drivers are shown as drivers.
        </p>

        <div className="flex gap-2 mt-4">
          <button
            onClick={reveal}
            disabled={busy || picked.length === 0 || !!result}
            className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-40 hover:bg-primary-700"
          >
            {busy ? "Scoring…" : "Reveal"}
          </button>
          <button
            onClick={() => {
              setPicked([]);
              setResult(null);
            }}
            className="px-4 py-2 rounded-md border border-slate-300 text-sm"
          >
            Reset
          </button>
        </div>
      </Card>
      </div>

      {result && (
        <>
          <div
            className={`rounded-md px-3 py-2 text-sm font-medium ${
              result.human_wins.length
                ? "border border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border border-slate-300 bg-slate-50 text-slate-700"
            }`}
          >
            {result.sentence}
          </div>

          <Card title="Scored on the same 15 patients and the same budget">
            <div className="grid md:grid-cols-2 gap-6">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="human" name="you" fill={COLORS.human} />
                  <Bar dataKey="risk_only" name="risk-only" fill={COLORS.risk_only} />
                  <Bar dataKey="caretrace" name="CareTrace" fill={COLORS.caretrace} />
                </BarChart>
              </ResponsiveContainer>
              <div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-1">strategy</th>
                      <th className="text-right">calls</th>
                      <th className="text-right">minutes</th>
                      <th className="text-right">reached</th>
                      <th className="text-right">avoided</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(result.strategies).map(([k, v]) => (
                      <tr key={k} className="border-b border-slate-100">
                        <td className="py-1 font-medium">{k.replace("_", " ")}</td>
                        <td className="text-right">{v.calls_made}</td>
                        <td className="text-right">{v.minutes_used}</td>
                        <td className="text-right">{v.readmissions_reached}</td>
                        <td className="text-right">
                          {v.expected_avoided_readmissions.toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="text-[11px] text-slate-500 mt-2">
                  {result.note} <AssumptionTag />
                </div>
              </div>
            </div>
          </Card>
        </>
      )}

      {/* P2-12 — leaderboard + shareable result card */}
      <ShareCard result={result} hours={hours} />
      <Leaderboard latest={result} />
    </div>
  );
}
