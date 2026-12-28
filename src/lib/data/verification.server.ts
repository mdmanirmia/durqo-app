import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { incomeWindow } from "@/lib/income-averages";
import {
  PROOF_KINDS,
  methodLabel,
  type CheckType,
  type ListingVerification,
  type PublicCheck,
  type RevenueStatus,
} from "@/lib/verification";

const TYPES: CheckType[] = ["ownership", "revenue", "profit", "traffic"];

type Row = {
  id: string;
  check_type: CheckType;
  status: string;
  source_kind: "manual_review" | "connected_source";
  method: string;
  provider: string | null;
  asset_control: boolean | null;
  right_to_sell: boolean | null;
  period_start: string | null;
  period_end: string | null;
  public_summary: string | null;
  verified_at: string;
  expires_at: string | null;
  ended_reason: string | null;
};

/** Public verification state of one listing. Reads with the server client
 *  (the checks table has no user access); returns only public fields. */
export async function loadListingVerification(listingId: string): Promise<ListingVerification | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const [{ data: listing }, { data: rows }, { data: stats }, { data: seo }, { data: gaConn }, { count: trafficProofs }, { data: ytConn }, { data: socialRows }] = await Promise.all([
    admin
      .from("listings")
      .select("id, status, seller_id, category_id, is_verified, revenue_status, revenue_status_set_at, ga_verified, monthly_views, monthly_visitors, subscribers, total_views, followers, active_subscribers, total_downloads, active_clients")
      .eq("id", listingId)
      .maybeSingle(),
    admin
      .from("listing_verifications")
      .select("id, check_type, status, source_kind, method, provider, asset_control, right_to_sell, period_start, period_end, public_summary, verified_at, expires_at, ended_reason")
      .eq("listing_id", listingId)
      .order("verified_at", { ascending: false }),
    admin.from("listing_monthly_stats").select("month, income, ga_total_users, ga_page_views").eq("listing_id", listingId),
    admin.from("listing_seo_data").select("ga_total_users, ga_new_users, ga_total_page_views, gsc_total_clicks, gsc_total_impressions").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_ga_connections").select("status").eq("listing_id", listingId).maybeSingle(),
    admin
      .from("listing_images")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", listingId)
      .in("kind", PROOF_KINDS.traffic ?? []),
    admin.from("listing_youtube_connections").select("status").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_social_stats").select("followers").eq("listing_id", listingId),
  ]);
  if (!listing) return null;

  const { data: seller } = await admin
    .from("profiles")
    .select("is_verified, payout_verified")
    .eq("id", listing.seller_id)
    .maybeSingle();

  const now = Date.now();
  const points = (stats ?? []).map((s) => ({ month: String(s.month).slice(0, 7), income: Number(s.income ?? 0) }));
  const reportsIncome = incomeWindow(points, 12).average > 0;
  const revenueStatus = (listing.revenue_status ?? null) as RevenueStatus | null;
  // 26 Dec 2026 (owner): many businesses have no traffic (or no revenue).
  // Then there is nothing to check, so it isn't shown as "not checked".
  // 28 Dec 2026 (owner): an audience counts as traffic too (users,
  // subscribers, followers, customers, downloads), matching
  // listing_reports_traffic in migration 128.
  const audience = ["monthly_views", "monthly_visitors", "subscribers", "total_views", "followers", "active_subscribers", "total_downloads", "active_clients"] as const;
  const reportsTraffic =
    !!gaConn ||
    !!ytConn ||
    // 28 Dec 2026 (owner): a newsletter's subscribers (its Social Media Accounts rows) are its traffic.
    (listing.category_id === "newsletters" && (socialRows ?? []).some((r) => Number(r.followers ?? 0) > 0)) ||
    audience.some((k) => Number((listing as Record<string, unknown>)[k] ?? 0) > 0) ||
    Number(seo?.ga_total_users ?? 0) > 0 ||
    Number(seo?.ga_total_page_views ?? 0) > 0 ||
    Number(seo?.ga_new_users ?? 0) > 0 ||
    // 28 Dec 2026 (owner): Search Console clicks and impressions are traffic too.
    Number(seo?.gsc_total_clicks ?? 0) > 0 ||
    Number(seo?.gsc_total_impressions ?? 0) > 0 ||
    (stats ?? []).some((s) => Number(s.ga_total_users ?? 0) > 0 || Number(s.ga_page_views ?? 0) > 0) ||
    (trafficProofs ?? 0) > 0;

  // Latest successful read per connected method (YYYY-MM-DD), for "data up to".
  const lastRead: Record<string, string> = {};
  {
    const day = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : null);
    const [ga, yt, gsc, inc] = await Promise.all([
      admin.from("listing_ga_connections").select("status, last_synced_at").eq("listing_id", listingId).maybeSingle(),
      admin.from("listing_youtube_connections").select("status, last_synced_at").eq("listing_id", listingId).maybeSingle(),
      admin.from("listing_gsc_connections").select("status, last_synced_at").eq("listing_id", listingId).maybeSingle(),
      admin.from("listing_income_connections").select("provider, status, last_synced_at").eq("listing_id", listingId),
    ]);
    const put = (method: string, row: { status?: unknown; last_synced_at?: unknown } | null) => {
      const d = row && row.status === "active" ? day(row.last_synced_at) : null;
      if (d) lastRead[method] = d;
    };
    put("ga4_connected", ga.data);
    put("youtube_connected", yt.data);
    put("gsc_connected", gsc.data);
    for (const r of inc.data ?? []) put(`${r.provider}_connected`, r);
  }

  const checks = {} as Record<CheckType, PublicCheck>;
  for (const type of TYPES) {
    const all = ((rows ?? []) as Row[]).filter((r) => r.check_type === type);
    const current = all.find(
      (r) =>
        r.status === "verified" &&
        (!r.expires_at || new Date(r.expires_at).getTime() > now) &&
        (type !== "ownership" || (r.asset_control && r.right_to_sell))
    );
    const latest = all[0];
    const base = (r: Row): Omit<PublicCheck, "state" | "type"> => ({
      sourceKind: r.source_kind,
      method: r.method,
      methodLabel: methodLabel(r.method),
      provider: r.provider,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      verifiedAt: r.verified_at,
      expiresAt: r.expires_at,
      summary: r.public_summary,
      endedReason: r.ended_reason,
    });

    if (current) {
      checks[type] = { type, state: "verified", ...base(current) };
      // 28 Dec 2026 (owner: connected data up to the latest date): while the
      // connection works, traffic and revenue read from it are as recent as
      // its last daily read, not the date the check row was written.
      const synced = type !== "ownership" ? lastRead[current.method ?? ""] : null;
      if (synced && (!current.period_end || synced > current.period_end)) checks[type].periodEnd = synced;
    } else if (type === "traffic" && listing.ga_verified) {
      // Google Analytics connected and confirmed by an admin: a connected
      // source, kept live by the GA sync rather than a dated manual check.
      checks[type] = {
        type,
        state: "verified",
        sourceKind: "connected_source",
        method: "ga4_connected",
        methodLabel: methodLabel("ga4_connected"),
        provider: "ga4",
        periodEnd: lastRead["ga4_connected"] ?? null,
      };
    } else if ((type === "revenue" || type === "profit") && revenueStatus === "pre_revenue") {
      checks[type] = { type, state: "not_applicable" };
    } else if (latest && (latest.status === "expired" || (latest.status === "verified" && latest.expires_at && new Date(latest.expires_at).getTime() <= now))) {
      checks[type] = { type, state: "expired", ...base(latest) };
    } else if (latest && latest.status === "invalidated") {
      checks[type] = { type, state: "invalidated", ...base(latest) };
    } else {
      checks[type] = { type, state: "not_verified" };
    }
  }

  return {
    isVerified: !!listing.is_verified,
    reviewed: listing.status === "published" || listing.status === "sold",
    identityVerified: !!(seller?.is_verified || seller?.payout_verified),
    revenueStatus,
    reportsIncome,
    reportsTraffic,
    categoryId: listing.category_id ?? undefined,
    revenueStatusSetAt: (listing.revenue_status_set_at as string | null) ?? null,
    checks,
  };
}
