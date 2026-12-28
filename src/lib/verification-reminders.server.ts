import "server-only";
import { CHECK_LABELS, STALE_AFTER_DAYS, type CheckType } from "@/lib/verification";
import { renderVerificationRefreshEmail, verificationRefreshSubject } from "@/lib/come-back-emails";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;
const MAX_PER_RUN = 20;
const SITE = "https://www.durqo.com";

// 28 Dec 2026 (owner): once a check is over 6 months old the seller gets one
// optional reminder (per check). Nothing expires; the badge stays.
export async function sendVerificationRefreshReminders(admin: AdminClient, now = new Date()) {
  const cutoff = new Date(now.getTime() - STALE_AFTER_DAYS * 86400000).toISOString();
  const { data: rows } = await admin
    .from("listing_verifications")
    .select("id, listing_id, check_type, listings!inner(id, title, seller_id, status)")
    .eq("status", "verified")
    .neq("check_type", "ownership") // ownership rarely changes; only numbers get the reminder (owner, 28 Dec)
    .is("refresh_reminder_sent_at", null)
    .lt("verified_at", cutoff)
    .eq("listings.status", "published")
    .limit(200);
  if (!rows?.length) return { sent: 0 };

  type L = { id: string; title: string; seller_id: string };
  const byListing = new Map<string, { listing: L; ids: string[]; checks: Set<string> }>();
  for (const r of rows) {
    const l = (Array.isArray(r.listings) ? r.listings[0] : r.listings) as L | null;
    if (!l) continue;
    const g = byListing.get(l.id) ?? { listing: l, ids: [], checks: new Set<string>() };
    g.ids.push(r.id as string);
    g.checks.add(CHECK_LABELS[r.check_type as CheckType] ?? String(r.check_type));
    byListing.set(l.id, g);
  }
  const groups = [...byListing.values()].slice(0, MAX_PER_RUN);
  const sellerIds = [...new Set(groups.map((g) => g.listing.seller_id))];
  const emails = await getUserEmails(admin, sellerIds);
  const { data: profiles } = await admin.from("profiles").select("id, full_name").in("id", sellerIds);
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string) || "there"]));

  let sent = 0;
  for (const g of groups) {
    // Claim first so two runs can't both send.
    const { data: claimed } = await admin
      .from("listing_verifications")
      .update({ refresh_reminder_sent_at: now.toISOString() })
      .in("id", g.ids)
      .is("refresh_reminder_sent_at", null)
      .select("id");
    if (!claimed?.length) continue;
    const to = emails[g.listing.seller_id];
    if (!to) continue;
    const a = { name: names.get(g.listing.seller_id) ?? "there", title: g.listing.title, checks: [...g.checks], editUrl: `${SITE}/dashboard/seller/listings/${g.listing.id}/edit` };
    const r = await sendEmail(to, verificationRefreshSubject(a), renderVerificationRefreshEmail(a));
    if (r.sent) sent += 1;
  }
  return { sent };
}
