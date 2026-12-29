"use client";

import { useState, useTransition } from "react";
import { ShieldAlert } from "lucide-react";
import { respondToTransferIssue } from "@/lib/actions/transfer-disputes";
import { disputeDeadline } from "@/lib/risk";

// Step 10 (26 Dec 2026): reported issues in the Transfer Room, with clear
// time limits. The seller has 72 hours to answer; then (or once answered)
// Durqo decides. The buyer's money stays with Durqo until then.

export type DisputeIssue = { id: string; category: string; explanation: string; status: string; sellerResponse: string | null; resolution: string | null; createdAt: string; itemName: string | null };

const CATEGORY: Record<string, string> = {
  not_received: "Not received",
  not_working: "Not working",
  incomplete: "Incomplete",
  misrepresented: "Not as described",
  credentials_invalid: "Login details don't work",
  other: "Other",
};
const fmt = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function DisputePanel({ issues, viewerSide }: { issues: DisputeIssue[]; viewerSide: "buyer" | "seller" | string }) {
  const [text, setText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  // Time when the room was opened; the server re-checks the 72 hours on send.
  const [openedAt] = useState(() => Date.now());
  if (!issues.length) return null;
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
        <ShieldAlert size={17} className="text-amber-600" /> Reported issues
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        The buyer&rsquo;s money stays with Durqo while an issue is open. The seller has 72 hours to answer; then a Durqo admin
        reviews both sides and decides.
      </p>
      <ul className="mt-3 space-y-3">
        {issues.map((i) => {
          const deadline = disputeDeadline(i.createdAt);
          const open = i.status !== "resolved";
          const canAnswer = viewerSide === "seller" && open && !i.sellerResponse && openedAt < deadline.getTime();
          return (
            <li key={i.id} className="rounded-xl border border-rule bg-paper-raised p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  {CATEGORY[i.category] ?? i.category}
                  {i.itemName ? ` · ${i.itemName}` : ""}
                </span>
                <span className={`text-xs font-semibold ${open ? "text-amber-700" : "text-brand-strong"}`}>
                  {i.status === "resolved" ? "Resolved" : i.sellerResponse ? "Seller answered · Durqo reviewing" : `Seller can answer until ${fmt(deadline)}`}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line text-ink-soft">{i.explanation}</p>
              {i.sellerResponse && (
                <p className="mt-2 rounded-lg bg-paper px-3 py-2 text-ink">
                  <b>Seller:</b> {i.sellerResponse}
                </p>
              )}
              {i.resolution && (
                <p className="mt-2 rounded-lg bg-brand-soft/50 px-3 py-2 text-ink">
                  <b>Durqo&rsquo;s decision:</b> {i.resolution}
                </p>
              )}
              {canAnswer && (
                <div className="mt-3">
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={text[i.id] ?? ""}
                    onChange={(e) => setText((t) => ({ ...t, [i.id]: e.target.value }))}
                    placeholder="Explain what happened and what you've done to fix it."
                    className="w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await respondToTransferIssue(i.id, text[i.id] ?? "");
                        setMsg((m) => ({ ...m, [i.id]: r.ok ? "Sent. Durqo will review both sides." : r.error ?? "Couldn't send." }));
                      })
                    }
                    className="mt-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    Send answer
                  </button>
                  {msg[i.id] && <p className="mt-1 text-xs text-ink-soft">{msg[i.id]}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
