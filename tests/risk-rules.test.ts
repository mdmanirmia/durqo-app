import { describe, expect, it } from "vitest";
import { assessOrderRisk, disputeDeadline, type RiskInput } from "@/lib/risk";

const ok: RiskInput = {
  buyerAccountAgeHours: 24 * 60,
  buyerEmailConfirmed: true,
  buyerOrdersLast24h: 1,
  amountUsd: 300,
  sellerIdVerified: true,
  listingLiveDays: 30,
  paymentFlaggedRisky: false,
  buyerIsSeller: false,
};

describe("Step 10 risk rules", () => {
  it("a normal order is not held and has no reasons", () => {
    expect(assessOrderRisk(ok)).toEqual({ score: 0, reasons: [], hold: false });
  });
  it("a payment flagged by the payment company is held on its own", () => {
    const r = assessOrderRisk({ ...ok, paymentFlaggedRisky: true });
    expect(r.hold).toBe(true);
    expect(r.reasons[0]).toMatch(/flagged/);
  });
  it("one small signal alone does not hold (seller ID not verified)", () => {
    expect(assessOrderRisk({ ...ok, sellerIdVerified: false }).hold).toBe(false);
  });
  it("new account plus unconfirmed email adds up to a hold", () => {
    const r = assessOrderRisk({ ...ok, buyerAccountAgeHours: 2, buyerEmailConfirmed: false });
    expect(r.score).toBe(3);
    expect(r.hold).toBe(true);
  });
  it("a large order from a new account is explained with the amount", () => {
    const r = assessOrderRisk({ ...ok, amountUsd: 8000, buyerAccountAgeHours: 48 });
    expect(r.reasons.join(" ")).toMatch(/US\$8,000/);
  });
  it("the seller has exactly 72 hours to answer a dispute", () => {
    expect(disputeDeadline("2026-12-01T00:00:00Z").toISOString()).toBe("2026-12-04T00:00:00.000Z");
  });
});
