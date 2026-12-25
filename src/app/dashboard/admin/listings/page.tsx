import Link from "next/link";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import AdminListingsTable, { type AdminListingRow } from "./AdminListingsTable";

// 2026-09-13 dashboard audit follow-up ("admin listing status filter UI" —
// deferred from the earlier pass): this page always supported filtering via
// ?status=... (the AdminOverview stat cards already link here with one),
// but there was no way to actually choose a filter from this page itself
// short of hand-editing the URL. Plain server-rendered links rather than a
// client-side <select> — status filtering is just a different page render,
// so no client JS is needed for it.
const STATUS_FILTERS: { value: string | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "draft", label: "Draft" },
  { value: "pending_review", label: "In Review" },
  { value: "published", label: "Live" },
  { value: "sold", label: "Sold" },
  { value: "archived", label: "Archived" },
  // Dec 13, 2026: listings with an open "Action required" request.
  { value: "action_required", label: "Action required" },
  // Dec 25, 2026: seller asked for Featured when submitting and hasn't paid yet.
  { value: "wants_featured", label: "★ Wants Featured" },
];

export default async function AdminListings({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const { status } = await searchParams;
  const admin = createAdminClient();

  let rows: AdminListingRow[] = [];
  let actionCount = 0;
  let wantsFeaturedCount = 0;
  const counts: Record<string, number> = {};
  if (admin) {
    let query = admin
      .from("listings")
      .select("id, slug, title, category_id, status, price, seller_id, created_at, ga_access_confirmed, ga_verified, loom_video_url, featured_requested")
      .order("created_at", { ascending: false });
    const actionFilter = status === "action_required";
    const featuredFilter = status === "wants_featured";
    if (status && !actionFilter && !featuredFilter) query = query.eq("status", status);
    const [{ data: allListings }, { data: openRequests }, { data: rejections }, { data: activeFeatures }, { data: statusRows }] = await Promise.all([
      query,
      admin
        .from("listing_action_requests")
        .select("id, listing_id, items, message, created_at, last_emailed_at, follow_ups, seller_responded_at, seller_response, previous_status")
        .is("resolved_at", null),
      // Dec 15, 2026: latest rejection per listing (reasons shown on Archived rows).
      admin.from("listing_rejections").select("listing_id, reasons, message, created_at").order("created_at", { ascending: false }),
      // Dec 25, 2026: paid Featured weeks still running.
      admin.from("listing_features").select("listing_id, ends_at").eq("status", "paid").gt("ends_at", new Date().toISOString()),
      // Dec 25, 2026: counts for the filter tabs.
      admin.from("listings").select("id, status, featured_requested"),
    ]);
    for (const r of statusRows ?? []) counts[r.status as string] = (counts[r.status as string] ?? 0) + 1;
    counts.all = (statusRows ?? []).length;
    const featuredUntil = new Map<string, string>();
    for (const f of activeFeatures ?? []) {
      const prev = featuredUntil.get(f.listing_id as string);
      if (!prev || (f.ends_at as string) > prev) featuredUntil.set(f.listing_id as string, f.ends_at as string);
    }
    const wantsFeatured = (l: { id: string; featured_requested?: boolean | null; status: string }) =>
      !!l.featured_requested && !featuredUntil.has(l.id) && (l.status === "pending_review" || l.status === "published");
    wantsFeaturedCount = (statusRows ?? []).filter((r) => wantsFeatured(r as { id: string; featured_requested?: boolean | null; status: string })).length;
    const rejectionByListing = new Map<string, { reasons: string[]; message: string; createdAt: string }>();
    for (const r of rejections ?? []) {
      if (!rejectionByListing.has(r.listing_id as string)) {
        rejectionByListing.set(r.listing_id as string, {
          reasons: (r.reasons as string[] | null) ?? [],
          message: (r.message as string | null) ?? "",
          createdAt: r.created_at as string,
        });
      }
    }
    const requestByListing = new Map((openRequests ?? []).map((r) => [r.listing_id as string, r]));
    const listings = actionFilter
      ? (allListings ?? []).filter((l) => requestByListing.has(l.id))
      : featuredFilter
        ? (allListings ?? []).filter(wantsFeatured)
        : allListings;

    // Dec 25, 2026: Archived listings with orders can't be deleted permanently.
    const archivedIds = (listings ?? []).filter((l) => l.status === "archived").map((l) => l.id as string);
    const { data: archivedOrders } = archivedIds.length
      ? await admin.from("orders").select("listing_id").in("listing_id", archivedIds)
      : { data: [] as { listing_id: string }[] };
    const hasOrders = new Set((archivedOrders ?? []).map((o) => o.listing_id as string));

    const sellerIds = [...new Set((listings ?? []).map((l) => l.seller_id))];
    const { data: sellers } = sellerIds.length
      ? await admin.from("profiles").select("id, full_name").in("id", sellerIds)
      : { data: [] };
    const sellerById = new Map((sellers ?? []).map((s) => [s.id, s.full_name as string | null]));

    rows = (listings ?? []).map((l) => ({
      id: l.id,
      slug: l.slug,
      title: l.title,
      categoryId: l.category_id,
      status: l.status,
      price: Number(l.price),
      sellerName: sellerById.get(l.seller_id) ?? "-",
      createdAt: (l.created_at as string).slice(0, 10),
      gaAccessConfirmed: !!l.ga_access_confirmed,
      gaVerified: !!l.ga_verified,
      loomVideoUrl: (l.loom_video_url as string | null) ?? undefined,
      rejection: l.status === "archived" ? rejectionByListing.get(l.id) : undefined,
      hasOrders: hasOrders.has(l.id),
      featured: featuredUntil.has(l.id)
        ? { state: "active" as const, until: featuredUntil.get(l.id)! }
        : wantsFeatured(l)
          ? { state: "requested" as const }
          : undefined,
      action: (() => {
        const r = requestByListing.get(l.id);
        if (!r) return undefined;
        const followUps = Array.isArray(r.follow_ups) ? (r.follow_ups as { at: string }[]) : [];
        return {
          id: r.id as string,
          items: (r.items as string[] | null) ?? [],
          message: (r.message as string | null) ?? "",
          createdAt: r.created_at as string,
          lastEmailedAt: (r.last_emailed_at as string | null) ?? null,
          followUpCount: followUps.length,
          lastFollowUpAt: followUps.length ? followUps[followUps.length - 1].at : null,
          sellerRespondedAt: (r.seller_responded_at as string | null) ?? null,
          sellerResponse: (r.seller_response as string | null) ?? null,
          previousStatus: (r.previous_status as string | null) ?? null,
        };
      })(),
    }));
    actionCount = requestByListing.size;
  }

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">All Listings</h2>
          <p className="mt-1 text-sm text-ink-faint">Review new submissions, manage live listings and follow up with sellers.</p>
        </div>
        {!admin && <span className="text-sm text-danger">Admin data source unavailable.</span>}
      </div>
      <div className="mb-5 overflow-x-auto">
        <div className="inline-flex min-w-max gap-1 rounded-2xl border border-rule bg-paper-raised p-1.5 shadow-sm">
          {STATUS_FILTERS.map((f) => {
            const active = (status ?? null) === f.value;
            const n = f.value === null ? counts.all : f.value === "action_required" ? actionCount : f.value === "wants_featured" ? wantsFeaturedCount : counts[f.value];
            const alert = (f.value === "action_required" || f.value === "pending_review") && (n ?? 0) > 0;
            const gold = f.value === "wants_featured" && (n ?? 0) > 0;
            return (
              <Link
                key={f.label}
                href={f.value ? `/dashboard/admin/listings?status=${f.value}` : "/dashboard/admin/listings"}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  active ? "bg-brand-strong text-white shadow-sm" : "text-ink-soft hover:bg-paper-sunk hover:text-ink"
                }`}
              >
                {f.label}
                {n !== undefined && (
                  <span
                    className={`min-w-[1.25rem] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none ${
                      active
                        ? "bg-white/20 text-white"
                        : alert
                          ? "bg-danger-soft text-danger"
                          : gold
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
                            : "bg-paper-sunk text-ink-faint"
                    }`}
                  >
                    {n}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
      <AdminListingsTable rows={rows} />
    </DashboardShell>
  );
}
