"use server";

import { headers } from "next/headers";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { requireEditAccess } from "@/lib/actions/listing-edit";
import { listingSubmittedSubject, renderListingSubmittedEmail } from "@/lib/listing-status-emails";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";

// Fired from the "new listing" page (dashboard/seller/listings/new/page.tsx)
// right after a brand-new listing's insert (and all its dependent rows)
// succeeds — 2026-09-19 request: the seller who just submitted gets a
// "submitted for review" confirmation email, and admin gets notified with a
// direct link into the admin edit page so the listing can be reviewed and
// published without hunting for it in the table.
//
// Best-effort like every other notification in this codebase (see
// listing-edit.ts's own email block): wrapped in one try/catch so any
// failure — including requireEditAccess's own auth/lookup errors, or a
// Resend outage — never surfaces to the seller, whose listing was already
// successfully created before this is called.
export async function notifyListingSubmitted(listingId: string) {
  try {
    const { admin, sellerId } = await requireEditAccess(listingId);

    const [{ data: listing }, { data: sellerProfile }, emails] = await Promise.all([
      admin.from("listings").select("title, price, discounted_price, featured_requested").eq("id", listingId).single(),
      admin.from("profiles").select("full_name").eq("id", sellerId).single(),
      getUserEmails(admin, [sellerId]),
    ]);
    if (!listing) return;

    const sellerName = sellerProfile?.full_name || "A seller";
    const sellerEmail = emails[sellerId];

    const hdrs = await headers();
    const host = hdrs.get("host");
    const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
    const adminReviewUrl = `${origin}/dashboard/admin/listings/${listingId}/edit`;

    // 2026-09-19 follow-up ("seller er email and name o diba email body
    // te"): the seller's name/email used to be folded into the first
    // sentence (e.g. "Jane Doe (jane@x.com) just submitted...") — called out
    // as its own labeled line instead, so admin can see it at a glance
    // rather than parsing it out of prose.
    await sendEmail(
      ADMIN_EMAIL,
      `${listing.featured_requested ? "★ Wants Featured: " : ""}New listing submitted for review - ${listing.title}`,
      `<p>A new business listing has been submitted for review: <strong>${listing.title}</strong>.</p>
       <p>Seller: ${sellerName}${sellerEmail ? `<br>Email: ${sellerEmail}` : ""}</p>
       ${listing.featured_requested ? `<p style="padding:10px 12px;border-radius:8px;background:#FFFBEB;border:1px solid #FCD34D;color:#92400E"><strong>&#9733; Wants Featured</strong>: the seller chose the $${FEATURED_PRICE_USD} / ${FEATURED_DAYS}-day Featured placement. They get the payment link in the approval email.</p>` : ""}
       <p><a href="${adminReviewUrl}">Review the listing</a>.</p>`
    );

    if (sellerEmail) {
      // Dec 21, 2026: branded email (src/lib/listing-status-emails.ts).
      const submitted = {
        sellerName: sellerProfile?.full_name || "there",
        title: listing.title as string,
        price: (listing.discounted_price ?? listing.price) != null ? Number(listing.discounted_price ?? listing.price) : null,
        featuredRequested: Boolean(listing.featured_requested),
        dashboardUrl: `${origin}/dashboard/seller`,
      };
      await sendEmail(sellerEmail, listingSubmittedSubject(submitted), renderListingSubmittedEmail(submitted));
    }
  } catch (err) {
    console.error("[listing submitted email] failed:", err);
  }
}
