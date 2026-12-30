import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { CHECK_LABELS, methodLabel, type CheckType } from "@/lib/verification";

// 30 Dec 2026 (owner: "verified hole toh notification o jawa uchit"): when a
// check becomes verified, the seller gets one email, whether Durqo's team
// verified it or a connection did it automatically.
//
// Only the first time a check becomes verified: connections write a fresh
// row about every 20 days to keep "data up to" current, and those renewals
// must not email the seller again. So the email goes only when the row just
// written is the ONLY verified row of that check for the listing (a check
// that an admin ended and that is verified again counts as new).
// An account email about the seller's own listing (service, not marketing).

const SITE = "https://www.durqo.com";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function notifyCheckVerified(listingId: string, type: CheckType, method: string, automatic: boolean): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!admin) return;
    const { count } = await admin
      .from("listing_verifications")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", listingId)
      .eq("check_type", type)
      .eq("status", "verified");
    if ((count ?? 0) !== 1) return;
    const { data: l } = await admin.from("listings").select("id, title, slug, seller_id, is_verified").eq("id", listingId).maybeSingle();
    if (!l?.seller_id) return;
    const to = (await getUserEmails(admin, [l.seller_id as string]))[l.seller_id as string];
    if (!to) return;
    const title = esc(String(l.title ?? "your listing"));
    const label = CHECK_LABELS[type];
    const how = esc(methodLabel(method));
    const badge = l.is_verified
      ? `<p><b>Your listing now shows the Verified listing badge</b>: every check that applies to it has passed.</p>`
      : `<p>Buyers see this on your listing and its Business Passport. Verify the other checks to get the Verified listing badge.</p>`;
    await sendEmail(
      to,
      `${label} verified: ${l.title ?? "your listing"}`,
      `<p>Good news: <b>${esc(label)}</b> for <b>${title}</b> is now verified${automatic ? " automatically" : " by Durqo's team"}.</p>
       <p>How: ${how}.</p>
       ${badge}
       <p><a href="${SITE}/dashboard/seller/listings/${l.id}/edit">Open your listing</a>${l.slug ? ` · <a href="${SITE}/passport/${esc(String(l.slug))}">See its Business Passport</a>` : ""}</p>
       <p>- Durqo</p>`
    );
  } catch (e) {
    console.warn("[verification-notify] failed:", e);
  }
}
