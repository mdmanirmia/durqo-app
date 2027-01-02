// Listing verification framework (owner-approved 26 Dec 2026).
// "Verified Listings" is Durqo's brand promise. A listing shows the
// Verified badge only when its checks pass (computed in the database by
// compute_listing_verified(), stored in listings.is_verified). Shared by the
// listing page, admin tools and the public explanation page.

export type CheckType = "ownership" | "revenue" | "profit" | "traffic";
/** 26 Dec 2026 (owner): profit is no longer a verification check (expenses can't be
 *  connected; the badge needs ownership and income). "profit" stays in the type
 *  only so older history rows still read. Every screen uses ACTIVE_CHECKS. */
export const ACTIVE_CHECKS: CheckType[] = ["ownership", "revenue", "traffic"];
export type RevenueStatus = "revenue" | "pre_revenue" | "not_disclosed";
export type CheckStatus = "verified" | "rejected" | "expired" | "invalidated" | "revoked";
export type SourceKind = "manual_review" | "connected_source";

/** Public view of one check (never internal notes or evidence paths). */
export type PublicCheck = {
  type: CheckType;
  state: "verified" | "not_verified" | "expired" | "invalidated" | "not_applicable";
  sourceKind?: SourceKind;
  method?: string;
  methodLabel?: string;
  provider?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  verifiedAt?: string | null;
  expiresAt?: string | null;
  summary?: string | null;
  endedReason?: string | null;
};

export type ListingVerification = {
  isVerified: boolean;
  reviewed: boolean;
  identityVerified: boolean;
  revenueStatus: RevenueStatus | null;
  /** True when the seller reported income in the last 12 months. */
  reportsIncome: boolean;
  /** True when the business has any traffic data: Google Analytics connected,
   *  traffic numbers on the listing, or Analytics / Search Console screenshots. */
  reportsTraffic: boolean;
  /** When an admin last set the revenue status (pre-revenue confirmation date). */
  revenueStatusSetAt?: string | null;
  /** The listing's category (optional so older callers and tests still work). */
  categoryId?: string;
  checks: Record<CheckType, PublicCheck>;
};

/** 28 Dec 2026 (owner): a Website always needs verified traffic for the
 *  badge, and so does any business that has traffic (trafficNeededForBadge;
 *  matches compute_listing_verified, migration 128). */
export const TRAFFIC_REQUIRED_CATEGORIES = new Set(["websites"]);
export function trafficRequiredForBadge(categoryId: string | null | undefined): boolean {
  return !!categoryId && TRAFFIC_REQUIRED_CATEGORIES.has(categoryId);
}

/** Owner, 28 Dec 2026: "jei sob business er traffic thakbe ... Needed": a
 *  business with traffic data (visitors, users, subscribers, followers ...)
 *  needs verified traffic for the badge; Websites always do. */
export function trafficNeededForBadge(v: { categoryId?: string; reportsTraffic: boolean }): boolean {
  return trafficRequiredForBadge(v.categoryId) || v.reportsTraffic;
}

export const CHECK_LABELS: Record<CheckType, string> = {
  ownership: "Business ownership",
  revenue: "Revenue",
  profit: "Profit",
  traffic: "Traffic",
};

export const METHOD_LABELS: Record<string, string> = {
  dns_txt: "DNS TXT record on the domain",
  site_file: "Verification file placed on the website",
  registrar_record: "Domain registrar account",
  account_access: "Admin access shown on a live call",
  platform_account: "App store / platform account with a Durqo code",
  ownership_documents: "Ownership documents or screenshots in the seller's verified name, checked by Durqo",
  documents_reviewed: "Financial records reviewed by Durqo",
  gateway_reports: "Payment gateway reports reviewed by Durqo",
  bank_statements: "Bank statements reviewed by Durqo",
  stripe_connected: "Income read automatically from Stripe (read-only)",
  woocommerce_connected: "Income read automatically from WooCommerce (read-only)",
  ga4_connected: "Read from the website's Google Analytics (connected by the seller)",
  youtube_connected: "Read from the channel's YouTube Analytics (connected by the seller)",
  gsc_connected: "Read from the website's Google Search Console (connected by the seller)",
  adsense_connected: "Income read automatically from Google AdSense (read-only)",
  admob_connected: "Income read automatically from AdMob (read-only)",
  paddle_connected: "Income read automatically from Paddle (read-only)",
  lemonsqueezy_connected: "Income read automatically from Lemon Squeezy",
  gumroad_connected: "Income read automatically from Gumroad",
  envato_connected: "Earnings read automatically from Envato (read-only)",
  analytics_access: "Analytics access reviewed by Durqo",
  video_walkthrough: "Screen recording reviewed by Durqo",
  proof_screenshots: "Seller's screenshots and records reviewed by Durqo",
  durqo_access: "Checked by Durqo with access the seller gave (support@durqo.com)",
  live_call: "Checked on a live video call with Durqo",
};

// 26 Dec 2026 (owner decision): ownership is verified only through a
// connected source, never from uploaded screenshots, videos or codes, which
// can be edited or faked. Google Analytics now; Stripe when Step 13 ships.
// The older manual methods stay in METHOD_LABELS so past records still read.
// 26 Dec 2026 (owner decision, Edition 2): income and traffic follow the same
// rule. Income counts only when read from a connected income source (Stripe
// first, then YouTube, AdSense, Shopify ...); documents and statements are
// no longer accepted. Profit stays "reported by the seller" (expenses cannot
// be connected). Traffic comes from the connected Google Analytics.
export const OWNERSHIP_METHODS = ["ga4_connected", "stripe_connected", "youtube_connected", "gsc_connected"];
export const REVENUE_METHODS = ["stripe_connected", "youtube_connected", "adsense_connected", "admob_connected", "paddle_connected", "lemonsqueezy_connected", "gumroad_connected", "envato_connected"];
export const PROFIT_METHODS: string[] = [];
export const TRAFFIC_METHODS = ["ga4_connected", "youtube_connected", "gsc_connected"];
/** @deprecated kept so old imports compile; income is connection-only now. */
export const FINANCIAL_METHODS = REVENUE_METHODS;

/** Methods an admin can record today, per check. */
// 26 Dec 2026 (owner decision, later the same day): what cannot be connected
// can be checked manually. The seller records a Loom screen recording that
// follows Durqo's instructions; an admin watches it. Buyers see it as
// "Screen recording reviewed by Durqo", separate from connected sources.
// Live calls come later.
// Same day, owner: an admin can also approve any check after seeing
// everything on a live video call with the seller (live_call). The admin
// records the call date and what was seen; buyers see "Checked on a live
// video call with Durqo".
// Same evening, owner: for businesses that cannot be connected, an admin can
// also check income, profit and traffic against the screenshots and expense
// figures the seller submitted with the listing (proof_screenshots). Buyers
// see "Seller's screenshots and records reviewed by Durqo". Not for
// ownership: a screenshot cannot show who controls an account.
// Same evening, owner: traffic from GA or Search Console. Connecting GA
// verifies traffic automatically (src/lib/data/ga-auto-verify.server.ts);
// otherwise the seller can add support@durqo.com to GA, Search Console (or
// AdSense, Shopify ...) and an admin checks it there (durqo_access).
export const METHODS_AVAILABLE_NOW: Record<CheckType, string[]> = {
  // 26 Dec 2026 (owner): ownership_documents added (name must match the seller's verified ID).
  // 28 Dec 2026 (owner): youtube_connected, the seller connected the channel (signed in with Google).
  // 28 Dec 2026 (owner): gsc_connected, the seller connected the website's Search Console as its owner.
  ownership: ["ga4_connected", "youtube_connected", "gsc_connected", "durqo_access", "ownership_documents", "video_walkthrough", "live_call"],
  revenue: ["durqo_access", "video_walkthrough", "live_call", "proof_screenshots"], // Stripe connection arrives with Step 13
  profit: [], // removed as a check (owner, 26 Dec 2026)
  // 30 Dec 2026 (owner): Search Console can verify traffic too (one of GA or Search Console is enough).
  traffic: ["ga4_connected", "gsc_connected", "durqo_access", "video_walkthrough", "live_call", "proof_screenshots"],
};
/** Which uploaded proof images belong to each check (listing_images.kind). */
export const PROOF_KINDS: Partial<Record<CheckType, string[]>> = {
  revenue: ["proof_of_income"],
  profit: ["proof_of_income"],
  traffic: ["google_analytics", "search_console"],
};
export const MANUAL_METHODS = ["video_walkthrough", "live_call"];

/** Loom share or embed link, e.g. https://www.loom.com/share/abc123 */
export function isLoomUrl(url: string) {
  return /^https:\/\/(www\.)?loom\.com\/(share|embed)\/[A-Za-z0-9]+/.test(url.trim());
}

/** What the seller must show in the recording, per check. */
export const VIDEO_INSTRUCTIONS: Record<CheckType, string> = {
  ownership: "Log in to the account that controls the business (domain, hosting, page, store or channel admin) during the recording, with the address bar visible, and open a page only the owner can see.",
  revenue: "Open the place where the money arrives (bank, bKash, Nagad, AdSense, marketplace dashboard), refresh the page, and show income for the months you list, with dates visible.",
  profit: "Show the main costs for the same months (hosting, ads, staff, tools) from the accounts where they are paid.",
  traffic: "Open your analytics or platform statistics, refresh, and show visitors for the months you list.",
};
export const OWNERSHIP_METHODS_AVAILABLE_NOW = METHODS_AVAILABLE_NOW.ownership;

/** What the seller can connect today to verify each check. */
export const CONNECT_HINT = "Google Analytics";

/**
 * 28 Dec 2026 (owner): checks no longer expire and the Verified badge never
 * lapses with time. Buyers see when each check was done; after this many days
 * a quiet "Checked 6+ months ago" note appears and the seller is reminded once.
 */
export const STALE_AFTER_DAYS = 182;

export function isStaleCheck(verifiedAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!verifiedAt) return false;
  return now - new Date(verifiedAt).getTime() > STALE_AFTER_DAYS * 86400000;
}

/** "Nov 2026" for a whole month, or "Dec 28, 2026" for data read up to a day
 *  (28 Dec 2026, owner: connected data shows its latest date). */
export function dataUpTo(periodEnd: string | null | undefined): string | null {
  if (!periodEnd) return null;
  const d = new Date(`${periodEnd.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const monthEnd = new Date(d.getTime() + 86400000).getUTCDate() === 1;
  return monthEnd
    ? d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export const REVENUE_STATUS_LABELS: Record<RevenueStatus, string> = {
  revenue: "Revenue-generating",
  pre_revenue: "Pre-revenue (confirmed by Durqo)",
  not_disclosed: "Revenue not disclosed",
};

export function methodLabel(method?: string | null) {
  if (!method) return "";
  return METHOD_LABELS[method] ?? method.replace(/_/g, " ");
}

/** "Sep – Nov 2026" for a check's period. */
export function periodLabel(start?: string | null, end?: string | null) {
  if (!start || !end) return "";
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  const m = (d: Date) => d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
  return sameYear
    ? `${m(s)} – ${m(e)} ${e.getUTCFullYear()}`
    : `${m(s)} ${s.getUTCFullYear()} – ${m(e)} ${e.getUTCFullYear()}`;
}

export function dateLabel(iso?: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** True when the business earns: revenue confirmed, or not set and the seller reports income. */
export function earnsRevenue(v: Pick<ListingVerification, "revenueStatus" | "reportsIncome">): boolean {
  return v.revenueStatus === "revenue" || (v.revenueStatus === null && v.reportsIncome);
}

/**
 * Owner (26 Dec 2026): many businesses have no revenue or no traffic. Only
 * what exists is checked: ownership always; revenue only when the business
 * earns; traffic only when it has traffic data.
 */
export function checksThatApply(v: Pick<ListingVerification, "revenueStatus" | "reportsIncome" | "reportsTraffic"> & { categoryId?: string }): CheckType[] {
  const out: CheckType[] = ["ownership"];
  if (earnsRevenue(v)) out.push("revenue");
  if (v.reportsTraffic || trafficRequiredForBadge(v.categoryId)) out.push("traffic");
  return out;
}

/** Plain-English list of what is still missing for the Verified badge (matches compute_listing_verified, migration 128). */
export function missingForBadge(v: ListingVerification): string[] {
  const out: string[] = [];
  if (!v.reviewed) out.push("Listing review");
  if (v.checks.ownership.state !== "verified") out.push("Business ownership");
  if (v.revenueStatus === "not_disclosed") out.push("Revenue disclosure");
  else if (earnsRevenue(v) && v.checks.revenue.state !== "verified") out.push("Revenue");
  if (trafficNeededForBadge(v) && v.checks.traffic.state !== "verified") out.push("Traffic");
  return out;
}

/** Checks that are not verified are shown to buyers as "reported by the seller". */
export function reportedBySeller(v: ListingVerification): CheckType[] {
  return (["revenue", "traffic"] as CheckType[]).filter(
    (t) => v.checks[t].state !== "verified" && v.checks[t].state !== "not_applicable"
  );
}
