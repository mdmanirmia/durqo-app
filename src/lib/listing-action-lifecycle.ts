// Dec 13, 2026 ("jodi kono live listing action required kora hoi auto draft
// e chole jabe and issue resolve hole auto publish hoye jabe. and ei golor
// email seller and admin pabe"): server-only helpers shared by the admin
// action-request actions and setListingStatus(). Called from server actions
// only (they already checked the caller is an admin).

import { revalidatePath } from "next/cache";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import {
  adminListingNoticeSubject,
  renderAdminListingNoticeEmail,
  renderSellerLiveAgainEmail,
  sellerLiveAgainSubject,
} from "@/lib/listing-action-email";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export function revalidateListingSurfaces() {
  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/seller/listings/[id]/edit", "page");
  revalidatePath("/listing/[slug]", "page");
  revalidatePath("/seller/[id]", "page");
  revalidatePath("/");
  revalidatePath("/buy");
}

async function context(admin: Admin, listingId: string) {
  const { data: listing } = await admin
    .from("listings")
    .select("id, title, slug, status, seller_id")
    .eq("id", listingId)
    .maybeSingle();
  if (!listing) return null;
  const sellerId = listing.seller_id as string;
  const [{ data: seller }, emails] = await Promise.all([
    admin.from("profiles").select("full_name").eq("id", sellerId).maybeSingle(),
    getUserEmails(admin, [sellerId]),
  ]);
  return {
    listing,
    sellerId,
    sellerName: (seller?.full_name as string | null) ?? "Seller",
    sellerEmail: emails[sellerId] ?? null,
  };
}

// A live listing is moved to draft while its "Action required" is open.
// Returns true when it was paused.
export async function pauseListingForAction(
  admin: Admin,
  listingId: string,
  req: { items: string[]; message: string },
  origin: string
): Promise<boolean> {
  const ctx = await context(admin, listingId);
  if (!ctx || ctx.listing.status !== "published") return false;

  const { error } = await admin.from("listings").update({ status: "draft" }).eq("id", listingId).eq("status", "published");
  if (error) throw new Error(error.message);
  revalidateListingSurfaces();

  try {
    const notice = {
      kind: "paused" as const,
      listingTitle: (ctx.listing.title as string) || "Listing",
      sellerName: ctx.sellerName,
      sellerId: ctx.sellerId,
      items: req.items,
      message: req.message,
      previewUrl: `${origin}/listing/${ctx.listing.slug}`,
      adminListingsUrl: `${origin}/dashboard/admin/listings?status=action_required`,
    };
    await sendEmail(ADMIN_EMAIL, adminListingNoticeSubject(notice), renderAdminListingNoticeEmail(notice));
  } catch (err) {
    console.error("[action-required] admin paused email failed:", err);
  }
  return true;
}

// Emails seller + admin that a paused listing is live again. The listing
// must already be published when this runs.
export async function notifyListingLiveAgain(
  admin: Admin,
  listingId: string,
  req: { items: string[]; message: string },
  origin: string
) {
  const ctx = await context(admin, listingId);
  if (!ctx) return;
  const title = (ctx.listing.title as string) || "your listing";
  try {
    if (ctx.sellerEmail) {
      await sendEmail(
        ctx.sellerEmail,
        sellerLiveAgainSubject(title),
        renderSellerLiveAgainEmail({
          sellerName: ctx.sellerName,
          listingTitle: title,
          listingUrl: `${origin}/listing/${ctx.listing.slug}`,
          dashboardUrl: `${origin}/dashboard/seller`,
        }),
        ADMIN_EMAIL
      );
    }
  } catch (err) {
    console.error("[action-required] seller live-again email failed:", err);
  }
  try {
    const notice = {
      kind: "live_again" as const,
      listingTitle: title,
      sellerName: ctx.sellerName,
      sellerId: ctx.sellerId,
      items: req.items,
      message: req.message,
      previewUrl: `${origin}/listing/${ctx.listing.slug}`,
      adminListingsUrl: `${origin}/dashboard/admin/listings`,
    };
    await sendEmail(ADMIN_EMAIL, adminListingNoticeSubject(notice), renderAdminListingNoticeEmail(notice));
  } catch (err) {
    console.error("[action-required] admin live-again email failed:", err);
  }
}

// Resolves a listing's open request after it was published (Approve /
// Publish / republish). If the request had paused a live listing, sends the
// "live again" emails. Returns whether a request was open.
export async function resolveOpenRequestOnPublish(admin: Admin, listingId: string, reason: string, origin: string): Promise<boolean> {
  const { data: open } = await admin
    .from("listing_action_requests")
    .select("id, items, message, previous_status")
    .eq("listing_id", listingId)
    .is("resolved_at", null)
    .maybeSingle();
  if (!open) return false;
  await admin
    .from("listing_action_requests")
    .update({ resolved_at: new Date().toISOString(), resolved_reason: reason })
    .eq("id", open.id)
    .is("resolved_at", null);
  if (open.previous_status === "published") {
    await notifyListingLiveAgain(admin, listingId, { items: (open.items as string[]) ?? [], message: (open.message as string) ?? "" }, origin);
  }
  return true;
}
