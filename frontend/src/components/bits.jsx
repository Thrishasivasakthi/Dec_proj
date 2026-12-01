import React from "react";

/* ------------------------------------------------------------------ #
   CareTrace design system — navy primary, shadowed white cards,
   gradient KPI tiles, pill badges. Same visual language as the
   certification-hub UI this is modelled on.
   ------------------------------------------------------------------ */

const CARD_BASE =
  "rounded-xl border border-slate-200/80 bg-white card-shadow overflow-hidden";

export function Card({ title, description, children, right, className = "", bodyClass = "p-5" }) {
  return (
    <section className={`${CARD_BASE} ${className}`}>
      {(title || right) && (
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            {description && (
              <p className="text-sm text-slate-500 mt-0.5">{description}</p>
            )}
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/** Chart-style card: title + description, no border, deeper shadow. */
export function ChartCard({ title, description, children, right }) {
  return (
    <Card
      title={title}
      description={description}
      right={right}
      className="border-0"
    >
      {children}
    </Card>
  );
}

/** Gradient KPI tile with an icon chip (Maverick MetricCard). */
const METRIC_ACCENTS = {
  default: {
    bg: "from-slate-50 to-white",
    icon: "bg-primary/10 text-primary",
    value: "text-primary",
  },
  success: {
    bg: "from-emerald-50/80 to-white",
    icon: "bg-emerald-100 text-emerald-700",
    value: "text-emerald-700",
  },
  warning: {
    bg: "from-amber-50/80 to-white",
    icon: "bg-amber-100 text-amber-700",
    value: "text-amber-700",
  },
  danger: {
    bg: "from-red-50/80 to-white",
    icon: "bg-red-100 text-red-700",
    value: "text-red-700",
  },
  accent: {
    bg: "from-indigo-50/80 to-white",
    icon: "bg-indigo-100 text-indigo-700",
    value: "text-indigo-700",
  },
};

export function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  variant = "default",
  onClick,
}) {
  const accent = METRIC_ACCENTS[variant] || METRIC_ACCENTS.default;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`w-full text-left overflow-hidden rounded-xl border-0 card-shadow bg-gradient-to-br ${accent.bg} ${
        onClick ? "transition hover:-translate-y-0.5 hover:shadow-lg" : ""
      }`}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {title}
            </p>
            <p className={`text-3xl font-bold mt-2 tracking-tight ${accent.value}`}>
              {value}
            </p>
            {subtitle && (
              <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
            )}
            {trend && (
              <p className="text-xs font-medium text-emerald-600 mt-1.5">
                {trend}
              </p>
            )}
          </div>
          {Icon && (
            <div className={`rounded-xl p-2.5 shrink-0 ${accent.icon}`}>
              <Icon className="h-5 w-5" />
            </div>
          )}
        </div>
      </div>
    </Tag>
  );
}

/** Gradient hero banner with glass tiles. */
export function Hero({ eyebrow, title, description, tiles = [], actions }) {
  return (
    <div className="hero-gradient rounded-2xl p-6 lg:p-8 text-white card-shadow-lg mb-6 relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-10"
        style={{
          backgroundImage:
            "radial-gradient(circle at 80% 20%, white 0%, transparent 50%)",
        }}
      />
      <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-indigo-200 text-sm font-medium mb-1">{eyebrow}</p>
          )}
          <h2 className="text-2xl lg:text-3xl font-bold tracking-tight">
            {title}
          </h2>
          {description && (
            <p className="text-indigo-100/80 text-sm mt-2 max-w-lg">
              {description}
            </p>
          )}
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </div>
        {tiles.length > 0 && (
          <div className="flex flex-wrap gap-3 lg:gap-4 shrink-0">
            {tiles.map((t) => (
              <div
                key={t.label}
                className="text-center px-4 py-3 rounded-xl glass-tile min-w-[104px]"
              >
                <p className="text-3xl font-bold whitespace-nowrap">{t.value}</p>
                <p className="text-xs text-indigo-200 mt-1">{t.label}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions, back }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
      <div className="min-w-0">
        {back && (
          <button
            onClick={back.onClick}
            className="text-sm text-primary-600 hover:text-primary-800 font-medium mb-1"
          >
            {back.label || "← back"}
          </button>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        {description && (
          <p className="text-slate-500 mt-1 text-sm">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 flex-wrap">{actions}</div>
      )}
    </div>
  );
}

export function AssumptionTag({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${className}`}
      title="Synthetic, seeded effect size — an assumption, not a prediction"
    >
      assumption, not a prediction
    </span>
  );
}

const STATUS_STYLES = {
  Pending: "bg-amber-50 text-amber-700",
  Approved: "bg-emerald-50 text-emerald-700",
  Edited: "bg-blue-50 text-blue-700",
  Rejected: "bg-red-50 text-red-700",
  Due: "bg-slate-100 text-slate-700",
  Done: "bg-emerald-50 text-emerald-700",
  Missed: "bg-red-50 text-red-700",
  Escalated: "bg-violet-50 text-violet-700",
  "Below cutoff": "bg-slate-100 text-slate-500",
  "Not flagged": "bg-slate-100 text-slate-500",
  "No modifiable driver": "bg-slate-100 text-slate-500",
};

export function StatusChip({ status }) {
  const cls = STATUS_STYLES[status] || "bg-slate-100 text-slate-600";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cls}`}
    >
      {status}
    </span>
  );
}

export function Delta({ value }) {
  if (value > 0)
    return (
      <span className="text-emerald-600 text-xs font-semibold">▲ {value}</span>
    );
  if (value < 0)
    return (
      <span className="text-red-600 text-xs font-semibold">
        ▼ {Math.abs(value)}
      </span>
    );
  return <span className="text-slate-400 text-xs">—</span>;
}

/** Compact stat tile (kept for dense rows). */
export function Stat({ label, value, sub, accent = "text-slate-900" }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-3 card-shadow">
      <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">
        {label}
      </div>
      <div className={`text-xl font-bold mt-1 ${accent}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm font-medium card-shadow">
      {message}
    </div>
  );
}

/** Skeleton loader instead of a bare text line. */
export function Spinner({ label = "Loading…", rows = 4 }) {
  return (
    <div className="space-y-3 py-2" role="status" aria-label={label}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {label}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-lg bg-slate-200/80"
          style={{ height: i === 0 ? 64 : 44 }}
        />
      ))}
    </div>
  );
}

export function EmptyState({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <div className="rounded-full bg-slate-100 p-4 mb-4">
        <svg
          className="h-8 w-8 text-slate-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M20 13V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7" />
          <path d="M16 19l2 2 4-4" />
        </svg>
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="text-sm text-slate-500 mt-1 max-w-sm">{description}</p>
      )}
    </div>
  );
}
