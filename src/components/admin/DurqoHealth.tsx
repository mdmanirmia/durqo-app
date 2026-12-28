"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import { HEALTH_RULES, keptAfterFee, type HealthData, type PeriodKey, type PeriodNumbers } from "@/lib/admin-health";

// Step 11 (26 Dec 2026): "Health of Durqo". The numbers that matter, each
// with the rule for what is counted, so nothing is inflated or guessed.

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "all", label: "All time" },
];
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Change({ now, before }: { now: number; before: number | undefined }) {
  if (before == null) return null;
  if (now === before) return <span className="text-xs text-ink-soft">same as before</span>;
  const up = now > before;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${up ? "text-brand-strong" : "text-danger"}`}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {up ? "+" : ""}
      {now - before} vs previous
    </span>
  );
}

function Tile({ label, value, rule, change }: { label: string; value: number | string; rule: string; change?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-rule bg-paper p-4">
      <p className="text-[13px] font-medium text-ink-soft">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      <div className="mt-0.5 min-h-[18px]">{change}</div>
      <p className="mt-2 flex gap-1.5 text-xs leading-5 text-ink-soft">
        <Info size={13} className="mt-0.5 shrink-0" />
        {rule}
      </p>
    </div>
  );
}

export default function DurqoHealth({ data }: { data: HealthData }) {
  const [period, setPeriod] = useState<PeriodKey>("30d");
  const { current, previous } = data.periods[period];
  const prev = (k: keyof PeriodNumbers) => previous?.[k];

  return (
    <section className="mb-8 rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg">Health of Durqo</h2>
          <p className="text-sm text-ink-soft">Real activity only. Each number says exactly what it counts.</p>
        </div>
        <div className="flex rounded-lg border border-rule bg-paper p-0.5 text-sm" role="tablist">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              onClick={() => setPeriod(p.key)}
              className={`rounded-md px-3 py-1.5 font-medium ${period === p.key ? "bg-brand text-white" : "text-ink-soft hover:text-ink"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 28 Dec 2026 (owner: "same data koekbar"): only the numbers that change
          with the period are here. Live, verified and earning listings and
          sales are in the summary cards at the top; the per-sale table is its
          own card under Sales & revenue (SaleCostsTable below). */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Tile label="Real buyers" value={current.realBuyers} rule={HEALTH_RULES.realBuyers} change={<Change now={current.realBuyers} before={prev("realBuyers")} />} />
        <Tile label="New sellers" value={current.newSellers} rule={HEALTH_RULES.newSellers} change={<Change now={current.newSellers} before={prev("newSellers")} />} />
        <Tile label="New accounts" value={current.newAccounts} rule={HEALTH_RULES.newAccounts} change={<Change now={current.newAccounts} before={prev("newAccounts")} />} />
        <Tile label="Valuation requests" value={current.valuations} rule={HEALTH_RULES.valuations} change={<Change now={current.valuations} before={prev("valuations")} />} />
        <Tile label="Offers made" value={`${current.offers} (${current.offersAccepted} accepted)`} rule={HEALTH_RULES.offers} change={<Change now={current.offers} before={prev("offers")} />} />
      </div>
    </section>
  );
}

export function SaleCostsTable({ data }: { data: HealthData }) {
  return (
    <section className="mb-6 rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <h2 className="text-lg">Income and costs per sale</h2>
      <p className="text-xs leading-5 text-ink-soft">
        Completed orders (a buyer buying their own listing is left out). Durqo fee uses today&rsquo;s fee tiers. The payment fee is
        what Stripe or SSLCommerz actually kept, recorded from 26 Dec 2026; older orders show &ldquo;not recorded&rdquo;. &ldquo;Durqo
        keeps&rdquo; is only shown when both are in US dollars; nothing is converted or estimated.
      </p>
      {!data.sales.length ? (
        <p className="mt-2 text-sm text-ink-soft">No completed sales yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-ink-soft">
              <tr>
                <th className="py-2 pr-4">Business</th>
                <th className="py-2 pr-4">Completed</th>
                <th className="py-2 pr-4 text-right">Sale price</th>
                <th className="py-2 pr-4 text-right">Durqo fee</th>
                <th className="py-2 pr-4 text-right">Payment fee</th>
                <th className="py-2 text-right">Durqo keeps</th>
              </tr>
            </thead>
            <tbody>
              {data.sales.map((s) => {
                const kept = keptAfterFee(s);
                return (
                  <tr key={s.orderId} className="border-t border-rule">
                    <td className="py-2 pr-4 font-medium text-ink">{s.title}</td>
                    <td className="py-2 pr-4 whitespace-nowrap text-ink-soft">{s.completedAt ? new Date(s.completedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "-"}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{usd(s.price)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{usd(s.durqoFee)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums text-ink-soft">
                      {s.paymentFee == null ? "not recorded" : `${s.paymentFee.toFixed(2)} ${s.paymentFeeCurrency ?? ""}`}
                    </td>
                    <td className="py-2 text-right tabular-nums">{kept == null ? <span className="text-ink-soft">-</span> : usd(kept)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
