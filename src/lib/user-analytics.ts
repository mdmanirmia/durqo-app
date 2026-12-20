import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

// Dec 20, 2026: Admin > Analytics. Date ranges, data loading and formatting.
// Days are counted in Bangladesh time (UTC+6, no daylight saving), where
// almost all Durqo users are.

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const TZ_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

export const RANGE_OPTIONS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "7d", label: "Last 7 days" },
  { key: "15d", label: "Last 15 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "6m", label: "Last 6 months" },
  { key: "this_year", label: "This year" },
  { key: "last_year", label: "Last year" },
  { key: "custom", label: "Custom" },
] as const;
export type RangeKey = (typeof RANGE_OPTIONS)[number]["key"];

export type Range = {
  key: RangeKey;
  label: string;
  from: Date;
  to: Date; // exclusive
  bucket: "day" | "week" | "month";
  fromInput: string; // yyyy-mm-dd (Dhaka)
  toInput: string; // yyyy-mm-dd (Dhaka), inclusive
};

/** Midnight in Dhaka for the Dhaka calendar date containing `d`. */
function dhakaStart(d: Date) {
  const local = new Date(d.getTime() + TZ_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - TZ_OFFSET_MS);
}
function dhakaParts(d: Date) {
  const local = new Date(d.getTime() + TZ_OFFSET_MS);
  return { y: local.getUTCFullYear(), m: local.getUTCMonth(), day: local.getUTCDate(), dow: local.getUTCDay() };
}
function fromDhakaYMD(y: number, m: number, day: number) {
  return new Date(Date.UTC(y, m, day) - TZ_OFFSET_MS);
}
function ymd(d: Date) {
  const { y, m, day } = dhakaParts(d);
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function parseYMD(s: string | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  return fromDhakaYMD(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function resolveRange(params: { range?: string; from?: string; to?: string }, now = new Date()): Range {
  const key = (RANGE_OPTIONS.find((o) => o.key === params.range)?.key ?? "30d") as RangeKey;
  const today = dhakaStart(now);
  const tomorrow = new Date(today.getTime() + DAY);
  const { y, m, dow } = dhakaParts(now);
  let from = today;
  let to = tomorrow;
  switch (key) {
    case "today":
      break;
    case "week": // weeks start on Saturday in Bangladesh
      from = new Date(today.getTime() - ((dow + 1) % 7) * DAY);
      break;
    case "month":
      from = fromDhakaYMD(y, m, 1);
      break;
    case "7d":
      from = new Date(tomorrow.getTime() - 7 * DAY);
      break;
    case "15d":
      from = new Date(tomorrow.getTime() - 15 * DAY);
      break;
    case "30d":
      from = new Date(tomorrow.getTime() - 30 * DAY);
      break;
    case "6m":
      from = fromDhakaYMD(y, m - 6, dhakaParts(now).day + 1);
      break;
    case "this_year":
      from = fromDhakaYMD(y, 0, 1);
      break;
    case "last_year":
      from = fromDhakaYMD(y - 1, 0, 1);
      to = fromDhakaYMD(y, 0, 1);
      break;
    case "custom": {
      const f = parseYMD(params.from);
      const t = parseYMD(params.to);
      from = f ?? new Date(tomorrow.getTime() - 30 * DAY);
      to = t ? new Date(t.getTime() + DAY) : tomorrow;
      if (to <= from) to = new Date(from.getTime() + DAY);
      break;
    }
  }
  const days = (to.getTime() - from.getTime()) / DAY;
  const bucket = days <= 45 ? "day" : days <= 200 ? "week" : "month";
  const label =
    key === "custom"
      ? `${fmtDate(from)} – ${fmtDate(new Date(to.getTime() - DAY))}`
      : (RANGE_OPTIONS.find((o) => o.key === key)?.label ?? "");
  return { key, label, from, to, bucket, fromInput: ymd(from), toInput: ymd(new Date(to.getTime() - DAY)) };
}

export function rangeQuery(r: Range) {
  return r.key === "custom" ? `range=custom&from=${r.fromInput}&to=${r.toInput}` : `range=${r.key}`;
}

/** Every bucket start (yyyy-mm-dd, Dhaka) in the range, so empty days show as zero. */
export function bucketKeys(r: Range) {
  const out: string[] = [];
  let { y, m, day } = dhakaParts(r.from);
  if (r.bucket === "week") {
    // Postgres date_trunc('week') starts on Monday.
    const dow = dhakaParts(r.from).dow;
    const back = (dow + 6) % 7;
    const d = fromDhakaYMD(y, m, day - back);
    ({ y, m, day } = dhakaParts(d));
  } else if (r.bucket === "month") {
    day = 1;
  }
  let cur = fromDhakaYMD(y, m, day);
  while (cur < r.to && out.length < 400) {
    out.push(ymd(cur));
    const p = dhakaParts(cur);
    cur =
      r.bucket === "day"
        ? fromDhakaYMD(p.y, p.m, p.day + 1)
        : r.bucket === "week"
          ? fromDhakaYMD(p.y, p.m, p.day + 7)
          : fromDhakaYMD(p.y, p.m + 1, 1);
  }
  return out;
}

export function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
}
export function fmtDateTime(d: Date | string) {
  return new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  });
}
export function fmtDuration(seconds: number) {
  const s = Math.round(seconds || 0);
  if (s < 60) return s > 0 ? `${s}s` : "0m";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Readable name for a path. */
export function pageLabel(path: string) {
  const fixed: Record<string, string> = {
    "/": "Home",
    "/marketplace": "Marketplace",
    "/login": "Log in",
    "/register": "Register",
    "/how-it-works": "How It Works",
    "/sell": "Sell a Business",
    "/about": "About",
    "/valuation": "Valuation",
    "/cart": "Cart",
    "/checkout": "Checkout",
    "/verify-email": "Verify email",
    "/dashboard/buyer": "Buyer · Overview",
    "/dashboard/seller": "Seller · My Listings",
    "/dashboard/admin": "Admin · Overview",
  };
  if (fixed[path]) return fixed[path];
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "listing" && parts[1]) return `Listing · ${parts[1].replace(/-/g, " ")}`;
  if (parts[0] === "seller" && parts[1]) return `Seller profile · ${parts[1].replace(/-/g, " ")}`;
  if (parts[0] === "dashboard" && parts[1]) {
    const area = parts[1][0].toUpperCase() + parts[1].slice(1);
    const rest = parts.slice(2).filter((p) => !/^[0-9a-f-]{20,}$/i.test(p)).map((p) => p.replace(/-/g, " "));
    return `${area} · ${rest.length ? rest.join(" › ") : "Overview"}`;
  }
  return path;
}

export type UserStat = {
  user_id: string;
  logins: number;
  visits: number;
  active_days: number;
  page_views: number;
  active_seconds: number;
  last_seen: string | null;
  top_path: string | null;
};
export type SeriesPoint = { bucket: string; active_users: number; logins: number; page_views: number; active_seconds: number };
export type PageStat = { path: string; views: number; users: number; active_seconds: number };

const num = (v: unknown) => Number(v ?? 0) || 0;

export async function loadUserStats(admin: AdminClient, r: Range): Promise<UserStat[]> {
  const { data } = await admin.rpc("analytics_users", { p_from: r.from.toISOString(), p_to: r.to.toISOString() });
  return ((data ?? []) as UserStat[]).map((u) => ({
    ...u,
    logins: num(u.logins),
    visits: num(u.visits),
    active_days: num(u.active_days),
    page_views: num(u.page_views),
    active_seconds: num(u.active_seconds),
  }));
}

export async function loadSeries(admin: AdminClient, r: Range, userId?: string): Promise<SeriesPoint[]> {
  const { data } = await admin.rpc("analytics_series", {
    p_from: r.from.toISOString(),
    p_to: r.to.toISOString(),
    p_bucket: r.bucket,
    p_user: userId ?? null,
  });
  const byKey = new Map(((data ?? []) as SeriesPoint[]).map((p) => [String(p.bucket).slice(0, 10), p]));
  return bucketKeys(r).map((k) => {
    const p = byKey.get(k);
    return {
      bucket: k,
      active_users: num(p?.active_users),
      logins: num(p?.logins),
      page_views: num(p?.page_views),
      active_seconds: num(p?.active_seconds),
    };
  });
}

export async function loadPages(admin: AdminClient, r: Range, userId?: string): Promise<PageStat[]> {
  const { data } = await admin.rpc("analytics_pages", {
    p_from: r.from.toISOString(),
    p_to: r.to.toISOString(),
    p_user: userId ?? null,
  });
  return ((data ?? []) as PageStat[]).map((p) => ({ ...p, views: num(p.views), users: num(p.users), active_seconds: num(p.active_seconds) }));
}

// Things people did on Durqo, from the existing tables.
export const ACTIVITY_KINDS = [
  { key: "messages", label: "Messages sent", table: "messages", userCol: "sender_id", timeCol: "created_at" },
  { key: "listings", label: "Listings created", table: "listings", userCol: "seller_id", timeCol: "created_at" },
  { key: "listing_views", label: "Listings viewed", table: "listing_views", userCol: "viewer_id", timeCol: "viewed_at" },
  { key: "wishlists", label: "Added to wishlist", table: "wishlists", userCol: "user_id", timeCol: "created_at" },
  { key: "cart_items", label: "Added to cart", table: "cart_items", userCol: "user_id", timeCol: "created_at" },
  { key: "comments", label: "Comments / questions", table: "comments", userCol: "author_id", timeCol: "created_at" },
  { key: "orders", label: "Orders placed", table: "orders", userCol: "buyer_id", timeCol: "created_at" },
] as const;
export type ActivityKey = (typeof ACTIVITY_KINDS)[number]["key"];

export async function loadActivityCounts(
  admin: AdminClient,
  r: Range,
  opts: { userId?: string; excludeIds?: string[] } = {}
): Promise<Record<ActivityKey, number>> {
  const entries = await Promise.all(
    ACTIVITY_KINDS.map(async (k) => {
      // Loosely typed: the table name varies per row of ACTIVITY_KINDS.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q: any = (admin as any)
        .from(k.table)
        .select(k.userCol, { count: "exact", head: true })
        .gte(k.timeCol, r.from.toISOString())
        .lt(k.timeCol, r.to.toISOString())
        .not(k.userCol, "is", null);
      if (opts.userId) q = q.eq(k.userCol, opts.userId);
      else if (opts.excludeIds?.length) q = q.not(k.userCol, "in", `(${opts.excludeIds.join(",")})`);
      const { count } = await q;
      return [k.key, count ?? 0] as const;
    })
  );
  return Object.fromEntries(entries) as Record<ActivityKey, number>;
}
