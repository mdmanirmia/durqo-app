"use client";

import { useState } from "react";
import { BadgeDollarSign, CircleDollarSign, Hourglass, HandCoins, TrendingUp } from "lucide-react";
import { fmtUSD } from "@/lib/format";

// Nov 28, 2026 ("Admin dashboard e koto taka sale holo amader commission
// income koto hoto etc o thakbe"): sales and Durqo's own income, worked out
// on the server from orders + withdrawal_requests (see the admin page).
//   Total sales        = paid orders (payment received, held, or released)
//   Commission earned  = Success Fee on released (completed) sales
//   Commission pending = Success Fee on paid sales still in transfer
//   Paid to sellers    = withdrawals marked paid (net of the Success Fee)
export type RevenuePeriod = "month" | "30d" | "year" | "all";

export interface RevenueMetrics {
  salesUsd: number;
  salesCount: number;
  commissionUsd: number;
  completedCount: number;
  pendingCommissionUsd: number;
  pendingCount: number;
  paidOutUsd: number;
  paidOutCount: number;
}

export interface RevenueMonth {
  label: string;
  salesUsd: number;
  commissionUsd: number;
}

const PERIODS: { id: RevenuePeriod; label: string }[] = [
  { id: "month", label: "This Month" },
  { id: "30d", label: "Last 30 Days" },
  { id: "year", label: "This Year" },
  { id: "all", label: "All Time" },
];

function money(n: number) {
  return n > 0 && n < 100 ? `$${n.toFixed(2)}` : fmtUSD(n);
}

export default function SalesRevenue({ periods, months }: { periods: Record<RevenuePeriod, RevenueMetrics>; months: RevenueMonth[] }) {
  const [period, setPeriod] = useState<RevenuePeriod>("all");
  const m = periods[period];
  const max = Math.max(1, ...months.map((x) => x.salesUsd));

  const cards = [
    {
      icon: TrendingUp,
      tile: "bg-[#0B1324] text-white",
      label: "Total sales",
      value: money(m.salesUsd),
      sub: `${m.salesCount} paid order${m.salesCount === 1 ? "" : "s"}`,
    },
    {
      icon: BadgeDollarSign,
      tile: "bg-brand text-white",
      label: "Commission earned",
      value: money(m.commissionUsd),
      sub: `Success Fee on ${m.completedCount} completed sale${m.completedCount === 1 ? "" : "s"}`,
      highlight: true,
    },
    {
      icon: Hourglass,
      tile: "bg-gold-soft text-[#8A6A0C]",
      label: "Commission pending",
      value: money(m.pendingCommissionUsd),
      sub: `${m.pendingCount} sale${m.pendingCount === 1 ? "" : "s"} still in transfer`,
    },
    {
      icon: HandCoins,
      tile: "bg-paper-sunk text-ink",
      label: "Paid out to sellers",
      value: money(m.paidOutUsd),
      sub: `${m.paidOutCount} withdrawal${m.paidOutCount === 1 ? "" : "s"} paid`,
    },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.05),0_8px_24px_-16px_rgba(11,19,36,0.18)]">
      <div className="flex flex-col gap-3 border-b border-rule px-5 pb-4 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0B1324] text-white">
            <CircleDollarSign size={16} />
          </div>
          <div>
            <h2 className="text-lg leading-tight">Sales &amp; revenue</h2>
            <p className="text-xs text-ink-faint">Sales on Durqo and the Success Fee Durqo earns from them (USD)</p>
          </div>
        </div>
        <div className="inline-flex shrink-0 gap-0.5 self-start overflow-x-auto rounded-xl border border-rule bg-paper-sunk p-1 sm:self-auto">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                period === p.id ? "bg-paper-raised text-ink shadow-[0_1px_3px_rgba(11,19,36,0.12)] ring-1 ring-rule" : "text-ink-faint hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 p-4 sm:gap-3 sm:p-5 xl:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className={`min-w-0 rounded-xl border p-3.5 sm:p-4 ${c.highlight ? "border-brand/30 bg-gradient-to-br from-brand-soft/80 to-brand-soft/20" : "border-rule bg-paper"}`}
          >
            <div className="flex items-center gap-2">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${c.tile}`}>
                <c.icon size={15} />
              </span>
              <span className="min-w-0 text-[0.8rem] font-medium leading-tight text-ink-soft sm:text-sm">{c.label}</span>
            </div>
            <div className={`mt-3 truncate text-[1.35rem] font-bold sm:text-[1.7rem] leading-none tracking-[-0.02em] tabular-nums ${c.highlight ? "text-brand-hover" : "text-ink"}`}>
              {c.value}
            </div>
            <div className="mt-1.5 text-xs text-ink-faint">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="border-t border-rule px-5 pb-5 pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">Last 12 months</h3>
          <div className="flex items-center gap-4 text-xs text-ink-faint">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0B1324] dark:bg-slate-300" /> Sales
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand" /> Commission
            </span>
          </div>
        </div>
        <div className="flex h-40 items-end gap-1.5 sm:gap-2">
          {months.map((mo) => (
            <div key={mo.label} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#0B1324] px-2.5 py-1.5 text-[0.7rem] text-white shadow-lg group-hover:block">
                <div className="font-semibold">{mo.label}</div>
                <div>Sales {money(mo.salesUsd)}</div>
                <div className="text-emerald-300">Commission {money(mo.commissionUsd)}</div>
              </div>
              <div className="flex h-full items-end justify-center gap-0.5">
                <div
                  className="w-1/2 max-w-[18px] rounded-t-[3px] bg-[#0B1324] transition-opacity group-hover:opacity-80 dark:bg-slate-300"
                  style={{ height: mo.salesUsd > 0 ? `${Math.max(2, (mo.salesUsd / max) * 100)}%` : "0%" }}
                />
                <div
                  className="w-1/2 max-w-[18px] rounded-t-[3px] bg-brand transition-opacity group-hover:opacity-80"
                  style={{ height: mo.commissionUsd > 0 ? `${Math.max(2, (mo.commissionUsd / max) * 100)}%` : "0%" }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-1.5 border-t border-rule pt-1.5 sm:gap-2">
          {months.map((mo) => (
            <div key={mo.label} className="min-w-0 flex-1 truncate text-center text-[0.65rem] text-ink-faint">
              <span className="sm:hidden">{mo.label.slice(0, 1)}</span>
              <span className="hidden sm:inline">{mo.label.slice(0, 3)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
