import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cleanPrefs, matchesPrefs } from "@/lib/alert-preferences";

// Step 9: buyers get only the new listings they asked for.
describe("buyer alert preferences", () => {
  const L = (categoryId: string, price: number, earning: "earning" | "pre_revenue" = "earning") => ({ categoryId, price, earning });
  it("no preferences = every listing", () => expect(matchesPrefs(L("saas", 500), null)).toBe(true));
  it("category, budget and earning-only all apply", () => {
    const p = { categoryIds: ["saas", "websites"], minPrice: 100, maxPrice: 5000, earningOnly: true };
    expect(matchesPrefs(L("saas", 1000), p)).toBe(true);
    expect(matchesPrefs(L("domains", 1000), p)).toBe(false);
    expect(matchesPrefs(L("saas", 9000), p)).toBe(false);
    expect(matchesPrefs(L("saas", 50), p)).toBe(false);
    expect(matchesPrefs(L("saas", 1000, "pre_revenue"), p)).toBe(false);
  });
  it("form input is cleaned", () => {
    expect(cleanPrefs({ categoryIds: ["saas", "fake"], minPrice: 900, maxPrice: 100 }, ["saas"])).toEqual({ categoryIds: ["saas"], minPrice: 100, maxPrice: 900, earningOnly: false });
  });
  it("the daily email uses the preferences and links to them", () => {
    expect(readFileSync("src/lib/new-listing-alerts.ts", "utf8")).toContain("matchesPrefs(l, prefsBy.get(u.id))");
    expect(readFileSync("src/lib/new-listing-alert-email.ts", "utf8")).toContain("#alert-preferences");
  });
});
