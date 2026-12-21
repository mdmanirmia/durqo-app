import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { buyerReminderSubject, renderBuyerReminderEmail, type BuyerReminderKind } from "@/lib/buyer-checkout-reminder-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 21, 2026 (priority 1, unpaid checkouts): since Nov 5 only 1 of 29
// checkouts was paid. Buyers now get up to two reminders per listing:
//   - "1h":  about 1 hour after their latest unpaid checkout for it
//   - "24h": about 24 hours after it
// A checkout counts as unpaid while the order is awaiting_payment or was
// cancelled/expired. Skipped when:
//   - the buyer is the listing's own seller,
//   - the listing isn't published any more (sold, archived, demo),
//   - the buyer already has a paid order for that listing.
// Reminders key on buyer + listing, so several checkout attempts for the
// same listing still produce one email of each kind. Run every 10 minutes
// with the admin order alerts (/api/hooks/order-alerts).
const H = 60 * 60 * 1000;
const FIRST_AFTER = 1 * H;
const SECOND_AFTER = 24 * H;
const STOP_AFTER = 72 * H;
const UNPAID = ["awaiting_payment", "cancelled"];

export async function sendBuyerCheckoutReminders(admin: AdminClient) {
  const now = Date.now();
  const since = new Date(now - STOP_AFTER).toISOString();

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, listing_id, buyer_id, seller_id, amount, status, payment_channel, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false });
  if (error || !orders?.length) return { sent: 0, error: error?.message };

  // Latest checkout per buyer + listing, and whether any of them was paid.
  const latest = new Map<string, (typeof orders)[number]>();
  const paid = new Set<string>();
  for (const o of orders) {
    const key = `${o.buyer_id}:${o.listing_id}`;
    if (!UNPAID.includes(o.status as string)) paid.add(key);
    if (!latest.has(key)) latest.set(key, o);
  }

  type Due = { o: (typeof orders)[number]; kind: BuyerReminderKind };
  const candidates: Due[] = [];
  for (const [key, o] of latest) {
    if (paid.has(key) || !UNPAID.includes(o.status as string) || o.buyer_id === o.seller_id) continue;
    const age = now - new Date(o.created_at as string).getTime();
    if (age >= SECOND_AFTER) candidates.push({ o, kind: "24h" });
    else if (age >= FIRST_AFTER) candidates.push({ o, kind: "1h" });
  }
  if (!candidates.length) return { sent: 0 };

  const buyerIds = [...new Set(candidates.map((c) => c.o.buyer_id as string))];
  const listingIds = [...new Set(candidates.map((c) => c.o.listing_id as string))];
  const [{ data: done }, { data: paidEver }, { data: listings }, { data: profiles }, emails] = await Promise.all([
    admin.from("buyer_checkout_reminders").select("buyer_id, listing_id, kind").in("buyer_id", buyerIds),
    // A paid order older than the 3-day window also counts.
    admin
      .from("orders")
      .select("buyer_id, listing_id")
      .in("buyer_id", buyerIds)
      .in("listing_id", listingIds)
      .not("status", "in", `(${UNPAID.join(",")})`),
    admin.from("listings").select("id, title, slug, price, discounted_price, status").in("id", listingIds),
    admin.from("profiles").select("id, full_name, country").in("id", buyerIds),
    getUserEmails(admin, buyerIds),
  ]);
  const sentKeys = new Set((done ?? []).map((d) => `${d.buyer_id}:${d.listing_id}:${d.kind}`));
  const paidKeys = new Set((paidEver ?? []).map((p) => `${p.buyer_id}:${p.listing_id}`));
  const listingById = new Map((listings ?? []).map((l) => [l.id as string, l]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  let sent = 0;
  for (const { o, kind } of candidates) {
    const buyerId = o.buyer_id as string;
    const listingId = o.listing_id as string;
    if (paidKeys.has(`${buyerId}:${listingId}`)) continue;
    // The 24h reminder replaces a 1h one that never went out.
    if (sentKeys.has(`${buyerId}:${listingId}:${kind}`)) continue;
    if (kind === "1h" && sentKeys.has(`${buyerId}:${listingId}:24h`)) continue;

    const l = listingById.get(listingId);
    const to = emails[buyerId];
    if (!l || l.status !== "published" || !l.slug || !to) continue;

    // Claim first so a parallel run can't send the same reminder twice.
    const { error: claimError } = await admin
      .from("buyer_checkout_reminders")
      .insert({ buyer_id: buyerId, listing_id: listingId, kind, order_id: o.id });
    if (claimError) continue;

    const p = profileById.get(buyerId);
    const email = {
      kind,
      buyerName: ((p?.full_name as string | null) ?? "").trim() || "there",
      listingTitle: (l.title as string).trim(),
      listingUrl: `https://www.durqo.com/listing/${l.slug}`,
      priceUsd: Number(l.discounted_price ?? l.price),
      bangladeshTip: p?.country === "BD",
    };
    const { sent: ok } = await sendEmail(to, buyerReminderSubject(email), renderBuyerReminderEmail(email));
    if (!ok) {
      // Release the claim so the next run retries.
      await admin
        .from("buyer_checkout_reminders")
        .delete()
        .eq("buyer_id", buyerId)
        .eq("listing_id", listingId)
        .eq("kind", kind);
      continue;
    }
    sent++;
  }
  return { sent };
}
