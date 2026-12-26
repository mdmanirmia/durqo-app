// Step 10 (26 Dec 2026): simple, explainable risk rules for paid orders.
// Every reason is written in plain words so the admin and the record show
// exactly why an order was held. A held order can't be withdrawn until an
// admin releases it (orders.payout_hold_reason, migration 092).

export type RiskInput = {
  buyerAccountAgeHours: number | null;
  buyerEmailConfirmed: boolean;
  buyerOrdersLast24h: number;
  amountUsd: number;
  sellerIdVerified: boolean;
  listingLiveDays: number | null;
  paymentFlaggedRisky: boolean;
  buyerIsSeller: boolean;
};

export type RiskResult = { score: number; reasons: string[]; hold: boolean };

export const HOLD_AT_SCORE = 3;
export const LARGE_ORDER_USD = 5000;

export function assessOrderRisk(i: RiskInput): RiskResult {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, why: string) => {
    score += points;
    reasons.push(why);
  };
  if (i.buyerIsSeller) add(3, "Buyer and seller are the same account");
  if (i.paymentFlaggedRisky) add(3, "The payment company flagged this payment as risky");
  if (i.buyerAccountAgeHours != null && i.buyerAccountAgeHours < 24) add(2, "Buyer account is less than a day old");
  if (!i.buyerEmailConfirmed) add(1, "Buyer email not confirmed");
  if (i.amountUsd >= LARGE_ORDER_USD && i.buyerAccountAgeHours != null && i.buyerAccountAgeHours < 24 * 7)
    add(2, `Large order (US$${Math.round(i.amountUsd).toLocaleString("en-US")}) from an account less than a week old`);
  if (i.buyerOrdersLast24h >= 3) add(2, `Buyer started ${i.buyerOrdersLast24h} orders in 24 hours`);
  if (!i.sellerIdVerified) add(1, "Seller identity not verified yet");
  if (i.listingLiveDays != null && i.listingLiveDays < 3) add(1, "Listing went live less than 3 days ago");
  return { score, reasons, hold: score >= HOLD_AT_SCORE };
}

/** Disputes: the seller has this long to answer before Durqo reviews it. */
export const SELLER_RESPONSE_HOURS = 72;
/** Admin reminder when a dispute has waited this long in review. */
export const ADMIN_DECISION_DAYS = 5;

export function disputeDeadline(createdAt: string): Date {
  return new Date(new Date(createdAt).getTime() + SELLER_RESPONSE_HOURS * 3600000);
}
