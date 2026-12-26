// Step 4 (26 Dec 2026): every listing carries one earning label, used for
// the card/listing-page label, the "Earning first" order and the income filter.
//
// Rule (one place, shared by every page):
//   1. If an admin set the revenue status, that wins.
//   2. Otherwise: average income over the last 12 completed months > 0
//      (same window as the listing's "Last 12 Month Average") = Earning;
//      anything else = Pre-revenue (owner decision 23 Dec 2026: a listing
//      without income data is shown as Pre-revenue).
// "Not disclosed" only appears when an admin sets it.

export type EarningStatus = "earning" | "pre_revenue" | "not_disclosed";
export type AdminRevenueStatus = "revenue" | "pre_revenue" | "not_disclosed" | null | undefined;

export function earningStatus(adminStatus: AdminRevenueStatus, avgMonthlyIncome12: number | undefined | null): EarningStatus {
  if (adminStatus === "revenue") return "earning";
  if (adminStatus === "pre_revenue") return "pre_revenue";
  if (adminStatus === "not_disclosed") return "not_disclosed";
  return (avgMonthlyIncome12 ?? 0) > 0 ? "earning" : "pre_revenue";
}

export const EARNING_LABEL: Record<EarningStatus, string> = {
  earning: "Earning",
  pre_revenue: "Pre-revenue",
  not_disclosed: "Income not disclosed",
};

/** "Earning first" order: earning listings, then the rest; newest first inside each group. */
export function earningFirst<T>(items: T[], status: (t: T) => EarningStatus, createdAt: (t: T) => string | number): T[] {
  const ts = (t: T) => {
    const v = createdAt(t);
    return typeof v === "number" ? v : new Date(v).getTime() || 0;
  };
  return [...items].sort((a, b) => {
    const ea = status(a) === "earning" ? 0 : 1;
    const eb = status(b) === "earning" ? 0 : 1;
    return ea !== eb ? ea - eb : ts(b) - ts(a);
  });
}
