"use client";

import { useState } from "react";
import { countryFlagEmoji, countryName } from "@/lib/countries";
import { iso2FromIso3 } from "@/lib/iso3";

// 28 Dec 2026 (owner): top Google search queries, pages and countries for the
// last 12 months, read from the seller's connected Search Console (updated daily).
export type GscTopRow = { key: string; clicks: number; impressions: number; ctr: number | null; position: number | null };

const TABS = [
  { id: "queries", label: "Queries", head: "Search query" },
  { id: "pages", label: "Pages", head: "Page" },
  { id: "countries", label: "Countries", head: "Country" },
] as const;

const num = (n: number) => n.toLocaleString("en-US");

function pagePath(u: string) {
  try {
    const x = new URL(u);
    return `${x.pathname}${x.search}` || "/";
  } catch {
    return u;
  }
}

export default function GscTopTables({ queries, pages, countries }: { queries: GscTopRow[]; pages: GscTopRow[]; countries: GscTopRow[] }) {
  const data = { queries, pages, countries };
  const first = (TABS.find((t) => data[t.id].length)?.id ?? "queries") as (typeof TABS)[number]["id"];
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>(first);
  if (!queries.length && !pages.length && !countries.length) return null;
  const rows = data[tab];
  const head = TABS.find((t) => t.id === tab)!.head;
  return (
    <div className="border-t border-rule px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">Top 10 by clicks, last 12 months</p>
        <div className="flex rounded-lg border border-rule bg-paper p-0.5 text-xs font-semibold" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 ${tab === t.id ? "bg-brand-strong text-white" : "text-ink-soft hover:text-ink"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-ink-faint">Nothing reported by Google for this yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-rule">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-paper-sunk text-left text-xs uppercase tracking-wide text-ink-faint">
              <tr>
                <th className="px-4 py-2.5 font-medium">{head}</th>
                <th className="px-4 py-2.5 text-right font-medium">Clicks</th>
                <th className="px-4 py-2.5 text-right font-medium">Impressions</th>
                <th className="px-4 py-2.5 text-right font-medium">CTR</th>
                <th className="px-4 py-2.5 text-right font-medium">Position</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const iso2 = tab === "countries" ? iso2FromIso3(r.key) : null;
                return (
                  <tr key={r.key} className="border-t border-rule">
                    <td className="max-w-[260px] truncate px-4 py-2.5 text-ink" title={r.key}>
                      {tab === "countries" ? (
                        <span className="flex items-center gap-2">
                          <span className="text-base leading-none">{countryFlagEmoji(iso2) || "🌐"}</span>
                          {(iso2 && countryName(iso2)) || r.key.toUpperCase()}
                        </span>
                      ) : tab === "pages" ? (
                        pagePath(r.key)
                      ) : (
                        r.key
                      )}
                    </td>
                    <td className="mono px-4 py-2.5 text-right font-semibold">{num(r.clicks)}</td>
                    <td className="mono px-4 py-2.5 text-right">{num(r.impressions)}</td>
                    <td className="mono px-4 py-2.5 text-right">{r.ctr !== null ? `${r.ctr}%` : "-"}</td>
                    <td className="mono px-4 py-2.5 text-right">{r.position ?? "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
