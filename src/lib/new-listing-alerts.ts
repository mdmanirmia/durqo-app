import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmailBatch, type BatchEmail } from "@/lib/email";
import { listAllAuthUsers } from "@/lib/notifications";
import { CATEGORY_MAP } from "@/lib/categories";
import { loadListingFacts } from "@/lib/listing-facts.server";
import { mayReceiveMarketing } from "@/lib/marketing-consent";
import { matchesPrefs, type AlertPrefs } from "@/lib/alert-preferences";
import { earningStatus, type AdminRevenueStatus, type EarningStatus } from "@/lib/earning-status";
import {
  newListingAlertSubject,
  newListingsDigestSubject,
  renderNewListingAlertEmail,
  renderNewListingsDigestEmail,
  type AlertListing,
} from "@/lib/new-listing-alert-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 25, 2026: when listings are approved, every account gets one email a
// day about them (Flippa / Empire Flippers style daily alert). Sent from
// 14:00 UTC (8 pm in Bangladesh); listings approved later wait for the next
// day. The seller never gets their own listing. Opt out in one click.
// Runs every 10 minutes from /api/hooks/order-alerts; each run sends at
// most MAX_PER_RUN so it stays well inside the function's time limit, and
// listing_alert_deliveries makes every person's email go out once per day.
const SEND_HOUR_UTC = 14;
const MAX_PER_RUN = 300;
const SITE = "https://www.durqo.com";

function secret() {
  return process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "durqo";
}
export function unsubscribeToken(userId: string) {
  return createHmac("sha256", secret()).update(`listing-alerts:${userId}`).digest("hex").slice(0, 32);
}
export function unsubscribeUrl(userId: string) {
  return `${SITE}/unsubscribe/listing-alerts?u=${userId}&t=${unsubscribeToken(userId)}`;
}

// Called when an admin approves a listing.
export async function queueListingAlert(admin: AdminClient, listingId: string) {
  await admin.from("listing_alert_queue").upsert({ listing_id: listingId }, { onConflict: "listing_id", ignoreDuplicates: true });
}

export async function sendNewListingAlerts(admin: AdminClient) {
  const now = new Date();
  if (now.getUTCHours() < SEND_HOUR_UTC) return { sent: 0 };
  const today = now.toISOString().slice(0, 10);
  const cutoff = `${today}T${String(SEND_HOUR_UTC).padStart(2, "0")}:00:00Z`;

  // Pick up everything approved before today's send time.
  await admin.from("listing_alert_queue").update({ digest_day: today }).is("digest_day", null).lte("approved_at", cutoff);
  const { data: queued } = await admin.from("listing_alert_queue").select("listing_id").eq("digest_day", today);
  if (!queued?.length) return { sent: 0 };

  const listings = await loadAlertListings(admin, queued.map((q) => q.listing_id as string));
  if (!listings.length) return { sent: 0 };

  // Everyone with a confirmed email who hasn't opted out or already been sent today's.
  const [users, { data: optedOut }, { data: done }, { data: names }, { data: prefRows }] = await Promise.all([
    listAllAuthUsers(admin),
    admin.from("profiles").select("id, marketing_consent, listing_alerts_opt_out"),
    admin.from("listing_alert_deliveries").select("user_id").eq("digest_day", today),
    admin.from("profiles").select("id, full_name"),
    admin.from("buyer_alert_preferences").select("user_id, category_ids, min_price, max_price, earning_only"),
  ]);
  // Step 9: each buyer's chosen categories, budget and "earning only".
  const prefsBy = new Map<string, AlertPrefs>(
    (prefRows ?? []).map((r) => [
      r.user_id as string,
      {
        categoryIds: (r.category_ids as string[]) ?? [],
        minPrice: r.min_price != null ? Number(r.min_price) : null,
        maxPrice: r.max_price != null ? Number(r.max_price) : null,
        earningOnly: !!r.earning_only,
      },
    ])
  );
  // Step 1 (CASL): only people who may get marketing emails (see marketing-consent.ts).
  const notAllowed = (optedOut ?? []).filter((p) => !mayReceiveMarketing(p)).map((p) => p.id as string);
  const skip = new Set([...notAllowed, ...(done ?? []).map((d) => d.user_id as string)]);
  const nameById = new Map((names ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? ""]));
  const due = users.filter((u) => u.email && u.email_confirmed_at && !skip.has(u.id)).slice(0, MAX_PER_RUN);
  if (!due.length) return { sent: 0 };

  // Claim first so a parallel run never sends the same person twice.
  const { data: claimed } = await admin
    .from("listing_alert_deliveries")
    .upsert(due.map((u) => ({ digest_day: today, user_id: u.id })), { onConflict: "digest_day,user_id", ignoreDuplicates: true })
    .select("user_id");
  const claimedIds = new Set((claimed ?? []).map((c) => c.user_id as string));

  const batch: (BatchEmail & { userId: string })[] = [];
  for (const u of due) {
    if (!claimedIds.has(u.id)) continue;
    const mine = listings.filter((l) => l.sellerId !== u.id && matchesPrefs(l, prefsBy.get(u.id)));
    if (!mine.length) continue; // nothing today that matches what they asked for (or only their own listing)
    const name = nameById.get(u.id) || "there";
    const unsub = unsubscribeUrl(u.id);
    const headers = { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    if (mine.length === 1) {
      const msg = { buyerName: name, ...mine[0], unsubscribeUrl: unsub };
      batch.push({ userId: u.id, to: u.email!, subject: newListingAlertSubject(msg), html: renderNewListingAlertEmail(msg), headers });
    } else {
      batch.push({ userId: u.id, to: u.email!, subject: newListingsDigestSubject(mine), html: renderNewListingsDigestEmail(name, mine, unsub), headers });
    }
  }
  if (!batch.length) return { sent: 0 };

  const res = await sendEmailBatch(batch.map(({ to, subject, html, headers }) => ({ to, subject, html, headers })));
  if (res.failed.length) {
    // Let a later run try those people again.
    const failedIds = batch.filter((b) => res.failed.includes(b.to)).map((b) => b.userId);
    if (failedIds.length) await admin.from("listing_alert_deliveries").delete().eq("digest_day", today).in("user_id", failedIds);
  }
  return { sent: res.sent.length, failed: res.failed.length };
}

// Listing details for the email, only for listings that are live.
export async function loadAlertListings(admin: AdminClient, ids: string[]) {
  const { data: rows } = await admin
    .from("listings")
    .select("id, title, slug, status, category_id, seller_id, price, discounted_price, monthly_expenses, business_age_years, monetization_type_ids, overview, revenue_status")
    .in("id", ids)
    .eq("status", "published");
  if (!rows?.length) return [];

  const sellerIds = [...new Set(rows.map((r) => r.seller_id as string))];
  const { data: sellers } = await admin.from("profiles").select("id, verification_status").in("id", sellerIds);
  const verified = new Set((sellers ?? []).filter((p) => p.verification_status === "verified").map((p) => p.id as string));

  const facts = await loadListingFacts(admin, rows as { id: string }[]);
  const listings = rows.map((r) => {
    const f = facts.get(r.id as string);
    const price = (r.discounted_price ?? r.price) != null ? Number(r.discounted_price ?? r.price) : null;
    const l: AlertListing & { sellerId: string; categoryId: string | null; earning: EarningStatus } = {
      sellerId: r.seller_id as string,
      categoryId: (r.category_id as string | null) ?? null,
      earning: earningStatus((r.revenue_status as AdminRevenueStatus) ?? null, f?.revenue ?? null),
      title: (r.title as string) || "New listing",
      category: CATEGORY_MAP[r.category_id as string]?.name ?? null,
      overview: (r.overview as string | null) ?? null,
      price,
      revenue: f?.revenue ?? null,
      profit: f?.profit ?? null,
      ageYears: f?.ageYears ?? null,
      monetization: f?.monetization ?? null,
      traffic: f?.traffic ?? null,
      verifiedSeller: verified.has(r.seller_id as string),
      listingUrl: `${SITE}/listing/${r.slug}`,
    };
    return l;
  });

  return listings;
}
