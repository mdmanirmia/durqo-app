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

export type YtChannel = { id: string; title: string; handle: string | null };

export async function fetchMyChannel(accessToken: string): Promise<YtChannel | null> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`YouTube didn't return the channel: ${await res.text()}`);
  const body = await res.json();
  const c = body.items?.[0];
  if (!c) return null;
  return { id: String(c.id), title: String(c.snippet?.title ?? ""), handle: (c.snippet?.customUrl as string | undefined) ?? null };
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
  views: number;
  minutesWatched: number;
  subscribersGained: number;
  subscribersLost: number;
  /** "YYYY-MM" -> estimated revenue in USD, when the seller allowed revenue and the channel is monetized. */
  revenueByMonth: Record<string, number> | null;
  /** First and last full month read, "YYYY-MM". */
  from: string;
  to: string;
};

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
  const r = lastTwelveMonthsRange(now);
  const base = await ytReport(accessToken, {
    startDate: r.start,
    endDate: r.end,
    metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
  });
  const [views = 0, minutes = 0, gained = 0, lost = 0] = (base.rows?.[0] ?? []).map(Number);
  let revenueByMonth: Record<string, number> | null = null;
  if (monetary) {
    try {
      const rev = await ytReport(accessToken, { startDate: r.start, endDate: r.end, metrics: "estimatedRevenue", dimensions: "month", sort: "month" });
      revenueByMonth = {};
      for (const row of rev.rows ?? []) revenueByMonth[String(row[0])] = Math.round(Number(row[1] ?? 0) * 100) / 100;
    } catch {
      revenueByMonth = null; // not monetized, or YouTube won't report revenue for this channel
    }
  }
  return { views, minutesWatched: minutes, subscribersGained: gained, subscribersLost: lost, revenueByMonth, from: r.from, to: r.to };
}

/** Revenue counts as shown when each of the last 3 full months has income. */
export function ytRevenueVerifiable(t: Pick<YtTotals, "revenueByMonth" | "to">): boolean {
  if (!t.revenueByMonth) return false;
  const [y, m] = t.to.split("-").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    if (!((t.revenueByMonth[ym(d)] ?? 0) > 0)) return false;
  }
  return true;
}
