// Three approved Sold statuses (Master Blueprint, Step 1 / P0-3, approved
// 26 Dec 2026). listings.status stays "sold" for every closed listing;
// listings.sale_outcome (migration 096) says which kind. The database only
// allows "sold_on_durqo" when a genuine completed Durqo order exists, so the
// green seal can never appear without a real sale behind it.

// "sold_legacy" (migration 097, owner decision 26 Dec 2026): the 19 listings
// already sold before the rule keep showing "Sold" with the seal. The
// database never gives it to any other listing.
export type SaleOutcome = "sold_on_durqo" | "sold_outside" | "no_longer_available" | "sold_legacy";

export const SALE_OUTCOME_LABEL: Record<SaleOutcome, string> = {
  sold_on_durqo: "Sold on Durqo",
  sold_outside: "Sold outside Durqo",
  no_longer_available: "No longer available",
  sold_legacy: "Sold",
};

export function toSaleOutcome(status: unknown, raw: unknown): SaleOutcome | undefined {
  if (status !== "sold") return undefined;
  return raw === "sold_on_durqo" || raw === "sold_outside" || raw === "sold_legacy" ? raw : "no_longer_available";
}

export function isSoldOnDurqo(outcome: SaleOutcome | undefined): boolean {
  return outcome === "sold_on_durqo";
}

// Listings that show the green seal: genuine Durqo sales plus the legacy ones.
export function showsSoldSeal(outcome: SaleOutcome | undefined): boolean {
  return outcome === "sold_on_durqo" || outcome === "sold_legacy";
}
