import { describe, expect, it } from "vitest";
import { buildTimeline, canViewPassport, currentChecks, type PassportCheckRow } from "@/lib/passport";

const now = new Date("2026-12-26T12:00:00Z").getTime();
const check = (o: Partial<PassportCheckRow>): PassportCheckRow => ({
  check_type: "traffic", status: "verified", method: "ga4_connected", verified_at: "2026-12-01T00:00:00Z",
  expires_at: "2027-01-30T00:00:00Z", ended_at: null, ended_reason: null, period_start: null, period_end: null, ...o,
});

describe("Step 8 Business Passport", () => {
  it("is private by default: only the owner and admins", () => {
    expect(canViewPassport(null, { id: "x", isAdmin: false }, "owner")).toBe(false);
    expect(canViewPassport(null, { id: "owner", isAdmin: false }, "owner")).toBe(true);
    expect(canViewPassport("private", { id: null, isAdmin: true }, "owner")).toBe(true);
  });
  it("signed-in visibility needs a login; public needs nothing", () => {
    expect(canViewPassport("signed_in", { id: null, isAdmin: false }, "owner")).toBe(false);
    expect(canViewPassport("signed_in", { id: "x", isAdmin: false }, "owner")).toBe(true);
    expect(canViewPassport("public", { id: null, isAdmin: false }, "owner")).toBe(true);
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
