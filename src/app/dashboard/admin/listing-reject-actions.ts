"use server";

// Dec 15, 2026: rejecting a listing with reasons. Saves the reasons in
// listing_rejections (migration 074), archives the listing through
// setListingStatus() (so the admin change log, action-request cleanup and
// revalidation all still happen), and emails the seller a branded
// explanation.

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { renderSellerRejectedEmail, sellerRejectedSubject } from "@/lib/listing-reject-email";
import { setListingStatus } from "./actions";
import { logActivity, bullet } from "@/lib/admin-activity";

async function resolveOrigin(): Promise<string> {
  const hdrs = await headers();
  const host = hdrs.get("host");
  return host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
}

export async function rejectListing(
  listingId: string,
  reasons: string[],
  message: string
): Promise<{ emailed: boolean }> {
  const actor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const cleanReasons = (Array.isArray(reasons) ? reasons : [])
    .filter((r): r is string => typeof r === "string")
    .map((r) => r.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 20);
  const cleanMessage = (message ?? "").trim().slice(0, 5000);
  if (cleanReasons.length === 0 && !cleanMessage) throw new Error("Pick at least one reason or write the details.");

  const { data: listing } = await admin
    .from("listings")
    .select("id, title, status, seller_id")
    .eq("id", listingId)
    .maybeSingle();
  if (!listing) throw new Error("Listing not found");
  if (listing.status === "archived") throw new Error("This listing is already archived.");

  const { data: row, error } = await admin
    .from("listing_rejections")
    .insert({ listing_id: listingId, reasons: cleanReasons, message: cleanMessage, created_by: actor.id })
    .select("id")
    .single();
  if (error || !row) throw new Error(error?.message ?? "Could not save the rejection");

  await setListingStatus(listingId, "archived", { skipSellerRejectEmail: true });

  let emailed = false;
  try {
    const sellerId = listing.seller_id as string;
    const [{ data: seller }, emails] = await Promise.all([
      admin.from("profiles").select("full_name").eq("id", sellerId).maybeSingle(),
      getUserEmails(admin, [sellerId]),
    ]);
    const to = emails[sellerId];
    if (to) {
      const origin = await resolveOrigin();
      const data = {
        sellerName: (seller?.full_name as string | null) ?? "",
        listingTitle: (listing.title as string) || "your listing",
        reasons: cleanReasons,
        message: cleanMessage,
        newListingUrl: `${origin}/dashboard/seller/listings/new`,
        dashboardUrl: `${origin}/dashboard/seller`,
      };
      const res = await sendEmail(to, sellerRejectedSubject(data), renderSellerRejectedEmail(data), ADMIN_EMAIL);
      emailed = res.sent;
      if (emailed) {
        await admin.from("listing_rejections").update({ emailed_at: new Date().toISOString() }).eq("id", row.id);
      }
    }
  } catch (err) {
    console.error("[admin] rejectListing email failed:", err);
  }

  await logActivity(admin, {
    kind: "listing_rejected",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listingId,
    subjectLabel: (listing.title as string | null) ?? null,
    title: `Rejected "${listing.title || "a listing"}"`,
    details: [bullet(cleanReasons), cleanMessage ? `Details: ${cleanMessage}` : "", emailed ? "Seller emailed." : "The seller email could not be sent."]
      .filter(Boolean)
      .join("\n"),
    link: "/dashboard/admin/listings?status=archived",
  });

  revalidatePath("/dashboard/seller");
  return { emailed };
}
