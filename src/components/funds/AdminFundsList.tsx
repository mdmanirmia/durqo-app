"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FUNDS_DOC_LABEL, type FundsDocKind } from "@/lib/funds";
import { openFundsProof, rejectFundsProof, verifyFundsProof } from "@/lib/actions/funds";

export type AdminFundsRow = { id: string; buyerName: string; buyerEmail: string | null; legalName: string | null; idVerified: boolean; priority?: boolean; doc_kind: string; declared_amount_usd: number | null; note: string | null; created_at: string };

export default function AdminFundsList({ rows }: { rows: AdminFundsRow[] }) {
  const router = useRouter();
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [text, setText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  if (!rows.length) return <p className="mt-3 text-sm text-ink-soft">Nothing waiting for review.</p>;
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => (
        <li key={r.id} className="rounded-xl border border-rule bg-paper-raised p-4 text-sm">
          <p className="font-semibold text-ink">
            {r.buyerName} <span className="font-normal text-ink-soft">{r.buyerEmail}</span>
            {/* Step 20: members are reviewed first; the check itself is the same. */}
            {r.priority && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-strong">Review first (member)</span>}
          </p>
          <p className="text-ink-soft">
            {FUNDS_DOC_LABEL[r.doc_kind as FundsDocKind] ?? r.doc_kind} · buyer says about ${Math.round(Number(r.declared_amount_usd ?? 0)).toLocaleString("en-US")} ·
            ID {r.idVerified ? `verified${r.legalName ? ` (${r.legalName})` : ""}` : "not verified"}
            {r.note ? ` · "${r.note}"` : ""}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            Check: the name matches the buyer&rsquo;s ID, the date is within 30 days, the bank looks real, and nothing looks edited. Convert
            to US dollars yourself and confirm only what you can see.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await openFundsProof(r.id);
                  if (res.ok) window.open(res.url, "_blank", "noopener");
                  else setMsg((m) => ({ ...m, [r.id]: res.error }));
                })
              }
              className="rounded-lg border border-rule px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand"
            >
              Open (5-minute link)
            </button>
            <input
              inputMode="decimal"
              placeholder="Confirmed US$"
              value={amount[r.id] ?? ""}
              onChange={(e) => setAmount((a) => ({ ...a, [r.id]: e.target.value.replace(/[^0-9.]/g, "") }))}
              className="w-36 rounded-lg border border-rule bg-paper px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await verifyFundsProof(r.id, Number(amount[r.id] ?? 0), text[r.id] ?? "");
                  if (res.ok) router.refresh();
                  else setMsg((m) => ({ ...m, [r.id]: res.error }));
                })
              }
              className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white"
            >
              Verify funds
            </button>
            <input
              placeholder="Reason (if not confirmed) / note"
              value={text[r.id] ?? ""}
              onChange={(e) => setText((t) => ({ ...t, [r.id]: e.target.value }))}
              className="min-w-[180px] flex-1 rounded-lg border border-rule bg-paper px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await rejectFundsProof(r.id, text[r.id] ?? "");
                  if (res.ok) router.refresh();
                  else setMsg((m) => ({ ...m, [r.id]: res.error }));
                })
              }
              className="rounded-lg px-2 py-1.5 text-xs font-semibold text-danger"
            >
              Not confirmed
            </button>
          </div>
          {msg[r.id] && <p className="mt-1 text-xs text-danger">{msg[r.id]}</p>}
          <p className="mt-1 text-[11px] text-ink-faint">The file is deleted from storage as soon as you decide.</p>
        </li>
      ))}
    </ul>
  );
}
