"use server";

// Dec 13, 2026: admin "Action required" requests on listings (migration
// 071_listing_action_requests.sql). Every action re-checks admin itself.

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { renderSellerActionEmail, sellerActionSubject } from "@/lib/listing-action-email";

async function resolveOrigin(): Promise<string> {
  const hdrs = await headers();
  const host = hdrs.get("host");
  return host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
}

function cleanItems(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i): i is string => typeof i === "string")
    .map((i) => i.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 20);
}

function revalidateAll() {
  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/seller/listings/[id]/edit", "page");
}

async function emailSeller(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  req: { listing_id: string; seller_id: string; items: string[]; message: string; created_at: string },
  reminder?: { count: number; note: string }
): Promise<boolean> {
  const [{ data: listing }, { data: seller }, emails] = await Promise.all([
    admin.from("listings").select("title, status").eq("id", req.listing_id).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", req.seller_id).maybeSingle(),
    getUserEmails(admin, [req.seller_id]),
  ]);
  const to = emails[req.seller_id];
  if (!to || !listing) return false;
  const origin = await resolveOrigin();
  const data = {
    sellerName: (seller?.full_name as string | null) ?? "",
    listingTitle: (listing.title as string) || "your listing",
    listingStatus: listing.status as string,
    items: req.items,
    message: req.message,
    editUrl: `${origin}/dashboard/seller/listings/${req.listing_id}/edit`,
    dashboardUrl: `${origin}/dashboard/seller`,
    reminder: reminder ? { ...reminder, firstSentAt: req.created_at } : undefined,
  };
  const { sent } = await sendEmail(to, sellerActionSubject(data), renderSellerActionEmail(data), ADMIN_EMAIL);
  return sent;
}

export async function requestListingAction(listingId: string, items: string[], message: string) {
  const actor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const cleanList = cleanItems(items);
  const cleanMessage = (message ?? "").trim().slice(0, 5000);
  if (cleanList.length === 0 && !cleanMessage) throw new Error("Add at least one item or some details.");

  const { data: listing } = await admin.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!listing) throw new Error("Listing not found");

  const { data: open } = await admin
    .from("listing_action_requests")
    .select("id")
    .eq("listing_id", listingId)
    .is("resolved_at", null)
    .maybeSingle();
  if (open) throw new Error("This listing already has an open request. Use Follow up instead.");

  const { data: row, error } = await admin
    .from("listing_action_requests")
    .insert({
      listing_id: listingId,
      seller_id: listing.seller_id,
      items: cleanList,
      message: cleanMessage,
      created_by: actor.id,
    })
    .select("id, listing_id, seller_id, items, message, created_at")
    .single();
  if (error || !row) throw new Error(error?.message ?? "Could not save the request");

  let emailed = false;
  try {
    emailed = await emailSeller(admin, row as never);
  } catch (err) {
    console.error("[admin] requestListingAction email failed:", err);
  }
  if (emailed) {
    await admin.from("listing_action_requests").update({ last_emailed_at: new Date().toISOString() }).eq("id", row.id);
  }

  revalidateAll();
  return { emailed };
}

export async function followUpListingAction(requestId: string, note: string) {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: req } = await admin
    .from("listing_action_requests")
    .select("id, listing_id, seller_id, items, message, created_at, follow_ups, resolved_at")
    .eq("id", requestId)
    .maybeSingle();
  if (!req || req.resolved_at) throw new Error("Request not found or already resolved");

  const cleanNote = (note ?? "").trim().slice(0, 3000);
  const followUps = Array.isArray(req.follow_ups) ? (req.follow_ups as { at: string; note: string }[]) : [];
  const now = new Date().toISOString();

  let emailed = false;
  try {
    emailed = await emailSeller(admin, req as never, { count: followUps.length + 1, note: cleanNote });
  } catch (err) {
    console.error("[admin] followUpListingAction email failed:", err);
  }
  if (!emailed) throw new Error("The reminder email could not be sent.");

  // A follow-up means more is still needed, so any earlier "done" from the
  // seller is cleared and shows again once they confirm.
  await admin
    .from("listing_action_requests")
    .update({
      follow_ups: [...followUps, { at: now, note: cleanNote }],
      last_emailed_at: now,
      seller_responded_at: null,
      seller_response: null,
    })
    .eq("id", requestId);

  revalidateAll();
  return { emailed };
}

export async function resolveListingAction(requestId: string) {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");
  const { error } = await admin
    .from("listing_action_requests")
    .update({ resolved_at: new Date().toISOString(), resolved_reason: "resolved_by_admin" })
    .eq("id", requestId)
    .is("resolved_at", null);
  if (error) throw new Error(error.message);
  revalidateAll();
}
