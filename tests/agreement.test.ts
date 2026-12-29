import { describe, expect, it } from "vitest";
import { buildAgreement, initials, signatureMatches, verifyCode } from "@/lib/agreement";
import { computeSuccessFee, successFeeRate } from "@/lib/fees";

const base = {
  reference: "R1",
  date: "2026-12-26",
  sellerName: "Keith Hickey",
  buyerName: "Sean Pitts",
  businessTitle: "LoopVista.com",
  businessUrl: "https://loopvista.com",
  category: "Websites",
  priceUsd: 9000,
  feeRate: successFeeRate(9000),
  feeUsd: computeSuccessFee(9000).feeCents / 100,
  assets: [{ name: "Domain", buyerReceives: "loopvista.com", method: "Registrar transfer" }],
};

describe("Step 15 digital purchase agreement", () => {
  it("is filled from the deal: names, price, fee, assets", () => {
    const { text } = buildAgreement(base);
    expect(text).toContain("Seller: Keith Hickey. Buyer: Sean Pitts.");
    expect(text).toContain("US$9,000.00");
    expect(text).toContain("10% of the price (US$900.00)");
    expect(text).toContain("1. Domain: loopvista.com (handover: Registrar transfer)");
  });
  it("says when ownership passes and what the seller owes afterwards", () => {
    const { text } = buildAgreement(base);
    expect(text).toMatch(/Ownership of the business .* passes to the buyer when the buyer approves the handover/);
    expect(text).toMatch(/12 months/);
  });
  it("the same deal always gives the same text (so the fingerprint is stable)", () => {
    expect(buildAgreement(base).text).toBe(buildAgreement({ ...base }).text);
    expect(buildAgreement(base).text).not.toBe(buildAgreement({ ...base, priceUsd: 9001 }).text);
  });
  it("the signature must be the verified legal name", () => {
    expect(signatureMatches("  keith   hickey ", "Keith Hickey")).toBe(true);
    expect(signatureMatches("Keith H", "Keith Hickey")).toBe(false);
  });
  it("public page shows only initials and a short code", () => {
    expect(initials("Md Rahim Uddin")).toBe("M. R. U.");
    expect(verifyCode("abcdef0123456789")).toBe("ABCDEF012345");
  });
});
