"use client";

// Dec 15, 2026: shown on the seller dashboard for a listing admin rejected
// with reasons (listing_rejections, migration 074). Same reasons and
// details as the email the seller received.

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Plus, XCircle } from "lucide-react";

export default function RejectedListingCard({
  listingTitle,
  reasons,
  message,
  createdAt,
}: {
  listingTitle: string;
  reasons: string[];
  message: string;
  createdAt: string;
}) {
  const [open, setOpen] = useState(true);
  const date = new Date(createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="overflow-hidden rounded-2xl border border-danger/25 bg-paper-raised shadow-[var(--shadow-card)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-5 py-4 text-left"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger-soft text-danger">
          <XCircle size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-danger">Not approved · {date}</span>
          <span className="mt-0.5 block truncate text-[0.95rem] font-semibold text-ink">{listingTitle}</span>
        </span>
        <ChevronDown size={18} className={`mt-2 shrink-0 text-ink-faint transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="border-t border-rule px-5 pb-5 pt-4">
          {reasons.length > 0 && (
            <>
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">Why it wasn&rsquo;t approved</div>
              <ul className="mt-2 space-y-2">
                {reasons.map((r) => (
                  <li key={r} className="flex items-start gap-2.5 text-sm font-medium text-ink">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-danger-soft text-xs font-bold text-danger">
                      &times;
                    </span>
                    {r}
                  </li>
                ))}
              </ul>
            </>
          )}
          {message.trim() && (
            <div className={reasons.length > 0 ? "mt-4" : ""}>
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">Details from the Durqo team</div>
              <p className="mt-2 whitespace-pre-line rounded-xl border border-rule bg-paper px-4 py-3 text-sm leading-relaxed text-ink-soft">
                {message}
              </p>
            </div>
          )}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Link
              href="/dashboard/seller/listings/new"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover"
            >
              <Plus size={15} /> Submit a new listing
            </Link>
            <a href="mailto:support@durqo.com" className="text-center text-sm font-semibold text-ink-soft hover:text-ink sm:ml-2">
              Questions? Contact support
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
