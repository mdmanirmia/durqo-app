import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmailBatch, type BatchEmail } from "@/lib/email";
import { listAllAuthUsers } from "@/lib/notifications";
import { mayReceiveMarketing } from "@/lib/marketing-consent";
import { unsubscribeUrl } from "@/lib/new-listing-alerts";
import { CATEGORY_MAP } from "@/lib/categories";
import { REPEAT_DAYS, reportPeriod, reportTip, settled, summarizeChanges, tooOld, type ListingNumbers, type PriceChange } from "@/lib/watch-alerts";
import {
  priceDropSubject,
  renderPriceDropEmail,
  renderSellerReportEmail,
  renderSoldEmail,
  sellerReportSubject,
  soldSubject,
  type ReportListing,
} from "@/lib/come-back-emails";

// Step 19 (Dec 26, 2026): saved-listing alerts and the monthly seller
// report. Both run from the every-10-minutes job (/api/hooks/order-alerts).
// Marketing emails: only people who may get them (marketing-consent.ts),
// each with one-click unsubscribe. Claim-then-send, so a person is never
// emailed twice for the same thing even if two runs overlap.

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;
const SITE = "https://www.durqo.com";
const MAX_REPORTS_PER_RUN = 100;

type Person = { id: string; email: string; name: string };

async function allowedPeople(admin: AdminClient, ids: string[]): Promise<Map<string, Person>> {
  if (!ids.length) return new Map();
  const [users, { data: profiles }] = await Promise.all([
    listAllAuthUsers(admin),
    admin.from("profiles").select("id, full_name, marketing_consent, listing_alerts_opt_out").in("id", ids),
  ]);
  const ok = new Map((profiles ?? []).filter((p) => mayReceiveMarketing(p)).map((p) => [p.id as string, (p.full_name as string | null) ?? ""]));
  const out = new Map<string, Person>();
  for (const u of users) if (u.email && u.email_confirmed_at && ok.has(u.id)) out.set(u.id, { id: u.id, email: u.email, name: ok.get(u.id) || "there" });
  return out;
}

function unsubHeaders(userId: string) {
  const unsub = unsubscribeUrl(userId);
  return { unsub, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}

// ---------- Saved-listing alerts ----------
export async function sendWatchAlerts(admin: AdminClient, now = Date.now()) {
  const { data: pending } = await admin
    .from("listing_price_changes")
    .select("id, listing_id, old_price, new_price, new_status, changed_at")
    .is("alerted_at", null)
    .order("changed_at", { ascending: true })
    .limit(500);
  if (!pending?.length) return { sent: 0 };

  // Old changes (for example from before this ran) are closed without an email.
  const stale = pending.filter((c) => tooOld(c.changed_at as string, now)).map((c) => c.id as number);
  if (stale.length) await admin.from("listing_price_changes").update({ alerted_at: new Date(now).toISOString() }).in("id", stale);

  const byListing = new Map<string, (PriceChange & { id: number })[]>();
  for (const c of pending) {
    if (stale.includes(c.id as number)) continue;
    const list = byListing.get(c.listing_id as string) ?? [];
    list.push({ id: c.id as number, old_price: c.old_price != null ? Number(c.old_price) : null, new_price: c.new_price != null ? Number(c.new_price) : null, new_status: c.new_status as string | null, changed_at: c.changed_at as string });
    byListing.set(c.listing_id as string, list);
  }
  const ready = [...byListing.entries()].filter(([, cs]) => settled(cs, now));
  if (!ready.length) return { sent: 0 };

  const ids = ready.map(([id]) => id);
  const [{ data: listings }, { data: saves }] = await Promise.all([
    admin.from("listings").select("id, title, slug, status, price, discounted_price, category_id, seller_id").in("id", ids),
    admin.from("wishlists").select("user_id, listing_id").in("listing_id", ids),
  ]);
  const people = await allowedPeople(admin, [...new Set((saves ?? []).map((s) => s.user_id as string))]);
  const repeatSince = new Date(now - REPEAT_DAYS * 86_400_000).toISOString();

  const batch: (BatchEmail & { userId: string; listingId: string; kind: string })[] = [];
  for (const [listingId, changes] of ready) {
    const l = listings?.find((x) => x.id === listingId);
    const alert = l ? summarizeChanges(changes, { status: l.status as string, price: (l.discounted_price ?? l.price) != null ? Number(l.discounted_price ?? l.price) : null }) : null;
    if (l && alert) {
      const watchers = (saves ?? []).filter((s) => s.listing_id === listingId && s.user_id !== l.seller_id).map((s) => people.get(s.user_id as string)).filter((p): p is Person => !!p);
      // Not twice: sold ever, price drop once a week.
      let q = admin.from("watch_alert_deliveries").select("user_id").eq("listing_id", listingId).eq("kind", alert.kind);
      if (alert.kind === "price_drop") q = q.gte("sent_at", repeatSince);
      const { data: already } = watchers.length ? await q : { data: [] };
      const skip = new Set((already ?? []).map((a) => a.user_id as string));
      const due = watchers.filter((w) => !skip.has(w.id));

      let similar: { title: string; price: number | null; category: string | null; url: string }[] = [];
      if (alert.kind === "sold" && due.length && l.category_id) {
        const { data: sim } = await admin
          .from("listings")
          .select("title, slug, price, discounted_price, category_id")
          .eq("status", "published")
          .eq("category_id", l.category_id)
          .neq("id", listingId)
          .order("created_at", { ascending: false })
          .limit(3);
        similar = (sim ?? []).map((s) => ({
          title: s.title as string,
          price: (s.discounted_price ?? s.price) != null ? Number(s.discounted_price ?? s.price) : null,
          category: CATEGORY_MAP[s.category_id as string]?.name ?? null,
          url: `${SITE}/listing/${s.slug}`,
        }));
      }
      const category = CATEGORY_MAP[l.category_id as string]?.name ?? null;
      for (const w of due) {
        const { unsub, headers } = unsubHeaders(w.id);
        if (alert.kind === "price_drop") {
          const m = { name: w.name, title: l.title as string, category, from: alert.from, to: alert.to, pct: alert.pct, listingUrl: `${SITE}/listing/${l.slug}`, unsubscribeUrl: unsub };
          batch.push({ userId: w.id, listingId, kind: alert.kind, to: w.email, subject: priceDropSubject(m), html: renderPriceDropEmail(m), headers });
        } else {
          const m = { name: w.name, title: l.title as string, categoryId: (l.category_id as string) ?? null, category, similar, unsubscribeUrl: unsub };
          batch.push({ userId: w.id, listingId, kind: alert.kind, to: w.email, subject: soldSubject(m), html: renderSoldEmail(m), headers });
        }
      }
    }
    await admin.from("listing_price_changes").update({ alerted_at: new Date(now).toISOString() }).in("id", changes.map((c) => c.id));
  }
  if (!batch.length) return { sent: 0 };

  const stamp = new Date(now).toISOString();
  await admin.from("watch_alert_deliveries").insert(batch.map((b) => ({ user_id: b.userId, listing_id: b.listingId, kind: b.kind, sent_at: stamp })));
  const res = await sendEmailBatch(batch.map(({ to, subject, html, headers }) => ({ to, subject, html, headers })));
  if (res.failed.length) {
    const failed = batch.filter((b) => res.failed.includes(b.to));
    for (const f of failed) await admin.from("watch_alert_deliveries").delete().match({ user_id: f.userId, listing_id: f.listingId, kind: f.kind, sent_at: stamp });
  }
  return { sent: res.sent.length, failed: res.failed.length };
}

// ---------- Monthly seller report ----------
export async function buildSellerReports(admin: AdminClient, sellerIds: string[], period: { from: string; to: string; label: string }) {
  if (!sellerIds.length) return new Map<string, ReportListing[]>();
  const [{ data: nums }, { data: listings }] = await Promise.all([
    admin.rpc("seller_report_numbers", { p_seller_ids: sellerIds, p_from: period.from, p_to: period.to }),
    admin.from("listings").select("id, title, slug, seller_id, is_verified").in("seller_id", sellerIds).eq("status", "published"),
  ]);
  const out = new Map<string, ReportListing[]>();
  for (const l of listings ?? []) {
    const r = (nums as (ListingNumbers & { listing_id: string })[] | null)?.find((x) => x.listing_id === l.id);
    const n: ListingNumbers = {
      views: Number(r?.views ?? 0),
      views_before: Number(r?.views_before ?? 0),
      saves: Number(r?.saves ?? 0),
      savers_total: Number(r?.savers_total ?? 0),
      messages: Number(r?.messages ?? 0),
      questions: Number(r?.questions ?? 0),
      offers: Number(r?.offers ?? 0),
    };
    const list = out.get(l.seller_id as string) ?? [];
    list.push({ title: l.title as string, url: `${SITE}/listing/${l.slug}`, verified: !!l.is_verified, n, tip: reportTip(n, !!l.is_verified) });
    out.set(l.seller_id as string, list);
  }
  for (const list of out.values()) list.sort((a, b) => b.n.views - a.n.views);
  return out;
}

export async function sendSellerReports(admin: AdminClient, nowDate = new Date()) {
  const period = reportPeriod(nowDate);
  if (!period) return { sent: 0 };
  const prev = new Date(Date.parse(period.from) - 86_400_000).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

  const [{ data: live }, { data: done }] = await Promise.all([
    admin.from("listings").select("seller_id").eq("status", "published"),
    admin.from("seller_report_deliveries").select("user_id").eq("month", period.month),
  ]);
  const doneIds = new Set((done ?? []).map((d) => d.user_id as string));
  const sellers = [...new Set((live ?? []).map((l) => l.seller_id as string))].filter((id) => !doneIds.has(id));
  if (!sellers.length) return { sent: 0 };
  const people = await allowedPeople(admin, sellers);
  const due = sellers.filter((id) => people.has(id)).slice(0, MAX_REPORTS_PER_RUN);
  // People who may not get marketing are recorded as handled, so they're not looked at again this month.
  const notAllowed = sellers.filter((id) => !people.has(id));
  if (notAllowed.length) await admin.from("seller_report_deliveries").upsert(notAllowed.map((user_id) => ({ month: period.month, user_id })), { onConflict: "month,user_id", ignoreDuplicates: true });
  if (!due.length) return { sent: 0 };

  const { data: claimed } = await admin
    .from("seller_report_deliveries")
    .upsert(due.map((user_id) => ({ month: period.month, user_id })), { onConflict: "month,user_id", ignoreDuplicates: true })
    .select("user_id");
  const claimedIds = new Set((claimed ?? []).map((c) => c.user_id as string));
  const reports = await buildSellerReports(admin, [...claimedIds], period);

  const batch: (BatchEmail & { userId: string })[] = [];
  for (const id of claimedIds) {
    const p = people.get(id)!;
    const listings = reports.get(id);
    if (!listings?.length) continue;
    const { unsub, headers } = unsubHeaders(id);
    const m = { name: p.name, monthLabel: period.label, prevLabel: prev, listings, unsubscribeUrl: unsub };
    batch.push({ userId: id, to: p.email, subject: sellerReportSubject(m), html: renderSellerReportEmail(m), headers });
  }
  if (!batch.length) return { sent: 0 };
  const res = await sendEmailBatch(batch.map(({ to, subject, html, headers }) => ({ to, subject, html, headers })));
  if (res.failed.length) {
    const failedIds = batch.filter((b) => res.failed.includes(b.to)).map((b) => b.userId);
    if (failedIds.length) await admin.from("seller_report_deliveries").delete().eq("month", period.month).in("user_id", failedIds);
  }
  return { sent: res.sent.length, failed: res.failed.length };
}
