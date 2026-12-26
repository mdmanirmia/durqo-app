import { describe, expect, it } from "vitest";
import { OWNERSHIP_METHODS, OWNERSHIP_METHODS_AVAILABLE_NOW } from "@/lib/verification";

// Owner decision 26 Dec 2026: ownership only through a connected source.
describe("ownership verification", () => {
  it("accepts only connected sources", () => {
    expect([...OWNERSHIP_METHODS].sort()).toEqual(["ga4_connected", "stripe_connected"]);
  });
  it("offers only Google Analytics until Stripe connection ships", () => {
    expect(OWNERSHIP_METHODS_AVAILABLE_NOW).toEqual(["ga4_connected"]);
  });
});
