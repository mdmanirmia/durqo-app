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

// Edition 2 (26 Dec 2026): every check comes from a connected source.
import { METHODS_AVAILABLE_NOW, reportedBySeller } from "@/lib/verification";
import { readFileSync as rf } from "node:fs";
describe("connection-only checks", () => {
  it("income and profit cannot be recorded from documents", () => {
    expect(METHODS_AVAILABLE_NOW.revenue).toEqual([]);
    expect(METHODS_AVAILABLE_NOW.profit).toEqual([]);
    for (const t of ["ownership", "traffic"] as const) expect(METHODS_AVAILABLE_NOW[t]).toEqual(["ga4_connected"]);
  });
  it("unchecked items are listed as reported by the seller", () => {
    const c = (state: string) => ({ type: "revenue", state }) as never;
    const v = { checks: { ownership: c("not_verified"), revenue: c("not_verified"), profit: c("not_verified"), traffic: c("verified") } } as never;
    expect(reportedBySeller(v)).toEqual(["revenue", "profit"]);
  });
  it("the listing panel never asks buyers for evidence", () => {
    const src = rf("src/components/listings/VerificationPanel.tsx", "utf8");
    expect(src).not.toContain("for evidence");
  });
});
