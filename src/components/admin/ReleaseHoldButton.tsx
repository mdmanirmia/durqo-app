"use client";

import { useState, useTransition } from "react";
import { releasePayoutHold } from "@/app/dashboard/admin/risk-actions";

export default function ReleaseHoldButton({ orderId, ownerHold }: { orderId: string; ownerHold: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (ownerHold) return <span className="text-xs text-ink-faint">Owner hold - release only with the owner&rsquo;s approval</span>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-rule px-3 py-1.5 text-xs font-semibold text-brand hover:bg-paper">
        Release hold
      </button>
    );
  }
  return (
    <div className="flex min-w-[16rem] flex-col gap-2">
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        placeholder="What did you check? (saved in Activity History)"
        className="rounded-lg border border-rule bg-paper px-2 py-1.5 text-xs"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || !note.trim()}
          onClick={() =>
            start(async () => {
              const r = await releasePayoutHold(orderId, note);
              setMsg(r.ok ? "Released. The seller was emailed." : r.error);
            })
          }
          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Releasing..." : "Release payout"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-rule px-3 py-1.5 text-xs">
          Cancel
        </button>
      </div>
      {msg && <p className="text-xs text-ink-soft">{msg}</p>}
    </div>
  );
}
