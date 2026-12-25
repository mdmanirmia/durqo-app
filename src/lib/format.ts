export function fmtUSD(n: number | undefined | null): string {
  if (n === undefined || n === null) return "-";
  return "$" + Math.round(n).toLocaleString("en-US");
}

// For SSLCommerz's BDT amounts specifically (src/lib/currency.ts) — shown
// only on the Bangladeshi-buyer payment path, never for Stripe/USD amounts.
// Keeps the 2 decimal places SSLCommerz itself charges to (e.g. "৳257.72"),
// unlike fmtUSD's rounded-to-the-dollar display.
export function fmtBDT(n: number | undefined | null): string {
  if (n === undefined || n === null) return "-";
  return "৳" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 2-decimal USD display — unlike fmtUSD() above (which rounds to the
// nearest whole dollar for general balance display), this keeps cents for
// amounts that must show an exact conversion, e.g. the USD equivalent of a
// round BDT withdrawal cap on the seller Earnings page
// (dashboard/seller/earnings/page.tsx: "$413.22 (৳50,000)").
export function fmtUSD2(n: number | undefined | null): string {
  if (n === undefined || n === null) return "-";
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Whole-taka BDT display with no decimals — for the same MFS
// withdrawal-cap UI above, which shows the BDT side as a round number
// ("৳50,000"), unlike fmtBDT() above which always keeps 2 decimals for
// SSLCommerz's exact checkout charges.
export function fmtBDTWhole(n: number | undefined | null): string {
  if (n === undefined || n === null) return "-";
  return "৳" + Math.round(n).toLocaleString("en-US");
}

// Card-data honesty rules (buy-page redesign, Section 9): a genuinely stored
// zero renders "$0"; a value nobody entered renders "N/A" — the two must
// never collapse into the same "$0" reading the way fmtUSD(undefined ?? 0)
// used to produce.
export function fmtUSDOrNA(n: number | undefined | null): string {
  if (n === undefined || n === null) return "N/A";
  return fmtUSD(n);
}

// Same missing-vs-zero distinction for business age: 0 is a real "brand new
// business" signal, undefined means nobody recorded an age at all.
export function fmtAgeOrNA(years: number | undefined | null): string {
  if (years === undefined || years === null) return "N/A";
  if (years === 0) return "New";
  return `${years} yr${years === 1 ? "" : "s"}`;
}

export function fmtNumber(n: number | undefined | null): string {
  if (n === undefined || n === null) return "-";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

// Shortens a business URL for display (strips the protocol and a leading
// "www.", then truncates with an ellipsis past maxLen) without touching the
// underlying value used for the actual href — long URLs (a Facebook page,
// a deep e-commerce link, etc.) shouldn't blow out the listing header.
export function fmtDisplayUrl(url: string, maxLen = 42): string {
  const display = cleanUrl(url).replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
  if (display.length <= maxLen) return display;
  return display.slice(0, maxLen - 1) + "…";
}

// Normalizes a stored business URL into a safe, absolute href — most rows
// already include the protocol, but this covers any that were saved as a
// bare domain.
export function toHref(url: string): string {
  const u = cleanUrl(url);
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

// Tidies a seller-typed URL: drops spaces/tabs around it (a pasted
// "\thttps://site.com" used to become "https://\thttps://site.com") and
// fixes a missing colon or slash ("https//site.com", "https:/site.com").
export function cleanUrl(url: string): string {
  return url
    .replace(/\s+/g, "")
    .replace(/^(https?)(?::\/*|\/+)/i, (_m, p: string) => `${p.toLowerCase()}://`);
}

// Parses a seller-typed duration ("1m 26s", "1m26s", "26s", "1:26", or a
// bare number of seconds) into a whole number of seconds — the storage
// format for ga_avg_engagement_seconds, matching what
// GoogleAnalyticsLivePanel's own fmtDuration() renders back out on the
// live-GA panel. Returns null when the text isn't a recognizable duration,
// so the caller can skip persisting it rather than saving a wrong number.
export function parseDurationToSeconds(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const colon = trimmed.match(/^(\d+):([0-5]?\d)$/);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);

  const unitMatch = trimmed.match(/^(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/i);
  if (unitMatch && (unitMatch[1] !== undefined || unitMatch[2] !== undefined)) {
    return Number(unitMatch[1] ?? 0) * 60 + Number(unitMatch[2] ?? 0);
  }

  if (/^\d+$/.test(trimmed)) return Number(trimmed);

  return null;
}

// Reverse of parseDurationToSeconds() — renders a stored
// ga_avg_engagement_seconds value back into the "1m 26s" text an edit form
// pre-fills its input with, matching the format sellers are asked to type.
export function formatEngagementSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

const QUICK_STAT_MONEY = new Set(["monthly_income"]);
const QUICK_STAT_YEARS = new Set(["age", "channel_age"]);
const QUICK_STAT_PERCENT = new Set(["open_rate", "click_through_rate", "unsubscribe_rate"]);
const QUICK_STAT_COUNT = new Set([
  "monthly_visitors", "subscribers", "monthly_views", "total_views", "total_videos", "total_posts",
  "likes_per_post", "views_per_post", "total_downloads", "total_reviews", "active_clients", "followers",
]);

// Pulls the 11-character video id out of any YouTube video URL shape
// (watch, youtu.be, shorts, or embed links). Shared by youtubeThumbnailUrl()
// below (no API key needed for thumbnails) and by the server-side
// /api/youtube/video-info lookup (src/lib/youtube.ts) that auto-fills the
// Top Performing Videos form fields from a pasted URL.
export function extractYoutubeVideoId(videoUrl: string | null | undefined): string | null {
  if (!videoUrl) return null;
  const match = videoUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/);
  return match ? match[1] : null;
}

// Extracts a thumbnail image URL straight from a YouTube video URL (watch,
// youtu.be, shorts, or embed links) via YouTube's own static thumbnail
// endpoint — no API key, and no separate image upload needed for the Top
// Performing Videos section (YouTube Channels category only).
export function youtubeThumbnailUrl(videoUrl: string | null | undefined): string | null {
  const id = extractYoutubeVideoId(videoUrl);
  return id ? `https://img.youtube.com/vi/${id}/mqdefault.jpg` : null;
}

// Parses a YouTube channel URL into the identifier shape the Data API's
// channels.list endpoint needs — either a direct channel id (/channel/UC...,
// used with the `id=` param) or a handle (/@name, /c/name, /user/name — all
// treated as a handle and passed via `forHandle=`, which YouTube resolves
// for legacy custom-URL and username links too in the vast majority of
// cases). Returns null for anything that isn't a recognizable channel URL,
// so the Channel Overview auto-fill can fall back to manual entry instead of
// surfacing a hard error.
export function extractYoutubeChannelIdentifier(
  channelUrl: string | null | undefined
): { type: "id"; value: string } | { type: "handle"; value: string } | null {
  if (!channelUrl) return null;
  const trimmed = channelUrl.trim();

  const idMatch = trimmed.match(/youtube\.com\/channel\/(UC[\w-]{22})/);
  if (idMatch) return { type: "id", value: idMatch[1] };

  const handleMatch = trimmed.match(/youtube\.com\/@([\w.-]+)/);
  if (handleMatch) return { type: "handle", value: handleMatch[1] };

  const legacyMatch = trimmed.match(/youtube\.com\/(?:c|user)\/([\w.-]+)/);
  if (legacyMatch) return { type: "handle", value: legacyMatch[1] };

  // A bare "@handle" typed without the full URL.
  const bareHandle = trimmed.match(/^@([\w.-]+)$/);
  if (bareHandle) return { type: "handle", value: bareHandle[1] };

  return null;
}

// Formats a listing.quickStats value the same way regardless of which
// category it belongs to — money as $, counts abbreviated (12.4K), rates as
// %, ages in years, everything else (ratings, domain registrar/expiry
// strings, etc.) shown as-is.
export function formatQuickStat(key: string, value: number | string | undefined): string {
  if (value === undefined || value === null || value === "") return "-";
  if (QUICK_STAT_MONEY.has(key)) return fmtUSD(Number(value));
  if (QUICK_STAT_YEARS.has(key)) return `${value} ${Number(value) <= 1 ? "Year" : "Years"}`;
  if (QUICK_STAT_PERCENT.has(key)) return `${value}%`;
  if (QUICK_STAT_COUNT.has(key)) return fmtNumber(Number(value));
  return String(value);
}
