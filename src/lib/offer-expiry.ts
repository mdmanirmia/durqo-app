import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Step 12 (26 Dec 2026): offers past their time become "expired" (open
// offers after 72 hours, accepted offers not paid within 7 days). The
// status change is recorded in durqo_events by the table's trigger.
export async function expireOffers(admin: AdminClient) {
  const now = new Date().toISOString();
  await admin.from("listing_offers").update({ status: "expired", updated_at: now }).eq("status", "open").lt("expires_at", now);
  await admin.from("listing_offers").update({ status: "expired", updated_at: now }).eq("status", "accepted").lt("pay_by", now);
}
