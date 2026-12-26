// Listing verification framework (owner-approved 26 Dec 2026).
// "Verified Listings" is Durqo's brand promise. A listing shows the
// Verified badge only when its checks pass (computed in the database by
// compute_listing_verified(), stored in listings.is_verified). Shared by the
// listing page, admin tools and the public explanation page.

export type CheckType = "ownership" | "revenue" | "profit" | "traffic";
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
  checks: Record<CheckType, PublicCheck>;
};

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
  ownership_documents: "Ownership and right-to-sell documents",
  documents_reviewed: "Financial records reviewed by Durqo",
  gateway_reports: "Payment gateway reports reviewed by Durqo",
  bank_statements: "Bank statements reviewed by Durqo",
  stripe_connected: "Stripe account connected (read-only)",
  ga4_connected: "Website's Google Analytics connected by the seller",
  analytics_access: "Analytics access reviewed by Durqo",
};

// 26 Dec 2026 (owner decision): ownership is verified only through a
// connected source, never from uploaded screenshots, videos or codes, which
// can be edited or faked. Google Analytics now; Stripe when Step 13 ships.
// The older manual methods stay in METHOD_LABELS so past records still read.
export const OWNERSHIP_METHODS = ["ga4_connected", "stripe_connected"];
export const OWNERSHIP_METHODS_AVAILABLE_NOW = ["ga4_connected"];
export const FINANCIAL_METHODS = ["documents_reviewed", "gateway_reports", "bank_statements"];
export const TRAFFIC_METHODS = ["analytics_access"];

/** How long a check stays valid unless the admin sets a date. */
export const DEFAULT_VALIDITY_DAYS: Record<CheckType, number> = {
  ownership: 365,
  revenue: 90,
  profit: 90,
  traffic: 90,
};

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

/** Plain-English list of what is still missing for the Verified badge. */
export function missingForBadge(v: ListingVerification): string[] {
  const out: string[] = [];
  if (!v.reviewed) out.push("Listing review");
  if (!v.identityVerified) out.push("Seller identity");
  if (v.checks.ownership.state !== "verified") out.push("Business ownership (connect Google Analytics)");
  if (v.revenueStatus === "not_disclosed") out.push("Revenue disclosure");
  else if (v.revenueStatus === null) out.push(v.reportsIncome ? "Revenue" : "Revenue status");
  else if (v.revenueStatus === "revenue" && v.checks.revenue.state !== "verified") out.push("Revenue");
  return out;
}
