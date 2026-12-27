import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmailBatch, type BatchEmail } from "@/lib/email";
import { listAllAuthUsers } from "@/lib/notifications";
import { CATEGORY_MAP } from "@/lib/categories";
import { loadListingFacts } from "@/lib/listing-facts.server";
import { mayReceiveMarketing } from "@/lib/marketing-consent";
import { activeMemberIds } from "@/lib/membership.server";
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
  // Step 20: members may already have had some of these the moment they were approved.
  const { data: instant } = await admin.from("member_instant_alerts").select("user_id, listing_id").in("listing_id", listings.map((l) => l.id));
  const instantSent = new Set((instant ?? []).map((r) => `${r.user_id}:${r.listing_id}`));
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
    const mine = listings.filter((l) => l.sellerId !== u.id && !instantSent.has(`${u.id}:${l.id}`) && matchesPrefs(l, prefsBy.get(u.id)));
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
    const l: AlertListing & { id: string; sellerId: string; categoryId: string | null; earning: EarningStatus } = {
      id: r.id as string,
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

// Step 20 (Dec 26, 2026): members get a matching new listing by email the
// moment it is approved, instead of waiting for the daily email. Members
// exist only by admin grant while the paid plan is switched off.
export async function sendMemberInstantAlerts(admin: AdminClient, now = Date.now()) {
  const members = await activeMemberIds(admin, now);
  if (!members.size) return { sent: 0 };
  const since = new Date(now - 24 * 3_600_000).toISOString();
  const { data: queued } = await admin.from("listing_alert_queue").select("listing_id").gte("approved_at", since);
  if (!queued?.length) return { sent: 0 };
  const listings = await loadAlertListings(admin, queued.map((q) => q.listing_id as string));
  if (!listings.length) return { sent: 0 };

  const ids = [...members];
  const [users, { data: profiles }, { data: prefRows }, { data: sent }, { data: daily }] = await Promise.all([
    listAllAuthUsers(admin),
    admin.from("profiles").select("id, full_name, marketing_consent, listing_alerts_opt_out").in("id", ids),
    admin.from("buyer_alert_preferences").select("user_id, category_ids, min_price, max_price, earning_only").in("user_id", ids),
    admin.from("member_instant_alerts").select("user_id, listing_id").in("listing_id", listings.map((l) => l.id)),
    // Anyone already sent today's daily email has these listings in it.
    admin.from("listing_alert_deliveries").select("user_id").eq("digest_day", new Date(now).toISOString().slice(0, 10)).in("user_id", ids),
  ]);
  const allowed = new Map((profiles ?? []).filter((p) => mayReceiveMarketing(p)).map((p) => [p.id as string, (p.full_name as string | null) ?? ""]));
  const done = new Set((sent ?? []).map((r) => `${r.user_id}:${r.listing_id}`));
  const hadDaily = new Set((daily ?? []).map((d) => d.user_id as string));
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

  const batch: (BatchEmail & { userId: string; listingId: string })[] = [];
  for (const u of users) {
    if (!members.has(u.id) || !allowed.has(u.id) || !u.email || !u.email_confirmed_at || hadDaily.has(u.id)) continue;
    for (const l of listings) {
      if (l.sellerId === u.id || done.has(`${u.id}:${l.id}`) || !matchesPrefs(l, prefsBy.get(u.id))) continue;
      const unsub = unsubscribeUrl(u.id);
      const msg = { buyerName: allowed.get(u.id) || "there", ...l, unsubscribeUrl: unsub };
      batch.push({
        userId: u.id,
        listingId: l.id,
        to: u.email,
        subject: newListingAlertSubject(msg),
        html: renderNewListingAlertEmail(msg),
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
    }
  }
  if (!batch.length) return { sent: 0 };
  // Claim first so overlapping runs never send twice.
  const { data: claimed } = await admin
    .from("member_instant_alerts")
    .upsert(batch.map((b) => ({ user_id: b.userId, listing_id: b.listingId })), { onConflict: "user_id,listing_id", ignoreDuplicates: true })
    .select("user_id, listing_id");
  const ok = new Set((claimed ?? []).map((c) => `${c.user_id}:${c.listing_id}`));
  const go = batch.filter((b) => ok.has(`${b.userId}:${b.listingId}`));
  if (!go.length) return { sent: 0 };
  const res = await sendEmailBatch(go.map(({ to, subject, html, headers }) => ({ to, subject, html, headers })));
  for (const f of go.filter((b) => res.failed.includes(b.to))) {
    await admin.from("member_instant_alerts").delete().match({ user_id: f.userId, listing_id: f.listingId });
  }
  return { sent: res.sent.length, failed: res.failed.length };
}
