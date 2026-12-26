// 26 Dec 2026: owner decided to keep showing every sold listing as "Sold"
// (with the seal) for now, so nothing on the site reads this yet. The column
// and its database rules stay in place for when the labels are switched on.
//
// Three approved Sold statuses (Master Blueprint, Step 1 / P0-3, approved
// 26 Dec 2026). listings.status stays "sold" for every closed listing;
// listings.sale_outcome (migration 096) says which kind. The database only
// allows "sold_on_durqo" when a genuine completed Durqo order exists, so the
// green seal can never appear without a real sale behind it.

export type SaleOutcome = "sold_on_durqo" | "sold_outside" | "no_longer_available";

export const SALE_OUTCOME_LABEL: Record<SaleOutcome, string> = {
  sold_on_durqo: "Sold on Durqo",
  sold_outside: "Sold outside Durqo",
  no_longer_available: "No longer available",
};

export function toSaleOutcome(status: unknown, raw: unknown): SaleOutcome | undefined {
  if (status !== "sold") return undefined;
  return raw === "sold_on_durqo" || raw === "sold_outside" ? raw : "no_longer_available";
}

export function isSoldOnDurqo(outcome: SaleOutcome | undefined): boolean {
  return outcome === "sold_on_durqo";
}
