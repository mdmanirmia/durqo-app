import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CANCEL_REASON_LABEL, cancelReasonLabel } from "@/lib/cancel-reasons";

describe("order cancel reasons (migrations 099 and 137)", () => {
  // 137 replaced the check constraint with the current list (adds unpaid_expired).
  const sql = readFileSync("supabase/migrations/137_order_paid_at_and_unpaid_expiry.sql", "utf8");
  const start = sql.indexOf("add constraint orders_cancel_reason_check");
  const block = sql.slice(start, sql.indexOf("));", start));
  const allowed = [...block.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

  it("has a label for every reason the database accepts", () => {
    expect(allowed.length).toBeGreaterThan(0);
    for (const r of allowed) expect(CANCEL_REASON_LABEL[r as keyof typeof CANCEL_REASON_LABEL]).toBeTruthy();
  });
  it("only uses reasons the database accepts", () => {
    expect(Object.keys(CANCEL_REASON_LABEL).sort()).toEqual([...allowed].sort());
  });
  it("returns null when there is no reason", () => expect(cancelReasonLabel(null)).toBeNull());
});
