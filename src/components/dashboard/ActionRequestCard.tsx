"use client";

// Dec 13, 2026: seller-facing card for an open admin "Action required"
// request on one of their listings (migration 071). Shown on the seller
// dashboard and at the top of the listing's edit page.

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { markListingActionDone } from "@/lib/actions/listing-action-response";

export interface SellerActionRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingStatus: string;
  items: string[];
  message: string;
  createdAt: string;
  followUps: { at: string; note: string }[];
  sellerRespondedAt: string | null;
  previousStatus?: string | null;
}

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function ActionRequestCard({ request, showEditLink = true }: { request: SellerActionRequest; showEditLink?: boolean }) {
  const [responded, setResponded] = useState<string | null>(request.sellerRespondedAt);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const lastFollowUp = request.followUps.length ? request.followUps[request.followUps.length - 1] : null;
  const live = request.listingStatus === "published";
  const paused = request.previousStatus === "published" && request.listingStatus === "draft";

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        await markListingActionDone(request.id, note);
        setResponded(new Date().toISOString());
        setOpen(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className={`overflow-hidden rounded-2xl border bg-paper-raised shadow-[var(--shadow-card)] ${responded ? "border-brand/40" : "border-danger/40"}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 ${responded ? "bg-brand-soft" : "bg-danger-soft"}`}>
        <div className={`flex items-center gap-2 text-sm font-semibold ${responded ? "text-brand-strong" : "text-danger"}`}>
          {responded ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          {responded ? "Changes sent for review" : "Action required"}
        </div>
        <div className="text-xs text-ink-soft">
          Requested {fmt(request.createdAt)}
          {request.followUps.length > 0 && ` · Reminder sent ${fmt(lastFollowUp!.at)}`}
        </div>
      </div>

      <div className="px-5 py-4">
        <div className="text-base font-semibold text-ink">{request.listingTitle}</div>
        <p className="mt-1 text-sm text-ink-soft">
          {responded
            ? paused
              ? "Thanks. Our team will review your updates and publish your listing again once everything is in order."
              : "Thanks. Our team will review your updates. If anything else is needed, we'll email you."
            : paused
              ? "Your listing is temporarily unpublished (Draft) so buyers can't see it. Once our team confirms these updates, it goes live again automatically."
              : live
              ? "Your listing is live, but our team needs a few updates to keep it accurate for buyers."
              : "Your listing can't be approved and published until these are sorted."}
        </p>

        {lastFollowUp?.note && !responded && (
          <div className="mt-3 rounded-lg border-l-[3px] border-[#F59E0B] bg-[#FFFBEB] px-3 py-2 text-sm text-ink whitespace-pre-line">{lastFollowUp.note}</div>
        )}

        {request.items.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {request.items.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm font-medium text-ink">
                <span className={`mt-0.5 h-4 w-4 shrink-0 rounded border-2 ${responded ? "border-brand bg-brand" : "border-danger"}`} aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        )}

        {request.message && (
          <div className="mt-3 rounded-xl border border-rule bg-paper-sunk px-4 py-3">
            <div className="text-xs font-semibold text-ink-faint">Details from the Durqo team</div>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">{request.message}</p>
          </div>
        )}

        {!responded && open && (
          <div className="mt-4">
            <label htmlFor={`note-${request.id}`} className="text-sm font-semibold text-ink">
              What did you change? (optional)
            </label>
            <textarea
              id={`note-${request.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="e.g. Uploaded Stripe payout statements for Jun to Nov and fixed the website link."
              className="mt-2 w-full rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none"
            />
          </div>
        )}
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}

        {!responded && (
          <div className="mt-4 flex flex-wrap gap-2">
            {showEditLink && (
              <Link
                href={`/dashboard/seller/listings/${request.listingId}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-strong px-4 py-2 text-sm font-semibold text-white hover:bg-brand"
              >
                <Pencil size={14} /> Update listing
              </Link>
            )}
            {open ? (
              <button
                type="button"
                onClick={submit}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                <CheckCircle2 size={14} /> {isPending ? "Sending…" : "Send to Durqo for review"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule-strong px-4 py-2 text-sm font-semibold text-ink hover:border-brand-strong hover:text-brand-strong"
              >
                <CheckCircle2 size={14} /> I&rsquo;ve made the changes
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
