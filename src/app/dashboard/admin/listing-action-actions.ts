"use server";

// Dec 13, 2026: admin "Action required" requests on listings (migrations
// 071 + 072). Every action re-checks admin itself.
// A live listing is moved to draft while its request is open and goes back
// to published when the request is resolved (Mark resolved, or Publish /
// Approve, see resolveOpenRequestOnPublish in setListingStatus).

import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth/admin";
import { logActivity, bullet } from "@/lib/admin-activity";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { renderSellerActionEmail, sellerActionSubject } from "@/lib/listing-action-email";
import { notifyListingLiveAgain, pauseListingForAction, revalidateListingSurfaces } from "@/lib/listing-action-lifecycle";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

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

async function emailSeller(
  admin: Admin,
  req: { listing_id: string; seller_id: string; items: string[]; message: string; created_at: string; previous_status: string | null },
  origin: string,
  reminder?: { count: number; note: string }
): Promise<boolean> {
  const [{ data: listing }, { data: seller }, emails] = await Promise.all([
    admin.from("listings").select("title, status").eq("id", req.listing_id).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", req.seller_id).maybeSingle(),
    getUserEmails(admin, [req.seller_id]),
  ]);
  const to = emails[req.seller_id];
  if (!to || !listing) return false;
  const data = {
    sellerName: (seller?.full_name as string | null) ?? "",
    listingTitle: (listing.title as string) || "your listing",
    listingStatus: listing.status as string,
    items: req.items,
    message: req.message,
    editUrl: `${origin}/dashboard/seller/listings/${req.listing_id}/edit`,
    dashboardUrl: `${origin}/dashboard/seller`,
    reminder: reminder ? { ...reminder, firstSentAt: req.created_at } : undefined,
    paused: req.previous_status === "published" && listing.status === "draft",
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

  const { data: listing } = await admin.from("listings").select("id, seller_id, status, title").eq("id", listingId).maybeSingle();
  if (!listing) throw new Error("Listing not found");
  if (!["draft", "pending_review", "published"].includes(listing.status as string)) {
    throw new Error("Action required can only be sent for Draft, In Review or Live listings.");
  }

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
      previous_status: listing.status,
    })
    .select("id, listing_id, seller_id, items, message, created_at, previous_status")
    .single();
  if (error || !row) throw new Error(error?.message ?? "Could not save the request");

  const origin = await resolveOrigin();

  // Live listing: unpublish (move to draft) until resolved. Admin is
  // emailed from pauseListingForAction.
  let paused = false;
  if (listing.status === "published") {
    paused = await pauseListingForAction(admin, listingId, { items: cleanList, message: cleanMessage }, origin);
  }

  let emailed = false;
  try {
    emailed = await emailSeller(admin, row as never, origin);
  } catch (err) {
    console.error("[admin] requestListingAction email failed:", err);
  }
  if (emailed) {
    await admin.from("listing_action_requests").update({ last_emailed_at: new Date().toISOString() }).eq("id", row.id);
  }

  await logActivity(admin, {
    kind: paused ? "action_required_paused" : "action_required_sent",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listingId,
    subjectLabel: (listing.title as string | null) ?? null,
    title: paused
      ? `Sent Action required for "${listing.title || "a listing"}" and moved it from Live to Draft`
      : `Sent Action required for "${listing.title || "a listing"}"`,
    details: [bullet(cleanList), cleanMessage ? `Details: ${cleanMessage}` : "", emailed ? "Seller emailed." : "The seller email could not be sent."]
      .filter(Boolean)
      .join("\n"),
    link: "/dashboard/admin/listings?status=action_required",
  });

  revalidateListingSurfaces();
  return { emailed, paused };
}

export async function followUpListingAction(requestId: string, note: string) {
  const followActor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: req } = await admin
    .from("listing_action_requests")
    .select("id, listing_id, seller_id, items, message, created_at, follow_ups, resolved_at, previous_status")
    .eq("id", requestId)
    .maybeSingle();
  if (!req || req.resolved_at) throw new Error("Request not found or already resolved");

  const cleanNote = (note ?? "").trim().slice(0, 3000);
  const followUps = Array.isArray(req.follow_ups) ? (req.follow_ups as { at: string; note: string }[]) : [];
  const now = new Date().toISOString();

  let emailed = false;
  try {
    emailed = await emailSeller(admin, req as never, await resolveOrigin(), { count: followUps.length + 1, note: cleanNote });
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

  const { data: fl } = await admin.from("listings").select("title").eq("id", req.listing_id).maybeSingle();
  await logActivity(admin, {
    kind: "action_required_follow_up",
    actorId: followActor.id,
    actorName: followActor.full_name,
    subjectType: "listing",
    subjectId: req.listing_id as string,
    subjectLabel: (fl?.title as string | null) ?? null,
    title: `Sent follow-up #${followUps.length + 1} for "${fl?.title || "a listing"}"`,
    details: cleanNote ? `Note: ${cleanNote}` : "Reminder of the open Action required items.",
    link: "/dashboard/admin/listings?status=action_required",
  });

  revalidateListingSurfaces();
  return { emailed };
}

// Mark resolved. If the request had unpublished a live listing (and it is
// still in draft), the listing goes live again and seller + admin are
// emailed.
export async function resolveListingAction(requestId: string) {
  const resolveActor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: req } = await admin
    .from("listing_action_requests")
    .select("id, listing_id, items, message, previous_status, resolved_at")
    .eq("id", requestId)
    .maybeSingle();
  if (!req || req.resolved_at) {
    revalidateListingSurfaces();
    return { republished: false };
  }

  let republished = false;
  if (req.previous_status === "published") {
    const { data: updated, error } = await admin
      .from("listings")
      .update({ status: "published" })
      .eq("id", req.listing_id)
      .eq("status", "draft")
      .select("id");
    if (error) throw new Error(error.message);
    republished = (updated ?? []).length > 0;
  }

  const { error } = await admin
    .from("listing_action_requests")
    .update({ resolved_at: new Date().toISOString(), resolved_reason: republished ? "resolved_republished" : "resolved_by_admin" })
    .eq("id", requestId)
    .is("resolved_at", null);
  if (error) throw new Error(error.message);

  {
    const { data: rl } = await admin.from("listings").select("title, slug").eq("id", req.listing_id).maybeSingle();
    await logActivity(admin, {
      kind: "action_required_resolved",
      actorId: resolveActor.id,
      actorName: resolveActor.full_name,
      subjectType: "listing",
      subjectId: req.listing_id as string,
      subjectLabel: (rl?.title as string | null) ?? null,
      title: republished
        ? `Marked Action required as resolved for "${rl?.title || "a listing"}" and published it again`
        : `Marked Action required as resolved for "${rl?.title || "a listing"}"`,
      details: bullet(((req.items as string[] | null) ?? [])),
      link: republished && rl?.slug ? `/listing/${rl.slug}` : "/dashboard/admin/listings",
    });
  }

  if (republished) {
    await notifyListingLiveAgain(
      admin,
      req.listing_id as string,
      { items: (req.items as string[]) ?? [], message: (req.message as string) ?? "" },
      await resolveOrigin()
    );
  }
  revalidateListingSurfaces();
  return { republished };
}
