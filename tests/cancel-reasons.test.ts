import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CANCEL_REASON_LABEL, cancelReasonLabel } from "@/lib/cancel-reasons";

describe("order cancel reasons (migration 099)", () => {
  const sql = readFileSync("supabase/migrations/099_order_cancel_reasons.sql", "utf8");
  const block = sql.slice(sql.indexOf("cancel_reason in ("), sql.indexOf(")),"));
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
