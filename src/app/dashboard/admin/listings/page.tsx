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
  if (admin) {
    let query = admin
      .from("listings")
      .select("id, slug, title, category_id, status, price, seller_id, created_at, ga_access_confirmed, ga_verified, loom_video_url")
      .order("created_at", { ascending: false });
    const actionFilter = status === "action_required";
    if (status && !actionFilter) query = query.eq("status", status);
    const [{ data: allListings }, { data: openRequests }, { data: rejections }] = await Promise.all([
      query,
      admin
        .from("listing_action_requests")
        .select("id, listing_id, items, message, created_at, last_emailed_at, follow_ups, seller_responded_at, seller_response, previous_status")
        .is("resolved_at", null),
      // Dec 15, 2026: latest rejection per listing (reasons shown on Archived rows).
      admin.from("listing_rejections").select("listing_id, reasons, message, created_at").order("created_at", { ascending: false }),
    ]);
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
    const listings = actionFilter ? (allListings ?? []).filter((l) => requestByListing.has(l.id)) : allListings;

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
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl">All Listings</h2>
        {!admin && <span className="text-sm text-danger">Admin data source unavailable.</span>}
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => {
          const active = (status ?? null) === f.value;
          return (
            <Link
              key={f.label}
              href={f.value ? `/dashboard/admin/listings?status=${f.value}` : "/dashboard/admin/listings"}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                active ? "bg-brand-strong text-white" : "border border-rule-strong text-ink-soft hover:border-brand-strong hover:text-brand-strong"
              }`}
            >
              {f.label}
              {f.value === "action_required" && actionCount > 0 && (
                <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[0.65rem] ${active ? "bg-white/20" : "bg-danger-soft text-danger"}`}>{actionCount}</span>
              )}
            </Link>
          );
        })}
      </div>
      <AdminListingsTable rows={rows} />
    </DashboardShell>
  );
}
