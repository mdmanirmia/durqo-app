import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { toSaleOutcome, showsSoldSeal, SALE_OUTCOME_LABEL } from "@/lib/sale-outcome";

describe("sold statuses (migrations 096/097)", () => {
  it("is empty for listings that are not sold", () => {
    expect(toSaleOutcome("published", "sold_on_durqo")).toBeUndefined();
  });
  it("falls back to 'No longer available' for an unknown value", () => {
    expect(toSaleOutcome("sold", null)).toBe("no_longer_available");
    expect(toSaleOutcome("sold", "something_else")).toBe("no_longer_available");
  });
  it("shows the seal only for real Durqo sales and the 19 legacy listings", () => {
    expect(showsSoldSeal("sold_on_durqo")).toBe(true);
    expect(showsSoldSeal("sold_legacy")).toBe(true);
    expect(showsSoldSeal("sold_outside")).toBe(false);
    expect(showsSoldSeal("no_longer_available")).toBe(false);
  });
  it("has a label for every value the database allows", () => {
    const sql = readFileSync("supabase/migrations/097_sale_outcome_legacy_sold.sql", "utf8");
    const allowed = [...sql.matchAll(/'(sold_on_durqo|sold_outside|no_longer_available|sold_legacy)'/g)].map((m) => m[1]);
    for (const v of new Set(allowed)) expect(SALE_OUTCOME_LABEL[v as keyof typeof SALE_OUTCOME_LABEL]).toBeTruthy();
  });
});
