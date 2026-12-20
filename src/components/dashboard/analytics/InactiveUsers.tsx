"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, Send } from "lucide-react";
import { sendDailySummaryNow, sendWinbackEmails } from "@/app/dashboard/admin/analytics/actions";

export type InactiveRow = { id: string; name: string; email: string; role: string; lastActive: string; lastEmailed: string | null; emailedRecently: boolean; href: string };

// Dec 20, 2026: verified users who haven't been back for a while, with a
// one-click "We miss you" email.
export function InactiveUsers({ rows, days, basePath, rangeQuery }: { rows: InactiveRow[]; days: number; basePath: string; rangeQuery: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [role, setRole] = useState("all");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const shown = useMemo(() => rows.filter((r) => role === "all" || r.role === role), [rows, role]);
  const eligible = shown.filter((r) => !r.emailedRecently);
  const allPicked = eligible.length > 0 && eligible.every((r) => picked.has(r.id));

  function toggle(id: string) {
    const n = new Set(picked);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setPicked(n);
    setConfirming(false);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-rule p-3">
        <div className="flex gap-1 rounded-lg bg-paper-sunk p-1">
          {[14, 30, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => router.push(`${basePath}?${rangeQuery}&inactive=${d}#inactive`)}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${days === d ? "bg-paper-raised text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              {d}+ days
            </button>
          ))}
        </div>
        <div className="flex gap-1 rounded-lg bg-paper-sunk p-1">
          {["all", "buyer", "seller"].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${role === r ? "bg-paper-raised text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              {r === "all" ? "All" : r === "buyer" ? "Buyers" : "Sellers"}
            </button>
          ))}
        </div>
        <span className="text-xs text-ink-faint">{shown.length} users</span>
        <div className="ml-auto flex items-center gap-2">
          {picked.size > 0 && !confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Mail size={14} /> Email {picked.size} selected
            </button>
          )}
          {confirming && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 ring-1 ring-amber-200">
              Send &ldquo;We miss you&rdquo; to {picked.size}?
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await sendWinbackEmails([...picked]);
                    setMsg(`Sent to ${r.sent}${r.skipped ? `, skipped ${r.skipped}` : ""}.`);
                    setPicked(new Set());
                    setConfirming(false);
                    router.refresh();
                  })
                }
                className="rounded-md bg-brand px-2.5 py-1 font-semibold text-white disabled:opacity-60"
              >
                {pending ? "Sending…" : "Yes, send"}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="rounded-md bg-white px-2.5 py-1 font-semibold text-ink ring-1 ring-rule">
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
      {msg && <p className="border-b border-rule bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{msg}</p>}
      {shown.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-ink-faint">Everyone has been active in the last {days} days.</p>
      ) : (
        <div className="max-h-[520px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-[1] bg-paper-sunk">
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allPicked}
                    onChange={() => {
                      setPicked(allPicked ? new Set() : new Set(eligible.map((r) => r.id)));
                      setConfirming(false);
                    }}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </th>
                <th className="px-2 py-2.5">User</th>
                <th className="hidden px-2 py-2.5 sm:table-cell">Last active</th>
                <th className="px-3 py-2.5 text-right">Emailed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {shown.map((r) => (
                <tr key={r.id} className={picked.has(r.id) ? "bg-emerald-50/60" : "hover:bg-paper-sunk/50"}>
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.name}`}
                      disabled={r.emailedRecently}
                      checked={picked.has(r.id)}
                      onChange={() => toggle(r.id)}
                      className="h-4 w-4 accent-emerald-600 disabled:opacity-30"
                    />
                  </td>
                  <td className="max-w-[260px] px-2 py-2.5">
                    <Link href={r.href} className="block truncate font-semibold text-ink hover:text-brand-hover">
                      {r.name}
                    </Link>
                    <span className="block truncate text-xs text-ink-faint">
                      <span className="capitalize">{r.role}</span> · {r.email}
                      <span className="sm:hidden"> · {r.lastActive}</span>
                    </span>
                  </td>
                  <td className="hidden whitespace-nowrap px-2 py-2.5 text-xs text-ink-soft sm:table-cell">{r.lastActive}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-ink-faint">{r.lastEmailed ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-rule px-4 py-2.5 text-[11px] text-ink-faint">
        The email shows the 3 newest listings and a link to the marketplace (plus &ldquo;List your business&rdquo; for sellers). Anyone emailed in the last 7 days
        can&rsquo;t be picked again.
      </p>
    </div>
  );
}

export function DailySummaryCard({ to }: { to: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-rule bg-gradient-to-r from-[#0B1324] to-[#132036] p-4 text-white shadow-[var(--shadow-card)]">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/20 text-emerald-300">
        <Mail size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Daily summary email</p>
        <p className="text-xs text-white/60">
          Every morning at 8:00 (Newfoundland time) a summary of the day before goes to {to}.
          {msg && <span className="ml-1 text-emerald-300">{msg}</span>}
        </p>
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await sendDailySummaryNow();
            setMsg(r.sent ? "Sent yesterday's summary." : "Couldn't send it.");
          })
        }
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold ring-1 ring-white/15 hover:bg-white/15 disabled:opacity-60"
      >
        <Send size={13} /> {pending ? "Sending…" : "Send yesterday's now"}
      </button>
    </div>
  );
}
