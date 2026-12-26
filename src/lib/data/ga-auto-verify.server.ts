import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// 26 Dec 2026 (owner): connecting Google Analytics verifies traffic
// automatically, with no admin step. Runs after every successful GA sync
// (on connect, "Sync now" and the daily sync), so the check stays current
// while the connection works and simply expires if it breaks.
// Ownership from the same connection still needs an admin's one-click
// confirmation that the property belongs to the listing's website (a seller
// could connect an unrelated property).
const VALID_DAYS = 40; // longer than the daily sync gap, so it never lapses while connected
const RENEW_WHEN_DAYS_LEFT = 20; // one new history row about every 20 days, not every day

export async function autoVerifyTrafficFromGa(listingId: string, now: Date = new Date()) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: current } = await admin
    .from("listing_verifications")
    .select("id, expires_at")
    .eq("listing_id", listingId)
    .eq("check_type", "traffic")
    .eq("status", "verified")
    .eq("method", "ga4_connected")
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const left = current?.expires_at ? (new Date(current.expires_at as string).getTime() - now.getTime()) / 86400000 : -1;
  if (left > RENEW_WHEN_DAYS_LEFT) return;

  const end = now.toISOString().slice(0, 10);
  const start = new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
  await admin.from("listing_verifications").insert({
    listing_id: listingId,
    check_type: "traffic",
    status: "verified",
    source_kind: "connected_source",
    provider: "ga4",
    method: "ga4_connected",
    period_start: start,
    period_end: end,
    public_summary: "Visitors read automatically from the website's Google Analytics, connected by the seller.",
    expires_at: new Date(now.getTime() + VALID_DAYS * 86400000).toISOString(),
  });
}
