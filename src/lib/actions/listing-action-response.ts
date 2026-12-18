"use server";

// Dec 13, 2026: the seller's "I've made the changes" on an admin
// "Action required" request (migration 071_listing_action_requests.sql).
// Ownership is checked with the seller's own session; the write uses the
// service-role client because sellers have read-only access to the table.

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { adminSellerRespondedSubject, renderAdminSellerRespondedEmail } from "@/lib/listing-action-email";
import { logActivity } from "@/lib/admin-activity";

export async function markListingActionDone(requestId: string, note: string) {
  const supabase = await createClient();
  if (!supabase) throw new Error("Backend unavailable");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please log in again.");

  // RLS only returns the seller's own requests.
  const { data: req } = await supabase
    .from("listing_action_requests")
    .select("id, listing_id, seller_id, items, resolved_at")
    .eq("id", requestId)
    .maybeSingle();
  if (!req || req.seller_id !== user.id) throw new Error("Request not found");
  if (req.resolved_at) return { ok: true };

  const admin = createAdminClient();
  if (!admin) throw new Error("Backend unavailable");

  const cleanNote = (note ?? "").trim().slice(0, 3000);
  const { error } = await admin
    .from("listing_action_requests")
    .update({ seller_responded_at: new Date().toISOString(), seller_response: cleanNote || null })
    .eq("id", requestId)
    .eq("seller_id", user.id)
    .is("resolved_at", null);
  if (error) throw new Error(error.message);

  try {
    const [{ data: listing }, { data: profile }] = await Promise.all([
      admin.from("listings").select("title, slug, status").eq("id", req.listing_id).maybeSingle(),
      admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    ]);
    const hdrs = await headers();
    const host = hdrs.get("host");
    const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
    const emails = await getUserEmails(admin, [user.id]);
    const data = {
      sellerName: (profile?.full_name as string | null) ?? "A seller",
      sellerId: user.id,
      listingTitle: (listing?.title as string | null) ?? "Listing",
      listingStatus: (listing?.status as string | null) ?? "",
      items: (req.items as string[] | null) ?? [],
      sellerNote: cleanNote,
      previewUrl: `${origin}/listing/${listing?.slug ?? ""}`,
      adminListingsUrl: `${origin}/dashboard/admin/listings?status=action_required`,
    };
    await sendEmail(ADMIN_EMAIL, adminSellerRespondedSubject(data), renderAdminSellerRespondedEmail(data), emails[user.id] ?? undefined);
    await logActivity(admin, {
      kind: "action_required_seller_done",
      actorId: user.id,
      actorName: data.sellerName,
      actorRole: "seller",
      subjectType: "listing",
      subjectId: req.listing_id as string,
      subjectLabel: data.listingTitle,
      title: `${data.sellerName} says the Action required changes for "${data.listingTitle}" are done`,
      details: cleanNote ? `Seller's note: ${cleanNote}` : "No note added.",
      link: "/dashboard/admin/listings?status=action_required",
    });
  } catch (err) {
    console.error("[seller] markListingActionDone admin email failed:", err);
  }

  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/admin/listings");
  return { ok: true };
}
