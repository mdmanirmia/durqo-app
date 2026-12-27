import { describe, expect, it } from "vitest";
import { MIN_SALES, categoryReadiness, percentile, salesValuation, type SaleRecord } from "../src/lib/sales-valuation";

const now = Date.parse("2026-12-26T00:00:00Z");
const sale = (price: number, profit: number | null, o: Partial<SaleRecord> = {}): SaleRecord => ({
  category_id: "saas",
  price_usd: price,
  monthly_revenue: profit != null ? profit * 2 : null,
  monthly_profit: profit,
  completed_at: "2026-10-01T00:00:00Z",
  excluded: false,
  facts_filled_at: "2026-10-01T01:00:00Z",
  ...o,
});

describe("valuation from real Durqo sales", () => {
  // Yearly-profit multiples 2, 2.5, 3, 3.5, 4.
  const five = [sale(2400, 100), sale(3000, 100), sale(3600, 100), sale(4200, 100), sale(4800, 100)];

  it("stays off until a category has enough sales", () => {
    expect(salesValuation(five.slice(0, MIN_SALES - 1), { categoryId: "saas", monthlyProfit: 200, monthlyRevenue: 400 }, now)).toBeNull();
  });

  it("uses the middle half of real multiples and says how many sales", () => {
    const v = salesValuation(five, { categoryId: "saas", monthlyProfit: 200, monthlyRevenue: 400 }, now)!;
    expect(v).toMatchObject({ basis: "durqo_sales", salesCount: 5, multipleLow: 2.5, multipleHigh: 3.5, measure: "profit", low: 6000, high: 8400 });
  });

  it("ignores excluded, old, other-category and not-yet-filled sales", () => {
    const noise = [
      sale(99999, 100, { excluded: true }),
      sale(99999, 100, { completed_at: "2023-01-01T00:00:00Z" }),
      sale(99999, 100, { category_id: "websites" }),
      sale(99999, 100, { facts_filled_at: null }),
    ];
    const v = salesValuation([...five, ...noise], { categoryId: "saas", monthlyProfit: 200, monthlyRevenue: 400 }, now)!;
    expect(v.salesCount).toBe(5);
    expect(v.high).toBe(8400);
  });

  it("uses revenue multiples for a business that isn't profitable yet", () => {
    const v = salesValuation(five, { categoryId: "saas", monthlyProfit: 0, monthlyRevenue: 300 }, now)!;
    expect(v.measure).toBe("revenue");
    expect(v.multipleLow).toBe(1.3); // 1.25 rounded
  });

  it("reports readiness per category", () => {
    const r = categoryReadiness([...five, sale(1000, 50, { category_id: "websites" })], now);
    expect(r.get("saas")).toEqual({ sales: 5, on: true });
    expect(r.get("websites")).toEqual({ sales: 1, on: false });
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
  });
});
