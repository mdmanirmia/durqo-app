"use client";

import { useCallback, useState } from "react";
import { Loader2, Search } from "lucide-react";
import TrendChart from "@/components/charts/TrendChart";
import ConnectedBadge from "@/components/ConnectedBadge";
import { fmtNumber } from "@/lib/format";
import { countryFlagEmoji, countryName } from "@/lib/countries";
import { iso2FromIso3 } from "@/lib/iso3";

// 28 Dec 2026 (owner: "GA er moto"): the connected Google Search Console panel
// on the listing page, built like the Google Analytics panel: date ranges,
// a chart over time, totals, and top queries, pages, countries and devices.
// First paint uses the daily-synced last 12 months; other ranges are read live.
export type GscRow = { key: string; clicks: number; impressions: number; ctr: number | null; position: number | null };
export type GscPanelReport = {
  label: string;
  clicks: number;
  impressions: number;
  ctr: number | null;
  position: number | null;
  daily: { date: string; clicks: number; impressions: number }[];
  topQueries: GscRow[];
  topPages: GscRow[];
  topCountries: GscRow[];
  topDevices?: GscRow[];
  syncedAt: string;
  indexing?: { checked: number; indexed: number; notIndexed: number; inSitemaps: number; checkedAt: string } | null;
};

type Preset = "7d" | "30d" | "90d" | "12m" | "16m" | "custom";
const PRESETS: { key: Preset; label: string }[] = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "12m", label: "Last 12 months" },
  { key: "16m", label: "Last 16 months" },
  { key: "custom", label: "Custom" },
];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86400000));

function pagePath(u: string) {
  try {
    const x = new URL(u);
    return `${x.pathname}${x.search}` || "/";
  } catch {
    return u;
  }
}

function BarList({ title, rows, label }: { title: string; rows: { name: React.ReactNode; key: string; clicks: number; impressions: number }[]; label: string }) {
  if (!rows.length) return null;
  const max = rows[0]?.clicks || 1;
  return (
    <div className="border-t border-rule px-5 py-5 sm:px-6">
      <p className="mono mb-3 text-xs font-semibold uppercase tracking-wide text-ink">{title}</p>
      <div className="mb-1.5 flex items-center gap-3">
        <span className="w-44 shrink-0 text-[0.65rem] uppercase tracking-wide text-ink-faint">{label}</span>
        <span className="flex-1" />
        <span className="mono w-16 shrink-0 text-right text-[0.65rem] uppercase tracking-wide text-ink-faint">Clicks</span>
        <span className="mono w-20 shrink-0 text-right text-[0.65rem] uppercase tracking-wide text-ink-faint">Impressions</span>
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-3">
            <span className="w-44 shrink-0 truncate text-sm text-ink-soft" title={r.key}>
              {r.name}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-sunk">
              <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${Math.max(2, Math.round((r.clicks / max) * 100))}%` }} />
            </div>
            <span className="mono w-16 shrink-0 text-right text-xs text-ink-faint">{fmtNumber(r.clicks)}</span>
            <span className="mono w-20 shrink-0 text-right text-xs text-ink-faint">{fmtNumber(r.impressions)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function GscLivePanel({
  listingId,
  initial,
  indexedPages,
  nonIndexedPages,
}: {
  listingId: string;
  initial: GscPanelReport;
  indexedPages?: number;
  nonIndexedPages?: number;
}) {
  const [rep, setRep] = useState(initial);
  const [preset, setPreset] = useState<Preset>("12m");
  const [metric, setMetric] = useState<"clicks" | "impressions">("clicks");
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(iso(new Date()));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (p: Preset, start?: string, end?: string) => {
      setLoading(true);
      setError(null);
      try {
        const q = new URLSearchParams({ listingId, range: p });
        if (p === "custom" && start && end) {
          q.set("start", start);
          q.set("end", end);
        }
        const res = await fetch(`/api/google-extra/gsc-report?${q.toString()}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error || "Couldn't load this range.");
        setRep(body as GscPanelReport);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't load this range.");
      } finally {
        setLoading(false);
      }
    },
    [listingId]
  );

  const idx = initial.indexing ?? null;
  const chart = rep.daily.map((d) => ({ month: d.date, clicks: d.clicks, impressions: d.impressions }));
  const tiles = [
    { label: "Total Clicks", value: fmtNumber(rep.clicks) },
    { label: "Total Impressions", value: fmtNumber(rep.impressions) },
    { label: "Average CTR", value: rep.ctr !== null ? `${rep.ctr}%` : "-" },
    { label: "Avg. Position", value: rep.position !== null ? String(rep.position) : "-" },
    // 28 Dec 2026: from Google when it could be read (pages in the sitemaps), else what the seller typed.
    ...(idx
      ? [
          { label: "Indexed Pages", value: fmtNumber(idx.indexed) },
          { label: "Non-Indexed Pages", value: fmtNumber(idx.notIndexed) },
        ]
      : [
          ...(indexedPages !== undefined ? [{ label: "Indexed Pages", value: fmtNumber(indexedPages) }] : []),
          ...(nonIndexedPages !== undefined ? [{ label: "Non-Indexed Pages", value: fmtNumber(nonIndexedPages) }] : []),
        ]),
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-center justify-between gap-2 border-b border-rule px-5 py-4 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
            <Search size={17} />
          </span>
          <h2 className="text-base font-semibold text-ink sm:text-lg">Google Search Console Data</h2>
        </div>
        <ConnectedBadge />
      </div>

      <div className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="mono text-xs uppercase tracking-wide text-ink-faint">Date Range</span>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                disabled={loading}
                aria-pressed={preset === p.key}
                onClick={() => {
                  setPreset(p.key);
                  setError(null);
                  if (p.key !== "custom") void load(p.key);
                }}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                  preset === p.key ? "border-brand bg-brand text-white" : "border-rule-strong bg-paper text-ink-soft hover:border-brand hover:text-brand-hover"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {loading && (
            <span className="flex items-center gap-1.5 text-xs text-ink-faint">
              <Loader2 size={12} className="animate-spin" /> Loading…
            </span>
          )}
        </div>

        {preset === "custom" && (
          <div className="mb-4 flex flex-wrap items-end gap-2 rounded-md border border-rule bg-paper p-3">
            <label className="flex flex-col gap-1 text-xs text-ink-faint">
              From
              <input type="date" value={from} min={daysAgo(486)} max={to} onChange={(e) => setFrom(e.target.value)} className="rounded-md border border-rule-strong bg-paper-raised px-2 py-1 text-sm text-ink" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-ink-faint">
              To
              <input type="date" value={to} min={from} max={iso(new Date())} onChange={(e) => setTo(e.target.value)} className="rounded-md border border-rule-strong bg-paper-raised px-2 py-1 text-sm text-ink" />
            </label>
            <button
              type="button"
              disabled={loading}
              onClick={() => (from && to && from <= to ? void load("custom", from, to) : setError("Pick a valid start and end date."))}
              className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              Apply
            </button>
          </div>
        )}

        {error && <p className="mb-3 text-xs text-danger">{error}</p>}

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-md border border-rule bg-paper p-0.5 text-xs font-semibold">
            {(["clicks", "impressions"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetric(m)}
                className={`rounded px-2.5 py-1 ${metric === m ? "bg-brand-strong text-white" : "text-ink-soft hover:text-ink"}`}
              >
                {m === "clicks" ? "Clicks over time" : "Impressions over time"}
              </button>
            ))}
          </div>
          <span className="text-xs text-ink-faint">{rep.label}</span>
        </div>
        <TrendChart data={chart} dataKey={metric} color={metric === "clicks" ? "#2563EB" : "#7C3AED"} format="number" />
      </div>

      <div className="border-t border-rule p-5 sm:p-6">
        <div className={`grid grid-cols-2 gap-3 ${tiles.length > 4 ? "sm:grid-cols-3 lg:grid-cols-6" : "sm:grid-cols-4"}`}>
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl border border-[#BFDBFE]/60 bg-[#EFF6FF]/60 p-4">
              <div className="mono text-lg font-bold leading-tight tracking-tight text-brand-strong sm:text-xl">{t.value}</div>
              <div className="mono mt-1.5 text-[0.7rem] font-medium uppercase tracking-wider text-[#1D4ED8]/70">{t.label}</div>
            </div>
          ))}
        </div>
        {idx ? (
          <p className="mt-3 text-xs text-ink-faint">
            Indexed pages: Google checked {fmtNumber(idx.checked)} page{idx.checked === 1 ? "" : "s"} from this site&rsquo;s sitemaps
            {idx.inSitemaps > idx.checked ? ` (of ${fmtNumber(idx.inSitemaps)} listed)` : ""} on{" "}
            {new Date(idx.checkedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}; checked again about weekly.
          </p>
        ) : indexedPages !== undefined || nonIndexedPages !== undefined ? (
          <p className="mt-3 text-xs text-ink-faint">Indexed and non-indexed pages are as reported by the seller.</p>
        ) : null}
      </div>

      <BarList title="Top Search Queries" label="Query" rows={rep.topQueries.map((r) => ({ ...r, name: r.key }))} />
      <BarList title="Top Pages" label="Page" rows={rep.topPages.map((r) => ({ ...r, name: <span className="mono">{pagePath(r.key)}</span> }))} />
      <BarList
        title="Clicks by Country"
        label="Country"
        rows={rep.topCountries.map((r) => {
          const c2 = iso2FromIso3(r.key);
          return { ...r, name: <span>{countryFlagEmoji(c2) || "🌐"} {(c2 && countryName(c2)) || r.key.toUpperCase()}</span> };
        })}
      />
      {rep.topDevices && rep.topDevices.length > 0 && (
        <BarList title="Clicks by Device" label="Device" rows={rep.topDevices.map((r) => ({ ...r, name: r.key.charAt(0) + r.key.slice(1).toLowerCase() }))} />
      )}

      <p className="border-t border-rule px-5 py-3 text-xs text-ink-faint sm:px-6">
        {preset === "12m" && rep === initial ? "Last synced" : "Loaded"}{" "}
        {new Date(rep.syncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · read directly from this seller&rsquo;s
        connected Google Search Console, updated daily. Google keeps 16 months of data; the last 2 to 3 days can still change.
      </p>
    </div>
  );
}
