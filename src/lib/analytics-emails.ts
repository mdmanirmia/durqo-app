import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc, shell } from "@/lib/listing-action-email";
import { fmtUSD } from "@/lib/format";
import { unsubscribeUrl } from "@/lib/new-listing-alerts";
import { DURQO_POSTAL_FOOTER } from "@/lib/marketing-consent";
import { ANALYTICS_TZ_LABEL, fmtDuration, type ActivityKey, type PageStat, fromTzYMD, loadActivityCounts, loadPages, loadUserStats, pageLabel, tzParts, ymd, type Range } from "@/lib/user-analytics";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;
const SITE = "https://www.durqo.com";

// Dec 20, 2026: Admin > Analytics emails.
// 1) "We miss you" to users who haven't been back (sent by the admin).
// 2) A daily summary for the admin at 8:00 in the morning, Newfoundland time.

function firstName(name: string | null | undefined) {
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

export async function sendWinbackEmail(
  admin: AdminClient,
  user: { id: string; email: string; full_name: string | null; role: string },
  latest: { title: string; slug: string | null; price: number | null }[]
) {
  const isSeller = user.role === "seller";
  const unsub = unsubscribeUrl(user.id);
  const list = latest
    .map(
      (l) => `<tr><td style="padding:10px 0;border-top:1px solid #EEF2F7">
        <a href="${SITE}/listing/${esc(l.slug ?? "")}" style="font-size:14px;font-weight:700;color:#0F172A;text-decoration:none">${esc(l.title)}</a>
        ${l.price ? `<div style="font-size:13px;color:#047857;font-weight:700;margin-top:2px">${esc(fmtUSD(l.price))}</div>` : ""}
      </td></tr>`
    )
    .join("");
  const body = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="background:#0B1324;padding:26px 28px">
        <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">We miss you</span>
        <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff">It&rsquo;s been a while, ${esc(firstName(user.full_name))}</div>
      </td></tr>
      <tr><td style="padding:24px 28px 6px;font-size:14px;line-height:22px;color:#334155">
        <p style="margin:0 0 12px">You haven&rsquo;t visited Durqo for a while, so here&rsquo;s a quick look at what&rsquo;s been listed recently.</p>
        ${list ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list}</table>` : ""}
      </td></tr>
      <tr><td align="center" style="padding:18px 28px 8px">
        <a href="${SITE}/buy" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Browse the marketplace</a>
      </td></tr>
      ${
        isSeller
          ? `<tr><td align="center" style="padding:0 28px 8px;font-size:13px;color:#334155">Selling? <a href="${SITE}/dashboard/seller/listings/new" style="color:#047857;font-weight:700;text-decoration:none">List your business</a></td></tr>`
          : ""
      }
      <tr><td style="padding:16px 28px 26px">
        <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Questions? Just reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
      </td></tr>
    </table>`;
  const res = await sendEmail(
    user.email,
    "New businesses on Durqo since your last visit",
    shell({
      tag: "We miss you",
      body,
      // Step 1 (CASL): who sent it, where, and a one-click unsubscribe.
      footer: `You have a Durqo account. <a href="${unsub}" style="color:#94A3B8;text-decoration:underline">Unsubscribe</a><br/><div style="margin-top:8px">${DURQO_POSTAL_FOOTER}</div>`,
    }),
    ADMIN_EMAIL,
    { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
  );
  return res.sent;
}

export async function latestListings(admin: AdminClient) {
  const { data } = await admin
    .from("listings")
    .select("title, slug, price")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(3);
  return (data ?? []) as { title: string; slug: string | null; price: number | null }[];
}

/** Yesterday in Newfoundland time. */
export function yesterdayRange(now = new Date()): Range & { day: string } {
  const p = tzParts(now);
  const to = fromTzYMD(p.y, p.m, p.day);
  const from = fromTzYMD(p.y, p.m, p.day - 1);
  const day = ymd(from);
  return { key: "custom", label: day, from, to, bucket: "day", fromInput: day, toInput: day, day };
}

export type SummaryData = {
  day: string;
  newUsers: number;
  verified: number;
  activeUsers: number;
  logins: number;
  secs: number;
  pv: number;
  activity: Record<ActivityKey, number>;
  top: { name: string; active_seconds: number; logins: number }[];
  businesses: { title: string; href: string; views: number; people: number; members: string }[];
  pages: PageStat[];
  sources: [string, number][];
};

export function renderDailySummary(d: SummaryData) {
  const tile = (label: string, value: string) =>
    `<td width="33%" style="padding:6px"><div style="background:#F8FAFC;border:1px solid #EEF2F7;border-radius:12px;padding:12px">
      <div style="font-size:20px;font-weight:800;color:#0B1324">${value}</div>
      <div style="font-size:11px;color:#64748B;text-transform:uppercase;letter-spacing:.04em;margin-top:2px">${label}</div></div></td>`;
  const rows = (items: [string, string][]) =>
    items.map(([a, b]) => `<tr><td style="padding:7px 0;border-top:1px solid #EEF2F7;font-size:13px;color:#0F172A">${a}</td><td style="padding:7px 0;border-top:1px solid #EEF2F7;font-size:13px;color:#334155;text-align:right;white-space:nowrap">${b}</td></tr>`).join("");
  const dateLabel = new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  const body = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="background:#0B1324;padding:24px 28px">
        <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">Daily summary</span>
        <div style="margin-top:12px;font-size:21px;font-weight:800;color:#ffffff">${esc(dateLabel)}</div>
        <div style="margin-top:4px;font-size:13px;color:#94A3B8">Signed-in users, ${ANALYTICS_TZ_LABEL}. Admins not counted.</div>
      </td></tr>
      <tr><td style="padding:18px 22px 4px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>${tile("New accounts", String(d.newUsers))}${tile("Verified", String(d.verified))}${tile("Active users", String(d.activeUsers))}</tr>
          <tr>${tile("Logins", String(d.logins))}${tile("Time active", fmtDuration(d.secs))}${tile("Page views", String(d.pv))}</tr>
        </table>
      </td></tr>
      <tr><td style="padding:14px 28px 0">
        <div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">What happened</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows([
          ["Messages sent", String(d.activity.messages)],
          ["Listings created", String(d.activity.listings)],
          ["Listings viewed", String(d.activity.listing_views)],
          ["Added to wishlist / cart", `${d.activity.wishlists} / ${d.activity.cart_items}`],
          ["Comments", String(d.activity.comments)],
          ["Orders placed", String(d.activity.orders)],
        ])}</table>
      </td></tr>
      ${
        d.top.length
          ? `<tr><td style="padding:18px 28px 0"><div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">Most active users</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows(
          d.top.map((s) => [esc(s.name), `${fmtDuration(s.active_seconds)} · ${s.logins} login${s.logins === 1 ? "" : "s"}`])
        )}</table></td></tr>`
          : ""
      }
      <tr><td style="padding:18px 28px 0">
        <div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:2px">Businesses viewed</div>
        <div style="font-size:12px;color:#64748B;margin-bottom:4px">All visitors, signed in or not. Names are signed-in viewers.</div>
        ${
          d.businesses.length
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${d.businesses
                .map(
                  (b) => `<tr><td style="padding:8px 0;border-top:1px solid #EEF2F7">
                <a href="${b.href}" style="font-size:13px;font-weight:700;color:#0F172A;text-decoration:none">${esc(b.title)}</a>
                ${b.members ? `<div style="font-size:12px;color:#64748B;margin-top:2px">${esc(b.members)}</div>` : ""}
              </td><td style="padding:8px 0;border-top:1px solid #EEF2F7;font-size:13px;color:#334155;text-align:right;white-space:nowrap;vertical-align:top"><b style="color:#0B1324">${b.views}</b> view${b.views === 1 ? "" : "s"}<div style="font-size:11px;color:#94A3B8">${b.people} ${b.people === 1 ? "person" : "people"}</div></td></tr>`
                )
                .join("")}</table>`
            : `<div style="font-size:13px;color:#94A3B8;padding:6px 0">No listing views yesterday.</div>`
        }
      </td></tr>
      <tr><td style="padding:18px 28px 0">
        <div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:2px">Pages visited</div>
        <div style="font-size:12px;color:#64748B;margin-bottom:4px">Signed-in users, by time spent.</div>
        ${
          d.pages.length
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${d.pages
                .slice(0, 12)
                .map(
                  (p) => `<tr><td style="padding:8px 0;border-top:1px solid #EEF2F7">
                <a href="${SITE}${esc(p.path)}" style="font-size:13px;font-weight:700;color:#0F172A;text-decoration:none">${esc(pageLabel(p.path))}</a>
                <div style="font-size:11px;color:#94A3B8;margin-top:1px">${esc(p.path)}</div>
              </td><td style="padding:8px 0;border-top:1px solid #EEF2F7;font-size:13px;color:#334155;text-align:right;white-space:nowrap;vertical-align:top"><b style="color:#0B1324">${fmtDuration(p.active_seconds)}</b><div style="font-size:11px;color:#94A3B8">${p.views} view${p.views === 1 ? "" : "s"} · ${p.users} user${p.users === 1 ? "" : "s"}</div></td></tr>`
                )
                .join("")}</table>`
            : `<div style="font-size:13px;color:#94A3B8;padding:6px 0">No page visits recorded yesterday.</div>`
        }
      </td></tr>
      ${
        d.sources.length
          ? `<tr><td style="padding:18px 28px 0"><div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">Where new accounts came from</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows(d.sources.map(([s, n]) => [esc(s), String(n)]))}</table></td></tr>`
          : ""
      }
      <tr><td align="center" style="padding:22px 28px 26px">
        <a href="${SITE}/dashboard/admin/analytics?range=custom&from=${d.day}&to=${d.day}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:12px">Open Analytics</a>
      </td></tr>
    </table>`;
  return body;
}

export async function sendDailySummary(admin: AdminClient, opts: { force?: boolean } = {}) {
  const r = yesterdayRange();
  if (!opts.force) {
    // The cron runs every hour; send only in the 8 o'clock hour, Newfoundland time.
    if (tzParts(new Date()).hour !== 8) return { sent: false, reason: "not 8am" };
    const { error } = await admin.from("analytics_daily_summaries").insert({ day: r.day });
    if (error) return { sent: false, reason: "already sent" };
  }
  const [stats, pages, profilesRes, signupsRes] = await Promise.all([
    loadUserStats(admin, r),
    loadPages(admin, r),
    admin.from("profiles").select("id, full_name, role"),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  const profiles = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
  const adminIds = [...profiles.values()].filter((p) => p.role === "admin").map((p) => p.id);
  const activity = await loadActivityCounts(admin, r, { excludeIds: adminIds });
  const users = signupsRes.data?.users ?? [];
  const newUsers = users.filter((u) => u.created_at >= r.from.toISOString() && u.created_at < r.to.toISOString() && profiles.get(u.id)?.role !== "admin");
  const verified = newUsers.filter((u) => u.email_confirmed_at).length;
  const { data: acq } = newUsers.length
    ? await admin.from("user_acquisition").select("source").in("user_id", newUsers.map((u) => u.id))
    : { data: [] };
  const srcCount = new Map<string, number>();
  for (const a of acq ?? []) srcCount.set(a.source, (srcCount.get(a.source) ?? 0) + 1);

  // Dec 20, 2026 ("email summary te kon kon business and page visit kora
  // hoiche oita o add korte paro"): businesses (listings) viewed yesterday by
  // anyone, signed in or not, plus who the signed-in viewers were.
  const { data: lv } = await admin
    .from("listing_views")
    .select("listing_id, viewer_id, visitor_key")
    .gte("viewed_at", r.from.toISOString())
    .lt("viewed_at", r.to.toISOString())
    .limit(20000);
  const byListing = new Map<string, { views: number; people: Set<string>; members: Set<string> }>();
  for (const v of lv ?? []) {
    if (v.viewer_id && adminIds.includes(v.viewer_id)) continue;
    const e = byListing.get(v.listing_id) ?? { views: 0, people: new Set<string>(), members: new Set<string>() };
    e.views++;
    e.people.add(v.viewer_id ?? v.visitor_key ?? `anon-${e.views}`);
    if (v.viewer_id) e.members.add(v.viewer_id);
    byListing.set(v.listing_id, e);
  }
  const topListingIds = [...byListing.entries()].sort((a, b) => b[1].views - a[1].views).slice(0, 10).map(([id]) => id);
  const { data: lrows } = topListingIds.length ? await admin.from("listings").select("id, title, slug").in("id", topListingIds) : { data: [] };
  const L = new Map((lrows ?? []).map((l) => [l.id, l]));

  const logins = stats.reduce((a, s) => a + s.logins, 0);
  const secs = stats.reduce((a, s) => a + s.active_seconds, 0);
  const pv = stats.reduce((a, s) => a + s.page_views, 0);
  const top = [...stats].sort((a, b) => b.active_seconds - a.active_seconds || b.logins - a.logins).slice(0, 5);
  const emails = new Map(users.map((u) => [u.id, u.email ?? ""]));
  const nameOf = (id: string) => profiles.get(id)?.full_name?.trim() || emails.get(id) || "User";
  const businesses = topListingIds.map((id) => {
    const e = byListing.get(id)!;
    const l = L.get(id);
    const members = [...e.members].map(nameOf);
    return {
      title: l?.title ?? "A listing",
      href: l?.slug ? `${SITE}/listing/${l.slug}` : `${SITE}/buy`,
      views: e.views,
      people: e.people.size,
      members: members.slice(0, 3).join(", ") + (members.length > 3 ? ` +${members.length - 3}` : ""),
    };
  });

  const html = renderDailySummary({
    day: r.day,
    newUsers: newUsers.length,
    verified,
    activeUsers: stats.length,
    logins,
    secs,
    pv,
    activity,
    top: top.map((t) => ({ name: nameOf(t.user_id), active_seconds: t.active_seconds, logins: t.logins })),
    businesses,
    pages,
    sources: [...srcCount.entries()].sort((a, b) => b[1] - a[1]),
  });
  const res = await sendEmail(
    ADMIN_EMAIL,
    `Durqo daily summary: ${stats.length} active, ${newUsers.length} new (${r.day})`,
    shell({ tag: "Daily summary", body: html, footer: `Sent every morning at 8:00 ${ANALYTICS_TZ_LABEL}. Durqo &middot; <a href="${SITE}" style="color:#94A3B8">durqo.com</a>` })
  );
  if (!res.sent && !opts.force) await admin.from("analytics_daily_summaries").delete().eq("day", r.day);
  return { sent: res.sent };
}
