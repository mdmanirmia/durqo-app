// Step 12 (26 Dec 2026): offers and price talks. The rules live here so the
// listing page, the Offers page, the server actions and the tests agree.

export const OFFER_HOURS = 72; // each offer or counter-offer stays open this long
export const PAY_DAYS = 7; // after acceptance, the buyer has this long to pay
export const MIN_OFFER_USD = 10;

export type OfferStatus = "open" | "accepted" | "declined" | "withdrawn" | "expired" | "purchased" | "closed";
export type Side = "buyer" | "seller";

export type OfferRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount: number;
  asking_price: number;
  proposed_by: Side;
  status: OfferStatus;
  message: string | null;
  expires_at: string;
  accepted_at: string | null;
  pay_by: string | null;
  history: { at: string; by: Side; action: string; amount?: number; note?: string }[];
  created_at: string;
};

export const STATUS_LABEL: Record<OfferStatus, string> = {
  open: "Waiting for an answer",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
  purchased: "Bought",
  closed: "Closed (listing sold)",
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Returns an error message, or null when the amount is allowed. */
export function offerAmountError(amount: number, asking: number): string | null {
  if (!Number.isFinite(amount)) return "Enter an amount in US dollars.";
  if (round2(amount) !== amount) return "Use at most 2 decimal places.";
  if (amount < MIN_OFFER_USD) return `The lowest offer is $${MIN_OFFER_USD}.`;
  if (amount >= asking) return "An offer must be below the asking price. To pay the asking price, use Buy Now.";
  return null;
}

/** A counter-offer must change the price and stay below the asking price. */
export function counterAmountError(amount: number, current: number, asking: number): string | null {
  const base = offerAmountError(amount, asking);
  if (base) return base;
  if (amount === current) return "A counter-offer needs a different price.";
  return null;
}

/** Status as people should see it right now (an open offer past its time is expired). */
export function effectiveStatus(o: Pick<OfferRow, "status" | "expires_at" | "pay_by">, now: number): OfferStatus {
  if (o.status === "open" && new Date(o.expires_at).getTime() <= now) return "expired";
  if (o.status === "accepted" && o.pay_by && new Date(o.pay_by).getTime() <= now) return "expired";
  return o.status;
}

/** Who must answer an open offer: the side that did not make the latest proposal. */
export function waitingOn(o: Pick<OfferRow, "proposed_by">): Side {
  return o.proposed_by === "buyer" ? "seller" : "buyer";
}

export type OfferAction = "accept" | "decline" | "counter" | "withdraw";

/** Whether `side` may take `action` on the offer right now. */
export function canTake(o: Pick<OfferRow, "status" | "expires_at" | "pay_by" | "proposed_by">, side: Side, action: OfferAction, now: number): boolean {
  if (effectiveStatus(o, now) !== "open") return false;
  if (action === "withdraw") return side === "buyer";
  return waitingOn(o) === side;
}

export function hoursFromNow(now: number, hours: number): string {
  return new Date(now + hours * 3600000).toISOString();
}

export function percentOff(amount: number, asking: number): number {
  return asking > 0 ? Math.round((1 - amount / asking) * 100) : 0;
}
