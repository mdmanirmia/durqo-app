import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { incomeWindow } from "@/lib/income-averages";
import {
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

  const [{ data: listing }, { data: rows }, { data: stats }] = await Promise.all([
    admin.from("listings").select("id, status, seller_id, is_verified, revenue_status, ga_verified").eq("id", listingId).maybeSingle(),
    admin
      .from("listing_verifications")
      .select("id, check_type, status, source_kind, method, provider, asset_control, right_to_sell, period_start, period_end, public_summary, verified_at, expires_at, ended_reason")
      .eq("listing_id", listingId)
      .order("verified_at", { ascending: false }),
    admin.from("listing_monthly_stats").select("month, income").eq("listing_id", listingId),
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
    checks,
  };
}
