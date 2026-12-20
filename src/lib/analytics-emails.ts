import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc, shell } from "@/lib/listing-action-email";
import { fmtUSD } from "@/lib/format";
import { ANALYTICS_TZ_LABEL, fmtDuration, fromTzYMD, loadActivityCounts, loadPages, loadUserStats, pageLabel, tzParts, ymd, type Range } from "@/lib/user-analytics";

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
  user: { email: string; full_name: string | null; role: string },
  latest: { title: string; slug: string | null; price: number | null }[]
) {
  const isSeller = user.role === "seller";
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
    shell({ tag: "We miss you", body, footer: `You have a Durqo account. Durqo &middot; <a href="${SITE}" style="color:#94A3B8">durqo.com</a>` }),
    ADMIN_EMAIL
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

  const logins = stats.reduce((a, s) => a + s.logins, 0);
  const secs = stats.reduce((a, s) => a + s.active_seconds, 0);
  const pv = stats.reduce((a, s) => a + s.page_views, 0);
  const top = [...stats].sort((a, b) => b.active_seconds - a.active_seconds || b.logins - a.logins).slice(0, 5);
  const emails = new Map(users.map((u) => [u.id, u.email ?? ""]));

  const tile = (label: string, value: string) =>
    `<td width="33%" style="padding:6px"><div style="background:#F8FAFC;border:1px solid #EEF2F7;border-radius:12px;padding:12px">
      <div style="font-size:20px;font-weight:800;color:#0B1324">${value}</div>
      <div style="font-size:11px;color:#64748B;text-transform:uppercase;letter-spacing:.04em;margin-top:2px">${label}</div></div></td>`;
  const rows = (items: [string, string][]) =>
    items.map(([a, b]) => `<tr><td style="padding:7px 0;border-top:1px solid #EEF2F7;font-size:13px;color:#0F172A">${a}</td><td style="padding:7px 0;border-top:1px solid #EEF2F7;font-size:13px;color:#334155;text-align:right;white-space:nowrap">${b}</td></tr>`).join("");
  const dateLabel = new Date(`${r.day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  const body = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="background:#0B1324;padding:24px 28px">
        <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">Daily summary</span>
        <div style="margin-top:12px;font-size:21px;font-weight:800;color:#ffffff">${esc(dateLabel)}</div>
        <div style="margin-top:4px;font-size:13px;color:#94A3B8">Signed-in users, ${ANALYTICS_TZ_LABEL}. Admins not counted.</div>
      </td></tr>
      <tr><td style="padding:18px 22px 4px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>${tile("New accounts", String(newUsers.length))}${tile("Verified", String(verified))}${tile("Active users", String(stats.length))}</tr>
          <tr>${tile("Logins", String(logins))}${tile("Time active", fmtDuration(secs))}${tile("Page views", String(pv))}</tr>
        </table>
      </td></tr>
      <tr><td style="padding:14px 28px 0">
        <div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">What happened</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows([
          ["Messages sent", String(activity.messages)],
          ["Listings created", String(activity.listings)],
          ["Listings viewed", String(activity.listing_views)],
          ["Added to wishlist / cart", `${activity.wishlists} / ${activity.cart_items}`],
          ["Comments", String(activity.comments)],
          ["Orders placed", String(activity.orders)],
        ])}</table>
      </td></tr>
      ${
        top.length
          ? `<tr><td style="padding:18px 28px 0"><div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">Most active users</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows(
          top.map((s) => [esc(profiles.get(s.user_id)?.full_name?.trim() || emails.get(s.user_id) || "User"), `${fmtDuration(s.active_seconds)} · ${s.logins} login${s.logins === 1 ? "" : "s"}`])
        )}</table></td></tr>`
          : ""
      }
      ${
        pages.length
          ? `<tr><td style="padding:18px 28px 0"><div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">Top pages</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows(pages.slice(0, 5).map((p) => [esc(pageLabel(p.path)), `${fmtDuration(p.active_seconds)} · ${p.views} views`]))}</table></td></tr>`
          : ""
      }
      ${
        srcCount.size
          ? `<tr><td style="padding:18px 28px 0"><div style="font-size:14px;font-weight:800;color:#0B1324;margin-bottom:4px">Where new accounts came from</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows([...srcCount.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => [esc(s), String(n)]))}</table></td></tr>`
          : ""
      }
      <tr><td align="center" style="padding:22px 28px 26px">
        <a href="${SITE}/dashboard/admin/analytics?range=custom&from=${r.day}&to=${r.day}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:12px">Open Analytics</a>
      </td></tr>
    </table>`;
  const res = await sendEmail(
    ADMIN_EMAIL,
    `Durqo daily summary: ${stats.length} active, ${newUsers.length} new (${r.day})`,
    shell({ tag: "Daily summary", body, footer: `Sent every morning at 8:00 ${ANALYTICS_TZ_LABEL}. Durqo &middot; <a href="${SITE}" style="color:#94A3B8">durqo.com</a>` })
  );
  if (!res.sent && !opts.force) await admin.from("analytics_daily_summaries").delete().eq("day", r.day);
  return { sent: res.sent };
}
