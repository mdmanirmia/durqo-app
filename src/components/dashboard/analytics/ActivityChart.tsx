"use client";

import { useState } from "react";

export type ChartPoint = { bucket: string; active_users: number; logins: number; page_views: number; active_seconds: number };

const METRICS = [
  { key: "active_users", label: "Active users" },
  { key: "logins", label: "Logins" },
  { key: "page_views", label: "Page views" },
  { key: "active_seconds", label: "Time active" },
] as const;
type MetricKey = (typeof METRICS)[number]["key"];

function fmtValue(key: MetricKey, v: number) {
  if (key !== "active_seconds") return v.toLocaleString("en-US");
  const m = Math.round(v / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}
function fmtBucket(b: string, bucket: string) {
  const d = new Date(`${b}T00:00:00Z`);
  if (bucket === "month") return d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export default function ActivityChart({
  points,
  bucket,
  initial = "active_users",
  singleUser = false,
}: {
  points: ChartPoint[];
  bucket: string;
  initial?: MetricKey;
  singleUser?: boolean;
}) {
  const metrics = singleUser ? METRICS.filter((m) => m.key !== "active_users") : METRICS;
  const [metric, setMetric] = useState<MetricKey>(initial);
  const [hover, setHover] = useState<number | null>(null);
  const values = points.map((p) => p[metric]);
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  const h = hover != null ? points[hover] : null;
  const unit = bucket === "day" ? "per day" : bucket === "week" ? "per week" : "per month";

  return (
    <div className="rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{METRICS.find((m) => m.key === metric)?.label} {unit}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-ink">
            {h ? fmtValue(metric, h[metric]) : metric === "active_users" ? `${Math.max(...values, 0)} max` : fmtValue(metric, total)}
          </p>
          <p className="text-xs text-ink-faint">{h ? fmtBucket(h.bucket, bucket) + (bucket === "week" ? " week" : "") : metric === "active_users" ? "busiest period in range" : "total in range"}</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl bg-paper-sunk p-1">
          {metrics.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMetric(m.key)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${metric === m.key ? "bg-paper-raised text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex h-44 items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {points.map((p, i) => {
          const v = p[metric];
          const pct = (v / max) * 100;
          return (
            <button
              key={p.bucket}
              type="button"
              aria-label={`${fmtBucket(p.bucket, bucket)}: ${fmtValue(metric, v)}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onClick={() => setHover(i)}
              className="group relative flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className={`block w-full rounded-t-[5px] transition-colors ${hover === i ? "bg-[#0B1324]" : v > 0 ? "bg-emerald-500/80 group-hover:bg-emerald-600" : "bg-rule"}`}
                style={{ height: v > 0 ? `max(${pct}%, 4px)` : "2px" }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-[3px] text-[10px] text-ink-faint">
        {points.map((p, i) => (
          <span key={p.bucket} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">
            {i % labelEvery === 0 ? fmtBucket(p.bucket, bucket) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
