"use client";

import { useState } from "react";
import { BarChart3, Table2, Wallet } from "lucide-react";
import ConnectedBadge from "@/components/ConnectedBadge";
import TrendChart from "@/components/charts/TrendChart";
import ProofGalleryButton from "@/components/ProofGalleryButton";
import { fmtUSD, monthLabel } from "@/lib/format";
import { incomeWindow } from "@/lib/income-averages";

interface MonthlyIncomePoint {
  month: string;
  income?: number;
  [key: string]: string | number | undefined;
}

// Proof-of-Income card for the listing detail page (Sep 2026 premium
// redesign, v2) — the whole section IS this one card: icon+heading header
// (matching every other section's SectionCard chrome in page.tsx, though
// this component has to build that chrome itself since it's a client
// component and page.tsx's SectionCard helper is server-only), a
// chart/table toggle, the 3/6/12-month averages and trailing-12-month
// total the seller-verification spec asked to have surfaced here, and the
// proof-of-income gallery button inside the same card footer rather than
// a separate floating button below it.
export default function IncomeHistoryPanel({
  data,
  images,
  connected,
}: {
  data: MonthlyIncomePoint[];
  images?: string[];
  /** 28 Dec 2026 (owner): revenue read from a connected source (YouTube), updated daily. */
  connected?: { source: string; syncedAt: string | null; note?: string } | null;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");

  // Last 3 / 6 / 12 completed calendar months; a month without income
  // counts as $0 (see src/lib/income-averages.ts).
  const w3 = incomeWindow(data, 3);
  const w6 = incomeWindow(data, 6);
  const w12 = incomeWindow(data, 12);
  // Table view: every reported month, oldest first (unchanged).
  const withIncome = data.filter((d): d is { month: string; income: number } => typeof d.income === "number");

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-hover">
            <Wallet size={17} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink sm:text-lg">Proof of Revenue</h2>
            <p className="mt-0.5 text-xs text-ink-faint">
              {connected
                ? `Read from ${connected.source}, last 12 months · updated daily${
                    connected.syncedAt ? ` · last ${new Date(connected.syncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""
                  }`
                : "Monthly revenue, last 12 months"}
            </p>
          </div>
          {connected && <ConnectedBadge />}
        </div>
        <div className="flex items-center gap-1 rounded-md border border-rule-strong bg-paper p-0.5">
          <button
            type="button"
            onClick={() => setView("chart")}
            aria-label="Show chart view"
            aria-pressed={view === "chart"}
            className={`grid h-7 w-7 place-items-center rounded transition-colors ${
              view === "chart" ? "bg-brand text-white" : "text-ink-faint hover:text-ink"
            }`}
          >
            <BarChart3 size={14} />
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            aria-label="Show table view"
            aria-pressed={view === "table"}
            className={`grid h-7 w-7 place-items-center rounded transition-colors ${
              view === "table" ? "bg-brand text-white" : "text-ink-faint hover:text-ink"
            }`}
          >
            <Table2 size={14} />
          </button>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {view === "chart" ? (
          <TrendChart data={data} dataKey="income" color="#10B981" format="usd" />
        ) : (
          <div className="max-h-[220px] overflow-y-auto overflow-x-auto rounded-md border border-rule">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-paper-sunk">
                <tr>
                  <th className="mono px-3 py-2 text-xs font-normal uppercase tracking-wide text-ink-faint">Month</th>
                  <th className="mono px-3 py-2 text-right text-xs font-normal uppercase tracking-wide text-ink-faint">Income</th>
                </tr>
              </thead>
              <tbody>
                {withIncome.map((d) => (
                  <tr key={d.month} className="border-t border-rule">
                    <td className="px-3 py-2 text-ink-soft">{monthLabel(d.month)}</td>
                    <td className="mono px-3 py-2 text-right text-ink">{fmtUSD(d.income)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {connected?.note && <p className="mt-3 text-xs leading-5 text-ink-faint">{connected.note}</p>}

        <div className="mt-5 border-t border-rule pt-5">
          <h4 className="mb-3 text-sm font-semibold text-ink">Revenue Averages</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <div className="text-xs text-ink-faint">Last 3 Month Average</div>
              <div className={`mono text-lg font-semibold ${w3.average > 0 ? "text-brand-hover" : "text-ink"}`}>{fmtUSD(w3.average)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-faint">Last 6 Month Average</div>
              <div className={`mono text-lg font-semibold ${w6.average > 0 ? "text-brand-hover" : "text-ink"}`}>{fmtUSD(w6.average)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-faint">Last 12 Month Average</div>
              <div className={`mono text-lg font-semibold ${w12.average > 0 ? "text-brand-hover" : "text-ink"}`}>{fmtUSD(w12.average)}</div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-rule pt-5">
          <span className="text-sm font-semibold text-ink">Total Revenue (Last 12 Months)</span>
          <span className={`mono text-lg font-bold ${w12.total > 0 ? "text-brand-hover" : "text-ink"}`}>{fmtUSD(w12.total)}</span>
        </div>
      </div>

      {/* The "View Proof of Income Images" trigger lives inside this same
          card, in its own footer strip, rather than as a separate floating
          button below it. */}
      {/* 28 Dec 2026 (owner): read from a connected account, so no screenshots are needed. */}
      {!connected && (
        <div className="border-t border-rule px-5 py-4 sm:px-6">
          <ProofGalleryButton label="Proof of Revenue" images={images} count={4} />
        </div>
      )}
    </div>
  );
}
