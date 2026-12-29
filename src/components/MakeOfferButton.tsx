"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HandCoins, X } from "lucide-react";
import { makeOffer } from "@/lib/actions/offers";
import { MIN_OFFER_USD, OFFER_HOURS, PAY_DAYS, offerAmountError, percentOff } from "@/lib/offers";

// Step 12 (26 Dec 2026): "Make an offer" on the listing page. The seller can
// accept, counter or decline; each offer stays open for 72 hours.
export default function MakeOfferButton({
  listingId,
  asking,
  signedIn,
  isOwner,
  activeOffer,
}: {
  listingId: string;
  asking: number;
  signedIn: boolean;
  isOwner: boolean;
  activeOffer?: { amount: number; status: string } | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (isOwner) return null;
  if (activeOffer) {
    return (
      <Link
        href="/dashboard/buyer/offers"
        className="rounded-xl border border-rule bg-paper px-3 py-2.5 text-center text-sm font-semibold text-ink hover:border-rule-strong"
      >
        Your offer: ${activeOffer.amount.toLocaleString("en-US")} · {activeOffer.status === "accepted" ? "Accepted, pay now" : "See status"}
      </Link>
    );
  }

  const n = Number(amount);
  const live = amount ? offerAmountError(n, asking) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => (signedIn ? setOpen(true) : router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`))}
        // 28 Dec 2026 (owner): the soft green that "Pay in BDT" had now marks Make an Offer.
        className="flex items-center justify-center gap-2 rounded-xl border border-brand/30 bg-brand-soft/70 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-brand"
      >
        <HandCoins size={16} className="text-brand-hover" /> Make an Offer
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Make an Offer">
          <div className="w-full max-w-md rounded-t-2xl bg-paper-raised p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-start justify-between">
              <h2 className="text-lg font-semibold text-ink">Make an Offer</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-ink-soft hover:bg-paper-sunk">
                <X size={18} />
              </button>
            </div>
            {done ? (
              <div className="mt-3 text-sm text-ink">
                <p>{done}</p>
                <Link href="/dashboard/buyer/offers" className="mt-3 inline-block font-semibold text-brand-strong hover:underline">
                  See your offers
                </Link>
              </div>
            ) : (
              <>
                <p className="mt-1 text-sm text-ink-soft">Asking price: ${asking.toLocaleString("en-US")}</p>
                <label className="mt-4 block text-sm font-medium text-ink" htmlFor="offer-amount">
                  Your offer (US$)
                </label>
                <input
                  id="offer-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder={`At least $${MIN_OFFER_USD}`}
                  className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2.5 text-base text-ink focus:border-brand focus:outline-none"
                />
                <p className={`mt-1 min-h-[18px] text-xs ${live ? "text-danger" : "text-ink-soft"}`}>
                  {live ?? (amount && n > 0 ? `${percentOff(n, asking)}% below the asking price` : "")}
                </p>
                <label className="mt-2 block text-sm font-medium text-ink" htmlFor="offer-msg">
                  Message to the seller (optional)
                </label>
                <textarea
                  id="offer-msg"
                  rows={3}
                  maxLength={1000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
                <ul className="mt-3 space-y-1 text-xs leading-5 text-ink-soft">
                  <li>The seller can accept, make a counter-offer or decline. Your offer stays open for {OFFER_HOURS} hours.</li>
                  <li>If it&rsquo;s accepted you have {PAY_DAYS} days to pay. Both you and the seller need a verified ID before paying.</li>
                  <li>The money is held by Durqo until the handover is done, same as Buy Now.</li>
                </ul>
                {error && <p className="mt-2 text-sm text-danger">{error}</p>}
                <button
                  type="button"
                  disabled={pending || !amount || !!live}
                  onClick={() =>
                    start(async () => {
                      setError(null);
                      const r = await makeOffer(listingId, n, message);
                      if (r.ok) setDone(r.message ?? "Offer sent.");
                      else setError(r.error);
                    })
                  }
                  className="mt-4 w-full rounded-xl bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  {pending ? "Sending…" : "Send offer"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
