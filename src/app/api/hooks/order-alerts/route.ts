import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendOrderAlerts } from "@/lib/order-alerts";
import { sendBuyerCheckoutReminders } from "@/lib/buyer-checkout-reminders";
import { expireUnpaidOrders } from "@/lib/unpaid-order-expiry";
import { sendValuationFollowups } from "@/lib/valuation-followups";
import { syncReferralCommissions } from "@/lib/referrals";
import { sendListingShareGuides } from "@/lib/listing-share-guide";
import { sendMemberInstantAlerts, sendNewListingAlerts } from "@/lib/new-listing-alerts";
import { sendSellerReminders } from "@/lib/seller-reminders";
import { enforceDisputeDeadlines } from "@/lib/dispute-deadlines";
import { sendWeeklySummary } from "@/lib/weekly-summary";
import { expireOffers } from "@/lib/offer-expiry";
import { sendSellerReports, sendWatchAlerts } from "@/lib/come-back.server";
import { sendVerificationRefreshReminders } from "@/lib/verification-reminders.server";
import { fillSaleFacts } from "@/lib/sales-valuation.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Hit every 10 minutes by the Supabase pg_cron job from migration 069.
// Also sends the buyer checkout reminders (migration 084) and the
// valuation follow-ups (migration 085).
// No secret needed: it only sends alerts that are actually due, each at
// most once (admin_order_alerts), so an extra call does nothing.
export async function POST() {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false });
  try {
    await sendOrderAlerts(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] failed:", err);
  }
  // Dec 21, 2026: reminder emails to buyers with unpaid checkouts
  // (src/lib/buyer-checkout-reminders.ts), on the same 10-minute schedule.
  try {
    await sendBuyerCheckoutReminders(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] buyer reminders failed:", err);
  }
  // 31 Dec 2026: unpaid checkouts close automatically after 3 days
  // (10 for Escrow.com) - src/lib/unpaid-order-expiry.ts, migration 137.
  try {
    await expireUnpaidOrders(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] unpaid expiry failed:", err);
  }
  // Dec 21, 2026: follow-up to Free Valuation leads after about 2 days
  // (src/lib/valuation-followups.ts).
  try {
    await sendValuationFollowups(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] valuation follow-ups failed:", err);
  }
  // Dec 21, 2026: Refer & Earn commissions (src/lib/referrals.ts).
  try {
    await syncReferralCommissions(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] referral commissions failed:", err);
  }
  // Dec 25, 2026: "Share your listing" guide ~24h after approval
  // (src/lib/listing-share-guide.ts, migration 089).
  try {
    await sendListingShareGuides(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] share guides failed:", err);
  }
  // Dec 25, 2026: daily new-listing email to buyers (src/lib/new-listing-alerts.ts, migration 090).
  try {
    await sendNewListingAlerts(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] new-listing alerts failed:", err);
  }
  // Step 7 (Dec 26, 2026): one reminder to sellers who stopped halfway (src/lib/seller-reminders.ts).
  try {
    await sendSellerReminders(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] seller reminders failed:", err);
  }
  // Step 10 (Dec 26, 2026): Transfer Room dispute time limits.
  try {
    await enforceDisputeDeadlines(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] dispute deadlines failed:", err);
  }
  // Step 11 (Dec 26, 2026): Monday summary email to the admin, once a week.
  try {
    await sendWeeklySummary(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] weekly summary failed:", err);
  }
  // Step 12 (Dec 26, 2026): offers past their time become expired.
  try {
    await expireOffers(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] offer expiry failed:", err);
  }
  // Step 19 (Dec 26, 2026): price-drop / sold emails for saved listings, and
  // the monthly seller report (src/lib/come-back.server.ts, migration 119).
  try {
    await sendWatchAlerts(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] watch alerts failed:", err);
  }
  // Step 22 (Dec 26, 2026): income at the time of each new sale, for valuations.
  try {
    await fillSaleFacts(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] sale facts failed:", err);
  }
  // Step 20 (Dec 26, 2026): members get matching new listings straight away.
  try {
    await sendMemberInstantAlerts(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] member instant alerts failed:", err);
  }
  try {
    await sendSellerReports(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] seller reports failed:", err);
  }
  // 28 Dec 2026: one optional reminder when a listing's check is over 6 months old.
  try {
    await sendVerificationRefreshReminders(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] verification reminders failed:", err);
  }
  return NextResponse.json({ ok: true });
}
