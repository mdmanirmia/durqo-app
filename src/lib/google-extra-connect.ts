// 28 Dec 2026 (owner): connect Google Search Console, Google AdSense and
// AdMob the same way as Google Analytics and YouTube: the seller signs in
// with Google (read-only) in a small window. Same OAuth client and the same
// callback URL (/api/google-analytics/callback), told apart by a "gx:" state,
// so no new redirect URL has to be registered in Google Cloud.
// Client-safe (no secrets): used by the form, the routes and the tests.

export type GoogleExtraKind = "gsc" | "adsense" | "admob";

export const GX_SCOPES: Record<GoogleExtraKind, string> = {
  gsc: "https://www.googleapis.com/auth/webmasters.readonly",
  adsense: "https://www.googleapis.com/auth/adsense.readonly",
  admob: "https://www.googleapis.com/auth/admob.readonly",
};

export const GX_LABEL: Record<GoogleExtraKind, string> = {
  gsc: "Google Search Console",
  adsense: "Google AdSense",
  admob: "AdMob",
};

export const GX_POPUP_MESSAGE = "durqo-gx-connect";

function oauthClientId(): string | null {
  return process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET ? process.env.GOOGLE_OAUTH_CLIENT_ID : null;
}

export function isGoogleExtraKind(k: string | null | undefined): k is GoogleExtraKind {
  return k === "gsc" || k === "adsense" || k === "admob";
}

export function buildGoogleExtraAuthUrl(origin: string, kind: GoogleExtraKind, listingId: string, popup = false): string {
  const clientId = oauthClientId();
  if (!clientId) throw new Error("Google sign-in isn't configured yet.");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/google-analytics/callback`,
    response_type: "code",
    scope: GX_SCOPES[kind],
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state: `gx:${kind}:${listingId}${popup ? "~p" : ""}`,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/** "gx:gsc:<id>~p" -> { kind, listingId, popup }; null for any other state. */
export function parseGoogleExtraState(state: string | null): { kind: GoogleExtraKind; listingId: string; popup: boolean } | null {
  const m = state?.match(/^gx:(gsc|adsense|admob):([0-9a-f-]{36})(~p)?$/i);
  if (!m) return null;
  return { kind: m[1] as GoogleExtraKind, listingId: m[2], popup: !!m[3] };
}

/** The last 12 complete calendar months, e.g. { from: "2025-12", to: "2026-11", start: "2025-12-01", end: "2026-11-30" }. */
export function lastTwelveFullMonths(now: Date = new Date()) {
  const endD = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const startD = new Date(Date.UTC(endD.getUTCFullYear(), endD.getUTCMonth() - 11, 1));
  const ym = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return { from: ym(startD), to: ym(endD), start: startD.toISOString().slice(0, 10), end: endD.toISOString().slice(0, 10), startD, endD };
}

/** Bare host of a URL or Search Console site ("sc-domain:example.com", "https://www.example.com/"). */
export function siteHost(u: string | null | undefined): string {
  if (!u) return "";
  const s = u.trim().toLowerCase().replace(/^sc-domain:/, "");
  try {
    return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, "");
  } catch {
    return s.replace(/^www\./, "").replace(/\/.*$/, "");
  }
}

/** True when the Search Console site is the listing's website (a domain property covers its subdomains). */
export function gscSiteMatches(siteUrl: string, listingUrl: string | null | undefined): boolean {
  const site = siteHost(siteUrl);
  const host = siteHost(listingUrl);
  if (!site || !host) return false;
  if (site === host) return true;
  return siteUrl.toLowerCase().startsWith("sc-domain:") && host.endsWith(`.${site}`);
}

/** Choose the site that is the listing's website; prefer a domain property and owner access. */
export function pickGscSite<T extends { siteUrl: string; permissionLevel?: string }>(sites: T[], listingUrl: string | null | undefined): T | null {
  const usable = sites.filter((s) => s.permissionLevel !== "siteUnverifiedUser");
  const matching = usable.filter((s) => gscSiteMatches(s.siteUrl, listingUrl));
  const rank = (s: T) => (s.siteUrl.startsWith("sc-domain:") ? 0 : 1) + (s.permissionLevel === "siteOwner" ? 0 : 2);
  return matching.sort((a, b) => rank(a) - rank(b))[0] ?? (usable.length === 1 ? usable[0] : null);
}
