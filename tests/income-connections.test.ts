import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isStripeRestrictedKey, isWooKeyPair, lastCompleteMonths, monthlyTotals, normaliseStoreUrl } from "@/lib/integrations/income-math";

// Step 13: connected income.
describe("connected income", () => {
  it("only Stripe restricted (read-only) keys are accepted, never secret keys", () => {
    expect(isStripeRestrictedKey("rk_live_" + "a".repeat(30))).toBe(true);
    expect(isStripeRestrictedKey("sk_live_" + "a".repeat(30))).toBe(false);
    expect(isStripeRestrictedKey("pk_live_" + "a".repeat(30))).toBe(false);
  });
  it("WooCommerce keys and store address are checked", () => {
    expect(isWooKeyPair("ck_" + "a".repeat(40), "cs_" + "b".repeat(40))).toBe(true);
    expect(isWooKeyPair("ck_short", "cs_" + "b".repeat(40))).toBe(false);
    expect(normaliseStoreUrl("shop.example.com/path")).toBe("https://shop.example.com");
    expect(normaliseStoreUrl("http://shop.example.com")).toBeNull();
    expect(normaliseStoreUrl("https://localhost")).toBeNull();
    expect(normaliseStoreUrl("https://192.168.1.4")).toBeNull();
  });
  it("monthly totals use the main currency", () => {
    const t = (iso: string) => Date.parse(iso) / 1000;
    const r = monthlyTotals([
      { at: t("2026-10-05"), amount: 100, currency: "USD" },
      { at: t("2026-10-20"), amount: 50.5, currency: "USD" },
      { at: t("2026-11-02"), amount: 80, currency: "USD" },
      { at: t("2026-11-03"), amount: 10, currency: "EUR" },
    ]);
    expect(r.currency).toBe("USD");
    expect(r.months).toEqual([
      { month: "2026-10", amount: 150.5, orders: 2 },
      { month: "2026-11", amount: 80, orders: 1 },
    ]);
  });
  it("last complete months", () => {
    expect(lastCompleteMonths(3, new Date("2026-12-26T00:00:00Z"))).toEqual(["2026-09", "2026-10", "2026-11"]);
  });
  it("keys are stored encrypted and the tables are server-only", () => {
    const actions = readFileSync("src/app/dashboard/seller/listings/income-connect-actions.ts", "utf8");
    expect(actions).toContain("credentials_enc: encryptSecret(");
    const sql = readFileSync("supabase/migrations/105_listing_income_connections.sql", "utf8");
    expect(sql).toContain("revoke all on public.listing_income_connections from anon, authenticated");
  });
  it("revenue is verified automatically from the connection", () => {
    const sync = readFileSync("src/lib/integrations/income-sync.server.ts", "utf8");
    expect(sync).toContain('source_kind: "connected_source"');
    expect(sync).toContain('check_type: "revenue"');
  });
});
