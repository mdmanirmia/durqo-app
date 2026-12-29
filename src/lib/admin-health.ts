// Step 11 (26 Dec 2026): the numbers that show the health of Durqo, from
// real records only (durqo_events, listings, orders). Every number carries a
// plain-word rule so the admin knows exactly what is counted.

export type HealthEvent = { event: string; actor_id: string | null; occurred_at: string };
export type PeriodKey = "7d" | "30d" | "all";
export type PeriodNumbers = { realBuyers: number; newSellers: number; newAccounts: number; valuations: number; offers: number; offersAccepted: number };

export const BUYER_EVENTS = ["buyer_contacted_seller", "order_created", "offer_made"] as const;

export const HEALTH_RULES = {
  realBuyers: "People who messaged a seller, made an offer or started an order in this period. Just signing up or saving a listing doesn't count.",
  newSellers: "Accounts that submitted their first listing in this period.",
  newAccounts: "New sign-ups in this period (buyers and sellers).",
  valuations: "Free Valuation requests in this period.",
  verifiedListings: "Live listings where Durqo checked ownership and, for earning businesses, revenue. Right now, not by period.",
  earningListings: "Live listings that report income. Right now, not by period.",
  offers: "Offers buyers made in this period, and how many of them were accepted (counter-offers are not counted twice).",
  sales: "Listings marked \"Sold on Durqo\": a real buyer completed the order through Durqo. Older sales marked just \"Sold\" are not included.",
} as const;

const DAY = 86400000;

export function periodStart(key: PeriodKey, now: number): number {
  return key === "7d" ? now - 7 * DAY : key === "30d" ? now - 30 * DAY : -Infinity;
}

export function countPeriod(events: HealthEvent[], from: number, to: number): PeriodNumbers {
  const inside = (e: HealthEvent) => {
    const t = new Date(e.occurred_at).getTime();
    return t >= from && t < to;
  };
  const buyers = new Set<string>();
  let newAccounts = 0;
  let valuations = 0;
  let offers = 0;
  let offersAccepted = 0;
  const firstListing = new Map<string, number>();
  for (const e of events) {
    const t = new Date(e.occurred_at).getTime();
    if (e.event === "listing_submitted" && e.actor_id) {
      const prev = firstListing.get(e.actor_id);
      if (prev == null || t < prev) firstListing.set(e.actor_id, t);
    }
    if (!inside(e)) continue;
    if ((BUYER_EVENTS as readonly string[]).includes(e.event) && e.actor_id) buyers.add(e.actor_id);
    if (e.event === "account_created") newAccounts++;
    if (e.event === "valuation_requested") valuations++;
    if (e.event === "offer_made") offers++;
    if (e.event === "offer_accepted") offersAccepted++;
  }
  let newSellers = 0;
  for (const t of firstListing.values()) if (t >= from && t < to) newSellers++;
  return { realBuyers: buyers.size, newSellers, newAccounts, valuations, offers, offersAccepted };
}

/** This period and the one just before it (for "up/down" arrows). */
export function comparePeriods(events: HealthEvent[], key: PeriodKey, now: number) {
  const from = periodStart(key, now);
  const current = countPeriod(events, from, now + 1);
  if (key === "all") return { current, previous: null };
  const len = now - from;
  return { current, previous: countPeriod(events, from - len, from) };
}

export type SaleRow = {
  orderId: string;
  title: string;
  completedAt: string | null;
  price: number;
  durqoFee: number;
  paymentFee: number | null;
  paymentFeeCurrency: string | null;
};

/** What Durqo keeps from a sale after the payment company's fee; only when both are in the same currency (never converted or estimated). */
export function keptAfterFee(r: SaleRow): number | null {
  if (r.paymentFee == null) return null;
  if ((r.paymentFeeCurrency ?? "").toUpperCase() !== "USD") return null;
  return Math.round((r.durqoFee - r.paymentFee) * 100) / 100;
}

export type HealthData = {
  periods: Record<PeriodKey, { current: PeriodNumbers; previous: PeriodNumbers | null }>;
  liveListings: number;
  verifiedListings: number;
  earningListings: number;
  salesOnDurqo: number;
  sales: SaleRow[];
};

/** The Monday (YYYY-MM-DD, UTC) whose weekly summary is due now, or null. Due on Mondays from 13:00 UTC (about 9:30 in St. John's). */
export function weeklySummaryDue(now: Date): string | null {
  if (now.getUTCDay() !== 1 || now.getUTCHours() < 13) return null;
  return now.toISOString().slice(0, 10);
}
