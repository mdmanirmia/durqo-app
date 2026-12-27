"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { grantMembership, endMembership } from "@/app/dashboard/admin/membership-actions";

export type MemberRow = { userId: string; name: string; email: string | null; status: string; endsAt: string | null; source: string; note: string | null; active: boolean };

const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "no end date");

export default function AdminMembership({ rows }: { rows: MemberRow[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [days, setDays] = useState("30");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
        <h3 className="font-semibold text-ink">Give a test membership</h3>
        <p className="mt-1 text-sm text-ink-soft">No payment. Use it to try the paid benefits with a test account.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_110px_minmax(0,2fr)_auto]">
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Account email" className="rounded-xl border border-rule bg-paper px-3 py-2.5 text-sm" />
          <input value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} placeholder="Days" className="rounded-xl border border-rule bg-paper px-3 py-2.5 text-sm" />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="rounded-xl border border-rule bg-paper px-3 py-2.5 text-sm" />
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await grantMembership(email, Number(days), note);
                setMsg(r.ok ? { ok: true, text: "Membership given." } : { ok: false, text: r.error });
                if (r.ok) {
                  setEmail("");
                  setNote("");
                  router.refresh();
                }
              })
            }
            className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
          >
            Give
          </button>
        </div>
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-[#047857]" : "text-danger"}`}>{msg.text}</p>}
      </div>

      <div className="rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
        <h3 className="font-semibold text-ink">Members ({rows.filter((r) => r.active).length} active)</h3>
        {rows.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No memberships yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-rule text-sm">
            {rows.map((r) => (
              <li key={r.userId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium text-ink">
                    {r.name} <span className="font-normal text-ink-soft">{r.email}</span>
                  </p>
                  <p className="text-xs text-ink-soft">
                    {r.source === "admin_grant" ? "Given by admin" : r.source} · until {day(r.endsAt)}
                    {r.note ? ` · ${r.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.active ? "bg-brand-soft text-brand-strong" : "bg-paper-sunk text-ink-soft"}`}>{r.active ? "Active" : r.status === "cancelled" ? "Ended" : "Expired"}</span>
                  {r.active && (
                    <button type="button" disabled={pending} onClick={() => start(async () => { await endMembership(r.userId); router.refresh(); })} className="text-xs text-ink-soft hover:text-danger">
                      End
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
