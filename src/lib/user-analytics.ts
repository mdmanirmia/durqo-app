import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

// Dec 20, 2026: Admin > Analytics. Date ranges, data loading and formatting.
// Days are counted in Newfoundland time (see ANALYTICS_TZ).

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 20, 2026 ("Canada NL time hobe"): everything is in Newfoundland time
// (America/St_Johns: UTC-3:30, UTC-2:30 in summer).
export const ANALYTICS_TZ = "America/St_Johns";
export const ANALYTICS_TZ_LABEL = "Newfoundland time";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: ANALYTICS_TZ,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  weekday: "short",
  hourCycle: "h23",
});
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Calendar parts of `d` in Newfoundland. */
export function tzParts(d: Date) {
  const o: Record<string, string> = {};
  for (const p of partsFmt.formatToParts(d)) o[p.type] = p.value;
  return {
    y: Number(o.year),
    m: Number(o.month) - 1,
    day: Number(o.day),
    hour: Number(o.hour),
    minute: Number(o.minute),
    second: Number(o.second),
    dow: WD[o.weekday] ?? 0,
  };
}
function offsetMs(d: Date) {
  const p = tzParts(d);
  return Date.UTC(p.y, p.m, p.day, p.hour, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000;
}
/** The instant of local midnight (Newfoundland) on y-m-day (month/day may overflow). */
export function fromTzYMD(y: number, m: number, day: number) {
  const guess = Date.UTC(y, m, day);
  let t = guess - offsetMs(new Date(guess));
  t = guess - offsetMs(new Date(t));
  return new Date(t);
}
/** Local midnight (Newfoundland) of the day containing `d`. */
export function tzStart(d: Date) {
  const p = tzParts(d);
  return fromTzYMD(p.y, p.m, p.day);
}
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
  fromInput: string; // yyyy-mm-dd (Newfoundland)
  toInput: string; // yyyy-mm-dd (Newfoundland), inclusive
};

export function ymd(d: Date) {
  const { y, m, day } = tzParts(d);
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function parseYMD(s: string | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  return fromTzYMD(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function resolveRange(params: { range?: string; from?: string; to?: string }, now = new Date()): Range {
  const key = (RANGE_OPTIONS.find((o) => o.key === params.range)?.key ?? "30d") as RangeKey;
  const today = tzStart(now);
  const tomorrow = fromTzYMD(tzParts(now).y, tzParts(now).m, tzParts(now).day + 1);
  const { y, m, dow } = tzParts(now);
  let from = today;
  let to = tomorrow;
  switch (key) {
    case "today":
      break;
    case "week": // weeks start on Sunday in Canada
      from = fromTzYMD(y, m, tzParts(now).day - dow);
      break;
    case "month":
      from = fromTzYMD(y, m, 1);
      break;
    case "7d":
      from = fromTzYMD(y, m, tzParts(now).day - 6);
      break;
    case "15d":
      from = fromTzYMD(y, m, tzParts(now).day - 14);
      break;
    case "30d":
      from = fromTzYMD(y, m, tzParts(now).day - 29);
      break;
    case "6m":
      from = fromTzYMD(y, m - 6, tzParts(now).day + 1);
      break;
    case "this_year":
      from = fromTzYMD(y, 0, 1);
      break;
    case "last_year":
      from = fromTzYMD(y - 1, 0, 1);
      to = fromTzYMD(y, 0, 1);
      break;
    case "custom": {
      const f = parseYMD(params.from);
      const t = parseYMD(params.to);
      from = f ?? fromTzYMD(tzParts(now).y, tzParts(now).m, tzParts(now).day - 29);
      to = t ? fromTzYMD(tzParts(t).y, tzParts(t).m, tzParts(t).day + 1) : tomorrow;
      if (to <= from) to = fromTzYMD(tzParts(from).y, tzParts(from).m, tzParts(from).day + 1);
      break;
    }
  }
  const days = (to.getTime() - from.getTime()) / DAY;
  const bucket = days <= 45 ? "day" : days <= 200 ? "week" : "month";
  const label =
    key === "custom"
      ? `${fmtDate(from)} – ${fmtDate(new Date(to.getTime() - 1))}`
      : (RANGE_OPTIONS.find((o) => o.key === key)?.label ?? "");
  return { key, label, from, to, bucket, fromInput: ymd(from), toInput: ymd(new Date(to.getTime() - 1)) };
}

export function rangeQuery(r: Range) {
  return r.key === "custom" ? `range=custom&from=${r.fromInput}&to=${r.toInput}` : `range=${r.key}`;
}

/** Every bucket start (yyyy-mm-dd, Newfoundland) in the range, so empty days show as zero. */
export function bucketKeys(r: Range) {
  const out: string[] = [];
  let { y, m, day } = tzParts(r.from);
  if (r.bucket === "week") {
    // Postgres date_trunc('week') starts on Monday.
    const dow = tzParts(r.from).dow;
    const back = (dow + 6) % 7;
    const d = fromTzYMD(y, m, day - back);
    ({ y, m, day } = tzParts(d));
  } else if (r.bucket === "month") {
    day = 1;
  }
  let cur = fromTzYMD(y, m, day);
  while (cur < r.to && out.length < 400) {
    out.push(ymd(cur));
    const p = tzParts(cur);
    cur =
      r.bucket === "day"
        ? fromTzYMD(p.y, p.m, p.day + 1)
        : r.bucket === "week"
          ? fromTzYMD(p.y, p.m, p.day + 7)
          : fromTzYMD(p.y, p.m + 1, 1);
  }
  return out;
}

export function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "America/St_Johns" });
}
export function fmtDateTime(d: Date | string) {
  return new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/St_Johns",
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
    "/buy": "Marketplace",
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
  if (parts[0] === "buy" && parts[1]) return `Marketplace · ${parts[1].replace(/-/g, " ")}`;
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

// ---- Dec 20, 2026: extras (online now, hours, funnel, returning, sources,
// devices, searches, inactive users) ----

const rpc = async <T,>(admin: AdminClient, fn: string, args: Record<string, unknown>): Promise<T[]> => {
  const { data, error } = await admin.rpc(fn, args);
  if (error) console.error(`[analytics] ${fn}:`, error.message);
  return (data ?? []) as T[];
};
const span = (r: Range) => ({ p_from: r.from.toISOString(), p_to: r.to.toISOString() });

export type OnlineUser = { user_id: string; path: string; last_seen_at: string; device: string | null };
export async function loadOnline(admin: AdminClient, minutes = 30): Promise<OnlineUser[]> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { data } = await admin
    .from("user_page_views")
    .select("user_id, path, last_seen_at, started_at, device")
    .or(`last_seen_at.gte.${since},started_at.gte.${since}`)
    .order("last_seen_at", { ascending: false })
    .limit(300);
  const seen = new Set<string>();
  const out: OnlineUser[] = [];
  for (const r of data ?? []) {
    if (seen.has(r.user_id)) continue;
    seen.add(r.user_id);
    const last = r.last_seen_at > r.started_at ? r.last_seen_at : r.started_at;
    out.push({ user_id: r.user_id, path: r.path, last_seen_at: last, device: r.device });
  }
  return out;
}

export type HeatCell = { dow: number; hour: number; users: number };
export async function loadHeatmap(admin: AdminClient, r: Range) {
  return (await rpc<HeatCell>(admin, "analytics_heatmap", span(r))).map((c) => ({ dow: num(c.dow), hour: num(c.hour), users: num(c.users) }));
}

export type Funnel = { signed_up: number; verified: number; logged_in: number; viewed_listing: number; engaged: number; ordered: number; paid: number };
export async function loadFunnel(admin: AdminClient, r: Range): Promise<Funnel> {
  const row = (await rpc<Funnel>(admin, "analytics_funnel", span(r)))[0];
  return {
    signed_up: num(row?.signed_up),
    verified: num(row?.verified),
    logged_in: num(row?.logged_in),
    viewed_listing: num(row?.viewed_listing),
    engaged: num(row?.engaged),
    ordered: num(row?.ordered),
    paid: num(row?.paid),
  };
}

export type Returning = { active: number; new_users: number; returning_users: number; multi_day: number };
export async function loadReturning(admin: AdminClient, r: Range): Promise<Returning> {
  const row = (await rpc<Returning>(admin, "analytics_returning", span(r)))[0];
  return { active: num(row?.active), new_users: num(row?.new_users), returning_users: num(row?.returning_users), multi_day: num(row?.multi_day) };
}

export type DeviceRow = { device: string; browser: string; in_app: string; visits: number; users: number };
export async function loadDevices(admin: AdminClient, r: Range) {
  return (await rpc<DeviceRow>(admin, "analytics_devices", span(r))).map((d) => ({ ...d, visits: num(d.visits), users: num(d.users) }));
}

export type SourceRow = { kind: "visits" | "signups"; source: string; n: number };
export async function loadSources(admin: AdminClient, r: Range) {
  return (await rpc<SourceRow>(admin, "analytics_sources", span(r))).map((s) => ({ ...s, n: num(s.n) }));
}

export type Searches = { terms: { label: string; n: number }[]; filters: { label: string; n: number }[]; total: number };
export async function loadSearches(admin: AdminClient, r: Range, categoryName: (id: string) => string | undefined): Promise<Searches> {
  const { data } = await admin
    .from("user_page_views")
    .select("query, user_id")
    .like("path", "/buy%")
    .not("query", "is", null)
    .gte("started_at", r.from.toISOString())
    .lt("started_at", r.to.toISOString())
    .limit(5000);
  const terms = new Map<string, Set<string>>();
  const filters = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, u: string) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)!.add(u);
  };
  let total = 0;
  for (const row of data ?? []) {
    const sp = new URLSearchParams(row.query ?? "");
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    if (q) {
      add(terms, q.slice(0, 60), row.user_id);
      total++;
    }
    for (const id of (sp.get("category") ?? "").split(",").filter(Boolean)) add(filters, `Category: ${categoryName(id) ?? id}`, row.user_id);
    if (sp.get("priceMin") || sp.get("priceMax"))
      add(filters, `Price: ${sp.get("priceMin") ? `$${sp.get("priceMin")}` : "any"} – ${sp.get("priceMax") ? `$${sp.get("priceMax")}` : "any"}`, row.user_id);
    if (sp.get("income")) add(filters, sp.get("income") === "yes" ? "Has income" : "No income", row.user_id);
    if (sp.get("ageMin") || sp.get("ageMax")) add(filters, "Business age filter", row.user_id);
    if (sp.get("status") === "sold") add(filters, "Showing sold listings", row.user_id);
    if (sp.get("sort")) add(filters, `Sort: ${sp.get("sort")!.replace(/[-_]/g, " ")}`, row.user_id);
  }
  const top = (m: Map<string, Set<string>>) =>
    [...m.entries()]
      .map(([label, s]) => ({ label, n: s.size }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 12);
  return { terms: top(terms), filters: top(filters), total };
}

export type InactiveUser = {
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
  created_at: string;
  last_active: string | null;
  last_emailed: string | null;
};
export async function loadInactive(admin: AdminClient, days: number) {
  return rpc<InactiveUser>(admin, "analytics_inactive", { p_days: days });
}

export function sourceLabel(s: string) {
  return s === "Direct" ? "Direct / typed in" : s;
}
