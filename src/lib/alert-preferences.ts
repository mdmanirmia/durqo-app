// Step 9 (26 Dec 2026): which new listings a buyer wants in the daily email.
// No preferences saved = every new listing (same as before).

export type AlertPrefs = {
  categoryIds: string[];
  minPrice: number | null;
  maxPrice: number | null;
  earningOnly: boolean;
};

export type AlertCandidate = { categoryId: string | null; price: number | null; earning: "earning" | "pre_revenue" | "not_disclosed" };

export function matchesPrefs(l: AlertCandidate, p: AlertPrefs | null | undefined): boolean {
  if (!p) return true;
  if (p.categoryIds.length && (!l.categoryId || !p.categoryIds.includes(l.categoryId))) return false;
  if (p.minPrice != null && (l.price == null || l.price < p.minPrice)) return false;
  if (p.maxPrice != null && (l.price == null || l.price > p.maxPrice)) return false;
  if (p.earningOnly && l.earning !== "earning") return false;
  return true;
}

/** Clean what the form sends: known categories only, sensible budget. */
export function cleanPrefs(input: Partial<AlertPrefs>, knownCategories: string[]): AlertPrefs {
  const num = (v: unknown) => {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  };
  let minPrice = num(input.minPrice);
  let maxPrice = num(input.maxPrice);
  if (minPrice != null && maxPrice != null && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  return {
    categoryIds: [...new Set((input.categoryIds ?? []).filter((c) => knownCategories.includes(c)))],
    minPrice: minPrice || null,
    maxPrice,
    earningOnly: !!input.earningOnly,
  };
}
