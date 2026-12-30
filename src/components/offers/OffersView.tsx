"use client";

import { INVITE_PAY_DAYS } from "@/lib/deal-invite";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BuyNowButton from "@/components/BuyNowButton";
import { respondToOffer } from "@/lib/actions/offers";
import { fundsLabel } from "@/lib/funds";
import { OFFER_HOURS, PAY_DAYS, STATUS_LABEL, canTake, effectiveStatus, percentOff, waitingOn, type OfferAction, type Side } from "@/lib/offers";
import type { OfferView } from "@/lib/offers.server";

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const when = (d: string) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function OfferCard({ o, side, now, showEscrow }: { o: OfferView; side: Side; now: number; showEscrow: boolean }) {
  const router = useRouter();
  const [counter, setCounter] = useState("");
  const [showCounter, setShowCounter] = useState(false);
  const [error, setError] = useState<{ text: string; needsId?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const status = effectiveStatus(o, now);
  const can = (a: OfferAction) => canTake(o, side, a, now);
  const act = (a: OfferAction, amount?: number) =>
    start(async () => {
      setError(null);
      const r = await respondToOffer(o.id, a, amount);
      if (!r.ok) setError({ text: r.error, needsId: r.needsId });
      else {
        setShowCounter(false);
        router.refresh();
      }
    });
  const mine = o.proposed_by === side;
  const tone =
    status === "accepted" ? "bg-brand-soft text-brand-strong" : status === "open" ? "bg-amber-50 text-amber-800" : "bg-paper-sunk text-ink-soft";

  return (
    <li className="rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {o.listingSlug ? (
            <Link href={`/listing/${o.listingSlug}`} className="font-semibold text-ink hover:text-brand-strong">
              {o.listingTitle}
            </Link>
          ) : (
            <span className="font-semibold text-ink">{o.listingTitle}</span>
          )}
          <p className="mt-0.5 text-sm text-ink-soft">
            Asking {usd(o.asking_price)} · {status === "open" ? (mine ? "Your price" : side === "seller" ? "Buyer's offer" : "Seller's counter-offer") : "Price"}{" "}
            <b className="text-ink">{usd(o.amount)}</b> ({percentOff(o.amount, o.asking_price)}% below)
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{STATUS_LABEL[status]}</span>
      </div>

      {side === "seller" &&
        (() => {
          const f = fundsLabel(o.buyerFunds ?? null, o.amount);
          return f ? (
            <p className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${f.ok ? "bg-brand-soft text-brand-strong" : "bg-paper-sunk text-ink-soft"}`}>{f.text}</p>
          ) : null;
        })()}
      {status === "open" && (
        <p className="mt-2 text-xs text-ink-soft">
          {waitingOn(o) === side ? "Your answer is needed" : `Waiting for the ${waitingOn(o)}`} · open until {when(o.expires_at)}
        </p>
      )}
      {status === "accepted" && o.pay_by && (
        <p className="mt-2 text-xs text-ink-soft">
          {side === "buyer" ? `Pay by ${when(o.pay_by)} at the agreed price.` : `The buyer has until ${when(o.pay_by)} to pay.`}
        </p>
      )}

      {o.history.length > 0 && (
        <ol className="mt-3 space-y-1 border-l border-rule pl-3 text-xs text-ink-soft">
          {o.history.map((h, i) => (
            <li key={i}>
              {when(h.at)}: {h.by === side ? "You" : h.by === "buyer" ? "Buyer" : "Seller"}{" "}
              {h.action === "offer" ? "offered" : h.action === "counter" ? "countered with" : h.action === "accept" ? "accepted" : h.action === "decline" ? "declined" : "withdrew"}
              {h.amount != null && h.action !== "decline" && h.action !== "withdraw" ? ` ${usd(h.amount)}` : ""}
              {h.note ? `: "${h.note}"` : ""}
            </li>
          ))}
        </ol>
      )}

      {status === "open" && (
        <div className="mt-4 flex flex-wrap gap-2">
          {can("accept") && (
            <button type="button" disabled={pending} onClick={() => act("accept")} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
              Accept {usd(o.amount)}
            </button>
          )}
          {can("counter") && (
            <button type="button" disabled={pending} onClick={() => setShowCounter((v) => !v)} className="rounded-lg border border-rule px-4 py-2 text-sm font-semibold text-ink hover:border-rule-strong">
              Counter-offer
            </button>
          )}
          {can("decline") && (
            <button type="button" disabled={pending} onClick={() => act("decline")} className="rounded-lg border border-rule px-4 py-2 text-sm font-semibold text-danger hover:border-danger/40">
              Decline
            </button>
          )}
          {can("withdraw") && (
            <button type="button" disabled={pending} onClick={() => act("withdraw")} className="rounded-lg border border-rule px-4 py-2 text-sm font-semibold text-ink-soft hover:border-rule-strong">
              Withdraw offer
            </button>
          )}
        </div>
      )}
      {showCounter && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            inputMode="decimal"
            value={counter}
            onChange={(e) => setCounter(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="Your price (US$)"
            className="w-44 rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
          />
          <button type="button" disabled={pending || !counter} onClick={() => act("counter", Number(counter))} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-paper hover:opacity-90 disabled:opacity-50">
            Send counter-offer
          </button>
          <span className="text-xs text-ink-soft">Stays open for {OFFER_HOURS} hours.</span>
        </div>
      )}
      {error && (
        <p className="mt-2 text-sm text-danger">
          {error.text}{" "}
          {error.needsId && (
            <Link href="/dashboard/seller/verification" className="font-semibold underline">
              Verify your ID
            </Link>
          )}
        </p>
      )}

      {(status === "accepted" || status === "purchased") && (
        <Link
          href={`/dashboard/deals/offer/${o.id}`}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rule bg-paper px-3 py-2 text-sm font-semibold text-ink hover:border-brand hover:text-brand-strong"
        >
          Open the private deal room (documents and questions)
        </Link>
      )}
      {status === "accepted" && side === "buyer" && o.listingStatus === "published" && (
        <div className="mt-4 rounded-xl border border-rule bg-paper p-4">
          <p className="mb-2 text-xs text-ink-soft">Before paying, you and the seller sign the purchase agreement in the private deal room.</p>
          {o.meVerified ? (
            <BuyNowButton listingId={o.listing_id} title={o.listingTitle} price={o.amount} offerId={o.id} showEscrow={showEscrow} buyLabel={`Pay the agreed ${usd(o.amount)}`} />
          ) : (
            <p className="text-sm text-ink">
              Verify your ID to pay at this price. It&rsquo;s required for both sides when a deal starts.{" "}
              <Link href="/dashboard/seller/verification" className="font-semibold text-brand-strong hover:underline">
                Verify your ID
              </Link>
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export default function OffersView({ offers, side, showEscrow = false }: { offers: OfferView[]; side: Side; showEscrow?: boolean }) {
  const [now] = useState(() => Date.now());
  const active = offers.filter((o) => ["open", "accepted"].includes(effectiveStatus(o, now)));
  const past = offers.filter((o) => !active.includes(o));
  return (
    <div>
      <h2 className="text-xl">{side === "buyer" ? "Offers you made" : "Offers on your listings"}</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-soft">
        Each offer or counter-offer stays open for {OFFER_HOURS} hours. After an offer is accepted the buyer has {PAY_DAYS} days to pay at
        that price ({INVITE_PAY_DAYS} days for a Close a Deal invite), and both sides need a verified ID. The money is held by Durqo until the handover is done.
      </p>
      {!offers.length && (
        <p className="mt-6 rounded-xl border border-dashed border-rule p-6 text-sm text-ink-soft">
          {side === "buyer" ? "You haven't made any offers yet. Use \"Make an Offer\" on a listing." : "No offers on your listings yet."}
        </p>
      )}
      {active.length > 0 && <ul className="mt-5 space-y-4">{active.map((o) => <OfferCard key={o.id} o={o} side={side} now={now} showEscrow={showEscrow} />)}</ul>}
      {past.length > 0 && (
        <>
          <h3 className="mt-8 text-base font-semibold text-ink-soft">Earlier offers</h3>
          <ul className="mt-3 space-y-3 opacity-80">{past.map((o) => <OfferCard key={o.id} o={o} side={side} now={now} showEscrow={showEscrow} />)}</ul>
        </>
      )}
    </div>
  );
}
