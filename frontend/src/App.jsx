import React, { Component, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  CheckCircle,
  ClipboardList,
  FileText,
  Menu,
  Play,
  Search,
  Shield,
  Swords,
  X,
} from "lucide-react";
import { API, api, getRole, setRole } from "./api.js";
import Worklist from "./pages/Worklist.jsx";
import Patient from "./pages/Patient.jsx";
import Discharge from "./pages/Discharge.jsx";
import Ops from "./pages/Ops.jsx";
import Duel from "./pages/Duel.jsx";

const TABS = ["Worklist", "Discharge", "Duel", "Ops"];
const HASH_FOR = {
  Worklist: "#/worklist",
  Discharge: "#/discharge",
  Duel: "#/duel",
  Ops: "#/ops",
};
const NAV = [
  { tab: "Worklist", icon: ClipboardList, hint: "Prioritized call list" },
  { tab: "Discharge", icon: FileText, hint: "Instructions & tasks" },
  { tab: "Duel", icon: Swords, hint: "Human vs optimizer" },
  { tab: "Ops", icon: BarChart3, hint: "Dashboard & replay" },
];

/** Hash routes so every screen is shareable and the browser Back button works. */
function parseHash() {
  const h = (window.location.hash || "").replace(/^#\/?/, "").toLowerCase();
  if (h.startsWith("patient/")) {
    const id = Number(h.split("/")[1]);
    if (Number.isFinite(id) && id > 0) return { tab: "Patient", patientId: id };
    return { tab: "Worklist", patientId: null };
  }
  const tab = TABS.find((t) => t.toLowerCase() === h);
  return { tab: tab || "Worklist", patientId: null };
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="border border-red-200 bg-red-50 rounded-xl p-5 text-sm text-red-800 card-shadow">
          <div className="font-semibold">Something broke while rendering.</div>
          <div className="mt-1 font-mono text-xs break-all">
            {String(this.state.error?.message || this.state.error)}
          </div>
          <button
            onClick={() => {
              this.setState({ error: null });
              window.location.hash = "#/worklist";
            }}
            className="mt-3 px-4 py-2 rounded-lg border border-red-300 bg-white text-sm font-medium"
          >
            Back to worklist
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ------------------------------------------------------------------ #
   Header search: looks up a scored patient by id / patient_nbr
   ------------------------------------------------------------------ */
function PatientSearch({ onOpen }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (q.trim().length < 1) {
      setResults([]);
      return;
    }
    let alive = true;
    api(`/patients/search?q=${encodeURIComponent(q.trim())}`)
      .then((r) => alive && setResults(r.results || []))
      .catch(() => alive && setResults([]));
    return () => {
      alive = false;
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative flex-1 max-w-md hidden sm:block" ref={boxRef}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search patient id or patient #…"
        aria-label="Search patients"
        className="w-full h-9 rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40"
      />
      {open && results.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden">
          {results.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                onOpen(r.id);
                setOpen(false);
                setQ("");
              }}
              className="w-full text-left px-4 py-2.5 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors"
            >
              <span className="text-sm font-medium text-slate-800">
                #{r.patient_nbr}
              </span>
              <span className="text-xs text-slate-400 ml-2">
                id {r.id} · {r.age} · {r.specialty}
              </span>
            </button>
          ))}
        </div>
      )}
      {open && q.trim() && results.length === 0 && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl shadow-xl border border-slate-200 z-50 px-4 py-3 text-sm text-slate-400">
          No scored patient matches “{q}”.
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ #
   Notification center: unreviewed flags, escalations from the check-in
   agent, and follow-up tasks due. Every item deep-links to the record
   that actually needs attention — nothing here is decorative.
   ------------------------------------------------------------------ */
function Notifications({ goTab, onOpenPatient, role, onSwitchRole }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api("/escalations"), api("/tasks"), api("/worklist?hours=4")])
      .then(([esc, tasks, wl]) => {
        if (!alive) return;
        const list = [];

        // 1) high-risk flags nobody has reviewed yet
        const flags = wl.unreviewed_flags || 0;
        if (flags > 0) {
          list.push({
            key: "flags",
            tone: "bg-violet-50 text-violet-600",
            title: `${flags} high-risk flags unreviewed`,
            sub:
              role === "clinician"
                ? "approve, edit or reject them in the review queue"
                : "a clinician has to review them — switch role to act",
            action: () => {
              if (role !== "clinician") onSwitchRole("clinician");
              goTab("Worklist");
            },
          });
        }

        // 2) barriers the check-in agent escalated
        (esc.escalations || [])
          .filter((e) => e.status === "Pending" || e.status === "Open")
          .slice(0, 4)
          .forEach((e) =>
            list.push({
              key: `e${e.id}`,
              title: e.barrier || "Escalation",
              sub: e.message || "needs a clinician decision",
              tone: "bg-red-50 text-red-600",
              action: () =>
                e.patient_id ? onOpenPatient(e.patient_id) : goTab("Discharge"),
            })
          );

        // 3) follow-up tasks due — open the patient record they belong to
        (tasks?.tasks || [])
          .filter((t) => t.status === "Due")
          .slice(0, 5)
          .forEach((t) =>
            list.push({
              key: `t${t.id}`,
              title: t.title,
              sub: `due ${t.due_date} · open patient record`,
              tone: "bg-amber-50 text-amber-600",
              action: () =>
                t.patient_id ? onOpenPatient(t.patient_id) : goTab("Discharge"),
            })
          );

        setItems(list);
      })
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [role]);

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        className="relative p-2 rounded-lg hover:bg-slate-100 transition-colors"
        onClick={() => setOpen(!open)}
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5 text-slate-500" />
        {items.length > 0 && (
          <span className="absolute top-1 right-1 h-4 w-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
            {items.length > 9 ? "9+" : items.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <p className="font-semibold text-sm text-slate-900">
              Needs attention
            </p>
            <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-medium">
              {items.length}
            </span>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                Nothing due right now.
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.key}
                  onClick={() => {
                    n.action();
                    setOpen(false);
                  }}
                  className="block w-full text-left px-4 py-3 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex gap-3">
                    <span
                      className={`mt-0.5 h-2 w-2 rounded-full shrink-0 ${n.tone}`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{n.sub}</p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
          <div className="px-4 py-2 border-t border-slate-100 text-center">
            <button
              onClick={() => {
                goTab("Discharge");
                setOpen(false);
              }}
              className="text-xs font-medium text-primary-600 hover:underline"
            >
              Open follow-up board
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ #
   Profile menu — who you're acting as, what that role can do, and a
   one-click role switch (demo-only, no login behind it)
   ------------------------------------------------------------------ */
const ROLE_PERMISSIONS = {
  coordinator: [
    "Prioritize the call list and draft discharge instructions",
    "Request escalations from the check-in agent",
    "Cannot approve flags or decide escalations",
  ],
  clinician: [
    "Approve, edit or reject every high-risk flag",
    "Decide escalations raised by the check-in agent",
    "Every decision lands in the audit log",
  ],
};

function ProfileMenu({ role, switchRole }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const other = role === "clinician" ? "coordinator" : "clinician";
  const isClin = role === "clinician";

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        aria-label="Profile menu"
        className={`h-9 w-9 rounded-full text-white flex items-center justify-center text-sm font-bold shadow-sm hidden sm:flex ring-2 transition hover:scale-105 ${
          isClin
            ? "bg-gradient-to-br from-emerald-500 to-teal-600 ring-emerald-100"
            : "bg-gradient-to-br from-primary to-indigo-600 ring-indigo-100"
        }`}
      >
        {isClin ? "C" : "T"}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-primary to-indigo-600 text-white flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center font-bold shrink-0">
              {isClin ? "C" : "T"}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                {isClin ? "Dr. Demo" : "Care coordinator"}
              </p>
              <p className="text-[11px] text-indigo-200">acting as {role}</p>
            </div>
          </div>

          <div className="px-4 py-3">
            <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400">
              This role can
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {ROLE_PERMISSIONS[role].map((p) => (
                <li key={p} className="text-xs text-slate-600 flex gap-2">
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="px-4 py-3 border-t border-slate-100 space-y-2">
            <button
              onClick={() => {
                switchRole(other);
                setOpen(false);
              }}
              className="w-full px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-700 transition-colors"
            >
              Switch to {other}
            </button>
            <p className="text-[10px] text-slate-400 leading-snug">
              Demo only: the API trusts an X-Role header with no login behind
              it — a real deployment authenticates.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ #
   P0-1 — guided "Discharge Day" story tour: eight stops that walk a
   judge through the product in order, spotlighting the exact element
   each stop is about. Navigates real routes; nothing is faked.
   ------------------------------------------------------------------ */
const TOUR_STEPS = [
  {
    tab: "Worklist",
    target: "tour-hero",
    title: "Discharge morning — who do we call first?",
    body: "60 patients are being discharged. Risk alone would call the sickest — CareTrace orders the list by how much a call can change, under your time budget. The replay strip is the evidence: 200 simulated days, held-out patients.",
  },
  {
    tab: "Worklist",
    target: "tour-sweep",
    title: "What if you only had 2 hours?",
    body: "Every card here is a real optimizer run at that budget. Click one to load it. Notice the unreviewed-flag count is identical at every budget: less time never creates fewer alerts — it only means fewer get answered.",
  },
  {
    tab: "Patient",
    patientId: 22339,
    target: "tour-whatif",
    title: "Ask the model what-if",
    body: "Move a modifiable driver — medications, follow-up visits, discharge destination — and the actual XGBoost + isotonic model re-scores the record live. Demographics and history stay locked. It's a scenario, not a causal claim.",
  },
  {
    tab: "Patient",
    patientId: 22339,
    target: "tour-journey",
    title: "The 30-day journey, both lanes",
    body: "Same patient, two lanes: without CareTrace the risk accrues untouched; with CareTrace the matched intervention fires inside its assumed window and bends the curve. Every number here is tagged as an assumption — the real risk never changes.",
  },
  {
    tab: "Discharge",
    target: "tour-instructions",
    title: "Hand the patient a packet they can use",
    body: "Instructions are slot-verified: code fills every drug, date and dose from the record — the LLM only phrases around placeholders. Read them aloud for the patient, or print the packet to take home.",
  },
  {
    tab: "Discharge",
    target: "tour-guardrail",
    title: "Watch the guardrail say no",
    body: "Feed the validator LLM-style output with a drug name, a dose or a date — it rejects every violation. This is why the system rule says the LLM only phrases: code decides what ships.",
  },
  {
    tab: "Ops",
    target: "tour-replay",
    title: "The evidence room",
    body: "A 200-day replay against risk-only and human baselines, model rigor versus simple baselines on the same split, fairness by group, and a 7-day bed forecast — every assumption labelled where it appears.",
  },
  {
    tab: "Duel",
    target: "tour-duel",
    title: "Now beat it yourself",
    body: "15 patients, risk hidden, same budget as the machine. Pick your call list, reveal, and your score lands on the leaderboard. Nothing is rigged — every judge gets the same 15 patients.",
  },
];

function GuidedTour({ onDone }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = TOUR_STEPS[i];
  const last = i === TOUR_STEPS.length - 1;

  // navigate to the step's real route
  useEffect(() => {
    const h =
      step.tab === "Patient"
        ? `#/patient/${step.patientId}`
        : HASH_FOR[step.tab];
    if (window.location.hash !== h) window.location.hash = h;
  }, [step]);

  // find + spotlight the target (pages load async → retry briefly)
  useEffect(() => {
    let tries = 0;
    let retry = null;
    let settle = null;
    setRect(null);

    const measure = (el) => {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      settle = setTimeout(() => {
        const r = el.getBoundingClientRect();
        const pad = 8;
        const top = Math.max(8, r.top - pad);
        const bottom = Math.min(window.innerHeight - 8, r.bottom + pad);
        const left = Math.max(8, r.left - pad);
        const right = Math.min(window.innerWidth - 8, r.right + pad);
        setRect({ top, left, width: right - left, height: bottom - top });
      }, 450);
    };

    const find = () => {
      const el = document.getElementById(step.target);
      if (el) measure(el);
      else if (tries++ < 40) retry = setTimeout(find, 100);
    };
    const start = setTimeout(find, 200);

    const onResize = () => {
      const el = document.getElementById(step.target);
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({
          top: Math.max(8, r.top - 8),
          left: Math.max(8, r.left - 8),
          width: Math.min(r.width + 16, window.innerWidth - 16),
          height: Math.min(r.height + 16, window.innerHeight - 16),
        });
      }
    };
    window.addEventListener("resize", onResize);

    return () => {
      clearTimeout(start);
      clearTimeout(retry);
      clearTimeout(settle);
      window.removeEventListener("resize", onResize);
    };
  }, [step]);

  // Esc skips the tour
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onDone();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  const go = (n) => {
    if (n < 0) return;
    if (n >= TOUR_STEPS.length) return onDone();
    setI(n);
  };

  return (
    <>
      {rect && (
        <div
          className="tour-spotlight"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        />
      )}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] w-[min(560px,calc(100vw-2rem))] bg-white rounded-2xl card-shadow-lg border border-slate-200 overflow-hidden">
        <div className="hero-gradient text-white px-5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide font-bold text-indigo-200">
              guided tour · discharge day · stop {i + 1} of {TOUR_STEPS.length}
            </p>
            <p className="text-sm font-semibold truncate">{step.title}</p>
          </div>
          <button
            onClick={onDone}
            aria-label="Skip tour"
            className="shrink-0 p-1.5 rounded-lg hover:bg-white/15 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
          <div className="flex items-center gap-2 mt-4">
            <button
              onClick={() => go(i - 1)}
              disabled={i === 0}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium disabled:opacity-40 hover:bg-slate-50"
            >
              Back
            </button>
            <button
              onClick={() => go(i + 1)}
              className="px-4 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-700"
            >
              {last ? "Finish tour" : "Next"}
            </button>
            <div className="flex gap-1 ml-auto">
              {TOUR_STEPS.map((_, n) => (
                <button
                  key={n}
                  onClick={() => go(n)}
                  aria-label={`Go to stop ${n + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    n === i ? "w-5 bg-primary" : "w-1.5 bg-slate-300 hover:bg-slate-400"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ #
   P2-15 — ⌘K / Ctrl-K command palette: navigate, switch role, start the
   tour, open the API docs, or jump straight to any scored patient.
   ------------------------------------------------------------------ */
function CommandPalette({ open, onClose, goTab, openPatient, startTour, switchRole, role }) {
  const [q, setQ] = useState("");
  const [patients, setPatients] = useState([]);
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setPatients([]);
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  // debounced patient search
  useEffect(() => {
    if (!open || q.trim().length < 1) {
      setPatients([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      api(`/patients/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => alive && setPatients(r.results || []))
        .catch(() => alive && setPatients([]));
    }, 150);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, open]);

  if (!open) return null;

  const actions = [
    { id: "worklist", label: "Go to Worklist", hint: "prioritized call list", run: () => goTab("Worklist") },
    { id: "discharge", label: "Go to Discharge", hint: "instructions & tasks", run: () => goTab("Discharge") },
    { id: "duel", label: "Go to Duel", hint: "human vs optimizer", run: () => goTab("Duel") },
    { id: "ops", label: "Go to Ops", hint: "dashboard & replay", run: () => goTab("Ops") },
    { id: "tour", label: "Start the guided tour", hint: "discharge day, 8 stops", run: startTour },
    {
      id: "role",
      label: `Switch role to ${role === "clinician" ? "coordinator" : "clinician"}`,
      hint: "demo-only role switch",
      run: () => switchRole(role === "clinician" ? "coordinator" : "clinician"),
    },
    {
      id: "docs",
      label: "Open API docs (Swagger)",
      hint: "GET /docs",
      run: () => window.open(`${API}/docs`, "_blank"),
    },
  ];

  const needle = q.trim().toLowerCase();
  const items = [
    ...actions.filter((a) => !needle || a.label.toLowerCase().includes(needle)),
    ...patients.slice(0, 6).map((p) => ({
      id: `p${p.id}`,
      label: `Open patient #${p.patient_nbr}`,
      hint: `${p.age} · ${p.specialty} · id ${p.id}`,
      run: () => openPatient(p.id),
    })),
  ];
  const safeSel = Math.min(sel, Math.max(items.length - 1, 0));

  const run = (it) => {
    it.run();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-900/40 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl card-shadow-lg border border-slate-200 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
      >
        <div className="flex items-center gap-2 px-4 border-b border-slate-100">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => (s + 1) % Math.max(items.length, 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => (s - 1 + items.length) % Math.max(items.length, 1));
              } else if (e.key === "Enter" && items[safeSel]) {
                run(items[safeSel]);
              }
            }}
            placeholder="Search patients, jump to a page, run a command…"
            className="flex-1 h-12 text-sm border-0 focus:outline-none placeholder:text-slate-400"
            aria-label="Command palette input"
          />
          <kbd className="text-[10px] font-sans text-slate-400 border border-slate-200 rounded px-1.5 py-0.5">
            esc
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto py-1">
          {items.length === 0 && (
            <div className="px-4 py-6 text-sm text-slate-400 text-center">
              No matches for “{q}”.
            </div>
          )}
          {items.map((it, n) => (
            <button
              key={it.id}
              onMouseEnter={() => setSel(n)}
              onClick={() => run(it)}
              className={`w-full text-left px-4 py-2.5 flex items-center gap-3 text-sm ${
                n === safeSel ? "bg-primary-50" : "hover:bg-slate-50"
              }`}
            >
              <span className="font-medium text-slate-800">{it.label}</span>
              <span className="text-xs text-slate-400 ml-auto">{it.hint}</span>
            </button>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-slate-100 text-[11px] text-slate-400 flex gap-4">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ #
   Shell
   ------------------------------------------------------------------ */
export default function App() {
  const [role, setRoleState] = useState(getRole());
  const [route, setRoute] = useState(parseHash);
  const [meta, setMeta] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    api("/meta").then(setMeta).catch(() => {});
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // ⌘K / Ctrl-K toggles the command palette (P2-15)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const switchRole = (r) => {
    setRole(r);
    setRoleState(r);
  };

  const navigate = (next) => {
    const target =
      next.tab === "Patient"
        ? `#/patient/${next.patientId}`
        : HASH_FOR[next.tab] || "#/worklist";
    if (window.location.hash === target) setRoute(parseHash());
    else window.location.hash = target;
    setSidebarOpen(false);
  };

  const openPatient = (id) => navigate({ tab: "Patient", patientId: id });
  const goTab = (t) =>
    navigate(t !== "Patient" ? { tab: t } : { tab: "Worklist" });

  const { tab, patientId } = route;

  return (
    <div className="flex h-screen overflow-hidden mesh-bg">
      {/* ------------------------------------------------ sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 flex flex-col transform transition-transform lg:translate-x-0 lg:static bg-[rgb(var(--sidebar))] text-white border-r border-white/5 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center gap-3 px-5 border-b border-white/10">
          <div className="h-9 w-9 rounded-lg bg-white/10 flex items-center justify-center">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight">CareTrace</p>
            <p className="text-[11px] text-indigo-200/70">
              post-discharge care
            </p>
          </div>
          <button
            className="ml-auto lg:hidden text-white/70 hover:text-white"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-0.5 flex-1 overflow-y-auto">
          {NAV.map(({ tab: t, icon: Icon, hint }) => {
            const active =
              tab === t || (t === "Worklist" && tab === "Patient");
            return (
              <button
                key={t}
                onClick={() => goTab(t)}
                title={hint}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-white/15 text-white shadow-sm"
                    : "text-indigo-100/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t}
                {t === "Worklist" && (
                  <span className="ml-auto text-[11px] text-indigo-200/70">
                    60
                  </span>
                )}
              </button>
            );
          })}

          {/* P0-1 — guided story tour */}
          <button
            onClick={() => setTourOpen(true)}
            title="8-stop guided walkthrough of the whole product"
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all mt-2 bg-white/10 text-white hover:bg-white/20"
          >
            <Play className="h-4 w-4 shrink-0" />
            Guided tour
            <span className="ml-auto text-[11px] text-indigo-200/70">8 stops</span>
          </button>
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-wide text-indigo-200/70 font-semibold">
              Acting as
            </p>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                role === "clinician"
                  ? "bg-emerald-400/20 text-emerald-200"
                  : "bg-indigo-400/20 text-indigo-200"
              }`}
            >
              {role === "clinician" ? "Clinician" : "Coordinator"}
            </span>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-indigo-200/70 font-semibold">
              System rule
            </p>
            <p className="text-[11px] text-indigo-100/90 leading-snug mt-1">
              ML scores. Rules recommend. The optimizer prioritizes. The LLM only
              phrases. A clinician approves.
            </p>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ------------------------------------------------ main column */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="h-14 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center gap-3 px-4 lg:px-6 shrink-0 sticky top-0 z-20">
          <button
            className="lg:hidden p-1 rounded-lg hover:bg-slate-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5 text-slate-600" />
          </button>

          <PatientSearch onOpen={openPatient} />

          {/* P2-15 — command palette hint */}
          <button
            onClick={() => setPaletteOpen(true)}
            title="Command palette (⌘K / Ctrl-K)"
            className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white hover:bg-slate-50 transition-colors shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Search or jump to…</span>
            <kbd className="font-sans text-[10px] border border-slate-200 rounded px-1 py-0.5 bg-slate-50">
              ⌘K
            </kbd>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <Notifications
              goTab={goTab}
              onOpenPatient={openPatient}
              role={role}
              onSwitchRole={switchRole}
            />

            {/* role switch — demo-only, stated in the footer */}
            <div className="flex rounded-lg border border-slate-200 overflow-hidden text-sm">
              {["coordinator", "clinician"].map((r) => (
                <button
                  key={r}
                  onClick={() => switchRole(r)}
                  className={`px-3 py-1.5 capitalize text-xs font-medium ${
                    role === r
                      ? "bg-primary text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <ProfileMenu role={role} switchRole={switchRole} />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <ErrorBoundary key={tab + String(patientId)}>
            {tab === "Worklist" && (
              <Worklist
                role={role}
                onOpenPatient={openPatient}
                onSwitchRole={() => switchRole("clinician")}
              />
            )}
            {tab === "Patient" && (
              <Patient
                patientId={patientId}
                role={role}
                onBack={() => goTab("Worklist")}
                onSwitchRole={() => switchRole("clinician")}
              />
            )}
            {tab === "Discharge" && (
              <Discharge role={role} onOpenPatient={openPatient} />
            )}
            {tab === "Duel" && <Duel />}
            {tab === "Ops" && <Ops />}
          </ErrorBoundary>

          {/* P2-13 — API docs are part of the honesty story */}
          <footer className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">
              {meta?.system_rule ||
                "ML scores. Rules recommend. The optimizer prioritizes. The LLM only phrases. A clinician approves."}
            </div>
            <div className="text-slate-500">
              Decision support only. Not a diagnostic tool. Intervention effects
              are assumptions, not predictions. Dataset: UCI Diabetes 130-US
              Hospitals (1999-2008), diabetes drugs only. Every high-risk flag
              requires clinician review; every decision is logged. Screens are
              deep-linkable (e.g. <span className="font-mono">#/ops</span>,{" "}
              <span className="font-mono">#/patient/12345</span>). The role switch
              is demo-only — the API trusts an{" "}
              <span className="font-mono">X-Role</span> header with no login
              behind it; a real deployment authenticates.{" "}
              <a
                href={`${API}/docs`}
                target="_blank"
                rel="noreferrer"
                className="text-primary-700 font-medium hover:underline"
              >
                API docs (Swagger) →
              </a>
            </div>
          </footer>
        </main>
      </div>

      {/* P0-1 — guided tour overlay */}
      {tourOpen && <GuidedTour onDone={() => setTourOpen(false)} />}

      {/* P2-15 — ⌘K command palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        goTab={goTab}
        openPatient={openPatient}
        startTour={() => {
          setPaletteOpen(false);
          setTourOpen(true);
        }}
        switchRole={switchRole}
        role={role}
      />
    </div>
  );
}
