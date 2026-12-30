import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshAccessToken } from "@/lib/google-analytics";
import { lastTwelveFullMonths, pickGscSite, gscSiteMatches } from "@/lib/google-extra-connect";
import type { MonthIncome } from "@/lib/integrations/income-math";
import { notifyCheckVerified } from "@/lib/verification-notify.server";

// 28 Dec 2026 (owner): read-only readers for Google Search Console, Google
// AdSense and AdMob. Numbers are only what Google reports; nothing is
// estimated or converted by Durqo (AdSense and AdMob are asked for US dollars).

async function getJson(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = text.slice(0, 300);
    try {
      msg = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? msg;
    } catch {
      // keep the raw text
    }
    console.error("[google-extra]", res.status, url.split("?")[0], text.slice(0, 500));
    const e = new Error(msg || `Google returned ${res.status}.`) as Error & { status?: number };
    e.status = res.status;
    throw e;
  }
  return text ? JSON.parse(text) : {};
}

export async function freshAccessToken(refreshToken: string) {
  let t;
  try {
    t = await refreshAccessToken(refreshToken);
  } catch (e) {
    if (e instanceof Error && /invalid_grant/.test(e.message)) {
      throw new Error("Google access to this account has ended. Connect again to keep the numbers updating.");
    }
    throw e;
  }
  return { accessToken: t.access_token, expiresAt: new Date(Date.now() + t.expires_in * 1000).toISOString() };
}

// ---------------- Search Console ----------------

export type GscSite = { siteUrl: string; permissionLevel: string };
export type GscTopRow = { key: string; clicks: number; impressions: number; ctr: number | null; position: number | null };
/** 28 Dec 2026 (owner: "GA er moto"): one Search Console report for any range. */
export type GscReport = {
  start: string; // YYYY-MM-DD
  end: string;
  label: string;
  clicks: number;
  impressions: number;
  ctr: number | null; // percent
  position: number | null;
  daily: { date: string; clicks: number; impressions: number }[];
  topQueries: GscTopRow[];
  topPages: GscTopRow[];
  topCountries: GscTopRow[];
  topDevices: GscTopRow[];
  syncedAt: string;
};
/** 28 Dec 2026 (owner): indexed / not indexed pages. Google has no API for the
 *  site-wide Page indexing report, so Durqo asks Google about each page in the
 *  site's sitemaps (URL Inspection, read-only), up to a limit, about weekly. */
export type GscIndexing = { checked: number; indexed: number; notIndexed: number; inSitemaps: number; checkedAt: string };
/** Stored on the connection: the last 12 months up to today (refreshed daily). */
export type GscTotals = GscReport & {
  indexing?: GscIndexing | null;
  /** kept for the automatic check: "YYYY-MM" of the first and last month covered */
  from: string;
  to: string;
  byMonth: Record<string, { clicks: number; impressions: number }>;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

export async function listGscSites(accessToken: string): Promise<GscSite[]> {
  const j = (await getJson("https://www.googleapis.com/webmasters/v3/sites", accessToken)) as { siteEntry?: GscSite[] };
  return (j.siteEntry ?? []).map((s) => ({ siteUrl: s.siteUrl, permissionLevel: s.permissionLevel }));
}

export async function readGscReport(accessToken: string, siteUrl: string, start: string, end: string, label: string): Promise<GscReport> {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
  const q = (dimensions: string[], rowLimit: number) =>
    getJson(url, accessToken, { method: "POST", body: JSON.stringify({ startDate: start, endDate: end, dimensions, rowLimit, dataState: "all" }) }) as Promise<{
      rows?: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[];
    }>;
  const toTop = (rows: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[] = []): GscTopRow[] =>
    rows.map((x) => ({
      key: x.keys[0],
      clicks: Math.round(x.clicks),
      impressions: Math.round(x.impressions),
      ctr: x.impressions ? Math.round(x.ctr * 10000) / 100 : null,
      position: Number.isFinite(x.position) ? Math.round(x.position * 10) / 10 : null,
    }));
  const safe = async (dims: string[], n: number) => {
    try {
      return toTop((await q(dims, n)).rows);
    } catch {
      return []; // a missing table is shown as nothing; the totals still count
    }
  };
  const [dailyRes, topQueries, topPages, topCountries, topDevices] = await Promise.all([
    q(["date"], 25000),
    safe(["query"], 10),
    safe(["page"], 10),
    safe(["country"], 10),
    safe(["device"], 5),
  ]);
  let clicks = 0;
  let impressions = 0;
  let posWeighted = 0;
  const daily = (dailyRes.rows ?? [])
    .map((row) => {
      clicks += row.clicks;
      impressions += row.impressions;
      posWeighted += row.position * row.impressions;
      return { date: row.keys[0], clicks: Math.round(row.clicks), impressions: Math.round(row.impressions) };
    })
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    start,
    end,
    label,
    clicks: Math.round(clicks),
    impressions: Math.round(impressions),
    ctr: impressions ? Math.round((clicks / impressions) * 10000) / 100 : null,
    position: impressions ? Math.round((posWeighted / impressions) * 10) / 10 : null,
    daily,
    topQueries,
    topPages,
    topCountries,
    topDevices,
    syncedAt: new Date().toISOString(),
  };
}

/** The last 12 months up to today: what a connected listing shows first. */
export async function readGscTotals(accessToken: string, siteUrl: string, now: Date = new Date()): Promise<GscTotals> {
  const startD = new Date(now.getTime() - 365 * 86400000);
  const rep = await readGscReport(accessToken, siteUrl, iso(startD), iso(now), "Last 12 months");
  const byMonth: GscTotals["byMonth"] = {};
  for (const d of rep.daily) {
    const m = d.date.slice(0, 7);
    const cur = byMonth[m] ?? { clicks: 0, impressions: 0 };
    cur.clicks += d.clicks;
    cur.impressions += d.impressions;
    byMonth[m] = cur;
  }
  const full = lastTwelveFullMonths(now);
  return { ...rep, from: full.from, to: full.to, byMonth };
}

const INDEX_CHECK_LIMIT = 50;
const INDEX_CHECK_EVERY_DAYS = 7;

/** Page URLs from the site's sitemaps in Search Console (same host only). */
async function sitemapUrls(accessToken: string, siteUrl: string, host: string): Promise<string[]> {
  const j = (await getJson(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps`, accessToken)) as {
    sitemap?: { path: string; isSitemapsIndex?: boolean }[];
  };
  const sameHost = (u: string) => {
    try {
      const x = new URL(u);
      return x.protocol === "https:" || x.protocol === "http:" ? x.hostname.replace(/^www\./, "").endsWith(host) : false;
    } catch {
      return false;
    }
  };
  const queue = (j.sitemap ?? []).map((m) => m.path).filter(sameHost).slice(0, 10);
  const pages = new Set<string>();
  let fetched = 0;
  while (queue.length && fetched < 15 && pages.size < 5000) {
    const sm = queue.shift()!;
    fetched++;
    try {
      const r = await fetch(sm, { headers: { "User-Agent": "DurqoBot/1.0 (+https://www.durqo.com)" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const xml = (await r.text()).slice(0, 5_000_000);
      const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
      if (/<sitemapindex/i.test(xml)) queue.push(...locs.filter(sameHost));
      else for (const l of locs) if (sameHost(l)) pages.add(l);
    } catch {
      // a sitemap that can't be read is skipped
    }
  }
  return [...pages];
}

export async function readGscIndexing(accessToken: string, siteUrl: string, budgetMs = 20000): Promise<GscIndexing | null> {
  const stopAt = Date.now() + budgetMs; // never hold up the rest of the sync
  const host = (siteUrl.startsWith("sc-domain:") ? siteUrl.slice(10) : new URL(siteUrl).hostname).replace(/^www\./, "");
  const all = await sitemapUrls(accessToken, siteUrl, host);
  if (!all.length) return null;
  const sample = all.slice(0, INDEX_CHECK_LIMIT);
  let indexed = 0;
  let checked = 0;
  for (let i = 0; i < sample.length && Date.now() < stopAt; i += 10) {
    const batch = sample.slice(i, i + 10);
    const res = await Promise.all(
      batch.map(async (u) => {
        try {
          const r = (await getJson("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", accessToken, {
            method: "POST",
            body: JSON.stringify({ inspectionUrl: u, siteUrl }),
          })) as { inspectionResult?: { indexStatusResult?: { verdict?: string } } };
          const v = r.inspectionResult?.indexStatusResult?.verdict;
          return v ? (v === "PASS" ? 1 : 0) : null;
        } catch {
          return null;
        }
      })
    );
    for (const x of res) {
      if (x === null) continue;
      checked++;
      indexed += x;
    }
  }
  if (!checked) return null;
  return { checked, indexed, notIndexed: checked - indexed, inSitemaps: all.length, checkedAt: new Date().toISOString() };
}

const RENEW_DAYS = 20;

/** Refreshes one Search Console connection; fills the listing's Search Console numbers and verifies traffic. */
export async function syncGscConnection(listingId: string) {
  const admin = createAdminClient();
  if (!admin) throw new Error("Backend isn't connected yet.");
  const { data: conn } = await admin.from("listing_gsc_connections").select("refresh_token, site_url").eq("listing_id", listingId).maybeSingle();
  if (!conn?.refresh_token) throw new Error("Not connected.");
  try {
    const { accessToken, expiresAt } = await freshAccessToken(conn.refresh_token as string);
    const { data: listing } = await admin.from("listings").select("business_url").eq("id", listingId).maybeSingle();
    const sites = await listGscSites(accessToken);
    let siteUrl = conn.site_url as string | null;
    if (!siteUrl || !sites.some((s) => s.siteUrl === siteUrl)) siteUrl = pickGscSite(sites, listing?.business_url as string | null)?.siteUrl ?? null;
    if (!siteUrl) {
      await admin
        .from("listing_gsc_connections")
        .update({
          access_token: accessToken,
          token_expires_at: expiresAt,
          sites,
          status: "pending_site",
          error_message: sites.length ? "Choose which Search Console site is this business." : "This Google account has no Search Console sites.",
        })
        .eq("listing_id", listingId);
      return null;
    }
    const site = sites.find((s) => s.siteUrl === siteUrl)!;
    const totals = await readGscTotals(accessToken, siteUrl);
    // Indexed pages: about once a week (it asks Google about each page).
    const { data: prev } = await admin.from("listing_gsc_connections").select("totals, site_url").eq("listing_id", listingId).maybeSingle();
    const prevIdx = (prev?.totals as GscTotals | null)?.indexing ?? null;
    const fresh = prevIdx && prev?.site_url === siteUrl && Date.now() - new Date(prevIdx.checkedAt).getTime() < INDEX_CHECK_EVERY_DAYS * 86400000;
    totals.indexing = prevIdx; // refreshed below, after the numbers are saved
    const matches = gscSiteMatches(siteUrl, listing?.business_url as string | null);
    await admin
      .from("listing_gsc_connections")
      .update({
        access_token: accessToken,
        token_expires_at: expiresAt,
        sites,
        site_url: siteUrl,
        permission_level: site.permissionLevel,
        site_matches: matches,
        status: "active",
        error_message: null,
        last_synced_at: new Date().toISOString(),
        totals,
        broken_notified_at: null,
      })
      .eq("listing_id", listingId);
    // The listing's Search Console numbers come from the connection while it works.
    await admin.from("listing_seo_data").upsert(
      {
        listing_id: listingId,
        gsc_total_clicks: totals.clicks,
        gsc_total_impressions: totals.impressions,
        gsc_avg_ctr: totals.ctr,
        ...(totals.indexing ? { gsc_indexed_pages: totals.indexing.indexed, gsc_non_indexed_pages: totals.indexing.notIndexed } : {}),
      },
      { onConflict: "listing_id" }
    );
    if (matches && totals.clicks + totals.impressions > 0) await autoVerifyTrafficFromGsc(listingId, totals);
    if (matches && site.permissionLevel === "siteOwner") await autoVerifyOwnershipFromGsc(listingId);
    if (!fresh) {
      const idx = await readGscIndexing(accessToken, siteUrl).catch(() => null);
      if (idx) {
        totals.indexing = idx;
        await admin.from("listing_gsc_connections").update({ totals }).eq("listing_id", listingId);
        await admin
          .from("listing_seo_data")
          .upsert({ listing_id: listingId, gsc_indexed_pages: idx.indexed, gsc_non_indexed_pages: idx.notIndexed }, { onConflict: "listing_id" });
      }
    }
    revalidatePath("/listing/[slug]", "page");
    return totals;
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 300) : "Sync failed.";
    await admin.from("listing_gsc_connections").update({ status: "error", error_message: message }).eq("listing_id", listingId);
    throw err;
  }
}

/** 30 Dec 2026: when the listing's website changes, check again (without calling
 *  Google) whether the connected Search Console site matches, and verify traffic
 *  automatically when it now does. */
export async function refreshGscMatch(listingId: string): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const [{ data: g }, { data: l }] = await Promise.all([
    admin.from("listing_gsc_connections").select("status, site_url, site_matches, totals, permission_level").eq("listing_id", listingId).maybeSingle(),
    admin.from("listings").select("business_url").eq("id", listingId).maybeSingle(),
  ]);
  if (!g || g.status !== "active" || !g.site_url) return;
  const matches = gscSiteMatches(g.site_url as string, (l?.business_url as string | null) ?? null);
  if (matches !== g.site_matches) await admin.from("listing_gsc_connections").update({ site_matches: matches }).eq("listing_id", listingId);
  const totals = g.totals as GscTotals | null;
  if (matches && totals && totals.clicks + totals.impressions > 0) await autoVerifyTrafficFromGsc(listingId, totals);
  if (matches && g.permission_level === "siteOwner") await autoVerifyOwnershipFromGsc(listingId);
}

/** 30 Dec 2026 (owner: "eita system chalu kore felo"): business ownership is
 *  verified automatically when the seller's connected Search Console says they
 *  are a verified OWNER of the site ("siteOwner": they proved it to Google by
 *  DNS record, HTML file or similar) and that site matches the listing's
 *  website. Full or restricted users don't count (someone only gave them
 *  access), and neither does Google Analytics (anyone can be added as a
 *  viewer). Ownership is a one-time proof, so it is written once:
 *  - not when ownership is already verified (by any method), and
 *  - never again after an admin revoked a Search Console ownership check,
 *    so the admin's decision stands. */
export async function autoVerifyOwnershipFromGsc(listingId: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: rows } = await admin
    .from("listing_verifications")
    .select("status, method, asset_control, right_to_sell, expires_at")
    .eq("listing_id", listingId)
    .eq("check_type", "ownership");
  const now = Date.now();
  const hasCurrent = (rows ?? []).some(
    (r) => r.status === "verified" && r.asset_control && r.right_to_sell && (!r.expires_at || new Date(r.expires_at as string).getTime() > now)
  );
  const hadGsc = (rows ?? []).some((r) => r.method === "gsc_connected");
  if (hasCurrent || hadGsc) return;
  await admin.from("listing_verifications").insert({
    listing_id: listingId,
    check_type: "ownership",
    status: "verified",
    source_kind: "connected_source",
    provider: "gsc",
    method: "gsc_connected",
    asset_control: true,
    right_to_sell: true,
    public_summary: "Google Search Console shows the seller is a verified owner of this website, and the site matches the listing.",
    expires_at: null,
  });
  await notifyCheckVerified(listingId, "ownership", "gsc_connected", true);
}

async function autoVerifyTrafficFromGsc(listingId: string, totals: GscTotals) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: current } = await admin
    .from("listing_verifications")
    .select("verified_at")
    .eq("listing_id", listingId)
    .eq("check_type", "traffic")
    .eq("status", "verified")
    .eq("method", "gsc_connected")
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const age = current?.verified_at ? (Date.now() - new Date(current.verified_at as string).getTime()) / 86400000 : Infinity;
  if (age < RENEW_DAYS) return;
  await admin.from("listing_verifications").insert({
    listing_id: listingId,
    check_type: "traffic",
    status: "verified",
    source_kind: "connected_source",
    provider: "gsc",
    method: "gsc_connected",
    // 28 Dec 2026: the last 12 months up to the latest day.
    period_start: totals.start,
    period_end: totals.end,
    public_summary: "Google search clicks and impressions for the last 12 months, up to the latest day (updated daily).",
    expires_at: null,
  });
  await notifyCheckVerified(listingId, "traffic", "gsc_connected", true);
}

// ---------------- AdSense and AdMob (income) ----------------

export type AdsIncome = { currency: string; months: MonthIncome[]; label: string };

/** The 12 complete months before this one plus the current month so far (up to today). */
function adsRange(now: Date) {
  const r = lastTwelveFullMonths(now);
  return { startD: r.startD, endD: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) };
}

async function readAdsenseIncomeRaw(accessToken: string, now: Date): Promise<AdsIncome> {
  const accounts = (await getJson("https://adsense.googleapis.com/v2/accounts", accessToken)) as { accounts?: { name: string; displayName?: string }[] };
  const acc = accounts.accounts?.[0];
  if (!acc) throw new Error("This Google account has no AdSense account.");
  const r = adsRange(now);
  const q = new URLSearchParams({
    dateRange: "CUSTOM",
    "startDate.year": String(r.startD.getUTCFullYear()),
    "startDate.month": String(r.startD.getUTCMonth() + 1),
    "startDate.day": "1",
    "endDate.year": String(r.endD.getUTCFullYear()),
    "endDate.month": String(r.endD.getUTCMonth() + 1),
    "endDate.day": String(r.endD.getUTCDate()),
    metrics: "ESTIMATED_EARNINGS",
    dimensions: "MONTH",
    currencyCode: "USD",
  });
  const rep = (await getJson(`https://adsense.googleapis.com/v2/${acc.name}/reports:generate?${q.toString()}`, accessToken)) as {
    rows?: { cells: { value: string }[] }[];
  };
  const months = (rep.rows ?? [])
    .map((row) => ({ month: row.cells[0]?.value?.slice(0, 7) ?? "", amount: Math.round(Number(row.cells[1]?.value ?? 0) * 100) / 100, orders: 0 }))
    .filter((m) => /^\d{4}-\d{2}$/.test(m.month))
    .sort((a, b) => (a.month < b.month ? -1 : 1));
  return { currency: "USD", months, label: acc.displayName || acc.name.replace("accounts/", "") };
}

/** What Google granted this token (to tell "permission not given" from "no account"). */
async function tokenScopes(accessToken: string): Promise<string[]> {
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
    const j = (await r.json()) as { scope?: string };
    return (j.scope ?? "").split(/\s+/).filter(Boolean);
  } catch {
    return [];
  }
}

/** Plain words for the errors Google gives when the account has no access. */
async function friendlyAdsError(e: unknown, accessToken: string, product: "AdSense" | "AdMob", scope: string): Promise<Error> {
  const status = (e as { status?: number })?.status;
  if (status === 401 || status === 403) {
    const scopes = await tokenScopes(accessToken);
    if (!scopes.includes(scope)) return new Error(`Durqo wasn't given permission to read ${product}. Connect again and tick the ${product} box on Google's screen.`);
    return new Error(
      `Google says this Google account can't open an ${product} account. Sign in with the Google account that owns the ${product} account (the one you use at ${product === "AdMob" ? "admob.google.com" : "adsense.google.com"}).`
    );
  }
  return e instanceof Error ? e : new Error(`Couldn't read ${product}.`);
}

export async function readAdmobIncome(accessToken: string, now: Date = new Date()): Promise<AdsIncome> {
  try {
    return await readAdmobIncomeRaw(accessToken, now);
  } catch (e) {
    throw await friendlyAdsError(e, accessToken, "AdMob", "https://www.googleapis.com/auth/admob.readonly");
  }
}

export async function readAdsenseIncome(accessToken: string, now: Date = new Date()): Promise<AdsIncome> {
  try {
    return await readAdsenseIncomeRaw(accessToken, now);
  } catch (e) {
    throw await friendlyAdsError(e, accessToken, "AdSense", "https://www.googleapis.com/auth/adsense.readonly");
  }
}

async function readAdmobIncomeRaw(accessToken: string, now: Date): Promise<AdsIncome> {
  const accounts = (await getJson("https://admob.googleapis.com/v1/accounts", accessToken)) as { account?: { name: string; publisherId?: string }[] };
  const acc = accounts.account?.[0];
  if (!acc) throw new Error("This Google account has no AdMob account.");
  const r = adsRange(now);
  const d = (x: Date) => ({ year: x.getUTCFullYear(), month: x.getUTCMonth() + 1, day: x.getUTCDate() });
  const rep = (await getJson(`https://admob.googleapis.com/v1/${acc.name}/networkReport:generate`, accessToken, {
    method: "POST",
    body: JSON.stringify({
      reportSpec: {
        dateRange: { startDate: d(r.startD), endDate: d(r.endD) },
        dimensions: ["MONTH"],
        metrics: ["ESTIMATED_EARNINGS"],
        localizationSettings: { currencyCode: "USD" },
      },
    }),
  })) as { row?: { dimensionValues?: { MONTH?: { value?: string } }; metricValues?: { ESTIMATED_EARNINGS?: { microsValue?: string } } } }[];
  const months = (Array.isArray(rep) ? rep : [])
    .filter((x) => x.row)
    .map((x) => {
      const v = x.row!.dimensionValues?.MONTH?.value ?? ""; // "202611"
      return { month: v.length === 6 ? `${v.slice(0, 4)}-${v.slice(4)}` : "", amount: Math.round(Number(x.row!.metricValues?.ESTIMATED_EARNINGS?.microsValue ?? 0) / 10000) / 100, orders: 0 };
    })
    .filter((m) => /^\d{4}-\d{2}$/.test(m.month))
    .sort((a, b) => (a.month < b.month ? -1 : 1));
  return { currency: "USD", months, label: acc.publisherId ?? acc.name.replace("accounts/", "") };
}
