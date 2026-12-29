import { describe, expect, it } from "vitest";
import { CATEGORY_MULTIPLES, estimateValuation } from "../src/lib/valuation";
import { CATEGORY_MAP } from "../src/lib/categories";

describe("valuation uses published sale data (26 Dec 2026)", () => {
  it("combines several marketplaces where they publish data", () => {
    expect(CATEGORY_MULTIPLES.websites.low).toBe(2.0);
    expect(CATEGORY_MULTIPLES.websites.source).toMatch(/Empire Flippers/);
    expect(CATEGORY_MULTIPLES.newsletters).toMatchObject({ low: 2.0, high: 3.75 });
  });
  it("every category has a multiple and names its source", () => {
    for (const id of Object.keys(CATEGORY_MAP)) {
      const m = CATEGORY_MULTIPLES[id];
      expect(m, id).toBeTruthy();
      expect(m.source.length, id).toBeGreaterThan(10);
      expect(m.high, id).toBeGreaterThanOrEqual(m.low);
    }
  });
  it("SaaS uses Flippa H1 2026: average 2.47x to top quarter 4.06x", () => {
    expect(CATEGORY_MULTIPLES.saas).toMatchObject({ low: 2.47, high: 4.06 });
    const r = estimateValuation({ categoryId: "saas", monthlyRevenue: 2000, monthlyProfit: 1000, businessAgeYears: 2 });
    expect(r).toMatchObject({ basis: "profit", low: 29600, high: 48700 });
    expect(r.source).toMatch(/Flippa/);
    expect(r.source).toMatch(/Acquire/);
  });
});
