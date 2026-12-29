import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { listAllAuthUsers } from "@/lib/notifications";
import { mayReceiveMarketing, DURQO_POSTAL_FOOTER } from "@/lib/marketing-consent";
import { unsubscribeUrl } from "@/lib/new-listing-alerts";
import { ONLY_ACCOUNTS_NEWER_THAN_DAYS, dueForReminder } from "@/lib/seller-stages";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;
const SITE = "https://www.durqo.com";

// Step 7 (26 Dec 2026): one friendly reminder to sellers who stopped halfway.
//   1. Signed up as a seller, confirmed their email, no listing after 3 days.
//   2. Started a listing (draft) and didn't submit it for 3 days.
// Each person gets each reminder once (recorded as seller_reminder_sent in
// durqo_events). Only accounts from the last 30 days, so old sign-ups are
// not suddenly emailed. Respects the marketing-email choice (CASL) and
// carries an unsubscribe link. Sent once a day from 15:00 UTC.
const SEND_HOUR_UTC = 15;
const MAX_PER_RUN = 50;

function shell(body: string, unsub: string) {
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:22px;color:#334155;max-width:560px">
    ${body}
    <p style="font-size:12px;color:#94A3B8;margin-top:24px">You get this because you have a Durqo seller account. <a href="${unsub}" style="color:#94A3B8">Unsubscribe</a><br/>${DURQO_POSTAL_FOOTER}</p></div>`;
}

export async function sendSellerReminders(admin: AdminClient) {
  const now = new Date();
  if (now.getUTCHours() < SEND_HOUR_UTC) return { sent: 0 };
  const since = new Date(now.getTime() - ONLY_ACCOUNTS_NEWER_THAN_DAYS * 86400000).toISOString();

  const [{ data: sellers }, { data: drafts }, { data: allListings }, { data: done }, users] = await Promise.all([
    admin.from("profiles").select("id, full_name, role, created_at, marketing_consent, listing_alerts_opt_out").eq("role", "seller").gte("created_at", since),
    admin.from("listings").select("id, title, seller_id, created_at, is_form_draft").eq("status", "draft").gte("created_at", since),
    admin.from("listings").select("seller_id"),
    admin.from("durqo_events").select("actor_id, listing_id, data").eq("event", "seller_reminder_sent"),
    listAllAuthUsers(admin),
  ]);
  const hasListing = new Set((allListings ?? []).map((l) => l.seller_id as string));
  const sentKey = new Set((done ?? []).map((d) => `${(d.data as { kind?: string })?.kind}:${d.listing_id ?? d.actor_id}`));
  const userBy = new Map(users.map((u) => [u.id, u]));
  const profileBy = new Map((sellers ?? []).map((p) => [p.id as string, p]));
  let sent = 0;

  const allowed = async (id: string) => {
    const p = profileBy.get(id) ?? (await admin.from("profiles").select("marketing_consent, listing_alerts_opt_out").eq("id", id).maybeSingle()).data;
    return !!p && mayReceiveMarketing(p);
  };
  const record = (kind: string, actor: string, listing: string | null) =>
    admin.from("durqo_events").insert({ event: "seller_reminder_sent", actor_id: actor, listing_id: listing, data: { kind } });

  // 1. No listing yet.
  for (const p of sellers ?? []) {
    if (sent >= MAX_PER_RUN) break;
    const id = p.id as string;
    const u = userBy.get(id);
    if (!u?.email || !u.email_confirmed_at || hasListing.has(id) || sentKey.has(`no_listing:${id}`)) continue;
    if (!dueForReminder(p.created_at as string, now) || !(await allowed(id))) continue;
    const name = ((p.full_name as string | null) ?? "").trim().split(/\s+/)[0] || "there";
    const res = await sendEmail(
      u.email,
      "Ready to list your business on Durqo?",
      shell(
        `<p>Hi ${esc(name)},</p><p>You created a Durqo seller account a few days ago but haven't listed your business yet. Listing is free and takes about 10 minutes: add the basics, your monthly income and a few screenshots, and Durqo reviews it before it goes live.</p>
         <p><a href="${SITE}/dashboard/seller/listings/new" style="display:inline-block;background:#10B981;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px">List my business</a></p>
         <p>Questions? Just reply to this email.</p><p>- Durqo</p>`,
        unsubscribeUrl(id)
      )
    );
    if (res.sent) {
      await record("no_listing", id, null);
      sent++;
    }
  }

  // 2. Draft not submitted.
  for (const l of drafts ?? []) {
    if (sent >= MAX_PER_RUN) break;
    const sellerId = l.seller_id as string;
    const u = userBy.get(sellerId);
    if (!u?.email || sentKey.has(`draft:${l.id}`)) continue;
    if (!dueForReminder(l.created_at as string, now) || !(await allowed(sellerId))) continue;
    const res = await sendEmail(
      u.email,
      `Finish your listing: ${l.title || "your business"}`,
      shell(
        `<p>Hi,</p><p>You started listing <b>${esc((l.title as string) || "your business")}</b> on Durqo but haven't submitted it yet. Submit it and Durqo will review it, usually within a day.</p>
         <p><a href="${SITE}/dashboard/seller/listings/${l.is_form_draft ? `new?draft=${l.id}` : `${l.id}/edit`}" style="display:inline-block;background:#10B981;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px">Finish my listing</a></p>
         <p>- Durqo</p>`,
        unsubscribeUrl(sellerId)
      )
    );
    if (res.sent) {
      await record("draft", sellerId, l.id as string);
      sent++;
    }
  }
  return { sent };
}
