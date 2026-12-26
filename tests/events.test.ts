import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { EVENT_LABELS } from "@/lib/events";

// Step 5: every business event is recorded by a database trigger.
describe("event records", () => {
  const sql = readFileSync("supabase/migrations/104_durqo_events.sql", "utf8");
  it("every event the triggers write has a label", () => {
    const written = [...sql.matchAll(/record_event\(\s*'([a-z_]+)'/g)].map((m) => m[1]);
    const caseNames = [...sql.matchAll(/then '([a-z_]+)'/g)].map((m) => m[1]);
    for (const e of [...written, ...caseNames, "listing_status_changed"]) expect(EVENT_LABELS[e], e).toBeTruthy();
  });
  it("triggers cover accounts, listings, orders, leads and verification", () => {
    for (const t of ["on public.profiles", "on public.listings", "on public.orders", "on public.messages", "on public.wishlists", "on public.valuation_leads", "on public.listing_verifications"])
      expect(sql).toContain(t);
  });
  it("a failed event never blocks the real action, and only the server can read events", () => {
    expect(sql).toContain("exception when others then");
    expect(sql).toContain("revoke all on public.durqo_events from anon, authenticated");
  });
  it("history is added once, only with real dates", () => {
    expect(sql).toContain("if not exists (select 1 from public.durqo_events where source = 'backfill')");
    expect(sql).toContain("cancelled_at is not null");
  });
});
