"use client";

// Dec 15, 2026: admin dialog for rejecting a listing with reasons. The
// seller gets a branded email explaining why (listing-reject-actions.ts).

import { useState, useTransition } from "react";
import { Check, X, XCircle } from "lucide-react";
import { REJECT_PRESET_REASONS } from "@/lib/listing-reject-email";
import { rejectListing } from "../listing-reject-actions";

export default function RejectListingDialog({
  target,
  onClose,
}: {
  target: { id: string; title: string } | null;
  onClose: () => void;
}) {
  const [reasons, setReasons] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!target) return null;

  function reset() {
    setReasons([]);
    setCustom("");
    setMessage("");
    setError(null);
  }
  function toggle(r: string) {
    setReasons((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));
  }
  function addCustom() {
    const v = custom.trim();
    if (!v) return;
    setReasons((cur) => (cur.includes(v) ? cur : [...cur, v]));
    setCustom("");
  }
  function close() {
    if (isPending) return;
    reset();
    onClose();
  }
  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const all = custom.trim() && !reasons.includes(custom.trim()) ? [...reasons, custom.trim()] : reasons;
        const res = await rejectListing(target!.id, all, message);
        if (!res.emailed) {
          setError("The listing was rejected, but the email to the seller could not be sent. Please email them from support@durqo.com.");
          return;
        }
        reset();
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    });
  }

  const canSend = reasons.length > 0 || custom.trim() || message.trim();

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-dialog-heading"
        className="absolute left-1/2 top-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_24px_60px_-20px_rgba(15,23,41,0.45)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-danger">
              <XCircle size={15} /> Reject listing
            </div>
            <h3 id="reject-dialog-heading" className="mt-1 truncate text-lg font-semibold text-ink">
              {target.title}
            </h3>
            <p className="mt-1 text-sm text-ink-soft">
              The seller gets a branded email explaining why. The listing moves to Archived and can be restored later.
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="rounded-md p-1 text-ink-faint hover:bg-paper-sunk hover:text-ink">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <div className="text-sm font-semibold text-ink">Reasons</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {[...REJECT_PRESET_REASONS, ...reasons.filter((r) => !(REJECT_PRESET_REASONS as readonly string[]).includes(r))].map((r) => {
              const on = reasons.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggle(r)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-xs font-semibold transition ${
                    on ? "border-danger bg-danger-soft text-danger" : "border-rule-strong text-ink-soft hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  {on && <Check size={12} />}
                  {r}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
              placeholder="Add another reason…"
              className="min-w-0 flex-1 rounded-md border border-rule-strong bg-paper px-3 py-2 text-sm text-ink focus:border-brand-strong focus:outline-none"
            />
            <button type="button" onClick={addCustom} className="rounded-md border border-rule-strong px-3 py-2 text-sm font-semibold text-ink-soft hover:text-ink">
              Add
            </button>
          </div>

          <label className="mt-5 block text-sm font-semibold text-ink" htmlFor="reject-details">
            Explain to the seller
          </label>
          <textarea
            id="reject-details"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            placeholder="e.g. The revenue screenshots show $300/month, but the listing says $3,000/month. Please list the correct figures with proof and submit again."
            className="mt-2 w-full rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm leading-relaxed text-ink focus:border-brand-strong focus:outline-none"
          />
          {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-rule px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={close}
            disabled={isPending}
            className="rounded-md border border-rule-strong px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-paper-sunk disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={isPending || !canSend}
            className="rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-60"
          >
            {isPending ? "Rejecting…" : "Reject and email seller"}
          </button>
        </div>
      </div>
    </div>
  );
}
