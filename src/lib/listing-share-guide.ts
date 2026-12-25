import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { CATEGORY_MAP } from "@/lib/categories";
import { listingShareGuideSubject, renderListingShareGuideEmail, shortDescription } from "@/lib/listing-share-guide-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 25, 2026: about 24 hours after a listing is approved, email the seller
// a guide to sharing it in Facebook groups (and WhatsApp), with the rule
// that the deal itself stays on Durqo. Once per listing (listing_share_guides,
// migration 089). Run every 10 minutes with the order alerts.
// A seller gets at most one of these per 24 hours ("ekadhik list thakle akek
// din akekta jabe"): with several listings queued, one goes out each day.
const H = 60 * 60 * 1000;
const SEND_AFTER = 24 * H;
const STOP_AFTER = 30 * 24 * H;
const MAX_PER_RUN = 20;

// Called when an admin approves a listing.
export async function recordListingApproved(admin: AdminClient, listingId: string) {
  await admin.from("listing_share_guides").upsert({ listing_id: listingId }, { onConflict: "listing_id", ignoreDuplicates: true });
}

export async function sendListingShareGuides(admin: AdminClient) {
  const now = Date.now();
  const { data: due, error } = await admin
    .from("listing_share_guides")
    .select("listing_id, approved_at")
    .is("sent_at", null)
    .lte("approved_at", new Date(now - SEND_AFTER).toISOString())
    .gte("approved_at", new Date(now - STOP_AFTER).toISOString())
    .order("approved_at", { ascending: true })
    .limit(200);
  if (error || !due?.length) return { sent: 0, error: error?.message };

  const { data: dueListings } = await admin
    .from("listings")
    .select("id, title, slug, status, category_id, seller_id, monthly_income, monthly_expenses, overview")
    .in("id", due.map((d) => d.listing_id as string));
  const byId = new Map((dueListings ?? []).map((l) => [l.id as string, l]));
  const listings = due.map((d) => byId.get(d.listing_id as string)).filter((l): l is NonNullable<typeof l> => !!l);
  const sellerIds = [...new Set(listings.map((l) => l.seller_id as string).filter(Boolean))];

  // Sellers who already got a guide in the last 24 hours wait for the next day.
  const { data: sellerListings } = sellerIds.length
    ? await admin.from("listings").select("id, seller_id").in("seller_id", sellerIds)
    : { data: [] as { id: string; seller_id: string }[] };
  const sellerOf = new Map((sellerListings ?? []).map((r) => [r.id as string, r.seller_id as string]));
  const { data: recent } = sellerOf.size
    ? await admin
        .from("listing_share_guides")
        .select("listing_id")
        .in("listing_id", [...sellerOf.keys()])
        .gte("sent_at", new Date(now - 24 * H).toISOString())
    : { data: [] as { listing_id: string }[] };
  const servedToday = new Set((recent ?? []).map((r) => sellerOf.get(r.listing_id as string)).filter(Boolean) as string[]);

  const emails = sellerIds.length ? await getUserEmails(admin, sellerIds) : {};
  const { data: profiles } = sellerIds.length
    ? await admin.from("profiles").select("id, full_name").in("id", sellerIds)
    : { data: [] as { id: string; full_name: string | null }[] };
  const nameById = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? ""]));

  let sent = 0;
  for (const l of listings) {
    if (sent >= MAX_PER_RUN) break;
    if (servedToday.has(l.seller_id as string)) continue;
    // Claim first so a parallel run can't send twice.
    const { data: claimed } = await admin
      .from("listing_share_guides")
      .update({ sent_at: new Date().toISOString() })
      .eq("listing_id", l.id)
      .is("sent_at", null)
      .select("listing_id");
    if (!claimed?.length) continue;
    // Only listings that are still live get the guide; others are just marked done.
    const to = emails[l.seller_id as string];
    if (l.status !== "published" || !to || !l.slug) continue;
    servedToday.add(l.seller_id as string);

    const revenue = l.monthly_income != null ? Number(l.monthly_income) : null;
    const expenses = Array.isArray(l.monthly_expenses) ? (l.monthly_expenses as { amount?: unknown }[]) : [];
    const profit = revenue != null ? (expenses.length ? revenue - expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0) : revenue) : null;
    const msg = {
      sellerName: nameById.get(l.seller_id as string) || "there",
      title: (l.title as string) || "Your listing",
      category: CATEGORY_MAP[l.category_id as string]?.name ?? null,
      listingUrl: `https://www.durqo.com/listing/${l.slug}`,
      teaser: shortDescription((l.overview as string | null) ?? ""),
      revenue,
      profit,
    };
    const { sent: ok } = await sendEmail(to, listingShareGuideSubject(msg), renderListingShareGuideEmail(msg));
    if (!ok) {
      await admin.from("listing_share_guides").update({ sent_at: null }).eq("listing_id", l.id);
      continue;
    }
    sent++;
  }
  return { sent };
}
