import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyCheckVerified } from "@/lib/verification-notify.server";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";

// 26 Dec 2026 (owner): connecting Google Analytics verifies traffic
// automatically, with no admin step. Runs after every successful GA sync
// (on connect, "Sync now" and the daily sync), so the check stays current
// while the connection works and simply expires if it breaks.
// Ownership from the same connection still needs an admin's one-click
// confirmation that the property belongs to the listing's website (a seller
// could connect an unrelated property).
const RENEW_WHEN_DAYS_LEFT = 20; // one new history row about every 20 days, not every day

export async function autoVerifyTrafficFromGa(listingId: string, now: Date = new Date()) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: current } = await admin
    .from("listing_verifications")
    .select("id, verified_at")
    .eq("listing_id", listingId)
    .eq("check_type", "traffic")
    .eq("status", "verified")
    .eq("method", "ga4_connected")
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // 28 Dec 2026: checks no longer expire; a fresh row about every 20 days keeps "data up to" current.
  const age = current?.verified_at ? (now.getTime() - new Date(current.verified_at as string).getTime()) / 86400000 : Infinity;
  if (age < RENEW_WHEN_DAYS_LEFT) return;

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
    public_summary: "Visitors and page views for the last 90 days, up to the latest day (updated daily).",
    expires_at: null,
  });
  await notifyCheckVerified(listingId, "traffic", "ga4_connected", true);
}

// 2 Jan 2027 (owner: "notification ok thake jeikhane admin er dorkar"):
// Google Analytics can prove ownership only after an admin checks that the
// property belongs to the listing's website, so tell the admin when a seller
// connects it. Drafts are skipped: the admin reviews those at submission and
// sees the connection on the ownership check then.
export async function notifyAdminGaOwnership(listingId: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: listing } = await admin
    .from("listings")
    .select("id, title, is_form_draft, status")
    .eq("id", listingId)
    .maybeSingle();
  if (!listing || listing.is_form_draft || listing.status === "draft") return;
  const { count } = await admin
    .from("listing_verifications")
    .select("id", { count: "exact", head: true })
    .eq("listing_id", listingId)
    .eq("check_type", "ownership")
    .eq("status", "verified");
  if ((count ?? 0) > 0) return;
  const { data: conn } = await admin
    .from("listing_ga_connections")
    .select("ga_property_display_name, ga_account_display_name")
    .eq("listing_id", listingId)
    .maybeSingle();
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
  const prop = conn?.ga_property_display_name ? ` (property: ${esc(String(conn.ga_property_display_name))})` : "";
  await sendEmail(
    ADMIN_EMAIL,
    `Google Analytics connected, check ownership: ${listing.title}`,
    `<p>The seller of <b>${esc(String(listing.title))}</b> connected Google Analytics${prop}. Traffic is verified automatically.</p>
     <p>Business ownership is not verified yet: check that the property belongs to the listing's website, then record it under Business ownership (Google Analytics connected).</p>
     <p><a href="https://www.durqo.com/dashboard/admin/listings/${listingId}/edit#verification">Open the listing</a></p>`
  );
}
