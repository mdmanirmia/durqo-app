import { describe, expect, it } from "vitest";
import { comparePeriods, countPeriod, keptAfterFee, type HealthEvent } from "@/lib/admin-health";
import { splitFee, sslcommerzFee } from "@/lib/processor-fees";

const now = new Date("2026-12-26T12:00:00Z").getTime();
const ago = (d: number) => new Date(now - d * 86400000).toISOString();
const ev: HealthEvent[] = [
  { event: "buyer_contacted_seller", actor_id: "b1", occurred_at: ago(1) },
  { event: "order_created", actor_id: "b1", occurred_at: ago(2) },
  { event: "order_created", actor_id: "b2", occurred_at: ago(10) },
  { event: "wishlist_added", actor_id: "b3", occurred_at: ago(1) },
  { event: "listing_submitted", actor_id: "s1", occurred_at: ago(3) },
  { event: "listing_submitted", actor_id: "s2", occurred_at: ago(40) },
  { event: "listing_submitted", actor_id: "s2", occurred_at: ago(2) },
  { event: "account_created", actor_id: "x", occurred_at: ago(5) },
];

describe("Step 11 admin numbers", () => {
  it("a real buyer is counted once, and saving a listing doesn't count", () => {
    expect(countPeriod(ev, now - 7 * 86400000, now + 1).realBuyers).toBe(1);
  });
  it("a new seller is one whose FIRST listing is in the period", () => {
    expect(countPeriod(ev, now - 7 * 86400000, now + 1).newSellers).toBe(1);
  });
  it("compares with the previous period of the same length", () => {
    const { current, previous } = comparePeriods(ev, "7d", now);
    expect(current.realBuyers).toBe(1);
    expect(previous?.realBuyers).toBe(1);
  });
  it("money kept is shown only when the fee is in the same currency", () => {
    const base = { orderId: "o", title: "t", completedAt: null, price: 1000, durqoFee: 100 };
    expect(keptAfterFee({ ...base, paymentFee: 30, paymentFeeCurrency: "USD" })).toBe(70);
    expect(keptAfterFee({ ...base, paymentFee: 30, paymentFeeCurrency: "CAD" })).toBeNull();
    expect(keptAfterFee({ ...base, paymentFee: null, paymentFeeCurrency: null })).toBeNull();
  });
  it("a payment fee is split across orders and adds up exactly", () => {
    const parts = splitFee(1, [{ id: "a", amount: 1 }, { id: "b", amount: 1 }, { id: "c", amount: 1 }]);
    expect([...parts.values()].reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
  });
  it("SSLCommerz fee is amount minus store amount", () => {
    expect(sslcommerzFee("1000", "975.50")).toBe(24.5);
    expect(sslcommerzFee("1000", undefined)).toBeNull();
  });
});

import { weeklySummaryDue } from "@/lib/admin-health";
describe("weekly summary timing", () => {
  it("is due on Monday afternoon UTC only", () => {
    expect(weeklySummaryDue(new Date("2026-12-28T14:00:00Z"))).toBe("2026-12-28");
    expect(weeklySummaryDue(new Date("2026-12-28T08:00:00Z"))).toBeNull();
    expect(weeklySummaryDue(new Date("2026-12-29T14:00:00Z"))).toBeNull();
  });
});
