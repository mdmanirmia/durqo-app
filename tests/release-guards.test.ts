import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { escrowConfirmed } from "@/lib/payment-providers";

describe("release guards", () => {
  it("keeps Pay Later removed", () => {
    expect(existsSync("src/app/api/pay-later/init/route.ts")).toBe(false);
  });
  it("keeps Escrow.com off unless explicitly confirmed", () => {
    const before = process.env.ESCROW_CONFIRMED;
    delete process.env.ESCROW_CONFIRMED;
    expect(escrowConfirmed()).toBe(false);
    process.env.ESCROW_CONFIRMED = "true";
    expect(escrowConfirmed()).toBe(true);
    if (before === undefined) delete process.env.ESCROW_CONFIRMED;
    else process.env.ESCROW_CONFIRMED = before;
  });
  it("refuses Escrow.com checkout on the server when not confirmed", () => {
    const route = readFileSync("src/app/api/escrow/init/route.ts", "utf8");
    expect(route).toMatch(/if \(!escrowConfirmed\(\)\)/);
  });
  it("never grants blanket table access in a migration", () => {
    const dir = "supabase/migrations";
    for (const f of readdirSync(dir)) {
      const sql = readFileSync(`${dir}/${f}`, "utf8").toLowerCase();
      expect(sql.includes("grant all on all tables in schema public"), f).toBe(false);
    }
  });
});
