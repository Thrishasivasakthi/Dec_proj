import React, { useEffect, useState } from "react";
import { Mic, Printer, Square } from "lucide-react";
import { api } from "../api.js";
import {
  AssumptionTag,
  Card,
  ErrorBox,
  PageHeader,
  Spinner,
  StatusChip,
} from "../components/bits.jsx";

const TASK_STATUSES = ["Due", "Done", "Missed", "Escalated"];

/* ------------------------------------------------------------------ #
   P0-4 — read-aloud (Web Speech API) + print packet. No server, no
   dependency: the browser reads the verified instruction text aloud, or
   prints just this card as a take-home packet.
   ------------------------------------------------------------------ */
function speak(text, { onStart, onEnd } = {}) {
  if (!("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  u.lang = "en-US";
  u.onstart = onStart;
  u.onend = onEnd;
  u.onerror = onEnd;
  window.speechSynthesis.speak(u);
  return true;
}

function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

/* ------------------------------------------------------------------ #
   P1-5 — live guardrail demo: paste (or preset) candidate LLM output,
   the backend validator reports every violation. Code decides what ships.
   ------------------------------------------------------------------ */
const GUARDRAIL_PRESETS = [
  {
    label: "Poisoned — drug + dose",
    text: "Take 50 mg metformin twice daily with dinner.",
  },
  {
    label: "Poisoned — fake date",
    text: "Your follow-up appointment is on 12/25 at the cardiology clinic.",
  },
  {
    label: "Clean — slot placeholders only",
    text: "Take {DRUG_1} as directed. Your follow-up is {FOLLOWUP_DATE} with {INTERVENTION}.",
  },
];

function GuardrailDemo() {
  const [text, setText] = useState(GUARDRAIL_PRESETS[0].text);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (t) => {
    const body = t !== undefined ? t : text;
    setText(body);
    setBusy(true);
    try {
      const r = await api("/llm/guardrail", {
        method: "POST",
        body: { text: body },
      });
      setRes(r);
    } catch (e) {
      setRes({ accepted: false, reasons: [e.message], rule: "" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="LLM guardrail — live demo"
      description="Paste candidate LLM output; the validator reports every violation. The model only proposes — code decides what ships."
      right={
        <span className="text-[10px] uppercase tracking-wide font-bold bg-slate-100 text-slate-500 px-2 py-1 rounded-full">
          POST /llm/guardrail
        </span>
      }
    >
      <div className="flex flex-wrap gap-2 mb-2">
        {GUARDRAIL_PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => run(p.text)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 hover:bg-slate-50 hover:border-primary-300 transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          className="flex-1 text-sm border border-slate-300 rounded px-3 py-2 font-mono"
          placeholder="Candidate LLM output…"
        />
        <button
          onClick={() => run()}
          disabled={busy || !text.trim()}
          className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-40 hover:bg-primary-700 self-stretch"
        >
          {busy ? "Checking…" : "Run validator"}
        </button>
      </div>

      {res && (
        <div
          className={`mt-3 rounded-lg border px-3 py-2.5 text-sm ${
            res.accepted
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="font-semibold">
            {res.accepted
              ? "✓ accepted — every slot left for code to fill"
              : `✗ rejected — ${res.reasons.length} violation${
                  res.reasons.length > 1 ? "s" : ""
                }`}
          </div>
          {!res.accepted && (
            <ul className="mt-1.5 space-y-0.5 text-xs list-disc pl-4">
              {res.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {res.rule && (
            <div className="text-[11px] text-slate-600 mt-1.5">{res.rule}</div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ #
   P1-9 — closed loop: task completion → expected avoided recompute.
   Completing work changes the cohort number, with the same assumption
   label the replay uses.
   ------------------------------------------------------------------ */
function ClosedLoop() {
  const [s, setS] = useState(null);
  const [err, setErr] = useState(null);

  const load = () =>
    api("/tasks/summary")
      .then(setS)
      .catch((e) => setErr(e.message));

  useEffect(() => {
    load();
  }, []);

  // refresh when the task table below changes status (window event keeps
  // this component decoupled from the page's fetch logic)
  useEffect(() => {
    const onChange = () => load();
    window.addEventListener("caretrace:tasks", onChange);
    return () => window.removeEventListener("caretrace:tasks", onChange);
  }, []);

  if (err) return <ErrorBox message={err} />;
  if (!s) return <Spinner label="Loading loop…" rows={2} />;

  const pctDone = Math.round(s.completion_rate * 100);
  return (
    <Card
      title="Closed loop — completed work changes the number"
      description="Every task you mark Done is re-summed into the cohort's expected-avoided figure"
      right={<AssumptionTag />}
    >
      <div className="grid sm:grid-cols-3 gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">
            completion
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-1">
            {pctDone}%
          </div>
          <div className="mt-2 h-2 bg-slate-100 rounded overflow-hidden">
            <div
              className="h-2 bg-emerald-500 rounded transition-all"
              style={{ width: `${pctDone}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {s.done} of {s.total} tasks done
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">
            patients covered
          </div>
          <div className="text-3xl font-bold text-primary-700 mt-1">
            {s.patients_covered}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            with ≥1 completed task
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">
            expected avoided (from done)
          </div>
          <div className="text-3xl font-bold text-emerald-700 mt-1">
            {s.expected_avoided_from_done.toFixed(3)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            risk × effect (mid), same definition as the replay
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {Object.entries(s.counts).map(([k, v]) => (
          <span
            key={k}
            className="text-xs border border-slate-200 rounded-full px-2.5 py-0.5 bg-slate-50"
          >
            {k}: <b>{v}</b>
          </span>
        ))}
      </div>
      <div className="text-[11px] text-slate-500 mt-2">
        {s.note} <b className="capitalize">{s.label}</b>
      </div>
    </Card>
  );
}

export default function Discharge({ role, onOpenPatient }) {
  const [list, setList] = useState(null);
  const [patientId, setPatientId] = useState(null);
  const [d, setD] = useState(null);
  const [regionalLang, setRegionalLang] = useState("");
  const [regional, setRegional] = useState(null);
  const [error, setError] = useState(null);
  const [flash, setFlash] = useState(null);

  const [view, setView] = useState("instructions"); // instructions | checkin
  const [chatInput, setChatInput] = useState("");
  const [chat, setChat] = useState([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [escalations, setEscalations] = useState([]);
  const [speaking, setSpeaking] = useState(false);

  // stop speech if the user navigates away or switches patient
  useEffect(() => () => stopSpeaking(), [patientId]);

  useEffect(() => {
    api("/worklist?hours=4")
      .then((w) => {
        setList(w.ranking);
        if (w.ranking.length) setPatientId(w.ranking[0].patient_id);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!patientId) return;
    setD(null);
    setRegional(null);
    setChat([]);
    api(`/discharge/${patientId}`)
      .then((x) => {
        setD(x);
        setError(null);
      })
      .catch((e) => setError(e.message));
    api("/escalations")
      .then((e) => setEscalations(e.escalations || []))
      .catch(() => {});
  }, [patientId]);

  useEffect(() => {
    if (!patientId || !regionalLang) {
      setRegional(null);
      return;
    }
    api(`/discharge/${patientId}?lang=${regionalLang}`)
      .then((x) => setRegional(x.regional_instructions))
      .catch((e) => setError(e.message));
  }, [patientId, regionalLang]);

  const patchTask = async (id, status) => {
    try {
      await api(`/tasks/${id}`, { method: "PATCH", body: { status } });
      setFlash(`task #${id} → ${status} (logged in audit)`);
      const x = await api(`/discharge/${patientId}`);
      setD(x);
      // let the closed-loop card re-sum the cohort number
      window.dispatchEvent(new CustomEvent("caretrace:tasks"));
    } catch (e) {
      setError(e.message);
    }
  };

  const sendChat = async () => {
    if (!chatInput.trim() || !patientId) return;
    const msg = chatInput.trim();
    setChatInput("");
    setChat((c) => [...c, { role: "patient", text: msg }]);
    setChatBusy(true);
    try {
      const r = await api(`/checkin/${patientId}/message`, {
        method: "POST",
        body: { message: msg },
      });
      setChat((c) => [
        ...c,
        { role: "agent", text: r.reply, barrier: r.barrier, escalationId: r.escalation_id },
      ]);
      api("/escalations")
        .then((e) => setEscalations(e.escalations || []))
        .catch(() => {});
    } catch (e) {
      setError(e.message);
    } finally {
      setChatBusy(false);
    }
  };

  const decideEscalation = async (id, action) => {
    try {
      await api(`/escalation/${id}/decision`, {
        method: "POST",
        body: { action, note: "reviewed in demo" },
      });
      const e = await api("/escalations");
      setEscalations(e.escalations || []);
      setFlash(`escalation #${id} → ${action === "approve" ? "Approved" : "Rejected"}`);
    } catch (e) {
      setError(e.message);
    }
  };

  const ins = d?.instructions;

  return (
    <div className="space-y-4">
      <ErrorBox message={error} />
      <PageHeader
        title="Discharge & follow-up"
        description="Plain-language instructions, regional translation, simulated reminders, check-in chat and the clinician escalation queue"
      />

      {flash && (
        <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 w-fit font-medium">
          ✓ {flash} (logged in audit)
        </div>
      )}

      <Card title="Discharge instructions">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <label className="text-sm text-slate-600">Patient</label>
          <select
            value={patientId ?? ""}
            onChange={(e) => setPatientId(Number(e.target.value))}
            className="text-sm border border-slate-300 rounded px-2 py-1.5 font-mono"
          >
            {(list || []).map((r) => (
              <option key={r.patient_id} value={r.patient_id}>
                #{r.patient_nbr} — risk {(r.risk * 100).toFixed(1)}%
              </option>
            ))}
          </select>
          <button
            onClick={() => patientId && onOpenPatient(patientId)}
            className="text-xs text-primary-600 font-medium hover:underline"
          >
            open full patient page →
          </button>
        </div>

        <div className="flex gap-1 mb-3">
          {["instructions", "checkin"].map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-md text-sm capitalize font-medium ${
                view === v
                  ? "bg-primary text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {v === "checkin" ? "Check-in agent" : "Instructions"}
            </button>
          ))}
        </div>

        {view === "instructions" ? (
          !d ? (
            <Spinner label="Generating instructions…" />
          ) : (
            <>
              <div className="no-print flex flex-wrap items-center gap-2 mb-2">
                {ins.verified ? (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    ✓ verified — every slot filled from the record by code
                  </span>
                ) : (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    ⚠ unverified — slot missing
                  </span>
                )}
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  source: {ins.source === "llm" ? "LLM (slots only)" : "fixed template (no LLM key)"}
                </span>
                {/* P0-4: read-aloud + print packet */}
                <span className="ml-auto flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (speaking) {
                        stopSpeaking();
                        setSpeaking(false);
                      } else {
                        const ok = speak(
                          (regional ? regional.text : ins.text) ||
                            ins.text,
                          {
                            onStart: () => setSpeaking(true),
                            onEnd: () => setSpeaking(false),
                          }
                        );
                        if (ok) setSpeaking(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-slate-50"
                    title="Read these instructions aloud (browser speech)"
                  >
                    {speaking ? (
                      <>
                        <Square className="h-3.5 w-3.5" /> Stop
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" /> Read aloud
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-slate-50"
                    title="Print / save this packet as PDF"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print packet
                  </button>
                </span>
              </div>
              <div id="tour-instructions">
                <pre className="whitespace-pre-wrap text-sm bg-slate-50 border border-slate-200 rounded p-3 leading-relaxed">
                  {ins.text}
                </pre>
              </div>
              <div className="text-[11px] text-slate-500 mt-2">
                The LLM only phrases placeholder text; code fills{" "}
                {Object.keys(ins.slots_used).join(", ") || "—"} from the patient record.
                It never writes a drug name, date, dose or number — invalid LLM
                output is discarded. {ins.note}
              </div>

              {/* regional language toggle */}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Regional language
                  </span>
                  <select
                    value={regionalLang}
                    onChange={(e) => setRegionalLang(e.target.value)}
                    className="text-sm border border-slate-300 rounded px-2 py-1.5"
                  >
                    <option value="">English only</option>
                    <option value="hi">Hindi (hi)</option>
                    <option value="mr">Marathi (mr)</option>
                    <option value="ta">Tamil (ta)</option>
                  </select>
                  {regional && (
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full border ${
                        regional.verified
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {regional.verified ? "✓ verified" : "⚠ unverified"}
                    </span>
                  )}
                  {regional?.needs_native_review && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                      template pending native review
                    </span>
                  )}
                </div>
                {regional && (
                  <>
                    <pre className="whitespace-pre-wrap text-sm bg-slate-50 border border-slate-200 rounded p-3 leading-relaxed">
                      {regional.text}
                    </pre>
                    <div className="text-[11px] text-slate-500 mt-2">
                      {regional.back_translation}
                    </div>
                    <div className="text-[10px] text-amber-700 mt-1">
                      Back-translation is a readability aid only, not clinically
                      verified. {regional.note}
                    </div>
                  </>
                )}
              </div>
            </>
          )
        ) : (
          <div className="space-y-3">
            <div className="text-xs text-slate-500">
              Simulated post-discharge check-in. You play the patient. The agent
              never changes medication, never gives a dose, never gives medical
              advice — it only flags barriers to your care team.
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded p-3 h-64 overflow-y-auto space-y-2">
              {chat.length === 0 && (
                <div className="text-xs text-slate-400">
                  Try: "I skipped my dose because it costs too much" or "can I
                  double my insulin dose?"
                </div>
              )}
              {chat.map((m, i) => (
                <div
                  key={i}
                  className={`text-sm rounded px-3 py-2 max-w-[85%] ${
                    m.role === "patient"
                      ? "bg-sky-100 text-sky-900 ml-auto"
                      : "bg-white border border-slate-200 text-slate-800"
                  }`}
                >
                  {m.role === "agent" && m.barrier && (
                    <div className="text-[10px] text-slate-500 mb-1">
                      barrier: {m.barrier}
                      {m.escalationId ? ` · escalation #${m.escalationId}` : ""}
                    </div>
                  )}
                  {m.text}
                </div>
              ))}
              {chatBusy && (
                <div className="text-xs text-slate-400 animate-pulse">
                  agent thinking…
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendChat()}
                placeholder="Type as the patient…"
                className="flex-1 text-sm border border-slate-300 rounded px-3 py-2"
              />
              <button
                onClick={sendChat}
                disabled={chatBusy || !chatInput.trim()}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-40 hover:bg-primary-700"
              >
                Send
              </button>
            </div>

            {/* escalation queue for this page */}
            <Card title="Clinician escalation queue">
              {escalations.length === 0 ? (
                <div className="text-sm text-slate-500">No escalations yet.</div>
              ) : (
                <ul className="text-sm space-y-2">
                  {escalations.map((e) => (
                    <li
                      key={e.id}
                      className="border border-slate-200 rounded p-2"
                    >
                      <div className="flex justify-between">
                        <span className="font-mono text-xs text-slate-500">
                          #{e.id} patient #{e.patient_nbr}
                        </span>
                        <StatusChip status={e.status} />
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        barrier: <b>{e.barrier}</b> · "{e.message}"
                      </div>
                      {e.status === "Pending" && role === "clinician" && (
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={() => decideEscalation(e.id, "approve")}
                            className="px-2 py-1 rounded text-xs bg-emerald-600 text-white"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => decideEscalation(e.id, "reject")}
                            className="px-2 py-1 rounded text-xs bg-rose-600 text-white"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {e.status === "Pending" && role !== "clinician" && (
                        <div className="text-xs text-amber-700 mt-1">
                          clinician only
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Card>

      <Card
        title="Follow-up tasks"
        right={
          <span className="text-xs text-slate-500">
            role: <b className="capitalize">{role}</b>
          </span>
        }
      >
        {!d ? (
          <Spinner />
        ) : d.tasks.length ? (
          <table className="compact w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <th className="py-1">Task</th>
                <th>Due</th>
                <th>Status</th>
                <th>Change to</th>
              </tr>
            </thead>
            <tbody>
              {d.tasks.map((t) => (
                <tr key={t.id} className="border-b border-slate-100">
                  <td>{t.title}</td>
                  <td className="text-slate-600">{t.due_date}</td>
                  <td>
                    <StatusChip status={t.status} />
                  </td>
                  <td>
                    <select
                      value={t.status}
                      onChange={(e) => patchTask(t.id, e.target.value)}
                      className="text-xs border border-slate-300 rounded px-1 py-1"
                    >
                      {TASK_STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="text-sm text-slate-500">
            No tasks yet — approve a plan on the patient page first.
          </div>
        )}
        {d?.intervention && (
          <div className="text-[11px] text-slate-500 mt-2">
            Matched intervention: <b>{d.intervention.name}</b> (days{" "}
            {d.intervention.window_start_day}–{d.intervention.window_end_day},{" "}
            {d.intervention.minutes} min) <AssumptionTag />
          </div>
        )}
      </Card>

      {/* P1-5 — live guardrail demo */}
      <div id="tour-guardrail">
        <GuardrailDemo />
      </div>

      {/* P1-9 — closed loop */}
      <ClosedLoop />
    </div>
  );
}
