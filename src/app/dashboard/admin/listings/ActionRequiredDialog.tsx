"use client";

// Dec 13, 2026: admin dialog for an "Action required" request on a listing
// (new request) or a follow-up reminder on an open one.

import { useState, useTransition } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import { ACTION_PRESET_ITEMS } from "@/lib/listing-action-email";
import { requestListingAction, followUpListingAction } from "../listing-action-actions";

export interface OpenActionRequest {
  id: string;
  items: string[];
  message: string;
  createdAt: string;
  lastEmailedAt: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  sellerRespondedAt: string | null;
  sellerResponse: string | null;
  // Dec 13, 2026: listing status when the request was sent ("published" =
  // it was live and has been moved to draft until resolved).
  previousStatus: string | null;
}

type Mode = { kind: "new"; listingId: string; title: string; live: boolean } | { kind: "follow"; title: string; request: OpenActionRequest };

export default function ActionRequiredDialog({ mode, onClose }: { mode: Mode | null; onClose: () => void }) {
  const [items, setItems] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!mode) return null;
  const isFollow = mode.kind === "follow";

  function toggle(item: string) {
    setItems((cur) => (cur.includes(item) ? cur.filter((i) => i !== item) : [...cur, item]));
  }
  function addCustom() {
    const v = custom.trim();
    if (!v) return;
    setItems((cur) => (cur.includes(v) ? cur : [...cur, v]));
    setCustom("");
  }
  function close() {
    if (isPending) return;
    setItems([]);
    setCustom("");
    setMessage("");
    setError(null);
    onClose();
  }
  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        if (mode!.kind === "new") {
          const all = custom.trim() && !items.includes(custom.trim()) ? [...items, custom.trim()] : items;
          const res = await requestListingAction(mode!.listingId, all, message);
          if (!res.emailed) {
            setError("Saved, but the email to the seller could not be sent. Try Follow up in a moment.");
            return;
          }
        } else {
          await followUpListingAction(mode!.request.id, message);
        }
        setItems([]);
        setCustom("");
        setMessage("");
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    });
  }

  const canSend = isFollow || items.length > 0 || custom.trim() || message.trim();

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="action-dialog-heading"
        className="absolute left-1/2 top-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_24px_60px_-20px_rgba(15,23,41,0.45)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-danger">
              <AlertTriangle size={15} /> {isFollow ? "Send a follow-up" : "Action required"}
            </div>
            <h3 id="action-dialog-heading" className="mt-1 truncate text-lg font-semibold text-ink">
              {mode.title}
            </h3>
            <p className="mt-1 text-sm text-ink-soft">
              {isFollow
                ? "The seller gets a reminder email with the original checklist and details, plus your note below."
                : mode.live
                  ? "This live listing will be unpublished (moved to Draft) until the issue is resolved, then it goes live again automatically. The seller and support@durqo.com get an email."
                  : "The seller gets a branded email with what is needed before you can approve and publish."}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="rounded-md p-1 text-ink-faint hover:bg-paper-sunk hover:text-ink">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          {isFollow ? (
            <div className="rounded-xl border border-rule bg-paper-sunk p-4">
              <div className="text-xs font-semibold text-ink-faint">Original request</div>
              {mode.request.items.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
                  {mode.request.items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              )}
              {mode.request.message && <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{mode.request.message}</p>}
            </div>
          ) : (
            <>
              <div className="text-sm font-semibold text-ink">What&rsquo;s needed</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {ACTION_PRESET_ITEMS.map((item) => {
                  const on = items.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggle(item)}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-xs font-semibold transition ${
                        on ? "border-danger bg-danger-soft text-danger" : "border-rule-strong text-ink-soft hover:border-ink/30 hover:text-ink"
                      }`}
                    >
                      {on && <Check size={12} />}
                      {item}
                    </button>
                  );
                })}
                {items
                  .filter((i) => !(ACTION_PRESET_ITEMS as readonly string[]).includes(i))
                  .map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggle(item)}
                      className="flex items-center gap-1.5 rounded-full border border-danger bg-danger-soft px-3 py-1.5 text-xs font-semibold text-danger"
                    >
                      <Check size={12} /> {item}
                    </button>
                  ))}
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
                  placeholder="Add another item…"
                  className="min-w-0 flex-1 rounded-md border border-rule-strong bg-paper px-3 py-2 text-sm text-ink focus:border-brand-strong focus:outline-none"
                />
                <button type="button" onClick={addCustom} className="rounded-md border border-rule-strong px-3 py-2 text-sm font-semibold text-ink-soft hover:text-ink">
                  Add
                </button>
              </div>
            </>
          )}

          <label className="mt-5 block text-sm font-semibold text-ink" htmlFor="action-details">
            {isFollow ? "Note for this reminder (optional)" : "Details for the seller"}
          </label>
          <textarea
            id="action-details"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={isFollow ? 4 : 6}
            placeholder={
              isFollow
                ? "e.g. We still haven't received your Stripe payout statements for the last 3 months."
                : "Explain exactly what to fix or upload, e.g. Please upload your Stripe payout statements for the last 6 months. Your website link gives a 404 error, please correct it in the listing."
            }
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
            {isPending ? "Sending…" : isFollow ? "Send reminder" : "Send to seller"}
          </button>
        </div>
      </div>
    </div>
  );
}
