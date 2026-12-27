import { describe, expect, it } from "vitest";
import { CHECKLIST, buildCertificate, supportEnds } from "@/lib/certificate";

const base = {
  reference: "ABC12345",
  businessTitle: "LoopVista.com",
  businessUrl: "https://loopvista.com",
  category: "Websites",
  sellerName: "Keith Hickey",
  buyerName: "Sean Pitts",
  namesVerified: true,
  completedAt: "2026-12-20T10:00:00Z",
  items: ["Domain", "Website files"],
  agreementCode: "BFF05C96986C",
};

describe("Step 18 transfer certificate", () => {
  it("names the business, both sides and the date ownership passed; never the price", () => {
    const { text } = buildCertificate(base);
    expect(text).toContain("Buyer and new owner: Sean Pitts");
    expect(text).toContain("Ownership passed to the buyer on 2026-12-20");
    expect(text).toContain("Domain; Website files");
    expect(text).not.toMatch(/US\$|\$\d/);
  });
  it("says honestly when names were not verified from ID", () => {
    expect(buildCertificate({ ...base, namesVerified: false }).text).toContain("Names as shown on the Durqo accounts.");
  });
  it("same sale, same text (stable fingerprint)", () => {
    expect(buildCertificate(base).text).toBe(buildCertificate({ ...base }).text);
  });
  it("support window is 14 days; both sides have a checklist", () => {
    expect(supportEnds("2026-12-20T10:00:00Z").toISOString()).toBe("2027-01-03T10:00:00.000Z");
    expect(CHECKLIST.buyer.length).toBeGreaterThan(3);
    expect(CHECKLIST.seller.length).toBeGreaterThan(3);
  });
});
