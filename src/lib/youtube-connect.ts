// 28 Dec 2026 (owner): connect the YouTube channel being sold, like Google
// Analytics. Same Google OAuth client and the same callback URL as GA
// (/api/google-analytics/callback), told apart by a "yt:" state prefix, so
// no new redirect URL has to be registered in Google Cloud.
//
// Scopes (all read-only):
//  - youtube.readonly: which channel the seller signed in with (ownership)
//  - yt-analytics.readonly: views, watch time, subscribers (traffic)
//  - yt-analytics-monetary.readonly: estimated revenue (only if the seller
//    allows it; YouTube only reports it for monetized channels)
// Same values as getGoogleOAuthConfig/getRedirectUri in google-analytics.ts
// (that file is server-only; this one is also used by tests).
function oauthClientId(): string | null {
  return process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET ? process.env.GOOGLE_OAUTH_CLIENT_ID : null;
}
const redirectUri = (origin: string) => `${origin}/api/google-analytics/callback`;

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const YT_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
];
export const YT_MONETARY_SCOPE = YT_SCOPES[2];

export function buildYouTubeAuthUrl(origin: string, listingId: string, popup = false): string {
  const clientId = oauthClientId();
  if (!clientId) throw new Error("Google sign-in isn't configured yet.");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: YT_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state: `yt:${listingId}${popup ? "~p" : ""}`,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

/** "yt:<id>~p" -> { listingId, popup }; null for a Google Analytics state. */
export function parseYouTubeState(state: string | null): { listingId: string; popup: boolean } | null {
  if (!state?.startsWith("yt:")) return null;
  const rest = state.slice(3);
  const popup = rest.endsWith("~p");
  return { listingId: popup ? rest.slice(0, -2) : rest, popup };
}

export type YtChannel = {
  id: string;
  title: string;
  handle: string | null;
  // 28 Dec 2026: the channel's public numbers, read through the connection
  // (no API key needed), so the form's channel stats fill in even when the
  // Channel URL lookup can't run.
  subscribers?: number | null;
  totalViews?: number | null;
  totalVideos?: number | null;
  publishedOn?: string | null;
  avatarUrl?: string | null;
};

export async function fetchMyChannel(accessToken: string): Promise<YtChannel | null> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`YouTube didn't return the channel: ${await res.text()}`);
  const body = await res.json();
  const c = body.items?.[0];
  if (!c) return null;
  const st = c.statistics ?? {};
  const num = (v: unknown) => (v === undefined || v === null ? null : Number(v));
  return {
    id: String(c.id),
    title: String(c.snippet?.title ?? ""),
    handle: (c.snippet?.customUrl as string | undefined) ?? null,
    subscribers: st.hiddenSubscriberCount ? null : num(st.subscriberCount),
    totalViews: num(st.viewCount),
    totalVideos: num(st.videoCount),
    publishedOn: typeof c.snippet?.publishedAt === "string" ? c.snippet.publishedAt.slice(0, 10) : null,
    avatarUrl: (c.snippet?.thumbnails?.high?.url ?? c.snippet?.thumbnails?.default?.url ?? null) as string | null,
  };
}

/** Whether the listing's channel URL points at this channel (by id or @handle). */
export function channelMatchesUrl(url: string | null | undefined, ch: YtChannel): boolean {
  if (!url) return false;
  const u = url.toLowerCase();
  if (u.includes(ch.id.toLowerCase())) return true;
  const h = (ch.handle ?? "").replace(/^@/, "").toLowerCase();
  return !!h && (u.includes(`/@${h}`) || u.endsWith(`@${h}`) || u.includes(`/c/${h}`) || u.includes(`/user/${h}`));
}

export type YtTotals = {
  /** 28 Dec 2026: the latest date the numbers cover (today). */
  upTo?: string;
  /** Why revenue couldn't be read (YouTube's own words), when it couldn't. */
  revenueError?: string | null;
  views: number;
  minutesWatched: number;
  subscribersGained: number;
  subscribersLost: number;
  /** "YYYY-MM" -> estimated revenue in USD, when the seller allowed revenue and the channel is monetized. */
  revenueByMonth: Record<string, number> | null;
  /** First and last full month read, "YYYY-MM". */
  from: string;
  to: string;
  /** The channel's 5 most-viewed videos (all time), for Top Performing Videos. */
  topVideos?: YtTopVideo[];
  /** The connected channel and its public numbers (set by the sync). */
  channel?: YtChannel;
};

/** studio.youtube.com and other links -> the public channel link buyers can open. */
export function publicChannelUrl(ch: Pick<YtChannel, "id" | "handle">): string {
  return ch.handle ? `https://www.youtube.com/${ch.handle.startsWith("@") ? ch.handle : `@${ch.handle}`}` : `https://www.youtube.com/channel/${ch.id}`;
}

export type YtTopVideo = { videoUrl: string; title: string; views: number | null; likes: number | null; duration: string; publishedOn: string };

/** "PT18M42S" -> "18:42", the form's Duration style. */
export function isoDurationToClock(iso: string): string {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return "";
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const sec = String(Number(m[3] ?? 0)).padStart(2, "0");
  return h > 0 ? `${h}:${String(min).padStart(2, "0")}:${sec}` : `${min}:${sec}`;
}

async function fetchTopVideos(accessToken: string, endDate: string): Promise<YtTopVideo[]> {
  const top = await ytReport(accessToken, { startDate: "2005-04-23", endDate, metrics: "views", dimensions: "video", sort: "-views", maxResults: "5" });
  const ids: string[] = (top.rows ?? []).map((r: unknown[]) => String(r[0]));
  if (!ids.length) return [];
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.map(encodeURIComponent).join(",")}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return [];
  const body = await res.json();
  const byId = new Map<string, { snippet?: Record<string, unknown>; statistics?: Record<string, unknown>; contentDetails?: Record<string, unknown> }>(
    (body.items ?? []).map((it: { id: string }) => [it.id, it])
  );
  return ids.map((id) => {
    const it = byId.get(id) ?? {};
    const sn = it.snippet ?? {};
    const st = it.statistics ?? {};
    return {
      videoUrl: `https://www.youtube.com/watch?v=${id}`,
      title: typeof sn.title === "string" ? sn.title : "",
      views: st.viewCount !== undefined ? Number(st.viewCount) : null,
      likes: st.likeCount !== undefined ? Number(st.likeCount) : null,
      duration: isoDurationToClock(String(it.contentDetails?.duration ?? "")),
      publishedOn: typeof sn.publishedAt === "string" ? sn.publishedAt.slice(0, 10) : "",
    };
  });
}

function ym(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The last 12 full months. */
export function lastTwelveMonthsRange(now: Date = new Date()): { start: string; end: string; from: string; to: string } {
  const endMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)); // last day of previous month
  const startMonth = new Date(Date.UTC(endMonth.getUTCFullYear(), endMonth.getUTCMonth() - 11, 1));
  return { start: startMonth.toISOString().slice(0, 10), end: endMonth.toISOString().slice(0, 10), from: ym(startMonth), to: ym(endMonth) };
}

async function ytReport(accessToken: string, params: Record<string, string>) {
  const q = new URLSearchParams({ ids: "channel==MINE", ...params });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${q.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`YouTube Analytics failed: ${await res.text()}`);
  return res.json();
}

export async function fetchYtTotals(accessToken: string, monetary: boolean, now: Date = new Date()): Promise<YtTotals> {
  // 28 Dec 2026 (owner: connected data up to the latest date): views and
  // subscribers for the last 365 days up to today; revenue by month including
  // the current month so far. `to` stays the last complete month (the check).
  const r = lastTwelveMonthsRange(now);
  const today = now.toISOString().slice(0, 10);
  const yearAgo = new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  const base = await ytReport(accessToken, {
    startDate: yearAgo,
    endDate: today,
    metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
  });
  const [views = 0, minutes = 0, gained = 0, lost = 0] = (base.rows?.[0] ?? []).map(Number);
  let revenueByMonth: Record<string, number> | null = null;
  let revenueError: string | null = null;
  if (monetary) {
    try {
      const rev = await ytReport(accessToken, { startDate: r.start, endDate: today, metrics: "estimatedRevenue", dimensions: "day", sort: "day" });
      revenueByMonth = {};
      // Every month in the range gets a value: a month YouTube reports nothing for earned $0.
      for (let d = new Date(`${r.start}T00:00:00Z`); d.toISOString().slice(0, 10) <= today; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
        revenueByMonth[d.toISOString().slice(0, 7)] = 0;
      }
      for (const row of rev.rows ?? []) {
        const m = String(row[0]).slice(0, 7);
        revenueByMonth[m] = (revenueByMonth[m] ?? 0) + Number(row[1] ?? 0);
      }
      for (const k of Object.keys(revenueByMonth)) revenueByMonth[k] = Math.round(revenueByMonth[k] * 100) / 100;
    } catch (e) {
      revenueByMonth = null; // not monetized, or YouTube won't report revenue for this channel
      const raw = e instanceof Error ? e.message : "";
      let msg = raw;
      try {
        msg = (JSON.parse(raw.replace(/^YouTube Analytics failed: /, "")) as { error?: { message?: string } }).error?.message ?? raw;
      } catch {
        // keep the raw text
      }
      console.error("[youtube] revenue not readable:", raw.slice(0, 400));
      revenueError = msg.slice(0, 200) || "YouTube didn't report revenue.";
    }
  }
  let topVideos: YtTopVideo[] = [];
  try {
    topVideos = await fetchTopVideos(accessToken, today);
  } catch {
    topVideos = [];
  }
  return { views, minutesWatched: minutes, subscribersGained: gained, subscribersLost: lost, revenueByMonth, revenueError, from: r.from, to: r.to, upTo: today, topVideos };
}

/** Revenue counts as shown when each of the last 3 full months has income. */
/** 28 Dec 2026 (owner: "3 month lagbe na"): verified as soon as YouTube reports
 *  any revenue in the last 12 months or so far this month. */
export function ytRevenueVerifiable(t: Pick<YtTotals, "revenueByMonth" | "to">): boolean {
  if (!t.revenueByMonth) return false;
  return Object.values(t.revenueByMonth).some((v) => Number(v) > 0);
}
