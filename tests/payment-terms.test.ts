import { describe, expect, it } from "vitest";
import { ONLINE_DEPOSIT_CAP, onlineChargeAmount } from "@/lib/payment-terms";

describe("BDT online charge cap", () => {
  it("is US$2,000", () => expect(ONLINE_DEPOSIT_CAP).toBe(2000));
  it("charges the full price up to the cap", () => {
    expect(onlineChargeAmount(500)).toBe(500);
    expect(onlineChargeAmount(2000)).toBe(2000);
  });
  it("charges only the cap above it", () => expect(onlineChargeAmount(10_000)).toBe(2000));
});
