"use server";

import { cleanUrl } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { sendListingChangeEmail, statusLabel, snapshotListing, diffSnapshots } from "@/lib/listing-change-log";
import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { renderVerificationRejectedEmail, verificationRejectedSubject } from "@/lib/verification-reject-email";
import { getUserEmails } from "@/lib/notifications";
import { logActivity, bullet } from "@/lib/admin-activity";
import { transferRoomEmailCta, buyerTransferGuidanceHtml, sellerTransferGuidanceHtml } from "@/lib/asset-transfer-room";
import { sendListingApprovedEvent } from "@/lib/ga4-measurement-protocol";
import { CATEGORY_MAP } from "@/lib/categories";
import { listingLiveSubject, renderListingLiveEmail } from "@/lib/listing-status-emails";
import { recordListingApproved } from "@/lib/listing-share-guide";
import { queueListingAlert } from "@/lib/new-listing-alerts";
import { getCategoryMetricConfig } from "@/lib/valuation";
import { replaceAllValuationLeadsInSheet } from "@/lib/google-sheets";
import { resolveOpenRequestOnPublish } from "@/lib/listing-action-lifecycle";

// Shared by every best-effort notification block below — resolves the
// request's own host so links always point at whatever origin the admin is
// actually using (production, preview, or localhost), same pattern already
// used by listing-edit.ts and the payment webhooks.
async function resolveOrigin(): Promise<string> {
  const hdrs = await headers();
  const host = hdrs.get("host");
  return host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
}

const LISTING_STATUSES = ["draft", "pending_review", "published", "sold", "archived"] as const;
type ListingStatus = (typeof LISTING_STATUSES)[number];

const USER_ROLES = ["buyer", "seller", "admin"] as const;
type UserRole = (typeof USER_ROLES)[number];

const ORDER_STATUSES = ["requested", "awaiting_payment", "in_escrow", "in_durqo", "completed", "cancelled"] as const;
type OrderStatus = (typeof ORDER_STATUSES)[number];

const ORDER_PAYMENT_CHANNELS = ["stripe", "durqo_platform", "bangladesh_gateway", "escrow", "escrow_com"] as const;
type OrderPaymentChannel = (typeof ORDER_PAYMENT_CHANNELS)[number];

// Every action re-verifies the caller is an admin on its own — the page
// that renders the button that calls this isn't a security boundary, per
// Next.js's Server Actions guidance. Only a listing/user id and the single
// intended change are ever trusted from the client; everything else
// (permission, the row's other fields) is re-derived server-side.

// `opts.skipSellerRejectEmail`: rejectListing() (listing-reject-actions.ts)
// sends its own branded email with the reasons, so the plain one below is
// skipped for that path.
// 26 Dec 2026 (Master Blueprint, three Sold statuses / migration 096):
// admin marks a listing "Sold outside Durqo" (seller-reported sale) or "No
// longer available". "Sold on Durqo" is never set by hand: the database sets
// it only when a genuine completed order exists and refuses it otherwise.
export async function setListingSaleOutcome(listingId: string, outcome: "sold_outside" | "no_longer_available") {
  // Legacy sold listings (097) can be changed to one of these two; it cannot be undone.
  await requireAdmin();
  if (outcome !== "sold_outside" && outcome !== "no_longer_available") throw new Error("Invalid outcome");
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");
  const { data: row } = await admin.from("listings").select("status, sale_outcome, slug").eq("id", listingId).maybeSingle();
  if (!row) throw new Error("Listing not found");
  if (row.sale_outcome === "sold_on_durqo") throw new Error("This listing was sold on Durqo; its status comes from the order.");
  if (row.status !== "sold") await setListingStatus(listingId, "sold");
  const { error } = await admin.from("listings").update({ sale_outcome: outcome }).eq("id", listingId).eq("status", "sold");
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/buy");
  revalidatePath("/");
  if (row.slug) revalidatePath(`/listing/${row.slug}`);
}

export async function setListingStatus(
  listingId: string,
  status: ListingStatus,
  opts?: { skipSellerRejectEmail?: boolean }
) {
  const actor = await requireAdmin();
  if (!LISTING_STATUSES.includes(status)) throw new Error("Invalid status");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  // Fetched before the update purely to know what the seller's pending
  // listing just turned into (see the notification block below) — not used
  // to gate the update itself. category_id/price are only read for the
  // listing_approved GA4 event fired below, not for anything in the update
  // itself.
  const { data: beforeRow } = await admin
    .from("listings")
    .select("status, title, slug, seller_id, category_id, price, discounted_price, featured_requested")
    .eq("id", listingId)
    .maybeSingle();

  const { error } = await admin.from("listings").update({ status }).eq("id", listingId);
  if (error) throw new Error(error.message);

  // Oct 24, 2026: status changes (publish, unpublish, mark sold, archive,
  // restore) are reported to support@durqo.com like every other listing
  // data change, with the previous and new status.
  if (beforeRow && beforeRow.status !== status) {
    await sendListingChangeEmail({
      admin,
      listingId,
      actorId: actor.id,
      actorIsAdmin: true,
      origin: await resolveOrigin(),
      changes: [{ field: "Listing status", before: statusLabel(beforeRow.status as string), after: statusLabel(status) }],
    });
  }

  // Dec 13, 2026: approving/publishing a listing closes its open "Action
  // required" request; if that request had unpublished a live listing, the
  // seller and admin get "live again" emails. Rejecting/deleting
  // (archiving) just closes it. (listing_action_requests, migrations 071/072)
  if (beforeRow && beforeRow.status !== status) {
    if (status === "published") {
      await resolveOpenRequestOnPublish(admin, listingId, "published", await resolveOrigin());
      revalidatePath("/dashboard/seller");
    } else if (status === "archived") {
      await admin
        .from("listing_action_requests")
        .update({ resolved_at: new Date().toISOString(), resolved_reason: "archived" })
        .eq("listing_id", listingId)
        .is("resolved_at", null);
      revalidatePath("/dashboard/seller");
    }
  }

  // Dec 17, 2026: written history (admin_activity). rejectListing() logs
  // its own entry with the reasons, so it's skipped here.
  if (beforeRow && beforeRow.status !== status && !opts?.skipSellerRejectEmail) {
    const t = `"${(beforeRow.title as string) || "Untitled listing"}"`;
    const from = beforeRow.status as string;
    const entry =
      status === "published"
        ? from === "pending_review"
          ? { kind: "listing_published" as const, title: `Approved & published ${t}` }
          : { kind: "listing_published" as const, title: `Published ${t}` }
        : status === "draft"
          ? { kind: "listing_unpublished" as const, title: `Unpublished ${t} (moved to Draft)` }
          : status === "archived"
            ? { kind: "listing_archived" as const, title: from === "pending_review" ? `Rejected ${t} (no reason given)` : `Archived ${t}` }
            : { kind: "listing_status_changed" as const, title: `Changed ${t} to ${statusLabel(status)}` };
    await logActivity(admin, {
      ...entry,
      actorId: actor.id,
      actorName: actor.full_name,
      subjectType: "listing",
      subjectId: listingId,
      subjectLabel: (beforeRow.title as string) ?? null,
      details: `Status: ${statusLabel(from)} → ${statusLabel(status)}`,
      link: status === "published" ? `/listing/${beforeRow.slug}` : "/dashboard/admin/listings",
    });
  }

  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/dashboard/admin");
  // Publish/unpublish/mark-sold/archive all change what the public listing
  // page and the homepage/marketplace should show for this listing — unlike
  // updateListing() and setListingGaVerified() above, this action was only
  // ever revalidating the admin views, so a status flip (e.g. Unpublish)
  // kept showing the old state on /listing/[slug] until something else
  // happened to revalidate it. Revalidated by dynamic route pattern (Sep
  // 16, 2026 slug-URL change) rather than a literal path, since this
  // function only has the listing's id in scope, not its slug.
  revalidatePath("/listing/[slug]", "page");
  revalidatePath("/");
  revalidatePath("/buy");

  // 2026-09-12 audit fix: this is the primary admin moderation workflow
  // (Approve/Reject on AdminListingsTable, driven by this same function)
  // and, unlike every other admin decision in this file (verification,
  // withdrawals, listing edits, transfer disputes), it never told the
  // seller anything — they had no way to know their pending listing was
  // approved or rejected short of checking the dashboard by hand. Scoped
  // tightly to the actual pending_review resolution (its two outcomes are
  // "published" for Approve and "archived" for Reject) rather than every
  // possible status change this function can make (Unpublish/Mark Sold/
  // Restore/Delete are admin housekeeping, not a decision the seller is
  // sitting there waiting to hear about).
  // Sep 27, 2026: the "Listing Approved" step of the Bangladesh seller-
  // acquisition funnel (see claude/bangladesh-seller-acquisition-page-and-
  // ad-copy-addendum.md) — same pending_review -> published transition as
  // the seller-notification email below, so it's scoped identically. Fired
  // unconditionally (not just for sellers reached via that campaign) since
  // "Approved Quality Listing" is a real, general fact about the listing,
  // and there's no first-touch/campaign-source data on the listing row to
  // filter by. Fire-and-forget like every other best-effort side effect in
  // this function — see sendListingApprovedEvent()'s own guarded-optional,
  // never-throws posture in src/lib/ga4-measurement-protocol.ts.
  if (beforeRow?.status === "pending_review" && status === "published") {
    // Dec 25, 2026: queue the "Share your listing" guide email for ~24h later.
    await recordListingApproved(admin, listingId).catch((err) => console.error("[admin] share guide queue failed:", err));
    // Dec 25, 2026: include it in today's new-listing email to buyers.
    await queueListingAlert(admin, listingId).catch((err) => console.error("[admin] listing alert queue failed:", err));
    void sendListingApprovedEvent({
      listingId,
      category: (beforeRow.category_id as string | null) ?? null,
      price: (beforeRow.price as number | null) ?? null,
    });
  }

  if (
    beforeRow?.status === "pending_review" &&
    (status === "published" || (status === "archived" && !opts?.skipSellerRejectEmail)) &&
    beforeRow.seller_id
  ) {
    try {
      const emails = await getUserEmails(admin, [beforeRow.seller_id as string]);
      const sellerEmail = emails[beforeRow.seller_id as string];
      if (sellerEmail) {
        const title = (beforeRow.title as string) || "your listing";
        const origin = await resolveOrigin();
        if (status === "published") {
          // Dec 21, 2026: branded email with the Featured offer
          // (src/lib/listing-status-emails.ts).
          const { data: sellerProfile } = await admin.from("profiles").select("full_name").eq("id", beforeRow.seller_id).maybeSingle();
          const priceVal = (beforeRow.discounted_price ?? beforeRow.price) as number | null;
          const live = {
            sellerName: (sellerProfile?.full_name as string | null) || "there",
            title,
            price: priceVal != null ? Number(priceVal) : null,
            listingUrl: `${origin}/listing/${beforeRow.slug}`,
            featureUrl: `${origin}/dashboard/seller/listings/${listingId}/feature`,
            featuredRequested: Boolean(beforeRow.featured_requested),
          };
          await sendEmail(sellerEmail, listingLiveSubject(live), renderListingLiveEmail(live));
        } else {
          await sendEmail(
            sellerEmail,
            `Your listing "${title}" wasn't approved`,
            `<p>Your listing "${title}" wasn't approved for the marketplace this time.</p>
             <p>Please review it in your seller dashboard, make any needed changes, and submit a new listing when it's ready.</p>`
          );
        }
      }
    } catch (err) {
      console.error("[admin] setListingStatus seller notification failed:", err);
    }
  }
}

export async function setUserRole(userId: string, role: UserRole) {
  const admin = await requireAdmin();
  if (!USER_ROLES.includes(role)) throw new Error("Invalid role");
  if (userId === admin.id && role !== "admin") {
    throw new Error("You can't demote your own account.");
  }

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const { error } = await supabaseAdmin.from("profiles").update({ role }).eq("id", userId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin");
}

// "Delete" a user, product-decision-wise, means deactivate rather than
// remove: profiles.is_active (migration 008) gates login in src/proxy.ts
// and the client-side login check — a blocked account's listings, orders
// and history all stay exactly as they were, and this can be reversed at
// any time. Never actually deletes the auth.users row.
export async function setUserActive(userId: string, active: boolean) {
  const admin = await requireAdmin();
  if (userId === admin.id && !active) {
    throw new Error("You can't deactivate your own account.");
  }

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const { error } = await supabaseAdmin.from("profiles").update({ is_active: active }).eq("id", userId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin");
}

// Sep 21 2026 ("fake/bot user der bulk vabe select kore delete korar option
// thakbe" — bulk-select and delete fake/bot accounts): unlike
// setUserActive() above (which deactivates a real account without touching
// its history), this actually deletes the auth.users row — appropriate
// here specifically because these are accounts that never confirmed their
// email, so (per the "Confirm email" login requirement — see
// email-verification-flow-addendum) they have never been able to log in,
// create a listing, send a message, or do anything else that could
// reference their id elsewhere in the database. `profiles.id` cascades on
// delete (schema.sql), so removing the auth.users row cleans up the
// profiles row in the same operation — nothing else to clean up by hand.
//
// Re-checks each id's actual confirmation status server-side rather than
// trusting the client's selection, the same "never trust more than an id
// from the client" posture as every other action in this file — closes the
// gap where a stale page (open in another tab, or from before someone else
// just confirmed) could otherwise delete an account that's since become
// real. Never deletes the caller's own account. Partial failures don't
// abort the batch — every id is attempted, and the counts describe what
// actually happened.
export async function deleteUnverifiedUsers(userIds: string[]): Promise<{ deleted: number; skipped: number }> {
  const admin = await requireAdmin();
  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  let deleted = 0;
  let skipped = 0;
  for (const id of userIds) {
    if (id === admin.id) {
      skipped++;
      continue;
    }
    const { data: lookup } = await supabaseAdmin.auth.admin.getUserById(id);
    const target = lookup?.user;
    if (!target || target.email_confirmed_at) {
      skipped++;
      continue;
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (error) {
      skipped++;
      continue;
    }
    deleted++;
  }

  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin");
  revalidatePath("/");
  return { deleted, skipped };
}

// Sep 25 2026 ("email verified user o bulk delete korar system koro" — build
// the same bulk-select-and-delete for email-VERIFIED accounts too): a newer
// bot wave confirms its own email within seconds (see
// bot-signup-cleanup-and-cloudflare-turnstile-addendum.md), so it lands in
// the main "Users" tab looking identical to a real signup except for its
// random-string name — deleteUnverifiedUsers() above can never touch these,
// since it deliberately only ever deletes an account that has NOT confirmed
// its email.
//
// This is a materially more dangerous action than the unverified-tab one
// above, because a verified account can be a genuine seller or buyer with
// real activity — so every id gets two guards an unverified account never
// needed:
//   1. Never an admin account, and never the caller's own account (checked
//      up front, before touching the DB, same as the role/self guards
//      elsewhere in this file).
//   2. Never a seller with any live listings. profiles.id cascades to
//      listings.seller_id (schema.sql) — unlike orders/messages/comments/
//      withdrawal_requests/asset_transfer_rooms/order_verifications/
//      order_reviews, which all reference profiles with NO cascade and so
//      already fail the deleteUser() call below on their own — a seller's
//      listings would otherwise be silently wiped out along with the
//      account instead of blocking it. Checked explicitly here since it's
//      the one case Postgres's own foreign keys won't catch for us.
// Any other real activity (an order as buyer or seller, a sent or received
// message, a comment, a withdrawal request, an asset transfer room, a
// pending buyer verification, a submitted review) makes deleteUser() itself
// fail with a foreign-key violation, caught below and counted as skipped —
// so an account with real history is protected even though this function
// never explicitly queries those tables.
export async function deleteVerifiedUsers(userIds: string[]): Promise<{ deleted: number; skipped: number }> {
  const me = await requireAdmin();
  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  let deleted = 0;
  let skipped = 0;
  for (const id of userIds) {
    if (id === me.id) {
      skipped++;
      continue;
    }
    const { data: profile } = await supabaseAdmin.from("profiles").select("role").eq("id", id).maybeSingle();
    if (!profile || profile.role === "admin") {
      skipped++;
      continue;
    }
    const { count: listingCount } = await supabaseAdmin.from("listings").select("id", { count: "exact", head: true }).eq("seller_id", id);
    if ((listingCount ?? 0) > 0) {
      skipped++;
      continue;
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (error) {
      // Almost always a foreign-key violation from real order/message/
      // comment/withdrawal/transfer-room/verification/review history — see
      // the function comment above. Treated as an ordinary skip, not a
      // thrown error, so one protected account doesn't abort the rest of
      // the batch.
      skipped++;
      continue;
    }
    deleted++;
  }

  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin");
  revalidatePath("/");
  return { deleted, skipped };
}

// "Add user" from the admin dashboard invites by email — Supabase sends its
// own auth invite/magic-link email (a separate mechanism from the Resend
// integration used elsewhere in this app), so no password ever passes
// through this code. handle_new_user() (schema.sql) auto-creates the
// profiles row from auth.users on insert, seeded with full_name from the
// user metadata below; the update afterward covers the role (and re-sets
// full_name defensively in case the trigger runs with different data).
export async function inviteUser(email: string, fullName: string, role: UserRole) {
  await requireAdmin();
  if (!USER_ROLES.includes(role)) throw new Error("Invalid role");

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName || undefined },
  });
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error("Invite sent, but no user record was returned.");

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({ role, ...(fullName ? { full_name: fullName } : {}) })
    .eq("id", data.user.id);
  if (profileError) throw new Error(profileError.message);

  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin");
}

export async function setOrderStatus(orderId: string, status: OrderStatus) {
  await requireAdmin();
  if (!ORDER_STATUSES.includes(status)) throw new Error("Invalid status");

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  // 26 Dec 2026 (P0-8): an admin cancel records its reason.
  const { error } = await supabaseAdmin
    .from("orders")
    .update(status === "cancelled" ? { status, cancel_reason: "admin_cancelled" } : { status })
    .eq("id", orderId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/orders");
  revalidatePath("/dashboard/admin");
}

// Which rail an order was actually paid through — a manual admin-set label
// (migration 009), same "label only" spirit as setOrderStatus() above:
// nothing here talks to Stripe or any gateway, it just records how the
// money actually moved so admin can tell Stripe orders apart from ones
// settled directly on the Durqo platform or via a Bangladesh gateway.
export async function setOrderPaymentChannel(orderId: string, channel: OrderPaymentChannel) {
  await requireAdmin();
  if (!ORDER_PAYMENT_CHANNELS.includes(channel)) throw new Error("Invalid payment channel");

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const { error } = await supabaseAdmin.from("orders").update({ payment_channel: channel }).eq("id", orderId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/orders");
  revalidatePath("/dashboard/admin");
}

// Manual "start the Asset Transfer Room now" button — for the one case the
// three payment webhooks deliberately do NOT auto-create a room: a
// SSLCommerz order with a remainder still owed (remainder_usd > 0, i.e. the
// buyer only paid the online-deposit-capped portion). Per the site owner's
// instruction (2026-09-12), those get held back until the site owner has
// manually collected and verified the rest of the money directly with the
// buyer — only then should the Transfer Room open. This action is that
// trigger: it just calls the same idempotent RPC the webhooks call, so
// clicking it twice (or clicking it for an order that already has a room)
// is harmless. Not restricted to remainder orders specifically — any paid
// order without a room yet (in_escrow or in_durqo) can be started this way,
// which also gives admin a manual recovery path if a webhook's automatic
// call ever failed silently.
export async function startAssetTransfer(orderId: string) {
  await requireAdmin();

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const { error } = await supabaseAdmin.rpc("create_transfer_room_on_payment", { p_order_id: orderId });
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/orders");
  revalidatePath("/dashboard/admin");
  revalidatePath(`/dashboard/transfer/${orderId}`);
  revalidatePath("/dashboard/buyer/orders");
  revalidatePath("/dashboard/seller/orders");

  // Best-effort: let both parties know the Transfer Room is open now that
  // admin has manually started it (the one case the payment webhooks
  // deliberately hold back — see the module comment above).
  try {
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("listing_id, buyer_id, seller_id")
      .eq("id", orderId)
      .maybeSingle();
    if (order) {
      const { data: listing } = await supabaseAdmin.from("listings").select("title").eq("id", order.listing_id).maybeSingle();
      const title = listing?.title ?? "your order";
      const emails = await getUserEmails(supabaseAdmin, [order.buyer_id as string, order.seller_id as string]);
      const origin = await resolveOrigin();
      const cta = transferRoomEmailCta(origin, orderId);
      const buyerEmail = emails[order.buyer_id as string];
      const sellerEmail = emails[order.seller_id as string];

      if (buyerEmail) {
        await sendEmail(
          buyerEmail,
          `Your Transfer Room is open - "${title}"`,
          `<p>Your Transfer Room for "${title}" is now open.</p>${buyerTransferGuidanceHtml()}${cta}`
        );
      }
      if (sellerEmail) {
        await sendEmail(
          sellerEmail,
          `Your Transfer Room is open - "${title}"`,
          `<p>Your Transfer Room for "${title}" is now open.</p>${sellerTransferGuidanceHtml()}${cta}`
        );
      }
    }
  } catch (err) {
    console.error("[admin] startAssetTransfer notification emails failed:", err);
  }
}

// Core-field edit for a listing — title, category, price and the other
// fields most likely to need an admin correction, plus the category's
// quick-stat columns (already pre-mapped to real column names by the
// caller via QUICK_STAT_COLUMNS, same helper the seller "new listing" form
// uses). Deep proof-data (the 12-month income calendar, GA/GSC/SEMrush/
// Ahrefs numbers, social stats, image galleries) isn't editable from this
// form — those stay seller-submitted and admin-reviewed via
// approve/reject, not silently rewritten by an admin.
export async function updateListing(
  listingId: string,
  fields: {
    title: string;
    categoryId: string;
    businessUrl: string | null;
    location: string | null;
    price: number;
    discountedPrice: number | null;
    overview: string;
    saleIncludesAssets: string;
    saleIncludesSupport: string;
    quickStatColumns: Record<string, unknown>;
  }
) {
  const actor = await requireAdmin();
  if (!fields.title.trim()) throw new Error("Title is required.");
  if (!Number.isFinite(fields.price) || fields.price < 0) throw new Error("Invalid price.");

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const beforeSnapshot = await snapshotListing(supabaseAdmin, listingId).catch(() => null);

  const { error } = await supabaseAdmin
    .from("listings")
    .update({
      title: fields.title,
      category_id: fields.categoryId,
      business_url: fields.businessUrl ? cleanUrl(fields.businessUrl) : fields.businessUrl,
      location: fields.location,
      price: fields.price,
      discounted_price: fields.discountedPrice,
      overview: fields.overview,
      sale_includes_assets: fields.saleIncludesAssets,
      sale_includes_support: fields.saleIncludesSupport,
      ...fields.quickStatColumns,
    })
    .eq("id", listingId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/listing/[slug]", "page");
  revalidatePath("/dashboard/admin");

  if (beforeSnapshot) {
    const afterSnapshot = await snapshotListing(supabaseAdmin, listingId).catch(() => null);
    if (afterSnapshot) {
      await sendListingChangeEmail({
        admin: supabaseAdmin,
        listingId,
        actorId: actor.id,
        actorIsAdmin: true,
        origin: await resolveOrigin(),
        changes: diffSnapshots(beforeSnapshot, afterSnapshot),
      });
    }
  }

  // Best-effort: let the seller know an admin changed their listing.
  try {
    const { data: listingRow } = await supabaseAdmin.from("listings").select("seller_id, slug").eq("id", listingId).maybeSingle();
    if (listingRow?.seller_id) {
      const emails = await getUserEmails(supabaseAdmin, [listingRow.seller_id as string]);
      const sellerEmail = emails[listingRow.seller_id as string];
      if (sellerEmail) {
        const origin = await resolveOrigin();
        await sendEmail(
          sellerEmail,
          `Your listing "${fields.title}" was updated by Durqo`,
          `<p>An admin made changes to your listing "${fields.title}". Please review it to make sure everything looks right.</p>
           <p><a href="${origin}/listing/${listingRow.slug}">View your listing</a></p>`
        );
      }
    }
  } catch (err) {
    console.error("[admin] updateListing seller notification failed:", err);
  }
}

// Listing-level Google Analytics verification (Motion Invest / Flippa style
// — an admin manually logs into the seller's GA4 property using the
// support@durqo.com Viewer access the seller confirmed granting on the
// listing form, cross-checks it against the numbers the seller typed in,
// then flips this flag. This is the ONLY place ga_verified is ever allowed
// to become true — the seller's own listing-creation flow can only set
// ga_access_confirmed (their self-declared "I granted access" checkbox),
// never ga_verified itself.
export async function setListingGaVerified(listingId: string, verified: boolean) {
  const actor = await requireAdmin();

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: beforeRow } = await admin.from("listings").select("ga_verified").eq("id", listingId).maybeSingle();

  const { error } = await admin.from("listings").update({ ga_verified: verified }).eq("id", listingId);
  if (error) throw new Error(error.message);

  if (beforeRow && Boolean(beforeRow.ga_verified) !== verified) {
    await sendListingChangeEmail({
      admin,
      listingId,
      actorId: actor.id,
      actorIsAdmin: true,
      origin: await resolveOrigin(),
      changes: [{ field: "Google Analytics verified (admin)", before: beforeRow.ga_verified ? "Yes" : "No", after: verified ? "Yes" : "No" }],
    });
  }

  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/listing/[slug]", "page");
  revalidatePath("/dashboard/admin");
}

const VERIFICATION_DECISIONS = ["verified", "rejected"] as const;
type VerificationDecision = (typeof VERIFICATION_DECISIONS)[number];

// The ONLY place profiles.verification_status is ever allowed to become
// "verified" or "rejected" — the seller's own submitVerification() action
// (dashboard/seller/verification/actions.ts) can only ever write "pending".
// Sets is_verified alongside it so the badge that already renders
// everywhere off that column (ListingCard, listing detail, /buy's
// "verified only" filter) picks it up immediately.
// 2026-09-13 dashboard audit follow-up: `reason` is new — a rejection used
// to give the seller nothing but a generic form-letter email with no way to
// know what to fix before resubmitting. Only meaningful (and only ever
// stored) for a "rejected" decision; a "verified" decision clears any old
// reason from a previous rejection so it doesn't linger and reappear if the
// seller is ever rejected again later without one.
// Dec 17, 2026: a rejection also takes `opts.reasons` (ticked reasons) and
// `opts.resubmitAllowed` (false = final, the seller can't submit again;
// enforced by profiles_guard_self_update, migration 075), and the email is
// the branded one from verification-reject-email.ts.
export async function setVerificationStatus(
  userId: string,
  decision: VerificationDecision,
  reason?: string,
  opts?: { reasons?: string[]; resubmitAllowed?: boolean; resubmitScope?: "documents" | "name" }
) {
  const reviewer = await requireAdmin();
  if (!VERIFICATION_DECISIONS.includes(decision)) throw new Error("Invalid decision");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: profile } = await admin.from("profiles").select("full_name").eq("id", userId).single();

  const trimmedReason = reason?.trim().slice(0, 5000) || null;
  const cleanReasons = (opts?.reasons ?? [])
    .filter((r): r is string => typeof r === "string")
    .map((r) => r.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 20);
  const resubmitAllowed = opts?.resubmitAllowed !== false;
  // Dec 17, 2026 (migration 076): "name" = the seller only corrects their
  // legal name and keeps the documents already uploaded.
  const resubmitScope: "documents" | "name" = resubmitAllowed && opts?.resubmitScope === "name" ? "name" : "documents";
  const now = new Date().toISOString();
  // Nov 27, 2026 ("verified holei payout korte parbe"): approving a seller's
  // documents now also grants payout access, and rejecting removes it, so a
  // verified seller can withdraw without a second click. The separate
  // "Payout access" button stays on the review screen to revoke it later.
  const { error } = await admin
    .from("profiles")
    .update({
      verification_status: decision,
      is_verified: decision === "verified",
      verification_reviewed_at: now,
      verification_rejection_reason: decision === "rejected" ? trimmedReason : null,
      verification_rejection_reasons: decision === "rejected" ? cleanReasons : [],
      verification_resubmit_allowed: decision === "rejected" ? resubmitAllowed : true,
      verification_resubmit_scope: decision === "rejected" ? resubmitScope : "documents",
      payout_verified: decision === "verified",
      payout_verified_at: decision === "verified" ? now : null,
    })
    .eq("id", userId);
  if (error) throw new Error(error.message);

  await logActivity(admin, {
    kind: decision === "verified" ? "verification_approved" : "verification_rejected",
    actorId: reviewer.id,
    actorName: reviewer.full_name,
    subjectType: "user",
    subjectId: userId,
    subjectLabel: profile?.full_name ?? null,
    title:
      decision === "verified"
        ? `Approved identity verification for ${profile?.full_name || "a seller"} (payout access granted)`
        : `Rejected identity verification for ${profile?.full_name || "a seller"}`,
    details:
      decision === "verified"
        ? ""
        : [
            bullet(cleanReasons),
            trimmedReason ? `Details: ${trimmedReason}` : "",
            !resubmitAllowed
              ? "Final: the seller can't resubmit."
              : resubmitScope === "name"
                ? "The seller can resubmit: only a corrected legal name is needed (same documents)."
                : "The seller can resubmit with new documents.",
          ]
            .filter(Boolean)
            .join("\n"),
    link: "/dashboard/admin/verification",
  });

  revalidatePath("/dashboard/admin/verification");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/seller/verification");
  revalidatePath("/dashboard/seller/earnings");

  // Best-effort: let the seller know the outcome. Looks up this one user
  // directly by id (getUserById) rather than scanning a listUsers() page —
  // 2026-09-12 fix: the previous plain listUsers() call only returns its
  // default first ~50 users, so this silently found no email (and sent no
  // notification at all) for any seller outside that page.
  const { data: userLookup } = await admin.auth.admin.getUserById(userId);
  const sellerEmail = userLookup?.user?.email;
  const sellerName = profile?.full_name || "there";
  if (sellerEmail) {
    if (decision === "verified") {
      await sendEmail(
        sellerEmail,
        "You're verified on Durqo",
        `<p>Hi ${sellerName},</p><p>Your identity has been verified. The verified badge is now live on your listings, and you can request withdrawals from your Earnings dashboard whenever you have a balance available.</p><p>- Durqo</p>`
      );
    } else {
      const hdrs = await headers();
      const host = hdrs.get("host");
      const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
      const data = {
        name: profile?.full_name || "",
        reasons: cleanReasons,
        message: trimmedReason ?? "",
        resubmitAllowed,
        resubmitScope,
        verificationUrl: `${origin}/dashboard/seller/verification`,
      };
      await sendEmail(sellerEmail, verificationRejectedSubject(data), renderVerificationRejectedEmail(data), ADMIN_EMAIL);
    }
  }
}

// 2026-09-13 payout-policy v2 (045_payout_policy_v2.sql): expanded from the
// original 3-decision model (approved/rejected/paid, with "pending" as the
// only starting state) to the owner's 9-status model. The legal transitions
// below are deliberately narrower than "any status to any status" — see the
// comment above each check.
// Payout verification (profiles.payout_verified, 045_payout_policy_v2.sql)
// is deliberately a SEPARATE flag from is_verified/verification_status
// above — the public "Verified" badge stays optional (unchanged by this
// function), while this is what create_withdrawal_request() actually gates
// a seller's first withdrawal on. Both currently review the same uploaded
// identity documents, so this lives right next to setVerificationStatus()
// in the same admin review screen rather than a separate flow — an admin
// can grant or revoke payout access independently of the badge decision
// (e.g. approve the badge but hold off on payout access, or the reverse
// for an already-trusted seller who never wanted the public badge).
export async function setPayoutVerified(userId: string, verified: boolean) {
  const payoutActor = await requireAdmin();

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { error } = await admin
    .from("profiles")
    .update({ payout_verified: verified, payout_verified_at: verified ? new Date().toISOString() : null })
    .eq("id", userId);
  if (error) throw new Error(error.message);

  {
    const { data: who } = await admin.from("profiles").select("full_name").eq("id", userId).single();
    await logActivity(admin, {
      kind: verified ? "payout_access_granted" : "payout_access_removed",
      actorId: payoutActor.id,
      actorName: payoutActor.full_name,
      subjectType: "user",
      subjectId: userId,
      subjectLabel: (who?.full_name as string | null) ?? null,
      title: `${verified ? "Granted" : "Removed"} payout access for ${(who?.full_name as string | null) || "a seller"}`,
      link: "/dashboard/admin/verification",
    });
  }

  revalidatePath("/dashboard/admin/verification");
  revalidatePath("/dashboard/seller/earnings");

  if (verified) {
    const { data: profile } = await admin.from("profiles").select("full_name").eq("id", userId).single();
    const { data: userLookup } = await admin.auth.admin.getUserById(userId);
    const sellerEmail = userLookup?.user?.email;
    const sellerName = profile?.full_name || "there";
    if (sellerEmail) {
      await sendEmail(
        sellerEmail,
        "You're verified for payouts on Durqo",
        `<p>Hi ${sellerName},</p><p>Your payout verification is complete - you can now request a withdrawal from your Earnings dashboard whenever you have a balance available.</p><p>- Durqo</p>`
      );
    }
  }
}

const WITHDRAWAL_DECISIONS = [
  "under_review", "action_required", "approved", "processing", "paid", "on_hold", "rejected",
] as const;
type WithdrawalDecision = (typeof WITHDRAWAL_DECISIONS)[number];

const LEGAL_TRANSITIONS: Record<WithdrawalDecision, readonly string[]> = {
  // Admin starts working a fresh request, or one that came back from hold.
  under_review: ["requested", "on_hold"],
  // Admin needs something from the seller before continuing.
  action_required: ["requested", "under_review", "on_hold"],
  approved: ["requested", "under_review", "action_required", "on_hold"],
  processing: ["approved"],
  paid: ["approved", "processing"],
  // A compliance/dispute pause can be applied from most non-terminal states.
  on_hold: ["requested", "under_review", "action_required", "approved", "processing"],
  rejected: ["requested", "under_review", "action_required", "on_hold"],
};

// The ONLY place a withdrawal_requests row can change status — the seller's
// own requestWithdrawal() action (dashboard/seller/earnings/actions.ts) can
// only ever create one in "requested" via create_withdrawal_request(), and
// can only self-cancel it (cancel_withdrawal_request(), requested/
// under_review only) — everything else is this function, using the
// service-role client, after a human reviews it. Same manual-review shape
// as setVerificationStatus() above.
//
// Every call writes a withdrawal_status_history row (admin id, previous/new
// status, reason, provider reference, timestamp) — the audit trail the
// original 4-status model never had. "rejected" and a fresh "on_hold" both
// release the request's claimed orders back to the seller's available
// balance automatically: order_remaining_balances/create_withdrawal_request
// only exclude claims tied to `rejected`/`cancelled` requests (not
// `on_hold`), so an on_hold request's orders stay claimed/unavailable while
// the hold is active — intentional, since "on hold" means a dispute or
// compliance concern about THIS specific payout, not a decision to release
// the money back to the seller's balance for a different request.
//
// Dispute re-check: before allowing "approved", re-verifies none of this
// request's claimed orders currently sit in an asset_transfer_rooms stage
// of 'admin_review' (an open dispute) — closes the gap the original
// implementation left, where only the order's own status='completed' was
// trusted and never re-checked at approval time.
export async function setWithdrawalStatus(
  requestId: string,
  decision: WithdrawalDecision,
  adminNote?: string,
  payoutReference?: string
) {
  const adminProfile = await requireAdmin();
  if (!WITHDRAWAL_DECISIONS.includes(decision)) throw new Error("Invalid decision");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: request } = await admin.from("withdrawal_requests").select("*").eq("id", requestId).single();
  if (!request) throw new Error("Withdrawal request not found");

  if (!LEGAL_TRANSITIONS[decision].includes(request.status)) {
    throw new Error(`Cannot move a request from "${request.status}" to "${decision}".`);
  }

  if (decision === "approved") {
    const { data: ledgerRows } = await admin
      .from("withdrawal_request_orders")
      .select("order_id")
      .eq("withdrawal_id", requestId);
    const orderIds = (ledgerRows ?? []).map((r) => r.order_id as string);
    if (orderIds.length > 0) {
      const { data: openDisputeRooms } = await admin
        .from("asset_transfer_rooms")
        .select("order_id")
        .in("order_id", orderIds)
        .eq("stage", "admin_review");
      if (openDisputeRooms && openDisputeRooms.length > 0) {
        throw new Error(
          "One or more orders in this request have an open dispute under admin review - resolve the dispute before approving this payout."
        );
      }
    }
  }

  const update: Record<string, unknown> = { status: decision, reviewed_by: adminProfile.id };
  if (adminNote !== undefined) update.admin_note = adminNote.trim() || null;
  if (decision === "on_hold" && adminNote !== undefined) update.hold_reason = adminNote.trim() || null;
  if (["approved", "action_required", "rejected", "on_hold", "under_review"].includes(decision)) {
    update.reviewed_at = new Date().toISOString();
  }
  if (decision === "paid") {
    update.paid_at = new Date().toISOString();
    if (payoutReference !== undefined) update.payout_reference = payoutReference.trim() || null;
  }

  const { error } = await admin.from("withdrawal_requests").update(update).eq("id", requestId);
  if (error) throw new Error(error.message);

  // Dec 17, 2026: written history (admin_activity).
  {
    const { data: wSeller } = await admin.from("profiles").select("full_name").eq("id", request.seller_id as string).maybeSingle();
    const sellerLabel = (wSeller?.full_name as string | null) || "a seller";
    const amount = Number(request.net_amount ?? request.amount ?? 0);
    const WD_LABEL: Record<string, string> = {
      requested: "Requested",
      under_review: "Under review",
      action_required: "Action required",
      approved: "Approved",
      processing: "Processing",
      paid: "Paid",
      on_hold: "On hold",
      rejected: "Rejected",
      cancelled: "Cancelled",
    };
    await logActivity(admin, {
      kind: "withdrawal_status_changed",
      actorId: adminProfile.id,
      actorName: adminProfile.full_name,
      subjectType: "withdrawal",
      subjectId: requestId,
      subjectLabel: sellerLabel,
      title: `Withdrawal of $${amount.toLocaleString("en-US")} for ${sellerLabel}: ${WD_LABEL[decision] ?? decision}`,
      details: [
        `Status: ${WD_LABEL[request.status as string] ?? request.status} → ${WD_LABEL[decision] ?? decision}`,
        adminNote?.trim() ? `Note: ${adminNote.trim()}` : "",
        decision === "paid" && payoutReference?.trim() ? `Payout reference: ${payoutReference.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      link: "/dashboard/admin/withdrawals",
    });
  }

  await admin.from("withdrawal_status_history").insert({
    withdrawal_id: requestId,
    admin_id: adminProfile.id,
    previous_status: request.status,
    new_status: decision,
    reason: adminNote?.trim() || null,
    payout_reference: decision === "paid" ? payoutReference?.trim() || null : null,
  });

  revalidatePath("/dashboard/admin/withdrawals");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/seller/earnings");

  // Best-effort: let the seller know the outcome for every decision that's
  // actually seller-visible/actionable. Same getUserById fix as
  // setVerificationStatus() above — a plain listUsers() call only sees its
  // first ~50-user page.
  const { data: sellerProfile } = await admin.from("profiles").select("full_name").eq("id", request.seller_id).single();
  const { data: userLookup } = await admin.auth.admin.getUserById(request.seller_id);
  const sellerEmail = userLookup?.user?.email;
  const sellerName = sellerProfile?.full_name || "there";
  // Nov 27, 2026: bKash/Rocket/Nagad requests are paid in taka, so the
  // seller's emails state the saved taka amount too (migration 068).
  const netAmountLabel =
    request.bdt_amount != null
      ? `$${Number(request.net_amount).toFixed(2)} (৳${Math.round(Number(request.bdt_amount)).toLocaleString("en-US")})`
      : `$${Math.round(Number(request.net_amount)).toLocaleString("en-US")}`;
  const note = adminNote?.trim();

  const EMAIL_COPY: Partial<Record<WithdrawalDecision, { subject: string; html: string }>> = {
    approved: {
      subject: "Your withdrawal request was approved",
      html: `<p>Hi ${sellerName},</p><p>Your withdrawal request for ${netAmountLabel} has been approved and is being processed to your ${request.payout_method.replace("_", " ")} details on file. We normally process approved payouts within 3–5 business days; your bank or payout provider may require additional time to credit the funds.</p><p>- Durqo</p>`,
    },
    action_required: {
      subject: "Action needed on your withdrawal request",
      html: `<p>Hi ${sellerName},</p><p>We need something from you before we can continue processing your withdrawal request for ${netAmountLabel}.${
        note ? ` ${note}` : ""
      }</p><p>Please review and update your payout details from your seller dashboard.</p><p>- Durqo</p>`,
    },
    on_hold: {
      subject: "Your withdrawal request is on hold",
      html: `<p>Hi ${sellerName},</p><p>Your withdrawal request for ${netAmountLabel} has been placed on hold while our team reviews it.${
        note ? ` ${note}` : ""
      } This is not a rejection - we'll email you again once it's resolved.</p><p>- Durqo</p>`,
    },
    paid: {
      subject: "Your withdrawal has been paid",
      html: `<p>Hi ${sellerName},</p><p>Your withdrawal of ${netAmountLabel} has been paid out.${
        payoutReference?.trim() ? ` Reference: ${payoutReference.trim()}.` : ""
      } Thanks for selling on Durqo!</p><p>- Durqo</p>`,
    },
    rejected: {
      subject: "Your withdrawal request wasn't approved",
      html: `<p>Hi ${sellerName},</p><p>We weren't able to approve your withdrawal request for ${netAmountLabel}.${
        note ? ` Note from our team: ${note}` : ""
      } The related orders are available in your balance again, so you can submit a new request from your seller dashboard.</p><p>- Durqo</p>`,
    },
  };

  const copy = EMAIL_COPY[decision];
  if (sellerEmail && copy) {
    await sendEmail(sellerEmail, copy.subject, copy.html);
  }
}

// ============================================================
// Asset Transfer System v2 — Phase 4: admin dispute resolution.
//
// A room reaches `admin_review` exactly two ways: a buyer's
// transfer_report_issue() call (037_asset_transfer_system_rpcs.sql), which
// creates a row in asset_transfer_issues, or sweep_expired_inspections()
// simply timing out an inspection window with no buyer decision at all —
// the latter has no issue row to point at. resolveTransferDispute() below
// covers both: `issueId` is passed when resolving an actual reported issue
// (it gets its own resolution/resolution_type/resolved_by/resolved_at
// written), and omitted for a bare "move this room forward" call on an
// expired-with-no-issue room. Either way the room's stage transition is
// identical for a given resolutionType — this mirrors the same set of
// outcomes asset_transfer_issues.resolution_type already enumerates
// (036_asset_transfer_system_tables.sql).
//
// Like every other admin action in this file, this writes directly via the
// service-role client rather than through a SECURITY DEFINER RPC — there's
// no buyer/seller auth.uid() to check here, admin authorization is
// requireAdmin() alone, exactly the same shape as setWithdrawalStatus()
// and setVerificationStatus() above.
//
// 2026-09-12 update: "approved_despite_report" now DOES touch
// `orders.status` — see the block below it in the function body. This is
// the admin-side half of the same payout-release wiring added to the
// buyer's own transfer_approve() RPC (migration 039): reaching
// payout_eligible, by either path, is what makes a non-Escrow.com order's
// funds withdrawable. Every other resolution type here still leaves
// orders.status alone (they don't reach payout_eligible, so there's
// nothing to release).
//
// Deliberately NOT done here (kept out of scope for this pass):
//   - Actually moving money (refunds, Stripe/SSLCommerz/Escrow.com
//     reversals) — same as every other status field in this codebase,
//     this only records the outcome; whoever resolves the dispute still
//     has to go process the actual refund/payout on the relevant
//     platform.
//   - Admin overriding a pending amendment — transfer_amendment_decide()
//     stays buyer-only; admin's amendment view here is read-only.
const TRANSFER_RESOLUTION_TYPES = [
  "returned_to_seller",
  "approved_despite_report",
  "refund_authorized",
  "settlement_recorded",
  "order_cancelled",
] as const;
type TransferResolutionType = (typeof TRANSFER_RESOLUTION_TYPES)[number];

const RESOLUTION_STAGE: Record<TransferResolutionType, string> = {
  // The seller redoes the flagged asset (or, for a general/no-issue
  // dispute, the room just goes back to normal transferring) — this is the
  // only outcome that keeps the deal alive rather than closing it out.
  returned_to_seller: "seller_transferring",
  // Admin sides with the seller on the buyer's report: finishes the
  // transfer as if the buyer had approved it themselves.
  approved_despite_report: "payout_eligible",
  refund_authorized: "resolved_refund",
  settlement_recorded: "resolved_settlement",
  order_cancelled: "cancelled",
};

export async function resolveTransferDispute(
  roomId: string,
  resolutionType: TransferResolutionType,
  resolutionText: string,
  issueId?: string | null
) {
  const admin = await requireAdmin();
  if (!TRANSFER_RESOLUTION_TYPES.includes(resolutionType)) throw new Error("Invalid resolution type.");
  if (!resolutionText.trim()) throw new Error("A resolution note is required.");

  const supabaseAdmin = createAdminClient();
  if (!supabaseAdmin) throw new Error("Admin client unavailable");

  const { data: room } = await supabaseAdmin.from("asset_transfer_rooms").select("*").eq("id", roomId).single();
  if (!room) throw new Error("Transfer room not found.");
  if (room.stage !== "admin_review") {
    throw new Error(`This transfer isn't under admin review (stage=${room.stage}).`);
  }

  let issue: { id: string; item_id: string | null } | null = null;
  if (issueId) {
    const { data: issueRow } = await supabaseAdmin.from("asset_transfer_issues").select("*").eq("id", issueId).single();
    if (!issueRow) throw new Error("Issue not found.");
    if (issueRow.room_id !== roomId) throw new Error("That issue does not belong to this transfer.");
    if (issueRow.status === "resolved") throw new Error("This issue was already resolved.");
    issue = issueRow;

    const { error: issueError } = await supabaseAdmin
      .from("asset_transfer_issues")
      .update({
        status: "resolved",
        resolution: resolutionText.trim(),
        resolution_type: resolutionType,
        resolved_by: admin.id,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", issueId);
    if (issueError) throw new Error(issueError.message);
  }

  const now = new Date().toISOString();

  if (resolutionType === "approved_despite_report") {
    // Same bulk effect as the buyer's own transfer_approve() RPC — every
    // item currently Received becomes Accepted, in one write.
    const { error } = await supabaseAdmin
      .from("asset_transfer_items")
      .update({ status: "accepted", accepted_at: now, updated_at: now })
      .eq("room_id", roomId)
      .eq("status", "received");
    if (error) throw new Error(error.message);

    // Same payout-release rule as transfer_approve() (migration 039): an
    // admin overriding a buyer's report and finishing the transfer anyway
    // is the same real-world event as the buyer approving it themselves,
    // so it releases funds the same way — for every payment channel except
    // Escrow.com, where the licensed provider's own release on their own
    // platform is the only payout event (035_exclude_escrow_com_from_
    // payout_ledger.sql already keeps escrow_com orders out of the
    // withdrawal ledger; this is the write-side half of that same rule).
    // The `.in("status", ...)` guard means this never overwrites an order
    // some other event already moved past "paid" (e.g. one an admin
    // already cancelled or completed by hand on the Orders page).
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, payment_channel")
      .eq("id", room.order_id)
      .maybeSingle();
    if (order && order.payment_channel !== "escrow_com") {
      const { error: orderError } = await supabaseAdmin
        .from("orders")
        .update({ status: "completed" })
        .eq("id", order.id)
        .in("status", ["in_durqo", "in_escrow"]);
      if (orderError) throw new Error(orderError.message);
    }
  } else if (resolutionType === "returned_to_seller" && issue?.item_id) {
    // Only the specific flagged item gets sent back for a redo — every
    // other item's progress is untouched. A general (no specific item)
    // issue, or a no-issue expired-inspection resolution, leaves all items
    // as they are and just reopens the room for the seller to act in.
    const { error } = await supabaseAdmin
      .from("asset_transfer_items")
      .update({ status: "not_started", submitted_at: null, received_at: null, accepted_at: null, seller_reference: null, updated_at: now })
      .eq("id", issue.item_id);
    if (error) throw new Error(error.message);
  }

  const roomUpdate: Record<string, unknown> = { stage: RESOLUTION_STAGE[resolutionType], updated_at: now };
  if (resolutionType === "approved_despite_report") roomUpdate.payout_eligible_at = now;
  const { error: roomError } = await supabaseAdmin.from("asset_transfer_rooms").update(roomUpdate).eq("id", roomId);
  if (roomError) throw new Error(roomError.message);

  const { error: eventError } = await supabaseAdmin.from("asset_transfer_events").insert({
    room_id: roomId,
    actor_id: admin.id,
    event_type: `admin_resolved_${resolutionType}`,
    reason: resolutionText.trim(),
    metadata: issueId ? { issue_id: issueId } : {},
  });
  if (eventError) throw new Error(eventError.message);

  // Best-effort: notify buyer + seller of the dispute resolution — closes
  // the gap the module comment above used to flag as deliberately left out.
  try {
    const { data: order } = await supabaseAdmin.from("orders").select("listing_id").eq("id", room.order_id).maybeSingle();
    const { data: listing } = order
      ? await supabaseAdmin.from("listings").select("title").eq("id", order.listing_id).maybeSingle()
      : { data: null };
    const title = listing?.title ?? "your transfer";
    const emails = await getUserEmails(supabaseAdmin, [room.buyer_id as string, room.seller_id as string]);
    const buyerEmail = emails[room.buyer_id as string];
    const sellerEmail = emails[room.seller_id as string];
    const origin = await resolveOrigin();
    const roomUrl = `${origin}/dashboard/transfer/${room.order_id}`;

    const RESOLUTION_COPY: Record<TransferResolutionType, string> = {
      returned_to_seller: `The reported issue on "${title}" has been reviewed. The seller has been asked to redo the affected item.`,
      approved_despite_report: `After review, the transfer for "${title}" has been approved and finalized despite the reported issue.`,
      refund_authorized: `After review, a refund has been authorized for "${title}".`,
      settlement_recorded: `After review, a settlement has been recorded for "${title}".`,
      order_cancelled: `After review, the order for "${title}" has been cancelled.`,
    };
    const bodyLine = RESOLUTION_COPY[resolutionType];
    const html = `<p>${bodyLine}</p><p>${resolutionText.trim()}</p><p><a href="${roomUrl}">View the Transfer Room</a></p>`;

    if (buyerEmail) await sendEmail(buyerEmail, `Update on your Durqo transfer - "${title}"`, html);
    if (sellerEmail) await sendEmail(sellerEmail, `Update on your Durqo transfer - "${title}"`, html);
  } catch (err) {
    console.error("[admin] resolveTransferDispute notification emails failed:", err);
  }

  revalidatePath("/dashboard/admin/transfers");
  revalidatePath(`/dashboard/admin/transfers/${roomId}`);
  revalidatePath(`/dashboard/transfer/${room.order_id}`);
  revalidatePath("/dashboard/seller/orders");
  revalidatePath("/dashboard/buyer/orders");
  // Only actually changes anything for approved_despite_report (the one
  // resolution that can flip an order to completed above), but revalidating
  // unconditionally is harmless and keeps this from silently going stale if
  // another resolution type ever gains its own orders.status effect.
  revalidatePath("/dashboard/seller/earnings");
}

// ============================================================
// Buyer identity/funds verification (KYC policy, Sep 2026): "Buyers may
// be asked to complete identity or funds verification when required by
// the selected payment provider, transaction value, or Durqo's risk
// review." Site owner's explicit decision: admin-flagged manual hold —
// an admin flags a specific order, the buyer uploads documents from
// their Orders page, an admin reviews and clears it. No automatic
// checkout block; the only enforcement is that a flagged order's
// balance is excluded from create_withdrawal_request()'s claimable set
// until resolved (053_kyc_name_match_and_buyer_verification.sql), the
// same way an escrow_com order is already permanently excluded (035).
// Same manual-review shape as setVerificationStatus()/setWithdrawalStatus()
// above: every write here uses the service-role client after
// requireAdmin(), never a client-writable RLS policy.
// ============================================================

export async function requestBuyerVerification(orderId: string, reason: string) {
  await requireAdmin();
  const trimmedReason = reason.trim();
  if (!trimmedReason) throw new Error("A reason is required so the buyer knows what's being asked.");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: order } = await admin.from("orders").select("id, buyer_id, listing_id").eq("id", orderId).single();
  if (!order) throw new Error("Order not found");

  const {
    data: { user: adminUser },
  } = await admin.auth.getUser();

  // Upsert on order_id (unique) — re-flagging an already-resolved (or
  // still-open) request just resets it back to "requested" with the new
  // reason, rather than accumulating duplicate rows for the same order.
  const { error } = await admin.from("order_verifications").upsert(
    {
      order_id: orderId,
      buyer_id: order.buyer_id,
      status: "requested",
      reason: trimmedReason,
      requested_by: adminUser?.id ?? null,
      requested_at: new Date().toISOString(),
      document_paths: [],
      submitted_at: null,
      reviewed_by: null,
      reviewed_at: null,
      admin_note: null,
    },
    { onConflict: "order_id" }
  );
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/orders");
  revalidatePath("/dashboard/buyer/orders");
  revalidatePath("/dashboard/seller/orders");
  revalidatePath("/dashboard/seller/earnings");

  const { data: listing } = await admin.from("listings").select("title").eq("id", order.listing_id).maybeSingle();
  const title = listing?.title ?? "your order";
  const emails = await getUserEmails(admin, [order.buyer_id as string]);
  const buyerEmail = emails[order.buyer_id as string];
  if (buyerEmail) {
    const origin = await resolveOrigin();
    await sendEmail(
      buyerEmail,
      `Verification needed for your order - "${title}"`,
      `<p>Hi,</p>
       <p>To continue with your order for "${title}", we need you to complete identity or funds verification. Reason: ${trimmedReason}</p>
       <p>Please upload the requested documents from your <a href="${origin}/dashboard/buyer/orders">Orders page</a>.</p>
       <p>- Durqo</p>`
    );
  }
}

export async function reviewBuyerVerification(orderId: string, decision: "verified" | "rejected", note?: string) {
  await requireAdmin();
  if (decision !== "verified" && decision !== "rejected") throw new Error("Invalid decision");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: existing } = await admin.from("order_verifications").select("id, buyer_id, order_id").eq("order_id", orderId).single();
  if (!existing) throw new Error("No verification request found for this order");

  const {
    data: { user: adminUser },
  } = await admin.auth.getUser();

  const trimmedNote = note?.trim() || null;
  const { error } = await admin
    .from("order_verifications")
    .update({
      status: decision,
      reviewed_by: adminUser?.id ?? null,
      reviewed_at: new Date().toISOString(),
      admin_note: trimmedNote,
    })
    .eq("order_id", orderId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/orders");
  revalidatePath("/dashboard/buyer/orders");
  revalidatePath("/dashboard/seller/orders");
  revalidatePath("/dashboard/seller/earnings");

  const emails = await getUserEmails(admin, [existing.buyer_id as string]);
  const buyerEmail = emails[existing.buyer_id as string];
  if (buyerEmail) {
    const subject = decision === "verified" ? "Your verification was approved" : "We need more from your verification";
    const html =
      decision === "verified"
        ? `<p>Your identity/funds verification has been approved - your order can now proceed normally.</p><p>- Durqo</p>`
        : `<p>We weren't able to accept your verification submission.${
            trimmedNote ? ` Reason: ${trimmedNote}` : ""
          } Please check your Orders page to resubmit.</p><p>- Durqo</p>`;
    await sendEmail(buyerEmail, subject, html);
  }
}

// ---- Valuation Leads (Sep 27, 2026 Free Valuation lead-gen build) --------
// Plain triage: an admin marks a lead "contacted" once someone on the team
// has reached out, and "closed" once it's a dead end or has converted into
// a listing - no email side effects here, unlike the seller-facing actions
// above, since this status only ever matters internally.
const VALUATION_LEAD_STATUSES = ["new", "contacted", "closed"] as const;
export type ValuationLeadStatus = (typeof VALUATION_LEAD_STATUSES)[number];

export async function setValuationLeadStatus(leadId: string, status: ValuationLeadStatus, adminNote?: string) {
  await requireAdmin();
  if (!VALUATION_LEAD_STATUSES.includes(status)) throw new Error("Invalid status");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const update: Record<string, unknown> = { status };
  if (adminNote !== undefined) update.admin_note = adminNote.trim() || null;

  const { error } = await admin.from("valuation_leads").update(update).eq("id", leadId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/valuation-leads");
}

// 2026-10-02 ("delete korar o bebostha koro" — add a way to delete these
// too): valuation_leads (058_valuation_leads.sql) is a standalone lead-gen
// table nothing else in the schema references - unlike the user-delete
// actions above, there's no listing/order/message history that could get
// silently orphaned, so this is a plain hard delete with no eligibility
// checks beyond requireAdmin() itself. One row at a time, guarded by a
// confirm dialog on the client the same way every other destructive admin
// action in this codebase is.
export async function deleteValuationLead(leadId: string) {
  await requireAdmin();

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { error } = await admin.from("valuation_leads").delete().eq("id", leadId);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/valuation-leads");
}

// 2026-10-02 same-day follow-up ("bulk select kore delete korar option
// koro" — add a bulk-select-and-delete option): same no-eligibility-checks
// posture as the single-row deleteValuationLead() above (nothing else
// references valuation_leads), extended to many ids at once — same
// bulk-select shape as AdminUsersTable's deleteVerifiedUsers()/
// deleteUnverifiedUsers(), minus the per-id eligibility guards those need
// (self-account, admin role, live listings) since a lead row has none of
// that to protect. `.select("id")` on the delete gives back exactly which
// rows actually existed and were removed, so the client can report an
// accurate count even if some selected ids were already deleted by another
// admin tab in the meantime.
export async function deleteValuationLeads(leadIds: string[]): Promise<{ deleted: number }> {
  await requireAdmin();
  if (leadIds.length === 0) return { deleted: 0 };

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data, error } = await admin.from("valuation_leads").delete().in("id", leadIds).select("id");
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/valuation-leads");
  return { deleted: data?.length ?? 0 };
}

// 2026-10-02 ("lead hisebe ki excel file e auto sync kora jai" — can leads
// auto-sync to an excel file): one-time (or re-run-whenever) full mirror
// into the site owner's Google Sheet, triggered by the "Sync all to Google
// Sheet" button on AdminValuationLeadsTable — backfills everything that
// existed before the ongoing per-submission sync
// (appendValuationLeadToSheet(), wired into src/app/valuation/actions.ts)
// was set up. Re-fetches every lead straight from the database rather than
// trusting rows the client already has in props, same "never trust more
// than an id from the client" posture as every other action in this file —
// this one happens to write to an external, admin-only destination, so it
// re-derives the full payload server-side rather than letting the client
// hand over arbitrary row data to be written there.
export async function syncAllValuationLeadsToSheet(): Promise<{ ok: boolean; error?: string; count: number }> {
  await requireAdmin();

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Admin client unavailable", count: 0 };

  const { data: leads, error } = await admin.from("valuation_leads").select("*").order("created_at", { ascending: false });
  if (error) return { ok: false, error: error.message, count: 0 };

  const rows = (leads ?? []).map((l) => {
    const categoryName = CATEGORY_MAP[l.category_id]?.name ?? l.category_id;
    const metricConfig = getCategoryMetricConfig(l.category_id);
    const metricValue = l.category_metric_value !== null && l.category_metric_value !== undefined ? Number(l.category_metric_value) : null;
    return {
      createdAt: l.created_at as string,
      name: l.name as string,
      email: l.email as string,
      phone: (l.phone as string | null) ?? null,
      categoryName,
      monthlyRevenue: Number(l.monthly_revenue),
      monthlyProfit: Number(l.monthly_profit),
      businessAgeYears: Number(l.business_age_years),
      categoryMetricLabel: metricConfig && metricValue !== null ? `${metricConfig.label}: ${metricValue.toLocaleString("en-US")}` : null,
      estimatedLow: Number(l.estimated_low),
      estimatedHigh: Number(l.estimated_high),
      status: l.status as string,
    };
  });

  const result = await replaceAllValuationLeadsInSheet(rows);
  return { ...result, count: rows.length };
}

// Dec 17, 2026 ("admin k legal name correct korar option dile o valo hoi"):
// admin can correct a seller's legal name straight from the verification
// review screen (e.g. a small spelling difference from the ID), instead of
// sending it back to the seller. The seller is told by email, since the
// payout account holder name has to match this name.
export async function setLegalNameByAdmin(userId: string, legalName: string) {
  const editor = await requireAdmin();
  const trimmed = legalName.trim().replace(/\s+/g, " ").slice(0, 200);
  if (!trimmed) throw new Error("Legal name can't be empty");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");

  const { data: before } = await admin.from("profiles").select("full_name, legal_name").eq("id", userId).single();
  if (!before) throw new Error("User not found");
  const previous = (before.legal_name as string | null) ?? null;
  if (previous === trimmed) return { changed: false };

  const { error } = await admin.from("profiles").update({ legal_name: trimmed }).eq("id", userId);
  if (error) throw new Error(error.message);
  await logActivity(admin, {
    kind: "legal_name_changed_by_admin",
    actorId: editor.id,
    actorName: editor.full_name,
    subjectType: "user",
    subjectId: userId,
    subjectLabel: (before.full_name as string | null) ?? null,
    title: `Corrected the legal name of ${(before.full_name as string | null) || "a seller"}`,
    details: `From "${previous ?? "(none)"}" to "${trimmed}". The seller was emailed.`,
    link: "/dashboard/admin/verification",
  });

  revalidatePath("/dashboard/admin/verification");
  revalidatePath("/dashboard/seller/verification");

  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const { data: userLookup } = await admin.auth.admin.getUserById(userId);
  const email = userLookup?.user?.email;
  if (email) {
    await sendEmail(
      email,
      "Your legal name on Durqo was updated",
      `<p>Hi ${esc((before.full_name as string | null) || "there")},</p>
       <p>While reviewing your identity verification, our team updated your legal name so it matches your ID document exactly:</p>
       <p><strong>${esc(trimmed)}</strong>${previous ? `<br/><span style="color:#64748B">Previously: ${esc(previous)}</span>` : ""}</p>
       <p>When you request a payout, the account holder name must match this name. If anything here is wrong, just reply to this email.</p>
       <p>- Durqo</p>`,
      ADMIN_EMAIL
    );
  }
  return { changed: true };
}
