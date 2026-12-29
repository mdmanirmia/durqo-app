"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BarChart3 } from "lucide-react";
import { setSaleExcluded } from "@/app/dashboard/admin/sale-records-actions";

export type SaleRow = { orderId: string; category: string; price: number; profit: number | null; revenue: number | null; completedAt: string; excluded: boolean; reason: string | null; filled: boolean };
export type CategoryReady = { category: string; sales: number; on: boolean };

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// Step 22 (Dec 26, 2026): real Durqo sales behind the free valuation.
export default function SalesDataPanel({ rows, ready, minSales }: { rows: SaleRow[]; ready: CategoryReady[]; minSales: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  return (
    <section className="mb-8 rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <h3 className="flex items-center gap-2 font-semibold text-ink">
        <BarChart3 size={17} className="text-brand-strong" /> Valuations from real Durqo sales
      </h3>
      <p className="mt-1 text-sm text-ink-soft">
        A category switches to real sale prices on its own once it has {minSales} completed sales with known income in the last 24 months. Until then the
        free valuation uses typical multiples. Test sales and sales where the buyer is the seller are never counted.
      </p>
      {ready.length === 0 ? (
        <p className="mt-3 rounded-xl bg-paper px-4 py-3 text-sm text-ink-soft">No completed sales recorded yet. Every category uses typical multiples.</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {ready.map((c) => (
            <span key={c.category} className={`rounded-full px-3 py-1 text-xs font-semibold ${c.on ? "bg-brand-soft text-brand-strong" : "bg-paper-sunk text-ink-soft"}`}>
              {c.category}: {c.sales} of {minSales} {c.on ? "· using real sales" : ""}
            </span>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason, needed to leave a sale out (e.g. test sale, related buyer)"
          className="mt-4 w-full rounded-xl border border-rule bg-paper px-3 py-2 text-sm"
        />
      )}
      {rows.length > 0 && (
        <ul className="mt-2 divide-y divide-rule text-sm">
          {rows.map((r) => (
            <li key={r.orderId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className={r.excluded ? "text-ink-faint line-through" : "text-ink"}>
                {r.category} · sold for <b>{usd(r.price)}</b> on {r.completedAt.slice(0, 10)} ·{" "}
                {r.filled ? (r.profit != null ? `profit ${usd(r.profit)}/mo` : r.revenue != null ? `revenue ${usd(r.revenue)}/mo` : "no income recorded") : "income being read"}
                {r.excluded && r.reason ? ` · left out: ${r.reason}` : ""}
              </span>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setErr(null);
                    const res = await setSaleExcluded(r.orderId, !r.excluded, r.excluded ? "" : reason);
                    if (!res.ok) return setErr(res.error);
                    setReason("");
                    router.refresh();
                  })
                }
                className="text-xs font-semibold text-ink-soft hover:text-ink"
              >
                {r.excluded ? "Count it again" : "Leave out"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </section>
  );
}
