import { describe, expect, it } from "vitest";
import { successFeeRate, computeSuccessFee, SUCCESS_FEE_TIERS } from "@/lib/fees";

// Owner-confirmed boundaries (Sep 6, 2026), listed in the Master Blueprint Step 2.
describe("success fee tiers", () => {
  it.each([
    [1, 0.1],
    [49_999.99, 0.1],
    [50_000, 0.07],
    [250_000, 0.07],
    [250_000.01, 0.05],
    [5_000_000, 0.05],
  ])("price %d uses rate %d", (price, rate) => {
    expect(successFeeRate(price)).toBe(rate);
  });

  it("charges the rate on the whole price, never marginally", () => {
    const b = computeSuccessFee(100_000, new Date("2026-12-26T00:00:00Z"));
    expect(b.priceCents).toBe(10_000_000);
    expect(b.feeCents).toBe(700_000);
    expect(b.netCents).toBe(9_300_000);
  });

  it("works in whole cents", () => {
    const b = computeSuccessFee(49_999.99);
    expect(b.feeCents).toBe(Math.round(4_999_999 * 0.1));
    expect(b.feeCents + b.netCents).toBe(b.priceCents);
  });

  it("publishes exactly three tiers, 10/7/5%", () => {
    expect(SUCCESS_FEE_TIERS.map((t) => t.rate)).toEqual([0.1, 0.07, 0.05]);
  });
});
