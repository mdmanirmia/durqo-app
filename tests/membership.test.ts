import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NEVER_FOR_SALE, PERKS, membershipActive, paidPlanSwitchedOn } from "../src/lib/membership";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("buyer membership", () => {
  it("is switched off unless the owner turns it on", () => {
    expect(paidPlanSwitchedOn({})).toBe(false);
    expect(paidPlanSwitchedOn({ MEMBERSHIP_PAID_ON: "1" })).toBe(false);
    expect(paidPlanSwitchedOn({ MEMBERSHIP_PAID_ON: "true" })).toBe(true);
  });

  it("counts only active, unexpired memberships", () => {
    const now = Date.parse("2026-12-26T00:00:00Z");
    expect(membershipActive({ status: "active", ends_at: null }, now)).toBe(true);
    expect(membershipActive({ status: "active", ends_at: "2026-12-25T00:00:00Z" }, now)).toBe(false);
    expect(membershipActive({ status: "cancelled", ends_at: null }, now)).toBe(false);
    expect(membershipActive(null, now)).toBe(false);
  });
});

describe("badges can never be bought (owner rule)", () => {
  it("no paid perk is a badge, a verification or a funds result", () => {
    for (const p of PERKS) expect(`${p.title} ${p.text}`).not.toMatch(/badge|verified|verification/i);
    expect(NEVER_FOR_SALE.join(" ")).toMatch(/Verified badge/);
  });

  it("the code that gives badges and check results never looks at memberships", () => {
    const files = [
      "src/lib/verification.ts",
      "src/lib/data/verification.server.ts",
      "src/lib/funds.ts",
      "src/lib/actions/funds.ts",
      "src/lib/passport.ts",
      "src/lib/passport.server.ts",
      "src/app/dashboard/admin/verification-actions.ts",
    ];
    for (const f of files) expect(read(f), f).not.toMatch(/membership|buyer_memberships/i);
    // Database: the functions that set listing / seller verification.
    const sql = readdirSync(join(root, "supabase/migrations"))
      .filter((f) => f.endsWith(".sql") && f !== "120_buyer_memberships.sql")
      .map((f) => read(`supabase/migrations/${f}`))
      .join("\n");
    expect(sql).not.toMatch(/buyer_memberships/);
  });
});
