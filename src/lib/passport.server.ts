import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canViewPassport, currentOwnerId, incomeHistory, ownershipChain, type IncomeSeries, type OwnerStep, type PassportCheckRow, type PassportVisibility } from "@/lib/passport";
import { loadListingVerification } from "@/lib/data/verification.server";
import type { ListingVerification } from "@/lib/verification";

export type PassportData = {
  listing: { id: string; title: string; slug: string | null; categoryId: string; status: string; saleOutcome: string | null; createdAt: string; revenueStatus: string | null; sellerId: string };
  visibility: PassportVisibility;
  viewerIsOwner: boolean;
  sellerIdVerified: boolean;
  checks: (PassportCheckRow & { public_summary: string | null })[];
  ga: { status: string; connectedAt: string | null; lastSyncedAt: string | null } | null;
  /** 30 Dec 2026: YouTube and Search Console connections too (status and dates only). */
  yt: { status: string; connectedAt: string | null; lastSyncedAt: string | null } | null;
  gsc: { status: string; connectedAt: string | null; lastSyncedAt: string | null } | null;
  income: { provider: string; status: string; connectedAt: string | null; lastSyncedAt: string | null }[];
  soldOnDurqoAt: string | null;
  verification: ListingVerification | null;
  certificateCode: string | null;
  owners: OwnerStep[];
  incomeHistory: IncomeSeries[];
};

// Step 8 (26 Dec 2026): loads a Passport after checking who may see it.
// Returns "not_found" for a missing listing and "private" when the viewer
// may not see it (the page shows the same message either way, so a private
// Passport doesn't reveal that it exists).
export async function loadPassport(slug: string): Promise<PassportData | "hidden"> {
  const admin = createAdminClient();
  if (!admin) return "hidden";
  const { data: l } = await admin
    .from("listings")
    .select("id, title, slug, category_id, status, sale_outcome, created_at, revenue_status, seller_id")
    .eq("slug", slug)
    .maybeSingle();
  if (!l || !["published", "sold"].includes(l.status as string)) return "hidden";

  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const [{ data: pass }, { data: me }, { data: ownerRows }] = await Promise.all([
    admin.from("listing_passports").select("visibility").eq("listing_id", l.id).maybeSingle(),
    user ? admin.from("profiles").select("role").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("passport_owners").select("owner_no, user_id, since, until, via, order_id").eq("listing_id", l.id),
  ]);
  const visibility = ((pass?.visibility as PassportVisibility) ?? "public") as PassportVisibility;
  // Step 21: after a sale on Durqo the Passport belongs to the new owner.
  const owners = (ownerRows ?? []) as { owner_no: number; user_id: string; since: string; until: string | null; via: string; order_id: string | null }[];
  const ownerId = currentOwnerId(owners, l.seller_id as string);
  if (!canViewPassport(visibility, { id: user?.id ?? null, isAdmin: me?.role === "admin" }, ownerId)) return "hidden";

  const [{ data: checks }, { data: ga }, { data: income }, { data: seller }, { data: sale }, verification, { data: yt }, { data: gsc }] = await Promise.all([
    admin
      .from("listing_verifications")
      .select("check_type, status, method, verified_at, expires_at, ended_at, ended_reason, period_start, period_end, public_summary")
      .eq("listing_id", l.id)
      .order("verified_at", { ascending: false }),
    admin.from("listing_ga_connections").select("status, connected_at, last_synced_at").eq("listing_id", l.id).maybeSingle(),
    admin.from("listing_income_connections").select("provider, status, connected_at, last_synced_at").eq("listing_id", l.id),
    admin.from("profiles").select("is_verified").eq("id", l.seller_id).maybeSingle(),
    l.sale_outcome === "sold_on_durqo"
      ? admin.from("orders").select("completed_at").eq("listing_id", l.id).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    loadListingVerification(l.id as string),
    admin.from("listing_youtube_connections").select("status, connected_at, last_synced_at").eq("listing_id", l.id).maybeSingle(),
    admin.from("listing_gsc_connections").select("status, connected_at, last_synced_at").eq("listing_id", l.id).maybeSingle(),
  ]);
  // Step 18: the transfer certificate of a sale on Durqo, if one was issued.
  const [{ data: cert }, { data: certs }, { data: incomePoints }] = await Promise.all([
    admin.from("transfer_certificates").select("verify_code").eq("listing_id", l.id).order("issued_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("transfer_certificates").select("order_id, verify_code").eq("listing_id", l.id),
    // Step 21: monthly totals read straight from connected sources (no account names).
    admin.from("listing_connected_income").select("month, amount, currency, provider").eq("listing_id", l.id),
  ]);
  const certByOrder = Object.fromEntries((certs ?? []).map((c) => [c.order_id as string, c.verify_code as string]));

  return {
    listing: {
      id: l.id as string,
      title: l.title as string,
      slug: (l.slug as string) ?? null,
      categoryId: l.category_id as string,
      status: l.status as string,
      saleOutcome: (l.sale_outcome as string) ?? null,
      createdAt: l.created_at as string,
      revenueStatus: (l.revenue_status as string) ?? null,
      sellerId: l.seller_id as string,
    },
    visibility,
    viewerIsOwner: !!user && user.id === ownerId,
    sellerIdVerified: !!seller?.is_verified,
    checks: (checks ?? []) as PassportData["checks"],
    ga: ga ? { status: ga.status as string, connectedAt: (ga.connected_at as string) ?? null, lastSyncedAt: (ga.last_synced_at as string) ?? null } : null,
    yt: yt ? { status: yt.status as string, connectedAt: (yt.connected_at as string) ?? null, lastSyncedAt: (yt.last_synced_at as string) ?? null } : null,
    gsc: gsc ? { status: gsc.status as string, connectedAt: (gsc.connected_at as string) ?? null, lastSyncedAt: (gsc.last_synced_at as string) ?? null } : null,
    income: (income ?? []).map((r) => ({
      provider: r.provider as string,
      status: r.status as string,
      connectedAt: (r.connected_at as string) ?? null,
      lastSyncedAt: (r.last_synced_at as string) ?? null,
    })),
    soldOnDurqoAt: (sale as { completed_at?: string } | null)?.completed_at ?? null,
    verification,
    certificateCode: (cert?.verify_code as string) ?? null,
    owners: ownershipChain(owners, { createdAt: l.created_at as string }, certByOrder),
    incomeHistory: incomeHistory(
      (incomePoints ?? []).map((p) => ({ month: p.month as string, amount: Number(p.amount ?? 0), currency: (p.currency as string) ?? "USD", provider: p.provider as string }))
    ),
  };
}
