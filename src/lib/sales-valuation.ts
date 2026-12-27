// Step 22 (Dec 26, 2026): valuations from real Durqo sales.
//
// When a category has at least MIN_SALES completed Durqo sales in the last
// WINDOW_MONTHS with known income, the free valuation uses what those
// businesses actually sold for (as a multiple of yearly profit, or of
// yearly revenue for a business that isn't profitable yet) instead of the
// typical multiples. The range is the middle half of those real multiples
// (25th to 75th percentile), and the result always says how many sales it
// is based on. Until then the existing method is used, unchanged.

export const MIN_SALES = 5;
export const WINDOW_MONTHS = 24;

export type SaleRecord = {
  category_id: string;
  price_usd: number;
  monthly_revenue: number | null;
  monthly_profit: number | null;
  completed_at: string;
  excluded: boolean;
  facts_filled_at: string | null;
};

export type SalesValuation = {
  low: number;
  high: number;
  basis: "durqo_sales";
  salesCount: number;
  multipleLow: number;
  multipleHigh: number;
  measure: "profit" | "revenue";
};

function inWindow(r: SaleRecord, now: number) {
  return now - Date.parse(r.completed_at) <= WINDOW_MONTHS * 30.44 * 86_400_000;
}

/** Sales that count: not excluded, recent, with income recorded. */
export function usableSales(records: SaleRecord[], categoryId: string, now: number) {
  return records.filter((r) => r.category_id === categoryId && !r.excluded && r.facts_filled_at && inWindow(r, now) && r.price_usd > 0);
}

export function percentile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

const round100 = (n: number) => Math.round(n / 100) * 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function salesValuation(
  records: SaleRecord[],
  input: { categoryId: string; monthlyProfit: number; monthlyRevenue: number },
  now: number
): SalesValuation | null {
  const sales = usableSales(records, input.categoryId, now);
  const pick = (measure: "profit" | "revenue", yearly: number) => {
    const multiples = sales
      .map((s) => {
        const m = measure === "profit" ? s.monthly_profit : s.monthly_revenue;
        return m != null && m > 0 ? s.price_usd / (m * 12) : null;
      })
      .filter((x): x is number => x != null && Number.isFinite(x))
      .sort((a, b) => a - b);
    if (multiples.length < MIN_SALES) return null;
    const lowM = percentile(multiples, 0.25), highM = percentile(multiples, 0.75);
    return {
      low: round100(yearly * lowM),
      high: round100(yearly * highM),
      basis: "durqo_sales" as const,
      salesCount: multiples.length,
      multipleLow: round1(lowM),
      multipleHigh: round1(highM),
      measure,
    };
  };
  if (input.monthlyProfit > 0) return pick("profit", input.monthlyProfit * 12);
  if (input.monthlyRevenue > 0) return pick("revenue", input.monthlyRevenue * 12);
  return null;
}

/** Per category: how many sales count and whether real-sales valuation is on. */
export function categoryReadiness(records: SaleRecord[], now: number) {
  const out = new Map<string, { sales: number; on: boolean }>();
  for (const r of records) {
    if (out.has(r.category_id)) continue;
    const n = usableSales(records, r.category_id, now).filter((s) => (s.monthly_profit ?? 0) > 0 || (s.monthly_revenue ?? 0) > 0).length;
    out.set(r.category_id, { sales: n, on: n >= MIN_SALES });
  }
  return out;
}
