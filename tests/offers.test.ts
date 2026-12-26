import { describe, expect, it } from "vitest";
import { canTake, counterAmountError, effectiveStatus, offerAmountError, waitingOn } from "@/lib/offers";
import { computeSuccessFee } from "@/lib/fees";

const now = new Date("2026-12-26T12:00:00Z").getTime();
const later = new Date(now + 3600000).toISOString();
const earlier = new Date(now - 1000).toISOString();

describe("Step 12 offers", () => {
  it("offer must be below the asking price and at least $10", () => {
    expect(offerAmountError(900, 1000)).toBeNull();
    expect(offerAmountError(1000, 1000)).toMatch(/below the asking/);
    expect(offerAmountError(5, 1000)).toMatch(/lowest/);
    expect(offerAmountError(10.555, 1000)).toMatch(/decimal/);
    expect(offerAmountError(NaN, 1000)).toMatch(/Enter/);
  });
  it("a counter-offer must change the price", () => {
    expect(counterAmountError(900, 900, 1000)).toMatch(/different/);
    expect(counterAmountError(950, 900, 1000)).toBeNull();
  });
  it("an open offer past 72 hours shows as expired; an accepted one past its pay-by too", () => {
    expect(effectiveStatus({ status: "open", expires_at: earlier, pay_by: null }, now)).toBe("expired");
    expect(effectiveStatus({ status: "open", expires_at: later, pay_by: null }, now)).toBe("open");
    expect(effectiveStatus({ status: "accepted", expires_at: earlier, pay_by: earlier }, now)).toBe("expired");
    expect(effectiveStatus({ status: "accepted", expires_at: earlier, pay_by: later }, now)).toBe("accepted");
  });
  it("only the side that did not make the latest proposal can accept or counter", () => {
    const o = { status: "open" as const, expires_at: later, pay_by: null, proposed_by: "buyer" as const };
    expect(waitingOn(o)).toBe("seller");
    expect(canTake(o, "seller", "accept", now)).toBe(true);
    expect(canTake(o, "buyer", "accept", now)).toBe(false);
    expect(canTake(o, "buyer", "withdraw", now)).toBe(true);
    expect(canTake(o, "seller", "withdraw", now)).toBe(false);
    expect(canTake({ ...o, proposed_by: "seller" }, "buyer", "accept", now)).toBe(true);
  });
  it("nothing can be done on an expired offer", () => {
    const o = { status: "open" as const, expires_at: earlier, pay_by: null, proposed_by: "buyer" as const };
    expect(canTake(o, "seller", "accept", now)).toBe(false);
  });
  it("the Durqo fee is worked out on the agreed offer price, not the asking price", () => {
    expect(computeSuccessFee(800).feeCents).not.toBe(computeSuccessFee(1000).feeCents);
    expect(computeSuccessFee(800).priceCents).toBe(80000);
  });
});
