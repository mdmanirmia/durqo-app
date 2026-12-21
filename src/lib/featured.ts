import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { FEATURED_DAYS } from "@/lib/featured-config";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const DAY = 24 * 60 * 60 * 1000;

// Listings whose paid Featured week is running right now, earliest start
// first. Sold/unpublished listings are filtered out by the callers, which
// already only work with published listings.
export async function getActiveFeaturedListingIds(admin: AdminClient): Promise<string[]> {
  const now = new Date().toISOString();
  const { data } = await admin
    .from("listing_features")
    .select("listing_id, starts_at")
    .eq("status", "paid")
    .lte("starts_at", now)
    .gt("ends_at", now)
    .order("starts_at", { ascending: true });
  return [...new Set((data ?? []).map((r) => r.listing_id as string))];
}

// When a Featured week bought now starts: right away, or, if this listing
// is already featured, straight after its current week (an extension).
// There are no slot limits; the homepage pages through extra listings.
export async function nextFeaturedStart(admin: AdminClient, listingId?: string): Promise<Date> {
  const now = Date.now();
  if (listingId) {
    const { data: own } = await admin
      .from("listing_features")
      .select("ends_at")
      .eq("listing_id", listingId)
      .eq("status", "paid")
      .gt("ends_at", new Date(now).toISOString())
      .order("ends_at", { ascending: false })
      .limit(1);
    if (own?.[0]?.ends_at) return new Date(own[0].ends_at as string);
  }
  return new Date(now);
}

// Marks a purchase paid and schedules its week. Idempotent: a second call
// (IPN and browser return both arriving, or a webhook retry) does nothing.
export async function activateFeature(
  admin: AdminClient,
  featureId: string,
  extra: Record<string, unknown> = {}
): Promise<{ activated: boolean }> {
  const { data: f } = await admin
    .from("listing_features")
    .select("id, listing_id, seller_id, amount_usd, days, status, channel, bdt_amount")
    .eq("id", featureId)
    .maybeSingle();
  if (!f || f.status === "paid") return { activated: false };

  const start = await nextFeaturedStart(admin, f.listing_id as string);
  const end = new Date(start.getTime() + Number(f.days ?? FEATURED_DAYS) * DAY);
  const { data: updated } = await admin
    .from("listing_features")
    .update({ status: "paid", paid_at: new Date().toISOString(), starts_at: start.toISOString(), ends_at: end.toISOString(), ...extra })
    .eq("id", featureId)
    .neq("status", "paid")
    .select("id");
  if (!updated?.length) return { activated: false };

  revalidatePath("/");
  revalidatePath("/buy");

  try {
    const [{ data: listing }, emails] = await Promise.all([
      admin.from("listings").select("title, slug").eq("id", f.listing_id).maybeSingle(),
      getUserEmails(admin, [f.seller_id as string]),
    ]);
    const title = (listing?.title as string | undefined) ?? "your listing";
    const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Dhaka" });
    const startsNow = start.getTime() <= Date.now() + 60_000;
    const sellerEmail = emails[f.seller_id as string];
    if (sellerEmail) {
      await sendEmail(
        sellerEmail,
        startsNow ? `"${title}" is now Featured on Durqo` : `"${title}" will stay Featured until ${fmt(end)}`,
        `<p>Thanks for your payment.</p>
         <p>${
           startsNow
             ? `"${title}" is now shown in Featured listings on the Durqo homepage and at the top of the marketplace, until ${fmt(end)}.`
             : `Your extra ${f.days} days are added, so "${title}" stays Featured until ${fmt(end)}.`
         }</p>
         <p><a href="https://www.durqo.com/listing/${listing?.slug ?? ""}">View your listing</a></p>`
      );
    }
    await sendEmail(
      ADMIN_EMAIL,
      `Featured purchase - ${title} ($${Number(f.amount_usd)})`,
      `<p>"${title}" bought Featured for ${f.days} days via ${f.channel}${f.bdt_amount ? ` (৳${f.bdt_amount})` : ""}.</p>
       <p>Runs ${fmt(start)} to ${fmt(end)}.</p>`
    );
  } catch (err) {
    console.error("[featured] notification emails failed:", err);
  }
  return { activated: true };
}
