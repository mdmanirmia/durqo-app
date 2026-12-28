import { describe, expect, it } from "vitest";
import { buildTimeline, canViewPassport, currentChecks, currentOwnerId, incomeHistory, ownershipChain, type PassportCheckRow } from "@/lib/passport";

const now = new Date("2026-12-26T12:00:00Z").getTime();
const check = (o: Partial<PassportCheckRow>): PassportCheckRow => ({
  check_type: "traffic", status: "verified", method: "ga4_connected", verified_at: "2026-12-01T00:00:00Z",
  expires_at: "2027-01-30T00:00:00Z", ended_at: null, ended_reason: null, period_start: null, period_end: null, ...o,
});

describe("Step 8 Business Passport", () => {
  it("is public by default, for everyone (owner, 28 Dec 2026)", () => {
    expect(canViewPassport(null, { id: null, isAdmin: false }, "owner")).toBe(true);
    expect(canViewPassport("public", { id: null, isAdmin: false }, "owner")).toBe(true);
    expect(canViewPassport("signed_in", { id: null, isAdmin: false }, "owner")).toBe(true);
  });
  it("hidden by Durqo: only the owner and admins can open it", () => {
    expect(canViewPassport("private", { id: null, isAdmin: false }, "owner")).toBe(false);
    expect(canViewPassport("private", { id: "x", isAdmin: false }, "owner")).toBe(false);
    expect(canViewPassport("private", { id: "owner", isAdmin: false }, "owner")).toBe(true);
    expect(canViewPassport("private", { id: null, isAdmin: true }, "owner")).toBe(true);
  });
  it("an expired check is not current and shows as expired in the timeline", () => {
    const old = check({ expires_at: "2026-12-20T00:00:00Z" });
    expect(currentChecks([old], now).traffic).toBeUndefined();
    const t = buildTimeline({ listedAt: "2026-11-01T00:00:00Z", checks: [old], connections: [], soldOnDurqoAt: null, now });
    expect(t[0].text).toMatch(/expired/);
  });
  it("the timeline is newest first and includes connections and the sale", () => {
    const t = buildTimeline({
      listedAt: "2026-11-01T00:00:00Z",
      checks: [check({})],
      connections: [{ label: "Google Analytics", connectedAt: "2026-11-15T00:00:00Z" }],
      soldOnDurqoAt: "2026-12-20T00:00:00Z",
      now,
    });
    expect(t.map((x) => x.kind)).toEqual(["sale", "check", "connection", "listing"]);
  });
  it("a rejected check never shows as checked", () => {
    const t = buildTimeline({ listedAt: "2026-11-01T00:00:00Z", checks: [check({ status: "rejected" })], connections: [], soldOnDurqoAt: null, now });
    expect(t.some((x) => x.text.includes("checked by Durqo"))).toBe(false);
  });
});

// Step 21 (Dec 26, 2026): Business Passport (full).

describe("Passport ownership chain", () => {
  const rows = [
    { owner_no: 2, user_id: "buyer-uuid", since: "2026-12-20T00:00:00Z", until: null, via: "bought_on_durqo", order_id: "o1" },
    { owner_no: 1, user_id: "seller-uuid", since: "2026-01-05T00:00:00Z", until: "2026-12-20T00:00:00Z", via: "listed", order_id: null },
  ];
  it("lists owners by number with dates and certificate, never a name or id", () => {
    const chain = ownershipChain(rows, { createdAt: "2026-01-05T00:00:00Z" }, { o1: "ABC123DEF456" });
    expect(chain.map((o) => o.no)).toEqual([1, 2]);
    expect(chain[1]).toMatchObject({ via: "bought_on_durqo", certificateCode: "ABC123DEF456", until: null });
    expect(JSON.stringify(chain)).not.toMatch(/uuid|seller|buyer|name|email/);
  });
  it("starts with the seller as owner 1 when nothing was sold yet", () => {
    expect(ownershipChain([], { createdAt: "2026-01-05T00:00:00Z" })).toEqual([{ no: 1, since: "2026-01-05T00:00:00Z", until: null, via: "listed", certificateCode: null }]);
  });
  it("hands the Passport to the new owner after a sale", () => {
    expect(currentOwnerId(rows, "seller-uuid")).toBe("buyer-uuid");
    expect(currentOwnerId([], "seller-uuid")).toBe("seller-uuid");
  });
  it("puts the handover in the timeline", () => {
    const chain = ownershipChain(rows, { createdAt: "2026-01-05T00:00:00Z" });
    const t = buildTimeline({ listedAt: "2026-01-05T00:00:00Z", checks: [], connections: [], soldOnDurqoAt: "2026-12-20T00:00:00Z", owners: chain, now: Date.parse("2026-12-26T00:00:00Z") });
    expect(t[0].text).toBe("Sold on Durqo; Owner 2 took over");
    expect(t.filter((x) => x.kind === "sale")).toHaveLength(1);
  });
});

describe("Passport connected income history", () => {
  it("groups by currency, fills missing months with 0 and keeps the sources", () => {
    const h = incomeHistory([
      { month: "2026-09-01", amount: 100, currency: "usd", provider: "stripe" },
      { month: "2026-11-01", amount: 50, currency: "USD", provider: "woocommerce" },
      { month: "2026-11-01", amount: 25, currency: "USD", provider: "stripe" },
    ]);
    expect(h).toHaveLength(1);
    expect(h[0].months).toEqual([
      { month: "2026-09", amount: 100 },
      { month: "2026-10", amount: 0 },
      { month: "2026-11", amount: 75 },
    ]);
    expect(h[0].providers).toEqual(["stripe", "woocommerce"]);
    expect(h[0].total).toBe(175);
  });
});
